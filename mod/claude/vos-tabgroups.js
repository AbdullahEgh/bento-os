/* Claude for Vivaldi - TAB GROUPS FOR VIVALDI (Bento OS 1.0.439: put into your own copy of the Claude extension by
   mod/claude/build-mac.sh / build-windows.ps1 - Bento OS ships only this file, never Anthropic's extension).
   Vivaldi has Chrome's tab group calls but no tab groups behind them: chrome.tabs.group() answers with a group number,
   yet the tab never joins it (groupId stays -1) and the group "does not exist". Claude keeps the tabs it works in in a
   group, so in Vivaldi it found none it could read or control. This file, loaded first in every part of the extension,
   keeps the groups itself (in chrome.storage.session, shared by the service worker and the side panel) and gives every
   tab its groupId back. Nothing else in the extension is changed. */
(() => {
  "use strict";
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
    if (gid == null) { do gid = 1 + Math.floor(Math.random() * 2e9); while (st.groups[gid]); }
    await commit(s => {
      if (!s.groups[gid]) s.groups[gid] = { id: gid, title: "", color: "grey", collapsed: false, windowId: o.createProperties?.windowId ?? first?.windowId ?? -1 };
      for (const t of ids) s.tabs[t] = gid;
    });
    return gid;
  }));
  put(T, "ungroup", api(async ids => { const list = [].concat(ids ?? []).map(Number); await commit(s => { for (const t of list) delete s.tabs[t]; }); }));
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
  if (W) for (const n of ["get", "getAll", "getCurrent", "getLastFocused", "create", "update"]) {
    const f = W[n]; if (typeof f !== "function") continue; const b = f.bind(W);
    put(W, n, api(async (...a) => markAll(await b(...a))));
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
})();
