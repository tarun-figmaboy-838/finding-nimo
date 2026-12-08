// Seam-free painted UI plates. CSS border-image draws a 9-slice as nine
// separate pieces; once the stage is scaled they show hairline "cut lines".
// Here every plated element gets ONE canvas painted at its exact on-screen
// pixel size (integer slice edges, nothing to separate), used as its background.
import { MANIFEST } from './manifest.js';
import { url } from './assets.js';
import { stageScale } from './stage.js';

// first matching selector wins
const RULES = [
  ['.bubble', 'bubble', true],
  ['.btn-cream.is-selected', 'btn_square_gold'],
  ['.btn-gold:disabled', 'btn_grey'],
  ['.btn-green:disabled', 'btn_grey'],
  ['.btn-blue', 'btn_blue'],
  ['.btn-orange', 'btn_orange'],
  ['.btn-green', 'btn_green'],
  ['.btn-gold', 'btn_gold'],
  ['.btn-cyan', 'btn_cyan'],
  ['.btn-teal', 'btn_teal'],
  ['.btn-cream', 'btn_square'],
  ['.hint-chip', 'panel_navy'],
  ['.caption-bar', 'panel_navy'],
  ['.panel-deep', 'panel_navy'],
  ['.panel', 'panel_cream'],
  ['.btn:not(.btn-round)', 'btn_square'],
];
const SEL = RULES.map((r) => r[0]).join(',');
const imgs = {};
const cache = new Map();

function rule(el) {
  if (!el.matches || !el.matches(SEL) || el.classList.contains('btn-round')) return null; // round ones keep their round plate
  for (const [sel, plate, flips] of RULES) if (el.matches(sel)) return { plate, flips };
  return null;
}

function image(name) {
  if (!imgs[name]) {
    const im = new Image();
    im.src = url(`assets/ui/${name}.webp`);
    im.onload = () => refreshAll();
    imgs[name] = im;
  }
  return imgs[name];
}

function paint(el) {
  const r = rule(el);
  if (!r) return;
  const P = MANIFEST.plates[r.plate];
  const im = image(r.plate);
  if (!im.complete || !im.naturalWidth) return;
  const w = el.offsetWidth, h = el.offsetHeight;
  if (!w || !h) return;
  const S = stageScale() * (window.devicePixelRatio || 1);
  const W = Math.max(2, Math.round(w * S)), H = Math.max(2, Math.round(h * S));
  const flip = r.flips && el.classList.contains('flip');
  const key = `${r.plate}|${W}x${H}|${flip}`;
  let data = cache.get(key);
  if (!data) {
    const [iw, ih] = [im.naturalWidth, im.naturalHeight];
    const [t, rr, b, l] = P.slice;
    // corners keep their painted proportions; never larger than the element allows
    const k = Math.min(1, h / ih, (w * 0.98) / (l + rr), (h * 0.98) / (t + b));
    const d = [t, rr, b, l].map((v) => Math.round(v * k * S));
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    if (flip) {
      ctx.translate(W, 0);
      ctx.scale(-1, 1);
    }
    const sx = [0, l, iw - rr, iw], sy = [0, t, ih - b, ih];
    const dx = [0, d[3], W - d[1], W], dy = [0, d[0], H - d[2], H];
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 3; col++) {
        const sw = sx[col + 1] - sx[col], sh = sy[row + 1] - sy[row];
        const dw = dx[col + 1] - dx[col], dh = dy[row + 1] - dy[row];
        if (sw > 0 && sh > 0 && dw > 0 && dh > 0) ctx.drawImage(im, sx[col], sy[row], sw, sh, dx[col], dy[row], dw, dh);
      }
    data = cv.toDataURL('image/png');
    if (cache.size > 300) cache.clear();
    cache.set(key, data);
  }
  el.style.backgroundImage = `url(${data})`;
}

let ro = null, root = null;
const watched = new WeakSet();
function watch(el) {
  if (!watched.has(el)) {
    watched.add(el);
    ro.observe(el);
  }
  paint(el);
}
function scan(node) {
  if (node.nodeType !== 1) return;
  if (rule(node)) watch(node);
  node.querySelectorAll(SEL).forEach(watch);
}
function refreshAll() {
  if (root) root.querySelectorAll(SEL).forEach(paint);
}

export function initPlates(host) {
  root = host;
  Object.values(RULES).forEach(([, plate]) => image(plate));
  ro = new ResizeObserver((entries) => entries.forEach((e) => paint(e.target)));
  new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === 'childList') m.addedNodes.forEach(scan);
      else if (rule(m.target)) watch(m.target);
    }
  }).observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'disabled'] });
  window.addEventListener('resize', () => setTimeout(refreshAll, 60));
  scan(host);
}
