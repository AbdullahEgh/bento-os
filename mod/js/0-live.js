/* Bento OS - LIVE UPDATES: a newer Bento OS takes over in the open window, Vivaldi stays open.
   Loaded first (the installers see to that). It notes what Bento OS's scripts hook into; when the installer has put newer
   files in place (custom-version.js changes, always copied last), it unhooks the old scripts, takes their elements out
   and loads the new ones. Pages are never touched. This window's own scripts are only Bento OS's: Vivaldi's run in another
   realm, so "f instanceof Function" tells them apart.
   This file itself is the one thing it can't swap: when it changes, the installer restarts Vivaldi as before. */
(() => {
  "use strict";
  const me = document.currentScript?.getAttribute("src") || "";
  if (!/^custom-0-live\.js/.test(me) || window.__vosLive) return;            // (the all-in-one file has nothing to swap)
  if (Object.keys(window).some(k => k.startsWith("__vosRan_"))) return;      // not first: its notes would be incomplete
  const F = Function, mine = f => f instanceof F;
  const st = window.setTimeout.bind(window), si = window.setInterval.bind(window), raf = window.requestAnimationFrame.bind(window), ric = window.requestIdleCallback?.bind(window);
  const add = EventTarget.prototype.addEventListener, anim = Element.prototype.animate;
  let gen = 0, stop = new AbortController(), off = [];
  const every = new Set();

  EventTarget.prototype.addEventListener = function (type, f, o) {
    const self = this ?? window;
    if (!mine(f)) return add.call(self, type, f, o);
    const opt = o && typeof o === "object" ? { ...o } : { capture: !!o };
    opt.signal = opt.signal ? AbortSignal.any([opt.signal, stop.signal]) : stop.signal;
    return add.call(self, type, f, opt);
  };
  // what was waiting when the new version came never runs
  const gated = f => { const g = gen; return mine(f) ? (...a) => { if (g === gen) return f(...a); } : f; };
  window.setTimeout = (f, ...a) => st(gated(f), ...a);
  window.setInterval = (f, ...a) => { const id = si(f, ...a); if (mine(f)) every.add(id); return id; };
  const ci = window.clearInterval.bind(window);
  window.clearInterval = id => { every.delete(id); ci(id); };
  window.requestAnimationFrame = f => raf(gated(f));
  if (ric) window.requestIdleCallback = (f, o) => ric(gated(f), o);
  const live = new Set();                                                    // observers (held weakly: theirs to drop)
  for (const n of ["MutationObserver", "ResizeObserver", "IntersectionObserver"]) {
    const C = window[n]; if (!C) continue;
    window[n] = class extends C { constructor(f, o) { super(f, o); const r = new WeakRef(this); live.add(r); if (live.size > 400) for (const x of live) if (!x.deref()) live.delete(x); } };
  }
  if (window.BroadcastChannel) { const C = window.BroadcastChannel; window.BroadcastChannel = class extends C { constructor(n) { super(n); off.push(() => this.close()); } }; }
  const ev = (o, n) => {
    const e = o?.[n]; if (!e?.addListener) return;
    const a = e.addListener.bind(e), r = e.removeListener.bind(e), on = new Set();
    try {
      e.addListener = (f, ...x) => { on.add(f); return a(f, ...x); };
      e.removeListener = f => { on.delete(f); return r(f); };
      ev.all.push(() => { for (const f of on) r(f); on.clear(); });
    } catch (x) {}
  };
  ev.all = [];
  const V = typeof vivaldi === "undefined" ? {} : vivaldi;
  for (const o of [chrome.tabs, chrome.windows, chrome.bookmarks, chrome.downloads, chrome.storage, chrome.history, chrome.sessions, chrome.runtime, V.prefs, V.tabsPrivate, V.windowPrivate, V.extensionActionUtils, V.utilities, V.notes])
    try { for (const n of Object.keys(o || {})) if (/^on[A-Z]/.test(n)) ev(o, n); } catch (e) {}

  const API = window.__vosLive = { swap, check, updated: null, keep: {}, kept: {} }   // keep: what each script hands to its next version;
  const before = new Set(Object.getOwnPropertyNames(window));
  const reactish = e => Object.keys(e).some(k => k.startsWith("__react"));
  const OURS = /^(vos|ft|lp|favicon-accent)-/;

  function takeOut() {
    gen++; stop.abort(); stop = new AbortController();
    for (const f of [...off.splice(0), ...ev.all]) try { f(); } catch (e) {}
    for (const r of live) try { r.deref()?.disconnect(); } catch (e) {}
    live.clear();
    for (const id of every) ci(id);
    every.clear();
    for (const e of [...document.querySelectorAll('[class*="vos-"],[class*="ft-"],[class*="lp-"],[id^="vos-"],[id^="favicon-accent-"]')])
      if (e.isConnected && (OURS.test(e.id) || [...e.classList].some(c => OURS.test(c))) && !reactish(e) && !e.matches("webview") && !e.querySelector("webview")) e.remove();
    // the notes on Vivaldi's own elements ("already hooked"): gone, the new version hooks them again. The data-ft / data-vos
    // attributes stay: they hold the floating windows in their place meanwhile (the page never resizes)
    for (const e of document.querySelectorAll("*")) for (const k of Object.keys(e)) if (/^__(vos|ft)/.test(k)) try { delete e[k]; } catch (x) {}
    Element.prototype.animate = anim;
    for (const k of Object.getOwnPropertyNames(window)) if (!before.has(k)) try { delete window[k]; } catch (e) {}
  }

  const shot = () => new Promise(done => {
    const cap = V.thumbnails?.captureUI; if (!cap || document.hidden) return done(null);
    const t = st(() => done(null), 700);
    try {
      cap.call(V.thumbnails, { windowId: window.vivaldiWindowId, posX: 0, posY: 0, width: innerWidth, height: innerHeight, encodeFormat: "jpg", encodeQuality: 95, saveToDisk: false, copyToClipboard: false }, (ok, url) => {
        void chrome.runtime.lastError;
        if (!ok || !/^data:image/.test(url || "")) return done(null);
        const im = new Image(); im.src = url;
        im.style.cssText = "position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:2147483647;pointer-events:none;";
        im.decode().then(() => { ci(t); document.body.appendChild(im); raf(() => raf(() => done(im))); st(() => im.remove(), 4000); }, () => done(null));
      });
    } catch (e) { done(null); }
  });
  let busy = false;
  async function swap() {
    if (busy) return false;
    busy = true;
    try {
      // the new files first, whole: never an old version taken out for one that can't load
      const tags = [...document.querySelectorAll('script[src^="custom-"]')].filter(s => !/^custom-0-live/.test(s.getAttribute("src")));
      const src = tags.map(s => s.getAttribute("src").split("?")[0]), v = Date.now();
      for (const s of src) { const r = await fetch(s + "?v=" + v); if (!r.ok || !(await r.text()).trim()) return false; }
      const old = [...document.querySelectorAll('link[href*="css-mods"]')], fresh = [];
      const from = window.vosVersion;
      for (const l of old) { const c = l.cloneNode(); await new Promise(r => { c.onload = c.onerror = r; l.after(c); st(r, 1500); }); fresh.push(c); }
      const photo = await shot();                                    // (what you see stays still while the new version draws itself)
      const kept = {}; for (const n in API.keep) try { kept[n] = API.keep[n](); } catch (e) {}
      API.keep = {}; API.kept = kept;
      takeOut();
      old.forEach(l => l.remove()); tags.forEach(s => s.remove());
      API.updated = { from, at: Date.now() };
      await Promise.all(src.map(s => new Promise(r => { const e = document.createElement("script"); e.async = false; e.src = s + "?v=" + v; e.onload = e.onerror = r; document.body.appendChild(e); })));
      if (photo) st(() => { photo.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: "forwards" }); st(() => photo.remove(), 160); }, 420);
      return true;
    } catch (e) { console.warn("Bento OS: live update", e); return false; }
    finally { busy = false; }
  }

  // a newer version in place? looked at when the window is used again, and now and then; it waits for a quiet moment
  let last = 0, hands = 0;
  for (const t of ["pointerdown", "pointermove", "pointerup", "keydown", "wheel"]) add.call(window, t, e => { last = Date.now(); if (t === "pointerdown") hands = 1; if (t === "pointerup" || (t === "pointermove" && !e.buttons)) hands = 0; }, { capture: true, passive: true });
  async function check() {
    if (busy || !window.vosVersion || !document.getElementById("browser") || document.querySelector("#browser.popup")) return;
    let t = ""; try { t = await (await fetch("custom-version.js?t=" + Date.now())).text(); } catch (e) { return; }
    const v = t.match(/vosVersion = "([^"]+)"/)?.[1];
    if (!v || v === window.vosVersion) return;
    if (hands || Date.now() - last < 1500) { st(check, 800); return; }
    await swap();
  }
  add.call(window, "focus", () => st(check, 300));
  si(() => { if (!document.hidden) check(); }, 15000);
})();
