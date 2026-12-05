import AppKit
func make(_ dark: Bool, _ size: Int) -> NSBitmapImageRep {
  let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
  NSGraphicsContext.saveGraphicsState(); NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
  let k = CGFloat(size) / 1024; let ctx = NSGraphicsContext.current!.cgContext; ctx.scaleBy(x: k, y: k)
  let tile = NSBezierPath(roundedRect: NSRect(x: 100, y: 100, width: 824, height: 824), xRadius: 185, yRadius: 185)
  NSGraphicsContext.saveGraphicsState()
  let sh = NSShadow(); sh.shadowColor = NSColor(white: 0, alpha: 0.30); sh.shadowBlurRadius = 24; sh.shadowOffset = NSSize(width: 0, height: -10); sh.set()
  (dark ? NSColor(srgbRed: 0.06, green: 0.06, blue: 0.065, alpha: 1) : NSColor.white).setFill(); tile.fill()
  NSGraphicsContext.restoreGraphicsState()
  (dark ? NSColor(white: 1, alpha: 0.14) : NSColor(white: 0, alpha: 0.10)).setStroke(); tile.lineWidth = 2; tile.stroke()
  (dark ? NSColor.white : NSColor(srgbRed: 0.11, green: 0.11, blue: 0.118, alpha: 1)).setFill()
  let s: CGFloat = 0.805; func T(_ v: CGFloat) -> CGFloat { 512 + (v - 512) * s }
  // svg rects (y down): flip to y up
  for (x, y, w, h) in [(251.0, 251.0, 230.0, 522.0), (533.0, 251.0, 240.0, 235.0), (533.0, 538.0, 240.0, 235.0)] {
    let x0 = T(x), x1 = T(x + w), yt = T(y), yb = T(y + h)
    NSBezierPath(roundedRect: NSRect(x: x0, y: 1024 - yb, width: x1 - x0, height: yb - yt), xRadius: 60 * s, yRadius: 60 * s).fill()
  }
  NSGraphicsContext.restoreGraphicsState(); return rep
}
for (name, dark) in [("light", false), ("dark", true)] {
  let dir = "bento-\(name).iconset"; try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
  for p in [16, 32, 128, 256, 512] { for m in [1, 2] {
    let rep = make(dark, p * m); let f = "\(dir)/icon_\(p)x\(p)\(m == 2 ? "@2x" : "").png"
    try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: f)) } }
}
