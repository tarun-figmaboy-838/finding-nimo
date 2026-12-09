// Gameplay HUD: level progress (a mini pipeline), the single instruction card,
// replay/sound/pause, and the fixed-position control dock. The HUD is NOT part
// of the camera world, so it never moves while the player is thinking.
import { h, fracEl } from '../utils/dom.js';
import { rich, wordCount } from '../utils/rich.js';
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
    this.col = h('div', { class: 'q-col' }, [this.card]);
    this.root.appendChild(this.col);
    // the live equation board above the tank (as the recipe strip above the jug): it appears when
    // the player taps Add / Drain or an amount, starting from the water already in the tank, and
    // grows with each pick; Confirm adds "= result"
    this.eq = h('div', { class: 'eq-board panel panel-deep', 'aria-live': 'polite' });
    this.eq.style.display = 'none';
    this.eqTerms = 0;
    this.root.appendChild(this.eq);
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

  /**
   * The one place the question and every instruction appear (a speech card from the fish).
   * parts: strings (shown with stacked fractions and coloured focus words) or elements.
   * amount: the water the fish asks for, as the big chip at the top ("2/4 tank").
   * sub: the short instruction under it. reveal: seconds over which the words pop in, paced to
   * the voice. tone: 'oops' tints the card after a wrong answer.
   */
  setCard(parts, { amount = null, sub = null, narrating = false, reveal = 0, tone = null } = {}) {
    if (!parts && !amount) {
      this.card.style.display = 'none';
      return;
    }
    const kids = [];
    let delay = 0;
    if (amount) {
      kids.push(h('div', { class: 'q-amount' }, [...rich(amount), h('span', { class: 'q-unit', text: 'tank' })]));
      delay = reveal ? 0.35 : 0;
    }
    if (this.hintText && tone !== 'oops' && amount) parts = null; // the hint takes the line's place
    const strings = [].concat(parts || []).filter((p) => typeof p === 'string');
    const total = strings.reduce((n, s) => n + wordCount(s), 0) || 1;
    for (const p of [].concat(parts || [])) {
      if (p == null) continue;
      if (typeof p === 'string') {
        const share = reveal ? (reveal * wordCount(p)) / total : 0;
        kids.push(h('div', { class: 'q-line' }, rich(p, { reveal: share, delay })));
        delay += share;
      } else if (p.nodeType) kids.push(p);
      else kids.push(h('div', { class: 'q-line' }, [fracEl(p)]));
    }
    if (sub) kids.push(h('div', { class: 'q-sub' }, rich(sub)));
    this.cardText = h('div', { class: 'q-text' }, kids);
    this.card.replaceChildren(this.cardText);
    if (this.hintText && tone !== 'oops' && amount) this._hintRow();
    this.card.classList.toggle('narrating', narrating);
    this.card.classList.toggle('oops', tone === 'oops');
    this.card.style.display = '';
    this.card.classList.remove('q-swap');
    void this.card.offsetWidth;
    this.card.classList.add('q-swap');
  }

  /**
   * The equation board. start: water now; op: 'add' | 'drain' | null; amount: chosen amount or
   * null; result: shown after Confirm (undefined = not yet, null = "?"); tone: 'right' | 'wrong'.
   * All amounts are {n, d} over the tank's parts, never simplified. Pass null to hide it.
   */
  setEquation(eq) {
    if (!eq) {
      this.eq.style.display = 'none';
      this.eqTerms = 0;
      return;
    }
    const { start, op = null, amount = null, result, tone = null } = eq;
    const terms = [h('span', { class: 'eq-term' }, [fracEl(start)])];
    if (op || amount) {
      const sign = op === 'add' ? '+' : op === 'drain' ? '\u2212' : '?';
      terms.push(h('span', { class: `eq-term eq-sign ${op === 'add' ? 'is-plus' : op === 'drain' ? 'is-minus' : 'is-open'}`, text: sign }));
      terms.push(h('span', { class: 'eq-term' }, [amount ? fracEl(amount) : h('span', { class: 'eq-slot', text: '?' })]));
    }
    if (result !== undefined) {
      terms.push(h('span', { class: 'eq-term eq-sign', text: '=' }));
      terms.push(h('span', { class: 'eq-term eq-result' }, [result ? fracEl(result) : h('span', { class: 'eq-slot', text: '?' })]));
    }
    // only the new terms pop in; the ones already there stay put
    terms.forEach((el, i) => i >= this.eqTerms && el.classList.add('is-new'));
    this.eqTerms = terms.length;
    const say = (f) => (f ? `${f.n}/${f.d}` : '?');
    this.eq.setAttribute('aria-label', `${say(start)}${op ? (op === 'add' ? ' plus ' : ' minus ') + say(amount) : ''}${result !== undefined ? ' equals ' + say(result) : ''}`);
    this.eq.replaceChildren(h('div', { class: 'eq-row', 'aria-hidden': 'true' }, terms));
    this.eq.classList.toggle('right', tone === 'right');
    this.eq.classList.toggle('wrong', tone === 'wrong');
    this.eq.style.display = '';
  }

  /** A hint shown at the foot of the question card, in the same words-and-fractions style. */
  setHint(text) {
    this.hintText = text || null;
    this.hint?.remove();
    this.hint = null;
    if (text && this.cardText && this.card.style.display !== 'none' && this.cardText.querySelector('.q-amount')) {
      this.cardText.querySelectorAll('.q-line').forEach((el) => el.remove());
      this._hintRow();
    }
  }

  _hintRow() {
    this.hint = h('div', { class: 'q-hint enter-pop' }, rich(this.hintText));
    this.cardText.appendChild(this.hint);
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

    this.addBtn = addCheck(button({ label: 'Add Water', icon: 'addWater', variant: 'blue', cls: 'btn-action', sound: 'select', onClick: () => this.pickAction('add') }));
    this.drainBtn = addCheck(button({ label: 'Drain Water', icon: 'drainWater', variant: 'orange', cls: 'btn-action', sound: 'select', onClick: () => this.pickAction('drain') }));
    this.addBtn.setAttribute('aria-keyshortcuts', 'A');
    this.drainBtn.setAttribute('aria-keyshortcuts', 'D');
    this.fracBtns = options.map((o, i) => {
      const b = addCheck(button({ label: fracEl(o.raw), variant: 'cream', cls: 'btn-frac', aria: `${o.raw.n} over ${o.raw.d} of the tank`, sound: 'select', onClick: () => this.pickFraction(i) }));
      b.setAttribute('aria-keyshortcuts', String(i + 1));
      return b;
    });
    this.confirmBtn = button({ label: 'Confirm', variant: 'green', cls: 'btn-confirm', sound: null, onClick: () => this._confirm() });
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
