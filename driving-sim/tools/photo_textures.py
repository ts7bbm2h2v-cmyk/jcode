"""Builds the game's surface maps from Poly Haven photo scans (all CC0; names in SRC below).
    python tools/photo_textures.py <folder with <id>_{d,n,r,h}.jpg at 1k> [ground] [walls] [facade]
Every colour map is flattened (large blotches removed, so tiles do not show) and set to the tone measured from
street photographs of Khartoum. Normal maps keep the OpenGL convention; their blue channel carries height."""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
from PIL import ImageFile; ImageFile.MAXBLOCK = 1 << 24
import textures as T
PH = Path(sys.argv[1]); OUT = T.OUT; WANT = sys.argv[2:] or ['ground', 'walls', 'facade']; N = 1024
def im(i, k, n=N, mode='RGB'): return np.asarray(Image.open(PH / f'{i}_{k}.jpg').convert(mode).resize((n, n), Image.LANCZOS), float) / 255
def blur(a, r):                                   # wrapping gaussian through the spectrum
    f = np.fft.fftfreq(a.shape[0]) * a.shape[0], np.fft.fftfreq(a.shape[1]) * a.shape[1]; k = np.exp(-2 * (np.pi * r) ** 2 * ((f[0][:, None] / a.shape[0]) ** 2 + (f[1][None] / a.shape[1]) ** 2)); g = lambda x: np.fft.ifft2(np.fft.fft2(x) * k).real
    return g(a) if a.ndim == 2 else np.stack([g(a[..., c]) for c in range(a.shape[2])], -1)
lum = lambda a: a @ np.array([.3, .59, .11])
def tone(a, target, keep=.35, sat=1.0, con=1.0, r=90):
    """keep = how much of the large-scale blotching survives."""
    low = blur(a, r); a = a / np.maximum(low * (1 - keep) + low.mean((0, 1)) * keep, .02); a = a / a.mean((0, 1)); l = lum(a)[..., None]; a = np.maximum(l + (a - l) * sat, 0) ** con; return np.clip(a / a.mean((0, 1)) * np.array(target) / 255, 0, 1)
def height(i, r=14): h = im(i, 'h', mode='L'); h = h - blur(h, r); return np.clip(h / (h.std() * 5) + .5, 0, 1)
def put(name, a, q=88, full=False): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')).save(OUT / name, quality=q, subsampling=0 if full else 2, optimize=True); print(name, (OUT / name).stat().st_size // 1024, 'KB')
def nrm(i, h=None, s=1.0): n = im(i, 'n'); n[..., :2] = (n[..., :2] - n[..., :2].mean((0, 1))) * s + .5; n[..., 2] = height(i) if h is None else h; return n
def unit(a, r=0): a = a - blur(a, r) if r else a; return np.clip((a - a.mean()) / (a.std() * 5) + .5, 0, 1)

if 'ground' in WANT:
    put('sand_a.jpg', tone(im('dirt_floor', 'd'), (203, 172, 136), .25, .85)); put('sand_n.jpg', nrm('dirt_floor'), 84, True)                    # 2.07 m
    put('grit_a.jpg', tone(im('sandy_gravel_02', 'd'), (186, 156, 122), .3, .9, 1.25))                                                              # 2.53 m
    put('asphalt_a.jpg', tone(im('asphalt_04', 'd'), (128, 123, 117), .45, .8, 1.35)); put('asphalt_n.jpg', nrm('asphalt_04', s=1.2), 84, True)     # 4.04 m
    crack = lum(im('asphalt_02', 'd')); crack = np.clip((blur(crack, 9) - crack - .045) * 9, 0, 1); put('macro.jpg', np.stack([unit(lum(im('dirt_aerial_03', 'd'))), unit(lum(im('aerial_asphalt_01', 'd'))), crack], -1), 86, True)  # 25 m, 12 m, 3 m
if 'walls' in WANT:
    put('plaster_a.jpg', tone(im('painted_plaster_wall', 'd'), (196, 196, 196), .9, .35, 1.3)); put('plaster_n.jpg', nrm('painted_plaster_wall', s=1.3), 84, True)  # 2 m
    b = im('brick_wall_006', 'd'); m = np.clip((lum(b) - .50) * 5, 0, 1)[..., None]; b = tone(b, (158, 104, 78), .5, .72); put('brick_a.jpg', b * (1 - m * .35) + np.array([196, 176, 150]) / 255 * m * .35); put('brick_n.jpg', nrm('brick_wall_006'), 84, True)  # 3 m
    put('paving_a.jpg', tone(im('pavement_03', 'd'), (172, 146, 122), .5, 1.1)); put('paving_n.jpg', nrm('pavement_03'), 84, True)                  # 2 m
if 'facade' in WANT:
    S = T.facade(); W, H = 2048, 256 * T.ROWS; C = 256
    c = np.asarray(S.c.resize((W, H), Image.LANCZOS), float) / 255; o = np.asarray(S.o.resize((W, H), Image.BOX), float) / 255; z = np.asarray(S.z.resize((W, H), Image.BOX), float).copy(); fill = np.asarray(S.c.resize((W, H), Image.NEAREST), float).std(-1)
    tile = lambda a, m: np.tile(a, (2, 2) + (1,) * (a.ndim - 2))[:int(H * 1), :][:H, :] if a.shape[0] * 2 >= H and a.shape[1] * 2 >= W else a
    P = lambda i, k='d', mode='RGB': tile(im(i, k, 1024, mode), 0)
    tint, metal, rough = o[..., 2], o[..., 1], o[..., 0]
    plas = lum(P('painted_plaster_wall')); plas = plas / plas.mean(); stain = lum(P('plastered_wall_03')); stain = stain / blur(stain, 120).mean(); wear = lum(P('green_metal_rust')); wear = wear / wear.mean(); rust = P('rust_coarse_01'); wood = lum(P('wood_table_worn')); wood = wood / wood.mean(); grime = T.fbm(2048, 1.6, 6, 400, 77)[:H, :W]
    is_plaster, is_metal = (tint > .5) & (metal < .1), (metal > .15); glass = rough < .12
    c *= np.where(is_plaster, .25 + .75 * plas * stain ** .35, 1)[..., None]; c *= np.where(is_metal, wear ** .55, 1)[..., None]
    def box(n): cx, cy = T.cellmap[n][0] * 8, round((1 - T.cellmap[n][1] - T.cellmap[n][3]) * T.ROWS); w, h = T.cellmap[n][2] * 8, round(T.cellmap[n][3] * T.ROWS); return slice(int(cy * C), int((cy + h) * C)), slice(int(cx * C), int((cx + w) * C))
    for n in ('door', 'mosq_door'): s = box(n); c[s] *= (np.rot90(wood[:1024, :1024])[:c[s].shape[0], :c[s].shape[1]] ** 1.4)[..., None]
    def photo(n, i, m, target, zs, crop=1.0, sat=.7, con=1.0, r=.5, me=0.0, ti=0.0):                                                  # whole cell from a scan; m = metres of the scan shown
        s = box(n); sh = c[s].shape[:2]; f = lambda k, mode: np.asarray(Image.open(PH / f'{i}_{k}.jpg').convert(mode).crop((0, 0, int(1024 * crop), int(1024 * crop))).resize((sh[1], sh[0]), Image.LANCZOS), float) / 255
        a = f('d', 'RGB'); a = a / a.mean((0, 1)); l = lum(a)[..., None]; c[s] = np.clip((l + (a - l) * sat) ** con * np.array(target) / 255, 0, 1); h = f('h', 'L'); z[s] = (h - h.mean()) / h.std() * zs; o[s] = (r, me, ti)
    photo('shutter', 'painted_metal_shutter', 2, (158, 162, 164), 3.2, 1, .6, 1.2, .5, .35); photo('corrugated', 'worn_corrugated_iron', 1, (206, 206, 206), 3.5, .55, .25, .9, .5, .4, 1); photo('stone', 'sandstone_blocks_08', 2, (206, 184, 148), 1.4, 1, .8, 1.3, .85); photo('slabedge', 'concrete_wall_007', 2, (172, 166, 154), .8, 1, .6, 1.2, .9); photo('zinc', 'corrugated_iron', 1, (160, 168, 172), 3.5, .5, .5, 1.6, .42, .55)
    # shade: recesses darken, ledges drip, the feet of gates and doors rust and gather sand
    ao = np.ones((H, W))
    for r, k in ((3, .035), (9, .03), (26, .016)): ao *= np.clip(1 - k * np.maximum(blur(z, r) - z, 0), .35, 1)
    drip = np.zeros((H, W)); ledge = np.maximum(blur(z, 1.5) - np.roll(blur(z, 1.5), -4, 0), 0)                                       # height falling away downwards
    cols = np.clip(T.fbm(2048, .8, 20, 500, 5)[0][:W] * .5 + .45, 0, 1); d = np.zeros(W)
    for y in range(H): d = np.zeros(W) if y % C == 0 else np.maximum(d * .985, np.clip(ledge[y] * .25, 0, 1)); drip[y] = d
    drip = blur(drip * cols[None], .8); c *= (ao * (1 - .30 * np.clip(drip, 0, 1) * (~glass)))[..., None]
    yy = (np.arange(H) % C / C)[:, None]; foot = np.clip((yy - .80) * 5, 0, 1) * np.clip(.55 + .35 * grime, 0, 1); gates = np.zeros((H, W)); gates[C:2 * C, :6 * C] = 1; gates[C:2 * C, 7 * C:] = 1
    rm = np.clip(foot * gates * is_metal + np.clip(grime * .5 - .75, 0, 1) * is_metal * gates, 0, .8)[..., None]; c = c * (1 - rm) + rust * 1.15 * rm; o[..., 0] = np.maximum(o[..., 0], rm[..., 0] * .95); o[..., 1] *= 1 - rm[..., 0]; o[..., 2] *= 1 - rm[..., 0]
    # panes: a sky gradient, a bright edge and dust in the corners instead of flat colour
    if glass.any(): g = np.clip(1.35 - yy * .8 + .06 * grime, .5, 1.6); dust = np.clip((1 - ao) * 2.2 + .10 + .05 * grime, 0, .5)[..., None]; q = c * g[..., None]; q = q * (1 - dust) + np.array([.50, .42, .32]) * dust; c = np.where(glass[..., None], q, c); o[..., 0] = np.where(glass, .06 + dust[..., 0] * .9, o[..., 0])
    n = T.normal(z, .30); n[..., 2] = ao; put('facade_a.jpg', c, 90); put('facade_n.jpg', n, 88, True); put('facade_o.jpg', o, 88)
    (OUT.parent.parent / 'src/world/cells.json').write_text(json.dumps(T.cellmap))
