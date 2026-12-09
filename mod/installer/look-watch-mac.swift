// Bento OS 1.0.499 - LOOK WATCH (macOS). A tiny background helper (LaunchAgent com.vivaldios.look, no window, no Dock icon):
// macOS tells every app when its Light / Dark switches - by the toggle in Control Center or System Settings, and by Auto
// at sunset and sunrise. Each time, this runs  auto-update-mac.sh icon <light|dark>  so Vivaldi's Bento OS icon follows
// within seconds. Built by Build Release (universal), put in ~/Library/Application Support/Vivaldi/VivaldiOS by the installer.
// Usage: look-watch <path to auto-update-mac.sh>
import AppKit

// 1.0.512: "look-watch --nudge" - after Vivaldi gets its new icon, tell the Mac's apps the look changed: the Dock draws the
// icon again (it redraws on the switch itself, before the new icon is on - and so showed the other look's icon). No Dock restart.
if CommandLine.arguments.count > 1 && CommandLine.arguments[1] == "--nudge" {
  DistributedNotificationCenter.default().postNotificationName(Notification.Name("AppleInterfaceThemeChangedNotification"), object: nil, userInfo: nil, deliverImmediately: true)
  exit(0)
}
guard CommandLine.arguments.count > 1 else { FileHandle.standardError.write("usage: look-watch <auto-update-mac.sh>\n".data(using: .utf8)!); exit(2) }
let script = CommandLine.arguments[1]
let app = NSApplication.shared
app.setActivationPolicy(.prohibited)

func look() -> String {
  // the Mac's look as apps get it (read fresh each time: Dark is written as AppleInterfaceStyle, Auto at night too)
  CFPreferencesAppSynchronize(kCFPreferencesAnyApplication)
  if let s = CFPreferencesCopyAppValue("AppleInterfaceStyle" as CFString, kCFPreferencesAnyApplication) as? String, s == "Dark" { return "dark" }
  return app.effectiveAppearance.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? "dark" : "light"
}

var last = ""
var pending: DispatchWorkItem?
func tell(_ why: String) {
  pending?.cancel()
  let w = DispatchWorkItem {                     // (a moment later: the switch notes itself first)
    let m = look()
    if m == last && why == "timer" { return }
    last = m
    let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/bash"); p.arguments = [script, "icon", m]
    try? p.run()
  }
  pending = w
  DispatchQueue.main.asyncAfter(deadline: .now() + 0.4, execute: w)
}

DistributedNotificationCenter.default().addObserver(forName: Notification.Name("AppleInterfaceThemeChangedNotification"), object: nil, queue: .main) { _ in tell("switch") }
let kvo = app.observe(\.effectiveAppearance, options: [.new]) { _, _ in DispatchQueue.main.async { tell("appearance") } }
// (a safety net, in case a notification is ever missed: look again every minute, act only on a change)
Timer.scheduledTimer(withTimeInterval: 60, repeats: true) { _ in tell("timer") }
tell("start")
withExtendedLifetime(kvo) { app.run() }
