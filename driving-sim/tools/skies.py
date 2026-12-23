"""Turns Poly Haven pure-sky HDRIs (CC0) into the dome photos used by src/world/photo-sky.js.
Same recipe as the photo-sky kit's converter: Reinhard + sRGB, sun rolled to column 0.5, top half only, WebP.
    python -I tools/skies.py <folder with <id>_4k .hdr files> public/sky
Prints one row per photo: the sun's elevation and the haze colour near the horizon (towards the sun, away from it)."""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
# name, source, output width, mean display luminance, night (no sun search), saturation
LIST = [('low', 'syferfontein_1d_clear_puresky', 2048, .46, .85), ('late', 'syferfontein_6d_clear_puresky', 2048, .54, .72), ('mid', 'qwantani_morning_puresky', 2048, .60, 1.12), ('noon', 'kloofendal_43d_clear_puresky', 4096, .60, .95),
        ('dusk', 'qwantani_dusk_2_puresky', 2048, .36, 1.05), ('deck', 'kloofendal_overcast_puresky', 3072, .60, .8), ('broken', 'kloofendal_48d_partly_cloudy_puresky', 4096, .54, .9)]
def hdr(p):
    b = p.read_bytes(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); _, h, _, w = b[i:j].split(); h, w = int(h), int(w); d = np.frombuffer(b, np.uint8, offset=j + 1); o = np.empty((h, 4, w), np.uint8); k = 0; raw = d.tobytes()
    for y in range(h):
        assert raw[k] == 2 and raw[k + 1] == 2; k += 4
        for c in range(4):
            x = 0; row = bytearray(w)
            while x < w:
                n = raw[k]; k += 1
                if n > 128: n -= 128; row[x:x + n] = raw[k:k + 1] * n; k += 1
                else: row[x:x + n] = raw[k:k + n]; k += n
                x += n
            o[y, c] = np.frombuffer(row, np.uint8)
    o = o.transpose(0, 2, 1).astype(np.float32); return o[..., :3] * np.exp2(o[..., 3:] - 136)
srgb = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
lin = lambda x: np.where(x <= .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4)
L = lambda a: a @ np.array([.2126, .7152, .0722], np.float32); stats = {}
for name, src, W, mean, sat in LIST:
    a = hdr(SRC / f'{src}.hdr'); h, w, _ = a.shape; a = a[:h // 2]; l = L(a); y = np.arange(h // 2)
    top = np.sort(l.ravel())[-40]; ys, xs = np.nonzero(l >= top); ang = xs / w * 2 * np.pi; cx = (np.arctan2(np.sin(ang).mean(), np.cos(ang).mean()) / (2 * np.pi) * w) % w; el = 90 - (ys.mean() + .5) * 180 / h
    a = np.roll(a, int(round(w / 2 - cx)), 1); lo, hi = 1e-4, 1e4                                  # exposure for the wanted mean
    q = a[::8, ::8]
    for _ in range(40):
        e = (lo * hi) ** .5; m = srgb(np.clip(L(q) * e / (1 + L(q) * e), 0, 1)).mean(); lo, hi = (e, hi) if m < mean else (lo, e)
    t = L(a)[..., None] * e; a = a * e; o = a * (1 + t / 36) / (1 + t); g = L(o)[..., None]; o = np.clip(g + (o - g) * sat, 0, 1); d = srgb(o); d[-6:] = d[-7]
    im = Image.fromarray((d * 255 + .5).astype('u1')).resize((W, W // 4), Image.LANCZOS); im.save(OUT / f'{name}.webp', quality=90, method=6)
    r0, r1 = int(h / 2 * (1 - 7 / 90)), int(h / 2 * (1 - 1.5 / 90)); band = lin(d[r0:r1]).mean(0); u = np.arange(w) / w - .5; near, far = np.abs(u) < .07, np.abs(u) > .3
    stats[name] = dict(sun=round(float(el), 1), to=[round(float(v), 4) for v in band[near].mean(0)], away=[round(float(v), 4) for v in band[far].mean(0)]); print(name, src, stats[name], (OUT / f'{name}.webp').stat().st_size // 1024, 'KB', flush=True)
