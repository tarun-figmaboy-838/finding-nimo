// Screens 03-05 — the bathroom, the accident and the journey down. Played in
// the same world (stage-0 coordinates) as the tutorial, so the last frame of
// the journey IS the first frame of the tutorial.
import { Scene, scenes } from '../core/scenes.js';
import { Camera } from '../core/camera.js';
import { g, s } from '../utils/svg.js';
import { url } from '../core/assets.js';
import { MANIFEST } from '../core/manifest.js';
import { h } from '../utils/dom.js';
import { clock } from '../core/clock.js';
import { soilLayer, buildStage, buildHouse, FLOOR_Y, BATH, TOILET, SOIL_TOP } from '../components/world.js';
import { installDefs, ENTRY } from '../components/tank.js';
import { ensureFlowCss } from '../components/pipes.js';
import { sprite } from '../core/sprite.js';
import { Fish } from '../characters/fish.js';
import { Girl } from '../characters/girl.js';
import { Dialogue } from '../components/dialogue.js';
import { button } from '../components/ui.js';
import { openPause, isPaused } from '../components/pause.js';
import { sfx } from '../audio/sfx.js';
import { music } from '../audio/music.js';
import { settings, progress, save } from '../core/state.js';
import { ease as E } from '../animations/ease.js';

const GIRL_K = 1.22;

export class IntroScene extends Scene {
  async enter() {
    installDefs();
    ensureFlowCss();
    this.cam = new Camera(this.scope, { free: true, minZ: 0.4 });
    const soil = g(), back = g(), mid = g(), fish = g(), front = g();
    this.root.append(soil, back, mid, fish, front);
    for (const l of [soil, back, mid, fish, front]) this.cam.addLayer(l, 1);
    soil.appendChild(soilLayer(0, { x0: -2600, x1: 4700, y0: SOIL_TOP, y1: 2500 }));
    this.house = buildHouse();
    back.appendChild(this.house.back);
    this.stages = [0, 1].map((j) => buildStage(j, 0, this.scope, 'next'));
    for (const st of this.stages) back.appendChild(st.back);
    // a stray rubber duck bobbing in the glass pipe
    this.duck = sprite('duck', { w: 46, x: 300, y: -172 });
    fish.appendChild(this.duck.el);
    this.girl = new Girl(this.scope, { x: -760, y: FLOOR_Y + 14, scale: GIRL_K });
    mid.append(this.girl.el);
    this.fishG = fish;
    this.fish = new Fish(this.scope, { size: 40, expression: 'happy' });
    this.fish.hover = false;
    fish.appendChild(this.fish.el);
    fish.appendChild(this.house.toiletG); // toilet front of the flying fish; vortex inside it
    for (const st of this.stages) front.appendChild(st.front);
    this.fxG = g();
    front.appendChild(this.fxG);
    this.route = this.stages[0].tank.entryPipe.route;
    const dp = this.route.at(this.route.length * 0.5 + 80);
    this.duck.x = dp.x;
    this.duck.y = dp.y - 6;
    this.duck.place();

    this.dialogue = new Dialogue(this.ui, this.scope);
    this.dialogue.register('girl', { anchor: () => this.cam.worldToScreen(this.girl.head().x, this.girl.head().y), setTalking: (on) => this.girl.setTalking(on) });
    this.dialogue.register('fish', { anchor: () => this.cam.worldToScreen(this.fish.head().x, this.fish.head().y), setTalking: (on) => this.fish.setTalking(on) });
    this.skipBtn = button({ label: 'Skip', icon: 'skip', variant: 'cream', cls: 'skip-btn', onClick: () => this.finish(true) });
    this.ui.appendChild(this.skipBtn);
    this.scope.on(window, 'keydown', (e) => {
      if (isPaused()) return;
      if (e.key === 'Escape' || e.key === 'p') openPause({ canRestart: true, onRestart: () => scenes.go('intro'), onMenu: () => scenes.go('menu') });
      if (e.key === 's' || e.key === 'S') this.finish(true);
    });
    this.cam.set({ x: BATH.cx, y: BATH.cy, z: 1 });
    this.carry = true;
    this.scope.tick(() => {
      if (!this.carry) return;
      const b = this.girl.bowl();
      this.fish.x = b.x + Math.sin(clock.time / 400) * 6;
      this.fish.y = b.y + 6;
      this.fish.facing = Math.sin(clock.time / 1600) > 0 ? 1 : -1;
    });
  }

  start() {
    this.scope.run(() => this.film());
  }

  async film() {
    const sc = this.scope, cam = this.cam, girl = this.girl, fish = this.fish, H = this.house;
    music.play('bathroom');
    // Screen 03 — establishing shot, then the girl walks in; slow push towards the bowl
    await sc.wait(700);
    girl.onStep = () => sfx.tick();
    const walk = girl.walkTo(470, 250);
    await sc.wait(1600);
    cam.to({ x: 420, y: FLOOR_Y - 270, z: 1.32 }, 3600);
    await walk;
    girl.onStep = null;
    await sc.wait(250);
    fish.setExpression('happy');
    await this.dialogue.say('g_lovely', { hold: 300 });
    // Screen 04 — the accident
    sfx.tick();
    await sc.anim(380, (t) => (girl.x = 470 + 60 * t));
    girl.setState('slip');
    sfx.slip();
    clock.scale = settings.reducedMotion ? 1 : 0.4; // slow motion
    cam.punch(0.05);
    await cam.to({ x: 640, y: FLOOR_Y - 270, z: 1.4 }, 500);
    await sc.wait(260);
    girl.setState('flail');
    fish.setExpression('shocked');
    sfx.whistleUp(0.9);
    this.carry = false;
    // the fish's comic arc from the bowl into the toilet water
    const a = girl.bowl();
    const b = { x: TOILET.water.x, y: TOILET.water.y + 6 };
    const peak = Math.min(a.y, b.y) - 210;
    const flight = sc.anim(1150, (t) => {
      fish.x = a.x + (b.x - a.x) * t;
      const u = 1 - t;
      fish.y = u * u * a.y + 2 * u * t * peak + t * t * b.y;
      fish.rot = t * 540;
      fish.size = 40 + Math.sin(t * Math.PI) * 18;
    }, (t) => t);
    sc.run(() => this.dialogue.say('f_uhoh', { hold: 0 }));
    await sc.wait(500);
    girl.setState('sit');
    sfx.clank();
    await flight;
    fish.rot = 0;
    fish.size = 40;
    clock.scale = 1;
    sfx.splash(1.2);
    cam.shake(10, 260);
    this.splash(b.x, b.y - 6);
    fish.setExpression('dizzy');
    // the girl's shocked reaction
    await sc.wait(250);
    girl.setState('cheeks');
    sfx.sting();
    await this.dialogue.say('g_ohno', { hold: 150 });
    // push in on the bowl, then cut to the view straight down into it
    await cam.to({ x: TOILET.water.x, y: TOILET.water.y - 10, z: 2.4 }, 900, E.inOutCubic);
    fish.el.setAttribute('opacity', 0);
    const shot = await this.bowlShot();
    // Screen 05 — down through the floor into the buried pipes
    this.fishG.appendChild(fish.el); // now inside the soil pipes
    fish.size = 72;
    fish.rot = 0;
    fish.hover = false;
    fish.el.setAttribute('opacity', 1);
    fish.opacity = 1;
    const r = this.route;
    let s = 70; // starts just inside the pipe, under the floor
    fish.x = r.at(s).x;
    fish.y = r.at(s).y;
    fish.setExpression('fast');
    // keep the view's top edge under the house floor (nothing exists beside the house)
    const below = (y) => Math.max(y, SOIL_TOP + 40 + 540 / cam.z);
    // the close-up dissolves straight into the pipe under the floor
    cam.set({ x: ENTRY.x - 100, y: Math.max(-80, SOIL_TOP + 40 + 540 / 1.35), z: 1.35 });
    cam.minTop = SOIL_TOP + 40; // from here on the view never shows above the ground line
    await sc.anim(380, (t) => shot.setAttribute('opacity', (1 - t).toFixed(2)));
    shot.remove();
    music.play('underground');
    cam.follow(() => ({ x: fish.x + 60, y: below(fish.y + 40) }), { z: 1.3, lambda: 4 });
    const travel = (to, speed = 620) => fish.travel(r, { s0: s, s1: to, speed, accel: 0.1, onStep: (ss) => (s = ss) }).then(() => (s = to));
    // first drop + bend, dizzy, "Where am I going?!"
    const seg1 = r.length * 0.2;
    await travel(seg1);
    fish.setExpression('dizzy');
    sc.run(() => this.dialogue.say('f_where', { hold: 0 }));
    await travel(r.length * 0.34, 520);
    // the stray rubber duck
    const sDuck = r.length * 0.5;
    fish.setExpression('shocked');
    await travel(sDuck - 50, 560);
    sfx.squeak();
    const d0 = this.duck.y;
    sc.anim(700, (t) => {
      this.duck.rot = Math.sin(t * Math.PI * 3) * 25;
      this.duck.y = d0 - Math.sin(t * Math.PI) * 18;
      this.duck.place();
    });
    fish.setExpression('happy');
    // drone reveal: pull out to the buried network, then back to the first tank
    cam.setFollowZoom(0.56);
    await travel(r.length * 0.86, 700);
    cam.setFollowZoom(1.05);
    fish.setExpression('excited');
    await travel(r.length - 8, 640);
    this.finish(false);
  }

  /** Close-up straight down into the bowl: dizzy fish, the water swirls, down the drain. */
  async bowlShot() {
    const sc = this.scope, B = MANIFEST.bowlTop;
    const k = 1920 / B.w;
    const [wx, wy, rx, ry] = B.water.map((v) => v * k);
    const shot = g({ opacity: 0 });
    const zoom = g();
    const vortex = sprite('vortex', { w: rx * 2.1, x: wx, y: wy, opacity: 0 });
    vortex.sy = ry / rx;
    vortex.place();
    const fish = new Fish(sc, { size: 230, expression: 'dizzy', x: wx - 70, y: wy + 30 });
    fish.hover = false;
    const ring = sprite('ripple', { w: 300, x: wx - 70, y: wy + 40, opacity: 0.8 });
    zoom.append(
      s('image', { href: url('assets/bg/bowl_top.webp'), x: 0, y: (1080 - B.h * k) / 2, width: 1920, height: B.h * k, preserveAspectRatio: 'none' }),
      s('defs', {}, [s('clipPath', { id: 'bowlTopWater' }, [s('ellipse', { cx: wx, cy: wy + (1080 - B.h * k) / 2, rx, ry })])]),
      g({ 'clip-path': 'url(#bowlTopWater)' }, [g({ transform: `translate(0 ${(1080 - B.h * k) / 2})` }, [ring.el, vortex.el, fish.el])]),
    );
    shot.appendChild(zoom);
    this.root.appendChild(shot);
    sfx.splash(0.6);
    await sc.anim(260, (t) => shot.setAttribute('opacity', t.toFixed(2)));
    // the fish bobs, dizzy, rings spreading on the water
    sc.anim(900, (t) => {
      ring.sx = ring.sy = 0.6 + t * 0.9;
      ring.place();
      ring.el.setAttribute('opacity', (0.8 * (1 - t)).toFixed(2));
    });
    await sc.anim(1000, (t) => {
      fish.y = wy + 30 + Math.sin(t * Math.PI * 3) * 10;
      fish.rot = Math.sin(t * Math.PI * 2) * 12;
    });
    fish.setExpression('shocked');
    sfx.swirl(2.6);
    // the water swirls; the fish spirals in and down the drain while the view leans in
    await sc.anim(2400, (t) => {
      vortex.el.setAttribute('opacity', Math.min(1, t * 2.2).toFixed(2));
      vortex.rot = t * 1260;
      vortex.place();
      const r = (1 - t) ** 1.25, ang = Math.PI * 0.8 + t * Math.PI * 7;
      fish.x = wx + Math.cos(ang) * rx * 0.5 * r;
      fish.y = wy + Math.sin(ang) * ry * 0.5 * r;
      fish.rot = t * 1440;
      fish.size = 230 * (1 - t * 0.94);
      zoom.setAttribute('transform', `translate(960 540) scale(${(1 + 0.3 * t).toFixed(4)}) translate(-960 -540)`);
    }, E.inQuad);
    fish.el.setAttribute('opacity', 0);
    sfx.whoosh(1.1, true);
    await sc.wait(200);
    return shot;
  }

  splash(x, y) {
    const sp = sprite('splash', { w: 120, ax: 0.5, ay: 0.85, x, y });
    const dr = sprite('droplets', { w: 110, x, y: y - 40 });
    this.fxG.append(sp.el, dr.el);
    this.scope.anim(800, (t) => {
      sp.sy = 0.5 + t * 0.7;
      sp.place();
      dr.y = y - 40 - t * 40;
      dr.place();
      sp.el.setAttribute('opacity', (1 - t).toFixed(2));
      dr.el.setAttribute('opacity', (1 - t).toFixed(2));
    }).then(() => {
      sp.el.remove();
      dr.el.remove();
    });
  }

  finish(skipped) {
    if (this.done) return;
    this.done = true;
    clock.scale = 1;
    progress.introSeen = true;
    save();
    if (skipped) return scenes.go('play', { k: 0 });
    const c = this.cam.state;
    scenes.go('play', { k: 0, cam: c, fishAt: { x: this.fish.x, y: this.fish.y } }, { transition: 'cut' });
  }
}
