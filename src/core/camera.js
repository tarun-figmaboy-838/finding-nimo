// Reusable 2D "drone" camera: pan, zoom, tracking, shake, bounds and
// multi-layer parallax. It only ever transforms the WORLD layers; the HUD and
// all learning UI live outside it and stay perfectly still and readable.
//
// Camera state is the world point at the centre of the screen (x, y) and a
// zoom (z). Each layer has a parallax factor p: p < 1 sits further away and
// moves/zooms less, p > 1 sits in front and moves/zooms more.
import { ease as E, clamp, damp } from '../animations/ease.js';
import { settings } from './state.js';

export const VIEW_W = 1920;
export const VIEW_H = 1080;

export class Camera {
  constructor(scope, { worldW = VIEW_W, worldH = VIEW_H, minZ, maxZ = 8, free = false, anchor } = {}) {
    this.scope = scope;
    this.worldW = worldW;
    this.worldH = worldH;
    this.free = free; // free = no world bounds (continuous soil world)
    this.anchor = anchor || { x: worldW / 2, y: worldH / 2 }; // parallax pivot
    this.minZ = minZ ?? (free ? 0.3 : Math.max(VIEW_W / worldW, VIEW_H / worldH));
    this.maxZ = maxZ;
    this.x = worldW / 2;
    this.y = worldH / 2;
    this.z = this.minZ;
    this.layers = [];
    this.shakeAmp = 0;
    this.shakeT = 0;
    this.punchZ = 0;
    this._follow = null;
    this._dirty = true;
    this._sx = 0;
    this._sy = 0;
    scope.tick((dt) => this._update(dt));
  }

  /** Register an SVG <g> as a layer. anchor = point all layers agree on. */
  addLayer(el, p = 1) {
    this.layers.push({ el, p });
    this._dirty = true;
    return el;
  }

  get reduced() {
    return settings.reducedMotion;
  }

  _clamp() {
    this.z = clamp(this.z, this.minZ, this.maxZ);
    // optional hard top edge (e.g. never look above the ground line)
    if (this.minTop != null) this.y = Math.max(this.y, this.minTop + VIEW_H / 2 / this.z);
    if (this.free) return;
    const hw = VIEW_W / 2 / this.z;
    const hh = VIEW_H / 2 / this.z;
    this.x = this.worldW <= hw * 2 ? this.worldW / 2 : clamp(this.x, hw, this.worldW - hw);
    this.y = this.worldH <= hh * 2 ? this.worldH / 2 : clamp(this.y, hh, this.worldH - hh);
  }

  set({ x = this.x, y = this.y, z = this.z } = {}) {
    this.x = x;
    this.y = y;
    this.z = z;
    this._clamp();
    this._dirty = true;
    this._apply();
  }

  /** Smooth cinematic move. Reduced motion turns moves into instant cuts. */
  to({ x = this.x, y = this.y, z = this.z }, ms = 1200, easing = E.inOutSine) {
    this._follow = null;
    if (this.reduced) {
      this.set({ x, y, z });
      return this.scope.wait(Math.min(ms, 250));
    }
    const fx = this.x, fy = this.y, fz = this.z;
    // Interpolate zoom in log space so zooms feel even, and keep the target
    // point stable on screen (no swimmy drift when zoom and pan combine).
    const lz0 = Math.log(fz), lz1 = Math.log(clamp(z, this.minZ, this.maxZ));
    return this.scope.anim(
      ms,
      (t) => {
        this.z = Math.exp(lz0 + (lz1 - lz0) * t);
        this.x = fx + (x - fx) * t;
        this.y = fy + (y - fy) * t;
        this._clamp();
        this._dirty = true;
      },
      easing,
    );
  }

  /** Frame a world rectangle with padding (fraction of view). */
  frame(rect, ms = 1200, easing = E.inOutSine, pad = 0.12) {
    const z = Math.min(VIEW_W / (rect.w * (1 + pad * 2)), VIEW_H / (rect.h * (1 + pad * 2)));
    return this.to({ x: rect.x + rect.w / 2, y: rect.y + rect.h / 2, z }, ms, easing);
  }

  /** Track a moving target smoothly. getTarget() -> {x, y}. Returns stop(). */
  follow(getTarget, { z = this.z, lambda = 4.5, zLambda = 2, lead = 0, offsetY = 0 } = {}) {
    if (!getTarget) {
      this._follow = null;
      return () => {};
    }
    const f = { getTarget, z, lambda, zLambda, lead, offsetY, px: null, py: null };
    this._follow = f;
    return () => {
      if (this._follow === f) this._follow = null;
    };
  }

  setFollowZoom(z) {
    if (this._follow) this._follow.z = z;
  }

  shake(amp = 8, ms = 300) {
    if (this.reduced) return;
    this.shakeAmp = amp;
    this.shakeT = ms;
    this.shakeDur = ms;
  }

  /** Quick zoom "impact" that settles back. */
  punch(dz = 0.04) {
    if (this.reduced) return;
    this.punchZ = dz;
  }

  get state() {
    return { x: this.x, y: this.y, z: this.z };
  }

  worldToScreen(wx, wy, p = 1) {
    const { cx, cy, z } = this._layerView(p);
    return { x: (wx - cx) * z + VIEW_W / 2, y: (wy - cy) * z + VIEW_H / 2 };
  }

  _layerView(p) {
    const z = Math.exp(Math.log(this.z + this.punchZ) * p);
    const ax = this.anchor.x, ay = this.anchor.y;
    return { cx: ax + (this.x - ax) * p + this._sx, cy: ay + (this.y - ay) * p + this._sy, z };
  }

  _update(dt) {
    const s = dt / 1000;
    const f = this._follow;
    if (f) {
      const t = f.getTarget();
      let tx = t.x, ty = t.y + f.offsetY;
      if (f.lead && f.px !== null) {
        tx += ((t.x - f.px) / Math.max(s, 1e-3)) * f.lead;
        ty += ((t.y - f.py) / Math.max(s, 1e-3)) * f.lead;
      }
      f.px = t.x;
      f.py = t.y;
      if (this.reduced) {
        this.x = tx; this.y = ty; this.z = f.z;
      } else {
        this.x = damp(this.x, tx, f.lambda, s);
        this.y = damp(this.y, ty, f.lambda, s);
        this.z = Math.exp(damp(Math.log(this.z), Math.log(f.z), f.zLambda, s));
      }
      this._clamp();
      this._dirty = true;
    }
    if (this.punchZ) {
      this.punchZ = Math.abs(this.punchZ) < 0.001 ? 0 : damp(this.punchZ, 0, 7, s);
      this._dirty = true;
    }
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const k = Math.max(0, this.shakeT / this.shakeDur);
      const a = (this.shakeAmp * k) / this.z;
      this._sx = (Math.random() * 2 - 1) * a;
      this._sy = (Math.random() * 2 - 1) * a;
      this._dirty = true;
    } else if (this._sx || this._sy) {
      this._sx = this._sy = 0;
      this._dirty = true;
    }
    this._apply();
  }

  _apply() {
    if (!this._dirty) return;
    this._dirty = false;
    if (this.minTop != null) this.y = Math.max(this.y, this.minTop + VIEW_H / 2 / this.z);
    for (const L of this.layers) {
      const { cx, cy, z } = this._layerView(L.p);
      const tx = VIEW_W / 2 - cx * z;
      const ty = VIEW_H / 2 - cy * z;
      const m = `matrix(${z.toFixed(4)} 0 0 ${z.toFixed(4)} ${tx.toFixed(1)} ${ty.toFixed(1)})`;
      if (L.m !== m) {
        L.m = m; // unchanged view: no write, no repaint
        L.el.setAttribute('transform', m);
      }
    }
  }
}
