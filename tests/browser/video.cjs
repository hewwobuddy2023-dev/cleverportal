// Run: (python3 -m http.server 8124 --bind 127.0.0.1 &) ; NODE_PATH=$(npm root -g) node tests/browser/video.cjs
const { chromium } = require('playwright');
const assert = require('assert');
const BASE = process.env.VC_URL || 'http://127.0.0.1:8124/tests/fixtures/video-harness.html';
const KEY = 'producer-academy-video-v1';

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1000, height: 800 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  const open = async (qs, width) => {
    if (width) await p.setViewportSize({ width, height: 800 });
    await p.goto(BASE + '?' + qs);
    await p.waitForFunction(() => window.__ready === true);
  };
  const step = (m) => console.log('ok - ' + m);
  const ev = () => p.evaluate(() => window.__evidence.slice());
  const txt = (sel) => p.locator(sel).innerText();
  const status = () => txt('.vc-status');
  const timeline = () => txt('.vc-time');
  const gateVisible = () => p.locator('.vc-gate').isVisible();
  const items = () => p.locator('.vc-transcript li').count();
  const submit = () => p.locator('.vc-gate button[type=submit]').click();
  const clickNext = () => p.locator('.vc-controls button').nth(2).click();
  const clickPlay = () => p.locator('.vc-controls button').nth(0).click();
  const pick = (i) => p.locator('input[name$="-choice"][value="' + i + '"]').check();

  // Fresh storage for lesson 04.
  await p.goto(BASE + '?lesson=04');
  await p.evaluate(() => localStorage.clear());
  await open('lesson=04');

  // 1. Initial render
  assert.match(await txt('.vc h2'), /Checkpoints: lesson 04/);
  assert.match(await txt('.vc-badge'), /Synthetic technical diagnostic\. No media file/);
  assert.match(await txt('.vc-objective'), /L04-O1, L04-O2/);
  assert.match(await timeline(), /Timeline 0 of 50 s/);
  assert.strictEqual(await items(), 1);
  assert.strictEqual(await gateVisible(), false);
  assert.strictEqual(await p.locator('.vc-segnav button').isDisabled(), true);
  assert.strictEqual(await p.locator('.vc-transcript').getAttribute('tabindex'), '0');
  step('renders title, synthetic label, objective, timeline, transcript (keyboard-focusable), gate hidden');

  // 2. Step to checkpoint at 20
  await clickNext(); assert.match(await timeline(), /Timeline 10 of 50/);
  await clickNext(); assert.match(await timeline(), /Timeline 20 of 50/);
  assert.strictEqual(await gateVisible(), true);
  assert.strictEqual(await p.locator('.vc-controls button:has-text("Next step")').isDisabled(), true);
  assert.strictEqual(await p.evaluate(() => document.activeElement.tagName), 'LEGEND');
  assert.strictEqual(await items(), 3, 'steps after 20 are not revealed');
  step('timeline stops at checkpoint 20, Next disabled, focus moves to checkpoint, later steps hidden');

  // 3. Submit without answer
  await submit();
  assert.match(await status(), /Choose an answer first/); assert.strictEqual((await ev()).length, 0);
  step('no answer selected: no evidence, clear message');

  // 4. Wrong answer
  await pick(1); await submit();
  let e = await ev();
  assert.strictEqual(e.length, 1); assert.strictEqual(e[0].correct, false);
  assert.deepStrictEqual(Object.keys(e[0]).sort(), ['at', 'checkpointId', 'correct', 'lessonId', 'segmentId']);
  assert.strictEqual(e[0].lessonId, '04'); assert.strictEqual(e[0].segmentId, 'L04-S1'); assert.strictEqual(e[0].checkpointId, 'L04-S1-C1');
  assert.strictEqual(typeof e[0].at, 'number');
  assert.match(await status(), /Not yet/); assert.match(await timeline(), /Timeline 20 of 50/); assert.strictEqual(await gateVisible(), true);
  step('wrong answer: evidence correct=false, no advance, retry allowed');

  // 5. Keyboard only: focus radio, Space to select, Tab to submit, Enter to submit
  await p.focus('input[name$="-choice"][value="0"]');
  await p.keyboard.press('Space');
  await p.keyboard.press('Tab');
  assert.strictEqual(await p.evaluate(() => document.activeElement.textContent), 'Check answer');
  await p.keyboard.press('Enter');
  e = await ev();
  assert.strictEqual(e.length, 2); assert.strictEqual(e[1].correct, true);
  assert.match(await status(), /^Correct\./);
  assert.strictEqual(await gateVisible(), false);
  assert.strictEqual(await p.evaluate(() => document.activeElement.textContent), 'Next step');
  step('keyboard-only answer (Space, Tab, Enter): correct evidence, gate released, focus to Next step');

  // 6. Reload resumes at saved position, answered checkpoint stays answered
  const stored = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  assert.strictEqual(stored.v, 1); assert.strictEqual(stored.lessons['04'].segmentId, 'L04-S1');
  assert.strictEqual(stored.lessons['04'].t, 20); assert.strictEqual(stored.lessons['04'].passed['L04-S1-C1'], true);
  await p.reload(); await p.waitForFunction(() => window.__ready === true);
  assert.match(await timeline(), /Timeline 20 of 50/); assert.strictEqual(await gateVisible(), false); assert.strictEqual(await items(), 3);
  assert.strictEqual((await ev()).length, 0, 'resume does not replay evidence');
  step('reload resumes at 20 with checkpoint 1 still passed; no evidence replayed');

  // 7. Play stops at checkpoint 45 (tick 50 ms)
  await open('lesson=04&tick=50');
  assert.match(await timeline(), /Timeline 20 of 50/);
  await clickPlay();
  await p.waitForFunction(() => document.querySelector('.vc-gate') && !document.querySelector('.vc-gate').hidden, null, { timeout: 5000 });
  assert.match(await timeline(), /Timeline 45 of 50/);
  assert.strictEqual(await p.locator('.vc-controls button').first().innerText(), 'Play');
  assert.strictEqual(await p.locator('.vc-controls button').first().isDisabled(), true);
  assert.strictEqual((await ev()).length, 0, 'no evidence created by playing (evidence array is per page load)');
  step('Play runs to checkpoint 45 and stops; Play is disabled while the gate is open');

  // 8. Answer 45, finish segment
  await pick(0); await submit();
  assert.match(await status(), /^Correct\./);
  await clickNext(); assert.match(await timeline(), /Timeline 50 of 50/);
  assert.strictEqual(await p.locator('.vc-segnav button').isDisabled(), false);
  await p.locator('.vc-segnav button').click();
  assert.match(await txt('.vc-meta'), /Segment 2 of 2: Release and loop settings/);
  step('segment 1 completes only after all checkpoints; Next segment unlocks and advances');

  // 9. Segment 2
  await clickNext(); assert.match(await timeline(), /Timeline 15 of 50/);
  await clickNext(); assert.match(await timeline(), /Timeline 25 of 50/);
  assert.strictEqual(await gateVisible(), true);
  await pick(0); await submit();
  await clickNext(); assert.match(await timeline(), /Timeline 40 of 50/);
  assert.strictEqual(await gateVisible(), true);
  await pick(0); await submit();
  await clickNext(); assert.match(await timeline(), /Timeline 50 of 50/);
  assert.match(await status(), /All checkpoints in this lesson are complete/);
  e = await ev();
  // Evidence is per page load (the page was reopened for Play), so this covers answers since then.
  assert.deepStrictEqual(e.map((x) => x.correct), [true, true, true]);
  assert.deepStrictEqual(e.map((x) => x.checkpointId), ['L04-S1-C2', 'L04-S2-C1', 'L04-S2-C2']);
  assert.ok(e.every((x) => x.lessonId === '04' && typeof x.at === 'number'));
  const fin = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  assert.strictEqual(fin.lessons['04'].done['L04-S1'], true); assert.strictEqual(fin.lessons['04'].done['L04-S2'], true);
  step('lesson 04 complete: 3 evidence records after Play, both segments saved as done');

  // 10. Lesson 06 renders its own content
  await open('lesson=06');
  assert.match(await txt('.vc-meta'), /Segment 1 of 2: Unique pattern and Bass routing/);
  assert.match(await txt('.vc h2'), /lesson 06/);
  step('lesson 06 text lesson renders from content/video/lesson-06.json');

  // 11. Invalid segments: third-party videoId is refused, no playback controls
  await open('lesson=04&invalid=1');
  assert.match(await txt('.vc-error'), /videoId must be ""/);
  assert.strictEqual(await p.locator('.vc-controls').count(), 0);
  assert.strictEqual((await ev()).length, 0);
  step('invalid segment (third-party videoId) shows an alert and no playback controls');

  // 12. 320px: no horizontal overflow, with the checkpoint form open
  await p.evaluate(() => localStorage.clear());
  await open('lesson=04', 320);
  await clickNext(); await clickNext();
  assert.strictEqual(await gateVisible(), true);
  const over = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, bw: document.body.scrollWidth, cw: document.documentElement.clientWidth }));
  assert.ok(over.sw <= 320 && over.bw <= 320, JSON.stringify(over));
  await p.setViewportSize({ width: 320, height: 800 });
  const over2 = await p.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(over2 <= 320, 'scrollWidth ' + over2);
  step('320px: no horizontal overflow with checkpoint open (scrollWidth ' + over2 + ')');

  assert.deepStrictEqual(errors, [], 'page errors: ' + errors.join(' | '));
  step('no page errors');
  await b.close();
  console.log('ALL VIDEO BROWSER CHECKS PASSED');
})().catch((e) => { console.error('FAIL', e && e.stack || e); process.exit(1); });
