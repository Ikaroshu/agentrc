// Terminal title (what herdr shows on the tab) as a short model-written summary
// of the first user prompt, like claude and codex do, instead of pi's built-in
// "pi - folder". The summary is requested on the first input because pi's
// startup title logic overwrites anything set earlier; the built-in title stays
// until the summary arrives a moment later.
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

const MAX_SUMMARY_LENGTH = 60;
const MAX_PROMPT_CHARS = 2000;

const SUMMARY_INSTRUCTION =
  "Write a short title of 3 to 6 words naming the task in the user message. " +
  "Reply with only the title: no quotes, no punctuation at the end.";

function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .filter((part): part is { type: "text"; text: string } => part?.type === "text")
      .map((part) => part.text)
      .join("\n");
  }
  return "";
}

function cleanTitle(text: string): string | null {
  const line = text
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!line) return null;
  const title = line.replace(/^["'`]+|["'`]+$/g, "").replace(/[.]+$/, "");
  return title.length > 0 ? title.slice(0, MAX_SUMMARY_LENGTH) : null;
}

export default function (pi: ExtensionAPI) {
  let firstUserText: string | null = null;
  let titled = false;

  pi.on("session_start", (_event, ctx) => {
    for (const entry of ctx.sessionManager.getEntries() as any[]) {
      if (entry.type === "message" && entry.message?.role === "user") {
        const text = textOf(entry.message.content);
        if (text) {
          firstUserText = text;
          return;
        }
      }
    }
  });

  const setTitleFromTask = async (task: string, ctx: ExtensionContext) => {
    if (titled || ctx.mode !== "tui" || !ctx.model) return;
    titled = true;
    try {
      const result = await ctx.modelRegistry.streamSimple(
        ctx.model,
        { messages: [{ role: "user", content: `${SUMMARY_INSTRUCTION}\n\n${task.slice(0, MAX_PROMPT_CHARS)}` }] },
        { reasoning: "off" },
      );
      const title = cleanTitle(textOf((await result.result()).content));
      if (title) ctx.ui.setTitle(title);
    } catch {
      // Title generation is best-effort; skip if the model server is unavailable.
    }
  };

  pi.on("input", (event, ctx) => {
    void setTitleFromTask(firstUserText ?? event.text, ctx);
  });
}