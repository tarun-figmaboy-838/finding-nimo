// Speech bubbles (anchored to characters, always clamped on-screen and kept
// clear of the HUD/dock) + narrator captions. Every voiced line is captioned
// and mirrored into an aria-live region for screen readers.
import { h } from '../utils/dom.js';
import { voice } from '../audio/voice.js';
import { icon } from './ui.js';
import { clock } from '../core/clock.js';
import { rich, numerals } from '../utils/rich.js';

const captionsLive = () => document.getElementById('captions');
const WHO = { fish: 'Fish', girl: 'Girl', narrator: 'Narrator' };

export class Dialogue {
  /**
   * @param host  element to place bubbles in (scene ui)
   * @param scope owning scope (cleanup)
   */
  constructor(host, scope) {
    this.host = host;
    this.scope = scope;
    this.speakers = new Map(); // key -> { anchor: () => {x,y}, setTalking(bool), side }
    this.safe = { top: 130, bottom: 870, left: 30, right: 1890 };
    this.narratorTarget = null; // optional fn(text|null) to show narration elsewhere (question card)
    this.bubble = null;
  }

  register(key, opts) {
    this.speakers.set(key, opts);
  }

  setSafeArea(a) {
    Object.assign(this.safe, a);
  }

  /**
   * Speak a line: caption + VO + talking animation. Resolves when done.
   * caption: false when the line's words are already on screen (the question card shows the
   * fish's request itself), so only the voice and the talking animation play.
   */
  async say(id, { hold = 350, speaker, caption = true } = {}) {
    const who = speaker || voice.speakerOf(id);
    const text = numerals(voice.text(id)); // the screen shows 1/4, the voice says "one-fourth"
    const live = captionsLive();
    if (live) live.textContent = `${WHO[who] || ''}: ${voice.text(id)}`;
    const sp = this.speakers.get(who);
    let cleanup;
    if (!caption) {
      cleanup = () => {};
    } else if (who === 'narrator' && this.narratorTarget) {
      this.narratorTarget(text);
      cleanup = () => this.narratorTarget(null);
    } else if (who === 'narrator' || !sp) {
      cleanup = this._caption(text);
    } else {
      cleanup = this._bubble(who, text, sp);
    }
    sp?.setTalking?.(true);
    try {
      await this.scope.guard(voice.play(id));
      sp?.setTalking?.(false);
      if (hold) await this.scope.wait(hold);
    } finally {
      sp?.setTalking?.(false);
      cleanup();
    }
  }

  _caption(text) {
    const bar = h('div', { class: 'caption-bar enter-rise' }, [h('span', {}, rich(text))]);
    this.host.appendChild(bar);
    return () => {
      bar.classList.add('leave-fade');
      setTimeout(() => bar.remove(), 360);
    };
  }

  _bubble(who, text, sp) {
    this.bubble?.remove();
    const nodes = rich(text);
    const words = nodes.filter((n) => n.nodeType === 1);
    words.forEach((w) => w.classList.add('word'));
    const b = h('div', { class: `bubble ${who}` }, [h('span', { class: 'who', text: WHO[who] }), ...nodes]);
    this.host.appendChild(b);
    this.bubble = b;

    // Word highlight paced to the VO length (readable "karaoke" captions).
    const id = voice.lineId;
    const total = Math.max(0.6, voice.duration(id)) * 1000;
    let t = 0;
    const stopWords = clock.add((dt) => {
      t += dt;
      const k = Math.min(words.length, Math.ceil((t / total) * words.length * 1.08) + 1);
      for (let i = 0; i < k; i++) words[i].classList.add('on');
    });

    let placed = false;
    const place = () => {
      const a = sp.anchor();
      const w = b.offsetWidth;
      const hgt = b.offsetHeight;
      let below = false;
      let x = a.x - w / 2;
      let y = a.y - hgt - 40;
      if (y < this.safe.top) {
        y = a.y + 70;
        below = true;
      }
      if (y + hgt > this.safe.bottom) y = this.safe.bottom - hgt;
      x = Math.max(this.safe.left, Math.min(this.safe.right - w, x));
      // painted tail sits bottom-left; mirror the plate when the speaker is to the right
      const flip = a.x - x > w * 0.55;
      b.classList.toggle('flip', flip);
      x = flip ? a.x - w + 40 : a.x - 40;
      x = Math.max(this.safe.left, Math.min(this.safe.right - w, x));
      b.classList.toggle('below', below);
      // Settle smoothly instead of jittering with the character.
      if (!placed) {
        b.style.left = `${x}px`;
        b.style.top = `${y}px`;
        placed = true;
      } else {
        const cx = parseFloat(b.style.left);
        const cy = parseFloat(b.style.top);
        b.style.left = `${cx + (x - cx) * 0.12}px`;
        b.style.top = `${cy + (y - cy) * 0.12}px`;
      }
    };
    place();
    const stopPlace = clock.addUI(place);
    return () => {
      stopPlace();
      stopWords();
      words.forEach((w) => w.classList.add('on'));
      b.classList.add('out');
      setTimeout(() => b.remove(), 260);
      if (this.bubble === b) this.bubble = null;
    };
  }

  clear() {
    this.bubble?.remove();
    this.bubble = null;
  }
}
