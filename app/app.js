"use strict";
(() => {
  const VERSION = "1.0.2";
  const $ = (id) => document.getElementById(id);
  const el = (t, c, text) => { const e = document.createElement(t); if (c) e.className = c; if (text != null) e.textContent = text; return e; };
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const { full, short, span, mins } = Data;
  const NS = "http://www.w3.org/2000/svg";
  const svg = (tag, a = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); e.append(...kids); return e; };
  function icon(name, size = 24) {
    const d = Art.icons[name], solid = d.startsWith("F ");
    return svg("svg", { width: size, height: size, viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("path", solid ? { d: d.slice(2), fill: "currentColor" } : { d, fill: "none", stroke: "currentColor", "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round" }));
  }
  document.querySelectorAll("[data-icon]").forEach((e) => { const i = icon(e.dataset.icon); e.tagName === "I" ? e.replaceWith(i) : e.prepend(i); });
  document.querySelectorAll("[data-mark]").forEach((e) => e.append(svg("svg", { width: 118, height: 82, viewBox: "8 15.5 48 33", role: "img", "aria-label": "Relay" }, svg("path", { d: Art.mark[0], fill: "#ff9a1f" }), svg("path", { d: Art.mark[1], fill: "var(--text)" }))));

  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const phone = window.LuneAndroid; // the Android app: notifications and saving go through it
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const buzz = () => { try { phone?.haptic?.(); } catch {} };
  const canPush = () => !!phone || Core.push.ok();

  // ---------- what's saved ----------
  let pcs = read("pcs", []); // [{ code, room, name, level, kind, named }]
  const nice = (n) => (n === "NatroFork" ? "Natro" : n); // older add-ons send the old name
  for (const p of pcs) { p.kind ||= /^Natro/.test(p.name) ? "natro" : "lune"; p.name = nice(p.name); }
  if (pcs.length) write("pcs", pcs);
  const NAME = { lune: "Lune", natro: "Natro" };
  let mode = read("mode", "") || pcs[0]?.kind || ""; // which macro the app is set to; each has its own PCs
  const mine = () => pcs.filter((p) => p.kind === mode);
  const savePCs = () => { write("pcs", pcs); };
  function useMode(m) { mode = m; write("mode", m); document.documentElement.dataset.mode = m; }

  let cur = null, link = null, st = null, host = false, net = "connecting", items = [], pts = [], tab = "now", installer = null, gen = 0, lastSeen = 0;
  const KEEP = 300, errors = [];
  const oops = (m) => { errors.push(new Date().toISOString().slice(11, 19) + " " + String(m).slice(0, 200)); if (errors.length > 20) errors.shift(); };
  addEventListener("error", (e) => oops(e.message + " " + (e.filename || "").split("/").pop() + ":" + e.lineno));
  addEventListener("unhandledrejection", (e) => oops(e.reason?.message || e.reason));

  // ---------- small helpers ----------
  let toastT;
  function toast(t, bad) {
    const e = $("toast"), top = [...document.querySelectorAll("dialog[open]")].pop() || document.body;
    if (e.parentNode !== top) top.append(e); // a dialog covers everything outside it
    e.textContent = t; e.className = bad ? "on bad" : "on"; clearTimeout(toastT); toastT = setTimeout(() => (e.className = ""), bad ? 4500 : 2500);
  }
  document.querySelectorAll("dialog").forEach((d) => {
    d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-close]")) d.close(); });
    d.addEventListener("close", () => { if ($("toast").parentNode === d) document.body.append($("toast")); });
  });
  function ask(title, body, ok, { danger = true, value } = {}) {
    $("a-t").textContent = title; $("a-b").textContent = body; $("a-ok").textContent = ok; $("a-ok").className = "btn " + (danger ? "danger" : "accent");
    const input = $("a-in"); input.hidden = value === undefined; input.value = value ?? ""; input.setAttribute("aria-label", title);
    const d = $("d-ask"); d.returnValue = ""; d.showModal(); if (value !== undefined) input.select();
    return new Promise((r) => {
      const yes = () => d.close("yes");
      $("a-ok").onclick = yes; input.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); yes(); } }; // or the same press lands on the button behind it
      d.onclose = () => r(d.returnValue === "yes" && (value === undefined || input.value.trim()));
    });
  }
  const PAGES = ["pick", "pair", "code", "find", "app", "set", "dev"];
  let page = "";
  function show(id, move) {
    page = id;
    for (const x of PAGES) $(x).hidden = x !== id;
    const e = $(id); e.classList.toggle("in", !!move); if (id !== "app") { const v = e.querySelector(".view") || e; if (move) v.scrollTop = 0; }
    seen();
  }
  function empty(iconName, title, text) { const e = el("div", "empty"); e.append(icon(iconName, 44), el("b", "", title), text); return e; }
  const clockTime = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

  // ---------- which macro ----------
  function switchTo(m) {
    useMode(m);
    const last = read("last-" + m, ""), p = mine().find((x) => x.room === last) || mine()[0];
    if (p) return open(p.room);
    leave(); showPair();
  }
  function leave() { gen++; link?.close(); link = null; cur = null; st = null; host = false; if (phone) phone.showing(""); }
  document.querySelectorAll(".choice").forEach((b) => (b.onclick = () => switchTo(b.dataset.mode)));
  const natroOK = () => pcs.some((p) => p.kind === "natro");
  function natroShown() { document.querySelector('.choice[data-mode="natro"]').hidden = !natroOK(); }
  natroShown();

  // ---------- pairing ----------
  let backTo = ""; // where Back goes from pairing: settings, or nowhere on the first open
  function showPair(from) {
    if (!mode && !natroOK()) useMode("lune");
    if (!mode) return show("pick");
    backTo = from || "";
    $("p-back").hidden = !from && !mine().length && !natroOK();
    const n = NAME[mode], step = (...x) => { const l = el("li"), s = el("span"); s.append(...x); l.append(s); return l; }, b = (t) => el("b", "", t);
    $("p-title").textContent = `Pair with ${n}`;
    $("p-steps").replaceChildren(...(mode === "natro"
      ? [step("Open your Natro folder on your PC"), step("Run ", b("PHONE APP.bat")), step("Scan the code it shows")]
      : [step("Open Lune on your PC"), step("Go to ", b("Settings"), ", then ", b("Phone app"), ", and turn it on"), step("Scan the code it shows")]));
    $("p-other").textContent = `I use ${mode === "natro" ? "Lune" : "Natro"} instead`; $("p-other").hidden = !!from || (mode !== "natro" && !natroOK());
    show("pair", true);
  }
  $("p-other").onclick = () => switchTo(mode === "natro" ? "lune" : "natro");
  $("p-back").onclick = () => { if (backTo === "set") return showSet(); if (mine().length) return open(cur?.room || mine()[0].room); if (natroOK()) show("pick", true); };
  $("p-type").onclick = () => showCode();
  function showCode(problem) { $("p-err").textContent = problem || ""; show("code", true); if (!problem) { $("p-code").value = ""; count(); } $("p-code").focus({ preventScroll: true }); }
  $("c-back").onclick = () => showPair(backTo);
  const GROUPS = /^(.{5})(.{1,5})?(.{1,5})?(.{1,5})?(.{1,6})?.*$/;
  function count() { const c = Core.codeFrom($("p-code").value) || Core.clean($("p-code").value); $("c-count").textContent = `${c.length} of 26`; return c; }
  $("p-code").oninput = (e) => {
    const box = e.target, raw = box.value, c = count(); $("p-err").textContent = "";
    // tidy into groups while typing at the end, never while editing the middle
    if (box.selectionStart === raw.length && !/pair=/.test(raw) && c.length <= 26 && e.inputType !== "deleteContentBackward") box.value = c.length > 5 ? c.replace(GROUPS, (_, ...g) => g.slice(0, 5).filter(Boolean).join("-")) : c;
  };
  $("p-code").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); $("c-form").requestSubmit(); } };
  $("c-form").onsubmit = (e) => {
    e.preventDefault();
    const n = Core.clean($("p-code").value).length;
    if (Core.codeFrom($("p-code").value)) pair($("p-code").value);
    else $("p-err").textContent = n > 26 ? `That's ${n} characters. A code has 26.` : `The code has 26 letters and numbers. ${26 - n} more to go.`;
  };

  // The cell shows how pairing is going: a runner around it, filled when it worked, dashed when nothing's there.
  const HEX = "M48 10a44 44 0 1 1 0 88a44 44 0 1 1 0-88Z";
  function cell(kind) {
    const s = svg("svg", { width: 96, height: 108, viewBox: "0 0 96 108", "aria-hidden": "true", fill: "none", "stroke-width": 7 });
    if (kind === "wait") s.append(svg("path", { d: HEX, class: "track" }), svg("path", { d: HEX, class: "go", pathLength: 300 }));
    if (kind === "done") s.append(svg("path", { d: HEX, class: "full" }), svg("path", { d: "M28 55L43 70L69 40", class: "tick" }));
    if (kind === "none") s.append(svg("path", { d: HEX, class: "none" }));
    $("f-cell").replaceChildren(s);
  }
  let probe = null, probeT = 0;
  const endProbe = () => { clearTimeout(probeT); probe?.close(); probe = null; };
  async function pair(text) {
    const code = Core.codeFrom(text);
    if (!code) { showCode("That isn't a full pairing code. It has 26 letters and numbers."); return; }
    const ch = await Core.channel(code), had = pcs.find((p) => p.room === ch.room);
    navigator.storage?.persist?.();
    if (had) { await open(had.room); toast("That PC is already paired"); return; }
    const want = mode || "lune", n = NAME[want], where = backTo;
    const save = (kind) => { const k = NAME[kind] ? kind : want; pcs.push({ code, room: ch.room, name: NAME[k], level: "off", kind: k }); savePCs(); return k; };
    const buttons = (...b) => $("f-foot").replaceChildren(...b.map(([t, c, f]) => { const x = el("button", "btn " + c, t); x.onclick = f; return x; }));
    const cancel = ["Cancel", "plain", () => { endProbe(); showPair(where); }];
    let done = false;
    const looking = (title, body) => { cell("wait"); $("f-title").textContent = title; $("f-text").textContent = body; buttons(cancel); };
    const missing = () => {
      if (done) return;
      cell("none"); $("f-title").textContent = `${n} isn't there yet`;
      $("f-text").textContent = want === "natro" ? "Make sure PHONE APP.bat is showing this same code. Relay keeps looking." : "Make sure Lune is open and showing this same code. Relay keeps looking.";
      buttons(["Check the code", "plain", () => { endProbe(); showCode(); $("p-code").value = code.replace(GROUPS, "$1-$2-$3-$4-$5"); count(); }], ["Save it anyway", "plain", () => { endProbe(); save(); open(ch.room); }], ["Cancel", "link", cancel[2]]);
    };
    const worked = async (kind) => {
      if (done) return; done = true; endProbe();
      const k = save(kind); buzz(); useMode(k);
      cell("done"); $("f-title").textContent = `Paired with ${NAME[k]}`;
      $("f-text").textContent = k !== want ? `That code is for ${NAME[k]}, so Relay switched to it.` : "It connects by itself from now on."; $("f-foot").replaceChildren();
      await new Promise((r) => setTimeout(r, k !== want ? 2200 : 1100));
      if (page === "find") open(ch.room);
    };
    endProbe(); show("find", true); looking("Looking for your PC", "This takes a few seconds.");
    probe = new Core.Link(ch, 0, {
      net: (x) => {
        if (done) return;
        if (x === "offline") { cell("none"); $("f-title").textContent = "No internet"; $("f-text").textContent = "Pairing carries on once your phone is back online."; buttons(cancel); }
        if (x === "norelay") { cell("none"); $("f-title").textContent = "Can't reach the server"; $("f-text").textContent = "It keeps trying."; buttons(cancel); }
      },
      sync: (m) => {
        if (done) return;
        clearTimeout(probeT);
        if (m.on) { looking("Found it", "Getting its details."); probeT = setTimeout(() => worked(), 3000); } // its state follows in a moment
        else if (!m.state) probeT = setTimeout(missing, 4000);
      },
      state: (s) => worked(s.kind), host: (on) => { if (on) { clearTimeout(probeT); probeT = setTimeout(() => worked(), 3000); } },
      feed() {}, live() {}, reset() {},
    });
    probeT = setTimeout(missing, 15000);
  }

  $("p-scan").onclick = scan;
  async function scan() {
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } } }); }
    catch (e) { oops("camera " + e.name); toast("Relay can't use the camera. Allow it in your phone's settings, or type the code.", true); return; }
    const d = $("d-scan"), v = $("cam");
    $("cam-t").textContent = "Point at the QR code on your PC";
    v.srcObject = stream; d.showModal(); await v.play().catch(() => {});
    let done = false;
    d.onclose = () => { done = true; stream.getTracks().forEach((t) => t.stop()); v.srcObject = null; };
    let find;
    if ("BarcodeDetector" in window && (await BarcodeDetector.getSupportedFormats().catch(() => [])).includes("qr_code")) {
      const det = new BarcodeDetector({ formats: ["qr_code"] });
      find = async () => (await det.detect(v))[0]?.rawValue;
    } else {
      if (!window.jsQR) await new Promise((ok, no) => { const s = el("script"); s.src = "jsqr.js"; s.onload = ok; s.onerror = no; document.head.append(s); }).catch(() => {});
      const c = el("canvas"), g = c.getContext("2d", { willReadFrequently: true });
      find = async () => {
        if (!v.videoWidth || !window.jsQR) return;
        const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)); c.width = v.videoWidth * k; c.height = v.videoHeight * k;
        g.drawImage(v, 0, 0, c.width, c.height);
        return window.jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data;
      };
    }
    while (!done) {
      const t = await find().catch(() => null);
      if (t && !done) { if (Core.codeFrom(t)) { buzz(); d.close(); pair(t); return; } $("cam-t").textContent = "That's a different QR code. Use the one in Lune or Natro."; }
      await new Promise((r) => setTimeout(r, 200));
    }
  }

  // ---------- one PC ----------
  async function open(room) {
    const p = pcs.find((x) => x.room === room) || mine()[0];
    if (!p) return showPair();
    if (p === cur && link) { show("app"); render(); return; }
    useMode(p.kind);
    const my = ++gen;
    endProbe(); link?.close(); link = null;
    cur = p; st = null; host = false; items = []; pts = read("honey-" + p.room, []); net = "connecting"; pend = null; lastSeen = 0; write("last-" + p.kind, p.room);
    $("live").hidden = true; $("t-out").replaceChildren(); $("quests").replaceChildren(); $("log").replaceChildren(); $("feed").replaceChildren(); questText = null; logs = []; logDrawn = false; feedDrawn = false; $("only").checked = read("only", false);
    fillPCs(); show("app"); setTab("now"); render(); tip();
    const ch = await Core.channel(p.code), saved = await Core.store.all(room);
    if (my !== gen) return;
    items = saved; pts = Data.merge(pts, Data.reported(items)); feedDrawn = false; render(); drawNow();
    link = new Core.Link(ch, items.at(-1)?.seq || 0, {
      net: (n) => { net = n; if (n === "on") lastSeen = Date.now(); else $("live").hidden = true; render(); },
      host: (h) => { host = h; if (!h) $("live").hidden = true; render(); drawTape(); },
      state: (s) => {
        const was = st?.state; st = s; host = true; lastSeen = Date.now();
        if (NAME[s.kind] && s.kind !== p.kind) { // the code was for the other macro
          p.kind = s.kind; savePCs(); useMode(p.kind); write("last-" + p.kind, p.room); toast(`That code is for ${NAME[p.kind]}, so Relay switched to it`);
          fillPCs();
        }
        if (s.name && p.name !== nice(s.name) && !p.named) { p.name = nice(s.name); savePCs(); fillPCs(); }
        if (pend && s.state !== pend.was) pend = null;
        if (s.honey && ["Running", "Paused", "Ready"].includes(s.state) && Data.addPoint(pts, Date.now(), s.honey)) keepPts();
        render(); drawGraph(); if (was !== s.state) drawTape(); renewPush(p, s);
      },
      feed: (more) => {
        const have = new Set(items.map((i) => i.seq)); more = more.filter((i) => !have.has(i.seq));
        if (!more.length) return;
        items.push(...more); Core.store.put(more);
        let gone = [];
        if (items.length > KEEP) { gone = items.splice(0, items.length - KEEP); Core.store.drop(room, items[0].seq - 1); }
        const rep = Data.reported(more); if (rep.length) { pts = Data.merge(pts, rep); keepPts(); }
        addFeed(more, gone); drawNow(); if (tab === "feed" && page === "app" && !document.hidden) markSeen(); renderTabs();
      },
      live: (img) => { $("live").src = img; $("live").hidden = false; clearTimeout(liveT); liveT = setTimeout(() => ($("live").hidden = true), 20000); }, // an old picture isn't "right now"
      reset: () => { items = []; Core.store.drop(room); feedDrawn = false; drawNow(); if (tab === "feed") drawFeed(); },
    });
    if (tab === "feed") drawFeed();
    if (tab !== "now") load();
  }
  let liveT = 0, ptsT = 0;
  function keepPts() { if (ptsT) return; const room = cur.room; ptsT = setTimeout(() => { ptsT = 0; if (cur?.room === room) write("honey-" + room, pts); }, 15000); }
  const flushPts = () => { if (cur && pts.length) write("honey-" + cur.room, pts); };
  function labels(list) { return list.map((p, i) => (list.filter((x) => x.name === p.name).length < 2 ? p.name : `${p.name} ${list.filter((x, j) => x.name === p.name && j <= i).length}`)); }
  function fillPCs() {
    const list = mine(), names = labels(list);
    $("pc").replaceChildren(...list.map((p, i) => { const o = el("option", "", names[i]); o.value = p.room; return o; }));
    $("pc").value = cur.room; $("pc").classList.toggle("one", list.length < 2); $("pc").tabIndex = list.length < 2 ? -1 : 0;
  }
  $("pc").onchange = (e) => open(e.target.value);

  // ---------- now ----------
  const live = () => host && net === "on";
  const WORD = { Ready: "Stopped" }, TONE = { Running: "ok", Paused: "warn", Starting: "warn", Stopping: "warn", Error: "err" };
  let pend = null; // a control that was tapped and hasn't taken effect yet: { do, was }
  const text = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; };
  function render() {
    if (!cur) return;
    const s = st, back = net !== "on" && !!s, shut = !live() || s?.state === "Closed", n = cur.name;
    $("dot").classList.toggle("on", live() && s?.state !== "Closed");
    text("net", net === "on" ? "" : { connecting: s || lastSeen ? "Reconnecting…" : "Connecting…", offline: "No internet", norelay: "Server unreachable" }[net]);
    // while reconnecting, what was last known stays up instead of blinking away
    const stale = shut && back && host && s.state !== "Closed";
    text("state", !s && net !== "on" ? "Connecting" : shut && !stale ? "Not open" : WORD[s?.state] || s?.state || "–");
    $("state").dataset.c = shut ? "off" : TONE[s?.state] || "";
    const f = $("field"), verb = { Running: "", Paused: "", Starting: "", Stopping: "" };
    let line = "", small = "";
    if (shut && !stale) line = net === "on" ? (cur.kind === "natro" ? "Open Natro on your PC to see it here." : `Open ${n} on your PC to see it here.`) : net === "norelay" ? "The server can't be reached right now. Relay keeps trying." : net === "offline" ? "Your phone is offline. Relay reconnects by itself." : "";
    else if (s?.state === "Error") line = s.error || "Something went wrong. Check the log.";
    else if (s?.field && s.state in verb) { const u = Data.update(s.field); line = u.verb ? s.field.split(" - ")[0] : "Gathering: " + s.field; small = s.why || ""; }
    if (f.dataset.k !== line + "|" + small) { f.dataset.k = line + "|" + small; f.replaceChildren(line, ...(small ? [el("small", "", small)] : [])); }
    $("honey").hidden = !(cur.kind === "lune" && s?.honey);
    if (s?.honey) {
      const t = full(s.honey); text("total", t); $("total").classList.toggle("long", t.length > 13); $("total").setAttribute("aria-label", t + " honey");
      text("gained", s.gained ? (s.gained > 0 ? "+" : "−") + short(Math.abs(s.gained)) : "0");
      text("rate", !shut && s.perSec > 0 ? short(s.perSec * 3600) : "–");
    }
    clock(); controls(shut); renderTabs(); seen();
  }
  function clock() { text("run", live() && st?.since && ["Running", "Paused", "Starting"].includes(st.state) ? span(Date.now() - st.since) : ""); }
  setInterval(() => { if (!document.hidden && page === "app") clock(); }, 1000);
  setInterval(() => { if (!document.hidden && page === "app" && tab === "now") { drawTape(); drawGraph(); } }, 20000);

  let ctlKey = "";
  function controls(shut) {
    const s = st, can = shut ? [] : s?.can || [], b = [];
    if (can.includes("start") && ["Ready", "Error"].includes(s.state)) b.push(["start", "Start", "play", "hexed", "Starting"]);
    if (can.includes("pause") && ["Running", "Paused"].includes(s.state)) b.push(s.state === "Paused" ? ["pause", "Resume", "play", "hexed", "Resuming"] : ["pause", "Pause", "pause", "hexed", "Pausing"]);
    if (can.includes("stop") && !["Ready", "Error"].includes(s.state)) b.push(["stop", "Stop", "stop", "", "Stopping"]);
    if (can.includes("shot")) b.push(["shot", "Screenshot", "camera", "", "Taking"]);
    const key = JSON.stringify([b.map((x) => x[1]), pend?.do]);
    if (key === ctlKey) return;
    ctlKey = key;
    $("ctl").replaceChildren(...b.map(([k, t, i, c, busy]) => {
      const x = el("button", "btn " + c), on = pend?.do === k;
      x.append(icon(on ? "now" : i, 22), on ? busy : t); x.disabled = !!pend; x.classList.toggle("busy", on);
      x.dataset.k = k;
      x.onclick = () => act(k); return x;
    }));
  }
  async function act(what) {
    if (pend) return;
    if (what === "stop" && !(await ask(`Stop ${cur.name}?`, "The macro stops on your PC. You can start it again from here.", "Stop"))) return;
    if (!live()) { toast("Not connected right now", true); return; }
    buzz();
    const mine = (pend = { do: what, was: st?.state }), clear = () => { if (pend === mine) { pend = null; render(); } };
    render();
    try {
      const r = await link.cmd(what);
      if (r.img) { clear(); picture("Screenshot", r.img); return; }
      if (what === "shot") { clear(); toast(r.text || "Done"); return; }
      setTimeout(clear, 6000); // the new state normally arrives first and clears it
    } catch (e) { clear(); toast(e.message, true); }
  }

  function drawNow() { drawGraph(); drawTape(); drawLatest(); }
  const onNow = () => page === "app" && tab === "now" && !document.hidden;

  // The session's honey, edge to edge. Dots under it are the errors and finished quests in that time.
  let G = null, pin = null;
  function drawGraph() {
    if (!onNow() || $("honey").hidden) return;
    const now = Date.now(), box = $("plot"), W = box.clientWidth, H = box.clientHeight, running = live() && st?.since && st.state !== "Ready";
    let from = running ? st.since : (pts.at(-1)?.[0] || now) - 3 * 3600e3;
    from = Math.max(from, now - 24 * 3600e3);
    const inside = pts.filter((p) => p[0] >= from - 1000), a = inside[0], z = inside.at(-1);
    if (!a || z[0] - a[0] < 60e3) { G = null; box.replaceChildren(el("p", "wait", "The chart starts after a minute of honey.")); text("g-a", ""); text("g-b", ""); return; }
    const p = Data.thin(inside, 240), lo = Math.min(...p.map((x) => x[1])), hi = Math.max(...p.map((x) => x[1])), t0 = a[0], t1 = z[0], pad = 14;
    const X = (t) => ((t - t0) / (t1 - t0)) * W, Y = (v) => (hi === lo ? H * 0.6 : pad + (1 - (v - lo) / (hi - lo)) * (H - pad * 2));
    G = { p, X, Y, t0, t1, W };
    const line = p.map((q, i) => (i ? "L" : "M") + X(q[0]).toFixed(1) + " " + Y(q[1]).toFixed(1)).join("");
    const kids = [svg("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", role: "img", "aria-label": `Honey from ${full(a[1])} at ${clockTime(t0)} to ${full(z[1])} at ${clockTime(t1)}` }, svg("path", { class: "area", d: line + `L${W} ${H}L0 ${H}Z` }), svg("path", { class: "line", d: line }))];
    for (const i of items) if (i.t >= t0 && i.t <= t1 && i.important) { const e = el("i", "ev" + (/^(Completed)/.test(Data.update(i.text).verb) ? "" : " err")); e.style.left = Math.min(W - 8, Math.max(8, X(i.t))) + "px"; kids.push(e); }
    box.replaceChildren(...kids); if (pin != null) point(pin);
    text("g-a", clockTime(t0)); text("g-b", now - t1 < 90e3 ? "Now" : clockTime(t1));
  }
  function point(x) {
    const box = $("plot"); box.querySelectorAll(".tip,.say").forEach((e) => e.remove());
    if (x == null || !G) return;
    const t = G.t0 + (Math.min(G.W, Math.max(0, x)) / G.W) * (G.t1 - G.t0), q = G.p.reduce((a, b) => (Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a));
    const l = el("div", "tip"), s = el("div", "say num", `${full(q[1])} at ${clockTime(q[0])}`), px = G.X(q[0]);
    l.style.left = px - 1 + "px"; box.append(l, s); s.style.left = Math.min(G.W - s.offsetWidth - 8, Math.max(8, px - s.offsetWidth / 2)) + "px";
  }
  $("plot").onpointerdown = $("plot").onpointermove = (e) => { if (e.type === "pointermove" && !e.pressure && e.pointerType !== "mouse") return; pin = e.clientX - $("plot").getBoundingClientRect().left; point(pin); };
  $("plot").onpointerup = $("plot").onpointercancel = $("plot").onpointerleave = () => { pin = null; point(null); };

  // What it's been doing: which fields, how long it spent making honey, and everything else.
  function drawTape() {
    if (!onNow()) return;
    const now = Date.now(), from = now - 2 * 3600e3, segs = Data.timeline(items, from, now, live() && st?.state === "Running"), t = Data.totals(segs), sum = t.gather + t.honey + t.other;
    $("did").hidden = sum < 60e3;
    if (sum < 60e3) return;
    const a = segs[0].a, b = segs.at(-1).b, W = $("tape").clientWidth || 360;
    text("did-t", now - a > 110 * 60e3 ? "Last 2 hours" : `Since ${clockTime(a)}`);
    $("tape").replaceChildren(...segs.map((s) => {
      const w = ((s.b - s.a) / (b - a)) * 100, e = el("i", s.k, s.k === "gather" && (w / 100) * W > s.name.length * 7 + 14 ? s.name : ""); e.style.left = ((s.a - a) / (b - a)) * 100 + "%"; e.style.width = w + "%"; return e;
    }));
    const rows = [["gather", "Gathering"], ["honey", "Making honey"], ["other", "Everything else"]].filter(([k]) => t[k] >= 30e3);
    $("tape").setAttribute("aria-label", rows.map(([k, n]) => `${n} ${mins(t[k])}`).join(", "));
    $("keys").replaceChildren(...rows.map(([k, n]) => { const l = el("li", k); l.append(el("i"), n, el("b", "num", mins(t[k]))); return l; }));
  }
  function drawLatest() {
    if (!onNow()) return;
    const l = items.slice(-3).reverse();
    $("latest").replaceChildren(...(l.length ? l.map((i) => row(i, true)) : [el("p", "quiet", "Updates show up here while the macro runs.")]));
    $("all").hidden = !l.length;
  }
  $("all").onclick = () => { setTab("feed"); };

  // ---------- tabs ----------
  const TABS = { now: ["Now", "now"], feed: ["Updates", "updates"], quests: ["Quests", "quests"], text: ["Commands", "commands"], log: ["Log", "log"] };
  let tabKey = "";
  const seenKey = () => "seen-" + cur.room;
  function markSeen() { const l = items.at(-1); if (l) write(seenKey(), l.seq); }
  function renderTabs() {
    if (!cur) return;
    const list = ["now", "feed", cur.kind === "natro" ? "text" : "quests", "log"], since = read(seenKey(), 0), dot = tab !== "feed" && items.some((i) => i.important && i.seq > since), key = list + tab + dot;
    if (key === tabKey) return;
    tabKey = key;
    $("tabs").replaceChildren(...list.map((k) => {
      const b = el("button", k === "feed" && dot ? "dot" : ""); b.append(icon(TABS[k][1]), TABS[k][0]);
      b.role = "tab"; b.setAttribute("aria-selected", k === tab); b.setAttribute("aria-controls", "v-" + k); if (k === "feed" && dot) b.setAttribute("aria-label", "Updates, something important is new");
      b.onclick = () => { if (k === tab) $("v-" + k).scrollTo({ top: 0, behavior: "smooth" }); else setTab(k); }; return b;
    }));
  }
  function setTab(k) {
    tab = k;
    for (const x in TABS) $("v-" + x).hidden = x !== k;
    if (k === "feed") { markSeen(); if (!feedDrawn) drawFeed(); }
    if (k === "now") drawNow();
    renderTabs(); load();
  }
  let loadT = 0, loading = false;
  async function load() { // quests and the log refresh by themselves while they're on screen
    clearTimeout(loadT);
    if (page !== "app" || document.hidden || (tab !== "quests" && tab !== "log")) return;
    const k = tab, my = gen;
    if (live() && st?.can?.includes(k)) {
      if (!loading) {
        loading = true;
        try { const r = await link.cmd(k); if (my === gen) k === "log" ? addLog(r.text || "") : drawQuests(r.text || ""); }
        catch (e) { if (my === gen && tab === k) { if (k === "log" ? !logs.length : !$("quests").children.length) box(k, "alert", "Couldn't load it", e.message + "."); } }
        loading = false;
      }
    } else if (k === "log" ? !logs.length : !$("quests").querySelector(".quest")) box(k, "offline", `${cur.name} isn't connected`, k === "log" ? "Its log shows here once it's open on your PC." : "Its quests show here once it's open on your PC.");
    if (my === gen) loadT = setTimeout(load, k === "log" ? 4000 : 10000);
  }
  function box(k, i, title, t) { if (k === "log") logDrawn = false; $(k).replaceChildren(empty(i, title, t)); }

  // ---------- updates ----------
  $("only").checked = read("only", false);
  $("only").onchange = (e) => { write("only", e.target.checked); drawFeed(); };
  const dayName = (t) => { const d = new Date(t), n = new Date(), y = new Date(n); y.setDate(n.getDate() - 1); return d.toDateString() === n.toDateString() ? "Today" : d.toDateString() === y.toDateString() ? "Yesterday" : d.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" }); };
  const PLAIN = new Set([0, 3223350, 5066239]); // Natro's own greys
  function row(i, brief) {
    const u = Data.update(i.text), r = el("div", "it" + (i.important ? " imp" : "")), m = el("i"), tm = el("time", "", clockTime(i.t));
    m.style.setProperty("--c", i.important && !/^Completed/.test(u.verb) ? "var(--err)" : PLAIN.has(i.color || 0) ? "var(--muted)" : "#" + i.color.toString(16).padStart(6, "0"));
    tm.dateTime = new Date(i.t).toISOString(); r.append(m, el("b", "", u.title), tm);
    if (u.more && !brief) r.append(el("div", "more", u.more));
    if (!brief && i.img?.startsWith("data:image/")) { const b = el("button", "shot"), p = el("img"); p.loading = "lazy"; p.decoding = "async"; p.src = i.img; p.alt = "Picture: " + u.title; b.append(p); b.onclick = () => picture(u.title, i.img); r.append(b); }
    r.dataset.seq = i.seq; r.dataset.day = dayName(i.t); return r;
  }
  let feedDrawn = false, shown = 0, waiting = 0;
  const PART = 60, wanted = () => items.filter((i) => !$("only").checked || i.important);
  function drawFeed(n = PART) {
    feedDrawn = true; waiting = 0; $("fresh").hidden = true;
    const all = wanted().reverse(), list = all.slice(0, n), out = []; shown = list.length;
    let last = "";
    for (const i of list) { const r = row(i); if (r.dataset.day !== last) out.push(el("h2", "day", (last = r.dataset.day))); out.push(r); }
    if (!list.length) out.push(items.length ? empty("check", "Nothing important", "Errors, disconnects, deaths and finished quests show up here.") : empty("updates", "No updates yet", "Everything the macro posts shows up here while it runs."));
    if (all.length > list.length) { const b = el("button", "btn small more-btn", "Show older"); b.onclick = () => { const v = $("v-feed"), y = v.scrollTop; drawFeed(shown + PART * 2); v.scrollTop = y; }; out.push(b); }
    $("feed").replaceChildren(...out);
  }
  function addFeed(more, gone) { // only the new rows are made; the rest of the list isn't touched
    if (!feedDrawn) return;
    const f = $("feed"), v = $("v-feed"), away = v.scrollTop > 160, add = more.filter((i) => !$("only").checked || i.important);
    if (!add.length && !gone.length) return;
    if (add.length > 30 || f.querySelector(".empty")) { drawFeed(); return; }
    for (const i of add) {
      const r = row(i), head = f.querySelector(".day"); r.classList.add("new");
      if (head && head.textContent === r.dataset.day) head.after(r); else f.prepend(el("h2", "day", r.dataset.day), r);
      shown++;
    }
    for (const g of gone) f.querySelector(`[data-seq="${g.seq}"]`)?.remove();
    if (away && add.length && tab === "feed") { waiting += add.length; $("fresh").textContent = waiting === 1 ? "1 new update" : `${waiting} new updates`; $("fresh").hidden = false; }
  }
  $("fresh").onclick = () => { $("v-feed").scrollTo({ top: 0, behavior: "smooth" }); };
  $("v-feed").onscroll = (e) => { if (e.target.scrollTop < 60 && waiting) { waiting = 0; $("fresh").hidden = true; } };

  // ---------- pictures ----------
  let picURL = "";
  function picture(title, src) { picURL = src; $("pic-t").textContent = title; $("pic").src = src; $("pic").alt = title; $("pic").className = ""; $("d-pic").showModal(); }
  $("pic").onclick = (e) => { // tap to zoom in where you tapped, tap again to fit
    e.stopPropagation(); const i = $("pic"), w = $("pic-w"), b = i.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
    if (i.classList.toggle("big")) { w.scrollLeft = x * i.offsetWidth - w.clientWidth / 2; w.scrollTop = y * i.offsetHeight - w.clientHeight / 2; }
  };
  $("pic-save").onclick = async (e) => {
    e.stopPropagation();
    const [head, data] = picURL.split(","), type = head.slice(5, head.indexOf(";")), name = `relay-${Date.now()}.${type === "image/png" ? "png" : "jpg"}`;
    if (phone) { const ok = phone.save(name, type, data); toast(ok ? "Saved to Pictures" : "Couldn't save it. Take a screenshot instead.", !ok); return; }
    const f = new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], name, { type });
    if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch {} return; }
    const a = el("a"); a.href = URL.createObjectURL(f); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  // ---------- quests ----------
  let questText = null;
  function drawQuests(t) {
    if (t === questText && $("quests").querySelector(".quest")) return;
    questText = t;
    const list = Data.quests(t), has = list.filter((q) => q.goals.length || q.name);
    if (!has.length) { $("quests").replaceChildren(empty("quests", "No quests read yet", "Lune reads them while it runs, with quests turned on.")); return; }
    $("quests").replaceChildren(...has.map((q) => {
      const s = el("section", "quest"), top = el("div", "between"); top.append(el("h2", "", q.name && q.name !== "quest" ? q.name : q.giver + "'s quest"), el("span", "num quiet", `${q.done} of ${q.of}`));
      s.append(top); if (q.name && q.name !== "quest") s.append(el("p", "who2", q.giver));
      for (const g of q.goals) {
        const r = el("div", "goal " + g.state); r.append(el("i"), el("span", "", g.text));
        if (g.part != null && g.state !== "done") { const b = el("div", "track2"), f = el("i"); f.style.width = Math.max(1, g.part * 100) + "%"; b.append(f); r.append(b, el("small", "num", `${full(g.have)} of ${full(g.need)}, ${Math.floor(g.part * 100)}%`)); }
        if (g.state === "unknown") r.append(el("small", "", "Couldn't read how far along this is"));
        r.firstChild.setAttribute("aria-label", { done: "Done", todo: "Not done", unknown: "Unknown" }[g.state]); r.firstChild.role = "img";
        s.append(r);
      }
      return s;
    }));
  }

  // ---------- log ----------
  let logs = [], logDrawn = false;
  function line(raw) {
    const l = Data.logLine(raw), r = el("div", "ln " + l.level + (l.stamp ? "" : " none")); if (l.stamp) r.append(el("time", "", l.stamp)); r.append(el("span", "", l.text));
    r.onclick = () => { if (!String(getSelection())) r.classList.toggle("open"); }; return r;
  }
  function addLog(t) {
    const next = t.split("\n").filter((x) => x.trim()), v = $("v-log"), end = !logDrawn || v.scrollHeight - v.scrollTop - v.clientHeight < 60, add = logDrawn ? Data.newLines(logs, next) : null;
    if (logDrawn && add && !add.length) return;
    if (add) logs.push(...add); else logs = next;
    if (logs.length > 600) logs = logs.slice(-600);
    const bad = $("l-bad").checked, keep = (x) => !bad || Data.logLine(x).level;
    if (add) { $("log").querySelector(".empty")?.remove(); $("log").append(...add.filter(keep).map(line)); while ($("log").children.length > 600) $("log").firstChild.remove(); }
    else { const l = logs.filter(keep); $("log").replaceChildren(...(l.length ? l.map(line) : [logs.length ? empty("check", "No problems", "Errors and warnings show up here.") : empty("log", "Nothing logged yet", "Lines show up here while the macro runs.")])); }
    logDrawn = logs.length > 0;
    if (!$("log").children.length) $("log").append(empty("check", "No problems", "Errors and warnings show up here."));
    if (end) v.scrollTop = v.scrollHeight; $("l-end").hidden = end;
  }
  $("l-bad").onchange = () => { const all = logs.join("\n"); logDrawn = false; if (all) addLog(all); };
  $("l-end").onclick = () => { $("v-log").scrollTo({ top: $("v-log").scrollHeight, behavior: "smooth" }); };
  $("v-log").onscroll = (e) => { const v = e.target; if (v.scrollHeight - v.scrollTop - v.clientHeight < 60) $("l-end").hidden = true; };
  async function copy(t, said) { try { await navigator.clipboard.writeText(t); } catch { const a = el("textarea"); a.value = t; document.body.append(a); a.select(); const ok = document.execCommand("copy"); a.remove(); if (!ok) { toast("Couldn't copy it", true); return; } } toast(said); }
  $("l-copy").onclick = () => (logs.length ? copy(logs.join("\n"), "Log copied") : toast("There's no log to copy yet"));

  // ---------- commands (Natro) ----------
  const COMMANDS = ["help", "timers", "planters", "shrine", "blender"];
  function chips() { const list = [...new Set([...read("cmds", []), ...COMMANDS])].slice(0, 9); $("chips").replaceChildren(...list.map((c) => { const b = el("button", "btn small", c); b.type = "button"; b.onclick = () => send(c); return b; })); }
  chips();
  function noCommands() { if (!$("t-out").children.length) $("t-out").append(empty("commands", "Talk to Natro", "Send the same commands you'd use in Discord, without the prefix. Try help.")); }
  $("t-form").onsubmit = (e) => { e.preventDefault(); send($("t-in").value.trim().replace(/^[?!/]\s*(?=\w)/, "")); };
  let sending = false;
  async function send(arg) {
    if (!arg || sending) return;
    if (!live() || !st?.can?.includes("text")) { toast("Natro isn't connected right now", true); return; }
    const r = Data.risky(arg); if (r && !(await ask(...r))) return;
    buzz(); sending = true; $("t-in").value = ""; $("t-out").querySelector(".empty")?.remove();
    const a = el("div", "ans"), w = el("span", "quiet", "Waiting for Natro…"); a.append(el("b", "", arg), w); $("t-out").append(a);
    while ($("t-out").children.length > 40) $("t-out").firstChild.remove();
    const down = () => { $("v-text").scrollTop = $("v-text").scrollHeight; }; down();
    try {
      const x = await link.cmd("text", { arg }); w.remove(); a.append(x.text || (x.img ? "" : "Done"));
      if (x.img) { const b = el("button", "shot"), i = el("img"); i.src = x.img; i.alt = "Answer to " + arg; i.onload = down; b.append(i); b.onclick = () => picture(arg, x.img); a.append(b); }
      if (!r) { write("cmds", [arg, ...read("cmds", []).filter((c) => c !== arg)].slice(0, 6)); chips(); }
    } catch (x) { w.className = "err"; w.textContent = x.message; }
    sending = false; down();
  }

  // ---------- notifications ----------
  const syncPhone = () => phone.watch(JSON.stringify(pcs.map(({ code, room, name, level }) => ({ code, room, name, level: level || "off" }))));
  async function setLevel(p, level) {
    if (phone) {
      if (level !== "off" && !(await new Promise((ok) => { window.lunePermission = ok; phone.askNotify(); }))) throw new Error("Notifications are blocked. Allow them for Relay in your phone's settings.");
      p.level = level; savePCs(); syncPhone();
      return;
    }
    if (level === "off") {
      const sub = await Core.push.get(p.room).catch(() => null);
      if (sub && p === cur && live()) await link.cmd("unsub", { sub }).catch(() => {});
      await Core.push.off(p.room).catch(() => {});
    } else {
      if (!Core.push.ok()) throw new Error(ios && !standalone ? "Add Relay to your home screen first, then turn notifications on there." : "This browser can't show notifications.");
      if (p !== cur || !live() || !st?.vapid) throw new Error(`Open ${p.name} on your PC and in Relay first`);
      if ((await Notification.requestPermission()) !== "granted") throw new Error("Notifications are blocked for this app. Allow them in your phone's settings.");
      const sub = (await Core.push.get(p.room)) || (await Core.push.on(p.room, st.vapid));
      await link.cmd("sub", { sub: { ...sub, level } });
    }
    p.level = level; savePCs();
  }
  // browsers replace subscriptions now and then: hand the PC the current one once per visit
  const renewed = new Set();
  async function renewPush(p, s) {
    if (phone || p.level === "off" || !p.level || renewed.has(p.room + s.session) || !Core.push.ok() || Notification.permission !== "granted") return;
    renewed.add(p.room + s.session);
    try { const sub = (await Core.push.get(p.room)) || (await Core.push.on(p.room, s.vapid)); await link.cmd("sub", { sub: { ...sub, level: p.level } }); } catch { renewed.delete(p.room + s.session); }
  }

  // ---------- themes ----------
  function useTheme(t) {
    if (!Art.themes[t]) t = "";
    write("theme", t); document.documentElement.dataset.theme = t;
    const c = Art.themes[t][1];
    document.querySelector("meta[name=theme-color]").content = c.bg;
    try { phone?.theme?.(c.bg, t === "arctic"); phone?.bars?.(c.surface); } catch {} // the phone's own bars
  }
  $("s-themes").append(...Object.entries(Art.themes).filter(([id]) => id !== "natro").map(([id, [name, c]]) => {
    const l = el("label", "th"), r = el("input"), m = el("span", "mini"); r.type = "radio"; r.name = "theme"; r.value = id; r.onchange = () => { buzz(); useTheme(id); };
    for (const k in c) m.style.setProperty("--" + k, c[k]);
    if (!id) m.dataset.auto = ""; // Default follows the macro
    m.append(el("em", "", "1.47B"), svg("svg", { viewBox: "0 0 100 32", preserveAspectRatio: "none" }, svg("path", { d: "M0 28L18 24L34 25L52 14L70 12L100 3V32H0Z", fill: "var(--accent)", opacity: ".25" }), svg("path", { d: "M0 28L18 24L34 25L52 14L70 12L100 3", fill: "none", stroke: "var(--accent)", "stroke-width": 2.5, "vector-effect": "non-scaling-stroke" })), el("s"));
    l.append(r, m, name); return l;
  }));
  useTheme(read("theme", ""));

  // ---------- settings ----------
  const LEVELS = { off: ["Off", "Nothing from this PC"], important: ["Important only", "Errors, disconnects, deaths and finished quests"], all: ["Everything", "Every update the macro posts"] };
  function showSet(move = true) {
    const d = document.documentElement.dataset; document.querySelector(`#s-themes [value="${d.theme}"]`).checked = true;
    const auto = document.querySelector(".mini[data-auto]"); auto.style.setProperty("--accent", Art.themes[mode === "natro" ? "natro" : ""][1].accent);
    $("s-macro").hidden = !natroOK(); $("s-mode").replaceChildren(...["lune", "natro"].map((m) => { const b = el("button", "", NAME[m]); b.role = "radio"; b.setAttribute("aria-checked", m === mode); b.onclick = () => { if (m !== mode) { buzz(); switchTo(m); } }; return b; }));
    const list = mine(), names = labels(list);
    $("s-list").replaceChildren(...list.map((p, i) => {
      const b = el("button", "dev"), t = el("div"), dot = el("i", "live" + (p === cur && live() && st?.state !== "Closed" ? " on" : "")); t.append(el("b", "", names[i]), el("small", "", "Notifications: " + LEVELS[p.level || "off"][0].toLowerCase()));
      b.append(dot, t, icon((p.level || "off") === "off" ? "belloff" : "bell", 20), icon("right", 18)); b.onclick = () => showDev(p); return b;
    }));
    const box = $("s-phone"); box.replaceChildren();
    if (phone && !JSON.parse(phone.info()).battery && list.some((p) => (p.level || "off") !== "off")) {
      const b = el("button", "btn plain", "Let it run in the background"); b.onclick = () => phone.askBattery();
      box.append(el("h2", "", "Battery"), el("p", "quiet", "Your phone may pause Relay to save battery, and then notifications come late."), b);
    }
    $("s-about").textContent = `Relay ${VERSION}. What passes between your PC and phone is encrypted, and only they can read it.`;
    show("set", move && page !== "set");
  }
  $("b-set").onclick = () => showSet();
  $("s-back").onclick = () => { if (cur) { show("app"); drawNow(); render(); if (tab !== "now") load(); } else switchTo(mode); };
  $("s-add").onclick = () => showPair("set");
  $("s-diag").onclick = () => copy(details(), "Copied. It has no pairing codes in it.");
  const service = (room) => { try { return JSON.parse(phone.service(room)); } catch { return null; } };
  function details() { // never codes, room names or messages
    const i = phone ? JSON.parse(phone.info()) : {};
    return [`Relay ${VERSION}${i.version ? ` (app ${i.version})` : ""}`, navigator.userAgent, `macro ${mode}, theme ${document.documentElement.dataset.theme || "default"}`, phone ? `notifications allowed ${i.notify}, no battery limits ${i.battery}` : "browser",
      ...pcs.map((p, n) => { const s = phone && service(p.room); return `PC ${n + 1}: ${p.kind}, notifications ${p.level || "off"}${p === cur ? `, connection ${net}, PC ${host ? "on" : "off"}, state ${st?.state || "none"}, version ${st?.version || "?"}, ${items.length} updates, ${pts.length} honey points` : ""}${s ? `, background ${s.on ? "connected" : s.watching ? "reconnecting" : "off"}` : ""}`; }),
      ...(errors.length ? ["Recent problems:", ...errors] : ["No problems recorded"])].join("\n");
  }

  let dev = null;
  function showDev(p, move = true) {
    dev = p; $("d-name").textContent = labels(mine())[mine().indexOf(p)] || p.name;
    $("d-level").replaceChildren(...Object.entries(LEVELS).map(([k, [t, about]]) => {
      const l = el("label", "opt"), r = el("input"), x = el("span"); r.type = "radio"; r.name = "level"; r.value = k; r.checked = (p.level || "off") === k; x.append(el("b", "", t), el("small", "", about)); l.append(r, x);
      r.onchange = async () => { $("d-level").inert = true; try { await setLevel(p, k); toast(k === "off" ? "Notifications off" : "Notifications on"); tip(); } catch (e) { toast(e.message, true); } $("d-level").inert = false; if (page === "dev" && dev === p) showDev(p, false); };
      return l;
    }));
    $("s-test").hidden = (p.level || "off") === "off";
    const here = p === cur, s = phone && (p.level || "off") !== "off" ? service(p.room) : null, facts = [["Macro", NAME[p.kind]]];
    if (here) facts.push(["Your PC", live() && st?.state !== "Closed" ? "Connected" : net === "on" ? "Not open" : { connecting: "Connecting", offline: "Phone is offline", norelay: "Server unreachable" }[net]]);
    if (here && st?.version) facts.push([NAME[p.kind] + " version", st.version]);
    if (here && items.length) facts.push(["Last update", `${dayName(items.at(-1).t)}, ${clockTime(items.at(-1).t)}`]);
    if (s) facts.push(["Notifications in the background", s.on ? "Listening" : s.watching ? "Reconnecting" : "Not running"]);
    $("d-facts").replaceChildren(...facts.map(([a, b]) => { const r = el("div"); r.append(el("dt", "", a), el("dd", "", b)); return r; }));
    show("dev", move);
  }
  $("d-back").onclick = () => showSet(false);
  $("d-edit").onclick = async () => { const p = dev, n = await ask("Name this PC", "", "Save", { danger: false, value: p.name }); if (!n) return; p.name = String(n).slice(0, 30); p.named = true; savePCs(); if (phone) syncPhone(); if (cur && cur.kind === p.kind) fillPCs(); showDev(p, false); };
  $("s-test").onclick = async () => { const p = dev; if (phone) { phone.test(p.name); return; } try { if (p !== cur) throw new Error(`Open ${p.name} in Relay first`); const sub = await Core.push.get(p.room); await link.cmd("test", { sub: { ...sub, level: p.level } }); toast("Test sent"); } catch (x) { toast(x.message, true); } };
  $("d-remove").onclick = async () => {
    const p = dev;
    if (!(await ask(`Remove ${p.name}?`, "Its updates are deleted from this phone and its notifications stop. You can pair it again any time.", "Remove"))) return;
    await setLevel(p, "off").catch(() => {});
    pcs = pcs.filter((x) => x !== p); savePCs(); if (phone) syncPhone(); Core.store.drop(p.room);
    for (const k of ["honey-", "seen-"]) try { localStorage.removeItem(k + p.room); } catch {}
    if (p === cur) { leave(); if (mine().length) switchTo(mode); else showPair(); } else showSet(false);
  };

  // ---------- one suggestion at a time, on the Now screen ----------
  function tip() {
    const no = read("tips", []), t = $("tip"); t.hidden = true;
    const put = (id, words, label, go) => { $("tip-t").textContent = words; $("tip-do").textContent = label; $("tip-do").onclick = go; $("tip-no").onclick = () => { write("tips", [...no, id]); t.hidden = true; }; t.hidden = false; };
    if (!cur) return;
    if (phone && (cur.level || "off") !== "off" && !JSON.parse(phone.info()).battery && !no.includes("battery")) return put("battery", "Your phone may pause Relay to save battery, and then notifications come late.", "Let it run", () => phone.askBattery());
    if (!phone && !standalone && ios && !no.includes("install")) return put("install", "To get notifications, add Relay to your home screen: tap Share, then Add to Home Screen. Open it from there and paste your pairing code.", "Copy pairing code", () => copy(cur.code, "Code copied"));
    if (!phone && !standalone && installer && !no.includes("install")) return put("install", "Add Relay to your home screen to open it like any other app.", "Install", async () => { const i = installer; installer = null; await i.prompt(); tip(); });
    if ((cur.level || "off") === "off" && canPush() && (phone || Notification.permission !== "denied") && !no.includes("push")) put("push", "Get a notification when the macro errors, disconnects or finishes a quest.", "Turn on", async () => { try { await setLevel(cur, "important"); toast("Notifications on"); tip(); } catch (x) { toast(x.message, true); } });
  }
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installer = e; tip(); });

  // ---------- start ----------
  let napT;
  // the PC that's on screen doesn't need notifications too
  const seen = () => phone?.showing(!document.hidden && page === "app" && cur && live() ? cur.room : "");
  document.addEventListener("visibilitychange", () => {
    clearTimeout(napT); seen();
    if (document.hidden) { flushPts(); napT = setTimeout(() => { link?.sleep(); probe?.sleep(); }, 20000); }
    else { link?.wake(); probe?.wake(); if (page === "app") { if (feedDrawn) drawFeed(shown || PART); if (tab === "feed") markSeen(); drawNow(); render(); load(); } }
  });
  addEventListener("pagehide", flushPts);
  let sizeT; addEventListener("resize", () => { clearTimeout(sizeT); sizeT = setTimeout(drawNow, 120); });
  window.lunePerms = () => { tip(); if (page === "set") showSet(false); };              // back from the phone's settings
  window.luneOpen = (room) => { if (pcs.some((p) => p.room === room)) { document.querySelectorAll("dialog[open]").forEach((d) => d.close()); open(room); setTab("feed"); } };
  window.luneBack = () => {
    const d = [...document.querySelectorAll("dialog[open]")].pop(); if (d) { d.close(); return true; }
    if (page === "dev") { showSet(false); return true; }
    if (page === "set") { $("s-back").click(); return true; }
    if (page === "code") { $("c-back").click(); return true; }
    if (page === "find") { endProbe(); showPair(backTo); return true; }
    if (page === "pair" && (backTo || mine().length || !pcs.length)) { $("p-back").click(); return true; }
    if (page === "app" && tab !== "now") { setTab("now"); return true; }
    return false;
  };
  addEventListener("online", () => { link?.wake(); probe?.wake(); });
  addEventListener("hashchange", start);
  if (!phone && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
    navigator.serviceWorker.addEventListener("message", (e) => { if (e.data?.open) window.luneOpen(e.data.open); });
  }
  // the app stays at its own size: no pinching or double tapping to zoom (a screenshot still enlarges when tapped)
  document.addEventListener("touchmove", (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  for (const t of ["gesturestart", "gesturechange", "dblclick"]) document.addEventListener(t, (e) => e.preventDefault(), { passive: false });
  // the phone's own bars and camera cutout: the page draws behind them and keeps its content clear
  window.luneInsets = (top, bottom) => { const s = document.documentElement.style; s.setProperty("--top", top + "px"); s.setProperty("--bot", bottom + "px"); };
  try { const i = phone?.insets?.(); if (i) window.luneInsets(...i.split(",")); } catch {}
  noCommands();
  const cleared = new MutationObserver(noCommands); cleared.observe($("t-out"), { childList: true });
  function start() {
    const h = location.hash;
    if (h) history.replaceState(null, "", location.pathname); // the code shouldn't stay in the address bar or history
    const want = /open=([0-9a-f]{32})/.exec(h)?.[1];
    if (/pair=/.test(h) && Core.codeFrom(h)) return pair(h);
    if (cur && !want) return;
    if (want && pcs.some((p) => p.room === want)) { open(want); setTab("feed"); return; }
    if (mode) switchTo(mode); else showPair();
  }
  start();
})();
