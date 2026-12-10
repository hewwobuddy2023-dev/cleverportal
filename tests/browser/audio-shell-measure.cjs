// A4.3/A4.4 browser measurement: the canonical shell Welcome technical test tone, measured from the live output.
// Run: (python3 -m http.server 8124 --bind 127.0.0.1 &) ; NODE_PATH=$(npm root -g) BASE=http://127.0.0.1:8124 node tests/browser/audio-shell-measure.cjs
// Method: every press is a real click on #tonego. The page's AudioContext is wrapped before any script runs; any connection
// into that context's destination is routed through a ScriptProcessor tap (silent output) that records the rendered
// L/R blocks with their audio-clock time. The shell's own controller (AcademyShell.audio) plays the tone; nothing is re-rendered.
// Checks: peak under the manifest ceiling with no clipping; variant A (sine) vs B (triangle) spectra differ;
// position left/right/centre channel energy; nothing sounds after the 3 s stop and no nodes remain live.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const U = BASE + '/app/academy/index.html';
const root = path.join(__dirname, '..', '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'app', 'audio', 'manifest.json'), 'utf8'));
const ENTRY = manifest.entries.find(e => e.id === 'pilot-chord-tones-diag');
assert.ok(ENTRY && Array.isArray(ENTRY.variants), 'manifest entry pilot-chord-tones-diag with variants');
const CEIL = Math.pow(10, ENTRY.loudnessCeilingDb / 20);
const PREFS = JSON.stringify({ schema: 1, experience: '', welcome: 'pending' });
const step = m => console.log('ok - ' + m);

const TAP_INIT = () => {
  const RealAC = window.AudioContext; if (!RealAC) return;
  window.__taps = [];
  const origConnect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dest, ...rest) {
    const c = dest && dest.context;
    if (c && dest === c.destination && c.__tap && this !== c.__tap) return origConnect.call(this, c.__tap, ...rest);
    return origConnect.call(this, dest, ...rest);
  };
  window.AudioContext = function () {
    const c = new RealAC();
    const sp = c.createScriptProcessor(1024, 2, 2);
    const rec = { ctx: c, chunks: [] };
    c.__tap = sp;
    sp.onaudioprocess = e => {
      const L = Float32Array.from(e.inputBuffer.getChannelData(0)), R = Float32Array.from(e.inputBuffer.getChannelData(1));
      rec.chunks.push({ t: e.playbackTime !== undefined ? e.playbackTime : c.currentTime, L, R });
    };
    sp.connect(c.destination);
    window.__taps.push(rec);
    return c;
  };
  window.AudioContext.prototype = RealAC.prototype;
};

// Runs in the page: analyse the chunks recorded since index b. Self-contained (serialised by Playwright).
const ANALYSE = (args) => {
  const { b, stopT, freq, sr } = args;
  const all = window.__taps[0].chunks.slice(b);
  const energy = c => { let e = 0; for (let i = 0; i < c.L.length; i++) e += Math.abs(c.L[i]) + Math.abs(c.R[i]); return e; };
  const sounding = all.filter(c => c.t < stopT && energy(c) > 0);
  const t0 = sounding.length ? sounding[0].t : null;
  const playing = all.filter(c => t0 !== null && c.t >= t0 && c.t < stopT);
  const tail = all.filter(c => c.t >= stopT + 0.1);
  const cat = k => { const n = playing.reduce((s, c) => s + c[k].length, 0), out = new Float32Array(n); let o = 0; playing.forEach(c => { out.set(c[k], o); o += c[k].length; }); return out; };
  const L = cat('L'), R = cat('R');
  const peak = x => { let p = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > p) p = a; } return p; };
  const rms = x => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, x.length)); };
  const amp = (x, f) => { let re = 0, im = 0; const w = 2 * Math.PI * f / sr; for (let n = 0; n < x.length; n++) { re += x[n] * Math.cos(w * n); im -= x[n] * Math.sin(w * n); } return 2 * Math.hypot(re, im) / x.length; };
  const N = 8192, mid = Math.max(0, Math.floor(L.length / 2) - N / 2), win = L.subarray(mid, mid + N);
  const a1 = amp(win, freq), a3 = amp(win, 3 * freq);
  return {
    t0, stopT, durS: t0 === null ? null : stopT - t0, playingChunks: playing.length,
    peakL: peak(L), peakR: peak(R), rmsL: rms(L), rmsR: rms(R), a1, a3, ratio3: a3 / a1,
    tailChunks: tail.length, tailMax: tail.reduce((m, c) => Math.max(m, peak(c.L), peak(c.R)), 0)
  };
};

async function newPage(b, width) {
  const ctx = await b.newContext({ viewport: { width, height: 800 } });
  await ctx.addInitScript(p => {
    if (!localStorage.getItem('producer-academy-prefs-v1')) localStorage.setItem('producer-academy-prefs-v1', p);
  }, PREFS);
  await ctx.addInitScript(TAP_INIT);
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', e => p.errors.push(String(e)));
  p.on('console', m => { if (m.type() === 'error' && !/favicon|\/content\/|\/app\/scorelab\/labs\//.test(m.location().url || '')) p.errors.push(m.text()); });
  return p;
}

(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
  try {
    const p = await newPage(b, 1280);
    await p.goto(U + '#/welcome');
    await p.waitForSelector('#tonego');
    await p.waitForFunction(() => window.AcademyShell && typeof AcademyShell.audio === 'function' && AcademyShell.audio());
    // No audio before any press: no context, no tap, no chunks.
    assert.equal(await p.evaluate(() => (window.__taps || []).length), 0, 'no AudioContext before a press');
    step('no AudioContext before a trusted press (page load)');

    const press = async (variant, pos) => {
      await p.click(`input[name=tone-variant][value=${variant}]`);
      await p.click(`input[name=tone-pos][value="${pos}"]`);
      await p.evaluate(() => { document.getElementById('tonest').textContent = ''; });
      const before = await p.evaluate(() => (window.__taps && window.__taps[0] ? window.__taps[0].chunks.length : 0));
      await p.click('#tonego');
      await p.waitForFunction(() => /stopped/.test(document.getElementById('tonest').textContent), null, { timeout: 8000, polling: 25 });
      const { stopT, sr } = await p.evaluate(() => ({ stopT: window.__taps[0].ctx.currentTime, sr: window.__taps[0].ctx.sampleRate }));
      const status = await p.evaluate(() => ({ live: AcademyShell.audio().liveNodes(), players: AcademyShell.audio().status().players, state: AcademyShell.audio().status().state }));
      await p.waitForTimeout(700); // let the tail render into the tap
      const m = await p.evaluate(ANALYSE, { b: before, stopT: stopT, freq: 110, sr });
      return Object.assign(m, status);
    };

    const C_A = await press('A', 0);
    console.log(JSON.stringify({ run: 'A centre', ...C_A }));
    const C_B = await press('B', 0);
    console.log(JSON.stringify({ run: 'B centre', ...C_B }));
    const L_A = await press('A', -1);
    console.log(JSON.stringify({ run: 'A left', ...L_A }));
    const R_A = await press('A', 1);
    console.log(JSON.stringify({ run: 'A right', ...R_A }));

    // ---- captured sound exists and is bounded by the manifest ceiling (no clipping) ----
    for (const [name, r] of [['A centre', C_A], ['B centre', C_B], ['A left', L_A], ['A right', R_A]]) {
      assert.ok(r.playingChunks > 20, name + ': no captured sound (' + r.playingChunks + ' chunks)');
      assert.ok(Math.max(r.peakL, r.peakR) <= CEIL + 1e-4, name + ' peak ' + Math.max(r.peakL, r.peakR) + ' over ceiling ' + CEIL);
      assert.ok(Math.max(r.peakL, r.peakR) < 1, name + ' clipping');
    }
    step('captured peak for A and B (centre, left, right) within the manifest ceiling ' + CEIL.toFixed(4) + ' with no clipping');

    // ---- duration: stops after 3 s of sound ----
    for (const [name, r] of [['A centre', C_A], ['B centre', C_B], ['A left', L_A], ['A right', R_A]]) {
      assert.ok(r.durS > 2.5 && r.durS < 3.5, name + ' sounded for ' + r.durS + ' s (expected about 3 s)');
    }
    step('each press sounds for about 3 s of audio time before the stop');

    // ---- variant A (sine) vs B (triangle): 3rd harmonic differs ----
    assert.ok(C_A.ratio3 < 0.02, 'variant A sine has no 3rd harmonic, got ' + C_A.ratio3);
    assert.ok(C_B.ratio3 > 0.08 && C_B.ratio3 < 0.14, 'variant B triangle 3rd harmonic about 1/9, got ' + C_B.ratio3);
    assert.ok(Math.abs(C_B.ratio3 - C_A.ratio3) > 0.05, 'spectra of A and B must differ');
    step('variant A (sine) and B (triangle) spectra differ: 3rd-harmonic ratio ' + C_A.ratio3.toFixed(4) + ' vs ' + C_B.ratio3.toFixed(4));

    // ---- position: left and right energy asymmetry, centre symmetric ----
    assert.ok(L_A.rmsL > 0.1 && L_A.rmsR < 1e-4 * L_A.rmsL, 'left: right channel should be silent, rmsR ' + L_A.rmsR + ' rmsL ' + L_A.rmsL);
    assert.ok(R_A.rmsR > 0.1 && R_A.rmsL < 1e-4 * R_A.rmsR, 'right: left channel should be silent, rmsL ' + R_A.rmsL + ' rmsR ' + R_A.rmsR);
    assert.ok(Math.abs(C_A.rmsL - C_A.rmsR) < 0.01 * C_A.rmsL && C_A.rmsL > 0.05, 'centre: channels equal');
    step('position: left is left-only, right is right-only, centre is symmetric (rmsL/rmsR ' + L_A.rmsL.toFixed(4) + '/' + L_A.rmsR.toExponential(2) + ', ' + R_A.rmsL.toExponential(2) + '/' + R_A.rmsR.toFixed(4) + ', ' + C_A.rmsL.toFixed(4) + '/' + C_A.rmsR.toFixed(4) + ')');

    // ---- nothing keeps playing after the 3 s stop ----
    for (const [name, r] of [['A centre', C_A], ['B centre', C_B], ['A left', L_A], ['A right', R_A]]) {
      assert.ok(r.tailChunks > 10, name + ': tail not captured (' + r.tailChunks + ' chunks)');
      assert.ok(r.tailMax === 0, name + ': sound after stop, max ' + r.tailMax);
      assert.equal(r.live, 0, name + ': live oscillators after stop');
      assert.equal(r.players, 0, name + ': players after stop');
    }
    step('after the 3 s stop: no sound in the output tail, 0 live oscillators, 0 players, for all four presses');

    assert.deepEqual(p.errors, [], 'no page errors');
    step('no console or page errors');
    await p.close();
  } finally {
    await b.close();
  }
})().catch(e => { console.error('FAIL', e); process.exit(1); });
