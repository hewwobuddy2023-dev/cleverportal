#!/usr/bin/env node
'use strict';
// Score Lab arrangement (lesson 36) tests: `node tests/lab-arrangement.test.js`
const path = require('path'), assert = require('assert');
const def = require(path.join(__dirname, '..', 'app', 'scorelab', 'labs', 'arrangement.js'));
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('FAIL  ' + name + '\n      ' + (e.stack || e.message).split('\n').slice(0, 3).join('\n      ')); } }

const EXPL = 'I kept the hook in the lead and varied its register; the breakdown thins the layers before the return.';
// Layout tokens: C = hook carrier lane, P = the other of lead/harmony, plus drums/bass/fx. marker: S/V + kind.
function build(seed, layout, opts) {
  opts = opts || {};
  let f = def.createFixture(seed), s = def.createState(f);
  const P = f.carrier === 'lead' ? 'harmony' : 'lead';
  const map = { C: f.carrier, P: P };
  layout.forEach((row, i) => {
    row.lanes.forEach(l => { s = def.edit(s, { type: 'toggle', section: i, lane: map[l] || l }); });
    if (row.m === 'S') s = def.edit(s, { type: 'marker', section: i, value: 'statement' });
    if (row.m === 'V') { s = def.edit(s, { type: 'marker', section: i, value: 'variation' }); s = def.edit(s, { type: 'kind', section: i, value: row.k }); }
    if (row.sep) s = def.edit(s, { type: 'sep', section: i, value: row.sep });
  });
  if (opts.explain !== false) { s = def.edit(s, { type: 'explain', text: EXPL }); s = def.edit(s, { type: 'listened', value: true }); }
  return { f, s };
}
const A = [
  { lanes: ['C', 'P'], m: 'S' },
  { lanes: ['C', 'drums', 'bass', 'P'], m: 'S', sep: 'register' },
  { lanes: ['C', 'P', 'drums', 'bass', 'fx'], m: 'V', k: 'register', sep: 'register' },
  { lanes: ['P'] },
  { lanes: ['C', 'P', 'drums', 'bass', 'fx'], m: 'S', sep: 'register' },
  { lanes: ['C', 'drums', 'P'], m: 'V', k: 'density', sep: 'register' },
  { lanes: ['C', 'P', 'drums', 'bass', 'fx'], m: 'S', sep: 'register' },
  { lanes: ['C', 'P'] }
];
const B = [
  { lanes: ['C'], m: 'S' },
  { lanes: ['C', 'P'], m: 'V', k: 'rest' },
  { lanes: ['C', 'P', 'drums'], m: 'S' },
  { lanes: ['fx'] },
  { lanes: ['C', 'P', 'drums', 'bass', 'fx'], m: 'S', sep: 'rhythm' },
  { lanes: ['C', 'drums'], m: 'V', k: 'density' },
  { lanes: ['C', 'P', 'drums', 'bass', 'fx'], m: 'V', k: 'order', sep: 'register' },
  { lanes: ['C', 'P'], m: 'S' }
];
const total = r => r.objectives.reduce((a, o) => a + o.points, 0);
const pts = (r, id) => r.objectives.find(o => o.id === id).points;

console.log('# arrangement lab');
t('def shape and weights sum to 100', () => {
  assert.strictEqual(def.id, 'arrangement'); assert.strictEqual(def.lessonId, '36'); assert.strictEqual(def.passMark, 80);
  assert.strictEqual(Object.values(def.weights).reduce((a, b) => a + b, 0), 100);
  assert.deepStrictEqual(def.weights, { motif: 30, variation: 30, constraints: 20, explanation: 20 });
  Object.keys(def.weights).forEach(k => assert.ok(def.labels[k]));
  assert.ok(/manual/i.test(def.labels.explanation) && /self-reported/i.test(def.labels.explanation));
});
t('fixtures: deterministic, sig differs per seed, transfer seeds differ in tempo/key/carrier', () => {
  const sigs = new Set();
  for (let s = 0; s < 6; s++) { const a = def.createFixture(s), b = def.createFixture(s); assert.deepStrictEqual(a, b); assert.ok(a.sig.startsWith('arrangement:' + s + ':' + a.hash)); sigs.add(a.sig); assert.ok(def.task(a).length > 40); }
  assert.strictEqual(sigs.size, 6);
  const a = def.createFixture(0), b = def.createFixture(1);
  assert.notStrictEqual(a.tempo, b.tempo); assert.notStrictEqual(a.key, b.key); assert.notStrictEqual(a.carrier, b.carrier);
  assert.strictEqual(def.createFixture(2).requireContrast, false);
});
[0, 1, 2, 3, 4, 5].forEach(seed => {
  t('seed ' + seed + ': two distinct valid arrangements pass with 100 and no critical failures', () => {
    [A, B].forEach(L => { const { s } = build(seed, L); const r = def.score(s); assert.strictEqual(total(r), 100, JSON.stringify(r.objectives.map(o => [o.id, o.points, o.feedback]))); assert.deepStrictEqual(r.criticalFailures, []); });
  });
});
t('empty state scores low, never passes, gives direction', () => {
  const s = def.createState(def.createFixture(0)); const r = def.score(s);
  assert.strictEqual(pts(r, 'motif'), 0); assert.strictEqual(pts(r, 'variation'), 0); assert.strictEqual(pts(r, 'explanation'), 0);
  assert.ok(/empty section/i.test(r.objectives[2].feedback)); assert.ok(total(r) < 80);
  assert.ok(/introduce|first 3 sections/i.test(r.objectives[0].feedback));
});
t('negative: unchanged repetition fails contrast when required but not when brief does not demand it', () => {
  const row = { lanes: ['C', 'drums', 'P'], m: 'S' };
  const L = Array.from({ length: 8 }, () => row);
  let { s } = build(0, L); let r = def.score(s);
  assert.strictEqual(r.objectives[1].feedbackCode, 'VAR_UNCHANGED'); assert.strictEqual(pts(r, 'variation'), 0); assert.ok(/same layers/.test(r.objectives[1].feedback));
  assert.strictEqual(pts(r, 'motif'), 15, 'never leaves so never returns');
  // seed 2 does not require contrast; variation with kind still earns credit, unchanged layers are fine
  const L2 = L.map((x, i) => i === 4 ? { lanes: x.lanes, m: 'V', k: 'register' } : x);
  ({ s } = build(2, L2)); r = def.score(s); assert.strictEqual(pts(r, 'variation'), 30);
  const same = L2.map(x => ({ lanes: x.lanes, m: x.m, k: x.k })); ({ s } = build(0, same)); assert.strictEqual(pts(def.score(s), 'variation'), 20, 'seed 0 requires contrast');
});
t('negative: lead/bass collisions unresolved cost points, partial credit proportional', () => {
  const { s } = build(0, A.map(x => ({ lanes: x.lanes, m: x.m, k: x.k })));
  let r = def.score(s); assert.strictEqual(pts(r, 'constraints'), 10); assert.strictEqual(r.objectives[2].feedbackCode, 'COLLISION');
  assert.ok(/lead and bass play together in section 2/i.test(r.objectives[2].feedback));
  const half = build(0, A.map((x, i) => ({ lanes: x.lanes, m: x.m, k: x.k, sep: i < 4 ? x.sep : '' }))).s; // sections 2,3 resolved, 5,7 not
  assert.strictEqual(pts(def.score(half), 'constraints'), 15);
});
t('negative: carrier carrying collision does not apply when lead is off (harmony carrier, no lead/bass overlap)', () => {
  const L = A.map(x => ({ lanes: x.lanes.filter(l => l !== 'P').concat(x.lanes.length === 1 ? ['fx'] : []), m: x.m, k: x.k }));
  const { s } = build(1, L); assert.strictEqual(pts(def.score(s), 'constraints'), 20);
});
t('negative: motif never returns, or marker sits on a muted carrier lane', () => {
  let L = A.map(x => Object.assign({}, x)); L[4] = { lanes: L[4].lanes, m: 'V', k: 'rest', sep: 'register' }; L[6] = { lanes: L[6].lanes, m: 'V', k: 'rest', sep: 'register' };
  let r = def.score(build(0, L).s); assert.strictEqual(pts(r, 'motif'), 15); assert.strictEqual(r.objectives[0].feedbackCode, 'MOTIF_NO_RETURN'); assert.ok(/never returns/.test(r.objectives[0].feedback));
  L = A.map(x => Object.assign({}, x)); L[0] = { lanes: ['P'], m: 'S' }; L[1] = { lanes: ['P', 'drums'], m: 'S' };
  r = def.score(build(0, L).s); assert.strictEqual(r.objectives[0].feedbackCode, 'MOTIF_NO_INTRO'); assert.strictEqual(pts(r, 'motif'), 0); assert.ok(/lane is off/.test(r.objectives[0].feedback));
  L = A.map(x => Object.assign({}, x)); L[0] = { lanes: ['drums'] }; L[1] = { lanes: ['drums', 'P'] }; L[2] = { lanes: L[2].lanes, m: 'S', sep: 'register' };
  r = def.score(build(0, L).s); assert.strictEqual(pts(r, 'motif'), 30, 'introduction in section 3 is still within the window');
});
t('partial credit: variation without kind, inconsistent density, tall opening', () => {
  let L = A.map(x => Object.assign({}, x)); L[2] = { lanes: L[2].lanes, m: 'V', k: '', sep: 'register' }; L[5] = { lanes: L[5].lanes, m: 'S' };
  let r = def.score(build(0, L).s); assert.strictEqual(r.objectives[1].feedbackCode, 'VAR_NO_KIND'); assert.strictEqual(pts(r, 'variation'), 0);
  L = A.map(x => Object.assign({}, x)); L[5] = { lanes: ['C', 'P', 'drums', 'bass', 'fx'], m: 'V', k: 'density', sep: 'register' };
  r = def.score(build(0, L).s); assert.ok(/reduced density/.test(r.objectives[1].feedback)); assert.strictEqual(r.objectives[1].feedbackCode, 'VAR_INCONSISTENT');
  L = A.map(x => Object.assign({}, x)); L[0] = { lanes: ['C', 'P', 'drums', 'bass', 'fx'], m: 'S', sep: 'register' };
  r = def.score(build(0, L).s); assert.strictEqual(pts(r, 'constraints'), 15); assert.ok(/opening has 5 lanes/.test(r.objectives[2].feedback));
  assert.ok(total(r) >= 80 && total(r) < 100);
});
t('manual objective: needs >=40 chars AND checkbox, labelled manual, cannot alone pass', () => {
  let { s } = build(0, A, { explain: false });
  const base = def.score(s); assert.strictEqual(total(base), 80); assert.strictEqual(pts(base, 'explanation'), 0);
  assert.ok(base.objectives[3].manual === true && /manual/i.test(base.objectives[3].feedback) && /self-reported/i.test(base.objectives[3].feedback));
  assert.ok(base.objectives[3].points < base.objectives[3].max / 2, 'kit 50% rule blocks pass');
  let s2 = def.edit(s, { type: 'explain', text: 'short text only' }); s2 = def.edit(s2, { type: 'listened', value: true });
  assert.strictEqual(pts(def.score(s2), 'explanation'), 0); assert.ok(/15 so far/.test(def.score(s2).objectives[3].feedback));
  let s3 = def.edit(s, { type: 'explain', text: EXPL }); assert.strictEqual(pts(def.score(s3), 'explanation'), 0); assert.ok(/tick the box/.test(def.score(s3).objectives[3].feedback));
  s3 = def.edit(s3, { type: 'listened', value: true }); assert.strictEqual(pts(def.score(s3), 'explanation'), 20);
  const only = def.edit(def.edit(def.createState(def.createFixture(0)), { type: 'explain', text: EXPL }), { type: 'listened', value: true });
  assert.strictEqual(pts(def.score(only), 'explanation'), 20); assert.ok(total(def.score(only)) < 80, 'manual objective alone cannot pass');
});
t('purity: score does not mutate, is repeatable; edit does not mutate input and bumps revision', () => {
  const { s } = build(0, B); const snap = JSON.stringify(s);
  const r1 = def.score(s), r2 = def.score(s); assert.deepStrictEqual(r1, r2); assert.strictEqual(JSON.stringify(s), snap);
  const e = def.edit(s, { type: 'toggle', section: 0, lane: 'fx' }); assert.strictEqual(JSON.stringify(s), snap); assert.strictEqual(e.revision, s.revision + 1);
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(e)));
});
t('edit throws on invalid input', () => {
  const s = def.createState(def.createFixture(0));
  [{ type: 'toggle', section: 8, lane: 'bass' }, { type: 'toggle', section: 0, lane: 'tuba' }, { type: 'marker', section: 0, value: 'x' }, { type: 'kind', section: 0, value: 'x' }, { type: 'sep', section: 0, value: 'x' }, { type: 'explain', text: 5 }, { type: 'nope' }, null]
    .forEach(a => assert.throws(() => def.edit(s, a)));
});
t('unscorable on damaged state (never zero)', () => {
  const r = def.score({ revision: 1 }); assert.strictEqual(r.status, 'unscorable'); assert.ok(r.reason);
  const s = def.createState(def.createFixture(0)); s.sections.pop(); assert.strictEqual(def.score(s).status, 'unscorable');
});
t('objective records carry observed/expected/feedbackCode/feedback', () => {
  const r = def.score(build(0, A).s);
  r.objectives.forEach(o => { assert.ok(o.id && o.max > 0 && 'observed' in o && 'expected' in o && o.feedbackCode && o.feedback); });
  assert.deepStrictEqual(r.objectives.map(o => o.id), ['motif', 'variation', 'constraints', 'explanation']);
});
t('controls: labelled keyboard-operable buttons, dispatches actions, no fixed widths', () => {
  function El(tag) { this.tag = tag; this.attrs = {}; this.children = []; this.listeners = {}; this.textContent = ''; this.value = ''; this.checked = false; }
  El.prototype.setAttribute = function (k, v) { this.attrs[k] = String(v); };
  El.prototype.appendChild = function (c) { this.children.push(c); return c; };
  El.prototype.addEventListener = function (e, f) { this.listeners[e] = f; };
  const doc = { createElement: tag => new El(tag) };
  const el = new El('div'); el.ownerDocument = doc;
  const acts = []; const s = def.createState(def.createFixture(0));
  def.controls(el, s, { dispatch: a => acts.push(a) });
  const all = []; (function w(n) { all.push(n); n.children.forEach(w); })(el);
  const buttons = all.filter(n => n.tag === 'button');
  assert.strictEqual(buttons.length, 8 * (5 + 3));
  buttons.forEach(b => { assert.ok(b.attrs['aria-label']); assert.strictEqual(b.attrs.type, 'button'); });
  assert.ok(all.some(n => n.tag === 'textarea') && all.some(n => n.attrs.type === 'checkbox'));
  assert.ok(all.filter(n => n.attrs.style).every(n => !/width:\s*\d+px/.test(n.attrs.style)));
  buttons[0].listeners.click(); assert.deepStrictEqual(acts[0], { type: 'toggle', section: 0, lane: 'drums' });
  buttons[5 * 8].listeners.click(); assert.deepStrictEqual(acts[1], { type: 'marker', section: 0, value: 'statement' });
});
// Regression (review A8-R2 M2): empty sections, undeclared collisions and declared-but-unused separations.
const KIT = require('../app/scorelab/labkit.js');
t('regression M2: structure-only pass with five empty sections and filler text does not pass via ScoreLabKit.score', () => {
  const L = [{ lanes: ['C'], m: 'S' }, { lanes: [] }, { lanes: ['C'], m: 'S' }, { lanes: [] }, { lanes: ['C'], m: 'V', k: 'register' }, { lanes: [] }, { lanes: [] }, { lanes: [] }];
  let { s } = build(0, L, { explain: false });
  s = def.edit(s, { type: 'explain', text: 'x'.repeat(40) }); s = def.edit(s, { type: 'listened', value: true });
  const r = KIT.score(def, s);
  assert.notStrictEqual(r.status, 'passed'); assert.strictEqual(r.criticalFailures.filter(c => c.code === 'EMPTY_SECTION').length, 5);
  assert.ok(pts(r, 'constraints') <= 10, 'constraints ' + pts(r, 'constraints'));
});
t('regression M2: lead and bass overlapping with no declared separation is a critical failure via ScoreLabKit.score', () => {
  const { s } = build(0, A.map(x => ({ lanes: x.lanes, m: x.m, k: x.k })));
  const r = KIT.score(def, s);
  assert.notStrictEqual(r.status, 'passed'); assert.ok(r.criticalFailures.some(c => c.code === 'COLLISION_UNSEPARATED'));
});
t('regression M2: a declared separation where lead and bass do not overlap is not a failure and earns nothing extra', () => {
  const { s } = build(0, A.map((x, i) => (i === 3 ? { lanes: x.lanes, sep: 'rhythm' } : { lanes: x.lanes, m: x.m, k: x.k, sep: x.sep })));
  const r = KIT.score(def, s);
  assert.deepStrictEqual(r.criticalFailures, []); assert.strictEqual(pts(r, 'constraints'), 20);
});
// T-25: the explanation is a manual-evidence entry with a self-reported flag; the receipt marks it self-reported.
t('T-25: explanation stored as a manual-evidence entry with selfReported flag (counted only when complete)', () => {
  const { s } = build(0, A, { explain: false });
  const empty = def.score(s); assert.strictEqual(empty.manualEvidence.length, 1);
  const e0 = empty.manualEvidence[0]; assert.strictEqual(e0.objective, 'explanation'); assert.strictEqual(e0.kind, 'manual-evidence'); assert.strictEqual(e0.selfReported, true); assert.strictEqual(e0.counted, false); assert.strictEqual(e0.text, '');
  const full = def.edit(def.edit(s, { type: 'explain', text: EXPL }), { type: 'listened', value: true }); const e1 = def.score(full).manualEvidence[0];
  assert.strictEqual(e1.counted, true); assert.strictEqual(e1.text, EXPL); assert.strictEqual(e1.chars, EXPL.length); assert.strictEqual(e1.listened, true);
  const text = def.score(def.edit(s, { type: 'explain', text: 'short text only' })).manualEvidence[0]; assert.strictEqual(text.counted, false); assert.strictEqual(text.text, 'short text only');
});
t('T-25: kit keeps the manual flag on the objective; receipt marks it self-reported; other checks unchanged', () => {
  const { s } = build(0, A, {});
  const res = KIT.score(def, s, { attemptId: 'x' });
  assert.strictEqual(res.objectives[3].manual, true); assert.ok(!res.objectives[0].manual); assert.strictEqual(res.manualEvidence[0].selfReported, true);
  const rec = KIT.makeReceipt(def, res, '2026-01-01T00:00:00Z');
  assert.strictEqual(rec.checks[3].selfReported, true); assert.ok(!('selfReported' in rec.checks[0]));
  assert.strictEqual(rec.manualEvidence[0].objective, 'explanation'); assert.strictEqual(rec.manualEvidence[0].selfReported, true);
  assert.deepStrictEqual(Object.keys(rec.checks[0]).sort(), ['feedbackCode', 'max', 'name', 'ok', 'points']);
});
// Regression (review A8-R3 single-edit sweep): from the default state of every seed 0-8, each lane toggle, marker, variation kind,
// separation of each section, and the explanation (empty, 40 characters, a stated sentence) and listened flag.
// No single edit may pass via ScoreLabKit.score.
[0, 1, 2, 3, 4, 5, 6, 7, 8].forEach(seed => t('single-edit sweep: seed ' + seed + ' default is not a pass and no single UI edit passes', () => {
  const base = def.createState(def.createFixture(seed)), failing = [], acts = [];
  assert.notStrictEqual(KIT.score(def, base).status, 'passed');
  for (let i = 0; i < base.sections.length; i++) {
    ['drums', 'bass', 'harmony', 'lead', 'fx'].forEach(lane => acts.push({ type: 'toggle', section: i, lane }));
    ['', 'statement', 'variation'].forEach(value => acts.push({ type: 'marker', section: i, value }));
    ['', 'register', 'rest', 'density', 'order'].forEach(value => acts.push({ type: 'kind', section: i, value }));
    ['', 'register', 'rhythm'].forEach(value => acts.push({ type: 'sep', section: i, value }));
  }
  ['', 'x'.repeat(40), 'A motif enters in bar 3 and returns after a quiet bar, with a register change.'].forEach(text => acts.push({ type: 'explain', text }));
  [true, false].forEach(value => acts.push({ type: 'listened', value }));
  acts.forEach(a => { const r = KIT.score(def, def.edit(base, a)); if (r.status === 'passed') failing.push(JSON.stringify(a) + ' total ' + r.total); });
  assert.deepStrictEqual(failing, []);
}));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
