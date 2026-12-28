// Process-level state and reference counting for a pi-managed LocalLLM server.
// Dependency-free so scripts/test-local-llm.mjs can test it directly under Node.
// Pi loads every file in extensions/ as an entry point, so this module also
// exports a no-op default factory.
import { spawn } from "node:child_process";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

export const DEFAULT_BASE_URL = "http://127.0.0.1:8000";
export const DEFAULT_SERVE_PATH = resolve(homedir(), "Projects/LocalLLM/serve");
export const DEFAULT_STATE_DIR = join("/tmp", `pi-localllm-${process.getuid?.() ?? "user"}`);

const LOCK_RETRY_MS = 25;
const LOCK_TIMEOUT_MS = 10_000;
const LOCK_STALE_MS = 30_000;
const HEALTH_PROBE_TIMEOUT_MS = 500;
const READY_POLL_INTERVAL_MS = 300;
const READY_PROBE_TIMEOUT_MS = 1_000;
const DEFAULT_READY_TIMEOUT_MS = 120_000;

export type ServerRecord = {
  pid: number;
  startedAt: number;
  logPath: string;
};

export type AcquireResult =
  | { status: "started"; managed: true; pid: number; logPath: string }
  | { status: "joined"; managed: true; pid: number; logPath: string }
  | { status: "external"; managed: false };

export type ReleaseResult = {
  stopped: boolean;
  remaining: number;
  pid?: number;
};

export type ReadyResult =
  | { ready: true }
  | { ready: false; reason: "exited" | "aborted" | "timeout"; logPath?: string };

export type StateOptions = {
  stateDir?: string;
  baseUrl?: string;
  servePath?: string;
  sessionPid?: number;
  isPidAlive?: (pid: number) => boolean;
  killServer?: (pid: number) => void;
  probeHealth?: (baseUrl: string) => Promise<boolean>;
  spawnServer?: (servePath: string, logPath: string) => number;
};

export function defaultIsPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err: any) {
    return err?.code === "EPERM";
  }
}

export function defaultKillServer(pid: number): void {
  if (!Number.isInteger(pid) || pid <= 0) return;
  try {
    process.kill(-pid, "SIGTERM");
    return;
  } catch (err: any) {
    if (err?.code === "ESRCH") {
      try {
        process.kill(pid, "SIGTERM");
      } catch {
        // Already exited.
      }
      return;
    }
  }
  try {
    process.kill(pid, "SIGTERM");
  } catch {
    // Already exited.
  }
}

export async function defaultProbeHealth(baseUrl: string): Promise<boolean> {
  try {
    await fetch(`${baseUrl.replace(/\/$/, "")}/health`, {
      signal: AbortSignal.timeout(HEALTH_PROBE_TIMEOUT_MS),
    });
    return true;
  } catch {
    return false;
  }
}

function buildServeEnv(): NodeJS.ProcessEnv {
  const pathEntries = (process.env.PATH ?? "").split(":").filter(Boolean);
  for (const extra of ["/opt/homebrew/bin", "/usr/local/bin"]) {
    if (!pathEntries.includes(extra)) pathEntries.push(extra);
  }
  return { ...process.env, PATH: pathEntries.join(":") };
}

export function defaultSpawnServer(servePath: string, logPath: string): number {
  if (!existsSync(servePath)) {
    throw new Error(`LocalLLM serve script not found at ${servePath}`);
  }
  const logFd = openSync(logPath, "w");
  try {
    const child = spawn(servePath, [], {
      detached: true,
      stdio: ["ignore", logFd, logFd],
      env: buildServeEnv(),
    });
    child.unref();
    if (!child.pid) throw new Error(`Failed to spawn ${servePath}`);
    return child.pid;
  } finally {
    closeSync(logFd);
  }
}

function sleepSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function sleepAsync(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolvePromise) => {
    if (signal?.aborted) {
      resolvePromise();
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolvePromise();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolvePromise();
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function isStaleLock(lockDir: string, isPidAlive: (pid: number) => boolean): boolean {
  const ownerFile = join(lockDir, "owner.json");
  try {
    const raw = JSON.parse(readFileSync(ownerFile, "utf8")) as { pid?: number; acquiredAt?: number };
    if (typeof raw.pid === "number" && !isPidAlive(raw.pid)) return true;
    if (typeof raw.acquiredAt === "number" && Date.now() - raw.acquiredAt > LOCK_STALE_MS) return true;
    return false;
  } catch {
    try {
      const mtime = statSync(lockDir).mtimeMs;
      return Date.now() - mtime > 1_000;
    } catch {
      return false;
    }
  }
}

function tryAcquireLock(stateDir: string, isPidAlive: (pid: number) => boolean): string | null {
  mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  const lockDir = join(stateDir, "lock");
  try {
    mkdirSync(lockDir, { mode: 0o700 });
    writeFileSync(join(lockDir, "owner.json"), JSON.stringify({ pid: process.pid, acquiredAt: Date.now() }));
    return lockDir;
  } catch (err: any) {
    if (err?.code !== "EEXIST") throw err;
    if (isStaleLock(lockDir, isPidAlive)) {
      rmSync(lockDir, { recursive: true, force: true });
    }
    return null;
  }
}

async function withLockAsync<T>(
  stateDir: string,
  isPidAlive: (pid: number) => boolean,
  fn: () => Promise<T>,
): Promise<T> {
  const deadline = Date.now() + LOCK_TIMEOUT_MS;
  let lockDir: string | null = null;
  while (lockDir === null) {
    lockDir = tryAcquireLock(stateDir, isPidAlive);
    if (lockDir !== null) break;
    if (Date.now() >= deadline) throw new Error(`Timed out waiting for lock in ${stateDir}`);
    await sleepAsync(LOCK_RETRY_MS);
  }
  try {
    return await fn();
  } finally {
    rmSync(lockDir, { recursive: true, force: true });
  }
}

function withLockSync<T>(stateDir: string, isPidAlive: (pid: number) => boolean, fn: () => T): T {
  const deadline = Date.now() + LOCK_TIMEOUT_MS;
  let lockDir: string | null = null;
  while (lockDir === null) {
    lockDir = tryAcquireLock(stateDir, isPidAlive);
    if (lockDir !== null) break;
    if (Date.now() >= deadline) throw new Error(`Timed out waiting for lock in ${stateDir}`);
    sleepSync(LOCK_RETRY_MS);
  }
  try {
    return fn();
  } finally {
    rmSync(lockDir, { recursive: true, force: true });
  }
}

function serverFile(stateDir: string): string {
  return join(stateDir, "server.json");
}

function sessionsDir(stateDir: string): string {
  return join(stateDir, "sessions");
}

function readServerRecord(stateDir: string): ServerRecord | null {
  try {
    const data = JSON.parse(readFileSync(serverFile(stateDir), "utf8")) as Partial<ServerRecord>;
    if (typeof data.pid === "number" && typeof data.logPath === "string") {
      return { pid: data.pid, startedAt: data.startedAt ?? 0, logPath: data.logPath };
    }
    return null;
  } catch {
    return null;
  }
}

function writeSessionMarker(stateDir: string, sessionPid: number): void {
  const dir = sessionsDir(stateDir);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  writeFileSync(join(dir, String(sessionPid)), `${Date.now()}\n`);
}

function pruneDeadSessions(stateDir: string, isPidAlive: (pid: number) => boolean): number[] {
  const dir = sessionsDir(stateDir);
  if (!existsSync(dir)) return [];
  const alive: number[] = [];
  for (const name of readdirSync(dir)) {
    const pid = Number(name);
    if (!Number.isInteger(pid) || pid <= 0 || !isPidAlive(pid)) {
      rmSync(join(dir, name), { force: true });
      continue;
    }
    alive.push(pid);
  }
  return alive;
}

export async function acquireServer(options: StateOptions = {}): Promise<AcquireResult> {
  const stateDir = options.stateDir ?? DEFAULT_STATE_DIR;
  const baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;
  const servePath = options.servePath ?? DEFAULT_SERVE_PATH;
  const sessionPid = options.sessionPid ?? process.pid;
  const isPidAlive = options.isPidAlive ?? defaultIsPidAlive;
  const probeHealth = options.probeHealth ?? defaultProbeHealth;
  const spawnServer = options.spawnServer ?? defaultSpawnServer;

  return withLockAsync(stateDir, isPidAlive, async () => {
    const existing = readServerRecord(stateDir);
    if (existing && isPidAlive(existing.pid)) {
      pruneDeadSessions(stateDir, isPidAlive);
      writeSessionMarker(stateDir, sessionPid);
      return { status: "joined", managed: true, pid: existing.pid, logPath: existing.logPath };
    }

    // Stale record from an exited managed server.
    if (existing) {
      rmSync(serverFile(stateDir), { force: true });
      rmSync(sessionsDir(stateDir), { recursive: true, force: true });
    }

    if (await probeHealth(baseUrl)) {
      return { status: "external", managed: false };
    }

    const logPath = join(stateDir, "server.log");
    const pid = spawnServer(servePath, logPath);
    const record: ServerRecord = { pid, startedAt: Date.now(), logPath };
    writeFileSync(serverFile(stateDir), JSON.stringify(record, null, 2) + "\n");
    writeSessionMarker(stateDir, sessionPid);
    return { status: "started", managed: true, pid, logPath };
  });
}

export function releaseServer(options: StateOptions = {}): ReleaseResult {
  const stateDir = options.stateDir ?? DEFAULT_STATE_DIR;
  const sessionPid = options.sessionPid ?? process.pid;
  const isPidAlive = options.isPidAlive ?? defaultIsPidAlive;
  const killServer = options.killServer ?? defaultKillServer;

  if (!existsSync(stateDir)) return { stopped: false, remaining: 0 };

  return withLockSync(stateDir, isPidAlive, () => {
    const marker = join(sessionsDir(stateDir), String(sessionPid));
    let wasRegistered = false;
    try {
      unlinkSync(marker);
      wasRegistered = true;
    } catch {
      // Not registered (e.g. external server, non-local session, or already released).
    }

    const alive = pruneDeadSessions(stateDir, isPidAlive);
    if (!wasRegistered) return { stopped: false, remaining: alive.length };

    const record = readServerRecord(stateDir);
    if (!record) return { stopped: false, remaining: alive.length };

    if (!isPidAlive(record.pid)) {
      rmSync(serverFile(stateDir), { force: true });
      return { stopped: false, remaining: alive.length };
    }

    if (alive.length > 0) {
      return { stopped: false, remaining: alive.length, pid: record.pid };
    }

    killServer(record.pid);
    rmSync(serverFile(stateDir), { force: true });
    return { stopped: true, remaining: 0, pid: record.pid };
  });
}

export async function checkReady(baseUrl: string, managed: boolean): Promise<boolean> {
  const root = baseUrl.replace(/\/$/, "");
  try {
    const res = await fetch(`${root}/ready`, {
      signal: AbortSignal.timeout(READY_PROBE_TIMEOUT_MS),
    });
    if (res.ok) return true;
    // Non-Splash OpenAI-compatible servers may not expose /ready (404); treat
    // a responsive /v1/models as ready when we did not spawn Splash ourselves.
    if (!managed && res.status === 404) {
      const modelsRes = await fetch(`${root}/v1/models`, {
        signal: AbortSignal.timeout(READY_PROBE_TIMEOUT_MS),
      });
      return modelsRes.ok;
    }
    return false;
  } catch {
    return false;
  }
}

export async function waitForReady(options: {
  baseUrl?: string;
  managed: boolean;
  pid?: number;
  logPath?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  pollIntervalMs?: number;
  isPidAlive?: (pid: number) => boolean;
  probeReady?: (baseUrl: string, managed: boolean) => Promise<boolean>;
}): Promise<ReadyResult> {
  const baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;
  const timeoutMs = options.timeoutMs ?? DEFAULT_READY_TIMEOUT_MS;
  const pollIntervalMs = options.pollIntervalMs ?? READY_POLL_INTERVAL_MS;
  const isPidAlive = options.isPidAlive ?? defaultIsPidAlive;
  const probeReady = options.probeReady ?? checkReady;
  const deadline = Date.now() + timeoutMs;

  while (true) {
    if (options.signal?.aborted) return { ready: false, reason: "aborted" };
    if (await probeReady(baseUrl, options.managed)) return { ready: true };
    if (options.managed && options.pid !== undefined && !isPidAlive(options.pid)) {
      return { ready: false, reason: "exited", logPath: options.logPath };
    }
    if (Date.now() >= deadline) return { ready: false, reason: "timeout", logPath: options.logPath };
    await sleepAsync(pollIntervalMs, options.signal);
  }
}

// Not an extension: empty factory so pi's loader accepts this module.
export default function () {}
