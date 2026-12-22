import { SERVICES } from '../data.js';
import { $, clamp, glue, zl } from '../util.js';
import { isOpenDay } from '../calendar.js';
import { clack, ratchet, thump, wake } from '../audio.js';

const TARGET = 110;

export function initBooking() {
  const form = $('#form');
  const select = $('#f-service');
  select.innerHTML = '<option value="diagnoza">Diagnoza, nie wiem co się dzieje</option>' + SERVICES.map((s) => `<option value="${s.id}">${s.name}</option>`).join('');

  const days = [];
  for (let i = 1; days.length < 6; i++) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + i);
    if (isOpenDay(d)) days.push(d);
  }
  const short = new Intl.DateTimeFormat('pl', { weekday: 'short' });
  const dm = new Intl.DateTimeFormat('pl', { day: 'numeric', month: 'numeric' });
  const long = new Intl.DateTimeFormat('pl', { weekday: 'long', day: 'numeric', month: 'long' });
  $('#days').innerHTML = days.map((d, i) => `<label><input type="radio" name="day" id="day-${i}" value="${i}" ${i ? '' : 'checked'}><span>${short.format(d)}<br>${dm.format(d)}</span></label>`).join('');
  let hour = null;
  const drawHours = () => {
    const i = +form.elements.day.value;
    const d = days[i];
    const all = d.getDay() === 6 ? ['8:00', '9:30', '11:00'] : ['7:30', '9:00', '10:30', '12:00', '13:30', '15:00'];
    const taken = (k) => (d.getDate() * 7 + k * 5) % 4 === 0;
    const free = all.filter((_, k) => !taken(k));
    if (!free.includes(hour)) hour = free[0];
    $('#hours').innerHTML = all.map((h, k) => `<label><input type="radio" name="hour" id="hour-${k}" value="${h}" ${taken(k) ? 'disabled' : ''} ${h === hour ? 'checked' : ''}><span>${h}</span></label>`).join('');
  };
  drawHours();

  const plate = $('#f-plate');
  const phone = $('#f-phone');
  const fill = () => {
    const s = SERVICES.find((q) => q.id === select.value);
    $('#t-plate').textContent = plate.value.trim().toUpperCase() || 'jeszcze bez numeru';
    $('#t-service').textContent = s ? s.name : 'Diagnoza';
    $('#t-price').textContent = zl(s ? s.price : 150);
    $('#t-when').textContent = `${long.format(days[+form.elements.day.value])}, ${hour}`;
  };
  form.addEventListener('input', (e) => {
    if (e.target.name === 'day') drawHours();
    if (e.target.name === 'hour') hour = e.target.value;
    if (e.target === plate) {
      const p = plate.selectionStart;
      plate.value = plate.value.toUpperCase().replace(/[^A-Z0-9 ]/g, '');
      plate.setSelectionRange(p, p);
    }
    if (e.target === phone && phone.selectionStart === phone.value.length) {
      const plus = phone.value.trimStart().startsWith('+');
      const d = phone.value.replace(/\D/g, '').slice(0, plus ? 11 : 9);
      phone.value = plus ? `+${[d.slice(0, 2), d.slice(2, 5), d.slice(5, 8), d.slice(8)].filter(Boolean).join(' ')}` : d.replace(/(\d{3})(?=\d)/g, '$1 ');
    }
    if (e.target === plate || e.target === phone) check(e.target, false);
    if (done) reopen();
    fill();
  });
  form.addEventListener('submit', (e) => e.preventDefault());

  const rules = new Map([
    [plate, () => (/^[A-Z]{1,3}[A-Z0-9]{3,5}$/.test(plate.value.replace(/\s/g, '')) ? '' : 'Wpisz numer z tablicy, na przykład EL 4S725.')],
    [phone, () => (phone.value.replace(/\D/g, '').replace(/^48(?=\d{9}$)/, '').length === 9 ? '' : 'Wpisz 9 cyfr, żebyśmy mogli potwierdzić termin.')],
  ]);
  function check(el, loud) {
    const out = document.getElementById(el.getAttribute('aria-describedby'));
    const msg = rules.get(el)();
    if (loud || !msg) out.textContent = msg;
    el.toggleAttribute('aria-invalid', Boolean(out.textContent));
    return !msg;
  }

  // ---------------------------------------------------------------- torque wrench
  const svg = $('#wrench');
  const nm = $('#nm');
  const hint = $('#torque-hint');
  const notches = Array.from({ length: 23 }, (_, i) => {
    const a = (-220 + i * 12) * (Math.PI / 180);
    const r = i % 2 ? 132 : 126;
    return `<path data-i="${i * 5}" d="M${Math.cos(a) * r} ${Math.sin(a) * r}L${Math.cos(a) * 142} ${Math.sin(a) * 142}"/>`;
  }).join('');
  const hex = (r) => Array.from({ length: 6 }, (_, i) => `${Math.cos((i * Math.PI) / 3) * r},${Math.sin((i * Math.PI) / 3) * r}`).join(' ');
  svg.innerHTML = `
    <circle r="112" fill="#8fb4c5"/><circle r="66" fill="#17475a"/><circle r="58" fill="#d9e2e6"/>
    <g class="notches" stroke="#08242e" stroke-opacity=".28" stroke-width="5" stroke-linecap="round">${notches}</g>
    <g id="nut"><polygon points="${hex(40)}" fill="#d8b45e" stroke="#8d6d22" stroke-width="3" stroke-linejoin="round"/><circle r="22" fill="#f0d58f"/><path d="M-9-7h18M-9 0h18M-9 7h18" stroke="#8d6d22" stroke-width="2.5"/></g>
    <g id="handle"><path d="M-14-42 -20-60a62 62 0 0 0 40 0L14-42a44 44 0 0 1-28 0z" fill="#08242e"/><circle r="50" fill="none" stroke="#08242e" stroke-width="13"/><path d="M-9-54h18v62-62z" fill="#08242e"/><rect x="-8" y="-104" width="16" height="54" fill="#5f7480"/><rect x="-13" y="-148" width="26" height="54" rx="8" fill="#cf141c"/><path d="M-13-134h26M-13-124h26M-13-114h26" stroke="#8d0a10" stroke-width="3"/></g>`;
  const nut = $('#nut');
  const handle = $('#handle');
  const marks = [...svg.querySelectorAll('.notches path')];

  let torque = 0;
  let nutAngle = 0;
  let handleAngle = 55;
  let grab = null;
  let done = false;
  let lastTick = 0;
  const paint = () => {
    nut.setAttribute('transform', `rotate(${nutAngle})`);
    handle.setAttribute('transform', `rotate(${handleAngle})`);
    nm.textContent = Math.round(torque);
    svg.setAttribute('aria-valuenow', Math.round(torque));
    for (const m of marks) {
      const on = torque >= +m.dataset.i && torque > 0;
      m.setAttribute('stroke', on ? '#cf141c' : '#08242e');
      m.setAttribute('stroke-opacity', on ? 1 : 0.28);
    }
  };
  const turn = (deg) => {
    if (done) return;
    handleAngle += deg;
    if (deg > 0) {
      nutAngle += deg;
      torque = Math.min(TARGET, torque + deg * (0.34 - 0.14 * (torque / TARGET)));
      if (torque >= TARGET) return finish();
    }
    lastTick += Math.abs(deg);
    if (deg < 0 && lastTick > 12) { lastTick = 0; ratchet(); }
    paint();
  };
  const pointerAngle = (e) => {
    const r = svg.getBoundingClientRect();
    return (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) / Math.PI;
  };
  svg.addEventListener('pointerdown', (e) => { wake(); if (done) return; svg.setPointerCapture(e.pointerId); grab = pointerAngle(e); });
  svg.addEventListener('pointermove', (e) => {
    if (grab === null) return;
    const a = pointerAngle(e);
    const d = ((a - grab + 540) % 360) - 180;
    grab = a;
    turn(clamp(d, -40, 40));
  });
  for (const t of ['pointerup', 'pointercancel']) svg.addEventListener(t, () => { grab = null; });
  svg.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 20, ArrowUp: 20, Enter: 40, ' ': 40, ArrowLeft: -20, ArrowDown: -20 }[e.key];
    if (!d) return;
    e.preventDefault();
    wake();
    turn(d);
  });

  function reopen() {
    done = false;
    torque = 0;
    $('#ticket').classList.remove('is-done');
    hint.textContent = glue('Dane się zmieniły. Dokręć jeszcze raz, żeby potwierdzić nowy termin.');
    $('#book').hidden = false;
    paint();
  }
  function finish() {
    grab = null;
    const bad = [...rules.keys()].filter((el) => !check(el, true));
    if (bad.length) {
      torque = Math.min(torque, 60);
      paint();
      hint.textContent = glue('Zanim dokręcisz do końca, uzupełnij dane w formularzu.');
      bad[0].focus();
      return;
    }
    done = true;
    torque = TARGET;
    handleAngle += 9; // the wrench "breaks" a few degrees once it reaches the set torque
    paint();
    clack();
    navigator.vibrate?.([18, 40, 30]);
    fill();
    setTimeout(() => { $('#ticket').classList.add('is-done'); setTimeout(thump, 200); }, 320);
    hint.textContent = glue(`Zarezerwowane: ${$('#t-when').textContent}. To wersja pokazowa, więc nic nie zostało wysłane.`);
    $('#book').hidden = true;
  }
  $('#book').addEventListener('click', () => { wake(); finish(); });
  paint();
  fill();

  return { choose(id) { if (done) reopen(); select.value = id; fill(); } };
}
