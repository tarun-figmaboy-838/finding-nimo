// A Scope owns everything a scene (or sub-sequence) starts: waits, tweens,
// per-frame tickers, DOM listeners and cleanup callbacks. Disposing a scope
// cancels all of it, so leaving a scene can never leave animations, timers,
// sounds or listeners running behind it.
import { clock } from './clock.js';
import { ease as E } from '../animations/ease.js';

export class Cancelled extends Error {
  constructor() {
    super('cancelled');
    this.name = 'Cancelled';
  }
}

const quiet = (p) => {
  p.catch(() => {});
  return p;
};

export class Scope {
  constructor(parent = null) {
    this.disposed = false;
    this.cleanups = new Set();
    this.parent = parent;
    if (parent) parent.add(() => this.dispose());
  }

  add(fn) {
    if (this.disposed) {
      fn();
      return () => {};
    }
    this.cleanups.add(fn);
    return () => this.cleanups.delete(fn);
  }

  child() {
    return new Scope(this);
  }

  /** Per-frame callback on the game clock. Returns a stop function. */
  tick(fn) {
    if (this.disposed) return () => {};
    const remove = clock.add(fn);
    const unreg = this.add(remove);
    return () => {
      remove();
      unreg();
    };
  }

  /** Wait in game time (pauses with the game). */
  wait(ms) {
    return quiet(
      new Promise((resolve, reject) => {
        if (this.disposed) return reject(new Cancelled());
        let left = ms;
        let unreg = () => {};
        const stop = this.tick((dt) => {
          left -= dt;
          if (left <= 0) {
            stop();
            unreg();
            resolve();
          }
        });
        unreg = this.add(() => reject(new Cancelled()));
      }),
    );
  }

  /** Generic tween: fn(easedT, rawT) is called every frame, ending exactly at 1. */
  anim(ms, fn, easing = E.inOutSine) {
    return quiet(
      new Promise((resolve, reject) => {
        if (this.disposed) return reject(new Cancelled());
        if (ms <= 0) {
          fn(1, 1);
          return resolve();
        }
        let t = 0;
        let unreg = () => {};
        const stop = this.tick((dt) => {
          t = Math.min(1, t + dt / ms);
          fn(easing(t), t);
          if (t >= 1) {
            stop();
            unreg();
            resolve();
          }
        });
        unreg = this.add(() => reject(new Cancelled()));
        fn(easing(0), 0);
      }),
    );
  }

  /** Tween numeric properties of an object, e.g. to(fish, {x: 400, y: 300}, 800). */
  to(obj, props, ms, easing = E.inOutSine) {
    const from = {};
    for (const k in props) from[k] = obj[k];
    return this.anim(
      ms,
      (t) => {
        for (const k in props) obj[k] = from[k] + (props[k] - from[k]) * t;
      },
      easing,
    );
  }

  /** Resolve when `pred()` becomes true (checked each frame). */
  until(pred) {
    return quiet(
      new Promise((resolve, reject) => {
        if (this.disposed) return reject(new Cancelled());
        if (pred()) return resolve();
        let unreg = () => {};
        const stop = this.tick(() => {
          if (pred()) {
            stop();
            unreg();
            resolve();
          }
        });
        unreg = this.add(() => reject(new Cancelled()));
      }),
    );
  }

  /** Wrap any promise so it rejects if the scope is disposed first. */
  guard(promise) {
    return quiet(
      new Promise((resolve, reject) => {
        if (this.disposed) return reject(new Cancelled());
        const unreg = this.add(() => reject(new Cancelled()));
        promise.then(
          (v) => {
            unreg();
            resolve(v);
          },
          (e) => {
            unreg();
            reject(e);
          },
        );
      }),
    );
  }

  on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    return this.add(() => target.removeEventListener(type, fn, opts));
  }

  /** Run an async sequence; cancellation is silent, real errors are logged. */
  run(fn) {
    const p = Promise.resolve()
      .then(() => fn(this))
      .catch((e) => {
        if (!(e instanceof Cancelled)) console.error(e);
      });
    return p;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const list = [...this.cleanups].reverse();
    this.cleanups.clear();
    for (const fn of list) {
      try {
        fn();
      } catch (e) {
        console.error(e);
      }
    }
  }
}

export const isCancel = (e) => e instanceof Cancelled;
