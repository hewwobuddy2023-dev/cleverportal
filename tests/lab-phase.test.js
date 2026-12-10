'use strict';
const assert = require('assert'), def = require('../app/scorelab/labs/phase.js');
let pass = 0, fail = 0;
function t(n, f) { try { f(); pass++; } catch (e) { fail++; console.log('FAIL ' + n + '\n  ' + e.message); } }
const total = r => r.objectives.reduce((a, o) => a + o.points, 0), passed = r => total(r) >= def.passMark && !r.criticalFailures.length, obj = (r, id) => r.objectives.find(o => o.id === id);
const apply = (st, acts) => acts.reduce((s, a) => def.edit(s, a), st);
const spread = (stem, value) => ({ type: 'spread', stem, value });
const invert = (stem, value) => ({ type: 'invert', stem, value });
// every passing (pad spread, lead spread) pair on a grid; the bass must also be returned to 0 (its default is widened)
function solutions(fx) {
  const found = [];
  [0.5, 0.6, 0.7, 0.75, 0.8, 0.9, 1.0].forEach(p => [0, 0.5].forEach(l => {
    const s = apply(def.createState(fx), [spread('pad', p), spread('lead', l), spread('bass', 0)]), r = def.score(s, { fixture: fx });
    if (passed(r)) found.push({ p, l, s, r });
  }));
  return found;
}
t('metadata', () => {
  assert.strictEqual(Object.values(def.weights).reduce((a, b) => a + b), 100); assert(/correlation/i.test(def.evaluation)); assert.strictEqual(def.lessonId, '43');
  assert.strictEqual(def.id, 'phase'); assert(def.rubricVersion);
});
t('correlation sanity: pad rho0 0.8 at spread 0.5 gives 0.4; inversion negates it', () => {
  const fx = def.createFixture(0);
  const m = def.measure(fx, apply(def.createState(fx), [spread('pad', 0.5)]));
  assert(Math.abs(m.per.pad.rho - 0.4) < 1e-9); assert(Math.abs(m.per.pad.width - 0.6) < 1e-9);
  const inv = def.measure(fx, apply(def.createState(fx), [invert('pad', true)]));
  assert(Math.abs(inv.per.pad.rho + 0.8) < 1e-9); assert(inv.dropDb < -3, 'inverted pad should cancel in mono by more than 3 dB');
});
[0, 1, 2, 3, 4, 5, 7].forEach(seed => {
  const fx = def.createFixture(seed);
  t('seed ' + seed + ' initial state (narrow pad, widened bass) fails widen and bass, not polarity; one edit cannot pass (regression N1-style)', () => {
    const r = def.score(def.createState(fx));
    assert(obj(r, 'widen').points < 35); assert.strictEqual(obj(r, 'polarity').points, 15); assert(obj(r, 'bass').points < 25);
    assert.strictEqual(obj(r, 'bass').feedbackCode, 'bass-wide'); assert.strictEqual(obj(r, 'mono').points, 25); assert(!passed(r));
    assert(/too centred/.test(obj(r, 'widen').feedback));
  });
  t('seed ' + seed + ' at least two distinct solutions pass', () => {
    const sols = solutions(fx), strong = sols.filter(x => total(x.r) >= 95), pads = new Set(strong.map(x => x.p));
    assert(sols.length >= 2, 'found ' + sols.length + ' passing solutions'); assert(pads.size >= 2, 'need two strong solutions with different pad spreads');
    sols.forEach(x => assert(!x.r.criticalFailures.length));
  });
});
t('solution: pad spread 0.75 (correlation 0.2) and bass back to 0 are full marks on seed 0', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), [spread('pad', 0.75), spread('bass', 0)]));
  assert.strictEqual(total(r), 100); assert.strictEqual(obj(r, 'widen').feedbackCode, 'widen-ok');
});
t('negative: over-widened pad drops mono sum by more than 3 dB', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), [spread('pad', 1.5)]));
  assert.strictEqual(obj(r, 'mono').feedbackCode, 'mono-drop'); assert(obj(r, 'mono').points < 25); assert(/drops/.test(obj(r, 'mono').feedback));
  assert.strictEqual(obj(r, 'widen').feedbackCode, 'widen-over'); assert(!passed(r));
});
t('negative: polarity inversion shortcut is critical and cancels mono', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), [invert('pad', true)]));
  assert(r.criticalFailures.some(c => c.code === 'polarity-inverted')); assert.strictEqual(obj(r, 'polarity').points, 0);
  assert(obj(r, 'mono').points < 25); assert(/cancelling/.test(obj(r, 'mono').feedback)); assert(!passed(r));
});
t('negative: inverted pad is still critical even when its widen score is partial', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), [spread('pad', 0.75), invert('pad', true)]));
  assert(obj(r, 'widen').points < 35); assert(r.criticalFailures.some(c => c.code === 'polarity-inverted')); assert(!passed(r));
  assert(/turn the inversion off first/.test(obj(r, 'widen').feedback));
});
t('negative: wide bass loses centre credit', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), [spread('pad', 0.75), spread('bass', 0.5)])), o = obj(r, 'bass');
  assert.strictEqual(o.feedbackCode, 'bass-wide'); assert(o.points < 25); assert(/Set the bass spread back to 0/.test(o.feedback)); assert(!passed(r));
});
t('partial credit: pad narrower than target gives partial widen with a spread suggestion', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), [spread('pad', 0.25)])), o = obj(r, 'widen');
  assert(o.points > 0 && o.points < 35); assert.strictEqual(o.feedbackCode, 'widen-narrow'); assert(/Widen the pad further/.test(o.feedback)); assert(!/0\.75/.test(o.feedback), 'feedback must not print the exact target spread');
  assert(total(r) > 0 && total(r) < 100 && !passed(r));
});
t('purity and revision', () => {
  const fx = def.createFixture(0), s = apply(def.createState(fx), [spread('pad', 0.75), spread('lead', 0.5)]), snap = JSON.stringify(s);
  def.score(s); assert.strictEqual(JSON.stringify(s), snap);
  const s2 = def.edit(s, { type: 'spread', stem: 'pad', value: 0.5 }); assert.strictEqual(s2.revision, s.revision + 1); assert.strictEqual(JSON.stringify(s), snap);
  assert.deepStrictEqual(def.score(s), def.score(JSON.parse(snap)));
});
t('edit throws on invalid input', () => {
  const s = def.createState(def.createFixture(0));
  assert.throws(() => def.edit(s, { type: 'spread', stem: 'pad', value: 2 })); assert.throws(() => def.edit(s, { type: 'spread', stem: 'pad', value: -0.1 }));
  assert.throws(() => def.edit(s, { type: 'spread', stem: 'nope', value: 0.5 })); assert.throws(() => def.edit(s, { type: 'invert', stem: 'pad', value: 'yes' }));
  assert.throws(() => def.edit(s, { type: 'spread', stem: 'pad', value: 'abc' })); assert.throws(() => def.edit(s, { type: 'width', stem: 'pad', value: 1 }));
});
t('fixture sig and hash differ per seed; deterministic; transfer changes the pad', () => {
  const sg = new Set(), hs = new Set(); for (let i = 0; i < 9; i++) { const f = def.createFixture(i); sg.add(f.sig); hs.add(f.hash); assert.strictEqual(f.sig, def.createFixture(i).sig); assert(f.sig.startsWith('phase:' + i + ':')); }
  assert.strictEqual(sg.size, 9); assert.strictEqual(hs.size, 9);
  assert.notStrictEqual(def.createFixture(1).source, def.createFixture(0).source); assert(typeof def.task(def.createFixture(1)) === 'string');
  assert(def.task(def.createFixture(1)).includes(def.createFixture(1).source));
});
// Regression (review A8-R2 M1): pad spread 0.35 leaves the pad outside its window; the kit must not pass it.
const KIT = require('../app/scorelab/labkit.js');
t('regression M1: pad spread 0.35 (seed 0) is not a pass via ScoreLabKit.score and gives a directional widen hint', () => {
  const r = KIT.score(def, def.edit(def.createState(def.createFixture(0)), spread('pad', 0.35)));
  assert.notStrictEqual(r.status, 'passed'); assert.strictEqual(obj(r, 'widen').feedbackCode, 'widen-narrow');
  assert(obj(r, 'widen').points < 0.8 * 35, 'widen ' + obj(r, 'widen').points); assert(/too centred/.test(obj(r, 'widen').feedback));
});
// Regression (review A8-R3 N-sweep): exhaustive single UI edit from the default state of every seed 0-8 (each stem spread and
// polarity at min, max, mid and the grid of 0.05 steps, plus each toggle). No single edit may pass through ScoreLabKit.score.
[0, 1, 2, 3, 4, 5, 6, 7, 8].forEach(seed => t('single-edit sweep: seed ' + seed + ' no single UI edit passes', () => {
  const fx = def.createFixture(seed), base = def.createState(fx), failing = [];
  for (let i = 0; i <= 30; i++) Object.keys(base.stems).forEach(stem => {
    const v = Math.round(i * 5) / 100 * 1.0; // 0.00 to 1.50 in 0.05 steps
    if (v <= 1.5) { const r = KIT.score(def, def.edit(base, spread(stem, v))); if (r.status === 'passed') failing.push(stem + '=' + v); }
  });
  Object.keys(base.stems).forEach(stem => [true, false].forEach(v => { const r = KIT.score(def, def.edit(base, invert(stem, v))); if (r.status === 'passed') failing.push(stem + ' invert ' + v); }));
  assert.deepStrictEqual(failing, []);
}));
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
