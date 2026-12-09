// Run: (python3 -m http.server 8124 --bind 127.0.0.1 &) ; NODE_PATH=$(npm root -g) node tests/browser/labkit.cjs
const { chromium } = require('playwright'); const assert = require('assert');
const URL = process.env.LK_URL || 'http://127.0.0.1:8124/tests/fixtures/labkit-harness.html';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1000, height: 800 } }); const p = await ctx.newPage(); const errors = [];
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.addInitScript(() => { window.__audioCtx = 0; const A = window.AudioContext; if (A) { window.AudioContext = function () { window.__audioCtx++; return new A(); }; } });
  await p.goto(URL); await p.evaluate(() => localStorage.clear()); await p.reload();
  const step = m => console.log('ok - ' + m); const state = () => p.evaluate(() => JSON.stringify(window.__lab.session.state)); const res = () => p.locator('#sl-results-fake').innerText();
  assert.ok(/set fader plus trim/i.test(await p.locator('#sl-brief-fake').innerText())); assert.ok(/not rendered audio/.test(await p.locator('#sl-eval-fake').innerText()));
  assert.strictEqual(await p.locator('#sl-results-fake').getAttribute('aria-live'), 'polite'); assert.strictEqual(await p.locator('label[for=fk-fader]').count(), 1); step('task text, evaluation note, live region, labelled controls');
  assert.ok(await p.locator('#sl-bar-fake').evaluate(e => getComputedStyle(e).position) === 'sticky', 'sticky at 1000x800'); step('action bar sticky on large viewport');
  // plausible mistake: too loud
  await p.fill('#fk-fader', '-3'); await p.locator('#fk-fader').blur();
  await p.focus('#sl-score-fake'); const before = await state(); await p.keyboard.press('Enter');
  assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'sl-score-fake'); assert.strictEqual(await state(), before, 'score does not alter state'); assert.strictEqual(await p.evaluate(() => window.__audioCtx), 0);
  let txt = await res(); assert.ok(/needs-work/.test(txt) && /LEVEL_OFF/.test(txt) && /too loud: lower it/.test(txt) && /Observed/.test(txt) && /Expected/.test(txt) && /Points/.test(txt), txt);
  assert.strictEqual(await p.locator('#sl-table-fake tbody tr').count(), 2); assert.ok(await p.locator('#sl-submit-fake').isDisabled()); step('edit -> score gives directional per-objective feedback, state untouched, focus kept');
  // stale
  await p.fill('#fk-trim', '1'); await p.locator('#fk-trim').blur(); assert.ok(/STALE/.test(await p.locator('#sl-stale-fake').innerText())); assert.ok(await p.locator('#sl-banner-fake').count() === 1); step('stale banner after edit');
  await p.click('#fk-mute'); await p.fill('#fk-fader', '-6'); await p.locator('#fk-fader').blur(); await p.fill('#fk-trim', '0'); await p.locator('#fk-trim').blur(); await p.click('#sl-score-fake');
  txt = await res(); assert.strictEqual(await p.locator('#sl-critical-fake li').getAttribute('data-code'), 'CRIT_MUTED'); assert.ok(/needs-work/.test(txt), txt); step('critical failure shown');
  await p.click('#fk-mute'); await p.click('#sl-score-fake'); assert.ok(/100\/100, passed/.test(await res())); assert.ok(await p.locator('#sl-submit-fake').isEnabled()); step('valid solution passes, submit enabled');
  await p.click('#sl-submit-fake'); const rec = await p.evaluate(() => window.__receipts[0]); assert.ok(rec && rec.schema === 3 && rec.id === 'fake' && rec.passed && rec.score === 100); step('receipt via onResult');
  // invalid input
  await p.evaluate(() => { document.getElementById('fk-fader').value = ''; document.getElementById('fk-fader').dispatchEvent(new Event('change')); }); assert.ok(/not applied/.test(await p.locator('#sl-notice-fake').innerText())); step('invalid edit reported, not applied');
  // reload resume
  await p.fill('#fk-trim', '2'); await p.locator('#fk-trim').blur(); const saved = await state();
  await p.reload(); assert.strictEqual(await state(), saved); assert.strictEqual(await p.inputValue('#fk-trim'), '2'); assert.ok(/Resumed/.test(await p.locator('#sl-notice-fake').innerText())); assert.ok(/STALE/.test(await p.locator('#sl-stale-fake').innerText()));
  assert.ok(/att-1-s0/.test(await p.locator('#sl-history-fake').innerText())); step('reload resumes draft, stale flag and history');
  // revise
  await p.click('#sl-revise-fake'); assert.strictEqual(await state(), saved); assert.ok(/Revising/.test(await p.locator('#sl-notice-fake').innerText())); step('revise keeps state');
  // reset
  await p.click('#sl-reset-fake'); assert.strictEqual(await p.inputValue('#fk-fader'), '0'); assert.ok(/No score yet/.test(await res())); assert.ok(/att-1-s0/.test(await p.locator('#sl-history-fake').innerText())); step('reset restores start, keeps history');
  // transfer
  const f0 = await p.evaluate(() => window.__lab.session.fixture.sig); await p.click('#sl-transfer-fake'); const f1 = await p.evaluate(() => window.__lab.session.fixture.sig); assert.notStrictEqual(f0, f1);
  assert.ok(/-7 and -5|-10 and -8/.test(await p.locator('#sl-brief-fake').innerText()), await p.locator('#sl-brief-fake').innerText()); await p.reload(); assert.strictEqual(await p.evaluate(() => window.__lab.session.fixture.sig), f1); step('transfer gives a different equivalent task and persists');
  // unscorable
  await p.click('#fk-break'); await p.click('#sl-score-fake'); txt = await res(); assert.ok(/unscorable \(not a zero\)/.test(txt) && /UNSCORABLE/.test(txt)); step('unscorable shown, not a zero');
  // corrupt draft
  await p.evaluate(() => localStorage.setItem('producer-academy-scorelab-v2:fake', '{bad')); await p.reload(); assert.ok(/archived/.test(await p.locator('#sl-notice-fake').innerText())); assert.strictEqual(await p.evaluate(() => localStorage.getItem('producer-academy-scorelab-v2:fake:archive') !== null), true); step('corrupt draft archived with notice');
  // keyboard-only operation
  await p.focus('#fk-fader'); await p.keyboard.type('-6'); await p.keyboard.press('Tab'); await p.focus('#sl-score-fake'); await p.keyboard.press('Space'); assert.ok(/needs-work|passed/.test(await res())); step('keyboard operable');
  // 320px, sticky off on small viewports
  for (const vp of [{ width: 320, height: 640 }, { width: 320, height: 900 }]) {
    await p.setViewportSize(vp); await p.reload(); await p.fill('#fk-fader', '-3'); await p.locator('#fk-fader').blur(); await p.click('#sl-score-fake');
    const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, over: [...document.querySelectorAll('#lab *')].filter(e => e.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5).map(e => e.tagName + '#' + e.id), pos: getComputedStyle(document.getElementById('sl-bar-fake')).position }));
    assert.ok(m.sw <= m.cw && m.over.length === 0, JSON.stringify(m)); assert.strictEqual(m.pos, 'static', 'not sticky on 320 wide'); }
  step('320px: horizontal overflow = 0, bar not sticky');
  await p.setViewportSize({ width: 800, height: 600 }); await p.reload(); assert.strictEqual(await p.locator('#sl-bar-fake').evaluate(e => getComputedStyle(e).position), 'static'); step('not sticky when viewport height < 700');
  assert.deepStrictEqual(errors, []); step('no console errors'); await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
