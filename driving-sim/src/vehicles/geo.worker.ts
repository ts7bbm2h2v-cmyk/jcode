// Builds vehicle meshes off the main thread. In: a vehicle id. Out: its meshes as transferable arrays.
import { buildInner, buildRaw, buffers } from './catalog.ts';
import { lodReady } from './lod.ts';
self.onmessage = async (e: MessageEvent<{ id: string; inner: boolean }>) => { await lodReady; const p = e.data.inner ? buildInner(e.data.id) : buildRaw(e.data.id); (self as any).postMessage({ id: e.data.id, p }, buffers(p)); };
