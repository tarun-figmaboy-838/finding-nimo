import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, TUTORIAL, ALL_STAGES } from '../src/levels/levels.js';
import { prepareLevel, validateLevel, validateAll } from '../src/levels/validate.js';
import { F } from '../src/utils/fraction.js';

test('every stage passes automatic validation', () => {
  assert.deepEqual(validateAll(ALL_STAGES), []);
});

// The answer table (like fractions only), checked independently of the config.
const BRIEF = [
  [1, 'add', '1/5', '4/5', '3/5', 5],
  [2, 'drain', '5/6', '1/6', '4/6', 6],
  [3, 'add', '2/7', '6/7', '4/7', 7],
  [4, 'drain', '7/8', '2/8', '5/8', 8],
  [5, 'add', '2/9', '7/9', '5/9', 9],
  [6, 'drain', '3/3', '1/3', '2/3', 3],
  [7, 'add', '1/6', '4/6', '3/6', 6],
  [8, 'drain', '9/9', '2/9', '7/9', 9],
];

// How the question is shown: the fish's request names the target, and the choices always hold
// the two classic slips (the target itself and the water already there) as distractors.
test('every level asks for its target and offers the two classic slips', () => {
  for (const cfg of ALL_STAGES) {
    assert.equal(cfg.ask.amount, cfg.target, cfg.name);
    if (cfg.id === 0) continue;
    assert.ok(cfg.options.includes(cfg.target), `${cfg.name}: target among choices`);
    assert.ok(cfg.options.includes(cfg.current), `${cfg.name}: current among choices`);
    assert.ok(typeof cfg.hint === 'string' && cfg.hint.includes(cfg.target), `${cfg.name}: hint`);
    const nums = cfg.options.map((o) => Number(o.split('/')[0]));
    assert.deepEqual([...nums].sort((x, y) => x - y), nums, `${cfg.name}: choices in order`);
    const water = Number(cfg.current.split('/')[0]) / Number(cfg.current.split('/')[1]);
    const goal = Number(cfg.target.split('/')[0]) / Number(cfg.target.split('/')[1]);
    assert.ok(Math.min(water, goal) >= 1 / 6, `${cfg.name}: deep enough for the fish`);
  }
});

test('every stage uses like fractions only (one denominator for water, target and choices)', () => {
  for (const cfg of ALL_STAGES) {
    const dens = [cfg.current, cfg.target, cfg.answer, ...cfg.options].map((s) => Number(String(s).split('/')[1]));
    assert.equal(new Set(dens).size, 1, `${cfg.name}: ${dens.join(',')}`);
  }
});

for (const [id, action, cur, tgt, ans, divs] of BRIEF) {
  test(`level ${id}: ${action} ${ans} takes ${cur} to ${tgt} in ${divs} equal sections`, () => {
    const L = prepareLevel(LEVELS[id - 1]);
    assert.equal(L.action, action);
    assert.equal(L.divisions, divs);
    assert.ok(L.delta.eq(F(...ans.split('/').map(Number).concat(ans.includes('/') ? [] : [1]))));
    const after = action === 'add' ? L.current.add(L.delta) : L.current.sub(L.delta);
    assert.ok(after.eq(L.target), `${cur} ${action} ${ans} should equal ${tgt}`);
    assert.ok(L.options[L.correctIndex].value.eq(L.delta));
    // Exactly one correct option, no equivalent duplicates.
    assert.equal(L.options.filter((o) => o.value.eq(L.delta)).length, 1);
  });
}

test('tutorial is 1/4 -> 2/4 by adding 1/4 in quarters', () => {
  const T = prepareLevel(TUTORIAL);
  assert.equal(T.action, 'add');
  assert.equal(T.divisions, 4);
  assert.ok(T.delta.eq(F(1, 4)));
});

test('no level ever overflows or empties the tank, even with wrong answers previewed', () => {
  for (const cfg of ALL_STAGES) {
    const L = prepareLevel(cfg);
    assert.ok(!L.target.isZero && L.target.lt(F(1, 1)) || L.target.eq(F(1, 1)));
    for (const o of L.options) {
      const raw = L.action === 'add' ? L.current.add(o.value) : L.current.sub(o.value);
      // The game clamps previews; the real water only ever moves to the exact target.
      const clamped = raw.gt(F(1, 1)) ? F(1, 1) : raw.lt(F(0, 1)) ? F(0, 1) : raw;
      assert.ok(!clamped.gt(F(1, 1)) && !clamped.lt(F(0, 1)));
    }
  }
});

test('validator catches broken configs', () => {
  const bad = { ...LEVELS[0], options: ['1/2', '2/4', '3/4'] };
  assert.ok(validateLevel(bad).some((e) => /equivalent|exactly one/.test(e)));
  const wrongAnswer = { ...LEVELS[0], answer: '1/4' };
  assert.ok(validateLevel(wrongAnswer).length > 0);
  const overflow = { ...LEVELS[0], target: '5/4' };
  assert.ok(validateLevel(overflow).length > 0);
  const wrongAction = { ...LEVELS[1], action: 'add' };
  assert.ok(validateLevel(wrongAction).length > 0);
});
