// The sidebar's bottom card: what is left of the Claude, Codex, and Antigravity 5-hour and weekly limits, and when
// each resets. Claude's and Antigravity's limits come live from the `claude.limits` and `agy.limits` labels their
// statusline scripts put on their terminals, on any machine. While no label brings anything new, `claude -p "/usage"`
// or `agy usage --json` is asked instead: built-in commands, so no model call. Codex's come from its app server. A
// click asks all three; a reading that couldn't be renewed dims and shows its age.
import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { terminals, agents, exec, theme, window, checking } from "herdr";

const MINUTE = 60000;
// `/usage` probably asks an address that refuses frequent requests, so no more often than this.
const CLAUDE_EVERY = 15 * MINUTE, CODEX_EVERY = 5 * MINUTE, AGY_EVERY = 5 * MINUTE, STALE = 20 * MINUTE;
const ROWS = [["five_hour", "5h"], ["seven_day", "week"]];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const AGY = ["usage", "--json"];
const CLAUDE = ["-p", "/usage", "--output-format", "json", "--no-session-persistence", "--strict-mcp-config",
  "--settings", '{"remoteControlAtStartup":false,"disableAllHooks":true}', "--max-budget-usd", "0.01"];
// The app server answers only while its input stays open, so the shell holds it until the answer is read.
const CODEX = `coproc codex app-server 2>/dev/null
print -rp -- '{"id":0,"method":"initialize","params":{"clientInfo":{"name":"herdr-usage","version":"0"}}}'
print -rp -- '{"method":"initialized"}'
print -rp -- '{"id":1,"method":"account/rateLimits/read","params":{"excludeResetCreditDetails":true}}'
while read -rp line; do [[ $line == '{"id":1,'* ]] && print -r -- $line && break; done
kill %1`;

// "Current session: 7% used · 12m of 5h · resets Dec 26 at 6:50pm (America/New_York)", in this computer's time zone.
function parseClaude(text) {
  const limit = (name) => {
    const line = text.split("\n").find((l) => l.startsWith(`Current ${name}: `));
    const used = line?.match(/(\d+)% used/);
    if (!used) throw new Error(`claude /usage shows no "${name}" limit: ${text.slice(0, 200)}`);
    const at = line.match(/resets (\w{3}) (\d+)(?:, (\d+))? at (\d+)(?::(\d+))?(am|pm)/);
    if (!at) return { used: Number(used[1]), resets: null };
    const [, month, day, year, hour, minute, half] = at;
    const date = new Date(Number(year ?? new Date().getFullYear()), MONTHS.indexOf(month), Number(day),
      (Number(hour) % 12) + (half === "pm" ? 12 : 0), Number(minute ?? 0));
    return { used: Number(used[1]), resets: date.getTime() };
  };
  return { five_hour: limit("session"), seven_day: limit("week (all models)") };
}

function parseCodex(line) {
  const { primary, secondary } = JSON.parse(line).result.rateLimits;
  const limit = (minutes) => {
    const w = [primary, secondary].find((w) => w?.windowDurationMins === minutes);
    return w && { used: w.usedPercent, resets: w.resetsAt * 1000 };
  };
  return { five_hour: limit(300), seven_day: limit(10080) };
}

function parseAgy(out) {
  const groups = JSON.parse(out).command?.data?.groups ?? [];
  const buckets = groups.flatMap((g) => g.buckets ?? []);
  const limit = (id) => {
    const b = buckets.find((b) => b.id === id);
    if (!b || b.remaining_fraction == null) return null;
    const resets = b.reset_time ? Date.parse(b.reset_time) : NaN;
    return { used: (1 - b.remaining_fraction) * 100, resets: Number.isFinite(resets) ? resets : null };
  };
  return { five_hour: limit("gemini-5h"), seven_day: limit("gemini-weekly") };
}

const over = (w) => w.resets !== null && w.resets <= Date.now();
// A label's windows that haven't reset yet.
function parseLabel(label) {
  const all = Object.entries(JSON.parse(label)).filter(([, w]) => w)
    .map(([id, w]) => [id, { used: w.used_percentage, resets: w.resets_at != null ? w.resets_at * 1000 : null }]);
  return Object.fromEntries(all.filter(([, w]) => !over(w)));
}

// Time to ask again: long enough since the last answer or attempt, or a limit has reset since.
function due({ windows, at, tried }, every) {
  const last = Math.max(at, tried);
  return Date.now() - last >= every || Object.values(windows).some((w) => w && over(w) && last < w.resets);
}

function clock(ms) {
  const at = new Date(ms + MINUTE / 2), minute = at.getMinutes();
  const time = `${at.getHours() % 12 || 12}${minute ? ":" + String(minute).padStart(2, "0") : ""}${at.getHours() < 12 ? "am" : "pm"}`;
  return at.toDateString() === new Date().toDateString() ? time : `${DAYS[at.getDay()]} ${time}`;
}

function age(ms) {
  const m = Math.floor(ms / MINUTE), h = Math.floor(m / 60);
  return h >= 24 ? `${Math.floor(h / 24)}d old` : h ? `${h}h old` : `${m}m old`;
}

export default class Usage extends View {
  init(_props, cx) {
    const saved = JSON.parse(localStorage.getItem("usage") ?? "{}");
    this.claude = { windows: {}, at: 0, ...saved.claude, tried: 0 };
    this.codex = { windows: {}, at: 0, ...saved.codex, tried: 0 };
    this.agy = { windows: {}, at: 0, ...saved.agy, tried: 0 };
    this.seen = saved.seen ?? {}; // terminal:label -> its label at the last look
    this.codexWorking = new Set();
    this.agyWorking = new Set();
    if (checking()) return;
    this.refresh(cx);
    cx.timer.every(5000, (cx) => this.tick(cx));
    cx.timer.every(MINUTE, (cx) => cx.notify());
  }

  save() {
    const { claude, codex, agy, seen } = this;
    localStorage.setItem("usage", JSON.stringify({ claude, codex, agy, seen }));
  }

  tick(cx) {
    if (!window()?.visible) return;
    if (due(this.claude, CLAUDE_EVERY)) this.askClaude(cx);
    const allAgents = agents();
    const codexWorking = new Set(allAgents.filter((a) => a.program.key === "codex" && a.status === "working").map((a) => a.address));
    const codexEnded = [...this.codexWorking].some((a) => !codexWorking.has(a));
    this.codexWorking = codexWorking;
    if (codexEnded || due(this.codex, CODEX_EVERY)) this.askCodex(cx);
    const agyWorking = new Set(allAgents.filter((a) => a.program.key === "antigravity" && a.status === "working").map((a) => a.address));
    const agyEnded = [...this.agyWorking].some((a) => !agyWorking.has(a));
    this.agyWorking = agyWorking;
    if (agyEnded || due(this.agy, AGY_EVERY)) this.askAgy(cx);
  }

  refresh(cx) {
    this.askClaude(cx);
    this.askCodex(cx);
    this.askAgy(cx);
  }

  askClaude(cx) {
    this.ask(cx, this.claude, () => exec("claude", CLAUDE), (out) => parseClaude(JSON.parse(out).result));
  }

  askCodex(cx) {
    this.ask(cx, this.codex, () => exec("zsh", ["-fc", CODEX]), parseCodex);
  }

  askAgy(cx) {
    this.ask(cx, this.agy, () => exec("agy", AGY), parseAgy);
  }

  ask(cx, source, command, parse) {
    source.tried = Date.now();
    cx.spawn(async (cx) => {
      source.windows = parse((await command()).stdout);
      source.at = Date.now();
      this.save();
      cx.notify();
    });
  }

  // Each session's label holds the limits from its own last response, so an idle session's can be old: a window
  // counts only when it changed since the last look at that terminal, which means that session just got a response.
  readLabels() {
    let changed = false;
    const sources = [["claude.limits", this.claude], ["agy.limits", this.agy]];
    for (const { address, labels } of terminals()) {
      for (const [name, target] of sources) {
        const label = labels?.[name];
        const key = `${address}:${name}`;
        if (!label || label === this.seen[key]) continue;
        const now = parseLabel(label), before = parseLabel(this.seen[key] ?? "{}");
        if (!Object.keys(now).length) continue;
        for (const [id, w] of Object.entries(now)) {
          if (w.used === before[id]?.used && w.resets === before[id]?.resets) continue;
          target.windows[id] = w;
          target.at = Date.now();
        }
        this.seen[key] = label;
        changed = true;
      }
    }
    if (!changed) return;
    this.seen = Object.fromEntries(Object.entries(this.seen).filter(([, label]) => Object.keys(parseLabel(label)).length));
    this.save();
  }

  render() {
    const t = theme();
    this.readLabels();
    const provider = (name, { windows, at }) => {
      const stale = Date.now() - at > STALE;
      return v_flex().gap(3).when(stale, (s) => s.opacity(0.5)).children(ROWS.map(([id, label], i) => {
        const w = windows[id];
        const left = !w ? null : over(w) ? 100 : 100 - Math.round(w.used);
        const color = left <= 10 ? t.blocked : left <= 25 ? t.working : t.done;
        return h_flex().h(18).gap(8).items_center().text_size(12).text_color(t.muted)
          .child(i === 0 ? div().w(46).flex_none().text_color(t.foreground).child(name)
            : div().w(46).flex_none().text_size(11).text_color(t.dim).child(stale && at ? age(Date.now() - at) : ""))
          .child(div().w(30).flex_none().text_color(t.dim).child(label))
          .child(h_flex().h(4).flex_1().rounded(2).bg(t.selected)
            .when(left > 0, (s) => s.child(div().h(4).w(`${left}%`).rounded(2).bg(color))))
          .child(h_flex().w(34).flex_none().justify_end().text_color(t.foreground).child(left === null ? "–" : `${left}%`))
          .child(h_flex().w(66).flex_none().justify_end().text_size(11).text_color(t.dim)
            .child(w?.resets && !over(w) ? clock(w.resets) : ""));
      }));
    };
    return v_flex().id("usage").size_full().px(12).justify_center().gap(8).tooltip("Remaining limits and reset times. Click to refresh.")
      .on_click((_e, cx) => this.refresh(cx))
      .child(provider("Claude", this.claude))
      .child(provider("Codex", this.codex))
      .child(provider("Agy", this.agy));
  }
}
