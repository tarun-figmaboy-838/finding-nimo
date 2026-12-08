// The girl — painted frame-by-frame sprite (walk cycle, idle with blink and
// talk frames, slip, flail, shocked cheeks, reach, sit). Feet are the anchor,
// so every pose stands on the same floor point without jitter.
import { AtlasSprite } from '../core/sprite.js';
import { g } from '../utils/svg.js';
import { settings } from '../core/state.js';

// Centre of the fishbowl's water in each pose (atlas px, relative to the feet anchor),
// measured from the painted frames by tools (bowl pixels' centroid).
const BOWL = {
  walk: [[64, -181], [65, -181], [64, -182], [64, -188], [65, -181], [64, -185]],
  idle: [[103, -163]],
  talk: [[103, -163]],
  blink: [[103, -163]],
  flail: [[97, -313]],
  slip: [[121, -172]],
};

export class Girl {
  constructor(scope, { x = 0, y = 0, scale = 1.2 } = {}) {
    this.scope = scope;
    this.spr = new AtlasSprite('girl');
    this.body = g({}, [this.spr.el]);
    this.el = g({ class: 'girl' }, [this.body]);
    this.x = x;
    this.y = y;
    this.scale = scale;
    this.facing = 1;
    this.state = 'idle';
    this.frameIx = 0;
    this.t = 0;
    this.walkFps = 9;
    this.talking = false;
    this.nextBlink = 1800 + Math.random() * 1600;
    this.blinkLeft = 0;
    this.sx = 1;
    this.sy = 1;
    this.rot = 0;
    this.onStep = null;
    scope.tick((dt) => this.update(dt));
    this.render();
  }

  setState(s) {
    if (!this.spr.has(s)) return;
    if (s !== this.state) {
      this.state = s;
      this.t = 0;
    }
  }

  setTalking(on) {
    this.talking = on;
  }

  /** World position of the bowl water (fish sits here while carried). */
  bowl() {
    const list = BOWL[this.state] || BOWL.idle;
    const [bx, by] = list[this.frameIx % list.length] || list[0];
    return { x: this.x + bx * this.scale * this.facing * this.sx, y: this.y + by * this.scale * this.sy };
  }

  head() {
    return { x: this.x + 10 * this.facing * this.scale, y: this.y - 330 * this.scale };
  }

  /** Walk to x at speed (units/s); feet slide-free (cycle speed matches distance). */
  async walkTo(x, speed = 230) {
    this.facing = x >= this.x ? 1 : -1;
    this.setState('walk');
    const from = this.x;
    const ms = (Math.abs(x - from) / speed) * 1000;
    await this.scope.anim(ms, (t) => (this.x = from + (x - from) * t), (t) => t);
    this.setState('idle');
  }

  update(dt) {
    this.t += dt;
    const st = this.state;
    if (st === 'walk') {
      const n = this.spr.count('walk');
      const prev = this.frameIx;
      this.frameIx = Math.floor((this.t / 1000) * this.walkFps) % n;
      if (this.frameIx !== prev && (this.frameIx === 0 || this.frameIx === 3)) this.onStep?.();
      this.spr.frame('walk', this.frameIx);
    } else if (st === 'idle') {
      // blink + lip-flap swap only the face (frames were face-matched to idle)
      this.nextBlink -= dt;
      if (this.nextBlink <= 0) {
        this.blinkLeft = 140;
        this.nextBlink = 2200 + Math.random() * 2600;
      }
      let f = 'idle';
      if (this.talking && Math.floor(this.t / 125) % 2 === 0) f = 'talk';
      if (this.blinkLeft > 0) {
        this.blinkLeft -= dt;
        f = 'blink';
      }
      this.frameIx = 0;
      this.spr.frame(f, 0);
    } else {
      this.frameIx = 0;
      this.spr.frame(st, 0);
    }
    this.render();
  }

  render() {
    // subtle breathing on the painted frame (secondary motion, not a rig)
    const br = this.state === 'idle' && !settings.reducedMotion ? 1 + Math.sin(this.t / 600) * 0.006 : 1;
    const k = this.scale;
    this.el.setAttribute('transform', `translate(${this.x.toFixed(2)} ${this.y.toFixed(2)}) rotate(${this.rot.toFixed(2)})`);
    this.body.setAttribute('transform', `scale(${(k * this.facing * this.sx).toFixed(4)} ${(k * this.sy * br).toFixed(4)})`);
  }
}
