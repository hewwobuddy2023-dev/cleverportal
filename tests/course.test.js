#!/usr/bin/env node
'use strict';
// Course manifest + search tests.  Run: node tests/course.test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const course = JSON.parse(fs.readFileSync(path.join(root, 'app/data/course.json'), 'utf8'));
const cur = JSON.parse(fs.readFileSync(path.join(root, 'curriculum.json'), 'utf8'));
const engine = require(path.join(root, 'labs/engine.js'));
const AcademySearch = require(path.join(root, 'app/search/search.js'));
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('FAIL  ' + name + '\n      ' + e.message); } }
const stages = Object.fromEntries(course.stages.map(s => [s.id, s]));

console.log('# course manifest');
t('all 72 legacy ids appear exactly once across stages', () => {
  const all = course.stages.flatMap(s => s.legacyIds);
  assert.strictEqual(all.length, 72);
  assert.deepStrictEqual([...new Set(all)].sort(), cur.map(l => l.id).sort());
  assert.strictEqual(Object.keys(course.crosswalk).length, 72);
  cur.forEach(l => { assert.ok(stages[course.crosswalk[l.id].stageId].legacyIds.includes(l.id), l.id); assert.ok(course.lessons[l.id], l.id); });
  assert.strictEqual(course.lessonOrder.length, 72);
});
t('15 core stages (S1..S4) and 7 electives, core/elective flags consistent', () => {
  assert.strictEqual(course.stages.filter(s => s.required).length, 15);
  assert.strictEqual(course.stages.filter(s => !s.required).length, 7);
  course.stages.forEach(s => assert.strictEqual(s.track, s.required ? 'core' : 'elective'));
  assert.strictEqual(course.semesters.length, 4);
  assert.strictEqual(course.semesters.flatMap(s => s.stageIds).length, 15);
});
t('stage parents exist, core stages depend only on core, graph acyclic', () => {
  course.stages.forEach(s => s.parents.forEach(p => { assert.ok(stages[p], s.id + ' -> ' + p); if (s.required) assert.ok(stages[p].required, 'core ' + s.id + ' depends on elective'); }));
  const state = {};
  (function visit() { const go = id => { if (state[id] === 1) throw new Error('cycle at ' + id); if (state[id] === 2) return; state[id] = 1; stages[id].parents.forEach(go); state[id] = 2; }; course.stages.forEach(s => go(s.id)); })();
  assert.strictEqual(stages['S1-SETUP'].parents.length, 0);
  assert.deepStrictEqual(stages['E-WRITING'].parents.sort(), ['E-HARMONY', 'E-LITERACY']);
});
t('every stage has evidence text, outcome and title; ids unique', () => {
  assert.strictEqual(new Set(course.stages.map(s => s.id)).size, course.stages.length);
  course.stages.forEach(s => { assert.ok(s.performanceEvidence.length > 30, s.id); assert.ok(s.outcome.length > 20, s.id); assert.ok(s.title, s.id); });
  const md = fs.readFileSync(path.join(root, 'docs/academy-research/curriculum.md'), 'utf8');
  course.stages.forEach(s => assert.ok(md.includes(s.performanceEvidence), 'evidence not verbatim for ' + s.id));
});
t('labs referenced exist in labs/engine.js scenarios and match scenario lessons', () => {
  const sc = engine.scenarios;
  Object.values(course.lessons).forEach(l => l.labs.forEach(id => { assert.ok(sc[id], id); assert.strictEqual(sc[id].lesson, l.id); }));
  course.stages.forEach(s => s.labs.forEach(id => assert.ok(sc[id], id)));
  assert.deepStrictEqual(Object.values(course.lessons).flatMap(l => l.labs).sort(), Object.keys(sc).sort(), 'every lab mapped once');
});
t('minutes: stage sums match curriculum.json and totals are sane', () => {
  course.stages.forEach(s => { assert.strictEqual(s.estimatedMinutes, s.legacyIds.reduce((a, i) => a + cur.find(l => l.id === i).minutes, 0)); assert.ok(s.estimatedMinutes >= 45 && s.estimatedMinutes <= 600, s.id + ' ' + s.estimatedMinutes); });
  const sum = course.stages.reduce((a, s) => a + s.estimatedMinutes, 0);
  assert.strictEqual(sum, cur.reduce((a, l) => a + l.minutes, 0));
  assert.strictEqual(course.totals.minutes, sum);
  assert.ok(sum > 3000 && sum < 8000);
});
t('objectives: 2-4 per lesson, ids Lnn-On, non-empty and unique', () => {
  const seen = new Set();
  Object.values(course.lessons).forEach(l => {
    assert.ok(l.objectives.length >= 2 && l.objectives.length <= 4, l.id);
    l.objectives.forEach((o, i) => { assert.strictEqual(o.id, `L${l.id}-O${i + 1}`); assert.ok(o.text.trim().length > 12, o.id); assert.ok(!seen.has(o.id)); seen.add(o.id); });
    assert.ok(l.aliases.length >= 3, 'aliases ' + l.id);
  });
});
t('elective placement keeps advanced lessons out of core', () => {
  [['13', 'E-HARMONY'], ['54', 'E-WRITING'], ['64', 'E-SYNTHESIS'], ['37', 'E-SWITCH'], ['67', 'E-ENGINEERING'], ['49', 'E-LITERACY'], ['17', 'S2-LAYERS'], ['63', 'S4-EVIDENCE'], ['69', 'S3-DELIVERY'], ['70', 'S3-DELIVERY']].forEach(([id, st]) => assert.strictEqual(course.crosswalk[id].stageId, st, id));
});

console.log('# search');
const search = AcademySearch.create({ course, curriculum: cur });
const top = (q, n) => search.query(q).slice(0, n || 3).map(r => r.lessonId);
t('index covers 72 lessons', () => assert.strictEqual(search.size, 72));
t('synonym lookup finds the right lesson', () => {
  [['compressor', '41'], ['sidechain', '42'], ['ducking', '42'], ['eq', '40'], ['hi-hat roll', '03'], ['adsr', '28'], ['reverb', '34'], ['mono compatibility', '43'], ['perreo', '63'], ['sub bass', '31'], ['latency', '45'], ['wobble', '30'], ['sampling', '33'], ['circle of fifths', '51']]
    .forEach(([q, id]) => assert.ok(top(q, 3).includes(id), `${q} -> ${top(q, 3)} expected ${id}`));
  assert.strictEqual(top('compressor', 1)[0], '41');
  assert.strictEqual(top('sidechain', 1)[0], '42');
});
t('ranking: exact term > prefix > alias > body token', () => {
  const r = search.query('filters'); assert.strictEqual(r[0].lessonId, '29'); // stemmed exact title word
  const ex = search.query('compression')[0], pre = search.query('compres')[0], al = search.query('compressor')[0];
  assert.strictEqual(ex.lessonId, '41'); assert.ok(ex.score > pre.score, 'exact>prefix'); assert.ok(pre.score > al.score, 'prefix>alias');
  const body = search.query('mono').find(r => r.matchedOn === 'body'); if (body) assert.ok(body.score < al.score);
  assert.ok(search.query('triad')[0].score > search.query('triad').slice(-1)[0].score || search.query('triad').length === 1);
});
t('result shape is flat and mobile-friendly', () => {
  const r = search.query('bass');
  assert.ok(r.length > 0 && r.length <= 20);
  r.forEach(x => {
    assert.deepStrictEqual(Object.keys(x).sort(), ['lessonId', 'matchedOn', 'minutes', 'objective', 'required', 'score', 'snippet', 'stageId', 'stageTitle', 'title']);
    assert.ok(x.title.length <= 80 && x.snippet.length <= 140 && x.objective.length <= 140 && x.stageTitle.length <= 60);
    assert.strictEqual(typeof x.score, 'number'); assert.ok(stages[x.stageId]);
  });
  assert.deepStrictEqual(search.query(''), []); assert.deepStrictEqual(search.query('zzqxv'), []);
  assert.ok(search.query('bass', { limit: 3 }).length <= 3);
  assert.ok(search.query('bass', { stageId: 'S2-PATCH' }).every(x => x.stageId === 'S2-PATCH'));
});
t('works without curriculum.json (small index)', () => assert.ok(AcademySearch.create({ course }).query('compressor').some(r => r.lessonId === '41')));
t('no answer keys in the index or in any snippet', () => {
  const text = search.indexedText().join('\n'), lower = text.toLowerCase();
  const nonKey = new Set(); // all prose that is legitimately indexed
  const proseOf = l => ['title', 'body', 'detail', 'lecture', 'worked', 'assignment', 'exercise'].map(f => l[f] || '').join('\n').toLowerCase();
  const meta = Object.values(course.lessons).map(l => [l.title, ...l.aliases, ...l.objectives.map(o => o.text), ...l.headings, ...Object.keys(l.glossary), ...Object.values(l.glossary)].join('\n').toLowerCase()).join('\n');
  const prose = cur.map(proseOf).join('\n') + '\n' + meta; // public lesson text: not a key
  let checked = 0;
  cur.forEach(l => [...l.questions, ...(l.examQuestions || [])].forEach(q => {
    assert.ok(!lower.includes(q.q.toLowerCase()), 'question stem indexed: ' + q.q);
    if (q.explanation.length > 20) assert.ok(!lower.includes(q.explanation.toLowerCase()), 'explanation indexed: ' + q.explanation.slice(0, 40));
    q.options.forEach(o => { if (o.length >= 12 && !prose.includes(o.toLowerCase())) { checked++; assert.ok(!lower.includes(o.toLowerCase()), 'option text indexed: ' + o); } });
  }));
  assert.ok(checked > 100, 'enough key-unique options checked: ' + checked);
  // snippets/objectives from many queries never contain a key-unique correct option
  const uniq = [];
  cur.forEach(l => [...l.questions, ...(l.examQuestions || [])].forEach(q => { if (q.correct.length >= 12 && !prose.includes(q.correct.toLowerCase())) uniq.push(q.correct.toLowerCase()); }));
  const qs = ['bass', 'eq', 'chord', 'compressor', 'delay', 'scale', 'mix', 'stereo', 'filter', 'hook', 'rhythm', 'midi', 'sample', 'loop', 'kick', 'voicing', 'phase', 'melody', 'tempo', 'export', 'reference', 'rights', 'wavetable', 'mic'];
  qs.concat(course.lessonOrder.map(id => course.lessons[id].title)).forEach(q => search.query(q, { limit: 50 }).forEach(r => uniq.forEach(u => { assert.ok(!(r.snippet + ' ' + r.objective + ' ' + r.title).toLowerCase().includes(u), `leak of "${u}" via "${q}"`); })));
  assert.ok(uniq.length > 50);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
