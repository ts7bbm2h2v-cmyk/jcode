// Ground: sand, raised asphalt, worn edges and markings from a signed-distance road map, plus a fine
// "detail" layer (potholes, patches, centre dashes) painted per tile near the camera.
import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, color, dFdx, dFdy, float, Fn, fract, max, min, mix, mx_noise_float, normalize, positionLocal, positionWorld, smoothstep, step, texture, transformNormalToView, uniform, vec2, vec3, varying, abs, int } from 'three/tsl';
import { World, W, H, X0, Z0, X1, Z1, hash } from './data.ts';
import { U, tex } from '../core/shared.ts';

const T = 64, DN = 512, LAYERS = 26;               // tile size (m), detail texels per tile, detail layers (last one stays blank)
export class Ground {
  group = new THREE.Group(); private tiles = new Map<string, { m: THREE.Mesh; lod: number; layer: number }>(); private free: number[] = []; private detail: THREE.DataArrayTexture; private data: Uint8Array; private idx: Record<number, THREE.BufferAttribute> = {}; private mat: THREE.MeshStandardNodeMaterial; private far: THREE.Mesh; private hole = uniform(new THREE.Vector4(0, 0, 0, 0)); private queue: [number, number, number][] = []; private c = [1e9, 1e9];
  constructor(private w: World, private r0 = 1, private r1 = 3) {
    const px = new Uint8Array(W * H * 4); for (let i = 0; i < W * H; i++) { px[i * 4] = Math.max(0, Math.min(255, 128 + w.sdP[i] * 12)); px[i * 4 + 1] = Math.max(0, Math.min(255, 128 + w.sdU[i] * 12)); px[i * 4 + 2] = Math.min(255, w.lat[i] * 21); px[i * 4 + 3] = w.median[i] ? 0 : w.qual[i]; }
    const map = new THREE.DataTexture(px, W, H); map.magFilter = map.minFilter = THREE.LinearFilter; map.generateMipmaps = false; map.needsUpdate = true;
    this.data = new Uint8Array(DN * DN * 4 * LAYERS); this.detail = new THREE.DataArrayTexture(this.data, DN, DN, LAYERS); this.detail.magFilter = this.detail.minFilter = THREE.LinearFilter; this.detail.needsUpdate = true; for (let i = 0; i < LAYERS - 1; i++) this.free.push(i);
    const tint = new THREE.Texture(w.tint); tint.colorSpace = THREE.SRGBColorSpace; tint.flipY = false; tint.needsUpdate = true; const veg = new THREE.Texture(w.veg); veg.flipY = false; veg.needsUpdate = true;
    const m = this.mat = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 }); const P = positionWorld.xz, dist = varying(positionWorld.sub(cameraPosition).length()), nz = texture(tex('noise.png'), P.div(23)), nz2 = texture(tex('noise.png'), P.div(5.3).add(.37)), nz3 = texture(tex('noise.png'), P.div(170));
    const muv = P.sub(vec2(X0, Z0)).div(vec2(W, H)), rd = texture(map, muv).toVar(), inB = step(0, muv.x).mul(step(muv.x, 1)).mul(step(0, muv.y)).mul(step(muv.y, 1)), sdP = mix(float(12), rd.r.mul(255).sub(128).div(12), inB), sdU = mix(float(12), rd.g.mul(255).sub(128).div(12), inB), lat = rd.b.mul(255).div(21), qual = smoothstep(.45, .85, rd.a);
    const suv = P.sub(vec2(X0 - 800, Z0 - 800)).div(vec2(4800, 4100)), sat = texture(tint, suv).rgb, green = texture(veg, suv).r;
    const L = attribute('layer', 'float'), dt = texture(this.detail, fract(P.div(T).add(1e-5))).depth(int(L.add(.5))).toVar(), fade = smoothstep(150, 40, dist);
    // sand
    const s1 = texture(tex('sand_a.jpg', true), P.div(4)).rgb, s2 = texture(tex('sand_a.jpg', true), P.div(17).add(.3)).rgb, sm = mix(s1, s2, .45); let sand: any = mix(vec3(sm.dot(vec3(.3, .5, .2))).mul(vec3(1.10, .97, .765)), sm, .42).mul(mix(.82, 1.12, nz3.g)); const lum = sat.dot(vec3(.33)); sand = sand.mul(mix(vec3(1), sat.div(max(lum, .05)).mul(mix(.82, 1.12, smoothstep(.15, .75, lum))), .22));
    const crop = smoothstep(.35, .8, green).mul(smoothstep(.3, .55, nz.g.add(nz2.r.mul(.25)))); sand = mix(sand, vec3(.085, .12, .035).mul(mix(.7, 1.3, nz2.g)), crop.mul(.8));
    // packed dirt street: paler wheel lines, darker damp middle
    const tr = smoothstep(.9, -.9, sdU.add(nz2.r.sub(.5).mul(2.2))), dirt = sand.mul(mix(vec3(.70, .69, .69), vec3(.94, .93, .92), smoothstep(.35, .65, nz2.b.mul(.3).add(nz.r.mul(.7))))); let g: any = mix(sand, dirt, tr.mul(.85));
    // asphalt, bleached by sun and dust; sand creeps over its broken edge
    const a1 = texture(tex('asphalt_a.jpg', true), P.div(2.7)).rgb, bleach = mix(vec3(1.75, 1.66, 1.55), vec3(1.05, 1.03, 1.02), qual), wheel = smoothstep(.75, .1, abs(abs(lat.sub(2.1)).sub(.78))).mul(.16); let as: any = a1.mul(bleach).mul(mix(.84, 1.14, nz.r)).mul(float(1).sub(wheel)); as = mix(as, sand.mul(.86), nz.g.mul(nz2.r).mul(mix(.55, .22, qual)));
    as = mix(as, vec3(.045, .043, .042), dt.b.mul(fade).mul(.75)); as = mix(as, vec3(.62, .60, .54), dt.g.mul(mix(.5, .85, qual)).mul(smoothstep(.2, .55, nz2.g.add(nz.b.mul(.4)))).mul(fade)); 
    const edge = sdP.add(nz2.g.sub(.5).mul(mix(1.1, .55, qual))).add(nz.r.sub(.5).mul(mix(2.1, .8, qual))), onP = smoothstep(.16, -.16, edge), drift = smoothstep(-1.5, .1, edge).mul(smoothstep(.35, .75, nz2.r.add(nz.g.mul(.35)))); as = mix(as, sand.mul(.95), drift.mul(.72)); g = mix(g, as, onP);
    g = mix(g, g.mul(vec3(.50, .47, .44)), smoothstep(.05, .5, dt.r).mul(fade)); g = mix(g, vec3(.40, .34, .27), smoothstep(.55, .95, dt.r).mul(fade).mul(.55));
    const wet = U.wet.mul(mix(float(.55), 1, onP)); m.colorNode = g.mul(mix(1, .52, wet)); const pool = smoothstep(.5, .62, nz.r.add(dt.r.mul(.6)).add(nz2.r.mul(.12)).add(U.wet.mul(.12))).mul(U.wet); m.roughnessNode = mix(mix(float(.96), .82, onP), mix(float(.42), .05, pool), wet);
    // normals: grain from the maps, pothole walls from the detail layer's slope
    const ns = texture(tex('sand_n.jpg'), P.div(4)).xy.sub(.5), na = texture(tex('asphalt_n.jpg'), P.div(2.7)).xy.sub(.5), e = 1 / DN, D = (o) => texture(this.detail, fract(P.div(T).add(1e-5)).add(o)).depth(int(L.add(.5))).r, sl = vec2(D(vec2(e, 0)).sub(D(vec2(-e, 0))), D(vec2(0, e)).sub(D(vec2(0, -e)))).mul(fade).mul(.55);
    const nn = mix(ns.mul(vec2(1, -1)).mul(1.1), na.mul(vec2(1, -1)).mul(.75), onP).mul(smoothstep(70, 8, dist)).mul(float(1).sub(pool)).add(sl); const gn: any = varying(attribute('normal') as any); m.normalNode = transformNormalToView(normalize(vec3(gn.x.add(nn.x), gn.y, gn.z.add(nn.y))));
    const far = this.mat.clone(); far.colorNode = m.colorNode; far.roughnessNode = m.roughnessNode; far.normalNode = m.normalNode; const sink = Fn(() => { const p = positionLocal.toVar(); const q = max(abs(p.x.sub(this.hole.x)), abs(p.z.sub(this.hole.y))); p.y.subAssign(step(q, this.hole.z).mul(1.6)); return p; }); far.positionNode = sink();
    this.far = new THREE.Mesh(this.farGeo(), far); this.far.receiveShadow = true; this.far.frustumCulled = false; this.group.add(this.far);
  }
  private farGeo() {                                 // 16 m grid over the city, stretched out to the haze
    const xs: number[] = [], zs: number[] = []; for (let x = X0; x <= X1; x += 16) xs.push(x); for (let z = Z0; z <= Z1 + 4; z += 16) zs.push(z); for (const e of [60, 200, 600, 1600, 4200]) { xs.unshift(X0 - e); xs.push(X1 + e); zs.unshift(Z0 - e); zs.push(Z1 + e); }
    const g = new THREE.BufferGeometry(), nx = xs.length, nz = zs.length, p = new Float32Array(nx * nz * 3), n = new Float32Array(nx * nz * 3), l = new Float32Array(nx * nz).fill(LAYERS - 1), ix: number[] = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; p[k * 3] = xs[i]; p[k * 3 + 1] = this.w.heightAt(xs[i], zs[j]) + this.w.hole(xs[i], zs[j]); p[k * 3 + 2] = zs[j]; n[k * 3 + 1] = 1; if (i < nx - 1 && j < nz - 1) ix.push(k, k + nx, k + 1, k + 1, k + nx, k + nx + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(nx * nz * 2), 2)); g.setAttribute('layer', new THREE.BufferAttribute(l, 1)); g.setIndex(ix); return g;
  }
  private index(n: number) { if (this.idx[n]) return this.idx[n]; const a: number[] = [], s = n + 1, g = s * s; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * s + i; a.push(k, k + s, k + 1, k + 1, k + s, k + s + 1); } const rim: number[] = []; for (let i = 0; i <= n; i++) rim.push(i); for (let j = 1; j <= n; j++) rim.push(j * s + n); for (let i = n - 1; i >= 0; i--) rim.push(n * s + i); for (let j = n - 1; j >= 0; j--) rim.push(j * s); for (let k = 0; k < rim.length - 1; k++) a.push(rim[k], rim[k + 1], g + k, rim[k + 1], g + k + 1, g + k); return this.idx[n] = new THREE.BufferAttribute(n > 200 ? new Uint32Array(a) : new Uint16Array(a), 1); }
  private build(tx: number, tz: number, lod: number) {
    const key = tx + ',' + tz, old = this.tiles.get(key); const n = lod === 0 ? 128 : 32, s = n + 1, d = T / n, x0 = tx * T, z0 = tz * T, h = new Float32Array((s + 2) * (s + 2)); for (let j = 0; j < s + 2; j++) for (let i = 0; i < s + 2; i++) h[j * (s + 2) + i] = this.w.heightAt(x0 + (i - 1) * d, z0 + (j - 1) * d);
    const rim = 4 * n + 1, p = new Float32Array((s * s + rim) * 3), nn = new Float32Array(p.length); let k = 0; for (let j = 0; j < s; j++) for (let i = 0; i < s; i++, k += 3) { const q = (j + 1) * (s + 2) + i + 1; p[k] = x0 + i * d; p[k + 1] = h[q]; p[k + 2] = z0 + j * d; const ax = (h[q - 1] - h[q + 1]) / (2 * d), az = (h[q - s - 2] - h[q + s + 2]) / (2 * d), L = Math.hypot(ax, 1, az); nn[k] = ax / L; nn[k + 1] = 1 / L; nn[k + 2] = az / L; }
    const src = this.rimIdx(n); for (let q = 0; q < src.length; q++, k += 3) { const a = src[q] * 3; p[k] = p[a]; p[k + 1] = p[a + 1] - .5; p[k + 2] = p[a + 2]; nn[k + 1] = 1; }
    let layer = old && old.layer < LAYERS - 1 ? old.layer : -1; if (lod === 0 || this.near2(tx, tz)) { if (layer < 0) { layer = this.free.length ? this.free.pop() : LAYERS - 1; if (layer < LAYERS - 1) this.paint(tx, tz, layer); } } if (layer < 0) layer = LAYERS - 1;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); g.setAttribute('layer', new THREE.BufferAttribute(new Float32Array(p.length / 3).fill(layer), 1)); g.setIndex(this.index(n)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.matrixAutoUpdate = false; this.group.add(m); if (old) { this.group.remove(old.m); old.m.geometry.dispose(); } this.tiles.set(key, { m, lod, layer });
  }
  private rims: Record<number, number[]> = {}; private rimIdx(n: number) { if (this.rims[n]) return this.rims[n]; const s = n + 1, r: number[] = []; for (let i = 0; i <= n; i++) r.push(i); for (let j = 1; j <= n; j++) r.push(j * s + n); for (let i = n - 1; i >= 0; i--) r.push(n * s + i); for (let j = n - 1; j >= 0; j--) r.push(j * s); return this.rims[n] = r; }
  private near2(tx: number, tz: number) { return Math.max(Math.abs(tx - this.c[0]), Math.abs(tz - this.c[1])) <= 2; }
  /** r pothole depth, g paint, b tar patch / oil. */
  private paint(tx: number, tz: number, layer: number) {
    const o = layer * DN * DN * 4, D = this.data.subarray(o, o + DN * DN * 4), S = DN / T, x0 = tx * T, z0 = tz * T; D.fill(0); const put = (cx: number, cz: number, r: number, f: (q: number, i: number) => void) => { const i0 = Math.max(0, Math.floor((cx - r - x0) * S)), i1 = Math.min(DN - 1, Math.ceil((cx + r - x0) * S)), j0 = Math.max(0, Math.floor((cz - r - z0) * S)), j1 = Math.min(DN - 1, Math.ceil((cz + r - z0) * S)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(Math.hypot((i + .5) / S + x0 - cx, (j + .5) / S + z0 - cz) / r, (j * DN + i) * 4); };
    for (const h of this.w.holes) if (h[0] > x0 - 2 && h[0] < x0 + T + 2 && h[1] > z0 - 2 && h[1] < z0 + T + 2) put(h[0], h[1], h[2] * 1.25, (q, i) => { const wob = q + (hash(i * .013, layer) - .5) * .12, v = Math.max(0, Math.min(1, (1.0 - wob) * 2.6)); D[i] = Math.max(D[i], v * 255 * Math.min(1, h[3] / .07)); });
    for (const r of this.w.roads) { if (r.surf > 1) continue; const P = r.pts; let hit = false; for (let k = 0; k < P.length; k += 2) if (P[k] > x0 - 90 && P[k] < x0 + T + 90 && P[k + 1] > z0 - 90 && P[k + 1] < z0 + T + 90) hit = true; if (!hit && r.len < 90) continue;
      for (let s = 3; s < r.len; s += 7.3) { const q = hash(r.i, s); if (q < (r.surf ? .16 : .07)) { const c = this.w.pointOn(r, s, (hash(s, r.i) - .5) * (r.w - 2)); const rr = .5 + q * 9; put(c.x, c.z, rr, (d, i) => { if (d < .92 + (hash(i * .07) - .5) * .06) D[i + 2] = Math.max(D[i + 2], 150); }); } }
      if (r.cls > 2) continue; const lanes = r.ow ? [0] : [0], from = 8, to = r.len - 8; for (const l of lanes) for (let s = from; s < to; s += .1) if (s % 9 < 3 || (!r.ow && r.cls < 2)) { const c = this.w.pointOn(r, s, l); put(c.x, c.z, .085, (d, i) => { if (d < 1) D[i + 1] = 255; }); }
      if (r.cls < 2) for (const e of [-1, 1]) for (let s = 6; s < r.len - 6; s += .1) { const c = this.w.pointOn(r, s, e * (r.w / 2 - .35)); put(c.x, c.z, .075, (d, i) => { if (d < 1) D[i + 1] = 200; }); } }
    this.detail.addLayerUpdate(layer); this.detail.needsUpdate = true;
  }
  update(x: number, z: number, budget = 2) {
    const cx = Math.floor(x / T), cz = Math.floor(z / T); if (cx !== this.c[0] || cz !== this.c[1]) {
      this.c = [cx, cz]; for (const [k, t] of this.tiles) { const [a, b] = k.split(',').map(Number), d = Math.max(Math.abs(a - cx), Math.abs(b - cz)); if (d > this.r1) { this.group.remove(t.m); t.m.geometry.dispose(); if (t.layer < LAYERS - 1) this.free.push(t.layer); this.tiles.delete(k); } }
      this.queue = []; for (let d = 0; d <= this.r1; d++) for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) if (Math.max(Math.abs(i), Math.abs(j)) === d) { const t = this.tiles.get(cx + i + ',' + (cz + j)), lod = d <= this.r0 ? 0 : 1; if (!t || t.lod > lod || (d > this.r0 + 1 && t.lod < lod) || (d <= 2 && t.layer === LAYERS - 1)) this.queue.push([cx + i, cz + j, lod]); }
    }
    while (budget-- > 0 && this.queue.length) { const [a, b, l] = this.queue.shift(); this.build(a, b, l); }
    const full = this.queue.length === 0; this.hole.value.set((cx + .5) * T, (cz + .5) * T, full ? (this.r1 + .5) * T - 10 : Math.max(0, this.hole.value.z > 0 ? (this.r1 - .5) * T - 10 : 0), 0);
  }
  get pending() { return this.queue.length; }
}
