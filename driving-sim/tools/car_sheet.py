#!/usr/bin/env python3
"""One texture sheet for the whole fleet: lamp, wheel and trim photos cut from the source models, cleaned up, plus a few
drawn pieces (grilles, lamps). Run: python3 tools/car_sheet.py <folder with GLBs> <cells.json> <out folder> [draft.ppm]
cells.json comes from `node tools/cars.ts --cells file`. Needs Pillow and numpy."""
import io, json, struct, sys, glob
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
src, cells, out = sys.argv[1:4]; C = json.load(open(cells)); S = 2048; K = 2
sheet = Image.new('RGB', (S * K // 2, S * K // 2), (128, 128, 128))
glbs = {}
def image(ref):
    m, i = ref.split(':')
    if m not in glbs:
        b = open(glob.glob(f'{src}/{m}*')[0], 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; glbs[m] = (json.loads(b[20:20 + n]), b[28 + n:])
    j, d = glbs[m]; v = j['bufferViews'][j['images'][int(i)]['bufferView']]; o = v.get('byteOffset', 0)
    return Image.open(io.BytesIO(d[o:o + v['byteLength']]))
f = lambda im: np.asarray(im.convert('RGB'), np.float32) / 255
u8 = lambda a: Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255 + .5))
lum = lambda a: a @ np.array([.3, .59, .11], np.float32)
def pajero_body():
    a = f(image('bec38f58:3')); n = f(image('bec38f58:5')) * 2 - 1; d = np.hypot(n[..., 0], n[..., 1])
    im = Image.fromarray(np.uint8(np.clip(d, 0, 1) * 255)); hp = np.clip(d - np.asarray(im.filter(ImageFilter.GaussianBlur(9)), np.float32) / 255, 0, 1)
    seam = np.asarray(Image.fromarray(np.uint8(np.clip((hp - .10) * 4.2, 0, 1) * 255)).filter(ImageFilter.GaussianBlur(.7)), np.float32) / 255
    r = np.repeat((1 - .78 * seam)[..., None], 3, 2); o = u8(r); D = ImageDraw.Draw(o)
    # headlamps: ribbed chrome, two round reflectors, an amber corner
    def lamp(box, outer_top):
        x0, y0, x1, y1 = box; w, h = x1 - x0, y1 - y0; L = Image.new('RGB', (w, h), (150, 156, 162)); q = ImageDraw.Draw(L)
        for y in range(0, h, 5): q.line([(0, y), (w, y)], fill=(118, 124, 130))
        for x in range(0, w, 9): q.line([(x, 0), (x, h)], fill=(176, 181, 186))
        for cy, r in ((.42, 34), (.76, 30)) if outer_top else ((.58, 34), (.24, 30)):
            cy = int(cy * h); cx = w // 2
            for k in range(r, 0, -1): t = k / r; g = int(70 + 185 * abs(np.sin(t * 5.2)) * (.55 + .45 * t)); q.ellipse([cx - k, cy - k, cx + k, cy + k], fill=(g, g, min(255, g + 5)))
            q.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(48, 50, 54), width=2); q.ellipse([cx - 6, cy - 6, cx + 6, cy + 6], fill=(236, 240, 244))
        a0, a1 = (0, int(.2 * h)) if outer_top else (int(.8 * h), h); q.rectangle([0, a0, w, a1], fill=(214, 122, 34))
        for x in range(0, w, 6): q.line([(x, a0), (x, a1)], fill=(236, 156, 66))
        q.line([(0, a1 if outer_top else a0), (w, a1 if outer_top else a0)], fill=(40, 40, 42), width=3); o.paste(L.filter(ImageFilter.GaussianBlur(.6)), (x0, y0))
    lamp((30, 806, 133, 1012), True); lamp((142, 810, 245, 1016), False)
    def tail(box):
        x0, y0, x1, y1 = box; w, h = x1 - x0, y1 - y0; L = Image.new('RGB', (w, h)); q = ImageDraw.Draw(L)
        for a, b, c in ((0, .25, (206, 206, 204)), (.25, .72, (150, 14, 14)), (.72, 1, (206, 104, 24))): q.rectangle([a * w, 0, b * w, h], fill=c)
        for x in range(0, w, 7): q.line([(x, 0), (x, h)], fill=tuple(int(v * .8) for v in L.getpixel((min(w - 1, x), 2))))
        for y in range(0, h, 7): q.line([(0, y), (w, y)], fill=None) if False else None
        for a in (.25, .72): q.line([(a * w, 0), (a * w, h)], fill=(40, 8, 8), width=3)
        o.paste(L.filter(ImageFilter.GaussianBlur(.5)), (x0, y0))
    tail((252, 858, 392, 998)); tail((388, 868, 526, 1008)); return o
def clean(ref, lo=.02, hi=1.0, grey=.0, gain=1.0):
    a = f(image(ref)); g = lum(a)[..., None]; a = a * (1 - grey) + g * grey; return u8(lo + (hi - lo) * np.clip(a * gain, 0, 1))
def pajero_wheels():
    a = f(image('bec38f58:0')); g = lum(a); m = np.clip((g - .16) / .5, 0, 1); rim = np.clip(m * 1.5 + .12, 0, .92); tyre = .045 + g * .22; t = np.clip((g - .2) * 8, 0, 1); v = tyre * (1 - t) + rim * t; return u8(np.stack([v, v, v * 1.01], -1))
def tuk_body(ref):
    a = f(image(ref)); red = np.clip((a[..., 0] - np.maximum(a[..., 1], a[..., 2])) * 3, 0, 1); g = np.clip(a[..., 0] * 1.25, 0, 1); return a, red, g
def tuk():
    a, red, g = tuk_body('22f4f16b:3'); g = np.asarray(Image.fromarray(np.uint8(g * 255)).filter(ImageFilter.MedianFilter(5)), np.float32) / 255; solid = np.asarray(Image.fromarray(np.uint8((red > .4) * 255)).filter(ImageFilter.BoxBlur(26)), np.float32) / 255; red = np.where(solid > .52, 1, red); g = np.where(solid > .52, np.maximum(g, .86), g); k = np.where(red > .4, .72 + .28 * g, .10 + .25 * lum(a)); return u8(np.stack([k, k, k], -1))
def drawn(name, w, h):
    n = 4; im = Image.new('RGB', (w * n, h * n), (12, 12, 13)); q = ImageDraw.Draw(im); W, H = w * n, h * n
    def bar(y0, y1, c=(205, 208, 212)):
        for y in range(int(y0), int(y1)): t = (y - y0) / (y1 - y0); k = .45 + .55 * abs(np.sin(t * 3.1 + .35)); q.line([(0, y), (W, y)], fill=tuple(int(v * k) for v in c))
    if name == 'grille3':
        for x in range(0, W, 26): q.line([(x, 0), (x, H)], fill=(26, 26, 28), width=6)
        for k in range(3): bar(H * (.06 + .34 * k), H * (.06 + .34 * k + .15))
    elif name == 'slats':
        for k in range(8): y = H * (k + .2) / 8; q.rectangle([0, y, W, y + H * .055], fill=(58, 60, 63)); q.line([(0, y), (W, y)], fill=(120, 123, 127), width=3)
    elif name == 'mesh':
        for y in range(0, H, 34):
            for x in range(-(y // 34 % 2) * 20, W, 40): q.polygon([(x + 20, y), (x + 38, y + 17), (x + 20, y + 34), (x + 2, y + 17)], fill=(5, 5, 6), outline=(64, 66, 69))
    elif name in ('lampR', 'lampS'):
        for y in range(H): t = y / H; g = int(120 + 90 * np.sin(t * 6)); q.line([(0, y), (W, y)], fill=(g, g + 3, g + 7))
        for x in range(0, W, 22): q.line([(x, 0), (x, H)], fill=(150, 154, 160), width=3)
        cs = ((.36, .5),) if name == 'lampS' else ((.3, .5), (.66, .5))
        for cx, cy in cs:
            r = int(H * .44)
            for k in range(r, 0, -2): t = k / r; g = int(60 + 190 * abs(np.sin(t * 5.4))); q.ellipse([cx * W - k, cy * H - k, cx * W + k, cy * H + k], fill=(g, g, min(255, g + 6)))
            q.ellipse([cx * W - r * .16, cy * H - r * .16, cx * W + r * .16, cy * H + r * .16], fill=(240, 243, 246))
        q.rectangle([W * .84, 0, W, H], fill=(214, 124, 36)); [q.line([(x, 0), (x, H)], fill=(238, 160, 74), width=4) for x in range(int(W * .84), W, 14)]
        q.rectangle([0, 0, W - 1, H - 1], outline=(30, 31, 33), width=10)
    elif name in ('tailA', 'tailB'):
        z = ((0, .3, (204, 100, 22)), (.3, .72, (150, 12, 12)), (.72, 1, (208, 208, 206))) if name == 'tailA' else ((0, .62, (150, 12, 12)), (.62, .82, (204, 100, 22)), (.82, 1, (208, 208, 206)))
        for a, b, c in z:
            q.rectangle([0, a * H, W, b * H], fill=c)
            for y in range(int(a * H), int(b * H), 18): q.line([(0, y), (W, y)], fill=tuple(int(v * .78) for v in c), width=5)
            q.line([(0, a * H), (W, a * H)], fill=(30, 8, 8), width=10)
        q.rectangle([0, 0, W - 1, H - 1], outline=(26, 8, 8), width=12)
    elif name == 'white': im = Image.new('RGB', (W, H), (255, 255, 255))
    return im.resize((w, h), 3)
R = {'bec38f58:3': pajero_body, 'bec38f58:0': pajero_wheels, '22f4f16b:3': tuk, '14fe03d7:1': lambda: clean('14fe03d7:1', .02, .9, 1.0, .9), '5c17c582:10': lambda: clean('5c17c582:10', .03, .72), 'ca196284:3': lambda: clean('ca196284:3', .02, .78), '22f4f16b:6': lambda: clean('22f4f16b:6', .02, .8, .8), '22f4f16b:18': lambda: clean('22f4f16b:18', .02, 1, .3, 1.3), '22f4f16b:12': lambda: clean('22f4f16b:12', .02, 1, 0, 1.2)}
for ref, (x, y, w, h) in C.items():
    im = drawn(ref, w, h) if ':' not in ref else R[ref]() if ref in R else clean(ref)
    sheet.paste(im.convert('RGB').resize((w, h), Image.LANCZOS), (x, y))
sheet.save(f'{out}/parts.webp', quality=86, method=6); sheet.resize((1024, 1024), Image.LANCZOS).save(f'{out}/parts-s.webp', quality=84, method=6)
if len(sys.argv) > 4: sheet.save(sys.argv[4])
