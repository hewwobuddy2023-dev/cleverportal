'use strict';
// Mobile shell (T-14, T-15, T-22, T-32): outline and notes as sheets with focus return (320 and 390), full-screen mobile search
// with facets and Back restoring query and position, note draft kept across an interruption, lesson cursor restored,
// and result announcements in #result-live without moving focus. Run from repo root:
//   BASE=http://127.0.0.1:8124 NODE_PATH=$(npm root -g) node tests/browser/shell-mobile.cjs
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const cur = require('../../curriculum.json');
const C = require('../../app/data/course.json');

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const U = BASE + '/app/academy/index.html';
const by = Object.fromEntries(cur.map(l => [l.id, l]));
const expectedMiss = u => u.endsWith('/favicon.ico') || /\/content\/video\/lesson-\d\d\.json$/.test(u) || /\/app\/scorelab\/labs\/[a-z]+\.js$/.test(u);
const PREFS = JSON.stringify({ schema: 1, experience: '', welcome: 'done' });

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const failures = [];
  const run = async (name, fn) => { try { await fn(); console.log('ok - ' + name); } catch (e) { const m = String(e.message).split('\n')[0]; failures.push(name + ': ' + m); console.log('FAIL - ' + name + ': ' + m); } };
  const newPage = async (width, height = 800, opts = {}) => {
    const ctx = await b.newContext(Object.assign({ viewport: { width, height } }, opts));
    await ctx.addInitScript(p => { if (!localStorage.getItem('producer-academy-prefs-v1')) localStorage.setItem('producer-academy-prefs-v1', p); }, PREFS);
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !expectedMiss(m.location().url || '')) errs.push(m.text()); });
    return p;
  };
  const active = p => p.evaluate(() => { const a = document.activeElement; return a ? (a.id || a.getAttribute('data-idx') || a.tagName) : null; });
  const inside = (p, sel) => p.evaluate(s => !!document.activeElement.closest(s), sel);
  const overflow = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  try {
    // ---- T-14: outline sheet at 320 and 390 ----
    for (const width of [320, 390]) {
      await run('T-14 outline sheet at ' + width + 'px: dialog, Tab stays inside, Escape closes, focus returns to the trigger', async () => {
        const p = await newPage(width);
        await p.goto(U + '#/lesson/06');
        await p.waitForSelector('#lesson-h');
        assert.equal(await p.isVisible('#outline'), false, 'outline is closed by default on narrow screens');
        await p.click('#menu');
        await p.waitForSelector('#outline.open');
        assert.equal(await p.getAttribute('#outline', 'role'), 'dialog', 'outline is a dialog while open');
        assert.equal(await p.getAttribute('#menu', 'aria-expanded'), 'true');
        assert.ok(await inside(p, '#outline'), 'focus moves into the outline when it opens');
        for (let i = 0; i < 8; i++) {
          await p.keyboard.press('Tab');
          assert.ok(await inside(p, '#outline'), 'Tab ' + (i + 1) + ' stays inside the outline');
        }
        await p.keyboard.press('Escape');
        await p.waitForFunction(() => !document.getElementById('outline').classList.contains('open'));
        assert.equal(await p.isVisible('#outline'), false, 'Escape closes the outline');
        assert.equal(await active(p), 'menu', 'focus returns to the Outline trigger');
        assert.equal(await p.getAttribute('#menu', 'aria-expanded'), 'false');
        assert.equal(await overflow(p), 0, 'no horizontal overflow at ' + width);
        await p.close();
      });
      await run('T-14 notes sheet at ' + width + 'px: dialog, Tab stays inside, Escape closes, focus returns to Notes', async () => {
        const p = await newPage(width);
        await p.goto(U + '#/lesson/06');
        await p.waitForSelector('#notes-open');
        assert.equal(await p.isVisible('#notes-open'), true, 'Notes trigger is shown on narrow screens');
        await p.click('#notes-open');
        await p.waitForSelector('.sheet textarea');
        assert.equal(await p.getAttribute('.sheet', 'role'), 'dialog');
        assert.ok(await inside(p, '.sheet'), 'focus moves into the notes sheet');
        for (let i = 0; i < 6; i++) {
          await p.keyboard.press('Tab');
          assert.ok(await inside(p, '.sheet'), 'Tab ' + (i + 1) + ' stays inside the notes sheet');
        }
        assert.equal(await overflow(p), 0, 'no horizontal overflow with the notes sheet open at ' + width);
        assert.equal(await p.evaluate(() => document.getElementById('main').closest('[inert]') !== null), true, 'page behind the notes sheet is inert');
        assert.equal(await p.evaluate(() => !document.getElementById('announce').closest('[inert]')), true, 'live region stays announceable');
        await p.keyboard.press('Escape');
        await p.waitForFunction(() => !document.querySelector('.sheet'));
        assert.equal(await p.evaluate(() => document.querySelectorAll('[inert]').length), 0, 'inert removed when the notes sheet closes');
        assert.equal(await active(p), 'notes-open', 'focus returns to the Notes trigger');
        await p.close();
      });
    }
    await run('T-14 notes sheet text is the same note as Reflect', async () => {
      const p = await newPage(390);
      await p.goto(U + '#/lesson/06');
      await p.waitForSelector('#notes-open');
      await p.click('#notes-open');
      await p.fill('.sheet textarea', 'Sheet note typed on a phone for the test run.');
      await p.keyboard.press('Escape');
      await p.click('.stages button[data-s=reflect]');
      assert.equal(await p.inputValue('#note'), 'Sheet note typed on a phone for the test run.');
      await p.close();
    });

    // ---- T-15: full-screen search at 390 ----
    await run('T-15 header button opens a full-screen search at 390 with facets; results for "eq" and "sidechain"', async () => {
      const p = await newPage(390);
      await p.goto(U + '#/');
      await p.waitForSelector('#qbtn');
      assert.equal(await p.isVisible('#q'), false, 'header field is replaced by the button on narrow screens');
      await p.click('#qbtn');
      await p.waitForSelector('#sfs:not([hidden])');
      assert.ok(await inside(p, '#sfs'), 'focus moves into the full-screen search');
      await p.fill('#sfs-q', 'eq');
      await p.waitForFunction(() => document.querySelectorAll('#sfs-res a[data-idx]').length > 0);
      const eqCount = await p.textContent('#sfs-count');
      assert.match(eqCount, /results?/);
      // "eq" has 8 hits in the current index (the facet counts are checked against the list, not just the text).
      await p.fill('#sfs-q', 'eq');
      await p.waitForFunction(() => document.querySelectorAll('#sfs-res a[data-idx]').length === 8);
      // Facets: stage narrows the list to that stage only.
      const stage = 'S3-DYNAMICS';
      await p.selectOption('#sfs-stage', stage);
      await p.waitForFunction(() => document.querySelectorAll('#sfs-res a[data-idx]').length === 2);
      const pills = await p.$$eval('#sfs-res li', lis => lis.filter(li => li.querySelector('a[data-idx]')).map(li => li.querySelector('.pill').textContent));
      assert.ok(pills.length === 2 && pills.every(x => x === stage), 'stage facet keeps only ' + stage + ': ' + JSON.stringify(pills));
      await p.selectOption('#sfs-stage', '');
      await p.waitForFunction(() => document.querySelectorAll('#sfs-res a[data-idx]').length === 8);
      await p.check('input[name=sfs-track][value=elective]');
      await p.waitForFunction(() => document.querySelectorAll('#sfs-res a[data-idx]').length === 0);
      assert.match(await p.textContent('#sfs-count'), /^0 results/, 'elective track has no "eq" results in this index');
      await p.check('input[name=sfs-track][value=all]');
      await p.waitForFunction(() => document.querySelectorAll('#sfs-res a[data-idx]').length === 8);
      await p.selectOption('#sfs-match', 'glossary');
      await p.waitForFunction(() => document.querySelectorAll('#sfs-res a[data-idx]').length === 2);
      await p.selectOption('#sfs-match', '');
      await p.waitForFunction(() => document.querySelectorAll('#sfs-res a[data-idx]').length === 8);
      await p.fill('#sfs-q', 'sidechain');
      await p.waitForFunction(() => document.querySelectorAll('#sfs-res a[data-idx]').length === 1);
      await p.fill('#sfs-q', 'eq');
      await p.waitForFunction(() => document.querySelectorAll('#sfs-res a[data-idx]').length === 8);
      await p.keyboard.press('Escape');
      await p.waitForSelector('#sfs[hidden]', { state: 'attached' });
      assert.equal(await active(p), 'qbtn', 'Escape closes the search and returns focus to the Search button');
      assert.equal(await p.inputValue('#q').catch(() => ''), 'eq', 'the header query is kept');
      await p.close();
    });
    await run('T-15 opening a result, then Back, restores query, facet and result position', async () => {
      const p = await newPage(390);
      await p.goto(U + '#/');
      await p.waitForSelector('#qbtn');
      await p.click('#qbtn');
      await p.fill('#sfs-q', 'eq');
      await p.waitForFunction(() => document.querySelectorAll('#sfs-res a[data-idx]').length === 8);
      await p.selectOption('#sfs-stage', 'S3-ROUTE');
      await p.waitForFunction(() => document.querySelectorAll('#sfs-res a[data-idx]').length === 2);
      await p.click('#sfs-res a[data-idx="1"]');
      await p.waitForFunction(() => location.hash.startsWith('#/lesson/'));
      await p.waitForSelector('main h1');  // lesson 40 is locked on a fresh profile: the page is its h1 and a locked callout
      const lessonHash = await p.evaluate(() => location.hash);
      assert.match(lessonHash, /^#\/lesson\/\d\d$/);
      await p.goBack();
      await p.waitForFunction(() => location.hash.startsWith('#/search/'));
      await p.waitForSelector('#sr-res a[data-idx]');
      assert.equal(await p.evaluate(() => location.hash), '#/search/eq', 'Back returns to the search route');
      assert.equal(await p.inputValue('#q').catch(() => ''), 'eq', 'query restored');
      assert.equal(await p.inputValue('#sr-stage'), 'S3-ROUTE', 'stage facet restored');
      assert.equal(await p.$$eval('#sr-res a[data-idx]', a => a.length), 2, 'filtered results restored');
      assert.equal(await active(p), '1', 'the result that was opened has focus again (position restored)');
      await p.close();
    });
    await run('T-15 desktop search route shows facets too', async () => {
      const p = await newPage(1280);
      await p.goto(U + '#/search/sidechain');
      await p.waitForSelector('#sr-res');
      assert.ok(await p.isVisible('#sr-stage'), 'stage facet on the search page');
      assert.ok(await p.$('input[name=sr-track][value=elective]'), 'track facet on the search page');
      assert.match(await p.textContent('#sr-count'), /results?/);
      await p.close();
    });

    // ---- T-22: note draft survives an interruption; lesson cursor restored ----
    await run('T-22 unsaved note text is restored after reload; lesson cursor restored', async () => {
      const p = await newPage(1280);
      await p.goto(U + '#/lesson/06');
      await p.waitForSelector('#lesson-h');
      await p.click('.stages button[data-s=reflect]');
      await p.waitForSelector('#note');
      const text = 'A half-written reflection that must survive an interruption.';
      await p.fill('#note', text);
      await p.reload();
      await p.waitForSelector('#note');
      assert.equal(await p.inputValue('#note'), text, 'draft restored after reload');
      assert.ok(await p.isVisible('.draft-note'), 'the learner is told a draft was restored');
      assert.equal(await p.getAttribute('.stages button[data-s=reflect]', 'aria-current'), 'true', 'lesson cursor: Reflect is reopened');
      await p.waitForFunction(() => localStorage.getItem('academy-note-draft:06') === null, null, { timeout: 5000 });
      assert.match(await p.evaluate(() => JSON.stringify(AcademyState.loadCanonical(localStorage).state.notes)), /interruption/, 'the restored draft is saved as the note');
      await p.reload();
      await p.waitForSelector('#note');
      assert.equal(await p.inputValue('#note'), text, 'saved note shown after reload');
      assert.equal(await p.isVisible('.draft-note'), false, 'no draft notice once saved');
      await p.close();
    });
    await run('T-22 a stale draft is offered in Reflect and saved as the note', async () => {
      const p = await newPage(1280);
      await p.goto(U + '#/lesson/06');
      await p.waitForSelector('#lesson-h');
      await p.evaluate(() => localStorage.setItem('academy-note-draft:06', JSON.stringify({ text: 'stale draft text', at: 1 })));
      await p.click('.stages button[data-s=reflect]');
      await p.waitForSelector('#note');
      assert.equal(await p.inputValue('#note'), 'stale draft text', 'a draft is offered when it differs from the saved note');
      await p.waitForFunction(() => localStorage.getItem('academy-note-draft:06') === null, null, { timeout: 5000 });
      await p.close();
    });
    await run('T-22 lesson cursor: Try stage is reopened after reload', async () => {
      const p = await newPage(1280);
      await p.goto(U + '#/lesson/06');
      await p.waitForSelector('#lesson-h');
      await p.click('.stages button[data-s=try]');
      await p.reload();
      await p.waitForSelector('#lesson-h');
      assert.equal(await p.getAttribute('.stages button[data-s=try]', 'aria-current'), 'true');
      await p.close();
    });

    // ---- T-32: result announcements ----
    await run('T-32 quiz result is announced in #result-live and focus does not move', async () => {
      const L = by['06'];
      const pass = await newPage(1280);
      await pass.goto(U + '#/lesson/06');
      await pass.waitForSelector('#lesson-h');
      await pass.click('.stages button[data-s=check]');
      await pass.waitForSelector('#qf');
      for (let i = 0; i < L.questions.length; i++) {
        const q = L.questions[i];
        const re = new RegExp('^\\s*' + q.correct.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$');
        await pass.locator('#qf fieldset').nth(i).locator('label', { hasText: re }).locator('input').check();
      }
      await pass.click('text=Submit answers');
      await pass.waitForFunction(() => /passed/.test(document.getElementById('result-live').textContent));
      assert.match(await pass.textContent('#result-live'), /Knowledge check passed: \d+ of \d+ correct/);
      assert.equal(await pass.getAttribute('#result-live', 'aria-live'), 'polite');
      assert.equal(await pass.evaluate(() => document.activeElement.textContent.trim()), 'Submit answers', 'focus stays on the submit button');
      await pass.close();

      const fail = await newPage(1280);
      await fail.goto(U + '#/lesson/06');
      await fail.waitForSelector('#lesson-h');
      await fail.click('.stages button[data-s=check]');
      await fail.waitForSelector('#qf');
      for (let i = 0; i < L.questions.length; i++) {
        const q = L.questions[i];
        const wrong = q.options.find(o => o !== q.correct);
        const re = new RegExp('^\\s*' + wrong.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$');
        await fail.locator('#qf fieldset').nth(i).locator('label', { hasText: re }).locator('input').check();
      }
      await fail.click('text=Submit answers');
      await fail.waitForFunction(() => /Knowledge check: 0 of/.test(document.getElementById('result-live').textContent));
      await fail.close();
    });
    await run('T-32 Score Lab result is announced on Submit (lesson 06 lab, a passing routing edit)', async () => {
      const p = await newPage(1280);
      await p.goto(U + '#/lesson/06');
      await p.waitForSelector('#lesson-h');
      // A passing routing edit (checked with ScoreLab.score in node): duplicate the Drop clip's pattern, send Bass to Insert 3, set Insert 3 to -10 dB, Song mode.
      await p.evaluate(() => {
        const sess = ScoreLab.newSession(0);
        const s = sess.state;
        const pid = ScoreLab.makeUnique(s, 'c2');
        ScoreLab.setPatternRoute(s, pid, 'Bass', 3);
        ScoreLab.setInsertGain(s, 3, -10);
        ScoreLab.setMode(s, 'song');
        ScoreLab.save(sess, localStorage);
      });
      await p.click('.stages button[data-s=try]');
      await p.waitForSelector('#sl-score');
      await p.click('#sl-score');
      await p.waitForFunction(() => !document.getElementById('sl-submit').disabled, null, { timeout: 8000 });
      await p.click('#sl-submit');
      await p.waitForFunction(() => /Score Lab result/.test(document.getElementById('result-live').textContent), null, { timeout: 5000 });
      assert.match(await p.textContent('#result-live'), /^Score Lab result: passed, \d+ points\.$/);
      await p.close();
    });
    await run('T-32 quiz results are not announced twice (no second status region on #qr)', async () => {
      const p = await newPage(1280);
      await p.goto(U + '#/lesson/06');
      await p.waitForSelector('#lesson-h');
      await p.click('.stages button[data-s=check]');
      assert.equal(await p.getAttribute('#qr', 'role'), null);
      await p.close();
    });

    await run('no horizontal overflow at 320, 390 and 1280 on the new screens', async () => {
      const bad = [];
      for (const width of [320, 390, 1280]) {
        const p = await newPage(width, 700);
        for (const route of ['#/search/eq', '#/portfolio', '#/lesson/06']) {
          await p.goto(U + route);
          await p.waitForSelector('h1');
          await p.waitForTimeout(120);
          const over = await overflow(p);
          if (over > 0) bad.push(width + ' ' + route + ' +' + over);
        }
        if (width < 861) {
          await p.goto(U + '#/search/eq');
          await p.waitForSelector('h1');
          await p.click('#qbtn');
          await p.waitForSelector('#sfs:not([hidden])');
          await p.waitForTimeout(120);
          const over = await overflow(p);
          if (over > 0) bad.push(width + ' search overlay +' + over);
          await p.keyboard.press('Escape');
        }
        await p.close();
      }
      assert.deepEqual(bad, [], 'horizontal overflow');
    });

    if (failures.length) throw new Error('failed sections: ' + failures.join(' | '));
    assert.deepEqual(errs, [], 'no page or console errors: ' + errs.join(' | '));
    console.log('shell-mobile browser test passed');
  } finally {
    await b.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
