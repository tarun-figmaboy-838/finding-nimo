// Web Audio engine: one context, separate music / sfx / voice buses, a light
// shared reverb, music ducking under dialogue, mute, and pause (suspend).
import { settings } from '../core/state.js';

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this._duck = false;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC({ latencyHint: 'interactive' }));
    this.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 10;
    comp.ratio.value = 3;
    comp.attack.value = 0.005;
    comp.release.value = 0.2;
    this.master.connect(comp).connect(ctx.destination);

    this.music = ctx.createGain();
    this.sfx = ctx.createGain();
    this.voice = ctx.createGain();
    this.music.connect(this.master);
    this.sfx.connect(this.master);
    this.voice.connect(this.master);

    // Small generated room reverb (no impulse files to download).
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._impulse(1.6, 2.4);
    this.reverbOut = ctx.createGain();
    this.reverbOut.gain.value = 0.28;
    this.reverb.connect(this.reverbOut).connect(this.master);
    this.sfxVerb = ctx.createGain();
    this.sfxVerb.gain.value = 0.35;
    this.sfx.connect(this.sfxVerb).connect(this.reverb);
    this.musicVerb = ctx.createGain();
    this.musicVerb.gain.value = 0.45;
    this.music.connect(this.musicVerb).connect(this.reverb);

    this._noise = null;
    this.applySettings();
    this.ready = true;
  }

  _impulse(seconds, decay) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** decay;
    }
    return buf;
  }

  noise() {
    if (!this._noise) {
      const ctx = this.ctx;
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this._noise = buf;
    }
    return this._noise;
  }

  /** Must be called from a user gesture (tap/click/key) to start sound. */
  unlock() {
    this.init();
    if (!this.ctx) return;
    if (this.ctx.state !== 'running' && !this._paused) this.ctx.resume().catch(() => {});
    // iOS: play one silent frame inside the gesture.
    const b = this.ctx.createBuffer(1, 1, 22050);
    const src = this.ctx.createBufferSource();
    src.buffer = b;
    src.connect(this.ctx.destination);
    src.start(0);
  }

  get now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  get running() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  applySettings() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(settings.muted ? 0 : 1, t, 0.05);
    this.sfx.gain.setTargetAtTime(settings.sfx, t, 0.05);
    this.voice.gain.setTargetAtTime(settings.voice * 1.25, t, 0.05);
    this._applyMusic();
  }

  _applyMusic() {
    if (!this.ctx) return;
    const v = settings.music * (this._duck ? 0.3 : 1);
    this.music.gain.setTargetAtTime(v, this.ctx.currentTime, this._duck ? 0.08 : 0.35);
  }

  duck(on) {
    this._duck = on;
    this._applyMusic();
  }

  pause() {
    this._paused = true;
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }

  resume() {
    this._paused = false;
    if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  decode(arrayBuffer) {
    this.init();
    if (!this.ctx) return Promise.reject(new Error('no audio'));
    return new Promise((resolve, reject) => {
      const p = this.ctx.decodeAudioData(arrayBuffer, resolve, reject);
      if (p && p.then) p.then(resolve, reject);
    });
  }
}

export const audio = new AudioEngine();
