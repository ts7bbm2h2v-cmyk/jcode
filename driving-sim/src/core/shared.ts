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
