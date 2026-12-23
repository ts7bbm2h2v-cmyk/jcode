// A drawable vehicle: detailed body with opening doors, distant body, wheels, lamps and paint.
// Seen from the driver's seat it swaps to the interior built in code, which has the working dashboard.
import * as THREE from 'three/webgpu';
import { SPECS, type VehicleSpec } from './specs.ts';
import { Cockpit } from './cockpit.ts';
import { CATALOG, geos, interior } from './catalog.ts';
import { FILES } from './carfile.ts';
import { vdata, vehicleMaterials, type VData } from './materials.ts';
import { plates } from './plates.ts';
/** Its simple shape throws the shadow for the detailed bodies. It sits on layer 1, which only the sun's shadow camera draws. */
let cast: THREE.Material; const caster = () => cast ||= new THREE.MeshBasicNodeMaterial({ colorWrite: false, depthWrite: false });
export class VehicleModel {
  group = new THREE.Group(); shell = new THREE.Group(); near = new THREE.Group(); far = new THREE.Group(); wheels: THREE.Group[] = []; doors: THREE.Group[] = []; data: VData; spec: VehicleSpec; id: string; lod = -1; cockpit: Cockpit | null = null; private ext = new THREE.Group(); private inn: THREE.Group | null = null; private mk: (geo: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D) => THREE.Mesh; private wm: THREE.Mesh[][] = []; private fm: THREE.Mesh[] = [];  driver: THREE.Object3D | null = null; plate: THREE.Mesh;
  constructor(id: string, paint?: number, dirt = .35) {
    this.id = id; const s = this.spec = SPECS[id], c = CATALOG[id], g = geos(id), [om, gm] = vehicleMaterials(); this.data = vdata(paint ?? c.paints[0], c.paint2, dirt); const mk = this.mk = (geo: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D) => { const o = new THREE.Mesh(geo, m); o.userData = this.data as any; o.castShadow = false; o.receiveShadow = m === om; if (m === gm) o.renderOrder = 2; p.add(o); return o; };
    this.shell.position.set(0, -s.comHeight, s.wheelbase * (1 - s.comFront) - s.wheelbase / 2); this.group.add(this.shell); this.shell.add(this.near, this.far); this.near.add(this.ext); this.fill(this.ext, g); this.plate = plates(id, g.body, Math.floor(Math.random() * 1000)); this.shell.add(this.plate); this.fm = g.far.map((q) => mk(q, om, this.far)); mk(g.farGlass, gm, this.far); const sh = new THREE.Mesh(g.far[g.far.length - 1], caster()); sh.castShadow = true; sh.layers.set(1); this.shell.add(sh);
    const zf = s.wheelbase * (1 - s.comFront), zr = -s.wheelbase * s.comFront, pos = s.three ? [[0, zf], [s.trackR / 2, zr], [-s.trackR / 2, zr]] : [[s.trackF / 2, zf], [-s.trackF / 2, zf], [s.trackR / 2, zr], [-s.trackR / 2, zr]]; for (const [x, z] of pos) { const w = new THREE.Group(), r = new THREE.Group(); w.add(r); this.wm.push((x >= 0 ? g.wheel : g.wheelL).map((q) => mk(q, om, r))); if (s.dual && z < 0) { const q = new THREE.Group(); q.position.x = -Math.sign(x) * s.tyreW * 1.22; r.add(q); this.wm.push(g.wheel.map((y) => mk(y, om, q))); } w.position.set(x, s.tyreR - s.comHeight, z); this.group.add(w); this.wheels.push(w); } this.setLod(0);
  }
  private fill(to: THREE.Group, g: { body: THREE.BufferGeometry; glass: THREE.BufferGeometry; doors: { body: THREE.BufferGeometry; glass: THREE.BufferGeometry; hinge: number[]; side: number }[] }) { const [om, gm] = vehicleMaterials(); this.mk(g.body, om, to); this.mk(g.glass, gm, to); g.doors.forEach((d, i) => { const p = new THREE.Group(); p.position.set(d.hinge[0], 0, d.hinge[2]); this.mk(d.body, om, p); this.mk(d.glass, gm, p); p.userData = { side: d.side, i }; to.add(p); this.doors.push(p); }); }
  /** Steering wheel and live dials: only for the vehicle being driven. `drive` also fetches the interior. */
  addCockpit(drive = true) { if (!this.cockpit) { this.cockpit = new Cockpit(this.spec, CATALOG[this.id].cockpit, this.data); this.near.add(this.cockpit.group); } if (drive && !this.inn && FILES.has(this.id)) { const g = this.inn = new THREE.Group(); g.visible = false; this.near.add(g); void interior(this.id).then((q) => { this.fill(g, q); g.userData.ready = true; this.inside(this.view); }); } return this.cockpit; }
  private view = false;
  /** Looking out from the driver's seat, or at the car from outside. */
  inside(on: boolean) { this.view = on; const k = on && !!this.inn?.userData.ready; this.ext.visible = !k; if (this.inn) this.inn.visible = k; }
  rest() { this.wheels.forEach((w) => { w.position.y = this.spec.tyreR - this.spec.comHeight; }); }
  setLod(l: number) { if (l === this.lod) return; this.lod = l; this.near.visible = l === 0; this.far.visible = l > 0; this.plate.visible = l < 2; this.fm.forEach((m, i) => { m.visible = l === i + 1; }); for (const w of this.wm) w.forEach((m, i) => { m.visible = l === i; m.castShadow = l < 2; }); }
  door(i: number, open: number) { for (const d of this.doors) if (d.userData.i === i) d.rotation.y = -d.userData.side * open * 1.12; }
  lamps(o: { head: number; tail: number; brake: number; left: number; right: number; reverse: number; cabin: number }) { this.data.lampA.set(o.head, o.tail, o.left, o.right); this.data.lampB.set(o.reverse, o.cabin, o.tail, Math.max(o.brake, o.tail * .25)); }
}
export const createVehicleModel = (id: string, paint?: number, dirt?: number) => new VehicleModel(id, paint, dirt);
/** Where the driver's eyes and hands go, in the shell's frame (y = 0 on the ground, z = 0 mid-wheelbase). */
export function driverSeat(m: VehicleModel) { const c = CATALOG[m.id].cockpit; return { eye: c.eye, wheel: c.wheel, r: c.r, tilt: c.tilt, bars: !!c.bars }; }
