// Tiny HTML builder helper.
export function h(tag, attrs = {}, children = []) {
  const el = document.createElement(tag);
  for (const k in attrs) {
    const v = attrs[k];
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of [].concat(children)) {
    if (c === null || c === undefined || c === false) continue;
    el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return el;
}

/** Stacked fraction for HTML UI. Accepts a Fraction or {n,d} pair. */
export function fracEl(f, cls = '') {
  if (f.d === 1) return h('span', { class: `frac-whole ${cls}`, text: String(f.n) });
  return h('span', { class: `frac ${cls}`, role: 'img', 'aria-label': `${f.n} over ${f.d}` }, [
    h('span', { class: 'frac-n', text: String(f.n) }),
    h('span', { class: 'frac-bar' }),
    h('span', { class: 'frac-d', text: String(f.d) }),
  ]);
}

export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
