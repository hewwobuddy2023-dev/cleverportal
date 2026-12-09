/* Score Lab definition: dynamics (lesson 41) compression and transients.
   Deterministic arithmetic model: static compressor gain computer (threshold, ratio), an attack factor on the
   transient peak, release penalties on the body and makeup gain. Not rendered audio. */
(function (root, factory) {
  var def = factory();
  if (typeof module === 'object' && module.exports) module.exports = def;
  var K = root && root.ScoreLabKit;
  if (K && typeof K.register === 'function') K.register(def);
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var BRICK_RATIO = 12;
  var RANGES = { threshold: [-48, 0], ratio: [1, 20], attack: [0.1, 200], release: [5, 1000], makeup: [-12, 12] };
  // dry transient peak (tp), dry body level (bd), target transient window (win), all dBFS
  var VARIANTS = [
    { source: 'kick drum', tp: -2, bd: -12, win: [-8, -6] },
    { source: 'snare', tp: -1.5, bd: -11.5, win: [-8, -6] },
    { source: 'pluck', tp: -3, bd: -13, win: [-9, -7] }
  ];
  var NS = 'http://www.w3.org/2000/svg';

  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return ('00000000' + h.toString(16)).slice(-8); }
  function r1(x) { return Math.round(x * 10) / 10; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

  function createFixture(seed) {
    seed = seed | 0;
    var k = ((seed % 3) + 3) % 3, step = Math.floor(Math.abs(seed) / 3), v = VARIANTS[k], sh = 0.5 * step + 0.2 * k;
    function lv(x) { return Math.round(x * 100) / 100; }
    var fx = {
      seed: seed, source: v.source, transientDb: lv(v.tp + sh), bodyDb: lv(v.bd + sh),
      transientWindow: [lv(v.win[0] + sh), lv(v.win[1] + sh)], peakMax: -1, clipAt: 0, bodyTolDb: 1, limiterRatio: BRICK_RATIO,
      attackFullMs: 10, attackSlowMs: 100, slowFloor: 0.4, pumpBelowMs: 30, holdAboveMs: 400,
      tolerances: {
        transientDb: 'processed transient peak must land inside transientWindow',
        bodyDb: 'processed body level within bodyTolDb of dry',
        marginDb: 'processed peak at most peakMax; above clipAt is clipping'
      }
    };
    fx.hash = hash(JSON.stringify([fx.transientDb, fx.bodyDb, fx.transientWindow, fx.peakMax, fx.bodyTolDb]));
    fx.sig = 'dynamics:' + seed + ':' + fx.hash;
    return fx;
  }
  function createState(fx) {
    return { revision: 0, seed: fx.seed, threshold: 0, ratio: 1, attack: 50, release: 100, makeup: 0 };
  }
  function num(v, name) {
    v = Number(v);
    if (!isFinite(v)) throw new Error(name + ' must be a number');
    if (v < RANGES[name][0] || v > RANGES[name][1]) throw new Error(name + ' must be between ' + RANGES[name][0] + ' and ' + RANGES[name][1]);
    return v;
  }
  function edit(state, a) {
    var s = clone(state); a = a || {};
    switch (a.type) {
      case 'threshold': s.threshold = num(a.value, 'threshold'); break;
      case 'ratio': s.ratio = num(a.value, 'ratio'); break;
      case 'attack': s.attack = num(a.value, 'attack'); break;
      case 'release': s.release = num(a.value, 'release'); break;
      case 'makeup': s.makeup = num(a.value, 'makeup'); break;
      default: throw new Error('Unknown action ' + a.type);
    }
    s.revision = (state.revision | 0) + 1;
    return s;
  }

  // attack factor: share of the static reduction the transient actually receives before the gain reacts
  function attackFactor(fx, ms) {
    if (ms <= fx.attackFullMs) return 1;
    if (ms >= fx.attackSlowMs) return fx.slowFloor;
    return 1 - (1 - fx.slowFloor) * (ms - fx.attackFullMs) / (fx.attackSlowMs - fx.attackFullMs);
  }
  // static gain computer: reduction in dB above threshold, out = thr + (in - thr) / ratio
  function gainReduction(level, thr, ratio) { var over = level - thr; return over > 0 ? over * (1 - 1 / ratio) : 0; }

  function measure(fx, st) {
    var af = attackFactor(fx, st.attack);
    var grPeak = gainReduction(fx.transientDb, st.threshold, st.ratio) * af;
    var grBody = gainReduction(fx.bodyDb, st.threshold, st.ratio);
    var pump = st.release < fx.pumpBelowMs ? (fx.pumpBelowMs - st.release) / 10 : 0;
    var hold = st.release > fx.holdAboveMs ? (st.release - fx.holdAboveMs) / 200 : 0;
    var peakOut = fx.transientDb - grPeak + st.makeup;
    var bodyOut = fx.bodyDb - grBody - pump - hold + st.makeup;
    return { attackFactor: af, grPeak: grPeak, grBody: grBody, pump: pump, hold: hold, peakOut: peakOut, bodyOut: bodyOut, bodyDelta: bodyOut - fx.bodyDb };
  }

  function score(st, opts) {
    var fx = (opts && opts.fixture) || createFixture(st.seed | 0), m = measure(fx, st), W = def.weights, obj = [], crit = [];
    // transient window
    var lo = fx.transientWindow[0], hi = fx.transientWindow[1], out = m.peakOut, err = out > hi ? out - hi : out < lo ? lo - out : 0, tp, tc, tf;
    if (err === 0) { tp = W.transient; tc = 'transient-ok'; tf = 'Transient peak lands at ' + r1(out) + ' dBFS, inside the ' + lo + ' to ' + hi + ' dBFS window.'; }
    else {
      tp = W.transient * clamp(1 - err / 3, 0, 1);
      if (out > hi) {
        tc = 'transient-hot';
        tf = 'The transient peak is still ' + r1(out) + ' dBFS, above the ' + lo + ' to ' + hi + ' window. Take about ' + r1(out - hi) + ' dB more off it with a lower threshold, a higher ratio or a faster attack.' +
          (m.attackFactor < 1 ? ' Attack is ' + st.attack + ' ms, so part of the transient gets through before the compressor reacts; ten milliseconds or less catches it.' : '') + ' Re-check the body afterwards.';
        if (out - hi < 0.1) tf = tf.replace('Take about ' + r1(out - hi) + ' dB more off it', 'Take a fraction of a dB more off it');
      } else {
        tc = 'transient-low';
        tf = 'The transient peak is ' + r1(out) + ' dBFS, below the ' + lo + ' to ' + hi + ' window. There is too much reduction on the peak: raise the threshold or lower the ratio, then re-check the body.';
      }
    }
    obj.push({ id: 'transient', points: tp, max: W.transient, observed: r1(out) + ' dBFS', expected: lo + ' to ' + hi + ' dBFS', feedbackCode: tc, feedback: tf });
    // body level
    var bd = m.bodyDelta, be = Math.abs(bd) - fx.bodyTolDb, bp, bc, bf, notes = '';
    if (m.pump > 0) notes += ' Release is ' + st.release + ' ms, too fast: the body pumps and loses level. Use 30 ms or more.';
    if (m.hold > 0) notes += ' Release is ' + st.release + ' ms, too slow: the gain stays down after each hit. Keep it under 400 ms.';
    if (be <= 1e-9) { bp = W.body; bc = 'body-ok'; bf = 'Body level is within 1 dB of dry (' + r1(bd) + ' dB).'; }
    else {
      bp = W.body * clamp(1 - be / 2, 0, 1);
      if (bd < 0) { bc = 'body-low'; bf = 'Body sits ' + r1(-bd) + ' dB below dry. Raise makeup by about ' + r1(-bd) + ' dB.' + notes; }
      else { bc = 'body-high'; bf = 'Body sits ' + r1(bd) + ' dB above dry. Lower makeup by about ' + r1(bd) + ' dB.' + notes; }
    }
    obj.push({ id: 'body', points: bp, max: W.body, observed: r1(bd) + ' dB vs dry', expected: 'within ' + fx.bodyTolDb + ' dB of dry', feedbackCode: bc, feedback: bf });
    // peak margin
    var mp, mc, mf;
    if (out > fx.clipAt + 1e-9) { mp = 0; mc = 'margin-clip'; mf = 'Processed peak is ' + r1(out) + ' dBFS and would clip above 0 dBFS. Lower makeup by at least ' + r1(out - fx.clipAt) + ' dB.'; crit.push({ code: 'export-clip', feedback: 'Processed peak would exceed 0 dBFS, so the export would clip.' }); }
    else if (out > fx.peakMax + 1e-9) { mp = W.margin * 0.5; mc = 'margin-thin'; mf = 'Peak ' + r1(out) + ' dBFS leaves under 1 dB of margin. Lower makeup by about ' + r1(out - fx.peakMax) + ' dB.'; }
    else { mp = W.margin; mc = 'margin-ok'; mf = 'Peak ' + r1(out) + ' dBFS keeps at least 1 dB of margin.'; }
    obj.push({ id: 'margin', points: mp, max: W.margin, observed: r1(out) + ' dBFS', expected: 'at most ' + fx.peakMax + ' dBFS, never above ' + fx.clipAt, feedbackCode: mc, feedback: mf });
    // shortcuts
    if (m.grPeak === 0 && m.grBody === 0 && st.makeup !== 0) crit.push({ code: 'global-gain', feedback: 'No compression is acting on this sound, so the makeup is a global gain: the body and the transient move together. Set a threshold below the body and a ratio above 1:1 so the compressor does the work.' });
    if (st.ratio >= fx.limiterRatio) crit.push({ code: 'limiter-extreme', feedback: 'A ratio of ' + st.ratio + ':1 is brick-wall limiting. It flattens the transient and the body together, so the difference that defines the transient disappears. Use a ratio from about 1.5:1 to 4:1 with the threshold below the body.' });
    return { objectives: obj, criticalFailures: crit };
  }

  function mk(doc, ctx, tag, attrs, kids) {
    if (ctx && typeof ctx.h === 'function') return ctx.h(tag, attrs, kids);
    var e = doc.createElement(tag); attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) { var v = attrs[k]; if (k === 'text') e.textContent = v; else if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v === true ? '' : v); });
    (kids || []).forEach(function (c) { if (c) e.appendChild(c); }); return e;
  }
  function slider(doc, ctx, id, label, range, step, val, fmt, onChange) {
    var wrap = mk(doc, ctx, 'div', { style: 'display:flex;flex-wrap:wrap;gap:.4rem;align-items:center;margin:.25rem 0;max-width:100%' });
    var lab = mk(doc, ctx, 'label', { 'for': id, text: label, style: 'min-width:6rem' });
    var inp = mk(doc, ctx, 'input', { id: id, type: 'range', min: range[0], max: range[1], step: step, value: val, style: 'flex:1 1 8rem;min-width:0;max-width:100%' });
    var out = mk(doc, ctx, 'output', { 'for': id, text: fmt(val) });
    inp.addEventListener('input', function () { out.textContent = fmt(Number(inp.value)); });
    inp.addEventListener('change', function () { onChange(Number(inp.value)); });
    wrap.appendChild(lab); wrap.appendChild(inp); wrap.appendChild(out); return wrap;
  }
  function controls(el, st, ctx) {
    var doc = el.ownerDocument || document, fx = (ctx && ctx.fixture) || createFixture(st.seed | 0), m = measure(fx, st), d = function (a) { ctx.dispatch(a); };
    var dB = function (v) { return Number(v).toFixed(1) + ' dB'; }, ratioFmt = function (v) { return Number(v).toFixed(1) + ':1'; }, msFmt = function (v) { return Number(v).toFixed(1) + ' ms'; };
    el.innerHTML = '';
    var box = mk(doc, ctx, 'div', { style: 'max-width:100%;box-sizing:border-box' });
    var fs = mk(doc, ctx, 'fieldset', { style: 'min-width:0;max-width:100%;margin:.4rem 0' });
    fs.appendChild(mk(doc, ctx, 'legend', { text: 'Compressor on the ' + fx.source }));
    fs.appendChild(slider(doc, ctx, 'dyn-thr', 'Threshold', RANGES.threshold, 0.5, st.threshold, dB, function (v) { d({ type: 'threshold', value: v }); }));
    fs.appendChild(slider(doc, ctx, 'dyn-ratio', 'Ratio', RANGES.ratio, 0.1, st.ratio, ratioFmt, function (v) { d({ type: 'ratio', value: v }); }));
    fs.appendChild(slider(doc, ctx, 'dyn-attack', 'Attack', RANGES.attack, 0.1, st.attack, msFmt, function (v) { d({ type: 'attack', value: v }); }));
    fs.appendChild(slider(doc, ctx, 'dyn-release', 'Release', RANGES.release, 1, st.release, msFmt, function (v) { d({ type: 'release', value: v }); }));
    fs.appendChild(slider(doc, ctx, 'dyn-makeup', 'Makeup gain', RANGES.makeup, 0.5, st.makeup, dB, function (v) { d({ type: 'makeup', value: v }); }));
    box.appendChild(fs);
    // small transfer curve: input level (x) against output level (y), dry diagonal dashed
    var W = 300, H = 160, svg = doc.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('role', 'img'); svg.setAttribute('style', 'width:100%;max-width:100%;height:auto');
    svg.setAttribute('aria-label', 'Compressor transfer curve, input -48 to 0 dBFS. Transient peak ' + r1(m.peakOut) + ' dBFS, target ' + fx.transientWindow[0] + ' to ' + fx.transientWindow[1] + '.');
    var px = function (x) { return 10 + (clamp(x, -48, 0) + 48) / 48 * (W - 20); }, py = function (y) { return H - 10 - (clamp(y, -48, 6) + 48) / 54 * (H - 20); };
    var dry = doc.createElementNS(NS, 'line'); dry.setAttribute('x1', px(-48)); dry.setAttribute('y1', py(-48)); dry.setAttribute('x2', px(0)); dry.setAttribute('y2', py(0)); dry.setAttribute('stroke', '#bbb'); dry.setAttribute('stroke-dasharray', '3 3'); svg.appendChild(dry);
    var pts = []; for (var i = 0; i <= 48; i++) { var x = -48 + i, y = (x <= st.threshold ? x : st.threshold + (x - st.threshold) / st.ratio) + st.makeup; pts.push(r1(px(x)) + ',' + r1(py(y))); }
    var pl = doc.createElementNS(NS, 'polyline'); pl.setAttribute('points', pts.join(' ')); pl.setAttribute('fill', 'none'); pl.setAttribute('stroke', '#2c6fb0'); pl.setAttribute('stroke-width', '2'); svg.appendChild(pl);
    [[fx.transientDb, m.peakOut, '#c0392b'], [fx.bodyDb, m.bodyOut, '#555']].forEach(function (p) { var c = doc.createElementNS(NS, 'circle'); c.setAttribute('cx', px(p[0])); c.setAttribute('cy', py(p[1])); c.setAttribute('r', 3); c.setAttribute('fill', p[2]); svg.appendChild(c); });
    box.appendChild(svg);
    box.appendChild(mk(doc, ctx, 'p', { 'aria-live': 'polite', text: 'Transient peak ' + r1(m.peakOut) + ' dBFS (aim ' + fx.transientWindow[0] + ' to ' + fx.transientWindow[1] + '). Body ' + r1(m.bodyDelta) + ' dB vs dry (keep within 1 dB). Reduction on the peak ' + r1(m.grPeak) + ' dB.' }));
    el.appendChild(box);
  }

  var def = {
    id: 'dynamics', lessonId: '41', title: 'Score Lab: Compression and transients', rubricVersion: 'dynamics-rubric-3.0', passMark: 80,
    weights: { transient: 40, body: 30, margin: 30 },
    labels: { transient: 'Bring the transient peak into the target window', body: 'Keep the body level within 1 dB of dry', margin: 'Leave at least 1 dB of peak margin' },
    evaluation: 'Deterministic arithmetic model: static compressor gain computer (threshold and ratio), an attack factor on the transient peak, release penalties on the body and makeup gain. It is not rendered audio and not human feedback.',
    task: function (fx) {
      return 'A ' + fx.source + ' has a transient peak near ' + r1(fx.transientDb) + ' dBFS and a body near ' + r1(fx.bodyDb) + ' dBFS. Use the compressor so the transient peak lands between ' +
        fx.transientWindow[0] + ' and ' + fx.transientWindow[1] + ' dBFS, keep the body within 1 dB of its dry level, and leave at least 1 dB of peak margin. Set threshold, ratio, attack and release, then use makeup gain to restore the body. Do not turn the whole sound down or use a brick-wall limiter.';
    },
    createFixture: createFixture, createState: createState, edit: edit, score: score, controls: controls, measure: measure
  };
  return def;
}));
