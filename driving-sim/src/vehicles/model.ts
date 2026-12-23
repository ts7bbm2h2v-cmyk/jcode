// A drawable vehicle: detailed body with opening doors, distant body, wheels, lamps and paint.
import * as THREE from 'three/webgpu';
import { SPECS, type VehicleSpec } from './specs.ts';
import { buildCar, buildWheel, type Built } from './carkit.ts';
import { OTHERS as O, buildTuk } from './others.ts';
import { Cockpit, type CockpitDef } from './cockpit.ts';
import { vdata, vehicleMaterials, type VData } from './materials.ts';
import { buildPajero } from './pajero.ts';
import { reduce, weld } from './lod.ts';
import { plates } from './plates.ts';
type Wheel = [number, 'alloy6' | 'alloy5' | 'steel' | 'steelHub'];
export const CATALOG: Record<string, { build: (hi: boolean) => Built; wheel: Wheel; paints: number[]; paint2: number; cockpit: CockpitDef }> = {
  pajero: { build: buildPajero, wheel: [.222, 'alloy6'], paints: [0xE9E7E0, 0x8C9196, 0x1D2126, 0x5A1719, 0x23344C, 0x9B8B6A, 0x2C4034], paint2: 0x8d8778, cockpit: { info: [0, 1.0, .5705, .118, .060], wheel: [.39, 1.045, .42], r: .19, tilt: .46, dash: [.39, 1.077, .60], dw: .335, dh: .125, dt: .22, eye: [.39, 1.455, -.17] } },
  corolla: { build: (h) => buildCar(O.COROLLA, h), wheel: [.19, 'alloy5'], paints: [0xE6E5DF, 0xA9ADB0, 0x23262A, 0x7C1D1E, 0xC2B696, 0x3C5066], paint2: 0x222222, cockpit: { wheel: [.36, .80, .36], r: .185, tilt: .42, dash: [.36, .837, .505], dw: .29, dh: .108, dt: .2, eye: [.36, 1.17, -.20] } },
  taxi: { build: (h) => buildCar(O.TAXI, h), wheel: [.175, 'steelHub'], paints: [0xE8B90F], paint2: 0x222222, cockpit: { wheel: [.34, .78, .30], r: .195, tilt: .42, dash: [.34, .807, .425], dw: .29, dh: .108, dt: .2, eye: [.34, 1.13, -.18] } },
  hilux: { build: (h) => buildCar(O.HILUX, h), wheel: [.20, 'alloy6'], paints: [0xEAE9E3, 0x9AA0A3, 0x2A2C2F, 0x6B2022, 0xB8AA86], paint2: 0x222222, cockpit: { wheel: [.36, 1.0, .28], r: .19, tilt: .45, dash: [.36, 1.017, .425], dw: .29, dh: .108, dt: .2, eye: [.36, 1.40, -.10] } },
  lc70: { build: (h) => buildCar(O.LC70, h), wheel: [.205, 'steelHub'], paints: [0xE9E5D6, 0xCDBE98, 0xDAD8D0, 0x8D7A55], paint2: 0x222222, cockpit: { wheel: [.35, 1.10, .26], r: .20, tilt: .45, dash: [.35, 1.107, .405], dw: .29, dh: .108, dt: .2, eye: [.35, 1.52, -.18] } },
  hiace: { build: (h) => buildCar(O.HIACE, h), wheel: [.19, 'steelHub'], paints: [0xEDECE6, 0xE2DDCB, 0xD7DCE0], paint2: 0x222222, cockpit: { wheel: [.46, 1.10, 1.33], r: .20, tilt: .62, dash: [.46, 1.147, 1.485], dw: .29, dh: .108, dt: .3, eye: [.46, 1.56, .92] } },
  amjad: { build: (h) => buildCar(O.AMJAD, h), wheel: [.155, 'steel'], paints: [0xEBE9E2, 0xD9DEE2, 0xC9D3DA], paint2: 0x222222, cockpit: { wheel: [.32, .95, .95], r: .18, tilt: .62, dash: [.32, .997, 1.085], dw: .27, dh: .10, dt: .3, eye: [.32, 1.36, .60] } },
  tuktuk: { build: buildTuk, wheel: [.11, 'steel'], paints: [0xE3A90C, 0x1F5F3C, 0x1E4C8A, 0x9C1D1C, 0x24262A], paint2: 0x222222, cockpit: { wheel: [0, 1.02, .72], r: .30, tilt: .2, dash: [0, 1.137, .782], dw: .19, dh: .071, dt: .12, eye: [0, 1.33, .16], bars: true } } };
type G = THREE.BufferGeometry;
interface Geos { body: G; glass: G; far: [G, G]; farGlass: G; wheel: G[]; wheelL: G[]; doors: { body: G; glass: G; hinge: number[]; side: number }[]; }
const cache = new Map<string, Geos>();
/** Builds (once) every level of detail of a vehicle. Called while loading, so driving never waits for it. */
export function geos(id: string): Geos {
  let g = cache.get(id); if (g) return g; const s = SPECS[id], c = CATALOG[id], hi = c.build(true), lo = c.build(false), w = weld(buildWheel(s.tyreR, s.tyreW, c.wheel[0], c.wheel[1], true).geo()), wf = weld(buildWheel(s.tyreR, s.tyreW, c.wheel[0], c.wheel[1], false).geo()); const flip = (q: G) => { const k = q.clone(); k.rotateY(Math.PI); return k; }, wheel = [w, reduce(wf, 700), reduce(wf, 160)], l1 = reduce(weld(lo.body.geo()), 13000);
  g = { body: weld(hi.body.geo()), glass: weld(hi.glass.geo()), far: [l1, reduce(l1, 3200)], farGlass: reduce(weld(lo.glass.geo()), 700), wheel, wheelL: wheel.map(flip), doors: hi.doors.map((d) => { const b = weld(d.soup.geo()), q = weld(d.glass.geo()); for (const x of [b, q]) x.translate(-d.hinge[0], 0, -d.hinge[2]); return { body: b, glass: q, hinge: d.hinge, side: d.side }; }) }; cache.set(id, g); return g;
}
export class VehicleModel {
  group = new THREE.Group(); shell = new THREE.Group(); near = new THREE.Group(); far = new THREE.Group(); wheels: THREE.Group[] = []; doors: THREE.Group[] = []; data: VData; spec: VehicleSpec; id: string; lod = -1; cockpit: Cockpit | null = null; private wm: THREE.Mesh[][] = []; private fm: THREE.Mesh[] = []; driver: THREE.Object3D | null = null; plate: THREE.Mesh;
  constructor(id: string, paint?: number, dirt = .35) {
    this.id = id; const s = this.spec = SPECS[id], c = CATALOG[id], g = geos(id), [om, gm] = vehicleMaterials(); this.data = vdata(paint ?? c.paints[0], c.paint2, dirt); const mk = (geo: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D, sh = true) => { const o = new THREE.Mesh(geo, m); o.userData = this.data as any; o.castShadow = sh && m === om; o.receiveShadow = m === om; if (m === gm) o.renderOrder = 2; p.add(o); return o; };
    this.shell.position.set(0, -s.comHeight, s.wheelbase * (1 - s.comFront) - s.wheelbase / 2); this.group.add(this.shell); this.shell.add(this.near, this.far); mk(g.body, om, this.near); mk(g.glass, gm, this.near); for (const d of g.doors) { const p = new THREE.Group(); p.position.set(d.hinge[0], 0, d.hinge[2]); mk(d.body, om, p); mk(d.glass, gm, p); p.userData.side = d.side; this.near.add(p); this.doors.push(p); } this.plate = plates(id, g.body, Math.floor(Math.random() * 1000)); this.shell.add(this.plate); this.fm = g.far.map((q) => mk(q, om, this.far)); mk(g.farGlass, gm, this.far, false);
    const zf = s.wheelbase * (1 - s.comFront), zr = -s.wheelbase * s.comFront, pos = s.three ? [[0, zf], [s.trackR / 2, zr], [-s.trackR / 2, zr]] : [[s.trackF / 2, zf], [-s.trackF / 2, zf], [s.trackR / 2, zr], [-s.trackR / 2, zr]]; for (const [x, z] of pos) { const w = new THREE.Group(), r = new THREE.Group(); w.add(r); this.wm.push((x >= 0 ? g.wheel : g.wheelL).map((q) => mk(q, om, r))); w.position.set(x, s.tyreR - s.comHeight, z); this.group.add(w); this.wheels.push(w); } this.setLod(0);
  }
  /** Steering wheel and live dials: only for the vehicle being driven. */
  addCockpit() { if (!this.cockpit) { this.cockpit = new Cockpit(this.spec, CATALOG[this.id].cockpit, this.data); this.near.add(this.cockpit.group); } return this.cockpit; }
  rest() { this.wheels.forEach((w) => { w.position.y = this.spec.tyreR - this.spec.comHeight; }); }
  setLod(l: number) { if (l === this.lod) return; this.lod = l; this.near.visible = l === 0; this.far.visible = l > 0; this.plate.visible = l < 2; this.fm.forEach((m, i) => { m.visible = l === i + 1; }); for (const w of this.wm) w.forEach((m, i) => { m.visible = l === i; }); }
  door(i: number, open: number) { const d = this.doors[i]; if (d) d.rotation.y = -d.userData.side * open * 1.12; }
  lamps(o: { head: number; tail: number; brake: number; left: number; right: number; reverse: number; cabin: number }) { this.data.lampA.set(o.head, o.tail, o.left, o.right); this.data.lampB.set(o.reverse, o.cabin, o.tail, Math.max(o.brake, o.tail * .25)); }
}
export const createVehicleModel = (id: string, paint?: number, dirt?: number) => new VehicleModel(id, paint, dirt);
/** Where the driver's eyes and hands go, in the shell's frame (y = 0 on the ground, z = 0 mid-wheelbase). */
export function driverSeat(m: VehicleModel) { const c = CATALOG[m.id].cockpit; return { eye: c.eye, wheel: c.wheel, r: c.r, tilt: c.tilt, bars: !!c.bars }; }
