// The sidebar's top row: the side panel's buttons, at the right beside the macOS window buttons, or
// at the left in full screen, where those are gone. The panel opens in the sidebar under the spaces
// card; panes name their own program, folder and branch in their headers.
import { View, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { spaces, panes, run, theme, layout, setShared, window } from "herdr";

// The side panel's views, each with a button here.
const PANELS = [
  { id: "files", label: "Files", icon: "mods/files/file.svg" },
  { id: "graph", label: "Graph", icon: "mods/git-graph/icons/graph.svg" },
  { id: "issues", label: "Issues", icon: "mods/issues/circle-dot.svg" },
];

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

export default class SidebarTop extends View {
  init() {
    this.panels = JSON.parse(localStorage.getItem("panels") ?? "{}");
  }

  // The side panel is remembered per space: switching shows that space's choice
  // (closed if it never had one), and opening or closing it records it. Arriving at a space's
  // placeholder tab (`empty`: a click on the space, or its last tab closing) closes it instead,
  // leaving only the placeholder's choices.
  syncPanel(space, panel, body, shown, empty) {
    if (!space || !panel) return;
    const now = panel.hidden ? null : body?.active ?? null;
    const arrived = shown !== this.shown;
    this.shown = shown;
    // A file viewer opened there goes too, unless it holds unsaved edits (file-view decides when it draws).
    if (arrived && empty && panes().some(p => p.tab === shown && p.mod === "file-view")) setShared("file-view.leave", shown);
    if (space.id === this.space && arrived && empty && now) {
      this.pending = { want: null, until: Date.now() + 1000 };
      run("layout.hide", { id: "panel" });
      return;
    }
    if (space.id !== this.space) {
      const first = this.space === undefined;
      this.space = space.id; this.pending = null;
      if (!(first && !(space.id in this.panels))) {
        const stored = this.panels[space.id] ?? null, want = !empty && PANELS.some(p => p.id === stored) ? stored : null;
        if (want !== now) {
          this.pending = { want, until: Date.now() + 1000 };
          if (want) { run("layout.select", { stack: "panel-body", child: want }); run("layout.show", { id: "panel" }); }
          else run("layout.hide", { id: "panel" });
          return;
        }
      }
    }
    // Until the restore lands (or something else won), the old state isn't a choice.
    if (this.pending) {
      if (this.pending.want !== now && Date.now() < this.pending.until) return;
      this.pending = null;
    }
    if (this.panels[space.id] === now) return;
    this.panels[space.id] = now;
    localStorage.setItem("panels", JSON.stringify(this.panels));
  }

  render() {
    const t = theme();
    const space = spaces().find(p => p.active);
    const stop = (_e, cx) => cx.stop_propagation();
    const panel = find(layout(), "panel"), body = find(layout(), "panel-body");
    const shown = space?.tabs.find(c => c.active)?.id, empty = panes().some(p => p.tab === shown && p.mod === "space-empty");
    this.syncPanel(space, panel, body, shown, empty);
    const button = (id, tip, glyph, on, action) => h_flex().id(id).size(26).flex_none().items_center().justify_center().rounded(6)
      .bg(on ? t.selected : t.canvas).text_color(on ? t.foreground : t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
      .tooltip(tip).on_mouse_down("left", stop).on_click(action).child(glyph);
    const panelButton = ({ id, label, icon }) => {
      const on = panel && !panel.hidden && body?.active === id;
      return button(`panel-${id}`, label, svg(icon).size(15), on, () => {
        if (on) run("layout.hide", { id: "panel" });
        else { run("layout.select", { stack: "panel-body", child: id }); run("layout.show", { id: "panel" }); }
      });
    };
    const lights = window()?.platform === "macos" && !window()?.fullscreen;
    return h_flex().size_full().px(4).gap(2).items_center().when(lights, el => el.justify_end()).children(PANELS.map(panelButton));
  }
}
