// Auto-starts ~/Projects/LocalLLM/serve when pi uses local/localLLM and no
// server is listening on 127.0.0.1:8000, blocks on the welcome page until
// Splash's /ready returns 200, and ref-counts pi sessions so the last exiting
// session stops a server that pi started (leaving manually started servers alone).
import { BorderedLoader, type ExtensionAPI, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import {
  type AcquireResult,
  acquireServer,
  checkReady,
  DEFAULT_BASE_URL,
  type ReadyResult,
  releaseServer,
  waitForReady,
} from "./local-llm-state.ts";

function localBaseUrl(ctx: ExtensionContext): string {
  const baseUrl = ctx.model?.baseUrl;
  if (!baseUrl) return DEFAULT_BASE_URL;
  return baseUrl.replace(/\/v1\/?$/, "");
}

function isLocalModel(model: ExtensionContext["model"] | undefined): boolean {
  return model?.provider === "local";
}

export default function (pi: ExtensionAPI) {
  let acquired: AcquireResult | null = null;
  let baseUrl = DEFAULT_BASE_URL;
  let exitListener: (() => void) | null = null;

  const detachExitListener = () => {
    if (!exitListener) return;
    process.off("exit", exitListener);
    exitListener = null;
  };

  const attachExitListener = () => {
    if (exitListener) return;
    exitListener = () => {
      try {
        releaseServer();
      } catch {
        // Best-effort cleanup during process exit.
      }
    };
    process.on("exit", exitListener);
  };

  const cleanupManaged = () => {
    detachExitListener();
    try {
      releaseServer();
    } catch {
      // Best-effort cleanup.
    }
    acquired = null;
  };

  const waitWithUi = async (ctx: ExtensionContext, state: AcquireResult, url: string): Promise<ReadyResult> => {
    if (await checkReady(url, state.managed)) return { ready: true };
    const message =
      state.status === "started"
        ? "Starting LocalLLM server (~/Projects/LocalLLM/serve)…"
        : "Waiting for LocalLLM server to finish loading…";

    if (ctx.mode !== "tui") {
      return waitForReady({
        baseUrl: url,
        managed: state.managed,
        pid: state.managed ? state.pid : undefined,
        logPath: state.managed ? state.logPath : undefined,
        signal: ctx.signal,
      });
    }

    return ctx.ui.custom<ReadyResult>((tui, theme, _kb, done) => {
      const loader = new BorderedLoader(tui, theme, message, { cancellable: true });
      let finished = false;
      const finish = (result: ReadyResult) => {
        if (finished) return;
        finished = true;
        loader.dispose();
        done(result);
      };
      loader.onAbort = () => finish({ ready: false, reason: "aborted" });
      void waitForReady({
        baseUrl: url,
        managed: state.managed,
        pid: state.managed ? state.pid : undefined,
        logPath: state.managed ? state.logPath : undefined,
        signal: loader.signal,
      }).then(finish);
      return loader;
    });
  };

  const ensureReady = async (ctx: ExtensionContext): Promise<void> => {
    if (!isLocalModel(ctx.model)) return;
    baseUrl = localBaseUrl(ctx);
    let state: AcquireResult;
    try {
      state = await acquireServer({ baseUrl });
    } catch (err: any) {
      if (ctx.hasUI) ctx.ui.notify(`Could not start LocalLLM: ${err?.message ?? err}`, "error");
      return;
    }
    acquired = state;
    if (state.managed) attachExitListener();

    const result = await waitWithUi(ctx, state, baseUrl);
    if (result.ready) return;

    if (result.reason === "exited") {
      cleanupManaged();
      const logHint = result.logPath ? ` See ${result.logPath}` : "";
      if (ctx.hasUI) ctx.ui.notify(`LocalLLM server exited before becoming ready.${logHint}`, "error");
      return;
    }
    if (result.reason === "timeout") {
      const logHint = result.logPath ? ` See ${result.logPath}` : "";
      if (ctx.hasUI) ctx.ui.notify(`Timed out waiting for LocalLLM server.${logHint}`, "warning");
      return;
    }
    if (ctx.hasUI) {
      ctx.ui.notify("Stopped waiting for LocalLLM; your first prompt will wait until it is ready.", "info");
    }
  };

  pi.on("session_start", async (_event, ctx) => {
    await ensureReady(ctx);
  });

  pi.on("model_select", async (event, ctx) => {
    if (isLocalModel(event.model)) await ensureReady(ctx);
  });

  pi.on("before_agent_start", async (_event, ctx) => {
    if (!isLocalModel(ctx.model)) return;
    const url = localBaseUrl(ctx);
    if (await checkReady(url, acquired?.managed ?? false)) return;
    await ensureReady(ctx);
  });

  pi.on("session_shutdown", (event) => {
    // Only release on real process quit; /reload, /new, /resume, and /fork
    // keep the same pi process alive and should keep the loaded model warm.
    if (event.reason === "quit") {
      cleanupManaged();
    } else {
      detachExitListener();
    }
  });
}
