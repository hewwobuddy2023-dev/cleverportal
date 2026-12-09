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
  // T-21: two labelled variants (A sine, B triangle) and a stereo position, measured as rendered output.
  // The same AcademyAudio.play() path runs; only the AudioContext is an OfflineAudioContext (or a real one for the live checks).
  // A trusted click is needed for gesture(), so each controller is created in the page and started by page.click.
  const VM = [{ id: 'diag-tone-110', kind: 'synthetic-diagnostic', label: 'Synthetic diagnostic tone at 110 Hz, technical level test; not music', license: 'generated-in-repo', loudnessCeilingDb: -18,
    variants: [{ id: 'A', wave: 'sine', label: 'Variant A: synthetic diagnostic sine tone' }, { id: 'B', wave: 'triangle', label: 'Variant B: synthetic diagnostic triangle tone' }] }];
  const tp = await ctx.newPage(); const tErrors = [];
  tp.on('pageerror', e => tErrors.push(String(e))); tp.on('console', m => { if (m.type() === 'error') tErrors.push(m.text()); });
  await tp.setContent('<button type="button" id="go">Start</button><output id="o"></output>');
  await tp.addScriptTag({ path: require('path').join(__dirname, '../../app/audio/audio.js') });
  await tp.evaluate(() => { document.getElementById('go').addEventListener('click', e => { window.__gesture = window.__ctl.gesture(e); }); });
  const CEIL = Math.pow(10, -18 / 20);
  const measure = async (variant, position) => {
    await tp.evaluate((m) => { window.__off = null; window.__ctl = AcademyAudio.create({ AudioContext: function () { return window.__off = new OfflineAudioContext(2, 24000, 48000); }, manifest: m }); window.__play = null; }, VM);
    await tp.click('#go');
    return tp.evaluate(async ([v, pos]) => {
      const opts = { variant: v }; if (pos !== null) opts.position = pos;
      const r = window.__ctl.play('diag-tone-110', opts); if (!r.ok) return { reason: r.reason };
      const buf = await window.__off.startRendering();
      const ch = []; for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); let pk = 0, sq = 0; for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > pk) pk = a; sq += d[i] * d[i]; } ch.push({ peak: pk, rms: Math.sqrt(sq / d.length) }); }
      return { variant: r.player.variant, position: r.player.position, ch, sampleRate: buf.sampleRate, length: buf.length };
    }, [variant, position]);
  };
  const A0 = await measure('A', null), B0 = await measure('B', null);
  assert.equal(A0.variant, 'A'); assert.equal(B0.variant, 'B');
  for (const [name, r] of [['A', A0], ['B', B0]]) {
    r.ch.forEach((c, i) => { assert.ok(c.peak <= CEIL + 1e-6, name + ' ch' + i + ' peak ' + c.peak + ' over ceiling ' + CEIL); assert.ok(c.peak < 1, name + ' clipping'); });
    assert.ok(r.ch[0].rms > 0.02 && r.ch[1].rms > 0.02, name + ' centre sound present on both channels');
    assert.ok(Math.abs(r.ch[0].rms - r.ch[1].rms) < 1e-6, name + ' centre is symmetric');
  }
  console.log('ok - measured centre peaks A ' + A0.ch[0].peak.toFixed(4) + ' B ' + B0.ch[0].peak.toFixed(4) + ' ceiling ' + CEIL.toFixed(4) + ' (no clipping)');
  const L = await measure('A', -1), R = await measure('A', 1);
  assert.ok(L.ch[0].peak >= 0.95 * CEIL && L.ch[0].peak <= CEIL + 1e-6, 'hard left peak at ceiling, got ' + L.ch[0].peak);
  assert.ok(L.ch[1].rms < 1e-6, 'hard left: right channel silent, rms ' + L.ch[1].rms);
  assert.ok(R.ch[0].rms < 1e-6 && R.ch[1].rms > 0.05, 'hard right: left silent');
  console.log('ok - position -1 left only (rms ' + L.ch[0].rms.toFixed(4) + '), +1 right only (rms ' + R.ch[1].rms.toFixed(4) + ')');
  const LB = await measure('B', -1);
  assert.ok(LB.ch[0].peak <= CEIL + 1e-6 && LB.ch[0].peak >= 0.95 * CEIL, 'variant B hard left within ceiling');
  // RMS: sine RMS = peak/sqrt2, triangle RMS = peak/sqrt3 (peak at the ceiling)
  assert.ok(Math.abs(L.ch[0].rms - CEIL / Math.SQRT2) / (CEIL / Math.SQRT2) < 0.02, 'sine RMS ' + L.ch[0].rms);
  assert.ok(Math.abs(LB.ch[0].rms - CEIL / Math.sqrt(3)) / (CEIL / Math.sqrt(3)) < 0.02, 'triangle RMS ' + LB.ch[0].rms);
  console.log('ok - RMS sine ' + L.ch[0].rms.toFixed(4) + ' (peak/sqrt2), triangle ' + LB.ch[0].rms.toFixed(4) + ' (peak/sqrt3)');
  // live checks with a real AudioContext: play A, switch to B, move the position, stop: node count and context state
  await tp.evaluate((m) => { window.__ctl = AcademyAudio.create({ AudioContext: window.AudioContext, manifest: m }); window.__play = null; }, VM);
  await tp.click('#go');
  const live = await tp.evaluate(() => {
    const c = window.__ctl; const r = c.play('diag-tone-110', { variant: 'A', position: 0 }); if (!r.ok) return { reason: r.reason };
    const sw = r.player.setVariant('B'), pos = r.player.setPosition(0.5), again = r.player.setVariant('B');
    const nodesDuring = c.liveNodes(); const badVar = r.player.setVariant('Q');
    c.stopAll('test');
    return { sw, pos, again, nodesDuring, nodesAfter: c.liveNodes(), state: c.status().state, badVar };
  });
  assert.deepEqual(live.sw, { ok: true, variant: 'B', changed: true }); assert.equal(live.pos.ok, true); assert.equal(live.again.changed, false);
  assert.equal(live.nodesDuring, 1); assert.equal(live.nodesAfter, 0); assert.equal(live.state, 'suspended'); assert.equal(live.badVar.reason, 'unknown-variant');
  step('live: play A, switch to B, position 0.5, stopAll leaves 0 nodes and a suspended context');
  assert.deepStrictEqual(tErrors, []); step('variant measurement page: no console errors');
  assert.deepStrictEqual(errors, []); step('no console errors'); await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
