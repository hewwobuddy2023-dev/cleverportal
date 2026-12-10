#!/usr/bin/env node
'use strict';
// Score Lab definition test: Piano roll (lesson 10). `node tests/lab-roll.test.js`
const path = require('path'), assert = require('assert');
const def = require(path.join(__dirname, '..', 'app', 'scorelab', 'labs', 'roll.js'));
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('FAIL  ' + name + '\n      ' + (e.stack || e.message).split('\n').slice(0, 3).join('\n      ')); } }
const total = r => r.objectives.reduce((a, o) => a + o.points, 0);
const pts = (r, id) => r.objectives.find(o => o.id === id).points;
const sc = (fx, notes) => { let s = def.createState(fx); s = def.edit(s, { type: 'set', notes }); return def.score(s, { fixture: fx }); };
const up = (pc, lo) => { let p = lo; while (p % 12 !== pc) p++; return p; };
// solution A: root-position whole-bar chords, whole-bar root bass
function solA(fx) { const n = []; fx.chords.forEach((c, b) => { const base = b * 16; let prev = 55; c.pcs.slice().sort((x, y) => ((x - c.rootPc + 12) % 12) - ((y - c.rootPc + 12) % 12)).forEach(pc => { prev = up(pc, prev); n.push({ step: base, pitch: prev, len: 16 }); prev++; }); n.push({ step: base, pitch: up(c.rootPc, 28), len: 16 }); }); return n; }
// solution B: inverted voicing (root on top), rhythmic stabs on beats 1 and 3, bass root + fifth
function solB(fx) { const n = []; fx.chords.forEach((c, b) => { const base = b * 16, order = c.pcs.slice().sort((x, y) => ((x - c.rootPc + 12) % 12) - ((y - c.rootPc + 12) % 12)); const inv = [order[1], order[2], order[0]]; let prev = 60; inv.forEach(pc => { prev = up(pc, prev); [0, 8].forEach(o => n.push({ step: base + o, pitch: prev, len: 4 })); prev++; }); n.push({ step: base, pitch: up(c.rootPc, 30), len: 8 }); n.push({ step: base + 8, pitch: up((c.rootPc + 7) % 12, 30), len: 4 }); }); return n; }
const fx0 = def.createFixture(0);

t('weights sum to 100 and cover labels', () => { assert.strictEqual(Object.values(def.weights).reduce((a, b) => a + b, 0), 100); assert.deepStrictEqual(Object.keys(def.weights), Object.keys(def.labels)); assert.strictEqual(def.lessonId, '10'); assert.strictEqual(def.id, 'roll'); });
t('seed 0 is C# minor, 96 BPM, i-VII-VI-VII', () => { assert.strictEqual(fx0.bpm, 96); assert.deepStrictEqual(fx0.chords.map(c => c.pcs), [[1, 4, 8], [3, 6, 11], [1, 4, 9], [3, 6, 11]]); assert.ok(/C# natural minor/.test(fx0.key)); assert.ok(def.task(fx0).length > 40); });
for (let seed = 0; seed < 6; seed++) {
  const fx = def.createFixture(seed);
  t('seed ' + seed + ': valid solution A (full bar chords) scores 100', () => { const r = sc(fx, solA(fx)); assert.strictEqual(total(r), 100, JSON.stringify(r.objectives.map(o => o.feedback))); assert.deepStrictEqual(r.criticalFailures, []); });
  t('seed ' + seed + ': valid solution B (inverted stabs, bass root+fifth) scores 100', () => { const r = sc(fx, solB(fx)); assert.strictEqual(total(r), 100, JSON.stringify(r.objectives.map(o => o.feedback))); });
}
t('fixture sig and hash differ per seed; fixture is deterministic', () => { const sigs = new Set(); for (let s = 0; s < 8; s++) { const f = def.createFixture(s); assert.ok(f.sig.startsWith('roll:' + s + ':')); assert.strictEqual(def.createFixture(s).sig, f.sig); sigs.add(f.sig); } assert.strictEqual(sigs.size, 8); assert.notStrictEqual(def.createFixture(1).bpm + def.createFixture(1).key, fx0.bpm + fx0.key); });
t('partial credit: chords and onsets right, bass wrong root => 70 with bass direction', () => {
  const n = solA(fx0).map(x => x.pitch < 55 ? { ...x, pitch: x.pitch + 3 } : x); // bass shifted up a minor third
  const r = sc(fx0, n); assert.strictEqual(pts(r, 'chord'), 40); assert.strictEqual(pts(r, 'rhythm'), 30); assert.strictEqual(pts(r, 'bass'), 0); assert.strictEqual(total(r), 70);
  const f = r.objectives.find(o => o.id === 'bass').feedback; assert.ok(/chord root is/.test(f) && /lowest note on beat 1/.test(f)); assert.ok(!/wrong chord/i.test(f)); });
t('negative: octave-only doubling (root copied up high, no bass register) loses bass points, keeps chord', () => {
  const n = solA(fx0).filter(x => x.pitch >= 55); fx0.chords.forEach((c, b) => n.push({ step: b * 16, pitch: up(c.rootPc, 55) + 12 > 83 ? up(c.rootPc, 55) : up(c.rootPc, 55) + 12, len: 16 }));
  const r = sc(fx0, n); assert.strictEqual(pts(r, 'chord'), 40); assert.ok(pts(r, 'bass') <= 15 && pts(r, 'bass') > 0, 'bass ' + pts(r, 'bass')); assert.ok(/not an independent bass/.test(r.objectives[2].feedback)); });
t('negative: wrong root in chord (third missing, fourth note foreign) loses chord points', () => {
  const n = solA(fx0).map(x => (x.step === 0 && x.pitch >= 55 && x.pitch % 12 === 4) ? { ...x, pitch: x.pitch + 1 } : x); const r = sc(fx0, n); assert.ok(pts(r, 'chord') < 40); assert.ok(/add E/.test(r.objectives[0].feedback) && /remove F/.test(r.objectives[0].feedback)); assert.strictEqual(pts(r, 'bass'), 30); });
t('negative: off-grid hit and late chord lose rhythm points only', () => {
  const n = solA(fx0).map(x => (x.step === 16 ? { ...x, step: 17, len: 15 } : x)); const r = sc(fx0, n); assert.ok(pts(r, 'rhythm') < 30); assert.ok(/off the 8th-note grid/.test(r.objectives[1].feedback) && /1 step late/.test(r.objectives[1].feedback)); assert.strictEqual(pts(r, 'chord'), 40); });
t('negative: note ringing across the barline is flagged', () => { const n = solA(fx0).map(x => (x.step === 0 && x.pitch >= 55 ? { ...x, len: 20 } : x)); const r = sc(fx0, n); assert.ok(pts(r, 'rhythm') < 30); assert.ok(/rings into the next bar/.test(r.objectives[1].feedback)); });
t('negative: missing event (empty bar 3) loses points on all objectives and says so', () => { const n = solA(fx0).filter(x => Math.floor(x.step / 16) !== 2); const r = sc(fx0, n); assert.strictEqual(total(r), 75); assert.ok(/Bar 3 has no chord notes/.test(r.objectives[0].feedback)); });
t('empty roll scores 0 (scorable) and corrupt state is unscorable, never zero', () => { assert.strictEqual(total(def.score(def.createState(fx0))), 0); const u = def.score({ notes: 'x' }); assert.strictEqual(u.status, 'unscorable'); assert.ok(u.reason); });
t('score() is pure: does not mutate state and repeats exactly', () => { let s = def.edit(def.createState(fx0), { type: 'set', notes: solB(fx0) }); const snap = JSON.stringify(s); const a = def.score(s, { fixture: fx0 }), b = def.score(s, { fixture: fx0 }); assert.strictEqual(JSON.stringify(s), snap); assert.deepStrictEqual(a, b); });
t('edit bumps revision, never mutates input, validates', () => {
  const s0 = def.createState(fx0), s1 = def.edit(s0, { type: 'add', step: 0, pitch: 60, len: 4 }); assert.strictEqual(s0.revision, 0); assert.strictEqual(s1.revision, 1); assert.strictEqual(s0.notes.length, 0);
  const s2 = def.edit(s1, { type: 'toggle', step: 0, pitch: 60, len: 4 }); assert.strictEqual(s2.notes.length, 0); assert.strictEqual(s2.revision, 2);
  assert.strictEqual(def.edit(s1, { type: 'clear' }).notes.length, 0);
  [{ type: 'add', step: 64, pitch: 60, len: 1 }, { type: 'add', step: 0, pitch: 20, len: 1 }, { type: 'add', step: 0.5, pitch: 60, len: 1 }, { type: 'nope' }].forEach(a => assert.throws(() => def.edit(s1, a)));
  JSON.parse(JSON.stringify(s1)); });
t('transfer seed uses state.seed when no fixture is supplied', () => { const f1 = def.createFixture(1); let s = def.createState(f1); s = def.edit(s, { type: 'set', notes: solA(f1) }); assert.strictEqual(total(def.score(s)), 100); assert.strictEqual(s.seed, 1); });
// Regression (review A8-R2 H1): bars 1-2 correct, bars 3-4 with one off-chord note on beat 1 plus the root in bass.
const KIT = require('../app/scorelab/labkit.js');
t('regression H1: half-wrong chords do not pass via ScoreLabKit.score, feedback is directional', () => {
  const fx = def.createFixture(0);
  const notes = solA(fx).filter(x => x.pitch < 55 || Math.floor(x.step / 16) < 2);
  fx.chords.forEach((c, b) => { if (b < 2) return; let p = 55; while (c.pcs.includes(p % 12)) p++; notes.push({ step: b * 16, pitch: p, len: 16 }); });
  const r = KIT.score(def, def.edit(def.createState(fx), { type: 'set', notes }));
  assert.notStrictEqual(r.status, 'passed'); assert.strictEqual(total(r), 75);
  assert.ok(pts(r, 'chord') < 0.8 * 40, 'chord ' + pts(r, 'chord'));
  assert.ok(/Bar 3 \(VI\): add C#, E, A; remove G/.test(r.objectives[0].feedback));
  assert.ok(pts(r, 'rhythm') < 30 && /Bar 3: beat 1 holds no chord tone/.test(r.objectives[1].feedback));
});
// Regression (review A8-R3 single-edit sweep): from the default state of every seed 0-8, a single UI cell toggle (every step of
// the 4-bar grid, every MIDI pitch 28-83, every note length the length selector offers) or clear. No single edit may pass.
[0, 1, 2, 3, 4, 5, 6, 7, 8].forEach(seed => t('single-edit sweep: seed ' + seed + ' default is not a pass and no single UI edit passes', () => {
  const base = def.createState(def.createFixture(seed)), failing = [];
  assert.notStrictEqual(KIT.score(def, base).status, 'passed');
  const acts = [{ type: 'clear' }];
  for (let step = 0; step < 64; step++) for (let pitch = 28; pitch <= 83; pitch++) [2, 4, 8, 16].forEach(len => acts.push({ type: 'toggle', step, pitch, len }));
  acts.forEach(a => { const r = KIT.score(def, def.edit(base, a)); if (r.status === 'passed') failing.push(JSON.stringify(a) + ' total ' + r.total); });
  assert.deepStrictEqual(failing, []);
}));
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
