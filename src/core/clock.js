// Single requestAnimationFrame loop with a pausable, time-scalable game clock.
// Everything animated in the world (tweens, waits, characters, water, camera)
// runs on this clock, so pausing freezes the whole film in one place.

const params = new URLSearchParams(location.search);
const QA_SPEED = Math.max(0.1, Number(params.get('speed')) || 1);

class Clock {
  constructor() {
    this.time = 0; // game ms
    this.scale = 1; // slow-motion etc.
    this.paused = false;
    this.tickers = new Set();
    this.uiTickers = new Set(); // keep running while paused (menus)
    this._last = 0;
    this._raf = 0;
    this.fps = 60;
  }

  start() {
    const loop = (now) => {
      this._raf = requestAnimationFrame(loop);
      const real = Math.min(50, this._last ? now - this._last : 16.7);
      this._last = now;
      this.fps = this.fps * 0.95 + (1000 / Math.max(1, real)) * 0.05;
      for (const fn of this.uiTickers) fn(real);
      if (this.paused) return;
      const dt = real * this.scale * QA_SPEED;
      this.time += dt;
      for (const fn of this.tickers) {
        try {
          fn(dt, this.time);
        } catch (e) {
          console.error(e);
          this.tickers.delete(fn);
        }
      }
    };
    this._raf = requestAnimationFrame(loop);
  }

  add(fn) {
    this.tickers.add(fn);
    return () => this.tickers.delete(fn);
  }

  addUI(fn) {
    this.uiTickers.add(fn);
    return () => this.uiTickers.delete(fn);
  }
}

export const clock = new Clock();
export const qaSpeed = QA_SPEED;
