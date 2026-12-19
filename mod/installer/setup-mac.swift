// Bento OS - the setup window for macOS ("Install Bento OS.app", built by Build Release.command).
// The Mac twin of setup-windows.ps1: what Bento OS is, what it changes, one Install button, the steps ticking off,
// and a clear Done or error. The work itself is "Install Bento OS (Mac).command" (inside the app), run hidden.
//   --render-icon <file.png>   draws the app's icon (the build uses it), then quits
import AppKit

let res = Bundle.main.resourcePath ?? "."
let installer = res + "/Install Bento OS (Mac).command"
let bentoVersion = ((try? String(contentsOfFile: res + "/mod/VERSION", encoding: .utf8)) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
let vivaldiWindow = "/Applications/Vivaldi.app/Contents/Frameworks/Vivaldi Framework.framework/Versions/Current/Resources/vivaldi/window.html"

// the badge: Bento's mark from the tab bar's Bento button (floating-tile.js BENTO_SLOTS, 18x18, radius 1.9): one tall
// tile, two stacked, in one colour
func drawBento(in r: NSRect, color: NSColor) {
  let k = r.width / 18.0
  let tiles: [(CGFloat, CGFloat, CGFloat, CGFloat)] = [(1.5, 1.5, 6.6, 15), (9.6, 1.5, 6.9, 6.75), (9.6, 9.75, 6.9, 6.75)]
  color.setFill()
  for t in tiles {
    // (y from the top, like the SVG)
    let rr = NSRect(x: r.minX + t.0 * k, y: r.maxY - (t.1 + t.3) * k, width: t.2 * k, height: t.3 * k)
    NSBezierPath(roundedRect: rr, xRadius: 1.9 * k, yRadius: 1.9 * k).fill()
  }
}

final class BentoView: NSView { override func draw(_ dirtyRect: NSRect) { drawBento(in: bounds, color: .labelColor) } }

if CommandLine.arguments.count == 3 && CommandLine.arguments[1] == "--render-icon" {
  // the app icon: the bento on a white rounded square (macOS icon grid: 824 of 1024, centred)
  let n = 1024
  let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: n, pixelsHigh: n, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
  NSGraphicsContext.saveGraphicsState(); NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
  let plate = NSRect(x: 100, y: 100, width: 824, height: 824)
  let sh = NSShadow(); sh.shadowBlurRadius = 24; sh.shadowOffset = NSSize(width: 0, height: -10); sh.shadowColor = NSColor(white: 0, alpha: 0.25)
  NSGraphicsContext.saveGraphicsState(); sh.set()
  NSColor.white.setFill(); NSBezierPath(roundedRect: plate, xRadius: 185, yRadius: 185).fill()
  NSGraphicsContext.restoreGraphicsState()
  drawBento(in: plate.insetBy(dx: 170, dy: 170), color: NSColor(srgbRed: 0.11, green: 0.11, blue: 0.12, alpha: 1))
  NSGraphicsContext.restoreGraphicsState()
  try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: CommandLine.arguments[2]))
  exit(0)
}

final class Setup: NSObject, NSApplicationDelegate, NSWindowDelegate {
  var win: NSWindow!
  var whatTitle: NSTextField!, what: NSTextField!, status: NSTextField!
  var steps: [NSTextField] = []
  var stepNames = ["Find Vivaldi", "Close Vivaldi (your tabs come back)", "Add Bento OS", "Set the look and settings", "Open Bento OS"]
  var main: NSButton!, close: NSButton!, remove: NSButton!, settings: NSButton!, own: NSButton!
  var details: NSScrollView!, detailsText: NSTextView!
  var proc: Process?
  var out = "", seen = 0, job = "install", mode = "ready"   // ready / novivaldi / running / done / failed

  func label(_ s: String, _ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, _ f: NSFont, _ c: NSColor) -> NSTextField {
    let l = NSTextField(wrappingLabelWithString: s)
    l.frame = NSRect(x: x, y: 600 - y - h, width: w, height: h); l.font = f; l.textColor = c
    win.contentView!.addSubview(l); return l
  }

  func applicationDidFinishLaunching(_ n: Notification) {
    win = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 520, height: 600), styleMask: [.titled, .closable, .miniaturizable], backing: .buffered, defer: false)
    win.title = "Bento OS Setup"; win.delegate = self; win.isReleasedWhenClosed = false
    let logo = BentoView(frame: NSRect(x: 32, y: 600 - 28 - 56, width: 56, height: 56)); win.contentView!.addSubview(logo)
    _ = label("Bento OS", 104, 24, 380, 34, .systemFont(ofSize: 26, weight: .bold), .labelColor)
    _ = label("Vivaldi as a desktop" + (bentoVersion.isEmpty ? "" : "  ·  version \(bentoVersion)"), 105, 60, 380, 20, .systemFont(ofSize: 13), .secondaryLabelColor)
    _ = label("Floating windows with Mac-style buttons, desktops and Mission Control, a Launchpad for your apps, and a dock-style tab bar.", 32, 104, 456, 40, .systemFont(ofSize: 13.5), .labelColor)
    whatTitle = label("What it changes", 32, 158, 456, 20, .systemFont(ofSize: 13.5, weight: .semibold), .labelColor)
    what = label("•  Adds Bento OS to Vivaldi (Vivaldi's own files are backed up)\n" +
                 "•  Sets its look: themes, wallpaper and tab bar\n" +
                 "•  Keeps your tabs, bookmarks, passwords and history\n" +
                 "•  Vivaldi may close for a moment; it opens again with your tabs\n" +
                 "•  After a Vivaldi update, run this again", 32, 182, 456, 110, .systemFont(ofSize: 13), .secondaryLabelColor)
    for i in 0..<5 { let l = label("○   " + stepNames[i], 40, 176 + CGFloat(i) * 30, 440, 22, .systemFont(ofSize: 13.5), .secondaryLabelColor); l.isHidden = true; steps.append(l) }
    status = label("", 32, 336, 456, 64, .systemFont(ofSize: 13), .labelColor)

    detailsText = NSTextView(frame: NSRect(x: 0, y: 0, width: 440, height: 88))
    detailsText.isEditable = false; detailsText.font = .monospacedSystemFont(ofSize: 10.5, weight: .regular); detailsText.textContainerInset = NSSize(width: 4, height: 4)
    details = NSScrollView(frame: NSRect(x: 32, y: 600 - 404 - 92, width: 456, height: 92))
    details.documentView = detailsText; details.hasVerticalScroller = true; details.borderType = .bezelBorder; details.isHidden = true
    win.contentView!.addSubview(details)

    main = NSButton(title: "Install Bento OS", target: self, action: #selector(mainClick))
    main.bezelStyle = .rounded; main.controlSize = .large; main.keyEquivalent = "\r"
    main.frame = NSRect(x: 28, y: 22, width: 308, height: 40)
    close = NSButton(title: "Close", target: self, action: #selector(closeClick))
    close.bezelStyle = .rounded; close.controlSize = .large; close.keyEquivalent = "\u{1b}"
    close.frame = NSRect(x: 340, y: 22, width: 152, height: 40)
    remove = NSButton(title: "Remove Bento OS", target: self, action: #selector(removeClick))
    remove.isBordered = false; remove.contentTintColor = .secondaryLabelColor; remove.font = .systemFont(ofSize: 12)
    remove.frame = NSRect(x: 30, y: 72, width: 130, height: 20); remove.alignment = .left
    settings = NSButton(title: "Open App Management settings", target: self, action: #selector(settingsClick))
    settings.bezelStyle = .rounded; settings.frame = NSRect(x: 28, y: 600 - 404 - 30, width: 260, height: 28); settings.isHidden = true
    own = NSButton(title: "I'll install Vivaldi myself", target: self, action: #selector(ownClick))   // 1.0.583: the other choice: its download page
    own.isBordered = false; own.contentTintColor = .secondaryLabelColor; own.font = .systemFont(ofSize: 12)
    own.frame = NSRect(x: 30, y: 72, width: 220, height: 20); own.alignment = .left; own.isHidden = true
    for b in [main!, close!, remove!, settings!, own!] { win.contentView!.addSubview(b) }

    showReady()
    NotificationCenter.default.addObserver(forName: NSApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
      if self?.mode == "novivaldi" { self?.showReady() }   // (back from installing Vivaldi)
    }
    win.center(); win.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true)
  }

  func showReady() {
    if FileManager.default.fileExists(atPath: vivaldiWindow) {
      mode = "ready"; main.title = "Install Bento OS"; main.isEnabled = true; remove.isHidden = false; own.isHidden = true
      status.stringValue = ""
    } else {
      mode = "novivaldi"; main.title = "Install Vivaldi for me"; main.isEnabled = true; remove.isHidden = true; own.isHidden = false
      status.textColor = .labelColor
      status.stringValue = "Bento OS runs inside the Vivaldi browser, and Vivaldi isn't in your Applications folder yet. This window can install it for you (free, from vivaldi.com)."
    }
  }

  func setStep(_ i: Int, _ state: String) {
    let l = steps[i], n = stepNames[i]
    switch state {
    case "now":  l.stringValue = "◉   \(n)…"; l.textColor = .controlAccentColor; l.font = .systemFont(ofSize: 13.5, weight: .semibold)
    case "done": l.stringValue = "✓   \(n)"; l.textColor = .systemGreen; l.font = .systemFont(ofSize: 13.5)
    case "fail": l.stringValue = "✕   \(n)"; l.textColor = .systemRed; l.font = .systemFont(ofSize: 13.5, weight: .semibold)
    default:     l.stringValue = "○   \(n)"; l.textColor = .secondaryLabelColor; l.font = .systemFont(ofSize: 13.5)
    }
  }

  func start(_ kind: String) {
    job = kind; mode = "running"
    whatTitle.isHidden = true; what.isHidden = true; details.isHidden = true; remove.isHidden = true; settings.isHidden = true; own.isHidden = true
    stepNames[2] = kind == "install" ? "Add Bento OS" : "Take Bento OS out"
    stepNames[3] = kind == "install" ? "Set the look and settings" : "Turn its look off"
    stepNames[4] = kind == "install" ? "Open Bento OS" : "Open Vivaldi"
    for i in 0..<5 { steps[i].isHidden = false; setStep(i, "wait") }
    setStep(0, "now")
    status.textColor = .labelColor; status.stringValue = ""
    main.isEnabled = false; main.title = kind == "install" ? "Installing…" : "Removing…"; close.isEnabled = false
    out = ""; seen = 0

    let p = Process(), pipe = Pipe()
    p.executableURL = URL(fileURLWithPath: "/bin/bash")
    p.arguments = [installer] + (kind == "remove" ? ["--uninstall"] : [])
    p.standardOutput = pipe; p.standardError = pipe; p.standardInput = FileHandle.nullDevice
    pipe.fileHandleForReading.readabilityHandler = { [weak self] h in
      let d = h.availableData
      guard !d.isEmpty, let s = String(data: d, encoding: .utf8) else { return }
      DispatchQueue.main.async { self?.out += s; self?.readLines() }
    }
    p.terminationHandler = { [weak self] p in
      let code = p.terminationStatus
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {        // (the last lines first)
        pipe.fileHandleForReading.readabilityHandler = nil
        if let rest = try? pipe.fileHandleForReading.readToEnd(), let s = String(data: rest, encoding: .utf8) { self?.out += s }
        self?.readLines(); self?.finished(code)
      }
    }
    do { try p.run(); proc = p } catch { out = error.localizedDescription; finished(1) }
  }

  func lines() -> [String] { out.components(separatedBy: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty } }

  func readLines() {
    let ls = lines()
    guard seen < ls.count else { return }
    for ln in ls[seen...] {
      if ln.hasPrefix("Vivaldi:") { setStep(0, "done"); setStep(1, "now") }
      else if ln.hasPrefix("Closing Vivaldi") { setStep(1, "now"); status.stringValue = "Vivaldi is closing. It keeps your open tabs and brings them back." }
      else if ln.hasPrefix("installed:") || ln.hasPrefix("removed:") { setStep(0, "done"); setStep(1, "done"); setStep(2, "now"); status.stringValue = "" }
      else if ln.hasPrefix("settings applied") { for i in 0...3 { setStep(i, "done") }; setStep(4, "now") }
      else if ln.hasPrefix("Done.") { for i in 0...4 { setStep(i, "done") } }
    }
    seen = ls.count
  }

  func finished(_ code: Int32) {
    proc = nil
    let ls = lines()
    if code == 0 && ls.contains(where: { $0.hasPrefix("Done.") }) {
      mode = "done"
      for i in 0...4 { setStep(i, "done") }
      status.textColor = .systemGreen
      status.stringValue = job == "install"
        ? (ls.contains("Vivaldi stays open.") ? "Bento OS is updated. Vivaldi stayed open." : "Bento OS is installed. Vivaldi is opening now.") + "\nTip: right-click the desktop for its menu. Run this again after a Vivaldi update."
        : "Bento OS is removed. Vivaldi is opening as it was."
      main.title = "Done"; main.isEnabled = true; close.isEnabled = true
      return
    }
    mode = "failed"
    for i in 0..<5 where steps[i].stringValue.hasPrefix("◉") { setStep(i, "fail") }
    status.textColor = .systemRed
    if let na = ls.first(where: { $0.hasPrefix("NO ACCESS") }) {
      // macOS keeps apps from changing other apps until you allow it: Privacy & Security > App Management
      for i in 0..<5 where !steps[i].stringValue.hasPrefix("✓") { setStep(i, "wait") }
      setStep(0, "fail")
      status.stringValue = String(na.dropFirst("NO ACCESS: ".count)) + "\nNothing was changed. Vivaldi is still open."
      settings.isHidden = false
    } else {
      let msg = ls.last(where: { !$0.hasPrefix("==") && !$0.hasPrefix("installed:") }) ?? ""
      status.stringValue = "Something went wrong" + (msg.isEmpty ? "." : ": \(msg)") + "\nNothing is half-done: you can try again."
      detailsText.string = ls.joined(separator: "\n"); details.isHidden = false
    }
    main.title = "Try again"; main.isEnabled = true; close.isEnabled = true; remove.isHidden = false
  }

  @objc func mainClick() {
    switch mode {
    case "done": NSApp.terminate(nil)
    case "novivaldi":
      if main.title == "I installed Vivaldi" { showReady(); if mode == "novivaldi" { main.title = "I installed Vivaldi" }; return }
      getVivaldi()
    default: start("install")
    }
  }
  // no Vivaldi yet: the installer's --get-vivaldi downloads the newest one from vivaldi.com (checked against Vivaldi's
  // Apple signature) into /Applications - the Mac twin of winget on Windows. If that fails: Vivaldi's download page.
  func getVivaldi() {
    mode = "gettingvivaldi"
    main.isEnabled = false; main.title = "Installing Vivaldi…"; close.isEnabled = false; own.isHidden = true
    status.textColor = .labelColor; status.stringValue = "Downloading Vivaldi from vivaldi.com. This takes a minute or two."
    let p = Process(), pipe = Pipe()
    p.executableURL = URL(fileURLWithPath: "/bin/bash")
    p.arguments = [installer, "--get-vivaldi"]
    p.standardOutput = pipe; p.standardError = pipe; p.standardInput = FileHandle.nullDevice
    var said = ""
    pipe.fileHandleForReading.readabilityHandler = { [weak self] h in
      let d = h.availableData
      guard !d.isEmpty, let s = String(data: d, encoding: .utf8) else { return }
      DispatchQueue.main.async {
        said += s
        if s.contains("Unpacking Vivaldi") { self?.status.stringValue = "Checking Vivaldi's signature and putting it in your Applications folder…" }
      }
    }
    p.terminationHandler = { [weak self] p in
      let code = p.terminationStatus
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
        pipe.fileHandleForReading.readabilityHandler = nil
        guard let self = self else { return }
        self.proc = nil; self.close.isEnabled = true
        self.showReady()
        if self.mode == "ready" {
          self.status.textColor = .systemGreen
          self.status.stringValue = "Vivaldi is installed. Now press Install Bento OS."
        } else {
          let why = said.components(separatedBy: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty && !$0.hasSuffix("…") }.last ?? ""
          NSWorkspace.shared.open(URL(string: "https://vivaldi.com/download/")!)
          self.status.textColor = .labelColor
          self.status.stringValue = "Vivaldi couldn't be installed automatically" + (why.isEmpty || code == 0 ? "." : " (\(why))") + " Its download page is open in your browser: install it (drag it into Applications), then press the button again."
          self.main.title = "I installed Vivaldi"; self.main.isEnabled = true
        }
      }
    }
    do { try p.run(); proc = p } catch { proc = nil; close.isEnabled = true; showReady() }
  }

  @objc func closeClick() { win.performClose(nil) }
  @objc func ownClick() {
    NSWorkspace.shared.open(URL(string: "https://vivaldi.com/download/")!)
    status.textColor = .labelColor; status.stringValue = "Vivaldi's download page is open in your browser. Install Vivaldi (drag it into Applications), then press I installed Vivaldi."
    main.title = "I installed Vivaldi"; own.isHidden = true
  }
  @objc func settingsClick() {
    NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_AppBundles")!)
  }
  @objc func removeClick() {
    let a = NSAlert()
    a.messageText = "Remove Bento OS from Vivaldi?"
    a.informativeText = "Vivaldi closes for a moment and opens again as plain Vivaldi. Your tabs, bookmarks and passwords stay."
    a.addButton(withTitle: "Remove"); a.addButton(withTitle: "Cancel")
    a.beginSheetModal(for: win) { r in if r == .alertFirstButtonReturn { self.start("remove") } }
  }
  func windowShouldClose(_ sender: NSWindow) -> Bool { proc == nil }   // (never half-way)
  func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { true }
  func applicationShouldTerminate(_ s: NSApplication) -> NSApplication.TerminateReply { proc == nil ? .terminateNow : .terminateCancel }
}

let app = NSApplication.shared
let delegate = Setup()
app.delegate = delegate
app.setActivationPolicy(.regular)
// a minimal menu: Quit (⌘Q), and Copy for the error text
let menu = NSMenu(), appItem = NSMenuItem(), appMenu = NSMenu(), editItem = NSMenuItem(), editMenu = NSMenu(title: "Edit")
appMenu.addItem(withTitle: "Quit Bento OS Setup", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
editMenu.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
editMenu.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
appItem.submenu = appMenu; editItem.submenu = editMenu; menu.addItem(appItem); menu.addItem(editItem)
app.mainMenu = menu
app.run()
