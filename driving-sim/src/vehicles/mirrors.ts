// Live interior and driver's-side mirrors for the cockpit view: one of the two is redrawn each frame.
import * as THREE from 'three/webgpu';
import { texture, uv, vec2, float } from 'three/tsl';
import { CATALOG } from './catalog.ts';
import type { VehicleModel } from './model.ts';
const SIDE: Record<string, [number, number, number, number, number]> = { pajero: [.98, 1.195, .5975, .094, .062], corolla: [.90, 1.0, .5745, .070, .046], taxi: [.87, .98, .5545, .070, .046], hilux: [.92, 1.17, .5045, .070, .046], lc70: [.92, 1.33, .6145, .070, .046], hiace: [1.07, 1.34, 1.6745, .070, .046], amjad: [.80, 1.18, 1.2745, .070, .046] };
export class Mirrors {
  private rt = [new THREE.RenderTarget(480, 136, { type: THREE.HalfFloatType, samples: 0 }), new THREE.RenderTarget(224, 148, { type: THREE.HalfFloatType, samples: 0 })]; private q: THREE.Mesh[]; private box: THREE.Mesh; private cam = [new THREE.PerspectiveCamera(15, 480 / 136, .08, 420), new THREE.PerspectiveCamera(19, 224 / 148, .08, 420)]; private g = new THREE.Group(); private on = ''; private n = 0; private v = new THREE.Vector3(); private e = new THREE.Euler(); private k = new THREE.Quaternion();
  constructor() {
    this.q = this.rt.map((r) => { const m = new THREE.MeshBasicNodeMaterial(); m.colorNode = texture(r.texture, vec2(float(1).sub(uv().x), uv().y)).rgb.mul(.92); m.fog = false; const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateY(Math.PI), m); this.g.add(o); return o; }); const b = new THREE.MeshStandardNodeMaterial({ color: 0x14130f, roughness: .7 }); this.box = new THREE.Mesh(new THREE.BoxGeometry(.265, .083, .022), b); this.g.add(this.box);
  }
  hide() { if (this.on) { this.g.removeFromParent(); this.on = ''; } }
  /** Call before the main render, only while the player looks from the driver's seat. */
  draw(r: THREE.WebGPURenderer, scene: THREE.Scene, m: VehicleModel, sun: THREE.DirectionalLight, csm: any) {
    const c = CATALOG[m.id].cockpit, s = SIDE[m.id] || c.side as any; if (this.on !== m.id || this.g.parent !== m.shell) { this.on = m.id; m.shell.add(this.g); const [a, b] = this.q, bars = !!c.bars; a.visible = this.box.visible = !bars; b.visible = !!s; const y = m.id === 'pajero' ? 1.628 : c.eye[1] + (c.mir || .165), z = m.id === 'pajero' ? .338 : c.eye[2] + .52; a.position.set(0, y, z); a.scale.set(.122, .0345, 1); a.rotation.set(0, .32, 0); this.box.position.set(-.004, y, z + .013); this.box.rotation.y = .32; if (s) { b.position.set(s[0], s[1], s[2]); b.scale.set(s[3], s[4], 1); } }
    if (c.bars) return; const i = this.n++ % 2, cam = this.cam[i]; if (i && !s) return; m.shell.updateWorldMatrix(true, true); const w = this.v; if (i) w.set(s[0], s[1], s[2] - .02); else w.set(0, this.q[0].position.y, this.q[0].position.z - .06); m.shell.localToWorld(w); cam.position.copy(w); this.e.set(i ? -.045 : -.05, i ? (s[0] > 1.05 ? .27 : .16) : 0, 0, 'YXZ'); m.shell.getWorldQuaternion(cam.quaternion); cam.quaternion.multiply(this.k.setFromEuler(this.e)); cam.updateMatrixWorld();
    const L: any[] = [sun.shadow, ...(csm?.lights || []).map((l: any) => l.shadow)], was = L.map((x) => x.autoUpdate), t = r.getRenderTarget(), tm = r.toneMapping; for (const x of L) x.autoUpdate = false; this.g.visible = false; r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(this.rt[i]); r.render(scene, cam); r.setRenderTarget(t); r.toneMapping = tm; this.g.visible = true; L.forEach((x, j) => { x.autoUpdate = was[j]; });
  }
}
