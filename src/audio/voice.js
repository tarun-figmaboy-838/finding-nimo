// Voice-over playback. Only ONE line can play at a time (a new line stops the
// previous one), music ducks automatically, and every line also has a caption.
// If a file is missing the line still "plays" silently for its expected
// duration so captions and pacing stay correct (and muted players can read).
import { audio } from './engine.js';
import { LINES } from './lines.js';
import { clock } from '../core/clock.js';
import { url } from '../core/assets.js';

class Voice {
  constructor() {
    this.buffers = new Map();
    this.loading = new Map();
    this.current = null;
    this.speaker = null;
    this.lineId = null;
    this.listeners = new Set();
  }

  text(id) {
    return LINES[id]?.text ?? '';
  }

  speakerOf(id) {
    return LINES[id]?.speaker ?? 'narrator';
  }

  load(id) {
    if (this.buffers.has(id)) return Promise.resolve(this.buffers.get(id));
    if (this.loading.has(id)) return this.loading.get(id);
    const p = fetch(url(`assets/vo/${id}.m4a`))
      .then((r) => {
        if (!r.ok) throw new Error(r.status);
        return r.arrayBuffer();
      })
      .then((ab) => audio.decode(ab))
      .then((buf) => {
        this.buffers.set(id, buf);
        return buf;
      })
      .catch((e) => {
        console.warn('VO unavailable', id, e?.message || e);
        this.buffers.set(id, null);
        return null;
      });
    this.loading.set(id, p);
    return p;
  }

  duration(id) {
    const b = this.buffers.get(id);
    if (b) return b.duration;
    const words = this.text(id).split(/\s+/).length;
    return LINES[id]?.dur || 0.6 + words / 2.6;
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit() {
    for (const fn of this.listeners) fn(this.lineId, this.speaker);
  }

  get speaking() {
    return !!this.current;
  }

  /** Play a line. Resolves when it finishes (or is stopped). */
  async play(id) {
    this.stop();
    let buf = this.buffers.get(id);
    // never let a stalled audio device freeze the game: a line that cannot load in time
    // plays silently (caption + timing) instead
    if (buf === undefined) buf = await Promise.race([this.load(id), new Promise((r) => setTimeout(() => r(null), 4000))]);
    const token = {};
    this.current = token;
    this.speaker = this.speakerOf(id);
    this.lineId = id;
    this._emit();
    audio.duck(true);

    await new Promise((resolve) => {
      token.resolve = resolve;
      if (buf && audio.ctx) {
        const src = audio.ctx.createBufferSource();
        src.buffer = buf;
        src.connect(audio.voice);
        src.onended = () => resolve();
        token.src = src;
        src.start();
        // Safety: if the context never runs (autoplay blocked) or its clock stalls (audio
        // device asleep / unplugged), the line still ends on game time.
        this._silent(token, buf.duration + (audio.running ? 0.8 : 0), resolve);
      } else {
        this._silent(token, this.duration(id), resolve);
      }
    });

    if (this.current === token) {
      this.current = null;
      this.speaker = null;
      this.lineId = null;
      audio.duck(false);
      this._emit();
    }
  }

  _silent(token, seconds, resolve) {
    let left = seconds * 1000;
    const stop = clock.add((dt) => {
      left -= dt;
      if (left <= 0 || this.current !== token) {
        stop();
        resolve();
      }
    });
    token.stopSilent = stop;
  }

  stop() {
    const t = this.current;
    if (!t) return;
    this.current = null;
    this.speaker = null;
    this.lineId = null;
    try {
      t.src?.stop();
    } catch {
      /* already stopped */
    }
    t.stopSilent?.();
    t.resolve?.();
    audio.duck(false);
    this._emit();
  }
}

export const voice = new Voice();
