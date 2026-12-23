// Named actions from keyboard, mouse, gamepad and touch.
export type Act = 'use' | 'talk' | 'camera' | 'horn' | 'lights' | 'left' | 'right' | 'hazard' | 'engine' | 'mode' | 'manual' | 'up' | 'down' | 'recover' | 'map' | 'spawn' | 'pause' | 'hud' | 'run' | 'brakeHand' | 'fwd' | 'back' | 'sl' | 'sr' | 'lookback';
export const KEYS: Record<Act, string[]> = { fwd: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], sl: ['KeyA', 'ArrowLeft'], sr: ['KeyD', 'ArrowRight'], brakeHand: ['Space'], run: ['ShiftLeft', 'ShiftRight'], use: ['KeyF', 'Enter'], talk: ['KeyE'], camera: ['KeyC'], lookback: ['KeyB'], horn: ['KeyH'], lights: ['KeyL'], left: ['KeyZ'], right: ['KeyX'], hazard: ['KeyV'], engine: ['KeyI'], mode: ['KeyG'], manual: ['KeyT'], up: ['BracketRight', 'PageUp'], down: ['BracketLeft', 'PageDown'], recover: ['KeyR'], map: ['KeyM'], spawn: ['KeyN'], hud: ['KeyU'], pause: ['Escape', 'KeyP'] };
const BY = new Map<string, Act>(); for (const [a, k] of Object.entries(KEYS)) for (const c of k) BY.set(c, a as Act);
const PAD: [number, Act][] = [[0, 'brakeHand'], [1, 'horn'], [2, 'talk'], [3, 'use'], [4, 'down'], [5, 'up'], [8, 'map'], [9, 'pause'], [10, 'horn'], [11, 'camera'], [12, 'lights'], [13, 'recover'], [14, 'left'], [15, 'right']];
export class Input {
  held = new Set<Act>(); private hits = new Set<Act>(); mx = 0; my = 0; wheel = 0; steer = 0; throttle = 0; brake = 0; moveX = 0; moveZ = 0; pad = false; touch = { on: false, x: 0, y: 0, gas: 0, brake: 0, hand: false, run: false }; private padHeld = new Set<number>(); enabled = false; locked = false; sens = 1; invert = false; drag = false; lookIdle = 9;
  constructor(el: HTMLElement) {
    addEventListener('keydown', (e) => { const a = BY.get(e.code); if ((e.target as HTMLElement)?.tagName === 'INPUT') return; if (a === undefined) return; if (this.enabled || a === 'pause' || a === 'map' || a === 'spawn') { if (!e.repeat) this.hits.add(a); if (this.enabled) e.preventDefault(); } this.held.add(a); });
    addEventListener('keyup', (e) => { const a = BY.get(e.code); if (a) this.held.delete(a); }); addEventListener('blur', () => { this.held.clear(); });
    el.addEventListener('mousedown', () => { if (!this.enabled) return; this.drag = true; try { const p: any = el.requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* not allowed here: drag to look instead */ } }); addEventListener('mouseup', () => { this.drag = false; }); document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; });
    addEventListener('mousemove', (e) => { if (this.enabled && (this.locked || this.drag)) { this.mx += e.movementX; this.my += e.movementY; this.lookIdle = 0; } }); el.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    let id = -1, px = 0, py = 0; el.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; id = t.identifier; px = t.clientX; py = t.clientY; this.touch.on = true; }, { passive: true }); el.addEventListener('touchmove', (e) => { for (const t of Array.from(e.changedTouches)) if (t.identifier === id) { this.mx += (t.clientX - px) * 1.6; this.my += (t.clientY - py) * 1.6; px = t.clientX; py = t.clientY; this.lookIdle = 0; } e.preventDefault(); }, { passive: false });
  }
  release() { if (document.pointerLockElement) document.exitPointerLock(); }
  hit(a: Act) { return this.hits.has(a); }
  press(a: Act) { this.hits.add(a); }
  end() { this.hits.clear(); this.mx = this.my = this.wheel = 0; }
  update(dt: number) {
    this.lookIdle += dt; const H = (a: Act) => this.held.has(a) ? 1 : 0; let st = H('sr') - H('sl'), th = H('fwd'), br = H('back'), mx = st, mz = th - br; const r = (v: number, t: number, up: number, dn: number) => v + Math.max(-dn * dt, Math.min(up * dt, t - v)); let analog = false; const g = Array.from(navigator.getGamepads?.() || []).find(Boolean); this.pad = !!g;
    if (g) { const dz = (v: number) => Math.abs(v) < .1 ? 0 : (v - Math.sign(v) * .1) / .9, ax = dz(g.axes[0]), ay = dz(g.axes[1]), rx = dz(g.axes[2] || 0), ry = dz(g.axes[3] || 0); if (ax) { st = ax * Math.abs(ax) ** .5; mx = ax; analog = true; } if (ay) mz = -ay; const t = g.buttons[7]?.value || 0, b = g.buttons[6]?.value || 0; if (t > .02) { th = t; analog = true; } if (b > .02) { br = b; analog = true; } if (rx || ry) { this.mx += rx * dt * 900; this.my += ry * dt * 600; this.lookIdle = 0; } for (const [i, a] of PAD) { const d = g.buttons[i]?.pressed; if (d && !this.padHeld.has(i)) { this.hits.add(a); this.padHeld.add(i); this.held.add(a); } else if (!d && this.padHeld.has(i)) { this.padHeld.delete(i); this.held.delete(a); } } if (g.buttons[10]?.pressed) this.held.add('run'); }
    const T = this.touch; if (T.on) { if (T.x || T.y) { st = T.x; mx = T.x; mz = T.y; analog = true; } if (T.gas) th = T.gas; if (T.brake) br = T.brake; }
    this.steer = analog && st ? st : r(this.steer, st, 3.2, 5); this.throttle = analog ? th : r(this.throttle, th, 3.5, 7); this.brake = analog ? br : r(this.brake, br, 3.2, 8); const L = Math.hypot(mx, mz); this.moveX = L > 1 ? mx / L : mx; this.moveZ = L > 1 ? mz / L : mz; if (!this.enabled) { this.steer = this.throttle = this.brake = this.moveX = this.moveZ = 0; }
  }
  get hand() { return this.held.has('brakeHand') || this.touch.hand; }
  get running() { return this.held.has('run') || this.touch.run; }
}
