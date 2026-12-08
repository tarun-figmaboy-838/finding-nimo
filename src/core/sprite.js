// Painted-art rendering helpers. Every visible character, prop, pipe, machine
// and effect is a painted bitmap (generated with Figma AI / Gemini, keyed to
// transparent PNG, shipped as WebP). Characters animate frame by frame from
// packed atlases. Code only positions, rotates and scales the paintings.
import { MANIFEST } from './manifest.js';
import { url } from './assets.js';
import { s, g } from '../utils/svg.js';

export const spriteSrc = (name) => url(`assets/sprites/${name}.webp`);
export const spriteSize = (name) => MANIFEST.sprites[name];

/**
 * Static painted sprite. Size it by width (w), height (h) or scale. Anchor (ax, ay)
 * is a fraction of the image (0.5, 0.5 = centre). Returns a small mutable node:
 * set x / y / rot / sx / sy then call place().
 */
export function sprite(name, { w, h, scale, ax = 0.5, ay = 0.5, x = 0, y = 0, rot = 0, flip = false, opacity, cls } = {}) {
  const dims = MANIFEST.sprites[name];
  if (!dims) throw new Error(`Unknown sprite ${name}`);
  const [iw, ih] = dims;
  const k = w ? w / iw : h ? h / ih : scale ?? 1;
  const W = iw * k, H = ih * k;
  const img = s('image', { href: spriteSrc(name), x: (-ax * W).toFixed(2), y: (-ay * H).toFixed(2), width: W.toFixed(2), height: H.toFixed(2), preserveAspectRatio: 'none' });
  const el = g({ class: cls }, [img]);
  if (opacity != null) el.setAttribute('opacity', opacity);
  const node = {
    el, img, W, H, k, x, y, rot, sx: flip ? -1 : 1, sy: 1,
    /** local (unrotated) image coords -> offset from the anchor in world units */
    local(px, py) {
      return { x: px * k - ax * W, y: py * k - ay * H };
    },
    place() {
      let t = `translate(${this.x.toFixed(2)} ${this.y.toFixed(2)})`;
      if (this.rot) t += ` rotate(${this.rot.toFixed(2)})`;
      if (this.sx !== 1 || this.sy !== 1) t += ` scale(${this.sx.toFixed(4)} ${this.sy.toFixed(4)})`;
      el.setAttribute('transform', t);
      return this;
    },
  };
  return node.place();
}

/** Draw the source rectangle (sx, sy, sw, sh) of a sprite image into the target rectangle. */
export function crop(name, sx, sy, sw, sh, dx, dy, dw, dh) {
  const [iw, ih] = MANIFEST.sprites[name];
  return s('svg', { x: dx.toFixed(2), y: dy.toFixed(2), width: Math.max(0.01, dw).toFixed(2), height: Math.max(0.01, dh).toFixed(2), viewBox: `${sx} ${sy} ${sw} ${sh}`, preserveAspectRatio: 'none', overflow: 'hidden' }, [
    s('image', { href: spriteSrc(name), width: iw, height: ih }),
  ]);
}

/** Painted background plate. */
export function bgImage(name, x, y, w, h, attrs = {}) {
  return s('image', { href: url(`assets/bg/${name}.webp`), x, y, width: w, height: h, preserveAspectRatio: 'none', ...attrs });
}

/**
 * Frame-by-frame character from a packed atlas. A nested <svg> viewport shows
 * one atlas cell; switching frames only changes its viewBox (no reloading, no
 * flicker). Frames carry their own anchor so animations never jitter.
 */
export class AtlasSprite {
  constructor(atlas) {
    this.data = MANIFEST.atlases[atlas];
    if (!this.data) throw new Error(`Unknown atlas ${atlas}`);
    this.view = s('svg', { overflow: 'hidden', preserveAspectRatio: 'none' }, [s('image', { href: spriteSrc(atlas), width: this.data.w, height: this.data.h })]);
    this.el = g({ class: `atlas atlas-${atlas}` }, [this.view]);
    this.key = null;
  }
  has(anim) {
    return !!this.data.anims[anim];
  }
  count(anim) {
    return this.data.anims[anim]?.length || 0;
  }
  /** Frame size of anim (first frame) in atlas pixels. */
  size(anim) {
    const f = this.data.anims[anim]?.[0];
    return f ? { w: f[2], h: f[3], ax: f[4], ay: f[5] } : { w: 0, h: 0, ax: 0, ay: 0 };
  }
  frame(anim, k = 0) {
    const fr = this.data.anims[anim];
    if (!fr) return;
    const i = ((k % fr.length) + fr.length) % fr.length;
    const key = anim + i;
    if (key === this.key) return;
    this.key = key;
    const [x, y, w, h, ax, ay] = fr[i];
    const v = this.view;
    v.setAttribute('x', -ax);
    v.setAttribute('y', -ay);
    v.setAttribute('width', w);
    v.setAttribute('height', h);
    v.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
  }
}

/** All sprite/atlas/bg URLs, for preloading. */
export function allArtUrls() {
  return {
    sprites: Object.keys(MANIFEST.sprites).map(spriteSrc),
    atlases: Object.keys(MANIFEST.atlases).map(spriteSrc),
    bg: Object.keys(MANIFEST.bg).map((n) => url(`assets/bg/${n}.webp`)),
  };
}
