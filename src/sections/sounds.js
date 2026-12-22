import { FAULTS } from '../data.js';
import { $, glue, reduced, zl } from '../util.js';
import { SECONDS, SR, faultData, playFault, stopFault } from '../audio.js';

export function initSounds() {
  const list = $('#faults');
  const verdict = $('#verdict');
  const canvas = $('#scope');
  const g = canvas.getContext('2d');
  let active = null;
  let clock = null;
  let level = 0;
  let visible = false;
  let mouse = null;

  list.innerHTML = FAULTS.map((f) => `<button type="button" data-id="${f.id}" aria-pressed="false">
    <span>${f.name}</span>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path class="play" d="M6 3.5v17L20.5 12z"/><path class="stop" d="M5 5h14v14H5z"/></svg></button>`).join('');

  const show = (f) => {
    verdict.innerHTML = f
      ? `<div><h3>${f.cause}</h3><p>${glue(f.text)}</p><a class="link" href="#wizyta" data-book="${f.book}">Umów wizytę z tym objawem</a></div>
         <div class="urgency u${f.level}"><i aria-hidden="true">${[1, 2, 3].map((n) => `<b class="${n <= f.level ? 'on' : ''}"></b>`).join('')}</i><span>${f.advice}</span><span>Naprawa od ${zl(f.price)}</span></div>`
      : '<p>Wybierz dźwięk powyżej. Możesz też odtworzyć go w telefonie obok włączonego silnika i porównać na żywo.</p>';
  };
  show(null);

  const stop = () => {
    stopFault();
    clock = null;
    for (const b of list.children) b.setAttribute('aria-pressed', 'false');
  };
  list.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const was = b.getAttribute('aria-pressed') === 'true';
    stop();
    if (was) return;
    active = FAULTS.find((f) => f.id === b.dataset.id);
    b.setAttribute('aria-pressed', 'true');
    clock = playFault(active.id);
    show(active);
    wake();
  });

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (!visible && clock) stop();
    if (visible) wake();
  }).observe($('#dzwieki'));
  document.addEventListener('visibilitychange', () => document.hidden && clock && stop());

  canvas.addEventListener('pointermove', (e) => { mouse = { x: e.offsetX, y: e.offsetY, f: 1 }; wake(); });

  let raf = 0;
  const wake = () => { if (!raf) raf = requestAnimationFrame(draw); };
  function draw(now) {
    raf = 0;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, w, h);
    // scope grid
    g.strokeStyle = 'rgba(191,217,230,.16)';
    g.lineWidth = 1;
    g.beginPath();
    for (let x = w / 2 % 80; x < w; x += 80) { g.moveTo(x, 0); g.lineTo(x, h); }
    for (let y = h / 2 % 60; y < h; y += 60) { g.moveTo(0, y); g.lineTo(w, y); }
    g.stroke();

    level += ((clock ? 1 : active ? 0.18 : 0) - level) * 0.12;
    if (mouse) mouse.f *= 0.94;
    const mid = h / 2;
    const data = active && faultData(active.id);
    const t = clock ? clock() : 0;
    const window = 1.1;
    const step = 3;
    g.lineWidth = 2;
    g.lineJoin = 'round';
    g.strokeStyle = clock ? '#ffbe0b' : '#bfd9e6';
    g.beginPath();
    for (let x = 0; x <= w; x += step) {
      let lo = 0;
      let hi = 0;
      if (data) {
        const s0 = Math.floor((((t + (x / w) * window) % SECONDS) + 0) * SR);
        const n = Math.floor((window * SR * step) / w);
        for (let k = 0; k < n; k += 3) {
          const v = data[(s0 + k) % data.length];
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        }
      }
      let bend = 0;
      if (mouse) {
        const d = (x - mouse.x) / 90;
        bend = (mouse.y - mid) * 0.55 * mouse.f * Math.exp(-d * d) * Math.cos((x - mouse.x) * 0.09 + now * 0.02);
      }
      g.lineTo(x, mid + bend - hi * level * h * 0.46);
      if (data) g.lineTo(x + step / 2, mid + bend - lo * level * h * 0.46);
    }
    g.stroke();
    const moving = clock || Math.abs(level - (active ? 0.18 : 0)) > 0.004 || (mouse && mouse.f > 0.02);
    if (visible && moving && !(reduced.matches && !clock && !mouse)) wake();
  }
  addEventListener('resize', wake);
}
