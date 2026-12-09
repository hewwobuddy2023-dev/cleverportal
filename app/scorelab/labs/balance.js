/* Score Lab: balance after routing and trim (A5.13 contract, labs-and-assessment.md).
   Deterministic arithmetic model of stem peaks summed at the master (worst-case coherent) - not rendered audio.
   Objectives: measured master peak 40; relative balance range 40; named graph and no missing signal 20.
   Monitor level is listening only and never changes the measured signal. Lesson attachment is pending decision D-2 (41 or 43). */
(function (root, factory) {
  var def = factory();
  if (typeof module === 'object' && module.exports) module.exports = def;
  var K = root && root.ScoreLabKit;
  if (K && typeof K.register === 'function') K.register(def);
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var STEMS = ['drums', 'bass', 'keys', 'pad'];
  var REF = 'drums';
  var PEAK_TOL_DB = 6;   // points fall linearly to 0 over this many dB outside the peak window
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return ('00000000' + h.toString(16)).slice(-8); }
  function r1(x) { return Math.round(x * 10) / 10; }
  function db(lin) { return lin <= 0 ? -Infinity : 20 * Math.log10(lin); }
  function lin(d) { return Math.pow(10, d / 20); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function fmt(d) { return d === -Infinity ? 'silent' : (d > 0 ? '+' : '') + r1(d) + ' dBFS'; }

  // Three source variants. src = stem peak before trim (dBFS); bal = allowed level of each stem relative to drums at the master.
  var VARIANTS = [
    { src: { drums: -2, bass: -1, keys: -4, pad: -7 }, bal: { bass: [-3, -1], keys: [-8, -5], pad: [-14, -10] } },
    { src: { drums: -3, bass: -2, keys: -2.5, pad: -9 }, bal: { bass: [-2, 0], keys: [-5, -2], pad: [-12, -8] } },
    { src: { drums: -1.5, bass: -1, keys: -5, pad: -6 }, bal: { bass: [-4, -2], keys: [-9, -6], pad: [-13, -9] } }
  ];
  var PEAK_RANGE = [-6, -3];

  function createFixture(seed) {
    seed = Math.max(0, seed | 0);
    var v = VARIANTS[seed % VARIANTS.length], shift = 0.5 * Math.floor(seed / VARIANTS.length);
    var src = {}; STEMS.forEach(function (s) { src[s] = Math.min(-0.5, v.src[s] + shift); });
    var f = {
      id: 'balance', seed: seed, stems: STEMS.slice(), reference: REF, src: src, balance: clone(v.bal), peakRange: PEAK_RANGE.slice(),
      trimStep: 0.5, tolerances: 'Master peak must land in ' + PEAK_RANGE[0] + ' to ' + PEAK_RANGE[1] + ' dBFS; each stem within its listed range relative to ' + REF + '; no stem or master above 0 dBFS; every stem audible (above -40 dBFS at the master).'
    };
    f.hash = hash(JSON.stringify([f.src, f.balance, f.peakRange]));
    f.sig = 'balance:' + seed + ':' + f.hash;
    return f;
  }

  function createState(fx) {
    var tracks = {}; fx.stems.forEach(function (s) { tracks[s] = { trim: 0, mute: false }; });
    return { revision: 0, seed: fx.seed, tracks: tracks, master: 0, monitor: 0, graphName: '' };
  }

  var RANGES = { trim: [-36, 12], master: [-36, 6], monitor: [-60, 0] };
  function num(v, k) { v = Number(v); if (typeof v !== 'number' || !isFinite(v)) throw new Error('Value must be a number'); if (v < RANGES[k][0] || v > RANGES[k][1]) throw new Error(k + ' must be between ' + RANGES[k][0] + ' and ' + RANGES[k][1] + ' dB'); return v; }

  function edit(state, a) {
    if (!state || !state.tracks) throw new Error('invalid state');
    var s = clone(state); a = a || {};
    function stem() { if (!s.tracks[a.stem]) throw new Error('Unknown stem ' + a.stem); return s.tracks[a.stem]; }
    switch (a.type) {
      case 'trim': stem().trim = num(a.value, 'trim'); break;
      case 'mute': stem().mute = !!a.value; break;
      case 'master': s.master = num(a.value, 'master'); break;
      case 'monitor': s.monitor = num(a.value, 'monitor'); break; // listening only: never changes the measured signal
      case 'graph':
        if (typeof a.value !== 'string') throw new Error('Graph name must be text');
        s.graphName = a.value.slice(0, 40); break;
      default: throw new Error('Unknown action ' + a.type);
    }
    s.revision = (state.revision | 0) + 1;
    return s;
  }

  // Pure measurement shared by score() and controls().
  function measure(fx, st) {
    var out = { pre: {}, atMaster: {}, master: -Infinity, upstream: [] }, total = 0;
    fx.stems.forEach(function (n) {
      var t = st.tracks[n];
      if (t.mute) { out.pre[n] = -Infinity; out.atMaster[n] = -Infinity; return; }
      var pre = fx.src[n] + t.trim;
      out.pre[n] = pre; out.atMaster[n] = pre + st.master;
      total += lin(pre);
      if (pre > 1e-9) out.upstream.push(n + ' source/trim');
    });
    out.master = db(total) + st.master;
    return out;
  }

  function named(st) { var g = String(st.graphName || '').trim(); return g.length >= 3 && g.toLowerCase() !== 'graph'; }

  function score(st, opts) {
    var fx = (opts && opts.fixture) || createFixture(st.seed | 0), m = measure(fx, st), W = def.weights, obj = [], crit = [];
    // 1. measured master peak (40)
    var pk = m.master, lo = fx.peakRange[0], hi = fx.peakRange[1], pp, pc, pf;
    if (pk > 1e-9) { pp = 0; pc = 'PEAK_CLIP'; pf = 'The master peaks at ' + fmt(pk) + ' and would clip. Lower it by at least ' + r1(pk - hi) + ' dB with trims or the master fader. The monitor knob only changes what you hear.'; }
    else if (pk > hi) { pp = W.peak * Math.max(0, 1 - (pk - hi) / PEAK_TOL_DB); pc = 'PEAK_HOT'; pf = 'The master peaks at ' + fmt(pk) + ', above the ' + hi + ' dBFS ceiling. Lower the stems or the master by about ' + r1(pk - (lo + hi) / 2) + ' dB.'; }
    else if (pk < lo) { pp = W.peak * Math.max(0, 1 - (lo - pk) / PEAK_TOL_DB); pc = 'PEAK_QUIET'; pf = 'The master peaks at ' + fmt(pk) + ', below the ' + lo + ' dBFS floor. Raise the stems or the master by about ' + r1((lo + hi) / 2 - pk) + ' dB.'; }
    else { pp = W.peak; pc = 'PEAK_OK'; pf = 'The master peak ' + fmt(pk) + ' sits inside the ' + lo + ' to ' + hi + ' dBFS window.'; }
    obj.push({ id: 'peak', points: pp, max: W.peak, observed: fmt(pk), expected: lo + ' to ' + hi + ' dBFS at the master, no clipping', feedbackCode: pc, feedback: pf });

    // 2. relative balance range (40)
    var good = 0, notes = [], ref = m.atMaster[fx.reference];
    Object.keys(fx.balance).forEach(function (s) {
      var r = fx.balance[s], rel = m.atMaster[s] - ref;
      if (!isFinite(rel)) { notes.push(s + ' is silent'); return; }
      if (rel >= r[0] - 1e-9 && rel <= r[1] + 1e-9) good++;
      else notes.push(s + ' sits ' + r1(Math.abs(rel < r[0] ? r[0] - rel : rel - r[1])) + ' dB too ' + (rel < r[0] ? 'quiet' : 'loud') + ' against ' + fx.reference + ' (aim ' + r[0] + ' to ' + r[1] + ' dB; now ' + r1(rel) + ' dB)');
    });
    var nb = Object.keys(fx.balance).length;
    obj.push({ id: 'balance', points: isFinite(ref) ? W.balance * good / nb : 0, max: W.balance, observed: good + ' of ' + nb + ' stems in range', expected: 'every stem within its range relative to ' + fx.reference, feedbackCode: good === nb ? 'BALANCE_OK' : 'BALANCE_OFF',
      feedback: good === nb ? 'The stems sit in their intended relative balance.' : 'Balance: ' + notes.join('; ') + '. Use the stem trims; the master fader moves every stem equally and cannot fix balance.' });

    // 3. named graph (10) and no missing signal (10)
    var isNamed = named(st), silent = fx.stems.filter(function (s) { return st.tracks[s].mute || !(m.atMaster[s] > -40); }), gp = (isNamed ? 10 : 0) + (silent.length ? 0 : 10);
    var gc = !isNamed ? 'GRAPH_UNNAMED' : silent.length ? 'GRAPH_SILENT' : 'GRAPH_OK';
    var gf = [];
    if (!isNamed) gf.push('Name the level graph (at least three letters, for example "Peak check") so the measurement is labelled.');
    if (silent.length) gf.push(silent.join(', ') + ' is muted or below -40 dBFS at the master. Every stem must stay audible.');
    if (!gf.length) gf.push('The graph is named "' + st.graphName.trim() + '" and every stem is audible.');
    obj.push({ id: 'graph', points: gp, max: W.graph, observed: (isNamed ? 'named' : 'unnamed') + '; ' + (silent.length ? 'silent: ' + silent.join(', ') : 'all stems audible'), expected: 'graph named and every stem above -40 dBFS at the master', feedbackCode: gc, feedback: gf.join(' ') });

    // critical failures: clipping upstream or at the master cannot be hidden by later attenuation
    if (m.upstream.length) crit.push({ code: 'upstream-clip', feedback: 'Signal already exceeds 0 dBFS upstream (' + m.upstream.join(', ') + '). Lowering the master hides, but does not repair, a clipped stem. Reduce the trim of the stems that exceed 0 dBFS.' });
    if (pk > 1e-9) crit.push({ code: 'master-clip', feedback: 'The master output exceeds 0 dBFS, so the export would clip.' });
    if (silent.length) crit.push({ code: 'missing-signal', feedback: silent.join(', ') + ' is muted or below -40 dBFS at the master. Every stem must stay audible.' });
    return { objectives: obj, criticalFailures: crit };
  }

  // ---- DOM (same control pattern as mix.js) ----
  function h(doc, tag, attrs, kids) {
    var e = doc.createElement(tag); attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) { if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { e.appendChild(c); }); return e;
  }
  function slider(doc, id, label, min, max, step, val, unit, onChange, onInput) {
    var wrap = h(doc, 'div', { style: 'display:flex;flex-wrap:wrap;gap:.4rem;align-items:center;margin:.25rem 0;max-width:100%' });
    var lab = h(doc, 'label', { 'for': id, text: label, style: 'min-width:6rem' });
    var inp = h(doc, 'input', { id: id, type: 'range', min: min, max: max, step: step, value: val, style: 'flex:1 1 8rem;min-width:0;max-width:100%' });
    var out = h(doc, 'output', { 'for': id, text: val + ' ' + unit });
    inp.addEventListener('input', function () { out.textContent = inp.value + ' ' + unit; });
    inp.addEventListener('change', function () { onChange(Number(inp.value)); });
    wrap.appendChild(lab); wrap.appendChild(inp); wrap.appendChild(out); return wrap;
  }
  function controls(el, st, ctx) {
    var doc = el.ownerDocument || document, fx = (ctx && ctx.fixture) || createFixture(st.seed | 0), m = measure(fx, st), d = function (a) { ctx.dispatch(a); };
    el.textContent = '';
    var box = h(doc, 'div', { style: 'max-width:100%;box-sizing:border-box' });
    fx.stems.forEach(function (s) {
      var t = st.tracks[s], fs = h(doc, 'fieldset', { style: 'margin:.4rem 0;min-width:0;max-width:100%' });
      fs.appendChild(h(doc, 'legend', { text: s + (s === fx.reference ? ' (reference)' : '') }));
      fs.appendChild(slider(doc, 'bal-trim-' + s, s + ' trim', RANGES.trim[0], RANGES.trim[1], fx.trimStep, t.trim, 'dB', function (v) { d({ type: 'trim', stem: s, value: v }); }));
      var row = h(doc, 'div', { style: 'display:flex;flex-wrap:wrap;gap:.5rem;align-items:center' });
      var cb = h(doc, 'input', { type: 'checkbox', id: 'bal-mute-' + s }); if (t.mute) cb.setAttribute('checked', 'checked');
      cb.addEventListener('change', function () { d({ type: 'mute', stem: s, value: cb.checked }); });
      row.appendChild(cb); row.appendChild(h(doc, 'label', { 'for': 'bal-mute-' + s, text: 'Mute ' + s })); fs.appendChild(row);
      box.appendChild(fs);
    });
    var fi = h(doc, 'fieldset', { style: 'min-width:0;max-width:100%' }); fi.appendChild(h(doc, 'legend', { text: 'Master, monitor and graph' }));
    fi.appendChild(slider(doc, 'bal-master', 'Master fader', RANGES.master[0], RANGES.master[1], 0.5, st.master, 'dB', function (v) { d({ type: 'master', value: v }); }));
    fi.appendChild(slider(doc, 'bal-monitor', 'Monitor level (listening only)', RANGES.monitor[0], RANGES.monitor[1], 1, st.monitor, 'dB', function (v) { d({ type: 'monitor', value: v }); }));
    var gl = h(doc, 'label', { 'for': 'bal-graph', text: 'Graph name (at least three letters)' });
    var gi = h(doc, 'input', { id: 'bal-graph', type: 'text', maxlength: '40', value: st.graphName, style: 'max-width:100%' });
    gi.addEventListener('change', function () { d({ type: 'graph', value: gi.value }); });
    fi.appendChild(h(doc, 'div', {}, [gl, doc.createElement('br'), gi]));
    box.appendChild(fi);
    box.appendChild(h(doc, 'p', { 'aria-live': 'polite', text: 'Master peak ' + fmt(m.master) + '. Target window ' + fx.peakRange[0] + ' to ' + fx.peakRange[1] + ' dBFS.' }));
    el.appendChild(box);
  }

  var def = {
    id: 'balance', lessonId: '41', title: 'Score Lab: Balance after routing and trim',
    rubricVersion: 'balance-rubric-1.0', passMark: 80,
    weights: { peak: 40, balance: 40, graph: 20 },
    labels: { peak: 'Bring the master peak into the target window without clipping', balance: 'Set trims so every stem sits in its balance range', graph: 'Name the level graph and keep every stem audible' },
    evaluation: 'Deterministic arithmetic model: stem peaks summed at the master (worst-case coherent peaks). It is not rendered audio and not human feedback.',
    task: function (fx) {
      return 'Two or more stems hit the headroom limit and the master clips. Set the stem trims so every stem sits in its balance range against ' + fx.reference + ' (' +
        STEMS.filter(function (s) { return s !== fx.reference; }).map(function (s) { return s + ' ' + fx.balance[s][0] + ' to ' + fx.balance[s][1] + ' dB'; }).join(', ') +
        '), bring the master peak between ' + fx.peakRange[0] + ' and ' + fx.peakRange[1] + ' dBFS without clipping anywhere, name the level graph, and keep every stem audible.';
    },
    createFixture: createFixture, createState: createState, edit: edit, score: score, controls: controls, measure: measure
  };
  return def;
}));
