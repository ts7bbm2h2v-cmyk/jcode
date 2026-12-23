import '@fontsource/cairo/arabic-400.css';
import '@fontsource/cairo/arabic-700.css';
import '@fontsource/cairo/latin-400.css';
import '@fontsource/cairo/latin-700.css';
import './ui/style.css';
import './ui/stage.ts';
import { Game } from './game/game.ts';

const el = document.getElementById('load')!, bar = el.querySelector('i') as HTMLElement, text = el.querySelector('p')!;
Game.boot((f, label) => { bar.style.width = Math.round(f * 100) + '%'; if (label) text.textContent = label; })
  .then(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 600); })
  .catch((e) => {
    console.error(e); el.classList.add('err');
    const ar = document.documentElement.lang === 'ar';
    text.textContent = /webgl|webgpu|context|adapter/i.test(String(e?.message)) ? (ar ? 'المتصفح دا ما قدر يشغّل الرسومات ثلاثية الأبعاد. جرّب آخر إصدار من كروم أو إيدج وفعّل تسريع العتاد.' : 'This browser could not start 3D graphics. Try a current Chrome or Edge with hardware acceleration switched on.') : (ar ? 'اللعبة ما اتحمّلت كلها. أعد تحميل الصفحة.' : 'The game did not finish loading. Reload the page to try again.');
  });
