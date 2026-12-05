// Bento OS 1.0.462: Vivaldi's own icon becomes Bento OS's (the custom icon macOS keeps for any app - as Finder's Get Info >
// paste does: nothing in Vivaldi's program or its Info.plist changes). osascript -l JavaScript set-icon.js <icns> <app>
ObjC.import('AppKit');
function run(argv) {
  var img = $.NSImage.alloc.initWithContentsOfFile(argv[0]);
  if (!img || img.isNil()) return "no image";
  return $.NSWorkspace.sharedWorkspace.setIconForFileOptions(img, argv[1], 0) ? "ok" : "failed";
}
