// The few real lights near the player at night: the driven vehicle's headlamps and the closest street lamps.
import * as THREE from 'three/webgpu';
import { float, Fn, mix, positionWorld, smoothstep, uniform, vec3 } from 'three/tsl';
import type { Car, Cars } from './cars.ts';
export class Lights {
  head = new THREE.SpotLight(0xffefd2, 0, 95, .62, .7, 1.15); private lampAt = uniform(new THREE.Vector3()); pts: THREE.PointLight[] = []; on = false; private t = 0; lamps: number[][];
  constructor(scene: THREE.Scene, lamps: number[][], n: number) { this.lamps = lamps; scene.add(this.head, this.head.target); this.head.visible = false; const rel: any = positionWorld.sub(this.lampAt), up = rel.y.div(rel.xz.length().add(.5)); (this.head as any).colorNode = Fn(() => vec3(1, 1, 1).mul(mix(float(1), .13, smoothstep(-.035, .012, up)))); for (let i = 0; i < n; i++) { const p = new THREE.PointLight(0xffd9a6, 0, 34, 1.7); p.visible = false; scene.add(p); this.pts.push(p); } }
  update(dt: number, night: number, eye: THREE.Vector3, me: Car | null, cars: Cars, blackout: (i: number) => boolean) {
    const want = night > .02 || !!me?.lights; if (want !== this.on) { this.on = want; this.head.visible = want; for (const p of this.pts) p.visible = want; } if (!want) return; const h = this.head; if (me && me.lights) { const g = me.m.group, f = new THREE.Vector3(0, .1, me.cz + me.hz - .1).applyQuaternion(g.quaternion).add(g.position); h.position.copy(f); h.target.position.copy(new THREE.Vector3(0, -.9, me.cz + me.hz + 13).applyQuaternion(g.quaternion).add(g.position)); h.target.updateMatrixWorld(); this.lampAt.value.copy(f); h.intensity = 150 * (.2 + .8 * night); } else h.intensity = 0; void cars;
    this.t -= dt; if (this.t > 0) return; this.t = .25; const L: [number, number][] = []; for (let i = 0; i < this.lamps.length; i++) { const q = this.lamps[i], d = Math.hypot(q[0] - eye.x, q[2] - eye.z); if (d < 95 && (this.lamps[i][3] === 2 || !blackout(i))) L.push([d, i]); } L.sort((a, b) => a[0] - b[0]); this.pts.forEach((p, i) => { const q = L[i]; if (!q) { p.intensity = 0; return; } const l = this.lamps[q[1]]; p.position.set(l[0], l[1], l[2]); p.intensity = 62 * (l[4] || 1) * night * Math.min(1, (95 - q[0]) / 25); });
  }
}
