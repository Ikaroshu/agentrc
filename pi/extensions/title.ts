// Terminal title (what herdr shows on the tab) from the first user prompt,
// so pi tabs carry a short task description like claude and codex do,
// instead of pi's built-in "pi - folder". The title is set on the first input
// because pi's built-in title logic overwrites anything set earlier at startup.
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

const MAX_LENGTH = 40;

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

function shortTitle(text: string): string | null {
  const line = text
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!line) return null;
  return line.length > MAX_LENGTH ? `${line.slice(0, MAX_LENGTH - 1)}…` : line;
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

  pi.on("input", (event, ctx) => {
    if (titled || ctx.mode !== "tui") return;
    const title = shortTitle(firstUserText ?? event.text);
    if (!title) return;
    titled = true;
    ctx.ui.setTitle(title);
  });
}