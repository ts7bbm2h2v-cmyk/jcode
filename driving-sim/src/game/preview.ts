// Turntable used by the garage, the spawner and the character screen.
import * as THREE from 'three/webgpu';
import { float, mix, positionWorld, smoothstep, texture, vec3 } from 'three/tsl';
import { tex } from '../core/shared.ts';
import { createVehicleModel, type VehicleModel } from '../vehicles/model.ts';
import { ownLook, Person } from '../people/person.ts';
export class Preview {
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(30, 1, .1, 200); kind: 'car' | 'person' | null = null; private car: VehicleModel | null = null; private p: Person | null = null; private turn = .6; private T = 0; private key = ''; private sun = new THREE.DirectionalLight(0xfff0d8, 4.2); drag = 0;
  constructor() {
    const bg = new THREE.Color(0xb9a680); this.scene.background = bg; const m = new THREE.MeshStandardNodeMaterial({ roughness: .95 }), d = positionWorld.xz.length(); m.colorNode = mix(texture(tex('sand_a.jpg', true), positionWorld.xz.div(3)).rgb.mul(1.1), vec3(.40, .31, .19), smoothstep(6, 26, d)); m.emissiveNode = vec3(bg.r, bg.g, bg.b).mul(smoothstep(8, 34, d)); m.roughnessNode = float(.95); const f = new THREE.Mesh(new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2), m); f.receiveShadow = true; this.scene.add(f);
    const s = this.sun; s.position.set(6, 9, 7); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -.0004; s.shadow.normalBias = .02; const c = s.shadow.camera; c.left = c.bottom = -7.5; c.right = c.top = 7.5; c.near = 1; c.far = 30; this.scene.add(s);
  }
  show(kind: 'car' | 'person' | null, id = '', o: { paint?: number; look?: any } = {}) {
    this.kind = kind; if (!kind) return; const key = kind + id + (o.paint ?? '') + JSON.stringify(o.look ?? ''); if (key === this.key) return; this.key = key; if (this.car) { this.scene.remove(this.car.group); this.car = null; } if (this.p) { this.scene.remove(this.p.group); this.p = null; }
    if (kind === 'car') { const m = this.car = createVehicleModel(id, o.paint, .12); m.addCockpit(false); m.rest(); m.group.position.y = m.spec.comHeight; this.scene.add(m.group); } else { const p = this.p = new Person(id, o.look ?? ownLook(id), 'preview' + this.T); p.setLod(0); this.scene.add(p.group); }
  }
  update(dt: number, w: number, h: number, env: THREE.Texture | null, rtl: boolean) {
    this.T += dt; this.turn += dt * .22 + this.drag; this.drag *= .9; this.scene.environment = env; const c = this.cam, narrow = w < 700, side = narrow ? 0 : Math.min(440, w) / w; c.aspect = w / h; c.fov = narrow ? 40 : 30; const o = this.car ? this.car.group : this.p?.group; if (o) o.rotation.y = this.turn; const L = this.car ? this.car.spec.length : 1.1, D = this.car ? L * 1.55 + 3.4 : 5.6, y = this.car ? this.car.spec.height * .5 : .92; c.position.set(0, y + (this.car ? 1.5 : .35), D); c.lookAt(0, y, 0); c.setViewOffset(w, h, side * w / 2 * (rtl ? -1 : 1), narrow ? h * .32 : 0, w, h); c.updateProjectionMatrix(); if (this.p) { this.p.update(dt); }
  }
}
