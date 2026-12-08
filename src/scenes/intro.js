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
    this.fish = new Fish(this.scope, { size: 27, expression: 'happy' });
    this.fish.hover = false;
    // while carried the fish swims INSIDE the bowl: clipped to the painted bowl water
    this.bowlClip = s('ellipse', { cx: 0, cy: 0, rx: 1, ry: 1 });
    this.carryG = g({ 'clip-path': 'url(#introBowlWater)', opacity: 0.92 }, [this.fish.el]);
    fish.append(s('defs', {}, [s('clipPath', { id: 'introBowlWater' }, [this.bowlClip])]), this.carryG);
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
      const b = this.girl.bowl(), k = GIRL_K, f = this.girl.facing;
      // water of the painted bowl: centre (-3, +13), radii 31 x 21 (atlas px) from the bowl anchor
      const cx = b.x - 3 * k * f, cy = b.y + 13 * k;
      this.bowlClip.setAttribute('cx', cx.toFixed(1));
      this.bowlClip.setAttribute('cy', cy.toFixed(1));
      this.bowlClip.setAttribute('rx', (31 * k).toFixed(1));
      this.bowlClip.setAttribute('ry', (21 * k).toFixed(1));
      // swims in the clear upper water, above her hands
      const sw = Math.sin(clock.time / 520);
      this.fish.x = cx + (9 + sw * 6) * k * f;
      this.fish.y = cy - 6 * k + Math.sin(clock.time / 330) * 1.5;
      this.fish.facing = Math.cos(clock.time / 520) > 0 ? f : -f;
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
    this.carryG.removeAttribute('clip-path'); // out of the bowl
    this.carryG.setAttribute('opacity', 1);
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
    const oy = (1080 - B.h * k) / 2;
    const [wx, wy, rx, ry] = B.water.map((v) => v * k);
    const dx = wx, dy = wy + 15 * k; // the drain hole sits a little below the water centre
    const shot = g({ opacity: 0 });
    const zoom = g();
    // the painted vortex is round: spin it INSIDE an oval scale centred on the drain, so the
    // spiral always fills exactly the oval water (clipped to it), never wobbling out of the bowl
    const R = Math.max(rx, ry * (rx / ry)) * 1.16;
    const vortex = sprite('vortex', { w: R * 2, x: 0, y: 0 });
    const spin = g({}, [vortex.el]);
    const oval = g({ transform: `translate(${dx} ${dy}) scale(1 ${(ry / rx).toFixed(4)})`, opacity: 0 }, [spin]);
    const funnel = s('ellipse', { cx: dx, cy: dy, rx: 1, ry: 1, fill: 'url(#bowlFunnel)', opacity: 0 });
    const fish = new Fish(sc, { size: 230, expression: 'dizzy', x: wx - 70, y: wy + 30 });
    fish.hover = false;
    const ring = sprite('ripple', { w: 300, x: wx - 70, y: wy + 40, opacity: 0.8 });
    zoom.append(
      s('image', { href: url('assets/bg/bowl_top.webp'), x: 0, y: oy, width: 1920, height: B.h * k, preserveAspectRatio: 'none' }),
      s('defs', {}, [
        s('clipPath', { id: 'bowlTopWater' }, [s('ellipse', { cx: wx, cy: wy + oy, rx, ry })]),
        s('radialGradient', { id: 'bowlFunnel' }, [
          s('stop', { offset: 0, 'stop-color': '#0b2a3d', 'stop-opacity': 0.95 }),
          s('stop', { offset: 0.45, 'stop-color': '#174a66', 'stop-opacity': 0.55 }),
          s('stop', { offset: 1, 'stop-color': '#2a7aa0', 'stop-opacity': 0 }),
        ]),
      ]),
      g({ 'clip-path': 'url(#bowlTopWater)' }, [g({ transform: `translate(0 ${oy})` }, [ring.el, oval, funnel, fish.el])]),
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
    // the water swirls faster and faster; the fish spirals in along the oval and down the drain
    const x0 = fish.x - dx, y0 = fish.y - dy;
    const a0 = Math.atan2(y0 / ry, x0 / rx), r0 = Math.min(0.85, Math.hypot(x0 / rx, y0 / ry));
    await sc.anim(2600, (t) => {
      const e = t * t;
      oval.setAttribute('opacity', Math.min(0.82, t * 2.4).toFixed(2));
      spin.setAttribute('transform', `rotate(${(-e * 1500).toFixed(1)})`);
      const fr = 0.12 + 0.5 * t;
      funnel.setAttribute('rx', (rx * fr).toFixed(1));
      funnel.setAttribute('ry', (ry * fr).toFixed(1));
      funnel.setAttribute('opacity', Math.min(1, t * 1.6).toFixed(2));
      const r = r0 * (1 - t) ** 1.3, ang = a0 - e * Math.PI * 7;
      fish.x = dx + Math.cos(ang) * rx * r;
      fish.y = dy + Math.sin(ang) * ry * r;
      fish.rot = -e * 1440;
      fish.size = 230 * (1 - t * 0.94);
      fish.el.setAttribute('opacity', t > 0.85 ? ((1 - t) / 0.15).toFixed(2) : 1);
      zoom.setAttribute('transform', `translate(960 540) scale(${(1 + 0.3 * t).toFixed(4)}) translate(-960 -540)`);
    }, (t) => t);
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
