// Run: (python3 -m http.server 8124 &) ; NODE_PATH=$(npm root -g) node tests/browser/scorelab.cjs
const { chromium } = require('playwright'); const assert = require('assert');
const URL = process.env.SL_URL || 'http://127.0.0.1:8124/tests/fixtures/scorelab-harness.html';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 900 } }); const p = await ctx.newPage(); const errors = [];
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.addInitScript(() => { window.__audioCtx = 0; const A = window.AudioContext; window.AudioContext = function () { window.__audioCtx++; return new A(); }; window.webkitAudioContext = window.AudioContext; });
  await p.goto(URL); await p.evaluate(() => localStorage.clear()); await p.reload();
  const log = []; const step = (m) => { log.push(m); console.log('ok - ' + m); };
  const result = () => p.locator('#sl-results').innerText();
  // accessibility basics
  for (const k of ['Playlist (F5)', 'Channel rack (F6)', 'Piano roll (F7)', 'Mixer (F9)']) assert.ok(await p.getByRole('button', { name: k }).count() === 1, k);
  assert.strictEqual(await p.locator('#sl-results').getAttribute('aria-live'), 'polite'); step('window toggle buttons labelled F5/F6/F7/F9, results live region');
  await p.keyboard.press('F7'); assert.strictEqual(await p.locator('#sl-tog-pianoRoll').getAttribute('aria-pressed'), 'true'); await p.keyboard.press('F7'); step('F7 keyboard toggles Piano roll');
  // plausible mistake: edit the SHARED pattern (affects Verse and Drop)
  await p.selectOption('#sl-route-Bass', '3'); await p.fill('#sl-name-3', 'Bass bus'); await p.locator('#sl-name-3').blur();
  await p.locator('#sl-fader-3').focus(); for (let i = 0; i < 12; i++) await p.keyboard.press('ArrowLeft');   // keyboard: -6 dB
  await p.click('#sl-mode-song');
  await p.focus('#sl-score'); const before = await p.evaluate(() => JSON.stringify(window.__lab.session.state)); await p.keyboard.press('Enter');
  assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'sl-score', 'focus stays on Score Lab button');
  assert.strictEqual(await p.evaluate(() => JSON.stringify(window.__lab.session.state)), before, 'score did not mutate state'); assert.strictEqual(await p.evaluate(() => window.__audioCtx), 0, 'no audio started');
  let txt = await result(); assert.ok(/needs-work/.test(txt) && /SCOPE_SHARED_EDIT/.test(txt) && /Observed:/.test(txt) && /Expected:/.test(txt), txt); assert.ok(/Make unique/.test(txt));
  step('mistake (edit shared pattern) scores needs-work with SCOPE_SHARED_EDIT, observed/expected shown, focus unmoved, no audio');
  // edit after scoring -> STALE
  await p.fill('#sl-name-3', 'Bass'); await p.locator('#sl-name-3').blur(); assert.ok(/STALE/.test(await p.locator('#sl-stale').innerText())); step('edit after scoring shows STALE badge');
  // fix route 1: Make unique on Drop, then restore the shared pattern
  await p.click('#sl-unique-c2'); await p.selectOption('#sl-edit-pattern', 'P1'); await p.selectOption('#sl-route-Bass', '1'); await p.selectOption('#sl-edit-pattern', 'P2');
  assert.ok(/3/.test(await p.locator('#sl-route-Bass').inputValue())); await p.fill('#sl-name-3', 'Bass bus'); await p.locator('#sl-name-3').blur();
  assert.ok(/-?\d/.test(await p.locator('#sl-peak-3').innerText())); await p.click('#sl-score'); txt = await result(); assert.ok(/100\/100, passed/.test(txt), txt); step('fix via Make unique -> 100/100 passed (numeric meter text: ' + (await p.locator('#sl-peak-3').innerText()).trim() + ')');
  // submit, reload, draft + score restored
  await p.click('#sl-submit'); assert.strictEqual(await p.evaluate(() => window.__receipts[0].schema), 3);
  await p.reload(); {const rt=await result(),st=await p.locator("#sl-stale").innerText();assert.ok(/100\/100, passed/.test(rt)&&!/STALE/.test(st),"restored: "+rt.slice(0,120)+"|"+st);} assert.ok(/Resumed/.test(await p.locator('#sl-notice').innerText())); step('reload restores draft and last score (not stale), schema 3 receipt emitted');
  // Reset -> default; route 2: duplicate pattern then assign
  await p.click('#sl-reset'); assert.ok(/Reset/.test(await p.locator('#sl-notice').innerText())); assert.strictEqual(await p.evaluate(() => window.__lab.session.state.revision), 0);
  await p.click('#sl-dup-c2'); await p.selectOption('#sl-edit-pattern', 'P2'); await p.selectOption('#sl-route-Bass', '4'); await p.fill('#sl-name-4', 'Sub only'); await p.locator('#sl-name-4').blur();
  await p.locator('#sl-fader-4').focus(); for (let i = 0; i < 12; i++) await p.keyboard.press('ArrowLeft'); await p.selectOption('#sl-clippat-c2', 'P2'); await p.click('#sl-mode-song');
  await p.click('#sl-score'); txt = await result(); assert.ok(/100\/100, passed/.test(txt), txt); step('second valid route (duplicate pattern + assign, insert 4) -> 100/100');
  await p.reload(); assert.ok(/100\/100, passed/.test(await result())); assert.ok(/attempt/i.test(await p.locator('#sl-history').innerText()) && (await p.locator('#sl-history li').count()) >= 3); step('reload again restores; attempt history has >=3 entries');
  // transfer task
  await p.click('#sl-transfer'); const nIns = await p.locator('#sl-strips [role=group]').count(); assert.ok(nIns >= 6, 'inserts+master ' + nIns); step('transfer task offers different insert count (' + (nIns - 1) + ' inserts)');
  // 320px mobile overflow check
  await p.setViewportSize({ width: 320, height: 700 }); const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); console.log('info - 320px horizontal overflow px:', ov);
  assert.deepStrictEqual(errors, [], errors.join('\n')); await b.close(); console.log(log.length + ' browser steps passed');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
