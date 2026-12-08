// Scene manager: one active scene at a time, with seamless cross-dissolves
// (old scene keeps animating underneath until the new one has faded in).
import { Scope } from './scope.js';
import { worldSvg, uiEl } from './stage.js';
import { s } from '../utils/svg.js';
import { h } from '../utils/dom.js';
import { voice } from '../audio/voice.js';
import { clock } from './clock.js';
import { settings } from './state.js';

export class Scene {
  constructor(manager, params = {}) {
    this.manager = manager;
    this.params = params;
    this.scope = new Scope();
    this.root = s('g', { class: `scene scene-${this.constructor.name}` });
    this.ui = h('div', { class: 'scene-ui' });
  }
  /** Build content. May be async (await assets). */
  async enter() {}
  /** Start the scene's sequence after it is visible. */
  start() {}
  onPause() {}
  onResume() {}
  exit() {
    this.scope.dispose();
    this.root.remove();
    this.ui.remove();
  }
}

class SceneManager {
  constructor() {
    this.factories = new Map();
    this.current = null;
    this.busy = false;
    this.listeners = new Set();
  }

  register(name, cls) {
    this.factories.set(name, cls);
  }

  onChange(fn) {
    this.listeners.add(fn);
  }

  /**
   * transition: 'cross' (dissolve, default), 'cut', or 'swirl' (handled by caller FX).
   */
  async go(name, params = {}, { transition = 'cross', ms = 700 } = {}) {
    const Cls = this.factories.get(name);
    if (!Cls) throw new Error(`Unknown scene ${name}`);
    const prev = this.current;
    const next = new Cls(this, params);
    next.name = name;
    this.current = next;
    voice.stop();
    clock.scale = 1;

    next.root.setAttribute('opacity', prev && transition === 'cross' ? '0' : '1');
    worldSvg.appendChild(next.root);
    uiEl.appendChild(next.ui);
    await next.enter();
    if (this.current !== next) return; // superseded while loading

    for (const fn of this.listeners) fn(name, next);
    next.start();

    if (prev) {
      prev.ui.classList.add('scene-ui-out');
      if (transition === 'cross' && !settings.reducedMotion) {
        const t0 = performance.now();
        await new Promise((resolve) => {
          const step = () => {
            const t = Math.min(1, (performance.now() - t0) / ms);
            next.root.setAttribute('opacity', (t * t * (3 - 2 * t)).toFixed(3));
            if (t < 1) requestAnimationFrame(step);
            else resolve();
          };
          requestAnimationFrame(step);
        });
      }
      next.root.setAttribute('opacity', '1');
      prev.exit();
    }
  }
}

export const scenes = new SceneManager();
