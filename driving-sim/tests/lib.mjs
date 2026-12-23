// Opens the running game in headless Chromium and drives it with real key events.
// The frame loop is stopped so that game time is stepped exactly and does not depend on how slowly
// software rendering draws; pictures are drawn on request. Frame rates seen here mean nothing.
import { createRequire } from 'module';
const { chromium } = createRequire('/')('playwright');
export async function open({ url = process.env.URL || 'http://127.0.0.1:5173/', query = 'q=low', w = 1280, h = 720, webgpu = false, touch = false } = {}) {
  const args = webgpu ? ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const b = await chromium.launch({ args }), ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch }), p = await ctx.newPage(), errors = [], seen = new Set();
  p.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || (m.type() === 'warning' && !/GL Driver Message|WebGPU is not available|No available adapters/.test(t))) { if (!seen.has(t.slice(0, 120))) { seen.add(t.slice(0, 120)); errors.push(m.type() + ': ' + t.slice(0, 500)); } } });
  p.on('pageerror', (e) => errors.push('PAGEERROR ' + (e.stack || e.message).slice(0, 700)));
  await p.goto(url + (query ? '?' + query : '')); await p.waitForFunction('window.K&&K.ready', null, { timeout: 90000 }).catch((e) => errors.push('not ready: ' + e.message.slice(0, 100)));
  await p.evaluate(() => { const g = K.g; g.renderer.setAnimationLoop(null); g.o.dyn = false; window.key = (code, down = true) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true })); window.step = (s) => { const n = Math.round(s * 60); for (let i = 0; i < n; i++) { g.tick(1 / 60); g.input.end(); } }; window.tap = (code) => { key(code); step(.05); key(code, false); step(.02); }; window.hold = (codes, s) => { codes.forEach((c) => key(c)); step(s); codes.forEach((c) => key(c, false)); }; window.settle = () => { const C = g.cam.position; for (let i = 0; i < 80 && (i < 2 || g.ground.pending + g.bld.pending); i++) { g.ground.update(C.x, C.z, 4); g.bld.update(C.x, C.z, 60); } g.props.update(C.x, C.z, true); g.street.update(C.x, C.z, true); }; window.me = () => { const q = g.player, c = q.car; return { state: q.state, x: +q.pos.x.toFixed(1), z: +q.pos.z.toFixed(1), car: c?.id, kmh: c?.veh ? +c.veh.kmh.toFixed(1) : 0 }; }; });
  return { b, p, errors, run: (js) => p.evaluate(`(async()=>{${js}})()`), async shot(file) { await p.evaluate(() => { settle(); K.g.draw(.016); K.g.draw(.016); }); await p.screenshot({ path: file, timeout: 60000 }); } };
}
