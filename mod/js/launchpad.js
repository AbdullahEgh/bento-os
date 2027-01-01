/* 1.0.386: NOT IN A POPUP WINDOW - a site's own popup window (an email opened, a sign-in) stays a plain Vivaldi window:
   none of the mod runs there, and its look (the CSS mods) is switched off there, so its page is square and whole */
(function (vosRun) {
  const go = () => {
    const b = document.getElementById("browser"); if (!b) return setTimeout(go, 30);
    if (b.classList.contains("popup")) { document.querySelectorAll('link[href*="css-mods"]').forEach(l => { l.disabled = true; }); return; }
    if (b.classList.contains("is-settingspage")) return;   // 1.0.614: Vivaldi's Settings in its own window: no desktop there (the Organizer covered its list of sections)
    if (window.__vosRan_lp) return; window.__vosRan_lp = 1;   // 1.0.425: loaded twice (an older install's all-in-one file left beside the separate ones): the second copy does nothing - two timers, a Bento click undone by its twin
    vosRun();
  };
  go();
})(function () {
/* ==========================================================================
   Vivaldi as an OS — Launchpad (the + button)
   The Bookmark Bar as a Launchpad, like macOS. The + button in the tab bar
   opens and closes it (instead of a new tab); Home shows the desktop.
     • type            search every bookmark in it, folders included - it is
                       an address bar too: an address opens the site, other
                       words search the web ("Search the web" tile, or Enter
                       when no bookmark matches)
     • a site          opens it - or goes to its window if one is open
                       (Cmd/Ctrl-click: always a new one)
     • a folder        shows its first nine icons; click: it opens as a card
                       in the middle (click its name to rename it); folders
                       inside open in the same card (‹ goes back)
     • drag an icon    the others make room: drop to put it there
       hold it on another site         they become a new folder
       hold it on a folder             it goes into the folder
       drag it out of an open folder   it goes back to the Launchpad
                                       (an emptied folder disappears)
     • right-click     Open, Open in New Window, Edit… (name and address,
                       like the bookmark's properties), Copy Address, Delete;
                       a folder: Open, Rename…, Delete Folder (asks first)
     • Esc, a click on the empty space, or Home again   closes it
     • Folder          (editing mode, top left) Bookmarks, a manager in columns
                       like the Finder: every folder and bookmark, new, rename,
                       edit the address, delete, drag to move - and Show in
                       Launchpad picks the folder the Launchpad shows (saved)
     • Websites        (editing mode) open tabs and recent sites, ⊕ adds one;
                       the suggestions while typing have a ⊕ too (on hover)
     • typing          a suggestion list like the address bar: open tabs,
                       bookmarks, history, the address, a web search (↑ ↓ ⏎)
     • long-press      iOS editing mode: the icons jiggle, ⊖ deletes; the
                       edges show Folder (left) and Widgets / Done (right)
     • widgets         Clock (numbers or pills), Calendar (month), Timer -
                       small or medium, added from Widgets in editing mode;
                       drag one to put it anywhere among the icons
   While it is open the windows under it take no clicks, hovers or keys.
   The desktop: with no windows on it, the same Launchpad lives on the wallpaper
   (no blur); with windows, only the wallpaper. Right-click the empty space:
   Edit Home Screen, Change Wallpaper (the current theme's background image).
   Every change is saved in the bookmarks. Light or dark with the system.
   Styling: css/09-launchpad.css
   ========================================================================== */
(() => {
  "use strict";
  if (typeof chrome === "undefined" || !chrome.bookmarks) return;

  const BAR_FALLBACK = "1";                         // Chromium's bookmarks bar, if no folder is marked
  const HOLD = 380;                                 // ms to hold over an icon before it makes a folder
  const icon = url => `chrome://favicon2/?size=64&scaleFactor=2x&pageUrl=${encodeURIComponent(url)}&allowGoogleServerFallback=0`;
  const mini = url => `chrome://favicon2/?size=16&scaleFactor=2x&pageUrl=${encodeURIComponent(url)}&allowGoogleServerFallback=0`;
  /* YOUR OWN ICON for a bookmark: an image you choose (right-click > Change Icon..., in the Launchpad or the bookmark
     manager - or a click on the big icon there), made a 128px square, kept on this computer by its address */
  const ICON_KEY = "vosIconsCustom";
  let customIcons = {};
  try { chrome.storage.local.get(ICON_KEY, o => { void chrome.runtime.lastError; customIcons = o?.[ICON_KEY] || {}; if (Object.keys(customIcons).length) setTimeout(() => { try { render(); } catch (e) {} }, 0); }); } catch (e) {}   // (1.0.403: none shown - the ones put aside marked out of date)
  /* LIGHT AND DARK: each app can have an icon for each look (customIcons: light, darkIcons: dark) - the one of the look in
     use is shown. Choosing one while the app has none: it is both (until you choose the other) */
  const DARK_KEY = "vosIconsDark";
  let darkIcons = {};
  try { chrome.storage.local.get(DARK_KEY, o => { void chrome.runtime.lastError; darkIcons = o?.[DARK_KEY] || {}; }); } catch (e) {}
  const looksDark = () => !!document.getElementById("browser")?.classList.contains("theme-dark");
  const ownIcon = (url, which) => {
    if (!url) return null;
    if (which) return (which === "dark" ? darkIcons : customIcons)[url] || null;
    return (looksDark() ? darkIcons[url] || customIcons[url] : customIcons[url] || darkIcons[url]) || null;
  };
  const iconsRedraw = () => {
    try { if (lp) render(); else staleAside(); } catch (e) {}
    try { if (lp?.card) { const f = findNode(lp.card.__folder.id); if (f) openFolder(f, lp.card.__trail, false, true); } } catch (e) {}   // an open folder: stays open, its icons new
  };
  /* 1.0.405 perf: icons loaded in a row (from Sync, the one-time trim) are saved and drawn ONCE after the last - each one
     wrote every icon to storage and built the whole grid again */
  let iconsFlushT = 0;
  const iconsFlush = () => { clearTimeout(iconsFlushT); iconsFlushT = 0; try { chrome.storage.local.set({ [ICON_KEY]: customIcons, [DARK_KEY]: darkIcons }, () => void chrome.runtime.lastError); } catch (e) {} iconsRedraw(); };
  function setIcon(url, data, which, quiet) {       // which: "light" / "dark" (none: light); no data: both cleared; quiet: one of a row
    if (!url) return;
    if (!data) { delete customIcons[url]; delete darkIcons[url]; }
    else {
      const mine = which === "dark" ? darkIcons : customIcons, other = which === "dark" ? customIcons : darkIcons;
      const both = !customIcons[url] && !darkIcons[url];             // none yet: this one is both
      mine[url] = data; if (both) other[url] = data;
    }
    if (quiet) { clearTimeout(iconsFlushT); iconsFlushT = setTimeout(iconsFlush, 600); return; }
    iconsFlush();
  }
  const moveIcon = (from, to) => {
    if (!from || !to || from === to || (!customIcons[from] && !darkIcons[from])) return;
    for (const m of [customIcons, darkIcons]) if (m[from]) { m[to] = m[from]; delete m[from]; }
    try { chrome.storage.local.set({ [ICON_KEY]: customIcons, [DARK_KEY]: darkIcons }, () => void chrome.runtime.lastError); } catch (e) {}
    iconsRedraw();
  };
  { let was = null;                                  // the look changed: each app shows its icon for it
    const look = () => { const d = looksDark(); if (was !== null && d !== was && Object.keys(darkIcons).length) iconsRedraw(); was = d; };
    addEventListener("vos-appearance", () => setTimeout(look, 200));
    (function watch() { const b = document.getElementById("browser"); if (!b) return setTimeout(watch, 500); look(); new MutationObserver(look).observe(b, { attributes: true, attributeFilter: ["class"] }); })(); }
  /* CHANGE ICON: icons from macOSicons.com, searched by the app's name (with your own free API key - kept on this
     computer only, never in Bento OS), or an image of your own. Searches are remembered - see macIcons (the free key has 50 a month) */
  const MI_KEY = "vosMacIconsKey", MI_CACHE = "vosMacIconsCache", MI_API = "https://api.macosicons.com/api/v1/search";
  const stGet = k => new Promise(r => { try { chrome.storage.local.get(k, o => { void chrome.runtime.lastError; r(o?.[k]); }); } catch (e) { r(undefined); } });
  const stSet = (k, v) => { try { chrome.storage.local.set({ [k]: v }, () => void chrome.runtime.lastError); } catch (e) {} };
  /* 1.0.526 - fewer API calls: the same search in other words ("Google  Calendar", "google-calendar") is one saved search;
     the same search twice at once is one call; saved searches kept (the 300 used last), never asked again; this month's
     calls counted, and once the key's limit is reached no call is made until next month */
  const MI_USE = "vosMacIconsUse", MI_MONTH = 50, MI_KEEP = 300, miBusy = new Map();
  const miKey = q => String(q || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const miMonth = () => new Date().toISOString().slice(0, 7);
  async function miUse() { const u = (await stGet(MI_USE)) || {}; return u.m === miMonth() ? u : { m: miMonth(), n: 0 }; }
  async function macIcons(q, info) {
    const key = miKey(q);
    if (!key) return [];
    const cache = (await stGet(MI_CACHE)) || {};
    if (cache[key]) { cache[key].t = Date.now(); stSet(MI_CACHE, cache); if (info) info.saved = true; return cache[key].hits; }   // (used again: kept longer)
    if (miBusy.has(key)) return miBusy.get(key);
    const run = (async () => {
      const api = await stGet(MI_KEY);
      if (!api) throw new Error("nokey");
      const use = await miUse();
      if (use.full && Date.now() - use.full < 6 * 3600e3) throw new Error("limit");   // (just refused: no call that can only fail - tried again after 6 hours, and next month)
      const r = await fetch(MI_API, { method: "POST", headers: { "Content-Type": "application/json", "x-api-key": api }, body: JSON.stringify({ query: String(q).trim() }) });
      if (r.status === 401 || r.status === 403) throw new Error("badkey");
      if (r.status === 429) { stSet(MI_USE, { ...use, full: Date.now() }); throw new Error("limit"); }
      if (!r.ok) throw new Error("http " + r.status);
      use.n++; delete use.full; stSet(MI_USE, use); if (info) info.left = Math.max(0, MI_MONTH - use.n);
      const j = await r.json();
      const hits = (j.hits || []).filter(h => h?.lowResPngUrl).slice(0, 24).map(h => ({ n: h.appName || "", u: h.lowResPngUrl }));
      const c = (await stGet(MI_CACHE)) || {};
      c[key] = { hits, t: Date.now() };
      for (const k of Object.keys(c).sort((a, b) => c[b].t - c[a].t).slice(MI_KEEP)) delete c[k];
      stSet(MI_CACHE, c);
      return hits;
    })();
    miBusy.set(key, run);
    try { return await run; } finally { miBusy.delete(key); }
  }
  window.__vosMacIcons = macIcons;                 // (for the tests)
  setTimeout(async () => {                          // saved searches from before 1.0.526: under their new names (once)
    try {
      if (await stGet("vosMacIconsKeys2")) return;
      const c = (await stGet(MI_CACHE)) || {}, n = {};
      for (const [k, v] of Object.entries(c)) { const k2 = miKey(k); if (k2 && (!n[k2] || n[k2].t < v.t)) n[k2] = v; }
      stSet(MI_CACHE, n); stSet("vosMacIconsKeys2", true);
    } catch (e) {}
  }, 7000);
  function iconData(src, trim = 0) {               // a picture -> a 128px icon (only made - not saved)
    return new Promise(res => iconFrom(null, src, null, trim, null, res));
  }
  function iconFrom(url, src, done, trim = 0, which, give, quiet) {     // an image (a file, or a picture's address) -> the bookmark's 128px icon (quiet: one of a row - 1.0.405)
    const draw = im => {                             // (trim: the share of each side that is only margin - cut off)
      const S = 128, c = document.createElement("canvas"); c.width = c.height = S;
      const iw = im.naturalWidth || im.width || S, ih = im.naturalHeight || im.height || S;
      let sx = iw * trim, sy = ih * trim, sw = iw - 2 * sx, sh = ih - 2 * sy;
      { const b = opaqueBox(im, iw, ih); if (b) { sx = b.x; sy = b.y; sw = b.w; sh = b.h; } }   // only a fully see-through border trimmed - never into the picture
      const g = c.getContext("2d"), k = Math.min(S / sw, S / sh), w = sw * k, h = sh * k;   // fitted whole (never zoomed into)
      g.imageSmoothingQuality = "high";
      g.drawImage(im, sx, sy, sw, sh, (S - w) / 2, (S - h) / 2, w, h);   // filled, centred (as an app icon)
      if (give) return give(c.toDataURL("image/png"));
      setIcon(url, c.toDataURL("image/png"), which, quiet);
      done?.();
    };
    const fail = () => give?.(null);
    if (src instanceof Blob) return createImageBitmap(src).then(draw).catch(fail);
    return fetch(src).then(r => r.blob()).then(b => createImageBitmap(b)).then(draw).catch(fail);
  }
  /* your icons on all your devices: an icon picked from macOSicons is written into its bookmark's description (one line,
     "Bento OS icon: <its address>") - Vivaldi Sync carries the bookmark, and Bento OS on the other device loads that icon.
     (an uploaded picture stays on this computer: too big for a description) */
  const ICON_TAG = /\n?Bento OS icon: \S+/g, DARK_TAG = /\n?Bento OS dark icon: \S+/g, ICON_SRC = "vosIconsSrc";
  let iconSrc = null;
  const srcs = async () => iconSrc || (iconSrc = (await stGet(ICON_SRC)) || {});
  async function tagIcon(url, src, which, both) {     // which: that look's line (none: both lines); both: the icon is both looks
    if (!url) return;
    const looks = !which || both ? ["light", "dark"] : [which];
    const m = await srcs(); for (const w of looks) { const k = w === "dark" ? url + "#dark" : url; if (src) m[k] = src; else delete m[k]; } stSet(ICON_SRC, m);
    try {
      const hits = await new Promise(r => chrome.bookmarks.search({ url }, x => { void chrome.runtime.lastError; r(x || []); }));
      for (const b of hits) {
        if (!b.url || b.url !== url) continue;
        const was = String(b.description || ""), have = { light: /Bento OS icon: (\S+)/.exec(was)?.[1], dark: /Bento OS dark icon: (\S+)/.exec(was)?.[1] };
        for (const w of looks) have[w] = src || undefined;
        const rest = was.replace(ICON_TAG, "").replace(DARK_TAG, "").trim();
        const now = [rest, have.light && "Bento OS icon: " + have.light, have.dark && have.dark !== have.light && "Bento OS dark icon: " + have.dark].filter(Boolean).join("\n");   // (your own text in it is kept)
        if (now !== was) await new Promise(r => chrome.bookmarks.update(b.id, { description: now }, () => { void chrome.runtime.lastError; r(); }));
      }
    } catch (e) {}
  }
  let syncingIcons = false, syncAgain = false;
  async function iconsFromSync() {                  // icons picked on another device: loaded here (once each)
    if (syncingIcons) { syncAgain = true; return; }                 // (a change while it runs: one more pass after it - never lost)
    syncingIcons = true; syncAgain = false;
    try {
      const m = await srcs(), tree = await new Promise(r => chrome.bookmarks.getTree(t => { void chrome.runtime.lastError; r(t || []); }));
      const want = [];
      (function walk(ns) { for (const n of ns || []) {
        if (n.url) {
          const l = /Bento OS icon: (https:\/\/\S+)/.exec(n.description || "")?.[1], d = /Bento OS dark icon: (https:\/\/\S+)/.exec(n.description || "")?.[1] || l;   // (no dark line: the same for both)
          if (l && (m[n.url] !== l || !ownIcon(n.url, "light"))) want.push([n.url, l, "light", n.url]);   // (new here - or its copy here is gone)
          if (d && (m[n.url + "#dark"] !== d || !ownIcon(n.url, "dark"))) want.push([n.url, d, "dark", n.url + "#dark"]);
        }
        walk(n.children); } })(tree);
      for (const [u, src, w, k] of want) await new Promise(r => { iconFrom(u, src, () => { m[k] = src; stSet(ICON_SRC, m); r(); }, 0, w, undefined, true); setTimeout(r, 8000); });
    } catch (e) {}
    syncingIcons = false;
    if (syncAgain) setTimeout(iconsFromSync, 300);
  }
  setTimeout(iconsFromSync, 4000);
  { let t = 0; const soon = () => { clearTimeout(t); t = setTimeout(iconsFromSync, 1500); };
    try { chrome.bookmarks.onChanged.addListener(soon); chrome.bookmarks.onCreated.addListener(soon); } catch (e) {} }
  function opaqueBox(im, iw, ih) {                 // the part of a picture that is not see-through (only a fully see-through border left out)
    try {
      const N = 128, c = document.createElement("canvas"); c.width = c.height = N;
      const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0, N, N);
      const d = g.getImageData(0, 0, N, N).data;
      let x0 = N, y0 = N, x1 = -1, y1 = -1;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (d[(y * N + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 < 0 || (x0 === 0 && y0 === 0 && x1 === N - 1 && y1 === N - 1)) return null;   // nothing see-through around it
      const kx = iw / N, ky = ih / N;
      return { x: x0 * kx, y: y0 * ky, w: (x1 - x0 + 1) * kx, h: (y1 - y0 + 1) * ky };
    } catch (e) { return null; }
  }
  setTimeout(async () => {                          // icons set before: their see-through border trimmed too (once)
    try {
      if (await stGet("vosIconsTrim1")) return;
      for (const [u, data] of Object.entries(customIcons)) await new Promise(r => { const im = new Image(); im.onload = () => { const b = opaqueBox(im, im.naturalWidth, im.naturalHeight); if (b) iconFrom(u, data, r, 0, undefined, undefined, true); else r(); }; im.onerror = r; im.src = data; });
      stSet("vosIconsTrim1", true);
    } catch (e) {}
  }, 6000);
  function iconPicker(url, name, done) {
    document.querySelector(".lp-iconpick")?.remove();
    const host = lp?.layer || document.getElementById("browser"); if (!host) return;
    const box = document.createElement("div"); box.className = "lp-iconpick";
    box.innerHTML = `<div class="lp-ip-nav"><button type="button" class="lp-ip-cancel">Cancel</button><div class="lp-ip-title">Change Icon</div><button type="button" class="lp-ip-save" disabled>Save</button></div><div class="lp-ip-mode" role="tablist"><button type="button" class="lp-ip-v" data-v="light"><span class="lp-ip-pv"></span>Light</button><button type="button" class="lp-ip-v" data-v="dark"><span class="lp-ip-pv"></span>Dark</button></div><div class="lp-ip-head"><input class="lp-ip-q" type="search" spellcheck="false" placeholder="Search macOSicons"><button type="button" class="lp-btn lp-ip-up">Upload Image…</button></div>
      <div class="lp-ip-msg"></div><div class="lp-ip-grid"></div>
      <div class="lp-ip-key" hidden><input class="lp-ip-k" type="password" spellcheck="false" autocomplete="off" placeholder="Your macOSicons API key"><button type="button" class="lp-btn lp-btn-main lp-ip-ks">Save</button>
      <a class="lp-ip-link" href="https://macosicons.com/developers">Get a free key</a></div>`;
    const q = box.querySelector(".lp-ip-q"), msg = box.querySelector(".lp-ip-msg"), grid = box.querySelector(".lp-ip-grid"), keyRow = box.querySelector(".lp-ip-key");
    let which = looksDark() ? "dark" : "light";                      // which look's icon is being chosen (the one in use first)
    // nothing changes until Save: what you pick is shown in the switch (a draft); Cancel, Esc or a click outside - nothing changed
    const draft = {}, saveB = box.querySelector(".lp-ip-save");
    const choose = (look, v) => {
      const other = look === "light" ? "dark" : "light";
      draft[look] = v;
      if ((!ownIcon(url, "light") && !ownIcon(url, "dark") && !draft[other]) || draft[other]?.auto) draft[other] = { ...v, auto: true };   // none yet: it is both
      saveB.disabled = false; marks();
    };
    const marks = () => {
      for (const b of box.querySelectorAll(".lp-ip-v")) {
        b.toggleAttribute("data-on", b.dataset.v === which);
        const pv = b.querySelector(".lp-ip-pv"), d = draft[b.dataset.v]?.data || ownIcon(url, b.dataset.v);
        if ((pv.firstChild?.getAttribute?.("src") || null) === (d || null)) continue;   // (unchanged: kept - only a new icon pops in)
        pv.textContent = ""; if (d) { const im = document.createElement("img"); im.src = d; im.alt = ""; pv.appendChild(im); }
      }
    };
    for (const b of box.querySelectorAll(".lp-ip-v")) b.addEventListener("click", ev => { ev.stopPropagation(); which = b.dataset.v; marks(); });
    marks();
    const close = () => { box.remove(); removeEventListener("keydown", esc, true); removeEventListener("pointerdown", out, true); };
    const save = async () => {
      saveB.disabled = true; msg.textContent = "Saving…";
      for (const look of ["light", "dark"]) if (draft[look]) setIcon(url, draft[look].data, look);
      const L = draft.light, D = draft.dark;
      if (L && D && L.src === D.src) await tagIcon(url, L.src || null, "light", true);   // one picture for both looks
      else { if (L) await tagIcon(url, L.src || null, "light"); if (D) await tagIcon(url, D.src || null, "dark"); }
      close(); done?.();
    };
    saveB.addEventListener("click", ev => { ev.stopPropagation(); save(); });
    box.querySelector(".lp-ip-cancel").addEventListener("click", ev => { ev.stopPropagation(); close(); });
    const esc = ev => { if (!box.isConnected) return close(); if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); close(); } };   // (1.0.403: gone with its Launchpad - its listeners go, nothing swallowed)
    const out = ev => { if (!box.isConnected) return close(); if (box.contains(ev.target)) return; if (lp) lp.swallow = true; ev.stopPropagation(); close(); };   // (only the popup: the Launchpad stays)
    let seq = 0, autoT = 0, typed = false;
    const search = async () => {
      clearTimeout(autoT); const my = ++seq;                     // (only the newest search is shown)
      grid.textContent = ""; msg.textContent = "Searching…"; keyRow.hidden = true;
      try {
        const info = {}, hits = await macIcons(q.value, info);
        if (my !== seq || !box.isConnected) return;
        msg.textContent = !hits.length ? "No icons found." : info.left != null && info.left <= 10 ? `${info.left} searches left this month.` : "";
        for (const h of hits) {
          const b = document.createElement("button"); b.type = "button"; b.className = "lp-ip-cell"; b.title = h.n;
          const im = document.createElement("img"); im.src = h.u; im.alt = ""; im.decoding = "async"; im.loading = "lazy"; b.appendChild(im);
          b.addEventListener("click", async ev => {
            ev.stopPropagation(); const look = which;
            for (const x of grid.querySelectorAll("[data-sel]")) x.removeAttribute("data-sel");
            b.setAttribute("data-sel", "");
            const d = await iconData(h.u);
            if (!d) { msg.textContent = "Couldn't load that icon."; b.removeAttribute("data-sel"); return; }
            msg.textContent = ""; choose(look, { data: d, src: h.u });
          });
          grid.appendChild(b);
        }
      } catch (e) {
        if (my !== seq || !box.isConnected) return;
        const m = String(e?.message || e);
        if (m === "nokey" || m === "badkey") { msg.textContent = m === "nokey" ? "To search macOSicons, add your API key (once):" : "That API key was not accepted - check it:"; keyRow.hidden = false; }
        else msg.textContent = m === "limit" ? "This month's searches are used up - Upload Image… still works." : "Couldn't reach macOSicons.";
      }
    };
    q.value = name || ""; q.addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); search(); } });
    box.querySelector(".lp-ip-up").addEventListener("click", ev => { ev.stopPropagation(); const look = which; pickIcon(url, null, look, d => { if (box.isConnected) choose(look, { data: d, src: null }); }); });
    box.querySelector(".lp-ip-link").addEventListener("click", ev => { ev.preventDefault(); ev.stopPropagation(); close(); openUrl("https://macosicons.com/developers", true); window.vosLaunchpad?.close?.(); });
    box.querySelector(".lp-ip-ks").addEventListener("click", ev => { ev.stopPropagation(); const v = box.querySelector(".lp-ip-k").value.trim(); if (v) { stSet(MI_KEY, v); search(); } });
    box.addEventListener("pointerdown", ev => ev.stopPropagation()); box.addEventListener("click", ev => ev.stopPropagation());
    host.appendChild(box);
    setTimeout(() => { addEventListener("keydown", esc, true); addEventListener("pointerdown", out, true); q.focus(); q.select(); }, 0);
    if (q.value) { stGet(MI_CACHE).then(c => { if (!box.isConnected || seq || typed) return; if (c?.[miKey(q.value)]) search(); else autoT = setTimeout(search, 450); });   // (saved: shown at once)
      q.addEventListener("input", () => { typed = true; clearTimeout(autoT); }, { once: true }); }   // (you start typing something else: that first search is never made)
    else stGet(MI_KEY).then(k => { if (!k) { msg.textContent = "To search macOSicons, add your API key (once):"; keyRow.hidden = false; } });
  }
  function pickIcon(url, done, which, give) {       // (give: the picture handed back - nothing saved)
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = "image/*"; inp.style.display = "none";
    document.body.appendChild(inp);
    inp.addEventListener("change", () => {
      const f = inp.files?.[0]; inp.remove();
      if (!f) return;
      const u = URL.createObjectURL(f), im = new Image();
      im.onload = () => {
        const S = 128, c = document.createElement("canvas"); c.width = c.height = S;
        const g = c.getContext("2d"), k = Math.max(S / (im.naturalWidth || S), S / (im.naturalHeight || S));
        const w = (im.naturalWidth || S) * k, h = (im.naturalHeight || S) * k;
        g.imageSmoothingQuality = "high";
        g.drawImage(im, (S - w) / 2, (S - h) / 2, w, h);              // filled, centred (as an app icon)
        URL.revokeObjectURL(u);
        if (give) { give(c.toDataURL("image/png")); return; }
        setIcon(url, c.toDataURL("image/png"), which); tagIcon(url, null, which);
        done?.();
      };
      im.onerror = () => URL.revokeObjectURL(u);
      im.src = u;
    });
    setTimeout(() => inp.remove(), 120000);                          // (never chosen: not left behind)
    inp.click();
  }
  const hostMemo = new Map();                       // 1.0.404 perf: an address read once (the search went through every bookmark's address on every key)
  const host = url => {
    const k = String(url); let h = hostMemo.get(k);
    if (h === undefined) { try { h = new URL(url).hostname.replace(/^www\./, ""); } catch (e) { h = ""; } if (hostMemo.size > 5000) hostMemo.clear(); hostMemo.set(k, h); }
    return h;
  };
  const isFolder = n => !n.url;
  const nameOf = n => n.title || host(n.url) || "Untitled";
  const bm = (fn, ...args) => new Promise(res => chrome.bookmarks[fn](...args, r => { void chrome.runtime.lastError; res(r); }));
  let root = null;                                  // the Bookmark Bar folder (with its whole tree)

  const loadBar = () => new Promise(res => chrome.bookmarks.getTree(tree => {
    if (chrome.runtime.lastError || !tree?.[0]) return res(null);
    let bar = null;
    const walk = n => { if (bar) return; if (!n.url && (n.bookmarkbar === true || n.bookmarkbar === "true")) bar = n; else (n.children || []).forEach(walk); };
    walk(tree[0]);
    if (!bar) { const find = n => n.id === BAR_FALLBACK ? n : (n.children || []).map(find).find(Boolean); bar = find(tree[0]); }
    res(bar || null);
  }));
  const LP_FOLDER = "vosLaunchpadFolder";           // the folder shown (saved); none: the Bookmark Bar
  let chosen;                                       // undefined: not read yet
  async function load() {
    if (chosen === undefined) chosen = (await vstore.get(LP_FOLDER)) || null;
    if (chosen) {
      const r = await bm("getSubTree", chosen);
      if (r?.[0] && !r[0].url) return r[0];
    }
    return loadBar();
  }
  const findNode = (id, n = root) => !n ? null : n.id === id ? n : (n.children || []).map(c => findNode(id, c)).find(Boolean) || null;
  /* Vivaldi's window has no localStorage (it is null there): settings that
     must survive a restart live in chrome.storage.local */
  const vstore = {
    get: k => new Promise(r => { try { chrome.storage.local.get(k, o => { void chrome.runtime.lastError; r(o ? o[k] : undefined); }); } catch (e) { r(undefined); } }),
    set: (k, v) => { try { chrome.storage.local.set({ [k]: v }, () => void chrome.runtime.lastError); } catch (e) {} },
    del: k => { try { chrome.storage.local.remove(k, () => void chrome.runtime.lastError); } catch (e) {} },
  };
  /* a fresh Vivaldi: the Launchpad apps of the package (js/launchpad-seed.js)
     are added once into the Bookmark Bar folder - only what is missing, so
     nothing is ever duplicated and your own changes stay */
  let seeding = false, seedDone = false, seedTimer = 0;
  async function seedOnce() {
    const S = window.vosLaunchpadSeed;
    if (!S?.items?.length || !root || seeding || seedDone) return;
    // right after a start Vivaldi may still be putting back its own folders
    // (e.g. its "Home" speed dial): wait, so that folder is reused, never doubled
    if (performance.now() < 8000) {
      if (!seedTimer) seedTimer = setTimeout(() => { seedTimer = 0; seedOnce(); }, 8500 - performance.now());
      return;
    }
    seeding = true;                                 // one run only, from here on
    const mark = "vosLaunchpadSeed:" + S.stamp;
    if (await vstore.get(mark)) { seedDone = true; seeding = false; return; }
    // the public starter set only fills an EMPTY Launchpad: it never touches yours
    if (S.starter && items(root).length) { vstore.set(mark, "1"); seedDone = true; seeding = false; return; }
    try {
      // the folder that is the Bookmark Bar on the Mac (e.g. "Home"): found by
      // name at the top, else created; it becomes Vivaldi's Bookmark Bar (and
      // speed dial) folder here too, exactly as there
      const tree = await bm("getTree");
      const top = tree?.[0]?.children?.find(n => n.id === BAR_FALLBACK) || tree?.[0]?.children?.[0];
      let target = S.title ? (top?.children || []).find(n => !n.url && n.title === S.title) : null;
      if (!target && S.title && top) target = await bm("create", { parentId: top.id, title: S.title });
      if (target) {
        const others = [];
        const walk = n => { if (!n.url && n.id !== target.id && (n.bookmarkbar === true || n.bookmarkbar === "true")) others.push(n); (n.children || []).forEach(walk); };
        if (tree?.[0]) walk(tree[0]);
        for (const o of others) await bm("update", o.id, { bookmarkbar: false });
        await bm("update", target.id, S.speeddial ? { bookmarkbar: true, speeddial: true } : { bookmarkbar: true });
        root = await load();
      }
      const bar = await loadBar();
      if (!bar) { seeding = false; return; }
      const have = new Set(flat(items(bar)).map(n => n.url));
      async function into(parent, list) {
        for (const it of list) {
          if (it.u) {
            if (have.has(it.u)) continue;
            have.add(it.u);
            await bm("create", { parentId: parent.id, title: it.t, url: it.u });
          } else {
            let f = (parent.children || []).find(c => !c.url && c.title === it.t);
            if (!f) f = await bm("create", { parentId: parent.id, title: it.t });
            if (f) await into({ id: f.id, children: f.children || [] }, it.c || []);
          }
        }
      }
      await into(bar, S.items);
      vstore.set(mark, "1");
      seedDone = true;
    } catch (e) { console.warn("Launchpad seed", e); }
    seeding = false;
    root = await load();
  }
  async function refresh() {
    root = await load();
    await seedOnce();
    lp?.picker?.draw?.();                            // the folder manager stays in step
    staleAside();                                    // the hidden desktop Launchpad: drawn again when it comes back (1.0.403: the overlay put aside too)
    if (!lp || drag) return;
    render();
    if (lp.card) {                                  // keep an open folder in step
      const f = findNode(lp.card.__folder.id);
      if (f && (f.children || []).length) openFolder(f, lp.card.__trail, false, true); else closeFolder(true);
    }
  }

  /* ---------------- open a site: its window if open, else a new one ---------------- */
  /* 1.0.598: two apps on one address (Google Docs and Sheets): a window is the app's whose address is closest to it */
  const segsOf = u => { try { return new URL(u).pathname.split("/").filter(Boolean); } catch (e) { return []; } };
  const nearTo = (app, at) => { const a = segsOf(app), b = segsOf(at); let i = 0; while (i < a.length && a[i] === b[i]) i++; return i + (i === a.length ? .5 : 0); };
  const urlsIn = n => !n ? [] : n.url ? [n.url] : (n.children || []).flatMap(urlsIn);
  function openAs(url, tabs) {
    const h = host(url), at = t => t.url || t.pendingUrl || "", own = urlsIn(root).filter(u => host(u) === h), first = segsOf(url)[0];
    return tabs.filter(t => h && host(at(t)) === h && !(first && /^(docs\.)?google\.com$/.test(h) && segsOf(at(t))[0] !== first)).map(t => ({ t, n: nearTo(url, at(t)) }))
      .filter(x => !own.some(u => nearTo(u, at(x.t)) > x.n)).sort((a, b) => b.n - a.n)[0]?.t;
  }
  function openUrl(url, fresh) {
    chrome.windows.getCurrent(w => {
      chrome.tabs.query({ windowId: w.id }, tabs => {
        const t = !fresh && openAs(url, tabs);
        // 1.0.473: always a NEW tab, even from the empty desktop. Taking over its Start Page tab showed no window until the
        // site had loaded (a slow site or a redirecting bookmark: the first click seemed to do nothing); a new tab is a
        // window from its first frame. The Start Page tab stays behind, unseen, as it does while windows are open.
        if (t) chrome.tabs.update(t.id, { active: true });
        else chrome.tabs.create({ url, active: true, windowId: w.id });
      });
    });
  }

  /* ---------------- icons ---------------- */
  function siteIcon(url, src, cls) {
    const i = document.createElement("img");
    i.className = cls; i.alt = ""; i.draggable = false;
    i.decoding = "async";                           // decoded off the main thread: opening never stutters
    const own = ownIcon(url);
    i.src = own || src(url);                        // your own icon first: it fills the icon's mask
    if (own) i.classList.add("lp-own");
    i.onerror = () => {                             // no icon: the site's first letter
      const d = document.createElement("span");
      d.className = cls + " lp-letter";
      d.textContent = (host(url)[0] || "?").toUpperCase();
      i.replaceWith(d);
    };
    return i;
  }
  function tile(n) {
    const t = document.createElement("span");
    if (isFolder(n)) {
      t.className = "lp-tile lp-folder";
      for (const c of (n.children || []).filter(x => x.url).slice(0, 9)) t.appendChild(siteIcon(c.url, mini, "lp-mini"));
    } else {
      t.className = "lp-tile";
      t.appendChild(siteIcon(n.url, icon, "lp-favicon"));
    }
    return t;
  }

  let justDragged = false, appOpenedAt = 0;
  function app(n, onOpen) {
    const a = document.createElement("button");
    a.type = "button"; a.className = "lp-app"; a.title = n.url || nameOf(n);
    a.__node = n;
    a.appendChild(tile(n));
    const l = document.createElement("span");
    l.className = "lp-name"; l.textContent = nameOf(n);
    a.appendChild(l);
    a.appendChild(delBadge(() => askDelete(n)));
    a.__open = onOpen;
    a.addEventListener("click", ev => {
      ev.stopPropagation();
      if (!lp) return;                                               // 1.0.405: a Launchpad already closing (fading out): its icons open nothing
      if (Date.now() - appOpenedAt < 600) return;                   // opened already on the release (onDown)
      if (lp?.swallow) { lp.swallow = false; return; }
      if (lp?.menuJustClosed) { lp.menuJustClosed = false; return; }
      if (lp?.editing && !isFolder(n)) return;      // editing: a tap opens nothing (folders still open)
      if (!justDragged) onOpen(n, ev);
    });
    return a;
  }

  /* ---------------- the Launchpad ---------------- */
  let lp = null;
  let parked = null;                                // the desktop Launchpad while windows are open: hidden, ready                                    // { layer, search, grid, card }
  /* 1.0.403 perf: the overlay Launchpad, put aside (out of the page) at its last plain close and shown again as it was
     while nothing changed - no grid, widgets or edge buttons built again, no icon loaded again; let go after 3 minutes */
  let spare = null, spareT = 0, asideGen = 0;
  const staleAside = () => { asideGen++; if (parked) parked.stale = true; if (spare) spare.stale = true; };
  function dropSpare() { clearTimeout(spareT); spareT = 0; if (spare) { cardsOut(spare.layer); spare = null; } }
  const items = n => (n?.children || []).filter(c => c.url || c.children);
  function flat(nodes, out = []) {
    for (const n of nodes) { if (n.url) out.push(n); else if (n.children) flat(n.children, out); }
    return out;
  }
  function launch(n, ev) {
    if (isFolder(n)) return openFolder(n, []);
    openUrl(n.url, true);                           // always a new window, even when the site is open
    close();
  }
  /* the search field is an address bar too: an address opens the site, words
     search the web (when no bookmark matches, or with the "Search" tile) */
  /* 1.0.560: VIVALDI'S OWN PAGES: vivaldi://extensions - any capitals, a space or a colon missing, chrome:// too - open that page, never a search */
  const VIV_AT = { settings: "chrome-extension://mpognobbkildjkofajifpdfhcoklimli/components/settings/settings.html", about: "chrome-extension://mpognobbkildjkofajifpdfhcoklimli/components/about/about.html",
    history: "chrome://vivaldi-webui/startpage?section=history", bookmarks: "chrome://vivaldi-webui/startpage?section=bookmarks", notes: "chrome://vivaldi-webui/startpage?section=notes" };
  const vivAddr = q => { const m = /^(vivaldi|chrome)(?:\s*:?\s*\/\/\s*|:)([a-z][\w-]*)\/?((?:[/?#]\S*)|(?:\w\S*))?$/i.exec((q || "").trim()); if (!m) return null; const h = m[2].toLowerCase(); return (m[1].toLowerCase() === "vivaldi" && !m[3] && VIV_AT[h]) || m[1].toLowerCase() + "://" + h + (m[3] ? "/" + m[3].replace(/^\//, "") : ""); };
  addEventListener("keydown", ev => {                // the address bar: Enter on such an address (a suggestion under the pointer never wins)
    const f = ev.target; if (ev.key !== "Enter" || ev.isComposing || !f?.matches?.("#browser .UrlBar-AddressField input, #browser input.vivaldi-addressfield")) return;
    const u = vivAddr(f.value); if (!u) return; ev.preventDefault(); ev.stopImmediatePropagation();
    f.blur(); chrome.tabs.query({ active: true, currentWindow: true }, l => { const t = l?.[0]; if (t && !ev.altKey && !ev.metaKey && !ev.ctrlKey && !/startpage/.test(t.pendingUrl || t.url || "")) chrome.tabs.update(t.id, { url: u }, () => void chrome.runtime.lastError); else openUrl(u, true); });
  }, true);
  const looksLikeUrl = q => !!vivAddr(q) || /^[a-z][a-z0-9+.-]*:\/\//i.test(q) || /^localhost(:\d+)?(\/|$)/i.test(q) ||
                            (!/\s/.test(q) && /^[^\s/]+\.[a-z]{2,}(:\d+)?(\/|$)/i.test(q));
  const toUrl = q => /^[a-z][a-z0-9+.-]*:\/\//i.test(q) ? vivAddr(q) || q : vivAddr(q) || "https://" + q;
  function webSearch(q) {
    close();
    if (chrome.search?.query) chrome.search.query({ text: q, disposition: "NEW_TAB" }, () => void chrome.runtime.lastError);
    else openUrl("https://www.google.com/search?q=" + encodeURIComponent(q), true);
  }
  function goTo(q) { openUrl(toUrl(q), true); close(); }
  function special(label, sub, cls, run) {          // the "open address" / "search the web" tiles
    const a = document.createElement("button");
    a.type = "button"; a.className = "lp-app lp-special"; a.title = sub;
    const t = document.createElement("span");
    t.className = "lp-tile " + cls;
    a.appendChild(t);
    const l = document.createElement("span");
    l.className = "lp-name"; l.textContent = label;
    a.appendChild(l);
    a.addEventListener("click", ev => { ev.stopPropagation(); run(); });
    return a;
  }
  function render(qOnly) {                          // qOnly: only the search text changed (1.0.403 perf)
    if (qOnly !== true) staleAside();                                // the hidden desktop one follows any change too
    if (!lp) return;
    const raw = lp.search.value.trim(), q = raw.toLowerCase();
    if (qOnly === true && lp.built) {               /* 1.0.403 perf: only the search changed - the icons and widgets stay as they are (hidden while searching), not built again */
      const list = q ? () => flat(items(root)).filter(n => nameOf(n).toLowerCase().includes(q) || host(n.url).includes(q)) : null;   // 1.0.404 perf: matched once typing pauses (the list waits 70ms anyway), not on every key
      lp.layer.toggleAttribute("data-searching", !!q);
      if (q) lp.grid.style.setProperty("display", "none", "important");
      else if (lp.grid.style.getPropertyValue("display")) { lp.grid.style.removeProperty("display"); secSync(lp.grid); }   // (shown again: the second hands on the right second)
      suggest(raw, list);
      return;
    }
    cardsOut(lp.grid);                              // 1.0.403 perf: the old clocks no longer watched
    lp.grid.textContent = "";
    lp.built = !q;
    lp.grid.dataset.parent = root?.id || "";
    const list = q ? flat(items(root)).filter(n => nameOf(n).toLowerCase().includes(q) || host(n.url).includes(q)) : items(root);
    if (false) lp.grid.appendChild(special(raw.replace(/^https?:\/\//i, "").replace(/\/$/, ""), "Open " + toUrl(raw), "lp-go", () => goTo(raw)));
    const kids = q ? [] : list.map(n => app(n, launch));            // searching: the matching apps are rows of the list (Spotlight), no grid
    if (!raw)                                       // the widgets at their places among the icons
      widgets.map((w, i) => ({ w, at: w.pos ?? i })).filter(x => hereW(x.w)).sort((x, y) => x.at - y.at)
        .forEach(({ w, at }) => kids.splice(Math.max(0, Math.min(at, kids.length)), 0, widgetEl(w)));
    lp.grid.append(...kids);
    if (false) lp.grid.appendChild(special("Search the web", `Search for "${raw}"`, "lp-web", () => webSearch(raw)));
    lp.layer.toggleAttribute("data-searching", !!q);
    if (q) lp.grid.style.setProperty("display", "none", "important"); else lp.grid.style.removeProperty("display");   // searching: the list only, never the grid
    if (!list.length && !raw && !widgets.some(hereW)) {
      const e = document.createElement("div");
      e.className = "lp-empty";
      e.textContent = chosen ? "This folder is empty" : "Your Bookmark Bar is empty";
      lp.grid.appendChild(e);
    }
    if (lp.pop) popPlace();
    suggest(raw, q ? list : null);
    if (lp.pop && parked?.shown && qOnly !== true) { const p = lp; lp = parked; try { render(); } finally { lp = p; parked.stale = false; } }   // (the desktop seen behind the popup, in step)
  }

  /* 1.0.667: A FOLDER OPEN ON THE DESKTOP: its blur lies in the desktop, under the tab bar - so the tab bar gets the same over it,
     fading into the desktop's below it. There only while the folder is; a click on it closes the folder, as beside it */
  let foldVeil = null;
  function foldVeilOn() {
    const b = document.getElementById("browser"), h = document.getElementById("header")?.getBoundingClientRect().bottom || 0;
    if (foldVeil || !b || !lp?.desktop || h < 8) return;
    // (two: its colour over the bar alone, then one blur over the bar and the seam. Each fades by itself: in a fading parent they would have nothing behind them)
    foldVeil = ["tint", "blur"].map(k => { const v = document.createElement("div"); v.className = "vos-foldveil"; v.dataset.k = k; v.style.setProperty("--h", h + "px"); v.addEventListener("click", () => { if (!closeFolder()) foldVeilOff(true); }); return v; });
    b.append(...foldVeil); for (const v of foldVeil) v.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: "ease" });
  }
  function foldVeilOff(instant) {
    const V = foldVeil; if (!V) return; foldVeil = null;
    for (const v of V) { v.style.pointerEvents = "none"; if (instant) { v.remove(); continue; }
      v.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: "ease", fill: "forwards" }); setTimeout(() => v.remove(), 130); }
  }
  function openFolder(n, trail, rename, quiet) {
    /* 1.0.405: the open folder redrawn (an app deleted, moved, renamed): only its icons are new - the card and the blur behind
       it stay (it was closed and opened again: the blur went off and came back - a blink) */
    if (quiet && lp?.card?.isConnected && lp.card.__folder?.id === n.id) {
      const card = lp.card, grid = card.querySelector(":scope > .lp-card-grid"), title = card.querySelector(".lp-card-title");
      if (grid) {
        card.__folder = n; card.__trail = trail;
        if (title && !title.isContentEditable && title.textContent !== nameOf(n)) title.textContent = nameOf(n);
        const kids = items(n).map(c => app(c, (x, ev) => isFolder(x) ? openFolder(x, [...trail, n]) : launch(x, ev)));
        if (!kids.length) { const e = document.createElement("div"); e.className = "lp-empty"; e.textContent = "Empty folder"; kids.push(e); }
        grid.replaceChildren(...kids);
        if (!lp.layer.hasAttribute("data-folder")) lp.layer.setAttribute("data-folder", "");
        return;
      }
    }
    closeFolder(true);
    const card = document.createElement("div");
    card.className = "lp-card";
    card.__folder = n; card.__trail = trail;
    const head = document.createElement("div");
    head.className = "lp-card-head";
    if (trail.length || lp.pop) {                   // 1.0.638: in the popup always (the folder covers it all): back to the apps
      const back = document.createElement("button");
      back.type = "button"; back.className = "lp-back"; back.title = "Back"; back.setAttribute("aria-label", "Back");
      if (lp.pop) back.innerHTML = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3L5 8l5 5"/></svg>'; else back.textContent = "‹";
      back.onclick = ev => { ev.stopPropagation(); if (lp.editing && !trail.length) exitEdit(); if (trail.length) openFolder(trail[trail.length - 1], trail.slice(0, -1)); else { closeFolder(); lp?.search.focus(); } };
      head.appendChild(back);
    }
    const title = document.createElement("div");
    title.className = "lp-card-title"; title.textContent = nameOf(n); title.title = "Rename";
    title.spellcheck = false;
    const save = () => {
      title.contentEditable = "false";
      const t = title.textContent.trim();
      if (t && t !== n.title) chrome.bookmarks.update(n.id, { title: t });
      else title.textContent = nameOf(n);
    };
    title.addEventListener("click", ev => {        // click the name to rename the folder
      ev.stopPropagation();
      if (title.isContentEditable) return;
      title.contentEditable = "true"; title.focus();
      getSelection().selectAllChildren(title);
    });
    title.addEventListener("keydown", ev => {
      if (ev.key === "Enter") { ev.preventDefault(); title.blur(); }
      if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); title.textContent = nameOf(n); title.blur(); }
    });
    title.addEventListener("blur", save);
    head.appendChild(title);
    card.appendChild(head);
    const grid = document.createElement("div");
    grid.className = "lp-card-grid";
    grid.dataset.parent = n.id;
    for (const c of items(n)) grid.appendChild(app(c, (x, ev) => isFolder(x) ? openFolder(x, [...trail, n]) : launch(x, ev)));
    if (!grid.children.length) { const e = document.createElement("div"); e.className = "lp-empty"; e.textContent = "Empty folder"; grid.appendChild(e); }
    card.appendChild(grid);
    card.addEventListener("click", ev => ev.stopPropagation());
    lp.layer.appendChild(card);
    lp.layer.setAttribute("data-folder", ""); foldVeilOn();
    if (!trail.length && !quiet) {                  // it grows out of its own icon (iOS)
      const from = folderMorph(card, n);
      if (from) {
        card.animate([{ transform: from, opacity: 0.35 }, { transform: "none", opacity: 1 }],   /* 1.0.401 perf: 380 -> 280, 300 -> 220 */
                     { duration: 280, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" });
        grid.animate([{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1 }], { duration: 280, easing: "ease-out" });
        head.animate([{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1 }], { duration: 280, easing: "ease-out" });
      } else card.animate([{ transform: "scale(0.7)", opacity: 0 }, { transform: "none", opacity: 1 }],
                          { duration: 220, easing: "cubic-bezier(0.2, 0.9, 0.25, 1.06)" });
    }
    lp.card = card;
    if (rename) setTimeout(() => title.click(), 240);
  }
  function closeFolder(instant) {
    if (!lp?.card) return false;
    const c = lp.card;
    lp.card = null;
    lp.layer.removeAttribute("data-folder"); foldVeilOff(instant);
    secRestart(lp.grid);                            // 1.0.405: the second hands (resting under the open folder's blur - 09-launchpad.css) go again, on the right second
    if (instant) { c.remove(); return true; }
    c.style.setProperty("pointer-events", "none", "important");   // 1.0.405: the card shrinking back takes no click (an icon in it no longer opens while it goes)
    const to = !c.__trail?.length && folderMorph(c, c.__folder);   // back into its icon
    c.animate(to ? [{ transform: "none", opacity: 1 }, { transform: to, opacity: 0 }] : [{ transform: "none", opacity: 1 }, { transform: "scale(0.8)", opacity: 0 }],
              to ? { duration: 210, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "forwards" } : { duration: 120, easing: "ease-in", fill: "forwards" })   /* 1.0.401 perf: 280/170 -> 210/120 */
      .finished.catch(() => {}).then(() => c.remove()) && setTimeout(() => c.remove(), 2500);
    return true;
  }
  /* the transform that puts an open folder exactly over its icon (the card is centred on screen) */
  function folderMorph(card, n) {
    const icon = [...(lp?.grid?.querySelectorAll(":scope > .lp-app") || [])].find(a => a.__node?.id === n?.id)?.querySelector(".lp-tile");
    if (!icon) return null;
    const ir = icon.getBoundingClientRect(), cr = card.getBoundingClientRect();
    if (!ir.width || !cr.width) return null;
    const dx = ir.left + ir.width / 2 - (cr.left + cr.width / 2), dy = ir.top + ir.height / 2 - (cr.top + cr.height / 2);
    return `translate(${Math.round(dx)}px, ${Math.round(dy)}px) scale(${(ir.width / cr.width).toFixed(3)}, ${(ir.height / cr.height).toFixed(3)})`;
  }

  /* ---------------- drag: rearrange, make folders, move in / out ---------------- */
  let drag = null;
  function flipGrid(grid, mutate) {                 // the other icons glide to their new places
    const apps = [...grid.querySelectorAll(":scope > .lp-app, :scope > .lp-widget")], first = apps.map(a => a.getBoundingClientRect());
    mutate();
    const last = apps.map(a => a.getBoundingClientRect());   /* 1.0.401 perf: all reads first, then the animations (one layout) */
    apps.forEach((a, i) => {
      const l = last[i], dx = first[i].left - l.left, dy = first[i].top - l.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      a.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 160, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
    });
  }
  function setMerge(st, target) {
    if (st.merge === target) return;
    st.merge?.removeAttribute("data-merge");
    st.merge = target || null;
    st.merge?.setAttribute("data-merge", "");
  }
  function startDrag(st, e) {
    st.on = true; drag = st;
    const t = st.el.querySelector(".lp-tile"), r = t.getBoundingClientRect();
    const ghost = document.createElement("div");
    ghost.className = "lp-ghost";
    ghost.appendChild(t.cloneNode(true));
    ghost.style.left = r.left + "px"; ghost.style.top = r.top + "px";
    lp.layer.appendChild(ghost);
    st.ghost = ghost; st.dx = e.clientX - r.left; st.dy = e.clientY - r.top;
    st.x0 = r.left; st.y0 = r.top; st.tx = 0; st.ty = 0;   /* 1.0.401 perf: then moved by translate (no layout per move) */
    st.el.setAttribute("data-drag-src", "");
    lp.layer.setAttribute("data-dragging", "");
  }
  function moveToMain(st) {                         // dragged out of an open folder
    closeFolder(true);
    st.el = app(st.node, launch);
    st.el.setAttribute("data-drag-src", "");
    st.grid = lp.grid;
    flipGrid(st.grid, () => st.grid.appendChild(st.el));
  }
  function dragMove(st, e) {
    st.tx = e.clientX - st.dx - st.x0; st.ty = e.clientY - st.dy - st.y0;
    st.ghost.style.translate = st.tx + "px " + st.ty + "px";
    const under = document.elementFromPoint(e.clientX, e.clientY);
    if (lp.card && st.grid !== lp.grid) {          // leaving the open folder?
      if (!under?.closest(".lp-card")) { if (!st.leave) st.leave = setTimeout(() => { st.leave = 0; if (drag === st) moveToMain(st); }, 260); }
      else { clearTimeout(st.leave); st.leave = 0; }
    }
    const target = under?.closest(".lp-app");
    if (!target || target === st.el || target.parentElement !== st.grid) { clearTimeout(st.hold); st.hold = 0; st.holdOn = null; setMerge(st, null); return; }
    const tr = target.querySelector(".lp-tile").getBoundingClientRect();
    const inner = e.clientX > tr.left + tr.width * 0.22 && e.clientX < tr.right - tr.width * 0.22 &&
                  e.clientY > tr.top + tr.height * 0.22 && e.clientY < tr.bottom - tr.height * 0.22;
    if (inner && !isFolder(st.node)) {             // over the middle of an icon: hold to merge
      if (st.holdOn !== target) {
        clearTimeout(st.hold); setMerge(st, null); st.holdOn = target;
        st.hold = setTimeout(() => { if (drag === st && st.holdOn === target) setMerge(st, target); }, HOLD);
      }
      return;
    }
    clearTimeout(st.hold); st.hold = 0; st.holdOn = null; setMerge(st, null);
    const ar = target.getBoundingClientRect();
    const before = e.clientX < ar.left + ar.width / 2;
    const ref = before ? target : target.nextSibling;
    if (ref === st.el || st.el.nextSibling === ref) return;   // already there
    flipGrid(st.grid, () => st.grid.insertBefore(st.el, ref));
  }
  async function dragEnd(st, commit) {
    clearTimeout(st.hold); clearTimeout(st.leave);
    const merge = st.merge;
    setMerge(st, null);
    const goal = (merge || st.el).querySelector(".lp-tile").getBoundingClientRect();
    st.ghost.animate([{ translate: `${st.tx || 0}px ${st.ty || 0}px`, scale: "1", opacity: 1 },   // (moved on the GPU - no layout each frame; it settles from lifted to its size)
                      { translate: `${goal.left - parseFloat(st.ghost.style.left)}px ${goal.top - parseFloat(st.ghost.style.top)}px`, scale: String(1 / 1.1), opacity: merge ? 0 : 1 }],
                     { duration: 180, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)", fill: "forwards" }).finished.catch(() => {}).then(() => st.ghost.remove()) && setTimeout(() => st.ghost.remove(), 2500);
    st.el.removeAttribute("data-drag-src");
    lp?.layer.removeAttribute("data-dragging");
    justDragged = true; setTimeout(() => { justDragged = false; }, 60);
    const node = st.node, from = node.parentId, parentId = st.grid.dataset.parent;
    let newFolder = null;
    if (commit && parentId) {
      if (merge && isFolder(merge.__node)) {                         // into a folder
        await bm("move", node.id, { parentId: merge.__node.id });
      } else if (merge) {                                           // two sites make a folder
        const t = merge.__node;
        newFolder = await bm("create", { parentId, index: t.index, title: "Folder" });
        if (newFolder) { await bm("move", t.id, { parentId: newFolder.id }); await bm("move", node.id, { parentId: newFolder.id }); }
      } else {                                                      // a new place
        let k = [...st.grid.querySelectorAll(":scope > .lp-app")].indexOf(st.el);
        if (from === parentId && node.index < k) k += 1;            // Chromium counts the old place
        if (k >= 0) await bm("move", node.id, { parentId, index: k });
      }
      if (from !== parentId && from !== root?.id) {                 // an emptied folder disappears
        const left = await bm("getChildren", from);
        if (left && !left.length) await bm("remove", from);
      }
    }
    drag = null;
    await refresh();
    if (newFolder && lp) { const f = findNode(newFolder.id); if (f) openFolder(f, [], true); }   // name the new folder
  }
  function onDown(ev) {
    if (ev.button !== 0 || !lp || drag) return;
    armLongPress(ev);
    if (lp.search.value || lp.wt || ev.target.closest?.(".lp-del, .lp-wg-btn")) return;
    const wEl = ev.target.closest?.(".lp-widget");
    if (wEl) { if (wEl.parentElement === lp.grid && !writing(ev)) widgetDown(ev, wEl); return; }
    const el = ev.target.closest?.(".lp-app");
    if (!el?.__node) return;
    const st = { el, grid: el.parentElement, node: el.__node, x: ev.clientX, y: ev.clientY, pid: ev.pointerId, on: false };
    const move = e => {
      if (e.pointerId !== st.pid) return;
      if (!st.on) { if (Math.hypot(e.clientX - st.x, e.clientY - st.y) < 6) return; startDrag(st, e); }
      st.ev = e;                                    /* 1.0.401 perf: one dragMove a frame (hit test + rects), the latest pointer */
      if (!st.raf) st.raf = requestAnimationFrame(() => { st.raf = 0; if (drag === st) dragMove(st, st.ev); });
    };
    const up = e => {
      if (e.pointerId !== st.pid) return;
      removeEventListener("pointermove", move, true);
      removeEventListener("pointerup", up, true);
      removeEventListener("pointercancel", up, true);
      removeEventListener("blur", lost);
      if (st.raf) { cancelAnimationFrame(st.raf); st.raf = 0; if (drag === st) dragMove(st, st.ev); }   // the last move counts
      if (st.on) return dragEnd(st, e.type === "pointerup");
      // a plain press and release on an app: it opens now - never lost when the grid redraws in between
      // (an icon still loading, a refresh), which sent the click to the background instead
      if (e.type !== "pointerup" || !lp || lp.swallow || lp.menuJustClosed || justDragged || (lp.editing && !isFolder(st.node))) return;
      if (Math.hypot(e.clientX - st.x, e.clientY - st.y) > 6 || !st.el.__open) return;
      appOpenedAt = Date.now();
      st.el.__open(st.node, e);
    };
    const lost = () => up({ pointerId: st.pid, type: "pointercancel" });   // 1.0.405: the window lost focus mid-drag (Alt+Tab): the drag ends as cancelled, never left stuck
    addEventListener("pointermove", move, true);
    addEventListener("pointerup", up, true);
    addEventListener("pointercancel", up, true);
    addEventListener("blur", lost);
  }

  /* ---------------- right-click: the bookmark's properties ---------------- */
  function closeMenu() {
    if (!lp?.menu) return false;
    lp.menu.remove(); lp.menu = null;
    if (!lp.sheet) lp.layer.removeAttribute("data-raised");
    return true;
  }
  function closeSheet() {
    if (!lp?.sheet) return false;
    cardsOut(lp.sheet);                              // (1.0.403 perf: the widget gallery's preview clocks no longer watched)
    lp.sheet.remove(); lp.sheet = null; lp.picker = null;
    if (!lp.menu) lp.layer.removeAttribute("data-raised");
    if (lp.sheetOnly) close(true, true);                            // opened for the sheet alone: it all goes
    return true;
  }
  function sheetOnly(fn) {                         // a sheet over the desktop as it is (no Launchpad behind it)
    if (lp && !lp.desktop) return fn();
    if (lp?.desktop) { lp.sheetOnlyDesk = true; return fn(); }       // the desktop's own Launchpad: just the sheet over it
    open(); if (!lp) return;
    lp.sheetOnly = true; lp.layer.setAttribute("data-sheet-only", "");
    document.getElementById("browser")?.removeAttribute("data-launchpad");
    fn();
  }
  // 1.0.463: A RIGHT-CLICK MENU IS ALWAYS ON TOP - put in Vivaldi's window itself, not in the desktop's / Launchpad's layer
  // (that layer is under the Claude popup and the windows: no z-index of a menu in it could get over them)
  function menuOnTop(m) {
    m.classList.add("vos-vars"); m.style.position = "fixed";
    (document.getElementById("browser") || document.body).appendChild(m);
  }
  function showMenu(n, x, y) {
    closeMenu();
    const m = document.createElement("div");
    m.className = "lp-menu";
    const add = (label, fn, cls) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "lp-menu-item" + (cls ? " " + cls : ""); menuLabel(b, label);
      b.addEventListener("click", ev => { ev.stopPropagation(); fn(b); });
      m.appendChild(b);
      return b;
    };
    const sep = () => { const d = document.createElement("div"); d.className = "lp-menu-sep"; m.appendChild(d); };
    if (isFolder(n)) {
      add("Open", () => { closeMenu(); openFolder(n, []); });
      sep();
      add("Rename…", () => { closeMenu(); editSheet(n); });
    } else {
      add("Open", () => { closeMenu(); launch(n); });
      add("Open in New Window", () => { closeMenu(); openUrl(n.url, true); close(); });
      sep();
      add("Edit…", () => { closeMenu(); editSheet(n); });
      add("Change Icon…", () => { closeMenu(); iconPicker(n.url, nameOf(n)); });
      if (ownIcon(n.url)) add("Use the Site's Icon", () => { closeMenu(); setIcon(n.url, null); tagIcon(n.url, null); });
      add("Copy Address", () => { closeMenu(); navigator.clipboard?.writeText(n.url).catch(() => {}); });
    }
    sep();
    const count = isFolder(n) ? flat(items(n)).length : 0;
    add(isFolder(n) ? "Delete Folder" : "Delete", b => {   // asks once: a second click deletes
      if (!b.hasAttribute("data-sure")) {
        b.setAttribute("data-sure", "");
        menuLabel(b, isFolder(n) ? `Delete folder and ${count} bookmark${count === 1 ? "" : "s"}?` : "Delete this bookmark?");
        return;
      }
      closeMenu();
      if (isFolder(n)) chrome.bookmarks.removeTree(n.id, () => void chrome.runtime.lastError);
      else chrome.bookmarks.remove(n.id, () => void chrome.runtime.lastError);
    }, "lp-danger");
    m.addEventListener("click", ev => ev.stopPropagation());
    m.addEventListener("pointerdown", ev => ev.stopPropagation());
    menuOnTop(m);
    const w = m.offsetWidth, h = m.offsetHeight;
    const mx = Math.min(x, innerWidth - w - 8), my = Math.min(y, innerHeight - h - 8);
    m.style.left = mx + "px"; m.style.top = my + "px";
    { const at = m.getBoundingClientRect(), k = m.offsetWidth ? at.width / m.offsetWidth : 1;   // 1.0.430: on the desktop the layer starts under the tab bar - the menu was that much too low, its end cut off
      if (Math.abs(k - 1) < 0.01) { m.style.left = 2 * mx - at.left + "px"; m.style.top = 2 * my - at.top + "px"; } }
    lp.menu = m;
    lp.layer.setAttribute("data-raised", "");
  }
  function orgMenuItem(m, add, done) {              // 1.0.553: the Organizer's own menu, whole, in the desktop's
    const F = window.vosFloors; if (!F?.menu) return;
    if (F.enabled) nestedItem(m, "Organizer", [...F.menu(), "-", ["Turn Off Organizer", () => F.enable(false)]], done); else add("Turn On Organizer", () => F.enable(true));
    if (window.vosMinTo) { nestedItem(m, "Minimize To", window.vosMinTo.items, done); nestedItem(m, "Shake To", window.vosShakeTo.items, done); }   // 1.0.662
  }
  function spaceMenu(x, y) {                       // the empty space: like the iOS / macOS desktop
    closeMenu();
    const m = document.createElement("div");
    m.className = "lp-menu";
    const add = (label, fn) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "lp-menu-item"; menuLabel(b, label);
      b.addEventListener("click", ev => { ev.stopPropagation(); closeMenu(); fn(); });
      m.appendChild(b);
    };
    add(lp.editing ? "Done Editing" : "Edit Home Screen", () => (lp.editing ? exitEdit() : enterEdit()));
    add("Add Website…", () => { if (!lp.desktop) enterEdit(); siteGallery(); });   // the desktop: just the sheet, no editing
    add("Add Widget…", () => { if (!lp.desktop) enterEdit(); widgetGallery(); });
    add("Bookmarks…", () => folderPicker());   // just the Bookmarks sheet (no editing)
    const sep = () => { const d = document.createElement("div"); d.className = "lp-menu-sep"; m.appendChild(d); };
    sep();
    if (lp.desktop) orgMenuItem(m, add, closeMenu);
    nestedItem(m, "Background", backItems(), closeMenu);   // 1.0.540
    if (window.vosAppearance) { const dk = !!document.getElementById("browser")?.classList.contains("theme-dark"); nestedItem(m, "Appearance", [["Light", () => window.vosAppearance.set(false), !dk], ["Dark", () => window.vosAppearance.set(true), dk]], closeMenu); }   // 1.0.583
    sep();   // 1.0.431: Wallpaper, App Sleep, Dark Mode and Update live in Bento OS Settings
    add("Bento OS Settings…", () => { closeMenu(); settingsWindow(); });
    add("Vivaldi Settings…", openSettings);
    add("Check for Updates…", () => checkUpdate(true));   // 1.0.435: back in the desktop menu
    m.addEventListener("click", ev => ev.stopPropagation());
    m.addEventListener("pointerdown", ev => ev.stopPropagation());
    menuOnTop(m);
    const w = m.offsetWidth, h = m.offsetHeight, r = lp.layer.getBoundingClientRect();
    const mx = Math.min(x, innerWidth - w - 8), my = Math.min(y, innerHeight - h - 8);
    m.style.left = mx + "px"; m.style.top = my + "px";
    { const at = m.getBoundingClientRect(), k = m.offsetWidth ? at.width / m.offsetWidth : 1;   // 1.0.430: on the desktop the layer starts under the tab bar - the menu was that much too low, its end cut off
      if (Math.abs(k - 1) < 0.01) { m.style.left = 2 * mx - at.left + "px"; m.style.top = 2 * my - at.top + "px"; } }
    lp.menu = m;
    lp.layer.setAttribute("data-raised", "");
  }
  function editSheet(n, add) {                     // like Vivaldi's bookmark properties: name and address
    closeSheet();                                    // (1.0.416: add - a custom link, new: the same sheet, Add instead of Save)
    const folder = !add && isFolder(n);
    const sheet = document.createElement("div");
    sheet.className = "lp-sheet";
    const form = document.createElement("form");
    form.className = "lp-sheet-box";
    const h = document.createElement("div");
    h.className = "lp-sheet-title"; h.textContent = add ? "Add Custom Link" : folder ? "Rename Folder" : "Edit Bookmark";
    form.appendChild(h);
    const field = (label, value) => {
      const l = document.createElement("label"); l.className = "lp-field";
      const t = document.createElement("span"); t.textContent = label;
      const i = document.createElement("input"); i.value = value || ""; i.spellcheck = false;
      l.append(t, i); form.appendChild(l);
      return i;
    };
    const addr0 = add ? field("Address", n.url) : null;   // (a new link: its address first)
    const name = field("Name", n.title);
    const addr = folder ? null : addr0 || field("Address", n.url);
    if (add) { name.placeholder = "The website's name"; addr.placeholder = "example.com"; }
    const addrNow = () => {                          // the address as typed, made whole ("example.com" -> https://example.com); null: not one
      let u = addr.value.trim();
      if (u && !/^[a-z][a-z0-9+.-]*:/i.test(u)) u = "https://" + u;
      try { if (u) new URL(u); } catch (e) { return null; }
      return u || null;
    };
    if (add) addr.addEventListener("input", () => { const u = addrNow(); name.placeholder = u ? host(u) : "The website's name"; });
    const row = document.createElement("div"); row.className = "lp-sheet-buttons";
    let picked = null;                               // (1.0.416: an icon chosen here, for this address)
    if (addr) {                                      // 1.0.416: its icon, from the same sheet (Change Icon...)
      const ib = document.createElement("button"); ib.type = "button"; ib.textContent = "Icon…"; ib.className = "lp-btn lp-btn-icon";
      ib.onclick = ev => {
        ev.stopPropagation();
        const u = addrNow(); if (!u) { addr.setCustomValidity("Type the website's address first"); addr.reportValidity(); return; }
        iconPicker(u, name.value.trim() || host(u), () => { picked = u; });
      };
      row.appendChild(ib);
    }
    const cancel = document.createElement("button"); cancel.type = "button"; cancel.textContent = "Cancel"; cancel.className = "lp-btn";
    const ok = document.createElement("button"); ok.type = "submit"; ok.textContent = add ? "Add" : "Save"; ok.className = "lp-btn lp-btn-main";
    row.append(cancel, ok); form.appendChild(row);
    cancel.onclick = ev => { ev.stopPropagation(); closeSheet(); };
    form.onsubmit = async ev => {
      ev.preventDefault();
      if (add) {                                     // 1.0.416: a custom link into the Launchpad (the folder it shows)
        const u = addrNow();
        if (!u) { addr.setCustomValidity("Not a web address"); addr.reportValidity(); return; }
        if (inLaunchpad(u)) { addr.setCustomValidity("Already in the Launchpad"); addr.reportValidity(); return; }
        await addToLaunchpad(u, name.value.trim() || host(u));
        closeSheet(); return;
      }
      const changes = {};
      const t = name.value.trim();
      if (t !== (n.title || "")) changes.title = t;
      if (addr) {
        let u = addr.value.trim();
        if (u && !/^[a-z][a-z0-9+.-]*:/i.test(u)) u = "https://" + u;   // "example.com" -> https://example.com
        try { if (u) new URL(u); } catch (e) { addr.setCustomValidity("Not a web address"); addr.reportValidity(); return; }
        if (u && u !== n.url) changes.url = u;
      }
      if (changes.url && picked !== changes.url) moveIcon(n.url, changes.url);   // your icon goes with it (1.0.416: unless one was chosen here for the new address)
      if (Object.keys(changes).length) chrome.bookmarks.update(n.id, changes, () => void chrome.runtime.lastError);
      closeSheet();
    };
    addr?.addEventListener("input", () => addr.setCustomValidity(""));
    sheet.appendChild(form);
    sheet.addEventListener("click", ev => { ev.stopPropagation(); if (ev.target === sheet) closeSheet(); });
    sheet.addEventListener("pointerdown", ev => ev.stopPropagation());
    lp.layer.appendChild(sheet);
    form.animate([{ transform: "scale(0.92)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 150, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });   /* 1.0.401 perf: 200 -> 150 */
    lp.sheet = sheet; lp.layer.setAttribute("data-raised", "");
    setTimeout(() => { const f = add ? addr : name; f.focus(); f.select(); }, 30);
  }

  /* 1.0.638: THE LAUNCHPAD AS A POPUP (the default; Bento OS Settings: Full Screen): out of what was clicked - the + of the tab bar, or
     the Launchpad button of the Organizer, whatever its place. Its layer is as big as the window but clear: a click beside it closes it, and
     menus, sheets, folders and dragging are the Launchpad's own. The desktop and the windows stay as they are behind it (its data-launchpad
     is never set). 1.0.656: widgets too, its own */
  let padHow = "popup", padAt = null;
  vstore.get("vosLaunchpadHow").then(v => { if (v === "full") padHow = v; });
  function padOpen(at) {
    if (padHow === "popup") { if (lp && !deskKeep()) close(true, true); return open({ pop: true, at }); }
    const from = deskPlaces(); if (lp && !deskAside(!!from)) close(true, true); open({ from });
  }
  const POPW = 508, POPROW = 90;
  function popPlace(L = lp) {                        // its size (as many rows as it has apps, then it scrolls), and its place beside the button
    if (!L?.pop || !L.layer.isConnected) return "translateY(0px)";
    const at = padAt?.isConnected ? padAt : null, w = Math.min(L.wt?.wide ? WTW : POPW, innerWidth - 16), rows = (L.grid.querySelector(":scope > .lp-widget") && getComputedStyle(L.grid).gridTemplateRows.split(" ").filter(v => parseFloat(v) > 0).length) || Math.ceil(L.grid.querySelectorAll(":scope > .lp-app").length / 5) || 1;
    const h = Math.min(L.wt ? WTH : Math.max(300, rows * POPROW + 92) + (L.editing ? 44 : 0), 542, innerHeight - 16), p = L.pane, w0 = Math.min(POPW, innerWidth - 16);
    p.style.width = w + "px"; p.style.height = h + "px"; let way = "translateY(0px)";
    if (at && shown(at)) way = placeNear(p, at, 10, [w0, h]); else { p.style.left = Math.round((innerWidth - w0) / 2) + "px"; p.style.top = Math.round((innerHeight - h) / 2) + "px"; }
    const x0 = parseFloat(p.style.left), x = way === "translateX(8px)" ? Math.max(8, x0 + w0 - w) : Math.max(8, Math.min(x0, innerWidth - w - 8)), y = Math.max(8, Math.min(innerHeight - h - 8, parseFloat(p.style.top))); p.style.left = x + "px"; p.style.top = y + "px";   // (1.0.639: a column more: it grows to the right, away from an Organizer at the right)
    for (const [k, v] of [["--px", x], ["--py", y], ["--pw", w], ["--ph", h]]) L.layer.style.setProperty(k, Math.round(v) + "px");
    const r = at?.getBoundingClientRect(); L.layer.style.transformOrigin = r?.width ? `${Math.round(Math.max(x, Math.min(x + w, r.x + r.width / 2)))}px ${Math.round(Math.max(y, Math.min(y + h, r.y + r.height / 2)))}px` : `${x + w / 2}px ${y + h / 2}px`;
    return way;
  }
  // (opacity on each part, never on the layer: the glass keeps its blur while it comes and goes)
  const popFx = (L, frames, o) => [L.layer.animate(frames.map(f => ({ scale: f.s })), o), ...[L.pane, L.search.parentElement, L.grid, L.sug, L.card, L.wt?.root].filter(Boolean).map(e => e.animate(frames.map(f => ({ opacity: f.o })), o))];
  addEventListener("resize", () => { if (lp?.pop) popPlace(); });
  function deskKeep() {                              // the desktop under a popup: put aside, but still seen
    if (!lp?.desktop || drag || document.getElementById("browser")?.hasAttribute("data-vos-swipe")) return false;
    close(); parked = lp; parked.shown = true; lp = null; return true;
  }
  /* 1.0.638: FULL SCREEN OVER THE DESKTOP: its icons are the same ones. They went out in one frame, nothing was there for a moment, and
     they flew in again somewhere else. Now each one glides from its place on the desktop to its place in the Launchpad, and back */
  /* ===== WINDOWS AND TABS (1.0.639) ============================================================================================
     Finder's columns on Bento's glass: Desktops | Windows | Tabs - the last one only for a window that has several. Three places, one
     list: the popup Launchpad (the cloud beside its search, or its own button in the Organizer), Full Screen, a widget on the desktop
     (small: this desktop's windows). What is open and what a click does: js/floating-tile.js, vosWins. Here also what was closed, and what
     is open on your other devices (Vivaldi's own sessions) */
  const WTW = 732, WTH = 400, CLOUD = '<svg viewBox="0 0 18 18" aria-hidden="true" fill="currentColor"><path d="M5 14.300a3.700 3.700 0 0 1-.500-7.360A4.700 4.700 0 0 1 13.400 7.500a3.420 3.420 0 0 1-.200 6.800z"/></svg>';
  let wtNext = false, wtMv = 0;
  const WS = 'fill="none" stroke="currentColor" stroke-width="1.500" stroke-linecap="round" stroke-linejoin="round"';
  const WT_PHONE = `<svg viewBox="0 0 18 18" ${WS}><rect x="5" y="2" width="8" height="14" rx="2"/><path d="M8.200 13.700h1.600"/></svg>`, WT_PAD = `<svg viewBox="0 0 18 18" ${WS}><rect x="3" y="2" width="12" height="14" rx="1.800"/><path d="M8 13.700h2"/></svg>`;
  const wtDev = d => { const k = /^(desktop|phone|tablet)$/.test(d.type) ? d.type : d.name; return /tablet|ipad/i.test(k) ? WT_PAD : /phone|mobile|android|pixel|galaxy/i.test(k) ? WT_PHONE : WT_DEV; };   // (what Vivaldi says it is, else its name)
  const WT_DEV = `<svg viewBox="0 0 18 18" ${WS}><rect x="3.500" y="4" width="11" height="7.500" rx="1.500"/><path d="M1.800 14.200h14.400"/></svg>`, WT_OLD = `<svg viewBox="0 0 18 18" ${WS}><circle cx="9" cy="9" r="6.500"/><path d="M9 5.500V9l2.500 1.500"/></svg>`;
  const WT_CK = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round"><path class="a" d="M2.800 6.300l2.200 2.200 4.200-4.800"/><path class="p" d="M3 6h6"/></svg>';
  const WT_X = '<svg viewBox="0 0 10 10" stroke="currentColor" stroke-width="1.700" stroke-linecap="round"><path d="M1.500 1.500l7 7M8.500 1.500l-7 7"/></svg>', WT_CH = '<svg viewBox="0 0 8 12" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"><path d="M2 2l4 4-4 4"/></svg>';
  const wtAsk = (f, ...a) => new Promise(r => { setTimeout(() => r([]), 1500); try { chrome.sessions[f](...a, v => { void chrome.runtime.lastError; r(v || []); }); } catch (e) { r([]); } });
  const wtWeb = u => /^https?:/.test(u || ""), wtPic = u => `chrome://favicon2/?size=32&scaleFactor=2x&pageUrl=${encodeURIComponent(u)}&allowGoogleServerFallback=0`;
  async function wtData(small) {
    const D = (await window.vosWins?.read()) || []; if (small) return D.slice(0, 1);
    const [dev, old] = await Promise.all([wtAsk("getDevices"), wtAsk("getRecentlyClosed", { maxResults: 25 })]), page = (t, k) => ({ k, url: t.url, t: t.title || t.url.replace(/^https?:\/\/(www\.)?/, ""), u: t.url, ids: [] });
    /* 1.0.640: another device as it is there: each of its windows its own row, a workspace its own row, tab stacks kept together (all of it
       was one long list). One window only: its tabs at once, a stack as a row with its tabs */
    const ext = t => { try { return JSON.parse(t.vivExtData || "{}") || {}; } catch (e) { return {}; } };
    dev.forEach((d, di) => {
      const G = [], names = new Map((d.vivaldiSpecific?.workspaces || []).map(w => [String(w.workspaceId), w.name])); let wn = 0;
      for (const s of d.sessions || []) { const by = new Map(), wid = s.window?.sessionId || s.tab?.sessionId || "w" + G.length;
        for (const t of s.tab ? [s.tab] : s.window?.tabs || []) { const e = ext(t); if (!wtWeb(t.url) || e.panelId != null) continue; const ws = e.workspaceId == null ? "" : String(e.workspaceId); by.has(ws) || by.set(ws, []); by.get(ws).push({ ...page(t, "d" + (t.sessionId || wid + ":" + by.get(ws).length)), g: e.group ? String(e.group) : "", gt: e.fixedGroupTitle || "", now: !!t.active }); }
        if (by.size) wn++; for (const [ws, tabs] of by) G.push({ wn, ws, wid, tabs }); }
      if (!G.length) return; let wins;
      if (G.length === 1) { const m = new Map(); for (const t of G[0].tabs) { const k = t.g ? "g" + t.g : t.k; m.has(k) || m.set(k, []); m.get(k).push(t); } wins = [...m.values()].map(L => L.length < 2 ? L[0] : { k: "dg" + L[0].g, t: L[0].gt || L[0].t, u: "", url: L[0].url, ids: [], tabs: L.map(t => ({ ...t, g: "" })) }); }
      else wins = G.map(g => ({ k: "dw" + g.wid + ":" + g.ws, t: [wn > 1 ? "Window " + g.wn : "", g.ws ? names.get(g.ws) || "Workspace" : wn > 1 ? "" : "Desktop"].filter(Boolean).join(" \u00b7 "), u: "", url: (g.tabs.find(t => t.now) || g.tabs[0]).url, ids: [], tabs: g.tabs }));
      D.push({ id: "dev:" + d.deviceName + ":" + di, name: d.deviceName, type: d.deviceType, kind: "dev", wins });
    });
    const wins = old.map(s => { const L = (s.tab ? [s.tab] : s.window?.tabs || []).filter(t => t.sessionId && wtWeb(t.url)).map(t => ({ ...page(t, "o" + t.sessionId), sid: t.sessionId })); return L.length < 2 ? L[0] : { k: "ow" + s.window.sessionId, t: L[0].t, u: "", url: L[0].url, ids: [], tabs: L }; }).filter(Boolean);
    if (wins.length) D.push({ id: "old", name: "Recently Closed", kind: "old", wins });
    return D;
  }
  function wtMake(small, o) {
    const root = document.createElement("div"), col = (c, label) => { const e = document.createElement("div"); e.className = "lp-wt-col"; e.dataset.c = c; e.setAttribute("role", "listbox"); e.setAttribute("aria-label", label); return e; };
    const C = [col(0, "Desktops"), col(1, "Windows"), col(2, "Tabs"), col(3, "Results")]; root.className = "lp-wt"; root.toggleAttribute("data-small", small); root.append(...(small ? [C[1]] : [C[0], C[1]]));
    let ed = false; const S = new Set();              // 1.0.640: Edit: the pages selected
    const bar = document.createElement("div"), bt = (cls, act) => { const b = document.createElement("button"); b.type = "button"; b.className = "lp-wt-b " + cls; b.tabIndex = -1; b.addEventListener("pointerdown", ev => ev.preventDefault()); b.addEventListener("click", ev => { ev.stopPropagation(); act(); }); bar.appendChild(b); return b; };
    bar.className = "lp-wt-bar"; const bEd = bt("lp-wt-ed", () => edit(!ed)), bAll = bt("lp-wt-all", () => all()), bCl = bt("lp-wt-cl", () => askShut());
    let D = [], sel = [0, -1, -1, 0], depth = 0, q = "", seq = 0, tm = 0, last = [0, 0], down = [0, 0], hits = [];
    const desk = () => D[sel[0]], win = () => desk()?.wins[sel[1]];
    const icon = (ids, url) => { const e = document.createElement("span"), im = src => { const c = document.createElement("span"), i = document.createElement("img"); c.className = "lp-wt-ic"; i.alt = ""; i.draggable = false; if (src) i.src = src; c.appendChild(i); return c; };
      if (!ids.length) { const c = im(wtPic(url)); c.dataset.web = ""; return c; } if (ids.length < 2) { const c = im(); window.vosWins.icon(c, ids[0]); return c; }
      e.className = "lp-wt-pill"; for (const id of ids) { const c = im(); window.vosWins.icon(c, id); e.appendChild(c); } window.vosWins.pill(e, ids); return e; };
    function row(c, i, x) {                           // x: icon, t, n (how many inside), on, min, shut, side
      const e = document.createElement("div"), t = document.createElement("span"); e.className = "lp-wt-row"; e.dataset.i = i; e.setAttribute("role", "option"); e.id = `lp-wt-${c}-${i}`; if (small) { e.tabIndex = 0; e.removeAttribute("id"); } if (x.min) e.setAttribute("data-min", "");
      t.className = "lp-wt-t"; t.textContent = x.t; if (ed && x.pick) { const k = document.createElement("span"); k.className = "lp-wt-ck"; k.innerHTML = WT_CK; e.__ids = x.pick; e.append(k); } e.append(x.icon, t); const add = (cls, h, text) => { const y = document.createElement(cls === "lp-wt-x" ? "button" : "span"); y.className = cls; if (text) y.textContent = h; else y.innerHTML = h; e.appendChild(y); return y; };
      if (x.on) add("lp-wt-on", ""); if (x.side) add("lp-wt-n", x.side, true); if (x.n != null) { add("lp-wt-n", String(x.n), true); add("lp-wt-ch", WT_CH); } if (x.shut) { const b = add("lp-wt-x", WT_X); b.type = "button"; b.tabIndex = -1; b.title = "Close"; b.setAttribute("aria-label", "Close"); }
      return e; }
    function fill(e, L, key, none) {                  // a column drawn again only when what is in it changed (its place kept)
      key += ed; if (e.__key === key) return; e.__key = key; const y = e.scrollTop; if (L.length) e.replaceChildren(...L); else { const n = document.createElement("div"); n.className = "lp-wt-none"; n.textContent = none; e.replaceChildren(n); } e.scrollTop = y; }
    const picKey = w => w.ids.map(id => { const p = document.createElement("span"); p.innerHTML = "<img>"; window.vosWins.icon(p, id); return (p.firstChild.getAttribute("src") || "") + p.style.background; });
    const wkey = (w, d) => [w.k, w.t, w.on, w.min, w.tabs?.length, w.ids, w.url || picKey(w), d.kind];
    function paint(scroll) {
      const d = desk(), w = win(), found = !!q; let L = [];
      if (found) {
        hits = []; D.forEach(d => d.wins.forEach(w => { const m = x => (x.t + " " + x.u).toLowerCase().includes(q); if (w.tabs) { const T = w.tabs.filter(m); if (T.length) for (const t of T) hits.push([d, w, t]); else if (m(w)) hits.push([d, w, null]); } else if (m(w)) hits.push([d, w, null]); }));
        sel[3] = Math.max(0, Math.min(sel[3], hits.length - 1)); depth = 3;
        fill(C[3], hits.map(([d, w, t], i) => { const x = t || w; return row(3, i, { icon: icon(x.ids, x.url), t: x.t, side: d.name, shut: !d.kind, pick: !d.kind && (t ? t.ids : w.all), min: w.min && !t }); }), JSON.stringify(hits.map(([d, w, t]) => [d.name, wkey(w, d), t?.ids, t?.t])), "No windows or tabs"); L = [C[3]];
      } else {
        if (depth === 3) depth = 0;
        if (!small) { fill(C[0], D.flatMap((d, i) => { const m = document.createElement("span"); m.className = "lp-wt-mk"; m.innerHTML = d.kind === "dev" ? wtDev(d) : d.kind === "old" ? WT_OLD : `<i${d.now ? ' data-now=""' : ""}></i>`; const e = row(0, i, { icon: m, t: d.name, n: d.wins.length }); if (!i || D[i - 1].kind === d.kind) return [e]; const s = document.createElement("div"); s.className = "lp-wt-sep"; return [s, e]; }), JSON.stringify(D.map(d => [d.name, d.now, d.kind, d.type, d.wins.length])), ""); L.push(C[0]); }
        fill(C[1], (d?.wins || []).map((w, i) => row(1, i, { icon: icon(w.ids, w.url), t: w.t, on: w.on, min: w.min, n: w.tabs?.length, shut: !d.kind, pick: !d.kind && w.all })), JSON.stringify([d?.id, (d?.wins || []).map(w => wkey(w, d))]), "No windows"); L.push(C[1]);
        if (w?.tabs) { fill(C[2], w.tabs.flatMap((t, i, T) => { const e = row(2, i, { icon: icon(t.ids, t.url), t: t.t, shut: !d.kind, pick: !d.kind && t.ids }), p = T[i - 1]; if ((t.g || "") === (p?.g || "")) return [e]; const h = document.createElement("div"); h.className = t.gt ? "lp-wt-hd" : "lp-wt-sep"; if (t.gt) h.textContent = t.gt; return i || t.gt ? [h, e] : [e]; }), JSON.stringify([w.k, w.tabs.map(t => [t.ids, t.t, t.url, t.g, picKey(t)])]), ""); L.push(C[2]); }
      }
      if (!small) L.push(bar);
      const had = root.contains(C[2]), wide = L.includes(C[2]); if (L.length !== root.children.length || L.some((e, i) => root.children[i] !== e)) root.replaceChildren(...L);
      if (wide && !had && !calmNow()) C[2].animate([{ opacity: 0, translate: "-16px 0" }, { opacity: 1, translate: "0 0" }], { duration: 240, easing: "cubic-bezier(.2,.8,.2,1)" });
      if (v.wide !== wide) { v.wide = wide; root.toggleAttribute("data-wide", wide); o.size?.(); }
      if (!small) marks();
      for (const e of L) { const c = +e.dataset.c; for (const r of e.querySelectorAll(".lp-wt-row")) { const on = +r.dataset.i === sel[c], s = on && depth === c && (!small || c === depth); if (r.hasAttribute("data-sel") !== s) r.toggleAttribute("data-sel", s); if (r.hasAttribute("data-path") !== (on && !s)) r.toggleAttribute("data-path", on && !s); const a = String(on); if (r.getAttribute("aria-selected") !== a) r.setAttribute("aria-selected", a); if (s && scroll) r.scrollIntoView({ block: "nearest" }); if (s && !small) o.at?.(r.id); } }
    }
    /* 1.0.640: EDIT: a circle at each window and tab that is open here; what is chosen stays chosen on another desktop or in a search; closed
       together, after a question */
    const some = I => { const n = I.filter(i => S.has(i)).length; return n ? n === I.length ? "all" : "part" : ""; };
    const mine = () => (q ? hits.filter(([d]) => !d.kind).map(([, w, t]) => t ? t.ids : w.all) : desk()?.kind ? [] : (desk()?.wins || []).map(w => w.all)).flat();
    function plan() { const W = [], T = []; for (const d of D) if (!d.kind) for (const w of d.wins) { const a = some(w.all); if (a === "all") W.push(w); else if (a) for (const t of w.tabs || []) if (some(t.ids) === "all") T.push([w, t]); } return { W, T, n: W.length + T.length }; }
    function marks() {
      root.toggleAttribute("data-edit", ed); const n = ed ? plan().n : 0, M = ed ? mine() : [], set = (b, t) => { if (b.textContent !== t) b.textContent = t; };
      { const t = ed ? "Done" : "Edit"; if (bEd.getAttribute("aria-label") !== t) { bEd.setAttribute("aria-label", t); bEd.toggleAttribute("data-on", ed); bEd.innerHTML = ed ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.500 12.500l4.500 4.500 9-10"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.500 19.500l1-4.200L15.800 5a2.100 2.100 0 0 1 3 0l.2.200a2.100 2.100 0 0 1 0 3L8.700 18.500z"/><path d="M13.800 7l3.200 3.200"/></svg>'; } } bAll.hidden = bCl.hidden = !ed; set(bAll, M.length && some(M) === "all" ? "Deselect All" : "Select All"); bAll.disabled = !M.length; set(bCl, n ? "Close " + n : "Close"); bCl.disabled = !n;
      if (ed) for (const r of root.querySelectorAll(".lp-wt-row")) if (r.__ids) { const a = some(r.__ids), k = r.firstElementChild; if ((k.dataset.on || "") !== a) k.dataset.on = a; const c = a === "part" ? "mixed" : String(!!a); if (r.getAttribute("aria-checked") !== c) r.setAttribute("aria-checked", c); }
    }
    function edit(on) { if (ed === on) return; ed = on; S.clear(); clearTimeout(tm); paint(); lp?.search?.focus(); }
    function flip(I) { if (!I?.length) return; const on = some(I) !== "all"; for (const i of I) on ? S.add(i) : S.delete(i); marks(); }
    function all() { flip(mine()); lp?.search?.focus(); }
    function askShut() {
      const { W, T, n } = plan(); if (!n) return; const say = (n, x) => n ? `${n} ${x}${n > 1 ? "s" : ""}` : "", what = [say(W.length, "window"), say(T.length, "tab")].filter(Boolean).join(" and "), one = n === 1 ? (W[0] || T[0][1]).t : "";
      iosAlert(one ? `Close "${one}"?` : `Close ${what}?`, "You can open " + (n > 1 ? "them" : "it") + " again from Recently Closed.", "Close", async () => {
        seq++; T.sort((a, b) => a[1].ids.includes(a[0].ids[0]) - b[1].ids.includes(b[0].ids[0]));   // (the tab in view last: one that stays takes its place)
        edit(false); for (const [, t] of T) { window.vosWins.close(t.ids); await new Promise(r => setTimeout(r, 160)); }
        const I = W.flatMap(w => w.all); if (I.length) window.vosWins.close(I); setTimeout(v.load, 400); setTimeout(v.load, 1300);
      });
    }
    function pick(c, i, scroll) { if (sel[c] === i && depth === c) return; if (sel[c] !== i) { if (c === 0) sel[1] = sel[2] = -1; if (c === 1) sel[2] = -1; } sel[c] = i; depth = c; paint(scroll); }
    const cur = () => depth === 3 ? hits[sel[3]] || [] : [desk(), win(), depth === 2 ? win()?.tabs?.[sel[2]] : null];
    function go(key) {
      const [d, w, t] = cur(); if (!w) return; if (d.kind && w.tabs && !t) { if (key && depth === 1) pick(2, 0, true); return; } o.done?.();   // (a window of another device, or a closed one: its tabs are beside it)
      if (d.kind === "old") return void chrome.sessions.restore((t || w).sid, () => { void chrome.runtime.lastError; setTimeout(v.load, 300); }); if (d.kind) return openUrl((t || w).url, true);
      window.vosWins.open((t || w).ids, d.id);
    }
    function shut() {                                 // gone from the list at once; what is open is read again after
      const [d, w, t] = cur(); if (!w || d.kind) return; const ids = t ? t.ids : w.all;
      if (t) { w.tabs = w.tabs.filter(x => x !== t); w.all = w.tabs.flatMap(x => x.ids); if (depth === 2) sel[2] = Math.min(sel[2], w.tabs.length - 1); if (w.tabs.length < 2) { const x = w.tabs[0]; Object.assign(w, { ids: x.ids, t: x.t, u: x.u, tabs: null }); if (depth === 2) { depth = 1; sel[2] = -1; } } }
      else { d.wins = d.wins.filter(x => x !== w); if (depth === 1) { sel[1] = Math.min(sel[1], d.wins.length - 1); if (sel[1] < 0) depth = 0; } }
      seq++; paint(); window.vosWins.close(ids); setTimeout(v.load, 500);
    }
    root.addEventListener("pointermove", ev => { if (ev.clientX === last[0] && ev.clientY === last[1]) return; last = [ev.clientX, ev.clientY]; const r = ev.target.closest(".lp-wt-row"); if (r === v.over) return; v.over = r; clearTimeout(tm); if (!r) return;
      const c = +r.parentElement.dataset.c, i = +r.dataset.i; if (sel[c] === i && depth === c) return; tm = setTimeout(() => { if (r.isConnected) pick(c, i); }, c < 2 && sel[c] !== i ? 110 : 0); });   // (a moment, so that rows crossed on the way do not switch)
    root.addEventListener("pointerleave", () => { clearTimeout(tm); v.over = null; if (small && !root.contains(document.activeElement)) { sel = [0, -1, -1, 0]; depth = 0; paint(); } });
    root.addEventListener("pointerdown", ev => { down = [ev.clientX, ev.clientY]; if (!small) ev.preventDefault(); });   // (the search keeps the keyboard)
    root.addEventListener("click", ev => { const r = ev.target.closest(".lp-wt-row"); if (!r || (ev.detail && Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 5) || lp?.swallow || (small && lp?.editing)) return; ev.stopPropagation(); clearTimeout(tm); const c = +r.parentElement.dataset.c; pick(c, +r.dataset.i); if (ed) { flip(r.__ids); return; } if (ev.target.closest(".lp-wt-x")) shut(); else if (c) go(); });
    if (small) root.addEventListener("keydown", ev => { const r = ev.target.closest(".lp-wt-row"); if (!r || (ev.key !== "Enter" && ev.key !== " ")) return; ev.preventDefault(); ev.stopPropagation(); pick(+r.parentElement.dataset.c, +r.dataset.i); go(true); });
    const v = root.__v = { root, bEd, wide: false, over: null,
      async load() { const n = ++seq, d = await wtData(small); if (n !== seq) return; const k0 = desk()?.id, had = D.length, k1 = win()?.k, T2 = win()?.tabs?.[sel[2]], k2 = T2?.k ?? T2?.ids[0]; D = d; if (S.size) { const A = new Set(D.flatMap(d => d.kind ? [] : d.wins.flatMap(w => w.all))); for (const i of S) if (!A.has(i)) S.delete(i); }   // (what is chosen stays chosen)
        const a = D.findIndex(x => x.id === k0); sel[0] = had && a >= 0 ? a : 0; sel[1] = k1 == null || (had && a < 0) ? -1 : D[sel[0]]?.wins.findIndex(w => w.k === k1) ?? -1; sel[2] = win()?.tabs && k2 != null ? win().tabs.findIndex(t => t.k === k2 || t.ids.includes(k2)) : -1;
        if (depth === 2 && sel[2] < 0) depth = 1; if (depth === 1 && sel[1] < 0) depth = 0; paint(); },
      find(t) { const n = t.trim().toLowerCase(); if (n === q) return; q = n; v.over = null; sel = [0, -1, -1, 0]; depth = q ? 3 : 0; paint(true); },
      key(ev) {                                       // as in Finder
        if (ev.isComposing || ev.metaKey || ev.ctrlKey || ev.altKey) return false; const n = depth === 3 ? hits.length : depth === 0 ? D.length : depth === 1 ? desk()?.wins.length || 0 : win()?.tabs?.length || 0;
        if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { if (n) pick(depth, Math.max(0, Math.min(n - 1, sel[depth] + (ev.key === "ArrowDown" ? 1 : -1))), true); return true; }
        if (ev.key === "ArrowRight" && !q) { if (depth === 0 && desk()?.wins.length) pick(1, 0, true); else if (depth === 1 && win()?.tabs) pick(2, 0, true); return true; }
        if (ev.key === "ArrowLeft" && !q) { if (depth > 0) { sel[depth] = -1; depth--; paint(true); } return true; }
        if (ev.key === "Enter") { if (!depth) return true; if (ed) { const [d, w, t] = cur(); if (w && !d.kind) flip(t ? t.ids : w.all); } else go(true); return true; }
        if (ed && ev.key === "Backspace" && !lp?.search?.value && S.size) { askShut(); return true; } return false; },
      esc() { if (!ed) return false; edit(false); return true; } };
    v.load(); return v;
  }
  if (window.vosWins) window.vosWins.on = () => { for (const e of document.querySelectorAll(".lp-wt")) if (e.checkVisibility({ visibilityProperty: true })) e.__v?.load(); };
  function wtButton() {
    const b = document.createElement("button"); b.type = "button"; b.className = "lp-wt-btn"; b.title = "Windows and Tabs"; b.setAttribute("aria-label", b.title); b.setAttribute("aria-pressed", "false"); b.innerHTML = CLOUD;
    b.addEventListener("pointerdown", ev => { ev.preventDefault(); ev.stopPropagation(); }); b.addEventListener("click", ev => { ev.stopPropagation(); if (lp) wtMode(!lp.wt); }); return b;
  }
  function wtGrow() { if (!lp?.pop) return; if (!calmNow()) { const l = lp.layer; l.setAttribute("data-wt-mv", ""); clearTimeout(wtMv); wtMv = setTimeout(() => l.removeAttribute("data-wt-mv"), 300); } popPlace(); }
  function wtOff(L) { if (!L.wt) return; L.wt.root.remove(); L.wt.bEd.remove(); L.wt = null; L.layer.removeAttribute("data-wt"); L.layer.removeAttribute("data-wt-mv"); L.search.value = ""; L.search.placeholder = "Search or enter address"; L.search.removeAttribute("aria-activedescendant"); L.search.parentElement.querySelector(".lp-wt-btn")?.setAttribute("aria-pressed", "false"); }
  function wtMode(on, only) {                         // the apps, or the list, in the Launchpad that is open
    if (!lp || lp.desktop || !!lp.wt === on) return; const L = lp;
    if (on) { closeMenu(); closeFolder(true); exitEdit(); L.search.value = ""; render(true); clearTimeout(sugTimer); sugSeq++; L.sug.hidden = true;
      L.wt = wtMake(false, { done: () => close(), size: () => { if (lp === L) wtGrow(); }, at: id => L.search.setAttribute("aria-activedescendant", id) }); L.layer.setAttribute("data-wt", only ? "only" : ""); L.layer.appendChild(L.wt.root); L.search.parentElement.append(L.wt.bEd);   // (1.0.647: Edit at the right of the search)
      L.search.placeholder = "Search windows and tabs"; L.search.parentElement.querySelector(".lp-wt-btn")?.setAttribute("aria-pressed", "true"); }
    else { wtOff(L); render(true); }
    if (only) return; wtGrow(); if (!calmNow()) (L.wt?.root || L.grid).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: "ease-out" }); L.search.focus();
  }
  function wtOpen(at) {                               // its own button: the list alone
    if (lp && !lp.desktop) { const mine = lp.layer.getAttribute("data-wt") === "only"; close(true, !mine); if (mine) return; }
    if (lp && !deskKeep()) close(true, true); wtNext = true; try { open({ pop: true, at }); } finally { wtNext = false; }
  }
  const keyOf = e => e.__node ? "a" + e.__node.id : e.__w ? "w" + e.__w.id : "";
  function placesOf(grid) {
    fxOff(grid); const m = new Map(), a = [...grid.children].filter(e => e.matches(".lp-app, .lp-widget"));
    for (const e of a) { const r = e.getBoundingClientRect(); if (r.width && keyOf(e)) m.set(keyOf(e), r); } return m;
  }
  const calmNow = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const deskPlaces = () => lp?.desktop && !lp.layer.hasAttribute("data-lp-park") && !document.hidden && !calmNow() ? placesOf(lp.grid) : null;
  const GLIDE = 430, GLIDEB = 260, SWAP = 130;
  function glide(grid, to, back) {                   // every icon from / to its place on the desktop (translate only)
    const here = placesOf(grid), out = [];
    for (const e of grid.children) { const k = keyOf(e), a = here.get(k), b = to.get(k); if (!a) continue;
      const o = { duration: back ? GLIDEB : GLIDE, easing: "cubic-bezier(0.5, 0, 0.15, 1)", id: back ? "lp-leave" : "lp-enter", fill: back ? "forwards" : "none" };
      const p = b ? { translate: `${(b.left - a.left).toFixed(1)}px ${(b.top - a.top).toFixed(1)}px` } : { opacity: 0 }, q = b ? { translate: "0px 0px" } : { opacity: 1 };
      out.push(e.animate(back ? [q, p] : [{ ...p, easing: "linear" }, { ...p, offset: (SWAP + 20) / GLIDE, easing: o.easing }, q], back ? o : { ...o, easing: "linear" })); }   // (it stands still until the desktop's is hidden under it)
    return out;
  }
  const deskWants = () => { const b = document.getElementById("browser"); return !!b && !b.hasAttribute("data-vos-fullin") && (b.hasAttribute("data-ft-home") || (b.hasAttribute("data-ft-desktop") && !b.hasAttribute("data-ft-wins"))); };

  function open(opts) {
    if (lp) return;
    const pop = !!opts?.pop; if (pop) padAt = opts.at || null;
    const desk = !!opts?.desktop;                    // the desktop: on the wallpaper, under the windows
    // a site icon missing (its letter shown) - the desktop one drawn again when it comes back, the one put aside not used: icons tried again, as before
    if (!desk && parked?.layer.querySelector(".lp-letter")) parked.stale = true;
    const s = !desk && spare && !!spare.pop === pop && !spare.stale && !spare.layer.querySelector(".lp-letter") ? spare : null;
    if (!desk) dropSpare();                          // (taken now, or out of date: let go)
    if (s) {                                         /* 1.0.403 perf: the one put aside comes back as it was - nothing built */
      const now = new Date();
      for (const c of s.layer.querySelectorAll(".lp-wcard")) {   // the widgets at this moment (drawn before it is shown: no layout here), watched again
        const w = c.parentElement?.__w;
        if (w) drawWidget(c, w, now);
        if (c.__secW || c.__sqW) cardIn(c);
      }
      (document.getElementById("browser") || document.body).appendChild(s.layer);
      lp = { layer: s.layer, search: s.search, grid: s.grid, sug: s.sug, rows: [], sel: -1, card: null, menu: null, sheet: null, editing: false, swallow: false, desktop: false, built: s.built, base: s.base, pop, pane: s.pane };
      secSync(s.layer);                              // (back in the page: the second hands start again, on the right second)
      ensureTick();
      return openFx(s.layer, s.grid, s.search, opts?.from);
    }
    const layer = document.createElement("div");
    layer.className = "lp-layer" + (desk ? " lp-desktop" : pop ? " lp-pop" : "");
    const search = document.createElement("input");
    search.className = "lp-search"; search.type = "search"; search.placeholder = "Search or enter address"; search.spellcheck = false;
    const bar = document.createElement("div");
    bar.className = "lp-searchbar";
    bar.appendChild(search); if (!desk) bar.appendChild(wtButton());
    const grid = document.createElement("div");
    grid.className = "lp-grid";
    const sug = document.createElement("div");
    sug.className = "lp-suggest"; sug.hidden = true;
    const pane = pop ? document.createElement("div") : null; if (pane) { pane.className = "lp-pane"; layer.appendChild(pane); }
    layer.append(bar, sug, grid, ...edges(desk));
    (desk ? document.getElementById("webpage-stack") : document.getElementById("browser") || document.body).appendChild(layer);
    lp = { layer, search, grid, sug, rows: [], sel: -1, card: null, menu: null, sheet: null, editing: false, swallow: false, desktop: desk, base: layer.childElementCount, pop, pane };
    render(true);                                    // (1.0.403 perf: a new one is built whole; the one put aside is not marked out of date by it)
    ensureTick();
    // 1.0.638: an app still loading takes the keyboard when its page comes: back to the search field, in the first moments
    search.addEventListener("blur", () => setTimeout(() => { if (lp?.search === search && !desk && !lp.sheet && !lp.card && !lp.menu && performance.now() - (lp.at || 0) < 4000 && /^(WEBVIEW|BODY)$/.test(document.activeElement?.tagName || "")) search.focus(); }, 0));
    search.addEventListener("input", () => { if (lp?.wt) return lp.wt.find(search.value); closeFolder(true); render(true); });   // 1.0.403 perf: typing never builds the icons again
    search.addEventListener("keydown", ev => {
      if (lp?.wt) { if (lp.wt.key(ev)) ev.preventDefault(); return; }
      if ((ev.key === "ArrowDown" || ev.key === "ArrowUp") && lp.rows.length) {   // walk the suggestions
        ev.preventDefault();
        const n = lp.rows.length;
        selectRow(ev.key === "ArrowDown" ? (lp.sel + 1) % n : (lp.sel <= 0 ? n - 1 : lp.sel - 1));
        return;
      }
      if (ev.key !== "Enter") return;                // the chosen suggestion, an address, the first match, a web search
      const q = search.value.trim();
      if (!q) return;
      if (vivAddr(q)) return goTo(q);
      if (lp.sel >= 0 && lp.rows[lp.sel]) return lp.rows[lp.sel].run();
      if (looksLikeUrl(q)) return goTo(q);
      if (lp.rows[0]?.kind === "app") return lp.rows[0].run();       // the first matching app
      webSearch(q);
    });
    layer.addEventListener("pointerdown", ev => {   // a click anywhere first closes an open menu
      if (lp) lp.swallow = false;
      if (lp?.menu && !ev.target.closest(".lp-menu")) { closeMenu(); lp.menuJustClosed = true; return; }
      onDown(ev);
    });
    layer.addEventListener("contextmenu", ev => {
      ev.preventDefault(); ev.stopPropagation();
      const a = ev.target.closest(".lp-app");
      const wb = ev.target.closest(".lp-widget");
      if (a?.__node && !drag) showMenu(a.__node, ev.clientX, ev.clientY);
      else if (wb?.__w && wb.parentElement === lp?.grid && !drag) widgetMenu(wb, ev.clientX, ev.clientY);
      else if (!drag && !lp?.wt && !ev.target.closest(".lp-widget, .lp-searchbar, .lp-suggest, .lp-card, .lp-sheet, .lp-edge")) spaceMenu(ev.clientX, ev.clientY);
      else closeMenu();
    });
    layer.addEventListener("click", ev => {          // the empty space: a folder closes first, then the Launchpad
      if (Date.now() - appOpenedAt < 600) return;                  // the release opened an app: its click is not the background's
      if (lp?.swallow) { lp.swallow = false; return; }
      if (lp?.menuJustClosed) { lp.menuJustClosed = false; return; }
      if (justDragged || ev.target.closest(".lp-searchbar, .lp-suggest, .lp-wt")) return;
      if (lp.editing && lp.card) { exitEdit(); return; }             // editing in a folder: editing ends - the folder stays open
      if (closeFolder() || exitEdit()) return;      // a folder closes first, then editing ends, then the Launchpad
      if (lp.pop && ev.target !== layer) return;     // (in the popup, between the icons)
      close();
    });
    if (desk) return;                                // the desktop: just there, no focus taken
    openFx(layer, grid, search, opts?.from);
  }
  /* 1.0.560: THE ENTRANCE (as the iPhone's Home Screen): every icon and widget springs out to its place, the middle ones first.
     Only opacity, scale and translate, all started and ended together (a later one waits inside its own keyframes): the graphics chip
     does it alone, no frame of the page is drawn for it. Nothing stays on them after */
  const SPRING = (() => { const z = .74, w = 9.2, d = w * Math.sqrt(1 - z * z), n = 28; return "linear(" + Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return i === n ? "1" : (1 - Math.exp(-z * w * t) * (Math.cos(d * t) + z * w / d * Math.sin(d * t))).toFixed(4); }).join(", ") + ")"; })();
  const ENTER = 680, SPREAD = 150;
  function fxParts(layer, grid) {                     // what is seen of them, each from the middle: how far (0-1), and the way there
    if (!layer?.isConnected || matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
    const a = layer.getBoundingClientRect(), all = [...grid.children].filter(e => e.matches(".lp-app, .lp-widget") && !e.hasAttribute("data-drag-src")).map(e => [e, e.getBoundingClientRect()]).filter(([, r]) => r.width && r.bottom > a.top && r.top < a.bottom);
    if (!all.length || all.length > 160) return null;
    const x0 = Math.min(...all.map(q => q[1].left)), x1 = Math.max(...all.map(q => q[1].right)), y0 = Math.max(a.top, Math.min(...all.map(q => q[1].top))), y1 = Math.min(a.bottom, Math.max(...all.map(q => q[1].bottom)));
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, far = Math.max(1, Math.hypot(x1 - x0, y1 - y0) / 2);
    return all.map(([e, r]) => { const dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy; return { e, q: Math.min(1, Math.hypot(dx, dy) / far), in: { scale: e.matches(".lp-widget") ? "0.86" : "0.7", translate: `${(-dx * .14).toFixed(1)}px ${(-dy * .14).toFixed(1)}px` } }; });
  }
  function enterFx(layer, grid) {
    const all = fxParts(layer, grid); if (!all) return false;
    for (const { e, q, in: from } of all) {
      const o = q * SPREAD / ENTER;
      e.animate([{ ...from, opacity: 0, offset: 0 }, { ...from, opacity: 0, offset: o, easing: SPRING }, { opacity: 1, offset: o + .3 }, { scale: "1", translate: "0px 0px", offset: 1 - SPREAD / ENTER + o }, { scale: "1", translate: "0px 0px", opacity: 1, offset: 1 }], { duration: ENTER, id: "lp-enter" });
    }
    return true;
  }
  /* 1.0.562: THE WAY OUT: the entrance backwards, shorter - the outer ones first, drawn in to the middle. (No first keyframe:
     from where each one is, also in the middle of its entrance.) It stays at its end until whoever asked hides them and lets go */
  const LEAVE = 240, LSPREAD = 70;
  function leaveFx(layer, grid) {
    const all = fxParts(layer, grid); if (!all) return null;
    return all.map(({ e, q, in: to }) => { const o = (1 - q) * LSPREAD / LEAVE, z = 1 - LSPREAD / LEAVE + o;
      return e.animate([{ offset: o, opacity: 1, scale: "1", translate: "0px 0px", easing: "cubic-bezier(0.4, 0, 0.9, 0.6)" }, { offset: z, ...to, opacity: 0 }, { offset: 1, ...to, opacity: 0 }], { duration: LEAVE, id: "lp-leave", fill: "forwards" }); });
  }
  const fxOff = grid => { for (const e of grid.children) for (const x of e.getAnimations()) if (x.id === "lp-enter" || x.id === "lp-leave") x.cancel(); };
  let deskGone = 0, swipeEnd = 0;
  function deskIn() {                                // the desktop's icons, when they are shown again (not slid in by a swipe, not back from a blink)
    const b = document.getElementById("browser"), now = performance.now();
    if (!lp?.desktop || document.hidden || b.hasAttribute("data-vos-swipe") || now - swipeEnd < 600 || now - deskGone < 250 || now - deskQuiet < 400) return;
    enterFx(lp.layer, lp.grid);
  }
  function openFx(layer, grid, search, from) {
    if (lp) lp.at = performance.now();
    if (wtNext) { wtNext = false; wtMode(true, true); }
    if (lp?.pop) {
      const way = popPlace(); grid.scrollTop = 0; if (calmNow()) popFx(lp, [{ s: "1", o: 0 }, { s: "1", o: 1 }], { duration: 120 });
      else { popFx(lp, [{ s: "0.9", o: 0 }, { s: "1", o: 1 }], { duration: 200, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" }); layer.animate([{ transform: way }, { transform: "none" }], { duration: 200, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" }); }
      setTimeout(() => search.focus(), 30); return;
    }
    if (from?.size) {                                // over the desktop: its own icons, from their places there
      layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: SWAP, easing: "ease-out" }); glide(grid, from);
      search.parentElement?.animate([{ opacity: 0, translate: "0px -10px" }, { opacity: 1, translate: "0px 0px" }], { duration: 320, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
      setTimeout(() => search.focus(), 30); document.getElementById("browser")?.setAttribute("data-launchpad", ""); return;
    }            // (1.0.403: shared by a new overlay and the one put aside - the same animations)
    layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: "ease-out" });   /* 1.0.401 perf: 220/320 -> 160/240 (fewer frames of the full-window blur) */
    if (enterFx(layer, grid)) search.parentElement?.animate([{ opacity: 0, translate: "0px -10px" }, { opacity: 1, translate: "0px 0px" }], { duration: 320, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
    else grid.animate([{ transform: "scale(1.08)", opacity: 0 }, { transform: "none", opacity: 1 }],
                 { duration: 240, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
    setTimeout(() => search.focus(), 30);
    document.getElementById("browser")?.setAttribute("data-launchpad", "");
  }
  function close(force, instant) {
    if (!lp || drag) return;
    if (lp.desktop && !force) {                      // the desktop stays: back to its plain state
      closeSheet(); closeMenu(); closeFolder(true); exitEdit();
      if (lp.search.value) { lp.search.value = ""; render(true); }   // (1.0.403 perf: only the search changed)
      lp.search.blur();
      return;
    }
    const { layer, grid } = lp, wasDesk = lp.desktop, was = lp, keep = reusable(lp), gen = asideGen;
    lp = null;
    clearTimeout(sugTimer); sugSeq++;                // 1.0.405: a suggestion list still on its way is not drawn into the next Launchpad (the desktop's)
    ensureTick();
    if (was.pop && !instant) {                       // the popup: back into its button, the desktop under it is the one in use again at once
      layer.style.setProperty("pointer-events", "none", "important"); const an = popFx(was, [{ s: "1", o: 1 }, { s: calmNow() ? "1" : "0.94", o: 0 }], { duration: 130, easing: "ease-in", fill: "forwards" }); let ended = false;
      const end = () => { if (ended) return; ended = true; layer.remove(); for (const x of an) x.cancel(); layer.style.removeProperty("pointer-events"); if (keep && gen === asideGen && lp?.layer !== layer) stash(was); else cardsOut(layer); };
      an[0].finished.catch(() => {}).then(end); setTimeout(end, 400); syncDesk(); return;
    }
    if (wasDesk || instant) { if (keep && !layer.scrollTop) stash(was); else cardsOut(layer); layer.remove(); if (!wasDesk) { document.getElementById("browser")?.removeAttribute("data-launchpad"); setTimeout(syncDesk); } return; }   // 1.0.405: closed at once (Home, Settings, Wallpaper): the windows under it take clicks again and are not left frozen
    const home = !calmNow() && !document.hidden && deskWants() && parked && !parked.stale && parked.layer.isConnected && !was.sheetOnly && !was.card && !was.wt && !was.search.value ? placesOf(parked.grid) : null;
    if (home?.size) {                                // over the desktop: each icon back to its place there, then the desktop itself
      document.getElementById("browser")?.removeAttribute("data-launchpad"); layer.style.setProperty("pointer-events", "none", "important");
      const go = glide(grid, home, true), t = GLIDEB + SWAP, z = GLIDEB / t; let ended = false;
      const la = layer.animate([{ opacity: 1 }, { opacity: 1, offset: z }, { opacity: 0 }], { duration: t, easing: "linear", fill: "forwards" }); search0(was)?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: "ease-in", fill: "forwards", id: "lp-leave" });
      setTimeout(() => { deskQuiet = performance.now(); syncDesk(); }, GLIDEB - 30);
      const end = () => { if (ended) return; ended = true; layer.remove(); la.cancel(); for (const x of go) x.cancel(); for (const x of search0(was)?.getAnimations() || []) x.cancel(); layer.style.removeProperty("pointer-events"); if (layer.getAttribute("style") === "") layer.removeAttribute("style"); if (keep && gen === asideGen && !layer.scrollTop && lp?.layer !== layer) stash(was); else cardsOut(layer); };
      la.finished.catch(() => {}).then(end); setTimeout(end, t + 300); return;
    }
    setTimeout(syncDesk, 180);                       // the desktop Launchpad comes back after the overlay (1.0.401 perf: 240 -> 180, after the 160 fade)
    document.getElementById("browser")?.removeAttribute("data-launchpad");
    const out = leaveFx(layer, grid);                // 1.0.562: its icons go out one by one, the veil with them
    const ga = out ? { cancel: () => out.forEach(a => a.cancel()) } : grid.animate([{ transform: "none", opacity: 1 }, { transform: "scale(1.06)", opacity: 0 }],
                 { duration: 150, easing: "ease-in", fill: "forwards" });
    const la = layer.animate(out ? [{ opacity: 1 }, { opacity: 1, offset: .3 }, { opacity: 0 }] : [{ opacity: 1 }, { opacity: 0 }], { duration: out ? LEAVE : 160, easing: "ease-in", fill: "forwards" }), cid = layer.__cid = (layer.__cid || 0) + 1;
    la.finished.catch(() => {}).then(() => {
      if (keep && gen === asideGen && layer.isConnected && !layer.scrollTop) { layer.remove(); ga.cancel(); la.cancel(); stash(was); }   // 1.0.403 perf: put aside, as it is (nothing changed while it faded)
      else cardsOut(layer);                          // (1.0.403: its clocks no longer watched)
      layer.remove();
    }) && setTimeout(() => { if (layer.__cid === cid && lp?.layer !== layer) layer.remove(); }, 2500);   // (1.0.403: never the same one, shown again meanwhile)
  }
  /* 1.0.403 perf: an overlay closed in its plain state (no search, folder, menu, sheet, editing, nothing added) can come back as it is */
  const search0 = L => L.search.parentElement; let deskQuiet = -1e9;
  const reusable = L => !L.desktop && !L.sheetOnly && !L.card && !L.menu && !L.sheet && !L.editing && !L.picker && (!L.search.value || L.wt) &&
    L.base != null && L.layer.childElementCount === L.base + (L.wt ? 1 : 0) && L.layer.getAttributeNames().every(n => n === "class" || n === "data-wt" || n === "data-wt-mv" || (n === "style" && L.pop)) && !L.search.parentElement?.hasAttribute("style");
  function stash(L) {
    wtOff(L);
    dropSpare();
    cardsOut(L.layer);                               // (put aside: its clocks unwatched, its timer ring stopped - all set again when it comes back)
    spare = { layer: L.layer, search: L.search, grid: L.grid, sug: L.sug, built: L.built, base: L.base, stale: false, pop: L.pop, pane: L.pane };
    spareT = setTimeout(dropSpare, 3 * 60000);      // (unused for 3 minutes: let go - the next one is built as before)
  }
  addEventListener("keydown", ev => {
    if (!lp || ev.key !== "Escape" || drag) return;
    if (lp.layer.querySelector(":scope > .lp-iconpick")) return;     // 1.0.405: the Change Icon popup has its own Esc - it closes only itself (not the Bookmarks sheet or the Launchpad too)
    if (lp.desktop && !lp.layer.contains(ev.target) && !lp.editing && !lp.sheet) return;   // the desktop: Esc elsewhere is not ours
    if (lp.picker?.edit) return;                    // renaming / adding in the folder manager: Esc is theirs
    if (lp.picker?.menu) { ev.preventDefault(); ev.stopPropagation(); lp.picker.menu.remove(); lp.picker.menu = null; return; }
    if (lp.sheet && ev.target?.closest?.(".lp-sheet")) { ev.preventDefault(); ev.stopPropagation(); closeSheet(); return; }
    if (ev.target?.isContentEditable || ev.target?.classList?.contains("lp-nt")) return;   // (a note: Esc stops writing)
    ev.preventDefault(); ev.stopPropagation();
    if (closeSheet() || closeMenu()) return;                             // Esc: an open menu or sheet first
    if (lp.wt && lp.search.value) { lp.search.value = ""; lp.wt.find(""); return; }
    if (lp.wt?.esc()) return;                        // (Edit ends first)
    if (lp.search.value) { lp.search.value = ""; render(true); return; }   // Esc: the search, the folder, editing, then close (1.0.403 perf: the icons kept)
    if (lp.editing && lp.card) { exitEdit(); return; }               // (editing in a folder: editing ends first - the folder stays)
    if (closeFolder() || exitEdit()) return;
    close();
  }, true);

  /* ---------------- the suggestion list: like the address bar ---------------- */
  let sugSeq = 0, sugTimer = 0;
  const GLYPH = {
    search: '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M15.5 15.5L21 21" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    go: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3 12h18M12 3c2.6 2.8 2.6 15.2 0 18M12 3c-2.6 2.8-2.6 15.2 0 18" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  };
  const SUB = { app: "App", tab: "Switch to Tab", bookmark: "Bookmark", history: "History", go: "Open Address", search: "Search the Web" };
  function suggest(raw, apps) {
    clearTimeout(sugTimer);
    if (!lp) return;
    if (!raw) { sugSeq++; lp.sug.textContent = ""; lp.sug.hidden = true;   // (1.0.641: a search already asked, answered now: not drawn under the apps)
      lp.rows = []; lp.sel = -1; return; }
    const seq = ++sugSeq;
    sugTimer = setTimeout(() => buildSuggest(raw, seq, (typeof apps === "function" ? apps() : apps) || []), 70);   // (1.0.404 perf: a list still to be matched - matched now)
  }
  const ask = (fn, arg) => new Promise(r => { try { fn(arg, x => { void chrome.runtime.lastError; r(x || []); }); } catch (e) { r([]); } });
  async function buildSuggest(raw, seq, apps = []) {
    const q = raw.toLowerCase(), rows = [], seen = new Set();
    const add = (kind, title, url, run) => {
      if (url) { const k = url.replace(/\/$/, ""); if (seen.has(k)) return; seen.add(k); }
      rows.push({ kind, title, url, run });
    };
    for (const n of apps.slice(0, 8)) add("app", nameOf(n), n.url, () => launch(n));   // your apps first, as in Spotlight
    const nApps = rows.length;
    if (looksLikeUrl(raw)) add("go", toUrl(raw).replace(/^https?:\/\//i, "").replace(/\/$/, ""), toUrl(raw), () => goTo(raw));
    const [tabs, marks, hist] = await Promise.all([
      ask((a, cb) => chrome.tabs.query(a, cb), { currentWindow: true }),
      ask((a, cb) => chrome.bookmarks.search(a, cb), raw),
      chrome.history?.search ? ask((a, cb) => chrome.history.search(a, cb), { text: raw, maxResults: 12, startTime: 0 }) : [],
    ]);
    if (seq !== sugSeq || !lp) return;
    const hit = (t, u) => (t || "").toLowerCase().includes(q) || (u || "").toLowerCase().includes(q);
    const web = u => /^(https?|file):/i.test(u || "");
    for (const t of tabs.filter(t => web(t.url) && hit(t.title, t.url)).slice(0, 3))
      add("tab", t.title || host(t.url), t.url, () => { chrome.tabs.update(t.id, { active: true }); close(); });
    for (const b of marks.filter(b => web(b.url)).slice(0, 4))
      add("bookmark", b.title || host(b.url), b.url, () => { openUrl(b.url); close(); });
    for (const h of hist.filter(h => web(h.url)).slice(0, 6))
      add("history", h.title || host(h.url), h.url, () => { openUrl(h.url, true); close(); });
    rows.splice(nApps + 8);
    add("search", raw, null, () => webSearch(raw));     // a web search is always there, last
    lp.rows = rows; lp.sel = -1;
    const box = lp.sug;
    box.textContent = "";
    rows.forEach((r, i) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "lp-row";
      const ic = document.createElement("span");
      ic.className = "lp-row-icon";
      if (r.kind === "app") { ic.classList.add("lp-row-app"); ic.appendChild(siteIcon(r.url, icon, "lp-row-fav")); }
      else if (r.url && r.kind !== "go") ic.appendChild(siteIcon(r.url, mini, "lp-row-fav"));
      else ic.innerHTML = GLYPH[r.kind] || GLYPH.search;
      const tx = document.createElement("span");
      tx.className = "lp-row-text";
      const t = document.createElement("span");
      t.className = "lp-row-title"; t.textContent = r.kind === "search" ? `"${r.title}"` : r.title;
      const u = document.createElement("span");
      u.className = "lp-row-sub";
      u.textContent = SUB[r.kind] + (r.url && r.kind !== "go" ? " — " + host(r.url) : "");
      tx.append(t, u);
      b.append(ic, tx);
      if (r.url && r.kind !== "app") b.appendChild(addButton(r.url, r.kind === "go" ? "" : r.title));
      if (r.kind === "app" && rows[i + 1] && rows[i + 1].kind !== "app") b.setAttribute("data-last-app", "");
      b.addEventListener("pointermove", () => { if (lp?.sel !== i) selectRow(i); });   // (1.0.560: moved onto it - not a list that came under a still pointer)
      b.addEventListener("click", ev => { ev.stopPropagation(); r.run(); });
      box.appendChild(b);
    });
    box.hidden = false;
  }
  function selectRow(i) {
    if (!lp) return;
    lp.sel = i;
    [...lp.sug.children].forEach((b, k) => b.toggleAttribute("data-sel", k === i));
    lp.sug.children[i]?.scrollIntoView({ block: "nearest" });
  }

  /* ---------------- iOS alert (deletes ask first) ---------------- */
  function askFirst(title, msg, okLabel, onOk) {   // in the Launchpad, or over the tab bar
    if (lp) return iosAlert(title, msg, okLabel, onOk);
    document.querySelector("#browser > .vos-alert")?.remove();
    const sheet = document.createElement("div");
    sheet.className = "lp-sheet lp-alert-veil vos-vars vos-alert";
    const box = document.createElement("div");
    box.className = "lp-alert";
    const h = document.createElement("div"); h.className = "lp-alert-title"; h.textContent = title;
    const p = document.createElement("div"); p.className = "lp-alert-msg"; p.textContent = msg;
    const row = document.createElement("div"); row.className = "lp-alert-btns";
    const no = document.createElement("button"); no.type = "button"; no.textContent = "Cancel";
    const ok = document.createElement("button"); ok.type = "button"; ok.textContent = okLabel; ok.className = "lp-alert-danger";
    const shut = () => { sheet.remove(); removeEventListener("keydown", key, true); };
    const key = ev => { if (ev.key === "Escape") { ev.stopPropagation(); ev.preventDefault(); shut(); } };
    no.onclick = ev => { ev.stopPropagation(); shut(); };
    ok.onclick = ev => { ev.stopPropagation(); shut(); onOk(); };
    row.append(no, ok); box.append(h, p, row); sheet.appendChild(box);
    sheet.addEventListener("pointerdown", ev => ev.stopPropagation());
    sheet.addEventListener("click", ev => { ev.stopPropagation(); if (ev.target === sheet) shut(); });
    addEventListener("keydown", key, true);
    (document.getElementById("browser") || document.body).appendChild(sheet);
    box.animate([{ transform: "scale(1.15)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 160, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" });   /* 1.0.401 perf: 220 -> 160 */
    setTimeout(() => no.focus(), 30);   // 1.0.469: Cancel - Enter never deletes by itself
  }
  function iosAlert(title, msg, okLabel, onOk) {
    closeSheet();
    const sheet = document.createElement("div");
    sheet.className = "lp-sheet lp-alert-veil";
    const box = document.createElement("div");
    box.className = "lp-alert";
    const h = document.createElement("div"); h.className = "lp-alert-title"; h.textContent = title;
    const p = document.createElement("div"); p.className = "lp-alert-msg"; p.textContent = msg;
    const row = document.createElement("div"); row.className = "lp-alert-btns";
    const no = document.createElement("button"); no.type = "button"; no.textContent = "Cancel";
    const ok = document.createElement("button"); ok.type = "button"; ok.textContent = okLabel; ok.className = "lp-alert-danger";
    no.onclick = ev => { ev.stopPropagation(); closeSheet(); };
    ok.onclick = ev => { ev.stopPropagation(); closeSheet(); onOk(); };
    row.append(no, ok);
    box.append(h, p, row);
    sheet.appendChild(box);
    sheet.addEventListener("click", ev => ev.stopPropagation());
    sheet.addEventListener("pointerdown", ev => ev.stopPropagation());
    lp.layer.appendChild(sheet);
    box.animate([{ transform: "scale(1.15)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 160, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" });   /* 1.0.401 perf: 220 -> 160 */
    lp.sheet = sheet; lp.layer.setAttribute("data-raised", "");
    setTimeout(() => no.focus(), 30);   // 1.0.469: Cancel - Enter never deletes by itself
  }
  /* 1.0.605: a name asked for, in the same alert */
  function askName(title, value, okLabel, onOk) {
    document.querySelector("#browser > .vos-alert")?.remove();
    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; if (tag === "button") e.type = "button"; return e; };
    const sheet = mk("div", "lp-sheet lp-alert-veil vos-vars vos-alert"), box = mk("div", "lp-alert"), i = mk("input", "lp-alert-in"), row = mk("div", "lp-alert-btns"), no = mk("button", "", "Cancel"), ok = mk("button", "lp-alert-ok", okLabel);
    i.type = "text"; i.value = value; i.maxLength = 40; i.placeholder = "Name"; i.spellcheck = false; i.setAttribute("aria-label", title);
    const can = () => { ok.disabled = !i.value.trim(); }, shut = () => sheet.remove(), go = () => { if (ok.disabled) return; const v = i.value; shut(); onOk(v); };
    no.onclick = shut; ok.onclick = go; i.addEventListener("input", can); can();
    for (const t of ["keydown", "keyup", "keypress"]) sheet.addEventListener(t, ev => { ev.stopPropagation(); if (t !== "keydown" || ev.isComposing) return; if (ev.key === "Escape") { ev.preventDefault(); shut(); } else if (ev.key === "Enter" && ev.target === i) { ev.preventDefault(); go(); } });
    for (const t of ["pointerdown", "contextmenu"]) sheet.addEventListener(t, ev => ev.stopPropagation()); sheet.addEventListener("click", ev => { ev.stopPropagation(); if (ev.target === sheet) shut(); });
    row.append(no, ok); box.append(mk("div", "lp-alert-title", title), i, row); sheet.append(box); (document.getElementById("browser") || document.body).appendChild(sheet);
    box.animate([{ transform: "scale(1.15)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 160, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" });
    i.focus({ preventScroll: true }); i.select();
  }
  function delBadge(run) {                          // the ⊖ on every icon and widget in editing mode
    const d = document.createElement("span");
    d.className = "lp-del"; d.title = "Remove";
    d.addEventListener("pointerdown", ev => ev.stopPropagation());
    d.addEventListener("click", ev => { ev.stopPropagation(); run(); });
    return d;
  }
  // 1.0.469: a delete can be undone - the notice after it has Undo (8 s): the bookmark (or the folder and all in it) comes back where it was
  function bmRestore(node, parentId, index) {
    return new Promise(res => chrome.bookmarks.create({ parentId, index, title: node.title, ...(node.url ? { url: node.url } : {}) }, async made => {
      if (chrome.runtime.lastError || !made) return res();
      for (const [i, k] of (node.children || []).entries()) await bmRestore(k, made.id, i);
      res();
    }));
  }
  // Vivaldi puts a deleted bookmark in its Trash: Undo moves that one back (its nickname, speed dial... kept); else made again
  function bmUndo(snap) {
    chrome.bookmarks.get(snap.id, got => {
      if (!chrome.runtime.lastError && got?.[0]) chrome.bookmarks.move(snap.id, { parentId: snap.parentId, index: snap.index }, () => { if (chrome.runtime.lastError) bmRestore(snap, snap.parentId, snap.index); });
      else bmRestore(snap, snap.parentId, snap.index);
    });
  }
  function askDelete(n) {
    const folder = isFolder(n), c = folder ? flat(items(n)).length : 0, name = nameOf(n);
    iosAlert(`Delete "${name}"?`, folder ? `The folder and its ${c} bookmark${c === 1 ? "" : "s"} will be deleted.` : "This bookmark will be deleted.", "Delete",
      () => chrome.bookmarks.getSubTree(n.id, tree => {
        const snap = !chrome.runtime.lastError && tree?.[0];
        const done = () => { if (chrome.runtime.lastError) return; if (snap) updateNotice(null, `"${name}" deleted`, folder ? "The folder and everything in it." : "", false, null, ["Undo", () => bmUndo(snap)]); };
        folder ? chrome.bookmarks.removeTree(n.id, done) : chrome.bookmarks.remove(n.id, done);
      }));
  }

  /* ---------------- editing mode: long-press, like iOS ---------------- */
  const LONG = 520;                                 // ms
  const writing = ev => ev.target === document.activeElement && ev.target.classList.contains("lp-nt");   // (in a note being written: the pointer selects text)
  function armLongPress(ev) {
    if (writing(ev) || !lp || lp.editing || lp.sheet || lp.search.value) return;
    if (ev.target.closest?.(".lp-searchbar, .lp-suggest, .lp-edge, .lp-menu, .lp-card-head, .lp-wg-btn, .lp-del")) return;
    const x = ev.clientX, y = ev.clientY, pid = ev.pointerId;
    const done = () => {
      clearTimeout(t);
      removeEventListener("pointermove", mv, true);
      removeEventListener("pointerup", done, true);
      removeEventListener("pointercancel", done, true);
    };
    const mv = e => { if (e.pointerId === pid && Math.hypot(e.clientX - x, e.clientY - y) > 6) done(); };
    const t = setTimeout(() => {
      done();
      if (!lp || drag) return;
      lp.swallow = true;                            // the release is not a click
      enterEdit();
    }, LONG);
    addEventListener("pointermove", mv, true);
    addEventListener("pointerup", done, true);
    addEventListener("pointercancel", done, true);
  }
  function enterEdit() {
    if (!lp || lp.editing) return;
    lp.editing = true;
    closeMenu();
    lp.layer.setAttribute("data-editing", "");
    if (lp.pop) popPlace();                          // 1.0.652: room for the row of edit buttons
    requestAnimationFrame(fitEdges);
  }
  /* the top buttons never cover the search field: short of room, only their icons */
  function fitEdges() {
    const L = lp?.layer;
    if (!L || !lp.editing || lp.pop) return;
    L.removeAttribute("data-edge-compact");
    const sb = L.querySelector(":scope > .lp-searchbar");
    sb?.style.removeProperty("width");
    const bar = sb?.getBoundingClientRect();
    const btns = r => [...L.querySelectorAll(`:scope > .lp-edge-${r} .lp-edge-btn`)].map(b => b.getBoundingClientRect()).filter(x => x.width);
    const room = () => { const l = btns("l"), rr = btns("r"); return [l.length ? Math.max(...l.map(x => x.right)) : -Infinity, rr.length ? Math.min(...rr.map(x => x.left)) : Infinity]; };
    if (!bar?.width) {                                               // 1.0.331: no search field (the desktop): only their icons when the two sides would meet
      const [l0, r0] = room(); if (l0 > r0 - 16) L.setAttribute("data-edge-compact", ""); return; }
    let [lx, rx] = room();
    if (lx <= bar.left - 12 && rx >= bar.right + 12) return;
    L.setAttribute("data-edge-compact", "");                      // first: only their icons
    [lx, rx] = room();
    if (lx <= bar.left - 12 && rx >= bar.right + 12) return;
    const cx = bar.left + bar.width / 2, half = Math.min(cx - lx, rx - cx) - 12;   // then: a shorter search field, still centred
    sb.style.setProperty("width", Math.max(120, Math.floor(half * 2)) + "px", "important");
  }
  { let fitRaf = 0; addEventListener("resize", () => { if (lp?.editing && !fitRaf) fitRaf = requestAnimationFrame(() => { fitRaf = 0; fitEdges(); }); }); }   // 1.0.405 perf: once a frame while the window is resized (it measures and writes)
  function exitEdit() {
    if (!lp?.editing) return false;
    lp.editing = false;
    lp.layer.removeAttribute("data-editing");
    if (lp.pop) popPlace();
    return true;
  }
  /* right-click menus: an icon on the left of every item (like macOS / iOS menus) */
  const MI = (d, fill) => `<svg class="lp-mi-ic" viewBox="0 0 24 24" fill="${fill ? "currentColor" : "none"}" stroke="${fill ? "none" : "currentColor"}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const MENU_ICONS = [                              // one thin line weight (as Vivaldi's own icons)
    [/^desktops$|^move to desktop/i, '<svg class="lp-mi-ic" viewBox="0 0 18 18" fill="currentColor" stroke="none"><rect x="1.5" y="7" width="7" height="4" rx="2"/><circle cx="12" cy="9" r="2"/><circle cx="16" cy="9" r="1.6" opacity="0.55"/></svg>'],   // (beta) the desktops: the tab bar's Desktops icon (this desktop a line, the others dots)
    [/^organizer$|^move to page|^swap with page|^new page$|^page \d$/i, MI('<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M9 5v14M5.7 8.5h1.2M5.7 11.500h1.2"/>')],   // 1.0.545
    // 1.0.553: no item without its icon
    [/^shake to$/i, MI('<rect x="7" y="6.5" width="10" height="11" rx="2"/><path d="M4 9v6M20 9v6"/>')],   // 1.0.666
    [/^minimize to$/i, MI('<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M12 8.500v6M9.300 12l2.700 2.700 2.700-2.700"/>')],   // 1.0.662
    [/^pin corners$/i, MI('<rect x="3.5" y="4.5" width="6" height="5" rx="1.5"/><rect x="14.5" y="4.5" width="6" height="5" rx="1.5"/><rect x="3.5" y="14.5" width="6" height="5" rx="1.5"/><rect x="14.5" y="14.5" width="6" height="5" rx="1.5"/>')],
    [/^divider/i, MI('<path d="M4 12h16"/><path d="M7 6.500h10M7 17.500h10" opacity=".4"/>')],
    [/^page size$/i, MI('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l4.500 4.500M8 10.500h5M10.500 8v5"/>')],   // 1.0.661
    [/^app icons$/i, MI('<circle cx="7.500" cy="7.500" r="3"/><circle cx="16.500" cy="7.500" r="3"/><circle cx="7.500" cy="16.500" r="3"/><circle cx="16.500" cy="16.500" r="3"/>')],
    [/^tab bar$/i, MI('<rect x="3.500" y="5" width="17" height="14" rx="2.500"/><path d="M3.500 10h17M7 7.500h4"/>')],
    [/^small$/i, MI('<rect x="9.500" y="7" width="5" height="10" rx="1.800"/>')],
    [/^medium$/i, MI('<rect x="7.500" y="5.500" width="9" height="13" rx="2.200"/>')],
    [/^large$/i, MI('<rect x="5" y="4" width="14" height="16" rx="2.800"/>')],
    [/^shared pages$/i, MI('<rect x="4.500" y="4.500" width="11" height="11" rx="2.500"/><path d="M19.500 9v8a2.500 2.500 0 0 1-2.500 2.500H9"/>')],
    [/^isolated pages$/i, MI('<rect x="6.500" y="6.500" width="11" height="11" rx="2.500"/>')],
    [/^turn (on|off) organizer$/i, MI('<path d="M12 4v7M7.500 6.500a7 7 0 1 0 9 0"/>')],
    [/^select( all| note)?$/i, MI('<circle cx="12" cy="12" r="8"/><path d="M8.500 12.300l2.400 2.400 4.800-5"/>')],   // 1.0.605
    [/^done selecting$/i, MI('<path d="M5 12.500l4.500 4.500L19 7.500"/>')],
    [/^(launchpad|all controls)$/i, MI('<rect x="4" y="4" width="6" height="6" rx="1.6"/><rect x="14" y="4" width="6" height="6" rx="1.6"/><rect x="4" y="14" width="6" height="6" rx="1.6"/><rect x="14" y="14" width="6" height="6" rx="1.6"/>')],   // 1.0.628
    [/^(edit )?controls$/i, MI('<rect x="3.500" y="5" width="17" height="6" rx="3"/><circle cx="17" cy="8" r="1"/><rect x="3.500" y="13" width="17" height="6" rx="3"/><circle cx="7" cy="16" r="1"/>')],
    [/^bento$/i, MI('<rect x="4" y="4" width="7" height="16" rx="1.800"/><rect x="13.500" y="4" width="6.500" height="7" rx="1.800"/><rect x="13.500" y="13" width="6.500" height="7" rx="1.800"/>')],
    [/^mission control$/i, MI('<rect x="3" y="9.500" width="9" height="5" rx="2.500"/><circle cx="15.500" cy="12" r="1.500"/><circle cx="20" cy="12" r="1.300"/>')],
    [/^open notes$/i, MI('<rect x="4" y="4.500" width="16" height="15" rx="3"/><path d="M8 9.500h8M8 13h8M8 16.200h4"/>')],
    [/^repair sync$/i, MI('<path d="M14.500 6.500a4 4 0 0 1 5-1l-2.600 2.600 1.500 1.500L21 7a4 4 0 0 1-5.500 5L8 19.500a2 2 0 0 1-3-3l7.500-7a4 4 0 0 1 2-3z"/>')],
    [/^(notes sync|sync now|sync notes)/i, MI('<path d="M5 9.500A7.500 7.500 0 0 1 19 9M19 5v4h-4M19 14.500A7.500 7.500 0 0 1 5 15M5 19v-4h4"/>')],
    [/^close$/i, MI('<path d="M7 7l10 10M17 7L7 17"/>')],             // 1.0.544: a window's buttons' menus
    [/^ai$/i, MI('<path d="M11 5l1.6 4.400L17 11l-4.400 1.600L11 17l-1.600-4.400L5 11l4.400-1.600zM18 15.500v4M16 17.500h4"/>')],   // 1.0.560
    [/^claude & chatgpt$/i, MI('<path d="M4 5h11v7H9l-3 2.500V12H4z"/><path d="M18 9h2v7.500h-2V19l-3-2.500H9.500"/>')],
    [/^minimize$/i, MI('<path d="M6 12h12"/>')],
    [/focus mode$/i, MI('<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3"/>')],
    [/^pin to the side/i, MI('<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><rect x="6" y="11.5" width="5.5" height="5" rx="1.2" fill="currentColor" stroke="none"/>')],
    [/^back to the desktop/i, MI('<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M8 15.5l6-6M9.8 9.2h4.5v4.5"/>')],
    [/^second hand$/i, MI('<circle cx="12" cy="12" r="8"/><path d="M12 14.500V6.500"/>')],
    [/^full screen$/i, MI('<path d="M5.500 5.500h10l-10 10z M18.500 18.500h-10l10-10z"/>', 1)],   // 1.0.547: as the green button's
    [/^exit full screen/i, MI('<path d="M11.200 11.200V3.700l-7.500 7.500z M12.800 12.800v7.500l7.500-7.500z"/>', 1)],
    [/^full screen on a new/i, MI('<rect x="3.500" y="5" width="13" height="12" rx="2.500"/><path d="M19.500 9v9a2.500 2.500 0 0 1-2.500 2.500H8"/><path d="M10 9v4M8 11h4"/>')],
    [/^light( mode)?$/i, MI('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>')],
    [/^dark( mode)?$/i, MI('<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor" stroke="none"/>')],   // macOS: a circle, its left half dark
    [/^dim$/i, MI('<circle cx="12" cy="12" r="7.5"/><path d="M12 4.5a7.5 7.5 0 0 1 0 15z" fill="currentColor" stroke="none" opacity="0.55"/>')],
    [/^blur$/i, MI('<circle cx="8" cy="9" r="3" opacity="0.5"/><circle cx="15.5" cy="10.5" r="4" opacity="0.75"/><circle cx="10" cy="16" r="3.2"/>')],
    [/^background$/i, MI('<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M6 16.5l4.3-4.6 3.2 3.2 2-2 3 3.4"/><circle cx="15.5" cy="9.5" r="1.4"/>')],
    [/^appearance$/i, MI('<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor" stroke="none"/>')],
    [/^follow system$/i, MI('<rect x="3.500" y="5" width="17" height="11" rx="2"/><path d="M9 20h6M12 16v4"/>')],
    [/^both modes/i, MI('<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="M20 4v12.5a3.5 3.5 0 0 1-3.5 3.5H4z" fill="currentColor" stroke="none"/>')],
    [/^cancel timer/i, MI('<circle cx="12" cy="12" r="8.5"/><path d="M9 9l6 6M15 9l-6 6"/>')],   // 1.0.546: the widgets
    [/^digital$/i, MI('<rect x="3" y="6" width="18" height="12" rx="3.5"/><path d="M8 10v4M12 10.5v.1M12 13.5v.1M16 10v4"/>')],
    [/^square$/i, MI('<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><path d="M12 7.5V12l3 2"/>')],
    [/^wide$/i, MI('<rect x="2.500" y="6" width="19" height="12" rx="4"/><path d="M12 8.800V12l2.600 1.600"/>')],
    [/^pills$/i, MI('<circle cx="12" cy="12" r="8.5"/><path d="M12 5.800v2M12 16.200v2M5.800 12h2M16.200 12h2"/>')],
    [/^(clock|numbers$)/i, MI('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>')],
    [/^bold \(/i, MI('<path d="M8 5.500h5a3.200 3.200 0 0 1 0 6.400H8zM8 11.900h6a3.300 3.300 0 0 1 0 6.600H8z"/>').replace('"1.6"', '"2.300"')],   // 1.0.566
    [/^highlight \(/i, MI('<path d="M8 13.500l7.500-8.500 4 3.500L12 17H8zM8 14l-2.500 3H11M4 20.500h16"/>')],
    [/^bullet points$/i, MI('<path d="M9.500 7H20M9.500 12H20M9.500 17H20"/><g fill="currentColor" stroke="none"><circle cx="5" cy="7" r="1.5"/><circle cx="5" cy="12" r="1.5"/><circle cx="5" cy="17" r="1.5"/></g>')],   // 1.0.547: the Organizer's menu
    [/^claude$/i, MI('<path d="m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z"/>', true)],   // 1.0.619: the official logos
    [/^chatgpt$/i, MI('<path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"/>', true)],
    [/^(claude|chatgpt)$/i, MI('<path d="M5 6h14a1.500 1.500 0 0 1 1.500 1.500v8A1.500 1.500 0 0 1 19 17h-6l-4 3.500V17H5a1.500 1.500 0 0 1-1.500-1.500v-8A1.500 1.500 0 0 1 5 6z"/>')],
    [/^location$/i, MI('<path d="M12 20.500s6.500-5.700 6.500-10.500a6.500 6.500 0 0 0-13 0c0 4.800 6.500 10.500 6.500 10.500z"/><circle cx="12" cy="10" r="2.300"/>')],
    [/^clear completed$/i, MI('<path d="M4 6.500l1.700 1.700L8.800 5M4 14.500l1.700 1.700 3.100-3.200M12.500 7H20M14 13l5.500 5.500M19.500 13L14 18.500"/>')],   // 1.0.658: every line of the notes' menus
    [/^indent \(/i, MI('<path d="M4 5.500h16M11 12h9M11 18.500h9M4 9.500l3.500 3L4 15.500"/>')],
    [/^outdent \(/i, MI('<path d="M4 5.500h16M11 12h9M11 18.500h9M7.500 9.500L4 12.500l3.500 3"/>')],
    [/^bigger \(/i, MI('<path d="M3 18.500L8.500 5 14 18.500M4.900 14h7.200M18.500 6v6M15.500 9h6"/>')],
    [/^smaller \(/i, MI('<path d="M3 18.500L8.500 5 14 18.500M4.900 14h7.200M15.500 9h6"/>')],
    [/^default \(/i, MI('<path d="M5.500 18.500L12 4.500l6.500 14M7.800 13.500h8.400"/>')],
    [/^(select note|select all|done selecting)$/i, MI('<circle cx="12" cy="12" r="8"/><path d="M8.500 12.200l2.500 2.500 4.700-5"/>')],
    [/^all notes$/i, MI('<path d="M9 7h11M9 12h11M9 17h11M4.500 7v.1M4.500 12v.1M4.500 17v.1"/>')],
    [/^text size$/i, MI('<path d="M3 18.500L8 6l5 12.500M4.700 14.500h6.600M14.500 18.500l3-8 3 8M15.600 15.800h3.800"/>')],   // 1.0.556
    [/^bigger/i, MI('<circle cx="12" cy="12" r="8.5"/><path d="M12 8.300v7.400M8.300 12h7.400"/>')],
    [/^smaller/i, MI('<circle cx="12" cy="12" r="8.5"/><path d="M8.300 12h7.400"/>')],
    [/^default/i, MI('<path d="M5.500 9.500A7.300 7.300 0 1 1 5 14M5 5v4.500h4.500"/>')],
    [/^size$/i, MI('<path d="M4 12h16M7 9l-3 3 3 3M17 9l3 3-3 3"/>')],
    [/^floating$/i, MI('<rect x="3.500" y="5" width="17" height="14" rx="2.500"/><rect x="6" y="8" width="4" height="8" rx="1.500"/>')],
    [/^hide on launchpad$/i, MI('<path d="M4 5v14M20 12H9M13 8l-4 4 4 4"/>')],
    [/^auto-hide$/i, MI('<path d="M4 5v14M20 12H9M13 8l-4 4 4 4"/>')],
    [/^bar$/i, MI('<rect x="3.500" y="5" width="17" height="14" rx="2.500"/><path d="M9 5v14"/>')],
    [/^pages( across desktops)?$/i, MI('<rect x="5.500" y="3.500" width="13" height="7" rx="2"/><rect x="5.500" y="13.500" width="13" height="7" rx="2"/>')],
    [/^minimize into$/i, MI('<path d="M12 4v9M8.500 9.500L12 13l3.500-3.500M5 18.500h14"/>')],
    [/^swap with desktop$/i, MI('<path d="M7 7h12l-3-3M17 17H5l3 3"/>')],
    [/^windows and tabs$/i, '<svg class="lp-mi-ic" viewBox="0 0 18 18" fill="currentColor" stroke="none"><path d="M5 14.300a3.700 3.700 0 0 1-.500-7.360A4.700 4.700 0 0 1 13.400 7.500a3.420 3.420 0 0 1-.200 6.800z"/></svg>'],   // 1.0.639
    [/^(calendar|date)$/i, MI('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>')],
    [/^(timer|set time)$/i, MI('<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4M9.5 3h5"/>')],
    [/^notes$/i, MI('<path d="M9 7h11M9 12h11M9 17h11M4.500 7v.1M4.500 12v.1M4.500 17v.1"/>')],
    [/^(sticky|new|show) note$/i, MI('<path d="M5 5h14v9l-5 5H5z"/><path d="M14 19v-5h5"/>')],
    [/^dim wallpaper/i, MI('<circle cx="12" cy="12" r="7.5"/><path d="M12 4.5a7.5 7.5 0 0 1 0 15z" fill="currentColor" stroke="none" opacity="0.55"/>')],
    [/^blur wallpaper/i, MI('<circle cx="8" cy="9" r="3" opacity="0.5"/><circle cx="15.5" cy="10.5" r="4" opacity="0.75"/><circle cx="10" cy="16" r="3.2"/>')],
    [/^themes? settings/i, MI('<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.1 0 1.7-.9 1.4-1.8-.4-1 .3-2.2 1.4-2.2H17a3.5 3.5 0 0 0 3.5-3.5c0-5.2-3.8-9.5-8.5-9.5z"/><circle cx="7.8" cy="11" r="1.1"/><circle cx="10.5" cy="7.3" r="1.1"/><circle cx="15" cy="7.8" r="1.1"/>')],
    [/^back$/i, MI('<path d="M14.5 6l-6 6 6 6"/>')],
    [/^change icon/i, MI('<rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><path d="M7 16l3.2-3.6 2.6 2.6 1.7-1.8L17 16"/><circle cx="15" cy="8.7" r="1.3"/>')],
    [/site's icon/i, MI('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.6 2.4 14.4 0 17M12 3.5c-2.4 2.6-2.4 14.4 0 17"/>')],
    [/^open in new|new tab|new window/i, MI('<rect x="3.5" y="5" width="13" height="12" rx="2.5"/><path d="M19.5 9v9a2.5 2.5 0 0 1-2.5 2.5H8"/><path d="M10 9v4M8 11h4"/>')],
    [/^open launchpad/i, MI('<rect x="4" y="4" width="6" height="6" rx="1.6"/><rect x="14" y="4" width="6" height="6" rx="1.6"/><rect x="4" y="14" width="6" height="6" rx="1.6"/><rect x="14" y="14" width="6" height="6" rx="1.6"/>')],
    [/^open/i, MI('<path d="M14 4h6v6M20 4l-8.5 8.5"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>')],
    [/^(edit home|done editing)/i, MI('<rect x="4" y="4" width="6" height="6" rx="1.6"/><rect x="14" y="4" width="6" height="6" rx="1.6"/><rect x="4" y="14" width="6" height="6" rx="1.6"/><path d="M14.5 19.5l1-3 4-4 2 2-4 4z"/>')],
    [/rename|edit/i, MI('<path d="M4 20l1.2-4.2L16.5 4.5a2 2 0 0 1 2.8 0l.2.2a2 2 0 0 1 0 2.8L8.2 18.8z"/><path d="M14 7l3 3"/>')],
    [/^copy/i, MI('<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>')],
    [/delete|remove/i, MI('<path d="M4.5 7h15M10 4h4M6.5 7l.9 12a2 2 0 0 0 2 1.8h5.2a2 2 0 0 0 2-1.8l.9-12M10 11v6M14 11v6"/>')],
    [/folder|show in launchpad|show "/i, MI('<path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h3.5l2 2H18a2.5 2.5 0 0 1 2.5 2.5v8A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5z"/>')],
    [/bookmark/i, MI('<path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z"/>')],
    [/add website|add to launchpad/i, MI('<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>')],
    [/widget/i, MI('<rect x="4" y="4" width="7" height="7" rx="1.8"/><rect x="13" y="4" width="7" height="7" rx="1.8"/><rect x="4" y="13" width="7" height="7" rx="1.8"/><path d="M16.5 14v5M14 16.5h5"/>')],
    [/wallpaper/i, MI('<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M6 16.5l4.3-4.6 3.2 3.2 2-2 3 3.4"/><circle cx="15.5" cy="9.5" r="1.4"/>')],
    [/update/i, MI('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.6 4.6v4.2h-4.2"/>')],
    [/settings/i, MI('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>')],
    [/^\d+ (min|h)$/i, MI('<circle cx="12" cy="12.5" r="7.5"/><path d="M12 12.5V8.6"/>')],
    [/^settings/i, MI('<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M6 18l1.6-1.6M16.4 7.6L18 6"/>')],   // 1.0.405: a gear
    [/sleep/i, MI('<path d="M19.5 14.2A7.5 7.5 0 1 1 9.8 4.5a6 6 0 0 0 9.7 9.7z"/>')],   // 1.0.405: a moon
    [/^never$|^off$/i, MI('<circle cx="12" cy="12" r="8"/><path d="M6.4 6.4l11.2 11.2"/>')],
  ];
  const BLANK_IC = '<svg class="lp-mi-ic" viewBox="0 0 24 24"></svg>';
  function menuLabel(b, label) {                    // an icon on the left, then the words
    const ic = (MENU_ICONS.find(([re]) => re.test(label)) || [null, BLANK_IC])[1];
    b.innerHTML = ic;
    const t = document.createElement("span"); t.className = "lp-mi-text"; t.textContent = label.replace(/\s*(…|\.\.\.)$/, "");   // 1.0.432: no "…" in the menus
    b.appendChild(t);
  }
  const ICON = {                                    // one thin line weight
    update: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.6 4.6v4.2h-4.2"/></svg>',
    globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.6 2.4 14.4 0 17M12 3.5c-2.4 2.6-2.4 14.4 0 17"/></svg>',
    wall: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M6 16.5l4.3-4.6 3.2 3.2 2-2 3 3.4"/><circle cx="15.8" cy="9" r="1.4"/></svg>',
    folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h3.5l2 2H18a2.5 2.5 0 0 1 2.5 2.5v8A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5z"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5.5v13M5.5 12h13"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 12.5l4.3 4.3 8.7-9.3"/></svg>',
    widget: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="7.5" height="7.5" rx="2.2"/><rect x="13" y="3.5" width="7.5" height="7.5" rx="3.75"/><rect x="3.5" y="13" width="17" height="7.5" rx="2.2"/></svg>',
  };
  function edges(desk) {                                // auto-hidden: they slide in at the edge (always, in editing mode)
    const mk = (side, list) => {
      const e = document.createElement("div");
      e.className = "lp-edge lp-edge-" + side;
      for (const [label, glyph, run, cls] of list) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "lp-edge-btn" + (cls ? " " + cls : ""); b.title = label;
        b.innerHTML = glyph;
        const l = document.createElement("span"), v = /^(\S+)(  v.+)$/.exec(label); l.textContent = v ? v[1] : label; if (v) l.append(Object.assign(document.createElement("i"), { textContent: v[2] }));   // (the version apart: the popup has no room for it)
        b.appendChild(l);
        b.addEventListener("click", ev => { ev.stopPropagation(); run(); });
        e.appendChild(b);
      }
      e.addEventListener("pointerdown", ev => ev.stopPropagation());
      e.addEventListener("click", ev => ev.stopPropagation());
      return e;
    };
    return [mk("l", [["Folder", ICON.folder, folderPicker], ...(!desk ? [] : [["Wallpaper", ICON.wall, () => { const b = lp?.layer.querySelector('.lp-edge-btn[title="Wallpaper"]')?.getBoundingClientRect(); wallpaperMenu(b ? b.left : 40, b ? b.bottom + 8 : 120); }],
                     ["Update" + (window.vosVersion ? "  v" + window.vosVersion : ""), ICON.update, () => checkUpdate(true)]])]),   // (1.0.652: these two only on the desktop)
            mk("r", [["Websites", ICON.globe, siteGallery], ["Widgets", ICON.widget, widgetGallery], ["Done", ICON.check, exitEdit, "lp-edge-done"]])];
  }

  /* ---------------- which folder is the Launchpad (saved) ---------------- */
  function sheetBox(cls, title, onDone, left) {     // an iOS sheet: a title, Done, and maybe a button on the left
    closeSheet(); closeMenu();
    const sheet = document.createElement("div");
    sheet.className = "lp-sheet";
    const box = document.createElement("div");
    box.className = "lp-ios " + cls;
    const head = document.createElement("div");
    head.className = "lp-ios-head";
    const h = document.createElement("div"); h.className = "lp-ios-title"; h.textContent = title;
    const d = document.createElement("button"); d.type = "button"; d.className = "lp-ios-done"; d.textContent = "Done";
    d.onclick = ev => { ev.stopPropagation(); closeSheet(); onDone?.(); };
    head.append(h, d);
    if (left) {
      const box2 = document.createElement("div"); box2.className = "lp-ios-left";
      for (const [label, fn] of Array.isArray(left[0]) ? left : [left]) {
        const l = document.createElement("button"); l.type = "button"; l.textContent = label;
        l.onclick = ev => { ev.stopPropagation(); fn(); };
        box2.appendChild(l);
      }
      head.appendChild(box2);
    }
    const body = document.createElement("div"); body.className = "lp-ios-body";
    box.append(head, body);
    { // a scroll bar only while scrolling, over the content (the content goes edge to edge under it)
      const thumb = document.createElement("div"); thumb.className = "lp-ios-thumb"; box.appendChild(thumb);
      body.addEventListener("scroll", () => {
        const h = body.clientHeight, sh = body.scrollHeight;
        if (sh <= h + 1) return;
        const th = Math.max(32, h * h / sh);
        thumb.style.height = Math.round(th) + "px";
        thumb.style.top = Math.round(body.offsetTop + 3 + (h - th - 6) * body.scrollTop / (sh - h)) + "px";
        thumb.setAttribute("data-on", "");
        clearTimeout(thumb.__t); thumb.__t = setTimeout(() => thumb.removeAttribute("data-on"), 900);
      }, { passive: true });
    }
    sheet.appendChild(box);
    sheet.addEventListener("click", ev => { ev.stopPropagation(); if (ev.target === sheet) closeSheet(); });
    sheet.addEventListener("pointerdown", ev => ev.stopPropagation());
    lp.layer.appendChild(sheet);
    box.animate([{ transform: "translateY(24px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 190, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" });   /* 1.0.401 perf: 260 -> 190 */
    lp.sheet = sheet; lp.layer.setAttribute("data-raised", "");
    return body;
  }
  /* ---------------- Bookmarks: a manager in columns, like the Finder ----------------
     a folder opens in the next column; a bookmark shows its details (name and
     address, edited in place) · double-click: a folder is renamed, a bookmark
     opens · Enter: rename · drag: onto a folder = into it (hold to open it),
     above / below a row = next to it, a column's empty space = into that folder ·
     right-click: everything else · Show in Launchpad: that folder is the Launchpad */
  async function folderPicker() {
    if (!lp) return;
    const P = { edit: false, menu: null, path: null, sel: null, draft: null, confirm: null, renameId: null };
    const body = sheetBox("lp-finder", "Bookmarks", null, [["New Folder", () => newFolder()], ["New Bookmark", () => newBookmark()]]);
    lp.picker = P;
    body.classList.add("lp-finder-body");
    const cols = document.createElement("div"); cols.className = "lp-cols";
    const foot = document.createElement("div"); foot.className = "lp-finder-foot";
    body.append(cols, foot);
    const perm = n => !n || n.id === "0" || n.parentId === "0";        // Vivaldi's own top folders
    const isTrash = n => n && (n.trash || (n.parentId === "0" && /^trash$/i.test(n.title || "")));
    const kids = n => (n?.children || []).filter(c => !isTrash(c));
    const node = id => P.byId?.get(id);
    const folderOfSel = () => {                       // the folder new items go into
      const s = node(P.sel);
      if (s && !s.url) return s;
      if (s?.url) return node(s.parentId);
      return node(P.path?.[P.path.length - 1]) || P.bar;
    };
    const launchId = () => chosen || P.bar?.id;
    const setLaunch = f => {
      chosen = f.id === P.bar?.id ? null : f.id;
      if (chosen) vstore.set(LP_FOLDER, chosen); else vstore.del(LP_FOLDER);
      closeFolder(true);
      if (lp) lp.search.value = "";
      refresh();
    };

    async function draw() {
      if (!lp || lp.picker !== P || P.edit) return;
      const [tree, bar] = await Promise.all([bm("getTree"), loadBar()]);
      if (!lp || lp.picker !== P || P.edit || !tree?.[0]) return;
      const byId = new Map();
      const index = n => { byId.set(n.id, n); (n.children || []).forEach(index); };
      index(tree[0]);
      P.byId = byId; P.bar = bar; P.root = tree[0];
      if (!P.path) {                                   // the first time: open the way to the Launchpad's folder
        const chain = [];
        for (let n = byId.get(launchId()); n && n.id !== "0"; n = byId.get(n.parentId)) chain.unshift(n.id);
        P.path = chain; P.sel = launchId();
      }
      const ok = [];                                   // what was deleted / moved away is left out
      for (const id of P.path) { const n = byId.get(id); if (!n || n.url || (ok.length ? n.parentId !== ok[ok.length - 1] : n.parentId !== "0")) break; ok.push(id); }
      P.path = ok;
      if (P.sel && !byId.has(P.sel)) P.sel = P.path[P.path.length - 1] || null;
      cols.textContent = "";
      [tree[0], ...P.path.map(id => byId.get(id))].forEach((f, i) => cols.appendChild(column(f, i)));
      const s = byId.get(P.sel);
      if (P.draft) cols.appendChild(details(null));
      else if (s?.url) cols.appendChild(details(s));
      cols.scrollLeft = cols.scrollWidth;
      drawFoot();
      if (!P.draft && !body.contains(document.activeElement)) body.closest(".lp-ios")?.focus({ preventScroll: true });   // for Enter / Delete
      if (P.renameId) {
        const r = cols.querySelector(`.lp-frow[data-id="${CSS.escape(P.renameId)}"]`);
        P.renameId = null;
        if (r) { r.scrollIntoView({ block: "nearest", inline: "nearest" }); rename(r, byId.get(r.dataset.id)); }
      }
    }
    P.draw = draw;

    function column(f, i) {
      const c = document.createElement("div");
      c.className = "lp-col"; c.dataset.id = f.id; c.__i = i;
      const active = P.sel && node(P.sel)?.parentId === f.id;
      for (const n of kids(f)) {
        const r = document.createElement("div");
        r.className = "lp-frow" + (n.url ? "" : " lp-frow-folder");
        r.dataset.id = n.id; r.tabIndex = -1;
        const ic = document.createElement("span"); ic.className = "lp-frow-icon";
        if (n.url) ic.appendChild(siteIcon(n.url, mini, "lp-frow-fav")); else ic.innerHTML = ICON.folder;
        const t = document.createElement("span"); t.className = "lp-frow-title"; t.textContent = nameOf(n);
        r.append(ic, t);
        if (!n.url && n.id === launchId()) { const b = document.createElement("span"); b.className = "lp-frow-badge"; b.title = "The Launchpad"; b.textContent = "Launchpad"; r.appendChild(b); }
        if (!n.url) { const ch = document.createElement("span"); ch.className = "lp-frow-chev"; ch.textContent = "›"; r.appendChild(ch); }
        const on = P.sel === n.id || P.path[i] === n.id;
        if (on) r.setAttribute(active && P.sel === n.id ? "data-sel" : "data-path", "");
        r.addEventListener("click", ev => {
          ev.stopPropagation();
          if (P.justDragged || P.edit) return;
          P.draft = null; P.confirm = null;
          P.path = P.path.slice(0, i).concat(n.url ? [] : [n.id]);
          P.sel = n.id;
          draw();
        });
        r.addEventListener("dblclick", ev => {
          ev.stopPropagation();
          if (n.url) { openUrl(n.url); close(); } else if (!perm(n)) rename(r, n);
        });
        r.addEventListener("contextmenu", ev => { ev.preventDefault(); ev.stopPropagation(); openMenu(n, f, ev.clientX, ev.clientY); });
        r.addEventListener("pointerdown", ev => rowDown(ev, r, n));
        c.appendChild(r);
      }
      if (!kids(f).length) { const e = document.createElement("div"); e.className = "lp-col-empty"; e.textContent = "Empty"; c.appendChild(e); }
      c.addEventListener("contextmenu", ev => { if (ev.target !== c && !ev.target.classList.contains("lp-col-empty")) return; ev.preventDefault(); ev.stopPropagation(); openMenu(null, f, ev.clientX, ev.clientY); });
      c.addEventListener("click", ev => {             // its empty space: that folder is selected
        if (ev.target !== c && !ev.target.classList.contains("lp-col-empty")) return;
        if (f.id === "0") return;
        P.path = P.path.slice(0, i); P.sel = f.id; P.draft = null; draw();
      });
      return c;
    }

    /* a bookmark's details: its icon, name and address - edited in place */
    function details(n) {
      const d = document.createElement("div");
      d.className = "lp-col lp-col-details";
      const big = document.createElement("div"); big.className = "lp-det-icon";
      if (n) big.appendChild(siteIcon(n.url, icon, "lp-favicon")); else big.innerHTML = GLYPH.go;
      if (n?.url) { big.classList.add("lp-det-icon-pick"); big.title = "Click to choose an icon"; big.addEventListener("click", ev => { ev.stopPropagation(); iconPicker(n.url, n.title, () => draw()); }); }
      const form = document.createElement("form"); form.className = "lp-det-form";
      const field = (label, value, ph) => {
        const l = document.createElement("label"); l.className = "lp-field";
        const s = document.createElement("span"); s.textContent = label;
        const i = document.createElement("input"); i.value = value || ""; i.placeholder = ph || ""; i.spellcheck = false;
        i.addEventListener("focus", () => { P.edit = true; });
        l.append(s, i); form.appendChild(l);
        return i;
      };
      const name = field("Name", n?.title, "Name");
      const addr = field("Address", n?.url, "example.com");
      const fix = u => { u = u.trim(); if (u && !/^[a-z][a-z0-9+.-]*:/i.test(u)) u = "https://" + u; try { if (u) new URL(u); return u; } catch (e) { return null; } };
      const row = document.createElement("div"); row.className = "lp-det-btns";
      const btn = (label, cls, fn, type = "button") => { const b = document.createElement("button"); b.type = type; b.className = "lp-btn " + (cls || ""); b.textContent = label; if (fn) b.onclick = ev => { ev.stopPropagation(); fn(); }; row.appendChild(b); return b; };
      addr.addEventListener("input", () => addr.setCustomValidity(""));
      if (n) {
        const save = async () => {
          const ch = {}, t = name.value.trim(), u = fix(addr.value);
          if (u === null) { addr.setCustomValidity("Not a web address"); addr.reportValidity(); return false; }
          if (t !== (n.title || "")) ch.title = t;
          if (u && u !== n.url) ch.url = u;
          P.edit = false;
          if (ch.url) moveIcon(n.url, ch.url);                       // your icon goes with it
          if (Object.keys(ch).length) await bm("update", n.id, ch);
          return true;
        };
        let cancelling = false;
        for (const i of [name, addr]) i.addEventListener("blur", () => setTimeout(() => { if (cancelling) { cancelling = false; return; } if (!form.contains(document.activeElement)) save().then(ok => ok && draw()); }, 0));
        form.onsubmit = ev => { ev.preventDefault(); save().then(ok => ok && draw()); };
        // looking at it: Open / New Tab; editing it: Cancel / Save
        const bOpen = btn("Open", "lp-btn-main", () => { openUrl(n.url); close(); });
        const bTab = btn("New Tab", "", () => { openUrl(n.url, true); close(); });
        const bCancel = btn("Cancel", "", () => { name.value = n.title || ""; addr.value = n.url || ""; addr.setCustomValidity(""); P.edit = false; document.activeElement?.blur?.(); editing(false); });
        bCancel.addEventListener("pointerdown", () => { cancelling = true; });   // (before the field's blur: nothing saved)
        const bSave = btn("Save", "lp-btn-main", null, "submit");
        const shown = (b, on) => b.style.setProperty("display", on ? "" : "none", "important");
        const editing = on => { shown(bOpen, !on); shown(bTab, !on); shown(bCancel, on); shown(bSave, on); };
        editing(false);
        for (const i of [name, addr]) i.addEventListener("focus", () => editing(true));
      } else {                                         // a new bookmark, not saved yet
        name.addEventListener("focus", () => { P.edit = true; });
        form.onsubmit = async ev => {
          ev.preventDefault();
          const u = fix(addr.value);
          if (!u) { addr.setCustomValidity("Not a web address"); addr.reportValidity(); return; }
          const b = await bm("create", { parentId: P.draft.parentId, title: name.value.trim() || host(u), url: u });
          P.draft = null; P.edit = false;
          if (b) P.sel = b.id;
          draw();
        };
        btn("Cancel", "", () => { P.draft = null; P.edit = false; draw(); });
        btn("Add", "lp-btn-main", null, "submit");
        setTimeout(() => addr.focus(), 40);
      }
      form.appendChild(row);
      form.addEventListener("keydown", ev => {
        if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); P.edit = false; P.draft = null; document.activeElement?.blur?.(); draw(); }
      });
      d.append(big, form);
      return d;
    }

    /* the bar at the bottom: where you are, and Show in Launchpad (or a delete to confirm) */
    function drawFoot() {
      foot.textContent = "";
      if (P.confirm) {
        const n = P.confirm, total = n.url ? 0 : flat(kids(n)).length;
        const t = document.createElement("span"); t.className = "lp-foot-ask";
        t.textContent = n.url ? `Delete "${nameOf(n)}"?` : `Delete "${nameOf(n)}"${total ? ` and its ${total} bookmark${total === 1 ? "" : "s"}` : ""}?`;
        const no = document.createElement("button"); no.type = "button"; no.className = "lp-btn"; no.textContent = "Cancel";
        const yes = document.createElement("button"); yes.type = "button"; yes.className = "lp-btn lp-btn-danger"; yes.textContent = "Delete";
        no.onclick = ev => { ev.stopPropagation(); P.confirm = null; drawFoot(); };
        yes.onclick = ev => {
          ev.stopPropagation();
          P.confirm = null;
          if (!n.url && (n.id === chosen)) setLaunch(P.bar || n);
          if (n.url) chrome.bookmarks.remove(n.id, () => { void chrome.runtime.lastError; draw(); });
          else chrome.bookmarks.removeTree(n.id, () => { void chrome.runtime.lastError; draw(); });
        };
        foot.append(t, no, yes);
        setTimeout(() => yes.focus(), 20);
        return;
      }
      const crumbs = document.createElement("span"); crumbs.className = "lp-foot-path";
      crumbs.textContent = P.path.map(id => nameOf(node(id))).join("  ›  ") || "Bookmarks";
      foot.appendChild(crumbs);
      const f = folderOfSel();
      if (f && f.id !== "0") {
        const b = document.createElement("button"); b.type = "button";
        const on = f.id === launchId();
        b.className = "lp-btn " + (on ? "lp-btn-on" : "lp-btn-main");
        b.textContent = on ? `✓ "${nameOf(f)}" is the Launchpad` : `Show "${nameOf(f)}" in Launchpad`;
        b.disabled = on;
        b.onclick = ev => { ev.stopPropagation(); setLaunch(f); setTimeout(draw, 60); };
        foot.appendChild(b);
      }
    }

    /* rename in place (a folder or a bookmark) */
    function rename(r, n) {
      if (P.edit || !n || perm(n)) return;
      P.edit = true; closeMenuP();
      const t = r.querySelector(".lp-frow-title");
      const i = document.createElement("input");
      i.className = "lp-ios-input lp-frow-input"; i.value = n.title || ""; i.spellcheck = false;
      t.replaceWith(i);
      i.focus(); i.select();
      let done = false;
      const finish = save => {
        if (done) return; done = true;
        const v = i.value.trim();
        P.edit = false;
        if (save && v && v !== n.title) bm("update", n.id, { title: v }).then(draw); else draw();
      };
      i.addEventListener("keydown", ev => {
        ev.stopPropagation();
        if (ev.key === "Enter") { ev.preventDefault(); finish(true); }
        if (ev.key === "Escape") { ev.preventDefault(); finish(false); }
      });
      i.addEventListener("blur", () => finish(true));
      for (const e of ["pointerdown", "click", "dblclick"]) i.addEventListener(e, ev => ev.stopPropagation());
    }
    async function newFolder(parent) {
      const p = parent || folderOfSel();
      if (!p) return;
      const f = await bm("create", { parentId: p.id, title: "New Folder" });
      if (!f) return;
      const chain = [];
      for (let n = node(p.id); n && n.id !== "0"; n = node(n.parentId)) chain.unshift(n.id);
      P.path = chain; P.sel = f.id; P.draft = null; P.renameId = f.id; P.edit = false;
      draw();
    }
    function newBookmark(parent) {
      const p = parent || folderOfSel();
      if (!p) return;
      const chain = [];
      for (let n = node(p.id); n && n.id !== "0"; n = node(n.parentId)) chain.unshift(n.id);
      P.path = chain; P.sel = p.id; P.draft = { parentId: p.id }; P.edit = false; P.confirm = null;
      draw().then(() => { P.edit = true; });
    }

    /* right-click */
    function closeMenuP() { P.menu?.remove(); P.menu = null; }
    function openMenu(n, f, x, y) {
      closeMenuP();
      if (P.edit) return;
      const m = document.createElement("div");
      m.className = "lp-menu";
      const add = (label, fn, cls) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "lp-menu-item" + (cls ? " " + cls : ""); menuLabel(b, label);
        b.addEventListener("click", ev => { ev.stopPropagation(); closeMenuP(); fn(); });
        m.appendChild(b);
      };
      const sep = () => { const d = document.createElement("div"); d.className = "lp-menu-sep"; m.appendChild(d); };
      const rowOf = id => cols.querySelector(`.lp-frow[data-id="${CSS.escape(id)}"]`);
      if (n?.url) {
        add("Open", () => { openUrl(n.url); close(); });
        add("Open in New Tab", () => { openUrl(n.url, true); close(); });
        add("Add to Launchpad", () => addToLaunchpad(n.url, n.title));
        sep();
        add("Rename", () => { const r = rowOf(n.id); if (r) rename(r, n); });
        add("Edit Address…", () => {
          const chain = [];
          for (let x = node(n.parentId); x && x.id !== "0"; x = node(x.parentId)) chain.unshift(x.id);
          P.path = chain; P.sel = n.id; P.draft = null;
          draw().then(() => { const i = cols.querySelectorAll(".lp-col-details input")[1]; i?.focus(); i?.select(); });
        });
        add("Change Icon…", () => iconPicker(n.url, n.title, () => draw()));
        if (ownIcon(n.url)) add("Use the Site's Icon", () => { setIcon(n.url, null); tagIcon(n.url, null); draw(); });
        add("Copy Address", () => navigator.clipboard?.writeText(n.url).catch(() => {}));
        sep();
        add("Delete", () => { P.confirm = n; drawFoot(); }, "lp-danger");
      } else if (n) {
        add("Open", () => { const r = rowOf(n.id); r?.click(); });
        add("Show in Launchpad", () => { setLaunch(n); setTimeout(draw, 60); });
        sep();
        add("New Folder Inside", () => newFolder(n));
        add("New Bookmark Inside…", () => newBookmark(n));
        if (!perm(n)) {
          add("Rename", () => { const r = rowOf(n.id); if (r) rename(r, n); });
          sep();
          add("Delete Folder", () => { P.confirm = n; drawFoot(); }, "lp-danger");
        }
      } else if (f && f.id !== "0") {
        add("New Folder", () => newFolder(f));
        add("New Bookmark…", () => newBookmark(f));
        add("Show in Launchpad", () => { setLaunch(f); setTimeout(draw, 60); });
      } else return;
      m.addEventListener("pointerdown", ev => ev.stopPropagation());
      m.addEventListener("click", ev => ev.stopPropagation());
      lp.sheet.appendChild(m);
      const w = m.offsetWidth, h = m.offsetHeight;
      m.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + "px";
      m.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + "px";
      P.menu = m;
    }
    lp.sheet.addEventListener("pointerdown", ev => { if (!P.menu?.contains(ev.target)) closeMenuP(); }, true);
    body.closest(".lp-ios").tabIndex = -1;
    lp.sheet.addEventListener("keydown", ev => {     // Enter: rename the selected one · Delete: delete it (asks)
      if (P.edit || ev.target.closest?.("input")) return;
      const s = node(P.sel);
      if (!s || perm(s)) return;
      if (ev.key === "Enter") { const r = cols.querySelector(`.lp-frow[data-id="${CSS.escape(s.id)}"]`); if (r) { ev.preventDefault(); rename(r, s); } }
      if (ev.key === "Backspace" || ev.key === "Delete") { ev.preventDefault(); P.confirm = s; drawFoot(); }
    });

    /* drag: onto a folder = into it (hold: it opens), above / below = next to it,
       a column's empty space = into that column's folder */
    function rowDown(ev, r, n) {
      if (ev.button !== 0 || P.edit || perm(n)) return;
      const st = { x: ev.clientX, y: ev.clientY, pid: ev.pointerId, on: false, t: null, zone: null, el: null, hold: 0 };
      const inside = new Set();
      const collect = x => { inside.add(x.id); (x.children || []).forEach(collect); };
      collect(n);
      const mark = (el, zone) => {
        if (st.el === el && st.zone === zone) return;
        st.el?.removeAttribute("data-drop");
        clearTimeout(st.hold); st.hold = 0;
        st.el = el; st.zone = zone;
        el?.setAttribute("data-drop", zone);
        if (el && zone === "into" && el.classList.contains("lp-frow-folder")) {   // hold over a folder: it opens
          st.hold = setTimeout(() => {
            const col = el.closest(".lp-col"), id = el.dataset.id;
            if (!col || st.el !== el) return;
            P.path = P.path.slice(0, col.__i).concat(id); P.sel = id; draw();
          }, 650);
        }
      };
      const move = e => {
        if (e.pointerId !== st.pid) return;
        if (!st.on) {
          if (Math.hypot(e.clientX - st.x, e.clientY - st.y) < 6) return;
          st.on = true;
          const rr = r.getBoundingClientRect();
          const g = r.cloneNode(true);
          g.className = "lp-frow lp-frow-ghost";
          g.style.width = rr.width + "px"; g.style.left = rr.left + "px"; g.style.top = rr.top + "px";
          lp.sheet.appendChild(g);
          st.g = g; st.dx = st.x - rr.left; st.dy = st.y - rr.top;
          r.setAttribute("data-dragging", "");
        }
        st.g.style.left = (e.clientX - st.dx) + "px"; st.g.style.top = (e.clientY - st.dy) + "px";
        const cr = cols.getBoundingClientRect();         // near the edges: the columns scroll
        if (e.clientX < cr.left + 30) cols.scrollLeft -= 14; else if (e.clientX > cr.right - 30) cols.scrollLeft += 14;
        const under = document.elementFromPoint(e.clientX, e.clientY);
        const col = under?.closest(".lp-col:not(.lp-col-details)");
        if (col) { const k = col.getBoundingClientRect(); if (e.clientY < k.top + 24) col.scrollTop -= 10; else if (e.clientY > k.bottom - 24) col.scrollTop += 10; }
        const row = under?.closest(".lp-frow:not(.lp-frow-ghost)");
        if (row && row.dataset.id !== n.id) {
          const t = node(row.dataset.id);
          if (!t || inside.has(t.id)) return mark(null);
          const k = row.getBoundingClientRect(), rel = (e.clientY - k.top) / k.height;
          const zone = !t.url && (perm(t) || (rel > 0.28 && rel < 0.72)) ? "into" : perm(t) ? null : rel < 0.5 ? "before" : "after";
          st.t = t;
          return mark(zone ? row : null, zone);
        }
        if (col && !row) {
          const f = node(col.dataset.id);
          if (!f || f.id === "0" || inside.has(f.id)) return mark(null);
          st.t = f;
          return mark(col, "into");
        }
        mark(null);
      };
      const up = async e => {
        if (e.pointerId !== st.pid) return;
        removeEventListener("pointermove", move, true);
        removeEventListener("pointerup", up, true);
        removeEventListener("pointercancel", up, true);
        if (!st.on) return;
        P.justDragged = true; setTimeout(() => { P.justDragged = false; }, 60);
        st.g.remove();
        r.removeAttribute("data-dragging");
        const t = st.t, zone = st.zone, el = st.el;
        mark(null);
        if (!t || !el || e.type !== "pointerup") return draw();
        if (zone === "into") await bm("move", n.id, { parentId: t.id });
        else await bm("move", n.id, { parentId: t.parentId, index: t.index + (zone === "after" ? 1 : 0) });
        draw();
      };
      addEventListener("pointermove", move, true);
      addEventListener("pointerup", up, true);
      addEventListener("pointercancel", up, true);
    }
    draw();
  }

  /* ---------------- add a website to the Launchpad: open tabs and recent sites ---------------- */
  async function addToLaunchpad(url, title) {
    if (!root || !url) return false;
    if (inLaunchpad(url)) return false;
    await bm("create", { parentId: root.id, title: title || host(url), url });
    return true;
  }
  const urlKey = u => { try { const x = new URL(u); return x.hostname.replace(/^www\./, "") + x.pathname.replace(/\/$/, ""); } catch (e) { return u; } };
  const inLaunchpad = url => !!root && flat(items(root)).some(n => urlKey(n.url) === urlKey(url));
  function addButton(url, title, onAdded) {         // the green ⊕, shown on hover (iOS)
    const b = document.createElement("button");
    b.type = "button"; b.className = "lp-add"; b.title = "Add to Launchpad";
    b.addEventListener("pointerdown", ev => ev.stopPropagation());
    b.addEventListener("click", async ev => {
      ev.stopPropagation(); ev.preventDefault();
      if (b.hasAttribute("data-done")) return;
      await addToLaunchpad(url, title);
      b.setAttribute("data-done", ""); b.title = "In the Launchpad";
      b.animate([{ transform: "scale(0.6)" }, { transform: "scale(1.15)" }, { transform: "none" }], { duration: 220, easing: "ease-out" });   /* 1.0.401 perf: 300 -> 220 */
      onAdded?.();
    });
    if (inLaunchpad(url)) { b.setAttribute("data-done", ""); b.title = "In the Launchpad"; }
    return b;
  }
  async function siteGallery() {
    if (!lp) return;
    const body = sheetBox("lp-sites", "Add Website");
    const web = u => /^https?:/i.test(u || "");
    const [tabs, hist] = await Promise.all([
      ask((a, cb) => chrome.tabs.query(a, cb), { currentWindow: true }),
      chrome.history?.search ? ask((a, cb) => chrome.history.search(a, cb), { text: "", maxResults: 300, startTime: Date.now() - 45 * 864e5 }) : [],
    ]);
    if (!lp || !body.isConnected) return;
    const seen = new Set();
    const list = label => {
      const l = document.createElement("div"); l.className = "lp-ios-label"; l.textContent = label; body.appendChild(l);
      const g = document.createElement("div"); g.className = "lp-ios-group"; body.appendChild(g); return g;
    };
    { /* 1.0.416: a link of your own - any address, its name and icon (the same sheet as Edit) */
      const g = document.createElement("div"); g.className = "lp-ios-group lp-custom-group"; body.appendChild(g);
      const r = document.createElement("div"); r.className = "lp-ios-row lp-site-row lp-custom-row";
      const ic = document.createElement("span"); ic.className = "lp-site-icon lp-custom-icon";
      ic.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/></svg>';
      const tx = document.createElement("span"); tx.className = "lp-row-text";
      const t = document.createElement("span"); t.className = "lp-row-title"; t.textContent = "Custom Link…";
      const sb = document.createElement("span"); sb.className = "lp-row-sub"; sb.textContent = "Any address, with its own name and icon";
      tx.append(t, sb); r.append(ic, tx);
      r.addEventListener("click", ev => { ev.stopPropagation(); editSheet({ title: "", url: "" }, true); });
      g.appendChild(r);
    }
    const row = (g, url, title, sub) => {
      const k = urlKey(url);
      if (seen.has(k)) return; seen.add(k);
      const r = document.createElement("div"); r.className = "lp-ios-row lp-site-row";
      const ic = document.createElement("span"); ic.className = "lp-site-icon"; ic.appendChild(siteIcon(url, mini, "lp-row-fav"));
      const tx = document.createElement("span"); tx.className = "lp-row-text";
      const t = document.createElement("span"); t.className = "lp-row-title"; t.textContent = title || host(url);
      const s = document.createElement("span"); s.className = "lp-row-sub"; s.textContent = sub;
      tx.append(t, s);
      r.append(ic, tx, addButton(url, title));
      r.addEventListener("click", ev => { ev.stopPropagation(); r.querySelector(".lp-add")?.click(); });
      g.appendChild(r);
    };
    const open = tabs.filter(t => web(t.url));
    if (open.length) { const g = list("Open Now"); for (const t of open) row(g, t.url, t.title, host(t.url)); }
    const byHost = new Map();                          // recent: one per site, the page you visit most there
    for (const h of hist.filter(h => web(h.url))) {
      const k = host(h.url), cur = byHost.get(k);
      const home = (() => { try { return new URL(h.url).pathname === "/"; } catch (e) { return false; } })();
      if (!cur || (home && !cur.home) || (!cur.home && (h.visitCount || 0) > (cur.visitCount || 0))) byHost.set(k, { ...h, home });
    }
    const recent = [...byHost.values()].sort((a, b) => (b.lastVisitTime || 0) - (a.lastVisitTime || 0)).slice(0, 60);
    if (recent.length) {
      const g = list("Recent");
      for (const h of recent) {
        const d = h.lastVisitTime ? new Date(h.lastVisitTime) : null;
        row(g, h.url, h.title, host(h.url) + (d ? " — " + d.toLocaleDateString(undefined, { day: "numeric", month: "short" }) : ""));
      }
    }
    if (!open.length && !recent.length) { const e = document.createElement("div"); e.className = "lp-empty"; e.textContent = "No recent websites"; body.appendChild(e); }
    const hint = document.createElement("div"); hint.className = "lp-ios-hint";
    hint.textContent = "Click a website (or its ⊕) to add it to the Launchpad. It goes into the folder the Launchpad shows.";
    body.appendChild(hint);
  }

  /* ---------------- widgets: Clock, Calendar, Timer (iOS) ---------------- */
  const WG_KEY = "vosLaunchpadWidgets";
  const WG = {
    "clock-num":  { name: "Clock", sub: "Numbers" },
    "clock-pill": { name: "Clock", sub: "Pills" },
    "clock-sq":   { name: "Clock", sub: "Square" },
    "clock-wide": { name: "Clock", sub: "Wide", sizes: ["m"] },             // 1.0.559: the Square face over the whole wide card
    "clock-dig":  { name: "Clock", sub: "Digital", sizes: ["s"] },
    "cal":        { name: "Calendar", sub: "Month" },
    "timer":      { name: "Timer", sub: "" },
    "clockcal":   { name: "Clock & Calendar", sub: "", sizes: ["m"] },
    "ai":         { name: "Claude & ChatGPT", sub: "" },                     // 1.0.560: both in one card, each its own button
    "ai-claude":  { name: "Claude", sub: "", sizes: ["s"], org: true },     // (1.0.547: the Organizer's)
    "ai-gpt":     { name: "ChatGPT", sub: "", sizes: ["s"], org: true },
    "note":       { name: "Sticky Note", sub: "" },
    "notes":      { name: "Notes", sub: "" },
    "go":           { name: "Controls", sub: "", sizes: ["s"], org: true },     // 1.0.628: the tab bar's buttons, for the Organizer: all, or one
    "go-launchpad": { name: "Launchpad", sub: "", sizes: ["s"], org: true },
    "go-tabs":      { name: "Windows and Tabs", sub: "", sizes: ["s"], org: true },   // 1.0.639
    "tabs":         { name: "Windows and Tabs", sub: "", sizes: ["m"] },
    "go-bento":     { name: "Bento", sub: "", sizes: ["s"], org: true },
    "go-mission":   { name: "Mission Control", sub: "", sizes: ["s"], org: true },
    "go-pages":     { name: "Pages", sub: "", sizes: ["s"], org: true },
    ...Object.fromEntries([["dark", "Dark Mode"], ["timer", "Timer"], ["date", "Date"], ["settings", "Settings"], ["claude", "Claude"], ["gpt", "ChatGPT"]].map(([k, name]) => ["go-" + k, { name, sub: "", sizes: ["s"], org: true }])),   // 1.0.641: each control can stand alone
  };
  const CLOCKS = [["Numbers", "num"], ["Pills", "pill"], ["Square", "sq"], ["Digital", "dig"]];   // 1.0.547: every clock's types (its right-click menu)
  const DIG = '<div class="lp-dclock"><div class="lp-dtime"></div><div class="lp-dday"></div><div class="lp-ddate"></div></div>';
  const faceOf = w => w.k === "clockcal" ? w.f || "pill" : w.k.slice(6);
  const isClock = k => k === "clock-num" || k === "clock-pill" || k === "clock-sq" || k === "clock-wide" || k === "clock-dig" || k === "clockcal";
  const isCal = k => k === "cal" || k === "clockcal";
  const LOOKS = [["Light", "light"], ["Dark", "dark"], ["Follow System", ""]];   // 1.0.559: a clock's look, its own (w.look; none: as Vivaldi is, which follows the system)
  const lookOf = (card, v) => { if (v === "light" || v === "dark") card.dataset.look = v; else card.removeAttribute("data-look"); };
  let widgets = [];                                 // [{ id, k, s: "s" | "m" }], saved
  const saveWidgets = () => vstore.set(WG_KEY, widgets);
  const inPop = w => w?.in === "pop", hereW = w => inPop(w) === !!lp?.pop;   // 1.0.656: the popup Launchpad has widgets of its own (in: "pop"); the others are the desktop's and Full Screen's
  function widgetEl(w, preview) {
    const box = document.createElement("div");
    box.className = "lp-widget lp-w-" + w.s;
    box.__w = w;
    const card = document.createElement("div");
    card.className = "lp-wcard lp-wk-" + w.k;
    box.appendChild(card);
    const name = document.createElement("span");
    name.className = "lp-name"; name.textContent = WG[w.k].name;
    box.appendChild(name);
    if (!preview) {
      box.appendChild(delBadge(() => iosAlert(`Remove "${WG[w.k].name}"?`, "Removing this widget will not delete any data.", "Remove", () => {
        widgets = widgets.filter(x => x.id !== w.id); saveWidgets(); render(); ensureTick();   // (1.0.405: the last one gone - the once-a-second clock stops)
      })));
      box.addEventListener("click", ev => { ev.stopPropagation(); if (lp?.swallow) lp.swallow = false; });
    }
    card.__get = preview ? () => w : () => widgets.find(x => x.id === w.id) || box.__w; card.__saved = saveWidgets;   // (the notes: what it shows is kept with the widget)
    if (!preview) card.__retype = f => { const q = card.__get(); if (q.k === "clockcal") q.f = f; else q.k = "clock-" + f; saveWidgets(); staleAside(); const n = widgetEl(q); cardsOut(box); box.replaceWith(n); };
    if (!preview && w.k === "note") card.__more = async () => {        // 1.0.548: one more sticky note, beside this one
      await card.__flush?.(); const i = widgets.findIndex(x => x.id === w.id); if (i < 0) return; const me = widgets[i], p = me.pos ?? i, id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      widgets = [...widgets.map((x, j) => { const q = x.pos ?? j; return { ...x, pos: q > p && inPop(x) === inPop(me) ? q + 1 : q }; }), { id, k: "note", s: me.s, ...(me.in ? { in: me.in } : {}), c: widgets.filter(x => x.k === "note").length % 4, pos: p + 1 }];
      saveWidgets(); render(); ensureTick(); const el = lp && [...lp.grid.querySelectorAll(".lp-widget")].find(e => e.__w?.id === id); if (!el) return;
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) el.animate([{ scale: .9, opacity: 0 }, { scale: 1, opacity: 1 }], { duration: 220, easing: "cubic-bezier(.2,.8,.2,1)" });
      el.querySelector("textarea")?.focus({ preventScroll: true });
    };
    buildWidget(card, w);
    if (!preview) pinEdge(box, w);
    return box;
  }
  /* a widget at the left or right edge stays at that edge whatever the width (the icons
     flow around it); one elsewhere flows with the icons */
  const edgeOfW = w => w.edge === undefined ? "l" : w.edge;
  function edgeRow(w) {                             // its row at its edge: where it was put, under the ones above it
    const same = widgets.filter(x => !inPop(x) && edgeOfW(x) === edgeOfW(w))
      .map((x, i) => ({ x, k: x.row ?? 0, p: x.pos ?? i })).sort((a, b) => a.k - b.k || a.p - b.p);
    let end = 1;
    for (const { x } of same) { const st = Math.max(x.row ?? 1, end); if (x.id === w.id) return st; end = st + 2; }
    return 1;
  }
  function pinEdge(box, w) {
    const span = w.s === "m" ? 4 : 2, edge = !inPop(w) && edgeOfW(w);   // (the popup: they flow with the icons)
    if (!edge) { box.style.removeProperty("grid-column"); box.style.removeProperty("grid-row"); return; }
    box.style.setProperty("grid-column", edge === "l" ? `1 / span ${span}` : `${-span - 1} / -1`, "important");
    box.style.setProperty("grid-row", `${edgeRow(w)} / span 2`, "important");
  }
  function edgeOf(box, grid) {                      // where it sits now: { edge: "l" | "r" | null, row }
    const cs = getComputedStyle(grid);
    const tracks = cs.gridTemplateColumns.split(" ").map(parseFloat).filter(n => n > 0);
    const g = grid.getBoundingClientRect(), r = box.getBoundingClientRect(), half = (tracks[0] || 112) / 2;
    const step = (parseFloat(cs.gridAutoRows) || 96) + (parseFloat(cs.rowGap) || 30);
    const row = Math.max(1, Math.round((r.top - g.top) / step) + 1);
    return { edge: r.left - g.left < half ? "l" : g.right - r.right < half ? "r" : null, row };
  }
  const pad = n => String(n).padStart(2, "0");
  function buildWidget(card, w) {
    card.textContent = "";
    card.__key = ""; card.toggleAttribute("data-nosec", !w.sec); lookOf(card, isClock(w.k) && w.look);   // (its second hand put away, its own look: right-click)
    if (w.k === "clockcal") {
      const f = faceOf(w); card.dataset.f = f;
      card.innerHTML = (f === "dig" ? DIG : f === "sq" ? clockSq(1, 46) : clockSvg(f === "pill")) + '<div class="lp-cal-mon"><div class="lp-cal-month"></div><div class="lp-cal-grid"></div></div><div class="lp-cc-day"><b></b><i></i></div>';
      liftSecond(card);
    } else if (w.k === "clock-wide") {
      card.innerHTML = clockSq(2.36, 23); requestAnimationFrame(() => drawWidget(card, w)); liftSecond(card);
    } else if (w.k === "clock-num" || w.k === "clock-pill" || w.k === "clock-sq") {
      card.innerHTML = clockSvg(w.k === "clock-pill", w.k === "clock-sq") + (w.s === "m"
        ? '<div class="lp-dclock"><div class="lp-dtime"></div><div class="lp-dday"></div><div class="lp-ddate"></div></div>' : "");
      if (w.k === "clock-sq" && w.s === "s") requestAnimationFrame(() => drawWidget(card, w));   // once it has its size
      liftSecond(card);                              // the second hand sweeps smoothly
    } else if (w.k === "cal") {
      card.innerHTML = (w.s === "m" ? '<div class="lp-cal-left"><div class="lp-cal-wd"></div><div class="lp-cal-big"></div><div class="lp-cal-my"></div></div>' : "") +
                       '<div class="lp-cal-mon"><div class="lp-cal-month"></div><div class="lp-cal-grid"></div></div>';
    } else if (w.k === "clock-dig") card.innerHTML = DIG;
    else if (w.k === "ai" || w.k === "ai-claude" || w.k === "ai-gpt") buildAi(card, w.k);
    else if (w.k === "note" || w.k === "notes") buildNote(card, w.k === "notes");
    else if (w.k === "timer") buildTimer(card, w);
    else if (/^go(-|$)/.test(w.k)) buildGo(card, w.k);
    else if (w.k === "tabs") { const v = card.__wt = wtMake(true, { done: () => { if (lp && !lp.desktop) close(); } }); card.replaceChildren(v.root); }
    drawWidget(card, w);
  }
  /* the second hand on a layer of its own: the same hand and hub, drawn over the face and
     turned by the graphics card - the clock is not painted again 60 times a second */
  function liftSecond(card) {
    const face = card.querySelector("svg.lp-clock:not(.lp-sec)");
    card.querySelector(":scope > svg.lp-sec")?.remove();
    if (!face) return;
    const sec = face.cloneNode(false);                // same class and viewBox as the face
    sec.classList.add("lp-sec"); sec.setAttribute("aria-hidden", "true");
    for (const sel of [".lp-sh", ".lp-shub", ".lp-hub2"]) { const n = face.querySelector(sel); if (n) sec.appendChild(n); }
    card.appendChild(sec); secIn(sec);
    card.__secW = true; cardIn(card);               // 1.0.403 perf: one ResizeObserver for all clocks (was a new one per card, never let go)
    if (card.isConnected) fitSecond(card);          // (1.0.403 perf: a card not in the page yet has no size - the observer places it once it is shown, no layout forced here)
  }
  function fitSecond(card) {                        // exactly over the face (as laid out, scaled or not)
    const m = secBox(card);
    if (m) secPut(m);
  }
  function secBox(card) {                           // (1.0.403 perf: measured apart from secPut - the observer measures every card first, then moves them: one layout)
    const face = card.querySelector("svg.lp-clock:not(.lp-sec)"), sec = card.querySelector(":scope > svg.lp-sec");
    if (!face || !sec) return null;
    const cr = card.getBoundingClientRect(), fr = face.getBoundingClientRect();
    if (!cr.width || !card.offsetWidth) return null;
    const k = cr.width / card.offsetWidth;
    return { sec, k, l: fr.left - cr.left - card.clientLeft * k, t: fr.top - cr.top - card.clientTop * k, w: fr.width, h: fr.height };
  }
  function secPut({ sec, k, l, t, w, h }) {
    const px = v => (Math.round(v / k * 100) / 100) + "px";
    sec.style.setProperty("left", px(l), "important");
    sec.style.setProperty("top", px(t), "important");
    sec.style.setProperty("width", px(w), "important");
    sec.style.setProperty("height", px(h), "important");
  }
  /* 1.0.642: THE SECOND HAND (put away until you ask for it: w.sec, right-click > Second Hand). An animation, even in steps,
     made the graphics card draw a frame 60 or 120 times a second, all day, with the glass round it: most of what Bento cost at
     rest. Now one timer moves every hand in sight, each time its tip has gone about 0.7 px (some 5 times a second on a small
     clock): a sweep to the eye, a few frames. No hand in sight, or the window hidden: no timer */
  const secHands = new Map();                         // hand -> { on: in sight, hz, out: looks it was not in the page }
  let secT = 0, secLook = 0;
  const secCalm = matchMedia("(prefers-reduced-motion: reduce)");
  function secSeen(s) { return s.isConnected && s.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !s.closest(".lp-layer[data-lp-park]:not(.vos-lp-ghost)") && !s.closest(".lp-layer[data-folder] > .lp-grid"); }
  function secIn(s, look = true) { if (!s || s.closest("[data-nosec]")) return; if (!secHands.has(s)) secHands.set(s, { on: false, hz: 5, out: 0 }); if (look) secLook = 0; if (!secT) secT = setTimeout(secBeat, 0); }
  function secBeat() {
    secT = 0; if (document.hidden || !secHands.size) return;
    const now = Date.now(); let hz = 0;
    if (now >= secLook) { secLook = now + 1000;       // once a second: which are in sight, how long they are
      for (const [s, q] of secHands) {
        if (s.isConnected ? s.closest("[data-nosec]") : ++q.out > 3) { secHands.delete(s); continue; }
        if (s.isConnected) q.out = 0; q.on = secSeen(s); if (q.on) q.hz = secCalm.matches ? 1 : Math.max(4, Math.min(10, Math.ceil(Math.min(s.clientWidth, s.clientHeight) * .42 * Math.PI / 30 / .7))); } }
    const v = `rotate(${(now % 60000 * .006).toFixed(2)}deg)`;
    for (const [s, q] of secHands) if (q.on) { hz = Math.max(hz, q.hz); s.style.setProperty("transform", v, "important"); }
    if (secHands.size) { const step = 1000 / (hz || 1); secT = setTimeout(secBeat, Math.max(20, step - now % step)); }
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !secT) { secLook = 0; secT = setTimeout(secBeat, 0); } });
  function secSync(root) { for (const s of root.querySelectorAll("svg.lp-sec")) secIn(s); }   // (shown again: on the right second at once)
  const secRestart = secSync;
  /* 1.0.403 perf: ONE ResizeObserver for every clock card - the second hand placed again (Square: measured again) when a card
     changes size. Cards are let go when their grid is drawn again, put aside, or (2 s after) when no longer in the page */
  let cardRO = null;
  const roCards = new Set();
  function cardIn(card) {
    if (!cardRO) cardRO = new ResizeObserver(es => {
      const put = [];
      for (const e of es) {
        const c = e.target;
        if (c.__sqW) c.__sized = false;
        if (c.__secW) { const m = secBox(c); if (m) { put.push(m); secIn(m.sec); } }
      }
      put.forEach(secPut);
      for (const e of es) { const c = e.target, w = c.__sqW && c.isConnected && c.__get?.(); if (w) drawWidget(c, { k: w.k, f: w.f, s: c.__s || w.s }); }   // (Square: its face takes the new shape at once)
    });
    const now = Date.now();
    for (const c of roCards) if (!c.isConnected && now - (c.__roAt || 0) > 2000) { cardRO.unobserve(c); roCards.delete(c); }
    if (roCards.has(card)) return;
    card.__roAt = now; roCards.add(card); cardRO.observe(card);
  }
  function cardsOut(root) {
    if (!root) return;
    ringsOff(root);
    if (!cardRO) return;
    for (const c of root.querySelectorAll(".lp-wcard")) if (roCards.has(c)) { cardRO.unobserve(c); roCards.delete(c); }
  }
  /* 1.0.403 perf: a running Timer's ring is a main-thread animation (stroke) as long as the timer: in a Launchpad taken out of the
     page (or hidden) it went on being worked out every frame, one more each time. Stopped there - drawn again (ringSet) when shown */
  function ringsOff(root) { for (const r of root.querySelectorAll(".lp-ring-fg")) for (const a of r.getAnimations()) a.cancel(); }
  function clockSvg(pills, square) {
    let s = '<svg class="lp-clock" viewBox="0 0 100 100"><circle class="lp-face" cx="50" cy="50" r="49"/>';
    if (square) return clockSq();
    if (pills) {
      // twelve pills spread to the edge of the face (r 38 to 48); the hands: the Numbers clock's
      for (let i = 0; i < 12; i++)
        s += `<rect class="lp-pill" x="48.75" y="7" width="2.5" height="10" rx="1.25" transform="rotate(${i * 30} 50 50)"/>`;   // on the Numbers clock's circle (r 33 to 43, the digits' r 38)
    } else {
      for (let i = 1; i <= 12; i++) {
        const a = i * Math.PI / 6;
        s += `<text class="lp-num" x="${(50 + 38 * Math.sin(a)).toFixed(2)}" y="${(50 - 38 * Math.cos(a)).toFixed(2)}" text-anchor="middle" dominant-baseline="central">${i}</text>`;
      }
    }
    return s + '<g class="lp-hh"><rect x="49.3" y="38" width="1.4" height="12" rx="0.7"/><rect x="47.9" y="23" width="4.2" height="19" rx="2.1"/></g>' +
               '<g class="lp-mh"><rect x="49.3" y="38" width="1.4" height="12" rx="0.7"/><rect x="47.9" y="9" width="4.2" height="33" rx="2.1"/></g>' +
               '<circle class="lp-hub" cx="50" cy="50" r="2.8"/>' +
               '<g class="lp-sh"><rect x="49.45" y="7" width="1.1" height="52" rx="0.55"/></g>' +
               '<circle class="lp-shub" cx="50" cy="50" r="1.9"/><circle class="lp-hub2" cx="50" cy="50" r="0.8"/></svg>';
  }
  function clockSq(aspect = 1, rx = 16.6) {        // Square (Apple's square clock face): 164 high, as wide as the card
    // every mark points at the centre and ends on the same rounded rectangle just inside the edge,
    // whose corners follow the card's; the hour marks start on a circle (r 60), so they grow towards the corners
    const W = 164 * aspect, x0 = 82 - W / 2, Hx = W / 2 - 9, Hy = 73, R = Math.min(Hx, Hy, Math.max(rx - 9, 1));   // R: the same centre as the card's corner: the gap is even all the way round
    const edgeOf = (hx, hy, r) => (sn, cs) => {
      const ux = Math.abs(sn), uy = Math.abs(cs), d = Math.min(ux ? hx / ux : 1e9, uy ? hy / uy : 1e9);
      if (d * ux <= hx - r || d * uy <= hy - r) return d;
      const cx = hx - r, cy = hy - r, b = ux * cx + uy * cy;
      return b + Math.sqrt(b * b - cx * cx - cy * cy + r * r);
    };
    const edge = edgeOf(Hx, Hy, R); if (aspect > 1.08) return clockWide(aspect, rx, W, x0, edge);
    const sq = edgeOf(73, 73, 28);   // sq: Apple's square face, for the marks' lengths
    const f = v => v.toFixed(2), dx = Hx - 73;
    let s = `<svg class="lp-clock lp-clock-sq" viewBox="${f(x0)} 0 ${f(W)} 164"><rect class="lp-sq-face" x="${f(x0)}" y="0" width="${f(W)}" height="164" rx="${rx}"/>`;
    for (let i = 0; i < 60; i++) {
      const a = i * Math.PI / 30, sn = Math.sin(a), cs = Math.cos(a), e = edge(sn, cs);
      const cls = i % 15 === 0 ? "lp-sq-q" : i % 5 === 0 ? "lp-sq-hr" : "lp-sq-min";
      const from = e - (i % 5 === 0 ? sq(sn, cs) - 59.5 : 7.5);   // each mark as long as on the square face
      s += `<line class="${cls}" x1="${f(82 + from * sn)}" y1="${f(82 - from * cs)}" x2="${f(82 + e * sn)}" y2="${f(82 - e * cs)}"/>`;
    }
    // numbers on their baseline (the digits' middle is 7.4 above it): centred at 12 (82,39), 3 (128.5,82.5) ...
    s += '<g class="lp-sq-nums" text-anchor="middle">' +
         '<text x="82" y="46.4">12</text><text x="' + f(128.5 + dx) + '" y="89.9">3</text><text x="82" y="133.9">6</text><text x="' + f(35.5 - dx) + '" y="89.9">9</text></g>' +
         // the hands of the round clock (Pills), on this 164 face
         '<g class="lp-hh"><rect x="80.85" y="62.32" width="2.3" height="19.68" rx="1.15"/><rect x="78.56" y="37.72" width="6.89" height="31.16" rx="3.44"/></g>' +
         '<g class="lp-mh"><rect x="80.85" y="62.32" width="2.3" height="19.68" rx="1.15"/><rect x="78.56" y="14.76" width="6.89" height="54.12" rx="3.44"/></g>' +
         '<circle class="lp-hub" cx="82" cy="82" r="4.59"/>' +
         '<g class="lp-sh"><rect x="81.1" y="11.48" width="1.8" height="85.28" rx="0.9"/></g>' +
         '<circle class="lp-shub" cx="82" cy="82" r="3.12"/><circle class="lp-hub2" cx="82" cy="82" r="1.31"/></svg>';
    return s;
  }
  /* 1.0.559: the WIDE Square face: the marks grow with the width (the hours' most, towards the corners), the numbers come in from the
     edge and are drawn wider as it is wider; the hands are slimmer. k, t: how wide it is */
  function clockWide(a, rx, W, x0, edge) {
    const f = v => v.toFixed(2), k = Math.min(a, 2.5), t = 1 - (1 - Math.min(1, (a - 1) / 1.5)) ** 2;
    let s = `<svg class="lp-clock lp-clock-sq lp-sq-wide" viewBox="${f(x0)} 0 ${f(W)} 164"><rect class="lp-sq-face" x="${f(x0)}" y="0" width="${f(W)}" height="164" rx="${rx}"/>`;
    for (let i = 0; i < 60; i++) {
      const n = i * Math.PI / 30, sn = Math.sin(n), cs = Math.cos(n), e = edge(sn, cs), q = Math.min(i % 30, 30 - i % 30), hr = i % 5 === 0;
      const from = e - 164 * (q === 0 ? .1 : q === 15 ? .09 * k : q === 5 ? .0827 + .0824 * k : q === 10 ? .0279 + .182 * k : .046 + .046 * (k - 1) * Math.abs(sn));
      s += `<line class="${hr ? "lp-sq-hr" : "lp-sq-min"}" x1="${f(82 + from * sn)}" y1="${f(82 - from * cs)}" x2="${f(82 + e * sn)}" y2="${f(82 - e * cs)}"/>`;
    }
    const X = 164 * (a / 2 - .2153 - .18 * t), Y = 164 * (.245 + .025 * t), z = `scale(${f(1 + .5 * t)} ${f(1 - .08 * t)})`;
    s += '<g class="lp-sq-nums" text-anchor="middle">' + [[0, -Y, 12], [X, 0, 3], [0, Y, 6], [-X, 0, 9]].map(([x, y, n]) => `<text transform="translate(${f(82 + x)} ${f(82 + y)}) ${z}" y="8.95" textLength="${n === 12 ? 21.6 : 12.4}" lengthAdjust="spacingAndGlyphs">${n}</text>`).join("") + "</g>";
    return s + '<g class="lp-hh"><rect x="81.2" y="70" width="1.6" height="12"/><rect x="79.2" y="38.2" width="5.6" height="36" rx="2.8"/></g>' +
      '<g class="lp-mh"><rect x="81.2" y="70" width="1.6" height="12"/><rect x="79.45" y="15.6" width="5.1" height="60" rx="2.55"/></g><circle class="lp-hub" cx="82" cy="82" r="4.5"/>' +
      '<g class="lp-sh"><rect x="81.4" y="14.4" width="1.2" height="82" rx="0.6"/></g><circle class="lp-shub" cx="82" cy="82" r="3.4"/><circle class="lp-hub2" cx="82" cy="82" r="1.5"/></svg>';
  }
  // centre a number in its circle by the digits' real outline (fonts leave more room
  // below the digits than above them, so centring the line puts them a little low)
  let measureCtx = null;
  function centerDay(el) {
    const i = el.firstElementChild;
    if (!i || !el.isConnected) return;
    const cs = getComputedStyle(el), fs = parseFloat(cs.fontSize), lh = parseFloat(cs.lineHeight) || fs;
    measureCtx ||= document.createElement("canvas").getContext("2d");
    measureCtx.font = `${cs.fontWeight} ${fs}px ${cs.fontFamily}`;
    const m = measureCtx.measureText(i.textContent);
    const base = (lh - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent;
    const dy = base - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 - lh / 2;
    const dx = (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2 - m.width / 2;
    if (isFinite(dx) && isFinite(dy)) i.style.translate = `${(-dx).toFixed(2)}px ${(-dy).toFixed(2)}px`;
  }
  const WEEKEND = [5, 6];                           // Friday and Saturday
  function weekStart() {                            // 0 = Sunday ... (from the system's region)
    try {
      const l = new Intl.Locale(navigator.language);
      const f = (l.getWeekInfo?.() || l.weekInfo)?.firstDay;
      if (f) return f % 7;
    } catch (e) {}
    return 0;
  }
  function drawWidget(card, w, now = new Date()) {
    if (w.k === "tabs") return void card.__wt?.load();
    if (isClock(w.k)) {
      const sec = now.getSeconds(), min = now.getMinutes() + sec / 60, hr = (now.getHours() % 12) + min / 60;
      if (w.k === "clock-sq" || w.k === "clock-wide" || (w.k === "clockcal" && card.dataset.f === "sq")) {
        if (!card.__sqW) { card.__sqW = true; cardIn(card); }   // (1.0.403 perf: the shared observer, not one more per card)
        if (card.__sized !== true) { card.__cw = card.clientWidth; card.__ch = card.clientHeight; card.__sized = card.__ch > 0; card.__fh = 0;
          if (w.k === "clockcal" && card.__sized) { const f = card.querySelector("svg.lp-clock-sq:not(.lp-sec)"), cs = f && getComputedStyle(f), fw = parseFloat(cs?.width) || 0, fh = parseFloat(cs?.height) || 0; if (Math.abs(fh - card.__ch) < 2 || Math.abs(fw - card.__cw) < 2) card.__fh = fh; } }   // measured again only when its size changes
        if (card.__sized) {                            // 1.0.548: its corner is read each time (it can change with the size unchanged: Rounding, moved between the desktop and the Organizer)
          const cc = w.k === "clockcal", W = card.__cw, H = card.__ch, br = getComputedStyle(card).borderTopLeftRadius, n = parseFloat(br) || 0, r = Math.min(br.endsWith("%") ? n * H / 100 : n, W / 2, H / 2);
          const asp = cc || (w.s === "m" && w.k !== "clock-wide") ? 1 : Math.round(W / H * 1000) / 1000, rx = cc && !card.__fh ? 46 : Math.round(r * 164 / (cc ? card.__fh : H) * 10) / 10;   // (Clock & Calendar: the card's corner where the face reaches it, else a rounder one of its own)
          if (asp !== card.__asp || rx !== card.__rx) {  // the face takes the card's shape and corners
            card.__asp = asp; card.__rx = rx;
            const t = document.createElement("template"); t.innerHTML = clockSq(asp, rx); card.querySelector("svg.lp-clock-sq:not(.lp-sec)")?.replaceWith(t.content.firstChild);
            liftSecond(card);
          }
        }
      }
      const c = card.querySelector(".lp-clock-sq") ? 82 : 50;     // the Square face's centre is (82, 82)
      const rot = (sel, deg) => { const e = card.querySelector(sel), v = `rotate(${deg.toFixed(1)} ${c} ${c})`; if (e && e.getAttribute("transform") !== v) e.setAttribute("transform", v); };
      rot(".lp-hh", hr * 30); rot(".lp-mh", min * 6);
      if ((w.s === "m" && w.k !== "clockcal" && w.k !== "clock-wide") || w.k === "clock-dig" || (w.k === "clockcal" && w.f === "dig")) {
        const loc = undefined;
        setText(card.querySelector(".lp-dtime"), now.toLocaleTimeString(loc, { hour: "numeric", minute: "2-digit" }).replace(/\s?[AP]M$/i, ""));
        setText(card.querySelector(".lp-dday"), now.toLocaleDateString(loc, { weekday: "long" }));
        setText(card.querySelector(".lp-ddate"), now.toLocaleDateString(loc, { day: "numeric", month: "long" }));
      }
    }
    if (isCal(w.k)) {
      const key = now.toDateString();
      if (card.__key === key) return;                // redrawn once a day
      card.__key = key;
      const y = now.getFullYear(), m = now.getMonth(), today = now.getDate();
      card.querySelector(".lp-cal-month").textContent = now.toLocaleDateString(undefined, { month: "long" }).toUpperCase();
      const g = card.querySelector(".lp-cal-grid");
      g.textContent = "";
      const ws = weekStart();
      for (let i = 0; i < 7; i++) {
        const d = new Date(2024, 0, 7 + ((ws + i) % 7));   // 7 Jan 2024 was a Sunday
        const c = document.createElement("span"); c.className = "lp-cal-wh" + (WEEKEND.includes(d.getDay()) ? " lp-cal-we" : "");
        c.textContent = d.toLocaleDateString(undefined, { weekday: "narrow" });
        g.appendChild(c);
      }
      const lead = (new Date(y, m, 1).getDay() - ws + 7) % 7, days = new Date(y, m + 1, 0).getDate();
      for (let i = 0; i < lead; i++) g.appendChild(document.createElement("span"));
      for (let d = 1; d <= days; d++) {
        const c = document.createElement("span");
        c.className = "lp-cal-d" + (d === today ? " lp-today" : "");
        const dow = (lead + d - 1) % 7, real = (ws + dow) % 7;
        if (WEEKEND.includes(real)) c.classList.add("lp-cal-we");
        if (d === today) {                           // today: its number centred on the digits' own outline
          const i = document.createElement("i"); i.textContent = d; c.appendChild(i);
          requestAnimationFrame(() => centerDay(c));
        } else c.textContent = d;
        g.appendChild(c);
      }
      if (w.k === "clockcal") { setText(card.querySelector(".lp-cc-day > b"), now.toLocaleDateString(undefined, { weekday: "short" }).toUpperCase()); setText(card.querySelector(".lp-cc-day > i"), String(today)); }
      if (w.s === "m" && w.k === "cal") {
        card.querySelector(".lp-cal-wd").textContent = now.toLocaleDateString(undefined, { weekday: "long" }).toUpperCase();
        card.querySelector(".lp-cal-wd").dataset.s = now.toLocaleDateString(undefined, { weekday: "short" }).toUpperCase();   // (in a small one)
        card.querySelector(".lp-cal-big").textContent = today;
        card.querySelector(".lp-cal-my").textContent = now.toLocaleDateString(undefined, { month: "long", year: "numeric" });
      }
    }
    if (w.k === "timer") drawTimer(card, w);
    if (w.k === "note" || w.k === "notes") drawNote(card, w);
  }

  /* 1.0.628: Launchpad, Bento, Mission Control, Pages: what they show and do is the tab bar's (js/floating-tile.js: vosGo) */
  const goName = g => WG["go-" + g]?.name;
  function buildGo(card, k) {
    const G = window.vosGo;
    card.innerHTML = (k === "go" ? G.list(card.__get?.()) : [k.slice(3)]).map(g => { const n = goName(g); return `<button type="button" class="lp-go" data-go="${g}" title="${n}" aria-label="${n}"><span class="lp-go-ic" aria-hidden="true"></span><span class="lp-go-t">${n}</span></button>`; }).join("");
    let x = 0, y = 0; card.addEventListener("pointerdown", ev => { x = ev.clientX; y = ev.clientY; });
    const b = card.querySelector('[data-go="bento"]'); if (b) G?.hold(b);
    card.addEventListener("click", ev => { const e = ev.target.closest(".lp-go"); if (!e || (ev.detail && Math.hypot(ev.clientX - x, ev.clientY - y) > 5)) return; ev.stopPropagation(); if (e === b && G.held(b)) return; G?.run(e.dataset.go, e); });
    G?.paint(card); goTimers(card);
  }
  function goTimers(root) {                           // 1.0.638: the Timer in the Controls card: its ring runs down there
    const all = (root || document.querySelector("#browser > .vos-org"))?.querySelectorAll('.lp-go[data-go="timer"]'); if (!all?.length) return; const st = tmState();
    for (const b of all) { const s = b.querySelector(".lp-go-tm"); if (!s) continue; if (s.dataset.st !== st) s.dataset.st = st; overTone(s, st); ringSet(s.querySelector(".lp-go-tm1"), st);
      const t = st === "idle" ? "Timer" : "Timer " + (st === "over" ? fmtUp(tmOver()) : fmt(tmLeft())); if (b.title !== t) b.title = t; }
  }
  /* 1.0.547: Claude and ChatGPT: a click opens their chat (the tab bar's popup) */
  function buildAi(card, k) {
    const one = (gpt, cls) => { const name = gpt ? "ChatGPT" : "Claude"; return `<button type="button" class="lp-ai${cls}" data-ai="${gpt ? "vosgpt" : "vosclaude"}" title="Open ${name}"><span class="${gpt ? "vos-gpt-ic" : "vos-claude-ic"}" aria-hidden="true"></span><span class="lp-ai-t"><i>Ask </i><b>${name}</b></span></button>`; };
    card.innerHTML = k === "ai" ? one(false, " lp-ai-h") + one(true, " lp-ai-h") : one(k === "ai-gpt", "");
    let x = 0, y = 0; card.addEventListener("pointerdown", ev => { x = ev.clientX; y = ev.clientY; });
    card.addEventListener("click", ev => { const b = ev.target.closest(".lp-ai"); if (!b || (ev.detail && Math.hypot(ev.clientX - x, ev.clientY - y) > 5) || lp?.swallow || lp?.editing && card.closest(".lp-grid")) return; ev.stopPropagation(); (b.dataset.ai === "vosgpt" ? window.vosGptChat : window.vosClaudeChat)?.toggle(k === "ai" ? b : card); });   // 1.0.548: out of this widget (1.0.560: out of its half)
  }

  /* ---- the Timer: keeps running with the Launchpad closed; a chime at the end, then it
     counts up (+0:12) - grey for the first minute, red after - until you cancel it ---- */
  const TM_KEY = "vosLaunchpadTimer";
  const PRESETS = [5, 10, 15, 20, 30, 45, 60, 90, 120];   // minutes
  const presetLabel = p => p >= 60 && p % 60 === 0 ? p / 60 + " h" : p + " min"
  let tm = { dur: 5 * 60000, end: 0, left: 0, rang: false, mini: false };   // running: end > 0; paused: left > 0; mini: the ring is shown
  const tmLeft = () => tm.end ? Math.max(0, tm.end - Date.now()) : (tm.left || tm.dur);
  const tmOver = () => tm.end ? Math.max(0, Date.now() - tm.end) : 0;
  const tmState = () => tm.end ? (Date.now() >= tm.end ? "over" : "run") : tm.left ? "pause" : "idle";
  const saveTm = () => vstore.set(TM_KEY, tm);
  window.vosOrgTimer = { get: () => { const st = tmState(); return { state: st, text: st === "over" ? fmtUp(tmOver()) : fmt(tmLeft()) }; }, act: (a, x) => tmDo(a, x, true) };   // 1.0.545: the Organizer's timer is this one
  window.vosWeekStart = () => weekStart();
  let tmWheelT = 0;
  const fmt = ms => {
    const t = Math.ceil(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
    return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  };
  const fmtUp = ms => {                              // the time past the end
    const t = Math.floor(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
    return "+" + (h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`);
  };
  function tmDo(act, arg, org) {                      // org: in the Organizer - it makes no ring in the tab bar (the Timer there is a widget of its own, on or off)
    const st = tmState();
    if (act === "go") {
      if (st === "run") tm = { ...tm, left: tmLeft(), end: 0 };
      else if (st === "over") tm = { ...tm, end: Date.now() + tm.dur, left: 0, rang: false };   // again
      else tm = { ...tm, end: Date.now() + tmLeft(), left: 0, rang: false, mini: !org, org: !!org };
    } else if (act === "cancel") { tm = { ...tm, end: 0, left: 0, rang: false }; if (st === "over") closeTmPop(); }   // the ring stays; done: the widget goes too
    else if (act === "remove") { tm = { ...tm, end: 0, left: 0, rang: false, mini: false }; closeTmPop(); }
    else if (act === "set") tm = { ...tm, dur: arg * 60000, end: 0, left: 0, rang: false };
    else if (act === "next" && st === "idle") {
      const i = PRESETS.indexOf(Math.round(tm.dur / 60000));
      tm = { ...tm, dur: PRESETS[(i + 1) % PRESETS.length] * 60000 };
    }
    saveTm(); ensureTick(); paintTimers();
  }
  /* another time while a timer is going: ask first */
  function tmChange(min, org) {
    if (tmState() === "idle") return tmDo("set", min, org);
    askFirst("Change the timer?", `The current timer will stop and be set to ${min} min.`, "Change", () => tmDo("set", min, org));
  }
  function tmRemove() {
    if (tmState() === "idle") return tmDo("remove");
    askFirst("Remove the timer?", "The current timer will stop and its ring will be removed.", "Remove", () => tmDo("remove"));
  }
  function buildTimer(card, w) {
    const btn = (cls, act, label, arg) => `<button type="button" class="lp-wg-btn ${cls}" data-act="${act}"${arg != null ? ` data-arg="${arg}"` : ""} title="${label}"></button>`;
    card.innerHTML =
      '<div class="lp-tm-ringbox"><svg class="lp-ring" viewBox="0 0 100 100"><circle class="lp-ring-bg" cx="50" cy="50" r="44"/>' +
      '<circle class="lp-ring-fg" cx="50" cy="50" r="44" pathLength="100" transform="rotate(-90 50 50)"/></svg>' +
      '<button type="button" class="lp-wg-btn lp-tm-time" data-act="next" title="Change the time"></button></div>' +
      (w.s === "m" ? '<div class="lp-tm-side"><div class="lp-tm-presets">' +
        PRESETS.map(p => `<button type="button" class="lp-wg-btn lp-tm-chip" data-act="set" data-arg="${p}"${p <= 3 ? " data-short-chip" : ""}>${presetLabel(p)}</button>`).join("") +
        '</div><div class="lp-tm-btns">' + btn("lp-tm-cancel", "cancel", "Cancel") + btn("lp-tm-go", "go", "Start") + "</div></div>"
      : '<div class="lp-tm-btns">' + btn("lp-tm-cancel", "cancel", "Cancel") + btn("lp-tm-go", "go", "Start") + "</div>");
    card.addEventListener("pointerdown", ev => { if (ev.target.closest(".lp-wg-btn")) ev.stopPropagation(); });
    card.addEventListener("click", ev => {
      const b = ev.target.closest(".lp-wg-btn");
      if (!b || (lp?.editing && !card.closest(".vos-tm-pop"))) return;
      ev.stopPropagation();
      if (b.dataset.act === "set") return tmChange(+b.dataset.arg);
      tmDo(b.dataset.act, b.dataset.arg != null ? +b.dataset.arg : undefined, !!card.closest(".vos-org") || (!!tmAt && !!card.closest(".vos-tm-pop") && !document.querySelector("#browser .vos-chain-vostimer")));
    });
    card.addEventListener("wheel", ev => {           // idle: the wheel sets the minutes
      if (tmState() !== "idle" || lp?.editing) return;
      ev.preventDefault(); ev.stopPropagation();
      const m = Math.round(tm.dur / 60000) + (ev.deltaY < 0 ? 1 : -1);
      tm = { ...tm, dur: Math.min(180, Math.max(1, m)) * 60000 }; paintTimers();
      clearTimeout(tmWheelT); tmWheelT = setTimeout(saveTm, 400);   // 1.0.405: saved once the wheel rests (a trackpad sent dozens of storage writes a second)
    }, { passive: false });
  }
  /* the ring runs down smoothly, like an analog hand: one animation over the time left
     (made again only when the timer changes), nothing to do each second */
  function ringSet(fg, st) {
    if (!fg) return;
    if (st === "run") {
      const key = tm.end + "|" + tm.dur;
      if (fg.__key === key && fg.getAnimations().length) return;
      fg.getAnimations().forEach(a => a.cancel());
      fg.__key = key;
      const left = tmLeft(), from = 100 - Math.max(0, Math.min(1, left / tm.dur)) * 100;
      fg.style.strokeDashoffset = "100";
      fg.animate([{ strokeDashoffset: String(from) }, { strokeDashoffset: "100" }], { duration: Math.max(1, left), easing: "linear", fill: "forwards" });
    } else {
      fg.__key = "";
      fg.getAnimations().forEach(a => a.cancel());
      fg.style.strokeDashoffset = st === "over" ? "0" : String(100 - Math.max(0, Math.min(1, tmLeft() / tm.dur)) * 100);
    }
  }
  function freeze(from, to) {                         // a copy of a card in your hand: a running timer as it is now, a note with its text
    { const a = from.querySelector(".lp-ring-fg"), b = to.querySelector(".lp-ring-fg"); if (a && b) b.style.strokeDashoffset = getComputedStyle(a).strokeDashoffset; }
    const a = from.querySelector("textarea"), b = to.querySelector("textarea"); if (a && b) { b.value = a.value; b.scrollTop = a.scrollTop; } secSync(to);
  }
  function overTone(el, st) {                        // past the end: grey for a minute, then red (short ones stay green)
    el.toggleAttribute("data-short", tm.dur <= 3 * 60000);
    el.toggleAttribute("data-over", st === "over");
    el.toggleAttribute("data-late", st === "over" && tmOver() >= 60000);
  }
  function setText(el, v) { if (el && el.textContent !== v) el.textContent = v; }   // no change: no DOM work
  function drawTimer(card) {
    const st = tmState(), left = tmLeft();
    card.toggleAttribute("data-run", st === "run");
    card.toggleAttribute("data-idle", st === "idle");
    overTone(card, st);
    const t = card.querySelector(".lp-tm-time");
    setText(t, st === "over" ? fmtUp(tmOver()) : fmt(left));
    if (t) { const n = String(Math.min(9, t.textContent.length)); if (t.dataset.len !== n) t.dataset.len = n; }   // longer: smaller (always inside the ring)
    ringSet(card.querySelector(".lp-ring-fg"), st);
    const go = card.querySelector(".lp-tm-go");
    if (go) { setText(go, st === "run" ? "Pause" : st === "pause" ? "Resume" : st === "over" ? "Restart" : "Start"); if (go.dataset.state !== st) go.dataset.state = st; }
    const c = card.querySelector(".lp-tm-cancel");
    if (c) { setText(c, "Cancel"); if (c.disabled !== (st === "idle")) c.disabled = st === "idle"; }
    for (const ch of card.querySelectorAll(".lp-tm-chip")) ch.toggleAttribute("data-on", +ch.dataset.arg * 60000 === tm.dur);
  }
  const paintTimers = () => {
    lp?.layer.querySelectorAll(".lp-wk-timer").forEach(c => drawTimer(c));
    tmPop?.querySelectorAll(".lp-wk-timer").forEach(c => drawTimer(c));
    document.querySelectorAll(".vos-org .lp-wcard.lp-wk-timer").forEach(c => c.__get && drawTimer(c)); goTimers(); window.vosOrgBeat?.();
  };
  function chime() {
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.32, 0.64].forEach(t => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = "sine"; o.frequency.value = 880;
        g.gain.setValueAtTime(0.0001, ac.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.22, ac.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + 0.28);
        o.connect(g).connect(ac.destination);
        o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 0.3);
      });
      setTimeout(() => ac.close(), 1500);
    } catch (e) {}
    try {
      chrome.notifications?.create("vos-timer", { type: "basic", iconUrl: "resources/vivaldi-icon-48.png", title: "Timer", message: "Time's up" }, () => void chrome.runtime.lastError);
    } catch (e) {}
  }

  /* a started timer: just a ring left of the tab bar clock, until it is cancelled;
     a click shows the Timer widget in a popup above it */
  let tmMini = null, tmPop = null, tmAt = null;       // tmAt: the Controls card's Timer button the popup came out of (none: the ring)
  const tmHost = () => !tmAt ? tmMini : tmAt.isConnected ? tmAt : (tmAt = document.querySelector('#browser > .vos-org .lp-go[data-go="timer"]')) || tmMini;
  function paintMini() {
    goTimers();
    const st = tm.org ? "idle" : tmState();          // 1.0.547: the Organizer's timer is the Organizer's alone
    const host = document.querySelector("#browser .vos-chain-vostimer");   // the Timer on the tab bar: always its ring, in its place
    if (!tm.mini && st === "idle" && !host) { tmMini?.remove(); tmMini = null; if (!tmAt) closeTmPop(); closeTmMenu(); return; }
    const clock = document.querySelector("#browser .ClockButton");
    const anchor = host || clock?.closest(".button-toolbar") || clock;
    if (!anchor?.parentElement) { tmMini?.remove(); tmMini = null; return; }
    if (!tmMini) {
      tmMini = document.createElement("div");
      tmMini.className = "vos-tm-mini";
      tmMini.innerHTML = '<svg viewBox="0 0 20 20"><circle class="vos-tm-bg" cx="10" cy="10" r="8"/>' +
                         '<circle class="vos-tm-fg" cx="10" cy="10" r="8" pathLength="100" transform="rotate(-90 10 10)"/></svg>';
      tmMini.addEventListener("pointerdown", ev => ev.stopPropagation());
      tmMini.addEventListener("click", ev => { ev.stopPropagation(); closeTmMenu(); const mine = !!tmPop && !tmAt; closeTmPop(); if (!mine) openTmPop(); });
      tmMini.addEventListener("contextmenu", ev => { ev.preventDefault(); ev.stopPropagation(); closeTmPop(); openTmMenu(); });
    }
    if (tmMini.nextSibling !== anchor) anchor.parentElement.insertBefore(tmMini, anchor);
    tmMini.toggleAttribute("data-paused", st === "pause");
    overTone(tmMini, st);
    ringSet(tmMini.querySelector(".vos-tm-fg"), st);
    tmMini.toggleAttribute("data-idle", st === "idle");
    const tt = tm.org ? "Timer" : (st === "over" ? "Timer " + fmtUp(tmOver()) : "Timer " + fmt(tmLeft())) + " - right-click to change or remove";
    if (tmMini.title !== tt) tmMini.title = tt;
  }
  function openTmPop(at) {
    if (!(at || tmMini) || tmPop) return; tmAt = at || null;
    closeClkPop();
    const pop = document.createElement("div");
    pop.className = "vos-tm-pop vos-vars";
    pop.appendChild(widgetEl({ id: "", k: "timer", s: "s" }, true));
    pop.addEventListener("pointerdown", ev => ev.stopPropagation());
    pop.addEventListener("click", ev => ev.stopPropagation());
    (document.getElementById("browser") || document.body).appendChild(pop);
    pop.animate([{ transform: `${placeNear(pop, tmHost())} scale(0.96)`, opacity: 0 }, { transform: "none", opacity: 1 }],
                { duration: 160, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" });   /* 1.0.401 perf: 220 -> 160 */
    tmPop = pop;
    pageFocused();
    drawTimer(pop.querySelector(".lp-wk-timer"));
    setTimeout(() => {
      addEventListener("pointerdown", outside, true);
      addEventListener("keydown", popKey, true);
    });
  }
  const outside = ev => { if (!tmPop?.contains(ev.target) && !tmHost()?.contains(ev.target)) closeTmPop(); };
  /* a click inside an app (a web page) closes the popups too: the page takes the focus (no
     pointer event reaches the browser's own document from there); a window only hovered does not */
  const pageFocused = () => { const a = document.activeElement; if (a?.closest?.("#webpage-stack")) a.blur?.(); };   // so the next click in a page is heard
  document.addEventListener("focusin", ev => {
    if (!tmPop && !clkPop && !tmMenu) return;
    if (!ev.target?.closest?.("#webpage-stack")) return;
    if (Date.now() - (window.__vosHoverFocusAt || 0) < 600) return;   // the mod's hover focus, not a click
    if (tmPop && !tmPop.matches(":hover")) closeTmPop();
    if (clkPop && !clkPop.matches(":hover")) closeClkPop();
    if (tmMenu) closeTmMenu();
  }, true);
  const popKey = ev => { if (ev.key === "Escape" && tmPop) { ev.stopPropagation(); closeTmPop(); } };
  function closeTmPop() {
    if (!tmPop) return;
    const p = tmPop; tmPop = null; tmAt = null;
    removeEventListener("pointerdown", outside, true);
    removeEventListener("keydown", popKey, true);
    p.animate([{ opacity: 1 }, { opacity: 0, transform: "scale(0.97)" }], { duration: 140, easing: "ease-in", fill: "forwards" })
      .finished.catch(() => {}).then(() => { p.remove(); ringsOff(p); }) && setTimeout(() => p.remove(), 2500);   // (1.0.403 perf: its ring's animation stopped with it)
  }

  /* a click on the tab bar clock: the Clock & Calendar widget in a popup above it */
  let clkPop = null, clkAt = null, clkFace; vstore.get("vosClockFace").then(f => { if (CLOCKS.some(c => c[1] === f)) clkFace = f; });
  let clkLook = ""; vstore.get("vosClockLook").then(v => { clkLook = v || ""; });
  let clkSec = false; vstore.get("vosClockNoSec").then(v => { clkSec = v === "0"; });
  function openClkPop(btn) {
    if (clkPop) return;
    closeTmPop(); closeTmMenu();
    const pop = document.createElement("div");
    pop.className = "vos-tm-pop vos-clk-pop vos-vars";
    const put = f => { const n = widgetEl({ id: "", k: "clockcal", s: "m", f, sec: clkSec, look: clkLook }, true), o = pop.firstElementChild; if (o) cardsOut(o); pop.replaceChildren(n); clkFace = f; };
    put(clkFace);
    pop.addEventListener("contextmenu", ev => {                      // 1.0.547: its clock's type
      ev.preventDefault(); ev.stopPropagation(); pop.__menu?.remove();
      const m = pop.__menu = document.createElement("div"); m.className = "lp-menu vos-vars vos-tm-menu"; const done = () => { m.remove(); removeEventListener("pointerdown", off, true); };
      const off = e => { if (!m.contains(e.target)) done(); };
      for (const [l, f] of CLOCKS) menuItem(m, l, () => { put(f); vstore.set("vosClockFace", f); }, done, (clkFace || "pill") === f ? "lp-menu-on" : "");
      { const x = document.createElement("div"); x.className = "lp-menu-sep"; m.appendChild(x); }
      nestedItem(m, "Appearance", LOOKS.map(([l, v]) => [l, () => { clkLook = v; vstore.set("vosClockLook", v); put(clkFace); }, clkLook === v]), done);
      if (clkFace !== "dig") { menuItem(m, "Second Hand", () => { clkSec = !clkSec; vstore.set("vosClockNoSec", clkSec ? "0" : "1"); put(clkFace); }, done, clkSec ? "lp-menu-on" : ""); }
      m.addEventListener("pointerdown", e => e.stopPropagation()); m.addEventListener("click", e => e.stopPropagation());
      pop.parentElement.appendChild(m); m.style.left = Math.min(ev.clientX, innerWidth - m.offsetWidth - 8) + "px"; m.style.top = Math.min(ev.clientY, innerHeight - m.offsetHeight - 8) + "px";
      addEventListener("pointerdown", off, true);
    });
    pop.addEventListener("pointerdown", ev => ev.stopPropagation());
    pop.addEventListener("click", ev => ev.stopPropagation());
    (document.getElementById("browser") || document.body).appendChild(pop);
    pop.animate([{ transform: `${placeNear(pop, btn)} scale(0.96)`, opacity: 0 }, { transform: "none", opacity: 1 }],
                { duration: 160, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" });   /* 1.0.401 perf: 220 -> 160 */
    clkPop = pop; clkAt = btn;
    pageFocused();
    ensureTick();
    setTimeout(() => { addEventListener("pointerdown", clkOut, true); addEventListener("keydown", clkKey, true); });
  }
  const clkOut = ev => { if (clkPop?.__menu?.contains(ev.target)) return; if (!clkPop?.contains(ev.target) && !clkAt?.contains(ev.target)) closeClkPop(); };
  const clkKey = ev => { if (ev.key === "Escape" && clkPop) { ev.stopPropagation(); closeClkPop(); } };
  function closeClkPop() {
    if (!clkPop) return;
    const p = clkPop; clkPop = null; clkAt = null; p.__menu?.remove();
    removeEventListener("pointerdown", clkOut, true);
    removeEventListener("keydown", clkKey, true);
    p.animate([{ opacity: 1 }, { opacity: 0, transform: "scale(0.97)" }], { duration: 140, easing: "ease-in", fill: "forwards" })
      .finished.catch(() => {}).then(() => { p.remove(); cardsOut(p); }) && setTimeout(() => p.remove(), 2500);   // (1.0.403 perf: its clock no longer watched)
    ensureTick();
  }
  /* 1.0.662: a click on a calendar widget (Organizer, desktop, Launchpads): the month, in the tab bar date's popup */
  let calAt = null; const calOf = ev => { const c = ev.button === 0 && ev.target?.closest?.(":is(.vos-org-wg, .lp-widget) .lp-wcard:is(.lp-wk-cal, .lp-wk-clockcal)"); return c && !(lp?.editing && c.closest(".lp-layer")) && !c.closest(".vos-clk-pop, .lp-gallery, .vos-setwin, [data-editing]") ? c : null; };
  addEventListener("pointerdown", ev => { const c = calOf(ev); calAt = c && { c, x: ev.clientX, y: ev.clientY }; }, true);
  addEventListener("click", ev => { const c = calOf(ev), a = calAt; calAt = null; if (!c || a?.c !== c || Math.hypot(ev.clientX - a.x, ev.clientY - a.y) > 5) return; ev.stopPropagation(); window.vosClockPop(c); }, true);
  // Vivaldi's own clock popup is replaced: a left click never reaches it (right-click still does)
  const clockOf = ev => ev.button === 0 && ev.target?.closest?.("#browser .ClockButton");
  for (const type of ["pointerdown", "mousedown", "mouseup", "pointerup"])
    addEventListener(type, ev => { if (clockOf(ev)) { ev.stopPropagation(); ev.preventDefault(); } }, true);
  addEventListener("click", ev => {
    const btn = clockOf(ev);
    if (!btn) return;
    ev.stopPropagation(); ev.preventDefault();
    clkPop ? closeClkPop() : openClkPop(btn);
  }, true);

  /* the popups by the tab bar follow their button when the Vivaldi window changes size */
  function placeNear(pop, anchor, gap = 10, size) {
    if (!pop?.isConnected || !anchor?.isConnected) return "translateY(0px)";
    const r = anchor.getBoundingClientRect(), w = size?.[0] ?? pop.offsetWidth, h = size?.[1] ?? pop.offsetHeight, o = anchor.closest(".vos-org");
    if (o && !/^c-/.test(o.dataset.pos || "")) {      // 1.0.638: out of an Organizer at a side: beside it
      const q = o.getBoundingClientRect(), right = q.left + q.width / 2 > innerWidth / 2;
      pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, right ? q.left - w - gap : q.right + gap)) + "px"; pop.style.top = Math.max(8, Math.min(innerHeight - h - 8, r.top + r.height / 2 - h / 2)) + "px";
      return `translateX(${right ? 8 : -8}px)`;
    }
    const above = r.top - h - gap >= 8;
    pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
    pop.style.top = (above ? r.top - h - gap : r.bottom + gap) + "px";
    return `translateY(${above ? 8 : -8}px)`;
  }
  const shown = el => !!el?.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).display !== "none";
  const followAll = () => {
    if (tmPop && !shown(tmHost())) closeTmPop();               // its ring hidden (a narrow window): the popup goes too
    if (tmMenu && !shown(tmMini)) closeTmMenu();
    if (clkPop && !shown(clkAt)) closeClkPop();
    placeNear(tmPop, tmHost()); placeNear(clkPop, clkAt); placeNear(tmMenu, tmMini, 8);
  };
  addEventListener("resize", () => { requestAnimationFrame(followAll); setTimeout(followAll, 200); });   // (again once the tab bar has made room)
  /* right-click on the ring: another time (asks first while one is going), or remove it */
  let tmMenu = null;
  function openTmMenu() {
    closeTmMenu();
    if (!tmMini) return;
    const m = document.createElement("div");
    m.className = "lp-menu vos-vars vos-tm-menu";
    const add = (label, fn, cls) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "lp-menu-item" + (cls ? " " + cls : ""); menuLabel(b, label);
      b.addEventListener("click", ev => { ev.stopPropagation(); closeTmMenu(); fn(); });
      m.appendChild(b);
    };
    const head = document.createElement("div"); head.className = "lp-menu-head"; head.textContent = "Timer";
    m.appendChild(head);
    for (const p of PRESETS) add(presetLabel(p), () => tmChange(p), Math.round(tm.dur / 60000) === p ? "lp-menu-on" : "");
    const sep = document.createElement("div"); sep.className = "lp-menu-sep"; m.appendChild(sep);
    add("Remove Timer", tmRemove, "lp-danger");
    m.addEventListener("pointerdown", ev => ev.stopPropagation());
    m.addEventListener("contextmenu", ev => { ev.preventDefault(); ev.stopPropagation(); });
    (document.getElementById("browser") || document.body).appendChild(m);
    const r = tmMini.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
    m.style.top = (r.top - h - 8 >= 8 ? r.top - h - 8 : r.bottom + 8) + "px";
    tmMenu = m;
    setTimeout(() => { addEventListener("pointerdown", menuOut, true); addEventListener("keydown", menuKey, true); });
  }
  const menuOut = ev => { if (!tmMenu?.contains(ev.target)) closeTmMenu(); };
  const menuKey = ev => { if (ev.key === "Escape" && tmMenu) { ev.stopPropagation(); closeTmMenu(); } };
  function closeTmMenu() {
    if (!tmMenu) return;
    tmMenu.remove(); tmMenu = null;
    removeEventListener("pointerdown", menuOut, true);
    removeEventListener("keydown", menuKey, true);
  }

  /* one clock for every widget: runs only while the Launchpad is open (or a timer is started) */
  let tick = 0, lastSec = -1, orgLive = false;       // orgLive: the Organizer shows a clock or a running timer
  function ensureTick() {
    const want = (lp && widgets.length) || orgLive || tmState() !== "idle" || tm.mini || clkPop;
    paintMini();
    if (want && !tick) {                            // once a second, just after it turns (not 4 times)
      const next = () => {
        let ms = 1005 - (Date.now() % 1000);
        if (tmState() === "run") ms = Math.min(ms, Math.max(5, tmLeft() + 5));   // the timer's end, on time
        tick = setTimeout(() => { onTick(); if (tick) next(); }, ms);
      };
      next();
    }
    if (!want && tick) { clearTimeout(tick); tick = 0; }
  }
  function onTick() {
    if (tmState() === "over" && !tm.rang) {
      tm = { ...tm, rang: true }; saveTm(); chime();
      paintMini();                                                 // time's up: the timer widget pops up from its ring
      const up = tm.org && window.vosOrgTimeUp?.(); if (up === "go") setTimeout(() => window.vosTimer.at(null, true), 350); else if (up) {} else if (tmMini && !tmPop) openTmPop();   // (the Organizer's: the Organizer shows it)
    }
    if (document.hidden) return;
    const now = new Date();
    if (now.getSeconds() === lastSec) return;
    lastSec = now.getSeconds();
    if (tmState() !== "idle" || !tmMini?.isConnected) paintMini();
    if (tmPop) paintTimers();
    if (orgLive) window.vosOrgBeat?.();
    if (clkPop) for (const c of clkPop.querySelectorAll(".lp-wcard")) drawWidget(c, c.parentElement.__w, now);
    if (!lp) return;
    for (const c of (parked?.shown ? parked : lp).layer.querySelectorAll(".lp-wcard")) {
      const w = c.parentElement?.__w;
      if (w) drawWidget(c, w, now);
    }
  }

  /* ---- 1.0.546: THE NOTES, one design for the desktop and the Organizer. Sticky Note: one note on its colour. Notes: the list of
     them all; a click opens one in its place. The text is Vivaldi's (js/floating-tile.js: vosNotebook). A click writes, a drag moves
     the widget; colours, another note and Delete are in the right-click menu ---- */
  const NOTE_COLS = ["Yellow", "Pink", "Blue", "Green", "Plain"];
  /* 1.0.661: A DIVIDER: three dashes on a line of their own ("---" in the note's text) are drawn as a thin line across. The third dash goes on
     to the next line; Backspace right under it takes it away */
  const isRule = l => /^\s*-{3,}\s*$/.test(l);
  function ruleAdd(ta, at) {                          // from the menu: under the line there
    const v = ta.value, z = v.indexOf("\n", at), e = z < 0 ? v.length : z, b = at ? v.lastIndexOf("\n", at - 1) + 1 : 0, empty = !v.slice(b, e).trim();
    ta.focus({ preventScroll: true }); typeIn(ta, empty ? b : e, e, (empty ? "" : "\n") + "---" + (z < 0 ? "\n" : "")); if (z >= 0) { const c = ta.selectionStart + 1; ta.setSelectionRange(c, c); }
  }
  function ruleKey(ta, ev, at, from, line) {
    if (ev.key === "-" && /^\s*(--|[\u2013\u2014])$/.test(line) && (ta.value[at] ?? "\n") === "\n") { ev.preventDefault(); const end = at === ta.value.length; line.endsWith("--") ? typeIn(ta, at, at, "-" + (end ? "\n" : "")) : typeIn(ta, from, at, "---" + (end ? "\n" : "")); if (!end) { const c = ta.selectionStart + 1; ta.setSelectionRange(c, c); } return true; }
    if (ev.key === "Backspace" && at === from && at) { const b = ta.value.lastIndexOf("\n", at - 2) + 1; if (at > 1 && isRule(ta.value.slice(b, at - 1))) { ev.preventDefault(); typeIn(ta, b, at, ""); return true; } }
    return false;
  }
  const noteTitle = v => (v.split("\n").filter(l => !isRule(l)).map(l => noteLine(l)[0]).join("\n").trim().replace(/^[•✓] */, "").split("\n")[0] || "New Note").slice(0, 80);
  /* 1.0.547: BULLET POINTS: "- " or "* " at the start of a line makes one, Enter goes on with the next, Enter on an empty one ends
     the list. In the right-click menu: the chosen lines (or the whole note) as a list, and back */
  const typeIn = (ta, a, b, v) => { ta.setSelectionRange(a, b); if (!document.execCommand(v ? "insertText" : "delete", false, v)) { ta.setRangeText(v, a, b, "end"); ta.dispatchEvent(new Event("input")); } };   // (undo still works)
  /* 1.0.658: NESTED POINTS: Tab puts a point (and the ones under it) a level in, Shift+Tab a level out - four spaces before its bullet,
     never more than one level under the point above. Enter goes on in the same level; Enter or Backspace on an empty one: a level out */
  const NEST = "    ", nestOf = l => { const m = /^(\s*)[•✓]/.exec(l); return m ? Math.round(m[1].replace(/\t/g, NEST).length / 4) : -1; };
  function bulletNest(ta, d, at, dry) {               // at: the line there, when no words are chosen; dry: only whether it would do something
    const V = ta.value.split("\n"), one = ta.selectionStart === ta.selectionEnd, p = one && at != null ? at : ta.selectionStart, q = one ? p : ta.selectionEnd;
    const where = x => { let i = 0; while (i < V.length - 1 && x > V[i].length) x -= V[i++].length + 1; return [i, x]; }, off = (L, i, c) => L.slice(0, i).reduce((n, l) => n + l.length + 1, 0) + c;
    const [a, ca] = where(p), [e, ce] = where(q); let b = e; if (!one && b > a && !ce) b--; const lb = nestOf(V[b]); if (lb >= 0) while (b + 1 < V.length && nestOf(V[b + 1]) > lb) b++;   // (the points under it go with it)
    const N = [...V]; for (let i = a; i <= b; i++) { const l = nestOf(V[i]); if (l < 0) continue; const to = d < 0 ? Math.max(0, l - 1) : Math.max(l, Math.min(4, l + 1, i ? nestOf(N[i - 1]) + 1 : 0)); N[i] = NEST.repeat(to) + V[i].trimStart(); }
    if (N.every((l, i) => l === V[i])) return false; if (dry) return true;
    ta.focus({ preventScroll: true }); typeIn(ta, off(V, a, 0), off(V, b, V[b].length), N.slice(a, b + 1).join("\n"));
    const to = (i, c) => off(N, i, Math.max(0, c + N[i].length - V[i].length)); ta.setSelectionRange(to(a, ca), to(e, ce)); return true;
  }
  function bulletKey(ta, ev) {
    if (ev.key === "Tab" && !ev.isComposing && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { const v = ta.value, a = ta.selectionStart, z = v.indexOf("\n", ta.selectionEnd); if (!v.slice(a ? v.lastIndexOf("\n", a - 1) + 1 : 0, z < 0 ? v.length : z).split("\n").some(l => nestOf(l) >= 0)) return; ev.preventDefault(); return void bulletNest(ta, ev.shiftKey ? -1 : 1); }
    if (ev.isComposing || ev.ctrlKey || ev.metaKey || ev.altKey || ta.selectionStart !== ta.selectionEnd) return;
    const at = ta.selectionStart, from = ta.value.lastIndexOf("\n", at - 1) + 1, line = ta.value.slice(from, at);
    if (ruleKey(ta, ev, at, from, line)) return;
    if (ev.key === " " && /^\s*[-*]$/.test(line)) { ev.preventDefault(); typeIn(ta, at - 1, at, "• "); }
    else if (ev.key === "Enter" && !ev.shiftKey) { const m = /^(\s*[•✓] ?)(.*)$/.exec(line); if (!m) return; ev.preventDefault(); if (m[2].trim() || (ta.value[at] ?? "\n") !== "\n") typeIn(ta, at, at, "\n" + m[1].replace("✓", "•").replace(/ ?$/, " ")); else if (nestOf(line) < 1 || !bulletNest(ta, -1)) typeIn(ta, from, at, ""); }
    else if (ev.key === "Backspace" && /^\s*[•✓] $/.test(line)) { ev.preventDefault(); if (nestOf(line) < 1 || !bulletNest(ta, -1)) typeIn(ta, from, at, ""); }
  }
  function bulletLines(ta) {
    const v = ta.value; let a = ta.selectionStart, b = ta.selectionEnd; if (a === b) { a = 0; b = v.length; }
    a = v.lastIndexOf("\n", a - 1) + 1; { const e = v.indexOf("\n", Math.max(a, b - 1)); b = e < 0 ? v.length : e; }
    const L = v.slice(a, b).split("\n"), on = L.some(l => l.trim() && !isRule(l)) && L.every(l => !l.trim() || isRule(l) || /^\s*[•✓] /.test(l));
    const out = L.map(l => on ? l.replace(/^(\s*)[•✓] /, "$1") : !l.trim() && L.length > 1 || isRule(l) || /^\s*[•✓] /.test(l) ? l : "• " + l).join("\n");
    ta.focus({ preventScroll: true }); typeIn(ta, a, b, out);
  }
  /* 1.0.556: THE TEXT SIZE of the notes: Cmd (Ctrl) with + - 0 while writing in one, or the right-click menu. One for all of them */
  const NOTE_K = [.8, .9, 1, 1.15, 1.3, 1.5, 1.75, 2]; let noteK = 1;
  const noteKSet = v => { noteK = NOTE_K.includes(+v) ? +v : 1; const s = document.documentElement.style; if (noteK === 1) s.removeProperty("--nt-k"); else s.setProperty("--nt-k", noteK); };
  const noteSize = d => { noteKSet(d ? NOTE_K[Math.max(0, Math.min(NOTE_K.length - 1, NOTE_K.indexOf(noteK) + d))] : 1); vstore.set("vosNoteSize", String(noteK)); };
  vstore.get("vosNoteSize").then(noteKSet);
  try { chrome.storage.onChanged.addListener((ch, a) => { if (a === "local" && "vosNoteSize" in ch) noteKSet(ch.vosNoteSize.newValue); }); } catch (e) {}   // (the other windows)
  function sizeKey(ev) {                              // (the key's place too: an Arabic keyboard)
    if (!(ev.metaKey || ev.ctrlKey) || ev.altKey) return false;
    const c = ev.code, k = ev.key, d = c === "NumpadAdd" || c === "Equal" || k === "+" || k === "=" ? 1 : c === "NumpadSubtract" || c === "Minus" || k === "-" ? -1 : c === "Digit0" || c === "Numpad0" || k === "0" ? 0 : null;
    if (d === null) return false; ev.preventDefault(); noteSize(d); return true;
  }
  /* 1.0.560: DONE: a bullet clicked is a check mark, its line dimmed and struck through; again: back. In the note's text it is "✓ ".
     The text you see is a layer over the textarea (the same font and breaks), which draws those lines; the textarea keeps all the rest */
  const noteView = card => card.querySelector(".lp-nt-view");
  /* 1.0.566: BOLD (Cmd B) AND HIGHLIGHT (Cmd U, where others underline). The textarea has the words alone; card.__f has each letter's
     style ("1" bold, "2" highlighted, "3" both, "0" none). Saved in the note's text as **bold** and ==highlight==, so it syncs as ever
     (inside a word: U+2060 beside the marks; a**b**c or x==y==z written by hand stay as they are) */
  const NT_MARK = /\u2060?(?:(?<![\p{L}\p{N}*])\*\*([^\s*](?:.*?[^\s*])??)\*\*(?![\p{L}\p{N}*])|(?<![\p{L}\p{N}=])==([^\s=](?:.*?[^\s=])??)==(?![\p{L}\p{N}=]))\u2060?/gu;
  function noteLine(l, bits = 0) {                    // a saved line -> [its words, their styles]
    let t = "", f = "", at = 0; const add = x => { t += x; f += String(bits).repeat(x.length); };
    for (const m of l.matchAll(NT_MARK)) { add(l.slice(at, m.index)); const [a, b] = noteLine(m[1] ?? m[2], bits | (m[1] != null ? 1 : 2)); t += a; f += b; at = m.index + m[0].length; }
    add(l.slice(at)); return [t, f];
  }
  function noteMark(t, f, bit = 1) {                  // and back
    if (bit > 2 || !/[1-3]/.test(f)) return t; const out = [], W = /[\p{L}\p{N}]/u, q = bit === 1 ? "**" : "=="; let i = 0;
    while (i < t.length) { const on = f[i] & bit; let j = i; while (j < t.length && (f[j] & bit) === on) j++; let a = i, b = j;
      if (on) { while (a < b && (/\s/.test(t[a]) || t[a] === q[0])) a++; while (b > a && (/\s/.test(t[b - 1]) || t[b - 1] === q[0])) b--; }
      if (!on || a === b) out.push(noteMark(t.slice(i, j), f.slice(i, j), bit + 1));
      else out.push(noteMark(t.slice(i, a), f.slice(i, a), bit + 1), W.test(t[a - 1] || "") ? "\u2060" : "", q, noteMark(t.slice(a, b), f.slice(a, b), bit + 1), q, W.test(t[b] || "") ? "\u2060" : "", noteMark(t.slice(b, j), f.slice(b, j), bit + 1));
      i = j; }
    return out.join("");
  }
  function noteIn(card, raw) {                        // a saved note into the widget
    const L = raw.split("\n").map(l => noteLine(l)), ta = card.querySelector("textarea"), v = L.map(l => l[0]).join("\n"); card.__raw = raw; card.__f = L.map(l => l[1]).join("0"); card.__v = v; card.__pen = null; card.__kept = null; if (ta.value !== v) ta.value = v; paintNote(card);
  }
  function noteOut(card) {                            // the widget's note, as it is saved
    const F = card.__f || ""; let at = 0; return card.querySelector("textarea").value.split("\n").map(l => { const f = F.slice(at, at + l.length).padEnd(l.length, "0"), n = /^\s*(?:[•✓] ?)?/.exec(l)[0].length; at += l.length + 1; return l.slice(0, n) + noteMark(l.slice(n), f.slice(n)); }).join("\n");
  }
  function noteTyped(card) {                          // after a change: every letter keeps its style; new ones go on as the letter before them
    const ta = card.querySelector("textarea"), v = ta.value, was = card.__v ?? "", F = (card.__f || "").padEnd(was.length, "0"), pen = card.__pen; card.__pen = null; if (v === was) return;
    const kept = card.__kept?.find(s => s[0] === v); if (kept) { card.__v = v; card.__f = kept[1]; card.__raw = null; return; } card.__kept = null;   // 1.0.574: (cleared, or that undone: each letter's style as it was)
    const part = (a, f, b, end) => { let i = 0, j = 0; const m = Math.min(a.length, b.length), top = Math.min(m, Math.max(0, end)); while (i < top && a[i] === b[i]) i++; while (j < m - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
      const c = pen ?? (i && b[i - 1] !== "\n" ? f[i - 1] : "0"); return f.slice(0, i) + [...b.slice(i, b.length - j).split("")].map(x => x === "\n" ? "0" : c).join("") + (j ? f.slice(a.length - j) : ""); };
    const A = was.split("\n"), B = v.split("\n");
    if (A.length === B.length) { let a = 0, b = 0; card.__f = B.map((l, i) => { const f = F.slice(a, a + A[i].length), o = l === A[i] ? f : part(A[i], f, l, ta.selectionEnd - b); a += A[i].length + 1; b += l.length + 1; return o; }).join("0"); }   // (a line at a time: bullets on many lines at once)
    else card.__f = part(was, F, v, ta.selectionEnd);
    card.__v = v; card.__raw = null;
  }
  const noteHas = (card, a, b, bit) => { let any = false; for (let i = a; i < b; i++) if (/\S/.test(card.__v?.[i] || " ")) { any = true; if (!(card.__f[i] & bit)) return false; } return any; };
  function noteRange(card, at) {                      // what a style goes on: the words chosen, else the line there (at: null - the pen only)
    const ta = card.querySelector("textarea"), v = ta.value; let a = ta.selectionStart, b = ta.selectionEnd; if (a !== b || at == null) return [a, b];
    a = v.lastIndexOf("\n", at - 1) + 1; b = v.indexOf("\n", at); if (b < 0) b = v.length; return [a + /^\s*(?:[•✓] ?)?/.exec(v.slice(a, b))[0].length, b];
  }
  function noteStyle(card, bit, at) {
    const ta = card.querySelector("textarea"), [a, b] = noteRange(card, at); card.__kept = null; card.__f = (card.__f || "").padEnd(ta.value.length, "0");
    if (a === b) { if (at == null) { const now = card.__pen ?? (a && ta.value[a - 1] !== "\n" ? card.__f[a - 1] : "0"); card.__pen = String(now ^ bit); } return; }   // (nothing chosen: what you write next)
    const on = !noteHas(card, a, b, bit); card.__f = card.__f.slice(0, a) + [...card.__f.slice(a, b)].map(c => on ? c | bit : c & ~bit).join("") + card.__f.slice(b); card.__raw = null; ta.dispatchEvent(new Event("input"));
  }
  function styleKey(card, ev) {
    if (!(isMac ? ev.metaKey && !ev.ctrlKey : ev.ctrlKey && !ev.metaKey) || ev.altKey || ev.shiftKey) return false;
    const bit = ev.code === "KeyB" ? 1 : ev.code === "KeyU" ? 2 : 0; if (!bit) return false; ev.preventDefault(); if (!ev.repeat) noteStyle(card, bit, null); return true;
  }
  function noteRuns(box, t, f) {                      // letters of one style together (drawn no wider than plain: the textarea under it breaks its lines at the same places)
    for (let i = 0; i < t.length;) { let j = i; while (j < t.length && f[j] === f[i]) j++; if (f[i] === "0") box.append(t.slice(i, j)); else { const e = document.createElement("span"); if (f[i] & 1) e.setAttribute("data-b", ""); if (f[i] & 2) e.setAttribute("data-h", ""); e.textContent = t.slice(i, j); box.append(e); } i = j; }
  }
  function paintNote(card) {
    const ta = card.querySelector("textarea"), z = noteView(card); if (!ta || !z) return; const L = ta.value.split("\n"), F = card.__f || ""; let pos = 0;
    while (z.childElementCount > L.length) z.lastElementChild.remove();
    L.forEach((t, i) => { const f = F.slice(pos, pos + t.length).padEnd(t.length, "0"), key = t + "\n" + f; pos += t.length + 1; let e = z.children[i]; if (e?.__t === key) return; if (!e) { e = document.createElement("div"); z.appendChild(e); } e.__t = key; e.textContent = "";
      const m = /^(\s*)([•✓])(.*)$/.exec(t); e.toggleAttribute("data-done", m?.[2] === "✓"); e.toggleAttribute("data-hr", isRule(t)); if (!m) { if (t) noteRuns(e, t, f); else e.textContent = "\u200b"; return; }
      const b = document.createElement("span"), s = document.createElement("span"); b.className = "lp-nt-bl"; b.textContent = m[2]; { const v = nestOf(t); if (v > 0 && m[2] === "•") b.dataset.l = v % 2 ? 1 : 2; } const g = /^ */.exec(m[3])[0]; const n = t.length - m[3].length + g.length; noteRuns(s, t.slice(n), f.slice(n)); e.append(m[1], b, g, s); });
    card.toggleAttribute("data-dn", noteDone(ta));
    if (z.scrollTop !== ta.scrollTop) z.scrollTop = ta.scrollTop;
  }
  function bulletAt(card, x, y) {                     // the line whose bullet is there (a little around it too)
    const z = noteView(card); if (!z) return -1; const a = z.getBoundingClientRect(); if (y < a.top || y > a.bottom) return -1;
    return [...z.children].findIndex(e => { const r = e.querySelector(".lp-nt-bl")?.getBoundingClientRect(); return r && y >= r.top - 1 && y <= r.bottom + 1 && x >= r.left - 9 && x <= r.right + 4; });
  }
  function bulletDone(card, i) {
    const ta = card.querySelector("textarea"), L = ta.value.split("\n"), m = /^(\s*)([•✓])/.exec(L[i] || ""); if (!m) return;
    const at = L.slice(0, i).reduce((n, l) => n + l.length + 1, 0) + m[1].length, c = m[2] === "•" ? "✓" : "•", a = ta.selectionStart, b = ta.selectionEnd;
    if (document.activeElement === ta) { typeIn(ta, at, at + 1, c); ta.setSelectionRange(a, b); } else { ta.setRangeText(c, at, at + 1, "preserve"); ta.dispatchEvent(new Event("input")); }
  }
  /* 1.0.574: CLEAR COMPLETED: point at the right top corner of a note with checked points (or right-click). One undo brings them back */
  const noteDone = ta => /^\s*✓/m.test(ta.value);
  function clearDone(card) {
    const ta = card.querySelector("textarea"), old = ta.value, F = (card.__f || "").padEnd(old.length, "0"), keep = []; let at = 0, cut = false;
    for (const l of old.split("\n")) { const f = F.slice(at, at + l.length); at += l.length + 1;
      if (/^\s*✓/.test(l)) { cut = true; continue; }
      if (cut && !l.trim() && !(keep.at(-1)?.[0].trim())) continue;   // (one empty line where they were, not two)
      cut = false; keep.push([l, f]); }
    if (keep.length === old.split("\n").length) return; if (cut) while (keep.length && !keep.at(-1)[0].trim()) keep.pop();
    const v = keep.map(k => k[0]).join("\n"); card.__kept = [[old, F], [v, keep.map(k => k[1]).join("0")]]; card.__pen = null;
    ta.focus({ preventScroll: true }); typeIn(ta, 0, old.length, v);
  }
  /* 1.0.605: FOLDERS, all from the right-click menu. The Notes widget shows all notes or one folder (kept with the widget: fo); a note
     goes to a folder by its menu, several after Select. The folders are Vivaldi's own (js/floating-tile.js: vosNotebook) */
  const noteFolder = card => { const N = window.vosNotebook, w = card.__get?.(); let f = w?.fo; for (let i = 0; f && i < 9 && !N?.folders.includes(f); i++) f = N?.fwas[f]; return f && N.folders.includes(f) ? f : ""; };
  const noteShown = card => { const f = noteFolder(card); const q = card.__app && card.__find; return (window.vosNotebook?.list || []).filter(n => (!f || n.f === f) && (!q || noteTitle(n.content).toLowerCase().includes(q) || n.content.toLowerCase().includes(q))); };   // 1.0.608: the list is only notes; the folders are in the menu
  const noteFolderShow = (card, f) => { const w = card.__get(); if (card.__app) noteLevel(card, false); if (f) w.fo = f; else delete w.fo; card.__saved?.(); notePick(card, null); };
  function notePick(card, ids) {                      // the chosen notes (null: not choosing)
    card.__sel = ids ? new Set(ids) : null; card.toggleAttribute("data-pick", !!ids); const w = card.__get?.(); if (w) drawNote(card, w);
    if (card.__selOff) { removeEventListener("pointerdown", card.__selOff, true); card.__selOff = null; }
    if (ids) addEventListener("pointerdown", card.__selOff = ev => { if (!card.isConnected || (!card.contains(ev.target) && !ev.target?.closest?.(".lp-menu, .lp-sheet"))) notePick(card, null); }, true);   // (a click elsewhere: done)
  }
  const folderItem = (name, on, fn) => done => { const b = document.createElement("button"); b.type = "button"; b.className = "lp-menu-item" + (on ? " lp-menu-on" : ""); menuLabel(b, "Folder"); b.querySelector(".lp-mi-text").textContent = name; b.addEventListener("click", ev => { ev.stopPropagation(); done(); fn(); }); return b; };   // (its own icon, whatever its name is)
  const newFolder = then => askName("New Folder", "", "Create", async v => { const f = await window.vosNotebook.mkdir(v); if (f) then(f); });
  const folderMove = (card, ids) => { const N = window.vosNotebook, at = new Set(ids.map(id => N.list.find(n => n.id === id)?.f ?? "")), one = at.size === 1 ? [...at][0] : null, go = async f => { await card.__flush?.(); await N.into(ids, f); notePick(card, null); };
    return [["No Folder", () => go(""), one === ""], ...(N.folders.length ? ["-"] : []), ...N.folders.map(f => folderItem(f, one === f, () => go(f))), "-", ["New Folder", () => newFolder(go)]]; };
  const folderRename = f => askName("Rename Folder", f, "Rename", v => window.vosNotebook.rename(f, v));
  const folderDelete = f => { const N = window.vosNotebook, c = N.list.filter(n => n.f === f).length; askFirst(`Delete "${f}"?`, c ? `Its ${c === 1 ? "note stays" : c + " notes stay"}, outside folders.` : "The folder is empty.", "Delete", () => N.rmdir(f)); };
  function folderMenu(card) {                         // Folders: which one it shows; new, rename, delete
    const N = window.vosNotebook, now = noteFolder(card), F = N.folders;
    return [["All Notes", () => noteFolderShow(card, ""), !now], ...(F.length ? ["-"] : []), ...F.map(f => folderItem(f, now === f, () => noteFolderShow(card, f))), "-", ["New Folder", () => newFolder(f => noteFolderShow(card, f))],
      ...(F.length ? [["Rename Folder", F.map(f => folderItem(f, false, () => folderRename(f)))],
        ["Delete Folder", F.map(f => folderItem(f, false, () => folderDelete(f)))]] : [])];
  }
  const noteSmall = card => { const many = card.classList.contains("lp-wk-notes"); return card.offsetHeight <= 60 || card.offsetWidth <= (many ? 120 : 80); };
  /* 1.0.628: THE NOTES APP: the same Notes, in the popup Claude and ChatGPT use (js/floating-tile.js: vosChatPopup). Its list; a click
     opens a note in its place; wide, the list stays beside the note. A sticky note opened here is one of them */
  /* 1.0.631: AS AN APP, three steps: the folders < the notes < a note. Back goes one up (wide: in the list beside the note). Search over
     the list; the line beside it is dragged, a double-click puts it back */
  function noteLevel(card, dirs) { if (!!card.__dirs === dirs && !card.__find) return; card.__dirs = dirs; card.toggleAttribute("data-dirs", dirs); card.__find = ""; const i = card.querySelector(".lp-nt-find"); if (i) i.value = ""; card.__key = "";
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) card.querySelector(".lp-nt-list").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 130, easing: "ease-out" }); }
  function noteDirs(card, box) {                      // the folders' page
    const N = window.vosNotebook, row = (name, n, d, f) => { const b = document.createElement("button"); b.type = "button"; b.className = "lp-nt-row lp-nt-dir"; b.innerHTML = `<svg viewBox="0 0 16 16"><path d="${d}"/></svg><span></span><i></i>`; b.children[1].textContent = name; b.lastChild.textContent = n; if (f != null) b.dataset.f = f; box.appendChild(b); return b; };
    const F = "M2 4.600c0-.8.600-1.400 1.400-1.400h2.700l1.500 1.600h5c.8 0 1.400.600 1.400 1.400v5.200c0 .8-.600 1.400-1.400 1.400H3.400c-.8 0-1.400-.600-1.400-1.400z";
    row("All Notes", N.list.length, "M4.200 2.500h7.600c.7 0 1.200.5 1.200 1.200v8.600c0 .7-.5 1.200-1.200 1.200H4.200c-.7 0-1.200-.5-1.200-1.200V3.700c0-.7.5-1.200 1.200-1.200zM5.700 6h4.600M5.700 8.500h3", ""); for (const f of N.folders) row(f, N.list.filter(n => n.f === f).length, F, f);
    row("New Folder", "", "M8 3v10M3 8h10").classList.add("lp-nt-new");
  }
  /* 1.0.656: the notes in the Notes app dragged into another order (not while searching or choosing; by finger the list scrolls) */
  function noteSort(card, list) {
    let done = 0; list.addEventListener("click", ev => { if (Date.now() - done < 80) { ev.preventDefault(); ev.stopPropagation(); } }, true);
    list.addEventListener("pointerdown", ev => {
      const row = ev.target.closest(".lp-nt-row[data-n]"); if (!row || ev.button || ev.pointerType === "touch" || card.__sel || card.__find || card.__dirs) return;
      const y0 = ev.clientY, x0 = ev.clientX, s0 = list.scrollTop; let on = false, R, T, i0, i, h, at = y0, raf = 0;
      const place = () => { const lo = T[0] - T[i0], hi = T[R.length - 1] - T[i0], d = Math.max(lo - 6, Math.min(hi + 6, at - y0 + list.scrollTop - s0)), c = T[i0] + d + h / 2; row.style.translate = `0 ${d}px`;
        i = R.reduce((n, e, k) => n + (k !== i0 && T[k] + h / 2 + (k < i0 ? h / 2 : -h / 2) < c ? 1 : 0), 0); R.forEach((e, k) => { if (k === i0) return; const v = k > i0 && k <= i ? `0 ${-h}px` : k < i0 && k >= i ? `0 ${h}px` : ""; if (e.style.translate !== v) e.style.translate = v; }); };
      const run = () => { raf = 0; const b = list.getBoundingClientRect(), p = parseFloat(getComputedStyle(list).paddingTop) || 0, v = at < b.top + p + 18 ? -7 : at > b.bottom - 22 ? 7 : 0, w = list.scrollTop; if (v) { list.scrollTop += v; if (list.scrollTop !== w) place(); } if (on) raf = requestAnimationFrame(run); };   // (held at an end: it scrolls on)
      const mv = e => { if (e.pointerId !== ev.pointerId) return; if (!e.buttons) return end(e); at = e.clientY;
        if (!on) { if (Math.hypot(at - y0, e.clientX - x0) < 5) return; on = card.__drag = true; R = [...list.querySelectorAll(".lp-nt-row[data-n]")]; T = R.map(q => q.offsetTop); i = i0 = R.indexOf(row); h = R.length > 1 ? Math.abs(T[1] - T[0]) : row.offsetHeight; try { list.setPointerCapture(ev.pointerId); } catch (x) {} list.setAttribute("data-sorting", ""); row.setAttribute("data-lift", ""); raf = requestAnimationFrame(run); }
        place(); };
      const end = e => { if (e.pointerId != null && e.pointerId !== ev.pointerId) return; for (const [n, f] of [["pointermove", mv], ["pointerup", end], ["pointercancel", end], ["keydown", key]]) removeEventListener(n, f, true); if (!on) return; on = false; cancelAnimationFrame(raf); done = Date.now();
        const ok = e.type === "pointerup" || e.type === "pointermove", d = parseFloat(row.style.translate.split(" ")[1]) || 0, go = ok && i !== i0, rest = R.filter(q => q !== row); list.removeAttribute("data-sorting"); for (const q of R) q.style.removeProperty("translate"); if (go) list.insertBefore(row, rest[i] || rest.at(-1).nextSibling);
        const from = T[i0] + d - row.offsetTop, off = () => row.removeAttribute("data-lift"); if (matchMedia("(prefers-reduced-motion: reduce)").matches) off(); else { row.animate([{ translate: `0 ${from}px` }, { translate: "0 0" }], { duration: 170, easing: "cubic-bezier(.2,.9,.3,1)" }).onfinish = off; setTimeout(off, 260); }
        setTimeout(() => { card.__drag = false; if (go) window.vosNotebook.order(row.dataset.n, rest[i - 1]?.dataset.n, rest[i]?.dataset.n); drawNote(card, card.__get()); }, 180); };
      const key = e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end({ type: "cancel" }); } };
      for (const [n, f] of [["pointermove", mv], ["pointerup", end], ["pointercancel", end], ["keydown", key]]) addEventListener(n, f, true);
    });
  }
  function noteAppParts(card) {                       // the search and the line, once
    const i = document.createElement("input"), h = document.createElement("div"), A = window.vosNotesApp, list = card.querySelector(".lp-nt-list"); i.type = "text"; i.className = "lp-nt-find"; i.placeholder = "Search"; i.spellcheck = false; i.setAttribute("aria-label", "Search notes"); list.before(i); h.className = "lp-nt-size"; card.appendChild(h); noteSort(card, list);
    i.addEventListener("input", () => { card.__find = i.value.trim().toLowerCase(); drawNote(card, card.__get()); });
    for (const n of ["keydown", "keyup", "keypress"]) i.addEventListener(n, ev => { ev.stopPropagation(); if (n !== "keydown") return; const r = card.querySelector(".lp-nt-row[data-n]");
      if (ev.key === "Escape") { ev.preventDefault(); if (i.value) { i.value = ""; i.dispatchEvent(new Event("input")); } else i.blur(); } else if (ev.key === "ArrowDown") { ev.preventDefault(); r?.focus(); } else if (ev.key === "Enter") r?.click(); });
    list.addEventListener("keydown", ev => { const d = ev.key === "ArrowDown" ? "nextElementSibling" : ev.key === "ArrowUp" ? "previousElementSibling" : 0, r = d && document.activeElement?.closest?.(".lp-nt-row"); if (!r) return; ev.preventDefault(); ev.stopPropagation(); (r[d] || (d[0] === "p" && !card.__dirs ? i : r)).focus(); });
    let d = null; h.addEventListener("pointerdown", ev => { if (ev.button) return; ev.preventDefault(); ev.stopPropagation(); d = { x: ev.clientX, w: card.querySelector(".lp-nt-list").offsetWidth }; h.setPointerCapture(ev.pointerId); });
    h.addEventListener("pointermove", ev => { if (d) A.side(d.w + ev.clientX - d.x); }); const end = () => { if (d) { d = null; vstore.set("vosNotesSide", String(A.sw)); } }; h.addEventListener("pointerup", end); h.addEventListener("lostpointercapture", end);
    h.addEventListener("dblclick", ev => { ev.stopPropagation(); A.side(200); vstore.set("vosNotesSide", "200"); });
  }
  window.vosNotesApp = {
    sw: 200, side(w) { const c = this.card; if (w) this.sw = Math.round(Math.max(130, Math.min(420, c.offsetWidth - 220, w))); c.style.setProperty("--side", Math.max(130, Math.min(this.sw, c.offsetWidth - 220)) + "px"); },   // (a narrower popup: narrower too, its own width kept)
    w: { k: "notes" }, card: null,
    fill(body, win) {
      const box = document.createElement("div"), A = this; box.className = "vos-nt-app";
      const card = this.card = window.vosWidgets.make(this.w, { get: () => A.w, saved: () => vstore.set("vosNotesApp", A.w.fo || ""), size: "s" }); card.__app = true; noteAppParts(card); box.appendChild(card); body.appendChild(box);
      vstore.get("vosNotesApp").then(f => { if (f && !A.w.fo) { A.w.fo = f; drawNote(card, A.w); } }).catch(() => {});
      card.addEventListener("contextmenu", ev => { ev.preventDefault(); ev.stopPropagation(); A.menu(ev.clientX, ev.clientY); });
      vstore.get("vosNotesSide").then(v => { if (+v) A.sw = +v; A.side(); }).catch(() => {});
      new ResizeObserver(() => A.fit()).observe(box); drawNote(card, this.w); this.fit(); this.tone(win);
    },
    fit() { const c = this.card; if (!c?.isConnected) return; this.side(); const two = c.offsetWidth >= 480; if (two === !!c.__two) return; c.__two = two; c.toggleAttribute("data-two", two); c.__key = "";
      if (two && !c.__open) { const n = noteShown(c)[0]; if (n) return void c.__show(n.id); } drawNote(c, this.w); },
    tone(win) { clearTimeout(this.t); win ||= this.card?.closest(".vos-chatwin"); const go = () => { if (win?.isConnected && this.card) win.style.setProperty("--vos-bub-bg", getComputedStyle(this.card).getPropertyValue("--nt").trim() || "#fff"); }; go(); this.t = setTimeout(go, 60); },   // (its arrow in the note's own colour)
    async open(from, id, el) {                       // id: that note ("": a new one; none: as it was)
      const P = window.vosNotesPop; if (!P) return; await from?.__flush?.(); if (!P.isOpen() || id === undefined) await P.toggle(from); if (!P.isOpen()) return;
      const c = this.card; if (!c || id === undefined) return; if (id && this.w.fo && window.vosNotebook?.list.find(n => n.id === id)?.f !== this.w.fo) delete this.w.fo; noteLevel(c, false);
      await c.__show(id); if (!id) c.querySelector("textarea").focus({ preventScroll: true });
      if (el && !id) c.__made = i => { const w = el.__get?.(); if (w && w.k === "note" && !w.n) { w.n = i; window.vosNotebook.color(i, w.c ?? 0); el.__saved?.(); drawNote(el, w); } }; else c.__made = null;   // (an empty sticky note: what you write here is its own)
    },
    menu(x, y) {
      document.querySelector("#browser > .vos-nt-menu")?.remove(); const m = document.createElement("div"); m.className = "lp-menu vos-vars vos-nt-menu"; const off = () => { (m.__vosSides || []).forEach(s => s.__close?.()); m.remove(); for (const t of ["pointerdown", "keydown", "blur"]) removeEventListener(t, out, true); };
      const out = ev => { if (ev.type === "blur" && ev.target !== window) return; if (ev.type === "keydown" ? ev.key !== "Escape" : ev.target instanceof Node && m.contains(ev.target)) return; if (ev.type === "keydown") { ev.preventDefault(); ev.stopPropagation(); } off(); };
      window.vosWidgets.items(m, this.card, off); for (const t of ["pointerdown", "click"]) m.addEventListener(t, ev => ev.stopPropagation()); m.addEventListener("contextmenu", ev => { ev.preventDefault(); ev.stopPropagation(); });
      (document.getElementById("browser") || document.body).appendChild(m); m.style.left = Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8)) + "px"; m.style.top = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8)) + "px";
      setTimeout(() => { for (const t of ["pointerdown", "keydown", "blur"]) addEventListener(t, out, true); });
    },
  };
  function buildNote(card, many) {
    card.innerHTML = (many ? '<div class="lp-nt-head"><button type="button" class="lp-nt-b lp-nt-back" aria-label="All notes"><svg viewBox="0 0 12 12"><path d="M7.5 2L3.500 6l4 4"/></svg></button><button type="button" class="lp-nt-b lp-nt-add" aria-label="New note"><svg viewBox="0 0 12 12"><path d="M6 1.500v9M1.500 6h9"/></svg></button></div><div class="lp-nt-list"></div>' : "") + '<button type="button" class="lp-nt-b lp-nt-clr" aria-label="Clear completed" title="Clear Completed"><svg viewBox="0 0 16 16"><path d="M2.500 4.300h11M6 4.300V2.600h4v1.700M3.900 4.300l.6 9.100h7l.6-9.100M6.700 7v3.700M9.300 7v3.700"/></svg></button><button type="button" class="lp-nt-hd" aria-label="Open Notes"></button>' +
      '<textarea class="lp-nt" aria-label="Note" spellcheck="false" placeholder="Write a note"></textarea><div class="lp-nt lp-nt-view" aria-hidden="true"></div>';
    const ta = card.querySelector("textarea"); let t = 0, x = 0, y = 0;
    const ref = () => many ? card.__open : { get id() { return card.__get().n; }, set id(v) { const w = card.__get(); w.n = v; window.vosNotebook?.color(v, w.c ?? 0); card.__saved?.(); } };
    const save = () => { clearTimeout(t); t = 0; const r = ref(), v = noteOut(card); if (!r) return Promise.resolve();   // (one after the other: a new note is made once)
      card.__q = (card.__q || Promise.resolve()).then(async () => { const N = window.vosNotebook; if (!N || (!r.id && !v.trim())) return; const id = await N.put(r.id, v, many ? noteFolder(card) : ""); card.toggleAttribute("data-err", !id); if (id && id !== r.id) { r.id = id; if (card.__made) { card.__made(id); card.__made = null; } } }).catch(() => card.setAttribute("data-err", "")).then(() => { if (!t) card.__dirty = false; });
      return card.__q; };
    card.__flush = () => t ? save() : (card.__q || Promise.resolve());
    card.__show = async id => { await card.__flush(); if (many) { card.__open = id === null ? null : { id }; if (id) noteChosen(id); } else { const w = card.__get(); w.n = id || undefined; card.__saved?.(); } card.__dirty = false; noteIn(card, ""); drawNote(card, card.__get());
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) (many && !card.__open ? card.querySelector(".lp-nt-list") : ta).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 130, easing: "ease-out" }); };
    const away = ev => { if (!card.contains(ev.target) && !ev.target?.closest?.(".lp-menu")) ta.blur(); };   // 1.0.560: a click anywhere else: done writing
    ta.addEventListener("focus", () => addEventListener("pointerdown", away, true)); ta.addEventListener("blur", () => removeEventListener("pointerdown", away, true));
    ta.addEventListener("scroll", () => { const z = noteView(card); if (z) z.scrollTop = ta.scrollTop; }, { passive: true });
    ta.addEventListener("pointermove", ev => { if (!ev.buttons) ta.toggleAttribute("data-tick", /[•✓]/.test(ta.value) && bulletAt(card, ev.clientX, ev.clientY) >= 0); }, { passive: true });
    ta.addEventListener("input", () => { noteTyped(card); paintNote(card); card.__dirty = true; clearTimeout(t); t = setTimeout(save, 500); });
    ta.addEventListener("blur", () => { if (t) save(); });
    for (const n of ["keydown", "keyup", "keypress"]) ta.addEventListener(n, ev => { ev.stopPropagation(); if (n === "keydown") { if (ev.key === "Escape") ta.blur(); else if (!sizeKey(ev) && !styleKey(card, ev)) { if (/^(Arrow|Home|End|Page)/.test(ev.key)) card.__pen = null; bulletKey(ta, ev); } } });
    card.addEventListener("contextmenu", ev => { card.querySelector(".lp-nt-row[data-at]")?.removeAttribute("data-at"); const row = ev.target.closest?.(".lp-nt-hd") ? document.elementsFromPoint(ev.clientX, ev.clientY).find(e => e.classList.contains("lp-nt-row") && card.contains(e)) : ev.target.closest?.(".lp-nt-row");   /* (1.0.658: through the handle: the note under it) */ card.__row = row?.dataset.n || null; card.__dir = row?.dataset.f || null; card.__inList = !!(row || ev.target.closest?.(".lp-nt-list")); if (row && !card.__sel) { row.setAttribute("data-at", ""); addEventListener("pointerdown", () => row.removeAttribute("data-at"), { once: true, capture: true }); }   /* (the note the menu is for) */
      const c = ev.target === ta ? document.caretPositionFromPoint?.(ev.clientX, ev.clientY) : null; card.__at = c?.offsetNode === ta ? c.offset : ta.value.length; }, true);
    ta.addEventListener("wheel", ev => { if (ta.scrollHeight > ta.clientHeight + 1) ev.stopPropagation(); }, { passive: true });
    card.addEventListener("pointerdown", ev => { x = ev.clientX; y = ev.clientY; card.__pen = null; });
    card.addEventListener("pointermove", ev => { const r = card.getBoundingClientRect(), on = ev.clientY - r.top < Math.min(26, r.height * .3); if (on !== card.hasAttribute("data-top")) card.toggleAttribute("data-top", on); });   // 1.0.661: the handle only with the pointer at the top
    card.addEventListener("pointerleave", () => card.removeAttribute("data-top"));
    ta.addEventListener("mousedown", ev => { if (document.activeElement !== ta || bulletAt(card, ev.clientX, ev.clientY) >= 0) ev.preventDefault(); });   // (not being written in: a press may be the start of a drag)
    card.addEventListener("click", ev => {
      if (lp?.editing && card.closest(".lp-layer")) return; if (Math.hypot(ev.clientX - x, ev.clientY - y) > 5 && ev.detail) return;
      if (ev.target.closest(".lp-nt-hd")) return ev.stopPropagation(), void card.__flush().then(() => window.vosNotesApp.open(card, many ? card.__open?.id || undefined : card.__get().n || undefined));   // 1.0.658: the handle at the top: the Notes app
      const row = ev.target.closest(".lp-nt-row"), b = ev.target.closest(".lp-nt-b"); if (row || b) ev.stopPropagation();
      if (row?.classList.contains("lp-nt-new")) return newFolder(f => noteFolderShow(card, f)); if (row?.dataset.f != null) return noteFolderShow(card, row.dataset.f);
      if (row?.classList.contains("lp-nt-fo")) return noteFolderShow(card, "");   // (the row on top of an open folder: back to all notes)
      if (row && card.__sel) { const s = card.__sel, n = row.dataset.n; if (!s.delete(n)) s.add(n); return notePick(card, s); }
      const app = () => window.vosNotesApp.open(card, row ? row.dataset.n : many ? undefined : card.__get().n);   // 1.0.628: too small to write in: in the Notes popup. The list's empty part opens it too
      if (!card.__app && !b && many && !card.__open && (!row || noteSmall(card)) && !row?.classList.contains("lp-nt-fo") && card.closest(".vos-org")) return ev.stopPropagation(), app();
      if (!card.__app && !b && !many && noteSmall(card) && card.closest(".vos-org")) return ev.stopPropagation(), card.__get().n ? app() : card.__show("").then(() => window.vosNotesApp.open(card, "", card));
      if (row) return card.__show(row.dataset.n);
      if (b) { if (b.classList.contains("lp-nt-clr")) return ev.pointerType === "touch" && +getComputedStyle(b).opacity < .5 ? void 0 : clearDone(card);   /* (1.0.577: by finger the first tap shows it, the second clears) */
        if (b.classList.contains("lp-nt-back")) { ta.blur(); if (card.__app && (card.__two || !card.__open)) { noteLevel(card, true); return notePick(card, null); } { const f = window.vosNotebook?.list.find(n => n.id === card.__open?.id)?.f, w = card.__get(); if (f && noteFolder(card) !== f) { w.fo = f; card.__saved?.(); } } /* 1.0.637: back to the list of the folder it is in, never to every folder's notes */ return card.__show(null); } if (card.__dirs) { delete card.__get().fo; card.__saved?.(); } if (card.__app) noteLevel(card, false); return card.__show("").then(() => ta.focus({ preventScroll: true })); }
      if (ev.target === ta) { const i = bulletAt(card, ev.clientX, ev.clientY); if (i >= 0) { ev.stopPropagation(); return bulletDone(card, i); } }
      if (ev.target === ta && document.activeElement !== ta) { ta.focus({ preventScroll: true }); const c = document.caretPositionFromPoint?.(ev.clientX, ev.clientY); const at = c?.offsetNode === ta ? c.offset : ta.value.length; ta.setSelectionRange(at, at); }
    });
  }
  /* 1.0.662: the note you chose stays marked, in every list of notes (the app's and the widgets') */
  let noteNow = "";
  function noteChosen(id) { noteNow = id; for (const r of document.querySelectorAll(".lp-wk-notes .lp-nt-row[data-n]")) r.toggleAttribute("data-now", r.dataset.n === id && !r.hasAttribute("aria-pressed")); }
  function drawNote(card, w) {
    const N = window.vosNotebook, ta = card.querySelector("textarea"); if (!ta || card.__drag) return; if (N && !N.ok && Date.now() - (N.asked || 0) > 5000) { N.asked = Date.now(); N.load(); } const list = N?.list || [];
    { const r = w.k === "notes" ? "id" : "n", o = w.k === "notes" ? card.__open : card.__get?.(), to = o?.[r] && N?.ok && !list.some(n => n.id === o[r]) && N.aka?.[o[r]]; if (to) { o[r] = to; w = { ...w, n: to }; if (r === "n") card.__saved?.(); } }   // (made again by the notes' sync)
    if (w.k === "notes") {
      if (card.__open?.id && N?.ok && !card.__dirty && !list.some(n => n.id === card.__open.id)) card.__open = null;   // (deleted meanwhile)
      card.toggleAttribute("data-open", !!card.__open); if (!card.__open) delete card.dataset.c;
      if (card.__app) { const h = card.querySelector(".lp-nt-head"), t = card.__open && !card.__two ? "" : card.__dirs ? "Folders" : noteFolder(card) || "Notes"; if (h.dataset.t !== t) h.dataset.t = t; window.vosNotesApp.tone(); }
      if (!card.__open || card.__two) { if (card.__open?.id) noteNow = card.__open.id; const now = noteNow, fo = noteFolder(card), show = noteShown(card), sel = card.__sel; { const list = show, key = N?.ok ? "k" + (card.__dirs ? "d" + N.folders + "|" : "") + (card.__find || "") + "|" + fo + "|" + now + "|" + [...(sel || [])] + "|" + list.map(n => n.id + noteTitle(n.content) + (N.color(n.id) ?? "")).join("|") : "", box = card.querySelector(".lp-nt-list"); if (card.__key === key && box.childElementCount) { if (!card.__open) return; } else { card.__key = key; box.textContent = "";
        if (card.__dirs) noteDirs(card, box); else {
        if (fo && !card.__app) { const b = document.createElement("button"); b.type = "button"; b.className = "lp-nt-row lp-nt-fo"; b.setAttribute("aria-label", "Back to all notes"); b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.500 6l-6 6 6 6"/></svg>'; const t = document.createElement("span"); t.textContent = fo; b.appendChild(t); box.appendChild(b); }
        for (const n of list) { const b = document.createElement("button"); b.type = "button"; b.className = "lp-nt-row"; b.dataset.n = n.id; b.dataset.c = N.color(n.id) ?? 4; if (n.id === now && !sel) b.setAttribute("data-now", ""); const s = document.createElement("span"); s.textContent = noteTitle(n.content); b.appendChild(s); if (sel) b.setAttribute("aria-pressed", String(sel.has(n.id))); box.appendChild(b); }
        if (!list.length) { const e = document.createElement("div"); e.className = "lp-nt-none"; e.textContent = card.__find ? "Not found" : fo ? "No notes" : "No notes yet"; box.appendChild(e); } } } if (!card.__open) { if (card.__two && !card.__dirs && !card.__find && !sel && show.length) queueMicrotask(() => { if (!card.__open && card.__two) card.__show(show[0].id); }); return; } } }
    }
    const id = w.k === "notes" ? card.__open.id : w.n, n = list.find(q => q.id === id), c = String(w.k === "notes" ? (id && N?.color(id)) ?? 4 : (id && N?.color(id)) ?? w.c ?? 0);
    if (card.dataset.c !== c) card.dataset.c = c;
    if (!card.__dirty && document.activeElement !== ta && (N?.ok || !id) && card.__raw !== (n?.content ?? "")) noteIn(card, n?.content ?? "");
  }
  /* the widgets, for the Organizer (js/floating-tile.js) and for their right-click menu on the desktop */
  const menuItem = (m, label, fn, done, cls) => { const b = document.createElement("button"); b.type = "button"; b.className = "lp-menu-item" + (cls ? " " + cls : ""); menuLabel(b, label); b.addEventListener("click", ev => { ev.stopPropagation(); done(); fn(); }); m.appendChild(b); return b; };
  /* 1.0.628: Notes Sync in its own small menu: how it is, now, on or off, and Repair when it is stuck. Nothing opens */
  const syncLine = i => i.why === "off" ? "Off" : i.why ? "Sign in to Vivaldi Sync first" : i.on === undefined ? "Checking\u2026" : i.stuck ? "Stuck: notes can take 10 minutes" : i.err ? "Not saved. Bento tries again" : i.others?.length ? "On, with your " + [...new Set(i.others.map(o => o.name))].join(" and ") : "On";
  function syncMenu() {
    const S = window.vosNoteSync; let line = null; const paint = () => { if (line?.isConnected !== false) S.info().then(i => { if (line) line.textContent = syncLine(i); }); };
    const stay = (label, busy, fn) => () => { const b = document.createElement("button"); b.type = "button"; b.className = "lp-menu-item"; menuLabel(b, label); const t = b.querySelector(".lp-mi-text"); let on = false;   // (the menu stays: it says when it is done)
      b.addEventListener("click", async ev => { ev.stopPropagation(); if (on) return; on = true; t.textContent = busy; const said = await fn().catch(() => "Not possible now"); t.textContent = said; paint(); setTimeout(() => { on = false; t.textContent = label; }, 2200); }); return b; };
    return [() => { line = document.createElement("div"); line.className = "lp-menu-say"; line.setAttribute("role", "status"); line.textContent = syncLine({ on: S.on, why: S.why, err: S.err, others: S.others, stuck: S.stuck }); paint(); return line; }, "-",
      ...(S.why ? [] : [stay("Sync Now", "Syncing\u2026", async () => { await S.now(); return S.err ? "Not saved" : "Done"; })]), ["Sync Notes", () => S.turn(S.why === "off"), S.why !== "off"],
      ...(S.on && S.stuck ? [stay("Repair Sync", "Repairing\u2026", async () => await S.fix() ? "Repaired" : "Turn on Notes in Vivaldi Sync")] : [])];
  }
  window.vosWidgets = {
    kinds: WG, clocks: CLOCKS, label: k => WG[k].name, nested: nestedItem, item: menuItem,
    make(w, o) { const card = document.createElement("div"); card.className = "lp-wcard lp-wk-" + w.k; card.__get = o.get; card.__saved = o.saved; card.__s = o.size || "s"; buildWidget(card, { ...w, s: card.__s }); return card; },
    draw(card) { const w = card.__get?.(); if (w) drawWidget(card, w.k === "note" || w.k === "notes" ? w : { k: w.k, f: w.f, s: card.__s }); },
    sync: root => secSync(root), freeze, out: root => cardsOut(root), live(v) { orgLive = v; ensureTick(); },
    notes() { for (const root of new Set([document, parked?.layer, spare?.layer])) for (const c of root?.querySelectorAll(".lp-wk-note, .lp-wk-notes") || []) { const w = c.__get?.(); if (w) drawNote(c, w); } },
    items(m, card, done) {                            // what a widget's own menu has (Remove Widget is added by the one who shows it)
      const w = card?.__get?.(), N = window.vosNotebook; if (!w) return;
      if (/^go(-|$)/.test(w.k)) { const G = window.vosGo, has = g => G.in(G.of(w)).includes(g); nestedItem(m, "Edit Controls", G.can().map(g => [goName(g), () => G.set(G.of(w), g, !has(g)), has(g), () => has(g)]), done); }   // 1.0.629
      if (isClock(w.k) && card.__retype) nestedItem(m, "Clock Type", (w.s === "m" && w.k !== "clockcal" && !card.closest(".vos-org") ? [...CLOCKS, ["Wide", "wide"]] : CLOCKS).filter(([, f]) => f !== "dig" || w.k === "clockcal" || (w.s || "s") === "s").map(([l, f]) => [l, () => card.__retype(f), faceOf(w) === f]), done);
      if (isClock(w.k)) nestedItem(m, "Appearance", LOOKS.map(([l, v]) => [l, () => { if (v) w.look = v; else delete w.look; lookOf(card, v); card.__saved?.(); staleAside(); }, (w.look || "") === v]), done);
      if (isClock(w.k) && faceOf(w) !== "dig") menuItem(m, "Second Hand", () => { delete w.ns; if (w.sec) delete w.sec; else w.sec = 1; card.toggleAttribute("data-nosec", !w.sec); secSync(card); card.__saved?.(); staleAside(); }, done, w.sec ? "lp-menu-on" : "");
      if (w.k === "timer") { const st = tmState(), org = !!card.closest(".vos-org"); if (st !== "idle") menuItem(m, "Cancel Timer", () => tmDo("cancel", null, org), done); nestedItem(m, "Set Time", PRESETS.map(p => [presetLabel(p), () => tmChange(p, org), Math.round(tm.dur / 60000) === p]), done); }
      if (w.k === "note" || w.k === "notes") {
        const side = card.__two && card.__inList, id = w.k === "note" ? w.n : side ? undefined : card.__open?.id, one = w.k === "note" || !!card.__open && !side, sep = () => { const s = document.createElement("div"); s.className = "lp-menu-sep"; m.appendChild(s); };
        const bin = async ids => { for (const i of ids) await N.bin(i); notePick(card, null); }, has = i => N?.list.some(n => n.id === i);
        if (!one && card.__dirs && N) {               // 1.0.631: on the folders' page: that folder
          const f = card.__dir; card.__dir = null; if (f) { menuItem(m, "Rename Folder", () => folderRename(f), done); menuItem(m, "Delete Folder", () => folderDelete(f), done, "lp-danger"); sep(); } menuItem(m, "New Folder", () => newFolder(f => noteFolderShow(card, f)), done); return;
        }
        if (!one && card.__sel && N) {                // choosing: what to do with them
          const ids = [...card.__sel].filter(has), k = ids.length; if (k) nestedItem(m, k === 1 ? "Move to Folder" : `Move ${k} Notes to Folder`, folderMove(card, ids), done);
          if (k < noteShown(card).length) menuItem(m, "Select All", () => notePick(card, noteShown(card).map(n => n.id)), done);
          menuItem(m, "Done Selecting", () => notePick(card, null), done);
          if (k) menuItem(m, k === 1 ? "Delete Note" : `Delete ${k} Notes`, () => k === 1 ? bin(ids) : askFirst(`Delete ${k} Notes?`, "They go to the Trash in Vivaldi's Notes.", "Delete", () => bin(ids)), done, "lp-danger"); return;
        }
        const row = !one && card.__row && has(card.__row) ? card.__row : null; card.__row = null;
        if (row) { nestedItem(m, "Move to Folder", folderMove(card, [row]), done); menuItem(m, "Select Note", () => notePick(card, [row]), done); menuItem(m, "Delete Note", () => bin([row]), done, "lp-danger"); sep(); }
        if (one) { const row = document.createElement("div"); row.className = "lp-menu-cols"; const now = (id && N?.color(id)) ?? (w.k === "note" ? w.c ?? 0 : 4);
          NOTE_COLS.forEach((name, c) => { const b = document.createElement("button"); b.type = "button"; b.dataset.c = c; b.title = name; b.setAttribute("aria-label", name); b.setAttribute("aria-pressed", String(c === +now)); b.addEventListener("click", ev => { ev.stopPropagation(); done(); if (w.k === "note") { w.c = c; card.__saved?.(); } if (id) N?.color(id, c); drawNote(card, w); }); row.appendChild(b); }); m.appendChild(row); }
        if (one) { const at = card.__at ?? 0, q = isMac ? "\u2318" : "Ctrl+", [a, b] = noteRange(card, at); for (const [l, k, bit] of [["Bold", "B", 1], ["Highlight", "U", 2]]) menuItem(m, `${l} (${q}${k})`, () => { noteStyle(card, bit, at); card.querySelector("textarea").focus({ preventScroll: true }); }, done, noteHas(card, a, b, bit) ? "lp-menu-on" : ""); }
        if (one) { const ta = card.querySelector("textarea"); menuItem(m, "Bullet Points", () => bulletLines(ta), done, /^\s*[•✓] /.test(ta.value) ? "lp-menu-on" : ""); menuItem(m, "Divider (---)", () => ruleAdd(ta, card.__at ?? ta.selectionEnd), done); const at = card.__at ?? null, tab = isMac ? "\u21e7Tab" : "Shift+Tab"; if (bulletNest(ta, 1, at, true)) menuItem(m, "Indent (Tab)", () => bulletNest(ta, 1, at), done); if (bulletNest(ta, -1, at, true)) menuItem(m, `Outdent (${tab})`, () => bulletNest(ta, -1, at), done); if (noteDone(ta)) menuItem(m, "Clear Completed", () => clearDone(card), done); }
        { const q = isMac ? "\u2318" : "Ctrl "; nestedItem(m, "Text Size", [[`Bigger (${q}+)`, () => noteSize(1)], [`Smaller (${q}\u2212)`, () => noteSize(-1)], [`Default (${q}0)`, () => noteSize(0), noteK === 1]], done); }
        if (w.k === "note" && card.__more) menuItem(m, "New Note", card.__more, done);   // 1.0.548: one more beside it, this one stays
        else menuItem(m, "New Note", () => card.__show("").then(() => card.querySelector("textarea").focus({ preventScroll: true })), done);
        const rest = (N?.list || []).filter(n => n.id !== id); if (rest.length && w.k === "note") nestedItem(m, "Show Note", rest.slice(0, 12).map(n => [noteTitle(n.content), () => card.__show(n.id)]), done);
        if (N?.ok && id && has(id)) nestedItem(m, "Move to Folder", folderMove(card, [id]), done);
        if (N?.ok && !one) nestedItem(m, "Folders", folderMenu(card), done);
        if (!card.__app) menuItem(m, "Open Notes", () => window.vosNotesApp.open(card, w.k === "note" ? w.n || undefined : card.__open?.id || undefined), done);
        if (window.vosNoteSync) nestedItem(m, "Notes Sync", syncMenu(), done);
        if (id) menuItem(m, "Delete Note", async () => { await card.__flush(); card.__dirty = false; if (await N.bin(id)) card.__show(w.k === "notes" ? null : ""); }, done, "lp-danger");
      }
    },
  };
  function widgetMenu(box, x, y) {                    // a right-click on a widget of the desktop
    const w = box.__w, card = box.querySelector(".lp-wcard"); closeMenu(); const m = document.createElement("div"); m.className = "lp-menu"; m.addEventListener("click", ev => ev.stopPropagation()); m.addEventListener("pointerdown", ev => ev.stopPropagation());
    window.vosWidgets.items(m, card, closeMenu); if (m.childElementCount) { const s = document.createElement("div"); s.className = "lp-menu-sep"; m.appendChild(s); }
    menuItem(m, "Remove Widget", () => { const go = () => { widgets = widgets.filter(q => q.id !== w.id); saveWidgets(); staleAside(); const old = lp ? [...lp.grid.children].filter(e => e !== box).map(e => [e, e.getBoundingClientRect()]) : []; box.remove(); cardsOut(box); ensureTick();
      for (const e of lp?.grid.querySelectorAll(".lp-widget") || []) if (e.__w) pinEdge(e, e.__w); for (const [e, a] of old) { const b = e.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top; if (e.isConnected && Math.abs(dx) + Math.abs(dy) > 1) e.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0px 0px" }], { duration: 220, easing: "cubic-bezier(.2,.9,.3,1)" }); } };
      const a = box.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: .9 }], { duration: 130, easing: "ease-in", fill: "forwards" }); let k = 0; const end = () => { if (!k++) go(); }; a.onfinish = end; setTimeout(end, 260); }, closeMenu);
    menuOnTop(m); m.style.left = Math.min(x, innerWidth - m.offsetWidth - 8) + "px"; m.style.top = Math.min(y, innerHeight - m.offsetHeight - 8) + "px";
    { const mx = parseFloat(m.style.left), my = parseFloat(m.style.top), at = m.getBoundingClientRect(), k = m.offsetWidth ? at.width / m.offsetWidth : 1; if (Math.abs(k - 1) < 0.01) { m.style.left = 2 * mx - at.left + "px"; m.style.top = 2 * my - at.top + "px"; } }
    lp.menu = m; lp.layer.setAttribute("data-raised", "");
  }

  /* ---- drag a widget to another place among the icons ---- */
  function widgetDown(ev, el) {
    const st = { el, x: ev.clientX, y: ev.clientY, pid: ev.pointerId, on: false };
    const move = e => {
      if (e.pointerId !== st.pid) return;
      if (!st.on) {
        if (Math.hypot(e.clientX - st.x, e.clientY - st.y) < 6) return;
        st.on = true; drag = st;
        const card = el.querySelector(".lp-wcard"), r = card.getBoundingClientRect();
        const ghost = document.createElement("div");
        ghost.className = "lp-ghost lp-wghost";
        const copy = card.cloneNode(true);
        copy.style.setProperty("width", r.width / (card.currentCSSZoom || 1) + "px", "important");
        ghost.appendChild(copy); freeze(card, copy);
        ghost.style.left = r.left + "px"; ghost.style.top = r.top + "px";
        lp.layer.appendChild(ghost);
        st.ghost = ghost; st.dx = st.x - r.left; st.dy = st.y - r.top;
        el.setAttribute("data-drag-src", "");
        lp.layer.setAttribute("data-dragging", "");
        el.style.removeProperty("grid-column"); el.style.removeProperty("grid-row");   // it flows with the icons while dragged
        st.x0 = r.left; st.y0 = r.top; st.tx = 0; st.ty = 0;
      }
      st.ev = e;                                    /* 1.0.401 perf: one step a frame, the ghost moved by translate */
      if (!st.raf) st.raf = requestAnimationFrame(() => { st.raf = 0; if (drag === st) step(st.ev); });
    };
    const step = e => {
      st.tx = e.clientX - st.dx - st.x0; st.ty = e.clientY - st.dy - st.y0;
      st.ghost.style.translate = st.tx + "px " + st.ty + "px";
      const t = document.elementFromPoint(e.clientX, e.clientY)?.closest(".lp-app, .lp-widget");
      if (!t || t === el || t.parentElement !== lp.grid) return;
      const r = t.getBoundingClientRect();
      const after = e.clientY > r.bottom - r.height * 0.25 ? true : e.clientY < r.top + r.height * 0.25 ? false : e.clientX > r.left + r.width / 2;
      const ref = after ? t.nextSibling : t;
      if (ref === el || el.nextSibling === ref) return;
      flipGrid(lp.grid, () => lp.grid.insertBefore(el, ref));
    };
    const up = e => {
      if (e.pointerId !== st.pid) return;
      removeEventListener("pointermove", move, true);
      removeEventListener("pointerup", up, true);
      removeEventListener("pointercancel", up, true);
      if (!st.on) return;
      if (st.raf) { cancelAnimationFrame(st.raf); st.raf = 0; if (drag === st) step(st.ev); }   // the last move counts
      el.removeAttribute("data-drag-src");
      lp?.layer.removeAttribute("data-dragging");
      justDragged = true; setTimeout(() => { justDragged = false; }, 60);
      const order = [...lp.grid.children].filter(c => c.matches(".lp-app, .lp-widget"));
      const at = edgeOf(el, lp.grid);                // dropped at an edge: it stays at that edge
      widgets = widgets.map(w => {                  // each widget keeps its place among the icons
        const i = order.findIndex(c => c.__w?.id === w.id);
        const nw = i >= 0 ? { ...w, pos: i } : w;
        if (w.id === el.__w?.id && !inPop(w)) { nw.edge = at.edge; nw.row = at.row; }
        return nw;
      });
      el.__w = widgets.find(w => w.id === el.__w?.id) || el.__w;
      for (const c of lp.grid.querySelectorAll(".lp-widget")) if (c.__w) { c.__w = widgets.find(w => w.id === c.__w.id) || c.__w; pinEdge(c, c.__w); }
      const goal = el.querySelector(".lp-wcard").getBoundingClientRect();
      st.ghost.animate([{ translate: `${st.tx || 0}px ${st.ty || 0}px` }, { translate: `${goal.left - parseFloat(st.ghost.style.left)}px ${goal.top - parseFloat(st.ghost.style.top)}px` }],
                       { duration: 180, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)", fill: "forwards" }).finished.catch(() => {}).then(() => st.ghost.remove()) && setTimeout(() => st.ghost.remove(), 2500);
      saveWidgets(); staleAside();                  // (1.0.403: the desktop / overlay put aside show the new places too)
      drag = null;
    };
    addEventListener("pointermove", move, true);
    addEventListener("pointerup", up, true);
    addEventListener("pointercancel", up, true);
  }

  /* ---- the tab bar's widgets: Desktops, Bento, Timer - each on or off (a switch) ---- */
  const galHead = (body, title, sub) => {
    const h = document.createElement("div"); h.className = "lp-gal-head"; h.textContent = title;
    const s = document.createElement("div"); s.className = "lp-gal-sub"; s.textContent = sub;
    body.append(h, s);
  };
  function tabbarSection(body) {
    const tbw = window.vosTabbarWidgets;
    if (!tbw) return;
    galHead(body, "Tab Bar", "Tap one to show or hide it in the tab bar");
    const g = document.createElement("div"); g.className = "lp-gal-row lp-tb-tiles";
    body.append(g);
    tbTiles(g, [["bento", "Bento"], ["desktops", "Desktops"], ["tabs", "Windows and Tabs"], ["pages", "Pages"], ["dark", "Dark Mode"], ["timer", "Timer"], ["date", "Date"], ["settings", "Settings"], ["claude", "Claude"], ["chatgpt", "ChatGPT"]]);
  }
  function tbTiles(g, items) {                        // a tile each: the Widgets screen's, and Settings' (1.0.556)
    const tbw = window.vosTabbarWidgets;
    tbw.get().then(st => {
      for (const [k, name] of items) {
        const row = document.createElement("button"); row.type = "button"; row.className = "lp-tb-tile";
        row.setAttribute("role", "switch"); row.setAttribute("aria-label", name + " in the tab bar");
        const ic = document.createElement("span"); ic.className = "lp-tb-ic"; ic.innerHTML = tbw.icons?.[k] || "";
        const t = document.createElement("span"); t.className = "lp-tb-name"; t.textContent = name;
        const sw = document.createElement("span"); sw.className = "lp-tb-state";
        const paint = () => { row.toggleAttribute("data-on", !!st[k]); row.setAttribute("aria-checked", String(!!st[k])); sw.textContent = st[k] ? "On" : "Off"; };
        paint();
        row.addEventListener("click", ev => {
          ev.stopPropagation();
          st[k] = !st[k]; paint();
          Promise.resolve(tbw.set(k, st[k])).catch(() => {});
        });
        row.append(ic, t, sw);
        g.appendChild(row);
        if (k === "date" && tbw.dateFmt) {                   // how it reads (Fri / Fri 20 / Fri 20 Nov): its gear
          const gear = document.createElement("span"); gear.className = "lp-tb-gear"; gear.setAttribute("role", "button"); gear.title = "How the date reads";
          gear.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
          gear.addEventListener("click", ev => {
            ev.stopPropagation();
            document.querySelector(".lp-tb-fmt")?.remove();
            const m = document.createElement("div"); m.className = "lp-menu lp-tb-fmt";
            const head = document.createElement("div"); head.className = "lp-menu-head"; head.textContent = "Date"; m.appendChild(head);
            for (const f of ["d", "dd", "ddm"]) {
              const b = document.createElement("button"); b.type = "button"; b.className = "lp-menu-item" + (tbw.dateFmt() === f ? " lp-menu-on" : ""); b.textContent = tbw.dateText(f);
              b.addEventListener("click", e => {
                e.stopPropagation(); tbw.setDateFmt(f); m.remove();
                if (!st.date) { st.date = true; paint(); Promise.resolve(tbw.set("date", true)).catch(() => {}); }   // choosing one shows it
              });
              m.appendChild(b);
            }
            m.addEventListener("pointerdown", e => e.stopPropagation());
            (row.closest(".lp-ios") || document.body).appendChild(m);
            const r = gear.getBoundingClientRect(), host = m.offsetParent?.getBoundingClientRect() || { left: 0, top: 0 };
            m.style.position = "absolute"; m.style.left = Math.round(r.left - host.left) + "px"; m.style.top = Math.round(r.bottom - host.top + 6) + "px";
            if (r.bottom + 6 + m.offsetHeight > host.bottom - 8) m.style.top = Math.round(r.top - host.top - 6 - m.offsetHeight) + "px";   // (no room under it: over it)
            if (r.left + m.offsetWidth > host.right - 8) m.style.left = Math.round(host.right - host.left - 8 - m.offsetWidth) + "px";
            setTimeout(() => addEventListener("pointerdown", function off(e2) { if (!m.contains(e2.target)) { m.remove(); removeEventListener("pointerdown", off, true); } }, true));
          });
          row.appendChild(gear);
        }
      }
    }).catch(() => {});
  }
  /* ---- the widget gallery (Widgets, in editing mode) ---- */
  function widgetGallery() {
    if (!lp) return;
    const body = sheetBox("lp-gallery", "Widgets");
    tabbarSection(body);
    galHead(body, "Desktop", "Tap one to add it to the Launchpad");
    requestAnimationFrame(() => body.querySelectorAll(".lp-gal-row").forEach(r => { r.scrollLeft = 0; }));   // each row from its first
    let section = "";
    for (const k of Object.keys(WG)) {
      if (WG[k].org) continue;
      if (WG[k].name !== section) {
        section = WG[k].name;
        const l = document.createElement("div"); l.className = "lp-gal-group"; l.textContent = section;
        body.appendChild(l);
        body.appendChild(Object.assign(document.createElement("div"), { className: "lp-gal-row" }));
      }
      const rowEl = body.lastElementChild;
      for (const size of WG[k].sizes || ["s", "m"]) {
        const w = { id: "", k, s: size };
        const cell = document.createElement("button");
        cell.type = "button"; cell.className = "lp-gal-cell";
        const pv = widgetEl(w, true);
        cell.appendChild(pv);
        const cap = document.createElement("span");
        cap.className = "lp-gal-cap";
        cap.textContent = (WG[k].sub ? WG[k].sub + " · " : "") + (size === "s" ? "Small" : "Medium");
        cell.appendChild(cap);
        cell.addEventListener("click", ev => {
          ev.stopPropagation();
          const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
          widgets = [...widgets.map((x, i) => ({ ...x, pos: (x.pos ?? i) + (hereW(x) ? 1 : 0) })), { id, k, s: size, pos: 0, ...(lp?.pop ? { in: "pop" } : {}) }];
          saveWidgets(); closeSheet(); render(); ensureTick();
          const el = lp && [...lp.grid.querySelectorAll(".lp-widget")].find(e => e.__w?.id === id);
          el?.animate([{ transform: "scale(0.6)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 270, easing: "cubic-bezier(0.2, 0.9, 0.25, 1.1)" });   /* 1.0.401 perf: 360 -> 270 */
        });
        rowEl.appendChild(cell);
      }
    }
  }

  /* ---------------- the + button opens the Launchpad; Home shows the desktop ---------------- */
  const isHomeLabel = v => /^(go to )?home ?page\b/i.test((v || "").trim());
  function homeButton(t) {
    const btn = t?.closest?.("button, .button-toolbar");
    if (!btn || !btn.closest(".toolbar") || btn.closest(".bento-toggle")) return null;
    const els = [btn, btn.closest(".button-toolbar"), btn.querySelector?.("button")].filter(Boolean);
    return els.some(el => isHomeLabel(el.getAttribute("title")) || isHomeLabel(el.getAttribute("aria-label"))) ? btn : null;
  }
  const plusButton = t => t?.closest?.("#tabs-tabbar-container .newtab, #tabs-tabbar-container #newtab-main") || null;
  for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick"])
    document.addEventListener(type, ev => {
      if (ev.button !== 0) return;                  // right-click / middle-click: Vivaldi's own
      const plus = plusButton(ev.target), home = !plus && homeButton(ev.target);
      if (!plus && !home) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      if (type !== "click") return;
      if (plus) { if (lp && !lp.desktop) close(); else padOpen(plus); }   // (1.0.403 perf: the desktop's put aside, not thrown away)
      else { if (lp && !lp.desktop) close(true, true); window.vosShowDesktop?.(); setTimeout(syncDesk, 50); }
    }, true);

  // the "OS · Timer" toolbar button: its ring shows by the clock, and the timer opens / closes
  window.vosClockPop = btn => (clkPop ? closeClkPop() : openClkPop(btn));   // the tab bar Date: the calendar too
  window.vosTimer = { at(b, up) {                    // 1.0.638: out of the Controls card's button (up: the time is up)
      b ||= document.querySelector('#browser > .vos-org .lp-go[data-go="timer"]'); if (!shown(b)) return; if (tmPop) { const same = !!tmAt; if (up && same) return; closeTmPop(); if (same) return; }
      closeClkPop(); closeTmMenu(); openTmPop(b); }, paint: () => paintMini(), hide() { if (tmState() === "idle") { tm = { ...tm, mini: false }; saveTm(); paintMini(); setTimeout(paintMini, 700); } }, toggle() {
    if (!tm.mini) { tm = { ...tm, mini: true }; saveTm(); }
    paintMini(); ensureTick();
    setTimeout(() => (tmPop ? closeTmPop() : openTmPop()), 0);
  } };

  /* 1.0.583: ONBOARDING - six steps (websites are apps, the tab bar, the Launchpad, Bento, pages, desktops), each picture a short
     loop (transform and opacity only; none with Reduce Motion). Once on a new install (floating-tile.js calls first()), and again
     from Bento OS Settings. Get Started, Skip: the desktop */
  {

const F = 'font-family="-apple-system,system-ui,Segoe UI,sans-serif"';
// 1.0.586: drawn from the real UI - the glass bar, the Organizer with its clock, windows with dark title bars, the Launchpad's tiles
const C = { mail:'#3478f6', maps:'#34a853', music:'#fa5c3c', notes:'#f5b400', photos:'#af52de', news:'#ff375f', docs:'#4f6ef7', chat:'#30b0c7' };
const WIN = (x,y,w,h,c,name,o={}) => { const t = o.tb ?? 8, r = o.r ?? 4.5, on = o.on !== false;
  return `<g${o.cls?` class="${o.cls}"`:''}><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`+
  `<path d="M${x} ${y+t} v${-(t-r)} a${r} ${r} 0 0 1 ${r} ${-r} h${w-2*r} a${r} ${r} 0 0 1 ${r} ${r} v${t-r} z" fill="#2c2c2e"/>`+
  [0,1,2].map(k=>`<circle cx="${x+5+k*4.2}" cy="${y+t/2}" r="1.55" fill="${on?['#ff5f57','#febc2e','#28c840'][k]:'#5b5b60'}"/>`).join('')+
  `<text x="${x+w/2}" y="${y+t/2+1.7}" text-anchor="middle" font-size="4.6" font-weight="600" fill="${on?'#f2f2f7':'#8e8e93'}" ${F}>${name}</text><circle cx="${x+w-5}" cy="${y+t/2}" r="1.55" fill="#8e8e93"/>`+
  (h > 40 ? `<text x="${x+6}" y="${y+t+Math.min(14,h*.16)}" font-size="${Math.min(10,Math.max(5,w*.05))}" font-weight="500" fill="#fff" ${F}>${name}</text><rect x="${x+6}" y="${y+t+Math.min(19,h*.16+5)}" width="${w*.18}" height="2.2" fill="#fff" fill-opacity=".9"/>`+
    `<rect x="${x+6}" y="${y+t+Math.min(27,h*.16+13)}" width="${w*.5}" height="2" rx="1" fill="#fff" fill-opacity=".28"/><rect x="${x+6}" y="${y+t+Math.min(32,h*.16+18)}" width="${w*.38}" height="2" rx="1" fill="#fff" fill-opacity=".28"/>` : '')+`</g>`; };
const DOT = (x,c,white) => `<circle cx="${x}" cy="7" r="4.8" fill="${white?'#fff':'#0b0b0c'}"/><rect x="${x-1.9}" y="5.1" width="3.8" height="3.8" rx="1" fill="${c}"/>`;
const BX = [252,263.5,275,286.5];
const BAR = (o={}) => { const apps = o.apps ?? [C.mail,C.maps,C.music], act = o.act ?? 0;
  return `<rect width="480" height="14" fill="rgba(238,238,242,.9)"/><rect y="14" width="480" height=".5" fill="rgba(0,0,0,.12)"/>`+
  `<rect x="27" y="4.2" width="2.6" height="5.6" rx=".8" fill="#1d1d1f"/><rect x="30.6" y="4.2" width="2.6" height="2.6" rx=".8" fill="#1d1d1f"/><rect x="30.6" y="7.6" width="2.6" height="2.2" rx=".8" fill="#1d1d1f"/>`+
  `<rect x="39" y="5.9" width="5" height="2.2" rx="1.1" fill="#1d1d1f"/><circle cx="46.2" cy="7" r=".9" fill="#1d1d1f" fill-opacity=".5"/>`+
  `<path d="M184.5 7 h-6 m2.4 -2.4 l-2.4 2.4 l2.4 2.4" stroke="#1d1d1f" stroke-width=".9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`+
  `<rect x="188" y="2.6" width="45" height="8.8" rx="4.4" fill="rgba(0,0,0,.08)"/><circle cx="193" cy="7" r="1.9" fill="none" stroke="#1d1d1f" stroke-width=".55"/>`+
  (o.pill ?? `<text x="211" y="8.7" text-anchor="middle" font-size="4.7" font-weight="600" fill="#1d1d1f" ${F}>${o.name ?? 'Mail'}</text>`)+
  `<circle cx="240.5" cy="7" r="4.8" fill="#0b0b0c"/>${[0,1].map(i=>[0,1].map(j=>`<rect x="${238.4+i*2.4}" y="${4.9+j*2.4}" width="1.7" height="1.7" rx=".4" fill="#fff"/>`).join('')).join('')}`+
  (o.icons ?? apps.map((c,i)=>DOT(BX[i],c,i===act)).join(''))+
  `<path d="M${BX[apps.length-1]+12} 4.6 v4.8 M${BX[apps.length-1]+9.6} 7 h4.8" stroke="#1d1d1f" stroke-width=".8" stroke-linecap="round"/>`+
  `<text x="462" y="8.7" text-anchor="end" font-size="4.6" font-weight="500" fill="#1d1d1f" ${F}>Sat 19  9:41</text><rect x="467" y="4.4" width="6" height="5.2" rx="1.2" fill="none" stroke="#1d1d1f" stroke-width=".8"/><rect x="470.4" y="4.4" width="2.6" height="5.2" rx=".6" fill="#1d1d1f"/>`; };
const CLOCK = (x,y) => `<rect x="${x}" y="${y}" width="53" height="31" rx="5" fill="#1c1c1e"/><circle cx="${x+13}" cy="${y+15.5}" r="9.5" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.1" stroke-dasharray=".6 4.37"/>`+
  `<path d="M${x+13} ${y+15.5} l-3 -5.4 M${x+13} ${y+15.5} l7.2 .6" stroke="#fff" stroke-width="1" stroke-linecap="round"/><path d="M${x+13} ${y+15.5} l3.4 6" stroke="#ff9f0a" stroke-width=".5"/>`+
  `<text x="${x+41}" y="${y+10.5}" text-anchor="middle" font-size="4" font-weight="700" fill="#ff453a" ${F}>SAT</text><text x="${x+41}" y="${y+24}" text-anchor="middle" font-size="12" fill="#fff" ${F}>19</text>`;
const PG = (y,inner='',cls='') => `<rect${cls?` class="${cls}"`:''} x="6.5" y="${y}" width="53" height="32" rx="5" fill="rgba(255,255,255,.08)" stroke="rgba(255,255,255,.16)" stroke-width=".6"/>${inner}`;
const MINI = (x,y,w,h,c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.4" fill="${c}"/><rect x="${x}" y="${y}" width="${w}" height="1.8" rx=".8" fill="#2c2c2e"/>`;
const ORG = (pages=['','','']) => `<rect x="3" y="86" width="60" height="144" rx="7" fill="rgba(30,70,38,.55)" stroke="rgba(255,255,255,.12)" stroke-width=".6"/>${CLOCK(6.5,90)}`+pages.map((p,i)=>PG(125+i*35,p)).join('');
const PTR = cls => `<g class="${cls}"><path d="M0 0 L0 13 L3.4 9.6 L6 15.2 L8.3 14.2 L5.8 8.6 L10.4 8.6 Z" fill="#fff" stroke="#1d1d1f" stroke-width="1" stroke-linejoin="round"/></g>`;
const BG = `<rect width="480" height="250" rx="14" fill="url(#vos-onb-bg)"/><g stroke="#a7d98f" stroke-opacity=".13" stroke-width="3" fill="none" stroke-linecap="round"><path d="M-10 210 C 120 150, 260 120, 470 40"/><path d="M40 260 C 160 170, 300 150, 500 120"/><path d="M200 260 C 260 200, 360 170, 490 170"/><path d="M-10 120 C 80 90, 160 60, 260 -10"/></g><g stroke="#0c2414" stroke-opacity=".25" stroke-width="5" fill="none" stroke-linecap="round"><path d="M-10 170 C 140 120, 300 70, 480 -5"/><path d="M120 260 C 220 180, 360 140, 490 90"/></g>`;
const TILE = (x,y,c,g,name,cls='',d=0) => `<g${cls?` class="${cls}" style="animation-delay:${d}s"`:''}><rect x="${x}" y="${y}" width="26" height="26" rx="6.5" fill="#1c1c1e"/><rect x="${x+5}" y="${y+5}" width="16" height="16" rx="4" fill="${c}"/><text x="${x+13}" y="${y+16.4}" text-anchor="middle" font-size="9.5" font-weight="800" fill="#fff" ${F}>${g}</text><text x="${x+13}" y="${y+33}" text-anchor="middle" font-size="4.6" font-weight="600" fill="#fff" ${F}>${name}</text></g>`;
const S = [
 { t:"Websites are now Apps", d:"Every website opens as its own app, in its own window. No more tabs to hunt through.",
   svg: BG + BAR({ icons:`<g class="vos-oa1-ic">${[C.mail,C.maps,C.music].map((c,i)=>DOT(BX[i],c,i===2)).join('')}</g>`, pill:`<text class="vos-oa1-ic" x="211" y="8.7" text-anchor="middle" font-size="4.7" font-weight="600" fill="#1d1d1f" ${F}>Music</text>` }) +
   `<g class="vos-oa1-br"><rect x="120" y="44" width="240" height="160" rx="6" fill="#fff"/><path d="M120 66 v-16 a6 6 0 0 1 6 -6 h228 a6 6 0 0 1 6 6 v16 z" fill="#e8e8ed"/>${[0,1,2].map(k=>`<circle cx="${129+k*5}" cy="${50}" r="1.6" fill="${['#ff5f57','#febc2e','#28c840'][k]}"/>`).join('')}`+
   [['Mail',C.mail],['Maps',C.maps],['Music',C.music]].map(([n,c],i)=>`<rect x="${148+i*52}" y="45" width="49" height="10" rx="3" fill="${i===2?'#fff':'#dcdce2'}"/><rect x="${152+i*52}" y="48" width="4" height="4" rx="1" fill="${c}"/><text x="${159+i*52}" y="52" font-size="4.6" fill="#333" ${F}>${n}</text>`).join('')+
   `<rect x="128" y="58" width="224" height="6" rx="3" fill="#fff"/><text x="133" y="62.5" font-size="4" fill="#888" ${F}>music.com</text><rect x="120" y="66" width="240" height="138" fill="${C.music}" fill-opacity=".9"/><text x="128" y="82" font-size="9" font-weight="500" fill="#fff" ${F}>Music</text><rect x="128" y="87" width="40" height="2.2" fill="#fff"/></g>
   <g class="vos-oa1-win">${WIN(96,36,200,138,C.mail,'Mail',{on:false})}${WIN(150,58,200,140,C.maps,'Maps',{on:false})}${WIN(204,80,220,150,C.music,'Music')}</g>` },
 { t:"The Tab Bar", d:"Your open apps sit in the bar at the top. Click one and its window comes forward.",
   svg: BG + BAR({ pill:`<text class="vos-oa2-n1" x="211" y="8.7" text-anchor="middle" font-size="4.7" font-weight="600" fill="#1d1d1f" ${F}>Mail</text><text class="vos-oa2-n2" x="211" y="8.7" text-anchor="middle" font-size="4.7" font-weight="600" fill="#1d1d1f" ${F}>Maps</text>`,
     icons: [C.mail,C.maps,C.music].map((c,i)=>DOT(BX[i],c,false)).join('')+`<g class="vos-oa2-a1">${DOT(BX[0],C.mail,true)}</g><g class="vos-oa2-a2">${DOT(BX[1],C.maps,true)}</g>` }) +
   ORG() + WIN(150,74,230,150,C.maps,'Maps',{on:false}) + WIN(96,34,230,150,C.mail,'Mail',{cls:'vos-oa2-w1'}) + `<g class="vos-oa2-w2">${WIN(150,74,230,150,C.maps,'Maps')}</g>` + PTR('vos-oa2-p') },
 { t:"Launchpad is your Bookmarks", d:"Every bookmark is an app. Open the Launchpad to find and open them all.",
   svg: `<g filter="url(#vos-onb-blur)">${BG}</g><rect width="480" height="250" rx="14" fill="rgba(0,0,0,.18)"/><g class="vos-oa3-sharp">${BG}${BAR({act:2,name:'Music'})}${ORG()}${WIN(140,40,250,170,C.music,'Music')}</g>
   <rect class="vos-oa3-dim" width="480" height="250" rx="14" fill="rgba(0,0,0,.28)"/>
   <g class="vos-oa3-in"><rect x="180" y="16" width="120" height="12" rx="6" fill="rgba(255,255,255,.14)" stroke="rgba(255,255,255,.32)" stroke-width=".6"/><circle cx="187" cy="21.6" r="2" fill="none" stroke="#ddd" stroke-width=".6"/><path d="M188.4 23 l1.4 1.4" stroke="#ddd" stroke-width=".6"/><text x="192" y="23.6" font-size="5" fill="rgba(255,255,255,.7)" ${F}>Search or enter address</text>
   ${[['M',C.mail,'Mail'],['M',C.maps,'Maps'],['♪',C.music,'Music'],['N',C.news,'News'],['P',C.photos,'Photos'],['N',C.notes,'Notes'],['D',C.docs,'Docs'],
      ['C',C.chat,'Chat'],['W','#0a84ff','Weather'],['S','#ff9500','Shop'],['T','#5856d6','Travel'],['B','#ff2d55','Books'],['F','#32ade6','Files'],['V','#ef3939','Vivaldi']]
      .map(([g,c,n],i)=>TILE(108+(i%7)*40,48+Math.floor(i/7)*52,c,g,n,'vos-oa3-i',(i%7)*0.04+Math.floor(i/7)*0.1)).join('')}</g>` },
 { t:"Bento", d:"One click lays all your open apps side by side, neatly. Click again to put them back.",
   svg: BG + BAR() + ORG() + WIN(68,18,212,228,C.mail,'Mail',{cls:'vos-oa4-a'}) + WIN(284,18,193,111,C.maps,'Maps',{cls:'vos-oa4-b',on:false}) + WIN(284,133,193,113,C.music,'Music',{cls:'vos-oa4-c',on:false}) },
 { t:"Pages", d:"Keep sets of apps on pages in the Organizer. Click a page and it swaps places with your desktop.",
   svg: BG + BAR() + ORG() + `<rect class="vos-oa5-sel" x="6.5" y="125" width="53" height="32" rx="5" fill="none" stroke="#fff" stroke-width="1.4"/>
   <g class="vos-oa5-t1">${MINI(16,131,30,18,C.photos)}${MINI(22,135,28,18,C.notes)}</g><g class="vos-oa5-t2">${MINI(15,130,28,18,C.mail)}${MINI(21,134,30,19,C.maps)}</g>
   <g class="vos-oa5-p1">${WIN(110,34,220,150,C.mail,'Mail',{on:false})}${WIN(180,74,240,160,C.maps,'Maps')}</g>
   <g class="vos-oa5-p2">${WIN(120,30,240,160,C.photos,'Photos',{on:false})}${WIN(200,70,240,165,C.notes,'Notes')}</g>
   ${PTR('vos-oa5-ptr')}` },
 { t:"Desktops", d:"Separate desktops for work and life. Swipe with two fingers to move between them.",
   svg: BG + `<clipPath id="vos-onb-scr"><rect x="70" y="24" width="340" height="190" rx="12"/></clipPath>
   <g clip-path="url(#vos-onb-scr)"><g class="vos-oa6-strip">
     <rect x="70" y="24" width="340" height="190" fill="#2a5a35"/><rect x="70" y="24" width="340" height="9" fill="rgba(238,238,242,.9)"/>${[0,1,2].map(i=>`<circle cx="${232+i*6.5}" cy="28.5" r="2.5" fill="#0b0b0c"/>`).join('')}<rect x="76" y="86" width="40" height="100" rx="5" fill="rgba(30,70,38,.55)" stroke="rgba(255,255,255,.12)" stroke-width=".5"/><rect x="79" y="89" width="34" height="20" rx="3.5" fill="#1c1c1e"/>${[0,1,2].map(i=>`<rect x="79" y="${113+i*24}" width="34" height="21" rx="3.5" fill="rgba(255,255,255,.08)"/>`).join('')}
     ${WIN(126,46,150,110,C.mail,'Mail',{on:false,tb:7})}${WIN(212,84,180,118,C.docs,'Docs',{tb:7})}
     <rect x="410" y="24" width="340" height="190" fill="#2d4e7a"/><rect x="410" y="24" width="340" height="9" fill="rgba(238,238,242,.9)"/>${[0,1].map(i=>`<circle cx="${575+i*6.5}" cy="28.5" r="2.5" fill="#0b0b0c"/>`).join('')}<rect x="416" y="86" width="40" height="100" rx="5" fill="rgba(20,40,70,.55)" stroke="rgba(255,255,255,.12)" stroke-width=".5"/><rect x="419" y="89" width="34" height="20" rx="3.5" fill="#1c1c1e"/>${[0,1,2].map(i=>`<rect x="419" y="${113+i*24}" width="34" height="21" rx="3.5" fill="rgba(255,255,255,.08)"/>`).join('')}
     ${WIN(476,46,236,150,C.music,'Music',{tb:7})}
   </g></g><rect x="70" y="24" width="340" height="190" rx="12" fill="none" stroke="rgba(255,255,255,.4)"/>
   <g class="vos-oa6-l1"><rect x="218" y="221" width="44" height="12" rx="6" fill="rgba(0,0,0,.35)"/><text x="240" y="229.3" text-anchor="middle" font-size="6" font-weight="600" fill="#fff" ${F}>Work</text></g>
   <g class="vos-oa6-l2"><rect x="218" y="221" width="44" height="12" rx="6" fill="rgba(0,0,0,.35)"/><text x="240" y="229.3" text-anchor="middle" font-size="6" font-weight="600" fill="#fff" ${F}>Home</text></g>
   <g class="vos-oa6-f"><circle cx="300" cy="150" r="6" fill="rgba(255,255,255,.9)"/><circle cx="318" cy="150" r="6" fill="rgba(255,255,255,.9)"/></g>` },
];
const css = `
.vos-onb,.vos-onb *{box-sizing:border-box}
.vos-onb{outline:none;position:fixed;z-index:6000!important;pointer-events:auto;left:50%;top:50%;translate:-50% -50%;width:min(900px,94vw);border-radius:22px;background:rgba(40,40,44,.82);-webkit-backdrop-filter:blur(30px) saturate(1.6);backdrop-filter:blur(30px) saturate(1.6);box-shadow:0 0 0 .5px rgba(255,255,255,.18) inset,0 30px 90px rgba(0,0,0,.5);color:#fff;font-family:-apple-system,system-ui,"Segoe UI",sans-serif;padding:24px 24px 20px;overflow:hidden}
.vos-onb-stage{position:relative;aspect-ratio:480/250}
.vos-onb-slide{position:absolute;inset:0;transition:transform .42s cubic-bezier(.2,.9,.3,1),opacity .3s ease}
.vos-onb-slide.out-l{transform:translateX(-6%);opacity:0}.vos-onb-slide.out-r{transform:translateX(6%);opacity:0}
.vos-onb svg{display:block;width:100%;height:100%;border-radius:16px}
.vos-onb-txt{position:relative;height:96px;margin-top:20px}.vos-onb-txt>div{position:absolute;inset:0;transition:opacity .3s ease,transform .42s cubic-bezier(.2,.9,.3,1)}
.vos-onb-txt>div.out-l{opacity:0;transform:translateX(-24px)}.vos-onb-txt>div.out-r{opacity:0;transform:translateX(24px)}
.vos-onb h2{margin:0 4px 6px;font-size:28px;font-weight:700;letter-spacing:-.4px}.vos-onb p{margin:0 4px;font-size:16px;line-height:1.45;color:rgba(255,255,255,.74);max-width:640px}
.vos-onb .ft{display:flex;align-items:center;justify-content:space-between;margin-top:8px}.vos-onb .dots{display:flex;gap:7px}
.vos-onb .dots i{width:7px;height:7px;border-radius:4px;background:rgba(255,255,255,.3);cursor:pointer;transition:width .3s cubic-bezier(.2,.9,.3,1),background .3s}.vos-onb .dots i.on{background:#fff;width:20px}
.vos-onb .b{display:flex;gap:10px}.vos-onb button{font:600 14px -apple-system,system-ui,"Segoe UI",sans-serif;border:0;border-radius:9px;padding:9px 18px;background:rgba(255,255,255,.14);color:#fff;cursor:pointer}.vos-onb button.p{background:#0a84ff;min-width:96px}
.vos-onb svg g,.vos-onb svg rect{transform-box:fill-box}
.vos-onb [class^="vos-oa"]{animation-duration:4.8s;animation-iteration-count:infinite;animation-timing-function:cubic-bezier(.45,0,.2,1);animation-fill-mode:both}
/* 1 apps */
.vos-oa1-br{transform-origin:center;animation-name:vos-oa1br}.vos-oa1-ic{transform-origin:center;animation-name:vos-oa1ic}.vos-oa1-win{transform-origin:center;animation-name:vos-oa1win}
@keyframes vos-oa1br{0%,20%{transform:none;opacity:1}40%,100%{transform:translateY(-30px) scale(.4);opacity:0}}
@keyframes vos-oa1ic{0%,32%{transform:scale(.3);opacity:0}42%{transform:scale(1.15);opacity:1}50%,92%{transform:none;opacity:1}100%{opacity:0}}
@keyframes vos-oa1win{0%,44%{transform:translateY(-40px) scale(.4);opacity:0}62%,92%{transform:none;opacity:1}100%{opacity:0}}
/* 2 tab bar */
.vos-oa2-p{animation-name:vos-oa2p}.vos-oa2-a1,.vos-oa2-n1{animation-name:vos-oa2a1}.vos-oa2-a2,.vos-oa2-n2{animation-name:vos-oa2a2}.vos-oa2-w2{transform-origin:center;animation-name:vos-oa2w2}
@keyframes vos-oa2p{0%{transform:translate(380px,200px)}30%,40%{transform:translate(263px,6px)}34%{transform:translate(263px,6px) scale(.85)}70%{transform:translate(263px,6px)}100%{transform:translate(380px,200px)}}
@keyframes vos-oa2a1{0%,34%{opacity:1}40%,88%{opacity:0}96%,100%{opacity:1}}
@keyframes vos-oa2a2{0%,34%{opacity:0}40%,88%{opacity:1}96%,100%{opacity:0}}
@keyframes vos-oa2w2{0%,34%{transform:scale(.98);opacity:0}46%,88%{transform:none;opacity:1}96%,100%{transform:scale(.98);opacity:0}}
/* 3 launchpad */
.vos-oa3-dim{animation-name:vos-oa3dim}.vos-oa3-sharp{animation-name:vos-oa3sh}.vos-oa3-i{transform-origin:center;animation-name:vos-oa3i}
@keyframes vos-oa3dim{0%{opacity:0}12%,90%{opacity:1}100%{opacity:0}}
@keyframes vos-oa3sh{0%{opacity:1}12%,90%{opacity:0}100%{opacity:1}}
@keyframes vos-oa3i{0%,6%{transform:scale(.5);opacity:0}18%{transform:scale(1.06);opacity:1}24%,88%{transform:none;opacity:1}96%,100%{transform:scale(.9);opacity:0}}
/* 4 bento */
.vos-oa4-a,.vos-oa4-b,.vos-oa4-c{transform-origin:center}.vos-oa4-a{animation-name:vos-oa4a}.vos-oa4-b{animation-name:vos-oa4b}.vos-oa4-c{animation-name:vos-oa4c}
@keyframes vos-oa4a{0%,14%{transform:translate(50px,20px) scale(.72)}42%,80%{transform:none}100%{transform:translate(50px,20px) scale(.72)}}
@keyframes vos-oa4b{0%,18%{transform:translate(-60px,50px) scale(.95)}46%,80%{transform:none}100%{transform:translate(-60px,50px) scale(.95)}}
@keyframes vos-oa4c{0%,22%{transform:translate(-110px,-40px) scale(.9)}50%,80%{transform:none}100%{transform:translate(-110px,-40px) scale(.9)}}
/* 5 pages */
.vos-oa5-ptr{animation-name:vos-oa5ptr}.vos-oa5-sel{animation-name:vos-oa5sel}.vos-oa5-p1,.vos-oa5-p2{transform-origin:center}.vos-oa5-p1{animation-name:vos-oa5p1}.vos-oa5-p2{animation-name:vos-oa5p2}.vos-oa5-t1{animation-name:vos-oa5t1}.vos-oa5-t2{animation-name:vos-oa5t2}
@keyframes vos-oa5t1{0%,36%{opacity:1}46%,88%{opacity:0}98%,100%{opacity:1}}
@keyframes vos-oa5t2{0%,36%{opacity:0}46%,88%{opacity:1}98%,100%{opacity:0}}
@keyframes vos-oa5ptr{0%{transform:translate(300px,215px)}26%,36%{transform:translate(36px,143px)}30%{transform:translate(36px,143px) scale(.85)}62%{transform:translate(36px,143px)}100%{transform:translate(300px,215px)}}
@keyframes vos-oa5sel{0%,22%{opacity:0}28%,40%{opacity:1}48%,100%{opacity:0}}
@keyframes vos-oa5p1{0%,31%{transform:none;opacity:1}48%,86%{transform:translate(-232px,7px) scale(.14);opacity:0}100%{transform:none;opacity:1}}
@keyframes vos-oa5p2{0%,31%{transform:translate(-246px,8px) scale(.13);opacity:0}48%,86%{transform:none;opacity:1}100%{transform:translate(-246px,8px) scale(.13);opacity:0}}
/* 6 desktops */
.vos-oa6-strip{animation-name:vos-oa6s}.vos-oa6-f{animation-name:vos-oa6f}.vos-oa6-l1{animation-name:vos-oa6l1}.vos-oa6-l2{animation-name:vos-oa6l2}
@keyframes vos-oa6s{0%,22%{transform:none}46%,72%{transform:translateX(-340px)}96%,100%{transform:none}}
@keyframes vos-oa6f{0%,14%{transform:translateX(30px);opacity:0}22%{transform:translateX(30px);opacity:1}46%{transform:translateX(-50px);opacity:1}52%,64%{transform:translateX(-50px);opacity:0}72%{transform:translateX(-50px);opacity:1}96%{transform:translateX(30px);opacity:1}100%{opacity:0}}
@keyframes vos-oa6l1{0%,30%{opacity:1}38%,84%{opacity:0}92%,100%{opacity:1}}
@keyframes vos-oa6l2{0%,30%{opacity:0}38%,84%{opacity:1}92%,100%{opacity:0}}
@media (prefers-reduced-motion: reduce){.vos-onb [class^="vos-oa"]{animation:none!important}.vos-onb-slide,.vos-onb-txt>div{transition:opacity .2s!important;transform:none!important}}
`;
const svgOf = i => `<svg viewBox="0 0 480 250"><defs><linearGradient id="vos-onb-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3d7a45"/><stop offset=".55" stop-color="#245a30"/><stop offset="1" stop-color="#143820"/></linearGradient><filter id="vos-onb-blur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="9"/></filter></defs>${S[i].svg}</svg>`;

  let onbEl = null;
  const onbOpen = () => {
    onbEl?.remove();
    let st = document.getElementById("vos-onb-css"); if (!st) { st = document.createElement("style"); st.id = "vos-onb-css"; st.textContent = css; document.head.append(st); }
    const d = onbEl = document.createElement("div"); d.className = "vos-onb"; d.tabIndex = -1;
    d.innerHTML = `<div class="vos-onb-stage"></div><div class="vos-onb-txt"></div><div class="ft"><div class="dots">${S.map((_, k) => `<i data-k="${k}"></i>`).join("")}</div><div class="b"><button type="button" class="s"></button><button type="button" class="p"></button></div></div>`;
    const stage = d.querySelector(".vos-onb-stage"), txt = d.querySelector(".vos-onb-txt"), back = d.querySelector(".s"), next = d.querySelector(".p");
    let at = -1;
    const end = () => { if (onbEl !== d) return; onbEl = null; vstore.set("vosOnboarded", true);
      d.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.96)" }], { duration: 200, easing: "ease-in" }).finished.then(() => d.remove(), () => d.remove());
      try { if (lp && !lp.desktop) close(); window.vosShowDesktop?.(); } catch (e) {} };   // 1.0.614: then the desktop (it was the Launchpad)
    const go = i => { if (i === at || i < 0) return; if (i >= S.length) return end(); const dir = i > at ? "l" : "r";
      for (const [box, html] of [[stage, `<div class="vos-onb-slide">${svgOf(i)}</div>`], [txt, `<div><h2>${S[i].t}</h2><p>${S[i].d}</p></div>`]]) {
        const old = box.lastElementChild; box.insertAdjacentHTML("beforeend", html); const nw = box.lastElementChild;
        if (old && at >= 0) { nw.classList.add(dir === "l" ? "out-r" : "out-l"); nw.getBoundingClientRect(); nw.classList.remove("out-r", "out-l"); old.classList.add("out-" + dir); setTimeout(() => old.remove(), 450); } }
      at = i; d.querySelectorAll(".dots i").forEach((e, k) => e.classList.toggle("on", k === i)); back.textContent = i ? "Back" : "Skip"; next.textContent = i === S.length - 1 ? "Get Started" : "Next"; };
    next.onclick = () => go(at + 1); back.onclick = () => (at ? go(at - 1) : end());
    d.querySelectorAll(".dots i").forEach(e => (e.onclick = () => go(+e.dataset.k)));
    d.addEventListener("keydown", ev => { if (ev.key === "Escape") end(); else if (ev.key === "ArrowRight" || ev.key === "Enter") go(at + 1); else if (ev.key === "ArrowLeft") go(at - 1); else return; ev.preventDefault(); ev.stopPropagation(); });
    (document.getElementById("browser") || document.body).appendChild(d); go(0);
    d.animate([{ opacity: 0, transform: "scale(.96)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "cubic-bezier(.2,.9,.3,1)" });
    d.focus({ preventScroll: true });
  };
  window.vosOnboarding = { open: onbOpen, get isOpen() { return !!onbEl; },
    async first() { if (await vstore.get("vosOnboarded")) return; onbOpen(); } };
  }
  window.vosBridgeLP = { load, nameOf, openUrl, notify: (title, text) => updateNotice(null, title, text) };   // 1.0.454: for the Bento OS connector (bridge, at the end)
  window.vosLaunchpad = { open, close, tabs: wtOpen, toggle: at => (lp && !lp.desktop ? close() : padOpen(at)), get how() { return padHow; }, set(v) { padHow = v === "full" ? "full" : "popup"; vstore.set("vosLaunchpadHow", padHow); }, bookmarks: () => folderPicker(),
                          icons: { set: setIcon, get: ownIcon, picker: (url, name) => iconPicker(url, name) },
                          get isOpen() { return !!lp && !lp.desktop; } };

  /* ---------------- the desktop: the Launchpad on the wallpaper ---------------- */
  function syncDesk() {
    const b = document.getElementById("browser"), stack = document.getElementById("webpage-stack");
    const want = !!b && !!stack && !b.hasAttribute("data-vos-fullin") && (b.hasAttribute("data-ft-home") ||   // (1.0.565: not while a full-screen app comes in over it)
                
                 (b.hasAttribute("data-ft-desktop") && !b.hasAttribute("data-ft-wins")));   // windows open, or an empty desktop: only the wallpaper
    if (lp?.pop && parked?.shown && !want && !drag) close(true, true);     // 1.0.638: the desktop behind a popup went away: the popup too
    if (!lp && parked?.shown) { lp = parked; parked = null; lp.shown = false; if (lp.stale) { lp.stale = false; render(); } ensureTick(); }
    if (want && !lp && parked?.layer.parentElement === stack) {   // back at once: nothing to build, no icon to load
      lp = parked; parked = null; deskBack(lp);
      secSync(lp.layer); lp.layer.removeAttribute("data-lp-park");  // 1.0.403 perf: its second hands go again, from the right second
      lp.layer.style.removeProperty("visibility");
      if (lp.stale) { lp.stale = false; render(); }
      deskIn();
      lastSec = -1; ensureTick(); try { onTick(); } catch (e) {}   // (1.0.403: drawn now even in the same second as the last tick)
    }
    else if (want && !lp) { if (parked) cardsOut(parked.layer); parked?.layer.remove(); parked = null; open({ desktop: true }); deskIn(); }
    else if (!want && lp?.desktop && !drag && !b.hasAttribute("data-vos-swipe")) parkDesk();   // windows open: put aside, as it is (after a swipe has slid it out)
    else if (want && lp?.desktop && lp.layer.parentElement !== stack) { close(true, true); open({ desktop: true }); }   // the page area was rebuilt
  }
  function deskBack(p) {                             // shown again: in the middle of going out, they turn back
    const L = p.layer, v = L.__leave; if (!v) return; clearTimeout(L.__leaveT); L.__leave = null; L.removeAttribute("data-lp-leave");
    for (const a of v.go) { a.onfinish = () => a.cancel(); a.reverse(); }
  }
  function parkDesk(glided) {                              // the desktop Launchpad put aside, hidden, as it is
    close();                                                       // (its plain state: no menu, folder or search)
    const p = lp; lp = null;
    const b = document.getElementById("browser"), L = p.layer, off = () => { clearTimeout(L.__leaveT); L.__leave = null; L.removeAttribute("data-lp-leave"); L.style.setProperty("visibility", "hidden", "important"); fxOff(p.grid); };
    if (glided) { L.__leave = { go: [], off }; L.setAttribute("data-lp-leave", ""); L.__leaveT = setTimeout(off, SWAP); L.setAttribute("data-lp-park", ""); ringsOff(L); parked = p; deskGone = performance.now(); ensureTick(); return; }   // (hidden once the Launchpad covers it)
    // 1.0.562: windows over the desktop: the icons go out under them (a full-screen app covers it, a swipe slid it out: hidden at once)
    const go = (b?.hasAttribute("data-ft-desktop") || b?.hasAttribute("data-vos-fullin")) && !document.hidden && performance.now() - swipeEnd > 600 ? leaveFx(L, p.grid) : null;
    if (go) { L.__leave = { go, off }; L.setAttribute("data-lp-leave", ""); L.__leaveT = setTimeout(off, LEAVE + 10); } else off();
    L.setAttribute("data-lp-park", "");       // 1.0.403 perf: hidden, its second hands stop (09-launchpad.css) - no frames drawn for nothing under the windows
    ringsOff(p.layer);                               // (and a running timer's ring: drawn again on the first tick when it comes back)
    parked = p; deskGone = performance.now(); ensureTick();
  }
  /* 1.0.403 perf: the + (or the toggle) over the empty desktop puts its Launchpad aside instead of throwing it away - it
     comes back at once when the overlay closes (it was built again, every icon loaded again, each time) */
  const deskAside = glided => { if (!lp?.desktop || drag || document.getElementById("browser")?.hasAttribute("data-vos-swipe")) return false; parkDesk(glided); return !lp; };
  (function watchDesk() {
    const b = document.getElementById("browser");
    if (!b) return setTimeout(watchDesk, 50);
    new MutationObserver(() => { const on = b.hasAttribute("data-vos-swipe"); if (watchDesk.sw && !on) swipeEnd = performance.now(); watchDesk.sw = on; if (on) parked?.layer.__leave?.off(); }).observe(b, { attributes: true, attributeFilter: ["data-vos-swipe"] });   // (first: syncDesk reads it)
    new MutationObserver(syncDesk).observe(b, { attributes: true, attributeFilter: ["data-ft-desktop", "data-ft-home", "data-ft-wins", "data-vos-swipe", "data-vos-empty", "data-vos-fullin"] });
    (window.vosBeat || (f => setInterval(() => { if (!document.hidden) f(); }, 2500)))(syncDesk);
    syncDesk();
  })();
  /* the wallpaper is the background image of the theme in use: Vivaldi's own
     "Select Image..." of that theme's Background (the same picker and storage) */
  /* Vivaldi's settings: asked the way it answers - a promise (this Vivaldi), or a callback (if it ever wants one) -
     never both in one call (Vivaldi turns that down, and the answer would be empty) */
  const pref = path => new Promise(res => {
    const norm = v => v && typeof v === "object" && "value" in v ? v.value : v;
    let done = false; const fin = v => { if (!done) { done = true; res(norm(v)); } };
    try {
      const r = vivaldi.prefs.get(path);
      if (r && typeof r.then === "function") { r.then(fin, () => fin(undefined)); setTimeout(() => fin(undefined), 4000); return; }
      if (r !== undefined) return fin(r);
    } catch (e) {}
    try { vivaldi.prefs.get(path, v => { void chrome.runtime.lastError; fin(v); }); setTimeout(() => fin(undefined), 4000); } catch (e) { fin(undefined); }
  });
  const prefPut = (path, value) => new Promise(res => {
    let done = false; const fin = ok => { if (!done) { done = true; res(ok); } };
    try {
      const r = vivaldi.prefs.set({ path, value });
      if (r && typeof r.then === "function") { r.then(() => fin(true), () => fin(false)); setTimeout(() => fin(true), 4000); return; }
      return fin(true);
    } catch (e) {}
    try { vivaldi.prefs.set({ path, value }, () => fin(!chrome.runtime.lastError)); setTimeout(() => fin(true), 4000); } catch (e) { fin(false); }
  });
  async function themeInUse() {                    // as Vivaldi decides it: schedule off / by the system / by time
    const en = await pref("vivaldi.theme.schedule.enabled");
    if (en === "system" || en === 1) {
      const os = await pref("vivaldi.theme.schedule.o_s"), c = await pref("vivaldi.system.desktop_theme_color");
      const dark = c === "dark" || c === 1 || (c == null && matchMedia("(prefers-color-scheme: dark)").matches);
      if (os?.[dark ? "dark" : "light"]) return os[dark ? "dark" : "light"];
    }
    if (en === "timeline" || en === 2) {
      const tl = await pref("vivaldi.theme.schedule.timeline");
      if (Array.isArray(tl) && tl.length) {
        const at = t => (t.hours || 0) * 60 + (t.minutes || 0), now = new Date(), m = now.getHours() * 60 + now.getMinutes();
        const s = [...tl].sort((a, b) => at(a) - at(b));
        let cur = s[s.length - 1];
        for (const t of s) if (at(t) <= m) cur = t;
        if (cur?.themeId) return cur.themeId;
      }
    }
    return pref("vivaldi.themes.current");
  }
  /* THE WALLPAPER, per appearance: Light mode, Dark mode, or one for both. Each mode is a Vivaldi theme
     (Vivaldi switches them with the system's appearance); the wallpaper is that theme's background image. */
  const darkTheme = t => { const c = /^#?([0-9a-f]{6})$/i.exec(t?.colorBg || ""); if (!c) return false; const n = parseInt(c[1], 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255 < 0.5; };
  async function modeThemes() {
    const en = await pref("vivaldi.theme.schedule.enabled"), os = (await pref("vivaldi.theme.schedule.o_s")) || {};
    const cur = await themeInUse();
    const all = [...((await pref("vivaldi.themes.system")) || []), ...((await pref("vivaldi.themes.user")) || [])];
    const has = id => all.some(t => t?.id === id), curT = all.find(t => t?.id === cur);
    let pair = null; try { pair = JSON.parse((await vstore.get("vosModeThemes")) || "null"); } catch (e) {}
    if (os.light && os.dark && os.light !== os.dark) vstore.set("vosModeThemes", JSON.stringify(pair = { light: os.light, dark: os.dark }));   // the real pair (Dark Mode may point both at one)
    let light = pair?.light && has(pair.light) ? pair.light : os.light && has(os.light) ? os.light : curT && !darkTheme(curT) ? cur : has("Vivaldi1") ? "Vivaldi1" : cur;
    let dark = pair?.dark && has(pair.dark) ? pair.dark : os.dark && has(os.dark) ? os.dark : curT && darkTheme(curT) ? cur : has("Vivaldi2") ? "Vivaldi2" : cur;
    // never one theme for both (Vivaldi's schedule left with the same theme on Light and Dark - by an earlier version, or
    // by hand): then switching changed nothing. A light one and a dark one - by how they look
    { const T = id => all.find(t => t?.id === id), isD = id => !!T(id) && darkTheme(T(id));
      const aLight = has("Vivaldi1") ? "Vivaldi1" : all.find(t => t && !darkTheme(t))?.id, aDark = has("Vivaldi2") ? "Vivaldi2" : all.find(t => t && darkTheme(t))?.id;
      let fixed = false;
      if (light !== dark && isD(light) && T(dark) && !isD(dark)) { [light, dark] = [dark, light]; fixed = true; }   // (the wrong way round)
      if (light === dark) { if (isD(light)) light = aLight || light; else dark = aDark || dark; fixed = light !== dark; }
      if (fixed) vstore.set("vosModeThemes", JSON.stringify({ light, dark }));
    }
    return { light, dark, en, os, sys: en === "system" || en === 1 };
  }
  async function themeBg(id, fields) {               // that theme's background (both lists: the one it is in)
    for (const path of ["vivaldi.themes.user", "vivaldi.themes.system"]) {
      const list = await pref(path);
      const i = Array.isArray(list) ? list.findIndex(t => t?.id === id) : -1;
      if (i < 0) continue;
      if (!fields) return list[i];
      list[i] = { ...list[i], ...fields }; await vivaldi.prefs.set({ path, value: list });
    }
    return null;
  }
  /* A macOS SUBMENU: an item with a chevron opens its list beside the menu - on hover (a moment's pause) or a click -
     on the right, or on the left where there is no room; hovering another item of the menu closes it */
  window.vosMenuLabel = (b, label) => menuLabel(b, label);             // 1.0.544
  window.vosNested = (m, label, items, done) => nestedItem(m, label, items, done);   // (a window's menu: js/floating-tile.js)
  function nestedItem(m, label, items, done) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "lp-menu-item lp-menu-nest"; menuLabel(b, label);
    b.insertAdjacentHTML("beforeend", '<svg class="lp-menu-chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5L8 6l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>');
    let sub = null, t = 0, watch = null;
    const close = () => { clearTimeout(t); watch?.disconnect(); watch = null; sub?.remove(); sub = null; b.removeAttribute("data-open"); };
    if (!m.__vosOwnContains) {                       // a click in a submenu counts as one in the menu (it sits beside it, not in it)
      const own = Node.prototype.contains;
      m.__vosOwnContains = true;
      m.contains = n => own.call(m, n) || [...(m.__vosSides || [])].some(x => x.isConnected && x.contains(n));
    }
    const open = () => {
      clearTimeout(t);
      if (sub || !m.isConnected) return;             // (the menu closed while it waited)
      (m.__vosSides || []).forEach(x => x.__close?.());
      sub = document.createElement("div"); sub.className = [...m.classList].filter(c => c !== "lp-menu-side").join(" ") + " lp-menu-side";   // the same kind of menu (its look)
      sub.__close = close;                           // 1.0.405: was inside the comment above - another submenu opening never closed this one
      (m.__vosSides ||= new Set()).add(sub);
      for (const item of items) {
        if (item === "-") { const sp = document.createElement("div"); sp.className = "lp-menu-sep"; sub.appendChild(sp); continue; }
        if (typeof item === "function") { sub.appendChild(item(() => { close(); done(); })); continue; }   // 1.0.551: something drawn, not words
        const [l, fn, on, live] = item;               // live: 1.0.641: one of several to choose: the menu stays, its check follows
        if (Array.isArray(fn)) { nestedItem(sub, l, fn, () => { close(); done(); }); continue; }   // 1.0.547: a submenu of its own
        const it = document.createElement("button"); it.type = "button"; it.className = "lp-menu-item" + (on ? " lp-menu-on" : ""); menuLabel(it, l);
        if (live) { const all = sub.__live ||= [], show = () => { for (const [x, f] of all) { const v = !!f(); x.classList.toggle("lp-menu-on", v); x.setAttribute("aria-checked", String(v)); } };
          it.setAttribute("role", "menuitemcheckbox"); it.setAttribute("aria-checked", String(!!on)); all.push([it, live]);
          it.addEventListener("click", e => { e.stopPropagation(); const v = !it.classList.contains("lp-menu-on"); fn(); it.classList.toggle("lp-menu-on", v); it.setAttribute("aria-checked", String(v)); clearTimeout(all.t); all.t = setTimeout(show, 340); }); }
        else it.addEventListener("click", e => { e.stopPropagation(); close(); done(); fn(); });
        sub.appendChild(it);
      }
      sub.addEventListener("pointerdown", e => e.stopPropagation());
      sub.addEventListener("click", e => e.stopPropagation());
      sub.addEventListener("mouseenter", () => clearTimeout(t));
      // beside the menu, as a menu of its own (its own blur, the same look) - in the same place in the page as the menu
      m.parentElement.insertBefore(sub, m.nextSibling); b.setAttribute("data-open", "");
      const mr = m.getBoundingClientRect(), br = b.getBoundingClientRect(), w = sub.offsetWidth, h = sub.offsetHeight;
      const host = sub.offsetParent?.getBoundingClientRect?.() || { left: 0, top: 0 };   // (a menu inside a sheet is placed in it)
      const x = mr.right + w - 4 > innerWidth - 8 ? mr.left - w + 4 : mr.right - 4;
      const y = Math.max(8, Math.min(br.top - 5, innerHeight - 8 - h));
      const pos = getComputedStyle(m).position === "fixed" ? "fixed" : "absolute";
      const ox = pos === "fixed" ? 0 : host.left, oy = pos === "fixed" ? 0 : host.top;
      for (const [k, v] of [["position", pos], ["left", Math.round(x - ox) + "px"], ["top", Math.round(y - oy) + "px"], ["z-index", String((Number(getComputedStyle(m).zIndex) || 5) + 1)]]) sub.style.setProperty(k, v, "important");
      watch = new MutationObserver(() => { if (!m.isConnected) close(); });   // the menu gone: its submenu too
      watch.observe(m.parentElement, { childList: true });
      sub.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 110, easing: "ease-out" });
    };
    // it opens only when the pointer rests on it (a moment still) - passing over it, it never opens; a click opens it at once
    const rest = () => { if (sub) return; clearTimeout(t); t = setTimeout(open, 380); };
    b.addEventListener("mouseenter", rest);
    b.addEventListener("mousemove", ev => { if (Math.abs(ev.movementX) + Math.abs(ev.movementY) > 1) rest(); });
    b.addEventListener("mouseleave", () => { if (!sub) clearTimeout(t); });   // (left before it opened: it never opens)
    b.addEventListener("click", ev => { ev.stopPropagation(); open(); });
    m.addEventListener("mouseover", ev => {                          // another item of this menu: the submenu goes
      const it = ev.target.closest?.(".lp-menu-item");
      if (sub && it && it !== b && it.parentElement === m) { clearTimeout(t); t = setTimeout(close, 160); }
      if (sub && ev.target === b) clearTimeout(t);
    });
    m.appendChild(b);
    return b;
  }
  /* THE WALLPAPER is Vivaldi's own (its theme's picture): it shows from the first moment Vivaldi opens, in every window.
     Dim (25% black) and Blur (strong) are baked into a copy of the picture, stored by Vivaldi and set on the light and
     dark themes; the picture itself is kept, and comes back when both are off. The change fades. */
  const WALL_FX_KEY = "vosWallFx2", WALL_BASE_KEY = "vosWallBase";
  let wallFx = { dim: false, blur: false }, wallBusy = Promise.resolve();
  const loadImg = src => new Promise(r => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  function drawWall(img, fx, max = 3200) {
    const k = Math.min(1, max / Math.max(1, img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d");
    if (fx.blur) {                                  // strong: its edges drawn past the frame, so they stay full
      const r = Math.round(Math.max(w, h) / 40);
      x.filter = `blur(${r}px)`; x.drawImage(img, -2 * r, -2 * r, w + 4 * r, h + 4 * r); x.filter = "none";
    } else x.drawImage(img, 0, 0, w, h);
    if (fx.dim) { x.fillStyle = "rgba(0, 0, 0, 0.25)"; x.fillRect(0, 0, w, h); }
    return c;
  }
  // the picture itself, kept here (Vivaldi forgets a picture as soon as no theme shows it - while Dim or Blur is on,
  // the themes show the copy): the picture comes back from this when both are off
  const picDb = (() => {
    let dbp = null;
    const open = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open("vosWallpaper", 1); r.onupgradeneeded = () => r.result.createObjectStore("pics"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
    const run = (mode, f) => open().then(db => new Promise(res => { try { const tx = db.transaction("pics", mode), q = f(tx.objectStore("pics")); tx.oncomplete = () => res(mode === "readonly" ? (q?.result instanceof Blob ? q.result : null) : true); tx.onerror = () => res(null); } catch (e) { res(null); } })).catch(() => null);
    return { get: k => run("readonly", st => st.get(k)), set: (k, v) => run("readwrite", st => st.put(v, k)) };
  })();
  const toBlob = (c, type = "image/jpeg", q = 0.92) => new Promise(r => { try { c.toBlob(b => { r(b); c.width = c.height = 0; }, type, q); } catch (e) { r(null); } });   // 1.0.403 perf: the canvas (up to 8000 px: ~256 MB) let go at once, not at the next GC (never used again after)
  async function picOf(rec) {                       // the picture's own bytes: kept here, else read now (and kept)
    let blob = await picDb.get(rec.base);
    wlog("kept here", blob ? blob.size : "no");
    if (blob) return blob;
    try { const r = await fetch(rec.base); if (r.ok) blob = await r.blob(); } catch (e) {}
    if (!blob || !blob.size) {
      const img = await loadImg(rec.base);
      if (img) blob = await toBlob(drawWall(img, {}, 8000), "image/png");
      else if (rec.made && rec.fx === "d") {        // the picture already forgotten: Dim is 25% black, so it comes back from the dimmed copy
        const m = await loadImg(rec.made);
        if (m) {
          const c = drawWall(m, {}, 8000), x = c.getContext("2d"), d = x.getImageData(0, 0, c.width, c.height), px = d.data;
          for (let i = 0; i < px.length; i += 4) { px[i] = Math.min(255, px[i] / 0.75); px[i + 1] = Math.min(255, px[i + 1] / 0.75); px[i + 2] = Math.min(255, px[i + 2] / 0.75); }
          x.putImageData(d, 0, 0);
          blob = await toBlob(c, "image/jpeg", 0.95);
        }
      }
    }
    if (blob && blob.size) { await picDb.set(rec.base, blob); return blob; }
    return null;
  }
  const storeBlob = async blob => {                 // a picture kept by Vivaldi: its address (never as a theme's own: Vivaldi would delete the picture it replaces)
    if (!blob || !vivaldi?.utilities?.storeImage) return null;
    const data = await blob.arrayBuffer();
    return await new Promise(r => { try { vivaldi.utilities.storeImage({ data, mimeType: blob.type || "image/jpeg" }, u => { void chrome.runtime.lastError; r(u || null); }); } catch (e) { r(null); } });
  };
  async function storeWall(blob, fx) {              // the picture with its effects, kept by Vivaldi: its address
    const u = URL.createObjectURL(blob), img = await loadImg(u);
    URL.revokeObjectURL(u);
    return img ? storeBlob(await toBlob(drawWall(img, fx))) : null;
  }
  function wallFade() {                             // the wallpaper seen now, on a layer that fades once the new one is drawn
    const b = document.getElementById("browser"), stack = document.getElementById("webpage-stack");
    if (!b || !stack || document.hidden) return Object.assign(async () => {}, { cancel() {} });
    const cs = getComputedStyle(b), was = cs.getPropertyValue("--browserBackgroundImage"), old = document.createElement("div");
    old.className = "vos-wall-old";
    for (const [k, v] of [["background-color", "--browserBackgroundColor"], ["background-image", "--browserBackgroundImage"], ["background-size", "--browserBackgroundSize"],
                          ["background-position", "--browserBackgroundPosition"], ["background-repeat", "--browserBackgroundRepeat"]]) old.style.setProperty(k, cs.getPropertyValue(v), "important");
    // on the Launchpad: inside it, under its icons (nothing under the Launchpad is ever shown); else just over the wallpaper
    const lpL = [...stack.querySelectorAll(":scope > .lp-layer.lp-desktop:not(.vos-lp-ghost)")].find(x => x.offsetWidth && getComputedStyle(x).visibility !== "hidden");
    if (lpL) { old.classList.add("vos-wall-old-in"); lpL.insertBefore(old, lpL.firstChild); } else stack.appendChild(old);
    const fin = async () => {
      for (let i = 0; i < 50 && getComputedStyle(b).getPropertyValue("--browserBackgroundImage") === was; i++) await new Promise(r => setTimeout(r, 40));
      const u = /url\(["']?([^"')]+)/.exec(getComputedStyle(b).getPropertyValue("--browserBackgroundImage"))?.[1];
      if (u) { const im = new Image(); im.src = u; try { await im.decode(); } catch (e) {} }   // drawn before the old one goes: no empty moment
      await old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "forwards" }).finished.catch(() => {});   /* 1.0.401 perf: 520 -> 380 (ceiling) */
      old.remove();
    };
    fin.cancel = () => old.remove();
    return fin;
  }
  const wallLog = [], wlog = (...a) => { wallLog.push(a.map(x => typeof x === "string" ? x.slice(-48) : x).join(" ")); if (wallLog.length > 30) wallLog.shift(); };
  function applyWall(fade) { return (wallBusy = wallBusy.then(() => applyWallNow(fade)).catch(e => { wlog("error", String(e)); console.warn("Bento OS: wallpaper", e); })); }
  async function applyWallNow(fade) {
    const t = await modeThemes(), ids = [...new Set([t.light, t.dark].filter(Boolean))];
    const b = document.getElementById("browser"), was = b ? getComputedStyle(b).getPropertyValue("--browserBackgroundImage") : "";
    const done = fade ? wallFade() : null;           // (the wallpaper seen now, ready to fade)
    let bases = {}; try { bases = JSON.parse((await vstore.get(WALL_BASE_KEY)) || "{}") || {}; } catch (e) {}
    const want = [], fxs = (wallFx.dim ? "d" : "") + (wallFx.blur ? "b" : ""), madeNow = new Map();
    for (const id of ids) {
      const th = await themeBg(id);
      if (!th) continue;
      const cur = th.backgroundImage || "";
      let rec = bases[id];
      if (!rec || (cur && cur !== rec.made && cur !== rec.base)) rec = { base: cur, made: "", fx: "" };   // a picture chosen since: that one is the picture now
      bases[id] = rec;
      if (!rec.base) continue;
      if (fxs) {
        if (rec.made && rec.fx === fxs && (await loadImg(rec.made))) { await picOf(rec); if (cur !== rec.made) want.push([id, rec.made]); continue; }   // (Vivaldi clears unused copies now and then; the picture itself kept here meanwhile)
        const blob = await picOf(rec);
        if (!blob) continue;
        const key = rec.base + "|" + fxs;
        const u = madeNow.get(key) || await storeWall(blob, wallFx);   // (light and dark with one picture: one copy)
        if (!u) continue;
        madeNow.set(key, u); rec.made = u; rec.fx = fxs;
        if (cur !== u) want.push([id, u]);
      } else {
        wlog("off", id, "cur", cur, "base", rec.base);
        if (cur === rec.base && (await loadImg(rec.base))) continue;
        if (await loadImg(rec.base)) { want.push([id, rec.base]); continue; }
        const blob = await picOf(rec);           // the picture forgotten by Vivaldi: kept again (from its bytes kept here)
        wlog("picture bytes", blob ? blob.size : "none");
        if (!blob) continue;
        const key = rec.base + "|";
        const u = madeNow.get(key) || await storeBlob(blob);
        if (!u) continue;
        madeNow.set(key, u); await picDb.set(u, blob);
        rec.base = u; rec.made = ""; rec.fx = "";
        want.push([id, u]);
      }
    }
    vstore.set(WALL_BASE_KEY, JSON.stringify(bases));
    for (const [id, to] of want) await themeBg(id, { backgroundImage: to });
    if (!done) return;
    if (!want.length && (b ? getComputedStyle(b).getPropertyValue("--browserBackgroundImage") : "") === was) { done.cancel(); return; }   // nothing changed: no fade
    await done();
  }
  function wallToggle(k) { wallFx = { ...wallFx, [k]: !wallFx[k] }; vstore.set(WALL_FX_KEY, wallFx); applyWall(true); }
  window.vosWallpaper = { apply: applyWall, toggle: wallToggle, state: () => ({ fx: wallFx, log: wallLog.slice(-12) }) };
  try { chrome.storage.local.get(null, all => { void chrome.runtime.lastError; const old = Object.keys(all || {}).filter(k => /^vosWall(:|Fx$|Fx:)/.test(k)); if (old.length) chrome.storage.local.remove(old); }); } catch (e) {}   // (1.0.153's wallpapers per window: gone)
  vstore.get(WALL_FX_KEY).then(fx => {
    if (fx && typeof fx === "object") wallFx = { dim: !!fx.dim, blur: !!fx.blur };
    if (document.getElementById("browser")) setTimeout(() => applyWall(true), 600);   // at start: the wallpaper as it should be (a cleared copy made again)
  });
  try { chrome.storage.onChanged.addListener((ch, area) => { if (area === "local" && ch[WALL_FX_KEY]) { const v = ch[WALL_FX_KEY].newValue; wallFx = { dim: !!v?.dim, blur: !!v?.blur }; } }); } catch (e) {}
  /* 1.0.405: APP SLEEP - after how long the apps of a desktop not in use sleep (floating-tile.js: window.vosSleepMin) */
  function sleepItem(m, done) {
    if (!window.vosSleepMin) return;
    const cur = window.vosSleepState?.().min;
    nestedItem(m, "App Sleep", [["Never", () => window.vosSleepMin(0), cur === 0], "-",
      ...[5, 10, 30, 60].map(n => [`${n} min`, () => window.vosSleepMin(n), cur === n])], done);
  }
  const backItems = () => [["Dim", () => wallToggle("dim"), wallFx.dim, () => wallFx.dim], ["Blur", () => wallToggle("blur"), wallFx.blur, () => wallFx.blur]];
  const wallpaperItems = () => [["Light Mode…", () => changeWallpaper("light")], ["Dark Mode…", () => changeWallpaper("dark")],
                                ["Both Modes…", () => changeWallpaper("both")], "-",
                                ["Dim Wallpaper", () => wallToggle("dim"), wallFx.dim], ["Blur Wallpaper", () => wallToggle("blur"), wallFx.blur],
                                ["Theme Settings…", wallpaperSettings]];
  function wallpaperMenu(x, y) {                    // which mode's wallpaper (in the Launchpad, or over the desktop)
    const host = lp?.layer;
    if (host) closeMenu();
    const m = document.createElement("div");
    m.className = "lp-menu" + (host ? "" : " vos-vars vos-desk-menu");
    const head = document.createElement("div"); head.className = "lp-menu-head"; head.textContent = "Wallpaper"; m.appendChild(head);
    const add = (label, fn) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "lp-menu-item"; menuLabel(b, label);
      b.addEventListener("click", ev => { ev.stopPropagation(); closeMenu(); fn(); });
      m.appendChild(b);
    };
    for (const item of wallpaperItems()) {
      if (item === "-") { const sep = document.createElement("div"); sep.className = "lp-menu-sep"; m.appendChild(sep); continue; }
      add(item[0], item[1]);
      if (item[2]) m.lastElementChild.classList.add("lp-menu-on");
    }
    m.addEventListener("click", ev => ev.stopPropagation());
    m.addEventListener("pointerdown", ev => ev.stopPropagation());
    if (host) { host.appendChild(m); lp.menu = m; host.setAttribute("data-raised", ""); }
    else {                                          // over the desktop: closes on a click elsewhere or Esc
      m.style.position = "fixed";
      (document.getElementById("browser") || document.body).appendChild(m);
      const off = ev => { if (ev.type === "keydown" && ev.key !== "Escape") return; if (ev.type !== "keydown" && m.contains(ev.target)) return; m.remove(); removeEventListener("pointerdown", off, true); removeEventListener("keydown", off, true); };
      setTimeout(() => { addEventListener("pointerdown", off, true); addEventListener("keydown", off, true); });
      m.addEventListener("click", () => setTimeout(() => off({ type: "pointerdown", target: document.body }), 0));
    }
    const w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + "px";
    m.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + "px";
  }
  /* DARK MODE: Vivaldi's dark theme or its light theme (the two the wallpapers belong to), chosen here -
     it then stays (no longer following the system's appearance) */
  async function isDarkNow() {
    try { const t = await modeThemes(), cur = await themeInUse(); if (t.light !== t.dark) { if (cur === t.dark) return true; if (cur === t.light) return false; } } catch (e) {}   // which of your two themes is in use
    const b = document.getElementById("browser");                  // (else what is shown: Vivaldi marks its window light or dark)
    if (b?.classList.contains("theme-dark")) return true;
    if (b?.classList.contains("theme-light")) return false;
    const cur = await themeInUse();
    const all = [...((await pref("vivaldi.themes.system")) || []), ...((await pref("vivaldi.themes.user")) || [])];
    return darkTheme(all.find(t => t?.id === cur));
  }
  /* DARK MODE, inside Vivaldi: its dark theme (or its light one) - and the websites too: they are asked for
     their own dark look, and the rest get Vivaldi's forced dark theme. Off: light again, the websites light too. */
  async function setDark(on) {
    const t = await modeThemes();
    const target = on ? t.dark : t.light;
    if (!target) return;
    // Vivaldi's own Appearance does it: its theme schedule "by the system" (Settings > Themes) stays on, with your light
    // and dark theme. The same as the system's appearance: Vivaldi simply follows the system (the websites automatic too);
    // the other look: held - both of the schedule's places point at it - until the system itself changes, then it
    // follows the system again (followOs)
    let sysDark = on; try { sysDark = await osDark(); } catch (e) {}
    const follow = on === sysDark, put = prefPut;
    if (t.en !== "system" && t.en !== 1) { if (!(await put("vivaldi.theme.schedule.enabled", "system"))) await put("vivaldi.theme.schedule.enabled", 1); }
    const pairOs = follow ? { ...(t.os || {}), light: t.light, dark: t.dark } : { ...(t.os || {}), light: target, dark: target };
    await put("vivaldi.theme.schedule.o_s", pairOs);
    await put("vivaldi.themes.current", target);                     // (Vivaldi's own choice when no schedule decides)
    for (let i = 0; i < 3; i++) {                                    // it took? (else again - the other way of writing it)
      await new Promise(r => setTimeout(r, 120));
      if ((await themeInUse()) === target) break;
      await put("vivaldi.theme.schedule.enabled", i % 2 ? 1 : "system"); await put("vivaldi.theme.schedule.o_s", { light: target, dark: target });
    }
    { const inUse = await themeInUse();                             // Vivaldi did not take it: say so, with what it answered (to fix it)
      if (inUse !== target) setTimeout(async () => { if ((await themeInUse()) === target) return;
        updateNotice(null, "Dark Mode couldn't switch Vivaldi's theme", `wanted ${target} · in use ${await themeInUse()} · schedule ${JSON.stringify(await pref("vivaldi.theme.schedule.enabled"))} · system ${JSON.stringify(await pref("vivaldi.system.desktop_theme_color"))} · pair ${JSON.stringify(await pref("vivaldi.theme.schedule.o_s"))}`); }, 1500); }
    vstore.set("vosDarkDiag", JSON.stringify({ on, follow, target, inUse: await themeInUse(), schedule: await pref("vivaldi.theme.schedule.enabled"),
      os: await pref("vivaldi.theme.schedule.o_s"), system: await pref("vivaldi.system.desktop_theme_color"), cls: document.getElementById("browser")?.className.match(/theme-(dark|light)/)?.[0], t: Date.now() }));   // (a record, to see what Vivaldi did)
    const wantBg = String((await themeBg(target))?.colorBg || "").trim().toLowerCase();
    try {                                            // websites: their own dark (or light) look - nothing forced on them
      if (await pref("vivaldi.appearance.force_dark_mode_theme")) await put("vivaldi.appearance.force_dark_mode_theme", false);
      await put("vivaldi.PreferredColorScheme", follow ? 0 : on ? 2 : 1);   // 0 automatic (the system's), 1 light, 2 dark
      vstore.set("vosSchemeWas", null);
      darkWeb = false; darkPagesAll();              // (a dark style of an earlier version: taken out)
    } catch (e) { console.warn("Bento OS: websites' dark mode", e); }
    setTimeout(() => window.dispatchEvent(new Event("vos-appearance")), 300);
    return wantBg;                                  // (the dissolve waits for this colour)
  }
  /* the switch, smoothly: Vivaldi's colours glide to the new look; the pages stay in sight and change in place
     (a page's own dark look, or our dark style easing in) - nothing hidden, nothing reloaded */
  /* a website with no dark look of its own: a dark style put into the page (its colours turned, pictures
     kept as they are) - added and taken out live, the page is never reloaded */
  let darkWeb = false;
  const DARK_CSS = "html:root:root{filter:invert(.92) hue-rotate(180deg);background:#fff!important;animation:vos-dark-in .4s ease}@keyframes vos-dark-in{from{filter:invert(0) hue-rotate(0deg)}}img,video,picture,canvas,iframe,embed,object,svg image,[style*='background-image']{filter:invert(1) hue-rotate(180deg)!important}";
  const DARK_ON = `(() => { if (document.getElementById("vos-dark")) return "kept";
    const lum = c => { const m = /rgba?\\(([\\d.]+), ([\\d.]+), ([\\d.]+)(?:, ([\\d.]+))?/.exec(c || ""); if (!m || (m[4] != null && +m[4] < 0.1)) return null; return (0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3]) / 255; };
    const l = lum(getComputedStyle(document.body || document.documentElement).backgroundColor) ?? lum(getComputedStyle(document.documentElement).backgroundColor) ?? 1;
    if (l < 0.45) return "dark already";
    const s = document.createElement("style"); s.id = "vos-dark"; s.textContent = ${JSON.stringify(DARK_CSS)};
    (document.head || document.documentElement).appendChild(s); return "made dark"; })()`;
  const DARK_OFF = `(() => { document.getElementById("vos-dark")?.remove(); return "light"; })()`;
  function darkPage(wv) {
    if (typeof wv?.executeScript !== "function") return;
    if (!wv.__vosDarkHook) { wv.__vosDarkHook = true; wv.addEventListener("contentload", () => { if (darkWeb) setTimeout(() => darkPage(wv), 200); }); }
    try { wv.executeScript({ code: darkWeb ? DARK_ON : DARK_OFF }, () => { void chrome.runtime.lastError; clearTimeout(darkPage.t); darkPage.t = setTimeout(() => window.dispatchEvent(new Event("vos-appearance")), 150); }); } catch (e) {}   // (the grabbers read the page's colour again)
  }
  const darkPagesAll = () => document.querySelectorAll("#webpage-stack webview").forEach(darkPage);
  setTimeout(() => { if (document.getElementById("browser")) darkPagesAll(); }, 2500);   // no forced dark on websites any more: an earlier one's style comes out
  (window.vosBeat || (f => setInterval(f, 2500)))(() => {      // new pages (a new window, a new tab) while it is on
    if (!darkWeb) return;
    document.querySelectorAll("#webpage-stack webview").forEach(wv => { if (!wv.__vosDarkHook) darkPage(wv); });
  });
  let dissolving = false;
  async function dissolve(fn) {
    if (dissolving && Date.now() - dissolving < 6000) return;        // (one still running - never stuck: after 6s a click works again)
    dissolving = Date.now();
    const b = document.getElementById("browser"), wait = ms => new Promise(r => setTimeout(r, ms));
    const bg = () => (b ? getComputedStyle(b).getPropertyValue("--colorBg").trim().toLowerCase() : "");
    try {
      b?.setAttribute("data-vos-theming", "");      // Vivaldi's colours glide; the pages stay in sight and change in place
      const want = await fn();
      let same = 0, last = "";
      for (let i = 0; i < 60 && same < 5; i++) {     // the new theme in place: its colour, the same for 200ms
        await wait(40);
        const now = bg();
        same = now === last && (!want || now === want || i > 25) ? same + 1 : 0; last = now;
      }
      await wait(340);                               // 1.0.401 perf: 420 -> 340 - the glide is 0.33s now (04/07/09), never cut short
    } finally { b?.removeAttribute("data-vos-theming"); dissolving = false; }
  }
  /* FOLLOW THE SYSTEM: when macOS / Windows changes between light and dark, Vivaldi follows - with the same
     smooth switch (the mod switches it, so the pages fade instead of jumping; nothing is reloaded) */
  /* the system's own appearance (macOS / Windows): Vivaldi's reading of it - never the window's "prefers-color-scheme",
     which follows the websites' setting (light or dark chosen here) once it is no longer automatic */
  const osDark = async () => {
    const c = await pref("vivaldi.system.desktop_theme_color");
    if (c === "dark" || c === 1) return true;
    if (c === "light" || c === 0) return false;
    const auto = (await pref("vivaldi.PreferredColorScheme")) === 0;
    return auto ? matchMedia("(prefers-color-scheme: dark)").matches : !!lastOs;
  };
  let lastOs = null;
  async function followOs() {
    const d = await osDark();
    if (lastOs === null) {                           // 1.0.467: Bento OS starts as the system is - a look held with the Dark
      lastOs = d;                                    // Mode switch lasted until the system changed, so it could stay Light
      if ((await isDarkNow()) !== d) window.vosAppearance.set(d);   // on a Dark Mac (or Dark on a Light one) for days
      else if ((await modeThemes()).os?.light === (await modeThemes()).os?.dark) setDark(d).catch(() => {});   // (same look, but held: it follows again)
      return;
    }
    if (d === lastOs) return;
    lastOs = d;
    // the system changed: Vivaldi follows it again (your held look ends) - with the smooth switch when the look changes
    if ((await isDarkNow()) !== d) window.vosAppearance.set(d);
    else setDark(d).catch(() => {});                 // already that look: now it simply follows the system
  }
  setTimeout(followOs, 1200);
  try { vivaldi.prefs.onChanged.addListener(p => { if (/desktop_theme_color/.test(String(p?.path ?? p ?? ""))) setTimeout(followOs, 30); }); } catch (e) {}
  try { matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => setTimeout(followOs, 60)); } catch (e) {}
  /* 1.0.638: the look chosen anywhere is every window's: Settings' own (its grey button) ends there. Chosen again while the last switch
     is still running: the last choice wins (it was dropped) */
  let lookTo = null, lookNext = null;
  async function lookSet(on) {
    window.vosSetLookOff?.(); vstore.set("vosSetLook", null);
    if (dissolving && Date.now() - dissolving < 6000) { lookNext = on; return; }
    lookTo = on; try { await dissolve(() => setDark(on)); } finally { lookTo = null; }
    if (lookNext !== null) { const n = lookNext; lookNext = null; if (n !== on) return lookSet(n); }
  }
  window.vosAppearance = { isDark: isDarkNow, set: on => lookSet(!!on), async toggle() { await lookSet(!(lookNext ?? lookTo ?? await isDarkNow())); } };
  async function changeWallpaper(mode = "both", stay) {   // (stay: Bento OS Settings, which stays open)
    if (stay) {} else if (lp && !lp.desktop) close(true, true); else close();
    try {
      const t = await modeThemes();
      if (mode !== "both" && !t.sys && t.light !== t.dark) {       // a wallpaper per mode: Vivaldi follows the system's appearance (once)
        await vivaldi.prefs.set({ path: "vivaldi.theme.schedule.o_s", value: { ...t.os, light: t.light, dark: t.dark } });
        await vivaldi.prefs.set({ path: "vivaldi.theme.schedule.enabled", value: typeof t.en === "number" ? 1 : "system" });
      }
      const themeId = mode === "dark" ? t.dark : mode === "light" ? t.light : await themeInUse();
      const win = await new Promise(r => chrome.windows.getCurrent(w => { void chrome.runtime.lastError; r(w); }));
      if (!themeId || !vivaldi?.utilities?.selectLocalImage) throw new Error("no picker");
      const title = mode === "dark" ? "Wallpaper for Dark Mode" : mode === "light" ? "Wallpaper for Light Mode" : "Wallpaper for Light and Dark Mode";
      const ok = await vivaldi.utilities.selectLocalImage({ windowId: win?.id, title, themeId });
      if (!ok) return;
      await themeBg(themeId, { backgroundSource: "" });             // a picked image wins over a daily / preset source
      if (mode === "both") {                                        // the same image in the other mode too
        const src = await themeBg(themeId);
        for (const other of [t.light, t.dark]) if (other && other !== themeId && src?.backgroundImage)
          await themeBg(other, { backgroundImage: src.backgroundImage, backgroundPosition: src.backgroundPosition, backgroundSource: "" });
      }
      if (wallFx.dim || wallFx.blur) applyWall(true);              // Dim / Blur on: onto the new picture too
    } catch (e) {                                    // no picker here: Vivaldi's Themes settings instead
      console.warn("Bento OS: wallpaper", e);
      wallpaperSettings();
    }
  }
  /* 1.0.430: BENTO OS SETTINGS - a sheet of cards of their own heights, in columns. From the desktop's menu, or
     the tab bar's Settings widget (off until you turn it on) */
  function settingsSheet() {
    if (!lp) return;
    const body = sheetBox("lp-settings", "Bento OS Settings");
    body.setAttribute("data-new", ""); setTimeout(() => body.removeAttribute("data-new"), 600);
    /* 1.0.668: a wall of tiles, as Pinterest: each one goes into the shortest column, as many columns as the window has room
       for. Only placed, never moved in the page (focus and order stay). A tile that grows keeps its column: the ones under it slide */
    const wall = document.createElement("div"); wall.className = "lp-set-wall"; body.appendChild(wall);
    const born = performance.now(), colOf = new Map(); let wallN = 0, wallW = 0;
    const lay = () => { const W = wall.clientWidth; if (!W) return;
      const GAP = 14, n = Math.max(1, Math.floor((W + GAP) / (280 + GAP))), w = Math.floor((W - (n - 1) * GAP) / n), all = [...wall.children], early = performance.now() - born < 700, sort = n !== wallN || early;
      wall.toggleAttribute("data-move", !early && W === wallW); wallN = n; wallW = W;
      for (const t of all) t.style.setProperty("width", w + "px", "important");
      const H = all.map(t => t.offsetHeight), y = Array(n).fill(0);
      all.forEach((t, i) => { const c = sort || !colOf.has(t) ? y.indexOf(Math.min(...y)) : colOf.get(t); colOf.set(t, c); t.style.setProperty("translate", c * (w + GAP) + "px " + y[c] + "px", "important"); y[c] += H[i] + GAP; });
      wall.style.setProperty("height", Math.max(0, Math.max(...y) - GAP) + "px", "important"); };
    settingsSheet.lay = lay; const wallRO = new ResizeObserver(lay); wallRO.observe(wall);
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; if (tag === "button") e.type = "button"; return e; };
    const ic = re => (MENU_ICONS.find(([r]) => r.source === re) || [null, BLANK_IC])[1];   // 1.0.431: each card's icon (the menu's own)
    const SET_IC = { desks: [ic("^desktops$|^move to desktop"), "#0a84ff"], wall: [ic("wallpaper"), "#2fa7d8"], dark: [ic("^appearance$"), "#5e5ce6"], sleep: [ic("sleep"), "#8e5cd9"],
      org: [ic("^organizer$|^move to page|^swap with page|^new page$"), "#16a394"], popup: [ic("^(claude|chatgpt)$"), "#8e5cd9"],
      bartint: ['<svg class="lp-mi-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 3.500c3.500 4 6 7 6 10.200a6 6 0 0 1-12 0C6 10.500 8.500 7.500 12 3.500z"/></svg>', "#e5484d"],
      tabbar: ['<svg class="lp-mi-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.500" y="5" width="17" height="14" rx="2.500"/><path d="M3.500 10h17"/><path d="M14 7.500h.01M17 7.500h.01"/></svg>', "#6b7280"],
      bars: ['<svg class="lp-mi-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 9h17M9 14h6"/><circle cx="6.5" cy="6.8" r=".6" fill="currentColor"/><circle cx="8.7" cy="6.8" r=".6" fill="currentColor"/></svg>', "#f08a24"],
      title: ['<svg class="lp-mi-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 9h17"/><circle cx="6.5" cy="6.8" r=".6" fill="currentColor"/><circle cx="8.7" cy="6.8" r=".6" fill="currentColor"/></svg>', "#f08a24"],
      min: ['<svg class="lp-mi-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v9M8.500 9.800L12 13.300l3.500-3.500"/><rect x="5" y="16.500" width="14" height="4" rx="1.800" fill="currentColor" stroke="none"/></svg>', "#0a84ff"],
      pad: ['<svg class="lp-mi-ic" viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="4" width="4" height="4" rx="1.200"/><rect x="10" y="4" width="4" height="4" rx="1.200"/><rect x="16" y="4" width="4" height="4" rx="1.200"/><rect x="4" y="10" width="4" height="4" rx="1.200"/><rect x="10" y="10" width="4" height="4" rx="1.200"/><rect x="16" y="10" width="4" height="4" rx="1.200"/><rect x="4" y="16" width="4" height="4" rx="1.200"/><rect x="10" y="16" width="4" height="4" rx="1.200"/><rect x="16" y="16" width="4" height="4" rx="1.200"/></svg>', "#ff375f"],
      links: ['<svg class="lp-mi-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M18.500 13.500v4a2 2 0 0 1-2 2h-10a2 2 0 0 1-2-2v-10a2 2 0 0 1 2-2h4"/><path d="M14.500 4.500h5v5M19.500 4.500l-8 8"/></svg>', "#30b14c"],
      notes: ['<svg class="lp-mi-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4.500h14v10l-5 5H5z"/><path d="M19 14.500h-5v5M8.500 9h7M8.500 12.500h4"/></svg>', "#e0a400"],
      update: [ic("update"), "#30b14c"], claude: ['<svg class="lp-mi-ic" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z"/></svg>', "#d97757"],
      chatgpt: ['<svg class="lp-mi-ic" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"/></svg>', "#000"] };
    let host = null;                                 // 1.0.554: the column of the group being made
    const card = (col, title, sub, icon) => {
      const c = el("section", "lp-set-card"), h = el("h3"); if (host.querySelector(":scope > .lp-set-card")) { const g = host.dataset.g; host = tile(g); host.append(el("div", "lp-set-of", g)); }   // (1.0.668: each part its own tile, its group's name small)
      if (!title) { host.append(c); return c; }   // (1.0.556: the only part of its group: the group's name is enough)
      if (SET_IC[icon]) { const i = el("i", "lp-set-ic"); i.innerHTML = SET_IC[icon][0]; i.style.setProperty("background", SET_IC[icon][1], "important"); h.append(i);
        // 1.0.458: Claude's own logo (its shape from the Claude extension in this Vivaldi, at run time); none there: the drawn one
        if (icon === "claude") try { chrome.management.get("fcoeoabgfenejglbffodgkkbkcdhcgfn", x => { void chrome.runtime.lastError; if (x) i.innerHTML = '<span class="lp-set-claude-logo"></span>';
          // 1.0.471: no Claude extension here: Claude's own app icon, from claude.ai at run time (nothing of Anthropic's in Bento OS); offline: the drawn one
          else { const im = new Image(); im.className = "lp-set-claude-img"; im.alt = ""; im.referrerPolicy = "no-referrer"; im.onload = () => { i.replaceChildren(im); i.setAttribute("data-img", ""); }; im.src = "https://claude.ai/apple-touch-icon.png"; } }); } catch (e) {}
        // 1.0.476: ChatGPT's own icon, from the ChatGPT extension in this Vivaldi (none there: the drawn bubble)
        // 1.0.516: no ChatGPT extension here: ChatGPT's own logo (its site's icon, at run time: nothing of OpenAI's in Bento OS),
        // white on its black tile; offline: the drawn bubble
        if (icon === "chatgpt") try { chrome.management.get(GPT_ID, x => { void chrome.runtime.lastError; if (x) { i.innerHTML = '<span class="lp-set-gpt-logo"></span>'; return; }
          const im = new Image(); im.className = "lp-set-gpt-img"; im.alt = ""; im.referrerPolicy = "no-referrer"; im.onload = () => i.replaceChildren(im); im.src = "https://www.google.com/s2/favicons?domain=chatgpt.com&sz=128"; }); } catch (e) {} }
      h.append(el("span", "", title)); c.append(h); if (sub) c.append(el("p", "", sub)); host.append(c); return c; };
    /* a page's picture: a few boxes on a small stage (one short move as it opens, on the graphics chip only).
       [kind, x, y, w, h, and where it comes from: dx, dy, its size, when] */
    const stage = boxes => { const st = el("div", "lp-art-stage"); for (const [k, x, y, w, h, dx = 0, dy = 0, k0 = 1, dl = 0] of boxes) {
      const i = el("i"); i.dataset.k = k; i.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
      if (dx || dy || k0 !== 1 || dl) { i.setAttribute("data-in", ""); for (const [n, v] of [["--dx", dx + "px"], ["--dy", dy + "px"], ["--k0", k0], ["--dl", dl + "ms"]]) i.style.setProperty(n, v); }
      st.append(i); } return st; };
    /* 1.0.557: the pictures show your own arrangement: the tab bar on its side, the Organizer at its place. Drawn again when that changes */
    const live = [], place = () => { const b = document.getElementById("browser")?.classList, o = window.vosFloors;
      return { tab: ["bottom", "left", "right"].find(s => b?.contains("tabs-" + s)) || "top", org: o?.org?.pos || "l-c", bar: !!o?.sticky, min: window.vosMinTo?.value || "tab", shk: window.vosShakeTo?.value, pg: !!o?.pagesOn, tb: window.vosTitleBars?.on }; };
    let placeKey = JSON.stringify(place());
    const replace = () => { const p = place(), k = JSON.stringify(p); if (k === placeKey) return; placeKey = k; for (const f of live) f(p); };
    { const mo = new MutationObserver(() => body.isConnected ? replace() : off()), on = () => setTimeout(() => body.isConnected ? replace() : off(), 350), off = () => { mo.disconnect(); removeEventListener("click", on, true); };
      const b = document.getElementById("browser"); if (b) mo.observe(b, { attributes: true, attributeFilter: ["class"] }); addEventListener("click", on, true); }
    // the tab bar in a picture: its box, then [size along it, from its end] things in it, as the real one has them
    const barArt = (p, x, y, w, h, t, kind = "bar") => { const s = p.tab, up = s === "left" || s === "right";
      return [kind, s === "right" ? x + w - t : x, s === "bottom" ? y + h - t : y, up ? t : w, up ? h : t]; };
    const onBar = (p, x, y, w, h, t, end, len, d) => { const s = p.tab, up = s === "left" || s === "right", o = (t - d) / 2;
      return up ? [s === "left" ? x + o : x + w - t + o, y + h - end - len, d, len] : [x + w - end - len, s === "top" ? y + o : y + h - t + o, len, d]; };
    // 1.0.573: Floating is a card over the windows; a Bar is a strip along the whole side, the window beside it
    const orgArt = p => { const v = p.org[2], bar = p.bar, from = (w, cx, cy) => [Math.round(cx - w[0] - w[2] / 2), Math.round(cy - w[1] - w[3] / 2), .14, 180];   // (the window comes out of the first page)
      if (p.org[0] === "c") { const top = v === "t", y = top ? (bar ? 18 : 20) : (bar ? 88 : 78), dy = top ? -20 : 20, w = bar ? [84, top ? 48 : 22, 152, 50] : [88, top ? 30 : 24, 144, 66];
        const win = ["win", ...w, ...from(w, 127, y + 7)], o = [bar ? ["strip" + v, 60, top ? 12 : 82, 200, 26, 0, dy] : ["glass", 112, y - 4, 96, 22, 0, dy], ["page", 116, y, 22, 14, 0, dy], ["page", 142, y, 22, 14, 0, dy], ["note", 168, y, 36, 14, 0, dy]];
        return [["desk", 60, 12, 200, 96], win, ...o]; }
      const end = p.org[0] === "r", dx = end ? 20 : -20, x = bar ? (end ? 232 : 66) : (end ? 226 : 72), y = (v === "t" ? 22 : v === "b" ? 34 : 28) + (bar ? (v === "t" ? -4 : v === "b" ? 4 : 0) : 0), w = bar ? [end ? 72 : 106, 24, 142, 72] : [end ? 84 : 76, 30, end ? 150 : 160, 60];
      return [["desk", 60, 12, 200, 96], ["win", ...w, ...from(w, x + 11, y + 7)], bar ? ["strip" + p.org[0], end ? 226 : 60, 12, 34, 96, dx, 0] : ["glass", x - 4, y - 4, 30, 72, dx, 0], ["page", x, y, 22, 14, dx, 0], ["page", x, y + 18, 22, 14, dx, 0], ["note", x, y + 36, 22, 28, dx, 0]]; };
    const tabArt = p => { const B = [40, 22, 240, 76, 18], s = p.tab, dx = s === "left" ? -16 : s === "right" ? 16 : 0, dy = s === "top" ? -16 : s === "bottom" ? 16 : 0, up = !!dx;
      return [["desk", 40, 22, 240, 76], barArt(p, ...B), ["pill", ...(up ? onBar(p, ...B, 44, 24, 8) : onBar(p, ...B, 90, 60, 8))], ...[[28, "dot", 60], [14, "dot2", 120], [0, "dot", 180]].map(([o, k, dl]) => [k, ...onBar(p, ...B, 8 + o * (up ? .85 : 1), 8, 8), dx, dy, 1, dl]),
        ["win", s === "left" ? 109 : s === "right" ? 91 : 100, s === "top" ? 52 : s === "bottom" ? 30 : 41, 120, 38]]; };
    const aiArt = p => { const B = [40, 16, 240, 88, 16], s = p.tab, a = onBar(p, ...B, 76, 8, 8), g = onBar(p, ...B, 60, 8, 8), up = s === "left" || s === "right";
      const y = s === "top" ? 38 : s === "bottom" ? 24 : 31, x = s === "left" ? 66 : s === "right" ? 104 : 92, c = (k, i, x, dl) => [k, x, y, 70, 58, Math.round(i[0] + 4 - x - 35), Math.round(i[1] + 4 - y - 29), .12, dl];
      return [["desk", 40, 16, 240, 88], barArt(p, ...B), ["claude", ...a], ["gpt", ...g], c("chat", a, x, 60), c("chat2", g, x + 80, 170)]; };
    // the small ones (64 x 44): a window's place left empty, and where it went
    const gone = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 3" opacity="0.5"/>`;
    const toTab = p => p.tab === "top" ? gone(14, 16, 36, 20) + '<rect x="26" y="6" width="12" height="4" rx="2" fill="currentColor" opacity="0.85"/>'
      : p.tab === "bottom" ? gone(14, 8, 36, 20) + '<rect x="26" y="34" width="12" height="4" rx="2" fill="currentColor" opacity="0.85"/>'
      : gone(p.tab === "left" ? 18 : 10, 11, 36, 22) + `<rect x="${p.tab === "left" ? 6 : 54}" y="16" width="4" height="12" rx="2" fill="currentColor" opacity="0.85"/>`;
    const toPage = p => { const v = p.org[2], end = p.org[0] === "r";
      const pan = (x, y, w, h, px, py) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="currentColor" opacity="0.3"/><rect x="${px}" y="${py}" width="7" height="6" rx="1.500" fill="currentColor" opacity="0.9"/>`;
      if (p.org[0] === "c") return v === "t" ? gone(15, 19, 34, 19) + pan(18, 5, 28, 10, 22, 7) : gone(15, 6, 34, 19) + pan(18, 29, 28, 10, 22, 31);
      const y = v === "t" ? 5 : v === "b" ? 13 : 9; return gone(end ? 8 : 22, 10, 34, 24) + pan(end ? 47 : 6, y, 11, 26, end ? 49 : 8, y + 7); };
    const tile = g => { const t = el("section", "lp-set-panel"); t.dataset.g = g; wall.append(t); wallRO.observe(t); return t; };
    const group = (col, name, line, art, build) => {    // 1.0.556: a container: its name big, the line, the picture, then its parts
      host = tile(name); host.append(el("h2", "lp-set-group", name)); if (line) host.append(el("p", "", line));
      if (art) { const a = el("div", "lp-art"); a.setAttribute("aria-hidden", "true"); const draw = p => { const s = stage(typeof art === "function" ? art(p) : art); s.dataset.tab = p.tab; return s; }; a.append(draw(place())); host.append(a);
        if (typeof art === "function") { let was = JSON.stringify(art(place())); live.push(p => { const k = JSON.stringify(art(p)); if (k !== was) { was = k; a.replaceChildren(draw(p)); } }); } }
      build();
    };
    const tap = (b, fn) => b.addEventListener("click", ev => { ev.stopPropagation(); fn(); });
    // 1.0.479: "Show in Tab Bar" - a switch for a tab bar widget (Claude, ChatGPT), the same as Launchpad's Tab Bar tiles
    const tbSwitch = (host, k, what) => {
      const tbw = window.vosTabbarWidgets; if (!tbw) return null;
      const r = el("div", "lp-set-row lp-set-tbrow"), sw = el("button", "lp-switch"); sw.setAttribute("role", "switch"); sw.setAttribute("aria-label", "Show " + what + " in the tab bar");
      let st = {}; const on = () => sw.setAttribute("aria-checked", String(!!st[k]));
      Promise.resolve(tbw.get()).then(v => { st = v || {}; on(); }).catch(() => {});
      tap(sw, () => { st[k] = !st[k]; on(); Promise.resolve(tbw.set(k, st[k])).catch(() => {}); });
      r.append(el("span", "", "Show in Tab Bar"), sw); host.append(r); return r;
    };
    // 1.0.514: "Bubble" - the AI chats open as a bubble out of their icon (on unless turned off; off: a window). One setting for both
    const bubbleSwitch = host => {
      const r = el("div", "lp-set-row lp-set-tbrow"), sw = el("button", "lp-switch"); sw.setAttribute("role", "switch"); sw.setAttribute("aria-label", "Open the AI chats as a bubble");
      const paint = v => sw.setAttribute("aria-checked", String(v !== "window"));
      try { chrome.storage.local.get("vosAiMode", o => { void chrome.runtime.lastError; paint(o?.vosAiMode); }); chrome.storage.onChanged.addListener((ch, a) => { if (a === "local" && "vosAiMode" in ch && sw.isConnected) paint(ch.vosAiMode.newValue); }); } catch (e) {}
      tap(sw, () => { const v = sw.getAttribute("aria-checked") === "true" ? "window" : "bubble"; paint(v); try { chrome.storage.local.set({ vosAiMode: v }); } catch (e) {} });
      r.append(el("span", "", "Bubble"), sw); host.append(r); return r;
    };
    // 1.0.504: "Glow" - the AI popups' inner glow (Claude orange, ChatGPT blue): on unless turned off here (one setting for both)
    const glowSwitch = host => {
      const r = el("div", "lp-set-row lp-set-tbrow"), sw = el("button", "lp-switch"); sw.setAttribute("role", "switch"); sw.setAttribute("aria-label", "Glow round the AI popups");
      const paint = v => sw.setAttribute("aria-checked", String(v !== false));
      try { chrome.storage.local.get("vosAiGlow", o => { void chrome.runtime.lastError; paint(o?.vosAiGlow); }); chrome.storage.onChanged.addListener((ch, a) => { if (a === "local" && "vosAiGlow" in ch && sw.isConnected) paint(ch.vosAiGlow.newValue); }); } catch (e) {}
      tap(sw, () => { const on = sw.getAttribute("aria-checked") !== "true"; paint(on); try { chrome.storage.local.set({ vosAiGlow: on }); } catch (e) {} });
      r.append(el("span", "", "Glow"), sw); host.append(r); return r;
    };
    const choice = (host, cls, items, now, pick) => {                 // one of several: the chosen one marked
      const g = el("div", cls); g.setAttribute("role", "radiogroup");
      const paint = v => { for (const b of g.children) { const on = b.__v === v; b.toggleAttribute("data-on", on); b.setAttribute("aria-checked", String(on)); } };
      for (const [v, label, pic] of items) {
        const b = el("button"); b.__v = v; b.setAttribute("role", "radio");
        if (pic) b.insertAdjacentHTML("beforeend", typeof pic === "function" ? pic(place()) : pic);
        if (typeof pic === "function") live.push(p => { const s = b.querySelector("svg"); if (s) s.outerHTML = pic(p); });
        b.append(el("span", "", label)); tap(b, () => { paint(v); pick(v); }); g.append(b);
      }
      paint(now); host.append(g);
      return paint;
    };
    /* ---- THE GROUPS ---- */
    const row = (c, label, get, set, sub) => { const r = el("div", "lp-set-row"), sw = el("button", "lp-switch"), tx = el("span", "lp-set-rowtext"); tx.append(el("span", "", label)); if (sub) tx.append(el("small", "", sub)); sw.setAttribute("role", "switch"); sw.setAttribute("aria-label", label);
        const paint = v => sw.setAttribute("aria-checked", String(!!v));
        Promise.resolve(get()).then(paint).catch(() => paint(true));
        tap(sw, () => { const v = sw.getAttribute("aria-checked") !== "true"; paint(v); Promise.resolve(set(v)).catch(() => {}); });
        r.append(tx, sw); c.append(r); return () => paint(get()); };   // (1.0.616: gives back its repaint)
    group(0, "Desktop", "Click a picture to change it.", null, () => {
    { // the wallpaper: a picture per appearance, dim and blur
      const c = card(0, "Wallpaper", "", "wall");
      const row = el("div", "lp-set-walls"), pics = {};
      const paint = async () => {
        const t = await modeThemes();
        for (const m of ["light", "dark"]) {
          const th = await themeBg(t[m]), s = pics[m].style;
          s.setProperty("background-color", th?.colorBg || "transparent", "important");
          s.setProperty("background-image", th?.backgroundImage ? `url("${th.backgroundImage.replace(/["\\]/g, "\\$&")}")` : "none", "important");
        }
      };
      for (const [m, label] of [["light", "Light"], ["dark", "Dark"]]) {
        const b = el("button"); b.title = `Change the ${label} Mode wallpaper`;
        b.append(pics[m] = el("i"), el("span", "", label)); tap(b, () => changeWallpaper(m, true).then(paint)); row.append(b);
      }
      c.append(row);
      const both = el("button", "lp-set-btn", "Same Picture for Both…"); tap(both, () => changeWallpaper("both", true).then(paint)); c.append(both);
      for (const [k, label] of [["dim", "Dim"], ["blur", "Blur"]]) {
        const r = el("div", "lp-set-row"), sw = el("button", "lp-switch"); sw.setAttribute("role", "switch"); sw.setAttribute("aria-label", label + " the wallpaper");
        const on = () => sw.setAttribute("aria-checked", String(!!wallFx[k]));
        on(); tap(sw, () => { wallToggle(k); on(); wallBusy.then(paint); });
        r.append(el("span", "", label), sw); c.append(r);
      }
      paint().catch(() => {});
    }
    if (window.vosAppearance) {   // 1.0.431: Dark Mode (it left the desktop menu)
      const c = card(1, "Appearance", "", "dark");
      const look = (bg, fg) => `<svg viewBox="0 0 64 44" aria-hidden="true"><rect x="1" y="1" width="62" height="42" rx="7" fill="${bg}" stroke="currentColor" stroke-opacity="0.18"/><rect x="8" y="9" width="30" height="5" rx="2.5" fill="${fg}"/><rect x="8" y="19" width="48" height="4" rx="2" fill="${fg}" opacity="0.55"/><rect x="8" y="27" width="40" height="4" rx="2" fill="${fg}" opacity="0.55"/></svg>`;
      const paint = choice(c, "lp-set-tiles", [[false, "Light", look("#f4f4f6", "#b9b9c0")], [true, "Dark", look("#232327", "#5a5a62")]],
        null, v => window.vosAppearance.set(v));
      isDarkNow().then(d => paint(!!d));
      { const b = document.getElementById("browser"), is = () => !!b?.classList.contains("theme-dark"); let was = is();   // 1.0.638: changed elsewhere (the menu, the system): the chosen picture follows
        const mo = new MutationObserver(() => { if (!c.isConnected) return mo.disconnect(); if (is() !== was) paint(was = is()); }); if (b) mo.observe(b, { attributes: true, attributeFilter: ["class"] }); }
    }
    });
    group(1, "Windows", "Hold a window's red button for focus mode.", null, () => {
    {
      const win = inner => `<svg viewBox="0 0 64 44" aria-hidden="true"><rect x="1" y="1" width="62" height="42" rx="7" fill="currentColor" opacity="0.13"/>${inner}</svg>`;
      if (window.vosTitleBars) {                     // 1.0.661: every window's title bar
        const T = window.vosTitleBars, bx = (y, o) => `<rect x="9" y="${y}" width="46" height="${37 - y}" rx="4" fill="currentColor" opacity="${o}"/>`, dots = [14, 19, 24].map(x => `<circle cx="${x}" cy="11" r="1.6" fill="currentColor"/>`).join("");
        const pt = choice(card(1, "Title Bar", "Hidden: right-click the top of an app for its buttons.", "bars"), "lp-set-tiles", [["on", "Show", win(bx(7, .28) + bx(15, .6) + dots)], ["off", "Hide", win(bx(7, .7))]], T.on ? "on" : "off", v => T.set(v === "on"));
        live.push(() => pt(T.on ? "on" : "off"));
      }
      const c = card(1, "Double Click a Title Bar", "", "title");
      const paint = choice(c, "lp-set-tiles", [
        ["zoom", "Full Screen", win('<rect x="5" y="5" width="54" height="34" rx="4" fill="currentColor" opacity="0.75"/>')],
        ["minimize", "Minimize", p => win(p.min === "page" ? toPage(p) : toTab(p))]],
        "zoom", v => vstore.set("vosTitleDbl", v));
      vstore.get("vosTitleDbl").then(v => paint(v === "minimize" ? v : "zoom"));
      {                                              // 1.0.638: the Launchpad: a popup out of its button, or the whole window
        const dots = (x, y, nx, ny, g, r) => Array.from({ length: nx * ny }, (_, i) => `<rect x="${x + (i % nx) * g}" y="${y + Math.floor(i / nx) * g}" width="${r}" height="${r}" rx="${r * .3}" fill="currentColor" opacity="0.9"/>`).join("");
        choice(card(1, "Launchpad", "How it opens from the + button and the Organizer.", "pad"), "lp-set-tiles", [
          ["popup", "Popup", win('<circle cx="32" cy="7" r="2" fill="currentColor" opacity="0.9"/><rect x="17" y="12" width="30" height="24" rx="5" fill="currentColor" opacity="0.28"/>' + dots(21.500, 16, 4, 3, 5.800, 3.600))],
          ["full", "Full Screen", win('<rect x="5" y="5" width="54" height="34" rx="4" fill="currentColor" opacity="0.28"/>' + dots(12.500, 11, 5, 3, 8.400, 5.400))]],
          padHow, v => window.vosLaunchpad.set(v));
      }
      if (window.vosLinks) {                         // 1.0.613: a link opened from an app: in its window, or a window of its own
        const box = (x, y, w, h, o) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="currentColor" opacity="${o}"/>`;
        const pl = choice(card(1, "Links Open In", "When you open a new website from an app.", "links"), "lp-set-tiles", [
          ["tab", "Inner Tab", win('<rect x="17" y="8" width="13" height="4" rx="2" fill="currentColor" opacity="0.35"/><rect x="34" y="8" width="13" height="4" rx="2" fill="currentColor" opacity="0.9"/>' + box(8, 15, 48, 20, .8))],
          ["split", "Split View", win(box(8, 9, 23, 26, .4) + box(33, 9, 23, 26, .8))],
          ["window", "New Window", win(box(8, 7, 32, 21, .4) + box(24, 16, 32, 21, .8))]],
          window.vosLinks.how, v => window.vosLinks.set(v));
        live.push(() => pl(window.vosLinks.how));
      }
      if (window.vosFloors) {                        // 1.0.547: where a minimized window goes
        const pin = win([[7, 7], [41, 7], [7, 27], [41, 27]].map(([x, y]) => `<rect x="${x}" y="${y}" width="16" height="10" rx="2.5" fill="currentColor" opacity="0.9"/>`).join("")), P = ["page", "Pages", p => win(toPage(p))], T = ["tab", "Tab Bar", p => win(toTab(p))];
        const one = (M, title, note, icon, list) => { const c = card(1, title, note, icon), pm = choice(c, "lp-set-tiles", list, M.value, v => M.set(v));
          return () => { for (const b of c.querySelectorAll("button")) if (b.__v === "page") b.hidden = !window.vosFloors.pagesOn; pm(M.value); }; };   // (1.0.616: no pages: not into them)
        const a = one(window.vosMinTo, "Minimize To", "Where a window goes with its yellow button.", "min", [P, T]), b = one(window.vosShakeTo, "Shake To", "Where the others go when you shake a window.", "min", [P, ["pin", "Pin Corners", pin], T]);   // 1.0.666: each its own
        const now = () => { a(); b(); };
        now(); live.push(now);
      }
    }
    if (window.vosSleepMin) {
      const c = card(1, "App Sleep", "Apps on other desktops rest after this time. They reload when you open them: unsaved text is lost.", "sleep");
      choice(c, "lp-set-chips", [[5, "5 min"], [10, "10 min"], [30, "30 min"], [60, "1 hour"], [0, "Never"]], window.vosSleepState?.().min, v => window.vosSleepMin(v));
    }
    });
    if (window.vosPins) group(0, "Pin Apps", "A pinned app stays small at the side. Hold a window's yellow button to pin it.",   // 1.0.560
      [["desk", 60, 12, 200, 96], ["win", 112, 26, 96, 60], ["win2", 66, 78, 38, 24, 58, -26, 1.7, 100], ["win2", 216, 78, 38, 24, -58, -26, 1.7, 220]], () => {
      const P = window.vosPins, c = card(0), more = el("div", "lp-set-more"); more.hidden = !P.get("on");
      row(c, "Pin Apps", () => P.get("on"), v => { P.set("on", v); more.hidden = !v; });
      row(more, "Drag to Corner", () => P.get("drag"), v => P.set("drag", v), "Drag a window to a corner to pin it");
      c.append(more);
      row(c, "Shake to Clear", () => P.get("shake"), v => { P.set("shake", v); }, "Shake a window to clear the others. Shake again to bring them back");   // 1.0.562 (1.0.666: where they go: Shake To)
    });
    group(0, "Desktops", "A set of apps for each thing you do. Hold a window at the top to move it to another.",
      [["desk", 26, 26, 82, 56, 30, 0, .9], ["desk2", 119, 18, 82, 56, 0, 0, .96], ["desk", 212, 26, 82, 56, -30, 0, .9], ["win", 36, 38, 34, 26, 30, 0, .9], ["win", 130, 29, 38, 30, 0, 0, .96], ["win2", 160, 39, 32, 26, 0, 8, .9, 110], ["win", 236, 38, 40, 32, -30, 0, .9], ["pill", 142, 92, 18, 6], ["dot", 164, 92, 6, 6], ["dot", 174, 92, 6, 6]], () => {
      const c = card(1), tbw = window.vosTabbarWidgets;
      row(c, "Desktops", async () => !desksOff && (tbw ? !!(await tbw.get())?.desktops : true),
        v => { desksOff = !v; vstore.set("vosDesktopsOff", v ? "0" : "1"); return tbw?.set("desktops", v); }, "In the tab bar and the desktop's menu");
    });
    if (window.vosFloors) group(1, "Organizer", "Drag windows in and out. Click a page to swap it with the desktop. Right-click for more.",
      orgArt, () => {
      const F = window.vosFloors, c = card(1), more = el("div", "lp-set-more"); more.hidden = !F.enabled;
      row(c, "Organizer", () => F.enabled, v => { F.enable(v); more.hidden = !v; });
      choice(more, "lp-set-chips", [["float", "Floating"], ["sticky", "Bar"]], F.org.mode, v => { F.setOrg({ mode: v }); where(); });   // 1.0.562
      more.append(el("p", "lp-set-note", "A Bar has its own space. In a full-screen app, Floating becomes a Bar."));
      row(more, "Auto-Hide", () => F.auto, v => F.setOrg({ auto: v }), "Hidden while an app is over it or it touches the desktop's icons, back when you point at its edge");
      const pgs = el("div", "lp-set-more"), pgNow = () => { pgs.hidden = !F.pagesOn; }; pgNow();   // 1.0.616
      const pgRow = row(more, "Pages", () => F.pagesOn, v => { F.setPages(v); pgNow(); }, "Off: apps in a page wait in the tab bar, and go back to it when on"); live.push(() => { pgRow?.(); pgNow(); });
      more.append(pgs); row(pgs, "Shared Pages", () => F.shared, v => F.setShared(v), "The same pages on every desktop");
      if ("look" in F) row(pgs, "Quick Look", () => F.look, v => F.setLook(v), "Hold the pointer on a page: its windows spread out");   // 1.0.658
      if ("icons" in F) {                             // 1.0.625
        const box = el("div"), draw = () => { if (box.dataset.v === F.icons) return; box.dataset.v = F.icons; box.replaceChildren(); choice(box, "lp-set-chips", [["org", "Organizer"], ["tab", "Tab Bar"]], F.icons, v => { box.dataset.v = v; F.setIcons(v); }); };
        more.append(el("p", "lp-set-sub lp-set-sub2", "App Icons"), box); draw(); live.push(draw);
      }
      more.append(el("p", "lp-set-sub lp-set-sub2", "Size"));
      const W = [[104, "Small"], [188, "Medium"], [300, "Large"]]; choice(more, "lp-set-chips", W, W.reduce((a, b) => Math.abs(b[0] - F.org.w) < Math.abs(a[0] - F.org.w) ? b : a)[0], v => F.setOrg({ w: v }));
      more.append(el("p", "lp-set-sub lp-set-sub2", "Location")); const at = el("div", "lp-set-where"); more.append(at); c.append(more);
      const where = () => { const f = F.menu().find(q => q[0] === "Location")?.[1][0]; if (f) at.replaceChildren(f(() => setTimeout(where))); }; where();
    });
    if (window.vosNoteSync) group(0, "Notes", "",
      [["desk", 40, 22, 96, 66], ["desk", 184, 22, 96, 66], ["foot", 72, 90, 32, 5], ["foot", 216, 90, 32, 5], ["note", 66, 36, 44, 38], ["note", 210, 36, 44, 38, -144, 0, 1, 160]], () => {
    {                                                 // 1.0.555: with Vivaldi's own sync
      const N = window.vosNoteSync, c = card(0, "Notes Sync", "", "notes"), line = el("p", "lp-set-ver"); c.setAttribute("data-notes", "");
      row(c, "Sync Notes", async () => !(await N.state())?.off, v => N.turn(v));
      const paint = async () => {
        if (!c.isConnected && c.__was) { if (N.onInfo === paint) N.onInfo = null; return; } c.__was = true;
        const i = await N.info(), who = [...new Set(i.others.map(o => o.name))].join(" and ");
        mend.hidden = !i.on || !i.stuck;
        line.textContent = i.why === "off" ? "Off." : i.on && i.stuck ? "Vivaldi Sync is stuck, so notes can take 10 minutes. Repair keeps all your notes." : i.why ? "Sign in to Vivaldi Sync first." : i.err ? "Not saved. Bento tries again." : who ? `On, with your ${who} computer.` : "On. Your other computer needs Bento OS 1.0.555 and Vivaldi Sync.";
        c.toggleAttribute("data-ok", i.on && !i.err && !i.stuck);
      };
      const mend = el("button", "lp-set-btn", "Repair"); mend.type = "button"; mend.setAttribute("data-main", ""); mend.hidden = true;   // 1.0.558
      tap(mend, async () => { mend.disabled = true; line.textContent = "Repairing..."; const ok = await N.fix().catch(() => false); mend.disabled = false; if (ok) { mend.hidden = true; line.textContent = "Done. Vivaldi reads your notes again now."; } else line.textContent = "Not possible: turn on Notes in Vivaldi's Sync settings."; });
      c.append(line, mend); N.onInfo = paint; N.now().then(paint);
      if (settingsSheet.open === "notes") { settingsSheet.open = ""; requestAnimationFrame(() => c.scrollIntoView({ block: "center" })); }
    }
    });
    if (window.vosTabbarWidgets) group(1, "Tab Bar", "",
      tabArt, () => {
      if (window.vosBarTint) {                       // 1.0.652: the bar's colour
        const bar = (id, fill, on, extra = "") => `<svg viewBox="0 0 64 44" aria-hidden="true"><defs><linearGradient id="vbt${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5aa9e6"/><stop offset="1" stop-color="#3d5a98"/></linearGradient><clipPath id="vbc${id}"><rect x="1" y="1" width="62" height="42" rx="7"/></clipPath></defs><g clip-path="url(#vbc${id})"><rect width="64" height="44" fill="url(#vbt${id})"/>${fill ? `<rect width="64" height="12" fill="${fill}"/>` : ""}<circle cx="8" cy="6.500" r="1.800" fill="#fff"/><circle cx="14" cy="6.500" r="1.800" fill="#fff" opacity="0.6"/><rect x="22" y="4" width="20" height="5" rx="2.500" fill="#fff" opacity="0.32"/><rect x="50" y="5" width="8" height="3" rx="1.500" fill="#fff"/></g></svg>`;
        const pt = choice(card(1, "Color", "", "bartint"), "lp-set-tiles", [["clear", "Transparent", bar("c", "")], ["site", "Website Color", bar("s", "#e5484d")], ["black", "Black", bar("b", "#000")]], window.vosBarTint.now, v => window.vosBarTint.set(v));
        live.push(() => pt(window.vosBarTint.now));
      }
      const g = el("div", "lp-set-tbtiles"); card(1, "Widgets", "", "tabbar").append(g); tbTiles(g, [["tabs", "Windows and Tabs"], ["bento", "Bento"], ["pages", "Pages"], ["dark", "Dark Mode"], ["timer", "Timer"], ["date", "Date"], ["settings", "Settings"]]);
    });
    group(0, "Claude & ChatGPT", "",
      aiArt, () => {
      { const c = card(0, "Popup", "", "popup"); bubbleSwitch(c); glowSwitch(c);   // (one setting for both)
        if (settingsSheet.open === "ai") { settingsSheet.open = ""; requestAnimationFrame(() => c.scrollIntoView({ block: "start" })); } }
    { // 1.0.439: CLAUDE FOR VIVALDI - the Claude extension can read and use Vivaldi's tabs only as "Claude for Vivaldi" (the
      // installer makes it from your own Claude extension: mod/claude). Here: is it on, and if not, how to turn it on
      const CID = "fcoeoabgfenejglbffodgkkbkcdhcgfn", dir = window.vosClaudeDir || (isMac ? "~/Library/Application Support/Claude for Vivaldi" : "C:\\Users\\<you>\\AppData\\Local\\Claude for Vivaldi");   // (1.0.441: the real folder, as the installer wrote it)
      const c = card(0, "Claude", "", "claude"), line = el("p", "lp-set-ver"), how = el("ol", "lp-set-steps"), btns = el("div", "lp-set-btnrow");
      const open = url => chrome.tabs.create({ url, active: true }, () => { void chrome.runtime.lastError; closeSettings(); });
      const btn = (label, fn, main) => { const b = el("button", "lp-set-btn", label); if (main) b.setAttribute("data-main", ""); tap(b, () => fn(b)); btns.append(b); return b; };
      // 1.0.458: one card, two parts - Claude in Vivaldi (the extension) and the Claude app (the connector)
      const part = (title) => { const d = el("div", "lp-set-part"); d.append(el("h4", "lp-set-sub", title)); c.append(d); return d; };
      const p1 = part("In Vivaldi");
      p1.append(line);
      // 1.0.479: company PCs block the installer's Command Prompt line, so the Windows lines are the full installer (PowerShell,
      // for home PCs) and the Unzip Line (Command Prompt: it only unzips what Update / Make saved in Downloads)
      manualButton(c, isMac ? "Paste it in Terminal."
        : "PowerShell on a home PC. On a company PC: Update Claude for Vivaldi, then the Unzip Line.",
        () => isMac ? [["Terminal", updateLines(window.vosVersion)[0][1]], ["Unzip Line", unzipLine]]
          : [["PowerShell", updateLines(window.vosVersion)[0][1]], ["Unzip Line (Command Prompt)", unzipLine]], el, tap);
      // 1.0.449: the installer downloads Claude and makes Claude for Vivaldi by itself; only adding it to Vivaldi is yours (once):
      // Vivaldi, like Chrome, lets no program add an extension from a folder - Developer mode and a drag, or Load Unpacked
      const built = window.vosClaudeBuilt;
      // the line that unzips Claude for Vivaldi.zip (from Make / Update) into its folder - only the system's own unzip runs
      // (Windows: tar, Mac: ditto), no installer, so company PCs that block installer scripts allow it. Replaces the files
      const unzipLine = isMac ? `ditto -x -k ~/Downloads/"${CLAUDE_ZIP}" ~/Library/"Application Support"/ && open -R ~/Library/"Application Support/Claude for Vivaldi"`
        : `tar -xf "%USERPROFILE%\\Downloads\\${CLAUDE_ZIP}" -C "%LOCALAPPDATA%" && explorer "%LOCALAPPDATA%\\Claude for Vivaldi"`;
      const show = x => {
        line.textContent = ""; how.textContent = ""; btns.textContent = ""; p1.removeAttribute("data-ok");
        if (x && x.installType === "development" && x.enabled) { line.textContent = "Claude can use your tabs." + (x.version ? " Version " + x.version + "." : ""); p1.setAttribute("data-ok", ""); checkCurrent(x); return; }
        if (x && x.installType === "development") { line.textContent = "Claude for Vivaldi is turned off. To keep it on, turn on Developer mode in Extensions."; btn("Turn On", () => chrome.management.setEnabled(CID, true, () => { void chrome.runtime.lastError; recheck(); }), true); p1.append(btns); return; }
        // 1.0.474: NOT MADE YET - "Make Claude for Vivaldi": Vivaldi makes it itself (claudeMake: no installer, nothing run - for PCs
        // whose company rules block installer scripts) and saves Claude for Vivaldi.zip in Downloads; you unzip it and add the folder.
        // The full installer's lines (it also makes it, and keeps it up to date) moved to the top-right button, as on the Update card
        if (!built) {
          const made = async (r) => {
            line.textContent = `“${CLAUDE_ZIP}” (Claude ${r.ver}) is in Downloads. Add it to Vivaldi once:`;
            how.textContent = ""; btns.textContent = "";
            for (const t of [isMac ? "Unzip it, and move its folder somewhere it can stay." :
                               "Right-click the zip > Extract All, or use the Unzip Line.",
                             "In Extensions: Developer mode, Load Unpacked, pick the folder with manifest.json.",
                             "Developer mode greyed out? Your company blocks it."]) how.append(el("li", "", t));
            btn("Open Extensions", () => open("vivaldi://extensions"), true);
            if (r.id != null && chrome.downloads?.show) btn("Show Zip", () => chrome.downloads.show(r.id));
            btn("Copy Unzip Line", b => navigator.clipboard.writeText(unzipLine).then(() => { b.textContent = "Copied ✓"; setTimeout(() => (b.textContent = "Copy Unzip Line"), 1800); }, () => {}));
            btn("Make Again", () => make());
            p1.append(how, btns);
          };
          const madeDir = (r) => {                                    // 1.0.520: written straight into its folder - only Load Unpacked is left
            line.textContent = `Claude for Vivaldi (Claude ${r.ver}) is ready. Add it to Vivaldi once:`;
            how.textContent = ""; btns.textContent = "";
            for (const t of ["In Extensions, turn on Developer mode.", "Click Load Unpacked and pick: " + r.dir,
                             "Developer mode greyed out? Your company blocks it."]) how.append(el("li", "", t));
            btn("Open Extensions", () => open("vivaldi://extensions"), true);
            btn("Show Folder", () => { try { vivaldi.utilities.openFolder(r.dir); } catch (e) {} });
            btn("Copy Folder", b2 => navigator.clipboard.writeText(r.dir).then(() => { b2.textContent = "Copied"; setTimeout(() => (b2.textContent = "Copy Folder"), 1500); }, () => {}));
            btn("Make Again", () => make());
            p1.append(how, btns);
          };
          const make = async () => {
            how.textContent = ""; btns.textContent = "";
            const b = btn("Making…", () => {}, true); b.disabled = true; p1.append(btns);
            try { madeDir(await claudeMake(t => (line.textContent = t), { write: true })); return; } catch (e) {}   // (can't write: the zip, as before)
            try { made(await claudeMake(t => (line.textContent = t))); }
            catch (e) { line.textContent = "Couldn't make Claude for Vivaldi: " + (e?.message || e) + ". Try again in a moment."; btns.textContent = ""; btn("Try Again", () => make(), true); p1.append(btns); }
          };
          vstore.get("vosClaudeMade").then(r => {
            if (r?.ver && !c.__making) return r.dir ? madeDir(r) : made(r);
            line.textContent = "Claude can't use your tabs yet.";
            btns.textContent = ""; btn("Make Claude for Vivaldi", () => make(), true); p1.append(btns);
          });
          return;
        }
        const back = !x && !isMac && window.vosLauncher === "win";     // 1.0.610: one restart brings it in, and Bento OS makes Vivaldi keep it
        line.textContent = x ? "Claude can't use your tabs yet." : back ? "Claude for Vivaldi is not in Vivaldi. Restart to bring it back, or add it yourself:" : "Ready. Add it to Vivaldi once:";
        if (back) btn("Restart Vivaldi", () => window.vosBentoRestart(), true);
        const steps = [];                                             // (1.0.454: Set Up shows these as it goes)
        if (x) steps.push("Set Up replaces the Web Store Claude. Sign in again after.");
        steps.push("Developer mode, Load Unpacked, paste the folder.");
        for (const t of steps) how.append(el("li", "", t));
        // 1.0.454: Set Up does it all in one go (Web Store Claude out, folder copied, Extensions opened, the steps shown)
        if (window.vosClaudeSetup) btn("Set Up", () => { closeSettings(); window.vosClaudeSetup(true); }, !back);
        else btn("Open Extensions", () => chrome.tabs.create({ url: "vivaldi://extensions", active: true }, () => void chrome.runtime.lastError), true);
        btn("Show Folder", () => { try { vivaldi.utilities.openFolder(dir); } catch (e) {} });
        btn("Copy Folder", b => { navigator.clipboard.writeText(dir).then(() => { b.textContent = "Copied"; setTimeout(() => (b.textContent = "Copy Folder"), 1500); }, () => {}); });
        p1.append(how, btns);
      };
      // 1.0.479: IS IT CURRENT? Its Bento fix (Claude for Vivaldi says which, when asked; an old one says nothing - its Claude
      // may see only one tab) and Claude itself (the Web Store's newest). Update: Vivaldi makes the new zip (no installer),
      // the Unzip Line puts it over the old folder, Reload Claude loads it (a current one reloads itself; an old one: its
      // reload arrow in Extensions). Works on company PCs that block installer scripts
      async function checkCurrent(x) {
        const [rv, latest] = await Promise.all([claudePing(), claudeLatest()]);
        if (!c.isConnected || line.textContent.indexOf("Claude can use your") !== 0) return;
        // 1.0.488: a newer Bento OS may carry a newer fix - this Bento OS can't tell, so: not "up to date" then
        const oldFix = !rv || newer(CLAUDE_SHIM, rv.v), newClaude = latest && x.version && newer(latest, x.version);
        if (oldFix) { p1.removeAttribute("data-ok"); line.textContent = "Out of date. It may see only one tab."; }
        else if (newClaude) line.textContent += ` Claude ${latest} is out.`;
        else line.textContent += ` Bento fix ${rv.v}. Up to date.`;
        btns.textContent = ""; btn("Update Claude for Vivaldi", () => update(rv), !!(oldFix || newClaude)); p1.append(btns);
      }
      async function update(rv) {
        // 1.0.520: one click - Vivaldi makes the newest and writes it over the loaded folder, then reloads it
        how.textContent = ""; btns.textContent = "";
        { const b0 = btn("Updating…", () => {}, true); b0.disabled = true; p1.append(btns); }
        let u = null; try { u = await claudeUpdateNow(t => (line.textContent = t)); } catch (e) { u = null; }
        btns.textContent = "";
        if (u?.ok && u.at === "now") { line.textContent = `Updated to Claude ${u.ver}.`; setTimeout(recheck, 1500); return; }
        if (u?.ok) {                                                  // saved in its folder; Vivaldi loads it at its next start
          line.textContent = `Claude ${u.ver} is saved. It loads the next time Vivaldi starts.`;
          for (const t of ["Still out of date after a restart? In Extensions, remove it, click Load Unpacked and pick: " + u.dir]) how.append(el("li", "", t));
          btn("Open Extensions", () => open("vivaldi://extensions"), true);
          btn("Show Folder", () => { try { vivaldi.utilities.openFolder(u.dir); } catch (e) {} });
          btn("Copy Folder", b2 => navigator.clipboard.writeText(u.dir).then(() => { b2.textContent = "Copied"; setTimeout(() => (b2.textContent = "Copy Folder"), 1500); }, () => {}));
          p1.append(how, btns); return;
        }
        if (isMac) {                                                  // 1.0.484: Mac - one click, the same updater as Bento OS's
          closeSettings(); updateNotice(null, "Updating Claude for Vivaldi", "Downloading…", false, []);
          const n = updEl; n?.querySelector(".vos-upd-steps")?.remove(); if (n) macUpdate(null, n.querySelector(".vos-upd-sub"), null, "Claude for Vivaldi");
          return;
        }
        how.textContent = ""; btns.textContent = "";
        const b = btn("Making…", () => {}, true); b.disabled = true; p1.append(btns);
        let r; try { r = await claudeMake(t => (line.textContent = t)); }
        catch (e) { line.textContent = "Couldn't make Claude for Vivaldi: " + (e?.message || e) + ". Try again in a moment."; btns.textContent = ""; btn("Try Again", () => update(rv), true); return; }
        line.textContent = `The new “${CLAUDE_ZIP}” (Claude ${r.ver}) is in Downloads. Put it over the old one:`;
        btns.textContent = "";
        for (const t of [isMac ? "Paste the Unzip Line in Terminal and press Enter."
                           : "Paste the Unzip Line in Command Prompt and press Enter.",
                         "Another folder? Copy the zip's files into it.",
                         "Then click Reload Claude."]) how.append(el("li", "", t));
        btn("Copy Unzip Line", bb => navigator.clipboard.writeText(unzipLine).then(() => { bb.textContent = "Copied ✓"; setTimeout(() => (bb.textContent = "Copy Unzip Line"), 1800); }, () => {}), true);
        btn("Reload Claude", () => {
          if (rv) { claudeReload(); line.textContent = "Reloading Claude for Vivaldi…"; setTimeout(recheck, 3500); }
          else { line.textContent = "In Extensions, click its reload arrow."; open("vivaldi://extensions"); }
        });
        if (r.id != null && chrome.downloads?.show) btn("Show Zip", () => chrome.downloads.show(r.id));
        p1.append(how, btns);
      }
      const recheck = () => { try { chrome.management.get(CID, x => { void chrome.runtime.lastError; show(x || null); }); } catch (e) {} };
      try { for (const ev of ["onInstalled", "onUninstalled", "onEnabled", "onDisabled"]) chrome.management[ev]?.addListener(id => { if ((id?.id || id) === CID && c.isConnected) recheck(); }); } catch (e) {}
      try { chrome.management.get(CID, x => { void chrome.runtime.lastError; show(x || null); }); }
      catch (e) { line.textContent = "Claude for Vivaldi lets Claude read and use your tabs: load " + dir + " in vivaldi://extensions (Developer mode, Load Unpacked)."; }
      tbSwitch(c, "claude", "Claude");
      // 1.0.454: THE CLAUDE APP - the Bento OS connector (installed by the installer as "Bento OS.mcpb"; the Claude app asks
      // once to add it). Connected = a connector answered Bento OS in the last minute
      if (window.vosBridgeKey) {
        const vo = dir.replace(/Claude for Vivaldi$/, isMac ? "Vivaldi/VivaldiOS" : "Vivaldi\\User Data\\VivaldiOS");
        const app = el("p", "lp-set-ver"), row = el("div", "lp-set-btnrow"); app.setAttribute("data-app", "");
        let tm = 0; const paint = () => {
          if (!app.isConnected && tm) return clearInterval(tm);
          const st = window.vosBridgeState || {}, on = st.connected && Date.now() - st.at < 60000;
          app.textContent = on ? "Connected."
            : "Open \u201cBento OS.mcpb\u201d with the Claude app, then Install.";
          row.hidden = on; app.parentElement?.toggleAttribute("data-ok", on);
        };
        const b = el("button", "lp-set-btn", "Show Connector"); tap(b, () => { try { vivaldi.utilities.openFolder(vo); } catch (e) {} }); row.append(b);
        part("Claude App").append(app, row); paint(); tm = setInterval(paint, 5000);
      }
    }
    { // 1.0.476: CHATGPT - OpenAI's ChatGPT extension (from the Chrome Web Store; nothing of OpenAI's in Bento OS). Installed:
      // Open ChatGPT (the tab bar widget's popup) and the widget on/off. Not there: Get ChatGPT opens its Chrome Web Store page
      const c = card(0, "ChatGPT", "", "chatgpt"), line = el("p", "lp-set-ver"), btns = el("div", "lp-set-btnrow");
      c.append(line, btns);
      const btn = (label, fn, main) => { const b = el("button", "lp-set-btn", label); if (main) b.setAttribute("data-main", ""); tap(b, () => fn(b)); btns.append(b); return b; };
      tbSwitch(c, "chatgpt", "ChatGPT");                              // 1.0.479: in place of Open ChatGPT / Add to Tab Bar
      const show = x => {
        line.textContent = ""; btns.textContent = ""; c.removeAttribute("data-ok");
        if (!x) {
          line.textContent = "It needs the ChatGPT extension.";
          btn("Get ChatGPT", () => chrome.tabs.create({ url: GPT_STORE, active: true }, () => { void chrome.runtime.lastError; closeSettings(); }), true);
          return;
        }
        if (!x.enabled) { line.textContent = "The ChatGPT extension is turned off."; btn("Turn On", () => chrome.management.setEnabled(GPT_ID, true, () => { void chrome.runtime.lastError; recheck(); }), true); return; }
        line.textContent = "Ready." + (x.version ? " Version " + x.version + "." : ""); c.setAttribute("data-ok", "");
      };
      const recheck = () => { try { chrome.management.get(GPT_ID, x => { void chrome.runtime.lastError; show(x || null); }); } catch (e) { show(null); } };
      try { for (const ev of ["onInstalled", "onUninstalled", "onEnabled", "onDisabled"]) chrome.management[ev]?.addListener(id => { if ((id?.id || id) === GPT_ID && c.isConnected) recheck(); }); } catch (e) {}
      recheck();
    }
    });
    if (window.vosVersion) group(1, "Updates", "", null, () => {
    if (window.vosVersion) {
      const c = card(0, "Bento OS", "", "update"), line = el("p", "lp-set-ver"), b = el("button", "lp-set-btn");
      let tag = tagFor && newer(tagFor, window.vosVersion) ? tagFor : "";
      const say = text => { line.textContent = text; b.textContent = tag ? "Update…" : "Check for Updates"; b.toggleAttribute("data-main", !!tag); b.toggleAttribute("data-beta", isBetaTag(tag)); };
      say(tag ? `Version ${tag} is available. You have ${window.vosVersion}.` : "Version " + window.vosVersion);
      tap(b, async () => {
        if (b.disabled) return;
        if (tag) { closeSettings(); return updateNotice(tag); }
        b.disabled = true; b.textContent = "Checking…";
        const t = await latestTag(); b.disabled = false;
        if (t && newer(t, window.vosVersion)) { tag = t; updTag(t); say(`Version ${t} is available. You have ${window.vosVersion}.`); }
        else say(t ? `Version ${window.vosVersion} is the newest.` : "Couldn't reach GitHub. Try again later.");
      });
      c.append(line, b);
      { const ob = el("button", "lp-set-btn"); ob.textContent = "Show Onboarding"; tap(ob, () => { closeSettings(); window.vosOnboarding?.open(); }); c.append(ob); }   // 1.0.583
      // 1.0.471: UPDATE BY HAND - the small button at the top right (as on the update notice): the one line to copy. On Windows the
      // PowerShell line is the full installer (it also makes Claude for Vivaldi, which the one-line Command Prompt way can't)
      manualButton(c, isMac ? "Paste this in Terminal and press Enter:" : "PowerShell runs the full installer. Use Command Prompt if PowerShell is blocked:",
        () => updateLines(tag || window.vosVersion), el, tap);
      // 1.0.433: Automatic Updates and Beta Updates (read by the background updater too), and the Update Log
      for (const [k, label, sub] of [["bento-os-auto-update", "Automatic Updates", "New versions install by themselves"], ["bento-os-beta", "Beta Updates", "Get new versions early"]]) {
        const r = el("div", "lp-set-row"), sw = el("button", "lp-switch"), tx = el("span", "lp-set-rowtext");
        tx.append(el("span", "", label), el("small", "", sub));
        sw.setAttribute("role", "switch"); sw.setAttribute("aria-label", label); sw.setAttribute("aria-checked", "false");
        updOpts().then(o => sw.setAttribute("aria-checked", String(k === "bento-os-beta" ? o.beta : o.auto)));
        tap(sw, async () => { const on = sw.getAttribute("aria-checked") !== "true"; sw.setAttribute("aria-checked", String(on)); await setUpdOpt(k, on); if (k === "bento-os-beta") { tag = ""; say("Version " + window.vosVersion); } });
        r.append(tx, sw); c.append(r);
      }
      const logRow = el("button", "lp-set-link"); logRow.append(el("span", "", "Update Log"), el("b", "", "›"));
      tap(logRow, () => push("Update Log", updateLog)); c.append(logRow);
    }
    });
    // a page inside the sheet (iOS: it slides in, Back slides it out)
    function push(title, build) {
      const box = body.closest(".lp-ios"), head = box.querySelector(".lp-ios-head"), h = head.querySelector(".lp-ios-title");
      const page = el("div", "lp-set-page"), back = el("button", "lp-set-back"), was = h.textContent;
      back.append(el("b", "", "‹"), el("span", "", "Settings"));
      wall.hidden = true; h.textContent = title; head.append(back); body.append(page); body.scrollTop = 0;
      build(page);
      page.animate([{ transform: "translateX(40px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 220, easing: "cubic-bezier(.2,.8,.2,1)" });
      tap(back, () => { page.remove(); back.remove(); h.textContent = was; wall.hidden = false; lay(); });
    }
    if (settingsSheet.open === "log") { settingsSheet.open = ""; push("Update Log", updateLog); }
  }
  /* 1.0.437: THE UPDATE LOG, ALL OF IT - every version since the first, by year and month, each with its date. The big
     updates (a title in mod/CHANGES.md) are cards of their own; the small ones between them fold into one line that opens */
  function updateLog(page) {
    const notes = Array.isArray(window.vosNotes) ? window.vosNotes : [];
    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    if (!notes.length) { page.append(mk("p", "lp-set-empty", "No update notes in this version.")); return; }
    const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    let last = null;
    const list = notes.map(n => { if (n.d) last = n.d; return Object.assign({}, n, { day: n.d || last || "" }); });
    for (let i = list.length - 1, older = ""; i >= 0; i--) { if (!list[i].day) list[i].day = older; else older = list[i].day; }
    const day = d => d ? MON[+d.slice(5, 7) - 1].slice(0, 3) + " " + +d.slice(8, 10) : "";
    const perMonth = {}; for (const n of list) perMonth[n.day.slice(0, 7)] = (perMonth[n.day.slice(0, 7)] || 0) + 1;
    const items = (n, cls) => { const ul = mk("ul", cls); for (const it of n.items || []) ul.append(noteLi(it)); return ul; };
    const major = (n, latest) => {
      const card = mk("article", "lp-log-major" + (n.t ? " lp-log-big" : ""));
      const top = mk("div", "lp-log-top");
      top.append(mk("h3", "", n.t || "Bento OS " + n.v), mk("time", "", day(n.day)));
      const meta = mk("div", "lp-log-meta"); meta.append(mk("span", "lp-log-v", n.v));
      if (n.t) meta.append(mk("span", "lp-log-tag", "Big update"));
      if (n.v === window.vosVersion) meta.append(mk("span", "lp-log-tag lp-log-on", "Installed"));
      else if (latest) meta.append(mk("span", "lp-log-tag", "Latest"));
      card.append(top, meta, items(n)); return card;
    };
    const minor = run => {
      const box = mk("div", "lp-log-minor"), line = mk("button", "lp-log-line"), nest = mk("div", "lp-log-nest");
      line.type = "button"; nest.hidden = true;
      const lo = run[run.length - 1], hi = run[0], days = [...new Set(run.map(n => day(n.day)))];
      line.append(mk("i", "lp-log-chev"), mk("span", "lp-log-count", run.length === 1 ? "1 small update" : run.length + " small updates"),
        mk("span", "lp-log-range", (run.length === 1 ? hi.v : lo.v + " – " + hi.v) + " · " + (days.length > 1 ? days[days.length - 1] + " – " + days[0] : days[0])));
      for (const n of run) {
        const r = mk("div", "lp-log-small"), h = mk("div", "lp-log-shead");
        h.append(mk("span", "lp-log-v", n.v), mk("time", "", day(n.day)));
        if (n.v === window.vosVersion) h.append(mk("span", "lp-log-tag lp-log-on", "Installed"));
        r.append(h, items(n)); nest.append(r);
      }
      line.addEventListener("click", ev => { ev.stopPropagation(); nest.hidden = !nest.hidden; box.toggleAttribute("data-open", !nest.hidden);
        if (!nest.hidden) nest.animate([{ opacity: 0, transform: "translateY(-4px)" }, { opacity: 1, transform: "none" }], { duration: 160, easing: "ease-out" }); });
      box.append(line, nest); return box;
    };
    const wrap = mk("div", "lp-log-all");
    let y = null, m = null, month = null, run = [];
    const flush = () => { if (run.length) { month.append(minor(run)); run = []; } };
    list.forEach((n, i) => {
      const yy = n.day.slice(0, 4), mm = n.day.slice(0, 7);
      if (yy !== y) { flush(); y = yy; m = null; wrap.append(mk("div", "lp-log-year", yy || "Earlier")); }
      if (mm !== m) {
        flush(); m = mm; month = mk("section", "lp-log-month");
        const h = mk("div", "lp-log-mhead"); h.append(mk("span", "", mm ? MON[+mm.slice(5, 7) - 1] : ""), mk("em", "", perMonth[mm] + (perMonth[mm] === 1 ? " update" : " updates")));
        month.append(h); wrap.append(month);
      }
      if (n.t || i === 0 || n.v === window.vosVersion) { flush(); month.append(major(n, i === 0)); } else run.push(n);
    });
    flush(); page.append(wrap);
  }
  /* 1.0.437: SETTINGS, A WINDOW OF ITS OWN - not a sheet over the desktop: it stays open while you use the desktop and
     your windows, moves by its title bar, and closes with its red button (or Escape). Built as before, then lifted out */
  let setWin = null, setWinAt = null;
  function closeSettings() { if (!setWin) return false; const w = setWin; setWin = null; removeEventListener("keydown", setWinKey, true); removeEventListener("pointerdown", setWinOut, true); removeEventListener("focusin", setWinFocusOut, true);
    w.animate([{ opacity: 1 }, { opacity: 0, transform: "scale(0.97)" }], { duration: 120, easing: "ease-in", fill: "forwards" }).finished.catch(() => {}).then(() => { w.remove(); window.vosFloors?.under?.(); }); setTimeout(() => w.remove(), 600); return true; }
  let setFrontAt = 0, setMoving = false;
  const setLayer = back => {                         // 1.0.491: behind, it goes into the windows' layer (their stacking is theirs alone: from outside, nothing can be under them)
    const st = document.getElementById("webpage-stack"), b = document.getElementById("browser"), w = setWin;
    if (!w || !st || !b) return;
    const a = document.activeElement;
    if (back && w.parentElement !== st) { const r = st.getBoundingClientRect(); w.style.setProperty("--vos-sw-dx", -r.left + "px"); w.style.setProperty("--vos-sw-dy", -r.top + "px"); st.append(w); }
    else if (!back && w.parentElement !== b) b.append(w);
    if (a && w.contains(a) && document.activeElement !== a) { setMoving = true; try { a.focus({ preventScroll: true }); } catch (e) {} setMoving = false; }   // 1.0.502: (its own focus kept - not a click in it)
  };
  const setFront = on => { if (on) setFrontAt = Date.now(); if (setWin && setWin.hasAttribute("data-back") === on) { setWin.toggleAttribute("data-back", !on); setLayer(!on); } };   // 1.0.458
  addEventListener("vos-raise", () => { if (Date.now() - setFrontAt > 300) setFront(false); });   // 1.0.491: a window brought to the front covers Settings (a window like the others)
  let setBackAt = 0; const setWinOut = ev => { if (setWin && !setWin.contains(ev.target) && !setWin.hasAttribute("data-back")) { setFront(false); setBackAt = Date.now(); } };
  // 1.0.502: NOT on every tab switch - a hover or a scroll over a window makes its tab active without bringing it up, and
  // Settings went behind it. Only a window really brought to the front (vos-raise: a click in it, its tab, the keys) covers it
  /* 1.0.490: a full-screen app covers Settings (behind it, out of sight - the gear brings it back over the app) */
  (function fullCover() { const b = document.getElementById("browser"); if (!b) return setTimeout(fullCover, 500);
    new MutationObserver(() => { if (b.hasAttribute("data-ft-maxpage") || b.hasAttribute("data-vos-fullsplit")) setFront(false); }).observe(b, { attributes: true, attributeFilter: ["data-ft-maxpage", "data-vos-fullsplit"] }); })();
  const setWinFocusOut = ev => { const t = ev.target; if (!setWin || setWin.hasAttribute("data-back") || setWin.contains(t) || t?.tagName !== "WEBVIEW") return; if (Date.now() - (window.__vosHoverFocusAt || 0) < 900 || Date.now() - setFrontAt < 300) return; setFront(false); setBackAt = Date.now(); };
  const setWinKey = ev => { if (ev.key === "Escape" && setWin && setWin.contains(document.activeElement || null)) { ev.stopPropagation(); closeSettings(); } };
  function settingsWindow() {
    if (setWin) {                                                     // open already: to the front (the log, when asked)
      if (settingsSheet.open) { setWin.remove(); setWin = null; } else { setFront(true); setWin.focus({ preventScroll: true }); setWin.animate([{ transform: "scale(1.02)" }, { transform: "none" }], { duration: 160 }); return; }
    }
    sheetOnly(settingsSheet);
    const sheet = lp?.sheet, box = sheet?.querySelector(".lp-ios.lp-settings");
    if (!box) return;
    const w = document.createElement("div"); w.className = "vos-setwin vos-vars"; w.tabIndex = -1;
    box.getAnimations().forEach(a => a.cancel()); sheet.getAnimations().forEach(a => a.cancel());
    w.appendChild(box);
    closeSheet();                                                     // (the sheet's own place goes - and the Launchpad, if it came for it)
    const head = box.querySelector(".lp-ios-head"), done = head?.querySelector(".lp-ios-done");
    if (done) done.remove();
    // 1.0.441: a title bar as every window's - close, minimize, full size, and (1.0.442: on the right, as on the apps) the grey one: light / dark
    const lights = document.createElement("div"); lights.className = "vos-setwin-lights";
    lights.innerHTML = '<button type="button" class="vos-sl vos-sl-red" title="Close"></button><button type="button" class="vos-sl vos-sl-yellow" title="Minimize"></button>' +
      '<button type="button" class="vos-sl vos-sl-green" title="Bigger"></button><button type="button" class="vos-sl vos-sl-gray" title="Light / dark"></button>';
    const [bRed, bYel, bGrn, bGry] = lights.children;
    bYel.disabled = true; bYel.title = ""; bYel.setAttribute("aria-hidden", "true");   // 1.0.457: Settings doesn't minimize (as a Mac settings window)
    const zoomIt = () => { const W0 = w.getBoundingClientRect(); if (w.hasAttribute("data-sized")) { w.removeAttribute("data-sized"); vstore.set("vosSetSize", null); w.removeAttribute("data-big"); } else w.toggleAttribute("data-big"); const W1 = w.getBoundingClientRect();
      place(W0.left + (W0.width - W1.width) / 2, Math.max(8, W0.top + (W0.height - W1.height) / 2));
      w.animate([{ transform: `scale(${W0.width / W1.width}, ${W0.height / W1.height})` }, { transform: "none" }], { duration: 200, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" }); };
    const look = v => { if (v) w.dataset.look = v; else delete w.dataset.look; bGry.title = "Light / dark (now " + (v || "as Bento OS") + ")"; };
    bRed.addEventListener("click", ev => { ev.stopPropagation(); closeSettings(); });
    bYel.addEventListener("click", ev => { ev.stopPropagation(); w.animate([{ opacity: 1 }, { opacity: 0, transform: `translateY(${innerHeight - w.getBoundingClientRect().top}px) scale(0.2)` }], { duration: 260, easing: "cubic-bezier(0.5, 0, 0.75, 0)", fill: "forwards" }); setTimeout(closeSettings, 240); });
    bGrn.addEventListener("click", ev => { ev.stopPropagation(); zoomIt(); });
    bGry.addEventListener("click", ev => { ev.stopPropagation();
      const dark = w.dataset.look ? w.dataset.look === "dark" : document.getElementById("browser")?.classList.contains("theme-dark");
      const v = dark ? "light" : "dark"; w.animate([{ opacity: 0.6 }, { opacity: 1 }], { duration: 180, easing: "ease-out" }); look(v); vstore.set("vosSetLook", v); });
    window.vosSetLookOff = () => { if (setWin === w) look(""); };
    vstore.get("vosSetLook").then(v => look(v === "light" || v === "dark" ? v : ""));
    head?.prepend(lights);
    head?.addEventListener("dblclick", ev => { if (!ev.target.closest("button")) zoomIt(); });
    (document.getElementById("browser") || document.body).appendChild(w);
    settingsSheet.lay?.();
    const W = w.offsetWidth, H = w.offsetHeight;
    const at = setWinAt || { x: Math.round((innerWidth - W) / 2), y: Math.round(Math.max(56, (innerHeight - H) / 2)) };
    // 1.0.552: a Sticky Organizer is over it (the glass blurs it): its title bar always stays out of that strip
    const place = (x, y) => { const q = window.vosFloors?.strip?.() || {}, d = k => q.s === k ? q.d : 0, wd = w.offsetWidth || W;
      x = Math.min(Math.max(d("l") + 120 - wd, x), innerWidth - d("r") - 120); y = Math.min(Math.max(d("t") ? q.t : 8, y), innerHeight - (d("b") ? q.b : 0) - 48);
      w.style.left = x + "px"; w.style.top = y + "px"; setWinAt = { x, y }; window.vosFloors?.under?.(); };
    place(at.x, at.y);
    window.vosSetFit = () => { if (setWin !== w || !w.isConnected) return;
      const pr = w.parentElement?.id === "webpage-stack" && w.parentElement.getBoundingClientRect(); if (pr) { w.style.setProperty("--vos-sw-dx", -pr.left + "px"); w.style.setProperty("--vos-sw-dy", -pr.top + "px"); }   // (behind the windows: their area just moved)
      place(parseFloat(w.style.left), parseFloat(w.style.top)); };
    head?.addEventListener("pointerdown", ev => {                     // its title bar moves it
      if (ev.button !== 0 || ev.target.closest("button, a, input")) return;
      ev.preventDefault(); const r = w.getBoundingClientRect(), dx = ev.clientX - r.left, dy = ev.clientY - r.top, pid = ev.pointerId;
      try { head.setPointerCapture(pid); } catch (e) {}
      const mv = e => { if (e.pointerId === pid) place(e.clientX - dx, e.clientY - dy); };
      const up = e => { if (e.pointerId !== pid) return; head.removeEventListener("pointermove", mv); head.removeEventListener("pointerup", up); head.removeEventListener("pointercancel", up); };
      head.addEventListener("pointermove", mv); head.addEventListener("pointerup", up); head.addEventListener("pointercancel", up);
    });
    // 1.0.458: SIZED FROM ANY EDGE OR CORNER, as a window (the size is kept); and NOT ALWAYS ON TOP: a click on another
    // window, a page or the desktop puts it behind the windows; a click on it (or the Settings widget) brings it back
    const size = (wd, ht) => { wd = Math.max(380, Math.min(innerWidth - 16, wd)); ht = Math.max(260, Math.min(innerHeight - 16, ht));
      w.style.setProperty("--vos-sw-w", wd + "px"); w.style.setProperty("--vos-sw-h", ht + "px"); w.setAttribute("data-sized", ""); w.removeAttribute("data-big"); return [wd, ht]; };
    vstore.get("vosSetSize").then(v => { if (v && v.w && v.h && setWin === w) { size(v.w, v.h); place(parseFloat(w.style.left), parseFloat(w.style.top)); } });
    for (const k of ["n", "s", "e", "w", "ne", "nw", "se", "sw"]) {
      const g = document.createElement("div"); g.className = "vos-setwin-grip"; g.dataset.edge = k; w.append(g);
      g.addEventListener("pointerdown", ev => {
        if (ev.button !== 0) return; ev.preventDefault(); ev.stopPropagation();
        const r = w.getBoundingClientRect(), x0 = ev.clientX, y0 = ev.clientY, pid = ev.pointerId; try { g.setPointerCapture(pid); } catch (e) {}
        let last = [r.width, r.height];
        const mv = e => { if (e.pointerId !== pid) return; const dx = e.clientX - x0, dy = e.clientY - y0;
          const wd = r.width + (k.includes("e") ? dx : k.includes("w") ? -dx : 0), ht = r.height + (k.includes("s") ? dy : k.includes("n") ? -dy : 0);
          last = size(wd, ht);
          w.style.left = (k.includes("w") ? r.right - last[0] : r.left) + "px"; w.style.top = (k.includes("n") ? r.bottom - last[1] : r.top) + "px";
          setWinAt = { x: parseFloat(w.style.left), y: parseFloat(w.style.top) }; window.vosFloors?.under?.(); };
        const up = e => { if (e.pointerId !== pid) return; g.removeEventListener("pointermove", mv); g.removeEventListener("pointerup", up); g.removeEventListener("pointercancel", up); vstore.set("vosSetSize", { w: last[0], h: last[1] }); };
        g.addEventListener("pointermove", mv); g.addEventListener("pointerup", up); g.addEventListener("pointercancel", up);
      });
    }
    w.addEventListener("pointerdown", () => setFront(true), true);
    w.addEventListener("focusin", () => { if (!setMoving) setFront(true); });
    w.addEventListener("focusout", ev => {           // 1.0.492: behind only when the focus really went somewhere else (a control inside that redraws drops it to nowhere: not a click away)
      if (ev.relatedTarget && w.contains(ev.relatedTarget)) return;
      // 1.0.502: a hover (or a scroll) over a window makes its tab active and Vivaldi gives its page the focus - no click: Settings stays
      setTimeout(() => { const a = document.activeElement; if (Date.now() - (window.__vosHoverFocusAt || 0) < 900) return; if (setWin === w && a && a !== document.body && a !== document.documentElement && !w.contains(a)) setFront(false); }, 0);
    });
    for (const t of ["pointerdown", "mousedown", "click", "contextmenu", "wheel"]) w.addEventListener(t, ev => ev.stopPropagation());
    addEventListener("pointerdown", setWinOut, true);
    addEventListener("focusin", setWinFocusOut, true);   // 1.0.502: a click in a page (its focus, later than a hover's) - Settings goes behind
    addEventListener("keydown", setWinKey, true);
    w.animate([{ opacity: 0, transform: "scale(0.96)" }, { opacity: 1, transform: "none" }], { duration: 170, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" });
    setWin = w; setFrontAt = Date.now(); w.focus({ preventScroll: true });
  }
  window.vosSettings = () => {   // the tab bar's widget (1.0.458: behind the windows: to the front; put behind by this very click: it was in front - close)
    if (setWin && setWin.hasAttribute("data-back") && Date.now() - setBackAt > 400) { setFront(true); setWin.focus({ preventScroll: true }); setWin.animate([{ transform: "scale(0.985)" }, { transform: "none" }], { duration: 160 }); }
    else if (setWin) closeSettings(); else settingsWindow(); };
  function openSettings() {                        // Vivaldi's Settings
    if (lp && !lp.desktop) close(true, true); else if (lp) close();
    chrome.tabs.create({ url: "vivaldi://settings/" }, () => void chrome.runtime.lastError);
  }
  function wallpaperSettings() {                   // Vivaldi's Themes settings (the theme's Background is in its Editor)
    if (lp && !lp.desktop) close(true, true); else close();
    chrome.tabs.create({ url: "vivaldi://settings/themes/" }, () => void chrome.runtime.lastError);
  }

  /* 1.0.404 perf: a storm of bookmark events (an import, a sync, a folder of 500 moved) read the whole tree and built the grid
     once per bookmark: now one read runs at a time and every event while it runs makes ONE more after it - the last change is
     always shown, nothing is waited for when it is a single change; during an import nothing until it has ended (Chrome's advice) */
  let refreshing = false, refreshAgain = false, importing = false;
  function refreshSoon() {
    if (importing) return;
    if (refreshing && Date.now() - refreshing < 10000) { refreshAgain = true; return; }   // (never stuck: one that never ends lets the next one run after 10s)
    const mine = refreshing = Date.now();
    Promise.resolve().then(refresh).catch(() => {}).then(() => { if (refreshing !== mine) return; refreshing = false; if (refreshAgain) { refreshAgain = false; refreshSoon(); } });
  }
  for (const ev of ["onCreated", "onRemoved", "onChanged", "onMoved", "onChildrenReordered", "onImportEnded"])
    chrome.bookmarks[ev]?.addListener(ev === "onImportEnded" ? () => { importing = false; refreshSoon(); } : refreshSoon);
  try { chrome.bookmarks.onImportBegan?.addListener(() => { importing = true; setTimeout(() => { if (importing) { importing = false; refreshSoon(); } }, 60000); }); } catch (e) {}   // (an import that never says it ended: shown after a minute anyway)
  refresh();
  setTimeout(() => seedOnce(), 1500);
  vstore.get(WG_KEY).then(v => { if (Array.isArray(v)) { widgets = v.filter(w => WG[w?.k]); render(); } });   // (1.0.403: none shown - the ones put aside marked out of date)
  /* ---------------- updates: a newer Bento OS on GitHub ----------------
     Vivaldi does not let its interface run downloaded code, so an update is one
     line pasted into Terminal / PowerShell / Command Prompt: it downloads the
     newest release and installs it (the same line also puts the mod back after
     a Vivaldi update). This only checks, tells, and copies that line. */
  const UPD_KEY = "vosUpdateSkip";
  const isMac = /Mac/.test(navigator.platform || navigator.userAgent);
  /* 1.0.427: the public releases page shows only the two installers; what updates download (the one-file installers and their
     signatures) is on the beta repo, which has every release under the same version */
  const relUrl = tag => `https://github.com/AbdullahEgh/bento-os-beta/releases/download/v${tag}/`;
  const MANUAL_LINE = "(for /f \"delims=\" %Z in ('dir /b /o:d \"%USERPROFILE%\\Downloads\\BentoOS*Manual*.zip\"') do tar -xf \"%USERPROFILE%\\Downloads\\%Z\" -C \"%USERPROFILE%\\Documents\") & (for /d %D in (\"%LOCALAPPDATA%\\Vivaldi\\Application\\*.*.*.*\") do (copy /y \"%USERPROFILE%\\Documents\\BentoOS\\custom-vivaldi-os*.*\" \"%D\\resources\\vivaldi\\\" >nul & (if not exist \"%D\\resources\\vivaldi\\window.html.orig\" copy \"%D\\resources\\vivaldi\\window.html\" \"%D\\resources\\vivaldi\\window.html.orig\" >nul) & (findstr /v /l /x /c:\"</body>\" /c:\"</html>\" \"%D\\resources\\vivaldi\\window.html.orig\" & echo   ^<script src=\"custom-vivaldi-os.js\"^>^</script^>& echo ^</body^>& echo ^</html^>) > \"%D\\resources\\vivaldi\\window.html\" & echo Bento OS installed in %D)) & (if exist \"%LOCALAPPDATA%\\Vivaldi\\Application\\vivaldi.exe\" (start \"\" \"%LOCALAPPDATA%\\Vivaldi\\Application\\vivaldi.exe\") else (echo. & echo Bento OS was NOT installed: Vivaldi on this PC is installed for all users, in Program Files, and needs IT rights to change. Install Vivaldi again and choose Install per user, or ask IT.))";
  function updateLines(tag) {
    const R = relUrl(tag);
    return isMac
      ? [["Terminal", `curl -fsSL ${R}BentoOS-Mac.command -o /tmp/bento-os.command && bash /tmp/bento-os.command`]]
      : [["PowerShell", `irm ${R}BentoOS-Windows.cmd -OutFile $env:TEMP\\bento-os.cmd; & $env:TEMP\\bento-os.cmd`],
         ["Command Prompt", `curl -L -o "%USERPROFILE%\\Downloads\\BentoOS-Windows-Manual.zip" ${R}BentoOS-Windows-Manual.zip & ` + MANUAL_LINE]];
  }
  /* 1.0.474: CLAUDE FOR VIVALDI, MADE IN VIVALDI - for PCs whose company rules let no installer script run (AppLocker: "blocked by
     group policy"). Nothing is run: Vivaldi downloads Claude from Google's Chrome Web Store (checked the installers' way: Google's
     SHA-256 of it, and its key gives Claude's ID), adds Bento's tab group fix (vos-tabgroups.js, from this version's own release)
     and saves ONE file, "Claude for Vivaldi.zip", in Downloads. You unzip it and add the folder (Load Unpacked) - as allowed or not
     by your company's Vivaldi rules. Nothing of Anthropic's is in Bento OS: it is made on your PC, as the installers do. */
  const CLAUDE_ID = "fcoeoabgfenejglbffodgkkbkcdhcgfn", CLAUDE_ZIP = "Claude for Vivaldi.zip";
  const CLAUDE_SHIM = "1.0.563";   // 1.0.479: the Bento fix (mod/claude/vos-tabgroups.js) a current Claude for Vivaldi has (it says so when asked)
  // 1.0.501: Claude for Vivaldi tells Bento OS when Claude reads or uses a tab that is not in front (vos-tabgroups.js): a small
  // "Claude is reading: …" shows at the top of the window you are in, for 3.5 s. (window.vosClaudeReading.last: for QA)
  // 1.0.504: the AI popups' glow, as Settings > Claude / ChatGPT > Glow says (on unless turned off), in every window at once
  try { const glow = v => document.getElementById("browser")?.toggleAttribute("data-ai-noglow", v === false);
    chrome.storage.local.get("vosAiGlow", o => { void chrome.runtime.lastError; const go = () => document.getElementById("browser") ? glow(o?.vosAiGlow) : setTimeout(go, 500); go(); });
    chrome.storage.onChanged.addListener((ch, a) => { if (a === "local" && "vosAiGlow" in ch) glow(ch.vosAiGlow.newValue); }); } catch (e) {}
  window.vosClaudeReading = { last: null, show: r => claudeReadingPill(r) };   // (show: for QA)
  function claudeSays(r) {
    const name = r.title ? "\u201c" + r.title + "\u201d" : r.host || "this tab";
    switch (r.kind) {
      case "look": return "I'm looking at " + name;
      case "click": return "I'm clicking in " + name;
      case "type": return "I'm typing in " + name;
      case "scroll": return "I'm scrolling " + name;
      case "open": return "I'm opening " + (r.host || name);
      default: return "I'm reading " + name;
    }
  }
  function claudeReadingPill(r) {
    let p = document.getElementById("vos-claude-reading");
    if (!p) { p = document.createElement("div"); p.id = "vos-claude-reading"; p.setAttribute("role", "status"); (document.getElementById("browser") || document.body).append(p); }
    // 1.0.509: a chat bubble out of the widget's icon (its tail points at it), in the Claude popup's look (light / dark)
    // 1.0.511: in Claude's own words, for whatever it does to a tab (r.kind - from Claude for Vivaldi)
    p.replaceChildren(Object.assign(document.createElement("span"), { className: "vos-rd-text", textContent: claudeSays(r) }));
    p.dataset.look = window.vosClaudeChat?.look?.() || (document.getElementById("browser")?.classList.contains("theme-dark") ? "dark" : "light");
    // 1.0.503: it comes out of the Claude widget (the shown one): under it, or over it when the tab bar is at the bottom.
    // No widget shown: at the top of the window, as before.
    const sp = window.vosClaudeChat?.isOpen?.() ? null : window.vosClaudeChat?.spot?.(3500);   // 1.0.656: out of its widget in the Organizer (or on the desktop), where the chat opens (that open: the icon)
    const ic = sp?.el || [...document.querySelectorAll("#browser .vos-chain-vosclaude")].find(w => { const b = w.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < innerHeight; });
    document.querySelectorAll("#browser .vos-chain-vosclaude[data-vos-reading]").forEach(w => w !== ic && w.removeAttribute("data-vos-reading"));
    if (ic) {
      // 1.0.510: out of the icon on ANY side - the tab bar at the top: under it; at the bottom: over it; on the left / right:
      // beside it. Its tail always points at the icon (also when the bubble is kept inside the window at an edge)
      const b = sp?.b || ic.getBoundingClientRect(), o = sp?.c || b, br = document.getElementById("browser"), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
      const from = sp ? { right: "left", left: "right", above: "below", below: "above" }[sp.side] : br?.classList.contains("tabs-left") ? "left" : br?.classList.contains("tabs-right") ? "right"
        : br?.classList.contains("tabs-bottom") || cy > innerHeight / 2 ? "below" : "above";   // (from: where the icon is)
      p.setAttribute("data-from", from);
      p.style.setProperty("left", "0px", "important"); p.style.setProperty("top", "-999px", "important");
      p.style.setProperty("transform", "none", "important");
      const pw = p.offsetWidth, ph = p.offsetHeight, G = 10;
      let x, y;
      if (from === "above" || from === "below") { x = Math.max(8, Math.min(innerWidth - pw - 8, cx - pw / 2)); y = from === "below" ? o.top - ph - G : o.bottom + G; }
      else { y = Math.max(8, Math.min(innerHeight - ph - 8, cy - ph / 2)); x = from === "left" ? o.right + G : o.left - pw - G; }
      p.style.removeProperty("transform");
      p.style.setProperty("left", x + "px", "important"); p.style.setProperty("top", y + "px", "important");
      p.style.setProperty("--vos-rd-ox", Math.round(Math.max(14, Math.min(pw - 14, cx - x))) + "px");
      p.style.setProperty("--vos-rd-oy", Math.round(Math.max(12, Math.min(ph - 12, cy - y))) + "px");
      ic.setAttribute("data-vos-reading", "");
    } else { p.removeAttribute("data-from"); p.style.removeProperty("left"); p.style.removeProperty("top"); p.style.removeProperty("--vos-rd-ox"); p.style.removeProperty("--vos-rd-oy"); }
    if (!p.hasAttribute("data-on")) { void p.offsetWidth; p.setAttribute("data-on", ""); }   // (already out: only its words change)
    clearTimeout(p.__t); p.__t = setTimeout(() => { p.removeAttribute("data-on"); ic?.removeAttribute("data-vos-reading"); }, 3500);
  }
  try { chrome.runtime.onMessageExternal?.addListener((msg, sender, reply) => {
    if (sender?.id !== CLAUDE_ID) return;
    const r = msg?.__vosReading; if (!r || typeof r !== "object") return;
    const kind = ["read", "look", "click", "type", "scroll", "open"].includes(r.kind) ? r.kind : "read";
    window.vosClaudeReading.last = { tabId: r.tabId, title: String(r.title || "").slice(0, 120), host: String(r.host || ""), kind, at: Date.now() };
    if (document.hasFocus()) claudeReadingPill(window.vosClaudeReading.last);
  }); } catch (e) {}
  const GPT_ID = "hehggadaopoacecdllhhajmbjkdcmajg", GPT_STORE = "https://chromewebstore.google.com/detail/" + GPT_ID;   // 1.0.476: the ChatGPT extension (OpenAI's, from the Chrome Web Store)
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  async function unzip(u, want = () => true) {     // a zip's files: name -> bytes (stored or deflated; the central directory is the truth)
    const v = new DataView(u.buffer, u.byteOffset, u.byteLength), out = new Map(), dec = new TextDecoder();
    let e = u.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error("not a zip");
    let p = v.getUint32(e + 16, true); const n = v.getUint16(e + 10, true);
    for (let i = 0; i < n; i++) {
      if (v.getUint32(p, true) !== 0x02014b50) throw new Error("bad zip");
      const meth = v.getUint16(p + 10, true), csz = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
      const name = dec.decode(u.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
      if (name.endsWith("/") || !want(name)) continue;
      const d0 = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), raw = u.subarray(d0, d0 + csz);
      if (meth === 0) out.set(name, raw.slice());
      else if (meth === 8) out.set(name, new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()));
      else throw new Error("zip method " + meth);
    }
    return out;
  }
  function zipStore(files) {                       // name -> bytes, into one plain (stored) zip
    const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
    for (const [name, data] of files) {
      const nb = enc.encode(name), c = crc32(data), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(10, 0, true); h.setUint16(12, 0x5021, true);
      h.setUint32(14, c, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nb.length, true);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(14, 0x5021, true);
      ch.setUint32(16, c, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, nb.length, true); ch.setUint32(42, off, true);
      parts.push(h, nb, data); cen.push(ch, nb); off += 30 + nb.length + data.length;
    }
    const csz = cen.reduce((s, x) => s + x.byteLength, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.size, true); end.setUint16(10, files.size, true); end.setUint32(12, csz, true); end.setUint32(16, off, true);
    return new Blob([...parts, ...cen, end], { type: "application/zip" });
  }
  function crxFields(b, p, end) {                  // a CRX3 header (protobuf): its length-delimited fields [number, start, length]
    const o = [], vint = () => { let x = 0, s = 0, c; do { c = b[p++]; x += (c & 127) * 2 ** s; s += 7; } while (c & 128); return x; };
    while (p < end) { const t = vint(), w = t % 8; if (w === 2) { const l = vint(); o.push([Math.floor(t / 8), p, l]); p += l; } else if (w === 0) vint(); else throw new Error("not a CRX3 header"); }
    return o;
  }
  const extId = async bytes => [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)).slice(0, 16)].map(x => String.fromCharCode(97 + (x >> 4), 97 + (x & 15))).join("");
  const hex = async u => [...new Uint8Array(await crypto.subtle.digest("SHA-256", u))].map(x => x.toString(16).padStart(2, "0")).join("");
  const b64 = u => { let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
  // 1.0.479: the newest Claude on the Chrome Web Store (Google's update check only, no download); null when offline
  let claudeLatestP = null;
  function claudeLatest() {
    return claudeLatestP ||= (async () => { try {
      const pv = (navigator.userAgent.match(/Chrome\/([\d.]+)/) || [])[1] || "145.0.0.0";
      const x = await (await fetch(`https://clients2.google.com/service/update2/crx?response=updatecheck&acceptformat=crx3&prodversion=${pv}&x=id%3D${CLAUDE_ID}%26v%3D0.0.0%26uc`, { cache: "no-store" })).text();
      return (x.match(/<updatecheck[^>]*\sversion="([0-9.]+)"/) || [])[1] || null; } catch (e) { claudeLatestP = null; return null; } })();
  }
  // which Claude for Vivaldi is loaded: its Bento fix's version ({v}), or null (an older one answers nothing)
  // (asked up to 3 times: a sleeping extension can miss the first one while it starts)
  const claudePing1 = () => new Promise(res => { try { chrome.runtime.sendMessage(CLAUDE_ID, { __vosPing: 1 }, r => { void chrome.runtime.lastError; res(r?.v ? r : null); }); } catch (e) { res(null); } setTimeout(() => res(null), 3000); });
  const claudePing = async () => { for (let i = 0; i < 3; i++) { const r = await claudePing1(); if (r) return r; await new Promise(w => setTimeout(w, 1200)); } return null; };
  // 1.0.479: reload Claude for Vivaldi from its folder - it reloads itself when asked (turning it off and on does NOT load
  // new files, and Vivaldi keeps running its old service worker), then Bento turns it back on (Vivaldi leaves it off)
  function claudeReload(fixed) {
    if (!fixed) return claudeFix().then(r => { if (!r) claudeReload(true); });   // 1.0.639: (never onto a folder with a file missing: Vivaldi says "Failed to load extension" and drops it)
    try { chrome.runtime.sendMessage(CLAUDE_ID, { __vosReload: 1 }, () => void chrome.runtime.lastError); } catch (e) {}
    setTimeout(() => { try { chrome.management.setEnabled(CLAUDE_ID, true, () => void chrome.runtime.lastError); } catch (e) {} }, 1500);
  }
  async function claudeMake(say = () => {}, opt = {}) {
    const get = async (url, what) => { const r = await fetch(url, { cache: "no-store" }); if (!r.ok) throw new Error(what + ": " + r.status); return r; };
    say("Asking Google for the newest Claude…");
    const pv = (navigator.userAgent.match(/Chrome\/([\d.]+)/) || [])[1] || "145.0.0.0";
    const x = await (await get(`https://clients2.google.com/service/update2/crx?response=updatecheck&acceptformat=crx3&prodversion=${pv}&x=id%3D${CLAUDE_ID}%26v%3D0.0.0%26uc`, "Google")).text();
    const url = (x.match(/codebase="([^"]+)"/) || [])[1], sha = (x.match(/hash_sha256="([0-9a-f]+)"/) || [])[1], ver = (x.match(/<updatecheck[^>]*\sversion="([0-9.]+)"/) || [])[1];
    if (!/^https:\/\//.test(url || "") || !sha || !ver) throw new Error("Google sent no Claude download");
    say(`Downloading Claude ${ver}…`);
    const crx = new Uint8Array(await (await get(url, "Claude download")).arrayBuffer());
    if (await hex(crx) !== sha) throw new Error("the download does not match Google's fingerprint");
    const dv = new DataView(crx.buffer);
    if (String.fromCharCode(...crx.subarray(0, 4)) !== "Cr24" || dv.getUint32(4, true) !== 3) throw new Error("not a CRX3");
    const hl = dv.getUint32(8, true); let cid = "", key = null;
    for (const [n, s, l] of crxFields(crx, 12, 12 + hl)) {
      if (n === 10000) for (const [m, s2, l2] of crxFields(crx, s, s + l)) { if (m === 1) cid = [...crx.subarray(s2, s2 + l2)].map(b => String.fromCharCode(97 + (b >> 4), 97 + (b & 15))).join(""); }
      if (n === 2) for (const [m, s2, l2] of crxFields(crx, s, s + l)) { if (m === 1 && !key) { const k = crx.slice(s2, s2 + l2); if (await extId(k) === CLAUDE_ID) key = k; } }
    }
    if (cid !== CLAUDE_ID || !key) throw new Error("this download is not Claude");
    say("Adding Bento's fix…");
    const files = await unzip(crx.subarray(12 + hl), n => !n.startsWith("_metadata/"));
    // 1.0.488: Bento's fix from the NEWEST release (an older Bento OS on this PC made an older fix, and called it up to date)
    let tag = window.vosVersion; try { const lt = await latestTag(); if (lt && newer(lt, tag)) tag = lt; } catch (e) {}
    const rel = await unzip(new Uint8Array(await (await get(relUrl(tag) + "BentoOS-Windows.zip", "Bento OS release")).arrayBuffer()), n => n.endsWith("mod/claude/vos-tabgroups.js"));
    const shim = [...rel.values()][0]; if (!shim) throw new Error("Bento's fix is missing from the release");
    const dec = new TextDecoder(), enc = new TextEncoder(), txt = n => dec.decode(files.get(n)).replace(/^﻿/, "");
    const m = JSON.parse(txt("manifest.json"));
    m.key = m.key || b64(key); m.name = "Claude for Vivaldi"; delete m.update_url;   // (the same ID and sign-in; loaded from the folder, never swapped for the store one)
    if (m.externally_connectable && typeof m.externally_connectable === "object") { const ids = m.externally_connectable.ids = m.externally_connectable.ids || []; if (!ids.includes("mpognobbkildjkofajifpdfhcoklimli")) ids.push("mpognobbkildjkofajifpdfhcoklimli"); }
    for (const cs of m.content_scripts || []) if (Array.isArray(cs.js) && !cs.js.includes("vos-tabgroups.js")) cs.js.unshift("vos-tabgroups.js");   // 1.0.506: its pages' scripts too (quiet after an update)
    files.set("manifest.json", enc.encode(JSON.stringify(m, null, 2)));
    const sw = m.background?.service_worker?.replace(/^\//, ""); if (!sw || !files.has(sw)) throw new Error("this Claude version is not as expected");
    if (!txt(sw).includes("vos-tabgroups")) files.set(sw, enc.encode((m.background.type === "module" ? 'import "/vos-tabgroups.js";\n' : 'importScripts("/vos-tabgroups.js");\n') + txt(sw)));
    for (const n of [...files.keys()].filter(n => !n.includes("/") && /\.html$/i.test(n))) {
      let t = txt(n); if (t.includes("vos-tabgroups")) continue;
      t = /<head[^>]*>/i.test(t) ? t.replace(/(<head[^>]*>)/i, '$1\n    <script src="/vos-tabgroups.js"></script>') : '<script src="/vos-tabgroups.js"></script>\n' + t;
      files.set(n, enc.encode(t));
    }
    // 1.0.493: Claude lets a chat use only its group's tabs, and only the chat that MADE the group (another chat - another desktop -
    // gets its own tab alone). With "all tabs" on (the fix's ALL), its tab list is every open tab, new ones too, for every chat
    for (const n of [...files.keys()].filter(n => /\.js$/i.test(n))) {
      let t = txt(n); if (!t.includes("async getValidTabIds(") && !t.includes("async isTabInSameGroup(") && !t.includes("TabContext(") && !t.includes("isInClaudesGroup(") && !t.includes("get_sidepanel_host_info") && !t.includes('.title??"",')) continue;
      // 1.0.562: a chat that opens is told of one tab; its title now says how many are open, and where (vos-tabgroups.js __vosHow)
      t = t.replace(/return\{tabId:([\w$]+),title:([\w$]+\(([\w$]+)\.title\?\?"",\3\.url\?\?""\)),url:/, (m, a, b) => "return{tabId:" + a + ",title:(globalThis.__vosHow||String)(" + b + "," + a + "),url:");
      t = t.replace(/async getValidTabIds\((\w+)\)\{(?!if\(globalThis)/, m => m + "if(globalThis.__vosAll)try{return(await chrome.tabs.query({})).filter(x=>x.id!=null&&x.id>=0).map(x=>x.id)}catch(_){}")
           .replace(/async isTabInSameGroup\((\w+),(\w+)\)\{(?!if\(globalThis)/, m => m + "if(globalThis.__vosAll)return!0;")
           // 1.0.497: Work mode's tab group (session / MCP) = every open tab too (vos-tabgroups.js __vosAllCtx)
           .replace(/async getOrCreateSessionTabContext\((\w+),(\w+)\)\{(?!if\(globalThis)/, m => m + 'if(globalThis.__vosAllCtx)try{const _r=await globalThis.__vosAllCtx(this,"session");if(_r)return _r}catch(_){}')
           .replace(/async getOrCreateMcpTabContext\((\w+)\)\{(?!if\(globalThis)/, m => m + 'if(globalThis.__vosAllCtx)try{const _r=await globalThis.__vosAllCtx(this,"mcp");if(_r)return _r}catch(_){}')
           // 1.0.499: the claude.ai chat in the panel (cowork iframe): createIsolatedGroup's "only this tab" check is skipped with __vosAll
           .replace(/if\(1!==(\w+)\.memberTabs\.length\|\|([^;]*?)\)throw new Error\(`createIsolatedGroup/, (m, a, b) => "if(!globalThis.__vosAll&&(1!==" + a + ".memberTabs.length||" + b + "))throw new Error(`createIsolatedGroup")
           // 1.0.501: each tab in Claude's tab list also says its window, desktop, active, pinned, audible, asleep, last used
           .replace(/return\{id:([\w$]+),title:([\w$]+)\.title\|\|"Untitled",url:\2\.url\|\|""\}/, (m, a, b) => "return globalThis.__vosTab?globalThis.__vosTab(" + b + "," + a + "):{id:" + a + ",title:" + b + '.title||"Untitled",url:' + b + '.url||""}')
           .replace(/shared:([\w$]+)\.shared\}\)\)\}/, (m, a) => "shared:" + a + ".shared,...globalThis.__vosPick?.(" + a + ")}))}")
           // 1.0.503: "Share this tab?": with every tab in Claude's one group, no tab could be offered and claude.ai's Share click was dropped
           .replace(/(?<!__vosAll&&)(?<![\w.$])([\w$]+)\.isInClaudesGroup\(([\w$]+)\.id\)/g, (m, a, b) => "(!globalThis.__vosAll&&" + a + ".isInClaudesGroup(" + b + ".id))")
           .replace(/(async getSharedTabIds\((\w+)\)\{[^}]*?)(?<!__vosAll\?!1:)this\.isInClaudesGroup\((\w+)\)\.catch\(\(\)=>!0\)/, (m, a, b, c) => a + "(globalThis.__vosAll?!1:this.isInClaudesGroup(" + c + ").catch(()=>!0))")
           // 1.0.504: Claude pinned as an app (its chat page in a tab, ?vosApp=1): answered as its side panel
           .replace(/(get_sidepanel_host_info"===\w+\.type\)try\{const (\w+)=void 0===(\w+)\.tab)(?!\|\|)/, (m, a, b, c) => a + "||!!globalThis.__vosAppTab?.(" + c + ")")
           .replace(/if\(void 0!==(\w+)\.tab\|\|!(\w+)\(\1\.origin\)\)return void (\w+)\(\{ok:!1,error:"Action not allowed/, (m, a, b, c) => "if((void 0!==" + a + ".tab&&!globalThis.__vosAppTab?.(" + a + "))||!" + b + "(" + a + ".origin))return void " + c + '({ok:!1,error:"Action not allowed');
      files.set(n, enc.encode(t));
    }
    files.set("vos-tabgroups.js", shim);
    if (opt.write) {                                   // 1.0.520: straight into its folder (no zip, no Unzip Line)
      say("Saving Claude for Vivaldi…");
      const dir = await claudeWrite(files);
      vstore.set("vosClaudeMade", { ver, at: Date.now(), id: null, dir });
      return { ver, dir, files: files.size };
    }
    say("Saving Claude for Vivaldi.zip…");
    const zipped = zipStore(new Map([...files].map(([n, d]) => ["Claude for Vivaldi/" + n, d])));
    const href = URL.createObjectURL(zipped); setTimeout(() => URL.revokeObjectURL(href), 120000);
    const id = await new Promise(res => {
      if (!chrome.downloads?.download) return res(null);
      chrome.downloads.download({ url: href, filename: CLAUDE_ZIP, conflictAction: "overwrite", saveAs: false }, i => { void chrome.runtime.lastError; res(i ?? null); });
    });
    if (id == null) { const a = document.createElement("a"); a.href = href; a.download = CLAUDE_ZIP; document.body.appendChild(a); a.click(); a.remove(); }
    vstore.set("vosClaudeMade", { ver, at: Date.now(), id });
    return { ver, id, size: zipped.size, files: files.size };
  }
  window.vosClaudeMake = claudeMake;
  /* 1.0.520: VIVALDI WRITES CLAUDE FOR VIVALDI ITSELF, into the folder it is loaded from (Mac: ~/Library/Application Support/
     Claude for Vivaldi; Windows: %LOCALAPPDATA%\Claude for Vivaldi - the installer's and the Unzip Line's folder), with Vivaldi's
     own file writer (its Mail one: paths from the profile's Mail folder). Nothing is run, so company PCs that block scripts
     allow it. Files the last version had and this one hasn't are deleted. Then a reload loads it: one click, or none */
  const mailP = vivaldi?.mailPrivate;
  const mcall = (f, ...a) => new Promise((res, rej) => { try { const p = mailP[f](...a, x => { const e = chrome.runtime.lastError; e ? rej(new Error(e.message)) : res(x); }); if (p?.then) p.then(res, rej); } catch (e) { rej(e); } });
  async function claudeAt() {                          // where its folder is, for Vivaldi's file writer
    if (!mailP?.writeBufferToMessageFile) throw new Error("this Vivaldi can't save files");
    const probe = await mcall("getFileDirectory", "vos-claude").catch(() => null) || await mcall("createFileDirectory", "vos-claude");   // <profile>/Mail/vos-claude: where paths start
    const win = /\\/.test(probe), sp = x => x.split(/[\\/]+/).filter(Boolean), mail = sp(probe).slice(0, -1);
    const same = (a, b) => win ? a.toLowerCase() === b.toLowerCase() : a === b;
    let want = window.vosClaudeDir && !/^~|<you>/.test(window.vosClaudeDir) ? sp(window.vosClaudeDir) : null;
    if (!want) {                                                             // (not told: next to Vivaldi's own folder)
      const up = win ? 4 : 3; want = mail.slice(0, mail.length - up).concat("Claude for Vivaldi");
    }
    let c = 0; while (c < mail.length && c < want.length && same(mail[c], want[c])) c++;
    if (!c) throw new Error("Claude for Vivaldi's folder is on another drive");
    const base = Array(mail.length - c).fill("..").concat(want.slice(c)), at = n => { const p = n.split("/"), name = p.pop(); return [base.concat(p), name]; };
    return { win, want, base, dir: (win ? "" : "/") + want.join(win ? "\\" : "/"), has: n => mcall("messageFileExists", ...at(n)).catch(() => false), put: (n, d) => mcall("writeBufferToMessageFile", ...at(n), d.slice().buffer) };
  }
  /* 1.0.639: ITS FOLDER IS ALWAYS WHOLE. The manifest names the other files, so it is written last, and only once each of them is
     there: stopped half-way (Vivaldi closed, a file refused), the version before it still loads */
  let claudeSaving = false;
  async function claudeWrite(files) {
    const { win, want, base, has, put } = await claudeAt(), M = "manifest.json";
    claudeSaving = true;
    try {
      const L = [...files.keys()].filter(n => n !== M).sort((a, b) => b.includes("/") - a.includes("/"));
      for (const n of L) await put(n, files.get(n));
      if (L.length && await has(L[L.length - 1])) for (const n of L) if (!await has(n)) { await put(n, files.get(n)); if (!await has(n)) throw new Error("could not save " + n); }
      if (files.has(M)) await put(M, files.get(M));
    } finally { claudeSaving = false; }
    // files the last version had and this one hasn't: deleted at a LATER start (the running Claude may still load them)
    const old = (await vstore.get("vosClaudeFiles")) || [], gone = (await vstore.get("vosClaudeGone")) || { at: 0, list: [] };
    if (gone.at && gone.at < performance.timeOrigin) {
      for (const n of gone.list) if (!files.has(n)) { const parts = n.split("/"), name = parts.pop(); try { await mcall("deleteMessageFile", base.concat(parts), name); } catch (e) {} }
      gone.list = [];
    }
    await vstore.set("vosClaudeGone", { at: Date.now(), list: [...new Set(gone.list.concat(old.filter(n => !files.has(n))))] });
    await vstore.set("vosClaudeFiles", [...files.keys()]);
    return (win ? "" : "/") + want.join(win ? "\\" : "/");
  }
  window.vosClaudeWrite = claudeWrite;
  // the files its manifest names that are not there ([]: whole; null: no folder, or no way to look)
  async function claudeMissing() {
    try {
      const { win, dir, has } = await claudeAt(), t = await mcall("readFileToText", dir + (win ? "\\" : "/") + "manifest.json"); if (!t) return null;
      let m; try { m = JSON.parse(t.replace(/^\uFEFF/, "")); } catch (e) { return ["manifest.json"]; }
      if (!await has("manifest.json")) return null;
      const L = new Set([m.background?.service_worker, m.side_panel?.default_path, m.options_page, ...(m.content_scripts || []).flatMap(c => [...(c.js || []), ...(c.css || [])])].filter(Boolean).map(n => n.replace(/^\//, "").split(/[?#]/)[0])), out = [];
      for (const n of L) if (!await has(n)) out.push(n);
      return out;
    } catch (e) { return null; }
  }
  window.vosClaudeMissing = claudeMissing;
  /* a folder with a file missing is made again, once a run. true: it was broken (made whole and loaded, or at the next start) */
  let claudeFixP = null, claudeFixN = 0;
  function claudeFix() {
    return claudeFixP ||= (async () => {
      if (claudeSaving || claudeFixN > 2 || !(await claudeMissing())?.length) return false;
      await new Promise(r => setTimeout(r, window.vosClaudeFixWait ?? 20000));                       // (the installer may be writing it just now)
      const gone = await claudeMissing(); if (claudeSaving || !gone?.length) return false;
      console.warn("Bento OS: Claude for Vivaldi misses " + gone.join(", "));
      try {
        await window.vosClaudeMake(() => {}, { write: true });
        const x = await new Promise(r => chrome.management.get(CLAUDE_ID, e => { void chrome.runtime.lastError; r(e || null); }));
        if (x) claudeReload(true); else updateNotice(null, "Claude for Vivaldi is repaired", "Restart Vivaldi to load it.");
      } catch (e) { claudeFixN++; setTimeout(() => (claudeFixP = null)); console.warn("Bento OS: Claude for Vivaldi repair", e?.message || e); }   // (no internet: tried again, 3 times at most)
      return true;
    })().then(r => { if (!r) claudeFixP = null; return r; }, () => { claudeFixP = null; return false; });
  }
  window.vosClaudeFix = claudeFix;
  /* 1.0.521: BENTO OS STAYS THROUGH A VIVALDI UPDATE (Windows). Vivaldi installs an update into a new version folder next to
     the running one (Application\<version>) and uses it at the next start - without Bento OS in it, so Bento OS was gone after
     the restart (PCs that can't run the installer had no way back but the Command Prompt line). While the old Vivaldi still
     runs, Bento OS finds that new folder (checked every 10 minutes), copies its own files in and adds them to the new
     window.html - the same as the installer does - so the restart opens Vivaldi with Bento OS. Nothing is run. Its own
     window.html first saved as window.html.orig (the installer's uninstall puts it back). Mac: the background updater does it */
  const verKey = v => v.split(".").map(n => n.padStart(6, "0")).join(".");
  async function keepBento(appDir) {
    if (!mailP?.getFilePaths) return { done: 0, why: "no file access" };
    const probe = await mcall("getFileDirectory", "vos-claude").catch(() => null) || await mcall("createFileDirectory", "vos-claude");
    const win = /\\/.test(probe), sep = win ? "\\" : "/", sp = x => x.split(/[\\/]+/).filter(Boolean), mail = sp(probe).slice(0, -1);
    if (!appDir) {
      if (!win) return { done: 0, why: "mac" };
      const ud = mail.slice(0, -2);                                            // <...>\Vivaldi\User Data
      const ap = await mcall("readFileToText", ud.concat("VivaldiOS", "app.path").join(sep)).catch(() => "");
      appDir = (ap || "").trim() || mail.slice(0, -3).concat("Application").join(sep);
    }
    const all = await mcall("getFilePaths", appDir).catch(() => []);
    const re = /[\\/](\d+(?:\.\d+)+)[\\/][Rr]esources[\\/]vivaldi[\\/]window\.html$/, vers = [];
    for (const f of all || []) { const m = String(f).match(re); if (m) vers.push({ v: m[1], page: String(f) }); }
    if (!vers.length) return { done: 0, why: "no Vivaldi folders" };
    const withB = [];                                                        // (Bento OS in it: any custom- script - the all-in-one install has one)
    for (const x of vers) { x.html = await mcall("readFileToText", x.page).catch(() => ""); x.has = /src="custom-[^"]+\.js"/.test(x.html || ""); if (x.has) withB.push(x.v); }
    const top = withB.sort((a, b) => verKey(b) < verKey(a) ? -1 : 1)[0] || "0";
    const todo = vers.filter(x => !x.has && x.html && verKey(x.v) > verKey(top));
    if (!todo.length) return { done: 0, why: "nothing new", top };
    // Bento OS's files, as this Vivaldi has them now (live updates included)
    const names = [...document.querySelectorAll('script[src^="custom-"]')].map(s => s.getAttribute("src"));
    if (!names.length) return { done: 0, why: "this Vivaldi has no Bento OS" };
    const files = new Map();
    for (const n of names.concat("custom-vivaldi-os-page-look.js", "custom-launchpad-seed.js")) {
      if (files.has(n)) continue;
      try { const r = await fetch(n + "?t=" + Date.now(), { cache: "no-store" }); if (r.ok) files.set(n, new Uint8Array(await r.arrayBuffer())); } catch (e) {}
    }
    if (names.some(n => !files.get(n)?.length)) return { done: 0, why: "a file of Bento OS could not be read" };
    const enc = new TextEncoder(); let done = 0;
    for (const x of todo) {
      const dir = sp(x.page).slice(0, -1);
      let c = 0; while (c < mail.length && c < dir.length && (win ? mail[c].toLowerCase() === dir[c].toLowerCase() : mail[c] === dir[c])) c++;
      if (!c) continue;
      const base = Array(mail.length - c).fill("..").concat(dir.slice(c));
      for (const [n, d] of files) await mcall("writeBufferToMessageFile", base, n, d.slice().buffer);
      if (!(await mcall("messageFileExists", base, "window.html.orig").catch(() => false))) await mcall("writeBufferToMessageFile", base, "window.html.orig", enc.encode(x.html).buffer);
      let html = x.html.replace(/[ \t]*<script src="custom-[^"]*"><\/script>\r?\n?/g, "");
      const tags = names.map(n => `  <script src="${n}"></script>\n`).join("");
      html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, tags + "</body>") : html + "\n" + tags;
      await mcall("writeBufferToMessageFile", base, "window.html", enc.encode(html).buffer);   // (last: a stop half-way leaves Vivaldi's own)
      console.info("Bento OS: put into Vivaldi " + x.v + " (its update)"); done++;
    }
    return { done, vers: todo.map(x => x.v) };
  }
  window.vosKeepBento = keepBento;
  if (!/Mac/i.test(navigator.platform)) {                         // (a live update: the old copy's timer stops)
    const kb = () => window.vosKeepBento === keepBento ? keepBento().catch(() => {}) : clearInterval(kbTm);
    setTimeout(kb, 60000); const kbTm = setInterval(kb, 600000);
  }
  /* 1.0.520: UPDATE CLAUDE FOR VIVALDI IN PLACE - make the newest, write it over the loaded folder, reload, and check the
     loaded one is the new one. { ok, ver } / { ok: false, why } (why "elsewhere": it is loaded from another folder) */
  async function claudeUpdateNow(say = () => {}, opt = {}) {
    const r = await claudeMake(say, { write: true });
    // a live reload where Vivaldi allows it; where it doesn't (it can keep the old files), the next start loads the new ones
    const get = () => new Promise(res => chrome.management.get(CLAUDE_ID, e => { void chrome.runtime.lastError; res(e || null); }));
    const runs = async () => { const p = await claudePing(); return !!p && !newer(CLAUDE_SHIM, p.v); };
    // 1.0.564: done only when Bento's fix in the LOADED one is current too (the same Claude with a newer fix was called updated, and the old one kept running)
    const x0 = await get(); if (x0?.version === r.ver && !opt.reload && await runs()) return { ok: true, ver: r.ver, dir: r.dir, at: "now" };
    if (opt.quiet) return { ok: true, ver: r.ver, dir: r.dir, at: "start" };
    say("Reloading Claude…"); claudeReload();
    for (let i = 0; i < 8; i++) {
      await new Promise(w => setTimeout(w, 1000));
      const x = await get();
      if (x && x.enabled && x.version === r.ver && await runs()) return { ok: true, ver: r.ver, dir: r.dir, at: "now" };
    }
    await new Promise(res => chrome.management.setEnabled(CLAUDE_ID, true, () => { void chrome.runtime.lastError; res(); }));   // (never left off)
    return { ok: true, ver: r.ver, dir: r.dir, at: "start" };
  }
  window.vosClaudeUpdateNow = claudeUpdateNow;
  // 1.0.474: the small top-right button of a Settings card (Update, Claude): the lines to copy, shown on a click
  function manualButton(c, cap, lines, el, tap) {    // (el, tap: the Settings page's own helpers)
    c.classList.add("lp-set-updcard");
    const man = el("button", "lp-set-manual"); man.type = "button"; man.title = "Install or update by hand"; man.setAttribute("aria-label", "Install or update by hand");
    man.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M7.5 10l2.5 2.2-2.5 2.2M12.5 15h4"/></svg>';
    const row = el("div", "lp-set-copyrow"); row.hidden = true;
    const fill = () => {
      row.textContent = ""; row.append(el("p", "lp-set-copycap", cap));
      for (const [where, text] of lines()) {
        const cb = el("button", "lp-set-btn", where); cb.type = "button";
        tap(cb, async () => {
          try { await navigator.clipboard.writeText(text); } catch (e) { const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); }
          cb.textContent = "Copied ✓"; setTimeout(() => (cb.textContent = where), 1800);
        });
        row.append(cb);
      }
    };
    tap(man, () => { if (row.hidden) fill(); row.hidden = !row.hidden; man.toggleAttribute("data-on", !row.hidden); });
    c.append(man, row);
    return row;
  }
  const newer = (a, b) => {                        // is version a newer than b?
    const x = String(a).replace(/^v/, "").split(".").map(Number), y = String(b).split(".").map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); }
    return false;
  };
  /* the latest release's version: where GitHub's "latest release" link points
     (…/tag/v1.2.3) - tiny and always current; GitHub's release API is the fallback.
     "" when GitHub can't be reached */
  /* 1.0.394: ALWAYS THE NEWEST - GitHub's "latest" link and its release list asked together, the highest version of all taken
     (either can be a few minutes stale right after a release) */
  /* 1.0.433: UPDATE OPTIONS - Automatic Updates (on unless turned off) and Beta Updates. Kept in Vivaldi's own Preferences
     (a free-form list of Vivaldi's), because the background updater (installer/auto-update-*) reads them from there */
  const UPD_PREF = "vivaldi.context_dialogs.seen", BETA_REPO = "AbdullahEgh/bento-os-beta";
  async function updOpts() {
    const d = (await pref(UPD_PREF)) || {};
    return { auto: d["bento-os-auto-update"] !== false, beta: d["bento-os-beta"] === true };
  }
  async function setUpdOpt(k, v) {
    const d = { ...((await pref(UPD_PREF)) || {}) }; d[k] = !!v;
    return prefPut(UPD_PREF, d);
  }
  // 1.0.463: Bento OS's look (its own Light / Dark, or the Mac's when it follows it) noted in Vivaldi's Preferences as
  // bento-os-dark: Vivaldi's Bento OS icon (Dock, Finder) follows it - read outside Vivaldi (installer/auto-update-mac.sh)
  let lookNoted = null, lookNoteT = 0;
  const noteLook = async () => {
    let d; try { d = await isDarkNow(); } catch (e) { return; }
    if (typeof d !== "boolean" || d === lookNoted) return;
    lookNoted = d;
    if (((await pref(UPD_PREF)) || {})["bento-os-dark"] !== d) await setUpdOpt("bento-os-dark", d);
  };
  setTimeout(noteLook, 4000);
  (function watchLook() {
    const b = document.getElementById("browser"); if (!b) return setTimeout(watchLook, 1000);
    new MutationObserver(() => { clearTimeout(lookNoteT); lookNoteT = setTimeout(noteLook, 900); }).observe(b, { attributes: true, attributeFilter: ["class"] });
  })();
  /* 1.0.627: A BETA UPDATE IS ORANGE (a public one blue): its release says "beta" in its name; not known (GitHub's list not
     answering): a beta where updates come from the beta channel */
  const relBeta = new Map(); let chanBeta = false;
  const chanRepo = async () => { const r = (await updOpts()).beta ? BETA_REPO : window.vosRepo; chanBeta = r === BETA_REPO; return r; };
  const isBetaTag = t => !!t && (relBeta.has(t) ? relBeta.get(t) : chanBeta);
  async function latestTag(repo) {
    repo = repo || (await chanRepo());
    const got = [];
    await Promise.all([
      fetch(`https://github.com/${repo}/releases/latest?t=${Date.now()}`, { method: "HEAD", cache: "no-store" })
        .then(r => { const t = (/\/tag\/v?([\d.]+)/.exec(r.url) || [])[1]; if (t) got.push(t); }).catch(() => {}),
      fetch(`https://api.github.com/repos/${repo}/releases?per_page=10&t=${Date.now()}`, { cache: "no-store" })
        .then(r => r.ok ? r.json() : []).then(l => { for (const x of Array.isArray(l) ? l : []) if (!x.draft && !x.prerelease) { const t = String(x.tag_name || "").replace(/^v/, ""); if (/^[\d.]+$/.test(t)) { got.push(t); relBeta.set(t, /beta/i.test(x.name || "")); } } }).catch(() => {})
    ]);
    return got.reduce((m, t) => (!m || newer(t, m) ? t : m), "");
  }
  const autoSeen = {};                                              // (a newer version first seen at: Automatic Updates' grace time)
  async function checkUpdate(manual) {
    if (!window.vosRepo || !window.vosVersion) return;
    try {
      lastCheck = Date.now();
      let tag = await latestTag();                                    // 1.0.394: always asked (the first one found no longer sticks)
      if (tagFor && (!tag || newer(tagFor, tag))) tag = tagFor;       // (GitHub a moment stale: the newer one already seen)
      if (!tag) { if (manual) updateNotice(null, "Couldn't reach GitHub", "Try again later."); return; }
      if (tag && newer(tag, window.vosVersion)) {
        if (!manual && (await updOpts()).auto) {                      // 1.0.433: it comes by itself (installer/auto-update-*)
          const t0 = autoSeen[tag] || (autoSeen[tag] = Date.now());
          if (Date.now() - t0 < 15 * 60 * 1000) { setTimeout(() => checkUpdate(false), 16 * 60 * 1000 - (Date.now() - t0)); return; }
        }
        updTag(tag);                                                  // the tag at the left of the tab bar stays
        if (!manual && (await vstore.get(UPD_KEY)) === tag) return;   // "Later" for this version
        updateNotice(tag);
      } else if (manual) updateNotice(null, "Bento OS is up to date", "Version " + window.vosVersion);
    } catch (e) { if (manual) updateNotice(null, "Couldn't reach GitHub", "Try again later."); }
  }
  /* Mac: the Vivaldi OS Updater app (set up by the installer) takes vivaldios://update:
     it asks, then runs the update line in Terminal. The link carries nothing else. */
  // 1.0.451: Windows too, once its installer set up the vivaldios: link (window.vosWinUpdater): the same checked updater
  // as Automatic Updates runs at once, with no window - and its old way (the installer, downloaded) stays as the fallback
  window.__vosMacUpdate = (...a) => macUpdate(...a);                // (QA: the notice's progress, with the link stubbed)
  function macUpdate(b, msg, tag, what = "Bento OS") {
    chrome.tabs.query({ active: true, lastFocusedWindow: true }, tabs => {
      const t = tabs?.[0];
      const go = () => void chrome.runtime.lastError;
      if (t) chrome.tabs.update(t.id, { url: "vivaldios://update" }, go);
      else chrome.tabs.create({ url: "vivaldios://update", active: true }, go);
      // 1.0.434: no question and no Terminal - Vivaldi OS Updater installs it in the background, and What's New says when it is in
      const n = msg.closest(".vos-upd"), h = n?.querySelector(".vos-upd-title");
      if (tag) n?.toggleAttribute("data-beta", isBetaTag(tag));   // 1.0.650: a beta says so while it goes in
      if (h) h.textContent = "Updating " + what;
      msg.textContent = isMac ? "Downloading…" : "In the background - your tabs stay open. (First time: Vivaldi asks to open the link - Always allow, Open.)";
      n?.querySelector(".vos-upd-btns")?.remove();
      if (n && !n.querySelector(".vos-upd-prog")) { const pr = document.createElement("div"); pr.className = "vos-upd-prog"; pr.appendChild(document.createElement("i")); n.appendChild(pr); }
      const was = window.vosVersion, t0 = Date.now();
      // 1.0.484 (Mac): LIVE - the installer writes each step (vos-update.json, next to Bento OS's files in Vivaldi): the line
      // says what it is doing, the bar is how far it is. Before the installer starts (download, signature check) the bar
      // moves by the time that usually takes
      let seen = false, asking = false;
      // 1.0.651: macOS said no (App Management): the installer keeps the download, opens that setting and goes on by itself once
      // it is on. It cannot write into Vivaldi yet, so it says so in Bento OS's own style folder (--vos-update-wait: when)
      const waits = () => new Promise(done => {
        const l = document.querySelector('link[href*="css-mods"]'); if (!l) return done(false);
        const f = document.createElement("iframe"); f.style.cssText = "position:fixed!important;width:0!important;height:0!important;border:0!important;visibility:hidden!important;pointer-events:none!important";   // (its own tiny page: the window's look is not touched)
        const end = v => { if (!f.isConnected) return; f.remove(); done(v); };
        document.body.appendChild(f); setTimeout(() => end(false), 4000);
        try {
          const D = f.contentDocument, c = D.createElement("link"); c.rel = "stylesheet"; c.href = l.href;
          c.onload = () => { try { const w = +f.contentWindow.getComputedStyle(D.documentElement).getPropertyValue("--vos-update-wait"); end(w > 0 && Date.now() / 1000 - w < 20); } catch (e) { end(false); } };
          c.onerror = () => end(false); D.head.appendChild(c);
        } catch (e) { end(false); }
      });
      const openAM = () => chrome.tabs.create({ url: "x-apple.systempreferences:com.apple.preference.security?Privacy_AppBundles", active: true }, () => void chrome.runtime.lastError);
      const row1 = () => { n.querySelector(".vos-upd-btns")?.remove(); const r = document.createElement("div"); r.className = "vos-upd-btns"; return r; };
      const mk1 = (row, label, fn, main) => { const x = document.createElement("button"); x.type = "button"; x.className = "vos-upd-btn" + (main ? " vos-upd-main" : ""); x.textContent = label; x.addEventListener("click", ev => { ev.stopPropagation(); fn(x); }); row.appendChild(x); };
      const ask = on => {
        if (on === asking) return; asking = on;
        if (on) { if (h) { h.textContent = "Allow the update"; h.removeAttribute("data-pct"); } msg.textContent = "It is downloaded and waiting. In App Management, turn on Vivaldi OS Updater: the update then goes in by itself. Already on? Turn it off and on."; const r = row1(); mk1(r, "Open App Management", openAM, true); n.appendChild(r); }
        else { n.querySelector(".vos-upd-btns")?.remove(); if (h) h.textContent = "Updating " + what; msg.textContent = "Installing…"; setTimeout(stuck, 45000); }
      };
      if (n) {                                                         // 1.0.523: Windows too (its installer writes the same steps)
        const bar = n.querySelector(".vos-upd-prog"), fill = bar?.querySelector("i"); bar?.setAttribute("data-real", "");
        // 1.0.523: A REAL PERCENTAGE - the number beside the title, and a bar that keeps moving between the installer's steps
        // (slowly, never past the next step) instead of standing still, then jumps to each step as it is written
        let shown = 0, goal = 0;
        const draw = () => { if (fill) fill.style.setProperty("width", Math.max(3, shown) + "%", "important"); if (h && !asking) h.setAttribute("data-pct", Math.round(shown) + "%"); };
        const put = (pc, text) => { goal = Math.max(goal, Math.min(100, pc)); if (shown < goal) shown = goal; draw(); if (text && msg.textContent !== text) msg.textContent = text; };
        const creep = setInterval(() => { if (!n.isConnected) return clearInterval(creep); if (asking) return; const cap = goal >= 100 ? 100 : Math.min(99, goal + 9); if (shown < cap) { shown = Math.min(cap, shown + 0.35); draw(); } }, 250);
        const tick = async () => {
          if (!n.isConnected || window.vosVersion !== was) return;
          let st = null; try { st = await (await fetch("vos-update.json?t=" + Date.now(), { cache: "no-store" })).json(); } catch (e) {}
          if (st && st.t * 1000 >= t0 - 3000) {
            seen = true; ask(false);
            if (st.p < 0) { clearInterval(creep); if (h) { h.textContent = "Update stopped"; h.removeAttribute("data-pct"); } goal = shown = 100; draw(); h?.removeAttribute("data-pct"); msg.textContent = st.s; bar?.setAttribute("data-bad", ""); return; }
            put(st.p, st.s === "Done" ? "Done" : st.s + "…");
            if (st.p >= 85) window.__vosLive?.check?.();                // the new version takes over now
            if (st.p >= 100 && !n.__cr) { n.__cr = 1; claudeAutoReload(); }   // 1.0.484: a newer Claude for Vivaldi loads now (once)
            if (st.p >= 100 && !newer(st.v, was)) { if (h) h.textContent = what + " is up to date"; msg.textContent = what === "Bento OS" ? "Version " + was : "Claude reloads by itself."; setTimeout(() => n.isConnected && n.remove(), 4000); return; }
          } else if (isMac && Date.now() - t0 > 2500 && await waits()) { if (!n.isConnected) return; ask(true); }
          else if (asking) ask(false);
          else { const s = (Date.now() - t0) / 1000; put(28 * (1 - Math.exp(-s / 6)), s < 2 ? "Downloading…" : msg.textContent === "Installing…" ? null : "Checking the signature…"); }
          setTimeout(tick, asking ? 1500 : 500);
        };
        tick();
      }
      // 1.0.448: no Terminal window any more - if it never started, macOS stopped Vivaldi OS Updater (App Management,
      // allowed once): said here, with the button to that setting
      function stuck() {
        if (!n?.isConnected || window.vosVersion !== was || seen || asking) return;
        const row = row1(), mk = (label, fn, main) => mk1(row, label, fn, main);
        n.querySelector(".vos-upd-prog")?.remove();
        if (!isMac) {
          if (h) h.textContent = "Not in yet";
          msg.textContent = "If Vivaldi asked whether to open the link, allow it and press Update again. Or download the installer and run it.";
          mk("Update", x => macUpdate(x, msg, tag), true); mk("Download Installer", x => winUpdate(x, msg, tag));
          n.appendChild(row); return;
        }
        if (h) h.textContent = "One step: allow Vivaldi OS Updater";
        msg.textContent = "In App Management, turn on Vivaldi OS Updater (already on? Turn it off and on), then press Update.";
        mk("Open App Management", openAM, true);
        mk("Update", x => macUpdate(x, msg, tag));
        n.appendChild(row);
      }
      setTimeout(stuck, 75000);
    });
  }
  /* RELEASE SIGNATURE: Update Now installs only a release signed with Bento OS's release key
     (an SSH signature, "ssh-keygen -Y sign", made on the publishing Mac) - a file swapped on
     GitHub, or a hijacked account, cannot get an update in */
  const SIGN_KEY = "AAAAC3NzaC1lZDI1NTE5AAAAIJJewhzxQTTIQOK45iTV0OoL3VTClELYcOCLU9GvmG3a", SIGN_NS = "vivaldi-os-release";
  async function signedOk(data, armored) {
    try {
      const b64 = (s => Uint8Array.from(atob(s), c => c.charCodeAt(0)));
      const rd = buf => { let o = 0; return { u32() { if (o + 4 > buf.length) throw 0; const v = new DataView(buf.buffer, buf.byteOffset + o, 4).getUint32(0); o += 4; return v; },
        str() { const n = this.u32(); if (o + n > buf.length) throw 0; const v = buf.subarray(o, o + n); o += n; return v; }, at: () => o, skip(n) { o += n; } }; };
      const txt = a => new TextDecoder().decode(a), te = s => new TextEncoder().encode(s);
      const blob = b64(String(armored).replace(/-----[^-]+-----/g, "").replace(/\s+/g, ""));
      if (txt(blob.subarray(0, 6)) !== "SSHSIG") return false;
      const r = rd(blob); r.skip(6);
      if (r.u32() !== 1) return false;
      const pub = r.str(), ns = r.str(), reserved = r.str(), hash = r.str(), sig = r.str();
      const want = b64(SIGN_KEY);
      if (pub.length !== want.length || pub.some((x, i) => x !== want[i])) return false;   // our key, nobody else's
      if (txt(ns) !== SIGN_NS || !/^sha(256|512)$/.test(txt(hash))) return false;
      const rs = rd(sig); if (txt(rs.str()) !== "ssh-ed25519") return false;
      const raw = rs.str();
      const rp = rd(pub); rp.str(); const key32 = rp.str();
      const digest = new Uint8Array(await crypto.subtle.digest(txt(hash) === "sha512" ? "SHA-512" : "SHA-256", data));
      const pack = a => { const out = new Uint8Array(4 + a.length); new DataView(out.buffer).setUint32(0, a.length); out.set(a, 4); return out; };
      const parts = [te("SSHSIG"), pack(ns), pack(reserved), pack(hash), pack(digest)];
      const signed = new Uint8Array(parts.reduce((n, a) => n + a.length, 0));
      parts.reduce((o, a) => (signed.set(a, o), o + a.length), 0);
      const k = await crypto.subtle.importKey("raw", key32, { name: "Ed25519" }, false, ["verify"]);
      return await crypto.subtle.verify({ name: "Ed25519" }, k, raw, signed);
    } catch (e) { return false; }
  }
  /* Windows: the one-file installer, checked against its signature, then saved and opened (SmartScreen may ask once) */
  async function winUpdate(b, msg, tag) {
    b.textContent = "Checking…"; b.disabled = true;
    const fail = text => { b.textContent = "Update Now"; b.disabled = false; msg.textContent = text; };
    const t = await latestTag(); if (t && (!tag || newer(t, tag))) { tag = t; updTag(t); const h = b.closest(".vos-upd")?.querySelector(".vos-upd-title"); if (h) h.textContent = `Bento OS ${t} is available`; b.closest(".vos-upd")?.toggleAttribute("data-beta", isBetaTag(t)); }   // 1.0.394: the newest at this moment
    b.textContent = "Downloading…";
    let data, sig;
    try {
      const base = relUrl(tag);
      const get = (u, f) => fetch(u + f + "?t=" + Date.now(), { cache: "no-store", credentials: "omit" });
      const [r1, r2] = await Promise.all([get(base, "BentoOS-Windows.cmd"), get(base, "BentoOS-Windows.cmd.sig")]);
      if (!r1.ok || !r2.ok) return fail("The download didn't work. Try again later.");
      data = new Uint8Array(await r1.arrayBuffer()); sig = await r2.text();
    } catch (e) { return fail("The download didn't work. Try again later."); }
    if (!(await signedOk(data, sig))) return fail("Not installed: this update is not signed by Bento OS.");
    const url = URL.createObjectURL(new Blob([data], { type: "application/octet-stream" }));
    chrome.downloads.download({ url, filename: "BentoOS-Update.cmd", conflictAction: "overwrite", saveAs: false }, id => {
      if (chrome.runtime.lastError || !id) { URL.revokeObjectURL(url); return fail("The download didn't start. Use Copy for PowerShell instead."); }
      const on = d => {
        if (d.id !== id || !d.state) return;
        if (d.state.current === "complete") {
          chrome.downloads.onChanged.removeListener(on); URL.revokeObjectURL(url);
          b.textContent = "Opening…";
          try { chrome.downloads.open(id); msg.textContent = "The installer is starting: press Install Bento OS in its window."; }
          catch (e) { chrome.downloads.show?.(id); msg.textContent = "Double-click BentoOS-Update.cmd (shown in its folder) to update."; }
        } else if (d.state.current === "interrupted") { chrome.downloads.onChanged.removeListener(on); URL.revokeObjectURL(url); fail("The download was stopped. Use Copy for PowerShell instead."); }
      };
      chrome.downloads.onChanged.addListener(on);
    });
  }
  try { Object.defineProperty(window, "__vosSignedOk", { configurable: true, value: signedOk }); } catch (e) {}
  let updEl = null;
  /* 1.0.434: NOTIFICATIONS - at the top centre, in the row of the window buttons; an X on hover closes them (as the
     Desktops panel's), no OK / Later buttons */
  function noteTop(n) {                              // 1.0.435: under the tab bar when it is at the top (in the row of the window buttons when it is not)
    const tb = document.querySelector("#tabs-tabbar-container, #tabs-container"), r = tb?.getBoundingClientRect();
    const top = r && r.height > 0 && r.width > innerWidth / 3 && r.top < 60 ? Math.round(r.bottom + 8) : 6;
    n.style.setProperty("--vos-note-top", top + "px");
  }
  function noteIcon(n, kind) {                       // 1.0.437: each notification says what it is with an icon (updated, available, a note)
    const i = document.createElement("div"); i.className = "vos-note-ico"; i.dataset.k = kind;
    i.innerHTML = kind === "new" ? '<svg viewBox="0 0 20 20"><path d="M5.5 10.4l3 3 6-6.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      : kind === "upd" ? '<svg viewBox="0 0 20 20"><path d="M10 4.5v8.2M6.4 9.3L10 12.9l3.6-3.6M5.5 15.5h9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      : '<svg viewBox="0 0 20 20"><circle cx="10" cy="6" r="1.3" fill="currentColor"/><path d="M10 9.2v5.6" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></svg>';
    n.classList.add("vos-has-ico"); n.prepend(i);
  }
  /* 1.0.440: notifications, alive - the icon pops in, the points follow one by one, a swipe up puts it away, and one
     that was due to go while you read it goes a moment after the pointer leaves it */
  function noteMotion(n, close) {
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      n.querySelector(".vos-note-ico")?.animate([{ transform: "scale(0.5)", opacity: 0 }, { transform: "scale(1.08)", opacity: 1, offset: 0.6 }, { transform: "none", opacity: 1 }],
        { duration: 380, delay: 90, easing: "cubic-bezier(0.3, 0.7, 0.4, 1)", fill: "backwards" });
      [...n.querySelectorAll("li")].slice(0, 6).forEach((li, i) => li.animate([{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }],
        { duration: 220, delay: 140 + i * 45, easing: "ease-out", fill: "backwards" }));
    }
    let y0 = null, pid = null, dy = 0;
    n.addEventListener("pointerdown", ev => { if (ev.button !== 0 || ev.target.closest("button, a, input")) return; y0 = ev.clientY; pid = ev.pointerId; dy = 0; });
    n.addEventListener("pointermove", ev => {
      if (ev.pointerId !== pid || y0 == null) return;
      dy = Math.min(0, ev.clientY - y0) + Math.max(0, ev.clientY - y0) * 0.15;   // (up follows the pointer; down only a little)
      if (Math.abs(dy) > 3) { try { n.setPointerCapture(pid); } catch (e) {} n.style.setProperty("transform", `translate(-50%, ${dy}px)`); n.style.setProperty("opacity", String(Math.max(0.3, 1 + dy / 120))); }
    });
    const up = ev => {
      if (ev.pointerId !== pid || y0 == null) return; y0 = null;
      if (dy < -28) { n.animate([{ transform: `translate(-50%, ${dy}px)`, opacity: n.style.opacity || 1 }, { transform: `translate(-50%, ${dy - 40}px)`, opacity: 0 }], { duration: 140, easing: "ease-out", fill: "forwards" }).finished.catch(() => {}).then(() => n.remove()); close.swiped = true; return; }
      if (dy) n.animate([{ transform: `translate(-50%, ${dy}px)` }, { transform: "translate(-50%, 0)" }], { duration: 260, easing: "cubic-bezier(0.2, 0.9, 0.3, 1.15)" });
      n.style.removeProperty("transform"); n.style.removeProperty("opacity"); dy = 0;
    };
    n.addEventListener("pointerup", up); n.addEventListener("pointercancel", up);
    return ms => setTimeout(function up() {                           // its time is up: now, or once the pointer has left it
      if (!n.isConnected) return;
      if (document.getElementById("browser")?.hasAttribute("data-vos-mission")) return void setTimeout(up, 6000);   // 1.0.656: put aside for Mission Control: read after it
      if (!n.matches(":hover")) return close();
      n.addEventListener("mouseleave", () => setTimeout(() => { if (n.isConnected && !n.matches(":hover")) close(); }, 1500), { once: true });
    }, ms);
  }
  function noteX(n, close) {
    const x = document.createElement("button"); x.type = "button"; x.className = "vos-note-x"; x.title = "Close"; x.setAttribute("aria-label", "Close");
    x.innerHTML = '<svg viewBox="0 0 12 12"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
    x.addEventListener("pointerdown", ev => ev.stopPropagation());
    x.addEventListener("click", ev => { ev.stopPropagation(); ev.preventDefault(); close(); });
    n.appendChild(x);
  }
  // 1.0.484: a log point "**Feature:** what changed" - the feature in bold (text only, no HTML)
  function noteLi(it) {
    const li = document.createElement("li"), m = /^\*\*(.+?)\*\*\s*(.*)$/.exec(it);
    if (m) { const b = document.createElement("b"); b.textContent = m[1]; li.append(b, " " + m[2]); } else li.textContent = it;
    return li;
  }
  function updateNotice(tag, title, sub, install, steps, act, ico) {        // (1.0.454: steps - a list, and it stays until closed)
    updEl?.remove();
    const n = document.createElement("div");
    n.className = "vos-upd vos-vars"; n.toggleAttribute("data-beta", isBetaTag(tag));
    const head = document.createElement("div"); head.className = "vos-upd-title";
    head.textContent = title || `Bento OS ${tag} is available`;
    const p = document.createElement("div"); p.className = "vos-upd-sub";
    p.textContent = sub || (isMac || window.vosWinUpdater
      ? `You have ${window.vosVersion}. Update installs it here, in the background - Vivaldi stays open, unless the update needs a restart.`
      : `You have ${window.vosVersion}. Update Now downloads the installer and opens it (if Windows asks: More info → Run anyway). Vivaldi stays open, unless the update needs a restart.`);
    n.append(head, p); noteIcon(n, ico || (tag ? "upd" : "note"));
    if (steps) { const ol = document.createElement("ol"); ol.className = "vos-upd-steps"; for (const t of steps) { const li = document.createElement("li"); li.textContent = t; ol.append(li); } n.append(ol); }
    const row = document.createElement("div"); row.className = "vos-upd-btns";
    const btn = (label, fn, cls) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "vos-upd-btn" + (cls ? " " + cls : ""); b.textContent = label;
      b.addEventListener("click", ev => { ev.stopPropagation(); fn(b); });
      row.appendChild(b); return b;
    };
    const close = () => { n.animate([{ opacity: 1 }, { opacity: 0, transform: "translate(-50%, -8px)" }], { duration: 130, easing: "ease-in", fill: "forwards" }).finished.catch(() => {}).then(() => n.remove()) && setTimeout(() => n.remove(), 2500); if (updEl === n) updEl = null; };
 noteX(n, () => { if (tag) vstore.set(UPD_KEY, tag); close(); });   // (an update: not again until a newer one - as Later was)
    if (tag) {
      const oneLine = !isMac && !!window.vosAllInOne && !window.vosWinUpdater;   // 1.0.494: the one-line install (company PCs): no script runs there - only the Command Prompt line
      const auto = !oneLine && (isMac || chrome.downloads?.download);
      if (auto) btn("Update", b => (isMac || window.vosWinUpdater ? macUpdate(b, p, tag) : winUpdate(b, p, tag)), "vos-upd-main");
      // copying the line: a row of its own, apart from Update Now
      const copyRow = document.createElement("div"); copyRow.className = "vos-upd-copy";
      const cap = document.createElement("span"); cap.className = "vos-upd-copy-cap";
      cap.textContent = oneLine ? "Copy the line, close Vivaldi, then paste it in Command Prompt and press Enter:" : auto ? "Update manually: copy the line for" : "Copy the update line for:";
      copyRow.appendChild(cap);
      for (const [where, line] of updateLines(tag).filter(([w]) => !oneLine || w === "Command Prompt")) {
        const label = oneLine ? "Copy Line" : where;
        const b = document.createElement("button"); b.type = "button";
        b.className = "vos-upd-btn vos-upd-copybtn" + (auto ? "" : " vos-upd-main");
        b.textContent = label;
        copyRow.appendChild(b);
        b.addEventListener("click", async ev => {
          ev.stopPropagation();
          try { await navigator.clipboard.writeText(line); } catch (e) {
            const ta = document.createElement("textarea"); ta.value = line; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
          }
          b.textContent = "Copied ✓"; setTimeout(() => (b.textContent = label), 1800);
        });
      }
      n.__copy = copyRow;
      if (auto) {                                                   // the update lines: behind a small button at the top right
        copyRow.hidden = true;
        const man = document.createElement("button"); man.type = "button"; man.className = "vos-upd-manual"; man.title = "Update manually";
        man.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M7.5 10l2.5 2.2-2.5 2.2M12.5 15h4"/></svg>';
        man.addEventListener("click", ev => { ev.stopPropagation(); copyRow.hidden = !copyRow.hidden; man.toggleAttribute("data-on", !copyRow.hidden); });
        n.appendChild(man);
      }
    } else if (!steps && !ico) n.__later = 8000;                            // (a message: it goes by itself)
    if (act) btn(act[0], () => { close(); act[1](); }, "vos-upd-main");   // 1.0.469: one action (Undo)
    if (row.childElementCount) n.appendChild(row);
    if (n.__copy) n.appendChild(n.__copy);                          // copying: the last row, apart from Update Now
    n.addEventListener("pointerdown", ev => ev.stopPropagation());
    // from the "New Update" button: go straight on (Windows: download and run; Mac: copy the line)
    if (install && tag) n.querySelector(".vos-upd-main")?.click();     // still inside your click: the clipboard allows it
    noteTop(n);
    (document.getElementById("browser") || document.body).appendChild(n);
    n.animate([{ opacity: 0, transform: "translate(-50%, -12px) scale(0.97)" }, { opacity: 1, transform: "translate(-50%, 0)" }],
              { duration: 240, easing: "cubic-bezier(0.2, 0.9, 0.25, 1.05)" });   /* 1.0.401 perf: 320 -> 240 */
    { const later = noteMotion(n, close); if (n.__later) later(n.__later); }
    updEl = n;
  }
  /* 1.0.454: SET UP CLAUDE FOR VIVALDI in one go. Vivaldi (like Chrome) lets no program add an extension from a folder, so
     two clicks stay yours: Developer mode and Load Unpacked. Everything else is done here: the Web Store Claude removed
     (Vivaldi asks), the folder copied, Extensions opened, the steps shown - and when it is in, said so and Claude opened */
  // 1.0.459: Vivaldi again, through the Bento OS app (bentoos://restart: it quits Vivaldi and starts it with Claude for Vivaldi)
  window.vosBentoRestart = () => chrome.tabs.query({ active: true, lastFocusedWindow: true }, tabs => {   // (as Update Now's link: the page stays)
    const t = tabs?.[0], go = () => void chrome.runtime.lastError;
    if (t) chrome.tabs.update(t.id, { url: "bentoos://restart" }, go); else chrome.tabs.create({ url: "bentoos://restart", active: true }, go); });
  /* 1.0.568: VIVALDI'S OWN UPDATE BUTTON ("Restart Required" > Restart; About too) brings Bento OS along, in ONE restart. Mac:
     through the Bento OS app - Vivaldi quits, its update goes in, Bento OS is put into it, then Vivaldi opens (its own way
     opened a Vivaldi without Bento OS, which then restarted again). Windows: Bento OS goes into the waiting update first, then
     Vivaldi's own restart. Pressed again while Vivaldi is still here (the link was not allowed, a page kept it): its own way */
  /* 1.0.634: before it closes, Bento OS makes sure it can come back: Mac - the repair downloads Bento OS, so GitHub must answer;
     Windows - Bento OS goes into the waiting update now. If not, nothing closes and Bento OS says why. -> "" (it restarts) or why not */
  let vivAt = 0;
  async function vivRestart(update, anyway) {
    const n = Date.now(), again = !!vivAt && n - vivAt > 8000; if (vivAt && !again) return ""; vivAt = n;
    const stop = why => { vivAt = 0; return why; };
    if (!again && isMac && window.vosLauncher) {
      if (update && !anyway && !(await Promise.race([latestTag().catch(() => null), new Promise(r => setTimeout(r, 12000))]))) return stop("Bento OS needs the internet to go back into the new Vivaldi. Nothing was closed: try again when you are online.");
      window.vosBentoRestart(); return "";
    }
    if (!again && !isMac && update) {
      const r = await Promise.race([Promise.resolve(window.vosKeepBento?.()).catch(() => null), new Promise(r => setTimeout(r, 15000))]);
      // (with the background updater, Bento OS is put back after the restart too; the one-line install has only this)
      const v = viv?.v || "", late = /^\d+(\.\d+)+$/.test(v) && r?.why === "nothing new" && verKey(v) > verKey(r.top || "0");
      if (!anyway && !window.vosWinUpdater && (late || !(r?.done || r?.why === "nothing new"))) return stop("Bento OS could not go into the new Vivaldi yet. Nothing was closed: try again in a minute.");
    }
    vivaldi.autoUpdate.installUpdateAndRestart(); return "";                                   // (still here after 8 s and pressed again: Vivaldi's own way)
  }
  {
    const press = async ev => {                                    // (the click itself: Vivaldi's button keeps its own copy of the command)
      const b = ev.target?.closest?.(".UpdatePopup .danger, .about-page .danger"); if (!b || (vivAt && Date.now() - vivAt > 8000)) return;
      ev.preventDefault(); ev.stopImmediatePropagation(); if (vivAt) return;
      const say = t => { if (b.tagName === "INPUT") b.value = t; else if (!b.firstElementChild) b.textContent = t; }, was = b.value || b.textContent;
      say("Restarting…"); const why = await vivRestart(true);
      if (why) { say(was); vivNotice(why); }
    };
    window.removeEventListener("click", window.__vosVivRestart, true); window.__vosVivRestart = press;   // (a live update: the old one goes)
    window.addEventListener("click", press, true); }
  window.vosClaudeSetup = async byHand => {
    const CID = "fcoeoabgfenejglbffodgkkbkcdhcgfn", dir = window.vosClaudeDir || "";
    const get = () => new Promise(r => { try { chrome.management.get(CID, x => { void chrome.runtime.lastError; r(x || null); }); } catch (e) { r(null); } });
    let x = await get();
    if (x && x.installType === "development") { if (!x.enabled) chrome.management.setEnabled(CID, true, () => void chrome.runtime.lastError); return "ready"; }
    if (!window.vosClaudeBuilt && window.vosAllInOne && !isMac) { settingsSheet.open = "ai"; settingsWindow(); return "later"; }   // 1.0.470 (1.0.494: straight to Settings > Claude, where it is made in Vivaldi - not the blocked PowerShell line)
    if (!window.vosClaudeBuilt || !dir) { updateNotice(null, "Claude for Vivaldi", "It comes with the next update. Then click Set Up again."); return "later"; }
    if (!x && !byHand && !isMac && window.vosLauncher === "win") { settingsSheet.open = "ai"; settingsWindow(); return "later"; }   // 1.0.610: Settings has the one-click way back
    // (1.0.462: no more restart through the Bento OS app - you keep Vivaldi's own Dock icon; added once, it stays)
    let copied = false; try { await navigator.clipboard.writeText(dir); copied = true; } catch (e) {}   // (first: still inside your click)
    if (x) {                                                          // the Web Store Claude: out first (Vivaldi asks; you sign in again after)
      const gone = await new Promise(r => { try { chrome.management.uninstall(CID, { showConfirmDialog: true }, () => r(!chrome.runtime.lastError)); } catch (e) { r(false); } });
      if (!gone) return "kept";
    }
    if (!copied) { try { await navigator.clipboard.writeText(dir); copied = true; } catch (e) {} }
    const tab = await new Promise(r => chrome.tabs.create({ url: "vivaldi://extensions", active: true }, t => { void chrome.runtime.lastError; r(t); }));
    const pick = isMac ? (copied ? "Press \u2318\u21e7G, \u2318V, Return, then Open." : "Press \u2318\u21e7G, type " + dir + ", Return, then Open.")
                       : (copied ? "Click the Folder box, press Ctrl+V, Enter, then Select Folder." : "Type " + dir + " in the Folder box, Enter, then Select Folder.");
    updateNotice(null, "Add Claude for Vivaldi", "Three steps in Extensions:", false,
      ["Turn on Developer mode, top right.", "Click Load Unpacked.", pick]);
    const done = info => {
      if (info?.id !== CID || info.installType !== "development") return;
      chrome.management.onInstalled.removeListener(done);
      updateNotice(null, "Claude for Vivaldi is ready", "Claude can use your tabs now.");
      if (tab?.id != null) chrome.tabs.remove(tab.id, () => void chrome.runtime.lastError);
      setTimeout(() => window.vosClaudeChat?.open?.(), 900);
    };
    try { chrome.management.onInstalled.addListener(done); } catch (e) {}
    return "guided";
  };
  /* 1.0.429: a live update just took over in this window (js/0-live.js): said once, briefly */
  /* (1.0.434: What's New says it now - one notification) */
  /* the desktop's right-click menu also with floating windows on it: a right-click on
     the wallpaper between them (not on a window) shows it; Launchpad items open it first */
  let deskEl = null;
  const closeDesk = () => { deskEl?.remove(); deskEl = null; removeEventListener("pointerdown", deskOut, true); removeEventListener("keydown", deskKey, true);
    removeEventListener("focusin", deskFocus, true); removeEventListener("blur", closeDesk); removeEventListener("wheel", deskOut, true); clearInterval(deskWatch); };
  /* 1.0.397: a click in a page (a window's, a pinned app's) never reaches here - but the page takes the focus: that closes it too,
     as does leaving Vivaldi or another tab coming up */
  let deskWatch = 0;
  const deskFocus = ev => { if (deskEl && !deskEl.contains(ev.target)) closeDesk(); };
  const deskOut = ev => { if (!deskEl?.contains(ev.target)) closeDesk(); };
  const deskKey = ev => { if (ev.key === "Escape" && deskEl) { ev.stopPropagation(); closeDesk(); } };
  let deskList = [], desksOff = false;               // (desksOff: Settings > Desktops & Organizer - kept in vstore: this window has no localStorage)
  Promise.resolve(vstore.get("vosDesktopsOff")).then(v => { desksOff = v === "1"; }).catch(() => {});                                 // (beta) the desktops, for the desktop menu's submenu - kept ready (the menu opens at once)
  const deskListGet = () => Promise.resolve(window.__vosQA?.prefGet?.("vivaldi.workspaces.list")).then(l => { if (Array.isArray(l)) deskList = l; return deskList; }).catch(() => deskList);
  setTimeout(deskListGet, 3000);
  function deskSub(m) {
    if (!deskList.length || desksOff) return null;
    let dc = null; try { dc = window.__vosQA?.vivActiveWs?.() ?? window.__vosQA?.curWs?.() ?? null; } catch (e) {}
    const dl = deskList;
    nestedItem(m, "Desktops", dl.map((d, i) => [d.name || "Desktop " + (i + 1), () => window.__vosQA?.switchWs?.({ id: d.id, name: d.name }, dl), dc != null && String(d.id) === String(dc)]), closeDesk);
    return m.lastElementChild;
  }
  function deskMenu(x, y) {
    closeDesk();
    const dark = !!document.getElementById("browser")?.classList.contains("theme-dark");
    const m = document.createElement("div");
    m.className = "lp-menu vos-vars vos-desk-menu";
    const add = (label, fn) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "lp-menu-item"; menuLabel(b, label);
      b.addEventListener("click", ev => { ev.stopPropagation(); closeDesk(); fn(); });
      m.appendChild(b);
    };
    const sep = () => { const d = document.createElement("div"); d.className = "lp-menu-sep"; m.appendChild(d); };
    const inLp = fn => () => { if (!lp) open(); if (lp) { enterEdit(); fn(); } };
    add("Open Launchpad", () => { if (!lp) open(); });
    add("Add Website…", () => sheetOnly(siteGallery));
    add("Add Widget…", () => sheetOnly(widgetGallery));
    add("Bookmarks…", () => sheetOnly(folderPicker));
    sep();
    const hadDesks = !!deskSub(m);
    const darkItemAt = m.children.length;             // (the desktops come in here once known)
    orgMenuItem(m, add, closeDesk);
    nestedItem(m, "Background", backItems(), closeDesk);   // 1.0.540: the same switches as in Settings > Wallpaper
    if (window.vosAppearance) nestedItem(m, "Appearance", [["Light", () => window.vosAppearance.set(false), !dark], ["Dark", () => window.vosAppearance.set(true), dark]], closeDesk);   // 1.0.583: Light and Dark, from the desktop
    sep();   // 1.0.431: Wallpaper, App Sleep, Dark Mode and Update live in Bento OS Settings
    add("Bento OS Settings…", () => { closeMenu(); settingsWindow(); });
    add("Vivaldi Settings…", openSettings);
    add("Check for Updates…", () => checkUpdate(true));   // 1.0.435: back in the desktop menu
    m.addEventListener("contextmenu", ev => { ev.preventDefault(); ev.stopPropagation(); });
    (document.getElementById("browser") || document.body).appendChild(m);
    m.style.position = "fixed";
    m.style.left = Math.min(x, innerWidth - m.offsetWidth - 8) + "px";
    m.style.top = Math.min(y, innerHeight - m.offsetHeight - 8) + "px";
    deskEl = m;
    deskListGet().then(() => { if (deskEl !== m || hadDesks) return; const it = deskSub(m); const at = m.children[darkItemAt - 0]; if (it && at && at !== it) m.insertBefore(it, at); });   // (the list was not known yet: it comes in now)
    { const a = document.activeElement; if (a && a !== document.body && !m.contains(a)) try { a.blur(); } catch (e) {} }   // (a page that had the focus: a click back in it is heard)
    setTimeout(() => {
      if (deskEl !== m) return;
      addEventListener("pointerdown", deskOut, true); addEventListener("keydown", deskKey, true);
      addEventListener("focusin", deskFocus, true); addEventListener("blur", closeDesk); addEventListener("wheel", deskOut, true);
      clearInterval(deskWatch); deskWatch = setInterval(() => { if (!deskEl) return clearInterval(deskWatch); if (document.activeElement?.tagName === "WEBVIEW" || !document.getElementById("browser")?.hasAttribute("data-ft-desktop")) closeDesk(); }, 200);
    });
  }
  addEventListener("contextmenu", ev => {
    const b = document.getElementById("browser"), t = ev.target;
    if (window.vosCtlPress != null) { ev.preventDefault(); ev.stopPropagation(); return; }   // 1.0.407: a finger held on a window's button: its long press is not the desktop's menu (js/floating-tile.js)
    if (lp || !b?.hasAttribute("data-ft-desktop") || !t?.closest) return;     // the Launchpad has its own
    if (!t.closest("#webpage-stack") || t.closest("[data-ft-float], .ft-frame, .ft-lights, .ft-right, .lp-menu, .vos-tm-pop, input, textarea")) return;
    ev.preventDefault(); ev.stopPropagation();
    deskMenu(ev.clientX, ev.clientY);
  }, true);

  /* YOUR WEBSITES THROUGH AN UPDATE: a list of the open websites is kept (refreshed as
     you browse); the first start of a new version reopens any of them that are not
     open (Vivaldi's own session may be lost when it is closed for the install) */
  const TABS_KEY = "vosOpenTabs", RAN_KEY = "vosRanVersion";
  let tabsTimer = 0, restoring = true;                  // no saving until the start check is done
  const siteTab = t => /^https?:/i.test(t.url || t.pendingUrl || "");
  function saveTabs() {
    clearTimeout(tabsTimer);
    tabsTimer = setTimeout(() => {
      if (restoring) return;
      chrome.tabs.query({}, tabs => {
        if (chrome.runtime.lastError || !tabs) return;
        const list = tabs.filter(t => siteTab(t) && !t.incognito).sort((a, b) => a.windowId - b.windowId || a.index - b.index)
          .map(t => ({ u: t.url || t.pendingUrl, p: !!t.pinned, a: !!t.active }));
        if (list.length) vstore.set(TABS_KEY, { t: Date.now(), list });   // never overwrite with nothing
      });
    }, 1500);
  }
  for (const ev of ["onCreated", "onRemoved", "onMoved", "onAttached"]) chrome.tabs?.[ev]?.addListener(saveTabs);
  chrome.tabs?.onUpdated?.addListener((id, info) => { if (info.url || info.pinned != null) saveTabs(); });   // only a new address, not every title / icon
  setTimeout(() => (navigator.locks ? navigator.locks.request("vos-reopen", reopenOnce) : reopenOnce()), 6000);   // 1.0.340: one window at a time
  async function reopenOnce() {
    try {
      const ran = await vstore.get(RAN_KEY), saved = await vstore.get(TABS_KEY);
      const updated = window.vosVersion && ran && ran !== window.vosVersion;
      if (updated) await new Promise(r => { try { chrome.storage.local.set({ [RAN_KEY]: window.vosVersion }, () => { void chrome.runtime.lastError; r(); }); } catch (e) { r(); } });           // (claimed first: another window, next, finds it done)
      if (updated && saved?.list?.length && Date.now() - saved.t < 3 * 864e5) {
        const open = await new Promise(r => chrome.tabs.query({}, t => r(t || [])));
        const have = new Set(open.filter(siteTab).map(t => t.url || t.pendingUrl));
        const missing = saved.list.filter(x => !have.has(x.u));
        for (const x of missing) await new Promise(r => chrome.tabs.create({ url: x.u, active: false, pinned: x.p }, () => { void chrome.runtime.lastError; r(); }));
        if (missing.length) LOG_UPD(`reopened ${missing.length} website(s) after the update to ${window.vosVersion}`);
      }
      if (window.vosVersion) vstore.set(RAN_KEY, window.vosVersion);
    } catch (e) {}
    restoring = false; saveTabs();
  }
  const LOG_UPD = (...a) => console.log("%c[vivaldi-os]", "color:#8e8e93", ...a);

  /* "New Update": a tag at the left end of the tab bar while a newer release exists */
  let tagFor = null, tagEl = null;
  document.querySelectorAll(".vos-upd-tag:not(.vos-viv-tag)").forEach(e => e.remove());   // (a live update: the old one goes)
  function updTag(tag) {
    tagFor = tag;
    const { bar, after: spot } = tagSpot();
    if (!bar) return;
    if (!tagEl) {
      tagEl = document.createElement("button");
      tagEl.type = "button"; tagEl.className = "vos-upd-tag";
      tagEl.addEventListener("pointerdown", ev => ev.stopPropagation());
      tagEl.addEventListener("click", async ev => {                // checks GitHub now, then installs the newest
        ev.stopPropagation();
        if (tagEl.dataset.busy) return;
        // 1.0.364: a newer version is known - its popup only; nothing runs until you press Update Now in it
        tagEl.dataset.busy = "1"; tagEl.textContent = "Checking…";    // 1.0.394: always asks GitHub - the newest, not the one first found
        const t = await latestTag();
        delete tagEl.dataset.busy;
        if (t && newer(t, window.vosVersion)) { updTag(t); updateNotice(t, null, null, false); }   // (1.0.364: the popup only)
        else if (t) {                                                // nothing newer after all: up to date, no button
          tagFor = null; tagEl.remove();
          updateNotice(null, "Bento OS is up to date", "Version " + window.vosVersion);
        } else { updTag(tagFor); if (tagFor && newer(tagFor, window.vosVersion)) updateNotice(tagFor, null, null, false); else updateNotice(null, "Couldn't reach GitHub", "Try again later."); }
      });
    }
    tagEl.textContent = "New Update"; tagEl.toggleAttribute("data-beta", isBetaTag(tag));
    lookLikeField(tagEl);
    const after = spot;
    if (after ? after.nextSibling !== tagEl : bar.firstChild !== tagEl) bar.insertBefore(tagEl, after ? after.nextSibling : bar.firstChild);
  }
  /* where the New Update button goes: after the icons on the left of the tab bar (Workspaces,
     Bento, ... whatever order the toolbar editor gave them), before the space that follows */
  function tagSpot() {
    const bento = document.querySelector("#browser .bento-toggle");
    const bar = bento?.closest(".toolbar-tabbar-before") || document.querySelector("#browser .toolbar-tabbar-before");
    if (!bar) return { bar: null, after: null };
    const kids = [...bar.children].filter(c => c !== tagEl && c !== vivEl);
    const gap = kids.findIndex(c => /spacer/i.test(c.className) || c.matches?.(".UrlBar-AddressField, .toolbar-spacer, .toolbar-spacer-flexible"));
    const icons = (gap >= 0 ? kids.slice(0, gap) : kids).filter(c => c.matches?.(".button-toolbar, .bento-toggle, .toolbar-group"));
    return { bar, after: icons[icons.length - 1] || null };
  }
  /* 1.0.634: VIVALDI'S "RESTART REQUIRED" IN BENTO OS'S LOOK - beside where New Update goes, the same button and notice.
     Vivaldi says when its update waits for a restart; its own button is hidden while this one shows */
  let viv = null, vivEl = null;                                      // { v: the new version ("" unknown), update: false = only its codecs }
  const vivKind = s => /willInstallUpdateOnQuit/i.test(s || "") ? "update" : /needRestartToReloadCodecs/i.test(s || "") ? "codecs" : "";
  function vivNotice(why) {
    const up = viv?.update !== false, v = viv?.v || "";
    updateNotice(null, why ? "Vivaldi did not restart" : up ? (v ? `Vivaldi ${v} is ready` : "A Vivaldi update is ready") : "Vivaldi needs a restart",
      why || (up ? "Vivaldi restarts once and opens with Bento OS in it. Your tabs come back." : "To play all videos and music. Your tabs come back."), null, null, null, "upd");
    const n = updEl, p = n.querySelector(".vos-upd-sub"), row = document.createElement("div"); row.className = "vos-upd-btns"; n.classList.add("vos-viv-note");
    const go = async (b, anyway) => {
      if (row.dataset.busy) return; row.dataset.busy = "1"; const was = b.textContent; b.textContent = "Restarting…";
      const no = await vivRestart(up, anyway);
      delete row.dataset.busy;
      if (no) { if (n.isConnected) vivNotice(no); return; }
      setTimeout(() => { if (n.isConnected) { b.textContent = was; p.textContent = "Vivaldi is still open. A page may be asking to stay: answer it, or press Restart again."; } }, 12000);
    };
    const mk = (t, anyway, main) => { const b = document.createElement("button"); b.type = "button"; b.className = "vos-upd-btn" + (main ? " vos-upd-main" : ""); b.textContent = t;
      b.addEventListener("click", ev => { ev.stopPropagation(); go(b, anyway); }); row.append(b); };
    if (why) mk("Restart Anyway", true, false);
    mk(why ? "Try Again" : "Restart", false, true); n.append(row);
  }
  function vivTag() {
    const br = document.getElementById("browser"), { bar, after } = tagSpot();
    if (!viv || !bar) { vivEl?.remove(); br?.removeAttribute("data-vos-viv"); return; }
    if (!vivEl) {
      vivEl = document.createElement("button"); vivEl.type = "button"; vivEl.className = "vos-upd-tag vos-viv-tag"; vivEl.textContent = "Restart Required";
      vivEl.addEventListener("pointerdown", ev => ev.stopPropagation());
      vivEl.addEventListener("click", ev => { ev.stopPropagation(); vivNotice(); });
    }
    const prev = tagEl?.isConnected ? tagEl : after;                 // (New Update first, then this one)
    if (prev ? prev.nextSibling !== vivEl : bar.firstChild !== vivEl) bar.insertBefore(vivEl, prev ? prev.nextSibling : bar.firstChild);
    if (!br.hasAttribute("data-vos-viv")) br.setAttribute("data-vos-viv", "");
    lookLikeField(vivEl);
  }
  {
    const au = window.vivaldi?.autoUpdate, mine = [], set = (k, v) => { viv = k ? { v: v || "", update: k === "update" } : null; vivTag(); };
    const on = (e, f) => { try { e.addListener(f); mine.push(() => e.removeListener(f)); } catch (x) {} };
    window.__vosVivOff?.(); document.querySelectorAll(".vos-viv-tag").forEach(e => e.remove());   // (a live update: the old one goes)
    window.__vosVivOff = () => { for (const f of mine) try { f(); } catch (e) {} viv = null; };
    if (au && document.getElementById("browser")) {
      on(au.onWillInstallUpdateOnQuit, v => set("update", typeof v === "string" ? v : v?.version));
      on(au.onNeedRestartToReloadCodecs, () => { if (!viv) set("codecs"); });
      const ask = async () => { try { const s = await au.getUpdateStatus(), k = vivKind(s?.status); if (k) set(k, s.version); else if (viv?.update === false && !s?.status) set(""); } catch (e) {} };
      ask(); setTimeout(ask, 15000);                                 // (a new window, or an update that was ready before Bento OS listened)
    }
    try { Object.defineProperty(window, "__vosViv", { configurable: true, value: { set, tag: vivTag, state: () => viv } }); } catch (e) {}
  }
  /* the button looks exactly like the address field beside it: its own colours, border,
     roundness, height and type, read from it (so it follows every theme) */
  function lookLikeField(tagEl) {
    const f = document.querySelector("#browser .UrlBar-AddressField");
    if (!f || !tagEl) return;
    const cs = getComputedStyle(f);
    // (1.0.266: not its colours - a copy only every few seconds lagged behind the bar; the CSS gives the field's own live colours)
    tagEl.style.removeProperty("background-color"); tagEl.style.removeProperty("color");
    for (const k of ["border-top-width", "border-top-style", "border-top-color", "border-radius", "height", "font-size", "font-weight"]) {
      const v = k.startsWith("border-top-") ? cs.getPropertyValue(k) : cs.getPropertyValue(k);
      const prop = k.startsWith("border-top-") ? "border-" + k.slice(11) : k;
      if (tagEl.style.getPropertyValue(prop) !== v) tagEl.style.setProperty(prop, v, "important");
    }
  }
  (window.vosBeat || (f => setInterval(() => { if (!document.hidden) f(); }, 2500)))(() => {                                // a re-drawn tab bar (or a late Bento button) gets it back in place
    if (tagEl?.isConnected) lookLikeField(tagEl);
    if (viv) vivTag();
    if (!tagFor) return;
    const { after } = tagSpot();
    if (!tagEl?.isConnected || (after ? after.nextSibling !== tagEl : tagEl.previousSibling)) updTag(tagFor);
  });
  setTimeout(() => checkUpdate(false), 20000);
  // every 30 minutes, only while Vivaldi is in use; coming back after longer checks once
  let lastCheck = 0;
  const due = () => !document.hidden && Date.now() - lastCheck >= 30 * 60 * 1000;
  setInterval(() => { if (due()) checkUpdate(false); }, 5 * 60 * 1000);
  document.addEventListener("visibilitychange", () => { if (due()) checkUpdate(false); });

  /* 1.0.433: WHAT'S NEW - after an update (the background one, a live one, or Update Now), a small note with the new
     version's points; Update Log opens them all in Settings. Only in the window in use, once per version */
  async function whatsNew() {
    const v = window.vosVersion; if (!v || !document.getElementById("browser") || document.querySelector("#browser.popup")) return;
    const seen = (await vstore.get("vosSeenVersion")) || window.__vosLive?.updated?.from;   // (the first time: the version a live update came from)
    if (!seen || !newer(v, seen)) { if (seen !== v && (!seen || !newer(seen, v))) vstore.set("vosSeenVersion", v); return; }   // (a first install: no note)
    if (document.hidden || !document.hasFocus()) { if (!whatsNew.wait) { whatsNew.wait = 1; window.addEventListener("focus", () => { whatsNew.wait = 0; setTimeout(whatsNew, 600); }, { once: true }); } return; }
    vstore.set("vosSeenVersion", v);
    const notes = (Array.isArray(window.vosNotes) ? window.vosNotes : []).filter(n => newer(n.v, seen) && !newer(n.v, v));
    const items = notes.flatMap(n => n.items || []);
    document.querySelector(".vos-new")?.remove();
    updEl?.remove(); updEl = null;
    const n = document.createElement("div"); n.className = "vos-new vos-upd vos-vars"; n.setAttribute("role", "status");
    const h = document.createElement("div"); h.className = "vos-new-title vos-upd-title"; h.textContent = "Updated to " + v;
    const sub = document.createElement("div"); sub.className = "vos-new-sub vos-upd-sub"; sub.textContent = "What's new";
    n.append(h, sub); noteIcon(n, "new");
    if (items.length) {
      const ul = document.createElement("ul");
      for (const it of items.slice(0, 5)) ul.append(noteLi(it));
      n.append(ul);
    }
    const row = document.createElement("div"); row.className = "vos-new-btns vos-upd-btns";
    const close = () => { n.animate([{ opacity: 1 }, { opacity: 0, transform: "translate(-50%, -8px)" }], { duration: 140, easing: "ease-in", fill: "forwards" }).finished.catch(() => {}).then(() => n.remove()); };
    { const b = document.createElement("button"); b.type = "button"; b.className = "vos-new-btn vos-upd-btn"; b.textContent = "Update Log";
      b.addEventListener("click", ev => { ev.stopPropagation(); close(); settingsSheet.open = "log"; settingsWindow(); }); row.append(b); }
    n.append(row);
    noteX(n, close);
    n.addEventListener("pointerdown", ev => ev.stopPropagation());
    noteTop(n);
    (document.getElementById("browser") || document.body).appendChild(n);
    n.animate([{ opacity: 0, transform: "translate(-50%, -12px) scale(0.97)" }, { opacity: 1, transform: "translate(-50%, 0)" }], { duration: 240, easing: "cubic-bezier(0.2, 0.9, 0.25, 1.05)" });
    noteMotion(n, close)(20000);
  }
  setTimeout(whatsNew, window.__vosLive?.updated ? 900 : 4000);
  addEventListener("focus", () => setTimeout(whatsNew, 700));   // (beta) an update that came while you were away: its note when you are back
  window.vosWhatsNew = whatsNew;

  /* 1.0.433: VIVALDI'S SETTINGS, LIVE - an update that brings other settings (the tab bar, themes, ...) no longer closes
     Vivaldi: the installer leaves them in custom-settings.json (made on this computer, never shipped) and they are set
     here, each one only if it differs. Once per installed set (its stamp) */
  async function liveSettings() {
    if (!document.getElementById("browser") || document.querySelector("#browser.popup") || liveSettings.busy) return;
    let cfg; try { const r = await fetch("custom-settings.json?t=" + Date.now(), { cache: "no-store" }); if (!r.ok) return; cfg = await r.json(); } catch (e) { return; }
    if (!cfg?.stamp || cfg.stamp === (await vstore.get("vosSettingsStamp"))) return;
    liveSettings.busy = true; window.vosSettingsBusy = Infinity;   // (1.0.617: the tab bar changes now are the update's, not yours)
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const plain = o => o && typeof o === "object" && !Array.isArray(o);
    let n = 0, defs = null;
    try { defs = await (await fetch("prefs_definitions.json")).json(); } catch (e) {}   // (Vivaldi's own list: which are its choices)
    const def = path => path.split(".").reduce((o, k) => (o && typeof o === "object" ? o[k] : undefined), defs);
    const put = async (path, v) => {                               // a setting of Vivaldi's: set; a group: each of its own
      const d = def(path);
      if (d?.type === "enum" && typeof v === "number" && d.enum_values) {   // (saved as a number, set by its name)
        const name = Object.keys(d.enum_values).find(k => d.enum_values[k] === v); if (name === undefined) return; v = name;
      }
      const cur = await pref(path);
      if (cur === undefined) { if (plain(v)) for (const k of Object.keys(v)) await put(path + "." + k, v[k]); return; }
      if (!same(cur, v) && await prefPut(path, v)) n++;
    };
    try {
      for (const [k, v] of Object.entries(cfg.set || {})) if (!/^account_values\./.test(k)) await put(k, v);
      if (Array.isArray(cfg.systemThemes) && Array.isArray(cfg.themeIds)) {   // (a theme with a picture of its own keeps it)
        const sys = (await pref("vivaldi.themes.system")) || [], own = b => !!b && !/^\/resources\//.test(b);
        const list = Array.isArray(sys) ? sys.map(x => ({ ...x })) : [];
        for (const id of cfg.themeIds) {
          const t = cfg.systemThemes.find(x => x.id === id); if (!t) continue;
          const i = list.findIndex(x => x.id === id);
          if (i >= 0) list[i] = own(list[i].backgroundImage) ? { ...t, backgroundImage: list[i].backgroundImage, backgroundPosition: list[i].backgroundPosition, backgroundSource: list[i].backgroundSource } : t;
          else list.push(t);
        }
        if (!same(sys, list) && await prefPut("vivaldi.themes.system", list)) n++;
      }
      if (Array.isArray(cfg.osChains)) {
        const cur = (await pref("vivaldi.chained_commands.command_list")) || [], list = Array.isArray(cur) ? [...cur] : [];
        for (const c of cfg.osChains) if (!list.some(x => x && x.name === c.name)) list.push(c);
        if (list.length !== (cur.length || 0) && await prefPut("vivaldi.chained_commands.command_list", list)) n++;
      }
      for (const u of cfg.updatesOnce || []) {                     // (the installer marked them done: each one comes here once)
        for (const [k, v] of Object.entries(u.set || {})) await put(k.replace(/^account_values\./, ""), v);   // (1.0.444: a synced setting: by its own name here)
        for (const ins of u.insert || []) {
          const bar = await pref(ins.toolbar);
          if (!Array.isArray(bar) || bar.includes(ins.item)) continue;
          const i = bar.indexOf(ins.before), nb = [...bar]; if (i >= 0) nb.splice(i, 0, ins.item); else nb.push(ins.item);
          if (await prefPut(ins.toolbar, nb)) n++;
        }
      }
      vstore.set("vosSettingsStamp", cfg.stamp);
      LOG_UPD("settings applied live:", n, "changed");
    } catch (e) { console.warn("Bento OS: live settings", e); }
    finally { liveSettings.busy = false; window.vosSettingsBusy = Date.now() + 5000; }
  }
  setTimeout(liveSettings, 2500);
  /* 1.0.446: Vivaldi's side panel is Vivaldi's: Bento OS no longer makes it float over the page. Once, on each computer, it is
     set back beside the page (Vivaldi's own default); turned on again in Vivaldi's settings, it stays as you set it */
  setTimeout(async () => {
    if (await vstore.get("vosPanelsDocked2")) return;               // 1.0.623: once more (it could come back floating, from another computer)
    if (await pref("vivaldi.panels.as_overlay.enabled") === true) await prefPut("vivaldi.panels.as_overlay.enabled", false);
    vstore.set("vosPanelsDocked2", true);
  }, 4000);
  /* 1.0.449: CLAUDE FOR VIVALDI keeps itself up to date. The installer makes it from the newest Claude (window.vosClaudeBuilt);
     when Vivaldi still has an older one loaded, turning it off and on again loads the new one from its folder (once a version) */
  // 1.0.484: also after a background update made a newer one (same Bento OS version): its custom-version.js says so, read
  // every 10 minutes and when an update finishes - no Unzip Line, no reload arrow
  async function claudeAutoReload() {
    try { const t = await (await fetch("custom-version.js?t=" + Date.now(), { cache: "no-store" })).text(), g = k => (t.match(new RegExp("window\\." + k + ' = "([^"]*)"')) || [])[1];
      if (g("vosClaudeBuilt")) window.vosClaudeBuilt = g("vosClaudeBuilt"); if (g("vosClaudeStamp")) window.vosClaudeStamp = g("vosClaudeStamp"); } catch (e) {}
    // 1.0.452: also when only Bento OS's fix in it changed (window.vosClaudeStamp: Claude's version + the fix's fingerprint)
    const CID = "fcoeoabgfenejglbffodgkkbkcdhcgfn", v = window.vosClaudeBuilt, sp = window.vosClaudeStamp || "";
    if (await claudeFix()) return;                                    // 1.0.639: a file was missing: made again
    if (await claudeKeep()) return;                                   // (reloaded just now)
    await claudeAutoWrite();
    if (!v || !chrome.management) return;
    const x = await new Promise(r => chrome.management.get(CID, e => { void chrome.runtime.lastError; r(e || null); }));
    if (!x || x.installType !== "development" || !x.enabled) return;
    const key = x.version !== v ? v : sp;
    if (!key || await vstore.get("vosClaudeReloaded") === key) return;
    await vstore.set("vosClaudeReloaded", key);
    // 1.0.479: a real reload (its new files, new service worker) when it can do it; an older copy: off and on, as before
    if (await claudePing()) return claudeReload();
    chrome.management.setEnabled(CID, false, () => { void chrome.runtime.lastError; setTimeout(() => chrome.management.setEnabled(CID, true, () => void chrome.runtime.lastError), 500); });
  }
  /* 1.0.610: VIVALDI KEEPS IT. Started with --load-extension (Bento OS's Windows shortcuts had it), an extension is Vivaldi's for
     that run only, even one added with Load Unpacked: the next start without the switch dropped it. A reload while it runs makes
     Vivaldi keep it, as Load Unpacked does. Once a run, while no Claude chat is open. With Developer mode off Vivaldi turns it
     off at each start: said once */
  async function claudeKeep() {
    try {
      const ses = chrome.storage?.session, sw = vivaldi.utilities?.hasCommandLineSwitch; if (!ses || !sw || !chrome.management) return false;
      const flag = await new Promise(r => { const p = sw("load-extension", r); p?.then?.(r, () => r(false)); setTimeout(() => r(false), 3000); });
      const x = await new Promise(r => chrome.management.get(CLAUDE_ID, e => { void chrome.runtime.lastError; r(e || null); }));
      if (!x || x.installType !== "development") return false;
      if (!x.enabled) {
        if (!flag && await vstore.get("vosClaudeKept") === 1) { await vstore.set("vosClaudeKept", 2); updateNotice(null, "Claude for Vivaldi is off", "Turn on Developer mode in Extensions, and it stays on."); }
        return false;
      }
      if (!flag || (await ses.get("vosClaudeKeep")).vosClaudeKeep || window.vosClaudeChat?.isOpen?.()) return false;
      if (!await claudePing()) return false;                          // (it can't reload itself: next time)
      await ses.set({ vosClaudeKeep: 1 }); if (!await vstore.get("vosClaudeKept")) await vstore.set("vosClaudeKept", 1);
      claudeReload(); return true;
    } catch (e) { return false; }
  }
  /* 1.0.520: AND ON ITS OWN, Mac and Windows, installer or not: a loaded Claude for Vivaldi older than the Web Store's Claude
     or than this Bento OS's fix is made again in its folder and reloaded - while no Claude chat is open (a reload ends it).
     Once per new version (a failed try waits for the next one); the Update button still works any time */
  let claudeWriting = false;
  async function claudeAutoWrite() {
    if (claudeWriting || !chrome.management || !mailP) return;
    try {
      claudeWriting = true;
      const x = await new Promise(r => chrome.management.get(CLAUDE_ID, e => { void chrome.runtime.lastError; r(e || null); }));
      if (!x || x.installType !== "development" || !x.enabled) return;
      claudeLatestP = null; const latest = await claudeLatest(); if (!latest) return;
      const rv = await claudePing();
      if (!newer(latest, x.version) && rv && !newer(CLAUDE_SHIM, rv.v)) return;
      const key = latest + "+" + CLAUDE_SHIM + "+2"; if (await vstore.get("vosClaudeAutoTried") === key) return;
      if (window.vosClaudeChat?.isOpen?.() || window.vosGptChat?.isOpen?.()) return;          // (next time)
      await vstore.set("vosClaudeAutoTried", key);
      // 1.0.523: and loaded now (a reload, as Extensions' reload button does - no restart); where Vivaldi keeps the old one, at the next start
      const u = await claudeUpdateNow(() => {}); console.info("Bento OS: Claude for Vivaldi " + u.ver + (u.at === "now" ? " loaded" : " saved; it loads at the next start"));
    } catch (e) { console.warn("Bento OS: Claude for Vivaldi update", e?.message || e); }
    finally { claudeWriting = false; }
  }
  window.vosClaudeAutoReload = claudeAutoReload; setTimeout(claudeAutoReload, 8000);
  const claudeTm = setInterval(() => window.vosClaudeAutoReload === claudeAutoReload ? claudeAutoReload() : clearInterval(claudeTm), 600000);   // (a live update: the old one stops)

  vstore.get(TM_KEY).then(v => { if (v && typeof v === "object") { tm = { ...tm, ...v }; ensureTick(); } });              // the seed file may load after this one
})();

/* 1.0.330: Windows only - Mac-style scroll bars in Bento OS's own screens (the desktop, the Launchpad, its folders, panels):
   the standard bars hidden, with no room kept for them; a thin rounded bar shows only while one scrolls, then fades.
   (Web pages get the same from the page-start file; a Mac does this by itself.) */
(() => {
  "use strict";
  const plat = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "";
  if (!/^win/i.test(plat) || window.__vosUiBars === 2) return;
  window.__vosUiBars = 2;                            // (1: the one before 1.0.547, still there after a live update - its bars are hidden below)
  const OURS = '#browser :is([class^="lp-"], [class*=" lp-"], [class^="vos-"], [class*=" vos-"])';
  const st = document.createElement("style");
  st.textContent = `${OURS} { scrollbar-width: none !important; } ${OURS}::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
    #vos-ui-bars { display: none !important; }
    #vos-ui-bars2 { position: fixed; inset: 0; pointer-events: none; z-index: 2147483646; }
    #vos-ui-bars2 i { position: fixed; display: block; border-radius: 4px; opacity: 0; transition: opacity .26s ease; }
    #vos-ui-bars2 i.on { opacity: 1; transition: opacity .1s ease; }`;
  document.head.appendChild(st);
  let host = null, bars = null, hideT = 0;
  const make = () => {
    if (host?.isConnected) return;
    host = document.createElement("div"); host.id = "vos-ui-bars2"; host.innerHTML = "<i></i><i></i>";
    document.body.appendChild(host); bars = host.querySelectorAll("i");
  };
  addEventListener("scroll", e => {
    const el = e.target; if (!(el instanceof Element) || !el.matches(OURS.replace("#browser ", "#browser "))) return;
    if (el.classList.contains("lp-ios-body")) return;                  // 1.0.340: it draws its own bar
    if (el.closest(".vos-org")) return;                                // 1.0.547: the Organizer never shows one
    if (el.closest(".vos-ws-row, .vos-ws-strip")) return;              // 1.0.405: the desktops panel scrolls sideways with no bar at all
    if (!el.closest("#browser")) return;
    make();
    const r = el.getBoundingClientRect(), dark = document.getElementById("browser")?.classList.contains("theme-dark") || !!el.closest(".lp-desktop");
    const m = [[el.scrollHeight, el.clientHeight, el.scrollTop], [el.scrollWidth, el.clientWidth, el.scrollLeft]];   /* 1.0.401 perf: every read before the bars are written (no forced layout) */
    [0, 1].forEach(k => {
      const b = bars[k], vert = k === 0, size = m[k][0], view = m[k][1];
      if (size <= view + 1) { b.className = ""; return; }
      const track = (vert ? r.height : r.width) - 6, len = Math.max(28, track * view / size), pos = (track - len) * (m[k][2] / (size - view));
      b.style.background = dark ? "rgba(255,255,255,.5)" : "rgba(0,0,0,.45)";
      b.style.boxShadow = dark ? "0 0 0 1px rgba(0,0,0,.35)" : "0 0 0 1px rgba(255,255,255,.35)";
      b.style.cssText += vert ? `;width:7px;height:${len}px;left:${r.right - 9}px;top:${r.top + 3 + pos}px` : `;height:7px;width:${len}px;top:${r.bottom - 9}px;left:${r.left + 3 + pos}px`;
      b.className = "on";
    });
    clearTimeout(hideT); hideT = setTimeout(() => bars.forEach(b => b.className = ""), 900);
  }, { capture: true, passive: true });
})();


/* 1.0.454: THE BENTO OS CONNECTOR'S OTHER END - Claude (the Claude app, through the Bento OS connector, mod/connector)
   asks for work: open apps and pages, desktops, split view, tabs. This asks the connector for it at 127.0.0.1:47117
   (only the Vivaldi window used last, so one asks at a time) with the key the installer made, does it, and answers.
   No connector running: it looks again later, less and less often (up to every 30 s). */
(() => {
  "use strict";
  const URL0 = "http://127.0.0.1:47117";
  let KEY = "";                                                    // (the installer's key: in the version file, which may load after this one)
  if (typeof fetch !== "function") return;
  const gen = {}; window.__vosBridgeGen = gen;                     // (a live update: the old copy stops)
  const alive = () => window.__vosBridgeGen === gen;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const Q = () => window.__vosQA || {}, LP = () => window.vosBridgeLP || {};
  const cb = (fn, ...a) => new Promise(r => { try { fn(...a, x => { void chrome.runtime.lastError; r(x); }); } catch (e) { r(undefined); } });
  const winId = () => window.vivaldiWindowId;
  const ext = t => { try { return JSON.parse(t.vivExtData || "{}"); } catch (e) { return {}; } };
  const isApp = t => { const x = ext(t); return x.panelId == null && !/^(chrome-extension|devtools|chrome|vivaldi):/.test(t.url || t.pendingUrl || "") && t.type !== "panel"; };   // (not the Start Page)
  const same = (a, b) => a != null && b != null && String(a) === String(b);
  const desks = async () => (await Q().prefGet?.("vivaldi.workspaces.list")) || [];
  const curDesk = () => { try { return Q().vivActiveWs?.() ?? Q().curWs?.() ?? null; } catch (e) { return null; } };
  async function findDesk(want) {
    const list = await desks(), w = String(want ?? "").trim().toLowerCase();
    const d = list.find(x => same(x.id, want)) || list.find(x => String(x.name || "").toLowerCase() === w) || list.find(x => String(x.name || "").toLowerCase().includes(w));
    if (!d) throw new Error(`No desktop "${want}". Desktops: ${list.map(x => x.name).join(", ") || "none"}.`);
    return { d, list };
  }
  const deskName = (list, id) => id == null ? "(no desktop)" : (list.find(x => same(x.id, id))?.name || String(id));
  const tabRow = (t, list) => ({ tabId: t.id, title: t.title || "", url: t.url || t.pendingUrl || "", desktop: deskName(list, ext(t).workspaceId), pinned: !!t.pinned, inFront: !!t.active, window: t.windowId });
  async function goDesk(d, list) {
    if (same(curDesk(), d.id)) return;
    await Q().switchWs?.({ id: d.id, name: d.name }, list);
    for (let i = 0; i < 20 && !same(curDesk(), d.id); i++) await sleep(100);
  }
  async function newTab(url, active) {
    const t = await cb(chrome.tabs.create, { url, active, windowId: winId() });
    if (!t) throw new Error("Vivaldi did not open it.");
    return t;
  }
  const okUrl = u => { let x; try { x = new URL(String(u)); } catch (e) { throw new Error("Not a URL: " + u); } if (!/^https?:$/.test(x.protocol)) throw new Error("Only http(s) pages."); return x.href; };
  async function apps() {
    const root = await LP().load?.(); const out = [];
    const walk = (n, folder) => { for (const c of n?.children || []) { if (c.url) out.push({ name: LP().nameOf ? LP().nameOf(c) : (c.title || c.url), url: c.url, folder: folder || "" }); else walk(c, c.title || ""); } };
    walk(root, ""); return out;
  }
  async function findApp(name) {
    const list = await apps(), w = String(name).trim().toLowerCase();
    const a = list.find(x => x.name.toLowerCase() === w) || list.find(x => x.name.toLowerCase().startsWith(w)) || list.find(x => x.name.toLowerCase().includes(w));
    if (!a) throw new Error(`No Launchpad app "${name}". Apps: ${list.map(x => x.name).join(", ")}.`);
    return a;
  }
  const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } };

  /* 1.0.550: what Vivaldi Sync says of itself (read only): does it send, does it receive, what stopped it */
  async function syncState() {
    const ask = f => new Promise(r => { setTimeout(() => r(null), 1500); try { vivaldi.sync[f](v => { void chrome.runtime.lastError; r(v || null); }); } catch (e) { r(null); } });
    const [e, c] = await Promise.all([ask("getEngineState"), ask("getLastCycleState")]); if (!e && !c) return null;
    const at = v => +v ? new Date(+v).toLocaleString() : "";
    return { state: e?.engineState, stopped: e?.disableReasons, error: e?.protocolErrorType, errorText: e?.protocolErrorDescription, todo: e?.protocolErrorClientAction, setUp: e?.isFirstSetupComplete, settingUp: e?.isSetupInProgress, needsPassword: e?.needsDecryptionPassword, all: e?.syncEverything, off: (e?.dataTypes || []).filter(t => !t.enabled).map(t => t.dataType), last: at(c?.cycleStartTime), receive: c?.downloadUpdatesStatus, send: c?.commitStatus, retry: at(c?.nextRetryTime) };
  }

  const DO = {
    async bento_status() {
      const list = await desks(), tabs = await cb(chrome.tabs.query, { windowId: winId() }) || [], front = tabs.find(t => t.active);
      return { bento: window.vosVersion || "", desktop: deskName(list, curDesk()), inFront: front ? { tabId: front.id, title: front.title, url: front.url } : null, desktops: list.length, apps: tabs.filter(isApp).length, sync: await syncState(), notesSync: await window.vosNoteSync?.info() };
    },
    async list_tabs({ desktop } = {}) {
      const list = await desks(); let tabs = (await cb(chrome.tabs.query, {}) || []).filter(isApp);
      if (desktop != null && desktop !== "") { const { d } = await findDesk(desktop); tabs = tabs.filter(t => same(ext(t).workspaceId, d.id)); }
      return tabs.map(t => tabRow(t, list));
    },
    async open_url({ url, desktop, background } = {}) {
      url = okUrl(url);
      if (desktop) { const { d, list } = await findDesk(desktop); if (!background) await goDesk(d, list);
        const t = await newTab(url, !background); if (background && !same(curDesk(), d.id)) await Q().toDesk?.(t.id, d.id); return { tabId: t.id, desktop: d.name }; }
      const t = await newTab(url, !background); return { tabId: t.id };
    },
    async focus_tab({ tabId } = {}) {
      const t = await cb(chrome.tabs.get, Number(tabId)); if (!t) throw new Error("No tab " + tabId);
      const ws = ext(t).workspaceId, list = await desks();
      if (ws != null && !same(ws, curDesk())) { const d = list.find(x => same(x.id, ws)); if (d) await goDesk(d, list); }
      await cb(chrome.tabs.update, t.id, { active: true }); try { chrome.windows.update(t.windowId, { focused: true }); } catch (e) {}
      return { tabId: t.id, title: t.title };
    },
    async close_tab({ tabId } = {}) { const t = await cb(chrome.tabs.get, Number(tabId)); if (!t) throw new Error("No tab " + tabId); await cb(chrome.tabs.remove, t.id); return { closed: t.id, title: t.title }; },
    list_apps: () => apps(),
    async open_app({ name, desktop } = {}) {
      const a = await findApp(name);
      if (desktop) { const { d, list } = await findDesk(desktop); await goDesk(d, list); }
      const h = hostOf(a.url), tabs = await cb(chrome.tabs.query, { windowId: winId() }) || [];
      const here = curDesk(), open = tabs.find(t => isApp(t) && hostOf(t.url || t.pendingUrl || "") === h && (here == null || same(ext(t).workspaceId, here)));
      if (open) { await cb(chrome.tabs.update, open.id, { active: true }); return { app: a.name, tabId: open.id, was: "already open: brought to the front" }; }
      const t = await newTab(a.url, true); return { app: a.name, tabId: t.id, was: "opened" };
    },
    async list_desktops() {
      const list = await desks(), cur = curDesk(), tabs = (await cb(chrome.tabs.query, {}) || []).filter(isApp);
      return list.map(d => ({ id: d.id, name: d.name, inFront: same(d.id, cur), apps: tabs.filter(t => same(ext(t).workspaceId, d.id)).length }));
    },
    async switch_desktop({ desktop } = {}) { const { d, list } = await findDesk(desktop); await goDesk(d, list); return { desktop: d.name, inFront: same(curDesk(), d.id) }; },
    async create_desktop({ name, apps: want = [], go = true } = {}) {
      const before = await desks(), from = curDesk(), nm = String(name || "").trim();
      // a desktop of that name already there: its apps open on it (Vivaldi would make an unnamed one)
      const had = nm && before.find(x => String(x.name || "").trim().toLowerCase() === nm.toLowerCase());
      if (had) await goDesk(had, before);
      const id = had ? had.id : await Q().newDesk?.(before, false, nm || undefined);
      if (id == null) throw new Error("Vivaldi did not make the desktop.");
      for (let i = 0; i < 30 && !same(curDesk(), id); i++) await sleep(100);
      const opened = [];
      for (const w of [].concat(want || [])) {
        try { const url = /^https?:\/\//i.test(w) ? okUrl(w) : (await findApp(w)).url; const t = await newTab(url, true); opened.push({ app: w, tabId: t.id }); await sleep(250); }
        catch (e) { opened.push({ app: w, error: e.message }); }
      }
      const list = await desks();
      if (go === false && from != null) { const d = list.find(x => same(x.id, from)); if (d) await goDesk(d, list); }
      return { desktop: deskName(list, id), id, opened, ...(had ? { was: "already there" } : {}) };
    },
    async move_to_desktop({ tabId, desktop } = {}) {
      const { d } = await findDesk(desktop); const t = await cb(chrome.tabs.get, Number(tabId)); if (!t) throw new Error("No tab " + tabId);
      if (same(ext(t).workspaceId, d.id)) return { tabId: t.id, desktop: d.name, was: "already there" };
      await Q().toDesk?.(t.id, d.id);
      for (let i = 0; i < 15; i++) { await sleep(150); const x = await cb(chrome.tabs.get, t.id); if (x && same(ext(x).workspaceId, d.id)) return { tabId: t.id, desktop: d.name }; }
      throw new Error("Vivaldi did not move it.");
    },
    async split_view({ tabIds } = {}) {
      const ids = [].concat(tabIds || []).map(Number); if (ids.length < 2) throw new Error("Give two or more tab ids.");
      const tabs = await Promise.all(ids.map(i => cb(chrome.tabs.get, i)));
      if (tabs.some(t => !t)) throw new Error("No tab " + ids[tabs.findIndex(t => !t)]);
      const list = await desks(), ws = ext(tabs[0]).workspaceId;
      for (const t of tabs.slice(1)) if (!same(ext(t).workspaceId, ws)) await Q().toDesk?.(t.id, ws);
      if (ws != null && !same(curDesk(), ws)) { const d = list.find(x => same(x.id, ws)); if (d) await goDesk(d, list); }
      await cb(chrome.tabs.update, ids[0], { active: true }); await sleep(300);
      for (let i = 1; i < ids.length; i++) { await Q().splitInto?.(String(ids[i]), String(ids[0]), "auto"); await sleep(500); }
      return { split: ids };
    },
    async show_desktop() { window.vosShowDesktop?.(); return "done"; },
    async notify({ title, text } = {}) { if (!LP().notify) throw new Error("Notifications are not ready."); LP().notify(String(title || ""), String(text || "")); return "shown"; },
    async set_appearance({ mode } = {}) { if (!window.vosAppearance) throw new Error("Not ready."); await window.vosAppearance.set(mode === "dark"); return { mode }; },
  };

  const send = (path, obj) => fetch(URL0 + path, { method: "POST", headers: { "content-type": "application/json", "x-bento-key": KEY }, body: JSON.stringify(obj), cache: "no-store" }).catch(() => {});
  async function run(job) {
    const f = DO[job?.tool];
    if (!f) return send("/result", { id: job?.id, ok: false, error: "Bento OS " + (window.vosVersion || "") + " can't do " + job?.tool + " - update Bento OS." });
    try { const result = await f(job.args || {}); send("/result", { id: job.id, ok: true, result: result ?? "done" }); }
    catch (e) { send("/result", { id: job.id, ok: false, error: String(e?.message || e) }); }
  }
  const mine = () => new Promise(r => { try { chrome.windows.getLastFocused({ windowTypes: ["normal"] }, w => { void chrome.runtime.lastError; r(!w || w.id === winId()); }); } catch (e) { r(true); } });
  window.vosBridgeState = { connected: false, at: 0 };
  (async function loop() {
    let wait = 2000;
    for (let i = 0; i < 30 && !window.vosBridgeKey; i++) await sleep(1000);
    KEY = window.vosBridgeKey || ""; if (!KEY) return;
    await sleep(3000);
    while (alive()) {
      if (!(await mine())) { await sleep(4000); continue; }
      try {
        const r = await fetch(URL0 + "/next?v=" + encodeURIComponent(window.vosVersion || ""), { headers: { "x-bento-key": KEY }, cache: "no-store" });
        wait = 2000;
        if (window.vosBridgeState) window.vosBridgeState = { connected: r.status !== 403, at: Date.now() };
        if (r.status === 200) run(await r.json());
        else if (r.status === 403) await sleep(60000);              // (a connector with another key: not ours)
      } catch (e) {
        if (window.vosBridgeState) window.vosBridgeState = { connected: false, at: Date.now() };
        await sleep(wait); wait = Math.min(wait * 2, 30000);
      }
    }
  })();
})();

});
