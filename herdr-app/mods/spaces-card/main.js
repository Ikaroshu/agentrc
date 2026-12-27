// The shipped spaces mod filled with the cards' background color instead of chrome.
// Workspace spaces: stable colored avatars, worktrees under their checkout,
// grouped by machine, in `hc machine ls` order, when more than one is known. After a space's name, the repo
// its first terminal is in now, only where unusual: branch, ahead/behind. Click to
// show its placeholder's choices, right-click for its menu, drag to reorder; + at the row's right starts a new tab there.
// Under each space, indented, its tabs, a tab of several panes as its panes joined by a bracket; under an agent, its sub-agents.
// Each space also keeps a hidden, settled placeholder tab (the space-empty mod), so closing its
// last listed tab leaves the space open and empty instead of closing it.
// Out of full screen on macOS, the layout's strip above the card leaves the window buttons room.

import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { spaces, machines, panes, agents, terminals, focused, setAgentOrder, run, openOverlay, exec, hc, theme, shared, setShared, watchFolder, window, nextCommand, layout } from "herdr";

// Where a space is now: its first terminal's live folder, else where it was made.
// `ps`: panes(), read once by the caller (each read copies every pane).
function place(s, ps) {
  const tabs = new Set((s.tabs ?? []).map((c) => c.id));
  return ps.find((p) => tabs.has(p.tab) && p.cwd)?.cwd || s.folder;
}
const EMPTY = "space-empty";
const placeholders = (ps) => new Set(ps.filter((p) => p.mod === EMPTY).map((p) => p.tab));
// New spaces ask where they live first (the space-new dialog); Cmd-N runs `spaces-card.new_space`.
const newSpace = (machine) => openOverlay({ mod: "space-new", kind: "dialog", modal: true, width: 460, height: 230, props: machine ? { machine } : {} });
const rowHeight = ({ tree }) => (tree ? 28 : 30);
const where = (s, ps) => JSON.stringify([s.machine ?? null, place(s, ps)]);
const base = (path) => path.replace(/\/+$/, "").split("/").pop();
// Changes made outside Herdr (an editor's save, a commit in another app): looked
// for this often, in repos the list shows, while the window is in front.
const FALLBACK = 60000;

// What a stored color name looks like on an avatar (the same in every mod
// that draws space avatars): one strong color per hue, light and dark alike.
const MARK = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a" };

// A space speaks up only when something in it needs you.
export function glyph(status) {
  return status === "blocked" || status === "done" ? "●" : "·";
}

export function tone(t, status) {
  return t[status] ?? t.unknown;
}

const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}]+/u, "").trim();

function lead(tab, all) {
  const mine = all.filter(p => p.tab === tab.id && p.terminal);
  return mine.find(p => p.program?.agent) ?? mine.find(p => p.focused) ?? mine[0];
}

// A terminal's own title (from its agent report, else OSC title) when it says more than its program and folder do.
function tellingText(raw, l) {
  const live = clean(raw);
  return live && live !== l?.program?.name && live !== l?.terminal && !/^[~/]|^[A-Za-z]:\\/.test(live) && !live.includes("@") && live.toLowerCase() !== l?.program?.key ? live : null;
}

function telling(l, terms) {
  const reported = l?.terminal && terms?.get(l.terminal)?.report?.title;
  return tellingText(reported, l) || tellingText(l?.title, l);
}

function title(tab, l, terms) {
  const live = telling(l, terms);
  return (!tab.named || tab.name === l?.program?.name) && live ? live : tab.name;
}

// A pane reads as the name someone gave it, else as its tab would with it as the lead.
function paneName(p, terms) {
  if (p.name) return p.name;
  if (!p.terminal) return clean(p.title) || p.mod;
  return telling(p, terms) || p.program?.name || clean(p.title) || "shell";
}
const RANK = { blocked: 4, done: 3, working: 2, idle: 1 };
// A sub-agent without a pane isn't in agents(): its raw word, error counting as
// blocked. It's never done: it reports to its parent, and the parent's done is the news.
const kidStatus = (k, listed) => {
  const s = listed.get(k.address) ?? k.status;
  return s === "error" ? "blocked" : s === "done" ? "idle" : s;
};

function duration(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "<1m";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

// The agent's icon from the app's program table: a one-color glyph or a picture.
function icon(p, size, color) {
  if (!p?.icon) return null;
  return p.tint ? svg(p.icon).size(size).flex_none().text_color(color) : image(p.icon).w(size).h(size).flex_none();
}

export default class Spaces extends View {
  init(_props, cx) {
    this.git = {}; // where() -> { name, branch, ahead, behind, repo, linked }, null: not a repo
    this.checked = {}; // where() -> when it was last looked at
    this.unsure = new Set(); // where()s git couldn't answer for (a machine away)
    this.pending = new Set(); // where()s to look at next
    this.busy = {}; // pane -> an agent working or a program in front of its shell
    this.ready = {}; // machine -> its layout was readable at the last look
    this.at = {}; // space -> its where() at the last look
    this.watching = new Map(); // local repos' git folders -> their pending watch
    // Spaces made while this runs wait (at most a moment) for their git, so a
    // worktree appears under its repo instead of jumping there.
    this.shown = new Set(spaces().map((s) => s.id));
    this.born = {};
    this.placing = new Set(); // spaces whose placeholder tab was asked for and hasn't appeared yet
    this.pressed = null;
    this.over = null;
    this.machines = [];
    this.folded = new Set(JSON.parse(localStorage.getItem("machines.folded") ?? "[]"));
    this.foldedTabs = new Set(); // tabs whose sub-agents are hidden
    this.drag = null; // a tab row's press: { id, space, pane, y0, dy, moved, over }
    this.snapUntil = 0; // right after a drop, blocks jump to their new places instead of sliding
    // Each agent's last state and when it changed (ms), kept across restarts; space-empty shows it too.
    this.changed = shared("agents.changed") ?? {};
    cx.timer.every(30000, (cx) => cx.notify());
    this.refreshMachines(cx);
    cx.timer.every(15000, cx => this.refreshMachines(cx));
    // `git status` walks the whole tree, on another machine a process there:
    // only when its answer could have changed (see `due`).
    cx.timer.every(250, (cx) => this.checkNew(cx));
    cx.spawn(async () => { for (;;) if (await nextCommand() === "new_space") newSpace(null); });
  }

  checkNew(cx) {
    const now = Date.now();
    const sp = spaces();
    for (const s of sp) if (!this.shown.has(s.id)) this.born[s.id] ??= now;
    const ps = panes();
    this.keepPlaceholders(sp, ps);
    const due = this.due(now, sp, ps);
    if (due.size) this.refreshGit(due, cx);
    if (sp.some((s) => !this.shown.has(s.id))) cx.notify();
  }

  // Places whose git could have changed: new ones (a new space, a cd), where a
  // command or an agent's turn just ended (a checkout, a commit, edits), those on
  // a machine that is back, and repos in view whose fallback is due.
  due(now, sp, ps) {
    // Moved there: what it knew of that place may be old.
    const at = {};
    for (const s of sp) at[s.id] = where(s, ps);
    const keys = new Set(Object.values(at).filter((k) => JSON.parse(k)[1]));
    const due = new Set([...keys].filter((k) => !(k in this.git)));
    for (const [id, k] of Object.entries(at)) if (this.at[id] && this.at[id] !== k && keys.has(k)) due.add(k);
    this.at = at;
    const spaceOf = {};
    for (const s of sp) for (const t of s.tabs ?? []) spaceOf[t.id] = s;
    const busy = {};
    for (const p of ps) {
      if (!p.terminal || !spaceOf[p.tab]) continue;
      busy[p.pane] = p.status === "working" || !(p.program?.shell || p.program?.agent);
      if (this.busy[p.pane] && !busy[p.pane]) this.sameRepo(at[spaceOf[p.tab].id], keys).forEach((k) => due.add(k));
    }
    this.busy = busy;
    for (const m of machines()) {
      const ready = m.layout === "ready";
      if (ready && this.ready[m.name] === false) for (const k of keys) if (JSON.parse(k)[0] === m.name) due.add(k);
      this.ready[m.name] = ready;
    }
    if (window().active) {
      for (const k of keys) {
        const asks = this.git[k] || this.unsure.has(k);
        if (asks && !this.folded.has(JSON.parse(k)[0]) && now - (this.checked[k] ?? 0) > FALLBACK) due.add(k);
      }
    }
    return due;
  }

  // The placeholder is made without taking the focus, and settled once it's out of view, which
  // keeps tab.next, tab.prev and tab.select by index off it.
  keepPlaceholders(sp, ps) {
    const held = placeholders(ps);
    for (const s of sp) {
      const ph = s.tabs?.find((c) => held.has(c.id));
      if (ph) {
        this.placing.delete(s.id);
        if (!ph.settled && !ph.active) run("tab.settle", { id: ph.id });
      } else if (!this.placing.has(s.id)) {
        this.placing.add(s.id);
        run("tab.new", { space: s.id, mod: EMPTY, name: "empty", focus: false });
      }
    }
  }

  // `key` and the other places in its repo (a commit there moves their ahead/behind).
  sameRepo(key, keys) {
    const repo = this.git[key]?.repo;
    return [key, ...(repo ? [...keys].filter((k) => this.git[k]?.repo === repo) : [])];
  }

  refreshMachines(cx) {
    cx.spawn(async cx => {
      try { const r = await hc(["machine", "ls", "--json"]); if (r.code === 0) this.machines = (JSON.parse(r.stdout).machines ?? []).filter((m) => !m.temporary); } catch {}
      cx.notify();
    });
  }

  // One look at a time, each place once however often it was asked for meanwhile.
  refreshGit(keys, cx) {
    for (const k of keys) this.pending.add(k);
    if (this.refreshing) return;
    this.refreshing = true;
    cx.spawn(async (cx) => {
      while (this.pending.size) {
        const keys = [...this.pending];
        this.pending.clear();
        for (const key of keys) await this.check(key, cx);
      }
      const used = new Set(Object.values(this.git).filter(Boolean).map((g) => JSON.parse(g.repo)).filter(([on]) => !on).map(([, repo]) => repo));
      for (const [repo, w] of this.watching) if (!used.has(repo)) { w.cancel(); this.watching.delete(repo); }
      this.refreshing = false;
      cx.notify();
    });
  }

  // One place's git: branch, ahead/behind, its repo.
  async check(key, cx) {
    const [on, cwd] = JSON.parse(key);
    this.checked[key] = Date.now();
    this.unsure.delete(key);
    try {
      // No optional locks or fsmonitor: a status that touched the index would wake the watch again.
      // Only the branch headers are read, so untracked files (most of the scan in a big repo) are skipped.
      const r = await exec("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", "status", "--porcelain=v2", "--branch", "--untracked-files=no"], { cwd, on });
      if (r.code !== 0) {
        // Only git's own "no" is remembered as no repo; anything else is asked again.
        if (!/not a git repository/i.test(r.stderr)) this.unsure.add(key);
        this.git[key] = null;
        return;
      }
      // The repo's own .git folder names it; a worktree's top differs from it.
      const top = await exec("git", ["rev-parse", "--show-toplevel"], { cwd, on });
      const common = await exec("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd, on });
      const repo = common.stdout.trim();
      const name = repo.endsWith("/.git") ? base(repo.slice(0, -5)) : base(repo).replace(/\.git$/, "");
      const info = { name, branch: null, ahead: 0, behind: 0, repo: JSON.stringify([on, repo]), linked: repo !== `${top.stdout.trim()}/.git` };
      for (const line of r.stdout.split("\n")) {
        if (line.startsWith("# branch.head ")) info.branch = line.slice(14);
        else if (line.startsWith("# branch.ab ")) {
          const [a, b] = line.slice(12).split(" ");
          info.ahead = Math.abs(parseInt(a, 10)) || 0;
          info.behind = Math.abs(parseInt(b, 10)) || 0;
        }
      }
      this.git[key] = info;
      if (!on) this.watch(repo, cx);
    } catch {
      // Couldn't ask (the machine is away): keep what it showed, look again later.
      this.git[key] ??= null;
      this.unsure.add(key);
    }
  }

  // A loop runs while its watch is the repo's current one.
  watch(repo, cx) {
    if (this.watching.has(repo)) return;
    let w = watchFolder(repo);
    this.watching.set(repo, w);
    cx.spawn(async (cx) => {
      try {
        for (;;) {
          await w;
          if (this.watching.get(repo) !== w) return;
          w = watchFolder(repo);
          this.watching.set(repo, w);
          const mine = JSON.stringify([null, repo]);
          this.refreshGit(Object.keys(this.git).filter((k) => this.git[k]?.repo === mine), cx);
        }
      } catch { if (this.watching.get(repo) === w) this.watching.delete(repo); }
    });
  }

  // Stamps agents whose state changed. Done and idle count as one: looking at a
  // finished agent turns done into idle, and looking isn't the agent doing anything.
  track(list, now) {
    let dirty = false;
    for (const a of list) {
      const s = a.status === "done" ? "idle" : a.status;
      if (this.changed[a.address]?.s === s) continue;
      this.changed[a.address] = { s, at: now };
      dirty = true;
    }
    if (!dirty) return;
    // Gone and old: the list alone is empty right after a start.
    const listed = new Set(list.map((a) => a.address));
    for (const [k, c] of Object.entries(this.changed)) if (!listed.has(k) && now - c.at > 30 * 86400000) delete this.changed[k];
    setShared("agents.changed", { ...this.changed });
  }

  // Live sub-agents of `addr`, depth first, each with the tree lines in front of it.
  tree(all, addr, lead = []) {
    const kids = all.filter((k) => k.parent === addr && k.state === "live");
    return kids.flatMap((k, i) => {
      const last = i === kids.length - 1;
      return [
        { t: k, lines: [...lead, last ? "└" : "├"] },
        ...this.tree(all, k.address, [...lead, last ? "" : "│"]),
      ];
    });
  }

  status(t, a) {
    const color = t[a.status] ?? t.dim;
    if (a.status === "working") return svg("mods/workspace-chrome/spinner.svg").size(12).mx(1).flex_none().text_color(t.working).spin(900);
    if (a.status === "blocked") return div().flex_none().px(6).h(18).rounded(5).bg(t.blocked + "26").text_size(10.5).font_semibold().text_color(t.blocked).flex().items_center().child("Needs you");
    // Idle: a ring; done: a dot.
    if (a.status === "idle") return div().size(7).mx(3).flex_none().rounded(4).border(1.5).border_color(t.idle ?? t.dim);
    return div().size(7).mx(3).flex_none().rounded(4).bg(a.status === "done" ? color : t.dim + "00");
  }

  // The fold chevron; folded, the count of rows it hides too, colored by the most urgent one.
  fold(key, rows, t) {
    const top = rows.map((r) => r.status).reduce((m, s) => ((RANK[s] ?? 0) > (RANK[m] ?? 0) ? s : m), null);
    const open = !this.foldedTabs.has(key);
    return div()
      .id(`fold-${key}`)
      .h(18)
      .px(3)
      .gap(3)
      .flex()
      .items_center()
      .rounded(4)
      .text_size(11)
      .text_color(open ? t.dim : (t[top] ?? t.dim))
      .cursor_pointer()
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => {
        cx.stop_propagation();
        open ? this.foldedTabs.add(key) : this.foldedTabs.delete(key);
        cx.notify();
      })
      .child(svg(`mods/workspace-chrome/chevron-${open ? "down" : "right"}.svg`).size(11).flex_none())
      .when(!open, (el) => el.child(String(rows.length)));
  }

  // A space's tabs, their icons lined up under the space's name, each followed by its agents'
  // sub-agents. A tab of several panes shows a row per pane instead, joined by a rounded bracket.
  // Each tab's rows are one block; a dragged block follows the pointer and the others slide aside.
  // A tab reads as its name when someone named it, else as its agent's own title; an automatic
  // number says nothing, so it reads as its program unless two would then read the same.
  tabRows({ w, tree }, ctx, t) {
    const hidden = placeholders(ctx.ps);
    const tabs = (w.tabs ?? []).filter((c) => (!c.settled || c.active) && !hidden.has(c.id));
    const labels = new Map(tabs.map((c) => [c.id, title(c, lead(c, ctx.ps), ctx.terms)]));
    const numbered = [...labels.values()].filter((l) => /^\d+$/.test(l)).length;
    const indent = tree ? 52 : 33;
    const kids = (a) => this.tree(ctx.all, a.address).map((s) => ({ status: kidStatus(s.t, this.listed), s }));
    const blocks = tabs.map((c) => {
      const agents = ctx.list.filter((a) => a.tab === c.id);
      const mine = ctx.ps.filter((p) => p.tab === c.id);
      if (mine.length < 2) {
        const l = lead(c, ctx.ps), label = labels.get(c.id);
        const name = /^\d+$/.test(label) && numbered < 2 ? l?.program?.name || label : label;
        const agent = agents.find((a) => a.pane === l?.pane);
        const subs = agents.flatMap(kids);
        const row = this.tabRow(c, w, { l, agent, name, subs, fold: c.id, status: c.status }, null, ctx, indent, t);
        const shownSubs = this.foldedTabs.has(c.id) ? [] : subs;
        return { c, h: 28 + 26 * shownSubs.length, rows: [row, ...shownSubs.map(({ s }) => this.subRow(t, s, ctx.shown, indent + 6))] };
      }
      // Each row draws its piece of the bracket: the first curves in at the top, the last at the bottom.
      let h = 0;
      const group = mine.flatMap((p) => {
        const agent = agents.find((a) => a.pane === p.pane), subs = agent ? kids(agent) : [], fold = `pane-${p.pane}`;
        const row = (rail) => this.tabRow(c, w, { l: p, agent, name: paneName(p, ctx.terms), subs, fold, status: agent?.status, pane: p }, rail, ctx, indent, t);
        const shownSubs = this.foldedTabs.has(fold) ? [] : subs;
        h += 28 + 26 * shownSubs.length;
        return [row, ...shownSubs.map(({ s }) => (rail) => this.subRow(t, s, ctx.shown, indent + 6, rail, indent - 16))];
      });
      return { c, h, rows: group.map((draw, i) => draw(i === 0 ? "╭" : i === group.length - 1 ? "╰" : "│")) };
    });
    const shift = this.dragShifts(w, blocks);
    const sliding = Date.now() > this.snapUntil;
    return blocks.map(({ c, rows }) => {
      const dragged = this.drag?.moved && this.drag.id === c.id;
      return v_flex().id(`tab-block-${c.id}`).flex_none().relative().top(shift.get(c.id) ?? 0)
        .when(dragged, (el) => el.rounded(8).bg(t.raised).shadow_md())
        .when(!dragged && sliding, (el) => el.transition("top", { duration: 160, easing: "ease-out" }))
        .children(rows);
    });
  }

  // While a tab of `w` is dragged: each block's offset, the dragged one's following the pointer
  // within its space's tabs, and in `this.drag.over` the tab whose place it would take.
  dragShifts(w, blocks) {
    const d = this.drag, from = blocks.findIndex((b) => b.c.id === d?.id);
    const shift = new Map();
    if (!d?.moved || d.space !== w.id || from < 0) return shift;
    const tops = [];
    blocks.reduce((y, b) => (tops.push(y), y + b.h), 0);
    const end = tops.at(-1) + blocks.at(-1).h, h = blocks[from].h;
    const dy = Math.max(-tops[from], Math.min(end - tops[from] - h, d.dy));
    const middle = tops[from] + dy + h / 2;
    const to = blocks.filter((b, k) => k !== from && tops[k] + b.h / 2 < middle).length;
    d.over = to === from ? null : blocks[to].c.id;
    blocks.forEach((b, k) => {
      if (k === from) shift.set(b.c.id, dy);
      else if (from < k && k <= to) shift.set(b.c.id, -h);
      else if (to <= k && k < from) shift.set(b.c.id, h);
    });
    return shift;
  }

  // A release ends a tab row's press: no drag is a click on that row, a drag moves the tab.
  drop(cx) {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    if (!d.moved) {
      run("tab.select", { id: d.id });
      if (d.pane) run("pane.focus", { pane: d.pane });
    } else if (d.over) {
      const tabs = spaces().find((s) => s.id === d.space)?.tabs ?? [];
      run("tab.move", { id: d.id, index: tabs.findIndex((x) => x.id === d.over) + 1 });
    }
    this.snapUntil = Date.now() + 300;
    cx.notify();
  }

  // Tree lines in front of a row: one column per level.
  lines(lines, t) {
    return lines.map((l) => div().self_start().mt(-4).w(9).h(17).mr(4).flex_none()
      .when(Boolean(l), (el) => el.border_l(1.5).border_color(t.input))
      .when(l === "└" || l === "├", (el) => el.border_b(1.5).rounded_bl(6)));
  }

  // One row's piece of the bracket joining a tab's panes, the row's full height.
  rail(kind, t) {
    const line = (el) => el.border_l(1.5).border_color(t.input);
    if (kind === "│") return line(div().self_stretch().w(7).flex_none());
    const curve = kind === "╭"
      ? line(div().flex_1().border_t(1.5).rounded_tl(6))
      : line(div().flex_1().border_b(1.5).rounded_bl(6));
    return v_flex().self_stretch().w(7).flex_none().children(kind === "╭" ? [div().flex_1(), curve] : [curve, div().flex_1()]);
  }

  // A tab's row, or with `pane` one of its several panes' rows, after its piece of the bracket.
  // Click to show (a pane: and focus it), double-click to rename the tab, drag up or down among
  // its space's tabs to move it, right-click for the tab's menu; on hover, × closes it. The shown
  // tab's focused pane is the highlighted one.
  tabRow(c, w, { l, agent, name, subs, fold, status, pane }, rail, ctx, indent, t) {
    const shown = c.active && w.active, on = shown && (!pane || pane.focused), key = pane ? `pane-${pane.pane}` : c.id;
    const hovered = this.hovered === key;
    const pic = pane && !pane.terminal
      ? svg("mods/workspace-chrome/file-text.svg").size(16).flex_none().text_color(t.muted)
      : icon(l?.program, 16, t.muted) ?? svg("icons/shell.svg").size(16).flex_none().text_color(t.muted);
    const when = agent && this.changed[agent.address]?.at;
    const quiet = !shown && (!status || status === "idle");
    const folder = pane?.cwd && pane.cwd !== ctx.here ? base(pane.cwd) : null;
    return h_flex()
      .id(`tab-${key}`)
      .pl(rail ? indent - 16 : indent)
      .pr(8)
      .h(28)
      .flex_none()
      .rounded(8)
      .items_center()
      .gap(9)
      .when(on, (el) => el.bg(t.selected))
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_hover((over, cx) => {
        if (over) this.hovered = key;
        else if (this.hovered === key) this.hovered = null;
        cx.notify();
      })
      .on_mouse_down("left", (e) => {
        this.drag = { id: c.id, space: w.id, pane: pane?.pane, y0: e.position.y, dy: 0, moved: false, over: null };
        if (e.click_count === 2) run("tab.rename", { id: c.id });
      })
      .on_mouse_down("right", () => openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: c.id, space: w.id } } }))
      .when(Boolean(rail), (el) => el.child(this.rail(rail, t)))
      .child(pic)
      .child(h_flex().flex_1().min_w(0).gap(6).items_center()
        .child(div().min_w(0).truncate().when(Boolean(folder), (el) => el.flex_shrink(0).max_w(150)).text_color(quiet ? t.muted : t.foreground).child(name))
        .when(Boolean(folder), (el) => el.child(div().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(folder))))
      .when(subs.length > 0, (el) => el.child(this.fold(fold, subs, t)))
      .when(hovered, (el) => el.child(div().id(`tab-close-${key}`).flex_none().p(2).rounded(4).text_color(t.dim)
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click((_e, cx) => { cx.stop_propagation(); run(pane ? "pane.close" : "tab.close", pane ? { pane: pane.pane } : { id: c.id }); })
        .child(svg("mods/pane/close.svg").size(12))))
      .when(!hovered && Boolean(when), (el) => el.child(div().flex_none().text_size(11).text_color(t.dim).child(duration(ctx.now - when))))
      .when(Boolean(agent), (el) => el.child(this.status(t, { status })));
  }

  // Inside a tab's bracket, `rail` is its piece of it, drawn at `railAt`.
  subRow(t, s, shown, indent, rail, railAt) {
    const k = s.t;
    const pic = icon(k.program, 14, t.foreground);
    const on = k.address === shown;
    return h_flex()
      .id(`sub-${k.address}`)
      .pl(rail ? railAt : indent)
      .pr(8)
      .rounded(8)
      .h(26)
      .flex_none()
      .items_center()
      .text_size(12.5)
      .when(on, (el) => el.bg(t.raised))
      .hover((s) => s.bg(t.hover))
      .on_click(() => run("terminal.peek", { terminal: k.address }))
      .when(Boolean(rail), (el) => el.child(this.rail(rail, t).mr(indent - railAt - 7)))
      .children(this.lines(s.lines, t))
      .when(Boolean(pic), el => el.child(div().mr(8).child(pic)))
      .child(div().flex_1().truncate().text_color(on ? t.foreground : t.muted).child(k.name || k.template || k.program?.name || k.address))
      .child(this.status(t, { status: kidStatus(k, this.listed) }));
  }

  menu(w) {
    // A popup is as tall as its items; height is only the most.
    openOverlay({ mod: "menu", kind: "popup", width: 200, height: 260, props: { tab: "space", target: { id: w.id } } });
  }

  // Spaces in order, each worktree space moved under its main checkout's.
  ordered() {
    const sp = spaces(), ps = panes();
    const ready = (w) => this.shown.has(w.id) || where(w, ps) in this.git || Date.now() - (this.born[w.id] ??= Date.now()) > 1500;
    for (const w of sp) if (!this.shown.has(w.id) && ready(w)) this.shown.add(w.id);
    const list = sp.map((w, i) => ({ w, i, g: this.git[where(w, ps)] ?? null })).filter((r) => this.shown.has(r.w.id));
    const mains = new Set(list.filter((r) => r.g && !r.g.linked).map((r) => r.g.repo));
    const nested = (r) => r.g?.linked && mains.has(r.g.repo);
    const out = [];
    const placed = new Set(); // repos whose worktrees are listed (under the first of its spaces)
    for (const r of list) {
      if (nested(r)) continue;
      out.push({ ...r, tree: null });
      if (!r.g || r.g.linked || placed.has(r.g.repo)) continue;
      placed.add(r.g.repo);
      const kids = list.filter((k) => nested(k) && k.g.repo === r.g.repo);
      kids.forEach((k, n) => out.push({ ...k, tree: n === kids.length - 1 ? "└─" : "├─" }));
    }
    return out;
  }

  // The rows, under a header per machine once one isn't this computer.
  grouped(t, collapsed, ctx) {
    const rows = this.ordered();
    setAgentOrder(rows.flatMap((r) => ctx.list.filter((a) => a.space === r.w.id).map((a) => a.address)));
    const draw = (r) => (collapsed ? [this.compact(r, t)] : [this.row(r, t), ...this.tabRows(r, { ...ctx, here: place(r.w, ctx.ps) }, t)]);
    const remote = [...new Set([...this.machines.map(m => m.name), ...rows.map(r => r.w.machine).filter(Boolean).sort()])];
    const loading = m => {
      const layout = machines().find(k => k.name === m)?.layout;
      return layout === "loading" || (!layout && this.machines.some(k => k.name === m && k.state === "connected"))
        || spaces().some(s => (s.machine ?? null) === m && !this.shown.has(s.id));
    };
    const loadingRow = m => div().id(`machine-loading-${m ?? "local"}`).h(28).flex_none().px(8).text_size(12).text_color(t.dim).child(collapsed ? "…" : "Loading…");
    if (!remote.length) return loading(null) && !rows.length ? [loadingRow(null)] : rows.flatMap(draw);
    const machineNames = [null, ...remote];
    return machineNames.flatMap((m) => {
      const mine = rows.filter((r) => (r.w.machine ?? null) === m);
      const machine = this.machines.find(k => k.name === m);
      const connected = !m || machine?.state === "connected";
      const folded = this.folded.has(m);
      const head = h_flex().id(`machine-${m ?? "local"}`).h(26).flex_none().px(collapsed ? 2 : 8).gap(7).items_center().text_size(11).text_color(t.dim)
        .cursor_pointer().hover(s => s.bg(t.hover))
        .on_click((_e, cx) => {
          folded ? this.folded.delete(m) : this.folded.add(m);
          localStorage.setItem("machines.folded", JSON.stringify([...this.folded]));
          cx.notify();
        })
        .child(svg(`mods/workspace-chrome/${m ? "server" : "monitor"}.svg`).size(13).flex_none())
        .when(!collapsed, el => el.child(div().flex_1().truncate().child(m ?? "This computer"))
          .when(!connected, el => el.child(div().flex_none().child((machine?.state ?? "asleep").replace(/_/g, " "))))
          .when(connected, el => el.child(div().id(`machine-add-${m ?? "local"}`).flex_none().px(4).rounded(4).hover(s => s.bg(t.hover).text_color(t.foreground))
            .on_click((_e, cx) => { cx.stop_propagation(); newSpace(m); }).child("+")))
          .child(div().size(6).rounded(3).flex_none().bg(connected ? t.ansi2 : t.dim))
          .child(svg(`mods/workspace-chrome/chevron-${folded ? "right" : "down"}.svg`).size(11).flex_none()));
      const empty = h_flex().id(`machine-new-${m ?? "local"}`).h(28).flex_none().px(8).gap(7).items_center().rounded(7)
        .text_size(12).text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
        .on_click(() => newSpace(m))
        .child(svg("mods/workspace-chrome/plus.svg").size(12)).when(!collapsed, el => el.child("New space there"));
      return [head, ...(folded ? [] : mine.length ? mine.flatMap(draw) : [loading(m) ? loadingRow(m) : empty])];
    });
  }

  // Only what's unusual, after the name: "herdr \u00b7 spike \u21912 \u21931". The repo or
  // branch goes when the name already says it (a worktree is named after its branch),
  // and master/main go: nearly every space is on one.
  gitTail(g, tree, name, t) {
    const raw = g.branch ?? "detached";
    const same = (a) => a.toLowerCase() === name.toLowerCase();
    const branch = same(raw) || raw === "master" || raw === "main" ? "" : raw;
    const repo = tree || same(g.name) ? "" : g.name;
    const where = [repo, branch].filter(Boolean).join(" \u00b7 ");
    return h_flex()
      .flex_1()
      .min_w(0)
      .gap(5)
      .justify_end()
      .items_center()
      .text_size(11.5)
      .text_color(t.dim)
      .when(Boolean(where), (el) => el.child(div().min_w(0).truncate().child(where)))
      .when(g.ahead > 0, (el) => el.child(div().flex_none().text_color(t.ansi2).child(`\u2191${g.ahead}`)))
      .when(g.behind > 0, (el) => el.child(div().flex_none().text_color(t.ansi1).child(`\u2193${g.behind}`)));
  }

  // Not highlighted: the shown space's shown tab, under it, is.
  row({ w, i, g, tree }, t) {
    const colors = shared("space.colors") ?? {};
    const color = colors[w.id] ?? "ansi6";
    const fill = color.startsWith("#") ? color : (MARK[color] ?? t[color]);
    return v_flex()
      .relative()
      .id(`space-${w.id}`)
      .px(8)
      .h(rowHeight({ tree }))
      .flex_none()
      .justify_center()
      .rounded(8)
      .hover((s) => s.bg(t.hover))
      .when(this.pressed !== null && this.over === i && this.pressed !== i, (el) => el.border_t(2).border_color(t.accent))
      .on_mouse_down("left", () => {
        this.pressed = i;
        this.over = i;
      })
      .on_mouse_up("left", (_e, cx) => {
        const from = this.pressed;
        this.pressed = null;
        // A release with no press on a row (the + takes its press) is no click.
        if (from !== null && from !== i) run("space.move", { id: spaces()[from].id, index: i + 1 });
        else if (from === i) {
          // Always its placeholder's choices, agents or not (panel-switch closes a file viewer there);
          // its tabs are the rows under it.
          const held = placeholders(panes()), ph = w.tabs?.find((c) => held.has(c.id));
          run("space.select", { id: w.id });
          if (ph) run("tab.select", { id: ph.id });
        }
        cx.notify();
      })
      .on_mouse_down("right", () => this.menu(w))
      .child(
        h_flex()
          .gap(9)
          .items_center()
          .when(Boolean(tree), el => el.pl(22).child(svg("mods/workspace-chrome/branch.svg").size(13).text_color(t.dim)))
          .when(!tree, el => el.child(h_flex().size(16).flex_none().rounded(4.5).bg(fill).items_center().justify_center().text_size(9.5).font_bold().text_color("#ffffff").child(w.name[0]?.toUpperCase() ?? "?")))
          .child(div().flex_shrink(0).max_w(150).truncate().text_color(t.foreground).child(w.name))
          .child(g ? this.gitTail(g, tree, w.name, t) : div().flex_1())
          .child(div().id(`space-tab-new-${w.id}`).flex_none().px(4).rounded(4).text_color(t.dim).tooltip("New tab")
            .hover((s) => s.bg(t.hover).text_color(t.foreground))
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .on_click(() => openOverlay({ mod: "new-menu-plus", kind: "popup", at: "pointer", width: 250, height: 512, props: { space: w.id } }))
            .child("+")),
      );
  }

  compact({ w, i }, t) {
    return h_flex()
      .id(`space-${w.id}`)
      .h(26)
      .flex_none()
      .justify_center()
      .gap(4)
      .when(w.active, (el) => el.bg(t.raised))
      .hover((s) => s.bg(t.hover))
      .on_click(() => run("space.select", { id: w.id }))
      .child(div().text_color(w.active ? t.foreground : t.muted).child(String(i + 1)))
      .child(div().text_color(tone(t, w.status)).child(glyph(w.status)));
  }

  // Herdr doesn't re-render mods when the window enters or leaves full screen, but this card resizes then.
  fitLights() {
    const find = (n) => n?.id === "sidebar-lights" ? n : (n?.children ?? []).map(find).find(Boolean);
    const want = window()?.platform === "macos" && !window()?.fullscreen;
    if (Boolean(find(layout())?.hidden) === want) run(want ? "layout.show" : "layout.hide", { id: "sidebar-lights" });
  }

  render() {
    const t = theme();
    const collapsed = shared("sidebar.collapsed") === true;
    const palette = ["ansi6", "ansi3", "ansi4", "ansi5", "ansi2", "ansi1"];
    const sp = spaces();
    const ids = new Set(sp.map(p => p.id));
    const kept = Object.fromEntries(Object.entries(shared("space.colors") ?? {}).filter(([id]) => ids.has(id)));
    let changed = Object.keys(kept).length !== Object.keys(shared("space.colors") ?? {}).length;
    for (const p of sp) {
      if (kept[p.id] || p.name === "~") continue;
      const uses = c => Object.values(kept).filter(v => v === c).length;
      kept[p.id] = palette.reduce((best, c) => uses(c) < uses(best) ? c : best);
      changed = true;
    }
    if (changed) setShared("space.colors", kept);
    const list = agents();
    this.listed = new Map(list.map((a) => [a.address, a.status]));
    const all = terminals();
    const ctx = { list, all, terms: new Map(all.map((term) => [term.address, term])), ps: panes(), shown: focused()?.agent, now: Date.now() };
    this.track(list, ctx.now);
    return v_flex().id("root").size_full().min_h(0).bg(t.background).text_size(13)
      .on_size_change(() => this.fitLights())
      .on_window_mouse_move((e, cx) => {
        if (!this.drag) return;
        this.drag.dy = e.position.y - this.drag.y0;
        if (Math.abs(this.drag.dy) > 3) this.drag.moved = true;
        if (this.drag.moved) cx.notify();
      })
      .on_window_mouse_up("left", (_e, cx) => this.drop(cx))
      .child(v_flex().flex_1().min_h(0).px(8).pt(6).pb(14).overflow_y_scrollbar().mode("always")
        .on_mouse_up("left", (_e, cx) => { this.pressed = null; cx.notify(); })
        .children(this.grouped(t, collapsed, ctx)));
  }
}
