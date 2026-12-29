// Run with node scripts/test-herdr-file-view.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../herdr-app/mods/file-view/main.js", import.meta.url), "utf8");
const listeners = new Map(), closed = [];
let views = {};
function openViewer(tab) {
  const clicks = new Map();
  function element() {
    let id;
    const el = new Proxy({}, { get: (_, key) => arg => {
      if (key === "id") id = arg;
      if (key === "on_click") clicks.set(id, arg);
      return el;
    } });
    return el;
  }
  let dialog;
  const FileView = vm.runInNewContext(source.replace(/^import .*$/gm, "").replace("export default ", "") + "\nFileView", {
    View: class {}, div: element, h_flex: element, v_flex: element, svg: element, theme: () => ({}),
    props: () => ({ tab }), shared: key => key === "file-view" && views, setShared: (_, value) => views = value,
    openOverlay: overlay => dialog = overlay, panes: () => [{ mod: "file-view", tab, pane: tab }],
    watchFolder: () => new Promise(() => {}), nextCommand: () => new Promise(resolve => listeners.set(tab, resolve)),
    run: (cmd, { pane }) => closed.push([cmd, pane]),
  });
  views[tab] = { files: [{ file: "a.txt" }, { file: "b.txt" }], active: "a.txt" };
  const viewer = new FileView();
  const cx = { spawn: fn => fn(cx), timer: { every() {}, after: (_, fn) => fn() }, stop_propagation() {}, notify() {} };
  viewer.init({}, cx);
  viewer.load = () => {};
  viewer.render(cx);
  clicks.get("view-close-a.txt")(null, cx);
  assert.deepEqual(Array.from(views[tab].files, f => f.file), ["b.txt"]);
  assert.equal(views[tab].active, "b.txt");

  viewer.docs.get("b.txt").dirty = true;
  viewer.render(cx);
  clicks.get("view-close-b.txt")(null, cx);
  assert.equal(views[tab].active, "b.txt");
  assert.deepEqual(closed, []);
  return dialog.props.command.name;
}

// Cancel in one viewer, then confirm in another. Herdr sends the command to both.
openViewer("first");
const command = openViewer("second");
for (const resolve of listeners.values()) resolve(command.slice("file-view.".length));
await new Promise(resolve => setImmediate(resolve));
assert.equal(views.first.active, "b.txt");
assert.equal(views.second, undefined);
assert.deepEqual(closed, [["pane.close", "second"]]);

// Preview uses the current editor text. Keep examples in outer fences literal,
// batch real diagrams, and discard results that arrive after an edit.
const requests = [], removed = [], jobs = [], shown = [], themes = [];
let dark = true;
const element = () => new Proxy({}, { get: () => () => element() });
const Preview = vm.runInNewContext(source.replace(/^import .*$/gm, "").replace("export default ", "") + "\nFileView", {
  View: class {}, div: element, v_flex: element, settings: () => ({ dark }),
  TextView: { markdown: (_, text) => { shown.push(text); return element(); } },
  image: path => { shown.push(path); return element(); },
  props: () => ({ tab: "test" }), appHome: () => "/app",
  writeTextFile: async (path, json) => requests.push({ path, codes: JSON.parse(json) }),
  exec: async (cmd, args) => {
    if (cmd === "rm") return removed.push(...args.slice(1));
    assert.equal(cmd, "node");
    themes.push(args[2]);
    const { codes } = requests.find(r => r.path === args[1]);
    return { code: 0, stdout: JSON.stringify(codes.map(c => c === "invalid" ? { error: "syntax" } : { width: 200, height: 80 })) };
  },
});
const preview = new Preview(), cx = { spawn: fn => jobs.push(fn(cx)), notify() {} };
preview.copies = 0;
const example = "````md\n```mermaid\nexample\n```\n````\n";
const doc = { text: example };
const render = () => { shown.length = 0; preview.markdownBody(doc, {}, cx); };
render();
assert.deepEqual(shown, [example]);
assert.equal(jobs.length, 0);
const invalid = "~~~mermaid\ninvalid\n~~~";
doc.text += "```mermaid\r\nflowchart LR\r\nA --> B\r\n```\nBetween\n" + invalid + "\nAfter";
render();
render();
assert.equal(jobs.length, 1);
doc.text = doc.text.replace("A --> B", "B --> C");
render();
await Promise.all(jobs);
assert.deepEqual(requests.map(r => r.codes), [["flowchart LR\r\nA --> B", "invalid"], ["flowchart LR\r\nB --> C", "invalid"]]);
const [old, current] = requests.map(r => r.path + "-0.svg");
assert(removed.includes(old));
assert(!removed.includes(current));
render();
assert.deepEqual(shown, [example, current.slice("/app/".length), "\nBetween\n", invalid, "\nAfter"]);
dark = false;
render();
await jobs.at(-1);
assert.deepEqual(themes, ["dark", "dark", "default"]);
assert(removed.includes(current));
await preview.dropImages(doc);
assert(removed.includes(requests.at(-1).path + "-0.svg"));
