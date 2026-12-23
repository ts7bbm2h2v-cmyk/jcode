// Loads the baked Kafouri map and answers every "what is here?" question: ground height, surface,
// nearest road, place names. Local metres: x east, z south, origin at Al-Noor Mosque.
export interface Road { i: number; a: number; b: number; cls: number; w: number; surf: number; ow: number; name: number; lvl: number; pts: Float32Array; len: number; cum: Float32Array; }
export interface Building { k: number; h: number; p: Float32Array; cx: number; cz: number; r: number; }
export interface Place { ar: string; en: string; kind: string; x: number; z: number; conf: number; b?: number; f?: number[]; }
export const X0 = -900, Z0 = -1500, W = 3200, H = 2500, X1 = X0 + W, Z1 = Z0 + H;
export const CLASS_W = [0, 0, 0, 0, 0, 0];

const fr = (v: number) => v - Math.floor(v);
export const hash = (x: number, y = 0, z = 0) => fr(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453);
export function noise2(x: number, y: number) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); const h = (p: number, q: number) => hash(p, q); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; }

export class World {
  names: string[][]; roads: Road[] = []; nodes: Float32Array; adj: number[][] = []; medians: Float32Array[]; buildings: Building[]; walls: number[][]; trees: number[][]; places: Place[]; shops: [number, number[], string][];
  areas: [string, string, number, number][]; river: Float32Array[]; holes: number[][]; holeGrid = new Map<number, number[]>();
  sdP = new Float32Array(W * H).fill(12); sdU = new Float32Array(W * H).fill(12); lat = new Float32Array(W * H).fill(12); shade = new Uint8Array(W * H / 4); qual = new Uint8Array(W * H); near = new Int16Array(W * H).fill(-1); median = new Uint8Array(W * H); private rivG: Float32Array; private rw = 0;
  tint: HTMLImageElement; veg: HTMLImageElement;

  static async load(base: string, onProgress: (f: number) => void) {
    const w = new World(); const res = await fetch(base + 'world.json'); const j = await res.json(); onProgress(.5); w.decode(j); onProgress(.7);
    const img = (n: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = base + n; }); [w.tint, w.veg] = await Promise.all([img('tint.png'), img('veg.png')]); w.raster(); onProgress(1); return w;
  }
  decode(j: any) {
    const f = (a: number[], s = 0) => Float32Array.from(a.slice(s), (v) => v / 10); this.names = j.names; this.nodes = f(j.nodes); this.medians = j.medians.map((m) => f(m)); this.walls = j.walls; this.trees = j.trees; this.places = j.places; this.shops = j.shops; this.areas = j.areas; this.river = j.river.map((m) => f(m)); this.holes = j.holes;
    this.roads = j.roads.map((r, i) => { const pts = f(r, 8), cum = new Float32Array(pts.length / 2); for (let k = 1; k < cum.length; k++) cum[k] = cum[k - 1] + Math.hypot(pts[k * 2] - pts[k * 2 - 2], pts[k * 2 + 1] - pts[k * 2 - 1]); return { i, a: r[0], b: r[1], cls: r[2], w: r[3] / 10, surf: r[4], ow: r[5], name: r[6], lvl: r[7], pts, cum, len: cum[cum.length - 1] }; });
    this.adj = Array.from({ length: this.nodes.length / 2 }, () => []); for (const r of this.roads) { this.adj[r.a].push(r.i); if (!r.ow) this.adj[r.b].push(r.i); }
    this.buildings = j.buildings.map((b) => { const p = f(b, 2); let cx = 0, cz = 0; const n = p.length / 2; let A = 0; for (let i = 0; i < n; i++) { const q = (i + 1) % n; A += p[i * 2] * p[q * 2 + 1] - p[q * 2] * p[i * 2 + 1]; cx += p[i * 2] / n; cz += p[i * 2 + 1] / n; }
      if (A > 0) { const c = p.slice(); for (let i = 0; i < n; i++) { p[i * 2] = c[(n - 1 - i) * 2]; p[i * 2 + 1] = c[(n - 1 - i) * 2 + 1]; } } let r = 0; for (let i = 0; i < n; i++) r = Math.max(r, Math.hypot(p[i * 2] - cx, p[i * 2 + 1] - cz)); return { k: b[0], h: b[1] / 10, p, cx, cz, r }; });
    for (const h of this.holes) { const k = this.hk(h[0], h[1]); (this.holeGrid.get(k) || this.holeGrid.set(k, []).get(k)).push(...h); }
  }
  private hk(x: number, z: number) { return (Math.floor(x / 4) + 5000) * 20000 + Math.floor(z / 4) + 5000; }
  private raster() {
    const R = 11; for (const r of this.roads) { const P = r.pts, hw = r.w / 2, T = r.surf < 2 ? this.sdP : this.sdU; for (let k = 0; k + 3 < P.length; k += 2) {
      const ax = P[k], az = P[k + 1], dx = P[k + 2] - ax, dz = P[k + 3] - az, L = dx * dx + dz * dz || 1e-6, m = hw + R, i0 = Math.max(0, Math.floor(Math.min(ax, ax + dx) - m - X0)), i1 = Math.min(W - 1, Math.ceil(Math.max(ax, ax + dx) + m - X0)), j0 = Math.max(0, Math.floor(Math.min(az, az + dz) - m - Z0)), j1 = Math.min(H - 1, Math.ceil(Math.max(az, az + dz) + m - Z0));
      for (let j = j0; j <= j1; j++) { const pz = j + .5 + Z0 - az; for (let i = i0; i <= i1; i++) { const px = i + .5 + X0 - ax, t = Math.max(0, Math.min(1, (px * dx + pz * dz) / L)), d = Math.hypot(px - dx * t, pz - dz * t); if (d > m) continue; const s = d - hw, q = j * W + i; if (s < T[q]) { T[q] = s; if (r.surf < 2) { this.lat[q] = d; this.qual[q] = r.surf ? 120 : 235; } else if (this.sdP[q] > 1.5) this.lat[q] = d; } const n = this.near[q]; if (n < 0 || s < this.edge(n, i + .5 + X0, j + .5 + Z0)) this.near[q] = r.i; } } } }
    for (const m of this.medians) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < m.length; i += 2) { x0 = Math.min(x0, m[i]); x1 = Math.max(x1, m[i]); z0 = Math.min(z0, m[i + 1]); z1 = Math.max(z1, m[i + 1]); } for (let z = Math.floor(z0); z <= z1; z++) for (let x = Math.floor(x0); x <= x1; x++) if (x > X0 && x < X1 && z > Z0 && z < Z1 && inside(m, x + .5, z + .5)) this.median[(z - Z0) * W + x - X0] = 1; }
    // how much of the sky the walls around a spot hide: footprints on a 2 m grid, blurred over about 3 m
    const sw = W / 2, sh = H / 2, occ = new Float32Array(sw * sh), tmp = new Float32Array(sw * sh), mark = (x: number, z: number, v: number) => { const i = Math.floor((x - X0) / 2), j = Math.floor((z - Z0) / 2); if (i >= 0 && j >= 0 && i < sw && j < sh) occ[j * sw + i] = Math.max(occ[j * sw + i], v); };
    for (const b of this.buildings) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const p = b.p; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); } for (let z = z0 + 1; z <= z1; z += 2) for (let x = x0 + 1; x <= x1; x += 2) if (inside(p, x, z)) mark(x, z, 1); for (let i = 0; i < p.length; i += 2) { const q = (i + 2) % p.length, L = Math.hypot(p[q] - p[i], p[q + 1] - p[i + 1]); for (let s = 0; s < L; s += 1.5) mark(p[i] + (p[q] - p[i]) * s / L, p[i + 1] + (p[q + 1] - p[i + 1]) * s / L, .8); } }
    for (const q of this.walls) { const L = Math.hypot(q[2] - q[0], q[3] - q[1]); for (let s = 0; s < L; s += 1.5) mark(q[0] + (q[2] - q[0]) * s / L, q[1] + (q[3] - q[1]) * s / L, .62); }
    for (let pass = 0; pass < 2; pass++) { for (let j = 0; j < sh; j++) for (let i = 1; i < sw - 1; i++) { const q = j * sw + i; tmp[q] = (occ[q - 1] + occ[q] * 2 + occ[q + 1]) / 4; } for (let j = 1; j < sh - 1; j++) for (let i = 0; i < sw; i++) { const q = j * sw + i; occ[q] = (tmp[q - sw] + tmp[q] * 2 + tmp[q + sw]) / 4; } } for (let i = 0; i < occ.length; i++) this.shade[i] = Math.min(255, occ[i] * 255);
    // distance to the Blue Nile's bank on a 16 m grid
    this.rw = Math.ceil((W + 1600) / 16); const rh = Math.ceil((H + 2000) / 16); this.rivG = new Float32Array(this.rw * rh).fill(400);
    for (let j = 0; j < rh; j++) for (let i = 0; i < this.rw; i++) { const x = X0 - 800 + i * 16, z = Z0 - 400 + j * 16; let d = 400, s = 1; for (const p of this.river) { if (inside(p, x, z)) s = -1; for (let k = 0; k < p.length; k += 2) { const q = (k + 2) % p.length, dx = p[q] - p[k], dz = p[q + 1] - p[k + 1], t = Math.max(0, Math.min(1, ((x - p[k]) * dx + (z - p[k + 1]) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(x - p[k] - dx * t, z - p[k + 1] - dz * t)); } } this.rivG[j * this.rw + i] = d * s; }
  }
  private edge(n: number, x: number, z: number) { return this.roadDist(this.roads[n], x, z).d - this.roads[n].w / 2; }
  roadDist(r: Road, x: number, z: number) { let d = 1e9, s = 0, side = 1; const P = r.pts; for (let k = 0; k + 3 < P.length; k += 2) { const dx = P[k + 2] - P[k], dz = P[k + 3] - P[k + 1], t = Math.max(0, Math.min(1, ((x - P[k]) * dx + (z - P[k + 1]) * dz) / (dx * dx + dz * dz || 1e-6))), ex = x - P[k] - dx * t, ez = z - P[k + 1] - dz * t, e = Math.hypot(ex, ez); if (e < d) { d = e; s = r.cum[k / 2] + t * Math.hypot(dx, dz); side = dx * ez - dz * ex > 0 ? 1 : -1; } } return { d, s, side }; }
  private bi(a: Float32Array, x: number, z: number) { const u = x - X0 - .5, v = z - Z0 - .5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= W - 1 || j >= H - 1) return 12; const s = u - i, t = v - j, q = j * W + i; return (a[q] * (1 - s) + a[q + 1] * s) * (1 - t) + (a[q + W] * (1 - s) + a[q + W + 1] * s) * t; }
  riverDist(x: number, z: number) { const u = (x - X0 + 800) / 16, v = (z - Z0 + 400) / 16, i = Math.max(0, Math.min(this.rw - 2, Math.floor(u))), j = Math.max(0, Math.min(this.rivG.length / this.rw - 2, Math.floor(v))), s = Math.min(1, Math.max(0, u - i)), t = Math.min(1, Math.max(0, v - j)), q = j * this.rw + i, g = this.rivG; return (g[q] * (1 - s) + g[q + 1] * s) * (1 - t) + (g[q + this.rw] * (1 - s) + g[q + this.rw + 1] * s) * t; }
  paved(x: number, z: number) { return this.bi(this.sdP, x, z); }
  track(x: number, z: number) { return this.bi(this.sdU, x, z); }
  /** Potholes: depth in metres at a point (0 = none). */
  hole(x: number, z: number) { let d = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const c = this.holeGrid.get(this.hk(x + a * 4, z + b * 4)); if (!c) continue; for (let k = 0; k < c.length; k += 4) { const r = c[k + 2], q = Math.hypot(x - c[k], z - c[k + 1]) / r; if (q < 1.15) { const e = q > .55 ? Math.max(0, (1.15 - q) / .6) : 1; d = Math.max(d, c[k + 3] * e * e * (3 - 2 * e)); } } } return d; }
  flat: { p: number[]; y: number; b: number[] }[] = [];
  addFlat(p: number[], y: number) { const xs = p.filter((_, i) => !(i % 2)), zs = p.filter((_, i) => i % 2); this.flat.push({ p, y, b: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] }); }
  onFlat(x: number, z: number) { for (const f of this.flat) if (x > f.b[0] && z > f.b[1] && x < f.b[2] && z < f.b[3] && inside(f.p, x, z)) return f; return null; }
  heightAt = (x: number, z: number) => {
    const fl = this.onFlat(x, z); if (fl) return fl.y;
    const p = this.paved(x, z), u = this.track(x, z); let h = (noise2(x / 70, z / 70) - .5) * .5 + (noise2(x / 23 + 9, z / 23) - .5) * .12;
    const as = p < -.25 ? 1 : p > .7 ? 0 : (.7 - p) / .95; h += as * as * (3 - 2 * as) * .11;                                   // asphalt stands proud of the sand
    const loose = 1 - as, wash = u < 0 ? 1 : u > 2 ? .35 : 1 - u * .32; h += loose * wash * ((noise2(x / 2.6, z / 2.6) - .5) * .034 + (noise2(x / .9, z / .9 + 40) - .5) * .008) + as * (noise2(x / 5, z / 5) - .5) * .022;
    if (this.holes.length) h -= this.hole(x, z); const r = this.riverDist(x, z); if (r < 70) { const t = Math.min(1, (70 - r) / 78); h -= t * t * (3 - 2 * t) * 8.5; } return h;
  };
  surfaceAt = (x: number, z: number) => { const i = Math.floor(x - X0), j = Math.floor(z - Z0); if (i < 0 || j < 0 || i >= W || j >= H) return 'sand'; if (this.onFlat(x, z)) return 'paving'; const p = this.paved(x, z); if (p < .1) return this.qual[j * W + i] > 180 ? 'asphalt' : 'oldAsphalt'; return this.track(x, z) < .5 ? 'dirt' : 'sand'; };
  roadAt(x: number, z: number): Road | null { const i = Math.floor(x - X0), j = Math.floor(z - Z0); if (i < 0 || j < 0 || i >= W || j >= H) return null; const n = this.near[j * W + i]; return n < 0 ? null : this.roads[n]; }
  areaAt(x: number, z: number) { let b = this.areas[0], d = 1e9; for (const a of this.areas) { if ((a[1] === 'Kober' || a[1] === 'Industrial Area') !== x < -45) continue; const e = Math.hypot(a[2] - x, a[3] - z); if (e < d) { d = e; b = a; } } return b; }
  pointOn(r: Road, s: number, lane = 0) { s = Math.max(0, Math.min(r.len, s)); let k = 1; while (k < r.cum.length - 1 && r.cum[k] < s) k++; const L = r.cum[k] - r.cum[k - 1] || 1, t = (s - r.cum[k - 1]) / L, P = r.pts, i = (k - 1) * 2, dx = (P[i + 2] - P[i]) / L, dz = (P[i + 3] - P[i + 1]) / L; return { x: P[i] + dx * t * L - dz * lane, z: P[i + 1] + dz * t * L + dx * lane, dx, dz }; }
}
export function inside(p: ArrayLike<number>, x: number, z: number) { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; }

/** Uniform hash grid of wall segments, for people, cameras and spawning. */
export class SegGrid {
  g = new Map<number, number[]>(); s: number[] = [];
  private k(i: number, j: number) { return (i + 5000) * 20000 + j + 5000; }
  add(ax: number, az: number, bx: number, bz: number) { const n = this.s.length / 4; this.s.push(ax, az, bx, bz); const L = Math.hypot(bx - ax, bz - az), m = Math.ceil(L / 4) + 1; let last = -1; for (let i = 0; i <= m; i++) { const c = this.k(Math.floor((ax + (bx - ax) * i / m) / 8), Math.floor((az + (bz - az) * i / m) / 8)); if (c !== last) { (this.g.get(c) || this.g.set(c, []).get(c)).push(n); last = c; } } }
  /** Push a circle out of every segment it touches. */
  resolve(p: { x: number; z: number }, r: number) { for (let it = 0; it < 2; it++) { const ci = Math.floor(p.x / 8), cj = Math.floor(p.z / 8); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const n of this.g.get(this.k(ci + i, cj + j)) || []) { const a = n * 4, S = this.s, dx = S[a + 2] - S[a], dz = S[a + 3] - S[a + 1], t = Math.max(0, Math.min(1, ((p.x - S[a]) * dx + (p.z - S[a + 1]) * dz) / (dx * dx + dz * dz || 1))), ex = p.x - S[a] - dx * t, ez = p.z - S[a + 1] - dz * t, d = Math.hypot(ex, ez); if (d < r && d > 1e-5) { p.x += ex / d * (r - d); p.z += ez / d * (r - d); } } } return p; }
  /** Fraction along a->b before the first wall (1 = clear). */
  cast(ax: number, az: number, bx: number, bz: number) { let best = 1; const seen = new Set<number>(), L = Math.hypot(bx - ax, bz - az), m = Math.ceil(L / 4) + 1; for (let q = 0; q <= m; q++) { const ci = Math.floor((ax + (bx - ax) * q / m) / 8), cj = Math.floor((az + (bz - az) * q / m) / 8); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const n of this.g.get(this.k(ci + i, cj + j)) || []) { if (seen.has(n)) continue; seen.add(n); const a = n * 4, S = this.s, rx = bx - ax, rz = bz - az, sx = S[a + 2] - S[a], sz = S[a + 3] - S[a + 1], D = rx * sz - rz * sx; if (Math.abs(D) < 1e-9) continue; const t = ((S[a] - ax) * sz - (S[a + 1] - az) * sx) / D, u = ((S[a] - ax) * rz - (S[a + 1] - az) * rx) / D; if (t > 0 && t < best && u >= 0 && u <= 1) best = t; } } return best; }
}
