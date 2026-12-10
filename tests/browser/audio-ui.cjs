// T-21 browser check: Welcome technical test tone controls (variant A/B, position) wired to the real AcademyAudio controller.
// Run: (python3 -m http.server 8124 --bind 127.0.0.1 &) ; NODE_PATH=$(npm root -g) BASE=http://127.0.0.1:8124 node tests/browser/audio-ui.cjs
// Checks: controls exist; no AudioContext before a trusted click; variant and position reach the controller's player;
// labels say synthetic/technical; no horizontal overflow at 320px; keyboard operable.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const U = BASE + '/app/academy/index.html';
const PREFS = JSON.stringify({ schema: 1, experience: '', welcome: 'pending' });
const step = m => console.log('ok - ' + m);

async function newPage(b, width) {
  const ctx = await b.newContext({ viewport: { width, height: 800 } });
  await ctx.addInitScript(p => {
    if (!localStorage.getItem('producer-academy-prefs-v1')) localStorage.setItem('producer-academy-prefs-v1', p);
    window.__ctxCount = 0;
    const A = window.AudioContext;
    if (A) { window.AudioContext = function () { window.__ctxCount++; return new A(); }; window.AudioContext.prototype = A.prototype; }
  }, PREFS);
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', e => p.errors.push(String(e)));
  p.on('console', m => { if (m.type() === 'error' && !/favicon|\/content\/|\/app\/scorelab\/labs\//.test(m.location().url || '')) p.errors.push(m.text()); });
  return p;
}

(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
  try {
    // ---- desktop: controls, labels, gesture gate, controller wiring ----
    const p = await newPage(b, 1280);
    await p.goto(U + '#/welcome');
    await p.waitForSelector('#tonego');
    await p.waitForFunction(() => window.AcademyShell && typeof AcademyShell.audio === 'function' && AcademyShell.audio());

    assert.equal(await p.locator('input[name=tone-variant]').count(), 2, 'two variant radios');
    assert.equal(await p.locator('input[name=tone-pos]').count(), 3, 'three position radios');
    assert.equal(await p.isChecked('input[name=tone-variant][value=A]'), true, 'variant A default');
    assert.equal(await p.isChecked('input[name=tone-pos][value="0"]'), true, 'centre default');
    step('controls exist: variant A/B radios and left/centre/right position radios');

    const legend = await p.textContent('#tonectl > legend');
    assert.match(legend, /synthetic/i); assert.match(legend, /technical/i);
    const btn = await p.textContent('#tonego');
    assert.match(btn, /synthetic/i); assert.match(btn, /technical/i);
    assert.match(await p.textContent('#tonectl'), /not music/);
    step('labels say synthetic, technical and not music');

    // no AudioContext before any trusted click, including after changing the radios
    assert.equal(await p.evaluate(() => window.__ctxCount), 0, 'no AudioContext on load');
    assert.equal(await p.evaluate(() => AcademyShell.audio().status().contextsCreated), 0);
    await p.click('input[name=tone-variant][value=B]');
    await p.click('input[name=tone-pos][value="1"]');
    assert.equal(await p.evaluate(() => window.__ctxCount), 0, 'radio changes create no AudioContext');
    assert.equal(await p.evaluate(() => AcademyShell.audio().status().players), 0, 'radio changes play nothing');
    step('no AudioContext and no playback before a trusted press; radio changes alone do not start audio');

    // wrap the real controller to capture the player it returns (same controller instance the page uses)
    await p.evaluate(() => {
      const c = AcademyShell.audio(); const orig = c.play.bind(c);
      window.__calls = { setVariant: [], setPosition: [] };
      c.play = function () { const r = orig.apply(this, arguments); if (r && r.player) { window.__player = r.player; ['setVariant', 'setPosition'].forEach(k => { const f = r.player[k].bind(r.player); r.player[k] = function (x) { window.__calls[k].push(x); return f(x); }; }); } window.__playArgs = arguments; return r; };
    });
    await p.click('#tonego');
    assert.equal(await p.evaluate(() => window.__ctxCount), 1, 'trusted press creates one context');
    assert.equal(await p.evaluate(() => window.__playArgs[0]), 'pilot-chord-tones-diag');
    assert.equal(await p.evaluate(() => window.__playArgs[1].variant), 'B', 'play uses the selected variant B');
    assert.equal(await p.evaluate(() => window.__playArgs[1].position), 1, 'play uses the selected position right');
    assert.equal(await p.evaluate(() => window.__player.variant), 'B');
    assert.equal(await p.evaluate(() => window.__player.position), 1);
    step('press plays pilot-chord-tones-diag with the selected variant B and position right');

    await p.click('input[name=tone-variant][value=A]');
    assert.deepEqual(await p.evaluate(() => window.__calls.setVariant), ['A'], 'variant radio reaches player.setVariant');
    assert.equal(await p.evaluate(() => window.__player.variant), 'A');
    await p.click('input[name=tone-pos][value="-1"]');
    assert.deepEqual(await p.evaluate(() => window.__calls.setPosition), [-1], 'position radio reaches player.setPosition');
    assert.equal(await p.evaluate(() => window.__player.position), -1);
    assert.match(await p.textContent('#tonest'), /Position left/);
    step('changing variant and position while playing reaches the controller player (setVariant A, setPosition -1)');

    // keyboard: arrow keys on the radio group change the selection and reach the controller
    await p.focus('input[name=tone-variant][value=A]');
    await p.keyboard.press('ArrowRight');
    assert.equal(await p.isChecked('input[name=tone-variant][value=B]'), true, 'ArrowRight selects variant B');
    assert.equal(await p.evaluate(() => window.__player.variant), 'B', 'keyboard change reaches the controller');
    await p.focus('#tonego'); await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(() => window.__ctxCount), 1, 'Enter on the button reuses the one context');
    step('keyboard operable: arrow keys change variant, Enter presses the test tone button');

    await p.evaluate(() => AcademyShell.audio().stopAll('test'));
    assert.deepEqual(p.errors, [], 'no page errors on desktop');
    await p.close();

    // ---- 320px: no horizontal overflow with the controls shown ----
    const m = await newPage(b, 320);
    await m.goto(U + '#/welcome');
    await m.waitForSelector('#tonectl');
    const over = await m.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.equal(over, 0, 'no horizontal overflow at 320px, got ' + over);
    step('320px: no horizontal overflow with the tone controls shown');
    assert.deepEqual(m.errors, [], 'no page errors at 320px');
    await m.close();
  } finally {
    await b.close();
  }
})().catch(e => { console.error('FAIL', e); process.exit(1); });
