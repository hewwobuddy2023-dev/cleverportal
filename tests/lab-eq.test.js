'use strict';
const assert = require('assert'), def = require('../app/scorelab/labs/eq.js');
let pass = 0, fail = 0;
function t(n, f) { try { f(); pass++; } catch (e) { fail++; console.log('FAIL ' + n + '\n  ' + e.message); } }
const total = r => r.objectives.reduce((a, o) => a + o.points, 0), passed = r => total(r) >= def.passMark && !r.criticalFailures.length, obj = (r, id) => r.objectives.find(o => o.id === id);
const apply = (st, acts) => acts.reduce((s, a) => def.edit(s, a), st);
function bell(i, f, g, q) { return [{ type: 'band-type', band: i, value: 'bell' }, { type: 'band-freq', band: i, value: f }, { type: 'band-gain', band: i, value: g }, { type: 'band-q', band: i, value: q }]; }
// find gain (0.5 steps) so ratio objective is full, then trim so level objective is full
function solve(fx, layout) {
  for (let g = 0; g >= -18; g -= 0.5) {
    const acts = layout(g); let st = apply(def.createState(fx), acts);
    if (obj(def.score(st), 'ratio').points !== 40) continue;
    for (let tr = 0; tr <= 12; tr += 0.5) { const s2 = def.edit(st, { type: 'trim', value: tr }); if (obj(def.score(s2), 'peak').points === 20) return s2; }
  } return null;
}
const single = fx => g => bell(0, fx.f0, g, 3), single2 = fx => g => bell(0, fx.f0, g, 6),
  twin = fx => g => bell(0, Math.round(fx.f0 * 0.97), g / 2, 5).concat(bell(1, Math.round(fx.f0 * 1.03), g / 2, 5));
t('metadata', () => { assert.strictEqual(Object.values(def.weights).reduce((a, b) => a + b), 100); assert(/arithmetic/i.test(def.evaluation)); assert.strictEqual(def.lessonId, '40'); });
t('biquad sanity: bell centre gain equals setting; far away ~0', () => {
  const b = { type: 'bell', f: 1000, gain: -6, q: 2 }; assert(Math.abs(def.bandDb(b, 1000) + 6) < 0.05); assert(Math.abs(def.bandDb(b, 60)) < 0.1); assert(Math.abs(def.bandDb(b, 12000)) < 0.5);
  const lp = { type: 'lowpass', f: 1000, gain: 0, q: 0.707 }; assert(def.bandDb(lp, 8000) < -30); assert(Math.abs(def.bandDb(lp, 50)) < 0.1);
});
[0, 1, 2, 3, 5, 8].forEach(seed => {
  const fx = def.createFixture(seed);
  t('seed ' + seed + ' initial (flat) fails ratio only', () => { const r = def.score(def.createState(fx)); assert.strictEqual(obj(r, 'ratio').points, 0); assert.strictEqual(obj(r, 'preserve').points, 40); assert(!passed(r)); });
  [['single bell Q3', single(fx)], ['narrow bell Q6', single2(fx)], ['two bells', twin(fx)]].forEach(([n, lay]) => t('seed ' + seed + ' solution ' + n + ' passes', () => {
    const s = solve(fx, lay); assert(s, 'no solution found'); const r = def.score(s); assert(passed(r), JSON.stringify(r)); assert.strictEqual(total(r), 100);
  }));
});
t('negative: flat curve with makeup/global gain fails', () => {
  const fx = def.createFixture(0); const r = def.score(apply(def.createState(fx), [{ type: 'trim', value: -9 }]));
  assert(!passed(r)); assert.strictEqual(obj(r, 'ratio').points, 0); assert(/flat curve|overall level/.test(obj(r, 'ratio').feedback)); assert.strictEqual(obj(r, 'peak').feedbackCode, 'level-low');
});
t('negative: low-pass shortcut fails preserve and ratio', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), [{ type: 'band-type', band: 0, value: 'lowpass' }, { type: 'band-freq', band: 0, value: 600 }, { type: 'band-q', band: 0, value: 0.7 }]));
  assert(!passed(r)); assert(obj(r, 'preserve').points < 40); assert(/Collateral/.test(obj(r, 'preserve').feedback));
});
t('negative: very broad cut damages body/upper', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), bell(0, fx.f0, -12, 0.3)));
  assert(obj(r, 'preserve').points < 40); assert(!passed(r));
});
t('negative: clipped export is critical', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), [{ type: 'trim', value: 12 }]));
  assert(r.criticalFailures.some(c => c.code === 'export-clip')); assert(!passed(r)); assert.strictEqual(obj(r, 'peak').points, 0);
});
t('partial credit: under-cut gives partial ratio with directional feedback', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), bell(0, fx.f0, -3, 3))), o = obj(r, 'ratio');
  assert(o.points > 0 && o.points < 40); assert(/Cut about/.test(o.feedback)); assert(total(r) > 0 && !passed(r));
});
t('over-cut gives give-back feedback', () => {
  const fx = def.createFixture(0), o = obj(def.score(apply(def.createState(fx), bell(0, fx.f0, -18, 3))), 'ratio'); assert.strictEqual(o.feedbackCode, 'ratio-over'); assert(/Give back/.test(o.feedback));
});
t('wrong centre frequency does not fix ratio', () => {
  const fx = def.createFixture(0), o = obj(def.score(apply(def.createState(fx), bell(0, 2500, -9, 4))), 'ratio'); assert(o.points < 40);
});
t('purity and revision', () => {
  const fx = def.createFixture(0), s = apply(def.createState(fx), bell(0, 440, -8, 3)), snap = JSON.stringify(s); def.score(s); assert.strictEqual(JSON.stringify(s), snap);
  const s2 = def.edit(s, { type: 'trim', value: 1 }); assert.strictEqual(s2.revision, s.revision + 1); assert.strictEqual(JSON.stringify(s), snap);
  assert.deepStrictEqual(def.score(s), def.score(JSON.parse(snap)));
});
t('edit throws on invalid input', () => { const s = def.createState(def.createFixture(0)); assert.throws(() => def.edit(s, { type: 'band-gain', band: 0, value: 40 })); assert.throws(() => def.edit(s, { type: 'band-type', band: 0, value: 'x' })); assert.throws(() => def.edit(s, { type: 'band-q', band: 9, value: 1 })); assert.throws(() => def.edit(s, { type: 'band-freq', band: 0, value: 'abc' })); });
t('fixture sig and hash differ per seed', () => {
  const sg = new Set(), hs = new Set(); for (let i = 0; i < 9; i++) { const f = def.createFixture(i); sg.add(f.sig); hs.add(f.hash); assert.strictEqual(f.sig, def.createFixture(i).sig); }
  assert.strictEqual(sg.size, 9); assert.strictEqual(hs.size, 9); assert(def.createFixture(1).f0 !== def.createFixture(0).f0); assert(typeof def.task(def.createFixture(1)) === 'string');
});
// Regression (review A8-R2 M3): the excess-cut objective needs the bell centre within +-10% of the excess frequency.
const KIT = require('../app/scorelab/labkit.js');
t('regression M3: 374 Hz bell (15% off the 440 Hz excess) is not a pass via ScoreLabKit.score; centre feedback is directional', () => {
  const fx = def.createFixture(0), r = KIT.score(def, apply(def.createState(fx), bell(0, 374, -18, 3))), o = obj(r, 'ratio');
  assert.notStrictEqual(r.status, 'passed'); assert.strictEqual(o.feedbackCode, 'ratio-off-centre');
  assert(o.points > 0 && o.points < 0.8 * 40, 'ratio ' + o.points); assert(/move the centre toward about 440 Hz/.test(o.feedback));
});
t('regression M3: a bell centre 9% off (400 Hz) still solves in full, inside the +-10% tolerance', () => {
  const fx = def.createFixture(0), s = solve(fx, g => bell(0, 400, g, 3));
  assert(s, 'no solution'); assert.strictEqual(obj(def.score(s), 'ratio').points, 40); assert.strictEqual(KIT.score(def, s).status, 'passed');
});
// Regression (review A8-R3 single-edit sweep): from the default state of every seed 0-8, each band's type (every option),
// frequency, gain and Q at min, max and mid, and the output trim at min, max and mid. No single edit may pass via ScoreLabKit.score.
[0, 1, 2, 3, 4, 5, 6, 7, 8].forEach(seed => t('single-edit sweep: seed ' + seed + ' default is not a pass and no single UI edit passes', () => {
  const base = def.createState(def.createFixture(seed)), failing = [];
  assert.notStrictEqual(KIT.score(def, base).status, 'passed');
  const mid3 = (lo, hi) => [lo, hi, (lo + hi) / 2], acts = [];
  base.bands.forEach((b, i) => {
    ['off', 'bell', 'lowpass'].forEach(v => acts.push({ type: 'band-type', band: i, value: v }));
    mid3(20, 20000).forEach(v => acts.push({ type: 'band-freq', band: i, value: v }));
    mid3(-18, 18).forEach(v => acts.push({ type: 'band-gain', band: i, value: v }));
    mid3(0.1, 18).forEach(v => acts.push({ type: 'band-q', band: i, value: v }));
  });
  mid3(-12, 12).forEach(v => acts.push({ type: 'trim', value: v }));
  acts.forEach(a => { const r = KIT.score(def, def.edit(base, a)); if (r.status === 'passed') failing.push(JSON.stringify(a) + ' total ' + r.total); });
  assert.deepStrictEqual(failing, []);
}));
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
