'use strict';
// Shell extras: lesson 04 video checkpoint gate (answer required, evidence recorded, mastery unaffected),
// #/portfolio save with a >=40 char reflection persisting after reload, and AcademyAudio stopAll on route change.
// Needs playwright + static server on :8124 from repo root (python3 -m http.server 8124 --bind 127.0.0.1).
// NODE_PATH=$(npm root -g) node tests/browser/shell-extras.cjs
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const cur = require('../../curriculum.json');
const C = require('../../app/data/course.json');
const LV = require('../../app/academy/lesson-view.js');

const BASE = process.env.BASE || 'http://localhost:8124';
const U = BASE + '/app/academy/index.html';
const by = Object.fromEntries(cur.map(l => [l.id, l]));
const video04 = JSON.parse(fs.readFileSync(path.join(__dirname, '../../content/video/lesson-04.json'), 'utf8'));
const seg1 = video04.segments[0];
const cp1 = seg1.checkpoints[0].itemId;
const correctIdx = seg1.items[cp1].correct;
const wrongIdx = (correctIdx + 1) % seg1.items[cp1].options.length;

// Mastery evidence for a lesson, as the shell writes it (quiz at the current bank, practice, reflection note, required labs).
function masterySpecs(id) {
  const L = by[id], sig = LV.bankSig(L), labs = [...(C.lessons[id].labs || []), ...(id === '06' ? ['sl-nav'] : [])];
  const out = [
    { ev: { lessonId: id, objectiveId: id + ':check', attemptId: 'seed-quiz-' + id, method: 'quiz', signature: sig, sigKey: 'lesson:' + id, rubricVersion: 'quiz-v1', itemVersion: sig, outcome: { pass: true, score: L.questions.length, total: L.questions.length } } },
    { ev: { lessonId: id, objectiveId: id + ':practice', attemptId: 'seed-practice-' + id, method: 'practice', outcome: { pass: true, selfReported: true } } },
    { note: { target: id, text: 'Seeded reflection for the shell-extras browser test, long enough to count.' } }
  ];
  labs.forEach(lb => out.push({ ev: { lessonId: id, objectiveId: 'lab:' + lb, attemptId: 'seed-lab-' + lb, method: 'lab', signature: 'seed', sigKey: 'lab:' + lb, rubricVersion: 'seed', outcome: { pass: true, status: 'passed', total: 100 } } }));
  return out;
}
async function seed(p, specs) {
  const r = await p.evaluate(specs => {
    const items = specs.map(s => s.note ? AcademyState.makeNote(s.note.target, s.note.text) : AcademyState.makeEvidence(s.ev));
    return AcademyState.appendItems(localStorage, items, AcademyShell.opts());
  }, specs);
  assert.ok(r && r.ok !== false, 'seed committed: ' + JSON.stringify(r));
}
const canonicalEvidence = p => p.evaluate(() => AcademyState.loadCanonical(localStorage).state.evidence.map(e => ({ method: e.method, objectiveId: e.objectiveId, lessonId: e.lessonId, sigKey: e.sigKey, outcome: e.outcome })));

// Console 404s for lab files that are not shipped and for absent per-lesson video files are expected; anything else is a failure.
const expectedMiss = u => u.endsWith('/favicon.ico') || /\/content\/video\/lesson-\d\d\.json$/.test(u) || /\/app\/scorelab\/labs\/[a-z]+\.js$/.test(u) && !fs.existsSync(path.join(__dirname, '../../app/scorelab/labs', path.basename(u)));

(async () => {
  const b = await chromium.launch();
  try {
    const p = await (await b.newContext({ viewport: { width: 1100, height: 900 } })).newPage();
    const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !expectedMiss(m.location().url || '')) errs.push(m.text()); });

    // ---- 1. Lesson 04 video checkpoint gate ----
    await p.goto(U);
    await p.waitForSelector('#outline .item', { state: 'attached' });
    await seed(p, ['06', '04'].flatMap(masterySpecs));
    await p.goto(U + '#/lesson/04');
    await p.reload();
    await p.waitForSelector('.stages');
    assert.equal(await p.locator('.stages button').count(), 6, 'lesson 04 has the Watch step');
    assert.match(await p.locator('.mastery').innerText(), /mastered/, 'mastery is not changed by video');
    await p.click('.stages button[data-s="watch"]');
    await p.waitForSelector('.vc-controls');
    // Step the timeline until the first checkpoint stops it.
    for (let i = 0; i < 5; i++) {
      if (await p.locator('.vc-gate').isVisible()) break;
      await p.locator('.vc-controls button').nth(2).click();
    }
    assert.equal(await p.locator('.vc-gate').isVisible(), true, 'checkpoint gate shown');
    assert.equal(await p.locator('.vc-controls button:has-text("Next step")').isDisabled(), true, 'Next blocked at checkpoint');
    await p.locator('.vc-gate button[type=submit]').click();
    assert.match(await p.locator('.vc-status').innerText(), /Choose an answer first/);
    assert.equal((await canonicalEvidence(p)).filter(e => e.method === 'video').length, 0, 'no evidence without an answer');
    await p.locator(`input[name$="-choice"][value="${wrongIdx}"]`).check();
    await p.locator('.vc-gate button[type=submit]').click();
    assert.match(await p.locator('.vc-status').innerText(), /Not yet/);
    assert.equal(await p.locator('.vc-controls button:has-text("Next step")').isDisabled(), true, 'wrong answer keeps the gate');
    let vids = (await canonicalEvidence(p)).filter(e => e.method === 'video');
    assert.equal(vids.length, 1);
    assert.equal(vids[0].outcome.pass, false);
    await p.locator(`input[name$="-choice"][value="${correctIdx}"]`).check();
    await p.locator('.vc-gate button[type=submit]').click();
    assert.match(await p.locator('.vc-status').innerText(), /^Correct\./);
    assert.equal(await p.locator('.vc-controls button:has-text("Next step")').isDisabled(), false, 'correct answer releases the timeline');
    vids = (await canonicalEvidence(p)).filter(e => e.method === 'video');
    assert.equal(vids.length, 2);
    assert.equal(vids[1].outcome.pass, true);
    assert.equal(vids[1].objectiveId, 'video:' + seg1.id);
    assert.equal(vids[1].sigKey, 'video:04');
    assert.equal(vids[1].lessonId, '04');
    console.log('ok - lesson 04 Watch gate: answer required, wrong then right recorded as video evidence, mastery unchanged');

    // Lesson without a video file has no Watch step (lesson 45 is open once 06 and 04 are mastered).
    await p.goto(U + '#/lesson/45');
    await p.waitForSelector('.stages');
    assert.equal(await p.locator('.stages button').count(), 5, 'no Watch step without a video file');
    console.log('ok - lesson without video file: five stages, no Watch');

    // ---- 2. Portfolio save persists after reload ----
    const reflection = 'I rendered the gate in two ways and compared the note lengths before choosing the one that held.';
    assert.ok(reflection.length >= 40);
    await p.goto(U + '#/portfolio');
    await p.waitForSelector('#pf-reflection');
    assert.equal(await p.locator('a[href="#/portfolio"]').innerText(), 'Portfolio');
    await p.fill('#pf-title', 'Gate timing check');
    await p.selectOption('#pf-lesson-sel', '04');
    await p.fill('#pf-reflection', reflection);
    await p.check('#pf-c-exported');
    await p.check('#pf-c-compared');
    await p.check('#pf-c-revised');
    await p.check('#pf-c-reflected');
    await p.click('#pf-save');
    assert.match(await p.locator('#pf-status').innerText(), /Saved evidence for lesson 04/);
    await p.reload();
    await p.waitForSelector('#pf-reflection');
    const pf = (await canonicalEvidence(p)).filter(e => e.method === 'portfolio');
    assert.equal(pf.length, 1, 'portfolio evidence persisted after reload');
    assert.equal(pf[0].lessonId, '04');
    assert.equal(pf[0].objectiveId, 'portfolio:04');
    console.log('ok - #/portfolio: reflection of ' + reflection.length + ' characters persisted after reload');

    // ---- 2b. Portfolio timeline (T-24): saved entries, newest first, read-only; S4-PORTFOLIO links to it ----
    await p.goto(U + '#/portfolio');
    await p.waitForSelector('#pf-tl li');
    assert.equal(await p.locator('#pf-tl li').count(), 1, 'the saved entry is listed on the timeline');
    assert.match(await p.locator('#pf-tl li').first().innerText(), /Gate timing check/);
    assert.match(await p.locator('#pf-tl li').first().innerText(), /Lesson 04/);
    await p.fill('#pf-title', 'Mix bus check');
    await p.selectOption('#pf-lesson-sel', '06');
    await p.fill('#pf-reflection', 'I compared the bus meter with the reference and kept the level that matched the route.');
    await p.check('#pf-c-exported');
    await p.check('#pf-c-reflected');
    await p.click('#pf-save');
    await p.waitForFunction(() => document.querySelectorAll('#pf-tl li').length === 2);
    assert.match(await p.locator('#pf-tl li').first().innerText(), /Mix bus check/, 'newest entry first');
    assert.equal(await p.locator('#pf-timeline input, #pf-timeline textarea, #pf-timeline select, #pf-timeline button').count(), 0, 'timeline is review only: no edit controls');
    await p.reload();
    await p.waitForSelector('#pf-tl li');
    assert.equal(await p.locator('#pf-tl li').count(), 2, 'timeline entries survive reload');
    await p.goto(U + '#/stage/S4-PORTFOLIO');
    await p.waitForSelector('#stg-h');
    assert.equal(await p.locator('main a[href="#/portfolio"]').count(), 1, 'S4-PORTFOLIO links to the portfolio page');
    assert.match(await p.textContent('main'), /2 entries saved/, 'stage page counts the saved entries');
    console.log('ok - #/portfolio timeline: entries listed newest first, review only, survive reload; S4-PORTFOLIO links to it');

    // ---- 3. AcademyAudio stopAll on route change ----
    await p.goto(U + '#/progress');
    await p.waitForFunction(() => window.AcademyShell && typeof AcademyShell.audio === 'function' && AcademyShell.audio());
    const before = await p.evaluate(() => {
      const c = AcademyShell.audio();
      window.__fakeStops = 0;
      c.register({ id: 'fake-diagnostic', stop() { window.__fakeStops++; } });
      return c.status();
    });
    assert.equal(before.players, 1, 'fake player registered');
    await p.click('a[href="#/notes"]');
    await p.waitForSelector('h1');
    const after = await p.evaluate(() => ({ stops: window.__fakeStops, status: AcademyShell.audio().status() }));
    assert.equal(after.stops, 1, 'route change called stop on the registered player');
    assert.equal(after.status.players, 0, 'no players remain after route change');
    console.log('ok - AcademyAudio: route change stopped the fake player (stops=1, players=0)');

    assert.deepEqual(errs, [], 'no page errors: ' + errs.join(' | '));
    console.log('shell-extras browser test passed');
  } finally {
    await b.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
