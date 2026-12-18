/* 1.0.386: NOT IN A POPUP WINDOW - a site's own popup window (an email opened, a sign-in) stays a plain Vivaldi window:
   none of the mod runs there, and its look (the CSS mods) is switched off there, so its page is square and whole */
(function (vosRun) {
  const go = () => {
    const b = document.getElementById("browser"); if (!b) return setTimeout(go, 30);
    if (b.classList.contains("popup")) { document.querySelectorAll('link[href*="css-mods"]').forEach(l => { l.disabled = true; }); return; }
    if (window.__vosRan_ft) return; window.__vosRan_ft = 1;   // 1.0.425: loaded twice (an older install's all-in-one file left beside the separate ones): the second copy does nothing - two timers, a Bento click undone by its twin
    vosRun();
  };
  go();
})(function () {
/* 1.0.481: THE GRAY BUTTON HELD - one list of page sizes, for an app's button and the Claude / ChatGPT popups' alike */
const SCALE_STEPS = window.vosScaleSteps = [1, 0.85, 0.7];
/* REDUCE MOTION (the system's accessibility setting): every animation Bento OS starts is made instant (it still ends,
   so what waits for it goes on) - only while the setting is on */
(() => {
  if (window.__vosReduceMotion) return; window.__vosReduceMotion = true;
  let rm = null; try { rm = matchMedia("(prefers-reduced-motion: reduce)"); } catch (e) {}
  const orig = Element.prototype.animate;
  if (!rm || !orig) return;
  Element.prototype.animate = function (kf, opts) {
    if (!rm.matches) return orig.call(this, kf, opts);
    const o = typeof opts === "number" ? { duration: opts } : { ...(opts || {}) };
    o.duration = Math.min(Number(o.duration) || 0, 1); o.delay = 0; if (!(o.iterations > 0 && o.iterations < Infinity)) o.iterations = 1; o.endDelay = 0;
    return orig.call(this, kf, o);
  };
})();
/* ONE HEARTBEAT for every mod: the checks that catch what no event tells (a rebuilt tab bar,
   a missed change) run together, every 2.5s, in the browser's idle time, never while hidden */
window.vosBeat = window.vosBeat || (() => {
  const jobs = new Set();
  const tick = () => {
    if (document.hidden || !jobs.size) return;
    const run = () => { for (const f of jobs) { try { f(); } catch (e) {} } };
    if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 1200 }); else run();
  };
  setInterval(tick, 2500);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });   // back: catch up at once
  return f => { jobs.add(f); return () => jobs.delete(f); };
})();
/* ==========================================================================
   Vivaldi as an OS — Vivaldi JS mod
   Pages behave like macOS windows INSIDE Vivaldi.

   SPACES (like macOS)
     • Desktop    the Start Page wallpaper + ALL floating windows, from any tab
     • New Tab    the Start Page alone; the windows fade away and fade back
                  when you return to the desktop (plain CSS transitions)
     • Own space  a maximized page or a split view, as before
     Every new site (new tab or link) opens directly as a floating window.

   TRAFFIC LIGHTS (hover a page's top-left corner; in a floating window's
   title bar; icons appear on hover)
     red     Close     close the tab (you stay on the desktop)
     yellow  Minimize  the window flies into its tab icon; click the tab to
                       bring it back
     green   maximized page / split tile → float it on the desktop
             floating window             → back to its place
     grey ⤢  (right of the title bar) resolution: each click gives the site
             more room (100 → 85 → 70 → 55%, then back to 100%); the
             window keeps its size, only the page's scale changes

   FLOATING WINDOWS
     move: title bar (or the top edge) · double-click: FOCUS MODE (below)
     resize: any edge or corner · click a window: bring it to the front
     drag its tab into a split: it becomes a split tile
     untile a split: its pages go back to being floating windows
     drop a site onto a floating window: the window becomes a floating split;
       green makes the split full size and back to floating.
       Two grab levels: the title bar (top) moves the window, the strip on
       top of each tile (below it) moves the tile; drop a tile outside the
       window and it becomes its own floating window
     Places are relative to the Vivaldi window and survive a restart.

   SNAP (like Windows Aero Snap / macOS tiling): drag a window and bring the
     POINTER to the top edge of the desktop (or onto the tab bar) -> full screen;
     to the left or right edge -> Bento with the window on that half. Windows can be dragged partly
     off the desktop (100px stays on it, the top never goes above it). A frosted preview shows where it goes; leave the
     edge before letting go and nothing snaps. A full-screen page has a handle
     in the middle of its top edge: drag it down and the page floats again.

   BENTO (button in the tab bar, after Home): organizes the floating windows
     into a split tree - see "BENTO" below.

   FOCUS MODE
     Double-click a floating window's title bar (or, with the title bar
     hidden, the strip just above it): the window stays as it is, and the
     tab bar, the side panel and every other window go away. Double-click it
     again, click outside it, or switch to another tab - and everything
     comes back. Behind it, everything is blurred and slightly dimmed.
     (Back to its place: the green button.)

   TOUCH (Windows touch screens)
     Move, resize and the split dividers work with a finger (pointer events).
     Hidden buttons (a page's corner, a hidden title bar): the first tap shows
     them, the second tap presses one. Double tap a title bar = double-click (focus mode).
     While you use touch, buttons, edges and the title bar get bigger.

   Styling: Mac/07-split-view.css (sections 4 and 5).
   Installed by ../install-js-mods.sh (re-run after each Vivaldi update).
   ========================================================================== */
(() => {
  "use strict";

  const LOG = (...a) => console.log("%c[vivaldi-os]", "color:#8e8e93", ...a);
  const MIN_W = 260, MIN_H = 180, MARGIN = 12;
  const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";
  const DUR = 320;
  const EXT_KEY = "vivaldiOsFloat";                 // our key inside the tab's vivExtData
  const LOOK_KEY = "vivaldiOsLook";                 // 1.0.347: its app's own look (light / dark) - any app, in a split too

  /* ---------------- state, keyed by tab id (= the page's data-id) ---------------- */
  const floating = new Set();       // windows on the desktop
  const paneMin = new Map();        // 1.0.426: a split's panes minimized into its title bar (pane id -> when)
  const minimized = new Set();      // hidden windows / split tiles (tab stays in the tab bar)
  const minKind = new Map();        // id -> "float" | "tile" | "max" (what was minimized)
  const origin = new Map();         // id -> { tiled, group } where it was when floated
  const frac = {};                  // id -> {x,y,w,h} as fractions of the desktop
  const appPlaces = new Map();      // 1.0.413: app (its site) -> its last window's place and size (fractions) - kept across restarts
  const tabUrl = new Map();         // 1.0.413: tab -> its page's address (still known once its page is gone)
  const noTitle = new Set();        // floating windows with the title bar hidden
  let cover = null;                 // the window held to full view (over the tab bar and Vivaldi's buttons)
  const pip = [];                   // windows held small in the bottom-left corner, oldest first
  const pinP = { on: true, drag: true, shake: true, how: "pin" };   // (1.0.562: how: a shake pins the others, or ("min") minimizes them)
  //   // 1.0.560: Settings > Pin Apps: pinning at all; by a drag to a corner; the others by a shake
  const bareWins = new Set();       // 1.0.405: windows shown with no title bar (a pinned app: no app icon beside it) - from its Mission Control menu
  const keepAwake = new Set();      // 1.0.405: windows that never sleep (App Sleep) - from its Mission Control menu
  const PIP_PAGE = 1;              // a pinned app's page scale unless you change it (Ctrl + / -: kept for that pin) - 1.0.405: its own 100%, not shrunk (was 75%: small, squeezed text, and every pin / unpin re-laid the page out twice)
  // 1.0.405: the stacking - pinned apps 100-127, the line between two of them 128, their circles 129, floating windows 130 and up
  // (the pinned app clicked last: over all of them, 1950 - its circle 1951)
  const PIN_Z = 100, PIN_LINE_Z = "128", PIN_BADGE_Z = "129", WIN_Z = 130, PIN_FRONT_Z = "1950";
  const PIP_K = 0.55, PIP_START_W = 300, PIP_GAP = 8;   // their size and the page's scale in them: 55% of the window (1:1), and the space between them
  const pipZoomWas = new Map();     // page id -> its scale before it was held small (given back after)
  const pipAspect = new Map();      // id -> its height / width (its own shape, kept at any width)
  let pipDrag = null;                               // { id, r, mid, side }: a pinned window held and moved
  let pipPrio = null;                               // the pinned window whose height you set last: it keeps it, the others give room
  /* a pinned window is a miniature of the window it was: its page at (pinned width / normal width) - the same layout,
     only smaller - so pinning and unpinning only zoom the same picture (nothing reflows half way); the scale you
     choose with its scale button while pinned wins */
  const pinZoomFor = id => {
    if (pipUserZoom.has(id)) return pipUserZoom.get(id);
    return PIP_PAGE;                                                  // 1.0.255: a set 75% (100% and five Ctrl - steps) - was its size's ratio (often ~50% or less: too small)
  };
  const pipOrder = new Map();                       // (a restart: each pinned window's place in its stack)
  const pinMem = new Map();                         // id -> where it was pinned last { c, w, h, o }: pinned again, it goes back there
  const cornerW = (c, except) => { const o = pip.find(p => p !== except && (pipCorner.get(p) || "bl")[1] === c[1] && pipW.has(p)); return o ? pipW.get(o) : null; };   // one width per side (both corners of it)
  function pipFit(id, c, w) {                       // this one at that corner's width, its own shape
    const W = Math.max(160, Math.round(w)), a = pipAspect.get(id) || (pipH.get(id) && pipW.get(id) ? pipH.get(id) / pipW.get(id) : 0.75);
    pipW.set(id, W); pipH.set(id, Math.max(100, Math.round(W * a)));
  }
  const pipUserZoom = new Map();    // id -> the scale you chose with its scale button while held small
  const pipCorner = new Map();      // id -> "bl" | "br" | "tl" | "tr"
  const pipW = new Map();           // id -> its width (55% of the window it was: its own shape)
  const pipH = new Map();           // id -> its own height
  let btnHeldAt = 0;                // a button was held: the click that follows is not a click
  let coverWas = null, coverTill = 0;
  const focusSet = new Set();       // windows in focus mode (sharp, above the blur); empty = no focus
  let focusLift = new Set();        // windows that were in focus: kept above the blur while it fades out
  let focusIgnore = null;
  const focusLeave = new Set();     // windows leaving the focus: they blur on top before going under
  const FOCUS_BLUR = "blur(22px) brightness(0.88)";           // { id, until }: a window just taken out of focus (its tab was clicked)
  const zoomOf = {};                // id -> page scale of a window scaled by hold-and-drag (1 = normal)
  const floatOnLoad = new Set();    // tabs opened from the desktop: float when a site shows
  const titles = new Map();         // id -> tab title
  let zOrder = [];                  // floating ids, back → front
  /* PAGES (1.0.545; they were Floors): each desktop keeps its windows in up to four SETS - the one on the desktop, and one per
     page of the Organizer (js: THE ORGANIZER). A window belongs to one set; only the desktop's shows */
  const floorOf = new Map();        // window id -> its set, 0 .. 3
  const floorNow = {};              // desktop -> the set on the desktop now
  const pageSlots = {}, pageN = {}; // desktop -> [the desktop's set, page 1's, page 2's, page 3's]; how many pages it has
  const pageLook = new Map();       // window -> its place on the desktop when it went into a page (parts of the desktop)
  const org = { mode: "float", pos: "l-c", w: 188, W: [] };   // the Organizer: Floating or Sticky, where, how wide, its widgets
  const floorFull = new Map();      // a full-screen page -> its floor
  const floorLast = new Map();      // desktop + floor -> what filled its screen when you left it: { full, under, cover }
  let onDesktop = false;            // was the desktop the last space shown?
  let myWindowId = null;            // only this window's tabs matter
  const siteReady = new Set();      // new tabs whose site URL is known (not the Start Page)
  const floatOnLoadAt = new Map();  // when a new tab was opened (entries expire)
  const sawStart = new Set();       // new tabs that showed the Start Page first
  const inSplit = new Set();        // pages seen as split tiles: they float again when untiled
  const groupFloat = new Set();     // floating windows that hold a whole split (id = one page of it)
  const groupMemory = new Map();    // a floating split made full size: anchor id -> its page ids
  const splitFocus = new Map();     // floating split -> its selected tile (for the title)
  let lastGroup = new Map();        // split page id -> its split, as of the last render
  const tabsQuery = q => new Promise(r => chrome.tabs.query(q, t => r(t || [])));
  /* 1.0.429: LIVE UPDATE (js/0-live.js) - the old version's windows handed to the new one exactly as they are: their place
     and order, full screen, pinned, minimized, splits, Bento. Only plain data (Sets, Maps, objects) */
  const KEEP = () => ({ floating, paneMin, minimized, minKind, origin, frac, appPlaces, tabUrl, noTitle, pip, bareWins, keepAwake, pipZoomWas, pipAspect, pipOrder, pinMem, pipUserZoom,
    pipCorner, pipW, pipH, focusSet, zoomOf, titles, siteReady, sawStart, inSplit, groupFloat, groupMemory, splitFocus, lastGroup, startBorn, handStart, deskShown, raisedAt, splitOfTab, tileMeta,
    wsOfTab, panelTabs, roomPrev, roomOn, lookWins, pageZoom, paneSolo, paneAts, bentoOn, bentoLayouts, bentoWs, focusWs, backToBento, floorOf, floorNow, floorFull, floorLast, pageSlots, pageN, pageLook, org });
  function takeOver() {
    const k = window.__vosLive?.kept?.windows; if (!k) return false;
    delete window.__vosLive.kept.windows;
    const mine = KEEP();
    for (const n in mine) { const a = mine[n], b = k.sets[n]; if (!b) continue;
      if (a instanceof Set) for (const x of b) a.add(x); else if (a instanceof Map) for (const [x, y] of b) a.set(x, y); else if (Array.isArray(a)) a.push(...b); else Object.assign(a, b); }
    ({ cover, zOrder, onDesktop, myWindowId, selected, tileTrees, tilingRead, pipPrio, underId, bUid, bLayoutSaved, bSaved, focusDesk, fullPast = [] } = k.one);
    Object.assign(bento, k.bento, { gesture: null, handles: [], handlesKey: "", pendingFlip: null });
    return true;
  }
  if (window.__vosLive) window.__vosLive.keep.windows = () => ({ sets: KEEP(), bento: { ...bento },
    one: { cover, zOrder, onDesktop, myWindowId, selected, tileTrees, tilingRead, pipPrio, underId, bUid, bLayoutSaved, bSaved, focusDesk, fullPast } });

  /* ---------------- DOM helpers ---------------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const stack = () => $("#webpage-stack");
  /* MISSION CONTROL: while the desktops panel is open, the windows shrink into the space
     below it (none under it), so one is easy to drag onto another desktop */
  /* FAILSAFE: nothing the mod lays over Vivaldi can ever be left behind. A drag puts a
     cover over everything until you let go; if that release never arrives (touch, pen,
     switching apps mid-drag, an error), the next press, losing focus or the heartbeat
     ends the drag and takes the cover away (not focus changes: a page taking focus is normal) - Vivaldi can never look frozen. The desktops
     panel's backdrop goes too if the panel itself is gone. */
  function unstick(why) {
    for (const sh of document.querySelectorAll(".ft-shield")) { try { sh.__end?.(); } catch (e) {} sh.remove(); }
    for (const bk of document.querySelectorAll(".vos-ws-back")) if (!wsStrip || wsStrip.__back !== bk) bk.remove();
  }
  addEventListener("pointerdown", ev => { if (document.querySelector(".ft-shield")) unstick("press"); }, true);
  document.addEventListener("visibilitychange", () => { if (document.hidden) unstick("hidden"); });
  setInterval(() => {                                   // a cover with no button held for 3s is stale
    if (document.hidden) return;
    for (const sh of document.querySelectorAll(".ft-shield")) {
      sh.__seen = (sh.__seen || 0) + 1;
      if (sh.__seen > 3 && !unstick.down) unstick("idle");
    }
    for (const bk of document.querySelectorAll(".vos-ws-back")) if (!wsStrip || wsStrip.__back !== bk) bk.remove();
  }, 1000);
  addEventListener("pointerdown", () => { unstick.down = true; }, true);
  addEventListener("pointerup", () => { unstick.down = false; }, true);
  addEventListener("pointercancel", () => { unstick.down = false; }, true);
  /* Vivaldi opens a blank Start Page on a desktop it thinks is empty (a window moved there a
     moment ago is not counted yet): with that page in front the window stays hidden. When a
     desktop with windows shows up with such a fresh blank page in front, its windows come
     forward and the blank page closes. */
  let lastWsShown;
  const startBorn = new Map();                         // tab -> when a Start Page tab was made
  function noBlankFront(again) {
    const a = activePage();
    if (!a) return;
    if (!isStart(a)) { if (!again) setTimeout(() => noBlankFront(true), 300); return; }
    const w = topWindow(null);
    if (!w) return;                                    // no window here: that page is the desktop
    const sid = a.dataset.id;
    if (Date.now() - (startBorn.get(sid) || 0) > 6000) return;      // only a page Vivaldi just made (your Home stays)
    if (handStart.has(sid)) return;                                  // made so the window could leave: it stays in front
    raise(w); activate(groupFloat.has(w) ? (splitFocus.get(w) || w) : w); render();
    setTimeout(() => chrome.tabs.remove(Number(sid), () => void chrome.runtime.lastError), 120);
  }
  const wsPending = new Map();                        // tab -> { ws, until }: sent to a desktop, not confirmed yet
  const handStart = new Set();                        // Start Pages opened on purpose: the desktop a window just left
  const pend = (ids, ws) => { const until = Date.now() + 2500; for (const i of ids) { if (wsOfTab.has(String(i))) pageCarry(i, wsOfTab.get(String(i)), ws); wsPending.set(String(i), { ws, until }); wsOfTab.set(String(i), ws); } wsNowAt = 0; };
  const deskShown = new Map();                       // desktop -> the tab it showed last
  let underId = null;                                 // the full-screen page under the floating windows
  /* 1.0.560: THE FULL-SCREEN APPS, the newest last (one was remembered: the others were lost behind it). Behind the windows is the
     newest one of this desktop's page; closed, minimized or a window again: the one before it. Home lets go of them */
  let fullPast = [];
  const fullMem = id => { const p = pageOf(id); return p && isTiled(p) ? membersOf(p).map(String) : [String(id)]; };
  function fullNote(id) { id = String(id); if (fullPast[fullPast.length - 1] === id) return; const m = fullMem(id); fullPast = fullPast.filter(x => x !== id && !m.includes(x)); fullPast.push(id); }
  const fullHere = (id, set) => isFullPage(id) && !awayWs(id) && (fullFloorOf(id) ?? set) === set;
  function fullBack(set = curFloor()) { for (let i = fullPast.length - 1; i >= 0; i--) if (fullHere(fullPast[i], set)) return fullPast[i]; return null; }
  let liveMove = null;                                // { id, base } a window being moved (by a translate)
  function endLiveMove() {                            // the move is over: its real place, the translate gone
    if (!liveMove) return;
    const id = liveMove.id, held = liveMove.el; liveMove = null; hitGen++;
    const el = targetOf(pageOf(id)), f = frames.get(id);
    el?.style.removeProperty("translate"); f?.style.removeProperty("translate");
    if (held && held !== el) held.style.removeProperty("translate");   // 1.0.405 fix: the element held, if Vivaldi re-drew the window mid-move (a split's new box): its offset never stays on it
    for (const e of [held, el]) e?.style.removeProperty("will-change");   // (1.0.403 perf: the move's layer goes with it)
    if (el && floating.has(id)) { const ss = stackRect(); place(el, pxRect(id, ss), ss); placeFrame(id, el, pxRect(id, ss), ss); }
  }
  let mission = null, missionDrag = null, missionSkip = null;   // { k, ox, oy } / { id, r } picked up there / held from the top edge (full size)
  const mr = r => mission ? { x: mission.ox + r.x * mission.k, y: mission.oy + r.y * mission.k, w: r.w * mission.k, h: r.h * mission.k } : r;
  /* Mission Control lays the windows out side by side (none over another), in the space
     below the panel, roughly where they are (top-left first); each keeps its own shape */
  function missionSlots(list, s) {
    const slots = new Map();
    if (!mission || !list.length) return slots;
    const SHRINK = 0.88;                                             // 1.0.405: every window a little smaller than its cell (more air round each, as macOS)
    const PAD = 24, GAP = 28, top = mission.oy, aw = s.width - 2 * PAD, ah = s.height - top - PAD;
    const all = list.map(({ id, r }) => ({ id, r: r || pxRect(id, s) }));
    // grouped by where they are: the pinned windows of the left side at the left, of the right side at the right
    // (each side one column, close together), every other window in the middle - none over another
    const sideOf = it => pip.includes(it.id) ? (pipCorner.get(it.id) || "bl")[1] : "m";
    const L = all.filter(it => sideOf(it) === "l").sort((a, b) => a.r.y - b.r.y), R = all.filter(it => sideOf(it) === "r").sort((a, b) => a.r.y - b.r.y);
    const M = all.filter(it => sideOf(it) === "m");
    const SW = Math.round(aw * 0.2);                                 // a side's column
    const column = (items, x) => {                                   // one above the other, as a block in the middle of the height
      if (!items.length) return;
      const ch = (ah - GAP * (items.length - 1)) / items.length;
      const ks = items.map(it => Math.min(0.85, SW / it.r.w, ch / it.r.h) * SHRINK);
      const total = items.reduce((t, it, i) => t + it.r.h * ks[i], 0) + GAP * (items.length - 1);
      let y = top + Math.max(0, (ah - total) / 2);
      items.forEach((it, i) => { const k = ks[i], w = it.r.w * k, h = it.r.h * k; slots.set(it.id, { k, r: it.r, x: x + (SW - w) / 2, y }); y += h + GAP; });
    };
    column(L, PAD);
    column(R, PAD + aw - SW);
    if (!M.length) return slots;
    const mx = PAD + (L.length ? SW + GAP : 0), mw = aw - (L.length ? SW + GAP : 0) - (R.length ? SW + GAP : 0);
    const items = M.sort((a, b) => (a.r.y + a.r.h / 2) - (b.r.y + b.r.h / 2) || a.r.x - b.r.x);
    const n = items.length;
    let best = null;
    for (let cols = 1; cols <= n; cols++) {                         // the grid that shows them largest
      const rows = Math.ceil(n / cols), cw = (mw - GAP * (cols - 1)) / cols, ch = (ah - GAP * (rows - 1)) / rows;
      if (cw <= 0 || ch <= 0) continue;
      const k = Math.min(...items.map(it => Math.min(cw / it.r.w, ch / it.r.h)));
      if (!best || k > best.k) best = { cols, rows, cw, ch, k };
    }
    if (!best) return slots;
    const { cols, rows, cw, ch } = best;
    // rows top to bottom, and in each row left to right
    for (let row = 0; row < rows; row++) {
      const part = items.slice(row * cols, row * cols + cols).sort((a, b) => a.r.x - b.r.x);
      const off = (cols - part.length) * (cw + GAP) / 2;            // a shorter last row is centred
      part.forEach((it, c) => {
        const k = Math.min(0.85, cw / it.r.w, ch / it.r.h) * SHRINK, w = it.r.w * k, h = it.r.h * k;
        slots.set(it.id, { k, r: it.r, x: mx + off + c * (cw + GAP) + (cw - w) / 2, y: top + row * (ch + GAP) + (ch - h) / 2 });
      });
    }
    return slots;
  }
  const browserEl = () => $("#browser");
  let pageCache = null;                             // 1.0.403 perf: during a redraw, each page looked up once (a query per call before - many per window)
  const pageOf = id => {
    if (id == null) return null;
    const k = String(id);
    if (pageCache) { const c = pageCache.get(k); if (c === null || (c && c.isConnected && c.dataset.id === k)) return c; }
    const p = $(`#webpage-stack .webpageview[data-id="${CSS.escape(k)}"]`);
    if (pageCache) pageCache.set(k, p);
    return p;
  };
  const isTiled = page => !!page?.classList.contains("tiled");
  const isStart = page => !!page?.querySelector(".startpage");
  const tileOf = page => page?.closest(".tile");
  function rootOf(page) {                           // the outermost split container of a page
    let root = null;
    for (let p = page?.parentElement; p && p.id !== "webpage-stack"; p = p.parentElement) {
      if (p.classList.contains("tiled") && !p.classList.contains("webpageview")) root = p;
    }
    return root;
  }
  const targetOf = page => {                        // the element that moves
    if (!page) return null;
    if (!isTiled(page)) return page;
    if (groupFloat.has(page.dataset.id)) return rootOf(page) || tileOf(page);   // a floating split
    return tileOf(page);
  };
  const membersOf = page => { const r = rootOf(page); return r ? $$(".webpageview[data-id]", r).map(e => e.dataset.id) : []; };
  /* 1.0.404 perf: HIT BOXES - a drag asks each frame which window is under the pointer (splitTargetAt, windowAt): each
     window's page and box are looked up once and kept while nothing is placed or redrawn (hitGen), at most 200 ms (a window
     gliding meanwhile is seen where it is) - one query and one box read per window per frame before */
  var hitGen = 0, hitBoxes = null;                                   // (var: place() may run before this line is reached)
  const hitBox = w => {
    const now = performance.now(), k = String(w);
    if (!hitBoxes || hitBoxes.gen !== hitGen || now - hitBoxes.at > 200) hitBoxes = { gen: hitGen, at: now, m: new Map() };
    let h = hitBoxes.m.get(k);
    if (h && (!h.pg || (h.pg.isConnected && h.pg.dataset.id === k))) return h;
    const pg = pageOf(k), t = targetOf(pg);
    h = { pg, t, r: t ? t.getBoundingClientRect() : null, panes: null };
    hitBoxes.m.set(k, h);
    return h;
  };
  const hitPanes = h => h.panes || (h.panes = membersOf(h.pg).map(m => pageOf(m)).filter(Boolean).map(p => ({ p, r: p.getBoundingClientRect() })));
  /* A SPLIT NOT DRAWN: Vivaldi draws a split only on the desktop shown - on the others (and for a moment when you
     come back, and while you swipe) its pages are separate pages. The window stays one: its panes are laid out
     here, in Vivaldi's own order and layout (its tab data), until Vivaldi draws the split again. */
  var splitIdsCache = null;                                          // 1.0.404 perf: split id -> its tab ids, kept for one redraw (see render)
  function vSplit(id) {
    if (!groupFloat.has(id)) return null;
    const page = pageOf(id), g = splitOfTab.get(String(id));
    if (!page || isTiled(page) || !g) return null;
    let ids = splitIdsCache?.get(g);                                // 1.0.404 perf: during a redraw each split's tabs listed once (Vivaldi's tab data cannot change mid-redraw) - a scan of every tab per call before, several calls per window
    if (!ids) { ids = [...splitOfTab].filter(([k, v]) => v === g).map(([k]) => k).sort((x, y) => (tileMeta.get(x)?.index || 0) - (tileMeta.get(y)?.index || 0)); splitIdsCache?.set(g, ids); }
    const pages = ids.map(k => pageOf(k)).filter(p => p && !isTiled(p) && (p.dataset.id === String(id) || !floating.has(p.dataset.id)));
    if (pages.length < 2) return null;
    return { pages, layout: tileMeta.get(String(id))?.layout || "row" };
  }
  const vsSince = new Map(), vsFixAt = new Map(), vsShells = new Map();
  let vsWakeAt = 0;                                                   // 1.0.404 perf: one redraw at that time for every split waiting to be drawn (not one timer per redraw)
  const vsWake = at => {
    if (vsWakeAt > Date.now() && vsWakeAt <= at + 20) return;          // (one already coming by then)
    vsWakeAt = at;
    setTimeout(() => { if (vsWakeAt === at) vsWakeAt = 0; queueRender(); }, Math.max(0, at - Date.now()));
  };
  async function vsRetile(id) {
    const v = vSplit(id), api = vivTile();
    if (!v || !api) return;
    await syncTiling();
    const g = splitOfTab.get(String(id)), all = [...splitOfTab].filter(([k, x]) => x === g).map(([k]) => k);
    if (!g || v.pages.length !== all.length) { vsFixAt.delete(id); return; }   // every pane there first (one left out would leave the split)
    // the same split, told to Vivaldi again (its own message, its own id): it draws it - nothing made anew, nothing moved
    if (api.dispatch && api.store.getTiles) {
      try {
        const wid = await winId(), pages = api.store.getTiles(wid, g), tree = await treeOf(g, all);
        if (pages && pages.size === all.length && tree && api.setLayout) {
          const uncover = coverPanes(wsOfTab.get(String(id)));       // (its panes held by their photos while Vivaldi draws it)
          setTimeout(() => uncover(), 0);
          api.dispatch({ actionType: "PAGE_TILE_PAGES", windowId: wid, pages, id: g });
          api.setLayout(wid, tree, g);                                // (that message clears the split's layout first: its own tree, put straight back)
          queueRender(); return;
        }
      } catch (e) { LOG("split shown again", e); }
    }
    try {
      const nums = v.pages.map(p => Number(p.dataset.id)), wid = await winId();
      const list = api.store.getPages(wid)?.filter?.(pg => nums.includes(pg.id))?.sortBy?.(pg => nums.indexOf(pg.id));
      if (!list || list.size !== nums.length) return;
      dropInfo = { target: String(id), dragged: null, src: String(id), kind: "window", t: Date.now() };   // the window keeps its place
      const tree = tileTrees[splitOfTab.get(String(id))];
      const sorted = list.sortBy(pg => tileMeta.get(String(pg.id))?.index ?? 0);   // (in its own order: the tree's numbers stay right)
      const nid = await api.tile(sorted, v.layout);
      if (tree && nid && api.setLayout) { api.setLayout(await winId(), tree, nid); setTimeout(readTiling, 300); }   // as it was: nested, its sizes
      queueRender();
    } catch (e) { LOG("split again", e); }
  }
  function splitParts(id, ss) {                    // the panes of the split a tab is in, where they are on the screen (a desktop's preview)
    const pg = pageOf(id);
    if (pg && isTiled(pg)) {
      const r0 = stackRect(), out = membersOf(pg).map(m => { const r = pageOf(m)?.getBoundingClientRect(); return r && r.width > 4 ? { id: m, r: { x: r.left - r0.left, y: r.top - r0.top, w: r.width, h: r.height } } : null; }).filter(Boolean);
      if (out.length > 1) return out;
    }
    const g = splitOfTab.get(String(id));                          // not drawn (another desktop): Vivaldi's own order and layout
    if (!g) return null;
    const ids = [...splitOfTab].filter(([k, v]) => v === g).map(([k]) => k).sort((x, y) => (tileMeta.get(x)?.index || 0) - (tileMeta.get(y)?.index || 0));
    if (ids.length < 2) return null;
    const tb = splitBoxes(g, { x: 6, y: 6, w: ss.width - 12, h: ss.height - 12 }, 6);
    if (tb) return tb;
    const row = (tileMeta.get(String(id))?.layout || "row") !== "column", n = ids.length, G = 6;
    const each = ((row ? ss.width : ss.height) - G * (n + 1)) / n;
    return ids.map((m, i) => ({ id: m, r: row ? { x: G + i * (each + G), y: G, w: each, h: ss.height - 2 * G } : { x: G, y: G + i * (each + G), w: ss.width - 2 * G, h: each } }));
  }
  const winEls = id => { const v = vSplit(id); return v ? [vsShells.get(id), ...v.pages].filter(Boolean) : [targetOf(pageOf(id))]; };   // what shows a window: its element - or a split's pages not drawn
  /* the window a tab belongs to: itself, or the floating split it is part of */
  function winOf(id) {
    if (id == null) return null;
    id = String(id);
    if (floating.has(id) || minimized.has(id)) return id;
    const page = pageOf(id);
    if (!isTiled(page)) {                            // a split not drawn (another desktop, a swipe, just back): still its window
      const g = page && splitOfTab.get(id);
      if (g) for (const a of groupFloat) if (floating.has(a) && splitOfTab.get(a) === g && !isTiled(pageOf(a))) return a;
      return null;
    }
    const r = rootOf(page);
    for (const a of groupFloat) if (floating.has(a) && r && rootOf(pageOf(a)) === r) return a;
    return null;
  }
  const siblingOf = tile => tile && [...tile.parentElement.children].find(c => c !== tile && c.classList.contains("tile"));
  const activePage = () => $("#webpage-stack .webpageview.active.visible") || $("#webpage-stack .webpageview.active");
  const tabIdOf = id => { const n = Number(id); return Number.isFinite(n) && n > 0 ? n : null; };
  const raisedAt = new Map();                      // window -> when it last came to the front
  let focusInAt = 0;                                // when the keyboard focus last went into a window (a click there)
  let clickInAt = 0;                                // 1.0.518: when a real click in a page was last told (page-look.js)
  const raise = id => { const was = zOrder[zOrder.length - 1] === id; zOrder = zOrder.filter(z => z !== id); zOrder.push(id); raisedAt.set(id, Date.now()); if (!was) dispatchEvent(new CustomEvent("vos-raise", { detail: id })); };   // 1.0.491: (Settings goes behind a window brought to the front)
  const vivaldiClose = page => { const b = $$(".mosaic-tile .controls > button", page); return b[b.length - 1]; };
  const topWindow = except => [...zOrder].reverse().find(z => z !== except && floating.has(z) && !minimized.has(z) && pageOf(z) && !awayWs(z) && !offFloor(z));

  function groupOf(page) {                          // ids of all pages in its top-level split
    const root = rootOf(page);
    return root ? $$(".webpageview[data-id]", root).map(e => e.dataset.id).sort().join(",") : "";
  }

  /* tabs of one split share a pill in the tab bar: data-ft-pill = first / mid /
     last on their .tab-position (CSS draws one long background behind them).
     A split's tabs that are not side by side are moved next to each other. */
  const movedFor = new Set();
  // the split each tab belongs to, from Vivaldi's own tab data (steady, unlike
  // the page layout, which changes for a moment while windows switch)
  const splitOfTab = new Map();                                          // tab id -> split id ("" = solo)
  let tilingRead = false, tilingTimer = 0, tilingAt = 0;   // tilingAt: when a split last changed (Vivaldi's tab data)
  const extCache = new Map();                       // tab id -> { raw, x }: vivExtData parsed once per change
  const extOf = tab => {
    const raw = tab.vivExtData;
    if (typeof raw !== "string") return raw;
    const k = String(tab.id), c = extCache.get(k);
    if (c && c.raw === raw) return c.x;
    let x = null;
    try { x = JSON.parse(raw || "{}"); } catch (e) {}
    extCache.set(k, { raw, x });
    return x;
  };
  const tilingOfTab = tab => {
    const x = extOf(tab);
    return x?.tiling?.id ? String(x.tiling.id) : "";
  };
  const perf = { render: [0, 0], markPills: [0, 0], flip: [0, 0], shakes: [], errs: [], sec: {} };   // (shakes: what each shake did - QA)              // (how often the drawing runs, and how long: Q.perf)
  const tileMeta = new Map();                       // tab id -> { index, layout } in its split (Vivaldi's tab data)
  let tileTrees = {};                               // split id -> its tree (the window's own data)
  const readTrees = () => new Promise(r => chrome.windows.getCurrent(w => { void chrome.runtime.lastError; try { tileTrees = JSON.parse(w?.vivExtData || "{}").tiles || {}; } catch (e) {} r(tileTrees); }));
  /* Vivaldi's split data, read now (not the last copy): each tab's split and place in it, and the window's trees */
  function syncTiling() {
    return new Promise(res => chrome.tabs.query({ currentWindow: true }, tabs => {
      void chrome.runtime.lastError;
      for (const t of tabs || []) {
        const k = String(t.id), g = tilingOfTab(t), ti = extOf(t)?.tiling;
        if (splitOfTab.get(k) !== g) { splitOfTab.set(k, g); tilingAt = Date.now(); }
        if (ti?.id) tileMeta.set(k, { index: Number(ti.index) || 0, layout: ti.layout === "column" ? "column" : "row" }); else tileMeta.delete(k);
      }
      readTrees().then(() => res());
    }));
  }
  const leavesOf = (n, out = []) => { if (typeof n === "number") out.push(n); else if (n) { leavesOf(n.first, out); leavesOf(n.second, out); } return out; };
  async function treeOf(g, ids) {                   // a split's tree: Vivaldi's own (read now) - only one that holds exactly its panes -, or the flat one it makes
    const idx = ids.map(k => tileMeta.get(String(k))?.index).filter(i => i != null).sort((x, y) => x - y);
    const fits = t => { const l = leavesOf(t).sort((x, y) => x - y); return !!t && l.length === idx.length && l.every((v, i) => v === idx[i]); };
    if (!fits(tileTrees[g])) await readTrees();
    if (fits(tileTrees[g])) return tileTrees[g];
    if (idx.length < 2) return null;
    const dir = (tileMeta.get(String(ids[0]))?.layout || "row") === "column" ? "column" : "row";
    const build = i => i === idx.length - 1 ? idx[i] : { direction: dir, first: idx[i], second: build(i + 1), splitPercentage: 100 / (idx.length - i) };
    return build(0);
  }
  /* a split's tree laid out in a box: pane index -> its rect (gap g between panes; sizes as Vivaldi keeps them) */
  function treeRects(node, box, g, out = new Map()) {
    if (node == null) return out;
    if (typeof node === "number") { out.set(node, box); return out; }
    const row = node.direction !== "column", pct = Math.max(5, Math.min(95, node.splitPercentage ?? 50)) / 100;
    const size = (row ? box.w : box.h) - g, a = size * pct;
    const A = row ? { x: box.x, y: box.y, w: a, h: box.h } : { x: box.x, y: box.y, w: box.w, h: a };
    const B = row ? { x: box.x + a + g, y: box.y, w: size - a, h: box.h } : { x: box.x, y: box.y + a + g, w: box.w, h: size - a };
    treeRects(node.first, A, g, out); treeRects(node.second, B, g, out);
    return out;
  }
  /* the panes of split g, by its tree (null: no tree known) - [{ id, r }] in a box */
  function splitBoxes(g, box, gap) {
    const tree = tileTrees[g];
    if (!tree) return null;
    const byIndex = new Map([...splitOfTab].filter(([k, v]) => v === g).map(([k]) => [tileMeta.get(k)?.index, k]));
    const out = [];
    for (const [i, r] of treeRects(tree, box, gap)) if (byIndex.has(i)) out.push({ id: byIndex.get(i), r });
    return out.length === byIndex.size && out.length > 1 ? out : null;
  }
  /* workspaces: the desktop shows only the windows of the current workspace */
  const wsOfTab = new Map();                        // tab id -> its workspace (null: none)
  const panelTabs = new Set();                        // tabs that are a side panel's page (never windows)
  const START_TAB = /^chrome:\/\/(vivaldi-webui\/startpage|newtab)/i;
  const ghostSeen = new Set();                        // 1.0.405: windows whose tab was missing at the last read (see readTiling)
  /* the workspace shown: the one of the tabs in the tab bar (Vivaldi only lists
     the current workspace's tabs there) - not the active tab's, which is wrong
     for a moment after a tab is moved to another workspace */
  let wsNow, wsNowAt = 0;
  function curWs() {
    const t = performance.now();
    if (t - wsNowAt < 40) return wsNow;
    wsNowAt = t;
    { const v = vivActiveWs(); if (v !== undefined) return (wsNow = v); }   // Vivaldi's own (also for a desktop with no tab)
    const counts = new Map();
    for (const w of document.querySelectorAll("#tabs-container .tab-strip .tab-wrapper[id^='tab-']")) {
      const k = w.id.slice(4);
      if (!wsOfTab.has(k)) continue;
      const pd = wsPending.get(k);
      if (pd && pd.until > Date.now()) continue;                     // on its way to another desktop, still in this tab bar
      const v = wsOfTab.get(k); counts.set(v, (counts.get(v) || 0) + 1);
    }
    if (counts.size) wsNow = [...counts].sort((x, y) => y[1] - x[1])[0][0];
    else { const a = activePage()?.dataset.id; wsNow = a != null && wsOfTab.has(String(a)) ? wsOfTab.get(String(a)) : undefined; }
    return wsNow;
  }
  function awayWs(id) {                             // a window of another workspace?
    const c = curWs();
    if (c === undefined || !wsOfTab.has(String(id))) return false;
    return wsOfTab.get(String(id)) !== c;
  }
  function readTiling() {
    clearTimeout(tilingTimer);
    tilingTimer = setTimeout(() => {
      chrome.tabs.query({ currentWindow: true }, tabs => {
        if (chrome.runtime.lastError || !tabs) return;
        let changed = !tilingRead;
        const live = new Set();
        let wsChanged = false;
        for (const t of tabs) {
          const k = String(t.id), g = tilingOfTab(t);
          live.add(k);
          if (splitOfTab.get(k) !== g) { splitOfTab.set(k, g); changed = true; tilingAt = Date.now(); }
          { const ti = extOf(t)?.tiling; if (ti?.id) tileMeta.set(k, { index: Number(ti.index) || 0, layout: ti.layout === "column" ? "column" : "row" }); else tileMeta.delete(k); }
          if (extOf(t)?.panelId != null) {                              // a side panel's page (web panel, extension panel): not a window
            panelTabs.add(k);
            if (floating.has(k)) { forget(k); wsChanged = true; }
            if (wsOfTab.delete(k)) wsChanged = true;
            continue;
          }
          let w = extOf(t)?.workspaceId ?? null;
          const pd = wsPending.get(k);                                 // just moved: Vivaldi may not say so yet
          if (pd) { if (sameWs(w, pd.ws) || Date.now() > pd.until) wsPending.delete(k); else w = pd.ws; }
          if (wsOfTab.get(k) !== w) { if (wsOfTab.has(k)) pageCarry(k, wsOfTab.get(k), w); wsOfTab.set(k, w); wsChanged = true; wsNowAt = 0; }
          // a Start Page is the desktop, never a window (one that became a window by mistake)
          // 1.0.568: chrome://newtab is a Start Page too (it stayed as a ghost window in its page), and it has no page of its own
          // any more (the next app opened in it went into that page, out of sight)
          if (!groupFloat.has(k) && !splitOfTab.get(k) && START_TAB.test(t.url || t.pendingUrl || "")) { if (floating.has(k)) { forget(k); wsChanged = true; } floorOf.delete(k); if (floorFull.delete(k)) persist(k); }
        }
        for (const k of [...wsOfTab.keys()]) if (!live.has(k)) wsOfTab.delete(k);
        for (const k of [...panelTabs]) if (!live.has(k)) panelTabs.delete(k);
        for (const k of [...extCache.keys()]) if (!live.has(k)) extCache.delete(k);
        if (wsChanged) queueRender();
        for (const k of [...splitOfTab.keys()]) if (!live.has(k)) { splitOfTab.delete(k); changed = true; }
        for (const m of [tileMeta, lookWins, raisedAt, startBorn, roomPrev, pinMem]) for (const k of [...m.keys()]) if (!live.has(String(k))) m.delete(k);   // 1.0.340: closed tabs
        for (const k of [...roomOn]) if (!live.has(String(k))) roomOn.delete(k);
        for (const k of Object.keys(pageZoom)) if (!live.has(k)) delete pageZoom[k];
        /* 1.0.405 fix: GHOST WINDOWS - a window whose tab no longer exists in this Vivaldi window (its close missed, a tab
           replaced by Vivaldi under a new id, a restart): it was kept as a window "on this desktop" (no desktop known) for
           good. A shake then saw it as a window still to pin - so shaking again pinned (nothing) instead of bringing the pins
           back; and every redraw, Mission Control and the desktop dots counted it. Missing in two reads in a row: forgotten */
        for (const k of new Set([...floating, ...minimized].map(String))) {
          if (live.has(k)) { ghostSeen.delete(k); continue; }
          if (!ghostSeen.has(k)) { ghostSeen.add(k); continue; }
          ghostSeen.delete(k); forget(k); parked.delete(k); wsChanged = true;
          const pi = pip.indexOf(k); if (pi >= 0) { pip.splice(pi, 1); pipCorner.delete(k); pipW.delete(k); pipH.delete(k); pipAspect.delete(k); }
          { const z = zOrder.indexOf(k); if (z >= 0) zOrder.splice(z, 1); }
          queueRender();
        }
        tilingRead = true;
        readTrees();
        if (changed) markPills();
      });
    }, 30);
  }
  // Vivaldi re-draws the tabs (or the whole tab bar, e.g. going full screen):
  // mark them again on the next frame
  let pillQueued = false;
  function queuePills() {
    if (pillQueued) return;
    pillQueued = true;
    requestAnimationFrame(() => { pillQueued = false; markPills(); });
  }
  let pillWatch = false;
  function watchPills() {
    if (pillWatch) return;
    const b = $("#browser");
    if (!b) return;
    pillWatch = true;
    new MutationObserver(muts => {
      for (const m of muts)                                          // Vivaldi's address-bar popups (a site's permission, passwords)
        for (const n of m.addedNodes) {
          if (n.nodeType !== 1) continue;
          const pop = n.matches?.(".addressfield-popup-container") ? n : n.querySelector?.(".addressfield-popup-container");
          if (pop) placePopup(pop);
        }
      for (const m of muts) {
        if (!m.addedNodes.length) continue;
        const t = m.target;
        if (t.nodeType === 1 && (t.closest(".tab-position, #webpage-stack, .UrlBar-AddressField"))) continue;
        for (const n of m.addedNodes) {
          if (n.nodeType === 1 && (n.matches?.(".tab-position, .tab-strip, #tabs-container, #tabs-tabbar-container, .tabbar-wrapper, #footer, #header") ||
                                   n.querySelector?.(".tab-position"))) return queuePills();
        }
      }
    }).observe(b, { childList: true, subtree: true });
    addEventListener("resize", queuePills);
    vosBeat(markPills);                                              // a backstop (the watcher catches changes)
  }
  /* an address-bar popup (a site asks for the clipboard, a password to save...) opens
     under the address field, where its button is - not in the top-left corner */
  /* Vivaldi's address-bar popups (save the password, a site's permissions...): under the address field, and always
     whole on the screen - fitted again while the popup grows to its real size and finishes its own opening animation
     (measured then: a popup measured mid-animation, or before its content, landed partly off the screen) */
  function placePopup(p) {
    if (p.__vosPop) return; p.__vosPop = true;
    p.setAttribute("data-vos-pop", "");
    let cx = 0, cy = 0;
    const set = (x, y) => { cx = Math.round(x); cy = Math.round(y); p.style.setProperty("--vos-pop-x", cx + "px"); p.style.setProperty("--vos-pop-y", cy + "px"); };
    const target = r => {                                            // where it should be, for its size now
      const af = document.querySelector("#browser .UrlBar-AddressField"), ar = af?.getBoundingClientRect();
      const w = r.width || p.offsetWidth || 320, h = r.height || p.offsetHeight || 160, M = 8;
      let tx, ty;
      if (ar && ar.width) {
        tx = ar.left;
        ty = ar.top > innerHeight / 2 ? ar.top - h - 6 : ar.bottom + 6;   // the tab bar at the bottom: above it
      } else { tx = (innerWidth - w) / 2; ty = 48; }
      tx = Math.max(M, Math.min(tx, innerWidth - w - M));             // whole on the screen
      ty = Math.max(M, Math.min(ty, innerHeight - h - M));
      return { tx, ty };
    };
    const box = () => {                                              // what is seen: the popup, or its card when the popup is only a holder
      let r = p.getBoundingClientRect();
      if (r.width < 20 || r.height < 20) for (const c of p.children) { const q = c.getBoundingClientRect(); if (q.width * q.height > r.width * r.height) r = q; }
      return r;
    };
    const fit = () => {
      if (!p.isConnected) return;
      const r = box(), { tx, ty } = target(r);
      if (Math.abs(tx - r.left) > 1 || Math.abs(ty - r.top) > 1) set(cx + (tx - r.left), cy + (ty - r.top));   // (inside a box that moves it: the difference made up)
    };
    { const { tx, ty } = target({ width: 0, height: 0 }); set(tx, ty); }
    const t0 = performance.now();
    const loop = () => { fit(); if (p.isConnected && performance.now() - t0 < 900) requestAnimationFrame(loop); };   // through its opening animation
    requestAnimationFrame(loop);
    try { const ro = new ResizeObserver(() => fit()); ro.observe(p); setTimeout(() => ro.disconnect(), 4000); } catch (e) {}
    setTimeout(fit, 1200);
  }
  const tiledSeen = new Map();                                       // tab id -> { on, at }
  let pillRecheck = 0;
  let wsSeen;
  function markPills() { const t = performance.now(), pc0 = pageCache; if (!pc0) pageCache = new Map(); try { return markPillsNow(); } finally { pageCache = pc0; perf.markPills[0]++; perf.markPills[1] += performance.now() - t; } }   // (1.0.403 perf: one page lookup per tab - a page query per tab and per check before)
  function markPillsNow() {
    watchPills();
    wsNowAt = 0;                                     // the tab bar changed: is it another workspace now?
    if (curWs() !== wsSeen) { wsSeen = wsNow; if (wsNow !== wsPrev) queueRender(); }   // 1.0.404 perf: not when a redraw already drew this desktop (each redraw ends here: it queued one more after every switch)
    const tps = $$("#tabs-container .tab-strip .tab-position");
    const ids = new Map(tps.map(tp => [tp, (tp.querySelector(".tab-wrapper[id^='tab-']")?.id || "").slice(4)]));
    const idOf = tp => ids.get(tp);
    // a tab is in a pill only while its page is really tiled. Vivaldi can keep
    // an old split id on tabs that are no longer tiled (e.g. after a restart),
    // and a tiled page looks un-tiled for a moment while windows switch, so a
    // page counts as tiled until it has looked un-tiled for 1.5s
    const now = Date.now();
    let recheck = false;
    const grp = tps.map(tp => {
      const id = idOf(tp);
      const pg = pageOf(id);
      const st = tiledSeen.get(id) || { on: false, at: 0 };
      if (pg && pg.classList.contains("tiled")) { st.on = true; st.at = now; }
      else if (pg && st.on && now - st.at >= 1500) st.on = false;
      else if (pg && st.on) recheck = true;
      tiledSeen.set(id, st);                                        // no page drawn: keep the last answer
      if (!st.on || (tabLeaving && id === tabLeaving)) return "";    // (held away from its split: out of the pill already)
      // what you see decides: tiles in one floating split window share a pill;
      // a tile floating as its own window is a solo app
      const w = winOf(id);
      if (w && groupFloat.has(w)) return "w:" + w;
      if (w) return "";
      if (tilingRead && splitOfTab.get(id)) return splitOfTab.get(id);
      return pg && pg.classList.contains("tiled") ? groupOf(pg) : "";
    });
    if (recheck) { clearTimeout(pillRecheck); pillRecheck = setTimeout(markPills, 1600); }
    { const live = new Set(ids.values()); for (const k of [...tiledSeen.keys()]) if (!live.has(k)) tiledSeen.delete(k); }
    const seen = new Map();                                          // group -> positions in the bar
    grp.forEach((g, i) => { if (g) (seen.get(g) || seen.set(g, []).get(g)).push(i); });
    if (!tabPress?.moved && !tabOutBusy) for (const [g, at] of seen) {   // not side by side: gather them (never while one is in your hand)
      if (at.length < 2 || at[at.length - 1] - at[0] === at.length - 1 || movedFor.has(g)) continue;
      movedFor.add(g);
      setTimeout(() => movedFor.delete(g), 3000);
      const ids = at.map(i => tabIdOf(idOf(tps[i]))).filter(Boolean);
      if (ids.length < 2) continue;
      floorGatherAt = Date.now();                                    // (beta: Bento's own move - not a tab you dragged)
      chrome.tabs.get(ids[0], first => {
        if (chrome.runtime.lastError || !first || first.pinned) return;
        chrome.tabs.move(ids.slice(1), { index: first.index + 1 }, () => void chrome.runtime.lastError);
      });
    }
    tps.forEach((tp, i) => {
      const g = grp[i];
      const prev = g && grp[i - 1] === g, next = g && grp[i + 1] === g;
      const role = prev && next ? "mid" : next ? "first" : prev ? "last" : null;
      if (role) { if (tp.getAttribute("data-ft-pill") !== role) tp.setAttribute("data-ft-pill", role); }
      else if (tp.hasAttribute("data-ft-pill")) tp.removeAttribute("data-ft-pill");
    });
    try { floorTabs(tps, idOf); } catch (e) {}
  }

  /* the tab we just asked Vivaldi to activate, until the switch lands */
  let pendingActive = null, pendingTimer = 0;
  let holdDesktop = null;           // a minimized window's tab made active only to keep the desktop up
  /* the tab the user chose (click, tab bar, keyboard). Hovering a window makes
     its tab active so it scrolls, but the tab bar and the address keep showing
     the chosen one. */
  let selected = null;
  /* window.__ftQuietTint (read by favicon-accent.js): a tab made active only by
     hovering its window, which must not recolor the tab bar until it is clicked */
  function confirmTint(id) {
    const was = window.__ftQuietTint;
    if (was == null) return;
    window.__ftQuietTint = null;
    if (was === String(id)) window.dispatchEvent(new Event("ft-tint"));   // recolor now
  }
  let wantActive = null, closingPip = null, restoreGuard = null;
  function activate(id, opts) {
    if (paneMin.has(String(id))) id = paneHeir(id) || id;             // 1.0.426: its window comes up - a pane minimized in it stays so
    const t = tabIdOf(id);
    if (opts?.quiet) window.__ftQuietTint = String(id);
    else { confirmTint(id); selected = String(id); queueRender(); }   // the name and tab marks follow the choice
    if (activePage()?.dataset.id === String(id) && lateDrop()) { setTimeout(() => { const p = activePage(); if (p?.dataset.id === String(id) && !lateAct && !offFloor(winOf(String(id))) && (document.activeElement === document.body || document.activeElement?.classList.contains("ft-focus-sink"))) $("webview", p)?.focus(); }, FLOOR_MS); return; }   // (it had only lost the keys)
    if (!t || activePage()?.dataset.id === String(id)) return;     // already active: no event comes back
    wantActive = { id: String(id), at: Date.now() };                 // the latest switch asked for (older reports are stale)
    pendingActive = String(id);
    clearTimeout(pendingTimer);
    pendingTimer = setTimeout(() => { pendingActive = null; queueRender(); }, 1500);
    clearTimeout(lateAct); lateAct = 0;
    const go = () => { lateAct = 0; if (pendingActive !== String(id)) return; if (opts?.late) lateSent = { id: String(id), at: Date.now() }; chrome.tabs.update(t, { active: true }, () => void chrome.runtime.lastError); };
    if (opts?.late) { unfocusPage(); lateAct = setTimeout(go, opts.late); } else go();   // (late: after a floor's move; the keys go to no window meanwhile)
  }
  /* 1.0.542: an animation that is over stays on its window until it is taken off - and while it is there Chrome runs every
     later fade or zoom of that window on the main thread ("incompatible animations"): each move left the next one heavier */
  function offWhenDone(a) { a.finished.then(() => a.cancel(), () => {}); return a; }
  var lateAct = 0, lateSent = null, lateGone = false, stillT = 0;
  function lateDrop() { const was = !!lateAct || lateGone; lateGone = false; if (lateAct) { clearTimeout(lateAct); lateAct = 0; pendingActive = null; clearTimeout(pendingTimer); } return was; }   // the window that was to get the keys does not
  const FLOOR_MS = 430;                              // (css: the floors' move)
  function stillFor(ms) { const b = browserEl(); if (!b) return; b.setAttribute("data-vos-still", ""); clearTimeout(stillT); stillT = setTimeout(() => b.removeAttribute("data-vos-still"), ms); }   // (css: STILL WHILE IT MOVES)

  /* focus mode: hold a window's red button (1.0.430). The windows in focus stay sharp and
     where they are; everything else (wallpaper, other windows, the panel) is
     blurred and slightly dimmed. The tab bar
     stays sharp: a click on a window's tab icon adds it to the focus, another
     click takes it out. Hold the red button again or click the blur: it ends. */
  function toggleFocus(pageId) {
    if (focusSet.size) return endFocus();
    const id = winOf(pageId);
    if (!id || !floating.has(id) || minimized.has(id)) return;
    focusSet.add(id); raise(id); activate(String(pageId));
    focusSeenWin = id;
    focusQuietUntil = Date.now() + 400;                              // its own activation is landing: not another choice
    render();
  }
  function endFocus() {
    if (!focusSet.size) return;
    focusSet.clear();
    render();
  }
  function focusTab(tabId) {                       // in focus mode, a click on a tab icon
    const w = winOf(tabId);
    if (!w || !floating.has(w)) return false;      // not a window (Start Page, a full-size page): focus ends
    if (minimized.has(w)) { restore(w); setTimeout(() => focusJoin(w), 80); return true; }
    if (!focusSet.has(w)) { focusJoin(w); return true; }
    if (focusSet.size === 1) { endFocus(); return true; }
    focusSet.delete(w);
    render();
    return true;
  }
  function focusJoin(w) { focusSet.add(w); raise(w); render(); }
  let focusSeenWin = null;                          // the active window when focus last looked
  let swallowTab = 0;                               // a tab click used by focus mode: Vivaldi never sees it
  for (const type of ["mousedown", "mouseup", "click", "dblclick", "dragstart"])
    document.addEventListener(type, ev => {
      if (Date.now() - swallowTab < 700 && tabIdAt(ev.target)) { ev.preventDefault(); ev.stopPropagation(); }
    }, true);

  /* the veil: over the desktop, just under the windows in focus. It blurs and
     dims what is behind it. A click on it ends focus. */
  let veil = null;
  function veilFor(on, s) {
    if (look) return;                                // (a slide between desktops: each one keeps its own look)
    if (!on) {
      if (veil && !veil.__leaving) {
        const v = veil; veil = null; v.__leaving = true;
        if (!lpOverlay()) thawUnder();                               // the pages draw again while the veil fades
        v.style.setProperty("pointer-events", "none", "important");
        v.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 165, easing: "ease-out", fill: "forwards" })   /* 1.0.401 perf: x0.75 (was 220) */
          .finished.catch(() => {}).then(() => { v.remove(); focusLift = new Set(); queueRender(); });
      }
      return;
    }
    const host = stack();
    if (!host) return;
    const fresh = !veil;
    if (fresh) { veil = document.createElement("div"); veil.className = "ft-veil"; }
    if (veil.parentElement !== host) host.appendChild(veil);
    place(veil, { x: 0, y: 0, w: s.width, h: s.height }, s, fixedOrigin(host));
    setStyle(veil, "z-index", "990");
    if (fresh) { veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 165, easing: "ease-out" }); if (!lpOverlay() && focusSet.size) freezeUnder(); }   /* 1.0.401 perf: x0.75 (was 220) */
  }

  /* leave the desktop instantly (no fade of the other windows) for a moment */
  let quietTimer = 0;
  function quiet() {
    browserEl()?.setAttribute("data-ft-quiet", "");
    clearTimeout(quietTimer);
    quietTimer = setTimeout(() => browserEl()?.removeAttribute("data-ft-quiet"), 500);
  }

  /* ---------------- persistence: stored on the tab (survives restarts) ---------------- */
  const persistTimers = new Map();
  function persist(id) {
    const t = tabIdOf(id);
    if (!t) return;
    clearTimeout(persistTimers.get(id));
    persistTimers.set(id, setTimeout(() => {
      persistTimers.delete(id);
      chrome.tabs.get(t, tab => {
        if (chrome.runtime.lastError || !tab) return;
        let ext;
        try { ext = JSON.parse(tab.vivExtData || "{}") || {}; } catch { return; } // never clobber unreadable data
        const pc = pip.includes(id) ? (pipCorner.get(id) || "bl") : null;
        const want = floating.has(id) ? { r: frac[id] || bento.pre[id], nt: noTitle.has(id), g: groupFloat.has(id) || undefined,
                                          z: zoomOf[id] ? +zoomOf[id].toFixed(3) : undefined,
                                          h: pc ? { c: pc, h: Math.round(pipH.get(id) || 240), w: Math.round(pipW.get(id) || 360), o: pip.indexOf(id),
                                                    z: pipUserZoom.has(id) ? +pipUserZoom.get(id).toFixed(3) : undefined, b: pipZoomWas.has(id) ? +Number(pipZoomWas.get(id)).toFixed(3) : undefined } : undefined,   // pinned: its corner, size, place in the stack, page scale
                                          m: minimized.has(id) && minKind.get(id) === "float" ? 1 : undefined,   // minimized: so again after a restart
                                          dk: lookWins.get(id) || undefined,   // 1.0.273: its own look ("light" / "dark")
                                          lp: !pc && pinMem.has(id) ? pinMem.get(id) : undefined,   // where it was pinned last (pinned again: there)
                                          bare: bareWins.has(id) ? 1 : undefined, wa: keepAwake.has(id) ? 1 : undefined,   // 1.0.405: no title bar / never sleeps
                                          fl: floorOf.get(id) || undefined,   // its floor (G: none)
 } : floorFull.has(String(id)) && !panelTabs.has(String(id)) ? { fs: 1, r: frac[id], fl: floorFull.get(String(id)) || undefined } : undefined;   // 1.0.568: a full-screen app: only which page it is in
        const lk = lookWins.get(id) || undefined;                       // 1.0.347: its app's own look, on its own tab (a split's apps: each its own)
        if (JSON.stringify(ext[EXT_KEY] ?? undefined) === JSON.stringify(want) && (ext[LOOK_KEY] ?? undefined) === lk) return;
        ext[EXT_KEY] = want ?? null; ext[LOOK_KEY] = lk ?? null;        // 1.0.568: null, not left out: Vivaldi adds what it is given to what is there, so an old mark stayed for good - and after a restart an app that was no window any more came back as one, in its old page
        chrome.tabs.update(t, { vivExtData: JSON.stringify(ext) }, () => void chrome.runtime.lastError);
      });
    }, 400));
  }
  function clearStored(id, done) {                  // remove our key from the tab right away
    const t = tabIdOf(id);
    if (!t) return done();
    clearTimeout(persistTimers.get(id));
    chrome.tabs.get(t, tab => {
      if (chrome.runtime.lastError || !tab) return done();
      let ext;
      try { ext = JSON.parse(tab.vivExtData || "{}") || {}; } catch { return done(); }
      if (!(EXT_KEY in ext)) return done();
      ext[EXT_KEY] = null;                                            // (1.0.568: see persist)
      chrome.tabs.update(t, { vivExtData: JSON.stringify(ext) }, () => done());
    });
  }
  function restoreSession() {
    chrome.tabs.query({ currentWindow: true }, tabs => {
      let any = false;
      // Vivaldi brings splits back by itself: a tile of a split whose window
      // is saved on another tile of it stays in that split (an old saved
      // window of its own is stale and is cleared)
      const ext = tab => { try { return JSON.parse(tab.vivExtData || "{}") || {}; } catch { return {}; } };
      const splitHome = new Map();                                  // split id -> its window tab
      for (const tab of tabs || []) { const u = tab.url || tab.pendingUrl; if (u && !tabUrl.has(String(tab.id))) tabUrl.set(String(tab.id), u); }
      for (const tab of tabs || []) if (!wsOfTab.has(String(tab.id)) && ext(tab).panelId == null) wsOfTab.set(String(tab.id), ext(tab).workspaceId ?? null);   // 1.0.558: each on its desktop from the first frame
      wsNowAt = 0;
      for (const tab of tabs || []) {
        const x = ext(tab);
        if (x.tiling?.id && x[EXT_KEY]?.g) splitHome.set(String(x.tiling.id), String(tab.id));
      }
      for (const tab of tabs || []) {
        { const lk = ext(tab)[LOOK_KEY]; if (lk === "light" || lk === "dark") lookWins.set(String(tab.id), lk); }   // 1.0.347: each app's own look
        let f;
        try { f = JSON.parse(tab.vivExtData || "{}")?.[EXT_KEY]; } catch { continue; }
        if (!f) continue;
        if (f.fs && ext(tab).panelId == null) { const id = String(tab.id); if (!START_TAB.test(tab.url || tab.pendingUrl || "")) { floorOf.set(id, f.fl >= 1 && f.fl <= 3 ? f.fl : 0); if (f.r) frac[id] = f.r; } continue; }   // 1.0.568: it was full screen: a window below, in its page
        if (ext(tab).panelId != null) { persist(String(tab.id)); continue; }   // a side panel's page: not a window (its old window mark goes)
        const id = String(tab.id);
        if (START_TAB.test(tab.url || tab.pendingUrl || "") && !f.g) { persist(id); continue; }   // 1.0.568: a Start Page now: its old window mark goes
        const home = splitHome.get(String(ext(tab).tiling?.id || ""));
        if (home && home !== id) { persist(id); continue; }       // floating.has(id) is false: clears it
        if (f.r) frac[id] = f.r;
        if (f.bare) bareWins.add(id);                                 // 1.0.405: no title bar / never sleeps - as it was
        if (f.wa) keepAwake.add(id);
        if (f.fl >= 1 && f.fl <= 3) floorOf.set(id, f.fl);
        if (f.h && !pip.includes(id)) {                               // held small before the restart: so again
          const c = /^[tb][lr]$/.test(f.h.c) ? f.h.c : "bl";
          pipCorner.set(id, c); if (f.h.h) pipH.set(id, f.h.h); if (f.h.w) pipW.set(id, f.h.w);
          if (f.h.h && f.h.w) pipAspect.set(id, f.h.h / f.h.w);         // 1.0.405: its shape, as it was saved
          if (f.h.b > 0) pipZoomWas.set(id, f.h.b);                  // its page's own scale, and the scale it had while pinned
          if (f.h.z > 0) pipUserZoom.set(id, f.h.z);
          pipOrder.set(id, Number.isFinite(f.h.o) ? f.h.o : 999);
          pip.push(id);
        }
        if (f.m && !f.h) { minimized.add(id); minKind.set(id, "float"); }
        if (f.dk === "light" || f.dk === "dark") lookWins.set(id, f.dk);
        if (f.lp && /^[tb][lr]$/.test(f.lp.c || "")) pinMem.set(id, f.lp);   // minimized before the restart: so again (its tab brings it back)
        noTitle.add(id);                                          // floating windows never show a title bar
        if (f.g) groupFloat.add(id);
        if (f.z && Math.abs(f.z - 1) > 0.01) zoomOf[id] = f.z;
        floating.add(id); raise(id);
        any = true;
      }
      pip.sort((a, b) => (pipOrder.get(a) ?? 999) - (pipOrder.get(b) ?? 999));   // each in its place in its stack, as before
      // every site tab is a window after a restart: a tab whose saved window was
      // lost (or that was never floated) becomes one too; a split, one window
      const isSite = t => /^https?:/i.test(t.url || t.pendingUrl || "");
      const splitsDone = new Set(splitHome.keys());
      for (const tab of tabs || []) {
        const id = String(tab.id);
        if (floating.has(id) || !isSite(tab) || ext(tab).panelId != null) continue;
        const sp = ext(tab).tiling?.id;
        if (sp != null) {
          if (splitsDone.has(String(sp))) continue;                 // its split is already a window
          splitsDone.add(String(sp));
          groupFloat.add(id);
        }
        { const n = floorOfDesk(ext(tab).workspaceId ?? null); if (n && !floorOf.has(id)) floorOf.set(id, n); }   // 1.0.558: on its desktop, not in a page
        floating.add(id); noTitle.add(id); raise(id);
        persist(id);
        any = true;
      }
      // Vivaldi leaves background tabs unloaded after a restart: a window needs
      // its page, so every window's tab is loaded (in the background)
      for (const tab of tabs || []) {
        const id = String(tab.id);
        if (!floating.has(id) && ![...groupFloat].some(g => g === id)) continue;
        if (tab.discarded || tab.status === "unloaded" || !pageOf(id)) {
          setTimeout(() => chrome.tabs.reload(tab.id, () => void chrome.runtime.lastError), 400);
        }
      }
      if (any) { LOG("restored floating windows"); bento.ws = null; bentoWs.clear(); bento.comingUntil = Date.now() + 2500; setTimeout(queueRender, 2600); queueRender(); }   // (this desktop's own Bento, with the windows there)
    });
  }

  /* ---------------- geometry (fractions of the desktop ⇄ pixels) ---------------- */
  var stackBox = null;                              // (performance) the desktop area's box, kept until it can have changed
  function stackRect() {
    if (stackBox && stackBox.el?.isConnected) return stackBox.r;
    const s = stack();
    const r = s ? s.getBoundingClientRect() : new DOMRect(0, 0, innerWidth, innerHeight);
    if (s) stackBox = { el: s, r };
    return r;
  }
  const stackMoved = () => { stackBox = null; };     // its size changed, the window resized, Vivaldi's layout changed, a gesture starts
  addEventListener("resize", stackMoved, true);
  addEventListener("pointerdown", stackMoved, true);
  (window.vosBeat || (f => setInterval(f, 2500)))(stackMoved);
  (function watchLayout() {
    const b = document.getElementById("browser"); if (!b) return setTimeout(watchLayout, 300);
    new MutationObserver(stackMoved).observe(b, { attributes: true, attributeFilter: ["class", "style"] });
    for (const id of ["header", "footer", "main"]) { const e = document.getElementById(id); if (e) new MutationObserver(stackMoved).observe(e, { childList: true }); }
  })();
  function clampRect(r, s = stackRect()) {
    const w = Math.min(Math.max(r.w, MIN_W), s.width - MARGIN * 2);
    const h = Math.min(Math.max(r.h, MIN_H), s.height - MARGIN * 2);
    // partly off the desktop is fine (like Windows / macOS): 100px stays on it sideways,
    // and the top never goes above it, so the window can always be grabbed back
    const KEEP = 100;
    const x = Math.min(Math.max(r.x, KEEP - w), s.width - KEEP);
    const y = Math.min(Math.max(r.y, 0), s.height - 48);
    return { x, y, w, h };
  }
  // 1.0.256: pinned apps on this desktop (other than the full-screen one): full screen then fills only the room beside them
  const pinsLive = except => pipReserve.size > 0 || pip.some(p => p !== except && floating.has(p) && !minimized.has(p) && !awayWs(p));   // 1.0.513: a pinned AI chat too
  const roomPrev = new Map();                        // 1.0.258: id -> where it was before it filled the room beside the pinned apps
  const roomOn = new Set();                          // 1.0.259: windows filling that room now - a one-app Bento: they follow the pins,
  const roomActive = () => !bento.on && [...roomOn].some(id => floating.has(id) && !minimized.has(id) && !awayWs(id) && pinsLive(id));   // share an edge with them
  const coverBeside = () => pipReserve.size > 0 || pip.some(p => p !== cover && floating.has(p) && !minimized.has(p) && !awayWs(p));   // 1.0.513: a pinned AI chat too
  function pxRect(id, s = stackRect()) {
    if (bentoDrag?.id === id) return bentoDrag.rect;              // Bento: being dragged
    if (cover === id) return coverBeside() ? bArea(s, true) : { x: -s.left, y: -s.top, w: innerWidth, h: innerHeight };   // the whole Vivaldi window (1.0.256: pinned apps here - the room beside them, as one app in Bento)
    if (pipDrag?.id === id) return pipDrag.r;                       // a pinned window being dragged: where (and how big) it shows
    if (pip.includes(id)) return pipRect(id, s);                    // the corner stack
    if (roomOn.has(id) && !bento.on && pinsLive(id)) return bArea(s, true);   // 1.0.259: filling the room beside the pinned apps
    if (bento.rects.has(id)) return bento.rects.get(id);           // Bento: its slot
    if (!frac[id]) {                                                    // cascade new windows
      const m = appPlaceFor(id);                                      // 1.0.413: an app opens where its last window was, at its size
      if (m) frac[id] = m;
      else { const n = floating.size % 6; frac[id] = { x: 0.2 + n * 0.025, y: 0.14 + n * 0.03, w: 0.5, h: 0.6 }; }
    }
    const f = frac[id];
    return clampRect({ x: f.x * s.width, y: f.y * s.height, w: f.w * s.width, h: f.h * s.height }, s);
  }
  /* the corner stacks: in each corner the newest sits at the corner, the earlier ones pushed
     away from it (no overlap); one width per corner, a height per window */
  /* the corner stacks of one side (left or right): the newest at its corner, the earlier ones pushed away from it.
     Never on top of each other: when they no longer fit the height - or the top stack and the bottom stack meet -
     the side is ONE column: one width, the heights shrunk alike to fit, one gap between each */
  const pipReserve = new Map();                     // 1.0.506: AI chat key -> { c: its corner, h: its height } (pinned in a corner)
  let pipSideCache = null;                          // (during a redraw: each side's column worked out once)
  function pipSide(side, s, ws) {                   // (ws: another desktop's - for its preview)
    if (pipSideCache) { const k = side + s.width + "x" + s.height + "@" + ws, c = pipSideCache.get(k); if (c) return c; const m = pipSideNow(side, s, ws); pipSideCache.set(k, m); return m; }
    return pipSideNow(side, s, ws);
  }
  function pipSideNow(side, s, ws) {
    const out = new Map();
    const live = ws !== undefined ? p => !minimized.has(p) && sameWs(wsOfTab.get(String(p)), ws)
      : p => !awayWs(p) && !minimized.has(p) && p !== pipDrag?.id;   // (one being dragged: the others close up)
    const on = c => [...pip].reverse().filter(p => live(p) && (pipCorner.get(p) || "bl") === c);   // newest first (at the corner)
    const tops = on("t" + side), bots = on("b" + side), all = [...tops, ...bots];
    if (!all.length) return out;
    // 1.0.506: an AI chat pinned in a corner of this side: the side's pinned apps make room for it (above / below it)
    let topOff = 0, botOff = 0;
    if (ws === undefined) for (const v of pipReserve.values()) if (v.c[1] === side) { if (v.c[0] === "t") topOff += v.h + PIP_GAP; else botOff += v.h + PIP_GAP; }
    const avail = s.height - 2 * MARGIN - topOff - botOff;
    const wOf0 = p => Math.max(160, Math.min(s.width - 2 * MARGIN, pipW.get(p) || 360));
    // 1.0.405: ONE width for a side's pinned apps, always (one pinned again from memory, or after a restart, kept its own: a
    // wider one stuck out and the divider between them was off) - the width most of them have (a tie: the wider)
    const Wside = (() => { const n = new Map(); for (const p of all) { const w = Math.round(wOf0(p)); n.set(w, (n.get(w) || 0) + 1); } return [...n].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0]; })(), wOf = () => Wside;
    if (ws === undefined) for (const p of all) {                     // (kept: a drag or a restart starts from the side's width)
      // each keeps ITS OWN SHAPE at the side's width: its height follows (1.0.405 fix: the width alone was set - a narrower
      // or wider one came out squashed or stretched)
      const a = pipAspect.get(p) || ((pipH.get(p) && pipW.get(p)) ? pipH.get(p) / pipW.get(p) : 0);
      const h = a ? Math.max(100, Math.round(Wside * a)) : null;
      if (Math.round(pipW.get(p) || 0) !== Wside) pipW.set(p, Wside);
      if (h != null && Math.abs((pipH.get(p) || 0) - h) > 1) pipH.set(p, h);
    }
    const hOf = p => Math.max(100, Math.min(avail, pipH.get(p) || s.height * PIP_K));
    const xOf = w => side === "r" ? s.width - MARGIN - w : MARGIN;
    const need = all.reduce((a, p) => a + hOf(p), 0) + PIP_GAP * (all.length - 1);
    if (need <= avail) {                                            // they fit: each at its corner, its own size
      let y = MARGIN + topOff;
      for (const p of tops) { const w = wOf(p), h = hOf(p); out.set(p, { x: xOf(w), y, w, h, k: 1 }); y += h + PIP_GAP; }
      let yb = s.height - MARGIN - botOff;
      for (const p of bots) { const w = wOf(p), h = hOf(p); yb -= h; out.set(p, { x: xOf(w), y: yb, w, h, k: 1 }); yb -= PIP_GAP; }
      return out;
    }
    const W = Math.max(...all.map(wOf)), order = [...tops, ...bots.slice().reverse()];   // one column, top to bottom
    const room = avail - PIP_GAP * (order.length - 1), prio = order.includes(pipPrio) ? pipPrio : null;
    // the one you resized last keeps its height (as far as the others' smallest allows); the others share what is left
    const hp = prio ? Math.min(hOf(prio), room - 60 * (order.length - 1)) : 0;
    const k = (room - hp) / Math.max(1, order.reduce((a, p) => a + (p === prio ? 0 : hOf(p)), 0));
    let y = MARGIN + topOff;
    order.forEach((p, i) => {
      const h = i === order.length - 1 ? s.height - MARGIN - botOff - y : p === prio ? Math.round(hp) : Math.max(40, Math.round(hOf(p) * k));
      out.set(p, { x: xOf(W), y, w: W, h: Math.max(40, h), k }); y += h + PIP_GAP;
    });
    return out;
  }
  /* the line between two held windows one above the other: ONE edge - dragged, one grows and the other gives the
     same room (as Bento's lines) */
  function pipDividers(s) {
    const host = stack(), want = new Set();
    if (host && !mission && !cover) {
      const o = fixedOrigin(host);
      for (const side of ["l", "r"]) {
        const col = [...pipSide(side, s)];
        for (const [key, v] of pipReserve) if (v.c[1] === side) {     // 1.0.513: a pinned AI chat - its line with the pinned app next to it
          const w = v.w || PIP_START_W; col.push(["ai:" + key, { x: side === "r" ? s.width - MARGIN - w : MARGIN, y: v.c[0] === "t" ? MARGIN : s.height - MARGIN - v.h, w, h: v.h, k: 1 }]); }
        col.sort((a, b) => a[1].y - b[1].y);
        for (let i = 0; i + 1 < col.length; i++) {
          const [a, ra] = col[i], [b, rb] = col[i + 1], gap = rb.y - (ra.y + ra.h);
          if (gap < 0 || gap > PIP_GAP + 2) continue;               // not neighbours (the top and the bottom stack apart)
          const key = a + ":" + b; want.add(key);
          let el = host.querySelector(`:scope > .vos-pip-hdiv[data-key="${key}"]`);
          if (!el) { el = document.createElement("div"); el.className = "vos-pip-hdiv"; el.dataset.key = key; host.appendChild(el); }
          el.dataset.a = a; el.dataset.b = b; el.dataset.k = String(ra.k || 1);
          const x = Math.min(ra.x, rb.x), w = Math.max(ra.x + ra.w, rb.x + rb.w) - x;
          place(el, { x, y: ra.y + ra.h - 7, w, h: gap + 14 }, s, o);   // (1.0.239: an easier strip to grab)
          setStyle(el, "z-index", cover && !coverBeside() ? "90199" : PIN_LINE_Z);   // (1.0.405: under the floating windows, as the pinned apps)
        }
      }
    }
    for (const el of document.querySelectorAll(".vos-pip-hdiv")) if (!want.has(el.dataset.key)) el.remove();
  }
  function pipRowResize(e, a, b, k) {
    if (String(a).startsWith("ai:") || String(b).startsWith("ai:")) return aiRowResize(e, String(a), String(b));
    const pid = e.pointerId, y0 = e.clientY, s0 = stackRect(), avail = s0.height - 2 * MARGIN;
    // 1.0.405 fix: a FULL column shows its pins shrunk to fit (and the one resized last at its own height) - the drag worked on
    // their unshrunk heights, so the line ran ahead of (or lagged behind) the finger. The column's pins take the heights they
    // show now first: the line then moves 1:1 with the finger
    {
      const col0 = pipSide((pipCorner.get(a) || "bl")[1], s0);
      if ([...col0.values()].some(r => (r.k ?? 1) !== 1)) {
        for (const [p, r] of col0) { pipH.set(p, Math.floor(r.h)); pipAspect.set(p, Math.floor(r.h) / Math.max(1, r.w)); }
        if (col0.has(pipPrio)) pipPrio = null;
        k = 1;
      }
    }
    const ha = Math.max(100, Math.min(avail, pipH.get(a) || s0.height * PIP_K)), hb = Math.max(100, Math.min(avail, pipH.get(b) || s0.height * PIP_K));
    const shield = document.createElement("div"); shield.className = "ft-shield"; shield.style.cursor = "ns-resize"; document.body.appendChild(shield);
    const line = () => document.querySelector(`#webpage-stack > .vos-pip-hdiv[data-key="${a}:${b}"]`);
    line()?.setAttribute("data-held", "");                          // 1.0.270: its pill stays while it is dragged
    // 1.0.270: held still first, then dragged - they come apart: only the one you drag toward changes, the other keeps its size
    const side = (pipCorner.get(a) || "bl")[1], col = pipSide(side, s0), da = col.get(a)?.h || ha * (k || 1), db = col.get(b)?.h || hb * (k || 1);
    let apart = false;
    const holdT = 0;                                                 // (1.0.272: held-then-dragged pull-apart - off for now)
    let frame = 0, last = null;
    const apply = () => {
      if (!last) return;
      const MIN = 100, dy = last.clientY - y0;
      if (apart) {                                                   // up: the upper one gives way; down: the lower one
        if (dy < 0) { pipH.set(a, Math.round(Math.max(MIN, da + dy))); pipH.set(b, Math.round(db)); }
        else { pipH.set(b, Math.round(Math.max(MIN, db - dy))); pipH.set(a, Math.round(da)); }
        pipAspect.set(a, pipH.get(a) / Math.max(1, pipW.get(a) || 1)); pipAspect.set(b, pipH.get(b) / Math.max(1, pipW.get(b) || 1));
        return render();
      }
      const d = Math.max(MIN - ha, Math.min(hb - MIN, dy / (k || 1)));   // in their own heights; neither below 100px
      pipH.set(a, Math.round(ha + d)); pipH.set(b, Math.round(hb - d));
      pipAspect.set(a, pipH.get(a) / Math.max(1, pipW.get(a) || 1)); pipAspect.set(b, pipH.get(b) / Math.max(1, pipW.get(b) || 1));   // 1.0.405: the shape you gave them is theirs (the side's width keeps it)
      render();
    };
    const move = ev => {
      if (ev.pointerId !== pid) return; last = ev;
      if (!apart && Math.abs(ev.clientY - y0) > 4) clearTimeout(holdT);   // (moved at once: joined, as before)
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; apply(); });
    };
    const up = ev => {
      if (ev.pointerId !== pid) return;
      removeEventListener("pointermove", move, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true);
      shield.remove(); cancelAnimationFrame(frame); frame = 0; clearTimeout(holdT);
      if (ev.type === "pointerup") { last = ev; apply(); }
      const l = line(); l?.removeAttribute("data-held"); l?.removeAttribute("data-apart");
      persist(a); persist(b);
    };
    shield.__end = () => { try { up({ pointerId: pid, type: "pointercancel", clientX: 0, clientY: 0 }); } catch (err) {} };   // 1.0.405 fix: a stale drag can always be ended (its listeners went on resizing after unstick)
    addEventListener("pointermove", move, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
  }
  /* 1.0.513: THE LINE BETWEEN A PINNED AI CHAT AND THE PINNED APP NEXT TO IT - one edge, as between two pinned apps: one
     grows, the other gives the same room */
  function aiRowResize(e, a, b) {
    const pid = e.pointerId, y0 = e.clientY, chatTop = a.startsWith("ai:"), ck = (chatTop ? a : b).slice(3), app = chatTop ? b : a;
    const v = pipReserve.get(ck); if (!v?.set) return;
    const side = v.c[1], col = pipSide(side, stackRect()), h0 = v.h, ha = col.get(app)?.h || pipH.get(app) || 200;
    const shield = document.createElement("div"); shield.className = "ft-shield"; shield.style.cursor = "ns-resize"; document.body.appendChild(shield);
    const line = () => document.querySelector(`#webpage-stack > .vos-pip-hdiv[data-key="${a}:${b}"]`);
    line()?.setAttribute("data-held", "");
    let frame = 0, last = null;
    const apply = () => { if (!last) return; const dy = last.clientY - y0, d = Math.max(100 - (chatTop ? h0 : ha), Math.min((chatTop ? ha : h0) - 100, dy));
      const hc = Math.round(chatTop ? h0 + d : h0 - d), hp = Math.round(chatTop ? ha - d : ha + d);
      pipH.set(app, hp); pipAspect.set(app, hp / Math.max(1, pipW.get(app) || 1)); v.set(hc); };
    const move = ev => { if (ev.pointerId !== pid) return; if (ev.pointerType === "mouse" && ev.buttons === 0) return up(ev); last = ev; if (!frame) frame = requestAnimationFrame(() => { frame = 0; apply(); }); };
    const up = ev => { if (ev.pointerId !== pid) return;
      removeEventListener("pointermove", move, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true);
      shield.remove(); cancelAnimationFrame(frame); frame = 0; if (ev.type === "pointerup") { last = ev; apply(); }
      line()?.removeAttribute("data-held"); v.set(pipReserve.get(ck)?.h || h0, true); persist(app); };
    shield.__end = () => { try { up({ pointerId: pid, type: "pointercancel", clientX: 0, clientY: 0 }); } catch (err) {} };
    addEventListener("pointermove", move, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
  }
  /* a window dragged to a corner of the desktop, or onto the pinned windows of a side: let go there - pinned */
  function pinSlot(side, y, except) {               // the place between that side's pinned windows nearest the pointer
    const ss = stackRect(), ly = y - ss.top;
    const col = [...pipSide(side, ss)].filter(([p]) => p !== except).sort((a, b) => a[1].y - b[1].y);
    if (!col.length) return null;
    let i = col.findIndex(([, r]) => ly < r.y + r.h / 2); if (i < 0) i = col.length;
    const V = col.map(([p]) => p), nTop = V.filter(p => (pipCorner.get(p) || "bl")[0] === "t").length;
    let v = i < nTop ? "t" : i > nTop ? "b" : null;                  // between the top ones: top; between the bottom ones: bottom
    if (!v) {                                                        // between the two groups: the nearer one (the middle of the free gap)
      const gTop = nTop ? col[nTop - 1][1].y + col[nTop - 1][1].h : 0, gBot = nTop < col.length ? col[nTop][1].y : ss.height;
      v = ly < (gTop + gBot) / 2 ? "t" : "b";
    }
    // the far ends always reach the other group - even when the pinned ones fill the column: its top quarter is the top,
    // its bottom quarter the bottom (two pinned at the bottom: a new one still goes to the top easily)
    if (nTop === 0 && ly < ss.height * 0.25) { i = 0; v = "t"; }
    if (nTop === col.length && ly > ss.height * 0.75) { i = col.length; v = "b"; }
    const corner = v + side;
    const last = col[col.length - 1][1];
    const yAt = i === 0 ? col[0][1].y - PIP_GAP / 2 : i === col.length ? last.y + last.h + PIP_GAP / 2 : (col[i - 1][1].y + col[i - 1][1].h + col[i][1].y) / 2;
    const x = Math.min(...col.map(([, r]) => r.x)), w = Math.max(...col.map(([, r]) => r.x + r.w)) - x;
    return { side, i, V, corner, y: yAt, x, w };
  }
  function emptySlot(c, w) {                         // an empty side: its corner (the line where the window will sit)
    const ss = stackRect(), side = c[1];
    return { side, i: 0, V: [], corner: c, x: side === "r" ? ss.width - MARGIN - w : MARGIN, w, y: c[0] === "t" ? MARGIN / 2 : ss.height - MARGIN / 2 };
  }
  function fillGap(id, slot) {                       // dropped into the gap between the top and the bottom ones: the box shown
    const f = slot?.fill; if (!f) return;
    const h = Math.max(100, Math.round(f.h));
    pipH.set(id, h); pipAspect.set(id, h / Math.max(1, pipW.get(id) || f.w));
  }
  function pinOrder(id, slot) {                     // that place: its corner, and its turn in the column
    const V = slot.V.filter(p => p !== id); V.splice(Math.min(slot.i, V.length), 0, id);
    pipCorner.set(id, slot.corner);
    const Tv = V.filter(p => (pipCorner.get(p) || "bl")[0] === "t"), Bv = V.filter(p => (pipCorner.get(p) || "bl")[0] === "b");
    for (const p of V) { const k = pip.indexOf(p); if (k >= 0) pip.splice(k, 1); }
    pip.push(...Tv.reverse(), ...Bv);                               // (the top stack: newest at the corner; the bottom one: the same)
  }
  let slotEl = null, plotEl = null;
  /* where it will really be: the column laid out with it in that place (worked out, then everything put back) */
  function slotRect(id, slot, W, H) {
    const save = { pip: pip.slice(), c: pipCorner.get(id), w: pipW.get(id), h: pipH.get(id), drag: pipDrag };
    try {
      pipDrag = null;
      if (!pip.includes(id)) pip.push(id);
      pipCorner.set(id, slot.corner); pipW.set(id, W); pipH.set(id, H);
      pinOrder(id, slot);
      const all = pipSideNow(slot.side, stackRect()), r = all.get(id);
      return r ? { ...r, all } : null;
    } catch (e) { return null; }
    finally {
      pip.length = 0; pip.push(...save.pip); pipDrag = save.drag;
      for (const [m, v] of [[pipCorner, save.c], [pipW, save.w], [pipH, save.h]]) { if (v === undefined) m.delete(id); else m.set(id, v); }
    }
  }
  function slotShow(slot, id, W, H) {                // the line where it goes - at the place it will really take; joining the
    if (!slot) { slotEl?.remove(); slotEl = null; plotEl?.remove(); plotEl = null; return; }   // top and the bottom ones: the box it will fill
    const host = stack(); if (!host) return;
    const ss = stackRect(), R = id != null ? slotRect(id, slot, W, H) : null;
    const nTop = slot.V.filter(p => (pipCorner.get(p) || "bl")[0] === "t").length;
    let between = false;                             // the box only when it will fill the gap between the top and the bottom ones
    if (R && nTop > 0 && nTop < slot.V.length && slot.i === nTop) {
      const o = [...R.all].filter(([p]) => p !== id).map(([, r]) => r);
      const up = o.filter(r => r.y < R.y), dn = o.filter(r => r.y > R.y);
      const upEdge = up.length ? Math.max(...up.map(r => r.y + r.h)) : null, dnEdge = dn.length ? Math.min(...dn.map(r => r.y)) : null;
      // (1.0.247: also when it NEARLY fills it - a few px left over gave uneven gaps and one line: it takes the box exactly)
      between = upEdge != null && dnEdge != null && R.y - upEdge >= PIP_GAP - 2 && dnEdge - (R.y + R.h) >= PIP_GAP - 2 && (R.y - upEdge) + (dnEdge - (R.y + R.h)) <= 2 * PIP_GAP + 48;
    }
    let gap = null;                                  // the box: the free gap itself, as it is now - never over a pinned window
    if (between) {
      const now = pipSide(slot.side, ss), a = now.get(slot.V[nTop - 1]), z = now.get(slot.V[nTop]);
      if (a && z) { const y = a.y + a.h + PIP_GAP, h = z.y - PIP_GAP - y; if (h >= 40) gap = { x: R.x, y, w: R.w, h }; }
    }
    slot.fill = gap;                                 // (dropped there: it takes exactly that box)
    if (gap) {
      slotEl?.remove(); slotEl = null;
      if (!plotEl) { plotEl = document.createElement("div"); plotEl.className = "ft-snap-preview vos-pin-plot"; host.appendChild(plotEl); }
      place(plotEl, gap, ss); setStyle(plotEl, "z-index", "1995");
      return;
    }
    plotEl?.remove(); plotEl = null;
    if (!slotEl) { slotEl = document.createElement("div"); slotEl.className = "vos-pin-slot"; host.appendChild(slotEl); }
    const top = slot.corner[0] === "t";
    // 1.0.405 fix: a FULL column (it shrinks them all to make room): the edge of where it will be matched none of the gaps
    // you see now - the line sat across a pinned app. Then it is the gap it goes into, between the pinned apps as they are now
    const full = R && [...R.all.values()].some(r => (r.k ?? 1) !== 1);
    const y = R && !full ? (top ? R.y - PIP_GAP / 2 : R.y + R.h + PIP_GAP / 2) : slot.y;   // its edge toward its neighbours (or the screen's edge)
    const x = R ? R.x : slot.x, ww = R ? R.w : slot.w;
    const w = Math.max(60, Math.round(ww * 0.6));                  // a grabber's pill, only longer
    place(slotEl, { x: x + (ww - w) / 2, y: Math.max(2, Math.min(ss.height - 6, y - 2)), w, h: 4 }, ss);
    setStyle(slotEl, "z-index", "1995");                         // over the pinned windows, under the window being dragged
  }
  /* A FLICK (let go while moving fast): where it is heading decides - its path is followed to the edge of the screen:
     a corner (or the bottom near one): pinned there ("pin:tl"); the side of the pinned apps, across them: with them
     ("col:l:<y>"); the left / right edge elsewhere: Bento's half ("left" / "right"); the top edge: full screen */
  function flickOf(at, ts, id, wr) {               // wr: where the window is now (its box on the screen)
    if (at.length < 3) return null;
    const [t0, x0, y0] = at[0], [t1, x1, y1] = at[at.length - 1], dt = t1 - t0;
    if (dt < 24 || ts - t1 > 70) return null;                        // (it had stopped before the release: no flick)
    const vx = (x1 - x0) / dt, vy = (y1 - y0) / dt;
    if (Math.hypot(vx, vy) < 1.1) return null;                       // px per ms: a plain move is far slower
    const ss = stackRect(), L = ss.left, R = ss.right, T = ss.top, B = ss.bottom, W = ss.width, H = ss.height;
    // the edge its path reaches first
    const tx = vx < 0 ? (L - x1) / vx : vx > 0 ? (R - x1) / vx : Infinity, ty = vy < 0 ? (T - y1) / vy : vy > 0 ? (B - y1) / vy : Infinity;
    const t = Math.max(0, Math.min(tx, ty)), hx = Math.max(L, Math.min(R, x1 + vx * t)), hy = Math.max(T, Math.min(B, y1 + vy * t));
    const cw = Math.max(140, W * 0.16), ch = Math.max(120, H * 0.2);  // a corner's reach along each edge
    const near = { l: hx - L < cw, r: R - hx < cw, t: hy - T < ch, b: B - hy < ch };
    // SMASHED into that edge, not thrown from afar: the window's own edge must reach it while still moving fast
    if (wr) {
      const REACH = 110, gap = tx <= ty ? (vx < 0 ? wr.left - L : R - wr.right) : (vy < 0 ? wr.top - T : B - wr.bottom);
      if (gap > REACH) return null;
    }
    const pinned = !pip.includes(id) && pinP.on && pinP.drag;        // (1.0.560: not when a drag does not pin)
    if (tx <= ty) {                                                  // the left or right edge
      const side = vx < 0 ? "l" : "r";
      if (pinned && (near.t || near.b)) return "pin:" + (near.t ? "t" : "b") + side;
      const col = [...pipSide(side, ss)].filter(([p]) => p !== id).map(([, r]) => r);
      if (pinned && col.length) {                                    // across the pinned apps (with a little reach): with them
        const top = Math.min(...col.map(r => r.y)) + T - 40, bot = Math.max(...col.map(r => r.y + r.h)) + T + 40;
        if (hy >= top && hy <= bot) return "col:" + side + ":" + Math.round(hy);
      }
      return side === "l" ? "left" : "right";
    }
    if (vy < 0) {                                                    // the top edge
      if (pinned && (near.l || near.r)) return "pin:t" + (near.l ? "l" : "r");
      return "full";
    }
    if (pinned && (hx - L < W * 0.3 || R - hx < W * 0.3)) return "pin:b" + (hx - L < W / 2 ? "l" : "r");   // the bottom, toward a corner
    return null;                                                     // (the bottom's middle: nothing)
  }
  function flickSlot(kind, id, y, el) {             // where a flick pins it
    const ss = stackRect();
    if (kind.startsWith("col:")) { const side = kind[4], hy = Number(kind.split(":")[2]) || y; return pinSlot(side, hy, id) || emptySlot((hy - ss.top < ss.height / 2 ? "t" : "b") + side, Math.min(PIP_START_W, el.offsetWidth)); }   // (where its path crosses them)
    const c = kind.slice(4), w = cornerW(c, id) ?? Math.min(PIP_START_W, el.offsetWidth);
    return pinSlot(c[1], c[0] === "t" ? ss.top + 2 : ss.bottom - 2, id) || emptySlot(c, w);
  }
  const isPinFlick = k => typeof k === "string" && (k.startsWith("pin:") || k.startsWith("col:"));
  function cornerAt(x, y) {                         // a corner of the desktop (72px of both its edges - also pushed past them)
    const ss = stackRect(), C = 72;
    if (y < ss.top - 60 || y > ss.bottom + 60) return null;          // (not the tab bar)
    const lx = Math.max(0, Math.min(ss.width, x - ss.left)), ly = Math.max(0, Math.min(ss.height, y - ss.top));
    const h = lx <= C ? "l" : lx >= ss.width - C ? "r" : null, v = ly <= C ? "t" : ly >= ss.height - C ? "b" : null;
    return h && v ? v + h : null;
  }
  function pinZoneAt(x, y, id) {
    if (pip.includes(id) || mission || !pinP.on || !pinP.drag) return null;
    const ss = stackRect(), ly = y - ss.top, raw = x - ss.left;
    if (x < 0 || x > innerWidth) return null;
    { const k = cornerAt(x, y); if (k) return k + "!"; }             // a corner of the desktop (even pushed into the screen's corner): pinned there
    if (ly < 0 || ly > ss.height) return null;                      // (the top edge: full screen)
    const lx = Math.max(0, Math.min(ss.width, raw));
    if (raw <= 1 || raw >= ss.width - 2) return null;               // the very left / right edge, all along it: the half-screen snap, as always
    for (const side of ["l", "r"]) {                                // onto that side's pinned windows
      const col = [...pipSide(side, ss)].filter(([p]) => p !== id).map(([, r]) => r);
      if (!col.length) continue;
      if (side === "l" ? lx <= Math.max(...col.map(r => r.x + r.w)) + 24 : lx >= Math.min(...col.map(r => r.x)) - 24) return (ly < ss.height / 2 ? "t" : "b") + side;
    }
    return null;
  }
  /* 1.0.543: A PINNED APP IS ON NO FLOOR: its scale let go (it has its real size from here) is never the floors' slow zoom
     (07-split-view.css: scale 430ms - it landed far too big and shrank, as if it came from another floor) */
  function scaleNow(...els) {
    const l = els.filter(Boolean); for (const e of l) { e.style.setProperty("transition", "none", "important"); e.__vosNow = (e.__vosNow || 0) + 1; }
    requestAnimationFrame(() => requestAnimationFrame(() => { for (const e of l) if (!--e.__vosNow) e.style.removeProperty("transition"); }));
  }
  function roundAs(e, k, rad) {                     // scaled by k, its corners still as round as a window's (rad)
    if (!e) return;
    if (k == null) { e.style.removeProperty("border-radius"); e.style.removeProperty("clip-path"); return; }
    const r = (rad / k).toFixed(1) + "px";
    e.style.setProperty("border-radius", r, "important");
    e.style.setProperty("clip-path", `inset(0 round ${r})`, "important");
  }
  function pinLook(el, id, c, ox, oy, glide) {      // (glide: leaving the pin place while held - it grows back, animated)             // the window itself shrinks toward its pinned size (back when it leaves) - around
                                                     // the point where it is held (ox, oy: in its own box), so it stays under the pointer
    for (const e of [el, frames.get(id)]) {
      if (!e) continue;
      if (!c && glide && e.hasAttribute("data-vos-pinlook")) {      // back to its full size - the same smooth scale as on the way in
        e.style.setProperty("scale", "1", "important");
        if (e === el) roundAs(e, 1, el.__vosRad ?? 12);
        const tok = e.__vosGlide = {};
        setTimeout(() => { if (e.__vosGlide !== tok) return; e.__vosGlide = null; scaleNow(e); e.style.removeProperty("scale"); e.style.removeProperty("transform-origin"); e.removeAttribute("data-vos-pinlook"); if (e === el) roundAs(e, null); }, 200);   // 1.0.401 perf: x0.75 rounded up (was 260) - waits for [data-vos-pinlook]'s scale transition
        continue;
      }
      e.__vosGlide = null;                                           // (a glide back still running: it is this look now)
      if (!c) { if (e.style.scale) scaleNow(e); e.style.removeProperty("scale"); e.style.removeProperty("transform-origin"); e.removeAttribute("data-vos-pinlook"); if (e === el) roundAs(e, null); continue; }   // (all of it: its own glide setting too - else Mission Control could not move it smoothly)
      const m = pinMem.get(id), n = typeof c === "number", W = n ? 0 : cornerW(c, id) ?? (m?.c?.[1] === c[1] && m.w ? m.w : Math.min(PIP_START_W, el.offsetWidth));   // (a number: that scale, 1.0.562)
      const k = n ? c : Math.max(0.15, Math.min(1, W / Math.max(1, el.offsetWidth))), o = e === el ? 0 : RING;
      e.setAttribute("data-vos-pinlook", "");
      if (ox != null) e.style.setProperty("transform-origin", `${Math.round(ox + o)}px ${Math.round(oy + o)}px`, "important");
      e.style.setProperty("scale", String(+k.toFixed(3)), "important");
      if (e === el) { if (el.__vosRad == null) el.__vosRad = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 12; roundAs(el, k, n ? 5 : el.__vosRad); }
    }
  }
  /* 1.0.562: THE WINDOW IN YOUR HAND, over the Organizer or the desktops panel: on top of it, and as small as it will be
     there (a little bigger), around the point you hold. Off it again: its own size. Nothing moves before you let go */
  const LIFT_Z = "2147483300";
  var lift = null;                                   // the window drawn over the panels (the page area lets its windows out meanwhile)
  function liftOn(id) { if (lift === id) return; lift = id; browserEl()?.setAttribute("data-vos-lift", ""); targetOf(pageOf(id))?.setAttribute("data-vos-lifted", ""); render(); if (liveMove?.o && liveMove.el?.parentElement) liveMove.o = fixedOrigin(liveMove.el.parentElement); }
  function liftOff() { clearTimeout(liftT); landEnd(); if (lift == null) return; lift = null; browserEl()?.removeAttribute("data-vos-lift"); for (const e of $$("[data-vos-lifted]", browserEl())) e.removeAttribute("data-vos-lifted"); render(); if (liveMove?.o && liveMove.el?.parentElement) liveMove.o = fixedOrigin(liveMove.el.parentElement); }
  /* 1.0.566: the Organizer stays above the windows, the one you drag too: only with the pointer on it does the window come over it, once
     it is small (never big over the Organizer); the pointer off it, the window is under it again. k: its size there (0: its own) */
  var liftT = 0, landing = null;                     // landing: let go on a page and still on its way into it (orgLand)
  function liftFor(id, k, box) {
    if (k || heldNear(box)) { if (lift === id) return; if (!k || !orgUi || wsStrip) return liftOn(id); if (liftT && liftFor.id === id) return; liftFor.id = id; liftT = setTimeout(() => { liftT = 0; liftOn(id); }, calm.matches ? 0 : 60); }
    else { clearTimeout(liftT); liftT = 0; if (lift === id && !wsStrip) liftOff(); }
  }
  function landEnd() { const l = landing; if (!l) return; landing = null; clearTimeout(l.t); for (const e of l.els) { for (const a of e.getAnimations()) if (a.id === "land") a.cancel(); if (e.__orgA) { e.__orgA.cancel(); e.__orgA = null; e.__fly = false; e.removeAttribute("data-vos-fly"); e.style.removeProperty("transform-origin"); } roundAs(e, null); } if (lift === l.id) liftOff(); }
  const inBox = (r, x, y, m) => r.width > 0 && x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m;
  function heldScale(x, y) {                          // how small it is held at this point: 0 = its own size
    const W = stackRect().width, p = wsStrip?.querySelector(".vos-ws-panel"), m = p?.querySelector(".vos-ws-mini");
    if (p && m && inBox(p.getBoundingClientRect(), x, y, 6)) return m.offsetWidth / W * 1.15;
    if (!floorOverUi(x, y)) return 0;
    const t = orgUi.querySelector(".vos-org-pg, .vos-org-new"); return t?.offsetWidth ? (orgGeo?.K || t.offsetWidth / W) * 1.15 : 0;
  }
  function heldNear(r) {                              // the window (its box on the screen) comes over the desktops panel
    const hit = q => q.width > 0 && r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top, p = wsStrip?.querySelector(".vos-ws-panel");
    return !!(p && hit(p.getBoundingClientRect()));
  }
  function heldDrop(id, keep) {                             // let go: its real size at once (the landing is drawn from how it looked)
    for (const e of [targetOf(pageOf(id)), frames.get(id)]) if (e?.hasAttribute("data-vos-pinlook")) { e.__vosGlide = null; scaleNow(e); for (const k of ["scale", "transform-origin", "border-radius", "clip-path"]) e.style.removeProperty(k); e.removeAttribute("data-vos-pinlook"); }
    clearTimeout(liftT); liftT = 0; if (keep) liftOn(id); else liftOff();   // (keep: it lands from over the Organizer)
  }
  function easeHeld(o, to, paint) {                   // (Mission Control's window is sized by the pointer's own frames: the size eases here)
    if (o.to === to) return; o.to = to; const from = o.k, t0 = performance.now(); cancelAnimationFrame(o.raf);
    const step = () => { const p = calm.matches ? 1 : Math.min(1, (performance.now() - t0) / 160); o.k = from + (to - from) * (1 - (1 - p) ** 3); paint(); if (p < 1 && !o.end) o.raf = requestAnimationFrame(step); }; step();
  }
  function pinInto(id, c, slot) {
    const el = targetOf(pageOf(id));
    if (!el || pip.includes(id)) return;
    const r = { width: el.offsetWidth, height: el.offsetHeight }, others = pip.map(p => targetOf(pageOf(p))).filter(Boolean);
    flip([el, ...others], () => { pinNow(id, el, c, slot, r); render(); });   // from how it looks now (shrunk) into its place
  }
  function pinNow(id, el, c, slot, r) {             // (pinned - without drawing or animating: the caller does that once)
    pinLook(el, id, null); el.__vosRad = null;
    for (const e of [el, frames.get(id)]) e?.removeAttribute("data-vos-pinlook");
    if (cover === id) cover = null;
    if (backToBento.delete(id)) bento.skip.delete(id);
    pinBack(id, slot?.corner || c, r);
    if (slot) { pinOrder(id, slot); fillGap(id, slot); }             // between the ones it was dropped between
    persist(id);
  }
  function pinBack(id, c, r) {                     // pinned: back where it was the last time (else as given)
    const m = pinMem.get(id), corner = c || m?.c || "bl", same = m && m.c?.[1] === corner[1];
    pipAspect.set(id, same && m.w && m.h ? m.h / m.w : r.height / Math.max(1, r.width));
    pipFit(id, corner, cornerW(corner, id) ?? (same && m.w ? m.w : Math.min(PIP_START_W, r.width)));
    if (same && m.h && !cornerW(corner, id)) pipH.set(id, m.h);
    pipCorner.set(id, corner);
    const at = m && m.c === corner && Number.isFinite(m.o) ? m.o : null, mates = pip.filter(p => (pipCorner.get(p) || "bl") === corner);
    if (at != null && at < mates.length) pip.splice(pip.indexOf(mates[at]), 0, id); else pip.push(id);   // its place in that stack
    pipZoom(id, true);
  }
  function pipRect(id, s) {
    const c = pipCorner.get(id) || "bl", r = pipSide(c[1], s).get(id);
    if (r) return r;
    const W = Math.max(160, Math.min(s.width - 2 * MARGIN, pipW.get(id) || 360)), h = Math.max(100, Math.min(s.height - 2 * MARGIN, pipH.get(id) || 240));   // (one away: at its corner)
    return { x: c[1] === "r" ? s.width - MARGIN - W : MARGIN, y: c[0] === "b" ? s.height - MARGIN - h : MARGIN, w: W, h };
  }
  /* Bento on, a corner stack beside it: dragging the edge between them makes that side's held windows wider or
     narrower (only their width - each keeps its height) and Bento takes the rest - only that side changes */
  function pipColumnResize(e, side) {
    const pid = e.pointerId;
    const shield = document.createElement("div"); shield.className = "ft-shield"; shield.style.cursor = "ew-resize"; document.body.appendChild(shield);
    let frame = 0, last = null;
    const apply = () => {
      if (!last) return;
      const ss = stackRect(), x = last.clientX - ss.left;
      const W = Math.round(Math.max(160, Math.min(ss.width * 0.45, side === "l" ? x - MARGIN - BGAP / 2 : ss.width - x - MARGIN - BGAP / 2)));
      for (const p of pip) { const c = pipCorner.get(p) || "bl"; if (c[1] === side && !awayWs(p)) { pipW.set(p, W); if (pipH.has(p)) pipAspect.set(p, pipH.get(p) / W); } }   // only the width: each keeps its height
      render();
    };
    const move = ev => {
      if (ev.pointerId !== pid) return;
      last = ev;
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; apply(); });
    };
    const up = ev => {
      if (ev.pointerId !== pid) return;
      removeEventListener("pointermove", move, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true);
      shield.remove(); cancelAnimationFrame(frame); frame = 0;
      if (ev.type === "pointerup") { last = ev; apply(); }             // where it was let go (even if no frame was drawn meanwhile)
      for (const p of pip) if ((pipCorner.get(p) || "bl")[1] === side) persist(p);
      render();
    };
    shield.__end = () => { try { up({ pointerId: pid, type: "pointercancel", clientX: 0, clientY: 0 }); } catch (err) {} };   // 1.0.405 fix: a stale drag can always be ended
    addEventListener("pointermove", move, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
  }
  function setPx(id, r, s = stackRect()) {
    frac[id] = { x: r.x / s.width, y: r.y / s.height, w: r.w / s.width, h: r.h / s.height };
  }
  /* exact position:fixed origin for children of `parent` (a probe that never animates) */
  let originCache = null;                           // (during a redraw: each origin measured once)
  function fixedOrigin(parent) {
    if (originCache?.has(parent)) return originCache.get(parent);
    const o = fixedOriginNow(parent);
    originCache?.set(parent, o);
    return o;
  }
  function fixedOriginNow(parent) {
    let probe = $(":scope > .ft-probe", parent);
    if (!probe) {
      probe = document.createElement("div");
      probe.className = "ft-probe";
      probe.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;";
      parent.appendChild(probe);
    }
    const r = probe.getBoundingClientRect();
    return { x: r.left, y: r.top };
  }
  const setSoft = (el, k, v) => { if (el.style.getPropertyValue(k) !== v || el.style.getPropertyPriority(k)) el.style.setProperty(k, v); };   // (not !important: an animation may move it)
  const setStyle = (el, k, v) => { if (el.style.getPropertyValue(k) !== v) el.style.setProperty(k, v, "important"); };
  /* 1.0.380: THE TITLE BAR MOVES WITH ITS WINDOW IN THE SAME STEP - whenever its window is placed (resized, moved), it is
     placed right after, not on the next frame (that lag opened a gap between them) */
  let wctlWin = null, wctlSyncFn = null;
  function place(el, r, s = stackRect(), o = fixedOrigin(el.parentElement)) {
    hitGen++;                                                        // 1.0.404 perf: something moved - the kept hit boxes are measured again
    setStyle(el, "position", "fixed");
    setStyle(el, "left", Math.round(s.left + r.x - o.x) + "px");
    setStyle(el, "top", Math.round(s.top + r.y - o.y) + "px");
    setStyle(el, "width", Math.round(r.w) + "px");
    setStyle(el, "height", Math.round(r.h) + "px");
    if (wctlWin && el === wctlWin) wctlSyncFn?.();
  }
  const unplace = el => ["position", "width", "height", "left", "top", "z-index"].forEach(k => el.style.removeProperty(k));

  /* ---------------- animation ----------------
     Fades use filter: opacity(), because the CSS keeps floating windows at
     opacity:1 !important (to show background tabs) and !important would
     silently cancel an opacity animation. */
  const stopAnims = el => el?.getAnimations?.().forEach(a => a.cancel());
  const SHOWN = { transformOrigin: "50% 50%", transform: "none", filter: "opacity(1)" };

  /* iPadOS-style motion: real springs (response = seconds per swing, damping
     1 = no bounce), turned into a CSS linear() curve + its settle time. */
  function spring(response, damping) {
    const w = 2 * Math.PI / response, z = damping, wd = w * Math.sqrt(Math.max(1e-6, 1 - z * z));
    const x = t => z >= 1 ? 1 - Math.exp(-w * t) * (1 + w * t)
      : 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + (z * w / wd) * Math.sin(wd * t));
    const T = Math.min(1.2, Math.max(0.15, -Math.log(0.002) / (z * w)));   // (1.0.435: down to 0.15 s)
    const pts = [];
    for (let i = 0; i <= 48; i++) pts.push(+x(T * i / 48).toFixed(4));
    for (let i = 0, e = pts[48] || 1; i <= 48; i++) pts[i] = +(pts[i] / e).toFixed(4);   // 1.0.428: it arrives exactly (the last frame used to jump the ~1.5% left - 10px on a full screen window)
    return { easing: `linear(${pts.join(", ")})`, duration: Math.round(T * 1000) };
  }
  const SPR_OPEN = spring(0.22, 0.88);   // 1.0.435: quicker (0.27 -> 0.22)   // open, close and minimize all take ~0.3 s   // a window zooms out of its icon, a hint of bounce
  const SPR_MOVE = spring(0.20, 1.00);   // 1.0.435: quicker (0.255 -> 0.20, ~200 ms)   // 1.0.401 perf: x0.75 (0.34 -> 0.255: ~336 -> ~252ms, the same curve)   // move / resize / place changes, Bento (1.0.321: a touch quicker than full screen's - still no bounce)
  const SPR_SHUT = spring(0.22, 1.00);   // 1.0.435: quicker (0.30 -> 0.22)   // close / minimize: quick, no bounce
  const SPR_GROW = spring(0.20, 1.00);   // 1.0.435: full screen quicker (0.30 -> 0.20, ~300 -> ~200 ms)   // (1.0.398: quicker - it was 0.4 s)   // 1.0.278: full screen in / out (a big size change): no bounce
  const fadeTo = (el, from, to, ms, delay = 0) =>
    el.animate([{ filter: `opacity(${from})` }, { filter: `opacity(${to})` }],
               { duration: ms, delay, easing: "linear", fill: "both" });
  function flip(elements, mutate) { const t = performance.now(); try { return flipNow(elements, mutate); } finally { perf.flip[0]++; perf.flip[1] += performance.now() - t; } }   // (Q.perf: how long each takes, its redraw included)
  function flipNow(elements, mutate) {
    const els = [...new Set(elements.filter(Boolean))];
    { const olds = els.map(e => e.getAnimations()); for (const l of olds) for (const a of l) a.cancel(); }   // 1.0.405 perf: all read, then all cancelled (one style pass - read, cancel, read... was one per window: a shake with 9 windows ~40ms)
    const first = els.map(e => e.getBoundingClientRect());
    mutate();
    /* 1.0.401 perf: every new box (and corner radius) measured first, then all the writes - one layout, not one per window */
    const lasts = els.map(e => e.isConnected ? e.getBoundingClientRect() : null);
    const rads = els.map((e, i) => lasts[i] ? parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0 : 0);
    els.forEach((e, i) => {
      if (!e.isConnected || !lasts[i]) return;
      const f = first[i], l = lasts[i];
      if (!l.width || !l.height || !f.width || !f.height) return;
      const dx = f.left - l.left, dy = f.top - l.top, sx = f.width / l.width, sy = f.height / l.height;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return;
      let kx = sx, ky = sy, tx = dx, ty = dy, clip = null;
      if (Math.abs(sx - sy) > 0.03) {                                // another shape (full screen, a Bento slot): never stretched -
        // 1.0.325: one scale, just enough to fill the shape it starts from, and trimmed to it exactly - so it starts exactly
        // where it was and ends exactly where it lands, growing and shrinking alike (each the other's mirror)
        const k = Math.max(sx, sy), lw = l.width, lh = l.height;
        const ix = Math.max(0, (lw - f.width / k) / 2), iy = Math.max(0, (lh - f.height / k) / 2);
        kx = ky = k; tx = f.left - l.left - ix * k; ty = f.top - l.top - iy * k;
        const R = rads[i];
        clip = { ix, iy, r0: R / k, R };
      }
      e.style.setProperty("will-change", "transform");               // its own layer for the move (smooth), only while it moves
      const a = offWhenDone(e.animate(
        [{ transformOrigin: "0 0", transform: `translate(${tx}px, ${ty}px) scale(${kx}, ${ky})` },
         { transformOrigin: "0 0", transform: "none" }],
        Math.abs(kx - 1) > 0.12 || Math.abs(ky - 1) > 0.12 ? SPR_GROW : SPR_MOVE
      ));
      if (clip) {                                                    // (the trim drawn by hand each frame, with the move's own easing - the
        const put = q => {                                           //  window rules say "no trim" firmly, so it is set on the window itself)
          const x = clip.ix * (1 - q), y = clip.iy * (1 - q), rr = clip.r0 + (clip.R - clip.r0) * q, sh = 60 * q * q;   // (its shadow let back in as it lands)
          e.style.setProperty("clip-path", `inset(${(y - sh).toFixed(1)}px ${(x - sh).toFixed(1)}px ${(y - sh).toFixed(1)}px ${(x - sh).toFixed(1)}px round ${(rr + sh).toFixed(1)}px)`, "important");
        };
        put(0);
        const tick = () => {
          const q = Math.min(1, Math.max(0, a.effect?.getComputedTiming?.().progress ?? 1));   // 1.0.398: where the move is, from its own clock (no layout read per frame)
          if (a.playState !== "finished" && a.playState !== "idle" && q < 1) { put(q); requestAnimationFrame(tick); } else e.style.removeProperty("clip-path");
        };
        requestAnimationFrame(tick);
      }
      a.finished.catch(() => {}).then(() => { e.style.removeProperty("clip-path"); if (!e.getAnimations().length) e.style.removeProperty("will-change"); });
    });
  }
  /* 1.0.428: FULL SCREEN, IN AND OUT, AS MACOS - the window's picture as it was lies over it, stretches with it and fades into
     the page at its new size. Nothing is trimmed each frame (slow on a big window, a split most of all), no half-drawn page shows,
     and the wallpaper and the other windows stay behind it until it lands. The motion starts once the pages are drawn at their new
     size (the screen waits for them: those frames used to be lost from the motion). No picture: the plain move. */
  /* 1.0.438: A PANE OF A FULL-SCREEN SPLIT CLOSES, THE OTHERS GROW INTO ITS PLACE - Vivaldi draws the app that stays anew
     (blank for a moment, then all at once at its new size). Now its picture, taken just before, stays where it was, and the
     app at its new size opens out from there into the space that came free, as the picture fades into it. */
  function paneGrow(id, page) {
    if (calm.matches) return null;
    const stay = membersOf(page).filter(m => m !== id && pageOf(m)), olds = stay.map(m => pageOf(m).getBoundingClientRect());
    if (!stay.length) return null;
    return Promise.all(olds.map(r => zoomShot(r))).then(ims => () => {
      const b = browserEl(), cover = [];
      ims.forEach((im, i) => { if (!im) return; const r = olds[i], c = document.createElement("div"); c.className = "vos-grow-photo";
        c.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;z-index:2147480000;overflow:hidden;pointer-events:none;`;
        im.style.cssText = "position:absolute;width:100%;height:100%;left:0;top:0;"; c.appendChild(im); b.appendChild(c); cover[i] = c; });
      const t0 = performance.now();
      const done = () => cover.forEach(c => c?.remove());
      const wait = () => {                                            // its new page: drawn at its new size (1 s at most)
        const pgs = stay.map(pageOf), moved = pgs.every((pg, i) => !pg || Math.abs(pg.getBoundingClientRect().width - olds[i].width) > 2 || Math.abs(pg.getBoundingClientRect().height - olds[i].height) > 2);
        if (!moved && performance.now() - t0 < 1000) return requestAnimationFrame(wait);
        let n = 0; const settle = () => (++n < 4 ? requestAnimationFrame(settle) : setTimeout(go, 60, pgs)); requestAnimationFrame(settle);
      };
      const go = pgs => {
        pgs.forEach((pg, i) => {
          const c = cover[i]; if (!pg || !pg.isConnected) return c?.remove();
          const f = olds[i], l = pg.getBoundingClientRect();
          const ins = [f.top - l.top, l.right - f.right, l.bottom - f.bottom, f.left - l.left].map(v => Math.max(0, v)), D = SPR_MOVE.duration, s0 = performance.now();
          const step = () => {                                        // (inline: Bento's own pages say no clip, and win over an animation)
            const k = Math.min(1, (performance.now() - s0) / D), e = 1 - Math.pow(1 - k, 3);
            if (k >= 1 || !pg.isConnected) return pg.style.removeProperty("clip-path");
            pg.style.setProperty("clip-path", `inset(${ins.map(v => (v * (1 - e)).toFixed(1) + "px").join(" ")} round ${(10 * (1 - e)).toFixed(1)}px)`, "important");
            requestAnimationFrame(step);
          };
          step();
          c?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: SPR_MOVE.duration * 0.55, easing: "ease-out", fill: "forwards" }).finished.catch(() => {}).then(() => c.remove());
        });
        setTimeout(done, SPR_MOVE.duration + 200);
      };
      requestAnimationFrame(wait);
      setTimeout(done, 2500);
    });
  }
  /* 1.0.518: A PANE CLOSED IN A SPLIT WINDOW, NO BLINK - Vivaldi draws the other panes anew (their pages blank a moment: it
     looked like a reload). A picture of each, all at once, held over it (following it as it grows) until Vivaldi has drawn
     it again and it is still; then it fades */
  const paneWv = m => pageOf(m)?.querySelector("webview");
  const paneBox = m => { const pg = pageOf(m); return (pg?.querySelector("webview") || pg)?.getBoundingClientRect(); };
  function paneHold(stay) {
    if (calm.matches) return null;
    stay = stay.filter(m => pageOf(m)); if (!stay.length) return null;
    const olds = stay.map(paneBox);
    return Promise.all(olds.map(r => r && r.width >= 40 && r.height >= 40 ? zoomShot(r) : null)).then(ims => () => {
      const b = browserEl(), wv0 = stay.map(paneWv), par0 = wv0.map(w => w?.parentElement), cover = [];
      const fit = (c, l) => Object.assign(c.style, { left: l.left + "px", top: l.top + "px", width: l.width + "px", height: l.height + "px" });
      ims.forEach((im, i) => { if (!im || !b) return; const c = document.createElement("div"); c.className = "vos-grow-photo";
        c.style.cssText = "position:fixed;z-index:2147480000;overflow:hidden;pointer-events:none;"; fit(c, olds[i]);
        im.style.setProperty("position", "absolute", "important"); c.appendChild(im); b.appendChild(c); cover[i] = c; });
      if (!cover.some(Boolean)) return;
      const t0 = performance.now(); let prev = "", calmN = 0, ended = false, freshAt = 0;
      const end = () => { if (ended) return; ended = true;
        cover.forEach(c => c?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: "ease-out", fill: "forwards" }).finished.catch(() => {}).then(() => c.remove()));
        setTimeout(() => cover.forEach(c => c?.remove()), 900); };
      const step = () => {
        if (ended) return;
        const rs = stay.map(paneBox); rs.forEach((l, i) => { if (cover[i] && l && l.width > 20 && l.height > 20) fit(cover[i], l); });
        const key = rs.map(l => l ? [l.left, l.top, l.width, l.height].map(Math.round).join() : "").join(";");
        calmN = key === prev ? calmN + 1 : 0; prev = key;
        const fresh = stay.every((m, i) => { const w = paneWv(m); return !w || w !== wv0[i] || w.parentElement !== par0[i]; });
        if (fresh && !freshAt) freshAt = performance.now();
        const dt = performance.now() - t0;
        if ((freshAt && calmN >= 3 && performance.now() - freshAt > 140) || (dt > 900 && calmN >= 6) || dt > 2200) return end();
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }
  /* 1.0.440: A NEW SPLIT, NO BLINK - Vivaldi draws every pane of a split anew when one joins (blank for ~0.1 s: it looked
     like a reload). A picture of each page just before (its own, ~15 ms): each pane shows it until it is drawn again, and
     the app that joins glides from where it was into its place. */
  const pageShot = wv => new Promise(done => {                       // one page's own picture (windows over it are not in it)
    if (!wv?.captureVisibleRegion || document.hidden || calm.matches) return done(null);
    const t = setTimeout(() => done(null), 70);
    try { wv.captureVisibleRegion({ format: "jpeg", quality: 85 }, url => { void chrome.runtime.lastError; clearTimeout(t); done(/^data:image/.test(url || "") ? url : null); }); }
    catch (e) { clearTimeout(t); done(null); }
  });
  async function splitCover(src, target) {
    const ids = [...new Set([String(src), ...(isTiled(pageOf(target)) ? membersOf(pageOf(target)) : [String(target)])])].filter(m => pageOf(m));
    const wvOf = m => pageOf(m)?.querySelector("webview");
    const box = m => { const pg = pageOf(m); return (pg?.querySelector("webview") || pg)?.getBoundingClientRect(); };   // (the page itself, not its title bar)
    const olds = new Map(ids.map(m => [m, box(m)]));
    const shots = new Map();
    // 1.0.518: every pane's picture at once (Vivaldi's own window picture - its page pictures came a couple a second, so in
    // a split of three or more the last panes had none and blinked)
    const ims = await Promise.all(ids.map(m => { const f = olds.get(m); return f && f.width >= 40 && f.height >= 40 ? zoomShot(f) : null; }));
    ids.forEach((m, i) => { if (ims[i]) shots.set(m, ims[i]); });
    for (const m of ids) if (!shots.has(m)) { const f = olds.get(m); if (!f || f.width < 40 || f.height < 40) continue; const u = await pageShot(wvOf(m)); if (u) shots.set(m, u); }
    if (!shots.size) return null;
    const wv0 = new Map(ids.map(m => [m, wvOf(m)])), par0 = new Map(ids.map(m => [m, wvOf(m)?.parentElement]));
    return () => {
      const t0 = performance.now(), covers = new Map();
      const key = () => ids.map(m => { const r = box(m); return r ? [r.left, r.top, r.width, r.height].map(Math.round).join() : ""; }).join(";");
      const start = key(); let prev = start, calmN = 0, done = false, freshAt = 0;
      const fit = (c, l) => Object.assign(c.style, { left: l.left + "px", top: l.top + "px", width: l.width + "px", height: l.height + "px" });
      const end = () => { if (done) return; done = true;
        setTimeout(() => covers.forEach(c => c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: "ease-out", fill: "forwards" }).finished.catch(() => {}).then(() => c.remove())), 110);
        setTimeout(() => covers.forEach(c => c.remove()), 1200); };
      const step = () => {                                            // from the first frame the panes moved: each covered by its own
        const now = key(), moved = now !== start, pgs = ids.map(pageOf);    //  page, following it until it is still (Vivaldi first lays a
        const ready = moved && pgs.every(pg => pg && isTiled(pg));          //  new split out over the whole screen, then it goes in its window)
        { // 1.0.518: the panes already there are covered from the first frame (Vivaldi draws them anew in the same frame they move)
          const b = browserEl();
          ids.forEach(m => { if (!ready && m === String(src)) return;
            const u = shots.get(m), f = olds.get(m), l = box(m); if (!u || !l || l.width < 40 || l.height < 40) return;
            let c = covers.get(m);
            if (!c) {
              c = document.createElement("div"); c.className = "vos-split-cover";
              if (typeof u === "string") c.style.cssText = `position:fixed;z-index:2147479000;pointer-events:none;overflow:hidden;background:#fff url("${u}") 0 0 / ${f.width}px ${f.height}px no-repeat;`;
              else { c.style.cssText = "position:fixed;z-index:2147479000;pointer-events:none;overflow:hidden;background:#fff;"; u.style.setProperty("position", "absolute", "important"); c.appendChild(u); }
              b.appendChild(c); covers.set(m, c);
              if (m === String(src)) {                                 // the one that joins: a short glide in, from the side it came from
                const dx = f.left + f.width / 2 - (l.left + l.width / 2), dy = f.top + f.height / 2 - (l.top + l.height / 2), d = Math.hypot(dx, dy) || 1, k = Math.min(36, d) / d;
                c.animate([{ transform: `translate(${(dx * k).toFixed(1)}px, ${(dy * k).toFixed(1)}px) scale(0.97)`, opacity: 0.6 }, { transform: "none", opacity: 1 }], { ...SPR_MOVE, fill: "none" });
              }
            }
            fit(c, l);
          });
          if (moved) calmN = now === prev ? calmN + 1 : 0;
        }
        prev = now;
        // 1.0.518: not before each pane is drawn anew (Vivaldi can draw them twice as one joins): still, then a moment
        const fresh = covers.size && [...covers.keys()].every(m => { const w = wvOf(m); return !w || w !== wv0.get(m) || w.parentElement !== par0.get(m); });
        if (fresh && !freshAt) freshAt = performance.now();
        if ((calmN >= 2 && (freshAt ? performance.now() - freshAt > 140 : performance.now() - t0 > 600)) || performance.now() - t0 > 1500) return end();
        requestAnimationFrame(step);
      };
      step();                                                         // (1.0.518: at once - before Vivaldi's own add draws)
    };
  }
  let zooming = false;
  const zoomShot = r => new Promise(done => {
    const cap = window.vivaldi?.thumbnails?.captureUI;
    if (!cap || document.hidden || r.width < 40 || r.height < 40) return done(null);
    const t = setTimeout(() => done(null), 160);
    const x = Math.max(0, Math.round(r.left)), y = Math.max(0, Math.round(r.top)), w = Math.round(Math.min(innerWidth, r.right)) - x, h = Math.round(Math.min(innerHeight, r.bottom)) - y;
    if (w < r.width / 3 || h < r.height / 3) return done(null);       // (mostly off the screen)
    const at = { left: (x - r.left) / r.width, top: (y - r.top) / r.height, width: w / r.width, height: h / r.height };   // (partly off it: the picture is of the part seen)
    try {
      cap.call(vivaldi.thumbnails, { windowId: window.vivaldiWindowId, posX: x, posY: y, width: w, height: h, encodeFormat: "jpg", encodeQuality: 90, saveToDisk: false, copyToClipboard: false }, (ok, url) => {
        void chrome.runtime.lastError;
        if (!ok || !/^data:image/.test(url || "")) return done(null);
        const im = new Image(); im.src = url;
        im.decode().then(() => { clearTimeout(t); for (const k in at) im.style.setProperty(k, (at[k] * 100).toFixed(3) + "%", "important"); done(im); }, () => done(null));
      });
    } catch (e) { done(null); }
  });
  async function zoomMove(el, change) {
    if (zooming) return;
    zooming = true;
    const b = browserEl(), anims = [], barAnims = [];
    let im = null, frame = null;
    const drawn = async () => {                       // two frames, then the first that comes on time (0.1 s at most)
      const t0 = performance.now();
      for (let i = 0, p = t0; i < 9; i++) {
        await Promise.race([new Promise(requestAnimationFrame), new Promise(r => setTimeout(r, 100))]);
        const n = performance.now(), dt = n - p; p = n;
        if ((i >= 1 && dt < 25) || n - t0 > 90) return;
      }
    };
    try {
      im = calm.matches ? null : await zoomShot(el.getBoundingClientRect());
      if (!im || !el.isConnected) { flip([el], change); await new Promise(r => setTimeout(r, SPR_GROW.duration)); return; }
      stopAnims(el);
      const f = el.getBoundingClientRect();
      const bar = fsBarOf(el), br = bar?.getBoundingClientRect();     // 1.0.580: full screen back to a window: its title bar too
      b.setAttribute("data-vos-zoom", "");
      change();
      const l = el.getBoundingClientRect();
      if (!el.isConnected || !l.width || !l.height) return;
      if (bar && br.width) {                                        // it goes with the window's top, into the window's own title bar
        const m = bar.animate([{ transformOrigin: "0 0", translate: "0 0", scale: "1" },
                               { transformOrigin: "0 0", translate: `${Math.round(l.left - br.left)}px ${Math.round(l.top - br.top)}px`, scale: `${l.width / br.width} ${l.height / f.height}` }], { ...SPR_GROW, fill: "forwards" });
        const fd = bar.animate([{ filter: "opacity(1)" }, { filter: "opacity(1)", offset: 0.08 }, { filter: "opacity(0)", offset: 0.42 }, { filter: "opacity(0)" }], { duration: SPR_GROW.duration, easing: "linear", fill: "forwards" });
        for (const x of [m, fd]) { x.pause(); x.currentTime = 0; barAnims.push(x); }   // (it starts with the window, below)
        fsBarGo?.(); const go = fsBarGo = () => { m.cancel(); fd.cancel(); };
        setTimeout(() => { if (fsBarGo !== go) return; fsBarGo = null; fsctl?.removeAttribute("data-reveal"); setTimeout(go, 250); }, SPR_GROW.duration + 400);   // (the bar not hidden by then: hidden first, then undone)
      }
      im.className = "vos-zoom-photo"; im.alt = ""; el.appendChild(im);
      el.setAttribute("data-vos-zooming", "");
      const o = { ...SPR_GROW, fill: "both" };
      anims.push(el.animate([{ transformOrigin: "0 0", transform: `translate(${f.left - l.left}px, ${f.top - l.top}px) scale(${f.width / l.width}, ${f.height / l.height})` }, { transformOrigin: "0 0", transform: "none" }], o),
                 im.animate([{ opacity: 1 }, { opacity: 1, offset: 0.08 }, { opacity: 0, offset: 0.42 }, { opacity: 0 }], { duration: SPR_GROW.duration, easing: "linear", fill: "both" }));
      for (const a of anims) { a.pause(); a.currentTime = 0; }
      await drawn();
      for (const a of [...anims, ...barAnims]) a.play();
      await Promise.race([Promise.allSettled(anims.map(a => a.finished)), new Promise(r => setTimeout(r, SPR_GROW.duration + 300))]);
    } finally {
      zooming = false;
      for (const a of anims) a.cancel();
      im?.remove(); el.removeAttribute("data-vos-zooming"); b.removeAttribute("data-vos-zoom");
    }
  }
  const barTop = () => !browserEl()?.classList.contains("tabs-bottom");   // 1.0.261: the tab bar at the top: the icon's bounce goes up
  function toTabFrame(el, id) {                     // the window shrunk into its tab icon
    const r = el.getBoundingClientRect();
    const t = document.getElementById("tab-" + id)?.getBoundingClientRect();
    if (!t || !t.width || !r.width) return { transformOrigin: "50% 100%", transform: "translateY(25%) scale(0.12)", filter: "opacity(0)" };
    const dx = t.left + t.width / 2 - (r.left + r.width / 2);
    const dy = t.top + t.height / 2 - (r.top + r.height / 2);
    const k = Math.max(0.02, Math.min(t.width / r.width, t.height / r.height));
    return { transformOrigin: "50% 50%", transform: `translate(${dx}px, ${dy}px) scale(${k})`, filter: "opacity(0)" };
  }
  /* close: the window shrinks a little and slips down as it fades (iPadOS);
     minimize: it shrinks into its tab icon, fading only at the very end */
  function animateOut(el, kind, id, stopped) {      // (stopped: the caller already cancelled its animations - see wsAnimate)
    if (!el) return Promise.resolve();
    if (!stopped) stopAnims(el);
    const end = kind === "minimize" ? toTabFrame(el, id)
      : { transformOrigin: "50% 60%", transform: "translateY(3%) scale(0.82)" };
    /* 1.0.425: minimize gathers speed into its tab (as macOS) and is quicker - it started fast and then crept the last part
       into the tab, which read as slow */
    const MIN = { duration: 230, easing: "cubic-bezier(0.5, 0, 0.75, 0.35)" };
    const move = el.animate([{ transformOrigin: end.transformOrigin, transform: "none" },
                             { transformOrigin: end.transformOrigin, transform: end.transform }],
                            { ...(kind === "minimize" ? MIN : SPR_SHUT), fill: "forwards" });
    const fade = kind === "minimize" ? fadeTo(el, 1, 0, MIN.duration * 0.4, MIN.duration * 0.6)
                                     : fadeTo(el, 1, 0, 130);
    // 1.0.405 fix: the handle cancels BOTH (the fade's fill held filter:opacity(0) - a close that did not happen left the window invisible)
    return Promise.all([move.finished, fade.finished]).catch(() => {}).then(() => ({ cancel() { move.cancel(); fade.cancel(); } }));
  }
  /* the tab icon bounces when a window lands in it, like the macOS Dock.
     (The tab itself is locked with transform !important in 04-tab-visuals,
     so the icon inside it is animated instead.) */
  function tabImpact(id) {
    const icon = document.getElementById("tab-" + id)?.querySelector(".favicon, .site-icon");
    if (!icon) return;
    // the window drops in: a gentle press toward the bar's edge (down at the bottom, up at the top), then a soft return
    const top = barTop(), o = top ? "50% 0%" : "50% 100%", d = top ? -1 : 1;
    icon.animate([
      { transform: "none", transformOrigin: o },
      { transform: `translateY(${1.5 * d}px) scale(1.04, 0.92)`, transformOrigin: o, offset: 0.3 },
      { transform: `translateY(${-1 * d}px) scale(0.99, 1.03)`, transformOrigin: o, offset: 0.65 },
      { transform: "none", transformOrigin: o },
    ], { duration: 315, easing: "ease-out" });   // 1.0.401 perf: x0.75 (was 420)
  }
  /* open / bring back: the window zooms out of its tab icon on a spring and
     is fully there after the first third (iPadOS) */
  function animateIn(el, id) {
    if (!el) return;
    stopAnims(el);
    const from = id != null && document.getElementById("tab-" + id) ? toTabFrame(el, id)
      : { transformOrigin: "50% 50%", transform: "scale(0.86)" };
    offWhenDone(el.animate([{ transformOrigin: from.transformOrigin, transform: from.transform },
                { transformOrigin: from.transformOrigin, transform: "none" }], SPR_OPEN));
    fadeTo(el, 0, 1, 120).finished.then(a => a.cancel()).catch(() => {});
  }
  /* a new window: the close played backwards - it rises a little and grows
     into place as it fades in, on a spring (iPadOS) */
  function popIn(el, stopped) {
    if (!el) return;
    if (!stopped) stopAnims(el);
    offWhenDone(el.animate([{ transformOrigin: "50% 60%", transform: "translateY(3%) scale(0.82)" },
                { transformOrigin: "50% 60%", transform: "none" }], SPR_OPEN));
    fadeTo(el, 0, 1, 130).finished.then(a => a.cancel()).catch(() => {});
  }

  /* a workspace switch: the windows of the workspace you leave close (the
     close animation), then this workspace's windows open (the open animation).
     Only the windows themselves move; a quick switch back cancels cleanly. */
  let wsPrev, wsAwayPrev = new Set(), wsGen = 0, swiping = false;
  const wsTimers = new Set();
  function wsAnimate(windows) {
    const ws = curWs();
    const away = new Set(windows.filter(w => awayWs(w.id)).map(w => w.id));
    if (!swiping && ws !== undefined && wsPrev !== undefined && ws !== wsPrev && !document.hidden) {   // a swipe moves the whole desktop instead
      const gen = ++wsGen;
      wsTimers.forEach(clearTimeout); wsTimers.clear();
      // strictly by workspace: only the windows of the workspace left close, only the
      // windows of the new one open; any other workspace's windows are never shown
      const wsOf = id => wsOfTab.has(String(id)) ? wsOfTab.get(String(id)) : undefined;
      const leaving = windows.filter(w => wsOf(w.id) === wsPrev && away.has(w.id));
      const entering = windows.filter(w => wsOf(w.id) === ws && !away.has(w.id));
      /* 1.0.405 perf: every running animation of these windows read first, all at once, then cancelled - reading them asks for
         the current style, and between writes that recomputed the whole interface's style once per window */
      { const olds = [...leaving, ...entering].map(w => w.el.getAnimations()); for (const list of olds) for (const a of list) a.cancel(); }
      for (const { el } of leaving) {
        el.setAttribute("data-ft-ws-leave", "");
        animateOut(el, "close", undefined, true).then(() => {
          if (gen !== wsGen) return;                                  // a newer switch took over
          el.removeAttribute("data-ft-ws-leave");
          stopAnims(el);
        });
      }
      // the new windows wait (unseen) until the old ones are mostly gone, then open
      const wait = leaving.length ? Math.round(SPR_SHUT.duration * 0.55) : 0;
      for (const { el } of entering) {
        el.removeAttribute("data-ft-ws-leave");
        if (!wait) { popIn(el, true); continue; }
        el.animate([{ filter: "opacity(0)" }, { filter: "opacity(0)" }], { duration: wait, fill: "both" });
        const t = setTimeout(() => { wsTimers.delete(t); if (gen === wsGen && !el.hasAttribute("data-ft-away")) popIn(el); else stopAnims(el); }, wait);
        wsTimers.add(t);
      }
    }
    if (ws !== undefined) { wsPrev = ws; wsAwayPrev = away; }   // an in-between state (no workspace known) changes nothing
  }

  /* ---------------- window chrome: title bar + resize handles ---------------- */
  const LIGHTS_HTML = `
    <button class="ft-light ft-red"    data-act="close"    title="Close"></button>
    <button class="ft-light ft-yellow" data-act="minimize" title="Minimize"></button>
    <button class="ft-light ft-green"  data-act="zoom"     title="Float / Back to its place"></button>`;
  const HANDLES = ["t", "b", "l", "r", "tl", "tr", "bl", "br"];
  /* 1.0.285: ONE component for a window's buttons: its app's circle and, beside it, its buttons on a small pill. Per type:
     the direction (a pinned app: upright under its circle - a normal window: side by side, above the window), its buttons
     (and their order), and when it shows (a pinned app: always, the buttons on the circle's hover - a normal window: its
     top left corner) */
  const CTL = {
    pin: { dir: "v", buttons: [["gray", "res", "Light / dark - hold: page size"], ["yellow", "unpin", "Back to the canvas"], ["red", "close", "Close"]] },   // (1.0.333: no green; yellow an arrow toward the canvas)   // (1.0.326: green back; yellow its minus - both as full screen's: out of it)
    win: { dir: "h", buttons: [["red", "close", "Close - hold: focus mode"], ["yellow", "minimize", "Minimize"], ["green", "zoom", "Full screen"], ["gray", "res", ""]] },
  };
  const ctlHtml = type => `<div class="vos-pin-ctl" data-dir="${CTL[type].dir}">` + CTL[type].buttons.map(([c, a, t]) => type === "pin"
    ? `<button class="vos-pc vos-pc-${c}" data-pc="${a}" title="${t}"></button>`
    : `<button class="vos-pc vos-pc-${c} ft-light" data-act="${a}" title="${t}"></button>`).join("") + `</div>`;
  function fetchTitle(id) {
    const t = tabIdOf(id);
    if (!t || titles.has(id)) return;
    titles.set(id, "");
    chrome.tabs.get(t, tab => { if (!chrome.runtime.lastError && tab) { titles.set(id, tab.title || ""); queueRender(); } });
  }
  function addChrome(el, id) {
    let bar = $(":scope > .ft-titlebar", el);
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "ft-titlebar";
      bar.innerHTML = `<div class="ft-lights">${LIGHTS_HTML.replace('"Close"', '"Close - hold: focus mode"')}<button class="ft-light ft-gray ft-res" data-act="res"></button></div><div class="ft-title"></div>` +
        `<div class="ft-right"></div>`;                                // 1.0.267: the scale button joins the traffic lights
      bar.setAttribute("data-vos-strip-look", barLook(groupFloat.has(id) ? (splitFocus.get(id) || id) : id));   // 1.0.429: in its look before it is drawn
      el.appendChild(bar);
    }
    if (bar.dataset.ftPage !== id) bar.dataset.ftPage = id;
    { const g = $(":scope > .ft-right > .ft-res", bar), L = $(":scope > .ft-lights", bar); if (g && L) L.appendChild(g); }   // (a title bar made before 1.0.267)
    const pct = Math.round((zoomOf[id] || 1) * 100);
    const gray = $(".ft-res", bar), tip = `Light / dark - hold: page size (${pct}%)`;
    if (gray.title !== tip) gray.title = tip;
    const tid = groupFloat.has(id) ? (splitFocus.get(id) || id) : id;   // a split: its selected tile
    fetchTitle(tid);
    const tEl = $(".ft-title", bar), raw = titles.get(tid) || "";
    const title = /^(chrome|vivaldi|about):/i.test(raw) ? "" : raw;     // never an internal address
    if (tEl.textContent !== title) tEl.textContent = title;
  }
  /* 1.0.243: a pinned app: its tab-bar circle OUTSIDE it, beside its top corner toward the middle of the screen (right pins:
     top left, left pins: top right), under every window (z 99: windows start at 100). Always shown (1.0.246: outside the
     app, nothing to hide) */
  const pinBadges = new Map();                       // window id -> its circle (in the page area, beside the windows)
  function pinBadge(el, id, r, s, o) {
    let b = pinBadges.get(id);
    if (!pip.includes(id) || awayWs(id) || minimized.has(id) || !r || bareWins.has(id)) { if (b) badgeGone(b, id); return; }   // (1.0.405: bare - no app icon beside it)
    // 1.0.405: the pinned app you clicked shows its circle (with a full screen app or Bento beside it too) - hidden again once
    // another window is clicked
    const isFront = topWindow(null) === id;
    const bare = (bento.on || roomActive() || (cover && coverBeside())) && !isFront;   // 1.0.308: no circle on show: it waits, unseen, at its corner (the pointer there brings it)   // (1.0.250: none with Bento on)
    const host = stack(); if (!host) return;
    // 1.0.251: a split: every pane's icon, one above the other in one pill (the tab bar's split pill, upright)
    const ids = (groupFloat.has(id) && membersOf(pageOf(id)).length > 1) ? membersOf(pageOf(id)) : [groupFloat.has(id) ? (splitFocus.get(id) || id) : id];
    const iconOf = t => {
      return appPic(t);                                               // (1.0.372: its tab bar icon - never the page's big one)
    };
    const srcs = ids.map(iconOf);
    let fresh = false;
    if (!b || b.parentElement !== host) {
      fresh = true;
      b?.remove(); b = document.createElement("div"); b.className = "vos-pin-badge";
      { const bb = b; bb.addEventListener("pointerenter", () => { bb.__vosHover = true; setStyle(bb, "z-index", "2147483000"); if (!bb.hasAttribute("data-bare")) pinShow(bb.dataset.for, null); });   // (1.0.312: a circle on show: its own hover brings its buttons, as before)
        bb.addEventListener("pointerleave", () => { bb.__vosHover = false; if (!bb.hasAttribute("data-show")) queueRender(); }); }   // (1.0.412: back to its own height)
      host.appendChild(b); pinBadges.set(id, b);
    }
    if (b.dataset.for !== id) b.dataset.for = id;
    let ctl = b.querySelector(":scope > .vos-pin-ctl");               // 1.0.265: its window buttons under it - close, back to its window, page
    if (!ctl) {                                                       // size - shown while the pointer is on the icon (or on them)
      b.insertAdjacentHTML("beforeend", ctlHtml("pin")); ctl = b.lastElementChild;   // (1.0.285: the shared component, upright)
    }
    const imgs = () => [...b.children].filter(n => n.tagName === "IMG");
    while (imgs().length < ids.length) { const im = document.createElement("img"); im.alt = ""; b.insertBefore(im, ctl); }
    while (imgs().length > ids.length) imgs().pop().remove();
    srcs.forEach((src, i) => { const im = imgs()[i]; if (src && im.getAttribute("src") !== src) im.src = src; im.style.visibility = src ? "" : "hidden"; });
    if (ids.length === 1) mirrorTab(b, imgs()[0], ids[0]);           // 1.0.307: its tab's circle
    const side = (pipCorner.get(id) || "bl")[1];
    if (b.dataset.side !== side) b.dataset.side = side;              // 1.0.333: its yellow's arrow points toward the canvas
    const plate = "";                                                // (1.0.365: no plate - its page's look)
    if ((b.dataset.plate || "") !== plate) { if (plate) b.dataset.plate = plate; else delete b.dataset.plate; }
    { const tb = ids.length === 1 ? document.getElementById("tab-" + ids[0]) : null, k = tb?.getAttribute("data-vos-tint") || "", c = tb?.style.getPropertyValue("--vos-tint") || "";   // 1.0.301: its tab's tint
      if ((b.dataset.tint || "") !== k) { if (k) b.dataset.tint = k; else delete b.dataset.tint; }
      if (b.style.getPropertyValue("--vos-tint") !== c) { if (c) b.style.setProperty("--vos-tint", c); else b.style.removeProperty("--vos-tint"); }
      for (const v of ["--vos-tint-d", "--vos-tint-l"]) { const x = tb?.style.getPropertyValue(v) || ""; if (b.style.getPropertyValue(v) !== x) { if (x) b.style.setProperty(v, x); else b.style.removeProperty(v); } } }
    b.toggleAttribute("data-multi", ids.length > 1); b.__vosIds = ids;   // (1.0.346: its apps, for their circles and its tone)
    b.toggleAttribute("data-empty", !srcs.some(Boolean));
    const moving = pipDrag?.id === id || badgeHeld === id, dragging = false;   // 1.0.319: moved any way - it never hides, it goes with its app          // (1.0.292: held by its own circle: it stays, and goes with its app)
    b.toggleAttribute("data-drag", dragging);                          // 1.0.247: held and moved: gone at once (back where it lands)
    b.toggleAttribute("data-bare", bare);
    const S = 24, G = 6, H = S + (ids.length - 1) * 20, x = side === "r" ? r.x - S - G : r.x + r.w + G;
    // 1.0.268: it comes out from behind its app once the app has settled (new, or back after a drag) - toward its own side
    if (!dragging && (b.__vosIn !== side || b.__vosWasDrag)) {
      b.style.setProperty("--vos-from", (side === "r" ? S + G : -(S + G)) + "px");
      if (fresh) b.setAttribute("data-in", "");                     // 1.0.405 perf: a new circle starts its entrance by itself - no forced layout (a desktop with 5 pinned apps paid 5 on every arrival)
      else { b.removeAttribute("data-in"); void b.offsetWidth; b.setAttribute("data-in", ""); }
      b.__vosIn = side;
    }
    b.__vosWasDrag = dragging;
    if (moving) badgeFollow(b, id);
    if (!moving && !b.__vosFollow) place(b, { x: Math.max(2, Math.min(s.width - S - 2, x)), y: Math.max(2, r.y), w: S, h: H }, s, o);
    // 1.0.309: over everything, always (never under a window) - 1.0.351: focus mode: under the blur with its app (unless its app is in focus)
    // 1.0.405: under the floating windows with its app (a window over the pinned apps covers their circles too)
    // 1.0.412: brought out from its corner (or hovered): over EVERY window - a full screen app beside the pinned apps too
    setStyle(b, "z-index", b.hasAttribute("data-show") || b.__vosHover || badgeHeld === id ? "2147483000" : focusSet.size && !focusSet.has(id) && !focusLeave.has(id) ? "998" : cover && !coverBeside() ? "2147483000" : isFront ? "1951" : PIN_BADGE_Z);
  }
  addEventListener("pointerdown", e => {                          // 1.0.249: the circle is a handle - pressed, its app moves as if held itself
    const b = e.button === 0 ? e.target?.closest?.("#webpage-stack > .vos-pin-badge") : null, id = b?.dataset.for;
    if (!id || mission || lpOn() || !pip.includes(id) || e.target.closest(".vos-pin-ctl")) return;   // (its buttons: a click)
    const el = targetOf(pageOf(id)); if (!el) return;
    badgeHeld = id; b.removeAttribute("data-drag"); b.setAttribute("data-held", ""); b.removeAttribute("data-show");   // 1.0.292: held: it stays in sight and goes with its app (1.0.315: only the circle - its buttons away)
    badgeFollow(b, id);
    const up = ev => { if (ev.pointerId !== e.pointerId) return; badgeHeld = null; b.removeAttribute("data-held"); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true); setTimeout(render, 0);
      const fat = e.pointerType === "touch" || e.pointerType === "pen";
      if (ev.type === "pointerup" && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < (fat ? 12 : 5) && ev.timeStamp - e.timeStamp < 500) badgeTap(id, b, ev, fat); };   // 1.0.397: a tap, not a drag
    addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
    pipGesture(e, el, id, "move");
  }, true);
  var badgeHeld = null;
  /* 1.0.397: A PINNED APP'S CIRCLE TAPPED (a finger has no hover): its buttons come out and stay a few seconds (or until you
     tap elsewhere); tapped twice: the app in focus (as a double click) */
  let badgeTapAt = null, badgeTapT = 0;
  function badgeTap(id, b, ev, fat) {
    const lt = badgeTapAt; badgeTapAt = { id, t: ev.timeStamp };
    clearTimeout(badgeTapT);
    if (lt && lt.id === id && ev.timeStamp - lt.t < 500) { badgeTapAt = null; b.removeAttribute("data-show"); return toggleFocus(splitFocus.get(id) || id); }
    setTimeout(() => {
      if (!b.isConnected || badgeHeld || !pip.includes(id)) return;
      if (pinShown && pinShown !== b) pinShown.removeAttribute("data-show");
      clearInterval(pinShowT); pinShown = b; b.setAttribute("data-show", "");
      const off = () => { b.removeAttribute("data-show"); if (pinShown === b) pinShown = null; removeEventListener("pointerdown", away, true); };
      const away = e2 => { if (!b.contains(e2.target)) off(); };
      const later = () => { badgeTapT = setTimeout(() => { if (!fat && b.matches(":hover")) return later(); off(); }, fat ? 5000 : 2500); };
      addEventListener("pointerdown", away, true); later();
    }, 40);
  }
  /* 1.0.319: A PINNED APP MOVED - by its circle, its body or an edge: its circle stays in sight at its corner, going with it
     (where it is drawn this moment, its look while dragged included), its buttons rolled away (their own way out); let go,
     it is placed again - on the other side, it comes out from behind its app there; on the desktop, it goes in behind it */
  function badgeFollow(b, id) {
    if (b.__vosFollow) return; b.__vosFollow = true;
    const el = targetOf(pageOf(id)); if (!el) { b.__vosFollow = false; return; }
    b.setAttribute("data-held", ""); b.removeAttribute("data-show");
    b.style.translate = ""; const base = b.getBoundingClientRect();
    const S = 24, G = 6;
    const follow = () => {
      if (b.__gone) { b.__vosFollow = false; return; }               // (going into its window: from where it is)
      if (!b.isConnected || !(pipDrag?.id === id || badgeHeld === id)) {
        b.__vosFollow = false; b.removeAttribute("data-held"); b.style.translate = ""; setTimeout(render, 0); return; }
      const r = el.getBoundingClientRect(), side = pipDrag?.id === id && pipDrag.side ? pipDrag.side : (pipCorner.get(id) || "bl")[1];
      const x = side === "r" ? r.left - S - G : r.right + G;
      b.style.translate = `${Math.round(x - base.left)}px ${Math.round(r.top - base.top)}px`;
      requestAnimationFrame(follow);
    };
    requestAnimationFrame(follow);
  }
  let pcHold = null;
  addEventListener("pointerdown", e => {                          // 1.0.270: its grey one held: light <-> dark
    const g = e.button === 0 && e.target?.closest?.("#webpage-stack > .vos-pin-badge .vos-pc-gray"); if (!g) return;
    const id = g.closest(".vos-pin-badge").dataset.for; clearTimeout(pcHold?.t);
    pcHold = { id, done: false, t: setTimeout(() => { pcHold.done = true; const pg = pageOf(id); if (pg) act("res", pg); }, BTN_HOLD) };   // (1.0.349: held - its page size)
  }, true);
  addEventListener("pointerup", () => { if (pcHold && !pcHold.done) { clearTimeout(pcHold.t); pcHold = null; } }, true);
  addEventListener("click", e => {                                // 1.0.265: the pinned app's own buttons
    const btn = e.target?.closest?.("#webpage-stack > .vos-pin-badge .vos-pc"); if (!btn) return;
    e.preventDefault(); e.stopPropagation();
    if (pcHold?.done) { pcHold = null; return; }                    // (it was held)
    const id = btn.closest(".vos-pin-badge").dataset.for, pg = pageOf(id);
    if (!pg || !pip.includes(id)) return;
    if (btn.dataset.pc === "close") act("close", pg);
    else if (btn.dataset.pc === "unpin") holdAct("minimize", id);      // back to its window (as the yellow button did)
    else toggleDark(id);                                             // 1.0.349: the grey one clicked - light <-> dark (held: its page size)
  }, true);
  /* 1.0.273: one window's look on its own - its site's OWN light design (Vivaldi dark) or its own dark design (Vivaldi
     light), never a recolouring. In that window's page only: the site's style rules made for the other look are switched
     off and the ones for this look on, its <meta name="color-scheme"> and the page's own "which do you prefer?" question
     (matchMedia) answer this look. It runs as each of its pages starts, so the site is drawn that way from the first moment. */
  function vosLookPage(target, on, live) {
    var W = window, D = document, st = W.__vosLook || (W.__vosLook = { saved: [], added: [], disabled: [], attrs: [], done: new WeakSet(), obs: null, t: 0, target: null });
    function undo() {
      st.saved.forEach(function (x) { try { x[0].mediaText = x[1]; } catch (e) {} }); st.saved = [];
      st.added.forEach(function (n) { n.remove(); }); st.added = [];
      st.disabled.forEach(function (sh) { try { sh.disabled = false; } catch (e) {} }); st.disabled = [];
      st.attrs.forEach(function (x) { x[0].setAttribute(x[1], x[2]); }); st.attrs = [];
      st.done = new WeakSet(); if (st.obs) { st.obs.disconnect(); st.obs = null; }
      var s0 = D.getElementById("vos-look"); if (s0) s0.remove();
      var f0 = D.getElementById("vos-look-flip"); if (f0) f0.remove();
      if (st.imgObs) { st.imgObs.disconnect(); st.imgObs = null; } st.flip = false;
      st.target = null;
    }
    if (!on) { undo(); return "off"; }
    if (st.target && st.target !== target) undo();
    st.target = target;
    var other = target === "light" ? "dark" : "light";
    var reO = new RegExp("\\(\\s*prefers-color-scheme\\s*:\\s*" + other + "\\s*\\)", "gi"), reT = new RegExp("\\(\\s*prefers-color-scheme\\s*:\\s*" + target + "\\s*\\)", "gi");
    var fix = function (t) { return t.replace(reO, "(max-width: 0px)").replace(reT, "(min-width: 0px)"); };   // never / always
    var has = function (t) { return /prefers-color-scheme/i.test(t || ""); };
    if (!D.getElementById("vos-look")) { var cs = D.createElement("style"); cs.id = "vos-look"; cs.textContent = ":root{color-scheme:" + target + " !important}"; (D.head || D.documentElement).appendChild(cs); }
    if (!live && !W.__vosMM) {                                        // the page's own scripts ask too (their answer: this look; 1.0.276: only without the page-start file)
      W.__vosMM = 1;
      var sc = D.createElement("script");
      sc.textContent = "(function(){if(window.__vosMMp)return;window.__vosMMp=1;var o=window.matchMedia;window.matchMedia=function(q){q=String(q).replace(/\\(\\s*prefers-color-scheme\\s*:\\s*" + other + "\\s*\\)/gi,'(max-width: 0px)').replace(/\\(\\s*prefers-color-scheme\\s*:\\s*" + target + "\\s*\\)/gi,'(min-width: 0px)');return o.call(window,q);};})();";
      (D.head || D.documentElement).appendChild(sc); sc.remove();
    }
    function fixMedia(ml) { try { var t = ml.mediaText; if (has(t)) { st.saved.push([ml, t]); ml.mediaText = fix(t); } } catch (e) {} }
    function walk(rules) { for (var i = 0; i < rules.length; i++) { var r = rules[i]; if (r.media) fixMedia(r.media); if (r.styleSheet) sheet(r.styleSheet); if (r.cssRules) walk(r.cssRules); } }
    function far(sh) {                                                // another site's style sheet: read again, the same changes, in its place
      if (!sh.href || sh.disabled) return;
      fetch(sh.href, { credentials: "omit" }).then(function (r) { return r.ok ? r.text() : null; }).then(function (txt) {
        if (!txt || !has(txt) || st.target !== target) return;
        txt = txt.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, function (m, q, u) { if (/^(data:|https?:|\/\/|#|blob:)/i.test(u)) return m; try { return 'url("' + new URL(u, sh.href).href + '")'; } catch (e) { return m; } });
        var s = D.createElement("style"); s.textContent = fix(txt); var own = sh.ownerNode;
        if (own && own.parentNode) own.parentNode.insertBefore(s, own.nextSibling); else (D.head || D.documentElement).appendChild(s);
        st.added.push(s); if (s.sheet) st.done.add(s.sheet); sh.disabled = true; st.disabled.push(sh);
      }).catch(function () {});
    }
    function sheet(sh) { if (!sh || st.done.has(sh)) return; st.done.add(sh); try { if (sh.media) fixMedia(sh.media); walk(sh.cssRules); } catch (e) { far(sh); } }
    function pass() {
      for (var i = 0; i < D.styleSheets.length; i++) sheet(D.styleSheets[i]);
      var els = D.querySelectorAll("link[media],style[media],source[media],meta[name='color-scheme']");
      for (var j = 0; j < els.length; j++) {
        var e = els[j], at = e.tagName === "META" ? "content" : "media", v = e.getAttribute(at) || "";
        if (e.__vosLook) continue;
        if (at === "content") { e.__vosLook = 1; st.attrs.push([e, at, v]); e.setAttribute(at, target); }
        else if (has(v)) { e.__vosLook = 1; st.attrs.push([e, at, v]); e.setAttribute(at, fix(v)); }
      }
    }
    pass();
    // 1.0.274: a site that does not change with it (its look picked by its own script): its colours turned over instead,
    // every picture (and a site's background picture) turned back once - never twice
    function lum() {
      var e = D.elementFromPoint(Math.round(innerWidth / 2), Math.round(innerHeight / 2));
      for (; e; e = e.parentElement) { var c = (getComputedStyle(e).backgroundColor.match(/[\d.]+/g) || []).map(Number);
        if (c.length >= 3 && (c.length < 4 || c[3] > 0.5)) return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
      var b = D.body && (getComputedStyle(D.body).backgroundColor.match(/[\d.]+/g) || []).map(Number);
      return b && b.length >= 3 && (b.length < 4 || b[3] > 0.5) ? 0.2126 * b[0] + 0.7152 * b[1] + 0.0722 * b[2] : 255;
    }
    function flipOn() {
      if (st.flip || st.target !== target) return; st.flip = true;
      var M = "img,video,canvas,iframe,embed,object,svg image,[data-vos-img]";
      var f = D.createElement("style"); f.id = "vos-look-flip";
      f.textContent = "html{filter:invert(1) hue-rotate(180deg) !important} :is(" + M + "):not(:is(" + M + ") *){filter:invert(1) hue-rotate(180deg) !important} :is(" + M + ") :is(" + M + "){filter:none !important}";
      (D.head || D.documentElement).appendChild(f);
      var tint = function (v) { return v && v !== "none" && v.indexOf("url(") < 0 && !/rgba?\([^)]*,\s*0\)$/.test(v) ? v : null; };
      var coloured = function (svg) {                               // 1.0.275: an icon with colours of its own (a logo): 2+ colours, not just the text's
        var cols = {}, n = 0, txt = getComputedStyle(svg).color, parts = svg.querySelectorAll("path,circle,rect,polygon,ellipse,g,use,line,polyline");
        for (var k = 0; k < parts.length && k < 60; k++) { var cs = getComputedStyle(parts[k]); [tint(cs.fill), tint(cs.stroke)].forEach(function (c) { if (c && c !== txt && c !== "rgb(0, 0, 0)" && c !== "rgb(255, 255, 255)" && !cols[c]) { cols[c] = 1; n++; } }); }
        return n >= 2;
      };
      var mark = function () { var all = D.querySelectorAll("*"); for (var i = 0; i < all.length && i < 6000; i++) { var el = all[i]; if (el.hasAttribute("data-vos-img") || el.__vosSeen) continue;
        if (el.tagName === "svg" || el.tagName === "SVG") { el.__vosSeen = 1; if (coloured(el)) el.setAttribute("data-vos-img", ""); continue; }
        var bg = getComputedStyle(el).backgroundImage; if (bg && bg.indexOf("url(") >= 0) el.setAttribute("data-vos-img", ""); } };
      mark();
      var tt = 0; st.imgObs = new MutationObserver(function () { if (tt) return; tt = setTimeout(function () { tt = 0; if (st.flip) mark(); }, 400); });
      st.imgObs.observe(D.documentElement, { childList: true, subtree: true });
    }
    function check() { if (!st.target || st.flip || !D.body) return; var L = lum(); if (target === "light" ? L < 110 : L > 150) flipOn(); }
    // 1.0.276: no colour flip any more - only the site's own design for that look (check() kept unused)
    if (!st.obs) {                                                   // what the page adds later (and the sheets still loading)
      st.obs = new MutationObserver(function () { if (st.t) return; st.t = setTimeout(function () { st.t = 0; if (st.target) pass(); }, 250); });
      st.obs.observe(D.documentElement, { childList: true, subtree: true });
      D.addEventListener("DOMContentLoaded", pass); W.addEventListener("load", pass);
    }
    return "on " + target;
  }
  const lookWins = new Map();                                         // window id -> "light" | "dark"
  const lookCode = (target, on) => "(" + vosLookPage.toString() + ")(" + JSON.stringify(target) + "," + !!on + "," + !!lookLive + ")";
  /* 1.0.276: the page-start file (installed beside the mod) runs first in every page, in the page's own world. A tab's look
     is told to it here: the site's own "the look changed" signal goes to the page, so script-themed apps (GitHub, Outlook,
     Teams, ChatGPT) redraw in their own design at once - no reload, nothing lost. Without the file: as before. */
  let lookLive = false;
  (async () => {
    const S = chrome.scripting; if (!S?.registerContentScripts) return;
    const file = "custom-vivaldi-os-page-look.js";
    try {
      const has = await S.getRegisteredContentScripts({ ids: ["vos-look"] }).catch(() => []);
      if (!has.length) await S.registerContentScripts([{ id: "vos-look", matches: ["<all_urls>"], js: [file], runAt: "document_start", world: "MAIN", allFrames: true, persistAcrossSessions: true }]);
      // 1.0.425: the same file on the extension's side of each page too - there it only tells Bento of a click (a window behind comes up)
      const hasC = await S.getRegisteredContentScripts({ ids: ["vos-click"] }).catch(() => []);
      // 1.0.518: made again at each start (one kept from an older copy could be stale, and a click in a page behind then did nothing)
      if (hasC.length) await S.unregisterContentScripts({ ids: ["vos-click"] }).catch(() => {});
      await S.registerContentScripts([{ id: "vos-click", matches: ["<all_urls>"], js: [file], runAt: "document_start", world: "ISOLATED", allFrames: true, persistAcrossSessions: true }]).catch(e => console.warn("Bento OS: click in a page", e));
      lookLive = true;
      // 1.0.303: pages Vivaldi restored before the page-start script was in place (right after a start) get it: one in a
      // window with a look of its own is opened again once (its app picks its look as it starts); any other gets it loaded in
      const fill = () => chrome.tabs.query({}, tabs => { for (const t of tabs || []) {
        if (!/^https?:/.test(t.url || "") || t.discarded) continue;
        chrome.scripting.executeScript({ target: { tabId: t.id, allFrames: true }, world: "ISOLATED", files: [file] }).catch(() => {});   // 1.0.425: its click messages (pages open before the start; once per page - it checks itself)
        chrome.scripting.executeScript({ target: { tabId: t.id }, world: "MAIN", func: () => !!window.__vosLookSet }).then(r => {
          if (!r || !r[0] || r[0].result !== false) return;
          const w = winOf(String(t.id)) || String(t.id);
          if (lookWins.has(w) && performance.now() < 120000) { chrome.tabs.reload(t.id, {}, () => void chrome.runtime.lastError); return; }
          chrome.scripting.executeScript({ target: { tabId: t.id, allFrames: true }, world: "MAIN", files: ["custom-vivaldi-os-page-look.js"] }).catch(() => {});
        }).catch(() => {});
      } });
      fill(); setTimeout(fill, 20000);
      for (const w of lookWins.keys()) for (const wv of webviewsOf(w)) wv.__vosLookAt = null;   // (told again, now live)
      for (const w of lookWins.keys()) if (floating.has(w)) lookSync(w);
    } catch (e) { lookLive = false; }
  })();
  const tabOfWv = wv => Number(wv.closest?.(".webpageview[data-id]")?.dataset.id) || null;
  function lookTell(wv, target, now) {                              // the page itself: its answer, and the signal
    const tabId = tabOfWv(wv); if (!lookLive || !tabId) return;
    const again = () => { if (!target || (wv.__vosLookTry = (wv.__vosLookTry || 0) + 1) > 20) return; if ((wv.__vosLookAt ?? "") === target) wv.__vosLookAt = null; };   // 1.0.298: not heard (a page still being restored after a start): told again on the next beat
    try { chrome.scripting.executeScript({ target: { tabId, allFrames: true }, world: "MAIN", injectImmediately: !!now, func: (t, q) => window.__vosLookSet ? window.__vosLookSet(t, q) : "none", args: [target || null, !!now] })
      .then(r => {
        if (r && r[0] && r[0].result === "none" && target && !wv.__vosLookReload) { wv.__vosLookReload = true; try { chrome.tabs.reload(tabId, {}, () => void chrome.runtime.lastError); } catch (e) {} return; }
        if (r && r[0] && r[0].result === "none" && target && !wv.__vosLookLoad) {   // 1.0.303: the page has no page-start script (it loaded before it, or without it): load it in, then tell it
          wv.__vosLookLoad = true;
          return chrome.scripting.executeScript({ target: { tabId, allFrames: true }, world: "MAIN", files: ["custom-vivaldi-os-page-look.js"] })
            .then(() => chrome.scripting.executeScript({ target: { tabId, allFrames: true }, world: "MAIN", func: (t) => window.__vosLookSet ? window.__vosLookSet(t) : "none", args: [target] }))
            .then(r2 => { wv.__vosLookLoad = false; if (!r2 || !r2[0] || r2[0].result === "none") setTimeout(again, 0); else wv.__vosLookTry = 0; })
            .catch(() => { wv.__vosLookLoad = false; setTimeout(again, 0); });
        }
        if (r && r[0] && /\|late$/.test(r[0].result || "") && target && !wv.__vosLookReload) {   // 1.0.303: its script came late (the app had already picked its look): opened again once, so it starts in this look
          wv.__vosLookReload = true; try { chrome.tabs.reload(tabId, {}, () => void chrome.runtime.lastError); } catch (e) {} return; }
        if (!r || !r[0] || r[0].result === "none" || r[0].result == null) setTimeout(again, 0); else wv.__vosLookTry = 0; }).catch(() => setTimeout(again, 0)); } catch (e) {}
  }
  function lookApply(wv, target) {
    if (!wv.__vosLookHook) {                                         // each new page in it: at its very start
      wv.__vosLookHook = true;
      wv.addEventListener("loadcommit", e => {
        if (!e.isTopLevel || !wv.__vosLookAt) return;
        lookTell(wv, wv.__vosLookAt, true);                          // (a new site in it: told as it starts)
        try { wv.executeScript({ code: lookCode(wv.__vosLookAt, true), runAt: "document_start" }, () => void chrome.runtime.lastError); } catch (err) {}
      });
    }
    lookTell(wv, target);
    try { wv.executeScript({ code: lookCode(target || "light", !!target) }, () => void chrome.runtime.lastError); } catch (e) {}   // the page open now: at once
    wv.__vosLookAt = target || "";
  }
  function lookSync(id) {                                              // 1.0.347: each pane its own app's look (a split: each app keeps its own)
    for (const wv of webviewsOf(id)) { const pid = wv.closest(".webpageview[data-id]")?.dataset.id || id, t = lookWins.get(pid) || ""; if ((wv.__vosLookAt ?? "") !== t) lookApply(wv, t); }
  }
  const lookPane = w => groupFloat.has(w) ? (splitFocus.get(w) || w) : w;   // (a split: the app in front)
  /* 1.0.361: an app's look = what its page really shows (read from the page), else its own look, else Vivaldi's - its circle,
     its tab's circle, its buttons and pinned circle all follow the page as it is */
  const vivLook = () => browserEl()?.classList.contains("theme-dark") ? "dark" : "light";
  /* 1.0.408: VIVALDI'S OWN PAGES (Settings, Notes, Mail...) ARE ALWAYS IN BENTO'S LOOK: Vivaldi draws them with its theme, so they
     are never given a look of their own - the page under them follows the Mac's light/dark, not Bento's (a dark Mac with Bento
     in Light: Settings was read as dark and half-recoloured - a dark page with Light's dark text, a white gear on a white circle) */
  const vivPage = id => { const pg = pageOf(String(id)); return !!pg && pg.classList.contains("webpageview") && pg.classList.contains("internal"); };   // (1.0.410: the page itself marked "internal" - every page holds an empty .internal-page, so 1.0.408 took every app for Settings: the dark button did nothing)
  const appTone = id => { const k = String(id); if (vivPage(k)) return vivLook(); const t = pageOf(k)?.dataset.vosTone; return t === "dark" || t === "light" ? t : (lookWins.get(k) || vivLook()); };
  /* 1.0.429: A TITLE BAR IS ITS APPEARANCE'S - dark in Dark, light in Light (or the look you gave that app), from its first
     frame: never read from the page, so it never changes while a page loads (it started light and faded to dark) */
  const barLook = id => vivPage(id) ? vivLook() : (lookWins.get(String(id)) || vivLook());
  const appToneAttr = id => { if (vivPage(id)) return ""; const t = appTone(id); return t !== vivLook() || lookWins.has(String(id)) ? t : ""; };
  const splitTone = ids => { let l = 0, d = 0; for (const i of ids) appTone(i) === "light" ? l++ : d++; return l !== d ? (l > d ? "light" : "dark") : appTone(ids[0]); };   // 1.0.363: most of its apps (a tie: its first) - not the one in front or under the pointer
  const lookOfWin = w => { if (w == null) return ""; const mem = groupFloat.has(w) ? membersOf(pageOf(w)) : []; return mem.length > 1 ? splitTone(mem) : appToneAttr(lookPane(w)); };
  function fullPage(id) { const pg = pageOf(id); return !!pg && !floating.has(id) && !isTiled(pg) && !isStart(pg); }   // (1.0.324: a page full screen)
  function toggleDark(win) {                                          // (the grey button held)
    const pg0 = pageOf(win), splitFull = !!pg0 && isTiled(pg0) && membersOf(pg0).every(m => !floating.has(m) && !winOf(m));   // 1.0.357: a split full screen too
    if (!floating.has(win) && !fullPage(win) && !splitFull) return;
    if (!(pg0 && isTiled(pg0)) && vivPage(lookPane(win))) return;     // 1.0.408: Vivaldi's own page (Settings) - always Bento's look
    const pane = lookPane(win), pg = pageOf(win);                       // 1.0.353: a split - every app in it changes together (by the one in front)
    const all = pg && isTiled(pg) ? membersOf(pg) : [], panes = all.length > 1 ? all : [pane];
    const viv = browserEl()?.classList.contains("theme-dark") ? "dark" : "light", now = panes.length > 1 ? splitTone(panes) : appTone(pane), next = now === "dark" ? "light" : "dark";   // (1.0.363: what it shows - a split: as a whole)
    for (const p of panes) lookWins.set(p, next);   // 1.0.367: always told its look - "no look of its own" left a script-themed app (Claude, Calendar) as it was: switched, yet still light   // 1.0.317: always the other look than the one it shows (a saved look equal to Vivaldi's no longer makes a hold do nothing)
    for (const p of panes) { const pg = pageOf(p); if (pg) { pg.dataset.vosTone = next; pg.__vosToneHold = { t: next, until: Date.now() + 3000 }; const wv = pg.querySelector("webview"); if (wv) { toneRead.delete(wv); wv.__vosToneN = 0; setTimeout(() => readTone(pg), 700); } } }   // 1.0.361: its page will show that look (read again to confirm)
    lookSync(win); for (const p of panes) { if (p !== win) lookSync(p); persist(p); } if (!panes.includes(win) && floating.has(win)) persist(win); render();
    circlesSync(); requestAnimationFrame(circlesSync); setTimeout(circlesSync, 300);   // (1.0.358: every icon's circle in the same moment - the buttons' too)
  }
  (window.vosBeat || (f => setInterval(f, 2500)))(() => { if (!lookWins.size) return; for (const w of floating) lookSync(w); for (const k of lookWins.keys()) { const pg = pageOf(k); if (fullPage(k) || (pg && isTiled(pg) && !winOf(k))) lookSync(k); } });   // (1.0.347: a split full screen too)   // (a pane added to it, a restart)
  { let themeWas = null;                                              // 1.0.275: Vivaldi changed light <-> dark: every window follows it again
    let themeT = 0;
    const themeCheck = () => { clearTimeout(themeT); themeT = setTimeout(themeSettled, 1200); };   // 1.0.299: only a change that stays (not Vivaldi loading its theme)
    const themeSettled = () => {
      const b = browserEl(); if (!b) return;
      const now = b.classList.contains("theme-dark");
      if (performance.now() < 15000) { themeWas = now; return; }    // (starting: its look as it was saved, kept)
      if (themeWas !== null && now !== themeWas && lookWins.size) {
        const ws = [...lookWins.keys()]; lookWins.clear();
        for (const w of ws) { if (floating.has(w)) lookSync(w); persist(w); }
        render();
      }
      themeWas = now;
    };
    const watchTheme = () => { const b = browserEl(); if (!b) return setTimeout(watchTheme, 800); themeSettled(); new MutationObserver(themeCheck).observe(b, { attributes: true, attributeFilter: ["class"] }); };
    watchTheme(); }
  function pinBadgesSweep() { for (const [id, b] of pinBadges) if (!pip.includes(id) || !floating.has(id) || awayWs(id) || minimized.has(id)) badgeGone(b, id); }
  function badgeGone(b, id) {                                        // 1.0.301: a pinned app's circle, no longer needed: it goes into its window
    if (pinBadges.get(id) === b) pinBadges.delete(id);
    if (awayWs(id)) return b.remove();                               // 1.0.405 perf: its desktop left - gone at once (unseen: no box read mid-redraw, no travel)
    if (b.__gone) return; b.__gone = true; b.style.pointerEvents = "none";
    const el = targetOf(pageOf(id));                                 // 1.0.312: it travels into its window - wherever the window is as it goes (still growing back)
    if (!el || !b.isConnected || b.__vosIn == null || awayWs(id)) { b.remove(); return; }
    // 1.0.316: ITS OWN ENTRANCE, REVERSED - its buttons go first (their own way out: they pop away, the pill rolls up into it),
    // then the circle slides back behind its window and fades (the same 30px, scale and 0.32s it came out with, backwards)
    // 1.0.405 perf: from what is known - its side, its window's z-order - not from boxes read (this runs mid-redraw, after
    // the windows were placed: each read laid out the whole interface; Mission Control opening paid it for every pinned app)
    const zw = parseInt(el.style.getPropertyValue("z-index"), 10);
    b.style.setProperty("z-index", String(Number.isFinite(zw) ? Math.max(0, zw - 1) : 1), "important");
    const had = b.hasAttribute("data-show");                         // (its buttons still out: they go first)
    b.removeAttribute("data-show"); b.removeAttribute("data-bare"); b.removeAttribute("data-in"); b.removeAttribute("data-held");
    const dir = b.__vosIn === "r" ? 1 : -1;                          // (toward its window, behind it: a right-side app's circle is on its left)
    b.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateX(${dir * 30}px) scale(0.85)` }],
      { duration: 240, delay: had ? 150 : 0, easing: "cubic-bezier(0.5, 0, 0.75, 0)", fill: "both" }   /* (1.0.332: every way out's curve) - 1.0.401 perf: x0.75 (320 / delay 200 -> 240 / 150) */).finished.catch(() => {}).then(() => b.remove());
    setTimeout(() => b.remove(), 900);
  }
  const removeChrome = el => $$(":scope > .ft-titlebar, :scope > .ft-resize, :scope > .vos-pin-badge", el).forEach(e => e.remove());

  /* resize only from outside: an invisible frame around the window, a few px
     wide, so the edges never fight with the title bar or the tile strips */
  const RING = 6;
  const frames = new Map();                          // window id -> its resize frame
  function frameFor(id, el) {
    let f = frames.get(id);
    if (!f) {
      f = document.createElement("div");
      f.className = "ft-frame";
      f.dataset.ftFor = id;
      HANDLES.forEach(c => {
        const h = document.createElement("div");
        h.className = `ft-resize ft-${c}`;
        h.dataset.edge = c;
        f.appendChild(h);
      });
      const g = document.createElement("div");      // the outside grab strip (a split with no title bar)
      g.className = "ft-grab";
      f.appendChild(g);
      frames.set(id, f);
    }
    if (f.parentElement !== el.parentElement) el.parentElement.appendChild(f);
    return f;
  }
  /* a floating split with its title bar hidden: the strip that moves it sits
     OUTSIDE, just above the window (GRAB px), and the top resize edge lies
     beyond that strip: from the outside in - resize, move, the window */
  const GRAB = 0;                                     // (the grab is inside now: a long pill at the top centre)
  function placeFrame(id, el, r, s, o) {
    const f = frameFor(id, el);
    const g = false;   // 1.0.396: a split has its title bar now - no grabber above it
    if (f.hasAttribute("data-ft-grab") !== g) f.toggleAttribute("data-ft-grab", g);
    place(f, { x: r.x - RING, y: r.y - RING, w: r.w + 2 * RING, h: r.h + 2 * RING }, s, o);
    setStyle(f, "z-index", el.style.getPropertyValue("z-index") || "100");
  }

  /* inside a floating split the scale is per page: each page has its own
     scale button on a small frosted corner (top right). The window's three
     buttons (top edge) stay as they were, for the whole split. */
  const INNER_HTML = `<button class="ft-light ft-gray ft-res" data-act="page-res" title="This page's scale"></button>`;
  const innerSwept = new WeakSet();                 // 1.0.403 perf: each page swept once (nothing makes these any more), not on every redraw
  function ensureInner(pages) {                     // 1.0.269: none any more - the scale button is with the traffic lights
    for (const page of pages) { if (innerSwept.has(page)) continue; innerSwept.add(page); for (const box of $$(":scope > .ft-inner", page)) box.remove(); }
  }
  function ensureLights(pages) {                    // hover lights on every page
    ensureInner(pages);
    for (const page of pages) {
      if (page.lastElementChild?.classList.contains("ft-lights") || $(":scope > .ft-lights", page)) continue;
      const box = document.createElement("div");
      box.className = "ft-lights";
      box.innerHTML = LIGHTS_HTML;
      page.appendChild(box);
    }
  }

  /* ---------------- state → DOM (only what changed) ---------------- */
  function forget(id) {
    const was = floating.has(id);
    if (was && floorsOn !== false) { const f = floorOfW(id), p = pageOf(id); for (const m of groupFloat.has(id) && p ? membersOf(p) : [String(id)]) floorFull.set(String(m), f); }   // (beta) full screen: on the floor it was on
    if (was) appPlaceSave(id);                                      // 1.0.413: its app opens here next time
    if (zoomOf[id]) { webviewsOf(id).forEach(wv => setWebZoom(wv, 1)); delete zoomOf[id]; }
    floating.delete(id); minimized.delete(id); minKind.delete(id); origin.delete(id); titles.delete(id);
    groupFloat.delete(id);
    persist(id);                                                    // also clears an old saved window
  }
  function floatNow(id, page) {
    if (panelTabs.has(String(id))) return;                          // a side panel's page stays in its panel
    origin.set(id, { tiled: isTiled(page), group: isTiled(page) ? groupOf(page) : "" });
    noTitle.add(id);                                              // floating windows never show a title bar
    if (!floorOf.has(String(id))) { const f = wsOfTab.has(String(id)) ? floorOfDesk(wsOfTab.get(String(id))) : curFloor(); if (f) floorOf.set(String(id), f); }   // a new window: on the floor you are on
    floating.add(id); minimized.delete(id); raise(id);
    floorFull.delete(String(id)); for (const m of groupFloat.has(id) && page ? membersOf(page) : []) floorFull.delete(m);
    persist(id);
  }

  /* the floating split window moves from page `from` to page `to` (same split) */
  function passWindow(from, to) {
    floating.add(to); groupFloat.add(to); minimized.delete(to);
    frac[to] = { ...(frac[from] || pxFrac(from)) };
    if (noTitle.has(from)) noTitle.add(to);
    if (floorOf.has(from)) floorOf.set(to, floorOf.get(from));
    origin.set(to, { tiled: true, group: groupOf(pageOf(to)) });
    zOrder = zOrder.filter(z => z !== to);
    const i = zOrder.indexOf(from);
    i >= 0 ? zOrder.splice(i + 1, 0, to) : zOrder.push(to);
    persist(to);
  }
  const pxFrac = id => { pxRect(id); return frac[id]; };

  /* 1.0.413: AN APP REOPENS AS IT WAS - a window's place and size are remembered for its app (its site) when it closes,
     and the app's next window opens there, at that size (another window of it already there: the next one steps down
     and right, as new windows do). Pinned apps and splits keep their own ways. */
  function appKey(id) {
    const u = tabUrl.get(String(id)) || pageOf(id)?.querySelector("webview")?.getAttribute("src") || "";
    try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.hostname.replace(/^www\./, "") : x.protocol + (x.hostname || x.pathname.split("/")[0]); } catch (e) { return ""; }
  }
  function appPlaceSave(id) {
    const f = frac[id], k = appKey(id);
    if (!f || !k || pip.includes(id) || groupFloat.has(id) || !(f.w > 0.05 && f.h > 0.05)) return;
    const r4 = v => Math.round(v * 10000) / 10000;
    appPlaces.delete(k); appPlaces.set(k, { x: r4(f.x), y: r4(f.y), w: r4(f.w), h: r4(f.h) });
    while (appPlaces.size > 300) appPlaces.delete(appPlaces.keys().next().value);   // (the 300 apps used last)
    vstore.set("vivaldiOsAppPlaces", JSON.stringify([...appPlaces]));
  }
  function appPlaceFor(id) {
    const m = appPlaces.get(appKey(id)); if (!m) return null;
    const f = { ...m }, at = o => o !== id && frac[o] && Math.abs(frac[o].x - f.x) < 0.01 && Math.abs(frac[o].y - f.y) < 0.01;
    for (let i = 0; i < 6 && [...floating].some(at); i++) { f.x += 0.025; f.y += 0.03; }
    return f;
  }

  /* a page's own controls inside a floating split */
  const pageZoom = {};                              // page id -> its own scale (else the window's)
  function scaleLabel(host, z) {
    const old = host.querySelector(":scope > .ft-res-label");
    if (old) old.remove();
    const label = document.createElement("div");
    label.className = "ft-zoom-label ft-res-label";
    label.textContent = Math.round(z * 100) + "%";
    host.appendChild(label);
    label.animate([{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }],
                  { duration: 1100, easing: "ease-out", fill: "forwards" }).finished.catch(() => {}).then(() => label.remove()) && setTimeout(() => label.remove(), 2500);
  }
  function pageAct(what, page) {
    const id = page.dataset.id, w = winOf(id);
    if (what === "res") {                           // only this page's scale
      const steps = SCALE_STEPS, now = pageZoom[id] ?? zoomOf[w] ?? 1;
      const i = steps.findIndex(z => Math.abs(z - now) < 0.02);
      const z = steps[(i + 1) % steps.length] ?? 1;
      pageZoom[id] = z;
      $$("webview", page).forEach(wv => setWebZoom(wv, z));
      if (w && pip.includes(w)) syncZooms();                         // in the corner: 70% of that
      scaleLabel(page, z);
      return;
    }
    if (!w || !groupFloat.has(w)) return act(what, page);         // not in a floating split: as usual
    if (what === "zoom") {                                          // out of the split: its own window
      const r = page.getBoundingClientRect();
      tileToDesktop({ id, src: w }, r.left + r.width / 2, r.top + 30);
      return;
    }
    if (w === id) {                                                 // the split's window passes to another page
      const heir = membersOf(page).find(m => m !== id && pageOf(m) && !minimized.has(m));
      if (heir) {
        passWindow(id, heir);
        groupFloat.delete(id); floating.delete(id); zOrder = zOrder.filter(z => z !== id);
        persist(id);
        render();
      }
    }
    return act(what, page);                                         // close / minimize only this page
  }

  /* 1.0.426: A PANE'S OWN BUTTONS, INSIDE ITS SPLIT - a click on a pane's grabber (the strip at its top) shows them under it.
     They act inside that window only:
       red     closes that pane's app
       yellow  minimizes it into its icon on the window's title bar, which acts as its tab (a click there: back in its place)
       gray    its light / dark look - held: its page size (as the window's gray one, for this pane only)
       green   gives it the whole window (the others wait as tabs on the title bar); again: the split as it was
     Vivaldi's split is never changed: the panes left just take the room. */
  const paneSolo = new Map();                       // pane id -> the panes put away when it took the whole window
  const paneAts = new Map();                        // a split's panes -> where each one is with none minimized (0..1)
  let paneCtl = null, paneCtlT = 0, paneWas = false, paneTabGone = 0;
  chrome.tabs?.onRemoved?.addListener(() => { paneTabGone = Date.now(); });
  function paneHeir(id) {                           // the pane that stands for a split whose pane `id` is minimized
    const on = membersOf(pageOf(id)).filter(m => !paneMin.has(m)), f = splitFocus.get(winOf(id));
    return on.includes(f) ? f : on[0] || null;
  }
  function panePlaces(panes, W, H, X = 0, Y = 0) {  // the title bar's columns: each app's own, also while panes are minimized
    const key = panes.map(x => x.id).sort().join(","), gone = panes.some(x => paneMin.has(x.id));
    if (!gone) { paneAts.set(key, new Map(panes.map(x => [x.id, [(x.r.left - X) / W, (x.r.top - Y) / H, x.r.width / W, x.r.height / H]]))); return; }
    const at = paneAts.get(key), n = panes.length;
    panes.forEach((x, i) => {
      const [l, t, w, h] = at?.get(x.id) || [i / n, 0, 1 / n, 1];
      x.r = { left: X + l * W, top: Y + t * H, width: w * W, height: h * H, right: X + (l + w) * W };
    });
  }
  function paneSync() {                             // every redraw: which tiles are away, which boxes their room goes to
    if (!paneMin.size && !paneWas) return;
    const act = activePage()?.dataset.id, off = new Set(), fill = new Map(), roots = new Set();
    for (const [id, at] of [...paneMin]) {
      const pg = pageOf(id);
      if (act === id && Date.now() - paneTabGone < 1200 && paneHeir(id)) { paneMin.set(id, Date.now()); setTimeout(() => activate(id), 0); continue; }   // a closed tab's neighbour, chosen by Vivaldi, not by you: it stays away
      if (act === id && Date.now() - at > 1200) { paneMin.delete(id); continue; }   // chosen some other way (Ctrl+Tab...): back
      if (!pg || !isTiled(pg)) {                                     // closed, or out of its split (one only not drawn - another desktop: kept)
        const g = splitOfTab.get(id);
        if (tilingRead && (!g || [...splitOfTab.values()].filter(v => v === g).length < 2)) paneMin.delete(id);
        continue;
      }
      const r = rootOf(pg); if (r) roots.add(r);
    }
    for (const root of roots) {
      const all = $$(".webpageview[data-id]", root).map(p => p.dataset.id);
      if (all.every(m => paneMin.has(m))) paneMin.delete(all.sort((a, b) => paneMin.get(b) - paneMin.get(a))[0]);   // never an empty window
      for (const box of [root, ...$$(".tiled:not(.webpageview)", root)]) {
        const tiles = [...box.children].filter(c => c.classList.contains("tile"));
        const away = tiles.filter(t => { const p = $$(".webpageview[data-id]", t); return p.length && p.every(x => paneMin.has(x.dataset.id)); });
        if (away.length && away.length === tiles.length) {            // all of it away (the tile around it goes): its inside stays as it is
          for (const t of away) if (t.hasAttribute("data-vos-pane-off")) off.add(t);
          if (box.hasAttribute("data-vos-pane-fill")) fill.set(box, box.getAttribute("data-vos-pane-fill"));
          continue;
        }
        if (!away.length) continue;
        away.forEach(t => off.add(t));
        fill.set(box, /\d|auto/.test(box.style.gridTemplateColumns) ? "row" : "column");
      }
    }
    const boxes = [...off].filter(t => !t.hasAttribute("data-vos-pane-off")).map(t => [t, t.offsetLeft, t.offsetTop, t.offsetWidth, t.offsetHeight]);   // a tile that goes away keeps its box: its page is not laid out again, going or coming back
    for (const [t, ...b] of boxes) ["l", "t", "w", "h"].forEach((k, i) => t.style.setProperty("--vos-pane-" + k, b[i] + "px"));
    for (const o of $$("#webpage-stack .tile[data-vos-pane-off]")) if (!off.has(o)) o.removeAttribute("data-vos-pane-off");
    for (const t of off) if (!t.hasAttribute("data-vos-pane-off")) t.setAttribute("data-vos-pane-off", "");
    for (const o of $$("#webpage-stack [data-vos-pane-fill]")) if (!fill.has(o)) o.removeAttribute("data-vos-pane-fill");
    for (const [o, v] of fill) if (o.getAttribute("data-vos-pane-fill") !== v) o.setAttribute("data-vos-pane-fill", v);
    for (const p of $$("#webpage-stack .webpageview[data-vos-pane-off]")) if (isTiled(p) || !paneMin.has(p.dataset.id)) p.removeAttribute("data-vos-pane-off");
    paneWas = paneMin.size > 0;
  }
  /* THE MOTION (1.0.426): only the pages move, never their tiles - so whatever measures the split meanwhile (its title bar)
     reads where things ARE, not where they are passing. A pane that changes size is laid out at the LARGER of its two sizes
     while its edge uncovers or covers it: nothing stretches, no hole opens beside it, and its page is laid out once -
     at the start if it grows (under the pane leaving), at the end if it shrinks. */
  const CLIP = ["t", "r", "b", "l"].map(k => "--vos-pc" + k);
  for (const name of [...CLIP, "--vos-pcq", "--vos-pcqt"]) try { CSS.registerProperty({ name, syntax: "<length>", inherits: false, initialValue: "0px" }); } catch (e) {}
  const paneMoving = new Map();                     // page -> what puts it back at rest
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let paneTurn = 0;
  function paneSeen(p) {                            // what is seen of a page now, also in the middle of a move
    const r = p.getBoundingClientRect(); if (!paneMoving.has(p)) return { x: r.left, y: r.top, w: r.width, h: r.height };
    const c = getComputedStyle(p), k = r.width / (p.offsetWidth || r.width), [t, rt, b, l] = CLIP.map(n => (parseFloat(c.getPropertyValue(n)) || 0) * k);
    return { x: r.left + l, y: r.top + t, w: r.width - l - rt, h: r.height - t - b };
  }
  function paneIcon(id) {                           // its icon on the title bar (full screen: in the bar that comes down, or its tab)
    const q = `.vos-st-app[data-id="${CSS.escape(id)}"] > i`;
    for (const e of [rootOf(pageOf(id))?.querySelector(":scope > .ft-titlebar " + q), document.querySelector(".vos-fsbar[data-on] " + q), document.getElementById("tab-" + id)?.querySelector(".favicon, .site-icon"), document.getElementById("tab-" + id)]) {
      const r = e?.getBoundingClientRect(); if (r?.width) return { e, x: r.left, y: r.top, w: r.width, h: r.height };
    }
    return null;
  }
  /* o.out / o.in: panes flying into / out of their icons; o.under: panes simply covered until the end; o.over: the pane on top */
  function paneMove(root, mutate, o = {}) {
    const turn = ++paneTurn, pages = $$(".webpageview[data-id]", root), was = new Map(), tops = new Map(pages.map(p => [p, parseFloat(getComputedStyle(p).borderTopLeftRadius) || 0]));
    for (const p of pages) if (!paneMin.has(p.dataset.id) || paneMoving.has(p)) was.set(p.dataset.id, paneSeen(p));
    const fade0 = new Map(pages.filter(p => paneMoving.has(p)).map(p => [p.dataset.id, Number(getComputedStyle(p).opacity)]));
    for (const p of pages) paneMoving.get(p)?.();
    mutate();
    paneSync(); stripSync(root);
    if (calm.matches) { o.done?.(); render(); return; }
    const chain = p => { const l = []; for (let t = tileOf(p); t && root.contains(t); t = t.parentElement.closest(".tile")) l.push(t); return l; };
    const k = root.getBoundingClientRect().width / (root.offsetWidth || 1) || 1, jobs = [];
    for (const p of pages) {                                         // read...
      const id = p.dataset.id, t = tileOf(p); if (!t) continue;
      const b = t.getBoundingClientRect(), L = { x: b.left, y: b.top, w: b.width, h: b.height };
      const kind = o.out?.includes(id) ? "out" : o.in?.includes(id) ? "in" : o.under?.includes(id) ? "under" : paneMin.has(id) ? "" : "stay";
      if (kind) jobs.push({ p, id, L, kind, F: was.get(id), tiles: kind === "stay" ? (o.over === id ? chain(p) : []) : chain(p), ic: kind === "out" || kind === "in" ? paneIcon(id) : null, q: parseFloat(getComputedStyle(p).borderBottomLeftRadius) || 0, qt: parseFloat(getComputedStyle(p).borderTopLeftRadius) || 0 });
    }
    const ends = [];
    for (const { p, id, L, kind, F, tiles, ic, q, qt } of jobs) {         // ...then write
      const lift = kind === "under" ? "under" : tiles.length ? "over" : "";
      if (lift) for (const t of tiles) t.setAttribute("data-vos-pane-lift", lift);
      const anims = []; let held = false;
      const rest = () => {
        if (paneMoving.get(p) !== rest) return;
        paneMoving.delete(p);
        for (const a of anims) a.cancel();
        for (const t of tiles) t.removeAttribute("data-vos-pane-lift");
        for (const n of ["width", "height", "clip-path", "will-change", "transform-origin"]) p.style.removeProperty(n);
      };
      const go = (frames, t) => { const a = p.animate(frames, { fill: "both", ...t }); anims.push(a); return a; };
      const clip = (t, r, b, l, rad, radT = rad) => ({ "--vos-pct": t + "px", "--vos-pcr": r + "px", "--vos-pcb": b + "px", "--vos-pcl": l + "px", "--vos-pcq": rad + "px", "--vos-pcqt": radT + "px" });   // (its top corners: square under the title bar)
      if (kind === "under") { paneMoving.set(p, rest); ends.push(rest); continue; }
      const W = L.w / k, H = L.h / k;
      if (kind === "stay") {
        if (!F || (Math.abs(F.x - L.x) < 1 && Math.abs(F.y - L.y) < 1 && Math.abs(F.w - L.w) < 1 && Math.abs(F.h - L.h) < 1)) { if (lift) { paneMoving.set(p, rest); ends.push(rest); } continue; }
        const fw = F.w / k, fh = F.h / k, hw = Math.max(fw, W), hh = Math.max(fh, H);
        if (hw > W + 0.5) p.style.setProperty("width", hw + "px", "important");
        if (hh > H + 0.5) p.style.setProperty("height", hh + "px", "important");
        go([{ transform: `translate(${(F.x - L.x) / k}px, ${(F.y - L.y) / k}px)`, ...clip(0, hw - fw, hh - fh, 0, q, tops.get(p)) }, { transform: "translate(0px, 0px)", ...clip(0, hw - W, hh - H, 0, q, qt) }],
           o.over !== id && (fw > W + 1 || fh > H + 1) ? { duration: SPR_GROW.duration, easing: "cubic-bezier(0.75, 0, 0.25, 1)" } : SPR_GROW);   // (it gives its room up a little after the pane that comes takes it: no hole between them)
      } else {
        /* into its icon: it closes to a square on the way (an icon's shape), and the icon takes it */
        const m = Math.min(W, H), cx = (W - m) / 2, s = ic ? Math.max(0.02, ic.w / k / m) : 0.3;
        const at = ic ? { transform: `translate(${(ic.x - L.x) / k - cx * s}px, ${(ic.y - L.y) / k}px) scale(${s})` } : { transform: `translate(${W * 0.35}px, ${H * 0.35}px) scale(0.3)` };
        const small = { ...at, ...clip(0, cx, H - m, cx, m * 0.24) };
        const full = F && kind === "out" || F && fade0.has(id)         // (turned around half way: from where it is)
          ? { transform: `translate(${(F.x - L.x) / k}px, ${(F.y - L.y) / k}px) scale(${F.w / L.w || 1})`, ...clip(0, 0, 0, 0, q, qt) } : null;
        const home = { transform: "translate(0px, 0px) scale(1)", ...clip(0, 0, 0, 0, q, qt) };
        if (kind === "out") {
          go([full || home, small], { duration: 270, easing: "cubic-bezier(0.45, 0, 0.6, 0.6)" });
          go([{ opacity: fade0.get(id) ?? 1 }, { opacity: 1, offset: 0.72 }, { opacity: 0 }], { duration: 270, easing: "linear" });
          if (ic?.e) ic.e.animate([{ scale: "1" }, { scale: "0.82", offset: 0.3 }, { scale: "1.12", offset: 0.65 }, { scale: "1" }], { duration: 300, delay: 225, easing: "ease-out" });
        } else {
          go([full || small, home], SPR_GROW);
          go([{ opacity: fade0.get(id) ?? 0 }, { opacity: 1 }], { duration: 70, easing: "linear" });
        }
      }
      p.style.setProperty("clip-path", "inset(var(--vos-pct) var(--vos-pcr) var(--vos-pcb) var(--vos-pcl) round var(--vos-pcqt) var(--vos-pcqt) var(--vos-pcq) var(--vos-pcq))", "important");
      p.style.setProperty("transform-origin", "0 0", "important");
      p.style.setProperty("will-change", "transform", "important");
      paneMoving.set(p, rest); ends.push(rest);
    }
    /* the tab switch (Vivaldi redraws its whole toolbar for it) waits for the end: nothing heavy while things move */
    setTimeout(() => { for (const e of ends) e(); if (turn === paneTurn) { o.done?.(); render(); } }, SPR_GROW.duration + 12);
  }
  const paneFront = (w, id, act0) => () => { const now = activePage()?.dataset.id; if (id && (now === act0 || paneMin.has(now))) activate(id); };   // (you chose another one meanwhile: left alone)
  function paneHide(ids, how = "out") {
    const root = rootOf(pageOf(ids[0])), act0 = activePage()?.dataset.id; if (!root) return;
    const on = membersOf(pageOf(ids[0])).find(m => !paneMin.has(m) && !ids.includes(m));
    paneMove(root, () => { for (const id of ids) paneMin.set(id, Date.now()); }, { [how]: ids, over: how === "under" ? on : null, done: paneFront(null, paneHeir(ids[0]) && !ids.includes(paneHeir(ids[0])) ? paneHeir(ids[0]) : on, act0) });
  }
  function paneShow(ids, front, how = "in") {
    ids = ids.filter(id => paneMin.has(id));
    if (!ids.length) return;
    const root = rootOf(pageOf(ids[0])), act0 = activePage()?.dataset.id, w = winOf(ids[0]), to = front || ids[ids.length - 1];
    if (w && floating.has(w) && (minimized.has(w) || zOrder[zOrder.length - 1] !== w)) { raise(w); activate(membersOf(pageOf(ids[0])).find(m => !paneMin.has(m)) || to); render(); }
    if (!root) { for (const id of ids) paneMin.delete(id); activate(to); return render(); }
    paneMove(root, () => { for (const id of ids) paneMin.delete(id); }, { [how]: ids, over: how === "none" ? front : null, done: paneFront(w, to, act0) });
  }
  function paneLook(page) {                         // this pane's app alone: light <-> dark (toggleDark changes the whole split)
    const id = page.dataset.id; if (vivPage(id)) return;
    const next = appTone(id) === "dark" ? "light" : "dark", wv = page.querySelector("webview");
    lookWins.set(id, next); page.dataset.vosTone = next; page.__vosToneHold = { t: next, until: Date.now() + 3000 };
    if (wv) { toneRead.delete(wv); wv.__vosToneN = 0; setTimeout(() => readTone(page), 700); }
    lookSync(winOf(id) || id); persist(id); render();
    circlesSync(); requestAnimationFrame(circlesSync); setTimeout(circlesSync, 300);
  }
  function paneDo(what, page) {
    const id = page.dataset.id, mem = membersOf(page), on = mem.filter(m => m !== id && !paneMin.has(m)), root = rootOf(page);
    paneCtlHide();
    const last = () => mem.filter(m => m !== id).sort((a, b) => paneMin.get(b) - paneMin.get(a))[0];
    if (what === "close") {
      const el = tileOf(page), t0 = Date.now(), back = on.length ? null : last();
      paneMove(root, () => { paneMin.set(id, Date.now()); if (back) paneMin.delete(back); }, { under: [id], in: back ? [back] : [] });   // the others take its room as it goes
      pageAct("close", page);
      (function free() {                            // Vivaldi gives the closed pane's tile to the next one: it must not keep the closing animation's end
        if (Date.now() - t0 > 6000 || !el) return;
        if (pageOf(id)) return setTimeout(free, 30);
        if (el.isConnected) { stopAnims(el); render(); }
      })();
      return;
    }
    if (what === "minimize") {
      if (on.length) return paneHide([id]);
      const back = last(), act0 = activePage()?.dataset.id;          // alone in the window: the last one put away takes its place
      if (back) paneMove(root, () => { paneMin.set(id, Date.now()); paneMin.delete(back); }, { out: [id], in: [], done: paneFront(null, back, act0) });
      return;
    }
    if (on.length) { paneSolo.set(id, on); return paneHide(on, "under"); }   // the whole window: it grows over the others
    const was = (paneSolo.get(id) || []).filter(m => paneMin.has(m)); paneSolo.delete(id);
    paneShow(was.length ? was : mem.filter(m => paneMin.has(m)), id, "none");   // the split as it was: it draws back off them
  }
  function paneCtlHide() {
    clearTimeout(paneCtlT);
    const c = paneCtl; paneCtl = null;
    if (c) { c.style.setProperty("left", c.offsetLeft + "px", "important");   // (their pane may change size: they go where they were)
 c.setAttribute("data-out", ""); setTimeout(() => c.remove(), 170); }
  }
  function paneCtlToggle(page) {
    const same = paneCtl?.parentElement === page;
    paneCtlHide();
    if (same || !isTiled(page)) return;
    const alone = membersOf(page).every(m => m === page.dataset.id || paneMin.has(m));
    const c = paneCtl = document.createElement("div");
    c.className = "vos-pane-ctl";
    c.innerHTML = `<button data-pa="close" title="Close this app"></button><button data-pa="minimize" title="Minimize into the title bar"></button><button data-pa="full"${alone ? " data-back" : ""} title="${alone ? "Back to the split" : "Fill this window"}"></button>${vivPage(page.dataset.id) ? "" : `<button data-pa="look" title="Light / dark - hold: page size"></button>`}`;
    let holdT = 0, held = false;
    c.addEventListener("pointerdown", e => { held = false; clearTimeout(holdT); if (e.button === 0 && e.target.closest('[data-pa="look"]')) holdT = setTimeout(() => { held = true; pageAct("res", page); }, BTN_HOLD); });
    for (const t of ["pointerup", "pointercancel", "pointerleave"]) c.addEventListener(t, () => clearTimeout(holdT));
    c.addEventListener("click", e => { const b = e.target.closest("button"); e.preventDefault(); e.stopPropagation(); if (!b) return; if (b.dataset.pa !== "look") return paneDo(b.dataset.pa, page); if (!held) paneLook(page); held = false; });   // (the gray one: they stay, to change it back)
    const later = ms => { clearTimeout(paneCtlT); paneCtlT = setTimeout(() => { if (paneCtl === c) paneCtlHide(); }, ms); };
    c.addEventListener("pointerenter", () => clearTimeout(paneCtlT));
    c.addEventListener("pointerleave", e => later(e.pointerType === "mouse" ? 900 : 4000));
    page.appendChild(c);
    later(4000);
  }
  addEventListener("pointerdown", e => { if (paneCtl && !e.target.closest?.(".vos-pane-ctl, .mosaic-tile")) paneCtlHide(); }, true);
  addEventListener("keydown", e => { if (paneCtl && e.key === "Escape") paneCtlHide(); }, true);
  /* 1.0.427: STRAIGHT INTO THE SPLIT - an app that opens into a split (a link's new tab, a pane dropped on another window) is never
     seen as a window of its own first: unseen until Vivaldi has it in the split, then the pane beside it draws back and it is there */
  const joining = new Map();                        // tab id -> { w: the window it joins, off: shows it again }
  function joinHide(id, w) {
    if (joining.has(id)) return;
    const s = document.createElement("style"), k = CSS.escape(id);
    s.textContent = `#browser#browser#browser#browser #webpage-stack .webpageview[data-id="${k}"], #browser .ft-frame[data-ft-for="${k}"] { opacity: 0 !important; pointer-events: none !important; }`;
    document.head.appendChild(s);
    const t = setTimeout(() => joinShow(id), 6000);                  // (never left unseen)
    joining.set(id, { w, off: () => { clearTimeout(t); s.remove(); } });
  }
  function joinShow(id) { const j = joining.get(id); if (j) { joining.delete(id); j.off(); } }
  const joinPhoto = id => new Promise(done => {     // the app it opens beside: Vivaldi moves its page into the new split, empty for a moment
    const cap = vivaldi?.thumbnails?.captureTab, r = pageOf(id)?.querySelector("webview")?.getBoundingClientRect();
    if (!cap || !r || r.width < 40) return done(null);
    const k = Math.min(2, devicePixelRatio || 1), W = Math.round(Math.min(2200, r.width * k)), H = Math.round(W * r.height / r.width);
    const got = d => { void chrome.runtime.lastError; const url = typeof d === "string" ? d : d?.image || d?.dataUrl || ""; done(url ? { url, w: r.width, h: r.height } : null); };
    setTimeout(() => done(null), 120);
    try { const q = cap.call(vivaldi.thumbnails, Number(id), { encodeFormat: "jpg", encodeQuality: 90, fullPage: false, width: W, height: H }, got); if (q && typeof q.then === "function") q.then(got, () => done(null)); } catch (e) { done(null); }
  });
  function joinLand(id, ref, was) {                      // Vivaldi has just put it in: before anything is painted
    const rp = pageOf(ref), np = pageOf(id);
    if (was.tone && rp && !rp.dataset.vosTone) rp.dataset.vosTone = was.tone;   // (a new element: the look it had, not a light title bar until its page is read)
    if (was.tone && np && !np.dataset.vosTone) np.dataset.vosTone = was.tone;
    if (was.photo && rp) {
      const c = document.createElement("div"); c.className = "vos-join-photo";
      c.style.setProperty("background", `url("${was.photo.url}") 0 0 / ${was.photo.w}px ${was.photo.h}px no-repeat`, "important");
      rp.appendChild(c);
      setTimeout(() => c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, fill: "forwards" }), 260);
      setTimeout(() => c.remove(), 420);
    }
    render();                                                        // the split has its window's place at once
    const root = rootOf(pageOf(id));
    if (root?.hasAttribute("data-ft-float") && pageOf(ref) && rootOf(pageOf(ref)) === root) {
      paneTabGone = 0; paneMin.set(id, Date.now()); paneSync();      // as it was: the others in all of the room...
      paneMove(root, () => paneMin.delete(id), { over: ref });       // ...and the one it opens beside draws back off it
    }
    for (const t of root?.querySelector(":scope > .ft-titlebar")?.getAnimations({ subtree: true }) || []) if (t instanceof CSSTransition) t.finish();   // (its new title bar: in its look at once)
    joinShow(id);
  }
  async function joinInto(id, w, side, pane) {
    joinHide(id, w);
    const ref = pane || w, one = !isTiled(pageOf(ref)), was = { tone: pageOf(ref)?.dataset.vosTone || "", photo: one ? await joinPhoto(ref) : null };
    const landed = new Promise(done => {
      const look = () => { if (!isTiled(pageOf(id))) return; mo.disconnect(); clearTimeout(t); joinLand(id, ref, was); done(); };
      const mo = new MutationObserver(look), t = setTimeout(() => { mo.disconnect(); done(); }, 4000);
      mo.observe(stack(), { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
    });
    let ok = false;
    for (let k = 0; k < 8 && !ok && !isTiled(pageOf(id)); k++) { ok = await splitInto(id, w, side, pane); if (!ok) await new Promise(r => setTimeout(r, k < 4 ? 40 : 300)); }
    if (ok || isTiled(pageOf(id))) await landed;
    joinShow(id);
  }

  /* a tab/tile dropped onto window `target`: once Vivaldi has merged them, the
     target window holds the split and keeps its place */
  function applyDrop(prevGroup) {
    const d = dropInfo;
    if (!d) return;
    if (Date.now() - d.t > 5000) { dropInfo = null; return; }
    const tp = pageOf(d.target), dp = d.dragged != null ? pageOf(d.dragged) : null;
    if (!tp || !isTiled(tp)) return;                                // not merged yet
    if (dp && (!isTiled(dp) || rootOf(tp) !== rootOf(dp))) {
      if (d.kind !== "unknown") return;                             // not merged yet
      d.dragged = null; d.src = null;                               // our guess of the dragged tab was wrong
    }
    dropInfo = null;
    if (d.src && d.dragged && d.src !== d.target && d.src === d.dragged && groupFloat.has(d.src)) {
      // the dragged tile held its old split window: the tiles left behind keep it
      const rest = (prevGroup.get(d.src) || "").split(",").filter(m => m && m !== d.src && pageOf(m));
      const heir = rest.find(m => isTiled(pageOf(m)) && rootOf(pageOf(m)) !== rootOf(tp));
      if (heir) passWindow(d.src, heir);
      else for (const m of rest) frac[m] = { ...frac[d.src] };   // one tile left: it floats right there
    }
    for (const m of membersOf(tp)) if (m !== d.target && floating.has(m)) { forget(m); inSplit.add(m); }
    floating.add(d.target); groupFloat.add(d.target); minimized.delete(d.target);
    origin.set(d.target, { tiled: true, group: groupOf(tp) });
    raise(d.target);
    persist(d.target);
  }

  function reconcile() {
    for (const id of [...floatOnLoad]) {            // every new site starts floating
      if (Date.now() - (floatOnLoadAt.get(id) || 0) > 20000) {     // never became a site
        floatOnLoad.delete(id); floatOnLoadAt.delete(id); siteReady.delete(id); sawStart.delete(id);
        continue;
      }
      const page = pageOf(id);
      if (!page) continue;
      if (isStart(page)) { sawStart.add(id); continue; }
      // ready: its site is known (it really went somewhere: a Start Page tab that only went
      // to the background - another desktop's first tab when an app opens - is not a window)
      if (!siteReady.has(id)) continue;
      floatOnLoad.delete(id); floatOnLoadAt.delete(id); siteReady.delete(id); sawStart.delete(id);
      if (isTiled(page) || floating.has(id)) continue;
      floatNow(id, page);
      if (!joining.has(id)) requestAnimationFrame(() => popIn(targetOf(pageOf(id))));   // (1.0.427: not one on its way into a split)
    }
    const prevGroup = lastGroup;
    applyDrop(prevGroup);
    // split tiles: remember them; when the split is untiled they become floating windows again
    for (const p of $$("#webpage-stack .webpageview.tiled[data-id]")) {
      if (!floating.has(p.dataset.id)) inSplit.add(p.dataset.id);
    }
    let splitN = null;                                             // 1.0.404 perf: split id -> how many tabs it has, counted once (a scan of every tab per page before)
    for (const id of [...inSplit]) {
      const page = pageOf(id);
      if (!page || isTiled(page)) continue;                       // still in a split (or not loaded)
      if (tilingRead && splitOfTab.get(id)) {
        if (!splitN) { splitN = new Map(); for (const v of splitOfTab.values()) if (v) splitN.set(v, (splitN.get(v) || 0) + 1); }
        if ((splitN.get(splitOfTab.get(id)) || 0) >= 2) continue;   // Vivaldi's own tab data: still in its split (only not drawn - another desktop, a swipe): not a window of its own
      }
      inSplit.delete(id);
      if (floating.has(id) || isStart(page)) continue;
      { const was = (prevGroup.get(id) || "").split(",").filter(Boolean);   // 1.0.435: the last pane of a FULL-SCREEN split (the others closed):
        if (was.length > 1 && !was.some(m => floating.has(m) || groupFloat.has(m) || minimized.has(m)) && was.every(m => m === id || !pageOf(m))) { queueRender(); continue; } }   // it stays full screen
      minKind.delete(id);
      { const was = (prevGroup.get(id) || "").split(",").filter(Boolean), sw = was.find(m => m !== id && (groupFloat.has(m) || floating.has(m)));   // (beta) out of a split: on that split's floor
        if (sw != null) { const f = floorOf.get(sw); if (f) floorOf.set(id, f); else floorOf.delete(id); } else if (was.length > 1) floorOf.delete(id); }
      floatNow(id, page);                                          // also clears a minimized tile
      if (!joining.has(id)) requestAnimationFrame(() => popIn(targetOf(pageOf(id))));   // (1.0.427: not one on its way into a split)
    }
    for (const id of new Set([...floating, ...minimized])) {
      const page = pageOf(id);
      if (!page) { if (!floating.has(id)) minimized.delete(id); continue; } // not loaded yet / gone
      const tiledNow = isTiled(page), o = origin.get(id);
      if (!tiledNow && !groupFloat.has(id) && isStart(page)) {     // the desktop is never a window:
        forget(id); continue;                                      // a window that went to the Start Page
      }                                                            // becomes the full desktop
      if (floating.has(id)) {
        if (groupFloat.has(id)) {                                   // a floating split
          // after a restart Vivaldi tiles the pages again a little later: while
          // its own tab data still lists this tab in a split, keep the window
          if (!tiledNow && (!tilingRead || splitOfTab.get(id))) continue;
          if (!tiledNow) {
            groupFloat.delete(id); origin.set(id, { tiled: false, group: "" }); persist(id);
            // the rest of the split stays a floating window
            const prev = (prevGroup.get(id) || "").split(",").filter(m => m && m !== id);
            const prevSet = new Set(prev);
            // only a tile that stayed with the rest of this split (not one that moved elsewhere)
            const heir = prev.find(m => {
              const pg = pageOf(m);
              return pg && isTiled(pg) && !winOf(m) && membersOf(pg).every(x => prevSet.has(x));
            });
            if (heir) passWindow(id, heir);
          }
          continue;                                                 // its split may grow or shrink
        }
        if (!o) origin.set(id, { tiled: tiledNow, group: tiledNow ? groupOf(page) : "" });
        else if (!o.tiled && tiledNow) {                            // a floating window became a split
          const others = membersOf(page).filter(m => m !== id);
          const rivals = others.filter(m => floating.has(m) && !groupFloat.has(m) && origin.get(m) && !origin.get(m).tiled);
          if (rivals.length) {
            const all = [id, ...rivals];
            const lo = lastOver && Date.now() - lastOver.t < 8000 && all.includes(lastOver.id) ? lastOver.id : null;
            const keeper = lo || all.reduce((a, b) => zOrder.indexOf(b) > zOrder.indexOf(a) ? b : a);
            if (keeper !== id) { forget(id); inSplit.add(id); continue; }
            lastOver = null;
          }
          if (others.some(m => groupFloat.has(m) && floating.has(m))) { forget(id); inSplit.add(id); continue; } // into a floating split
          const counts = {};
          for (const m of others) { const g = prevGroup.get(m); if (g) counts[g] = (counts[g] || 0) + 1; }
          const joined = Object.values(counts).some(n => n >= 2);  // it joined a split that already existed
          if (joined || !onDesktop) { forget(id); inSplit.add(id); continue; } // a full-size split
          groupFloat.add(id);                                       // a site was dropped onto it:
          origin.set(id, { tiled: true, group: groupOf(page) });    // the window holds the split now
          persist(id);
          continue;
        }
        else if (o.tiled && tiledNow && groupOf(page) !== o.group) { forget(id); inSplit.add(id); continue; }
        else if (o.tiled && !tiledNow) origin.set(id, { tiled: false, group: "" });
      } else if (!tiledNow && minKind.get(id) === "tile") {
        minimized.delete(id); minKind.delete(id);   // a minimized split tile that left its split
      }
    }
    zOrder = zOrder.filter(id => floating.has(id));
    lastGroup = new Map();
    for (const p of $$("#webpage-stack .webpageview.tiled[data-id]")) lastGroup.set(p.dataset.id, groupOf(p));
  }

  let marked = new Map();                           // element -> { attr: value } from the last render
  let lastSiteTab = null;
  function render() { try { queued = false; } catch (e) {} hitGen++; const t = performance.now(), pc0 = pageCache, sc0 = splitIdsCache; pipSideCache = new Map(); originCache = new Map(); pageCache = new Map(); splitIdsCache = new Map(); const pic0 = picCache; picCache = new Map(); try { return renderNow(); } finally { pipSideCache = null; originCache = null; pageCache = pc0; splitIdsCache = sc0; picCache = pic0; perf.render[0]++; perf.render[1] += performance.now() - t; } }   // (1.0.403 perf: pageCache - one lookup per page per redraw)
  let focusTry = { id: null, at: 0 };                 // the last window brought up because the keyboard focus was in it
  const parked = new Map();                          // 1.0.405 perf: window id -> { key, el } - another desktop's window, written once (see renderNow)
  const holdPlace = new Map();                       // 1.0.405 perf: id -> the box it keeps while it glides scaled (see glideScaled)
  function renderNow() {
    let tm = performance.now();                      // (QA: where a redraw's time goes - Q.perf.sec)
    const lap = k => { const n = performance.now(); perf.sec[k] = (perf.sec[k] || 0) + n - tm; tm = n; };
    stackRect();                                     // 1.0.401 perf: the page area measured first - before this redraw's own writes (data-ft-focus...) dirty the style
    lap("stackRect");
    if (picCache) for (const w of floating) if (!awayWs(w)) {        // 1.0.405 perf: this desktop's icons read now, before any write (see appPic)
      appPic(w);
      if (groupFloat.has(w)) { const f = splitFocus.get(w); if (f) appPic(f); for (const m of membersOf(pageOf(w))) appPic(m); }
    }
    lap("icons");
    reconcile();
    lap("reconcile");
    bentoForDesk();
    focusForDesk();
    lap("deskState");
    {                                                // the selected tile of a floating split
      const a0 = pendingActive ?? activePage()?.dataset.id, w0 = winOf(a0);
      if (w0 && groupFloat.has(w0) && pageOf(a0)) splitFocus.set(w0, String(a0));
    }
    if (focusSet.size) {                             // windows that left drop out; the chosen tab joins
      for (const f of [...focusSet]) if (!floating.has(f) || minimized.has(f) || awayWs(f)) focusSet.delete(f);   // (gone to another desktop: out of this one's focus)
      const aid = activePage()?.dataset.id, aw = winOf(aid);
      if (Date.now() < focusQuietUntil) focusSeenWin = aw;           // just arrived on this desktop: its front window is not a choice
      else if (focusSet.size && aid && !pendingActive && aw !== focusSeenWin) {   // another tab was chosen (keyboard)
        focusSeenWin = aw;
        if (aw && floating.has(aw) && !minimized.has(aw)) focusSet.add(aw);
        else focusSet.clear();                       // the Start Page or a full-size page: focus ends
      }
    }
    browserEl()?.toggleAttribute("data-ft-focus", focusSet.size > 0);
    const b = browserEl(), s = stackRect();          // (1.0.401 perf: the box kept from the top of this redraw - no new layout here)
    if (!b) return;
    watchStack();

    const want = new Map();
    const mark = (el, attr, val = "") => {
      if (!el) return;
      if (!want.has(el)) want.set(el, {});
      want.get(el)[attr] = val;
    };

    const front0 = topWindow(null), front = joining.get(front0)?.w ?? front0;   // (1.0.427: one on its way into a window: that window stays the front one)
    if (cover && (!floating.has(cover) || minimized.has(cover) || (front !== cover && !pip.includes(front)))) cover = null;   // another window came up: full view ends (1.0.405: a pinned app clicked: it stays)
    for (const p of [...pip]) if (!floating.has(p)) pipOff(p);   // (closed. One not drawn yet - a restart loads it a moment later - or on another desktop keeps its place)
    if (cover) coverWas = cover;
    else if (coverWas) { coverWas = null; coverTill = Date.now() + 450; setTimeout(queueRender, 470); }   // it glides back first
    b.toggleAttribute("data-ft-cover", (!!cover && !coverBeside()) || Date.now() < coverTill);   // (before anything is measured: the page area stops clipping)
    { // the keyboard focus never stays in a window behind the front one: a click in it is
      // then always heard (it focuses the page) and brings that window to the front
      const aw = document.activeElement?.closest?.("[data-ft-float]");
      // (not a window of another desktop - the one just left keeps the focus a moment -, not while sliding or in Mission
      // Control, and one try per window: it never turns into a loop of redraws)
      if (aw && front && aw.dataset.ftFloat !== front && !aw.hasAttribute("data-ft-away") && !awayWs(aw.dataset.ftFloat) && !swiping && !sw && !mission &&
          !(focusTry.id === aw.dataset.ftFloat && Date.now() - focusTry.at < 1000)) setTimeout(() => {
        const w = document.activeElement?.closest?.("[data-ft-float]");
        if (!w || w.dataset.ftFloat === topWindow(null) || w.hasAttribute("data-ft-pip") || awayWs(w.dataset.ftFloat)) return;
        const wid = w.dataset.ftFloat, inner = document.activeElement?.closest?.(".webpageview[data-id]")?.dataset.id;
        focusTry = { id: wid, at: Date.now() };
        const hovered = (hover && Date.now() - hover.t < 1500 && (hover.id === wid || winOf(hover.id) === wid)) ||
                        (window.__ftQuietTint != null && (window.__ftQuietTint === wid || winOf(window.__ftQuietTint) === wid));
        if (hovered && Date.now() - clickInAt > 400) return unfocusPage();   // only hovered: the focus goes back (the next click is heard)
        const fr = topWindow(null);                                  // the front one came AFTER the focus went there (a new tab - also one
        if (fr && (raisedAt.get(fr) || 0) > focusInAt && Date.now() - clickInAt > 400) return unfocusPage();   // opened in the background): it stays in front; the focus goes
        raise(wid); activate(groupFloat.has(wid) && inner ? inner : wid); render();   // a click in it (its focus event comes a moment later): it comes up
      }, 0);
    }
    lap("focusCover");
    paneSync();                                                      // 1.0.426: panes minimized in their split
    const windows = [];
    for (const id of new Set([...floating, ...minimized])) {
      const page = pageOf(id), el = targetOf(page);
      if (!el) continue;
      if (isTiled(page) && el.classList.contains("tile")) { mark(el.parentElement, "data-ft-parent"); mark(siblingOf(el), "data-ft-sibling"); }
      if (minimized.has(id)) { mark(el, "data-ft-min", id); continue; }
      mark(el, "data-ft-float", id);
      const vs = vSplit(id);
      if (vs) for (const mp of vs.pages) if (mp !== el) {                  // a split not drawn: its other panes are this window too
        mark(mp, "data-ft-float", id); mark(mp, "data-vos-vsplit", id);
        if (noTitle.has(id)) mark(mp, "data-ft-notitle");               // (no title bar room on any pane: no band at its top)
        if (awayWs(id)) mark(mp, "data-ft-away");
        floorMark(mark, mp, id);
        for (let p = mp.parentElement; p && p.id !== "webpage-stack"; p = p.parentElement) mark(p, "data-ft-chain");
      }
      if (vs) mark(el, "data-vos-vsplit", id);
      if (id === front) mark(el, "data-ft-front");
      if (noTitle.has(id) || cover === id) mark(el, "data-ft-notitle");   // full view: its title bar moves the Vivaldi window
      if (cover === id && !coverBeside()) mark(el, "data-ft-cover");   // (beside pinned apps: a window, not over the whole Vivaldi window)
      if (pip.includes(id)) mark(el, "data-ft-pip");
      if (bareWins.has(id)) { mark(el, "data-vos-bare"); if (vs) for (const mp of vs.pages) if (mp !== el) mark(mp, "data-vos-bare"); }   // 1.0.405: no title bar
      if (!(parked.get(id)?.el === el && awayWs(id))) { stripSync(el); if (vs) for (const mp of vs.pages) if (mp !== el) stripSync(mp); }   // 1.0.384: its title strip   (1.0.405 perf: not for a parked one - unseen)
      if (awayWs(id)) mark(el, "data-ft-away");                     // another workspace: not on this desktop
      floorMark(mark, el, id);                                        // (beta) another floor: behind, or out of sight
      if (vs && floorsOn !== false) floorSplitOrigin(id, el, vs);    // (its panes step back as one)
      if (focusSet.has(id)) mark(el, "data-ft-focused");
      for (let p = el.parentElement; p && p.id !== "webpage-stack"; p = p.parentElement) mark(p, "data-ft-chain");
      windows.push({ id, el });
    }
    // a full-screen page stays where it is, under the floating windows, when one of them
    // is chosen from the tab bar (the desktop / Home / its own desktop gone: not any more)
    {
      const a0 = pendingActive ?? activePage()?.dataset.id, ap = pageOf(a0);
      if (floorsOn !== false && a0 != null && isFullPage(a0) && !awayWs(a0) && fullFloorOf(a0) == null) { floorFull.set(String(a0), curFloor()); persist(String(a0)); }   // (beta) its floor: the one it is first seen on
      if (underId && offFloorFull(underId)) underId = null;
      if (ap && !winOf(a0) && !isStart(ap)) { if (!offFloorFull(a0)) { underId = String(a0); if (isFullPage(a0)) fullNote(a0); } }
      else if (ap && isStart(ap)) underId = null;
      else if (ap) underId = fullBack();                             // (a window in front)
      const up = underId && pageOf(underId), mem = up ? fullMem(underId) : [];
      if (!up || winOf(underId)) underId = null;
      else if ((!mem.includes(String(a0)) || mission) && !awayWs(underId) && !(mission && isTiled(up))) for (const m of mem) {   // (1.0.560: a full-screen split too)
        const e = pageOf(m); if (!e) continue; mark(e, "data-ft-under");
        for (let p = e.parentElement; p && p.id !== "webpage-stack"; p = p.parentElement) mark(p, "data-ft-chain");
      }
    }
    lap("markWindows");
    // measure everything first (one layout), then write
    const origins = new Map();
    { const h = stack(); if (h) origins.set(h, fixedOrigin(h)); }   // (read now - later uses of it then cost nothing)
    for (const w of windows) {
      if (!origins.has(w.el.parentElement)) origins.set(w.el.parentElement, fixedOrigin(w.el.parentElement));
    }
    let FRAME = 3;                                   // (a split not drawn: the real split's frame, and its panes' origins - read now, with the rest)
    if (windows.some(w => vSplit(w.id))) {
      FRAME = parseFloat(getComputedStyle(b).getPropertyValue("--ft-frame")) || 3;
      for (const w of windows) { const vs = vSplit(w.id); if (vs) for (const mp of vs.pages) if (!origins.has(mp.parentElement)) origins.set(mp.parentElement, fixedOrigin(mp.parentElement)); }
    }
    lap("origins");
    bentoSync(s);
    { const w = curWs(); if (w !== undefined && w !== lastWsShown) { lastWsShown = w; setTimeout(noBlankFront, 150); } }
    // Mission Control over a full-screen page: the desktop shows (its windows too), the page is one of the windows
    const actM = pendingActive ?? activePage()?.dataset.id, apM = pageOf(actM);
    const mcOver = !!mission && !!apM && !winOf(actM) && !isStart(apM) && !isTiled(apM) && underId === String(actM);
    const upM = mission && underId && !awayWs(underId) && pageOf(underId) && !isTiled(pageOf(underId)) && !winOf(underId) && (!mission.frozen || mission.frozen.has(underId)) ? underId : null;
    const mItems = mission ? windows.filter(w => !awayWs(w.id) && w.id !== missionSkip && (!mission.frozen || mission.frozen.has(w.id))).map(w => ({ id: w.id })) : [];
    if (upM) mItems.push({ id: upM, r: { x: 0, y: 0, w: s.width, h: s.height } });
    const slots = mission && (b.hasAttribute("data-ft-desktop") || mcOver) ? missionSlots(mItems, s) : null;
    if (mission) mission.slots = slots;
    missionIcons(slots, s);
    missionMax(s, slots);
    pinBadgesSweep();
    lap("bentoMission");
    const seenNow = new Map(); deskSeen = { key: deskKey(), w: s.width, h: s.height, map: seenNow };
    const parkOk = !swiping && !sw;                  // (not the desktop shown in the key: a switch keeps every other desktop's windows parked)
    for (const { id, el } of windows) {
      /* 1.0.405 perf: PARKED - a window of another desktop, already placed, hidden, nothing about it changed: skipped (its title,
         place, frame, badge, z-order were written once). With 20+ apps over 5 desktops most windows are away: every redraw
         wrote ~15 styles and ran ~10 queries for each of them (a desktop switch: 20ms a redraw, 27 redraws). A slide between
         desktops shows them: then all drawn, as before */
      if (parkOk && awayWs(id)) {
        const r0 = (!mission && otherTiles(wsOfTab.get(String(id)), s).get(id)) || pxRect(id, s);
        const key = `${s.width}x${s.height}|${Math.round(r0.x)},${Math.round(r0.y)},${Math.round(r0.w)},${Math.round(r0.h)}|${pip.includes(id)}|${focusSet.has(id)}|${floorRel(id)},${floorBase(id)}`;   // (Mission Control is in r0 already)
        if (parked.get(id)?.key === key && parked.get(id).el === el) continue;
        parked.set(id, { key, el });
      } else parked.delete(id);
      addChrome(el, id);
      const held = missionDrag?.id === id;
      const r = held ? missionDrag.r : liveMove?.id === id ? liveMove.base
        : holdPlace.has(id) ? holdPlace.get(id)                      // 1.0.405: gliding scaled (a shake) - its old box until it lands
        : (awayWs(id) && !mission && otherTiles(wsOfTab.get(String(id)), s).get(id)) || pxRect(id, s), o = origins.get(el.parentElement);   // another desktop with Bento on: its place in that Bento (as it shows when you get there)
      if (!held && !awayWs(id)) seenNow.set(id, { r, pin: pip.includes(id) });   // (what this desktop looks like - for its preview from another one)
      const vs = vSplit(id);
      if (vs) {                                                      // a split not drawn: its panes side by side (or one above the other)
        const F = FRAME;                                             // the real split's frame and gap
        const n = vs.pages.length, I = F, G = F, row = vs.layout !== "column";
        let sh = vsShells.get(id);                                   // the window itself behind its panes: its colour, corners, outline, shadow
        if (!sh) { sh = document.createElement("div"); sh.className = "vos-vsplit-shell"; vsShells.set(id, sh); }
        if (sh.parentElement !== el.parentElement) el.parentElement.insertBefore(sh, el.parentElement.firstChild);
        sh.dataset.ftFor = id;
        sh.toggleAttribute("data-ft-away", awayWs(id));
        place(sh, r, s, o);
        const each = ((row ? r.w : r.h) - 2 * I - G * (n - 1)) / n;
        const boxes = splitBoxes(splitOfTab.get(String(id)), { x: r.x + I, y: r.y + I, w: r.w - 2 * I, h: r.h - 2 * I }, G);   // as Vivaldi keeps it (nested, its sizes)
        const paneR = new Map();                                     // 1.0.405: each pane's box - Mission Control scales the whole split around the window's corner
        if (boxes) for (const { id: pid, r: pr } of boxes) { const mp = pageOf(pid); if (mp) { paneR.set(mp, pr); place(mp, pr, s, origins.get(mp.parentElement) || fixedOrigin(mp.parentElement)); } }
        else vs.pages.forEach((mp, i) => { const pr = row ? { x: r.x + I + i * (each + G), y: r.y + I, w: each, h: r.h - 2 * I }
                                                  : { x: r.x + I, y: r.y + I + i * (each + G), w: r.w - 2 * I, h: each }; paneR.set(mp, pr); place(mp, pr, s, origins.get(mp.parentElement) || fixedOrigin(mp.parentElement)); });
        { const on = vs.pages.filter(p => !paneMin.has(p.dataset.id));   // 1.0.426: its minimized panes unseen there too; one left: it fills the window
          for (const p of vs.pages) if (p.hasAttribute("data-vos-pane-off") !== paneMin.has(p.dataset.id)) p.toggleAttribute("data-vos-pane-off", paneMin.has(p.dataset.id));
          if (on.length === 1 && vs.pages.length > 1) { const pr = { x: r.x + I, y: r.y + I, w: r.w - 2 * I, h: r.h - 2 * I }; paneR.set(on[0], pr); place(on[0], pr, s, origins.get(on[0].parentElement) || fixedOrigin(on[0].parentElement)); } }
        vs.paneR = paneR;
      } else place(el, r, s, o);
      lap("pw_chromePlace");
      pinBadge(el, id, held || mission || holdPlace.has(id) ? null : r, s, origins.get(stack()) || o);   // (Mission Control / held in it / still gliding: none)
      lap("pw_badge");
      const lifted = focusSet.has(id) || focusLeave.has(id) || (!focusSet.size && focusLift.has(id));   // above the blur
      setStyle(el, "z-index", lift === id ? LIFT_Z : bentoDrag?.id === id ? "2000"          // Bento: the dragged window rides above the drop preview
        : cover === id && !mission && !coverBeside() ? "90000"                         // full view: over the tab bar and Vivaldi's buttons (under the Launchpad and alerts); Mission Control: a window like the others
        : pip.includes(id) && focusSet.size && !lifted ? String(500 + pip.indexOf(id))   // focus mode: a pinned app not in it is under the blur, its icon too (1.0.351)
        : pip.includes(id) && floorFocus() && !focusSet.size ? (id === front ? PIN_FRONT_Z : String(991 + Math.min(7, pip.indexOf(id))))   // (beta) floor 3: the pinned apps over its blur, under its windows
        : pip.includes(id) && cover && !coverBeside() ? String(90100 + (id === front ? 50 : pip.indexOf(id)))   // over a window in full view
        // 1.0.405: the pinned apps sit UNDER the floating windows (apps and splits) - a window moved over them covers them
        // (the one you clicked last comes over everything, the floating windows too, until another window is clicked)
        : pip.includes(id) ? (id === front ? PIN_FRONT_Z : String(PIN_Z + Math.min(27, pip.indexOf(id))))
        : String((lifted ? 1000 : WIN_Z) + zOrder.indexOf(id)));
      if (vs) {
        for (const mp of vs.pages) if (mp !== el) setStyle(mp, "z-index", el.style.getPropertyValue("z-index"));
        const sh = vsShells.get(id); if (sh) setStyle(sh, "z-index", String((Number(el.style.getPropertyValue("z-index")) || 100) - 0));
      }
      lap("pw_z");
      placeFrame(id, el, r, s, o);
      lap("pw_frame");
      { const disp = held ? { x: r.x, y: r.y, k: missionDrag.k } : slots?.get(id) || null;
        if (vs?.paneR) {                                             // 1.0.405: a split not drawn - EVERY pane and its shell scaled as one window (only one pane moved before)
          for (const [mp, pr] of vs.paneR) missionLookAt(mp, disp, r, pr);
          const sh = vsShells.get(id); if (sh) missionLookAt(sh, disp, r, r);
          const f = frames.get(id); if (f) missionLook(id, document.createElement("i"), disp, r);   // (its frame as a window's)
        } else missionLook(id, el, disp, r);                         // Mission Control: scaled, not resized
      }
      frames.get(id)?.toggleAttribute("data-ft-focused", focusSet.has(id));
      frames.get(id)?.toggleAttribute("data-ft-away", awayWs(id));
      frames.get(id)?.toggleAttribute("data-ft-hide", cover === id);   // full view: not resized there
      frames.get(id)?.toggleAttribute("data-ft-pip", pip.includes(id));
      frames.get(id)?.toggleAttribute("data-vos-floor-off", !!floorRel(id));   // (beta) not this floor: no resize edges
      { const sh = vsShells.get(id); if (sh) { const d = floorRel(id);
          sh.toggleAttribute("data-vos-floor-above", d < 0); sh.toggleAttribute("inert", !!d); } }
    }
    missionPartsOff();
    lap("pw_missionRest");
    if (focusSet.size) focusLift = new Set(focusSet);
    freezeKeep();
    // a split on this desktop that Vivaldi has not drawn again (back from another desktop): split it again, as it was
    for (const { id } of windows) {
      if (!vSplit(id) || awayWs(id) || swiping || sw || Date.now() - tilingAt < 1500) { vsSince.delete(id); continue; }   // (Mission Control and Bento too: the whole split; a split just made or changed: Vivaldi draws it itself)
      const now = !!mission || !!bento.on;                           // Mission Control / Bento: the whole split at once
      if (!vsSince.has(id)) { vsSince.set(id, Date.now()); if (!now) { vsWake(vsSince.get(id) + 900); continue; } }
      if (!now && Date.now() - vsSince.get(id) < 800) { vsWake(vsSince.get(id) + 900); continue; }   // 1.0.404 perf: one look at +900 (each redraw before it queued its own +300 one: a chain of redraws on arrival)
      if (Date.now() - (vsFixAt.get(id) || 0) < 4000) continue;
      vsFixAt.set(id, Date.now()); vsRetile(id);
    }
    lap("splitsRetile");
    wsAnimate(windows);
    lap("wsAnimate");
    b.toggleAttribute("data-ft-wins", mcOver || windows.some(w => !awayWs(w.id) && !offFloor(w.id)));   // (1.0.556: one in a page is not on the desktop)
    floorPanel();   // windows on this desktop (js/launchpad.js)
    veilFor(focusSet.size > 0, s);
    bentoAfterPlace(s);
    pipDividers(s);
    {
      const live = new Set(windows.map(w => w.id));
      for (const [id, f] of frames) if (!live.has(id)) { f.remove(); frames.delete(id); }
      for (const [id, sh] of vsShells) if (!live.has(id) || !vSplit(id)) { if (!sh.hasAttribute("data-vos-incoming") && !sh.hasAttribute("data-vos-out")) { sh.remove(); vsShells.delete(id); } }   // (drawn by Vivaldi again: the real window)
    }

    lap("splitsAnimVeil");
    // apply the difference to the DOM
    for (const [el, attrs] of marked) {
      const w = want.get(el) || {};
      for (const a of Object.keys(attrs)) if (!(a in w)) el.removeAttribute(a);
      // no longer a window (even if still marked for another reason, e.g. as a sibling)
      if ((attrs["data-ft-float"] || attrs["data-ft-min"]) && !w["data-ft-float"] && !w["data-ft-min"]) {
        unplace(el); removeChrome(el);
      }
    }
    for (const [el, attrs] of want) {
      for (const [a, v] of Object.entries(attrs)) if (el.getAttribute(a) !== v) el.setAttribute(a, v);
    }
    marked = want;
    lap("applyAttrs");

    // which space is shown
    const actId = pendingActive ?? activePage()?.dataset.id;
    const act = pageOf(actId);
    const desktop = !!act && (!!winOf(actId) || mcOver);
    if (act && !isStart(act)) onDesktop = !!winOf(actId);
    b.toggleAttribute("data-ft-desktop", desktop);
    b.toggleAttribute("data-vos-desk-bare", !!act && isStart(act) && ![...floating].some(id => !minimized.has(id) && !awayWs(id)));   // 1.0.331: the desktop alone (its apps, no window on it)
    b.toggleAttribute("data-ft-has-floats", floating.size > 0);
    const cwNow = curWs();
    if (act && actId != null && cwNow != null && !pendingActive && sameWs(wsOfTab.get(String(actId)), cwNow)) deskShown.set(String(cwNow), String(actId));   // what this desktop shows (Vivaldi brings it back)
    const emptyHere = tilingRead && cwNow != null && ![...wsOfTab.values()].some(v => sameWs(v, cwNow));
    b.toggleAttribute("data-vos-empty", emptyHere);                    // a desktop with no tab at all
    b.toggleAttribute("data-ft-home", emptyHere || (!!act && isStart(act)));   // the Launchpad page (or a desktop still without one): the Launchpad   // an empty desktop: only its wallpaper (+ opens the Launchpad)   // the Start Page or an empty desktop: the Launchpad
    b.toggleAttribute("data-ft-maxpage", !!act && !desktop && !isStart(act) && !isTiled(act));   // a full-screen page
    b.toggleAttribute("data-vos-fullsplit", !!act && !desktop && !isStart(act) && isTiled(act) && !winOf(actId));   // a split full screen (its window grabber too)
    ensureMaxGrab();
    if (selected && !pageOf(selected)) selected = null;              // closed
    const selId = selected ?? actId;
    b.toggleAttribute("data-ft-hovering", !!selected && !!actId && selected !== String(actId));
    {
      const tp = document.getElementById("tab-" + selId)?.closest(".tab-position");
      for (const o of $$(".tab-position[data-ft-sel]")) if (o !== tp) o.removeAttribute("data-ft-sel");
      if (tp && !tp.hasAttribute("data-ft-sel")) tp.setAttribute("data-ft-sel", "");
    }
    lap("spaceState");
    markPills();
    lap("markPills");
    {                                                                // 1.0.252: a minimized app: a thin line under its icon in the tab bar
      const want = new Set();
      for (const m of minimized) {
        if (pip.includes(m)) continue;
        const ids = groupFloat.has(m) ? membersOf(pageOf(m)) : [];
        for (const t of ids.length ? ids : [m]) { const tp = document.getElementById("tab-" + t)?.closest(".tab-position"); if (tp) want.add(tp); }
      }
      if (floorsOn !== false) {                                      // 1.0.563: minimized to a page: the same line
        const here = curFloor(), line = ids => { for (const t of ids) { const tp = document.getElementById("tab-" + t)?.closest(".tab-position"); if (tp) want.add(tp); } };
        for (const m of floating) if (!pip.includes(m) && !minimized.has(m) && !awayWs(m) && floorOfW(m) !== here) { const ids = groupFloat.has(m) ? membersOf(pageOf(m)) : []; line(ids.length ? ids : [m]); }
        for (const m of floorFull.keys()) if (!winOf(m) && !awayWs(m) && isFullPage(m) && fullFloorOf(m) !== here) line([m]);
      }
      for (const t of paneMin.keys()) { const tp = document.getElementById("tab-" + t)?.closest(".tab-position"); if (tp) want.add(tp); }   // 1.0.426: a minimized pane too
      for (const o of $$(".tab-position[data-vos-min]")) if (!want.has(o)) o.removeAttribute("data-vos-min");
      for (const tp of want) if (!tp.hasAttribute("data-vos-min")) tp.setAttribute("data-vos-min", "");
    }
    {                                                                // 1.0.279: a window in its own look: its circle in the tab bar too
      const want = new Map();
      {                                                                // 1.0.347: each app its own (a split's apps each theirs) - 1.0.361: as its page shows
        const tpOf = t => document.getElementById("tab-" + t)?.closest(".tab-position");
        for (const w of floating) if (!awayWs(w)) for (const t of (groupFloat.has(w) ? membersOf(pageOf(w)) : [w])) { const look = appToneAttr(t), tp = look && tpOf(t); if (tp) want.set(tp, look); }   // (1.0.405 perf: this desktop's - the others' tabs are not in the tab bar)
        const toned = [...document.querySelectorAll("#webpage-stack .webpageview[data-id][data-vos-tone]")].map(e => e.dataset.id);
        for (const k of new Set([...lookWins.keys(), ...toned])) { const pg = pageOf(k); if (fullPage(k) || (pg && isTiled(pg) && !winOf(k))) { const look = appToneAttr(k), tp = look && tpOf(k); if (tp) want.set(tp, look); } }
      }
      for (const o of $$(".tab-position[data-vos-look]")) if (!want.has(o)) o.toggleAttribute("data-vos-look", false);
      for (const [tp, look] of want) if (tp.getAttribute("data-vos-look") !== look) tp.setAttribute("data-vos-look", look);
      const parts = new Map();                                       // 1.0.293: the window itself, its pinned circle and buttons - all that look
      for (const w of floating) { const pb0 = pinBadges.get(w); if (pb0) { const vv = !groupFloat.has(w) && vivPage(w); if (pb0.hasAttribute("data-vos-viv") !== vv) pb0.toggleAttribute("data-vos-viv", vv); } }   // 1.0.410: Settings: no dark button
      for (const w of floating) { const look = lookOfWin(w); if (!look) continue; const el = targetOf(pageOf(w)); if (el) parts.set(el, look); const pb = pinBadges.get(w); if (pb) parts.set(pb, look); const sh = vsShells.get(w); if (sh) parts.set(sh, look); }   // (1.0.368: a split's stand-in frame too)
      /* 1.0.371: A SPLIT IN THE PAGE (not a window - Vivaldi's own, full size): its borders in its apps' look too (most of them;
         a tie: its first), fading with them - no longer Vivaldi's colour whatever its apps show */
      { const ap = activePage(), mem = ap && isTiled(ap) && !winOf(ap.dataset.id) ? membersOf(ap) : [];
        const box = mem.length > 1 ? ap.parentElement?.closest(".tiled:not(.webpageview)") : null;
        if (box && !box.hasAttribute("data-ft-float")) parts.set(box, splitTone(mem)); }
      for (const o of $$("#main [data-ft-float][data-vos-look], #webpage-stack > .vos-pin-badge[data-vos-look], #webpage-stack > .vos-vsplit-shell[data-vos-look], #webpage-stack .tiled:not([data-ft-float]):not(.webpageview)[data-vos-look]")) if (!parts.has(o)) o.removeAttribute("data-vos-look");
      for (const [o, look] of parts) if (o.getAttribute("data-vos-look") !== look) o.setAttribute("data-vos-look", look);
      if (wctl && wctlFor) wctlLook(wctlFor);                          // 1.0.381: ONE place decides the title bar's look (two fought: it blinked dark/light)
    }
    if (selId !== lastSiteTab) { lastSiteTab = selId; updateSiteName(); }
    else if (siteFor != null) for (const f of $$(".UrlBar-AddressField .UrlField")) {   // a re-drawn field
      if (f.getAttribute("data-ft-site") !== siteFor) f.setAttribute("data-ft-site", siteFor);
    }
    ensureClock();

    ensureLights($$("#webpage-stack .webpageview[data-id]"));
    for (const { id, el } of windows) if (!awayWs(id)) for (const pg of (el.classList.contains("webpageview") ? [el] : $$(".webpageview[data-id]", el))) readTone(pg);   // (each page: every 4s at most)
    if (b.hasAttribute("data-ft-maxpage")) readTone(activePage());
    { const ap = activePage(); if (ap && isTiled(ap) && !winOf(ap.dataset.id)) for (const m of membersOf(ap)) readTone(pageOf(m)); }   // a split shown full screen: its grabbers too
    toneSoon();
  }
  function toneSoon() { if (!toneSoon.q) toneSoon.q = requestAnimationFrame(() => { toneSoon.q = 0; toneFrames(); }); }   // (hoisted: safe from the first redraw)

  /* ---------------- desktop clock: "Mon 16 Nov 3:41" at the top center ---------------- */
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function clockText(d = new Date()) {
    const h = d.getHours() % 12 || 12, m = String(d.getMinutes()).padStart(2, "0");
    return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${h}:${m}`;
  }
  function ensureClock() {
    const s = stack();
    if (!s) return;
    let c = $(":scope > .ft-clock", s);
    if (!c) {
      c = document.createElement("div");
      c.className = "ft-clock";
      s.appendChild(c);
    }
    const t = clockText();
    if (c.textContent !== t) c.textContent = t;
    clearTimeout(toneTimer);
    toneTimer = setTimeout(clockTone, 300);          // after a burst of changes (theme switch…)
  }

  /* black or white text, from how bright the wallpaper is behind the clock */
  let toneFor = null, toneBusy = false, toneTimer = 0, toneLook = "";
  function clockTone() {
    const b = browserEl();
    if (!b || toneBusy) return;
    // (performance) the wallpaper can only have changed with #browser's classes / style or the page's own style: else
    // nothing to read - reading the style would make the browser work all its styles out again, right then
    const look = b.className + "|" + (b.getAttribute("style") || "") + "|" + (document.documentElement.getAttribute("style") || "");
    if (look === toneLook && toneFor !== null) return;
    toneLook = look;
    const cs = getComputedStyle(b);
    const img = cs.getPropertyValue("--browserBackgroundImage").trim();
    const color = cs.getPropertyValue("--browserBackgroundColor").trim();
    const key = img + "|" + color;
    if (key === toneFor) return;
    toneFor = key;
    const url = /url\((['"]?)(.*?)\1\)/.exec(img)?.[2];
    const setTone = lum => {
      if (lum == null) b.removeAttribute("data-ft-clock-tone");
      else b.setAttribute("data-ft-clock-tone", lum > 0.6 ? "dark" : "light");
    };
    const fromColor = () => {                        // no image: use the background colour
      const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/.exec(color);
      setTone(m ? (0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3]) / 255 : null);
    };
    if (!url) return fromColor();
    toneBusy = true;
    const measure = async () => {
      // fetch keeps the canvas readable (an <img> from chrome:// would taint it)
      let bmp;
      try { bmp = await createImageBitmap(await (await fetch(url)).blob()); }
      catch {
        bmp = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      }
      const W = 48, H = 27, cv = document.createElement("canvas");
      cv.width = W; cv.height = H;
      const ctx = cv.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(bmp, 0, 0, W, H);                // the wallpaper is stretched over the window
      const d = ctx.getImageData(Math.round(W * 0.3), 0, Math.round(W * 0.4), Math.max(2, Math.round(H * 0.1))).data;
      let sum = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) { sum += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255; n++; }
      return n ? sum / n : null;
    };
    measure().then(setTone, () => setTone(null)).finally(() => { toneBusy = false; });
  }
  (function tick() {                               // update on each new minute
    ensureClock();
    setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
  })();

  /* ---------------- site name in the address field ---------------- */
  function siteName(title = "", url = "") {
    let host = "";
    try { host = new URL(url).hostname.replace(/^www\./, ""); } catch {}
    if (!/^https?:/.test(url)) return title || host;
    const parts = title.replace(/^\(\d+\+?\)\s*/, "").split(/\s+[-|\u2013\u2014\u00b7:]\s+/).map(t => t.trim()).filter(Boolean);
    const label = host.split(".").slice(-2)[0] || host;              // claude.ai -> claude
    const key = label.toLowerCase().replace(/[^a-z0-9]/g, "");
    const squash = t => t.toLowerCase().replace(/[^a-z0-9]/g, "");
    // the part of the title that names the site ("Example AI — AI-native
    // creative suite" -> "Example AI"; "Inbox - Gmail" -> "Gmail")
    const named = key && parts.filter(t => {
      const q = squash(t);
      return t.length <= 24 && q.length >= 3 && (q.includes(key) || key.startsWith(q));  // "Runway" on runwayml.com
    }).sort((x, y) => x.length - y.length)[0];
    if (named) return named;
    const last = parts[parts.length - 1] || "";
    if (parts.length > 1 && last.length <= 24) return last;          // "Inbox - Gmail" -> "Gmail"
    if (parts.length === 1 && last.length <= 20) return last;        // "Claude"
    return label.charAt(0).toUpperCase() + label.slice(1);          // the site's domain name
  }
  let siteFor = null;
  function updateSiteName() {
    const id = tabIdOf(selected ?? pendingActive ?? activePage()?.dataset.id);
    if (!id) return;
    chrome.tabs.get(id, tab => {
      if (chrome.runtime.lastError || !tab) return;
      const url = tab.url || tab.pendingUrl || "";
      // the desktop (Start Page) shows no address: the field says "Search" (CSS)
      const name = /^(chrome:\/\/(vivaldi-webui\/startpage|newtab)|about:blank|chrome-search:)/.test(url) || !url ? "" : siteName(tab.title || "", url);   // a new tab too: "Search", nothing over it
      siteFor = name;
      for (const f of $$(".UrlBar-AddressField .UrlField")) {
        if (f.getAttribute("data-ft-site") !== name) f.setAttribute("data-ft-site", name);
      }
    });
  }

  /* ---------------- actions ---------------- */
  /* Home: the desktop — the wallpaper with the floating windows on it. The
     front window's tab becomes active (that keeps the desktop up). Only with
     no windows at all is it the empty desktop (a Start Page tab). */
  window.vosShowDesktop = () => showDesktop();
  (function touchScreen() {                           // a touch screen: finger-sized window edges
    const b = browserEl();
    if (!b) return setTimeout(touchScreen, 300);
    if (navigator.maxTouchPoints > 0 || matchMedia("(any-pointer: coarse)").matches) b.setAttribute("data-ft-touch-capable", "");
  })();
  // the Launchpad opens an app in the Start Page tab it was opened from: that tab floats once it has a site
  window.vosFloatNext = tabId => { const id = String(tabId); floatOnLoad.add(id); floatOnLoadAt.set(id, Date.now()); siteReady.delete(id); };
  async function showDesktop() {
    underId = null; { const f = curFloor(); fullPast = fullPast.filter(id => !fullHere(id, f)); }   // Home: the desktop itself
    const w = topWindow(null);
    if (w) {
      const id = groupFloat.has(w) ? (splitFocus.get(w) || w) : w;
      raise(w); activate(id); render();
      return;
    }
    const tabs = await tabsQuery({ currentWindow: true });
    const start = tabs.find(t => /^chrome:\/\/vivaldi-webui\/startpage/.test(t.url || t.pendingUrl || "") &&
                                 !winOf(String(t.id)) && !isTiled(pageOf(t.id)));
    if (start) { activate(String(start.id)); return; }
    // a new tab with no address opens as a blank white page: ask for the Start Page
    chrome.tabs.create({ url: "chrome://vivaldi-webui/startpage", active: true });
  }

  /* ---------------- actions ---------------- */
  async function previousTab(exceptId) {
    const tabs = await tabsQuery({ currentWindow: true }), cw = curWs();
    const others = tabs.filter(t => t.id !== tabIdOf(exceptId) && !t.pinned && !minimized.has(String(t.id)) &&
                                    (cw === undefined || sameWs(wsOfTab.get(String(t.id)) ?? extOf(t)?.workspaceId ?? null, cw)));   // this desktop's only
    if (!others.length) return null;
    return others.filter(t => t.lastAccessed).sort((a, b) => b.lastAccessed - a.lastAccessed)[0] || others[others.length - 1];
  }

  function restore(id) {
    if (!minimized.delete(id)) return;
    minKind.delete(id); persist(id);
    if (floating.has(id)) raise(id);
    activate(id);
    render();
    animateIn(targetOf(pageOf(id)), id);
  }

  const busy = new Set();                           // ignore double clicks during an animation
  async function act(action, page, want) {                             // want: "res" - that size itself (the grey button's menu)
    if (action.startsWith("page-")) return pageAct(action.slice(5), page);
    const id = page.dataset.id;
    if (busy.has(id)) return;
    const tiled = isTiled(page);
    const el = targetOf(page);
    if (action === "minimize" && !tiled && !winOf(id) && !floating.has(id) && !isStart(page)) action = "zoom";
    { const w = winOf(id);                                            // 1.0.293: full screen of any kind - yellow brings the window back
      if (action === "minimize" && w && floating.has(w) && roomOn.has(w)) action = "zoom";                 // (beside pinned apps: back to its size)
      if (action === "minimize" && w && cover === w) { cover = null; raise(w); render(); return; } }      // (the full view over the tab bar: a window again)   // 1.0.278: full screen - yellow brings the window back

    if (action === "zoom") {
      const win = winOf(id);
      if (win && pip.includes(win)) return holdAct("minimize", win);   // held small: back as it was
      if (win && floating.has(win) && !bento.on && pinsLive(win)) {   // 1.0.258: pinned apps here - not a real full screen: the window
        const ss = stackRect(), a = bArea(ss, true), inRoom = roomOn.has(win);   // just grows to fill the room beside them (the wallpaper stays);
        // again: back
        const wEl = targetOf(pageOf(win));
        raise(win); activate(id);
        flip([wEl], () => {
          if (inRoom) { roomOn.delete(win); if (roomPrev.has(win)) { frac[win] = roomPrev.get(win); roomPrev.delete(win); } }
          else { if (frac[win]) roomPrev.set(win, { ...frac[win] }); setPx(win, a, ss); roomOn.add(win); }
          persist(win); render();
        });
        return;
      }
      if (zooming) return;
      if (win && floating.has(win)) {                               // back to its place
        if (bento.on && bento.root && bWins(bento.root).some(l => l.win === win)) bento.memo.set(win, bento.root);   // Bento: its layout, kept for its return
        quiet();                                                    // only this window animates
        const wEl = targetOf(pageOf(win));
        if (groupFloat.has(win)) groupMemory.set(win, new Set(membersOf(pageOf(win))));
        const sib = wEl?.classList.contains("tile") ? siblingOf(wEl) : null;
        if (sib) { activate(id); flip([wEl, sib], () => { forget(win); render(); }); }
        else await zoomMove(wEl, () => { quiet(); activate(id); forget(win); render(); });
      } else {
        // a split that was a floating window before: the whole split floats again
        const mem = tiled && [...groupMemory].find(([a, ids]) => ids.has(id) && pageOf(a) && rootOf(pageOf(a)) === rootOf(page));
        if (mem) {
          const a = mem[0];
          groupMemory.delete(a);
          const root = rootOf(page);
          await zoomMove(root, () => { activate(id); groupFloat.add(a); floatNow(a, pageOf(a)); origin.set(a, { tiled: true, group: groupOf(page) }); render(); });
        } else {                                                    // float onto the desktop
          await zoomMove(el, () => { activate(id); floatNow(id, page); render(); });
        }
      }
      return;
    }

    if (action === "res") {                        // more room for the site: the page renders smaller
      if (!floating.has(id) && (tiled || isStart(page))) return;      // (1.0.324: a page full screen too)
      if (pip.includes(id)) {                        // held small: its own scale steps (kept while it is small)
        // 1.0.418: each hold the next smaller one - 100, 75, 50%, then 100% again (was 40% as the smallest)
        const steps = [1, 0.75, 0.5], now = pinZoomFor(id);
        const nx = steps.find(z => z < now - 0.02), z = want ?? (nx === undefined ? 1 : nx);   // (any other scale: the next step below it)
        pipUserZoom.set(id, z);
        webviewsOf(id).forEach(wv => { zoomSet.delete(wv); setWebZoom(wv, z); });
        persist(id);                                                 // (kept after a restart too)
        const w = targetOf(page);
        if (w) {                                                     // the new scale, briefly in the middle (as a window's)
          w.querySelector(":scope > .ft-res-label")?.remove();
          const label = document.createElement("div"); label.className = "ft-zoom-label ft-res-label"; label.textContent = Math.round(z * 100) + "%";
          w.appendChild(label);
          label.animate([{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], { duration: 1100, easing: "ease-out", fill: "forwards" }).finished.catch(() => {}).then(() => label.remove());
          setTimeout(() => label.remove(), 2500);
        }
        render();
        return;
      }
      const steps = SCALE_STEPS, now = zoomOf[id] || 1;
      const i = steps.findIndex(z => Math.abs(z - now) < 0.02);
      const z = want ?? steps[(i + 1) % steps.length] ?? 1;        // any other scale: back to 100%
      if (z === 1) delete zoomOf[id]; else zoomOf[id] = z;
      for (const m of membersOf(pageOf(id))) delete pageZoom[m];   // a split: every page follows the window
      delete pageZoom[id];
      webviewsOf(id).forEach(wv => setWebZoom(wv, z));
      if (pip.includes(id)) syncZooms();                             // in the corner: 70% of that
      const w = targetOf(pageOf(id));
      if (w) {                                                       // the new scale, briefly in the middle
        w.querySelector(":scope > .ft-res-label")?.remove();
        const label = document.createElement("div");
        label.className = "ft-zoom-label ft-res-label";
        label.textContent = Math.round(z * 100) + "%";
        w.appendChild(label);
        label.animate([{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }],
                      { duration: 1100, easing: "ease-out", fill: "forwards" }).finished.catch(() => {}).then(() => label.remove()) && setTimeout(() => label.remove(), 2500);
      }
      persist(id);
      raise(id); activate(groupFloat.has(id) ? (splitFocus.get(id) || id) : id);   // 1.0.236: it comes forward with the keys - Ctrl + / - then zoom THIS window
      setTimeout(() => webviewsOf(id)[0]?.focus(), 0);
      render();
      return;
    }

    if (action === "minimize" && org.min !== "tab" && floorsOn !== false && orgReady && orgUi && !mission) {   // 1.0.547: minimize into the pages
      const w = winOf(id); if (w && floating.has(w) && !pip.includes(w) && !awayWs(w) && !offFloor(w)) return void pageSend(w, 1); }
    { const w = winOf(id);                                           // minimized or closed: no longer full view / in the corner
      if (w && action === "minimize" && pip.includes(w)) return holdAct("minimize", w);   // in the corner: back to normal
      if (w && action === "close" && pip.includes(w)) closingPip = w;   // closed in the corner: it closes there, at its small size
      else if (w && (action === "minimize" || action === "close")) { if (cover === w) cover = null; const ps = pip.filter(p => p !== w).map(p => targetOf(pageOf(p))); if (pipOff(w)) flip(ps, () => render()); } }
    busy.add(id);
    let fade = null;
    try {
      if (action === "close") {
        const wasFloating = floating.has(id);
        const grow = tiled && !winOf(id) ? paneGrow(id, page) : tiled ? paneHold(membersOf(page).filter(m => m !== id)) : null;   // 1.0.518: a split window's pane: the others held (no blink); 1.0.438: a full-screen split's pane: the others grow into its place
        const barGo = fsBarAlong(el);                               // 1.0.578: a full-screen app's title bar goes with it
        fade = await animateOut(el, "close");                       // stays invisible (fill) until removed
        if (barGo) setTimeout(() => { if (pageOf(id) && fsBarGo === barGo) { fsBarGo = null; barGo(); } }, 1500);   // not closed after all: the bar back too
        if (closingPip) { const w = closingPip; closingPip = null; const ps = pip.filter(p => p !== w).map(p => targetOf(pageOf(p))); if (pipOff(w)) flip(ps, () => render()); }   // gone: the others close up
        if (wasFloating) {
          // stay on the desktop: focus the next window before the tab goes away.
          // It stays a hidden floating window until removed, so it never flashes.
          const next = topWindow(id), full = next ? null : fullBack();
          if (next) { raise(next); activate(next); }
          else if (full) activate(full);                             // 1.0.560: the full-screen app that was behind it
          else {
            // only minimized windows left: stay on the desktop (wallpaper, no windows)
            // by making one of their tabs active without bringing it back
            const held = [...zOrder].reverse().find(z => z !== id && minimized.has(z) && pageOf(z) && !awayWs(z));
            if (held) { if (activePage()?.dataset.id !== held) holdDesktop = held; activate(held); }
            else {
              // the last window: back to the desktop (the Start Page), never a blank page
              quiet();
              const tabs = await tabsQuery({ currentWindow: true });
              const start = tabs.find(t => String(t.id) !== id && /^chrome:\/\/vivaldi-webui\/startpage/.test(t.url || t.pendingUrl || "") &&
                                           !winOf(String(t.id)) && !isTiled(pageOf(t.id)));
              if (start) activate(String(start.id));
              else await new Promise(r => chrome.tabs.create({ url: "chrome://vivaldi-webui/startpage", active: true }, () => { void chrome.runtime.lastError; r(); }));
            }
          }
          await new Promise(r => clearStored(id, r));               // a reopened tab must not float again
        } else {
          forget(id);
        }
        const group = groupFloat.has(id) ? membersOf(page).map(tabIdOf).filter(Boolean) : null;
        if (group && group.length) removeTabs(group);               // a floating split: all its tabs
        else if (tiled) { const g = grow && await grow; vivaldiClose(page)?.click(); g?.(); }
        else if (tabIdOf(id)) removeTabs([tabIdOf(id)]);
        const f = fade;
        setTimeout(() => { if (pageOf(id)) f?.cancel(); }, 1500);   // not closed after all: show again
        fade = null;
      } else if (action === "minimize") {
        const sibPage = tiled ? siblingOf(el)?.querySelector(".webpageview[data-id]") : null;
        fade = await animateOut(el, "minimize", id);
        tabImpact(id);                                              // the icon "catches" the window
        if (floating.has(id)) {
          // floating window: focus the next one; if none, stay on the desktop
          // (wallpaper) with this tab active, like an empty macOS desktop
          minimized.add(id); minKind.set(id, "float"); persist(id);
          const next = topWindow(id);
          if (next) { raise(next); activate(next); }
        } else if (tiled) {
          minimized.add(id); minKind.set(id, "tile");
          if (sibPage) activate(sibPage.dataset.id);
        } else {
          // maximized page: go back to the previous tab; if it is the only tab,
          // keep it minimized on the desktop (wallpaper). Its tab brings it back.
          const t = await previousTab(id);
          if (t) activate(String(t.id));
          else {                                                    // the only one here: minimized, and this desktop's Launchpad shows
            minimized.add(id); minKind.set(id, "max");
            await new Promise(r => chrome.tabs.create({ url: "chrome://vivaldi-webui/startpage", active: true }, () => { void chrome.runtime.lastError; r(); }));
          }
        }
        render();
        const f = fade;
        setTimeout(() => f?.cancel(), 450);                         // hidden by now; drop only this fade
        fade = null;
      }
    } finally {
      busy.delete(id);
      fade?.cancel();                                               // something failed: never leave it invisible
    }
  }

  /* ---------------- holding the green or yellow button ----------------
     Green held: the window covers the whole Vivaldi window - over the tab bar and
     Vivaldi's own window buttons - a full view. Yellow held: it shrinks to 70% (the
     page scaled with it) into a stack at the bottom-left corner, above every other
     window: the newest at the bottom, the earlier ones moving up behind it.
     Held again, its green button, or a double-click on its title bar: back as it was. */
  const BTN_HOLD = window.vosBtnHold = 450;
  function pipGesture(e, el, id, how) {
    e.preventDefault(); e.stopPropagation();
    raise(id); activate(splitFocus.get(id) || id); render();
    const c = pipCorner.get(id) || "bl", s0 = stackRect(), r0 = pxRect(id, s0);
    const w0 = r0.w, h0 = r0.h, sx = e.clientX, sy = e.clientY, pid = e.pointerId;
    const gx = Math.max(0, Math.min(1, (sx - s0.left - r0.x) / Math.max(1, w0))), gy = Math.max(0, Math.min(1, (sy - s0.top - r0.y) / Math.max(1, h0)));   // where it was held, in it
    const shield = document.createElement("div");
    shield.className = "ft-shield"; shield.style.cursor = CURSOR[how] || "grabbing";
    document.body.appendChild(shield);
    let frame = 0, last = null, moved = false, zone = c[1], look = { k: 1, W: w0, H: h0 }, hN = h0;   // hN: its height in its normal window's shape
    const pinAspect = h0 / Math.max(1, w0);
    /* how it looks there - done by the graphics card only: the pinned miniature scaled (it IS its window, smaller: the
       same page, the same layout) and trimmed to that shape. Its real size is set once, at the release, where it shows */
    const morph = (z, side) => {
      zone = z;
      const ss = stackRect();
      let W, H;
      if (z === "m") { const n = frac[id] || { w: 0.5, h: 0.6 }; W = n.w * ss.width; H = n.h * ss.height; }
      else { W = cornerW(side + side, id) ?? w0; H = W * hN / Math.max(1, w0); }
      const k = W / Math.max(1, w0);                                 // one scale: it already has the normal window's shape
      look = { k, W, H: z === "m" ? H : hN * k };
      const rad = el.__vosRad ?? (el.__vosRad = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 12);
      for (const [e2, o] of [[el, 0], [frames.get(id), RING]]) {
        if (!e2) continue;
        e2.setAttribute("data-vos-pinlook", "");
        e2.style.setProperty("transform-origin", `${Math.round(gx * w0 + o)}px ${Math.round(gy * hN + o)}px`, "important");
        e2.style.setProperty("scale", String(+k.toFixed(4)), "important");
        if (e2 !== el) continue;
        const rr = (rad / k).toFixed(1) + "px";                       // corners as round as a window's, at any scale
        e2.style.setProperty("border-radius", rr, "important");
        e2.style.setProperty("clip-path", `inset(0 round ${rr})`, "important");
      }
    };
    const unlook = () => { el.__vosRad = null; scaleNow(el, frames.get(id)); for (const e2 of [el, frames.get(id)]) { if (!e2) continue; for (const k of ["translate", "scale", "transform-origin", "clip-path", "opacity", "border-radius"]) e2.style.removeProperty(k); e2.removeAttribute("data-vos-pinlook"); } };
    const apply = () => {
      frame = 0;
      if (!last) return;
      const dx = last.clientX - sx, dy = last.clientY - sy;
      if (how === "move") {                                          // it follows the pointer; in the middle it IS its normal window (its own
        moved = moved || Math.hypot(dx, dy) > 4;                     // size, shape and 100%), at a side its pinned size - changed once when it
        if (!moved) return;                                          // crosses over (blurred while it changes), else only moved
        if (!pipDrag) {                                              // (once: the others close up; it takes its normal window's shape)
          const n = frac[id] || { w: 0.5, h: 0.6 }, na = (n.h * s0.height) / Math.max(1, n.w * s0.width);
          if (Math.abs(h0 / Math.max(1, w0) - na) > 0.03) hN = Math.round(w0 * na);
          pipDrag = { id, r: { ...r0, h: hN }, mid: false, side: c[1] }; render();
        }
        const f = (last.clientX - s0.left) / s0.width, side = f <= 0.2 ? "l" : f >= 0.8 ? "r" : null, z = side || "m";   // (the middle - a normal window again - is the wide part: 60%)
        if (z !== zone) morph(z, side);
        pipDrag.mid = !side; if (side) pipDrag.side = side;
        const cn = cornerAt(last.clientX, last.clientY);
        pipDrag.corner = null;
        const ec = cn || (side && ((last.clientY - s0.top < s0.height / 2 ? "t" : "b") + side));   // (alone on its side: top or bottom, shown too)
        pipDrag.slot = side ? (pinSlot(side, last.clientY, id) || emptySlot(ec, cornerW(ec, id) ?? w0)) : null;
        { const sw = pipDrag.slot ? (cornerW(pipDrag.slot.corner, id) ?? pipW.get(id) ?? w0) : 0; slotShow(pipDrag.slot, id, sw, pipH.get(id) ?? h0); }   // where it will sit
        setStyle(el, "z-index", "2050"); { const fr = frames.get(id); if (fr) setStyle(fr, "z-index", "2050"); }   // over the line and the other pinned windows
        const t = `${Math.round(dx)}px ${Math.round(dy)}px`;
        el.style.setProperty("translate", t, "important"); frames.get(id)?.style.setProperty("translate", t, "important");
        return;
      }
      if (/[lr]/.test(how)) {                       // the width: every window in this corner follows, each in its own shape
        const W = Math.max(160, Math.min(s0.width * 0.85, w0 + (how.includes("r") ? dx : -dx)));
        for (const p of pip) if ((pipCorner.get(p) || "bl")[1] === c[1]) { pipW.set(p, W); if (pipH.has(p)) pipAspect.set(p, pipH.get(p) / W); }   // a free resize: that side's windows (both corners) take the width, each keeps its height (1.0.405: as its shape now)
      }
      if (/[tb]/.test(how)) {                       // the height: only this one (its shape changes) - the others keep theirs while there is room
        pipPrio = id;
        pipH.set(id, Math.max(100, Math.min(s0.height - 2 * MARGIN, h0 + (how.includes("b") ? dy : -dy))));
        pipAspect.set(id, pipH.get(id) / Math.max(1, pipW.get(id)));
      }
      render();
    };
    const shakeP = shaker();
    const pinShakeOff = ev => {                                      // 1.0.397: shaken - every pin here back to a window; this one stays held
      cancelAnimationFrame(frame); frame = 0; shield.remove();
      removeEventListener("pointermove", onMove, true); removeEventListener("pointerup", onUp, true); removeEventListener("pointercancel", onUp, true);
      slotShow(null); unlook(); pipDrag = null;
      const live = pip.filter(p => p === id || (!awayWs(p) && !minimized.has(p) && !offFloor(p))), els = live.map(p => targetOf(pageOf(p))).filter(e2 => e2 && e2 !== el);
      glideMark(SPR_GROW.duration + 150);
      flip(els, () => zoomsAfter(() => { for (const p of live) { pipOff(p); persist(p); } }));   // (at their real size, their zooms after it; the one held is placed under the hand just below)
      const s2 = stackRect(), n = frac[id] || { w: 0.5, h: 0.6 }, ww = n.w * s2.width, hh = n.h * s2.height;
      setPx(id, clampRect({ x: ev.clientX - s2.left - ww / 2, y: Math.max(MARGIN, ev.clientY - s2.top - 14), w: ww, h: hh }, s2), s2);
      render();
      const w2 = targetOf(pageOf(id));
      if (w2?.hasAttribute("data-ft-float") && !pip.includes(id)) startGesture(ev, w2, "move", ev.timeStamp);   // (its next shake counts once the hand rests a moment)
    };
    const onMove = ev => { if (ev.pointerId !== pid) return; last = ev; if (how === "move" && pinP.shake && pinP.how === "pin" && shakeP(ev.clientX, ev.timeStamp)) return pinShakeOff(ev); if (!frame) frame = requestAnimationFrame(apply); };
    const onUp = ev => {
      if (ev.pointerId !== pid) return;
      cancelAnimationFrame(frame); frame = 0;
      if (ev.type === "pointerup") { last = ev; apply(); }           // where it was let go (even when no frame was drawn meanwhile)
      shield.remove();
      removeEventListener("pointermove", onMove, true); removeEventListener("pointerup", onUp, true); removeEventListener("pointercancel", onUp, true);
      if (how !== "move") { persist(id); return render(); }
      const d = pipDrag?.id === id ? pipDrag : null;
      slotShow(null);
      if (!moved || ev.type !== "pointerup" || !d) { unlook(); pipDrag = null; return render(); }
      const sr = stackRect(), els = pip.map(p => targetOf(pageOf(p))).filter(Boolean);
      if (d.mid) {                                                   // let go in the middle: it already is its window - it stays where it is
        // where it shows now (scaled around where it is held, trimmed): its real place - set at once, nothing moves
        const dx = ev.clientX - sx, dy = ev.clientY - sy, k = look.k;
        const r = clampRect({ x: d.r.x + dx + gx * w0 * (1 - k), y: d.r.y + dy + gy * hN * (1 - k), w: look.W, h: look.H }, sr);
        flip(els.filter(e2 => e2 !== el), () => { unlook(); pipDrag = null; pipOff(id); setPx(id, r, sr); persist(id); raise(id); render(); });
        return;
      }
      const to = (ev.clientY < sr.top + sr.height / 2 ? "t" : "b") + d.side;
      flip(els, () => {                                              // it glides into that corner (newest there: at the corner)
        unlook(); pipDrag = null;
        const to2 = d.corner || d.slot?.corner || to;
        { const w = cornerW(to2, id); if (w) pipFit(id, to2, w); }   // that side's width, its own shape
        pipCorner.set(id, to2);
        if (d.slot) { pinOrder(id, d.slot); fillGap(id, d.slot); } else { pip.splice(pip.indexOf(id), 1); pip.push(id); }   // between the ones it was dropped between
        pipZoom(id, true);
        persist(id);
        render();
      });
    };
    shield.__end = () => { try { onUp({ pointerId: pid, type: "pointercancel", clientX: 0, clientY: 0 }); } catch (err) {} };
    addEventListener("pointermove", onMove, true); addEventListener("pointerup", onUp, true); addEventListener("pointercancel", onUp, true);
  }
  let btnHold = null;
  /* held small: the page gets smaller with its window (55%, 1:1); back to normal, it gets its own scale back
     (100%, or whatever it was). In between you can change it - it is not forced. */
  /* 1.0.405 perf: MANY AT ONCE (a shake pins or frees every window): the pages' zoom is set after the motion, one page a frame.
     Each page changing size AND zoom at the start of the glide made every page lay out twice and draw anew at once - the
     screen waited for all of them (a shake with 8 windows: frames of 0.4-0.6s). Now the motion runs with one change per page,
     the zooms follow it, spread out */
  let zoomQ = null;
  function zoomsAfter(fn) {
    const q = zoomQ = [];
    try { fn(); } finally { zoomQ = null; }
    if (!q.length) return;
    let i = 0;
    const step = () => { const z = q[i++]; if (!z) return; z.f(); requestAnimationFrame(step); };
    setTimeout(() => requestAnimationFrame(step), Math.max(SPR_GROW.duration, SPR_MOVE.duration) + 40);
  }
  /* 1.0.405 perf: THE SHAKE'S GLIDE, SCALED - many windows changing place and size at once (a shake pins every window, or frees
     every pin). Each window glides at the size it has (the graphics card only: moved and scaled, its page not touched), and
     once they have all landed each one takes its real size - and its page zoom with it, in one step - one window a frame.
     Resizing every page at the start (as flip does) made all of them lay out and draw anew at once: the screen waited for
     every page (8 heavy sites: frames of 0.3-0.4s). ids: the windows that move; mutate: the change (pin / unpin, render) */
  /* 1.0.405 perf: while a shake's windows glide, every window has one light shadow (07-split-view.css [data-vos-glide]) */
  let glideT = 0;
  function glideMark(ms) { const b = browserEl(); if (!b) return; b.setAttribute("data-vos-glide", ""); clearTimeout(glideT); glideT = setTimeout(() => b.removeAttribute("data-vos-glide"), ms); }
  function glideScaled(ids, mutate) {                // (holdPlace: declared beside renderNow)
    glideMark(SPR_GROW.duration + 200 + 20 * ids.length);
    const s = stackRect();
    const items = [...new Set(ids.map(String))].map(id => ({ id, el: targetOf(pageOf(id)) })).filter(x => x.el && floating.has(x.id) && !minimized.has(x.id));
    { const olds = items.map(x => [x.el, frames.get(x.id)].filter(Boolean).flatMap(e => e.getAnimations())); for (const l of olds) for (const a of l) a.cancel(); }   // (all read, then all cancelled: one style pass)
    for (const x of items) { x.a = pxRect(x.id, s); holdPlace.set(x.id, x.a); }
    const q = zoomQ = [];
    try { mutate(); }                                // the change, drawn - these windows keep their old box meanwhile
    catch (e) { perf.errs.push("glide: " + (e?.message || e)); for (const x of items) if (holdPlace.get(x.id) === x.a) holdPlace.delete(x.id); zoomQ = null; for (const z of q) z.f(); render(); return; }   // (never left holding an old box)
    finally { zoomQ = null; }
    /* never stuck: whatever happens to the glide (cancelled, the page busy, a step lost), each window has its real size
       and zoom at the latest 1.5 s after the glide's end */
    setTimeout(() => { let any = false; for (const x of items) if (holdPlace.get(x.id) === x.a) { holdPlace.delete(x.id); for (const an of x.anims || []) an.cancel(); x.el.style.removeProperty("will-change"); any = true; } for (const z of q) if (!z.done) { z.done = true; z.f(); } if (any) render(); }, SPR_GROW.duration + 1500);
    const rad = items.length ? parseFloat(getComputedStyle(items[0].el).borderTopLeftRadius) || 12 : 12;
    const anims = [];
    for (const x of items) {
      if (!floating.has(x.id)) { holdPlace.delete(x.id); continue; }
      const a = x.a, b = pxRect(x.id, s);
      if (!a.w || !b.w) { holdPlace.delete(x.id); continue; }
      // one scale, just enough to COVER its new box, trimmed to it exactly (right and bottom) - it lands at its real size, so
      // nothing changes size once it has landed (1.0.405 fix: scaled by its width only, a taller new box was not reached:
      // it landed short, then grew)
      const k = Math.max(b.w / a.w, b.h / a.h), cutR = Math.max(0, a.w - b.w / k), cutB = Math.max(0, a.h - b.h / k);
      const to = `translate(${(b.x - a.x).toFixed(1)}px, ${(b.y - a.y).toFixed(1)}px) scale(${k.toFixed(4)})`;
      const opts = { ...SPR_GROW, fill: "forwards" };
      x.el.style.setProperty("will-change", "transform");
      x.anims = [x.el.animate([{ transformOrigin: "0 0", transform: "none", clipPath: `inset(0 0 0 0 round ${rad}px)` },
                               { transformOrigin: "0 0", transform: to, clipPath: `inset(0 ${cutR.toFixed(1)}px ${cutB.toFixed(1)}px 0 round ${(rad / k).toFixed(1)}px)` }], opts)];
      const f = frames.get(x.id);
      if (f) x.anims.push(f.animate([{ transformOrigin: `${RING}px ${RING}px`, transform: "none", opacity: 1 }, { transformOrigin: `${RING}px ${RING}px`, transform: to, opacity: 0 }], opts));
      anims.push(...x.anims.map(an => an.finished.catch(() => {})));
    }
    const live = items.filter(x => x.anims);
    const commit = x => {                              // its real size (and zoom) now, the glide's hold let go - in one frame
      holdPlace.delete(x.id);
      for (const z of q) if (z.id === x.id) { z.f(); z.done = true; }
      render();
      for (const an of x.anims) an.cancel();
      x.el.style.removeProperty("will-change");
    };
    Promise.race([Promise.all(anims), new Promise(r => setTimeout(r, SPR_GROW.duration + 400))]).then(() => {
      let i = 0;
      const step = () => {
        const x = live[i++];
        if (!x) { for (const z of q) if (!z.done) { z.done = true; z.f(); } return; }   // (anything else waiting: now)
        if (holdPlace.get(x.id) === x.a) commit(x); else for (const an of x.anims) an.cancel();   // (moved meanwhile - another drag, a newer shake: theirs)
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    if (!live.length) for (const z of q) { z.f(); z.done = true; }
  }
  function pipZoom(id, on) {
    if (zoomQ) { zoomQ.push({ id: String(id), f: () => { if (pip.includes(id) === on && floating.has(id)) pipZoomNow(id, on); } }); if (!on) { pipUserZoom.delete(id); delete zoomOf[id]; } return; }
    pipZoomNow(id, on);
  }
  function pipZoomNow(id, on) {
    // pinned: 75% (or the scale you gave it while pinned); out of the pin: 100% - nothing else to remember
    if (!on) { pipUserZoom.delete(id); delete zoomOf[id]; }
    webviewsOf(id).forEach(wv => {
      const pid = wv.closest(".webpageview")?.dataset.id || id;
      pipZoomWas.delete(pid); delete pageZoom[pid];
      zoomSet.delete(wv);
      setWebZoom(wv, on ? pinZoomFor(id) : 1);
    });
  }
  setTimeout(() => { for (const id of pip) pipZoom(id, true); }, 4000);   // held small before a restart: its page small again
  function pipOff(id) {
    const i = pip.indexOf(id);
    if (i < 0) return false;
    try { const f = curFloor(); if (f) floorOf.set(id, f); else floorOf.delete(id); } catch (e) {}   // (beta) a pin made a window again: on the floor you are on
    { const c = pipCorner.get(id) || "bl"; pinMem.set(id, { c, w: Math.round(pipW.get(id) || 0) || undefined, h: Math.round(pipH.get(id) || 0) || undefined,
        o: pip.filter(p => (pipCorner.get(p) || "bl") === c).indexOf(id) }); }   // its place, for the next time
    pip.splice(i, 1); pipZoom(id, false); pipH.delete(id); pipW.delete(id); pipAspect.delete(id); pipCorner.delete(id);
    raise(id);                                                       // out of the pin: in front of the others
    persist(id);
    return true;
  }
  /* hold the yellow button of a full-screen page: it becomes a window again, then held small (55%) */
  async function holdSmallFromFull(id) {
    const page = pageOf(id);
    if (!page || floating.has(id)) return;
    await act("zoom", page);                                         // a window on this desktop (the green button's way back)
    await new Promise(r => setTimeout(r, 20));                      // (1.0.428: the window has its size by then - act waits for the motion)
    if (floating.has(id) && !pip.includes(id)) holdAct("minimize", id);
  }
  /* hold the green button: a new desktop, the window moves there and fills it (a full-screen app, as in macOS) */
  async function fullOnNewDesk(win) {
    if (fullOnNewDesk.busy) return;
    fullOnNewDesk.busy = true;
    try {
      const page = pageOf(splitFocus.get(win) || win);
      if (!page) return;
      // 1. it grows to fill the screen, here (the green button's own animation: a full-screen page now)
      const ids = [...new Set([String(page.dataset.id), ...(isTiled(page) && groupFloat.has(win) ? membersOf(page) : [])])];
      await act("zoom", page);
      await new Promise(r => setTimeout(r, 20));                      // (it has grown - 1.0.428: act waits for the motion)
      // 3. a new desktop, the page moves into it, and you go with it (it stays on the screen all the way)
      const list = (await prefGet("vivaldi.workspaces.list")) || [];
      const ws = await newDesk(list, true);
      if (ws == null) return;
      deskInfo = null;
      let fresh = list;
      for (let i = 0; i < 30; i++) { fresh = (await prefGet("vivaldi.workspaces.list")) || list; if (fresh.some(w => sameWs(w.id, ws))) break; await new Promise(r => setTimeout(r, 50)); }
      const cur = curWs();
      pend(ids, ws);
      await tpMove(ids, ws);
      if (!(await arrivedAt(ids, ws, 1500))) { await tpMove(ids, ws); await arrivedAt(ids, ws, 1200); }
      await switchWs({ id: ws, name: fresh.find(w => sameWs(w.id, ws))?.name || "Desktop" }, fresh);
      chrome.tabs.update(Number(ids[0]), { active: true }, () => void chrome.runtime.lastError);
      for (const i of ids) { floating.delete(i); persist(i); }       // a full-screen app there: never a window again by itself
      deskInfo = null; deskIndicatorNow();
      if (wsStrip) openWsStripNow({ refresh: true });                 // the desktops panel shows the new one
      queueRender();
    } catch (e) { wsErr("full screen on a new desktop", e); }
    finally { fullOnNewDesk.busy = false; }
  }
  function holdAct(what, win) {
    if (what === "close") return toggleFocus(splitFocus.get(win) || win);   // 1.0.430: the red one held: focus mode (again: it ends)
    if (what === "res") { const pg = pageOf(win); if (pg) act("res", pg); return; }   // 1.0.349: the grey one held: its page size (a click: light <-> dark)
    const el = targetOf(pageOf(win));
    if (!el || !floating.has(win)) return;
    raise(win); activate(splitFocus.get(win) || win);
    const others = [...floating].filter(p => p !== win && !minimized.has(p) && !awayWs(p)).map(p => targetOf(pageOf(p)));   // the stack, and Bento closing / opening the gap, glide too
    if (what === "zoom") { pipOff(win); cover = null; fullOnNewDesk(win); return; }   // held: a desktop of its own, the app full screen there
    else {
      if (!pinP.on && !pip.includes(win)) return;
      const r = el.getBoundingClientRect();                          // (55% of the Vivaldi window: pipRect)
      flip([el, ...others], () => {
        if (!pipOff(win)) {
          if (cover === win) cover = null;
          pinBack(win, null, r);                                     // where it was pinned last (else the bottom left, 300 wide)
          persist(win);
        }
        render();
      });
    }
  }
  // 1.0.504: PIN AN APP FROM ELSEWHERE - as its yellow button held: an AI popup held on its yellow button becomes a pinned app
  // (its chat page in a tab of its own), with all a pinned app's ways. Waits for the new tab to be a window first
  // 1.0.506: AN AI CHAT PINNED - still its popup (not an app), at a pinned app's size: its side's width (the pinned apps'),
  // in a corner; the pinned apps of that side make room for it, and its width is theirs (one width a side)
  window.vosPipDock = {
    rect: () => { const r = stackRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; },
    margin: MARGIN, startW: PIP_START_W,
    sideW: side => { const o = pip.find(p => (pipCorner.get(p) || "bl")[1] === side && pipW.has(p) && !awayWs(p) && !minimized.has(p)); return o ? Math.round(pipW.get(o)) : null; },
    setSideW: (side, W) => { let n = 0; for (const p of pip) if ((pipCorner.get(p) || "bl")[1] === side && !awayWs(p)) { pipW.set(p, W); if (pipH.has(p)) pipAspect.set(p, pipH.get(p) / W); n++; } if (n) render(); },
    slot: (c, w) => slotShow(c ? emptySlot(c, Math.round(w)) : null),   // the line where it will sit (as a pinned app's drag shows)
    reserve: (key, v) => { const o = pipReserve.get(key); if (!v && !o) return; if (v && o && o.c === v.c && Math.abs(o.h - v.h) < 1 && Math.abs((o.w || 0) - (v.w || 0)) < 1) return;
      if (v) pipReserve.set(key, { c: v.c, h: Math.round(v.h), w: Math.round(v.w || 0) || null, set: v.set }); else pipReserve.delete(key); render(); },
    line: (key, ev) => { const el = document.querySelector(`.vos-pip-hdiv[data-a="ai:${key}"], .vos-pip-hdiv[data-b="ai:${key}"]`); if (!el) return false; aiRowResize(ev, el.dataset.a, el.dataset.b); return true; },   // 1.0.513: its inner edge, on the line with a pinned app: that line
    area: () => { const s = stackRect(), a = bArea(s, true); return { left: s.left + a.x, top: s.top + a.y, width: a.w, height: a.h }; },   // 1.0.513: full screen (beside the pinned apps)
    edge: (x, y) => { const s = stackRect(); if (!pinP.on || !pinP.drag || y < s.top || y > s.bottom) return null; const side = x - s.left < 28 ? "l" : s.right - x < 28 ? "r" : null;   // 1.0.513: a popup dragged to a side: pinned there
      return side ? (y - s.top < s.height / 2 ? "t" : "b") + side : null; },
  };
  /* 1.0.560: SETTINGS > PIN APPS. Pin Apps off: what is pinned becomes a window again */
  function pinsTold() {
    dispatchEvent(new Event("vos-pins")); if (pinP.on || !pip.length) return;
    const l = [...pip], seen = l.filter(p => !awayWs(p) && !minimized.has(p) && !offFloor(p));
    glideMark(SPR_GROW.duration + 150);
    flip(seen.map(p => targetOf(pageOf(p))).filter(Boolean), () => zoomsAfter(() => { for (const p of l) { pipOff(p); persist(p); } render(); }));
  }
  const pinsRead = (v, told) => { try { const o = JSON.parse(v || "{}"), was = JSON.stringify(pinP); for (const k in pinP) pinP[k] = k === "how" ? (o.how === "min" ? "min" : "pin") : o[k] !== false; if (told && was !== JSON.stringify(pinP)) pinsTold(); } catch (e) {} };
  setTimeout(() => vstore.get("vosPins").then(v => { pinsRead(v); dispatchEvent(new Event("vos-pins")); if (!pinP.on) setTimeout(pinsTold, 4500); }), 0);
  try { chrome.storage.onChanged.addListener((ch, a) => { if (a === "local" && "vosPins" in ch) pinsRead(ch.vosPins.newValue, true); }); } catch (e) {}   // (the other windows)
  window.vosPins = { get: k => pinP[k], set(k, v) { if (k === "how") v = v === "min" ? "min" : "pin"; else v = !!v; if (pinP[k] === v) return; pinP[k] = v; vstore.set("vosPins", JSON.stringify(pinP)); pinsTold(); } };
  window.vosPinApp = async id => {
    id = String(id); if (!pinP.on) return false;
    for (let i = 0; i < 80 && !(floating.has(id) && targetOf(pageOf(id))); i++) await new Promise(r => setTimeout(r, 100));
    if (!floating.has(id)) return false;
    if (!pip.includes(id)) holdAct("minimize", id);
    return pip.includes(id);
  };
  /* 1.0.242: the window buttons (title bar hidden, normal and pinned): the pointer just OUTSIDE a top corner - or on the top
     edge near it - shows that corner's buttons (left: the coloured ones, right: the scale one). A press there still resizes;
     they go again once the pointer is neither there nor on them */
  /* 1.0.281: a normal window's buttons (title bar hidden) live on their own floating pill - the app's icon, then the
     traffic lights and the scale button - drawn above everything, the tab bar too. Only the pointer at the window's top
     left corner (just outside it, or on the top edge near it) brings it: no blink from the page's top strip. It sits just
     above the window (inside its corner when there is no room), follows it, and goes once the pointer leaves both. */
  let wctl = null, wctlFor = null, cornerH = null, wctlTick = 0;
  const wctlEl = () => {
    const host = stack(); if (!host) return null;                     // 1.0.377: among the windows - at its window's own level
    if (wctl && wctl.parentElement === host) return wctl;
    wctl?.remove();
    wctl = document.createElement("div"); wctl.className = "vos-wctl ft-titlebar";
    /* 1.0.375: A TITLE BAR, REVEALED - the corner no longer brings a floating icon: the window's own title bar slides down
       over its top (its buttons at the left, its app's icon and title in the middle), and goes back up once the pointer
       leaves it */
    wctl.setAttribute("data-bar", "");
    wctl.innerHTML = ctlHtml("win") + `<div class="vos-tb-mid"><span class="vos-wctl-ic"><img alt=""></span><span class="vos-tb-title"></span></div>`;
    host.appendChild(wctl);
    return wctl;
  };
  let wctlOutT = 0;
  addEventListener("click", e => {                                // 1.0.293: a button clicked: gone quickly (its window's own animation is next)
    if (!wctl || !wctl.contains(e.target) || !e.target.closest?.(".vos-pc")) return;
    if ((btnHeldAt && Date.now() - btnHeldAt < 1500) || e.target.closest('[data-act="res"]')) return;   // 1.0.298: a hold (its look changed) or the scale: they stay
    const b = wctl; b.removeAttribute("data-out"); b.setAttribute("data-gone", ""); b.removeAttribute("data-on");
    wctlFor = null; cornerH = null; clearInterval(wctlTick); clearTimeout(wctlOutT);
    wctlOutT = setTimeout(() => b.removeAttribute("data-gone"), 120);
    wctlMute = Date.now() + 900;                                     // 1.0.294: not back while its window animates (the pointer is still there)
  }, true);
  let wctlMute = 0;
  /* 1.0.369: AS A PINNED APP'S - the corner brings the app's icon alone; its buttons unroll only with the pointer on the icon
     (a little round it too), stay while it is on them, and roll back into the icon when it leaves (the icon stays) */
  let wctlBtnT = 0;
  const wctlBtnsOn = () => { if (!wctl?.hasAttribute("data-on") || wctl.hasAttribute("data-btns")) return; clearTimeout(wctlBtnT); wctl.removeAttribute("data-btns-out"); wctl.setAttribute("data-btns", ""); };
  const wctlBtnsOff = () => { if (!wctl?.hasAttribute("data-btns")) return; const b = wctl; b.removeAttribute("data-btns"); b.setAttribute("data-btns-out", ""); clearTimeout(wctlBtnT); wctlBtnT = setTimeout(() => b.removeAttribute("data-btns-out"), 170); };   // 1.0.401 perf: x0.75 rounded up (was 220)
  let wctlJoined = null, wctlJoinT = 0;
  const wctlJoin = el => { clearTimeout(wctlJoinT); if (wctlJoined === el) return; wctlJoined?.removeAttribute("data-vos-tbon"); wctlJoined = el; el?.setAttribute("data-vos-tbon", ""); };
  const wctlOff = () => {
    clearTimeout(wctlJoinT); wctlJoinT = setTimeout(() => wctlJoin(null), 180);   // 1.0.401 perf: x0.75 rounded up (was 230)   // (1.0.383: its corners round again once the strip is back down)                                           // 1.0.289: they go as they came, backwards (the pill back into the circle, the circle down)
    if (wctl?.hasAttribute("data-on")) { wctl.setAttribute("data-out", ""); clearTimeout(wctlOutT); const b = wctl; wctlOutT = setTimeout(() => { b.removeAttribute("data-out"); b.removeAttribute("data-btns"); b.removeAttribute("data-btns-out"); }, 290); }   // 1.0.401 perf: x0.75 rounded up (was 380) - .vos-wctl[data-out]
    wctl?.removeAttribute("data-on"); wctlFor = null; cornerH = null; clearInterval(wctlTick);
  };
  const wctlPlace = () => {
    if (!wctl || !wctlFor) { wctlWin = null; return false; }
    const el = targetOf(pageOf(wctlFor)); wctlWin = el || null;
    if (!el || !floating.has(wctlFor) || minimized.has(wctlFor) || (el.hasAttribute("data-ft-pip") && !pinBare()) || (el.hasAttribute("data-ft-cover") && !pinsHere())) return false;
    if (wctl.hasAttribute("data-bar")) {                              // 1.0.375: the title bar - over the window's top, its width
      if (el.checkVisibility?.({ visibilityProperty: true }) === false) return false;   // (its window hidden: the bar goes too)
      const w = el.getBoundingClientRect(), R = wctlRadius(el);
      const pl = macLights() && w.top < 40 && w.left < 84 ? Math.round(84 - w.left) : 0;   // (not under Vivaldi's own buttons)
      const pr = winLights() && w.top < 40 && w.right > innerWidth - 150 ? Math.round(w.right - (innerWidth - 150)) : 0;
      const st = wctl.style, set = (k, v) => { if (st.getPropertyValue(k) !== v) st.setProperty(k, v); };
      /* 1.0.376: ABOVE the window, rising up from behind it (thin); inside its top only when there is no room above it */
      /* 1.0.377: AT ITS WINDOW'S LEVEL - among the windows, with its window's z: a window over it covers it, as it covers
         the window; the page area's coordinates */
      const S = wctl.parentElement?.getBoundingClientRect() || { left: 0, top: 0 };
      /* 1.0.379: full screen with pinned apps: down from the top of the screen over it (its only room); otherwise above it
         only - no room above: none */
      const cov = el.hasAttribute("data-ft-cover"), up = !cov && w.top - 26 >= S.top; if (!up && !cov) return false;   // 1.0.378: never inside a normal one
      if (wctl.hasAttribute("data-in") !== !up) wctl.toggleAttribute("data-in", !up);
      wctlJoin(up && !(bento.on && bento.rects.has(wctlFor)) ? el : null);   // 1.0.383: one with its window (no corners between them)
      /* 1.0.379: BEHIND ITS WINDOW - its window's z, just before it among the windows (it rises from behind it; windows over
         it cover it). In Bento (windows side by side) and full screen: over every window */
      const over = cov || (bento.on && bento.rects.has(wctlFor));
      if (wctl.hasAttribute("data-over") !== over) wctl.toggleAttribute("data-over", over);
      const host = wctl.parentElement;
      if (!over && el.parentElement === host && wctl.nextElementSibling !== el) host.insertBefore(wctl, el);
      const z = over ? "2147482000" : (el.style.getPropertyValue("z-index") || getComputedStyle(el).zIndex || "100");
      if (st.getPropertyValue("z-index") !== z) st.setProperty("z-index", z, "important");
      const P = (wctl.offsetParent || wctl.parentElement)?.getBoundingClientRect() || S;   // (absolute: from its positioned container)
      set("left", Math.round(w.left - P.left) + "px"); set("top", Math.round((up ? w.top - 26 : w.top) - P.top) + "px"); set("width", Math.round(w.width) + "px");
      set("--vos-tb-r", Math.round(R) + "px"); set("--vos-tb-pl", pl + "px"); set("--vos-tb-pr", pr + "px");
      set("--vos-tb-h", Math.round(w.height) + "px");                 // 1.0.380: it reaches down behind the whole window
      return true;
    }
    const w = el.getBoundingClientRect(), H = 24, up = w.top >= H + 8;   // 1.0.282: the app's circle (24px), as a pinned app's
    const R = Math.max(up ? 0 : 6, Math.round(wctlRadius(el) / 2));   // 1.0.350: in from its rounded corner - the corner itself stays free to resize from (1.0.352: half of it)
    let lx = w.left + R; const ty0 = up ? w.top - H - 6 : w.top + 6;
    if (wctlSide === "r") {                                           // 1.0.349: from its top-right corner - mirrored, ending at its right edge
      lx = w.right - R - wctlW;
      if (winLights() && ty0 < 44 && lx + wctlW > innerWidth - 150) lx = innerWidth - 150 - wctlW;   // (not under Vivaldi's own buttons on Windows)
    }
    else if (macLights() && ty0 < 44 && lx < 84) lx = 84;             // 1.0.320: not under Vivaldi's own buttons - just past them
    wctl.style.left = Math.round(lx) + "px";
    wctl.style.top = Math.round(up ? w.top - H - 6 : w.top + 6) + "px";
    wctl.toggleAttribute("data-in", !up);
    return true;
  };
  let wctlSide = "l", wctlW = 0;
  wctlSyncFn = () => { if (wctlFor && wctl?.hasAttribute("data-on")) wctlPlace(); };
  const wctlRadius = el => { const v = parseFloat(getComputedStyle(el).borderTopLeftRadius); return v >= 0 && v < 60 ? v : 17; };
  const WCTL_REACH = 72;                                            // 1.0.350: how far along its top strip, from a corner, the pointer brings them (was 120)
  function wctlShow(id, side = "l") {
    if (Date.now() < wctlMute) return;
    const b = wctlEl(); if (!b) return;
    if (wctlFor === id && b.hasAttribute("data-on") && (wctlSide === side || b.hasAttribute("data-bar"))) { wctlSide = side; return; }   // (1.0.375: the title bar: one for both corners)
    wctlFor = id; b.dataset.ftPage = id; wctlSide = side; b.toggleAttribute("data-side-r", side === "r");
    clearTimeout(wctlBtnT); b.removeAttribute("data-btns"); b.removeAttribute("data-btns-out");   // 1.0.369: the icon alone at first
    const t = groupFloat.has(id) ? (splitFocus.get(id) || id) : id;
    const iconOf = x => appPic(x);                                   // (1.0.372: its tab bar icon - never the page's big one)
    let src = iconOf(t);
    /* 1.0.338: a window holding a split: every app's icon side by side in one pill (as a pinned split's, upright there) */
    { const ic = b.querySelector(".vos-wctl-ic"), mem = groupFloat.has(id) ? membersOf(pageOf(id)) : [], multi = mem.length > 1, want = multi ? mem.length : 1;
      const imgs = () => [...ic.querySelectorAll(":scope > img")];
      while (imgs().length < want) { const x = document.createElement("img"); x.alt = ""; ic.appendChild(x); }
      while (imgs().length > want) imgs().pop().remove();
      ic.toggleAttribute("data-multi", multi); ic.__vosIds = multi ? mem : null;
      if (multi) mem.forEach((m, i) => { const v = iconOf(m), x = imgs()[i]; if (v && x.getAttribute("src") !== v) x.src = v; x.style.visibility = v ? "" : "hidden"; });
      else imgs()[0].style.visibility = ""; }
    const im = b.querySelector(".vos-wctl-ic img");
    if (src && !b.querySelector(".vos-wctl-ic[data-multi]") && im.getAttribute("src") !== src) im.src = src;   // 1.0.360: a joined pill: each slot its own app's picture (the front app's no longer written into the first)
    b.querySelector(".vos-wctl-ic").toggleAttribute("data-empty", !src);
    wctl.removeAttribute("data-fade"); wctlLook(id);                   // 1.0.381: it comes in its look at once - no fade from the last window's
    clearTimeout(wctlFadeT); wctlFadeT = setTimeout(() => { if (wctlFor === id) wctl?.setAttribute("data-fade", ""); }, 450);   // (1.0.293: its window's own look - 1.0.347: a split's, the app in front)
    if (b.querySelector(".vos-wctl-ic").hasAttribute("data-multi")) { const ic = b.querySelector(".vos-wctl-ic");
      for (const a of ["data-plate", "data-tint", "data-vos-dim"]) ic.removeAttribute(a);
      for (const v of ["--vos-tint", "--vos-tint-d", "--vos-tint-l"]) ic.style.removeProperty(v);
      ic.removeAttribute("data-empty"); skinMulti(ic, ic.__vosIds || [], splitFocus.get(id)); }
    else { mirrorTab(b.querySelector(".vos-wctl-ic"), b.querySelector(".vos-wctl-ic img"), t);   // 1.0.307: its tab's circle
    { const plate = "", ic = b.querySelector(".vos-wctl-ic");         // (1.0.365: no plate - its page's look)
      if ((ic.dataset.plate || "") !== plate) { if (plate) ic.dataset.plate = plate; else delete ic.dataset.plate; }
      const tb = document.getElementById("tab-" + t), k = tb?.getAttribute("data-vos-tint") || "", c = tb?.style.getPropertyValue("--vos-tint") || "";   // 1.0.301: its tab's tint
      if ((ic.dataset.tint || "") !== k) { if (k) ic.dataset.tint = k; else delete ic.dataset.tint; }
      if (ic.style.getPropertyValue("--vos-tint") !== c) { if (c) ic.style.setProperty("--vos-tint", c); else ic.style.removeProperty("--vos-tint"); }
      for (const v of ["--vos-tint-d", "--vos-tint-l"]) { const x = tb?.style.getPropertyValue(v) || ""; if (ic.style.getPropertyValue(v) !== x) { if (x) ic.style.setProperty(v, x); else ic.style.removeProperty(v); } } } }
    wctlTitle(t);
    const g = b.querySelector('[data-act="res"]'), pct = Math.round((zoomOf[id] || 1) * 100), tip = `Light / dark - hold: page size (${pct}%)`;
    if (g.title !== tip) g.title = tip;
    wctlW = b.offsetWidth || 120;                                      // (its width, once - for the right corner)
    if (!wctlPlace()) return wctlOff();
    clearTimeout(wctlOutT); b.removeAttribute("data-out"); b.removeAttribute("data-gone");
    b.removeAttribute("data-on"); void b.offsetWidth; b.setAttribute("data-on", "");
    const follow = () => { if (wctlFor !== id) return; if (!wctlPlace()) return wctlOff(); requestAnimationFrame(follow); };
    requestAnimationFrame(follow);
    clearInterval(wctlTick);
    wctlTick = setInterval(() => {                                   // (over the page the browser hears no moves: checked here)
      if (wctlFor !== id) return clearInterval(wctlTick);
      wctlTitle(groupFloat.has(id) ? (splitFocus.get(id) || id) : id);   // (1.0.375: kept up to date - a page loading, a split's other app)
      if (!wctlHeld && !wctl.matches(":hover")) wctlBtnsOff();         // 1.0.369: off the icon and its buttons: they roll back in
      if (wctlHeld || wctl.matches(":hover")) return;
      /* 1.0.382: ONCE ON SHOW, A WIDE MARGIN KEEPS IT - the pointer anywhere within 48px around its bar (beside it, above it,
         and 40px down over its window's top edge - not in its page) */
      if (wctl.hasAttribute("data-bar") && wctlXY && !document.querySelector("webview:hover")) {
        const r = wctl.getBoundingClientRect(), [x, y] = wctlXY, top = r.top, bot = wctl.hasAttribute("data-in") ? r.bottom : r.top + 26;
        if (x >= r.left - 48 && x <= r.right + 48 && y >= top - 48 && y <= bot + 40) return; }
      if (cornerH?.matches(":hover") && inCorner(id)) return;           // 1.0.348: on its top strip - but only at its corner (further right along it: gone)
      if (document.querySelector(`.ft-frame[data-ft-for="${CSS.escape(id)}"] > .ft-resize:is(.ft-tl, .ft-l, .ft-t, .ft-tr, .ft-r):hover`) && inCorner(id)) return;   // (1.0.358: its top-right corner too)   // (1.0.311: on its edge, between the strip and them)
      { const p = wctlXY, el = targetOf(pageOf(id));                   // 1.0.374: still just outside its top corner (over the desktop): it stays
        if (p && el && !document.querySelector("webview:hover") && !p[2]?.closest?.("[data-ft-float]")) { const r = el.getBoundingClientRect();
          if (p[1] >= r.top - 36 && p[1] <= r.top + 2 && (wctlSide === "r" ? p[0] <= r.right + 24 && p[0] > r.right - WCTL_REACH : p[0] >= r.left - 24 && p[0] < r.left + WCTL_REACH)) return; } }
      wctlOff();
    }, 200);
  }
  const wctlTitleOf = t => { fetchTitle(t); const tb = document.getElementById("tab-" + t), raw = tb?.querySelector(".title")?.textContent || titles.get(t) || "";
    return /^(chrome|vivaldi|about):/i.test(raw) ? "" : raw.trim(); };
  /* 1.0.380: the title bar's colours = its window's look, always light or dark (solid - never see-through) */
  let wctlFadeT = 0;
  function wctlLook(id) {
    if (!wctl) return; const mem = groupFloat.has(id) ? membersOf(pageOf(id)) : [];
    const lk = mem.length > 1 ? splitTone(mem) : appTone(lookPane(id));
    if (wctl.getAttribute("data-vos-look") !== lk) wctl.setAttribute("data-vos-look", lk);
    { const vv = mem.length <= 1 && vivPage(lookPane(id)); if (wctl.hasAttribute("data-vos-viv") !== vv) wctl.toggleAttribute("data-vos-viv", vv); }   // 1.0.410: Settings: no dark button
    /* 1.0.383: THE WINDOW'S OWN TOP - its strip in its page's top colour (a split: the app in front) */
    const pg = pageOf(mem.length > 1 ? (splitFocus.get(id) || mem[0]) : id), c = pg?.__vosTopBg || "";
    if (wctl.style.getPropertyValue("--vos-tb-bg") !== c) { if (c) wctl.style.setProperty("--vos-tb-bg", c); else wctl.style.removeProperty("--vos-tb-bg"); }
  }
  function wctlTitle(t) {                                            // 1.0.375: the title bar's text - its app's page title
    const el = wctl?.querySelector(".vos-tb-title"); if (!el) return;
    const v = wctlTitleOf(t);
    if (el.textContent !== v) el.textContent = v;
    if (wctlFor) { wctlItems(wctlFor); wctlLook(wctlFor); }
  }
  /* 1.0.378: A SPLIT'S TITLE BAR - each app's own icon beside its own title, side by side (the app in front brighter);
     no joined pill */
  function wctlItems(id) {
    const mid = wctl?.querySelector(".vos-tb-mid"); if (!mid) return;
    const mem = groupFloat.has(id) ? membersOf(pageOf(id)) : [], multi = mem.length > 1;
    if (mid.hasAttribute("data-multi") !== multi) mid.toggleAttribute("data-multi", multi);
    let box = mid.querySelector(":scope > .vos-tb-items");
    if (!box) { box = document.createElement("span"); box.className = "vos-tb-items"; mid.appendChild(box); }
    if (!multi) { if (box.childElementCount) box.textContent = ""; return; }
    while (box.childElementCount < mem.length) { const it = document.createElement("span"); it.className = "vos-tb-item"; it.innerHTML = `<span class="vos-wctl-ic vos-tb-ic"><img alt=""></span><span class="vos-tb-t"></span>`; box.appendChild(it); }
    while (box.childElementCount > mem.length) box.lastElementChild.remove();
    const front = String(splitFocus.get(id) ?? "");
    mem.forEach((m, i) => {
      const it = box.children[i], ic = it.firstElementChild, im = ic.firstElementChild, tt = it.lastElementChild;
      const v = appPic(m); if (v && im.getAttribute("src") !== v) im.src = v;
      const vis = v ? "" : "hidden"; if (im.style.visibility !== vis) im.style.visibility = vis;
      mirrorTab(ic, im, m);
      const t = wctlTitleOf(m); if (tt.textContent !== t) tt.textContent = t;
      const f = String(m) === front; if (it.hasAttribute("data-front") !== f) it.toggleAttribute("data-front", f);
    });
  }
  function inCorner(id) {                                            // 1.0.348: the pointer at the window's top-left corner (where they came from) - not further along
    const el = targetOf(pageOf(id)), p = wctlXY; if (!el || !p) return false;
    const w = el.getBoundingClientRect(), reach = (macLights() && w.top < 44 && w.left < 84 ? 84 - w.left + WCTL_REACH : WCTL_REACH) + 40;
    if (p[1] <= w.top - 50 || p[1] >= w.top + 44) return false;
    if (wctlSide === "r") return p[0] < w.right + 30 && w.right - p[0] < (wctl?.hasAttribute("data-bar") ? reach : Math.max(reach, wctlW + 40));   // (1.0.382: the title bar: its corner only)   // 1.0.349: its top-right corner
    return p[0] > w.left - 30 && p[0] - w.left < reach;
  }
  const WCTL_LIVE = false;                                           // 1.0.401 perf: the corner title bar is off (1.0.394) - one switch for wctlOk and the move watcher below
  addEventListener("pointermove", ev => {
    if (ev.buttons || ev.pointerType === "touch") return;
    const t = ev.target;
    if (wctl && wctl.contains(t)) { wctlBtnsOn(); wctlCursor(ev); return; }          // 1.0.370: on its icon or where its buttons come (all their area) - its buttons
    wctlXY = [ev.clientX, ev.clientY, t];
    if (mission || lpOn()) return;
    /* 1.0.311: FROM INSIDE ONLY - the strip along the window's own top, at its corner (a window: its left end; a pinned app:
       the end its circle is at). Not from outside it */
    let bar = t?.closest?.("[data-ft-float][data-ft-notitle] > .ft-titlebar"), el = bar?.parentElement, id = bar?.dataset.ftPage && winOf(bar.dataset.ftPage);
    if (!bar) {                                                       // 1.0.358: from its very corners too (its top corners and edge - they still resize when dragged)
      const h = t?.closest?.(".ft-frame > .ft-resize"), fid = h && /^(tl|t|tr)$/.test(h.dataset.edge || "") ? h.parentElement?.dataset.ftFor : null;
      const pe = fid && floating.has(fid) ? targetOf(pageOf(fid)) : null;
      if (pe?.matches?.("[data-ft-float][data-ft-notitle]")) { el = pe; id = fid; bar = pe.querySelector(":scope > .ft-titlebar"); }
    }
    if (!bar && WCTL_LIVE && !t?.closest?.("[data-ft-float], .vos-wctl, .vos-pin-badge, .vos-mc-icons, #tabs-container, .toolbar")) {   // 1.0.401 perf: (off with wctlOk: no box read per window on every move)
      /* 1.0.374: the pointer just OUTSIDE a window's top corner (up to 36px above it, 24px beside it) brings its icon too -
         the top-most window there, a normal one */
      const X = ev.clientX, Y = ev.clientY;
      for (const z of [...zOrder].reverse()) {
        const e2 = targetOf(pageOf(z)); if (!e2 || minimized.has(z) || awayWs(z) || offFloor(z) || !e2.matches("[data-ft-float][data-ft-notitle]") || e2.hasAttribute("data-ft-pip")) continue;
        const r = e2.getBoundingClientRect(); if (Y < r.top - 36 || Y > r.top + 2) continue;
        const reachL = Math.min(macLights() && r.top < 44 && r.left < 84 ? 84 - r.left + WCTL_REACH : WCTL_REACH, r.width / 2);
        if (X >= r.left - 24 && X < r.left + reachL) { if (wctlOk(z, e2)) { cornerH = e2.querySelector(":scope > .ft-titlebar"); wctlShow(z); } return; }
        if (r.width > 300 && X <= r.right + 24 && X > r.right - Math.min(WCTL_REACH, r.width / 2)) { if (wctlOk(z, e2)) { cornerH = e2.querySelector(":scope > .ft-titlebar"); wctlShow(z, "r"); } return; }
      }
    }
    if (!bar || !el || !id) return;
    if (!WCTL_LIVE && !el.hasAttribute("data-ft-pip")) return;      // 1.0.401 perf: only a pinned app's corner can act here now - no box read for nothing
    const w = el.getBoundingClientRect();
    if (el.hasAttribute("data-ft-pip")) {
      const side = (pipCorner.get(id) || "bl")[1], near = side === "r" ? ev.clientX - w.left < 56 : w.right - ev.clientX < 56;   // (its circle's end - 1.0.317: a smaller stretch of it)
      if (near) pinShow(id, bar);
      return;
    }
    const reach = Math.min(macLights() && w.top < 44 && w.left < 84 ? 84 - w.left + WCTL_REACH : WCTL_REACH, w.width / 2);   // 1.0.320: part of its corner under Vivaldi's own buttons: the strip reaches past them (1.0.350: at most half of it)
    if (wctlOk(id, el) && ev.clientX - w.left < reach) { cornerH = bar; wctlShow(id); }
    else if (wctlOk(id, el) && w.right - ev.clientX < Math.min(WCTL_REACH, w.width / 2) && w.width > 300) { cornerH = bar; wctlShow(id, "r"); }   // 1.0.349: its top-right corner - the same, mirrored
  }, { capture: true, passive: true });
  let pinShown = null, pinShowT = 0;
  function pinShow(id, bar) {                                        // a pinned app's circle and buttons, brought from inside its corner
    const b = pinBadges.get(id); if (!b || badgeHeld === id) return;   // (held by its circle: no buttons)
    if (pinShown && pinShown !== b) pinShown.removeAttribute("data-show");
    pinShown = b; if (!b.hasAttribute("data-show")) b.setAttribute("data-show", "");
    setStyle(b, "z-index", "2147483000");                            // 1.0.412: over every window while it is out (a full screen app beside it too)
    clearInterval(pinShowT);
    pinShowT = setInterval(() => {                                   // (kept while the pointer is on its corner, its circle or its buttons)
      if (b.matches(":hover") || bar?.matches(":hover") || b.__vosHover || badgeHeld === id) return;
      b.removeAttribute("data-show"); if (pinShown === b) pinShown = null; clearInterval(pinShowT); queueRender();   // (1.0.412: back to its own height)
    }, 200);
  }
  let wctlXY = null, wctlHeld = false;
  /* 1.0.382: A WINDOW MOVED OR RESIZED BY ITSELF (its own top strip, its edges): no title bar - gone at once, and not
     brought back until let go (only a press on the title bar itself moves or resizes with it on show) */
  addEventListener("pointerdown", e => {
    if (e.button !== 0 || (wctl && wctl.contains(e.target))) return;
    const h = e.target?.closest?.(".ft-frame > .ft-resize, [data-ft-float] > .ft-titlebar"); if (!h) return;
    if (wctl?.hasAttribute("data-on")) wctlOff();
    wctlMute = Infinity;
    const up = ev => { if (ev.pointerId !== e.pointerId) return; wctlMute = Date.now() + 250; removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true); };
    addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
  }, true);
  addEventListener("pointerdown", e => {                          // 1.0.284: the circle is a handle, as a pinned app's - pressed, its window moves
    if (e.button !== 0 || !wctl || !wctlFor || !wctl.contains(e.target) || e.target?.closest?.(".vos-pc") || (!wctl.hasAttribute("data-bar") && !e.target?.closest?.(".vos-wctl-ic"))) return;
    const id = wctlFor, el = targetOf(pageOf(id)); if (!el || mission || lpOn()) return;
    const edge = wctlEdge(e);                                          // 1.0.378: on its edge - its window resizes from there
    if (!edge && wctl.hasAttribute("data-bar") && doublePress(e, id)) return;   // 1.0.375: twice on the title bar - as a title bar's
    wctlHeld = true;                                                 // 1.0.287: held: the circle and its buttons stay, moving with the window
    const up = ev => { if (ev.pointerId !== e.pointerId) return; wctlHeld = false; removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true); };
    addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
    startGesture(e, el, edge || "move");
  }, true);
  /* 1.0.378: THE TITLE BAR RESIZES ITS WINDOW TOO - its top edge (and a little above it), its top corners and its sides,
     as the window's own edges (which it sits over) */
  function wctlEdge(ev) {
    if (!wctl?.hasAttribute("data-bar") || ev.target?.closest?.(".vos-pc")) return null;
    const r = wctl.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top, C = 14;   // 1.0.382: its top corners only
    if (y >= C) return null;
    return x < C ? "tl" : r.width - x < C ? "tr" : null;
  }
  const WCTL_CUR = { t: "ns-resize", tl: "nwse-resize", tr: "nesw-resize", l: "ew-resize", r: "ew-resize" };
  function wctlCursor(ev) {
    if (!wctl?.hasAttribute("data-bar") || ev.buttons) return;
    const c = WCTL_CUR[wctlEdge(ev)] || "";
    if (wctl.style.getPropertyValue("cursor") !== c) { if (c) wctl.style.setProperty("cursor", c, "important"); else wctl.style.removeProperty("cursor"); }
  }
  const pinBare = () => false;
  const winLights = () => { const b = browserEl(); return !!b && b.classList.contains("win") && !b.classList.contains("fullscreen"); };   // (1.0.349: Vivaldi's own buttons, top right, on Windows)
  const macLights = () => { const b = browserEl(); return !!b && b.classList.contains("mac") && !b.classList.contains("fullscreen"); };   // (Vivaldi's own buttons on show, top left)                                     // (1.0.308: a pinned app's own circle comes at its corner instead)                  // 1.0.302: pinned apps without their circle (Bento, or a window full beside them):
  const pinsHere = () => pip.some(p => !awayWs(p) && !minimized.has(p));   // 1.0.379: pinned apps on show on this desktop
  const wctlOk = (id, el) => WCTL_LIVE && floating.has(id) && !offFloor(id) &&   /* 1.0.394: a full screen window has its own title bar now */ el.hasAttribute("data-ft-notitle") && el.hasAttribute("data-ft-cover") && pinsHere() && (!el.hasAttribute("data-ft-pip") || pinBare()) && !minimized.has(id) && !awayWs(id) && el.checkVisibility?.({ visibilityProperty: true }) !== false;   // (1.0.375: not while it is hidden - the Home view over it)   // their corner brings it, as a window's
  function wctlZone(id) {                                            // the corner's area: 30px out from it, 100px along the top
    const el = targetOf(pageOf(id)); if (!el || !wctlXY) return false;
    if (wctlXY[2]?.closest?.("webview") || document.querySelector("webview:hover")) return false;   // (in a page: gone)
    const w = el.getBoundingClientRect(), [x, y] = wctlXY;
    return x >= w.left - 30 && x <= w.left + 100 && y >= w.top - 30 && y <= w.top + 4;
  }
  /* 1.0.407: a finger held on a window's button (minimize held: the window goes to the corner, away from under the finger) -
     the long press's right click then lands on whatever is under it now (the desktop: its menu). While a press that began on
     a window's button lasts, and a moment after (Windows sends it on letting go), that right click is nobody's:
     js/launchpad.js reads window.vosCtlPress */
  const CTL_PRESS = ".ft-lights, .ft-titlebar button, .ft-inner button, .vos-fsctl .vos-pc, .vos-pin-ctl .vos-pc, .vos-wctl .vos-pc";
  addEventListener("pointerdown", ev => {
    if (ev.pointerType !== "mouse" && ev.target?.closest?.(CTL_PRESS)) { window.vosCtlPress = ev.pointerId; clearTimeout(window.vosCtlPressT); window.vosCtlPressT = setTimeout(() => { window.vosCtlPress = null; }, 6000); }   // (never left on: a release that never came)
  }, true);
  for (const ty of ["pointerup", "pointercancel"]) addEventListener(ty, ev => {
    if (window.vosCtlPress == null || window.vosCtlPress !== ev.pointerId) return;
    clearTimeout(window.vosCtlPressT); window.vosCtlPressT = setTimeout(() => { window.vosCtlPress = null; }, 700);
  }, true);
  addEventListener("contextmenu", e => { if (window.vosCtlPress != null) { e.preventDefault(); e.stopPropagation(); } }, true);
  addEventListener("pointerdown", ev => {
    btnHeldAt = 0;                                                   // a new press: the last hold's click is long gone
    if (btnHold) { clearTimeout(btnHold.t); btnHold.btn.removeAttribute("data-ft-holding"); btnHold = null; }
    if (ev.button !== 0) return;
    const btn = ev.target?.closest?.('.ft-titlebar .ft-light[data-act="zoom"], .ft-titlebar .ft-light[data-act="minimize"], .ft-lights .ft-light[data-act="minimize"], .ft-titlebar .ft-light[data-act="res"], .ft-titlebar .ft-light[data-act="close"]');
    let win = btn && winOf(btn.closest(".ft-titlebar")?.dataset.ftPage);
    const fsb = !win && btn?.closest(".vos-fsctl");                // 1.0.324: the full-screen buttons in the toolbar
    const maxPg = fsb ? pageOf(fsb.dataset.ftPage) : !win && btn?.closest(".ft-lights") ? btn.closest(".webpageview[data-id]") : null;   // a full-screen page's own buttons
    if (maxPg && btn.dataset.act === "close") return;                // (focus mode is for windows)
    if (maxPg) { if (winOf(maxPg.dataset.id) || isTiled(maxPg) || isStart(maxPg)) return; win = maxPg.dataset.id; }
    else if (!win || !floating.has(win) || minimized.has(win)) return;
    if (btn.dataset.act === "minimize" && !pinP.on && !pip.includes(win)) return;   // 1.0.560: no pinning: a long press is a click
    const hold = { btn, x: ev.clientX, y: ev.clientY, pid: ev.pointerId };
    btn.setAttribute("data-ft-holding", "");
    hold.t = setTimeout(() => {
      btn.removeAttribute("data-ft-holding");
      if (btnHold === hold) btnHold = null;
      btnHeldAt = Date.now();                                        // the click on letting go is not a click
      if (maxPg && btn.dataset.act !== "res") return holdSmallFromFull(win);
      holdAct(btn.dataset.act, win);
    }, BTN_HOLD);
    btnHold = hold;
  }, true);
  /* 1.0.544: A WINDOW'S BUTTON, THE POINTER RESTING ON IT - a small menu drops from it with all it can do: its click, then
     its hold; the grey one: light / dark and the page's sizes. Any window's buttons (a window's, a pinned app's, full screen's).
     It goes once the pointer has left both; a press on the button itself closes it and works as ever */
  const BTN_REST = 750;
  let btnMenu = null, btnRestT = 0, btnRestOn = null, btnSpent = null;
  const BTN_MENU = ":is(.ft-titlebar, .ft-lights) .ft-light[data-act], #webpage-stack > .vos-pin-badge .vos-pc[data-pc]";
  function btnMenuItems(btn) {
    const badge = btn.closest(".vos-pin-badge"), barId = badge ? badge.dataset.for : btn.closest(".ft-titlebar")?.dataset.ftPage;
    const page = barId ? pageOf(barId) : btn.closest(".webpageview[data-id]"); if (!page) return null;
    const id = barId || page.dataset.id, win = winOf(id), what = btn.dataset.act || btn.dataset.pc;
    const own = !!win && floating.has(win) && !!barId, pinned = own && pip.includes(win), click = () => { btnHeldAt = 0; btnSpent = btn; btn.click(); };
    const full = !win && fullPage(id), big = own && (cover === win || roomOn.has(win));
    if (what === "close") return [["Close", click], ...(own && !pinned ? [[focusSet.has(win) ? "Exit Focus Mode" : "Focus Mode", () => holdAct("close", win)]] : [])];
    if (what === "unpin") return [["Back to the Desktop", click]];
    if (what === "minimize") return [[full || big || !win ? "Exit Full Screen" : pinned ? "Back to the Desktop" : "Minimize", click],
      ...(own && !pinned && !big && org.min !== "tab" && floorsOn !== false && orgReady && orgUi && !awayWs(win) ? (n => [...Array.from({ length: n }, (_, i) => ["Page " + (i + 1), () => pageSend(win, i + 1)]), ...(n < 3 ? [["New Page", () => pageSend(win, n + 1)]] : [])])(pageCount()) : []),   // 1.0.560: straight into a page
      ...(!pinP.on ? [] : own && !pinned ? [["Pin to the Side", () => holdAct("minimize", win)]] : full ? [["Pin to the Side", () => holdSmallFromFull(id)]] : [])];
    if (what === "zoom") return [[full || big || !win ? "Exit Full Screen" : pinned ? "Back to the Desktop" : "Full Screen", click],
      ...(own && !pinned ? [["Full Screen on a New Desktop", () => holdAct("zoom", win)]] : [])];
    if (what !== "res") return null;
    const mem = isTiled(page) ? membersOf(page) : [], viv = mem.length <= 1 && vivPage(lookPane(id)), dark = (mem.length > 1 ? splitTone(mem) : appTone(lookPane(id))) === "dark";
    const set = v => () => { if (dark !== v) toggleDark(id); };
    const out = viv ? [] : [["Light Mode", set(false), !dark], ["Dark Mode", set(true), dark]];
    if (own || full) { const k = own ? win : id, now = pinned ? pinZoomFor(k) : (zoomOf[k] || 1);
      if (out.length) out.push("-");
      for (const z of pinned ? [1, 0.75, 0.5] : SCALE_STEPS) out.push([Math.round(z * 100) + "%", () => act("res", pageOf(k), z), Math.abs(z - now) < 0.02]); }
    return out.length ? out : null;
  }
  function btnMenuClose() {
    clearTimeout(btnRestT); btnRestT = 0; const o = btnMenu; if (!o) return; btnMenu = null; clearInterval(o.t);
    if (!o.btn.title) o.btn.title = o.title;
    o.badge?.removeAttribute("data-btn-menu"); if (o.bar && o.bar === fsctl) fsBarHide(300);
    if (wsMenuEl === o.m) closeWsMenu(); else o.m.remove();
  }
  function btnMenuOpen(btn) {
    if (!btn.isConnected || !btn.matches(":hover") || mission || lpOn() || (wsMenuEl && wsMenuEl !== btnMenu?.m) || document.querySelector(".lp-menu:not(.vos-btn-menu)")) return;
    const items = btnMenuItems(btn); if (!items) return;
    btnMenuClose();
    const m = document.createElement("div"); m.className = "lp-menu vos-vars vos-ws-menu vos-btn-menu";
    for (const it of items) {
      if (it === "-") { const x = document.createElement("div"); x.className = "lp-menu-sep"; m.appendChild(x); continue; }
      const [label, fn, on] = it, x = document.createElement("button"); x.type = "button"; x.className = "lp-menu-item" + (on ? " lp-menu-on" : "");
      if (window.vosMenuLabel) window.vosMenuLabel(x, label); else x.textContent = label;
      x.addEventListener("click", ev => { ev.stopPropagation(); btnMenuClose(); fn(); }); m.appendChild(x);
    }
    for (const t of ["pointerdown", "click"]) m.addEventListener(t, ev => ev.stopPropagation());
    m.addEventListener("contextmenu", ev => { ev.preventDefault(); ev.stopPropagation(); });
    (browserEl() || document.body).appendChild(m);
    const r = btn.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight, badge = btn.closest(".vos-pin-badge");
    let x = r.left - 8, y = r.bottom + 5;
    if (badge) { x = r.left + r.width / 2 > innerWidth / 2 ? r.left - w - 8 : r.right + 8; y = r.top - 8; }   // (a pinned app's buttons, one above the other: beside them)
    else if (y + h > innerHeight - 8) y = r.top - h - 5;
    m.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + "px"; m.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + "px";
    wsMenuEl = m; badge?.setAttribute("data-btn-menu", "");
    const o = btnMenu = { m, btn, badge, bar: btn.closest(".vos-fsctl"), title: btn.title, t: 0 }; btn.title = "";
    let off = 0;
    o.t = setInterval(() => {                                        // (over a page the browser hears no moves: looked at here)
      if (btnMenu !== o) return clearInterval(o.t);
      if (wsMenuEl !== m || !m.isConnected || !btn.isConnected) return btnMenuClose();
      if (o.bar) clearTimeout(fsBarT);                               // full screen's bar stays down with it
      if (btn.title) { o.title = btn.title; btn.title = ""; }
      off = m.matches(":hover") || btn.matches(":hover") ? 0 : off + 1; if (off >= 3) btnMenuClose();
    }, 100);
  }
  let btnLeft = 0;                                   // while the pointer is on a button: has it gone (onto a page: looked at, not heard)?
  const btnWatch = () => { clearInterval(btnLeft); btnLeft = !btnRestOn ? 0 : setInterval(() => { if (btnRestOn?.isConnected && btnRestOn.matches(":hover")) return; clearInterval(btnLeft); btnLeft = 0; btnRestOn = btnSpent = btnCame = null; clearTimeout(btnRestT); btnRestT = 0; }, 150); };
  let btnCame = null;                                // 1.0.560: a button that came under a still pointer (its window just appeared): no menu until the pointer moves on it
  addEventListener("pointermove", ev => {
    if (!btnRestOn && !ev.buttons && ev.target?.classList && (btnCame = ev.target.closest(BTN_MENU))) { btnRestOn = btnCame; btnWatch(); }
    const btn = btnCame; if (!btn || ev.pointerType !== "mouse" || ev.buttons) return; btnCame = null;
    if (btn !== btnRestOn || btnMenu?.btn === btn || btnSpent === btn || !btn.isConnected) return;
    clearTimeout(btnRestT); btnRestT = setTimeout(() => btnMenuOpen(btn), btnMenu ? 90 : BTN_REST); }, { capture: true, passive: true });   // (one open already: the next button's at once)
  addEventListener("pointerover", ev => {
    if (ev.pointerType !== "mouse" || ev.buttons) return;
    const btn = ev.target?.closest?.(BTN_MENU);
    if (btn === btnRestOn) return;
    btnRestOn = btn || null; clearTimeout(btnRestT); btnRestT = 0; if (btn !== btnSpent) btnSpent = null;
    btnCame = btn || null; btnWatch();
  }, { capture: true, passive: true });
  addEventListener("pointerdown", ev => { const btn = ev.target?.closest?.(BTN_MENU); if (btn) { btnSpent = btn; clearTimeout(btnRestT); } if (btnMenu && !btnMenu.m.contains(ev.target)) btnMenuClose(); }, true);
  addEventListener("keydown", ev => { if (btnMenu && ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); btnSpent = btnMenu.btn; btnMenuClose(); } }, true);
  addEventListener("blur", () => btnMenuClose());
  const btnLetGo = ev => {
    if (!btnHold || ev.pointerId !== btnHold.pid) return;
    if (ev.type === "pointermove" && Math.hypot(ev.clientX - btnHold.x, ev.clientY - btnHold.y) < 10) return;
    clearTimeout(btnHold.t); btnHold.btn.removeAttribute("data-ft-holding"); btnHold = null;
  };
  for (const t of ["pointerup", "pointercancel", "pointermove"]) addEventListener(t, btnLetGo, { capture: true, passive: true });

  /* PUT THE BUTTONS AWAY: drag a window's buttons (the traffic lights, or the scale button) away - down into the
     window, or out of it - and let go: they are gone from it; they come back once the mouse has left the window and
     come in again. Only nudged (let go near their place): they glide back. Their corners never change. A press
     without moving is a click (or a hold). */
  const CTRL_AWAY = 44;                                              // px from its place: let go there, it is put away
  function ctrlDrag(e, box, kind) {
    const win = box.closest("[data-ft-float]") || box.closest(".webpageview"); if (!win || e.button !== 0) return;
    const sx = e.clientX, sy = e.clientY, pid = e.pointerId;
    let moving = false, out = false;
    const outside = (x, y) => { const r = win.getBoundingClientRect(); return x < r.left - 2 || x > r.right + 2 || y < r.top - 2 || y > r.bottom + 2; };
    const gone = (x, y) => Math.hypot(x - sx, y - sy) >= CTRL_AWAY || outside(x, y);   // far enough (down into the window, or out of it)
    const move = ev => {
      if (ev.pointerId !== pid) return;
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!moving && Math.hypot(dx, dy) < 8) return;
      if (!moving) { moving = true; box.setAttribute("data-vos-ctrl-drag", ""); }
      ev.preventDefault();
      out = gone(ev.clientX, ev.clientY);
      box.toggleAttribute("data-vos-ctrl-out", out);                // far enough: it fades (let go: gone)
      box.style.setProperty("transform", `translate(${dx}px, ${dy}px)`, "important");
    };
    const up = ev => {
      if (ev.pointerId !== pid) return;
      removeEventListener("pointermove", move, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true);
      if (!moving) return;                                           // a press: the button's own click
      const swallow = c => { c.preventDefault(); c.stopPropagation(); c.stopImmediatePropagation(); };   // the click on letting go is not a click
      addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => removeEventListener("click", swallow, true), 400);
      const away = ev.type === "pointerup" && gone(ev.clientX, ev.clientY);
      box.removeAttribute("data-vos-ctrl-drag"); box.removeAttribute("data-vos-ctrl-out");
      if (away) {
        const t = box.style.getPropertyValue("transform");
        box.style.removeProperty("transform");
        box.animate([{ transform: t, opacity: 0.5 }, { transform: t + " scale(0.4)", opacity: 0 }], { duration: 135, easing: "ease-in" });   // 1.0.401 perf: x0.75 (was 180)
        ctrlHide(box, win);
        return;
      }
      const before = box.getBoundingClientRect();
      box.style.removeProperty("transform");
      const after = box.getBoundingClientRect();                     // let go inside: it glides back
      box.animate([{ transform: `translate(${before.left - after.left}px, ${before.top - after.top}px)` }, { transform: "none" }], { duration: 180, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" });   // 1.0.401 perf: x0.75 (was 240)
    };
    e.preventDefault(); e.stopPropagation();
    addEventListener("pointermove", move, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
  }
  /* away until the mouse has been in the window, gone out of it, and come back */
  function ctrlHide(box, win) {
    box.setAttribute("data-vos-ctrl-hid", "");
    let wasIn = false, wasOut = false;
    const inWin = (x, y) => { const r = win.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; };
    const watch = ev => {
      if (!box.isConnected || !win.isConnected) return stop();
      const inside = inWin(ev.clientX, ev.clientY);
      if (inside && !wasIn) wasIn = true;
      else if (!inside && wasIn) wasOut = true;
      else if (inside && wasOut) { stop(); box.removeAttribute("data-vos-ctrl-hid"); box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: "ease-out" }); }   // 1.0.401 perf: x0.75 (was 160)
    };
    const stop = () => { removeEventListener("pointermove", watch, true); box.__vosCtrlStop = null; };
    box.__vosCtrlStop?.();
    box.__vosCtrlStop = stop;
    addEventListener("pointermove", watch, { capture: true, passive: true });
  }

  /* ---------------- move / resize ---------------- */
  const CURSOR = { move: "grabbing", t: "ns-resize", b: "ns-resize", l: "ew-resize", r: "ew-resize",
                   tl: "nwse-resize", br: "nwse-resize", tr: "nesw-resize", bl: "nesw-resize" };
  /* ---------------- scaling (hold an edge, then drag) ----------------
     (Off: holding an edge no longer scales; the grey button sets the scale.)
     Press and hold a window's edge or corner without moving: a gentle flash,
     and the window breathes - scaling mode (hold again: back to resizing,
     no need to let go). Dragging now scales it like a picture: the
     same proportions, and the page inside zooms with it (only that window;
     other tabs of the site keep their zoom). The title bar gets the new width
     but keeps its own size. Close to 100% it snaps to normal. */
  const HOLD_MS = 1400, SLOP = 4, ZMIN = 0.4, ZMAX = 2;
  const zoomSet = new WeakMap();                     // webview -> the zoom we gave it
  const webviewsOf = id => { const el = targetOf(pageOf(id)); return el ? $$("webview", el) : []; };
  function zoomHear(wv) {                           // a zoom you set (Ctrl + / -, a pinch): it stays this page's zoom
    if (!wv || wv.__vosZoomHear || typeof wv.addEventListener !== "function") return;
    wv.__vosZoomHear = true;
    wv.addEventListener("zoomchange", ev => {
      const z = +Number(ev.newZoomFactor).toFixed(3);
      if (!(z > 0) || Math.abs(z - (zoomSet.get(wv) ?? -1)) < 0.002) return;   // (one Bento OS set)
      zoomSet.set(wv, z);
      const pid = wv.closest(".webpageview")?.dataset.id, id = pid && (winOf(pid) || pid);
      if (!pid) return;
      if (id && pip.includes(id)) pipUserZoom.set(id, z); else pageZoom[pid] = z;
      if (id) persist(id);
    });
  }
  (window.vosBeat || (f => setInterval(f, 2500)))(() => { for (const wv of document.querySelectorAll("#webpage-stack webview")) zoomHear(wv); });
  function setWebZoom(wv, z) {
    if (!wv || typeof wv.setZoom !== "function") return;
    zoomHear(wv);
    if (!wv.__ftZoomHook) {                          // a new page in it starts at its own zoom: re-apply
      wv.__ftZoomHook = true;
      wv.addEventListener("loadcommit", ev => { if (ev.isTopLevel) { zoomSet.delete(wv); setTimeout(syncZooms, 60); } });
    }
    if (zoomSet.get(wv) === z) return;
    zoomSet.set(wv, z);
    const go = () => { try { wv.setZoom(z); } catch (_) {} };
    if (!wv.__ftZoomMode) { wv.__ftZoomMode = true; try { wv.setZoomMode("per-view", go); } catch (_) { go(); } }
    else go();
  }
  function syncZooms() {
    if (document.hidden || (!Object.keys(zoomOf).length && !Object.keys(pageZoom).length && !pip.length)) return;
    for (const id of floating) webviewsOf(id).forEach(wv => {
      const own = pageZoom[wv.closest(".webpageview")?.dataset.id];
      let z = own ?? zoomOf[id];
      if (pip.includes(id)) z = pinZoomFor(id);                    // pinned: still its miniature after a new page loads (or the scale you chose)
      if (z) setWebZoom(wv, z);
    });
  }
  vosBeat(syncZooms);

  /* closing the last tab(s) never closes Vivaldi (like Vivaldi's own setting
     "never close the last tab", which chrome.tabs.remove skips): the desktop
     (Start Page) opens first, then the tabs go */
  function removeTabs(ids) {
    const gone = new Set(ids.map(Number));
    chrome.tabs.query({ currentWindow: true }, tabs => {
      const left = (tabs || []).filter(t => !gone.has(t.id));
      if (left.length) return chrome.tabs.remove([...gone]);
      chrome.tabs.create({ url: "chrome://vivaldi-webui/startpage", active: true }, () => chrome.tabs.remove([...gone]));
    });
  }

  /* ======================= BENTO: organize the windows =======================
     Ported from Bento (a macOS window manager): one split tree for the desktop.
     Turn it on with the Bento button in the tab bar (left, after Home): every
     floating window gets a slot, the most recent one a large pane, with a gap
     between them. New windows join in the largest slot; closed or minimized
     ones leave and the tree closes up. Turn it off: every window goes back to
     where it was.
       drag a window by its title bar onto another   quick drop = swap places
       hold it over another window's edge            split beside it (preview)
       drag a gap between windows / a window's edge  resize that split
       drop anywhere else                            it springs back
     Engine (BentoCore): LayoutEngine.calculate, AutoLayout.activating /
     arrange / insert, Workspace.placing; minimum sizes are always kept. */
  const BGAP = 10, BHOLD = 320, BENTO_KEY = "vivaldiOsBento";
  const bento = { on: false, root: null, pre: {}, skip: new Set(), layout: null, rects: new Map(), shape: "", pendingFlip: null,
                  memo: new Map(),                // window -> the layout it left for full screen (it comes back to it)
                  handles: [], handlesKey: "", gesture: null, undo: [], redo: [] };
  let bentoDrag = null;                             // { id, rect } a tiled window being dragged
  let bUid = 0;
  const bid = () => "b" + (++bUid);
  const bLeaf = win => ({ t: "w", id: bid(), win, min: { w: MIN_W, h: MIN_H } });
  const bSplit = (axis, ratio, a, b) => ({ t: "s", id: bid(), axis, ratio, a, b });
  const bWins = n => !n ? [] : n.t === "w" ? [n] : [...bWins(n.a), ...bWins(n.b)];
  const bShape = n => !n ? "" : n.t === "w" ? n.win : `(${n.axis}${bShape(n.a)},${bShape(n.b)})`;
  const bReplace = (n, target, r) => n.id === target ? r : n.t === "w" ? n : { ...n, a: bReplace(n.a, target, r), b: bReplace(n.b, target, r) };
  function bRemove(n, win) {
    if (!n) return null;
    if (n.t === "w") return n.win === win ? null : n;
    const a = bRemove(n.a, win), b = bRemove(n.b, win);
    return !a ? b : !b ? a : { ...n, a, b };
  }
  const bResizing = (n, target, ratio) => n.t === "w" ? n
    : { ...n, ratio: n.id === target ? ratio : n.ratio, a: bResizing(n.a, target, ratio), b: bResizing(n.b, target, ratio) };
  function bMin(n) {
    if (n.t === "w") return n.min;
    const x = bMin(n.a), y = bMin(n.b);
    return n.axis === "h" ? { w: x.w + BGAP + y.w, h: Math.max(x.h, y.h) } : { w: Math.max(x.w, y.w), h: x.h + BGAP + y.h };
  }
  class CannotFit extends Error {}
  function bCalc(root, area) {                     // LayoutEngine.calculate
    const res = { regions: [], dividers: [] };
    const visit = (n, r) => {
      const m = bMin(n);
      if (r.w < m.w || r.h < m.h) throw new CannotFit();
      if (n.t === "w") { res.regions.push({ leaf: n, r }); return; }
      const h = n.axis === "h", m1 = bMin(n.a), m2 = bMin(n.b);
      const len = (h ? r.w : r.h) - BGAP;
      const first = Math.max(h ? m1.w : m1.h, Math.min(len - (h ? m2.w : m2.h), Math.round(len * Math.max(0, Math.min(1, n.ratio)))));
      const A = h ? { x: r.x, y: r.y, w: first, h: r.h } : { x: r.x, y: r.y, w: r.w, h: first };
      const B = h ? { x: r.x + first + BGAP, y: r.y, w: len - first, h: r.h } : { x: r.x, y: r.y + first + BGAP, w: r.w, h: len - first };
      res.dividers.push({ id: n.id, axis: n.axis, parent: r,
        r: h ? { x: r.x + first, y: r.y, w: BGAP, h: r.h } : { x: r.x, y: r.y + first, w: r.w, h: BGAP } });
      visit(n.a, A); visit(n.b, B);
    };
    if (root) visit(root, area);
    return res;
  }
  const bFits = (root, area) => { try { bCalc(root, area); return true; } catch (e) { if (e instanceof CannotFit) return false; throw e; } };
  function bArrange(leaves, area) {                // AutoLayout.arrange: balanced, deterministic
    if (!leaves.length) return null;
    const failed = new Set();
    let budget = 20000;
    const build = (start, count, w, h) => {
      if (--budget < 0 || w <= 0 || h <= 0) return null;
      if (count === 1) { const l = leaves[start]; return w >= l.min.w && h >= l.min.h ? l : null; }
      const key = `${start}:${count}:${w}:${h}`;
      if (failed.has(key)) return null;
      const wide = w >= h * 1.35, mid = count / 2, counts = [];
      for (let i = 1; i < count; i++) counts.push(i);
      counts.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid) || a - b);
      for (const horiz of [wide, !wide]) for (const fc of counts) {
        const len = (horiz ? w : h) - BGAP;
        const minA = Math.max(...leaves.slice(start, start + fc).map(l => horiz ? l.min.w : l.min.h));
        const minB = Math.max(...leaves.slice(start + fc, start + count).map(l => horiz ? l.min.w : l.min.h));
        if (len < minA + minB) continue;
        const tried = new Set();
        for (const raw of [Math.floor(len / 2), Math.round(len * fc / count), minA, len - minB]) {
          const cut = Math.max(minA, Math.min(len - minB, raw));
          if (tried.has(cut)) continue;
          tried.add(cut);
          const a = build(start, fc, horiz ? cut : w, horiz ? h : cut);
          const b = a && build(start + fc, count - fc, horiz ? len - cut : w, horiz ? h : len - cut);
          if (a && b) return bSplit(horiz ? "h" : "v", cut / len, a, b);
        }
      }
      failed.add(key);
      return null;
    };
    const root = build(0, leaves.length, area.w, area.h);
    if (!root) throw new CannotFit();
    return root;
  }
  /* the most recent window gets the biggest slot, the next one the biggest of
     what is left, and so on (leaves come most recent first) */
  function bRecency(leaves, area) {
    if (!leaves.length) return null;
    const build = (ls, r) => {
      if (ls.length === 1) return ls[0];
      const [p, ...rest] = ls, horiz = r.w >= r.h;
      const len = (horiz ? r.w : r.h) - BGAP, share = Math.min(0.6, 1.4 / ls.length);
      const cut = Math.round(len * share);
      const sub = horiz ? { x: r.x + cut + BGAP, y: r.y, w: len - cut, h: r.h } : { x: r.x, y: r.y + cut + BGAP, w: r.w, h: len - cut };
      return bSplit(horiz ? "h" : "v", cut / len, p, build(rest, sub));
    };
    const root = build(leaves, area);
    return bFits(root, area) ? root : null;
  }
  function bActivate(leaves, area) {
    { const r = bRecency(leaves, area); if (r) return r; }               // AutoLayout.activating: the most recent gets a large pane
    let cand = leaves.filter(l => l.min.w <= area.w && l.min.h <= area.h);
    const largest = (root, win) => {
      const rs = bCalc(root, area).regions, size = r => r.r.w * r.r.h;
      const p = rs.find(r => r.leaf.win === win);
      return !!p && rs.every(r => size(r) <= size(p));
    };
    while (cand.length) {
      const [p, ...rest] = cand;
      if (!rest.length) return p;
      const wide = area.w >= area.h;
      for (const horiz of [wide, !wide]) {
        const len = (horiz ? area.w : area.h) - BGAP, mn = horiz ? p.min.w : p.min.h;
        if (len <= mn) continue;
        for (const cut of [...[0.6, 0.55, 0.5].map(k => Math.max(mn, Math.ceil(len * k))), mn]) {
          if (cut >= len) continue;
          const sec = horiz ? { x: area.x + cut + BGAP, y: area.y, w: len - cut, h: area.h }
                            : { x: area.x, y: area.y + cut + BGAP, w: area.w, h: len - cut };
          let g;
          try { g = bArrange(rest, sec); } catch (e) { continue; }
          const root = bSplit(horiz ? "h" : "v", cut / len, p, g);
          if (largest(root, p.win)) return root;
        }
      }
      try { return bArrange(cand, area); } catch (e) { /* too many: the oldest stays floating */ }
      cand = cand.slice(0, -1);
    }
    return null;
  }
  function bInsert(leaf, root, area) {             // AutoLayout.insert: beside the largest slot that fits
    if (!root) return leaf.min.w <= area.w && leaf.min.h <= area.h ? leaf : null;
    const regions = bCalc(root, area).regions.sort((a, b) => b.r.w * b.r.h - a.r.w * a.r.h);
    for (const { leaf: l, r } of regions) {
      const wide = r.w >= r.h * 1.35;
      for (const horiz of [wide, !wide]) {
        const cand = bReplace(root, l.id, bSplit(horiz ? "h" : "v", 0.5, l, leaf));
        if (bFits(cand, area)) return cand;
      }
    }
    try { return bArrange([...bWins(root), leaf], area); } catch (e) { return null; }
  }
  function bPlacement(r, p) {                      // LayoutEngine.placement
    const x = (p.x - r.x) / r.w, y = (p.y - r.y) / r.h;
    if (x >= 0.35 && x <= 0.65 && y >= 0.35 && y <= 0.65) return "center";   // the sides: 35% each, easy to reach
    const near = Math.min(x, 1 - x, y, 1 - y);
    return near === x ? "left" : near === 1 - x ? "right" : near === y ? "top" : "bottom";
  }
  function bPlacing(root, src, target, placement) { // Workspace.placing: swap, or split beside the target
    const s = bWins(root).find(l => l.win === src), t = bWins(root).find(l => l.id === target);
    if (!s || !t || s === t) return null;
    if (placement === "center") {
      const swap = n => n.t === "w" ? (n === s ? { ...n, win: t.win } : n === t ? { ...n, win: s.win } : n)
                                    : { ...n, a: swap(n.a), b: swap(n.b) };
      return swap(root);
    }
    const without = bRemove(root, src);
    const h = placement === "left" || placement === "right", srcFirst = placement === "left" || placement === "top";
    const t2 = bWins(without).find(l => l.win === t.win);
    return bReplace(without, t2.id, bSplit(h ? "h" : "v", 0.5, srcFirst ? s : t2, srcFirst ? t2 : s));
  }

  /* ResizeHandles (Bento): equivalent split trees expose every seam without
     moving a window. Dividers that line up into one continuous seam get one
     long shared grabber; the short local grabbers stay for single sections
     and win near their centre (80px); the rest of the seam is the shared one. */
  const bSame = (a, b) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
  const bNode = (n, id) => !n || n.t === "w" ? null : n.id === id ? n : bNode(n.a, id) || bNode(n.b, id);
  function bHandles(root, area) {
    const orig = bCalc(root, area);
    const res = orig.dividers.map(d => ({ d, root }));
    const end = (r, h) => h ? r.r.x + r.r.w : r.r.y + r.r.h, beg = (r, h) => h ? r.r.x : r.r.y;
    const cuts = (regions, axis) => {
      const h = axis === "h";
      return [...new Set(regions.map(r => end(r, h)))].sort((a, b) => a - b).filter(cut => {
        const first = regions.filter(r => end(r, h) <= cut), second = regions.filter(r => beg(r, h) >= cut + BGAP);
        return first.length && second.length && first.length + second.length === regions.length
          && first.some(r => end(r, h) === cut) && second.some(r => beg(r, h) === cut + BGAP);
      });
    };
    const build = (regions, rect, forced, preferred) => {
      if (regions.length === 1) return bSame(regions[0].r, rect) ? regions[0].leaf : null;
      const choices = forced ? [forced]
        : [preferred, preferred === "h" ? "v" : "h"].flatMap(ax => cuts(regions, ax).map(cut => [ax, cut]));
      for (const [ax, cut] of choices) {
        const h = ax === "h";
        const first = regions.filter(r => end(r, h) <= cut), second = regions.filter(r => beg(r, h) >= cut + BGAP);
        if (!first.length || !second.length || first.length + second.length !== regions.length) continue;
        const len = (h ? rect.w : rect.h) - BGAP, start = h ? rect.x : rect.y;
        const A = h ? { x: rect.x, y: rect.y, w: cut - start, h: rect.h } : { x: rect.x, y: rect.y, w: rect.w, h: cut - start };
        const B = h ? { x: cut + BGAP, y: rect.y, w: rect.x + rect.w - cut - BGAP, h: rect.h }
                    : { x: rect.x, y: cut + BGAP, w: rect.w, h: rect.y + rect.h - cut - BGAP };
        const a = build(first, A, null, preferred), b = a && build(second, B, null, preferred);
        if (!a || !b) continue;
        const bounds = h ? { x: cut, y: rect.y, w: BGAP, h: rect.h } : { x: rect.x, y: cut, w: rect.w, h: BGAP };
        const same = orig.dividers.find(d => d.axis === ax && bSame(d.r, bounds) && bSame(d.parent, rect));
        return { t: "s", id: same ? same.id : bid(), axis: ax, ratio: (cut - start) / len, a, b };
      }
      return null;
    };
    const visited = new Set();
    const visit = (node, rect, base) => {
      const lay = bCalc(node, rect), key = `${rect.x},${rect.y},${rect.w},${rect.h}`;
      if (!visited.has(key)) {
        visited.add(key);
        for (const ax of ["h", "v"]) for (const cut of cuts(lay.regions, ax)) {
          const alt = build(lay.regions, rect, [ax, cut], ax);
          if (!alt) continue;
          const cand = bReplace(base, node.id, alt);
          let geo;
          try { geo = bCalc(cand, area); } catch (e) { continue; }
          if (!geo.regions.every(r => orig.regions.some(o => o.leaf.win === r.leaf.win && bSame(o.r, r.r)))) continue;
          for (const d of geo.dividers)
            if (!res.some(x => x.d.axis === d.axis && bSame(x.d.r, d.r) && bSame(x.d.parent, d.parent))) res.push({ d, root: cand });
          visit(alt, rect, cand);
        }
      }
      if (node.t === "s") {
        const d = lay.dividers[0].r, h = node.axis === "h";
        visit(node.a, h ? { x: rect.x, y: rect.y, w: d.x - rect.x, h: rect.h } : { x: rect.x, y: rect.y, w: rect.w, h: d.y - rect.y }, base);
        visit(node.b, h ? { x: d.x + d.w, y: rect.y, w: rect.x + rect.w - d.x - d.w, h: rect.h }
                        : { x: rect.x, y: d.y + d.h, w: rect.w, h: rect.y + rect.h - d.y - d.h }, base);
      }
    };
    visit(root, area, root);
    const inside = (a, b) => a.d.axis === b.d.axis && (a.d.axis === "h"     // a is a longer seam holding b
      ? a.d.r.x === b.d.r.x && a.d.r.y <= b.d.r.y && a.d.r.y + a.d.r.h >= b.d.r.y + b.d.r.h && a.d.r.h > b.d.r.h
      : a.d.r.y === b.d.r.y && a.d.r.x <= b.d.r.x && a.d.r.x + a.d.r.w >= b.d.r.x + b.d.r.w && a.d.r.w > b.d.r.w);
    for (const x of res) {
      x.universal = !res.some(o => inside(o, x));
      x.shared = res.some(o => inside(x, o));
      x.key = `${x.d.axis}:${x.d.r.x},${x.d.r.y},${x.d.r.w},${x.d.r.h}`;
    }
    for (const x of res) x.parts = res.filter(o => inside(x, o)).map(o => o.key);   // the singles along a joined seam
    return res;
  }
  /* InteractionGeometry.snappingSeam: a dragged divider that comes near an
     adjoining parallel one (within 24px) sticks to it, so the slots line up
     and the seam joins; pulling further away breaks it again. */
  const SNAP = 24;
  function bSnap(root, id, area) {
    const lay = bCalc(root, area), mv = lay.dividers.find(d => d.id === id);
    if (!mv) return root;
    const h = mv.axis === "h", pos = h ? mv.r.x : mv.r.y;
    const near = lay.dividers.filter(o => o.id !== id && o.axis === mv.axis && (h
        ? Math.abs(o.r.y + o.r.h - mv.r.y) <= BGAP || Math.abs(mv.r.y + mv.r.h - o.r.y) <= BGAP
        : Math.abs(o.r.x + o.r.w - mv.r.x) <= BGAP || Math.abs(mv.r.x + mv.r.w - o.r.x) <= BGAP)
      && Math.abs((h ? o.r.x : o.r.y) - pos) <= SNAP)
      .sort((a, b) => Math.abs((h ? a.r.x : a.r.y) - pos) - Math.abs((h ? b.r.x : b.r.y) - pos));
    for (const n of near) {
      const target = h ? n.r.x : n.r.y, start = h ? mv.parent.x : mv.parent.y, len = (h ? mv.parent.w : mv.parent.h) - BGAP;
      if (len <= 0) continue;
      const cand = bResizing(root, id, (target - start) / len);
      let got;
      try { got = bCalc(cand, area).dividers.find(d => d.id === id); } catch (e) { continue; }
      if (got && (h ? got.r.x : got.r.y) === target) return cand;     // a minimum-size clamp is not a join
    }
    return root;
  }
  function bHit(handles, p) {
    const hits = handles.filter(x => p.x >= x.d.r.x && p.x < x.d.r.x + x.d.r.w && p.y >= x.d.r.y && p.y < x.d.r.y + x.d.r.h);
    const cd = x => Math.abs(x.d.axis === "h" ? p.y - (x.d.r.y + x.d.r.h / 2) : p.x - (x.d.r.x + x.d.r.w / 2));
    const nearer = (a, b) => cd(a) - cd(b) || (a.d.r.w + a.d.r.h) - (b.d.r.w + b.d.r.h);
    return hits.filter(x => !x.universal && cd(x) <= 80).sort(nearer)[0]
        || hits.filter(x => x.universal).sort(nearer)[0] || null;
  }

  /* the layout is remembered (every change, and when Bento turns off or
     Vivaldi quits): turning Bento on again rebuilds it - windows matched by
     tab, else by site - and new windows join in the largest slot. */
  /* Vivaldi's window has no localStorage (it is null there): settings that
     must survive a restart live in chrome.storage.local */
  const vstore = {
    get: k => new Promise(r => { try { chrome.storage.local.get(k, o => { void chrome.runtime.lastError; r(o ? o[k] : undefined); }); } catch (e) { r(undefined); } }),
    set: (k, v) => { try { chrome.storage.local.set({ [k]: v }, () => void chrome.runtime.lastError); } catch (e) {} },
    del: k => { try { chrome.storage.local.remove(k, () => void chrome.runtime.lastError); } catch (e) {} },
  };
  const BENTO_LAYOUT = "vivaldiOsBentoLayout";
  let bLayoutSaved = null;                          // the remembered layout (loaded at start)
  const hostOf = id => {
    try { return new URL(pageOf(id)?.querySelector("webview")?.getAttribute("src") || tabUrl.get(String(id)) || "").hostname; } catch (e) { return ""; }
  };
  const pageMark = id => { let h = 0; const u = tabUrl.get(String(id)) || ""; for (let i = 0; i < u.length; i++) h = (h * 31 + u.charCodeAt(i)) | 0; return h; };   // 1.0.558: which page, as a number: two windows of one site keep their own slots
  const bSerialize = n => n.t === "w" ? { w: n.win, h: hostOf(n.win), u: pageMark(n.win) }
    : { s: n.axis, r: +n.ratio.toFixed(4), a: bSerialize(n.a), b: bSerialize(n.b) };
  let bSaved = "";
  /* BENTO PER DESKTOP (workspace): each desktop has its own Bento - on or off (off by
     default), its layout, its undo - kept when you go to another desktop and back */
  const bentoOn = {}, bentoLayouts = {};              // desktop -> true / its saved layout
  const bentoWs = new Map();                          // desktop -> its Bento state while away
  const deskKey = () => {
    const w = curWs();
    if (w === undefined && bento.ws != null) return bento.ws;      // in the middle of a switch: not known yet, keep it
    return w == null ? "default" : String(w);
  };
  const FLOOR_KEY = "vivaldiOsFloors";
  var floorsOn = true;                                 // the Organizer on or off (Bento OS Settings)
  function curFloor() { if (floorsOn === false) return 0; try { return floorNow[deskKey()] || 0; } catch (e) { return 0; } }
  function floorKey() { const k = deskKey(), f = curFloor(); return f ? k + "|f" + f : k; }   // a desktop's floor: its own Bento, focus, pins (G: the desktop's own key)   // (functions: safe from any line, before this one has run)
  function floorOfW(id) { if (floorsOn === false) return 0; id = String(id); if (!floating.has(id)) { const w = winOf(id); if (w) id = w; else { const f = fullFloorOf(id); if (f != null) return f; } } return pip.includes(id) ? curFloor() : (floorOf.get(id) || 0); }   // (a split's pane: its window's floor)   // (a pinned app: on every floor - the one you are on)
  function floorFocus() { return false; }               // 1.0.542: floor 3 is a floor like the others (it was a focus mode: all behind it blurred away)
  const floorOfDesk = k => (floorsOn === false ? 0 : floorNow[k == null ? "default" : String(k)] || 0);   // each desktop: its own floor
  function floorBase(id) { try { return awayWs(id) ? floorOfDesk(wsOfTab.get(String(id))) : curFloor(); } catch (e) { return 0; } }   // the floor its desktop is on
  function floorRel(id) { return mission || floorsOn === false || pip.includes(id) || floorBase(id) === floorOfW(id) ? 0 : -1; }   // -1: in a page (out of sight)
  function offFloor(id) { try { return !mission && floorOfW(id) !== curFloor(); } catch (e) { return false; } }
  /* (beta) A FULL-SCREEN APP STAYS ON ITS FLOOR: another floor shows its own windows; back on its floor, it fills the screen again */
  function isFullPage(id) { const p = id != null && pageOf(id); return !!p && !isStart(p) && !/startpage|^chrome:\/\/newtab/i.test(tabUrl.get(String(id)) || p.querySelector("webview")?.getAttribute("src") || "startpage") && !winOf(id) && !minimized.has(String(id)) && !panelTabs.has(String(id)); }
  function fullFloorOf(id) { id = String(id); if (floorFull.has(id)) return floorFull.get(id); const p = pageOf(id); if (p && isTiled(p)) for (const m of membersOf(p)) if (floorFull.has(m)) return floorFull.get(m); return null; }
  function offFloorFull(id) { if (floorsOn === false || !isFullPage(id)) return false; const f = fullFloorOf(id); return f != null && f !== curFloor(); }
  function floorShow(st) {                            // this floor's front: its full-screen app, else its front window, else the desktop itself
    const ok = id => id && isFullPage(id) && !awayWs(id) && !offFloorFull(id);
    if (ok(st?.full)) return activate(st.full);
    const w = topWindow(null);
    if (w) return activate(groupFloat.has(w) ? (splitFocus.get(w) || w) : w, { late: calm.matches ? 0 : FLOOR_MS + 40 });
    if (ok(st?.under)) return activate(st.under);
    { const f = fullBack(); if (f) return activate(f); }
    if (isFullPage(activePage()?.dataset.id)) return showDesktop();
    unfocusPage();
  }
  /* A FULL-SCREEN APP GOES INTO ITS PAGE, as a window does, and comes out of it the same way */
  var fullGo = null;                                  // { els, anims, st, key }: under way
  function fullSeen() {                                // the full-screen app (or split) seen now
    const b = browserEl(), ap = activePage(); if (!b || mission) return null;
    if (ap && !winOf(ap.dataset.id) && !isStart(ap) && (b.hasAttribute("data-ft-maxpage") || isTiled(ap))) return shownEl(ap);
    const u = b.hasAttribute("data-ft-desktop") && underId && !awayWs(underId) ? pageOf(underId) : null;
    return u?.hasAttribute("data-ft-under") ? shownEl(u) : null;
  }
  function fullGoEnd() {
    const g = fullGo; if (!g) return; fullGo = null; browserEl()?.removeAttribute("data-vos-fullin");
    for (const a of g.anims) a.cancel();
    for (const e of g.els) { e.removeAttribute("data-vos-ff"); e.style.removeProperty("--vos-ffz"); }
  }
  function fullNow() {                                 // 1.0.565: where the ones under way are now - a quick second click turns them round from there
    const m = new Map(); for (const e of fullGo?.els || []) { const c = getComputedStyle(e); m.set(e, { translate: c.translate === "none" ? "0px 0px" : c.translate, scale: c.scale === "none" ? "1" : c.scale, opacity: c.opacity }); } return m;
  }
  function fullMove(out, st, i, show, now) {                // i: the page it goes into (and the other one comes out of); show: this desktop's front page
    const p = orgTo(i), at = { translate: "0px 0px", scale: "1", opacity: "1" }, away = e => { const r = e.getBoundingClientRect(), c = orgBox(r.width ? r : stackRect()); return p ? { translate: `${p.x(c.cx) - c.cx}px ${p.y(c.cy) - c.cy}px`, scale: String(p.k), opacity: "0" } : { translate: "0px 0px", scale: ".88", opacity: "0" }; };
    const fid = st?.full && isFullPage(st.full) && !awayWs(st.full) && !offFloorFull(st.full) ? st.full : null, pg = fid && pageOf(fid), inn = pg && !isTiled(pg) ? shownEl(pg) : null;
    const up = !fid && underId && !awayWs(underId) && topWindow(null) ? pageOf(underId) : null, und = up && !isTiled(up) ? shownEl(up) : null;   // 1.0.565: one with windows over it: it comes in too, under them (it was just there)
    if (!out && !inn && !und) return show();
    const g = fullGo = { els: [], anims: [], st: inn ? st : null, inn, key: floorKey() }, low = out?.__low; if (out) delete out.__low; if (inn) browserEl()?.setAttribute("data-vos-fullin", "");   // (the Launchpad's icons do not flash up behind it)
    const run = (e, z, k) => {
      e.setAttribute("data-vos-ff", ""); e.style.setProperty("--vos-ffz", String(z)); g.els.push(e);
      g.anims.push(e.animate(k, { duration: FLOOR_MS, easing: ORG_GO, fill: "both" })); };
    const come = e => now?.has(e) ? [now.get(e), at] : [away(e), { opacity: "1", offset: .5 }, at];
    if (inn) run(inn, 900, come(inn)); if (und) run(und, 3, come(und));
    if (out && out !== inn && out !== und) run(out, low ? 2 : 901, now?.has(out) ? [now.get(out), away(out)] : [at, { opacity: "1", offset: .5 }, away(out)]);   // (low: windows were over it - it leaves under them)
    const wait = inn || (out && !out.classList.contains("webpageview"));   // the one coming is shown once it is in place; a split is undrawn the moment it is left
    if (!wait) show();
    Promise.race([Promise.all(g.anims.map(a => a.finished.catch(() => {}))), new Promise(r => setTimeout(r, FLOOR_MS + 120))]).then(() => {
      if (fullGo !== g) return;                        // (on to another floor meanwhile)
      if (wait) show();
      const t0 = Date.now(), done = () => { if (fullGo !== g) return; if (inn && Date.now() - t0 < 500 && (!inn.contains(activePage()) || browserEl()?.hasAttribute("data-ft-desktop"))) return void setTimeout(done, 30); fullGoEnd(); };   // (never a gap between the two)
      done();
    });
  }
  function setFloor(n, opts) {                        // set n comes to the desktop; the one that was there goes into its page 
    n = Math.max(0, Math.min(3, n | 0));
    if (floorsOn === false || n === curFloor()) return;
    pageBring(slotOf(n));
    const k = deskKey(), s = slotsFor(k), i = s.indexOf(n), hurry = fullGo?.st && fullGo.key === floorKey() ? fullGo.st : null, fullOut = opts?.keepActive ? null : (hurry && fullGo.inn) || fullSeen(), now = fullNow();
    if (fullOut) fullOut.__low = !hurry && !!browserEl()?.hasAttribute("data-ft-desktop");
    const fly = !!orgUi && orgReady && !mission && !sw && !swiping && !calm.matches, outW = orgWins(s[0]), inW = orgWins(n);
    if (fly && i > pageCount(k)) { pageN[k] = i; floorPanel(); }
    const was = fly ? orgLeave(outW) : null, from = fly ? orgFrom(inW, i) : null; if (!fly) for (const id of outW) pageLook.delete(id);
    fullGoEnd();
    if (hurry) floorLast.set(floorKey(), hurry);       // (its app was still on its way in: it is this one's all the same)
    else { const a = pendingActive ?? activePage()?.dataset.id;
      floorLast.set(floorKey(), { full: isFullPage(a) && !offFloorFull(a) ? String(a) : null, under: underId, cover }); }
    lateGone = lateDrop();                             // (the page you just left again: its window must not take you back to it)
    stillFor(FLOOR_MS + 40);
    s[i] = s[0]; s[0] = n; floorNow[k] = n; vstore.set(FLOOR_KEY, JSON.stringify(floorNow)); pagesSave();
    const st = floorLast.get(floorKey());
    underId = fullBack();
    cover = null;
    if (st?.cover && floating.has(st.cover) && !minimized.has(st.cover) && !awayWs(st.cover) && !offFloor(st.cover) && !pip.includes(st.cover) && (!opts?.keepActive || winOf(activePage()?.dataset.id) === st.cover)) { raise(st.cover); cover = st.cover; }   // (its window in full view: still so)
    try { wctlOff(); } catch (e) {}
    if (!opts?.keepActive) fullMove(fullOut, st, i, () => floorShow(st), now);   // its front window gets the keys
    if (fullGo?.st) floorHide();
    if (fly) { if (!orgUi.matches(":hover")) orgPeek(1300); render(); orgFlyIn(inW, from); orgFlyOut(outW, was, i); } else queueRender();
  }
  function toFloor(id, n) {                           // a window to floor n
    id = String(id); n = Math.max(0, Math.min(3, n | 0));
    if (n) floorOf.set(id, n); else floorOf.delete(id);
    persist(id); queueRender(); setTimeout(markPills, 80);
  }
  function floorsEnable(on) {
    floorsOn = !!on; vstore.set("vosFloorsOn", on ? "1" : "0");
    stackMoved(); queueRender(); setTimeout(markPills, 80);
  }
  window.vosFloors = { strip: () => ({ s: orgRoom.s, d: orgRoom.d, t: stackRect().top, b: innerHeight - stackRect().bottom }), under: () => { floorHideLive(); clearTimeout(floorHideLive.end); floorHideLive.end = setTimeout(floorHide, 110); }, get: () => curFloor(), set: setFloor, of: id => floorOfW(id), move: toFloor, get enabled() { return floorsOn !== false; }, enable: floorsEnable,
    pages: () => pageCount(), slots: () => [...slotsFor(deskKey())], swap: i => orgSwap(i), add: () => pageAdd(), remove: i => pageRemove(i), widget: k => orgAddWg(k), get org() { return org; }, setOrg: o => orgSet(o), notes: () => orgNotes, get shared() { return orgShared(); }, setShared: v => orgSet({ share: !!v }), get sticky() { return org.mode === "sticky"; }, get auto() { return !!org.auto; }, at: el => orgAt(el), menu: () => orgItems(), peek: ms => orgPeek(ms), settle() { if (!orgUi) return; floorPeek = true; floorPeekEnd(700); }, setSticky: v => orgSet({ mode: v ? "sticky" : "float" }) };
  var tabOutBusy = false, tabLeaving = null;           // an icon leaving its split (its drag: tabOutMark)
  var tabMoved = null, floorGatherAt = 0, floorGathers = [], tabPress = null, tabPressEnd = 0;
  function tabPressWatch() {                           // a tab clicked: its window comes; a tab dragged (reordered): it stays in its page
    addEventListener("pointerdown", ev => { const tp = ev.button === 0 && ev.target?.closest?.("#tabs-container .tab-position"); if (tp) tabPress = { x: ev.clientX, y: ev.clientY, moved: false, w: null, id: ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.target.closest(".close") ? null : tp.querySelector('[id^="tab-"]')?.id.slice(4) };
      if (tabPress?.id && !focusSet.size) { const w = winOf(tabPress.id); if (tradeFront(tabPress.id)) tabPress.back = true; else if (w && minimized.has(w) && tradeOk()) tabPress.trade = true; } }, true);   // 1.0.563
    addEventListener("pointermove", ev => { if (tabPress && !tabPress.moved && Math.hypot(ev.clientX - tabPress.x, ev.clientY - tabPress.y) > 5) tabPress.moved = true; }, true);
    const up = () => { const t = tabPress; if (!t) return; tabPressEnd = Date.now();
      setTimeout(() => {
        tabPress = null;
        if (tabMoved) { tabMoved.at = Date.now(); markPills(); }
        const w = t.w || winOf(activePage()?.dataset.id);
        if (!t.moved && t.back) return tradeBack(t.id);
        if (!t.moved && t.trade) { if (!tabTrade(t.id)) restore(winOf(t.id)); return; }
        if (!t.moved && t.id && tabTrade(t.id)) return;
        if (!t.moved) { const me = t.w || (t.id && activePage()?.dataset.id === t.id ? t.id : null); if (me) pageOut(me); return; }   // (already the active tab: Vivaldi reports no switch)
        setTimeout(() => { if (w && offFloor(w) && !pip.includes(w)) { const top = topWindow(null); if (top) activate(groupFloat.has(top) ? (splitFocus.get(top) || top) : top); else unfocusPage(); } }, 700);   // (dropped among its own floor's tabs: this floor's front window again)
      }, 60); };
    addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
  }
  function floorTabs(tps) {                           // 1.0.547: the tabs stay where you put them (were: gathered by page, a line between)
    for (const tp of tps) if (tp.hasAttribute("data-vos-floor-sep")) tp.removeAttribute("data-vos-floor-sep");
    if (!tabPress?.moved) tabMoved = null;
  }
  function floorMark(mark, el, id) {                   // (renderNow) its floor's look
    const d = floorRel(id);                           // (pins: on every floor. Another desktop's window: as its own desktop shows it - it slides in like that)
    if (d) mark(el, "data-vos-floor-above");
    if (d) mark(el, "inert");                         // (another floor: no clicks, no keys)
  }
  /* ===== THE ORGANIZER (1.0.545, in place of the floors panel and the Floor Manager) ==========================================
     A glass bar beside the desktop: its PAGES (1 to 3, each a small sheet with its windows) and, if you want them, WIDGETS.
     The desktop is not a page: a click on a page swaps its windows with the desktop's, another click swaps them back.
     Inside, a page is what a floor was: a SET of windows (0..3: floorOf, floorKey...). pageSlots says where each set is now:
     [the desktop's, page 1's, page 2's, page 3's] - a swap exchanges two of them, so Bento, focus, splits and full-screen
     apps stay with their windows */
  const ORG_KEY = "vosOrg", PAGES_KEY = "vosPages", ORG_POS = /^(?:[lr]-[tcb]|c-[tb])$/, ORG_W = 188;
  const ORG_GO = "linear(0 0%, 0 11.63%, 0.0303 12.29%, 0.0860 13.51%, 0.1585 15.09%, 0.2438 16.96%, 0.3380 19.08%, 0.4356 21.42%, 0.5300 23.97%, 0.6156 26.71%, 0.6891 29.63%, 0.7503 32.71%, 0.8002 35.95%, 0.8408 39.34%, 0.8738 42.87%, 0.9006 46.55%, 0.9225 50.35%, 0.9402 54.29%, 0.9547 58.35%, 0.9664 62.53%, 0.9758 66.83%, 0.9832 71.25%, 0.9889 75.78%, 0.9933 80.41%, 0.9964 85.15%, 0.9985 90.00%, 0.9996 94.95%, 1.0000 100.00%)";   // (css --vos-go: STILL WHILE IT MOVES)
  var orgUi = null, orgReady = false, orgGeo = null, orgRoom = { s: "", d: 0 };   // orgGeo: how a page shows the desktop { K, OX, OY, W, H }; orgRoom: Sticky's strip
  const orgTiles = new Map();                         // window -> its picture in a page
  const orgRow = () => org.pos[0] === "c", orgTop = () => org.pos === "c-t", orgSticky = () => org.mode === "sticky" || orgFull, orgShared = () => org.share !== false;   // (1.0.549: shared unless you pick Isolated)
  /* 1.0.562: two shapes, Floating and Bar (mode "sticky"); orgSticky: the shape it has NOW (over a full-screen app Floating is a Bar).
     Auto-Hide, for both: shown, and away while an app is over its place (1.0.563), nothing kept free for it. Else the Bar has its strip (orgRoomy), and
     a full-screen app leaves that place free by itself - the windows of the desktop do not move for it (css data-vos-fullbar) */
  var orgFull = false;
  const orgRoomy = () => org.mode === "sticky" && !org.auto;
  const orgSave = () => orgReady && vstore.set(ORG_KEY, JSON.stringify({ ...org, hide: undefined }));
  const pagesSave = () => orgReady && vstore.set(PAGES_KEY, JSON.stringify({ slots: pageSlots, n: pageN }));
  function orgLoad(o, pos) {
    if (o && typeof o === "object") for (const k of ["mode", "pos", "w", "W", "min", "share", "auto"]) if (o[k] != null) org[k] = o[k];
    if (!o && ORG_POS.test(pos || "")) org.pos = pos;   // (where the floors panel was)
    if (!ORG_POS.test(org.pos)) org.pos = "l-c";
    if (org.mode !== "sticky") org.mode = "float";
    org.w = Math.max(84, Math.min(360, +org.w || ORG_W)); orgNorm();
  }
  function slotsFor(k) {
    const f = floorNow[k] || 0; let s = pageSlots[k];
    if (!Array.isArray(s) || s.length !== 4 || [0, 1, 2, 3].some(n => !s.includes(n))) s = pageSlots[k] = [0, 1, 2, 3];
    if (s[0] !== f) { const i = s.indexOf(f); s[i] = s[0]; s[0] = f; }
    return s;
  }
  const slotOf = (set, k = deskKey()) => slotsFor(k).indexOf(set);          // 0: the desktop, 1..3: that page
  const deskOfW = id => wsOfTab.get(String(id)) == null ? "default" : String(wsOfTab.get(String(id)));
  function pageCount(k = deskKey()) {                 // how many pages this desktop has (never fewer than its windows need)
    const all = orgShared(), nk = all ? "*" : k, had = Math.max(1, Math.min(3, pageN[nk] || 1)); let n = had;
    if (!orgReady) return n;
    for (const id of floating) if (!pip.includes(id) && wsOfTab.has(String(id)) && (all || deskOfW(id) === k)) n = Math.max(n, slotsFor(deskOfW(id)).indexOf(floorOf.get(id) || 0));
    for (const [id, f] of floorFull) if (wsOfTab.has(id) && (all || deskOfW(id) === k) && isFullPage(id)) n = Math.max(n, slotsFor(deskOfW(id)).indexOf(f));
    if (n !== had) { pageN[nk] = n; pagesSave(); }
    return n;
  }
  /* 1.0.547: THE SAME PAGES ON EVERY DESKTOP (org.share): a page shows its windows of all desktops. Each keeps its own desktop
     until its page (or it alone) is brought out: then it comes to the desktop you are on */
  const pageSlotOf = id => slotsFor(deskOfW(id)).indexOf(floorOf.get(String(id)) || 0);
  function pageWins(i) {                              // what page i shows, back to front
    if (!orgShared()) return orgWins(slotsFor(deskKey())[i]);
    return zOrder.filter(id => floating.has(id) && !minimized.has(id) && !pip.includes(id) && wsOfTab.has(String(id)) && pageSlotOf(id) === i);
  }
  function pageFulls(i) {
    const o = orgFulls(slotsFor(deskKey())[i]), out = { under: [...o.under], front: [o.front] };
    if (orgShared()) for (const [id, f] of floorFull) if (awayWs(id) && isFullPage(id) && slotsFor(deskOfW(id)).indexOf(f) === i) out.under.push(id);
    return { under: out.under.filter(Boolean), front: out.front.filter(Boolean) };
  }
  function pageBring(i, only) {                       // page i's windows of other desktops (or one window) come to this desktop's page i
    const ws = curWs(); if (!orgShared() || ws === undefined) return;   // (1.0.568: null, Vivaldi's own window of no desktop, is a place too: what you let go there stayed on its desktop, out of sight)
    const wins = only ? [String(only)] : pageWins(i).filter(awayWs), fulls = only ? [] : pageFulls(i).under.filter(awayWs), ids = [...new Set([...wins, ...fulls].flatMap(id => orgApps(id).map(String)))];
    if (!ids.length) return;
    for (const id of wins) parked.delete(id);
    pend(ids, ws);                                    // (pageCarry: the same page there)
    for (const id of fulls) { const f = floorFull.get(id), k = deskKey() + (f ? "|f" + f : ""), st = floorLast.get(k); if (!st?.full && !orgWins(f).length) floorLast.set(k, { ...st, full: id }); }
    pageBring.done = tpMove(ids, ws).then(() => { readTiling(); for (const id of ids) chrome.tabs.get(Number(id), t => { void chrome.runtime.lastError; if (t?.discarded) chrome.tabs.reload(t.id, () => void chrome.runtime.lastError); }); });
  }
  function pageAdd(k = deskKey()) { const n = pageCount(k); if (n > 2) return 0; pageN[orgShared() ? "*" : k] = n + 1; pagesSave(); queueRender(); return n + 1; }
  function pageRemove(i) {                            // its windows come back to the desktop
    const k = deskKey(), n = pageCount(k), all = orgShared(); if (n < 2 || i < 1 || i > n) return; pageBring(i);
    const s = slotsFor(k), set = s[i], to = s[0], key = k + (set ? "|f" + set : ""), ids = orgWins(set), from = orgFrom(ids, i);
    /* 1.0.568: everything in it, on every desktop with these pages - the minimized, the pinned and the full-screen apps too. One
       left in it brought the page straight back (all three: a removed page goes to the end of the list, so it was in the last one) */
    for (const id of new Set([...floating, ...floorOf.keys(), ...floorFull.keys()])) {
      const d = deskOfW(id); if (d !== k && !all) continue;
      const z = slotsFor(d), q = z[i], home = z[0];
      if ((floorOf.get(id) || 0) === q) { if (home) floorOf.set(id, home); else floorOf.delete(id); persist(id); }
      if (floorFull.get(id) === q) { floorFull.set(id, home); persist(id); }
    }
    delete bentoOn[key]; delete bentoLayouts[key]; bentoWs.delete(key); floorLast.delete(key);
    try { vstore.set(BENTO_KEY, JSON.stringify(bentoOn)); vstore.set(BENTO_LAYOUT, JSON.stringify(bentoLayouts)); } catch (e) {}
    s.splice(i, 1); s.push(set); if (orgShared()) for (const q in pageSlots) if (q !== k) { const z = slotsFor(q); z.push(...z.splice(i, 1)); } pageN[orgShared() ? "*" : k] = n - 1; pagesSave();
    stillFor(FLOOR_MS + 40); render(); orgFlyIn(ids, from); setTimeout(markPills, 80);
    const top = topWindow(null); if (ids.length && top) activate(groupFloat.has(top) ? (splitFocus.get(top) || top) : top, { late: calm.matches ? 0 : FLOOR_MS + 40 });
  }
  /* a window goes to another desktop: what was on the desktop stays on the desktop, what was in page 2 is in page 2 there */
  function pageCarry(id, from, to) {
    try { id = String(id); const a = from == null ? "default" : String(from), b = to == null ? "default" : String(to); if (a === b || !orgReady) return;
      if (floating.has(id) || floorOf.has(id)) { const n = slotsFor(b)[slotsFor(a).indexOf(floorOf.get(id) || 0)]; if (n) floorOf.set(id, n); else floorOf.delete(id); }
      if (floorFull.has(id)) { floorFull.set(id, slotsFor(b)[slotsFor(a).indexOf(floorFull.get(id))]); persist(id); } } catch (e) {}
  }
  const orgWins = set => zOrder.filter(id => floating.has(id) && !minimized.has(id) && !awayWs(id) && !pip.includes(id) && (floorOf.get(id) || 0) === set);   // back to front
  function orgFulls(set) {                            // a page's full-screen apps: the one in front, and all those behind its windows (1.0.560: all)
    const st = floorLast.get(deskKey() + (set ? "|f" + set : "")), ok = id => id && isFullPage(id) && !awayWs(id) && (fullFloorOf(id) ?? set) === set, front = ok(st?.full) ? st.full : null, seen = new Set(front ? fullMem(front) : []), under = [];
    for (const id of [...fullPast].reverse().concat([...floorFull.keys()])) { if (seen.has(id) || !ok(id) || fullFloorOf(id) !== set) continue; for (const m of fullMem(id)) seen.add(m); under.unshift(id); }
    return { front, under };
  }
  function orgApps(id) { const v = vSplit(id), m = v ? v.pages.map(p => p.dataset.id) : groupFloat.has(id) || (!floating.has(id) && isTiled(pageOf(id))) ? membersOf(pageOf(id)) : []; return m.length ? m : [id]; }   // a window's apps
  function orgRect(id, ss) {                          // where a page's window is (on the desktop, in pixels)
    if (!floating.has(id)) return { x: 0, y: 0, w: ss.width, h: ss.height };
    const l = pageLook.get(id); if (l && (awayWs(id) || floorOfW(id) !== curFloor())) return { x: l.x * ss.width, y: l.y * ss.height, w: l.w * ss.width, h: l.h * ss.height };
    return pxRect(id, ss);
  }
  function orgTile(id, r) {                           // a window in a page: its picture (a split: each pane's), its title bar, its icon
    const show = groupFloat.has(id) ? (splitFocus.get(id) || id) : id, t = document.createElement("div"); t.className = "vos-org-win"; t.dataset.id = id;
    const mem = orgApps(id), el = floating.has(id) ? targetOf(pageOf(id)) : null, tb = el && !bareWins.has(id) ? el.querySelector(":scope > .ft-titlebar") : null, th = tb ? Math.min(60, tb.offsetHeight) : 0, body = document.createElement("div"); body.className = "vos-org-body"; const clip = document.createElement("div"); clip.className = "vos-org-clip"; const ics = document.createElement("div"); ics.className = "vos-org-ics";
    if (th > 8) { const bar = document.createElement("div"); bar.className = "vos-org-tb"; bar.innerHTML = "<i></i><i></i><i></i>"; bar.style.height = th + "px"; const c = getComputedStyle(tb).backgroundColor; if (!/(, 0\)|\/ 0\))$/.test(c)) bar.style.backgroundColor = c; clip.appendChild(bar); }
    const prs = mem.length > 1 ? mem.map(m => pageOf(m)?.getBoundingClientRect()).filter(q => q && q.width) : [], col = prs.length === mem.length && (Math.max(...prs.map(q => q.top)) - Math.min(...prs.map(q => q.top))) > (Math.max(...prs.map(q => q.left)) - Math.min(...prs.map(q => q.left)));
    if (col) body.setAttribute("data-col", "");
    mem.forEach((m, i) => { const pn = document.createElement("div"); pn.className = "vos-org-pane"; pn.dataset.tab = m; const q = prs.length === mem.length && mem.length > 1 ? prs[i] : null;
      if (q) pn.style.flex = `${Math.max(1, Math.round(col ? q.height : q.width))} 1 0`;
      const u = appPic(m) || appPic(show); if (u) { const ic = document.createElement("span"); ic.className = "vos-org-ic"; const im = document.createElement("img"); im.src = u; im.alt = ""; ic.appendChild(im); ics.appendChild(ic); }
      body.appendChild(pn); try { pagePicture(pn, Number(m), q ? { w: q.width, h: q.height } : { w: r.w, h: Math.max(60, r.h - th) }); } catch (e) {} });
    clip.appendChild(body); t.append(clip, ics); return t;
  }
  /* (renderNow) the Organizer as it should be now */
  function orgAi(b) {                                 // 1.0.549: Claude / ChatGPT in the Organizer: their tab bar icon is not needed (css 08)
    const v = floorsOn === false || !orgReady ? "" : [["ai-claude", "vosclaude"], ["ai-gpt", "vosgpt"]].filter(q => org.W.some(w => w.k === q[0] || w.k === "ai")).map(q => q[1]).join(" ");
    if ((b.getAttribute("data-vos-org-ai") || "") !== v) { if (v) b.setAttribute("data-vos-org-ai", v); else b.removeAttribute("data-vos-org-ai"); }
  }
  function floorPanel() {
    const b = browserEl(); if (!b) return;
    orgAi(b);
    if (floorsOn === false) { if (orgUi) { orgUi.remove(); orgUi = null; orgTiles.clear(); floorEdge?.remove(); floorEdge = null; } orgStrip(); return; }
    if (!orgReady) return;
    if (!orgUi || !orgUi.isConnected) { orgTiles.clear(); orgMake(b); }
    orgStrip();
    const k = deskKey(), n = pageCount(k), ss = stackRect(), keep = new Set(), box = orgUi.__pgs, add = box.querySelector(".vos-org-new");
    const pages = () => {
    for (const e of box.querySelectorAll(".vos-org-pg")) if (+e.dataset.p > n) e.remove();
    for (let i = 1; i <= n; i++) if (!box.querySelector(`.vos-org-pg[data-p="${i}"]`)) {
      const e = document.createElement("div"); e.className = "vos-org-pg"; e.dataset.p = i; e.tabIndex = 0; e.setAttribute("role", "button"); e.setAttribute("aria-label", "Page " + i); e.title = "Click: swap with the desktop";
      e.innerHTML = `<div class="vos-org-sheet"></div>`;
      box.insertBefore(e, add); if (orgUi.__seen) e.animate([{ opacity: 0, scale: .8 }, { opacity: 1, scale: 1 }], { duration: 240, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
    orgUi.toggleAttribute("data-full3", n > 2); orgFit(); };
    if (orgUi.__seen && box.querySelectorAll(".vos-org-pg").length !== n) orgGlide(pages); else pages();   // (a page more or less: the rest glides)
    const put = [];                                  // 1.0.547 perf: all read, then all put in (it was a layout per window)
    for (let i = 1; i <= n; i++) {
      const sheet = box.querySelector(`.vos-org-pg[data-p="${i}"] > .vos-org-sheet`), fu = pageFulls(i);
      [...fu.under, ...pageWins(i), ...fu.front].forEach((id, z) => {
        keep.add(id); const r = orgRect(id, ss), sig = orgApps(id).join() + "|" + bareWins.has(id), at = `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.w)},${Math.round(r.h)},${z}`;
        let t = orgTiles.get(id);
        if (!t || t.__sig !== sig) { const o = t; t = orgTile(id, r); t.__sig = sig; orgTiles.set(id, t); if (o) put.push(() => o.remove()); }
        if (t.__at !== at) { t.__at = at; Object.assign(t.style, { left: Math.round(r.x) + "px", top: Math.round(r.y) + "px", width: Math.round(r.w) + "px", height: Math.round(r.h) + "px", zIndex: z + 1 }); t.style.setProperty("--rest", Math.max(0, Math.round(ss.height - r.y - r.h)) + "px"); }
        if (t.parentNode !== sheet) put.push(() => { sheet.appendChild(t); return t; });
      });
      put.push(() => sheet.parentNode.toggleAttribute("data-empty", !sheet.childElementCount) && 0);
    }
    for (const t of put.map(f => f())) if (t) orgPics(t);
    for (const [id, t] of orgTiles) if (!keep.has(id)) { orgTiles.delete(id); if (!t.__fly) t.remove(); }
    orgUi.__seen = true;
    if (b.getAttribute("data-vos-floor") !== String(curFloor())) b.setAttribute("data-vos-floor", String(curFloor()));
    if (!floorPanel.q) floorPanel.q = requestAnimationFrame(() => { floorPanel.q = 0; floorHide(); });
    clearTimeout(floorPanel.t); floorPanel.t = setTimeout(floorHide, 420);   // (and once the windows have landed)
  }
  function orgPics(t) { for (const pn of t.querySelectorAll(".vos-org-pane")) { const id = Number(pn.dataset.tab); if (Date.now() - (picAt.get(id) || 0) > 3000) { picAt.delete(id); try { pagePicture(pn, id, { w: pn.offsetWidth || 400, h: pn.offsetHeight || 300 }); } catch (e) {} } } }   // (just put in a page: as it is now)

  /* ---- where it is, how big: everything in pixels, from the desktop's own area ---- */
  let orgHold = null;                                 // 1.0.565: while you size the bar, the area it stands in is held: read back from the desktop beside it - which moves with it, a frame late - its outer edge went left and right
  function orgArea() { if (orgHold) return orgHold; const s = stackRect(), d = orgRoom.d, q = orgRoom.s; const l = s.left - (q === "l" ? d : 0), r = s.right + (q === "r" ? d : 0), t = s.top - (q === "t" ? d : 0), b = s.bottom + (q === "b" ? d : 0); return { l, t, r, b, w: r - l, h: b - t }; }
  function orgDims() {                                // a page's size and the bar's
    const a = orgArea(), st = orgRoomy(), row = orgRow(), w = Math.round(Math.max(84, Math.min(org.w, a.w * .5))), n = pageCount(), was = orgHold && orgUi?.dataset.size, size = row ? "row" : w < (was === "thin" ? 140 : 132) ? "thin" : w < (was === "wide" ? 242 : 250) ? "normal" : "wide", pad = w < 132 ? 7 : 10;   // (1.0.549: lying down it can be as thin: --pd)
    const cols = size === "wide" ? n : 1, tw = row ? Math.round(w * .8) : (w - 2 * pad - 8 * (cols - 1)) / cols;
    let W = a.w, H = a.h; if (st) { if (row) H -= Math.round(tw / Math.max(1.3, Math.min(2, a.w / a.h))) + 2 * pad; else W -= w; }
    const ar = Math.max(1.2, Math.min(2, row ? a.w / a.h : W / H)), th = Math.round(tw / ar), K = Math.min(tw / W, th / H);
    const bh = th + 2 * pad, ro = Math.round(Math.min(28, 10 + (row ? bh : w) * .1));   // 1.0.549: its corner: less round when it is small. What is in it: the same centre, so the gap is even all the way round
    return { a, w, size, pad, cols, tw, th, K, W, H, OX: (tw - W * K) / 2, OY: (th - H * K) / 2, bh, ro, ri: ro - pad };
  }
  function orgFit() {
    if (!orgUi) return;
    const d = orgGeo = orgDims(), u = orgUi, row = orgRow(), st = orgSticky(), key = [d.a.l, d.a.t, d.a.r, d.a.b, innerWidth, innerHeight, d.w, d.size, d.cols, d.tw, d.th, d.K, org.pos, org.mode, org.auto, st, u.querySelectorAll(".vos-org-pg").length, u.hasAttribute("data-drag"), org.W.map(w => w.k).join()].join("|");
    if (u.__key === key) return; u.__key = key;
    u.dataset.pos = org.pos; u.dataset.mode = st ? "sticky" : "float"; u.toggleAttribute("data-room", orgRoomy()); u.toggleAttribute("data-as", st && org.mode !== "sticky");   // (data-as: Floating as a Bar - the same places in it, another container)
    u.dataset.size = d.size; if (floorEdge) { floorEdge.dataset.pos = org.pos; floorEdge.style.setProperty("--at", d.a.t + "px"); }
    const V = { "--al": d.a.l, "--at": d.a.t, "--ar": innerWidth - d.a.r, "--ab": innerHeight - d.a.b, "--bw": d.w, "--bh": d.bh, "--tw": d.tw, "--th": d.th, "--ro": d.ro, "--ri": d.ri, "--pd": d.pad }; u.toggleAttribute("data-low", row && d.w < 132);
    for (const v in V) u.style.setProperty(v, V[v] + "px"); u.style.setProperty("--k", d.K); u.style.setProperty("--cols", d.cols);
    for (const e of u.querySelectorAll(".vos-org-sheet")) Object.assign(e.style, { width: d.W + "px", height: d.H + "px", transform: `translate(${d.OX}px, ${d.OY}px) scale(${d.K})` });
    orgRoomFor(d);
  }
  /* more than the screen holds: it scrolls */
  function orgRoomFor(d) {
    const u = orgUi, z = orgList(), row = orgRow(), st = orgSticky(); if (!z) return; const col = d.size === "wide" ? (d.w - 28) / 2 : 0;
    u.style.setProperty("--col", Math.round(col) + "px"); let run = [];
    const close = () => { run.forEach((e, i) => e.toggleAttribute("data-wide", d.size === "wide" && i === run.length - 1 && run.length % 2 === 1)); run = []; };   // (wide, two in a row: one left alone takes the whole row)
    for (const e of z.children) if (/^(pages|cal|notes|clockcal|ai)$/.test(e.dataset.k)) { e.removeAttribute("data-wide"); close(); } else run.push(e); close();
    const past = () => { const e = z.lastElementChild; return !!e && (row ? e.offsetLeft + e.offsetWidth + 9 > z.clientWidth : e.offsetTop + e.offsetHeight + 9 > z.clientHeight); };
    u.style.left = "";
    const over = past(); if (over !== u.hasAttribute("data-scroll")) u.toggleAttribute("data-scroll", over);
    if (row && !st) u.style.left = Math.round(d.a.l + (d.a.w - u.offsetWidth) / 2) + "px";   // (in the middle of the desktop)
  }
  /* STICKY: the bar has a strip of its own and the desktop starts beside it */
  function orgStrip(live) {                           // live (1.0.563): while you size it - the lengths on the desktop's element alone: nothing else needs them
    live = live || !!orgHold; const b = browserEl(); if (!b) return false; const at0 = (live && document.getElementById("webpage-stack")) || document.documentElement;
    const on = floorsOn !== false && orgReady && !!orgUi && orgRoomy(), fb = floorsOn !== false && orgReady && !!orgUi && org.mode !== "sticky" && !org.auto, d = on || fb ? orgDims() : null, at = orgRow() ? org.pos[2] : org.pos[0], s = on ? at : "", wide = d ? (orgRow() ? d.bh : d.w) : 0, px = on ? wide : 0, fw = wide + (orgRow() ? 24 : 20);
    if ((b.getAttribute("data-vos-fullbar") || "") !== (fb ? at : "")) { if (fb) b.setAttribute("data-vos-fullbar", at); else b.removeAttribute("data-vos-fullbar"); }
    if (fb && orgStrip.w !== fw) at0.style.setProperty("--vos-fullbar", (orgStrip.w = fw) + "px");
    if (orgRoom.s === s && orgRoom.d === px && (b.getAttribute("data-vos-strip") || "") === s) return false;
    orgRoom = { s, d: px }; at0.style.setProperty("--vos-strip", px + "px");
    if (s) b.setAttribute("data-vos-strip", s); else b.removeAttribute("data-vos-strip");
    stackMoved(); if (orgUi) orgUi.__key = ""; queueRender(); window.vosSetFit?.(); return true;   // (Settings: not lost under it)
  }
  function orgShift(fn) {                             // the desktop makes room: its windows glide to their new places
    const els = []; if (!mission && !calm.matches) for (const id of floating) if (!minimized.has(id) && !awayWs(id) && !offFloor(id)) els.push(...splitEls(id, targetOf(pageOf(id))), frames.get(id));
    flip(els.filter(Boolean), () => { fn(); orgStrip(); stackMoved(); render(); });
  }
  function orgSet(o) { const go = () => { Object.assign(org, o); orgSave(); if (orgUi) orgUi.__key = ""; orgWidgets(); orgFit(); }; if (o.mode || o.auto != null || ((o.pos || o.w) && (orgSticky() || bento.on))) ((o.mode || o.auto != null) && !o.pos ? orgGlide(() => orgShift(go)) : orgShift(go)); else go(); orgPeek(1500); queueRender(); }
  function orgAt(el) { let x = 0, y = 0, e = el; while (e && e !== orgUi) { x += e.offsetLeft - (e === el ? 0 : e.scrollLeft); y += e.offsetTop - (e === el ? 0 : e.scrollTop); e = e.offsetParent; } return { x: x + orgUi.offsetLeft, y: y + orgUi.offsetTop }; }   // (its place at rest: not mid-slide)

  /* ---- THE SWAP: the windows themselves fly between the desktop and the page; near the page its small picture takes over
     (it is above the glass). Only translate, scale and opacity move ---- */
  function orgFly(e, kf) {                            // a window's part, or its picture
    e.__orgA?.cancel(); const real = !e.classList.contains("vos-org-win");
    if (real) e.setAttribute("data-vos-fly", ""); else e.parentNode?.setAttribute("data-fly", "");   // (a page shows nothing past its edges - but for a window on its way)
    e.__fly = true; e.style.setProperty("transform-origin", "50% 50%", "important");
    const a = e.__orgA = e.animate(kf, { duration: FLOOR_MS, easing: ORG_GO, fill: "both" });
    const end = () => { if (e.__orgA !== a) return; e.__orgA = null; e.__fly = false; const sh = e.parentNode; if (real) e.removeAttribute("data-vos-fly"); a.cancel(); e.style.removeProperty("transform-origin"); if (!real && orgTiles.get(e.dataset.id) !== e) e.remove(); if (!real && sh && ![...sh.children].some(x => x.__fly)) sh.removeAttribute("data-fly"); };
    a.onfinish = end; setTimeout(end, FLOOR_MS + 400); return a;
  }
  function orgTo(i) { const p = orgUi?.querySelector(`.vos-org-pg[data-p="${i}"]`); if (!p || !orgGeo) return null; const o = orgAt(p), s = stackRect(), g = orgGeo; return { k: g.K, x: X => o.x + g.OX + (X - s.left) * g.K, y: Y => o.y + g.OY + (Y - s.top) * g.K }; }   // a point of the desktop -> where page i shows it
  function orgFrom(ids, i) { const tiles = new Map(ids.map(id => [id, orgTiles.get(id)])); for (const t of tiles.values()) if (t) t.__fly = true; return { i, at: orgTo(i), tiles }; }
  const orgBox = r => ({ cx: r.left + r.width / 2, cy: r.top + r.height / 2 });
  function orgParts(id) { const el = targetOf(pageOf(id)); return el ? splitEls(id, el) : []; }
  const orgSeen = e => { const c = getComputedStyle(e); return e.offsetWidth > 0 && c.visibility !== "hidden" && c.display !== "none"; };
  function orgFlyIn(ids, from) {                      // out of page `from.i`, to their places on the desktop (already drawn there)
    const b = browserEl(); if (!from?.at || calm.matches || mission || !b?.hasAttribute("data-ft-desktop")) { for (const t of from?.tiles.values() || []) if (t && orgTiles.get(t.dataset.id) !== t) t.remove(); return; }
    const go = [];                                   // 1.0.547 perf: every place read first, then all of them start
    for (const id of ids) {
      for (const e of orgParts(id)) { if (!orgSeen(e)) continue; const r = e.getBoundingClientRect(), c = orgBox(r), p = from.at;
        go.push(() => orgFly(e, [{ translate: `${p.x(c.cx) - c.cx}px ${p.y(c.cy) - c.cy}px`, scale: p.k, opacity: 0 }, { opacity: 0, offset: .2 }, { opacity: 1, offset: .55 }, { translate: "0px 0px", scale: 1, opacity: 1 }])); }
      const f = frames.get(id); if (f) go.push(() => { f.style.setProperty("opacity", "0"); clearTimeout(f.__flyT); f.__flyT = setTimeout(() => f.style.removeProperty("opacity"), FLOOR_MS); });   // 1.0.553: (an animation of nothing kept the main thread awake)
      const t = from.tiles.get(id); if (t?.isConnected) go.push(orgTileFly(t, true));
    }
    for (const f of go) f?.();
  }
  function orgTileFly(t, out) {                       // a page's picture: from (or to) the window's real place
    const g = orgGeo, s = stackRect(), p = t.closest(".vos-org-pg"); if (!g || !p) return null; const o = orgAt(p), cx = t.offsetLeft + t.offsetWidth / 2, cy = t.offsetTop + t.offsetHeight / 2;
    const big = { translate: `${(s.left + cx - (o.x + g.OX + cx * g.K)) / g.K}px ${(s.top + cy - (o.y + g.OY + cy * g.K)) / g.K}px`, scale: 1 / g.K }, small = { translate: "0px 0px", scale: 1 };
    return () => orgFly(t, out ? [{ ...small, opacity: 1 }, { opacity: 1, offset: .2 }, { opacity: 0, offset: .55 }, { ...big, opacity: 0 }] : [{ ...big, opacity: 0 }, { opacity: 0, offset: .45 }, { opacity: 1, offset: .8 }, { ...small, opacity: 1 }]);
  }
  function orgFlyOut(ids, was, i) {                   // from where they were (was: part -> its box) into page i (already drawn in it)
    const p = orgTo(i); if (!p || calm.matches || mission) return; const go = [];
    for (const id of ids) {
      for (const e of orgParts(id)) { const q = was.get(e); if (!q) continue; const r = e.getBoundingClientRect(); if (!r.width) continue; const c = orgBox(r), a = orgBox(q);
        go.push(() => orgFly(e, [{ translate: `${a.cx - c.cx}px ${a.cy - c.cy}px`, scale: q.width / r.width, opacity: 1 }, { opacity: 1, offset: .45 }, { opacity: 0, offset: .8 }, { translate: `${p.x(c.cx) - c.cx}px ${p.y(c.cy) - c.cy}px`, scale: p.k, opacity: 0 }])); }
      const t = orgTiles.get(id); if (t) go.push(orgTileFly(t, false));
    }
    for (const f of go) f?.();
  }
  /* 1.0.566: LET GO OVER A PAGE: the small window in your hand goes straight to its place in the page, over the Organizer all the way,
     and its picture there goes with it, in the same place and size, and is what stays */
  function orgLand(id, was, i) {
    const t = orgTiles.get(id), g = orgGeo, pg = t?.closest(".vos-org-pg"); if (!g || !pg || !t.offsetWidth || calm.matches || mission || !was.size) return liftOff();
    const o = orgAt(pg), go = [], els = []; let l = 1e9, tp = 1e9, rt = -1e9, bt = -1e9;
    for (const q of was.values()) { l = Math.min(l, q.left); tp = Math.min(tp, q.top); rt = Math.max(rt, q.right); bt = Math.max(bt, q.bottom); }
    const X = (l + rt) / 2, Y = (tp + bt) / 2, tx = o.x + g.OX + (t.offsetLeft + t.offsetWidth / 2) * g.K, ty = o.y + g.OY + (t.offsetTop + t.offsetHeight / 2) * g.K, z = t.offsetWidth * g.K / (rt - l);   // (in the hand: around X, Y; in the page: around tx, ty, z times as big)
    for (const e of orgParts(id)) { const q = was.get(e); if (!q) continue; const r = e.getBoundingClientRect(); if (!r.width) continue; const c = orgBox(r), a = orgBox(q); els.push(e); roundAs(e, q.width / r.width, 5);
      go.push(() => { e.__orgA?.cancel(); e.setAttribute("data-vos-fly", ""); e.__fly = true; e.style.setProperty("transform-origin", "50% 50%", "important");
        e.__orgA = e.animate([{ translate: `${a.cx - c.cx}px ${a.cy - c.cy}px`, scale: q.width / r.width }, { translate: `${tx + (a.cx - X) * z - c.cx}px ${ty + (a.cy - Y) * z - c.cy}px`, scale: q.width * z / r.width }], { duration: FLOOR_MS, easing: ORG_GO, fill: "both" }); }); }
    go.push(() => orgFly(t, [{ translate: `${(X - tx) / g.K}px ${(Y - ty) / g.K}px`, scale: 1 / z }, { translate: "0px 0px", scale: 1 }]));
    for (const f of go) f();
    const L = landing = { id, els }, t0 = performance.now(), fade = () => { for (const e of els) e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: "forwards", id: "land" }); L.t = setTimeout(landEnd, 125); };   // (it stays on top until the page has its picture: never a blank one)
    const wait = () => { if ([...t.querySelectorAll(".vos-org-pane")].every(p => p.style.backgroundImage || pagePics.has(Number(p.dataset.tab))) || performance.now() - t0 > FLOOR_MS + 300) fade(); else L.t = setTimeout(wait, 40); };
    L.t = setTimeout(wait, FLOOR_MS);
  }
  function orgLeave(ids) {                            // (before they go) where each part is, and the window's place, for its picture
    const was = new Map(), ss = stackRect();
    for (const id of ids) { const r = pxRect(id, ss); pageLook.set(id, { x: r.x / ss.width, y: r.y / ss.height, w: r.w / ss.width, h: r.h / ss.height }); for (const e of orgParts(id)) if (orgSeen(e)) was.set(e, e.getBoundingClientRect()); for (const m of orgApps(id)) picAt.delete(Number(m)); }
    return was;
  }
  function orgSwap(i) {                               // page i <-> the desktop
    const k = deskKey(), s = slotsFor(k); if (floorsOn === false || i < 1 || i > pageCount(k)) return;
    orgPeek(1300); setFloor(s[i]);
  }
  function orgPeek(ms) { if (!orgUi) return; floorPeek = true; floorHide(); if (orgUi.matches(":hover")) clearTimeout(peekT); else floorPeekEnd(ms); }

  /* ---- the bar itself ---- */
  function orgMake(b) {
    const u = orgUi = document.createElement("div"); u.className = "vos-org vos-vars"; u.setAttribute("data-hide", "");
    u.innerHTML = `<div class="vos-org-list"><div class="vos-org-pgs"><div class="vos-org-new"></div></div></div><div class="vos-org-rz"></div>`;
    b.appendChild(u); u.__key = ""; u.__pgs = u.querySelector(".vos-org-pgs"); u.__pgs.remove();
    u.addEventListener("click", ev => {
      const p = ev.target.closest(".vos-org-pg"); if (Date.now() - floorDropAt < 350) return;
      if (p) { ev.stopPropagation(); orgSwap(+p.dataset.p); }
    });
    u.addEventListener("keydown", ev => { const p = ev.target.closest?.(".vos-org-pg"); if (p && ev.target === p && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); orgSwap(+p.dataset.p); } });
    u.addEventListener("contextmenu", ev => { ev.preventDefault(); ev.stopPropagation(); orgMenu(ev.clientX, ev.clientY, ev.target.closest(".vos-org-wg"), ev.target.closest(".vos-org-pg")); });
    u.addEventListener("pointerleave", () => floorPeekEnd(500));
    u.addEventListener("pointerenter", () => { if (floorPeek) clearTimeout(peekT); });
    u.addEventListener("wheel", ev => { const z = ev.target.closest(".vos-org-list"); if (z && orgRow() && Math.abs(ev.deltaY) > Math.abs(ev.deltaX)) { z.scrollLeft += ev.deltaY; ev.preventDefault(); } ev.stopPropagation(); }, { passive: false });
    u.addEventListener("focusout", () => setTimeout(floorHide, 200));
    u.addEventListener("pointerdown", ev => {
      ev.stopPropagation(); const t = ev.target;
      if (ev.button !== 0 || (t.tagName === "TEXTAREA" && t === document.activeElement)) return;
      if (t.closest(".vos-org-rz")) return orgResize(ev);
      const w = t.closest(".vos-org-win"); if (w && (floating.has(w.dataset.id) || (isFullPage(w.dataset.id) && !awayWs(w.dataset.id)))) return orgTileGrab(ev, w);   // 1.0.563: a full-screen app too (it moved the bar)
      const g = t.closest(".vos-org-wg"); if (g && orgList().childElementCount > 1) return orgWgGrab(ev, g);   // (alone, the pages move the whole bar)
      orgMove(ev);
    });
    u.querySelector(".vos-org-rz").addEventListener("dblclick", () => orgSet({ w: ORG_W }));
    orgWidgets();
  }
  function orgTrack(ev, start, step, end) {           // a drag: from its first 5 pixels to the pointer's release
    const x0 = ev.clientX, y0 = ev.clientY, pid = ev.pointerId; let on = false, done = false, at = ev;
    // 1.0.553: the cover every other drag has: without it the web page under the pointer took the moves and the release, and the
    // drag hung in the air. From the press on, just under the bar (a click still reaches it); over everything once it moves
    const sh = document.createElement("div"); sh.className = "ft-shield"; sh.style.setProperty("z-index", "1899", "important"); document.body.appendChild(sh);
    sh.__end = () => up({ pointerId: pid, type: "pointercancel", clientX: at.clientX, clientY: at.clientY });
    const off = () => { done = true; sh.remove(); for (const [n, f] of [["pointermove", mv], ["pointerup", up], ["pointercancel", up]]) removeEventListener(n, f, true); };
    const mv = e => { if (e.pointerId !== pid) return; if (e.pointerType === "mouse" && !e.buttons) return up({ pointerId: pid, type: "pointerup", clientX: e.clientX, clientY: e.clientY }); at = e;   // (let go where nobody saw it)
      if (!on) { if (Math.hypot(e.clientX - x0, e.clientY - y0) < 5) return; on = true; sh.style.removeProperty("z-index"); start(e); } if (step(e, e.clientX - x0, e.clientY - y0) === true) { off(); floorDropAt = Date.now(); } };   // (true: another drag goes on with it)
    const up = e => { if (e.pointerId !== pid || done) return; off(); if (on) { floorDropAt = Date.now(); end(e, e.type === "pointerup"); } };
    for (const [n, f] of [["pointermove", mv], ["pointerup", up], ["pointercancel", up]]) addEventListener(n, f, true);
  }
  /* dragged: it lies down at the bottom center, or snaps to the left or right edge - top, middle or bottom */
  function orgMove(ev) {
    const u = orgUi; let a;
    orgTrack(ev, () => { closeWsMenu(); u.setAttribute("data-moving", ""); }, (e, dx, dy) => { u.style.setProperty("translate", `${dx}px ${dy}px`); }, (e, ok) => {
      a = u.getBoundingClientRect(); const q = orgArea(), cx = ((orgRow() ? e.clientX : a.left + a.width / 2) - q.l) / q.w,   // (lying down it is wide: where the pointer lets go)
        cy = (a.top + a.height / 2 - q.t) / q.h, py = (e.clientY - q.t) / q.h, mid = cx > 1 / 3 && cx < 2 / 3 && (cy > 2 / 3 || py > .82 ? "c-b" : cy < 1 / 3 || py < .18 ? "c-t" : "");
      u.style.removeProperty("translate");
      if (ok) orgSet({ pos: mid ? mid : (cx < .5 ? "l" : "r") + "-" + (cy < 1 / 3 ? "t" : cy > 2 / 3 ? "b" : "c") });
      orgFit(); const z = { x: u.offsetLeft, y: u.offsetTop }; u.removeAttribute("data-moving");
      u.animate([{ translate: `${a.left - z.x}px ${a.top - z.y}px` }, { translate: "0px 0px" }], { duration: 320, easing: "cubic-bezier(.2,.9,.25,1)" });
      setTimeout(floorHide, 340);
    });
  }
  function orgResize(ev) {
    ev.preventDefault(); const u = orgUi, w0 = orgGeo?.w || org.w, k = org.pos[0] === "r" ? -1 : 1; closeWsMenu();
    let raf = 0; const go = () => { raf = 0; orgFit(); orgStrip(true); if (bento.on) queueRender(); };   // 1.0.563: once a frame, and the desktop (or the full-screen app) beside it in the same one
    orgTrack(ev, () => { orgHold = orgArea(); u.setAttribute("data-sizing", ""); }, (e, dx, dy) => { org.w = Math.round(Math.max(84, Math.min(360, orgRow() ? w0 - dy * 2 * (orgTop() ? -1 : 1) : w0 + dx * k))); if (!raf) raf = requestAnimationFrame(go); },
      () => { cancelAnimationFrame(raf); orgHold = null; go(); const r = document.documentElement.style, z = document.getElementById("webpage-stack")?.style; if (orgStrip.w) r.setProperty("--vos-fullbar", orgStrip.w + "px"); r.setProperty("--vos-strip", orgRoom.d + "px"); z?.removeProperty("--vos-fullbar"); z?.removeProperty("--vos-strip");
        u.removeAttribute("data-sizing"); orgSet({ w: org.w }); });
  }
  /* A PAGE'S WINDOW, DRAGGED: you hold it by its title bar (1.0.553). Off the bar it is a window again in your hand - the same drag as any
     window's: it snaps, splits, goes to a pinned corner or back into a page. On another page: in it */
  function orgTileGrab(ev, t) {
    landEnd();
    const id = t.dataset.id, ss = stackRect(), r = orgRect(id, ss), q = t.getBoundingClientRect(), K = orgGeo?.K || .12, gy = Math.round(Math.max(12, (parseFloat(t.querySelector(".vos-org-tb")?.style.height) || 24) / 2)),
      gx = Math.round(Math.max(Math.min(r.w / 2, 96), Math.min((ev.clientX - q.left) / q.width * r.w, r.w - 70))), small = String(K * 1.15); let g, over = null, big = false;   // (gx, gy: the point held - on the title bar, past its lights)
    const mem = orgApps(id), full = !floating.has(id);   // 1.0.563: full: a full-screen app - in your hand at half its size; let go, it fills the screen from there
    const mark = p => { if (p === over) return; over?.removeAttribute("data-drop"); over = p; over?.setAttribute("data-drop", ""); };
    const size = b => { if (b !== big) { big = b; g?.style.setProperty("scale", b ? (full ? ".5" : "1") : small); } };
    const lift = e => {                               // off the bar: the real window, in the same place, under its picture until it has grown
      const home = { ...r }, x = g, off = e2 => x.style.setProperty("translate", `${e2.clientX - gx}px ${e2.clientY - gy}px`);
      pageLook.delete(id); const s2 = stackRect(), cur = curFloor();
      setPx(id, clampRect({ x: e.clientX - gx - s2.left, y: e.clientY - gy - s2.top, w: r.w, h: r.h })); if (cur) floorOf.set(id, cur); else floorOf.delete(id);
      raise(id); render(); const w = targetOf(pageOf(id)); t.style.opacity = "";
      if (!w?.hasAttribute("data-ft-float")) return false;
      addEventListener("pointermove", off, true);
      setTimeout(() => { const a = x.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, fill: "forwards" }), end = () => { removeEventListener("pointermove", off, true); x.remove(); }; a.onfinish = end; setTimeout(end, 300); }, calm.matches ? 0 : 230);
      startGesture(e, w, "move", undefined, home); setTimeout(markPills, 80); return true;
    };
    orgTrack(ev, () => {
      closeWsMenu(); floorPeek = true; clearTimeout(peekT); orgDragOn();
      g = t.cloneNode(true); g.className = "vos-org-win vos-org-ghost vos-vars"; Object.assign(g.style, { left: "0px", top: "0px", width: r.w + "px", height: r.h + "px", transformOrigin: `${gx}px ${gy}px`, scale: String(K), opacity: "", zIndex: "" });
      browserEl().appendChild(g); t.style.opacity = "0"; void g.offsetWidth; g.style.scale = small;
      for (const pn of g.querySelectorAll(".vos-org-pane")) { const cap = vivaldi?.thumbnails?.captureTab; if (!cap) break; const w = Math.min(1600, Math.round(pn.offsetWidth * 1.5)), h = Math.round(w * pn.offsetHeight / Math.max(1, pn.offsetWidth));   // (sharp, at its real size)
        const done = d => { void chrome.runtime.lastError; const u = typeof d === "string" ? d : d?.image || d?.dataUrl || ""; if (u && g?.isConnected) pn.style.setProperty("background-image", `url("${u}")`, "important"); }; try { const p = cap.call(vivaldi.thumbnails, Number(pn.dataset.tab), { encodeFormat: "jpg", encodeQuality: 80, fullPage: false, width: w, height: h }, done); p?.then?.(done, () => {}); } catch (e) {} }
    }, e => { g.style.setProperty("translate", `${e.clientX - gx}px ${e.clientY - gy}px`); const p = Math.hypot(e.clientX - ev.clientX, e.clientY - ev.clientY) < 24 ? null : orgHit(e.clientX, e.clientY), out = !p && !floorOverUi(e.clientX, e.clientY); mark(p); size(out);   // (1.0.563: a few pixels are no choice: the pages make room as you lift it, and the next one came under the pointer)
      if (out && !bento.on && !awayWs(id) && floating.has(id) && !pip.includes(id)) return lift(e); },   // (Bento on, or another desktop's window: it comes as you let go)
    (e, ok) => {
      const p = over, own = t.closest(".vos-org-pg"), on = floorOverUi(e.clientX, e.clientY); mark(null); if (!p || p.dataset.p) orgDragOff();
      const off = ms => { const x = g; setTimeout(() => x.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: "forwards" }).onfinish = () => x.remove(), ms); };
      if (!ok || (!p && on) || p === own || (full ? !isFullPage(id) : !floating.has(id))) { t.style.opacity = ""; off(0); orgFit(); return floorPeekEnd(700); }
      if (full) {
        if (p) { const i = p.dataset.p ? +p.dataset.p : pageAdd(); orgUi?.removeAttribute("data-drag"); t.style.opacity = ""; if (i) fullTo(id, slotsFor(deskKey())[i]); render(); setTimeout(markPills, 80); off(0); return floorPeekEnd(900); }
        const s2 = stackRect(), x = g; pageOut(id, true); floorPeekEnd(700); if (calm.matches) return x.remove();
        const a = x.animate([{ translate: x.style.translate, scale: getComputedStyle(x).scale }, { translate: `${s2.left + r.x}px ${s2.top + r.y}px`, scale: "1" }], { duration: 280, easing: "cubic-bezier(.2,.9,.25,1)", fill: "forwards" }); let gone = false;
        const end = () => { if (gone) return; gone = true; const b = x.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: "forwards" }); b.onfinish = () => x.remove(); setTimeout(() => x.remove(), 400); }; a.onfinish = end; setTimeout(end, 500); return;
      }
      if (p) { const i = p.dataset.p ? +p.dataset.p : pageAdd(); orgUi?.removeAttribute("data-drag"); t.style.opacity = ""; if (i) toFloor(id, slotsFor(deskOfW(id))[i]); render(); off(0); return floorPeekEnd(900); }
      if (awayWs(id)) pageBring(0, id);
      pageLook.delete(id); const s2 = stackRect(), cur = curFloor();
      setPx(id, clampRect({ x: e.clientX - gx - s2.left, y: e.clientY - gy - s2.top, w: r.w, h: r.h })); if (cur) floorOf.set(id, cur); else floorOf.delete(id);
      raise(id); persist(id); render(); activate(groupFloat.has(id) ? (splitFocus.get(id) || id) : id); setTimeout(markPills, 80); off(90); floorPeekEnd(700);
    });
  }
  const orgDragOn = () => orgGlide(() => { orgUi.setAttribute("data-drag", ""); orgFit(); });   // (room for a new page)
  const orgDragOff = () => { if (orgUi?.hasAttribute("data-drag")) orgGlide(() => { orgUi.removeAttribute("data-drag"); orgFit(); }); };
  function orgHit(x, y) {                             // the page (or the new page's place) under a point
    if (!orgUi || orgUi.hasAttribute("data-hide")) return null; const z = orgList().getBoundingClientRect(); if (orgUi.hasAttribute("data-scroll") && (x < z.left || x > z.right || y < z.top || y > z.bottom)) return null;   // (scrolled out of sight)
    for (const e of orgUi.querySelectorAll(".vos-org-pg, .vos-org-new")) { const r = e.getBoundingClientRect(); if (r.width && x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 4 && y <= r.bottom + 4) return e; }
    return null;
  }

  /* ---- Auto-Hide: nothing is left at the edge; the pointer there brings it back ---- */
  var floorEdge = null, floorPeek = false, peekT = 0;
  function floorPeekEnd(ms) { if (orgUi && !liveMove && !orgUi.querySelector(".vos-org-win[style*='opacity: 0']")) orgDragOff(); if (!floorPeek) return; clearTimeout(peekT); peekT = setTimeout(() => { if (orgUi?.matches(":hover")) return; floorPeek = false; orgFit(); floorHide(); }, ms); }
  function floorHideLive() { const t = performance.now(); if (t - (floorHideLive.at || 0) < 70) return; floorHideLive.at = t; floorHide(); }   // (a window moving: the bar comes back as it uncovers it)
  const orgBusy = () => orgUi.hasAttribute("data-moving") || orgUi.hasAttribute("data-sizing") || orgUi.hasAttribute("data-wgdrag") || orgUi.contains(document.activeElement) && document.activeElement.tagName === "TEXTAREA" || !!wsMenuEl?.__org || !!document.querySelector("#browser > .vos-chatwin[data-from]:not([data-min])");   // (a chat out of its widget: the bar stays with it)
  function floorHide() {
    const b = browserEl(), u = orgUi;
    if (!u || !b) { floorEdge?.remove(); floorEdge = null; return; }
    // a full-screen app (or a window in full view): the bar is away, and comes over it from its edge. (Sticky has its own strip: only a window in full view covers it)
    const go = !!fullGo?.st;                           // 1.0.565: one on its way in: the bar is a Bar already (not only once it has landed)
    const home = !go && (b.hasAttribute("data-ft-home") || (b.hasAttribute("data-ft-desktop") && !b.hasAttribute("data-ft-wins") && !liveMove)), cov = !home && !!cover && !coverBeside() && !offFloor(cover), bare = go || !home && !b.hasAttribute("data-ft-desktop"), low = !home && !bare && !!underId && !awayWs(underId) && !!pageOf(underId)?.hasAttribute("data-ft-under"), full = cov || (!!org.auto && (bare || low));   // low: a full-screen app under the windows
    if (!mission && !b.hasAttribute("data-launchpad")) {             // 1.0.562: a full-screen app there (also with windows over it): Floating is a Bar
      const f = org.mode !== "sticky" && !home && !cov && (bare || low);
      if (f !== orgFull) { const was = u.getBoundingClientRect(); orgGlide(() => { orgFull = f; u.__key = ""; orgFit(); }); if (!f) orgMelt(was); if (bento.on) queueRender(); }
    }
    const st = orgSticky(), room = orgRoomy();
    const R = { l: u.offsetLeft - 6, t: u.offsetTop - 6, r: u.offsetLeft + u.offsetWidth + 6, b: u.offsetTop + u.offsetHeight + 6 };
    // 1.0.563: without Auto-Hide it STAYS, over the windows (but for one in full view). Auto-Hide: shown too, and away while an app is over its place
    let over = full;
    if (!over && org.auto && !home) for (const id of floating) {
      if (minimized.has(id) || awayWs(id) || offFloor(id) || liveMove?.id === id) continue;   // (the window in your hand never hides it: it may be on its way to a page)
      const e = targetOf(pageOf(id)); if (!e) continue;
      const r = e.__orgA ? orgRest(id) : e.getBoundingClientRect();   // (still flying: where it lands)
      if (r.width && r.left < R.r && r.right > R.l && r.top < R.b && r.bottom > R.t) { over = true; break; }
    }
    if (!over && org.auto && home && !b.hasAttribute("data-launchpad")) over = orgOnIcons(R);   // 1.0.571: on the Launchpad desktop: away while it would touch an icon or widget
    if (full !== u.hasAttribute("data-full")) u.toggleAttribute("data-full", full);
    // 1.0.552: STICKY is glass over the windows too: one that reaches under it shows through, blurred, and the glass is darker (light letters)
    let under = false;
    if (!home) for (const id of floating) {                           // (1.0.563: Floating the same)
      if (minimized.has(id) || awayWs(id) || offFloor(id)) continue;
      const e = targetOf(pageOf(id)); if (e && orgUnder(e.__orgA ? orgRest(id) : e.getBoundingClientRect(), R)) { under = true; break; }
    }
    if (!under) { const e = document.querySelector("#browser .vos-setwin"); under = !!e && orgUnder(e.getBoundingClientRect(), R); }
    if (under !== u.hasAttribute("data-under")) u.toggleAttribute("data-under", under);
    const away = over, hide = away && !floorPeek && !orgBusy();   // (1.0.571: on the Launchpad desktop too it stays: the icons make room for it - css data-vos-fullbar)
    if (hide !== u.hasAttribute("data-hide")) u.toggleAttribute("data-hide", hide);
    if ((over && !st) !== u.hasAttribute("data-over")) u.toggleAttribute("data-over", over && !st);   // (over a window: the glass is darker, its letters stay readable)
    if (away && !floorEdge) {
      floorEdge = document.createElement("div"); floorEdge.className = "vos-org-edge"; floorEdge.dataset.pos = org.pos; floorEdge.style.setProperty("--at", (orgGeo?.a.t || 0) + "px");
      /* 1.0.562: a page under it tells us nothing of the pointer, so while the bar is out the edge reaches over the whole desktop, under the
         bar (data-wide): the first move beside the bar is seen, and from then on it lets everything through (data-pass).
         At the top a full-screen app's title bar comes under the pointer there: still the edge */
      const e = floorEdge, atEdge = ev => { const A = orgGeo?.a, p = org.pos; if (!A) return false; return p === "c-t" ? ev.clientY <= A.t + 8 && ev.clientY >= A.t : p === "c-b" ? ev.clientY >= A.b - 8 : p[0] === "r" ? ev.clientX >= A.r - 8 : ev.clientX <= A.l + 8; };
      const hold = () => { clearTimeout(peekT); if (!floorPeek) peekT = setTimeout(() => { floorPeek = true; floorHide(); }, 180); };   // held there a moment
      e.addEventListener("pointerenter", ev => { if (!floorPeek || atEdge(ev)) hold(); });   // (it grew under a pointer that was elsewhere: not a hold)
      e.addEventListener("pointermove", ev => { if (!floorPeek) return; if (atEdge(ev)) return clearTimeout(peekT); e.setAttribute("data-pass", ""); floorPeekEnd(500); });
      e.addEventListener("pointerleave", ev => {
        if (!floorPeek && atEdge(ev) && ev.relatedTarget?.closest?.(".vos-fsctl, .vos-fsbar-hot")) {
          const on = m => { if (floorPeek || !atEdge(m)) { removeEventListener("pointermove", on, true); if (!floorPeek) clearTimeout(peekT); } }; addEventListener("pointermove", on, true); return;
        }
        clearTimeout(peekT); floorPeekEnd(900);
      });
      b.appendChild(floorEdge);
    } else if (!away && floorEdge) { floorEdge.remove(); floorEdge = null; floorPeek = false; }
    if (floorEdge) { floorEdge.toggleAttribute("data-full", full); floorEdge.toggleAttribute("data-wide", floorPeek); if (!floorPeek) floorEdge.removeAttribute("data-pass"); }
    orgTick();
  }
  /* 1.0.571: does it touch an icon or a widget of the desktop? Their places at rest (not mid-animation), as far as they are scrolled.
     Asked again when they change, or scroll */
  const deskEye = { g: null, go() { floorHideLive(); clearTimeout(deskEye.t); deskEye.t = setTimeout(floorHide, 110); } };
  deskEye.mo = new MutationObserver(deskEye.go); deskEye.ro = new ResizeObserver(deskEye.go);
  document.addEventListener("scroll", e => { if (org.auto && e.target === deskEye.g?.parentElement) deskEye.go(); }, { capture: true, passive: true });
  function orgOnIcons(R) {
    const L = [...document.querySelectorAll("#webpage-stack > .lp-layer.lp-desktop:not(.vos-lp-ghost)")].find(x => !x.hasAttribute("data-lp-park")), g = L?.querySelector(":scope > .lp-grid"); if (!g) return false;
    if (deskEye.g !== g) { deskEye.mo.disconnect(); deskEye.ro.disconnect(); deskEye.g = g; deskEye.mo.observe(g, { childList: true }); deskEye.ro.observe(g); }
    const s = stackRect(), x0 = s.left + L.offsetLeft + L.clientLeft - L.scrollLeft, y0 = s.top + L.offsetTop + L.clientTop - L.scrollTop;
    for (const e of g.children) { const w = e.offsetWidth, h = e.offsetHeight; if (!w || e.offsetParent !== L) continue; const x = x0 + e.offsetLeft, y = y0 + e.offsetTop; if (x < R.r && x + w > R.l && y < R.b && y + h > R.t) return true; }
    return false;
  }
  const orgUnder = (r, R) => r.width > 0 && r.left < R.r - 14 && r.right > R.l + 14 && r.top < R.b - 14 && r.bottom > R.t + 14;   // (R is 6px bigger: 8px under it, not a touch)
  function orgRest(id) { const s = stackRect(), r = pxRect(id, s); return new DOMRect(s.left + r.x, s.top + r.y, r.w, r.h); }
  /* A WINDOW DRAGGED ONTO A PAGE: let go, it shrinks into it - you stay here. Held there, nothing happens (1.0.559).
     While you drag, there is room for a new page (up to 3) */
  var floorDrag = null, floorDropAt = 0;
  function floorOverUi(x, y) { if (!orgUi || mission || floorsOn === false || orgUi.hasAttribute("data-hide")) return false; const r = orgUi.getBoundingClientRect(); return x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8; }
  function floorDragOver(id, x, y) {
    floorDragOver.x = x; floorDragOver.y = y;
    if (!orgUi || mission || floorsOn === false || pip.includes(id)) { if (mission && floorDrag) { floorDrag.bt?.removeAttribute("data-drop"); floorDrag = null; } return; }
    clearTimeout(peekT); if (!orgUi.hasAttribute("data-hide")) floorPeek = true;   // (shown while you drag: it does not leave under your hand)
    if (!orgUi.hasAttribute("data-drag")) { orgDragOn(); }
    const q = orgArea(), near = orgRow() ? (orgTop() ? y < q.t + 70 : y > q.b - 70) && x > q.l + q.w * .2 && x < q.r - q.w * .2 : org.pos[0] === "r" ? x > q.r - 70 : x < q.l + 70;
    if (near && orgUi.hasAttribute("data-hide") && !floorPeek) { floorPeek = true; floorHide(); setTimeout(() => { if (liveMove?.id === id) floorDragOver(id, floorDragOver.x, floorDragOver.y); }, 300); }   // (near its edge while dragging: it shows)
    const hit = orgHit(x, y); if ((floorDrag?.bt || null) === hit) return;
    floorDrag?.bt?.removeAttribute("data-drop");
    floorDrag = hit ? { bt: hit } : null; hit?.setAttribute("data-drop", "");
  }
  var pageSent = null;                                // 1.0.574: a window sent to a page while Vivaldi had yet to say that it is the active one
  function pageSend(id, i) {                          // a window of the desktop to page i (or, 0, one in a page to the desktop)
    const k = deskKey(), from = slotOf(floorOf.get(id) || 0); if (i > pageCount(k)) i = pageAdd(k); if (from === i) return;
    if (from && i) return toFloor(id, slotsFor(k)[i]);
    orgPeek(1300); render();
    if (i) { pageSent = pendingActive && winOf(pendingActive) === id ? { w: id, at: Date.now() } : null; const was = orgLeave([id]); stillFor(FLOOR_MS + 40); toFloor(id, slotsFor(k)[i]); render(); orgFlyOut([id], was, i); const top = topWindow(id); if (top) activate(groupFloat.has(top) ? (splitFocus.get(top) || top) : top, { late: FLOOR_MS + 40 }); else unfocusPage(); }
    else { const f = orgFrom([id], from); stillFor(FLOOR_MS + 40); toFloor(id, slotsFor(k)[0]); raise(id); render(); orgFlyIn([id], f); activate(groupFloat.has(id) ? (splitFocus.get(id) || id) : id, { late: FLOOR_MS + 40 }); }
  }
  /* 1.0.559: AN APP IN A PAGE CHOSEN (its icon in the tab bar, a keyboard switch): it alone comes to the desktop, its page keeps
     the rest. (Only a click on the page itself swaps it whole: orgSwap) */
  function fullTo(id, n) {                            // 1.0.563: a full-screen app (or split) to set n; the page it leaves forgets it
    const p = pageOf(id), set = fullFloorOf(id), mem = p && isTiled(p) ? membersOf(p) : [String(id)], at = f => deskKey() + (f ? "|f" + f : ""), st = floorLast.get(at(set)), out = x => mem.includes(String(x)) ? null : x;
    if (st) floorLast.set(at(set), { ...st, full: out(st.full), under: out(st.under) });
    for (const m of new Set([...mem, String(id)])) if (m === String(id) || floorFull.has(m)) { floorFull.set(m, n); persist(m); }
    if (n !== curFloor()) floorLast.set(at(n), orgWins(n).length ? { ...floorLast.get(at(n)), under: String(id) } : { ...floorLast.get(at(n)), full: String(id) });   // (with windows there: under them)
  }
  function pageOut(id, held) {                        // held: from your hand - its picture is on its way already
    const w = winOf(id);
    if (w && floating.has(w)) { if (!awayWs(w) && offFloor(w)) pageSend(w, 0); return; }
    if (awayWs(id) || !offFloorFull(id)) return;      // a full-screen app (a full-screen split: whole)
    const i = slotOf(fullFloorOf(id)), was = underId; fullTo(id, curFloor());
    if (held) { fullGoEnd(); activate(id); render(); setTimeout(markPills, 80); return; }
    orgPeek(1300); stillFor(FLOOR_MS + 40); fullGoEnd();
    fullMove(null, { full: String(id), under: was, cover: null }, i, () => activate(id)); if (fullGo?.st) floorHide(); render(); setTimeout(markPills, 80);
  }
  /* 1.0.563: A MINIMIZED APP CLICKED IN THE TAB BAR: it trades places with the desktop's apps (they go where it was: its page, or
     their tabs). Clicked again while it is in front: it goes back there and they come back. (A keyboard switch brings it alone) */
  const traded = new Map();                           // app -> { ids: who made room for it, back to front, from: its page (0: its tab) }
  const tradeOk = () => !mission && !cover && !browserEl()?.hasAttribute("data-ft-maxpage") && !browserEl()?.hasAttribute("data-vos-fullsplit");
  const shownHere = w => floating.has(w) && !awayWs(w) && !minimized.has(w) && !offFloor(w) && !pip.includes(w) && !!targetOf(pageOf(w));
  const faceOf = w => groupFloat.has(w) ? (splitFocus.get(w) || w) : w;
  async function tabsAway(L) {                         // windows into their tabs, together (as Minimize)
    L = L.filter(w => !busy.has(w)); for (const w of L) busy.add(w);
    try { const fades = await Promise.all(L.map(w => animateOut(targetOf(pageOf(w)), "minimize", w)));
      for (const w of L) if (floating.has(w)) { tabImpact(w); minimized.add(w); minKind.set(w, "float"); persist(w); }
      render(); setTimeout(() => fades.forEach(f => f?.cancel()), 450); } finally { for (const w of L) busy.delete(w); }
  }
  function trade(come, go, i, face) {                  // come: to the desktop, from wherever each is. go: into page i (0: their tabs)
    const k = deskKey(), from = new Map(), tb = come.filter(w => minimized.has(w));
    for (const w of come) if (!minimized.has(w)) { const p = slotOf(floorOf.get(w) || 0); from.set(p, [...(from.get(p) || []), w]); }
    if (i || from.size) { orgPeek(1300); render(); stillFor(FLOOR_MS + 40); }
    const was = i && go.length ? orgLeave(go) : null, fly = [...from].map(([p, ids]) => [ids, orgFrom(ids, p)]);
    if (i) for (const w of go) toFloor(w, slotsFor(k)[i]);
    for (const w of tb) { minimized.delete(w); minKind.delete(w); }
    for (const w of come) { if ((floorOf.get(w) || 0) !== slotsFor(k)[0]) toFloor(w, slotsFor(k)[0]); else persist(w); raise(w); }   // (after a swap the desktop's own set is not 0)
    render();
    if (was) orgFlyOut(go, was, i);
    for (const [ids, f] of fly) orgFlyIn(ids, f);
    for (const w of tb) animateIn(targetOf(pageOf(w)), w);
    if (!i && go.length) tabsAway(go);
    const top = face || (come.length ? faceOf(come[come.length - 1]) : null) || (topWindow(go[0]) && faceOf(topWindow(go[0])));
    if (top) activate(top, from.size || i ? { late: FLOOR_MS + 40 } : undefined); else unfocusPage();
  }
  function tabTrade(id) {                              // true: done here
    const w = winOf(id); if (!w || !floating.has(w) || awayWs(w) || pip.includes(w) || !tradeOk()) return false;
    const inTab = minimized.has(w), i = inTab ? 0 : slotOf(floorOf.get(w) || 0); if (!inTab && !offFloor(w)) return false;
    const go = zOrder.filter(o => o !== w && shownHere(o)); traded.set(w, { ids: go, from: i }); trade([w], go, i, id); return true;
  }
  const tradeFront = id => { const w = winOf(id); return !!w && traded.has(w) && tradeOk() && shownHere(w) && topWindow(null) === w && activePage()?.dataset.id === String(id); };
  function tradeBack(id) {
    const w = winOf(id), r = traded.get(w); traded.delete(w); if (!r || !shownHere(w)) return;
    const n = pageCount(), i = r.from && floorsOn !== false ? (r.from <= n ? r.from : pageAdd() || n) : 0;
    trade(r.ids.filter(o => floating.has(o) && !awayWs(o) && !pip.includes(o) && pageOf(o) && (minimized.has(o) || offFloor(o))), [w], i);
  }
  function floorDropOn(id, el, home, slot) {   // (slot: its place in Bento, as its page shows it)
                   // home: where it was picked up - it goes back there, in its page
    const fd = floorDrag; floorDrag = null;
    if (!fd) return false;
    floorDropAt = Date.now(); fd.bt.removeAttribute("data-drop");
    const i = +fd.bt.dataset.p || pageAdd(); orgUi.removeAttribute("data-drag"); if (!i) return false;
    const n = slotsFor(deskKey())[i], was = orgLeave([id]); heldDrop(id, true);
    if (home && floating.has(id)) { setPx(id, home); const ss = stackRect(); pageLook.set(id, { x: home.x / ss.width, y: home.y / ss.height, w: home.w / ss.width, h: home.h / ss.height }); }
    if (slot) { const ss = stackRect(); pageLook.set(id, { x: slot.x / ss.width, y: slot.y / ss.height, w: slot.w / ss.width, h: slot.h / ss.height }); }
    stillFor(FLOOR_MS + 40); toFloor(id, n); render(); orgLand(id, was, i);
    const top = topWindow(id); if (top) activate(groupFloat.has(top) ? (splitFocus.get(top) || top) : top, { late: calm.matches ? 0 : FLOOR_MS + 40 }); else unfocusPage();
    floorDropAt = Date.now(); floorPeek = true; floorPeekEnd(900); setTimeout(floorHide, 400);
    return true;
  }

  /* ---- WIDGETS: the desktop's own (launchpad.js, vosWidgets): the same clocks, calendar, timer and notes in both places.
     The PAGES are one of them: it is always there, and moves among the others like any widget ---- */
  const orgKit = () => window.vosWidgets || null;
  const orgList = () => orgUi?.querySelector(".vos-org-list");
  function orgNorm() {                                // one Pages widget, always; what 1.0.545 saved, as it is now
    const was = (Array.isArray(org.W) ? org.W : []).filter(w => w && w.k), out = [], old = { clock: "clock-dig", analog: "clock-sq" }, pg = was.find(w => w.k === "pages") || { u: "pages", k: "pages" };
    for (const w of was) { if (w.k === "pages" && w !== pg) continue; if (old[w.k]) w.k = old[w.k]; if (!w.u) w.u = Math.random().toString(36).slice(2, 9); out.push(w); }
    if (!out.includes(pg)) { const L = orgRow() ? out.filter(w => w.L) : []; out.splice(0, out.length, ...L, pg, ...out.filter(w => !L.includes(w))); }
    for (const w of out) delete w.L;
    org.W = out;
  }
  function orgMelt(a) {                               // 1.0.562: out of full screen: the Bar's glass draws back to Floating's, what is in it stays
    const u = orgUi; if (!u || calm.matches || u.hasAttribute("data-hide") || !a.width) return;
    const b = u.getBoundingClientRect(), g = document.createElement("div"); g.className = "vos-org-glass"; g.style.cssText = `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px`; u.before(g);
    g.animate([{ clipPath: "inset(0px round 0px)" }, { clipPath: `inset(${Math.max(0, b.top - a.top)}px ${Math.max(0, a.right - b.right)}px ${Math.max(0, a.bottom - b.bottom)}px ${Math.max(0, b.left - a.left)}px round ${orgGeo?.ro || 20}px)` }], { duration: 240, easing: "cubic-bezier(.2,.9,.3,1)", fill: "forwards" });
    setTimeout(() => g.remove(), 240);
  }
  function orgGlide(fn) {                             // something in the bar changes: the widgets glide to their new places
    const u = orgUi, z = orgList(); if (!u || !z || calm.matches || u.hasAttribute("data-hide")) return fn();
    const old = new Map([...z.children].map(e => [e, e.getBoundingClientRect()])), a = u.getBoundingClientRect(); fn();
    const b = u.getBoundingClientRect(), o = { duration: 240, easing: "cubic-bezier(.2,.9,.3,1)" };
    for (const [e, p] of old) { if (!e.isConnected) continue; const q = e.getBoundingClientRect(), dx = p.left - q.left, dy = p.top - q.top; if (Math.abs(dx) + Math.abs(dy) > 1) e.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0px 0px" }], o); }
    if ((b.height > a.height + 2 || b.width > a.width + 2)) u.animate([{ clipPath: `inset(${Math.max(0, a.top - b.top)}px ${Math.max(0, b.right - a.right)}px ${Math.max(0, b.bottom - a.bottom)}px ${Math.max(0, a.left - b.left)}px round ${orgGeo?.ro || 20}px)` }, { clipPath: `inset(0px round ${orgSticky() ? 0 : orgGeo?.ro || 20}px)` }], o);   // (the glass grows; it does not jump)
  }
  const orgRefit = () => { if (orgUi) orgUi.__key = ""; orgFit(); setTimeout(floorHide, 60); };
  function orgAddWg(k, after) {                       // (after: beside that one, 1.0.548)
    if (k === "pages" || !orgKit()?.kinds[k]) return; const w = { u: Date.now().toString(36) + Math.floor(Math.random() * 1e4), k };
    if (k === "note") w.c = org.W.filter(x => x.k === "note").length % 4;
    const at = after ? org.W.findIndex(x => x.u === after) + 1 : 0;
    orgGlide(() => { if (at) org.W.splice(at, 0, w); else org.W.push(w); orgSave(); orgWidgets(); orgRefit(); }); orgPeek(1500);
    const e = orgUi?.querySelector(`.vos-org-wg[data-u="${w.u}"]`); if (!e) return; e.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (!calm.matches) e.animate([{ opacity: 0, scale: .9 }, { opacity: 1, scale: 1 }], { duration: 220, easing: "cubic-bezier(.2,.8,.2,1)" });
    if (k === "note") e.querySelector("textarea")?.focus({ preventScroll: true });
  }
  function orgRmWg(w) {                               // (a note's text stays in Vivaldi Notes)
    if (!w || w.k === "pages") return; const e = orgUi?.querySelector(`.vos-org-wg[data-u="${w.u}"]`);
    const go = () => orgGlide(() => { org.W = org.W.filter(x => x.u !== w.u); orgSave(); orgWidgets(); orgRefit(); });
    if (!e || calm.matches || orgUi.hasAttribute("data-hide")) return go();
    e.style.pointerEvents = "none"; const a = e.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: .9 }], { duration: 130, easing: "ease-in", fill: "forwards" }); let done = false; const end = () => { if (done) return; done = true; go(); }; a.onfinish = end; setTimeout(end, 260);
  }
  function orgWidgets() {
    const u = orgUi, z = orgList(); if (!z) return; orgNorm(); const kit = orgKit();
    if (!kit && org.W.length > 1) { clearTimeout(orgWidgets.t); orgWidgets.t = setTimeout(() => { orgWidgets(); orgRefit(); }, 300); }   // (the desktop's widgets are still loading)
    const show = org.W.filter(w => w.k === "pages" || kit?.kinds[w.k]), old = new Map([...z.children].map(e => [e.dataset.u, e]));
    for (const [k, e] of old) if (!show.some(w => w.u === k && w.k === e.dataset.k && (w.f || "") === (e.__f || ""))) { kit?.out(e); e.remove(); old.delete(k); }
    let at = z.firstChild;
    for (const w of show) {
      let e = old.get(w.u);
      if (!e) { e = document.createElement("div"); e.className = "vos-org-wg"; e.dataset.u = w.u; e.dataset.k = w.k; e.__w = w; e.__f = w.f || "";
        if (w.k === "pages") e.appendChild(u.__pgs); else { e.classList.add("lp-w-s"); const x = e; e.appendChild(kit.make(w, { get: () => x.__w, saved: orgSave, size: w.k === "cal" || w.k === "clockcal" ? "m" : "s" }));
          if (w.k === "note") x.firstChild.__more = () => orgAddWg("note", x.__w.u);
          x.firstChild.__retype = f => { const q = x.__w; if (q.k === "clockcal") q.f = f; else q.k = "clock-" + f; orgSave(); orgGlide(() => { orgWidgets(); orgRefit(); }); }; } }
      e.__w = w; if (e !== at) z.insertBefore(e, at); else at = at.nextSibling;
    }
    orgDraw(); orgTick(); { const b = browserEl(); if (b) orgAi(b); }
  }
  function orgDraw() { const kit = orgKit(); if (kit && orgUi) for (const c of orgUi.querySelectorAll(".vos-org-list > .vos-org-wg > .lp-wcard")) kit.draw(c); }   // (only what changed is written)
  function orgTick() {                                // clocks and a running timer: each second, while the bar is seen. Else the shared beat is enough
    const live = !!orgUi && !orgUi.hasAttribute("data-hide") && !document.hidden && !lpOn() && org.W.some(w => /^clock(cal|-num|-pill|-sq)$/.test(w.k) || (w.k === "timer" && ["run", "over"].includes(window.vosOrgTimer?.get().state)));
    if (live === !!orgTick.on) return; orgTick.on = live; const kit = orgKit(); if (live && kit) { kit.sync(orgUi); orgDraw(); } kit?.live(live);
  }
  window.vosOrgTimeUp = () => { if (floorsOn === false || !orgUi || !org.W.some(w => w.k === "timer")) return false; orgPeek(8000); return true; };   // (its timer is done: it shows itself)
  window.vosOrgBeat = () => { orgTick(); if (orgTick.on) orgDraw(); };
  (window.vosBeat || (f => setInterval(f, 2500)))(() => { if (orgUi && org.W.length > 1 && !document.hidden) { orgTick(); if (!orgUi.hasAttribute("data-hide")) orgDraw(); } });
  function orgWgGrab(ev, e) {                         // a widget dragged (the pages too): the others make room
    const u = orgUi, z = orgList(), w = e.__w, x0 = ev.clientX, y0 = ev.clientY; let g, at = null, auto = 0;
    const place = v => {
      const F = orgRow(), two = u.dataset.size === "wide", r = z.getBoundingClientRect(), edge = F ? (v.clientX < r.left + 34 ? -1 : v.clientX > r.right - 34 ? 1 : 0) : (v.clientY < r.top + 34 ? -1 : v.clientY > r.bottom - 34 ? 1 : 0);
      if (edge && u.hasAttribute("data-scroll")) z.scrollBy(F ? { left: edge * 9 } : { top: edge * 9 });
      const before = o => { const s = { l: z.offsetLeft - z.scrollLeft + o.offsetLeft - (o.offsetParent === z ? 0 : z.offsetLeft), t: z.offsetTop - z.scrollTop + o.offsetTop - (o.offsetParent === z ? 0 : z.offsetTop), w: o.offsetWidth, h: o.offsetHeight }, b = { l: u.offsetLeft, t: u.offsetTop }, X = v.clientX - b.l, Y = v.clientY - b.t;   // (its place at rest, not mid-glide)
        return F ? s.l + s.w / 2 < X : !two ? s.t + s.h / 2 < Y : s.t + s.h < Y || (s.t <= Y && (s.w > z.clientWidth * .7 ? s.t + s.h / 2 < Y : s.l + s.w / 2 < X)); };
      const rest = [...z.children].filter(o => o !== e), n = rest.findIndex(o => !before(o)), ref = n < 0 ? null : rest[n]; if ((ref || null) === e.nextElementSibling) return;
      orgGlide(() => { z.insertBefore(e, ref); orgRoomFor(orgGeo); });
    };
    orgTrack(ev, () => {
      closeWsMenu(); if (z.contains(document.activeElement)) document.activeElement.blur(); const q = e.getBoundingClientRect(), b = u.getBoundingClientRect(); u.setAttribute("data-wgdrag", "");
      g = e.cloneNode(true); g.removeAttribute("data-u"); g.classList.add("vos-org-lift"); Object.assign(g.style, { width: q.width + "px", height: q.height + "px", left: q.left - b.left + "px", top: q.top - b.top + "px" });
      u.appendChild(g); orgKit()?.freeze(e, g); e.setAttribute("data-hole", ""); if (!calm.matches) g.animate([{ scale: 1 }, { scale: 1.03 }], { duration: 140, easing: "ease-out" });
    }, v => {
      g.style.translate = `${v.clientX - x0}px ${v.clientY - y0}px`; at = v; if (!auto) auto = setInterval(() => place(at), 33);   // (30 times a second is enough; held at an end, the bar scrolls on)
    }, v => {
      clearInterval(auto); place(v); const ids = [...z.children].map(o => o.dataset.u); org.W.sort((p, q) => { const i = ids.indexOf(p.u), j = ids.indexOf(q.u); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j); }); orgSave();
      const a = g.getBoundingClientRect(); e.scrollIntoView({ block: "nearest", inline: "nearest" }); for (const x of e.getAnimations()) x.finish(); const b = e.getBoundingClientRect(), x = g, t = x.style.translate || "0px 0px", [tx, ty] = t.split(" ").map(parseFloat); u.removeAttribute("data-wgdrag");
      const end = () => { if (!x.isConnected) return; orgKit()?.out(x); x.remove(); e.removeAttribute("data-hole"); }, an = x.animate([{ translate: t, scale: 1.03 }, { translate: `${tx + (b.left + b.width / 2) - (a.left + a.width / 2)}px ${(ty || 0) + (b.top + b.height / 2) - (a.top + a.height / 2)}px`, scale: 1 }], { duration: calm.matches ? 1 : 200, easing: "cubic-bezier(.2,.9,.3,1)", fill: "forwards" }); an.onfinish = end; setTimeout(end, 420); floorPeekEnd(900);
    });
  }
  /* THE NOTES ARE VIVALDI'S: in a folder "Bento Notes" of its Notes panel - so Vivaldi Sync takes them to your other devices.
     The note widgets (launchpad.js) show them, on the desktop and in the Organizer. cols: each note's colour, kept here */
  const orgNotes = window.vosNotebook = { list: [], dir: null, trash: null, ok: false, cols: {}, aka: {}, uids: {},
    call(f, ...a) { return new Promise(r => { try { const p = vivaldi.notes[f](...a, v => { const e = chrome.runtime.lastError; r(e ? null : v ?? null); }); if (p?.then) p.then(v => r(v ?? null), () => r(null)); } catch (e) { r(null); } setTimeout(() => r(null), 4000); }); },
    async load(make) {
      if (!this.got) { this.got = true; try { Object.assign(this.cols, JSON.parse(await vstore.get("vosNoteCols") || "{}")); Object.assign(this.aka, JSON.parse(await vstore.get("vosNoteAka") || "{}")); } catch (e) {} }
      const t = await this.call("getTree"); if (!t) return; const root = t[0], main = (root?.children || []).find(n => n.type === "main") || (root?.type === "main" ? root : null); this.trash = (root?.children || []).find(n => n.type === "trash")?.id || null; this.main = main?.id;
      const dirs = []; (function walk(n) { for (const c of n?.children || []) if (c.type === "folder") { if (c.title === "Bento Notes") dirs.push(c); walk(c); } })(main || root);
      this.dir = dirs[0]?.id || null;                  // (two devices may each have made one before they synced: both are shown)
      if (!this.dir && make && main) this.dir = (await this.call("create", { type: "folder", title: "Bento Notes", parentId: main.id }))?.id || null;
      const L = dirs.flatMap(d => d.children || []).filter(n => n.type === "note"); this.list = L.map(n => ({ id: String(n.id), content: n.content || "" })); for (const n of L) this.uids[n.id] = this.uid(n.title); this.ok = true;
      /* 1.0.548: a note's colour goes with it to the other devices of the same Vivaldi account: marks nobody sees at the end of its
         title (Vivaldi Sync carries a note's title and text; the colours were only kept here, under this device's own numbers) */
      let diff = false; for (const n of L) { const id = String(n.id), c = this.tone(n.title); if (c >= 0) { if (this.cols[id] !== c) { this.cols[id] = c; diff = true; } } else if (this.cols[id] != null) this.call("update", id, { title: this.title(n.content || "", this.cols[id], this.uids[id]) }); }
      if (diff) vstore.set("vosNoteCols", JSON.stringify(this.cols)); window.vosWidgets?.notes();
    },
    color(id, c) { if (!id) return null; if (c == null) return this.cols[id] ?? null; this.cols[id] = c; vstore.set("vosNoteCols", JSON.stringify(this.cols)); const n = this.list.find(x => x.id === id); if (n) this.call("update", id, { title: this.title(n.content, c, this.uids[id]) }); window.vosWidgets?.notes(); return c; },
    /* its title: the first line; then its name for the sync (u), and its colour (c), in marks nobody sees: 2060-2064 */
    MK: [0x2060, 0x2061, 0x2062, 0x2064].map(x => String.fromCharCode(x)).join(""), CM: String.fromCharCode(0x2063),
    title(v, c, u) { return (v.trim().split("\n")[0].replace(/[\u2060-\u2064]/g, "") || "Note").slice(0, 60) + [...(u || "")].map(x => { const i = parseInt(x, 36); return this.MK[i >> 4] + this.MK[(i >> 2) & 3] + this.MK[i & 3]; }).join("") + (c == null || c < 0 ? "" : this.CM.repeat(c + 1)); },
    tone(t) { let n = 0; t ||= ""; while (t[t.length - 1 - n] === this.CM) n++; return n - 1; },
    uid(t) { t = (t || "").slice(0, (t || "").length - this.tone(t) - 1); let i = t.length; while (i > 0 && this.MK.includes(t[i - 1])) i--; const m = t.slice(i), o = []; for (let k = 0; k + 2 < m.length; k += 3) o.push(Math.min(35, this.MK.indexOf(m[k]) * 16 + this.MK.indexOf(m[k + 1]) * 4 + this.MK.indexOf(m[k + 2])).toString(36)); return o.join(""); },
    async add(v = "") { await this.load(true); if (!this.dir) return null; const n = await this.call("create", { type: "note", parentId: this.dir, title: this.title(v, null, "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)), content: v }); if (!n) return null; await this.load(); return String(n.id); },
    same(old, id) { for (const k of Object.keys(this.aka)) if (this.aka[k] === old) this.aka[k] = id; this.aka[old] = id; vstore.set("vosNoteAka", JSON.stringify(this.aka)); },   // (a note made again: the widgets that show it follow)
    async put(id, v) { if (!this.ok) await this.load(); if (id && this.aka[id] && !this.list.some(x => x.id === id)) id = this.aka[id]; if (id && !this.list.some(x => x.id === id)) await this.load(); if (id) noteSync.hand.set(id, Date.now()); const n = id && this.list.find(x => x.id === id); if (!n) return this.add(v); n.content = v; return (await this.call("update", id, { content: v, title: this.title(v, this.cols[id], this.uids[id]) })) ? id : null; },
    async bin(id) { if (!this.trash) await this.load(); if (!this.trash) return false; noteSync.byHand.add(String(id)); const ok = await this.call("move", id, { parentId: this.trash }); await this.load(); return !!ok; },
  };
  try { let t = 0; for (const e of ["onCreated", "onChanged", "onRemoved", "onMoved", "onImportEnded"]) vivaldi.notes?.[e]?.addListener(() => { if (window.vosNotebook !== orgNotes || !document.querySelector(".lp-wk-note, .lp-wk-notes")) return; clearTimeout(t); t = setTimeout(() => orgNotes.load(), 300); }); } catch (e) {}

  /* 1.0.555: THE NOTES SYNC WITH VIVALDI'S OWN SYNC, TWICE: as notes (Vivaldi's), and each one also as a bookmark in "Bento Notes"
     under Other Bookmarks. Why: Vivaldi Sync can refuse one note for ever ("conflict"); bookmarks get through. A bookmark: its
     title is the note's first line, its description the text, its address (about:blank#bento-note.<hex>) the rest. Per note the
     newest edit wins; a text it replaces without having been read there first goes to the notes' trash.
     rec: uid -> { t text, c colour, m when, d deleted, h what it was before }; map: Vivaldi's note id -> { u uid, h }. The uid is
     also in the note's title, in marks nobody sees: so a note that comes both ways, or was made again, is known as one */
  const noteHash = s => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); };
  const noteSync = window.vosNoteSync = {
    KEY: "vosNoteSync2", AT: "about:blank#bento-", NAME: "Bento Notes", WAIT: 20000, GONE: 60000, STUCK: 900000, others: [], on: false, why: "", err: "", hand: new Map(), byHand: new Set(), t: 0, due: 0,
    async state() { try { return JSON.parse(await vstore.get(this.KEY) || "null"); } catch (e) { return null; } },
    keep(s) { return new Promise(r => { try { chrome.storage.local.set({ [this.KEY]: JSON.stringify(s) }, () => { void chrome.runtime.lastError; r(); }); } catch (e) { r(); } }); },
    bm: (f, ...a) => new Promise(r => { try { chrome.bookmarks[f](...a, v => { const e = chrome.runtime.lastError; r(e ? null : v ?? null); }); } catch (e) { r(null); } setTimeout(() => r(null), 5000); }),
    ask: f => new Promise(r => { try { vivaldi.sync[f](v => { void chrome.runtime.lastError; r(v || null); }); } catch (e) { r(null); } setTimeout(() => r(null), 1500); }),
    async drop(id) { await this.bm("remove", id); await this.bm("remove", id); },          // (the first puts it in the bookmarks' trash)
    pack: o => [...new TextEncoder().encode(JSON.stringify(o))].map(b => b.toString(16).padStart(2, "0")).join(""),   // (Vivaldi makes these addresses lower case)
    open: x => { try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(x.match(/../g), b => parseInt(b, 16)))); } catch (e) { return null; } },
    async turn(on) { const s = await this.state() || {}; s.off = !on; await this.keep(s); await this.now(); },
    async info() { const s = await this.state(); return { on: this.on, why: this.why, err: this.err, at: s?.at || 0, name: s?.name, others: this.others, notes: s?.rec ? Object.values(s.rec).filter(r => !r.d && r.t.trim()).length : 0, conflict: !!s?.bad, stuck: this.stuck }; },
    /* 1.0.558: Vivaldi's own switch for notes in its Sync settings, off and on again: it then reads all notes from the server and
       sends what is missing. The notes here stay. Remembered (s.fix), so a Vivaldi closed in between turns it on at the next start */
    async fix() {
      const e = await this.ask("getEngineState"), L = e?.dataTypes, s0 = { all: false }, set = (all, n) => { vivaldi.sync.setTypes(all, L.map(t => ({ ...t, enabled: t.dataType === "notes" ? n : s0.all || t.enabled }))); vivaldi.sync.setupComplete(); }, s = await this.state() || {};
      const ready = q => !!q?.isFirstSetupComplete && !q.disableReasons?.length;   // (without sync set up, Vivaldi itself crashes on this switch)
      if (!L?.length || !ready(e) || !s.fix && !e.syncEverything && !L.some(t => t.dataType === "notes" && t.enabled)) return false;
      const all = s0.all = s.fix ? s.fix.all : !!e.syncEverything;
      if (!s.fix) { s.fix = { all }; await this.keep(s); set(false, false); await new Promise(r => setTimeout(r, 4000)); if (!ready(await this.ask("getEngineState"))) return false; }
      set(all, true); const q = await this.state() || {}; delete q.fix; delete q.bad; this.stuck = false; await this.keep(q); this.tell(); return true;
    },
    tell() { try { this.onInfo?.(); } catch (e) {} },
    soon(ms = 1500) { const at = Date.now() + ms; if (this.due > Date.now() && this.due < at && ms > 5000) return; clearTimeout(this.t); this.due = at; this.t = setTimeout(() => { this.due = 0; this.now(); }, ms); },
    now() { return navigator.locks.request("vos-note-sync", () => this.run()).catch(e => { this.err = "failed"; console.warn("Bento OS notes sync", e); this.tell(); }); },
    writing(id) { const e = document.activeElement; return Date.now() - (this.hand.get(id) || 0) < 8000 || (document.hasFocus() && !!e && (e.isContentEditable || /^(TEXTAREA|INPUT)$/.test(e.tagName))); },
    /* two reports of one note: the same answer on every computer, whichever came first */
    join(x, y) { const key = r => [r.m, r.t, r.d || 0, r.c, JSON.stringify(r.h || [])], a = key(x), b = key(y); for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i] ? x : y; return x; },
    async run() {
      const s = { ...(await this.state() || {}) }, now = Date.now(); s.map ||= {}; s.rec ||= {}; s.wait ||= {}; s.sent ||= {}; s.binned ||= {}; delete s.healed;
      const win = /Win/.test(navigator.platform), eng = this.test ? { isFirstSetupComplete: true } : await this.ask("getEngineState");
      this.why = s.off ? "off" : eng?.isFirstSetupComplete ? "" : "nosync"; this.on = !this.why; if (!this.on) return this.tell();
      s.dev ||= (win ? "windows-" : "mac-") + Math.random().toString(36).slice(2, 7); s.name = win ? "Windows" : /Mac/.test(navigator.platform) ? "Mac" : "Linux";
      const { map, rec } = s, sum = (t, c) => noteHash(t + "\n" + c), fl = v => Math.floor(+v || 0), us = v => Math.round((+v || 0) * 1000);   // (when it was made: to the microsecond)
      let next = 0; const later = ms => { next = next ? Math.min(next, ms) : ms; };
      /* what the bookmarks say */
      const top = (await this.bm("getTree"))?.[0], rest = (top?.children || []).find(n => n.folderType === "other") || (top?.children || []).find(n => String(n.id) === "2"); if (!rest) throw new Error("bookmarks");
      const dirs = rest.children.filter(n => !n.url && n.title === this.NAME).sort((a, b) => a.dateAdded - b.dateAdded), marks = new Map(), pcs = new Map(), came = new Map();
      for (const b of dirs.flatMap(d => d.children || [])) {
        const m = /^about:blank#bento-(note|computer)\.([0-9a-f]+)$/i.exec(b.url || ""), q = m && this.open(m[2]); if (!q) continue;
        if (m[1] === "computer") { if (q.dev) (pcs.get(q.dev) || pcs.set(q.dev, []).get(q.dev)).push({ b, q }); continue; }
        const t = b.description || ""; if (!q.u || !(+q.m > 0)) continue; (marks.get(q.u) || marks.set(q.u, []).get(q.u)).push(b);
        if (q.x !== noteHash(t)) continue;             // (half arrived: the rest comes)
        const r = { t, c: +q.c || 0, m: +q.m, ...(q.h ? { h: q.h } : {}), ...(q.d ? { d: 1 } : {}) }; came.set(q.u, came.has(q.u) ? this.join(came.get(q.u), r) : r);
      }
      this.others = [...pcs].filter(([d]) => d !== s.dev).map(([, L]) => ({ name: L[0].q.name, at: Math.max(...L.map(p => +p.q.at || 0)) })).filter(p => now - p.at < 40 * 864e5);
      /* this Vivaldi's notes: what was edited or deleted since the last time */
      const tree = await orgNotes.call("getTree"); if (!tree) throw new Error("notes"); const L = new Map(), bin = new Map(); let dirId = null, trash = null;
      (function walk(n, inB, inT) { for (const c of n?.children || []) { const id = String(c.id); if (c.type === "trash") { trash = c.id; walk(c, false, true); } else if (c.type === "folder") { const b = !inT && c.title === "Bento Notes"; if (b && !dirId) dirId = c.id; walk(c, b || (inB && !inT), inT); } else if (c.type === "note") { if (inT || inB) { const u = orgNotes.uid(c.title), a = us(c.dateAdded); (inT ? bin : L).set(id, { t: c.content || "", c: orgNotes.tone(c.title), u: u || "a" + a.toString(36), x: !u, a, y: c.title === "Bento copy", m: fl(c.dateModified), kids: (c.children || []).length }); } } else walk(c, inB, inT); } })(tree[0], false, false);
      const old = (r, t) => (r.h || []).includes(noteHash(t)), past = r => [...(r.h || []), noteHash(r.t)].slice(-12), gone = [], spare = [];
      for (const id of Object.keys(map)) {
        const n = L.get(id), q = map[id], r = rec[q.u]; if (!n) { gone.push(id); continue; } if (!r) { delete map[id]; continue; }
        const c = n.c < 0 ? r.c : n.c, i = came.get(q.u); if (sum(n.t, c) === q.h) continue; q.h = "";
        if (n.t === r.t && c === r.c) { q.h = sum(r.t, r.c); continue; }
        if (i && i.t === n.t && i.c === c) continue;                                        // (the same edit, also come as Vivaldi's note)
        if (n.t !== r.t && old(r, n.t) && !this.writing(id)) continue;                      // (Vivaldi's note came later than its bookmark: an older text)
        if (r.t !== n.t) r.h = past(r); r.t = n.t; r.c = c; r.m = Math.max(now, r.m + 1); delete r.d;
      }
      const living = u => Object.values(map).some(q => q.u === u), kill = r => Object.assign(r, { h: past(r), t: "", c: 0, m: Math.max(now, r.m + 1), d: 1 });
      for (const id of gone) { const u = map[id].u, r = rec[u]; delete map[id]; if (bin.has(id)) s.binned[id] = 1; if (!r || r.d || living(u)) { this.byHand.delete(id); continue; } if (this.byHand.delete(id)) kill(r); else s.wait[u] = now + this.GONE - this.WAIT; }
      /* 1.0.558: ONLY WHAT YOU DELETE IS DELETED EVERYWHERE. A note the sync took away or put in the trash was read as deleted by
         you, and went on all your computers. Now it is made again, unless one of them says you deleted it */
      /* the other computers' */
      for (const [u, i] of came) { const a = rec[u]; if (!a) { rec[u] = i; s.wait[u] = now; continue; } const w = this.join(a, i); if (w.m === i.m && w.t === i.t && !a.d && a.t.trim() && a.t !== i.t && !old(i, a.t) && !i.d) spare.push(a.t); rec[u] = w; }
      for (const id of bin.keys()) s.binned[id] ||= 1;
      /* notes not known yet */
      for (const [id, n] of L) if (!map[id]) {
        const u = n.u, r = rec[u]; map[id] = { u, h: "" };
        if (!r) { rec[u] = { t: n.t, c: Math.max(0, n.c), m: n.m || now }; continue; }
        if (r.d) { if (s.binned[id] || (n.m > r.m && !old(r, n.t))) { rec[u] = { t: n.t, c: Math.max(0, n.c), m: Math.max(s.binned[id] ? now : n.m, r.m + 1), h: r.h || [] }; delete s.binned[id]; } continue; }   // (put back from the trash, or edited after it was deleted elsewhere: it lives)
        if (n.t !== r.t && !old(r, n.t) && n.t.trim()) { if (n.m > r.m) { r.h = past(r); r.t = n.t; if (n.c >= 0) r.c = n.c; r.m = n.m; } else spare.push(n.t); }
      }
      /* 1.0.558: Vivaldi Sync refuses something: nothing is made again for it (each new one was refused too, and while something is
         refused Vivaldi syncs ALL of it only every 10 minutes). Settings offers Repair: see fix() */
      const cyc = this.test?.cycle || await this.ask("getLastCycleState"); if (cyc?.commitStatus === "success") { delete s.bad; for (const w of Object.values(s.sent)) w.n = 0; } else if (cyc?.commitStatus === "conflict") s.bad ||= now;
      this.stuck = !!s.bad && now - s.bad > this.STUCK; const busy = !!document.activeElement?.closest?.(".lp-nt") || [...this.hand.values()].some(v => now - v < 8000), made = async (u, r) => {
        if (!dirId) { await orgNotes.load(true); dirId = orgNotes.dir; if (!dirId) throw new Error("notes"); }
        const n = await orgNotes.call("create", { type: "note", parentId: dirId, title: orgNotes.title(r.t, r.c, u), content: r.t }); if (!n) return null; const id = String(n.id);
        orgNotes.cols[id] = r.c; L.set(id, { t: r.t, c: r.c, u, a: us(n.dateAdded) || now * 1000, m: now, kids: 0 }); return id; };
      /* ...and into Vivaldi */
      const by = {}; for (const [id, q] of Object.entries(map)) (by[q.u] ||= []).push(id); let did = 0;
      for (const [u, r] of Object.entries(rec)) {
        if (r.d) { if (r.j && !rec[r.j]) continue; for (const id of by[u] || []) { delete map[id]; s.binned[id] = 1; if (trash) await orgNotes.call("move", id, { parentId: trash }); did++; } continue; }
        const h = sum(r.t, r.c); let ids = by[u] || [];
        if (!ids.length) {
          if (!r.t.trim()) continue; 
          const w = (s.wait[u] || 0) + this.WAIT - now; if (w > 0) { later(w); continue; }    // (it may be on its way as Vivaldi's own note)
          const id = await made(u, r); if (id) { map[id] = { u, h }; did++; } delete s.wait[u]; continue;
        }
        delete s.wait[u];
        for (const id of ids) if (map[id].h !== h) { const n = L.get(id); if (!n || n.t !== r.t || n.c !== r.c || n.x) { if (!await orgNotes.call("update", id, { content: r.t, title: orgNotes.title(r.t, r.c, u) })) continue; orgNotes.cols[id] = r.c; did++; } map[id].h = h; }
        if (busy) { if (ids.length > 1) later(10000); continue; }
        if (ids.length > 1) { ids.sort((p, q) => L.get(q).a - L.get(p).a); for (const id of ids.slice(1)) if (!L.get(id).kids) { orgNotes.same(id, ids[0]); delete map[id]; await orgNotes.call("update", id, { title: "Bento copy" }); await orgNotes.call("remove", id); await orgNotes.call("remove", id); did++; } }   // (the same one on every computer: the last made stays)
      }
      if (trash) for (const t of new Set(spare)) { const n = await orgNotes.call("create", { type: "note", parentId: dirId || trash, title: orgNotes.title(t), content: t }); if (n) await orgNotes.call("move", n.id, { parentId: trash }); }
      /* the bookmarks: only what is different */
      let home = dirs[dirs.length - 1]?.id, fresh = false; const put = async (b, o) => { if (b) return this.bm("update", b.id, o); home ||= (await this.bm("create", { parentId: rest.id, title: this.NAME }))?.id; if (!home) throw new Error("bookmarks"); return this.bm("create", { parentId: home, ...o }); };
      let bad = 0;
      for (const [u, r] of Object.entries(rec)) {
        const M = (marks.get(u) || []).sort((p, q) => q.dateAdded - p.dateAdded); let b = M[0]; for (const x of M.slice(1)) await this.drop(x.id);
        if (r.d && now - r.m > 1.04e10) { if (b) await this.drop(b.id); delete rec[u]; continue; }
        if (!b && (r.d || !r.t.trim())) continue;
        const o = { title: r.d ? "Deleted" : orgNotes.title(r.t), url: this.AT + "note." + this.pack({ u, m: r.m, c: r.c, x: noteHash(r.t), ...(r.h?.length ? { h: r.h } : {}), ...(r.d ? { d: 1 } : {}) }), description: r.t };
        // (a bookmark can be refused too: made again, 10 times at most - the notes never)
        const again = b && this.stuck && s.sent[u] && (s.sent[u].n || 0) < 10 && now - s.sent[u].t > this.STUCK * Math.min(4, 2 ** (s.sent[u].n || 0)); if (b && !again && b.url === o.url && (b.description || "") === o.description) continue;
        if (again) { if (s.sent[u].n && !fresh) { fresh = true; home = null; } await this.drop(b.id); b = null; }   // (refused twice: perhaps it is the folder - a new one)
        if (await put(b, o)) { const w = s.sent[u], n = w?.m === r.m ? w.n || 0 : 0; s.sent[u] = { t: now, m: r.m, n: again ? n + 1 : n }; } else bad++;
      }
      { let M = pcs.get(s.dev) || []; if (home) { for (const p of M) if (p.b.parentId !== home) await this.drop(p.b.id); M = M.filter(p => p.b.parentId === home); } if (!M.length || now - Math.max(...M.map(p => +p.q.at || 0)) > 864e5) await put(M[0]?.b, { title: s.name + " (Bento OS)", url: this.AT + "computer." + this.pack({ dev: s.dev, name: s.name, at: now }), description: "Bento OS keeps your notes in this folder, so Vivaldi Sync takes them to your other computers." }); }
      for (const d of dirs.slice(0, -1)) if (d.id !== home && !(await this.bm("getChildren", d.id))?.length) await this.bm("removeTree", d.id);
      for (const k of ["wait", "sent"]) for (const u of Object.keys(s[k])) if (!rec[u]) delete s[k][u];
      for (const id of Object.keys(s.binned)) if (map[id] || (!bin.has(id) && !L.has(id))) delete s.binned[id];
      s.at = now; await this.keep(s); this.err = bad ? "failed" : ""; if (did) { vstore.set("vosNoteCols", JSON.stringify(orgNotes.cols)); await orgNotes.load(); } if (next) this.soon(Math.max(1000, next + 200)); this.tell();
    },
  };
  /* a note deleted in Vivaldi's own Notes panel or page is deleted by you: a press or a key there just before */
  { let at = 0; const touch = e => { if (e.target?.closest?.("[class*='notes' i], [id*='notes' i]") && !e.target.closest(".vos-org, .lp-wcard")) at = Date.now(); };
    for (const t of ["pointerdown", "keydown", "contextmenu"]) document.addEventListener(t, touch, { capture: true, passive: true });
    for (const e of ["onMoved", "onRemoved"]) try { vivaldi.notes[e].addListener(id => { if (Date.now() - at < 10000) noteSync.byHand.add(String(id)); }); } catch (x) {} }
  try { for (const e of ["onCreated", "onChanged", "onRemoved", "onMoved"]) vivaldi.notes?.[e]?.addListener(() => noteSync.soon(2500)); } catch (e) {}
  try { const ours = n => /^about:blank#bento-/i.test(n?.url || ""); chrome.bookmarks.onCreated.addListener((id, n) => { if (ours(n)) noteSync.soon(); }); chrome.bookmarks.onChanged.addListener((id, n) => { if (ours(n)) noteSync.soon(); }); chrome.bookmarks.onRemoved.addListener((id, i) => { if (ours(i?.node)) noteSync.soon(); }); chrome.bookmarks.onImportEnded?.addListener(() => noteSync.soon()); } catch (e) {}
  { let n = 0; (window.vosBeat || (f => setInterval(f, 2500)))(() => { if (++n % 120 === 0) noteSync.now(); }); }   // (every 5 minutes: does Vivaldi Sync still refuse something?)
  noteSync.state().then(s => s?.fix && setTimeout(() => noteSync.fix(), 6000));
  noteSync.soon(8000);

  /* 1.0.551: where it sits, as a picture: a small screen, a bar at each place it can have. The blue one is where it is now */
  function orgWhere(done) {
    const s = document.createElement("div"); s.className = "vos-org-where"; s.setAttribute("role", "group"); s.setAttribute("aria-label", "Location");
    for (const [l, p] of [["Left Top", "l-t"], ["Left Middle", "l-c"], ["Left Bottom", "l-b"], ["Top Center", "c-t"], ["Bottom Center", "c-b"], ["Right Top", "r-t"], ["Right Middle", "r-c"], ["Right Bottom", "r-b"]]) {
      const b = document.createElement("button"); b.type = "button"; b.dataset.at = p; b.title = l; b.setAttribute("aria-label", l); b.setAttribute("aria-pressed", String(org.pos === p));
      b.addEventListener("click", ev => { ev.stopPropagation(); done(); orgSet({ pos: p }); }); s.appendChild(b);
    }
    return s;
  }

  /* ---- its menu: all it can do. On a widget: that widget's first, the rest under Organizer ---- */
  function orgItems() {                               // 1.0.553: one list, in the Organizer's menu and in the desktop's
    const kit = orgKit(), n = pageCount(), add = k => () => { orgAddWg(k); orgPeek(1500); }, set = o => () => orgSet(o), size = orgGeo?.size === "row" ? null : orgGeo?.size;
    return [
      ...(n < 3 ? [["New Page", () => { pageAdd(); render(); orgPeek(1500); }]] : []),
      ["Add Widget", [["Clock", kit.clocks.map(([l, f]) => [l, add("clock-" + f)])], ["Clock & Calendar", add("clockcal")], ["Calendar", add("cal")], ["Timer", add("timer")], ["Notes", add("notes")], ["Sticky Note", add("note")],
        ["AI", [...(window.vosClaudeChat && window.vosGptChat ? [["Claude & ChatGPT", add("ai")]] : []), ...(window.vosClaudeChat ? [["Claude", add("ai-claude")]] : []), ...(window.vosGptChat ? [["ChatGPT", add("ai-gpt")]] : [])]]].filter(q => !Array.isArray(q[1]) || q[1].length)], "-",
      ["Location", [orgWhere]],
      ["Size", [["Small", 104, "thin"], ["Medium", ORG_W, "normal"], ["Large", 300, "wide"]].map(([l, v, z]) => [l, set({ w: v }), size ? size === z : Math.abs(org.w - v) < 40])], "-",
      ["Floating", set({ mode: "float" }), org.mode !== "sticky"], ["Bar", set({ mode: "sticky" }), org.mode === "sticky"], ["Auto-Hide", set({ auto: !org.auto }), !!org.auto], "-",
      ["Pages Across Desktops", [["Shared Pages", set({ share: true }), orgShared()], ["Isolated Pages", set({ share: false }), !orgShared()]]],
      ["Minimize Into", [["Tab Bar", set({ min: "tab" }), org.min === "tab"], ["Pages", set({ min: "page" }), org.min !== "tab"]]]];
  }
  function orgMenu(x, y, wg, pg) {
    closeWsMenu(); const m = document.createElement("div"), kit = orgKit(); m.className = "lp-menu vos-vars vos-ws-menu"; m.__org = true; if (!kit) return;
    const sep = () => { if (m.lastChild && !m.lastChild.classList.contains("lp-menu-sep")) { const s = document.createElement("div"); s.className = "lp-menu-sep"; m.appendChild(s); } };
    const n = pageCount(), w = wg?.__w, own = w && w.k !== "pages", i = +pg?.dataset.p;
    const all = orgItems();
    const put = L => { for (const q of L) { if (q === "-") sep(); else if (Array.isArray(q[1])) kit.nested(m, q[0], q[1], closeWsMenu); else kit.item(m, q[0], q[1], closeWsMenu, q[2] ? "lp-menu-on" : ""); } };
    if (own) { kit.items(m, wg.querySelector(".lp-wcard"), closeWsMenu); sep(); kit.item(m, "Remove Widget", () => orgRmWg(w), closeWsMenu); sep(); kit.nested(m, "Organizer", all, closeWsMenu); }
    else { if (i) { kit.item(m, "Swap with Desktop", () => orgSwap(i), closeWsMenu); if (n > 1) kit.item(m, "Remove Page", () => pageRemove(i), closeWsMenu); sep(); } put(all); }
    m.addEventListener("pointerdown", ev => ev.stopPropagation()); m.addEventListener("contextmenu", ev => { ev.preventDefault(); ev.stopPropagation(); });
    (browserEl() || document.body).appendChild(m);
    m.style.left = Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8)) + "px"; m.style.top = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8)) + "px"; wsMenuEl = m; orgUi?.setAttribute("data-menu", "");
    const out = ev => { if (ev.type === "blur" && ev.target !== window) return;   // 1.0.551: (a button elsewhere losing the keyboard, not the window: it closed the menu before a click in it arrived)
      if (m.isConnected && (ev.type === "keydown" ? ev.key !== "Escape" : ev.target instanceof Node && m.contains(ev.target))) return; for (const t of ["pointerdown", "keydown", "blur"]) removeEventListener(t, out, true); if (wsMenuEl === m) { if (ev.type === "keydown") { ev.preventDefault(); ev.stopPropagation(); } closeWsMenu(); } orgUi?.removeAttribute("data-menu"); floorPeekEnd(600); setTimeout(floorHide, 60); };
    setTimeout(() => { for (const t of ["pointerdown", "keydown", "blur"]) addEventListener(t, out, true); });
  }
  /* (beta) A SPLIT'S PANES move as one window: each scales about the split's own centre (not its own) */
  function splitEls(id, el) { const vs = vSplit(id), out = [el]; if (vs) for (const p of vs.pages) if (p !== el) out.push(p); const sh = vs && vsShells.get(id); if (sh) out.push(sh); return out.filter(Boolean); }
  function floorSplitOrigin(id, el, vs) {
    const els = splitEls(id, el); if (els.length < 2) return;
    const rs = els.map(e => e.getBoundingClientRect()), L = Math.min(...rs.map(r => r.left)), T = Math.min(...rs.map(r => r.top)), R = Math.max(...rs.map(r => r.right)), B = Math.max(...rs.map(r => r.bottom));
    const cx = (L + R) / 2, cy = (T + B) / 2;
    els.forEach((e, i) => { const r = rs[i], k = (r.width / (e.offsetWidth || r.width)) || 1, kh = (r.height / (e.offsetHeight || r.height)) || 1;
      const v = `${Math.round((cx - r.left) / k)}px ${Math.round((cy - r.top) / kh)}px`;
      if (e.style.getPropertyValue("--vos-fo") !== v) e.style.setProperty("--vos-fo", v); });
  }
  /* A DESKTOP SLIDES: what belongs to the one you leave (its focus veil, its frozen pages) goes once the slide is over */
  var look = null;                                    // { from, to }
  function lookStart() {
    if (look) lookEnd();
    look = { from: deskKey(), to: null, t: setTimeout(function tick() { if (!look) return; if (sw || swiping) { look.t = setTimeout(tick, 2000); return; } lookEnd(); }, 5000) };
  }
  function lookIn(k) { if (look) look.to = k == null ? null : String(k); return []; }
  function lookEnd() {
    const l = look; if (!l) return;
    clearTimeout(l.t); look = null;
    if (deskKey() === l.from) { queueRender(); return; }   // back where it was
    if (veil) { veil.remove(); veil = null; focusLift = new Set(); }
    if (frozen?.size) { for (const [wv, c] of frozen) { wv.removeAttribute("data-vos-frozen"); c.remove(); } frozen.clear(); freezeGen++; }
    queueRender();
  }
  function bentoSave() {
    if (!bento.on || !bento.root || bento.gesture) return;
    if (bWins(bento.root).some(l => bComing(l.win))) return;
    const j = JSON.stringify(bSerialize(bento.root));
    if (j === bSaved) return;
    bSaved = j;
    bLayoutSaved = j;
    bentoLayouts[bento.ws || floorKey()] = j;
    vstore.set(BENTO_LAYOUT, JSON.stringify(bentoLayouts));
  }
  /* FOCUS PER DESKTOP: like Bento - each desktop keeps its own focus (the windows in it), and gets it
     back when you return; a desktop without one shows no blur */
  const focusWs = new Map();                          // desktop -> the windows in its focus
  let focusDesk = null, focusQuietUntil = 0;
  function focusForDesk() {
    const k = floorKey();
    if (focusDesk === k) return;
    if (focusDesk != null) { if (focusSet.size) focusWs.set(focusDesk, new Set(focusSet)); else focusWs.delete(focusDesk); }
    focusDesk = k;
    focusSet.clear(); focusLeave.clear();
    for (const id of focusWs.get(k) || []) if (floating.has(id) && !minimized.has(id) && !awayWs(id) && !offFloor(id)) focusSet.add(id);
    focusSeenWin = winOf(activePage()?.dataset.id);
    focusQuietUntil = Date.now() + 800;                              // the arrival's own tab changes are not choices
  }
  /* A DESKTOP'S PREVIEW from another desktop shows it as you last saw it: when you leave a desktop, where its windows
     were is kept (the last redraw's boxes - nothing measured again) */
  var deskSeen = null, deskLook = null;              // (var: safe before this line has run)
  function bentoForDesk() {                            // another desktop (or floor): its own Bento comes out
    const k = floorKey();
    if (bento.ws === k) return;
    if (deskSeen && deskSeen.key === String(bento.ws).split("|f")[0]) (deskLook ||= new Map()).set(deskSeen.key, deskSeen);   // (the desktop being left)
    if (bento.ws != null) bentoWs.set(bento.ws, { on: bento.on, root: bento.root, pre: bento.pre, skip: bento.skip,
      memo: bento.memo, undo: bento.undo, redo: bento.redo });
    bento.ws = k; bento.shape = ""; bentoDrag = null; bSaved = "";
    const st = bentoWs.get(k);
    if (st) Object.assign(bento, st);
    else {
      Object.assign(bento, { on: !!bentoOn[k], root: null, pre: {}, skip: new Set(), memo: new Map(), undo: [], redo: [] });
      bLayoutSaved = bentoLayouts[k] || null;
      if (bento.on) {                                  // on for this desktop: its saved layout, else a fresh one
        for (const id of floating) if (frac[id] && !offFloor(id)) bento.pre[id] = { ...frac[id] };
        bento.restoreUntil = Date.now() + 10000;
      }
    }
    bLayoutSaved = bentoLayouts[k] || null;
    bentoButton();
  }
  function bRestore(members, area) {
    let saved = null;
    try { saved = JSON.parse(bLayoutSaved || "null"); } catch (e) {}
    if (!saved) return null;
    const free = new Set(members), leaves = [], got = new Map();
    const walk = n => { if (n.w != null) leaves.push(n); else { walk(n.a); walk(n.b); } };
    walk(saved);
    // the same page, else the same tab, else the same site (after a restart a tab has a new number, maybe another one's old one)
    const url = (l, x) => !!l.u && pageMark(x) === l.u, host = (l, x) => !!l.h && hostOf(x) === l.h;
    for (const ok of [(l, x) => x === l.w && url(l, x), url, (l, x) => x === l.w && (!l.h || host(l, x)), host, (l, x) => x === l.w])
      for (const l of leaves) if (!got.has(l)) { const id = [...free].find(x => ok(l, x)); if (id) { got.set(l, id); free.delete(id); } }
    if (!got.size) return null;
    const build = n => {
      if (n.w != null) return got.has(n) ? bLeaf(got.get(n)) : null;
      const a = build(n.a), b = build(n.b);
      return !a ? b : !b ? a : bSplit(n.s, n.r, a, b);
    };
    let root = build(saved);
    for (const id of members) if (free.has(id)) { const next = bInsert(bLeaf(id), root, area); if (next) root = next; }
    return root && bFits(root, area) ? root : null;
  }

  /* undo / redo: one step per finished drag (Cmd/Ctrl+Z, Shift for redo) */
  function bPush(prev) {
    bento.undo.push(prev);
    if (bento.undo.length > 50) bento.undo.shift();
    bento.redo = [];
  }
  function bentoHistory(redo) {
    const from = redo ? bento.redo : bento.undo, to = redo ? bento.undo : bento.redo;
    if (!bento.on || !from.length) return false;
    bTransition(() => { to.push(bento.root); bento.root = from.pop(); bento.shape = ""; render(); bento.shape = bShape(bento.root); });
    return true;
  }

  /* minimum-jerk motion (Bento's WindowMotion): no overshoot, all windows together */
  const MJ = (() => {
    const pts = [];
    for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push(+(t * t * t * (t * (6 * t - 15) + 10)).toFixed(4)); }
    return { easing: `linear(${pts.join(", ")})`, duration: 220 };
  })();
  function slideFrom(el, f, l = el?.isConnected ? el.getBoundingClientRect() : null, stopped) {   // FLIP one element from its old rect (l: its new one, if measured already)
    if (!el?.isConnected || !f || !l) return;
    if (!l.width || !l.height || !f.width || !f.height) return;
    const dx = f.left - l.left, dy = f.top - l.top, sx = f.width / l.width, sy = f.height / l.height;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return;
    if (!stopped) stopAnims(el);
    offWhenDone(el.animate([{ transformOrigin: "0 0", transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
                { transformOrigin: "0 0", transform: "none" }], SPR_MOVE));   // (1.0.321: Bento at the windows' speed)
  }
  /* 1.0.401 perf: every window (and frame) measured first, then all animated - one layout for the whole Bento move, not one per element */
  const slideAll = pairs => {
    const ls = pairs.map(([e]) => e?.isConnected ? e.getBoundingClientRect() : null);
    { const olds = pairs.map(([e]) => e?.isConnected ? e.getAnimations() : []); for (const l of olds) for (const a of l) a.cancel(); }   // 1.0.405 perf: all read, then all cancelled - one style pass, not one per window
    pairs.forEach(([e, f], i) => slideFrom(e, f, ls[i], true));
  };
  // a window and its frame (ring + shadow) move together - before, the frame jumped
  const bEls = () => [...floating].filter(id => !awayWs(id) && !minimized.has(id)).flatMap(id => [targetOf(pageOf(id)), frames.get(id)]).filter(Boolean);   // 1.0.405 perf: this desktop's shown windows only (every desktop's were measured and animated, hidden ones too)
  function bentoSettle() {                          // the gaps stay out of sight while windows move
    const b = browserEl();
    b?.setAttribute("data-bento-moving", "");
    clearTimeout(bentoSettle.t); bentoSettle.t = setTimeout(() => b?.removeAttribute("data-bento-moving"), 290);   // 1.0.401 perf: x0.75 rounded up (was 380) - SPR_MOVE is ~252ms now
  }
  function bTransition(mutate) {                    // every window slides to its new slot
    const els = bEls(), first = els.map(e => e.getBoundingClientRect());
    mutate();
    bentoSettle();
    slideAll(els.map((e, i) => [e, first[i]]).filter(([e]) => !landing?.els.includes(e)));   // (one on its way into a page goes there)
  }
  const bArea = (s = stackRect(), keep = false, on = bento.on) => {       // the corner stack's side stays free (Bento never under it)
    let l = MARGIN, r = MARGIN;
    for (const v of pipReserve.values()) { const w = MARGIN + (v.w || PIP_START_W) + BGAP; if (v.c[1] === "r") r = Math.max(r, w); else l = Math.max(l, w); }   // 1.0.513: a pinned AI chat, as a pinned app
    for (const p of pip) {
      if (!floating.has(p) || minimized.has(p) || awayWs(p)) continue;
      const w = MARGIN + pipRect(p, s).w + BGAP;
      if ((pipCorner.get(p) || "bl")[1] === "r") r = Math.max(r, w); else l = Math.max(l, w);
    }
    if (!keep && s.width - l - r < 2 * MIN_W) l = r = MARGIN;        // no room left beside it: as before
    // 1.0.563: Floating is a Bar over a full-screen app, and stays above the windows: Bento begins beside it
    // 1.0.574: and in Bento always: no window goes behind it (Auto-Hide: no place kept)
    const ob = (orgFull || on) && org.mode !== "sticky" && !org.auto ? browserEl()?.getAttribute("data-vos-fullbar") : "", ow = ob ? (orgStrip.w || 0) - (orgFull ? 0 : 10) : 0, ot = ob === "t" ? ow : 0, oh = ob === "t" || ob === "b" ? ow : 0;
    if (ob === "l") l += ow; else if (ob === "r") r += ow;
    // 1.0.350 (keep: full screen, or one app filling the room): beside the pinned apps however narrow - never under them
    return { x: l, y: MARGIN + ot, w: Math.max(Math.round(s.width - l - r), Math.min(120, Math.round(s.width - 2 * MARGIN))), h: Math.round(s.height - 2 * MARGIN - oh) };
  };
  // front first; only windows that are really there: a tab Vivaldi has not loaded yet (after a
  // restart or an update) has no page to show, and would leave an empty slot until it loads
  // 1.0.558: as Vivaldi starts its pages come one by one: a window still on its way keeps its slot (a moment only), and the
  // layout is not saved until all are there - half of it was saved over the real one
  const bComing = id => Date.now() < (bento.comingUntil || 0) && !targetOf(pageOf(id));
  const bMembers = () => [...zOrder].reverse().filter(id => floating.has(id) && !minimized.has(id) && !pip.includes(id) && !awayWs(id) && !offFloor(id) && (!!targetOf(pageOf(id)) || bComing(id)));   // (this floor's)   // the corner stack is not Bento's

  /* keep the tree in step with the windows (render calls this first) */
  function bentoSync(s) {
    bento.rects = new Map(); bento.layout = null;
    if (!bento.on) return;
    const area = bArea(s), members = bMembers(), live = new Set(members);
    for (const l of bWins(bento.root)) if (!live.has(l.win)) { bento.root = bRemove(bento.root, l.win); bento.skip.clear(); }
    for (const id of [...bento.skip]) if (!live.has(id)) bento.skip.delete(id);
    for (const id of members) if (!bento.pre[id] && frac[id]) bento.pre[id] = { ...frac[id] };   // its own place, once known
    if (Date.now() < (bento.restoreUntil || 0) && members.some(id => !bWins(bento.root).some(l => l.win === id))) {
      const r = bRestore(members, area);
      if (r) bento.root = r;
    }
    for (const [w, saved] of [...bento.memo]) {                     // back from full screen: exactly where it was
      if (!live.has(w) || bento.skip.has(w)) continue;             // still full screen, or still being dragged
      bento.memo.delete(w);
      const ids = new Set(bWins(saved).map(l => l.win)), cur = members.filter(id => !bento.skip.has(id));
      if (ids.size === cur.length && cur.every(id => ids.has(id)) && bFits(saved, area)) bento.root = saved;
    }
    for (const w of [...bento.memo.keys()]) if (!floating.has(w) && !pageOf(w)) bento.memo.delete(w);   // closed meanwhile
    const have = new Set(bWins(bento.root).map(l => l.win));
    let joined = false;
    for (const id of members) {
      if (have.has(id) || bento.skip.has(id)) continue;
      joined = true;
      if (frac[id] && !bento.pre[id]) bento.pre[id] = { ...frac[id] };
      const next = bInsert(bLeaf(id), bento.root, area);
      if (next) bento.root = next; else bento.skip.add(id);       // no room: it keeps floating
    }
    if (joined && Date.now() >= (bento.restoreUntil || 0)) {        // a new window: sizes follow recent use again
      const order = members.filter(id => bWins(bento.root).some(l => l.win === id));
      const r = bRecency(order.map(bLeaf), area);
      if (r) bento.root = r;
    }
    if (bento.root && !bFits(bento.root, area)) {                  // the screen got smaller
      try { bento.root = bArrange(bWins(bento.root), area); } catch (e) { bento.root = bActivate(bWins(bento.root), area); }
    }
    try { bento.layout = bento.root ? bCalc(bento.root, area) : null; } catch (e) { bento.layout = null; }
    for (const { leaf, r } of bento.layout?.regions || []) bento.rects.set(leaf.win, r);
    const shape = bShape(bento.root);
    if (bento.shape && shape !== bento.shape && !bento.pendingFlip) {   // windows came or went: the rest slide
      bento.pendingFlip = new Map(members.flatMap(id => [[targetOf(pageOf(id)), targetOf(pageOf(id))?.getBoundingClientRect()],
                                                         [frames.get(id), frames.get(id)?.getBoundingClientRect()]]).filter(([e]) => e));
    }
    bento.shape = shape;
  }
  const bDivEls = new Map(), bGripEls = new Map();   // (performance) Bento's dividers and grabbers, by id - never searched for
  let bBtnOn = null, bBtnAt = 0;
  function bentoAfterPlace(s) {
    if (bento.pendingFlip) {
      bentoSettle();
      slideAll([...bento.pendingFlip]);                              // 1.0.401 perf: (all measured, then all moved)
      bento.pendingFlip = null;
    }
    // the gaps between windows: grab one to resize that split
    const host = stack();
    const want = new Set();
    if (host && bento.layout) {
      const o = fixedOrigin(host);
      for (const d of bento.layout.dividers) {
        want.add(d.id);
        let el = bDivEls.get(d.id);
        if (!el || el.parentElement !== host) { el?.remove(); el = document.createElement("div"); el.className = "bento-divider"; el.dataset.id = d.id; host.appendChild(el); bDivEls.set(d.id, el); }
        if (el.dataset.axis !== d.axis) el.dataset.axis = d.axis;   // (1.0.403 perf: written only when it changes - this runs every frame of a gap drag)
        place(el, d.r, s, o);
        setStyle(el, "z-index", "950");
      }
    }
    if (host && ((bento.on && bento.layout) || roomActive())) {     // the edge to the corner stack: it resizes both (1.0.259: a room window too)
      const o = fixedOrigin(host), area = bArea(s);
      for (const side of ["l", "r"]) {
        const ids = [...pipSide(side, s).keys()];
        if (!ids.length || (side === "l" ? area.x <= MARGIN : s.width - area.x - area.w <= MARGIN)) continue;
        const id = "pip-" + side; want.add(id);
        let el = bDivEls.get(id);
        if (!el || el.parentElement !== host) { el?.remove(); el = document.createElement("div"); el.className = "bento-divider vos-pip-divider"; el.dataset.id = id; host.appendChild(el); bDivEls.set(id, el); }
        if (el.dataset.axis !== "h") el.dataset.axis = "h"; if (el.dataset.side !== side) el.dataset.side = side;   // (1.0.403 perf: only when changed)
        const x = side === "l" ? area.x - BGAP : area.x + area.w;
        place(el, { x, y: MARGIN, w: BGAP, h: s.height - 2 * MARGIN }, s, o);
        setStyle(el, "z-index", "950");
      }
    }
    for (const [k, el] of bDivEls) if (!want.has(k)) { el.remove(); bDivEls.delete(k); }
    bentoGrips(s);
    bentoDim(s);
    bentoSave();
    // the toolbar's Bento button: at once when Bento changes, else at most once a second (the heartbeat catches a rebuilt toolbar)
    if (bento.on !== bBtnOn || performance.now() - bBtnAt > 1000) { bBtnOn = bento.on; bBtnAt = performance.now(); bentoButton(); }
  }
  (window.vosBeat || (f => setInterval(f, 2500)))(() => { try { bentoButton(); } catch (e) {} });

  function bentoGrips(s) {
    const host = stack();
    if (!host || !bento.layout || !bento.root) {
      bento.handles = []; bento.handlesKey = "";
      for (const g of bGripEls.values()) g.remove(); bGripEls.clear();
      return;
    }
    const area = bArea(s);
    const key = JSON.stringify(bento.layout.regions.map(r => [r.leaf.win, r.r]));
    if (key !== bento.handlesKey) {
      try { bento.handles = bHandles(bento.root, area); } catch (e) { bento.handles = []; }
      bento.handlesKey = key;
    }
    const o = fixedOrigin(host), want = new Set();
    for (const x of bento.handles) {
      const long = x.universal && x.shared, h = x.d.axis === "h", r = x.d.r;
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      const g = long ? (h ? { x: cx - 2, y: r.y + 14, w: 4, h: r.h - 28 } : { x: r.x + 14, y: cy - 2, w: r.w - 28, h: 4 })
                     : (h ? { x: cx - 2, y: cy - 60, w: 4, h: 120 } : { x: cx - 60, y: cy - 2, w: 120, h: 4 });
      want.add(x.key);
      let el = bGripEls.get(x.key);
      if (!el || el.parentElement !== host) { el?.remove(); el = document.createElement("div"); el.className = "bento-grip"; el.dataset.key = x.key; host.appendChild(el); bGripEls.set(x.key, el); }
      el.toggleAttribute("data-long", long);
      place(el, g, s, o);
      setStyle(el, "z-index", long ? "951" : "952");            // the singles sit on the joined line
    }
    for (const [k, el] of bGripEls) if (!want.has(k)) { el.remove(); bGripEls.delete(k); }
    bentoHot();
  }
  /* while Bento is on, the desktop behind the windows dims (fades in and out) */
  let bDim = null;
  function bentoDim(s) {
    const host = stack();
    if (!bento.on || !host) {
      if (bDim && !bDim.__leaving) {
        const d = bDim; bDim = null; d.__leaving = true;
        d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 225, easing: "ease-out", fill: "forwards" })   /* 1.0.401 perf: x0.75 (was 300) */
          .finished.catch(() => {}).then(() => d.remove()) && setTimeout(() => d.remove(), 2500);
      }
      return;
    }
    const fresh = !bDim;
    if (fresh) { bDim = document.createElement("div"); bDim.className = "bento-dim"; }
    if (bDim.parentElement !== host) host.appendChild(bDim);
    place(bDim, { x: 0, y: 0, w: s.width, h: s.height }, s, fixedOrigin(host));
    setStyle(bDim, "z-index", "99");                          // above the wallpaper, under every window
    if (fresh) bDim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 225, easing: "ease-out" });   // 1.0.401 perf: x0.75 (was 300)
  }
  function bentoHot() {                             // the grabber in use, and the singles on a joined seam
    const hot = new Set();
    const add = x => { hot.add(x.key); if (x.universal && x.shared) x.parts.forEach(k => hot.add(k)); };
    for (const x of bento.handles)
      if (bento.gesture ? bento.gesture.ids.has(x.d.id) : x.key === bento.hoverKey) add(x);
    for (const [k, g] of bGripEls)
      if (g.hasAttribute("data-hot") !== hot.has(k)) g.toggleAttribute("data-hot", hot.has(k));
  }
  function bentoHover(e) {                          // light the grabber the pointer would take
    if (lpOn()) return;
    if (!bento.on || bento.gesture) return;
    const bd = e.target?.closest?.(".bento-divider"), ss = stackRect();
    const hit = bd ? bHit(bento.handles, { x: e.clientX - ss.left, y: e.clientY - ss.top }) : null;
    if ((hit?.key ?? null) === (bento.hoverKey ?? null)) return;
    bento.hoverKey = hit?.key ?? null;
    bentoHot();
  }

  function bentoToggle(force, keep) {
    const on = force ?? !bento.on;
    if (on === bento.on) return;
    const kept = !on && keep ? new Map([...bento.rects].filter(([id]) => floating.has(id) && !awayWs(id)).map(([id, r]) => [id, { ...r }])) : null;   // (as Bento has them now)
    bTransition(() => {
      if (on) {
        bento.on = true; bento.pre = {}; bento.skip = new Set(); bento.shape = ""; bento.undo = []; bento.redo = [];
        for (const id of floating) if (frac[id] && !offFloor(id)) bento.pre[id] = { ...frac[id] };
        const members = bMembers();
        bento.root = members.length ? (bRestore(members, bArea()) || bActivate(members.map(bLeaf), bArea())) : null;
      } else {
        bento.on = false; bento.root = null; bento.shape = ""; bento.undo = []; bento.redo = []; bentoDrag = null; bento.memo.clear();
        const ss = stackRect();
        for (const id of floating) {                // every window back to where it was before Bento (held: where Bento put it)
          if (offFloor(id)) continue;                 // (another floor's windows: not this Bento's)
          if (kept?.has(id)) setPx(id, kept.get(id), ss);
          else if (bento.pre[id]) frac[id] = bento.pre[id];
          persist(id);
        }
        bento.pre = {};
      }
      render();
    });
    const dk = bento.ws || floorKey();
    if (on) bentoOn[dk] = true; else delete bentoOn[dk];
    vstore.set(BENTO_KEY, JSON.stringify(bentoOn));
    bentoButton();
  }

  /* drag a tiled window: quick drop = swap, hold over an edge = split there */
  function bentoMove(e, el, id) {
    const ss = stackRect(), area = bArea(ss), host = stack(), r0 = { ...bento.rects.get(id) };
    const sx = e.clientX, sy = e.clientY, pid = e.pointerId;
    const shield = document.createElement("div");
    shield.className = "ft-shield"; shield.style.cursor = "grabbing";
    document.body.appendChild(shield);
    shield.__end = () => { try { onUp({ pointerId: pid, type: "pointercancel", clientX: 0, clientY: 0, screenX: 0, screenY: 0 }); } catch (e) {} };   // a stale drag can always be ended
    const preview = document.createElement("div");
    preview.className = "bento-preview";
    host?.appendChild(preview);
    let key = "", split = false, holdTimer = 0, proposal = null, frame = 0, last = null;
    let top = false, topTimer = 0, topShown = false;                 // held at the top edge: full screen
    let deskT = 0, desk = false, deskOn = null, bEnded = false;      // held longer: the desktops come down - drop it on one
    let heldB = 0;                                                   // 1.0.562: small over the Organizer or the desktops
    const heldCheck = () => {
      const k = bPin || leavingB || bEnded ? 0 : heldScale(last.cx, last.cy);
      if (!bEnded) liftFor(id, k, leavingB ? new DOMRect() : el.getBoundingClientRect());
      if (Math.abs(k - heldB) < .002) return; heldB = k;
      if (k) pinLook(el, id, k, sx - ss.left - r0.x, sy - ss.top - r0.y); else pinLook(el, id, null, null, null, true);
    };
    let leavingB = false;                                            // past the edge of this Vivaldi window
    let bPin = null, bSlot = null, bColSide = null, bColAt = 0, bColT = 0;   // over a corner or the pinned windows: let go - pinned (out of Bento)
    const bFling = [];                                               // (its last moments: flicked toward a corner - pinned there)
    const shake = shaker();
    const show = (r, conflict) => {
      if (!r) { preview.removeAttribute("data-show"); return; }
      place(preview, r, ss, fixedOrigin(host));
      preview.setAttribute("data-show", "");
      preview.toggleAttribute("data-conflict", !!conflict);
      preview.toggleAttribute("data-split", split);
    };
    const propose = target => {
      proposal = null;
      if (!target) return show(null);
      const placement = split ? bPlacement(target.r, last) : "center";
      const next = bPlacing(bento.root, id, target.leaf.id, placement);
      if (next && bFits(next, area)) {
        proposal = next;
        show(bCalc(next, area).regions.find(r => r.leaf.win === id)?.r);
      } else show(target.r, true);
    };
    const update = () => {
      frame = 0;
      const dx = last.cx - sx, dy = last.cy - sy;
      bentoDrag = { id, rect: { x: r0.x + dx, y: r0.y + dy, w: r0.w, h: r0.h } };
      setStyle(el, "z-index", lift === id ? LIFT_Z : "2000");
      // 1.0.404 perf: one GPU translate from its slot, as a window moved without Bento (no left/top layout each frame); render() keeps it at liveMove.base
      if (liveMove?.id !== id) { const o = fixedOrigin(el.parentElement); liveMove = { id, base: { ...r0 }, el, o }; place(el, r0, ss, o); placeFrame(id, el, r0, ss, o); el.style.setProperty("will-change", "translate"); }
      { const o = liveMove.o, px = v => Math.round(v);                // (the very pixels left/top gave: rounded as place() rounds)
        const t = `${px(ss.left + bentoDrag.rect.x - o.x) - px(ss.left + r0.x - o.x)}px ${px(ss.top + bentoDrag.rect.y - o.y) - px(ss.top + r0.y - o.y)}px`;
        el.style.setProperty("translate", t, "important"); frames.get(id)?.style.setProperty("translate", t, "important");
        if (wctlWin && el === wctlWin) wctlSyncFn?.(); }
      if (bPin && heldScale(last.cx, last.cy)) { bPin = null; pinLook(el, id, null, null, null, true); }
      heldCheck();
      if (!desk) { floorDragOver(id, last.cx, last.cy);               // over the Organizer: its page, no pin, no new place in Bento
        if (floorOverUi(last.cx, last.cy)) { if (bPin) { bPin = null; pinLook(el, id, null); } bSlot = null; slotShow(null); bColSide = null; clearTimeout(bColT); clearTimeout(topTimer); clearTimeout(deskT); clearTimeout(holdTimer);
          if (topShown) { snapPreview(null); topShown = false; } top = false; show(null); proposal = null; key = ""; return; } }
      { let pz = desk ? null : pinZoneAt(last.cx, last.cy, id);
        if (pz && !pz.endsWith("!")) {                               // over the pinned column: after a pause only
          if (bColSide !== pz[1]) { bColSide = pz[1]; bColAt = performance.now(); clearTimeout(bColT); bColT = setTimeout(() => { if (!bEnded && !frame) frame = requestAnimationFrame(update); }, 380); }
          if (performance.now() - bColAt < 350) pz = null;
        } else bColSide = null;
        const pz2 = pz && pz.endsWith("!") ? pz.slice(0, 2) : pz;
        const bw = pz2 ? (cornerW(pz2, id) ?? Math.min(PIP_START_W, el.offsetWidth)) : 0;
        bSlot = pz2 ? (pinSlot(pz2[1], last.cy, id) || emptySlot(pz2, bw)) : null; slotShow(bSlot, id, bw, bSlot ? bw * el.offsetHeight / Math.max(1, el.offsetWidth) : 0);   // (1.0.403 perf: no slot - no size read, so no forced layout each frame after the move's writes)
        const pc = bSlot ? bSlot.corner : pz2;
        if (pc !== bPin) { bPin = pc; pinLook(el, id, pc, sx - ss.left - r0.x, sy - ss.top - r0.y, true); }
        if (pc) { show(null); proposal = null; key = ""; clearTimeout(holdTimer); return; } }
      if (desk) {                                                    // the desktops are down: which one is under the pointer
        const card = document.elementsFromPoint(last.cx, last.cy).find(n => n.classList?.contains("vos-ws-card") && !n.classList.contains("vos-ws-more") && !n.hasAttribute("data-current")) || null;
        if (card !== deskOn) { deskOn?.removeAttribute("data-drop"); deskOn = card; deskOn?.setAttribute("data-drop", ""); }
        return;
      }
      const atTop = snapZone(last.cx, last.cy) === "full";           // the pointer near the top: full screen
      if (atTop !== top) {
        top = atTop; clearTimeout(topTimer); clearTimeout(deskT);
        if (topShown) { snapPreview(null); topShown = false; }
        if (atTop) {
          topTimer = setTimeout(() => { topShown = true; show(null); snapPreview("full", el); }, SNAP_HOLD);
          deskT = setTimeout(() => {                                 // still holding: the desktops (like without Bento)
            desk = true; show(null); missionSkip = id;                 // (1.0.262: held: out of Mission Control's layout - under the pointer, no icon)
            if (topShown) { snapPreview(null); topShown = false; }
            if (!wsStrip) openWsStrip().then(() => { if (bEnded && wsStrip) closeWsStrip(); });
          }, SNAP_HOLD + 700);
        }
      }
      if (top) return;
      const target = bento.layout?.regions.find(r => r.leaf.win !== id &&
        last.x >= r.r.x && last.x < r.r.x + r.r.w && last.y >= r.r.y && last.y < r.r.y + r.r.h);
      const where = target ? bPlacement(target.r, last) : "";
      const k = target ? target.leaf.id + ":" + where : "";
      if (k !== key) {                                             // a new spot: the hold starts again
        key = k; split = false; clearTimeout(holdTimer);
        if (target && where !== "center") holdTimer = setTimeout(() => { split = true; propose(target); }, BHOLD);
        propose(target);
      }
    };
    const onMove = ev => {
      if (ev.pointerId !== pid) return;
      last = { cx: ev.clientX, cy: ev.clientY, x: ev.clientX - ss.left, y: ev.clientY - ss.top };
      bFling.push([ev.timeStamp, ev.clientX, ev.clientY]); while (bFling.length > 2 && ev.timeStamp - bFling[0][0] > 110) bFling.shift();
      const out = isOutside(ev);                                     // past the edge of this Vivaldi window
      if (out !== leavingB) { leavingB = out; if (out) { show(null); heldCheck(); dragOutStart(id, el, ev); } else dragOutCancel(); }
      if (out) { dragOutMove(ev.screenX, ev.screenY); return; }
      if (pinP.shake && shake(ev.clientX, ev.timeStamp)) return shakeOff(ev);   // (1.0.562: not with Shake to Clear off)
      if (!frame) frame = requestAnimationFrame(update);
    };
    /* shaken: Bento ends, every window goes back to its own place, and this one
       keeps following the pointer as a floating window */
    const shakeOff = ev => {
      proposal = null;
      onUp({ pointerId: pid, type: "pointercancel" });
      bentoToggle(false);
      const s2 = stackRect(), r = pxRect(id, s2);
      setPx(id, clampRect({ x: ev.clientX - s2.left - r.w / 2, y: Math.max(MARGIN, ev.clientY - s2.top - 14), w: r.w, h: r.h }, s2), s2);
      render();
      const w = targetOf(pageOf(id));
      if (w?.hasAttribute("data-ft-float")) startGesture(ev, w, "move", ev.timeStamp);   // (the hold goes on; its next shake counts once the hand rests a moment)
    };
    const onUp = ev => {
      if (ev.pointerId !== pid) return;
      cancelAnimationFrame(frame);
      if (ev.type === "pointerup" && last && !leavingB && !desk) { frame = 0; update(); }   // where it was let go (even when no frame was drawn meanwhile)
      const shrunkB = heldB; heldB = 0;
      if (liveMove?.id === id) endLiveMove();                        // 1.0.404 perf: the translate becomes its real place (bentoDrag.rect) before anything measures or redraws
      clearTimeout(holdTimer); clearTimeout(topTimer); clearTimeout(deskT); bEnded = true;
      if (missionSkip === id) missionSkip = null;
      let toCard = null, deskList = [];
      if (desk) {                                                    // let go over the desktops
        toCard = ev.type === "pointerup" ? deskOn : null; deskOn?.removeAttribute("data-drop");
        deskList = wsStrip?.__list || [];
        ntrace("bento drop", { card: toCard ? (toCard.classList.contains("vos-ws-more") ? "new" : toCard.dataset.ws) : null });
        closeWsStrip(); proposal = null;
      }
      let flickC = null;                                             // flicked to a corner / to the pinned apps (worked out first: past the edge too)
      if (!bPin && ev.type === "pointerup") {
        const dx = ev.clientX - sx, dy = ev.clientY - sy, L0 = ss.left + r0.x + dx, T0 = ss.top + r0.y + dy;
        const k = flickOf(bFling, ev.timeStamp, id, { left: L0, top: T0, right: L0 + r0.w, bottom: T0 + r0.h }); if (isPinFlick(k)) flickC = k;
      }
      if (flickC && leavingB) { leavingB = false; dragOutCancel(); }   // (a flick that went past the edge: still a pin)
      const away = leavingB && ev.type === "pointerup";             // let go outside: to another Vivaldi window
      const awayTo = leavingB ? dragOutEnd(ev.screenX, ev.screenY, away) : null;
      if (away) proposal = null;
      const full = topShown && ev.type === "pointerup" && !away;
      if (topShown) snapPreview(null, null, full);
      if (full) proposal = null;
      shield.remove(); preview.remove();
      removeEventListener("pointermove", onMove, true);
      removeEventListener("pointerup", onUp, true);
      removeEventListener("pointercancel", onUp, true);
      removeEventListener("keydown", onKey, true);
      if (floorDrag) {                                               // let go on a page
        if (ev.type === "pointerup" && !away && !full && !toCard && floorDrag.bt.isConnected) { proposal = null; if (bentoDrag) { const s2 = stackRect(); place(el, bentoDrag.rect, s2); placeFrame(id, el, bentoDrag.rect, s2); } const was = floorDrag; let ok = false; bTransition(() => { bentoDrag = null; ok = floorDropOn(id, el, null, r0); if (!ok) render(); }); if (ok) return; floorDrag = was; }
        floorDrag.bt?.removeAttribute("data-drop"); floorDrag = null; }
      if (shrunkB) pinLook(el, id, null, null, null, true); liftOff();
      const onOrg = floorOverUi(ev.clientX, ev.clientY); floorPeekEnd(400); if (onOrg) flickC = null;
      if (flickC && !away && !full && !toCard) { bSlot = flickSlot(flickC, id, ev.clientY, el); bPin = bSlot.corner; }   // flicked: pinned there
      { const c = bPin && ev.type === "pointerup" && !away && !full && !toCard ? bPin : null;
        if (bPin && !c) pinLook(el, id, null);
        slotShow(null);
        if (c) { proposal = null; bentoDrag = null; pinInto(id, c, bSlot); return; } }   // pinned: out of Bento, between the others
      bTransition(() => {
        bentoDrag = null;
        if (proposal && ev.type === "pointerup") { bPush(bento.root); bento.root = proposal; }   // else: back to its slot
        bento.shape = bShape(bento.root);
        render();
      });
      // full screen; leaving it (green button, or dragging its top edge down) brings it back into Bento
      if (full) act("zoom", pageOf(id));
      if (away) toOtherWindow(id, ev.screenX, ev.screenY, awayTo);
      if (toCard) {                                                  // to that desktop (Bento closes the gap here)
        persist(id);
        toDeskAndGo(id, toCard.dataset.ws ? (deskList.find(w => String(w.id) === toCard.dataset.ws)?.id ?? null) : null);
      }
    };
    const onKey = ev => { if (ev.key === "Escape") { ev.preventDefault(); proposal = null; onUp({ pointerId: pid, type: "pointercancel" }); } };
    addEventListener("pointermove", onMove, true);
    addEventListener("pointerup", onUp, true);
    addEventListener("pointercancel", onUp, true);
    addEventListener("keydown", onKey, true);
  }

  /* 1.0.403 perf: A GAP DRAGGED - each frame only Bento's own windows are placed again (their frames, the gaps and the grabbers
     too), exactly as a redraw places them; the rest of a redraw (the tab bar, marks, tones...) has nothing new mid-drag and
     runs once at the let go. Anything unusual (Bento changed shape, a split not drawn, Mission Control): the whole redraw */
  function bentoPlaceOnly() {
    const b = browserEl();
    if (!b || !bento.on || mission || !b.hasAttribute("data-ft-desktop")) return render();
    const pc0 = pageCache, sh = bento.shape;
    pipSideCache = new Map(); originCache = new Map(); pageCache = new Map();
    try {
      const s = stackRect();
      bentoSync(s);
      if (bento.shape !== sh || bento.pendingFlip) return render();
      const els = [];
      for (const id of bento.rects.keys()) {
        const el = targetOf(pageOf(id));
        if (!el || !el.hasAttribute("data-ft-float") || vSplit(id)) return render();
        els.push([id, el, fixedOrigin(el.parentElement)]);       // every origin read before any write (one layout)
      }
      { const h = stack(); if (h) fixedOrigin(h); }
      for (const [id, el, o] of els) { const r = pxRect(id, s); place(el, r, s, o); placeFrame(id, el, r, s, o); }
      bentoAfterPlace(s);
    } finally { pipSideCache = null; originCache = null; pageCache = pc0; }
  }
  /* drag a gap, or a tiled window's edge: the split beside it follows */
  function bentoResize(e, dividers, cursor, base = bento.root) {
    if (!dividers.length || !base) return;
    const ss = stackRect(), area = bArea(ss), start = bento.root;
    const sx = e.clientX, sy = e.clientY, pid = e.pointerId;
    const shield = document.createElement("div");
    shield.className = "ft-shield"; shield.style.cursor = cursor;
    document.body.appendChild(shield);
    shield.__end = () => { try { onUp({ pointerId: pid, type: "pointercancel", clientX: 0, clientY: 0, screenX: 0, screenY: 0 }); } catch (e) {} };   // a stale drag can always be ended
    bento.gesture = { ids: new Set(dividers.map(d => d.id)) };
    bento.root = base;                                             // the equivalent tree, held for the whole drag
    let frame = 0, last = null, moved = false;
    const update = () => {
      frame = 0;
      let next = base;
      for (const d of dividers) {
        const n = bNode(base, d.id);
        if (!n) continue;
        const h = d.axis === "h", len = (h ? d.parent.w : d.parent.h) - BGAP;
        const m1 = bMin(n.a), m2 = bMin(n.b);                    // minimum sizes on both sides
        const lo = (h ? m1.w : m1.h) / len, hi = (len - (h ? m2.w : m2.h)) / len;
        const offset = (h ? d.r.x - d.parent.x : d.r.y - d.parent.y) + (h ? last.clientX - sx : last.clientY - sy);
        let cand = bResizing(next, d.id, Math.max(lo, Math.min(hi, offset / len)));
        if (!bFits(cand, area)) continue;
        try { cand = bSnap(cand, d.id, area); } catch (e) { /* keep it unsnapped */ }
        next = cand;
      }
      moved = true;
      bento.root = next;
      bentoPlaceOnly();                                            // 1.0.403 perf: only Bento's windows each frame (was a whole redraw); let go: the whole redraw
    };
    const finish = commit => {
      cancelAnimationFrame(frame);
      shield.remove();
      removeEventListener("pointermove", onMove, true);
      removeEventListener("pointerup", onUp, true);
      removeEventListener("pointercancel", onUp, true);
      removeEventListener("keydown", onKey, true);
      bento.gesture = null;
      if (commit && moved) bPush(start);                           // one undo step
      else bento.root = start;                                     // cancelled: the starting layout
      render();
    };
    const onMove = ev => { if (ev.pointerId !== pid) return; last = ev; if (!frame) frame = requestAnimationFrame(update); };
    const onUp = ev => { if (ev.pointerId === pid) finish(ev.type === "pointerup"); };
    const onKey = ev => { if (ev.key === "Escape") { ev.preventDefault(); finish(false); } };
    addEventListener("pointermove", onMove, true);
    addEventListener("pointerup", onUp, true);
    addEventListener("pointercancel", onUp, true);
    addEventListener("keydown", onKey, true);
    render();
  }
  function bentoEdge(e, id, how) {                 // the splits along a tiled window's edges
    const r = bento.rects.get(id), ds = bento.layout?.dividers || [];
    const pick = test => ds.filter(test).sort((a, b) => a.parent.w * a.parent.h - b.parent.w * b.parent.h)[0];
    const coversV = d => d.parent.y <= r.y && d.parent.y + d.parent.h >= r.y + r.h;
    const coversH = d => d.parent.x <= r.x && d.parent.x + d.parent.w >= r.x + r.w;
    const list = [];
    if (how.includes("r")) list.push(pick(d => d.axis === "h" && d.r.x === r.x + r.w && coversV(d)));
    if (how.includes("l")) list.push(pick(d => d.axis === "h" && d.r.x + d.r.w === r.x && coversV(d)));
    if (how.includes("b")) list.push(pick(d => d.axis === "v" && d.r.y === r.y + r.h && coversH(d)));
    if (how.includes("t")) list.push(pick(d => d.axis === "v" && d.r.y + d.r.h === r.y && coversH(d)));
    e.preventDefault(); e.stopPropagation();
    bentoResize(e, list.filter(Boolean), CURSOR[how] || "default");
  }
  function bentoGesture(e, el, how) {
    const id = el.dataset.ftFloat;
    e.preventDefault(); e.stopPropagation();
    raise(id); activate(id); render();
    if (how === "move") bentoMove(e, el, id); else bentoEdge(e, id, how);
  }

  /* the Bento button: in the tab bar, after Home */
  /* three slots (Bento's mark). Off: outlines (rings drawn as shapes, so no
     toolbar style can fill them); on: filled tiles. */
  const BENTO_SLOTS = [[1.5, 1.5, 6.6, 15], [9.6, 1.5, 6.9, 6.75], [9.6, 9.75, 6.9, 6.75]];   // Bento's mark: one tall, two stacked
  const rrect = (x, y, w, h, r) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}` +
    `h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`;
  const bentoIcon = on => on                                         // on: solid tiles (and the button lit); off (disabled): thin outlines, dimmed
    ? `<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" fill="currentColor"><path d="` + BENTO_SLOTS.map(([x, y, w, h]) => rrect(x, y, w, h, 1.9)).join("") + `"/></svg>`
    : `<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.2" opacity="0.6"><path d="` + BENTO_SLOTS.map(([x, y, w, h]) => rrect(x + 0.6, y + 0.6, w - 1.2, h - 1.2, 1.5)).join("") + `"/></svg>`;
  /* THE BENTO BUTTON IN THE TOOLBAR EDITOR: a Command Chain named "Bento" (made once, put
     after the Workspaces button) is Vivaldi's own toolbar button - so View > Customize
     Toolbar moves it, removes it, adds it back. The mod gives it the Bento drawing and click. */
  const BENTO_CHAIN = "COMMAND_vosbento";
  /* Vivaldi's own settings module (it keeps its copy of every setting in step - a plain
     prefs.set is overwritten by that copy) */
  let prefsApi = null;
  function vivPrefs() {
    if (prefsApi) return prefsApi;
    try {
      let host = null;
      try { host = chrome.extension?.getBackgroundPage?.(); } catch (e) {}
      const ch = (host || self).webpackChunkgapp_browser_react || self.webpackChunkgapp_browser_react;
      if (!ch?.push) return null;
      let req = null;
      ch.push([["vos-pref-" + Date.now()], {}, r => { req = r; }]);
      const isP = v => v && typeof v.set === "function" && typeof v.get === "function" && typeof v.toggle === "function";
      for (const id of Object.keys(req?.m || {})) {
        let src = "";
        try { src = Function.prototype.toString.call(req.m[id]); } catch (e) { continue; }
        if (!src.includes("_presetCache(") || !src.includes("prefs.set(")) continue;
        let ex; try { ex = req(id); } catch (e) { continue; }
        if (isP(ex)) return (prefsApi = ex);
        for (const k of Object.keys(ex || {})) { let v; try { v = ex[k]; } catch (e) { continue; } if (isP(v)) return (prefsApi = v); }
      }
    } catch (e) { LOG("prefs: Vivaldi's settings not found", e); }
    return null;
  }
  const prefSet = (path, value) => new Promise(res => {
    const api = vivPrefs();
    if (api) { try { res(api.set(path, value) !== false); return; } catch (e) { LOG("prefs set", e); } }
    res(false);                                     // never a plain set: Vivaldi would undo it
  });
  /* THE OS WIDGETS in Vivaldi's toolbar editor: Bento, Mission Control and Timer are Command
     Chains named "OS · ..." - they sit together in the editor's Command Chains list, and drag
     onto any toolbar like Vivaldi's own buttons. Bento starts on the tab bar. */
  const OS_CHAINS = [
    { key: "vosbento", label: "OS · Bento", old: ["Bento"] },
    { key: "vosmission", label: "OS · Desktops" },
    { key: "vostimer", label: "OS · Timer" },
    { key: "vosdate", label: "OS · Date" },
    { key: "vosdark", label: "OS · Dark Mode" },
    { key: "vossettings", label: "OS · Settings", late: true },        // 1.0.430: off by default - its chain is made when it is turned on
    { key: "vosclaude", label: "OS · Claude", late: true },            // 1.0.444: Claude for Vivaldi's chat (made when turned on)
    { key: "vosgpt", label: "OS · ChatGPT", late: true },              // 1.0.476: the ChatGPT extension's chat (made when turned on)
  ];
  const chainName = c => "COMMAND_" + c.key;
  const editingToolbar = () => !!document.querySelector("#browser.toolbar-edit-mode");   // Vivaldi's toolbar editor is open
  let chainReady = false;
  setTimeout(async function bentoChainSetup() {      // after start (every helper ready)
    try {
      if (!vivPrefs()) {                              // not reachable yet: again soon (the mod's own button meanwhile)
        bentoChainSetup.n = (bentoChainSetup.n || 0) + 1;
        if (bentoChainSetup.n < 10) setTimeout(bentoChainSetup, 1500);
        return;
      }
      // every start: the chain exists (a toolbar naming a missing chain breaks Vivaldi's tab bar)
      let list = (await prefGet("vivaldi.chained_commands.command_list")) || [];
      if (!Array.isArray(list)) return;
      let changed = false;
      list = list.map(c => {                           // their names (an older "Bento" becomes "OS · Bento")
        const o = OS_CHAINS.find(x => chainName(x) === c?.name);
        if (o && c.label !== o.label) { changed = true; return { ...c, label: o.label }; }
        return c;
      });
      const onBar = (await Promise.all(["navigation", "panel", "status", "tabbar_after", "tabbar_before"].map(b => prefGet("vivaldi.toolbars." + b)))).flat();
      for (const o of OS_CHAINS) if ((!o.late || onBar.includes(chainName(o))) && !list.some(c => c?.name === chainName(o))) {
        list = [...list, { category: "CATEGORY_COMMAND_CHAIN", chain: [], key: o.key, label: o.label, name: chainName(o) }];
        changed = true;
      }
      if (changed) await prefSet("vivaldi.chained_commands.command_list", list);
      // on no toolbar (an installer reset the tab bar, or it was taken off): back after Workspaces
      const bars = ["navigation", "panel", "status", "tabbar_after", "tabbar_before"];
      const vals = await Promise.all(bars.map(b => prefGet("vivaldi.toolbars." + b)));
      if (!vals.some(v => Array.isArray(v) && v.includes(BENTO_CHAIN)) && !(await vstore.get("vosBentoOff")) && !(await vstore.get("vosBentoChain2"))) {   // once only: taken off later, it stays off   // (not when you took it off in the Launchpad)
        const tb = Array.isArray(vals[4]) ? [...vals[4]] : [];
        const at = tb.indexOf("WorkspaceButton");
        tb.splice(at >= 0 ? at : 0, 0, BENTO_CHAIN);                  // Bento at the left, then the desktops
        await prefSet("vivaldi.toolbars.tabbar_before", tb);
      }
      if (!(await vstore.get("vosBentoFirst1"))) {                   // once: Bento before the desktops (the new default)
        const tb = await prefGet("vivaldi.toolbars.tabbar_before");
        if (Array.isArray(tb)) {
          const i = tb.indexOf(BENTO_CHAIN), j = tb.indexOf("WorkspaceButton");
          if (i >= 0 && j >= 0 && i > j) { const n = tb.filter(x => x !== BENTO_CHAIN); n.splice(n.indexOf("WorkspaceButton"), 0, BENTO_CHAIN); await prefSet("vivaldi.toolbars.tabbar_before", n); }
        }
        vstore.set("vosBentoFirst1", true);
      }
      if (!(await vstore.get("vosDesksChain2"))) {                  // once: the Desktops widget in the Workspaces button's place - that button goes (the default)
        const all = await Promise.all(bars.map(b => prefGet("vivaldi.toolbars." + b)));
        const has = all.some(v => Array.isArray(v) && v.includes("COMMAND_vosmission"));
        for (const [k, v] of bars.map((b, i) => [b, all[i]])) {
          if (!Array.isArray(v) || !v.includes("WorkspaceButton")) continue;
          const n = has ? v.filter(x => x !== "WorkspaceButton") : v.map(x => x === "WorkspaceButton" ? "COMMAND_vosmission" : x);
          await prefSet("vivaldi.toolbars." + k, n);
        }
        if (!has && !all.some(v => Array.isArray(v) && v.includes("WorkspaceButton"))) {   // neither: after Bento
          const tb = Array.isArray(all[4]) ? [...all[4]] : [];
          const i = tb.indexOf(BENTO_CHAIN);
          tb.splice(i >= 0 ? i + 1 : 0, 0, "COMMAND_vosmission");
          await prefSet("vivaldi.toolbars.tabbar_before", tb);
        }
        vstore.set("vosDesksChain2", true);
      }
      if (!(await vstore.get("vosOrder1"))) {                       // once: Bento first, then the Desktops, at the far left of the tab bar
        const tb = await prefGet("vivaldi.toolbars.tabbar_before");
        if (Array.isArray(tb)) {
          const lead = [BENTO_CHAIN, "COMMAND_vosmission"].filter(n => tb.includes(n));   // (only the ones on the tab bar: none is added here)
          const rest = tb.filter(x => !lead.includes(x));
          const next = [...lead, ...rest];
          if (JSON.stringify(next) !== JSON.stringify(tb)) await prefSet("vivaldi.toolbars.tabbar_before", next);
        }
        vstore.set("vosOrder1", true);
      }
      vstore.set("vosBentoChain2", true);
      chainReady = true;
    } catch (e) { LOG("bento chain", e); }
  }, 1200);
  function osChainButtons() {                       // Vivaldi's buttons for the OS chains, wherever they are
    const out = {};
    for (const b of document.querySelectorAll("#browser .toolbar button")) {
      if (b.closest(".bento-toggle:not(.vos-bento-chain)")) continue;
      const t = (b.getAttribute("title") || b.getAttribute("aria-label") || "").trim();
      for (const o of OS_CHAINS)
        if (!out[o.key] && [o.label, ...(o.old || [])].some(l => t === l || t.startsWith(l + " ") || t.startsWith(l + "\n"))) out[o.key] = b;
    }
    return out;
  }
  const chainButton = () => osChainButtons().vosbento || null;
  const MC_ICON = '<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" fill="currentColor"><rect x="1.5" y="7" width="7" height="4" rx="2"/><circle cx="12" cy="9" r="2"/><circle cx="16" cy="9" r="1.6" opacity="0.55"/></svg>';   // Ubuntu: this desktop a line, the others dots
  const TIMER_ICON = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke-width="2.6" stroke-linecap="round"><circle cx="10" cy="10" r="7.5" stroke="currentColor" opacity="0.3"/><path d="M10 2.5a7.5 7.5 0 1 1-7.13 5.18" stroke="#ff9f0a"/></svg>';   // only the ring
  const DARK_ICON = '<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" fill="currentColor"><path fill-rule="evenodd" d="M9 1.5a7.5 7.5 0 1 1 0 15a7.5 7.5 0 0 1 0-15zM9 3.8a5.2 5.2 0 0 1 0 10.4z"/></svg>';   // Ubuntu style: solid - a thick ring, its left half filled
  const CLAUDE_ICON = '<span class="vos-claude-ic" aria-hidden="true"></span>';
  const GPT_ICON = '<span class="vos-gpt-ic" aria-hidden="true"></span>';   // 1.0.476: ChatGPT's own icon - the installed extension's (Bento OS ships none of it)   // 1.0.448: Claude's own icon - your installed extension's (Bento OS ships none of it)
  const GEAR_ICON = '<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round"><circle cx="9" cy="9" r="4.1" stroke-width="2.6"/><path stroke-width="2.6" d="M9 2.9v.6M9 14.5v.6M2.9 9h.6M14.5 9h.6M4.69 4.69l.42.42M12.89 12.89l.42.42M4.69 13.31l.42-.42M12.89 5.11l.42-.42"/></svg>';
  const DATE_ICON = '<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" fill="currentColor"><path fill-rule="evenodd" d="M4.6 3h8.8A2.6 2.6 0 0 1 16 5.6v7.8a2.6 2.6 0 0 1-2.6 2.6H4.6A2.6 2.6 0 0 1 2 13.4V5.6A2.6 2.6 0 0 1 4.6 3zM4.9 7.4a1 1 0 0 0-1 1v4.7a1 1 0 0 0 1 1h8.2a1 1 0 0 0 1-1V8.4a1 1 0 0 0-1-1z"/><rect x="4.9" y="1.2" width="2" height="3.4" rx="1"/><rect x="11.1" y="1.2" width="2" height="3.4" rx="1"/><rect x="10.2" y="10.2" width="2.6" height="2.6" rx="0.7"/></svg>';   // Ubuntu style: a solid calendar
  /* THE DATE by the tab bar clock: Fri / Fri 20 / Fri 20 Nov */
  let dateFmt = "dd";
  vstore.get("vosDateFmt").then(v => { if (v === "d" || v === "dd" || v === "ddm") { dateFmt = v; paintDate(); } }).catch(() => {});
  function dateText(f = dateFmt, d = new Date()) {
    const a = DAYS[d.getDay()];
    return f === "d" ? a : f === "ddm" ? `${a} ${d.getDate()} ${MONTHS[d.getMonth()]}` : `${a} ${d.getDate()}`;
  }
  function paintDate() {
    const btn = osChainButtons().vosdate, tx = btn?.querySelector(".vos-date-tx");
    if (!tx) return;
    fitDate();
    const ck = document.querySelector("#browser .ClockButton");
    if (ck) { const cs = getComputedStyle(ck); if (tx.style.fontSize !== cs.fontSize) { tx.style.fontSize = cs.fontSize; tx.style.fontWeight = cs.fontWeight; tx.style.fontFamily = cs.fontFamily; } }
  }
  setInterval(() => { if (!document.hidden) paintDate(); }, 30000);   // (1.0.401: not while unseen - and see fitDate: nothing redone when nothing changed)
  /* short of room in the tab bar, the date gets shorter: the month goes first, then the day's number, then the day */
  let fitKey = "";
  function fitDate() {
    const btn = osChainButtons().vosdate, tx = btn?.querySelector(".vos-date-tx");
    if (!tx) return;
    const wrap = btn.closest(".button-toolbar") || btn, bar = wrap.parentElement;
    if (!bar) return;
    /* 1.0.401: (performance) it tries each length - text changed, then measured - a full layout of the whole window each
       time (~4-16 ms): skipped when nothing it depends on changed (the day, the format, the room, the tabs) */
    /* (the bar's own overflow is in it too: the clock's font set after a fit can push the bar over without changing its width) */
    const fitKeyNow = () => { const tcK = document.getElementById("tabs-container");
      return [dateFmt, dateText(dateFmt), bar.clientWidth, bar.scrollWidth, bar.childElementCount, tcK?.clientWidth, tcK?.scrollWidth, wrap.style.display === "none" ? 0 : tx.textContent.length].join("|"); };
    if (fitKeyNow() === fitKey && tx.isConnected) return false;
    queueMicrotask(() => { fitKey = fitKeyNow(); });
    const spacers = [...bar.children].filter(c => c !== wrap && /spacer/i.test(c.className) && /flex/i.test(c.className));
    const tc = document.getElementById("tabs-container");
    /* 1.0.405 fix: with a flexible space beside it, that space is the measure - the tab bar as a whole can run a few px over
       for reasons of its own (9px here, with 322px of free space left): the date was hidden for good */
    const roomy = () => spacers.length ? spacers.every(c => c.getBoundingClientRect().width >= 6)
      : !(tc && tc.scrollWidth > tc.clientWidth + 1) && bar.scrollWidth <= bar.clientWidth + 1;
    const order = dateFmt === "ddm" ? ["ddm", "dd", "d", ""] : dateFmt === "dd" ? ["dd", "d", ""] : ["d", ""];
    const was = (wrap.style.display === "none" ? "" : tx.textContent);
    for (const f of order) {
      if (f) { const t = dateText(f); if (tx.textContent !== t) tx.textContent = t; }
      if (f) wrap.style.removeProperty("display"); else wrap.style.setProperty("display", "none", "important");
      if (!f || roomy()) break;
    }
    return (wrap.style.display === "none" ? "" : tx.textContent) !== was;   // shorter now (the tab bar measures again)
  }
  window.vosFitDate = fitDate;
  addEventListener("resize", () => { clearTimeout(fitDate.t); fitDate.t = setTimeout(fitDate, 60); });
  (function watchBar() {
    const c = document.getElementById("tabs-tabbar-container");
    if (!c || typeof ResizeObserver !== "function") return setTimeout(watchBar, 1000);
    new ResizeObserver(() => { clearTimeout(fitDate.t); fitDate.t = setTimeout(fitDate, 60); }).observe(c);
  })();
  async function ensureChain(name) {                 // a toolbar never names a chain that is missing (it breaks the tab bar)
    const o = OS_CHAINS.find(x => chainName(x) === name);
    if (!o) return true;
    const list = (await prefGet("vivaldi.chained_commands.command_list")) || [];
    if (!Array.isArray(list)) return false;
    if (list.some(c => c?.name === name)) return true;
    return prefSet("vivaldi.chained_commands.command_list", [...list, { category: "CATEGORY_COMMAND_CHAIN", chain: [], key: o.key, label: o.label, name }]);
  }
  /* THE TAB BAR WIDGETS - Desktops, Bento, Timer - on or off from the Launchpad's widget gallery */
  const TB_WIDGETS = { desktops: "COMMAND_vosmission", bento: BENTO_CHAIN, timer: "COMMAND_vostimer", date: "COMMAND_vosdate", dark: "COMMAND_vosdark", settings: "COMMAND_vossettings", claude: "COMMAND_vosclaude", chatgpt: "COMMAND_vosgpt" };
  const TB_BARS = ["navigation", "panel", "status", "tabbar_after", "tabbar_before"];
  const TB_RIGHT = ["chatgpt", "claude", "settings", "dark", "date"].map(k => TB_WIDGETS[k]);   // the widgets right of the Timer
  /* 1.0.489: once, the Timer moves to the left of the other widgets (it had been put right of AI / Settings / Dark) */
  vstore.get("vosTimerLeft").then(async done => {
    if (done) return;
    const ta = await prefGet("vivaldi.toolbars.tabbar_after");
    if (!Array.isArray(ta)) return;
    const t = ta.indexOf(TB_WIDGETS.timer), xs = TB_RIGHT.map(n => ta.indexOf(n)).filter(i => i >= 0), m = xs.length ? Math.min(...xs) : -1;
    if (t > m && m >= 0) { const v = ta.filter(x => x !== TB_WIDGETS.timer); v.splice(m, 0, TB_WIDGETS.timer); if (!(await prefSet("vivaldi.toolbars.tabbar_after", v))) return; }
    vstore.set("vosTimerLeft", true);
  }).catch(() => {});
  const tbBars = async () => Object.fromEntries(await Promise.all(TB_BARS.map(async b => [b, await prefGet("vivaldi.toolbars." + b)])));
  window.vosTabbarWidgets = {
    icons: { desktops: MC_ICON, bento: bentoIcon(true), timer: TIMER_ICON, date: DATE_ICON, dark: DARK_ICON, settings: GEAR_ICON, claude: CLAUDE_ICON, chatgpt: GPT_ICON },
    dateFmt: () => dateFmt,
    dateText: f => dateText(f),
    setDateFmt(f) { if (!["d", "dd", "ddm"].includes(f)) return; dateFmt = f; vstore.set("vosDateFmt", f); paintDate(); },
    async get() {
      const bars = await tbBars(), on = n => Object.values(bars).some(v => Array.isArray(v) && v.includes(n));
      return Object.fromEntries(Object.entries(TB_WIDGETS).map(([k, n]) => [k, on(n)]));
    },
    async set(key, on) {
      const name = TB_WIDGETS[key];
      if (!name) return false;
      const bars = await tbBars();
      if (key === "bento") vstore.set("vosBentoOff", !on);
      if (!on) {                                       // off every toolbar it is on
        for (const [b, v] of Object.entries(bars)) if (Array.isArray(v) && v.includes(name)) await prefSet("vivaldi.toolbars." + b, v.filter(x => x !== name));
        if (key === "timer") window.vosTimer?.hide?.();
        return true;
      }
      if (Object.values(bars).some(v => Array.isArray(v) && v.includes(name))) return true;
      if (!(await ensureChain(name))) return false;
      if (key === "timer" || key === "date" || key === "dark" || key === "settings" || key === "claude" || key === "chatgpt") {   // by the clock, at its left (the date right next to it; Dark Mode first)
        const ta = Array.isArray(bars.tabbar_after) ? [...bars.tabbar_after] : [];
        const first = n => ta.indexOf(n) >= 0 ? ta.indexOf(n) : null;
        // 1.0.489: the Timer is the leftmost widget by default (the rest go right of it; your own order in Vivaldi's toolbar editor stays)
        const leftmost = () => { const xs = TB_RIGHT.map(first).filter(x => x !== null); return xs.length ? Math.min(...xs) : null; };
        const at = key === "chatgpt" ? (first(TB_WIDGETS.claude) ?? first(TB_WIDGETS.settings) ?? first(TB_WIDGETS.dark) ?? first(TB_WIDGETS.date) ?? ta.indexOf("Clock"))
                 : key === "claude" ? (first(TB_WIDGETS.settings) ?? first(TB_WIDGETS.dark) ?? first(TB_WIDGETS.date) ?? ta.indexOf("Clock"))
                 : key === "settings" ? (first(TB_WIDGETS.dark) ?? first(TB_WIDGETS.date) ?? ta.indexOf("Clock"))
                 : key === "dark" ? (first(TB_WIDGETS.date) ?? ta.indexOf("Clock"))
                 : key === "timer" ? (leftmost() ?? ta.indexOf("Clock")) : ta.indexOf("Clock");
        ta.splice(at >= 0 ? at : ta.length, 0, name);
        const ok = await prefSet("vivaldi.toolbars.tabbar_after", ta);
        setTimeout(() => { osWidgets(); paintDate(); }, 400);
        return ok;
      }
      const tb = Array.isArray(bars.tabbar_before) ? [...bars.tabbar_before] : [];
      if (key === "desktops") { const at = tb.indexOf(BENTO_CHAIN); tb.splice(at >= 0 ? at + 1 : 0, 0, name); }   // after Bento
      else { const at = tb.indexOf("WorkspaceButton"); tb.splice(at >= 0 ? at : 0, 0, name); }   // Bento: at the left, before Desktops
      return prefSet("vivaldi.toolbars.tabbar_before", tb);
    },
  };
  function osWidgets() {                            // Mission Control and Timer: their drawing and click
    for (const b of document.querySelectorAll("#tabs-tabbar-container .button-toolbar:not([data-vos-back])")) {   // the Back button: always the bold arrow (its title changes)
      const t = (b.getAttribute("title") || b.querySelector("button")?.getAttribute("title") || b.querySelector("button")?.getAttribute("aria-label") || "").trim();
      if (/^(previous page|go to previous page|back)\b/i.test(t)) b.setAttribute("data-vos-back", "");
    }
    const found = osChainButtons();
    // (1.0.405: Desktops - open, its layer over the button took the press and closed it; the click after it opened it again)
    for (const [key, icon, act] of [["vosmission", MC_ICON, () => { if (!wsStrip && Date.now() - wsClosedAt < 450) return; openWsStrip(); }], ["vostimer", TIMER_ICON, b => window.vosTimer?.toggle(b)],
                                    ["vosdate", '<span class="vos-date-tx"></span>', b => window.vosClockPop?.(b)],
                                    ["vosdark", DARK_ICON, () => window.vosAppearance?.toggle()],
                                    ["vossettings", GEAR_ICON, () => window.vosSettings?.()],
                                    ["vosclaude", CLAUDE_ICON, b => window.vosClaudeChat?.toggle(b)],
                                    ["vosgpt", GPT_ICON, b => window.vosGptChat?.toggle(b)]]) {
      const btn = found[key];
      if (!btn) continue;
      const wrap = btn.closest(".button-toolbar") || btn;
      if (!wrap.__vosChain) {
        wrap.__vosChain = true;
        wrap.classList.add("vos-chain", "vos-chain-" + key);
        wrap.addEventListener("pointerdown", ev => { if (!editingToolbar()) ev.stopPropagation(); }, true);
        wrap.addEventListener("click", ev => { if (editingToolbar()) return; ev.preventDefault(); ev.stopPropagation(); act(wrap); }, true);
      }
      if (key === "vosmission") { if (!btn.querySelector(":scope > .vos-desks-ic")) setTimeout(() => { try { deskIndicatorNow(); } catch (e) {} }); }   // the Desktops widget: the dots (this desktop a line)
      else if (!btn.querySelector(":scope > .vos-chain-ic")) { const ic = document.createElement("span"); ic.className = "vos-chain-ic"; ic.innerHTML = icon; btn.appendChild(ic); if (key === "vosdate") paintDate(); }
      if (key === "vosclaude") window.vosClaudeChat?.mark?.();
      if (key === "vosgpt") window.vosGptChat?.mark?.();       // (its open / put-away mark, on a button made anew)
      if (key === "vostimer" && !wrap.previousElementSibling?.classList?.contains("vos-tm-mini")) window.vosTimer?.paint?.();   // the ring takes its place
    }
  }
  const BENTO_HOLD = 550;
  function bentoHoldable(el) {                      // held (Bento on): off, the layout kept - the click on letting go is not a click
    el.addEventListener("pointerdown", ev => {
      if (ev.button !== 0 || editingToolbar()) return;
      clearTimeout(el.__vosHold); el.__vosHeld = false;
      if (!bento.on) return;
      el.__vosHold = setTimeout(() => {
        el.__vosHeld = true;
        el.animate([{ scale: 1 }, { scale: 0.86 }, { scale: 1 }], { duration: 210, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" });   // (it took)   1.0.401 perf: x0.75 (was 280)
        bentoToggle(false, true);
      }, BENTO_HOLD);
    }, true);
    for (const t of ["pointerup", "pointercancel", "pointerleave"]) el.addEventListener(t, () => clearTimeout(el.__vosHold), true);
  }
  const bentoHeld = el => { if (!el.__vosHeld) return false; el.__vosHeld = false; return true; };
  function bentoButton() {
    osWidgets();
    const chain = chainButton();
    if (chain) {                                    // Vivaldi's own: the injected one goes
      $$("#browser .bento-toggle:not(.vos-bento-chain)").forEach(x => x.remove());
      const wrap = chain.closest(".button-toolbar") || chain;
      if (!wrap.__vosBento) {
        wrap.__vosBento = true;
        wrap.classList.add("bento-toggle", "vos-bento-chain");
        wrap.addEventListener("pointerdown", ev => { if (!editingToolbar()) ev.stopPropagation(); }, true);
        wrap.addEventListener("click", ev => { if (editingToolbar()) return; ev.preventDefault(); ev.stopPropagation(); if (bentoHeld(wrap)) return; bentoToggle(); }, true);
        bentoHoldable(wrap);
      }
      let ic = chain.querySelector(":scope > .vos-bento-ic");
      if (!ic) { ic = document.createElement("span"); ic.className = "vos-bento-ic"; chain.appendChild(ic); ic.__on = null; }
      if (ic.__on !== bento.on) { ic.__on = bento.on; ic.innerHTML = bentoIcon(bento.on); }
      chain.toggleAttribute("data-vos-on", !!bento.on);
      wrap.toggleAttribute("data-on", bento.on);
      return;
    }
    // no chain button (yet): the mod's own Bento button - there is always one
    const bar = $("#tabs-tabbar-container .toolbar-tabbar-before");
    if (!bar) return;
    let btn = $(":scope > .bento-toggle", bar);
    if (!btn) {
      btn = document.createElement("div");
      btn.className = "button-toolbar bento-toggle";
      btn.innerHTML = `<button class="ToolbarButton-Button" type="button" title="Bento: organize the windows" aria-label="Bento">${bentoIcon(false)}</button>`;
      btn.addEventListener("pointerdown", ev => ev.stopPropagation(), true);
      btn.addEventListener("click", ev => { ev.preventDefault(); ev.stopPropagation(); if (bentoHeld(btn)) return; bentoToggle(); });
      bentoHoldable(btn);
      const homeLabel = v => /^(go to )?home ?page\b/i.test((v || "").trim());
      const home = [...bar.children].find(ch => [ch, ch.querySelector("button")].some(x => x && (homeLabel(x.getAttribute("title")) || homeLabel(x.getAttribute("aria-label")))));
      const first = home || [...bar.children].find(ch => ch !== btn && !/spacer/i.test(ch.className));
      if (first) first.after(btn); else bar.prepend(btn);
    }
    if (btn.hasAttribute("data-on") !== bento.on) {
      btn.toggleAttribute("data-on", bento.on);
      btn.querySelector("button").innerHTML = bentoIcon(bento.on);
    }
  }

  /* scaling mode's breath ends gently: from wherever it is in its swing, the
     window eases back to rest instead of jumping */
  function breathOut(el) {
    if (!el.hasAttribute("data-ft-scaling")) return;
    const cs = getComputedStyle(el), sc = cs.scale, fl = cs.filter;
    el.removeAttribute("data-ft-scaling");
    const from = {}, to = {};
    if (sc && sc !== "none" && sc !== "1") { from.scale = sc; to.scale = "1"; }
    if (fl && fl !== "none") { from.filter = fl; to.filter = "brightness(1)"; }
    if (Object.keys(from).length) offWhenDone(el.animate([from, to], { duration: 315, easing: EASE }));   // 1.0.401 perf: x0.75 (was 420)
  }

  function startGesture(e, el, how, shookAt, home) {   // (home: its place from before, if it comes out of a page: dropped on a page it is there again)
    { const g = el.dataset.ftFloat;                                  // full view / the corner stack: a press only picks it
      if (!mission && pip.includes(g)) return pipGesture(e, el, g, how);
      if (!mission && cover === g) { e.preventDefault(); e.stopPropagation(); raise(g); activate(splitFocus.get(g) || g); render(); return; } }
    if (!mission && bento.on && bento.rects.has(el.dataset.ftFloat)) return bentoGesture(e, el, how);   // a tiled window
    e.preventDefault();
    e.stopPropagation();
    const id = el.dataset.ftFloat;
    landEnd(); stopAnims(el);
    raise(id); activate(id); render();
    const ss = stackRect();
    let s0 = pxRect(id, ss), sx = e.clientX, sy = e.clientY;           // re-based at every mode switch
    const frac0 = frac[id] ? { ...frac[id] } : null;                 // its place before this drag (a flick to a pin: it comes back there)
    const gx0 = sx - ss.left - s0.x, gy0 = sy - ss.top - s0.y;      // where it is held, in its own box (the pivot when it shrinks to be pinned)
    const pid = e.pointerId;
    const shield = document.createElement("div");
    shield.className = "ft-shield";
    shield.style.cursor = CURSOR[how];
    document.body.appendChild(shield);
    shield.__end = () => { try { onUp({ pointerId: pid, type: "pointercancel", clientX: 0, clientY: 0, screenX: 0, screenY: 0 }); } catch (e) {} };   // a stale drag can always be ended
    let frame = 0, last = null, roomLook = null;   // (roomLook: dragged out of the room - its size from before, shown by the GPU)
    let scaling = false, holdTimer = 0, tb = 0, label = null;
    let z0 = zoomOf[id] || 1;
    /* holding still switches the mode, as often as you like, without letting
       go: resize -> (hold) -> scale -> (hold) -> resize ... A gentle flash marks
       each switch; the drag goes on from where the window is now. After a
       switch, move a little before the next hold can switch again. */
    let px = e.clientX, py = e.clientY, ax = px, ay = py;           // pointer now / where it rests
    const flash = () => el.animate(
      [{ filter: "brightness(1)" }, { filter: "brightness(1.28)", offset: 0.35 }, { filter: "brightness(1)" }],
      { duration: 315, easing: "ease-out" });                       // 1.0.401 perf: x0.75 (was 420)
    const toggle = () => {
      holdTimer = 0;
      s0 = pxRect(id, ss); sx = px; sy = py; z0 = zoomOf[id] || 1;
      scaling = !scaling;
      if (scaling) {
        tb = noTitle.has(id) ? 0 : ($(":scope > .ft-titlebar", el)?.getBoundingClientRect().height || 0);
        el.setAttribute("data-ft-scaling", "");
        label = document.createElement("div");
        label.className = "ft-zoom-label";
        label.textContent = Math.round(z0 * 100) + "%";
        el.appendChild(label);
      } else {
        breathOut(el);
        label?.remove(); label = null;
      }
      flash();
    };
    const arm = () => { clearTimeout(holdTimer); ax = px; ay = py; holdTimer = setTimeout(toggle, HOLD_MS); };
    /* hold-to-scale is off: an edge only resizes (page scale: the grey button) */

    /* SNAP (like macOS / Windows): moving a window, hold the pointer at the top edge
       (full screen) or at the left / right edge (Bento, that half): a preview shows
       where it goes, and letting go puts it there. Leave the edge: no snap. */
    let zone = null, shown = null, zoneTimer = 0, leaving = false;
    /* TO ANOTHER DESKTOP: keep holding at the top edge - the desktops panel comes down;
       let go on a desktop and the window moves there */
    let deskTimer = 0, deskDrop = !!mission && how === "move", deskOver = null;
    const inMission = deskDrop;                                       // the panel was open already: Mission Control
    if (!inMission && how === "move") missionSkip = id;               // held from the top edge: it keeps its size
    const slot0 = inMission ? mission.slots?.get(id) : null, kHeld = slot0?.k ?? mission?.k ?? 1;
    let gOff = inMission ? (() => { const d = slot0 || mr(s0); return { x: sx - ss.left - d.x, y: sy - ss.top - d.y }; })() : null;
    let moved = false, ended = false;
    let heldK = 0; const mcK = { k: 1, to: 1 };                      // 1.0.562: small over the Organizer or the desktops
    const roomPaint = () => {                                        // (dragged out of the room: shown at its size from before)
      const { k, h, gx, gy, cut, rr } = roomLook;
      for (const [e2, o] of [[el, 0], [frames.get(id), RING]]) {
        if (!e2) continue;
        e2.__vosGlide = null; e2.setAttribute("data-vos-pinlook", "");
        e2.style.setProperty("transform-origin", `${Math.round(gx + o)}px ${Math.round(gy + o)}px`, "important");
        e2.style.setProperty("scale", String(+k.toFixed(4)), "important");
        if (e2 === el) { e2.style.setProperty("border-radius", rr, "important"); e2.style.setProperty("clip-path", `inset(0 0 ${cut}px 0 round ${rr})`, "important"); }
      }
    };
    const heldCheck = (x, y) => {
      if (how !== "move" || scaling || inMission || pinAt) return;
      const k = moved && !leaving ? heldScale(x, y) : 0;
      if (moved) liftFor(id, k, leaving ? new DOMRect() : el.getBoundingClientRect());
      if (Math.abs(k - heldK) < .002) return; heldK = k;
      if (!k) return roomLook ? roomPaint() : pinLook(el, id, null, null, null, true);
      pinLook(el, id, k * (roomLook?.k || 1), roomLook ? roomLook.gx : sx - ss.left - s0.x, roomLook ? roomLook.gy : sy - ss.top - s0.y);
      if (roomLook) el.style.setProperty("clip-path", `inset(0 0 ${roomLook.cut}px 0 round ${el.style.getPropertyValue("border-radius")})`, "important");
    };
    const openDeskDrop = () => {
      deskDrop = true;
      clearTimeout(zoneTimer);
      if (shown) { snapPreview(null); shown = null; }
      if (!wsStrip) openWsStrip().then(() => { if (ended && wsStrip) closeWsStrip(); });   // let go meanwhile: not after
    };
    const shake = shaker(shookAt != null ? shookAt + 400 : 0); let shook = shookAt ?? -1e9;   // (going on from a shake: that shake, still going, does not count again)
    let pinAt = null;                                                // over a corner or a side's pinned windows: it shrinks; let go - pinned there
    let pinSl = null;
    const pinShow = (c, x, y) => {
      if (c && c.endsWith("!")) c = c.slice(0, 2);
      const pw = c ? (cornerW(c, id) ?? Math.min(PIP_START_W, el.offsetWidth)) : 0, ph = pw * el.offsetHeight / Math.max(1, el.offsetWidth);
      pinSl = c ? (pinSlot(c[1], y, id) || emptySlot(c, pw)) : null; slotShow(pinSl, id, pw, ph);   // where it will sit
      if (c && lift !== id) { setStyle(el, "z-index", "2050"); const fr = frames.get(id); if (fr) setStyle(fr, "z-index", "2050"); }   // above the pinned windows while over them
      if (pinSl) c = pinSl.corner;
      if (c !== pinAt) pinLook(el, id, c, gx0, gy0, true);
      if (!c && pinAt) queueRender();                                // 1.0.405 fix: off the pinned apps again - its own z-index back (it stayed at 2050, over them, after the drop)
      pinAt = c;
    };
    const pinZone = (x, y) => how !== "move" || deskDrop || inMission ? null : pinZoneAt(x, y, id);
    let colAt = 0, colSide = null, colT = 0;                         // over the pinned column: it counts after a pause (passing over it to snap: nothing)
    const snapCheck = (x, y) => {
      if (how !== "move" || deskDrop) return;
      if (floorOverUi(x, y)) { clearTimeout(zoneTimer); clearTimeout(deskTimer); if (shown) { snapPreview(null); shown = null; } zone = null; colSide = null; clearTimeout(colT); if (pinAt) pinShow(null); return; }   // (beta) on the floors panel: no snap, no pin
      { let pz = pinZone(x, y);
        if (pz && !pz.endsWith("!")) {
          if (colSide !== pz[1]) { colSide = pz[1]; colAt = performance.now(); clearTimeout(colT); colT = setTimeout(() => { if (!ended) snapCheck(px, py); }, 380); }
          if (performance.now() - colAt < 350) pz = null;
        } else { colSide = null; clearTimeout(colT); }
        if (pz) { clearTimeout(zoneTimer); clearTimeout(deskTimer); if (shown) { snapPreview(null); shown = null; } zone = null; pinShow(pz, x, y); return; }
        if (pinAt) pinShow(null); }
      const z = snapZone(x, y);
      if (z === zone) return;
      zone = z;
      clearTimeout(zoneTimer); clearTimeout(deskTimer);
      if (shown) { snapPreview(null); shown = null; }
      if (z) zoneTimer = setTimeout(() => { shown = z; snapPreview(z, el); }, SNAP_HOLD);
      if (z === "full") deskTimer = setTimeout(openDeskDrop, SNAP_HOLD + 700);
    };
    /* SPLIT: hold the window over another window (a moment, still): a preview of the half it takes
       (the side nearest the pointer), and letting go makes the two one split view - as a tab
       dropped onto the window from the tab bar */
    let spT = null, spTimer = 0, spArmed = false, spSide = null, spAt = null;
    const splitOff = () => {
      clearTimeout(spTimer); spTimer = 0; spArmed = false; spSide = null;
      splitPreview(null); el.removeAttribute("data-vos-split-armed"); frames.get(id)?.removeAttribute("data-vos-split-armed");
    };
    const splitCheck = (x, y) => {
      const hit = how === "move" && !inMission && !deskDrop && !zone && !leaving && !heldK && !scaling && !groupFloat.has(id) ? splitTargetAt(id, x, y) : null;
      if ((hit?.w ?? null) !== (spT?.w ?? null)) { splitOff(); spT = hit; spAt = null; }
      else if (hit && spT) spT.pane = hit.pane;                       // (another pane of the same split)
      if (!spT) return;
      if (spArmed) { spSide = splitPreview(spT.w, x, y, el, null, spT.pane ? pageOf(spT.pane)?.getBoundingClientRect() : null); return; }
      if (spAt && Math.hypot(x - spAt.x, y - spAt.y) < 14) return;    // held still: the timer runs on
      spAt = { x, y }; clearTimeout(spTimer);
      spTimer = setTimeout(() => {
        if (!spT || ended || leaving) return;
        spArmed = true; spSide = splitPreview(spT.w, px, py, el, null, spT.pane ? pageOf(spT.pane)?.getBoundingClientRect() : null);
        el.setAttribute("data-vos-split-armed", ""); frames.get(id)?.setAttribute("data-vos-split-armed", "");
      }, SPLIT_HOLD);
    };
    const deskCheck = (x, y) => {
      if (!deskDrop) return;
      const card = document.elementsFromPoint(x, y).find(n => n.classList?.contains("vos-ws-card") && !n.hasAttribute("data-current")) || null;   // New too: a new desktop for it
      if (card !== deskOver) { deskOver?.removeAttribute("data-drop"); deskOver = card; deskOver?.setAttribute("data-drop", ""); }
    };

    const flingAt = [];
    const fling = ev => {                                            // (let go while moving fast)
      if (how !== "move" || !moved) return null;
      const dx = ev.clientX - sx, dy = ev.clientY - sy, L0 = ss.left + s0.x + dx, T0 = ss.top + s0.y + dy;
      return flickOf(flingAt, ev.timeStamp, id, { left: L0, top: T0, right: L0 + s0.w, bottom: T0 + s0.h });
    };
    const onMove = ev => {
      if (ev.pointerId !== pid) return;                             // another finger
      last = ev; px = ev.clientX; py = ev.clientY;
      const out = how === "move" && isOutside(ev);                  // past the edge of this Vivaldi window
      if (out !== leaving) { leaving = out; if (out) { splitOff(); spT = null; spAt = null; heldCheck(px, py); } out ? dragOutStart(id, el, ev) : dragOutCancel(); }   // (no split here: it goes to the other window)
      if (out) { dragOutMove(ev.screenX, ev.screenY); return; }
      if (how === "move") floorDragOver(id, px, py);                  // (beta) over a floor's number
      flingAt.push([ev.timeStamp, px, py]); while (flingAt.length > 2 && ev.timeStamp - flingAt[0][0] > 110) flingAt.shift();   // (its last moments: how fast)
      if (how === "move" && pinP.shake && shake(px, ev.timeStamp) && ev.timeStamp - shook > 450) {   // shaken (again and again in one hold: 1.0.405 - each new shake, once the hand rested a moment - was 2 s apart):
        shook = ev.timeStamp;                                        // Bento on: Bento off; else the others pinned to the corners / back
        if (perf.shakes.length > 20) perf.shakes.shift();
        perf.shakes.push({ id, bento: !!bento.on, at: Math.round(ev.timeStamp) });
        if (bento.on) bentoToggle(false); else if (pinP.how === "min") shakeAside(id); else if (pinP.on) shakeWindows(id);
      }
      if (!moved && Math.hypot(px - sx, py - sy) > 4 && roomOn.has(id)) {   // moved or resized by hand: out of the room - a window again
        const ss = stackRect(), cur = pxRect(id, ss), prev = roomPrev.get(id);
        roomOn.delete(id); roomPrev.delete(id);
        setPx(id, cur, ss);                                           // (it moves on from the room's place and size)
        if (how === "move" && prev) {                                 // 1.0.264: dragged out: its size from before - as a pinned app changes
          const w = prev.w * ss.width, h = prev.h * ss.height, k = w / Math.max(1, cur.w);   // size while dragged: scaled by the GPU around
          const gx = sx - ss.left - cur.x, gy = sy - ss.top - cur.y;   // the point you hold and trimmed to its shape (eased); its real
          const rad = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 12;
          roomLook = { k, w, h, gx, gy, cw: cur.w, rr: (rad / k).toFixed(1) + "px", cut: Math.max(0, Math.round(cur.h - h / k)) };   // size is set once, where it shows, when you let go
          roomPaint();
        }
      }
      if (Math.hypot(px - sx, py - sy) > 4) moved = true;
      if (frame) return;                                            // at most one update per frame
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!leaving) { snapCheck(px, py); deskCheck(px, py); heldCheck(px, py); splitCheck(px, py); }   // 1.0.341: once a frame (reads first, then the move's writes) - not on every raw move
        if (mission && inMission && how === "move") {                // Mission Control: the small window follows the pointer
          const cur = pxRect(id, ss);
          { const k = heldScale(px, py); easeHeld(mcK, k ? Math.min(1, k / kHeld) : 1, () => { if (!ended && missionDrag && !frame) onMove(last); }); }   // over a desktop: as small as its windows there
          const d = { x: last.clientX - ss.left - gOff.x * mcK.k, y: last.clientY - ss.top - gOff.y * mcK.k, w: cur.w, h: cur.h };
          if (!missionDrag) { liftOn(id); el.setAttribute("data-ft-mc-held", ""); frames.get(id)?.setAttribute("data-ft-mc-held", "");   // no easing while held: it sticks to the pointer
          }
          missionDrag = { id, r: d, k: kHeld * mcK.k };
          mcIcons?.querySelector(`[data-id="${CSS.escape(String(id))}"]`)?.setAttribute("data-held", "");   // held: its app icon goes (back when let go)
          place(el, d, ss); placeFrame(id, el, d, ss); missionLook(id, el, { x: d.x, y: d.y, k: kHeld * mcK.k }, d);
          return;
        }
        const dx = last.clientX - sx, dy = last.clientY - sy;
        let L = s0.x, T = s0.y, R = s0.x + s0.w, B = s0.y + s0.h;
        if (how === "move") { L += dx; R += dx; T += dy; B += dy; }
        else {
          if (how.includes("l")) L = Math.max(MARGIN, Math.min(L + dx, R - MIN_W));
          if (how.includes("r")) R = Math.min(ss.width - MARGIN, Math.max(R + dx, L + MIN_W));
          if (how.includes("t")) T = Math.max(MARGIN, Math.min(T + dy, B - MIN_H));
          if (how.includes("b")) B = Math.min(ss.height - MARGIN, Math.max(B + dy, T + MIN_H));
        }
        let r = clampRect({ x: L, y: T, w: R - L, h: B - T }, ss);
        if (scaling) {                                              // like a picture: one factor for both sides
          const ch0 = Math.max(1, s0.h - tb);
          let kx = null, ky = null;
          if (how.includes("r")) kx = (s0.w + dx) / s0.w;
          if (how.includes("l")) kx = (s0.w - dx) / s0.w;
          if (how.includes("b")) ky = (ch0 + dy) / ch0;
          if (how.includes("t")) ky = (ch0 - dy) / ch0;
          let k = kx != null && ky != null ? (kx + ky) / 2 : (kx ?? ky);
          k = Math.min(Math.max(k, ZMIN / z0, MIN_W / s0.w, (MIN_H - tb) / ch0),
                       ZMAX / z0, (ss.width - 2 * MARGIN) / s0.w, (ss.height - 2 * MARGIN - tb) / ch0);
          let z = z0 * k;
          if (Math.abs(z - 1) < 0.03) { z = 1; k = 1 / z0; }           // snaps to normal
          const w = s0.w * k, h = tb + ch0 * k;
          const x = how.includes("l") ? s0.x + s0.w - w : how.includes("r") ? s0.x : s0.x + (s0.w - w) / 2;
          const y = how.includes("t") ? s0.y + s0.h - h : how.includes("b") ? s0.y : s0.y + (s0.h - h) / 2;
          r = clampRect({ x, y, w, h }, ss);
          if (z === 1) delete zoomOf[id]; else zoomOf[id] = z;
          webviewsOf(id).forEach(wv => setWebZoom(wv, z));
          if (label) label.textContent = Math.round(z * 100) + "%";
        }
        setPx(id, r, ss);
        if (how === "move" && !scaling) {                            // moving: one GPU translate from where it started -
          if (liveMove?.id !== id) { liveMove = { id, base: { ...s0 }, el }; place(el, s0, ss); placeFrame(id, el, s0, ss); el.style.setProperty("will-change", "translate"); }   // no layout, no repaint   // (1.0.403 perf: its own layer only while it moves - its shadow is not painted again each frame)
          const q = heldK ? { x: L, y: T } : r;                       // (small: right under the pointer, past the page area's edge too)
          const t = `${Math.round(q.x - liveMove.base.x)}px ${Math.round(q.y - liveMove.base.y)}px`;
          el.style.setProperty("translate", t, "important");
          frames.get(id)?.style.setProperty("translate", t, "important");
          if (wctlWin && el === wctlWin) wctlSyncFn?.();               // (1.0.380: its title bar with it)
        } else { endLiveMove(); place(el, r, ss); placeFrame(id, el, r, ss); }
        if (!inMission) floorHideLive();
      });
    };
    const onUp = ev => {
      if (ev.pointerId !== pid) return;
      cancelAnimationFrame(frame);
      if (last && ev.type === "pointerup") { px = ev.clientX; py = ev.clientY; }
      ended = true; mcK.end = true;
      const shrunk = heldK; heldK = 0;
      if (shrunk && how === "move" && floorDrag && ev.type === "pointerup" && !leaving) {   // into a page: from where it is seen, small
        const t = el.style.getPropertyValue("translate"), b = liveMove?.base;
        if (b) { const [tx, ty] = t.split(" ").map(parseFloat); el.__heldAt = { x: b.x + tx, y: b.y + (ty || 0), w: b.w, h: b.h }; }
      }
      endLiveMove();
      if (el.__heldAt) { const s2 = stackRect(), q = el.__heldAt; delete el.__heldAt; place(el, q, s2); placeFrame(id, el, q, s2); }
      else if (shrunk && !roomLook) pinLook(el, id, null, null, null, true);   // anywhere else: it grows back
      if (roomLook && !(shrunk && floorDrag)) {                                                // (dragged out of the room: its real size, where it shows)
        const L = roomLook, ss = stackRect(), r = pxRect(id, ss), px0 = r.x + L.gx, py0 = r.y + L.gy;   // the point held, now
        scaleNow(el, frames.get(id)); for (const e2 of [el, frames.get(id)]) { if (!e2) continue; for (const k of ["scale", "transform-origin", "clip-path", "border-radius"]) e2.style.removeProperty(k); e2.removeAttribute("data-vos-pinlook"); }
        const fin = clampRect({ x: px0 - L.gx * L.k, y: py0 - L.gy * L.k, w: L.w, h: L.h }, ss);
        setPx(id, fin, ss); place(el, fin, ss); placeFrame(id, el, fin, ss); roomLook = null;
      }
      clearTimeout(holdTimer);
      if (scaling) { breathOut(el); label?.remove(); }
      holdTimer = 0;
      shield.remove();
      removeEventListener("pointermove", onMove, true);
      removeEventListener("pointerup", onUp, true);
      removeEventListener("pointercancel", onUp, true);
      clearTimeout(zoneTimer); clearTimeout(deskTimer);
      const heldMD = missionDrag?.id === id ? missionDrag : null, wasHeld = !!heldMD; missionDrag = null;
      if (wasHeld) requestAnimationFrame(() => requestAnimationFrame(() => { el.removeAttribute("data-ft-mc-held"); frames.get(id)?.removeAttribute("data-ft-mc-held"); }));
      if (missionSkip === id) missionSkip = null;
      { const t = spArmed && spT && spSide && !leaving && ev.type === "pointerup" ? spT.w : null, side = spSide, pane = spT?.pane;
        splitOff(); spT = null;
        if (t) { liftOff(); persist(id); if (backToBento.delete(id)) bento.skip.delete(id); splitInto(id, t, side, pane); return; } }
      if (how === "move" && floorDrag) { if (ev.type === "pointerup" && !leaving && floorDropOn(id, el, home || s0)) return; floorDrag?.bt?.removeAttribute("data-drop"); floorDrag = null; }   // (beta) let go on a floor's number
      if (how === "move") floorPeekEnd(400);
      setTimeout(floorHide, 60); setTimeout(floorHide, 420);        // (beta) moved off the floors panel: it comes back
      if (!(inMission && deskOver)) liftOff();                        // (over a desktop: it flies into it first)
      if (deskDrop) {                                               // the desktops panel is open
        const card = deskOver; deskOver?.removeAttribute("data-drop");
        ntrace("drop", { card: card ? (card.classList.contains("vos-ws-more") ? "new" : card.dataset.ws) : null, type: ev.type, inMission });
        const strip = wsStrip, list = strip?.__list || [];
        const keep = inMission && card && !card.classList.contains("vos-ws-more");   // Mission Control stays open
        if (!keep && (!inMission || card || !moved)) closeWsStrip();
        if (card?.classList.contains("vos-ws-more") && ev.type === "pointerup") {   // New: a desktop made for it, and you go there with it
          liftOff();
          persist(id);
          if (backToBento.delete(id)) bento.skip.delete(id);
          return toNewDeskNow(id, list);
        }
        if (card && ev.type === "pointerup") {
          persist(id);
          if (backToBento.delete(id)) bento.skip.delete(id);
          const ws = card.dataset.ws ? (list.find(w => String(w.id) === card.dataset.ws)?.id ?? null) : null;
          if (keep) {                                                 // its mini window goes to that desktop
            const mini = strip.querySelector(`.vos-ws-win[data-tab="${CSS.escape(String(id))}"]`);
            card.querySelector(".vos-ws-empty")?.remove();
            if (mini) card.querySelector(".vos-ws-mini")?.appendChild(mini);
            return flyInto(id, el, card, heldMD, () => { liftOff(); toDesk(id, ws); });
          }
          return toDeskAndGo(id, ws);                                // dragged up to the desktops (not from the desktops button): you go with it
        }
        if (inMission) {
          if (wasHeld) { missionGlide(); queueRender(); } return; }   // let go elsewhere: it glides back
      }
      { const f0 = ev.type === "pointerup" && leaving && !deskDrop && !inMission ? fling(ev) : null;   // a corner flick past the edge: still a pin
        if (isPinFlick(f0)) { leaving = false; dragOutCancel(); } }
      if (leaving) {                                                // let go outside: to the Vivaldi window under it
        const target = dragOutEnd(ev.screenX, ev.screenY, ev.type === "pointerup");
        if (ev.type === "pointerup") { if (shown) snapPreview(null); persist(id); return toOtherWindow(id, ev.screenX, ev.screenY, target); }
      }
      { const c = pinAt;
        const sl = pinSl; slotShow(null);
        if (c && ev.type === "pointerup" && floating.has(id) && !pip.includes(id)) { pinAt = null; persist(id); pinInto(id, c, sl); return; }   // pinned there, between the others
        if (c) pinShow(null); }
      if (how !== "move" && moved && ev.type === "pointerup") { const m = pinMem.get(id); if (m) { delete m.w; delete m.h; } }   // resized: its remembered pinned size goes (its corner and place stay)
      let snap = ev.type === "pointerup" ? (shown || (!deskDrop && !leaving && !inMission ? fling(ev) : null)) : null;   // (thrown: the same snap)
      if (isPinFlick(snap)) {                                         // flicked to a corner / to the pinned apps: pinned there (it flies in)
        const sl = flickSlot(snap, id, ev.clientY, el);
        if (frac0) frac[id] = frac0;                                 // unpinned later: back where it was before the flick
        if (shown) snapPreview(null);
        persist(id); pinInto(id, sl.corner, sl);
        return;
      }
      if (shown) snapPreview(null, null, !!snap);
      persist(id);
      const toBento = backToBento.delete(id);
      if (toBento) bento.skip.delete(id);                           // Bento takes it back now
      if (snap === "full") act("zoom", pageOf(id));                // full screen (the green button's way)
      else if (snap) snapBento(id, snap);
      else if (toBento) bTransition(() => render());               // let go elsewhere: it glides into its Bento slot
    };
    // pointer events: mouse, touch and pen move/resize the same way
    addEventListener("pointermove", onMove, true);
    addEventListener("pointerup", onUp, true);
    addEventListener("pointercancel", onUp, true);
  }

  /* TO ANOTHER VIVALDI WINDOW: drag a floating window past the edge of this one and let
     go over another Vivaldi window - its tab(s) move there and it floats where you let go;
     let go over the empty desktop - a new Vivaldi window opens there with it */
  const DROP_KEY = "vosWindowDrop";
  const isOutside = ev => ev.clientX < 0 || ev.clientY < 0 || ev.clientX > innerWidth || ev.clientY > innerHeight;
  /* while a window is dragged out, the Vivaldi windows talk (they share this channel):
     this one tells where it is held, with a snapshot of the page; the window under the
     pointer draws it there, live, and answers "here" - so it is dropped where you see it */
  const dragCh = typeof BroadcastChannel === "function" ? new BroadcastChannel("vos-window-drag") : null;
  const myWin = () => window.vivaldiWindowId;
  let dragOut = null;                                   // { id, ox, oy, over, overAt }
  let dragHeld = null;                                  // where the last window dragged out was held
  function hint(text) {
    let h = document.getElementById("vos-leave-hint");
    if (!text) { h?.remove(); return; }
    if (!h) { h = document.createElement("div"); h.id = "vos-leave-hint"; (browserEl() || document.body).appendChild(h); }
    h.textContent = text;
  }
  async function dragOutStart(id, el, ev) {
    const r = el.getBoundingClientRect();
    dragOut = { id, ox: ev.clientX - r.left, oy: ev.clientY - r.top, over: null, overAt: 0 };
    const tab = await new Promise(res => chrome.tabs.get(tabIdOf(id), t => { void chrome.runtime.lastError; res(t); }));
    const img = "";                                     // (the other window shows its app icon)
    if (!dragOut || dragOut.id !== id) return;
    dragCh?.postMessage({ type: "start", from: myWin(), w: r.width, h: r.height, ox: dragOut.ox, oy: dragOut.oy,
                          title: tab?.title || "", url: tab?.url || "", img });
    hint("Release to open it in a new window");
  }
  function dragOutMove(sx, sy) {
    if (!dragOut) return;
    dragCh?.postMessage({ type: "move", from: myWin(), sx, sy });
    if (dragOut.over && Date.now() - dragOut.overAt > 400) dragOut.over = null;
    hint(dragOut.over ? "" : "Release to open it in a new window");
  }
  function dragOutCancel() { if (!dragOut) return; dragCh?.postMessage({ type: "end", from: myWin() }); dragOut = null; hint(""); }
  function dragOutEnd(sx, sy, drop) {                    // -> the window that said it is under the pointer
    if (!dragOut) return null;
    const to = dragOut.over && Date.now() - dragOut.overAt < 600 ? dragOut.over : null;
    dragHeld = { ox: dragOut.ox, oy: dragOut.oy };
    dragCh?.postMessage({ type: "end", from: myWin(), drop });
    dragOut = null; hint("");
    return to;
  }
  // the other side: draw the window being dragged in, where the pointer is
  let ghost = null, landGhost = null;
  function ghostGone(g = landGhost) {                // the icon of a window dropped here: gone as the window shows (a quick fade)
    if (!g || g.__gone) return;
    g.__gone = true; if (landGhost === g) landGhost = null;
    g.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(0.8)" }], { duration: 140, easing: "ease-in", fill: "forwards" }).finished.catch(() => {}).then(() => g.remove()) && setTimeout(() => g.remove(), 2500);
    setTimeout(() => g.remove(), 400);
  }
  if (dragCh) dragCh.onmessage = ({ data: m }) => {
    if (!m || m.from === myWin()) return;
    if (m.to != null) {                                   // an answer to my own drag
      if (m.to === myWin() && dragOut && m.type === "over") { dragOut.over = m.win; dragOut.overAt = Date.now(); }
      return;
    }
    if (m.type === "start") {
      ghost?.el.remove();
      const g = document.createElement("div");
      g.className = "vos-drag-ghost vos-drag-icon";                // its app icon, under the pointer
      g.style.display = "none";
      const im = document.createElement("img"); im.alt = ""; im.src = favicon(m.url || ""); g.appendChild(im);
      (browserEl() || document.body).appendChild(g);
      ghost = { el: g, ox: 32, oy: 32, from: m.from };
    } else if (m.type === "move" && ghost) {
      const top = window.screenY + (window.outerHeight - window.innerHeight);
      const lx = m.sx - window.screenX, ly = m.sy - top;
      const inside = lx >= 0 && ly >= 0 && lx <= innerWidth && ly <= innerHeight;
      ghost.el.style.display = inside ? "" : "none";
      if (inside) {
        ghost.el.style.left = (lx - ghost.ox) + "px"; ghost.el.style.top = (ly - ghost.oy) + "px";
        dragCh.postMessage({ type: "over", from: myWin(), to: ghost.from, win: myWin() });
      }
    } else if (m.type === "end" && ghost) {
      const g = ghost.el; ghost = null;
      if (m.drop && g.style.display !== "none") { landGhost = g; setTimeout(() => ghostGone(g), 700); }   // until the window itself arrives (no longer)
      else g.remove();
    }
  };
  async function toOtherWindow(id, sx, sy, toWin) {
    const page = pageOf(id);
    const ids = (groupFloat.has(id) && page ? membersOf(page) : [id]).map(tabIdOf).filter(Boolean);
    if (!ids.length) return;
    const tabs = (await Promise.all(ids.map(t => new Promise(r => chrome.tabs.get(t, x => { void chrome.runtime.lastError; r(x); })))))
      .filter(Boolean);
    if (!tabs.length) return;
    const urls = tabs.map(t => t.url || t.pendingUrl);
    const me = await new Promise(r => chrome.windows.getCurrent(w => r(w)));
    const all = await new Promise(r => chrome.windows.getAll({ windowTypes: ["normal"] }, w => r(w || [])));
    const target = (toWin != null && all.find(w => w.id === toWin && w.id !== me?.id)) ||
      all.find(w => w.id !== me?.id && w.state !== "minimized" && !w.incognito === !me?.incognito &&
        sx >= w.left && sx <= w.left + w.width && sy >= w.top && sy <= w.top + w.height);
    const r = pxRect(id), w0 = Math.round(r.w), h0 = Math.round(r.h);
    const held = dragHeld || { ox: w0 / 2, oy: 14 };
    // the other window opens it where it was seen (it reads this when the new tab appears)
    vstore.set(DROP_KEY, { urls, sx, sy, w: w0, h: h0, ox: held.ox, oy: held.oy, t: Date.now() });
    // Vivaldi itself opens it there, as a new tab of the desktop that window shows - the
    // reliable way (moving a live tab between windows confuses its workspaces); the page reloads
    const closeOld = () => chrome.tabs.remove(tabs.map(t => t.id), () => void chrome.runtime.lastError);
    if (target) {                                                   // moved, as it is, onto the desktop that window shows
      const tws = vivActiveWs(target.id);
      const split = ids.length > 1 ? (tileMeta.get(String(id))?.layout || (page && rootOf(page)?.querySelector(".mosaic-split.-column, [class*='column']") ? "column" : "row")) : null;   // a split: it stays one there
      let tree = null;                                                // its layout, by tab (the other window numbers its panes itself)
      if (split) try {
        await syncTiling();
        const g = splitOfTab.get(String(ids[0])), t = g ? await treeOf(g, ids.map(String)) : null;
        const tabAt = new Map(ids.map(x => [tileMeta.get(String(x))?.index, String(x)]));
        const conv = n => typeof n === "number" ? (tabAt.has(n) ? tabAt.get(n) : null) : (n ? { ...n, first: conv(n.first), second: conv(n.second) } : null);
        const tt = t ? conv(t) : null, ok = n => typeof n === "string" || (!!n && typeof n === "object" && ok(n.first) && ok(n.second));
        if (tt && ok(tt)) tree = tt;
      } catch (e) {}
      // 1.0.483: AS IT WAS - every setting of the window and of each of its apps goes with it (the window it leaves forgets
      // them as their tabs go): each app's look, page size, title bar, never-sleep, hidden panes, the app in front, its scale
      const props = {};
      for (const x of ids.map(String)) props[x] = { dk: lookWins.get(x), pz: pageZoom[x], bare: bareWins.has(x) || undefined,
        wa: keepAwake.has(x) || undefined, hid: (ids.length > 1 && paneMin.has(x)) || undefined };
      const win = { z: zoomOf[id], nt: noTitle.has(id), front: splitFocus.get(id) || activePage()?.dataset.id };
      vstore.set(DROP_KEY, { urls, ids: ids.map(String), split, tree, props, win, sx, sy, w: w0, h: h0, ox: held.ox, oy: held.oy, t: Date.now() });
      const cur = curWs();
      const left = await handOver(ids.map(String), cur);              // this window stays on its desktop
      const moved = await new Promise(res => {
        try {
          vivaldi.tabsPrivate.move({ tabIds: ids.map(Number), target: "last", tweaks: ["do-not-reparent"], windowId: target.id, workspaceId: tws == null ? "window" : tws },
            () => res(!chrome.runtime.lastError));
        } catch (e) { res(false); }
      });
      if (moved) {
        if (left === "empty" && cur != null && !sameWs(vivActiveWs(), cur)) emptySwitch(cur);
        chrome.windows.update(target.id, { focused: true }, () => void chrome.runtime.lastError);
        chrome.tabs.update(Number(ids[0]), { active: true }, () => void chrome.runtime.lastError);
        return;
      }
    }
    if (target) {                                                   // (could not move: opened there instead)
      let n = 0;
      for (const [i, url] of urls.entries())
        chrome.tabs.create({ windowId: target.id, url, active: i === 0 }, () => { void chrome.runtime.lastError; if (++n === urls.length) closeOld(); });
      chrome.windows.update(target.id, { focused: true }, () => void chrome.runtime.lastError);
    } else {                                                        // the empty desktop: a new Vivaldi window there
      const W = Math.max(w0 + 80, 900), H = Math.max(h0 + 120, 640);
      chrome.windows.create({ url: urls, left: Math.round(sx - W / 2), top: Math.max(0, Math.round(sy - 40)), width: W, height: H, focused: true },
        () => { void chrome.runtime.lastError; closeOld(); });
    }
  }
  /* a new tab opened here for a window dropped from another Vivaldi window: it floats
     where it was let go */
  function droppedHere(tab) {
    const url = tab.pendingUrl || tab.url || "";
    if (!/^https?:/i.test(url)) return;
    vstore.get(DROP_KEY).then(d => {
      if (!d || Date.now() - d.t > 8000 || !d.urls?.includes(url)) return;
      chrome.windows.getCurrent(me => {
        if (!me || tab.windowId !== me.id) return;
        const ss = stackRect(), id = String(tab.id);
        const lx = d.sx - window.screenX - ss.left, ly = d.sy - window.screenY - (window.outerHeight - window.innerHeight) - ss.top;
        setPx(id, clampRect({ x: lx - (d.ox ?? d.w / 2), y: Math.max(0, ly - (d.oy ?? 14)), w: d.w, h: d.h }, ss), ss);
        if (floating.has(id)) persist(id);
        queueRender();
      });
    });
  }
  // 1.0.483: a window from another Vivaldi window takes back every setting it had there (w: the window here)
  function dropProps(d, w) {
    if (!d?.props) return;
    const hide = [];
    for (const [x, p] of Object.entries(d.props)) {
      if (p.dk === "light" || p.dk === "dark") lookWins.set(x, p.dk);
      if (p.pz > 0) pageZoom[x] = p.pz;
      if (p.bare) bareWins.add(x); if (p.wa) keepAwake.add(x);
      if (p.hid) hide.push(x);
    }
    if (d.win?.z > 0 && Math.abs(d.win.z - 1) > 0.01) zoomOf[w] = d.win.z;
    if (d.win?.nt) noTitle.add(w);
    const ids = Object.keys(d.props);
    for (const x of ids) { lookSync(x); persist(x); }
    syncZooms();
    if (hide.length && hide.length < ids.length) setTimeout(() => { if (pageOf(hide[0])) paneHide(hide, "under"); }, 300);
    const front = d.win?.front;
    if (front && ids.includes(front) && !hide.includes(front)) { if (ids.length > 1) splitFocus.set(w, front); setTimeout(() => { if (pageOf(front)) activate(front); }, hide.length ? 700 : 100); }
    queueRender();
  }
  /* a tab arriving from another Vivaldi window: it floats where it was let go */
  function arrived(tabId, info) {
    chrome.windows.getCurrent(me => {
      if (!me || info.newWindowId !== me.id) return;
      const id = String(tabId);
      vstore.get(DROP_KEY).then(d => {
        const ours = d && Date.now() - d.t < 8000 && d.ids?.includes(id);
        if (ours && d.split && d.ids.length > 1) {                    // a split window: one window here, its first tab holds it
          if (id !== d.ids[0]) return;                                // the other panes are in it (never windows of their own)
          const ss = stackRect();
          const lx = d.sx - window.screenX - ss.left, ly = d.sy - window.screenY - (window.outerHeight - window.innerHeight) - ss.top;
          setPx(id, clampRect({ x: lx - (d.ox ?? d.w / 2), y: Math.max(0, ly - (d.oy ?? 14)), w: d.w, h: d.h }, ss), ss);
          groupFloat.add(id); floatNow(id, pageOf(id) || null); raise(id); queueRender();
          requestAnimationFrame(() => ghostGone());
          const t0 = Date.now(), order = d.tree ? tabLeaves(d.tree) : d.ids;
          const again = async () => {                                 // Vivaldi let go of the split on the way: split again, in the same order - then its own layout
            if (!d.ids.every(x => pageOf(x))) { if (Date.now() - t0 < 5000) setTimeout(again, 150); return; }
            if (isTiled(pageOf(id)) && rootOf(pageOf(id)) === rootOf(pageOf(d.ids[1]))) { if (d.tree) await layOutTabs(d.tree); dropProps(d, id); queueRender(); return; }
            const api = vivTile(); if (!api) return;
            try {
              const nums = order.map(Number), list = api.store.getPages(await winId())?.filter?.(pg => nums.includes(pg.id))?.sortBy?.(pg => nums.indexOf(pg.id));
              if (list && list.size === nums.length) {
                dropInfo = { target: id, dragged: null, src: id, kind: "window", t: Date.now() };
                await api.tile(list, d.split);
                setTimeout(() => (d.tree ? layOutTabs(d.tree) : Promise.resolve()).then(() => { dropProps(d, id); queueRender(); }), 500);
                queueRender();
              }
            } catch (e) { LOG("split moved", e); }
          };
          setTimeout(again, 400);
          return;
        }
        floatOnLoad.add(id); floatOnLoadAt.set(id, Date.now()); siteReady.add(id);
        if (ours) {
          const ss = stackRect();
          const lx = d.sx - window.screenX - ss.left, ly = d.sy - window.screenY - (window.outerHeight - window.innerHeight) - ss.top;
          setPx(id, clampRect({ x: lx - (d.ox ?? d.w / 2), y: Math.max(0, ly - (d.oy ?? 14)), w: d.w, h: d.h }, ss), ss);
        }
        floatNow(id, pageOf(id) || null); raise(id); queueRender();
        if (ours) dropProps(d, id);
        requestAnimationFrame(() => ghostGone());
      });
    });
  }

  /* SHAKE: a window shaken left-right while you drag it (4 quick turns) */
  /* SHAKE a window: every other window of this desktop is pinned, shared out over the four corners (front ones first) */
  function shakeWindows(id) {                       // shaken: the others pinned - shaken again (only pins left): every pin back to a window
    const normal = [...floating].some(w => w !== id && !pip.includes(w) && !minimized.has(w) && !awayWs(w) && !offFloor(w) && w !== cover);   // (this floor's)   // (1.0.405: a split window too - pinned like any window)
    { const q = perf.shakes[perf.shakes.length - 1]; if (q) q.did = normal ? "pin" : "unpin"; }
    if (normal) return pinOthers(id);                               // (1.0.269: normal windows beside pinned ones: those are pinned too)
    const live = pip.filter(p => p !== id && !awayWs(p) && !minimized.has(p) && !offFloor(p));
    if (!live.length) return;
    glideMark(SPR_GROW.duration + 150);
    flip(live.map(p => targetOf(pageOf(p))), () => zoomsAfter(() => { for (const p of live) { pipOff(p); persist(p); } raise(id); render(); }));   // (they glide back at their real size - a small page blown up looked blurred; the one held stays on top - their zooms after it)
  }
  /* 1.0.562: SHAKE TO MINIMIZE: the others go where Minimize puts them (the first page, or their tabs), together; shaken again
     with none of them left here, the ones a shake put away come back, in their places and order */
  const shaken = new Set();
  function shakeAside(id) {
    const mine = w => w !== id && floating.has(w) && !awayWs(w) && !!targetOf(pageOf(w)), away = w => minimized.has(w) || offFloor(w);
    for (const w of [...shaken]) if (!floating.has(w) || !awayWs(w) && !away(w)) shaken.delete(w);   // (closed, or brought back by hand)
    const byZ = L => L.sort((a, b) => zOrder.indexOf(a) - zOrder.indexOf(b)), k = deskKey();
    const out = byZ([...floating].filter(w => mine(w) && !away(w) && !pip.includes(w) && w !== cover)), back = out.length ? [] : byZ([...shaken].filter(w => mine(w) && away(w)));
    { const q = perf.shakes[perf.shakes.length - 1]; if (q) q.did = out.length ? "min" : back.length ? "back" : ""; }
    if (out.length) {
      for (const w of out) shaken.add(w);
      if (org.min !== "tab" && floorsOn !== false && orgReady && orgUi) {
        orgPeek(1300); render(); const was = orgLeave(out);
        for (const w of out) toFloor(w, slotsFor(k)[1]);
        raise(id); render(); orgFlyOut(out, was, 1); return;
      }
      const L = out.filter(w => !busy.has(w)); for (const w of L) busy.add(w);
      Promise.all(L.map(w => animateOut(targetOf(pageOf(w)), "minimize", w))).then(fades => {
        for (const w of L) if (floating.has(w)) { tabImpact(w); minimized.add(w); minKind.set(w, "float"); persist(w); }
        render(); setTimeout(() => fades.forEach(f => f?.cancel()), 450);
      }).finally(() => { for (const w of L) busy.delete(w); });
      return;
    }
    if (!back.length) return;
    const pg = back.filter(w => !minimized.has(w)), tb = back.filter(w => minimized.has(w)), from = new Map();
    for (const w of pg) { const i = slotOf(floorOf.get(w) || 0); from.set(i, [...(from.get(i) || []), w]); }
    if (pg.length) { orgPeek(1300); render(); }
    const fly = [...from].map(([i, ids]) => [ids, orgFrom(ids, i)]);
    for (const w of pg) toFloor(w, slotsFor(k)[0]);
    for (const w of tb) { minimized.delete(w); minKind.delete(w); if (offFloor(w)) toFloor(w, slotsFor(k)[0]); persist(w); }
    for (const w of back) { raise(w); shaken.delete(w); }
    raise(id); render();
    for (const [ids, f] of fly) orgFlyIn(ids, f);
    for (const w of tb) animateIn(targetOf(pageOf(w)), w);
  }
  function pinOthers(id) {
    const C = ["tl", "tr", "bl", "br"];
    const others = [...floating].filter(w => w !== id && !pip.includes(w) && !minimized.has(w) && !awayWs(w) && !offFloor(w) && w !== cover)
      .sort((a, b) => zOrder.indexOf(b) - zOrder.indexOf(a));
    if (!others.length) return;
    const els = others.map(w => targetOf(pageOf(w))), sizes = els.map(e => e ? { width: e.offsetWidth, height: e.offsetHeight } : null);
    // each to the corner it had last time (then its place there too); one never pinned: the corner nearest to it, while
    // that corner has room (so they still share the four corners) - a shake never shuffles them
    const ss = stackRect(), cap = Math.ceil(others.length / 4), used = { tl: 0, tr: 0, bl: 0, br: 0 }, to = new Map();
    for (const w of others) { const c = pinMem.get(w)?.c; if (/^[tb][lr]$/.test(c || "")) { to.set(w, c); used[c]++; } }
    for (const w of others) {
      if (to.has(w)) continue;
      const r = pxRect(w, ss), cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      const near = C.slice().sort((a, b) => Math.hypot((a[1] === "l" ? 0 : ss.width) - cx, (a[0] === "t" ? 0 : ss.height) - cy) - Math.hypot((b[1] === "l" ? 0 : ss.width) - cx, (b[0] === "t" ? 0 : ss.height) - cy));
      const c = near.find(k => used[k] < cap) || near[0]; to.set(w, c); used[c]++;
    }
    // all of them in ONE glide (one measure, one draw), at their pinned size from the start: what you see gliding is what
    // lands (1.0.405: a scaled glide showed the old big layout shrunk, then each page re-laid out at its pinned size once
    // landed - it looked like a second, different size); light shadows meanwhile (glideMark)
    glideMark(SPR_GROW.duration + 150);
    flip([...els, ...pip.map(p => targetOf(pageOf(p)))].filter(Boolean), () => zoomsAfter(() => {
      others.forEach((w, i) => { if (els[i] && sizes[i]) { try { pinNow(w, els[i], to.get(w), null, sizes[i]); } catch (e) { perf.errs.push("pinNow: " + (e?.message || e)); } } });
      raise(id); render();
    }));
    { const q = perf.shakes[perf.shakes.length - 1], n = () => pip.filter(p => !awayWs(p)).length;   // (QA: how many it pinned, and whether they stayed)
      if (q) { q.others = others.length; q.els = els.filter(Boolean).length; q.pinsNow = n(); setTimeout(() => { q.pins1s = n(); }, 1000); } }
  }
  /* 1.0.403: each swing measured from its FAR END (it was measured from where the last count fell - up to 27px short of the
     turn, so a quick short swing back was lost: "sometimes it does not shake"); 3 turns in 0.85s (was 4 in 0.8s - too quick
     for a finger, a slower hand or a big window). Still 28px each way. Simulated: every shake from 250ms to 700ms a swing
     pair counts; slow back-and-forth placing (900ms+) and a drag with jitter never do */
  /* 1.0.405: quicker to answer - a brisk shake (two quick swings back and forth, each under 0.38 s) counts at its 2nd turn,
     a slower one still at 3 turns in 0.85 s. A long slow drag then one wiggle never counts (its swing was not quick).
     Once shaken, the same shake going on never counts again (it undid itself: pinned, then back): the next one only after
     the hand rests 0.4 s - still holding the window (shake, rest, shake: pinned, back, pinned...). muteTill: a hold that
     goes on from a shake that just counted (a pinned app shaken: it became a window, still held) */
  function shaker(muteTill = 0) {
    let dir = 0, peak = null, turns = [], mute = muteTill, mark = 0, quick = 0;
    return (x, t) => {
      if (peak == null) { peak = x; return false; }
      if (dir && t - mark > 450) { dir = 0; peak = x; quick = 0; turns = []; }   // a pause (or a long plain move): the next shake starts fresh - as quick to count as the first
      const d = Math.sign(x - peak);
      if (!d) return false;
      if (!dir) { if (Math.abs(x - peak) >= 28) { dir = d; peak = x; mark = t; } return false; }   // the first swing under way
      if (d === dir) { peak = x; return false; }                    // still going the same way: the far end moves on with it
      if (Math.abs(x - peak) < 28) return false;                    // a small step back: not a swing yet
      dir = d; peak = x;                                            // turned
      quick = t - mark < 380 ? quick + 1 : 0; mark = t;             // (quick swings in a row)
      if (t < mute) { mute = t + 400; return false; }               // (still the shake that already counted)
      turns.push(t);
      turns = turns.filter(u => t - u < 850);
      if (turns.length >= 3 || (turns.length >= 2 && quick >= 2)) { turns = []; quick = 0; mute = t + 400; return true; }
      return false;
    };
  }

  /* the snap preview: a frosted rounded area where the window will go */
  const SNAP_HOLD = 200;
  /* which snap zone the pointer is in: AT the top edge of the desktop, or on the tab bar
     above it (full screen); AT the left / right edge (that half) */
  function snapZone(x, y) {
    const r = stack() ? stackRect() : null;                           // (1.0.341: the kept size - no layout read per move)
    if (!r) return null;
    if (y <= r.top + 1) return "full";                               // at the top edge, or on the tab bar above it
    if (x <= r.left + 1 || x <= 1) return "left";                    // at the left edge
    if (x >= r.right - 2 || x >= innerWidth - 2) return "right";     // at the right edge
    return null;
  }
  let snapEl = null;
  const SPLIT_HOLD = 1200;                           // (held still this long over a window: the split shows - a little longer, never by chance)
  /* the window under the pointer that a held window can split with (one page, on this desktop) */
  function splitTargetAt(id, x, y) {
    if (focusSet.size) return null;                                  // focus mode: no splits (windows only move)
    for (const w of [...zOrder].reverse()) {
      if (w === id || !floating.has(w) || minimized.has(w) || awayWs(w) || offFloor(w) || pip.includes(w) || w === cover) continue;
      const h = hitBox(w), pg = h.pg, t = h.t;                       // 1.0.404 perf: kept boxes (hitBox), not a query and a read per window per frame
      if (!t) continue;
      const r = h.r;
      if (!(x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)) continue;
      if (isTiled(pg)) {                                             // a split: beside the pane under the pointer
        const pane = hitPanes(h).find(q => inRect(x, y, q.r));
        return pane ? { w, r: pane.r, pane: pane.p.dataset.id } : null;
      }
      return { w, r };
    }
    return null;
  }
  let splitEl = null;
  function splitPreview(w, x, y, fromEl, overEl, rect) {                    // rect: one pane of it (a split re-arranged)                          // the half of window w the held one takes; null: gone
    if (w == null) {
      const old = splitEl; splitEl = null;
      old?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: "ease-in", fill: "forwards" }).finished.catch(() => {}).then(() => old.remove()) && setTimeout(() => old.remove(), 2500);
      return null;
    }
    const t = targetOf(pageOf(w)), host = stack();
    if ((!t && !rect) || !host) return null;
    const r = rect || t.getBoundingClientRect(), ss = stackRect();
    const fx = (x - r.left) / Math.max(1, r.width), fy = (y - r.top) / Math.max(1, r.height);
    const side = [["left", fx], ["right", 1 - fx], ["top", fy], ["bottom", 1 - fy]].sort((a, b) => a[1] - b[1])[0][0];
    const G = 6, hw = r.width / 2, hh = r.height / 2;
    const p = side === "left" ? { x: r.left, y: r.top, w: hw, h: r.height } : side === "right" ? { x: r.left + hw, y: r.top, w: hw, h: r.height }
            : side === "top" ? { x: r.left, y: r.top, w: r.width, h: hh } : { x: r.left, y: r.top + hh, w: r.width, h: hh };
    const z = overEl ? (Number(getComputedStyle(overEl).zIndex) || 100) + 1 : (Number(fromEl && getComputedStyle(fromEl).zIndex) || 100) - 1;   // 1.0.401 perf: read before the preview is added (no forced style)
    const born = !splitEl;
    if (born) { splitEl = document.createElement("div"); splitEl.className = "ft-snap-preview vos-split-preview"; host.appendChild(splitEl); }
    splitEl.style.zIndex = String(z);                                 // over the window it splits, under the one you hold
    splitEl.dataset.side = side;
    Object.assign(splitEl.style, { left: (p.x - ss.left + G) + "px", top: (p.y - ss.top + G) + "px", width: Math.max(0, p.w - 2 * G) + "px", height: Math.max(0, p.h - 2 * G) + "px" });
    if (born) splitEl.animate([{ opacity: 0, transform: "scale(0.94)" }, { opacity: 1, transform: "none" }], { duration: 150, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" });   // 1.0.401 perf: x0.75 (was 200)
    return side;
  }
  /* Vivaldi's own split (its "tile these tabs"): window src goes beside window target, on that
     side; the target window holds the split and keeps its place (as a tab dropped on it) */
  let tileApi = null, tileApiMiss = 0;
  function vivTile() {
    if (tileApi) return tileApi;
    if (tileApiMiss && performance.now() - tileApiMiss < 10000) return null;   // 1.0.405 perf: not found - looked for again in 10s (each look reads every module's source; a tab dragged over a window asks on every dragover)
    tileApiMiss = performance.now();
    try {
      let host = null;
      try { host = chrome.extension?.getBackgroundPage?.(); } catch (e) {}
      const ch = (host || self).webpackChunkgapp_browser_react || self.webpackChunkgapp_browser_react;
      if (!ch?.push) { tileApiMiss = 0; return null; }               // (not loaded yet: nothing was read - asked again next time)
      let req = null, tile = null, store = null, setLayout = null, addTo = null, flux = null, moveIn = null;
      ch.push([["vos-tile-" + Date.now()], {}, r => { req = r; }]);
      for (const mid of Object.keys(req?.m || {})) {
        let src = "";
        try { src = Function.prototype.toString.call(req.m[mid]); } catch (e) { continue; }
        const wantTile = !tile && src.includes('"TILE_SET_LAYOUT"') && src.includes("randomUUID");
        const wantStore = !store && /getPageInWindow\([a-z],[a-z]\)\{/.test(src);
        const wantFlux = !flux && src.length < 3000 && src.includes("reorderRegistrations");   // Vivaldi's own dispatcher (its actions)
        if (!wantTile && !wantStore && !wantFlux) continue;
        let ex; try { ex = req(mid); } catch (e) { continue; }
        for (const k of Object.keys(ex || {})) {
          let v; try { v = ex[k]; } catch (e) { continue; }
          if (wantTile && typeof v === "function") { let fs = ""; try { fs = Function.prototype.toString.call(v); } catch (e) {} if (fs.includes("randomUUID") && fs.includes("tiling:")) tile = v; if (fs.includes('actionType:"TILE_SET_LAYOUT"')) setLayout = v; if (fs.includes('"PAGE_TILE_ADD_PAGES"')) addTo = v; if (fs.includes('"PAGE_TILE_RETILE"')) moveIn = v; }
          if (wantStore && v && typeof v.getPageInWindow === "function" && typeof v.getPages === "function") store = v;
          if (wantFlux && v && typeof v.dispatch === "function" && typeof v.register === "function") flux = v;
        }
        if (tile && store && setLayout && addTo && flux && moveIn) break;
      }
      if (tile && store) tileApi = { tile, store, setLayout, addTo, moveIn, dispatch: flux ? a => flux.dispatch(a) : null };
    } catch (e) { LOG("tile: Vivaldi's split not found", e); }
    return tileApi;
  }
  /* CLOSE THE APP FROM THE KEYBOARD: Vivaldi's own "Close Tab" (Cmd+W on a Mac, Ctrl+W on Windows - or whatever key it
     has) closes the app in front as its red button does: a floating window - a split window whole, all its panes -,
     with its closing animation. Anything else (a full-screen page, the Launchpad): Vivaldi's own close, as always. */
  let closeCmdPatched = false;
  function closeAppNow() {
    closeAppNow.n = (closeAppNow.n || 0) + 1;                       // (how often Vivaldi's close came here)
    const ap = activePage(), id = ap?.dataset.id;
    if (!ap || isStart(ap) || lpOn() || mission) return false;
    const w = winOf(id);
    if (!w || !floating.has(w) || minimized.has(w) || awayWs(w)) return false;
    const pg = pageOf(w); if (!pg) return false;
    act("close", pg);
    return true;
  }
  window.vosCloseApp = closeAppNow;
  setTimeout(() => {
    const mac = /Mac/i.test(navigator.platform || ""), M = mac ? "meta+" : "ctrl+";
    prefGet("vivaldi.actions").then(acts => {
      if (!acts) return;
      let j = JSON.stringify(acts);
      if (!mac && /"meta\+/.test(j)) j = j.replace(/"meta\+/g, '"ctrl+').replace(/\+meta\+/g, "+ctrl+");
      const all = JSON.parse(j), o = Array.isArray(all) ? all[0] : all;
      let changed = j !== JSON.stringify(acts);
      /* 1.0.239: zoom in with the "=" key too, and with Shift + "=" (the "+" on most keyboards) - Vivaldi names that key "="
         even with Shift held, so "Ctrl + +" alone never matched it */
      if (o && typeof o === "object") {
        const z = o.COMMAND_MAIN_ZOOM_IN || (o.COMMAND_MAIN_ZOOM_IN = { shortcuts: [M + "+", "0", "numpad0", "+"] });
        if (!Array.isArray(z.shortcuts)) z.shortcuts = [];
        for (const k of [M + "=", M + "shift+="]) if (!z.shortcuts.includes(k)) { z.shortcuts.push(k); changed = true; }
      }
      if (changed) prefSet("vivaldi.actions", all);
    }).catch(() => {});
  }, 5000);
  function patchCloseCmd(tries = 0) {
    if (closeCmdPatched && zoomInCmd) return;
    try {
      let host = null; try { host = chrome.extension?.getBackgroundPage?.(); } catch (e) {}
      const ch = (host || self).webpackChunkgapp_browser_react || self.webpackChunkgapp_browser_react;
      let req = null;
      if (ch?.push) ch.push([["vos-close-" + Date.now()], {}, r => { req = r; }]);
      for (const mid of Object.keys(req?.m || {})) {
        let src = ""; try { src = Function.prototype.toString.call(req.m[mid]); } catch (e) { continue; }
        if (!src.includes('name:"COMMAND_CLOSE_TAB"') && !src.includes('name:"COMMAND_MAIN_ZOOM_IN"')) continue;
        let ex; try { ex = req(mid); } catch (e) { continue; }
        for (const k of Object.keys(ex || {})) {
          let v; try { v = ex[k]; } catch (e) { continue; }
          if (Array.isArray(v) && !zoomInCmd) zoomInCmd = v.find(x => x?.name === "COMMAND_MAIN_ZOOM_IN" && typeof x.action === "function") || null;
          const c = Array.isArray(v) ? v.find(x => x?.name === "COMMAND_CLOSE_TAB") : null;
          if (!c || typeof c.action !== "function" || c.__vosOrig) continue;
          const orig = c.action;
          c.__vosOrig = orig;
          c.action = function (...a) { try { if (closeAppNow()) return; } catch (e) {} return orig.apply(this, a); };
          closeCmdPatched = true;
        }
        if (closeCmdPatched && zoomInCmd) return;
      }
    } catch (e) { LOG("close shortcut", e); }
    if (tries < 10) setTimeout(() => patchCloseCmd(tries + 1), 1500);
  }
  setTimeout(patchCloseCmd, 1500);
  /* 1.0.240: zoom in from the keyboard on every layout - Ctrl (Cmd) with "=", Shift + "=" ("+") or the keypad's "+". A key
     pressed in a page reaches Vivaldi as a name its engine makes; on some keyboards that name for "=" / "+" matches no
     shortcut, so nothing happens (Ctrl + "-" works). Heard here too: if the page's zoom has not changed a moment later,
     Vivaldi's own Zoom In runs (where the key already works, it is not done twice) */
  let zoomInCmd = null;
  try {
    vivaldi.tabsPrivate.onKeyboardShortcut.addListener((winId, combo, rep) => {
      const k = String(combo || "").toLowerCase().replace(/\s+/g, "");
      if (!/^(ctrl|meta)\+(shift\+)?(=|\+|plus|equal|add|numpadadd|numpad\+)$/.test(k) || !zoomInCmd) return;
      chrome.tabs.query({ active: true, currentWindow: true }, ([t]) => {
        if (!t) return;
        chrome.tabs.getZoom(t.id, z0 => {
          if (chrome.runtime.lastError) return;
          setTimeout(() => chrome.tabs.getZoom(t.id, z1 => {
            if (chrome.runtime.lastError || Math.abs(z1 - z0) > 0.001) return;   // Vivaldi zoomed it: done
            try { zoomInCmd.action({ windowId: winId }); } catch (e) { LOG("zoom in", e); }
          }), 180);
        });
      });
    });
  } catch (e) { LOG("zoom keys", e); }
  /* a split re-arranged from inside: pane `id` goes to `side` of pane `to` - left / right: the panes side by side,
     top / bottom: one above the other (three or more: one row / one column, in the new order) */
  const tabLeaves = (n, out = []) => { if (typeof n === "string") out.push(n); else if (n) { tabLeaves(n.first, out); tabLeaves(n.second, out); } return out; };
  async function layOutTabs(tabTree, tries = 0) {
    const api = vivTile(); if (!api?.setLayout) return false;
    try {
      await syncTiling();
      const leaves = tabLeaves(tabTree), g = splitOfTab.get(leaves[0]);
      if (!g || !leaves.every(t => splitOfTab.get(t) === g) || [...splitOfTab].filter(([, v]) => v === g).length !== leaves.length) {
        if (tries < 12) setTimeout(() => layOutTabs(tabTree, tries + 1), 250);   // (not all in one split yet)
        return false;
      }
      await Promise.all(leaves.map((tid, i) => new Promise(res => {   // each pane's number follows its place
        if (tileMeta.get(tid)?.index === i) return res();
        chrome.tabs.get(Number(tid), t => {
          void chrome.runtime.lastError;
          let x = {}; try { x = JSON.parse(t?.vivExtData || "{}") || {}; } catch (e) {}
          if (!x.tiling) return res();
          x.tiling = { ...x.tiling, index: i };
          chrome.tabs.update(Number(tid), { vivExtData: JSON.stringify(x) }, () => { void chrome.runtime.lastError; tileMeta.set(tid, { ...(tileMeta.get(tid) || {}), index: i }); res(); });
        });
      })));
      const conv = n => typeof n === "string" ? leaves.indexOf(n) : { ...n, first: conv(n.first), second: conv(n.second) };
      const tree = conv(tabTree);
      api.setLayout(await winId(), tree, g);
      tileTrees = { ...tileTrees, [g]: tree }; setTimeout(readTiling, 600);
      return true;
    } catch (e) { LOG("layout moved", e); return false; }
  }
  async function rearrange(win, id, to, side, full) {
    const api = vivTile();
    if (!api) return false;
    try {
      await syncTiling();                                            // (each pane's place in the split as it is now)
      const g = splitOfTab.get(String(id)), ix = tileMeta.get(String(id))?.index, iy = tileMeta.get(String(to))?.index;
      const tree = g ? await treeOf(g, [...splitOfTab].filter(([k, v]) => v === g).map(([k]) => k)) : null;
      if (tree && api.setLayout && ix != null && iy != null && splitOfTab.get(String(to)) === g) {
        const cut = n => {                                           // the pane out of its place (its neighbour takes the room)
          if (typeof n === "number") return n === ix ? null : n;
          const a = cut(n.first), b = cut(n.second);
          return a == null ? b : b == null ? a : { ...n, first: a, second: b };
        };
        const into = n => typeof n === "number"                       // the other pane split in two: the dropped one on that side
          ? (n === iy ? { direction: side === "left" || side === "right" ? "row" : "column", first: side === "left" || side === "top" ? ix : iy, second: side === "left" || side === "top" ? iy : ix, splitPercentage: 50 } : n)
          : { ...n, first: into(n.first), second: into(n.second) };
        let next = into(cut(tree));
        if (!full) dropInfo = { target: String(win), dragged: String(id), src: String(win), kind: "window", t: Date.now() };
        // Vivaldi lays panes of one direction out in their tabs' order: each pane's number follows where it now is
        const order = leavesOf(next), byIdx = new Map([...splitOfTab].filter(([k, v]) => v === g).map(([k]) => [tileMeta.get(k)?.index, k]));
        const renum = n => typeof n === "number" ? order.indexOf(n) : { ...n, first: renum(n.first), second: renum(n.second) };
        await Promise.all(order.map((oldIdx, newIdx) => new Promise(res => {
          const tid = byIdx.get(oldIdx);
          if (tid == null || oldIdx === newIdx) return res();
          chrome.tabs.get(Number(tid), t => {
            void chrome.runtime.lastError;
            let x = {}; try { x = JSON.parse(t?.vivExtData || "{}") || {}; } catch (e) {}
            if (!x.tiling) return res();
            x.tiling = { ...x.tiling, index: newIdx };
            chrome.tabs.update(Number(tid), { vivExtData: JSON.stringify(x) }, () => { void chrome.runtime.lastError; tileMeta.set(String(tid), { ...(tileMeta.get(String(tid)) || {}), index: newIdx }); res(); });
          });
        })));
        next = renum(next);
        api.setLayout(await winId(), next, g);
        tileTrees = { ...tileTrees, [g]: next }; setTimeout(readTiling, 600);
        activate(id); queueRender();
        return true;
      }
      if (api.moveIn) {                                              // (no tree known: Vivaldi's own move)
        const wid = await winId(), all = api.store.getPages(wid);
        const P = x => all?.find?.(pg => pg.id === Number(x)), pg = P(id), ref = P(to), g = pg?.vivExtData?.tiling?.id;
        if (pg && ref && g && ref.vivExtData?.tiling?.id === g) {
          if (!full) dropInfo = { target: String(win), dragged: String(id), src: String(win), kind: "window", t: Date.now() };
          await api.moveIn(g, pg, ref, side);
          setTimeout(readTiling, 500);
          activate(id); queueRender();
          return true;
        }
      }
      return false;                                                  // (never a flat re-split: the layout stays as it is)
    } catch (e) { LOG("rearrange", e); dropInfo = null; render(); return false; }
  }
  async function splitInto(src, target, side, pane, full) {   // full (1.0.434): a full-screen app's split - it stays full screen, no window
    const api = vivTile();
    if (!api) { LOG("tile: Vivaldi's split not found"); render(); return false; }
    const land = await splitCover(src, target);                       // 1.0.440: no blank panes while Vivaldi draws them anew
    try {
      const wid = await winId(), all = api.store.getPages(wid);
      const tp = pageOf(target), refId = pane || (isTiled(tp) ? (splitFocus.get(String(target)) || target) : null);
      if (refId && isTiled(pageOf(refId)) && api.addTo) {
        await syncTiling();
        const ref = all?.find?.(pg => pg.id === Number(refId)), g = ref?.vivExtData?.tiling?.id;
        const adds = all?.filter?.(pg => pg.id === Number(src));
        if (!ref || !g || !adds?.size) { render(); return false; }
        if (!full) { dropInfo = { target: String(target), dragged: String(src), src: String(src), kind: "window", t: Date.now() };   // the split window keeps its place
          lastOver = { id: String(target), t: Date.now() }; raise(target); }
        render(); land?.();
        await api.addTo(g, adds, ref, side);                          // Vivaldi's own add: beside that pane, nested as Vivaldi does it
        setTimeout(readTiling, 400);
        queueRender();
        return true;
      }
      const order = side === "left" || side === "top" ? [Number(src), Number(target)] : [Number(target), Number(src)];
      const list = all?.filter?.(pg => order.includes(pg.id))?.sortBy?.(pg => order.indexOf(pg.id));
      if (!list || list.size !== 2) { render(); return false; }
      if (!full) { dropInfo = { target: String(target), dragged: String(src), src: String(src), kind: "window", t: Date.now() };   // the target keeps its place
        lastOver = { id: String(target), t: Date.now() }; raise(target); }
        render(); land?.();
      await api.tile(list, side === "left" || side === "right" ? "row" : "column");
      queueRender();
      return true;
    } catch (e) { LOG("tile", e); dropInfo = null; render(); return false; }
  }
  function snapPreview(zone, fromEl, taken) {
    const host = stack();
    if (!zone) {
      const old = snapEl; snapEl = null;
      if (!old) return;
      if (taken) { old.remove(); return; }                          // the window takes its place now
      old.animate([{ opacity: 1 }, { opacity: 0, transform: "scale(0.96)" }], { duration: 120, easing: "ease-in", fill: "forwards" })   /* 1.0.401 perf: x0.75 (was 160) */
        .finished.catch(() => {}).then(() => old.remove()) && setTimeout(() => old.remove(), 2500);
      return;
    }
    if (!host) return;
    const ss = stackRect(), a = bArea(ss), half = Math.round((a.w - BGAP) / 2);
    const room = zone === "full" && !bento.on && pinsLive(fromEl?.dataset?.ftFloat);   // (pinned apps here: the room beside them - a window's corners)
    const r = zone === "full" ? (room ? bArea(ss, true) : { x: 0, y: 0, w: ss.width, h: ss.height })
            : zone === "left" ? { x: a.x, y: a.y, w: half, h: a.h } : { x: a.x + a.w - half, y: a.y, w: half, h: a.h };
    const z = Number(fromEl && getComputedStyle(fromEl).zIndex) || 100, f = fromEl?.getBoundingClientRect();   // 1.0.401 perf: both read before the preview is added (no forced layout)
    const el = document.createElement("div");
    el.className = "ft-snap-preview";
    el.dataset.zone = room ? "room" : zone;
    el.style.zIndex = String(z - 1);                                   // just behind the window you hold
    Object.assign(el.style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px" });
    host.appendChild(el);
    if (f) {                                                         // grows out of the window, to its place
      const sx = f.width / r.w, sy = f.height / r.h;
      const tx = f.left - ss.left - r.x, ty = f.top - ss.top - r.y;
      el.animate([{ transform: `translate(${tx}px, ${ty}px) scale(${sx}, ${sy})`, opacity: 0.4 }, { transform: "none", opacity: 1 }],
                 { duration: 225, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" });   // 1.0.401 perf: x0.75 (was 300)
    }
    snapEl = el;
  }
  /* a window snapped to a side: Bento, this window on that half, the others beside it */
  function snapBento(id, side) {
    bento.memo.delete(id);                                          // a new place was chosen: not back to the old one
    const area = bArea();
    const others = bMembers().filter(m => m !== id);
    let rest = bento.on && bento.root ? bRemove(bento.root, id) : null;
    if (others.length && !rest) rest = bActivate(others.map(bLeaf), area);
    const me = bLeaf(id);
    const next = rest ? (side === "left" ? bSplit("h", 0.5, me, rest) : bSplit("h", 0.5, rest, me)) : me;
    if (!bFits(next, area)) { bentoToggle(true); return; }            // no room for halves: plain Bento
    bTransition(() => {
      if (!bento.on) {
        bento.on = true; bento.pre = {}; bento.skip = new Set(); bento.shape = ""; bento.undo = []; bento.redo = [];
        for (const f of floating) if (frac[f]) bento.pre[f] = { ...frac[f] };
        bentoOn[bento.ws || deskKey()] = true; vstore.set(BENTO_KEY, JSON.stringify(bentoOn));
      } else if (bento.root) bPush(bento.root);
      bento.root = next;
      render();
    });
    bentoButton();
  }
  const backToBento = new Set();                     // windows dragged out of full screen with Bento on
  /* a full-screen page: drag its top edge down and it floats again, under the pointer */
  function ensureMaxGrab() {
    const host = stack();
    if (!host || host.querySelector(":scope > .ft-max-grab")) return;
    const g = document.createElement("div");
    g.className = "ft-max-grab";
    g.title = "Drag down to float";
    host.appendChild(g);
  }
  function startMaxDrag(e, minDist = 3) {
    const page = activePage(), id = page?.dataset.id;
    const split = isTiled(page) && !winOf(id);                        // a split full screen: the whole split floats (its layout as it is)
    if (!id || floating.has(id) || (isTiled(page) && !split) || isStart(page)) return;
    e.preventDefault(); e.stopPropagation();
    const pid = e.pointerId, x0 = e.clientX, y0 = e.clientY;
    const move = ev => {
      if (ev.pointerId !== pid || Math.hypot(ev.clientX - x0, ev.clientY - y0) < minDist) return;   // floats right away (1.0.402: a finger from the top edge, after 12px)
      end();
      maxFloatAt(id, page, split, ev.clientX, ev.clientY);
      const el = targetOf(pageOf(id));
      if (el?.hasAttribute("data-ft-float")) startGesture(ev, el, "move");
    };
    const end = () => {
      removeEventListener("pointermove", move, true);
      removeEventListener("pointerup", end, true);
      removeEventListener("pointercancel", end, true);
    };
    addEventListener("pointermove", move, true);
    addEventListener("pointerup", end, true);
    addEventListener("pointercancel", end, true);
  }
  /* a full screen app floated right under the pointer (its last size, or 62% x 72%) - its top just under the pointer */
  function maxFloatAt(id, page, split, cx, cy) {
    const ss = stackRect(), old = frac[id] ? pxRect(id, ss) : null;
    const w = Math.min(old?.w || Math.round(ss.width * 0.62), ss.width - 2 * MARGIN);
    const h = Math.min(old?.h || Math.round(ss.height * 0.72), ss.height - 2 * MARGIN);
    const px = cx - ss.left, py = cy - ss.top;
    setPx(id, clampRect({ x: px - w / 2, y: Math.max(MARGIN, py - 14), w, h }, ss), ss);
    if (bento.on) { bento.skip.add(id); backToBento.add(id); }      // under the pointer, not in a Bento slot, while held
    if (split) { for (const [a, ids] of groupMemory) if (ids.has(id)) groupMemory.delete(a); groupFloat.add(id); }
    floatNow(id, page);
    render();
  }

  /* ================= WORKSPACES: a slide strip of mini desktops =================
     The Workspaces button opens a strip under the tab bar (like macOS Mission
     Control's Spaces): each workspace is a card with a miniature of its desktop -
     the wallpaper and its windows where they are - and its name. Click one to go
     there (Vivaldi's own list does the switch, unseen). "Manage" opens Vivaldi's list. */
  let wsStrip = null, wsPass = false;
  const WS_BTN = "#tabs-tabbar-container .workspace-popup, #browser .tabbar-workspace-button";
  const prefGet = path => new Promise(res => {
    try {
      const r = vivaldi.prefs.get(path, v => res(v?.value ?? v));
      if (r && typeof r.then === "function") r.then(v => res(v?.value ?? v), () => res(null));
    } catch (e) { res(null); }
  });
  const favicon = url => `chrome://favicon2/?size=32&scaleFactor=2x&pageUrl=${encodeURIComponent(url)}&allowGoogleServerFallback=0`;
  const wsErr = (what, e) => { LOG("workspaces: " + what + " failed", e); vstore.set("vosWsErr", JSON.stringify({ what, e: String(e).slice(0, 200), t: Date.now() })); };
  function editableName(nm, sp) {
    nm.title = "Click to rename";
    const start = () => {
      if (nm.parentElement?.querySelector(".vos-ws-input")) return;
      const inp = document.createElement("input");
      inp.className = "vos-ws-input"; inp.type = "text"; inp.value = sp.name; inp.spellcheck = false;
      inp.style.width = Math.max(60, nm.offsetWidth + 24) + "px";
      nm.replaceWith(inp); inp.focus(); inp.select();
      let over = false;
      const done = save => {
        if (over) return; over = true;
        const v = inp.value.trim();
        if (save && v && v !== sp.name) {
          const api = vivWs();
          try { api?.setName(sp.id, v); if (api) sp.name = v; } catch (e) { wsErr("rename", e); }
        }
        nm.textContent = sp.name;
        inp.replaceWith(nm);
      };
      inp.addEventListener("keydown", ev => {
        ev.stopPropagation();
        if (ev.key === "Enter") { ev.preventDefault(); done(true); }
        else if (ev.key === "Escape") { ev.preventDefault(); done(false); }
      });
      for (const t of ["pointerdown", "click", "dblclick"]) inp.addEventListener(t, ev => ev.stopPropagation());
      inp.addEventListener("blur", () => done(true));
    };
    nm.addEventListener("click", ev => { ev.stopPropagation(); ev.preventDefault(); start(); });
    nm.addEventListener("pointerdown", ev => ev.stopPropagation());
    return start;
  }
  /* a window to another desktop (workspace): Vivaldi's own move; it leaves this one */
  const sameWs = (a, b) => (a == null && b == null) || String(a) === String(b);
  /* Vivaldi goes along with the active tab when it moves: another one of this desktop becomes
     active first (or its desktop page), so you stay here until you choose to go */
  async function handOver(ids, cur) {
    try {
      const stillActive = async () => (await tabsQuery({ currentWindow: true })).some(t => ids.includes(String(t.id)) && t.active);
      const settle = async () => { for (let k = 0; k < 10; k++) { if (!(await stillActive())) return true; await new Promise(r => setTimeout(r, 40)); } return false; };
      if (!(await stillActive())) return;
      const tabs = await tabsQuery({ currentWindow: true });
      const here = t => !ids.includes(String(t.id)) && sameWs(wsOfTab.get(String(t.id)), cur) && sameWs(extOf(t)?.workspaceId ?? null, cur);   // Vivaldi agrees it is here
      const zs = [...zOrder].reverse().filter(o => !ids.includes(o) && floating.has(o) && !minimized.has(o));
      const cands = [...new Set([...zs.map(o => tabs.find(t => String(t.id) === o)).filter(t => t && here(t)), ...tabs.filter(here)])].slice(0, 3);
      for (const t of cands) {                                       // the next window here comes to the front - checked, not assumed
        await new Promise(r => chrome.tabs.update(t.id, { active: true }, () => { void chrome.runtime.lastError; r(); }));
        const ok = await settle();
        ntrace("handOver", { to: t.id, ok });
        if (ok) return;
      }
      await new Promise(r => chrome.tabs.create({ url: "chrome://vivaldi-webui/startpage", active: true }, t => { void chrome.runtime.lastError; if (t) handStart.add(String(t.id)); r(); }));
      ntrace("handOver", { to: "start", ok: await settle() });       // nothing else here: its Launchpad page (no empty desktops)
    } catch (e) { wsErr("hand over", e); }
  }
  async function arrivedAt(ids, ws, ms) {             // Vivaldi says every one of these tabs is on that desktop
    const t1 = Date.now();
    while (Date.now() - t1 < ms) {
      const tabs = await tabsQuery({ currentWindow: true });
      const mine = tabs.filter(t => ids.includes(String(t.id)));
      if (mine.length && mine.every(t => sameWs(extOf(t)?.workspaceId ?? null, ws))) return true;
      await new Promise(r => setTimeout(r, 70));
    }
    return false;
  }
  /* 1.0.240: a window dragged up to the desktops and let go on one: it goes there and you go with it, swiping (from the
     desktops button you stay where you are - toDesk alone) */
  async function toDeskAndGo(id, ws) {
    const key = String(id), pg = pageOf(key), list = (await prefGet("vivaldi.workspaces.list")) || [];
    const ids = [...new Set([key, ...(pg && isTiled(pg) && groupFloat.has(key) ? membersOf(pg) : [])])];
    const from = curWs();
    await toDesk(id, ws);
    if (sameWs(from, ws) || !(await arrivedAt(ids, ws, 1500))) return;
    const at = w => list.findIndex(x => sameWs(x.id, w)), name = list.find(w => sameWs(w.id, ws))?.name || "Desktop";
    swipeTo({ id: ws, name, keep: ids, go: async () => {
      if (!sameWs(vivActiveWs(), ws)) await switchWs({ id: ws, name }, list);
      chrome.tabs.update(Number(key), { active: true }, () => void chrome.runtime.lastError);
      raise(winOf(key) || key);
    } }, list, at(ws) >= at(from) ? 1 : -1);
  }
  async function toDesk(id, ws) {
    { const w = winOf(String(id)) || String(id); if (cover === w) cover = null; }   // to another desktop: held small stays held small, same corner and size
    const key = String(id), cur = curWs();
    const pg = pageOf(key);                                          // every page of the window (a split has several)
    const ids = [...new Set([key, ...(pg && isTiled(pg) && groupFloat.has(key) ? membersOf(pg) : [])])];
    const left = await handOver(ids, cur);
    ntrace("toDesk", { ids, ws, cur, left, act: (await tabsQuery({ currentWindow: true })).find(t => t.active)?.id });
    pend(ids, ws);
    queueRender();                                                   // gone from this desktop at once
    await tpMove(ids, ws);
    if (left === "empty" && cur != null && !sameWs(vivActiveWs(), cur)) await emptySwitch(cur);   // Vivaldi went along with it: back, to the empty desktop
    setTimeout(() => {                                               // did it arrive? (kept for a look if not)
      chrome.tabs.query({ currentWindow: true }, tabs => {
        void chrome.runtime.lastError;
        const got = (tabs || []).filter(t => ids.includes(String(t.id))).map(t => extOf(t)?.workspaceId ?? null);
        const ok = got.length && got.every(g => sameWs(g, ws));
        vstore.set("vosMoveDiag", JSON.stringify({ ws, ids, got, ok, t: Date.now() }));
        if (!ok) { LOG("move to desktop did not stick", ws, got); tpMove(ids, ws).then(readTiling); }   // once more
      });
    }, 900);
    if (mission) missionGlide();                                     // the windows left close up, gliding
    queueRender();
  }
  /* drag a mini window onto another desktop: its tab goes there (Vivaldi's own move) */
  function wsWindowDrag(row, list) {
    row.addEventListener("pointerdown", ev => {
      const win = ev.target.closest(".vos-ws-win[data-tab]");
      if (!win || ev.button !== 0) return;
      ev.stopImmediatePropagation();                                 // not a reorder of the desktop (the row's other listener)
      const from = win.closest(".vos-ws-card"), pid = ev.pointerId, sx = ev.clientX, sy = ev.clientY;
      let ghost = null, over = null;
      const move = e => {
        if (e.pointerId !== pid) return;
        if (!ghost && Math.hypot(e.clientX - sx, e.clientY - sy) < 5) return;
        if (!ghost) {
          const r = win.getBoundingClientRect();
          ghost = win.cloneNode(true); ghost.classList.add("vos-ws-winghost");
          Object.assign(ghost.style, { position: "fixed", left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px", margin: 0 });
          ghost.__ox = sx - r.left; ghost.__oy = sy - r.top;
          (browserEl() || document.body).appendChild(ghost);
          win.style.opacity = "0.3";
        }
        ghost.style.left = (e.clientX - ghost.__ox) + "px"; ghost.style.top = (e.clientY - ghost.__oy) + "px";
        const card = document.elementsFromPoint(e.clientX, e.clientY).find(n => n.classList?.contains("vos-ws-card") && !n.classList.contains("vos-ws-more"));   // New takes no windows
        const target = card && card !== from ? card : null;
        if (target !== over) { over?.removeAttribute("data-drop"); over = target; over?.setAttribute("data-drop", ""); }
      };
      const up = e => {
        if (e.pointerId !== pid) return;
        removeEventListener("pointermove", move, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true);
        if (!ghost) return;                                          // a click on the mini window: the desktop's own click
        from.__dragged = true;
        ghost.remove(); win.style.opacity = "";
        over?.removeAttribute("data-drop");
        if (!over || e.type !== "pointerup") return;
        const ws = over.dataset.ws ? (list.find(w => String(w.id) === over.dataset.ws)?.id ?? null) : null;   // Default: the window's own
        over.querySelector(".vos-ws-mini")?.appendChild(win);          // show it there right away
        toDesk(win.dataset.tab, ws);
      };
      addEventListener("pointermove", move, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
    });
  }
  /* right-click a desktop: Rename, Delete (Vivaldi's own; it closes that desktop's tabs, so
     the first click asks, the second deletes) */
  /* the nearest desktop of this window: the one before it, else the one after (as the panel shows them) */
  function deskNear(sp, list) {
    const shown = list.filter(w => wsStrip?.querySelector(`.vos-ws-card[data-ws="${CSS.escape(String(w.id))}"]`));
    const at = shown.findIndex(w => String(w.id) === String(sp.id));
    return at > 0 ? shown[at - 1] : shown[at + 1];
  }
  /* delete a desktop: its windows go to the nearest desktop (keep) or close with it; its Launchpad page goes */
  async function deskDelete(sp, list, keep) {
    const api = vivWs(), near = deskNear(sp, list);
    if (!api?.removeWorkspace || !near) return;
    lastDelete = Date.now();
    try {
      const wid = await winId();
      const now = await tabsQuery({ currentWindow: true });            // its tabs as they are now
      const its = now.filter(t => !t.pinned && !isStartUrl(t) && sameWs(extOf(t)?.workspaceId ?? null, sp.id)).map(t => String(t.id));
      if (keep && its.length) {                                      // its windows go to the nearest desktop - checked
        await tpMove(its, near.id);
        if (!(await arrivedAt(its, near.id, 2000))) { wsErr("delete", "its windows did not move - not deleted"); return; }
      }
      if (sameWs(curWs(), sp.id)) {                                  // on it now: go to that desktop first
        await switchWs({ id: near.id, name: near.name }, list);
        await new Promise(r => setTimeout(r, 250));
      }
      const wasOpen = !!wsStrip;
      await api.removeWorkspace(wid, sp.id);
      lastDelete = Date.now(); deskInfo = null;
      if (!wasOpen || !wsStrip) return;                               // the panel stays open (even if it was redrawn meanwhile): the card goes
      const card = wsStrip.querySelector(`.vos-ws-card[data-ws="${CSS.escape(String(sp.id))}"]`);
      if (card) await card.animate([{ opacity: card.style.opacity || 1, transform: "none" }, { opacity: 0, transform: "scale(0.85)" }], { duration: 120, easing: "ease-in", fill: "forwards" }).finished.catch(() => {});   // 1.0.401 perf: x0.75 (was 160)
      for (let i = 0; i < 20 && ((await prefGet("vivaldi.workspaces.list")) || []).some(w => sameWs(w.id, sp.id)); i++) await new Promise(r => setTimeout(r, 50));
      for (let i = 0; i < 20 && wsOpening; i++) await new Promise(r => setTimeout(r, 50));   // a redraw under way: after it
      if (!wsStrip || wsOpening) return;
      wsOpening = true;
      try { await openWsStripNow({ refresh: true }); } finally { wsOpening = false; }
    } catch (e) { wsErr("delete", e); }
  }
  let wsMenuEl = null;
  const closeWsMenu = () => { wsMenuEl?.remove(); wsMenuEl = null; orgUi?.removeAttribute("data-menu"); };
  function wsMenu(sp, card, x, y, tabs, list) {
    closeWsMenu();
    const m = document.createElement("div");
    m.className = "lp-menu vos-vars vos-ws-menu";
    const add = (label, svg, fn, cls) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "lp-menu-item" + (cls ? " " + cls : "");
      b.innerHTML = `<svg class="lp-mi-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${svg}</svg><span class="lp-mi-text"></span>`;   // one thin line weight
      b.querySelector(".lp-mi-text").textContent = label;
      b.addEventListener("click", ev => { ev.stopPropagation(); fn(b); });
      m.appendChild(b); return b;
    };
    add("Rename", '<path d="M4 20l1.2-4.2L16.5 4.5a2 2 0 0 1 2.8 0l.2.2a2 2 0 0 1 0 2.8L8.2 18.8z"/><path d="M14 7l3 3"/>',
        () => { closeWsMenu(); card.querySelector(".vos-ws-name")?.__edit?.(); });
    const ids = (tabs || []).filter(t => !t.pinned && !isStartUrl(t) && wsOfTab.has(String(t.id)) && sameWs(extOf(t)?.workspaceId ?? null, sp.id)).map(t => t.id);   // its windows, as Vivaldi has them (its Launchpad page is not one)
    const n = ids.length;
    const BIN = '<path d="M4.5 7h15M10 4h4M6.5 7l.9 12a2 2 0 0 0 2 1.8h5.2a2 2 0 0 0 2-1.8l.9-12M10 11v6M14 11v6"/>';
    const near = deskNear(sp, list);
    const doDelete = keep => { closeWsMenu(); deskDelete(sp, list, keep); };
    if (near) {                                                      // the last desktop of a window stays
      add(n ? "Delete, keep windows" : "Delete", BIN, () => doDelete(true));
      if (n) add(`Delete and close ${n} window${n === 1 ? "" : "s"}`, BIN, () => doDelete(false), "lp-danger");
    }
    m.addEventListener("pointerdown", ev => ev.stopPropagation());
    m.addEventListener("contextmenu", ev => { ev.preventDefault(); ev.stopPropagation(); });
    (browserEl() || document.body).appendChild(m);
    m.style.left = Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8)) + "px";
    m.style.top = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8)) + "px";
    wsMenuEl = m;
    setTimeout(() => addEventListener("pointerdown", ev => { if (!m.contains(ev.target)) closeWsMenu(); }, { capture: true, once: true }));
  }
  /* 1.0.405: A WINDOW'S MENU IN MISSION CONTROL - Sleep Now / Keep Awake (App Sleep), Hide / Show Title Bar (a pinned app:
     its app icon beside it too). Kept with the window (persist) */
  async function mcWinMenu(id, x, y) {
    let desks = [], list = [];
    try { if ((await vstore.get("vosDesktopsOff")) !== "1") { list = (await prefGet("vivaldi.workspaces.list")) || []; const own = await myDesks(list, await tabsQuery({ currentWindow: true }), curWs()); desks = list.filter(w => own.has(String(w.id))); } } catch (e) {}
    if (!floating.has(id) || awayWs(id)) return;
    closeWsMenu();
    const m = document.createElement("div");
    m.className = "lp-menu vos-vars vos-ws-menu";
    const add = (label, svg, fn, on) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "lp-menu-item" + (on ? " lp-menu-on" : "");
      b.innerHTML = `<svg class="lp-mi-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${svg}</svg><span class="lp-mi-text"></span>`;
      b.querySelector(".lp-mi-text").textContent = label;
      b.addEventListener("click", ev => { ev.stopPropagation(); closeWsMenu(); fn(); });
      m.appendChild(b); return b;
    };
    const head = document.createElement("div"); head.className = "lp-menu-head";
    head.textContent = (titles.get(groupFloat.has(id) ? (splitFocus.get(id) || id) : id) || "Window").slice(0, 40); m.appendChild(head);
    const MOON = '<path d="M19.5 14.2A7.5 7.5 0 1 1 9.8 4.5a6 6 0 0 0 9.7 9.7z"/>';
    const SUN = '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>';
    const BAR = '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M3.5 9h17"/>';
    const BARE = '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/>';
    const tabsOf = () => { const vs = vSplit(id); return vs ? vs.pages.map(p => p.dataset.id) : groupFloat.has(id) ? membersOf(pageOf(id)) : [id]; };
    const awake = keepAwake.has(id), bare = bareWins.has(id), pinned = pip.includes(id);
    add("Sleep Now", MOON, () => {                                   // its page(s) let go now (not the tab you are on: the browser keeps that one)
      for (const t of tabsOf()) try { chrome.tabs.discard(Number(t), () => void chrome.runtime.lastError); } catch (e) {}
    });
    add("Keep Awake", SUN, () => { awake ? keepAwake.delete(id) : keepAwake.add(id); persist(id); }, awake);
    add(bare ? (pinned ? "Show App Icon" : "Show Title Bar") : (pinned ? "Hide App Icon" : "Hide Title Bar"), bare ? BAR : BARE,
        () => { bare ? bareWins.delete(id) : bareWins.add(id); persist(id); render(); });
    if (!pinned && floorsOn !== false) {                              // its page
      const k = deskKey(), at = slotOf(floorOf.get(id) || 0), n = pageCount(k), go = i => { if (i === at || !i && !at) return; if (mission) { missionGlide(); toFloor(id, slotsFor(k)[i]); } else pageSend(id, i); };
      window.vosNested?.(m, "Move to Page", [["Desktop", () => go(0), !at], ...Array.from({ length: n }, (_, x) => ["Page " + (x + 1), () => go(x + 1), at === x + 1]), ...(n < 3 ? ["-", ["New Page", () => { const i = pageAdd(k); if (i) go(i); }]] : [])], closeWsMenu);
    }
    if (desks.length) {                                              // 1.0.544: its desktop (you stay where you are)
      const cur = curWs(), moved = () => { if (wsStrip) openWsStripNow({ refresh: true }); };
      window.vosNested?.(m, "Move to Desktop", [...desks.map((w, i) => [w.name || "Desktop " + (i + 1), async () => { if (sameWs(w.id, cur)) return; if (mission) missionGlide(); await toDesk(id, w.id); moved(); }, sameWs(w.id, cur)]),
        "-", ["New Desktop", async () => { if (wsStrip) closeWsStrip(); await toNewDeskNow(id, list); }]], closeWsMenu);
    }
    m.addEventListener("pointerdown", ev => ev.stopPropagation());
    m.addEventListener("contextmenu", ev => { ev.preventDefault(); ev.stopPropagation(); });
    (browserEl() || document.body).appendChild(m);
    m.style.left = Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8)) + "px";
    m.style.top = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8)) + "px";
    wsMenuEl = m;
    setTimeout(() => { const out = ev => { if (m.isConnected && m.contains(ev.target)) return; removeEventListener("pointerdown", out, true); if (wsMenuEl === m) closeWsMenu(); }; addEventListener("pointerdown", out, true);
      const bye = ev => { if (m.isConnected && (ev.type === "keydown" ? ev.key !== "Escape" : m.contains(ev.target))) return; for (const t of ["keydown", "focusin", "blur"]) removeEventListener(t, bye, true); if (wsMenuEl === m) { if (ev.type === "keydown") { ev.preventDefault(); ev.stopPropagation(); } closeWsMenu(); } };
      for (const t of ["keydown", "focusin", "blur"]) addEventListener(t, bye, true); });   // (Esc, a click in a page or another app: it goes)   (a click on an item that opens a menu beside it keeps it)
  }
  /* drag a desktop sideways to put it elsewhere (any desktop; New stays last) */
  function wsReorder(row, list) {
    row.addEventListener("pointerdown", ev => {
      const card = ev.target.closest(".vos-ws-card[data-ws]");
      if (!card || ev.button !== 0 || ev.target.closest(".vos-ws-name, .vos-ws-input")) return;
      const cards = [...row.querySelectorAll(".vos-ws-card[data-ws]")];
      if (cards.length < 2) return;
      const rects = cards.map(c => c.getBoundingClientRect()), from = cards.indexOf(card);
      const step = rects[1].left - rects[0].left;
      const sx = ev.clientX, pid = ev.pointerId;
      let on = false, to = from;
      const move = e => {
        if (e.pointerId !== pid) return;
        const dx = e.clientX - sx;
        if (!on && Math.abs(dx) < 6) return;
        if (!on) { on = true; card.classList.add("vos-ws-dragging"); }
        card.style.transform = `translateX(${dx}px) scale(1.04)`;
        const c = rects[from].left + rects[from].width / 2 + dx;
        to = rects.reduce((best, r, i) => Math.abs(r.left + r.width / 2 - c) < Math.abs(rects[best].left + rects[best].width / 2 - c) ? i : best, from);
        cards.forEach((o, i) => {
          if (o === card) return;
          const shift = from < to && i > from && i <= to ? -step : from > to && i >= to && i < from ? step : 0;
          o.style.transform = shift ? `translateX(${shift}px)` : "";
        });
      };
      const up = e => {
        if (e.pointerId !== pid) return;
        removeEventListener("pointermove", move, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true);
        cards.forEach(o => { o.style.transform = ""; });
        card.classList.remove("vos-ws-dragging");
        if (!on) return;
        card.__dragged = true;                                       // the click that follows is not a switch
        if (to === from || e.type !== "pointerup") return;
        const ids = cards.map(c => c.dataset.ws);
        ids.splice(to, 0, ids.splice(from, 1)[0]);
        const byId = new Map(list.map(w => [String(w.id), w.id]));
        const shown = new Set(ids), next = ids[Symbol.iterator]();        // other windows' desktops keep their places
        const all = list.map(w => String(w.id)).map(i => shown.has(i) ? next.next().value : i);
        try { vivWs()?.setOrder(all.map(i => byId.get(i))); deskInfo = null; } catch (e2) { LOG("workspaces: reorder failed", e2); }
        const others = cards.filter(o => o !== card);                // show the new order right away
        row.insertBefore(card, others[to] || row.querySelector(".vos-ws-more"));
      };
      addEventListener("pointermove", move, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
    });
  }

  /* a picture of a window's web page, through Vivaldi's own tab thumbnails (any loaded
     tab, not only the visible one); kept, so the strip opens with the last ones at once */
  const pagePics = new Map();                         // tab id -> data URL
  /* another desktop in Bento: where its tiles are (its windows at their real size there) */
  const tilesOf = new Map();
  function otherTiles(ws, ss) {
    const key = ws == null ? "default" : String(ws), st = bentoWs.get(key);
    if (!st?.on || !st.root) return new Map();
    const memo = tilesOf.get(key);
    if (memo && memo.root === st.root && memo.w === ss.width && memo.h === ss.height) return memo.map;
    const map = new Map();
    try { for (const { leaf, r } of bCalc(st.root, bArea(ss, false, true)).regions) map.set(leaf.win, r); } catch (e) {}
    tilesOf.set(key, { root: st.root, w: ss.width, h: ss.height, map });
    return map;
  }
  const picAt = new Map();                          // tab -> when its picture was taken
  function pagePicture(box, tabId, r) {
    const show = url => { if (!url) return; box.style.setProperty("background-image", `url("${url}")`, "important"); box.setAttribute("data-pic", ""); };
    show(pagePics.get(tabId));
    const cap = vivaldi?.thumbnails?.captureTab;
    if (!cap || !tabId) return;
    if (pagePics.has(tabId) && (awayWs(tabId) || Date.now() - (picAt.get(tabId) || 0) < 20000)) return;   // a fresh one: no new picture   (1.0.405 perf: another desktop's, already pictured: kept - Mission Control asked up to 40 captures each time it opened)
    picAt.set(tabId, Date.now());
    pagePicture.n = (pagePicture.n || 0) + 1;                        // one after another, after the panel is down
    const wait = 320 + 60 * (pagePicture.n - 1);
    clearTimeout(pagePicture.reset); pagePicture.reset = setTimeout(() => { pagePicture.n = 0; }, wait + 100);
    setTimeout(() => capturePic(box, tabId, r, show, cap), wait);
  }
  function capturePic(box, tabId, r, show, cap) {
    if (!box.isConnected) return;
    if (pagePics.has(tabId) && browserEl()?.hasAttribute("data-vos-still")) return void setTimeout(() => capturePic(box, tabId, r, show, cap), 260);   // 1.0.547 perf: once the windows have landed
    const W = 420, H = Math.max(120, Math.round(W * (r.h / Math.max(1, r.w))));
    const done = d => { void chrome.runtime.lastError; const url = typeof d === "string" ? d : d?.image || d?.dataUrl || ""; if (url) { pagePics.set(tabId, url); show(url); } else { picAt.delete(tabId); const n = (box.__tries || 0) + 1; box.__tries = n; if (n < 8) setTimeout(() => { if (box.isConnected && !pagePics.has(tabId)) pagePicture(box, tabId, r); }, 300 * n); } };   // 1.0.558: not loaded yet (a start): again
    try {
      const p = cap.call(vivaldi.thumbnails, tabId, { encodeFormat: "jpg", encodeQuality: 70, fullPage: false, width: W, height: H }, done);
      if (p && typeof p.then === "function") p.then(done, () => {});
    } catch (e) {}
  }
  /* DESKTOPS PER WINDOW: Vivaldi's workspaces are shared by all its windows; each window
     shows only its own - the ones with its pages, the one it is on, the ones made or used
     in it. A desktop of a window that is gone (after a restart) shows in every window. */
  const OWN_KEY = "vosWsOwner";
  async function myDesks(list, tabs, cur) {
    const me = String(myWin());
    let own = {};
    try { own = JSON.parse((await vstore.get(OWN_KEY)) || "{}") || {}; } catch (e) {}
    const live = await new Promise(res => { try { chrome.windows.getAll({}, ws => { void chrome.runtime.lastError; res(new Set((ws || []).map(w => String(w.id)))); }); } catch (e) { res(null); } });
    const used = new Set((tabs || []).map(t => wsOfTab.get(String(t.id))).filter(v => v != null).map(String));
    if (cur != null) used.add(String(cur));
    let changed = false;
    for (const id of used) if (own[id] !== me) { own[id] = me; changed = true; }
    const ids = new Set(list.map(w => String(w.id)));
    for (const k of Object.keys(own)) if (!ids.has(k)) { delete own[k]; changed = true; }
    if (changed) vstore.set(OWN_KEY, JSON.stringify(own));
    return new Set(list.map(w => String(w.id)).filter(id => used.has(id) || own[id] === me || !own[id] || (live && !live.has(own[id]))));
  }
  /* a new desktop (Vivaldi's own add), owned by this window; resolves to its id.
     switchTo false: you stay where you are (a window dropped on New goes there) */
  function newDesk(list, stay, name) {
    const api = vivWs();
    if (!api) return null;
    if (!name) name = "Desktop";                                     // 1.0.518: no number in a new desktop's name
    const before = new Set(list.map(w => String(w.id)));
    const find = async tries => {
      for (let i = 0; i < tries; i++) {
        await new Promise(r => setTimeout(r, 150));
        const nl = (await prefGet("vivaldi.workspaces.list")) || [];
        const fresh = nl.filter(w => !before.has(String(w.id)));
        if (fresh.length) {
          let own = {};                                              // a new desktop belongs to this window
          try { own = JSON.parse((await vstore.get(OWN_KEY)) || "{}") || {}; } catch (e) {}
          for (const w of fresh) own[String(w.id)] = String(myWin());
          vstore.set(OWN_KEY, JSON.stringify(own));
          return fresh[fresh.length - 1].id;
        }
      }
      return undefined;
    };
    try {
      return Promise.resolve(api.addWorkspace(name, undefined, undefined, undefined, !!stay)).then(async id => {
        if (id == null) return find(20);                           // an older Vivaldi: look it up
        let own = {};                                                // a new desktop belongs to this window
        try { own = JSON.parse((await vstore.get(OWN_KEY)) || "{}") || {}; } catch (e) {}
        own[String(id)] = String(myWin());
        vstore.set(OWN_KEY, JSON.stringify(own));
        return id;
      }).catch(e => { wsErr("new", e); return undefined; });
    } catch (e) { wsErr("new", e); return null; }
  }
  /* Vivaldi's move of tabs to a desktop (null: none), as a promise */
  /* (Vivaldi 8.3 moves them only when told their window too: without it the call does nothing, with no error) */
  const tpMove = (ids, ws) => new Promise(async res => {
    try {
      tpMove.lastErr = null;
      const wid = await winId();
      const r = vivaldi.tabsPrivate.move({ tabIds: ids.map(Number), target: "last", tweaks: ["do-not-reparent"], workspaceId: ws ?? "window", ...(wid != null ? { windowId: wid } : {}) },
        () => { tpMove.lastErr = chrome.runtime.lastError?.message || null; res(); });
      if (r?.then) r.then(res, e => { tpMove.lastErr = String(e); wsErr("move", e); res(); });
    } catch (e) { wsErr("move", e); res(); }
  });
  /* NO DEFAULT DESKTOP: pages of no desktop (Vivaldi's "this window") go to a real one -
     "Desktop 1", first - so every desktop is alike: renamed, reordered, deleted */
  let unDefaulting = false, lastDelete = 0;
  async function noDefault(list, tabs) {
    const loose = (tabs || []).filter(t => !t.pinned && wsOfTab.has(String(t.id)) && wsOfTab.get(String(t.id)) == null);
    if (!loose.length || unDefaulting || !vivWs() || Date.now() - lastDelete < 3000) return false;
    unDefaulting = true;
    const n0 = curWs() == null ? curFloor() : null, floorToo = id => { if (n0 == null) return; pageSlots[String(id)] = [...slotsFor("default")]; pageN[String(id)] = pageCount("default"); floorNow[String(id)] = n0; vstore.set(FLOOR_KEY, JSON.stringify(floorNow)); pagesSave(); };   // (its pages go with it)
    try {
      // desktops exist: the pages go to the one you are on, else this window's first one -
      // never a new desktop (that made "Desktop N" desktops appear, first in the row)
      if (list.length) {
        const own = await myDesks(list, tabs, curWs());
        const cur = curWs();
        const to = (cur != null && list.find(w => sameWs(w.id, cur))) || list.find(w => own.has(String(w.id))) || list[0];
        floorToo(to.id); await tpMove(loose.map(t => t.id), to.id);
        loose.forEach(t => wsOfTab.set(String(t.id), to.id)); wsNowAt = 0;
        return true;
      }
      const id = await newDesk(list, true, "Desktop 1");            // no desktop at all yet: the first one
      if (id === undefined) return false;
      floorToo(id); await tpMove(loose.map(t => t.id), id);                        // the active one too: you go along with it
      loose.forEach(t => wsOfTab.set(String(t.id), id)); wsNowAt = 0;
      const l2 = (await prefGet("vivaldi.workspaces.list")) || [];   // two desktops to start with
      if (l2.length < 2) await newDesk(l2, true, "Desktop 2");
      vstore.set("vosTwoDesks1", true);
      return true;
    } finally { unDefaulting = false; }
  }
  /* once: two desktops (the default) - a window with only one gets a second */
  setTimeout(async function twoDesks() {
    try {
      if (await vstore.get("vosTwoDesks1")) return;
      if (!vivWs() || curWs() == null) { twoDesks.n = (twoDesks.n || 0) + 1; if (twoDesks.n < 10) setTimeout(twoDesks, 2000); return; }
      const info = await desksNow(true);
      if (info.ds.length === 1) await newDesk(info.list, true, "Desktop 2");
      vstore.set("vosTwoDesks1", true); deskInfo = null;
    } catch (e) { LOG("two desktops", e); }
  }, 5000);
  /* once (1.0.68): the empty "Desktop N" desktops an earlier version kept making go away -
     only empty ones with that name; named or used desktops stay */
  setTimeout(async () => {
    try {
      if (await vstore.get("vosWsCleanup1")) return;
      const api = vivWs(), list = (await prefGet("vivaldi.workspaces.list")) || [];
      if (!api?.removeWorkspace || !list.length) return;
      const all = await tabsQuery({});
      const used = new Set(all.map(t => String(extOf(t)?.workspaceId ?? "")));
      const empty = list.filter(w => /^Desktop \d+$/.test(w.name || "") && !used.has(String(w.id)));
      const keepOne = empty.length === list.length ? 1 : 0;           // never all of them
      const wid = await winId();
      for (const w of empty.slice(keepOne)) { lastDelete = Date.now(); await api.removeWorkspace(wid, w.id); }
      vstore.set("vosWsCleanup1", true);
    } catch (e) { wsErr("cleanup", e); }
  }, 8000);
  /* a window dropped on New: a new desktop, and the window goes there */
  /* a trace of the last "window to New desktop" (vstore vosNewDiag), to see what Vivaldi did */
  let ntr = [];
  const ntrace = (step, v) => { ntr.push([step, v, Date.now() % 1000000]); ntr = ntr.slice(-40); vstore.set("vosNewDiag", JSON.stringify(ntr)); };
  /* Vivaldi's list of pages (tabs) per window - what its own "New Workspace with Selected Tabs" uses */
  let storeApi = null;
  function vivStore() {
    if (storeApi) return storeApi;
    try {
      let host = null;
      try { host = chrome.extension?.getBackgroundPage?.(); } catch (e) {}
      const ch = (host || self).webpackChunkgapp_browser_react || self.webpackChunkgapp_browser_react;
      if (!ch?.push) return null;
      let req = null;
      ch.push([["vos-store-" + Date.now()], {}, r => { req = r; }]);
      const isS = v => v && typeof v.getPages === "function" && typeof v.getPageInWindow === "function" && typeof v.getWorkspacePages === "function";
      for (const id of Object.keys(req?.m || {})) {
        let src = "";
        try { src = Function.prototype.toString.call(req.m[id]); } catch (e) { continue; }
        if (!src.includes("getWorkspaceWindowId(") || !src.includes("getPageInWindow(")) continue;
        let ex; try { ex = req(id); } catch (e) { continue; }
        if (isS(ex)) return (storeApi = ex);
        for (const k of Object.keys(ex || {})) { let v; try { v = ex[k]; } catch (e) { continue; } if (isS(v)) return (storeApi = v); }
      }
    } catch (e) { LOG("pages: Vivaldi's page list not found", e); }
    return null;
  }
  /* Vivaldi's workspace store (its own list of the desktop each window shows) */
  let wsStoreApi = null, wsStoreMiss = 0;
  function vivWsStore() {
    if (wsStoreApi) return wsStoreApi;
    if (wsStoreMiss && performance.now() - wsStoreMiss < 10000) return null;   // 1.0.340: not found - looked for again in 10s, not on every call
    wsStoreMiss = performance.now();
    try {
      let host = null;
      try { host = chrome.extension?.getBackgroundPage?.(); } catch (e) {}
      const ch = (host || self).webpackChunkgapp_browser_react || self.webpackChunkgapp_browser_react;
      if (!ch?.push) return null;
      let req = null;
      ch.push([["vos-wss-" + Date.now()], {}, r => { req = r; }]);
      const isW = v => v && typeof v.getActiveWorkspaceId === "function" && typeof v.getWorkspaces === "function";
      for (const id of Object.keys(req?.m || {})) {
        let src = "";
        try { src = Function.prototype.toString.call(req.m[id]); } catch (e) { continue; }
        if (!src.includes("getActiveWorkspaceId(") || !src.includes("activeWorkspaces")) continue;
        let ex; try { ex = req(id); } catch (e) { continue; }
        if (isW(ex)) return (wsStoreApi = ex);
        for (const k of Object.keys(ex || {})) { let v; try { v = ex[k]; } catch (e) { continue; } if (isW(v)) return (wsStoreApi = v); }
      }
    } catch (e) { LOG("workspaces: Vivaldi's store not found", e); }
    return null;
  }
  // the desktop this Vivaldi window shows, as Vivaldi has it (null: none; undefined: not known)
  const vivActiveWs = (win = myWin()) => {
    if (win == null) return undefined;
    const st = vivWsStore();
    if (!st) return undefined;
    try { const v = st.getActiveWorkspaceId(Number(win)); return v === undefined ? null : v; } catch (e) { return undefined; }
  };
  /* an EMPTY DESKTOP is just that: no tab at all (no blank Start Page) - Vivaldi's own switch
     without the page it would open; the Launchpad is its desktop */
  async function emptySwitch(ws) {
    const st = vivWsStore(), wid = await winId();
    const d = st?.getDispatcher?.() || st?.__dispatcher || st?._dispatcher;
    const act = { actionType: "SET_ACTIVE_WORKSPACE", windowId: wid, workspaceId: ws ?? undefined };
    if (wid == null || (!d?.dispatch && typeof st?.dispatchAction !== "function")) return false;
    try { if (d?.dispatch) d.dispatch(act); else st.dispatchAction(act); }      // (the store's own, if Vivaldi's dispatcher is out of reach)
    catch (e) { wsErr("empty switch", e); return false; }
    emptySwitch.err = null;
    try {                                                              // the browser engine too: new tabs open on this desktop
      const x = vivaldi.tabsPrivate.notifyActiveWorkspace(wid, ws || 0);
      if (x?.then) await Promise.race([x, new Promise(r => setTimeout(r, 300))]);
    } catch (e) {
      emptySwitch.err = String(e);
      try { await new Promise(r => { vivaldi.tabsPrivate.notifyActiveWorkspace(wid, ws || 0, () => { void chrome.runtime.lastError; r(); }); setTimeout(r, 300); }); } catch (e2) { emptySwitch.err += " | " + e2; }
    }
    wsNowAt = 0; queueRender();
    return true;
  }
  const deskTabs = (ws, tabs) => (tabs || []).filter(t => !t.pinned && sameWs(wsOfTab.has(String(t.id)) ? wsOfTab.get(String(t.id)) : (extOf(t)?.workspaceId ?? null), ws));
  const isStartUrl = t => /^chrome:\/\/vivaldi-webui\/startpage|^chrome:\/\/newtab/i.test(t.url || t.pendingUrl || "");
  /* a desktop left with only blank Start Pages: they close - it is an empty desktop */
  async function dropBlanks(ws) {
    if (ws == null) return;
    const tabs = await tabsQuery({ currentWindow: true });
    const its = deskTabs(ws, tabs);
    if (!its.length || !its.every(isStartUrl) || its.some(t => t.active)) return;
    chrome.tabs.remove(its.map(t => t.id), () => void chrome.runtime.lastError);
  }
  /* A WINDOW DROPPED ON NEW, in one go: a new desktop, the window moved into it, that
     desktop shown with the window in front (the desktop swipe around it) */
  async function toNewDeskNow(id, list) {
    const key = String(id), pg = pageOf(key);
    const ids = [...new Set([key, ...(pg && isTiled(pg) && groupFloat.has(key) ? membersOf(pg) : [])])];
    { const w = winOf(key) || key; if (cover === w) cover = null; }
    const from = curWs();
    const ws = await newDesk(list, true);
    ntrace("new+move", { ws, ids });
    if (ws == null) return;
    deskInfo = null;
    let fresh = list;
    for (let i = 0; i < 30; i++) {                                    // Vivaldi has saved it
      fresh = (await prefGet("vivaldi.workspaces.list")) || list;
      if (fresh.some(w => sameWs(w.id, ws))) break;
      await new Promise(r => setTimeout(r, 50));
    }
    const name = fresh.find(w => sameWs(w.id, ws))?.name || "Desktop";
    let shown = false;
    await swipeTo({ id: ws, name, keep: ids, go: async () => {
      pend(ids, ws);
      await tpMove(ids, ws);                                          // the window goes ...
      let ok = await arrivedAt(ids, ws, 1500);
      if (!ok) { await tpMove(ids, ws); ok = await arrivedAt(ids, ws, 1200); }
      ntrace("new+move moved", ok);
      if (!sameWs(vivActiveWs(), ws)) await switchWs({ id: ws, name }, fresh);   // ... and you with it
      chrome.tabs.update(Number(key), { active: true }, () => void chrome.runtime.lastError);
      raise(winOf(key) || key); shown = ok;
    } }, fresh, 1);
    if (!shown) { ids.forEach(i => wsPending.delete(String(i))); readTiling(); }
  }
  /* A WINDOW DROPPED ON NEW: exactly what Vivaldi's "New Workspace with Selected Tabs" does -
     1. a new desktop, 2. the window's pages moved into it, 3. that desktop shown - in one
     call of Vivaldi's own, with the desktop swipe around it. The step-by-step way is kept
     for a Vivaldi without that call. */
  async function toNewDesk(id, list) {
    const key = String(id), pg = pageOf(key);
    const ids = [...new Set([key, ...(pg && isTiled(pg) && groupFloat.has(key) ? membersOf(pg) : [])])];
    const api = vivWs(), store = vivStore(), wid = await winId();
    let pages = null;
    try { pages = store?.getPages(wid)?.filter(p => ids.includes(String(p.id))); } catch (e) { pages = null; }
    ntrace("start", { id: key, api: !!api, store: !!store, pages: pages?.size ?? null });
    if (api && pages && pages.size && typeof api.addWorkspace === "function") {
      const name = "Desktop";                                       // 1.0.518: no number in a new desktop's name
      await handOver(ids, curWs());                                  // you stay here while it moves (no jump)
      let ws;
      try { ws = await api.addWorkspace(name, undefined, undefined, pages, true); }   // 1. the desktop + 2. the move (Vivaldi's own)
      catch (e) { ntrace("add failed", String(e)); wsErr("new + move", e); return; }
      ntrace("added", ws);
      const undo = () => { ids.forEach(i => wsPending.delete(String(i))); readTiling(); };   // it stays where it really is
      if (ws == null) return undo();
      deskInfo = null;
      pend(ids, ws); render();                                       // gone from this desktop at once
      try { const own = JSON.parse((await vstore.get(OWN_KEY)) || "{}") || {}; own[String(ws)] = String(myWin()); vstore.set(OWN_KEY, JSON.stringify(own)); } catch (e) {}
      let ok = await arrivedAt(ids, ws, 1500);                       // Vivaldi confirms the window is there
      for (let i = 0; !ok && i < 3; i++) {                           // not yet: move it again (the desktop is saved by now)
        await new Promise(r => setTimeout(r, 250));
        pend(ids, ws);                                               // still on its way: it stays off this desktop
        await tpMove(ids, ws);
        ok = await arrivedAt(ids, ws, 1200);
        ntrace("retry", { ok, err: tpMove.lastErr || null });
      }
      ntrace("moved", ok);
      if (!ok) { wsErr("new + move", "the window did not reach the new desktop"); undo(); return; }
      await new Promise(r => setTimeout(r, 120));                   // Vivaldi's page list catches up
      const pa = vivPages();
      swipeTo({ id: ws, name, keep: ids, go: async () => {           // 3. that desktop, shown with the window in front
        if (pa?.setActiveWorkspace) await pa.setActiveWorkspace(wid, ws);
        else await switchWs({ id: ws, name }, (await prefGet("vivaldi.workspaces.list")) || list);
        chrome.tabs.update(Number(id), { active: true }, () => void chrome.runtime.lastError);
      } }, list, 1);
      setTimeout(() => ntrace("shown", { now: curWs() ?? null, want: ws }), 1500);
      return;
    }
    return toNewDeskSteps(id, list);
  }
  function toNewDeskSteps(id, list) {
    ntrace("steps", { id: String(id), api: !!vivWs(), pages: !!vivPages() });
    const p = newDesk(list, true);
    if (!p) { ntrace("no api", null); return; }
    p.then(async ws => {
      ntrace("created", ws);
      if (ws === undefined) return wsErr("new + move", "no new desktop");
      const key = String(id), pg = pageOf(key);
      const ids = [...new Set([key, ...(pg && isTiled(pg) && groupFloat.has(key) ? membersOf(pg) : [])])];
      // Vivaldi's engine only moves a tab to a desktop it has saved: wait for that
      let t0 = Date.now(), listed = false;
      while (Date.now() - t0 < 3000) {
        const nl = (await prefGet("vivaldi.workspaces.list")) || [];
        if (nl.some(w => sameWs(w.id, ws))) { listed = true; break; }
        await new Promise(r => setTimeout(r, 60));
      }
      ntrace("listed", { listed, ms: Date.now() - t0 });
      const arrived = async ms => {
        const t1 = Date.now();
        while (Date.now() - t1 < ms) {
          const tabs = await tabsQuery({ currentWindow: true });
          const mine = tabs.filter(t => ids.includes(String(t.id)));
          if (mine.length && mine.every(t => sameWs(extOf(t)?.workspaceId ?? null, ws))) return true;
          await new Promise(r => setTimeout(r, 70));
        }
        return false;
      };
      await toDesk(id, ws);
      render();                                                      // gone from this desktop before the swipe starts
      let ok = await arrived(1500);
      ntrace("moved", { ok, err: tpMove.lastErr || null, ids });
      for (let i = 0; !ok && i < 2; i++) {                           // not there: once or twice more
        await tpMove(ids, ws);
        ok = await arrived(1200);
        ntrace("retry", { ok, err: tpMove.lastErr || null });
      }
      if (!ok) { wsErr("new + move", "the window did not reach the new desktop"); return; }
      await new Promise(r => setTimeout(r, 120));                   // Vivaldi's own page list catches up
      const pa = vivPages(), wid = await winId();
      swipeTo({ id: ws, name: "", keep: ids, go: async () => {       // and you go with it, swiping, onto the window
        if (pa?.setActiveWorkspace) await pa.setActiveWorkspace(wid, ws);
        else await switchWs({ id: ws }, (await prefGet("vivaldi.workspaces.list")) || list);
        chrome.tabs.update(Number(id), { active: true }, () => void chrome.runtime.lastError);
      } }, list, 1);
      setTimeout(() => ntrace("shown", { now: curWs() ?? null, want: ws }), 1200);
    });
  }
  /* Vivaldi's page actions (move to a desktop, show a desktop), found like the workspace ones */
  let pagesApi = null;
  function vivPages() {
    if (pagesApi) return pagesApi;
    try {
      let host = null;
      try { host = chrome.extension?.getBackgroundPage?.(); } catch (e) {}
      const ch = (host || self).webpackChunkgapp_browser_react || self.webpackChunkgapp_browser_react;
      if (!ch?.push) return null;
      let req = null;
      ch.push([["vos-pages-" + Date.now()], {}, r => { req = r; }]);
      const isPA = v => v && typeof v.setActiveWorkspace === "function" && typeof v.moveToWorkspace === "function";
      for (const id of Object.keys(req?.m || {})) {
        let src = "";
        try { src = Function.prototype.toString.call(req.m[id]); } catch (e) { continue; }
        if (!src.includes("PageActions.moveToWorkspace")) continue;
        let ex; try { ex = req(id); } catch (e) { continue; }
        if (isPA(ex)) return (pagesApi = ex);
        for (const k of Object.keys(ex || {})) { let v; try { v = ex[k]; } catch (e) { continue; } if (isPA(v)) return (pagesApi = v); }
      }
    } catch (e) { LOG("pages: Vivaldi's actions not found", e); }
    return null;
  }
  /* SWIPE BETWEEN DESKTOPS: two fingers sideways over the Mission Control (Workspaces) button */
  async function swipeDesk(dir) {
    const info = deskInfo && sameWs(deskInfo.ws, curWs()) ? deskInfo : await desksNow(true);   // known already: at once
    const t = info?.ds[info.i + dir];
    if (info?.i < 0 || !t) return;                                   // nothing that way
    if (wsStrip) closeWsStrip(false, !!mission);
    deskDots(true);
    swipeTo({ id: t.id, name: t.name, ms: 260, ease: "cubic-bezier(0.2, 0.8, 0.25, 1)" }, info.list, dir);
  }
  /* the desktops of this window, in order, and which one is shown (kept for a moment) */
  let deskInfo = null;
  async function desksNow(fresh) {
    if (!fresh && deskInfo && Date.now() - deskInfo.at < 30000 && sameWs(deskInfo.ws, curWs())) return deskInfo;
    const list = (await prefGet("vivaldi.workspaces.list")) || [];
    const tabs = await tabsQuery({ currentWindow: true });
    const mine = await myDesks(list, tabs, curWs());
    const ds = list.filter(w => mine.has(String(w.id)));
    return (deskInfo = { list, ds, front: deskFronts(tabs), i: ds.findIndex(w => sameWs(w.id, curWs())), ws: curWs(), at: Date.now() });
  }
  function deskFronts(tabs) {                                        // desktop -> the tab it shows (the last one used there)
    const front = new Map();
    for (const t of tabs || []) {                                    // known: the one it showed last
      const w = wsOfTab.get(String(t.id));
      if (w != null && deskShown.get(String(w)) === String(t.id)) front.set(String(w), { ...t, lastAccessed: Infinity });
    }
    for (const t of tabs || []) {
      if (t.pinned) continue;
      const w = wsOfTab.get(String(t.id)); if (w == null) continue;
      const o = front.get(String(w));
      if (!o || (t.lastAccessed || 0) > (o.lastAccessed || 0)) front.set(String(w), t);
    }
    return front;
  }
  const shownEl = pg => !pg ? null : isTiled(pg) ? (rootOf(pg) || tileOf(pg)?.parentElement || null) : pg;   // a page, or its whole split
  function fullOf(t) {                                               // that tab, shown full screen (not a window, not the Launchpad)? what shows: its page or its split
    const id = t && String(t.id);
    if (!id || winOf(id) || minimized.has(id) || /startpage/.test(t.url || t.pendingUrl || "")) return null;
    const pg = pageOf(id);
    return pg && !isStart(pg) ? shownEl(pg) : null;
  }
  /* SCROLL BETWEEN DESKTOPS: two fingers sideways (or a mouse's side wheel) over the Mission Control
     (Workspaces) button. One gesture, one desktop: a short push turns to the next desktop at once (the
     macOS slide); the rest of that gesture - its momentum too - is let go until the scrolling stops.
     Nothing is moved by hand while scrolling: no work per event, no guessing when the fingers lift. */
  let sw = null;                                                     // (no hand-moved swipe any more)
  const swItems = () => [...document.querySelectorAll(SWIPE_ITEMS)];
  const dotsRow = () => dotsEl?.querySelector(".vos-ws-dots-row");
  /* MACOS SLIDE: the whole desktop moves - its wallpaper too - with a thin black line between two desktops:
     two copies of the wallpaper on black, under the windows, only while it slides */
  const SW_GAP = 6;
  const swDist = () => (document.getElementById("webpage-stack")?.clientWidth || innerWidth) + SW_GAP;   // one desktop over
  function scene() {
    const stack = document.getElementById("webpage-stack");
    if (!stack) return null;
    let sc = stack.querySelector(":scope > .vos-sw-scene");
    if (sc) return sc;
    sc = document.createElement("div"); sc.className = "vos-sw-scene";
    const r = stack.getBoundingClientRect();
    for (let i = 0; i < 2; i++) {                                  // each one as big as the screen, as the real one is laid out
      const w = document.createElement("i"); w.className = "vos-sw-wall";
      Object.assign(w.style, { left: -r.left + "px", top: -r.top + "px", width: innerWidth + "px", height: innerHeight + "px",
        clipPath: `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px)` });
      if (i) w.style.visibility = "hidden";
      sc.appendChild(w);
    }
    stack.prepend(sc);
    browserEl()?.setAttribute("data-vos-sliding", "");
    return sc;
  }
  function sceneAt(here, there) {                                    // px: this desktop's wallpaper, the other one's (null: none)
    const sc = scene(); if (!sc) return;
    const [a, b] = sc.children;
    a.getAnimations().forEach(x => x.cancel()); b.getAnimations().forEach(x => x.cancel());
    a.style.translate = `${Math.round(here)}px 0px`;
    if (there == null) b.style.visibility = "hidden";
    else { b.style.visibility = ""; b.style.translate = `${Math.round(there)}px 0px`; }
  }
  function sceneGo(here, there, ms, ease) {                          // both glide to where they end
    const sc = document.querySelector("#webpage-stack > .vos-sw-scene"); if (!sc) return;
    [here, there].forEach((x, i) => {
      const w = sc.children[i]; if (x == null) return;
      const from = w.style.translate || "0px 0px", to = `${Math.round(x)}px 0px`;
      w.style.translate = to;
      w.animate([{ translate: from }, { translate: to }], { duration: ms, easing: ease });
    });
  }
  function sceneEnd() {
    document.querySelectorAll("#webpage-stack > .vos-sw-scene").forEach(x => x.remove());
    browserEl()?.removeAttribute("data-vos-sliding");
  }
  /* the desktop follows the fingers: one number on the page area (--vos-dx, px) per scroll event;
     CSS moves every window, its frame, the Launchpad and the wallpapers by it (no per-window work).
     Let go: it settles - on the next desktop when pushed far or fast enough, else back. The rest
     of that flick is let go. One desktop per swipe; none that way: a little stretch. */
  try { CSS.registerProperty({ name: "--vos-dx", syntax: "<number>", inherits: false, initialValue: "0" }); } catch (e) {}
  try { CSS.registerProperty({ name: "--vos-in", syntax: "<number>", inherits: false, initialValue: "0" }); } catch (e) {}
  /* (performance) only what moves carries the swipe's numbers - each window, its frame, the wallpapers - and they
     are written once per frame at most; the rest of the page area is never restyled while you swipe */
  const SW_MOVERS = "#webpage-stack :is([data-ft-float]:not([data-ft-min]):not([data-ft-away]), .ft-frame:not([data-ft-away]), [data-vos-out], [data-vos-incoming], .ft-veil, .vos-freeze, [data-vos-swmax], [data-vos-swmax-in]), #webpage-stack > .lp-layer.lp-desktop, #webpage-stack > .vos-sw-scene > .vos-sw-wall";
  function swMovers(s) {
    s.movers = [...document.querySelectorAll(SW_MOVERS)];
    for (const el of s.movers) { el.style.setProperty("--vos-in", String(s.inV || 0)); el.style.setProperty("--vos-dx", String(s.dxV || 0)); }
  }
  function swSetDx(s, v) {
    s.dxV = v;
    if (s.raf) return;
    s.raf = requestAnimationFrame(() => { s.raf = 0; for (const el of s.movers || []) el.style.setProperty("--vos-dx", String(s.dxV)); });
  }
  function swUnmove(list) {
    for (const el of list) { el.getAnimations().forEach(a => { if (a.effect?.getKeyframes?.().some(k => "--vos-dx" in k)) a.cancel(); }); el.style.removeProperty("--vos-dx"); el.style.removeProperty("--vos-in"); }
  }
  const SW_QUIET = 700, SW_HUSH = 220, SW_QUIET_AFTER = 280, SW_FLICK = 1.8;   // SW_FLICK: px per ms - faster than a hand guiding it
  let swQuietUntil = 0, swAfter = [], swLastDir = 0;            // swAfter: the last steps after a swipe; swLastDir: its way                                // a finger resting is not a release: only the lift (or a long stop) lets go
  let swHushAt = 0, swHushLast = 0, swLastEvt = 0, swLastDx = 0;
  /* 1.0.418: ONE SWIPE, ONE DESKTOP - and quick swipes one after another, each one desktop. A scroll step is timed by when
     the trackpad sent it (ev.timeStamp), not when it is handled: while Vivaldi is busy switching, the trackpad's momentum
     arrives bunched up - read by its handling time it looked like a pause, then a new swipe: one swipe went on two desktops.
     A new swipe is the fingers again: a real pause in the trackpad's own stream (momentum never pauses), or the other way.
     One made while a desktop is still sliding is kept (each swipe once, at most 3) and taken when that slide is done. */
  const swQueue = []; let swGest = 0, swQGest = -1, swQT = 0;
  function swQueueRun() {
    clearTimeout(swQT); swQT = 0;
    if (!swQueue.length) return;
    if (swiping || sw) { swQT = setTimeout(swQueueRun, 60); return; }
    const d = swQueue.shift();
    swQuietUntil = Math.max(swQuietUntil, performance.now() + SW_QUIET_AFTER);
    swipeDesk(d);
    if (swQueue.length) swQT = setTimeout(swQueueRun, 120);
  }
  /* WINDOWS (and Linux): a mouse wheel - notches, or a touch strip like the Arc Mouse's - and Windows touchpads send short
     scroll steps, never the long glide a Mac trackpad makes: there a scroll over the Desktops widget is a step - one
     desktop that way (sideways, or up / down with a plain wheel: down / right = the next one), the same slide; keep
     scrolling and it steps on, one desktop at a time */
  const WHEEL_STEPS = !/Mac/i.test(navigator.platform || navigator.userAgent || "");
  /* 1.0.421: ONE SCROLL, ONE DESKTOP - strictly. A touchpad swipe (or a quick spin of the wheel) sends its steps for a second
     or more. Once it has moved a desktop, nothing more of that scroll counts: not its glide, not a wobble up or down
     (1.0.420 read a wobble as "the other way" and the rest of the swipe took one more desktop), not its uneven steps.
     A new desktop needs a new scroll - a pause in the steps - or a whole swipe back the other way on the same axis.
     One made while the desktop is still sliding is kept (at most 2) and taken right after it. */
  const STEP_AT = 40, STEP_GAP = 160, STEP_NEXT = 120, STEP_TAIL = 600;
  let stepSX = 0, stepSY = 0, stepLast = 0, stepDone = false, stepDir = 0, stepAxis = 0, stepRev = 0, stepPeak = 0, stepEnd = -1e9, stepPend = [], stepT = 0;
  function stepRun() {
    clearTimeout(stepT); stepT = 0;
    if (!stepPend.length) return;
    if (swiping || sw) { stepT = setTimeout(stepRun, 50); return; }
    swipeDesk(stepPend.shift());
    if (stepPend.length) stepT = setTimeout(stepRun, STEP_NEXT);
  }
  function stepTake(s, ax) {
    stepSX = 0; stepSY = 0; stepRev = 0; stepDone = true; stepDir = s; stepAxis = ax;
    if (swiping || sw || stepPend.length || stepT) { if (stepPend.length < 2) stepPend.push(s); if (!stepT) stepT = setTimeout(stepRun, 50); return; }
    swipeDesk(s);
  }
  function wheelStep(dx, dy, now) {
    if (!dx && !dy) return;
    const gap = now - stepLast;
    if (gap > STEP_GAP) {                                            // a pause: a new scroll
      if (stepDone) stepEnd = stepLast;                              // (when the scroll that moved ended)
      stepSX = 0; stepSY = 0; stepPeak = 0; stepRev = 0; stepDone = false;
    }
    stepLast = now;
    swQuietUntil = Math.max(swQuietUntil, now + SW_QUIET_AFTER);     // (no hover opening the desktops meanwhile)
    if (stepDone) {                                                  // this scroll has moved already: only a whole swipe back counts
      const v = stepAxis ? dy : dx, o = stepAxis ? dx : dy;
      if (Math.sign(v) === -stepDir && Math.abs(v) >= 2 * Math.abs(o)) stepRev += Math.abs(v); else if (Math.abs(v) >= 2) stepRev = 0;   // (clearly back: not a wobble)
      if (stepRev >= STEP_AT * 1.5) stepTake(-stepDir, stepAxis);
      return;
    }
    stepSX += dx; stepSY += dy; stepPeak = Math.max(stepPeak, Math.abs(dx), Math.abs(dy));
    const ax = Math.abs(stepSX) >= Math.abs(stepSY) ? 0 : 1, acc = ax ? stepSY : stepSX;   // the way of the whole scroll so far
    if (Math.abs(acc) < STEP_AT || Math.abs(acc) < 1.5 * Math.abs(ax ? stepSX : stepSY)) return;   // (clearly one way: not a wobble)
    if (now - stepEnd < STEP_TAIL && stepPeak < 8) return;           // the last faint steps of a glide, just after a pause: not a scroll
    stepTake(Math.sign(acc), ax);
  }
  /* 1.0.405: THE DESKTOPS PANEL scrolls sideways with no bar - a plain wheel (up / down) moves it left / right when more
     desktops are there than fit; a sideways wheel or a trackpad does it by itself */
  addEventListener("wheel", ev => {
    const row = ev.target?.closest?.(".vos-ws-row");
    if (!row || ev.ctrlKey || Math.abs(ev.deltaY) <= Math.abs(ev.deltaX)) return;
    if (row.scrollWidth <= row.clientWidth + 1) return;
    const k = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? row.clientWidth : 1;
    row.scrollLeft += ev.deltaY * k;
    ev.preventDefault(); ev.stopImmediatePropagation();
  }, { capture: true, passive: false });
  addEventListener("wheel", ev => {
    if (!ev.target?.closest?.(".vos-chain-vosmission") || document.querySelector("#browser.toolbar-edit-mode")) return;
    const k = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? innerWidth : 1, dx = ev.deltaX * k, dy = ev.deltaY * k;
    const now = ev.timeStamp || performance.now();                  // (1.0.418: when the trackpad sent it - see swQueue)
    if (window.__vosWheelSteps ?? WHEEL_STEPS) { ev.preventDefault(); ev.stopImmediatePropagation(); return wheelStep(dx, dy, ev.timeStamp || now); }
    // after a swipe: what the trackpad still sends (its momentum - only ever fading) is not a swipe; a NEW swipe is:
    // steps growing (fingers pushing again), the other way, or after a pause - so you can swipe on and on, at once
    const gap = now - swLastEvt; swLastEvt = now;
    const prev = swLastDx; if (dx) swLastDx = dx;
    if (gap > 80) swGest++;                                          // (the trackpad's own stream paused: the fingers again)
    const busy = swiping || (sw && sw.settling);
    if (busy || now < swQuietUntil) {
      const fading = prev && Math.sign(dx) === Math.sign(prev) && Math.abs(dx) <= Math.abs(prev) * 1.05;   // (momentum: each step smaller)
      const other = swLastDir && Math.sign(dx) === -swLastDir && Math.abs(dx) >= 4;
      const fresh = Math.abs(dx) > Math.abs(dy) && Math.abs(dx) >= 2 && (other || (gap > 80 && !(fading && gap < 160)));
      if (fresh && busy) {                                           // a new swipe while one is still sliding: kept, taken after it
        if (swQGest !== swGest && swQueue.length < 3) { swQGest = swGest; swQueue.push(Math.sign(dx)); if (!swQT) swQT = setTimeout(swQueueRun, 60); }
        ev.preventDefault(); return;
      }
      if (!fresh) { swQuietUntil = Math.max(swQuietUntil, now + SW_QUIET_AFTER); if (Math.abs(dx) >= Math.abs(dy)) ev.preventDefault(); return; }
      if (swQueue.length) { ev.preventDefault(); if (swQGest !== swGest && swQueue.length < 3) { swQGest = swGest; swQueue.push(Math.sign(dx)); } if (!swQT) swQT = setTimeout(swQueueRun, 60); return; }   // (steps still to take: this one after them)
      swQuietUntil = 0; swAfter = [];
    }
    if (swQGest === swGest) { ev.preventDefault(); return; }         // (the rest of a swipe already kept)
    if (sw && !dx && !dy) { ev.preventDefault(); return swRelease(); }   // the end of the gesture (macOS sends an empty one): the fingers let go
    if (!sw && Math.abs(dx) <= Math.abs(dy)) { ev.preventDefault(); ev.stopImmediatePropagation(); return; }   // up / down: nothing (no tab switching here)
    ev.preventDefault();                                             // not Vivaldi's back / forward swipe
    if (!dx) return;
    if (!sw && !swStart()) return;
    swMove(dx, now);
  }, { capture: true, passive: false });
  function swStart() {
    const stack = document.getElementById("webpage-stack"), b = browserEl();
    if (!stack || !b) return false;
    try { shootPanes(curWs()); } catch (e) {}                       // (this desktop's split panes, photographed while they are drawn)
    if (wsStrip) closeWsStrip(false, !!mission);
    const info = deskInfo && sameWs(deskInfo.ws, curWs()) ? deskInfo : null;
    sw = { stack, b, info, acc: 0, vs: [], dir: 0, inc: [], D: swDist(), timer: 0 };
    if (!info) { const s = sw; desksNow(true).then(i => { if (sw === s && !s.info) { s.info = i; s.dir = 0; swMove(0, performance.now()); } }); }
    const sc = scene();
    const ap = activePage(), apId = ap?.dataset.id;                  // a full-screen page: it slides as it is, on black (no wallpaper)
    const upS = !mcMax && b.hasAttribute("data-ft-desktop") && underId && !awayWs(underId) ? pageOf(underId) : null;
    const apFull = ap && !winOf(apId) && !isStart(ap) && (b.hasAttribute("data-ft-maxpage") || isTiled(ap)) ? shownEl(ap) : null;   // a full-screen page, or a full-screen split
    if (apFull) { apFull.setAttribute("data-vos-swmax", ""); sw.max = apFull; if (sc) sc.children[0].style.visibility = "hidden"; }
    else if (upS?.hasAttribute("data-ft-under")) { const e = shownEl(upS); e.setAttribute("data-vos-swmax", "under"); sw.max = e; if (sc) sc.children[0].style.visibility = "hidden"; }   // a full-screen page under the windows: it slides with them
    else if (cover && sc) sc.children[0].style.visibility = "hidden";   // a window in full view: the same
    swUnmove([...document.querySelectorAll("#webpage-stack [style*='--vos-dx'], #webpage-stack [style*='--vos-in']")]);   // nothing left from a swipe before
    stack.style.removeProperty("--vos-dx"); stack.style.removeProperty("--vos-in");
    b.setAttribute("data-vos-dragdesk", "");
    lookStart();
    sw.dxV = 0; sw.inV = 0; swMovers(sw);
    deskDots(true);
    return true;
  }
  /* BENTO is the space at the far left: from the first desktop, swipe left - Bento on; in Bento,
     swipe right - back to the desktop (Bento off). In Bento there is nothing further left. */
  const BENTO_IN = { bento: true }, BENTO_OUT = { bento: false };
  function swTarget(dir) {
    const i = sw?.info;
    if (!i || i.i < 0) return null;
    const t = i.ds[i.i + dir] || null;
    return t && !("bento" in t) ? t : null;                          // Bento is each desktop's own: a swipe only changes the desktop (never a pull or a Bento switch)
  }
  const isBentoT = t => !!t && "bento" in t;
  function swUnprep() {
    for (const el of sw.inc) {
      if (el.classList.contains("vos-lp-ghost")) { el.remove(); continue; }
      el.removeAttribute("data-vos-incoming"); el.removeAttribute("data-ft-ws-leave"); el.removeAttribute("data-vos-swmax-in");
      if (el.__vosPlaced) { el.__vosPlaced = false; if (!floating.has(el.dataset.id)) unplace(el); }   // a pane laid out for the slide: Vivaldi's own place again
    }
    sw.inc = [];
  }
  function swPrep(dir) {                                             // the desktop that way, beside this one: its windows, or its Launchpad
    swUnprep();
    sw.dir = dir;
    const t = swTarget(dir);
    sw.inV = dir * sw.D;
    const sc = scene(); if (sc) sc.children[1].style.visibility = t && !isBentoT(t) ? "" : "hidden";
    lookIn(null);
    if (!t || isBentoT(t)) return;                                   // Bento: the same windows, tiled - nothing comes in
    const ft = sw.info?.front?.get(String(t.id)), fp = fullOf(ft);  // that desktop shows a full-screen app: it comes in as it is
    if (fp) {
      // a split full screen there (Vivaldi draws it only on the desktop shown): its panes, laid out as it is seen
      const ss = stackRect(), parts = fp.classList.contains("webpageview") && !isTiled(fp) ? splitParts(String(ft.id), ss) : null;
      const els = parts ? parts.map(({ id: pid, r }) => { const pg = pageOf(pid); if (pg) { place(pg, r, ss); pg.__vosPlaced = true; } return pg; }).filter(Boolean) : [fp];
      for (const el of els) { el.setAttribute("data-vos-incoming", ""); el.setAttribute("data-vos-swmax-in", ""); }
      if (sc) sc.children[1].style.visibility = "hidden";
      sw.inc = els;
      return;
    }
    const els = [...floating].filter(id => !minimized.has(id) && sameWs(wsOfTab.get(String(id)), t.id))
      .flatMap(id => [...winEls(id), frames.get(id)]).filter(Boolean);
    lookIn(t.id);                                                    // on its own floor, as you left it (1.0.542: an empty one too)
    if (!els.length) {                                               // no windows there: its Launchpad (a copy, for the slide)
      const lp = document.querySelector("#webpage-stack > .lp-layer.lp-desktop:not(.vos-lp-ghost)");
      if (lp) {
        const g = lp.cloneNode(true);
        g.classList.add("vos-lp-ghost"); g.setAttribute("aria-hidden", "true");
        g.removeAttribute("data-ft-swipe-out"); g.removeAttribute("data-ft-ws-leave"); g.style.removeProperty("visibility"); g.style.removeProperty("translate");
        sw.stack.appendChild(g); els.push(g);
      }
    }
    els.forEach(el => { el.setAttribute("data-vos-incoming", ""); if (!el.classList.contains("vos-lp-ghost")) el.setAttribute("data-ft-ws-leave", ""); });
    sw.inc = els;
  }
  function swMove(d, now) {
    const s = sw;
    s.acc = Math.max(-s.D, Math.min(s.D, s.acc + d));
    if (d) { s.vs.push([now, d / Math.max(4, Math.min(60, now - (s.at || now - 16)))]); s.at = now; while (s.vs.length && now - s.vs[0][0] > 120) s.vs.shift(); }
    const dir = s.acc > 0 ? 1 : s.acc < 0 ? -1 : s.dir;
    if (dir && dir !== s.dir && s.info) { swPrep(dir); swMovers(s); }
    const tg = swTarget(dir), shown = isBentoT(tg) ? s.acc * 0.3 : tg ? s.acc : 0;   // nothing that way (the first or last desktop): it stays still; Bento: a pull
    swSetDx(s, Math.round(shown));
    clearTimeout(s.timer);
    if (Math.abs(s.acc) >= s.D) return swRelease();                  // all the way: there
    // the fingers lifted: the trackpad's momentum follows - each step a little smaller than the one before,
    // smoothly, the same way: settle now (on, or back), as natural scrolling does
    if (d) {
      (s.hist ||= []).push(d); if (s.hist.length > 6) s.hist.shift();
      const h = s.hist;
      if (h.length >= 4 && h.every(x => Math.sign(x) === Math.sign(h[0])) &&
          h.slice(1).every((x, i) => Math.abs(x) <= Math.abs(h[i]) * 0.99 && Math.abs(x) >= Math.abs(h[i]) * 0.7)) return swRelease();
    }
    // a FAST swipe: straight to that desktop (no need to carry it there); a slow one is the hand's - it only follows
    if (dir && swTarget(dir) && Math.abs(s.acc) > 24 && Math.max(0, ...s.vs.map(([, x]) => x * dir)) > SW_FLICK) return swRelease(true);
    s.timer = setTimeout(swRelease, SW_QUIET);                       // the scrolling stopped: let go
  }
  async function swRelease(flick) {
    const s = sw;
    if (!s || s.settling) return;
    clearTimeout(s.timer);
    s.settling = true; swHushAt = performance.now();
    const dir = s.dir, t = swTarget(dir), D = s.D;
    const v = Math.max(0, ...s.vs.map(([, x]) => x * dir));         // px per ms that way, just now
    if (isBentoT(t)) {                                               // Bento: the pull springs back as the windows tile (or untile)
      const goB = Math.abs(s.acc) > D * 0.18 || (v > 0.5 && Math.abs(s.acc) > 30);
      if (s.raf) { cancelAnimationFrame(s.raf); s.raf = 0; }
      const fromB = s.dxV || 0;
      const a = (s.movers || []).map(el => el.animate([{ "--vos-dx": String(fromB) }, { "--vos-dx": "0" }], { duration: 180, easing: "cubic-bezier(0.25, 0.8, 0.3, 1)", fill: "forwards" }))[0] || { finished: Promise.resolve() };
      await Promise.race([a.finished.catch(() => {}), new Promise(r => setTimeout(r, 380))]);
      swClean(s);
      if (goB) bentoToggle(t.bento);
      return;
    }
    // natural: it goes the way it was moving when the fingers lifted - still moving on: on to that desktop; moved back: back
    // let go: where the hand left it - past half way (or still moving on, a good way along): on; else back
    const last = (s.hist || []).slice(-2).reduce((a, x) => a + x, 0) * dir;   // the last steps: on (>0) or back (<0)
    const go = !!t && (flick === true || Math.abs(s.acc) >= D * 0.5 || (Math.abs(s.acc) > D * 0.15 && last > 0 && v > 0.6));
    if (s.raf) { cancelAnimationFrame(s.raf); s.raf = 0; }
    const from = s.dxV || 0, to = go ? dir * D : 0;
    const dist = Math.max(1, Math.abs(to - from));
    // it goes on at the fingers' own speed and only slows down from there (never a pause, then a push): a slow lift
    // takes a little longer to arrive, a fast one is there at once
    const vv = Math.max(0.05, v), ms = Math.round(go ? Math.max(220, Math.min(380, 1.5 * dist / vv)) : Math.max(160, Math.min(300, 1.4 * dist / Math.max(vv, 1.2))));
    const k = vv * ms / dist;                                         // its first speed, as a slope of the curve
    const y1 = Math.max(0.05, Math.min(1, 0.3 * k));
    const ease = go ? `cubic-bezier(0.3, ${y1.toFixed(3)}, 0.35, 1)` : "cubic-bezier(0.25, 0.8, 0.3, 1)";
    s.movers = (s.movers || []).filter(el => el.isConnected);
    const anim = s.movers.map(el => el.animate([{ "--vos-dx": String(from) }, { "--vos-dx": String(to) }], { duration: ms, easing: ease, fill: "forwards" }))[0] || { finished: Promise.resolve(), cancel() {} };
    if (go) {
      swiping = true;
      const out = swItems().filter(el => !s.inc.includes(el));      // this desktop's windows: kept in sight while they slide out
      out.forEach(el => { el.setAttribute("data-vos-out", ""); el.setAttribute("data-ft-ws-leave", ""); });
      s.out = out;
      s.b.setAttribute("data-vos-swipe", dir > 0 ? "next" : "prev");
      dotsMark(s.info.ds.findIndex(w => sameWs(w.id, t.id)));
      // (performance) the slide first, all of it, on the graphics card - then Vivaldi's switch, unseen: its work (pages and
      // splits drawn again) never lands in the middle of the motion
      await Promise.race([anim.finished.catch(() => {}), new Promise(r => setTimeout(r, ms + 150))]);
      const t1 = Date.now();
      // that desktop shows its Launchpad (no window there): it slides in with its wallpaper - caught the moment
      // Vivaldi draws it, before it is ever seen in its place
      const toLp = !s.inc.length || s.inc.every(el => el.classList?.contains("vos-lp-ghost"));
      const join = (el, inc) => {                                   // drawn anew mid-swipe: it rides on the same clock as the rest
        if (!el || s.movers.includes(el)) return;
        if (inc) { el.setAttribute("data-vos-incoming", ""); el.removeAttribute("data-ft-swipe-out"); s.inc.push(el); el.style.setProperty("--vos-in", String(s.inV || dir * D)); }
        else { el.setAttribute("data-vos-out", ""); el.setAttribute("data-ft-ws-leave", ""); s.out.push(el); }
        s.movers.push(el);
        const a = el.animate([{ "--vos-dx": String(from) }, { "--vos-dx": String(to) }], { duration: ms, easing: ease, fill: "forwards" });
        try { a.startTime = anim.startTime; } catch (e) {}
      };
      const lpQ = "#webpage-stack > .lp-layer.lp-desktop:not(.vos-lp-ghost)";
      const outIds = [...new Set(out.map(el => el.dataset.ftFloat || "").filter(Boolean))];
      const inIds = [...new Set(s.inc.map(el => el.dataset?.ftFloat || el.dataset?.ftFor || "").filter(Boolean))];
      let joinQ = false;
      const keep = () => {                                           // what Vivaldi re-draws on the switch keeps sliding (a split it takes apart: its panes)
        joinQ = false;
        if (s.cleaned) return;
        if (toLp) join(document.querySelector(lpQ), true);
        for (const id of outIds) for (const el of winEls(id)) if (el && el.isConnected && !el.hasAttribute("data-vos-out")) join(el, false);
        for (const id of inIds) for (const el of [...winEls(id), frames.get(id)]) if (el && el.isConnected && !el.hasAttribute("data-vos-incoming")) join(el, true);   // a split Vivaldi draws again on arrival: still coming in
      };
      let joinN = 0;
      // 1.0.404 perf: once per frame, before it is painted (a microtask each batch before: Vivaldi's switch sends many in one frame - and a
      // redraw's own changes woke it again - up to 30 full redraws mid-slide)
      const joinGo = () => { if (!joinQ) return; render(); keep(); };
      const watch = new MutationObserver(() => { if (!joinQ && joinN < 30) { joinQ = true; joinN++; requestAnimationFrame(joinGo); setTimeout(joinGo, 50); } });
      watch.observe(s.stack, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
      s.watch = watch;
      setTimeout(() => watch.disconnect(), ms + 2500);
      try {
        await Promise.race([switchWs({ id: t.id, name: t.name }, s.info.list), new Promise(r => setTimeout(r, 2000))]);
        while (Date.now() - t1 < 1500 && !sameWs(curWs(), t.id)) { wsNowAt = 0; await new Promise(r => setTimeout(r, 20)); }
        render();
        keep();
      } catch (e) { wsErr("swipe", e); }
    }
    await Promise.race([anim.finished.catch(() => {}), new Promise(r => setTimeout(r, ms + 200))]);
    for (const el of s.movers || []) el.style.setProperty("--vos-dx", String(Math.round(to)));   // exactly at its place (no last little snap)
    await new Promise(r => requestAnimationFrame(r));
    swClean(s);
    if (go) { swiping = false; deskInfo = null; deskDots(true); arrive(t.id); }
  }
  function swClean(s) {                                              // all in one frame: everything where it really is
    s.cleaned = true; s.watch?.disconnect();
    swQuietUntil = Math.max(swQuietUntil, performance.now() + SW_QUIET_AFTER);   // (what the trackpad still sends: not a new swipe)
    swAfter = []; swLastDir = s.dir || 0;
    s.b.removeAttribute("data-vos-dragdesk");
    if (s.raf) { cancelAnimationFrame(s.raf); s.raf = 0; }
    swUnmove(s.movers || []); s.movers = [];
    s.stack.getAnimations().forEach(a => a.cancel());
    s.stack.style.removeProperty("--vos-dx"); s.stack.style.removeProperty("--vos-in");
    for (const el of s.out || []) { el.removeAttribute("data-vos-out"); el.removeAttribute("data-ft-ws-leave"); }
    sw = s; swUnprep(); sw = null;
    s.max?.removeAttribute("data-vos-swmax");
    s.b.removeAttribute("data-vos-swipe");
    lookEnd(); sceneEnd();
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden && sw && !sw.settling) { const s = sw; clearTimeout(s.timer); swClean(s); } });   // hidden mid-swipe: put back
  /* DESKTOP DOTS: over the Mission Control (Workspaces) button, a small pill shows the desktops of
     this window as dots, the shown one bright, with its name - also while you swipe */
  let dotsEl = null, dotsTimer = 0;
  function dotsSkin(el) {                                            // the address field's own look (its colors, corners, height)
    const af = document.querySelector("#tabs-tabbar-container .UrlBar-AddressField") || document.querySelector(".UrlBar-AddressField");
    if (!af?.offsetHeight) return;
    const cs = getComputedStyle(af), set = (k, v) => { if (v) el.style.setProperty(k, v, "important"); };
    // (its colours come from the same theme colours as the address field - CSS - so they change with it at once)
    set("border-radius", cs.borderTopLeftRadius);
    if (cs.backdropFilter && cs.backdropFilter !== "none") set("backdrop-filter", cs.backdropFilter);
    set("height", af.offsetHeight + "px");
  }
  function dotsLive() {                                              // the address field's look, read once each time it shows (no per-frame work)
    if (dotsEl) dotsSkin(dotsEl);
    return;
    if (dotsLive.on) return;
    dotsLive.on = true;
    const tick = () => {
      if (!dotsEl || dotsEl.hasAttribute("data-out")) { dotsLive.on = false; return; }
      dotsSkin(dotsEl);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  function dotsMark(i) {                                             // light that desktop's dot now
    const row = dotsRow();
    if (row && i >= 0) [...row.children].forEach((d, j) => d.toggleAttribute("data-on", j === i));
  }
  function dotsDraw(info, btn) {
    if (!dotsEl) { dotsEl = document.createElement("div"); dotsEl.className = "vos-ws-dots"; dotsEl.setAttribute("data-out", ""); (browserEl() || document.body).appendChild(dotsEl); }
    const row = document.createElement("div"); row.className = "vos-ws-dots-row";
    info.ds.forEach((w, j) => { const d = document.createElement("i"); if (j === info.i) d.setAttribute("data-on", ""); row.appendChild(d); });
    dotsEl.replaceChildren(row);
    dotsSkin(dotsEl);
    const r = btn.getBoundingClientRect(), w = dotsEl.offsetWidth;   // to the right of the button (or left, at the screen's edge)
    const x = r.right + 6 + w > innerWidth - 4 ? r.left - 6 - w : r.right + 6;
    dotsEl.style.left = Math.round(x) + "px";
    dotsEl.style.top = Math.round(r.top + r.height / 2) + "px";
  }
  async function deskDots(show) {
    if (show) { dotsEl?.setAttribute("data-out", ""); return; }      // (the Workspaces icon shows the desktops now: no pill)
    const btn = document.querySelector(".vos-chain-vosmission");
    if (!show || !btn) { clearTimeout(dotsTimer); dotsTimer = setTimeout(() => { dotsEl?.setAttribute("data-out", ""); }, 600); return; }
    clearTimeout(dotsTimer);
    if (deskInfo && sameWs(deskInfo.ws, curWs())) { dotsDraw(deskInfo, btn); dotsEl.removeAttribute("data-out"); dotsLive(); }   // at once from what is known
    const info = await desksNow(true);
    if ((swiping || sw) && dotsRow()) { dotsEl.removeAttribute("data-out"); dotsLive(); return; }   // a switch under way: its dot is already lit
    dotsDraw(info, btn);
    dotsEl.removeAttribute("data-out");
    dotsLive();
    if (!sw && !btn.matches(":hover")) deskDots(false);
  }
  addEventListener("pointerover", ev => {
    if (document.querySelector("#browser.toolbar-edit-mode") || wsStrip) return;
    const on = ev.target?.closest?.(".vos-chain-vosmission");
    const was = ev.relatedTarget?.closest?.(".vos-chain-vosmission");
    if (on && on !== was) {
      for (const n of [on, ...on.querySelectorAll("[title]")]) if (n.hasAttribute("title")) { n.dataset.vosTitle = n.getAttribute("title"); n.removeAttribute("title"); }
      deskDots(true); desksNow();
    }
  }, true);
  addEventListener("pointerout", ev => {
    const from = ev.target?.closest?.(".vos-chain-vosmission");
    if (from && !from.contains(ev.relatedTarget)) deskDots(false);
  }, true);
  /* Mission Control shows a window smaller by scaling it (the page keeps its size): its
     top-left goes to disp; null: back to normal */
  function missionLook(id, el, disp, r) {
    const f = frames.get(id);
    if (!disp || !mission) {
      for (const n of [el, f]) if (n?.__mt) {
        n.__mt = false; n.style.removeProperty("transform");         // the origin stays while it glides back
        if (!mission) n.style.removeProperty("transform-origin"); else setTimeout(() => { if (!n.__mt) n.style.removeProperty("transform-origin"); }, 270);   // 1.0.401 perf: x0.75 rounded up (was 360) - [data-vos-mission-anim] transform transition
      }
      return;
    }
    const t = `translate(${Math.round(disp.x - r.x)}px, ${Math.round(disp.y - r.y)}px) scale(${disp.k ?? mission.k})`;
    el.__mt = true; setSoft(el, "transform-origin", "0 0"); setSoft(el, "transform", t);
    if (f) { const g = f.hasAttribute("data-ft-grab") ? GRAB : 0; f.__mt = true; setSoft(f, "transform-origin", `${RING}px ${RING + g}px`); setSoft(f, "transform", t); }
  }
  /* 1.0.405: one part of a window (a split's pane, its shell) at box pr inside the window's box r: scaled with the window
     around the window's corner - it lands where it belongs in the window's thumbnail */
  var mtParts = new Set();                           // (parts scaled this way: all let go when Mission Control ends, whatever became of their split - var: a redraw may come before this line)
  function missionLookAt(n, disp, r, pr) {
    if (!n) return;
    if (!disp || !mission) {
      mtParts.delete(n);
      if (n.__mt) { n.__mt = false; n.style.removeProperty("transform"); if (!mission) n.style.removeProperty("transform-origin"); else setTimeout(() => { if (!n.__mt) n.style.removeProperty("transform-origin"); }, 270); }
      return;
    }
    const k = disp.k ?? mission.k;
    const tx = disp.x + (pr.x - r.x) * k - pr.x, ty = disp.y + (pr.y - r.y) * k - pr.y;
    n.__mt = true; mtParts.add(n); setSoft(n, "transform-origin", "0 0"); setSoft(n, "transform", `translate(${Math.round(tx)}px, ${Math.round(ty)}px) scale(${k})`);
  }
  function missionPartsOff() { if (!mission && mtParts?.size) for (const n of [...mtParts]) missionLookAt(n, null); }
  /* Mission Control over a full-screen page: the page gets smaller too, as a window does
     (scaled, not resized), on the wallpaper below the panel; a click goes back into it */
  let mcMax = null;
  function missionMax(s, slots) {
    const b = browserEl(), sl = mission && underId ? slots?.get(underId) : null;
    const page = sl ? pageOf(underId) : null;
    if (mcMax && mcMax !== page) {
      const o = mcMax; mcMax = null;
      o.style.removeProperty("transform"); o.removeAttribute("data-vos-mc-max");
      setTimeout(() => { if (mcMax !== o) o.style.removeProperty("transform-origin"); }, 270);   // 1.0.401 perf: x0.75 rounded up (360, 340 -> 270, 260)
      if (!page) setTimeout(() => { if (!mcMax) b?.removeAttribute("data-vos-mc-maxpage"); }, 260);   // the wallpaper stays while it glides back
    }
    if (!page) return;
    mcMax = page; page.setAttribute("data-vos-mc-max", ""); b.setAttribute("data-vos-mc-maxpage", "");
    setSoft(page, "transform-origin", "0 0");
    setSoft(page, "transform", `translate(${Math.round(sl.x)}px, ${Math.round(sl.y)}px) scale(${sl.k.toFixed(4)})`);
  }
  /* Mission Control: the full-screen app is picked up like a window - onto another desktop (or New);
     a click goes back into it */
  function mcMaxDrag(ev, page) {
    const id = page.dataset.id, pid = ev.pointerId, sx = ev.clientX, sy = ev.clientY;
    const icon = mcIcons?.querySelector(`[data-id="${CSS.escape(id)}"]`);
    let moved = false, card = null, last = [0, 0], at = null, box0 = null; const hK = { k: 1, to: 1 };
    const paint = () => { if (!at) return; const dx = at[0] - sx + (1 - hK.k) * (sx - box0.left), dy = at[1] - sy + (1 - hK.k) * (sy - box0.top); last = [dx, dy]; page.style.setProperty("translate", `${dx}px ${dy}px`, "important"); page.style.setProperty("scale", String(+hK.k.toFixed(4)), "important"); };
    const move = e => {
      if (e.pointerId !== pid) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      if (!moved) { liftOn(id); page.setAttribute("data-vos-lifted", ""); const m = new DOMMatrix(getComputedStyle(page).transform), q = page.getBoundingClientRect(); box0 = { left: q.left - m.e, top: q.top - m.f }; }   // (its box before Mission Control's own transform: the pivot)
      moved = true; at = [e.clientX, e.clientY]; paint();
      { const r = page.getBoundingClientRect(), k = heldScale(e.clientX, e.clientY), w = r.width / hK.k; easeHeld(hK, k ? Math.min(1, k * stackRect().width / w) : 1, () => { if (at) paint(); }); }
      page.setAttribute("data-vos-mc-held", ""); icon?.setAttribute("data-held", "");
      const c = document.elementsFromPoint(e.clientX, e.clientY).find(n => n.classList?.contains("vos-ws-card") && !n.hasAttribute("data-current")) || null;
      if (c !== card) { card?.removeAttribute("data-drop"); card = c; card?.setAttribute("data-drop", ""); }
    };
    const up = e => {
      if (e.pointerId !== pid) return;
      removeEventListener("pointermove", move, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true);
      card?.removeAttribute("data-drop"); hK.end = true; cancelAnimationFrame(hK.raf); at = null; const s1 = String(+hK.k.toFixed(4)); page.style.removeProperty("scale");
      if (!moved) { icon?.removeAttribute("data-held"); closeWsStrip(); if (activePage()?.dataset.id !== id) { activate(id); render(); } return; }
      const done = () => { liftOff(); page.getAnimations().forEach(a => a.cancel()); page.style.removeProperty("translate"); page.removeAttribute("data-vos-mc-held"); icon?.removeAttribute("data-held"); };
      if (card && e.type === "pointerup") {
        const list = wsStrip?.__list || [];
        const box = (card.querySelector(".vos-ws-mini") || card).getBoundingClientRect(), pr = page.getBoundingClientRect();
        const tx = last[0] + box.left + box.width / 2 - (pr.left + pr.width / 2), ty = last[1] + box.top + box.height / 2 - (pr.top + pr.height / 2);
        page.animate([{ translate: `${last[0]}px ${last[1]}px`, opacity: 1, scale: s1 }, { translate: `${tx}px ${ty}px`, opacity: 0, scale: String(Math.min(.25, +s1)) }],
                     { duration: 180, easing: "cubic-bezier(0.32, 0.72, 0, 1)", fill: "forwards" });   // 1.0.401 perf: x0.75 (was 240)
        const isNew = card.classList.contains("vos-ws-more");
        const ws = isNew ? null : (list.find(w => String(w.id) === card.dataset.ws)?.id ?? null);
        if (!isNew) {                                                // its picture moves into that desktop's card
          const mini = wsStrip?.querySelector(`.vos-ws-card[data-current] .vos-ws-full`);
          card.querySelector(".vos-ws-empty")?.remove();
          if (mini) card.querySelector(".vos-ws-mini")?.prepend(mini);
        }
        setTimeout(async () => {
          try { if (isNew) { closeWsStrip(); await toNewDeskNow(id, list); } else { underId = null; await toDesk(id, ws); } }
          catch (err) { wsErr("move", err); }
          finally { setTimeout(done, 300); queueRender(); }
        }, 190);                                                     // 1.0.401 perf: x0.75 rounded up (was 250) - after its 180ms fly
        return;
      }
      offWhenDone(page.animate([{ translate: `${last[0]}px ${last[1]}px`, scale: s1 }, { translate: "0px 0px", scale: "1" }], { duration: 165, easing: "cubic-bezier(0.25, 0.8, 0.3, 1)" }));   // 1.0.401 perf: x0.75 (was 220)
      page.style.removeProperty("translate"); page.removeAttribute("data-vos-mc-held"); icon?.removeAttribute("data-held"); liftOff();
    };
    addEventListener("pointermove", move, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
  }
  /* Mission Control: each window's app icon sits on its lower edge, as in macOS */
  let mcIcons = null;
  function missionIcons(slots, s) {
    if (!mission || !slots?.size || mission.frozen) {
      if (mcIcons) { const box = mcIcons; mcIcons = null; box.setAttribute("data-out", ""); setTimeout(() => box.remove(), 300); }   // 1.0.401 perf: x0.75 rounded up (was 180) - .vos-mc-icons[data-out]
      return;
    }
    if (!mcIcons) { mcIcons = document.createElement("div"); mcIcons.className = "vos-mc-icons"; (browserEl() || document.body).appendChild(mcIcons); }
    const seen = new Set();
    for (const [id, sl] of slots) {
      /* 1.0.405: a split: EVERY app in it has its icon, side by side under its thumbnail (only the one in front had one) */
      const vs = vSplit(id), mem = vs ? vs.pages.map(p => p.dataset.id) : groupFloat.has(id) ? membersOf(pageOf(id)) : [];
      const ids = (mem.length > 1 ? mem : [splitFocus.get(id) || id]).filter(m => mission.urls?.get(String(m)) || (m === id || m === splitFocus.get(id)) && mission.urls?.get(String(id)));
      const r = sl.r || pxRect(id, s), cx = s.left + sl.x + r.w * sl.k / 2, by = s.top + sl.y + r.h * sl.k;
      ids.forEach((m, i) => {
        const url = mission.urls?.get(String(m)) || mission.urls?.get(String(id));
        if (!url) return;
        const key = ids.length > 1 ? `${id}:${m}` : String(id);
        seen.add(key);
        let ic = mcIcons.querySelector(`[data-id="${CSS.escape(key)}"]`);
        if (!ic) { ic = document.createElement("div"); ic.className = "vos-mc-icon"; ic.dataset.id = key; ic.innerHTML = `<img alt="" decoding="async">`; ic.firstChild.src = favicon(url); mcIcons.appendChild(ic); }
        const off = (i - (ids.length - 1) / 2) * 50;                 // (44px circles, 6px apart, centred under the window)
        ic.style.setProperty("translate", `${Math.round(cx - 22 + off)}px ${Math.round(by - 22)}px`);
        ic.toggleAttribute("data-held", missionDrag?.id === id);
      });
    }
    for (const ic of [...mcIcons.children]) if (!seen.has(ic.dataset.id)) ic.remove();
  }
  /* Mission Control: a window let go on a desktop shrinks into its thumbnail, then moves there */
  function flyInto(id, el, card, held, then) {
    const box = card.querySelector(".vos-ws-mini") || card, f = frames.get(id);
    const er = el.getBoundingClientRect(), cr = box.getBoundingClientRect();
    if (!er.width || !cr.width) return then();
    if (held) missionDrag = held;                                   // it stays where it was let go meanwhile
    const sc = Math.max(0.04, Math.min(1, cr.width * 0.4 / er.width));
    const dx = cr.left + cr.width / 2 - (er.left + er.width * sc / 2), dy = cr.top + cr.height / 2 - (er.top + er.height * sc / 2);
    const opts = { duration: 195, easing: "cubic-bezier(0.32, 0.72, 0, 1)", fill: "forwards" };   // 1.0.401 perf: x0.75 (was 260)
    f?.animate([{ filter: "opacity(1)" }, { filter: "opacity(0)" }], { duration: 120, fill: "forwards" });
    let fired = false;
    const fire = () => {
        if (fired) return; fired = true;                             // once: the animation's end, or the timer (no frames)
        if (missionDrag?.id === id) missionDrag = null;
        then();
        setTimeout(() => { el.getAnimations().forEach(a => a.cancel()); f?.getAnimations().forEach(a => a.cancel()); }, 700);   // gone from this desktop by then
    };
    el.animate([{ translate: "0px 0px", scale: "1", filter: "opacity(1)" },
                { translate: `${Math.round(dx)}px ${Math.round(dy)}px`, scale: String(sc), filter: "opacity(0)" }], opts)
      .finished.catch(() => {}).then(fire);
    setTimeout(fire, opts.duration + 150);
  }
  function missionGlide() {                           // the windows glide to their new places (not jump)
    const b = browserEl();
    b?.setAttribute("data-vos-mission-anim", "");
    clearTimeout(missionMode.t); missionMode.t = setTimeout(() => b?.removeAttribute("data-vos-mission-anim"), 310);   // 1.0.401 perf: x0.75 rounded up (was 340) - its 0.26s transitions
  }
  /* IN AND OUT OF MISSION CONTROL: one move per window, from where you see it to where it belongs - its floor's size and
     place, its light. (Before, the place glided but the floor's size came at once, around another point, and settled only
     when the glide was over: the windows of other floors jumped on the way back.) Every box is read once before and once
     after; a window that is out of sight there fades where it is */
  const MC_MOVE = { duration: 280, easing: "linear(0 0%, 0 17.86%, 0.0339 18.48%, 0.0954 19.61%, 0.1736 21.08%, 0.2633 22.81%, 0.3595 24.78%, 0.4568 26.96%, 0.5496 29.33%, 0.6337 31.88%, 0.7063 34.59%, 0.7671 37.45%, 0.8168 40.46%, 0.8569 43.61%, 0.8891 46.90%, 0.9148 50.31%, 0.9353 53.85%, 0.9515 57.51%, 0.9643 61.29%, 0.9743 65.17%, 0.9821 69.17%, 0.9880 73.28%, 0.9923 77.48%, 0.9955 81.79%, 0.9977 86.20%, 0.9991 90.71%, 0.9998 95.31%, 1.0000 100.00%)" };   // (css --vos-go-mc: STILL WHILE IT MOVES)
  function mcParts() {
    const out = new Set();
    for (const id of floating) { if (minimized.has(id) || awayWs(id)) continue;
      const el = targetOf(pageOf(id)); if (!el) continue;
      for (const e of splitEls(id, el)) out.add(e);
      const f = frames.get(id); if (f) out.add(f); }
    if (mcMax) out.add(mcMax); else if (underId && !awayWs(underId) && !winOf(underId)) { const p = pageOf(underId); if (p && !isStart(p) && !isTiled(p)) out.add(p); }
    return out;
  }
  const mcSeen = cs => cs.visibility !== "hidden" && cs.display !== "none" && !/opacity\(0\)/.test(cs.filter);
  function mcGlide(b, change) {
    const was = new Map(), light = id => mission || !id || pip.includes(id) ? 1 : 1, wid = e => e.dataset?.ftFloat || e.dataset?.ftFor || null;
    const t = [performance.now()], T = i => { t[i] = performance.now(); if (i === 4) perf.mcGlide = t.slice(1).map((x, j) => +(x - t[j]).toFixed(1)); };   // (Q.perf: read, redraw, read, start)
    for (const e of mcParts()) { const r = e.getBoundingClientRect(); was.set(e, { r, on: r.width > 1 && mcSeen(getComputedStyle(e)), k: light(wid(e)) }); }
    for (const e of was.keys()) if (e.__mcA) { e.__mcA.cancel(); e.__mcA = null; }
    b.setAttribute("data-vos-mc-still", "");                         // (the new look at once: the one move below is all that shows)
    T(1); change(); T(2);
    const now = [], ways = new Map();
    for (const e of mcParts()) {
      const w = was.get(e); if (!w || !w.r.width) continue;
      const cs = getComputedStyle(e), l = e.getBoundingClientRect(), on = l.width > 1 && mcSeen(cs);
      if (!w.on && !on) continue;
      if (!on && e.classList.contains("ft-frame")) continue;   // (a frame leaving is hidden at once: nothing to fade)
      const m = cs.transform === "none" ? null : new DOMMatrixReadOnly(cs.transform), sc = parseFloat(cs.scale) || 1, [ox, oy] = cs.transformOrigin.split(" ").map(parseFloat);
      const k = m ? m.a : 1, tx = m ? m.e : 0, ty = m ? m.f : 0;
      // 1.0.566: a page's window comes out of its place in the page, and goes back into it (home: its own box on the desktop, as it is out of sight)
      const home = on ? w.r : l, id = wid(e), pg = on !== w.on && id && home.width > 1 && floorsOn !== false ? slotOf(floorOf.get(id) || 0) : 0; if (pg && !ways.has(pg)) ways.set(pg, orgTo(pg));
      const way = pg ? ways.get(pg) : null, from = way ? { left: way.x(home.left), top: way.y(home.top), width: home.width * way.k, height: home.height * way.k } : null;
      now.push({ e, w, l, on, from, ox, oy, sc, bx: l.left - (ox + sc * tx - sc * k * ox), by: l.top - (oy + sc * ty - sc * k * oy), W: e.offsetWidth || l.width, H: e.offsetHeight || l.height });
    }
    T(3);
    for (const { e, w, l, on, from, ox, oy, sc, bx, by, W, H } of now) {
      // only transform moves, around the window's own origin and within its floor's size: an origin or a size in the steps would keep the move off the graphics chip
      const at = (q, z = 1) => { const kx = q.width / W * z / sc, ky = q.height / H * z / sc, x = q.left + q.width * (1 - z) / 2, y = q.top + q.height * (1 - z) / 2;
        return { transform: `translate(${((x - bx - ox) / sc + kx * ox).toFixed(2)}px, ${((y - by - oy) / sc + ky * oy).toFixed(2)}px) scale(${kx.toFixed(5)}, ${ky.toFixed(5)})` }; };
      let a;
      if (on && w.on) { const lit = mission && w.k < 1 ? w.k : 1;      // (in: it leaves the dim; out: the dim itself comes over it)
        if (lit === 1 && Math.abs(w.r.left - l.left) < 1 && Math.abs(w.r.top - l.top) < 1 && Math.abs(w.r.width - l.width) < 1) continue;
        a = e.animate([{ ...at(w.r), ...(lit < 1 ? { filter: `opacity(${lit})` } : {}) }, { ...at(l), ...(lit < 1 ? { filter: "opacity(1)" } : {}) }], MC_MOVE);
      } else if (on && from) a = e.animate([{ ...at(from), filter: "opacity(0)" }, { filter: "opacity(1)", offset: .15 }, { ...at(l), filter: "opacity(1)" }], MC_MOVE);
      else if (from) { e.setAttribute("data-vos-mc-out", ""); a = e.animate([{ ...at(w.r), filter: "opacity(1)" }, { filter: "opacity(1)", offset: .7 }, { ...at(from), filter: "opacity(0)" }], { ...MC_MOVE, fill: "forwards" }); }
      else if (on) a = e.animate([{ ...at(l, 0.92), filter: "opacity(0)" }, { ...at(l), filter: "opacity(1)" }], MC_MOVE);
      else { e.setAttribute("data-vos-mc-out", "");                   // another floor's, out of sight there
        a = e.animate([{ ...at(w.r), filter: "opacity(1)" }, { ...at(w.r, 0.94), filter: "opacity(0)" }], { duration: 280, easing: "linear(0 0%, 0 17.86%, 0.1162 21.68%, 0.2253 25.51%, 0.3286 29.34%, 0.4263 33.16%, 0.5184 36.99%, 0.6046 40.82%, 0.6846 44.64%, 0.7579 48.47%, 0.8237 52.30%, 0.8812 56.12%, 0.9293 59.95%, 0.9666 63.78%, 0.9911 67.60%, 1.0000 71.43%, 1 100%)", fill: "forwards" }); }
      e.__mcA = a; const end = () => { if (e.__mcA !== a) return; e.__mcA = null;
        if (on) return a.cancel();                       // (offWhenDone)
        e.setAttribute("data-vos-mc-gone", ""); e.removeAttribute("data-vos-mc-out"); a.cancel();   // (faded: out of sight at once - not a frame of it again)
        requestAnimationFrame(() => requestAnimationFrame(() => e.removeAttribute("data-vos-mc-gone"))); };
      a.onfinish = on ? end : () => setTimeout(end, 150);   // (the faded ones are put away once all is still: hiding a page holds the next frames up to 66 ms)
      a.oncancel = () => { if (e.__mcA === a || !e.__mcA) e.removeAttribute("data-vos-mc-out"); };
    }
    const gone = now.find(x => !x.on); if (gone) void getComputedStyle(gone.e).visibility;   // (shown while it fades: settled before the transitions are back)
    b.removeAttribute("data-vos-mc-still"); T(4);
  }
  function missionMode(m, instant) {
    if (!m && !mission) return;
    const b = browserEl(), turn = !!m !== !!mission, go = () => { mission = m; b?.toggleAttribute("data-vos-mission", !!m); if (orgUi) orgUi.inert = !!m; render(); };
    if (instant || !b) return go();
    if (!turn) { missionGlide(); return go(); }
    b.setAttribute("data-vos-mission-anim", ""); clearTimeout(missionMode.t); missionMode.t = setTimeout(() => b.removeAttribute("data-vos-mission-anim"), 310);   // (light shadows while they move)
    if (calm.matches) return go();
    stillFor(320); mcGlide(b, go);
  }
  /* the desktops panel unrolls from the top: its box (the strip) comes down over it while the panel, inside, is held where it
     is - two moves the graphics chip does alone (1.0.542: was a clip-path, drawn on the main thread at every step) */
  function panelRoll(strip, panel, open, how) {
    const r = panel.getBoundingClientRect(), t = strip.getBoundingClientRect().top, H = r.bottom - t, keep = [strip.style.cssText, panel.style.cssText];
    const S = (e, o) => { for (const [k, v] of Object.entries(o)) e.style.setProperty(k, v, "important"); };
    S(strip, { left: r.left + "px", right: "auto", width: r.width + "px", "padding-bottom": "0px", "border-radius": "0 0 20px 20px" });
    S(panel, { width: r.width + "px", "max-width": "none", "box-sizing": "border-box", margin: `${r.top - t}px 0 0 0` });
    const up = { transform: `translateY(${-H}px)` }, down = { transform: `translateY(${H}px)` }, no = { transform: "translateY(0px)" };
    const a = strip.animate(open ? [up, no] : [no, up], how); panel.animate(open ? [down, no] : [no, down], how);
    if (open) a.finished.catch(() => {}).then(() => { [strip.style.cssText, panel.style.cssText] = keep; for (const e of [strip, panel]) for (const x of e.getAnimations()) x.cancel(); });
    return a;
  }
  let wsClosedAt = 0;                                // 1.0.405: when it last closed (the tap that closed it never opens it again)
  function closeWsStrip(instant, keepMission) {
    if (!wsStrip) return;
    const st = wsStrip; wsStrip = null; wsClosedAt = Date.now();
    if (st.contains(document.activeElement)) try { st.__prevFocus?.isConnected && st.__prevFocus.focus({ preventScroll: true }); } catch (e) {}   // 1.0.469: the keyboard back where it was
    if (!keepMission) missionMode(null, instant);                    // a swipe: the small windows slide out as they are
    if (instant) {                                                  // a swipe follows: gone at once
      st.__back?.remove(); closeWsMenu(); st.remove();
      removeEventListener("keydown", wsKey, true); removeEventListener("pointerdown", wsOut, true);
      return;
    }
    st.__back?.remove(); closeWsMenu();
    removeEventListener("keydown", wsKey, true);
    removeEventListener("pointerdown", wsOut, true);
    const pn = st.querySelector(".vos-ws-panel") || st;            // back up, under the tab bar
    st.querySelector(".vos-ws-row")?.animate([{ transform: "none", opacity: 1 }, { transform: "translateY(-16px)", opacity: 0 }], { duration: 280, easing: "linear(0 0%, 0 17.86%, 0.0120 22.32%, 0.0445 26.79%, 0.0935 31.25%, 0.1562 35.71%, 0.2306 40.18%, 0.3154 44.64%, 0.4093 49.11%, 0.5117 53.57%, 0.6219 58.04%, 0.7397 62.50%, 0.8652 66.96%, 1.0000 71.43%, 1 100%)", fill: "forwards" });
    panelRoll(st, pn, false, { duration: 280, easing: "linear(0 0%, 0 17.86%, 0.0032 21.54%, 0.0128 25.22%, 0.0288 28.91%, 0.0510 32.59%, 0.0796 36.27%, 0.1148 39.96%, 0.1568 43.64%, 0.2059 47.32%, 0.2627 51.00%, 0.3278 54.69%, 0.4023 58.37%, 0.4874 62.05%, 0.5853 65.74%, 0.6991 69.42%, 0.8340 73.10%, 1.0000 76.79%, 1 100%)", fill: "forwards" })
      .finished.catch(() => {}).then(() => st.remove()) && setTimeout(() => st.remove(), 2500);
  }
  // a click outside the strip closes it - its own right-click menu and the Workspaces button are not outside
  const wsOut = ev => { if (wsStrip && ev.target !== wsStrip.__back && !wsStrip.contains(ev.target) && !ev.target?.closest?.(WS_BTN + ", .vos-ws-menu, .vos-chain-vosmission")) closeWsStrip(); };   // (1.0.405: the Mission Control button is not outside - pressed, it closed it and its click opened it again; now its click closes it)
  const wsKey = ev => {
    // 1.0.469: the keyboard - Enter or Space opens the desktop in focus, the arrows go along the row (Esc below closes)
    const fc = document.activeElement, card = wsStrip && fc?.classList?.contains("vos-ws-card") && wsStrip.contains(fc) ? fc : null;
    if (card && !ev.target?.closest?.("input, textarea, [contenteditable]")) {
      if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ev.stopPropagation(); card.click(); return; }
      if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
        const all = [...wsStrip.querySelectorAll(".vos-ws-card")], i = all.indexOf(card) + (ev.key === "ArrowRight" ? 1 : -1);
        if (all[i]) { ev.preventDefault(); ev.stopPropagation(); all[i].focus(); }
        return;
      }
    }
    if (ev.key !== "Escape" || !wsStrip) return;
    ev.preventDefault(); ev.stopPropagation();
    if (wsMenuEl) closeWsMenu(); else closeWsStrip();             // the menu first, then the strip
  };
  let wsOpening = false;                              // a second click while it opens: not a second panel
  async function openWsStrip() {
    if (wsStrip) return closeWsStrip();
    if (wsOpening) return;
    wsOpening = true;
    try { await openWsStripNow(); } finally { wsOpening = false; }
  }
  async function openWsStripNow(opts) {                            // opts.refresh: redrawn in place (opts.born: a desktop just made)
    if (wsStrip && !opts?.refresh) return;
    const list = (await prefGet("vivaldi.workspaces.list")) || [];
    defaultIcons(list);
    const tabs = await tabsQuery({ currentWindow: true });
    if (await noDefault(list, tabs)) return new Promise(r => setTimeout(() => r(openWsStripNow(opts)), 350));   // made "Desktop 1": open with it (the caller waits for it)
    const urls = new Map((tabs || []).map(t => [String(t.id), t.url || t.pendingUrl || ""]));
    const info = new Map((tabs || []).map(t => [String(t.id), t]));
    const fronts = deskFronts(tabs);
    const ss = stackRect(), cur = curWs();
    const wall = getComputedStyle(browserEl()).getPropertyValue("--browserBackgroundImage").trim();
    const mine = await myDesks(list, tabs, cur);
    const loose = !list.length && (tabs || []).some(t => !t.pinned && wsOfTab.has(String(t.id)) && wsOfTab.get(String(t.id)) == null);   // a "Desktop" card only before any desktop exists
    const spaces = [...(loose ? [{ id: null, name: "Desktop", icon: null }] : []), ...list.filter(w => mine.has(String(w.id))).map(w => ({ id: w.id, name: w.name || "Workspace", icon: w.icon, emoji: w.emoji }))];
    const cardW = Math.round(Math.min(220, 128 * (ss.width / Math.max(1, ss.height))));   // at most 128px high

    const strip = document.createElement("div");
    strip.className = "vos-ws-strip";                               // a clip starting at the tab bar's lower edge
    const panel = document.createElement("div");
    panel.className = "vos-ws-panel";                               // slides out from under the tab bar
    strip.appendChild(panel);
    const row = document.createElement("div");
    row.className = "vos-ws-row";
    panel.appendChild(row);
    for (const sp of spaces) {
      const card = document.createElement("div");
      card.className = "vos-ws-card"; card.tabIndex = 0; card.setAttribute("role", "button");
      const same = (a, b) => (a == null && b == null) || a === b || String(a) === String(b);
      if (same(sp.id, cur)) card.setAttribute("data-current", "");
      const mini = document.createElement("div");
      mini.className = "vos-ws-mini";
      mini.style.aspectRatio = `${Math.max(1, ss.width)} / ${Math.max(1, ss.height)}`;
      card.style.setProperty("flex-basis", cardW + "px", "important");
      card.style.setProperty("width", cardW + "px", "important");
      if (wall && wall !== "none") mini.style.backgroundImage = wall;
      // its windows, where they are (the front ones on top)
      const bE = browserEl(), here = same(sp.id, cur);
      const apH = here ? activePage() : null, splitHere = !!apH && !bE.hasAttribute("data-ft-desktop") && isTiled(apH) && !winOf(apH.dataset.id) && !isStart(apH);   // a split shown full screen, here
      const fullId = here ? (bE.hasAttribute("data-ft-maxpage") || splitHere ? apH?.dataset.id : bE.hasAttribute("data-ft-desktop") && underId && !awayWs(underId) && pageOf(underId)?.hasAttribute("data-ft-under") ? underId : null)
                          : (fullOf(fronts.get(String(sp.id))) ? String(fronts.get(String(sp.id)).id) : null);
      const onlyFull = !!fullId && (!here || bE.hasAttribute("data-ft-maxpage") || splitHere);   // a full-screen app in front: only it
      const parts = fullId ? splitParts(fullId, ss) : null;
      if (parts) for (const { id: pid, r } of parts) {                 // a full-screen split: its panes, as they are seen
        const w = document.createElement("div");
        w.className = "vos-ws-win vos-ws-pane"; w.dataset.tab = String(pid);
        Object.assign(w.style, { left: (r.x / ss.width * 100) + "%", top: (r.y / ss.height * 100) + "%", width: (r.w / ss.width * 100) + "%", height: (r.h / ss.height * 100) + "%" });
        const t = info.get(String(pid));
        if (t?.url) { const im = document.createElement("img"); im.src = favicon(t.url); im.alt = ""; w.appendChild(im); }
        pagePicture(w, Number(pid), r);
        mini.appendChild(w);
      }
      else if (fullId) {
        const w = document.createElement("div");
        w.className = "vos-ws-win vos-ws-full"; w.dataset.tab = String(fullId);
        Object.assign(w.style, { left: "0%", top: "0%", width: "100%", height: "100%" });
        const t = info.get(String(fullId));
        if (t?.url) { const im = document.createElement("img"); im.src = favicon(t.url); im.alt = ""; w.appendChild(im); }
        pagePicture(w, Number(fullId), { x: 0, y: 0, w: ss.width, h: ss.height });
        mini.appendChild(w);
      }
      const wins = onlyFull ? [] : [...zOrder].filter(id => floating.has(id) && !minimized.has(id) && wsOfTab.has(String(id)) && same(wsOfTab.get(String(id)), sp.id));
      const deskFloor = floorsOn === false ? 0 : floorNow[sp.id == null ? "default" : String(sp.id)] || 0;
      mini.dataset.floor = deskFloor;
      for (const id of wins) {
        const seen = same(sp.id, cur) ? null : deskLook?.get(sp.id == null ? "default" : String(sp.id)), was = seen?.map.get(id);
        const r = same(sp.id, cur) ? pxRect(id, ss) : was && was.pin === pip.includes(id) && seen.w === ss.width && seen.h === ss.height ? was.r   // as you last saw it there
          : pip.includes(id) ? pipSide((pipCorner.get(id) || "bl")[1], ss, sp.id).get(id)   // pinned there: pinned in its preview
          : (otherTiles(sp.id, ss).get(id) || (() => { const f = frac[id]; return f ? { x: f.x * ss.width, y: f.y * ss.height, w: f.w * ss.width, h: f.h * ss.height } : null; })());
        if (!r) continue;
        const w = document.createElement("div");
        w.className = "vos-ws-win"; w.dataset.tab = String(id);
        if (floorsOn !== false && !pip.includes(id) && (floorOf.get(id) || 0) !== deskFloor) w.setAttribute("data-off-floor", "");   // (beta) only the floor you are on there (and the pinned apps)
        Object.assign(w.style, { left: (r.x / ss.width * 100) + "%", top: (r.y / ss.height * 100) + "%", width: (r.w / ss.width * 100) + "%", height: (r.h / ss.height * 100) + "%" });
        const t = info.get(String(id));
        if (t?.url) { const im = document.createElement("img"); im.src = favicon(t.url); im.alt = ""; w.appendChild(im); }
        pagePicture(w, Number(id), r);                               // the web page itself (Vivaldi's tab thumbnail)
        mini.appendChild(w);
      }
      if (!mini.querySelector(".vos-ws-win:not([data-off-floor])")) { const e = document.createElement("span"); e.className = "vos-ws-empty"; e.textContent = "No windows"; mini.appendChild(e); }
      card.appendChild(mini);
      const label = document.createElement("div");
      label.className = "vos-ws-label";
      const nm = document.createElement("span"); nm.className = "vos-ws-name"; nm.textContent = sp.name; label.appendChild(nm);
      if (sp.id != null) nm.__edit = editableName(nm, sp);          // click the name to rename it (Default is Vivaldi's own)
      card.appendChild(label);
      if (sp.id != null) {
        card.dataset.ws = String(sp.id);
        card.addEventListener("contextmenu", ev => { ev.preventDefault(); ev.stopPropagation(); wsMenu(sp, card, ev.clientX, ev.clientY, tabs, list); });
        if (spaces.filter(x => x.id != null).length > 1) {           // a hover X deletes it (its windows go to the nearest desktop)
          const x = document.createElement("button"); x.type = "button"; x.className = "vos-ws-close"; x.title = "Delete desktop";
          x.innerHTML = '<svg viewBox="0 0 12 12"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
          x.addEventListener("pointerdown", ev => ev.stopPropagation());
          x.addEventListener("click", ev => { ev.stopPropagation(); ev.preventDefault(); card.style.opacity = "0.4"; deskDelete(sp, list, true); });
          card.appendChild(x);
        }
      }
      card.addEventListener("click", ev => {
        if (card.__dragged) { card.__dragged = false; ev.stopPropagation(); return; }   // it was a drag, not a click
        if (ev.target.closest(".vos-ws-input, .vos-ws-name")) return;   // the name: renaming, not switching
        ev.stopPropagation();
        if (same(sp.id, cur)) return closeWsStrip();
        const order = [...row.querySelectorAll(".vos-ws-card[data-ws]")];
        const dir = order.indexOf(card) - order.findIndex(c => c.hasAttribute("data-current"));
        closeWsStrip(false, true);                                   // the panel slides up as the windows swipe
        swipeTo(sp, list, dir >= 0 ? 1 : -1);
      });
      row.appendChild(card);
    }
    wsWindowDrag(row, list);                                          // a small window onto another desktop (first: it wins)
    wsReorder(row, list);
    // New: another desktop (a workspace), and you are on it
    const more = document.createElement("div");
    more.className = "vos-ws-card vos-ws-more"; more.tabIndex = 0; more.setAttribute("role", "button");
    more.innerHTML = '<div class="vos-ws-mini"><span class="vos-ws-plus">+</span></div><div class="vos-ws-label"><span>New</span></div>';
    more.querySelector(".vos-ws-mini").style.aspectRatio = `${Math.max(1, ss.width)} / ${Math.max(1, ss.height)}`;
    more.style.setProperty("flex-basis", cardW + "px", "important");
    more.style.setProperty("width", cardW + "px", "important");
    more.addEventListener("click", async ev => {                    // a new desktop joins the row - you stay here
      ev.stopPropagation();
      if (more.__busy) return;
      const p = newDesk(list, true);
      if (!p) { closeWsStrip(); openVivaldiWs(false); return; }     // fallback: Vivaldi's own list (its New button)
      more.__busy = true;
      const id = await p;
      deskInfo = null;
      if (id === undefined || wsStrip !== strip) { more.__busy = false; return; }
      for (let i = 0; i < 20; i++) {                                 // Vivaldi has saved it
        if (((await prefGet("vivaldi.workspaces.list")) || []).some(w => sameWs(w.id, id))) break;
        await new Promise(r => setTimeout(r, 50));
      }
      if (wsStrip !== strip || wsOpening) { more.__busy = false; return; }
      wsOpening = true;
      try { await openWsStripNow({ refresh: true, born: id }); } finally { wsOpening = false; }
    });
    row.appendChild(more);

    panel.addEventListener("pointerdown", ev => ev.stopPropagation());
    const back = document.createElement("div");                    // clicking anywhere else closes it (also over a page)
    back.className = "vos-ws-back";
    back.addEventListener("pointerdown", ev => {
      ev.preventDefault(); ev.stopPropagation();
      if (wsMenuEl) return closeWsMenu();                           // a menu open: that closes first, the strip stays
      if (mission) {                                                // Mission Control: a window under it - pick it up
        const under = document.elementsFromPoint(ev.clientX, ev.clientY).find(n => n !== back && !n.closest?.(".vos-ws-strip"));
        const fr = under?.closest?.(".ft-frame");
        const w = under?.closest?.("[data-ft-float]") || (fr ? targetOf(pageOf(fr.dataset.ftFor)) : null);
        if (w?.hasAttribute("data-ft-float") && !w.hasAttribute("data-ft-away")) return startGesture(ev, w, "move");
        const mp = under?.closest?.("[data-vos-mc-max]");
        if (mp?.dataset.id) return mcMaxDrag(ev, mp);
      }
      closeWsStrip();
    });
    back.addEventListener("contextmenu", ev => {                     // 1.0.405: Mission Control - a window's own menu (right click on it)
      ev.preventDefault(); ev.stopPropagation();
      if (!mission) return;
      const under = document.elementsFromPoint(ev.clientX, ev.clientY).find(n => n !== back && !n.closest?.(".vos-ws-strip"));
      const fr = under?.closest?.(".ft-frame, .vos-vsplit-shell");
      const w = under?.closest?.("[data-ft-float]") || (fr ? targetOf(pageOf(fr.dataset.ftFor)) : null);
      const id = w?.dataset.ftFloat || fr?.dataset.ftFor;
      if (id && floating.has(id) && !awayWs(id)) mcWinMenu(id, ev.clientX, ev.clientY);
    });
    strip.__back = back;
    if (opts?.refresh) { if (!wsStrip) return; closeWsStrip(true, true); }   // the old one goes as the new one comes: no gap
    else if (wsStrip) return;                                        // opened meanwhile
    (browserEl() || document.body).appendChild(back);
    (browserEl() || document.body).appendChild(strip);
    const top = ss.top;
    strip.style.top = top + "px";
    if (floorsOn !== false) { panel.setAttribute("data-wide", ""); panel.style.setProperty("width", Math.round(ss.width - 48) + "px", "important"); panel.style.setProperty("margin", "12px 0 0 " + Math.round(ss.left + 24) + "px", "important"); }   // 1.0.540: as wide as the floors' lanes, in line with them
    // the frosted panel itself never moves (a moving blur flickers): it is revealed from the top,
    // and only its desktops slide down
    if (!opts?.refresh) {
      panelRoll(strip, panel, true, MC_MOVE);
      row.animate([{ transform: "translateY(-24px)", opacity: 0 }, { transform: "none", opacity: 1 }], MC_MOVE);
    }
    wsStrip = strip; strip.__list = list;
    { const pb = strip.offsetTop + panel.offsetTop + panel.offsetHeight;   // Mission Control: the windows below the panel
      const oy = Math.max(0, pb - ss.top) + (floorsOn === false ? 16 : 12), k = Math.max(0.3, Math.min(0.8, (ss.height - oy - 16) / Math.max(1, ss.height)));
      missionMode({ k, ox: (ss.width - ss.width * k) / 2, oy, urls }, !!opts?.refresh); }
    addEventListener("keydown", wsKey, true);
    setTimeout(() => addEventListener("pointerdown", wsOut, true));
    { const born = opts?.born != null ? row.querySelector(`.vos-ws-card[data-ws="${CSS.escape(String(opts.born))}"]`) : null;
      const cur = born || row.querySelector("[data-current]");       // the current (or the new) desktop in view (the row only scrolls itself)
      wsStrip.__prevFocus = document.activeElement; try { cur?.focus({ preventScroll: true }); } catch (e) {}   // 1.0.469: the keyboard starts here
      if (cur && row.scrollWidth > row.clientWidth) row.scrollLeft = cur.offsetLeft - (row.clientWidth - cur.offsetWidth) / 2;
      born?.animate([{ transform: "scale(0.6)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 240, easing: "cubic-bezier(0.2, 0.9, 0.25, 1.15)" }); }   // 1.0.401 perf: x0.75 (was 320)
  }
  /* Vivaldi's own workspace actions - the ones its menu calls - found by their names
     (setName, addWorkspace, activateWorkspaceByIndex) in its module registry, which is in
     Vivaldi's background page (its interface code runs there and draws into the window) */
  let wsApi = null;
  let wsApiMiss = 0;
  function vivWs() {
    if (wsApi) return wsApi;
    if (wsApiMiss && performance.now() - wsApiMiss < 10000) return null;   // 1.0.404 perf: not found - looked for again in 10s, not on every switch (each look reads every module's source)
    wsApiMiss = performance.now();
    try {
      let host = null;
      try { host = chrome.extension?.getBackgroundPage?.(); } catch (e) {}
      const ch = (host || self).webpackChunkgapp_browser_react || self.webpackChunkgapp_browser_react;
      if (!ch?.push) { wsApiMiss = 0; return null; }               // (not loaded yet: nothing was read - asked again next time)
      let req = null;
      ch.push([["vos-ws-" + Date.now()], {}, r => { req = r; }]);
      // the registry has the module definitions (no cache): the one with the workspace actions
      const isWs = v => v && typeof v.setName === "function" && typeof v.addWorkspace === "function" && typeof v.activateWorkspaceByIndex === "function";
      for (const id of Object.keys(req?.m || {})) {
        let src = "";
        try { src = Function.prototype.toString.call(req.m[id]); } catch (e) { continue; }
        if (!src.includes("activateWorkspaceByIndex(") || !src.includes("SET_WORKSPACE_NAME")) continue;
        let ex; try { ex = req(id); } catch (e) { continue; }
        if (isWs(ex)) return (wsApi = ex);
        for (const k of Object.keys(ex || {})) { let v; try { v = ex[k]; } catch (e) { continue; } if (isWs(v)) return (wsApi = v); }
      }
    } catch (e) { LOG("workspaces: Vivaldi's actions not found", e); }
    return null;
  }
  const winId = () => window.vivaldiWindowId != null ? Promise.resolve(window.vivaldiWindowId) : new Promise(r => chrome.windows.getCurrent(w => r(w?.id)));
  /* every desktop shows Vivaldi's default workspace icon (the stacked layers): any icon
     or emoji of its own is cleared, through Vivaldi's own setters */
  async function defaultIcons(list) {
    const api = vivWs();
    if (!api) return;
    for (const w of list || (await prefGet("vivaldi.workspaces.list")) || []) {
      try {
        if (w.icon) api.setIcon(w.id, undefined);
        if (w.emoji) api.setEmoji?.(w.id, undefined);
      } catch (e) {}
    }
  }
  setTimeout(() => defaultIcons(), 8000);

  /* open Vivaldi's own workspace list (silent: only to press one of its items) */
  function openVivaldiWs(silent) {
    const w = document.querySelector(WS_BTN);
    const b = w && (w.matches("button") ? w : w.querySelector("button")) || w;   // the button itself: a press never travels down
    if (!b) return false;
    document.documentElement.toggleAttribute("data-vos-ws-silent", !!silent);
    wsPass = true;
    const o = { bubbles: true, cancelable: true, composed: true, view: window, button: 0, buttons: 1, pointerId: 1, isPrimary: true, pointerType: "mouse" };
    b.dispatchEvent(new PointerEvent("pointerdown", o));
    setTimeout(() => { wsPass = false; }, 50);
    return true;
  }
  /* DESKTOP SWIPE (like macOS Spaces): what is on this desktop slides away toward the one
     you chose, and the new desktop's windows slide in from that side - one transform on
     elements already on the graphics card (no pictures taken, nothing re-laid out) */
  const SWIPE_ITEMS = "#webpage-stack > :is(.ft-veil, .vos-freeze):not([data-off]):not([data-vos-incoming]), #webpage-stack [data-ft-float]:not([data-ft-min]):not([data-ft-away]), .ft-frame:not([data-ft-away]), #webpage-stack > .lp-layer.lp-desktop:not([style*='visibility']):not(.vos-lp-ghost)";
  let swipeGen = 0;
  async function swipeTo(sp, list, dir) {
    const b = browserEl(), gen = ++swipeGen;
    if (!b || matchMedia("(prefers-reduced-motion: reduce)").matches) {   // no animation (Windows "Animation effects" off): the same work
      swiping = true;
      const items = swItems();                                        // before the switch hides them
      try { const made = await (sp.go ? sp.go() : switchWs(sp, list)); if (sp.id == null && made != null) sp.id = made; }
      catch (e) { wsErr("switch", e); }
      finally {
        missionMode(null, true);
        for (const el of sp.incoming || []) { el.removeAttribute("data-vos-incoming"); el.removeAttribute("data-ft-ws-leave"); el.style.removeProperty("translate"); }
        for (const el of items) el.style.removeProperty("translate");
        sceneEnd();
        if (gen === swipeGen) swiping = false;
      }
      return;
    }
    if (deskInfo) dotsMark(deskInfo.ds.findIndex(w => sameWs(w.id, sp.id)));   // the dot moves on now, not after the slide
    const side = dir > 0 ? "next" : "prev";
    const ms = sp.ms || 300, ease = sp.ease || "cubic-bezier(0.25, 0.8, 0.3, 1)";
    const D = swDist();                                              // 1.0.553: measured first; and only what changed (on #browser, each restyles everything)
    for (const [k, v] of [["--vos-swipe-ms", ms + "ms"], ["--vos-swipe-ease", ease], ["--vos-swipe-dist", D + "px"]]) if (b.style.getPropertyValue(k) !== v) b.style.setProperty(k, v);
    // full-screen apps slide as they are seen: this desktop's out, the other desktop's in (never its bare wallpaper first)
    const fullOut = (() => {
      const ap = activePage();
      if (ap && !winOf(ap.dataset.id) && !isStart(ap) && (b.hasAttribute("data-ft-maxpage") || isTiled(ap))) return shownEl(ap);
      const up = b.hasAttribute("data-ft-desktop") && underId && !awayWs(underId) ? pageOf(underId) : null;
      return up?.hasAttribute("data-ft-under") ? shownEl(up) : null;
    })();
    let fullIn = null, frIn = null;
    if (sp.id != null && !(sp.incoming || []).length) {
      try {
        const fr = deskInfo?.front && Date.now() - deskInfo.at < 30000 ? deskInfo.front : deskFronts(await tabsQuery({ currentWindow: true }));
        frIn = fr;
        fullIn = fullOf(fr.get(String(sp.id)));
      } catch (e) {}
      if (fullIn === fullOut) fullIn = null;
    }
    const holdSwitch = !!fullOut && !fullOut.classList.contains("webpageview") && sp.id != null;   // a split: it slides out first, then the switch
    if (holdSwitch && !fullIn && !(sp.incoming || []).length) {     // that desktop's windows come in with it, from the side
      const inc = [...floating].filter(id => !minimized.has(id) && sameWs(wsOfTab.get(String(id)), sp.id)).flatMap(id => [...winEls(id), frames.get(id)]).filter(Boolean);
      inc.forEach(el => { el.setAttribute("data-vos-incoming", ""); el.setAttribute("data-ft-ws-leave", ""); el.style.translate = `${dir * D}px 0px`; });
      sp.incoming = inc;
    }
    const fullAnims = [];
    if (fullOut) { fullOut.setAttribute("data-vos-swo", fullOut.hasAttribute("data-ft-under") ? "under" : ""); fullAnims.push([fullOut, fullOut.animate([{ translate: "0px 0px" }, { translate: `${-dir * D}px 0px` }], { duration: ms, easing: ease, fill: "forwards" })]); }
    if (fullIn) {                                                    // (a split full screen there: all its panes, laid out as it is seen)
      const ss0 = stackRect(), ftIn = frIn?.get?.(String(sp.id)), parts = fullIn.classList.contains("webpageview") && !isTiled(fullIn) && ftIn ? splitParts(String(ftIn.id), ss0) : null;
      const ins = parts ? parts.map(({ id: pid, r }) => { const pg = pageOf(pid); if (pg) { place(pg, r, ss0); pg.__vosPlaced = true; } return pg; }).filter(Boolean) : [fullIn];
      for (const el of ins) { el.setAttribute("data-vos-swi", ""); fullAnims.push([el, el.animate([{ translate: `${dir * D}px 0px` }, { translate: "0px 0px" }], { duration: ms, easing: ease, fill: "forwards" })]); }
    }
    { const sc = scene();                                            // the wallpapers slide too: this one out, the other in
      if (sc && sc.children[1].style.visibility === "hidden") sceneAt(parseFloat(sc.children[0].style.translate) || 0, dir * D);
      lookStart();
      if (sp.id != null && !fullIn)                                    // the dims and the blur of both, each with its desktop
        for (const e of lookIn(sp.id) || []) e.animate([{ translate: `${dir * D}px 0px` }, { translate: "0px 0px" }], { duration: ms, easing: ease, fill: "both" });
      sceneGo(-dir * D, 0, ms, ease);
      if (sc && fullOut) sc.children[0].style.visibility = "hidden";   // an app over it: no wallpaper to see
      if (sc && fullIn) sc.children[1].style.visibility = "hidden"; }
    swiping = true;
    const keep = new Set((sp.keep || []).map(String));                // the window that moves along: not left behind
    const leaving = [...document.querySelectorAll(SWIPE_ITEMS)].filter(el => !keep.has(el.dataset.ftFloat || el.dataset.ftFor || ""));
    if (mission) mission.frozen = new Set(mission.slots ? mission.slots.keys() : []);   // the new desktop's windows come in at full size
    b.setAttribute("data-vos-swipe", side);
    b.setAttribute("data-vos-swipe-in", side);
    b.toggleAttribute("data-vos-lp-ghost", !!(sp.incoming || []).some(el => el.classList?.contains("vos-lp-ghost")));                        // set first: a new window never shows before it slides in
    // the leaving windows stay visible while they slide out, even once they belong to another desktop
    leaving.forEach(el => { el.setAttribute("data-ft-swipe-out", ""); el.setAttribute("data-ft-ws-leave", ""); });
    for (const el of sp.incoming || []) {                            // already on their way in (the fingers): they finish from there
      const from = el.style.getPropertyValue("translate") || "0px 0px";
      el.animate([{ translate: from }, { translate: "0px 0px" }], { duration: ms, easing: ease, fill: "forwards" })
        .finished.catch(() => {}).then(() => {
          el.style.removeProperty("translate"); el.getAnimations().forEach(a => a.cancel());
          el.removeAttribute("data-ft-ws-leave");                     // its "incoming" mark stays until the swipe is over:
        });                                                          // without it, the slide-in would play a second time
    }
    const t1 = Date.now();
    let shownAt = 0;
    try {
      if (holdSwitch) await new Promise(r => setTimeout(r, ms));      // the split has slid out (it would vanish on the switch)
      else await new Promise(r => { requestAnimationFrame(() => setTimeout(r, 0)); setTimeout(r, 40); });   // 1.0.404 perf: the slide's first frame is out first (on the graphics card from then) - Vivaldi's switch, a long task, no longer holds it back
      const made = await Promise.race([sp.go ? sp.go() : switchWs(sp, list), new Promise(r => setTimeout(r, 2000))]);   // at once: both desktops move together (never stuck half-way)
      if (sp.id == null && made != null) sp.id = made;                // a desktop made just now
      while (Date.now() - t1 < 1500) { wsNowAt = 0; if (sameWs(curWs(), sp.id)) break; await new Promise(r => setTimeout(r, 20)); }
      if (!sameWs(wsPrev, curWs()) || queued) render();              // 1.0.405 perf: not again when a redraw already drew the new desktop (mid-slide)
      shownAt = holdSwitch ? Date.now() - ms : Date.now();  // the new desktop's other windows slide in from now (already in, after a split)
      await new Promise(r => setTimeout(r, Math.max(0, ms - (Date.now() - t1))));
    } catch (e) { wsErr("swipe", e); }
    finally {                                                        // whatever happened: nothing stays half-done
      missionMode(null, true);                                        // Mission Control ends with the old desktop out of sight
      const lpOut = leaving.filter(el => el.classList.contains("lp-layer"));   // the Launchpad stays slid out until it is put aside
      leaving.forEach(el => { if (lpOut.includes(el)) return; el.removeAttribute("data-ft-swipe-out"); el.removeAttribute("data-ft-ws-leave"); el.style.removeProperty("translate"); });
      setTimeout(() => {                                             // once the last window has slid in
        for (const [el, a] of fullAnims) { el.removeAttribute("data-vos-swo"); el.removeAttribute("data-vos-swi"); a.cancel(); if (el.__vosPlaced) { el.__vosPlaced = false; if (!floating.has(el.dataset.id)) unplace(el); } }
        for (const el of sp.incoming || []) { if (el.classList?.contains("vos-lp-ghost")) el.remove(); else el.removeAttribute("data-vos-incoming"); }
        if (gen === swipeGen) { b.removeAttribute("data-vos-swipe"); b.removeAttribute("data-vos-lp-ghost"); }   // (the Launchpad is put aside first, then shown again if wanted)
        lpOut.forEach(el => { el.removeAttribute("data-ft-swipe-out"); el.removeAttribute("data-ft-ws-leave"); el.style.removeProperty("translate"); });
        if (gen !== swipeGen) return;                                // a newer swipe owns the rest
        b.removeAttribute("data-vos-swipe-in"); b.removeAttribute("data-vos-swipe"); swiping = false; lookEnd(); sceneEnd(); deskDots(true);
        if (sp.id != null) arrive(sp.id);
      }, Math.max(0, (shownAt || Date.now()) + ms - Date.now()) + 40);
    }
  }
  /* (performance) STILL UNDER THE LAUNCHPAD: the open Launchpad blurs everything behind it (44px), so a page moving
     behind it (a video, a spinner, an ad) makes the graphics card blur the whole screen again on every frame. Once it is
     open, each page behind it is photographed and the photo takes its place; the page itself rests (hidden: it draws
     nothing). Under that blur the photo looks the same. Closing, the pages draw again first, then the photos go.
     A page playing sound stays live (its video keeps moving). */
  var frozen = new Map();                           // webview -> its photo   (var: a redraw before this line runs finds it empty, not an error)
  var freezeGen = 0;
  const lpOverlay = () => !!browserEl()?.hasAttribute("data-launchpad");
  /* the same under the focus veil (22px): the windows below it rest, the ones lifted over it stay live */
  const veilOn = () => !!veil && !veil.__leaving && !lpOverlay() && focusSet.size > 0;   // (floor 3: the windows below are blurred as they are - nothing photographed, nothing swapped)
  const blurOver = () => lpOverlay() || veilOn();
  const VEIL_Z = 999;
  const underVeil = pg => { const w = pg.closest("[data-ft-float]"); if (!w) return true; const z = parseInt(w.style.getPropertyValue("z-index"), 10); return !(z >= VEIL_Z); };
  function freezeUnder() {
    const gen = ++freezeGen, cap = vivaldi?.thumbnails?.captureTab, host = stack();
    if (!cap || !host) return;
    const lp = lpOverlay();
    setTimeout(() => {                              // after the Launchpad's (or the veil's) own fade in (the pages still move under it)
      if (gen !== freezeGen || !blurOver()) return;
      const ss = stackRect(), veilNow = !lpOverlay(); const waiting = []; let waitRaf = 0;
      for (const wv of $$("webview", host)) {
        if (frozen.has(wv)) continue;
        const pg = wv.closest(".webpageview[data-id]"), id = pg?.dataset.id, r = wv.getBoundingClientRect();
        if (!id || r.width < 60 || r.height < 60 || getComputedStyle(wv).visibility !== "visible") continue;
        if (veilNow && !underVeil(pg)) continue;                      // lifted over the veil: live
        if (r.right < ss.left || r.left > ss.right || r.bottom < ss.top || r.top > ss.bottom) continue;
        chrome.tabs.get(Number(id), t => {
          void chrome.runtime.lastError;
          if (!t || t.audible || gen !== freezeGen || !blurOver() || frozen.has(wv)) return;
          const k = veilNow ? 2 : 3, W = Math.max(64, Math.round(r.width / k)), H = Math.max(64, Math.round(r.height / k));   // a small photo: under the blur nothing finer shows
          const done = d => {
            void chrome.runtime.lastError;
            const url = typeof d === "string" ? d : d?.image || d?.dataUrl || "";
            if (!url || gen !== freezeGen || !blurOver() || frozen.has(wv) || !wv.isConnected || (!lpOverlay() && !underVeil(pg))) return;
            waiting.push({ wv, pg, r, url }); if (!waitRaf) waitRaf = requestAnimationFrame(layAll);
          };
          const layAll = () => {                         // 1.0.553 perf: the photos that are ready go in together - all measured first, then all added
            waitRaf = 0; const L = waiting.splice(0).filter(q => { if (gen !== freezeGen || !blurOver() || frozen.has(q.wv) || !q.wv.isConnected) return false;
              const now = q.wv.getBoundingClientRect(), r = q.r;
              if (Math.abs(now.left - r.left) > 2 || Math.abs(now.top - r.top) > 2 || Math.abs(now.width - r.width) > 2) return false;   // it moved meanwhile: left live
              const z = getComputedStyle(q.pg.closest("[data-ft-float]") || q.pg).zIndex; q.z = z && z !== "auto" ? z : "1"; q.rad = getComputedStyle(q.pg).borderTopLeftRadius; return true; });
            originCache = new Map(); try { if (L.length) fixedOrigin(host); for (const q of L) lay(q); } finally { originCache = null; }
          };
          const lay = ({ wv, r, url, z, rad }) => {
            const c = document.createElement("div"); c.className = "vos-freeze";
            c.style.setProperty("background-image", `url("${url}")`, "important");
            c.style.setProperty("border-radius", rad, "important");
            host.appendChild(c);
            place(c, { x: r.left - ss.left, y: r.top - ss.top, w: r.width, h: r.height }, ss);
            c.style.setProperty("z-index", z, "important");
            frozen.set(wv, c);
            requestAnimationFrame(() => { if (frozen.get(wv) === c) wv.setAttribute("data-vos-frozen", ""); });   // the photo is drawn: the page rests
          };
          try { const q = cap.call(vivaldi.thumbnails, Number(id), { encodeFormat: "jpg", encodeQuality: 80, fullPage: false, width: W, height: H }, done); if (q && typeof q.then === "function") q.then(done, () => {}); } catch (e) {}
        });
      }
    }, lp ? 290 : 230);                             // 1.0.401 perf: x0.75 rounded up (380 / 300) - the Launchpad's fade in, the veil's (165ms)
  }
  /* (each redraw, while the veil is up) a window lifted over the veil is live again at once: its photo goes with it */
  function freezeKeep() {
    if (!frozen?.size || lpOverlay()) return;
    if (!veilOn()) return thawUnder();
    for (const [wv, c] of [...frozen]) {
      const pg = wv.closest(".webpageview[data-id]");
      if (pg && underVeil(pg) && wv.isConnected) continue;
      wv.removeAttribute("data-vos-frozen"); c.remove(); frozen.delete(wv);
    }
  }
  const dropCover = c => c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: "ease-out", fill: "forwards" }).finished.catch(() => {}).then(() => c.remove()) && setTimeout(() => c.remove(), 2500);
  function thawUnder() {
    freezeGen = (freezeGen || 0) + 1;
    if (!frozen?.size) return;
    const covers = [...frozen.values()];
    for (const wv of frozen.keys()) wv.removeAttribute("data-vos-frozen");   // the pages draw again first (under their photos)
    frozen.clear();
    setTimeout(() => covers.forEach(dropCover), 160);
  }
  const freezeWatch = () => (blurOver() ? freezeUnder() : thawUnder());
  (function watchLp() {
    const b = browserEl(); if (!b) return setTimeout(watchLp, 200);
    new MutationObserver(freezeWatch).observe(b, { attributes: true, attributeFilter: ["data-launchpad"] });
    vosBeat(() => {                                 // (never left behind)
      if (blurOver()) return;
      if (frozen.size) thawUnder();
      for (const w of $$("webview[data-vos-frozen]")) w.removeAttribute("data-vos-frozen");
      setTimeout(() => { if (!blurOver() && !frozen.size) for (const c of $$(".vos-freeze")) c.remove(); }, 400);
    });
  })();
  /* NO BLINK: Vivaldi draws a desktop's splits only once you are on it, and moving their pages into the split leaves
     each page empty for a moment. Leaving a desktop, its split panes are photographed; arriving, each pane holds its
     photo on top until the page has drawn itself again, then the photo fades. */
  const paneShots = new Map();                     // tab -> { url, at }
  const shotAsked = new Map();                     // 1.0.404 perf: tab -> when its photo was last asked for
  (window.vosBeat || (f => setInterval(f, 2500)))(() => { if (!paneShots.size) return; const now = Date.now(); for (const [k, v] of paneShots) if (now - v.at > 10 * 60000) paneShots.delete(k); });   // 1.0.403 perf: photos too old to be used (coverPanes skips them) are let go
  const splitPanesOn = ws => [...floating].filter(id => groupFloat.has(id) && !minimized.has(id) && sameWs(wsOfTab.get(String(id)), ws))
    .flatMap(id => { const g = splitOfTab.get(String(id)); return g ? [...splitOfTab].filter(([k, v]) => v === g).map(([k]) => k) : []; });
  function shootPanes(ws) {
    const cap = vivaldi?.thumbnails?.captureTab;
    if (!cap) return;
    for (const pid of splitPanesOn(ws)) {
      if (Date.now() - (shotAsked.get(pid) || 0) < 800) continue;   // 1.0.404 perf: asked for just now (a swipe's start, then its switch): one photo, not two
      const r = pageOf(pid)?.getBoundingClientRect();
      if (!r || r.width < 40) continue;
      shotAsked.set(pid, Date.now());
      const k = Math.min(2, devicePixelRatio || 1), W = Math.round(Math.min(1600, r.width * k)), H = Math.round(W * r.height / r.width);
      try {
        const done = d => { void chrome.runtime.lastError; const url = typeof d === "string" ? d : d?.image || d?.dataUrl || ""; if (url) paneShots.set(pid, { url, at: Date.now() }); };
        const q = cap.call(vivaldi.thumbnails, Number(pid), { encodeFormat: "jpg", encodeQuality: 85, fullPage: false, width: W, height: H }, done);
        if (q && typeof q.then === "function") q.then(done, () => {});
      } catch (e) {}
    }
  }
  function coverPanes(ws) {
    const out = [], host = stack(), ss = stackRect();
    if (!host || (swiping && !sw)) return () => {};                 // (a desktop sliding in as a whole: its panes move - no still photo)
    /* 1.0.401 perf: every pane measured first (box, corners, layer), then the photos laid - one layout, not one per pane */
    const todo = [];
    for (const pid of splitPanesOn(ws)) {
      const sh = paneShots.get(pid);
      if (!sh) continue;                                             // (1.0.403 perf: no photo - nothing measured)
      if (Date.now() - sh.at > 10 * 60000) { paneShots.delete(pid); continue; }   // 1.0.403 perf: too old to be used: let go (a big photo each)
      const pg = pageOf(pid), r = pg?.getBoundingClientRect();
      if (!pg || !r || r.width < 20) continue;
      const win = pg.closest("[data-ft-float]") || pg;
      todo.push({ pid, sh, r, rad: getComputedStyle(pg).borderTopLeftRadius, z: getComputedStyle(win).zIndex || "100" });
    }
    const o = todo.length ? fixedOrigin(host) : null;
    for (const { pid, sh, r, rad, z } of todo) {
      const c = document.createElement("div"); c.className = "vos-pane-cover"; c.dataset.pid = pid;
      c.style.setProperty("background-image", `url("${sh.url}")`, "important");
      c.style.setProperty("border-radius", rad, "important");
      host.appendChild(c);
      place(c, { x: r.left - ss.left, y: r.top - ss.top, w: r.width, h: r.height }, ss, o);
      c.style.setProperty("z-index", z, "important");                // just over its window (after it), under the windows in front
      out.push(c);
    }
    // the photos go only once every pane is really drawn in its split (Vivaldi may draw it later - a split alone on its
    // desktop is drawn once it is brought to the front) and has had a moment to paint; never longer than 3 s
    const pids = out.map(c => c.dataset.pid);
    return () => {
      if (!out.length) return;
      const t0 = Date.now();
      let drawnAt = 0;
      const check = () => {
        const drawn = pids.every(pid => isTiled(pageOf(pid)));
        if (drawn && !drawnAt) drawnAt = Date.now();
        if (!drawn) drawnAt = 0;
        if ((drawnAt && Date.now() - drawnAt >= 380) || Date.now() - t0 > 3000) {
          out.forEach(c => c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: "ease-out", fill: "forwards" }).finished.catch(() => {}).then(() => c.remove()) && setTimeout(() => c.remove(), 2500));
          return;
        }
        setTimeout(check, 60);
      };
      setTimeout(check, 60);
    };
  }
  async function switchWs(sp, list) {
    const was = curWs();
    shootPanes(was);                                                 // (the desktop left: its split panes, as they are)
    const uncover = sp.id != null ? coverPanes(sp.id) : null;       // (the one coming: its split panes held by their photos)
    try { return await switchWsNow(sp, list); } finally { uncover?.(); }
  }
  var deskGo = 0;                                     // when you last went to another desktop
  async function switchWsNow(sp, list) {
    const was = curWs(); deskGo = Date.now();
    // 1.0.404 perf: no tab list read first (it was read and never used: one round trip, every tab copied); the window id asked meanwhile
    const widP = winId();
    const fresh = await prefGet("vivaldi.workspaces.list");
    if (Array.isArray(fresh) && fresh.some(w => sameWs(w.id, sp.id))) list = fresh;   // the order as it is now
    const api = vivWs();
    if (api) {                                                      // Vivaldi's own switch
      try {
        const i = sp.id == null ? undefined : (list || []).findIndex(w => String(w.id) === String(sp.id));
        if (sp.id == null || i >= 0) { api.activateWorkspaceByIndex(await widP, i); return; }
      } catch (e) { LOG("workspaces: switch failed", e); }
    }
    if (!openVivaldiWs(true)) return wsByTab(sp);
    const t0 = Date.now();
    const look = () => {
      const pop = document.querySelector(".WorkspacePopup");
      const item = !pop ? null : sp.id == null ? pop.querySelector("button.this-window")
        : [...pop.querySelectorAll("button.workspace-item-wrapper")].find(b => (b.getAttribute("title") || "").trim().startsWith(sp.name));
      if (item) {
        item.click();
        setTimeout(() => {
          document.documentElement.removeAttribute("data-vos-ws-silent");
          if (document.querySelector(".WorkspacePopup")) document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
          wsNowAt = 0;
          if (String(curWs()) !== String(sp.id)) wsByTab(sp);      // not switched: show one of its tabs instead
        }, 500);
        return;
      }
      if (Date.now() - t0 < 900) return setTimeout(look, 30);
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      document.documentElement.removeAttribute("data-vos-ws-silent");
      wsByTab(sp);                                                  // fallback: show one of its tabs
    };
    look();
  }
  try {
    Object.defineProperty(window, "__vosQA", { configurable: true, value: {
      startGesture, get frac() { return frac; }, floorHide, missionMode,
      curWs, toDesk, newDesk, switchWs, swipeTo, openWsStrip, closeWsStrip, desksNow, wsOfTab, wsPending, floating, minimized,
      pageOf, targetOf, awayWs, vivWs, prefGet, tabsQuery, render, get zOrder() { return zOrder; },
      vivWsStore, vivActiveWs, emptySwitch, swipeDesk, holdAct, pip, pipCorner, pipH, focusSet, toggleFocus, get sw() { return sw; }, toNewDeskNow, toOtherWindow, dropBlanks,
      get wsStrip() { return wsStrip; }, get mission() { return mission; }, get swiping() { return swiping; },
      shakeWindows, pipOff, frames, tabsSplit, tabsCanSplit, tabOverDrag, tabOverDrop, leaveSplit, tabToDesktop, tabAway, splitInto, splitTargetAt, vivTile, toDeskAndGo, swStart, swMove, get mcMax() { return mcMax; }, get cover() { return cover; }, get bentoOn() { return !!bento.on; }, bentoToggle, get underId() { return underId; }, deskFronts, fullOf, splitPreview, groupFloat, splitOfTab, tileMeta, vSplit, act, get perf() { return perf; }, paneShots, splitPanesOn, shootPanes, waCode: () => WA_CODE, owaCode: () => OWA_CODE,
    } });
  } catch (e) {}
  async function wsByTab(sp) {
    const tabs = await tabsQuery({ currentWindow: true });
    const t = (tabs || []).filter(x => { const k = String(x.id); return wsOfTab.has(k) && String(wsOfTab.get(k)) === String(sp.id); })
      .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
    if (t) chrome.tabs.update(t.id, { active: true }, () => void chrome.runtime.lastError);
  }
  // (Vivaldi's Workspaces button is its own again: the Desktops widget is separate)
  if (false) for (const type of ["pointerdown", "mousedown", "click"]) {
    addEventListener(type, ev => {
      if (wsPass || ev.button !== 0 || document.querySelector("#browser.toolbar-edit-mode")) return;   // the toolbar editor: Vivaldi's, to drag
      const b = ev.target?.closest?.(WS_BTN);
      if (!b) return;
      ev.preventDefault(); ev.stopPropagation();
      if (type === "pointerdown") openWsStrip();
    }, true);
  }

  /* the tab id of a click in the tab bar. Vivaldi puts id="tab-<id>" on an
     element of the tab (not always the one with class .tab), so look for the
     id itself, walking up, or inside the clicked tab's slot. */
  function tabIdAt(t) {
    for (let n = t; n && n.nodeType === 1; n = n.parentElement) {
      const m = /^tab-(\d+)$/.exec(n.id || "");
      if (m) return m[1];
      if (n.classList.contains("tab-position")) {
        return /^tab-(\d+)$/.exec($('[id^="tab-"]', n)?.id || "")?.[1] ?? null;
      }
      if (n.id === "tabs-container" || n.id === "browser") return null;
    }
    return null;
  }

  /* ---------------- touch ----------------
     #browser gets data-ft-touch while the last input was a finger or pen:
     the CSS then makes buttons, edges and the title bar bigger.
     Controls that only appear on hover (a page's corner lights, the buttons
     of a hidden title bar) appear on the FIRST tap; the second tap acts. */
  let lastPointer = "mouse";
  const isTouch = () => lastPointer === "touch" || lastPointer === "pen";
  function hiddenControls(btn) {
    const box = btn.closest(".ft-lights, .ft-right");
    if (!box) return null;
    if (box.closest(".ft-titlebar")?.parentElement?.matches("[data-ft-float][data-ft-notitle]:not([data-ft-pip])")) return null;   // 1.0.395: the title bar's buttons are always there - one tap acts
    if (box.parentElement?.classList.contains("webpageview")) return box;          // page corner
    if (box.closest(".ft-titlebar") && box.closest("[data-ft-notitle]")) return box; // hidden title bar
    return null;
  }
  let shownTimer = 0;
  function hideShown(keep = []) {
    $$("[data-ft-shown]").forEach(b => { if (!keep.includes(b)) b.removeAttribute("data-ft-shown"); });
  }
  function reveal(box) {
    const bar = box.closest(".ft-titlebar");                        // a hidden title bar: both groups
    const boxes = bar ? $$(":scope > .ft-lights, :scope > .ft-right", bar) : [box];
    hideShown(boxes);
    boxes.forEach(b => b.setAttribute("data-ft-shown", ""));
    clearTimeout(shownTimer);
    shownTimer = setTimeout(() => hideShown(), 4000);
  }
  // double tap on a title bar = double-click (back to its place)
  let tapDown = null, lastTap = null;
  function onPointerUp(e) {
    if (lpOn()) { tapDown = null; return; }
    if (!tapDown || e.pointerId !== tapDown.id) return;
    const d = tapDown; tapDown = null;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 10 && e.timeStamp - d.t < 300) {
      lastTap = { bar: d.bar, x: e.clientX, y: e.clientY, t: e.timeStamp };
    }
  }

  /* Vivaldi's own dividers (between split tiles, the panel edge) only listen
     to the mouse, and a finger sends no mouse moves while dragging: replay a
     finger drag on them as mouse events. */
  function bridgeDivider(e, bar) {
    e.preventDefault();
    const pid = e.pointerId;
    const fire = (type, ev) => bar.dispatchEvent(new MouseEvent(type, {
      bubbles: true, cancelable: true, composed: true, view: window,
      clientX: ev.clientX, clientY: ev.clientY, screenX: ev.screenX, screenY: ev.screenY,
      button: 0, buttons: type === "mouseup" ? 0 : 1,
    }));
    bar.setAttribute("data-ft-dragging", "");
    fire("mousedown", e);
    const move = ev => { if (ev.pointerId === pid) { ev.preventDefault(); fire("mousemove", ev); } };
    const up = ev => {
      if (ev.pointerId !== pid) return;
      fire("mouseup", ev);
      bar.removeAttribute("data-ft-dragging");
      removeEventListener("pointermove", move, true);
      removeEventListener("pointerup", up, true);
      removeEventListener("pointercancel", up, true);
    };
    addEventListener("pointermove", move, true);
    addEventListener("pointerup", up, true);
    addEventListener("pointercancel", up, true);
  }

  /* double-click on a title bar / the grab strip = focus mode. Detected here
     from two presses, because the first press starts a move whose shield
     takes the second click: the browser's own dblclick never reaches the bar. */
  let lastPress = null;
  function doublePress(e, key) {
    const lp = lastPress;
    lastPress = { key, x: e.clientX, y: e.clientY, t: e.timeStamp };
    const fat = e.pointerType === "touch" || e.pointerType === "pen";   // 1.0.397: a double tap - a finger's taps land further apart, a little slower
    if (!lp || lp.key !== key || e.timeStamp - lp.t > (fat ? 500 : 450) || Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > (fat ? 24 : 8)) return false;
    lastPress = null;
    e.preventDefault(); e.stopPropagation();
    const w = winOf(key);
    if (w && pip.includes(w)) { holdAct("minimize", w); return true; }   // held small: back as it was
    /* 1.0.430: a double click: full screen - or minimize (Bento OS Settings: vstore "vosTitleDbl", read now: every window has the
       same choice). Once let go: the window leaves from under a released pointer. Focus mode: its red button held */
    const up = async ev => {
      if (ev.pointerId !== e.pointerId) return;
      removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true);
      if (ev.type !== "pointerup") return;
      const how = await vstore.get("vosTitleDbl"), pg = pageOf(key);
      if (pg) act(how === "minimize" ? "minimize" : "zoom", pg);
    };
    addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
    return true;
  }

  const lpOn = () => !!window.vosLaunchpad?.isOpen;   // js/launchpad.js: the windows are not touchable under it
  function onPointerDown(e) {
    if (lpOn()) return;
    clearTimeout(hoverTimer); hoverTimer = 0;                       // a click wins over a pending hover
    drag = null;                                                    // any old drag is over
    lastPointer = e.pointerType || "mouse";
    browserEl()?.toggleAttribute("data-ft-touch", isTouch());
    if (e.button !== 0 || !e.isPrimary) return;
    const t = e.target;
    if (!t.closest?.("[data-ft-shown]")) hideShown();               // tapping elsewhere hides them again
    const divider = isTouch() && t.closest?.("#webpage-stack .SlideBar, #panels-container .SlideBar");
    if (divider) return bridgeDivider(e, divider);
    { const st = t.closest?.(".vos-st-app[data-vos-pane-min]");       // 1.0.426: a minimized pane's icon on the title bar: a tab - it comes back
      if (st) { e.preventDefault(); e.stopPropagation(); return paneShow([st.dataset.id]); } }
    { const x = e.clientX, y = e.clientY;                             // 1.0.435: a pane's icon and name on a split's title bar: a click (not a drag)
      const st = [...document.querySelectorAll(".vos-st-app:not([data-vos-pane-min])")].find(a => { const r = a.getBoundingClientRect(); return r.width && x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 4 && y <= r.bottom + 4; });
      const pg = st && pageOf(st.dataset.id);                         // shows that pane's own buttons, as its strip does
      if (pg && isTiled(pg)) addEventListener("pointerup", u => { if (Math.hypot(u.clientX - x, u.clientY - y) < 5) setTimeout(() => { activate(pg.dataset.id); render(); paneCtlToggle(pg); }, 0); }, { capture: true, once: true }); }
    const tabId = tabIdAt(t);                                       // a click on a tab in the tab bar
    if (tabId) {
      if (paneMin.has(String(tabId))) addEventListener("pointerup", () => setTimeout(() => { paneShow([String(tabId)]); if (activePage()?.dataset.id !== String(tabId)) activate(String(tabId)); }, 30), { capture: true, once: true });   // (after Vivaldi's own click: on a tab already active it goes to the one before)
      if (focusSet.size) {                                          // focus mode: the tab joins / leaves it
        if (focusTab(tabId)) { e.preventDefault(); e.stopPropagation(); swallowTab = Date.now(); return; }
        endFocus();
      }
      { const ap0 = activePage(), dk = !!browserEl()?.hasAttribute("data-ft-desktop") || !!browserEl()?.hasAttribute("data-ft-home");   // (1.0.565: the Launchpad desktop too)
        tabDown = { id: tabId, desktop: dk, active: ap0?.dataset.id, full: !dk && !!ap0 && !isStart(ap0) && !winOf(ap0.dataset.id), t: Date.now() }; }   // full: a full-screen app (or split) in front
      confirmTint(tabId);
      // a minimized window comes back — also when its tab is already active
      // (a single tab), where Vivaldi reports no tab switch
      const w = winOf(tabId);
      if (w && minimized.has(w) && !tabPress?.trade) {
        restoreGuard = { id: String(tabId), w, until: Date.now() + 900 };   // (Vivaldi's own click on the active tab may switch to the tab before it)
        setTimeout(() => restore(w), 0);
      } else if (w && floating.has(w) && !awayWs(w)) {
        /* 1.0.400: its tab may be active already (after a restart, a hover, another app of its split): Vivaldi then reports no
           switch, and its window stayed behind - only the tab bar changed. A click on its tab brings its window up, always */
        noRaise = null;
        setTimeout(() => { if (floating.has(w) && !minimized.has(w) && zOrder[zOrder.length - 1] !== w) { raise(w); render(); } }, 0);
      }
      return;
    }
    if (t.closest?.(".ft-max-grab")) return startMaxDrag(e);        // a full-screen page: drag it out
    if (t.closest?.(".vos-fsctl.vos-fsbar") && !t.closest(".vos-pc")) { fsctl?.removeAttribute("data-reveal"); return startMaxDrag(e); }   // 1.0.396: its title bar dragged: out of full screen, under the pointer
    /* 1.0.402: a finger on the full screen app's top edge, pulled down: out of full screen, under the finger (as an iPad);
       a tap there only shows its title bar (a short way down first, so a tap never pulls it out) */
    /* 1.0.404: with a mouse too - pressed on the top edge and pulled down: out of full screen, the title bar never needed */
    if (t.closest?.(".vos-fsbar-hot")) { const fat = e.pointerType === "touch" || e.pointerType === "pen"; if (fat) fsctl?.setAttribute("data-reveal", ""); return startMaxDrag(e, fat ? 8 : 5); }   // (1.0.403: 8px - easier, still not a tap)
    { const cb = t.closest?.("[data-ft-float] > .ft-titlebar .ft-lights, [data-ft-float] > .ft-titlebar .ft-right, .webpageview > .ft-lights, .tiled[data-ft-float] .webpageview > .ft-inner");   // the window buttons: dragged out of the window, they are put away
      if (cb) return; }                                              // 1.0.406: the window buttons never drag - a press is only their click (no putting them away, no moving the window)
    if (t.closest?.(".ft-lights, .ft-right, .ft-inner")) return;
    { const ph = t.closest?.(".vos-pip-hdiv");                      // the line between two held windows: both
      if (ph) { e.preventDefault(); e.stopPropagation(); return pipRowResize(e, ph.dataset.a, ph.dataset.b, Number(ph.dataset.k) || 1); } }
    const bd = t.closest?.(".bento-divider");                       // Bento: a gap between windows
    if (bd && (bento.on || roomActive()) && bd.classList.contains("vos-pip-divider")) { e.preventDefault(); e.stopPropagation(); return pipColumnResize(e, bd.dataset.side); }
    if (bd && bento.on) {
      e.preventDefault(); e.stopPropagation();
      const ss = stackRect(), hit = bHit(bento.handles, { x: e.clientX - ss.left, y: e.clientY - ss.top });
      return hit && bentoResize(e, [hit.d], hit.d.axis === "h" ? "ew-resize" : "ns-resize", hit.root);
    }
    if (t.closest?.(".ft-veil") && !focusSet.size && floorFocus()) { e.preventDefault(); e.stopPropagation(); return; }   // (beta) floor 3's blur: nothing behind it is touchable
    if (t.closest?.(".ft-veil") && focusSet.size) {                 // a click outside the windows in focus: focus ends - nothing else
      e.preventDefault(); e.stopPropagation();
      // the rest of that click (its release) would land on the window under the fading veil and bring it up: swallowed
      const eat = ev => { ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation(); };
      const types = ["pointerup", "mouseup", "click", "dblclick", "auxclick"];
      const off = () => { for (const ty of types) removeEventListener(ty, eat, true); };
      addEventListener("pointerup", () => setTimeout(off, 0), { capture: true, once: true });   // (first: it still hears the release)
      for (const ty of types) addEventListener(ty, eat, true);
      setTimeout(off, 1500);                                         // (never left on)
      return endFocus();
    }
    const grab = t.closest?.(".ft-frame > .ft-grab");                // outside grab strip: moves the window
    if (grab) {
      if (doublePress(e, grab.parentElement.dataset.ftFor)) return;
      const w = targetOf(pageOf(grab.parentElement.dataset.ftFor));
      if (w?.hasAttribute("data-ft-float")) return startGesture(e, w, "move");
      return;
    }
    const handle = t.closest?.(".ft-frame > .ft-resize");
    if (handle) {
      const w = targetOf(pageOf(handle.parentElement.dataset.ftFor));
      if (w?.hasAttribute("data-ft-float")) return startGesture(e, w, handle.dataset.edge);
      return;
    }
    const bar = t.closest?.(".ft-titlebar") || t.closest?.(".mosaic-tile");
    const el = bar?.closest("[data-ft-float]");
    if (!el && bar?.classList.contains("mosaic-tile") && !lpOn() && !tbEditing()) {   // a split shown full screen: its panes drag like a window's
      const pg = bar.closest(".webpageview[data-id]"), root = pg && isTiled(pg) ? rootOf(pg) : null;
      if (root) return tileGesture(e, bar, root);
    }
    if (!el) return;
    if (bar.classList.contains("mosaic-tile") && isSplitWindow(el)) return tileGesture(e, bar, el);   // a tile: its icon goes with the pointer
    if (bar.classList.contains("ft-titlebar") && pageOf(bar.dataset.ftPage) && doublePress(e, bar.dataset.ftPage)) return;
    startGesture(e, el, "move");
  }

  /* A FLOATING SPLIT'S TILE, grabbed by its grabber: only its app icon follows the pointer (as in the
     Launchpad and Mission Control); the window is not taken out until you let go -
       on the desktop: it leaves the split and opens there as its own window
       on another window: the half it would take shows; let go - it joins that window on that side
       on its own window, or nothing moved: nothing happens */
  /* the app's icon as the tab bar shows it (already loaded there); else the tab's own icon */
  /* 1.0.307: ONE ICON: a pinned app's circle and a window's circle are its tab's circle - the very picture the tab shows, on
     the very colour it has (its tile, its tint, its plate, its look) - copied from the tab, and kept so */
  function mirrorTab(el, im, tid) {
    const w = document.getElementById("tab-" + tid), tab = w && (w.classList.contains("tab") ? w : (w.querySelector(".tab") || w.closest(".tab"))); if (!el) return;   // (the circle itself, not its wrapper)
    if (!tab) {                                                        // 1.0.366: its tab not in the bar now (another desktop): its look's circle, its tab's icon
      const bg = circleOf(tid).bg; if (el.__vosBg !== bg) { el.__vosBg = bg; el.style.setProperty("background", bg, "important"); }
      const src = appPic(tid); if (im && src && im.getAttribute("src") !== src) im.src = src;
      for (const a of ["data-vos-dim", "data-vos-ink"]) if (el.hasAttribute(a)) el.removeAttribute(a);
      return;
    }
    const bg = circleOf(tid).bg;                                       // 1.0.357: its circle worked out (white / black), as the tab's will end
    if (el.__vosBg !== bg) { el.__vosBg = bg; el.style.setProperty("background", bg, "important"); }
    const src = appPic(tid); if (im && src && im.getAttribute("src") !== src) im.src = src;
    const dim = tab.hasAttribute("data-vos-dim"); if (el.hasAttribute("data-vos-dim") !== dim) el.toggleAttribute("data-vos-dim", dim);
    const ink = tab.hasAttribute("data-vos-ink"); if (el.hasAttribute("data-vos-ink") !== ink) el.toggleAttribute("data-vos-ink", ink);   // 1.0.365: a one-colour icon flipped, as its tab's   // (1.0.316: its icon brightened as the tab's)
  }
  /* 1.0.346: JOINED APPS (a split): each icon on its own app's circle - its colour, tint and look, as in its tab - and the
     pill they share light or dark by most of them (a tie: as it was) - in the tab bar, a window's buttons, full screen's
     buttons, a pinned split's circle */
  function tabCircle(tid) { const w = document.getElementById("tab-" + tid); return w && (w.classList.contains("tab") ? w : (w.querySelector(".tab") || w.closest(".tab"))); }
  function circleOf(id) {                                              // 1.0.347: an app's circle colour - its tab's, or (no tint: see-through) its look's
    /* 1.0.357: no tints - white or black, by its look (an icon that would vanish on it: its plate), worked out, never read
       from the tab mid-change (that left circles and icons out of step) */
    const t = tabCircle(id), plate = "";                              // (1.0.365: its page's look alone - no plate, no own disc)
    const look = plate || appTone(id);                                // (1.0.361: as its page shows)
    return { bg: look === "light" ? "rgb(255, 255, 255)" : "rgb(0, 0, 0)", L: look === "light" ? 1 : 0, own: !!plate };
  }
  function circleLum(t) { const m = (getComputedStyle(t).backgroundColor.match(/[\d.]+/g) || []).map(Number); return m.length < 3 || (m.length > 3 && m[3] < 0.5) ? null : (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255; }
  function pillToneOf(ids, front) {                                    // most of its apps; a tie: the app in front
    let l = 0, d = 0;
    for (const id of ids || []) { if (circleOf(id).L > 0.5) l++; else d++; }
    if (l !== d) return l > d ? "light" : "dark";
    const f = ids?.[0];                                                 // (1.0.363: a tie - its first app, whichever is in front or hovered)
    return f == null ? "" : circleOf(f).L > 0.5 ? "light" : "dark";
  }
  function pillSetTone(el, tone) { if ((el.getAttribute("data-vos-pill-tone") || "") !== tone) { if (tone) el.setAttribute("data-vos-pill-tone", tone); else el.removeAttribute("data-vos-pill-tone"); } }
  function skinMulti(ic, ids, front) {
    if (!ic || !ids?.length) return;
    /* 1.0.367: a window that held ONE app before it was joined kept that app's circle colour written on it (and its icon
       flip) - over the pill's own colour: a white pill round two black circles. A pill: its majority colour only */
    if (ic.__vosBg || ic.style.getPropertyValue("background")) { ic.__vosBg = null; ic.style.removeProperty("background"); }
    for (const a of ["data-vos-ink", "data-vos-dim"]) if (ic.hasAttribute(a)) ic.removeAttribute(a);
    const imgs = [...ic.querySelectorAll(":scope > img")];
    ids.forEach((id, i) => {
      const im = imgs[i], t = tabCircle(id); if (!im) return;
      { let v = appPic(id);   // 1.0.370: its picture kept in step (an icon not known at first: filled in, never an empty slot)
        if (v && im.getAttribute("src") !== v) im.src = v; const vis = v ? "" : "hidden"; if (im.style.visibility !== vis) im.style.visibility = vis; }
      const bg = circleOf(id).bg;                                         // (1.0.347: no tint - its look's circle)
      if (im.__vosBg !== bg) { im.__vosBg = bg; im.style.setProperty("background-color", bg, "important"); }
      const dim = !!t?.hasAttribute("data-vos-dim"); if (im.hasAttribute("data-vos-dim") !== dim) im.toggleAttribute("data-vos-dim", dim);
      const ink = !!t?.hasAttribute("data-vos-ink"); if (im.hasAttribute("data-vos-ink") !== ink) im.toggleAttribute("data-vos-ink", ink);
    });
    pillSetTone(ic, pillToneOf(ids, front));
  }
  function tabPillTones() {
    let grp = [];
    const flush = () => { if (!grp.length) return;
      const ids = grp.map(tp => (tp.querySelector(".tab-wrapper[id^='tab-']")?.id || "").slice(4));
      const act = grp.find(tp => tp.querySelector(".tab.active")), w = winOf(ids[0]);
      const front = act ? ids[grp.indexOf(act)] : (w && splitFocus.get(w)) || null;
      const tone = pillToneOf(ids, front); grp.forEach(tp => pillSetTone(tp, tone)); grp = []; };
    for (const tp of document.querySelectorAll("#tabs-container .tab-position[data-ft-pill]")) { grp.push(tp); if (tp.dataset.ftPill === "last") flush(); }
    flush();
  }
  const circlesSync = () => {                                        // (the tab's circle changes - a tint read, a look switched: they follow)
    tabPillTones();
    for (const [w, b] of pinBadges) if (b.hasAttribute("data-multi")) skinMulti(b, b.__vosIds, splitFocus.get(w));
    if (wctl?.hasAttribute("data-on")) { const ic = wctl.querySelector(".vos-wctl-ic[data-multi]"); if (ic) skinMulti(ic, ic.__vosIds, splitFocus.get(wctlFor)); }
    if (fsctl?.hasAttribute("data-on")) { const ic = fsctl.querySelector(".vos-wctl-ic[data-multi]"); if (ic) skinMulti(ic, ic.__vosIds, fsctl.dataset.ftPage); }
    for (const [id, b] of pinBadges) { if (b.hasAttribute("data-multi")) continue; const t = groupFloat.has(id) ? (splitFocus.get(id) || id) : id; mirrorTab(b, b.querySelector(":scope > img"), t); }
    if (wctl && wctlFor && wctl.hasAttribute("data-on") && !wctl.querySelector(".vos-wctl-ic[data-multi]")) { const t = groupFloat.has(wctlFor) ? (splitFocus.get(wctlFor) || wctlFor) : wctlFor; mirrorTab(wctl.querySelector(".vos-wctl-ic"), wctl.querySelector(".vos-wctl-ic img"), t); }
  };
  /* 1.0.320: A PAGE FULL SCREEN (no Bento, no pinned apps over it - the page alone): its window buttons, with its app's
     circle, sit in the toolbar right after the Desktops button - the same component as a window's, side by side */
  let fsctl = null, fsHot = null, fsBarT = 0;
  /* 1.0.394: the full screen app's title bar - hidden above the page; the pointer resting at the page's very top (or coming up
     into it) slides it down, as macOS; it goes again a moment after the pointer leaves it */
  function fsBarHide(ms, ev) {
    const touch = ev ? ev.pointerType === "touch" || ev.pointerType === "pen" : isTouch();   // 1.0.395: a finger leaves no hover behind - it stays a while, then goes
    clearTimeout(fsBarT); fsBarT = setTimeout(() => { if (fsctl && (touch || !fsctl.matches(":hover")) && !fsctl.querySelector("[data-ft-holding]")) fsctl.removeAttribute("data-reveal"); }, touch ? 3500 : ms); }
  function fsArea() {                                 // 1.0.562: where a full-screen app is (beside the Organizer)
    const r = document.getElementById("webpage-stack")?.getBoundingClientRect(), b = browserEl(), s = b?.getAttribute("data-vos-fullbar"), w = s ? orgStrip.w || 0 : 0; if (!r) return null;
    return { left: r.left + (s === "l" ? w : 0), top: r.top + (s === "t" ? w : 0), width: r.width - (s === "l" || s === "r" ? w : 0) };
  }
  /* 1.0.578: A FULL-SCREEN APP CLOSED: its title bar shrinks and fades with the page, as one window (it stayed at the top, whole,
     while the page went). The same move as the page's (animateOut), around the page's own point - in px, the bar is only 28px
     tall. translate / scale: the bar's own transform is held by its CSS. Undone when the bar goes or shows another app */
  let fsBarGo = null;
  function fsBarOf(el) {                                           // the full-screen title bar shown for (an app in) el
    const b = fsctl;
    if (!el || !b?.isConnected || !b.hasAttribute("data-on") || !b.hasAttribute("data-reveal")) return null;
    const pg = b.dataset.ftPage && pageOf(b.dataset.ftPage);
    return pg && el.contains(pg) ? b : null;
  }
  function fsBarAlong(el) {
    const b = fsBarOf(el);
    if (!b || isTiled(pageOf(b.dataset.ftPage))) return null;      // (one app of a split closed: the bar stays for the others)
    const pr = el.getBoundingClientRect(), br = b.getBoundingClientRect();
    if (!pr.width || !br.width) return null;
    fsBarGo?.();
    const o = `${Math.round(pr.left + pr.width * 0.5 - br.left)}px ${Math.round(pr.top + pr.height * 0.6 - br.top)}px`;
    const move = b.animate([{ transformOrigin: o, translate: "0 0", scale: "1" },
                            { transformOrigin: o, translate: `0 ${Math.round(pr.height * 0.03)}px`, scale: "0.82" }], { ...SPR_SHUT, fill: "forwards" });
    const fade = fadeTo(b, 1, 0, 130);
    const go = () => { move.cancel(); fade.cancel(); };
    return fsBarGo = go;
  }
  function fsBarPlace(id) {
    const r = fsArea(); if (!r || !r.width) return;
    const px = v => Math.round(v) + "px";
    for (const [k, v] of [["--vos-fsb-l", px(r.left)], ["--vos-fsb-t", px(r.top)], ["--vos-fsb-w", px(r.width)]]) if (fsctl.style.getPropertyValue(k) !== v) fsctl.style.setProperty(k, v);   // (its place: the page's top)
    const tt = fsctl.querySelector(".vos-fsbar-title"), v = wctlTitleOf(id); if (tt && tt.textContent !== v) tt.textContent = v;
    if (!fsHot || !fsHot.isConnected) {
      fsHot = document.createElement("div"); fsHot.className = "vos-fsbar-hot";
      let at = 0, dwell = 0;
      /* 1.0.404: the top edge (2px) shows it AT ONCE - it waited 160ms before, and a pointer on its way up crosses 2px in a frame,
         so it never showed; going on up (into the tab bar) keeps it - only coming back down into the page lets it go */
      /* 1.0.404 (2): the edge is a 12px grab (pressed anywhere in it and pulled down: out of full screen, no title bar needed);
         only its top 2px - or a finger anywhere on it - shows the title bar */
      const edgeTop = ev => ev.pointerType !== "mouse" || ev.clientY <= fsHot.getBoundingClientRect().top + 2;
      fsHot.addEventListener("pointerenter", ev => { at = ev.clientY; clearTimeout(dwell); clearTimeout(fsBarT); if (edgeTop(ev)) fsctl?.setAttribute("data-reveal", ""); });
      fsHot.addEventListener("pointermove", ev => { if (edgeTop(ev) && !fsctl?.hasAttribute("data-reveal")) { clearTimeout(dwell); fsctl?.setAttribute("data-reveal", ""); } });   // (moved up to its top: at once)
      fsHot.addEventListener("pointerleave", ev => { clearTimeout(dwell); if (ev.pointerType === "mouse" && ev.clientY < fsHot.getBoundingClientRect().top) return; if (!fsctl?.contains(ev.relatedTarget)) fsBarHide(420, ev); });
    }
    if (fsHot.parentElement !== fsctl.parentElement) fsctl.before(fsHot);
    for (const [k, v] of [["left", px(r.left)], ["top", px(r.top)], ["width", px(r.width)]]) if (fsHot.style[k] !== v) fsHot.style[k] = v;
  }
  /* 1.0.404: THE BARS ABOVE a full screen app (the whole tab bar at the top, the address bar) show its title bar too. On Windows
     the tab bar's empty part is the window's drag area: the pointer there reaches no page event at all - so it is not waited
     for: the pointer LEAVING THE PAGE UPWARD (by any way - the 2px edge, straight into the tab bar) shows it at once, a button of
     the bars above keeps it, and it goes only when the pointer comes back down into the page (through it, or beside it) */
  { const ABOVE = "#header, #tabs-tabbar-container, .mainbar";
    const on = () => !!fsctl?.hasAttribute("data-on");
    const reveal = () => { clearTimeout(fsBarT); if (on() && !fsctl.hasAttribute("data-reveal")) fsctl.setAttribute("data-reveal", ""); };
    const ours = n => !!(n && (fsctl?.contains(n) || fsHot?.contains(n)));
    addEventListener("pointerout", ev => {                             // out of the page, upward
      if (ev.pointerType !== "mouse" || !on() || ours(ev.relatedTarget) || !ev.target?.closest?.("#webpage-stack")) return;
      if (ev.relatedTarget?.closest?.("#webpage-stack")) return;     // (still in the page)
      if (ev.clientY <= (fsArea()?.top ?? stackRect().top) + 3) reveal();
    }, true);
    addEventListener("pointerover", ev => {
      if (ev.pointerType !== "mouse" || !on()) return;
      const a = ev.target?.closest?.(ABOVE);
      if (a) { if (a.getBoundingClientRect().bottom <= (fsArea()?.top ?? stackRect().top) + 2) reveal(); return; }   // (a bar above the page - not a tab bar at the bottom)
      if (fsctl.hasAttribute("data-reveal") && !ours(ev.target) && ev.target?.closest?.("#webpage-stack") && ev.clientY > (fsArea()?.top ?? stackRect().top) + 2) fsBarHide(420, ev);   // back down in the page
    }, true);
  }
  /* 1.0.405: A SPLIT FULL SCREEN - its bar as the floating split's title bar: each app's icon and title over its own column (was
     one pill of icons in the middle) */
  function fsSplitRow(pg) {
    let row = fsctl.querySelector(":scope > .vos-fsbar-row");
    const root = pg && (rootOf(pg) || pg.closest(".tiled")), st = document.getElementById("webpage-stack")?.getBoundingClientRect();
    const panes = root && st ? $$(".webpageview[data-id]", root).map(p => ({ id: p.dataset.id, r: (tileOf(p) || p).getBoundingClientRect() })).filter(x => x.r.width > 4) : [];
    if (!panes.length) { if (row) { row.remove(); fsctl.__vosRowKey = ""; } return; }
    panePlaces(panes, st.width, st.height, st.left, st.top);
    const top0 = Math.min(...panes.map(x => x.r.top));
    const tops = panes.filter(x => x.r.top - top0 < 40).sort((a, b) => a.r.left - b.r.left);
    const W = st.width, L0 = 110, R0 = 40;
    const segs = tops.map(c => {
      const l = Math.max(L0, Math.round(c.r.left - st.left) + 6), r = Math.min(W - R0, Math.round(c.r.right - st.left) - 6);
      const apps = panes.filter(x => { const cx = x.r.left + x.r.width / 2; return cx >= c.r.left && cx <= c.r.right; }).sort((a, b) => a.r.top - b.r.top)
        .map(x => { fetchTitle(x.id); const raw = titles.get(x.id) || ""; return { id: x.id, t: /^(chrome|vivaldi|about):/i.test(raw) ? "" : raw, pic: appPic(x.id) || "", min: paneMin.has(x.id) }; });
      return { l, w: Math.max(0, r - l), apps };
    });
    const key = JSON.stringify(segs);
    if (row && fsctl.__vosRowKey === key) return;
    fsctl.__vosRowKey = key;
    if (!row) { row = document.createElement("div"); row.className = "vos-fsbar-row"; fsctl.appendChild(row); }
    row.replaceChildren(...segs.map(sg => {
      const d = document.createElement("div"); d.className = "vos-st"; d.style.left = sg.l + "px"; d.style.width = sg.w + "px";
      for (const a of sg.apps) {
        const e = document.createElement("span"); e.className = "vos-st-app"; e.dataset.id = a.id; if (a.min) { e.setAttribute("data-vos-pane-min", ""); e.title = "Bring back " + a.t; }
        const i = document.createElement("i"); if (a.pic) i.style.setProperty("--vos-st-ic", `url("${a.pic}")`);
        const b = document.createElement("b"); b.textContent = a.t;
        e.append(i, b); d.appendChild(e);
      }
      return d;
    }));
  }
  function fsCtlSync() {
    const pg = activePage(), id = pg?.dataset.id;
    const mem = pg && isTiled(pg) ? membersOf(pg) : [];             // 1.0.339: a split full screen too (none of its apps a window)
    const full = !!pg && !!id && !isStart(pg) && !mission && !lpOn() &&
      (mem.length ? mem.every(m => !floating.has(m) && !winOf(m)) : (!floating.has(id) && !isTiled(pg) && !winOf(id)));
    const desk = document.querySelector("#browser .vos-chain-vosmission") || browserEl()?.classList.contains("fullscreen");   // 1.0.404: FULLY full screen (Vivaldi's own, its toolbars gone - no Desktops button): the bar and its top edge too, to drag the app out
    if (!full || !desk) {                                            // 1.0.321: going as the hover ones go - its entrance backwards
      if (fsBarGo) { fsctl?.removeAttribute("data-reveal"); const g = fsBarGo; fsBarGo = null; requestAnimationFrame(g); }   // 1.0.578: (after its close: hidden first, then undone)
      fsHot?.remove(); if (fsctl?.hasAttribute("data-reveal")) fsctl.removeAttribute("data-reveal");
      if (fsctl?.hasAttribute("data-on")) { const f = fsctl; f.removeAttribute("data-on"); f.setAttribute("data-out", ""); clearTimeout(f.__outT); f.__outT = setTimeout(() => f.removeAttribute("data-out"), 290); }   // 1.0.401 perf: x0.75 rounded up (was 380) - .vos-fsctl[data-out]
      return; }
    if (!fsctl || !fsctl.isConnected) {
      fsctl = document.createElement("div"); fsctl.className = "vos-fsctl ft-titlebar";
      fsctl.innerHTML = `<span class="vos-wctl-ic"><img alt=""></span><div class="vos-pin-ctl" data-dir="h">` +
        [["red", "close", "Close"], ["yellow", "minimize", "Exit full screen"], ["green", "zoom", "Exit full screen"], ["gray", "res", "Light / dark - hold: page size"]].map(([c, a, t]) => `<button class="vos-pc vos-pc-${c} ft-light" data-act="${a}" title="${t}"></button>`).join("") + `</div>`;
    }
    if (!fsctl.classList.contains("vos-fsbar")) {                   // 1.0.394: NOT IN THE TAB BAR - a macOS title bar, revealed at the page's top
      fsctl.classList.add("vos-fsbar");
      const mid = document.createElement("div"); mid.className = "vos-fsbar-mid";
      const tt = document.createElement("span"); tt.className = "vos-fsbar-title";
      mid.append(fsctl.querySelector(".vos-wctl-ic"), tt); fsctl.appendChild(mid);
      fsctl.addEventListener("pointerleave", ev => { if (ev.pointerType === "mouse" && ev.clientY < fsctl.getBoundingClientRect().top + 1) return; fsBarHide(420, ev); });   // (1.0.404: up into the tab bar: it stays)
      fsctl.addEventListener("pointerenter", () => clearTimeout(fsBarT));
      fsctl.addEventListener("pointerdown", () => clearTimeout(fsBarT));
    }
    { const host = browserEl() || document.body; if (fsctl.parentElement !== host) host.appendChild(fsctl); }
    fsBarPlace(id);
    { const vv = mem.length <= 1 && vivPage(id); if (fsctl.hasAttribute("data-vos-viv") !== vv) fsctl.toggleAttribute("data-vos-viv", vv); }   // 1.0.410: Settings: no dark button
    { const lk = mem.length > 1 ? (mem.some(m => barLook(m) === "dark") ? "dark" : "light") : barLook(id); if (fsctl.getAttribute("data-vos-look") !== lk) fsctl.setAttribute("data-vos-look", lk); }   // 1.0.398: the site's look, always (a split: dark if any app is)
    const key = mem.length > 1 ? "split:" + [...mem].sort().join(",") : id;   // (another app of the same split in front: the same buttons, not again)
    fsctl.dataset.ftPage = id;
    if (fsctl.dataset.ftKey !== key) { fsctl.dataset.ftKey = key; fsctl.removeAttribute("data-on"); if (fsBarGo) { fsctl.removeAttribute("data-reveal"); fsBarGo(); fsBarGo = null; } }
    const ic = fsctl.querySelector(".vos-wctl-ic"), multi = mem.length > 1;
    { const imgs = () => [...ic.querySelectorAll(":scope > img")], want = multi ? mem.length : 1;   // (a split: its apps' icons side by side in one pill)
      while (imgs().length < want) { const x = document.createElement("img"); x.alt = ""; ic.appendChild(x); }
      while (imgs().length > want) imgs().pop().remove();
      if (ic.hasAttribute("data-multi") !== multi) ic.toggleAttribute("data-multi", multi);
      if (fsctl.hasAttribute("data-split") !== multi) fsctl.toggleAttribute("data-split", multi);
      if (multi) {
        mem.forEach((m, i) => { let v = appPic(m);
          const x = imgs()[i]; if (v && x.getAttribute("src") !== v) x.src = v; x.style.visibility = v ? "" : "hidden"; });
        for (const a of ["data-plate", "data-tint", "data-vos-dim", "data-empty"]) ic.removeAttribute(a);
        for (const v of ["--vos-tint", "--vos-tint-d", "--vos-tint-l"]) ic.style.removeProperty(v);
        ic.__vosIds = mem; skinMulti(ic, mem, id);
      } else { imgs()[0].style.visibility = ""; mirrorTab(ic, imgs()[0], id); } }
    fsSplitRow(multi ? pg : null);
    if (!fsctl.hasAttribute("data-on")) { clearTimeout(fsctl.__outT); fsctl.removeAttribute("data-out"); void fsctl.offsetWidth; fsctl.setAttribute("data-on", ""); }
  }
  const hintSync = () => {                                           // 1.0.328: the address field's hint without the search engine's name
    for (const i of document.querySelectorAll("#browser .UrlBar-AddressField input[placeholder]")) {
      const ph = i.getAttribute("placeholder"), clean = ph.replace(/^(\S+)\s+.+?\s+(or\s+.+)$/i, "$1 $2");
      if (/google|bing|duckduckgo|ecosia|startpage|yahoo|qwant|brave|kagi|yandex|baidu/i.test(ph) && clean !== ph) i.setAttribute("placeholder", clean);
    }
  };
  addEventListener("vos-tabicons", () => circlesSync());            // 1.0.355: the tab bar's icons redone - every circle of them in step
  setInterval(() => { if (document.hidden) return; circlesSync(); fsCtlSync(); hintSync(); }, 450);
  /* 1.0.516: the full screen app's title bar follows the page AS the Vivaldi window is resized - it took its size from the beat
     above (450 ms) and lagged behind. The page's size change now moves it in the same frame */
  { let fsRO = null, seen = null;
    const fit = () => { if (fsctl?.hasAttribute("data-on") && fsctl.dataset.ftPage) fsBarPlace(fsctl.dataset.ftPage); };
    const watch = () => { const st = document.getElementById("webpage-stack"); if (!st || st === seen) return; seen = st;
      try { fsRO?.disconnect(); fsRO = new ResizeObserver(fit); fsRO.observe(st); } catch (e) {} };
    addEventListener("resize", () => { watch(); fit(); });
    setInterval(watch, 2000); watch(); }   // 1.0.332: one light beat for the three (none while not seen)
  /* 1.0.366: a window whose tab is not in the tab bar now (it is on another desktop): its tab's own icon - the same address the
     tab draws (chrome://favicon2 ?iconUrl=) - never the page's big icon (Claude's cream tile, Calendar's white-rimmed one) */
  const favById = new Map(), favAsk = new Set();
  try { chrome.tabs.onUpdated.addListener((tid, ch) => { if (ch.favIconUrl) favById.set(String(tid), ch.favIconUrl); });
        chrome.tabs.onRemoved.addListener(tid => { favById.delete(String(tid)); favAsk.delete(String(tid)); favAt.delete(String(tid)); favNone.delete(String(tid)); }); } catch (e) {}   // (1.0.403 perf: favAt / favNone too)
  const favAt = new Map(), favNone = new Set();
  function farIcon(id) {
    const k = String(id), f = favById.get(k);
    /* 1.0.372: asked right after a start, before the page had its icon: the empty answer was kept for good, so its buttons
       showed the page's big icon (Claude's cream tile) - an empty answer is asked again until the icon comes */
    if ((f === undefined || (!f && Date.now() - (favAt.get(k) || 0) > 1200)) && !favAsk.has(k)) { favAsk.add(k); favAt.set(k, Date.now());
      try { chrome.tabs.get(Number(k), t => { void chrome.runtime.lastError; const u = t?.favIconUrl || ""; favById.set(k, u); favAsk.delete(k); if (!u && t?.status === "complete") favNone.add(k); else favNone.delete(k); }); } catch (e) { favAsk.delete(k); } }
    return /^(https?:|data:image)/.test(f || "") ? `chrome://favicon2/?size=32&iconUrl=${encodeURIComponent(f)}` : "";
  }
  /* 1.0.372: AN APP'S PICTURE, EVERYWHERE (its window's buttons, its pinned circle, a joined pill): its tab bar icon - the same
     picture, smaller. Not known yet: nothing (filled in the moment it is) - never the page's big icon in its place; that
     one only for a site that has no icon at all */
  /* 1.0.405 perf: during a redraw each icon read ONCE, all of them before the redraw writes anything (renderNow asks for them
     first): reading a tab icon's drawn picture asks for its computed style - after a title bar was written, that recomputed the
     style of the whole interface, once per window (Mission Control with 9 windows: ~20ms a redraw) */
  var picCache = null;
  function appPic(id) {
    const k = String(id);
    if (picCache?.has(k)) return picCache.get(k);
    const v = appPicNow(id); picCache?.set(k, v); return v;
  }
  function appPicNow(id) {
    const v = tabIcon(id); if (v) return v;
    const f = farIcon(id); if (f) return f;
    if (favNone.has(String(id))) { const u = pageOf(String(id))?.querySelector("webview")?.getAttribute("src") || ""; if (/^https?:/.test(u)) try { return favicon(u); } catch (e) {} }
    return "";
  }
  function tabIcon(id) {
    if (!document.getElementById("tab-" + id)) return farIcon(id);
    /* 1.0.374: THE PICTURE THE TAB BAR DRAWS - read from its picture as drawn (its look's own version when it has one, else its
       icon), not from the stored "other version" (it changed while a page loaded: Claude's cream tile while its tab showed
       its star) */
    const tab = document.getElementById("tab-" + id), im = tab?.querySelector(".favicon img, .site-icon img") || tab?.querySelector("img");
    if (im) { const c = getComputedStyle(im).content, m = /^url\("(.*)"\)$/.exec(c || ""); if (m && m[1]) return m[1]; }
    const src = im?.currentSrc || im?.src || "";
    if (src || !tab) return src;
    /* 1.0.344: Vivaldi's own pages (Settings, Downloads...) draw their tab icon as a drawing, not a picture: that drawing,
       in the colour it shows in */
    const svg = tab.querySelector(".favicon svg, .site-icon svg, svg"); if (!svg) return "";
    const ink = getComputedStyle(svg).color || "#888", key = svg.outerHTML.length + "|" + ink;
    if (svg.__vosIc?.key === key) return svg.__vosIc.url;
    try {
      const c = svg.cloneNode(true);
      if (!c.getAttribute("xmlns")) c.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      if (!c.getAttribute("viewBox")) { const w = svg.getAttribute("width") || 16, h = svg.getAttribute("height") || 16; c.setAttribute("viewBox", `0 0 ${w} ${h}`); }
      c.setAttribute("width", "16"); c.setAttribute("height", "16"); c.setAttribute("color", ink); c.style.color = ink;
      /* 1.0.409: its colour goes with it - the tab bar paints the drawing through a style rule (fill: currentColor) that the copy
         does not carry: its shapes came out black (Settings' gear invisible on its window's black circle in Dark) */
      if (!c.getAttribute("fill") || c.getAttribute("fill") === "currentColor") c.setAttribute("fill", ink);
      c.querySelectorAll("[fill]").forEach(n => { if (n.getAttribute("fill") === "currentColor") n.setAttribute("fill", ink); });
      const url = "data:image/svg+xml," + encodeURIComponent(new XMLSerializer().serializeToString(c).replace(/currentColor/g, ink));
      svg.__vosIc = { key, url }; return url;
    } catch (e) { return ""; }
  }
  function tileGesture(e, strip, win) {
    const page = strip.closest(".webpageview[data-id]"), id = page?.dataset.id;
    if (!id || e.button !== 0) return;
    e.stopPropagation();                                             // Vivaldi's own tile drag never starts (it took the tile out early)
    const src = win.dataset.ftFloat || null, full = !src, pid = e.pointerId, sx = e.clientX, sy = e.clientY;   // full: a split shown full screen
    const ownOf = () => full ? (rootOf(pageOf(id)) || win) : targetOf(pageOf(src));
    const icon = document.createElement("img"); icon.alt = ""; icon.decoding = "sync";   // loaded now, while the button is down
    icon.src = tabIcon(id) || favicon(page.querySelector("webview")?.getAttribute("src") || "");
    chrome.tabs.get(Number(id), t => { void chrome.runtime.lastError; if (!tabIcon(id) && t) icon.src = t.favIconUrl || favicon(t.url || t.pendingUrl || ""); });
    let ghost = null, tgt = null, side = null, pane = null, tgtPane = null;
    const paneAt = (el, x, y) => (el ? $$(".webpageview[data-id]", el) : []).find(p => p.dataset.id !== id && !paneMin.has(p.dataset.id) && inRect(x, y, p.getBoundingClientRect())) || null;
    const move = ev => {
      if (ev.pointerId !== pid) return;
      if (!ghost) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
        paneCtlHide();
        ghost = document.createElement("div"); ghost.className = "vos-mc-icon vos-tile-ghost";
        ghost.appendChild(icon);
        (browserEl() || document.body).appendChild(ghost);
        page.setAttribute("data-vos-tile-lift", "");
        browserEl()?.setAttribute("data-vos-tiledrag", "");          // no page takes the pointer while a pane is held (it would stop at the first one)
        try { strip.setPointerCapture(pid); } catch (e) {}
        ghost.animate([{ scale: "0.5", opacity: 0 }, { scale: "1", opacity: 1 }], { duration: 120, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" });   // 1.0.401 perf: x0.75 (was 160)
      }
      ev.preventDefault();
      const ownEl = ownOf(), ownR = full ? null : ownEl?.getBoundingClientRect();   // 1.0.401 perf: read before the icon's move is written
      ghost.style.translate = `${Math.round(ev.clientX - 22)}px ${Math.round(ev.clientY - 22)}px`;
      if (full || inRect(ev.clientX, ev.clientY, ownR)) {   // inside its own window: onto another pane of it - the split re-arranged
        tgt = null;
        pane = paneAt(ownEl, ev.clientX, ev.clientY);
        side = pane ? splitPreview(src || pane.dataset.id, ev.clientX, ev.clientY, null, ownEl, pane.getBoundingClientRect()) : (splitPreview(null), null);
        return;
      }
      pane = null;
      const t = splitTargetAt(src, ev.clientX, ev.clientY);
      tgt = t ? t.w : null; tgtPane = t?.pane || null;
      side = tgt ? splitPreview(tgt, ev.clientX, ev.clientY, null, targetOf(pageOf(tgt)), tgtPane ? pageOf(tgtPane)?.getBoundingClientRect() : null) : (splitPreview(null), null);
    };
    const up = ev => {
      if (ev.pointerId !== pid) return;
      removeEventListener("pointermove", move, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true);
      if (!ghost) { if (ev.type === "pointerup") { activate(id); render(); if (!src || !pip.includes(src)) paneCtlToggle(page); } return; }   // a click: that tile, and its own buttons (1.0.426)
      const g = ghost; ghost = null;
      browserEl()?.removeAttribute("data-vos-tiledrag");
      try { strip.releasePointerCapture(pid); } catch (e) {}
      splitPreview(null);
      page.removeAttribute("data-vos-tile-lift");
      g.animate([{ scale: "1", opacity: 1 }, { scale: "0.6", opacity: 0 }], { duration: 140, easing: "ease-in", fill: "forwards" }).finished.catch(() => {}).then(() => g.remove()) && setTimeout(() => g.remove(), 2500);
      setTimeout(() => g.remove(), 400);
      if (ev.type !== "pointerup") return;
      const x = ev.clientX, y = ev.clientY;
      const own = ownOf()?.getBoundingClientRect();
      if (pane && side) { rearrange(src || id, id, pane.dataset.id, side, full); return; }   // within its window: on that side of that pane
      if (full) return;                                              // a full-screen split: nothing else
      if (tgt && side) {                                            // onto another window: it joins it on that side
        joinHide(id, tgt); tileToDesktop({ id, src }, x, y);
        const t1 = Date.now(), to = tgt, sd = side, tp = tgtPane;
        const wait = async () => {                                   // out of its split and a window of its own first, then into the other
          if (isTiled(pageOf(id)) || !floating.has(id)) { if (Date.now() - t1 < 3000) setTimeout(wait, 30); else joinShow(id); return; }
          await new Promise(r => setTimeout(r, 60));
          await joinInto(id, to, sd, tp);                            // 1.0.427
        };
        setTimeout(wait, 120);
        return;
      }
      if (inRect(x, y, own) || !inRect(x, y, stackRect())) return;  // its own window, or outside: nothing
      tileToDesktop({ id, src }, x, y);                              // the desktop: its own window, there
      const f = frac[id];                                            // wholly on the screen
      if (f) { f.x = Math.max(0.01, Math.min(0.99 - f.w, f.x)); f.y = Math.max(0.01, Math.min(0.99 - f.h, f.y)); }
    };
    addEventListener("pointermove", move, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
  }
  /* WHATSAPP WEB: it follows its window's width - all of it when wide, the chats as a slim strip of their pictures when
     narrower, only the chat when narrower still; a button at the start of the chat's header steps through them */
  const WA_CODE = `(() => {
    if (window.__vosWa) { window.__vosWa(); return "again"; }
    /* three levels, the button steps through them: 0 all, 1 the chats as their pictures only (every other left panel away),
       2 only the chat. 1.0.424: THEY FOLLOW THE WINDOW'S WIDTH - wide (900px and up): all; narrower: the slim picture strip;
       narrower still (under 600px): only the chat. A click on the button changes it for that width only (kept). */
    const SLIM = 900, CHAT = 600, mem = {};
    const get = k => { try { return localStorage.getItem(k); } catch (e) { return mem[k] ?? null; } };
    const set = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { mem[k] = v; } };
    const band = () => innerWidth < CHAT ? 2 : innerWidth < SLIM ? 1 : 0;
    const key = () => "vosWaLevel2:" + ["wide", "slim", "chat"][band()];
    let peek = false;                                  // 1.0.436: SEARCH with the chats as pictures - the whole list for a moment
    const level = () => { if (peek) return 0; const raw = get(key()), v = raw == null || raw === "" ? NaN : Number(raw); return v === 0 || v === 1 || v === 2 ? v : band(); };
    const st = document.createElement("style"); st.id = "vos-wa";
    st.textContent = [
      "[data-vos-wa-off]{display:none!important}",
      "[data-vos-wa-wide]{flex:1 1 auto!important;max-width:none!important;width:auto!important;min-width:0!important;border-left:0!important;box-shadow:none!important}",
      "[data-vos-wa-fit]{min-width:0!important;max-width:100%!important;width:100%!important}",
      "[data-vos-wa-thin]{flex:0 0 var(--vos-wa-w,76px)!important;width:var(--vos-wa-w,76px)!important;min-width:var(--vos-wa-w,76px)!important;max-width:var(--vos-wa-w,76px)!important;overflow:hidden!important;box-sizing:border-box!important;border-right:1px solid var(--border-stronger,rgba(134,150,160,.24))!important}",
      "[data-vos-wa-thin] [role=grid] *,[data-vos-wa-thin] [role=listbox] *{visibility:hidden!important}",
      "[data-vos-wa-thin] [data-vos-wa-av],[data-vos-wa-thin] [data-vos-wa-av] *{visibility:visible!important}",
      "[data-vos-wa-thin] [data-vos-wa-sel]{visibility:visible!important}",
      "[data-vos-wa-thin] [data-vos-wa-sel]::before{content:'';position:absolute;top:4px;bottom:4px;left:6px;right:7px;border-radius:14px;background:var(--background-default-active,rgba(134,150,160,.22));visibility:visible;pointer-events:none;z-index:0}",
      "[data-vos-wa-thin] [data-vos-wa-sel] [data-vos-wa-av]{position:relative;z-index:1}",
      "[data-vos-wa-thin] header{display:none!important}",
      "#vos-wa-btn{flex:none;width:34px;height:34px;margin:0 6px 0 2px;border:0;border-radius:50%;background:transparent;color:inherit;opacity:.75;display:grid;place-items:center;cursor:pointer;position:relative;z-index:5}",
      "#vos-wa-btn:hover{opacity:1;background:rgba(127,127,127,.18)}",
      "#vos-wa-btn svg{width:20px;height:20px}",
      "#vos-wa-btn.vos-wa-float{position:absolute;top:12px;left:12px;margin:0;z-index:50}",
      "[data-vos-wa-host]{position:relative!important}",
      "#vos-wa-find{display:none}",
      "[data-vos-wa-thin]{position:relative!important;padding-top:54px!important}",
      "[data-vos-wa-thin]>#vos-wa-find{display:grid!important;place-items:center;position:absolute;top:9px;left:50%;transform:translateX(-50%);width:38px;height:38px;margin:0;padding:0;border:0;border-radius:50%;background:rgba(127,127,127,.16);color:inherit;cursor:pointer;z-index:6;visibility:visible!important}",
      "[data-vos-wa-thin]>#vos-wa-find:hover{background:rgba(127,127,127,.28)}",
      "#vos-wa-find svg{width:19px;height:19px;visibility:visible!important}",
      // 1.0.461: the chats folded (pictures or away) never touch what opens on the chat's right (search in the chat, contact info,
      // media...): the row is laid out by Bento OS - the strip, the chat, then each right panel at its own width (WhatsApp's grid
      // would otherwise move the panels into the slots of the hidden left ones, where they got no room)
      "[data-vos-wa-row]{display:flex!important;flex-direction:row!important;flex-wrap:nowrap!important}",
      "[data-vos-wa-row]>[data-vos-wa-pane]{flex:0 0 var(--vos-wa-pw)!important;width:var(--vos-wa-pw)!important;max-width:var(--vos-wa-pw)!important;min-width:0!important;grid-column:auto!important;position:relative!important;left:auto!important;right:auto!important}",
      "[data-vos-wa-row]>[data-vos-wa-wide]{grid-column:auto!important}",
      "[data-vos-wa-wide][data-vos-wa-fit]{width:auto!important;max-width:none!important}"
    ].join("");
    (document.head || document.documentElement).appendChild(st);
    const ICONS = [
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M10 4.5v15"/></svg>',
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M7.5 4.5v15"/><circle cx="5.6" cy="9" r=".6" fill="currentColor"/><circle cx="5.6" cy="12" r=".6" fill="currentColor"/><circle cx="5.6" cy="15" r=".6" fill="currentColor"/></svg>',
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/></svg>'];
    const TITLES = ["Chats: all - click: pictures only", "Chats: pictures only - click: only the chat", "Only the chat - click: show the chats"];
    const fit = from => {                           // the page follows the window: no part of it wider than it (WhatsApp keeps 748px)
      for (let e = from; e && e !== document.documentElement; e = e.parentElement)
        if (!e.hasAttribute("data-vos-wa-fit") && parseFloat(getComputedStyle(e).minWidth) >= 300) e.setAttribute("data-vos-wa-fit", "");
    };
    const WA_ATTRS = ["data-vos-wa-off", "data-vos-wa-wide", "data-vos-wa-thin", "data-vos-wa-host", "data-vos-wa-rail", "data-vos-wa-row", "data-vos-wa-pane"];
    const clear = () => document.querySelectorAll(WA_ATTRS.map(a => "[" + a + "]").join(",")).forEach(e => { for (const a of WA_ATTRS) e.removeAttribute(a); });
    const button = (host, float) => {
      let b = document.getElementById("vos-wa-btn");
      if (b && b.parentElement !== host) { b.remove(); b = null; }
      if (!b) {
        b = document.createElement("button"); b.id = "vos-wa-btn"; b.type = "button";
        b.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); set(key(), String((level() + 1) % 3)); apply(); }, true);
        host.insertBefore(b, host.firstChild);
      }
      b.classList.toggle("vos-wa-float", !!float);
      return b;
    };
    const apply = () => {
      const side = document.getElementById("side"), main = document.getElementById("main");
      fit(main || side);
      if (!side) return;
      clear();                                                       // (measured as WhatsApp lays it out)
      // the row of columns: the list's column (the first one with a wide column on its right) and that column (the chat - or the empty panel)
      let colList = null;
      for (let e = side; e && e.parentElement && e !== document.body; e = e.parentElement) {
        const r = e.getBoundingClientRect();
        if ([...e.parentElement.children].some(x => x !== e && x.getBoundingClientRect().left >= r.right - 4 && x.getBoundingClientRect().width > 120)) { colList = e; break; }
      }
      if (!colList) return;
      const row = colList.parentElement;
      let colChat = main; if (colChat) while (colChat.parentElement && colChat.parentElement !== row) colChat = colChat.parentElement;
      if (!colChat || colChat.parentElement !== row) colChat = [...row.children].filter(x => x !== colList && x.getBoundingClientRect().width > 120).sort((p, q) => q.getBoundingClientRect().left - p.getBoundingClientRect().left)[0] || null;   // the empty panel: the right-most wide one
      if (!colChat) return;
      let lv = level(); if (!main && lv === 2) lv = 1;               // no chat open: the chats stay (as pictures at least)
      const cl = colChat.getBoundingClientRect().left, cr = colChat.getBoundingClientRect().right;
      // 1.0.461: the panels open on the chat's right, measured as WhatsApp lays them out (before anything is folded)
      const panes = lv >= 1 ? [...row.children].filter(x => x !== colList && x !== colChat && getComputedStyle(x).display !== "none" && x.getBoundingClientRect().width > 40 && x.getBoundingClientRect().left >= cr - 4) : [];
      const paneW = panes.map(x => Math.round(x.getBoundingClientRect().width));
      if (lv >= 1) {
        // every other left panel away (the drawer in that row) - 1.0.447: but never WhatsApp's icon bar (Chats, Status, Channels,
        // Communities, Settings, you): it stays, and a click on it shows the whole side for a moment (as the search button does)
        // 1.0.461: all measured first, then folded (hiding one moved the others in WhatsApp's grid: a panel on the chat's
        // right slid left and was taken for a left one - so search in the chat, contact info... never showed)
        const offs = [], rails = [];
        for (const x of row.children) if (x !== colList && x !== colChat && !panes.includes(x) && x.getBoundingClientRect().left < cl + 4) offs.push(x);
        for (let e = row; e && e.id !== "app"; e = e.parentElement) {
          const par = e.parentElement; if (!par) break;
          for (const x of par.children) {
            if (x === e || x.contains(colChat)) continue;
            const r = x.getBoundingClientRect();
            if (r.right > cl + 4 || r.height <= 200) continue;
            if (r.width > 0 && r.width <= 110 && x.querySelector("button, [role=button]")) rails.push(x);   // (the icon bar)
            else offs.push(x);
          }
        }
        for (const x of offs) x.setAttribute("data-vos-wa-off", "");
        for (const x of rails) x.setAttribute("data-vos-wa-rail", "");
        colChat.setAttribute("data-vos-wa-wide", "");
        row.setAttribute("data-vos-wa-row", "");
        panes.forEach((x, i) => { x.setAttribute("data-vos-wa-pane", ""); const w = Math.min(paneW[i], Math.max(260, Math.round(innerWidth * 0.45))) + "px"; if (x.style.getPropertyValue("--vos-wa-pw") !== w) x.style.setProperty("--vos-wa-pw", w); });
        if (lv === 2) colList.setAttribute("data-vos-wa-off", "");
        else {                                                       // the chats as their pictures: only the list, a narrow strip
          colList.setAttribute("data-vos-wa-thin", "");
          let fb = document.getElementById("vos-wa-find");                // the search button at the top of the strip
          if (fb && fb.parentElement !== colList) { fb.remove(); fb = null; }
          if (!fb) {
            fb = document.createElement("button"); fb.id = "vos-wa-find"; fb.type = "button"; fb.title = "Search chats";
            fb.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20 20"/></svg>';
            fb.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); find(); }, true);
            colList.appendChild(fb);
          }
          const list = side.querySelector("[role=grid],[role=listbox]");
          if (list) for (const x of side.children) if (!x.contains(list)) x.setAttribute("data-vos-wa-off", "");
          // as wide as a picture with the same room on both sides (its own left gap, again on its right)
          // in each row only its picture shows (a photo, or WhatsApp's own default picture): the left-most square of picture size
          // (only the picture itself - the photo, or WhatsApp's own default picture - never a bigger box around it, which also
          // holds other marks; and looked at again every time: WhatsApp reuses its rows for other chats as the list scrolls)
          for (const rowEl of (list || side).querySelectorAll("[role=row],[role=listitem]")) {
            const rr = rowEl.getBoundingClientRect();
            const sq = el => { const r = el.getBoundingClientRect(); return r.width >= 28 && r.width <= 64 && Math.abs(r.width - r.height) < 3 && r.left - rr.left < 40 ? r : null; };
            let pick = null, pr = null;
            for (const im of rowEl.querySelectorAll("img")) { const r = sq(im); if (r && (!pr || r.width > pr.width)) { pick = im; pr = r; } }   // a photo
            if (!pick) for (const sv of rowEl.querySelectorAll("svg")) {                                     // no photo: the default picture
              const r = sq(sv); if (!r) continue;
              let el = sv;                                                                                   // (with its own round box, when that box is the same size)
              for (let up = sv.parentElement; up && up !== rowEl; up = up.parentElement) { const u = up.getBoundingClientRect(); if (Math.abs(u.width - r.width) < 2 && Math.abs(u.height - r.height) < 2) el = up; else break; }
              if (!pr || r.width > pr.width) { pick = el; pr = r; }
            }
            for (const m of rowEl.querySelectorAll("[data-vos-wa-av]")) if (m !== pick) m.removeAttribute("data-vos-wa-av");
            if (pick && !pick.hasAttribute("data-vos-wa-av")) pick.setAttribute("data-vos-wa-av", "");
          }
          // the chat that is open: highlighted (WhatsApp's own selected mark - or the row with the open chat's picture)
          const rowsAll = [...(list || side).querySelectorAll("[role=row],[role=listitem]")];
          let selRow = rowsAll.find(rw => rw.getAttribute("aria-selected") === "true" || rw.querySelector("[aria-selected=true]"));
          if (!selRow && main) {
            const hp = main.querySelector("header img")?.getAttribute("src");
            if (hp) selRow = rowsAll.find(rw => [...rw.querySelectorAll("img")].some(im => im.getAttribute("src") === hp));
          }
          for (const rw of rowsAll) { const on = rw === selRow; if (rw.hasAttribute("data-vos-wa-sel") !== on) rw.toggleAttribute("data-vos-wa-sel", on); }
          const pic = [...(list || side).querySelectorAll("img")].find(im => { const r = im.getBoundingClientRect(); return r.width >= 28 && r.width <= 80 && Math.abs(r.width - r.height) < 4; });
          for (let e = side; e && e !== colList.parentElement; e = e.parentElement) if (e.scrollLeft) e.scrollLeft = 0;   // (never scrolled sideways)
          if (pic) {
            const row = pic.closest("[role=row],[role=listitem]") || colList;
            const r = pic.getBoundingClientRect(), gap = Math.max(6, Math.min(30, r.left - row.getBoundingClientRect().left));   // its own row's left room
            const w = Math.round(gap * 2 + r.width + 1) + "px";      // (+ its 1px line)
            if (colList.style.getPropertyValue("--vos-wa-w") !== w) colList.style.setProperty("--vos-wa-w", w);
          }
        }
      }
      const head = main ? main.querySelector("header") : null;
      if (!head) colChat.setAttribute("data-vos-wa-host", "");
      const b = head ? button(head, false) : button(colChat, true);
      if (!b.firstChild) b.innerHTML = ICONS[0];                     // one icon at every level
      b.title = TITLES[lv];
    };
    // the search button: the whole list with its search field ready; the pictures again once you pick a chat or leave it
    const find = () => {
      peek = true; apply();
      setTimeout(() => {
        const box = document.querySelector('#side [contenteditable="true"], #side input[type="text"], #side input:not([type]), #side [role="textbox"]');
        if (!box) return;
        box.click?.(); box.focus();
        const done = () => setTimeout(() => {
          const a = document.activeElement;
          if (a && document.getElementById("side")?.contains(a) && (a.isContentEditable || a.tagName === "INPUT")) return box.addEventListener("blur", done, { once: true });   // (still searching)
          peek = false; apply();
        }, 300);
        box.addEventListener("blur", done, { once: true });
      }, 60);
    };
    addEventListener("resize", () => apply());
    // 1.0.447: the icon bar with the chats as pictures (or only the chat): what it opens is shown - the whole side, for a moment;
    // the pictures (or the chat) again once you pick a chat or click in the chat
    const endPeek = () => { if (!peek) return; peek = false; apply(); };
    addEventListener("pointerdown", e => {
      const t = e.target; if (!(t instanceof Element)) return;
      if (t.closest("[data-vos-wa-rail]")) { if (!peek) { peek = true; setTimeout(apply, 0); } return; }
      if (peek && t.closest("#main")) return endPeek();
      if (peek && t.closest("#side [role=row], #side [role=listitem]")) setTimeout(endPeek, 250);
    }, true);
    // (WhatsApp changes all the time - messages, typing, its list while scrolling: looked at once soon, then at most ~7 times a second)
    let q = 0, lastWa = 0; new MutationObserver(ms => { if (ms.every(m => [...m.addedNodes, ...m.removedNodes].every(n => n.id === "vos-wa-btn" || n.id === "vos-wa-find"))) return; if (q) return; const wait = Math.max(0, 150 - (performance.now() - lastWa)); q = setTimeout(() => requestAnimationFrame(() => { q = 0; lastWa = performance.now(); apply(); }), wait); }).observe(document.body || document.documentElement, { childList: true, subtree: true });
    window.__vosWa = apply; apply(); return "set";
  })()`;
  function waHook(wv) {
    if (!wv || wv.__vosWaHook || typeof wv.executeScript !== "function") return;
    const src = wv.getAttribute("src") || "";
    if (!/^https:\/\/web\.whatsapp\.com\//.test(src)) return;
    wv.__vosWaHook = true;
    const run = () => { try { wv.executeScript({ code: WA_CODE }, () => void chrome.runtime.lastError); } catch (e) {} };
    wv.addEventListener("loadstop", () => setTimeout(run, 400));
    run();
  }
  (window.vosBeat || (f => setInterval(f, 2500)))(() => { for (const wv of document.querySelectorAll("#webpage-stack webview")) if (!wv.__vosWaHook) waHook(wv); });
  /* OUTLOOK ON THE WEB (a company's webmail): its "Mail" title at the top names the mailbox - the main mailbox of the
     folder list ("Contoso" -> "Contoso Mail"), so two mail windows are told apart at a glance. Read from the page
     itself (nothing about any account is kept in Bento OS) */
  const OWA_CODE = `(() => {
    const isTop = e => { const r = e.getBoundingClientRect(); return r.top < 70 && r.left < innerWidth / 2 && r.width > 0; };
    const label = () => {                            // the app title: a short "Mail" in the top bar
      for (const e of document.querySelectorAll("span, div, a, button")) {
        if (e.childElementCount) continue;
        const t = (e.getAttribute("data-vos-owa") || e.textContent || "").trim();
        if (t === "Mail" && isTop(e)) return e;
        if (e.hasAttribute("data-vos-owa") && isTop(e)) return e;
      }
      return null;
    };
    // a folder's own name: unread counts and screen-reader words taken off ("Inbox 9 9 Unread" -> "Inbox")
    const clean = t => String(t || "").replace(/\\b\\d+\\s+(unread|items?)\\b.*$/i, "").replace(/\\b(unread|selected|expanded|collapsed|has subfolders)\\b.*$/i, "").replace(/(\\s+\\d+)+\\s*$/, "").replace(/\\s+/g, " ").trim();
    const FOLDER = /^(favou?rites|inbox|drafts|sent items|sent|deleted items|deleted|junk e-?mail|junk|archive|notes|outbox|conversation history|rss (feeds|subscriptions)|search folders|clutter|scheduled|snoozed)$/i;
    const mailbox = () => {                          // the main mailbox: the top folder that HAS folders (not Favorites - whose
      const items = [...document.querySelectorAll("[role=treeitem]")];   // Inbox, Sent Items... are only shortcuts)
      const own = e => {                             // its own name (not its subfolders'), without an unread count
        const a = e.getAttribute("aria-label") || e.getAttribute("title");
        if (a) return a.split(",")[0];
        for (const c of e.childNodes) {
          if (c.nodeType === 3 && c.textContent.trim()) return c.textContent;
          if (c.nodeType === 1 && !c.matches("[role=group],[role=treeitem]") && !c.querySelector("[role=treeitem]") && (c.innerText || c.textContent || "").trim()) return c.innerText || c.textContent;
        }
        return "";
      };
      const lvl = e => Number(e.getAttribute("aria-level")) || (() => { let n = 1; for (let p = e.parentElement; p; p = p.parentElement) if (p.matches?.("[role=treeitem]")) n++; return n; })();
      const hasKids = (e, i) => e.hasAttribute("aria-expanded") || !!e.querySelector("[role=treeitem]") || (items[i + 1] && lvl(items[i + 1]) > lvl(e));
      const roots = items.map((e, i) => ({ e, i, l: lvl(e) })).filter(x => hasKids(x.e, x.i));
      const top = Math.min(...roots.map(x => x.l));
      for (const x of roots.filter(x => x.l === top)) {
        const t = clean(own(x.e).split("\\n")[0]);
        if (t && !FOLDER.test(t) && t.length < 60) return t;
      }
      const m = /^(?:mail|outlook|inbox)(?:\\s*\\(\\d+\\))?\\s*[-–]\\s*(.+?)\\s*[-–]\\s*outlook/i.exec(document.title || "");   // "Mail - Name - Outlook"
      const t = m ? clean(m[1]) : "";
      return t && !FOLDER.test(t) ? t : "";
    };
    const KEEP = "vosOwaMailbox:" + location.host;   // (the last right name: kept while the folder list is not drawn yet)
    const apply = () => {
      const l = label(); let n = mailbox();
      if (n) { try { localStorage.setItem(KEEP, n); } catch (e) {} }
      else { try { n = localStorage.getItem(KEEP) || ""; } catch (e) {} }
      if (!l) return false;
      if (!n) { if (l.hasAttribute("data-vos-owa") && l.textContent !== "Mail") l.textContent = "Mail"; return false; }   // (never a folder's name - plain Mail until it is known)
      if (!l.hasAttribute("data-vos-owa")) l.setAttribute("data-vos-owa", "Mail");
      const want = n + " Mail";
      if (l.textContent !== want) l.textContent = want;
      return true;
    };
    if (!window.__vosOwa) {
      window.__vosOwa = apply;
      let q = 0; new MutationObserver(() => { if (!q) q = setTimeout(() => { q = 0; apply(); }, 300); }).observe(document.documentElement, { childList: true, subtree: true });
    }
    return apply() ? "named" : "not yet";
  })()`;
  const OWA_URL = /^https:\/\/[^/]*(webmail|mail|outlook|owa)[^/]*\/(owa|mail)\b|^https:\/\/[^/]*webmail\.[^/]+\//i;
  function owaHook(wv) {
    if (!wv || wv.__vosOwaHook || typeof wv.executeScript !== "function") return;
    if (!OWA_URL.test(wv.getAttribute("src") || "")) return;
    wv.__vosOwaHook = true;
    const run = () => { try { wv.executeScript({ code: OWA_CODE }, () => void chrome.runtime.lastError); } catch (e) {} };
    wv.addEventListener("loadstop", () => { setTimeout(run, 800); setTimeout(run, 3000); });
    run();
  }
  (window.vosBeat || (f => setInterval(f, 2500)))(() => { for (const wv of document.querySelectorAll("#webpage-stack webview")) if (!wv.__vosOwaHook) owaHook(wv); });
  /* 1.0.518: the click file, in every page as it loads - Vivaldi never runs the registered copy in its pages (only pages open
     at the start got it, by hand), so a click in a page opened later did not bring its window up */
  const clickHook = wv => { if (wv.__vosClickHook) return; wv.__vosClickHook = true;
    const go = () => { const tabId = tabOfWv(wv); if (!tabId || !chrome.scripting?.executeScript) return;
      chrome.scripting.executeScript({ target: { tabId, allFrames: true }, world: "ISOLATED", injectImmediately: true, files: ["custom-vivaldi-os-page-look.js"] }).catch(() => {}); };
    wv.addEventListener("loadcommit", e => { if (e.isTopLevel) setTimeout(go, 0); }); wv.addEventListener("contentload", go); go(); };
  (window.vosBeat || (f => setInterval(f, 2500)))(() => { for (const wv of document.querySelectorAll("#webpage-stack webview")) clickHook(wv); });
  /* 1.0.425: A CLICK IN A WINDOW BEHIND ANOTHER brings it to the front - the page-start file, on the extension's own side of
     each page, sends each real click here as a message (with the tab it came from); before, only the keyboard focus moving
     there was heard, and a click soon after the pointer arrived was taken for a hover and ignored (it took a second click) */
  chrome.runtime?.onMessage?.addListener((m, sender) => {
    if (!m || m.vosClick !== 1 || !sender?.tab || sender.id !== chrome.runtime.id) return;
    if (myWindowId != null && sender.tab.windowId !== myWindowId) return;   // (a tab of another Vivaldi window)
    if (lpOn() || mission || swiping || sw) return;
    const pid = String(sender.tab.id);
    const w = winOf(pid); if (!w || !floating.has(w) || minimized.has(w) || awayWs(w)) return;
    const want = groupFloat.has(w) ? pid : w;
    if (zOrder[zOrder.length - 1] === w && activePage()?.dataset.id === want) return;   // (already the front one)
    hover = null; noRaise = null; window.__ftQuietTint = null; focusInAt = clickInAt = Date.now();   // (1.0.518: nothing after it takes it for a hover)
    activate(want);
    if (zOrder[zOrder.length - 1] !== w) raise(w);
    render();
  });
  /* SMART GRABBERS: the colour at the top of each page, read from the page now and then (and when it loads):
     its grabbers are white on a dark page, dark on a light one (CSS: data-vos-tone) */
  const TONE_CODE = "(() => { if (document.getElementById('vos-dark')) return ['rgb(24, 24, 24)', '', 'dark']; const solid = c => { const m = /rgba?\\(([\\d.]+), ([\\d.]+), ([\\d.]+)(?:, ([\\d.]+))?/.exec(c || ''); return !!m && (m[4] == null || +m[4] >= 0.5); }; let e = document.elementFromPoint(innerWidth / 2, 6), fg = ''; while (e) { const cs = getComputedStyle(e); if (!fg) fg = cs.color; if (solid(cs.backgroundColor)) return [cs.backgroundColor, fg]; e = e.parentElement; } const r = getComputedStyle(document.documentElement), b = getComputedStyle(document.body || document.documentElement); const c = [b.backgroundColor, r.backgroundColor].find(solid) || ''; return [c, fg || b.color, r.colorScheme]; })()";   // see-through colours (a faint tint over the page) are skipped: the page's own colour counts
  let toneRead = new WeakMap();
  addEventListener("vos-appearance", () => { toneRead = new WeakMap(); setTimeout(queueRender, 400); setTimeout(queueRender, 1200); });   // dark / light changed: every page's colour read again
  const toneOf = c => { const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(c || ""); if (!m || (m[4] != null && +m[4] < 0.2)) return "light"; return (0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3]) / 255 < 0.5 ? "dark" : "light"; };
  /* 1.0.384: EVERY WINDOW'S OWN TITLE STRIP - always there, part of the window (its page moved down under it): the page's
     top colour, its buttons at the left, its icon and title in the middle */
  /* 1.0.391: A macOS TITLE BAR - every window's own, in its look (light or dark, as its page shows); nothing read from the page */
  const STRIP_SEL = ".webpageview[data-ft-float][data-ft-notitle]:not([data-ft-pip])";   // (1.0.394: a full screen window too)
  /* 1.0.396: A SPLIT'S TITLE BAR - each app's icon and title, over its own column (the apps under it beside it); its look:
     dark if any app along its top is dark, light only if all of them are - never which app the pointer is over */
  function splitStrip(pg, tb) {
    /* 1.0.405 fix: measured at the window's real size - while it is scaled (Mission Control, a glide, a pinned look) the boxes
       on screen are shrunk: the columns came out wrong and stayed (both titles stacked at the left, by the buttons) */
    const r0 = pg.getBoundingClientRect(), PW = pg.offsetWidth, PH = pg.offsetHeight;
    if (!r0.width || !PW || !PH) return false;
    const kx = r0.width / PW, ky = r0.height / PH;
    const unscale = b => ({ left: (b.left - r0.left) / kx, top: (b.top - r0.top) / ky, width: b.width / kx, height: b.height / ky, get right() { return this.left + this.width; } });
    const rr = { left: 0, top: 0, width: PW, height: PH };
    const panes = $$(".webpageview[data-id]", pg).map(p => ({ p, id: p.dataset.id, r: unscale((tileOf(p) || p).getBoundingClientRect()) })).filter(x => x.r.width > 4);
    if (!panes.length) return false;
    for (const x of panes) { const at = x.r.top < 40; if (!paneMin.has(x.id) && x.p.hasAttribute("data-vos-under-bar") !== at) x.p.toggleAttribute("data-vos-under-bar", at); }   // 1.0.427: its top meets the title bar - square there
    panePlaces(panes, PW, PH);                                        // 1.0.426: a minimized pane's icon stays where it was
    const top = panes.filter(x => x.r.top - rr.top < 40).sort((a, b) => a.r.left - b.r.left);
    const lk = (top.length ? top : panes).filter(x => !paneMin.has(x.id)).some(x => barLook(x.id) === "dark") ? "dark" : "light";
    if (tb.getAttribute("data-vos-strip-look") !== lk) tb.setAttribute("data-vos-strip-look", lk);
    if (pg.getAttribute("data-vos-frame") !== lk) pg.setAttribute("data-vos-frame", lk);   // 1.0.427: the frame in the title bar's look
    if (!tb.hasAttribute("data-vos-split")) tb.setAttribute("data-vos-split", "");
    const cols = top.map(c => ({ c, apps: panes.filter(x => { const cx = x.r.left + x.r.width / 2; return cx >= c.r.left && cx <= c.r.right; }).sort((a, b) => a.r.top - b.r.top) }));
    for (const x of panes) if (!cols.some(k => k.apps.includes(x))) cols[0]?.apps.push(x);   // (none left out)
    const W = rr.width, L0 = 92, R0 = 36;
    const segs = cols.map(k => { const l = Math.max(L0, Math.round(k.c.r.left - rr.left) + 6), r = Math.min(W - R0, Math.round(k.c.r.right - rr.left) - 6);
      return { l, w: Math.max(0, r - l), apps: k.apps.map(x => { fetchTitle(x.id); const raw = titles.get(x.id) || ""; return { id: x.id, t: /^(chrome|vivaldi|about):/i.test(raw) ? "" : raw, pic: appPic(x.id) || "", min: paneMin.has(x.id) }; }) }; });
    if (!pg.__vosStripRO) (pg.__vosStripRO = new ResizeObserver(() => { if (pg.isConnected) stripSync(pg); })).observe(pg);   // 1.0.426: measured again once the window has its new size (its titles stayed off their columns until the next redraw)
    const key = JSON.stringify(segs);
    if (tb.__vosSplitKey === key) return true;
    tb.__vosSplitKey = key;
    let box = tb.querySelector(":scope > .vos-st-row");
    if (!box) { box = document.createElement("div"); box.className = "vos-st-row"; tb.appendChild(box); }
    box.replaceChildren(...segs.map(sg => {
      const d = document.createElement("div"); d.className = "vos-st"; d.style.left = sg.l + "px"; d.style.width = sg.w + "px";
      for (const a of sg.apps) {
        const e = document.createElement("span"); e.className = "vos-st-app"; e.dataset.id = a.id; if (a.min) { e.setAttribute("data-vos-pane-min", ""); e.title = "Bring back " + a.t; }
        const i = document.createElement("i"); if (a.pic) i.style.setProperty("--vos-st-ic", `url("${a.pic}")`);   // (1.0.398: through a variable - the rules' !important would hide it)
        const b = document.createElement("b"); b.textContent = a.t;
        e.append(i, b); d.appendChild(e);
      }
      return d;
    }));
    return true;
  }
  function stripSync(pg) {
    const tb = pg?.querySelector?.(":scope > .ft-titlebar"); if (!tb) return;
    if (!pg.classList.contains("webpageview") && pg.classList.contains("tiled") && splitStrip(pg, tb)) return;
    if (tb.hasAttribute("data-vos-split")) { tb.removeAttribute("data-vos-split"); tb.querySelector(":scope > .vos-st-row")?.remove(); tb.__vosSplitKey = ""; }
    const sid = pg.dataset.id || (pg.dataset.ftFloat && (splitFocus.get(pg.dataset.ftFloat) || pg.dataset.ftFloat));   // (1.0.392: a split window: the app in front)
    const lk = sid ? barLook(sid) : vivLook();
    if (tb.getAttribute("data-vos-strip-look") !== lk) tb.setAttribute("data-vos-strip-look", lk);
    const v = sid ? appPic(sid) : "", ic = v ? `url("${v}")` : "none";
    if (tb.style.getPropertyValue("--vos-strip-icon") !== ic) tb.style.setProperty("--vos-strip-icon", ic);
  }
  function readTone(page) {
    if (page?.classList.contains("webpageview") && page.classList.contains("internal")) {   // 1.0.408: Vivaldi's own page - Bento's look, never read from the page
      const t = vivLook(); if (page.__vosTopBg) page.__vosTopBg = "";
      if (page.dataset.vosTone !== t) { page.dataset.vosTone = t; toneFrames(); queueRender(); requestAnimationFrame(() => circlesSync()); }
      stripSync(page); return;
    }
    const wv = page?.querySelector("webview");
    if (!wv || typeof wv.executeScript !== "function") return;
    const tiledNow = page.classList.contains("tiled");
    if (page.__vosToneTiled !== tiledNow) { page.__vosToneTiled = tiledNow; if (!page.dataset.vosTone) { wv.__vosToneN = 0; toneRead.delete(wv); } }   // just split (or out of a split): read now   (1.0.405 perf: not when its tone is known - a split flips this on every desktop arrival: 6 page reads each time)
    const quick = (wv.__vosToneN || 0) < 6;                          // new here: read often at first (a page drawing its colours), then every 4s
    if (Date.now() - (toneRead.get(wv) || 0) < (quick ? 350 : 4000)) return;
    wv.__vosToneN = (wv.__vosToneN || 0) + 1;
    toneRead.set(wv, Date.now());
    if (quick) setTimeout(() => readTone(page), 400);
    if (!wv.__vosTone) { wv.__vosTone = true; wv.addEventListener("loadstop", () => { toneRead.delete(wv); wv.__vosToneN = 0; setTimeout(() => readTone(page), 150); }); }
    try {
      wv.executeScript({ code: TONE_CODE }, x => {
        void chrome.runtime.lastError;
        const v = Array.isArray(x) ? x[0] : x, [bg, fg, scheme] = Array.isArray(v) ? v : [v];
        if (page.__vosTopBg !== (bg || "")) { page.__vosTopBg = bg || ""; if (wctlFor) wctlLook(wctlFor); }   // 1.0.383: its top colour (its title strip's)
        const lum = c => { const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/.exec(c || ""); return m ? (0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3]) / 255 : null; };
        const t = bg ? toneOf(bg) : (lum(fg) ?? 0) > 0.6 || /^dark/.test(scheme || "") ? "dark" : "light";   // no colour of its own at the top: its text (light text: a dark page)
        const hold = page.__vosToneHold; if (hold && Date.now() < hold.until && t !== hold.t) return;   // 1.0.367: just switched - the app still redrawing: its old colour not taken back (no flicker)
        if (page.dataset.vosTone !== t) { page.dataset.vosTone = t; toneFrames(); queueRender(); requestAnimationFrame(() => circlesSync()); }   // (1.0.361: its icons follow the page)
        stripSync(page);
      });
    } catch (e) {}
  }
  function toneFrames() {                            // a split's own grabber: the tone of the page at its top centre
    for (const [id, f] of frames) {
      if (!f.hasAttribute("data-ft-grab")) continue;
      const el = targetOf(pageOf(id)), r = el?.getBoundingClientRect();
      if (!r) continue;
      const cx = r.left + r.width / 2;
      const pg = $$(".webpageview[data-id]", el).find(p => { const q = p.getBoundingClientRect(); return cx >= q.left && cx <= q.right && q.top - r.top < 40; });
      const t = pg?.dataset.vosTone || "light";
      if (f.dataset.vosTone !== t) f.dataset.vosTone = t;
    }
    const b = browserEl(), t = activePage()?.dataset.vosTone || "light";
    if (b && b.dataset.vosMaxtone !== t) b.dataset.vosMaxtone = t;
  }
  const isSplitWindow = el => !!el && !el.classList.contains("tile") && !el.classList.contains("webpageview");
  const inRect = (x, y, r) => !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  function windowAt(x, y, except) {                 // the top-most floating window under a point
    return [...zOrder].reverse().find(z => z !== except && !minimized.has(z) && !offFloor(z) && inRect(x, y, hitBox(z).r)) || null;   // 1.0.404 perf: kept boxes (hitBox) - dragover comes many times a second
  }
  /* the window of a tab being dragged lets the pointer through to the windows
     behind it (see-through while the drag lasts) */
  let seeing = null;                                 // the window marked see-through
  function seeThrough(id) {
    const el = id ? targetOf(pageOf(id)) : null;
    if (seeing && seeing !== el) seeing.removeAttribute("data-ft-dragging");
    if (!id) for (const o of $$("#webpage-stack [data-ft-dragging]")) if (!o.classList.contains("SlideBar")) o.removeAttribute("data-ft-dragging");
    seeing = el;
    if (el && !el.hasAttribute("data-ft-dragging")) el.setAttribute("data-ft-dragging", "");
    // 1.0.451 perf: the check that ends a leftover see-through runs only while there is one (it ran twice a second always)
    if (el && !seeThrough.t) seeThrough.t = setInterval(() => { if (!seeing) { clearInterval(seeThrough.t); seeThrough.t = 0; return; } if (!document.hidden && !drag) seeThrough(null); }, 500);
  }
  /* the keyboard focus never rests in a window behind the front one: a click there is then always heard
     (the page takes the focus again) and brings that window up - checked often, not only on redraws */


  /* ================= drag and drop with windows =================
     - over a window: that window becomes the active page right away, because
       Vivaldi splits a dropped tab/tile with the ACTIVE page (unless the page
       under the pointer is already split)
     - the window you drop onto keeps its place and holds the split (applyDrop)
     - on the empty desktop the mod takes the drop (Vivaldi would open a new
       browser window): a tile leaves its split, a tab floats there
     - a cancelled drag (Esc) does nothing */
  let drag = null, dropInfo = null, tabDown = null, lastOver = null;

  function dragIds(dt) {
    for (const t of dt?.types || []) {
      try {
        const v = JSON.parse(dt.getData(t));
        if (Array.isArray(v?.ids)) return v.ids.map(String);
        if (Array.isArray(v) && v.length && v.every(n => /^\d+$/.test(String(n)))) return v.map(String);
      } catch (_) {}
    }
    return [];
  }
  /* Vivaldi opens a NEW browser window when a tab drag ends without a drop it
     handled. A drop event without data tells it "handled", and nothing else. */
  const dropHandled = () => window.dispatchEvent(new DragEvent("drop"));
  function swallow(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
    dropHandled();
    drag = null;
  }

  let dragIcon = null;                               // a tile's app icon, made when it is pressed (its picture loads before the drag)
  addEventListener("pointerdown", e => {
    const strip = e.button === 0 && e.target.closest?.(".mosaic-tile");
    if (!strip || strip.closest("[data-ft-float]") || isTiled(strip.closest(".webpageview[data-id]"))) return;   // (a split's tile, floating or full screen: tileGesture)
    const page = strip.closest(".webpageview[data-id]"), url = page?.querySelector("webview")?.getAttribute("src") || "";
    if (!url) return;
    dragIcon?.remove();
    dragIcon = document.createElement("div"); dragIcon.className = "vos-mc-icon vos-drag-img";
    const im = document.createElement("img"); im.alt = ""; im.src = favicon(url); dragIcon.appendChild(im);
    (browserEl() || document.body).appendChild(dragIcon);
  }, true);
  addEventListener("dragstart", e => {                 // last of all (after Vivaldi's own): its picture is the icon
    if (!dragIcon || !e.target.closest?.(".mosaic-tile") || !e.dataTransfer) return;
    try { e.dataTransfer.setDragImage(dragIcon, 22, 22); } catch (_) {}
    const d = dragIcon; dragIcon = null; setTimeout(() => d.remove(), 0);
  });
  addEventListener("pointerup", () => { if (dragIcon) { dragIcon.remove(); dragIcon = null; } }, true);
  const tbEditing = () => !!document.querySelector("#browser.toolbar-edit-mode");   // Vivaldi's toolbar editor: its drags are its own (dropped outside: removed)
  /* ---------------- no tab stacks (1.0.534) ----------------
     An app's icon dropped onto another app's icon in the tab bar: the two become a split, never a Vivaldi tab stack.
     Vivaldi's own tab drag stays as it is (its stacking setting stays on: with it off, its drags stop working well) - only
     its last step, "put the dragged tab in a stack with the marked one", is replaced, on the tab strip itself. */
  function tabsCanSplit(src, dst) {
    src = String(src ?? ""); dst = String(dst ?? "");
    const a = pageOf(src), b = pageOf(dst);
    if (!src || !dst || src === dst || !document.getElementById("tab-" + dst) || (a && isStart(a)) || (b && isStart(b)) || /startpage/.test((tabUrl.get(src) || "") + (tabUrl.get(dst) || ""))) return false;
    if (focusSet.size || pip.includes(winOf(src)) || pip.includes(winOf(dst)) || awayWs(src) || awayWs(dst)) return false;   // (a pinned app stays pinned)
    return !sameSplit(src, dst);                                    // (already in one split: only their order changes)
  }
  const splitId = id => { const p = pageOf(id); return splitOfTab.get(String(id)) || (p && isTiled(p) ? groupOf(p) : ""); };   // (Vivaldi's own data first: a split out of sight is not drawn)
  const sameSplit = (x, y) => { const g = splitId(x); return !!g && g === splitId(y); };
  function tabSide(src, dst) {                        // it comes from the left: the left half (its place among the tabs)
    const r = id => document.getElementById("tab-" + id)?.closest(".tab-position")?.getBoundingClientRect(), a = r(src), b = r(dst);
    if (!a || !b) return "right";
    const dx = a.left + a.width / 2 - b.left - b.width / 2, dy = a.top + a.height / 2 - b.top - b.height / 2;
    return (Math.abs(dy) > Math.abs(dx) ? dy : dx) < 0 ? "left" : "right";
  }
  const untilOk = async (f, ms) => { for (const t0 = performance.now(); performance.now() - t0 < ms;) { if (f()) return true; await new Promise(r => setTimeout(r, 30)); } return !!f(); };
  async function tabsSplit(src, dst, side) {
    src = String(src); dst = String(dst);
    if (!tabsCanSplit(src, dst)) return false;
    if (!pageOf(dst)) { activate(dst, { quiet: true }); if (!await untilOk(() => pageOf(dst), 3000)) return false; }   // (not loaded yet)
    if (isTiled(pageOf(src))) {                                     // from another split: out of it first
      $$(".mosaic-tile .controls > button", pageOf(src))[0]?.click();
      if (!await untilOk(() => pageOf(src) && !isTiled(pageOf(src)), 2000)) return false;
      await new Promise(r => setTimeout(r, 350));
    }
    const w = winOf(dst), full = !w || !floating.has(w);             // a full-screen app: a full-screen split
    if (w && minimized.has(w)) { restore(w); await new Promise(r => setTimeout(r, 60)); }
    if (minimized.delete(src)) { minKind.delete(src); persist(src); }
    pageOut(dst);                                                  // (in a page: it comes to the desktop alone, the split is made there)
    { const f = (full ? fullFloorOf(dst) : floorOfW(w)) || 0;       // the split is where the app it was dropped on is
      if (f) floorOf.set(src, f); else floorOf.delete(src); persist(src); }
    if (splitId(dst) && !isTiled(pageOf(dst))) { activate(dst, { quiet: true }); await untilOk(() => isTiled(pageOf(dst)), 1500); }   // (a split Vivaldi has not drawn yet)
    const pane = isTiled(pageOf(dst)) ? dst : null;
    let ok = false;
    for (let k = 0; k < 8 && !ok && !isTiled(pageOf(src)); k++) { ok = await splitInto(src, full ? dst : w, side, pane, full); if (!ok) await new Promise(r => setTimeout(r, k < 4 ? 40 : 300)); }
    const done = () => sameSplit(src, dst);
    await untilOk(done, 3000);
    if (full && done()) { forget(src); inSplit.add(src); }
    activate(src); render();
    return done();
  }
  /* AN ICON DRAGGED AWAY FROM ITS SPLIT (1.0.536): along the bar, more than an icon past the split's other apps - or out of the
     bar, onto the desktop: that app alone leaves the split, in a window of its own; the others stay as they are */
  function tabAway(id) {                              // is the held icon past the others of its split?
    const g = splitId(id), held = document.getElementById("tab-" + id)?.closest(".tab-position"); if (!g || !held || !tabHeld) return false;
    const flat = !!document.querySelector("#browser.tabs-top, #browser.tabs-bottom"), size = flat ? held.offsetWidth : held.offsetHeight;
    const c = (flat ? tabHeld.x - tabHeld.dx : tabHeld.y - tabHeld.dy) + size / 2;
    const at = [...document.querySelectorAll("#tabs-container .tab-wrapper[id^='tab-']")].filter(t => t.id !== "tab-" + id && splitId(t.id.slice(4)) === g).map(t => { const r = t.getBoundingClientRect(); return flat ? r.left + r.width / 2 : r.top + r.height / 2; });
    return at.length > 0 && Math.min(...at.map(x => Math.abs(x - c))) > size * 1.7;
  }
  function tabOnto(src, dst) {                        // the held icon really lies on that one (Vivaldi names the next one before they touch: between two icons none lights up)
    const a = document.getElementById("tab-" + src)?.closest(".tab-position"), r = document.getElementById("tab-" + dst)?.getBoundingClientRect(); if (!a || !r || !tabHeld) return false;
    const flat = !!document.querySelector("#browser.tabs-top, #browser.tabs-bottom"), z = flat ? r.width : r.height, lo = flat ? tabHeld.x - tabHeld.dx : tabHeld.y - tabHeld.dy, hi = lo + (flat ? a.offsetWidth : a.offsetHeight), at = flat ? r.left : r.top;
    return Math.min(hi, at + z) - Math.max(lo, at) > z * 0.3;
  }
  function tabGap(src, dst) { const r = document.getElementById("tab-" + dst).getBoundingClientRect(), a = document.getElementById("tab-" + src).closest(".tab-position"); return Math.hypot(tabHeld.x - tabHeld.dx + a.offsetWidth / 2 - r.left - r.width / 2, tabHeld.y - tabHeld.dy + a.offsetHeight / 2 - r.top - r.height / 2); }
  function tabOutMark(id) { id = id ? String(id) : null; if (tabLeaving === id) return; tabLeaving = id; markPills(); }   // (the pill closes behind it)
  async function leaveSplit(id, at) {                 // at: where on the desktop (else: beside the split)
    id = String(id); tabOutBusy = true;
    try {
      const g = splitId(id); if (!g) return false;
      const w = winOf(id), base = w && frac[w] ? { ...pxFrac(w) } : null;
      const pin = w && pip.includes(w); if (pin) return false;        // (a pinned split: from its own menu)
      if (!isTiled(pageOf(id))) { activate(id, { quiet: true }); if (!await untilOk(() => isTiled(pageOf(id)), 2500)) return false; }   // (a split Vivaldi has not drawn yet)
      const page = pageOf(id), btn = $$(".mosaic-tile .controls > button", page)[0]; if (!btn) return false;
      if (w === id) { const heir = membersOf(page).find(m => m !== id); if (heir) passWindow(id, heir); groupFloat.delete(id); }
      const W = Math.max(0.34, Math.min(0.5, (base?.w || 0.7) * 0.75)), H = base ? Math.min(0.8, base.h) : 0.65;
      frac[id] = at ? dropFrac(at.x, at.y, W, H) : base ? { x: Math.max(0, Math.min(1 - W, base.x + base.w - W + 0.04)), y: Math.max(0, Math.min(1 - H, base.y + 0.05)), w: W, h: H } : { x: (1 - W) / 2, y: (1 - H) / 2, w: W, h: H };
      if (w !== id) { floating.delete(id); inSplit.add(id); }
      queueRender(); await new Promise(r => setTimeout(r, 30));
      btn.click();
      const ok = await untilOk(() => !isTiled(pageOf(id)) && !splitId(id) && winOf(id) === id, 3000);
      if (ok) { raise(id); activate(id); render(); }
      return ok;
    } finally { tabOutBusy = false; tabOutMark(null); if (tabMoved) tabMoved.at = Date.now(); setTimeout(markPills, 60); }
  }
  let tabHeld = null, tabOverEl = null, tabOverHit = null;   // the tab pressed last (while its button is down); the icon a dragged one is held over
  function stripOf(el) {                              // Vivaldi's tab strip of an icon
    const n = el?.closest?.(".tab-strip") || el, k = n && Object.keys(n).find(x => x.startsWith("__reactFiber$"));
    for (let f = k && n[k], i = 0; f && i < 80; f = f.return, i++) if (f.stateNode?.endInternalDragging && f.stateNode.startDragOverTimer) return f.stateNode;
    return null;
  }
  /* the held icon follows the pointer (Bento places the tabs itself, so Vivaldi's own "under the pointer" never showed):
     from its slot - which changes as the others make room - to where the pointer holds it, read once per frame */
  let tabFollow = null;
  function followTab(strip, id) {
    if (tabFollow || !tabHeld || tabHeld.id !== String(id)) return;
    const f = tabFollow = { id: String(id), el: null, v: 0, flat: !!document.querySelector("#browser.tabs-top, #browser.tabs-bottom") };
    markPills();
    const step = () => {
      if (tabFollow !== f) return;
      if (strip.state.dragMode !== "internal" || !tabHeld) return followEnd();
      const el = document.getElementById("tab-" + f.id)?.closest(".tab-position");
      if (el && el !== f.el) { if (f.el) { f.el.style.translate = ""; f.el.removeAttribute("data-vos-held"); } f.el = el; f.own = getComputedStyle(el).transform === "none"; if (f.own) el.setAttribute("data-vos-held", ""); }
      if (el && f.own) {                                            // (a bar Vivaldi places itself: it moves there by itself)
        const r = el.getBoundingClientRect(), slot = (f.flat ? r.left : r.top) - f.v;
        const all = [...el.closest(".tab-strip").querySelectorAll(".tab-position")].filter(n => n !== el && n.offsetWidth).map(n => { const q = n.getBoundingClientRect(); return f.flat ? q.left : q.top; }).concat(slot);
        const want = (f.flat ? tabHeld.x - tabHeld.dx : tabHeld.y - tabHeld.dy) - slot;
        f.v = Math.round(Math.max(Math.min(...all) - slot - 5, Math.min(Math.max(...all) - slot + 5, want)));
        el.style.translate = f.flat ? f.v + "px 0" : "0 " + f.v + "px";
      }
      requestAnimationFrame(step);
    };
    step();
  }
  function followEnd() {
    const f = tabFollow; tabFollow = null;
    if (f) markPills();
    if (!f?.el) return;
    f.el.style.translate = ""; f.el.removeAttribute("data-vos-held");
    if (f.own && f.v) f.el.animate([{ translate: f.flat ? f.v + "px 0" : "0 " + f.v + "px" }, { translate: "0 0" }], { duration: 180, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" });
  }
  const stripMine = {};                                // (this load of Bento: after a live update the strip is hooked again)
  function noStacks(strip) {
    if (!strip || strip.__vosNoStack?.by === stripMine) return;
    const was = strip.__vosNoStack || { end: strip.endInternalDragging, timer: strip.startDragOverTimer, reset: strip.resetDragOver, over: strip.detectInternalOverlap, clean: strip.cleanupDragging };
    strip.__vosNoStack = { ...was, by: stripMine };
    const srcOf = () => { const d = strip.state.draggedPages, a = strip.state.draggedActive; return a?.id ?? d?.first?.()?.id; };
    /* which icon lights up is timed here: Vivaldi's own timer starts only when the drag before it ended over nothing */
    let on = 0, t = 0;
    const mark = id => { if (id === on) return; on = id; clearTimeout(t);
      if (strip.state.hoveredPageId > 0) strip.setState({ hoveredPageId: -1 });
      if (id) t = setTimeout(() => { if (on === id && strip.state.dragMode) strip.setState({ hoveredPageId: id }); }, 260); };
    strip.startDragOverTimer = strip.resetDragOver = () => {};
    /* 1.0.538: Vivaldi compares the icons' places in its own layout, which knows nothing of the lines between floors (12px
       each) or of Bento's spacing: from one floor to another the icon you aim for jumped away before you reached it. It gets
       the places as you see them - and an icon makes room only once the held one is past its middle: until then you can drop on it */
    const seenPlaces = ([tab, at, list, x, y]) => {
      const el = id => document.getElementById("tab-" + id)?.closest(".tab-position"), id = String(srcOf() ?? ""), held = el(id);
      if (!held || !tabHeld || tabHeld.id !== id || !Array.isArray(list)) return [tab, at, list, x, y];
      const flat = !!document.querySelector("#browser.tabs-top, #browser.tabs-bottom"), f = tabFollow?.el === held ? tabFollow.v : 0, h = held.getBoundingClientRect();
      const box = r => ({ left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom }), slot = box(h), pos = flat ? tabHeld.x - tabHeld.dx : tabHeld.y - tabHeld.dy;
      if (flat) { slot.left -= f; slot.right -= f; } else { slot.top -= f; slot.bottom -= f; }
      const size = flat ? h.width : h.height, from = flat ? slot.left : slot.top, late = size * 0.35 * Math.sign(pos - from);
      const places = list.map(d => { const e = d?.type === "tab" && d.page && el(d.page.id); return e ? { ...d, layout: { ...d.layout, ...(e === held ? slot : box(e.getBoundingClientRect())) } } : d; });
      { const own = list.find(d => String(d?.page?.id) === id)?.layout, near = places.map((d, i) => ({ d, i })).filter(o => o.d?.type === "tab" && o.d.layout).sort((p, q) => Math.abs((flat ? p.d.layout.left : p.d.layout.top) - pos) - Math.abs((flat ? q.d.layout.left : q.d.layout.top) - pos))[0];
        if (own && near) { const off = flat ? near.d.layout.left - list[near.i].layout.left : near.d.layout.top - list[near.i].layout.top;   // (its own reading of the pointer, for "out of the bar": corrected too)
          if (Array.isArray(strip.delta)) strip.delta = flat ? [tabHeld.dx + off, strip.delta[1]] : [strip.delta[0], tabHeld.dy + off]; } }
      return [tab, slot, places, flat ? pos - late : slot.left, flat ? slot.top : pos - late];
    };
    strip.detectInternalOverlap = (...a0) => {                      // Vivaldi's: it moves the tabs, or names the icon under the held one
      let a = a0; try { a = seenPlaces(a0); } catch (e) { LOG("places", e); }
      strip.currentHoveredId = 0;
      const r = was.over(...a);
      followTab(strip, srcOf());
      const src = srcOf(), under = (Array.isArray(a[2]) ? a[2] : []).filter(d => d?.type === "tab" && d.page && d.page.id !== src && tabOnto(src, d.page.id)).map(d => d.page.id);
      const near = under.length > 1 ? under.sort((p, q) => tabGap(src, p) - tabGap(src, q))[0] : under[0] ?? 0, hit = near > 0 && tabsCanSplit(src, near) ? near : 0;
      mark(hit);
      tabOutMark(tabAway(srcOf()) ? srcOf() : null);
      return r;
    };
    strip.cleanupDragging = () => { clearTimeout(t); on = 0; followEnd(); if (!tabOutBusy) tabOutMark(null); return was.clean(); };
    strip.endInternalDragging = () => {
      const to = strip.state.hoveredPageId, src = srcOf(), side = to > 0 && tabSide(src, to), out = !(to > 0) && src != null && tabAway(src);
      if (out) tabOutBusy = true;
      strip.cleanupDragging();                                      // (Vivaldi's own end of a drag, without its stack)
      if (to > 0 && tabsCanSplit(src, to)) { tabOutMark(null); setTimeout(() => tabsSplit(src, to, side), 0); }
      else if (out) { tabMoved = { id: String(src), at: Date.now() }; setTimeout(() => leaveSplit(src), 0); }   // (and to the floor it was let go in)
      else tabOutMark(null);
    };
  }
  const tabMark = tp => { if (tabOverEl === tp) return; tabOverEl?.removeAttribute("data-vos-splitdrop"); tabOverEl = tp || null; tp?.setAttribute("data-vos-splitdrop", ""); };
  /* the same for an icon that was dragged out of the bar and back onto another one (there Vivaldi's drag is the system's) */
  function tabOverDrag(e) {
    const tw = e.target.closest?.("#tabs-container .tab-wrapper[id^='tab-']"), types = [...(e.dataTransfer?.types || [])];
    if (!tw || !types.includes("vivaldi/x-tab-entries")) { tabMark(null); return false; }
    const r = tw.getBoundingClientRect(), flat = !!tw.closest("#browser.tabs-top, #browser.tabs-bottom");
    const at = flat ? (e.clientX - r.left) / (r.width || 1) : (e.clientY - r.top) / (r.height || 1);
    if (at < 0.15 || at > 0.85) { tabMark(null); return false; }    // an edge: between two tabs (Vivaldi's)
    e.preventDefault(); e.stopImmediatePropagation();
    const dst = tabIdAt(tw), src = tabHeld?.id;
    if (src && tabsCanSplit(src, dst)) {
      tabMark(tw.closest(".tab-position"));
      tabOverHit = { src, dst, side: at < 0.5 ? "left" : "right" };
      try { e.dataTransfer.dropEffect = "move"; } catch (_) {}
      return true;
    }
    tabMark(null);                                                  // nothing to split: beside that tab, never a stack
    const near = at < 0.5 ? 0.06 : 0.94;
    tw.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: e.dataTransfer, screenX: e.screenX, screenY: e.screenY,
      clientX: flat ? r.left + r.width * near : e.clientX, clientY: flat ? e.clientY : r.top + r.height * near }));
    return true;
  }
  function tabOverDrop(e) {
    const h = tabOverEl && tabOverHit;
    tabMark(null); tabOverHit = null;
    if (!h) return false;
    seeThrough(null); swallow(e); tabHeld = null;
    tabsSplit(h.src, h.dst, h.side);
    return true;
  }
  function stackWatch() {
    addEventListener("pointerdown", e => {
      if (e.button !== 0) return;
      const tp = e.target?.closest?.("#tabs-container .tab-position");
      const r = tp?.getBoundingClientRect();
      tabHeld = tp ? { id: tabIdAt(e.target), x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top } : null;
      if (tp) try { noStacks(stripOf(tp)); } catch (err) { LOG("stack", err); }
    }, true);
    addEventListener("pointermove", e => {
      if (!tabHeld) return;
      if (e.buttons) { tabHeld.x = e.clientX; tabHeld.y = e.clientY; } else { tabHeld = null; tabMark(null); }
    }, { capture: true, passive: true });
    addEventListener("dragend", () => { tabHeld = null; tabMark(null); }, true);
  }

  function onDragStart(e) {
    if (tbEditing()) return;
    const strip = e.target.closest?.(".mosaic-tile");
    if (strip) { e.preventDefault(); return; }                      // a split's tile (floating or full screen): the mod's own drag (tileGesture)
    if (e.target.closest?.("[data-ft-float], .ft-lights")) { e.preventDefault(); return; }
    const id = tabIdAt(e.target);
    if (!id) return;
    // pressing the tab made it active and may have left the desktop: go back to it
    const down = tabDown && tabDown.id === id ? tabDown : null;
    tabDown = null;
    const desktop = !!down?.desktop;
    if ((desktop || down?.full) && down.active && down.active !== id) activate(down.active, { quiet: true });   // the desktop - or the full-screen app - stays shown while the tab is dragged
    drag = { kind: "tab", id, src: winOf(id), desktop, full: !desktop && down?.full ? down.active : null, x: e.clientX, y: e.clientY, over: null };
  }

  function onDragOver(e) {
    if (tbEditing()) return;
    if (!e.isTrusted || !(e.clientX || e.clientY)) return;
    if (tabOverDrag(e)) { dropPreview(null); if (drag?.split) { drag.split = null; splitPreview(null); } return; }
    if (!drag) {                                                    // its dragstart never reached us
      // a tab dragged out of the tab bar (Vivaldi starts those drags itself):
      // pressing it made it active and may have left the desktop - go back
      const down = tabDown && Date.now() - (tabDown.t || 0) < 3000 ? tabDown : null;
      tabDown = null;
      if (down?.full && !down.desktop && down.active && down.active !== down.id) { activate(down.active, { quiet: true }); drag = { kind: "tab", id: down.id, src: winOf(down.id), desktop: false, full: down.active, x: e.clientX, y: e.clientY, over: null }; }   // a full-screen app in front: it stays
      else if (down?.full && !down.desktop) drag = { kind: "tab", id: down.id, src: null, desktop: false, full: down.id, x: e.clientX, y: e.clientY, over: null };   // (its own icon)
      if (drag) { /* (a full-screen app in front) */ }
      else if (down?.desktop) {
        if (down.active && down.active !== down.id) activate(down.active, { quiet: true });
        drag = { kind: "tab", id: down.id, src: winOf(down.id), desktop: true, x: e.clientX, y: e.clientY, over: null };
      } else {
        if (!browserEl()?.hasAttribute("data-ft-desktop")) return;
        const a = activePage()?.dataset.id;
        drag = { kind: "unknown", id: a || null, src: winOf(a), desktop: true, x: e.clientX, y: e.clientY, over: null };
      }
    }
    drag.x = e.clientX; drag.y = e.clientY;
    { const o = drag.kind === "tab" && e.target.closest?.(".vos-org"), pg = o && e.target.closest(".vos-org-pg");   // 1.0.565: on a page of the Organizer: into it, as a window
      tabPage(pg); drag.page = o ? (pg ? +pg.dataset.p : 0) : null;
      if (o) { drag.win = false; dropPreview(null); if (drag.split) { drag.split = null; splitPreview(null); } e.preventDefault(); e.stopImmediatePropagation(); try { e.dataTransfer.dropEffect = pg ? "move" : "none"; } catch (_) {} return; } }
    if (!drag.desktop) {                                            // 1.0.565: over a full-screen app, as on iPad: the middle opens a window over it, the sides split (Vivaldi's)
      const r = drag.full && pageOf(drag.full)?.getBoundingClientRect(), own = String(drag.full) === String(drag.id);
      const fx = r?.width ? (e.clientX - r.left) / r.width : -1, fy = r?.height ? (e.clientY - r.top) / r.height : -1, lo = own ? 0 : 0.22;
      drag.win = fx > lo && fx < 1 - lo && fy > lo && fy < 1 - lo;
      if (!drag.win) return dropPreview(null);
      dropPreview(dropRect(drag.id, e.clientX, e.clientY)); e.preventDefault(); e.stopImmediatePropagation();
      try { e.dataTransfer.dropEffect = "move"; } catch (_) {}
      return;
    }
    const through = drag.kind === "tab" ? drag.src : null;          // its own window: look behind it
    seeThrough(through);
    const hit = windowAt(e.clientX, e.clientY, through);
    if (hit !== drag.over) {
      drag.over = hit;
      if (hit && hit !== drag.src) {                                // the drop target comes to the front
        lastOver = { id: hit, t: Date.now() };
        raise(hit);
        render();
      }
    }
    // a tab over a lone window: the half it takes shows (as a window held over it); the drop is ours
    const tabSplit = !!hit && !focusSet.size && hit !== drag.src && drag.kind === "tab" && drag.id != null && String(drag.id) !== hit &&
      !pip.includes(String(drag.src ?? "")) && !!vivTile();
    if (tabSplit) {
      dropPreview(null);
      const t = targetOf(pageOf(hit));
      const pane = isTiled(pageOf(hit)) ? membersOf(pageOf(hit)).map(m => pageOf(m)).find(p => p && inRect(e.clientX, e.clientY, p.getBoundingClientRect())) : null;
      drag.split = { to: hit, pane: pane?.dataset.id || null, side: splitPreview(hit, e.clientX, e.clientY, null, t, pane ? pane.getBoundingClientRect() : null) };
      e.preventDefault(); e.stopImmediatePropagation();
      try { e.dataTransfer.dropEffect = "move"; } catch (_) {}
      return;
    }
    if (drag.split) { drag.split = null; splitPreview(null); }
    // Vivaldi splits a lone window with the ACTIVE tab: keep the target active
    // all the way to the drop (asked again until it lands)
    if (hit && hit !== drag.src) {
      // the page under the pointer; over a split that is not the active page,
      // Vivaldi hides its tiles from the pointer (no drop areas), so find the
      // tile by its place and make it active - then its drop areas appear
      let under = e.target.closest?.(".webpageview[data-id]")?.dataset.id;
      if (!under && isTiled(pageOf(hit))) {
        under = membersOf(pageOf(hit)).find(m => inRect(e.clientX, e.clientY, pageOf(m)?.getBoundingClientRect()))
             || splitFocus.get(hit) || hit;
      }
      const want = under && winOf(under) === hit ? under : (isTiled(pageOf(hit)) ? null : hit);
      if (want && want !== String(drag.id) && activePage()?.dataset.id !== want && pendingActive !== want) activate(want, { quiet: true });
    }
    // the middle of a page would open the tab in a new Vivaldi window:
    // there, the drop goes to the nearer side instead
    const zone = hit && e.target.closest?.(".tab-dropzone");
    const wv = zone?.closest(".webpageview[data-id]")?.querySelector("webview");
    const r = wv?.getBoundingClientRect();
    if (r && r.width && r.height) {
      const tx = (e.clientX - r.left) / r.width, ty = (e.clientY - r.top) / r.height;
      if (tx > 0.3 && tx < 0.7 && ty > 0.3 && ty < 0.7) {
        e.preventDefault();
        e.stopImmediatePropagation();
        zone.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true,
          clientX: r.left + r.width * (tx < 0.5 ? 0.15 : 0.85), clientY: e.clientY,
          screenX: e.screenX, screenY: e.screenY }));
        return;
      }
    }
    const bare = !hit && inRect(e.clientX, e.clientY, stackRect());
    dropPreview(bare && drag.kind === "tab" && !bento.on ? dropRect(drag.id, e.clientX, e.clientY) : null);
    if (bare) {
      e.preventDefault();                                           // the empty desktop takes the drop
      e.stopImmediatePropagation();
    }
  }

  function onDrop(e) {
    if (tbEditing()) return;
    if (!e.isTrusted) return;                                       // our own "handled" signal
    dropPreview(null); tabPage(null); if (drag) drag.dropped = true;
    if (tabOverDrop(e)) return;
    const d = drag;
    if (!d) return;
    const x = e.clientX || d.x, y = e.clientY || d.y;
    const ids = dragIds(e.dataTransfer);
    if (ids.length && d.kind !== "tile") { d.id = ids[0]; if (d.kind === "unknown") d.src = winOf(ids[0]); }
    seeThrough(null);
    if (d.split) {                                                  // a tab on a window's half: that split
      const sp = d.split; d.split = null;
      splitPreview(null);
      swallow(e);
      const src = String(ids[0] ?? d.id);
      if (src !== sp.to && sp.side) splitId(src) ? tabsSplit(src, sp.pane || sp.to, sp.side) : splitInto(src, sp.to, sp.side, sp.pane);   // (from another split: out of it first)
      return;
    }
    if (d.page != null) { swallow(e); if (d.page && d.id) tabToPage(String(d.id), d.page); return; }
    if (d.win) { swallow(e); return void tabToDesktop(d, x, y); }    // the middle of a full-screen app: a window over it
    if (!d.desktop) return;
    const hit = windowAt(x, y, d.kind === "tab" ? d.src : null);
    if (hit) {
      const zone = e.target.closest?.(".tab-dropzone");
      const own = d.kind !== "tile" && [d.id, ...ids].some(i => i != null && (String(i) === hit || winOf(String(i)) === hit));
      const lone = !isTiled(pageOf(hit));
      // nothing to split: its own window, outside a page (title bar, frame),
      // the middle of a page, or the target is not the active tab yet
      // (Vivaldi would open a new window or split with a new blank page)
      if (own || !zone || zone.classList.contains("dropcenter") ||
          (lone && activePage()?.dataset.id !== hit)) return swallow(e);
      dropInfo = { target: hit, dragged: d.id, src: d.src, kind: d.kind, t: Date.now() };  // it keeps its place
      selected = hit;
      return;                                                       // Vivaldi splits it
    }
    if (!inRect(x, y, stackRect())) return;
    swallow(e);                                                     // the empty desktop: ours
    if (d.kind === "tile") tileToDesktop(d, x, y); else if (d.id) tabToDesktop(d, x, y);
  }

  function dropFrac(x, y, w, h) {
    const s = stackRect();
    return { x: (x - s.left) / s.width - w / 2, y: (y - s.top) / s.height - 0.04, w, h };
  }
  /* a tile dropped on the desktop leaves its floating split and floats there */
  function tileToDesktop(d, x, y) {
    const page = pageOf(d.id);
    const untile = page && $$(".mosaic-tile .controls > button", page)[0];
    if (!untile) return;
    if (d.id === d.src) {                                           // the split window stays with the other tiles
      const heir = membersOf(page).find(m => m !== d.id);
      if (heir) passWindow(d.id, heir);
      groupFloat.delete(d.id);
    }
    frac[d.id] = dropFrac(x, y, 0.45, 0.55);
    if (!floating.has(d.id)) inSplit.add(d.id);
    setTimeout(() => untile.click(), 30);                           // Vivaldi takes it out of the split
    queueRender();
  }
  /* a tab dropped on the desktop floats there (a split's tab: that app alone, out of the split) */
  async function tabToDesktop(d, x, y) {
    const id = String(d.id);
    if (!pageOf(id)) { activate(id, { quiet: true }); if (!await untilOk(() => pageOf(id), 3000)) return; }   // (asleep: woken first)
    if (splitId(id) && !pip.includes(winOf(id))) return void leaveSplit(id, { x, y });
    const page = pageOf(id), w = winOf(id), r = dropRect(id, x, y), f = curFloor(), top = w || id;
    if (w && pip.includes(w)) { activate(id); return; }              // (a pinned app stays in its place)
    const hidden = !w || minimized.has(w) || offFloor(w);            // 1.0.565: minimized or in a page: it opens here, alone
    setPx(top, r);
    if (f) floorOf.set(top, f); else floorOf.delete(top);
    if (w) { if (minimized.delete(w)) minKind.delete(w); raise(w); persist(w); }
    else {
      if (isTiled(page)) groupFloat.add(id);                        // the whole split
      floatNow(id, page);
      if (isTiled(page)) origin.set(id, { tiled: true, group: groupOf(page) });
    }
    activate(id);
    render();
    if (hidden) popIn(targetOf(pageOf(top)));                        // dropped here: no icon to come from
    setTimeout(() => { if (!drag && String(activePage()?.dataset.id) !== id && pageOf(id) && !minimized.has(top)) { activate(id); raise(top); render(); } }, 150);   // (the app under the drop may take the front back: its window was then out of sight behind it)
    setTimeout(markPills, 80);
  }
  var tabPageEl = null;
  function tabPage(pg) { pg = pg || null; if (tabPageEl === pg) return; tabPageEl?.removeAttribute("data-drop"); tabPageEl = pg; pg?.setAttribute("data-drop", ""); }
  async function tabToPage(id, i) {                    // its icon dropped on page i
    const w = winOf(id);
    if (w && pip.includes(w)) return;
    if (w) { if (minimized.delete(w)) { minKind.delete(w); persist(w); } return pageSend(w, i); }
    if (!pageOf(id)) { activate(id, { quiet: true }); if (!await untilOk(() => pageOf(id), 3000)) return; }
    if (isFullPage(id)) { if (slotOf(fullFloorOf(id) || 0) === i) return; fullTo(id, slotsFor(deskKey())[i]); if (activePage()?.dataset.id === id) showDesktop(); render(); setTimeout(markPills, 80); }
  }
  /* 1.0.565: where the window of an icon you drag opens: its own size (else its app's last one), its title bar under the pointer, all of it on the desktop */
  function dropRect(id, x, y) {
    const s = stackRect(), w = winOf(id), m = (w && frac[w] ? pxFrac(w) : null) || appPlaceFor(String(id)), big = !m || !(m.w > 0.1) || !(m.h > 0.1) || (m.w > 0.92 && m.h > 0.92);
    const W = Math.min(s.width - 24, Math.max(320, (big ? 0.55 : m.w) * s.width)), H = Math.min(s.height - 24, Math.max(240, (big ? 0.6 : m.h) * s.height));
    return { x: Math.max(12, Math.min(s.width - W - 12, x - s.left - W / 2)), y: Math.max(12, Math.min(s.height - H - 12, y - s.top - 18)), w: W, h: H };
  }
  let dropBox = null;
  function dropPreview(r) {                            // that place, shown while you hold the icon (the split preview's look)
    if (!r) { const o = dropBox; dropBox = null; if (o) { clearInterval(o.__t); o.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: "ease-in", fill: "forwards" }); setTimeout(() => o.remove(), 150); } return; }
    const born = !dropBox, host = stack(); if (!host) return;
    if (born) { dropBox = document.createElement("div"); dropBox.className = "ft-snap-preview vos-split-preview"; dropBox.style.zIndex = "890"; dropBox.style.pointerEvents = "none"; host.appendChild(dropBox); dropBox.__t = setInterval(() => { if (!drag) dropPreview(null); }, 400); }
    Object.assign(dropBox.style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px" });
    if (born) dropBox.animate([{ opacity: 0, transform: "scale(0.94)" }, { opacity: 1, transform: "none" }], { duration: 150, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" });
  }

  /* the mouse over a background window makes it the active tab (no raise, no
     tab bar color), so it scrolls and reacts right away, without a click first */
  let hoverTimer = 0, noRaise = null, hover = null, hoverKey = null, hoverMoved = 0;
  /* (performance) one timer per place, not one per mouse move: it fires once the pointer has rested there */
  const restThen = (ms, f) => { const go = () => { const left = ms - (performance.now() - hoverMoved); if (left > 4) { hoverTimer = setTimeout(go, left); return; } hoverTimer = 0; f(); }; hoverTimer = setTimeout(go, ms); };
  function onHoverMove(e) {
    if (lpOn()) return;
    if (!e.buttons && drag) drag = null;                            // a drag that ended unseen
    if (e.pointerType && e.pointerType !== "mouse") return;
    if (e.buttons || drag || !browserEl()?.hasAttribute("data-ft-desktop")) return;
    // a swipe (and its moment after): windows slide under a still pointer - no window is "hovered" then, and never one
    // of another desktop (making its tab active would take Vivaldi back to that desktop)
    if (sw || swiping || performance.now() < swQuietUntil + 150) { clearTimeout(hoverTimer); hoverTimer = 0; hoverKey = null; return; }
    const win = e.target.closest?.("[data-ft-float]:not([data-ft-min]):not([data-ft-away]):not([data-vos-incoming]):not([data-vos-out]):not([data-ft-ws-leave])");
    const inner = win && isSplitWindow(win) ? e.target.closest?.(".webpageview[data-id]")?.dataset.id : null;
    const key = win ? (inner || win.dataset.ftFloat) : "-";
    hoverMoved = performance.now();
    if (key === hoverKey && hoverTimer) return;                    // (performance) the same place: its timer runs already
    hoverKey = key;
    clearTimeout(hoverTimer); hoverTimer = 0;
    if (!win) {
      const sel = selected, a = activePage()?.dataset.id;
      if (sel && a && a !== sel && pageOf(sel) && window.__ftQuietTint === a) {
        restThen(120, () => { noRaise = sel; activate(sel); });
      }
      return;
    }
    const want = key;
    if (activePage()?.dataset.id === want || pendingActive === want) return;
    restThen(90, () => {
      if (sw || swiping || awayWs(winOf(want) || want)) return;        // (a swipe began meanwhile, or it is not on this desktop)
      noRaise = want;
      hover = { id: want, t: Date.now() };
      window.__vosHoverFocusAt = Date.now();                         // (a popup is not closed by this focus: it is no click)
      activate(want, { quiet: true });
      // Vivaldi focuses the page it activates; take that focus back, so the
      // first real click in the page counts as a click (front + color)
      setTimeout(() => { if (window.__ftQuietTint === want) unfocusPage(); }, 300);
    });
  }

  /* move the keyboard focus off a hovered page (onto an invisible spot in the
     browser), so a click in the page focuses it again and we hear about it */
  let sink = null;
  function unfocusPage() {
    const a = document.activeElement;
    if (!a || !a.closest?.("[data-ft-float]")) return;
    if (!sink || !sink.isConnected) {
      sink = document.createElement("div");
      sink.tabIndex = -1;
      sink.className = "ft-focus-sink";
      sink.style.cssText = "position:fixed;left:-10px;top:-10px;width:1px;height:1px;opacity:0;pointer-events:none;";
      document.body.appendChild(sink);
    }
    sink.focus({ preventScroll: true });
    if (document.activeElement === a) a.blur();
  }

  function onFocusIn(e) {                            // click inside a window: bring it to the front
    if (lpOn()) return;
    if (e.target.closest?.("[data-ft-float]")) focusInAt = Date.now();
    const under = e.target.closest?.("[data-ft-under]");             // the full-screen page under them: it comes back
    if (under?.dataset.id) { activate(under.dataset.id); render(); return; }
    const win = e.target.closest?.("[data-ft-float]");
    if (!win) return;
    const id = win.dataset.ftFloat;
    const inner = e.target.closest?.(".webpageview[data-id]")?.dataset.id;
    const want = groupFloat.has(id) && inner ? inner : id;
    const own = hover && hover.id === want && Date.now() - clickInAt > 150 &&
      (hover.landed ? Date.now() - hover.landed < 60 : Date.now() - hover.t < 120);   // (narrow: a quick real click is never mistaken for it)
    if (own) {                                                      // Vivaldi's own focus after a hover:
      hover = null;                                                 // give it back right away, so the
      setTimeout(() => { if (window.__ftQuietTint === want) unfocusPage(); }, 0);   // next click is heard
      return;
    }
    activate(want);                                                 // also recolors the tab bar
    if (zOrder[zOrder.length - 1] !== id) raise(id);
    render();
  }

  /* ---------------- watching Vivaldi ---------------- */
  let queued = false;
  /* the shown desktop changed (any way: the mod, Vivaldi's own menu, a shortcut) - drawn again, even
     when no tab became active (back from an empty desktop to the same tab) */
  let wsShownSeen;
  /* 1.0.451 perf: told by Vivaldi's desktop store when it changes (its own listener) instead of asking it 7 times a second;
     a check every 2s stays as the safety net (and finds the store once it is there) */
  let wsHeard = false, wsSoon = 0;
  const wsCheck = () => {
    if (!wsHeard) { const st = vivWsStore(); if (st?.addListener) { try { st.addListener(() => { if (!wsSoon) wsSoon = setTimeout(() => { wsSoon = 0; wsCheck(); }, 0); }); wsHeard = true; } catch (e) {} } }
    if (document.hidden) return;
    let v; try { v = vivActiveWs(); } catch (e) { return; }
    if (v === undefined || (wsShownSeen !== undefined && sameWs(v, wsShownSeen))) return;
    const first = wsShownSeen === undefined;
    wsShownSeen = v; wsNowAt = 0;
    if (first || curWs() !== wsPrev) queueRender();                  // 1.0.404 perf: a redraw that already drew this desktop is not done again
    if (first) return;
    window.dispatchEvent(new Event("ft-tint"));                      // the tab bar's colour: this desktop's front tab
    window.dispatchEvent(new Event("vos-ws"));                       // (1.0.451: App Sleep wakes this desktop's windows at once)
    // 1.0.404 perf: the dots from what is known at once; the desktops read again (settings, every tab, the windows) once the switch's motion is over
    { const i = deskInfo?.ds?.findIndex(w => sameWs(w.id, v)) ?? -1;
      if (i >= 0) { deskInfo = { ...deskInfo, i, ws: v }; deskIndicator(deskInfo); deskQuiet = Date.now() + 600; dotsSoon(); } else deskIndicatorNow(); }   // (a swipe from here at once, as before)
    arrive(v);
  };
  setInterval(wsCheck, 2000); setTimeout(wsCheck, 0);
  addEventListener("visibilitychange", () => { if (!document.hidden) wsCheck(); });
  /* arrived on a desktop: its windows are shown - never hidden behind its Launchpad page (Vivaldi may bring
     that page to the front a little later: looked at a few times) */
  let arriveGen = 0;
  function arrive(v) {
    const gen = ++arriveGen;
    for (const ms of [140, 400, 900]) setTimeout(() => {
      if (gen !== arriveGen || swiping || sw || !sameWs(vivActiveWs(), v)) return;
      const a = activePage(); if (!a || !isStart(a)) return;
      const w = [...zOrder].reverse().find(z => floating.has(z) && !minimized.has(z) && !pip.includes(z) && pageOf(z) && !awayWs(z));
      if (!w) return;
      vstore.set("vosArriveDiag", JSON.stringify({ ws: v, ms, front: w, t: Date.now() }));   // (a record, to see when it happens)
      raise(w); activate(groupFloat.has(w) ? (splitFocus.get(w) || w) : w);
    }, ms);
  }
  /* THE DESKTOP INDICATOR (Ubuntu): on the Workspaces button, a dot per desktop of this window -
     the one shown a short line - drawn from what is known, again whenever it changes */
  function deskIndicator(info) {
    const n = Math.max(1, Math.min(9, info?.ds?.length || 1)), i = Math.max(0, Math.min(n - 1, info?.i ?? 0)), key = n + ":" + i;
    let x = 1; const parts = [];
    for (let j = 0; j < n; j++) {
      if (j === i) { parts.push(`<rect x="${x}" y="6.4" width="14" height="5.2" rx="2.6"/>`); x += 14 + 3.5; }
      else { parts.push(`<circle cx="${x + 2.6}" cy="9" r="2.6" opacity="0.5"/>`); x += 5.2 + 3.5; }
    }
    const w = Math.ceil(x - 3.5 + 1);
    document.querySelectorAll(":is(.workspace-popup, .tabbar-workspace-button) .vos-desks-ic").forEach(x => x.remove());   // Vivaldi's Workspaces button: its own icon
    for (const host of document.querySelectorAll("#browser .vos-chain-vosmission .ToolbarButton-Button")) {   // the Desktops widget
      host.querySelector(":scope > .vos-chain-ic")?.remove();
      let ic = host.querySelector(":scope > .vos-desks-ic");
      if (ic && ic.__key === key) continue;
      if (!ic) { ic = document.createElement("span"); ic.className = "vos-desks-ic"; host.appendChild(ic); }
      ic.__key = key;
      ic.innerHTML = `<svg viewBox="0 0 ${w} 18" width="${w}" height="18" fill="currentColor" aria-hidden="true">${parts.join("")}</svg>`;
    }
  }
  const deskIndicatorNow = () => desksNow(true).then(deskIndicator).catch(() => {});
  /* which side Vivaldi's panel is on (its own setting, also while the panel is closed): the panel button's icon follows */
  const panelSide = () => prefGet("vivaldi.panels.position").then(p => browserEl()?.toggleAttribute("data-vos-panel-right", p === 1 || p === "right")).catch(() => {});
  /* (performance) the desktop dots and the panel side are read when something changes - a tab made, closed or
     moved, a setting changed - not every 2-3 seconds; a slow backstop catches anything missed */
  let dotsQ = 0, deskQuiet = 0;                                       // 1.0.404 perf: deskQuiet - not read again before then (a desktop switch's motion)
  const dotsSoon = () => { clearTimeout(dotsQ); dotsQ = setTimeout(() => { if (!document.hidden) deskIndicatorNow(); }, Math.max(250, deskQuiet - Date.now())); };
  try { for (const ev of ["onCreated", "onRemoved", "onAttached", "onDetached"]) chrome.tabs[ev].addListener(dotsSoon); } catch (e) {}
  try { chrome.tabs.onUpdated.addListener((id, info) => { if (info.vivExtData != null) dotsSoon(); }); } catch (e) {}
  try { chrome.tabs.onUpdated.addListener((id, info) => { if (info.favIconUrl && pip.some(p => p === String(id) || splitFocus.get(p) === String(id))) queueRender(); }); } catch (e) {}   // 1.0.245: a pinned app's icon arrived: its circle shows it
  try { vivaldi.prefs.onChanged.addListener(p => { const k = String(p?.path ?? p ?? ""); if (/workspaces/.test(k)) dotsSoon(); if (/panels/.test(k)) panelSide(); }); } catch (e) {}
  setTimeout(panelSide, 1200); setInterval(() => { if (!document.hidden) panelSide(); }, 15000);
  setInterval(() => { if (!document.hidden) deskIndicatorNow(); }, 15000);
  setTimeout(deskIndicatorNow, 1500);
  function queueRender() {
    if (queued) return;
    queued = true;
    const go = () => { if (!queued) return; queued = false; render(); };
    requestAnimationFrame(go); setTimeout(go, 120);                    // also when Vivaldi draws no frames (out of sight)
  }

  // windows keep relative places when the desktop resizes (sidebar, window size)
  let observedStack = null;
  const ro = new ResizeObserver(() => { stackMoved(); queueRender(); });
  function watchStack() {
    const s = stack();
    if (!s || s === observedStack) return;
    if (observedStack) ro.unobserve(observedStack);
    ro.observe(s);
    observedStack = s;
  }

  // after the tab bar moves, make Vivaldi measure the tabs again
  let tabPos = "";
  function checkTabbarMove() {
    const b = browserEl();
    const pos = ["tabs-top", "tabs-bottom", "tabs-left", "tabs-right", "tabs-off"].find(c => b?.classList.contains(c)) || "";
    if (pos === tabPos) return;
    const first = !tabPos;
    tabPos = pos;
    if (first) return;
    const nudge = () => {
      dispatchEvent(new Event("resize"));
      $$(".tabbar-wrapper, #tabs-container").forEach(e => {
        e.style.setProperty("padding-right", "1px", "important");
        requestAnimationFrame(() => requestAnimationFrame(() => e.style.removeProperty("padding-right")));
      });
    };
    [60, 250, 600].forEach(ms => setTimeout(nudge, ms));
  }

  /* only react to changes in the page area (not every hover in the tab bar) */
  const ours = n => n.nodeType === 1 && (n.classList.contains("ft-lights") || n.classList.contains("ft-titlebar") ||
                                         n.classList.contains("ft-resize") || n.classList.contains("ft-probe") ||
                                         n.classList.contains("ft-clock") || n.classList.contains("ft-frame"));
  const RELEVANT = ".webpageview, .tile, .tiled, #webpage-stack, .startpage";
  function onPageMutations(records) {
    for (const r of records) {
      if (r.type === "attributes") {
        if (r.oldValue === r.target.className) continue;            // no real change
        if (r.target.matches?.(RELEVANT)) return queueRender();
        continue;
      }
      if (!r.target.closest?.("#webpage-stack") || r.target.closest(".ft-titlebar")) continue;  // address bar etc.
      if ([...r.addedNodes, ...r.removedNodes].some(n => !ours(n))) {
        if (floatOnLoad.size) return render();                     // before the new page is painted
        return queueRender();
      }
    }
  }

  function stateLoad(all) {                           // the pages and the Organizer, as they were left (all: not handed over by a live update)
    return Promise.all([all ? vstore.get(FLOOR_KEY) : null, vstore.get(PAGES_KEY), vstore.get(ORG_KEY), vstore.get("vosFloorsPos"), vstore.get("vosFloorsOn"), vstore.get(BENTO_KEY), vstore.get(BENTO_LAYOUT)]).then(([now, pages, o, pos, on, bOn, bLay]) => {
      const J = t => { try { const v = JSON.parse(t || "null"); return v && typeof v === "object" ? v : null; } catch (e) { return null; } };
      const N = J(now), q = J(pages); if (N) Object.assign(floorNow, N); if (q) { Object.assign(pageSlots, q.slots || {}); Object.assign(pageN, q.n || {}); }
      if (on === "0") floorsOn = false;
      const B = J(bOn), L = J(bLay); if (B) Object.assign(bentoOn, B); if (L && !L.s && !L.w) Object.assign(bentoLayouts, L);   // 1.0.558: Bento too: its windows open in their slots (they showed elsewhere first, and jumped)
      orgLoad(J(o), pos); stateLoad.done = true; if (!all || start.go) { orgReady = true; queueRender(); } });
  }
  function start() {
    const b = browserEl();
    const area = $("#main") || b;
    if (!b || !window.chrome?.tabs) return setTimeout(start, 50);
    /* 1.0.558: WHAT IS ON THE DESKTOP AND WHAT IS IN A PAGE IS READ FIRST, then the windows. It was the other way round: on a
       start with windows already open, the ones in a page showed on the desktop for a moment and a new one could go into a page */
    if (!start.go && !window.__vosLive?.kept?.windows) {
      const go = () => { if (!start.go) { start.go = true; start(); } };
      stateLoad(true).then(go); return void setTimeout(go, 4000);
    }
    const handed = takeOver();                                        // 1.0.429: a live update: the windows as they are

    // Home opens the Launchpad (js/launchpad.js); without it, Home shows the
    // desktop in full view (it never loads the Start Page inside a floating window)
    document.addEventListener("click", e => {
      if (e.button !== 0) return;
      const btn = e.target.closest?.("button, .button-toolbar");
      if (!btn || !btn.closest(".toolbar")) return;
      const isHome = v => /^(go to )?home ?page\b/i.test((v || "").trim());   // the tooltip may add a shortcut
      const els = [btn, btn.closest(".button-toolbar"), btn.querySelector?.("button")].filter(Boolean);
      if (!els.some(el => isHome(el.getAttribute("title")) || isHome(el.getAttribute("aria-label")))) return;
      if (window.vosLaunchpad) return;                              // js/launchpad.js owns Home
      e.preventDefault();
      e.stopImmediatePropagation();
      showDesktop();
    }, true);
    document.addEventListener("contextmenu", e => {               // 1.0.395: a long press on a window's button is its hold, not a menu
      if (isTouch() && e.target.closest?.(".ft-lights, .ft-titlebar button, .ft-inner button, .vos-fsctl .vos-pc, .vos-pin-ctl .vos-pc")) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    document.addEventListener("contextmenu", e => {               // 1.0.544: a right click on a window's title bar: its menu
      const w = e.target.closest?.(".ft-titlebar")?.closest("[data-ft-float]"), id = w?.dataset.ftFloat;
      if (!id || e.defaultPrevented || !floating.has(id) || mission) return;
      e.preventDefault(); e.stopPropagation(); mcWinMenu(id, e.clientX, e.clientY);
    }, true);
    document.addEventListener("click", e => {
      const btn = e.target.closest?.(".ft-lights button, .ft-titlebar button, .ft-inner button");
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      if (isTouch()) {                                              // first tap only shows hidden buttons
        const box = hiddenControls(btn);
        if (box && !box.hasAttribute("data-ft-shown")) return reveal(box);
        hideShown();
      }
      if (btnHeldAt && btn.matches('[data-act="zoom"], [data-act="minimize"], [data-act="res"], [data-act="close"]')) { btnHeldAt = 0; return; }   // it was held (1.0.430: however long - every new press clears it: a long hold of the red one never closes)
      const barId = btn.closest(".ft-titlebar")?.dataset.ftPage;
      const page = barId ? pageOf(barId) : btn.closest(".webpageview");
      if (page && btn.closest(".vos-fsctl[data-split]") && /^(zoom|minimize)$/.test(btn.dataset.act) && isTiled(page)) {   // 1.0.339: a split full screen - yellow / green: the whole split a window again
        const id = page.dataset.id, mem = [...groupMemory].find(([w, ids]) => ids.has(id) && pageOf(w) && rootOf(pageOf(w)) === rootOf(page));
        const w = mem ? mem[0] : id; if (mem) groupMemory.delete(w);
        activate(id);
        flip([rootOf(page)], () => { groupFloat.add(w); floatNow(w, pageOf(w)); origin.set(w, { tiled: true, group: groupOf(page) }); render(); });
        return;
      }
      if (page && btn.dataset.act === "res") { toggleDark(barId || page.dataset.id); return; }   // 1.0.349: the grey one clicked - light <-> dark (held: page size)
      if (page) act(btn.dataset.act, page);
    }, true);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("mousedown", e => {
      const strip = e.button === 0 && e.target.closest?.(".mosaic-tile");
      const win = strip && strip.closest("[data-ft-float]");
      if (win && isSplitWindow(win) && !lpOn()) { e.preventDefault(); e.stopPropagation(); }   // the mod's own tile drag (tileGesture)
      else if (strip && !win && !lpOn() && !tbEditing() && isTiled(strip.closest(".webpageview[data-id]"))) { e.preventDefault(); e.stopPropagation(); }   // a full-screen split: the mod's too
    }, true);
    document.addEventListener("pointerup", onPointerUp, true);
    document.addEventListener("focusin", onFocusIn, true);
    stackWatch();
    window.addEventListener("dragstart", onDragStart, true);
    window.addEventListener("dragover", onDragOver, true);
    window.addEventListener("drop", onDrop, true);
    window.addEventListener("dragend", () => { if (drag?.split) splitPreview(null); dropPreview(null); tabPage(null);
      if (drag?.kind === "tab" && !drag.dropped && drag.x > 0 && drag.y > 0 && drag.x < innerWidth && drag.y < innerHeight) dropHandled();   // 1.0.565: let go inside this window where nothing takes it: it stays where it was (Vivaldi moved it to a browser window of its own: gone from the desktop)
      drag = null; }, true);
    document.addEventListener("pointermove", onHoverMove, { capture: true, passive: true });

    // Which Vivaldi window is this? Ask about a tab whose page lives in this
    // document (chrome.windows.getCurrent() can name another window here).
    const learnWindow = () => {
      if (myWindowId != null) return;
      const t = tabIdOf($("#webpage-stack .webpageview[data-id]")?.dataset.id);
      if (t) chrome.tabs.get(t, tab => { if (!chrome.runtime.lastError && tab) myWindowId = tab.windowId; });
    };
    learnWindow();
    const mine = windowId => { learnWindow(); return myWindowId == null || windowId === myWindowId; };

    chrome.tabs.onActivated.addListener(({ tabId, windowId }) => {
      if (!mine(windowId)) return;
      const id = String(tabId);
      if (pageSent && !tabPress && Date.now() - pageSent.at < 500 && winOf(id) === pageSent.w && offFloor(pageSent.w)) { pageSent = null; return; }   // 1.0.574: the press on its minimize button made it active, told only now: it stays in its page
      if (restoreGuard && Date.now() < restoreGuard.until && id !== restoreGuard.id && winOf(restoreGuard.id) === restoreGuard.w) {   // a window just brought back by its tab: it stays in front
        const g = restoreGuard; restoreGuard = null;
        setTimeout(() => { activate(g.id); raise(g.w); render(); }, 0);
        return;
      }
      if (hover && hover.id === id && !hover.landed) hover.landed = Date.now();   // the hover's switch landed
      pendingActive = null; clearTimeout(pendingTimer);             // any activation ends the wait
      if (window.__ftQuietTint != null && window.__ftQuietTint !== id) window.__ftQuietTint = null;
      if (window.__ftQuietTint !== id) selected = id;               // chosen, not just hovered
      if (holdDesktop === id) { holdDesktop = null; queueRender(); return; } // keep it minimized
      holdDesktop = null;
      const w = winOf(id);
      if (w && offFloor(w) && lateSent?.id === id && Date.now() - lateSent.at < 400) { lateSent = null; setTimeout(() => { if (activePage()?.dataset.id === id && offFloor(w)) floorShow(floorLast.get(floorKey())); }, 60); return; }   // (asked for just before you left its floor)
      const came = Date.now() - deskGo < 1500 && !tabPress; deskGo = 0;   // you went to its desktop: Vivaldi shows the tab it had last, you did not choose it - its page stays a page
      if (came && (w ? floating.has(w) && !awayWs(w) && offFloor(w) : !awayWs(id) && offFloorFull(id))) { setTimeout(() => { if (activePage()?.dataset.id === id) floorShow(floorLast.get(floorKey())); queueRender(); }, 60); return; }
      if (w && floating.has(w) && !awayWs(w) && offFloor(w)) { if (tabPress) tabPress.w = w; else pageOut(w); }   // 1.0.559: a window in a page chosen: it comes out alone (a tab pressed: when it is let go - a click, not a drag)
      if (!w && !awayWs(id) && offFloorFull(id)) pageOut(id);   // (a full-screen app in a page: the same)
      if (w && minimized.has(w) && tabPress && (tabPress.trade || tabPress.back)) return;   // 1.0.563: (the click: when it is let go)
      if (w && minimized.has(w)) return restore(w);                 // its tab was clicked
      const stale = wantActive && wantActive.id !== id && Date.now() - wantActive.at < 1500;   // an earlier switch reported late:
      if (wantActive?.id === id) wantActive = null;                  // it never puts that window back on top
      if (w && floating.has(w) && noRaise !== id && !stale) raise(w);   // hover activation keeps the order
      noRaise = null;
      queueRender();
    });
    /* 1.0.424: A LINK OPENED FROM AN APP JOINS ITS WINDOW - a link that opens a new tab (a target=_blank link, Cmd/Ctrl+click,
       a site's window.open) comes in as a split pane on the right of the app it was opened from, in that app's window,
       not as one more window on the desktop. Up to 4 panes in one window; past that (or from a pinned, minimized or
       Mission Control window) it opens as its own window, as before. Closing the pane gives the app its whole window back. */
    const LINK_PANES = 4, LINK_FULL = "full", linkDone = new Set();
    // 1.0.434: a link from a full-screen app: a full-screen split - the new tab on the right, never a window on the desktop
    async function joinFull(id, op) {
      let ok = false;
      for (let k = 0; k < 8 && !ok && !isTiled(pageOf(id)); k++) { ok = await splitInto(id, op, "right", isTiled(pageOf(op)) ? op : null, true); if (!ok) await new Promise(r => setTimeout(r, k < 4 ? 40 : 300)); }
      for (let k = 0; k < 60 && !isTiled(pageOf(id)); k++) await new Promise(r => setTimeout(r, 50));
      if (isTiled(pageOf(id))) { forget(id); inSplit.add(id); activate(id); render(); }
      joinShow(id);
    }
    // 1.0.425: Vivaldi gives a new tab no "opened from" - the browser's own navigation event names the page a link came from
    chrome.webNavigation?.onCreatedNavigationTarget?.addListener(d => {
      if (d?.sourceTabId == null || d.tabId == null || d.sourceTabId === d.tabId) return;
      chrome.tabs.get(d.tabId, t => { if (chrome.runtime.lastError || !t || !mine(t.windowId) || t.pinned) return; linkSplit(String(d.tabId), String(d.sourceTabId)); });
    });
    function linkSplit(id, op) {
      if (linkDone.has(id)) return; linkDone.add(id); setTimeout(() => linkDone.delete(id), 10000);
      const t0 = Date.now();
      const into = () => {                                             // the window it joins (none: its own window)
        const pg = pageOf(op);
        if (!pg) return null;                                          // (its app closed meanwhile)
        const w = winOf(op), g = splitOfTab.get(op), panes = g ? [...splitOfTab.values()].filter(v => v === g).length : 1;
        if (panes >= LINK_PANES || mission || pip.includes(op) || awayWs(op)) return null;
        if (!w) {                                                      // 1.0.434: a FULL-SCREEN app (or a full-screen split): the link opens
          return fullPage(op) || (isTiled(pg) && membersOf(pg).every(m => !floating.has(m))) ? LINK_FULL : null;   // beside it, full screen too (on this desktop)
        }
        if (!floating.has(w) || minimized.has(w) || pip.includes(w) || awayWs(w)) return null;
        return w;
      };
      { const w = into(); if (w) joinHide(id, w === LINK_FULL ? op : w); }                                        // 1.0.427: straight into the split - never seen as a window first
      const go = async () => {
        const w = into(); if (!w) return joinShow(id);
        if (isTiled(pageOf(id))) return joinShow(id);
        if (!pageOf(id) || !floating.has(id)) { if (Date.now() - t0 < 3000) setTimeout(go, 12); else joinShow(id); return; }   // (a window of its own for a moment, unseen: Vivaldi has its page then)
        if (w === LINK_FULL) return joinFull(id, op);
        await joinInto(id, w, "right", isTiled(pageOf(op)) ? op : null);
      };
      setTimeout(go, 0);
    }
    chrome.tabs.onCreated.addListener(tab => {
      // every new site opens as a floating window (the default).
      // No window check here: a tab from another window never gets a page in
      // this document, so it can't be floated here by mistake.
      const id = String(tab.id);
      floatOnLoad.add(id); floatOnLoadAt.set(id, Date.now());
      { const f = performance.now() < 20000 && extOf(tab)?.[EXT_KEY]; if (f) { if (!floorOf.has(id)) floorOf.set(id, f.fl | 0); if (f.r && !frac[id]) frac[id] = f.r; } }   // 1.0.558: brought back as Vivaldi starts: where it was
      if (tab.pendingUrl || tab.url) tabUrl.set(id, tab.pendingUrl || tab.url);   // (1.0.413: its app)
      const fromPage = tab.openerTabId != null && !/^chrome:\/\/vivaldi-webui\/startpage/.test(tab.pendingUrl || tab.url || "");   // a link opened from an app
      const u0 = tab.pendingUrl || tab.url || "";                       // 1.0.344: Vivaldi's own pages too (Settings...) - a window from its first frame
      if (fromPage || (u0 && !/^chrome:\/\/vivaldi-webui\/startpage|^about:blank|^chrome:\/\/newtab/i.test(u0))) siteReady.add(id);   // (a site: a floating window from its first frame - never full size first)
      else if (/^chrome:\/\/vivaldi-webui\/startpage/.test(tab.pendingUrl || tab.url || "") || !(tab.pendingUrl || tab.url)) startBorn.set(id, Date.now());
      droppedHere(tab);
      if (fromPage && mine(tab.windowId) && !tab.pinned) linkSplit(id, String(tab.openerTabId));   // 1.0.424: a link opened from an app: beside it, in its window
      else if (tab.openerTabId == null && mine(tab.windowId) && !tab.pinned) setTimeout(() => chrome.tabs.get(tab.id, t => {   // 1.0.425: Vivaldi names the opener later (or never)
        if (chrome.runtime.lastError || !t || t.openerTabId == null) return;
        if (!/^chrome:\/\/vivaldi-webui\/startpage/.test(t.pendingUrl || t.url || "")) linkSplit(id, String(t.openerTabId)); }), 150);
      render();                                                     // float before it is ever drawn
    });
    const gone = tabId => {
      const id = String(tabId);
      const rest = (lastGroup.get(id) || "").split(",").filter(m => m && m !== id && pageOf(m));
      if (rest.length) {
        const floatingSplit = groupFloat.has(id) || rest.some(m => groupFloat.has(m) && floating.has(m));
        if (!floatingSplit) rest.forEach(m => inSplit.delete(m));   // a full-size split: the rest stays put
        else if (groupFloat.has(id)) {                              // the floating split keeps its window
          if (rest.length >= 2) passWindow(id, rest[0]);
          else frac[rest[0]] = { ...pxFrac(id) };                    // one tile left: it floats right there
        }
      }
      const wasWin = floating.has(id) && !awayWs(id);
      if (floating.has(id)) appPlaceSave(id);                         // 1.0.413: closed - its app opens here next time
      tabUrl.delete(id);
      floatOnLoadAt.delete(id); sawStart.delete(id);
      floatOnLoad.delete(id); siteReady.delete(id); inSplit.delete(id); delete frac[id]; noTitle.delete(id);
      groupMemory.delete(id); splitFocus.delete(id);
      pagePics.delete(Number(id)); picAt.delete(Number(id)); paneShots.delete(id); shotAsked.delete(id);   // 1.0.403 perf: a closed tab's pictures (data URLs) let go - they were kept for good
      vsSince.delete(id); vsFixAt.delete(id); wsPending.delete(id);                // (1.0.403 perf: and its small bookkeeping)
      startBorn.delete(id); raisedAt.delete(id); handStart.delete(id); parked.delete(id);   // (1.0.405 perf: these were kept for every tab ever closed)
      bareWins.delete(id); keepAwake.delete(id); floorOf.delete(id);
      const wasFull = fullPast.includes(id) && !awayWs(id);
      forget(id); floorFull.delete(id); fullPast = fullPast.filter(x => x !== id);
      queueRender();
      // a window closed (a held-small one too): Vivaldi shows the tab beside it - when that is the Launchpad page
      // while windows are still here, the desktop stays as it was (its front window), nothing shrinks away or re-tiles
      if (wasWin || wasFull) for (const ms of [120, 450]) setTimeout(() => {
        const a = activePage();
        if (!a || !isStart(a) || swiping || sw) return;
        const w = topWindow(null);
        if (w) { activate(groupFloat.has(w) ? (splitFocus.get(w) || w) : w); render(); return; }
        const f = fullBack(); if (f) { activate(f); render(); }       // 1.0.560: else the full-screen app behind it
      }, ms);
    };
    chrome.tabs.onMoved.addListener(tid => { if (Date.now() - floorGatherAt > 900 && (tabPress || Date.now() - tabPressEnd < 1500)) tabMoved = { id: String(tid), at: Date.now() };   // (beta) only a tab you dragged (not one Vivaldi or Bento moved - a split made, the bar tidied)
 setTimeout(queueRender, 50); readTiling(); });   // tab bar order (split pills)
    chrome.tabs.onUpdated.addListener((tabId, info) => { if (info.vivExtData != null) readTiling(); });
    chrome.tabs.onCreated.addListener(() => readTiling());
    chrome.tabs.onRemoved.addListener(() => readTiling());
    readTiling();
    vosBeat(readTiling);                                              // anything missed
    document.addEventListener("visibilitychange", () => { if (!document.hidden) { readTiling(); queueRender(); } });
    chrome.tabs.onRemoved.addListener(gone);
    chrome.tabs.onDetached.addListener(gone);                       // moved to another window
    /* 1.0.405 fix: a tab REPLACED by Vivaldi under a new id (a prerendered page swapped in, a discarded tab brought back):
       the window goes on as the new id - its place, size, order and pin - instead of being lost (a ghost window left
       behind, and the page opening full size) */
    try { chrome.tabs.onReplaced.addListener((added, removed) => { fullPast = fullPast.map(x => x === String(removed) ? String(added) : x);
      const a = String(added), r = String(removed);
      if (!floating.has(r) || floating.has(a)) return;
      floating.add(a); if (minimized.has(r)) minimized.add(a);
      if (frac[r]) frac[a] = { ...frac[r] };
      { const z = zOrder.indexOf(r); if (z >= 0) zOrder[z] = a; }
      { const i = pip.indexOf(r); if (i >= 0) { pip[i] = a; for (const m of [pipCorner, pipW, pipH, pipAspect]) if (m.has(r)) m.set(a, m.get(r)); } }
      if (wsOfTab.has(r)) wsOfTab.set(a, wsOfTab.get(r));
      if (bareWins.has(r)) bareWins.add(a); if (keepAwake.has(r)) keepAwake.add(a);
      if (floorOf.has(r)) floorOf.set(a, floorOf.get(r)); if (floorFull.has(r)) floorFull.set(a, floorFull.get(r));
      gone(r); persist(a); queueRender();
    }); } catch (e) {}
    chrome.tabs.onAttached.addListener(arrived);                    // came from another window: it floats
    chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
      const id = String(tabId);
      const u = info.url || "";
      if (info.status === "complete") for (const ms of [500, 1800]) setTimeout(() => { for (const t of orgTiles.values()) for (const pn of t.querySelectorAll(`.vos-org-pane[data-tab="${id}"]`)) { picAt.delete(tabId); pagePics.has(tabId) && Date.now() - (pn.__pic || 0) < 1200 || (pn.__pic = Date.now(), pagePics.delete(tabId), pagePicture(pn, tabId, { w: pn.offsetWidth || 400, h: pn.offsetHeight || 300 })); } }, ms);   // 1.0.558: loaded in its page: its picture
      if (u || tab?.url) tabUrl.set(id, u || tab.url);                // (1.0.413: its app)
      if (floatOnLoad.has(id) && !siteReady.has(id) && u && !/^chrome:\/\/vivaldi-webui\/startpage|^about:blank|^chrome:\/\/newtab/i.test(u)) { siteReady.add(id); render(); }   // (at once - not a frame later)
      if (info.title != null && titles.has(id)) { titles.set(id, info.title); queueRender(); }
      if (info.title != null && !titles.has(id) && [...splitFocus.values()].includes(id)) { titles.set(id, info.title); queueRender(); }
      if ((info.title != null || info.url != null) && (selected ? String(tab?.id) === selected : tab?.active)) updateSiteName();
    });

    // #browser itself: tab bar position and other top-level classes
    new MutationObserver(() => { checkTabbarMove(); queueRender(); })
      .observe(b, { attributes: true, attributeFilter: ["class"] });
    // the page area: pages, tiles, active/visible changes
    new MutationObserver(onPageMutations)
      .observe(area, { childList: true, subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ["class"] });
    addEventListener("resize", queueRender);

    checkTabbarMove();
    render();
    if (!handed) restoreSession();
    vstore.get("vivaldiOsAppPlaces").then(j => { try { for (const [k, v] of JSON.parse(j || "[]")) if (k && v && !appPlaces.has(k)) appPlaces.set(k, v); } catch (e) {} });   // 1.0.413
    tabsQuery({}).then(ts => { for (const t of ts) if (t.url && !tabUrl.has(String(t.id))) tabUrl.set(String(t.id), t.url); });
    tabPressWatch();
    for (const e of document.querySelectorAll("#browser > :is(.vos-floors, .vos-floors-edge, .vos-fm, .vos-org, .vos-org-edge, .vos-org-ghost), #webpage-stack > :is(.vos-floor-wall, .vos-floor-dim, .vos-floor-blur)")) e.remove();   // (an older version's)
    if (handed) stateLoad(false); else if (stateLoad.done) { orgReady = true; queueRender(); }
    document.addEventListener("pointermove", bentoHover, { capture: true, passive: true });
    document.addEventListener("keydown", ev => {                     // Bento undo / redo
      if (lpOn() || !bento.on || !(ev.metaKey || ev.ctrlKey) || ev.key.toLowerCase() !== "z" || bento.gesture) return;
      if (ev.target?.closest?.("input, textarea, [contenteditable]")) return;
      if (bentoHistory(ev.shiftKey)) { ev.preventDefault(); ev.stopPropagation(); }
    }, true);
    document.addEventListener("keydown", ev => {                     // the pages: Ctrl+Option+1, 2, 3 - swap it with the desktop; with Shift: the front window goes into it
      const i = /^Digit([123])$/.exec(ev.code)?.[1] | 0; if (!i || lpOn() || mission || floorsOn === false || !ev.ctrlKey || !ev.altKey || ev.metaKey) return;
      if (ev.target?.closest?.("input, textarea, [contenteditable]")) return;
      if (i > pageCount() + (ev.shiftKey ? 1 : 0)) return;
      ev.preventDefault(); ev.stopPropagation();
      if (ev.shiftKey) { const w = topWindow(null); if (w) pageSend(w, i); } else orgSwap(i);
    }, true);
    LOG("loaded");
  }
  start();

  /* 1.0.405: APPS ON DESKTOPS YOU ARE NOT USING SLEEP - as an OS lets an app you do not look at use next to nothing. Every
     page of every desktop stayed live (a heavy user: 50+ pages drawing, playing, using memory and the graphics card all the
     time - every animation paid for them). A desktop not visited for SLEEP_MIN minutes: its apps are put to sleep (the
     browser's own tab discard - the tab, its window, place and size all stay; only the page is let go), a few at a time.
     Never: a pinned app, one playing sound, the tab you are on, one the browser marks as not to be discarded, a Start Page.
     Back on that desktop: its sleeping windows wake (reload) at once, the front one first. vstore "vosSleepMin": minutes
     (0: off) */
  {
    let SLEEP_MIN = 0;                               // 1.0.469: off until you choose a time (a sleeping page loses what you typed and drops a quiet call)
    vstore.get("vosSleepMin").then(v => { if (Number.isFinite(+v) && v !== undefined && v !== null) SLEEP_MIN = Math.max(0, +v); });
    const deskVisit = new Map();                     // desktop -> when it was last shown
    let wsLast;
    const slept = new Set();                         // tabs this put to sleep (woken on arrival)
    const sleepLog = [];                             // (QA: what slept / woke, when)
    const note = s => { sleepLog.push(new Date().toTimeString().slice(0, 8) + " " + s); if (sleepLog.length > 40) sleepLog.shift(); };
    const isSite = u => /^https?:/i.test(u || "");
    function wake(ws) {                              // this desktop's sleeping windows: back, the front one first
      chrome.tabs.query({ currentWindow: true }, tabs => {
        if (chrome.runtime.lastError || !tabs) return;
        const order = id => { const z = zOrder.indexOf(String(id)); return z < 0 ? -1 : z; };
        const todo = tabs.filter(t => t.discarded && sameWs(wsOfTab.get(String(t.id)), ws) && floating.has(String(t.id)) && !minimized.has(String(t.id)))
          .sort((a, b) => order(b.id) - order(a.id));
        todo.forEach((t, i) => setTimeout(() => { chrome.tabs.reload(t.id, () => void chrome.runtime.lastError); slept.delete(String(t.id)); }, i * 120));
        if (todo.length) note(`woke ${todo.length} on arrival`);
      });
    }
    function sleepPass() {
      const cur = curWs(); if (cur === undefined) return;
      const now = Date.now();
      deskVisit.set(String(cur), now);
      if (!SLEEP_MIN || swiping || sw || mission) return;
      chrome.tabs.query({ currentWindow: true }, tabs => {
        if (chrome.runtime.lastError || !tabs) return;
        let n = 0;
        for (const t of tabs) {
          if (n >= 3) break;                         // a few at a time
          const k = String(t.id), ws = wsOfTab.get(k);
          if (ws === undefined || sameWs(ws, curWs())) continue;
          const seen = deskVisit.get(String(ws));
          if (seen == null) { deskVisit.set(String(ws), now); continue; }   // (not known yet: from now on)
          if (now - seen < SLEEP_MIN * 60000) continue;
          if (t.active || t.discarded || t.audible || t.mutedInfo?.muted || t.status !== "complete" || t.autoDiscardable === false || pip.includes(k) || panelTabs.has(k) || !isSite(t.url)) continue;
          if (keepAwake.has(k) || keepAwake.has(String(winOf(k) || ""))) continue;   // (its Mission Control menu: Keep Awake)
          n++; slept.add(k);
          try { chrome.tabs.discard(t.id, () => void chrome.runtime.lastError); } catch (e) {}
          note(`slept ${k} (${(t.url || "").replace(/^https?:\/\/(www\.)?/, "").slice(0, 30)})`);
        }
      });
    }
    const arrived = () => {                          // arrival: its windows wake at once (1.0.451 perf: told, no 0.3s polling); the sleep pass every 30s
      if (document.hidden) return;
      const cur = curWs();
      if (cur !== undefined && cur !== wsLast) { wsLast = cur; deskVisit.set(String(cur), Date.now()); wake(cur); }
      if (!sleepPass.at || Date.now() - sleepPass.at > 30000) { sleepPass.at = Date.now(); sleepPass(); }
    };
    addEventListener("vos-ws", arrived); setInterval(arrived, 2000);
    try { chrome.tabs.onReplaced.addListener((added, removed) => { if (slept.delete(String(removed))) slept.add(String(added)); }); } catch (e) {}
    try { Object.defineProperty(window.__vosQA || {}, "sleep", { configurable: true, get: () => ({ min: SLEEP_MIN, slept: [...slept], log: sleepLog.slice(), visits: Object.fromEntries(deskVisit) }) }); } catch (e) {}
    window.vosSleepMin = (m, keep = true) => { SLEEP_MIN = Math.max(0, +m || 0); if (keep) vstore.set("vosSleepMin", SLEEP_MIN); return SLEEP_MIN; };   // (keep false: this session only - a test)
    window.vosSleepState = () => ({ min: SLEEP_MIN, slept: [...slept], log: sleepLog.slice(), visits: Object.fromEntries(deskVisit) });
  }
  /* 1.0.405 perf: WARM UP - the first Launchpad / Mission Control / folder after a start was slower than the next ones, with
     no extra script work: the graphics card was making its blur programs the first time each blur was drawn. Once the
     browser is idle after a start, each kind of blur used is drawn once, for a few frames, on a few pixels nobody can see
     (2% opacity, in a corner, under everything) - the first real one finds them ready */
  setTimeout(() => (window.requestIdleCallback || (f => setTimeout(f, 0)))(() => {
    if (document.hidden || !document.body) return;
    const box = document.createElement("div");
    box.className = "vos-warm"; box.setAttribute("aria-hidden", "true");
    box.style.cssText = "position:fixed;left:0;bottom:0;width:32px;height:8px;display:flex;pointer-events:none;opacity:0.02;z-index:1;contain:strict;";
    for (const f of ["blur(44px) saturate(1.5)", "blur(40px) saturate(1.6)", "blur(40px) saturate(1.8)", "blur(30px)", "blur(24px)", "blur(20px)", "blur(10px)"]) {
      const d = document.createElement("div");
      d.style.cssText = `flex:1;background:rgba(128,128,128,.2);backdrop-filter:${f};`;
      box.appendChild(d);
    }
    { const d = document.createElement("div"); d.style.cssText = "flex:1;background:#888;filter:blur(14px);"; box.appendChild(d); }   // (a folder's blurred grid)
    document.body.appendChild(box);
    let n = 0; const tick = () => (++n < 5 ? requestAnimationFrame(tick) : box.remove()); requestAnimationFrame(tick);
  }, { timeout: 4000 }), 6000);
})();

/* 1.0.337: EXTENSION SIDE PANELS THAT REFUSE VIVALDI'S PANEL (Claude in Chrome) - INSIDE VIVALDI'S OWN PANEL. Vivaldi runs an
   extension's side panel page in a hidden tab; Claude's page asks "am I in a tab?" and, being in one, says it is not
   available on this page. Its panel stays Vivaldi's own (its icon in the panel bar, its width, opening and closing as any
   panel) - only the page in it is Bento OS's: a frame, not a tab, as Chrome's side panel, for the app window in front
   (one per window, as Chrome keeps one per tab). The extension itself is left as it is */
(() => {
  const HOSTED = { fcoeoabgfenejglbffodgkkbkcdhcgfn: "sidepanel.html" };
  const KEEP = 3;                                                     // (frames kept for the last windows it was open for)
  const frames = new Map();                                           // app tab id -> its frame (most recent last)
  let activeTab = null, openSince = 0;
  const slotOf = () => {
    for (const ext in HOSTED) {
      const wv = document.querySelector(`#panels-container .webpanel webview:not(.vos-hosted)[src^="chrome-extension://${ext}/"]`);
      if (wv) return { ext, wv, slot: wv.parentElement, panel: wv.closest(".webpanel") };
    }
    return null;
  };
  const isOpen = h => !!h && h.panel?.classList.contains("visible") && document.getElementById("panels-container")?.classList.contains("expanded") && h.slot.offsetWidth > 0;
  function frameFor(h, tab) {
    let f = frames.get(tab);
    if (f && f.parentElement !== h.slot) { f.remove(); frames.delete(tab); f = null; }   // (its panel was made anew)
    if (!f) {
      f = document.createElement("webview"); f.className = "vos-hosted";
      f.setAttribute("src", `chrome-extension://${h.ext}/${HOSTED[h.ext]}?tabId=${tab}`);
      hook(f, tab);
      h.slot.appendChild(f);
    }
    frames.delete(tab); frames.set(tab, f);
    while (frames.size > KEEP) { const [old, of] = frames.entries().next().value; if (old === tab) break; of.remove(); frames.delete(old); }
    return f;
  }
  function hook(f, tab) {
      f.addEventListener("close", () => { frames.delete(tab); f.remove(); sync(); });   // (its own close: window.close() in it)
      f.addEventListener("newwindow", e => { try { chrome.tabs.create({ url: e.targetUrl, openerTabId: tab }); } catch (x) {} });
      f.addEventListener("permissionrequest", e => { if (e.permission === "media" || e.permission === "fullscreen") e.request.allow(); });
  }
  for (const f of document.querySelectorAll("webview.vos-hosted")) {   // 1.0.429: a live update: the open ones go on
    const tab = Number(/tabId=(\d+)/.exec(f.getAttribute("src") || "")?.[1]); if (tab) { hook(f, tab); frames.set(tab, f); try { chrome.tabs.get(tab, t => { void chrome.runtime.lastError; if (t && !panelDesk.has(tab)) panelDesk.set(tab, { win: t.windowId, ws: wsOfT(t) }); }); } catch (e) {} }
  }
  function sync() {
    const h = slotOf();
    if (!isOpen(h)) { openSince = 0; return; }
    if (!openSince) openSince = Date.now();
    if (activeTab == null) return;
    const f = frameFor(h, activeTab);
    for (const g of frames.values()) { const on = g === f; if (g.hasAttribute("data-on") !== on) g.toggleAttribute("data-on", on); }
  }
  /* 1.0.475: ONE CHAT PER DESKTOP here too (as the Claude widget's popup since 1.0.467). This panel made a chat for every app
     window and swapped chats as the app in front changed - Claude seemed tied to one tab. Now an app on a desktop that
     already has a chat shows that chat, and Claude's group holds every tab of the desktop (mod/claude/vos-tabgroups.js),
     so it sees and uses all of them */
  const panelDesk = new Map();                                        // chat's tab -> its desktop {win, ws}
  const wsOfT = t => { try { return JSON.parse(t.vivExtData || "{}").workspaceId ?? null; } catch (e) { return null; } };
  function setActive() {
    chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
      const t = tabs?.[0]; if (chrome.runtime.lastError || !t) return;
      const panelTab = (() => { try { return JSON.parse(t.vivExtData || "{}").panelId != null; } catch (e) { return false; } })();
      if (panelTab || /^chrome-extension:\/\//.test(t.url || "")) return;   // (not a page Claude works on)
      const ws = wsOfT(t); let id = t.id;
      if (!frames.has(id)) for (const [k, d] of panelDesk) if (frames.has(k) && d.win === t.windowId && d.ws === ws) { id = k; break; }
      if (!panelDesk.has(id)) panelDesk.set(id, { win: t.windowId, ws });
      activeTab = id; sync();
    });
  }
  /* its toolbar button (or shortcut) asks again while its panel is open: closed, as the same button does in Chrome */
  function onAsk(ext, action) {
    if (!HOSTED[ext] || action !== "show") return;
    const h = slotOf();
    if (!(isOpen(h) && openSince && Date.now() - openSince > 400)) return setTimeout(setActive, 50);
    const btn = document.querySelector(`#switch button[data-name="EXT_PANEL_${ext}"]`);
    if (btn) setTimeout(() => { for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"])
      btn.dispatchEvent(new (t.startsWith("pointer") ? PointerEvent : MouseEvent)(t, { bubbles: true, cancelable: true, button: 0, pointerType: "mouse" })); }, 120);
  }
  let syncT = 0;
  const kick = () => { if (!syncT) syncT = setTimeout(() => { syncT = 0; sync(); }, 50); };
  function start() {
    const pc = document.getElementById("panels-container");
    if (!pc) return setTimeout(start, 1000);
    new MutationObserver(kick).observe(pc, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "src"] });
    try { vivaldi.extensionActionUtils.onSidePanelActionRequested.addListener(onAsk); } catch (e) {}
    chrome.tabs.onActivated.addListener(setActive);
    chrome.windows.onFocusChanged.addListener(setActive);
    chrome.tabs.onRemoved.addListener(tab => { panelDesk.delete(tab); const f = frames.get(tab); if (f) { f.remove(); frames.delete(tab); if (activeTab === tab) { activeTab = null; setActive(); } } });
    setActive();
  }
  start();
})();

/* 1.0.444: CLAUDE - Claude for Vivaldi's side panel page in a frame, for the app in front - one per app (the last few kept),
   as Chrome keeps one per tab; it works on (reads, clicks, opens) that app's tabs. 1.0.451: shown as a popup pinned to the tab
   bar's Claude widget (no title bar or buttons): the widget brings it out and puts it away, its edges size it */
/* 1.0.476: ONE POPUP FOR EACH CHAT EXTENSION - Claude's (since 1.0.451) and ChatGPT's: the same popup, pinned to its tab bar
   widget. K: id, page (its side panel page), key (its widget), api (window.<api>), pre (its kept size/place), name,
   perTab (a chat per desktop, told its tab: Claude) - else one page that follows the app in front itself (ChatGPT's does),
   desks (tell it the desktops: Claude for Vivaldi), storeNote (the "store Claude" note), look (its page takes light/dark),
   once / wkey (its widget added once, when it is there) */
function vosChatPopup(K) {
  const CID = K.id, PAGE = K.page, KEEP = K.perTab ? 3 : 1;
  const frames = new Map();                                           // app tab id -> its frame (most recent last)
  let win = null, body = null, activeTab = null, size = { w: 400, h: 600 }, at = null;   // at: where it was moved to ({cx, y}), or pinned (null)
  const store = {                                                     // (Vivaldi's window has no localStorage)
    get: k => new Promise(r => { try { chrome.storage.local.get(k, o => { void chrome.runtime.lastError; r(o ? o[k] : undefined); }); } catch (e) { r(undefined); } }),
    set: (k, v) => { try { chrome.storage.local.set({ [k]: v }, () => void chrome.runtime.lastError); } catch (e) {} },
  };
  store.get(K.pre + "Size").then(v => { if (v && v.w > 0 && v.h > 0) size = v; });
  // 1.0.514: BUBBLE (Settings > Claude / ChatGPT > Bubble, on unless turned off) - the chat comes out of its icon as a bubble
  // with an arrow to the icon, sized from its edges, gone again on a click outside it; while it is away the AI's answers
  // come out of the icon as message bubbles. Off: the window of 1.0.451-1.0.513 (moved, pinned, full screen)
  let mode = "bubble", bsize = { w: 380, h: 540 };
  // 1.0.516: LOOSE - the bubble taken out by its handle (dragged), or by its window buttons (green: full screen, yellow held:
  // pinned): the floating popup, as a window. Put away (yellow, the widget, red): a bubble again next time
  let loose = false;
  const bub = () => mode === "bubble" && !loose;
  const setLoose = v => { loose = !!v; if (win) win.dataset.mode = bub() ? "bubble" : "window"; };
  store.get(K.pre + "BubSize").then(v => { if (v && v.w > 0 && v.h > 0) bsize = v; });
  const setMode = v => { mode = v === "window" ? "window" : "bubble"; loose = false; if (!win) return; win.dataset.mode = mode; if (bub()) { big = null; win.removeAttribute("data-big"); controls(false); } if (!win.hasAttribute("data-min")) place(); };
  store.get("vosAiMode").then(setMode);
  try { chrome.storage.onChanged.addListener((ch, a) => { if (a === "local" && "vosAiMode" in ch) setMode(ch.vosAiMode.newValue); }); } catch (e) {}
  // 1.0.506: PINNED - the popup held on its yellow button stays a popup, docked in a corner at a pinned app's size (its side's
  // width, the pinned apps' own), sized from its inner edges as they are, kept after a restart. dock: { c: corner, w, h }
  let dock = null;
  store.get(K.pre + "Dock").then(v => { if (v && /^[tb][lr]$/.test(v.c)) { dock = v; setTimeout(async () => { if (dock && !win && await installed()) open(); }, 1500); } });
  // 1.0.463: the chat's page size - 100% / 85% / 70%; kept (1.0.466: the gray button held)
  // 1.0.481: the sizes are an app's gray button's own (window.vosScaleSteps), not a list of its own
  const steps = () => window.vosScaleSteps || [1], nextZoom = () => { const s = steps(), i = s.findIndex(z => Math.abs(z - zoom) < 0.02); return s[(i + 1) % s.length] ?? 1; };
  let zoom = 1;
  store.get(K.pre + "Zoom").then(v => { if (typeof v === "number" && v > 0 && v <= 1) { zoom = v; for (const f of frames.values()) zoomFrame(f); } });
  const zoomFrame = f => { try { f.setZoomMode?.("per-view"); f.setZoom(zoom); } catch (e) {} };
  // 1.0.466: click = light / dark (as the Settings window's gray), hold = page size. Claude for Vivaldi's own file
  // (mod/claude/vos-tabgroups.js) makes the page take the look it is told.
  let chatLook = "";                                                  // "" = as Bento OS, or "light" / "dark"
  store.get(K.pre + "Look").then(v => { if (v === "light" || v === "dark") { chatLook = v; tellLook(); } });
  const lookNow = () => chatLook || (document.getElementById("browser")?.classList.contains("theme-dark") ? "dark" : "light");
  // 1.0.480: a page with no Bento OS file in it (ChatGPT's) is given its look straight: its html "dark" / "light" class and
  // color-scheme, kept if the page sets its own again
  const pageLookJs = t => `(() => { const t = ${JSON.stringify(t)}, o = t === "dark" ? "light" : "dark", h = document.documentElement;
    window.__vosLookSet = () => { if (!h.classList.contains(t) || h.classList.contains(o)) { h.classList.remove(o); h.classList.add(t); } if (h.style.colorScheme !== t) h.style.colorScheme = t; };
    window.__vosLookSet();
    if (!window.__vosLookMO) { window.__vosLookMO = new MutationObserver(() => window.__vosLookSet()); window.__vosLookMO.observe(h, { attributes: true, attributeFilter: ["class", "style"] }); } })()`;
  // 1.0.483: switched (the gray button, or Bento OS's look changed): the old look dissolves into the new one - the same
  // view transition (0.33s, ease) as an app's page (page/page-look.js), run in the popup's page
  const fadeJs = inner => `(() => { const D = document, go = () => { ${inner}; };
    if (!D.startViewTransition || !D.body || D.visibilityState !== "visible") return go();
    const css = new CSSStyleSheet(); css.replaceSync("::view-transition-old(root),::view-transition-new(root){animation-duration:.33s !important;animation-timing-function:ease !important}");
    D.adoptedStyleSheets = D.adoptedStyleSheets.concat([css]); const done = () => { D.adoptedStyleSheets = D.adoptedStyleSheets.filter(x => x !== css); };
    try { D.startViewTransition(() => { go(); return new Promise(r => setTimeout(r, 120)); }).finished.then(done, done); } catch (e) { done(); go(); } })()`;
  const lookFrame = (f, fade) => { try {
    const t = lookNow(), inner = K.lookPage ? pageLookJs(t) : `window.postMessage({ __vosLook: ${JSON.stringify(t)} }, "*")`;
    if (fade) f.executeScript({ code: fadeJs(inner) }, () => void chrome.runtime.lastError);
    else if (K.lookPage) f.executeScript({ code: inner }, () => void chrome.runtime.lastError); else f.contentWindow?.postMessage({ __vosLook: t }, "*");
  } catch (e) {} };
  const grayTitle = () => !K.look ? "Page size (now " + Math.round(zoom * 100) + "%)" : "Click: " + (lookNow() === "dark" ? "light" : "dark") + " - hold: page size (now " + Math.round(zoom * 100) + "%)";
  const grayMark = () => { const g = win?.querySelector('.vos-chat-lights > [data-l="gray"]'); if (g) { g.title = grayTitle(); g.toggleAttribute("data-small", zoom !== 1); g.dataset.look = lookNow(); } };
  function tellLook(fade) { for (const f of frames.values()) lookFrame(f, fade); grayMark(); bubLook(fade); }
  // 1.0.516: the bubble's arrow wears the chat's own look (the gray button too) - the colour of the chat page where the arrow
  // meets it, read from the page once it has its look; till then light or dark (data-look)
  // 1.0.518: with a fade the arrow keeps its colour till the page starts its own fade (120 ms), then fades with it (CSS .33s)
  function bubLook(fade) {
    if (!win) return; const t = lookNow();
    if (win.dataset.look !== t) {
      if (fade && win.dataset.mode === "bubble") { const w0 = win, cur = getComputedStyle(w0, "::before").backgroundColor; if (cur && cur !== "rgba(0, 0, 0, 0)") w0.style.setProperty("--vos-bub-bg", cur);
        clearTimeout(w0.__vosLookT); w0.__vosLookT = setTimeout(() => { w0.dataset.look = lookNow(); }, 120);
        clearTimeout(w0.__vosLookT2); w0.__vosLookT2 = setTimeout(() => { if (w0.__vosBubRead !== t) w0.style.removeProperty("--vos-bub-bg"); }, 1300); w0.__vosBubRead = "";
      } else { win.style.removeProperty("--vos-bub-bg"); win.dataset.look = t; }   // (the colour read again for the new look)
    }
    for (const ms of [140, 520, 1100]) setTimeout(() => { try {
      const f = win?.querySelector(".vos-chat-frame[data-on]"); if (!f || typeof f.executeScript !== "function") return;
      const fx = Math.min(0.95, Math.max(0.05, (parseFloat(win.style.getPropertyValue("--vos-caret")) || win.offsetWidth / 2) / (win.offsetWidth || 1))), sd = win.dataset.side, fy = Math.min(0.95, Math.max(0.05, (parseFloat(win.style.getPropertyValue("--vos-caret")) || 0) / (win.offsetHeight || 1)));
      f.executeScript({ code: `(() => { let e = document.elementFromPoint(${sd === "right" ? "3" : sd === "left" ? "innerWidth - 3" : `Math.round(innerWidth * ${fx})`}, ${sd === "right" || sd === "left" ? `Math.round(innerHeight * ${fy})` : sd === "above" ? "innerHeight - 3" : "3"});
        while (e) { const c = getComputedStyle(e).backgroundColor; if (c && c !== "transparent" && !/rgba\([^)]*, 0\)$/.test(c)) return c; e = e.parentElement; }
        return getComputedStyle(document.body || document.documentElement).backgroundColor; })()` }, res => {
        void chrome.runtime.lastError; const c = res?.[0];
        if (win && typeof c === "string" && /^rgba?\(/.test(c) && !/, 0\)$/.test(c)) { win.style.setProperty("--vos-bub-bg", c); win.__vosBubRead = lookNow(); } });
    } catch (e) {} }, ms);
  }
  (function watchLook() { const b = document.getElementById("browser"); if (!b) return setTimeout(watchLook, 1000); let was = lookNow(); new MutationObserver(() => { if (!chatLook && lookNow() !== was) { was = lookNow(); tellLook(true); } }).observe(b, { attributes: true, attributeFilter: ["class"] }); })();
  const setChatLook = () => { const v = lookNow() === "dark" ? "light" : "dark", os = document.getElementById("browser")?.classList.contains("theme-dark") ? "dark" : "light";
    chatLook = v === os ? "" : v; store.set(K.pre + "Look", chatLook); tellLook(true); };   // (back to Bento OS's look: it follows Bento OS again)
  const setChatZoom = z => { zoom = z; store.set(K.pre + "Zoom", z); for (const f of frames.values()) zoomFrame(f); grayMark(); };   // (1.0.482: no size shown)
  store.get(K.pre + "At").then(v => { if (v && typeof v.y === "number") at = typeof v.x === "number" ? v : typeof v.cx === "number" ? { x: v.cx - size.w / 2, y: v.y } : null; });
  const widget = () => document.querySelector("#browser .vos-chain-" + K.key);
  const mark = () => { document.getElementById("browser")?.toggleAttribute(`data-${K.key}-on`, !!win && !win.hasAttribute("data-min") && !win.hasAttribute("data-going"));   // 1.0.569: its half of the AI widget is lit while its popup is open (css 09)
    const b = widget(); if (!b) return; b.toggleAttribute("data-on", !!win && !win.hasAttribute("data-min")); b.toggleAttribute("data-vos-min", !!win?.hasAttribute("data-min")); };
  const installed = () => new Promise(res => { try { chrome.management.get(CID, x => res(!chrome.runtime.lastError && !!x?.enabled)); } catch (e) { res(false); } });
  // 1.0.466: Claude for Vivaldi's group takes every tab of its desktop (mod/claude/vos-tabgroups.js). Vivaldi tells only
  // its own window which desktop a tab is on, so this window tells Claude (tab -> desktop) whenever that changes.
  if (K.desks) {
  let deskSent = "", deskT = 0;
  const sendDesks = () => { clearTimeout(deskT); deskT = setTimeout(() => { try { chrome.tabs.query({}, tabs => {
    void chrome.runtime.lastError; const map = {};
    for (const t of tabs || []) { let x = null; try { x = JSON.parse(t.vivExtData || "{}"); } catch (e) {} if (x?.panelId != null) continue; map[t.id] = x?.workspaceId ?? null; }
    const j = JSON.stringify(map); if (j === deskSent) return;
    installed().then(async on => { if (!on) return; let names = {};   // 1.0.501: and the desktops' names (Claude lists each tab's desktop)
      try { const l = await new Promise(r => { try { const x = vivaldi.prefs.get("vivaldi.workspaces.list", v => r(v?.value ?? v)); if (x?.then) x.then(v => r(v?.value ?? v), () => r(null)); } catch (e) { r(null); } setTimeout(() => r(null), 1500); }); for (const w of l || []) if (w && w.id != null) names[w.id] = String(w.name || ""); } catch (e) {}
      try { chrome.runtime.sendMessage(CID, { __vosDesks: map, names }, ok => { if (!chrome.runtime.lastError && ok) deskSent = j; }); } catch (e) {} });
  }); } catch (e) {} }, 400); };
  for (const ev of ["onCreated", "onRemoved", "onAttached", "onDetached", "onReplaced"]) try { chrome.tabs[ev].addListener(sendDesks); } catch (e) {}
  try { chrome.tabs.onUpdated.addListener((id, ch) => { if (ch && "vivExtData" in ch) sendDesks(); }); chrome.management.onEnabled?.addListener(x => { if (x?.id === CID) { deskSent = ""; sendDesks(); } }); } catch (e) {}
  setTimeout(sendDesks, 3000);
  }
  // 1.0.483: CLAUDE RELOADED (updated, or turned off and on): its page in the popup ended, and the new one was made while
  // the extension was still off - the popup stayed empty. Now a new page is made once the extension is on again
  let reviveN = 0;
  const revive = (n = 0) => installed().then(on => { if (on) { if (reviveN++ < 8) setTimeout(show, 400); } else if (n < 40) setTimeout(() => revive(n + 1), 750); });
  try { chrome.management.onEnabled?.addListener(x => { if (x?.id !== CID) return; reviveN = 0; for (const f of frames.values()) try { f.reload(); } catch (e) {} }); } catch (e) {}
  // 1.0.495: a chat page keeps the Claude for Vivaldi it was loaded with - an update (new files, new fix) reloaded the extension,
  // but a page opened before it could live on with the old code (Claude then saw one tab): made again from the new files
  const stampNow = () => K.api === "vosClaudeChat" ? (window.vosClaudeBuilt || "") + "|" + (window.vosClaudeStamp || "") : "";
  /* 1.0.514: THE AI'S ANSWERS AS MESSAGE BUBBLES - its page is watched: an answer finished (its text still for a moment,
     not streaming any more) is told to this window, which shows it out of the icon while the chat is away (Bubble) */
  const SAY_JS = `(() => { if (window.__vosSayOn) return; window.__vosSayOn = 1;
    const q = s => [...document.querySelectorAll(s)];
    const pick = () => { let a = q('[data-message-author-role="assistant"]'); if (a.length) return a[a.length - 1];
      a = q('.font-claude-response-body'); if (a.length) { const b = a[a.length - 1]; return b.closest('[data-is-streaming]') || b.parentElement; }
      return null; };
    const text = e => (e && e.innerText || "").replace(/\\n{3,}/g, "\\n\\n").trim();
    const busy = e => !!e && (e.getAttribute("data-is-streaming") === "true" || !!e.querySelector('[data-is-streaming="true"]') || !!document.querySelector('[data-is-streaming="true"], .result-streaming'));
    let last = text(pick()), t = 0; const t0 = Date.now();
    new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => { const e = pick(), x = text(e); if (!x || x === last || busy(e)) return; last = x;
      if (Date.now() - t0 > 4000) console.log("__vosAiMsg " + JSON.stringify(x.slice(0, 1500))); }, 1200); })
      .observe(document.documentElement, { subtree: true, childList: true, characterData: true }); })()`;
  function said(text) {
    if (!bub() || !text || (win && !win.hasAttribute("data-min"))) return;   // (the chat in sight: its own page shows it)
    let p = document.getElementById("vos-ai-say");
    if (!p) { p = document.createElement("div"); p.id = "vos-ai-say"; p.setAttribute("role", "status"); (document.getElementById("browser") || document.body).append(p);
      p.addEventListener("click", ev => { ev.stopPropagation(); const k = p.dataset.ai; p.removeAttribute("data-on"); (k === "vosgpt" ? window.vosGptChat : window.vosClaudeChat)?.open(); });
      p.addEventListener("pointerenter", () => clearTimeout(p.__t)); p.addEventListener("pointerleave", () => { clearTimeout(p.__t); p.__t = setTimeout(() => p.removeAttribute("data-on"), 4000); }); }
    p.dataset.ai = K.key; p.dataset.look = lookNow(); p.title = "Open the " + K.name + " chat";
    p.replaceChildren(Object.assign(document.createElement("span"), { className: "vos-say-text", textContent: text }));
    const og = inOrg(), ic = og || widget(), b = og ? atRest(og) : ic?.getBoundingClientRect(), dn = og ? b.top < innerHeight / 2 : below(); if (og) window.vosFloors?.peek?.(9000);
    p.removeAttribute("data-on"); p.style.left = "0px"; p.style.top = "-999px";
    const pw = p.offsetWidth, ph = p.offsetHeight, cx = b?.width ? b.left + b.width / 2 : innerWidth - 40;
    const x = Math.max(8, Math.min(innerWidth - pw - 8, cx - pw / 2));
    p.style.left = x + "px"; p.style.top = (b?.width ? (dn ? b.bottom + GAP + 6 : b.top - GAP - 6 - ph) : 56) + "px";
    p.dataset.side = dn ? "below" : "above"; p.style.setProperty("--vos-caret", Math.round(Math.max(18, Math.min(pw - 18, cx - x))) + "px");
    void p.offsetWidth; p.setAttribute("data-on", "");
    clearTimeout(p.__t); p.__t = setTimeout(() => p.removeAttribute("data-on"), 9000);
  }
  function frameFor(tab) {
    let f = frames.get(tab);
    if (f && f.__stamp !== stampNow()) { frames.delete(tab); f.remove(); f = null; }
    if (!f) {
      f = document.createElement("webview"); f.className = "vos-chat-frame"; f.__stamp = stampNow();
      f.setAttribute("src", K.perTab ? `chrome-extension://${CID}/${PAGE}?tabId=${tab}&vosLook=${lookNow()}` : `chrome-extension://${CID}/${PAGE}`);
      f.addEventListener("close", () => { frames.delete(tab); f.remove(); show(); });
      f.addEventListener("exit", () => { if (frames.get(tab) === f) frames.delete(tab); f.remove(); revive(); });   // 1.0.453: (Claude reloaded or its page crashed: a new one)
      f.addEventListener("contentload", () => { reviveN = 0; });
      f.addEventListener("newwindow", e => { try { chrome.tabs.create({ url: e.targetUrl, openerTabId: tab }); } catch (x) {} });
      f.addEventListener("permissionrequest", e => { if (e.permission === "media" || e.permission === "fullscreen") e.request.allow(); });
      f.addEventListener("loadcommit", e => { if (e.isTopLevel) zoomFrame(f); });
      f.addEventListener("contentload", () => lookFrame(f));
      f.addEventListener("contentload", () => { try { f.executeScript({ code: SAY_JS }, () => void chrome.runtime.lastError); } catch (e) {} });   // 1.0.514
      f.addEventListener("consolemessage", e => { const m = /^__vosAiMsg (.*)$/s.exec(e.message || ""); if (!m) return; try { said(JSON.parse(m[1])); } catch (x) {} });
      body.appendChild(f);
    }
    frames.delete(tab); frames.set(tab, f);
    while (frames.size > KEEP) { const [old, of] = frames.entries().next().value; if (old === tab) break; of.remove(); frames.delete(old); }
    return f;
  }
  function show() {                                                   // the frame of the app in front
    if (!win || activeTab == null) return;
    const f = frameFor(activeTab);
    for (const g of frames.values()) g.toggleAttribute("data-on", g === f);
  }
  function setActive() {
    if (!K.perTab) { activeTab = 0; return show(); }                 // (one page: it follows the app in front itself)
    chrome.tabs.query({ currentWindow: true }, all => {
      const t = (all || []).find(x => x.active); if (chrome.runtime.lastError || !t) return;
      const ext = x => { try { return JSON.parse(x.vivExtData || "{}") || {}; } catch (e) { return {}; } };
      const site = x => ext(x).panelId == null && /^https?:/i.test(x.url || x.pendingUrl || "");   // (a page Claude works on)
      // 1.0.467: ONE CHAT PER DESKTOP. Claude's group holds every tab of the desktop (1.0.466), and Claude's page opened
      // for a tab of another tab's group shows only "secondary tab" (the popup looked blank): so every tab of a desktop
      // gets the chat its desktop already has
      const ws = ext(t).workspaceId ?? null;
      let id = site(t) ? t.id : null;
      if (id == null || !frames.has(id)) for (const [k, d] of frameDesk) if (frames.has(k) && d.win === t.windowId && d.ws === ws) { id = k; break; }
      // 1.0.484: the Launchpad desktop or Bento OS Settings in front (not a website): the popup was left empty. Now it is
      // the chat of a website of this desktop (the last one used), else of this window, else of the page in front itself
      if (id == null) {
        const last = list => list.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
        id = (last((all || []).filter(x => site(x) && (ext(x).workspaceId ?? null) === ws)) || last((all || []).filter(site)) || t).id;
      }
      if (!frameDesk.has(id)) frameDesk.set(id, { win: t.windowId, ws });
      activeTab = id; show();
    });
  }
  const frameDesk = new Map();                                        // chat's tab -> its desktop {win, ws}
  try { chrome.tabs.onRemoved.addListener(id => { frameDesk.delete(id); const f = frames.get(id); if (f) { frames.delete(id); f.remove(); if (activeTab === id) { activeTab = null; setActive(); } } }); } catch (e) {}
  // 1.0.451: a popup, not a window: no title bar or buttons, pinned to the widget - under it (above it when the tab bar is
  // at the bottom), its edges pull to size it (kept). The widget brings it out and puts it away; the chat goes on.
  const MIN_W = 260, MIN_H = 300, GAP = 8;   // 1.0.525: narrower allowed (was 320 x 360)
  const below = () => !document.getElementById("browser")?.classList.contains("tabs-bottom");
  const dockEdges = () => dock ? (dock.c[1] === "r" ? "w" : "e") + (dock.c[0] === "b" ? "n" : "s") : "";
  // 1.0.513: the line between the pinned chat and the pinned app next to it sets its height (end: kept)
  function setDockH(h, end) { if (!dock) return; dock.h = Math.round(h); place(); if (end) store.set(K.pre + "Dock", dock); }
  // 1.0.516: the bubble's glow is ONE inner glow round the bubble and its arrow (one outline, no seam): an SVG over the chat,
  // its edge and soft light drawn along that outline and kept inside it; the arrow's base is filled so no line crosses it
  const GO = 12;                                                       // (room above and below the bubble, for its arrow)
  function bubGlow(W, H, c, side) {                                    // 1.0.548: the arrow on any of its four sides
    const g = win?.querySelector(":scope > .vos-chat-glow"); if (!g) return;
    const r = 16, a = 9.5, h = 10.5, f = n => Math.round(n * 10) / 10, flat = side === "right" || side === "left", L = flat ? H : W, D = flat ? W : H, sw = side === "below" || side === "left" ? 1 : 0;
    // (u: along the arrow's edge, v: in from it)
    const p = side === "above" ? (u, v) => `${f(GO + u)} ${f(GO + H - v)}` : side === "right" ? (u, v) => `${f(GO + v)} ${f(GO + u)}` : side === "left" ? (u, v) => `${f(GO + W - v)} ${f(GO + u)}` : (u, v) => `${f(GO + u)} ${f(GO + v)}`;
    const arc = (u, v) => `A${r} ${r} 0 0 ${sw} ${p(u, v)}`, tip = `L${p(c - 2, 1.6 - a)}Q${p(c, -a)} ${p(c + 2, 1.6 - a)}L${p(c + h, 0)}`;
    const d = `M${p(r, 0)}L${p(c - h, 0)}${tip}L${p(L - r, 0)}${arc(L, r)}L${p(L, D - r)}${arc(L - r, D)}L${p(r, D)}${arc(0, D - r)}L${p(0, r)}${arc(r, 0)}Z`;
    g.setAttribute("width", W + 2 * GO); g.setAttribute("height", H + 2 * GO); g.setAttribute("viewBox", `0 0 ${W + 2 * GO} ${H + 2 * GO}`);
    for (const e of g.querySelectorAll("[data-d]")) e.setAttribute("d", d);
    g.querySelector(".g-fill").setAttribute("d", `M${p(c - h, 0)}${tip}Z`);
  }
  /* 1.0.548: OUT OF THE WIDGET IT WAS OPENED FROM (Claude / ChatGPT in the Organizer or on the desktop), not only the tab bar's icon:
     beside it, the arrow on it. Above it from a bottom bar, or where there is no room at its sides */
  let from = null, fromAt = null;
  const CARD = `:is(.lp-wk-ai-${K.key === "vosgpt" ? "gpt" : "claude"}, .lp-ai-h[data-ai="${K.key}"])`;   // (1.0.560: or its half of the widget with both)
  const inOrg = () => document.querySelector(`#browser[data-vos-org-ai~="${K.key}"] > .vos-org ${CARD}`);   // 1.0.549: its widget, where the tab bar has no icon of it
  const atRest = e => { const q = e.closest(".vos-org") && window.vosFloors?.at?.(e); return q ? new DOMRect(q.x, q.y, e.offsetWidth, e.offsetHeight) : e.getBoundingClientRect(); };   // (not mid-slide)
  function anchor(W) {                                                 // what it comes out of: { b: its box, side }
    const shown = !!from?.isConnected;
    if (shown) { const r = atRest(from); if (r.width) { fromAt = { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; const c = from.closest(".lp-wk-ai"); if (c) { const q = atRest(c); fromAt.card = { left: q.left, top: q.top, right: q.right, bottom: q.bottom }; fromAt.row = r.width < q.width * .6; } } }   // (1.0.560: one half of the widget with both: beside the whole widget, its arrow at that half)
    if (!from || !fromAt) return { b: widget()?.getBoundingClientRect(), side: below() ? "below" : "above" };
    const c = fromAt.card || fromAt, R = innerWidth - c.right, Lf = c.left, need = (W || 0) + GAP + 14, bar = from.closest(".vos-org")?.dataset.pos, up = c.top, dn = innerHeight - c.bottom;
    const side = bar === "c-b" ? "above" : bar === "c-t" ? "below" : fromAt.row && !bar && Math.max(up, dn) > 460 ? (dn >= up || dn > 620 ? "below" : "above") : Math.max(R, Lf) >= need ? (R >= Lf ? "right" : "left") : dn > up ? "below" : "above", flat = side === "right" || side === "left";
    const b = c === fromAt ? c : flat ? { ...fromAt, left: c.left, right: c.right, width: c.right - c.left } : { ...fromAt, top: c.top, bottom: c.bottom, height: c.bottom - c.top };
    return { b, side };
  }
  function putBy(W, h, gap) {                                          // put there at this width and height; returns the side and the arrow's place along it
    const { b, side } = anchor(W), flat = side === "right" || side === "left";
    const H = Math.max(200, Math.min(h, innerHeight - 16 - (b?.height && !flat ? (side === "below" ? b.bottom : innerHeight - b.top) + gap : 0)));
    win.style.width = W + "px"; win.style.height = H + "px"; win.dataset.side = side;
    if (flat) {
      const cy = b.top + b.height / 2, y = Math.min(Math.max(8, cy - H / 2), innerHeight - H - 8);
      win.style.top = y + "px"; win.style.bottom = ""; win.style.left = (side === "right" ? b.right + gap : b.left - gap - W) + "px";
      return { side, H, c: Math.min(Math.max(28, cy - y), H - 28) };
    }
    const cx = b?.width ? b.left + b.width / 2 : innerWidth - 24 - W / 2, x = Math.min(Math.max(8, cx - W / 2), innerWidth - W - 8);
    win.style.left = x + "px";
    if (!b?.width) { win.style.top = "56px"; win.style.bottom = ""; }
    else if (side === "below") { win.style.top = b.bottom + gap + "px"; win.style.bottom = ""; }
    else { win.style.top = "auto"; win.style.bottom = innerHeight - b.top + gap + "px"; }
    return { side, H, c: Math.min(Math.max(22, cx - x), W - 22) };
  }
  function place() {                                                   // stick to the widget (or stay where it was moved to)
    if (!win) return;
    if (bub()) {                                                       // 1.0.514: a bubble - always out of its icon, its own size
      window.vosPipDock?.reserve(K.key, null); win.dataset.dock = ""; win.removeAttribute("data-free");
      for (const g of win.querySelectorAll(":scope > .vos-chat-grip")) g.removeAttribute("data-off");
      const W = Math.min(bsize.w, innerWidth - 16), q = putBy(W, bsize.h, GAP + 6);
      win.style.setProperty("--vos-caret", q.c + "px");
      bubGlow(W, q.H, q.c, q.side);
      return;
    }
    if (big) {                                                         // 1.0.513: FULL SCREEN (green) - the desktop, beside the pinned apps
      window.vosPipDock?.reserve(K.key, null);                         // (its own corner first given back)
      const A = window.vosPipDock?.area() || { left: 8, top: 8, width: innerWidth - 16, height: innerHeight - 16 };
      win.dataset.dock = ""; win.setAttribute("data-free", "");
      for (const g of win.querySelectorAll(":scope > .vos-chat-grip")) g.removeAttribute("data-off");
      win.style.width = A.width + "px"; win.style.height = A.height + "px"; win.style.left = A.left + "px"; win.style.top = A.top + "px"; win.style.bottom = "";
      win.dataset.side = "below"; win.style.setProperty("--vos-caret", A.width / 2 + "px");
      return;
    }
    const de = dockEdges();
    win.dataset.dock = dock && !dock.drag ? dock.c : "";
    for (const g of win.querySelectorAll(":scope > .vos-chat-grip")) g.toggleAttribute("data-off", !!de && ![...g.dataset.edge].every(c => de.includes(c)));
    if (dock && !dock.drag) {
      const D = window.vosPipDock, s = D?.rect() || { left: 0, top: 0, width: innerWidth, height: innerHeight }, M = D?.margin || 12;
      const W = Math.round(Math.max(240, Math.min(s.width * 0.6, D?.sideW(dock.c[1]) || dock.w || D?.startW || 300)));
      const H = Math.round(Math.max(200, Math.min(s.height - 2 * M, dock.h || W * (size.h / Math.max(1, size.w)))));
      win.style.width = W + "px"; win.style.height = H + "px";
      win.style.left = (dock.c[1] === "r" ? s.left + s.width - M - W : s.left + M) + "px";
      win.style.top = (dock.c[0] === "b" ? s.top + s.height - M - H : s.top + M) + "px"; win.style.bottom = "";
      win.dataset.side = "below"; win.style.setProperty("--vos-caret", W / 2 + "px");
      if (!win.hasAttribute("data-min")) window.vosPipDock?.reserve(K.key, { c: dock.c, h: H, w: W, set: setDockH });
      return;
    }
    window.vosPipDock?.reserve(K.key, null);
    win.toggleAttribute("data-free", !!at);
    if (at) {
      const W = Math.min(size.w, innerWidth - 16), H = Math.max(200, Math.min(size.h, innerHeight - 16));
      win.style.width = W + "px"; win.style.height = H + "px";
      win.style.left = Math.min(Math.max(8, at.x), innerWidth - W - 8) + "px";
      win.style.top = Math.min(Math.max(8, at.y), innerHeight - H - 8) + "px"; win.style.bottom = "";
      win.dataset.side = "below"; win.style.setProperty("--vos-caret", W / 2 + "px");
      return;
    }
    win.style.setProperty("--vos-caret", putBy(Math.min(size.w, innerWidth - 16), size.h, GAP).c + "px");
  }
  // 1.0.454: its edges and corners size it as any window's do (the edge you pull moves, the other stays); sized, it stays
  // where it is (not pinned to the widget any more - double-click the bar on top to pin it back)
  // 1.0.513: A PRESS IS FOLLOWED ON THE WHOLE WINDOW (a shield over the pages) AND ALWAYS ENDS - let go anywhere, the
  // button seen up on a move, Vivaldi left: 1.0.508 followed it on the handle alone, lost it sometimes, and the chat stayed stuck
  let dragEnd = null;
  function track(pid, mv, end, cur) {
    dragEnd?.();
    const sh = document.createElement("div"); sh.className = "ft-shield"; if (cur) sh.style.cursor = cur; document.body.appendChild(sh);
    let done = false;
    const fin = (e, ok) => { if (done) return; done = true; dragEnd = null;
      removeEventListener("pointermove", m, true); removeEventListener("pointerup", u, true); removeEventListener("pointercancel", c, true); removeEventListener("blur", bl);
      sh.remove(); try { end(e, ok); } catch (x) {} };
    const m = e => { if (e.pointerId !== pid) return; if (e.pointerType !== "touch" && e.pointerType !== "pen" && e.buttons === 0) return fin(e, true); mv(e); };
    const u = e => { if (e.pointerId === pid) fin(e, true); };
    const c = e => { if (e.pointerId === pid) fin(e, false); };
    const bl = () => fin({ type: "pointercancel", clientX: 0, clientY: 0 }, false);
    addEventListener("pointermove", m, true); addEventListener("pointerup", u, true); addEventListener("pointercancel", c, true); addEventListener("blur", bl);
    dragEnd = () => fin({ type: "pointercancel", clientX: 0, clientY: 0 }, false);
  }
  const grow = (ev, edge) => {
    if (ev.button !== 0) return; ev.preventDefault(); ev.stopPropagation();
    if (big) { big = null; win.removeAttribute("data-big"); grnMark(); }   // (full screen, sized: a popup of that size)
    if (dock && !bub() && (edge === "n" || edge === "s") && window.vosPipDock?.line(K.key, ev)) return;   // 1.0.513: pinned, its inner edge on a pinned app: the line between them
    const pid = ev.pointerId, x0 = ev.clientX, y0 = ev.clientY, r0 = win.getBoundingClientRect();
    win.setAttribute("data-sizing", "");
    const mv = e => {
      const dx = e.clientX - x0, dy = e.clientY - y0; let { left: x, top: y, width: w, height: hh } = r0;
      if (bub()) {                                                    // 1.0.514: a bubble grows / shrinks round its arrow
        const flat = win.dataset.side === "right" || win.dataset.side === "left", W = r0.width + (edge.includes("e") ? dx : edge.includes("w") ? -dx : 0) * (flat ? 1 : 2), H = r0.height + (edge.includes("s") ? dy : edge.includes("n") ? -dy : 0) * (flat ? 2 : 1);
        bsize = { w: Math.round(Math.max(MIN_W, Math.min(innerWidth - 16, W))), h: Math.round(Math.max(MIN_H, Math.min(innerHeight - 16, H))) }; place(); return; }
      if (dock) {                                                     // pinned: its inner edges, as a pinned app's (the side's width)
        if (edge.includes("w")) w = r0.width - dx; if (edge.includes("e")) w = r0.width + dx;
        if (edge.includes("n")) hh = r0.height - dy; if (edge.includes("s")) hh = r0.height + dy;
        dock.w = Math.round(Math.max(240, Math.min(innerWidth * 0.6, w))); dock.h = Math.round(Math.max(200, Math.min(innerHeight - 24, hh)));
        window.vosPipDock?.setSideW(dock.c[1], dock.w); place(); return; }
      if (edge.includes("w")) { w = Math.max(MIN_W, r0.width - dx); x = r0.right - w; }
      if (edge.includes("e")) w = Math.max(MIN_W, r0.width + dx);
      if (edge.includes("n")) { hh = Math.max(MIN_H, r0.height - dy); y = r0.bottom - hh; }
      if (edge.includes("s")) hh = Math.max(MIN_H, r0.height + dy);
      x = Math.max(8, x); y = Math.max(8, y); w = Math.min(w, innerWidth - 8 - x); hh = Math.min(hh, innerHeight - 8 - y);
      at = { x: Math.round(x), y: Math.round(y) }; size = { w: Math.round(w), h: Math.round(hh) }; place(); };
    const up = () => { win?.removeAttribute("data-sizing"); if (!win) return; if (bub()) return store.set(K.pre + "BubSize", bsize); if (dock) return store.set(K.pre + "Dock", dock); size = { w: win.offsetWidth, h: win.offsetHeight }; store.set(K.pre + "Size", size); if (at) store.set(K.pre + "At", at); };
    track(pid, mv, up, getComputedStyle(ev.currentTarget).cursor);
  };
  let ctlT = 0, big = null;
  const controls = on => { if (!win) return; clearTimeout(ctlT); win.toggleAttribute("data-ctl", on); if (on) ctlLater(4000); };   // 1.0.460: as a split pane's buttons
  const ctlLater = ms => { clearTimeout(ctlT); ctlT = setTimeout(() => controls(false), ms); };
  addEventListener("pointerdown", e => { if (win?.hasAttribute("data-ctl") && !e.target.closest?.(".vos-chat-lights, .vos-chat-handle")) controls(false); }, true);
  const yelTitle = () => "Put it away in the " + K.name + " widget - hold: " + (dock ? "unpin it" : "pin it, as a pinned app");
  const yelMark = () => { const y = win?.querySelector('.vos-chat-lights > [data-l="yellow"]'); if (y) y.title = yelTitle(); };
  const grnMark = () => { const g = win?.querySelector('.vos-chat-lights > [data-l="green"]'); if (g) g.title = big ? "Back to its size" : "Full screen"; };
  function build() {
    win = document.createElement("div"); win.className = "vos-chatwin vos-vars"; win.tabIndex = -1; win.setAttribute("data-ai", K.key); win.dataset.mode = mode;   // 1.0.504: its inner glow (Claude orange, ChatGPT blue)
    const box = document.createElement("div"); box.className = "vos-chat-box";
    body = document.createElement("div"); body.className = "vos-chat-body";
    box.append(body); win.appendChild(box);
    { const id = "vos-glow-" + K.key, NS = "http://www.w3.org/2000/svg", g = document.createElementNS(NS, "svg"); g.setAttribute("class", "vos-chat-glow"); g.setAttribute("aria-hidden", "true");
      g.innerHTML = `<defs><clipPath id="${id}-c"><path data-d=""/></clipPath><filter id="${id}-s" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="8"/></filter>`
        + `<filter id="${id}-w" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="22"/></filter></defs><path class="g-fill"/>`
        + `<g class="g-on" clip-path="url(#${id}-c)"><path data-d="" class="g-wide" filter="url(#${id}-w)"/><path data-d="" class="g-soft" filter="url(#${id}-s)"/><path data-d="" class="g-edge"/></g>`;
      win.appendChild(g); }   // 1.0.516: the bubble's one glow (bubGlow)
    // 1.0.453: its handle (the bar on top) moves it anywhere; double-click: back by the widget. 1.0.454: a click (no drag)
    // shows the window buttons: red closes the chat, yellow puts it away in the widget, green makes it bigger (and back)
    const hd = document.createElement("div"); hd.className = "vos-chat-handle"; hd.title = "Drag to move";
    hd.addEventListener("pointerdown", ev => {
      if (ev.button !== 0) return; ev.preventDefault(); ev.stopPropagation();
      const r = win.getBoundingClientRect(), pid = ev.pointerId, x0 = ev.clientX, y0 = ev.clientY;
      let dx = ev.clientX - r.left, dy = ev.clientY - r.top, moved = false, edgeTo = null;
      const D = () => window.vosPipDock;
      const mv = e => { if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 4) return;
        if (!moved) { moved = true; win.setAttribute("data-sizing", "");
          if (bub()) { setLoose(true); dock = null; big = null; size = { w: Math.round(r.width), h: Math.round(r.height) }; }   // 1.0.516: a bubble, dragged: the floating popup, at the bubble's size
          if (big) { size = big.size; big = null; win.removeAttribute("data-big"); grnMark(); dx = dx / r.width * Math.min(size.w, innerWidth - 16); dy = Math.min(dy, 40); }   // 1.0.513: full screen, dragged: its own size again, under the pointer
          if (dock) { dock.drag = { gx: dx / r.width, gy: dy / r.height, pw: r.width, ph: r.height }; D()?.reserve(K.key, null); } }
        if (dock?.drag) {                                              // 1.0.508: PINNED, DRAGGED - as a pinned app: at a side (its outer 20%) its
          const S = D()?.rect() || { left: 0, top: 0, width: innerWidth, height: innerHeight };   // pinned size and the line where it
          const f = (e.clientX - S.left) / S.width, side = f <= 0.2 ? "l" : f >= 0.8 ? "r" : null, g = dock.drag;   // will sit; in the middle (60%)
          const W = side ? (D()?.sideW(side) || g.pw) : Math.min(size.w, innerWidth - 16), H = side ? g.ph : Math.min(size.h, innerHeight - 16);   // its popup again
          g.to = side ? (e.clientY - S.top < S.height / 2 ? "t" : "b") + side : null;
          win.style.width = W + "px"; win.style.height = H + "px";
          win.style.left = Math.round(e.clientX - g.gx * W) + "px"; win.style.top = Math.round(e.clientY - g.gy * H) + "px";
          win.toggleAttribute("data-unpin", !side); D()?.slot(g.to, W);
          return; }
        at = { x: Math.round(e.clientX - dx), y: Math.round(e.clientY - dy) }; place();
        // 1.0.513: AS A WINDOW - brought to a side of the desktop, the line shows where it will be pinned; let go there: pinned
        const to = D()?.edge(e.clientX, e.clientY) || null;
        if (to !== edgeTo) { edgeTo = to; D()?.slot(to, D()?.sideW(to?.[1]) || D()?.startW || 300); win.toggleAttribute("data-topin", !!to); } };
      const end = (e, ok) => {
        win?.removeAttribute("data-sizing"); if (!win) return;
        if (edgeTo) { D()?.slot(null); win.removeAttribute("data-topin"); }
        if (moved && dock?.drag) { const r0 = win.getBoundingClientRect(), to = dock.drag.to; D()?.slot(null); win.removeAttribute("data-unpin");
          if (!to || !ok) {                                            // let go in the middle: not pinned any more - a popup, where it is
            if (!ok) { delete dock.drag; place(); return; }
            dock = null; store.set(K.pre + "Dock", null); at = { x: Math.round(r0.left), y: Math.round(r0.top) }; store.set(K.pre + "At", at);
            yelMark(); place(); return; }
          dock.c = to; delete dock.drag; store.set(K.pre + "Dock", dock); store.set(K.pre + "DockAt", to); place(); glide(r0); return; }
        if (moved && edgeTo && ok) {                                   // 1.0.513: let go at a side: pinned in that corner
          const r0 = win.getBoundingClientRect(); if (at) store.set(K.pre + "At", at);
          dock = { c: edgeTo, w: null, h: null }; store.set(K.pre + "Dock", dock); store.set(K.pre + "DockAt", edgeTo); yelMark(); place(); glide(r0); return; }
        if (moved) { if (at) store.set(K.pre + "At", at); } else if (ok && e.type === "pointerup") controls(!win.hasAttribute("data-ctl")); };
      track(pid, mv, end);
    });
    hd.addEventListener("dblclick", ev => { ev.stopPropagation(); if (big) return win.querySelector('.vos-chat-lights > [data-l="green"]')?.click(); if (dock) return pinOut(); at = null; store.set(K.pre + "At", null); place(); });
    win.appendChild(hd);
    const lights = document.createElement("div"); lights.className = "vos-chat-lights";
    lights.innerHTML = '<button type="button" data-l="red" title="Close the chat"></button><button type="button" data-l="yellow" title="' + yelTitle() + '"></button><button type="button" data-l="green" title="Full screen"></button><button type="button" data-l="gray"></button>';
    const [lRed, lYel, lGrn, lGry] = lights.children;
    lGry.title = grayTitle(); lGry.toggleAttribute("data-small", zoom !== 1); lGry.dataset.look = lookNow();
    let grayT = 0, grayHeld = false;
    lGry.addEventListener("pointerdown", ev => { if (ev.button !== 0) return; grayHeld = false; clearTimeout(grayT); grayT = setTimeout(() => { grayHeld = true; setChatZoom(nextZoom()); }, window.vosBtnHold || 450); });
    for (const t of ["pointerup", "pointercancel", "pointerleave"]) lGry.addEventListener(t, () => clearTimeout(grayT));
    lGry.addEventListener("click", ev => { ev.stopPropagation(); if (grayHeld) { grayHeld = false; return; } K.look ? setChatLook() : setChatZoom(nextZoom()); });
    lRed.addEventListener("click", ev => { ev.stopPropagation(); close(); });
    let yelT = 0, yelHeld = false;                                    // 1.0.504: held: pinned as an app
    lYel.addEventListener("pointerdown", ev => { if (ev.button !== 0) return; yelHeld = false; clearTimeout(yelT); yelT = setTimeout(() => { yelHeld = true; controls(false); pinOut(); }, window.vosBtnHold || 450); });
    for (const t of ["pointerup", "pointercancel", "pointerleave"]) lYel.addEventListener(t, () => clearTimeout(yelT));
    lYel.addEventListener("click", ev => { ev.stopPropagation(); if (yelHeld) { yelHeld = false; return; } controls(false); minimize(); });
    // 1.0.513: FULL SCREEN AGAIN - the desktop beside the pinned apps (as an app's green); again: back where it was - pinned in
    // its corner, or the popup at its size and place
    lGrn.addEventListener("click", ev => { ev.stopPropagation(); const r0 = win.getBoundingClientRect();
      if (bub()) { setLoose(true); dock = null; size = { w: Math.round(r0.width), h: Math.round(r0.height) }; at = { x: Math.round(r0.left), y: Math.round(r0.top) }; }   // 1.0.516: from the bubble
      if (big) { const b = big; big = null; if (b.dock) dock = b.dock; else { size = b.size; at = b.at; } }
      else { big = { size: { ...size }, at: at && { ...at }, dock }; dock = null; }
      win.toggleAttribute("data-big", !!big); grnMark(); yelMark(); place(); glide(r0); });
    win.appendChild(lights);
    lights.addEventListener("pointerenter", () => clearTimeout(ctlT));
    lights.addEventListener("pointerleave", e => { if (win?.hasAttribute("data-ctl")) ctlLater(e.pointerType === "mouse" ? 900 : 4000); });
    // 1.0.453: the Chrome Web Store Claude (not Claude for Vivaldi) can't open or use tabs in Vivaldi: say so, and how
    const note = document.createElement("div"); note.className = "vos-chat-note";
    note.innerHTML = '<span>Claude can\'t use your tabs yet.</span><button type="button">Set Up</button>';
    note.querySelector("button").addEventListener("click", ev => { ev.stopPropagation(); minimize(); if (window.vosClaudeSetup) window.vosClaudeSetup(); else setTimeout(() => window.vosSettings?.(), 200); });   // 1.0.454: in one go
    if (K.storeNote) box.prepend(note);
    // 1.0.454: every edge and corner sizes it, as a window's
    for (const k of ["n", "s", "e", "w", "ne", "nw", "se", "sw"]) {
      const g = document.createElement("div"); g.className = "vos-chat-grip"; g.dataset.edge = k;
      g.addEventListener("pointerdown", ev => grow(ev, k));
      g.addEventListener("dblclick", ev => { ev.stopPropagation(); size = { w: 400, h: 600 }; store.set(K.pre + "Size", size); place(); });
      win.appendChild(g);
    }
    for (const t of ["pointerdown", "mousedown", "click", "contextmenu", "wheel"]) win.addEventListener(t, ev => ev.stopPropagation());
    (document.getElementById("browser") || document.body).appendChild(win);
    try { new ResizeObserver(() => { if (win && bub() && !win.hasAttribute("data-min")) bubGlow(win.offsetWidth, win.offsetHeight, parseFloat(win.style.getPropertyValue("--vos-caret")) || win.offsetWidth / 2, win.dataset.side || "below"); }).observe(win); } catch (e) {}
    place();
  }
  addEventListener("resize", () => { if (win && !win.hasAttribute("data-min")) place(); });
  // 1.0.514: BUBBLE - a click outside it (anywhere in Vivaldi, a page too) puts it back into its icon; its icon does that itself
  const outside = t => win && bub() && !win.hasAttribute("data-min") && !dragEnd && !win.contains(t) && !t?.closest?.(".vos-chain-" + K.key + ", " + CARD + ", #vos-ai-say, .vos-setwin, .lp-set");
  addEventListener("pointerdown", e => { if (outside(e.target)) minimize(); }, true);
  /* 1.0.560: in a page, only a real click (the page's click file tells) - the keyboard focus goes to pages by itself too (a window
     pointed at, another tab, a page that takes it): that closed the chat. Vivaldi's own pages run no click file: there the focus counts,
     when the pointer is on them and nothing else moved it */
  chrome.runtime?.onMessage?.addListener((m, s) => { if (!m || m.vosClick !== 1 || s?.id !== chrome.runtime.id || !s.tab) return;
    const pg = document.querySelector(`#webpage-stack .webpageview[data-id="${s.tab.id}"]`); if (pg && outside(pg)) minimize(); });
  addEventListener("focusin", e => { const t = e.target; if (t?.tagName !== "WEBVIEW" || /^(https?|file|about|data):/i.test(t.getAttribute("src") || "about:") || !t.matches(":hover") || Date.now() - (window.__vosHoverFocusAt || 0) < 900 || Date.now() - tabAt < 900) return; if (outside(t)) minimize(); }, true);
  let tabAt = 0; try { chrome.tabs.onActivated.addListener(() => { tabAt = Date.now(); }); } catch (e) {}
  const motion = (show) => {
    const sd = win.dataset.side || "below", o = sd === "right" ? "0 var(--vos-caret)" : sd === "left" ? "100% var(--vos-caret)" : `var(--vos-caret) ${sd === "below" ? "0" : "100%"}`;
    // 1.0.489: out of its tab bar icon and back into it (the icon's centre, shrunk to the icon's size)
    const ic = anchor(win.offsetWidth).b, r = win.getBoundingClientRect();
    const gone = ic && ic.width && r.width
      ? `translate(${Math.round(ic.left + ic.width / 2 - (r.left + r.width / 2))}px, ${Math.round(ic.top + ic.height / 2 - (r.top + r.height / 2))}px) scale(${Math.max(0.04, ic.width / r.width).toFixed(3)})`
      : "scale(0.92)";
    const go = ic && ic.width ? "50% 50%" : o;
    if (bub()) {                                                       // 1.0.519: a bubble grows out of its arrow's tip and goes back into it
      const c = (parseFloat(getComputedStyle(win).getPropertyValue("--vos-caret")) || r.width / 2) + "px", tip = sd === "right" ? `-10px ${c}` : sd === "left" ? `calc(100% + 10px) ${c}` : `${c} ${sd === "below" ? "-10px" : "calc(100% + 10px)"}`;
      return win.animate(show ? [{ opacity: 0, transformOrigin: tip, transform: "scale(0.08)" }, { opacity: 1, transformOrigin: tip, transform: "scale(1.012)", offset: 0.7 }, { opacity: 1, transformOrigin: tip, transform: "none" }]
        : [{ opacity: 1, transformOrigin: tip, transform: "none" }, { opacity: 1, transformOrigin: tip, transform: "scale(0.5)", offset: 0.55 }, { opacity: 0, transformOrigin: tip, transform: "scale(0.06)" }],
        { duration: show ? 300 : 230, easing: show ? "cubic-bezier(0.2, 0.9, 0.3, 1)" : "cubic-bezier(0.4, 0, 0.6, 1)", fill: show ? "none" : "forwards" });
    }
    return win.animate(show ? [{ opacity: 0, transformOrigin: go, transform: gone }, { opacity: 1, transformOrigin: go, transform: "none" }]
      : [{ opacity: 1, transformOrigin: go, transform: "none" }, { opacity: 1, transformOrigin: go, transform: "scale(0.6)", offset: 0.4 }, { opacity: 0, transformOrigin: go, transform: gone }],   // 1.0.519: smooth all the way into the icon, fading only at the end
      { duration: show ? 260 : 260, easing: show ? "cubic-bezier(0.2, 0.9, 0.3, 1)" : "cubic-bezier(0.4, 0, 0.6, 1)", fill: show ? "none" : "forwards" });
  };
  async function open(el) {
    const was = from; from = el?.closest?.(".lp-ai-h, .lp-wcard") || inOrg(); if (from !== was) fromAt = null; if (from && !el) from.scrollIntoView({ block: "nearest", inline: "nearest" });   // (from a widget, or its tab bar icon)
    if (!(await installed())) { window.vosSettings?.(); return; }       // (not there yet: Settings > Claude says how)
    for (const k of ["vosClaudeChat", "vosGptChat"]) if (k !== K.api && window[k]?.isOpen?.()) window[k].minimize();   // 1.0.476: one chat popup at a time (they open in the same place)
    if (!win) build();
    { const p = document.getElementById("vos-ai-say"); if (p?.dataset.ai === K.key) p.removeAttribute("data-on"); }   // 1.0.514: the full bubble now
    win.removeAttribute("data-min"); win.removeAttribute("data-going"); win.toggleAttribute("data-from", !!from?.closest(".vos-org")); if (from?.closest(".vos-org[data-hide]")) window.vosFloors?.peek?.(900); place();
    setActive(); mark(); checkKind();
    // 1.0.525: the arrow appears WITH the popup: no colour fade of its own while it opens (its colour, read from the chat page, is
    // put on at once, not dissolved in after the popup is already there)
    win.setAttribute("data-opening", ""); clearTimeout(win.__openT); win.__openT = setTimeout(() => win?.removeAttribute("data-opening"), 1300);
    motion(true); bubLook();
    win.removeAttribute("data-glow"); void win.offsetWidth; win.setAttribute("data-glow", ""); clearTimeout(win.__glowT); win.__glowT = setTimeout(() => win?.removeAttribute("data-glow"), 2400);   // 1.0.506: bright once, then calm (it stays)
    win.focus({ preventScroll: true });
  }
  function minimize() {                                               // into the widget: the chat goes on
    if (!win || win.hasAttribute("data-min")) return;
    const a = motion(false);
    a.onfinish = () => { win?.setAttribute("data-min", ""); a.cancel(); mark(); if (from) window.vosFloors?.settle?.(); window.vosPipDock?.reserve(K.key, null);   // (pinned: the pinned apps take its room back)
      if (loose && win) { setLoose(false); big = null; win.removeAttribute("data-big"); } };   // 1.0.516: the popup taken out of the bubble: a bubble again
    win.setAttribute("data-going", ""); setTimeout(() => win?.removeAttribute("data-going"), 250); mark();
  }
  function checkKind() {                                              // Claude for Vivaldi (has Bento OS's tab fix) or the store one
    if (!K.storeNote) return;
    try { chrome.management.get(CID, x => { void chrome.runtime.lastError; win?.toggleAttribute("data-store", !!x && x.installType !== "development"); }); } catch (e) {}
  }
  try {                                                               // Claude turned off / on, removed, added: its pages start again
    const again = id => { if ((id?.id || id) !== CID || !win) return; for (const f of frames.values()) f.remove(); frames.clear(); checkKind(); if (!win.hasAttribute("data-min")) setTimeout(show, 600); };
    for (const ev of ["onInstalled", "onUninstalled", "onEnabled", "onDisabled"]) chrome.management[ev]?.addListener(again);
  } catch (e) {}
  // 1.0.506: PINNED, STILL A POPUP - the yellow button held: docked in a corner at a pinned app's size (1.0.504 made it a tab:
  // an app - no); held again (or the bar double-clicked): back by its widget. The widget still puts it away and brings it back
  const glide = r0 => { if (!win || !r0?.width) return; const r1 = win.getBoundingClientRect(); if (!r1.width) return;
    win.animate([{ transformOrigin: "0 0", transform: `translate(${r0.left - r1.left}px, ${r0.top - r1.top}px) scale(${r0.width / r1.width}, ${r0.height / r1.height})` }, { transformOrigin: "0 0", transform: "none" }],
      { duration: 300, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" }); };
  addEventListener("vos-pins", () => { if (!dock || window.vosPins?.get("on") !== false) return; if (win) pinOut(); else { dock = null; store.set(K.pre + "Dock", null); } });   // 1.0.560: no pinning: a pinned chat is a popup again
  async function pinOut() {
    if (!win || !dock && window.vosPins?.get("on") === false) return false;
    const r0 = win.getBoundingClientRect();
    if (bub()) { setLoose(true); dock = null; }                         // 1.0.516: a bubble, pinned: as the popup is
    if (dock) { dock = null; store.set(K.pre + "Dock", null); }
    else { big = null; win.removeAttribute("data-big"); dock = { c: (await store.get(K.pre + "DockAt")) || "br", w: null, h: null }; store.set(K.pre + "Dock", dock); store.set(K.pre + "DockAt", dock.c); }
    const y = win.querySelector('.vos-chat-lights > [data-l="yellow"]'); if (y) y.title = yelTitle();
    place(); glide(r0);
    return !!dock;
  }
  function close() {
    if (!win) return;
    dragEnd?.(); big = null; loose = false;                         // (1.0.516: next time a bubble again)
    if (dock) { dock = null; store.set(K.pre + "Dock", null); }        // (closed: not pinned any more)
    window.vosPipDock?.reserve(K.key, null);
    const w = win, shown = !w.hasAttribute("data-min");
    let a = null; if (shown) try { w.setAttribute("data-going", ""); a = motion(false); } catch (e) {}   // 1.0.519: red goes back into its icon too, not a cut
    win = null; body = null; frames.clear(); mark();
    w.removeAttribute("data-from"); if (from) window.vosFloors?.settle?.();
    if (a) { a.onfinish = () => w.remove(); setTimeout(() => w.isConnected && w.remove(), 600); } else w.remove();
  }
  window[K.api] = {
    async toggle(el) {                                                // the widget: out of it, back into it
      if (!win || win.hasAttribute("data-min")) open(el); else minimize();
    },
    open, minimize, close, mark, pinOut, pinned: () => !!dock, look: () => lookNow(), isOpen: () => !!win && !win.hasAttribute("data-min"),
  };
  /* 1.0.490: a full-screen app covers the chat popup - it goes into its icon, and comes back out when you leave the app
     (opened from the icon while there, it stays over the app) */
  (function fullCover() {
    const b = document.getElementById("browser");
    if (!b) return setTimeout(fullCover, 500);
    let auto = false, was = false, t = 0;
    const full = () => b.hasAttribute("data-ft-maxpage") || b.hasAttribute("data-vos-fullsplit");
    const check = () => {
      const now = full();                                               // (1.0.560: the Launchpad opened and closed over it changes nothing)
      if (now === was) return; was = now;
      if (now) { if (win && !win.hasAttribute("data-min") && !dock) { auto = true; minimize(); } }   // 1.0.513: pinned, it stays beside it
      else if (auto) { auto = false; if (win && win.hasAttribute("data-min")) open(from); }
    };
    new MutationObserver(() => { clearTimeout(t); t = setTimeout(check, 250); }).observe(b, { attributes: true, attributeFilter: ["data-ft-maxpage", "data-vos-fullsplit"] });
    was = full();
  })();
  chrome.tabs.onActivated.addListener(() => { if (win) setActive(); });
  chrome.windows.onFocusChanged.addListener(() => { if (win) setActive(); });
  chrome.tabs.onRemoved.addListener(tab => { const f = frames.get(tab); if (f) { f.remove(); frames.delete(tab); } });
  // once: the widget in the tab bar when Claude for Vivaldi is there (taken off later, it stays off)
  setTimeout(async function claudeWidgetOnce() {
    if (await store.get(K.once)) return;
    if (!window.vosTabbarWidgets) return setTimeout(claudeWidgetOnce, 3000);
    if (!(await installed())) return;
    try { if (await window.vosTabbarWidgets.set(K.wkey, true)) store.set(K.once, true); } catch (e) {}
  }, 9000);
}
vosChatPopup({ id: "fcoeoabgfenejglbffodgkkbkcdhcgfn", page: "sidepanel.html", key: "vosclaude", api: "vosClaudeChat", pre: "vosChat", name: "Claude",
  perTab: true, desks: true, storeNote: true, look: true, once: "vosClaudeWidget1", wkey: "claude" });
// 1.0.477: ChatGPT's logo, solid - made at run time from the ChatGPT extension's own icon (a dark knot on a white disc):
// its dark band becomes the shape (a mask in --vos-gpt-logo), so the widget and Settings show the logo, not its outline
function vosGptLogo() {
  const ID = "hehggadaopoacecdllhhajmbjkdcmajg", br = document.getElementById("browser");
  if (!br) return setTimeout(vosGptLogo, 1000);
  chrome.management.get(ID, x => {
    void chrome.runtime.lastError; if (!x) return;
    const im = new Image(); im.onload = () => { try {
      const n = 96, c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d");
      g.drawImage(im, 0, 0, n, n); const d = g.getImageData(0, 0, n, n), p = d.data;
      for (let i = 0; i < p.length; i += 4) {
        const lum = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
        const a = Math.round(p[i + 3] * Math.min(1, Math.max(0, (215 - lum) / 150)));   // dark: the logo; white disc / clear: nothing
        p[i] = p[i + 1] = p[i + 2] = 0; p[i + 3] = a;
      }
      g.putImageData(d, 0, 0);
      // cropped to the knot (its normal weight: 1.0.478 took out 1.0.477's bolder band)
      let x0 = n, y0 = n, x1 = 0, y1 = 0;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (p[(y * n + x) * 4 + 3] > 60) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      if (x1 <= x0) return;
      const w = Math.max(x1 - x0, y1 - y0) + 1, pad = 1, o = document.createElement("canvas"); o.width = o.height = w + 2 * pad;
      const og = o.getContext("2d"), cx = x0 - pad + (w - (x1 - x0 + 1)) / -2, cy = y0 - pad + (w - (y1 - y0 + 1)) / -2;
      og.drawImage(c, -cx, -cy);
      br.style.setProperty("--vos-gpt-logo", `url("${o.toDataURL("image/png")}")`); br.setAttribute("data-gpt-logo", "");
    } catch (e) {} };
    im.src = `chrome://extension-icon/${ID}/128/1`;
  });
}
vosGptLogo();
try { chrome.management.onInstalled.addListener(x => { if (x?.id === "hehggadaopoacecdllhhajmbjkdcmajg") vosGptLogo(); }); } catch (e) {}
// 1.0.476: ChatGPT (OpenAI's extension, from the Chrome Web Store): its side panel page in the same popup
vosChatPopup({ id: "hehggadaopoacecdllhhajmbjkdcmajg", page: "codex-work-sidepanel.html", key: "vosgpt", api: "vosGptChat", pre: "vosGptChat", name: "ChatGPT",
  perTab: false, desks: false, storeNote: false, look: true, lookPage: true, once: "vosGptWidget1", wkey: "chatgpt" });

});
