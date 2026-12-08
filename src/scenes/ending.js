// Screens 16-19 — freedom in the ocean, the silly shark, the burp, and the
// completion screen. Painted ocean with parallax: far water, the characters,
// and a few foreground corals at the edges.
import { Scene, scenes } from '../core/scenes.js';
import { Camera } from '../core/camera.js';
import { g, s } from '../utils/svg.js';
import { h, fracEl } from '../utils/dom.js';
import { url } from '../core/assets.js';
import { sprite } from '../core/sprite.js';
import { Fish } from '../characters/fish.js';
import { Shark } from '../characters/shark.js';
import { Dialogue } from '../components/dialogue.js';
import { button, icon } from '../components/ui.js';
import { sfx } from '../audio/sfx.js';
import { music } from '../audio/music.js';
import { voice } from '../audio/voice.js';
import { settings, progress, save, resetProgress } from '../core/state.js';
import { ease as E } from '../animations/ease.js';
import { Fraction } from '../utils/fraction.js';

const W = 2930, H = 1242;

export class EndingScene extends Scene {
  async enter() {
    this.cam = new Camera(this.scope, { worldW: W, worldH: H, minZ: 0.66, maxZ: 3, anchor: { x: 700, y: 640 } });
    const far = g(), mid = g(), act = g(), fg = g();
    this.root.append(far, mid, act, fg);
    this.cam.addLayer(far, 0.82);
    this.cam.addLayer(mid, 1);
    this.cam.addLayer(act, 1);
    this.cam.addLayer(fg, 1.16);
    far.appendChild(s('image', { href: url('assets/bg/ocean.webp'), x: -200, y: -60, width: W + 400, height: H + 120, preserveAspectRatio: 'none' }));
    // background life
    this.school = sprite('fish_school', { w: 260, x: 1500, y: 380, opacity: 0.8 });
    this.trop = sprite('tropical_fish', { w: 90, x: 2300, y: 560, flip: true });
    mid.append(this.school.el, this.trop.el);
    // the drainage tunnel's end: a rock ledge with the outlet pipe facing the sea
    this.ledge = sprite('ledge_outlet', { w: 520, x: 250, y: 760, flip: true });
    mid.appendChild(this.ledge.el);
    this.mouth = { x: 420, y: 728 };
    this.shark = new Shark(this.scope, { size: 900, x: -900, y: 560, expression: 'sneaky' });
    this.shark.el.setAttribute('filter', 'url(#silhouette)');
    this.fish = new Fish(this.scope, { size: 96, expression: 'excited' });
    this.fish.x = this.mouth.x - 40;
    this.fish.y = this.mouth.y;
    this.fish.opacity = 0;
    this.bubbles = g();
    act.append(this.shark.el, this.bubbles, this.fish.el);
    this.burpBubble = sprite('bubble_big', { w: 200, x: 0, y: 0, opacity: 0 });
    act.appendChild(this.burpBubble.el);
    // a few foreground plants at the frame edges (parallax depth, never over the action)
    fg.append(
      sprite('kelp', { w: 360, ax: 0.5, ay: 1, x: 60, y: H + 40 }).el,
      sprite('coral', { w: 380, ax: 0.5, ay: 1, x: 1180, y: H + 60 }).el,
      sprite('seagrass', { w: 280, ax: 0.5, ay: 1, x: 2620, y: H + 30 }).el,
      sprite('tube_coral', { w: 240, ax: 0.5, ay: 1, x: 2880, y: H + 40 }).el,
    );
    this.root.prepend(s('defs', {}, [s('filter', { id: 'silhouette' }, [s('feColorMatrix', { type: 'matrix', values: '0.15 0 0 0 0.02  0 0.2 0 0 0.1  0 0 0.28 0 0.16  0 0 0 0.75 0' })])]));
    this.dialogue = new Dialogue(this.ui, this.scope);
    this.dialogue.register('fish', { anchor: () => this.cam.worldToScreen(this.fish.head().x, this.fish.head().y), setTalking: (on) => this.fish.setTalking(on) });
    this.cam.set({ x: this.mouth.x + 200, y: this.mouth.y - 20, z: 1.7 });
    this.scope.tick((dt) => this._life(dt));
  }

  _life(dt) {
    const s_ = dt / 1000;
    this.school.x -= 22 * s_;
    if (this.school.x < -300) this.school.x = W + 300;
    this.school.y = 380 + Math.sin(performance.now() / 1500) * 14;
    this.school.place();
    this.trop.x -= 40 * s_;
    if (this.trop.x < -200) this.trop.x = W + 200;
    this.trop.place();
    if (!settings.reducedMotion && Math.random() < s_ * 2.2) {
      const b = sprite('bubble', { w: 8 + Math.random() * 14, x: 200 + Math.random() * (W - 400), y: H, opacity: 0.6 });
      this.bubbles.appendChild(b.el);
      const x0 = b.x;
      this.scope.anim(6000, (t) => {
        b.y = H - t * (H + 60);
        b.x = x0 + Math.sin(t * 12) * 10;
        b.place();
      }, (t) => t).then(() => b.el.remove());
    }
  }

  start() {
    this.scope.run(() => this.film());
  }

  async film() {
    const sc = this.scope, cam = this.cam, f = this.fish, sh = this.shark;
    // Screen 16 — freedom
    music.play('ocean', { fade: 2 });
    sfx.whoosh(0.8, false);
    f.opacity = 1;
    f.setExpression('fast');
    await f.swimTo(this.mouth.x + 260, this.mouth.y - 30, 900, E.outCubic);
    sfx.splash(0.6);
    f.setExpression('shocked'); // eyes wide: the ocean!
    await sc.wait(500);
    f.setExpression('excited');
    await cam.to({ x: 1300, y: 620, z: 0.72 }, 2600, E.inOutCubic); // camera zooms outward
    await f.swimTo(1220, 600, 1400);
    f.setExpression('celebrating');
    sfx.sparkle();
    const loop = sc.anim(1200, (t) => (f.rot = t * 360));
    await this.dialogue.say('f_freedom', { hold: 200 });
    await loop;
    f.rot = 0;
    f.setExpression('happy');
    // Screen 17 — the shark from behind
    await cam.to({ x: 1060, y: 600, z: 0.95 }, 1200);
    const celebrate = sc.run(async () => {
      for (let i = 0; i < 3; i++) {
        const y0 = f.y;
        await sc.anim(700, (t) => (f.y = y0 - Math.sin(t * Math.PI) * 24));
      }
    });
    sfx.suspense();
    sh.y = 600;
    await sc.anim(3200, (t) => {
      sh.x = -700 + (520 + 700) * t;
    }, E.outSine);
    await celebrate;
    music.cut(); // the music suddenly stops
    await sc.wait(500);
    f.setExpression('worried'); // notices the shadow
    await sc.wait(700);
    // slowly turns around
    await sc.anim(500, (t) => {
      f.sx = 1 - 2 * t;
    }, E.inOutSine);
    f.sx = 1;
    f.facing = -1;
    sh.el.removeAttribute('filter');
    sh.setExpression('sneaky');
    await cam.to({ x: (f.x + sh.eye().x) / 2, y: 590, z: 1.35 }, 700); // eye contact
    await sc.wait(500);
    f.setExpression('shocked');
    f.squash(1.2, 0.85);
    sfx.sting();
    await this.dialogue.say('f_notagain', { hold: 100 });
    // the gulp
    sh.setExpression('open');
    sfx.whoosh(0.5, true);
    await sc.wait(350);
    const m = () => sh.mouth();
    const fx = f.x, fy = f.y;
    await Promise.all([
      sc.anim(420, (t) => (sh.x = 520 + 140 * t), E.inQuad),
      sc.anim(420, (t) => {
        f.x = fx + (m().x - fx) * t;
        f.y = fy + (m().y - fy) * t;
        f.size = 96 * (1 - 0.6 * t);
      }, E.inQuad),
    ]);
    f.opacity = 0;
    sh.setExpression('full');
    sfx.gulp();
    cam.punch(0.05);
    await sc.wait(1300); // comedic pause
    // Screen 18 — the twist: hiccup, burp, bubble
    sh.setExpression('happy');
    await sc.wait(700);
    for (let i = 0; i < 2; i++) {
      sh.setExpression('surprised');
      sfx.hiccup();
      await sc.anim(260, (t) => (sh.sy = 1 + Math.sin(t * Math.PI) * 0.08));
      await sc.wait(380);
    }
    sh.setExpression('burp');
    sfx.burp();
    const bb = this.burpBubble;
    const p0 = sh.mouth();
    f.size = 64;
    f.rot = 0;
    f.facing = 1;
    f.setExpression('dizzy');
    await sc.anim(1400, (t) => {
      bb.x = p0.x + 260 * t;
      bb.y = p0.y - 140 * t;
      bb.sx = bb.sy = 0.4 + 0.6 * Math.min(1, t * 1.6);
      bb.place();
      bb.el.setAttribute('opacity', Math.min(0.85, t * 3).toFixed(2));
      f.x = bb.x;
      f.y = bb.y;
      f.opacity = Math.min(1, t * 3);
    }, E.outCubic);
    await sc.wait(500);
    sfx.pop();
    bb.el.setAttribute('opacity', 0);
    const puff = sprite('puff', { w: 160, x: bb.x, y: bb.y, opacity: 0.8 });
    this.bubbles.appendChild(puff.el);
    sc.anim(500, (t) => puff.el.setAttribute('opacity', (0.8 * (1 - t)).toFixed(2))).then(() => puff.el.remove());
    sh.setExpression('happy');
    // shake it off, wave, swim away
    f.size = 96;
    await sc.anim(600, (t) => (f.rot = Math.sin(t * Math.PI * 6) * 18 * (1 - t)));
    f.setExpression('confused');
    await sc.wait(500);
    f.setExpression('happy');
    await this.dialogue.say('f_unexpected', { hold: 200 });
    music.jingle('comedy');
    await f.swimTo(1700, 520, 1500);
    music.play('ocean', { fade: 1.5 });
    this.complete();
  }

  // Screen 19 — completion (the world keeps living behind the panel)
  complete() {
    const f = this.fish, sc = this.scope;
    progress.completed = true;
    progress.nextLevel = 9;
    save();
    sc.run(async () => {
      while (true) {
        await f.swimTo(1900, 470, 2600);
        await f.swimTo(1500, 560, 2600);
      }
    });
    this.cam.to({ x: 1300, y: 600, z: 0.8 }, 1500);
    this.shark.setExpression('happy');
    sfx.levelComplete();
    const learned = [
      ['Adding parts of a whole tank', null],
      ['Draining (subtracting) parts', null],
      ['Equal parts: thirds, fourths, sixths, eighths', null],
      ['Like fractions: same denominator, count the parts', [{ n: 2, d: 8 }, '+', { n: 5, d: 8 }, '=', { n: 7, d: 8 }]],
    ].map(([t, eq]) =>
      h('div', {}, [icon('fish'), h('span', { text: t }), ...(eq ? eq.map((x) => (typeof x === 'string' ? h('span', { text: x }) : fracEl(x))) : [])]),
    );
    const badges = h('div', { class: 'badges', 'aria-label': 'All eight levels completed' }, Array.from({ length: 8 }, (_, i) => h('div', { class: 'b' }, [h('span', { text: String(i + 1) })])));
    const panel = h('div', { class: 'complete-panel panel enter-pop', role: 'dialog', 'aria-label': 'Fraction Adventure Complete' }, [
      h('h1', { text: 'Fraction Adventure Complete!' }),
      h('div', { class: 'sub', text: 'All eight levels completed — the little fish made it to the ocean!' }),
      badges,
      h('div', { class: 'learned' }, learned),
      h('div', { class: 'row', style: { display: 'flex', gap: '20px' } }, [
        button({ label: 'Play Again', icon: 'restart', variant: 'gold', cls: 'btn-play-idle', shine: true, onClick: () => { resetProgress(); progress.introSeen = false; save(); scenes.go('intro'); } }),
        button({ label: 'Main Menu', icon: 'home', variant: 'cream', onClick: () => scenes.go('menu') }),
      ]),
      h('div', { class: 'endnote', text: 'Good to know: real fish need clean, safe aquatic homes like tanks, ponds and the sea. Never put a real fish in a toilet!' }),
    ]);
    this.ui.appendChild(panel);
    sc.run(() => this.dialogue.say('n_complete'));
    void voice;
  }
}
