// Physical data per vehicle. SI units. Published figures where they were found; the rest are
// engineering estimates for that class of vehicle (see docs/VEHICLES.md for which is which).
export interface VehicleSpec {
  id: string; en: string; ar: string;
  mass: number; length: number; width: number; height: number; wheelbase: number; trackF: number; trackR: number;
  frontOverhang: number; comHeight: number; comFront: number;     // comFront: share of the weight on the front axle
  tyreR: number; tyreW: number; clearance: number;
  torque: number; curve: [number, number][]; idle: number; redline: number; shiftUp: number; diesel: boolean; cylinders: number;
  gears: number[]; reverse: number; final: number; auto: boolean; efficiency: number; shiftTime: number;
  drive: 'fwd' | 'rwd' | '4wd'; lowRange?: number;
  cdA: number; grip: number; gripLat: number; brakeG: number; abs: boolean;
  suspF: [number, number]; suspR: [number, number]; travel: number; barF: number; barR: number;  // [Hz, damping ratio]
  steerLock: number; steerRatio: number; tank: number; gaugeMax: number; rpmMax: number; three?: boolean;
}
const petrol: [number, number][] = [[0, .5], [900, .62], [1800, .82], [3000, .94], [4200, 1], [5200, .94], [6000, .82], [6600, .6]];
const diesel: [number, number][] = [[0, .4], [800, .55], [1400, .84], [2000, 1], [2600, .985], [3200, .9], [3800, .815], [4300, .55]];
const oldDiesel: [number, number][] = [[0, .5], [900, .8], [1600, .97], [2400, 1], [3200, .93], [4000, .8], [4500, .5]];

export const SPECS: Record<string, VehicleSpec> = {
  // Third-generation Pajero, 5-door, 3.2 DI-D 5AT: 121 kW, 373 Nm; 0-100 km/h 13.2 s and 170 km/h (auto-data.net), wheelbase 2.78 m
  pajero: { id: 'pajero', en: 'Mitsubishi Pajero 2006', ar: 'ميتسوبيشي باجيرو ٢٠٠٦', mass: 2230, length: 4.83, width: 1.875, height: 1.855, wheelbase: 2.78, trackF: 1.56, trackR: 1.56,
    frontOverhang: .80, comHeight: .72, comFront: .51, tyreR: .389, tyreW: .265, clearance: .235, torque: 373, curve: diesel, idle: 720, redline: 4300, shiftUp: 3850, diesel: true, cylinders: 4,
    gears: [3.789, 2.057, 1.421, 1, .731], reverse: 3.865, final: 3.917, auto: true, efficiency: .95, shiftTime: .34, drive: '4wd', lowRange: 1.9, cdA: 1.04, grip: .92, gripLat: .80, brakeG: .92, abs: true,
    suspF: [1.35, .42], suspR: [1.5, .42], travel: .21, barF: 9000, barR: 5000, steerLock: 33, steerRatio: 17, tank: 90, gaugeMax: 200, rpmMax: 6000 },
  corolla: { id: 'corolla', en: 'Toyota Corolla (2002–2007)', ar: 'تويوتا كورولا', mass: 1190, length: 4.53, width: 1.705, height: 1.47, wheelbase: 2.6, trackF: 1.48, trackR: 1.46,
    frontOverhang: .89, comHeight: .53, comFront: .6, tyreR: .306, tyreW: .185, clearance: .15, torque: 150, curve: petrol, idle: 750, redline: 6400, shiftUp: 6000, diesel: false, cylinders: 4,
    gears: [2.847, 1.552, 1, .7], reverse: 2.343, final: 4.052, auto: true, efficiency: .92, shiftTime: .34, drive: 'fwd', cdA: .62, grip: .9, gripLat: .86, brakeG: .9, abs: false,
    suspF: [1.35, .36], suspR: [1.5, .36], travel: .17, barF: 11000, barR: 5000, steerLock: 36, steerRatio: 16, tank: 50, gaugeMax: 220, rpmMax: 8000 },
  taxi: { id: 'taxi', en: 'Yellow taxi (1980s saloon, representative)', ar: 'تاكسي', mass: 1130, length: 4.36, width: 1.65, height: 1.4, wheelbase: 2.5, trackF: 1.38, trackR: 1.36,
    frontOverhang: .82, comHeight: .53, comFront: .55, tyreR: .293, tyreW: .175, clearance: .15, torque: 112, curve: petrol, idle: 850, redline: 5800, shiftUp: 5200, diesel: false, cylinders: 4,
    gears: [3.59, 2.02, 1.38, 1], reverse: 4.38, final: 3.9, auto: false, efficiency: .82, shiftTime: .5, drive: 'rwd', cdA: .8, grip: .78, gripLat: .72, brakeG: .72, abs: false,
    suspF: [1.2, .24], suspR: [1.35, .24], travel: .17, barF: 7000, barR: 0, steerLock: 37, steerRatio: 19, tank: 50, gaugeMax: 180, rpmMax: 7000 },
  hilux: { id: 'hilux', en: 'Toyota Hilux double cab', ar: 'تويوتا هايلوكس بوكس', mass: 1780, length: 5.1, width: 1.76, height: 1.79, wheelbase: 3.085, trackF: 1.5, trackR: 1.5,
    frontOverhang: .87, comHeight: .7, comFront: .57, tyreR: .36, tyreW: .225, clearance: .22, torque: 260, curve: diesel, idle: 750, redline: 4300, shiftUp: 3900, diesel: true, cylinders: 4,
    gears: [4.313, 2.33, 1.436, 1, .838], reverse: 4.22, final: 3.727, auto: false, efficiency: .82, shiftTime: .55, drive: 'rwd', cdA: 1.15, grip: .8, gripLat: .76, brakeG: .82, abs: false,
    suspF: [1.4, .32], suspR: [1.95, .28], travel: .2, barF: 12000, barR: 0, steerLock: 36, steerRatio: 19, tank: 76, gaugeMax: 180, rpmMax: 6000 },
  lc70: { id: 'lc70', en: 'Toyota Land Cruiser 79 pickup', ar: 'لاندكروزر بيك أب (تاتشر)', mass: 2130, length: 5.18, width: 1.79, height: 1.95, wheelbase: 3.18, trackF: 1.52, trackR: 1.42,
    frontOverhang: .85, comHeight: .8, comFront: .56, tyreR: .39, tyreW: .225, clearance: .23, torque: 285, curve: oldDiesel, idle: 650, redline: 4300, shiftUp: 3700, diesel: true, cylinders: 6,
    gears: [4.529, 2.464, 1.49, 1, .881], reverse: 4.313, final: 4.1, auto: false, efficiency: .8, shiftTime: .6, drive: '4wd', lowRange: 2.488, cdA: 1.6, grip: .76, gripLat: .72, brakeG: .75, abs: false,
    suspF: [1.55, .3], suspR: [2.05, .26], travel: .2, barF: 9000, barR: 0, steerLock: 34, steerRatio: 21, tank: 130, gaugeMax: 180, rpmMax: 5000 },
  hiace: { id: 'hiace', en: 'Toyota HiAce minibus', ar: 'هايس (حافلة صغيرة)', mass: 2250, length: 4.84, width: 1.88, height: 2.1, wheelbase: 2.57, trackF: 1.6, trackR: 1.58,
    frontOverhang: 1.05, comHeight: .9, comFront: .52, tyreR: .34, tyreW: .195, clearance: .18, torque: 238, curve: petrol, idle: 750, redline: 5400, shiftUp: 5000, diesel: false, cylinders: 4,
    gears: [4.452, 2.619, 1.517, 1, .853], reverse: 4.472, final: 3.909, auto: false, efficiency: .82, shiftTime: .55, drive: 'rwd', cdA: 1.35, grip: .76, gripLat: .7, brakeG: .75, abs: false,
    suspF: [1.4, .3], suspR: [1.8, .28], travel: .18, barF: 11000, barR: 0, steerLock: 38, steerRatio: 20, tank: 70, gaugeMax: 180, rpmMax: 7000 },
  amjad: { id: 'amjad', en: 'Amjad microvan', ar: 'أمجاد', mass: 960, length: 3.5, width: 1.4, height: 1.87, wheelbase: 1.84, trackF: 1.22, trackR: 1.21,
    frontOverhang: .92, comHeight: .72, comFront: .5, tyreR: .27, tyreW: .155, clearance: .16, torque: 60, curve: petrol, idle: 900, redline: 6000, shiftUp: 5400, diesel: false, cylinders: 3,
    gears: [3.428, 2.109, 1.379, 1, .864], reverse: 3.6, final: 5.125, auto: false, efficiency: .82, shiftTime: .5, drive: 'rwd', cdA: .98, grip: .74, gripLat: .68, brakeG: .68, abs: false,
    suspF: [1.45, .28], suspR: [1.7, .26], travel: .15, barF: 5000, barR: 0, steerLock: 38, steerRatio: 18, tank: 35, gaugeMax: 140, rpmMax: 7000 },
  tuktuk: { id: 'tuktuk', en: 'Passenger tuk-tuk (raksha)', ar: 'ركشة', mass: 430, length: 2.63, width: 1.3, height: 1.7, wheelbase: 2.0, trackF: 0, trackR: 1.15,
    frontOverhang: .35, comHeight: .52, comFront: .33, tyreR: .205, tyreW: .1, clearance: .17, torque: 17, curve: [[0, .5], [1500, .75], [3000, .95], [4000, 1], [5000, .92], [6000, .7]], idle: 1100, redline: 5800, shiftUp: 5200, diesel: false, cylinders: 1,
    gears: [5.0, 2.9, 1.85, 1.25], reverse: 5.5, final: 4.12, auto: false, efficiency: .8, shiftTime: .4, drive: 'rwd', cdA: 1.0, grip: .7, gripLat: .62, brakeG: .55, abs: false,
    suspF: [1.7, .3], suspR: [1.9, .28], travel: .11, barF: 0, barR: 1500, steerLock: 40, steerRatio: 3, tank: 8, gaugeMax: 80, rpmMax: 7000, three: true },
};
