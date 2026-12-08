// Exact rational arithmetic for every water calculation in the game.
// Water amounts are always fractions of the WHOLE tank capacity.
// Never compare water levels with floating-point equality — use Fraction.eq().

const gcd = (a, b) => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1;
};

export const lcm = (a, b) => Math.abs(a * b) / gcd(a, b);

export class Fraction {
  constructor(n, d = 1) {
    if (!Number.isInteger(n) || !Number.isInteger(d)) throw new TypeError(`Fraction needs integers, got ${n}/${d}`);
    if (d === 0) throw new RangeError('Fraction denominator cannot be 0');
    if (d < 0) { n = -n; d = -d; }
    const g = gcd(n, d);
    this.n = n / g;
    this.d = d / g;
    Object.freeze(this);
  }

  /** Accepts "3/4", "1", [3,4], {n,d} or a Fraction. */
  static from(v) {
    if (v instanceof Fraction) return v;
    if (typeof v === 'string') {
      const [a, b] = v.split('/').map((s) => Number(s.trim()));
      return new Fraction(a, b ?? 1);
    }
    if (Array.isArray(v)) return new Fraction(v[0], v[1] ?? 1);
    if (v && typeof v === 'object') return new Fraction(v.n, v.d ?? 1);
    if (Number.isInteger(v)) return new Fraction(v, 1);
    throw new TypeError(`Cannot make a Fraction from ${v}`);
  }

  add(o) { o = Fraction.from(o); return new Fraction(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o) { o = Fraction.from(o); return new Fraction(this.n * o.d - o.n * this.d, this.d * o.d); }
  cmp(o) { o = Fraction.from(o); return Math.sign(this.n * o.d - o.n * this.d); }
  eq(o) { return this.cmp(o) === 0; }
  lt(o) { return this.cmp(o) < 0; }
  gt(o) { return this.cmp(o) > 0; }
  get isZero() { return this.n === 0; }
  get isWhole() { return this.n === this.d; }

  /** Numerator when written over denominator `d` (must divide evenly). */
  numeratorOver(d) {
    const n = (this.n * d) / this.d;
    if (!Number.isInteger(n)) throw new RangeError(`${this} cannot be written in ${d}ths`);
    return n;
  }

  /** Same value written over `d`, returned as a plain {n,d} pair (not reduced). */
  over(d) { return { n: this.numeratorOver(d), d }; }

  /** Number of 1/d sections this amount covers. */
  sections(d) { return this.numeratorOver(d); }

  /** For rendering only — never use for logic. */
  valueOf() { return this.n / this.d; }
  toNumber() { return this.n / this.d; }
  toString() { return this.d === 1 ? `${this.n}` : `${this.n}/${this.d}`; }
}

export const F = (n, d) => new Fraction(n, d);

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const ORD_ONE = { 2: 'half', 3: 'third', 4: 'fourth', 5: 'fifth', 6: 'sixth', 7: 'seventh', 8: 'eighth', 9: 'ninth', 10: 'tenth', 12: 'twelfth' };
const ORD_MANY = { 2: 'halves', 3: 'thirds', 4: 'fourths', 5: 'fifths', 6: 'sixths', 7: 'sevenths', 8: 'eighths', 9: 'ninths', 10: 'tenths', 12: 'twelfths' };

/** "three-fourths", "one-half". Pass a raw {n,d} to keep an unreduced form ("two-fourths"). */
export function fractionWords(f) {
  const { n, d } = f;
  if (d === 1) return n === 1 ? 'one whole' : `${WORDS[n] ?? n}`;
  const word = n === 1 ? ORD_ONE[d] : ORD_MANY[d];
  return `${WORDS[n] ?? n}-${word ?? `${d}ths`}`;
}
