'use strict';
const assert = require('assert'), def = require('../app/scorelab/labs/mix.js');
let pass = 0, fail = 0;
function t(n, f) { try { f(); pass++; } catch (e) { fail++; console.log('FAIL ' + n + '\n  ' + e.message); } }
const total = r => r.objectives.reduce((a, o) => a + o.points, 0);
const passed = r => total(r) >= def.passMark && !r.criticalFailures.length;
const obj = (r, id) => r.objectives.find(o => o.id === id);
function apply(st, acts) { return acts.reduce((s, a) => def.edit(s, a), st); }
// programmatic solver; mode 'trim' or 'master'
function solve(fx, mode) {
  const rel = {}; rel[fx.reference] = 0;
  Object.keys(fx.balance).forEach(s => rel[s] = (fx.balance[s][0] + fx.balance[s][1]) / 2);
  const S = Object.keys(rel).reduce((a, s) => a + Math.pow(10, rel[s] / 20), 0);
  const mid = (fx.peakRange[0] + fx.peakRange[1]) / 2, K = mid - 20 * Math.log10(S);
  const acts = [{ type: 'route', stem: fx.isolate, insert: fx.free[0] }];
  fx.stems.forEach(s => { let trim = K + rel[s] - fx.src[s]; if (mode === 'master') trim -= 6; acts.push({ type: 'trim', stem: s, value: Math.round(trim * 2) / 2 }); });
  if (mode === 'master') acts.push({ type: 'master', value: 6 });
  return acts;
}
t('metadata', () => { assert.strictEqual(Object.values(def.weights).reduce((a, b) => a + b), 100); assert.deepStrictEqual(def.weights, { isolate: 35, preserve: 25, balance: 25, headroom: 15 }); assert(/arithmetic|deterministic/i.test(def.evaluation)); assert.strictEqual(def.lessonId, '39'); });
[0, 1, 2, 3, 4, 7].forEach(seed => {
  const fx = def.createFixture(seed);
  t('seed ' + seed + ' initial fails with upstream clip', () => { const r = def.score(def.createState(fx)); assert(!passed(r)); assert(r.criticalFailures.some(c => c.code === 'upstream-clip')); assert(fx.free.length >= 2); });
  ['trim', 'master'].forEach(mode => t('seed ' + seed + ' solution ' + mode + ' passes', () => {
    const r = def.score(apply(def.createState(fx), solve(fx, mode))); assert(passed(r), JSON.stringify(r)); assert.strictEqual(total(r), 100);
  }));
  t('seed ' + seed + ' alternate free insert passes', () => {
    const a = solve(fx, 'trim'); a[0].insert = fx.free[1]; assert(passed(def.score(apply(def.createState(fx), a))));
  });
});
t('negative: master-only gain fails', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), [{ type: 'master', value: -12 }]));
  assert(!passed(r)); assert(r.criticalFailures.some(c => c.code === 'upstream-clip')); assert.strictEqual(obj(r, 'isolate').points, 0);
  // a master-only fix must not earn isolation credit even when every other objective is satisfied
  const acts = solve(fx, 'master').filter(a => a.type !== 'route'); const r2 = def.score(apply(def.createState(fx), acts));
  assert.strictEqual(obj(r2, 'isolate').points, 0); assert(!passed(r2));
});
t('negative: monitor-only attenuation does not change score', () => {
  const fx = def.createFixture(0), a = def.score(def.createState(fx)), b = def.score(apply(def.createState(fx), [{ type: 'monitor', value: -30 }]));
  assert.deepStrictEqual(a.objectives.map(o => o.points), b.objectives.map(o => o.points)); assert(!passed(b));
  assert(/monitor/i.test(obj(b, 'headroom').feedback));
});
t('negative: clipping upstream hidden by later attenuation is critical', () => {
  const fx = def.createFixture(0), acts = solve(fx, 'trim').map(a => a.stem === 'keys' ? { type: 'trim', stem: 'keys', value: 12 } : a);
  acts.push({ type: 'insertGain', insert: fx.route.keys, value: -36 }); const r = def.score(apply(def.createState(fx), acts));
  assert(r.criticalFailures.some(c => c.code === 'upstream-clip')); assert(!passed(r));
});
t('negative: muting the problem stem is missing signal', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), [{ type: 'mute', stem: 'bass', value: true }]));
  assert(r.criticalFailures.some(c => c.code === 'missing-signal'));
});
t('partial credit and directional feedback', () => {
  const fx = def.createFixture(0), acts = solve(fx, 'trim').filter(a => a.type !== 'trim' || a.stem !== 'bass'); // bass trim left at 0 (too loud)
  const r = def.score(apply(def.createState(fx), acts)), tot = total(r);
  assert(tot > 0 && tot < 100); assert(!passed(r)); assert.strictEqual(obj(r, 'isolate').points, 35);
  const b = obj(r, 'balance'); assert(b.points > 0 && b.points < b.max); assert(/bass.*too loud/.test(b.feedback));
});
t('moving a different stem loses preserve credit', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), [{ type: 'route', stem: 'keys', insert: fx.free[0] }]));
  assert(obj(r, 'preserve').points < 20); assert(/keys/.test(obj(r, 'preserve').feedback));
});
t('purity: score and createState do not mutate; edit returns new state with revision bump', () => {
  const fx = def.createFixture(0), s = apply(def.createState(fx), solve(fx, 'trim')), snap = JSON.stringify(s);
  def.score(s); assert.strictEqual(JSON.stringify(s), snap);
  const s2 = def.edit(s, { type: 'master', value: -1 }); assert.strictEqual(s2.revision, s.revision + 1); assert.strictEqual(JSON.stringify(s), snap);
  assert.strictEqual(JSON.stringify(def.score(s)), JSON.stringify(def.score(JSON.parse(snap))));
});
t('edit throws on invalid input', () => { const s = def.createState(def.createFixture(0)); assert.throws(() => def.edit(s, { type: 'trim', stem: 'bass', value: 99 })); assert.throws(() => def.edit(s, { type: 'trim', stem: 'nope', value: 0 })); assert.throws(() => def.edit(s, { type: 'x' })); });
t('fixture sig and hash differ per seed; deterministic', () => {
  const sigs = new Set(), hashes = new Set(); for (let i = 0; i < 8; i++) { const f = def.createFixture(i); sigs.add(f.sig); hashes.add(f.hash); assert.strictEqual(f.sig, def.createFixture(i).sig); assert(f.sig.startsWith('mix:' + i + ':')); }
  assert.strictEqual(sigs.size, 8); assert.strictEqual(hashes.size, 8);
  assert(typeof def.task(def.createFixture(1)) === 'string');
});
// Regression (review A8-R3 single-edit sweep): from the default state of every seed 0-8, each stem trim, mute and insert route,
// each insert gain, master and monitor at min, max and mid. No single edit may pass through ScoreLabKit.score.
const KIT = require('../app/scorelab/labkit.js');
const mid3 = (lo, hi) => [lo, hi, (lo + hi) / 2];
[0, 1, 2, 3, 4, 5, 6, 7, 8].forEach(seed => t('single-edit sweep: seed ' + seed + ' default is not a pass and no single UI edit passes', () => {
  const f = def.createFixture(seed), base = def.createState(f), failing = [];
  assert.notStrictEqual(KIT.score(def, base).status, 'passed');
  const acts = [];
  Object.keys(base.tracks).forEach(k => {
    mid3(-36, 12).forEach(v => acts.push({ type: 'trim', stem: k, value: v }));
    [true, false].forEach(v => acts.push({ type: 'mute', stem: k, value: v }));
    f.inserts.forEach(i => acts.push({ type: 'route', stem: k, insert: i }));
  });
  f.inserts.forEach(i => mid3(-36, 6).forEach(v => acts.push({ type: 'insertGain', insert: i, value: v })));
  mid3(-36, 6).forEach(v => acts.push({ type: 'master', value: v }));
  mid3(-60, 0).forEach(v => acts.push({ type: 'monitor', value: v }));
  acts.forEach(a => { const r = KIT.score(def, def.edit(base, a)); if (r.status === 'passed') failing.push(JSON.stringify(a) + ' total ' + r.total); });
  assert.deepStrictEqual(failing, []);
}));
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
