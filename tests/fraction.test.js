import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Fraction, F, lcm, fractionWords } from '../src/utils/fraction.js';

test('reduces to lowest terms and normalises sign', () => {
  assert.equal(String(F(2, 4)), '1/2');
  assert.equal(String(F(4, 6)), '2/3');
  assert.equal(String(F(3, 3)), '1');
  assert.equal(String(F(1, -2)), '-1/2');
});

test('exact addition and subtraction (no floating point drift)', () => {
  assert.ok(F(1, 4).add(F(1, 2)).eq(F(3, 4)));
  assert.ok(F(1, 3).add(F(2, 3)).eq(F(1, 1)));
  assert.ok(F(5, 6).sub(F(1, 2)).eq(F(1, 3)));
  assert.ok(F(7, 8).sub(F(1, 2)).eq(F(3, 8)));
  assert.ok(F(1, 4).add(F(5, 8)).eq(F(7, 8)));
  assert.ok(F(5, 6).sub(F(2, 3)).eq(F(1, 6)));
  assert.ok(F(1, 6).add(F(2, 3)).eq(F(5, 6)));
  // 0.1 + 0.2 style trap: 1/10 + 2/10 must equal exactly 3/10
  assert.ok(F(1, 10).add(F(2, 10)).eq(F(3, 10)));
});

test('equivalence and comparison', () => {
  assert.ok(F(1, 2).eq(F(2, 4)));
  assert.ok(F(2, 3).eq(F(4, 6)));
  assert.ok(F(1, 2).eq(F(4, 8)));
  assert.ok(F(1, 3).lt(F(1, 2)));
  assert.ok(F(5, 6).gt(F(3, 4)));
  assert.ok(!F(1, 3).eq(F(33, 100)));
});

test('conversion to a common denominator', () => {
  assert.deepEqual(F(1, 2).over(4), { n: 2, d: 4 });
  assert.deepEqual(F(2, 3).over(6), { n: 4, d: 6 });
  assert.equal(F(1, 4).sections(8), 2);
  assert.throws(() => F(1, 3).over(4));
});

test('from() parses strings and whole numbers', () => {
  assert.ok(Fraction.from('3/4').eq(F(3, 4)));
  assert.ok(Fraction.from('1').eq(F(1, 1)));
  assert.ok(Fraction.from([2, 6]).eq(F(1, 3)));
  assert.throws(() => Fraction.from('1/0'));
});

test('lcm and words', () => {
  assert.equal(lcm(4, 6), 12);
  assert.equal(lcm(4, 8), 8);
  assert.equal(fractionWords(F(3, 4)), 'three-fourths');
  assert.equal(fractionWords({ n: 2, d: 4 }), 'two-fourths');
  assert.equal(fractionWords(F(1, 2)), 'one-half');
  assert.equal(fractionWords(F(1, 1)), 'one whole');
});
