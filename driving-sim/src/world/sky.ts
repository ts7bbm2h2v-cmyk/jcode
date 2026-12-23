// Sky, sun, moon, haze and image-based light. The sky itself is photographs (photo-sky kit) that follow the
// sun's real elevation over Khartoum (15.6 N) on a mid-February day; the haze takes its colour from the same
// photographs near the horizon, so far streets fade into the sky they stand against. Dust, cloud and rain bend both.
import * as THREE from 'three/webgpu';
import { atan, cameraPosition, exp, float, floor, fog, fract, hash, max, min, mix, normalize, positionWorld, pow, smoothstep, step, uniform, vec2, vec3 } from 'three/tsl';
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';
import { createPhotoSky } from './photo-sky.js';
import { U, BASE } from '../core/shared.ts';

// sun elevation, sun colour, sun strength, exposure
const K: [number, number[], number, number][] = [[-18, [.5, .6, 1], 0, 2.6], [-8, [1, .4, .2], 0, 1.9], [-3, [1, .35, .12], 0, 1.1], [1.5, [1, .43, .16], 1.5, .80], [8, [1, .68, .40], 4.4, .60], [22, [1, .85, .68], 7.6, .47], [62, [1, .93, .83], 9.4, .41]];
// photo, its sun elevation, haze towards the sun and away from it (display-linear, measured by tools/skies.py), brightness
const PHOTO: [string, number | null, number[], number[], number][] = [
  ['low', .9, [.883, .661, .276], [.334, .299, .211], .95], ['late', 5.9, [.90, .84, .56], [.42, .50, .47], .95], ['mid', 20.2, [.80, .82, .77], [.42, .45, .48], .92], ['noon', 49.8, [.57, .67, .76], [.41, .47, .55], .92],
  ['dusk', null, [.432, .184, .155], [.061, .053, .077], 1], ['dusk', null, [.040, .034, .036], [.034, .030, .035], .15], ['deck', null, [.254, .276, .307], [.216, .229, .255], 1], ['broken', 47.9, [.425, .475, .57], [.30, .32, .38], 1]];
const LAT = 15.6 * Math.PI / 180, DEC = -11 * Math.PI / 180;
// three's ACES fit, solved for its input, on the CPU (same curve as acesInverse in the kit)
const inv = (a: number[]) => new THREE.Matrix3().fromArray(a).invert().elements, AI = inv([.59719, .35458, .04823, .076, .90834, .01566, .0284, .13383, .83777]), AO = inv([1.60475, -.53108, -.07367, -.10208, 1.10813, -.00605, -.00327, -.07276, 1.07602]);
const mul = (m: number[], v: number[]) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
const unACES = (d: number[]) => { const f = mul(AO, d.map((x) => Math.min(x, .985))).map((v) => { const a = v * .983729 - 1, b = v * .432951 - .0245786, c = v * .238081 + .000090537; return (b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (-2 * a); }); return mul(AI, f).map((v) => Math.max(0, v)); };
const HZ = PHOTO.map((p) => [unACES(p[2]), unACES(p[3])]);

export class Sky {
  hour = 8.5; dust = .22; cloud = .15; rain = 0; sun: THREE.DirectionalLight; dome: THREE.Mesh; elevation = 0; exposure = .6; csm: any = null; env: THREE.RenderTarget | null = null; lightDir = new THREE.Vector3(0, 1, 0); density = uniform(1 / 4200);
  private kit: any; private pm: THREE.PMREMGenerator; private last = [-99, 0, 0, 0]; private ground = uniform(new THREE.Color()); private wall = uniform(new THREE.Color()); private moon = uniform(new THREE.Vector3(0, 1, 0)); private hzTo = uniform(new THREE.Color(1, 1, 1)); private hzAway = uniform(new THREE.Color(1, 1, 1)); private dustCol = uniform(new THREE.Color(1, .8, .55)); private dustK = uniform(0); private band = uniform(.08); private first = true;
  constructor(private scene: THREE.Scene, private renderer: THREE.WebGPURenderer, private camera: THREE.PerspectiveCamera, small = false) {
    const flat = (d: any) => normalize(vec2(d.x, d.z).add(vec2(1e-5, 0))), haze = (d: any) => { const c = max(flat(d).dot(flat(U.sun)), -1); return mix(this.hzAway, this.hzTo, pow(c.mul(.5).add(.5), 5)); };
    const grade = (lin: any, c: any) => {
      const d = c.dir, up = max(d.y, 0), hz = haze(d), l0 = lin.dot(vec3(.2126, .7152, .0722)), col = mix(lin, vec3(1.03, 1, .93).mul(min(l0, 5)), smoothstep(.55, 2.2, l0).mul(.9)).toVar(), dusty = this.dustCol.mul(mix(1, 1.25, pow(max(d.dot(U.sun), 0), 6)));
      const g = d.mul(170), st = g.floor(), h = hash(st.x.add(st.y.mul(131)).add(st.z.mul(1771)).add(90000)), sf = g.fract().sub(.5).length(), clear = c.gate.mul(float(1).sub(this.cover)); col.addAssign(vec3(.9, .95, 1).mul(step(.9965, h)).mul(smoothstep(.30, .05, sf)).mul(hash(h.mul(7919)).pow(2).mul(1.1).add(.12)).mul(U.night).mul(smoothstep(.05, .5, d.y)).mul(clear));
      const md = max(d.dot(this.moon), 0); col.addAssign(vec3(.95, .93, .85).mul(smoothstep(.99985, .99991, md).mul(1.6).add(pow(md, 900).mul(.12))).mul(U.night).mul(clear));
      col.assign(mix(col, dusty, this.dustK.mul(mix(.42, 1, pow(float(1).sub(up), 5))))); col.assign(mix(col, hz, pow(max(float(1).sub(up.div(this.band)), 0), 1.6)));
      col.addAssign(vec3(.034, .023, .013).mul(pow(float(1).sub(up), 5)).mul(U.night).mul(c.gate)); // street lamps lighting the dust over the city
      // while the light is being baked: sunlit ground below, and a ragged row of houses for paint and glass to reflect
      const a = atan(d.z, d.x).mul(6.4), id = floor(a), roof = mix(.035, .20, hash(id.add(400))).mul(step(.16, hash(id.add(77)))), house = mix(this.wall, this.wall.mul(.34), step(fract(a).mul(.6).add(hash(id.add(9)).mul(.5)), .42)), baked = mix(mix(col, house, smoothstep(.012, -.004, d.y.sub(roof))), this.ground, smoothstep(.004, -.02, d.y));
      return mix(baked, col, c.gate);
    };
    this.kit = createPhotoSky({ slots: PHOTO.map((p) => ({ file: p[0] + '.webp', sunElev: p[1], sunClear: 1, exp: p[4] })), bands: [[-6.5, 4], [-.6, 0], [2.7, 1], [11, 2], [35, 3]], roles: { night: 5, overcast: 6, storm: 6, whiteout: 7 }, basePath: BASE + 'sky/', radius: 5200, segments: [48, 32], grade, knobs: { weatherFade: 5, fadeDeg: 3, bakeCap: 1.6, rebakeEvery: 1 },
      loadImage: async (url: string) => { const i = await new THREE.ImageLoader().loadAsync(url); await i.decode?.(); const w = small ? 1536 : 4096; if (i.width <= w) return i; const c = document.createElement('canvas'); c.width = w; c.height = w / 4; c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height); return c; } });
    this.kit.material.fog = false; this.dome = this.kit.mesh; this.dome.renderOrder = -10; scene.add(this.dome);
    const v = positionWorld.sub(cameraPosition), len = v.length(); scene.fogNode = fog(haze(v), float(1).sub(exp(min(len.mul(this.density), 20).negate())));
    this.sun = new THREE.DirectionalLight(0xffffff, 5); scene.add(this.sun, this.sun.target); this.pm = new THREE.PMREMGenerator(renderer);
  }
  private cover = uniform(0);
  load() { return this.kit.load(0); }
  shadows(q: 'low' | 'medium' | 'high' | 'ultra') {
    const s = this.sun; if (this.csm) { this.csm.dispose?.(); this.csm = null; (s.shadow as any).shadowNode = undefined; } s.castShadow = true; s.shadow.camera.layers.enable(1); const size = q === 'low' ? 1024 : 2048; s.shadow.mapSize.set(size, size); s.shadow.bias = -.0004; s.shadow.normalBias = .035; const c = s.shadow.camera; c.near = 1; c.far = 700;
    if (q === 'low') { c.left = c.bottom = -45; c.right = c.top = 45; c.updateProjectionMatrix(); return; }
    this.csm = new CSMShadowNode(s, { cascades: q === 'medium' ? 2 : 3, maxFar: q === 'medium' ? 130 : 240, mode: 'practical', lightMargin: 160 }); this.csm.fade = true; (s.shadow as any).shadowNode = this.csm;
  }
  update(dt: number, focus: THREE.Vector3) {
    const H = (this.hour - 12.15) * Math.PI / 12, se = Math.sin(LAT) * Math.sin(DEC) + Math.cos(LAT) * Math.cos(DEC) * Math.cos(H), e = Math.cos(DEC) * -Math.sin(H), n = Math.cos(LAT) * Math.sin(DEC) - Math.sin(LAT) * Math.cos(DEC) * Math.cos(H), el = Math.asin(se) * 180 / Math.PI; this.elevation = el; U.sun.value.set(e, se, -n).normalize(); this.moon.value.set(-e * .8 + .2, Math.max(.35, -se * .8 + .25), n + .3).normalize();
    let i = 0; while (i < K.length - 2 && el > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], t = THREE.MathUtils.clamp((el - a[0]) / (b[0] - a[0]), 0, 1), L = (x: number, y: number) => x + (y - x) * t, s = U.sunCol.value as THREE.Color; s.setRGB(L(a[1][0], b[1][0]), L(a[1][1], b[1][1]), L(a[1][2], b[1][2])); let I = L(a[2], b[2]);
    const D = this.dust, C = this.cloud, over = THREE.MathUtils.smoothstep(C, .42, .9), storm = THREE.MathUtils.smoothstep(D, .3, .95); this.exposure = L(a[3], b[3]) * (1 + .55 * over + .5 * storm);
    // photographs: C .4-.8 shows broken cloud, above that the closed deck
    const now = [this.hour, D, C, this.rain], jump = this.first || Math.abs(this.hour - this.last[0]) > .5; if (jump) { this.kit.knobs.weatherFade = .001; }
    this.kit.update({ dt: jump ? 1 : dt, sunDir: U.sun.value, overcast: THREE.MathUtils.smoothstep(C, .3, .6), rain: 0, bright: C < .82 && el > 12 ? 1 : 0, exposure: this.exposure * (1 + .25 * over), camera: this.camera }); this.kit.knobs.weatherFade = 5;
    this.cover.value = Math.min(1, C); const w = (this.kit.uniforms.weights as any[]).flatMap((u) => u.value.toArray()), X = this.kit.uniforms.exposure.value, to = this.hzTo.value as THREE.Color, aw = this.hzAway.value as THREE.Color, k = [0, 0, 0, 0, 0, 0]; for (let q = 0; q < PHOTO.length; q++) for (let j = 0; j < 3; j++) { k[j] += HZ[q][0][j] * w[q]; k[j + 3] += HZ[q][1][j] * w[q]; } to.setRGB(k[0] * X, k[1] * X, k[2] * X); aw.setRGB(k[3] * X, k[4] * X, k[5] * X); { const l = to.r * .2126 + to.g * .7152 + to.b * .0722, m = aw.r * .2126 + aw.g * .7152 + aw.b * .0722, cap = Math.min(l, m * 1.9), warm = THREE.MathUtils.smoothstep(el, 4, 16); to.multiplyScalar(cap / Math.max(l, 1e-4)); to.lerp(new THREE.Color(1.04, 1, .91).multiplyScalar(cap), .35 + .5 * warm); }   // glare whitens the air, it does not colour it
    // dust: the air turns tan and swallows the blue, the sun reddens and dims
    const lum = (c: THREE.Color) => c.r * .2126 + c.g * .7152 + c.b * .0722, mean = lum(to) * .3 + lum(aw) * .7; (this.dustCol.value as THREE.Color).setRGB(1.13, .82, .52).multiplyScalar(mean * (1 + .1 * storm)); const tint = (c: THREE.Color, m: number) => { const l = lum(c); c.lerp(new THREE.Color(l * 1.12, l * .97, l * .76), m); }; tint(to, Math.min(1, .15 + D * .9)); tint(aw, Math.min(1, .25 + D)); to.lerp(this.dustCol.value as THREE.Color, storm); aw.lerp(this.dustCol.value as THREE.Color, storm); this.dustK.value = Math.min(1, D * .55 * (1 - storm) + storm); this.band.value = .06 + .5 * D * D + .1 * D;
    (U.horizon.value as THREE.Color).copy(aw).lerp(to, .3); (U.zenith.value as THREE.Color).copy(aw).multiply(new THREE.Color(.55, .75, 1)); I *= (1 - Math.min(.94, storm)) * (1 - Math.min(.3, D * .35)) * (1 - over * .93); s.lerp(new THREE.Color(1, .72, .42), D * .45);
    this.density.value = (D < .3 ? 1 / THREE.MathUtils.lerp(6500, 1700, D / .3) : 1 / THREE.MathUtils.lerp(6500, 150, Math.pow(Math.min(1, D), .55))) + this.rain / 900; U.night.value = 1 - THREE.MathUtils.smoothstep(el, -12, -4); U.windowLight.value = 1 - THREE.MathUtils.smoothstep(el, -5, 3);
    this.lightDir.copy(U.sun.value); if (el < -2) { this.lightDir.copy(this.moon.value); this.sun.color.setRGB(.55, .68, 1); I = .11 * THREE.MathUtils.smoothstep(-el, 2, 9) * (1 - C * .7); } else this.sun.color.copy(s); this.sun.intensity = I; this.sun.target.position.copy(focus); this.sun.position.copy(focus).addScaledVector(this.lightDir, 320);
    if (!this.csm) { const g = 90 / this.sun.shadow.mapSize.x; this.sun.target.position.set(Math.round(focus.x / g) * g, focus.y, Math.round(focus.z / g) * g); this.sun.position.copy(this.sun.target.position).addScaledVector(this.lightDir, 320); }
    const q = Math.max(.05, this.lightDir.y) * I / Math.PI, z = U.zenith.value as THREE.Color, G = (r: number, c: any, amb: number, sunK: number) => (c.value as THREE.Color).setRGB(.40 * r * (s.r * q * sunK + z.r * amb), .325 * r * (s.g * q * sunK + z.g * amb), .235 * r * (s.b * q * sunK + z.b * amb)); G(1, this.ground, 1, .72); G(1.25, this.wall, .8, .8);
    // the light on everything is baked from the same dome, again whenever the sun or the weather has moved on
    if (this.first || now.some((v, j) => Math.abs(v - this.last[j]) > (j ? .04 : Math.abs(el) < 14 ? .08 : .25))) { this.last = now; this.first = false; this.env = this.kit.bake(this.pm, { renderTarget: this.env, sigma: 0, near: .1, far: 6000 }); this.scene.environment = this.env!.texture; }
  }
}
