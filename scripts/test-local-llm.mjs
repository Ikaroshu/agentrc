#!/usr/bin/env node
// Unit tests for pi's ref-counted LocalLLM server manager (pi/extensions/local-llm-state.ts).
import { strict as assert } from "node:assert";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { acquireServer, releaseServer, waitForReady } from "../pi/extensions/local-llm-state.ts";

async function run() {
  const root = mkdtempSync(join(tmpdir(), "test-local-llm-"));
  try {
    // 1. First session starts server, second shares, /reload re-acquires, last exit stops.
    {
      const stateDir = join(root, "refcount");
      const livePids = new Set([101, 102]);
      const spawned = [];
      const killed = [];
      const opts = (sessionPid) => ({
        stateDir,
        sessionPid,
        isPidAlive: (pid) => livePids.has(pid),
        probeHealth: async () => false,
        spawnServer: (_servePath, _logPath) => {
          const pid = 9001;
          livePids.add(pid);
          spawned.push(pid);
          return pid;
        },
        killServer: (pid) => {
          killed.push(pid);
          livePids.delete(pid);
        },
      });

      const first = await acquireServer(opts(101));
      assert.equal(first.status, "started");
      assert.equal(first.managed, true);
      assert.equal(first.pid, 9001);
      assert.deepEqual(spawned, [9001]);

      const second = await acquireServer(opts(102));
      assert.equal(second.status, "joined");
      assert.equal(second.managed, true);
      assert.equal(second.pid, 9001);
      assert.deepEqual(spawned, [9001]);

      // Simulated /reload or /new on session 101: re-acquire with same PID.
      const reloaded = await acquireServer(opts(101));
      assert.equal(reloaded.status, "joined");
      assert.deepEqual(spawned, [9001]);

      // Unregistered session (e.g. --model openai/...) quitting must not stop server.
      const unrelated = releaseServer(opts(999));
      assert.equal(unrelated.stopped, false);
      assert.equal(unrelated.remaining, 2);
      assert.deepEqual(killed, []);

      // First session quits: server stays up for session 102.
      const rel1 = releaseServer(opts(101));
      assert.equal(rel1.stopped, false);
      assert.equal(rel1.remaining, 1);
      assert.deepEqual(killed, []);

      // Second (last) session quits: server stops and server.json is removed.
      const rel2 = releaseServer(opts(102));
      assert.equal(rel2.stopped, true);
      assert.equal(rel2.remaining, 0);
      assert.deepEqual(killed, [9001]);
      assert.equal(existsSync(join(stateDir, "server.json")), false);
    }

    // 2. Dead/crashed session PID is pruned so the last live session stops the server.
    {
      const stateDir = join(root, "prune-dead");
      const livePids = new Set([201, 202]);
      const killed = [];
      const opts = (sessionPid) => ({
        stateDir,
        sessionPid,
        isPidAlive: (pid) => livePids.has(pid),
        probeHealth: async () => false,
        spawnServer: () => {
          livePids.add(9002);
          return 9002;
        },
        killServer: (pid) => {
          killed.push(pid);
          livePids.delete(pid);
        },
      });

      await acquireServer(opts(201));
      await acquireServer(opts(202));
      // Session 202 crashes with SIGKILL.
      livePids.delete(202);

      const rel = releaseServer(opts(201));
      assert.equal(rel.stopped, true);
      assert.equal(rel.remaining, 0);
      assert.deepEqual(killed, [9002]);
    }

    // 3. Pre-existing external server is reused and never stopped on exit.
    {
      const stateDir = join(root, "external");
      let spawnCount = 0;
      let killCount = 0;
      const opts = {
        stateDir,
        sessionPid: 301,
        isPidAlive: () => true,
        probeHealth: async () => true,
        spawnServer: () => {
          spawnCount++;
          return 9003;
        },
        killServer: () => {
          killCount++;
        },
      };

      const acquired = await acquireServer(opts);
      assert.equal(acquired.status, "external");
      assert.equal(acquired.managed, false);
      assert.equal(spawnCount, 0);

      const rel = releaseServer(opts);
      assert.equal(rel.stopped, false);
      assert.equal(killCount, 0);
    }

    // 4. Stale server.json with dead server PID is replaced with a fresh spawn.
    {
      const stateDir = join(root, "stale-server");
      const livePids = new Set([401]);
      const spawned = [];
      const opts = {
        stateDir,
        sessionPid: 401,
        isPidAlive: (pid) => livePids.has(pid),
        probeHealth: async () => false,
        spawnServer: () => {
          livePids.add(9004);
          spawned.push(9004);
          return 9004;
        },
      };

      const first = await acquireServer(opts);
      assert.equal(first.pid, 9004);
      // Simulate server dying unexpectedly.
      livePids.delete(9004);

      const second = await acquireServer({
        ...opts,
        spawnServer: () => {
          livePids.add(9005);
          spawned.push(9005);
          return 9005;
        },
      });
      assert.equal(second.status, "started");
      assert.equal(second.pid, 9005);
      assert.deepEqual(spawned, [9004, 9005]);
    }

    // 5. waitForReady: becomes ready, detects early exit, and honors abort.
    {
      let polls = 0;
      const ok = await waitForReady({
        managed: true,
        pid: 9010,
        pollIntervalMs: 5,
        isPidAlive: () => true,
        probeReady: async () => ++polls >= 3,
      });
      assert.deepEqual(ok, { ready: true });
      assert.equal(polls, 3);

      const exited = await waitForReady({
        managed: true,
        pid: 9011,
        logPath: "/tmp/test.log",
        pollIntervalMs: 5,
        isPidAlive: () => false,
        probeReady: async () => false,
      });
      assert.deepEqual(exited, { ready: false, reason: "exited", logPath: "/tmp/test.log" });

      const controller = new AbortController();
      setTimeout(() => controller.abort(), 15);
      const aborted = await waitForReady({
        managed: true,
        pid: 9012,
        pollIntervalMs: 100,
        signal: controller.signal,
        isPidAlive: () => true,
        probeReady: async () => false,
      });
      assert.deepEqual(aborted, { ready: false, reason: "aborted" });
    }

    // 6. Stale lock owned by a dead PID is recovered automatically.
    {
      const stateDir = join(root, "stale-lock");
      const lockDir = join(stateDir, "lock");
      const livePids = new Set([501]);
      await acquireServer({
        stateDir,
        sessionPid: 501,
        isPidAlive: (pid) => livePids.has(pid),
        probeHealth: async () => true,
      });
      // Plant a stale lock owned by dead PID 88888.
      const { mkdirSync } = await import("node:fs");
      mkdirSync(lockDir, { recursive: true });
      writeFileSync(join(lockDir, "owner.json"), JSON.stringify({ pid: 88888, acquiredAt: Date.now() }));

      const recovered = await acquireServer({
        stateDir,
        sessionPid: 501,
        isPidAlive: (pid) => livePids.has(pid),
        probeHealth: async () => true,
      });
      assert.equal(recovered.status, "external");
    }

    console.log("LocalLLM state tests passed");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

await run();
