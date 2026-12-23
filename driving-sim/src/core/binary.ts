// Binary files. The build ships them as base64 text (see vite.config.ts), because some hosts do not serve binary files to everyone.
import { BASE } from './shared.ts';
export async function loadBinary(path: string): Promise<ArrayBuffer> {
  const r = await fetch(BASE + path + (import.meta.env.PROD ? '.txt' : '.bin')); if (!r.ok) throw Error(`${path}: ${r.status}`); if (!import.meta.env.PROD) return r.arrayBuffer();
  const s = atob(await r.text()), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer;
}
