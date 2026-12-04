// The sidebar panel card's header: buttons choosing which panel (Files, Graph, Issues) shows under it.
import { View, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { spaces, panes, run, theme, layout, setShared } from "herdr";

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

export default class PanelSwitch extends View {
  // Arriving at a space's placeholder tab (a click on the space, or its last tab closing) closes a file
  // viewer opened there, unless it holds unsaved edits (file-view decides when it draws).
  leaveViewer() {
    const shown = spaces().find(p => p.active)?.tabs.find(c => c.active)?.id;
    if (shown === this.shown) return;
    this.shown = shown;
    const here = panes().filter(p => p.tab === shown);
    if (here.some(p => p.mod === "space-empty") && here.some(p => p.mod === "file-view")) setShared("file-view.leave", shown);
  }

  render() {
    const t = theme();
    this.leaveViewer();
    const active = find(layout(), "panel-body")?.active;
    const button = ({ id, label, icon }) => {
      const on = active === id;
      return h_flex().id(`panel-${id}`).h(26).flex_1().gap(6).items_center().justify_center().rounded(6).text_size(12.5)
        .when(on, s => s.bg(t.selected)).text_color(on ? t.foreground : t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
        .on_click(() => run("layout.select", { stack: "panel-body", child: id })).child(svg(icon).size(14)).child(label);
    };
    return h_flex().size_full().px(6).gap(2).items_center().children(PANELS.map(button));
  }
}
