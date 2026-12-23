"""Original procedural textures for the game (tileable PBR sets, facade atlas, foliage atlas)."""
import json, math, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
OUT = Path(__file__).parent.parent / 'public/tex'; OUT.mkdir(parents=True, exist_ok=True)
R = np.random.default_rng(7)

def fbm(n, beta=2.0, lo=1, hi=1e9, seed=0):
    r = np.random.default_rng(seed); f = np.fft.fftfreq(n) * n; k = np.hypot(*np.meshgrid(f, f)); k[0, 0] = 1
    s = np.fft.fft2(r.standard_normal((n, n))) * np.where((k >= lo) & (k <= hi), k ** (-beta / 2), 0); s[0, 0] = 0
    a = np.fft.ifft2(s).real; return (a - a.mean()) / a.std()
def cells(n, count, seed=0, two=False):
    r = np.random.default_rng(seed); p = r.random((count, 2)) * n; from numpy import inf
    y, x = np.mgrid[0:n, 0:n]; d1 = np.full((n, n), 1e9); d2 = d1.copy(); idx = np.zeros((n, n), int); rad = int(n / math.sqrt(count) * 2.6) + 2
    for i, (py, px) in enumerate(p):
        ys = (np.arange(int(py) - rad, int(py) + rad)) ; xs = np.arange(int(px) - rad, int(px) + rad)
        d = np.hypot(ys[:, None] - py, xs[None, :] - px); Y, X = np.ix_(ys % n, xs % n); a, b = d1[Y, X], d2[Y, X]
        near = d < a; d2[Y, X] = np.where(near, a, np.minimum(b, d)); d1[Y, X] = np.where(near, d, a); idx[Y, X] = np.where(near, i, idx[Y, X])
    return d1, d2, idx
def normal(h, s):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * s; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * s
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return n * .5 + .5
def save(name, a, q=88):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')); im.save(OUT / name, quality=q, **({'method': 5} if name.endswith('webp') else {}))
mix = lambda a, b, t: a + (b - a) * np.clip(t, 0, 1)[..., None]
C = lambda *v: np.array(v) / 255.

def ground():
    n = 1024
    # asphalt: exposed aggregate, sun-bleached binder, fine cracks. Covers 3 m.
    d1, d2, ix = cells(n, 9000, 1); tone = np.random.default_rng(2).random(9000)[ix]; stone = np.clip(1 - d1 / 6.5, 0, 1); h = stone * .7 + fbm(n, 1.2, 60, seed=3) * .12
    a = mix(np.full((n, n, 3), C(74, 71, 68)), C(142, 136, 128), stone * (.25 + .75 * tone)); a *= (1 + .05 * fbm(n, 1.8, 2, 40, 4))[..., None]
    c1, c2, _ = cells(n, 26, 5); warp = fbm(n, 2.4, 3, 90, 6) * 5; crack = np.clip(1 - np.abs(c2 - c1 + warp) / 2.2, 0, 1) * (fbm(n, 2.5, 1, 8, 8) > .1); 
    save('asphalt_a.jpg', a); save('asphalt_n.jpg', normal(h - crack * 1.2, 1.5), 90)
    # sand: Khartoum's pale tan silt and grit with footprints and tyre smears. Covers 4 m.
    h = fbm(n, 2.2, 3, 200, 11) * .5 + fbm(n, 1.0, 60, 400, 12) * .3; g1, _, gi = cells(n, 700, 13); peb = np.clip(1 - g1 / (2 + 4 * np.random.default_rng(3).random(700)[gi]), 0, 1); h2 = h + peb * 2.2
    a = mix(np.full((n, n, 3), C(196, 162, 122)), C(170, 134, 97), .5 + h * .35); a = mix(a, C(214, 186, 150), fbm(n, 2, 2, 30, 14) * .4); a = mix(a, C(150, 128, 108), peb * .8)
    save('sand_a.jpg', a); save('sand_n.jpg', normal(h2, 1.1), 90)
    # interlock paving, 2 m
    y, x = np.mgrid[0:n, 0:n]; bw, bh = n // 10, n // 20; row = y // bh; xx = (x + (row % 2) * bw // 2) % n; col = xx // bw; e = np.minimum(np.minimum(xx % bw, bw - xx % bw), np.minimum(y % bh, bh - y % bh))
    t = np.random.default_rng(5).random((20, 11))[row % 20, col % 11]; h = np.clip(e / 5, 0, 1) + fbm(n, 1.5, 30, seed=16) * .04
    a = mix(np.full((n, n, 3), C(168, 150, 130)), C(150, 92, 74), (t > .72) * .8); a *= (.9 + .2 * t + .05 * fbm(n, 1.6, 2, seed=17))[..., None]; a = mix(a, C(190, 160, 124), 1 - np.clip(e / 6, 0, 1)); save('paving_a.jpg', a); save('paving_n.jpg', normal(h, 2.5), 90)
    # plaster: trowel marks and pitting; r = tone, g = grime, b = height. Covers 3 m
    h = fbm(n, 2.4, 4, 120, 21) * .5 + fbm(n, 1, 100, seed=22) * .16; save('plaster_n.jpg', normal(h, 1.1), 90)
    # brick, 2 m x 2 m: Sudanese fired red brick, uneven, thick mortar
    bw, bh = n / 9, n / 26; row = (y / bh).astype(int); wob = fbm(n, 2.5, 3, 60, 23) * 1.5; xx = (x + wob + (row % 2) * bw / 2) % n; yy = (y + wob) % n; row = (yy / bh).astype(int); xx = (x + wob + (row % 2) * bw / 2) % n; col = (xx / bw).astype(int)
    e = np.minimum(np.minimum(xx % bw, bw - xx % bw), np.minimum(yy % bh, bh - yy % bh)); t = np.random.default_rng(6).random((27, 10))[row % 26, col % 9]; m = np.clip((e - 3) / 3, 0, 1)
    b = mix(np.broadcast_to(C(138, 74, 52), (n, n, 3)), C(178, 108, 76), t); b = b * (1 + .1 * fbm(n, 1.4, 20, seed=24))[..., None]; a = mix(np.broadcast_to(C(176, 160, 140), (n, n, 3)) * (1 + .06 * fbm(n, 1.4, 20, seed=25))[..., None], b, m)
    save('brick_a.jpg', a); save('brick_n.jpg', normal(m + fbm(n, 1.3, 30, seed=26) * .12, 2.2), 90)
    # packed noise for breakup: r soft, g medium, b fine, a unused
    N = 512; z = np.stack([fbm(N, 2.6, 1, 20, 31), fbm(N, 2.0, 4, 90, 32), fbm(N, 1.0, 20, seed=33)], -1); save('noise.png', z * .19 + .5)

# ------------------------------------------------------------------------------------------------ facades
class Sheet:
    """Paints colour, height and rough/metal/tint-mask together, 2x oversampled."""
    def __init__(s, w, h):
        s.w, s.h = w, h; s.c = Image.new('RGB', (w, h), (128, 128, 128)); s.z = Image.new('F', (w, h), 0); s.o = Image.new('RGB', (w, h), (220, 0, 0)); s.d = [ImageDraw.Draw(i) for i in (s.c, s.z, s.o)]; s.ox = s.oy = 0
    def rect(s, x0, y0, x1, y1, col, z=0, rough=200, metal=0, tint=0):
        b = [s.ox + x0, s.oy + y0, s.ox + x1 - 1, s.oy + y1 - 1]
        for d, f in zip(s.d, (col, z, (rough, metal, tint))): d.rectangle(b, fill=f)
    def poly(s, pts, col, z=0, rough=200, metal=0, tint=0):
        p = [(s.ox + x, s.oy + y) for x, y in pts]
        for d, f in zip(s.d, (col, z, (rough, metal, tint))): d.polygon(p, fill=f)
    def ell(s, x0, y0, x1, y1, col, z=0, rough=200, metal=0, tint=0):
        for d, f in zip(s.d, (col, z, (rough, metal, tint))): d.ellipse([s.ox + x0, s.oy + y0, s.ox + x1, s.oy + y1], fill=f)
    def line(s, p, w, col, z=0, rough=120, metal=0, tint=0):
        p = [(s.ox + x, s.oy + y) for x, y in p]
        for d, f in zip(s.d, (col, z, (rough, metal, tint))): d.line(p, fill=f, width=w, joint='curve')

CELL = 512; cellmap = {}
def facade():
    S = Sheet(4096, 4096); r = np.random.default_rng(9)
    def cell(name, cx, cy, w=1, h=1): S.ox, S.oy = cx * CELL, cy * CELL; cellmap[name] = [cx / 8, 1 - (cy + h) / 8, w / 8, h / 8]
    def glass(x0, y0, x1, y1, base, curtain=None):
        S.rect(x0, y0, x1, y1, base, -14, 18, 0)
        if curtain:
            for k in range(x0, x1, 14):
                v = int(r.integers(-14, 14)); S.rect(k, y0, min(k + 14, x1), y1, tuple(int(np.clip(c + v, 0, 255)) for c in curtain), -14, 40, 0)
            S.rect(x0 + (x1 - x0) * 2 // 5, y0, x0 + (x1 - x0) * 3 // 5, y1, base, -14, 18, 0)
    def window(name, cx, cy, frame, base, curtain, cols=2, grille=None, sill=True, surround=None, arch=False):
        cell(name, cx, cy); S.rect(0, 0, CELL, CELL, (255, 255, 255), 0, 215, 0, 255)            # plaster around, takes the wall tint
        if surround: S.rect(28, 28, 484, 470, surround, 7, 190)
        x0, y0, x1, y1 = 60, 60, 452, 440; S.rect(x0 - 6, y0 - 6, x1 + 6, y1 + 6, (60, 56, 52), -10, 230); S.rect(x0, y0, x1, y1, frame, -4, 95, 120)
        w = (x1 - x0) // cols
        for k in range(cols): glass(x0 + k * w + 14, y0 + 14, x0 + (k + 1) * w - 10, y1 - 14, base, curtain); 
        if arch:
            for side in (0, 1):
                pts = [(x0 - 8 if not side else x1 + 8, y0 - 8)] + [((x0 + x1) / 2 + (-1 if not side else 1) * 206 * math.cos(t), y0 + 180 - 190 * math.sin(t)) for t in np.linspace(0, math.pi / 2, 14)] + [((x0 + x1) / 2, y0 - 12)]
                S.poly(pts, (255, 255, 255), 0, 215, 0, 255)
        if grille:
            for k in range(x0 + 16, x1, 40): S.line([(k, y0), (k, y1)], 7, grille, 6, 120, 90)
            for k in (y0 + 90, y0 + 190, y0 + 290): S.line([(x0, k), (x1, k)], 7, grille, 6, 120, 90)
            for k in range(x0 + 36, x1 - 20, 80): S.d[0].ellipse([S.ox + k - 16, S.oy + y0 + 124, S.ox + k + 24, S.oy + y0 + 164], outline=grille, width=6); S.d[1].ellipse([S.ox + k - 16, S.oy + y0 + 124, S.ox + k + 24, S.oy + y0 + 164], outline=6, width=6)
        if sill: S.rect(40, 444, 472, 466, (226, 218, 204), 14, 190)
    alu, bronze, white = (176, 178, 180), (92, 70, 52), (228, 226, 220)
    window('win_alu', 0, 0, alu, (34, 44, 50), (176, 156, 128)); window('win_grille', 1, 0, white, (30, 36, 40), (150, 130, 112), 2, (232, 230, 224)); window('win_blue', 2, 0, alu, (34, 72, 98), None, 3, None, False)
    window('win_arch', 3, 0, bronze, (38, 34, 30), (160, 130, 96), 2, None, True, (214, 200, 176), True); window('win_bronze', 4, 0, bronze, (58, 42, 30), None, 2, None, True, (206, 190, 162)); window('win_wood', 5, 0, (74, 116, 98), (52, 86, 74), None, 2, None)
    S.ox, S.oy = 5 * CELL, 0
    for k in range(80, 430, 16): S.line([(80, k), (246, k)], 5, (96, 142, 122), 3, 170); S.line([(266, k), (436, k)], 5, (96, 142, 122), 3, 170)
    cell('win_small', 6, 0); S.rect(0, 0, CELL, CELL, (255, 255, 255), 0, 215, 0, 255); S.rect(110, 120, 402, 392, (200, 200, 198), -4, 100, 100)
    for k in range(134, 380, 40): S.rect(130, k, 382, k + 32, (120, 138, 142), -8, 40)
    cell('win_void', 7, 0); S.rect(0, 0, CELL, CELL, (255, 255, 255), 0, 215, 0, 255); S.rect(56, 40, 456, 470, (22, 18, 15), -20, 255)
    # gates: painted sheet steel with welded ornament (tint mask lets the game colour them), 2x1 cells: 3.6 m x 2.6 m
    def gate(name, cx, cy, style):
        cell(name, cx, cy, 2, 1); W = 2 * CELL; S.rect(0, 0, W, CELL, (232, 232, 232), 0, 120, 60, 255)
        for leaf in (0, 1):
            x = leaf * CELL; S.rect(x + 8, 8, x + CELL - 8, CELL - 8, (214, 214, 214), 0, 120, 60, 255)
            for a in ((8, 8, 504, 34), (8, 478, 504, 504), (8, 8, 34, 504), (478, 8, 504, 504), (34, 300, 478, 322)): S.rect(x + a[0], a[1], x + a[2], a[3], (242, 242, 242), 8, 110, 60, 255)
            if style == 0:
                for k in range(60, 470, 34): S.line([(x + k, 330), (x + k, 474)], 9, (244, 244, 244), 6, 110, 60, 255)
                for c in (150, 360): S.poly([(x + c, 70), (x + c + 80, 168), (x + c, 266), (x + c - 80, 168)], (250, 250, 250), 6, 110, 60, 255); S.poly([(x + c, 100), (x + c + 54, 168), (x + c, 236), (x + c - 54, 168)], (205, 172, 84), 9, 90, 170, 0)
            elif style == 1:
                for k in range(56, 300, 30): S.rect(x + 40, k, x + 472, k + 14, (246, 246, 246), 5, 110, 60, 255)
                for k in range(340, 470, 30): S.rect(x + 40, k, x + 472, k + 14, (246, 246, 246), 5, 110, 60, 255)
            else:
                for k in range(58, 470, 42):
                    S.line([(x + k, 40), (x + k, 296)], 10, (248, 248, 248), 8, 110, 60, 255); S.ell(x + k - 9, 44, x + k + 9, 72, (205, 172, 84), 10, 90, 170)
                S.d[0].arc([S.ox + x + 100, S.oy + 110, S.ox + x + 412, S.oy + 420], 180, 360, fill=(205, 172, 84), width=10); S.d[1].arc([S.ox + x + 100, S.oy + 110, S.ox + x + 412, S.oy + 420], 180, 360, fill=12, width=10)
        S.rect(CELL - 5, 0, CELL + 5, CELL, (30, 30, 30), -8, 200); S.rect(CELL - 40, 250, CELL - 14, 290, (90, 86, 80), 14, 90, 200)
        for k in range(0, W, 3):                                                                                       # dust climbs the lower edge
            hgt = int(20 + 30 * r.random()); S.d[0].line([(S.ox + k, S.oy + CELL), (S.ox + k, S.oy + CELL - hgt)], fill=(196, 170, 136), width=3); S.d[2].line([(S.ox + k, S.oy + CELL), (S.ox + k, S.oy + CELL - hgt)], fill=(235, 0, 60), width=3)
    gate('gate_diamond', 0, 1, 0); gate('gate_slat', 2, 1, 1); gate('gate_bars', 4, 1, 2)
    cell('door', 6, 1); S.rect(0, 0, CELL, CELL, (120, 72, 42), 0, 130); 
    for x in (30, 270): 
        for y in (30, 270): S.rect(x, y, x + 212, y + 212, (98, 56, 32), -5, 130); S.rect(x + 26, y + 26, x + 186, y + 186, (132, 82, 48), 3, 120)
    S.rect(248, 0, 264, CELL, (70, 40, 22), -6); S.ell(214, 250, 238, 274, (210, 180, 90), 12, 60, 230)
    cell('shutter', 7, 1); 
    for k in range(0, CELL, 26): S.rect(0, k, CELL, k + 20, (198, 200, 200), 5, 110, 150, 200); S.rect(0, k + 20, CELL, k + 26, (120, 122, 122), -3, 150, 120, 200)
    # shop interior behind glass, 2x1 cells; curtain wall; metal sheet; stone; concrete; tiles
    cell('shopfront', 0, 2, 2, 1); S.rect(0, 0, 1024, CELL, (60, 60, 62), 0, 90, 160); S.rect(14, 14, 1010, 498, (46, 44, 40), -20, 25)
    for sh in range(4):
        y = 90 + sh * 96; S.rect(24, y, 640, y + 8, (150, 140, 124), -14, 60)
        x = 30; pal = [(150, 44, 34), (196, 158, 58), (58, 92, 62), (70, 96, 128), (206, 200, 184), (128, 88, 56), (172, 96, 48), (108, 108, 104), (92, 52, 40)]
        while x < 612:                                       # runs of the same goods: tins, bottles, boxes, sacks
            kind = int(r.integers(0, 5)); c = pal[int(r.integers(0, len(pal)))]; n = int(r.integers(3, 9)); w = (17, 15, 34, 44, 24)[kind]; hh = (26, 58, 40, 62, 44)[kind]
            for q in range(n):
                if x + w > 634: x = 999; break
                v = int(r.integers(-10, 10)); k = tuple(int(np.clip(t + v, 0, 255)) for t in c); L = (214, 206, 186)
                if kind == 1: S.rect(x + 1, y - hh + 14, x + w - 1, y, k, -14, 40); S.rect(x + 5, y - hh, x + w - 5, y - hh + 14, k, -14, 40); S.rect(x + 1, y - 30, x + w - 1, y - 14, L, -14, 60)
                else:
                    for lv in range(2 if kind in (0, 2) and hh < 42 and r.random() < .6 else 1): S.rect(x + 1, y - hh * (lv + 1), x + w - 1, y - hh * lv - 1, k, -14, 70); S.rect(x + 2, y - hh * (lv + 1) + hh // 3, x + w - 2, y - hh * lv - hh // 3, L, -14, 70)
                x += w + 1
            x += int(r.integers(2, 26))
    S.rect(660, 40, 1000, 498, (92, 84, 74), -20, 25); S.rect(690, 300, 990, 470, (150, 120, 88), -16, 60); S.rect(330, 0, 342, CELL, (170, 172, 174), 4, 90, 180); S.rect(650, 0, 662, CELL, (170, 172, 174), 4, 90, 180); S.rect(0, 22, 1024, 34, (170, 172, 174), 4, 90, 180)
    cell('curtain', 2, 2, 2, 1); S.rect(0, 0, 1024, CELL, (150, 154, 156), 4, 80, 170)
    for i in range(4):
        for j in range(2): v = int(r.integers(-8, 12)); S.rect(i * 256 + 8, j * 256 + 8, i * 256 + 250, j * 256 + 250, (28 + v, 58 + v, 80 + v), -4, 12, 60)
    cell('corrugated', 4, 2); 
    for k in range(0, CELL, 32): S.rect(k, 0, k + 16, CELL, (238, 238, 236), 6, 130, 120, 255); S.rect(k + 16, 0, k + 32, CELL, (206, 206, 204), -2, 150, 120, 255)
    cell('stone', 5, 2); S.rect(0, 0, CELL, CELL, (150, 132, 108), -4, 220)
    y = 0
    while y < CELL:
        hh = int(r.choice([64, 85, 107])); x = 0; hh = min(hh, CELL - y); hh = CELL - y if CELL - y - hh < 40 else hh
        while x < CELL:
            w = int(r.integers(90, 200)); w = CELL - x if CELL - x - w < 60 else w; v = int(r.integers(-16, 16)); S.rect(x + 3, y + 3, x + w - 3, y + hh - 3, (206 + v, 184 + v, 150 + v), int(r.integers(2, 9)), 190); x += w
        y += hh
    cell('slabedge', 6, 2); S.rect(0, 0, CELL, CELL, (178, 170, 158), 0, 225)
    for k in range(0, CELL, 128): S.rect(0, k, CELL, k + 4, (150, 142, 132), -4, 230)
    cell('roof', 7, 2); S.rect(0, 0, CELL, CELL, (186, 172, 152), 0, 235)
    for _ in range(26): x, y = r.integers(0, 440, 2); w, hh = r.integers(30, 130, 2); v = int(r.integers(-14, 14)); S.rect(x, y, min(511, x + w), min(511, y + hh), (180 + v, 166 + v, 146 + v), 0, 235)
    # mosque: geometric screen window, pointed arch window, carved band, dome cladding
    cell('mosq_arch', 0, 3, 1, 2); S.rect(0, 0, 512, 1024, (255, 255, 255), 0, 180, 0, 255)
    def ogive(cx, w, top, spring, bot, col, z, rough, tint=0, metal=0):
        pts = [(cx - w, bot), (cx - w, spring)] + [(cx - w * math.cos(t * math.pi / 2) ** 1.0 if t < 1 else cx, spring - (spring - top) * math.sin(t * math.pi / 2) ** .92) for t in np.linspace(0, 1, 16)] + [(cx + w * math.cos(t * math.pi / 2), spring - (spring - top) * math.sin(t * math.pi / 2) ** .92) for t in np.linspace(1, 0, 16)] + [(cx + w, spring), (cx + w, bot)]
        S.poly(pts, col, z, rough, metal, tint)
    ogive(256, 216, 40, 300, 990, (222, 208, 182), 8, 170); ogive(256, 180, 84, 310, 984, (120, 104, 84), -10, 200); ogive(256, 166, 100, 316, 976, (24, 40, 54), -18, 20)
    for k in range(110, 420, 42): S.line([(k, 110), (k, 976)], 8, (214, 198, 168), -4, 170)
    for k in range(150, 980, 42): S.line([(92, k), (420, k)], 8, (214, 198, 168), -4, 170)
    for i in range(110, 420, 84):
        for j in range(360, 960, 84): S.poly([(i, j - 34), (i + 34, j), (i, j + 34), (i - 34, j)], (222, 206, 176), -2, 170)
    ogive(256, 168, 94, 314, 320, (24, 40, 54), -18, 20) if False else None
    cell('band', 1, 3, 2, 1); S.rect(0, 0, 1024, 512, (236, 226, 206), 0, 180)
    for i in range(8):
        for j in range(4):
            cx, cy = i * 128 + 64, j * 128 + 64
            for q, col, z in ((58, (206, 186, 146), 5), (44, (240, 232, 214), 2), (26, (188, 160, 106), 6)):
                S.poly([(cx + q * math.cos(k * math.pi / 8) * (1 if k % 2 else .72), cy + q * math.sin(k * math.pi / 8) * (1 if k % 2 else .72)) for k in range(16)], col, z, 170)
    cell('mosq_door', 3, 3, 1, 2); S.rect(0, 0, 512, 1024, (98, 60, 34), 0, 120)
    for x in (24, 272):
        for j in range(4):
            S.rect(x, 24 + j * 250, x + 216, 250 + j * 250, (122, 78, 44), 4, 110); cx, cy = x + 108, 137 + j * 250
            for q, col in ((90, (150, 104, 60)), (62, (92, 56, 32)), (34, (206, 172, 96))): S.poly([(cx + q * math.cos(k * math.pi / 8) * (1 if k % 2 else .7), cy + q * math.sin(k * math.pi / 8) * (1 if k % 2 else .7)) for k in range(16)], col, 6, 110)
    S.rect(250, 0, 262, 1024, (50, 30, 16), -8)
    cell('zinc', 4, 3); S.rect(0, 0, 512, 512, (150, 164, 172), 0, 120, 120)
    for k in range(0, 512, 64): S.rect(k, 0, k + 7, 512, (186, 198, 204), 8, 110, 130)
    for k in range(0, 512, 128): S.rect(0, k, 512, k + 3, (124, 138, 146), -2, 130, 110)
    cell('marble', 5, 3); S.rect(0, 0, 512, 512, (226, 218, 204), 0, 90)
    for i in range(4):
        for j in range(4): v = int(r.integers(-7, 7)); S.rect(i * 128 + 2, j * 128 + 2, i * 128 + 126, j * 128 + 126, (228 + v, 219 + v, 203 + v), 2, 80)
    cell('acunit', 6, 3); S.rect(0, 0, 512, 512, (222, 220, 212), 0, 150); S.ell(60, 40, 440, 420, (60, 60, 60), -14, 180); 
    for k in range(60, 440, 18): S.line([(60, k), (440, k)], 4, (206, 204, 196), 4, 150)
    cell('balus', 7, 3); S.rect(0, 0, 512, 512, (240, 234, 222), 0, 200, 0, 255); 
    for k in range(20, 512, 64): S.rect(k + 26, 60, k + 58, 460, (70, 62, 54), -18, 230)
    # half resolution, normals from height, gutter-safe because cells fill edge to edge
    c = np.asarray(S.c.resize((2048, 2048), Image.LANCZOS), float) / 255; o = np.asarray(S.o.resize((2048, 2048), Image.BOX), float) / 255; z = np.asarray(S.z.filter(ImageFilter.GaussianBlur(1.2)) if False else S.z.resize((2048, 2048), Image.BOX))
    g = fbm(2048, 2.0, 3, 300, 41); c = c * (1 + .035 * g)[..., None]
    save('facade_a.jpg', c, 90); save('facade_n.jpg', normal(z, .22), 92); save('facade_o.jpg', o, 90)

# ------------------------------------------------------------------------------------------------ foliage
def foliage():
    W = 2048; im = Image.new('RGBA', (W, W), (70, 92, 40, 0)); d = ImageDraw.Draw(im); r = np.random.default_rng(12); H = W // 2
    def leaf(x, y, ang, L, w, col):
        ca, sa = math.cos(ang), math.sin(ang); pts = [(t, w * math.sin(math.pi * t ** .8)) for t in np.linspace(0, 1, 7)]; poly = [(x + ca * t * L - sa * v, y + sa * t * L + ca * v) for t, v in pts] + [(x + ca * t * L + sa * v, y + sa * t * L - ca * v) for t, v in pts[::-1]]
        d.polygon(poly, fill=col + (255,)); d.line([(x, y), (x + ca * L * .95, y + sa * L * .95)], fill=tuple(min(255, int(c * 1.25)) for c in col) + (255,), width=2)
    def shade(base, y): f = r.uniform(.62, 1.25); return tuple(int(np.clip(c * f, 0, 255)) for c in base)
    # neem spray (0,0)
    for b in range(74):
        a = r.uniform(0, 2 * math.pi); rad = H * .40 * math.sqrt(r.random()); x, y = H / 2 + rad * math.cos(a), H / 2 + rad * math.sin(a); th = a + r.uniform(-.7, .7); d.line([(x, y), (x + math.cos(th) * 120, y + math.sin(th) * 120)], fill=(96, 84, 52, 255), width=4)
        for k in range(9):
            for s in (-1, 1): leaf(x + math.cos(th) * k * 13, y + math.sin(th) * k * 13, th + s * (1.0 - k * .05), r.uniform(48, 70), r.uniform(6, 9), shade((86, 116, 44), y))
    # damas / conocarpus spray (1,0)
    for b in range(150):
        a = r.uniform(0, 2 * math.pi); rad = H * .42 * math.sqrt(r.random()); x, y = H * 1.5 + rad * math.cos(a), H / 2 + rad * math.sin(a); th = a + r.uniform(-.8, .8)
        for k in range(6): leaf(x + math.cos(th) * k * 16, y + math.sin(th) * k * 16, th + r.uniform(-1, 1), r.uniform(56, 90), r.uniform(9, 14), shade((66, 104, 44), y))
    # palm frond (0,1): stem along x, leaflets angled forward
    y0 = H + H / 4
    d.line([(10, y0), (H - 20, y0)], fill=(150, 146, 84, 255), width=11)
    for k in range(110):
        t = k / 109; x = 26 + t * (H - 60); L = 210 * math.sin(math.pi * min(1, .18 + t * .80)) ** .7
        for s in (-1, 1): leaf(x, y0, s * (1.12 - .72 * t) + r.uniform(-.06, .06), L * r.uniform(.85, 1.1), r.uniform(5, 7), shade((112, 128, 66), y0))
    # dry frond skirt (0,1.5)
    y0 = H + H * 3 / 4
    d.line([(10, y0), (H - 20, y0)], fill=(140, 116, 78, 255), width=11)
    for k in range(80):
        t = k / 79; x = 26 + t * (H - 60); L = 190 * math.sin(math.pi * min(1, .2 + t * .78)) ** .7
        for s in (-1, 1): leaf(x, y0, s * (1.0 - .6 * t) + r.uniform(-.25, .25), L * r.uniform(.6, 1.05), r.uniform(4, 6), shade((156, 128, 86), y0))
    # bougainvillea (1,1) left half, dry grass right half
    for b in range(520):
        x, y = H + H * .25 + r.normal() * H * .095, H * 1.5 + r.normal() * H * .16
        if not (H + 8 < x < H * 1.5 - 60 and H + 60 < y < 2 * H - 60): continue
        if r.random() < .45: leaf(x, y, r.uniform(0, 6.3), r.uniform(26, 44), r.uniform(7, 11), shade((78, 110, 48), y))
        else:
            c = shade((196, 44, 120), y)
            for k in range(3): leaf(x, y, r.uniform(0, 6.3), r.uniform(22, 36), r.uniform(8, 12), c)
    for b in range(260):
        x = H * 1.5 + r.uniform(40, H / 2 - 40); a = -math.pi / 2 + r.normal() * .32; L = r.uniform(180, 620); px, py = x, 2 * H - 6; c = shade((178, 152, 92), 0)
        for k in range(8): nx, ny = px + math.cos(a) * L / 8, py + math.sin(a) * L / 8; d.line([(px, py), (nx, ny)], fill=c + (255,), width=max(1, 6 - k // 2)); px, py = nx, ny; a += r.normal() * .08
    a = np.asarray(im).astype(float); al = a[..., 3:] / 255                                          # bleed colour into the transparent texels
    blur = Image.fromarray((a[..., :3] * al).astype('u1')).filter(ImageFilter.GaussianBlur(8)); bw = Image.fromarray((al[..., 0] * 255).astype('u1')).filter(ImageFilter.GaussianBlur(8)); b = np.asarray(blur, float) / np.maximum(np.asarray(bw, float)[..., None] / 255, .02)
    rgb = np.where(al > .5, a[..., :3], np.clip(b, 0, 255)); Image.fromarray(np.dstack([rgb, a[..., 3]]).astype('u1')).resize((1024, 1024), Image.LANCZOS).save(OUT / 'foliage.webp', quality=88, method=5)

for f in (ground, facade, foliage):
    if len(sys.argv) < 2 or f.__name__ in sys.argv[1:]: f(); print(f.__name__)
if cellmap: (OUT.parent.parent / 'src/world').mkdir(parents=True, exist_ok=True); (OUT.parent.parent / 'src/world/cells.json').write_text(json.dumps(cellmap))
