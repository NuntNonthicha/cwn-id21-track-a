"""Draw the SiteGate construction gate logo as a transparent RGBA PNG."""
import math
import struct
import zlib

W = H = 256
pixels = bytearray(W * H * 4)


def blend_pixel(x, y, color):
    if 0 <= x < W and 0 <= y < H:
        i = (y * W + x) * 4
        pixels[i:i + 4] = bytes(color)


def disk(cx, cy, radius, color):
    r2 = radius * radius
    for y in range(max(0, cy-radius), min(H, cy+radius+1)):
        for x in range(max(0, cx-radius), min(W, cx+radius+1)):
            if (x-cx)**2 + (y-cy)**2 <= r2:
                blend_pixel(x, y, color)


def polygon(points, color):
    ymin = max(0, min(y for _, y in points))
    ymax = min(H-1, max(y for _, y in points))
    for y in range(ymin, ymax+1):
        crossings = []
        for (x1, y1), (x2, y2) in zip(points, points[1:] + points[:1]):
            if (y1 <= y < y2) or (y2 <= y < y1):
                crossings.append(x1 + (y-y1) * (x2-x1) / (y2-y1))
        crossings.sort()
        for a, b in zip(crossings[0::2], crossings[1::2]):
            for x in range(max(0, math.ceil(a)), min(W, math.ceil(b))):
                blend_pixel(x, y, color)


def rect(x1, y1, x2, y2, color):
    polygon([(x1,y1),(x2,y1),(x2,y2),(x1,y2)], color)


def line(a, b, width, color):
    ax, ay = a; bx, by = b
    steps = max(abs(bx-ax), abs(by-ay), 1)
    for k in range(steps+1):
        x = round(ax + (bx-ax)*k/steps)
        y = round(ay + (by-ay)*k/steps)
        disk(x, y, width//2, color)


YELLOW = (247, 184, 45, 255)
DARK = (48, 57, 63, 255)
MID = (93, 105, 109, 255)
LIGHT = (255, 255, 255, 255)

# Structural gate frame and sturdy base.
rect(37, 52, 54, 211, DARK)
rect(202, 52, 219, 211, DARK)
rect(37, 52, 219, 68, DARK)
rect(27, 208, 229, 225, DARK)
# Yellow gate leaf with dark outline and visible safety stripes.
polygon([(63,87),(190,87),(190,198),(63,198)], DARK)
polygon([(70,94),(183,94),(183,191),(70,191)], YELLOW)
for x in (84, 108, 132, 156):
    line((x,101),(x,183),7,DARK)
# Entry opening and subtle threshold.
rect(91,145,163,191,LIGHT)
rect(91,184,163,191,MID)
disk(155,165,4,DARK)
# Hard hat: dome, brim, and central reinforcement.
polygon([(85,105),(88,91),(95,78),(106,67),(120,61),(135,61),(149,67),(160,78),(167,92),(169,105)], DARK)
polygon([(93,99),(96,89),(102,79),(111,72),(122,67),(133,67),(144,72),(153,80),(159,90),(161,99)], YELLOW)
rect(79,100,175,110,DARK)
rect(119,66,133,99,DARK)
rect(115,96,137,101,YELLOW)


def png_chunk(kind, data):
    body = kind + data
    return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xffffffff)


raw = b"".join(b"\x00" + pixels[y*W*4:(y+1)*W*4] for y in range(H))
png = (b"\x89PNG\r\n\x1a\n"
       + png_chunk(b"IHDR", struct.pack(">IIBBBBB", W, H, 8, 6, 0, 0, 0))
       + png_chunk(b"IDAT", zlib.compress(raw, 9))
       + png_chunk(b"IEND", b""))
with open(__file__.rsplit("/", 1)[0] + "/logo.png", "wb") as f:
    f.write(png)
