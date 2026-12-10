'use strict';
// T-15 and A7.5/T-22 (mobile shell): at 390px the full-screen search overlay keeps its query and result position across
// a result open and browser Back; an unsaved lesson note draft survives a reload without an explicit save and survives
// closing the notes sheet with Escape.
// Run from repo root:
//   BASE=http://127.0.0.1:8124 NODE_PATH=$(npm root -g) timeout 300 node tests/browser/search-back-and-draft.cjs
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const U = BASE + '/app/academy/index.html';
const expectedMiss = u => u.endsWith('/favicon.ico') || /\/content\/video\/lesson-\d\d\.json$/.test(u) || /\/app\/scorelab\/labs\/[a-z]+\.js$/.test(u);
const PREFS = JSON.stringify({ schema: 1, experience: '', welcome: 'done' });
const NOTE = 'Short draft text';           // 16 characters: under the 20-character note minimum, so it is a draft only
const DRAFT_KEY = 'academy-note-draft:06';

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const failures = [];
  const run = async (name, fn) => {
    try { await fn(); console.log('ok - ' + name); }
    catch (e) { const m = String(e.message).split('\n')[0]; failures.push(name + ': ' + m); console.log('FAIL - ' + name + ': ' + m); }
  };
  const newPage = async (width, height = 800) => {
    const ctx = await b.newContext({ viewport: { width, height } });
    await ctx.addInitScript(p => { if (!localStorage.getItem('producer-academy-prefs-v1')) localStorage.setItem('producer-academy-prefs-v1', p); }, PREFS);
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !expectedMiss(m.location().url || '')) errs.push(m.text()); });
    return p;
  };
  const active = p => p.evaluate(() => { const a = document.activeElement; return a ? (a.id || a.getAttribute('data-idx') || a.tagName) : null; });

  try {
    // ---- T-15: full-screen search at 390, Back restores query and result position ----
    await run('T-15 at 390px: query, facet and opened result position are restored after Back', async () => {
      const p = await newPage(390);
      await p.goto(U + '#/');
      await p.waitForSelector('#qbtn');
      await p.click('#qbtn');
      await p.waitForSelector('#sfs:not([hidden])');
      await p.fill('#sfs-q', 'eq');
      await p.waitForFunction(() => document.querySelectorAll('#sfs-res a[data-idx]').length === 8);
      await p.selectOption('#sfs-stage', 'S3-ROUTE');
      await p.waitForFunction(() => document.querySelectorAll('#sfs-res a[data-idx]').length === 2);
      const openedText = await p.textContent('#sfs-res a[data-idx="1"]');
      await p.click('#sfs-res a[data-idx="1"]');
      await p.waitForFunction(() => location.hash.startsWith('#/lesson/'));
      await p.waitForSelector('main h1');
      await p.goBack();
      await p.waitForFunction(() => location.hash.startsWith('#/search/'));
      await p.waitForSelector('#sr-res a[data-idx]');
      assert.equal(await p.evaluate(() => location.hash), '#/search/eq', 'Back returns to the search route');
      assert.equal(await p.inputValue('#q'), 'eq', 'query restored in the header field');
      assert.equal(await p.inputValue('#sr-stage'), 'S3-ROUTE', 'stage facet restored');
      assert.equal(await p.$$eval('#sr-res a[data-idx]', a => a.length), 2, 'filtered results restored');
      assert.equal(await active(p), '1', 'the opened result (index 1) has focus again');
      assert.equal(await p.textContent('#sr-res a[data-idx="1"]'), openedText, 'focused result is the one that was opened');
      assert.equal(await p.evaluate(() => { const o = document.getElementById('sfs'); return !o || o.hidden; }), true, 'overlay is closed after opening a result');
      await p.close();
    });

    // ---- A7.5/T-22: note draft survives reload and closing the notes sheet ----
    await run('A7.5/T-22 at 390px: unsaved note draft is restored after reload without an explicit save', async () => {
      const p = await newPage(390);
      await p.goto(U + '#/lesson/06');
      await p.waitForSelector('#lesson-h');
      await p.click('#notes-open');
      await p.waitForSelector('#sheet-note');
      await p.fill('#sheet-note', NOTE);
      // Reload straight away: no explicit save, and the 700 ms autosave timer is dropped by the reload.
      await p.reload();
      await p.waitForSelector('#lesson-h');
      assert.equal(await p.evaluate(k => localStorage.getItem(k) !== null, DRAFT_KEY), true, 'draft is still stored under ' + DRAFT_KEY);
      const stored = JSON.parse(await p.evaluate(k => localStorage.getItem(k), DRAFT_KEY));
      assert.equal(stored.text, NOTE, 'stored draft text matches what was typed');
      await p.click('#notes-open');
      await p.waitForSelector('#sheet-note');
      assert.equal(await p.inputValue('#sheet-note'), NOTE, 'draft text restored in the notes sheet after reload');
      await p.close();
    });

    await run('A7.5/T-22 at 390px: draft text persists after Escape closes the notes sheet', async () => {
      const p = await newPage(390);
      await p.goto(U + '#/lesson/06');
      await p.waitForSelector('#lesson-h');
      await p.click('#notes-open');
      await p.waitForSelector('#sheet-note');
      await p.fill('#sheet-note', NOTE);
      await p.keyboard.press('Escape');
      await p.waitForSelector('#sheet-note', { state: 'detached' });
      assert.equal(await active(p), 'notes-open', 'focus returns to the Notes trigger');
      // Autosave may move the text from the draft store into the saved note; either way the text must persist.
      await p.waitForTimeout(1200);
      const persisted = await p.evaluate(([k, t]) => {
        const d = localStorage.getItem(k);
        return !!d && JSON.parse(d).text === t;
      }, [DRAFT_KEY, NOTE]);
      const savedHas = await p.evaluate(t => {
        const s = AcademyState.loadCanonical(localStorage).state.notes || [];
        return s.some(n => n.target === '06' && String(n.text || '') === t);
      }, NOTE);
      assert.ok(persisted || savedHas, 'text persists in the draft store or the saved note after Escape');
      await p.click('#notes-open');
      await p.waitForSelector('#sheet-note');
      assert.equal(await p.inputValue('#sheet-note'), NOTE, 'reopened notes sheet shows the same text');
      await p.close();
    });

    if (failures.length) throw new Error('failed sections: ' + failures.join(' | '));
    assert.deepEqual(errs, [], 'no page or console errors: ' + errs.join(' | '));
    console.log('search-back-and-draft browser test passed');
  } finally {
    await b.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
