// Builds vehicle meshes off the main thread. In: a vehicle id. Out: its meshes as transferable arrays.
import { buildRaw, buffers } from './catalog.ts';
import { lodReady } from './lod.ts';
self.onmessage = async (e: MessageEvent<string>) => { await lodReady; const p = buildRaw(e.data); (self as any).postMessage({ id: e.data, p }, buffers(p)); };
