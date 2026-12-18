// Cmd-clicked file paths in terminals open in the clicked tab's file viewer, at the clicked
// line when the path has one (`src/a.rs:42:5`, `#L42`). Paths on another machine open from there.
// Web pages, pictures Herdr can't draw, documents, media, archives and folders pass to the system's opener.
import { panes, spaces, shared, setShared, run, exec } from "herdr";

const VIEW = "file-view";
const SYSTEM = /\.(html?|heic|ico|icns|tiff?|pdf|docx?|xlsx?|pptx?|key|numbers|pages|mp[34]|m4a|mov|wav|zip|gz|tgz|xz|dmg|pkg|app)$/i;

// The clicked text without its `:line:col`, range or `#L` anchor, for paths Herdr couldn't resolve.
const bare = (raw) => raw.replace(/^file:\/\//, "").replace(/(#L\d.*|:\d+(-\d+)?(:\d+)?)$/, "");

// The file's absolute path on its machine, or null when it isn't a regular file there.
async function resolve(path, cwd, on) {
  const script = 'cd "$1" 2>/dev/null || cd; f=$2; case $f in "~") f=$HOME;; "~/"*) f=$HOME/${f#"~/"};; esac; '
    + '[ -f "$f" ] && cd "$(dirname "$f")" && printf "%s/%s" "$(pwd)" "$(basename "$f")"';
  const r = await exec("sh", ["-c", script, "resolve", cwd ?? "", path], { on });
  return r.code === 0 && r.stdout ? r.stdout : null;
}

export async function handleLink({ link, source }) {
  if (link.kind !== "file" || !source.tab) return "pass";
  const on = source.machine ?? null;
  const file = await resolve(link.path ?? bare(link.raw), source.cwd, on);
  if (!file || SYSTEM.test(file)) return "pass";

  const tab = source.tab, all = panes(), live = new Set(spaces().flatMap(s => s.tabs.map(t => t.id)));
  const views = Object.fromEntries(Object.entries(shared(VIEW) ?? {}).filter(([id]) => live.has(id)));
  const files = views[tab]?.files ?? [];
  views[tab] = {
    files: files.some(o => o.file === file && !o.diff) ? files : [...files, { file, on }],
    active: file,
    goto: link.line ? { file, line: link.line, column: link.column ?? 1, at: Date.now() } : null,
  };
  setShared(VIEW, views);
  if (!all.some(p => p.tab === tab && p.mod === VIEW)) run("pane.split", { direction: "right", pane: source.pane, mod: VIEW, props: { tab } });
  return "handled";
}
