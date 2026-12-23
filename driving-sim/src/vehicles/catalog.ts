// Which body, wheels, colours and driving position belong to each vehicle, and how its meshes are built.
// Most bodies come from model files (carfile.ts). What is built in code here is the cargo rickshaw and the
// interior each driver sees. No renderer code in here: a background worker loads this file too.
import { BufferAttribute, BufferGeometry } from 'three';
import { SPECS } from './specs.ts';
import { buildCar, buildWheel, type Built } from './carkit.ts';
import { OTHERS as O, buildTuk } from './others.ts';
import type { CockpitDef } from './cockpit.ts';
import { buildPajero } from './pajero.ts';
import * as F from './family.ts';
import { reduce, weld } from './lod.ts';
import { FILES, loadCar, plain } from './carfile.ts';
type Wheel = [number, 'alloy6' | 'alloy5' | 'steel' | 'steelHub'];
const add = (k: F.Kit, wheel: Wheel, paints: number[], paint2 = 0x222222) => ({ build: k.build, wheel, paints, paint2, cockpit: k.ck });
export const CATALOG: Record<string, { build: (hi: boolean) => Built; wheel: Wheel; paints: number[]; paint2: number; cockpit: CockpitDef }> = {
  pajero: { build: buildPajero, wheel: [.222, 'alloy6'], paints: [0xE9E7E0, 0x8C9196, 0x1D2126, 0x5A1719, 0x23344C, 0x9B8B6A, 0x2C4034], paint2: 0x8d8778, cockpit: { info: [0, 1.0, .5705, .118, .060], wheel: [.39, 1.045, .42], r: .19, tilt: .46, dash: [.39, 1.077, .60], dw: .335, dh: .125, dt: .22, eye: [.39, 1.455, -.17] } },
  corolla: { build: (h) => buildCar(O.COROLLA, h), wheel: [.19, 'alloy5'], paints: [0xE6E5DF, 0xA9ADB0, 0x23262A, 0x7C1D1E, 0xC2B696, 0x3C5066], paint2: 0x222222, cockpit: { wheel: [.36, .80, .36], r: .185, tilt: .42, dash: [.36, .837, .505], dw: .29, dh: .108, dt: .2, eye: [.36, 1.17, -.20] } },
  taxi: { build: (h) => buildCar(O.TAXI, h), wheel: [.175, 'steelHub'], paints: [0xE8B90F], paint2: 0x222222, cockpit: { wheel: [.34, .78, .30], r: .195, tilt: .42, dash: [.34, .807, .425], dw: .29, dh: .108, dt: .2, eye: [.34, 1.13, -.18] } },
  hilux: { build: (h) => buildCar(O.HILUX, h), wheel: [.20, 'alloy6'], paints: [0xEAE9E3, 0x9AA0A3, 0x2A2C2F, 0x6B2022, 0xB8AA86], paint2: 0x222222, cockpit: { wheel: [.36, 1.0, .28], r: .19, tilt: .45, dash: [.36, 1.017, .425], dw: .29, dh: .108, dt: .2, eye: [.36, 1.40, -.10] } },
  lc70: { build: (h) => buildCar(O.LC70, h), wheel: [.205, 'steelHub'], paints: [0xE9E5D6, 0xCDBE98, 0xDAD8D0, 0x8D7A55], paint2: 0x222222, cockpit: { wheel: [.35, 1.10, .26], r: .20, tilt: .45, dash: [.35, 1.107, .405], dw: .29, dh: .108, dt: .2, eye: [.35, 1.52, -.18] } },
  hiace: { build: (h) => buildCar(O.HIACE, h), wheel: [.19, 'steelHub'], paints: [0xEDECE6, 0xE2DDCB, 0xD7DCE0], paint2: 0x222222, cockpit: { wheel: [.46, 1.10, 1.33], r: .20, tilt: .62, dash: [.46, 1.147, 1.485], dw: .29, dh: .108, dt: .3, eye: [.46, 1.56, .92] } },
  amjad: { build: (h) => buildCar(O.AMJAD, h), wheel: [.155, 'steel'], paints: [0xEBE9E2, 0xD9DEE2, 0xC9D3DA], paint2: 0x222222, cockpit: { wheel: [.32, .95, .95], r: .18, tilt: .62, dash: [.32, .997, 1.085], dw: .27, dh: .10, dt: .3, eye: [.32, 1.36, .60] } },
  tuktuk: { build: buildTuk, wheel: [.11, 'steel'], paints: [0xE3A90C, 0x1F5F3C, 0x1E4C8A, 0x9C1D1C, 0x24262A], paint2: 0x222222, cockpit: { wheel: [0, 1.02, .72], r: .30, tilt: .2, dash: [0, 1.137, .782], dw: .19, dh: .071, dt: .12, eye: [0, 1.33, .16], bars: true } },
  corolla2: add(F.corolla2, [.20, 'alloy5'], [0xECEBE6, 0xB4B8BB, 0x26292D, 0x6E1B1E, 0x39475A]), camry: add(F.camry, [.21, 'alloy6'], [0xEDECE7, 0x9FA3A6, 0x1B1D21, 0xB9A98A, 0x4A1A1C]), elantra: add(F.elantra, [.205, 'alloy5'], [0xE9E9E5, 0xA7ACB0, 0x2D3036, 0x2C4A72, 0x8A1F22]), accent: add(F.accent, [.18, 'alloy6'], [0xE8E7E1, 0xA9B1B6, 0x3A5578, 0x7B2022, 0xBFB59A]), rio: add(F.rio, [.18, 'alloy5'], [0xEBEAE4, 0x8E9498, 0x7E1C1F, 0x24405F, 0x202327]), sunny: add(F.sunny, [.18, 'steelHub'], [0xEDECE6, 0xB7B2A2, 0x9AA0A4, 0x23272C, 0x5B1A20]), alto: add(F.alto, [.15, 'steel'], [0xF0EFEA, 0xA2262A, 0x9CA3A6, 0x2F5D8A, 0xC9B98C]),
  lc200: add(F.lc200, [.23, 'alloy6'], [0xEFEEE9, 0x1C1E21, 0xA6A8A8, 0x8C7F66, 0x2B3A35]), prado: add(F.prado, [.22, 'alloy6'], [0xEDECE6, 0x9DA0A0, 0x24272A, 0xA8977A, 0x3E2527]), patrol: add(F.patrol, [.205, 'alloy6'], [0xEDECE6, 0xC9BB97, 0x8F9496, 0x25382F, 0x6B1F20]), l200: add(F.l200, [.205, 'alloy6'], [0xEBEAE5, 0x9CA1A4, 0x24272B, 0x7A2022, 0x31507A]),
  coaster: add(F.coaster, [.21, 'steelHub'], [0xEFEDE4, 0xE6DEC4, 0xDCE3E6]), dyna: add(F.dyna, [.205, 'steel'], [0xE9E8E2, 0x2F6690, 0xC9C2AC]), npr: add(F.npr, [.21, 'steelHub'], [0xEDECE6, 0xD8CDA6, 0x2E6B9A]), hino: add(F.hino, [.29, 'steelHub'], [0xE8D9A0, 0xEDECE6, 0xA8302A, 0x2D5F8C]), coach: add(F.coach, [.29, 'steelHub'], [0xF1EFE8, 0xE3E8EC, 0xEADFC0]),
  cargotuk: { build: F.cargoTuk.build, wheel: [.11, 'steel'], paints: [0x1E4C8A, 0x9C1D1C, 0xE3A90C, 0x1F5F3C], paint2: 0x222222, cockpit: { wheel: [0, 1.02, .72], r: .30, tilt: .2, dash: [0, 1.137, .782], dw: .19, dh: .071, dt: .12, eye: [0, 1.33, .16], bars: true } } };
/** Order used in the menus. */
export const FLEET = 'pajero lc70 lc200 hilux corolla corolla2 camry hiace coaster dyna prado accent elantra rio sunny patrol npr hino l200 alto tuktuk cargotuk amjad taxi coach'.split(' ');
type G = BufferGeometry;
export interface Geos { body: G; glass: G; far: [G, G]; farGlass: G; wheel: G[]; wheelL: G[]; doors: { body: G; glass: G; hinge: number[]; side: number }[]; }
type Raw = { a: [string, Float32Array, number][]; i: Uint32Array | Uint16Array };
export interface Packed { body: Raw; glass: Raw; far: Raw[]; farGlass: Raw; wheel: Raw[]; doors: { body: Raw; glass: Raw; hinge: number[]; side: number }[]; }
const pack = (g: G): Raw => ({ a: Object.entries(g.attributes).map(([k, v]: any) => [k, v.array, v.itemSize]), i: g.index!.array as Uint32Array });
const open = (r: Raw): G => { const g = new BufferGeometry(); for (const [k, v, n] of r.a) g.setAttribute(k, new BufferAttribute(v, n)); g.setIndex(new BufferAttribute(r.i, 1)); return plain(g); };
const rawDoors = (hi: Built) => hi.doors.map((d) => { const b = weld(d.soup.geo()), q = weld(d.glass.geo()); for (const x of [b, q]) x.translate(-d.hinge[0], 0, -d.hinge[2]); return { body: pack(b), glass: pack(q), hinge: d.hinge, side: d.side }; });
/** Every level of detail of one vehicle as plain arrays. Takes a few hundred milliseconds. */
export function buildRaw(id: string): Packed {
  const s = SPECS[id], c = CATALOG[id], hi = c.build(true), lo = c.build(false), w = weld(buildWheel(s.tyreR, s.tyreW, c.wheel[0], c.wheel[1], true).geo()), wf = weld(buildWheel(s.tyreR, s.tyreW, c.wheel[0], c.wheel[1], false).geo()), l1 = reduce(weld(lo.body.geo()), 13000);
  return { body: pack(weld(hi.body.geo())), glass: pack(weld(hi.glass.geo())), far: [pack(l1), pack(reduce(l1, 3200))], farGlass: pack(reduce(weld(lo.glass.geo()), 700)), wheel: [w, reduce(wf, 700), reduce(wf, 160)].map(pack), doors: rawDoors(hi) };
}
/** What the driver sees from inside: the body built in code, without the distant versions. */
export interface Inner { body: G; glass: G; doors: { body: G; glass: G; hinge: number[]; side: number }[]; }
export function buildInner(id: string): Packed { const hi = CATALOG[id].build(true); return { body: pack(weld(hi.body.geo())), glass: pack(weld(hi.glass.geo())), far: [], farGlass: pack(new BufferGeometry().setIndex([])), wheel: [], doors: rawDoors(hi) }; }
export const buffers = (p: Packed) => { const o = new Set<ArrayBuffer>(), t = (r: Raw) => { for (const x of r.a) o.add(x[1].buffer as ArrayBuffer); o.add(r.i.buffer as ArrayBuffer); }; [p.body, p.glass, ...p.far, p.farGlass, ...p.wheel, ...p.doors.flatMap((d) => [d.body, d.glass])].forEach(t); return [...o]; };
const cache = new Map<string, Geos>();
const keep = (id: string, p: Packed) => { const wheel = p.wheel.map(open), g: Geos = { body: open(p.body), glass: open(p.glass), far: p.far.map(open) as [G, G], farGlass: open(p.farGlass), wheel, wheelL: wheel.map((q) => { const k = q.clone(); k.rotateY(Math.PI); return k; }), doors: p.doors.map((d) => ({ body: open(d.body), glass: open(d.glass), hinge: d.hinge, side: d.side })) }; cache.set(id, g); return g; };
export const geos = (id: string): Geos => cache.get(id) || keep(id, buildRaw(id));
/** Runs one build in a background worker, or on this thread where workers are not allowed. */
const work = (id: string, inner: boolean) => new Promise<Packed>((ok) => { let w: Worker | null = null; const here = () => { w?.terminate(); setTimeout(() => ok(inner ? buildInner(id) : buildRaw(id))); }; try { w = new Worker(new URL('./geo.worker.ts', import.meta.url), { type: 'module' }); w.onmessage = (e) => { w!.terminate(); ok(e.data.p); }; w.onerror = here; w.postMessage({ id, inner }); } catch { here(); } });
/** Loads the fleet, a few files at a time. A model that cannot be loaded is replaced by the body built in code. */
export async function loadFleet(ids: string[], done: (f: number) => void) {
  const todo = ids.filter((i) => !cache.has(i)), total = todo.length || 1; let left = total;
  await Promise.all(Array.from({ length: 5 }, async () => { for (let id = todo.shift(); id; id = todo.shift()) { try { if (!FILES.has(id)) throw 0; cache.set(id, await loadCar(id)); } catch (e) { if (e) console.warn('model', id, e); keep(id, await work(id, false)); } done(1 - --left / total); } }));
}
const inners = new Map<string, Promise<Inner>>();
/** The detailed interior of one vehicle, built when somebody sits down in it. */
export const interior = (id: string) => { let p = inners.get(id); if (!p) { p = work(id, true).then((q) => ({ body: open(q.body), glass: open(q.glass), doors: q.doors.map((d) => ({ body: open(d.body), glass: open(d.glass), hinge: d.hinge, side: d.side })) })); inners.set(id, p); } return p; };
