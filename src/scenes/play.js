// The shared, data-driven gameplay scene: the interactive tutorial (stage 0)
// and all eight levels. One continuous soil world; each scene renders the
// previous, current and next tanks so arriving and leaving are seamless.
import { Scene, scenes } from '../core/scenes.js';
import { Camera } from '../core/camera.js';
import { g } from '../utils/svg.js';
import { h, fracEl, pick } from '../utils/dom.js';
import { Fraction } from '../utils/fraction.js';
import { ALL_STAGES, LEVELS } from '../levels/levels.js';
import { soilLayer, buildStage, buildHouse, STEP, SOIL_TOP } from '../components/world.js';
import { installDefs, TANK, ENTRY, SUPPLY, DRAIN } from '../components/tank.js';
import { ensureFlowCss } from '../components/pipes.js';
import { sprite } from '../core/sprite.js';
import { Fish } from '../characters/fish.js';
import { buildMechanism } from './mechanisms.js';
import { Hud, Dock } from '../components/hud.js';
import { Dialogue } from '../components/dialogue.js';
import { button } from '../components/ui.js';
import { openPause, isPaused } from '../components/pause.js';
import { sfx } from '../audio/sfx.js';
import { music } from '../audio/music.js';
import { voice } from '../audio/voice.js';
import { settings, completeStage, progress, save } from '../core/state.js';
import { preloadStage, preloadEnding } from '../core/assets.js';
import { ease as E, clamp } from '../animations/ease.js';
import { qaSpeed } from '../core/clock.js';

// the still camera while a question is open: the tank fills the screen to the right of the
// fill valve (world y 125) down to the dock (screen y 890), centred; the UI sits in the empty top-left corner
const QZ = 1.25;
const QCAM = { x: TANK.cx, y: 125 + 540 / QZ, z: QZ }; // tank centred on screen
const FISH_SIZE = 80;
const FISH_H = FISH_SIZE * 0.8;

const rawOf = (str) => {
  const [n, d] = String(str).split('/').map(Number);
  return { n, d: d ?? 1 };
};

export class PlayScene extends Scene {
  async enter() {
    installDefs();
    ensureFlowCss();
    const k = (this.k = this.params.k ?? 0);
    const S = ALL_STAGES[k];
    this.isTut = k === 0;

    // ---------- world layers (all p = 1: pipes are buried in the soil) ----------
    this.cam = new Camera(this.scope, { free: true, minZ: 0.4 });
    this.lSoil = g({ class: 'l-soil' });
    this.lBack = g({ class: 'l-back' });
    this.lFish = g({ class: 'l-fish' });
    this.lFront = g({ class: 'l-front' });
    this.root.append(this.lSoil, this.lBack, this.lFish, this.lFront);
    for (const l of [this.lSoil, this.lBack, this.lFish, this.lFront]) this.cam.addLayer(l, 1);

    this.lSoil.appendChild(soilLayer(k, { x0: -2600, x1: 4700, y0: k === 0 ? SOIL_TOP : -1500, y1: 2500 }));
    if (k <= 1) {
      const house = buildHouse();
      const off = g({ transform: `translate(${-k * STEP.x} ${-k * STEP.y})` }, [house.back, house.toiletG]);
      this.lBack.appendChild(off);
    }
    this.stages = [];
    for (const j of [k - 1, k, k + 1]) {
      if (j < 0 || j >= ALL_STAGES.length) continue;
      const st = buildStage(j, k, this.scope, j < k ? 'done' : j === k ? 'live' : 'next');
      this.stages.push(st);
      this.lBack.appendChild(st.back);
    }
    for (const st of this.stages) this.lFront.appendChild(st.front);
    const live = (this.live = this.stages.find((s) => s.j === k));
    this.L = live.level;
    this.tank = live.tank;
    this.tank.showScale(false);
    this.d = this.tank.d;

    this.fxG = g({ class: 'fx' });
    this.lFish.appendChild(this.fxG);
    this.fish = new Fish(this.scope, { size: FISH_SIZE });
    this.fish.enableTrail(this.fxG);
    this.lFish.appendChild(this.fish.el);
    this.inTank = false;
    this.scope.tick(() => this._keepSubmerged());

    this.mech = buildMechanism(S.mechanism, { tank: this.tank, scope: this.scope, layer: live.front, back: live.back });

    // ---------- HUD / dock / dialogue ----------
    this.hud = new Hud(this.ui, {
      levelIndex: k,
      total: LEVELS.length,
      title: S.name,
      onPause: () => this.pause(),
      onReplay: () => this.replay(),
    });
    this.hud.showTop(false);
    this.options = S.options.map((o) => ({ raw: rawOf(o), f: Fraction.from(o) }));
    this.dock = new Dock(this.ui, this.options, {
      onChange: (kind, v) => this._onPick(kind, v),
      onConfirm: (a, i) => this._onConfirm(a, i),
    });
    this.dialogue = new Dialogue(this.ui, this.scope);
    this.dialogue.setSafeArea({ top: 140, bottom: 860 });
    this.dialogue.register('fish', {
      anchor: () => this.cam.worldToScreen(this.fish.head().x, this.fish.head().y),
      setTalking: (on) => this.fish.setTalking(on),
    });
    this.dialogue.narratorTarget = (text) => this._narrate(text);
    this.attempts = 0;
    this.instruction = null;
    this.scope.on(window, 'keydown', (e) => this._key(e));

    // start camera: continue exactly where the previous scene's camera was
    if (this.params.cam) this.cam.set(this.params.cam);
    else this.cam.set({ x: ENTRY.x + 120, y: 60, z: 1.05 });
    if (this.params.fishAt) {
      this.fish.x = this.params.fishAt.x;
      this.fish.y = this.params.fishAt.y;
      this.fish.orient(Math.PI / 2);
    } else {
      this.fish.x = ENTRY.x;
      this.fish.y = -260;
    }
    this.fish.render();
    progress.nextLevel = Math.max(progress.nextLevel, k);
    save();
    preloadStage(k < 8 ? `level${k + 1}` : 'ending');
    if (k === 8) preloadEnding();
  }

  start() {
    this.scope.run(async () => {
      music.play(this.params.cam ? 'underground' : 'underground');
      await this.arrive();
      music.play('puzzle', { fade: 2 });
      if (this.isTut) await this.tutorial();
      else {
        await this.introBeats();
        await this.questionLoop();
      }
    });
  }

  // ------------------------------------------------------------ helpers
  get waterY() {
    return this.tank.surfaceY();
  }

  /** Fish home spot: mid-water, near the exit side, always submerged. */
  homeSpot() {
    const top = this.waterY + FISH_H / 2 + 8;
    const bot = TANK.yBot - FISH_H / 2 - 8;
    return { x: TANK.x1 - 92, y: clamp((top + bot) / 2, top, Math.max(top, bot)) };
  }

  _keepSubmerged() {
    if (!this.inTank) return;
    const f = this.fish;
    const top = this.waterY + FISH_H / 2 + 6;
    const bot = TANK.yBot - FISH_H / 2 - 6;
    const y = clamp(f.y, top, Math.max(top, bot));
    if (y !== f.y) f.y = f.y + (y - f.y) * 0.25;
    f.x = clamp(f.x, TANK.x0 + FISH_SIZE * 0.6, TANK.x1 - FISH_SIZE * 0.55);
  }

  _narrate(text) {
    if (text) this.hud.setCard([text], { narrating: true, iconName: 'speech' });
    else if (this.instruction) this.hud.setCard(...this.instruction);
    else this.hud.setCard(null);
  }

  setInstruction(parts, opts = {}) {
    const { reveal, ...keep } = opts; // the words pop in once; coming back to the card they just stand
    this.instruction = [parts, keep];
    this.hud.setCard(parts, opts);
    void reveal;
  }

  say(id, o) {
    this.lastLine = id;
    return this.dialogue.say(id, o);
  }

  replay() {
    if (this.replayId && this.replayId === this.L.vo?.question) this.scope.run(() => this.ask());
    else if (this.replayId) this.scope.run(() => this.say(this.replayId));
  }

  pause() {
    openPause({
      onRestart: () => scenes.go('play', { k: this.k }),
      onMenu: () => scenes.go('menu'),
    });
  }

  _key(e) {
    if (isPaused() || e.repeat) return;
    const key = e.key.toLowerCase();
    if (key === 'escape' || key === 'p') return this.pause();
    if (this.dock.locked) return;
    if (key === 'a' && !this.dock.addBtn.disabled) this.dock.addBtn.click();
    else if (key === 'd' && !this.dock.drainBtn.disabled) this.dock.drainBtn.click();
    else if (/^[1-4]$/.test(key)) this.dock.fracBtns[Number(key) - 1]?.click();
    else if (key === 'enter' && !this.dock.confirmBtn.disabled) this.dock.confirmBtn.click();
  }

  // ------------------------------------------------------------ arrival
  async arrive() {
    const f = this.fish;
    const sc = this.scope;
    f.setExpression('fast');
    this.cam.follow(() => ({ x: f.x + 80, y: f.y + 120 }), { z: this.cam.z, lambda: 5 });
    // slide down the last part of the entry pipe
    const y0 = f.y;
    const yEnd = ENTRY.bottom;
    if (yEnd - y0 > 4) {
      f.orient(Math.PI / 2);
      await sc.anim(((yEnd - y0) / 700) * 1000, (t) => (f.y = y0 + (yEnd - y0) * t), (t) => t);
    }
    // drop into the water
    this.cam.follow(() => ({ x: (f.x + TANK.cx) / 2 + 40, y: f.y + 60 }), { z: 1.05, lambda: 3 });
    const surf = this.waterY;
    const yIn = surf + FISH_H;
    const fy = f.y;
    await sc.anim(((yIn - fy) / 1100) * 1000 + 120, (t) => (f.y = fy + (yIn - fy) * t), E.inQuad);
    sfx.splash(1);
    this._splash(f.x, surf);
    this.inTank = true;
    f.rot = 0;
    f.facing = 1;
    f.setExpression('dizzy');
    f.squash(1.25, 0.8);
    await sc.wait(500);
    const hs = this.homeSpot();
    f.setExpression('normal');
    await f.swimTo(hs.x - 40, hs.y, 1100, E.inOutSine);
    this.cam.follow(null);
  }

  _splash(x, y) {
    const sp = sprite('splash', { w: 140, ax: 0.5, ay: 0.85, x, y: y + 6 });
    this.fxG.appendChild(sp.el);
    const rip = sprite('ripple', { w: 120, x, y: y + 4, opacity: 0.8 });
    this.fxG.appendChild(rip.el);
    this.scope.anim(700, (t) => {
      sp.sy = 0.6 + t * 0.6;
      sp.place();
      sp.el.setAttribute('opacity', (1 - t).toFixed(2));
      rip.sx = 0.6 + t;
      rip.sy = 0.6 + t;
      rip.place();
      rip.el.setAttribute('opacity', (0.8 * (1 - t)).toFixed(2));
    }).then(() => {
      sp.el.remove();
      rip.el.remove();
    });
  }

  // ------------------------------------------------------------ level intro beats
  async toast(on = true) {
    return; // no level pop-up plates: the scene itself introduces each tank
    // eslint-disable-next-line no-unreachable
    if (!on) {
      this.toastEl?.classList.add('leave-fade');
      const el = this.toastEl;
      setTimeout(() => el?.remove(), 400);
      this.toastEl = null;
      return;
    }
    this.toastEl = h('div', { class: 'level-toast panel panel-deep enter-pop' }, [
      h('div', { class: 'k', text: this.isTut ? 'Tutorial' : `Level ${this.k}` }),
      h('div', { class: 'n', text: ALL_STAGES[this.k].name }),
    ]);
    this.ui.appendChild(this.toastEl);
  }

  async introBeats() {
    const sc = this.scope, cam = this.cam, t = this.tank;
    // 1. wide: the whole buried tank with its pipes
    this.toast(true);
    sfx.whoosh(0.9, false);
    await cam.to({ x: 990, y: 470, z: 0.74 }, 1500);
    await sc.wait(500);
    this.toast(false);
    // 2-3. push in to the fish and the exit it must reach
    const ex = TANK.x1 + 60;
    await cam.to({ x: (this.fish.x + ex) / 2 + 40, y: (this.fish.y + t.exit.y) / 2, z: 1.3 }, 1300);
    this.fish.setExpression(this.L.action === 'add' ? 'up' : 'worried');
    await sc.wait(350);
    // 4. the target line on the glass: the gate opens when the water sits on it
    await cam.to({ x: 940, y: (t.surfaceY() + t.latchY) / 2, z: 1.05 }, 1000);
    t.fadeIn(t.targetLine, 400);
    sfx.pop();
    await t.revealDivisions(150);
    // 5. settle: the camera stays still from here while the player thinks
    await cam.to(QCAM, 900);
    this.fish.setExpression('normal');
  }

  /**
   * The question is the fish's request, shown like an order: the amount it needs as a big chip,
   * then its line (stacked fractions, focus words in colour), then the short instruction.
   */
  questionParts() {
    const L = this.L;
    return [[L.ask.text], { amount: L.ask.amount }];
  }

  /** Show the request with its words popping in as the fish says it. */
  async ask() {
    const [parts, opts] = this.questionParts();
    this.setInstruction(parts, { ...opts, reveal: voice.duration(this.L.vo.question) });
    await this.say(this.L.vo.question, { caption: false, hold: 200 });
  }

  async questionLoop() {
    this.hud.showTop(true);
    this.replayId = this.L.vo.question;
    this.dock.show(true);
    this.dock.lock(true);
    this.picks = {};
    this._equation();
    await this.ask();
    await this.say('n_ask', { hold: 100, caption: false });
    this.dock.lock(false);
    this.dock.enableAll();
    // the rest is event-driven: _onConfirm
    await this.scope.until(() => this.solved);
  }

  // ------------------------------------------------------------ answers
  _onPick(kind, v) {
    this.picks = this.picks || {};
    this.picks[kind] = v;
    if (this.eqOn) this._equation();
    this.tutorialPick?.(kind, v);
    if (this.guiding) this._guide();
  }

  /** The live equation board: water now, then the picked action and amount, then the result. */
  _equation(result, tone = null) {
    const p = this.picks || {}, d = this.d;
    this.eqOn = true;
    // nothing to show until the first pick: the tank speaks for itself
    if (p.action == null && p.fraction == null && result === undefined) return this.hud.setEquation(null);
    this.hud.setEquation({
      start: this.L.current.over(d),
      op: p.action ?? null,
      amount: p.fraction != null ? this.options[p.fraction].f.over(d) : null,
      result,
      tone,
    });
  }

  /** After a third miss the hand shows the way, one step at a time (action, amount, Confirm). */
  _guide() {
    const L = this.L, d = this.dock, p = this.picks || {};
    if (p.action !== L.action) d.point(L.action === 'add' ? d.addBtn : d.drainBtn);
    else if (p.fraction !== L.correctIndex) d.point(d.fracBtns[L.correctIndex]);
    else d.point(d.confirmBtn);
  }

  _onConfirm(action, i) {
    if (this.busy) return;
    this.busy = true;
    this.dock.lock(true);
    this.scope.run(async () => {
      try {
        if (this.tutorialConfirm) await this.tutorialConfirm(action, i);
        else await this.evaluate(action, i);
      } finally {
        this.busy = false;
      }
    });
  }

  async evaluate(action, i) {
    const L = this.L;
    const chosen = this.options[i].f;
    const result = action === 'add' ? L.current.add(chosen) : L.current.sub(chosen);
    if (action === L.action && result.eq(L.target)) return this.correct(action, chosen);
    await this.wrong(action, chosen, result);
  }

  async wrong(action, chosen, result) {
    const L = this.L, t = this.tank, f = this.fish, d = this.d;
    this.attempts++;
    sfx.gentleWrong();
    this.dock.unpoint();
    const wrongOp = action !== L.action;
    const btn = wrongOp ? (action === 'add' ? this.dock.addBtn : this.dock.drainBtn) : this.dock.fracBtns[this.dock.choice];
    this.dock.shake(btn);
    this.hud.setHint(null);
    f.setExpression(wrongOp ? 'confused' : 'thinking');
    const overflow = result.gt(1), empty = !result.gt(0);
    this._equation(result.lt(0) ? null : result.over(d), 'wrong');
    const over = (fr) => { const o = fr.over(d); return `${o.n}/${o.d}`; }; // never simplified
    const need = over(L.target);
    const k = L.id;
    // show where that choice WOULD end (dashed ghost): the real water never moves
    const ghost = t.showGhost(overflow ? Fraction.from(1) : empty ? Fraction.from(0) : result, { overflow, empty });
    if (overflow || empty) {
      const line = overflow ? 'The tank can\u2019t hold that much.' : result.isZero ? 'That drains every drop!' : 'The tank does not have that much.';
      this.hud.setCard([line], { amount: need, tone: 'oops', reveal: 2.2 });
      await ghost;
      await this.say(`w_${k}`, { caption: false, hold: 0 });
      await this.say(overflow ? 'f_overflow' : 'f_tooempty', { hold: 250 });
    } else {
      // We need 4/5. You made 5/5. That is too much. Try again.
      const made = result.over(d);
      const madeText = `${made.n}/${made.d}`;
      const much = result.gt(L.target);
      // the chip keeps the amount we need; the board shows the sum; the card just says the verdict
      const lines = [`You made ${madeText}.`, `That is too ${much ? 'much' : 'little'}. Try again.`];
      const ids = [`w_${k}`, `m_${made.n}_${made.d}`, much ? 'fb_much' : 'fb_little'];
      this.hud.setCard(lines, { amount: need, tone: 'oops', reveal: ids.reduce((s, id) => s + voice.duration(id), 0) });
      await ghost;
      for (const id of ids) await this.say(id, { caption: false, hold: 60 });
      await this.scope.wait(400);
    }
    await t.hideGhost();
    this.hud.setCard(...this.instruction);
    // progressive hints: a hint for this tank, then the gap counted and the hand shows the way
    if (this.attempts === 2) {
      this.hud.setHint(L.hint);
      await this.say(`h_${k}`, { caption: false, hold: 150 });
    } else if (this.attempts >= 3) {
      const gap = t.sectionsBetween(L.current, L.target);
      gap.forEach((s, n) => t.section(s, 'gap', String(n + 1)));
      this.hud.setHint('Count the parts in the gap.');
      await this.say('n_hint_count', { caption: false, hold: 150 });
    }
    f.setExpression('normal');
    this.dock.clear();
    this.picks = {};
    this._equation();
    this.dock.lock(false);
    this.dock.enableAll();
    if (this.attempts >= 3) {
      this.guiding = true;
      this._guide();
    }
  }

  /** The 12-step correct-answer sequence (brief §10). */
  async correct(action, chosen) {
    const L = this.L, t = this.tank, f = this.fish, cam = this.cam, sc = this.scope;
    // 1-3. confirmed, input locked, subtle positive feedback
    this.hud.setHint(null);
    this.guiding = false;
    this.dock.unpoint();
    this.picks = { action, fraction: this.options.findIndex((o) => o.f.eq(chosen)) };
    this._equation(L.target.over(this.d), 'right');
    sfx.correct();
    this.dock.pop(this.dock.confirmBtn);
    f.setExpression('happy');
    t.clearSections();
    await sc.wait(450);
    this.dock.show(false);
    this.setInstruction(null); // solved: the question never comes back on its way out
    // 4. the right valve turns (camera visits it)
    const add = action === 'add';
    const valve = add ? t.inletValve : t.drainValve;
    await cam.to(add ? { x: SUPPLY.x - 60, y: 380, z: 1.25 } : { x: 640, y: DRAIN.y - 140, z: 1.2 }, 900);
    sfx.valve(2);
    const r0 = valve.rot;
    await sc.anim(900, (k) => {
      valve.rot = r0 + (add ? 1 : -1) * 540 * k;
      valve.place();
      this.mech.onValve?.(k);
    }, E.inOutCubic);
    // 5-7. water moves section by section, counted, stopping exactly on the line
    await cam.to({ x: 930, y: 520, z: 1.02 }, 700);
    const stop = add ? sfx.fill() : sfx.drain();
    f.setExpression(add ? 'up' : 'worried');
    const n = chosen.numeratorOver(this.d);
    await t.moveWater(L.target, {
      msPerSection: Math.max(650, 1900 / n),
      onSection: (kk) => {
        sfx.tick();
        this.mech.onDrain?.(kk / n);
      },
    });
    stop();
    sfx.splash(0.4);
    f.setExpression('excited');
    // 8. the mathematical relationship, shown with the water
    await this.showEquation(action, chosen);
    // 9. gate unlocks (level machine first, then the gate)
    t.countChip.setAttribute('opacity', 0);
    const ex = t.exit;
    await cam.to({ x: TANK.x1 + 150, y: ex.y - 40, z: 1.2 }, 900);
    await this.mech.reward();
    sfx.unlock();
    await t.openGate();
    sfx.gate();
    // 10. the fish celebrates
    await cam.to({ x: TANK.cx + 120, y: ex.y - 20, z: 1.1 }, 600);
    f.setExpression('celebrating');
    await this.celebrate();
    const line = pick(['f_perfect', 'f_justenough', 'f_moving', 'f_another']);
    f.setExpression('happy');
    await this.say(line, { hold: 150 });
    completeStage(this.k);
    // 11-12. through the exit and on to the next tank
    await this.leave();
  }

  async showEquation(action, chosen) {
    const L = this.L, t = this.tank;
    const d = this.d;
    const res = L.target.over(d);
    const opF = chosen.over(d);
    // the moved sections stay highlighted while the equation is read
    t.sectionsBetween(L.current, L.target).forEach((s) => t.section(s, 'equiv'));
    if (L.vo.equivalence) await this.say(L.vo.equivalence, { hold: 150 });
    this.hud.eq.classList.remove('right');
    void this.hud.eq.offsetWidth;
    this.hud.eq.classList.add('right'); // pulse again as it is read out
    await this.say(L.vo.equation || 'n_t_eq', { hold: 500, caption: false });
    t.clearSections();
    void res; void opF; void action;
  }

  async celebrate() {
    const f = this.fish, sc = this.scope;
    if (settings.reducedMotion) return sc.wait(600);
    const y0 = f.y;
    sfx.boing();
    await sc.anim(700, (k) => {
      f.rot = k * 360;
      f.y = y0 - Math.sin(k * Math.PI) * 26;
    }, E.inOutSine);
    f.rot = 0;
    for (let i = 0; i < 3; i++) {
      const sp = sprite('sparkle', { w: 40, x: f.x + (i - 1) * 46, y: f.y - 50 - (i % 2) * 20, opacity: 0 });
      this.fxG.appendChild(sp.el);
      sc.anim(700, (k) => {
        sp.el.setAttribute('opacity', Math.sin(k * Math.PI).toFixed(2));
        sp.rot = k * 90;
        sp.place();
      }).then(() => sp.el.remove());
    }
    sfx.sparkle();
  }

  /** Swim into the exit and ride the pipe to the next tank, camera tracking. */
  async leave() {
    const f = this.fish, t = this.tank, cam = this.cam, sc = this.scope;
    this.hud.setEquation(null);
    this.eqOn = false;
    const ex = t.exit;
    const route = ex.route;
    const start = route.at(0);
    f.setExpression('excited');
    await f.swimTo(start.x - 30, start.y, 700, E.inOutSine);
    this.inTank = false;
    music.play('underground', { fade: 1 });
    sfx.whoosh(1, true);
    const zTravel = 0.9;
    cam.follow(() => ({ x: f.x + 120, y: f.y + 60 }), { z: zTravel, lambda: 3.4 });
    f.setExpression('fast');
    const last = this.k >= ALL_STAGES.length - 1;
    const speed = settings.reducedMotion ? 1600 : 950;
    // the next scene takes over just before the fish drops into the next tank
    const sEnd = last ? route.length : route.length - 10;
    await f.travel(route, { s0: 0, s1: sEnd, speed, accel: 0.12 });
    if (last) {
      cam.follow(null);
      return scenes.go('ending', {}, { transition: 'cross', ms: 900 });
    }
    const fx = f.x - STEP.x, fy = f.y - STEP.y;
    const c = cam.state;
    scenes.go('play', { k: this.k + 1, cam: { x: c.x - STEP.x, y: c.y - STEP.y, z: c.z }, fishAt: { x: fx, y: fy } }, { transition: 'cut' });
    await sc.wait(10000);
  }

  // ------------------------------------------------------------ the tutorial (brief Screens 06-07)
  async tutorial() {
    const t = this.tank, f = this.fish, cam = this.cam, sc = this.scope, dock = this.dock;
    const L = this.L;
    this.toast(true);
    await cam.to({ x: 990, y: 470, z: 0.8 }, 1400);
    this.toast(false);
    // Screen 06: the exit pipe is higher than the water. The fish tries, and falls back.
    await cam.to({ x: TANK.x1 - 40, y: (t.exit.y + this.waterY) / 2, z: 1.3 }, 1100);
    f.setExpression('excited');
    await f.swimTo(TANK.x1 - 70, this.homeSpot().y, 500);
    this.inTank = false;
    const y0 = f.y;
    sfx.boing();
    f.squash(0.8, 1.2, 300);
    await sc.anim(700, (k) => (f.y = y0 - Math.sin(k * Math.PI) * (y0 - t.exit.y - 20)), (k) => k);
    sfx.splash(0.6);
    this._splash(f.x, this.waterY);
    this.inTank = true;
    f.setExpression('worried');
    await this.say('f_more');
    // the target line and the exit lamp: water must reach the line to open the gate
    await t.fadeIn(t.targetLine, 400);
    sfx.pop();
    await sc.wait(400);

    // Screen 07 — 1. the tank as one whole in four equal parts
    await cam.to({ x: 930, y: 520, z: 1.05 }, 900);
    f.setExpression('normal');
    t.waterPath.setAttribute('opacity', 0.25);
    t.surfacePath.setAttribute('opacity', 0.25);
    this.hud.showTop(true);
    const parts = t.revealDivisions(260);
    // 2. each part, one at a time
    const narr = this.say('n_t_parts', { hold: 200 });
    await parts;
    for (let i = 0; i < 4; i++) {
      t.section(i, 'tut', '1/4');
      sfx.tick();
      await sc.wait(520);
      t.section(i, 'none');
    }
    await narr;
    // 3. all four together make one whole
    for (let i = 0; i < 4; i++) t.section(i, 'whole', String(i + 1));
    await this.say('n_t_whole', { hold: 300 });
    t.clearSections();
    // 4. the water now: one part
    t.waterPath.setAttribute('opacity', 1);
    t.surfacePath.setAttribute('opacity', 1);
    t.section(0, 'equiv', '1/4');
    await this.say('n_t_now', { hold: 200 });
    t.section(0, 'none');
    // 5. the target
    await this.say('n_t_target', { hold: 200 });
    // 6. the missing part
    t.section(1, 'gap', '?');
    await this.say('n_t_gap', { hold: 200 });
    f.setExpression('happy');
    await this.say('f_tut_add', { hold: 200 });
    await cam.to(QCAM, 700);
    this.setInstruction(...this.questionParts());
    this.picks = {};
    this._equation();

    // 7. the controls
    dock.show(true);
    dock.lock(true);
    await this.say('n_t_controls', { hold: 150 });
    // 8. guide: Add Water
    dock.lock(false);
    dock.enableOnly([dock.addBtn, dock.drainBtn]);
    dock.point(dock.addBtn);
    this.replayId = 'n_t_tapadd';
    let step = 'action';
    let resolveStep;
    const next = () => new Promise((r) => (resolveStep = r));
    this.tutorialPick = (kind, v) => {
      if (step === 'action' && kind === 'action') {
        if (v === 'add') {
          dock.unpoint();
          resolveStep();
        } else {
          sfx.gentleWrong();
          dock.shake(dock.drainBtn);
          sc.run(() => this.say('n_t_wrongop'));
        }
      } else if (step === 'frac' && kind === 'fraction') {
        if (this.options[v].f.eq(Fraction.from('1/4'))) {
          dock.unpoint();
          resolveStep();
        } else {
          sfx.gentleWrong();
          dock.shake(dock.fracBtns[v]);
          const res = L.current.add(this.options[v].f);
          sc.run(async () => {
            await t.showGhost(res);
            await this.say('n_t_wrongfrac');
            await t.hideGhost();
          });
        }
      }
    };
    let p = next();
    await this.say('n_t_tapadd');
    await p;
    // 9. the three options appear
    step = 'frac';
    dock.enableOnly([dock.addBtn, dock.drainBtn, ...dock.fracBtns]);
    dock.fracBtns.forEach((b, i) => {
      b.style.animation = 'none';
      void b.offsetWidth;
      b.style.animation = `enterPop 0.5s ${i * 0.08}s var(--spring) both`;
    });
    // 10. guide: one-fourth
    dock.point(dock.fracBtns[0]);
    this.replayId = 'n_t_tapfrac';
    p = next();
    await this.say('n_t_tapfrac');
    await p;
    // 11. confirm
    step = 'confirm';
    dock.enableAll();
    dock._refresh();
    dock.point(dock.confirmBtn);
    this.replayId = 'n_t_confirm';
    let confirmed;
    const cp = new Promise((r) => (confirmed = r));
    this.tutorialConfirm = async (action, i) => {
      if (action === 'add' && this.options[i].f.eq(Fraction.from('1/4'))) {
        dock.unpoint();
        confirmed();
      } else {
        dock.lock(false);
        dock.enableAll();
      }
    };
    await this.say('n_t_confirm');
    await cp;
    this.tutorialPick = null;
    this.tutorialConfirm = null;
    // 12. exactly one more part of water, then the gate opens
    await this.correct('add', Fraction.from('1/4'));
  }

  exit() {
    this.cam?.follow(null);
    this.dock?.destroy();
    super.exit();
  }
}

export { qaSpeed };
