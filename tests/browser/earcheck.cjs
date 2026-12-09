// Run: (python3 -m http.server 8124 --bind 127.0.0.1 &) ; NODE_PATH=$(npm root -g) node tests/browser/earcheck.cjs
const { chromium } = require('playwright'); const assert = require('assert');
const BASE = process.env.EARCHECK_URL || 'http://127.0.0.1:8124/tests/fixtures/earcheck-harness.html';
const step = m => console.log('ok - ' + m);
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
  const errors = [];

  async function scenario(query) {
    const ctx = await b.newContext();
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(String(e)));
    p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await p.addInitScript(() => {
      window.__ctxCount = 0; const A = window.AudioContext;
      if (A) { window.AudioContext = function () { window.__ctxCount++; return new A(); }; window.AudioContext.prototype = A.prototype; }
    });
    await p.goto(BASE + (query || ''));
    const st = () => p.evaluate(() => ({
      ctx: window.__ctxCount,
      nodes: window.__audio ? window.__audio.liveNodes() : 0,
      body: document.getElementById('ec').textContent
    }));
    return { ctx, p, st };
  }

  // A: audio flow, gesture gate, calibration, item, evidence, resume
  {
    const { ctx, p, st } = await scenario('?seed=2&count=4');
    let s = await st();
    assert.strictEqual(s.ctx, 0, 'no AudioContext on load'); assert.ok(/Step 1 of 2/.test(s.body), 'calibration shown');
    assert.strictEqual(await p.evaluate(() => window.__ec.items.length), 4);
    step('load: no AudioContext, calibration gate shown, items generated');

    await p.evaluate(() => window.__audio.gesture({ type: 'click', isTrusted: false }));
    assert.strictEqual((await st()).ctx, 0); step('untrusted gesture creates no context');

    assert.strictEqual(await p.getByRole('button', { name: 'Confirm level' }).isDisabled(), true);
    await p.getByRole('button', { name: 'Play reference' }).click();
    s = await st(); assert.strictEqual(s.ctx, 1); assert.strictEqual(s.nodes, 1); step('trusted click on Play reference starts one tone');
    assert.strictEqual(await p.getByRole('button', { name: 'Confirm level' }).isDisabled(), false); step('confirm enabled only after reference heard');

    await p.evaluate(() => { const r = document.getElementById('ec-level'); r.value = '100'; r.dispatchEvent(new Event('input')); });
    assert.ok(/100%/.test((await st()).body)); assert.strictEqual((await st()).ctx, 1); step('level slider (max 100%) changes label without playing');

    await p.getByRole('button', { name: 'Confirm level' }).click();
    assert.ok(/Item 1 of 4/.test((await st()).body)); step('confirmed level opens item 1 of 4');

    const submit = p.locator('[data-ec-submit]');
    assert.strictEqual(await submit.isDisabled(), true); step('submit disabled before hearing and answering');
    await p.getByRole('button', { name: /^Play$/ }).click();
    assert.ok((await st()).nodes >= 1); step('Play starts item tones through the controller');
    assert.strictEqual(await submit.isDisabled(), true, 'still needs an answer');
    await p.locator('input[name="ec-answer"]').first().check();
    assert.strictEqual(await submit.isDisabled(), false); step('submit enabled after heard and answered');
    await submit.click();
    let ev = await p.evaluate(() => window.__evidence);
    assert.strictEqual(ev.length, 1); assert.strictEqual(ev[0].method, 'ear'); assert.strictEqual(ev[0].outcome.competence, true);
    assert.strictEqual(ev[0].outcome.mode, 'audio'); assert.strictEqual(ev[0].objectiveId, 'ear-test'); assert.strictEqual(ev[0].lessonId, '06');
    step('answer records one audio-mode evidence item (method ear, competence true)');
    assert.strictEqual(await p.evaluate(() => document.activeElement && document.activeElement.className), 'ec-feedback'); step('focus moves to feedback after submit');

    await p.reload();
    s = await st();
    assert.ok(/Item 2 of 4/.test(s.body), 'resume index: ' + s.body.slice(0, 200)); assert.ok(!/Step 1 of 2/.test(s.body)); step('reload resumes at item 2 with calibration kept');
    assert.strictEqual(await p.evaluate(() => window.__evidence.length), 0, 'no re-emitted evidence on resume');
    step('resume does not re-emit evidence');
    await ctx.close();
  }

  // B: keyboard operability
  {
    const { ctx, p, st } = await scenario('?seed=2&count=2');
    await p.focus('button:has-text("Play reference")');
    await p.keyboard.press('Enter');
    assert.strictEqual((await st()).ctx, 1); step('keyboard Enter on Play reference starts audio (trusted key event)');
    await p.keyboard.press('Tab');
    const focused = await p.evaluate(() => document.activeElement && document.activeElement.textContent);
    assert.strictEqual(focused, 'Repeat'); step('tab moves focus from Play reference to Repeat');
    await ctx.close();
  }

  // C: level-match item with trim
  {
    const { ctx, p, st } = await scenario('?items=lm');
    await p.getByRole('button', { name: 'Play reference' }).click();
    await p.getByRole('button', { name: 'Confirm level' }).click();
    assert.ok(/Comparison trim/.test((await st()).body)); step('level-match item shows trim control');
    await p.evaluate(() => { const r = document.getElementById('ec-trim'); r.value = '6'; r.dispatchEvent(new Event('input')); });
    assert.ok(/6 dB/.test((await st()).body)); step('trim output reflects slider');
    await p.getByRole('button', { name: /^Play$/ }).click();
    await p.locator('[data-ec-submit]').click();
    const ev = await p.evaluate(() => window.__evidence);
    assert.strictEqual(ev.length, 1); assert.strictEqual(ev[0].outcome.correct, true); assert.strictEqual(ev[0].method, 'ear');
    assert.strictEqual(ev[0].outcome.pass, true); step('trim cancelling a -6 dB offset matches and records a pass');
    await ctx.close();
  }

  // D1: no audio controller -> text mode only, no evidence competence
  {
    const { ctx, p, st } = await scenario('?noaudio=1&seed=2&count=2');
    let s = await st();
    assert.strictEqual(s.ctx, 0); assert.ok(/Audio is unavailable/.test(s.body)); assert.ok(/Text transcript/.test(s.body)); step('no audio: transcript mode, labelled not evidence');
    assert.strictEqual(await p.getByRole('button', { name: /^Play$/ }).count(), 0); step('no audio: no Play control offered');
    await p.locator('input[name="ec-answer"]').first().check();
    await p.locator('[data-ec-submit]').click();
    const ev = await p.evaluate(() => window.__evidence);
    assert.strictEqual(ev[0].method, 'ear-fallback'); assert.strictEqual(ev[0].outcome.pass, false); assert.strictEqual(ev[0].outcome.competence, false);
    step('text-mode answer recorded as ear-fallback, pass false, competence false');
    await ctx.close();
  }

  // D2: audio available but learner chooses transcript for an item
  {
    const { ctx, p, st } = await scenario('?seed=3&count=2');
    await p.getByRole('button', { name: 'Play reference' }).click();
    await p.getByRole('button', { name: 'Confirm level' }).click();
    await p.getByRole('button', { name: /Use text transcript instead/ }).click();
    assert.ok(/Text transcript/.test((await st()).body)); step('learner can switch an item to transcript');
    await p.locator('input[name="ec-answer"]').first().check();
    await p.locator('[data-ec-submit]').click();
    const ev = await p.evaluate(() => window.__evidence);
    assert.strictEqual(ev[0].method, 'ear-fallback'); assert.strictEqual(ev[0].outcome.competence, false); step('transcript answer never counts as ear competence');
    await ctx.close();
  }

  // E: 320px safe
  {
    const ctx = await b.newContext({ viewport: { width: 320, height: 640 } });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(String(e)));
    await p.goto(BASE + '?noaudio=1&seed=2&count=2');
    const sw = await p.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(sw <= 320, 'scrollWidth ' + sw); step('320px viewport: no horizontal overflow (scrollWidth ' + sw + ')');
    await ctx.close();
  }

  assert.deepStrictEqual(errors, []); step('no page or console errors');
  await b.close();
  console.log('\nall earcheck browser checks passed');
})().catch(async e => { console.error('FAIL', e); process.exit(1); });
