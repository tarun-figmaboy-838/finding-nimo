// Reusable UI kit: painted icons + painted-plate buttons with sound and motion.
// (Icons and plates are Figma AI / Gemini paintings keyed to transparent WebP.)
import { h } from '../utils/dom.js';
import { sfx } from '../audio/sfx.js';
import { url } from '../core/assets.js';

const ICON_FILE = {
  play: 'play', pause: 'pause', soundOn: 'sound_on', soundOff: 'sound_off', replay: 'replay', restart: 'restart',
  home: 'home', map: 'map', check: 'check', help: 'help', skip: 'skip', fish: 'fish', lock: 'lock', settings: 'settings',
  addWater: 'add_water', drainWater: 'drain_water',
};

export function iconSrc(name) {
  if (name === 'speech') return url('assets/ui/bubble.webp');
  if (name === 'badge') return url('assets/ui/badge_check.webp');
  return url(`assets/ui/icons/${ICON_FILE[name] || name}.webp`);
}

export function icon(name, cls = '') {
  return h('img', { class: `icon ${cls}`, src: iconSrc(name), alt: '', draggable: 'false', 'aria-hidden': 'true' });
}

/**
 * Painted button. variant: cream | gold | cyan | teal. Plays a select sound,
 * squashes on press, keyboard and touch friendly.
 */
export function button({ label = '', icon: ic, variant = 'cream', cls = '', aria, onClick, sound = 'press', shine = false, title } = {}) {
  const b = h('button', { class: `btn btn-${variant} ${cls} ${shine ? 'idle-shine' : ''}`, type: 'button', 'aria-label': aria || label || ic, title: title || null });
  b.appendChild(h('span', { class: 'shine' }));
  if (ic) b.appendChild(icon(ic));
  if (label) b.appendChild(typeof label === 'string' ? h('span', { class: 'lbl', text: label }) : label);
  b.addEventListener('pointerenter', () => !b.disabled && sfx.hover());
  b.addEventListener('pointerdown', () => {
    if (b.disabled) return;
    b.classList.add('is-pressing');
  });
  const up = () => b.classList.remove('is-pressing');
  b.addEventListener('pointerup', up);
  b.addEventListener('pointerleave', up);
  b.addEventListener('click', (e) => {
    if (b.disabled) return;
    if (sound && sfx[sound]) sfx[sound]();
    onClick?.(e);
  });
  return b;
}

export function setIcon(btn, name) {
  const img = btn.querySelector('img.icon');
  if (img) img.src = iconSrc(name);
}

/** Selection is shown by the plate itself (gold tile / the other choice fades): no check badges. */
export function addCheck(btn) {
  return btn;
}

export function flash(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), 700);
}

/** Painted guide arrow (tutorial). */
export function pointerHand() {
  return h('div', { class: 'pointer-hand', 'aria-hidden': 'true' });
}
