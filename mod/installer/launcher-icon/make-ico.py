# packs light-N.png / dark-N.png (from draw-windows-icons.swift) into bento-light.ico / bento-dark.ico (PNG entries)
import struct, sys, os
src, dst = sys.argv[1], sys.argv[2]
for name in ("light", "dark"):
    sizes = [16, 20, 24, 32, 40, 48, 64, 96, 256]
    imgs = [open(os.path.join(src, f"{name}-{p}.png"), "rb").read() for p in sizes]
    head = struct.pack("<HHH", 0, 1, len(sizes)); off = 6 + 16 * len(sizes); dirs = b""
    for p, d in zip(sizes, imgs):
        dirs += struct.pack("<BBBBHHII", p % 256, p % 256, 0, 0, 1, 32, len(d), off); off += len(d)
    open(os.path.join(dst, f"bento-{name}.ico"), "wb").write(head + dirs + b"".join(imgs))
