#!/usr/bin/env python3
"""Builds the Lune website (plain static HTML for GitHub Pages).

Shared parts (head, nav, footer) and release data live here and in releases.json,
so every page stays consistent. Run from anywhere:  python3 _build/build.py
"""
import json, re, html, datetime, pathlib, hashlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "_build" / "releases.json").read_text())
SITE = "https://lune-macro.github.io"
DISCORD = "https://discord.gg/P6Z3xewhE6"
GITHUB = "https://github.com/Lune-Macro/Lune-Macro"
RELEASES = DATA["releases"]
LATEST = RELEASES[0]
DL_URL = DATA.get("download_url")
DL_VERSION = DATA.get("download_version")
DL_REL = next((r for r in RELEASES if r["version"] == DL_VERSION), LATEST) if DL_VERSION else LATEST
e = html.escape

def date(s):
    d = datetime.date.fromisoformat(s)
    return d.strftime("%b ") + str(d.day) + d.strftime(", %Y")

# ---------- icons (inline SVG, stroke style) ----------
def ic(name, extra=""):
    P = {
        "discord": '<path d="M8 17c-2 0-4-1-5-2 0-4 1-8 3-10 1-.5 2-1 3-1l1 1.5h4L15 4c1 0 2 .5 3 1 2 2 3 6 3 10-1 1-3 2-5 2l-1-2"/><circle cx="9" cy="11.5" r="1.2"/><circle cx="15" cy="11.5" r="1.2"/>',
        "download": '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
        "menu": '<path d="M4 7h16M4 12h16M4 17h16"/>',
        "check": '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
        "clock": '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
        "search": '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
        "chev": '<path d="M9 6l6 6-6 6"/>',
    }
    return f'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"{extra}>{P[name]}</svg>'

NAV = [("features", "Features", "/features/"), ("download", "Download", "/download/"), ("docs", "Docs", "/docs/"), ("changelog", "Changelog", "/changelog/")]

def shot(name, alt, eager=False, cap=None):
    load = 'fetchpriority="high"' if eager else 'loading="lazy"'
    c = f'<p class="cap">{e(cap)}</p>' if cap else ""
    return (f'<div class="frame"><button class="zoom" type="button" data-full="/assets/shots/{name}.webp" aria-label="Enlarge screenshot: {e(alt)}">'
            f'<img src="/assets/shots/{name}.webp" srcset="/assets/shots/{name}-800.webp 800w, /assets/shots/{name}.webp 1600w" sizes="(max-width: 980px) 100vw, 60vw" width="1600" height="976" alt="{e(alt)}" {load} decoding="async"></button></div>{c}')

def download_button(big=False):
    cls = "btn btn-primary" + ("" if big else "")
    if DL_URL:
        return f'<a class="{cls}" href="{e(DL_URL)}" download>{ic("download")}Download Lune v{e(DL_VERSION or LATEST["version"])}</a>'
    # Placeholder until the first public release: set download_url in _build/releases.json
    return f'<a class="btn" aria-disabled="true" role="link" tabindex="-1">{ic("download")}Download not available yet</a>'

def page(key, path, title, desc, body, extra_head=""):
    full_title = title if key == "home" else f"{title} · Lune"
    url = SITE + path
    links = "".join(f'<li><a href="{h}"{" aria-current=\"page\"" if k == key else ""}>{t}</a></li>' for k, t, h in NAV)
    mlinks = "".join(f'<a href="{h}"{" aria-current=\"page\"" if k == key else ""}>{t}{ic("chev", " width=\"18\" height=\"18\"")}</a>' for k, t, h in [("home", "Home", "/")] + NAV + [("community", "Community", "/community/"), ("about", "About", "/about/")])
    doc = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(full_title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{url}">
<meta name="theme-color" content="#0d0b0a">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Lune">
<meta property="og:title" content="{e(full_title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE}/assets/img/og.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/img/icon-64.png" type="image/png">
<link rel="apple-touch-icon" href="/assets/img/icon-180.png">
<link rel="preload" href="/assets/fonts/fredoka-latin-600-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/nunito-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/site.css?v={LATEST["version"]}b">
{extra_head}</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="nav">
  <div class="wrap">
    <a class="brand" href="/" aria-label="Lune home"><img src="/assets/img/icon-64.png" width="30" height="30" alt="">Lune</a>
    <nav aria-label="Main"><ul class="nav-links">{links}</ul></nav>
    <div class="nav-right">
      <a class="icon-link" href="{DISCORD}" target="_blank" rel="noopener" aria-label="Lune Discord (opens in a new tab)" title="Discord">{ic("discord")}</a>
      <a class="btn btn-primary btn-sm" href="/download/">Download</a>
      <button class="burger" type="button" aria-expanded="false" aria-controls="mnav" aria-label="Open menu">{ic("menu")}</button>
    </div>
  </div>
</header>
<nav class="mnav" id="mnav" aria-label="Mobile">{mlinks}<a class="btn btn-line" href="{DISCORD}" target="_blank" rel="noopener">{ic("discord")}Join the Discord</a></nav>
<main id="main">
{body}
</main>
<footer class="foot">
  <div class="wrap">
    <div class="foot-grid">
      <div><a class="brand" href="/"><img src="/assets/img/icon-64.png" width="30" height="30" alt="">Lune</a>
        <p>A free Bee Swarm Simulator macro for Windows, in active development.</p></div>
      <div><h5>Product</h5><ul><li><a href="/features/">Features</a></li><li><a href="/download/">Download</a></li><li><a href="/relay/">Relay phone app</a></li><li><a href="/changelog/">Changelog</a></li></ul></div>
      <div><h5>Help</h5><ul><li><a href="/docs/">Documentation</a></li><li><a href="/docs/#troubleshooting">Troubleshooting</a></li><li><a href="/community/">Community</a></li></ul></div>
      <div><h5>Lune</h5><ul><li><a href="/about/">About</a></li><li><a href="{DISCORD}" target="_blank" rel="noopener">Discord</a></li><li><a href="{GITHUB}" target="_blank" rel="noopener">Source code</a></li></ul></div>
    </div>
    <div class="foot-bot"><span>Lune v{e(LATEST['version'])} · {e(LATEST['kind'].lower())}, {date(LATEST['date'])}</span><span>Not affiliated with Roblox Corporation or Onett. Bee Swarm Simulator belongs to its owners.</span></div>
  </div>
</footer>
<script src="/assets/site.js?v={LATEST["version"]}b" defer></script>
</body>
</html>
"""
    out = ROOT / path.strip("/") / "index.html" if path != "/" else ROOT / "index.html"
    if path.endswith(".html"):
        out = ROOT / path.strip("/")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(doc)
    return out

def change_list(changes, limit=None):
    names = {"new": "New", "improved": "Improved", "fixed": "Fixed", "known": "Known issue", "changed": "Changed"}
    items = changes[:limit] if limit else changes
    return '<ul class="changes">' + "".join(
        f'<li data-type="{t}"><span class="ctype {t}">{names[t]}</span><span>{e(txt)}</span></li>' for t, txt in items) + "</ul>"

def ver_meta(r):
    return f'<div class="release-meta"><span class="pill acc">{e(r["kind"])}</span><span class="pill">{ic("clock", " width=\"14\" height=\"14\"")}<time datetime="{r["date"]}">{date(r["date"])}</time></span></div>'

DL_STATUS = ("Lune hasn't had a public release yet. Test builds are being made right now, and the download will appear here "
             "when the first public version is ready. The Discord is where that gets announced.")

# =====================================================================
# HOME
# =====================================================================
TABS = [
    ("kill", "Kill", "Every mob and boss with respawn timers, kill targets, priorities and notes, plus a Robo Bear log.", "Kill tab with Ladybug selected (sample data)"),
    ("inventory", "Collect", "Track your items with real BSS icons, set targets and see what you still need.", "Collect inventory (sample data)"),
    ("craft", "Crafting", "Pick a blender recipe and see what you have, what's missing and what to farm.", "Crafting planner for Purple Potion (sample data)"),
    ("themes", "Themes", "Eight built-in themes, each with its own logo, or build your own colors.", "Appearance settings with the 8 themes"),
    ("loadout", "Gear", "Record what you have equipped and what you own, slot by slot.", "Gear loadout page"),
    ("progress", "Progress", "A stage-by-stage progression guide with checklists, upgrades and the materials to save.", "Progress guide, Stage 2 (sample data)"),
]
tabs_html = "".join(
    f'<li role="presentation"><button role="tab" type="button" id="tab-{k}" aria-controls="show-panel" aria-selected="{"true" if i == 0 else "false"}" tabindex="{0 if i == 0 else -1}" '
    f'data-src="/assets/shots/{k}.webp" data-alt="{e(alt)}" data-cap="{e(alt)}"><b>{e(t)}</b><span>{e(d)}</span></button></li>'
    for i, (k, t, d, alt) in enumerate(TABS))

WORKS = [
    ("Hive Builder", "50 slots, levels, gifted, mutations, beequips, saved hives."),
    ("Gear Showcase", "Loadouts, owned gear, compare loadouts."),
    ("Kill planner", "Mobs, bosses, respawn timers, kill targets, Robo Bear log."),
    ("Collect planner", "Inventory, goals, checklists, crafting with verified recipes."),
    ("Gathering", "Resets, travels to your fields, places sprinklers, gathers and makes honey, with haste and field drift compensation. New, being tested."),
    ("Quests", "Reads the Quest Menu and your pinned quests, hands in and picks up quests, and gathers for 7 givers. New, being tested."),
    ("Progress guide", "Stage-by-stage progression from a guide video, with checklists and the materials you still need."),
    ("Honey tracking", "Reads your honey for Discord updates and the stuck check, and remembers it between restarts."),
    ("Discord updates", "Every step of the run posted like Natro, with Honey/Pollen images and a live honey message."),
    ("Phone app", "Watch and control Lune from your phone with Relay, with notifications. New, being tested."),
    ("Themes and profiles", "8 themes, custom colors, macro profiles, backups."),
    ("Floating window", "Fixed-size window with an optional always-on-top pin."),
    ("Home page", "Your current setup, your own welcome message, and a status bar you set up yourself."),
]
SOON = [
    ("AI token gathering", "Reading the field and walking to the best tokens."),
    ("Auto-collect", "Wealth Clock, dispensers, boosters and the Wind Shrine."),
    ("Mob hunting", "Uses the switches you set in the Kill tab."),
    ("Quest kills and items", "The quest goals Lune lists for you today."),
]
REQS = [
    ("System", "Windows 10 or 11, 64-bit"),
    ("Runtime", "Microsoft Edge WebView2 (built into Windows 11 and most Windows 10 PCs)"),
    ("Honey reading", "Windows' built-in text recognition (OCR) with an English language pack"),
    ("Game", "Roblox with Bee Swarm Simulator open and not minimized"),
    ("Disk", "About 16 MB for the app, plus your settings"),
]
def status_list(items, ok):
    icn = ic("check") if ok else ic("clock")
    return "<ul>" + "".join(f'<li><span class="{"ok-ic" if ok else "soon-ic"}">{icn}</span><div><b>{e(a)}</b><span>{e(b)}</span></div></li>' for a, b in items) + "</ul>"

home = f"""
<section class="hero">
  <div class="wrap">
    <div>
      <span class="eyebrow">Bee Swarm Simulator macro</span>
      <h1>Know your hive. <em>Then let it run.</em></h1>
      <p class="lead">Lune is a free, open-source Windows macro for Bee Swarm Simulator. It gathers in your fields, does quests and makes honey, plans your hive, gear, kills and crafting, walks you through progression, and reports to Discord.</p>
      <div class="cta">
        <a class="btn btn-primary" href="/download/">{ic("download")}Download</a>
        <a class="btn btn-line" href="{DISCORD}" target="_blank" rel="noopener">{ic("discord")}Join the Discord</a>
      </div>
      <p class="cta-note"><b>v{e(DL_REL['version'])}</b> {e(DL_REL['kind'].lower())} · {date(DL_REL['date'])} · {"Free download for Windows" if DL_URL else "No public download yet"}</p>
    </div>
    <div class="hero-shot">{shot("hive", "Lune's Hive Builder showing a full hive (sample data)", eager=True)}</div>
  </div>
</section>

<section class="facts" aria-label="At a glance">
  <div class="wrap"><ul>
    <li><b>Free</b><span>No keys, no paid tiers.</span></li>
    <li><b>Windows 10 and 11</b><span>One small app, no installer.</span></li>
    <li><b>Screen and keys only</b><span>Never reads or changes Roblox's memory.</span></li>
    <li><b>Open source</b><span>Written in Go. <a class="link" href="{GITHUB}" target="_blank" rel="noopener">Read the code</a>.</span></li>
  </ul></div>
</section>

<section class="section" aria-labelledby="tour-h">
  <div class="wrap">
    <div class="sec-head">
      <div><span class="idx">01 / THE APP</span><h2 id="tour-h">One window for everything Bee Swarm.</h2></div>
      <p>These are real screenshots of Lune. The hive, kills and items in them are sample data.</p>
    </div>
    <div class="showcase" data-showcase>
      <ul class="tabs" role="tablist" aria-label="Screenshots" aria-orientation="vertical">{tabs_html}</ul>
      <div id="show-panel" role="tabpanel" aria-live="polite">
        <p class="panel-desc">{e(TABS[0][2])}</p>
        <div class="frame"><button class="zoom" type="button" data-full="/assets/shots/{TABS[0][0]}.webp" aria-label="Enlarge screenshot"><img data-shot src="/assets/shots/{TABS[0][0]}.webp" width="1600" height="976" alt="{e(TABS[0][3])}" loading="lazy" decoding="async"></button></div>
        <p class="cap">{e(TABS[0][3])}</p>
      </div>
    </div>
  </div>
</section>

<section class="section alt" aria-labelledby="status-h">
  <div class="wrap">
    <div class="sec-head">
      <div><span class="idx">02 / WHERE IT IS</span><h2 id="status-h">What works today, and what's next.</h2></div>
      <p>Lune is in active development. Here is exactly what the current build does, and what is being built. No feature is listed as working until it actually ships.</p>
    </div>
    <div class="status">
      <div><h3>Works today <span class="pill ok">v{e(DL_REL['version'])}</span></h3>{status_list(WORKS, True)}</div>
      <div><h3>Being built <span class="pill soon">In development</span></h3>{status_list(SOON, False)}
        <p class="muted small" style="margin-top:16px">The settings for these are already in the app, so your setup is ready when they ship.</p></div>
    </div>
  </div>
</section>

<section class="section" aria-labelledby="rel-h">
  <div class="wrap release">
    <div>
      <span class="idx">03 / LATEST BUILD</span>
      <p class="release-ver" id="rel-h" style="margin-top:16px">v{e(LATEST['version'])}</p>
      {ver_meta(LATEST)}
      <p class="muted">{e(LATEST['summary'])}</p>
    </div>
    <div>
      {change_list(LATEST['changes'] + RELEASES[1]['changes'] + RELEASES[2]['changes'], 6)}
      <div class="cta"><a class="btn btn-line btn-sm" href="/changelog/">Full changelog</a><a class="link arrow" href="/download/">Download status</a></div>
    </div>
  </div>
</section>

<section class="section alt tight" aria-labelledby="dc-h">
  <div class="wrap band">
    <div><h2 id="dc-h">Building it with the community.</h2><p>Release news, help and feature requests happen on the Lune Discord.</p></div>
    <a class="btn btn-primary" href="{DISCORD}" target="_blank" rel="noopener">{ic("discord")}Join the Discord</a>
  </div>
</section>
"""
page("home", "/", "Lune: the Bee Swarm Simulator macro", "Lune is a free Bee Swarm Simulator macro for Windows with a Hive Builder, gear showcase, kill and collect planners, themes and Discord honey updates. Gathering and quests are new and being tested.", home)

# =====================================================================
# FEATURES
# =====================================================================
FEATS = [
 ("macro", "Macro automation", None, "home", "Lune's dashboard",
  "The macro runs from the dashboard or with your hotkeys, even while Roblox is focused. It only looks at the screen and presses keys, like you would.",
  [("Gathering: reset to hive, travel, sprinkler, pattern, return and convert (new, being tested)", 1),
   ("Quests: read the Quest Menu and pinned quests, hand in, pick up and gather for 7 givers (new, being tested)", 1),
   ("Gather with Shift Lock, and digi stops for patterns that support them", 1),
   ("Haste compensation: walks timed from the haste, coconut haste, haste+, bear, oil and smoothie buffs on screen", 1),
   ("Field drift compensation: walks back to the Supreme Saturator after each pattern loop", 1),
   ("Discord bot: check on and control Lune with slash commands", 1),
   ("Natro Macro's paths for all 17 fields, walk or cannon, and all 12 of its patterns", 1),
   ("Finds the Roblox window and reads your honey with the OCR built into Windows", 1),
   ("Reads your honey for Discord updates, kept between restarts", 1),
   ("Discord webhook updates with screenshots, every few minutes", 1),
   ("Start, pause and stop on any of F1 to F12", 1),
   ("Setup tools: find Roblox, read honey, test movement, save a screenshot, send a test Discord message", 1),
   ("AI token gathering", 0), ("Quest kills, items and Wealth Clock", 0), ("Auto-collect and boosts", 0)],
  "Gathering in testing"),
 ("hive", "Hive Builder", None, "hive", "Hive Builder with a full hive (sample data)",
  "A full 50-slot honeycomb you fill in yourself. Lune doesn't scan your hive: you're in control of what's recorded.",
  [("Bee level, gifted (with a gold glow), mutation and beequip per slot", 1), ("Bee list with search, rarity groups and counts", 1),
   ("Right-click menus, multi-select and Select multiple mode", 1), ("Color and rarity breakdown, average level", 1),
   ("Unlimited saved hives: rename, duplicate, delete", 1), ("Zoom, vertical or horizontal layout, undo", 1)], "Ready"),
 ("gear", "Gear Showcase", None, "loadout", "Gear loadout page",
  "Write down what you have equipped and everything you own, so you can plan upgrades and compare setups.",
  [("Loadout for every slot and amulet", 1), ("Collection of all gear with owned ticks and filters", 1), ("Compare two loadouts side by side", 1),
   ("Saved loadouts; beequips write into your hive", 1), ("Built-in gear icons (add your own for now)", 0)], "Ready"),
 ("kill", "Kill tab", None, "kill", "Kill tab (sample data)",
  "Every mob and boss in one list, so you know what's up and what you're aiming for.",
  [("31 mobs and bosses with search and filters", 1), ("Priority, kill targets with progress, notes", 1),
   ("Respawn countdowns from wiki times, or your own cooldown", 1), ("Robo Bear log: rounds, rewards, best round", 1),
   ("Mob hunting in the macro", 0)], "Planner ready"),
 ("collect", "Collect tab", None, "craft", "Crafting planner (sample data)",
  "An inventory you keep up to date, with goals and a crafting planner that does the maths.",
  [("All 52 items with the official BSS icons", 1), ("Targets, favorites and a still-needed column", 1),
   ("Several saved inventories, import and export", 1), ("Goals with progress bars, and checklists", 1),
   ("10 blender recipes checked against the wiki, broken down to base materials", 1), ("Tropical Drink recipe (not verified yet)", 0)], "Ready"),
 ("progress", "Progress guide", None, "progress", "Progress guide, Stage 2 (sample data)",
  "A progression guide you work through stage by stage. It follows a Bee Swarm guide video, and every line says whether it was on a slide, shown in game or said in the narration.",
  [("Stages in the video's order, each with a checklist marked required or optional", 1), ("Gear for each stage with honey and material costs, checked against your Collect inventory", 1),
   ("Up next and save these panels for your next upgrades", 1), ("Your own goals, notes and skips, and several progress profiles", 1),
   ("40 gifted types tracker, with a fill-in from your saved hives", 1), ("Nothing is read from the game: you tick off what you have", 1)], "Ready"),
 ("themes", "Custom themes", None, "themes", "Appearance settings",
  "Lune looks the way you want, from colors to fonts to roundness.",
  [("8 built-in themes, each with its own cat logo", 1), ("Edit every color, font, text size, density and roundness", 1),
   ("Background image", 1), ("Save, duplicate, import and export your own themes", 1), ("Interface scaling from 90% to 175%", 1)], "Ready"),
 ("profiles", "Profiles", None, "general", "General settings",
  "Keep different setups and switch between them without redoing anything.",
  [("Macro profiles for different setups", 1), ("Saved hives, loadouts and inventories", 1),
   ("Automatic daily backups (keeps 15), manual backup, export and restore", 1), ("A damaged settings file is set aside, not lost", 1)], "Ready"),
 ("stats", "Statistics and tracking", None, "inventory", "Collect inventory (sample data)",
  "Numbers you enter are always kept apart from numbers Lune records, so nothing is passed off as automatic.",
  [("Honey, honey per hour and session time (recorded by Lune)", 1), ("Kill totals, per-mob counts and session history (entered by you)", 1),
   ("Inventory change history", 1), ("Goal completion alerts", 1)], "Ready"),
]
sub = "".join(f'<li><a href="#{k}">{t}</a></li>' for k, t, *_ in FEATS) + '<li><a href="#qol">Quality of life</a></li>'
feats = []
for i, (k, t, _, img, alt, intro, ticks, state) in enumerate(FEATS):
    pill = "ok" if state in ("Ready", "Planner ready") else "soon"
    tk = "".join(f'<li{"" if ok else " class=\"soon\""}>{e(x)}{"" if ok else "<em>not yet</em>"}</li>' for x, ok in ticks)
    feats.append(f"""<article class="feat{' flip' if i % 2 else ''}" id="{k}">
  <div class="feat-text"><span class="idx">{i+1:02d}</span><h2>{e(t)}</h2><span class="pill {pill}">{e(state)}</span><p style="margin-top:16px">{e(intro)}</p><ul class="ticks">{tk}</ul></div>
  <div class="feat-media">{shot(img, alt, cap=alt)}</div>
</article>""")
QOL = [("Custom status bar", "Pick what the bar at the bottom shows and in what order."),
       ("Ctrl + K search", "Jump to any page or setting by name."), ("Searchable log", "Filter, copy and export what the macro did."),
       ("Floating window", "Compact, fixed size, with an always-on-top pin."), ("Remembers your place", "Reopens on your last page and window position."),
       ("Hotkey conflict warnings", "Tells you if another program already uses a key."), ("Keyboard shortcuts", "Undo, select all, zoom and more in the planners.")]
qol = "".join(f'<div><h4>{e(a)}</h4><p>{e(b)}</p></div>' for a, b in QOL)
features = f"""
<section class="phead"><div class="wrap"><span class="eyebrow">Features</span><h1>Everything in Lune, in detail.</h1>
<p>What each part of Lune does today. Anything still being built is marked <span class="pill">not yet</span> so you always know where things stand.</p></div></section>
<nav class="subnav" aria-label="Feature sections"><div class="wrap"><ul>{sub}</ul></div></nav>
<div class="wrap">{''.join(feats)}
<section class="feat feat-wide" id="qol"><div><span class="idx">{len(FEATS)+1:02d}</span><h2 style="margin:12px 0 24px">Quality-of-life tools</h2><div class="qol">{qol}</div></div></section>
</div>
<section class="section alt tight"><div class="wrap band"><div><h2>Want something added?</h2><p>Feature requests go in the Discord. Here's <a class="link" href="/community/#requests">how to ask</a>.</p></div><a class="btn btn-line" href="/download/">Download status</a></div></section>
"""
page("features", "/features/", "Features", "Everything Lune does: Hive Builder, Gear Showcase, Kill and Collect planners, themes, profiles, tracking and macro automation status.", features)

DL_SHA = DATA.get("download_sha256", "")
if DL_URL:
    DL_NOTICE = (f'<div class="notice"><b>Early test build, work in progress.</b> Gathering and quests are new and still being tested, '
                 f'and some features aren\'t built yet. Please report problems in the <a class="link" href="{DISCORD}" target="_blank" rel="noopener">Discord</a> with your log.</div>'
                 + (f'<p class="muted" style="margin:12px 0 0;font-size:13px;word-break:break-all">SHA-256: <code>{e(DL_SHA)}</code></p>' if DL_SHA else ""))
else:
    DL_NOTICE = f'<div class="notice"><b>No public release yet.</b> {e(DL_STATUS)}</div>'

# =====================================================================
# DOWNLOAD
# =====================================================================
download = f"""
<section class="phead"><div class="wrap"><span class="eyebrow">Download</span><h1>Get Lune.</h1><p>Free for Windows 10 and 11.</p></div></section>
<section class="section" style="border-top:0;padding-top:48px"><div class="wrap dl">
  <div class="dl-card">
    <div class="dl-top"><img src="/assets/img/icon-192.png" width="72" height="72" alt=""><div><h2>Lune v{e(DL_REL['version'])}</h2>{ver_meta(DL_REL)}</div></div>
    <div class="dl-body">
      {download_button(True)}
      {DL_NOTICE}
      <div class="cta" style="margin-top:16px"><a class="btn btn-line btn-sm" href="{DISCORD}" target="_blank" rel="noopener">{ic("discord")}Get notified on Discord</a><a class="link arrow" href="/changelog/">What's in v{e(DL_REL['version'])}</a></div>
    </div>
  </div>
  <div>
    <h3 style="margin-bottom:12px">System requirements</h3>
    <table class="spec"><tbody>
      {"".join(f'<tr><th scope="row">{e(k)}</th><td>{e(v)}</td></tr>' for k, v in REQS)}
    </tbody></table>
  </div>
</div></section>
<section class="section"><div class="wrap two">
  <div><span class="idx">INSTALL</span><h2 style="margin:12px 0 32px">Installing Lune</h2>
    <ol class="steps">
      <li><h4>Download Lune.exe</h4><p>Use the button above. It's a single file, about 13 MB.</p></li>
      <li><h4>Put it in its own folder</h4><p>Anywhere you like, for example Documents\\Lune. There's no installer.</p></li>
      <li><h4>Open it</h4><p>Windows may show "Windows protected your PC" because Lune isn't code-signed yet. Click <b>More info</b>, then <b>Run anyway</b>.</p></li>
      <li><h4>Set it up</h4><p>Open Bee Swarm, then follow <a class="link" href="/docs/#setup">Initial setup</a> in the docs.</p></li>
    </ol>
  </div>
  <div><span class="idx">GOOD TO KNOW</span><h2 style="margin:12px 0 24px">Important notes</h2>
    <div class="rows">
      <div class="row" style="grid-template-columns:1fr"><div><h4>Your settings stay on your PC</h4><p class="muted" style="margin:6px 0 0">Everything is saved in your user folder. Updating Lune doesn't touch them.</p><div class="code"><code>%APPDATA%\\Lune</code></div></div></div>
      <div class="row" style="grid-template-columns:1fr"><div><h4>Screen and keys only</h4><p class="muted" style="margin:6px 0 0">Lune never reads Roblox's memory, injects code or changes the game. It sees the screen and presses keys.</p></div></div>
      <div class="row" style="grid-template-columns:1fr"><div><h4>Use at your own risk</h4><p class="muted" style="margin:6px 0 0">Automating gameplay may be against Roblox's or the game's rules. You're responsible for how you use Lune.</p></div></div>
    </div>
  </div>
</div></section>
<section class="section alt tight"><div class="wrap"><span class="idx">PREVIOUS VERSIONS</span><h2 style="margin:12px 0 12px">Older downloads</h2>
<p class="muted" style="margin:0">Only the newest build is hosted here. Every earlier version's notes are in the <a class="link" href="/changelog/">changelog</a>.</p></div></section>
"""
page("download", "/download/", "Download", f"Download Lune for Windows. Current download v{DL_REL['version']}, release status, system requirements and install steps.", download)

# =====================================================================
# CHANGELOG
# =====================================================================
rels = []
for i, r in enumerate(RELEASES):
    rid = "v" + r["version"].replace(" ", "").replace("–", "-").replace(".", "-")
    rels.append(f"""<article class="rel{' latest' if i == 0 else ''}" id="{rid}">
  <div class="rel-side"><h2>v{e(r['version'])}</h2><time datetime="{r['date']}">{date(r['date'])}</time><span class="pill{' acc' if i == 0 else ''}">{e(r['kind'])}{' · latest' if i == 0 else ''}</span></div>
  <div class="rel-body"><h3>{e(r['summary'])}</h3>{change_list(r['changes'])}</div>
</article>""")
chips = "".join(f'<button class="chip" type="button" data-type="{k}" aria-pressed="{"true" if k == "all" else "false"}">{t}</button>' for k, t in [("all", "All"), ("new", "New"), ("improved", "Improved"), ("changed", "Changed"), ("fixed", "Fixed"), ("known", "Known issues")])
changelog = f"""
<section class="phead"><div class="wrap"><span class="eyebrow">Changelog</span><h1>Every change, every build.</h1><p>Newest first. v0.11.0 is the first public build, an early test build; earlier versions were private test builds.</p></div></section>
<section class="section" style="border-top:0;padding-top:40px"><div class="wrap">
  <div class="filters" role="group" aria-label="Filter changes">{chips}<label class="search"><span class="sr">Search the changelog</span>{ic("search")}<input id="cl-q" type="search" placeholder="Search changes" autocomplete="off"></label></div>
  <div class="timeline" data-changelog>{''.join(rels)}</div>
  <p class="empty" hidden>No changes match that filter.</p>
</div></section>
"""
page("changelog", "/changelog/", "Changelog", "Lune's version history: new features, improvements, fixes and known issues for every build.", changelog)

# =====================================================================
# DOCS
# =====================================================================
DOCS = [
 ("Getting started", [
  ("install", "Installation", f"""<p>Lune is a single app, <strong>Lune.exe</strong>. There is no installer.</p>
<div class="callout warn">Lune is an early test build. Get the newest one from the <a class="link" href="/download/">download page</a>.</div>
<ol><li>Download Lune.exe and put it in its own folder.</li><li>Double-click it. If Windows shows "Windows protected your PC", click <strong>More info</strong>, then <strong>Run anyway</strong>. Lune isn't code-signed yet, so Windows warns about it.</li>
<li>If Lune doesn't open at all, install the Microsoft Edge WebView2 Runtime from Microsoft and try again.</li></ol>
<p>Your settings, hives, gear, profiles, themes and planner data are saved here:</p><div class="code"><code>%APPDATA%\\Lune</code></div>
<p>To update, replace Lune.exe with the new one. Your data stays where it is.</p>
<p>Lune's log is saved to <code>%APPDATA%\\Lune\\logs\\lune.log</code>. If Lune ever closes on its own, a <code>crash-….txt</code> file there says why; send it in the Discord.</p>
<h3>Building from source</h3><p>The code is on <a class="link" href="https://github.com/Lune-Macro/Lune-Macro" target="_blank" rel="noopener">GitHub</a>. With Go 1.24 or newer installed, run this in the project folder:</p><div class="code"><code>go build -tags desktop,production -ldflags "-H windowsgui" -o build/Lune.exe .</code></div>"""),
  ("setup", "Initial setup", """<ol><li>Open Roblox and join Bee Swarm Simulator. Keep the game window visible, not minimized.</li>
<li>Open Lune and go to <strong>Home → Tools</strong>.</li>
<li>Next to <strong>Find Roblox</strong>, click <strong>Run</strong>. The log should say Lune found the window.</li>
<li>Run <strong>Read honey</strong> to check that Lune can read your honey.</li>
<li>Run <strong>Test movement</strong>. Your character walks forward and back for a second each.</li>
<li>Optional: paste a Discord webhook URL in <strong>Settings → Notifications</strong>, then click <strong>Send test message</strong>.</li></ol>
<div class="callout">Lune works only with what's on screen. If something is covering the game, it can't see it.</div>"""),
 ]),
 ("Using Lune", [
  ("macro", "Macro configuration", """<p>Press <kbd>F1</kbd> to start, <kbd>F2</kbd> to pause or resume and <kbd>F3</kbd> to stop. Change these in <strong>Settings → General → Hotkeys</strong>. They work while Roblox is focused.</p>
<h3>Gathering</h3><ol><li>In <strong>Settings → Macro</strong>, set your <strong>hive slot</strong> (1 is closest to the red cannon) and your exact <strong>move speed</strong> from the game's stats, without haste.</li>
<li>Put your sprinkler in hotbar slot 1 and pick which one you have, also in <strong>Settings → Macro</strong>.</li>
<li>Pick up to 3 fields. Each uses that field's usual pattern, size and sprinkler spot unless you change them.</li>
<li>Choose how long to stay (minutes) and when to leave (backpack %), then press <kbd>F1</kbd>.</li></ol>
<p>Lune cycles through your fields: reset at the hive, travel there, place the sprinkler, gather, go back and make honey. Paths and patterns come from Natro Macro.</p>
<h3>Quests</h3><ol><li>Turn on the quest givers you want in <strong>Macro → Quests</strong>.</li>
<li>In Bee Swarm's Quest Menu, tick the quests you want Lune to follow so they stay pinned on the left. Lune reads pinned quests without clicking, and only opens the menu for a giver that isn't pinned.</li>
<li>With Bee Swarm open, run <strong>Home → Tools → Check quests</strong> once: it logs every goal Lune read.</li>
<li>Start the macro. Between gather trips Lune reads your quests, hands in finished ones, picks up new ones and gathers where they need pollen or goo.</li></ol>
<p>Goals Lune can't do yet (kills, items, tokens, the Wealth Clock) are shown as "You" on the Quests page.</p>
<p><strong>Your own patterns:</strong> in <strong>Macro → Gather → Patterns</strong>, click <strong>Import…</strong> and pick Natro-style <code>.ahk</code> pattern files. Lune test-runs each one before adding it and skips copies of patterns it already has. Imported patterns show under "Your patterns" in each slot's pattern list.</p>
<p><strong>Settings strings:</strong> each slot has <strong>Copy settings</strong> and <strong>Paste settings</strong>, using the same text as Natro's field settings, for example <code>{"Name":"Pine Tree","Pattern":"Kettle","PatternSize":"M","SprinklerLoc":"Upper Left",...}</code>. <strong>More options</strong> shows width, camera turns, sprinkler spot and distance, pattern flips and return method for that slot.</p>
<div class="callout">Haste compensation (Settings → Macro) reads your speed buffs from the buff bar while walking. Field drift compensation is a switch on each gather slot and needs the Supreme Saturator.</div>
<h3>Settings for features still being built</h3><p>The <strong>Auto-collect</strong> page and the macro switches in the Kill tab are saved now and used once those features ship. Each page says so at the top.</p>
<h3>Progress guide</h3><p>Open <strong>Progress → Guide</strong>. Pick a stage on the left, tick off checklist items and the gear you own, and set your honey at the top. "You're here" marks the first stage you haven't finished.</p>
<ul><li>Materials come from your Collect inventory, so you only enter them once. <strong>Progress → Materials</strong> totals what everything you haven't finished still needs.</li>
<li>Use the ⋯ next to an item to skip it or add a note. <strong>Your goals</strong> holds things the guide doesn't cover.</li>
<li>Tags show where each line came from: <strong>Slide</strong> (written on screen), <strong>In game</strong> or <strong>Narration</strong>, with the video time.</li></ul>
<h3>Profiles</h3><p>Save your whole macro setup as a profile in <strong>Settings → Profiles</strong> and load it again in one click. The dashboard shows which profile is loaded.</p>"""),
  ("phone-app", "Phone app", """<p>Relay shows Lune on your phone and lets you control it from anywhere. It works on Android, and in the browser on iPhone.</p>
<ol><li>Get it from the <a class="link" href="/relay/">Relay page</a>.</li>
<li>In Lune, open <strong>Settings → Phone app</strong> and turn it on.</li>
<li>In Relay, pick Lune and scan the QR code. It connects by itself from then on.</li></ol>
<p>Keep your pairing code to yourself: anyone who has it can control Lune. If someone got it, make a new one in <strong>Settings → Phone app</strong>, which disconnects every phone.</p>"""),
  ("discord-bot", "Discord bot", """<p>Lune can run its own Discord bot, so you can check on it and control it from your phone with slash commands:</p>
<ul><li><code>/status</code>: state, field, run time and honey</li><li><code>/start</code>, <code>/pause</code> (pause or resume) and <code>/stop</code></li><li><code>/honey</code>, <code>/screenshot</code>, <code>/quests</code> and <code>/log</code></li></ul>
<h3>Setting it up</h3><ol><li>Go to <a class="link" href="https://discord.com/developers/applications" target="_blank" rel="noopener">discord.com/developers/applications</a> and click <strong>New Application</strong>. Name it whatever you like.</li>
<li>Open <strong>Bot</strong>, click <strong>Reset Token</strong> and copy the token. Treat it like a password: anyone with it can run your bot.</li>
<li>In Lune, open <strong>Settings → Notifications → Discord bot</strong>. Paste the token, add your Discord user ID (Discord → Settings → Advanced → Developer Mode, then right-click your name → <strong>Copy User ID</strong>), and turn the bot on. The log says when it's connected.</li>
<li>Back in the Developer Portal, open <strong>Installation</strong>, tick <strong>User Install</strong>, and open the install link. The commands then work in any DM or server. You can also invite the bot to your own server with the <strong>Guild Install</strong> link.</li></ol>
<div class="callout">Only the user IDs you list can use the commands; anyone else gets told they're not allowed. The bot only runs while Lune is open.</div>"""),
  ("window", "The Lune window", """<p>Lune is a fixed-size floating window, like Natro. Drag the top bar to move it. Lune remembers where you left it.</p>
<ul><li><strong>Size:</strong> Compact (880 × 560), Small, Medium or Large in <strong>Settings → General → Window</strong>.</li>
<li><strong>Always on top:</strong> off by default. Click the pin in the top bar, or use the switch in the same settings page.</li>
<li><strong>Text size:</strong> <kbd>Ctrl</kbd> + <kbd>+</kbd> / <kbd>−</kbd> scales the interface from 90% to 175%; <kbd>Ctrl</kbd> + <kbd>0</kbd> resets it.</li></ul>"""),
  ("hive", "Hive Builder", """<p>Open <strong>Hive → Hive</strong>. You fill in your hive yourself; Lune never scans the game for it.</p>
<ul><li>Set how many slots your hive has (1–50) with <strong>−</strong> and <strong>+</strong> in the toolbar, or click the dashed <strong>+</strong> cell to unlock the next one.</li><li>Click an empty slot to add a bee, or pick a bee on the left and click slots to fill them quickly.</li><li>Click a bee to set its level, gifted, mutation and beequip.</li>
<li>Right-click for bulk actions. <kbd>Ctrl</kbd> + <kbd>A</kbd> selects all, <kbd>G</kbd> toggles gifted, <kbd>Del</kbd> removes, <kbd>Ctrl</kbd> + <kbd>Z</kbd> undoes.</li>
<li>Drag bees to rearrange. <kbd>Ctrl</kbd> + scroll zooms.</li><li>Use the hive menu at the top to create, rename, duplicate or delete saved hives.</li></ul>
<p>You can swap in your own bee pictures: put PNGs named after each bee in this folder and click <strong>Reload</strong>:</p><div class="code"><code>%APPDATA%\\Lune\\custom-bee-icons</code></div>"""),
  ("gear", "Gear Showcase", """<p><strong>Hive → Loadout</strong> records what you have equipped: click a slot and choose the item. <strong>Hive → Collection</strong> lists every piece of gear: tick what you own, double-click to equip.</p>
<ul><li>Right-click a category to mark everything in it as owned.</li><li>Save several loadouts and compare two of them.</li><li>Beequips go on bees, so you set them in the Hive Builder.</li></ul>
<p>Gear has no icons yet. You can add your own PNGs here:</p><div class="code"><code>%APPDATA%\\Lune\\custom-gear-icons</code></div>"""),
  ("killcollect", "Kill and Collect", """<h3>Kill</h3><ul><li><strong>Mobs and bosses:</strong> click a mob for priority, kill target, kills, respawn timer and notes. <strong>Killed just now</strong> starts its respawn countdown.</li>
<li>Switches on mobs tagged <strong>macro</strong> are the macro's own settings; the rest are for planning.</li><li><strong>Robo Bear:</strong> log each run's round, rewards and notes.</li>
<li><strong>Stats:</strong> totals, per-mob counts and history. Numbers you enter are labeled "entered by you", kept apart from anything Lune records.</li></ul>
<h3>Collect</h3><ul><li><strong>Inventory:</strong> type amounts or use <strong>−</strong> / <strong>+</strong> (hold <kbd>Shift</kbd> for 10). Set targets to see what you still need.</li>
<li>The <strong>⋯</strong> menu next to the inventory name creates, duplicates, renames, imports, exports and deletes inventories.</li>
<li><strong>Goals and lists:</strong> goals track amounts from your inventory and tell you when they're done. Checklists are free text.</li>
<li><strong>Crafting:</strong> pick a recipe and an amount to see what's missing. <strong>Add missing to a goal</strong> turns the shortfall into a goal; <strong>I crafted</strong> updates your inventory.</li></ul>"""),
  ("themes", "Theme customization", """<p>Open <strong>Settings → Appearance</strong>.</p>
<ul><li>Pick one of 8 built-in themes. Each comes with its own logo, which you can also pick on its own.</li><li>Change any color by hex code, plus font, text size, density, roundness, animations and a background image.</li>
<li>Save your changes as a custom theme, then rename, duplicate, export or import it. Exported themes are small files you can share.</li></ul>"""),
 ]),
 ("Help", [
  ("troubleshooting", "Troubleshooting", """<details><summary>"Roblox not found"</summary><p>Make sure Bee Swarm is open and not minimized, then run <strong>Find Roblox</strong> in Home → Tools again.</p></details>
<details><summary>Honey shows "couldn't read"</summary><p>Lune uses the text recognition built into Windows. Check that an English language pack is installed in Windows settings, and that the honey counter isn't covered by another window.</p></details>
<details><summary>A hotkey doesn't work</summary><p>Another program is already using that key, and the log says which one. Pick a different key in Settings → General → Hotkeys.</p></details>
<details><summary>Lune won't open</summary><p>Install the Microsoft Edge WebView2 Runtime, then open Lune again. If Windows blocked it, use More info → Run anyway.</p></details>
<details><summary>My settings were reset</summary><p>If the settings file gets damaged, Lune sets it aside and starts fresh rather than crashing. Restore a backup in Settings → Data. Backups are kept here:</p><div class="code"><code>%APPDATA%\\Lune\\backups</code></div></details>
<details><summary>Discord updates don't arrive</summary><p>Click <strong>Send test message</strong> in Settings → Notifications. If nothing arrives, copy the webhook URL again from your Discord channel settings.</p></details>"""),
  ("faq", "FAQ", """<details><summary>Is Lune free?</summary><p>Yes.</p></details>
<details><summary>Does Lune read Roblox's memory or inject anything?</summary><p>No. It only looks at the screen and presses keys, like you would.</p></details>
<details><summary>Can Lune gather or do quests yet?</summary><p>Yes, both are new and being tested: gathering since v0.9.0 and quests since v0.11.0. For quests Lune does the pollen and goo goals; kills, items and tokens are listed for you.</p></details>
<details><summary>Does it work on Mac or mobile?</summary><p>No, Lune is Windows only.</p></details>
<details><summary>Where's the download?</summary><p>On the <a class="link" href="/download/">download page</a>. It's an early test build, so expect rough edges and report problems in the Discord.</p></details>
<details><summary>Can I move my data to another PC?</summary><p>Yes. Make a backup in Settings → Data, copy it over and restore it there.</p></details>"""),
 ]),
]
dside, dbody = [], []
for group, secs in DOCS:
    dside.append(f"<h5>{e(group)}</h5>" + "".join(f'<a href="#{k}">{e(t)}</a>' for k, t, _ in secs))
    dbody += [f'<section id="{k}" aria-labelledby="{k}-h"><h2 id="{k}-h">{e(t)}</h2>{b}</section>' for k, t, b in secs]
docs = f"""
<section class="phead"><div class="wrap"><span class="eyebrow">Documentation</span><h1>How to use Lune.</h1><p>Setup, every tab, and fixes for common problems.</p></div></section>
<div class="wrap docs">
  <aside class="dside" aria-label="Documentation">
    <label class="search"><span class="sr">Search the docs</span>{ic("search")}<input id="doc-q" type="search" placeholder="Search docs  ( / )" autocomplete="off"></label>
    <button class="btn btn-line btn-sm dtoggle" type="button" aria-expanded="false">Sections{ic("chev", " width=\"16\" height=\"16\"")}</button>
    <nav>{''.join(dside)}</nav>
  </aside>
  <div class="dcontent"><p class="dhits" hidden aria-live="polite"></p>{''.join(dbody)}</div>
</div>
"""
page("docs", "/docs/", "Documentation", "Lune documentation: installation, setup, macro configuration, Hive Builder, Gear Showcase, Kill and Collect, themes, troubleshooting and FAQ.", docs)

# =====================================================================
# COMMUNITY
# =====================================================================
community = f"""
<section class="phead"><div class="wrap"><span class="eyebrow">Community</span><h1>Talk to us.</h1><p>Lune's community lives on Discord. It's the place for release news, help and ideas.</p></div></section>
<section class="section" style="border-top:0;padding-top:48px"><div class="wrap">
  <div class="discord-card"><span class="d-ic">{ic("discord")}</span><div class="t"><h2>The Lune Discord</h2><p>Announcements, support and feature requests.</p></div><a class="btn btn-primary" href="{DISCORD}" target="_blank" rel="noopener">Join the Discord</a></div>
  <div class="rows" style="margin-top:48px">
    <div class="row" id="support"><div><span class="idx">SUPPORT</span><h3 style="margin-top:10px">Getting help</h3></div><div><p>Check the <a class="link" href="/docs/#troubleshooting">troubleshooting guide</a> first; most problems are covered there. If you're still stuck, ask in the Discord and say which version of Lune you're on. It's shown under the sidebar in the app.</p></div></div>
    <div class="row" id="bugs"><div><span class="idx">BUGS</span><h3 style="margin-top:10px">Reporting a bug</h3></div><div><ol>
      <li>Note your Lune version and what you were doing when it happened.</li>
      <li>Open <strong>Home → Log</strong> and click <strong>Export</strong> to save the log.</li>
      <li>Post in the Discord with the steps to make it happen again, the log file and a screenshot if it helps.</li></ol>
      <p class="muted small">Logs don't contain passwords. Remove your Discord webhook URL from anything you share.</p></div></div>
    <div class="row" id="requests"><div><span class="idx">IDEAS</span><h3 style="margin-top:10px">Requesting a feature</h3></div><div><p>Post your idea in the Discord with what you want it to do and why it would help. Check the <a class="link" href="/#status-h">what's next list</a> first in case it's already being built.</p></div></div>
    <div class="row"><div><span class="idx">RULES</span><h3 style="margin-top:10px">Be decent</h3></div><div><p>Be kind, stay on topic, and don't share anything that breaks Roblox's rules or other people's privacy.</p></div></div>
  </div>
</div></section>
"""
page("community", "/community/", "Community", "Join the Lune Discord for release news, support, bug reports and feature requests.", community)

# =====================================================================
# ABOUT
# =====================================================================
about = f"""
<section class="phead"><div class="wrap"><span class="eyebrow">About</span><h1>Why Lune exists.</h1></div></section>
<section class="section" style="border-top:0;padding-top:48px"><div class="wrap two">
  <div class="prose">
    <p>Lune is a Bee Swarm Simulator macro built from scratch. It started as a fork of existing macros and turned into its own project, with the aim of combining the best ideas from the macros players already use with a cleaner, calmer app.</p>
    <p>It's written in Go, runs as one small Windows app and only works with what's on your screen. It never touches Roblox's memory.</p>
    <p>Gathering is built on <a class="link" href="https://github.com/NatroTeam/NatroMacro" target="_blank" rel="noopener">Natro Macro</a>'s field paths and patterns, used under the GNU GPL v3, so Lune is GPL v3 too.</p>
    <h2>Where it's at</h2>
    <p>The planners are done: Hive Builder, Gear Showcase, Kill and Collect. The macro finds Roblox, reads your honey and reports to Discord. Gathering and quests work and are being tested, and the Progress tab walks you through the game stage by stage. AI token gathering and auto-collect are next. The <a class="link" href="/changelog/">changelog</a> has every step.</p>
    <h2>Honest by design</h2>
    <p>Lune doesn't pretend. Anything you type in is labeled as yours, anything Lune records is labeled as recorded, and features that aren't finished say so.</p>
    <h2>Open source</h2>
    <p>Lune's full source code is on <a class="link" href="{GITHUB}" target="_blank" rel="noopener">GitHub</a>, so you can see exactly what it does and build it yourself.</p>
    <p class="muted small">Lune was previously called Arc Macro.</p>
  </div>
  <div>{shot("themes", "Lune's Appearance settings", cap="Lune's Appearance settings")}</div>
</div></section>
"""
page("about", "/about/", "About", "What Lune is, why it exists and where development is at.", about)

# =====================================================================
# RELAY (the phone app: /app/ is the app itself, this page is where to get it)
# =====================================================================
RELAY = json.loads((ROOT / "_build" / "relay.json").read_text())
RELAY_APK = f"/relay/Relay-{RELAY['version']}.apk"
RELAY_SHA = hashlib.sha256((ROOT / RELAY_APK[1:]).read_bytes()).hexdigest()
rshot = lambda n, alt: f'<img src="/assets/relay/{n}.webp" width="720" height="1520" alt="{e(alt)}" loading="lazy" decoding="async" style="width:100%;height:auto;border-radius:18px;border:1px solid var(--line,#2a2420)">'
relay = f"""
<section class="phead"><div class="wrap"><img src="/assets/relay/icon.png" width="72" height="72" alt="" style="margin-bottom:18px"><h1>Relay</h1><p>See and control your macro from your phone. Works with Lune and Natro.</p>
  <div class="cta" style="margin-top:24px"><a class="btn btn-primary" href="{RELAY_APK}" download>{ic("download")}Download for Android</a><a class="btn btn-line" href="/app/">Open in your browser</a></div>
  <p class="muted small" style="margin-top:14px">Version {e(RELAY['version'])}, for Android 8 and newer.</p></div></section>
<section class="section"><div class="wrap" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:24px;max-width:960px">
  {rshot("now", "Relay showing a running macro, its honey and a chart of the session")}{rshot("updates", "Relay's list of updates from the macro")}{rshot("quests", "Relay showing quest progress")}
</div></section>
<section class="section alt"><div class="wrap two">
  <div><h2 style="margin-bottom:20px">Set it up</h2>
    <ol class="steps">
      <li><h4>Install Relay</h4><p>Open the download on your phone. Android may ask you to allow installs from your browser, because Relay isn't on the Play Store.</p></li>
      <li><h4>Turn it on in your macro</h4><p>In Lune, go to Settings, then Phone app. In Natro, run PHONE APP.bat from your Natro folder.</p></li>
      <li><h4>Scan the code</h4><p>Pick your macro in Relay and scan the QR code on your PC. After that it connects by itself.</p></li>
    </ol>
    <p class="muted small">{e(RELAY['needs'])}</p>
  </div>
  <div><h2 style="margin-bottom:20px">On iPhone</h2><p>Open <a class="link" href="/app/">the browser version</a> in Safari, tap Share, then Add to Home Screen, and open it from there. That's also what lets it send notifications.</p>
    <h2 style="margin:36px 0 20px">Privacy</h2><p>What passes between your PC and phone is encrypted with your pairing code, so the server in between can't read it. Don't share your code: anyone who has it can control your macro.</p>
    <p class="muted small" style="word-break:break-all">SHA-256 of the download: <code>{RELAY_SHA}</code></p></div>
</div></section>
"""
page("relay", "/relay/", "Relay", "See and control Lune or Natro from your phone: live honey, updates, quests, screenshots and notifications.", relay)

# ---------- 404 ----------
nf = f"""<section class="wrap nf"><span class="big">404</span><h1 style="font-size:36px;margin:12px 0">That page doesn't exist.</h1><p class="muted">It may have moved when the site was rebuilt.</p><div class="cta"><a class="btn btn-primary" href="/">Go home</a><a class="btn btn-line" href="/docs/">Read the docs</a></div></section>"""
page("404", "/404.html", "Page not found", "This page doesn't exist.", nf)

# ---------- sitemap / robots ----------
paths = ["/", "/features/", "/download/", "/changelog/", "/docs/", "/community/", "/about/", "/relay/"]
(ROOT / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"  <url><loc>{SITE}{p}</loc><lastmod>{LATEST['date']}</lastmod></url>\n" for p in paths) + "</urlset>\n")
(ROOT / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {SITE}/sitemap.xml\n")
# release data for the Lune Discord server bot (/download, /changelog, release announcements)
(ROOT / "releases.json").write_text(json.dumps({"download_url": (SITE + DATA["download_url"]) if DATA.get("download_url", "").startswith("/") else DATA.get("download_url", ""),
    "download_version": DATA.get("download_version", ""), "download_sha256": DATA.get("download_sha256", ""), "site": SITE, "discord": DISCORD,
    "requirements": [[k, v] for k, v in REQS], "works": [[k, v] for k, v in WORKS], "soon": [[k, v] for k, v in SOON],
    "notice": DATA.get("notice", ""), "releases": DATA["releases"][:30]}, indent=1, ensure_ascii=False) + "\n")
# the docs as plain text, for the bot's /docs search
import html as _html
def _text(h):
    h = re.sub(r"<(li|p|h3|summary|details|tr|ol|ul|div)[^>]*>", "\n", h)
    h = re.sub(r"<[^>]+>", "", h)
    return re.sub(r"\n\s*\n+", "\n", _html.unescape(h)).strip()
(ROOT / "docs.json").write_text(json.dumps({"site": SITE, "sections": [{"key": k, "group": g, "title": t, "url": f"{SITE}/docs/#{k}", "text": _text(b)}
    for g, secs in DOCS for k, t, b in secs]}, indent=1, ensure_ascii=False) + "\n")
print("built", len(paths) + 1, "pages")
