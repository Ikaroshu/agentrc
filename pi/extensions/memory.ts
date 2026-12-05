// Per-project file memory in the style of Claude Code's auto memory: each
// project's MEMORY.md index goes into the system prompt, and the agent keeps
// one fact per file with the ordinary write and edit tools.
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";

export const MEMORY_ROOT = resolve(homedir(), ".pi/agent/memory");
const INDEX_LINE_LIMIT = 200;

// Worktrees share the main checkout's memory; outside Git the directory is the project.
function projectRoot(cwd: string): string {
  const gitDir = spawnSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd, encoding: "utf8" });
  return gitDir.status === 0 ? dirname(gitDir.stdout.trim()) : cwd;
}

function readIndex(indexPath: string): string {
  if (!existsSync(indexPath)) return "MEMORY.md does not exist yet.";
  const lines = readFileSync(indexPath, "utf8").trimEnd().split("\n");
  if (lines.length <= INDEX_LINE_LIMIT) return lines.join("\n");
  return [
    ...lines.slice(0, INDEX_LINE_LIMIT),
    `[MEMORY.md has ${lines.length} lines; only the first ${INDEX_LINE_LIMIT} are shown. Shorten it.]`,
  ].join("\n");
}

function memorySection(memoryDir: string): string {
  return `You have a persistent file-based memory for this project at \`${memoryDir}/\`. Write to it directly with the write tool; parent directories are created for you. Each memory is one file holding one fact, with frontmatter:

\`\`\`markdown
---
name: <short-kebab-case-slug>
description: <one-line summary, used to decide relevance during recall>
type: user | feedback | project | reference
---

<the fact; for feedback and project, follow with **Why:** and **How to apply:** lines>
\`\`\`

\`user\`: who the user is (role, expertise, preferences). \`feedback\`: guidance the user has given on how you should work, both corrections and confirmed approaches. \`project\`: ongoing work, goals, or constraints not derivable from the code or Git history. \`reference\`: pointers to external resources (URLs, dashboards, tickets).

After writing a memory file, add a one-line pointer to \`MEMORY.md\` in the same folder: \`- [Title](file.md) — hook\`. \`MEMORY.md\` is the index shown below at the start of every session; it holds one line per memory and never the memory content itself. Read a memory file when its index line looks relevant.

Save only what a future session would otherwise get wrong. Before saving, check for an existing file that covers it and update that file rather than adding a duplicate; delete memories that turn out to be wrong. Don't save what the repository already records (code structure, past fixes, Git history, AGENTS.md) or what matters only to the current conversation. Convert relative dates to absolute dates. Memories reflect what was true when written: verify a named file, function, or flag still exists before relying on it.

Current MEMORY.md:

${readIndex(join(memoryDir, "MEMORY.md"))}`;
}

export default function (pi: ExtensionAPI) {
  pi.on("before_agent_start", (event, ctx) => {
    const memoryDir = join(MEMORY_ROOT, projectRoot(ctx.cwd).replace(/[^A-Za-z0-9]/g, "-"));
    event.systemPromptOptions.sections.memory = memorySection(memoryDir);
  });
}
