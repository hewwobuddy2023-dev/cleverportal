/* Score Lab definition: eq (lesson 40) bell filter(s) against a known excess.
   Deterministic model: RBJ biquad magnitude response evaluated at fixed partials. */
(function (root, factory) {
  var def = factory();
  if (typeof module === 'object' && module.exports) module.exports = def;
  var K = root && root.ScoreLabKit;
  if (K && typeof K.register === 'function') K.register(def);
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var FS = 48000, NB = 3;
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return ('00000000' + h.toString(16)).slice(-8); }
  function r1(x) { return Math.round(x * 10) / 10; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  // The excess-cut objective needs a bell CUT whose centre is within +-10% of the excess frequency for full credit.
  var CENTRE_TOL = 0.10;
  // Nearest cutting bell (gain < 0) to the excess frequency; within = inside the tolerance band.
  function centre(st, f0) {
    var best = null;
    st.bands.forEach(function (b) { if (b && b.type === 'bell' && b.gain < 0 && (best === null || Math.abs(b.f - f0) < Math.abs(best.f - f0))) best = b; });
    if (!best) return { band: null, dev: Infinity, within: false };
    var dev = Math.abs(best.f - f0) / f0;
    return { band: best, dev: dev, within: dev <= CENTRE_TOL + 1e-9 };
  }

  // magnitude (dB) of one biquad band at frequency f
  function bandDb(b, f) {
    if (!b || b.type === 'off') return 0;
    var w0 = 2 * Math.PI * b.f / FS, c = Math.cos(w0), al = Math.sin(w0) / (2 * b.q), b0, b1, b2, a0, a1, a2;
    if (b.type === 'bell') { var A = Math.pow(10, b.gain / 40); b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
    else { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } // lowpass
    var w = 2 * Math.PI * f / FS, cw = Math.cos(w), sw = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
    var nr = b0 + b1 * cw + b2 * c2, ni = -(b1 * sw + b2 * s2), dr = a0 + a1 * cw + a2 * c2, di = -(a1 * sw + a2 * s2);
    return 10 * Math.log10((nr * nr + ni * ni) / (dr * dr + di * di));
  }
  function curveDb(st, f) { var d = 0; st.bands.forEach(function (b) { d += bandDb(b, f); }); return d; }

  function createFixture(seed) {
    seed = seed | 0; var k = ((seed % 3) + 3) % 3, step = Math.floor(Math.abs(seed) / 3);
    var f0 = [440, 330, 520][k] + 7 * step, exc = [10, 8, 12][k] + (step % 2 ? 0.5 : 0);
    var partials = [
      { id: 'body', f: Math.round(f0 / 4), level: -6, role: 'body' },
      { id: 'excess', f: f0, level: -5 + exc, role: 'excess' },
      { id: 'h2', f: f0 * 2, level: -2, role: 'upper' }, { id: 'h4', f: f0 * 4, level: -5, role: 'upper' }, { id: 'h8', f: f0 * 8, level: -8, role: 'upper' }
    ];
    var fx = { seed: seed, f0: f0, excessDb: exc, partials: partials, ratioWindow: [0, 3], preserveTolDb: 1.5, levelTolDb: 3, peakDb: -4 + (k === 1 ? 0.5 : 0), peakMax: -1, clipAt: 0, fs: FS, bands: NB,
      tolerances: { ratioDb: 'excess minus mean upper harmonics inside 0..3 dB', preserveDb: 'body and upper harmonics within 1.5 dB of dry (filter response)', levelDb: 'processed loudness within 3 dB of dry; peak at most -1 dBFS' } };
    fx.hash = hash(JSON.stringify([f0, exc, partials, fx.peakDb])); fx.sig = 'eq:' + seed + ':' + fx.hash; return fx;
  }
  function createState(fx) {
    var bands = []; for (var i = 0; i < NB; i++) bands.push({ type: 'off', f: Math.round(fx.f0), gain: 0, q: 2 });
    return { revision: 0, seed: fx.seed, bands: bands, trim: 0 };
  }
  function edit(state, a) {
    var s = clone(state); a = a || {};
    function band() { var b = s.bands[a.band]; if (!b) throw new Error('Unknown band ' + a.band); return b; }
    function n(v, lo, hi, name) { v = Number(v); if (!isFinite(v)) throw new Error(name + ' must be a number'); if (v < lo || v > hi) throw new Error(name + ' must be between ' + lo + ' and ' + hi); return v; }
    switch (a.type) {
      case 'band-type': if (['off', 'bell', 'lowpass'].indexOf(a.value) < 0) throw new Error('Unknown filter type'); band().type = a.value; break;
      case 'band-freq': band().f = n(a.value, 20, 20000, 'Frequency'); break;
      case 'band-gain': band().gain = n(a.value, -18, 18, 'Gain'); break;
      case 'band-q': band().q = n(a.value, 0.1, 18, 'Q'); break;
      case 'trim': s.trim = n(a.value, -12, 12, 'Output trim'); break;
      default: throw new Error('Unknown action ' + a.type);
    }
    s.revision = (state.revision | 0) + 1; return s;
  }
  function measure(fx, st) {
    var resp = {}, pre = 0, post = 0;
    fx.partials.forEach(function (p) { var r = curveDb(st, p.f); resp[p.id] = r; pre += Math.pow(10, p.level / 10); post += Math.pow(10, (p.level + r + st.trim) / 10); });
    var uppers = fx.partials.filter(function (p) { return p.role === 'upper'; }), ex = fx.partials[1];
    var upMean = uppers.reduce(function (a, p) { return a + p.level + resp[p.id]; }, 0) / uppers.length;
    var loud = 10 * Math.log10(post / pre);
    return { resp: resp, ratio: ex.level + resp[ex.id] - upMean, ratio0: ex.level - uppers.reduce(function (a, p) { return a + p.level; }, 0) / uppers.length, loud: loud, peak: fx.peakDb + loud };
  }
  function score(st, opts) {
    var fx = (opts && opts.fixture) || createFixture(st.seed | 0), m = measure(fx, st), W = def.weights, lo = fx.ratioWindow[0], hi = fx.ratioWindow[1], crit = [], obj = [];
    var ok = m.ratio >= lo - 1e-9 && m.ratio <= hi + 1e-9, rp, rf, rc;
    // Placement: the cut must be a bell whose centre is within +-10% of the excess frequency. Outside that band the
    // ratio objective is capped below the kit's 80% objective floor (75% of the weight, scaled down with distance).
    var pl = centre(st, fx.f0), near = Math.round(fx.f0 / 10) * 10, cap = W.ratio;
    if (!pl.within) cap = W.ratio * 0.75 * clamp(1 - (pl.dev - CENTRE_TOL) / 0.4, 0, 1);
    var centreMsg = !pl.band ? 'Use a bell (not a shelf or low-pass) and set its centre near ' + near + ' Hz.' : 'The bell centre is ' + Math.round(pl.band.f) + ' Hz, ' + Math.round(pl.dev * 100) + '% from the excess; move the centre toward about ' + near + ' Hz.';
    if (ok) {
      rp = Math.min(W.ratio, cap);
      if (pl.within) { rc = 'ratio-ok'; rf = 'The ' + fx.f0 + ' Hz excess now sits ' + r1(m.ratio) + ' dB above the upper harmonics, inside the target.'; }
      else { rc = 'ratio-off-centre'; rf = 'The excess is cut by the right amount, but it is not on the excess. ' + centreMsg; }
    } else {
      var err = m.ratio > hi ? m.ratio - hi : lo - m.ratio, span = Math.max(1, Math.abs(m.ratio0 - (lo + hi) / 2));
      rp = m.ratio > hi ? W.ratio * 0.75 * clamp((m.ratio0 - m.ratio) / Math.max(0.1, m.ratio0 - hi), 0, 1) : W.ratio * 0.75 * clamp(1 - err / span, 0, 1);
      rp = Math.min(rp, cap);
      if (m.ratio > hi) { rc = Math.abs(m.ratio - m.ratio0) < 0.3 ? 'ratio-untouched' : 'ratio-high'; rf = 'The ' + fx.f0 + ' Hz bump is still ' + r1(m.ratio) + ' dB above the upper harmonics (aim ' + lo + ' to ' + hi + '). Cut about ' + r1(m.ratio - hi) + ' dB more with a bell. ' + (pl.within ? 'Its centre is on the excess.' : centreMsg) + ' A flat curve or a change in overall level does not move this ratio.'; }
      else { rc = 'ratio-over'; rf = 'You cut too far: ' + fx.f0 + ' Hz now sits ' + r1(m.ratio) + ' dB against the upper harmonics. Give back about ' + r1(lo - m.ratio) + ' dB.'; }
    }
    obj.push({ id: 'ratio', points: rp, max: W.ratio, observed: r1(m.ratio) + ' dB' + (pl.band ? ', centre ' + Math.round(pl.band.f) + ' Hz' : ', no cut bell'), expected: lo + ' to ' + hi + ' dB, centre within ' + Math.round(CENTRE_TOL * 100) + '% of the excess', feedbackCode: rc, feedback: rf });
    var items = fx.partials.filter(function (p) { return p.role !== 'excess'; }), kept = 0, lost = [];
    items.forEach(function (p) { var r = m.resp[p.id]; if (Math.abs(r) <= fx.preserveTolDb + 1e-9) kept++; else lost.push(p.id === 'body' ? 'the body (' + p.f + ' Hz) is ' + (r < 0 ? 'cut' : 'boosted') + ' by ' + r1(Math.abs(r)) + ' dB' : 'the ' + p.f + ' Hz harmonic is ' + (r < 0 ? 'cut' : 'boosted') + ' by ' + r1(Math.abs(r)) + ' dB'); });
    obj.push({ id: 'preserve', points: W.preserve * kept / items.length, max: W.preserve, observed: kept + ' of ' + items.length + ' regions within ' + fx.preserveTolDb + ' dB', expected: 'body and upper harmonics unchanged', feedbackCode: kept === items.length ? 'preserve-ok' : 'preserve-damaged',
      feedback: kept === items.length ? 'The body and the upper harmonics are preserved.' : 'Collateral damage: ' + lost.join('; ') + '. Narrow the cut (raise Q) or remove low-pass/broad filters.' });
    var clipped = m.peak > fx.clipAt, hot = m.peak > fx.peakMax, off = Math.abs(m.loud) > fx.levelTolDb, pp, pc, pf;
    if (clipped) { pp = 0; pc = 'peak-clip'; pf = 'The processed peak is ' + r1(m.peak) + ' dBFS and clips. Lower the output trim by at least ' + r1(m.peak - fx.peakMax) + ' dB.'; }
    else if (hot) { pp = W.peak * 0.5; pc = 'peak-hot'; pf = 'Peak ' + r1(m.peak) + ' dBFS leaves under 1 dB of margin. Lower output trim by ' + r1(m.peak - fx.peakMax) + ' dB.'; }
    else if (off) { pp = W.peak * 0.5; pc = m.loud < 0 ? 'level-low' : 'level-high'; pf = 'Processed loudness is ' + r1(Math.abs(m.loud)) + ' dB ' + (m.loud < 0 ? 'quieter' : 'louder') + ' than dry, so a comparison is not fair. ' + (m.loud < 0 ? 'Raise' : 'Lower') + ' output trim by about ' + r1(Math.abs(m.loud)) + ' dB.'; }
    else { pp = W.peak; pc = 'peak-ok'; pf = 'Peak ' + r1(m.peak) + ' dBFS and level within ' + fx.levelTolDb + ' dB of dry.'; }
    obj.push({ id: 'peak', points: pp, max: W.peak, observed: r1(m.peak) + ' dBFS, ' + r1(m.loud) + ' dB vs dry', expected: 'peak <= ' + fx.peakMax + ' dBFS, level within ' + fx.levelTolDb + ' dB', feedbackCode: pc, feedback: pf });
    if (clipped) crit.push({ code: 'export-clip', feedback: 'Output would clip above 0 dBFS.' });
    return { objectives: obj, criticalFailures: crit };
  }

  var NS = 'http://www.w3.org/2000/svg';
  function h(doc, tag, attrs, kids) { var e = doc.createElement(tag); attrs = attrs || {}; Object.keys(attrs).forEach(function (k) { if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); }); (kids || []).forEach(function (c) { e.appendChild(c); }); return e; }
  function slider(doc, id, label, min, max, step, val, unit, cb) {
    var w = h(doc, 'div', { style: 'display:flex;flex-wrap:wrap;gap:.4rem;align-items:center;margin:.2rem 0;max-width:100%' });
    var i = h(doc, 'input', { id: id, type: 'range', min: min, max: max, step: step, value: val, style: 'flex:1 1 8rem;min-width:0;max-width:100%' }), o = h(doc, 'output', { 'for': id, text: val + ' ' + unit });
    i.addEventListener('input', function () { o.textContent = i.value + ' ' + unit; }); i.addEventListener('change', function () { cb(Number(i.value)); });
    w.appendChild(h(doc, 'label', { 'for': id, text: label, style: 'min-width:6rem' })); w.appendChild(i); w.appendChild(o); return w;
  }
  function controls(el, st, ctx) {
    var doc = el.ownerDocument || document, fx = (ctx && ctx.fixture) || createFixture(st.seed | 0), d = function (a) { ctx.dispatch(a); }, m = measure(fx, st);
    el.innerHTML = ''; var box = h(doc, 'div', { style: 'max-width:100%;box-sizing:border-box' });
    st.bands.forEach(function (b, i) {
      var fs = h(doc, 'fieldset', { style: 'min-width:0;max-width:100%;margin:.4rem 0' }); fs.appendChild(h(doc, 'legend', { text: 'Band ' + (i + 1) }));
      var row = h(doc, 'div', { style: 'display:flex;flex-wrap:wrap;gap:.4rem;align-items:center' }); row.appendChild(h(doc, 'label', { 'for': 'eq-type-' + i, text: 'Band ' + (i + 1) + ' type' }));
      var sel = h(doc, 'select', { id: 'eq-type-' + i }); [['off', 'Off'], ['bell', 'Bell'], ['lowpass', 'Low-pass']].forEach(function (o) { var op = h(doc, 'option', { value: o[0], text: o[1] }); if (o[0] === b.type) op.setAttribute('selected', 'selected'); sel.appendChild(op); });
      sel.addEventListener('change', function () { d({ type: 'band-type', band: i, value: sel.value }); }); row.appendChild(sel); fs.appendChild(row);
      fs.appendChild(slider(doc, 'eq-f-' + i, 'Frequency', 20, 8000, 1, b.f, 'Hz', function (v) { d({ type: 'band-freq', band: i, value: v }); }));
      fs.appendChild(slider(doc, 'eq-g-' + i, 'Gain', -18, 18, 0.5, b.gain, 'dB', function (v) { d({ type: 'band-gain', band: i, value: v }); }));
      fs.appendChild(slider(doc, 'eq-q-' + i, 'Q', 0.1, 18, 0.1, b.q, '', function (v) { d({ type: 'band-q', band: i, value: v }); }));
      box.appendChild(fs);
    });
    box.appendChild(slider(doc, 'eq-trim', 'Output trim', -12, 12, 0.5, st.trim, 'dB', function (v) { d({ type: 'trim', value: v }); }));
    var W = 300, H = 120, svg = doc.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('role', 'img'); svg.setAttribute('style', 'width:100%;max-width:100%;height:auto');
    svg.setAttribute('aria-label', 'EQ curve from 20 Hz to 20 kHz. Excess-to-upper ratio ' + r1(m.ratio) + ' dB, target ' + fx.ratioWindow.join(' to ') + '.');
    var lx = function (f) { return (Math.log(f / 20) / Math.log(1000)) * W; }, ly = function (g) { return H / 2 - clamp(g, -18, 18) * (H / 2 - 6) / 18; };
    var pts = []; for (var i = 0; i <= 100; i++) { var f = 20 * Math.pow(1000, i / 100); pts.push(r1(lx(f)) + ',' + r1(ly(curveDb(st, f)))); }
    var z = doc.createElementNS(NS, 'line'); z.setAttribute('x1', 0); z.setAttribute('x2', W); z.setAttribute('y1', ly(0)); z.setAttribute('y2', ly(0)); z.setAttribute('stroke', '#888'); svg.appendChild(z);
    var pl = doc.createElementNS(NS, 'polyline'); pl.setAttribute('points', pts.join(' ')); pl.setAttribute('fill', 'none'); pl.setAttribute('stroke', '#2c6fb0'); pl.setAttribute('stroke-width', '2'); svg.appendChild(pl);
    fx.partials.forEach(function (p) { var c = doc.createElementNS(NS, 'circle'); c.setAttribute('cx', lx(p.f)); c.setAttribute('cy', H - 8 - (p.level + 12) * 3); c.setAttribute('r', 3); c.setAttribute('fill', p.role === 'excess' ? '#c0392b' : '#555'); svg.appendChild(c); });
    box.appendChild(svg);
    box.appendChild(h(doc, 'p', { 'aria-live': 'polite', text: fx.f0 + ' Hz vs upper harmonics: ' + r1(m.ratio) + ' dB (aim ' + fx.ratioWindow[0] + ' to ' + fx.ratioWindow[1] + '). Level vs dry: ' + r1(m.loud) + ' dB, peak ' + r1(m.peak) + ' dBFS.' }));
    el.appendChild(box);
  }

  var def = {
    id: 'eq', lessonId: '40', title: 'Score Lab: EQ and masking', rubricVersion: 'eq-rubric-3.0', passMark: 80,
    weights: { ratio: 40, preserve: 40, peak: 20 },
    labels: { ratio: 'Reduce the excess against the upper harmonics to the target ratio', preserve: 'Keep the body and the useful upper harmonics', peak: 'Match level to the dry signal and keep peak margin' },
    evaluation: 'Deterministic arithmetic model: RBJ biquad magnitude response evaluated at fixed partials plus power-sum loudness. It is not rendered audio and not human feedback.',
    task: function (fx) { return 'This sound has a known excess around ' + fx.f0 + ' Hz that masks its upper harmonics. Use bell filters to bring ' + fx.f0 + ' Hz to within ' + fx.ratioWindow[0] + ' to ' + fx.ratioWindow[1] + ' dB of the upper harmonics, keep the body (' + fx.partials[0].f + ' Hz) and the upper harmonics untouched, and match the level to the dry sound with peak under ' + fx.peakMax + ' dBFS.'; },
    createFixture: createFixture, createState: createState, edit: edit, score: score, controls: controls, measure: measure, bandDb: bandDb
  };
  return def;
}));
