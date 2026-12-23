// How a surface feels: acceleration, turn-in, slide and recovery, with the same on/off arrows a phone player has.
//   node tests/handling.mjs sand pajero corolla
import initJolt from 'jolt-physics/wasm-compat';
import { createJoltWorld } from '../src/physics/jolt-world.js';
import { Vehicle } from '../src/physics/vehicle.ts';
import { SPECS } from '../src/vehicles/specs.ts';
const J = await initJolt(), dt = 1 / 60, [surf = 'sand', ...ids] = process.argv.slice(2);
const rig = (id, bump) => { const w = createJoltWorld(J); w.createStaticBox({ x: 0, y: -1, z: 0, hx: 3000, hy: 1, hz: 3000, friction: 1 }); const c = new Vehicle(w, SPECS[id], { x: 0, y: 0, z: 0 }, 0); c.engineOn = true; if (bump) c.hit(bump, { x: 0, y: 0, z: -bump }); let s = 0; const env = { surfaceAt: () => surf, heightAt: () => 0, wetness: 0 };
  const step = (i, n = 1) => { for (let k = 0; k < n; k++) { const t = i.steer || 0; s += Math.max(-5 * dt, Math.min((t ? 3.2 : 5) * dt, t - s)); if (t < 0) s = Math.max(t, s); c.update(dt, { throttle: 0, brake: 0, handbrake: false, help: !process.env.NOHELP, ...i, steer: s }, env); w.jolt.Step(dt, 1); } }; step({}, 60); return { c, step, end: () => { c.dispose(); J.destroy(w.jolt); } }; };
const beta = (c) => { const v = c.vel, y = c.yaw; return Math.abs(Math.atan2(v.x * Math.cos(y) - v.z * Math.sin(y), v.x * Math.sin(y) + v.z * Math.cos(y))) * 57.3; };
console.log(`${surf}: id, seconds to 40 km/h, km/h after 12 s | at 40 km/h, full arrow 1.5 s: heading change, sideways g, slide angle, seconds to run straight again | gas + full arrow from rest 5 s: worst slide | brake from 40 (m) | left drift after a 7 m/s head-on knock`);
for (const id of ids.length ? ids : ['pajero', 'corolla', 'hiace', 'lc70']) {
  let r = rig(id), t = 0, t40 = 0; while (t < 12) { r.step({ throttle: 1 }); t += dt; if (!t40 && r.c.kmh > 40) t40 = t; } const v12 = r.c.kmh; r.end();
  r = rig(id); let n = 0; while (r.c.kmh < 40 && n++ < 1200) r.step({ throttle: 1 }); const y0 = r.c.yaw; let lat = 0, b = 0, rec = 0; for (let i = 0; i < 90; i++) { r.step({ throttle: .35, steer: 1 }); lat = Math.max(lat, Math.abs(r.c.ang.y * r.c.fwd) / 9.81); b = Math.max(b, beta(r.c)); } const dy = Math.abs(r.c.yaw - y0) * 57.3; while (Math.abs(r.c.ang.y) > .04 && rec < 6) { r.step({ throttle: .35 }); rec += dt; b = Math.max(b, beta(r.c)); } r.end();
  r = rig(id); let w = 0; for (let i = 0; i < 300; i++) { r.step({ throttle: 1, steer: 1 }); if (r.c.speed > 2) w = Math.max(w, beta(r.c)); } r.end();
  r = rig(id); n = 0; while (r.c.kmh < 40 && n++ < 1200) r.step({ throttle: 1 }); const z = r.c.pos.z; n = 0; while (r.c.kmh > 1 && n++ < 600) r.step({ brake: 1 }); const bd = r.c.pos.z - z; r.end();
  r = rig(id, 7); for (let i = 0; i < 480; i++) r.step({ throttle: i < 300 ? 1 : .4 }); const L = r.c.pos.x; r.end();
  console.log(id.padEnd(9), t40.toFixed(1), v12.toFixed(0).padStart(4), '|', dy.toFixed(0).padStart(3) + '°', lat.toFixed(2) + 'g', b.toFixed(0) + '°', rec.toFixed(1) + 's', '|', w.toFixed(0) + '°', '|', bd.toFixed(1), '|', L.toFixed(1) + ' m left');
}
