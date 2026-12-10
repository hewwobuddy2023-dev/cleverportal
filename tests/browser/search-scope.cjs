'use strict';
// Search scope selector (T-15) in the full-screen search overlay: All / This stage / This lesson / Notes.
// Checks: scope radios exist only in the overlay; "This lesson" and "This stage" keep only results from the open lesson's
// stage or lesson; with no lesson or stage open they say so and show nothing; "Notes" searches the learner's own notes
// (seeded here) and disables the stage, track and match facets; switching back re-enables them; no horizontal overflow at 390.
// Run: python3 -m http.server 8124 --bind 127.0.0.1 (repo root); NODE_PATH=$(npm root -g) node tests/browser/search-scope.cjs
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const C = require('../../app/data/course.json');

const BASE = process.env.BASE || 'http://localhost:8124';
const U = BASE + '/app/academy/index.html';
const LESSON = '06';
const STAGE = C.lessons[LESSON].stageId;
const NOTE = 'Scope test note: the compressor threshold sat too low on the drum bus.';

const expectedMiss = u => u.endsWith('/favicon.ico') || /\/content\/video\/lesson-\d\d\.json$/.test(u) || /\/app\/scorelab\/labs\/[a-z]+\.js$/.test(u);
const waitShell = p => p.waitForFunction(() => window.AcademyShell && typeof AcademyShell.audio === 'function' && AcademyShell.audio());

// Results as [lessonId, stageId] pairs read from the rendered overlay list.
async function shown(p) {
  return p.$$eval('#sfs-res li a[data-lid]', as => as.map(a => {
    const li = a.closest('li');
    const pill = li && li.querySelector('.pill');
    return [a.dataset.lid, pill ? pill.textContent.trim() : ''];
  }));
}
const countText = p => p.textContent('#sfs-count');

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const failures = [];
  const run = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { const m = String(e.message).split('\n')[0]; failures.push(name + ': ' + m); console.log('FAIL ' + name + ': ' + m); } };
  const newPage = async (width, height = 900) => {
    const ctx = await b.newContext({ viewport: { width, height } });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !expectedMiss(m.location().url || '')) errs.push(m.text()); });
    return p;
  };
  const openOverlay = async p => {
    await p.click('#qbtn');
    await p.waitForSelector('#sfs:not([hidden])');
  };
  try {
    await run('scope radios exist in the overlay with All selected by default', async () => {
      const p = await newPage(390);
      await p.goto(U + '#/lesson/' + LESSON);
      await p.waitForSelector('h1');
      await openOverlay(p);
      const labels = await p.$$eval('#sfs .sf-scope label', ls => ls.map(l => l.textContent.trim()));
      assert.deepEqual(labels, ['All', 'This stage', 'This lesson', 'Notes']);
      assert.equal(await p.isChecked('input[name=sfs-scope][value=all]'), true);
      assert.equal(await p.$$eval('#sr-ctl .sf-scope', x => x.length), 0, 'the search page has no scope selector');
      await p.close();
    });

    await run('This lesson keeps only lesson ' + LESSON + '; This stage keeps only its stage; All restores the full list', async () => {
      const p = await newPage(390);
      await p.goto(U + '#/lesson/' + LESSON);
      await p.waitForSelector('h1');
      await openOverlay(p);
      await p.fill('#sfs-q', 'sound');
      await p.waitForFunction(() => document.querySelectorAll('#sfs-res a[data-idx]').length > 0);
      const all = await shown(p);
      assert.ok(all.length > 1 && all.some(([id]) => id !== LESSON), 'query has hits in other lessons');

      // Expected sets come from the full unpaged list (the overlay shows 20 per page).
      const full = await p.evaluate(() => AcademySearch.page('sound', { pageSize: 100 }).results.map(r => [r.lessonId, r.stageId]));
      await p.check('input[name=sfs-scope][value=lesson]');
      const lessonOnly = await shown(p);
      assert.ok(lessonOnly.every(([id]) => id === LESSON), 'only lesson ' + LESSON + ': ' + JSON.stringify(lessonOnly));
      assert.deepEqual(lessonOnly, full.filter(([id]) => id === LESSON), 'lesson scope lists exactly the lesson hits');

      await p.check('input[name=sfs-scope][value=stage]');
      const stageOnly = await shown(p);
      assert.ok(stageOnly.length > 0 && stageOnly.every(([, s]) => s === STAGE), 'only stage ' + STAGE + ': ' + JSON.stringify(stageOnly));
      assert.deepEqual(stageOnly, full.filter(([, s]) => s === STAGE), 'stage scope lists exactly the stage hits');

      await p.check('input[name=sfs-scope][value=all]');
      assert.equal((await shown(p)).length, all.length, 'All restores the full list');
      await p.close();
    });

    await run('This stage and This lesson with no lesson open say so and show no results', async () => {
      const p = await newPage(390);
      await p.goto(U + '#/');
      await p.waitForSelector('h1');
      await openOverlay(p);
      await p.fill('#sfs-q', 'sound');
      await p.check('input[name=sfs-scope][value=stage]');
      assert.match(await countText(p), /Open a lesson or stage first/);
      assert.equal((await shown(p)).length, 0);
      await p.check('input[name=sfs-scope][value=lesson]');
      assert.match(await countText(p), /Open a lesson or stage first/);
      assert.equal((await shown(p)).length, 0);
      await p.close();
    });

    await run('Notes searches the learner note, shows one lesson hit and disables the other facets', async () => {
      const p = await newPage(390);
      await p.goto(U + '#/lesson/' + LESSON);
      await p.waitForSelector('h1');
      await waitShell(p);
      // Seed the learner note in this browser context, then reload so the shell reads it.
      const ok = await p.evaluate(([id, text]) => {
        const r = AcademyState.appendItems(localStorage, [AcademyState.makeNote(id, text)], AcademyShell.opts());
        return !!r && r.ok !== false;
      }, [LESSON, NOTE]);
      assert.ok(ok, 'note seeded');
      await p.reload();
      await p.waitForSelector('h1');
      await openOverlay(p);
      await p.fill('#sfs-q', 'compressor');
      await p.check('input[name=sfs-scope][value=notes]');
      assert.deepEqual(await shown(p), [[LESSON, STAGE]], 'one note hit, for lesson ' + LESSON);
      assert.match(await countText(p), /1 note matches/);
      const snip = await p.textContent('#sfs-res li small');
      assert.match(snip, /compressor threshold/);
      assert.equal(await p.isDisabled('#sfs-stage'), true, 'stage facet disabled in Notes');
      assert.equal(await p.isDisabled('#sfs-match'), true, 'match facet disabled in Notes');
      assert.equal(await p.isDisabled('input[name=sfs-track][value=required]'), true, 'track disabled in Notes');
      await p.check('input[name=sfs-scope][value=all]');
      assert.equal(await p.isDisabled('#sfs-stage'), false, 'stage facet enabled again under All');
      assert.equal(await p.isDisabled('input[name=sfs-track][value=required]'), false, 'track enabled again under All');
      await p.close();
    });

    await run('opening a result from a scoped list still opens its lesson', async () => {
      const p = await newPage(390);
      await p.goto(U + '#/lesson/' + LESSON);
      await p.waitForSelector('h1');
      await openOverlay(p);
      await p.fill('#sfs-q', 'sound');
      await p.check('input[name=sfs-scope][value=lesson]');
      await p.waitForSelector('#sfs-res a[data-idx]');
      await p.click('#sfs-res a[data-idx]');
      await p.waitForFunction(id => location.hash === '#/lesson/' + id, LESSON);
      await p.close();
    });

    await run('scope controls do not overflow at 390 wide', async () => {
      const p = await newPage(390);
      await p.goto(U + '#/lesson/' + LESSON);
      await p.waitForSelector('h1');
      await openOverlay(p);
      await p.fill('#sfs-q', 'sound');
      await p.waitForTimeout(120);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(over <= 0, 'horizontal overflow ' + over + 'px');
      await p.close();
    });

    if (failures.length) throw new Error('failed sections: ' + failures.join(' | '));
    assert.deepEqual(errs, [], 'no page or console errors: ' + errs.join(' | '));
    console.log('search-scope browser test passed');
  } finally {
    await b.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
