/* Score Lab definition: phase (lesson 43) stereo width and mono compatibility.
   Deterministic correlation model: each stem has equal-power channels with correlation
   rho = rho0 * (1 - spread), optionally polarity-inverted (rho -> -rho). Mono-sum power of a stem is
   P * (1 + rho). Not rendered audio. */
(function (root, factory) {
  var def = factory();
  if (typeof module === 'object' && module.exports) module.exports = def;
  var K = root && root.ScoreLabKit;
  if (K && typeof K.register === 'function') K.register(def);
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  // pad variants: pad correlation rho0, pad level, bass level, lead level (per-channel dB). bass rho0 = 1, lead rho0 = 0.9
  var VARIANTS = [
    { label: 'synth pad', padRho: 0.8, padDb: 0, bassDb: -10, leadDb: -9 },
    { label: 'string pad', padRho: 0.6, padDb: 1, bassDb: -12, leadDb: -8 },
    { label: 'organ pad', padRho: 0.9, padDb: -1, bassDb: -9, leadDb: -7 }
  ];

  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return ('00000000' + h.toString(16)).slice(-8); }
  function r1(x) { return Math.round(x * 10) / 10; }
  function r2(x) { return Math.round(x * 100) / 100; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function lin(d) { return Math.pow(10, d / 10); }
  function signed(d) { return (d > 0 ? '+' : '') + r1(d); }

  function createFixture(seed) {
    seed = seed | 0;
    var k = ((seed % 3) + 3) % 3, step = Math.floor(Math.abs(seed) / 3), v = VARIANTS[k], sh = 0.5 * step;
    var fx = {
      seed: seed, source: v.label, spreadMax: 1.5,
      stems: [
        { id: 'bass', label: 'bass', rho0: 1, levelDb: v.bassDb + sh, role: 'low' },
        { id: 'pad', label: v.label, rho0: v.padRho, levelDb: v.padDb + sh, role: 'widen' },
        { id: 'lead', label: 'lead', rho0: 0.9, levelDb: v.leadDb + sh, role: 'centre' }
      ],
      widenWindow: [0, 0.4], monoLimitDb: -3, bassMinRho: 0.95,
      tolerances: {
        widenRho: 'pad correlation inside widenWindow',
        monoDb: 'mono-sum level of the mix within monoLimitDb of its dry level',
        bassRho: 'bass correlation at least bassMinRho (centred)',
        polarity: 'no channel polarity-inverted'
      }
    };
    fx.hash = hash(JSON.stringify([fx.stems, fx.widenWindow, fx.monoLimitDb, fx.bassMinRho]));
    fx.sig = 'phase:' + seed + ':' + fx.hash;
    return fx;
  }
  function createState(fx) {
    var stems = {};
    fx.stems.forEach(function (s) { stems[s.id] = { spread: 0, invert: false }; });
    return { revision: 0, seed: fx.seed, stems: stems };
  }
  function edit(state, a) {
    var s = clone(state); a = a || {};
    function stem() { if (!s.stems[a.stem]) throw new Error('Unknown stem ' + a.stem); return s.stems[a.stem]; }
    switch (a.type) {
      case 'spread':
        var v = Number(a.value);
        if (!isFinite(v)) throw new Error('Spread must be a number');
        if (v < 0 || v > 1.5) throw new Error('Spread must be between 0 and 1.5');
        stem().spread = v; break;
      case 'invert':
        if (typeof a.value !== 'boolean') throw new Error('Invert must be true or false');
        stem().invert = a.value; break;
      default: throw new Error('Unknown action ' + a.type);
    }
    s.revision = (state.revision | 0) + 1;
    return s;
  }

  // correlation of one stem after the learner's spread and polarity settings
  function corr(sd, s) { var r = sd.rho0 * (1 - s.spread); return s.invert ? -r : r; }
  // spread that would put a stem at correlation target (rounded to 0.05, clamped to the control range)
  function spreadFor(rho0, target) { return clamp(Math.round((1 - target / rho0) * 20) / 20, 0, 1.5); }

  function measure(fx, st) {
    var per = {}, dry = 0, proc = 0;
    fx.stems.forEach(function (sd) {
      var s = st.stems[sd.id], p = lin(sd.levelDb), rho = corr(sd, s);
      dry += p * (1 + sd.rho0);
      proc += p * (1 + rho);
      per[sd.id] = { rho: rho, width: 1 - rho, rho0: sd.rho0, spread: s.spread, invert: s.invert };
    });
    return { per: per, dropDb: proc > 0 ? 10 * Math.log10(proc / dry) : -Infinity };
  }

  function score(st, opts) {
    var fx = (opts && opts.fixture) || createFixture(st.seed | 0), m = measure(fx, st), W = def.weights, obj = [], crit = [];
    var pad = m.per.pad, bass = m.per.bass, inv = fx.stems.filter(function (sd) { return st.stems[sd.id].invert; }).map(function (sd) { return sd.id; });
    var lo = fx.widenWindow[0], hi = fx.widenWindow[1], mid = (lo + hi) / 2, rho = pad.rho, err = rho > hi ? rho - hi : rho < lo ? lo - rho : 0;
    var wp, wc, wf, target = spreadFor(pad.rho0, mid), prefix = pad.invert ? 'The pad is polarity-inverted, so its correlation is negative: turn the inversion off first. ' : '';
    // widen
    if (err === 0) { wp = W.widen; wc = 'widen-ok'; wf = 'Pad correlation is ' + r2(rho) + ', inside the ' + lo + ' to ' + hi + ' target: wider, and still mono-safe.'; }
    else {
      wp = W.widen * clamp(1 - err / 0.3, 0, 1);
      if (rho > hi) { wc = 'widen-narrow'; wf = prefix + 'Pad correlation is ' + r2(rho) + ' (aim ' + lo + ' to ' + hi + '). The pad is still too centred. Raise the pad spread to about ' + target + '.'; }
      else { wc = 'widen-over'; wf = prefix + 'Pad correlation is ' + r2(rho) + ' (aim ' + lo + ' to ' + hi + '). That is too decorrelated and cancels in mono. Lower the pad spread to about ' + target + '.'; }
    }
    obj.push({ id: 'widen', points: wp, max: W.widen, observed: 'pad correlation ' + r2(rho), expected: lo + ' to ' + hi, feedbackCode: wc, feedback: wf });
    // mono sum
    var drop = m.dropDb, mp, mc, mf;
    if (drop >= fx.monoLimitDb - 1e-9) { mp = W.mono; mc = 'mono-ok'; mf = 'Folded to mono the mix sits ' + signed(drop) + ' dB against its dry level, inside the 3 dB limit.'; }
    else {
      mp = W.mono * clamp(1 - (fx.monoLimitDb - drop) / 3, 0, 1); mc = 'mono-drop';
      mf = 'Folded to mono the mix drops ' + signed(drop) + ' dB (limit 3 dB). ' + (inv.length ? 'The inverted polarity on ' + inv.join(', ') + ' is cancelling it. Turn the inversion off. ' : 'The pad is cancelling against itself. ') + 'Lower the pad spread to about ' + target + '.';
    }
    obj.push({ id: 'mono', points: mp, max: W.mono, observed: signed(drop) + ' dB mono sum', expected: 'no worse than ' + fx.monoLimitDb + ' dB', feedbackCode: mc, feedback: mf });
    // bass centre
    var bp, bc, bf;
    if (bass.rho >= fx.bassMinRho - 1e-9) { bp = W.bass; bc = 'bass-centred'; bf = 'Bass correlation is ' + r2(bass.rho) + ': the bass stays centred and mono-safe.'; }
    else { bp = W.bass * clamp(1 - (fx.bassMinRho - bass.rho) / 0.5, 0, 1); bc = 'bass-wide'; bf = 'Bass correlation is ' + r2(bass.rho) + ' (aim ' + fx.bassMinRho + ' or more). Wide bass loses its centre and thins out in mono. Set the bass spread back to 0.'; }
    obj.push({ id: 'bass', points: bp, max: W.bass, observed: 'bass correlation ' + r2(bass.rho), expected: 'at least ' + fx.bassMinRho, feedbackCode: bc, feedback: bf });
    // polarity
    var pp = inv.length ? 0 : W.polarity, pc = inv.length ? 'polarity-inverted' : 'polarity-ok';
    var pf = inv.length ? 'Polarity is inverted on ' + inv.join(', ') + '. Inverting a channel makes the stereo meter look wide but cancels the sound when folded to mono. Turn the inversion off and widen with spread instead.' : 'No channel is polarity-inverted.';
    obj.push({ id: 'polarity', points: pp, max: W.polarity, observed: inv.length ? 'inverted: ' + inv.join(', ') : 'none inverted', expected: 'none inverted', feedbackCode: pc, feedback: pf });
    if (inv.length) crit.push({ code: 'polarity-inverted', feedback: 'Polarity inverted on ' + inv.join(', ') + ': the mono sum cancels. That is the inversion shortcut, not widening.' });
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
    var f2 = function (v) { return Number(v).toFixed(2); };
    el.innerHTML = '';
    var box = mk(doc, ctx, 'div', { style: 'max-width:100%;box-sizing:border-box' });
    fx.stems.forEach(function (sd) {
      var s = st.stems[sd.id], fs = mk(doc, ctx, 'fieldset', { style: 'margin:.4rem 0;min-width:0;max-width:100%' });
      fs.appendChild(mk(doc, ctx, 'legend', { text: sd.label + ' (' + sd.role + ')' }));
      fs.appendChild(slider(doc, ctx, 'phase-spread-' + sd.id, sd.label + ' spread', [0, fx.spreadMax], 0.05, s.spread, f2, function (v) { d({ type: 'spread', stem: sd.id, value: v }); }));
      var row = mk(doc, ctx, 'div', { style: 'display:flex;flex-wrap:wrap;gap:.5rem;align-items:center' });
      var cb = mk(doc, ctx, 'input', { type: 'checkbox', id: 'phase-invert-' + sd.id });
      if (s.invert) cb.setAttribute('checked', 'checked');
      cb.addEventListener('change', function () { d({ type: 'invert', stem: sd.id, value: cb.checked }); });
      row.appendChild(cb); row.appendChild(mk(doc, ctx, 'label', { 'for': 'phase-invert-' + sd.id, text: 'Invert polarity of ' + sd.label }));
      fs.appendChild(row); box.appendChild(fs);
    });
    // correlation strip: -1 (out of phase) to +1 (mono); target band for pad, centre band for bass
    var W = 300, rowH = 30, H = fx.stems.length * rowH + 14, svg = doc.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('role', 'img'); svg.setAttribute('style', 'width:100%;max-width:100%;height:auto');
    svg.setAttribute('aria-label', 'Stereo correlation per stem, minus one to plus one. Pad aim ' + fx.widenWindow[0] + ' to ' + fx.widenWindow[1] + '. Mono sum ' + signed(m.dropDb) + ' dB.');
    var x = function (r) { return 60 + (clamp(r, -1, 1) + 1) / 2 * (W - 80); };
    function txt(content, tx, ty) { var t = doc.createElementNS(NS, 'text'); t.setAttribute('x', tx); t.setAttribute('y', ty); t.setAttribute('font-size', '9'); t.textContent = content; svg.appendChild(t); }
    fx.stems.forEach(function (sd, i) {
      var y = 14 + i * rowH, pm = m.per[sd.id];
      txt(sd.label, 2, y + 3);
      var ln = doc.createElementNS(NS, 'line'); ln.setAttribute('x1', x(-1)); ln.setAttribute('x2', x(1)); ln.setAttribute('y1', y); ln.setAttribute('y2', y); ln.setAttribute('stroke', '#888'); svg.appendChild(ln);
      var band = sd.id === 'pad' ? [fx.widenWindow[0], fx.widenWindow[1]] : sd.id === 'bass' ? [fx.bassMinRho, 1] : null;
      if (band) { var r = doc.createElementNS(NS, 'rect'); r.setAttribute('x', x(band[0])); r.setAttribute('y', y - 6); r.setAttribute('width', Math.max(0, x(band[1]) - x(band[0]))); r.setAttribute('height', 12); r.setAttribute('fill', '#cfe8cf'); svg.appendChild(r); }
      var c = doc.createElementNS(NS, 'circle'); c.setAttribute('cx', x(pm.rho)); c.setAttribute('cy', y); c.setAttribute('r', 4); c.setAttribute('fill', pm.rho < 0 ? '#c0392b' : '#2c6fb0'); svg.appendChild(c);
    });
    box.appendChild(svg);
    box.appendChild(mk(doc, ctx, 'p', { 'aria-live': 'polite', text: 'Mono sum ' + signed(m.dropDb) + ' dB vs dry (limit 3 dB). Pad correlation ' + f2(m.per.pad.rho) + ' (aim ' + fx.widenWindow[0] + ' to ' + fx.widenWindow[1] + '). Bass correlation ' + f2(m.per.bass.rho) + ' (aim ' + fx.bassMinRho + ' or more).' }));
    el.appendChild(box);
  }

  var def = {
    id: 'phase', lessonId: '43', title: 'Score Lab: Stereo, phase and mono compatibility', rubricVersion: 'phase-rubric-3.0', passMark: 80,
    weights: { widen: 35, mono: 25, bass: 25, polarity: 15 },
    labels: { widen: 'Widen the pad into the target correlation window', mono: 'Keep the mono sum within 3 dB of dry', bass: 'Keep the bass centred', polarity: 'Do not invert polarity to fake width' },
    evaluation: 'Deterministic correlation model: each stem has correlation rho = rho0 x (1 - spread), inverted polarity negates it, and mono-sum power is level x (1 + rho). It is not rendered audio and not human feedback.',
    task: function (fx) {
      return 'The ' + fx.source + ' sounds narrow. Widen it with the spread control until its left-right correlation is between ' + fx.widenWindow[0] + ' and ' + fx.widenWindow[1] +
        ', keep the bass centred (correlation ' + fx.bassMinRho + ' or more), and keep the mono sum within 3 dB of the dry mix. Do not invert polarity to create width: that cancels the sound in mono.';
    },
    createFixture: createFixture, createState: createState, edit: edit, score: score, controls: controls, measure: measure
  };
  return def;
}));
