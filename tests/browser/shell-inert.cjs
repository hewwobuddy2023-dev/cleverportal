'use strict';
// N3 (A8-R3): while the outline sheet or the search overlay is open, the page behind it is inert and aria-hidden
// (header, main and every other body-level sibling of the sheet's path; live regions are left alone). Tab cannot reach the
// background, Escape or ← Back closes the sheet, the background is restored, and focus returns to the trigger. 320 and 390 px.
// Run from repo root:  BASE=http://127.0.0.1:8124 NODE_PATH=$(npm root -g) node tests/browser/shell-inert.cjs
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const U = BASE + '/app/academy/index.html';
const expectedMiss = u => u.endsWith('/favicon.ico') || /\/content\/video\/lesson-\d\d\.json$/.test(u) || /\/app\/scorelab\/labs\/[a-z]+\.js$/.test(u);
const PREFS = JSON.stringify({ schema: 1, experience: '', welcome: 'done' });
const LIVE = ['announce', 'result-live'];

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const failures = [];
  const run = async (name, fn) => { try { await fn(); console.log('ok - ' + name); } catch (e) { const m = String(e.message).split('\n')[0]; failures.push(name + ': ' + m); console.log('FAIL - ' + name + ': ' + m); } };
  const newPage = async (width, height = 800) => {
    const ctx = await b.newContext({ viewport: { width, height } });
    await ctx.addInitScript(p => { if (!localStorage.getItem('producer-academy-prefs-v1')) localStorage.setItem('producer-academy-prefs-v1', p); }, PREFS);
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !expectedMiss(m.location().url || '')) errs.push(m.text()); });
    return p;
  };
  const active = p => p.evaluate(() => { const a = document.activeElement; return a ? (a.id || a.getAttribute('data-idx') || a.tagName) : null; });
  const inside = (p, sel) => p.evaluate(s => !!document.activeElement.closest(s), sel);
  // Background while a sheet is open. topSel: the body-level element that holds the sheet (the outline sits in .wrap next to main;
  // the search overlay is itself a body child). Header, main and every other body-level sibling of that path are inert + aria-hidden.
  // The sheet and its path are not inert; the live regions are never hidden.
  const background = (p, topSel, sheetSel) => p.evaluate(({ topSel, sheetSel, LIVE }) => {
    const bad = [];
    const top = document.querySelector(topSel);
    const kids = [...document.body.children].filter(e => e.tagName !== 'SCRIPT' && !LIVE.includes(e.id) && e !== top);
    kids.forEach(k => { if (!k.inert || k.getAttribute('aria-hidden') !== 'true') bad.push('sibling ' + (k.id || k.tagName)); });
    // main and header are unreachable: each is inert itself or sits inside an inert, aria-hidden ancestor (.wrap for main).
    const hidden = n => !!(n.closest('[inert]') && n.closest('[aria-hidden="true"]'));
    if (!hidden(document.getElementById('main'))) bad.push('main not inert');
    if (!hidden(document.querySelector('header'))) bad.push('header not inert');
    if (top.inert || top.getAttribute('aria-hidden') === 'true') bad.push('path node ' + topSel + ' inert');
    const sheet = document.querySelector(sheetSel);
    if (sheet.inert || sheet.getAttribute('aria-hidden') === 'true') bad.push('sheet ' + sheetSel + ' inert');
    LIVE.forEach(id => { const n = document.getElementById(id); if (n && (n.inert || n.getAttribute('aria-hidden') === 'true')) bad.push('live region hidden ' + id); });
    return bad;
  }, { topSel, sheetSel, LIVE });
  // Nothing inert anywhere, and no body-level element aria-hidden (the outline's own decorative bar is inside the sheet, not checked).
  const restored = p => p.evaluate(() => {
    const out = [...document.querySelectorAll('[inert]')].map(n => 'inert ' + (n.id || n.tagName));
    [...document.body.children].forEach(e => { if (e.getAttribute('aria-hidden') === 'true') out.push('aria-hidden ' + (e.id || e.tagName)); });
    return out;
  });

  try {
    for (const width of [320, 390]) {
      await run('N3 outline sheet at ' + width + 'px: background inert + aria-hidden, Tab stays in the sheet, Escape restores', async () => {
        const p = await newPage(width);
        await p.goto(U + '#/lesson/06');
        await p.waitForSelector('#lesson-h');
        assert.deepEqual(await restored(p), [], 'nothing inert before the sheet opens');
        await p.click('#menu');
        await p.waitForSelector('#outline.open');
        assert.deepEqual(await background(p, '.wrap', '#outline'), [], 'background inert while the outline is open');
        assert.ok(await inside(p, '#outline'), 'focus is in the outline');
        for (let i = 0; i < 12; i++) {
          await p.keyboard.press('Tab');
          assert.ok(await inside(p, '#outline'), 'Tab ' + (i + 1) + ' stays inside the outline');
        }
        for (let i = 0; i < 4; i++) {
          await p.keyboard.press('Shift+Tab');
          assert.ok(await inside(p, '#outline'), 'Shift+Tab ' + (i + 1) + ' stays inside the outline');
        }
        await p.keyboard.press('Escape');
        await p.waitForFunction(() => !document.getElementById('outline').classList.contains('open'));
        assert.deepEqual(await restored(p), [], 'background restored when the outline closes');
        assert.equal(await active(p), 'menu', 'focus returns to the Outline trigger');
        await p.close();
      });
      await run('N3 outline sheet at ' + width + 'px: the Close button restores the background and focus', async () => {
        const p = await newPage(width);
        await p.goto(U + '#/lesson/06');
        await p.waitForSelector('#lesson-h');
        await p.click('#menu');
        await p.waitForSelector('#outline.open');
        await p.click('#oclose');
        await p.waitForFunction(() => !document.getElementById('outline').classList.contains('open'));
        assert.deepEqual(await restored(p), [], 'background restored after Close');
        assert.equal(await active(p), 'menu', 'focus returns to the Outline trigger after Close');
        await p.close();
      });
      await run('N3 search overlay at ' + width + 'px: background inert + aria-hidden, Tab stays in the overlay, Escape restores', async () => {
        const p = await newPage(width);
        await p.goto(U + '#/');
        await p.waitForSelector('#qbtn');
        await p.click('#qbtn');
        await p.waitForSelector('#sfs:not([hidden])');
        assert.deepEqual(await background(p, '#sfs', '#sfs'), [], 'background inert while the search overlay is open');
        assert.ok(await inside(p, '#sfs'), 'focus is in the overlay');
        for (let i = 0; i < 12; i++) {
          await p.keyboard.press('Tab');
          assert.ok(await inside(p, '#sfs'), 'Tab ' + (i + 1) + ' stays inside the search overlay');
        }
        await p.keyboard.press('Shift+Tab');
        assert.ok(await inside(p, '#sfs'), 'Shift+Tab stays inside the search overlay');
        await p.keyboard.press('Escape');
        await p.waitForSelector('#sfs[hidden]', { state: 'attached' });
        assert.deepEqual(await restored(p), [], 'background restored when the overlay closes');
        assert.equal(await active(p), 'qbtn', 'focus returns to the Search button');
        await p.close();
      });
      await run('N3 search overlay at ' + width + 'px: ← Back restores the background and focus', async () => {
        const p = await newPage(width);
        await p.goto(U + '#/');
        await p.waitForSelector('#qbtn');
        await p.click('#qbtn');
        await p.waitForSelector('#sfs:not([hidden])');
        await p.click('#sfs-back');
        await p.waitForSelector('#sfs[hidden]', { state: 'attached' });
        assert.deepEqual(await restored(p), [], 'background restored after ← Back');
        assert.equal(await active(p), 'qbtn', 'focus returns to the Search button after ← Back');
        await p.close();
      });
      await run('N3 outline sheet closed by a route change leaves nothing inert', async () => {
        const p = await newPage(width);
        await p.goto(U + '#/lesson/06');
        await p.waitForSelector('#lesson-h');
        await p.click('#menu');
        await p.waitForSelector('#outline.open');
        await p.evaluate(() => { location.hash = '#/progress'; });
        await p.waitForFunction(() => location.hash === '#/progress');
        await p.waitForSelector('#main h1');
        assert.deepEqual(await restored(p), [], 'nothing inert after the route change closed the sheet');
        await p.close();
      });
    }
    await run('N3 desktop (1280): no sheet, so nothing is made inert', async () => {
      const p = await newPage(1280);
      await p.goto(U + '#/lesson/06');
      await p.waitForSelector('#lesson-h');
      assert.deepEqual(await restored(p), [], 'no inert or aria-hidden body child on desktop');
      await p.close();
    });

    if (failures.length) throw new Error('failed sections: ' + failures.join(' | '));
    assert.deepEqual(errs, [], 'no page or console errors: ' + errs.join(' | '));
    console.log('shell-inert browser test passed');
  } finally {
    await b.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
