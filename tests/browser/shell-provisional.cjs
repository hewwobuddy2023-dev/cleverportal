'use strict';
// N2 (A8-R3): when app/data/item-map.json cannot be loaded, the stage exam must not silently grade lesson-only and persist a pass.
//   Case A (item-map request aborted): a visible notice says the attempt is lesson-level and provisional; the exam evidence is
//     recorded with outcome.rubricVersion 'exam-v1' and outcome.provisional true; the stage gate stays locked: the stage exam is
//     not passed on the stage page, the status line says a provisional pass does not count, and the dependent required stage is locked.
//   Case B (control, item map loads): no notice, no provisional flag, objective-level grading (exam-v2), and the stage gate opens.
// Run from repo root:  BASE=http://127.0.0.1:8124 NODE_PATH=$(npm root -g) node tests/browser/shell-provisional.cjs
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const cur = require('../../curriculum.json');
const C = require('../../app/data/course.json');
const LV = require('../../app/academy/lesson-view.js'), EX = require('../../app/academy/exam.js');

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const U = BASE + '/app/academy/index.html';
const SID = 'S1-SETUP';
const NOTICE = 'Objective coverage data unavailable - this attempt uses lesson-level grading and is recorded as provisional';
const stage = C.stages.find(s => s.id === SID), by = Object.fromEntries(cur.map(l => [l.id, l]));
const bank = stage.legacyIds.flatMap(id => [...by[id].questions, ...(by[id].examQuestions || [])].map(q => ({ ...q, lesson: id })));
const byQ = Object.fromEntries(bank.map(q => [q.q, q]));
const rx = t => new RegExp('^\\s*' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$');
const PREFS = JSON.stringify({ schema: 1, experience: '', welcome: 'done' });
// The aborted item-map request is an expected console error in case A only.
let abortItemMap = false;
const expectedMiss = u => u.endsWith('/favicon.ico') || /\/app\/scorelab\/labs\/[a-z]+\.js$/.test(u) || /\/content\/video\/lesson-\d\d\.json$/.test(u) || (abortItemMap && /\/app\/data\/item-map\.json$/.test(u));
// Evidence a learner produces for a fully mastered lesson (quiz at the current bank, practice, reflection note, required labs).
function masterySpecs(id) {
  const L = by[id], sig = LV.bankSig(L), labs = [...(C.lessons[id].labs || []), ...(id === '06' ? ['sl-nav'] : [])];
  const out = [{ ev: { lessonId: id, objectiveId: id + ':check', attemptId: 'seed-quiz-' + id, method: 'quiz', signature: sig, sigKey: 'lesson:' + id, rubricVersion: 'quiz-v1', itemVersion: sig, outcome: { pass: true, score: L.questions.length, total: L.questions.length } } },
    { ev: { lessonId: id, objectiveId: id + ':practice', attemptId: 'seed-practice-' + id, method: 'practice', outcome: { pass: true, selfReported: true } } },
    { note: { target: id, text: 'Seeded reflection for the browser test, long enough to count.' } }];
  labs.forEach(lb => out.push({ ev: { lessonId: id, objectiveId: 'lab:' + lb, attemptId: 'seed-lab-' + lb, method: 'lab', signature: 'seed', sigKey: 'lab:' + lb, rubricVersion: 'seed', outcome: { pass: true, status: 'passed', total: 100 } } }));
  return out;
}

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const failures = [];
  const run = async (name, fn) => { try { await fn(); console.log('ok - ' + name); } catch (e) { const m = String(e.message).split('\n')[0]; failures.push(name + ': ' + m); console.log('FAIL - ' + name + ': ' + m); } };
  const newPage = async () => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addInitScript(p => { if (!localStorage.getItem('producer-academy-prefs-v1')) localStorage.setItem('producer-academy-prefs-v1', p); }, PREFS);
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !expectedMiss(m.location().url || '')) errs.push(m.text()); });
    return p;
  };
  const seed = async p => {
    const specs = stage.legacyIds.flatMap(masterySpecs);
    const r = await p.evaluate(specs => {
      const items = specs.map(s => s.note ? AcademyState.makeNote(s.note.target, s.note.text) : AcademyState.makeEvidence(s.ev));
      return AcademyState.appendItems(localStorage, items, AcademyShell.opts());
    }, specs);
    assert.ok(r && r.ok !== false, 'seed committed: ' + JSON.stringify(r));
  };
  // Text of the article whose h2 is `h2` (the stage page's readiness checklist).
  const section = (p, h2) => p.evaluate(h => {
    const a = [...document.querySelectorAll('article')].find(x => x.querySelector('h2') && x.querySelector('h2').textContent.trim() === h);
    return a ? a.textContent : '';
  }, h2);
  const evidence = p => p.evaluate(() => JSON.parse(localStorage.getItem('producer-academy-canonical-v1')).evidence);
  // Answers every question of the stage exam correctly and submits it.
  const passExam = async p => {
    await p.click('#ex-go');
    for (let i = 0; i < bank.length; i++) {
      const q = (await p.textContent('fieldset legend')).trim();
      const Q = byQ[q];
      assert.ok(Q, 'known question: ' + q);
      await p.locator('label', { hasText: rx(Q.correct) }).first().locator('input').check();
      if (i < bank.length - 1) await p.click('#ex-next');
    }
    await p.click('#ex-review');
    await p.click('#ex-sub');
    await p.click('#ex-yes');
    await p.waitForSelector('#ex-retake');
  };
  // Seeds mastery, aborts the item-map request, and opens the exam page fresh.
  const openAbortedExam = async () => {
    const p = await newPage();
    await p.goto(U);
    await p.waitForSelector('#outline .item', { state: 'attached' });
    await seed(p);
    abortItemMap = true;
    await p.route('**/app/data/item-map.json', r => r.abort());
    await p.goto(U + '#/exam/' + SID);
    await p.reload();
    await p.waitForSelector('#ex-go');
    return p;
  };

  try {
    await run('N2 case A: aborted item-map request shows the lesson-level notice before the attempt', async () => {
      const p = await openAbortedExam();
      await p.waitForSelector('#ex-prov', { state: 'attached' });
      assert.equal(await p.isVisible('#ex-prov'), true, 'notice is visible');
      assert.equal((await p.textContent('#ex-prov')).trim(), NOTICE, 'notice text');
      assert.equal(await p.getAttribute('#ex-prov', 'role'), 'status', 'notice is a status region');
      await p.close();
    });

    await run('N2 case A: the lesson-level pass is recorded as provisional (exam-v1) and does not open the gate', async () => {
      const p = await openAbortedExam();
      await passExam(p);
      assert.match(await p.textContent('h1'), /Stage exam passed/, 'the exam page itself reports the lesson-level result');
      const note = (await p.textContent('#ex-prov')).trim();
      assert.ok(note.startsWith(NOTICE), 'notice still shown on the results');
      assert.match(note, /does not count toward the stage gate/);
      const exEv = (await evidence(p)).filter(e => e.method === 'exam' && e.objectiveId === 'exam:' + SID);
      assert.equal(exEv.length, 1, 'one exam evidence record');
      assert.equal(exEv[0].outcome.pass, true, 'raw lesson-level pass is recorded');
      assert.equal(exEv[0].outcome.provisional, true, 'outcome.provisional is true');
      assert.equal(exEv[0].outcome.rubricVersion, 'exam-v1', 'outcome.rubricVersion is exam-v1');
      // The gate: stage page, outline and dependent stage do not count the provisional pass.
      await p.goto(U + '#/stage/' + SID);
      await p.waitForSelector('#stg-items');
      const checklist = await section(p, 'Readiness checklist');
      assert.match(checklist, /Not yet: Stage exam passed/, 'readiness checklist: stage exam not passed');
      assert.doesNotMatch(checklist, /Done: Stage exam passed/);
      assert.match(await p.textContent('#stg-exam'), /A provisional \(lesson-level\) pass does not count toward the stage gate/);
      assert.doesNotMatch(await p.textContent('#outline'), /exam passed/, 'outline does not show exam passed');
      const child = C.stages.find(s => s.required && s.parents.includes(SID));
      assert.ok(child, 'a required stage depends on ' + SID);
      await p.goto(U + '#/stage/' + child.id);
      await p.waitForSelector('#stg-h');
      assert.match(await p.textContent('main'), /Locked until/, 'dependent stage stays locked');
      await p.close();
    });

    await run('N2 case A: after a reload the exam status still reads not passed', async () => {
      const p = await openAbortedExam();
      await passExam(p);
      await p.reload();
      await p.waitForSelector('#ex-status', { state: 'attached' });
      assert.match(await p.textContent('#ex-status'), /Last stage exam not passed/, 'status line after reload');
      await p.close();
    });

    await run('N2 control: item map loads, no notice, no provisional flag, the stage gate opens on the coverage-checked pass', async () => {
      abortItemMap = false;
      const p = await newPage();
      await p.goto(U);
      await p.waitForSelector('#outline .item', { state: 'attached' });
      await seed(p);
      await p.goto(U + '#/exam/' + SID);
      await p.reload();
      await p.waitForSelector('#ex-go');
      assert.equal(await p.locator('#ex-prov').count(), 0, 'no notice when the item map loads');
      await passExam(p);
      const exEv = (await evidence(p)).filter(e => e.method === 'exam' && e.objectiveId === 'exam:' + SID);
      assert.equal(exEv[0].outcome.pass, true);
      assert.notEqual(exEv[0].outcome.provisional, true, 'not provisional');
      assert.equal(exEv[0].rubricVersion, 'exam-v2', 'objective-level grading');
      await p.goto(U + '#/stage/' + SID);
      await p.waitForSelector('#stg-items');
      assert.match(await section(p, 'Readiness checklist'), /Done: Stage exam passed/, 'stage exam passed with coverage data');
      await p.close();
    });

    if (failures.length) throw new Error('failed sections: ' + failures.join(' | '));
    assert.deepEqual(errs, [], 'no page or console errors: ' + errs.join(' | '));
    console.log('shell-provisional browser test passed');
  } finally {
    await b.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
