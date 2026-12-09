'use strict';
// Backlog shell tasks: T-12 lab introduction on the Try card (lesson 10, roll), T-33 stage page items and status,
// T-34 one worked example in a locked stage preview with no answer keys. Overflow checked at 320 / 390 / 1280.
// Run: python3 -m http.server 8124 --bind 127.0.0.1 (repo root) ; NODE_PATH=$(npm root -g) node tests/browser/shell-backlog.cjs
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const cur = require('../../curriculum.json');
const C = require('../../app/data/course.json');
const LV = require('../../app/academy/lesson-view.js');
const EX = require('../../app/academy/exam.js');

const BASE = process.env.BASE || 'http://localhost:8124';
const U = BASE + '/app/academy/index.html';
const by = Object.fromEntries(cur.map(l => [l.id, l]));
const stageOf = id => C.stages.find(s => s.id === id);
const examSig = sid => EX.bankSignature(stageOf(sid), by);
const expectedMiss = u => u.endsWith('/favicon.ico') || /\/content\/video\/lesson-\d\d\.json$/.test(u);

// Mastery evidence for one lesson, the shape the shell writes (same as shell-ux.cjs masterySpecs).
function masterySpecs(id) {
  const L = by[id], sig = LV.bankSig(L), labs = C.lessons[id].labs || [];
  const out = [
    { ev: { lessonId: id, objectiveId: id + ':check', attemptId: 'seed-quiz-' + id, method: 'quiz', signature: sig, sigKey: 'lesson:' + id, rubricVersion: 'quiz-v1', itemVersion: sig, outcome: { pass: true, score: L.questions.length, total: L.questions.length } } },
    { ev: { lessonId: id, objectiveId: id + ':practice', attemptId: 'seed-practice-' + id, method: 'practice', outcome: { pass: true, selfReported: true } } },
    { note: { target: id, text: 'Seeded reflection for the backlog browser test, long enough to count.' } }
  ];
  labs.forEach(lb => out.push(labSpec(id, lb)));
  return out;
}
function labSpec(id, lb) { return { ev: { lessonId: id, objectiveId: 'lab:' + lb, attemptId: 'seed-lab-' + lb, method: 'lab', signature: 'seed', sigKey: 'lab:' + lb, rubricVersion: 'seed', outcome: { pass: true, status: 'passed', total: 100 } } }; }
// A stage exam pass as exam.js writes it (shape from shell-wire2.cjs).
function examPassSpec(sid) {
  const n = stageOf(sid).legacyIds.reduce((a, id) => a + by[id].questions.length + (by[id].examQuestions || []).length, 0);
  return { ev: { lessonId: null, objectiveId: 'exam:' + sid, attemptId: 'seed-exam-' + sid, method: 'exam', signature: examSig(sid), sigKey: 'exam:' + sid, rubricVersion: 'exam-v1', itemVersion: examSig(sid), outcome: { pass: true, score: n, total: n, percent: 100, coverage: {}, objectiveMode: 'lesson', unmetObjectives: [], demonstrated: [] } } };
}
// Everything needed to open lesson 10 (roll): S1-SETUP, S1-GRID, S1-PITCH mastered and passed, and S1-HARM lessons before 10.
// Lesson 10's own lab evidence is not seeded, so the Try card starts in the "Start" state.
function prerequisiteSpecs() {
  const ids = [...stageOf('S1-SETUP').legacyIds, ...stageOf('S1-GRID').legacyIds, ...stageOf('S1-PITCH').legacyIds,
    ...stageOf('S1-HARM').legacyIds.filter(i => C.lessons[i].orderInStage < C.lessons['10'].orderInStage)];
  const specs = ids.flatMap(masterySpecs);
  specs.push(examPassSpec('S1-SETUP'), examPassSpec('S1-GRID'), examPassSpec('S1-PITCH'));
  return specs;
}
async function seed(p, specs) {
  const r = await p.evaluate(specs => {
    const items = specs.map(s => s.note ? AcademyState.makeNote(s.note.target, s.note.text) : AcademyState.makeEvidence(s.ev));
    return AcademyState.appendItems(localStorage, items, AcademyShell.opts());
  }, specs);
  assert.ok(r && r.ok !== false, 'seed committed: ' + JSON.stringify(r));
}

(async () => {
  const b = await chromium.launch();
  const failures = [];
  const errs = [];
  const run = async (name, fn) => {
    try { await fn(); console.log('ok - ' + name); }
    catch (e) { const m = String(e.message).split('\n')[0]; failures.push(name + ': ' + m); console.log('FAIL - ' + name + ': ' + m); }
  };
  const newPage = async (width = 1280, height = 900) => {
    const p = await (await b.newContext({ viewport: { width, height } })).newPage();
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !expectedMiss(m.location().url || '')) errs.push(m.text()); });
    return p;
  };
  const noOverflow = async (p, label) => assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'horizontal overflow ' + label);

  try {
    // ---- T-12: lab introduction on lesson 10 (roll) ----
    const p = await newPage(1280);
    await p.goto(U);
    await p.waitForSelector('#outline .item', { state: 'attached' });
    await seed(p, prerequisiteSpecs());
    await p.goto(U + '#/lesson/10');
    await p.reload();
    await p.waitForSelector('.stages');
    await p.click('.stages >> text=Try');

    await run('T-12: lesson 10 Try card shows the before-you-start intro above the roll lab', async () => {
      const intro = p.locator('section.labintro').first();
      await intro.waitFor();
      const t = await intro.innerText();
      for (const label of ['Before you start', 'Outcome', 'Evidence', 'Prerequisites', 'Time', 'Devices', 'Objective checklist']) assert.match(t, new RegExp(label), 'intro has ' + label);
      assert.match(t, /Score Lab/, 'intro names the lab outcome');
      assert.match(t, /submit/i, 'evidence rule: a result is saved only on Submit');
      assert.match(t, /desktop Chromium only so far/, 'device-support statement is honest');
      for (const o of C.lessons['10'].objectives) assert.ok(t.includes(o.text), 'checklist lists ' + o.id);
    });
    await run('T-12: fresh lab shows the Start label; Start moves focus into the lab without gating it', async () => {
      const btn = p.locator('[data-lab-start="0"]');
      assert.equal((await btn.innerText()).trim(), 'Start');
      await btn.click();
      const focused = await p.evaluate(() => document.activeElement && document.activeElement.id);
      assert.equal(focused, 'practical-box-0', 'focus moves into the lab container');
      assert.ok(await p.locator('#practical-box-0 *').count() > 0, 'the lab is still mounted and usable');
    });
    await run('T-12: after the lab has evidence the label is Resume', async () => {
      await seed(p, [labSpec('10', 'roll')]);
      await p.reload();
      await p.waitForSelector('.stages');
      await p.click('.stages >> text=Try');
      await p.locator('section.labintro').first().waitFor();
      assert.equal((await p.locator('[data-lab-start="0"]').innerText()).trim(), 'Resume');
    });
    for (const w of [320, 390, 1280]) {
      await run('T-12: lesson 10 Try card with intro has no overflow at ' + w, async () => {
        const q = await newPage(w, 800);
        await q.goto(U);
        await q.waitForSelector('#outline .item', { state: 'attached' });
        await seed(q, prerequisiteSpecs());
        await q.goto(U + '#/lesson/10');
        await q.reload();
        await q.waitForSelector('.stages');
        await q.click('.stages >> text=Try');
        await q.locator('section.labintro').first().waitFor();
        await noOverflow(q, 'at ' + w);
      });
    }

    // ---- T-33 and T-34: stage page (locked S1-GRID, open S1-SETUP) ----
    const s = await newPage(1280);
    await s.goto(U);
    await s.waitForSelector('#outline .item', { state: 'attached' });
    await s.goto(U + '#/stage/S1-GRID');
    await s.waitForSelector('#stg-h');
    await run('T-33: stage page lists each objective with its item status', async () => {
      await s.waitForFunction(() => { const b = document.getElementById('stg-items'); return b && !/Loading/.test(b.textContent); });
      const rows = await s.locator('#stg-items li').allInnerTexts();
      const objs = C.lessons['03'].objectives;
      assert.equal(rows.length, objs.length, 'one row per objective of the stage');
      objs.forEach((o, i) => assert.ok(rows[i].includes(o.id), 'row for ' + o.id));
      rows.forEach(r => assert.match(r, /item|Score Lab|no item yet/, 'status text on ' + r.slice(0, 20)));
      assert.match(await s.textContent('main'), /Applied project/, 'performance evidence section present');
    });
    await run('T-34: locked stage shows exactly one worked example', async () => {
      assert.equal(await s.locator('.worked-preview').count(), 1);
      const t = await s.locator('.worked-preview').innerText();
      assert.match(t, /Worked example/);
      assert.ok(t.includes(by['03'].worked.slice(0, 40)), 'shows the lesson 03 worked text');
    });
    await run('T-34: the worked example shows no answer key of the stage', async () => {
      const keys = stageOf('S1-GRID').legacyIds.flatMap(id => (by[id].questions || []).map(q => String(q.correct || ''))).filter(a => a.length >= 4);
      const t = await s.locator('.worked-preview').innerText();
      for (const k of keys) assert.ok(!t.includes(k), 'answer key not shown: ' + k.slice(0, 20));
    });
    await run('T-34: an open stage shows no worked-example preview', async () => {
      await s.goto(U + '#/stage/S1-SETUP');
      await s.waitForSelector('#stg-h');
      assert.equal(await s.locator('.worked-preview').count(), 0);
    });
    for (const w of [320, 390, 1280]) {
      await run('T-33/T-34: stage page has no overflow at ' + w, async () => {
        const q = await newPage(w, 800);
        await q.goto(U + '#/stage/S1-GRID');
        await q.waitForSelector('#stg-h');
        await q.waitForFunction(() => { const b = document.getElementById('stg-items'); return b && !/Loading/.test(b.textContent); });
        await noOverflow(q, 'at ' + w);
      });
    }
    await run('no page errors in the backlog shell checks', async () => {
      assert.deepEqual(errs, []);
    });
  } finally {
    await b.close();
  }
  if (failures.length) { console.log('\n' + failures.length + ' failed'); process.exit(1); }
  console.log('shell backlog browser checks passed');
})().catch(e => { console.error(e); process.exit(1); });
