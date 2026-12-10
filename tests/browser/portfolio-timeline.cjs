'use strict';
// Portfolio timeline (T-24) browser test: entries listed by date (newest first), read-only, survive reload,
// file contents never shown or stored (name only), and S4-PORTFOLIO links to #/portfolio.
// Needs playwright + static server on :8124 from repo root (python3 -m http.server 8124 --bind 127.0.0.1).
// NODE_PATH=$(npm root -g) timeout 300 node tests/browser/portfolio-timeline.cjs
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8124';
const U = BASE + '/app/academy/index.html';
const SECRET = 'PF-BYTES-MARKER-7f3a';
const DAY = 86400000;
const REFLECTION = 'I compared the bus meter with the reference and kept the level that matched the route.';

const canonicalPortfolio = p => p.evaluate(() => AcademyState.loadCanonical(localStorage).state.evidence
  .filter(e => e.method === 'portfolio')
  .map(e => ({ at: e.at, lessonId: e.lessonId, title: e.outcome.title, file: e.outcome.file, keys: Object.keys(e.outcome).sort() })));

(async () => {
  const b = await chromium.launch();
  const errs = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !/favicon|\/content\/video\/|\/scorelab\/labs\//.test(m.location().url || '')) errs.push(m.text()); });

    // 1. Empty state
    await p.goto(U + '#/portfolio');
    await p.waitForSelector('#pf-tl-empty');
    assert.match(await p.locator('#pf-timeline').innerText(), /No portfolio entries yet/);
    console.log('ok - empty timeline shows the empty message');

    // 2. Save an entry through the UI with a file whose bytes must never be read or shown
    await p.fill('#pf-title', 'Drum loop v2');
    await p.selectOption('#pf-lesson-sel', '06');
    await p.fill('#pf-reflection', REFLECTION);
    await p.setInputFiles('#pf-file', { name: 'drums.flp', mimeType: 'application/octet-stream', buffer: Buffer.from(SECRET) });
    await p.check('#pf-c-exported');
    await p.check('#pf-c-compared');
    await p.check('#pf-c-revised');
    await p.check('#pf-c-reflected');
    await p.click('#pf-save');
    await p.waitForFunction(() => document.querySelectorAll('#pf-tl li').length === 1);
    const first = p.locator('#pf-tl li').first();
    assert.match(await first.innerText(), /Drum loop v2/);
    assert.match(await first.innerText(), /File name only: drums\.flp/, 'file name is shown');
    assert.equal(await p.locator('#pf-timeline').evaluate((el, marker) => el.textContent.includes(marker), SECRET), false, 'file bytes never shown');
    const stored = await canonicalPortfolio(p);
    assert.equal(stored.length, 1);
    assert.equal(stored[0].file.name, 'drums.flp');
    assert.ok(!JSON.stringify(stored).includes(SECRET), 'file bytes never stored');
    assert.deepEqual(Object.keys(stored[0].file).sort(), ['lastModified', 'name', 'size', 'type']);
    console.log('ok - saved entry listed with file name only; file bytes neither shown nor stored');

    // 3. Backdate an older entry and a newer one through the state engine, then check date ordering
    const now = Date.now();
    await p.evaluate(([reflection, older, newer]) => {
      const mk = (lessonId, at, title) => AcademyState.makeEvidence({
        lessonId, objectiveId: 'portfolio:' + lessonId, attemptId: 'portfolio-seed-' + at, method: 'portfolio', origin: 'portfolio',
        at, rubricVersion: 'portfolio-v1',
        outcome: { pass: false, checked: 1, total: 4, manual: true, title, reflection, reflectionChars: reflection.length, file: null }
      });
      return AcademyState.appendItems(localStorage, [mk('04', older, 'Older sketch'), mk('02', newer, 'Newer sketch')], AcademyShell.opts());
    }, [REFLECTION, now - 10 * DAY, now - 2 * DAY]);
    await p.reload();
    await p.goto(U + '#/portfolio');
    await p.waitForSelector('#pf-tl li');
    const titles = await p.locator('#pf-tl li h3').allInnerTexts();
    assert.deepEqual(titles, ['Drum loop v2', 'Newer sketch', 'Older sketch'], 'newest first by saved date');
    const dates = await p.locator('#pf-tl time').evaluateAll(ts => ts.map(t => t.getAttribute('datetime')));
    assert.deepEqual(dates, [...dates].sort().reverse(), 'dates are non-increasing');
    assert.equal(dates.length, 3);
    assert.match(await p.locator('#pf-timeline > p').first().innerText(), /3 entries/);
    console.log('ok - timeline lists three entries newest first with ISO dates ' + dates.join(', '));

    // 4. Review only: no controls inside the timeline
    assert.equal(await p.locator('#pf-timeline input, #pf-timeline textarea, #pf-timeline select, #pf-timeline button').count(), 0, 'no edit controls');
    // Lesson links point at the lesson route
    assert.equal(await p.locator('#pf-tl li a[href="#/lesson/04"]').count(), 1);
    console.log('ok - timeline is review only and links entries to their lessons');

    // 5. Survives reload with the same content
    await p.reload();
    await p.waitForSelector('#pf-tl li');
    assert.equal(await p.locator('#pf-tl li').count(), 3, 'entries survive reload');
    console.log('ok - entries survive reload');

    // 6. S4-PORTFOLIO links to the timeline
    await p.goto(U + '#/stage/S4-PORTFOLIO');
    await p.waitForSelector('#stg-h');
    const link = p.locator('main a[href="#/portfolio"]');
    assert.equal(await link.count(), 1, 'S4-PORTFOLIO has one link to the portfolio');
    assert.match(await p.locator('main').innerText(), /3 entries saved/);
    await link.click();
    await p.waitForSelector('#pf-tl li');
    assert.equal(await p.evaluate(() => location.hash), '#/portfolio');
    assert.equal(await p.locator('#pf-tl li').count(), 3);
    console.log('ok - S4-PORTFOLIO link opens the timeline with the saved entries');

    assert.deepEqual(errs, [], 'no page errors: ' + errs.join(' | '));
    console.log('PASS portfolio-timeline');
  } catch (e) {
    console.error('FAIL portfolio-timeline: ' + e.message);
    if (errs.length) console.error('page errors: ' + errs.join(' | '));
    process.exitCode = 1;
  } finally {
    await b.close();
  }
})();
