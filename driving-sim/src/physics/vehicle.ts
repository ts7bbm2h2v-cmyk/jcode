// A road vehicle on Jolt's VehicleConstraint. Started from the jolt-driving skill's kit, retuned for
// realism: real gear ratios and torque curve with our own gearbox, torque-converter launch, engine
// braking, air drag, rolling resistance, load-aware tyre curves per surface, ABS, selectable 4WD.
// Convention: +Z forward, +Y up, steer +1 = right. Wheel order FL, FR, RL, RR (or F, RL, RR).
import * as THREE from 'three/webgpu';
import type { VehicleSpec } from '../vehicles/specs.ts';

export const SURFACES: Record<string, { mu: number; lat: number; roll: number; wet: number }> = {
  asphalt: { mu: 1, lat: 1, roll: .013, wet: 1 }, oldAsphalt: { mu: .95, lat: .94, roll: .016, wet: 1 },
  // Khartoum's verges and open lots are packed sand over silt, not dunes: they grip well once rolling and only drag a little.
  dirt: { mu: .84, lat: .84, roll: .020, wet: .7 }, sand: { mu: .76, lat: .78, roll: .030, wet: .3 }, paving: { mu: .9, lat: .88, roll: .016, wet: 1 },
};
export interface DriveInput { throttle: number; brake: number; steer: number; handbrake: boolean; /** Steering help: keep the front tyres near their best angle and catch slides. */ help?: boolean; }
export interface DriveEnv { surfaceAt(x: number, z: number): string; heightAt(x: number, z: number): number; wetness: number; }
export type DriveMode = '2H' | '4H' | '4HLc' | '4LLc';
// Jolt applies anti-roll bar stiffness per step, not per second: a value in N/m must be divided by 60.
const G = 9.81, REST = .16;                         // REST: how far a wheel droops below its static position when unloaded

export class Vehicle {
  spec: VehicleSpec; world: any; Jolt: any; body: any; id: any; constraint: any; ctl: any; listener: any; tester: any;
  wheels: { x: number; z: number; steer: boolean; hb: boolean; rest: number }[]; mode: DriveMode = '2H';
  gear = 1; selector: 'P' | 'R' | 'N' | 'D' = 'P'; manual = false; rpm = 0; engineOn = false; fwd = 0; speed = 0; airborne = false; fuel = 1; temp = 40; throttle = 0; braking = false;
  slip = [0, 0, 0, 0]; slipLat = [0, 0, 0, 0]; contact = [false, false, false, false]; surf = ['asphalt', 'asphalt', 'asphalt', 'asphalt']; compress = [0, 0, 0, 0]; compressV = [0, 0, 0, 0];
  accel = new THREE.Vector3(); steer = 0; steerAngle = 0; damage = { engine: 0, steer: 0, front: 0, rear: 0, left: 0, right: 0, tyres: [0, 0, 0, 0] };
  onImpact: ((dv: number, local: THREE.Vector3) => void) | null = null; odo = 0; fuelUse = 0;
  pos = new THREE.Vector3(); quat = new THREE.Quaternion(); vel = new THREE.Vector3(); ang = new THREE.Vector3();
  ease = 1; load = [0, 0, 0, 0]; use = [0, 0, 0, 0]; private shiftT = 0; private shiftTo = 0; private abs = [1, 1, 1, 1]; private brakeT = [0, 0, 0, 0]; private key: string[] = []; private spin: number[]; private susp: number[]; private prev: any; private imp: any; private lastV = new THREE.Vector3(); private settle = 30;
  private ang2 = new THREE.Vector3(); private v = new THREE.Vector3(); private q = new THREE.Quaternion(); private revHold = 0; hub: number;

  constructor(world: any, spec: VehicleSpec, at: { x: number; y: number; z: number }, yaw: number) {
    this.world = world; this.spec = spec; const J = this.Jolt = world.Jolt, s = spec;
    // Local origin = the centre of mass projected so that the tyres touch y = -comHeight at rest.
    const zf = s.wheelbase * (1 - s.comFront), zr = -s.wheelbase * s.comFront; this.hub = s.tyreR - s.comHeight;
    this.wheels = s.three ? [{ x: 0, z: zf, steer: true, hb: false, rest: 0 }, { x: s.trackR / 2, z: zr, steer: false, hb: true, rest: 0 }, { x: -s.trackR / 2, z: zr, steer: false, hb: true, rest: 0 }]
      : [{ x: s.trackF / 2, z: zf, steer: true, hb: false, rest: 0 }, { x: -s.trackF / 2, z: zf, steer: true, hb: false, rest: 0 }, { x: s.trackR / 2, z: zr, steer: false, hb: true, rest: 0 }, { x: -s.trackR / 2, z: zr, steer: false, hb: true, rest: 0 }];
    const n = this.wheels.length; this.spin = Array(n).fill(0); this.susp = Array(n).fill(REST);
    const nose = zf + s.frontOverhang, tail = nose - s.length, bot = s.clearance + .08 - s.comHeight, top = s.height - s.comHeight, belt = bot + (top - bot) * .52, hw = s.width / 2 - .03;
    const I = J.Quat.prototype.sIdentity(), cs = new J.StaticCompoundShapeSettings(); const V = (a: number, b: number, c: number) => new J.Vec3(a, b, c);
    cs.AddShape(V(0, (bot + belt) / 2, (nose + tail) / 2), I, new J.BoxShapeSettings(V(hw, (belt - bot) / 2, s.length / 2 - .04), .04), 0);
    const cab0 = nose - (s.length > 4.6 ? 1.5 : 1.0) * (s.frontOverhang > .9 && s.height > 1.8 ? .35 : 1), cab1 = tail + (s.kind === 'pickup' ? 1.7 : .25);
    cs.AddShape(V(0, (belt + top) / 2, (cab0 + cab1) / 2), I, new J.BoxShapeSettings(V(hw - .12, (top - belt) / 2, (cab0 - cab1) / 2), .04), 0);
    // cancel the shape's own centre of mass: the spec says where the mass sits
    const raw = cs.Create().Get(); const c = raw.GetCenterOfMass(); const shape = new J.OffsetCenterOfMassShapeSettings(V(-c.GetX(), -c.GetY(), -c.GetZ()), cs).Create().Get();
    this.body = world.createDynamicShape(shape, { position: { x: at.x, y: at.y + s.comHeight + .06, z: at.z }, rotation: { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, mass: s.mass, friction: .35, restitution: .12, angularDamping: .02, allowSleeping: false, activate: true });
    this.id = this.body.GetID(); this.body.GetMotionProperties().SetLinearDamping(0);
    this.imp = new J.Vec3(0, 0, 0); this.makeConstraint(); this.read(); this.prev = { p: this.pos.clone(), q: this.quat.clone(), spin: [...this.spin], susp: [...this.susp], steer: 0 };
  }

  private drive(): [number, number][] {              // [axle (0 front, 1 rear), torque share]
    const s = this.spec; if (s.drive === 'fwd') return [[0, 1]]; if (s.drive === 'rwd' || this.mode === '2H') return [[1, 1]];
    return this.mode === '4H' ? [[0, .33], [1, .67]] : [[0, .5], [1, .5]];
  }
  private makeConstraint() {
    const J = this.Jolt, s = this.spec, vs = new J.VehicleConstraintSettings(); vs.mMaxPitchRollAngle = Math.PI; vs.mWheels.clear();
    this.wheels.forEach((w, i) => {
      const front = w.z > 0, ws = new J.WheelSettingsWV(), [hz, zeta] = front ? s.suspF : s.suspR, len = .32;
      // static spring compression for the chosen ride frequency: d = g / (2 pi f)^2
      const d = G / (2 * Math.PI * hz) ** 2; w.rest = Math.min(d, s.travel * .62) ;
      ws.mPosition = new J.Vec3(w.x, this.hub + len, w.z); ws.mSuspensionDirection = new J.Vec3(0, -1, 0); ws.mSteeringAxis = new J.Vec3(0, 1, 0); ws.mWheelUp = new J.Vec3(0, 1, 0); ws.mWheelForward = new J.Vec3(0, 0, 1);
      ws.mRadius = s.tyreR; ws.mWidth = s.tyreW; ws.mSuspensionMinLength = len - (s.travel - w.rest); ws.mSuspensionMaxLength = len + w.rest; ws.mSuspensionPreloadLength = Math.max(0, d - w.rest);
      // explicit stiffness: frequency mode sizes the spring from an effective mass that includes roll inertia
      const load = s.mass * (front ? s.comFront : 1 - s.comFront) / (s.three && front ? 1 : 2), k = load * (2 * Math.PI * hz) ** 2; ws.mSuspensionSpring.mMode = J.ESpringMode_StiffnessAndDamping; ws.mSuspensionSpring.mStiffness = k; ws.mSuspensionSpring.mDamping = 2 * zeta * Math.sqrt(k * load); ws.mInertia = Math.max(.55 * (s.tyreR * 55), s.dual ? load * (front ? .035 : .045) : 0) * s.tyreR * s.tyreR; ws.mAngularDamping = .08;
      ws.mMaxSteerAngle = w.steer ? s.steerLock * Math.PI / 180 : 0;
      const total = s.mass * G * s.brakeG * s.tyreR, bf = Math.min(.72, s.comFront + .5 * s.comHeight / s.wheelbase + .04); this.brakeT[i] = ws.mMaxBrakeTorque = s.three ? total * (front ? .42 : .29) : total / 2 * (front ? bf : 1 - bf); ws.mMaxHandBrakeTorque = w.hb ? total * .42 : 0;
      vs.mWheels.push_back(ws);
    });
    const c = new J.WheeledVehicleControllerSettings(), e = c.mEngine; e.mMaxTorque = s.torque * s.efficiency; e.mMinRPM = s.idle; e.mMaxRPM = s.redline; e.mInertia = s.torque * (s.diesel ? .0008 : .0007); e.mAngularDamping = .25;
    e.mNormalizedTorque.Clear(); for (const [r, t] of s.curve) e.mNormalizedTorque.AddPoint(r / s.redline, t);
    const t = c.mTransmission; t.mMode = J.ETransmissionMode_Manual; t.mGearRatios.clear(); for (const g of s.gears) t.mGearRatios.push_back(g); t.mReverseGearRatios.clear(); t.mReverseGearRatios.push_back(-s.reverse); t.mClutchStrength = s.torque * .16;
    c.mDifferentials.clear(); for (let k = 0; k < 2; k++) { const d = new J.VehicleDifferentialSettings(), a = s.three ? (k ? [1, 2] : [0, -1]) : (k ? [2, 3] : [0, 1]); d.mLeftWheel = a[0]; d.mRightWheel = a[1]; d.mDifferentialRatio = s.final; d.mLimitedSlipRatio = 1.6; d.mEngineTorqueRatio = 0; c.mDifferentials.push_back(d); }
    c.mDifferentialLimitedSlipRatio = 1.6; vs.mController = c; vs.mAntiRollBars.clear();
    if (!s.three && s.barF) { const b = new J.VehicleAntiRollBar(); b.mLeftWheel = 0; b.mRightWheel = 1; b.mStiffness = s.barF / 60; vs.mAntiRollBars.push_back(b); }
    if (s.barR) { const b = new J.VehicleAntiRollBar(); b.mLeftWheel = s.three ? 1 : 2; b.mRightWheel = s.three ? 2 : 3; b.mStiffness = s.barR / 60; vs.mAntiRollBars.push_back(b); }
    this.constraint = new J.VehicleConstraint(this.body, vs); this.tester = new J.VehicleCollisionTesterCastSphere(this.world.layers.MOVING, s.tyreR * .55); this.constraint.SetVehicleCollisionTester(this.tester);
    this.world.physicsSystem.AddConstraint(this.constraint); this.listener = new J.VehicleConstraintStepListener(this.constraint); this.world.physicsSystem.AddStepListener(this.listener);
    this.ctl = J.castObject(this.constraint.GetController(), J.WheeledVehicleController); this.applyMode();
  }
  setMode(m: DriveMode) { if (this.spec.drive !== '4wd') return false; if (m === '4LLc' !== (this.mode === '4LLc') && Math.abs(this.fwd) > 1.5) return false; this.mode = m; this.applyMode(); return true; }
  private applyMode() {
    const d = this.ctl.GetDifferentials(), share = [0, 0]; for (const [a, t] of this.drive()) share[a] = t;
    const ratio = this.spec.final * (this.mode === '4LLc' ? this.spec.lowRange || 1 : 1);
    for (let k = 0; k < 2; k++) { const x = d.at(k); x.mEngineTorqueRatio = share[k]; x.mDifferentialRatio = ratio; x.mLimitedSlipRatio = 1.6; }
    this.ctl.SetDifferentialLimitedSlipRatio(this.mode === '4HLc' || this.mode === '4LLc' ? 1.02 : this.mode === '4H' ? 1.35 : 3.4e38);
  }
  private read() { const p = this.body.GetPosition(), q = this.body.GetRotation(); this.pos.set(p.GetX(), p.GetY(), p.GetZ()); this.quat.set(q.GetX(), q.GetY(), q.GetZ(), q.GetW()); }
  private push(x: number, y: number, z: number) { this.imp.Set(x, y, z); this.world.bodyInterface.AddImpulse(this.id, this.imp); }
  private tyre(i: number, name: string, wet: number, load: number, hb: boolean, use = 0) {
    const f = SURFACES[name] || SURFACES.asphalt, s = this.spec, wq = Math.round(wet * f.wet * 4) / 4, lq = Math.round(Math.min(2.2, load) * 5) / 5, flat = this.damage.tyres[i] > .8, uq = Math.round(use * 8) / 8, key = name + wq + '|' + lq + hb + flat + uq; if (this.key[i] === key) return; this.key[i] = key;
    const J = this.Jolt, w = J.castObject(this.constraint.GetWheel(i).GetSettings(), J.WheelSettingsWV);
    // grip falls as load rises (tyre load sensitivity): this is what makes weight transfer cost grip
    const ls = 1 - .13 * (lq - 1), loose = name === 'sand' || name === 'dirt', mu = s.grip * f.mu * ls * (1 - .3 * wq) * (flat ? .6 : 1), ml = s.gripLat * f.lat * ls * (1 - .3 * wq) * (flat ? .55 : 1) * (hb ? .72 : 1) * Math.max(.6, Math.sqrt(1 - .7 * uq * uq)) * (this.wheels[i].z > 0 ? .95 : 1), sq = (v: number) => v * v; // Jolt takes sqrt(tyre * ground)
    const A = w.mLongitudinalFriction, B = w.mLateralFriction; A.Clear(); B.Clear();
    for (const [x, y] of loose ? [[0, 0], [.05, .62], [.14, .95], [.35, 1], [1, .97]] : [[0, 0], [.04, .72], [.1, 1], [.22, .93], [1, .78]]) A.AddPoint(x, sq(y * mu));
    for (const [x, y] of loose ? [[0, 0], [2.5, .46], [6, .84], [11, 1], [24, .97], [90, .84]] : [[0, 0], [2, .46], [5, .86], [8.5, 1], [16, .93], [40, .76], [90, .7]]) B.AddPoint(x, sq(y * ml));
  }
  private gearbox(dt: number, th: number) {
    const s = this.spec, t = this.ctl.GetTransmission(), e = this.ctl.GetEngine(), v = Math.abs(this.fwd), low = this.mode === '4LLc' ? s.lowRange || 1 : 1;
    const rpmIn = (g: number) => v / s.tyreR * 9.549 * s.final * low * s.gears[g - 1];
    if (this.shiftT > 0) { this.shiftT -= dt; if (this.shiftT <= s.shiftTime * .4 && this.shiftTo) { this.gear = this.shiftTo; this.shiftTo = 0; } }
    else if (this.selector === 'D' && !this.manual && this.engineOn) {
      const up = s.idle + (s.shiftUp - s.idle) * (.42 + .58 * Math.max(0, th * 1.25 - .25)), r = rpmIn(this.gear);
      if (this.gear < s.gears.length && r > up) this.shift(1); else if (this.gear > 1 && r < up * .72 && rpmIn(this.gear - 1) < up * .93) this.shift(-1);
    }
    const g = this.selector === 'D' ? this.gear : this.selector === 'R' ? -1 : 0, cut = this.shiftT > 0; t.Set(this.engineOn && !(this.braking && this.speed < (s.kind && !s.auto ? 7 : 1.8)) ? g : 0, cut ? (s.auto ? .35 : 0) : 1);
    // torque converter (or a slipped clutch) multiplies torque until the driven side catches up
    const r1 = g ? v / s.tyreR * 9.549 * s.final * low * (g > 0 ? s.gears[g - 1] : s.reverse) : 0, stall = s.idle + (s.redline - s.idle) * .34, conv = s.auto ? THREE.MathUtils.lerp(2.15, 1, Math.min(1, r1 / (stall * .9))) : THREE.MathUtils.lerp(1.25, 1, Math.min(1, r1 / (s.idle * 1.6)));
    e.mMaxTorque = s.torque * s.efficiency * conv * (cut ? (s.auto ? .7 : .1) : 1) * (1 - .75 * this.damage.engine); this.rpm = this.engineOn ? Math.max(e.GetCurrentRPM(), th > .05 && r1 < stall ? THREE.MathUtils.lerp(s.idle, stall, th) * (s.auto ? 1 : .8) : 0) : Math.max(0, this.rpm - 2200 * dt);
  }
  shift(d: number) { const g = this.gear + d; if (g < 1 || g > this.spec.gears.length || this.shiftT > 0) return; this.shiftTo = g; this.shiftT = this.spec.shiftTime; }

  /** Once per fixed step, before the world steps. */
  update(dt: number, inp: DriveInput, env: DriveEnv) {
    const s = this.spec, m = s.mass; this.read(); const P = this.prev; P.p.copy(this.pos); P.q.copy(this.quat); P.steer = this.steerAngle; this.spin.forEach((v, i) => { P.spin[i] = v; P.susp[i] = this.susp[i]; });
    const lv = this.body.GetLinearVelocity(), av = this.body.GetAngularVelocity(); this.vel.set(lv.GetX(), lv.GetY(), lv.GetZ()); this.ang.set(av.GetX(), av.GetY(), av.GetZ());
    const dv = this.v.subVectors(this.vel, this.lastV); this.q.copy(this.quat).invert(); dv.applyQuaternion(this.q); this.accel.lerp(this.v.clone().divideScalar(dt), .12);
    if (this.settle > 0) this.settle--; else { const h = Math.hypot(dv.x, dv.z), lim = 1.0; if (h > lim || dv.y > 2.6 || dv.y < -1.2) this.hit(Math.max(h, Math.abs(dv.y) * .7), dv.clone()); }
    this.lastV.copy(this.vel); const f = this.v.set(0, 0, 1).applyQuaternion(this.quat); this.fwd = this.vel.dot(f); this.speed = Math.hypot(this.vel.x, this.vel.z); this.odo += Math.abs(this.fwd) * dt;
    // Steering: hand speed limit, less lock at speed. Bent steering turns slower but never pulls to one side.
    const lockAt = 1 / (1 + (this.speed / 17) ** 2 * .9), lock = s.steerLock * Math.PI / 180; let target = THREE.MathUtils.clamp(inp.steer * Math.max(lockAt, .09), -1, 1);
    // Steering help. The front axle travels at angle b to the car; a tyre bites best a few degrees either side of that.
    // Past it the wheel only ploughs, and in a slide the same limit turns the wheels into the skid by itself.
    if (inp.help && this.fwd > 3 && !this.airborne) { const l = this.q.copy(this.quat).invert() && this.ang2.copy(this.vel).applyQuaternion(this.q), b = -Math.atan2(l.x + this.ang.y * this.wheels[0].z, Math.max(1, l.z)), a = (this.surf[0] === 'sand' || this.surf[0] === 'dirt' ? .19 : .14) + .10 * Math.max(0, 1 - this.fwd / 9), k = Math.min(1, (this.fwd - 3) / 3), tip = Math.atan(s.wheelbase * (s.three ? .5 : .8) * G * s.trackR / 2 / s.comHeight / Math.max(1, this.fwd * this.fwd)), t = THREE.MathUtils.clamp(THREE.MathUtils.clamp(target * lock, -tip, tip), b - a, b + a) / lock; target = THREE.MathUtils.clamp(target + (t - target) * k, -1, 1); }
    // Tail stepping out under power: do what a driver's right foot does and ease off until it grips again.
    if (inp.help && this.fwd > 2.5) { const l = this.ang2.copy(this.vel).applyQuaternion(this.q.copy(this.quat).invert()), r = Math.abs(Math.atan2(l.x + this.ang.y * this.wheels[this.wheels.length - 1].z, Math.max(1, l.z))) - (this.surf[2] === 'sand' || this.surf[2] === 'dirt' ? .13 : .09); this.ease += ((r > 0 ? Math.max(.1, 1 - r * 9) : 1) - this.ease) * (r > 0 ? .35 : .06); } else this.ease = 1;
    const rate = (this.speed < 4 ? 1.9 : 2.6) * (Math.sign(target - this.steer) !== Math.sign(this.steer) ? 1.7 : 1) * (1 - .45 * Math.abs(this.damage.steer)) * dt; this.steer += THREE.MathUtils.clamp(target - this.steer, -rate, rate); this.steerAngle = this.steer * s.steerLock * Math.PI / 180;
    // pedals: the brake reverses once stopped, the accelerator goes back to drive
    let th = inp.throttle * this.ease, br = inp.brake; if (this.engineOn && !this.manual) {
      if (this.selector === 'P' && (th > .05 || br > .05)) this.selector = 'D';
      if (this.selector === 'D' && br > .1 && this.fwd < .25) { this.revHold += dt; if (this.revHold > .32) { this.selector = 'R'; this.gear = 1; } } else if (this.selector === 'R' && th > .1 && this.fwd > -.25) { this.revHold += dt; if (this.revHold > .18) this.selector = 'D'; } else this.revHold = 0;
    }
    if (this.selector === 'R' && !this.manual) [th, br] = [br, th]; if (this.manual && this.selector === 'P') this.selector = 'D';
    if (!this.engineOn || this.selector === 'P' || this.selector === 'N' || this.fuel <= 0) { this.throttle = this.engineOn ? th : 0; th = 0; } else this.throttle = th;
    this.braking = br > .05; const idle = th < .02 && br < .02; let load = 0, grounded = 0, roll = 0;
    for (let i = 0; i < this.wheels.length; i++) {
      const w = this.wheels[i], jw = this.Jolt.castObject(this.constraint.GetWheel(i), this.Jolt.WheelWV), o = this.susp[i], L = jw.GetSuspensionLength(); this.susp[i] = L; this.compressV[i] = (o - L) / dt; this.compress[i] = (.32 - L) / s.travel; this.contact[i] = jw.HasContact();
      this.v.set(w.x, 0, w.z).applyQuaternion(this.quat); const nm = env.surfaceAt(this.pos.x + this.v.x, this.pos.z + this.v.z); this.surf[i] = nm; const N = this.contact[i] ? jw.GetSuspensionLambda() / dt : 0; this.load[i] += (N - this.load[i]) * .5; load += N; if (this.contact[i]) { grounded++; roll += SURFACES[nm].roll; }
      this.slip[i] = this.contact[i] ? jw.mLongitudinalSlip : 0; this.slipLat[i] = this.contact[i] ? jw.mLateralSlip : 0; // A tyre shares its grip between pulling and turning; the solver treats them separately, so take the pull off the cornering grip.
      const u = N > 50 ? Math.min(1, Math.abs(jw.GetLongitudinalLambda()) / dt / (N * s.grip * SURFACES[nm].mu)) : 0; this.use[i] += (u - this.use[i]) * .25; this.tyre(i, nm, env.wetness, N / (m * G / this.wheels.length), inp.handbrake && w.hb, this.use[i]);
      const wv = jw.GetAngularVelocity(); this.spin[i] += (inp.handbrake && w.hb ? 0 : wv) * dt;
    }
    this.airborne = grounded === 0; this.gearbox(dt, th);
    // ABS holds each wheel just under what its tyre can carry. (Reacting to slip oscillates: at 60 Hz a
    // braked wheel can lose a third of its speed in one step.)
    if (s.abs) for (let i = 0; i < this.wheels.length; i++) {
      const f = SURFACES[this.surf[i]], cap = s.grip * f.mu * (1 - .13 * (Math.min(2.2, this.load[i] / (m * G / 4)) - 1)) * (1 - .3 * env.wetness * f.wet) * this.load[i] * s.tyreR * .97, n = br > .02 && this.speed > 1.5 ? Math.min(1, Math.max(.05, cap / (this.brakeT[i] * br))) : 1;
      if (Math.abs(n - this.abs[i]) > .004) { this.abs[i] = n; this.Jolt.castObject(this.constraint.GetWheel(i).GetSettings(), this.Jolt.WheelSettingsWV).mMaxBrakeTorque = this.brakeT[i] * n; }
    }
    const hold = this.selector === 'P' || (idle && this.speed < .35 && (this.selector !== 'D' || !s.auto || !this.engineOn)) ? 1 : 0;
    this.ctl.SetDriverInput(this.engineOn ? (this.selector === 'R' ? -th : th) : 0, this.steer, Math.max(br, hold), inp.handbrake || this.selector === 'P' ? 1 : 0);
    if (this.speed > .05) {
      const k = -.5 * 1.16 * s.cdA * this.speed * dt; this.push(this.vel.x * k, 0, this.vel.z * k);
      if (grounded) {
        let F = m * G * roll / this.wheels.length * (1 + this.speed / 110); const flat = this.damage.tyres.reduce((a, b) => a + (b > .8 ? 1 : 0), 0); F += flat * m * .35;
        if (th < .03 && this.engineOn && this.shiftT <= 0 && this.selector !== 'N' && this.speed > 1.2) F += s.torque * (s.diesel ? .16 : .13) * (.3 + .7 * this.rpm / s.redline) * (this.selector === 'R' ? s.reverse : s.gears[this.gear - 1]) * s.final / s.tyreR;
        const j = Math.min(Math.abs(this.fwd) * m, F * dt) * -Math.sign(this.fwd); this.v.set(0, 0, j).applyQuaternion(this.quat); this.push(this.v.x, 0, this.v.z);
      }
    }
    if (hold && grounded && this.speed < .3) { this.imp.Set(0, Math.min(0, this.vel.y), 0); this.world.bodyInterface.SetLinearVelocity(this.id, this.imp); }
    if (this.engineOn) { const kw = this.rpm / 9549 * s.torque * (.08 + .92 * this.throttle); this.fuelUse = kw * (s.diesel ? .24 : .31) / 3600 / (s.diesel ? .84 : .745); this.fuel = Math.max(0, this.fuel - this.fuelUse * dt / s.tank); this.temp += ((88 + 14 * this.damage.engine * 2) - this.temp) * dt * .012; if (this.fuel <= 0) this.engineOn = false; } else this.temp += (38 - this.temp) * dt * .001;
    if (this.pos.y < env.heightAt(this.pos.x, this.pos.z) - 2.5) this.reset(this.pos.x, this.pos.z, this.yaw, env.heightAt(this.pos.x, this.pos.z));
  }
  private hit(dv: number, local: THREE.Vector3) {
    this.lastHit = dv; const d = this.damage, a = Math.min(1, Math.max(0, dv - 1.2) / 11), z = Math.abs(local.z) > Math.abs(local.x);
    if (Math.max(Math.abs(local.x), Math.abs(local.z)) > .8) { if (z) { if (local.z < 0) { d.front = Math.min(1, d.front + a); d.engine = Math.min(1, d.engine + a * .45); } else d.rear = Math.min(1, d.rear + a); } else if (local.x < 0) d.left = Math.min(1, d.left + a); else d.right = Math.min(1, d.right + a); if (dv > 4) d.steer = THREE.MathUtils.clamp(d.steer + (local.x < 0 ? 1 : -1) * a, -1, 1); }
    this.onImpact?.(dv, local); if (dv > 9 && d.engine > .85) this.engineOn = false;
  }
  lastHit = 0;
  get yaw() { this.v.set(0, 0, 1).applyQuaternion(this.quat); return Math.atan2(this.v.x, this.v.z); }
  get absActive() { return this.abs.some((v) => v < .97); }
  get kmh() { return Math.abs(this.fwd) * 3.6; }
  pose(obj: THREE.Object3D, wheels: THREE.Object3D[], alpha: number) {
    const p = this.body.GetPosition(), q = this.body.GetRotation(), P = this.prev; obj.position.set(p.GetX(), p.GetY(), p.GetZ()).lerpVectors(P.p, obj.position, alpha); this.q.set(q.GetX(), q.GetY(), q.GetZ(), q.GetW()); obj.quaternion.slerpQuaternions(P.q, this.q, alpha);
    const L = (a: number, b: number) => a + (b - a) * alpha; for (let i = 0; i < wheels.length; i++) { const w = this.wheels[i]; wheels[i].position.set(w.x, this.hub + .32 - L(P.susp[i], this.susp[i]), w.z); wheels[i].rotation.set(0, w.steer ? -L(P.steer, this.steerAngle) : 0, 0); const s = wheels[i].children[0]; if (s) s.rotation.x = L(P.spin[i], this.spin[i]); }
  }
  reset(x: number, z: number, yaw: number, ground: number) {
    const J = this.Jolt, p = new J.RVec3(x, ground + this.spec.comHeight + .08, z), q = new J.Quat(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)); this.world.bodyInterface.SetPositionAndRotation(this.id, p, q, J.EActivation_Activate); this.imp.Set(0, 0, 0); this.world.bodyInterface.SetLinearVelocity(this.id, this.imp); this.world.bodyInterface.SetAngularVelocity(this.id, this.imp); J.destroy(p); J.destroy(q);
    this.read(); this.lastV.set(0, 0, 0); this.settle = 30; this.prev.p.copy(this.pos); this.prev.q.copy(this.quat);
  }
  repair() { this.damage = { engine: 0, steer: 0, front: 0, rear: 0, left: 0, right: 0, tyres: [0, 0, 0, 0] }; this.key = []; this.fuel = 1; }
  dispose() { const w = this.world.physicsSystem; w.RemoveStepListener(this.listener); w.RemoveConstraint(this.constraint); this.world.removeBody(this.body); this.Jolt.destroy(this.imp); }
}
