// Modular painted pipe kit. A run is an orthogonal polyline; it is assembled
// from the painted straight piece (3-slice: flanges never stretch) and the
// painted 90° elbow, rotated into place. The fish path and the water inside
// glass pipes follow the same centreline as the painted elbow curves.
import { s, g } from '../utils/svg.js';
import { crop, spriteSize } from '../core/sprite.js';
import { spriteSrc } from '../core/sprite.js';
import { Route } from '../utils/route.js';

// Measured from the painted pieces (tools/build_assets.py output).
const KIT = {
  glass: { straight: 'glass_straight', elbow: 'glass_elbow', body: 122, bodyC: 82.5, fl: 71, fr: 71, eC: [172, 78], eBody: 120 },
  metal: { straight: 'metal_straight', elbow: 'metal_elbow', body: 134, bodyC: 78.5, fl: 66, fr: 67, eC: [145, 69], eBody: 118 },
};

export const PAL = { water: '#45B9DF', waterDeep: '#247EA5', foam: '#E9FAFF' };

const dirOf = (ax, ay, bx, by) => (bx > ax ? 'E' : bx < ax ? 'W' : by > ay ? 'S' : 'N');
const VEC = { E: [1, 0], W: [-1, 0], S: [0, 1], N: [0, -1] };
// elbow rotation for each corner pair, and which painted arm points where
const ELBOW = { 'S,W': [0, { W: 'w', S: 's' }], 'N,W': [90, { N: 'w', W: 's' }], 'E,N': [180, { E: 'w', N: 's' }], 'E,S': [270, { S: 'w', E: 's' }] };

/** Centreline corner radius for a pipe of body width w. */
export function pipeRadius(kind, w) {
  const K = KIT[kind];
  const [ew, eh] = spriteSize(K.elbow);
  const se = w / K.eBody;
  return ((K.eC[0] + (eh - K.eC[1])) / 2) * se;
}

/**
 * Build a pipe run.
 * @param pts   orthogonal points [[x,y],...] of the painted pipe
 * @param kind  'glass' | 'metal'
 * @param w     body thickness in world units
 * @param opts  { capStart, capEnd, water (0..1), routePts (fish path, same corners),
 *                waterPts (water inside, same corners) }
 * @returns { back, front, route, setWater(k), w }
 *   back  = painted glass + water inside (draw under the fish)
 *   front = glass sheen / metal pipe (draw over the fish; glass is see-through)
 * Straights use textures cut from the tank painting itself (horizontal and
 * vertical pieces, never rotated, so the light is always the same and runs
 * continue the tank's own pipe stubs without a seam).
 */
export function pipeRun(pts, { kind = 'glass', w = 76, capStart = true, capEnd = true, water = 0, routePts = null, waterPts = null } = {}) {
  const K = KIT[kind];
  const [iw, ih] = spriteSize(K.straight);
  const [ew, eh] = spriteSize(K.elbow);
  const sS = w / K.body; // cap scale
  const sE = w / K.eBody; // elbow scale
  const arm = { w: K.eC[0] * sE, s: (eh - K.eC[1]) * sE };
  const glass = kind === 'glass';
  const front = g({ class: `pipe pipe-${kind}` });
  const back = g({ class: 'pipe-water' });
  const paint = g(); // opaque painting: under the fish for glass, over it for metal
  const sheen = g(); // glass front (mostly clear)
  const elbow = (name, px, py, rot) =>
    g({ transform: `translate(${px} ${py}) rotate(${rot}) scale(${sE.toFixed(4)})` }, [s('image', { href: spriteSrc(name), x: -K.eC[0], y: -K.eC[1], width: ew, height: eh })]);

  // corners: measured now, drawn after the straights. The painted elbow has two different ends:
  // its 's' arm ends in a flat collar that must sit ON the joint (under a straight it vanished
  // and the joint looked broken), its 'w' arm ends in an open mouth that the straight must cover
  // (see the plugs below).
  const trims = pts.map(() => ({}));
  const corners = [];
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i];
    const a = dirOf(px, py, ...pts[i - 1]);
    const b = dirOf(px, py, ...pts[i + 1]);
    const key = [a, b].sort().join(',');
    const spec = ELBOW[key];
    if (!spec) continue; // straight-through point
    const [rot, arms] = spec;
    trims[i][a] = arm[arms[a]];
    trims[i][b] = arm[arms[b]];
    corners.push([px, py, rot, Object.keys(arms).find((k) => arms[k] === 'w')]);
  }

  // straights: the painted texture stretched along the run; each end tucks a
  // little into the elbow's flange so the pipe reads as seated in the collar
  const ov = w * 0.3;
  const tex = (o) => `pipe_${kind}_${o}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const d = dirOf(ax, ay, bx, by);
    const back_ = dirOf(bx, by, ax, ay);
    const t0 = trims[i][d] ? trims[i][d] - ov : 0;
    const t1 = trims[i + 1][back_] ? trims[i + 1][back_] - ov : 0;
    const len = Math.hypot(bx - ax, by - ay) - t0 - t1;
    if (len <= 0.5) continue;
    const [vx, vy] = VEC[d];
    const sx = ax + vx * t0, sy = ay + vy * t0;
    const ex = sx + vx * len, ey = sy + vy * len;
    const horiz = d === 'E' || d === 'W';
    const r = horiz
      ? { x: Math.min(sx, ex) - 0.5, y: sy - w / 2, width: len + 1, height: w }
      : { x: sx - w / 2, y: Math.min(sy, ey) - 0.5, width: w, height: len + 1 };
    const o = horiz ? 'h' : 'v';
    const img = (name) => s('image', { href: spriteSrc(name), x: r.x.toFixed(2), y: r.y.toFixed(2), width: r.width.toFixed(2), height: r.height.toFixed(2), preserveAspectRatio: 'none' });
    paint.appendChild(img(tex(o)));
    if (glass) sheen.appendChild(img(tex(o) + '_f'));
    // painted flanges only at free ends that ask for one (menu / loading pipes)
    const ang = { E: 0, S: 90, W: 180, N: 270 }[d];
    const y0 = -K.bodyC * sS, hh = ih * sS;
    if (i === 0 && capStart) {
      const c = g({ transform: `translate(${ax} ${ay}) rotate(${ang})` }, [crop(K.straight, 0, 0, K.fl, ih, 0, y0, K.fl * sS, hh)]);
      (glass ? sheen : paint).appendChild(c);
    }
    if (i === pts.length - 2 && capEnd) {
      const c = g({ transform: `translate(${bx} ${by}) rotate(${ang})` }, [crop(K.straight, iw - K.fr, 0, K.fr, ih, -K.fr * sS, y0, K.fr * sS, hh)]);
      (glass ? sheen : paint).appendChild(c);
    }
  }

  for (const [px, py, rot, wDir] of corners) {
    paint.appendChild(elbow(K.elbow, px, py, rot));
    if (glass) sheen.appendChild(elbow(K.elbow + '_f', px, py, rot));
    // plug: the straight's first stretch drawn again over the open-mouth end
    const [vx, vy] = VEC[wDir];
    const a0 = arm.w - ov, l = ov + w * 0.35;
    const sx = px + vx * a0, sy = py + vy * a0, ex = sx + vx * l, ey = sy + vy * l;
    const horiz = wDir === 'E' || wDir === 'W';
    const r = horiz
      ? { x: Math.min(sx, ex) - 0.5, y: sy - w / 2, width: l + 1, height: w }
      : { x: sx - w / 2, y: Math.min(sy, ey) - 0.5, width: w, height: l + 1 };
    const o = horiz ? 'h' : 'v';
    const img = (name) => s('image', { href: spriteSrc(name), x: r.x.toFixed(2), y: r.y.toFixed(2), width: r.width.toFixed(2), height: r.height.toFixed(2), preserveAspectRatio: 'none' });
    paint.appendChild(img(tex(o)));
    if (glass) sheen.appendChild(img(tex(o) + '_f'));
  }

  const radius = pipeRadius(kind, w);
  const route = new Route(routePts || pts, radius);
  let waterEl = null, flowEl = null;
  if (glass) {
    const wd = waterPts ? new Route(waterPts, radius).d : route.d;
    waterEl = s('path', { d: wd, fill: 'none', stroke: PAL.water, 'stroke-width': (w * 0.78).toFixed(1), 'stroke-linecap': 'butt', 'stroke-linejoin': 'round', opacity: water });
    flowEl = s('path', { d: wd, fill: 'none', stroke: PAL.foam, 'stroke-width': (w * 0.12).toFixed(1), 'stroke-linecap': 'round', 'stroke-dasharray': '24 76', opacity: water * 0.8, class: 'flow' });
    back.append(paint, waterEl, flowEl);
    front.appendChild(sheen);
  } else {
    front.appendChild(paint);
  }
  return {
    back,
    front,
    route,
    w,
    setWater(k) {
      if (waterEl) waterEl.setAttribute('opacity', k.toFixed(2));
      if (flowEl) flowEl.setAttribute('opacity', (k * 0.8).toFixed(2));
    },
  };
}

/** Animated dashes CSS for flowing water (added once). */
export function ensureFlowCss() {
  if (document.getElementById('flow-css')) return;
  const st = document.createElement('style');
  st.id = 'flow-css';
  st.textContent = `
    .flow { animation: flow 0.9s linear infinite; }
    @keyframes flow { to { stroke-dashoffset: -100; } }
    .reduced .flow { animation: none; }
  `;
  document.head.appendChild(st);
}
