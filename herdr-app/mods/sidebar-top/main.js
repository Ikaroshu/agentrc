// The sidebar card's top row: buttons choosing what the card shows under it, the spaces or a panel
// (Files, Graph, Issues; clicking the shown panel's button again goes back to the spaces). They sit at
// the right beside the macOS window buttons (the layout puts those inside the card), or at the left in
// full screen, where those are gone. Panes name their own program, folder and branch in their headers.
import { View, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { spaces, panes, run, theme, layout, setShared, window } from "herdr";

const SPACES = { id: "spaces", label: "Spaces", icon: "mods/workspace-chrome/layers.svg" };
// The panels the card can show instead of the spaces.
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

// The theme's border color at 35% of its opacity (Herdr derives border with an alpha already, `#rrggbbaa`).
const soft = (c) => c.length === 9 ? c.slice(0, 7) + Math.round(parseInt(c.slice(7), 16) * 0.35).toString(16).padStart(2, "0") : c + "59";

const show = (id) => run("layout.select", { stack: "sidebar-body", child: id });

export default class SidebarTop extends View {
  init() {
    this.panels = JSON.parse(localStorage.getItem("panels") ?? "{}");
  }

  // The panel is remembered per space: switching shows that space's choice (the spaces if it never
  // had one), and opening or closing it records it. Arriving at a space's placeholder tab (`empty`: a
  // click on the space, or its last tab closing) shows the spaces instead, leaving only the
  // placeholder's choices.
  syncPanel(space, body, shown, empty) {
    if (!space || !body) return;
    const now = body.active === SPACES.id ? null : body.active ?? null;
    const arrived = shown !== this.shown;
    this.shown = shown;
    // A file viewer opened there goes too, unless it holds unsaved edits (file-view decides when it draws).
    if (arrived && empty && panes().some(p => p.tab === shown && p.mod === "file-view")) setShared("file-view.leave", shown);
    if (space.id === this.space && arrived && empty && now) {
      this.pending = { want: null, until: Date.now() + 1000 };
      show(SPACES.id);
      return;
    }
    if (space.id !== this.space) {
      const first = this.space === undefined;
      this.space = space.id; this.pending = null;
      if (!(first && !(space.id in this.panels))) {
        const stored = this.panels[space.id] ?? null, want = !empty && PANELS.some(p => p.id === stored) ? stored : null;
        if (want !== now) {
          this.pending = { want, until: Date.now() + 1000 };
          show(want ?? SPACES.id);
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
    const body = find(layout(), "sidebar-body");
    const shown = space?.tabs.find(c => c.active)?.id, empty = panes().some(p => p.tab === shown && p.mod === "space-empty");
    this.syncPanel(space, body, shown, empty);
    const button = (id, tip, glyph, on, action) => h_flex().id(id).size(26).flex_none().items_center().justify_center().rounded(6)
      .when(on, s => s.bg(t.selected)).text_color(on ? t.foreground : t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
      .tooltip(tip).on_mouse_down("left", stop).on_click(action).child(glyph);
    const viewButton = ({ id, label, icon }) => {
      const on = body?.active === id;
      return button(`view-${id}`, label, svg(icon).size(15), on, () => show(on ? SPACES.id : id));
    };
    const lights = window()?.platform === "macos" && !window()?.fullscreen;
    return h_flex().size_full().px(6).gap(2).items_center().border_b(1).border_color(soft(t.border))
      .when(lights, el => el.justify_end()).children([SPACES, ...PANELS].map(viewButton));
  }
}
