#!/usr/bin/env node
'use strict';
// Score Lab definition test: Motifs and melodic identity (lesson 19). `node tests/lab-melody.test.js`
const path = require('path'), assert = require('assert');
const def = require(path.join(__dirname, '..', 'app', 'scorelab', 'labs', 'melody.js'));
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('FAIL  ' + name + '\n      ' + (e.stack || e.message).split('\n').slice(0, 3).join('\n      ')); } }
const total = r => r.objectives.reduce((a, o) => a + o.points, 0);
const pts = (r, id) => r.objectives.find(o => o.id === id).points;
const fb = (r, id) => r.objectives.find(o => o.id === id).feedback;
// Build one bar from a start offset list, lengths, and the interval (semitone) steps between events
function bar(base, offs, lens, ints) { const ev = [{ off: offs[0], len: lens[0], pitch: base }]; ints.forEach((iv, i) => ev.push({ off: offs[i + 1], len: lens[i + 1], pitch: ev[i].pitch + iv })); return ev; }
// Three bars as the lab's edit actions: bar 1 motif, bar 2 repeat, bar 3 variation
function run(fx, bars) { let s = def.createState(fx); bars.forEach((evs, slot) => { s = def.edit(s, { type: 'slot', slot, events: evs }); }); return def.score(s, { fixture: fx }); }
// Two structurally different valid solutions, each built from the fixture range
function solutions(fx) {
  const m = fx.range.min;
  // A: four events, rise-fall-rise contour; bar 2 transposed up; bar 3 changes rhythm only
  const A = [bar(m + 4, [0, 2, 4, 8], [2, 2, 4, 2], [3, -2, 5]), bar(m + 9, [0, 2, 4, 8], [2, 2, 4, 2], [3, -2, 5]), bar(m + 4, [0, 2, 4, 8], [2, 4, 2, 4], [3, -2, 5])];
  // B: five events, longer rhythm; bar 2 transposed up; bar 3 changes contour only (one interval flips direction)
  const B = [bar(m + 5, [0, 4, 6, 10, 12], [4, 2, 2, 2, 4], [2, 2, -3, 4]), bar(m + 8, [0, 4, 6, 10, 12], [4, 2, 2, 2, 4], [2, 2, -3, 4]), bar(m + 5, [0, 4, 6, 10, 12], [4, 2, 2, 2, 4], [2, -2, -3, 4])];
  return [A, B];
}
const fx0 = def.createFixture(0);
const [solA0, solB0] = solutions(fx0);

t('weights sum to 100 and cover labels; lesson 19 and id melody', () => {
  assert.strictEqual(Object.values(def.weights).reduce((a, b) => a + b, 0), 100);
  assert.deepStrictEqual(Object.keys(def.weights), Object.keys(def.labels));
  assert.strictEqual(def.lessonId, '19'); assert.strictEqual(def.id, 'melody'); assert.strictEqual(def.passMark, 80);
});
t('task states structure only: motif size, repeat, one-parameter variation, range; no pitches prescribed', () => {
  const tx = def.task(fx0);
  assert.ok(/3–6 events/.test(tx) && /repeats bar 1/.test(tx) && /exactly one parameter/.test(tx) && /choose the pitches yourself/.test(tx));
  assert.ok(!/E5|G5|A5/.test(tx));
});
t('fixture sig is id:seed:hash, deterministic, and differs per seed', () => {
  const sigs = new Set(), hashes = new Set();
  for (let s = 0; s < 8; s++) {
    const f = def.createFixture(s);
    assert.ok(f.sig.startsWith('melody:' + s + ':')); assert.strictEqual(f.sig, 'melody:' + s + ':' + f.hash);
    assert.strictEqual(def.createFixture(s).sig, f.sig);
    sigs.add(f.sig); hashes.add(f.hash);
  }
  assert.strictEqual(sigs.size, 8); assert.strictEqual(hashes.size, 8);
  assert.notStrictEqual(def.createFixture(1).range.min, fx0.range.min);
});
for (let seed = 0; seed < 6; seed++) {
  const fx = def.createFixture(seed), [A, B] = solutions(fx);
  t('seed ' + seed + ': two structurally different valid melodies score 100', () => {
    assert.notStrictEqual(JSON.stringify(A), JSON.stringify(B));
    [A, B].forEach(bars => { const r = run(fx, bars); assert.strictEqual(total(r), 100, JSON.stringify(r.objectives.map(o => o.feedback))); assert.deepStrictEqual(r.criticalFailures, []); });
  });
}
t('valid solution A passes every objective at full weight', () => {
  const r = run(fx0, solA0); r.objectives.forEach(o => { assert.strictEqual(o.points, o.max, o.id); assert.strictEqual(o.feedbackCode, o.id + '.ok'); });
});
t('partial credit: rhythm-only repeat keeps the shape points', () => {
  const m = fx0.range.min;
  const r = run(fx0, [solA0[0], bar(m + 9, [0, 2, 5, 8], [2, 2, 4, 2], [3, -2, 5]), solA0[2]]);
  assert.strictEqual(pts(r, 'repeat'), 12.5); assert.ok(/does not match the motif rhythm/.test(fb(r, 'repeat')));
  assert.strictEqual(pts(r, 'motif'), 15); assert.strictEqual(pts(r, 'range'), 20);
});
t('partial credit: motif of two events gets reduced motif points with a size message', () => {
  const r = run(fx0, [solA0[0].slice(0, 2), solA0[1], solA0[2]]);
  assert.strictEqual(pts(r, 'motif'), 5); assert.ok(/a motif needs 3–6/.test(fb(r, 'motif')));
});
t('negative: bar 3 identical to the motif is a repeat, not a variation (zero variation points)', () => {
  const r = run(fx0, [solA0[0], solA0[1], solA0[0]]);
  assert.strictEqual(pts(r, 'variation'), 0); assert.ok(/is a repeat, not a variation/.test(fb(r, 'variation')));
});
t('negative: bar 3 changing both rhythm and contour gets partial variation points', () => {
  const m = fx0.range.min;
  const r = run(fx0, [solA0[0], solA0[1], bar(m + 4, [0, 2, 4, 8], [4, 2, 2, 4], [-3, 2, -4])]);
  assert.strictEqual(pts(r, 'variation'), 10); assert.ok(/changes both the rhythm and the contour/.test(fb(r, 'variation')));
});
t('negative: bar 2 with the same rhythm but a different interval shape loses repeat points', () => {
  const m = fx0.range.min;
  const r = run(fx0, [solA0[0], bar(m + 9, [0, 2, 4, 8], [2, 2, 4, 2], [-3, 2, -5]), solA0[2]]);
  assert.strictEqual(pts(r, 'repeat'), 12.5); assert.ok(/does not match the motif shape; keep each step/.test(fb(r, 'repeat')));
});
t('negative: an event above the range is flagged with direction', () => {
  const m = fx0.range.min;
  const r = run(fx0, [solA0[0], solA0[1], solA0[2].concat([{ off: 14, pitch: fx0.range.max + 6, len: 2 }])]);
  assert.ok(pts(r, 'range') < 20); assert.ok(/1 event is above MIDI 76; lower it/.test(fb(r, 'range')), fb(r, 'range'));
  assert.ok(m < fx0.range.max);
});
t('negative: motif spanning more than an octave loses the span half of range points', () => {
  const m = fx0.range.min;
  const wide = bar(m + 1, [0, 2, 4, 6], [2, 2, 2, 2], [14, -2, 1]);
  const r = run(fx0, [wide, bar(m + 1, [0, 2, 4, 6], [2, 2, 2, 2], [14, -2, 1]), bar(m + 1, [0, 2, 4, 6], [2, 4, 2, 2], [14, -2, 1])]);
  assert.strictEqual(pts(r, 'range'), 10); assert.ok(/spans 14 semitones/.test(fb(r, 'range')), fb(r, 'range'));
});
t('negative: off-grid start and event running past the bar end lose timing points', () => {
  const m = fx0.range.min;
  const r = run(fx0, [[{ off: 3, pitch: m + 4, len: 2 }, { off: 6, pitch: m + 6, len: 2 }, { off: 10, pitch: m + 3, len: 2 }], solA0[1], [{ off: 14, pitch: m + 4, len: 4 }, { off: 0, pitch: m + 6, len: 2 }, { off: 4, pitch: m + 3, len: 2 }]]);
  assert.ok(pts(r, 'timing') < 15); assert.ok(/off the 8th-note grid/.test(fb(r, 'timing')) && /past the end of its bar/.test(fb(r, 'timing')), fb(r, 'timing'));
});
t('empty state scores 0 and is scorable; corrupt state is unscorable, never zero', () => {
  assert.strictEqual(total(def.score(def.createState(fx0), { fixture: fx0 })), 0);
  const u = def.score({ events: 'x' }); assert.strictEqual(u.status, 'unscorable'); assert.ok(u.reason);
  assert.strictEqual(def.score({ events: [{ step: 99, pitch: 60, len: 2 }] }).status, 'unscorable');
});
t('score() is pure: does not mutate state and repeats exactly', () => {
  let s = def.createState(fx0); s = def.edit(s, { type: 'slot', slot: 0, events: solA0[0] }); s = def.edit(s, { type: 'slot', slot: 1, events: solA0[1] });
  const snap = JSON.stringify(s); const a = def.score(s, { fixture: fx0 }), b = def.score(s, { fixture: fx0 });
  assert.strictEqual(JSON.stringify(s), snap); assert.deepStrictEqual(a, b);
});
t('edit bumps revision, never mutates input, validates', () => {
  const s0 = def.createState(fx0), s1 = def.edit(s0, { type: 'slot', slot: 1, events: [{ off: 4, pitch: 64, len: 2 }] });
  assert.strictEqual(s0.revision, 0); assert.strictEqual(s1.revision, 1); assert.strictEqual(s0.events.length, 0);
  assert.strictEqual(s1.events[0].step, 20); // bar 2 starts at sixteenth step 16
  const s2 = def.edit(s1, { type: 'slot', slot: 1, events: [] }); assert.strictEqual(s2.events.length, 0); assert.strictEqual(def.edit(s1, { type: 'clear' }).events.length, 0);
  [{ type: 'slot', slot: 3, events: [] }, { type: 'slot', slot: 0, events: [{ off: 16, pitch: 60, len: 2 }] }, { type: 'slot', slot: 0, events: [{ off: 0, pitch: 20, len: 2 }] }, { type: 'slot', slot: 0, events: [{ off: 0, pitch: 60, len: 0 }] }, { type: 'slot', slot: 0, events: Array(9).fill({ off: 0, pitch: 60, len: 1 }) }, { type: 'nope' }]
    .forEach(a => assert.throws(() => def.edit(s1, a)));
  JSON.parse(JSON.stringify(s1));
});
t('transfer seed: state.seed selects the fixture when none is supplied, and its solutions score 100', () => {
  const f1 = def.createFixture(1), [A1] = solutions(f1);
  let s = def.createState(f1); A1.forEach((evs, slot) => { s = def.edit(s, { type: 'slot', slot, events: evs }); });
  assert.strictEqual(s.seed, 1); assert.strictEqual(total(def.score(s)), 100);
});
// Regression (review A8-R3 single-edit sweep): from the default state of every seed 0-8, any single bar edit (one event at each
// sixteenth step, each pitch in the fixture range, each length) or a clear. No single edit may pass via ScoreLabKit.score.
const KIT_M = require('../app/scorelab/labkit.js');
[0, 1, 2, 3, 4, 5, 6, 7, 8].forEach(seed => t('single-edit sweep: seed ' + seed + ' default is not a pass and no single UI edit passes', () => {
  const fx = def.createFixture(seed), base = def.createState(fx), failing = [];
  assert.notStrictEqual(KIT_M.score(def, base).status, 'passed');
  const acts = [{ type: 'clear' }];
  for (let slot = 0; slot < 3; slot++) for (let off = 0; off < 16; off++) for (let p = fx.range.min; p <= fx.range.max; p++) [1, 2, 4, 8, 16].forEach(len =>
    acts.push({ type: 'slot', slot, events: [{ off, pitch: p, len }] }));
  acts.forEach(a => { const r = KIT_M.score(def, def.edit(base, a)); if (r.status === 'passed') failing.push(JSON.stringify(a) + ' total ' + r.total); });
  assert.deepStrictEqual(failing, []);
}));
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
