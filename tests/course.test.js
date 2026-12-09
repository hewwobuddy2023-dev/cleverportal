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
t('labs referenced exist in labs/engine.js scenarios and match scenario lessons (plus the Score Lab-only extras)', () => {
  const sc = engine.scenarios, EXTRA = { balance: '41' };   // D-2: Score Lab-only practical with no legacy engine scenario
  Object.values(course.lessons).forEach(l => l.labs.forEach(id => { if (EXTRA[id]) { assert.strictEqual(EXTRA[id], l.id); return; } assert.ok(sc[id], id); assert.strictEqual(sc[id].lesson, l.id); }));
  course.stages.forEach(s => s.labs.forEach(id => assert.ok(sc[id] || EXTRA[id], id)));
  const all = Object.values(course.lessons).flatMap(l => l.labs);
  assert.deepStrictEqual(all.filter(id => !EXTRA[id]).sort(), Object.keys(sc).sort(), 'every legacy lab mapped once');
  assert.deepStrictEqual(all.filter(id => EXTRA[id]).sort(), Object.keys(EXTRA).sort(), 'every extra lab mapped once');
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

console.log('# objectives and item map');
const itemMap = JSON.parse(fs.readFileSync(path.join(root, 'app/data/item-map.json'), 'utf8'));
const rootItems = cur.flatMap(l => [
  ...(l.questions || []).map((q, i) => ({ lessonId: l.id, kind: 'lesson-check', itemId: `L${l.id}-C${String(i + 1).padStart(2, '0')}`, q })),
  ...(l.examQuestions || []).map((q, i) => ({ lessonId: l.id, kind: 'exam-only', itemId: `L${l.id}-X${String(i + 1).padStart(2, '0')}`, q })),
]);
const objById = {};
Object.values(course.lessons).forEach(l => l.objectives.forEach(o => { objById[o.id] = { lessonId: l.id, text: o.text }; }));
const mapped = new Map(itemMap.items.map(it => [it.itemId, it]));
t('item map: every root curriculum item (lesson checks + exam-only) appears exactly once, version 1', () => {
  assert.strictEqual(rootItems.length, 275);
  assert.strictEqual(itemMap.items.length, rootItems.length);
  assert.strictEqual(mapped.size, rootItems.length, 'duplicate itemId');
  rootItems.forEach(r => { const m = mapped.get(r.itemId); assert.ok(m, 'unmapped ' + r.itemId); assert.strictEqual(m.lessonId, r.lessonId, r.itemId); assert.strictEqual(m.kind, r.kind, r.itemId); assert.strictEqual(m.version, 1, r.itemId); });
  assert.strictEqual(itemMap.itemCount, rootItems.length);
});
t('item map: every item maps to an existing objective of its own lesson', () => {
  itemMap.items.forEach(it => {
    const o = objById[it.objectiveId];
    assert.ok(o, it.itemId + ' -> unknown objective ' + it.objectiveId);
    assert.strictEqual(o.lessonId, it.lessonId, it.itemId + ' maps outside its lesson');
    assert.ok(course.lessons[it.lessonId].objectives.some(x => x.id === it.objectiveId), it.itemId);
  });
});
t('item map: every objective has at least one item or is listed lab-or-practice-only', () => {
  const lab = new Set(itemMap['lab-or-practice-only']);
  Object.keys(objById).forEach(id => {
    const n = (itemMap.objectiveItems[id] || []).length;
    assert.ok(n > 0 || lab.has(id), id + ' has no item and is not lab-or-practice-only');
    assert.ok(!(n > 0 && lab.has(id)), id + ' is listed lab-or-practice-only but has items');
  });
  itemMap['lab-or-practice-only'].forEach(id => assert.ok(objById[id], 'unknown objective in lab list ' + id));
  assert.strictEqual(Object.keys(itemMap.objectiveItems).length, Object.keys(objById).length);
});
t('item map: contains no answer keys or question text', () => {
  const text = fs.readFileSync(path.join(root, 'app/data/item-map.json'), 'utf8').toLowerCase();
  rootItems.forEach(r => { assert.ok(!text.includes(r.q.correct.toLowerCase()) || r.q.correct.length < 12, 'answer text in item map: ' + r.itemId); assert.ok(!text.includes(r.q.q.toLowerCase()), 'stem in item map: ' + r.itemId); });
});
const NON_VERB_START = ['on', 'in', 'then', 'aim', 'keep', 'for', 'do', 'the', 'a', 'an', 'this', 'it', 'when', 'after', 'before', 'also', 'with', 'by', 'at', 'from', 'if', 'each', 'your', 'and'];
t('objectives: every objective begins with an action verb (no On/In/Then/Aim/Keep/For/Do)', () => {
  Object.values(objById).forEach(o => {
    const first = (o.text.match(/^[A-Za-z]+/) || [''])[0];
    assert.ok(first && !NON_VERB_START.includes(first.toLowerCase()), o.lessonId + ' ' + o.text);
    assert.strictEqual(first[0], first[0].toUpperCase());
  });
});
t('L06 objectives mirror the Score Lab criteria (scope, Bass routing, Keys/Pad, Song)', () => {
  const o = id => objById['L06-' + id].text;
  assert.match(o('O1'), /scope/i); assert.match(o('O1'), /own unique pattern/i);
  assert.match(o('O2'), /Bass/); assert.match(o('O2'), /own free, named mixer insert/); assert.match(o('O2'), /window/); assert.match(o('O2'), /Master at 0 dB/);
  assert.match(o('O3'), /Keys/); assert.match(o('O3'), /Pad/);
  assert.match(o('O4'), /Song mode/);
});
t('L19-O1 describes motif structure without prescribing pitches', () => {
  const o = objById['L19-O1'].text;
  assert.ok(!/\b[A-G][#b]?\d\b/.test(o), o);
  assert.match(o, /repeats/); assert.match(o, /variation/);
});
t('objectives do not contain removed pitch prescription for L19 anywhere in the course', () => {
  assert.ok(!JSON.stringify(course).includes('E5 G5 A5'));
});

console.log('# glossary and headings (derived from curriculum.json by app/data/build-course.mjs)');
const glossDoc = JSON.parse(fs.readFileSync(path.join(root, 'app/data/glossary.json'), 'utf8'));
const curById = Object.fromEntries(cur.map(l => [l.id, l]));
const collapse = s => String(s || '').replace(/\s+/g, ' ');
const GLOSS_FIELDS = ['lecture', 'body', 'detail', 'worked'];
t('glossary.json covers all 72 lesson ids in both maps, no unknown ids', () => {
  assert.deepStrictEqual(Object.keys(glossDoc.glossary).sort(), cur.map(l => l.id).sort());
  assert.deepStrictEqual(Object.keys(glossDoc.headings).sort(), cur.map(l => l.id).sort());
});
t('every glossary entry: source field exists, definition occurs verbatim in it, term starts the definition', () => {
  let n = 0;
  Object.entries(glossDoc.glossary).forEach(([id, entries]) => entries.forEach(e => {
    n++;
    assert.strictEqual(e.source, 'curriculum.json', id + ' source');
    assert.ok(GLOSS_FIELDS.includes(e.field), id + ' field ' + e.field);
    const src = collapse(curById[id][e.field]);
    assert.ok(src.includes(e.definition), `definition not verbatim in lesson ${id} ${e.field}: "${e.definition}"`);
    assert.ok(e.definition.replace(/^(The|A|An) /, '').startsWith(e.term), id + ' term "' + e.term + '" not at start of definition');
    assert.ok(e.definition.length <= 260 && e.term.split(' ').length <= 3, id + ' term/definition too long');
    assert.ok(!/\d/.test(e.term), id + ' term has a digit: ' + e.term);
  }));
  assert.ok(n >= 50, 'glossary entries: ' + n);
});
t('glossary entries are unique per lesson (case-insensitive term)', () => {
  Object.entries(glossDoc.glossary).forEach(([id, entries]) => {
    const keys = entries.map(e => e.term.toLowerCase());
    assert.strictEqual(new Set(keys).size, keys.length, 'duplicate term in lesson ' + id);
  });
});
t('every heading is verbatim from its curriculum.json field (title, demo.title or resources[i][0])', () => {
  Object.entries(glossDoc.headings).forEach(([id, hs]) => hs.forEach(h => {
    assert.strictEqual(h.source, 'curriculum.json', id);
    const l = curById[id];
    let want;
    if (h.field === 'title') want = l.title;
    else if (h.field === 'demo.title') want = l.demo && l.demo.title;
    else { const m = h.field.match(/^resources\[(\d+)\]\[0\]$/); assert.ok(m, id + ' field ' + h.field); want = (l.resources[+m[1]] || [])[0]; }
    assert.strictEqual(h.heading, want, `heading mismatch in lesson ${id} (${h.field})`);
  }));
});
t('headings: every lesson has at least three (title plus demo/resource titles)', () => {
  cur.forEach(l => assert.ok(glossDoc.headings[l.id].length >= 3, 'lesson ' + l.id + ' has ' + glossDoc.headings[l.id].length));
});
t('glossary coverage is what the source supports (pinned; a change must be deliberate)', () => {
  const withAny = cur.filter(l => glossDoc.glossary[l.id].length > 0).length;
  const withThree = cur.filter(l => glossDoc.glossary[l.id].length >= 3).map(l => l.id);
  assert.strictEqual(withAny, 40, 'lessons with at least one term');
  assert.deepStrictEqual(withThree, ['01', '03', '30', '44', '45'], 'lessons with three or more terms');
  console.log('      coverage: glossary >=1 term in ' + withAny + '/72; >=3 terms in ' + withThree.length + '/72 (' + withThree.join(',') + '); headings >=3 in ' + cur.filter(l => glossDoc.headings[l.id].length >= 3).length + '/72');
});

console.log('# assessment coverage, item metadata, lab registry, wording (T-02, T-07, T-16, T-26, T-27)');
const readJson = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const unassessedDoc = readJson('app/data/unassessed-objectives.json');
const itemMeta = readJson('app/data/item-meta.json');
// Pinned expectations. Changing any of these must be a deliberate edit to this test.
const UNASSESSED_26 = ['L01-O2', 'L02-O3', 'L03-O3', 'L05-O2', 'L07-O2', 'L07-O3', 'L09-O2', 'L11-O2', 'L21-O2', 'L23-O2', 'L27-O3', 'L29-O2', 'L30-O2', 'L33-O2', 'L34-O3', 'L34-O4', 'L35-O3', 'L38-O2', 'L51-O2', 'L55-O2', 'L60-O2', 'L61-O2', 'L62-O2', 'L64-O2', 'L68-O2', 'L71-O2'];
const REGISTERED_LAB = ['L06-O1', 'L06-O2', 'L06-O3', 'L06-O4'];
const LAB_UNWEIGHTED = { 'L10-O2': 'roll', 'L10-O3': 'roll', 'L19-O2': 'melody' };
const objectiveIds = Object.keys(objById);
const mappedIds = new Set(Object.keys(itemMap.objectiveItems).filter(id => itemMap.objectiveItems[id].length > 0));

t('T-02: objectives lacking an item and without a registered lab objective are exactly the known 26', () => {
  const lacking = objectiveIds.filter(id => !mappedIds.has(id) && !REGISTERED_LAB.includes(id) && !(id in LAB_UNWEIGHTED)).sort();
  assert.deepStrictEqual(lacking, [...UNASSESSED_26].sort(), 'unassessed set changed; list: ' + lacking.join(' '));
  assert.strictEqual(lacking.length, 26);
});
t('T-02: app/data/unassessed-objectives.json lists the same 26, with matching lesson and text', () => {
  assert.strictEqual(unassessedDoc.count, 26);
  assert.deepStrictEqual(unassessedDoc.unassessed.map(x => x.objectiveId).sort(), [...UNASSESSED_26].sort());
  unassessedDoc.unassessed.forEach(x => {
    assert.strictEqual(x.lessonId, objById[x.objectiveId].lessonId, x.objectiveId);
    assert.strictEqual(x.text, objById[x.objectiveId].text, x.objectiveId);
  });
});
t('T-02: unassessed objectives have no item, no registered lab objective and no lab weight; every other objective is assessed or pinned', () => {
  objectiveIds.forEach(id => {
    const assessed = mappedIds.has(id) || REGISTERED_LAB.includes(id);
    if (UNASSESSED_26.includes(id)) assert.ok(!assessed && !(id in LAB_UNWEIGHTED), id + ' listed unassessed but is assessed');
    else assert.ok(assessed || (id in LAB_UNWEIGHTED), id + ' is neither assessed nor pinned as unassessed/unweighted');
  });
});
t('T-02: lab-covered-but-unweighted objectives are pinned and their lesson runs that lab', () => {
  assert.deepStrictEqual(unassessedDoc.labCoveredUnweighted.map(x => x.objectiveId).sort(), Object.keys(LAB_UNWEIGHTED).sort());
  unassessedDoc.labCoveredUnweighted.forEach(x => {
    assert.strictEqual(LAB_UNWEIGHTED[x.objectiveId], x.lab, x.objectiveId);
    assert.ok(course.lessons[x.objectiveId.slice(1, 3)].labs.includes(x.lab), x.objectiveId);
  });
});
t('T-16: lesson 06 objectives follow Score Lab objective order and name the scored behaviour', () => {
  const SL = require(path.join(root, 'app/scorelab/scorelab.js'));
  const slObjs = SL.score(SL.createState(SL.createFixture(0)), null, {}).objectives;
  assert.deepStrictEqual(slObjs.map(o => o.id), ['scope', 'route', 'keys', 'song'], 'Score Lab objective order changed');
  assert.deepStrictEqual(slObjs.map(o => o.label), ['Choose the correct edit scope', 'Isolate Bass routing', 'Preserve Keys (and Pad)', 'Verify Song playback']);
  const l6 = course.lessons['06'].objectives;
  assert.strictEqual(l6.length, 4);
  const wording = [/edit scope/i, /Bass routing/, /Keys/, /Song mode/];
  l6.forEach((o, i) => { assert.strictEqual(o.id, 'L06-O' + (i + 1)); assert.match(o.text, wording[i], o.id); });
  assert.match(l6[0].text, /own unique pattern/); assert.match(l6[2].text, /Pad/);
  assert.deepStrictEqual(unassessedDoc.registeredLabObjectives.map(x => [x.objectiveId, x.labObjectiveId, x.labObjectiveLabel]),
    l6.map((o, i) => [o.id, slObjs[i].id, slObjs[i].label]), 'registry does not match Score Lab order');
});
t('T-07: item-meta.json has one record per item-map item, with matching lesson, objective and version', () => {
  assert.strictEqual(itemMeta.items.length, itemMap.items.length);
  const byId = new Map(itemMeta.items.map(m => [m.itemId, m]));
  assert.strictEqual(byId.size, itemMap.items.length, 'duplicate itemId');
  itemMap.items.forEach(it => {
    const m = byId.get(it.itemId);
    assert.ok(m, 'missing meta for ' + it.itemId);
    assert.strictEqual(m.lessonId, it.lessonId, it.itemId); assert.strictEqual(m.objectiveId, it.objectiveId, it.itemId);
    assert.strictEqual(m.kind, it.kind, it.itemId); assert.strictEqual(m.version, it.version, it.itemId);
  });
});
t('T-07: approval is "unreviewed" for every item (never fabricated); nullable fields null; provenance curriculum.json', () => {
  itemMeta.items.forEach(m => {
    assert.strictEqual(m.approval, 'unreviewed', m.itemId);
    assert.strictEqual(m.provenance, 'curriculum.json', m.itemId);
    assert.strictEqual(m.difficulty, null, m.itemId); assert.strictEqual(m.stimulusId, null, m.itemId);
    assert.strictEqual(m.misconception, null, m.itemId); assert.strictEqual(m.remediationLink, null, m.itemId);
  });
});
t('T-07: item-meta.json holds no answer text or question stems', () => {
  const text = fs.readFileSync(path.join(root, 'app/data/item-meta.json'), 'utf8').toLowerCase();
  rootItems.forEach(r => { assert.ok(!text.includes(r.q.q.toLowerCase()), 'stem in item-meta: ' + r.itemId); if (r.q.correct.length >= 12) assert.ok(!text.includes(r.q.correct.toLowerCase()), 'answer in item-meta: ' + r.itemId); });
});
const SUBJECTIVE_PINNED = ['L01-O1', 'L09-O2', 'L11-O2', 'L13-O2', 'L17-O3', 'L19-O1', 'L31-O1', 'L36-O2', 'L44-O2', 'L45-O1', 'L69-O1'];
t('T-26: the two named objectives are rewritten', () => {
  const all = objectiveIds.map(id => objById[id].text).join('\n');
  assert.ok(!all.includes('Use proper resampling')); assert.ok(!all.includes('Ask a listener which feels more settled and explain what changed'));
});
t('T-26: every objective opens with an action verb (evidence phrase); subjective-wording hits are pinned', () => {
  const RE = /\b(feel|feels|feeling|sense|settled|proper|musical|nice|pleasing|preference|stand out|stands out|tension|energy|clean|high-quality|strongest|good|bad|better|sounds? more)\b/i;
  const hits = objectiveIds.filter(id => RE.test(objById[id].text)).sort();
  assert.deepStrictEqual(hits, [...SUBJECTIVE_PINNED].sort(), 'subjective-wording set changed: ' + hits.join(' '));
  const verbs = new Set(objectiveIds.map(id => objById[id].text.match(/^[A-Za-z]+/)[0].toLowerCase()));
  ['feel', 'understand', 'appreciate', 'enjoy', 'know', 'believe', 'learn', 'like'].forEach(v => assert.ok(!verbs.has(v), 'non-observable verb: ' + v));
});
t('T-27: glossary coverage is 40 of 72 lessons with any term (source-limited; reported, not padded)', () => {
  const withAny = cur.filter(l => glossDoc.glossary[l.id].length > 0).length;
  assert.strictEqual(withAny, 40);
  assert.strictEqual(cur.filter(l => glossDoc.glossary[l.id].length === 0).length, 32);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
