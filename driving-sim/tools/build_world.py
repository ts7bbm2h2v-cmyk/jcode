"""Turn the raw open data into the game's world files.

Local frame: metres, x = east, z = south, origin = Al-Noor Mosque (15.6270 N, 32.5608 E).
Everything measured comes from the sources. Everything the sources do not hold (compound walls, wall
colours, gates, potholes, poles) is generated from a fixed seed and is marked estimated or
fictionalised in the reference database.
"""
import hashlib, json, math, random
from collections import Counter, defaultdict
from pathlib import Path
import numpy as np, pyarrow.parquet as pq, rasterio
from PIL import Image
from pyproj import Transformer
from shapely import STRtree, wkb
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.ops import polygonize, unary_union

HERE = Path(__file__).parent; RAW = HERE / 'raw'; OUT = HERE.parent / 'public/world'; OUT.mkdir(parents=True, exist_ok=True)
LAT0, LON0 = 15.6270, 32.5608
KX, KY = 111320 * math.cos(math.radians(LAT0)), 110650
X0, X1, Z0, Z1 = -900, 2300, -1500, 1000
BOX = box(X0, Z0, X1, Z1)
UTM = Transformer.from_crs(4326, 32636, always_xy=True)
rng = random.Random(1562)

def loc(lon, lat): return (lon - LON0) * KX, -(lat - LAT0) * KY
def inv(x, z): return LON0 + x / KX, LAT0 - z / KY
def tolocal(g):
    from shapely import transform
    return transform(g, lambda a: np.column_stack([(a[:, 0] - LON0) * KX, -(a[:, 1] - LAT0) * KY]))
def h01(*k): return int(hashlib.md5(repr(k).encode()).hexdigest()[:8], 16) / 0xffffffff
def rows(n): return pq.read_table(RAW / f'{n}.parquet').to_pylist()
def polys(g): return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area > 1]

# ---- rasters --------------------------------------------------------------------------------------
hs = [rasterio.open(p) for p in sorted(RAW.glob('h_*.tif'))]
harr = np.max([s.read(2).clip(0) for s in hs], 0); htr = hs[0].transform
s2 = {}
for d in ('20200103', '20200202', '20201108'):
    for b in ('B04', 'B08', 'TCI'):
        with rasterio.open(RAW / f's2_{b}_{d}.tif') as s: s2[d, b] = s.read().astype(np.float32); s2tr = s.transform
med = lambda b: np.median([s2[d, b] for d in ('20200103', '20200202', '20201108')], 0)
RED, NIR, TCI = med('B04')[0], med('B08')[0], med('TCI')
NDVI = (NIR - RED) / (NIR + RED + 1)
def rc(tr, x, z):
    u, v = UTM.transform(*inv(x, z)); return int((tr.f - v) / -tr.e), int((u - tr.c) / tr.a)
def at(a, tr, x, z, default=0):
    r, c = rc(tr, x, z); return float(a[r, c]) if 0 <= r < a.shape[0] and 0 <= c < a.shape[1] else default

# ---- roads ----------------------------------------------------------------------------------------
EN = {'شارع الحاج يوسف': 'Al-Haj Yousif Street', 'شارع النيل': 'Nile Street', 'شارع الشهيد محمد هاشم مطر': 'Martyr Mohamed Hashim Matar Street',
      'شارع عبد ختم': 'Obeid Khatim Street', 'شارع الشفاء': 'Al-Shifa Street', 'شارع المعرض': 'Al-Maarad Street', 'شارع القيادة': 'Al-Qiyada Street',
      'شارع حجار': 'Haggar Street', 'طريق طه الروبي': 'Taha Al-Roubi Road', 'شارع الشيخ ادريس ابراهيم': 'Sheikh Idris Ibrahim Street',
      'شارع بحرى الصناعات': 'Bahri Industries Street', 'شارع المنطقة الصناعية بحري".': 'Bahri Industrial Area Street', 'شارع الصفا': 'Al-Safa Street',
      'طريق مدرسة الملك فهد': 'King Fahd School Road', 'شارع 6': 'Street 6', 'شارع البلدية': 'Al-Baladiya Street', 'جسر النيل الأزرق': 'Blue Nile Bridge'}
CLS = ['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service']
roads, node_id, nodes = [], {}, []
def node(p):
    k = (round(p[0], 1), round(p[1], 1))
    if k not in node_id: node_id[k] = len(nodes); nodes.append(k)
    return node_id[k]
for r in rows('segment'):
    c = r['class']
    if r['subtype'] != 'road' or c not in CLS: continue
    g = tolocal(wkb.loads(r['geometry'])); 
    if not g.intersects(BOX): continue
    if any((x or {}).get('value') for x in (r['level_rules'] or [])) : lvl = 1
    else: lvl = 0
    ow = 0
    for a in r['access_restrictions'] or []:
        w = a.get('when') or {}
        if a.get('access_type') == 'denied' and w.get('heading') == 'backward' and not (w.get('mode') or w.get('using')): ow = 1
        if a.get('access_type') == 'denied' and w.get('heading') == 'forward' and not (w.get('mode') or w.get('using')): ow = -1
    tag = (r['road_surface'] or [{}])[0].get('value') if r['road_surface'] else None
    name = ((r['names'] or {}).get('primary') or '').strip()
    bright = np.median([at(RED, s2tr, *g.interpolate(t, normalized=True).coords[0], 2300) for t in np.linspace(.15, .85, 6)])
    if c in ('primary', 'secondary', 'tertiary'): surf, conf = (1 if c == 'tertiary' else 0), 'supported' if tag else 'estimated'
    elif tag == 'unpaved': surf, conf = 2, 'supported'
    elif tag in ('paved', 'paving_stones'): surf, conf = 1, 'supported'
    else: surf, conf = (1 if bright < 2080 or c == 'unclassified' else 2), 'estimated'
    width = {'primary': 9.5 if ow else 13, 'secondary': 8 if ow else 11, 'tertiary': 7.5 if ow else 9, 'unclassified': 7, 'residential': 6.5, 'service': 4.8}[c]
    pts = list(g.coords)
    if ow == -1: pts.reverse(); ow = 1
    # split at connectors so the traffic graph has real junctions
    cuts = sorted({round(k['at'], 6) for k in r['connectors']} | {0.0, 1.0})
    if ow and pts[0] != g.coords[0]: cuts = sorted(1 - k for k in cuts)
    line = LineString(pts); L = line.length
    if L < 1: continue
    for a, b in zip(cuts, cuts[1:]):
        if (b - a) * L < .5: continue
        inner = [p for p in line.coords if a * L + .05 < line.project(Point(p)) < b * L - .05]
        q = [line.interpolate(a * L).coords[0]] + inner + [line.interpolate(b * L).coords[0]]
        seg = LineString(q)
        if not seg.intersects(BOX): continue
        roads.append(dict(a=node(q[0]), b=node(q[-1]), pts=q, cls=CLS.index(c), w=width, surf=surf, conf=conf, name=name, ow=ow, lvl=lvl, g=seg))
print('roads', len(roads), 'nodes', len(nodes), 'km', round(sum(r['g'].length for r in roads) / 1000, 1), 'surf km', {s: round(sum(r['g'].length for r in roads if r['surf'] == s) / 1000, 1) for s in (0, 1, 2)}, 'oneway', sum(r['ow'] for r in roads))

VERGE = [5, 5, 5, 3, 2.2, .8]
main = [r for r in roads if r['cls'] <= 2]
paved_union = unary_union([r['g'].buffer(r['w'] / 2, cap_style='flat') for r in main])
reserve = unary_union([r['g'].buffer(r['w'] / 2 + VERGE[r['cls']]) for r in roads])
# medians: the strip that closing the gap between parallel one-way carriageways fills in
dual = unary_union([r['g'].buffer(r['w'] / 2) for r in main if r['ow'] and not r['lvl']])
gap = dual.buffer(8).buffer(-8.3).difference(unary_union([r['g'].buffer(r['w'] / 2 + .25) for r in roads]))
medians = []
for p in polys(gap):
    p = p.buffer(-.35).buffer(.35)
    for q in polys(p):
        if q.area > 25 and q.length > 24: medians.append(q.simplify(.25))
print('medians', len(medians), round(sum(m.area for m in medians)))

# ---- buildings ------------------------------------------------------------------------------------
MOSQUE_KEEP = Polygon([(-34, -128), (-20, -135), (70, -28), (58, 0), (30, 8), (-40, 4)])  # the Al-Noor plot, modelled by hand
zones = []
for r in rows('land_use'):
    g = tolocal(wkb.loads(r['geometry']))
    if g.geom_type.endswith('Polygon') and g.intersects(BOX): zones.append((r['class'], r['subtype'], ((r['names'] or {}).get('primary') or ''), g))
industrial = unary_union([g for c, s, n, g in zones if c == 'industrial'] + [Polygon([(-900, -1500), (-60, -1500), (-60, -560), (-900, -500)])])
blds = []
for r in rows('building'):
    b = r['bbox']; x, z = loc(b['xmin'], b['ymin'])
    if not (X0 - 60 < x < X1 + 60 and Z0 - 60 < z < Z1 + 60): continue
    g = tolocal(wkb.loads(r['geometry']))
    for p in polys(g):
        p = Polygon(p.exterior).simplify(.35)
        if p.geom_type != 'Polygon' or p.area < 5: continue
        if p.centroid.within(MOSQUE_KEEP): continue
        blds.append(dict(g=p, src=r['sources'][0]['dataset'], cls=r['class'], sub=r['subtype'], h=r['height'], fl=r['num_floors']))
# drop duplicates (footprints from different sources over the same house)
blds.sort(key=lambda b: (b['src'] != 'OpenStreetMap', -b['g'].area)); tree = STRtree([b['g'] for b in blds]); drop = set()
for i, b in enumerate(blds):
    if i in drop: continue
    for j in tree.query(b['g']):
        if j > i and j not in drop and b['g'].intersection(blds[j]['g']).area > .35 * blds[j]['g'].area: drop.add(j)
blds = [b for i, b in enumerate(blds) if i not in drop]
road_core = unary_union([r['g'].buffer(r['w'] / 2 - .4) for r in roads if r['cls'] < 5]); kept = []
for b in blds:
    if b['g'].intersects(road_core):
        q = [p for p in polys(b['g'].difference(road_core)) if p.area > 12]
        if not q: continue
        b['g'] = max(q, key=lambda p: p.area).simplify(.3); 
        if b['g'].geom_type != 'Polygon': continue
    kept.append(b)
blds = kept
for i, b in enumerate(blds):
    g = b['g']; c = g.representative_point(); x0, z0, x1, z1 = g.bounds
    v = [at(harr, htr, x, z) for x in np.linspace(x0 + .5, x1 - .5, 7) for z in np.linspace(z0 + .5, z1 - .5, 7) if g.contains(Point(x, z))] or [at(harr, htr, c.x, c.y)]
    m = float(np.percentile(v, 80)); a = g.area; b['hc'] = 'measured' if m > 1.8 else 'estimated'
    ind = industrial.contains(c)
    if m <= 1.8: m = 2.8 if a < 35 else 3.6
    if b['h']: m = b['h']; b['hc'] = 'mapped'
    elif b['fl']: m = b['fl'] * 3.3 + .8; b['hc'] = 'mapped'
    b['ht'] = round(min(max(m, 2.5), 42), 1); dense = c.x < -45 and not ind
    if b['sub'] == 'religious' or b['cls'] == 'mosque': k = 5
    elif a < 32: k = 6
    elif ind and a > 220: k = 3
    elif b['ht'] > 10.5 and a > 170: k = 2
    elif dense: k = 1
    elif b['ht'] > 5.2 or a > 150: k = 0
    else: k = 1
    if k in (0, 2) and h01('build', i) < .045: k = 8          # unfinished concrete frame (fictionalised)
    b['k'] = k
print('buildings', len(blds), Counter(b['k'] for b in blds), 'height source', Counter(b['hc'] for b in blds), 'median h', np.median([b['ht'] for b in blds]))
btree = STRtree([b['g'] for b in blds])

# ---- places: snap to the building front facing the nearest street ----------------------------------
SKIP_WORDS = ('شرطة', 'police', 'military', 'حربي', 'embassy', 'intellig', 'prison', 'سجن', 'house of', 'دار الخارجية', 'جثث')
SKIP_CAT = {'police_station', 'embassy', 'government_office', 'historic_site', 'senior_living_facility', 'real_estate_service', 'sport_league', 'travel_and_transportation',
            'taxi_or_ride_share_service', 'reproductive_perinatal_and_womens_care'}
KIND = {'cafe': 'cafe', 'restaurant': 'food', 'fast_food_restaurant': 'food', 'casual_eatery': 'food', 'food_and_drink': 'food', 'food_and_beverage_store': 'market', 'convenience_store': 'market',
        'pharmacy_and_drug_store': 'pharmacy', 'gas_station': 'fuel', 'muslim_place_of_worship': 'mosque', 'religious_organization': 'mosque', 'hospital': 'clinic', 'outpatient_care_facility': 'clinic',
        'dental_clinic': 'clinic', 'health_care': 'clinic', 'park': 'park', 'hotel': 'hotel', 'vehicle_dealer': 'cars', 'auto_dealer': 'cars', 'specialty_school': 'school', 'education': 'school',
        'college_university': 'school', 'campus_building': 'school', 'shopping_mall': 'mall', 'shopping': 'shop'}
main_lines = [r for r in roads if r['cls'] <= 3]; mtree = STRtree([r['g'] for r in main_lines]); rtree = STRtree([r['g'] for r in roads])
ar = lambda s: any('\u0600' <= c <= '\u06ff' for c in s)
def split_names(p):
    n = (p or '').replace('\u200f', '').strip(); parts = [q.strip(' -|') for q in n.replace('|', '\n').replace(' - ', '\n').split('\n') if q.strip(' -|')]
    A = next((q for q in parts if ar(q)), ''); E_ = next((q for q in parts if not ar(q)), '')
    return A[:34], E_[:34]
fronts, places = {}, []
def front(bi, want=None):
    g = blds[bi]['g']; best = None; xy = list(g.exterior.coords)
    for (ax, az), (bx, bz) in zip(xy, xy[1:]):
        L = math.hypot(bx - ax, bz - az)
        if L < 2.6: continue
        mid = Point((ax + bx) / 2, (az + bz) / 2); j = rtree.nearest(mid); d = roads[j]['g'].distance(mid) - (3 if roads[j]['cls'] <= 3 else 0)
        s = d - min(L, 12) * .35
        if best is None or s < best[0]: best = (s, ax, az, bx, bz, j)
    return best
for p in rows('place'):
    g = tolocal(wkb.loads(p['geometry'])); nm = (p['names'] or {}).get('primary') or ''; cat = p['basic_category'] or ''
    if not BOX.contains(g) or p['confidence'] < .35 or cat in SKIP_CAT or any(w in nm.lower() for w in SKIP_WORDS): continue
    A, E_ = split_names(nm); kind = KIND.get(cat, 'shop' if 'store' in cat or 'service' in cat else 'office')
    if 'النور' in nm and 'مجمع' in nm or nm in ('Al Noor Islamic Complex', 'مسجد النور بكافوري', 'كافوري مجمع النور'): continue
    rec = dict(ar=A, en=E_, kind=kind, x=round(g.x, 1), z=round(g.y, 1), conf=round(p['confidence'], 2), cat=cat)
    near = [i for i in btree.query(g.buffer(28)) if blds[i]['g'].area > 28 and blds[i]['k'] != 6]
    near.sort(key=lambda i: blds[i]['g'].distance(g) + main_lines[mtree.nearest(blds[i]['g'])]['g'].distance(blds[i]['g']) * .6 + (25 if i in fronts else 0))
    if near and kind not in ('mosque', 'park', 'fuel'):
        f = front(near[0]); fronts.setdefault(near[0], f); rec['b'] = int(near[0]); 
        rec['f'] = [round(v, 2) for v in f[1:5]]
    places.append(rec)
print('places', len(places), Counter(p['kind'] for p in places))
# more shop fronts on buildings that face the main streets (generic trade signs, fictionalised)
TRADES = ['بقالة', 'صيدلية', 'مخبز', 'مغسلة', 'حلاق', 'اتصالات', 'خضار وفواكه', 'ملحمة', 'قطع غيار', 'كهرباء سيارات', 'بنشر', 'ترزي', 'مكتبة', 'أدوات منزلية', 'عطور', 'مطعم فول', 'عصائر', 'مواد بناء', 'نجارة', 'حدادة']
shops = []
for i, b in enumerate(blds):
    if i in fronts or b['k'] in (5, 6, 8) or b['g'].area < 30: continue
    j = mtree.query_nearest(b['g'])[0]; r = main_lines[j]; d = r['g'].distance(b['g']) - r['w'] / 2
    pr = {0: .5, 1: .45, 2: .42, 3: .2}[r['cls']]
    if d < 17 and h01('shop', i) < pr:
        f = front(i)
        if f and roads[f[5]]['cls'] <= 3: fronts[i] = f; shops.append([i, [round(v, 2) for v in f[1:5]], TRADES[int(h01('trade', i) * len(TRADES)) % (len(TRADES) if b['k'] != 3 else 20)]])
print('generic shopfronts', len(shops))

# ---- compound walls (estimated) -------------------------------------------------------------------
faces = list(polygonize(unary_union([r['g'] for r in roads] + [BOX.exterior])))
bigs = [i for i, b in enumerate(blds) if b['g'].area >= 32]
btree_big = STRtree([blds[i]['g'] for i in bigs]); walls, gates = [], []
shop_zone = unary_union([LineString([f[1:3], f[3:5]]).buffer(7) for f in fronts.values()])
mkeep = MOSQUE_KEEP.buffer(6)
for f in faces:
    inner = f.difference(reserve).difference(mkeep)
    near = [i for i in btree_big.query(f) if blds[bigs[i]]['g'].centroid.within(f)]
    if not near or inner.is_empty: continue
    lots = unary_union([blds[bigs[i]]['g'].buffer(9 if blds[bigs[i]]['g'].centroid.x > -45 else 4.5, join_style='mitre') for i in near]).buffer(3.5, join_style='mitre').buffer(-3.5, join_style='mitre')
    lots = lots.intersection(inner)
    lots = unary_union([lots] + [blds[bigs[i]]['g'] for i in near])
    for p in polys(lots):
        if p.area < 60: continue
        ring = p.simplify(.6).exterior; n = max(8, int(ring.length / 1.5)); L = ring.length; own = []
        for k in range(n):
            q = ring.interpolate((k + .5) / n * L); j = btree_big.nearest(q); d = blds[bigs[j]]['g'].distance(q)
            own.append(None if d < .5 or shop_zone.contains(q) else bigs[j])
        # runs of one owner, broken at the ring's corners
        corners = [ring.project(Point(c)) for c in ring.coords[:-1]]; brk = sorted(set(round(c, 2) for c in corners)); cuts = set(brk)
        for k in range(n):
            if own[k] != own[k - 1]: cuts.add(round(k / n * L, 2))
        cuts = sorted(cuts | {0.0, round(L, 2)})
        for a, b_ in zip(cuts, cuts[1:]):
            if b_ - a < .6: continue
            o = own[min(n - 1, int((a + b_) / 2 / L * n))]
            if o is None: continue
            A, B = ring.interpolate(a), ring.interpolate(b_)
            walls.append([A.x, A.y, B.x, B.y, o])
best = {}
for k, w in enumerate(walls):
    L = math.hypot(w[2] - w[0], w[3] - w[1]); m = Point((w[0] + w[2]) / 2, (w[1] + w[3]) / 2); d = roads[rtree.nearest(m)]['g'].distance(m)
    if L > 6.5 and d < 13:
        s = L - d
        if w[4] not in best or s > best[w[4]][0]: best[w[4]] = (s, k)
gate_of = {k for _, k in best.values()}
walls = [[round(v, 2) for v in w[:4]] + [w[4], 1 if k in gate_of else 0] for k, w in enumerate(walls)]
print('walls', len(walls), 'km', round(sum(math.hypot(w[2] - w[0], w[3] - w[1]) for w in walls) / 1000, 1), 'gates', len(gate_of))

# ---- trees from 2020 vegetation index ---------------------------------------------------------------
solid = unary_union([b['g'].buffer(.8) for b in blds]); roadbuf = unary_union([r['g'].buffer(r['w'] / 2 + 1.2) for r in roads])
from shapely.prepared import prep
solidp, roadp, indp = prep(solid), prep(roadbuf), prep(industrial); trees = []; water = [tolocal(wkb.loads(r['geometry'])) for r in rows('water')]
river = unary_union([g for g in water if g.geom_type.endswith('Polygon') and g.area > 50000]).intersection(box(X0 - 1500, Z0, X1 + 1500, Z1 + 1500)); riverp = prep(river.buffer(4))
field = np.zeros((int((Z1 - Z0) / 10), int((X1 - X0) / 10)), bool)
for zi in range(field.shape[0]):
    for xi in range(field.shape[1]):
        x, z = X0 + xi * 10 + 5, Z0 + zi * 10 + 5; v = at(NDVI, s2tr, x, z)
        if x > 1750 and z < 350 and v > .1: field[zi, xi] = True
        if v < .19 or riverp.contains(Point(x, z)): continue
        n = (v - .16) * (2.2 if x > 1750 and z < 350 else 6.5); n = int(n) + (rng.random() < n % 1)
        for _ in range(min(n, 3)):
            q = (x + rng.uniform(-5, 5), z + rng.uniform(-5, 5)); pt = Point(q)
            if solidp.contains(pt) or roadp.contains(pt) or MOSQUE_KEEP.contains(pt): continue
            u = rng.random(); kind = 0 if u < .62 else 1 if u < .78 else 2      # neem, date palm, damas
            trees.append([round(q[0], 1), round(q[1], 1), kind, round(rng.uniform(.75, 1.25) * (.8 + min(v, .6)), 2)])
for m in medians:
    c = m.minimum_rotated_rectangle.exterior.coords; e = sorted([(math.dist(c[i], c[i + 1]), c[i], c[i + 1]) for i in range(2)])[-1]
    dx, dz = (e[2][0] - e[1][0]) / e[0], (e[2][1] - e[1][1]) / e[0]; cx, cz = m.centroid.coords[0]
    for t in np.arange(-e[0] / 2 + 6, e[0] / 2 - 5, 13):
        q = Point(cx + dx * t, cz + dz * t)
        if m.buffer(-.4).contains(q) and rng.random() < .55: trees.append([round(q.x, 1), round(q.y, 1), 1 if rng.random() < .4 else 0, round(rng.uniform(.6, .95), 2)])
print('trees', len(trees), 'river', round(river.area))

# ---- potholes and patches (positions fictionalised; density follows road class) ----------------------
holes = []
for r in roads:
    dens = {0: 1 / 260, 1: 1 / 95, 2: 1 / 70}[r['surf']]; L = r['g'].length
    for _ in range(int(L * dens) + (rng.random() < L * dens % 1)):
        t = rng.uniform(3, max(3.1, L - 3)); p = r['g'].interpolate(min(t, L)); q = r['g'].interpolate(min(t + .5, L)); dx, dz = q.x - p.x, q.y - p.y; n = math.hypot(dx, dz) or 1
        off = rng.choice([-1, 1]) * rng.uniform(.6, r['w'] / 2 - .5); rad = rng.uniform(.28, .8) * (1.5 if r['surf'] == 2 else 1)
        holes.append([round(p.x - dz / n * off, 2), round(p.y + dx / n * off, 2), round(rad, 2), round(rng.uniform(.035, .095), 3)])
print('potholes', len(holes))

# ---- neighbourhood labels -------------------------------------------------------------------------
areas = [['كافوري مربع ٩', 'Kafouri Block 9', 15.63158, 32.5669], ['كافوري مربع ١١', 'Kafouri Block 11', 15.62393, 32.56661], ['كافوري مربع ١٤', 'Kafouri Block 14', 15.62508, 32.57612],
         ['كافوري مربع ١٢', 'Kafouri Block 12', 15.62598, 32.58048], ['كافوري مربع ٨', 'Kafouri Block 8', 15.63591, 32.57856], ['كوبر', 'Kober', 15.6262, 32.5555],
         ['المنطقة الصناعية', 'Industrial Area', 15.6365, 32.5555]]
areas = [[a, e, *[round(v) for v in loc(lo, la)]] for a, e, la, lo in areas]

# ---- write ----------------------------------------------------------------------------------------
names = sorted({r['name'] for r in roads}); names.remove('') if '' in names else None; nidx = {n: i for i, n in enumerate(names)}
flat = lambda g: [round(v * 10) for p in g for v in p[:2]]
world = dict(origin=[LAT0, LON0], bounds=[X0, Z0, X1, Z1], names=[[n.strip('".'), EN.get(n, '')] for n in names], nodes=flat(nodes),
    roads=[[r['a'], r['b'], r['cls'], round(r['w'] * 10), r['surf'], r['ow'], nidx.get(r['name'], -1), r['lvl'], *flat(r['g'].simplify(.15).coords)] for r in roads],
    medians=[flat(list(m.exterior.coords)[:-1]) for m in medians],
    buildings=[[b['k'], round(b['ht'] * 10), *flat(list(b['g'].exterior.coords)[:-1])] for b in blds],
    walls=walls, trees=trees, holes=holes, places=places, shops=shops, areas=areas,
    river=[flat(p.simplify(3).exterior.coords) for p in polys(river)])
(OUT / 'world.json').write_text(json.dumps(world, ensure_ascii=False, separators=(',', ':')))
# satellite tint: rgb = 2020 ground colour, alpha = vegetation; 10 m pixels resampled onto the local frame
W, H = 320 + 160, 250 + 160; im = np.zeros((H, W, 4), np.uint8)
for j in range(H):
    for i in range(W):
        r_, c_ = rc(s2tr, X0 - 800 + i * 10 + 5, Z0 - 800 + j * 10 + 5); r_ = min(max(r_, 0), TCI.shape[1] - 1); c_ = min(max(c_, 0), TCI.shape[2] - 1)
        im[j, i, :3] = TCI[:, r_, c_]; im[j, i, 3] = np.clip((NDVI[r_, c_] - .08) * 400, 0, 255)
Image.fromarray(im[..., :3]).save(OUT / 'tint.png'); Image.fromarray(im[..., 3]).save(OUT / 'veg.png')
import os
print({f: os.path.getsize(OUT / f) // 1024 for f in os.listdir(OUT)}, 'KB')

# ---- reference database ----------------------------------------------------------------------------
db = []
def add(name_en, name_ar, x, z, street, btype, conf, src, notes, period='2018-2022 baseline'):
    lo, la = inv(x, z); db.append(dict(name=name_en, name_ar=name_ar, lat=round(la, 6), lon=round(lo, 6), street=street, type=btype, confidence=conf, sources=src, photographs=[], period=period, notes=notes))
def street_at(x, z):
    j = rtree.nearest(Point(x, z)); n = roads[j]['name']; return f"{n} / {EN.get(n, '')}" if n else 'unnamed in the source data'
OV = 'https://overturemaps.org (release 2026-12-16.0)'; OBH = 'https://sites.research.google/gr/open-buildings/temporal/ (June 2020)'
add('Al-Noor Islamic Complex', 'مجمع النور الإسلامي', 15, -53, street_at(15, -53), 'mosque', 'Verified (position, ground plan, minaret count and height, south-east side checked against photographs); Estimated (north-west side, ground-floor details)',
    [OV, OBH] + ['https://www.trcon.com.tr/projectdetails.asp?id=2 (builder: figures and photographs, read 2026-12-23)', 'https://structurae.net/en/structures/al-noor-mosque (listing only)'],
    "Builder lists 4 cone-headed minarets of 48.15 m, main domes of 11.5 m and 10.75 m, 4 quarter spheres of 11.5 m, 22 smaller domes, and a later 208 m2 dome over the former plaza. Built 2008-2010. Minaret positions, dome heights, windows, canopies, stripes and colours were measured from the day photograph with the minaret height as scale. The model has 25 small domes, following what the photographs show, against 22 in the builder's text. Photographs were used for measuring only and are not included in the game.")
db[-1]['photographs'] = ['https://www.trcon.com.tr/projeler/al-nourana.jpg (day, from the south-east)', 'https://www.trcon.com.tr/projeler/al-nour1.jpg (night, from the west)', 'https://www.trcon.com.tr/projeler/al-nour2.jpg (copper cladding of the extension dome)']
for p in places:
    add(p['en'], p['ar'], p['x'], p['z'], street_at(p['x'], p['z']), p['kind'], 'Strongly supported' if p['conf'] >= .7 else 'Estimated', [OV], f"Place record, source confidence {p['conf']}. Building front, colours and opening years are not verified for 2018-2022.")
for n in names:
    rr = [r for r in roads if r['name'] == n]; m = max(rr, key=lambda r: r['g'].length)['g'].interpolate(.5, normalized=True)
    add(EN.get(n, ''), n, m.x, m.y, n, 'road', 'Strongly supported', [OV], f"{sum(r['g'].length for r in rr):.0f} m in the built area. Width, surface wear and markings are estimated.")
for a, e, x, z in areas: add(e, a, x, z, '', 'neighbourhood', 'Strongly supported', [OV], 'Label point only; no official boundary in the source.')
meta = dict(origin=dict(lat=LAT0, lon=LON0), classes=['Verified', 'Strongly supported', 'Estimated', 'Fictionalised'],
    layers=[dict(layer='Building footprints', count=len(blds), confidence='Verified/Strongly supported', source=OV), dict(layer='Building heights', count=sum(b['hc'] != 'estimated' for b in blds), confidence='Strongly supported', source=OBH, notes='Modelled from satellite imagery, June 2020; blurred at edges'),
            dict(layer='Road lines and one-way directions', count=len(roads), confidence='Strongly supported', source=OV), dict(layer='Road surface where untagged', confidence='Estimated'), dict(layer='Trees', count=len(trees), confidence='Estimated', source='Copernicus Sentinel-2 2020 vegetation index; species and exact spots are invented'),
            dict(layer='Compound walls, gates, wall colours', confidence='Estimated'), dict(layer='Generic trade signs, potholes, unfinished buildings, poles', confidence='Fictionalised')],
    excluded='Police, military, prison, intelligence and embassy records, and private homes, are left out on purpose.', records=db)
(HERE.parent / 'KHARTOUM_REFERENCE_DATABASE.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1)); print('db', len(db), Counter(d['confidence'].split(' (')[0] for d in db))
