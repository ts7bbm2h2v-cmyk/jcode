// Hands off the wheel on a flat pad: how far does each vehicle wander in 200 m, and which way?
// Vehicles face +z, so +x is the driver's left.
import initJolt from 'jolt-physics/wasm-compat';
import { createJoltWorld } from '../src/physics/jolt-world.js';
import { Vehicle } from '../src/physics/vehicle.ts';
import { SPECS } from '../src/vehicles/specs.ts';
const J = await initJolt(), dt = 1 / 60, ids = process.argv.slice(2).filter((a) => SPECS[a]);
let bad = 0; for (const id of ids.length ? ids : Object.keys(SPECS)) { const row = [id.padEnd(10)];
  for (const surf of ['asphalt', 'sand']) for (const yaw of [0, 2.2]) { const w = createJoltWorld(J); w.createStaticBox({ x: 0, y: -1, z: 0, hx: 3000, hy: 1, hz: 3000, friction: 1 }); const c = new Vehicle(w, SPECS[id], { x: 0, y: 0, z: 0 }, yaw); c.engineOn = true; const env = { surfaceAt: () => surf, heightAt: () => 0, wetness: 0 };
    for (let i = 0; i < 60 * 14; i++) { c.update(dt, { throttle: i < 90 ? 0 : i < 600 ? 1 : .35, brake: 0, steer: 0, handbrake: false }, env); w.jolt.Step(dt, 1); } const side = c.pos.x * Math.cos(yaw) - c.pos.z * Math.sin(yaw), run = c.pos.x * Math.sin(yaw) + c.pos.z * Math.cos(yaw), turn = Math.atan2(Math.sin(c.yaw - yaw), Math.cos(c.yaw - yaw)) * 57.3; if (Math.abs(side) > 1) bad++; row.push(`${surf}@${yaw}: ${side >= 0 ? 'L' : 'R'}${Math.abs(side).toFixed(2)} m in ${run.toFixed(0)} (${turn.toFixed(2)}°)`.padEnd(38)); c.dispose(); J.destroy(w.jolt); }
  console.log(row.join(' ')); }
console.log(bad ? `FAIL ${bad} runs wandered over 1 m` : 'ok   every vehicle holds a straight line');
