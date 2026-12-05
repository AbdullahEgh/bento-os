// 1.0.433: Vivaldi's settings of this package, for the open Vivaldi to set by itself (js/launchpad.js: liveSettings) -
// an update that brings other settings no longer closes Vivaldi. Made on this computer at install time, never shipped.
// Usage: osascript -l JavaScript live-settings-mac.js <packageDir> <userDataDir> <personalDir> <out.json> <stamp>
ObjC.import("Foundation");

function run(argv) {
  const [pkg, userData, personal, out, stamp] = argv;
  const fm = $.NSFileManager.defaultManager;
  const exists = p => fm.fileExistsAtPath(p);
  const read = p => $.NSString.stringWithContentsOfFileEncodingError(p, 4, null).js;
  const write = (p, s) => { if (!$(s).writeToFileAtomicallyEncodingError(p, true, 4, null)) throw new Error("cannot write " + p); };
  const cfg = JSON.parse(read(pkg + "/settings/vivaldi-os-settings.json"));
  const set = Object.assign({}, cfg.set || {});
  // your own settings (web panels, workspaces, ...) over the mod's, when personal/ is there (as apply-settings-mac.js)
  if (personal && exists(personal + "/personal-settings.json")) Object.assign(set, JSON.parse(read(personal + "/personal-settings.json")).set || {});
  // the default setup's later additions not yet on this computer: set by the open Vivaldi, then marked done here
  const wpDir = userData + "/VivaldiOS", updMark = wpDir + "/updates-once.done";
  const done = exists(updMark) ? read(updMark).split("\n").filter(Boolean) : [];
  const pending = (cfg.updatesOnce || []).filter(u => !done.includes(u.id));
  if (pending.length) write(updMark, done.concat(pending.map(u => u.id)).join("\n") + "\n");
  write(out, JSON.stringify({ stamp, set, reset: cfg.reset || [], themeIds: cfg.themeIds || [], systemThemes: cfg.systemThemes || [], osChains: cfg.osChains || [], updatesOnce: pending }));
  return "settings for the open Vivaldi: " + Object.keys(set).length + " groups" + (pending.length ? ", " + pending.length + " additions" : "");
}
