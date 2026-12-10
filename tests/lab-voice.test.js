#!/usr/bin/env node
'use strict';
// Score Lab definition test: Register, spacing and voicing (lesson 17). `node tests/lab-voice.test.js`
const path = require('path'), assert = require('assert');
const def = require(path.join(__dirname, '..', 'app', 'scorelab', 'labs', 'voice.js'));
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('FAIL  ' + name + '\n      ' + (e.stack || e.message).split('\n').slice(0, 3).join('\n      ')); } }
const total = r => r.objectives.reduce((a, o) => a + o.points, 0);
const pts = (r, id) => r.objectives.find(o => o.id === id).points;
const fb = (r, id) => r.objectives.find(o => o.id === id).feedback;
const sc = (fx, pair) => { let s = def.createState(fx); s = def.edit(s, { type: 'voicing', slot: 0, pitches: pair[0] }); s = def.edit(s, { type: 'voicing', slot: 1, pitches: pair[1] }); return def.score(s, { fixture: fx }); };
// Every valid voicing of one chord under the lesson rules: all chord tones, bass a chord tone below the uppers, upper voices ordered with gaps <= maxGap
function cands(fx, c) {
  const out = [];
  for (let b = fx.bass.min; b <= fx.bass.max; b++) for (let t = fx.upper.min; t <= fx.upper.max; t++) for (let a = t + 1; a <= fx.upper.max; a++) for (let s = a + 1; s <= fx.upper.max; s++) {
    if (a - t > fx.maxGap || s - a > fx.maxGap || b >= t) continue;
    const v = [b, t, a, s], have = new Set(v.map(x => x % 12));
    if (!c.pcs.includes(b % 12) || !v.every(x => c.pcs.includes(x % 12)) || !c.pcs.every(p => have.has(p))) continue;
    out.push(v);
  }
  return out;
}
// Every pair of voicings whose movement stays within maxLeap
function pairs(fx) {
  const c0 = cands(fx, fx.chords[0]), c1 = cands(fx, fx.chords[1]), out = [];
  for (const x of c0) for (const y of c1) if (x.every((p, i) => Math.abs(y[i] - p) <= fx.maxLeap)) out.push([x, y]);
  return out;
}
const fx0 = def.createFixture(0);
const pairs0 = pairs(fx0);
const valid0 = pairs0[Math.floor(pairs0.length / 2)];   // a middle-of-list valid solution for seed 0

t('weights sum to 100 and cover labels; lesson 17 and id voice', () => {
  assert.strictEqual(Object.values(def.weights).reduce((a, b) => a + b, 0), 100);
  assert.deepStrictEqual(Object.keys(def.weights), Object.keys(def.labels));
  assert.strictEqual(def.lessonId, '17'); assert.strictEqual(def.id, 'voice'); assert.strictEqual(def.passMark, 80);
});
t('seed 0 is D minor to A major; seed 1 is G major to C minor', () => {
  assert.deepStrictEqual(fx0.chords.map(c => c.name), ['D minor', 'A major']);
  assert.deepStrictEqual(fx0.chords[0].pcs, [2, 5, 9]);
  assert.deepStrictEqual(def.createFixture(1).chords.map(c => c.name), ['G major', 'C minor']);
  assert.ok(def.task(fx0).length > 80);
});
t('fixture sig is id:seed:hash, deterministic, and differs per seed', () => {
  const sigs = new Set(), hashes = new Set();
  for (let s = 0; s < 8; s++) {
    const f = def.createFixture(s);
    assert.ok(f.sig.startsWith('voice:' + s + ':')); assert.strictEqual(f.sig, 'voice:' + s + ':' + f.hash);
    assert.strictEqual(def.createFixture(s).sig, f.sig);
    sigs.add(f.sig); hashes.add(f.hash);
  }
  assert.strictEqual(sigs.size, 8); assert.strictEqual(hashes.size, 8);
});
for (let seed = 0; seed < 6; seed++) {
  const fx = def.createFixture(seed), ps = pairs(fx);
  t('seed ' + seed + ': at least two distinct valid solutions exist and score 100', () => {
    assert.ok(ps.length >= 2, 'found ' + ps.length + ' valid pairs');
    const picks = [ps[0], ps[Math.floor(ps.length / 2)], ps[ps.length - 1]];
    assert.ok(new Set(picks.map(p => JSON.stringify(p))).size >= 2);
    picks.forEach(p => { const r = sc(fx, p); assert.strictEqual(total(r), 100, JSON.stringify(r.objectives.map(o => o.feedback))); assert.deepStrictEqual(r.criticalFailures, []); assert.strictEqual(r.status, undefined); });
  });
}
t('valid solution for seed 0 passes every objective at full weight', () => {
  const r = sc(fx0, valid0);
  r.objectives.forEach(o => { assert.strictEqual(o.points, o.max, o.id); assert.strictEqual(o.feedbackCode, o.id + '.ok'); });
});
t('partial credit: bass not a chord tone loses bass and chord points, keeps the rest with direction', () => {
  const [x, y] = valid0; const ch = fx0.chords[1];
  let b = null; for (let p = fx0.bass.min; p <= Math.min(fx0.bass.max, y[1] - 1); p++) if (!ch.pcs.includes(p % 12) && Math.abs(p - x[0]) <= 4) { b = p; break; }
  assert.ok(b !== null, 'no non-chord bass candidate');
  const y2 = [b, y[1], y[2], y[3]];
  const r = sc(fx0, [x, y2]);
  assert.strictEqual(pts(r, 'bass'), 11.25); assert.ok(pts(r, 'chord') < 25 && pts(r, 'chord') > 0);
  assert.strictEqual(pts(r, 'range'), 20); assert.strictEqual(pts(r, 'spacing'), 20);
  assert.ok(/not in the chord/.test(fb(r, 'bass')) && /remove/.test(fb(r, 'chord')));
  assert.ok(total(r) > 0 && total(r) < 100);
});
t('negative: soprano an octave-plus above alto breaks spacing and says by how much', () => {
  const [x, y] = valid0; const x2 = [x[0], x[1], x[2], x[2] + 13];
  const r = sc(fx0, [x2, y]); assert.ok(pts(r, 'spacing') < 20);
  assert.ok(/soprano and alto are 13 semitones apart/.test(fb(r, 'spacing')), fb(r, 'spacing'));
});
t('negative: alto above soprano (crossed voices) is flagged in order', () => {
  const [x, y] = valid0; const x2 = [x[0], x[1], x[3] + 1, x[3]];
  const r = sc(fx0, [x2, y]); assert.ok(pts(r, 'spacing') < 20);
  assert.ok(/soprano \(.*\) is not above the alto/.test(fb(r, 'spacing')), fb(r, 'spacing'));
});
t('negative: soprano jumps 7 semitones between chords; feedback says bring it down', () => {
  const [x, y] = valid0; const y2 = [y[0], y[1], y[2], x[3] + 7];
  const r = sc(fx0, [x, y2]); assert.ok(pts(r, 'leading') < 20);
  assert.ok(/soprano jumps 7 semitones/.test(fb(r, 'leading')) || /soprano jumps/.test(fb(r, 'leading')), fb(r, 'leading'));
});
t('negative: empty alto in chord 1 loses range and spacing points only where it applies', () => {
  const [x, y] = valid0; const r = sc(fx0, [[x[0], x[1], null, x[3]], y]);
  assert.strictEqual(pts(r, 'range'), 17.5); assert.strictEqual(pts(r, 'spacing'), 10);
  assert.ok(/The alto of chord 1 is empty/.test(fb(r, 'range')));
  assert.ok(pts(r, 'chord') < 25);
});
t('negative: bass written above the upper register is flagged for range and bass', () => {
  const [x, y] = valid0; const r = sc(fx0, [[62, x[1], x[2], x[3]], y]);
  assert.strictEqual(pts(r, 'range'), 17.5); assert.ok(/above the bass register \(MIDI 36–55\); move it down/.test(fb(r, 'range')), fb(r, 'range'));
  assert.ok(pts(r, 'bass') < 15 && /not below every upper voice/.test(fb(r, 'bass')));
});
t('empty state scores 0 and is scorable; corrupt state is unscorable, never zero', () => {
  assert.strictEqual(total(def.score(def.createState(fx0), { fixture: fx0 })), 0);
  const u = def.score({ slots: 'x' }); assert.strictEqual(u.status, 'unscorable'); assert.ok(u.reason);
});
t('score() is pure: does not mutate state and repeats exactly', () => {
  let s = def.createState(fx0); s = def.edit(s, { type: 'voicing', slot: 0, pitches: valid0[0] }); s = def.edit(s, { type: 'voicing', slot: 1, pitches: valid0[1] });
  const snap = JSON.stringify(s); const a = def.score(s, { fixture: fx0 }), b = def.score(s, { fixture: fx0 });
  assert.strictEqual(JSON.stringify(s), snap); assert.deepStrictEqual(a, b);
});
t('edit bumps revision, never mutates input, validates', () => {
  const s0 = def.createState(fx0), s1 = def.edit(s0, { type: 'set', slot: 0, voice: 'alto', pitch: 64 });
  assert.strictEqual(s0.revision, 0); assert.strictEqual(s1.revision, 1); assert.strictEqual(s0.slots[0][2], null); assert.strictEqual(s1.slots[0][2], 64);
  assert.strictEqual(def.edit(s1, { type: 'set', slot: 0, voice: 2, pitch: null }).slots[0][2], null);
  assert.strictEqual(def.edit(s1, { type: 'clear' }).slots[0][2], null);
  [{ type: 'set', slot: 2, voice: 0, pitch: 40 }, { type: 'set', slot: 0, voice: 'treble', pitch: 40 }, { type: 'set', slot: 0, voice: 0, pitch: 20 }, { type: 'set', slot: 0, voice: 0, pitch: 40.5 }, { type: 'voicing', slot: 0, pitches: [1, 2] }, { type: 'nope' }]
    .forEach(a => assert.throws(() => def.edit(s1, a)));
  JSON.parse(JSON.stringify(s1));
});
t('transfer seed: state.seed selects the fixture when none is supplied, and its solutions score 100', () => {
  const f1 = def.createFixture(1), p1 = pairs(f1)[0];
  let s = def.createState(f1); s = def.edit(s, { type: 'voicing', slot: 0, pitches: p1[0] }); s = def.edit(s, { type: 'voicing', slot: 1, pitches: p1[1] });
  assert.strictEqual(s.seed, 1); assert.strictEqual(total(def.score(s)), 100);
});
// Regression (review A8-R3 single-edit sweep): from the default state of every seed 0-8, every single voice pitch cell (each chord,
// each voice, each MIDI pitch 28-96 and empty) and clear. No single edit may pass via ScoreLabKit.score.
const KIT_V = require('../app/scorelab/labkit.js');
[0, 1, 2, 3, 4, 5, 6, 7, 8].forEach(seed => t('single-edit sweep: seed ' + seed + ' default is not a pass and no single UI edit passes', () => {
  const base = def.createState(def.createFixture(seed)), failing = [], acts = [{ type: 'clear' }];
  assert.notStrictEqual(KIT_V.score(def, base).status, 'passed');
  for (let slot = 0; slot < base.slots.length; slot++) for (let voice = 0; voice < 4; voice++) {
    for (let p = 28; p <= 96; p++) acts.push({ type: 'set', slot, voice, pitch: p });
    acts.push({ type: 'set', slot, voice, pitch: null });
  }
  acts.forEach(a => { const r = KIT_V.score(def, def.edit(base, a)); if (r.status === 'passed') failing.push(JSON.stringify(a) + ' total ' + r.total); });
  assert.deepStrictEqual(failing, []);
}));
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
