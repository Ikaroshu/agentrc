// The panel card's top row: icons choosing which panel (Files, Graph, Issues) the card shows. The shown
// panel's icon folds the card to a column of these icons, the block then filling the card; any icon
// unfolds it. The card has one fixed width in each state. Each tab keeps its own card: a tab shown for
// the first time keeps the card as it is. `panel-switch.files` (graph, issues) opens that panel from elsewhere.
import { View, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { spaces, panes, run, theme, layout, setShared, nextCommand } from "herdr";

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

// The card's widths: unfolded, and folded to a column of icons and the card's border.
const OPEN = 320, FOLDED = 42, ROW = 36;
// The theme's border color at 35% of its opacity (Herdr derives border with an alpha already, `#rrggbbaa`).
const soft = (c) => c.length === 9 ? c.slice(0, 7) + Math.round(parseInt(c.slice(7), 16) * 0.35).toString(16).padStart(2, "0") : c + "59";

const tree = () => layout();
const isOpen = () => !find(tree(), "panel-body")?.hidden;

function show(id) {
  run("layout.select", { stack: "panel-body", child: id });
  if (isOpen()) return;
  run("layout.show", { id: "panel-body" });
  run("layout.resize", { id: "panel-switch", px: ROW });
  run("layout.resize", { id: "panel", px: OPEN });
}

function fold() {
  run("layout.hide", { id: "panel-body" });
  run("layout.resize", { id: "panel-switch", weight: 1 });
  run("layout.resize", { id: "panel", px: FOLDED });
}

// A card state: the panel shown, or null when folded.
const current = () => (isOpen() ? find(tree(), "panel-body")?.active : null);
const apply = (state) => { if (state !== current()) state ? show(state) : fold(); };
const shownTab = () => spaces().find((p) => p.active)?.tabs.find((c) => c.active)?.id;

// Each tab's card state, kept across restarts; closed tabs drop out on the next write.
const remembered = () => JSON.parse(localStorage.getItem("panel.tabs") ?? "{}");
function remember(tab, state) {
  const open = new Set(spaces().flatMap((p) => (p.tabs ?? []).map((c) => c.id)));
  const kept = Object.fromEntries(Object.entries(remembered()).filter(([id]) => open.has(id)));
  localStorage.setItem("panel.tabs", JSON.stringify({ ...kept, [tab]: state }));
}

function choose(state) {
  const tab = shownTab();
  if (tab) remember(tab, state);
  apply(state);
}

export default class PanelSwitch extends View {
  init(_props, cx) {
    cx.spawn(async (cx) => {
      for (;;) {
        const id = await nextCommand();
        if (PANELS.some((p) => p.id === id)) choose(id);
        cx.notify();
      }
    });
  }

  // Arriving at a space's placeholder tab (a click on the space, or its last tab closing) closes a file
  // viewer opened there, unless it holds unsaved edits (file-view decides when it draws).
  leaveViewer() {
    const shown = spaces().find(p => p.active)?.tabs.find(c => c.active)?.id;
    if (shown === this.shown) return;
    this.shown = shown;
    const here = panes().filter(p => p.tab === shown);
    if (here.some(p => p.mod === "space-empty") && here.some(p => p.mod === "file-view")) setShared("file-view.leave", shown);
  }

  // Showing another tab brings back its card.
  followTab() {
    const tab = shownTab();
    if (!tab || tab === this.tab) return;
    this.tab = tab;
    const want = remembered()[tab];
    if (want === undefined) remember(tab, current());
    else apply(want);
  }

  render() {
    const t = theme();
    this.leaveViewer();
    this.followTab();
    const open = isOpen(), active = find(tree(), "panel-body")?.active;
    const button = ({ id, label, icon }) => {
      const on = open && active === id;
      // Unfolded: icon and name; folded: the icon alone, its name on hover.
      const base = open
        ? h_flex().h(26).flex_1().gap(6).text_size(12.5).child(svg(icon).size(14)).child(label)
        : v_flex().size(32).tooltip(label).child(svg(icon).size(16));
      return base.id(`panel-${id}`).items_center().justify_center().rounded(7)
        .when(on, s => s.bg(t.selected)).text_color(on ? t.foreground : t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
        .on_click(() => choose(on ? null : id));
    };
    return open
      ? h_flex().size_full().px(6).gap(2).items_center().border_b(1).border_color(soft(t.border)).children(PANELS.map(button))
      : v_flex().size_full().pt(4).gap(4).items_center().children(PANELS.map(button));
  }
}
