'use strict';
// Legacy entry points (T-09, A2.1, A2.3, G2, R8): root index.html (legacy v6) and app/pilot/index.html are compatibility entries.
//   - /index.html#lesson-06 and /index.html?lesson=06 land on app/academy/index.html#/lesson/06 (canonical shell).
//   - /app/pilot/index.html lands on the canonical shell; ?pilot=1 and ?legacy=1 keep the old page for its own saved progress.
//   - the redirect visit changes no legacy localStorage key (sha256 of every value before and after).
//   - 320/390/1280: the landing lesson has no horizontal overflow.
// Run: python3 -m http.server 8124 --bind 127.0.0.1 (repo root) ; NODE_PATH=$(npm root -g) node tests/browser/legacy-entry.cjs
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { chromium } = require('playwright');
const cur = require('../../curriculum.json');
const C = require('../../app/data/course.json');

const BASE = process.env.BASE || 'http://localhost:8124';
const title = id => C.lessons[id].title;
const expectedMiss = u => u.endsWith('/favicon.ico');
const LEGACY_PREFIX = 'producer-academy';

// Legacy v4 progress, the same shape shell.cjs uses. Seeded before any visit so the redirect can be checked against it.
const LEGACY_V4 = JSON.stringify({ schema: 3, release: 4, name: '', last: '06', lessons: { '06': { best: 5, practice: true, note: 'Legacy note that is long enough.', attempts: 1, history: [] } }, ear: { total: 0, correct: 0 }, projects: {}, skills: {}, labs: {}, exams: {}, updated: 1 });

const sha = v => crypto.createHash('sha256').update(String(v)).digest('hex');
async function snapshotLegacy(page) {
  const all = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
  return Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith(LEGACY_PREFIX)).map(([k, v]) => [k, sha(v)]));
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
    const ctx = await b.newContext({ viewport: { width, height } });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !expectedMiss(m.location().url || '')) errs.push(m.text()); });
    return p;
  };
  // Waits for the navigation the redirect starts; resolves with the final URL.
  const landed = async (p, pattern) => { await p.waitForURL(pattern, { timeout: 10000 }); return p.url(); };

  try {
    // ---- 1. Root legacy lesson links: redirect, and the legacy progress bytes do not change ----
    const seeded = await newPage(1280);
    await run('setup: seed legacy progress on the origin', async () => {
      await seeded.goto(BASE + '/curriculum.json');
      await seeded.evaluate(v => localStorage.setItem('producer-academy-v4', v), LEGACY_V4);
    });
    const before = await snapshotLegacy(seeded);

    await run('/index.html#lesson-06 lands on the canonical lesson 06', async () => {
      await seeded.goto(BASE + '/index.html#lesson-06');
      const u = await landed(seeded, /app\/academy\/index\.html#\/lesson\/06$/);
      assert.match(u, /\/app\/academy\/index\.html#\/lesson\/06$/);
    });
    await run('/index.html?lesson=06 lands on the canonical lesson 06', async () => {
      await seeded.goto(BASE + '/index.html?lesson=06');
      const u = await landed(seeded, /app\/academy\/index\.html#\/lesson\/06$/);
      assert.match(u, /\/app\/academy\/index\.html#\/lesson\/06$/);
    });
    await run('legacy localStorage values are unchanged after the redirect visits', async () => {
      const after = await snapshotLegacy(seeded);
      for (const [k, h] of Object.entries(before)) assert.equal(after[k], h, 'checksum of ' + k);
      assert.ok(before['producer-academy-v4'], 'the seeded legacy key was present');
    });

    // ---- 2. Pilot redirect and escape hatches ----
    await run('/app/pilot/index.html redirects to the canonical shell', async () => {
      await seeded.goto(BASE + '/app/pilot/index.html');
      const u = await landed(seeded, /\/app\/academy\/index\.html/);
      assert.match(u, /\/app\/academy\/index\.html/);
    });
    // N6: the pilot redirect keeps the lesson deep links, like the root redirect (#lesson-NN and ?lesson=NN map to #/lesson/NN).
    await run('/app/pilot/index.html#lesson-06 lands on the canonical lesson 06 (hash deep link kept)', async () => {
      await seeded.goto(BASE + '/app/pilot/index.html#lesson-06');
      const u = await landed(seeded, /app\/academy\/index\.html#\/lesson\/06$/);
      assert.match(u, /\/app\/academy\/index\.html#\/lesson\/06$/);
      await seeded.waitForFunction(t => document.querySelector('h1') && document.querySelector('h1').textContent === t, title('06'), { timeout: 10000 });
    });
    await run('/app/pilot/index.html?lesson=06 lands on the canonical lesson 06 (query deep link kept)', async () => {
      await seeded.goto(BASE + '/app/pilot/index.html?lesson=06');
      const u = await landed(seeded, /app\/academy\/index\.html#\/lesson\/06$/);
      assert.match(u, /\/app\/academy\/index\.html#\/lesson\/06$/);
    });
    await run('/app/pilot/index.html#lesson-06 leaves the seeded legacy keys unchanged', async () => {
      const after = await snapshotLegacy(seeded);
      for (const [k, h] of Object.entries(before)) assert.equal(after[k], h, 'checksum of ' + k);
    });
    await run('/app/pilot/index.html?pilot=1 keeps the pilot page for its own progress', async () => {
      await seeded.goto(BASE + '/app/pilot/index.html?pilot=1');
      await seeded.waitForSelector('header');
      assert.match(seeded.url(), /\/app\/pilot\/index\.html\?pilot=1$/);
      assert.match(await seeded.title(), /Pilot lessons/);
    });
    await run('/index.html?legacy=1 keeps the legacy v6 page', async () => {
      await seeded.goto(BASE + '/index.html?legacy=1#lesson-06');
      await seeded.waitForLoadState('domcontentloaded');
      await seeded.waitForTimeout(300);
      assert.match(seeded.url(), /\/index\.html\?legacy=1#lesson-06$/);
      assert.match(await seeded.title(), /Personal studio/);
    });
    await run('pilot and legacy escape-hatch visits leave every seeded legacy key unchanged', async () => {
      // The legacy/pilot pages' own scripts may create their own new keys (e.g. producer-academy-pilot-v1); the seeded keys must keep their checksums.
      const after = await snapshotLegacy(seeded);
      for (const [k, h] of Object.entries(before)) assert.equal(after[k], h, 'checksum of ' + k);
    });

    // ---- 3. Fresh profile: the landing page is the canonical lesson, at 320 / 390 / 1280 with no overflow ----
    for (const w of [320, 390, 1280]) {
      await run('landing on lesson 06 at ' + w + 'px has no horizontal overflow', async () => {
        const p = await newPage(w, 700);
        await p.goto(BASE + '/index.html?lesson=06');
        await landed(p, /app\/academy\/index\.html#\/lesson\/06$/);
        await p.waitForFunction(t => document.querySelector('h1') && document.querySelector('h1').textContent === t, title('06'), { timeout: 10000 });
        assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'no overflow at ' + w);
      });
    }
    await run('the redirect stubs raise no page errors', async () => {
      assert.deepEqual(errs, []);
    });
  } finally {
    await b.close();
  }
  if (failures.length) {
    console.log('\n' + failures.length + ' failed');
    process.exit(1);
  }
  console.log('legacy entry browser checks passed');
})().catch(e => { console.error(e); process.exit(1); });
