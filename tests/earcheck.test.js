#!/usr/bin/env node
'use strict';
// EarCheck (A5.15) unit tests: deterministic items, stimulus planning, ceiling, scoring, evidence shape, gesture-gated playback.
// Fake AudioContext + manual clock; no DOM. Browser behaviour is covered by tests/browser/earcheck.cjs. Run: node tests/earcheck.test.js
const path = require('path');
const E = require(path.join(__dirname, '..', 'app', 'academy', 'earcheck.js'));
const A = require(path.join(__dirname, '..', 'app', 'audio', 'audio.js'));
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('FAIL  ' + name + '\n      ' + e.message); } }
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a)); };
const ok = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
const near = (a, b, eps, m) => { if (Math.abs(a - b) > (eps || 1e-9)) throw new Error((m || '') + ' expected ~' + b + ' got ' + a); };

function FakeAudioContext() {
  FakeAudioContext.instances.push(this);
  this.state = 'running'; this.destination = { name: 'dest' }; this.oscillators = []; this.gains = [];
}
FakeAudioContext.instances = [];
FakeAudioContext.prototype.createOscillator = function () {
  var o = { frequency: { value: 0 }, started: 0, stopped: 0, connect() {}, disconnect() {}, start() { this.started++; }, stop() { this.stopped++; } };
  this.oscillators.push(o); return o;
};
FakeAudioContext.prototype.createGain = function () {
  var g = { gain: { value: 1 }, connect() {}, disconnect() {} }; this.gains.push(g); return g;
};
FakeAudioContext.prototype.resume = function () { this.state = 'running'; return Promise.resolve(); };
FakeAudioContext.prototype.suspend = function () { this.state = 'suspended'; return Promise.resolve(); };
FakeAudioContext.prototype.close = function () { this.state = 'closed'; return Promise.resolve(); };

const MANIFEST = [
  { id: 'diag-pulse-110', kind: 'synthetic-diagnostic', label: 'Synthetic diagnostic pulse (not dembow)', license: 'generated-in-repo', loudnessCeilingDb: -18 },
  { id: 'my-loop', kind: 'user-owned', label: 'Your loop (metadata only)', license: 'user-owned', loudnessCeilingDb: -12 }
];
const CAP = A.gainCeiling(MANIFEST[0]);
const trusted = { type: 'click', isTrusted: true };

function fakeTimer() {
  var q = [], id = 0, now = 0;
  return {
    setTimeout: function (fn, ms) { id++; q.push({ id: id, at: now + ms, fn: fn }); return id; },
    clearTimeout: function (h) { q = q.filter(function (x) { return x.id !== h; }); },
    advance: function (ms) {
      var end = now + ms;
      for (;;) {
        q.sort(function (a, b) { return a.at - b.at; });
        if (!q.length || q[0].at > end) break;
        var x = q.shift(); now = x.at; x.fn();
      }
      now = end;
    },
    pending: function () { return q.length; }
  };
}

console.log('# deterministic generation');
t('same seed and count give identical items and signature', () => {
  var a = E.generateItems({ seed: 7, count: 12 }), b = E.generateItems({ seed: 7, count: 12 });
  eq(a, b); eq(E.itemsSignature(a), E.itemsSignature(b));
});
t('different seed changes items and signature', () => {
  var a = E.generateItems({ seed: 7, count: 12 }), b = E.generateItems({ seed: 8, count: 12 });
  ok(E.itemsSignature(a) !== E.itemsSignature(b), 'signature should differ');
});
t('count honoured, ids unique and stable, count clamped to 1..200', () => {
  eq(E.generateItems({ seed: 3, count: 5 }).length, 5);
  eq(E.generateItems({ seed: 3, count: 0 }).length, 1);
  eq(E.generateItems({ seed: 3, count: 9999 }).length, 200);
  var ids = E.generateItems({ seed: 3, count: 30 }).map(function (i) { return i.id; });
  eq(new Set(ids).size, 30); eq(ids[0], 'ec-3-1');
});
t('all four technical types appear over a longer seeded run', () => {
  var types = new Set(E.generateItems({ seed: 11, count: 60 }).map(function (i) { return i.type; }));
  eq(types.size, 4, 'types ' + Array.from(types).join(','));
});
t('generated items validate; no music or genre labels leak into prompts', () => {
  var items = E.generateItems({ seed: 5, count: 40 });
  var v = E.validateItems(items); ok(v.ok, v.errors.join(';'));
  items.forEach(function (it) { ok(!/music|genre|dembow|song|groove/i.test(it.prompt), 'prompt leaks music claim: ' + it.prompt); });
});

console.log('# validation of caller-supplied items');
t('rejects empty, unknown type, duplicate id, offset out of range, answer not in choices', () => {
  ok(!E.validateItems([]).ok);
  ok(!E.validateItems([{ id: 'x', type: 'melody', stimulus: {} }]).ok);
  var base = E.generateItems({ seed: 1, count: 2 });
  ok(!E.validateItems([base[0], base[0]]).ok, 'duplicate');
  var lm = E.generateItems({ seed: 1, count: 40 }).filter(function (i) { return i.type === 'level-match'; })[0];
  ok(!E.validateItems([Object.assign({}, lm, { stimulus: { baseHz: 440, offsetDb: 9 } })]).ok, 'offset');
  var iv = E.generateItems({ seed: 1, count: 40 }).filter(function (i) { return i.type === 'interval'; })[0];
  ok(!E.validateItems([Object.assign({}, iv, { answer: '99' })]).ok, 'answer');
});

console.log('# stimulus planning');
t('interval plan: tone 2 is n semitones above tone 1, sequential, gain = calibrated gain', () => {
  var it = { id: 'a', type: 'interval', stimulus: { baseHz: 220, semitones: 7 } };
  var p = E.planStimulus(it, 0.1, 0);
  eq(p.length, 2); eq(p[0].startMs, 0); ok(p[1].startMs > p[0].durMs, 'sequential');
  near(p[0].freq, 220); near(p[1].freq, 220 * Math.pow(2, 7 / 12), 1e-9); near(p[1].gain, 0.1);
});
t('direction plan: down moves tone 2 below tone 1', () => {
  var it = { id: 'd', type: 'direction', stimulus: { baseHz: 330, semitones: 5, dir: 'down' } };
  var p = E.planStimulus(it, 0.1, 0);
  ok(p[1].freq < p[0].freq, 'down');
  near(p[1].freq, 330 * Math.pow(2, -5 / 12), 1e-9);
});
t('level-match plan: reference at quarter gain; comparison = reference * 10^((offset+trim)/20)', () => {
  var it = { id: 'l', type: 'level-match', stimulus: { baseHz: 440, offsetDb: 3 } };
  var p = E.planStimulus(it, 0.2, -3);
  near(p[0].gain, 0.2 * E.REF_NOMINAL_FRACTION, 1e-12);
  near(p[1].gain, p[0].gain * Math.pow(10, 0 / 20), 1e-12, 'offset+trim=0 should match reference');
});
t('every planned gain stays at or below the device ceiling for all calibrations and trims', () => {
  var worst = 0;
  var items = E.generateItems({ seed: 21, count: 80 });
  for (var f = 0; f <= 1.0001; f += 0.1) {
    items.forEach(function (it) {
      for (var trim = E.TRIM_MIN; trim <= E.TRIM_MAX; trim++) {
        E.planStimulus(it, Math.min(1, f) * CAP, trim).forEach(function (s) {
          if (s.gain > CAP + 1e-12) throw new Error('gain ' + s.gain + ' > cap ' + CAP + ' for ' + it.id + ' f=' + f + ' trim=' + trim);
          worst = Math.max(worst, s.gain);
        });
      }
    });
  }
  ok(worst <= CAP + 1e-12, 'worst ' + worst);
});
t('ceiling in use: -18 dB entry gives linear cap ~0.126 (below GAIN_MAX 0.5)', () => {
  near(CAP, Math.pow(10, -18 / 20), 1e-9); ok(CAP < A.GAIN_MAX);
});

console.log('# scoring');
t('interval, direction and band score by exact choice value', () => {
  var iv = { id: 'i', type: 'interval', answer: '7', choices: [{ value: '7' }] };
  ok(E.scoreItem(iv, '7').correct); ok(!E.scoreItem(iv, '5').correct); ok(!E.scoreItem(iv, null).correct);
  var dr = { id: 'd', type: 'direction', answer: 'down' };
  ok(E.scoreItem(dr, 'down').correct); ok(!E.scoreItem(dr, 'up').correct);
  var bd = { id: 'b', type: 'band', answer: 'band2' };
  ok(E.scoreItem(bd, 'band2').correct); ok(!E.scoreItem(bd, 'band1').correct);
});
t('level-match passes only when trim cancels the offset within tolerance', () => {
  var lm = { id: 'l', type: 'level-match', stimulus: { offsetDb: -6 } };
  ok(E.scoreItem(lm, 6).correct, 'exact cancel');
  ok(E.scoreItem(lm, 5).correct, 'within 1.5 dB');
  ok(!E.scoreItem(lm, 3).correct, 'three dB off');
  eq(E.scoreItem(lm, 6).errorDb, 0);
  ok(!E.scoreItem(lm, null).correct);
  ok(!E.scoreItem(lm, 'loud').correct);
});
t('transcript is text description with frequencies (fallback content only)', () => {
  var it = { id: 'i', type: 'interval', stimulus: { baseHz: 220, semitones: 12 } };
  ok(/Tone 2: 440 Hz/.test(E.transcriptOf(it)), E.transcriptOf(it));
});

console.log('# evidence shape');
t('audio-mode answer -> method ear, competence true, pass equals correct', () => {
  var it = { id: 'ec-1-1', type: 'band', version: 'ec-v1' };
  var r = E.evidenceFor(it, { mode: 'audio', correct: true, plays: 2 }, { sig: 'abc', at: 123, lessonId: '06', objectiveId: 'ear-x' });
  eq(r.method, 'ear'); eq(r.outcome.pass, true); eq(r.outcome.competence, true); eq(r.outcome.mode, 'audio');
  eq(r.attemptId, 'ec-abc-ec-1-1'); eq(r.sigKey, 'ear:ear-x'); eq(r.lessonId, '06'); eq(r.at, 123); eq(r.outcome.plays, 2);
});
t('text-mode answer -> method ear-fallback, competence false, pass false even when correct', () => {
  var it = { id: 'ec-1-2', type: 'direction', version: 'ec-v1' };
  var r = E.evidenceFor(it, { mode: 'text', correct: true, plays: 0 }, { sig: 'abc', at: 1 });
  eq(r.method, 'ear-fallback'); eq(r.outcome.pass, false); eq(r.outcome.competence, false); eq(r.outcome.correct, true);
  eq(r.outcome.score, 1); eq(r.objectiveId, 'ear-check');
});
t('evidence input is acceptable to AcademyState.makeEvidence-style builder (required fields present)', () => {
  var it = { id: 'ec-1-3', type: 'band', version: 'ec-v1' };
  [E.evidenceFor(it, { mode: 'audio', correct: false }, { sig: 's', at: 5 }), E.evidenceFor(it, { mode: 'text', correct: false }, { sig: 's', at: 5 })].forEach(function (r) {
    ok(typeof r.source === 'string' && typeof r.attemptId === 'string' && typeof r.objectiveId === 'string');
    ok(typeof r.method === 'string' && typeof r.at === 'number' && typeof r.outcome === 'object' && r.outcome !== null);
  });
});

console.log('# gesture-gated playback (fake AudioContext, manual clock)');
t('module load creates no AudioContext', () => { eq(FakeAudioContext.instances.length, 0); });
t('untrusted event is refused and creates no context', () => {
  FakeAudioContext.instances = [];
  var audio = A.create({ AudioContext: FakeAudioContext, manifest: MANIFEST });
  var r = E.runPlan(audio, 'diag-pulse-110', E.planStimulus({ id: 'i', type: 'band', stimulus: { hz: 250 } }, CAP, 0), { type: 'click', isTrusted: false }, fakeTimer());
  eq(r.ok, false); eq(r.reason, 'no-user-gesture'); eq(FakeAudioContext.instances.length, 0);
});
t('no audio controller gives no-audio-api, not a silent success', () => {
  eq(E.runPlan(null, 'x', [{ freq: 1, gain: 0, startMs: 0, durMs: 1 }], trusted, fakeTimer()).reason, 'no-audio-api');
});
t('no Web Audio gives no-audio-api from the controller', () => {
  var audio = A.create({ AudioContext: null, manifest: MANIFEST });
  eq(E.runPlan(audio, 'diag-pulse-110', [{ freq: 220, gain: CAP, startMs: 0, durMs: 10 }], trusted, fakeTimer()).reason, 'no-audio-api');
});
t('trusted click plays segment 1 now and segment 2 at its start time; both stop on schedule', () => {
  FakeAudioContext.instances = [];
  var audio = A.create({ AudioContext: FakeAudioContext, manifest: MANIFEST });
  var tm = fakeTimer();
  var plan = E.planStimulus({ id: 'i', type: 'interval', stimulus: { baseHz: 220, semitones: 5 } }, CAP * 0.5, 0);
  var r = E.runPlan(audio, 'diag-pulse-110', plan, trusted, tm);
  eq(r.ok, true); eq(FakeAudioContext.instances.length, 1);
  eq(audio.liveNodes(), 1, 'first tone live');
  tm.advance(plan[1].startMs - 1); eq(audio.liveNodes(), 0, 'first tone stopped before second starts');
  tm.advance(2); eq(audio.liveNodes(), 1, 'second tone live');
  tm.advance(1000); eq(audio.liveNodes(), 0, 'all stopped');
  eq(tm.pending(), 0, 'no stray timers');
});
t('cancel mid-plan stops live tones and cancels the pending second tone', () => {
  FakeAudioContext.instances = [];
  var audio = A.create({ AudioContext: FakeAudioContext, manifest: MANIFEST });
  var tm = fakeTimer();
  var plan = E.planStimulus({ id: 'i', type: 'interval', stimulus: { baseHz: 220, semitones: 5 } }, CAP * 0.5, 0);
  var r = E.runPlan(audio, 'diag-pulse-110', plan, trusted, tm);
  r.cancel();
  eq(audio.liveNodes(), 0, 'stopped');
  tm.advance(5000);
  eq(audio.liveNodes(), 0, 'second tone never starts after cancel');
});
t('every oscillator frequency and gain actually played is within the ceiling', () => {
  FakeAudioContext.instances = [];
  var audio = A.create({ AudioContext: FakeAudioContext, manifest: MANIFEST });
  var tm = fakeTimer();
  E.runPlan(audio, 'diag-pulse-110', E.planStimulus({ id: 'l', type: 'level-match', stimulus: { baseHz: 440, offsetDb: 6 } }, CAP, 6), trusted, tm);
  tm.advance(3000);
  FakeAudioContext.instances[0].gains.forEach(function (g) { ok(g.gain.value <= CAP + 1e-12, 'gain ' + g.gain.value); });
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
