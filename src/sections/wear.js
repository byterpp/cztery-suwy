import { $, clamp, glue, lerp, ramp, rgb, zl } from '../util.js';

const COST = [[0, 549], [15000, 549], [30000, 1180], [45000, 2640], [60000, 5900]];
const TEXT = [
  [0, 'Świeżo po przeglądzie. Nic nie trzeba robić, wystarczy raz w miesiącu zajrzeć na bagnet.'],
  [12000, 'Dobry moment na wizytę: olej i filtry, godzina pracy. Klocki obejrzymy przy okazji.'],
  [20000, 'Olej traci lepkość, a filtr dusi silnik. Auto pali więcej, choć w środku jeszcze tego nie słychać.'],
  [32000, 'Klocki są blisko granicy, pasek zaczyna pękać. Z przeglądu robi się kilka osobnych napraw.'],
  [46000, 'Klocki niszczą tarcze, a stary olej zostawia osad na popychaczach. Płacisz już za skutki.'],
];
const at = (table, v) => {
  let i = 0;
  while (i < table.length - 2 && v > table[i + 1][0]) i++;
  return lerp(table[i][1], table[i + 1][1], clamp((v - table[i][0]) / (table[i + 1][0] - table[i][0])));
};

export function initWear() {
  const input = $('#km');
  const wheel = $('#wheel');
  const odo = $('#odo');
  odo.innerHTML = '<div><span></span></div>'.repeat(6);
  for (const s of odo.querySelectorAll('span')) s.innerHTML = Array.from({ length: 11 }, (_, i) => `<b>${i % 10}</b>`).join('');
  const reels = [...odo.querySelectorAll('span')];

  const spokes = Array.from({ length: 5 }, (_, i) => `<path transform="rotate(${i * 72})" d="M-5-10-7-31a32 32 0 0 1 14 0L5-10z" fill="#d9e2e6"/>`).join('');
  const tread = Array.from({ length: 28 }, (_, i) => `<path transform="rotate(${(i * 360) / 28})" d="M-2-49.5h4v5h-4z" fill="#ffbe0b"/>`).join('');
  wheel.innerHTML = `<g><circle r="48" fill="#08242e"/>${tread}<circle r="34" fill="#17475a"/>${spokes}<circle r="9" fill="#d9e2e6"/><circle r="4" fill="#cf141c"/></g>`;
  const rim = wheel.firstElementChild;

  // Four drawings, each reacts to wear k = 0..1
  const cracks = Array.from({ length: 11 }, (_, i) => {
    const x = 18 + i * 17.5 + ((i * 7) % 5);
    return `<path data-at="${0.42 + ((i * 5) % 11) / 20}" d="M${x} 66l${3 + (i % 3)} 11-5 9 4 ${10 + ((i * 3) % 9)}" />`;
  }).join('');
  const pleats = `M10 40${Array.from({ length: 12 }, (_, i) => `L${10 + (i + 0.5) * 15} 130L${10 + (i + 1) * 15} 40`).join('')}`;
  const dirt = Array.from({ length: 70 }, (_, i) => {
    const r = Math.sin(i * 91.7) * 43758.5;
    const q = Math.sin(i * 37.3) * 24634.6;
    return `<circle cx="${14 + (r - Math.floor(r)) * 172}" cy="${42 + (q - Math.floor(q)) * 80}" r="${1.6 + (i % 4)}" data-at="${i / 70}"/>`;
  }).join('');
  $('#gauges').innerHTML = [
    ['Olej', `<path id="g-drop" d="M100 12c22 34 46 60 46 92a46 46 0 0 1-92 0c0-32 24-58 46-92z"/><path d="M76 104a24 24 0 0 0 20 24" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".6"/>`],
    ['Klocki hamulcowe', `<rect x="92" y="6" width="16" height="152" fill="#8fa0a8"/><path d="M92 6v152M108 6v152" stroke="#08242e" stroke-width="2"/><g id="g-pl"><rect id="g-lin-l" y="34" height="96" fill="#7a3b22"/><rect id="g-back-l" y="28" width="12" height="108" fill="#08242e"/></g><g><rect id="g-lin-r" x="108" y="34" height="96" fill="#7a3b22"/><rect id="g-back-r" y="28" width="12" height="108" fill="#08242e"/></g>`],
    ['Pasek osprzętu', `<rect x="4" y="60" width="192" height="50" fill="#08242e"/>${Array.from({ length: 5 }, (_, i) => `<path d="M4 ${68 + i * 8.5}h192" stroke="#47606a" stroke-width="2.5"/>`).join('')}<g id="g-cracks" fill="none" stroke="#ffbe0b" stroke-width="3" stroke-linejoin="round">${cracks}</g>`],
    ['Filtr powietrza', `<rect x="4" y="30" width="192" height="110" rx="4" fill="#08242e"/><rect x="11" y="37" width="178" height="96" id="g-paper"/><path d="${pleats}" fill="none" stroke="#08242e" stroke-width="2" opacity=".55" clip-path="inset(0)"/><g id="g-dirt" fill="#3b2f22">${dirt}</g>`],
  ].map(([n, s]) => `<div><svg viewBox="0 0 200 165" aria-hidden="true">${s}</svg><h3>${n}</h3><p></p></div>`).join('');
  const notes = [...document.querySelectorAll('#gauges p')];
  const crackEls = [...document.querySelectorAll('#g-cracks path')];
  const dirtEls = [...document.querySelectorAll('#g-dirt circle')];

  let shown = 0;
  let raf = 0;
  const render = (km) => {
    const k = km / 60000;
    const travel = input.clientWidth - 84;
    wheel.style.transform = `translateX(${travel * k}px)`;
    rim.setAttribute('transform', `rotate(${((travel * k) / (Math.PI * 84)) * 360})`);
    // odometer: a reel moves only while the one before it rolls from 9 to 0
    reels.forEach((r, i) => {
      const unit = 10 ** (5 - i);
      const whole = Math.floor(km / unit) % 10;
      const rest = (km % unit) / unit;
      const turn = unit === 1 ? km % 10 : whole + clamp((rest - 0.9) * 10);
      r.style.transform = `translateY(${-turn * 1.24}em)`;
    });
    $('#g-drop').setAttribute('fill', rgb(ramp([[0, '#e08a00'], [0.25, '#a85a08'], [0.55, '#4a2a12'], [1, '#14100e']], k)));
    const mm = 12 - 11.2 * clamp(km / 52000);
    const px = mm * 4;
    $('#g-lin-l').setAttribute('width', px);
    $('#g-lin-l').setAttribute('x', 92 - px);
    $('#g-back-l').setAttribute('x', 80 - px);
    $('#g-lin-r').setAttribute('width', px);
    $('#g-back-r').setAttribute('x', 108 + px);
    for (const c of crackEls) c.style.opacity = clamp((k - c.dataset.at) * 9);
    $('#g-paper').setAttribute('fill', rgb(ramp([[0, '#fffdf4'], [0.5, '#c9b48c'], [1, '#6f5a3c']], k)));
    for (const d of dirtEls) d.style.opacity = k * 1.05 > +d.dataset.at ? 1 : 0;
    notes[0].textContent = k < 0.12 ? 'Bursztynowy, przejrzysty' : k < 0.4 ? 'Ciemnieje, ale jeszcze smaruje' : k < 0.7 ? 'Czarny, traci lepkość' : 'Gęsty osad zamiast oleju';
    notes[1].textContent = `${mm.toFixed(1).replace('.', ',')} mm okładziny${mm < 3 ? ', do wymiany' : ''}`;
    const cr = crackEls.filter((c) => k > +c.dataset.at).length;
    notes[2].textContent = cr === 0 ? 'Bez pęknięć' : cr < 5 ? 'Pierwsze pęknięcia na żebrach' : 'Popękany, może się zerwać';
    notes[3].textContent = `Przepuszcza ${Math.round(100 - k * 62)}% powietrza`;
    $('#wear-cost').textContent = zl(Math.round(at(COST, km) / 10) * 10 - (km <= 15000 ? 1 : 0));
  };
  const label = () => {
    const km = +input.value;
    const text = glue(TEXT.findLast(([from]) => km >= from)[1]);
    if ($('#wear-text').textContent !== text) $('#wear-text').textContent = text;
    input.setAttribute('aria-valuetext', `${km} kilometrów`);
  };
  const tick = () => {
    raf = 0;
    const goal = +input.value;
    shown += (goal - shown) * 0.24;
    if (Math.abs(goal - shown) < 4) shown = goal;
    render(shown);
    if (shown !== goal) raf = requestAnimationFrame(tick);
  };
  const go = () => { label(); if (!raf) raf = requestAnimationFrame(tick); };
  input.addEventListener('input', go);
  addEventListener('resize', () => render(shown));
  render(0);
  label();

  // First visit: the wheel rolls to 15,000 on its own to show that it can be moved.
  new IntersectionObserver(([e], o) => {
    if (!e.isIntersecting) return;
    o.disconnect();
    if (+input.value === 0) { input.value = 15000; go(); }
  }, { threshold: 0.6 }).observe($('.road'));
}
