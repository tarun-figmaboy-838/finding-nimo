// Gameplay HUD: level progress (a mini pipeline), the single instruction card,
// replay/sound/pause, and the fixed-position control dock. The HUD is NOT part
// of the camera world, so it never moves while the player is thinking.
import { h, fracEl } from '../utils/dom.js';
import { button, addCheck, icon, flash, pointerHand, setIcon } from './ui.js';
import { sfx } from '../audio/sfx.js';
import { settings, save } from '../core/state.js';
import { audio } from '../audio/engine.js';

export class Hud {
  constructor(host, { levelIndex = 0, total = 8, title = '', onPause, onReplay } = {}) {
    this.host = host;
    this.root = h('div', { class: 'hud' });
    host.appendChild(this.root);

    // level name is announced by the level toast + narration; no extra HUD panel
    void levelIndex; void total; void title;
    this.soundBtn = button({ icon: settings.muted ? 'soundOff' : 'soundOn', cls: 'btn-round', aria: 'Sound on or off', onClick: () => this.toggleSound() });
    this.replayBtn = button({ icon: 'replay', cls: 'btn-round', aria: 'Hear the instruction again', onClick: () => onReplay?.() });
    this.pauseBtn = button({ icon: 'pause', cls: 'btn-round', aria: 'Pause', onClick: () => onPause?.() });
    this.buttons = h('div', { class: 'hud-buttons' }, [this.replayBtn, this.soundBtn, this.pauseBtn]);

    this.top = h('div', { class: 'hud-top' }, [h('span'), this.buttons]);
    this.root.appendChild(this.top);

    this.card = h('div', { class: 'question panel', role: 'status', 'aria-live': 'polite' });
    this.card.style.display = 'none';
    this.root.appendChild(this.card);
    this.hint = null;
  }

  toggleSound() {
    settings.muted = !settings.muted;
    save();
    audio.applySettings();
    setIcon(this.soundBtn, settings.muted ? 'soundOff' : 'soundOn');
  }

  showTop(on = true) {
    this.top.style.display = on ? '' : 'none';
    if (on) {
      this.top.classList.remove('enter-drop');
      void this.top.offsetWidth;
      this.top.classList.add('enter-drop');
    }
  }

  /** The one place instructions appear. parts: array of strings / Fractions / elements. */
  setCard(parts, { sub = null, narrating = false, iconName = 'speech' } = {}) {
    if (!parts) {
      this.card.style.display = 'none';
      return;
    }
    const text = h('div', { class: 'q-text' });
    for (const p of [].concat(parts)) {
      if (p == null) continue;
      if (typeof p === 'string') text.appendChild(h('span', { text: p }));
      else if (p.nodeType) text.appendChild(p);
      else text.appendChild(fracEl(p));
    }
    if (sub) text.appendChild(h('span', { class: 'q-sub', text: sub }));
    void iconName;
    this.card.replaceChildren(text);
    this.card.classList.toggle('narrating', narrating);
    this.card.style.display = '';
    this.card.classList.remove('q-swap');
    void this.card.offsetWidth;
    this.card.classList.add('q-swap');
  }

  chip(kind, label, f) {
    return h('span', { class: `q-chip ${kind}` }, [h('span', { text: label }), fracEl(f)]);
  }

  setHint(html) {
    this.hint?.remove();
    this.hint = null;
    if (!html) return;
    this.hint = h('div', { class: 'hint-chip enter-pop', html });
    this.root.appendChild(this.hint);
  }

  destroy() {
    this.root.remove();
  }
}

/** Fixed control dock: [Add][Drain] | fraction options | [Confirm]. */
export class Dock {
  constructor(host, options, { onChange, onConfirm } = {}) {
    this.host = host;
    this.action = null;
    this.choice = null;
    this.onChange = onChange;
    this.onConfirm = onConfirm;
    this.locked = true;

    this.addBtn = addCheck(button({ label: 'Add Water', icon: 'addWater', variant: 'cyan', cls: 'btn-action', sound: 'select', onClick: () => this.pickAction('add') }));
    this.drainBtn = addCheck(button({ label: 'Drain Water', icon: 'drainWater', variant: 'teal', cls: 'btn-action', sound: 'select', onClick: () => this.pickAction('drain') }));
    this.addBtn.setAttribute('aria-keyshortcuts', 'A');
    this.drainBtn.setAttribute('aria-keyshortcuts', 'D');
    this.fracBtns = options.map((o, i) => {
      const b = addCheck(button({ label: fracEl(o.raw), variant: 'cream', cls: 'btn-frac', aria: `${o.raw.n} over ${o.raw.d} of the tank`, sound: 'select', onClick: () => this.pickFraction(i) }));
      b.setAttribute('aria-keyshortcuts', String(i + 1));
      return b;
    });
    this.confirmBtn = button({ label: 'Confirm', icon: 'check', variant: 'gold', cls: 'btn-confirm', sound: null, onClick: () => this._confirm() });
    this.confirmBtn.disabled = true;

    const grp = (n, label, kids, cls = 'dock-row') => h('div', { class: 'dock-group', role: 'group', 'aria-label': label }, [h('div', { class: cls }, kids)]);
    this.root = h('div', { class: 'dock panel panel-deep', role: 'group', 'aria-label': 'Controls' }, [
      grp('1', 'Add or drain?', [this.addBtn, this.drainBtn]),
      grp('2', 'How much of the tank?', this.fracBtns, 'frac-slot'),
      grp('3', 'Go!', [this.confirmBtn]),
    ]);
    this.root.style.display = 'none';
    host.appendChild(this.root);
    this.hand = null;
  }

  show(on = true, { animate = true } = {}) {
    this.root.style.display = on ? '' : 'none';
    if (on && animate) {
      this.root.classList.remove('enter-rise');
      void this.root.offsetWidth;
      this.root.classList.add('enter-rise');
      [this.addBtn, this.drainBtn, ...this.fracBtns, this.confirmBtn].forEach((b, i) => {
        b.style.animation = 'none';
        void b.offsetWidth;
        b.style.animation = `enterPop 0.5s ${0.12 + i * 0.05}s var(--spring) both`;
      });
    }
  }

  lock(on) {
    this.locked = on;
    this.root.classList.toggle('locked', on);
    for (const b of [this.addBtn, this.drainBtn, ...this.fracBtns]) b.disabled = on && !b.classList.contains('is-selected');
    this._refresh();
  }

  enableOnly(list) {
    const all = [this.addBtn, this.drainBtn, ...this.fracBtns, this.confirmBtn];
    for (const b of all) b.disabled = !list.includes(b);
  }

  enableAll() {
    for (const b of [this.addBtn, this.drainBtn, ...this.fracBtns]) b.disabled = false;
    this._refresh();
  }

  pickAction(a) {
    if (this.locked) return;
    this.action = a;
    this.addBtn.classList.toggle('is-selected', a === 'add');
    this.drainBtn.classList.toggle('is-selected', a === 'drain');
    this.addBtn.setAttribute('aria-pressed', a === 'add');
    this.drainBtn.setAttribute('aria-pressed', a === 'drain');
    this._refresh();
    this.onChange?.('action', a);
  }

  pickFraction(i) {
    if (this.locked) return;
    this.choice = i;
    this.fracBtns.forEach((b, k) => {
      b.classList.toggle('is-selected', k === i);
      b.setAttribute('aria-pressed', k === i);
    });
    this._refresh();
    this.onChange?.('fraction', i);
  }

  clear() {
    this.action = null;
    this.choice = null;
    [this.addBtn, this.drainBtn, ...this.fracBtns].forEach((b) => {
      b.classList.remove('is-selected');
      b.setAttribute('aria-pressed', 'false');
    });
    this._refresh();
  }

  _refresh() {
    const ready = !this.locked && this.action && this.choice !== null;
    this.confirmBtn.disabled = !ready;
    this.confirmBtn.classList.toggle('idle-shine', !!ready);
    this.confirmBtn.classList.toggle('breathe', !!ready);
  }

  _confirm() {
    if (this.locked || !this.action || this.choice === null) return;
    sfx.press();
    this.onConfirm?.(this.action, this.choice);
  }

  shake(btn) {
    flash(btn, 'wiggle');
  }

  pop(btn) {
    flash(btn, 'pop');
  }

  /** Tutorial guide: hand pointing at a button + spotlight ring. */
  point(btn) {
    this.unpoint();
    if (!btn) return;
    btn.classList.add('spotlight');
    this.hand = pointerHand();
    const host = this.host;
    host.appendChild(this.hand);
    const place = () => {
      const stage = document.getElementById('stage').getBoundingClientRect();
      const r = btn.getBoundingClientRect();
      const k = stage.width / 1920;
      this.hand.style.left = `${(r.left - stage.left) / k + r.width / k / 2 - 46}px`;
      this.hand.style.top = `${(r.top - stage.top) / k - 100}px`;
    };
    place();
    this._handBtn = btn;
    this._placeHand = place;
    window.addEventListener('resize', place);
  }

  unpoint() {
    this._handBtn?.classList.remove('spotlight');
    this.hand?.remove();
    this.hand = null;
    if (this._placeHand) window.removeEventListener('resize', this._placeHand);
  }

  destroy() {
    this.unpoint();
    this.root.remove();
  }
}

/** Equation reveal panel, e.g. 1/4 + 1/2 = 3/4 (because 1/2 = 2/4). */
export function equationPanel(host, { a, op, b, result, why }) {
  const term = (f, cls = '') => h('span', { class: `term ${cls}` }, [fracEl(f)]);
  const row = h('div', { class: 'eq' }, [term(a), h('span', { class: 'op', text: op }), term(b, 'hl'), h('span', { class: 'op', text: '=' }), h('span', { class: 'res' }, [term(result)])]);
  const kids = [row];
  if (why) kids.push(h('div', { class: 'why' }, why));
  const el = h('div', { class: 'equation panel enter-pop', role: 'status' }, kids);
  host.appendChild(el);
  return el;
}
