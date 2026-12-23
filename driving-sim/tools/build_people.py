#!/usr/bin/env python3
"""Builds the ten characters from the CC0 MakeHuman base mesh and morph targets.
Usage: build_people.py <makehuman data dir> <out dir>. Only the CC0 data files are read; no MakeHuman code is used."""
import json, struct, sys, collections, os
import numpy as np
import fast_simplification
from scipy.spatial import cKDTree
D, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2]
V0, F, g = [], collections.defaultdict(list), None
for l in open(D + '3dobjs/base.obj'):
    if l[:2] == 'v ': V0.append([float(x) for x in l.split()[1:4]])
    elif l[:2] == 'g ': g = l.split()[1]
    elif l[:2] == 'f ': F[g].append([int(x.split('/')[0]) - 1 for x in l.split()[1:]])
V0 = np.array(V0); F = {k: np.array(v) for k, v in F.items()}; N = len(V0)
BONES = [('hips', -1, 'pelvis'), ('spine', 0, 'spine-3'), ('chest', 1, 'spine-2'), ('neck', 2, 'neck'), ('head', 3, 'head')]
for s in 'lr':
    b = len(BONES); BONES += [('clav_' + s, 2, s + '-clavicle'), ('arm_' + s, b, s + '-shoulder'), ('fore_' + s, b + 1, s + '-elbow'), ('hand_' + s, b + 2, s + '-hand'), ('fing_' + s, b + 3, s + '-finger-3-1'), ('fing2_' + s, b + 4, s + '-finger-3-2'), ('thumb_' + s, b + 3, s + '-finger-1-2')]
for s in 'lr':
    b = len(BONES); BONES += [('thigh_' + s, 0, s + '-upper-leg'), ('shin_' + s, b, s + '-knee'), ('foot_' + s, b + 1, s + '-ankle'), ('toe_' + s, b + 2, s + '-foot-1')]
BI = {b[0]: i for i, b in enumerate(BONES)}
def reduce(n):
    s = '_l' if n.endswith('.L') else '_r' if n.endswith('.R') else ''; n = n.split('.')[0]
    if n in ('root', 'pelvis', 'spine05'): return 'hips'
    if n in ('spine04', 'spine03'): return 'spine'
    if n in ('spine02', 'spine01', 'breast'): return 'chest'
    if n.startswith('neck'): return 'neck'
    for a, b in (('clavicle', 'clav'), ('shoulder01', 'clav'), ('upperarm', 'arm'), ('lowerarm', 'fore'), ('wrist', 'hand'), ('metacarpal', 'hand'), ('finger1', 'thumb'), ('upperleg', 'thigh'), ('lowerleg', 'shin'), ('foot', 'foot'), ('toe', 'toe')):
        if n.startswith(a): return b + s
    if n.startswith('finger'): return ('fing' if n.endswith('-1') else 'fing2') + s
    return 'head'
W0 = np.zeros((N, len(BONES)))
for b, l in json.load(open(D + 'rigs/default_weights.mhw'))['weights'].items():
    a = np.array(l); W0[a[:, 0].astype(int), BI[reduce(b)]] += a[:, 1]
W0 /= np.maximum(W0.sum(1, keepdims=True), 1e-9)
def target(n):
    T = np.zeros((N, 3))
    for l in open(f'{D}targets/{n}.target'):
        if l[0] != '#' and l.strip(): i, x, y, z = l.split(); T[int(i)] = float(x), float(y), float(z)
    return T
lipU, lipL = (np.linalg.norm(target(f'mouth/mouth-{k}lip-volume-incr'), axis=1) for k in ('upper', 'lower')); LIPS = np.clip(np.maximum(lipU / lipU.max(), lipL / lipL.max()) * 2.2 - .25, 0, 1)
J = lambda V, n: V[np.unique(F['joint-' + n])].mean(0)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def shape(c):
    V = V0.copy(); G, age = c['g'], c['age']; o = np.clip((age - 25) / 50, 0, 1); lvl = lambda v: [('min', max(0, -v)), ('average', 1 - abs(v)), ('max', max(0, v))]
    for a, wa in (('young', 1 - o), ('old', o)):
        if wa < .01: continue
        V += wa * target(f'macrodetails/african-{G}-{a}')
        for m, wm in lvl(c.get('muscle', 0)):
            for w, ww in lvl(c.get('weight', 0)):
                if wa * wm * ww > .01: V += wa * wm * ww * target(f'macrodetails/universal-{G}-{a}-{m}muscle-{w}weight')
    for k, w in c.get('face', {}).items(): V += w * target(k)
    V[:, 1] -= J(V, 'ground')[1]; head = V[np.unique(F['body']), 1].max(); V *= c['h'] / head; return V

class Mesh:
    def __init__(s): s.p, s.n, s.t, s.s, s.w, s.f, s.k = [], [], [], [], [], [], 0
    def add(s, P, faces, W, slot, tint=None, flip=False):
        T = np.vstack([faces[:, [0, 1, 2]], faces[:, [0, 2, 3]]]) if faces.shape[1] == 4 else faces; T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
        u, inv = np.unique(T, return_inverse=True); T = inv.reshape(T.shape); P = P[u]; W = W[u]; tint = np.ones((len(u), 3)) if tint is None else tint[u]; n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); nn = np.zeros_like(P)
        for i in range(3): np.add.at(nn, T[:, i], n)
        nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-12)
        if flip: T = T[:, ::-1]; nn = -nn
        s.p.append(P); s.n.append(nn); s.t.append(tint); s.s.append(np.full(len(u), slot)); s.w.append(W); s.f.append(T + s.k); s.k += len(u)
    def done(s): return [np.concatenate(x) for x in (s.p, s.n, s.t, s.s, s.w, s.f)]
def normals(P, faces):
    T = np.vstack([faces[:, [0, 1, 2]], faces[:, [0, 2, 3]]]); n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); nn = np.zeros_like(P)
    for i in range(3): np.add.at(nn, T[:, i], n)
    return nn / np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-12)
def relax(P, faces, it, k=.5, fix=None):
    E = np.unique(np.sort(np.vstack([faces[:, [i, (i + 1) % faces.shape[1]]] for i in range(faces.shape[1])]), axis=1), axis=0); P = P.copy(); d = np.zeros(len(P)); np.add.at(d, E[:, 0], 1); np.add.at(d, E[:, 1], 1); d = np.maximum(d, 1)
    for _ in range(it):
        A = np.zeros_like(P); np.add.at(A, E[:, 0], P[E[:, 1]]); np.add.at(A, E[:, 1], P[E[:, 0]]); Q = P + (A / d[:, None] - P) * k; m = d > 1; P[m] = Q[m] if fix is None else np.where(fix[m, None], P[m], Q[m])
    return P

def border(P, faces, it=6, k=.5, ok=None):
    m = faces.shape[1]; e = np.vstack([faces[:, [i, (i + 1) % m]] for i in range(m)]); e = e[e[:, 0] != e[:, 1]]; u, c = np.unique(np.sort(e, 1), axis=0, return_counts=True); u = u[c == 1]; P = P.copy(); d = np.zeros(len(P)); np.add.at(d, u[:, 0], 1); np.add.at(d, u[:, 1], 1); q = d == 2
    if ok is not None: q &= ok
    for _ in range(it):
        A = np.zeros_like(P); np.add.at(A, u[:, 0], P[u[:, 1]]); np.add.at(A, u[:, 1], P[u[:, 0]]); P[q] += (A[q] / 2 - P[q]) * k
    return P
def hull(f, r, rad):
    t = cKDTree(f); return np.array([r[i].max() for i in t.query_ball_point(f, rad)])

SKIN, HAIR, TOP, BOTTOM, SHOE, HEADW, EYE, SOLE = range(8)
def person(c):
    V = shape(c); M = Mesh(); W = W0; body, tights, skirt = F['body'], F['helper-tights'], F['helper-skirt']; H = c['h'] / 1.75; cm = .01 * H; nb, nt = normals(V, body), normals(V, tights); j = lambda n: J(V, n); arms = W[:, [i for n, i in BI.items() if n[:3] in ('arm', 'for', 'han', 'fin', 'thu')]].sum(1); hands = W[:, [i for n, i in BI.items() if n[:3] in ('han', 'fin', 'thu')]].sum(1); legs = W[:, [i for n, i in BI.items() if n[:3] in ('thi', 'shi', 'foo', 'toe')]].sum(1); feet = W[:, [i for n, i in BI.items() if n[:3] in ('foo', 'toe')]].sum(1)
    ta, tl = np.full(N, -1.), np.full(N, -1.)
    for s, sg in (('l', 1), ('r', -1)):
        S, E, Hd, U, Kn, A = (j(f'{s}-{x}') for x in ('shoulder', 'elbow', 'hand', 'upper-leg', 'knee', 'ankle')); side = V[:, 0] * sg > 0
        for (a, b, d, out, m) in ((S, E, Hd, ta, arms > .35), (U, Kn, A, tl, legs > .3)):
            q = side & m; u1 = ((V - a) @ (b - a)) / ((b - a) @ (b - a)); u2 = ((V - b) @ (d - b)) / ((d - b) @ (d - b)); out[q] = np.where(u2[q] > 0, 1 + u2[q], np.clip(u1[q], -.5, 1))
    eye = (j('l-eye') + j('r-eye')) / 2; mouth = np.array([0, V[LIPS > .5, 1].mean(), V[LIPS > .5, 2].max()]); hc = np.array([0, eye[1] + 1.5 * cm, j('head')[2] + 1.5 * cm]); crown = V[np.unique(body), 1].max(); neckY = j('neck')[1]; headv = W[:, BI['head']] > .5
    # ---- garment helpers
    tors = np.unique(tights); tors = tors[(arms[tors] < .3) & (V[tors, 1] < j('l-shoulder')[1] + 1 * cm)]; pts = V[np.concatenate([tors, np.unique(skirt)])]; zc = V[tors, 2].mean()
    def hang(margin, flare, start, tight=0.):
        ys = np.linspace(start, 0, 60); th = np.linspace(-np.pi, np.pi, 73)[:-1]; a = np.arctan2(pts[:, 0], pts[:, 2] - zc); r = np.hypot(pts[:, 0], pts[:, 2] - zc); R = np.zeros((60, 72))
        for i, y in enumerate(ys):
            k = np.abs(pts[:, 1] - y) < 3.2 * cm
            for q, t in enumerate(th):
                d = np.abs((a[k] - t + np.pi) % (2 * np.pi) - np.pi) < .13; R[i, q] = r[k][d].max() if d.any() else 0
        for q in range(72): z = R[:, q] > 0; R[:, q] = np.interp(np.arange(60), np.arange(60)[z], R[z, q])
        for i in range(1, 60): R[i] = np.maximum(R[i], R[i - 1] * (1 - tight * .02))
        ker = np.array([1, 3, 5, 3, 1.]) / 13; R = sum(np.roll(R, s, 1) * w for s, w in zip(range(-2, 3), ker)); R = R + margin * np.clip(.25 + (start - ys) / (22 * cm), .25, 1)[:, None] + flare * np.clip((start * .75 - ys) / start, 0, 1)[:, None] ** 1.3
        def f(P):
            aa = (np.arctan2(P[:, 0], P[:, 2] - zc) + np.pi) / (2 * np.pi) * 72; ii = np.clip((start - P[:, 1]) / start * 59, 0, 58.999); i0, q0 = ii.astype(int), np.floor(aa).astype(int) % 72; fi, fq = ii - i0, aa - np.floor(aa); q1 = (q0 + 1) % 72; return (R[i0, q0] * (1 - fq) + R[i0, q1] * fq) * (1 - fi) + (R[i0 + 1, q0] * (1 - fq) + R[i0 + 1, q1] * fq) * fi
        return f
    def push(P, idx, f, w):
        r = np.hypot(P[idx, 0], P[idx, 2] - zc) + 1e-9; k = 1 + (np.maximum(f(P[idx]) / r, 1) - 1) * w; P[idx, 0] *= k; P[idx, 2] = zc + (P[idx, 2] - zc) * k
    def sleeve(P, end, loose):
        for s, sg in (('l', 1), ('r', -1)):
            S, E, Hd = (j(f'{s}-{x}') for x in ('shoulder', 'elbow', 'hand')); q = np.where((ta > .12) & (V[:, 0] * sg > 0) & (hands < .8))[0]; u = ta[q]; ax = np.where((u < 1)[:, None], S + (E - S) * np.clip(u, 0, 1)[:, None], E + (Hd - E) * np.clip(u - 1, 0, 1)[:, None]); d = P[q] - ax; r = np.linalg.norm(d, axis=1, keepdims=True); want = np.maximum(r, (4.0 * cm + loose * cm * smooth(.35, end, u) ** 1.2)[:, None]); P[q] = ax + d / np.maximum(r, 1e-6) * (r + (want - r) * smooth(.30, .65, u)[:, None])
    rs0 = np.random.RandomState(c['seed'] + 50); shY = j('l-shoulder')[1]; chestY = j('spine-2')[1] + 4 * cm
    def top(end, hem, loose, slot, sl=1., off=.7, neck=0.):
        P = V + nt * off * cm; f = hang(loose * cm, .3 * cm, chestY); idx = np.where((arms < .3) & (V[:, 1] < chestY + 6 * cm))[0]; push(P, idx, f, 1 - smooth(chestY - 4 * cm, chestY + 6 * cm, V[idx, 1])); sleeve(P, end, sl); m = (ta < end) & (V[:, 1] > hem) & (feet < .5) & (V[:, 1] < neckY + (.5 + neck) * cm); fc = tights[m[tights].all(1)]; P = border(relax(P, fc, 4, .45), fc, 8); M.add(P, fc, W, slot); M.add(P, fc, W, slot, np.full((N, 3), .4), True); return m
    def robe(end, loose, flare, slot, sl, hem=.045):
        P = V + 0; P[np.unique(tights)] += nt[np.unique(tights)] * .9 * cm; f = hang(loose * cm, flare * cm, chestY, .15); idx = np.where((arms < .3) & (V[:, 1] < chestY + 7 * cm))[0]; push(P, idx, f, 1 - smooth(chestY - 3 * cm, chestY + 7 * cm, V[idx, 1])); sleeve(P, end, sl); join = chestY - 5 * cm; up = (V[:, 1] > join) & (ta < end) & (V[:, 1] < neckY + 1.2 * cm); f1 = tights[up[tights].all(1)]; P = border(relax(P, f1, 4, .45), f1, 8); M.add(P, f1, W, slot); M.add(P, f1, W, slot, np.full((N, 3), .4), True)
        na, nr = 56, 26; ys = np.concatenate([np.linspace(join + 3.5 * cm, hem + .18 * (join - hem), nr - 6), np.linspace(hem + .15 * (join - hem), hem, 6)]); th = np.linspace(0, 2 * np.pi, na + 1)[:-1]; A, Yy = np.meshgrid(th, ys); Q = np.stack([np.sin(A), Yy, np.cos(A)], -1).reshape(-1, 3); rr = f(np.stack([Q[:, 0], Q[:, 1], zc + Q[:, 2]], -1)); d = np.clip((join - Q[:, 1]) / (join - hem), 0, 1); rr = rr - cm * 1.5 * smooth(join + 1.2 * cm, join + 3.5 * cm, Q[:, 1]) + cm * (.45 + 1.1 * d ** 1.5 * (.5 + .5 * np.sin(A.reshape(-1) * 9 + rs0.rand() * 6 + 1.3 * np.sin(A.reshape(-1) * 2))) * (1 + flare * .15)); Q[:, 0] *= rr; Q[:, 2] = zc + Q[:, 2] * rr
        i = np.arange(nr - 1)[:, None] * na + np.arange(na); q = np.arange(nr - 1)[:, None] * na + (np.arange(na) + 1) % na; fq = np.stack([i + na, q + na, q, i], -1).reshape(-1, 4); tu = np.unique(tights); tu = tu[(arms[tu] < .15) & (legs[tu] < .5)]; near = W[tu][cKDTree(V[tu]).query(Q)[1]]; WW = near.copy(); kneeY, hipY = j('l-knee')[1], j('l-upper-leg')[1]; y = Q[:, 1]; lr = smooth(-7 * cm, 7 * cm, Q[:, 0]); hp = smooth(hipY - 10 * cm, hipY + 6 * cm, y); sh = 1 - smooth(kneeY - 14 * cm, kneeY + 10 * cm, y); G2 = np.zeros((len(Q), len(BONES)))
        for s, w in (('l', lr), ('r', 1 - lr)): G2[:, BI['thigh_' + s]] = w * (1 - sh * .8); G2[:, BI['shin_' + s]] = w * sh * .8
        WW = near * hp[:, None] + G2 * (1 - hp[:, None]); M.add(Q, fq, WW, slot); M.add(Q, fq, WW, slot, np.full((len(Q), 3), .4), True); return (ta < end - .06) & (feet < .5) & (V[:, 1] < neckY - 1 * cm) & (V[:, 1] > .12)
    def trousers(slot, loose, end=1.93):
        P = V + nt * .7 * cm; m = (V[:, 1] < j('spine-3')[1] + 2 * cm) & (tl < end) & (arms < .3) & (feet < .6)
        for s, sg in (('l', 1), ('r', -1)):
            U, K, A = (j(f'{s}-{x}') for x in ('upper-leg', 'knee', 'ankle')); q = np.where((tl > .15) & (V[:, 0] * sg > 0))[0]; u = tl[q]; ax = np.where((u < 1)[:, None], U + (K - U) * np.clip(u, 0, 1)[:, None], K + (A - K) * np.clip(u - 1, 0, 1)[:, None]); d = P[q] - ax; d[:, 1] = 0; r = np.linalg.norm(d, axis=1, keepdims=True); want = np.maximum(r, ((7.4 - 1.2 * np.clip(u - .5, 0, 1.5) + loose) * cm)[:, None]); P[q] += d / np.maximum(r, 1e-6) * (want - r) * smooth(.15, .7, u)[:, None]
        fc = tights[m[tights].all(1)]; P = border(relax(P, fc, 3, .45), fc, 6); M.add(P, fc, W, slot); return (tl > .02) & (tl < end - .05) & (feet < .5) | ((V[:, 1] < j('spine-3')[1]) & (arms < .3) & (tl < .1) & (V[:, 1] > .3))
    def scalp(front, back, side=None): # cap-shaped region of the head: limits in cm above the eyes at the forehead, the ears and the nape
        z = (V[:, 2] - hc[2]) / cm; side = (front + back) / 2 if side is None else side; lim = np.where(z > 0, side + (front - side) * smooth(1.5, 7, z), side + (back - side) * smooth(-1.5, -5, z)) + .5 * np.clip(np.abs(V[:, 0]) / cm - 4, 0, 3) * (z > 4) * -.6; return headv & (V[:, 1] > eye[1] + lim * cm) & (np.linalg.norm(V - hc, axis=1) > 6.5 * cm)
    def shell(m, off, slot, it=2, bump=None, tint=None):
        P = V + nb * (off * cm if np.isscalar(off) else off[:, None] * cm); fc = body[m[body].all(1)]; P = relax(P, fc, it, .5); dd = ((P - V) * nb).sum(1); P = P + nb * np.maximum(0, (off * cm if np.isscalar(off) else off * cm) * .7 - dd)[:, None]; P = border(P, fc, 5)
        if bump is not None: d = P - hc; d /= np.linalg.norm(d, axis=1, keepdims=True); P = P + d * bump[:, None] * cm
        M.add(P, fc, W, slot, tint); return fc
    cov = np.zeros(N, bool); o = c['outfit']; rs = np.random.RandomState(c['seed'])
    if o['type'] == 'casual': cov |= trousers(BOTTOM, o.get('leg', .4)); m = top(o.get('sleeve', .75), j('spine-3')[1] - o.get('hem', 14) * cm, o.get('loose', 1.2), TOP, o.get('sl', 1.8)); cov |= (ta < o.get('sleeve', .75) - .08) & (V[:, 1] > j('spine-3')[1]) & (V[:, 1] < neckY - 2.5 * cm) & (feet < .5) & (tl < .2)
    if o['type'] == 'robe': cov |= robe(o.get('sleeve', 1.9), o.get('loose', 2), o.get('flare', 5), TOP, o.get('sl', 4))
    if o['type'] == 'skirt': cov |= robe(o.get('sleeve', 1.9), o.get('loose', .8), o.get('flare', 6), BOTTOM, 1.5); top(1.92, j('l-upper-leg')[1] - 2 * cm, 1.9, TOP, 2.2, 1.5)
    if o.get('collar'): # folded shirt collar around the neck
        n = 40; t = np.linspace(-np.pi + .28, np.pi - .28, n) + np.pi; nk = np.unique(body); nk = nk[(np.abs(V[nk, 1] - neckY + .5 * cm) < 1.2 * cm) & (arms[nk] < .1)]; cz = V[nk, 2].mean(); rx = np.abs(V[nk, 0]).max() + .7 * cm; rz = (V[nk, 2].max() - V[nk, 2].min()) / 2 + .6 * cm; cz = (V[nk, 2].max() + V[nk, 2].min()) / 2; ang = t; fr = np.cos(ang); rows = [(0, -1.8 * cm), (.1 * cm, 1.6 * cm), (.9 * cm, 1.7 * cm), (2.3 * cm, -1.2 * cm)]; Q = np.concatenate([np.stack([np.sin(ang) * (rx + e), neckY + y - .6 * cm - fr * 1.5 * cm - (np.abs(np.sin(ang / 2)) < .3) * (k == 3) * 1.2 * cm, cz + np.cos(ang) * (rz + e)], -1) for k, (e, y) in enumerate(rows)]); i = np.arange(3)[:, None] * n + np.arange(n - 1); fq = np.stack([i, i + n, i + n + 1, i + 1], -1).reshape(-1, 4); WW = np.zeros((len(Q), len(BONES))); WW[:, BI['chest']] = 1; M.add(Q, fq, WW, TOP); M.add(Q, fq, WW, TOP, None, True)
    cov &= hands < .25
    # ---- head
    face_open = (V[:, 2] > hc[2] + 1.2 * cm) & (np.abs(V[:, 0]) < 7.6 * cm) & (V[:, 1] < eye[1] + 5.0 * cm) & (V[:, 1] > mouth[1] - 6.0 * cm); hw = c.get('head', '')
    if hw in ('scarf', 'tobe'):
        cy = (eye[1] + mouth[1]) / 2 + 1.2 * cm; opening = (V[:, 2] > hc[2] + 1.5 * cm) & (((V[:, 0]) / (6.5 * cm)) ** 2 + ((V[:, 1] - cy) / (8.6 * cm)) ** 2 < 1); reg = (headv | (W[:, BI['neck']] > .3)) & ~opening & (V[:, 1] > neckY - 5 * cm) & (np.linalg.norm(V - hc, axis=1) > 6 * cm) & (np.arange(N) < 13380); fc = body[reg[body].all(1)]; u = np.unique(fc); cyl = np.minimum(V[u, 1], hc[1]); tz = smooth(hc[1], neckY, cyl); C = np.stack([0 * cyl, cyl, hc[2] - tz * 2.2 * cm], -1); d = V[u] - C; r = np.linalg.norm(d, axis=1); d /= r[:, None]; ft = np.hstack([d, (cyl / (12 * cm))[:, None]]); r2 = hull(ft, r, .34); t = cKDTree(ft); r2 = np.array([r2[i].mean() for i in t.query_ball_point(ft, .30)]); off = 1.0 if hw == 'scarf' else 1.7; fold = .28 * np.sin(np.arctan2(d[:, 0], d[:, 1]) * 9 + V[u, 2] / cm * .5) + .25 * np.sin(V[u, 1] / cm * 1.1 + d[:, 0] * 5); P = V.copy(); edge = smooth(1.0, 1.35, np.sqrt((V[u, 0] / (6.5 * cm)) ** 2 + ((V[u, 1] - cy) / (8.6 * cm)) ** 2)) * (V[u, 2] > hc[2]) + (V[u, 2] <= hc[2]); P[u] = C + d * (r + (np.maximum(r2, r) - r) * edge + (off * (.45 + .55 * edge) + fold * edge) * cm)[:, None]; P = border(relax(P, fc, 2, .4), fc, 14); M.add(P, fc, W, HEADW); M.add(P, fc, W, HEADW, np.full((N, 3), .35), True); dr = 13 if hw == 'scarf' else 26
        P = V + nt * 3.0 * cm; mm = (V[:, 1] > shY - dr * cm) & (V[:, 1] < neckY + 6 * cm) & (ta < (.05 if hw == 'scarf' else .5)); fc = tights[mm[tights].all(1)]; f2 = hang(3.4 * cm, .2 * cm, chestY); idx = np.where((arms < .3) & (V[:, 1] < chestY + 6 * cm))[0]; push(P, idx, f2, 1 - smooth(chestY - 4 * cm, chestY + 6 * cm, V[idx, 1])); P = border(relax(P, fc, 6, .5), fc, 14); M.add(P, fc, W, HEADW); M.add(P, fc, W, HEADW, np.full((N, 3), .4), True); cov |= reg & (V[:, 1] > neckY + 1 * cm) & ~((V[:, 2] > hc[2]) & (((V[:, 0]) / (7.6 * cm)) ** 2 + ((V[:, 1] - cy) / (9.9 * cm)) ** 2 < 1))
    else:
        hr = scalp(c.get('hairline', 5.2), -7.5, c.get('side', -1.2)); th = c.get('hair', .9); n = np.linalg.norm(V - hc, axis=1); edge = np.clip((V[:, 1] - eye[1] + 9 * cm) / (9 * cm), .25, 1); fc = shell(hr, th * edge, HAIR, 1, (rs.rand(N) - .5) * .7 * min(1.6, th), (.75 + rs.rand(N) * .6)[:, None] * np.ones((1, 3))) if th > 0 else None
        if hw == 'imma':
            m = scalp(6.0, 3.0); shell(m, 2.2, HEADW, 4); nk, nm = 44, 12; ux, uz = 8.0 * cm, 9.7 * cm # wound cotton: overlapping tilted wraps
            for q, (hh, gr, tilt, roll, thick) in enumerate([(4.6, .6, .16, .10, 2.3), (5.6, 1.4, .02, -.16, 2.6), (7.2, 1.7, .20, .14, 2.7), (8.8, 1.2, .04, -.12, 2.7), (10.6, -.4, .16, .10, 2.6), (12.0, -2.6, .05, -.1, 2.6)]):
                A, Bb = np.meshgrid(np.linspace(0, 2 * np.pi, nk + 1)[:-1], np.linspace(0, 2 * np.pi, nm + 1)[:-1]); wob = .25 * np.sin(A * 3 + q * 2.1) + .15 * np.sin(A * 7 + q); rr = thick * cm * (1 + .12 * np.sin(A * 5 + q) + .10 * np.sin(Bb * 4 + A * 2)); xx = np.sin(A) * (ux + (gr + wob) * cm + rr * np.cos(Bb)); zz = np.cos(A) * (uz + (gr + wob) * cm + rr * np.cos(Bb)); yy = eye[1] + hh * cm + rr * .72 * np.sin(Bb) + zz * tilt * .8 + xx * roll - .012; Q = np.stack([xx, yy, zz + hc[2] - .6 * cm], -1).reshape(-1, 3); i = np.arange(nm)[:, None] * nk + np.arange(nk); i2 = np.arange(nm)[:, None] * nk + (np.arange(nk) + 1) % nk; up = lambda a: (a + nk) % (nk * nm); WW = np.zeros((len(Q), len(BONES))); WW[:, BI['head']] = 1; M.add(Q, np.stack([i, i2, up(i2), up(i)], -1).reshape(-1, 4), WW, HEADW, (.80 + .2 * (np.sin(Bb * 1.0) * .5 + .5) * np.ones_like(A)).reshape(-1)[:, None] * np.ones((1, 3)))
        if hw == 'taqiyah': m = scalp(5.6, 2.2); shell(m, 1.35, HEADW, 5)
        if hw == 'bun':
            for q in range(2): b = np.array([0, eye[1] + 5 * cm, hc[2] - 13.5 * cm]); uu, vv = np.meshgrid(np.linspace(0, 2 * np.pi, 15), np.linspace(-np.pi / 2, np.pi / 2, 9)); P = np.stack([b[0] + 5 * cm * np.cos(vv) * np.cos(uu), b[1] + 4.6 * cm * np.sin(vv), b[2] + 4.2 * cm * np.cos(vv) * np.sin(uu)], -1).reshape(-1, 3) + (rs.rand(135, 3) - .5) * .5 * cm; i = np.arange(8)[:, None] * 15 + np.arange(14); fq = np.stack([i, i + 15, i + 16, i + 1], -1).reshape(-1, 4); WW = np.zeros((135, len(BONES))); WW[:, BI['head']] = 1; M.add(P, fq, WW, HAIR); break
    # ---- feet
    sh = c.get('shoe', 'trainer'); ft = feet > .45
    for s in 'lr':
        a = np.where(ft & ((V[:, 0] > 0) == (s == 'l')) & (np.arange(N) < 13380))[0]; x0, x1, z0, z1 = V[a, 0].min(), V[a, 0].max(), V[a, 2].min(), V[a, 2].max(); cx = (x0 + x1) / 2; k = 20; t = np.linspace(0, 2 * np.pi, k + 1)[:-1]; ox = cx + (x1 - x0) / 2 * 1.08 * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** .75 * (.82 + .18 * np.sin(t)); oz = (z0 + z1) / 2 + (z1 - z0) / 2 * 1.06 * np.sin(t); hh = 1.6 * cm if sh == 'sandal' else 2.4 * cm; P = np.vstack([np.stack([ox, np.full(k, -.3 * cm), oz], -1), np.stack([ox, np.full(k, hh), oz], -1), np.stack([ox, np.full(k, hh), oz], -1), [[cx, hh, (z0 + z1) / 2]]]); i = np.arange(k); q = (i + 1) % k; WW = np.zeros((len(P), len(BONES))); fr = smooth(z0 + (z1 - z0) * .62, z0 + (z1 - z0) * .8, P[:, 2]); WW[:, BI['toe_' + s]] = fr; WW[:, BI['foot_' + s]] = 1 - fr; M.add(P, np.stack([i, i + k, q + k, q], -1), WW, SOLE); M.add(P, np.stack([i + 2 * k, np.full(k, 3 * k), q + 2 * k], -1), WW, SOLE)
    if sh != 'sandal':
        m = feet > .3; P = V + 0; fc = body[m[body].all(1)]
        for s in 'lr':
            u = np.unique(fc); u = u[(V[u, 0] > 0) == (s == 'l')]; an, tp = j(s + '-ankle'), j(s + '-foot-2'); w = np.clip((V[u, 2] - an[2]) / (tp[2] - an[2]), 0, 1); C = np.stack([an[0] + (tp[0] - an[0]) * w, np.full(len(u), 2.6 * cm) + smooth(5 * cm, 9 * cm, V[u, 1]) * (V[u, 1] - 2.6 * cm), V[u, 2]], -1); d = V[u] - C; r = np.linalg.norm(d, axis=1) + 1e-9; d /= r[:, None]; ft2 = np.hstack([d * .8, V[u, 2:3] / (3.4 * cm), V[u, 1:2] / (9 * cm)]); r2 = hull(ft2, r, .75); t = cKDTree(ft2); r2 = np.array([r2[i].mean() for i in t.query_ball_point(ft2, .6)]); P[u] = C + d * (np.maximum(r2, r * .9) + .55 * cm)[:, None]
        P = border(relax(P, fc, 5, .5), fc, 8); P[:, 1] = np.maximum(P[:, 1] + .8 * cm, 1.2 * cm); M.add(P, fc, W, SHOE); cov |= feet > .42
    V2 = V.copy(); V2[feet > .3, 1] += (1.6 if sh == 'sandal' else .8) * cm * smooth(.3, .7, feet[feet > .3])
    if sh == 'sandal':
        m = (feet > .6) & (V[:, 2] > j('l-foot-1')[2] - 3.5 * cm) & (V[:, 2] < j('l-foot-1')[2] + 1.0 * cm) & (V[:, 1] > 2 * cm); P = V2 + nb * .5 * cm; fc = body[m[body].all(1)]; M.add(P, fc, W, SHOE)
    # ---- skin with painted features
    tint = np.ones((N, 3)); tint = tint * (1 - LIPS[:, None] * np.array([.12, .36, .34])[None]); e = np.abs(V[:, 0]) - np.abs(j('l-eye')[0]); by = eye[1] + (2.05 - .10 * (e / cm - .2) ** 2) * cm; br = np.exp(-((V[:, 1] - by) / (.42 * cm)) ** 2) * (np.abs(e) < 2.3 * cm) * (V[:, 2] > hc[2] + 5 * cm); tint *= 1 - br[:, None] * .78
    if c.get('beard'):
        b = c['beard']; dz = np.linalg.norm((V - np.array([0, mouth[1] - 2 * cm, mouth[2] - 6 * cm])) / np.array([7.4, 5.6, 7.5]) / cm, axis=1); m = (headv & (V[:, 1] < mouth[1] + 1.6 * cm)) * (1 - LIPS) * smooth(1.18, .92, dz) * (V[:, 2] > hc[2] - 1 * cm); m = m * (V[:, 1] > mouth[1] - 7.5 * cm); g = np.array(b.get('tint', [.28, .27, .27])); tint = tint * (1 - m[:, None] * b['k']) + g * m[:, None] * b['k']
        if b.get('len'): mm = m > .45; P = V + nb * b['len'] * cm; fc = body[mm[body].all(1)]; M.add(P, fc, W, HAIR)
    palm = hands * smooth(.0, .6, -(nb @ np.array([0, .3, -.6]))) ; tint *= 1 + palm[:, None] * np.array([.25, .16, .12]) * (hands > .5)[:, None]; keep = body[~cov[body].all(1)]; M.add(V2, keep, W, SKIN, tint)
    for s in 'lr':
        fe = F[f'helper-{s}-eye']; u = np.unique(fe); ce = V[u].mean(0); zf = V[u, 2].max(); d = np.hypot(V[:, 0] - ce[0], V[:, 1] - ce[1]) / (.62 * cm); col = np.full((N, 3), .62) * np.array([1, .95, .88]); col[d < 1.0] = [.10, .05, .03]; col[d < .42] = .01; M.add(V, fe, W, EYE, col)
    return V, M.done()

LIST = json.load(open(os.path.join(os.path.dirname(__file__), 'people.json'))); meta = []
def pack(name, P, Nn, T, S, W, Fc, joints):
    lo, hi = P.min(0) - 1e-4, P.max(0) + 1e-4; q = np.round((P - lo) / (hi - lo) * 65535).astype('<u2'); n = np.clip(np.round(Nn * 127), -127, 127).astype('i1'); top4 = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, top4, 1); w /= w.sum(1, keepdims=True); wi = np.round(w * 255).astype(int); wi[:, 0] += 255 - wi.sum(1); m = len(P); v = np.zeros(m, dtype=[('p', '<u2', 3), ('s', '<u2'), ('n', 'i1', 4), ('c', 'u1', 4), ('j', 'u1', 4), ('w', 'u1', 4)]); v['p'] = q; v['s'] = S; v['n'][:, :3] = n; v['c'][:, :3] = np.clip(T * 160, 0, 255); v['c'][:, 3] = S; v['j'] = top4; v['w'] = wi; idx = Fc.astype('<u2' if m < 65536 else '<u4'); assert m < 65536; return dict(n=m, t=len(Fc), lo=lo.round(5).tolist(), hi=hi.round(5).tolist()), v.tobytes() + idx.tobytes() + b'\0' * (-len(idx.tobytes()) % 4)
for c in LIST:
    V, (P, Nn, T, S, W, Fc) = person(c); joints = [J(V, b[2]).round(4).tolist() for b in BONES]; blob = b''; lods = []
    for lod, goal in enumerate((None, 3400, 900)):
        if goal is None: A = (P, Nn, T, S, W, Fc)
        else: # simplify, then copy attributes from the nearest original vertex of the same facing
            # weld by position so the simplifier does not tear garments along split vertices
            p2, f2 = fast_simplification.simplify(P.astype('f4'), Fc.astype('i4'), target_reduction=1 - goal / len(Fc), agg=5); nn = np.zeros_like(p2, float); cr = np.cross(p2[f2[:, 1]] - p2[f2[:, 0]], p2[f2[:, 2]] - p2[f2[:, 0]])
            for i in range(3): np.add.at(nn, f2[:, i], cr)
            nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9); k = cKDTree(np.hstack([P, Nn * .03])).query(np.hstack([p2, nn * .03]))[1]; A = (p2, nn, T[k], S[k], W[k], f2)
        h, b = pack(c['id'], *A, joints); h['off'] = len(blob); blob += b; lods.append(h)
    open(f'{OUT}/{c["id"]}.bin', 'wb').write(blob); meta.append({**{k: c[k] for k in ('id', 'en', 'ar', 'g', 'age', 'h', 'colors')}, 'desc': c.get('desc'), 'joints': joints, 'lods': lods}); print(c['id'], [(l['n'], l['t']) for l in lods], len(blob) // 1024, 'KB')
json.dump({'bones': [[b[0], b[1]] for b in BONES], 'people': meta}, open(f'{OUT}/people.json', 'w'), separators=(',', ':'), ensure_ascii=False)
