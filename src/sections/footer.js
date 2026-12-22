import { $, reduced } from '../util.js';
import { isOpenDay } from '../calendar.js';

export function initFooter() {
  // Letters widen under the cursor and their neighbours make room.
  const mark = $('#mark');
  mark.innerHTML = [...'Cztery Suwy'].map((c) => `<span>${c === ' ' ? '&nbsp;' : c}</span>`).join('');
  const letters = [...mark.children];
  const width = letters.map(() => 62);
  let x = null;
  let raf = 0;
  const tick = () => {
    raf = 0;
    let busy = false;
    const centers = letters.map((l) => { const r = l.getBoundingClientRect(); return r.left + r.width / 2; });
    letters.forEach((l, i) => {
      const goal = x === null ? 62 : 52 + 98 * Math.exp(-(((centers[i] - x) / (innerWidth * 0.1)) ** 2));
      width[i] += (goal - width[i]) * 0.16;
      if (Math.abs(goal - width[i]) > 0.4) busy = true;
      l.style.fontStretch = `${width[i].toFixed(1)}%`;
    });
    if (busy) raf = requestAnimationFrame(tick);
  };
  const go = (v) => { x = v; if (!raf && !reduced.matches) raf = requestAnimationFrame(tick); };
  mark.addEventListener('pointermove', (e) => go(e.clientX));
  mark.addEventListener('pointerleave', () => go(null));

  const now = new Date();
  const m = now.getHours() * 60 + now.getMinutes();
  const [from, to] = now.getDay() === 6 ? [480, 780] : [450, 1050];
  $('#open').textContent = isOpenDay(now) && m >= from && m < to ? 'Teraz otwarte' : 'Teraz zamknięte, rezerwacja działa całą dobę';
}
