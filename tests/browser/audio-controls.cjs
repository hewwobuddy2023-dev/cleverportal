// T-21 browser check: audio controls (two variants A/B, stereo position) on the REAL manifest entry.
// Run: (python3 -m http.server 8124 --bind 127.0.0.1 &) ; NODE_PATH=$(npm root -g) node tests/browser/audio-controls.cjs
// Gesture-gated: no AudioContext before a trusted click; nothing plays on page load (no autoplay).
const { chromium } = require('playwright'); const assert = require('assert'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const root = path.join(__dirname, '..', '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'app', 'audio', 'manifest.json'), 'utf8'));
const ENTRY = manifest.entries.find(e => Array.isArray(e.variants));
assert.ok(ENTRY, 'manifest has an entry with variants');
const CEIL = Math.pow(10, ENTRY.loudnessCeilingDb / 20);
const step = m => console.log('ok - ' + m);

(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
  const ctx = await b.newContext(); const errors = [];
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.addInitScript(() => { window.__ctxCount = 0; const A = window.AudioContext; if (A) { window.AudioContext = function () { window.__ctxCount++; return new A(); }; window.AudioContext.prototype = A.prototype; } });
  // Page served from the repo root so the real audio.js is used; manifest is passed in from disk (same bytes).
  await p.goto(BASE + '/app/audio/manifest.json');
  await p.setContent('<button type="button" id="go">Start</button>');
  await p.addScriptTag({ path: path.join(root, 'app', 'audio', 'audio.js') });
  await p.evaluate((m) => { window.__manifest = m; window.__ctl = AcademyAudio.create({ AudioContext: window.AudioContext, manifest: m }); window.__ctl.bindLifecycle(window, document); }, manifest.entries);
  await p.evaluate(() => { document.getElementById('go').addEventListener('click', e => { window.__gesture = window.__ctl.gesture(e); }); });
  const st = () => p.evaluate(() => ({ ctx: window.__ctxCount, s: window.__ctl.status(), nodes: window.__ctl.liveNodes() }));

  // ---- gesture gate and no autoplay ----
  let s = await st(); assert.equal(s.ctx, 0); assert.equal(s.s.hasContext, false); step('no AudioContext and no sound at page load (no autoplay)');
  assert.equal(await p.evaluate((id) => window.__ctl.play(id, { variant: 'B', position: 0.5 }).reason, ENTRY.id), 'no-gesture');
  s = await st(); assert.equal(s.ctx, 0); step('play with variant and position refused without a gesture, no context');
  await p.evaluate(() => window.__ctl.gesture({ type: 'click', isTrusted: false }));
  assert.equal((await st()).ctx, 0); step('synthetic (untrusted) click creates no context');
  await p.click('#go'); s = await st(); assert.equal(s.ctx, 1); assert.equal(s.s.state, 'running'); step('trusted click creates exactly one context');
  await p.evaluate(() => { window.__ctl.stopAll('setup'); });

  // ---- rendered output via OfflineAudioContext (same controller path; only the context is offline) ----
  const measure = async (variant, position) => {
    await p.evaluate((m) => {
      window.__off = null;
      window.__ctl2 = AcademyAudio.create({ AudioContext: function () { return window.__off = new OfflineAudioContext(2, 24000, 48000); }, manifest: m });
    }, manifest.entries);
    await p.evaluate(() => { window.__g2 = window.__ctl2.gesture({ type: 'click', isTrusted: true }); });
    return p.evaluate(async ([id, v, pos]) => {
      const o = { variant: v }; if (pos !== null) o.position = pos;
      const r = window.__ctl2.play(id, o); if (!r.ok) return { reason: r.reason };
      const buf = await window.__off.startRendering();
      const ch = []; for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); let pk = 0, sq = 0; for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > pk) pk = a; sq += d[i] * d[i]; } ch.push({ peak: pk, rms: Math.sqrt(sq / d.length) }); }
      return { variant: r.player.variant, position: r.player.position, ch };
    }, [ENTRY.id, variant, position]);
  };
  const A0 = await measure('A', null), B0 = await measure('B', null);
  assert.equal(A0.variant, 'A'); assert.equal(B0.variant, 'B');
  for (const [name, r] of [['A', A0], ['B', B0]]) {
    r.ch.forEach((c, i) => { assert.ok(c.peak <= CEIL + 1e-6, name + ' ch' + i + ' peak ' + c.peak + ' over ceiling ' + CEIL); assert.ok(c.peak < 1, name + ' clipping'); });
    assert.ok(r.ch[0].rms > 0.02 && r.ch[1].rms > 0.02, name + ' centre sound on both channels');
    assert.ok(Math.abs(r.ch[0].rms - r.ch[1].rms) < 1e-6, name + ' centre symmetric');
  }
  step('variant A and B rendered output stay within the manifest ceiling (' + CEIL.toFixed(4) + ') without clipping');

  const L = await measure('A', -1), R = await measure('A', 1), C = await measure('A', 0);
  assert.ok(L.ch[0].peak >= 0.95 * CEIL && L.ch[0].peak <= CEIL + 1e-6, 'hard left peak, got ' + L.ch[0].peak);
  assert.ok(L.ch[1].rms < 1e-6, 'hard left: right silent, rms ' + L.ch[1].rms);
  assert.ok(R.ch[0].rms < 1e-6 && R.ch[1].rms > 0.05, 'hard right: left silent');
  assert.ok(Math.abs(C.ch[0].rms - C.ch[1].rms) < 1e-6 && C.ch[0].rms > 0.02, 'centre: both channels equal');
  step('position -1 is left only, +1 is right only, 0 is centred (rendered)');

  const LB = await measure('B', -1);
  assert.ok(LB.ch[0].peak <= CEIL + 1e-6 && LB.ch[0].peak >= 0.95 * CEIL, 'variant B hard left within ceiling');
  assert.ok(Math.abs(L.ch[0].rms - CEIL / Math.SQRT2) / (CEIL / Math.SQRT2) < 0.02, 'sine RMS ' + L.ch[0].rms);
  assert.ok(Math.abs(LB.ch[0].rms - CEIL / Math.sqrt(3)) / (CEIL / Math.sqrt(3)) < 0.02, 'triangle RMS ' + LB.ch[0].rms);
  step('variant A is a sine (RMS peak/sqrt2) and variant B a triangle (RMS peak/sqrt3)');

  // ---- live checks on a real AudioContext: switch variant, move position, stop ----
  await p.evaluate(() => { window.__ctl.gesture({ type: 'click', isTrusted: true }); });
  const live = await p.evaluate((id) => {
    const c = window.__ctl; const r = c.play(id, { variant: 'A', position: 0 }); if (!r.ok) return { reason: r.reason };
    const sw = r.player.setVariant('B'), pos = r.player.setPosition(0.5), again = r.player.setVariant('B');
    const during = c.liveNodes(), bad = r.player.setVariant('Q');
    c.stopAll('test');
    return { sw, pos, again, during, after: c.liveNodes(), state: c.status().state, bad };
  }, ENTRY.id);
  assert.deepStrictEqual(live.sw, { ok: true, variant: 'B', changed: true }); assert.equal(live.pos.ok, true);
  assert.equal(live.again.changed, false); assert.equal(live.during, 1); assert.equal(live.after, 0);
  assert.equal(live.state, 'suspended'); assert.equal(live.bad.reason, 'unknown-variant');
  step('live: play A, switch to B, position 0.5, stopAll leaves 0 nodes and a suspended context');

  // ---- lifecycle: hiding the page stops a playing variant ----
  await p.evaluate((id) => { window.__ctl.gesture({ type: 'click', isTrusted: true }); window.__ctl.play(id, { variant: 'B', position: -0.5 }); }, ENTRY.id);
  assert.equal((await st()).nodes, 1);
  await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  assert.equal((await st()).nodes, 0); step('pagehide stops a playing variant');

  assert.deepStrictEqual(errors, []); step('no console or page errors');
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
