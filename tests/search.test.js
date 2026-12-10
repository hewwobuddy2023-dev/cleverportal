#!/usr/bin/env node
'use strict';
// Search facets + bookmark cursor. Run: node tests/search.test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const course = JSON.parse(fs.readFileSync(path.join(root, 'app/data/course.json'), 'utf8'));
const cur = JSON.parse(fs.readFileSync(path.join(root, 'curriculum.json'), 'utf8'));
const AcademySearch = require(path.join(root, 'app/search/search.js'));
const s = AcademySearch.create({ course, curriculum: cur });
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('FAIL  ' + name + '\n      ' + e.message); } }

console.log('# search facets');
t('query() unchanged: same results as page() first page ordering, no lessonType key', () => {
  const q = s.query('bass', { limit: 100 }), p = s.page('bass', { pageSize: 100 });
  assert.deepStrictEqual(q.map(x => x.lessonId), p.results.map(x => x.lessonId));
  q.forEach(x => assert.ok(!('lessonType' in x)));
  p.results.forEach(x => assert.ok(['lab', 'demo', 'reading', 'lesson'].includes(x.lessonType)));
});
t('legacy opts stageId / requiredOnly still work', () => {
  const all = s.query('mix', { limit: 100 });
  const stg = all[0].stageId;
  assert.ok(s.query('mix', { stageId: stg, limit: 100 }).every(x => x.stageId === stg));
  assert.ok(s.query('mix', { requiredOnly: true, limit: 100 }).every(x => x.required));
});
t('stage facet filters and counts', () => {
  const p = s.page('mix', { pageSize: 100 }), ids = Object.keys(p.facets.stage);
  assert.strictEqual(Object.values(p.facets.stage).reduce((a, b) => a + b, 0), p.total);
  const f = s.page('mix', { stages: [ids[0]], pageSize: 100 });
  assert.strictEqual(f.total, p.facets.stage[ids[0]]);
  assert.ok(f.results.every(x => x.stageId === ids[0]));
  assert.deepStrictEqual(f.facets.stage, p.facets.stage, 'stage counts ignore the stage filter itself');
});
t('required / elective facet', () => {
  const all = s.page('sound', { pageSize: 100 });
  const req = s.page('sound', { track: 'required', pageSize: 100 }), el = s.page('sound', { track: 'elective', pageSize: 100 });
  assert.ok(req.results.every(x => x.required) && el.results.every(x => !x.required));
  assert.strictEqual(req.total + el.total, all.total);
  assert.strictEqual(all.facets.track.required, req.total);
  assert.strictEqual(all.facets.track.elective, el.total);
});
t('lesson-type facet (lab) ', () => {
  const all = s.page('mix', { pageSize: 100 }), labs = s.page('mix', { lessonTypes: ['lab'], pageSize: 100 });
  assert.ok(labs.results.every(x => x.lessonType === 'lab' && course.lessons[x.lessonId].labs.length > 0));
  assert.strictEqual(labs.total, all.facets.type.lab || 0);
});
t('combined facets intersect; impossible combo gives empty with zero cursor', () => {
  const p = s.page('mix', { track: 'elective', lessonTypes: ['nonexistent'] });
  assert.strictEqual(p.total, 0); assert.strictEqual(p.nextCursor, null);
});
console.log('# bookmark cursor');
t('pages are disjoint, ordered and complete', () => {
  const full = s.page('the', { pageSize: 100 }).results.map(x => x.lessonId);
  const q = 'sound'; const ref = s.page(q, { pageSize: 100 }).results.map(x => x.lessonId);
  assert.ok(ref.length > 6);
  let got = [], c = null, n = 0;
  do { const p = s.page(q, { pageSize: 5, cursor: c }); got = got.concat(p.results.map(x => x.lessonId)); c = p.nextCursor; n++; } while (c && n < 100);
  assert.deepStrictEqual(got, ref); assert.ok(full.length >= 0);
});
t('bookmark(q, result) resumes strictly after that result', () => {
  const q = 'sound', ref = s.page(q, { pageSize: 100 }).results, mark = ref[2];
  const c = s.bookmark(q, mark), p = s.page(q, { pageSize: 100, cursor: c });
  assert.deepStrictEqual(p.results.map(x => x.lessonId), ref.slice(3).map(x => x.lessonId));
});
t('cursor for a different query is ignored (restarts at top); garbage cursors are safe', () => {
  const ref = s.page('sound', { pageSize: 3 }).results.map(x => x.lessonId);
  const c = s.bookmark('mix', s.page('mix').results[1]);
  assert.deepStrictEqual(s.page('sound', { pageSize: 3, cursor: c }).results.map(x => x.lessonId), ref);
  ['', 'x', '1|2', null, 42, 'a|b|c', 'NaN|01|zz'].forEach(g => assert.deepStrictEqual(s.page('sound', { pageSize: 3, cursor: g }).results.map(x => x.lessonId), ref));
});
t('cursor with facets: resumes inside the filtered list', () => {
  const o = { track: 'required', pageSize: 100 }, ref = s.page('sound', o).results;
  const p = s.page('sound', Object.assign({}, o, { cursor: s.bookmark('sound', ref[1]) }));
  assert.deepStrictEqual(p.results.map(x => x.lessonId), ref.slice(2).map(x => x.lessonId));
});
t('cursor of a result removed by a filter still resumes at the right place', () => {
  const ref = s.page('sound', { pageSize: 100 }).results, mark = ref.find(x => !x.required);
  if (!mark) return;
  const p = s.page('sound', { track: 'required', pageSize: 100, cursor: s.bookmark('sound', mark) });
  const want = ref.filter(x => x.required && (x.score < mark.score || (x.score === mark.score && x.lessonId > mark.lessonId)));
  assert.deepStrictEqual(p.results.map(x => x.lessonId), want.map(x => x.lessonId));
});
t('cursor is query-case/whitespace tolerant and carries no answer text', () => {
  const r = s.page('Sound', { pageSize: 2 }); assert.ok(/^[0-9.]+\|[0-9A-Za-z-]+\|[0-9a-z]+$/.test(r.nextCursor));
  assert.deepStrictEqual(s.page('  sound ', { pageSize: 2, cursor: r.nextCursor }).results.length > 0, true);
});
t('empty query: no results, no cursor', () => { const p = s.page('', {}); assert.deepStrictEqual([p.total, p.nextCursor], [0, null]); });
t('module-level init/page/bookmark wrappers', () => {
  assert.throws(() => AcademySearch.page('x'), /init/);
  AcademySearch.init({ course, curriculum: cur });
  const p = AcademySearch.page('sound', { pageSize: 2 }); assert.ok(AcademySearch.bookmark('sound', p.results[0]));
});
console.log('# glossary and heading index');
const gloss = JSON.parse(fs.readFileSync(path.join(root, 'app/data/glossary.json'), 'utf8'));
const sg = AcademySearch.create({ course, curriculum: cur, glossary: gloss });
t('glossary facet: page() counts glossary vs lesson hits, which sum to total', () => {
  const p = sg.page('pitch', { pageSize: 100 });
  assert.strictEqual(p.facets.match.glossary + p.facets.match.lesson, p.total);
  assert.ok(p.facets.match.glossary >= 1);
});
t('match facet filters to glossary hits and to lesson hits; counts ignore own filter', () => {
  const all = sg.page('pitch', { pageSize: 100 });
  const g = sg.page('pitch', { match: ['glossary'], pageSize: 100 }), l = sg.page('pitch', { match: 'lesson', pageSize: 100 });
  assert.ok(g.results.length > 0 && g.results.every(x => x.matchedOn === 'glossary'));
  assert.ok(l.results.every(x => x.matchedOn !== 'glossary'));
  assert.strictEqual(g.total + l.total, all.total);
  assert.deepStrictEqual(g.facets.match, all.facets.match);
});
t('glossary hit shows "Glossary: term" context with the defining sentence and opens its lesson', () => {
  const r = sg.query('pitch', { limit: 5 })[0];
  assert.strictEqual(r.lessonId, '01');
  assert.strictEqual(r.matchedOn, 'glossary');
  assert.ok(r.snippet.startsWith('Glossary: Pitch: Pitch is a perceptual property'), r.snippet);
  assert.ok(r.snippet.length <= 140);
});
t('derived glossary terms are searchable (lesson 51 "circle", lesson 45 "Nyquist")', () => {
  assert.strictEqual(sg.query('circle', { limit: 3 })[0].lessonId, '51');
  assert.ok(sg.query('nyquist', { limit: 3 }).some(r => r.lessonId === '45'));
});
t('derived headings (resource / demo titles) are searchable at lower weight than titles', () => {
  const hit = sg.query('ableton', { limit: 50 }).find(r => r.lessonId === '01');
  assert.ok(hit, 'resource title "Ableton" should find lesson 01');
  assert.ok(hit.score < sg.query('pitch', { limit: 1 })[0].score);
});
t('without glossary argument (old callers) results still work; pilot glossary stays indexed', () => {
  const old = AcademySearch.create({ course, curriculum: cur });
  assert.strictEqual(old.query('compressor', { limit: 1 })[0].lessonId, '41');
  assert.strictEqual(old.page('sound', { pageSize: 5 }).facets.match.lesson + old.page('sound', { pageSize: 5 }).facets.match.glossary, old.page('sound', { pageSize: 5 }).total);
  assert.ok(!old.query('circle', { limit: 50 }).some(r => r.lessonId === '51' && r.matchedOn === 'glossary'), 'derived terms need the glossary argument');
});
t('glossary and headings never add question or option text to the index', () => {
  const text = sg.indexedText().join('\n').toLowerCase();
  cur.forEach(l => (l.questions || []).forEach(q => assert.ok(!text.includes(q.q.toLowerCase()), 'stem indexed: ' + q.q)));
});
console.log('# scope (T-15): all / stage / lesson / notes');
t('scope "all" and an unknown scope value give the same page as no scope', () => {
  const base = s.page('sound', { pageSize: 100 });
  assert.deepStrictEqual(s.page('sound', { scope: 'all', pageSize: 100 }), base);
  assert.deepStrictEqual(s.page('sound', { scope: 'whatever', pageSize: 100 }), base);
});
t('scope "lesson" keeps only the current lesson and its counts match the unscoped list', () => {
  const ref = s.page('sound', { pageSize: 100 }).results, lid = ref[0].lessonId;
  const p = s.page('sound', { scope: 'lesson', scopeLessonId: lid, pageSize: 100 });
  assert.deepStrictEqual(p.results.map(x => x.lessonId), ref.filter(x => x.lessonId === lid).map(x => x.lessonId));
  assert.strictEqual(p.total, p.results.length);
  assert.strictEqual(Object.values(p.facets.stage).reduce((a, b) => a + b, 0), p.total);
});
t('scope "stage" keeps only the current stage, with the stage facet narrowed to it', () => {
  const ref = s.page('sound', { pageSize: 100 }).results, sid = ref[0].stageId;
  const p = s.page('sound', { scope: 'stage', scopeStageId: sid, pageSize: 100 });
  assert.ok(p.results.length > 0 && p.results.every(x => x.stageId === sid));
  assert.strictEqual(p.total, ref.filter(x => x.stageId === sid).length);
  assert.deepStrictEqual(Object.keys(p.facets.stage), [sid]);
  assert.strictEqual(p.facets.stage[sid], p.total);
});
t('scope with no context gives no hits (never falls back to the whole course)', () => {
  const a = s.page('sound', { scope: 'stage', pageSize: 100 }), b = s.page('sound', { scope: 'lesson', pageSize: 100 });
  assert.deepStrictEqual([a.total, a.results.length, a.nextCursor], [0, 0, null]);
  assert.deepStrictEqual([b.total, b.results.length, b.nextCursor], [0, 0, null]);
  assert.deepStrictEqual(s.query('sound', { scope: 'stage', limit: 50 }), []);
});
t('scope combines with other facets (stage scope and a different stage facet is empty)', () => {
  const ref = s.page('sound', { pageSize: 100 }).results, sid = ref[0].stageId;
  const other = course.stages.map(x => x.id).find(x => x !== sid);
  const p = s.page('sound', { scope: 'stage', scopeStageId: sid, stageId: other, pageSize: 100 });
  assert.strictEqual(p.total, 0);
});
t('scoped pagination walks the same list as the unpaged scoped result (cursor still works)', () => {
  const sid = s.page('sound', { pageSize: 100 }).results[0].stageId, o = { scope: 'stage', scopeStageId: sid };
  const ref = s.page('sound', Object.assign({ pageSize: 100 }, o)).results.map(x => x.lessonId);
  let got = [], c = null, n = 0;
  do { const p = s.page('sound', Object.assign({ pageSize: 1, cursor: c }, o)); got = got.concat(p.results.map(x => x.lessonId)); c = p.nextCursor; n++; } while (c && n < 100);
  assert.ok(ref.length >= 1);
  assert.deepStrictEqual(got, ref);
});
const NOTES = [
  { target: '06', text: 'Compressor threshold was too low on the drum bus, so I raised it. Then I checked the meter.' },
  { target: '06', text: 'Nothing relevant to report today.' },
  { target: '06', text: 'Second note about the threshold of the sidechain input.' },
  { target: '99', text: 'Compressor note for a lesson that does not exist.' },
  { target: '01', text: '' }
];
t('notes scope: one hit per lesson, only the learner notes, unknown lesson ids ignored', () => {
  const p = s.page('compressor', { scope: 'notes', notes: NOTES });
  assert.deepStrictEqual(p.results.map(x => x.lessonId), ['06']);
  assert.strictEqual(p.total, 1);
  assert.strictEqual(p.results[0].matchedOn, 'note');
  assert.ok(/Compressor threshold/.test(p.results[0].snippet), p.results[0].snippet);
  assert.ok(p.results[0].snippet.length <= 140);
});
t('notes scope: prefix words match, every query word must match (no stop-word-only queries)', () => {
  assert.strictEqual(s.page('compress', { scope: 'notes', notes: NOTES }).total, 1);
  assert.strictEqual(s.page('threshold drum', { scope: 'notes', notes: NOTES }).total, 1);
  assert.strictEqual(s.page('threshold kick', { scope: 'notes', notes: NOTES }).total, 0);
  assert.strictEqual(s.page('the', { scope: 'notes', notes: NOTES }).total, 0);
  assert.strictEqual(s.page('', { scope: 'notes', notes: NOTES }).total, 0);
});
t('notes scope: no notes, no facets, no cursor; query() honours the scope too', () => {
  const none = s.page('compressor', { scope: 'notes', notes: [] });
  assert.deepStrictEqual([none.total, none.results.length, none.nextCursor, none.cursor], [0, 0, null, null]);
  const p = s.page('threshold', { scope: 'notes', notes: NOTES, pageSize: 1 });
  assert.deepStrictEqual(p.facets.match, { glossary: 0, lesson: 0 });
  assert.strictEqual(p.nextCursor, null);
  assert.deepStrictEqual(s.query('compressor', { scope: 'notes', notes: NOTES }).map(x => x.lessonId), ['06']);
});
t('notes scope never returns lesson text that is not in a note', () => {
  const p = s.page('sound', { scope: 'notes', notes: NOTES });
  assert.strictEqual(p.total, 0, 'lesson body text is not a note hit');
});
console.log('# video text (T-28)');
const VID = ['04', '06'].map(id => JSON.parse(fs.readFileSync(path.join(root, 'content/video/lesson-' + id + '.json'), 'utf8')));
const LABEL = 'Text lesson segment (not a transcript): ';
const sv = AcademySearch.create({ course, curriculum: cur, video: VID });
t('no video argument: transcript-only word has no hit (index unchanged without video)', () => {
  assert.strictEqual(s.query('diagnostic', { limit: 100 }).length, 0);
});
t('transcript-only phrase returns the lesson as matchedOn video with the not-a-transcript label', () => {
  const r = sv.query('diagnostic', { limit: 100 });
  assert.deepStrictEqual(r.map(x => x.lessonId).sort(), ['04', '06']);
  r.forEach(x => { assert.strictEqual(x.matchedOn, 'video'); assert.ok(x.snippet.indexOf(LABEL) === 0, x.snippet); assert.ok(x.snippet.length <= 140); });
  assert.ok(/Synthetic diagnostic/.test(r[0].snippet) || /Synthetic diagnostic/.test(r[1].snippet));
});
t('video hit keeps the same item keys as a lesson hit (no extra fields)', () => {
  assert.deepStrictEqual(Object.keys(sv.query('diagnostic', { limit: 1 })[0]).sort(), Object.keys(s.query('bass', { limit: 1 })[0]).sort());
});
t('body text outranks a video-only match; ordinary queries keep their results when video is added', () => {
  const before = s.query('bass', { limit: 100 }).map(x => x.lessonId + x.matchedOn), after = sv.query('bass', { limit: 100 }).map(x => x.lessonId + x.matchedOn);
  assert.deepStrictEqual(after, before);
  const vb = sv.query('bass', { limit: 100 }); assert.ok(vb.length > 0 && vb.every(x => x.matchedOn !== 'video' || !s.query('bass', { limit: 100 }).some(y => y.lessonId === x.lessonId)), 'a lesson with a body match is not relabelled as video');
  assert.ok(sv.query('fader', { limit: 100 }).some(x => x.lessonId === '06' && x.matchedOn === 'video'));
});
t('answers, options and explanations are never indexed', () => {
  const text = sv.indexedText().join('\n');
  ['A unique pattern on the target clip stops that.', 'The fader position alone', 'Exactly two seconds, always', 'An octave is twelve semitones'].forEach(a => assert.ok(text.indexOf(a) < 0, a));
  assert.ok(text.indexOf('Synthetic diagnostic.') >= 0, 'transcript text is indexed');
});
t('video facet counts as lesson text, glossary filter excludes it, lesson scope keeps only that lesson', () => {
  const p = sv.page('diagnostic', { pageSize: 100 });
  assert.strictEqual(p.total, 2); assert.strictEqual(p.facets.match.lesson, 2); assert.strictEqual(p.facets.match.glossary, 0);
  assert.strictEqual(sv.page('diagnostic', { match: 'glossary', pageSize: 100 }).total, 0);
  const l = sv.page('diagnostic', { scope: 'lesson', scopeLessonId: '06', pageSize: 100 });
  assert.deepStrictEqual(l.results.map(x => x.lessonId), ['06']);
  assert.strictEqual(sv.page('diagnostic', { scope: 'stage', scopeStageId: 'NO-SUCH-STAGE', pageSize: 100 }).total, 0);
});
t('video hits paginate with the bookmark cursor without losing or repeating lessons', () => {
  const ref = sv.page('diagnostic', { pageSize: 100 }).results.map(x => x.lessonId);
  let got = [], c = null, n = 0;
  do { const p = sv.page('diagnostic', { pageSize: 1, cursor: c }); got = got.concat(p.results.map(x => x.lessonId)); c = p.nextCursor; n++; } while (c && n < 20);
  assert.deepStrictEqual(got, ref);
});
t('malformed or unknown video input is ignored without throwing', () => {
  const bad = AcademySearch.create({ course, curriculum: cur, video: [null, { lessonId: '04' }, { lessonId: '99', segments: [{ id: 'X', transcript: [{ text: 'diagnostic' }] }] }, { lessonId: '04', segments: [{ id: 'Y', transcript: [null, { t: 0 }] }] }] });
  assert.strictEqual(bad.query('diagnostic', { limit: 100 }).length, 0);
});
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
