import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
export const U = { sun: uniform(new THREE.Vector3(.4, .8, .3)), night: uniform(0), wet: uniform(0), dust: uniform(.25), time: uniform(0), zenith: uniform(new THREE.Color(0x3f76b8)), horizon: uniform(new THREE.Color(0xcfc4ad)), sunCol: uniform(new THREE.Color(0xfff0d8)), windowLight: uniform(0) };
const TL = new THREE.TextureLoader(); const cache = new Map<string, THREE.Texture>();
export let BASE = './';
export function tex(name: string, srgb = false, repeat = true): THREE.Texture { let t = cache.get(name); if (t) return t; t = TL.load(BASE + 'tex/' + name); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; cache.set(name, t); return t; }
export async function preload(names: [string, boolean, boolean][]) { await Promise.all(names.map(([n, s, r]) => new Promise<void>((ok) => { const t = tex(n, s, r); const i: any = t.image; if (i?.complete) return ok(); const l = TL.load(BASE + 'tex/' + n, (q) => { t.image = q.image; t.needsUpdate = true; ok(); }, undefined, () => ok()); void l; }))); }
export const col = (h: number | string) => new THREE.Color(h as any);
/** Collects triangles for one merged mesh. */
export class Geo {
  p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = []; i: number[] = [];
  get count() { return this.p.length / 3; }
  quad(a: number[], b: number[], c: number[], d: number[], n: number[], uv: number[], col: number[]) { const k = this.count; this.p.push(...a, ...b, ...c, ...d); for (let q = 0; q < 4; q++) { this.n.push(n[0], n[1], n[2]); this.c.push(col[0], col[1], col[2]); } this.u.push(...uv); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  build(extra?: (g: THREE.BufferGeometry) => void) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1)); g.computeBoundingSphere(); extra?.(g); return g; }
}
export type RGB = number[];
/** Box in a yawed local frame (dx,dz = unit direction of its local x). UVs in metres. */
export function box(g: Geo, cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, dx: number, dz: number, c: RGB, skip = '') {
  const px = -dz, pz = dx, P = (a: number, b: number, d: number) => [cx + dx * a * hx + px * d * hz, cy + b * hy, cz + dz * a * hx + pz * d * hz], W = hx * 2, H = hy * 2, D = hz * 2, y0 = cy - hy;
  if (!skip.includes('f')) g.quad(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), [px, 0, pz], [0, y0, W, y0, W, y0 + H, 0, y0 + H], c);
  if (!skip.includes('b')) g.quad(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), [-px, 0, -pz], [0, y0, W, y0, W, y0 + H, 0, y0 + H], c);
  if (!skip.includes('r')) g.quad(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), [dx, 0, dz], [0, y0, D, y0, D, y0 + H, 0, y0 + H], c);
  if (!skip.includes('l')) g.quad(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), [-dx, 0, -dz], [0, y0, D, y0, D, y0 + H, 0, y0 + H], c);
  if (!skip.includes('t')) g.quad(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), [0, 1, 0], [0, 0, W, 0, W, D, 0, D], c);
  if (!skip.includes('d')) g.quad(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), [0, -1, 0], [0, 0, W, 0, W, D, 0, D], c);
}
/** Surface of revolution about a vertical axis: profile = [radius, y][] from bottom to top. */
export function lathe(g: Geo, cx: number, cz: number, prof: number[][], n: number, c: RGB | ((k: number) => RGB), a0 = 0, a1 = Math.PI * 2) {
  let v = 0; for (let k = 0; k < prof.length - 1; k++) { const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], L = Math.hypot(r1 - r0, y1 - y0) || 1e-6, ny = (r0 - r1) / L, nr = (y1 - y0) / L, cc = typeof c === 'function' ? c(k) : c;
    const smooth = (q: number) => { const a = prof[Math.max(0, q - 1)], b = prof[Math.min(prof.length - 1, q + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, sy = (a[0] - b[0]) / l, sr = (b[1] - a[1]) / l; return sy * ny + sr * nr > .75 ? [sr, sy] : [nr, ny]; }, s0 = smooth(k), s1 = smooth(k + 1), R = Math.max(r0, r1, .2);
    for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), q = g.count; g.p.push(cx + r0 * cb, y0, cz + r0 * sb, cx + r0 * ca, y0, cz + r0 * sa, cx + r1 * ca, y1, cz + r1 * sa, cx + r1 * cb, y1, cz + r1 * sb); g.n.push(s0[0] * cb, s0[1], s0[0] * sb, s0[0] * ca, s0[1], s0[0] * sa, s1[0] * ca, s1[1], s1[0] * sa, s1[0] * cb, s1[1], s1[0] * sb); g.u.push(b * R, v, a * R, v, a * R, v + L, b * R, v + L); for (let j = 0; j < 4; j++) g.c.push(cc[0], cc[1], cc[2]); g.i.push(q, q + 1, q + 2, q, q + 2, q + 3); } v += L; }
}
export const mulberry = (a: number) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const lin = (h: number): RGB => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
