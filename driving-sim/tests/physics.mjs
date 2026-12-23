// Headless driving tests on a flat pad: no renderer, same physics code as the game.
import initJolt from 'jolt-physics/wasm-compat';
import { createJoltWorld } from '../src/physics/jolt-world.js';
import { Vehicle } from '../src/physics/vehicle.ts';
import { SPECS } from '../src/vehicles/specs.ts';
const only = process.argv.slice(2), J = await initJolt(), dt = 1 / 60, out = [], env = { surfaceAt: () => 'asphalt', heightAt: () => 0, wetness: 0 };
const run = (id, fn, surf) => { const w = createJoltWorld(J); w.createStaticBox({ x: 0, y: -1, z: 0, hx: 4000, hy: 1, hz: 4000, friction: 1 }); const c = new Vehicle(w, SPECS[id], { x: 0, y: 0, z: 0 }, 0); c.engineOn = true; const e = surf ? { ...env, surfaceAt: () => surf } : env, step = (i) => { c.update(dt, { throttle: 0, brake: 0, steer: 0, handbrake: false, ...i }, e); w.jolt.Step(dt, 1); }; for (let i = 0; i < 120; i++) step({}); const r = fn(c, step); c.dispose(); J.destroy(w.jolt); return r; };
for (const id of only.length ? only : Object.keys(SPECS)) {
  const s = SPECS[id], r = { id };
  Object.assign(r, run(id, (c) => ({ restErr_mm: Math.round((c.pos.y - s.comHeight) * 1000), wheels: c.contact.slice(0, c.wheels.length).filter(Boolean).length })));
  Object.assign(r, run(id, (c, step) => { let t = 0, t100 = null, t60 = null, v = 0, gears = []; while (t < 75) { step({ throttle: 1 }); t += dt; if (!t60 && c.kmh >= 60) t60 = t; if (!t100 && c.kmh >= 100) t100 = t; if (gears.at(-1) !== c.gear) gears.push(c.gear); v = Math.max(v, c.kmh); } return { t60: t60?.toFixed(1), t100: t100?.toFixed(1), vmax: v.toFixed(0), gears: gears.join(''), drift: c.pos.x.toFixed(1) }; }));
  const top = Math.min(100, r.vmax * .8);
  Object.assign(r, run(id, (c, step) => { let t = 0; while (c.kmh < top && t < 70) { step({ throttle: 1 }); t += dt; } const z0 = c.pos.z; let n = 0; while (c.kmh > 1 && n++ < 900) step({ brake: 1 }); return { brakeFrom: top.toFixed(0), brake_m: (c.pos.z - z0).toFixed(1) }; }));
  Object.assign(r, run(id, (c, step) => { let best = 0, roll = 0; const q = c.quat; for (let v = 0; v < 60 * 28; v++) { const T = Math.min(60, r.vmax * .7) / 3.6 * Math.min(1, v / 900); step({ throttle: c.fwd < T ? .7 : 0, steer: .45 }); if (v > 900) { const w = c.ang.y * c.fwd / 9.81; best = Math.max(best, Math.abs(w)); } roll = Math.max(roll, Math.abs(Math.asin(2 * (q.x * q.y + q.w * q.z))) * 57.3); } return { lat_g: best.toFixed(2), roll_deg: roll.toFixed(1) }; }));
  Object.assign(r, run(id, (c, step) => { for (let i = 0; i < 600; i++) step({ throttle: 1 }); return { sand10s: c.kmh.toFixed(0) }; }, 'sand'));
  Object.assign(r, run(id, (c, step) => { for (let i = 0; i < 200; i++) step({ brake: 1 }); return { rev: c.fwd.toFixed(1), sel: c.selector }; }));
  out.push(r);
}
console.table(out); process.exit(0);
