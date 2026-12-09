'use strict';
// Shell redraw (L2) and corrupt lab-receipt migration notice (L3) on the canonical shell (app/academy/index.html).
//   L2: after a Score Lab receipt is saved, the lesson's mastery line and outline update WITHOUT a reload.
//   L3: a corrupt producer-academy-v3-lab-receipts value is named in the migration preview; bytes are untouched;
//       "Start fresh" archives the raw text with reason corrupt-json (no other data is imported).
// Needs playwright + static server on :8124 from repo root (python3 -m http.server 8124 --bind 127.0.0.1).
// NODE_PATH=$(npm root -g) node tests/browser/shell-redraw.cjs
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const cur = require('../../curriculum.json');
const U = (process.env.BASE || 'http://localhost:8124') + '/app/academy/index.html';
const by = Object.fromEntries(cur.map(l => [l.id, l]));
const rx = t => new RegExp('^\\s*' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$');
const CORRUPT = '{"roll":[{"id":"roll","at":';

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const page = async () => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !/favicon\.ico/.test(m.location().url || '')) errs.push(m.text()); });
    return p;
  };
  try {
    // ---- L2: lab result redraws the mastery line and outline without reload (lesson 06: quiz, practice, Score Lab, note) ----
    {
      const p = await page();
      await p.goto(U); await p.waitForSelector('#go'); await p.click('#go'); await p.waitForSelector('.stages');
      const L = by['06'];
      await p.click('.stages >> text=Check');
      for (let i = 0; i < L.questions.length; i++) {
        const q = L.questions[i];
        await p.locator(`fieldset:nth-of-type(${i + 1}) label`, { hasText: rx(q.correct) }).first().locator('input').check();
      }
      await p.click('text=Submit answers');
      assert.match(await p.textContent('#qr'), /passed/);
      await p.click('.stages >> text=Try');
      await p.check('#pr');
      assert.match(await p.textContent('.mastery'), /required lab/, 'before the lab: lab still needed');
      const practicalStatus = () => p.textContent('[data-lab-state][data-kind="practical"]');
      assert.match(await practicalStatus(), /Goal and constraints only/, 'before the lab: Try card not passed');
      // Same passing Score Lab sequence as tests/browser/shell.cjs
      await p.selectOption('#sl-route-Bass', '3'); await p.fill('#sl-name-3', 'Bass bus'); await p.locator('#sl-name-3').blur();
      await p.locator('#sl-fader-3').focus(); for (let i = 0; i < 12; i++) await p.keyboard.press('ArrowLeft');
      await p.click('#sl-mode-song');
      await p.click('#sl-score');
      await p.click('#sl-unique-c2'); await p.selectOption('#sl-edit-pattern', 'P1'); await p.selectOption('#sl-route-Bass', '1');
      await p.selectOption('#sl-edit-pattern', 'P2'); await p.selectOption('#sl-route-Bass', '3');
      await p.fill('#sl-name-3', 'Bass bus'); await p.locator('#sl-name-3').blur();
      await p.click('#sl-score');
      assert.match(await p.locator('#sl-results').innerText(), /passed/);
      const navBefore = await p.evaluate(() => performance.getEntriesByType('navigation')[0].name);
      await p.click('#sl-submit');
      // No reload: the mastery line must drop the lab item by itself.
      await p.waitForFunction(() => { const m = document.querySelector('.mastery'); return m && !/required lab/.test(m.textContent); }, null, { timeout: 5000 });
      const mastery = await p.textContent('.mastery');
      assert.match(mastery, /written note/, 'after the lab: only the note is still needed');
      assert.doesNotMatch(mastery, /required lab/);
      // Try card updates live (still on the Try stage, no reload): the practical status flips to passed.
      await p.waitForFunction(() => { const s = document.querySelector('[data-lab-state][data-kind="practical"]'); return s && /Passed ✓/.test(s.textContent); }, null, { timeout: 5000 });
      assert.match(await practicalStatus(), /Passed ✓/, 'after the lab: Try card shows passed without reload');
      assert.equal(await p.evaluate(() => performance.getEntriesByType('navigation')[0].name), navBefore);
      // Outline row for lesson 06 is not yet mastered (no note), and the stage count is current.
      assert.equal((await p.locator('#outline .item[data-l="06"]').textContent()).trim().startsWith('○'), true, 'outline still open');
      // Note completes mastery; the mastery line and outline row update in place.
      await p.click('.stages >> text=Reflect');
      await p.fill('#note', 'I did the practice and checked the result.');
      await p.waitForFunction(() => /mastered/.test(document.querySelector('.mastery').textContent), null, { timeout: 5000 });
      assert.match(await p.locator('#outline .item[data-l="06"]').textContent(), /✓/, 'outline shows mastered without reload');
      await p.close();
    }

    // ---- L3: corrupt lab receipts are named in the migration preview and archived only on an explicit choice ----
    {
      const p = await page();
      await p.goto(U); await p.waitForSelector('#outline .item', { state: 'attached' });
      await p.evaluate(s => localStorage.setItem('producer-academy-v3-lab-receipts', s), CORRUPT);
      await p.reload();
      await p.waitForSelector('#skp');
      const main = await p.textContent('main');
      assert.match(main, /Bring your earlier progress/);
      assert.match(main, /producer-academy-v3-lab-receipts/, 'corrupt key is named');
      assert.match(main, /not valid JSON/, 'reason is stated');
      assert.match(main, /bytes are not changed|Its bytes/i, 'bytes-untouched statement');
      assert.equal(await p.evaluate(() => localStorage.getItem('producer-academy-v3-lab-receipts')), CORRUPT, 'bytes untouched by the preview');
      assert.equal(await p.evaluate(() => localStorage.getItem('producer-academy-canonical-v1')), null, 'nothing written before a choice');
      await p.click('#skp');
      await p.waitForSelector('#outline .item', { state: 'attached' });
      const arch = await p.evaluate(() => JSON.parse(localStorage.getItem('producer-academy-canonical-v1')).archive);
      const hit = arch.find(a => a.key === 'producer-academy-v3-lab-receipts' && a.reason === 'corrupt-json');
      assert.ok(hit, 'archive entry with reason corrupt-json: ' + JSON.stringify(arch));
      assert.equal(hit.payload, CORRUPT, 'raw text archived verbatim');
      assert.equal(await p.evaluate(() => localStorage.getItem('producer-academy-v3-lab-receipts')), CORRUPT, 'legacy bytes unchanged after start fresh');
      await p.close();
    }

    assert.deepEqual(errs, []);
    console.log('shell redraw browser test passed');
  } finally {
    await b.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
