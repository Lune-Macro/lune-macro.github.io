// Pairing codes, encryption, the saved updates and the connection to the PC (through the relay).
// It matches internal/phone in Lune's source: the relay only ever sees encrypted messages.
"use strict";
const Core = (() => {
  const ALPHA = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  const clean = (s) => [...String(s).toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1")].filter((c) => ALPHA.includes(c)).join("");
  const enc = new TextEncoder(), dec = new TextDecoder();
  const sha = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const b64 = (u) => { let s = ""; for (const x of u) s += String.fromCharCode(x); return btoa(s); };

  // The code inside a QR link, a pasted link or a typed code; "" if there isn't one.
  function codeFrom(text) {
    const m = /[#&?]pair=([^&\s]+)/.exec(text);
    const c = clean(m ? decodeURIComponent(m[1]) : text);
    return c.length === 26 ? c : "";
  }
  async function channel(code) {
    const c = clean(code);
    const key = await crypto.subtle.importKey("raw", await sha("lune phone key v1:" + c), "AES-GCM", false, ["encrypt", "decrypt"]);
    const room = [...(await sha("lune phone room v1:" + c)).slice(0, 16)].map((x) => x.toString(16).padStart(2, "0")).join("");
    return {
      room,
      async open(kind, d) {
        const b = unb64(d);
        return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12), additionalData: enc.encode(kind) }, key, b.slice(12))));
      },
      async seal(kind, v) {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(kind) }, key, enc.encode(JSON.stringify(v))));
        const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
        return b64(out);
      },
    };
  }

  // ---------- saved updates (IndexedDB; without it they're just loaded again) ----------
  let dbp;
  const db = () => dbp || (dbp = new Promise((ok, no) => {
    const r = indexedDB.open("lune", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("feed", { keyPath: ["room", "seq"] });
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  }));
  const range = (room) => IDBKeyRange.bound([room, 0], [room, Infinity]);
  async function tx(mode, f) {
    const d = await db();
    return new Promise((ok, no) => {
      const t = d.transaction("feed", mode), r = f(t.objectStore("feed"));
      t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error);
    });
  }
  const store = {
    all: (room) => tx("readonly", (s) => s.getAll(range(room))).catch(() => []),
    put: (items) => tx("readwrite", (s) => { for (const i of items) s.put(i); }).catch(() => {}),
    drop: (room, upTo) => tx("readwrite", (s) => s.delete(upTo ? IDBKeyRange.bound([room, 0], [room, upTo]) : range(room))).catch(() => {}),
  };

  async function relay() {
    try {
      const r = await (await fetch("relay.json", { cache: "no-cache" })).json();
      if (r.relay) localStorage.setItem("relay", r.relay);
      return r.relay || localStorage.getItem("relay") || "";
    } catch { return localStorage.getItem("relay") || ""; }
  }

  // ---------- connection ----------
  // on: { net(text state), state(s), host(bool), feed(items), live(img), reset() }
  class Link {
    constructor(ch, after, on) { Object.assign(this, { ch, after, on, wait: 1000, dead: false, pending: new Map(), chain: Promise.resolve(), session: "" }); this.connect(); }
    async connect() {
      clearTimeout(this.timer);
      if (this.dead || this.ws) return;
      this.on.net("connecting");
      const base = await relay();
      if (this.dead || this.ws) return;
      if (!base) { this.on.net("norelay"); this.retry(); return; }
      let ws;
      try { ws = new WebSocket(`${base.replace(/\/$/, "")}/r/${this.ch.room}?role=phone&after=${this.after}`); } catch { this.on.net("offline"); this.retry(); return; }
      this.ws = ws; this.batch = [];
      const guard = setTimeout(() => ws.close(), 15000);
      ws.onopen = () => { clearTimeout(guard); this.wait = 1000; this.on.net("on"); this.beat(); };
      // decrypting is async; the chain keeps messages in order
      ws.onmessage = (e) => { this.chain = this.chain.then(() => (this.ws === ws ? this.message(e.data) : 0)).catch((x) => console.warn("message", x)); };
      ws.onclose = () => {
        clearTimeout(guard); clearInterval(this.beater);
        if (this.ws !== ws) return;
        this.ws = null;
        if (!this.dead) { this.on.net(navigator.onLine === false ? "offline" : "connecting"); this.retry(); }
      };
    }
    retry() { clearTimeout(this.timer); this.timer = setTimeout(() => this.connect(), this.wait); this.wait = Math.min(this.wait * 2, 30000); }
    sleep() { // in the background for a while: let go of the connection, so the PC stops sending live updates
      clearTimeout(this.timer); clearTimeout(this.pong); clearInterval(this.beater);
      const w = this.ws; this.ws = null; if (w) w.close();
    }
    wake() { // the app came back to the front: check the connection right away
      if (!this.ws) { this.wait = 1000; this.connect(); return; }
      if (this.ws.readyState === 1) this.ping(4000);
    }
    beat() { clearInterval(this.beater); this.beater = setInterval(() => this.ping(10000), 30000); }
    ping(ms) {
      const ws = this.ws;
      try { ws.send("ping"); } catch { return; }
      clearTimeout(this.pong);
      this.pong = setTimeout(() => { if (this.ws === ws) { this.ws = null; clearInterval(this.beater); try { ws.close(); } catch {} this.wait = 1000; this.connect(); } }, ms);
    }
    async message(raw) {
      clearTimeout(this.pong);
      if (raw === "pong") return;
      const m = JSON.parse(raw);
      switch (m.k) {
        case "sync":
          if (m.max < this.after) { this.after = 0; this.on.reset(); this.ws.close(); return; } // the relay cleared the room
          if (m.kind) this.kind = m.kind;
          this.on.sync?.(m); // max: the newest update the relay has, on: the PC is connected
          if (m.state) await this.state(m.state).catch(() => {});
          this.on.host(m.on);
          break;
        case "synced": { const b = this.batch; this.batch = null; if (b.length) this.on.feed(b); break; }
        case "feed": {
          let it;
          try { it = await this.ch.open("feed", m.d); } catch { it = null; }
          this.after = Math.max(this.after, m.seq);
          if (!it) break;
          it.room = this.ch.room; it.seq = m.seq;
          if (this.batch) this.batch.push(it); else this.on.feed([it]);
          break;
        }
        case "host": if (m.kind) this.kind = m.kind; this.on.host(m.on); break;
        case "state": await this.state(m.d); break;
        case "live": this.on.live((await this.ch.open("live", m.d)).img); break;
        case "res": { const r = await this.ch.open("res", m.d), p = this.pending.get(r.id); if (p) { this.pending.delete(r.id); clearTimeout(p.t); p.ok(r); } break; }
      }
    }
    async state(d) {
      const s = await this.ch.open("state", d); this.session = s.session;
      if (this.kind) s.kind = this.kind === "natro" ? "natro" : "lune"; // the relay checks who's really Natro, the PC can't vouch for itself
      this.on.state(s);
    }
    async cmd(what, extra = {}) {
      if (!this.ws || this.ws.readyState !== 1) throw new Error("Not connected yet");
      const id = [...crypto.getRandomValues(new Uint8Array(8))].map((x) => x.toString(16)).join("");
      const d = await this.ch.seal("cmd", { s: this.session, id, do: what, ...extra });
      const p = new Promise((ok, no) => this.pending.set(id, { ok, t: setTimeout(() => { this.pending.delete(id); no(new Error("Your PC didn't answer")); }, 20000) }));
      this.ws.send(JSON.stringify({ k: "cmd", d }));
      const r = await p;
      if (!r.ok) throw new Error(r.text || "That didn't work");
      return r;
    }
    close() { this.dead = true; clearTimeout(this.timer); clearTimeout(this.pong); clearInterval(this.beater); const w = this.ws; this.ws = null; if (w) w.close(); }
  }

  // ---------- notifications ----------
  // Each paired PC signs its own notifications, and a service worker can only hold one key, so every
  // PC gets its own registration.
  const push = {
    ok: () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window,
    async reg(room, make) {
      const scope = new URL(`push/${room}/`, location.href).href;
      let r = (await navigator.serviceWorker.getRegistrations()).find((x) => x.scope === scope);
      if (!r && make) r = await navigator.serviceWorker.register("sw.js", { scope });
      for (let i = 0; r && !r.active && i < 50; i++) await new Promise((k) => setTimeout(k, 100));
      return r;
    },
    async on(room, vapid) {
      const key = Uint8Array.from(atob(vapid.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
      const r = await push.reg(room, true);
      const old = await r.pushManager.getSubscription();
      if (old) await old.unsubscribe();
      return push.pack(await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
    },
    async get(room) { const r = await push.reg(room, false), s = r && await r.pushManager.getSubscription(); return s ? push.pack(s) : null; },
    async off(room) { const r = await push.reg(room, false); if (!r) return; const s = await r.pushManager.getSubscription(); if (s) await s.unsubscribe(); await r.unregister(); },
    pack: (s) => { const j = s.toJSON(); return { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }; },
  };
  return { clean, codeFrom, channel, store, Link, push };
})();
