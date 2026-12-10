'use strict';
// Search over text lesson segments (T-28) in the real shell. A phrase that exists only in the transcript of
// content/video/lesson-NN.json returns that lesson in the search overlay, labelled as a text lesson segment that is
// not a transcript. Checks: the index loads lazily (no hit before content/video/index.json is read, hit after);
// the overlay row shows the label; a transcript-free word gives no video row; no page errors.
// Run: python3 -m http.server 8124 --bind 127.0.0.1 (repo root); NODE_PATH=$(npm root -g) node tests/browser/search-video.cjs
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8124';
const U = BASE + '/app/academy/index.html';
const PHRASE = 'diagnostic';           // only in transcript text of lesson 04 and 06
const LABEL = 'Text lesson segment (not a transcript)';
const expectedMiss = u => u.endsWith('/favicon.ico') || /\/content\/video\/lesson-\d\d\.json$/.test(u) || /\/app\/scorelab\/labs\/[a-z]+\.js$/.test(u);

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const failures = [];
  const run = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { const m = String(e.message).split('\n')[0]; failures.push(name + ': ' + m); console.log('FAIL ' + name + ': ' + m); } };
  const newPage = async () => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 900 } });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !expectedMiss(m.location().url || '')) errs.push(m.text()); });
    return p;
  };
  // Results of the live index for a query: [lessonId, matchedOn].
  const hits = (p, q) => p.evaluate(qq => AcademySearch.page(qq, { pageSize: 100 }).results.map(r => [r.lessonId, r.matchedOn]), q);
  try {
    await run('transcript-only phrase has no hit before the video index is read, then returns lessons 04 and 06 as video', async () => {
      const p = await newPage();
      // Delay the video index so the "before" state is observable: the search index is built without video text.
      await p.route('**/content/video/index.json', async route => { await new Promise(r => setTimeout(r, 1500)); await route.continue(); });
      await p.goto(U + '#/');
      await p.waitForSelector('h1');
      assert.deepEqual(await hits(p, PHRASE), [], 'no video hit before load');
      await p.waitForFunction(q => AcademySearch.page(q, { pageSize: 100 }).total > 0, PHRASE, { timeout: 15000 });
      const r = await hits(p, PHRASE);
      assert.deepEqual(r.map(x => x[0]).sort(), ['04', '06']);
      assert.ok(r.every(x => x[1] === 'video'), JSON.stringify(r));
      await p.close();
    });

    await run('overlay shows the video hit with the not-a-transcript label and the lesson title', async () => {
      const p = await newPage();
      await p.goto(U + '#/');
      await p.waitForSelector('h1');
      await p.waitForFunction(q => AcademySearch.page(q, { pageSize: 100 }).total > 0, PHRASE, { timeout: 15000 });
      await p.click('#qbtn');
      await p.waitForSelector('#sfs:not([hidden])');
      await p.fill('#sfs-q', PHRASE);
      await p.waitForFunction(() => document.querySelectorAll('#sfs-res a[data-lid]').length >= 2);
      const rows = await p.$$eval('#sfs-res li', lis => lis.map(li => ({ lid: li.querySelector('a[data-lid]') && li.querySelector('a[data-lid]').dataset.lid, snip: (li.querySelector('small') || {}).textContent || '' })));
      const videoRows = rows.filter(r => r.snip.indexOf(LABEL) >= 0);
      assert.deepEqual(videoRows.map(r => r.lid).sort(), ['04', '06'], JSON.stringify(rows));
      assert.ok(videoRows.every(r => /Synthetic diagnostic/.test(r.snip)), JSON.stringify(videoRows));
      await p.close();
    });

    await run('a word that appears in no transcript shows no video row', async () => {
      const p = await newPage();
      await p.goto(U + '#/');
      await p.waitForSelector('h1');
      await p.waitForFunction(q => AcademySearch.page(q, { pageSize: 100 }).total > 0, PHRASE, { timeout: 15000 });
      await p.click('#qbtn');
      await p.waitForSelector('#sfs:not([hidden])');
      await p.fill('#sfs-q', 'zzqwxnomatch');
      await p.waitForFunction(() => /No results|result/.test(document.querySelector('#sfs-count').textContent) || document.querySelector('#sfs-res').textContent.includes('No results'));
      const html = await p.textContent('#sfs-res');
      assert.ok(html.indexOf(LABEL) < 0, 'no video label for a non-matching query');
      await p.close();
    });

    await run('no page errors during video search', async () => {
      assert.deepEqual(errs, [], 'page errors: ' + errs.join(' | '));
    });
  } finally {
    await b.close();
  }
  console.log('\n' + (failures.length ? failures.length + ' failed' : 'all passed'));
  process.exit(failures.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
