// How every line of dialogue is shown on screen.
//  - Fractions are drawn the way the choices are: top number over a bar over the bottom number,
//    never "3/5" on one line and never simplified (4/8 stays 4/8).
//  - The words that matter stand out in their own colour: Add / Drain match their buttons,
//    Confirm is the action, and the key ideas ("too much", "too little", "just right") are marked.
//  - Optionally the words pop in one by one, paced to the voice (`reveal` seconds).
// The voice files speak fractions as words ("one-fourth"); `numerals` turns those back into
// "1/4" for the screen, so captions and speech always say the same amounts.
import { h, fracEl } from './dom.js';

const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
const DEN = { half: 2, halves: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9 };
const SPELLED = /\b(one|two|three|four|five|six|seven|eight|nine)-(halves|half|third|fourth|fifth|sixth|seventh|eighth|ninth)s?\b/gi;

export const numerals = (text) =>
  String(text).replace(SPELLED, (_, n, d) => `${NUM[n.toLowerCase()]}/${DEN[d.toLowerCase()]}`);

const KIND = { add: 'add', drain: 'drain', confirm: 'action' };
const IDEAS = [['too', 'much'], ['too', 'little'], ['just', 'right'], ['equal', 'parts'], ['one', 'whole']];

/** Which words stand out: one entry per word, null for an ordinary word. */
export function emphasize(words) {
  const bare = words.map((w) => w.toLowerCase().replace(/[^a-z0-9/]/g, ''));
  const kinds = words.map((w, i) => (/\d+\/\d+/.test(w) ? 'frac' : KIND[bare[i]] || null));
  for (const [a, b] of IDEAS)
    bare.forEach((w, i) => {
      if (w === a && bare[i + 1] === b && !kinds[i] && !kinds[i + 1]) kinds[i] = kinds[i + 1] = 'idea';
    });
  return kinds;
}

/** A line as nodes: word spans (kept whole: no break inside "Add" or "one-fourth") and spaces. */
export function rich(text, { reveal = 0, delay = 0 } = {}) {
  const tokens = numerals(text).split(/(\s+)/).filter(Boolean);
  const words = tokens.filter((t) => !/^\s+$/.test(t));
  const kinds = emphasize(words);
  // people read a little ahead of the voice: finish the reveal just before it does
  const step = reveal ? (Math.max(0.6, reveal) * 0.86) / Math.max(1, words.length) : 0;
  const out = [];
  let i = 0;
  for (const t of tokens) {
    if (/^\s+$/.test(t)) {
      out.push(document.createTextNode(' '));
      continue;
    }
    const k = kinds[i];
    const span = h('span', { class: `w${k ? ` kw kw-${k}` : ''}` });
    for (const bit of t.split(/(\d+\/\d+)/)) {
      if (!bit) continue;
      const m = /^(\d+)\/(\d+)$/.exec(bit);
      span.appendChild(m ? fracEl({ n: +m[1], d: +m[2] }) : document.createTextNode(bit));
    }
    if (reveal) {
      span.classList.add('rv');
      span.style.setProperty('--d', `${(delay + i * step).toFixed(3)}s`);
    }
    out.push(span);
    i++;
  }
  return out;
}

/** Number of words in a line (for pacing a reveal). */
export const wordCount = (text) => numerals(text).split(/\s+/).filter(Boolean).length;
