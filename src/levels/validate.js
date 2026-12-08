// Automatic validation + derivation of every level's maths.
// Runs at start-up (throws on a broken config) and in tests/levels.test.js.
import { Fraction, lcm } from '../utils/fraction.js';

const MAX_DIVISIONS = 12;

/** Derive everything the gameplay scene needs from a raw level config. */
export function prepareLevel(cfg) {
  const current = Fraction.from(cfg.current);
  const target = Fraction.from(cfg.target);
  const options = cfg.options.map((o) => ({ label: o, raw: parseRaw(o), value: Fraction.from(o) }));
  const answer = Fraction.from(cfg.answer);
  const action = target.gt(current) ? 'add' : 'drain';
  const delta = action === 'add' ? target.sub(current) : current.sub(target);

  // Common denominator of every fraction on screen = number of equal tank sections.
  const divisions = [current, target, ...options.map((o) => o.value)].reduce((acc, f) => lcm(acc, f.d), 1);

  return {
    ...cfg,
    current,
    target,
    options,
    answerValue: answer,
    action,
    delta,
    divisions,
    correctIndex: options.findIndex((o) => o.value.eq(delta)),
  };
}

function parseRaw(s) {
  const [n, d] = s.split('/').map(Number);
  return { n, d: d ?? 1 };
}

/** Returns a list of problems (empty = valid). */
export function validateLevel(cfg) {
  const errs = [];
  const tag = `Level ${cfg.id} (${cfg.name})`;
  let L;
  try {
    L = prepareLevel(cfg);
  } catch (e) {
    return [`${tag}: ${e.message}`];
  }
  const zero = new Fraction(0, 1);
  const one = new Fraction(1, 1);
  if (L.current.lt(zero) || L.current.gt(one)) errs.push(`${tag}: current ${L.current} outside 0..1`);
  if (L.target.lt(zero) || L.target.gt(one)) errs.push(`${tag}: target ${L.target} outside 0..1`);
  if (L.current.eq(L.target)) errs.push(`${tag}: current equals target`);
  if (L.current.isZero || L.target.isZero) errs.push(`${tag}: the fish must never be left without water`);
  if (cfg.action !== L.action) errs.push(`${tag}: configured action "${cfg.action}" but maths needs "${L.action}"`);
  if (!L.answerValue.eq(L.delta)) errs.push(`${tag}: configured answer ${cfg.answer} but ${L.action} amount is ${L.delta}`);

  const correct = L.options.filter((o) => o.value.eq(L.delta));
  if (correct.length !== 1) errs.push(`${tag}: expected exactly one correct option, found ${correct.length}`);

  for (let i = 0; i < L.options.length; i++)
    for (let j = i + 1; j < L.options.length; j++)
      if (L.options[i].value.eq(L.options[j].value))
        errs.push(`${tag}: options ${L.options[i].label} and ${L.options[j].label} are equivalent`);

  for (const o of L.options) if (!o.value.gt(zero)) errs.push(`${tag}: option ${o.label} must be positive`);
  if (L.options.length < 3 || L.options.length > 4) errs.push(`${tag}: needs 3 or 4 options`);
  if (L.divisions > MAX_DIVISIONS) errs.push(`${tag}: ${L.divisions} divisions is too many to read`);

  // Every on-screen amount must land exactly on a division line.
  for (const f of [L.current, L.target, ...L.options.map((o) => o.value)]) {
    if (!Number.isInteger((f.n * L.divisions) / f.d)) errs.push(`${tag}: ${f} not on a ${L.divisions}ths line`);
  }
  return errs;
}

export function validateAll(levels) {
  return levels.flatMap(validateLevel);
}
