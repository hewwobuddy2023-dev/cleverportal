#!/usr/bin/env node
'use strict';
// Unit tests for app/academy/video.js (VideoCheckpoints). Run: node tests/video.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const VC = require('../app/academy/video.js');
const E = VC.engine;
const root = path.join(__dirname, '..');
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('FAIL  ' + name + '\n      ' + e.message); }
}

const schemaFile = readJson('app/contracts/video.schema.json');
const lesson04 = readJson('content/video/lesson-04.json');
const lesson06 = readJson('content/video/lesson-06.json');
const clone = (x) => JSON.parse(JSON.stringify(x));
const seg04 = clone(lesson04.segments[0]);   // checkpoints at 20 (C1) and 45 (C2), end 50
const seg04b = clone(lesson04.segments[1]);  // checkpoints at 25 (C1) and 40 (C2), end 50

console.log('# schema and content');
t('embedded schema equals app/contracts/video.schema.json', () => {
  assert.deepStrictEqual(VC.SCHEMA, schemaFile);
});
t('lesson 04 content validates', () => {
  const r = VC.validateSegments(lesson04.segments, undefined, '04');
  assert.deepStrictEqual(r.errors, []); assert.ok(r.valid);
});
t('lesson 06 content validates', () => {
  const r = VC.validateSegments(lesson06.segments, undefined, '06');
  assert.deepStrictEqual(r.errors, []); assert.ok(r.valid);
});
t('content is synthetic, text-only and has no media', () => {
  for (const doc of [lesson04, lesson06]) for (const s of doc.segments) {
    assert.strictEqual(s.synthetic, true); assert.strictEqual(s.videoId, ''); assert.strictEqual(s.media, null);
    assert.strictEqual(s.fallback.kind, 'text-lesson'); assert.strictEqual(s.verified, null);
  }
});
t('content objectives cover every lesson 04 and 06 objective', () => {
  const ids = (doc) => doc.segments.map((s) => s.objective).join(' ');
  for (const id of ['L04-O1', 'L04-O2', 'L04-O3']) assert.ok(ids(lesson04).includes(id), id);
  for (const id of ['L06-O1', 'L06-O2', 'L06-O3', 'L06-O4']) assert.ok(ids(lesson06).includes(id), id);
});

console.log('# validation rejects');
const rejects = (mutate, re, label) => t('rejects ' + label, () => {
  const s = clone(seg04); mutate(s);
  const errs = VC.validateSegment(s, undefined, '04');
  assert.ok(errs.length > 0, 'no error reported');
  assert.ok(errs.some((e) => re.test(e)), 'expected ' + re + ' in ' + JSON.stringify(errs));
});
rejects((s) => { s.videoId = 'dQw4w9WgXcQ'; }, /videoId must be ""/, 'non-empty videoId (third-party media)');
rejects((s) => { s.synthetic = false; }, /synthetic must be true/, 'non-synthetic segment');
rejects((s) => { s.media = { src: 'x.webm' }; }, /media must be null/, 'media object');
rejects((s) => { s.provider = 'vimeo'; }, /provider/, 'provider outside schema enum');
rejects((s) => { delete s.verified; }, /verified: required/, 'missing required schema field');
rejects((s) => { s.verified = 'yes'; }, /verified/, 'verified not null/object');
rejects((s) => { s.checkpoints[0].at = 99; }, /outside \[start,end\]/, 'checkpoint past end');
rejects((s) => { s.checkpoints.push({ at: 30, itemId: 'NOPE' }); }, /NOPE has no item/, 'checkpoint without item');
rejects((s) => { s.items['L04-S1-C1'].correct = 3; }, /correct must index an option/, 'correct index out of range');
rejects((s) => { s.items['L04-S1-C1'].options = ['only']; }, /at least two text options/, 'single option');
rejects((s) => { s.transcript.reverse(); }, /strictly increasing/, 'unsorted transcript');
rejects((s) => { s.fallback.kind = 'iframe'; }, /text-lesson/, 'non text-lesson fallback');
rejects((s) => { s.checkpoints = []; }, /at least one checkpoint/, 'no checkpoints');
rejects((s) => { s.end = 0; }, /end must be greater/, 'end not after start');
t('rejects lesson mismatch', () => {
  const errs = VC.validateSegment(clone(seg04), undefined, '06');
  assert.ok(errs.some((e) => /lessonId must be "06"/.test(e)));
});
t('rejects duplicate segment ids and duplicate item ids across segments', () => {
  const r = VC.validateSegments([clone(seg04), clone(seg04)], undefined, '04');
  assert.ok(!r.valid); assert.ok(r.errors.some((e) => /duplicate segment id L04-S1/.test(e)));
  assert.ok(r.errors.some((e) => /item id L04-S1-C1 used in two segments/.test(e)));
});
t('rejects empty or non-array segments', () => {
  assert.strictEqual(VC.validateSegments([], undefined, '04').valid, false);
  assert.strictEqual(VC.validateSegments(null, undefined, '04').valid, false);
});

console.log('# engine: gates, no skipping, answers');
const cpIds = (s) => s.checkpoints.map((c) => c.itemId);
t('timeline stops at each transcript step and at the first checkpoint', () => {
  let st = { t: 0, passed: {} };
  st = E.advance(seg04, st); assert.strictEqual(st.t, 10);
  st = E.advance(seg04, st); assert.strictEqual(st.t, 20);
  assert.strictEqual(E.gateFor(seg04, st).itemId, 'L04-S1-C1');
});
t('no movement past an unanswered checkpoint (gate blocks advance)', () => {
  const st = { t: 20, passed: {} };
  assert.strictEqual(E.nextStop(seg04, st), 20);
  assert.strictEqual(E.advance(seg04, st), st);
  assert.strictEqual(E.isDone(seg04, st), false);
});
t('wrong answer: no state change, evidence correct=false, gate stays', () => {
  const st = { t: 20, passed: {} };
  const r = E.answer(seg04, st, '04', 'L04-S1-C1', 1, 555);
  assert.strictEqual(r.ok, true); assert.strictEqual(r.correct, false);
  assert.strictEqual(r.state, st);
  assert.deepStrictEqual(r.evidence, { lessonId: '04', segmentId: 'L04-S1', checkpointId: 'L04-S1-C1', correct: false, at: 555 });
  assert.strictEqual(E.advance(seg04, r.state).t, 20);
});
t('correct answer releases the gate and advances to the next step', () => {
  let st = { t: 20, passed: {} };
  const r = E.answer(seg04, st, '04', 'L04-S1-C1', 0, 7);
  assert.strictEqual(r.correct, true); assert.strictEqual(r.state.passed['L04-S1-C1'], true);
  assert.strictEqual(r.evidence.correct, true); assert.strictEqual(r.evidence.at, 7);
  st = E.advance(seg04, r.state); assert.strictEqual(st.t, 30);
});
t('answers are refused unless the checkpoint is the active gate', () => {
  assert.strictEqual(E.answer(seg04, { t: 10, passed: {} }, '04', 'L04-S1-C1', 0, 1).reason, 'not-active');
  assert.strictEqual(E.answer(seg04, { t: 20, passed: {} }, '04', 'L04-S1-C2', 0, 1).reason, 'not-active');
  assert.strictEqual(E.answer(seg04, { t: 20, passed: {} }, '04', 'L04-S1-C1', undefined, 1).reason, 'no-choice');
});
t('whole segment with a wrong-then-right answer per checkpoint reaches done, never past a gate', () => {
  let st = { t: 0, passed: {} };
  const evidence = [];
  let guard = 0;
  while (!E.isDone(seg04, st) && guard++ < 200) {
    const g = E.gateFor(seg04, st);
    if (g) {
      const w = E.answer(seg04, st, '04', g.itemId, (seg04.items[g.itemId].correct + 1) % 3, 1); evidence.push(w.evidence);
      assert.strictEqual(E.advance(seg04, w.state).t, st.t, 'wrong answer must not move');
      const r = E.answer(seg04, st, '04', g.itemId, seg04.items[g.itemId].correct, 2); evidence.push(r.evidence);
      st = r.state;
    } else {
      const before = st.t;
      st = E.advance(seg04, st);
      const pend = E.pendingCps(seg04, st.passed);
      if (pend.length) assert.ok(st.t <= pend[0].at, 'passed an unanswered checkpoint');
      assert.ok(st.t > before || E.isDone(seg04, st));
    }
  }
  assert.ok(E.isDone(seg04, st), 'segment not finished');
  assert.strictEqual(st.t, 50);
  assert.deepStrictEqual(evidence.map((e) => e.correct), [false, true, false, true]);
  assert.deepStrictEqual(cpIds(seg04).every((id) => st.passed[id]), true);
});
t('retreat is always allowed and never raises the timeline', () => {
  const st = { t: 20, passed: {} };
  const back = E.retreat(seg04, st);
  assert.strictEqual(back.t, 10);
  assert.strictEqual(E.retreat(seg04, { t: 0, passed: {} }).t, 0);
  assert.strictEqual(E.advance(seg04, back).t, 20, 'gate returns when the learner moves forward again');
});
t('lesson-wide passed map: answered checkpoints do not block a second segment', () => {
  const st = { t: 0, passed: { 'L04-S1-C1': true, 'L04-S1-C2': true } };
  assert.strictEqual(E.gateFor(seg04, st), null);
  assert.strictEqual(E.isDone(seg04, Object.assign({}, st, { t: 50 })), true);
});

console.log('# resume');
t('resume clamps a saved position to the first unanswered checkpoint', () => {
  assert.strictEqual(E.resumeT(seg04, {}, 40), 20);
  assert.strictEqual(E.resumeT(seg04, { 'L04-S1-C1': true }, 40), 40);
  assert.strictEqual(E.resumeT(seg04, { 'L04-S1-C1': true }, 50), 45);
});
t('resume sanitises junk positions', () => {
  assert.strictEqual(E.resumeT(seg04, {}, -5), 0);
  assert.strictEqual(E.resumeT(seg04, {}, NaN), 0);
  assert.strictEqual(E.resumeT(seg04, {}, '20'), 0);
  assert.strictEqual(E.resumeT(seg04, {}, 999), 20);
});

console.log('# storage');
const mem = () => VC.storage.memoryStore();
t('key is producer-academy-video-v1', () => { assert.strictEqual(VC.KEY, 'producer-academy-video-v1'); });
t('write then read keeps other lessons intact', () => {
  const s = mem();
  assert.ok(VC.storage.writeStore(s, '06', { segmentId: 'L06-S1', t: 12, passed: {}, done: {} }).ok);
  assert.ok(VC.storage.writeStore(s, '04', { segmentId: 'L04-S1', t: 20, passed: { 'L04-S1-C1': true }, done: {} }).ok);
  const r = VC.storage.readStore(s);
  assert.ok(r.ok); assert.strictEqual(r.data.v, 1);
  assert.strictEqual(r.data.lessons['06'].segmentId, 'L06-S1');
  assert.strictEqual(r.data.lessons['04'].passed['L04-S1-C1'], true);
  assert.strictEqual(s.getItem(VC.KEY).length > 0, true);
});
t('corrupt JSON is reported and not overwritten', () => {
  const s = mem(); s.setItem(VC.KEY, '{not json');
  const w = VC.storage.writeStore(s, '04', { segmentId: 'L04-S1', t: 0, passed: {}, done: {} });
  assert.strictEqual(w.ok, false); assert.match(w.error, /not valid JSON/);
  assert.strictEqual(s.getItem(VC.KEY), '{not json');
});
t('unexpected shape and unknown version are not overwritten', () => {
  const s = mem(); s.setItem(VC.KEY, JSON.stringify({ v: 9, lessons: {} }));
  assert.strictEqual(VC.storage.readStore(s).ok, false);
  s.setItem(VC.KEY, '[1,2]');
  assert.strictEqual(VC.storage.readStore(s).ok, false);
  assert.strictEqual(VC.storage.writeStore(s, '04', {}).ok, false);
});
t('quota or blocked storage reports an error instead of throwing', () => {
  const s = mem(); s.setItem = () => { throw new Error('QuotaExceeded'); };
  const w = VC.storage.writeStore(s, '04', { segmentId: 'L04-S1', t: 0, passed: {}, done: {} });
  assert.strictEqual(w.ok, false); assert.match(w.error, /could not be saved/);
});
t('unreadable storage reports an error', () => {
  const r = VC.storage.readStore({ getItem() { throw new Error('denied'); } });
  assert.strictEqual(r.ok, false);
});

console.log('# mount argument checks (DOM paths are covered by tests/browser/video.cjs)');
t('mount requires an element', () => {
  assert.throws(() => VC.mount(null, { lessonId: '04', segments: [] }), TypeError);
});
t('UMD exports the documented surface', () => {
  for (const k of ['mount', 'validateSegment', 'validateSegments', 'engine', 'storage', 'KEY', 'SCHEMA']) assert.ok(k in VC, k);
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
