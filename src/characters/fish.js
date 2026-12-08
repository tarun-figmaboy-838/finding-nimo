// The little fish — painted frame-by-frame sprite (Figma AI / Gemini art,
// packed atlas). Every expression has a 4-frame tail-wave swim cycle. Code only
// places, turns and squashes the painting; it never draws the fish.
import { AtlasSprite, sprite } from '../core/sprite.js';
import { g } from '../utils/svg.js';
import { settings } from '../core/state.js';
import { damp } from '../animations/ease.js';

const BASE_W = 174; // atlas frame width of a side-view fish
const TALK_HZ = 7.5;

export class Fish {
  /**
   * @param scope  owning scope (ticker cleanup)
   * @param size   on-screen body width in world units
   */
  constructor(scope, { size = 110, expression = 'normal', x = 0, y = 0 } = {}) {
    this.scope = scope;
    this.spr = new AtlasSprite('fish');
    this.body = g({}, [this.spr.el]);
    this.el = g({ class: 'fish' }, [this.body]);
    this.x = x;
    this.y = y;
    this.rot = 0;
    this.size = size;
    this.facing = 1;
    this.sx = 1;
    this.sy = 1;
    this.opacity = 1;
    this.expr = this.spr.has(expression) ? expression : 'normal';
    this.talking = false;
    this.swimSpeed = 1; // tail-beat speed multiplier
    this.hover = true; // gentle idle bob
    this.t = Math.random() * 1000;
    this.bobY = 0;
    this.trailG = null;
    this.trail = [];
    this._trailT = 0;
    this.blinkT = 0;
    scope.tick((dt) => this.update(dt));
    this.render();
  }

  setExpression(e) {
    if (this.spr.has(e)) this.expr = e;
  }

  setTalking(on) {
    this.talking = on;
  }

  /** Face the direction of travel; heading in radians. Keeps the face readable. */
  orient(angle, { maxTilt = 75 } = {}) {
    const c = Math.cos(angle);
    let deg = (angle * 180) / Math.PI;
    if (c < -0.15) {
      this.facing = -1;
      deg = deg - 180;
    } else if (c > 0.15) this.facing = 1;
    while (deg > 180) deg -= 360;
    while (deg < -180) deg += 360;
    if (this.facing < 0) deg = -deg;
    this.rot = Math.max(-maxTilt, Math.min(maxTilt, deg)) * this.facing;
  }

  /** Bubbles trail into a group (painted bubble sprites). */
  enableTrail(group) {
    this.trailG = group;
  }

  /** Point near the head (speech bubble anchor), in world units. */
  head() {
    return { x: this.x + this.facing * this.size * 0.18, y: this.y - this.size * 0.42 + this.bobY };
  }

  update(dt) {
    this.t += dt;
    const s = dt / 1000;
    const rm = settings.reducedMotion;
    const fps = 8 * this.swimSpeed;
    const n = this.spr.count(this.expr);
    let anim = this.expr;
    let k = n > 1 ? Math.floor((this.t / 1000) * fps) % n : 0;
    if (this.talking && this.spr.has('talk')) {
      // mouth flap: alternate the open-mouth talk frames with the current face
      const open = Math.floor((this.t / 1000) * TALK_HZ) % 2 === 0;
      if (open) anim = 'talk';
    }
    this.spr.frame(anim, k);
    this.bobY = this.hover && !rm ? Math.sin(this.t / 520) * this.size * 0.035 : damp(this.bobY, 0, 6, s);

    if (this.trailG && !rm) {
      this._trailT -= dt;
      if (this._trailT <= 0) {
        this._trailT = 260 + Math.random() * 420;
        const b = sprite('bubble', { w: 7 + Math.random() * 9, x: this.x - this.facing * this.size * 0.45, y: this.y + this.bobY, opacity: 0.85 });
        this.trailG.appendChild(b.el);
        this.trail.push({ b, life: 1200 + Math.random() * 600, vy: 40 + Math.random() * 40, ph: Math.random() * 6 });
      }
    }
    for (let i = this.trail.length - 1; i >= 0; i--) {
      const p = this.trail[i];
      p.life -= dt;
      p.b.y -= p.vy * s;
      p.b.x += Math.sin(this.t / 200 + p.ph) * 0.4;
      p.b.place();
      p.b.el.setAttribute('opacity', Math.max(0, Math.min(0.85, p.life / 500)).toFixed(2));
      if (p.life <= 0) {
        p.b.el.remove();
        this.trail.splice(i, 1);
      }
    }
    this.render();
  }

  render() {
    const k = this.size / BASE_W;
    this.el.setAttribute('transform', `translate(${this.x.toFixed(2)} ${(this.y + this.bobY).toFixed(2)}) rotate(${this.rot.toFixed(2)})`);
    this.body.setAttribute('transform', `scale(${(k * this.sx * this.facing).toFixed(4)} ${(k * this.sy).toFixed(4)})`);
    this.el.setAttribute('opacity', this.opacity.toFixed(3));
  }

  /** Squash & stretch impulse that springs back (impact, jump). */
  async squash(sx = 1.25, sy = 0.78, ms = 420) {
    if (settings.reducedMotion) return;
    await this.scope.anim(ms, (t) => {
      const w = Math.sin(t * Math.PI * 2.5) * (1 - t);
      this.sx = 1 + (sx - 1) * w;
      this.sy = 1 + (sy - 1) * w;
    }, (t) => t);
    this.sx = this.sy = 1;
  }

  /** Swim to a point with ease, turning to face the way it goes. */
  async swimTo(x, y, ms = 900, easing) {
    const fx = this.x, fy = this.y;
    const ang = Math.atan2(y - fy, x - fx);
    if (Math.hypot(x - fx, y - fy) > 4) this.orient(ang, { maxTilt: 30 });
    const sp = this.swimSpeed;
    this.swimSpeed = 1.8;
    await this.scope.anim(ms, (t) => {
      this.x = fx + (x - fx) * t;
      this.y = fy + (y - fy) * t;
    }, easing);
    this.swimSpeed = sp;
    this.rot = 0;
  }

  /** Follow a Route from s0 to s1 at speed (units/s). onStep(s, p) each frame. */
  async travel(route, { s0 = 0, s1 = route.length, speed = 520, accel = 0.35, onStep, maxTilt = 80 } = {}) {
    const len = Math.abs(s1 - s0);
    const dir = Math.sign(s1 - s0) || 1;
    const ms = (len / speed) * 1000;
    const sp = this.swimSpeed;
    this.swimSpeed = 2.2;
    this.hover = false;
    const ease = (t) => {
      // gentle start, constant cruise, gentle end
      const a = accel;
      if (t < a) return (t * t) / (2 * a * (1 - a));
      if (t > 1 - a) return 1 - ((1 - t) * (1 - t)) / (2 * a * (1 - a));
      return (t - a / 2) / (1 - a);
    };
    await this.scope.anim(ms, (t) => {
      const s = s0 + dir * len * t;
      const p = route.at(s);
      this.x = p.x;
      this.y = p.y;
      this.orient(dir > 0 ? p.angle : p.angle + Math.PI, { maxTilt });
      const bend = route.bendAt(s);
      if (!settings.reducedMotion) {
        const st = Math.min(0.22, bend * 18);
        this.sx = 1 + st;
        this.sy = 1 - st * 0.8;
      }
      onStep?.(s, p);
    }, ease);
    this.sx = this.sy = 1;
    this.swimSpeed = sp;
    this.hover = true;
  }
}
