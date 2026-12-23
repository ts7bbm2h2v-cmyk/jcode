// Reads the car models in public/cars (made by tools/cars.ts from the models listed in credits.ts).
// A file holds every level of detail; each corner has a position, a normal, a place in the shared
// parts sheet and a material number, so all cars keep the game's one body material.
import { BufferAttribute, BufferGeometry } from 'three';
import { MeshoptDecoder as D } from 'meshoptimizer/decoder';
import { loadBinary } from '../core/binary.ts';
import { MT } from './shell.ts';
import type { Geos } from './catalog.ts';
type G = BufferGeometry;
/** Vehicles that have a model file. The cargo rickshaw is still built in code. */
export const FILES = new Set('pajero lc70 lc200 hilux corolla corolla2 camry hiace coaster dyna prado accent elantra rio sunny patrol npr hino l200 alto tuktuk amjad taxi coach'.split(' '));
/** The plain white spot of the parts sheet (tools/cars-def.ts, CELLS.white). */
export const WHITE = [2032 / 2048, 2032 / 2048];
/** Gives a mesh without texture coordinates the white spot of the sheet. */
export const plain = <T extends G>(g: T): T => { if (!g.getAttribute('uv')) { const n = g.getAttribute('position').count, a = new Uint16Array(n * 2); for (let i = 0; i < n; i++) { a[i * 2] = WHITE[0] * 65535; a[i * 2 + 1] = WHITE[1] * 65535; } g.setAttribute('uv', new BufferAttribute(a, 2, true)); } return g; };
const M = Object.values(MT);
function mesh(v: Uint8Array, n: number, x: Uint8Array, m: number): G {
  const raw = new Uint8Array(n * 16), I = new Uint32Array(m), g = new BufferGeometry(); D.decodeVertexBuffer(raw, n, 16, v); D.decodeIndexBuffer(new Uint8Array(I.buffer), m, 4, x);
  const s = new Int16Array(raw.buffer), u = new Uint16Array(raw.buffer), b = new Int8Array(raw.buffer), P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), B = new Float32Array(n * 4), U = new Uint16Array(n * 2);
  for (let i = 0; i < n; i++) {
    const o = i * 8, q = i * 16, k = i * 3, t = M[raw[q + 12]]; P[k] = s[o] / 4000; P[k + 1] = s[o + 1] / 4000; P[k + 2] = s[o + 2] / 4000;
    let a = b[q + 6] / 127, c = b[q + 7] / 127; const z = 1 - Math.abs(a) - Math.abs(c); if (z < 0) { const e = (1 - Math.abs(c)) * (a < 0 ? -1 : 1); c = (1 - Math.abs(a)) * (c < 0 ? -1 : 1); a = e; } const l = Math.hypot(a, c, z) || 1; N[k] = a / l; N[k + 1] = c / l; N[k + 2] = z / l;
    U[i * 2] = u[o + 4]; U[i * 2 + 1] = u[o + 5]; C[k] = t.c[0]; C[k + 1] = t.c[1]; C[k + 2] = t.c[2]; B[i * 4] = t.r; B[i * 4 + 1] = t.m; B[i * 4 + 2] = t.l; B[i * 4 + 3] = t.a ?? t.p;
  }
  g.setAttribute('position', new BufferAttribute(P, 3)); g.setAttribute('normal', new BufferAttribute(N, 3)); g.setAttribute('color', new BufferAttribute(C, 3)); g.setAttribute('pbr', new BufferAttribute(B, 4)); g.setAttribute('uv', new BufferAttribute(U, 2, true)); g.setIndex(new BufferAttribute(n < 65536 ? new Uint16Array(I) : I, 1)); g.computeBoundingSphere(); return g;
}
export async function loadCar(id: string): Promise<Geos> {
  const [f] = await Promise.all([loadBinary('cars/' + id), D.ready]), n = new DataView(f).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(f, 4, n))), part = (i: number) => new Uint8Array(f, 4 + n + h.at[i][0], h.at[i][1]);
  const g: Record<string, G> = {}; h.m.forEach((k: string, i: number) => { g[k] = mesh(part(i * 2), h.n[i][0], part(i * 2 + 1), h.n[i][1]); }); const wheel = [g.wheel0, g.wheel1, g.wheel2];
  return { body: g.body, glass: g.glass, far: [g.far0, g.far1], farGlass: g.farGlass, wheel, wheelL: wheel.map((w) => w.clone().rotateY(Math.PI)), doors: h.doors.map((d: any, i: number) => ({ body: g[`door${i}b`], glass: g[`door${i}g`], hinge: d.hinge, side: d.side })) };
}
