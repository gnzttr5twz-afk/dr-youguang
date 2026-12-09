#!/usr/bin/env python3
"""Draw the amber-on-black eye icon. No third-party image library."""

import math
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "icons"


def write_png(path, width, height, pixels):
    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        raw.extend(pixels[y * stride : (y + 1) * stride])

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    path.write_bytes(png)


def render(size):
    pixels = bytearray(size * size * 4)
    center = (size - 1) / 2

    def put(x, y, red, green, blue, alpha):
        if x < 0 or y < 0 or x >= size or y >= size or alpha <= 0:
            return
        index = (y * size + x) * 4
        src_a = alpha / 255
        dst_a = pixels[index + 3] / 255
        out_a = src_a + dst_a * (1 - src_a)
        if out_a <= 0:
            return
        for channel, value in enumerate((red, green, blue)):
            pixels[index + channel] = int((value * src_a + pixels[index + channel] * dst_a * (1 - src_a)) / out_a)
        pixels[index + 3] = int(out_a * 255)

    def ring(radius, width, red, green, blue, alpha):
        for y in range(size):
            for x in range(size):
                dist = math.hypot(x - center, y - center)
                if abs(dist - radius) <= width:
                    edge = 1 - abs(dist - radius) / width
                    put(x, y, red, green, blue, int(alpha * edge))

    def dot(x0, y0, radius):
        glow = radius * 2.4
        reach = int(radius + glow) + 2
        for y in range(int(y0 - reach), int(y0 + reach) + 1):
            for x in range(int(x0 - reach), int(x0 + reach) + 1):
                dist = math.hypot(x - x0, y - y0)
                if dist <= radius:
                    tone = 1 - dist / radius
                    put(x, y, min(255, int(190 + 65 * tone)), min(255, int(130 + 90 * tone)), int(50 + 70 * tone), 255)
                elif dist <= radius + glow:
                    fade = 1 - (dist - radius) / glow
                    put(x, y, 212, 150, 60, int(150 * fade * fade))

    ring(size * 0.34, max(1.2, size * 0.01), 214, 164, 84, 180)
    ring(size * 0.23, max(1.0, size * 0.008), 196, 142, 68, 130)
    spread = size * 0.075
    dot(center - spread, center, size * 0.042)
    dot(center + spread, center, size * 0.042)
    return pixels


def main():
    ROOT.mkdir(parents=True, exist_ok=True)
    for size, name in ((180, "apple-touch-icon.png"), (192, "icon-192.png"), (512, "icon-512.png")):
        write_png(ROOT / name, size, size, render(size))
        print(name)


if __name__ == "__main__":
    main()
