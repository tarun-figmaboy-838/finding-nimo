// The one continuous underground world, as a side cross-section of soil.
//
//   • The house (bathroom) sits on the surface; the toilet's waste pipe goes
//     straight down through the floor into the soil.
//   • Every tank is buried in the soil (no rooms, no caves). Stage j sits
//     STEP.x to the right of and STEP.y below stage j-1, so water and the fish
//     always travel downhill and to the right, towards the sea.
//   • Each tank's exit pipe is one continuous run into the next tank's glass inlet.
//
// Coordinates: every scene works in the LOCAL frame of its own stage k (the
// tank always sits at the same place on screen). Stage j is drawn translated
// by (j - k) * STEP, so neighbouring scenes show exactly the same picture and
// the cut between them is invisible.
import { s, g } from '../utils/svg.js';
import { url } from '../core/assets.js';
import { MANIFEST } from '../core/manifest.js';
import { sprite } from '../core/sprite.js';
import { Tank, TANK, ENTRY, SUPPLY, EXIT, FISH_PIPE_W } from './tank.js';
import { pipeRun } from './pipes.js';
import { Route } from '../utils/route.js';
import { Fraction } from '../utils/fraction.js';
import { ALL_STAGES } from '../levels/levels.js';

export const STEP = { x: 2200, y: 900 };
export const FLOOR_Y = -760; // bathroom floor (stage-0 local = global)
export const BATH = { k: 1.41, x: -599, y: FLOOR_Y - 725 * 1.41 }; // painting placed so its floor line is FLOOR_Y
BATH.w = 1376 * BATH.k;
BATH.h = 768 * BATH.k;
BATH.cx = BATH.x + BATH.w / 2;
BATH.cy = BATH.y + BATH.h / 2;
export const SOIL_TOP = BATH.y + BATH.h - 22; // soil starts right under the painted floor strip

// Toilet (side view): its pedestal stands right over the waste pipe into tank 0.
const TM_ = MANIFEST.toilet;
const TOILET_K = 0.38;
export const TOILET = {
  k: TOILET_K,
  x: ENTRY.x - TM_.pedX * TOILET_K,
  y: FLOOR_Y + 8 - TM_.baseY * TOILET_K,
};
TOILET.water = { x: TOILET.x + TM_.water[0] * TOILET_K, y: TOILET.y + TM_.water[1] * TOILET_K, rx: TM_.water[2] * TOILET_K, ry: TM_.water[3] * TOILET_K };

// Fish route from the toilet to tank 0 (winding, always draining downward overall).
// (bends sit far enough apart for the painted elbows; it ends on the tank's own glass stub)
export const JOURNEY0 = [
  [ENTRY.x, BATH.y + BATH.h], // straight out of the underside of the painted floor
  [ENTRY.x, -520],
  [-250, -520],
  [-250, -190],
  [ENTRY.x, -190],
  [ENTRY.x, ENTRY.top],
];

// Soil strata bands (global y). Shallow soil, clay, rock, seaside sand.
const BANDS = [
  { tex: 'soil1', top: SOIL_TOP },
  { tex: 'soil2', top: 2780 },
  { tex: 'soil3', top: 4580 },
  { tex: 'soil4', top: 7280 },
];
const TEX = { w: 1376, h: 768 };
const TK = 2; // texture scale (soft, calm, out of focus)
const TW = TEX.w * TK, TH = TEX.h * TK;
const FEATHER = 300;
const ROOTS_CROP = 0.3; // rows below the first skip the root fringe of soil1

/** Calm, seamless soil covering rect (local coords of stage k). */
export function soilLayer(k, rect) {
  const ox = k * STEP.x, oy = k * STEP.y; // local -> global offset
  const G = { x0: rect.x0 + ox, x1: rect.x1 + ox, y0: rect.y0 + oy, y1: rect.y1 + oy };
  const layer = g({ class: 'soil', transform: `translate(${-ox} ${-oy})` });
  const X0 = -4000;
  BANDS.forEach((band, b) => {
    const next = BANDS[b + 1];
    const top = b === 0 ? band.top : band.top - FEATHER;
    const bottom = next ? next.top + FEATHER : Infinity;
    if (bottom < G.y0 || top > G.y1) return;
    let y = top;
    let row = 0;
    while (y < Math.min(bottom, G.y1)) {
      const first = row === 0;
      const sy = b === 0 && !first ? TEX.h * ROOTS_CROP : 0;
      const sh = TEX.h - sy;
      const h = sh * TK;
      const flipY = row % 2 === 1;
      const name = first && b > 0 ? `${band.tex}_fade` : band.tex;
      if (y + h > G.y0) {
        const i0 = Math.floor((G.x0 - X0) / TW), i1 = Math.floor((G.x1 - X0) / TW);
        for (let i = i0; i <= i1; i++) {
          const x = X0 + i * TW;
          const flipX = Math.abs(i) % 2 === 1;
          // tiles overlap by a few px and sample just inside the texture edge: no seam lines
          const tile = s('svg', { x: -2, y: -2, width: TW + 4, height: h + 4, viewBox: `1 ${sy + 1} ${TEX.w - 2} ${sh - 2}`, preserveAspectRatio: 'none', overflow: 'hidden' }, [
            s('image', { href: url(`assets/bg/${name}.webp`), width: TEX.w, height: TEX.h, preserveAspectRatio: 'none' }),
          ]);
          const t = `translate(${x + (flipX ? TW : 0)} ${y + (flipY ? h : 0)}) scale(${flipX ? -1 : 1} ${flipY ? -1 : 1})`;
          layer.appendChild(g({ transform: t }, [tile]));
        }
      }
      y += h;
      row++;
    }
  });
  return layer;
}

/**
 * Stage j's exit run (stage-j local coords): from the right edge of the tank
 * painting to the top of the next tank's painted glass stub. The fish route
 * goes on down through that stub into the next tank.
 */
export function exitRun(j) {
  if (j >= ALL_STAGES.length - 1) return (ey) => ({ pts: [[EXIT.x0, ey], [3400, ey]] }); // last tank: on towards the sea
  const x = STEP.x + ENTRY.x;
  return (ey) => ({ pts: [[EXIT.x0, ey], [x, ey], [x, STEP.y + ENTRY.top]], route: [[EXIT.x0, ey], [x, ey], [x, STEP.y + ENTRY.bottom]] });
}

/**
 * Build stage j as seen from stage k's scene.
 * state: 'live' (the playable tank), 'done' (solved, gate open), 'next' (waiting).
 */
export function buildStage(j, k, scope, state = 'next') {
  const level = ALL_STAGES[j];
  const L = { ...level, current: Fraction.from(level.current), target: Fraction.from(level.target) };
  L.divisions = divisionsOf(L);
  const tank = new Tank(L, scope, {
    entry: j === 0 ? JOURNEY0 : null,
    exit: exitRun(j),
    supply: j === 0 ? [[2600, -430], [SUPPLY.x, -430], [SUPPLY.x, SUPPLY.top]] : null,
  });
  const dx = (j - k) * STEP.x, dy = (j - k) * STEP.y;
  const tf = `translate(${dx} ${dy})`;
  const back = g({ transform: tf }, [tank.back]);
  const front = g({ transform: tf }, [tank.front]);
  if (state !== 'live') tank.showScale(false);
  if (state === 'done') tank.setSolved();
  return { j, level: L, tank, back, front, dx, dy };
}

/** Common denominator of every quantity in the level (= equal sections). */
export function divisionsOf(L) {
  const lcm = (a, b) => (a * b) / gcd(a, b);
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  let d = 1;
  for (const v of [L.current, L.target, ...(L.options || []).map((o) => Fraction.from(o))]) d = lcm(d, Fraction.from(v).d);
  return d;
}

/** The house above stage 0: painted bathroom, toilet, props (stage-0 local coords). */
export function buildHouse() {
  const back = g({ class: 'house' });
  back.appendChild(s('image', { href: url('assets/bg/bathroom.webp'), x: BATH.x, y: BATH.y, width: BATH.w, height: BATH.h, preserveAspectRatio: 'none' }));
  const duck = sprite('duck', { w: 70, ax: 0.5, ay: 0.92, x: -290, y: BATH.y + 382 * BATH.k });
  const puddle = sprite('puddle', { w: 200, ax: 0.5, ay: 0.6, x: 640, y: FLOOR_Y + 14, opacity: 0.5 });
  puddle.sy = 0.5; // a thin spill of water, not a slab
  puddle.place();
  back.append(duck.el, puddle.el);
  // toilet: back half (tank + bowl), the vortex sits in its water, then a painted rim-less front is not needed
  const toilet = s('image', { href: url('assets/sprites/toilet.webp'), x: TOILET.x, y: TOILET.y, width: MANIFEST.sprites.toilet[0] * TOILET.k, height: MANIFEST.sprites.toilet[1] * TOILET.k, preserveAspectRatio: 'none' });
  const clipId = 'bowlclip';
  const defs = s('defs', {}, [s('clipPath', { id: clipId }, [s('ellipse', { cx: TOILET.water.x, cy: TOILET.water.y, rx: TOILET.water.rx, ry: TOILET.water.ry })])]);
  const vortex = sprite('vortex', { w: TOILET.water.rx * 2.1, x: TOILET.water.x, y: TOILET.water.y, opacity: 0 });
  vortex.sy = TOILET.water.ry / TOILET.water.rx;
  vortex.place();
  const bowlFx = g({ 'clip-path': `url(#${clipId})` }, [vortex.el]);
  const toiletG = g({ class: 'toilet' }, [defs, toilet, bowlFx]);
  return { back, toiletG, vortex, duck, puddle, toilet };
}

/** The fish route from the toilet bowl into tank 0. */
export function journeyRoute() {
  return new Route(JOURNEY0, 60);
}

/** Water-filled journey pipe for decorative use (menu). */
export { pipeRun, FISH_PIPE_W, TANK };
