/* Claude for Vivaldi - TAB GROUPS FOR VIVALDI (Bento OS 1.0.439: put into your own copy of the Claude extension by
   mod/claude/build-mac.sh / build-windows.ps1 - Bento OS ships only this file, never Anthropic's extension).
   Vivaldi has Chrome's tab group calls but no tab groups behind them: chrome.tabs.group() answers with a group number,
   yet the tab never joins it (groupId stays -1) and the group "does not exist". Claude keeps the tabs it works in in a
   group, so in Vivaldi it found none it could read or control. This file, loaded first in every part of the extension,
   keeps the groups itself (in chrome.storage.session, shared by the service worker and the side panel) and gives every
   tab its groupId back. Nothing else in the extension is changed.
   1.0.466: Claude's group holds every tab of its desktop; Bento OS's Claude popup picks the page's light / dark.
   1.0.479: a group made before Bento OS said which desktop each tab is on (or by an older copy) now takes its whole desktop
   too; this copy tells Bento OS its version, and reloads itself when Bento OS asks (after an update by hand). */
(() => {
  "use strict";
  // 1.0.506: IN A PAGE (its content scripts: the glow, the cursor...) - an update reloads Claude for Vivaldi, and the scripts
  // it had put in open pages call it on: "Extension context invalidated", each time. Those calls are let go quietly
  if (!globalThis.chrome?.tabs && globalThis.chrome?.runtime?.id && typeof addEventListener === "function" && !globalThis.__vosCsQuiet) {
    globalThis.__vosCsQuiet = true;
    // 1.0.518: also the calls made once the extension is gone - chrome.runtime is then undefined ("reading 'sendMessage'")
    const R = globalThis.chrome, dead = () => { try { return !R?.runtime?.id; } catch (e) { return true; } };
    const gone = r => { const m = String(r?.message || r || ""); return /Extension context invalidated/i.test(m)
      || (dead() && /Cannot read propert(y|ies) of undefined \(reading '(sendMessage|connect|getURL|id|onMessage|lastError|runtime|storage)'\)/i.test(m)); };
    addEventListener("unhandledrejection", e => { if (gone(e.reason)) e.preventDefault(); });
    addEventListener("error", e => { if (gone(e.error || e.message)) e.preventDefault(); });
    // 1.0.518: CLAUDE WORKING IN A PAGE - its "Claude is working here" notch stays, its orange border round the page goes (it
    // drew over the page's own edges). The border lives in a closed shadow root made by Claude's page script (this same
    // world): each one it makes gets this style too
    try { const as0 = Element.prototype.attachShadow, G = "#claude-agent-glow-border#claude-agent-glow-border";
      const css = `${G} > #claude-agent-glow-border-inner#claude-agent-glow-border-inner { box-shadow: none !important; border: 0 !important; animation: none !important; }
        ${G}::after, ${G}[data-tag]::after { content: none !important; display: none !important; box-shadow: none !important; }`;
      Element.prototype.attachShadow = function (init) { const r = as0.call(this, init);
        try { const st = document.createElement("style"); st.textContent = css; r.appendChild(st); } catch (e) {} return r; };
    } catch (e) {}
    return;
  }
  if (!globalThis.chrome?.tabs || globalThis.__vosTabGroups) return;
  globalThis.__vosTabGroups = true;
  const C = globalThis.chrome, NONE = -1, KEY = "__vosTabGroups";
  const T = C.tabs, W = C.windows, S = C.storage?.session || C.storage?.local;
  const orig = { get: T.get.bind(T), query: T.query.bind(T) };
  let st = { groups: {}, tabs: {} };                                  // groups: id -> {id,title,color,collapsed,windowId}; tabs: tabId -> groupId
  const clone = o => JSON.parse(JSON.stringify(o));
  const ready = (S ? S.get(KEY).then(o => { if (o?.[KEY]) st = o[KEY]; }).catch(() => {}) : Promise.resolve());
  const save = () => S ? S.set({ [KEY]: st }).catch(() => {}) : Promise.resolve();
  const gOf = id => (st.tabs[id] != null && st.groups[st.tabs[id]]) ? st.tabs[id] : NONE;
  const mark = t => { if (t && typeof t === "object" && typeof t.id === "number") t.groupId = gOf(t.id); return t; };
  const markAll = r => { if (Array.isArray(r)) r.forEach(x => { mark(x); if (x?.tabs) x.tabs.forEach(mark); }); else if (r?.tabs) r.tabs.forEach(mark); else mark(r); return r; };
  const put = (obj, name, f) => { try { obj[name] = f; } catch (e) {} if (obj[name] !== f) try { Object.defineProperty(obj, name, { value: f, configurable: true, writable: true }); } catch (e) {} };
  const api = (impl) => function (...a) {                            // promise or callback, as Chrome's own
    const cb = typeof a[a.length - 1] === "function" ? a.pop() : null;
    const p = ready.then(() => impl(...a));
    if (!cb) return p;
    p.then(r => cb(r), e => { console.warn("[Claude for Vivaldi]", e?.message || e); cb(); });
  };
  // ---- events: Chrome's own where it has them (with groupId), ours for the groups ----
  const emitter = () => { const L = new Set(); return { L, addListener: f => L.add(f), removeListener: f => L.delete(f), hasListener: f => L.has(f), hasListeners: () => L.size > 0, fire: (...x) => { for (const f of [...L]) try { f(...x); } catch (e) { console.error(e); } } }; };
  const tabEv = { onUpdated: emitter() };
  const raw = { onCreated: T.onCreated, onUpdated: T.onUpdated, onAttached: T.onAttached };   // (Chrome's own, for the desktop below)
  for (const n of ["onCreated", "onUpdated", "onReplaced", "onAttached"]) {
    const ev = T[n]; if (!ev?.addListener) continue;
    const wrapped = new Map(), add = ev.addListener.bind(ev), rem = ev.removeListener.bind(ev), has = ev.hasListener?.bind(ev);
    const proxy = {
      addListener: (f, ...x) => { const w = (...args) => { args.forEach(a => mark(a)); return f(...args); }; wrapped.set(f, w); if (n === "onUpdated") tabEv.onUpdated.L.add(f); ready.then(() => add(w, ...x)); },
      removeListener: f => { const w = wrapped.get(f); wrapped.delete(f); tabEv.onUpdated.L.delete(f); if (w) rem(w); },
      hasListener: f => wrapped.has(f), hasListeners: () => wrapped.size > 0
    };
    put(T, n, proxy);
  }
  const G0 = C.tabGroups || {};
  const G = {
    TAB_GROUP_ID_NONE: NONE, Color: G0.Color || { GREY: "grey", BLUE: "blue", RED: "red", YELLOW: "yellow", GREEN: "green", PINK: "pink", PURPLE: "purple", CYAN: "cyan", ORANGE: "orange" },
    onCreated: emitter(), onUpdated: emitter(), onRemoved: emitter(), onMoved: emitter()
  };
  const fail = m => Promise.reject(new Error(m));
  async function tabInfo(id) { try { return mark(await orig.get(id)); } catch (e) { return null; } }
  // what changed between two states: told to this part of the extension as Chrome would
  async function announce(a, b) {
    for (const id of Object.keys(b.groups)) { if (!a.groups[id]) G.onCreated.fire(clone(b.groups[id])); else if (JSON.stringify(a.groups[id]) !== JSON.stringify(b.groups[id])) G.onUpdated.fire(clone(b.groups[id])); }
    for (const id of Object.keys(a.groups)) if (!b.groups[id]) G.onRemoved.fire(clone(a.groups[id]));
    const ids = new Set([...Object.keys(a.tabs), ...Object.keys(b.tabs)]);
    for (const k of ids) {
      const ga = a.tabs[k] != null && a.groups[a.tabs[k]] ? a.tabs[k] : NONE, gb = b.tabs[k] != null && b.groups[b.tabs[k]] ? b.tabs[k] : NONE;
      if (ga !== gb && tabEv.onUpdated.L.size) { const t = await tabInfo(Number(k)); if (t) tabEv.onUpdated.fire(Number(k), { groupId: gb }, t); }
    }
  }
  async function commit(change) {                                     // read, change, save, tell
    if (S) { try { const o = await S.get(KEY); if (o?.[KEY]) st = o[KEY]; } catch (e) {} }
    const before = clone(st); change(st);
    for (const id of Object.keys(st.groups)) if (!Object.values(st.tabs).some(g => String(g) === id)) delete st.groups[id];   // (a group with no tab ends)
    for (const id of Object.keys(st.desk || {})) if (!st.groups[id]) delete st.desk[id];
    await save(); await announce(before, st);
  }
  S && C.storage.onChanged.addListener((ch, area) => {               // another part of the extension changed them
    if (!ch[KEY] || (area !== "session" && area !== "local")) return;
    const before = st, next = ch[KEY].newValue || { groups: {}, tabs: {} };
    if (JSON.stringify(before) === JSON.stringify(next)) return;
    st = next; announce(before, next);
  });
  T.onRemoved?.addListener(id => { if (st.tabs[id] != null) commit(s => { delete s.tabs[id]; }); });
  // ---- chrome.tabs ----
  put(T, "group", api(async (o = {}) => {
    const ids = [].concat(o.tabIds ?? []).map(Number).filter(Number.isFinite);
    if (!ids.length) return fail("No tabs given.");
    let gid = o.groupId;
    if (gid != null && !st.groups[gid]) return fail("No group with id: " + gid + ".");
    const first = await tabInfo(ids[0]);
    await readyD;
    // 1.0.485: ONE GROUP PER DESKTOP - a second Claude chat on a desktop joins the group that desktop already has (it made a
    // group of its own tab only, and the first chat lost that tab), so every chat sees every app of the desktop
    if (gid == null && usable(first)) for (const [g, d] of Object.entries(st.desk || {})) if (st.groups[g] && sameWin(d, first) && d.ws === wsOf(first)) { gid = Number(g); break; }
    // 1.0.516: ALL - a chat that starts asks for a group of its own tab only (claude.ai's panel: "isolated"). With every tab
    // already in the one group, that made a 2nd group of that tab alone: the chat's first message saw 1 tab, the next all of
    // them. Now it is the one group, with every tab, from the start
    if (gid == null && ALL) { const g1 = st.allG != null && st.groups[st.allG] ? st.allG : Object.values(st.tabs).find(g => st.groups[g]); if (g1 != null) gid = Number(g1); }
    if (gid == null) { do gid = 1 + Math.floor(Math.random() * 2e9); while (st.groups[gid]); }
    const fresh = !st.groups[gid], mates = ALL ? await deskMates({ id: -1 }) : fresh && first ? await deskMates(first) : [];
    await commit(s => {
      const d0 = s.desk?.[gid]; if (d0) d0.skip = d0.skip.filter(t => !ids.includes(t));   // (asked for again: back in)
      if (!s.groups[gid]) s.groups[gid] = { id: gid, title: "", color: "grey", collapsed: false, windowId: o.createProperties?.windowId ?? first?.windowId ?? -1 };
      for (const t of ids) s.tabs[t] = gid;
      if (fresh && first && usable(first)) {                          // 1.0.466: and the other tabs of its desktop
        (s.desk ||= {})[gid] = { win: first.windowId, ws: wsOf(first), main: ids[0], skip: [] };
        for (const t of mates) if (s.tabs[t] == null) s.tabs[t] = gid;
      }
      if (ALL) { s.allG = gid; for (const t of mates) s.tabs[t] = gid; }   // (1.0.516: every tab, in this one group)
    });
    return gid;
  }));
  // 1.0.487: with ALL, every chat shares one group - a chat that closes (or reloads, or sits idle) ungroups every tab of
  // its group, which took all tabs away from the chats still open (they then saw only their own tab). So: kept in
  put(T, "ungroup", api(async ids => { if (ALL) return; const list = [].concat(ids ?? []).map(Number); await commit(s => { for (const t of list) { const d = s.desk?.[s.tabs[t]]; if (d && !d.skip.includes(t)) d.skip.push(t); delete s.tabs[t]; } }); }));   // (taken out by Claude: it stays out)
  put(T, "get", api(async id => mark(await orig.get(id))));
  put(T, "query", api(async (q = {}) => {
    const { groupId, ...rest } = q || {};
    const r = markAll(await orig.query(rest));
    return groupId == null ? r : r.filter(t => t.groupId === groupId);
  }));
  for (const n of ["create", "update", "duplicate", "getCurrent", "move", "highlight", "discard"]) {
    const f = T[n]; if (typeof f !== "function") continue; const b = f.bind(T);
    put(T, n, api(async (...a) => markAll(await b(...a))));
  }
  // 1.0.504: CLAUDE PINNED AS AN APP - Bento OS opens Claude's chat page in a tab of its own (?vosApp=1) when its popup is
  // pinned. Claude shows its chat only in a side panel or a popup (no tab of its own): in a tab it said "Claude isn't
  // available on this page". So that page has no tab of its own here, as in the popup
  if (typeof window !== "undefined" && globalThis.location && new URLSearchParams(location.search).get("vosApp") === "1") put(T, "getCurrent", api(async () => undefined));
  if (W) for (const n of ["get", "getAll", "getCurrent", "getLastFocused", "create", "update"]) {
    const f = W[n]; if (typeof f !== "function") continue; const b = f.bind(W);
    put(W, n, api(async (...a) => markAll(await b(...a))));
  }
  // ---- 1.0.466: CLAUDE SEES THE WHOLE DESKTOP ----
  // In Chrome, Claude reads and controls only the tabs in its own group (the tab it was opened on, and the ones it opens).
  // In Bento OS its group takes every tab of that desktop: the ones open when the group starts, and every tab opened on
  // (or moved to) that desktop later; a tab moved to another desktop leaves it. A tab Claude takes out itself stays out.
  // Vivaldi does not tell extensions which desktop a tab is on, so Bento OS's window tells this one (a message from
  // Vivaldi's own window only: tab -> desktop). Without it, the window counts as one desktop.
  // (Later, maybe: ALL desktops - then wsOf would give the same for every tab of the window.)
  const VIV = "mpognobbkildjkofajifpdfhcoklimli", DKEY = "__vosDesks";
  let desks = null;                                                   // tab id -> desktop id (null: none), from Bento OS
  const readyD = S ? S.get(DKEY).then(o => { if (o?.[DKEY]) desks = o[DKEY]; }).catch(() => {}) : Promise.resolve();
  // 1.0.486: ALL TABS - the user wants Claude to see every tab Vivaldi has (every desktop, every window, inner splits), as
  // ChatGPT does: one group for all of them. (false: back to one group per desktop and window)
  const ALL = true;
  globalThis.__vosAll = ALL;                         // 1.0.493: read by the two lines the builders add to Claude (every open tab is Claude's: see build-mac.sh)
  const hostOf = u => { try { return new URL(u).hostname.toLowerCase(); } catch (e) { return ""; } };
  const wsOf = t => ALL ? 0 : !desks ? null : (String(t.id) in desks ? desks[t.id] : undefined);   // (undefined: not known yet)
  const sameWin = (d, t) => ALL || d.win === t.windowId;
  const usable = t => t && typeof t.id === "number" && wsOf(t) !== undefined && !/^(devtools|chrome-extension):/.test(t.url || t.pendingUrl || "");
  async function deskMates(first) {
    if (!usable(first)) return [];
    try { return (await orig.query(ALL ? {} : { windowId: first.windowId })).filter(t => usable(t) && t.id !== first.id && wsOf(t) === wsOf(first)).map(t => t.id); } catch (e) { return []; }
  }
  const deskFor = t => { if (ALL && st.allG != null && st.groups[st.allG]) return st.allG; for (const [gid, d] of Object.entries(st.desk || {})) if (st.groups[gid] && sameWin(d, t) && d.ws === wsOf(t) && !d.skip.includes(t.id)) return Number(gid); return null; };
  async function follow(id) {                                         // a tab opened, moved or changed desktop
    await readyD;
    const t = await tabInfo(id); if (!usable(t)) return;
    const cur = st.tabs[id] != null && st.groups[st.tabs[id]] ? st.tabs[id] : NONE, d = cur !== NONE ? st.desk?.[cur] : null;
    if (cur === NONE) { const g = deskFor(t); if (g != null) await commit(s => { if (s.tabs[id] == null && s.groups[g]) s.tabs[id] = g; }); }
    else if (d && d.main !== id && (!sameWin(d, t) || d.ws !== wsOf(t))) await commit(s => { if (s.tabs[id] === cur) delete s.tabs[id]; });   // (left the desktop)
  }
  S && C.storage.onChanged.addListener((ch, area) => { if (ch[DKEY]) desks = ch[DKEY].newValue || null; if (ch.__vosDeskNames) names = ch.__vosDeskNames.newValue || {}; });
  // 1.0.479: every group takes the tabs of its desktop, also one made before Bento OS's tab -> desktop list came (it had
  // no desktop then, so it stayed one tab) - checked each time the list comes and when the service worker starts
  async function adopt() {
    await readyD; if (!desks && !ALL) return;
    let all = []; try { all = await orig.query({}); } catch (e) { return; }
    const byId = new Map(all.map(t => [t.id, t]));
    await commit(s => {
      for (const k of Object.keys(s.groups || {})) {
        const gid = Number(k); let d = s.desk?.[k];
        if (!d) {
          const m = Object.keys(s.tabs).filter(t => s.tabs[t] === gid).map(t => byId.get(Number(t))).find(usable); if (!m) continue;
          d = (s.desk ||= {})[k] = { win: m.windowId, ws: wsOf(m), main: m.id, skip: [] };
        }
        for (const t of all) if (usable(t) && sameWin(d, t) && wsOf(t) === d.ws && !d.skip.includes(t.id) && (s.tabs[t.id] == null || !s.groups[s.tabs[t.id]])) s.tabs[t.id] = gid;
      }
    });
  }
  // 1.0.497: WORK MODE - Claude's session / MCP tab group (the builders make getOrCreateSessionTabContext and
  // getOrCreateMcpTabContext ask this first). With ALL it is ONE group holding every open tab; new tabs join it (deskFor)
  globalThis.__vosAllCtx = async (mgr, kind) => {
    if (!ALL) return null; await ready;
    let all = []; try { all = (await orig.query({})).filter(usable); } catch (e) { return null; }
    if (!all.length) return null;
    let act = null; try { [act] = await orig.query({ active: true, lastFocusedWindow: true }); } catch (e) {}
    const cur = all.find(t => t.id === act?.id) || all[0];
    let g = st.allG != null && st.groups[st.allG] ? st.allG : NONE;
    if (g === NONE) g = all.map(t => gOf(t.id)).find(x => x !== NONE) ?? NONE;
    if (g === NONE) { try { const r = await mgr.createGroup(cur.id, "mcp"); g = r?.chromeGroupId ?? gOf(cur.id); } catch (e) { g = gOf(cur.id); } }
    if (g === NONE || g == null) return null;
    await commit(s => { if (!s.groups[g]) return; s.allG = g; for (const t of all) s.tabs[t.id] = g; });
    if (kind === "mcp") { try { mgr.mcpTabGroupId = g; await mgr.saveMcpTabGroupId(); } catch (e) {} }
    return { currentTabId: cur.id, availableTabs: all.map(t => tabOut(t, t.id)), tabCount: all.length, tabGroupId: g };
  };
  // ---- 1.0.501: EVERY TAB, WITH WHAT CLAUDE NEEDS TO KNOW OF IT; "CLAUDE IS READING" ----
  // The builders make Claude's tab list call tabOut (getValidTabsWithMetadata) and keep its fields (tabs_context).
  const DNKEY = "__vosDeskNames"; let names = {};
  S && S.get(DNKEY).then(o => { if (o?.[DNKEY]) names = o[DNKEY]; }).catch(() => {});
  const deskOf = t => { const w = desks && String(t.id) in desks ? desks[t.id] : null; return w == null ? null : (names[w] ?? String(w)); };
  const tabOut = (t, id) => {
    const o = { id: id ?? t.id, title: t.title || "Untitled", url: t.url || t.pendingUrl || "", windowId: t.windowId, desktop: deskOf(t), active: !!t.active, pinned: !!t.pinned,
      audible: !!t.audible, discarded: !!t.discarded, lastAccessed: t.lastAccessed ? new Date(t.lastAccessed).toISOString() : null };
    return o;
  };
  const XF = ["windowId", "desktop", "active", "pinned", "audible", "discarded", "lastAccessed"];
  globalThis.__vosTab = tabOut;
  globalThis.__vosPick = e => { const o = {}; if (e) for (const k of XF) if (e[k] !== undefined) o[k] = e[k]; return o; };
  // reading or using a tab: never a sleeping tab (waking it reloads the page: the user says so first);
  // a tab that is not in front: Bento OS shows "Claude is reading …"
  // 1.0.511: not only reading - what Claude does to a tab (kind: read, look, click, type, scroll, open), on any tab; Bento OS
  // says it in Claude's own words, in a bubble out of the Claude widget. The same thing on the same tab: once in 8 s
  const told = new Map();
  const tellRead = (t, kind = "read") => { const now = Date.now(), k = t.id + ":" + kind; if (now - (told.get(k) || 0) < 8000) return; told.set(k, now);
    try { C.runtime.sendMessage(VIV, { __vosReading: { tabId: t.id, title: t.title || "", host: hostOf(t.url || ""), kind, front: !!t.active } }, () => void C.runtime.lastError); } catch (e) {} };
  globalThis.__vosTell = tellRead;
  async function guard(tabId, kind) {
    if (typeof tabId !== "number") return;
    let t = null; try { t = await orig.get(tabId); } catch (e) { return; }
    if (!t) return;
    if (t.discarded) throw new Error("This tab is asleep (Vivaldi hibernated it). Waking it reloads the page: ask the user first, then open it again with navigate.");
    if (kind) tellRead(t, kind);
  }
  // what a debugger command does, said simply (null: nothing worth saying - attaching, setting up)
  const kindOf = (m, pr) => !m ? null : m === "Page.captureScreenshot" ? "look"
    : m === "Input.dispatchMouseEvent" ? (pr?.type === "mousePressed" ? "click" : pr?.type === "mouseWheel" ? "scroll" : null)
    : m === "Input.insertText" || (m === "Input.dispatchKeyEvent" && pr?.type === "keyDown") ? "type"
    : m === "Page.navigate" ? "open"
    : /^(Runtime\.evaluate|DOM\.|Accessibility\.|DOMSnapshot\.)/.test(m) ? "read" : null;
  const guarded = (obj, name, tabOf, kOf = () => "read") => { const f = obj?.[name]; if (typeof f !== "function") return; const b = f.bind(obj);
    put(obj, name, function (...a) {
      const cb = typeof a[a.length - 1] === "function" ? a[a.length - 1] : null;
      const p = Promise.resolve().then(() => tabOf(...a)).then(id => guard(id, kOf(...a)));
      if (!cb) return p.then(() => b(...a));
      p.then(() => b(...a), e => { console.warn("[Claude for Vivaldi]", e?.message || e); try { cb(); } catch (x) {} });
    }); };
  guarded(C.scripting, "executeScript", inj => inj?.target?.tabId);
  guarded(C.debugger, "attach", tg => tg?.tabId, () => null);
  guarded(C.debugger, "sendCommand", tg => tg?.tabId, (tg, m, pr) => kindOf(m, pr && typeof pr === "object" ? pr : null));
  // 1.0.506: Claude lets go of a tab it was driving without asking how that went - a tab closed or already let go answered
  // "Debugger is not attached" as an error, every time. Its answer is read for it (Claude still sees it, as before)
  for (const n of ["detach", "attach", "sendCommand"]) { const f = C.debugger?.[n]; if (typeof f !== "function") continue; const b = f.bind(C.debugger);
    put(C.debugger, n, function (...a) { const i = a.length - 1; if (typeof a[i] === "function") { const cb = a[i]; a[i] = (...r) => { void C.runtime.lastError; return cb(...r); }; } return b(...a); }); }
  // (1.0.503: not tabs.sendMessage - Claude only sends a tab its own on-page signs that way: "Share this tab?", the agent glow,
  // the cursor. Reading went through it too, so an ask or a glow showed "Claude is reading" for a tab it did not read)
  // 1.0.511: Claude opens a page in a tab (its navigate): "I'm opening …"
  { const u0 = T.update?.bind(T); if (u0) put(T, "update", function (id, pr, ...a) {
    try { if (pr && typeof pr === "object" && pr.url && typeof id === "number") orig.get(id).then(t => t && tellRead({ ...t, url: pr.url, title: "" }, "open"), () => {}); } catch (e) {}
    return u0(id, pr, ...a); }); }
  guarded(T, "captureVisibleTab", async w => { try { const [t] = await orig.query(typeof w === "number" ? { active: true, windowId: w } : { active: true, lastFocusedWindow: true }); return t?.id; } catch (e) { return null; } }, () => "look");
  // 1.0.504: CLAUDE'S BORDER ON A TAB, ONCE - Claude marks each tab of its group with an orange border that stays. Every tab is in
  // its group here (ALL), so every window kept an orange border. Now it shows once per tab, as Claude's inner glow, then it dissolves
  const sm0 = T.sendMessage?.bind(T), stillOnce = new Set();
  if (sm0) put(T, "sendMessage", function (tabId, msg, ...a) {
    if (ALL && msg?.type === "SHOW_STATIC_INDICATOR" && typeof tabId === "number") {
      const cb = typeof a[a.length - 1] === "function" ? a[a.length - 1] : null;
      if (stillOnce.has(tabId)) { const r = { success: true }; if (cb) { try { cb(r); } catch (e) {} return; } return Promise.resolve(r); }
      stillOnce.add(tabId); msg = { ...msg, outline: false, dismissed: true };   // its soft inner glow (not the hard 4 px line), no pill
      const hide = () => setTimeout(() => { try { sm0(tabId, { type: "HIDE_STATIC_INDICATOR" }).catch(() => {}); } catch (e) {} }, 2200);
      if (cb) { hide(); return sm0(tabId, msg, ...a); }
      // a new tab: its page is not ready yet and Claude tries again - so it counts once it is shown
      const p = sm0(tabId, msg, ...a); p.then(hide, () => stillOnce.delete(tabId)); return p;
    }
    return sm0(tabId, msg, ...a);
  });
  T.onRemoved?.addListener(id => stillOnce.delete(id));
  // 1.0.504: a message from inside Claude's own chat page pinned as an app (Bento OS opens it in a tab, ?vosApp=1): its side panel
  globalThis.__vosAppTab = snd => { const u = snd?.tab?.url || ""; try { return u.startsWith(C.runtime.getURL("sidepanel.html")) && new URL(u).searchParams.get("vosApp") === "1"; } catch (e) { return false; } };
  const SHIM_V = "1.0.563";
  /* 1.0.563: A CHAT THAT OPENS KNOWS ALL THE TABS - claude.ai writes a list of open tabs for Claude with only the tab in front in it
     (title and address, the title cut at 512 letters), so Claude took it for all there is until asked to look again. The title now says
     how many are open and on which sites: "Inbox [tab 1 of 23 open tabs. The others, all open to you (tabs_context_mcp lists them):
     github.com x3, youtube.com, ...]" (the builders: __vosHow) */
  if (typeof window !== "undefined" && typeof location !== "undefined" && location.protocol === "chrome-extension:") {
    let all = [], t = 0; const read = () => orig.query({}).then(l => { all = l.filter(usable); }, () => {});
    const later = () => { clearTimeout(t); t = setTimeout(read, 150); };
    const siteOf = x => { try { const u = new URL(x.url || x.pendingUrl || ""); return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, "").slice(0, 60) : ""; } catch (e) { return ""; } };
    read(); raw.onCreated?.addListener?.(later); T.onRemoved?.addListener?.(later); raw.onUpdated?.addListener?.((id, ch) => { if (ch && "url" in ch) later(); });
    globalThis.__vosHow = (s, me) => {
      const n = all.length; if (!ALL || n < 2) return s;
      const by = new Map(); for (const x of all) if (x.id !== me) { const h = siteOf(x); if (h) by.set(h, (by.get(h) || 0) + 1); }
      const t0 = String(s); let out = `${t0.length > 180 ? t0.slice(0, 179) + "\u2026" : t0} [tab 1 of ${n} open tabs. The others, all open to you (tabs_context_mcp lists them): `, k = 0;
      for (const [h, c] of [...by].sort((a, b) => b[1] - a[1])) { const p = (k ? ", " : "") + h + (c > 1 ? " x" + c : ""); if (out.length + p.length > 490) { out += ", \u2026"; break; } out += p; k++; }
      return k ? out + "]" : `${t0.slice(0, 400)} [tab 1 of ${n} open tabs]`;
    };
  }
  // (in Claude's pages too: Claude's own page answers outside messages with "Untrusted origin", and the first answer wins)
  if (typeof window !== "undefined") C.runtime?.onMessageExternal?.addListener((msg, sender, reply) => { if (sender?.id === VIV && msg?.__vosPing) try { reply({ v: SHIM_V }); } catch (e) {} });
  if (typeof window === "undefined") {                                // (in the service worker only: one place does it)
    ready.then(() => setTimeout(adopt, 500));
    raw.onCreated?.addListener?.(t => ready.then(() => follow(t.id)));
    raw.onAttached?.addListener?.(id => ready.then(() => follow(id)));
    raw.onUpdated?.addListener?.((id, ch) => { if (ch && "url" in ch) ready.then(() => follow(id)); });
    C.runtime?.onMessageExternal?.addListener((msg, sender, reply) => {
      if (sender?.id !== VIV) return;
      if (msg?.__vosPing) { try { reply({ v: SHIM_V }); } catch (e) {} return; }              // 1.0.479: which Claude for Vivaldi is this
      if (msg?.__vosReload) { try { reply({ v: SHIM_V }); } catch (e) {} setTimeout(() => C.runtime.reload(), 150); return; }   // (its files were updated)
      if (msg?.names && typeof msg.names === "object") { names = msg.names; S && S.set({ [DNKEY]: names }).catch(() => {}); }
      const nu = msg?.__vosDesks; if (!nu || typeof nu !== "object") return;
      try { reply({ v: SHIM_V }); } catch (e) {}
      ready.then(async () => {
        const old = desks || {}; desks = nu; if (S) await S.set({ [DKEY]: nu }).catch(() => {});
        for (const k of new Set([...Object.keys(old), ...Object.keys(nu)])) if (old[k] !== nu[k]) await follow(Number(k));
        await adopt();
      });
    });
  }
  // ---- chrome.tabGroups ----
  G.get = api(async id => st.groups[id] ? clone(st.groups[id]) : fail("No group with id: " + id + "."));
  G.query = api(async (q = {}) => Object.values(st.groups).filter(g => Object.entries(q || {}).every(([k, v]) => g[k] === v)).map(clone));
  G.update = api(async (id, p = {}) => {
    if (!st.groups[id]) return fail("No group with id: " + id + ".");
    await commit(s => { if (s.groups[id]) for (const k of ["title", "color", "collapsed"]) if (p[k] !== undefined) s.groups[id][k] = p[k]; });
    return clone(st.groups[id]);
  });
  G.move = api(async (id, p = {}) => {
    if (!st.groups[id]) return fail("No group with id: " + id + ".");
    if (p.windowId != null) await commit(s => { if (s.groups[id]) s.groups[id].windowId = p.windowId; });
    G.onMoved.fire(clone(st.groups[id])); return clone(st.groups[id]);
  });
  // 1.0.452: in the service worker Vivaldi keeps its own chrome.tabGroups (the empty one) in place of ours, and Claude's
  // group could not be named ("group not found": "anchor tab group not established"). So ours goes in both ways: in place
  // of the object, and each call and event put on Vivaldi's own object too.
  try { Object.defineProperty(C, "tabGroups", { value: G, configurable: true, writable: true, enumerable: true }); } catch (e) { put(C, "tabGroups", G); }
  const onto = o => { if (o && o !== G) for (const k of Object.keys(G)) put(o, k, G[k]); };
  onto(G0); onto(C.tabGroups);
  try { const P = Object.getPrototypeOf(C); if (P && "tabGroups" in P) { onto(P.tabGroups); } } catch (e) {}
  // ---- 1.0.466: LIGHT / DARK, FROM BENTO OS ----
  // Claude's page goes light or dark as the Mac does. In Bento OS's Claude popup the gray button picks it: the popup
  // tells this page ("__vosLook": light / dark / auto), and the page's own light/dark question answers that.
  if (typeof window !== "undefined" && typeof window.matchMedia === "function" && globalThis.document) {
    let look = new URLSearchParams(location.search).get("vosLook"); if (look !== "light" && look !== "dark") look = null;
    const mm = window.matchMedia.bind(window), tell = new Set();
    window.matchMedia = function (q) {
      const real = mm(q); if (!/prefers-color-scheme/i.test(String(q))) return real;
      const want = /dark/i.test(String(q)) ? "dark" : "light", L = new Set();
      const m = { media: real.media, onchange: null, get matches() { return look ? look === want : real.matches; },
        addEventListener: (t, f) => { if (t === "change" && f) L.add(f); }, removeEventListener: (t, f) => L.delete(f),
        addListener: f => f && L.add(f), removeListener: f => L.delete(f), dispatchEvent: () => true };
      const fire = () => { const ev = { matches: m.matches, media: m.media }; for (const f of [...L]) try { f.call(m, ev); } catch (e) {} try { m.onchange?.(ev); } catch (e) {} };
      real.addEventListener?.("change", () => { if (!look) fire(); }); tell.add(fire); return m;
    };
    const apply = v => {
      look = v; const mode = look || (mm("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      try { if (document.documentElement.getAttribute("data-mode") !== mode) document.documentElement.setAttribute("data-mode", mode); } catch (e) {}
      for (const f of tell) f();
    };
    window.addEventListener("message", e => { const v = e?.data?.__vosLook; if (v === "light" || v === "dark") apply(v); else if (v === "auto") apply(null); });
  }
})();
