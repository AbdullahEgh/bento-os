/* Bento OS Connector (1.0.454) - lets Claude (the Claude app, through MCP) use Bento OS: its apps, desktops, split view,
   tabs. No npm packages: Claude's own Node runs it, on a Mac and on Windows.
   How: Claude talks to this over stdio (MCP). Bento OS, in Vivaldi, asks this for work at http://127.0.0.1:47117 and
   answers there. Only Bento OS can: it sends the key the installer made (VivaldiOS/bridge.key in Vivaldi's folder) and
   comes from Vivaldi's own window (no web page can pass for it: they always send their Origin). A second copy of this (say, Claude Code and the Claude app at once)
   passes its work to the first one, with the same key. */
"use strict";
const http = require("http"), fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto");
const PORT = 47117, HOST = "127.0.0.1", VIVALDI_UI = "chrome-extension://mpognobbkildjkofajifpdfhcoklimli", VERSION = "1.0.454";
const log = (...a) => { try { process.stderr.write("[bento] " + a.join(" ") + "\n"); } catch (e) {} };

// ---- the key (made by the Bento OS installer) ----
function keyFile() {
  if (process.env.BENTO_KEY_FILE) return process.env.BENTO_KEY_FILE;      // (a test copy of Vivaldi)
  const home = os.homedir();
  if (process.platform === "darwin") return path.join(home, "Library", "Application Support", "Vivaldi", "VivaldiOS", "bridge.key");
  if (process.platform === "win32") return path.join(process.env.LOCALAPPDATA || path.join(home, "AppData", "Local"), "Vivaldi", "User Data", "VivaldiOS", "bridge.key");
  return path.join(home, ".config", "vivaldi", "VivaldiOS", "bridge.key");
}
const readKey = () => { try { return fs.readFileSync(keyFile(), "utf8").trim(); } catch (e) { return ""; } };
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y); };

// ---- the tools (Bento OS does them; this only passes them on) ----
const S = (props, req = []) => ({ type: "object", properties: props, required: req, additionalProperties: false });
const str = d => ({ type: "string", description: d }), num = d => ({ type: "number", description: d }), bool = d => ({ type: "boolean", description: d });
const TOOLS = [
  { name: "bento_status", description: "Is Bento OS (in Vivaldi) connected? Its version, the desktop in front and the app in front.", inputSchema: S({}) },
  { name: "list_tabs", description: "Every open tab/app window in Vivaldi: id, title, URL, desktop, pinned, which one is in front.", inputSchema: S({ desktop: str("Only this desktop (name or id). Leave out for all.") }) },
  { name: "open_url", description: "Open a web page as a Bento OS app window (a new tab).", inputSchema: S({ url: str("http(s) URL to open"), desktop: str("Desktop to open it on (name or id). Default: the one in front."), background: bool("Open without bringing it to the front.") }, ["url"]) },
  { name: "focus_tab", description: "Bring a tab/app window to the front (switches to its desktop).", inputSchema: S({ tabId: num("Tab id from list_tabs") }, ["tabId"]) },
  { name: "close_tab", description: "Close a tab/app window.", inputSchema: S({ tabId: num("Tab id from list_tabs") }, ["tabId"]) },
  { name: "list_apps", description: "The apps on the Bento OS Launchpad (name, URL, folder).", inputSchema: S({}) },
  { name: "open_app", description: "Open a Launchpad app by name (brings it to the front if it is already open).", inputSchema: S({ name: str("App name as on the Launchpad, e.g. Gmail"), desktop: str("Desktop to open it on (name or id). Default: the one in front.") }, ["name"]) },
  { name: "list_desktops", description: "Bento OS desktops (Vivaldi workspaces): id, name, how many apps, which one is in front.", inputSchema: S({}) },
  { name: "switch_desktop", description: "Go to a desktop.", inputSchema: S({ desktop: str("Desktop name or id") }, ["desktop"]) },
  { name: "create_desktop", description: "Make a new desktop (a set of apps), optionally opening apps or URLs on it.", inputSchema: S({ name: str("Name of the new desktop"), apps: { type: "array", items: { type: "string" }, description: "Launchpad app names or URLs to open on it" }, go: bool("Switch to it afterwards (default true)") }, ["name"]) },
  { name: "move_to_desktop", description: "Move a tab/app window to another desktop.", inputSchema: S({ tabId: num("Tab id from list_tabs"), desktop: str("Desktop name or id") }, ["tabId", "desktop"]) },
  { name: "split_view", description: "Show two or more tabs/apps side by side (Bento OS split view).", inputSchema: S({ tabIds: { type: "array", items: { type: "number" }, minItems: 2, description: "Tab ids, left to right" } }, ["tabIds"]) },
  { name: "show_desktop", description: "Move all app windows aside to show the desktop (again: bring them back).", inputSchema: S({}) },
  { name: "notify", description: "Show a Bento OS notification in Vivaldi.", inputSchema: S({ title: str("Title"), text: str("Message") }, ["title"]) },
  { name: "set_appearance", description: "Light or dark look.", inputSchema: S({ mode: { type: "string", enum: ["light", "dark"] } }, ["mode"]) },
];

// ---- the bridge: work waits here until Bento OS takes it ----
const queue = [], waiting = new Map();   // queue: jobs for Bento; waiting: job id -> {resolve, timer}
let poller = null, lastSeen = 0;          // poller: Bento's open request (long poll)
function giveWork() {
  if (!poller || !queue.length) return;
  const { res } = poller; poller = null; clearTimeout(res.__t);
  const job = queue.shift(); send(res, 200, job);
}
function runInBento(tool, args, ms = 30000) {
  return new Promise(resolve => {
    const id = crypto.randomBytes(8).toString("hex");
    const timer = setTimeout(() => { waiting.delete(id); const i = queue.findIndex(j => j.id === id); if (i >= 0) queue.splice(i, 1);
      resolve({ ok: false, error: Date.now() - lastSeen < 40000 ? "Bento OS did not answer in time." : "Bento OS is not connected: open Vivaldi (with Bento OS 1.0.454 or newer)." }); }, ms);
    waiting.set(id, { resolve, timer });
    queue.push({ id, tool, args: args || {} }); giveWork();
    if (!poller && Date.now() - lastSeen > 40000) setTimeout(() => { if (waiting.has(id) && !poller && Date.now() - lastSeen > 40000) { clearTimeout(timer); waiting.delete(id); const i = queue.findIndex(j => j.id === id); if (i >= 0) queue.splice(i, 1);
      resolve({ ok: false, error: "Bento OS is not connected: open Vivaldi (with Bento OS 1.0.454 or newer)." }); } }, 4000);
  });
}
function send(res, code, obj, origin) {
  const h = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  if (origin === VIVALDI_UI) { h["Access-Control-Allow-Origin"] = origin; h["Access-Control-Allow-Headers"] = "content-type, x-bento-key"; h["Access-Control-Allow-Methods"] = "GET, POST"; }
  res.writeHead(code, h); res.end(obj === undefined ? "" : JSON.stringify(obj));
}
const body = req => new Promise(r => { let d = ""; req.on("data", c => { d += c; if (d.length > 4e6) req.destroy(); }); req.on("end", () => { try { r(JSON.parse(d || "{}")); } catch (e) { r(null); } }); });

let owner = false;
const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin || "", key = readKey(), url = new URL(req.url, "http://x");
  if (req.method === "OPTIONS") return origin === VIVALDI_UI ? send(res, 204, undefined, origin) : send(res, 403, { error: "no" });
  if (!same(req.headers["x-bento-key"] || "", key)) return send(res, 403, { error: "bad key" }, origin);
  // Vivaldi's own window (Bento OS): no Origin, and the browser marks it its own (sec-fetch-site: none). A web page always
  // sends its Origin, so none can pass for it. Another copy of this connector: no browser headers at all.
  const fromBento = origin === VIVALDI_UI || (!origin && req.headers["sec-fetch-site"] === "none");
  const fromPeer = !origin && !req.headers["sec-fetch-site"] && !req.headers["sec-fetch-mode"];
  if (url.pathname === "/next" && req.method === "GET" && fromBento) {     // Bento OS asks for work
    lastSeen = Date.now();
    if (poller) { const old = poller.res; clearTimeout(old.__t); send(old, 204, undefined, origin); }
    poller = { res }; res.__t = setTimeout(() => { if (poller?.res === res) { poller = null; send(res, 204, undefined, origin); } }, 25000);
    req.on("close", () => { if (poller?.res === res) poller = null; });
    if (url.searchParams.get("v")) bentoVersion = url.searchParams.get("v");
    return giveWork();
  }
  if (url.pathname === "/result" && req.method === "POST" && fromBento) {  // Bento OS answers
    lastSeen = Date.now();
    const b = await body(req); const w = b && waiting.get(b.id);
    if (w) { waiting.delete(b.id); clearTimeout(w.timer); w.resolve(b); }
    return send(res, 200, { ok: true }, origin);
  }
  if (url.pathname === "/call" && req.method === "POST" && fromPeer) {                  // another copy of this connector
    const b = await body(req); if (!b || typeof b.tool !== "string") return send(res, 400, { error: "bad call" });
    return send(res, 200, await runInBento(b.tool, b.args));
  }
  send(res, 404, { error: "not here" }, origin);
});
let bentoVersion = "";
server.on("error", e => { if (e.code === "EADDRINUSE") { owner = false; log("another Bento OS Connector has the bridge; this one passes work to it"); } else log("bridge:", e.message); });
server.listen(PORT, HOST, () => { owner = true; log("bridge on", HOST + ":" + PORT); });
setInterval(() => { if (!owner) server.listen(PORT, HOST); }, 15000).unref();          // (the first copy closed: take over)

function viaOwner(tool, args) {
  return new Promise(resolve => {
    const data = JSON.stringify({ tool, args }), key = readKey();
    const rq = http.request({ host: HOST, port: PORT, path: "/call", method: "POST", headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(data), "X-Bento-Key": key }, timeout: 35000 }, rs => {
      let d = ""; rs.on("data", c => d += c); rs.on("end", () => { try { resolve(JSON.parse(d)); } catch (e) { resolve({ ok: false, error: "The Bento OS bridge answered badly (" + rs.statusCode + ")." }); } });
    });
    rq.on("error", e => resolve({ ok: false, error: "Bento OS bridge: " + e.message })); rq.on("timeout", () => rq.destroy(new Error("no answer")));
    rq.end(data);
  });
}

// ---- MCP over stdio (JSON-RPC 2.0, one message a line) ----
const out = m => process.stdout.write(JSON.stringify(m) + "\n");
async function handle(m) {
  const { id, method, params } = m;
  const reply = result => id !== undefined && out({ jsonrpc: "2.0", id, result });
  const fail = (code, message) => id !== undefined && out({ jsonrpc: "2.0", id, error: { code, message } });
  switch (method) {
    case "initialize":
      return reply({ protocolVersion: params?.protocolVersion || "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "bento-os", version: VERSION },
        instructions: "Bento OS turns Vivaldi into a desktop: apps (web apps) in windows, desktops (sets of apps), a Launchpad, split view. Use these tools to open, arrange and organise the user's apps and desktops. list_tabs / list_apps / list_desktops first to find ids and names." });
    case "ping": return reply({});
    case "tools/list": return reply({ tools: TOOLS });
    case "tools/call": {
      const name = params?.name, t = TOOLS.find(x => x.name === name);
      if (!t) return fail(-32602, "Unknown tool: " + name);
      if (!readKey()) return reply({ content: [{ type: "text", text: "Bento OS is not set up on this computer (no bridge key): install or update Bento OS (1.0.454 or newer)." }], isError: true });
      const r = owner ? await runInBento(name, params.arguments || {}) : await viaOwner(name, params.arguments || {});
      const text = r?.ok ? (typeof r.result === "string" ? r.result : JSON.stringify(r.result, null, 1)) : (r?.error || "Bento OS could not do that.");
      return reply({ content: [{ type: "text", text }], isError: !r?.ok });
    }
    default:
      if (method?.startsWith("notifications/")) return;
      return fail(-32601, "Method not found: " + method);
  }
}
let buf = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", c => { buf += c; let i; while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue;
  let m; try { m = JSON.parse(line); } catch (e) { out({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }); continue; }
  for (const x of Array.isArray(m) ? m : [m]) handle(x).catch(e => x.id !== undefined && out({ jsonrpc: "2.0", id: x.id, error: { code: -32603, message: String(e?.message || e) } })); } });
process.stdin.on("end", () => process.exit(0));
