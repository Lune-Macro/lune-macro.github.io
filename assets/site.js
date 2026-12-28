// Lune website behaviour: mobile menu, screenshot tabs, lightbox, copy buttons,
// docs search + section tracking, changelog filters, features section tracking.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // ---------- mobile menu ----------
  const burger = $(".burger"), mnav = $("#mnav");
  if (burger && mnav) {
    const set = (open) => {
      burger.setAttribute("aria-expanded", open);
      burger.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      mnav.classList.toggle("open", open);
      mnav.inert = !open;
      document.body.classList.toggle("menu-open", open);
      if (open) mnav.querySelector("a").focus();
    };
    mnav.inert = true;
    burger.addEventListener("click", () => set(burger.getAttribute("aria-expanded") !== "true"));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && mnav.classList.contains("open")) { set(false); burger.focus(); } });
    mnav.addEventListener("click", (e) => { if (e.target.closest("a")) set(false); });
    matchMedia("(min-width: 881px)").addEventListener("change", (e) => e.matches && set(false));
  }

  // ---------- lightbox ----------
  let lb;
  function openLightbox(src, alt, from) {
    if (!lb) {
      lb = document.createElement("div");
      lb.className = "lb"; lb.setAttribute("role", "dialog"); lb.setAttribute("aria-modal", "true"); lb.setAttribute("aria-label", "Screenshot");
      lb.innerHTML = `<button class="lb-close" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button><figure><img alt=""><figcaption></figcaption></figure>`;
      document.body.appendChild(lb);
      const close = () => { lb.classList.remove("open"); document.body.style.overflow = ""; lb._from && lb._from.focus(); };
      lb.addEventListener("click", (e) => { if (e.target === lb || e.target.closest(".lb-close")) close(); });
      document.addEventListener("keydown", (e) => { if (lb.classList.contains("open") && (e.key === "Escape" || e.key === "Tab")) { if (e.key === "Escape") close(); else { e.preventDefault(); $(".lb-close", lb).focus(); } } });
    }
    $("img", lb).src = src; $("img", lb).alt = alt; $("figcaption", lb).textContent = alt;
    lb._from = from; lb.classList.add("open"); document.body.style.overflow = "hidden"; $(".lb-close", lb).focus();
  }
  document.addEventListener("click", (e) => {
    const z = e.target.closest("button.zoom");
    if (z) { const img = $("img", z); openLightbox(z.dataset.full || img.src, img.alt, z); }
  });

  // ---------- screenshot tabs ----------
  $$("[data-showcase]").forEach((box) => {
    const tabs = $$('[role="tab"]', box), img = $("[data-shot]", box), zoom = $("button.zoom", box), desc = $(".panel-desc", box), cap = $(".cap", box);
    const pick = (t, focus) => {
      tabs.forEach((x) => { const on = x === t; x.setAttribute("aria-selected", on); x.tabIndex = on ? 0 : -1; });
      img.src = t.dataset.src; img.alt = t.dataset.alt; zoom.dataset.full = t.dataset.src;
      if (desc) desc.textContent = $("span", t).textContent;
      if (cap) cap.textContent = t.dataset.cap;
      if (focus) t.focus();
    };
    tabs.forEach((t, i) => {
      t.addEventListener("click", () => pick(t));
      t.addEventListener("keydown", (e) => {
        const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
        if (d) { e.preventDefault(); pick(tabs[(i + d + tabs.length) % tabs.length], true); }
        if (e.key === "Home") { e.preventDefault(); pick(tabs[0], true); }
        if (e.key === "End") { e.preventDefault(); pick(tabs[tabs.length - 1], true); }
      });
    });
    tabs.forEach((t) => { const p = new Image(); p.src = t.dataset.src; }); // warm the cache
  });

  // ---------- copy buttons ----------
  $$(".code").forEach((c) => {
    const b = document.createElement("button");
    b.className = "copy"; b.type = "button"; b.textContent = "Copy"; b.setAttribute("aria-label", "Copy to clipboard");
    b.addEventListener("click", async () => {
      const text = $("code", c).textContent;
      try { await navigator.clipboard.writeText(text); }
      catch { const r = document.createRange(); r.selectNodeContents($("code", c)); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand("copy"); s.removeAllRanges(); }
      b.textContent = "Copied"; b.classList.add("done");
      setTimeout(() => { b.textContent = "Copy"; b.classList.remove("done"); }, 1600);
    });
    c.appendChild(b);
  });

  // ---------- section tracking (features subnav + docs sidebar) ----------
  function spy(links, onClass = "on") {
    const map = new Map(links.map((a) => [a.getAttribute("href").slice(1), a]));
    const targets = [...map.keys()].map((id) => document.getElementById(id)).filter(Boolean);
    if (!targets.length) return;
    const update = () => {
      const y = scrollY + innerHeight * 0.3;
      let cur = targets[0];
      for (const t of targets) if (!t.hidden && t.offsetTop <= y) cur = t;
      links.forEach((a) => a.classList.remove(onClass));
      const a = map.get(cur.id);
      if (a) {
        a.classList.add(onClass);
        const bar = a.closest("ul");
        if (a.closest(".subnav") && bar) { // keep the active tab visible by scrolling the bar only, never the page
          const l = a.offsetLeft - bar.offsetLeft, r = l + a.offsetWidth;
          if (l < bar.scrollLeft) bar.scrollLeft = l - 12;
          else if (r > bar.scrollLeft + bar.clientWidth) bar.scrollLeft = r - bar.clientWidth + 12;
        }
      }
    };
    addEventListener("scroll", update, { passive: true }); update();
  }
  spy($$(".subnav a"));
  spy($$(".dside nav a"));

  // ---------- docs search ----------
  const dq = $("#doc-q");
  if (dq) {
    const secs = $$(".dcontent section"), hits = $(".dhits"), side = $$(".dside nav a");
    const orig = new Map(secs.map((s) => [s, s.innerHTML]));
    const run = () => {
      const q = dq.value.trim().toLowerCase();
      let n = 0;
      secs.forEach((s) => {
        s.innerHTML = orig.get(s);
        const match = !q || s.textContent.toLowerCase().includes(q);
        s.hidden = !match; if (match) n++;
        const a = side.find((x) => x.getAttribute("href") === "#" + s.id); if (a) a.hidden = !match;
        if (q && match) highlight(s, q);
      });
      $$(".code", $(".dcontent")).forEach((c) => { if (!$(".copy", c)) rewireCopy(c); });
      hits.hidden = !q;
      hits.textContent = n ? `${n} section${n === 1 ? "" : "s"} mention “${dq.value.trim()}”` : `Nothing matches “${dq.value.trim()}”. Try a shorter word, or ask in the Discord.`;
      if (q && n) { const first = secs.find((s) => !s.hidden); first.querySelectorAll("details").forEach((d) => { if (d.textContent.toLowerCase().includes(q)) d.open = true; }); }
    };
    function highlight(root, q) {
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => n.parentElement.closest("code,button,script") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
      const nodes = []; while (walk.nextNode()) nodes.push(walk.currentNode);
      for (const t of nodes) {
        const i = t.data.toLowerCase().indexOf(q); if (i < 0) continue;
        const m = document.createElement("mark"); const after = t.splitText(i); after.splitText(q.length);
        m.textContent = after.data; after.replaceWith(m);
        const d = m.closest("details"); if (d) d.open = true;
      }
    }
    function rewireCopy(c) { // innerHTML reset drops listeners; re-add the copy button
      const old = $(".copy", c); if (old) old.remove();
      const b = document.createElement("button"); b.className = "copy"; b.type = "button"; b.textContent = "Copy";
      b.onclick = async () => { try { await navigator.clipboard.writeText($("code", c).textContent); } catch {} b.textContent = "Copied"; b.classList.add("done"); setTimeout(() => { b.textContent = "Copy"; b.classList.remove("done"); }, 1600); };
      c.appendChild(b);
    }
    let t; dq.addEventListener("input", () => { clearTimeout(t); t = setTimeout(run, 120); });
    dq.addEventListener("keydown", (e) => { if (e.key === "Escape") { dq.value = ""; run(); } });
    document.addEventListener("keydown", (e) => { if (e.key === "/" && document.activeElement.tagName !== "INPUT") { e.preventDefault(); dq.focus(); } });
    const tg = $(".dtoggle");
    if (tg) tg.addEventListener("click", () => { const nav = $(".dside nav"); const open = !nav.classList.contains("open"); nav.classList.toggle("open", open); tg.setAttribute("aria-expanded", open); });
  }

  // ---------- changelog filters ----------
  const cl = $("[data-changelog]");
  if (cl) {
    const chips = $$(".chip", cl.parentElement), q = $("#cl-q"), rels = $$(".rel", cl), empty = $(".empty", cl.parentElement);
    let type = "all";
    const run = () => {
      const text = (q.value || "").trim().toLowerCase(); let shown = 0;
      rels.forEach((r) => {
        let any = 0;
        $$(".changes li", r).forEach((li) => {
          const ok = (type === "all" || li.dataset.type === type) && (!text || li.textContent.toLowerCase().includes(text) || $(".rel-side", r).textContent.toLowerCase().includes(text));
          li.hidden = !ok; if (ok) any++;
        });
        r.hidden = !any; if (any) shown++;
      });
      empty.hidden = shown > 0;
    };
    chips.forEach((c) => c.addEventListener("click", () => { type = c.dataset.type; chips.forEach((x) => x.setAttribute("aria-pressed", x === c)); run(); }));
    q.addEventListener("input", run);
    const h = location.hash.slice(1); if (h && document.getElementById(h)) document.getElementById(h).scrollIntoView();
  }
})();
