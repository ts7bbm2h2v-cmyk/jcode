// Player preferences and the garage, kept in the browser when it allows storage.
import type { Opts } from '../ui/ui.ts';
export const DEFAULTS: Opts = { lang: 'en', volume: .8, engineVol: .8, worldVol: .8, sens: 1, invert: false, hour: 8.6, flow: 30, weather: 'clear', traffic: 1, people: 1, police: true, bribe: true, hud: true, auto: true, help: true, quality: 'high', scale: 1, dyn: true, mirror: true, fps: false, who: 'omer', looks: {}, favs: [] };
export interface Quality { ratio: number; shadows: 'low' | 'medium' | 'high' | 'ultra'; cars: number; people: number; view: number; detail: number; lod: number; lamps: number; props: number; bloom: boolean; }
export const QUALITY: Record<Opts['quality'], Quality> = {
  low: { ratio: 1.3, shadows: 'low', cars: 9, people: 9, view: 700, detail: 150, lod: .7, lamps: 2, props: .55, bloom: false },
  medium: { ratio: 1.5, shadows: 'medium', cars: 14, people: 16, view: 1000, detail: 200, lod: .85, lamps: 4, props: .8, bloom: false },
  high: { ratio: 1.75, shadows: 'high', cars: 20, people: 24, view: 1500, detail: 260, lod: 1, lamps: 6, props: 1, bloom: true },
  ultra: { ratio: 2, shadows: 'ultra', cars: 28, people: 34, view: 2400, detail: 330, lod: 1.5, lamps: 8, props: 1.25, bloom: true } };
const KEY = 'khartoum.v1'; export interface Stored { opts?: Partial<Opts>; cars?: { id: string; paint: number; x: number; z: number; yaw: number; fuel: number }[]; }
export function load(): Stored { try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); return s && typeof s === 'object' ? s : {}; } catch { return {}; } }
export function save(s: Stored) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage is off: play without saving */ } }
/** Phones and small machines start lower; the player can change it. */
export function guessQuality(): Opts['quality'] { const n: any = navigator, small = Math.min(screen.width, screen.height) < 500, cores = n.hardwareConcurrency || 4, mem = n.deviceMemory || 8; return small || mem <= 4 || cores <= 4 ? 'low' : cores < 8 ? 'medium' : 'high'; }
