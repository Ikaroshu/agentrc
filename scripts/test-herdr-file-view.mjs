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
