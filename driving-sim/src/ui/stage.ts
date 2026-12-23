// The stage holds the canvas and the whole interface. The game is always landscape: on a phone or tablet held
// upright the stage itself is turned a quarter turn, so it fills the screen sideways even where the browser
// refuses to lock the orientation (iPhones, embedded pages). Everything else asks the stage for its size and for
// pointer positions, never the window.
export const stage = { w: innerWidth, h: innerHeight, turned: false, touch: false, el: null as HTMLElement | null };
const subs: (() => void)[] = []; export const onStage = (f: () => void) => { subs.push(f); };
const handheld = () => stage.touch || matchMedia('(pointer: coarse)').matches;
export function fit() {
  const el = stage.el ||= document.getElementById('stage'), W = innerWidth, H = innerHeight, t = handheld() && H > W * 1.02; stage.turned = t; stage.w = t ? H : W; stage.h = t ? W : H; if (!el) return;
  const s = el.style; s.width = stage.w + 'px'; s.height = stage.h + 'px'; s.transform = t ? `translateX(${W}px) rotate(90deg)` : ''; s.setProperty('--vw', stage.w / 100 + 'px'); s.setProperty('--vh', stage.h / 100 + 'px'); el.classList.toggle('turned', t); el.classList.toggle('short', stage.h < 520); for (const f of subs) f();
}
/** Client coordinates to stage coordinates. */
export const at = (x: number, y: number): [number, number] => stage.turned ? [y, innerWidth - x] : [x, y];
/** An element's box in stage coordinates. */
export const box = (e: Element) => { const r = e.getBoundingClientRect(); return stage.turned ? { left: r.top, top: innerWidth - r.right, width: r.height, height: r.width } : { left: r.left, top: r.top, width: r.width, height: r.height }; };
/** Ask for the real thing as well: full screen with the orientation locked. Must run inside a tap; may be refused. */
export async function goLandscape() { if (!handheld()) return; try { const d: any = document.documentElement; if (!document.fullscreenElement) await (d.requestFullscreen || d.webkitRequestFullscreen)?.call(d, { navigationUI: 'hide' }); await (screen.orientation as any)?.lock?.('landscape'); } catch { /* the turned stage already does the job */ } }
addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 60)); addEventListener('touchstart', () => { if (!stage.touch) { stage.touch = true; fit(); } }, { passive: true, capture: true });
for (const g of ['gesturestart', 'gesturechange', 'contextmenu']) document.addEventListener(g, (e) => { if (handheld()) e.preventDefault(); }, { passive: false });
fit();
