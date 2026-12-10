'use strict';
const assert = require('assert'), def = require('../app/scorelab/labs/dynamics.js');
let pass = 0, fail = 0;
function t(n, f) { try { f(); pass++; } catch (e) { fail++; console.log('FAIL ' + n + '\n  ' + e.message); } }
const total = r => r.objectives.reduce((a, o) => a + o.points, 0), passed = r => total(r) >= def.passMark && !r.criticalFailures.length, obj = (r, id) => r.objectives.find(o => o.id === id);
const apply = (st, acts) => acts.reduce((s, a) => def.edit(s, a), st);
// threshold, ratio, attack, release, makeup
const set = (thr, ratio, attack, release, makeup) => [{ type: 'threshold', value: thr }, { type: 'ratio', value: ratio }, { type: 'attack', value: attack }, { type: 'release', value: release }, { type: 'makeup', value: makeup }];
// every passing (threshold, ratio) pair on a grid, with the best makeup (0.5 dB steps) for that pair
function solutions(fx) {
  const found = [];
  [-18, -20, -24, -30].forEach(thr => [1.6, 1.8, 2, 2.2, 2.4].forEach(ratio => {
    let best = null;
    for (let mk = -12; mk <= 12; mk += 0.5) {
      const s = apply(def.createState(fx), set(thr, ratio, 10, 100, mk)), r = def.score(s, { fixture: fx });
      if (passed(r) && (!best || total(r) > best.tot)) best = { thr, ratio, mk, s, tot: total(r) };
    }
    if (best) found.push(best);
  }));
  return found;
}
t('metadata', () => {
  assert.strictEqual(Object.values(def.weights).reduce((a, b) => a + b), 100); assert(/arithmetic/i.test(def.evaluation)); assert.strictEqual(def.lessonId, '41');
  assert.strictEqual(def.id, 'dynamics'); assert(def.rubricVersion);
});
t('static curve and attack factor sanity', () => {
  const fx = def.createFixture(0), m = def.measure(fx, apply(def.createState(fx), set(-18, 2, 10, 100, 0)));
  assert(Math.abs(m.grPeak - 8) < 1e-9, 'peak reduction should be 16 x (1 - 1/2) = 8 dB'); assert(Math.abs(m.grBody - 3) < 1e-9, 'body reduction should be 6 x 0.5 = 3 dB');
  const slow = def.measure(fx, apply(def.createState(fx), set(-18, 2, 60, 100, 0)));
  assert(slow.grPeak < m.grPeak, 'slow attack lets less of the transient be reduced'); assert(slow.attackFactor < 1);
});
[0, 1, 2, 3, 4, 5, 7].forEach(seed => {
  const fx = def.createFixture(seed);
  t('seed ' + seed + ' initial (flat) fails transient only', () => {
    const r = def.score(def.createState(fx));
    assert.strictEqual(obj(r, 'transient').points, 0); assert.strictEqual(obj(r, 'transient').feedbackCode, 'transient-hot');
    assert(obj(r, 'body').points === 30 && obj(r, 'body').feedbackCode === 'body-ok'); assert(!passed(r));
  });
  t('seed ' + seed + ' at least two distinct solutions pass with weights summing to 100', () => {
    const sols = solutions(fx); const thrs = new Set(sols.map(x => x.thr));
    assert(sols.length >= 2, 'found ' + sols.length + ' solutions'); assert(thrs.size >= 2, 'need two different thresholds');
    sols.forEach(x => { const r = def.score(x.s, { fixture: fx }); assert(total(r) >= 95, 'best makeup should score at least 95: ' + JSON.stringify(r)); assert(!r.criticalFailures.length); });
  });
});
t('solution: threshold -18, ratio 2, makeup 3 (canonical seed 0)', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), set(-18, 2, 10, 100, 3)));
  assert.strictEqual(total(r), 100); assert.strictEqual(obj(r, 'transient').feedbackCode, 'transient-ok');
});
t('solution: threshold -24, ratio 2.2, makeup 6.5 (canonical seed 0)', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), set(-24, 2.2, 10, 100, 6.5)));
  assert(passed(r), JSON.stringify(r));
});
t('partial credit: under-compressed gives partial transient with directional feedback', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), set(-18, 1.1, 10, 100, 0))), o = obj(r, 'transient');
  assert(o.points > 0 && o.points < 40); assert.strictEqual(o.feedbackCode, 'transient-hot'); assert(/Take about 2\.5 dB more off it/.test(o.feedback));
  assert(total(r) > 0 && total(r) < 100 && !passed(r));
});
t('negative: global gain (makeup with no compression) is critical', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), [{ type: 'makeup', value: -4 }]));
  assert(r.criticalFailures.some(c => c.code === 'global-gain')); assert(!passed(r)); assert.strictEqual(obj(r, 'body').points, 0);
  assert.strictEqual(obj(r, 'transient').points, 40);
});
t('negative: brick-wall limiter shortcut is critical', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), set(-40, 20, 0.1, 100, 0)));
  assert(r.criticalFailures.some(c => c.code === 'limiter-extreme')); assert(!passed(r));
});
t('negative: slow attack loses transient credit', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), set(-18, 2, 60, 100, 3))), o = obj(r, 'transient');
  assert(o.points < 40); assert.strictEqual(o.feedbackCode, 'transient-hot'); assert(/attack/i.test(o.feedback)); assert(!passed(r));
});
t('negative: over-compression leaves body low with makeup advice', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), set(-18, 2, 10, 100, 0)));
  assert.strictEqual(obj(r, 'transient').feedbackCode, 'transient-low'); assert.strictEqual(obj(r, 'body').feedbackCode, 'body-low');
  assert(/Raise makeup by about 3 dB/.test(obj(r, 'body').feedback)); assert(!passed(r));
});
t('negative: makeup that pushes the peak above 0 dBFS is critical', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), set(-18, 2, 10, 100, 12)));
  assert(r.criticalFailures.some(c => c.code === 'export-clip')); assert.strictEqual(obj(r, 'margin').points, 0); assert.strictEqual(obj(r, 'margin').feedbackCode, 'margin-clip');
  assert(!passed(r));
});
t('negative: release too fast pumps the body', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), set(-18, 2, 10, 5, 3))), o = obj(r, 'body');
  assert.strictEqual(o.feedbackCode, 'body-low'); assert(o.points < 30); assert(/pumps/.test(o.feedback)); assert(!passed(r));
});
t('negative: release too slow holds the body down', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), set(-18, 2, 10, 1000, 3))), o = obj(r, 'body');
  assert.strictEqual(o.feedbackCode, 'body-low'); assert(/too slow/.test(o.feedback)); assert(o.points < 30);
});
t('negative: peak margin between -1 and 0 dBFS gets half margin credit', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), set(-18, 2, 10, 100, 9.5))), o = obj(r, 'margin');
  assert.strictEqual(o.feedbackCode, 'margin-thin'); assert.strictEqual(o.points, 15); assert(/Lower makeup/.test(o.feedback));
});
t('purity and revision', () => {
  const fx = def.createFixture(0), s = apply(def.createState(fx), set(-18, 2, 10, 100, 3)), snap = JSON.stringify(s);
  def.score(s); assert.strictEqual(JSON.stringify(s), snap);
  const s2 = def.edit(s, { type: 'makeup', value: 1 }); assert.strictEqual(s2.revision, s.revision + 1); assert.strictEqual(JSON.stringify(s), snap);
  assert.deepStrictEqual(def.score(s), def.score(JSON.parse(snap)));
});
t('edit throws on invalid input', () => {
  const s = def.createState(def.createFixture(0));
  assert.throws(() => def.edit(s, { type: 'threshold', value: 5 })); assert.throws(() => def.edit(s, { type: 'ratio', value: 0.5 }));
  assert.throws(() => def.edit(s, { type: 'attack', value: 0 })); assert.throws(() => def.edit(s, { type: 'release', value: 2000 }));
  assert.throws(() => def.edit(s, { type: 'makeup', value: 40 })); assert.throws(() => def.edit(s, { type: 'makeup', value: 'abc' }));
  assert.throws(() => def.edit(s, { type: 'knee', value: 1 }));
});
t('fixture sig and hash differ per seed; deterministic; transfer changes the source', () => {
  const sg = new Set(), hs = new Set(); for (let i = 0; i < 9; i++) { const f = def.createFixture(i); sg.add(f.sig); hs.add(f.hash); assert.strictEqual(f.sig, def.createFixture(i).sig); assert(f.sig.startsWith('dynamics:' + i + ':')); }
  assert.strictEqual(sg.size, 9); assert.strictEqual(hs.size, 9);
  assert.notStrictEqual(def.createFixture(1).source, def.createFixture(0).source); assert(typeof def.task(def.createFixture(1)) === 'string');
  assert(def.task(def.createFixture(1)).includes(def.createFixture(1).source));
});
// Regression (review A8-R3 single-edit sweep): from the default state of every seed 0-8, each control at min, max and mid.
// No single edit may pass through ScoreLabKit.score.
const KIT = require('../app/scorelab/labkit.js');
[0, 1, 2, 3, 4, 5, 6, 7, 8].forEach(seed => t('single-edit sweep: seed ' + seed + ' default is not a pass and no single UI edit passes', () => {
  const base = def.createState(def.createFixture(seed)), failing = [];
  assert.notStrictEqual(KIT.score(def, base).status, 'passed');
  const acts = [];
  [['threshold', -48, 0], ['ratio', 1, 20], ['attack', 0.1, 200], ['release', 5, 1000], ['makeup', -12, 12]].forEach(([k, lo, hi]) =>
    [lo, hi, (lo + hi) / 2].forEach(v => acts.push({ type: k, value: v })));
  acts.forEach(a => { const r = KIT.score(def, def.edit(base, a)); if (r.status === 'passed') failing.push(JSON.stringify(a) + ' total ' + r.total); });
  assert.deepStrictEqual(failing, []);
}));
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
