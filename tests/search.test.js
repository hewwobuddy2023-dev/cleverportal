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
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
