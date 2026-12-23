// Fictional police. Everything here is procedural: no real checkpoint, station, unit or procedure is
// represented, and patrols appear on random streets. The bribe line is an optional story element.
import * as THREE from 'three/webgpu';
import { Geo, box, lin } from '../core/shared.ts';
import type { Car, Cars } from './cars.ts';
import type { Player } from './player.ts';
import type { UI } from '../ui/ui.ts';
import { LINES, T } from '../ui/i18n.ts';
import type { SegGrid, World } from '../world/data.ts';
const wrap = (a: number) => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; }, clamp = THREE.MathUtils.clamp;
let bar: THREE.BufferGeometry; const red = new THREE.MeshBasicNodeMaterial({ color: 0x300505 }), blue = new THREE.MeshBasicNodeMaterial({ color: 0x050a30 });
export class Police {
  heat = 0; units: Car[] = []; near = 1e9; talking = false; private hid = 0; private still = 0; private T = 0; private wait = 0; enabled = true; bribe = true; cars: Cars; pl: Player; ui: UI; w: World; segs: SegGrid; private patrolT = 6; stops = 0; immune = 0;
  constructor(cars: Cars, pl: Player, ui: UI, w: World, segs: SegGrid) { this.cars = cars; this.pl = pl; this.ui = ui; this.w = w; this.segs = segs; }
  get wanted() { return this.enabled ? Math.min(5, Math.ceil(this.heat - .001)) : 0; }
  crime(v: number) { if (!this.enabled || this.immune > 0) return; const o = this.wanted; this.heat = Math.min(5, this.heat + v); this.hid = 0; if (!o && this.wanted) this.ui.toast(T('pull'), 4.5); }
  private make(near: number, far: number) { const c = this.cars.spawnTraffic(near, far); if (!c) return null; const ai = c.ai!; this.cars.remove(c); const q = new (c.constructor as any)('hilux', 0xf4f4ef, .2) as Car; q.ai = ai; ai.police = true; ai.v0 = 1; q.keep = true; q.locked = true; this.cars.add(q, c.x, c.z, c.yaw); this.cars.setDriver(q, { who: 'mazin', vr: 0 }, 0); if (!bar) { const g = new Geo(); box(g, 0, 0, 0, .52, .035, .12, 1, 0, lin(0x20242a)); bar = g.build(); } const r = new THREE.Group(); r.position.set(0, 1.83, -.35); r.add(new THREE.Mesh(bar, new THREE.MeshStandardNodeMaterial({ color: 0x20242a, roughness: .6 }))); [[-.3, red], [.3, blue]].forEach(([x, m]) => { const b = new THREE.Mesh(new THREE.BoxGeometry(.4, .11, .2), m as THREE.Material); b.position.set(x as number, .08, 0); r.add(b); }); q.m.shell.add(r); this.units.push(q); return q; }
  private drop(c: Car) { this.units.splice(this.units.indexOf(c), 1); this.cars.remove(c); }
  /** Called while the game runs. */
  update(dt: number) {
    this.T += dt; this.immune -= dt; if (!this.enabled) { this.heat = 0; for (const u of [...this.units]) this.drop(u); this.near = 1e9; if (this.talking) this.end(); return; } const p = this.pl.pos, W = this.wanted, on = W > 0 ? Math.floor(this.T * 5) % 2 : 2; red.color.setHex(on === 0 ? 0xff2a1a : 0x300505); blue.color.setHex(on === 1 ? 0x2a55ff : 0x050a30); let sees = false; this.near = 1e9; let who: Car | null = null;
    for (const u of [...this.units]) { const d = Math.hypot(u.x - p.x, u.z - p.z); if (d > (W ? 330 : 270)) { this.drop(u); continue; } if (d < 75 && this.segs.cast(u.x, u.z, p.x, p.z) >= 1) { if (d < 65) sees = true; } if (d < this.near) { this.near = d; who = u; } const a = u.ai!; (a as any).goal = W ? p : null; a.flee = W ? 1 : 0; if (W) { if (u.mode === 'rail' && d < 38 && sees && !this.talking) { this.cars.toPhys(u); (u as any).chase = this.chase; (u as any).st = 0; (u as any).rev = 0; } else if (u.mode === 'phys' && d > 85) { this.cars.toRail(u); (u as any).chase = null; this.cars.rejoin(u); if (!u.ai) this.drop(u); } } else if (u.mode === 'phys' && (u as any).chase) { (u as any).chase = null; } }
    const want = W ? Math.min(4, W) : 1; this.wait -= dt; this.patrolT -= dt; if (this.units.length < want && this.wait < 0 && this.patrolT < 0) { this.wait = .4; if (this.make(W ? 85 : 110, W ? 170 : 230)) this.wait = W ? 2.5 : 20; } else if (!W && this.units.length > 1) { const f = this.units.find((u) => Math.hypot(u.x - p.x, u.z - p.z) > 90); if (f) this.drop(f); }
    const c = this.pl.car, v = c && this.pl.state === 'drive' ? c.kmh : this.pl.v * 3.6; if (!W && who && sees && this.near < 45 && v > 82 && this.immune <= 0) this.crime(1);
    if (W) { if (sees) this.hid = 0; else this.hid += dt; if (this.hid > 16 + W * 5) { this.heat = 0; this.immune = 4; this.ui.toast(T('lost')); } this.still = v < 3.5 && this.near < 13 ? this.still + dt : 0; if (this.still > 1.6 && !this.talking) this.talk(); if (this.talking && this.near > 26) this.end(); }
  }
  private chase = (u: Car, dt: number) => {
    const p = this.pl.pos, v = u.veh!, me = this.pl.car, tv = me && me.veh ? me.veh.vel : null, d0 = Math.hypot(p.x - u.x, p.z - u.z), k = Math.min(1.1, d0 / 22), tx = p.x + (tv ? tv.x * k : 0), tz = p.z + (tv ? tv.z * k : 0), e = wrap(Math.atan2(tx - u.x, tz - u.z) - u.yaw), o = u as any, ts = tv ? Math.hypot(tv.x, tv.z) : this.pl.v; let want = ts + (d0 - 8) * .55; want = clamp(want, 0, 27) * (1 - Math.min(.75, Math.abs(e) * .55)); if (this.talking || d0 < 7.5 && ts < 1) want = 0;
    if (o.rev > 0) { o.rev -= dt; return { throttle: 0, brake: .8, steer: Math.sign(e) * .9, handbrake: false }; } if (want > 3 && v.speed < .8) { o.st += dt; if (o.st > 1.7) { o.st = 0; o.rev = 1.3; } } else o.st = 0; const s = v.speed; return { throttle: s < want ? clamp((want - s) * .35, .15, 1) : 0, brake: s > want + 1 && v.fwd > .5 ? clamp((s - want) * .18, .1, 1) : 0, steer: clamp(-e * 2.1, -1, 1), handbrake: want === 0 && s < .6 };
  };
  private end() { this.talking = false; this.still = 0; this.ui.hush(); }
  private clear() { this.end(); this.heat = 0; this.immune = 14; for (const u of this.units) (u as any).chase = null; }
  private say(k: string) { const L = LINES[k]; this.ui.subtitle(L[Math.floor(Math.random() * L.length)], 4); }
  private talk() { this.talking = true; this.stops++; const l = LINES.police[0], W = this.wanted, o: [string, () => void][] = [[T('pay'), () => { this.say('paid'); this.clear(); }], [T('argue'), () => { if (Math.random() < .55 - W * .12) { this.say('argueYes'); this.clear(); } else { this.say('argueNo'); this.ui.talk(LINES.argueNo[0], [[T('pay'), () => { this.say('paid'); this.clear(); }], [T('drive'), () => { this.end(); this.crime(1); }]]); } }]]; if (this.bribe) o.push([T('offerBribe'), () => { if (Math.random() < .5) { this.say('bribeYes'); this.clear(); } else { this.say('bribeNo'); this.heat = Math.min(5, this.heat + .6); this.ui.talk(LINES.bribeNo[0], [[T('pay'), () => { this.say('paid'); this.clear(); }], [T('drive'), () => { this.end(); this.crime(1); }]]); } }]); o.push([T('drive'), () => { this.end(); this.crime(.8); }]); this.ui.talk(l, o); }
}
