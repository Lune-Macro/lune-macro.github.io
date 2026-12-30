// Turns what the macro sends into what the screens show. No page access here, so it can be tested alone.
"use strict";
const Data = (() => {
  const strip = (t) => String(t).replace(/^\s*(\[[^\]]*\]\s*)+/, "");

  // One update -> { title, more, verb, what }
  function update(text) {
    const [first, ...rest] = strip(text).split("\n");
    const m = /^([A-Z][\w ]{2,24}): (.*)$/.exec(first);
    return { title: first.trim(), more: rest.join("\n").trim(), verb: m ? m[1] : "", what: m ? m[2].split(" - ")[0].trim() : "" };
  }

  // What the macro was doing between updates: gather | honey | other | idle.
  const IDLE = /^(End|Ended|Paused|Pausing|Stopped|Stopping|Disconnected|Closed)$/;
  function doing(u) {
    if (IDLE.test(u.verb)) return { k: "idle", name: "" };
    if (u.verb === "Gathering") return /^Ended/.test(u.what) ? { k: "other", name: "Traveling" } : { k: "gather", name: u.what };
    if (u.verb === "Converting") return /Emptied/.test(u.what) ? { k: "other", name: "Traveling" } : { k: "honey", name: "Making honey" };
    if (!u.verb || /^(Reporting|Completed|Error|Warning|Detected|Planters?|Screenshot)$/.test(u.verb)) return null; // says nothing about what it's doing
    return { k: "other", name: u.verb };
  }
  const GAP = 25 * 60e3; // nothing for this long: it wasn't running, or the updates are gone
  // items oldest first; live = it's running right now
  function timeline(items, from, now, live) {
    const out = [];
    let cur = null;
    const end = (t) => { if (cur && t > cur.a) { cur.b = Math.min(t, now); if (cur.k !== "idle" && cur.b > from) out.push({ ...cur, a: Math.max(cur.a, from) }); } cur = null; };
    let last = NaN;
    for (const i of [...items].sort((x, y) => x.t - y.t)) {
      if (i.t - last > GAP) end(last);
      last = i.t;
      const d = doing(update(i.text));
      if (!d || (cur && cur.k === d.k && cur.name === d.name)) continue;
      end(i.t); cur = { ...d, a: i.t };
    }
    end(live && now - last <= GAP ? now : last);
    return out;
  }
  function totals(segs) { const t = { gather: 0, honey: 0, other: 0 }; for (const s of segs) t[s.k] += s.b - s.a; return t; }

  // ---------- honey over time ----------
  // Points are [time, honey]: read while the app is open, plus the totals in the macro's own reports.
  const EVERY = 20e3, KEEP = 24 * 3600e3;
  function addPoint(pts, t, v) {
    if (!(v > 0)) return false;
    const a = pts[pts.length - 1], b = pts[pts.length - 2];
    if (a && t < a[0]) return false;
    // the last point moves until it's far enough from the one before it
    if (a && b && t - b[0] < EVERY) { a[0] = t; a[1] = v; } else pts.push([t, v]);
    while (pts.length > 2 && (t - pts[0][0] > KEEP || pts.length > 2000)) pts.shift();
    return true;
  }
  function reported(items) {
    const out = [];
    for (const i of items) { const m = /(?:^|\n)Honey: ([\d,]{4,})/.exec(strip(i.text)) || /\nHoney: ([\d,]{4,})/.exec(i.text); if (m) out.push([i.t, +m[1].replace(/,/g, "")]); }
    return out;
  }
  function merge(a, b) {
    const all = [...a, ...b].sort((x, y) => x[0] - y[0]), out = [];
    for (const p of all) if (!out.length || p[0] - out[out.length - 1][0] > 1000) out.push(p);
    return out;
  }
  // At most n points, keeping each slice's first, lowest and highest so spikes and drops survive.
  function thin(pts, n) {
    if (pts.length <= n) return pts;
    const out = [], size = pts.length / Math.floor(n / 3);
    for (let i = 0; i < pts.length; i += size) {
      const s = pts.slice(Math.floor(i), Math.floor(i + size));
      if (!s.length) continue;
      const lo = s.reduce((x, y) => (y[1] < x[1] ? y : x)), hi = s.reduce((x, y) => (y[1] > x[1] ? y : x));
      for (const p of [s[0], lo, hi].sort((x, y) => x[0] - y[0])) if (out[out.length - 1] !== p) out.push(p);
    }
    if (out[out.length - 1] !== pts[pts.length - 1]) out.push(pts[pts.length - 1]);
    return out;
  }

  // ---------- quests ----------
  // "Black Bear: Sunny Journey, 1/3 goals done" then "✅ ..." / "⬜ ..." / "❔ ..." lines
  function quests(text) {
    const out = [];
    for (const line of String(text).split("\n")) {
      const g = /^\s*(✅|⬜|❔|▫️|▫)\s*(.*)$/u.exec(line);
      if (g && out.length) {
        const p = /([\d,.]+)\s*\/\s*([\d,.]+)\s*$/.exec(g[2]), n = (s) => +s.replace(/[,.]/g, "");
        const goal = { text: g[2].trim(), state: g[1] === "✅" ? "done" : g[1] === "❔" ? "unknown" : "todo" };
        if (p && n(p[2]) > 0) { goal.text = g[2].slice(0, p.index).trim(); goal.have = n(p[1]); goal.need = n(p[2]); goal.part = Math.min(1, goal.have / goal.need); }
        if (goal.state === "done") goal.part = 1;
        out[out.length - 1].goals.push(goal);
        continue;
      }
      const q = /^([^:]+): (.*?)(?:, (\d+)\/(\d+) goals done)?$/.exec(line.trim());
      if (q) out.push({ giver: q[1], name: q[2] === "no quest" ? "" : q[2], done: +(q[3] || 0), of: +(q[4] || 0), goals: [] });
    }
    return out;
  }

  // ---------- log ----------
  const BAD = /\b(error|failed|failure|crashed|couldn'?t|can'?t|disconnected|you died|hit a bug)\b/i, WARN = /\b(warning|warn|stuck|retry|retrying|not found|isn'?t|timed? ?out|missed)\b/i;
  function logLine(raw) {
    const m = /^((?:\[[^\]]{4,20}\]\s*)+)(.*)$/.exec(raw), stamp = m ? (/\d{1,2}:\d\d(?::\d\d)?/.exec(m[1]) || [""])[0] : "", text = m ? m[2] : raw;
    return { stamp, text, level: BAD.test(text) ? "err" : WARN.test(text) ? "warn" : "" };
  }
  // The lines of next that come after prev; null when they don't line up (start over).
  function newLines(prev, next) {
    if (!prev.length) return next;
    const tail = prev.slice(-3).join("\n"), n = Math.min(3, prev.length);
    for (let i = next.length - n; i >= 0; i--) if (next.slice(i, i + n).join("\n") === tail) return next.slice(i + n);
    return null;
  }

  // ---------- numbers ----------
  const full = (n) => Math.round(n).toLocaleString("en-US");
  function short(n) {
    const a = Math.abs(n);
    for (const [v, s] of [[1e15, "Qd"], [1e12, "T"], [1e9, "B"], [1e6, "M"], [1e3, "K"]]) if (a >= v) { const x = n / v; return (Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2)).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "") + s; }
    return String(Math.round(n));
  }
  function span(ms) {
    const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    return h ? `${h}h ${String(m).padStart(2, "0")}m` : m ? `${m}m ${String(s % 60).padStart(2, "0")}s` : `${s}s`;
  }
  const mins = (ms) => { const m = Math.round(ms / 60e3); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };

  // Natro commands that shouldn't go out by accident. "restart" restarts the whole PC, not the macro.
  function risky(line) {
    const [c, arg] = line.trim().toLowerCase().split(/\s+/);
    if (c === "restart") return ["Restart your PC?", "This restarts the whole computer, not just Natro. Anything unsaved on it is lost.", "Restart PC"];
    if (c === "close") return ["Close that window?", "Natro closes the window on your PC right away. Anything unsaved in it is lost.", "Close it"];
    if (c === "stop" || c === "reload") return ["Stop Natro?", "The macro stops on your PC. You can start it again from here.", "Stop"];
    if (c === "rejoin") return ["Rejoin the game?", arg ? `Roblox leaves and rejoins, after ${arg} seconds.` : "Roblox leaves and rejoins now.", "Rejoin"];
    return null;
  }
  return { strip, update, doing, timeline, totals, addPoint, reported, merge, thin, quests, logLine, newLines, full, short, span, mins, risky };
})();
if (typeof module !== "undefined") module.exports = Data;
