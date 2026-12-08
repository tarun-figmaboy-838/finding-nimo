// Original synthesized sound effects (no downloaded files, zero bytes of audio
// assets). Each function schedules its own nodes and cleans up after itself.
import { audio } from './engine.js';

const ok = () => audio.ctx && audio.running;
const T = (d = 0) => audio.now + d;
const rnd = (a, b) => a + Math.random() * (b - a);

function out(gain = 1, pan = 0, dest) {
  const ctx = audio.ctx;
  const g = ctx.createGain();
  g.gain.value = gain;
  if (pan && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p).connect(dest || audio.sfx);
  } else g.connect(dest || audio.sfx);
  return g;
}

function env(param, t, a, hold, rel, peak, floor = 0.0001) {
  param.cancelScheduledValues(t);
  param.setValueAtTime(floor, t);
  param.linearRampToValueAtTime(peak, t + a);
  param.setValueAtTime(peak, t + a + hold);
  param.exponentialRampToValueAtTime(floor, t + a + hold + rel);
}

function tone({ type = 'sine', f = 440, f2 = null, t = 0, a = 0.005, hold = 0, rel = 0.2, peak = 0.25, pan = 0, curve = 'exp', vib = 0, vibRate = 6, dest, filter }) {
  const ctx = audio.ctx;
  const t0 = T(t);
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t0);
  const dur = a + hold + rel;
  if (f2 !== null) {
    if (curve === 'exp') o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
    else o.frequency.linearRampToValueAtTime(f2, t0 + dur);
  }
  if (vib) {
    const l = ctx.createOscillator();
    const lg = ctx.createGain();
    l.frequency.value = vibRate;
    lg.gain.value = vib;
    l.connect(lg).connect(o.frequency);
    l.start(t0);
    l.stop(t0 + dur + 0.05);
  }
  const g = ctx.createGain();
  env(g.gain, t0, a, hold, rel, peak);
  let node = o;
  if (filter) {
    const fl = ctx.createBiquadFilter();
    fl.type = filter.type || 'lowpass';
    fl.frequency.value = filter.f || 2000;
    fl.Q.value = filter.q || 0.7;
    o.connect(fl);
    node = fl;
  }
  node.connect(g).connect(out(1, pan, dest));
  o.start(t0);
  o.stop(t0 + dur + 0.05);
  return o;
}

function noise({ t = 0, a = 0.005, hold = 0, rel = 0.2, peak = 0.2, type = 'bandpass', f = 1000, f2 = null, q = 1, pan = 0 }) {
  const ctx = audio.ctx;
  const t0 = T(t);
  const src = ctx.createBufferSource();
  src.buffer = audio.noise();
  src.loop = true;
  const fl = ctx.createBiquadFilter();
  fl.type = type;
  fl.frequency.setValueAtTime(f, t0);
  fl.Q.value = q;
  const dur = a + hold + rel;
  if (f2 !== null) fl.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t0 + dur);
  const g = ctx.createGain();
  env(g.gain, t0, a, hold, rel, peak);
  src.connect(fl).connect(g).connect(out(1, pan));
  src.start(t0, Math.random());
  src.stop(t0 + dur + 0.05);
  return { src, fl, g };
}

const midi = (m) => 440 * 2 ** ((m - 69) / 12);

function bell(m, t = 0, peak = 0.12, rel = 0.9, pan = 0) {
  tone({ f: midi(m), t, a: 0.003, rel, peak, pan });
  tone({ f: midi(m) * 2.76, t, a: 0.002, rel: rel * 0.35, peak: peak * 0.25, pan });
  tone({ type: 'triangle', f: midi(m) * 2, t, a: 0.002, rel: rel * 0.5, peak: peak * 0.2, pan });
}

export const sfx = {
  // ---------- UI ----------
  hover() {
    if (!ok()) return;
    tone({ f: 1400, f2: 1700, rel: 0.05, peak: 0.035 });
  },
  select() {
    if (!ok()) return;
    tone({ f: 620, f2: 980, rel: 0.09, peak: 0.16 });
    tone({ type: 'triangle', f: 1960, rel: 0.05, peak: 0.05, t: 0.01 });
  },
  deselect() {
    if (!ok()) return;
    tone({ f: 800, f2: 520, rel: 0.08, peak: 0.1 });
  },
  press() {
    if (!ok()) return;
    tone({ f: 300, f2: 520, rel: 0.08, peak: 0.16 });
    noise({ f: 2500, rel: 0.03, peak: 0.05, type: 'highpass' });
  },
  panel() {
    if (!ok()) return;
    noise({ f: 600, f2: 2400, a: 0.08, rel: 0.18, peak: 0.05, q: 0.8 });
  },
  tick() {
    if (!ok()) return;
    tone({ type: 'triangle', f: 1800, rel: 0.03, peak: 0.05 });
  },

  // ---------- water & world ----------
  bubble(pan = 0) {
    if (!ok()) return;
    const f = rnd(350, 700);
    tone({ f, f2: f * rnd(2, 2.8), rel: rnd(0.05, 0.09), peak: rnd(0.05, 0.1), pan });
  },
  bubbles(n = 5, spread = 0.6) {
    if (!ok()) return;
    for (let i = 0; i < n; i++) {
      const f = rnd(300, 800);
      tone({ f, f2: f * rnd(1.8, 2.8), t: rnd(0, spread), rel: rnd(0.04, 0.08), peak: rnd(0.04, 0.09), pan: rnd(-0.5, 0.5) });
    }
  },
  splash(big = 1) {
    if (!ok()) return;
    noise({ type: 'lowpass', f: 4000, f2: 500, a: 0.005, rel: 0.55 * big, peak: 0.42 * big, q: 0.5 });
    noise({ type: 'bandpass', f: 1800, f2: 700, a: 0.01, rel: 0.3, peak: 0.18 * big, q: 1.2 });
    tone({ f: 140, f2: 55, rel: 0.25, peak: 0.25 * big });
    this.bubbles(6, 0.7);
  },
  drip(pan = 0) {
    if (!ok()) return;
    const f = rnd(900, 1500);
    tone({ f, f2: f * 1.9, rel: 0.06, peak: 0.05, pan });
  },
  swim() {
    if (!ok()) return;
    noise({ type: 'bandpass', f: 700, f2: 1500, a: 0.04, rel: 0.12, peak: 0.05, q: 1.5 });
  },
  slip() {
    if (!ok()) return;
    tone({ f: 900, f2: 2100, a: 0.005, rel: 0.22, peak: 0.12, vib: 60, vibRate: 32, curve: 'lin' });
    tone({ type: 'triangle', f: 2100, f2: 700, t: 0.22, rel: 0.18, peak: 0.08 });
    noise({ type: 'highpass', f: 3000, rel: 0.12, peak: 0.06, t: 0.05 });
  },
  whistleUp(dur = 0.9) {
    if (!ok()) return;
    tone({ f: 480, f2: 1700, a: 0.03, hold: dur * 0.6, rel: dur * 0.4, peak: 0.13, vib: 18, vibRate: 7, curve: 'lin' });
  },
  whistleDown(dur = 0.8) {
    if (!ok()) return;
    tone({ f: 1500, f2: 380, a: 0.03, hold: dur * 0.6, rel: dur * 0.4, peak: 0.12, vib: 16, vibRate: 7, curve: 'lin' });
  },
  sting() {
    if (!ok()) return;
    // comic "dun-DUN!" brass stab
    for (const [d, chord, p] of [[0, [55, 58, 62], 0.09], [0.2, [54, 57, 61, 66], 0.12]]) {
      for (const m of chord) {
        tone({ type: 'sawtooth', f: midi(m), t: d, a: 0.01, hold: 0.06, rel: 0.25, peak: p, filter: { f: 1600, q: 1 } });
      }
    }
  },
  swirl(dur = 1.8) {
    if (!ok()) return;
    const n = noise({ type: 'bandpass', f: 300, a: 0.3, hold: dur - 0.6, rel: 0.4, peak: 0.22, q: 2 });
    const ctx = audio.ctx;
    const l = ctx.createOscillator();
    const lg = ctx.createGain();
    l.frequency.value = 3.2;
    lg.gain.value = 500;
    l.connect(lg).connect(n.fl.frequency);
    n.fl.frequency.linearRampToValueAtTime(1300, T(dur));
    l.start(T());
    l.stop(T(dur + 0.1));
    tone({ f: 200, f2: 700, a: 0.2, hold: dur * 0.5, rel: dur * 0.4, peak: 0.06, vib: 40, vibRate: 3.2 });
  },
  whoosh(dur = 0.9, down = true) {
    if (!ok()) return;
    noise({ type: 'bandpass', f: down ? 2400 : 300, f2: down ? 250 : 2200, a: dur * 0.3, rel: dur * 0.7, peak: 0.28, q: 1.4 });
    tone({ f: down ? 700 : 150, f2: down ? 120 : 600, a: dur * 0.2, rel: dur * 0.8, peak: 0.05 });
  },
  valve(turns = 1) {
    if (!ok()) return;
    const n = Math.round(6 * turns);
    for (let i = 0; i < n; i++) {
      noise({ type: 'highpass', f: 2800, t: i * 0.075, rel: 0.03, peak: 0.12 });
      tone({ type: 'square', f: 180, t: i * 0.075, rel: 0.025, peak: 0.03, filter: { f: 900 } });
    }
    tone({ f: 1250, f2: 1450, a: 0.05, hold: 0.1, rel: 0.25, peak: 0.035, vib: 25, vibRate: 11 });
  },
  clank() {
    if (!ok()) return;
    tone({ f: 110, f2: 50, rel: 0.22, peak: 0.3 });
    noise({ type: 'lowpass', f: 1400, rel: 0.12, peak: 0.18 });
    tone({ type: 'triangle', f: 640, rel: 0.6, peak: 0.07 });
    tone({ type: 'triangle', f: 1017, rel: 0.45, peak: 0.04 });
  },
  unlock() {
    if (!ok()) return;
    noise({ type: 'highpass', f: 3200, rel: 0.03, peak: 0.16 });
    noise({ type: 'highpass', f: 2600, t: 0.09, rel: 0.04, peak: 0.16 });
    tone({ type: 'triangle', f: 160, f2: 80, t: 0.09, rel: 0.15, peak: 0.2 });
    bell(84, 0.16, 0.08, 0.6);
  },
  gate() {
    if (!ok()) return;
    noise({ type: 'lowpass', f: 300, f2: 900, a: 0.15, hold: 0.5, rel: 0.4, peak: 0.18, q: 3 });
    tone({ type: 'sawtooth', f: 70, f2: 95, a: 0.1, hold: 0.6, rel: 0.3, peak: 0.05, filter: { f: 400 } });
    this.clank();
  },
  gears(dur = 1) {
    if (!ok()) return;
    const n = Math.round(dur * 9);
    for (let i = 0; i < n; i++) tone({ type: 'triangle', f: rnd(500, 700), t: i * (dur / n), rel: 0.04, peak: 0.05 });
  },
  boing() {
    if (!ok()) return;
    tone({ f: 180, f2: 520, a: 0.01, rel: 0.5, peak: 0.18, vib: 30, vibRate: 14 });
  },
  squeak() {
    if (!ok()) return;
    tone({ f: 1100, f2: 1500, a: 0.01, hold: 0.05, rel: 0.1, peak: 0.1, vib: 50, vibRate: 25, curve: 'lin' });
    tone({ f: 1500, f2: 1050, t: 0.17, a: 0.01, hold: 0.04, rel: 0.1, peak: 0.08, vib: 50, vibRate: 25, curve: 'lin' });
  },
  dizzy() {
    if (!ok()) return;
    for (let i = 0; i < 5; i++) tone({ f: 1800 + (i % 2) * 300, t: i * 0.11, rel: 0.08, peak: 0.04, vib: 80, vibRate: 30 });
  },

  /** Continuous filling sound. Returns stop(). */
  fill() {
    if (!ok()) return () => {};
    const ctx = audio.ctx;
    const t0 = T();
    const src = ctx.createBufferSource();
    src.buffer = audio.noise();
    src.loop = true;
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.value = 1500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.2);
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = 7;
    lg.gain.value = 0.05;
    lfo.connect(lg).connect(g.gain);
    src.connect(fl).connect(g).connect(out(1));
    src.start(t0);
    lfo.start(t0);
    const iv = setInterval(() => ok() && this.bubble(rnd(-0.3, 0.3)), 140);
    return () => {
      clearInterval(iv);
      const t = T();
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(0.0001, t, 0.08);
      src.stop(t + 0.5);
      lfo.stop(t + 0.5);
    };
  },
  /** Continuous draining gurgle. Returns stop(). */
  drain() {
    if (!ok()) return () => {};
    const ctx = audio.ctx;
    const t0 = T();
    const src = ctx.createBufferSource();
    src.buffer = audio.noise();
    src.loop = true;
    const fl = ctx.createBiquadFilter();
    fl.type = 'bandpass';
    fl.frequency.value = 420;
    fl.Q.value = 3;
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = 2.6;
    lg.gain.value = 220;
    lfo.connect(lg).connect(fl.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.3, t0 + 0.25);
    src.connect(fl).connect(g).connect(out(1));
    src.start(t0);
    lfo.start(t0);
    const iv = setInterval(() => ok() && tone({ f: rnd(160, 240), f2: rnd(70, 100), rel: 0.18, peak: 0.08 }), 330);
    return () => {
      clearInterval(iv);
      const t = T();
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(0.0001, t, 0.1);
      src.stop(t + 0.6);
      lfo.stop(t + 0.6);
    };
  },

  // ---------- feedback ----------
  correct() {
    if (!ok()) return;
    [72, 76, 79, 84].forEach((m, i) => bell(m, i * 0.075, 0.11, 0.8, -0.2 + i * 0.13));
  },
  gentleWrong() {
    if (!ok()) return;
    tone({ type: 'triangle', f: midi(64), t: 0, a: 0.01, hold: 0.05, rel: 0.18, peak: 0.12 });
    tone({ type: 'triangle', f: midi(60), t: 0.16, a: 0.01, hold: 0.08, rel: 0.25, peak: 0.12 });
  },
  hint() {
    if (!ok()) return;
    bell(79, 0, 0.06, 0.5);
    bell(83, 0.09, 0.05, 0.5);
  },
  sparkle() {
    if (!ok()) return;
    for (let i = 0; i < 6; i++) bell(88 + Math.floor(rnd(0, 8)), i * 0.05, 0.03, 0.4, rnd(-0.6, 0.6));
  },
  levelComplete() {
    if (!ok()) return;
    [67, 72, 76, 79].forEach((m, i) => bell(m, i * 0.09, 0.12, 0.7));
    [72, 76, 79, 84].forEach((m) => tone({ type: 'triangle', f: midi(m), t: 0.4, a: 0.02, hold: 0.3, rel: 0.8, peak: 0.05 }));
    this.sparkle();
  },

  // ---------- comedy ----------
  suspense() {
    if (!ok()) return;
    for (const m of [40, 41]) tone({ type: 'sawtooth', f: midi(m), a: 0.4, hold: 1.4, rel: 0.6, peak: 0.07, vib: 0, filter: { f: 500, q: 2 } });
    for (let i = 0; i < 3; i++) tone({ f: 60, f2: 40, t: i * 0.6, rel: 0.2, peak: 0.3 });
  },
  gulp() {
    if (!ok()) return;
    tone({ f: 380, f2: 70, a: 0.01, rel: 0.38, peak: 0.35 });
    noise({ type: 'lowpass', f: 900, f2: 200, a: 0.02, rel: 0.3, peak: 0.25 });
    tone({ f: 120, f2: 60, t: 0.25, rel: 0.2, peak: 0.25 });
  },
  hiccup() {
    if (!ok()) return;
    tone({ f: 380, f2: 1000, a: 0.005, rel: 0.09, peak: 0.25 });
    noise({ type: 'bandpass', f: 1200, rel: 0.05, peak: 0.1 });
  },
  burp() {
    if (!ok()) return;
    const ctx = audio.ctx;
    const t0 = T();
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(105, t0);
    o.frequency.linearRampToValueAtTime(80, t0 + 0.9);
    const l = ctx.createOscillator();
    const lg = ctx.createGain();
    l.frequency.value = 19;
    lg.gain.value = 28;
    l.connect(lg).connect(o.frequency);
    const fl = ctx.createBiquadFilter();
    fl.type = 'bandpass';
    fl.frequency.value = 600;
    fl.Q.value = 2.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.5, t0 + 0.08);
    g.gain.setValueAtTime(0.5, t0 + 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.0);
    o.connect(fl).connect(g).connect(out(1));
    o.start(t0);
    l.start(t0);
    o.stop(t0 + 1.05);
    l.stop(t0 + 1.05);
    this.bubbles(5, 0.5);
  },
  pop() {
    if (!ok()) return;
    tone({ f: 500, f2: 1300, rel: 0.06, peak: 0.22 });
    noise({ type: 'highpass', f: 2000, rel: 0.04, peak: 0.1 });
  },
  honk() {
    if (!ok()) return;
    tone({ type: 'square', f: 330, f2: 300, a: 0.01, hold: 0.1, rel: 0.1, peak: 0.06, filter: { f: 1200, q: 3 } });
  },
};
