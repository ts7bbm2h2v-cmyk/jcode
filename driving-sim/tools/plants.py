"""Puts the plant sheet together. python -I tools/plants.py <baked dir from plants.mjs> <palm textures dir> <polyhaven dir> <old foliage.webp>
Leaf clusters and tree bark: Poly Haven (CC0). Palm leaflets, palm bark and dates: evolveduk (CC-BY 4.0), see src/vehicles/credits.ts.
Writes public/tex/plants.webp (2048), plants-s.webp (1024) and bark.webp (left half tree, right half palm)."""
import sys, numpy as np
from PIL import Image, ImageFilter
B, G, H, OLD = sys.argv[1:5]; N = 2048; sheet = np.zeros((N, N, 4), np.float32)
def put(im, x, y, w, h):
    a = np.asarray(im.convert('RGBA').resize((w, h), Image.LANCZOS), np.float32); sheet[y:y + h, x:x + w] = a
def fit(p):
    k = Image.open(p); a = np.asarray(k)[..., 3]; # drop leaves that float away from the main cluster
    m = np.asarray(Image.fromarray(a).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(14))) > 70; q = np.asarray(k).copy(); q[..., 3] = np.where(m, a, 0); k = Image.fromarray(q); b = k.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox(); return k.crop(b)
for i in range(3): put(fit(f'{B}/jacaranda_tree_{i}.png'), i * 680 + 4, 4, 672, 632); put(fit(f'{B}/island_tree_02_{i}.png'), i * 680 + 4, 644, 672, 632)
# date palm frond: photographed leaflets set at an angle along the rib and tapered
src = np.asarray(Image.open(f'{G}/frond.png').convert('RGBA'), np.float32); sh, sw = src.shape[:2]
def frond(w, h, dry, seed):
    R = np.random.default_rng(seed); u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h * 2 - 1); t = np.clip((u - .03) / .96, 0, 1); W = np.minimum(1, .30 + 2.6 * t) * np.sqrt(np.clip(1 - t ** 3.2, 0, 1)); a = np.abs(v) / np.maximum(W, 1e-3)
    s = u * 2.1 - a * W * .20 + .004 * np.sin(u * 90); lx = np.where(v < 0, .497 - a * .425, .503 + a * .425); px = np.clip((lx * sw).astype(int), 0, sw - 1); py = ((s % 1) * sh).astype(int) % sh; o = src[py, px].copy(); o[..., 3] = np.where((a > .99) | (u < .03) & (np.abs(v) > .03), 0, o[..., 3]); o[..., 3] *= (o[..., 3] > 100)
    rib = np.abs(v) < .022 * (1.3 - t) + .004; o[rib] = [168, 160, 118, 255]; g = o[..., :3] @ [.3, .5, .2]; tint = np.array([150, 118, 74]) / 128 if dry else np.array([112, 128, 92]) / 118; k = .78 if dry else .62
    o[..., :3] = o[..., :3] * (1 - k) + g[..., None] * tint * k; o[..., :3] *= (.80 + .34 * a)[..., None] * (.9 + .2 * R.random((1, w)).repeat(h, 0))[..., None]
    if dry: o[..., 3] = np.where((np.sin(s * 61 + np.sign(v)) > .55) & ~rib, 0, o[..., 3])
    return Image.fromarray(np.clip(o, 0, 255).astype(np.uint8), 'RGBA')
put(frond(1360, 340, False, 1), 4, 1288, 1352, 332); put(frond(1360, 340, True, 2), 4, 1632, 1352, 332); put(Image.open(f'{G}/dates.png'), 1366, 1288, 150, 332)
old = Image.open(OLD); q = old.size[0]; put(old.crop((int(.505 * q), int(.51 * q), int(.74 * q), int(.99 * q))), 1530, 1288, 250, 510); put(old.crop((int(.755 * q), int(.51 * q), int(.995 * q), int(.99 * q))), 1790, 1288, 250, 510)
tb = Image.open(f'{H}/jacaranda_tree/textures/jacaranda_tree_trunk_diff_1k.jpg').convert('RGB'); pb = Image.open(f'{G}/bark.png').convert('RGB'); put(tb.crop((300, 0, 700, 840)), 1530, 1810, 120, 234); put(pb.crop((0, 0, 512, 1024)), 1660, 1810, 120, 234)
# spread leaf colours into the empty parts, so that smaller copies get no dark edges
a = sheet[..., 3:] / 255; rgb = sheet[..., :3]; acc = rgb * a; w = a.copy(); out = np.where(a > .5, rgb, 0); have = a > .5
for r in (2, 6, 18, 50):
    f = lambda c: np.asarray(Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(r)), np.float32)
    bw = f(np.repeat(w * 255, 3, 2)) / 255; bc = f(acc) / np.maximum(bw, 1e-3); fill = (~have) & (bw[..., :1] > .02); out = np.where(fill, bc, out); have = have | fill
sheet[..., :3] = np.where(have, out, [92, 100, 62]); im = Image.fromarray(np.clip(sheet, 0, 255).astype(np.uint8), 'RGBA')
im.save('public/tex/plants.webp', quality=80, alpha_quality=70, method=6, exact=True); im.resize((1024, 1024), Image.LANCZOS).save('public/tex/plants-s.webp', quality=80, alpha_quality=75, method=6, exact=True)
b = Image.new('RGB', (512, 512)); b.paste(Image.open(f'{H}/jacaranda_tree/textures/jacaranda_tree_trunk_diff_1k.jpg').convert('RGB').resize((512, 512), Image.LANCZOS).crop((0, 0, 256, 512))); b.paste(Image.open(f'{G}/bark.png').convert('RGB').crop((0, 0, 512, 1024)).resize((256, 512), Image.LANCZOS), (256, 0)); b.save('public/tex/bark.webp', quality=80, method=6)
