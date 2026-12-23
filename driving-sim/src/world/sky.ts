// Sky, sun, moon, haze and image-based light. All colours are keyed to the sun's real elevation
// over Khartoum (15.6 N) on a mid-February day, then bent by dust, cloud and rain.
import * as THREE from 'three/webgpu';
import { cameraPosition, exp, float, fog, Fn, hash, max, mix, normalize, positionLocal, positionWorld, pow, smoothstep, step, texture, uniform, vec2, vec3 } from 'three/tsl';
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';
import { U, tex } from '../core/shared.ts';

// elevation, zenith, horizon, sun colour, sun strength, exposure
const K: [number, number[], number[], number[], number, number][] = [
  [-18, [.0045, .0065, .014], [.020, .017, .018], [.5, .6, 1], 0, 2.6], [-8, [.011, .018, .046], [.075, .058, .070], [1, .4, .2], 0, 1.9], [-3, [.045, .080, .18], [.48, .26, .18], [1, .35, .12], 0, 1.15],
  [1.5, [.10, .18, .35], [.98, .56, .30], [1, .45, .17], 1.3, .86], [8, [.15, .29, .56], [1.02, .78, .52], [1, .70, .42], 3.2, .72], [22, [.16, .35, .74], [.98, .88, .72], [1, .86, .69], 4.9, .62], [62, [.15, .36, .80], [.90, .88, .80], [1, .94, .84], 5.9, .56]];
const LAT = 15.6 * Math.PI / 180, DEC = -11 * Math.PI / 180;

export class Sky {
  hour = 8.5; dust = .22; cloud = .15; rain = 0; sun: THREE.DirectionalLight; dome: THREE.Mesh; elevation = 0; exposure = .6; csm: any = null; env: THREE.RenderTarget | null = null; private pm: THREE.PMREMGenerator; private es = new THREE.Scene(); private last = [-99, 0, 0, 0]; private ground = uniform(new THREE.Color()); private mode = uniform(0); private k = uniform(3.4); private cov = uniform(.2); private cloudCol = uniform(new THREE.Color(1, 1, 1)); private moon = uniform(new THREE.Vector3(0, 1, 0)); density = uniform(1 / 4200); lightDir = new THREE.Vector3(0, 1, 0);
  constructor(private scene: THREE.Scene, private renderer: THREE.WebGPURenderer, private camera: THREE.PerspectiveCamera) {
    const base = (d: any) => { const c = max(d.dot(U.sun), 0), band = pow(float(1).sub(max(d.y, 0)), this.k); return mix(U.zenith, U.horizon, band).add(U.sunCol.mul(pow(c, 6).mul(.10).add(pow(c, 48).mul(.22)).mul(mix(.35, 1, band)))); };
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false }); m.colorNode = Fn(() => {
      const d = normalize(positionLocal).toVar(), c = max(d.dot(U.sun), 0), col = base(d).toVar(), up = max(d.y, 0);
      const p = d.xz.div(up.add(.10)), n = texture(tex('noise.png'), p.mul(.045).add(U.time.mul(.00025))), n2 = texture(tex('noise.png'), p.mul(vec2(.17, .11)).add(U.time.mul(.0004))), cl = smoothstep(float(.80).sub(this.cov.mul(.62)), float(1.04).sub(this.cov.mul(.40)), n.r.mul(.62).add(n2.g.mul(.42))).mul(smoothstep(.015, .20, d.y));
      col.assign(mix(col, this.cloudCol.mul(mix(.72, 1.08, n2.r)).add(U.sunCol.mul(pow(c, 10)).mul(.12)), cl.mul(mix(.55, .97, this.cov))));
      const g = d.mul(170), st = g.floor(), h = hash(st.x.add(st.y.mul(131)).add(st.z.mul(1771)).add(90000)), sf = g.fract().sub(.5).length(); col.addAssign(vec3(.9, .95, 1).mul(step(.9965, h)).mul(smoothstep(.30, .05, sf)).mul(hash(h.mul(7919)).pow(2).mul(1.1).add(.12)).mul(U.night).mul(smoothstep(.05, .5, d.y)).mul(float(1).sub(cl)));
      const md = max(d.dot(this.moon), 0); col.addAssign(vec3(.95, .93, .85).mul(smoothstep(.99985, .99991, md).mul(1.6).add(pow(md, 900).mul(.12))).mul(U.night).mul(float(1).sub(cl.mul(.8))));
      col.addAssign(U.sunCol.mul(smoothstep(.99990, .99996, c)).mul(9).mul(float(1).sub(this.mode)).mul(float(1).sub(cl)));
      const fill = mix(col, vec3(col.dot(vec3(.3, .5, .2))).mul(vec3(1.05, .99, .93)), .55); return mix(col, mix(fill, this.ground, smoothstep(.0, -.06, d.y)), this.mode);
    })();
    const geo = new THREE.SphereGeometry(1, 48, 32); this.dome = new THREE.Mesh(geo, m); this.dome.scale.setScalar(5200); this.dome.renderOrder = -10; this.dome.frustumCulled = false; scene.add(this.dome); const e = new THREE.Mesh(geo, m); e.scale.setScalar(50); e.frustumCulled = false; this.es.add(e);
    const v = positionWorld.sub(cameraPosition), len = v.length(), dir = normalize(vec3(v.x, max(v.y, 0).mul(.6), v.z)); scene.fogNode = fog(base(dir), float(1).sub(exp(len.mul(this.density).negate())));
    this.sun = new THREE.DirectionalLight(0xffffff, 5); scene.add(this.sun, this.sun.target); this.pm = new THREE.PMREMGenerator(renderer);
  }
  shadows(q: 'low' | 'medium' | 'high' | 'ultra') {
    const s = this.sun; if (this.csm) { this.csm.dispose?.(); this.csm = null; (s.shadow as any).shadowNode = undefined; } s.castShadow = true; const size = q === 'low' ? 1024 : 2048; s.shadow.mapSize.set(size, size); s.shadow.bias = -.0004; s.shadow.normalBias = .035; const c = s.shadow.camera; c.near = 1; c.far = 700;
    if (q === 'low') { c.left = c.bottom = -45; c.right = c.top = 45; c.updateProjectionMatrix(); return; }
    this.csm = new CSMShadowNode(s, { cascades: q === 'medium' ? 2 : 3, maxFar: q === 'medium' ? 130 : 240, mode: 'practical', lightMargin: 160 }); this.csm.fade = true; (s.shadow as any).shadowNode = this.csm;
  }
  update(dt: number, focus: THREE.Vector3) {
    const H = (this.hour - 12.15) * Math.PI / 12, se = Math.sin(LAT) * Math.sin(DEC) + Math.cos(LAT) * Math.cos(DEC) * Math.cos(H), e = Math.cos(DEC) * -Math.sin(H), n = Math.cos(LAT) * Math.sin(DEC) - Math.sin(LAT) * Math.cos(DEC) * Math.cos(H), el = Math.asin(se) * 180 / Math.PI; this.elevation = el; U.sun.value.set(e, se, -n).normalize(); this.moon.value.set(-e * .8 + .2, Math.max(.35, -se * .8 + .25), n + .3).normalize();
    let i = 0; while (i < K.length - 2 && el > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], t = THREE.MathUtils.clamp((el - a[0]) / (b[0] - a[0]), 0, 1), L = (x: number[], y: number[], j: number) => x[j] + (y[j] - x[j]) * t; const z = U.zenith.value as THREE.Color, h = U.horizon.value as THREE.Color, s = U.sunCol.value as THREE.Color;
    z.setRGB(L(a[1], b[1], 0), L(a[1], b[1], 1), L(a[1], b[1], 2)); h.setRGB(L(a[2], b[2], 0), L(a[2], b[2], 1), L(a[2], b[2], 2)); s.setRGB(L(a[3], b[3], 0), L(a[3], b[3], 1), L(a[3], b[3], 2)); let I = a[4] + (b[4] - a[4]) * t; this.exposure = a[5] + (b[5] - a[5]) * t;
    const day = THREE.MathUtils.smoothstep(el, -9, 4), D = this.dust, C = this.cloud, grey = (z.r + z.g + z.b + h.r + h.g + h.b) / 6; const dustCol = new THREE.Color(.92, .62, .36).multiplyScalar(grey * 1.5); z.lerp(dustCol, Math.min(1, D * D * 1.05)); h.lerp(dustCol.clone().multiplyScalar(1.12), Math.min(1, D * .9)); const over = Math.max(0, C - .55) / .45; const gc = new THREE.Color(.62, .66, .72).multiplyScalar(grey * 1.05); z.lerp(gc, over * .8); h.lerp(gc.clone().multiplyScalar(1.15), over * .7);
    this.k.value = 4.2 - Math.min(2.8, D * 3.2); I *= (1 - Math.min(.93, D * D * 1.05)) * (1 - over * .82); s.lerp(new THREE.Color(1, .72, .42), D * .5); this.density.value = 1 / THREE.MathUtils.lerp(6500, 150, Math.pow(Math.min(1, D), .55)) + this.rain * 1 / 900; if (D < .3) this.density.value = 1 / THREE.MathUtils.lerp(6500, 1700, D / .3) + this.rain / 900;
    this.cov.value = C; (this.cloudCol.value as THREE.Color).copy(h).lerp(new THREE.Color(grey * 1.6, grey * 1.6, grey * 1.65), .5).multiplyScalar(1 - over * .45); U.night.value = 1 - THREE.MathUtils.smoothstep(el, -12, -4); U.windowLight.value = 1 - THREE.MathUtils.smoothstep(el, -5, 3);
    this.lightDir.copy(U.sun.value); if (el < -2) { this.lightDir.copy(this.moon.value); this.sun.color.setRGB(.55, .68, 1); I = .11 * THREE.MathUtils.smoothstep(-el, 2, 9) * (1 - C * .7); } else this.sun.color.copy(s); this.sun.intensity = I; this.sun.target.position.copy(focus); this.sun.position.copy(focus).addScaledVector(this.lightDir, 320);
    if (!this.csm) { const g = 90 / this.sun.shadow.mapSize.x; this.sun.target.position.set(Math.round(focus.x / g) * g, focus.y, Math.round(focus.z / g) * g); this.sun.position.copy(this.sun.target.position).addScaledVector(this.lightDir, 320); }
    (this.ground.value as THREE.Color).setRGB(.42, .33, .23).multiply(new THREE.Color(s.r * I / 3.1 * Math.max(.05, this.lightDir.y) + z.r * .6 + h.r * .2, s.g * I / 3.1 * Math.max(.05, this.lightDir.y) + z.g * .6 + h.g * .2, s.b * I / 3.1 * Math.max(.05, this.lightDir.y) + z.b * .6 + h.b * .2)); this.dome.position.copy(this.camera.position); void day; void dt;
    const now = [this.hour, D, C, this.rain]; if (!this.env || now.some((v, j) => Math.abs(v - this.last[j]) > (j ? .04 : Math.abs(el) < 14 ? .08 : .25))) { this.last = now; this.mode.value = 1; const old = this.env; this.env = this.pm.fromScene(this.es, 0, .1, 100); this.scene.environment = this.env.texture; old?.dispose(); this.mode.value = 0; }
  }
}
