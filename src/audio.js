// All sound is synthesised in the browser, there are no audio files.
const SR = 44100;
let ctx = null;
let master = null;
let muted = false;

function boot() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.8;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  master.connect(limiter).connect(ctx.destination);
  return ctx;
}
export function wake() {
  const c = boot();
  if (c?.state === 'suspended') c.resume().catch(() => {});
  return c;
}
export const sleep = () => { if (ctx?.state === 'running') ctx.suspend().catch(() => {}); };
export function setMuted(m) {
  muted = m;
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.03);
}

const toBuffer = (data) => {
  const b = ctx.createBuffer(1, data.length, SR);
  b.copyToChannel(data, 0);
  return b;
};
const normalize = (d, peak = 0.9) => {
  let m = 0;
  for (const v of d) m = Math.max(m, Math.abs(v));
  for (let i = 0; i < d.length; i++) d[i] *= peak / (m || 1);
  return d;
};
/** Adds an event that wraps around the loop end, so the loop never clicks. */
const stampInto = (d, at, len, fn) => {
  for (let i = 0; i < len; i++) d[(Math.floor(at) + i) % d.length] += fn(i / SR, i);
};
function lowpass(d, hz) {
  const k = 1 - Math.exp((-2 * Math.PI * hz) / SR);
  let y = 0;
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < d.length; i++) { y += (d[i] - y) * k; if (pass) d[i] = y; }
  return d;
}
function band(d, lo, hi) {
  const a = lowpass(Float32Array.from(d), hi);
  const b = lowpass(Float32Array.from(d), lo);
  return a.map((v, i) => v - b[i]);
}
const noise = (n) => Float32Array.from({ length: n }, () => Math.random() * 2 - 1);

/** Engine loop: four firings per cycle, every cylinder slightly different. */
function engineLoop(rpm, cycles) {
  const cyc = Math.round((SR * 120) / rpm);
  const d = new Float32Array(cyc * cycles);
  const bias = [1, 0.86, 1.08, 0.92];
  const base = rpm < 1500 ? 58 : 92;
  for (let c = 0; c < cycles; c++) {
    for (let k = 0; k < 4; k++) {
      const amp = bias[k] * (0.9 + Math.random() * 0.2);
      const at = c * cyc + ((k + (Math.random() - 0.5) * 0.03) * cyc) / 4;
      stampInto(d, at, Math.floor(cyc * 0.42), (t) => {
        const e = Math.exp(-t * (rpm < 1500 ? 26 : 62));
        return amp * e * (Math.sin(2 * Math.PI * base * t) + 0.55 * Math.sin(2 * Math.PI * base * 2.02 * t + 0.6) + 0.3 * Math.sin(2 * Math.PI * base * 3.9 * t) + (Math.random() - 0.5) * 0.7 * Math.exp(-t * 90));
      });
    }
  }
  return normalize(d);
}

let motor = null;
export const engineSound = {
  start() {
    if (!wake()) return;
    if (!motor) {
      const mix = ctx.createGain();
      const shaper = ctx.createWaveShaper();
      shaper.curve = Float32Array.from({ length: 1024 }, (_, i) => Math.tanh(((i / 511.5) - 1) * 2.4));
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      const out = ctx.createGain();
      out.gain.value = 0;
      mix.connect(shaper).connect(filter).connect(out).connect(master);
      const layer = (rpm, n) => {
        const src = ctx.createBufferSource();
        src.buffer = toBuffer(engineLoop(rpm, n));
        src.loop = true;
        const gain = ctx.createGain();
        src.connect(gain).connect(mix);
        src.start();
        return { src, gain, rpm };
      };
      motor = { low: layer(850, 10), high: layer(3400, 24), filter, out };
    }
    this.on = true;
  },
  update(rpm, throttle, level) {
    if (!motor) return;
    const t = ctx.currentTime;
    const x = Math.min(1, Math.max(0, (rpm - 1400) / 1800));
    for (const l of [motor.low, motor.high]) l.src.playbackRate.setTargetAtTime(rpm / l.rpm, t, 0.02);
    motor.low.gain.gain.setTargetAtTime(Math.cos((x * Math.PI) / 2), t, 0.03);
    motor.high.gain.gain.setTargetAtTime(Math.sin((x * Math.PI) / 2), t, 0.03);
    motor.filter.frequency.setTargetAtTime(420 + throttle * 3600 + rpm * 0.18, t, 0.04);
    motor.out.gain.setTargetAtTime(level * (0.3 + throttle * 0.28), t, 0.08);
  },
};

function burst({ hz = 1800, q = 1.5, len = 0.06, gain = 0.4, tone = 0 }) {
  if (!ctx || muted) return;
  const src = ctx.createBufferSource();
  const n = Math.floor(SR * len);
  const d = noise(n);
  for (let i = 0; i < n; i++) d[i] = (d[i] * (tone ? 0.4 : 1) + (tone ? Math.sin((2 * Math.PI * tone * i) / SR) : 0)) * Math.exp((-6 * i) / n);
  src.buffer = toBuffer(d);
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = hz;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(master);
  src.start();
}
export const pop = () => burst({ hz: 240 + Math.random() * 260, q: 0.8, len: 0.09, gain: 1.6 });
/** Soft thud when scrolling past the ignition point. */
export const ignite = () => { if (ctx?.state === 'running') burst({ hz: 190, q: 0.7, len: 0.22, gain: 1.5, tone: 62 }); };
export const ratchet = () => burst({ hz: 3200, q: 3, len: 0.022, gain: 0.5 });
export const clack = () => { burst({ hz: 1500, q: 2, len: 0.12, gain: 1.6, tone: 1250 }); setTimeout(() => burst({ hz: 900, q: 2, len: 0.16, gain: 1.3, tone: 640 }), 45); };
export const thump = () => burst({ hz: 130, q: 0.9, len: 0.16, gain: 2.4, tone: 88 });

// ---------------------------------------------------------------- fault sounds
const SECONDS = 3;
const makers = {
  belt() {
    const n = SR * SECONDS;
    const d = new Float32Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const slip = Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * (14 / SECONDS) * t), 2);
      const slow = 0.55 + 0.45 * Math.sin((2 * Math.PI * t) / SECONDS - 1.2);
      ph += (2 * Math.PI * (2050 + 260 * slip + 60 * Math.sin(2 * Math.PI * 31 * t))) / SR;
      d[i] = (Math.sin(ph) + 0.5 * Math.sin(ph * 2) + 0.28 * Math.sin(ph * 3)) * (0.12 + slip) * slow * 0.55 + (Math.random() - 0.5) * 0.12 * slip;
    }
    return normalize(d, 0.55);
  },
  tappet() {
    const n = SR * SECONDS;
    const d = new Float32Array(n);
    const hits = 24;
    for (let k = 0; k < hits; k++) {
      const amp = [1, 0.25, 0.7, 0.2][k % 4] * (0.85 + Math.random() * 0.3);
      stampInto(d, ((k + (Math.random() - 0.5) * 0.05) / hits) * n, SR * 0.05, (t) => amp * Math.exp(-t * 170) * (Math.sin(2 * Math.PI * 2400 * t) + 0.7 * Math.sin(2 * Math.PI * 3710 * t) + (Math.random() - 0.5)));
      stampInto(d, (k / hits) * n, SR * 0.11, (t) => 0.3 * Math.exp(-t * 30) * Math.sin(2 * Math.PI * 62 * t));
    }
    return normalize(d, 0.85);
  },
  bearing() {
    const n = SR * SECONDS;
    const hum = band(noise(n), 60, 260);
    const d = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const w = 0.62 + 0.38 * Math.sin(2 * Math.PI * (22 / SECONDS) * t);
      d[i] = (hum[i] * 5 + 0.5 * Math.sin(2 * Math.PI * 112 * t) + 0.3 * Math.sin(2 * Math.PI * 224 * t) + 0.16 * Math.sin(2 * Math.PI * 337 * t)) * w;
    }
    return normalize(d, 0.95);
  },
  brake() {
    const n = SR * SECONDS;
    const hi = band(noise(n), 1500, 5200);
    const lo = band(noise(n), 220, 700);
    const d = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const turn = Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * (7 / SECONDS) * t), 1.6);
      const grit = 0.6 + 0.4 * Math.sign(Math.sin(2 * Math.PI * 61 * t));
      d[i] = (hi[i] * 1.5 * grit + lo[i] * 1.7) * (0.12 + turn) + 0.09 * turn * Math.sin(2 * Math.PI * 1720 * t);
    }
    return normalize(d, 0.75);
  },
  exhaust() {
    const n = SR * SECONDS;
    const d = new Float32Array(n);
    const hits = 48;
    for (let k = 0; k < hits; k++) {
      const amp = k % 4 === 0 ? 1.25 : 0.7;
      stampInto(d, ((k + (Math.random() - 0.5) * 0.12) / hits) * n, SR * 0.09, (t) => amp * (Math.exp(-t * 34) * Math.sin(2 * Math.PI * 74 * t) + (Math.random() - 0.5) * 1.5 * Math.exp(-t * 75)));
    }
    return normalize(lowpass(d, 1500), 0.95);
  },
};
const cache = {};
export const faultData = (id) => (cache[id] ??= makers[id]());

let current = null;
/** Returns a playback clock in seconds. Without Web Audio the scope still draws. */
export function playFault(id) {
  stopFault();
  const data = faultData(id);
  const c = wake();
  const t0 = performance.now();
  if (c) {
    const src = c.createBufferSource();
    src.buffer = toBuffer(data);
    src.loop = true;
    const g = c.createGain();
    g.gain.setValueAtTime(0, c.currentTime);
    g.gain.linearRampToValueAtTime(0.55, c.currentTime + 0.05);
    src.connect(g).connect(master);
    src.start();
    current = { src, g };
  }
  return () => ((performance.now() - t0) / 1000) % SECONDS;
}
export function stopFault() {
  if (!current) return;
  current.g.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
  current.src.stop(ctx.currentTime + 0.2);
  current = null;
}
export { SECONDS, SR };
