import AppKit
// 1.0.521: WINDOWS ICONS fill their square (Windows draws no margin round them, unlike the Mac): the tile nearly edge to
// edge, no shadow, a bigger logo. Output: bento-light|dark.ico (16, 20, 24, 32, 40, 48, 64, 96, 256), made with make-ico.py
func make(_ dark: Bool, _ size: Int) -> NSBitmapImageRep {
  let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
  NSGraphicsContext.saveGraphicsState(); NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
  let k = CGFloat(size) / 1024; let ctx = NSGraphicsContext.current!.cgContext; ctx.scaleBy(x: k, y: k)
  let small = size <= 24
  let m: CGFloat = small ? 0 : 24, r: CGFloat = small ? 200 : 220
  let tile = NSBezierPath(roundedRect: NSRect(x: m, y: m, width: 1024 - 2 * m, height: 1024 - 2 * m), xRadius: r, yRadius: r)
  (dark ? NSColor(srgbRed: 0.06, green: 0.06, blue: 0.065, alpha: 1) : NSColor.white).setFill(); tile.fill()
  if !small { (dark ? NSColor(white: 1, alpha: 0.16) : NSColor(white: 0, alpha: 0.14)).setStroke(); tile.lineWidth = 12; tile.stroke() }
  (dark ? NSColor.white : NSColor(srgbRed: 0.11, green: 0.11, blue: 0.118, alpha: 1)).setFill()
  let s: CGFloat = small ? 1.38 : 1.22; func T(_ v: CGFloat) -> CGFloat { 512 + (v - 512) * s }
  for (x, y, w, h) in [(251.0, 251.0, 230.0, 522.0), (533.0, 251.0, 240.0, 235.0), (533.0, 538.0, 240.0, 235.0)] {
    let x0 = T(x), x1 = T(x + w), yt = T(y), yb = T(y + h)
    NSBezierPath(roundedRect: NSRect(x: x0, y: 1024 - yb, width: x1 - x0, height: yb - yt), xRadius: 60 * s, yRadius: 60 * s).fill()
  }
  NSGraphicsContext.restoreGraphicsState(); return rep
}
let out = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "."
for (name, dark) in [("light", false), ("dark", true)] { for p in [16, 20, 24, 32, 40, 48, 64, 96, 256] {
  try! make(dark, p).representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "\(out)/\(name)-\(p).png")) } }
