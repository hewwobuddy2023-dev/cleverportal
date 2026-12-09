// Run: (python3 -m http.server 8124 --bind 127.0.0.1 &) ; NODE_PATH=$(npm root -g) node tests/browser/audio.cjs
const { chromium } = require('playwright'); const assert = require('assert');
const URL = process.env.AUDIO_URL || 'http://127.0.0.1:8124/tests/fixtures/audio-harness.html';
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
  const ctx = await b.newContext(); const p = await ctx.newPage(); const errors = [];
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.addInitScript(() => { window.__ctxCount = 0; const A = window.AudioContext; if (A) { window.AudioContext = function () { window.__ctxCount++; return new A(); }; window.AudioContext.prototype = A.prototype; } });
  const step = m => console.log('ok - ' + m);
  const st = () => p.evaluate(() => ({ ctx: window.__ctxCount, has: window.__audio.status().hasContext, state: window.__audio.status().state, players: window.__audio.status().players, nodes: window.__audio.liveNodes() }));
  await p.goto(URL);
  let s = await st(); assert.deepStrictEqual(s, { ctx: 0, has: false, state: 'none', players: 0, nodes: 0 }, JSON.stringify(s)); step('no AudioContext at page load');
  assert.strictEqual(await p.evaluate(() => window.__audio.play('diag-pulse-110').reason), 'no-gesture'); assert.strictEqual((await st()).ctx, 0); step('programmatic play without gesture refused, no context');
  await p.evaluate(() => window.__audio.gesture({ type: 'click', isTrusted: false })); assert.strictEqual((await st()).ctx, 0); step('synthetic (untrusted) event creates no context');
  await p.click('#unlock'); s = await st(); assert.strictEqual(s.ctx, 1); assert.strictEqual(s.state, 'running'); step('trusted click creates exactly one context');
  await p.click('#unlock'); assert.strictEqual((await st()).ctx, 1); step('second gesture reuses context');
  await p.click('#play'); s = await st(); assert.strictEqual(s.players, 1); assert.strictEqual(s.nodes, 1); step('play starts one tone after gesture');
  await p.click('#stop'); s = await st(); assert.strictEqual(s.players, 0); assert.strictEqual(s.nodes, 0); assert.strictEqual(s.state, 'suspended'); step('stopAll stops oscillators and suspends context');
  await p.click('#unlock'); await p.click('#play'); assert.strictEqual((await st()).nodes, 1);
  await p.evaluate(() => window.dispatchEvent(new Event('pagehide'))); s = await st(); assert.strictEqual(s.nodes, 0); assert.strictEqual(s.state, 'suspended'); step('pagehide triggers stopAll');
  await p.click('#unlock'); await p.click('#play'); await p.evaluate(() => window.dispatchEvent(new Event('blur'))); assert.strictEqual((await st()).nodes, 0); step('window blur triggers stopAll');
  await p.click('#unlock'); await p.click('#play'); await p.evaluate(() => window.location.hash = '#/lesson/06'); await new Promise(r => setTimeout(r, 50)); assert.strictEqual((await st()).nodes, 0); step('hash navigation triggers stopAll');
  await p.click('#unlock'); await p.click('#play');
  await p.click('#dispose'); s = await st(); assert.strictEqual(s.nodes, 0); assert.strictEqual(await p.evaluate(() => window.__audio.status().state), 'closed'); assert.strictEqual(s.ctx, 1); step('dispose closes the context');
  await p.click('#unlock'); assert.strictEqual(await p.evaluate(() => window.__last.reason), 'disposed'); assert.strictEqual((await st()).ctx, 1); step('no new context after dispose');
  assert.deepStrictEqual(errors, []); step('no console errors'); await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
