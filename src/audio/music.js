// Original procedural music (no audio files): a tiny look-ahead step sequencer
// on the Web Audio clock. Each mood is a short looping arrangement (bass,
// chords, melody, light percussion); switching moods crossfades. The music
// bus is ducked automatically under voice-over by the engine.
import { audio } from './engine.js';

const midi = (m) => 440 * 2 ** ((m - 69) / 12);

// Instruments ---------------------------------------------------------------
function voice(dest, t, { f, type = 'triangle', a = 0.005, d = 0.25, peak = 0.2, f2, lp, detune = 0 }) {
  const ctx = audio.ctx;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (detune) o.detune.value = detune;
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  const gn = ctx.createGain();
  gn.gain.setValueAtTime(0.0001, t);
  gn.gain.linearRampToValueAtTime(peak, t + a);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  let node = o;
  if (lp) {
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.value = lp;
    o.connect(fl);
    node = fl;
  }
  node.connect(gn).connect(dest);
  o.start(t);
  o.stop(t + a + d + 0.05);
}

function hat(dest, t, peak = 0.05, d = 0.04) {
  const ctx = audio.ctx;
  const src = ctx.createBufferSource();
  src.buffer = audio.noise();
  const fl = ctx.createBiquadFilter();
  fl.type = 'highpass';
  fl.frequency.value = 7000;
  const gn = ctx.createGain();
  gn.gain.setValueAtTime(peak, t);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + d);
  src.connect(fl).connect(gn).connect(dest);
  src.start(t, Math.random());
  src.stop(t + d + 0.02);
}

function kick(dest, t, peak = 0.35) {
  voice(dest, t, { f: 120, f2: 42, type: 'sine', a: 0.002, d: 0.22, peak });
}

const INSTR = {
  pluck: (d, t, m, v = 1) => {
    voice(d, t, { f: midi(m), type: 'triangle', d: 0.32, peak: 0.12 * v });
    voice(d, t, { f: midi(m + 12), type: 'sine', d: 0.12, peak: 0.04 * v });
  },
  marimba: (d, t, m, v = 1) => {
    voice(d, t, { f: midi(m), type: 'sine', d: 0.42, peak: 0.16 * v });
    voice(d, t, { f: midi(m) * 4, type: 'sine', d: 0.05, peak: 0.05 * v });
  },
  bell: (d, t, m, v = 1) => {
    voice(d, t, { f: midi(m), type: 'sine', d: 0.9, peak: 0.07 * v });
    voice(d, t, { f: midi(m) * 2.76, type: 'sine', d: 0.3, peak: 0.02 * v });
  },
  steel: (d, t, m, v = 1) => {
    voice(d, t, { f: midi(m), type: 'sine', d: 0.5, peak: 0.12 * v });
    voice(d, t, { f: midi(m) * 2, type: 'sine', d: 0.25, peak: 0.05 * v });
    voice(d, t, { f: midi(m) * 3.01, type: 'sine', d: 0.12, peak: 0.025 * v });
  },
  bass: (d, t, m, v = 1) => voice(d, t, { f: midi(m), type: 'triangle', d: 0.28, peak: 0.2 * v, lp: 900 }),
  pizz: (d, t, m, v = 1) => voice(d, t, { f: midi(m), type: 'triangle', a: 0.003, d: 0.16, peak: 0.2 * v, lp: 1200 }),
  pad: (d, t, m, v = 1, len = 1.6) => {
    voice(d, t, { f: midi(m), type: 'sawtooth', a: 0.25, d: len, peak: 0.018 * v, lp: 1100, detune: -6 });
    voice(d, t, { f: midi(m), type: 'sawtooth', a: 0.25, d: len, peak: 0.018 * v, lp: 1100, detune: 6 });
  },
  pulse: (d, t, m, v = 1) => voice(d, t, { f: midi(m), type: 'square', a: 0.01, d: 0.5, peak: 0.05 * v, lp: 500 }),
};

// Arrangements: 16 steps per bar; each part is [step, note(s), velocity].
// chords: list of root notes per bar; melody per bar.
const SONGS = {
  bathroom: {
    bpm: 112, bars: 4, gain: 0.9,
    chords: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]],
    bass: [48, 45, 41, 43],
    bassPat: [0, 6, 8, 14],
    melody: [
      [[0, 76], [3, 79], [6, 76], [8, 74], [10, 72], [12, 74]],
      [[0, 72], [3, 76], [6, 72], [8, 69], [12, 72]],
      [[0, 69], [2, 72], [4, 77], [8, 76], [10, 74], [12, 72]],
      [[0, 74], [4, 71], [8, 74], [10, 77], [12, 79]],
    ],
    lead: 'marimba', hats: [2, 6, 10, 14], kick: [0, 8],
  },
  underground: {
    bpm: 96, bars: 4, gain: 0.85,
    chords: [[50, 53, 57], [48, 52, 55], [46, 50, 53], [48, 52, 57]],
    bass: [38, 36, 34, 36],
    bassPat: [0, 3, 6, 10, 12],
    bassInstr: 'pizz',
    melody: [
      [[0, 74], [6, 72], [8, 69], [14, 72]],
      [[0, 71], [8, 67], [12, 69]],
      [[0, 70], [4, 74], [8, 77], [12, 76]],
      [[0, 74], [8, 69]],
    ],
    lead: 'bell', hats: [4, 12], shaker: true,
  },
  puzzle: {
    bpm: 88, bars: 4, gain: 0.55,
    chords: [[53, 57, 60], [50, 53, 57], [46, 50, 53], [48, 52, 55]],
    bass: [41, 38, 34, 36],
    bassPat: [0, 8],
    arp: true,
    melody: [[], [], [[0, 72], [8, 69]], []],
    lead: 'pluck', hats: [],
  },
  ocean: {
    bpm: 116, bars: 4, gain: 0.9,
    chords: [[55, 59, 62], [60, 64, 67], [62, 66, 69], [55, 59, 62]],
    bass: [43, 48, 50, 43],
    bassPat: [0, 3, 8, 11, 14],
    melody: [
      [[0, 79], [2, 81], [4, 83], [6, 81], [8, 79], [12, 74]],
      [[0, 76], [3, 79], [6, 81], [8, 79], [12, 76]],
      [[0, 78], [2, 81], [4, 86], [8, 84], [10, 81], [12, 78]],
      [[0, 79], [4, 74], [6, 76], [8, 79]],
    ],
    lead: 'steel', hats: [2, 6, 10, 14], kick: [0, 7, 8], shaker: true,
  },
  suspense: {
    bpm: 72, bars: 2, gain: 0.8,
    chords: [[40, 46], [41, 47]],
    bass: [28, 29],
    bassPat: [0, 4, 8, 12],
    bassInstr: 'pulse',
    melody: [[], []],
    lead: 'bell', hats: [],
  },
};

class Music {
  constructor() {
    this.cur = null;
    this.timer = 0;
  }

  play(name, { fade = 1.2 } = {}) {
    if (!audio.ctx || !SONGS[name]) return;
    if (this.cur?.name === name) return;
    this.stop(fade);
    const ctx = audio.ctx;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, ctx.currentTime);
    out.gain.exponentialRampToValueAtTime(SONGS[name].gain, ctx.currentTime + fade);
    out.connect(audio.music);
    this.cur = { name, song: SONGS[name], out, step: 0, next: ctx.currentTime + 0.08 };
    if (!this.timer) this.timer = setInterval(() => this._schedule(), 40);
  }

  stop(fade = 0.8) {
    const c = this.cur;
    if (!c || !audio.ctx) return;
    const t = audio.ctx.currentTime;
    c.out.gain.cancelScheduledValues(t);
    c.out.gain.setValueAtTime(Math.max(0.0001, c.out.gain.value), t);
    c.out.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.05, fade));
    setTimeout(() => c.out.disconnect(), (fade + 0.3) * 1000);
    this.cur = null;
  }

  /** Comedic full stop (shark moment): cut the music instantly. */
  cut() {
    this.stop(0.06);
  }

  get playing() {
    return this.cur?.name || null;
  }

  _schedule() {
    const c = this.cur;
    if (!c || !audio.ctx) return;
    const ctx = audio.ctx;
    if (ctx.state !== 'running') {
      c.next = Math.max(c.next, ctx.currentTime + 0.05);
      return;
    }
    const S = c.song;
    const stepDur = 60 / S.bpm / 4;
    if (c.next < ctx.currentTime - 0.2) c.next = ctx.currentTime + 0.02; // resumed after a pause
    while (c.next < ctx.currentTime + 0.15) {
      this._step(c, c.next, stepDur);
      c.next += stepDur;
      c.step = (c.step + 1) % (16 * S.bars);
    }
  }

  _step(c, t, sd) {
    const S = c.song;
    const d = c.out;
    const bar = Math.floor(c.step / 16);
    const st = c.step % 16;
    const chord = S.chords[bar % S.chords.length];
    if (st === 0) for (const m of chord) INSTR.pad(d, t, m, 1, sd * 15);
    if (S.bassPat.includes(st)) INSTR[S.bassInstr || 'bass'](d, t, S.bass[bar % S.bass.length] + (st === 6 || st === 14 ? 7 : 0), st === 0 ? 1 : 0.75);
    if (S.arp && st % 2 === 0) {
      const notes = [...chord, chord[0] + 12];
      INSTR.pluck(d, t, notes[(st / 2) % notes.length] + 12, 0.7);
    }
    for (const [ms, m] of S.melody[bar % S.melody.length] || []) if (ms === st) INSTR[S.lead](d, t, m, 1);
    if (S.hats?.includes(st)) hat(d, t, 0.035);
    if (S.shaker && st % 2 === 1) hat(d, t, 0.014, 0.03);
    if (S.kick?.includes(st)) kick(d, t, 0.22);
  }

  /** Short one-shot jingles. */
  jingle(kind = 'start') {
    if (!audio.ctx || audio.ctx.state !== 'running') return;
    const t = audio.ctx.currentTime + 0.03;
    const d = audio.music;
    const seqs = {
      start: [[0, 72], [0.12, 76], [0.24, 79], [0.36, 84]],
      fanfare: [[0, 67], [0.1, 72], [0.2, 76], [0.3, 79], [0.48, 84], [0.48, 76]],
      comedy: [[0, 67], [0.18, 66], [0.36, 65], [0.62, 60]],
    };
    for (const [dt, m] of seqs[kind] || []) INSTR.marimba(d, t + dt, m, 1.4);
  }
}

export const music = new Music();
