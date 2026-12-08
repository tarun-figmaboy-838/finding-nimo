// The giant (silly) shark — painted frame-by-frame sprite: swim cycles for
// normal / sneaky / happy, plus open-mouth, surprised, full-cheeks and burp poses.
import { AtlasSprite } from '../core/sprite.js';
import { g } from '../utils/svg.js';
import { settings } from '../core/state.js';

const BASE_W = 439;

export class Shark {
  constructor(scope, { size = 900, x = 0, y = 0, expression = 'normal' } = {}) {
    this.scope = scope;
    this.spr = new AtlasSprite('shark');
    this.body = g({}, [this.spr.el]);
    this.el = g({ class: 'shark' }, [this.body]);
    this.x = x;
    this.y = y;
    this.size = size;
    this.facing = 1;
    this.rot = 0;
    this.sx = 1;
    this.sy = 1;
    this.expr = expression;
    this.t = 0;
    this.swimSpeed = 1;
    this.opacity = 1;
    scope.tick((dt) => this.update(dt));
    this.render();
  }

  setExpression(e) {
    if (this.spr.has(e)) this.expr = e;
  }

  /** Mouth position in world units (for gulp / burp). */
  mouth() {
    return { x: this.x + this.facing * this.size * 0.36, y: this.y + this.size * 0.06 };
  }

  eye() {
    return { x: this.x + this.facing * this.size * 0.24, y: this.y - this.size * 0.08 };
  }

  update(dt) {
    this.t += dt;
    const n = this.spr.count(this.expr);
    const k = n > 1 ? Math.floor((this.t / 1000) * 6 * this.swimSpeed) % n : 0;
    this.spr.frame(this.expr, k);
    this.render();
  }

  render() {
    const k = this.size / BASE_W;
    const bob = settings.reducedMotion ? 0 : Math.sin(this.t / 700) * this.size * 0.012;
    this.el.setAttribute('transform', `translate(${this.x.toFixed(1)} ${(this.y + bob).toFixed(1)}) rotate(${this.rot.toFixed(2)})`);
    this.body.setAttribute('transform', `scale(${(k * this.facing * this.sx).toFixed(4)} ${(k * this.sy).toFixed(4)})`);
    this.el.setAttribute('opacity', this.opacity.toFixed(3));
  }
}
