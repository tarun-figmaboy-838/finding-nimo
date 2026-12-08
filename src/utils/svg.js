// Tiny SVG builder helpers.
export const NS = 'http://www.w3.org/2000/svg';

export function s(tag, attrs = {}, children = []) {
  const el = document.createElementNS(NS, tag);
  for (const k in attrs) {
    const v = attrs[k];
    if (v === null || v === undefined || v === false) continue;
    if (k === 'text') el.textContent = v;
    else if (k === 'href') el.setAttribute('href', v);
    else el.setAttribute(k, v);
  }
  for (const c of [].concat(children)) {
    if (c === null || c === undefined || c === false) continue;
    el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return el;
}

export const g = (attrs = {}, children = []) => s('g', attrs, children);

let _uid = 0;
export const uid = (p = 'u') => `${p}${++_uid}`;

export function tf(el, x = 0, y = 0, r = 0, sx = 1, sy = sx) {
  el.setAttribute(
    'transform',
    `translate(${x.toFixed(2)} ${y.toFixed(2)})${r ? ` rotate(${r.toFixed(2)})` : ''}${sx !== 1 || sy !== 1 ? ` scale(${sx.toFixed(4)} ${sy.toFixed(4)})` : ''}`,
  );
}

export function show(el, on = true) {
  el.style.display = on ? '' : 'none';
}

/** Parse a small "markup" string of path data into a path element with style. */
export const path = (d, attrs = {}) => s('path', { d, ...attrs });

/** Vertical fraction (numerator / bar / denominator) as SVG. */
export function svgFraction(n, d, { size = 26, color = '#19313F', weight = 700, barW } = {}) {
  const w = barW ?? Math.max(String(n).length, String(d).length) * size * 0.62 + size * 0.5;
  const grp = g({ class: 'svg-frac', 'aria-label': `${n} over ${d}` });
  grp.append(
    s('text', { x: 0, y: -size * 0.18, 'text-anchor': 'middle', 'font-size': size, 'font-weight': weight, fill: color, class: 'ff-num', text: String(n) }),
    s('rect', { x: -w / 2, y: -size * 0.02 - 1.5, width: w, height: Math.max(3, size * 0.11), rx: 1.5, fill: color }),
    s('text', { x: 0, y: size * 0.92, 'text-anchor': 'middle', 'font-size': size, 'font-weight': weight, fill: color, class: 'ff-num', text: String(d) }),
  );
  grp.dataset.w = w;
  return grp;
}
