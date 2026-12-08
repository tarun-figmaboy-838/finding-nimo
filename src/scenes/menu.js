// Screen 02 — title / main menu: a painted cross-section map. The house with
// its bathroom on the surface, the buried pipeline below it, and the sea far
// to the right. The fish swims through the glass pipe; water flows.
import { Scene, scenes } from '../core/scenes.js';
import { Camera } from '../core/camera.js';
import { g, s } from '../utils/svg.js';
import { h } from '../utils/dom.js';
import { url } from '../core/assets.js';
import { sprite, spriteSrc } from '../core/sprite.js';
import { MANIFEST } from '../core/manifest.js';
import { pipeRun } from '../components/pipes.js';
import { Fish } from '../characters/fish.js';
import { button, setIcon } from '../components/ui.js';
import { settings, save, progress, resetProgress } from '../core/state.js';
import { audio } from '../audio/engine.js';
import { music } from '../audio/music.js';
import { sfx } from '../audio/sfx.js';

export class MenuScene extends Scene {
  async enter() {
    this.cam = new Camera(this.scope, { worldW: 1920, worldH: 1080, minZ: 1 });
    const far = g(), mid = g(), near = g();
    this.root.append(far, mid, near);
    this.cam.addLayer(far, 0.6);
    this.cam.addLayer(mid, 0.9);
    this.cam.addLayer(near, 1);
    far.appendChild(s('image', { href: url('assets/bg/sky.webp'), x: -80, y: -140, width: 2080, height: 883, preserveAspectRatio: 'none' }));
    mid.appendChild(s('image', { href: url('assets/bg/earth.webp'), x: -60, y: 430, width: 2040, height: 866, preserveAspectRatio: 'none' }));
    const ground = 492;
    const [hw, hh] = MANIFEST.sprites.house;
    const hk = 470 / hw;
    const hx = 70, hy = ground - hh * hk + 22;
    near.appendChild(s('image', { href: url('assets/sprites/house.webp'), x: hx, y: hy, width: hw * hk, height: hh * hk }));
    // the toilet the fish is flushed from stands in the ground-floor bathroom, right above
    // the waste pipe that leads down to the tank
    const R = MANIFEST.houseRoom, T = MANIFEST.toilet;
    const [tw, th] = MANIFEST.sprites.toilet;
    const tk = ((R[3] - R[1]) * hk * 0.62) / th;
    near.appendChild(s('image', { href: spriteSrc('toilet'), x: 330 - T.pedX * tk, y: hy + (R[3] - 4) * hk - T.baseY * tk, width: tw * tk, height: th * tk }));
    // buried pipeline: house drain -> the painted tank (same painting as the game) -> on to the sea
    const TM = MANIFEST.tank;
    const [TW, TH] = MANIFEST.sprites.tank;
    const mk = 300 / TH;
    const tx = 1300, ty = 668; // top-left of the painting
    const pw = Math.round(((TM.inlet[1] + TM.exit[1]) / 2) * mk);
    const ix = tx + TM.inlet[0] * mk;
    const [ix0, iy0, iw, ih] = TM.interior.map((v, i) => (i < 2 ? [tx, ty][i] : 0) + v * mk);
    const ey = iy0 + ih * 0.42; // outlet centred on the water line
    const flX = tx + ((TM.exitFlange[0] + TM.exitFlange[2]) / 2) * mk;
    this.tankBox = { x0: ix0, x1: ix0 + iw, top: iy0 + ih * 0.42, bot: iy0 + ih };
    const pts = [[330, ground + 10], [330, 590], [ix, 590], [ix, ty + 2]];
    this.pipe = pipeRun(pts, { kind: 'glass', w: pw, capStart: true, capEnd: false, water: 0.6, waterPts: pts, routePts: [...pts.slice(0, -1), [ix, iy0 + ih * 0.6]] });
    const out = pipeRun([[flX, ey], [2010, ey]], { kind: 'glass', w: pw, capStart: false, capEnd: false, water: 0.6 });
    const flange = sprite('exit_flange', { h: (TM.exitFlange[3] - TM.exitFlange[1]) * mk, x: flX, y: ey });
    // the tank's own fill and drain stubs continue: fill up to the surface, drain away under the ground
    const fx = tx + TM.fill[0] * mk, dy = ty + TM.drain[0] * mk;
    const fill = pipeRun([[fx, ground + 8], [fx, ty + 2]], { kind: 'metal', w: TM.fill[1] * mk, capStart: true, capEnd: false });
    const drain = pipeRun([[tx + 2, dy], [tx - 90, dy], [tx - 90, 1120]], { kind: 'metal', w: TM.drain[1] * mk, capStart: false, capEnd: false });
    const img = (n) => s('image', { href: spriteSrc(n), x: tx, y: ty, width: TW * mk, height: TH * mk, preserveAspectRatio: 'none' });
    const water = s('rect', { x: ix0, y: this.tankBox.top, width: iw, height: ih * 0.58, fill: '#45B9DF', opacity: 0.92 });
    const hole = `M${tx - 2} ${ty - 2}h${TW * mk + 4}v${TH * mk + 4}h${-TW * mk - 4}Z M${ix0 + 1} ${iy0 + 1}V${iy0 + ih - 1}H${ix0 + iw - 1}V${iy0 + 1}Z`;
    const front = g({ 'clip-path': 'url(#menuTankClip)' }, [img('tank_front')]);
    this.fish = new Fish(this.scope, { size: 34 });
    near.append(
      s('defs', {}, [s('clipPath', { id: 'menuTankClip' }, [s('path', { d: hole, 'clip-rule': 'evenodd' })])]),
      fill.front, drain.front, img('tank'), this.pipe.back, out.back, water, this.fish.el, front, this.pipe.front, out.front, flange.el,
    );
    this.bubbles = g();
    near.appendChild(this.bubbles);

    // title + buttons
    const logo = h('div', { class: 'logo enter-drop' }, [h('img', { class: 'logo-img', src: url('assets/ui/title_logo.webp'), alt: 'Flush Frenzy' })]);
    const started = progress.introSeen || progress.nextLevel > 0;
    const play = button({ variant: 'cream', cls: 'btn-round btn-play btn-play-idle', aria: started && !progress.completed ? 'Continue' : 'Play', onClick: () => this.play() });
    const row = h('div', { class: 'row' }, [
      started ? button({ icon: 'restart', variant: 'cream', cls: 'btn-round', aria: 'Start over', onClick: () => { resetProgress(); progress.introSeen = false; save(); this.play(); } }) : null,
    ]);
    this.soundBtn = button({ icon: settings.muted ? 'soundOff' : 'soundOn', cls: 'btn-round', aria: 'Sound on or off', onClick: () => {
      settings.muted = !settings.muted;
      save();
      audio.applySettings();
      setIcon(this.soundBtn, settings.muted ? 'soundOff' : 'soundOn');
    } });
    this.ui.append(logo, h('div', { class: 'menu-buttons enter-rise' }, [play, row]), h('div', { class: 'menu-corner' }, [this.soundBtn]));
  }

  start() {
    music.play('bathroom');
    const route = this.pipe.route;
    let sp = 0;
    let bt = 0;
    this.scope.tick((dt) => {
      sp = (sp + dt * 0.12) % route.length;
      const p = route.at(sp);
      this.fish.x = p.x;
      this.fish.y = p.y;
      this.fish.orient(p.angle, { maxTilt: 40 });
      bt -= dt;
      if (bt < 0 && !settings.reducedMotion) {
        bt = 700 + Math.random() * 1100;
        const B = this.tankBox;
        const b = sprite('bubble', { w: 8 + Math.random() * 8, x: B.x0 + 14 + Math.random() * (B.x1 - B.x0 - 28), y: B.bot - 6, opacity: 0.7 });
        this.bubbles.appendChild(b.el);
        const x0 = b.x;
        const rise = b.y - B.top - 8;
        this.scope.anim(2600, (t) => {
          b.y = B.bot - 6 - t * rise;
          b.x = x0 + Math.sin(t * 9) * 6;
          b.place();
          b.el.setAttribute('opacity', (0.7 * (1 - t)).toFixed(2));
        }, (t) => t).then(() => b.el.remove());
      }
    });
    // slow drone drift over the map
    this.scope.run(async () => {
      while (true) {
        await this.cam.to({ x: 1000, y: 560, z: 1.04 }, 7000);
        await this.cam.to({ x: 920, y: 520, z: 1.0 }, 7000);
      }
    });
  }

  play() {
    audio.unlock();
    if (!progress.introSeen) return scenes.go('intro');
    const k = progress.completed ? 0 : Math.min(progress.nextLevel, 8);
    scenes.go('play', { k });
  }
}
