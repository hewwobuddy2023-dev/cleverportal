'use strict';
// Shell UX (A2.6, A2.7, A2.8, A2.11, A2.12, A2.13): welcome and experience preference, stage page with locked preview,
// lesson Previous/Continue, legacy deep links and legacy resume, one outline tab stop with aria-expanded stage buttons,
// reduced-motion CSS, route announcements with focus on the new h1, and 320/390/1280 overflow on the new screens.
// Run: python3 -m http.server 8124 --bind 127.0.0.1 (repo root) ; NODE_PATH=$(npm root -g) node tests/browser/shell-ux.cjs
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const cur = require('../../curriculum.json');
const C = require('../../app/data/course.json');
const LV = require('../../app/academy/lesson-view.js');

const BASE = process.env.BASE || 'http://localhost:8124';
const U = BASE + '/app/academy/index.html';
const by = Object.fromEntries(cur.map(l => [l.id, l]));
const title = id => C.lessons[id].title;

// Mastery evidence a learner produces for one lesson (the same shapes the shell writes; see shell-extras.cjs).
function masterySpecs(id) {
  const L = by[id], sig = LV.bankSig(L), labs = [...(C.lessons[id].labs || []), ...(id === '06' ? ['sl-nav'] : [])];
  const out = [
    { ev: { lessonId: id, objectiveId: id + ':check', attemptId: 'seed-quiz-' + id, method: 'quiz', signature: sig, sigKey: 'lesson:' + id, rubricVersion: 'quiz-v1', itemVersion: sig, outcome: { pass: true, score: L.questions.length, total: L.questions.length } } },
    { ev: { lessonId: id, objectiveId: id + ':practice', attemptId: 'seed-practice-' + id, method: 'practice', outcome: { pass: true, selfReported: true } } },
    { note: { target: id, text: 'Seeded reflection for the shell-ux browser test, long enough to count.' } }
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
const waitShell = p => p.waitForFunction(() => window.AcademyShell && typeof AcademyShell.audio === 'function' && AcademyShell.audio());
const expectedMiss = u => u.endsWith('/favicon.ico') || /\/content\/video\/lesson-\d\d\.json$/.test(u) || /\/app\/scorelab\/labs\/[a-z]+\.js$/.test(u);

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const failures = [];
  const run = async (name, fn) => { try { await fn(); } catch (e) { const m = String(e.message).split("\n")[0]; failures.push(name + ": " + m); console.log("FAIL - " + name + ": " + m); } };
  const newPage = async (width, height = 900) => {
    const p = await (await b.newContext({ viewport: { width, height } })).newPage();
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !expectedMiss(m.location().url || '')) errs.push(m.text()); });
    return p;
  };
  try {
    // ---- 1. Welcome, experience preference, audio check ----
    const p = await newPage(1280);
    await run('welcome and experience preference', async () => {
    await p.goto(U);
    await p.waitForSelector('#wel-h');
    assert.equal(await p.textContent('h1'), 'Welcome: make your first project', 'fresh profile Home is the welcome screen');
    await waitShell(p);
    assert.equal(await p.evaluate(() => AcademyShell.audio().status().contextsCreated), 0, 'no audio context before the learner presses the audio check');
    await p.check('input[name=exp][value=experienced]');
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('producer-academy-prefs-v1')).experience), 'experienced', 'experience stored in the preference key');
    await p.reload();
    await p.waitForSelector('#wel-h');
    assert.equal(await p.isChecked('input[name=exp][value=experienced]'), true, 'experience preference survives reload');
    await p.goto(U + '#/lesson/04');
    await p.waitForSelector('.callout');
    assert.match(await p.textContent('.callout'), /Locked/, 'experience choice does not unlock lesson 04');
    await p.goto(U + '#/welcome');
    await p.waitForSelector('#aud');
    await p.click('#aud');
    const st = await p.evaluate(() => { const s = AcademyShell.audio().status(); return { ctx: s.contextsCreated, players: s.players }; });
    assert.equal(st.ctx, 1, 'audio context created only by the press');
    assert.equal(st.players, 1, 'one synthetic tone playing');
    const note = await p.textContent('#audst');
    assert.match(note, /synthetic diagnostic tone/i, 'honest label');
    assert.match(note, /not a musical example/, 'honest label says not music');
    await p.waitForTimeout(1800);
    assert.equal(await p.evaluate(() => AcademyShell.audio().status().players), 0, 'tone stops by itself');
    console.log('ok - welcome: fresh Home, experience preference stored and not gating (lesson 04 still locked), audio only after press, honest label');
    await p.click('#go');
    await p.waitForSelector('.stages');
    assert.equal(await p.evaluate(() => location.hash), '#/lesson/06', 'Start first project goes to lesson 06');
    assert.equal(await p.textContent('h1'), title('06'));
    console.log('ok - welcome: "Start first project" opens lesson 06');

    });
    await run('stage page', async () => {
    // ---- 2. Stage page: breadcrumb, outcome, checklist, locked preview, electives previewable ----
    await p.goto(U + '#/stage/S1-GRID');
    await p.waitForSelector('#stg-h');
    assert.equal(await p.textContent('h1'), C.stages.find(s => s.id === 'S1-GRID').title);
    assert.match(await p.textContent('nav[aria-label=Breadcrumb]'), /Course plan.*Semester 1/s, 'breadcrumb');
    assert.match(await p.textContent('.callout'), /Locked until/, 'locked explanation');
    assert.match(await p.textContent('.callout'), /Set up and trace the signal path/, 'names the prerequisite stage');
    for (const id of C.stages.find(s => s.id === 'S1-GRID').legacyIds) {
      assert.ok((await p.textContent('main')).includes(C.lessons[id].objectives[0].text), 'objective preview for ' + id);
    }
    assert.match(await p.textContent('main'), /All 1 lessons mastered \(0\/1\)/, 'readiness checklist');
    await p.goto(U + '#/stage/E-LITERACY');
    await p.waitForSelector('#stg-h');
    assert.match(await p.textContent('.callout'), /Preview only/, 'elective previews before prerequisites');
    assert.match(await p.textContent('.callout'), /optional/i);
    assert.match(await p.textContent('nav[aria-label=Breadcrumb]'), /Electives/);
    await p.goto(U + '#/stage/S1-SETUP');
    await p.waitForSelector('#stg-h');
    assert.equal(await p.locator('.callout').count(), 0, 'open stage shows no locked callout');
    await p.click('button.ov[data-st="S1-SETUP"]');
    await p.waitForSelector('#stg-h');
    assert.equal(await p.textContent('h1'), C.stages.find(s => s.id === 'S1-SETUP').title, 'outline overview button opens the stage page');
    console.log('ok - stage page: breadcrumb, locked explanation, objective preview, checklist, electives previewable, outline link');

    });
    await run('lesson previous and continue', async () => {
    // ---- 3. Lesson Previous / Continue ----
    await seed(p, masterySpecs('06'));
    await p.goto(U + '#/lesson/04');
    await p.reload();
    await p.waitForSelector('.lnav');
    const prev = p.locator('.lnav button', { hasText: 'Previous: ' + title('06') });
    assert.equal(await prev.count(), 1, 'Previous button on lesson 04');
    await p.goto(U + '#/lesson/06');
    await p.waitForSelector('.lnav');
    assert.equal(await p.locator('.lnav button', { hasText: 'Previous' }).count(), 0, 'first lesson has no Previous');
    const cont = p.locator('.lnav button', { hasText: 'Continue: ' + title('04') });
    assert.equal(await cont.isEnabled(), true, 'Continue enabled because lesson 06 is mastered and 04 is open');
    await cont.click();
    await p.waitForFunction(t => document.querySelector('h1') && document.querySelector('h1').textContent === t, title('04'));
    assert.equal(await p.evaluate(() => location.hash), '#/lesson/04', 'Continue opens lesson 04');
    await p.locator('.lnav button', { hasText: 'Previous: ' + title('06') }).click();
    await p.waitForFunction(t => document.querySelector('h1') && document.querySelector('h1').textContent === t, title('06'));
    assert.equal(await p.evaluate(() => location.hash), '#/lesson/06', 'Previous opens lesson 06');
    console.log('ok - lesson nav: Previous and Continue move through the course order');

    // Continue is disabled with a reason while the next lesson is still locked (fresh-profile lesson 45).
    const q = await newPage(1280);
    await q.goto(U + '#/lesson/45');
    await q.waitForSelector('.callout');
    await q.goto(U + '#/lesson/06');
    await q.waitForSelector('.lnav');
    const locked = q.locator('.lnav button[disabled]', { hasText: 'Continue: ' + title('04') });
    assert.equal(await locked.count(), 1, 'Continue disabled until lesson 06 is mastered');
    assert.match(await q.textContent('.lnav'), /Unlocks when this lesson is mastered/);
    console.log('ok - lesson nav: Continue disabled with the reason before mastery');

    });
    await run('legacy deep links and resume', async () => {
    // ---- 4. Legacy deep links and legacy resume ----
    const r = await newPage(1280);
    await r.goto(U + '?lesson=06');
    await r.waitForSelector('#lesson-h');
    assert.equal(await r.textContent('h1'), title('06'), '?lesson=06 opens lesson 06');
    await r.goto(U + '#lesson-06');
    await r.waitForSelector('#lesson-h');
    assert.equal(await r.textContent('h1'), title('06'), '#lesson-06 opens lesson 06');
    const legacy = await newPage(1280);
    await legacy.goto(U);
    await legacy.evaluate(() => localStorage.setItem('producer-academy-v4', JSON.stringify({ schema: 3, release: 4, name: '', last: '06', lessons: {}, ear: { total: 0, correct: 0 }, projects: {}, skills: {}, labs: {}, exams: {}, updated: 1 })));
    await legacy.reload();
    await legacy.waitForSelector('.eyebrow');
    assert.equal(await legacy.locator('#wel-h').count(), 0, 'legacy progress is not treated as a fresh profile');
    const resume = legacy.locator('article h2', { hasText: 'Continue: ' + title('06') });
    assert.equal(await resume.count(), 1, 'legacy last=06 offered as Continue on Home');
    assert.match(await legacy.textContent('main'), /stopped in an earlier version/);
    console.log('ok - deep links: ?lesson=06 and #lesson-06 open lesson 06; legacy last=06 resumes from Home and skips the welcome');

    });
    await run('outline tab stop and keyboard', async () => {
    // ---- 5. Outline: one tab stop, aria-expanded stage buttons, keyboard ----
    const o = await newPage(1280);
    await o.goto(U);
    await o.waitForSelector('#outline .stg-t', { state: 'attached' });
    assert.equal(await o.locator('#outline .stg-t[aria-expanded="true"]').count(), 0, 'non-current stages start collapsed');
    assert.equal(await o.locator('#outline .stg-t').count(), C.stages.length, 'every stage is an aria-expanded button');
    const stops = await o.evaluate(() => [...document.querySelectorAll('#outline button, #outline summary')].filter(e => e.tabIndex >= 0 && !e.disabled && e.offsetParent !== null).length);
    assert.equal(stops, 1, 'outline has exactly one tab stop');
    await o.focus('#q');
    let landings = 0;
    for (let i = 0; i < 10; i++) { await o.keyboard.press('Tab'); if (await o.evaluate(() => !!document.activeElement.closest('#outline'))) landings++; }
    assert.equal(landings, 1, 'one Tab press lands in the outline during a pass');
    await o.focus('#outline .stg-t[data-tog="S1-GRID"]');
    await o.keyboard.press('ArrowRight');
    assert.equal(await o.getAttribute('#outline .stg-t[data-tog="S1-GRID"]', 'aria-expanded'), 'true', 'ArrowRight expands a stage');
    assert.equal(await o.locator('#sg-S1-GRID').isVisible(), true, 'expanded stage body is visible');
    await o.keyboard.press('ArrowDown');
    assert.ok(await o.evaluate(() => document.activeElement.closest('#sg-S1-GRID')), 'ArrowDown moves into the expanded stage');
    await o.keyboard.press('ArrowLeft');
    assert.equal(await o.evaluate(() => document.activeElement.dataset.tog), 'S1-GRID', 'ArrowLeft returns to the stage button');
    await o.keyboard.press('ArrowLeft');
    assert.equal(await o.getAttribute('#outline .stg-t[data-tog="S1-GRID"]', 'aria-expanded'), 'false', 'ArrowLeft collapses');
    console.log('ok - outline: one tab stop, stage buttons with aria-expanded, arrow keys expand/collapse/return');

    });
    await run('reduced motion and announcements', async () => {
    // ---- 6. Reduced motion and route announcements ----
    const m = await (await b.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' })).newPage();
    await m.goto(U + '#/welcome');
    await m.waitForSelector('.bar i', { state: 'attached' });
    assert.equal(await m.evaluate(() => getComputedStyle(document.querySelector('.bar i')).transitionDuration), '0s', 'reduced motion removes transitions');
    console.log('ok - reduced motion: transitions set to 0s under prefers-reduced-motion');
    });
    await run('default motion keeps the progress transition', async () => {
    const n = await newPage(1280);
    await n.goto(U + '#/welcome');
    await n.waitForSelector('.bar i', { state: 'attached' });
    assert.notEqual(await n.evaluate(() => getComputedStyle(document.querySelector('.bar i')).transitionDuration), '0s', 'default motion keeps the progress transition');
    console.log('ok - default motion: progress bar keeps its transition');
    });
    await run('route change focuses the new h1 and announces it', async () => {
    const n = await newPage(1280);
    await n.goto(U + '#/welcome');
    await n.waitForSelector('#wel-h');
    assert.equal(await n.getAttribute('#announce', 'aria-live'), 'polite');
    await n.evaluate(() => { location.hash = '#/stage/S1-PITCH'; });
    await n.waitForFunction(() => document.activeElement && document.activeElement.id === 'stg-h');
    assert.equal(await n.evaluate(() => document.activeElement.tagName), 'H1', 'focus moves to the new h1 on route change');
    await n.waitForFunction(() => document.getElementById('announce').textContent.length > 0);
    assert.equal(await n.textContent('#announce'), C.stages.find(s => s.id === 'S1-PITCH').title, 'route change is announced');
    console.log('ok - route change: focus on the new h1 and the title announced in #announce');
    });
    await run('overflow at 320, 390, 1280', async () => {
    // ---- 7. 320 / 390 / 1280 no horizontal overflow on the new screens ----
    const routes = ['#/welcome', '#/stage/S1-GRID', '#/stage/E-LITERACY', '#/lesson/06'];
    for (const width of [320, 390, 1280]) {
      const v = await newPage(width, 700);
      for (const route of routes) {
        await v.goto(U + route);
        await v.waitForSelector('h1');
        await v.waitForTimeout(150);
        const over = await v.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(over <= 0, width + 'px overflow ' + over + ' on ' + route);
      }
    }
    console.log('ok - 320, 390 and 1280 px: no horizontal overflow on welcome, stage (locked and elective) and lesson with nav');

    });
    if (failures.length) throw new Error('failed sections: ' + failures.join(' | '));
    assert.deepEqual(errs, [], 'no page errors: ' + errs.join(' | '));
    console.log('shell-ux browser test passed');
  } finally {
    await b.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
