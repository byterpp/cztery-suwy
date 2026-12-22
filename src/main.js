import './style.css';
import { mixView, Stage } from './engine/stage.js';
import { mod, pinHeight, pressure, volume } from './engine/kinematics.js';
import { SERVICES, STROKES } from './data.js';
import { $, clamp, damp, glue, glueAll, lerp, ramp, reduced, rgb, smooth, zl } from './util.js';
import { engineSound, ignite, pop, setMuted, sleep, wake } from './audio.js';
import { initSounds } from './sections/sounds.js';
import { initWear } from './sections/wear.js';
import { initBooking } from './sections/booking.js';
import { initFooter } from './sections/footer.js';

const root = document.documentElement;
// Portrait phones and tablets: the scene sits above the text instead of beside it.
const small = () => innerWidth <= 820 && innerHeight >= innerWidth;
const oneByOne = () => small() || innerHeight <= 560;
const sec = { hero: $('#start'), strokes: $('#jak-pracujemy'), services: $('#cennik'), after: $('#dzwieki') };

// ---------------------------------------------------------------- sections that work without 3D
initSounds();
initWear();
const booking = initBooking();
initFooter();
glueAll(document.body);
// Hidden tab: the browser pauses the loop, so the sound has to stop as well.
document.addEventListener('visibilitychange', () => { if (document.hidden) { press(false); sleep(); } });

let stage = null;
try {
  stage = new Stage($('#stage'));
} catch (e) {
  console.warn('WebGL is not available, the page runs without the 3D scene.', e);
  root.classList.add('no-webgl');
}

// ---------------------------------------------------------------- navigation and sound
const nav = $('#nav');
const burger = $('#burger');
const setMenu = (open) => { nav.classList.toggle('is-open', open); burger.setAttribute('aria-expanded', open); };
burger.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));
$('#menu').addEventListener('click', (e) => e.target.closest('a') && setMenu(false));
addEventListener('keydown', (e) => e.key === 'Escape' && setMenu(false));
$('#sound').addEventListener('click', (e) => {
  const b = e.currentTarget;
  const on = b.getAttribute('aria-pressed') !== 'true';
  b.setAttribute('aria-pressed', on);
  setMuted(!on);
  if (on) wake();
});

// ---------------------------------------------------------------- tachometer and throttle pedal
const tach = $('#tach');
const polar = (deg, r) => [100 + Math.cos((deg * Math.PI) / 180) * r, 104 + Math.sin((deg * Math.PI) / 180) * r];
const dial = (rpm) => -200 + (rpm / 8000) * 220;
const arcPath = (a, b, r) => { const [x, y] = polar(a, r); const [u, v] = polar(b, r); return `M${x} ${y}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${u} ${v}`; };
tach.innerHTML = `<path d="${arcPath(dial(0), dial(8000), 92)}" fill="none" stroke="currentColor" stroke-opacity=".22" stroke-width="7"/>
  <path d="${arcPath(dial(6500), dial(8000), 92)}" fill="none" stroke="#cf141c" stroke-width="7"/>
  ${Array.from({ length: 9 }, (_, i) => { const [x, y] = polar(dial(i * 1000), 73); const [a, b] = polar(dial(i * 1000), 86); const [c, d] = polar(dial(i * 1000), 95.5); return `<path d="M${a} ${b}L${c} ${d}" stroke="currentColor" stroke-width="3"/><text x="${x}" y="${y + 5}">${i}</text>`; }).join('')}
  <g id="needle"><path d="M97.5 104 100 22l2.5 82z" fill="#cf141c"/><circle cx="100" cy="104" r="9" fill="currentColor"/></g>
  <text class="rpm" id="rpm" x="100" y="138"></text>`;
const needle = $('#needle');
const rpmText = $('#rpm');
const pedal = $('#pedal');
const motor = { rpm: 850, throttle: 0, held: false, cut: 0, quiet: 0, heat: 0, pops: 0 };
const press = (on) => {
  if (on === motor.held) return;
  motor.held = on;
  pedal.classList.toggle('is-down', on);
  if (on) { engineSound.start(); navigator.vibrate?.(12); } else if (motor.rpm > 3800) motor.pops = 5 + Math.floor(Math.random() * 4);
};
pedal.addEventListener('pointerdown', (e) => { if (e.button === 0) { pedal.setPointerCapture(e.pointerId); press(true); } });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pedal.addEventListener(t, () => press(false));
pedal.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); press(true); } });
pedal.addEventListener('keyup', () => press(false));
pedal.addEventListener('blur', () => press(false));
pedal.addEventListener('contextmenu', (e) => e.preventDefault());

function runMotor(dt, now) {
  if (motor.rpm > 6850) motor.cut = now + 70;
  const gas = motor.held && now > motor.cut ? 1 : 0;
  motor.throttle = damp(motor.throttle, gas, 14, dt);
  motor.rpm = gas ? Math.min(7000, motor.rpm + (2600 + motor.rpm * 0.9) * dt) : Math.max(850, motor.rpm - (900 + motor.rpm * 0.85) * dt);
  motor.quiet = motor.held ? 0 : motor.quiet + dt;
  motor.heat = damp(motor.heat, motor.held ? clamp((motor.rpm - 2500) / 4000) : 0, motor.held ? 0.9 : 0.5, dt);
  if (motor.pops > 0 && Math.random() < dt * 11) { motor.pops--; pop(); motor.flash = 1; }
  motor.flash = damp(motor.flash ?? 0, 0, 16, dt);
  const jitter = Math.sin(now * 0.021) * 14 + Math.sin(now * 0.0083) * 10;
  const shown = motor.rpm + (motor.held ? 0 : jitter);
  needle.setAttribute('transform', `rotate(${dial(shown) + 90} 100 104)`);
  rpmText.textContent = Math.round(shown / 10) * 10;
  engineSound.update(motor.rpm, motor.throttle, clamp(1.6 - motor.quiet * 0.7) * (state.hidden ? 0 : 1));
}

// ---------------------------------------------------------------- four strokes
const word = $('#word');
const articles = [...document.querySelectorAll('#stroke-copy article')];
$('#stroke-nav').innerHTML = STROKES.map((s) => `<button type="button"><i></i>${s}</button>`).join('');
const strokeButtons = [...$('#stroke-nav').children];
const HOLD = 0.05; // short rest at both ends of the pinned section
strokeButtons.forEach((b, i) => b.addEventListener('click', () => {
  const p = HOLD + ((i * 180 + 70) / 720) * (1 - 2 * HOLD);
  scrollTo({ top: sec.strokes.offsetTop + p * (sec.strokes.offsetHeight - innerHeight) });
}));

let wordSizes = [];
/** At full letter width every word spans the screen edge to edge. */
function fitWord() {
  const text = word.textContent;
  word.style.fontSize = '100px';
  word.style.letterSpacing = '0';
  word.style.fontStretch = '150%';
  const room = innerWidth - 2 * parseFloat(getComputedStyle(nav).paddingLeft);
  wordSizes = STROKES.map((s) => {
    word.textContent = s;
    return Math.min((room / word.getBoundingClientRect().width) * 100, innerHeight * (small() ? 0.2 : 0.34));
  });
  word.textContent = text;
  state.word = null;
}

const pv = $('#pv');
const pvx = pv.getContext('2d');
const PV = Array.from({ length: 361 }, (_, i) => [volume(i * 2), Math.sqrt(pressure(i * 2) / 62)]);
function drawPV(cycle, color) {
  const w = 320;
  const h = 220;
  const X = (v) => 14 + v * (w - 30);
  const Y = (p) => h - 14 - p * (h - 30);
  pvx.clearRect(0, 0, w, h);
  pvx.strokeStyle = color;
  pvx.lineJoin = 'round';
  pvx.globalAlpha = 0.28;
  pvx.lineWidth = 2;
  pvx.beginPath();
  pvx.moveTo(6, 6); pvx.lineTo(6, h - 6); pvx.lineTo(w - 6, h - 6);
  PV.forEach(([v, p], i) => (i ? pvx.lineTo(X(v), Y(p)) : pvx.moveTo(X(v), Y(p))));
  pvx.stroke();
  pvx.globalAlpha = 1;
  pvx.lineWidth = 5;
  pvx.beginPath();
  const n = Math.floor(cycle / 2);
  for (let i = 0; i <= n; i++) pvx.lineTo(X(PV[i][0]), Y(PV[i][1]));
  const [cx, cy] = [X(volume(cycle)), Y(Math.sqrt(pressure(cycle) / 62))];
  pvx.lineTo(cx, cy);
  pvx.stroke();
  pvx.fillStyle = '#cf141c';
  pvx.beginPath();
  pvx.arc(cx, cy, 9, 0, 7);
  pvx.fill();
}

// ---------------------------------------------------------------- services
const list = $('#price-list');
list.innerHTML = SERVICES.map((s, i) => `<li><button type="button" data-i="${i}" aria-expanded="false"><span>${s.name}</span><span>od ${zl(s.price)}</span></button><div class="price-more"><div><p>${glue(s.text)}</p><a class="link" href="#wizyta" data-book="${s.id}">Umów tę usługę</a></div></div></li>`).join('');
const items = [...list.children];
$('#dots').innerHTML = SERVICES.map((s, i) => `<button type="button" tabindex="-1" data-i="${i}"><span>${s.name}</span></button>`).join('');
const dots = [...$('#dots').children];
const INTRO = 1.5; // screens spent taking the engine apart
const STEP = 0.5; // screens per service
const goService = (i) => {
  const n = clamp(i, 0, SERVICES.length - 1);
  scrollTo({ top: sec.services.offsetTop + (INTRO + (n + 0.5) * STEP) * innerHeight });
};
for (const el of [list, $('#dots')]) el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) goService(+b.dataset.i); });
$('#prev').addEventListener('click', () => goService(state.service - 1));
$('#next').addEventListener('click', () => goService(state.service + 1));
document.addEventListener('click', (e) => { const a = e.target.closest('[data-book]'); if (a) booking.choose(a.dataset.book); });

function setService(i) {
  if (i === state.service) return;
  state.service = i;
  // Small screens always show one service card, so start with the first one.
  const shown = i < 0 && oneByOne() ? 0 : i;
  items.forEach((li, k) => { li.classList.toggle('is-on', k === shown); li.firstElementChild.setAttribute('aria-expanded', k === shown); });
  dots.forEach((d, k) => d.classList.toggle('is-on', k === i));
  $('#price-count').textContent = i < 0 ? `${SERVICES.length} usług` : `${i + 1} z ${SERVICES.length}`;
}

// ---------------------------------------------------------------- camera views
const views = () => {
  const s = small();
  return {
    hero: { az: -0.62, el: 0.36, target: [0, 1.4, 0], w: s ? 6.6 : 6.6, h: s ? 5.9 : 6.2, region: s ? [0, 0.07, 1, 0.52] : [0.44, 0.03, 1, 0.87] },
    stroke: { az: -1.44, el: 0.05, target: [-1.5, 1.3, 0.25], w: 4.6, h: 5.3, region: s ? [0, 0.13, 1, 0.66] : [0.33, 0.13, 0.83, 1] },
    apart: { az: -0.58, el: 0.2, target: [0.3, 1.1, 0], w: 9.5, h: 13.2, region: s ? [0, 0.08, 1, 0.62] : [0.42, 0.06, 1, 0.98] },
  };
};
const serviceView = (i, v) => ({ ...SERVICES[i].view, region: small() ? [0, 0.09, 1, 0.6] : [0.46, 0.12, 0.98, 0.94] });

// ---------------------------------------------------------------- state and loop
const state = { angle: 300, service: -2, intro: reduced.matches ? 1 : 0, hidden: false, base: null, word: null };
const TEMPERATURE = [[0, '#a9cfe2'], [150, '#a9cfe2'], [300, '#0f3b49'], [345, '#0b2f3b'], [356, '#fff7dd'], [385, '#ffbe0b'], [525, '#ffbe0b'], [640, '#d5d3db'], [720, '#d5d3db']];
const COLD = [[0, '#bfd9e6'], [1, '#a9cfe2']];
const progress = (el) => { const r = el.getBoundingClientRect(); return { a: clamp(1 - r.top / innerHeight), p: clamp(-r.top / Math.max(1, r.height - innerHeight)), px: -r.top }; };

const copy = {
  hero: [$('.hero-copy'), $('.throttle'), $('#hint')],
  strokes: [$('#stroke-copy'), $('#stroke-nav'), $('.pv')],
  services: [$('.price-copy')],
};
const TRAVEL = new Map(); // how far each block may travel (in screens) before it reaches the navigation
const measure = () => {
  for (const el of Object.values(copy).flat()) {
    const box = el.getBoundingClientRect();
    const host = el.closest('.pin, .hero').getBoundingClientRect();
    TRAVEL.set(el, clamp((box.top - host.top - nav.offsetHeight) / innerHeight, 0.08, 0.3));
  }
};
function fade(list, gone) {
  for (const el of list) {
    const o = (1 - smooth(TRAVEL.get(el) * 0.2, TRAVEL.get(el) * 0.9, gone)).toFixed(2);
    if (el.dataset.o !== o) { el.dataset.o = o; el.style.opacity = o; el.style.visibility = o === '0.00' ? 'hidden' : ''; }
  }
}

function frame(dt, now) {
  const hero = progress(sec.hero);
  const st = progress(sec.strokes);
  const sv = progress(sec.services);
  state.hidden = sec.after.getBoundingClientRect().top <= 0;
  if (state.intro < 1) state.intro = Math.min(1, state.intro + dt / 2.1);
  runMotor(dt, now);

  const cycle = clamp((st.p - HOLD) / (1 - 2 * HOLD)) * 719.9;
  const inStroke = st.a > 0.35 && sv.a < 0.6;

  // crank angle: driven by the engine in the hero, by scroll in the strokes section
  if (inStroke) {
    state.base ??= Math.round((state.angle - cycle) / 720) * 720;
    state.angle = reduced.matches ? state.base + cycle : damp(state.angle, state.base + cycle, 11, dt);
  } else {
    state.base = null;
    const still = reduced.matches && !motor.held;
    const calm = sv.a > 0.5 ? 0.45 : 1;
    if (!still) state.angle += dt * 360 * calm * (0.42 + ((motor.rpm - 850) / 6000) * 3.4) * smooth(0.55, 1, state.intro);
  }
  const shownCycle = mod(state.angle, 720);

  // the background follows the gas temperature in the cylinder
  let bg = st.a < 1 ? ramp(COLD, smooth(0.2, 1, st.a)) : ramp(TEMPERATURE, cycle);
  const warm = motor.heat * (1 - st.a); // revving warms up the first screen
  if (warm > 0.004) {
    const to = warm < 0.5 ? [250, 240, 214] : [255, 196, 64];
    const from = warm < 0.5 ? bg : [250, 240, 214];
    bg = from.map((c, i) => Math.round(lerp(c, to[i], warm < 0.5 ? warm * 2 : warm * 2 - 1)));
  }
  const dark = bg[0] * 0.3 + bg[1] * 0.59 + bg[2] * 0.11 < 128;
  const color = rgb(bg);
  if (color !== state.bg) { state.bg = color; root.style.setProperty('--bg', color); }
  if (dark !== state.dark) { state.dark = dark; root.style.setProperty('--fg', dark ? '#e9f4f8' : '#08242e'); }

  if (inStroke && !reduced.matches) {
    if (state.was < 356 && shownCycle >= 356 && shownCycle < 420) ignite();
    state.was = shownCycle;
  }

  // the big word: letter width = cylinder volume
  const k = Math.min(3, Math.floor(cycle / 180));
  const wordOn = smooth(0.55, 0.95, st.a) * (1 - smooth(0.05, 0.5, sv.a));
  word.style.opacity = wordOn;
  if (wordOn > 0) {
    if (state.word !== k) { state.word = k; word.textContent = STROKES[k]; word.style.fontSize = `${wordSizes[k]}px`; }
    const vol = volume(inStroke ? shownCycle : cycle);
    word.style.fontStretch = `${(52 + 98 * vol).toFixed(1)}%`;
    word.style.letterSpacing = `${(0.012 - 0.04 * vol).toFixed(3)}em`;
  }
  articles.forEach((a, i) => a.classList.toggle('is-on', i === k && st.a > 0.7));
  strokeButtons.forEach((b, i) => { b.classList.toggle('is-on', i === k); b.style.setProperty('--k', clamp((cycle - i * 180) / 180)); });
  if (st.a > 0 && sv.a < 1 && !small()) {
    drawPV(cycle, dark ? '#e9f4f8' : '#08242e');
    $('#pv-bar').textContent = Math.max(1, Math.round(pressure(cycle)));
    $('#pv-deg').textContent = Math.round(cycle);
  }

  // services
  const screens = sv.px / innerHeight;
  const idx = sv.a < 1 ? -1 : Math.min(SERVICES.length - 1, Math.floor((screens - INTRO) / STEP));
  setService(Math.max(-1, idx));
  const apart = smooth(-0.35, INTRO * 0.6, screens);
  $('#dots').classList.toggle('is-on', apart > 0.95 && idx < 0);

  // outgoing copy fades before it can slide under the transparent navigation
  fade(copy.hero, st.a);
  fade(copy.strokes, sv.a);
  fade(copy.services, clamp(1 - sec.after.getBoundingClientRect().top / innerHeight));

  drawLogo(state.angle);
  drawNav();

  if (!stage || state.hidden) return;
  const e = stage.engine;
  const V = views();
  let view = mixView(V.hero, V.stroke, smooth(0.1, 1, st.a));
  view = mixView(view, V.apart, smooth(0, 1, sv.a));
  if (idx >= 0) {
    view = serviceView(idx, V);
    if (!reduced.matches) view.az += Math.sin(now * 0.0005) * 0.28;
  }

  // the cut slides in from the front of the engine and backs out before it comes apart
  const cutIn = smooth(0.45, 1, st.a);
  const cutOut = smooth(0, 0.6, sv.a);
  const cut = cutIn - cutOut;
  e.setCut(cut > 0.001 ? lerp(-3.2, -1.5, cut) : null);
  const introEase = 1 - Math.pow(1 - state.intro, 3);
  e.explode(Math.max(apart, 1 - introEase));
  e.pose(state.angle);
  e.gas.update(shownCycle, now / 1000, smooth(0.85, 1, cut));
  e.focus(idx >= 0 ? [...SERVICES[idx].parts, ...(SERVICES[idx].with ?? [])] : null, dt);
  e.exhaustMaterial.emissiveIntensity = motor.heat * 0.55 + motor.flash * 0.5;
  stage.floor.material.opacity = 0.34 * (1 - Math.max(apart * 1.6, 1 - introEase));
  stage.floor.visible = stage.floor.material.opacity > 0.01;

  // vibration at high revs
  const shake = reduced.matches ? 0 : motor.throttle * 0.012 + clamp((motor.rpm - 850) / 6000) * 0.012;
  e.root.position.set(0, Math.sin(now * 0.09) * shake, Math.cos(now * 0.113) * shake);
  e.root.rotation.x = Math.sin(now * 0.071) * shake * 0.35;

  // orbit by finger or mouse
  const o = stage.orbit;
  if (!drag) {
    o.az += o.vaz * dt;
    o.vaz = damp(o.vaz, 0, 2.6, dt);
    const back = inStroke || idx >= 0 ? 3 : st.a > 0.05 ? 5 : 0;
    if (back && Math.abs(o.vaz) < 0.3) o.az = damp(o.az, 0, back, dt);
    if (back) o.el = damp(o.el, 0, back, dt);
  }
  stage.aim(view, reduced.matches ? 1 : dt);

  if (apart > 0.9 && idx < 0) {
    const pt = { x: 0, y: 0 };
    dots.forEach((d, i) => { stage.project(...SERVICES[i].dot, pt); d.style.transform = `translate(${pt.x.toFixed(1)}px, ${pt.y.toFixed(1)}px)`; });
  }
  stage.render();
}

// ---------------------------------------------------------------- small things driven by the crank
const piston = $('#logo-piston');
const rod = $('#logo-rod');
const pin = $('#logo-pin');
function drawLogo(deg) {
  const a = (deg * Math.PI) / 180;
  const [x, y] = [15 + Math.sin(a) * 5.5, 34 - Math.cos(a) * 5.5];
  const top = 34 - pinHeight(deg) * (5.5 / 0.42);
  piston.setAttribute('transform', `translate(0 ${(top - 4).toFixed(2)})`);
  rod.setAttribute('x2', x); rod.setAttribute('y2', y); rod.setAttribute('y1', top);
  pin.setAttribute('cx', x); pin.setAttribute('cy', y);
}
const bands = [...document.querySelectorAll('[data-nav]')];
const navLinks = [...document.querySelectorAll('#menu a')];
const themeColor = $('meta[name="theme-color"]');
function drawNav() {
  const tint = state.band?.dataset.nav === 'stage' || !state.band ? state.bg : state.band.dataset.nav;
  if (tint !== state.tint) { state.tint = tint; themeColor.content = tint; }
  const under = bands.findLast((s) => s.getBoundingClientRect().top <= 36) ?? bands[0];
  if (under === state.band) return;
  state.band = under;
  const live = under.dataset.nav === 'stage';
  nav.style.setProperty('--nav-bg', live ? 'transparent' : under.dataset.nav);
  for (const a of navLinks) a.toggleAttribute('aria-current', a.hash === `#${under.id}`);
  nav.style.setProperty('--nav-fg', live ? 'var(--fg)' : under.dataset.tone === 'light' ? '#e9f4f8' : '#08242e');
}

// ---------------------------------------------------------------- mouse and touch on the scene
let drag = null;
if (stage) {
  const c = stage.canvas;
  c.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 }; c.setPointerCapture(e.pointerId); c.classList.add('is-drag'); });
  c.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    const now = performance.now();
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved > 40) $('#hint').classList.add('is-gone');
    stage.orbit.az -= dx * 0.0075;
    if (e.pointerType === 'mouse') stage.orbit.el = clamp(stage.orbit.el + dy * 0.005, -0.7, 0.9);
    stage.orbit.vaz = clamp((-dx * 0.0075) / Math.max(0.008, (now - drag.t) / 1000), -7, 7);
    Object.assign(drag, { x: e.clientX, y: e.clientY, t: now });
  });
  const end = (e) => {
    if (!drag) return;
    if (performance.now() - drag.t > 90 || reduced.matches) stage.orbit.vaz = 0;
    // clicking a part of the exploded engine selects its service
    if (e.type === 'pointerup' && drag.moved < 6 && stage.engine.exploded > 0.95 && state.service < 0) {
      const part = stage.pick(e.clientX, e.clientY);
      const i = SERVICES.findIndex((s) => s.parts.includes(part));
      if (i >= 0) goService(i);
    }
    drag = null;
    c.classList.remove('is-drag');
  };
  c.addEventListener('pointerup', end);
  c.addEventListener('pointercancel', end);
}

// ---------------------------------------------------------------- start
const onResize = () => { stage?.resize(); fitWord(); measure(); state.service = -2; };
addEventListener('resize', onResize);
document.fonts?.ready.then(() => { fitWord(); measure(); });
fitWord();
measure();

let last = 0;
const pace = { n: 0, sum: 0 };
function loop(now) {
  const gap = now - last;
  last = now;
  frame(clamp(gap / 1000, 0.001, 0.05), now);
  // If the device cannot keep up, drop resolution first and shadows second.
  if (stage && !state.hidden && gap < 400) {
    pace.sum += gap;
    if (++pace.n === 45) {
      const avg = pace.sum / 45;
      pace.n = pace.sum = 0;
      if (avg > 23) {
        if (stage.ratio > 1) stage.setQuality(Math.max(1, stage.ratio * 0.75));
        else if (stage.key.castShadow) stage.key.castShadow = false;
        else if (stage.ratio > 0.7) stage.setQuality(stage.ratio * 0.85);
      }
    }
  }
  requestAnimationFrame(loop);
}
if (import.meta.env.DEV && location.search.includes('stop')) {
  window.app = { frame, state, stage, motor };
} else {
  requestAnimationFrame((t) => { last = t; loop(t); });
}
