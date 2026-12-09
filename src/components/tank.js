// The buried water tank — the heart of the learning.
// Painted parts: the tank frame, pipes, valves, gate, lamps, markers, bubbles,
// inlet stream and drain vortex. Drawn live by code ONLY where the maths must
// be exact: the water body/surface, the equal division lines, the fraction
// labels and the section highlights.
//
// Plumbing (ONE painting of the tank with its pipes, identical in every level):
//   • FISH pipe (glass) comes down into the roof on the left.
//   • FILL pipe (metal, valve on it) comes down into the roof on the right.
//   • DRAIN leaves the bottom of the left wall and runs left, then down.
//   • EXIT (glass) leaves the right wall exactly at the target line (its floor
//     just under the line), so the water must reach the target to let the fish out.
// Code only continues those painted stubs with the same painted texture.
import { s, g, svgFraction } from '../utils/svg.js';
import { settings } from '../core/state.js';
import { MANIFEST } from '../core/manifest.js';
import { sprite, spriteSrc } from '../core/sprite.js';
import { url } from '../core/assets.js';
import { pipeRun, PAL } from './pipes.js';
import { damp, ease as E } from '../animations/ease.js';

export const INK = '#19313F';
// The painting's opening (inner faces of the cut walls) maps exactly onto TANK,
// keeping the painting's proportions.
const TM = MANIFEST.tank;
const [IX, IY, IW, IH] = TM.interior;
export const TANK = { yTop: 286, yBot: 746 };
TANK.h = TANK.yBot - TANK.yTop;
TANK.w = Math.round((IW / IH) * TANK.h);
TANK.x0 = Math.round(960 - TANK.w / 2);
TANK.x1 = TANK.x0 + TANK.w;
TANK.cx = (TANK.x0 + TANK.x1) / 2;

export const FRAME = (() => {
  const k = TANK.h / IH;
  const [W, H] = MANIFEST.sprites.tank;
  const x = TANK.x0 - IX * k;
  const y = TANK.yTop - IY * k;
  const X = (v) => x + v * k, Y = (v) => y + v * k;
  return {
    k, x, y, w: W * k, h: H * k, W, H, X, Y,
    right: x + W * k, bottom: y + H * k,
    roofTop: Y(TM.roofTop), socketTop: Y(TM.socketTop),
    wallL: X(TM.walls[0]), wallR: X(TM.walls[1]), base: Y(TM.base),
  };
})();
const k_ = FRAME.k;
export const FISH_PIPE_W = Math.round(((TM.inlet[1] + TM.exit[1]) / 2) * k_ * 10) / 10; // glass thickness
export const SUPPLY_W = Math.round(TM.fill[1] * k_ * 10) / 10;
export const DRAIN_W = Math.round(TM.drain[1] * k_ * 10) / 10;
const JOIN = 3; // code-drawn runs tuck this far under the painting's edge
// fish pipe: painted stub from the top edge of the painting down into the roof
export const ENTRY = { x: Math.round(FRAME.X(TM.inlet[0]) * 10) / 10, top: FRAME.y + JOIN, bottom: Math.round(TANK.yTop - 30) };
export const SUPPLY = { x: Math.round(FRAME.X(TM.fill[0]) * 10) / 10, top: FRAME.y + JOIN, valveY: Math.round(FRAME.y + (FRAME.socketTop - FRAME.y) * 0.84) };
export const DRAIN = { y: Math.round(FRAME.Y(TM.drain[0]) * 10) / 10, x0: FRAME.x + JOIN, xTurn: 250, valveX: Math.round(FRAME.x + (FRAME.wallL - FRAME.x) * 0.45) };
// exit: leaves the wall under the painted flange; its height is the level's target line
const FL = TM.exitFlange;
export const EXIT = { x0: FRAME.X((FL[0] + FL[2]) / 2), flangeX: FRAME.X((FL[0] + FL[2]) / 2), flangeH: (FL[3] - FL[1]) * k_ };
export const EXIT_X = 2040; // exit pipes run off the right edge (the journey continues from here)

const levelY = (v) => TANK.yBot - v * TANK.h;

/** 9-slice a painted UI plate into any rectangle (corners never stretch). */
export function nineSlice(name, x, y, w, h, b = 0.28) {
  const [iw, ih] = MANIFEST.ui[name];
  const src = url(`assets/ui/${name}.webp`);
  const bs = Math.round(Math.min(iw, ih) * b);
  const bd = Math.min(bs * 0.5, h / 2, w / 2, 34);
  const xs = [0, bs, iw - bs, iw], ys = [0, bs, ih - bs, ih];
  const xd = [x, x + bd, x + w - bd, x + w], yd = [y, y + bd, y + h - bd, y + h];
  const el = g({ class: 'nine' });
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++) {
      const dw = xd[c + 1] - xd[c], dh = yd[r + 1] - yd[r];
      if (dw <= 0 || dh <= 0) continue;
      el.appendChild(s('svg', { x: xd[c].toFixed(1), y: yd[r].toFixed(1), width: (dw + 0.6).toFixed(1), height: (dh + 0.6).toFixed(1), viewBox: `${xs[c]} ${ys[r]} ${xs[c + 1] - xs[c]} ${ys[r + 1] - ys[r]}`, preserveAspectRatio: 'none', overflow: 'hidden' }, [s('image', { href: src, width: iw, height: ih })]));
    }
  return el;
}

export function uiImage(name, x, y, w, h, attrs = {}) {
  return s('image', { href: url(`assets/ui/${name}.webp`), x, y, width: w, height: h, preserveAspectRatio: 'xMidYMid meet', ...attrs });
}

export class Tank {
  /**
   * @param opts.entry   fish pipe points down to the top of the painted inlet stub (null = drawn by the previous stage)
   * @param opts.exit    fn(exitY) -> { pts, route } of the exit run (continues into the next tank)
   * @param opts.supply  fill-pipe points (default: straight down from the surface)
   */
  constructor(level, scope, opts = {}) {
    this.opts = opts;
    this.L = level;
    this.d = level.divisions;
    this.scope = scope;
    this.value = level.current.toNumber(); // rendering only
    this.exactLevel = level.current;
    this.waveAmp = 2.2;
    this.waveT = Math.random() * 10;
    this.bubbles = [];
    this.back = g({ class: 'tank-back' }); // under the fish
    this.front = g({ class: 'tank-front' }); // over the fish
    this.pipesBack = g();
    this.pipesFront = g();
    this._build();
    scope.tick((dt) => this.update(dt));
  }

  levelY(v) {
    return levelY(typeof v === 'number' ? v : v.toNumber());
  }

  /** Exact y of a fraction, computed via its integer numerator over d. */
  lineY(f) {
    const n = f.numeratorOver ? f.numeratorOver(this.d) : f.n * (this.d / f.d);
    return TANK.yBot - (n / this.d) * TANK.h;
  }

  _build() {
    const { x0, x1, yTop, yBot, w, h } = TANK;
    const L = this.L;
    const uid = Math.random().toString(36).slice(2, 7);

    // ---------- settled into the soil: soft contact shading (ambient occlusion) ----------
    const bodyW = FRAME.wallR - FRAME.wallL;
    this.back.appendChild(s('ellipse', { cx: TANK.cx, cy: (FRAME.roofTop + FRAME.base) / 2, rx: bodyW * 0.66, ry: (FRAME.base - FRAME.roofTop) * 0.6, fill: 'url(#soilAO)' }));
    this.back.appendChild(s('ellipse', { cx: TANK.cx, cy: FRAME.base + 2, rx: bodyW * 0.56, ry: 30, fill: 'url(#contactShadow)' }));

    // ---------- plumbing: continuations of the painting's own pipe stubs ----------
    const o = this.opts;
    // the exit pipe is CENTRED on the target line: at the target the water fills its lower
    // half and flows out, and the fish rides out at the surface (never through the air)
    const ey = Math.round(Math.min(Math.max(this.lineY(L.target), yTop + FISH_PIPE_W / 2 + 2), yBot - FISH_PIPE_W / 2 - 2));
    this.exit = { kind: 'pipe', y: ey, pipeW: FISH_PIPE_W };
    const ex = o.exit ? o.exit(ey) : { pts: [[EXIT.x0, ey], [EXIT_X, ey]], route: null };
    // the outlet's water starts IN the pipe (not inside the tank, where it showed as a pale
    // block above the surface); the fish's route starts inside the tank, on the surface
    const rest = (ex.route || ex.pts).slice(1);
    const waterRoute = [[ex.pts[0][0], ey], ...rest];
    const ride = Math.round(FISH_PIPE_W * 0.14); // fish body mostly under the surface
    const exitRoute = [[x1 - 34, ey], ...rest].map(([x, y]) => [x, y === ey ? ey + ride : y]);
    this.exitPipe = pipeRun(ex.pts, { kind: 'glass', w: FISH_PIPE_W, capStart: false, capEnd: !o.exit, water: 0, routePts: exitRoute, waterPts: waterRoute });
    this.exit.route = this.exitPipe.route;
    if (o.entry) {
      const pts = o.entry;
      const end = pts[pts.length - 1];
      this.entryPipe = pipeRun(pts, { kind: 'glass', w: FISH_PIPE_W, capStart: false, capEnd: false, water: 0.25, routePts: [...pts.slice(0, -1), [end[0], ENTRY.bottom]] });
    } else this.entryPipe = null;
    this.supplyPipe = pipeRun(o.supply || [[SUPPLY.x, -1300], [SUPPLY.x, SUPPLY.top]], { kind: 'metal', w: SUPPLY_W, capStart: false, capEnd: false });
    this.drainPipe = pipeRun([[DRAIN.x0, DRAIN.y], [DRAIN.xTurn, DRAIN.y], [DRAIN.xTurn, 1250]], { kind: 'metal', w: DRAIN_W, capStart: false, capEnd: false });
    if (this.entryPipe) this.pipesBack.append(this.entryPipe.back);
    this.pipesBack.append(this.exitPipe.back);
    this.pipesFront.append(this.drainPipe.front, this.supplyPipe.front);
    if (this.entryPipe) this.pipesFront.append(this.entryPipe.front);
    this.pipesFront.append(this.exitPipe.front);
    // water inside the painted glass stubs (seen through the glass)
    this.exitFlange = sprite('exit_flange', { h: EXIT.flangeH, x: EXIT.flangeX, y: ey }); // painted flange where the pipe meets the wall
    this.inletWater = s('rect', { x: ENTRY.x - FISH_PIPE_W * 0.39, y: FRAME.y, width: FISH_PIPE_W * 0.78, height: FRAME.socketTop - FRAME.y, fill: PAL.water, opacity: 0.25 });

    // valves on the fill line and the drain line (on the painted stubs)
    this.inletValve = sprite('valve', { w: 64, x: SUPPLY.x, y: SUPPLY.valveY });
    this.drainValve = sprite('valve', { w: 64, x: DRAIN.valveX, y: DRAIN.y });

    // ---------- the painting, in two layers of ONE image ----------
    // back: everything opaque (glass stubs included) under the water and fish;
    // front: the same painting with see-through glass and the opening cut out,
    // so walls, roof and glass sit over the fish and the code-drawn water.
    const img = (name) => s('image', { href: spriteSrc(name), x: FRAME.x, y: FRAME.y, width: FRAME.w, height: FRAME.h, preserveAspectRatio: 'none' });
    this.back.appendChild(img('tank'));
    this.back.appendChild(this.pipesBack);
    this.back.append(this.inletWater);
    const wallsClip = 'walls-' + uid;
    const hole = `M${FRAME.x - 2} ${FRAME.y - 2}H${FRAME.right + 2}V${FRAME.bottom + 2}H${FRAME.x - 2}Z M${x0 + 2} ${yTop + 2}V${yBot - 2}H${x1 - 2}V${yTop + 2}Z`;
    this.wallsFront = g({ 'clip-path': `url(#${wallsClip})` }, [img('tank_front')]);
    this.front.appendChild(s('defs', {}, [s('clipPath', { id: wallsClip }, [s('path', { d: hole, 'clip-rule': 'evenodd' })])]));

    this.sections = [];
    const secG = g({ class: 'sections' });
    for (let i = 0; i < this.d; i++) {
      const y0 = TANK.yBot - ((i + 1) / this.d) * h;
      const r = s('rect', { x: x0 + 4, y: y0 + 3, width: w - 8, height: h / this.d - 6, rx: 8, fill: 'transparent', stroke: 'transparent', 'stroke-width': 4 });
      const num = s('text', { x: TANK.cx - 80, y: y0 + h / this.d / 2 + 12, 'text-anchor': 'middle', 'font-size': 34, 'font-weight': 700, fill: INK, stroke: '#FFFDF4', 'stroke-width': 7, 'paint-order': 'stroke', 'stroke-linejoin': 'round', opacity: 0, class: 'ff-num' });
      secG.append(r, num);
      this.sections.push({ r, num, y0, y1: y0 + h / this.d });
    }

    this.waterPath = s('path', { fill: 'url(#waterGrad)' });
    this.surfacePath = s('path', { fill: 'none', stroke: '#C8F1FF', 'stroke-width': 5, 'stroke-linecap': 'round' });
    this.bubbleG = g();
    this.vortex = sprite('vortex', { w: 70, x: x0 + 46, y: DRAIN.y - 4, opacity: 0 });
    this.vortex.sy = 0.45;
    this.vortex.place();
    this.overlay = g({ class: 'overlays' });
    this.ghost = s('rect', { x: x0 + 2, width: w - 4, fill: 'url(#ghostHatch)', stroke: PAL.waterDeep, 'stroke-width': 5, 'stroke-dasharray': '16 10', rx: 6, opacity: 0 });
    this.ghostLine = s('line', { x1: x0, x2: x1, stroke: PAL.waterDeep, 'stroke-width': 6, 'stroke-dasharray': '18 10', opacity: 0 });
    this.diff = s('rect', { x: x0 + 2, width: w - 4, rx: 6, opacity: 0 });
    this.overlay.append(this.ghost, this.diff, this.ghostLine);
    const clipId = 'tankclip-' + uid;
    this.back.append(s('defs', {}, [s('clipPath', { id: clipId }, [s('rect', { x: x0, y: yTop, width: w, height: h, rx: 10 })])]), secG, this.waterG = g({ 'clip-path': `url(#${clipId})` }, [this.waterPath, this.surfacePath, this.bubbleG, this.vortex.el]), this.overlay);

    // painted inlet pour from the fill pipe down to the surface
    this.stream = sprite('stream', { w: 44, ax: 0.5, ay: 0, x: SUPPLY.x, y: yTop - 6, opacity: 0 });
    this.flow = 0; // 0..1: how hard water is pouring in right now
    // where the jet plunges in: a churning bubble plume UNDER the surface and soft white
    // aerated water ON it (inside the water itself, no stickers on top)
    const aerId = 'aerate-' + uid;
    this.plume = sprite('bubbles', { w: 64, ax: 0.5, ay: 0, x: SUPPLY.x, y: yBot, opacity: 0 });
    this.aerate = s('ellipse', { cx: SUPPLY.x, cy: yBot, rx: 70, ry: 12, fill: `url(#${aerId})`, opacity: 0 });
    this.waterG.append(
      s('defs', {}, [s('radialGradient', { id: aerId }, [
        s('stop', { offset: 0, 'stop-color': '#FFFFFF', 'stop-opacity': 0.95 }),
        s('stop', { offset: 0.55, 'stop-color': '#E8FAFF', 'stop-opacity': 0.5 }),
        s('stop', { offset: 1, 'stop-color': '#E8FAFF', 'stop-opacity': 0 }),
      ])]),
      this.plume.el, this.aerate,
    );
    this.dropG = g({ class: 'drops' });
    this.drops = [];

    // ---------- division lines + scale printed on the glass (maths overlay) ----------
    this.lines = g({ class: 'division-lines' });
    this.scaleG = g({ class: 'scale' });
    for (let k = 0; k <= this.d; k++) {
      const y = TANK.yBot - (k / this.d) * h;
      if (k > 0 && k < this.d) {
        this.lines.append(
          s('line', { x1: x0, x2: x1, y1: y, y2: y, stroke: INK, 'stroke-width': 3, opacity: 0.4 }),
          s('line', { x1: x0, x2: x0 + 24, y1: y, y2: y, stroke: INK, 'stroke-width': 5, 'stroke-linecap': 'round' }),
        );
      }
      const chip = g({ transform: `translate(${x0 + 58} ${y})` });
      if (k === 0) {
        chip.appendChild(s('text', { y: -8, 'text-anchor': 'middle', 'font-size': 24, 'font-weight': 700, fill: INK, stroke: '#FFFDF4', 'stroke-width': 6, 'paint-order': 'stroke', text: '0', class: 'ff-num' }));
      } else {
        const fr = svgFraction(k, this.d, { size: this.d >= 7 ? 17 : 21 }); // 7+ parts: smaller, so labels never touch
        fr.querySelectorAll('text').forEach((t) => {
          t.setAttribute('stroke', '#FFFDF4');
          t.setAttribute('stroke-width', '6');
          t.setAttribute('paint-order', 'stroke');
        });
        chip.appendChild(fr);
        // the whole (d/d) is centred on the top edge like every other label (same column)
      }
      chip.dataset.k = k;
      this.scaleG.appendChild(chip);
    }

    // ---------- gate: an inline brass ball valve on the outlet pipe. Its neck is exactly the
    // pipe's width and the painting's own brass collars cover both joints. The red lever
    // stands ACROSS the pipe while closed and turns a quarter to lie ALONG it when open.
    const VM = MANIFEST.valve;
    const [vw, vh] = MANIFEST.sprites.valve_body;
    const vk = FISH_PIPE_W / VM.neck[1];
    const bw = vw * vk;
    const vl = FRAME.wallR + 72; // left joint: a short length of glass pipe from the wall
    const vx = vl + bw / 2;
    this.gateG = g({ class: 'gate' });
    this.valveBody = sprite('valve_body', { w: bw, ay: VM.neck[0] / vh, x: vx, y: ey });
    const collars = [vl + 3, vl + bw - 3].map((x) => sprite('exit_flange', { h: EXIT.flangeH, x, y: ey }));
    const [lw, lh] = MANIFEST.sprites.valve_lever;
    const px = vl + VM.pivot[0] * vk, py = ey + (VM.pivot[1] - VM.neck[0]) * vk;
    this.valveLever = sprite('valve_lever', { w: FISH_PIPE_W * 0.84, ax: VM.lever[0] / lw, ay: VM.lever[1] / lh, x: px, y: py, rot: -90 });
    this.gateG.append(this.exitFlange.el, this.valveBody.el, ...collars.map((c) => c.el), this.valveLever.el);
    // the glass pipe ends under each collar: the valve REPLACES that stretch of pipe
    const gapId = `exitgap-${uid}`;
    this.back.append(s('defs', {}, [s('clipPath', { id: gapId }, [
      s('rect', { x: -20000, y: -20000, width: vl + 3 + 20000, height: 40000 }),
      s('rect', { x: vl + bw - 3, y: -20000, width: 40000, height: 40000 }),
    ])]));
    this.exitPipe.back.setAttribute('clip-path', `url(#${gapId})`);
    this.exitPipe.front.setAttribute('clip-path', `url(#${gapId})`);

    this.front.append(this.pipesFront, this.stream.el, this.dropG, this.wallsFront, this.lines, this.scaleG, this.gateG, this.inletValve.el, this.drainValve.el);

    // ---------- markers (maths overlay on the glass) ----------
    this.markers = g({ class: 'markers' });
    this.latchY = this.lineY(L.target);
    this.targetLine = g({ opacity: 0, transform: `translate(0 ${this.latchY})` }, [
      s('line', { x1: x0 + 86, x2: x1 - 6, y1: 0, y2: 0, stroke: INK, 'stroke-width': 10, 'stroke-dasharray': '22 12', 'stroke-linecap': 'round' }),
      s('line', { x1: x0 + 86, x2: x1 - 6, y1: 0, y2: 0, stroke: '#E9B65E', 'stroke-width': 5, 'stroke-dasharray': '22 12', 'stroke-linecap': 'round' }),
    ]);
    this.countChip = g({ opacity: 0 });
    this.countChip.appendChild(nineSlice('panel_cream', -66, -38, 132, 76));
    this.countG = g();
    this.countChip.appendChild(this.countG);
    this.markers.append(this.targetLine, this.countChip);
    this.front.appendChild(this.markers);
    this.setLevel(L.current);
  }

  setLevel(f) {
    this.value = typeof f === 'number' ? f : f.toNumber();
    if (typeof f !== 'number') this.exactLevel = f;
  }

  surfaceY() {
    return levelY(this.value);
  }

  update(frameDt) {
    // calm water only needs ~30 fps (half the repaints); pours and drains run every frame
    this._acc = (this._acc || 0) + frameDt;
    const busy = this.filling || this.swirlOn || this.flow > 0.01 || this.drops.length;
    if (!busy && this._acc < 32) return;
    const dt = this._acc;
    this._acc = 0;
    const s_ = dt / 1000;
    this.waveT += s_;
    const base = settings.reducedMotion ? 0.6 : 2.2;
    this.waveAmp = damp(this.waveAmp, base, 1.6, s_);
    const y = this.surfaceY();
    const A = this.waveAmp;
    let d = '';
    const fl = this.flow, ix = SUPPLY.x;
    for (let x = TANK.x0 - 4, i = 0; x <= TANK.x1 + 6; x += 12, i++) {
      let wv = Math.sin(x * 0.035 + this.waveT * 3.1) * A + Math.sin(x * 0.07 - this.waveT * 2.3) * A * 0.45;
      if (fl > 0.01) {
        // churn around the impact: a dip under the stream with fast ripples running out from it
        const dx = x - ix, near = Math.exp(-((dx / 70) ** 2));
        wv += fl * (near * 7 + Math.sin(Math.abs(dx) * 0.16 - this.waveT * 16) * 3.2 * Math.exp(-Math.abs(dx) / 160));
      }
      d += `${i ? ' L' : 'M'}${x} ${(y + wv).toFixed(1)}`;
    }
    this.surfacePath.setAttribute('d', d);
    this.waterPath.setAttribute('d', `${d} L${TANK.x1 + 6} ${TANK.yBot + 4} L${TANK.x0 - 4} ${TANK.yBot + 4} Z`);

    if (!settings.reducedMotion && Math.random() < s_ * (this.filling ? 12 : 1.2) && this.bubbles.length < 16) this._bubble();
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.y -= b.v * s_;
      b.sp.x = b.x + Math.sin(this.waveT * 4 + b.ph) * 6;
      b.sp.y = b.y;
      b.sp.place();
      if (b.y < y + 8) {
        b.sp.el.remove();
        this.bubbles.splice(i, 1);
      }
    }
    if (this.streamOn || this.flow > 0.01) {
      const len = Math.max(10, y - TANK.yTop + 8);
      const f = this.flow;
      this.stream.sy = len / this.stream.H;
      this.stream.sx = (0.25 + 0.85 * f) * (1 + Math.sin(this.waveT * 23) * 0.07); // a living, wobbling jet
      this.stream.el.setAttribute('opacity', Math.min(1, f * 1.6).toFixed(2));
      this.stream.place();
      // aerated white water spreading on the surface around the impact
      this.aerate.setAttribute('cy', (y + 3).toFixed(1));
      this.aerate.setAttribute('rx', (40 + 46 * f + Math.sin(this.waveT * 7) * 4).toFixed(1));
      this.aerate.setAttribute('ry', (7 + 6 * f).toFixed(1));
      this.aerate.setAttribute('opacity', (0.9 * f).toFixed(2));
      // the plunging jet drags a column of bubbles down into the water
      const depth = Math.min(TANK.yBot - y - 6, 70 + 110 * f);
      this.plume.y = y + 2;
      this.plume.sy = Math.max(0.05, depth / this.plume.H);
      this.plume.sx = (0.6 + 0.5 * f) * (1 + Math.sin(this.waveT * 11) * 0.08);
      this.plume.el.setAttribute('opacity', (0.75 * f).toFixed(2));
      this.plume.place();
      // a few real droplets thrown off the impact, falling back under gravity
      if (!settings.reducedMotion && f > 0.35 && this.drops.length < 9 && Math.random() < s_ * 14 * f) {
        const d = sprite('drop', { w: 6 + Math.random() * 6, x: SUPPLY.x + (Math.random() - 0.5) * 24, y: y - 4, opacity: 0.95 });
        this.dropG.appendChild(d.el);
        this.drops.push({ d, vx: (Math.random() < 0.5 ? -1 : 1) * (50 + Math.random() * 110), vy: -(150 + Math.random() * 170 * f) });
      }
    }
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const p = this.drops[i];
      p.vy += 900 * s_;
      p.d.x += p.vx * s_;
      p.d.y += p.vy * s_;
      p.d.rot = (Math.atan2(p.vy, p.vx) * 180) / Math.PI - 90;
      p.d.place();
      if (p.vy > 0 && p.d.y > y) {
        p.d.el.remove();
        this.drops.splice(i, 1);
      }
    }
    if (this.swirlOn) {
      this.vortex.rot = (this.waveT * 420) % 360;
      this.vortex.place();
    }
  }

  _bubble() {
    const y = this.surfaceY();
    if (TANK.yBot - y < 30) return;
    const jet = this.flow > 0.2 && Math.random() < 0.75;
    const x = jet ? SUPPLY.x + (Math.random() - 0.5) * 120 : TANK.x0 + 60 + Math.random() * (TANK.w - 110);
    const y0 = jet ? Math.min(TANK.yBot - 8, y + 40 + Math.random() * 140) : TANK.yBot - 8;
    const sp = sprite('bubble', { w: (jet ? 7 : 9) + Math.random() * 10, x, y: y0, opacity: 0.85 });
    this.bubbleG.appendChild(sp.el);
    this.bubbles.push({ sp, x, y: y0, v: (jet ? 70 : 45) + Math.random() * 55, ph: Math.random() * 6 });
  }

  fadeIn(el, ms = 400) {
    return this.scope.anim(ms, (t) => el.setAttribute('opacity', t.toFixed(3)));
  }
  fadeOut(el, ms = 300) {
    const from = Number(el.getAttribute('opacity') ?? 1);
    return this.scope.anim(ms, (t) => el.setAttribute('opacity', (from * (1 - t)).toFixed(3)));
  }

  /** Style a section: 'none' | 'gap' | 'add' | 'remove' | 'tut' | 'equiv' | 'whole' */
  section(i, style, label = null) {
    const sec = this.sections[i];
    if (!sec) return;
    const S = {
      none: ['transparent', 'transparent'],
      gap: ['rgba(214,160,75,0.30)', '#C98F35'],
      add: ['url(#addStripes)', '#FFFFFF'],
      remove: ['url(#removeStripes)', '#E0624F'],
      tut: ['rgba(255,158,67,0.28)', '#F08A2C'],
      equiv: ['rgba(69,185,223,0.20)', PAL.waterDeep],
      whole: ['rgba(214,160,75,0.14)', '#C98F35'],
    }[style] || ['transparent', 'transparent'];
    sec.r.setAttribute('fill', S[0]);
    sec.r.setAttribute('stroke', S[1]);
    sec.r.setAttribute('stroke-dasharray', style === 'gap' || style === 'remove' ? '14 8' : 'none');
    sec.num.textContent = label ?? '';
    sec.num.setAttribute('opacity', label ? 1 : 0);
  }

  clearSections() {
    for (let i = 0; i < this.d; i++) this.section(i, 'none');
  }

  sectionsBetween(a, b) {
    const na = a.numeratorOver(this.d), nb = b.numeratorOver(this.d);
    const lo = Math.min(na, nb), hi = Math.max(na, nb);
    return Array.from({ length: hi - lo }, (_, k) => lo + k);
  }

  showScale(on = true) {
    this.scaleG.setAttribute('opacity', on ? 1 : 0);
    this.lines.setAttribute('opacity', on ? 1 : 0);
  }

  async revealDivisions(stepMs = 380) {
    const kids = [...this.lines.childNodes];
    const chips = [...this.scaleG.childNodes];
    kids.forEach((k) => k.setAttribute('opacity', 0));
    chips.forEach((c) => c.setAttribute('opacity', 0));
    this.lines.setAttribute('opacity', 1);
    this.scaleG.setAttribute('opacity', 1);
    for (let i = 0; i < kids.length; i += 2) {
      kids[i].setAttribute('opacity', 0.4);
      kids[i + 1].setAttribute('opacity', 1);
      await this.scope.wait(stepMs);
    }
    for (const c of chips) {
      c.setAttribute('opacity', 1);
      await this.scope.wait(stepMs * 0.4);
    }
  }

  setCount(sign, k, y) {
    while (this.countG.firstChild) this.countG.firstChild.remove();
    const t = s('text', { x: -30, y: 11, 'text-anchor': 'middle', 'font-size': 36, 'font-weight': 700, fill: sign > 0 ? PAL.waterDeep : '#C9564A', text: sign > 0 ? '+' : '−' });
    const fr = svgFraction(k, this.d, { size: 26, color: INK });
    fr.setAttribute('transform', 'translate(18 0)');
    this.countG.append(t, fr);
    this.countChip.setAttribute('transform', `translate(${TANK.x1 - 76} ${y})`);
    this.countChip.setAttribute('opacity', 1);
  }

  /** Pour in / drain out in ONE continuous, natural movement (valve opens, steady flow, valve
   *  closes). Every part line lights up as the surface passes it and the count ticks, but the
   *  water never stops between parts. Ends EXACTLY on the line. */
  async moveWater(to, { msPerSection = 800, onSection } = {}) {
    const from = this.exactLevel || this.L.current;
    const nFrom = from.numeratorOver(this.d);
    const nTo = to.numeratorOver(this.d);
    const sign = Math.sign(nTo - nFrom);
    const steps = Math.abs(nTo - nFrom);
    const total = Math.max(1600, steps * msPerSection);
    const add = sign > 0;
    if (add) {
      this.streamOn = true;
      this.filling = true;
    } else {
      this.swirlOn = true;
    }
    // flow profile: a quick burst as the valve opens, steady, easing off as it closes
    const flowAt = (t) => Math.min(1, t / 0.12) * Math.min(1, (1 - t) / 0.18 + 0.15);
    // level follows the integral of that flow (smooth start, steady middle, gentle settle)
    const levelAt = (t) => t * t * (3 - 2 * t) * 0.35 + t * 0.65;
    let passed = 0;
    await this.scope.anim(total, (e, t) => {
      const f = Math.max(0, Math.min(1, flowAt(t)));
      if (add) this.flow = f;
      else this.vortex.el.setAttribute('opacity', (0.95 * Math.min(1, f * 1.5)).toFixed(2));
      const nn = nFrom + sign * steps * levelAt(t);
      this.value = nn / this.d;
      this.waveAmp = Math.max(this.waveAmp, 3 + 4 * f);
      // crossed another part line? light it and tick the count (no pause)
      const done = Math.floor(Math.abs(nn - nFrom) + 1e-6);
      while (passed < Math.min(done, steps)) {
        passed++;
        const sec = add ? nFrom + passed - 1 : nFrom - passed;
        this.setCount(sign, passed, (this.sections[sec].y0 + this.sections[sec].y1) / 2);
        this._flashLine(add ? nFrom + passed : nFrom - passed);
        onSection?.(passed, steps);
      }
    }, (t) => t);
    this.exactLevel = to;
    this.value = nTo / this.d;
    // the last of the stream falls in, the foam settles
    if (add) {
      this.streamOn = false;
      await this.scope.anim(320, (k) => (this.flow = (1 - k) * 0.15), (k) => k);
      this.flow = 0;
      this.filling = false;
      for (const el of [this.stream.el, this.plume.el, this.aerate]) el.setAttribute('opacity', 0);
    } else {
      this.swirlOn = false;
      this.vortex.el.setAttribute('opacity', 0);
    }
  }

  /** Briefly brighten the part line at numerator k (as the water surface passes it). */
  _flashLine(k) {
    if (k <= 0 || k >= this.d) return;
    const ln = this.lines.children[(k - 1) * 2];
    if (!ln) return;
    this.scope.anim(520, (e) => {
      ln.setAttribute('opacity', (0.4 + 0.6 * (1 - e)).toFixed(2));
      ln.setAttribute('stroke-width', (3 + 3 * (1 - e)).toFixed(1));
    });
  }

  /** Wrong-answer preview: dashed "ghost" level where that choice would end (water never moves). */
  async showGhost(result, { overflow = false, empty = false } = {}) {
    const cur = this.surfaceY();
    const y = overflow ? TANK.yTop : empty ? TANK.yBot : this.levelY(result);
    const top = Math.min(cur, y), bot = Math.max(cur, y);
    this.ghost.setAttribute('y', top);
    this.ghost.setAttribute('height', Math.max(2, bot - top));
    this.ghostLine.setAttribute('y1', y);
    this.ghostLine.setAttribute('y2', y);
    const ty = this.latchY;
    const dTop = Math.min(ty, y), dBot = Math.max(ty, y);
    const tooMuch = y < ty;
    this.diff.setAttribute('y', dTop);
    this.diff.setAttribute('height', Math.max(0, dBot - dTop));
    this.diff.setAttribute('fill', tooMuch ? 'rgba(242,116,101,0.30)' : 'rgba(214,160,75,0.32)');
    this.diff.setAttribute('stroke', tooMuch ? '#F27465' : '#C98F35');
    this.diff.setAttribute('stroke-width', 5);
    this.diff.setAttribute('stroke-dasharray', '12 8');
    await Promise.all([this.fadeIn(this.ghost, 300), this.fadeIn(this.ghostLine, 300)]);
    await this.scope.wait(250);
    await this.fadeIn(this.diff, 300);
  }

  async hideGhost() {
    await Promise.all([this.fadeOut(this.ghost), this.fadeOut(this.ghostLine), this.fadeOut(this.diff)]);
  }

  /** Already-solved look (previous tank seen from the next scene). */
  setSolved() {
    this.setLevel(this.L.target);
    this.valveLever.rot = 0;
    this.valveLever.place();
    this.setOutletWater(0.75);
  }

  /** The valve opens: grab, then a firm quarter turn of the lever (across the pipe -> along it). */
  async openGate() {
    const L = this.valveLever;
    await this.scope.anim(180, (t) => {
      L.rot = -90 - 7 * Math.sin(t * Math.PI);
      L.place();
    });
    await this.scope.anim(560, (t) => {
      L.rot = -90 + 90 * t;
      L.place();
    }, E.outBack);
    this.setOutletWater(0.75);
  }

  setOutletWater(k) {
    this.exitPipe.setWater(k);
  }
}

/** Shared SVG defs (water gradient + highlight patterns) — installed once. */
export function installDefs() {
  const defs = document.getElementById('defs');
  if (!defs || defs.dataset.ready) return;
  defs.dataset.ready = '1';
  defs.innerHTML = `
    <linearGradient id="waterGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#5DCBEC" stop-opacity="0.92"/><stop offset="1" stop-color="#2C8FBD" stop-opacity="0.95"/>
    </linearGradient>
    <pattern id="addStripes" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
      <rect width="18" height="18" fill="rgba(255,255,255,0.06)"/><rect width="7" height="18" fill="rgba(255,255,255,0.34)"/>
    </pattern>
    <pattern id="removeStripes" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
      <rect width="18" height="18" fill="rgba(242,116,101,0.08)"/><rect width="7" height="18" fill="rgba(242,116,101,0.36)"/>
    </pattern>
    <pattern id="ghostHatch" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)">
      <rect width="16" height="16" fill="rgba(36,126,165,0.06)"/><rect width="5" height="16" fill="rgba(36,126,165,0.25)"/>
    </pattern>
    <radialGradient id="soilAO" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0.55" stop-color="#2A170B" stop-opacity="0.32"/><stop offset="1" stop-color="#2A170B" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="contactShadow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#1E1008" stop-opacity="0.5"/><stop offset="1" stop-color="#1E1008" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="calmLight" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#FFF8E8" stop-opacity="0.30"/><stop offset="1" stop-color="#FFF8E8" stop-opacity="0"/>
    </radialGradient>
  `;
}
