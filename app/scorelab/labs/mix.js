/* Score Lab definition: mix (lesson 39) gain staging, routing and headroom.
   Deterministic arithmetic model of peak levels (dBFS) - not rendered audio. */
(function (root, factory) {
  var def = factory();
  if (typeof module === 'object' && module.exports) module.exports = def;
  var K = root && root.ScoreLabKit;
  if (K && typeof K.register === 'function') K.register(def);
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var STEMS = ['kick', 'bass', 'keys', 'perc'];
  var REF = 'kick';
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return ('00000000' + h.toString(16)).slice(-8); }
  function r1(x) { return Math.round(x * 10) / 10; }
  function db(lin) { return lin <= 0 ? -Infinity : 20 * Math.log10(lin); }
  function lin(d) { return Math.pow(10, d / 20); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function fmt(d) { return d === -Infinity ? 'silent' : (d > 0 ? '+' : '') + r1(d) + ' dBFS'; }

  var VARIANTS = [
    { isolate: 'bass', shared: 'keys', sharedInsert: 1, route: { kick: 2, bass: 1, keys: 1, perc: 3 }, src: { kick: -6, bass: -3, keys: -8, perc: -14 }, bal: { bass: [-4, 1], keys: [-10, -3], perc: [-12, -4] } },
    { isolate: 'keys', shared: 'bass', sharedInsert: 2, route: { kick: 1, bass: 2, keys: 2, perc: 3 }, src: { kick: -5, bass: -4, keys: -2, perc: -12 }, bal: { bass: [-5, 0], keys: [-6, -1], perc: [-12, -5] } },
    { isolate: 'perc', shared: 'keys', sharedInsert: 3, route: { kick: 1, bass: 2, keys: 3, perc: 3 }, src: { kick: -7, bass: -5, keys: -6, perc: -3 }, bal: { bass: [-5, 0], keys: [-10, -4], perc: [-14, -6] } }
  ];

  function createFixture(seed) {
    seed = seed | 0;
    var v = VARIANTS[((seed % 3) + 3) % 3], shift = 0.5 * Math.floor(Math.abs(seed) / 3);
    var src = {}; STEMS.forEach(function (s) { src[s] = Math.min(-0.5, v.src[s] + shift); });
    var fx = {
      seed: seed, stems: STEMS.slice(), reference: REF, isolate: v.isolate, shared: v.shared, sharedInsert: v.sharedInsert,
      route: clone(v.route), src: src, inserts: [1, 2, 3, 4, 5], balance: clone(v.bal),
      peakRange: [-6, -1], clipAt: 0,
      tolerances: { peakDb: 'master peak must land in [-6,-1] dBFS', balanceDb: 'stem level vs ' + REF + ' inside the listed range', clipDb: 'no insert input or master above 0 dBFS' }
    };
    fx.free = fx.inserts.filter(function (i) { return STEMS.every(function (s) { return fx.route[s] !== i; }); });
    fx.hash = hash(JSON.stringify([fx.isolate, fx.shared, fx.sharedInsert, fx.route, fx.src, fx.balance, fx.peakRange]));
    fx.sig = 'mix:' + seed + ':' + fx.hash;
    return fx;
  }

  function createState(fx) {
    var tracks = {}; fx.stems.forEach(function (s) { tracks[s] = { trim: 0, insert: fx.route[s], mute: false }; });
    var ig = {}; fx.inserts.forEach(function (i) { ig[i] = 0; });
    return { revision: 0, seed: fx.seed, tracks: tracks, insertGain: ig, master: 0, monitor: 0 };
  }

  var RANGES = { trim: [-36, 12], insertGain: [-36, 6], master: [-36, 6], monitor: [-60, 0] };
  function num(v, k) { v = Number(v); if (!isFinite(v)) throw new Error('Value must be a number'); if (v < RANGES[k][0] || v > RANGES[k][1]) throw new Error(k + ' must be between ' + RANGES[k][0] + ' and ' + RANGES[k][1] + ' dB'); return v; }

  function edit(state, a) {
    var s = clone(state); a = a || {};
    function stem() { if (!s.tracks[a.stem]) throw new Error('Unknown stem ' + a.stem); return s.tracks[a.stem]; }
    switch (a.type) {
      case 'trim': stem().trim = num(a.value, 'trim'); break;
      case 'route': if (!s.insertGain.hasOwnProperty(a.insert)) throw new Error('Unknown insert ' + a.insert); stem().insert = Number(a.insert); break;
      case 'mute': stem().mute = !!a.value; break;
      case 'insertGain': if (!s.insertGain.hasOwnProperty(a.insert)) throw new Error('Unknown insert ' + a.insert); s.insertGain[a.insert] = num(a.value, 'insertGain'); break;
      case 'master': s.master = num(a.value, 'master'); break;
      case 'monitor': s.monitor = num(a.value, 'monitor'); break; // listening only: never changes the submitted signal
      default: throw new Error('Unknown action ' + a.type);
    }
    s.revision = (state.revision | 0) + 1;
    return s;
  }

  function measure(fx, st) {
    var out = { pre: {}, atMaster: {}, insertIn: {}, insertOut: {}, master: -Infinity, upstream: [] };
    var sumIn = {}, total = 0;
    fx.stems.forEach(function (n) {
      var t = st.tracks[n];
      if (t.mute) { out.pre[n] = -Infinity; out.atMaster[n] = -Infinity; return; }
      var pre = fx.src[n] + t.trim, ig = st.insertGain[t.insert] || 0;
      out.pre[n] = pre; out.atMaster[n] = pre + ig + st.master;
      sumIn[t.insert] = (sumIn[t.insert] || 0) + lin(pre);
      total += lin(pre + ig);
      if (pre > fx.clipAt + 1e-9) out.upstream.push(n + ' source/trim');
    });
    Object.keys(sumIn).forEach(function (i) {
      out.insertIn[i] = db(sumIn[i]); out.insertOut[i] = out.insertIn[i] + (st.insertGain[i] || 0);
      if (out.insertIn[i] > fx.clipAt + 1e-9) out.upstream.push('insert ' + i);
    });
    out.master = db(total) + st.master;
    return out;
  }

  function score(st, opts) {
    var fx = (opts && opts.fixture) || createFixture(st.seed | 0), m = measure(fx, st), W = def.weights, obj = [], crit = [];
    // isolate
    var it = st.tracks[fx.isolate].insert, others = fx.stems.filter(function (s) { return s !== fx.isolate && !st.tracks[s].mute && st.tracks[s].insert === it; });
    var isoOk = fx.free.indexOf(it) >= 0 && others.length === 0, isoPts = isoOk ? W.isolate : (others.length === 0 && it !== fx.sharedInsert ? W.isolate * 0.5 : 0);
    obj.push({ id: 'isolate', points: isoPts, max: W.isolate, observed: fx.isolate + ' on insert ' + it + (others.length ? ' with ' + others.join(', ') : ''), expected: fx.isolate + ' alone on a free insert (' + fx.free.join(' or ') + ')',
      feedbackCode: isoOk ? 'isolate-ok' : (others.length ? 'isolate-shared' : 'isolate-notfree'),
      feedback: isoOk ? fx.isolate + ' now has its own insert, so shared effects no longer touch it.' : others.length ? fx.isolate + ' still shares insert ' + it + ' with ' + others.join(', ') + '. Send ' + fx.isolate + ' to an unused insert (' + fx.free.join(' or ') + ') instead of changing the master.' : 'Insert ' + it + ' is not one of the free inserts. Use ' + fx.free.join(' or ') + '.' });
    // preserve
    var kept = 0, bad = [];
    fx.stems.forEach(function (s) { if (s === fx.isolate) return; var t = st.tracks[s]; if (t.insert === fx.route[s] && !t.mute) kept++; else bad.push(s); });
    var nOthers = fx.stems.length - 1;
    obj.push({ id: 'preserve', points: W.preserve * kept / nOthers, max: W.preserve, observed: kept + ' of ' + nOthers + ' other stems untouched', expected: 'all other stems keep their route and stay audible', feedbackCode: bad.length ? 'preserve-moved' : 'preserve-ok',
      feedback: bad.length ? 'You changed routing or muted ' + bad.join(', ') + '. Only ' + fx.isolate + ' should move; ' + fx.shared + ' must keep the shared insert and the other stems their original inserts.' : 'The other stems still use their original routes.' });
    // balance
    var good = 0, notes = [], silent = [];
    var ref = m.atMaster[fx.reference];
    Object.keys(fx.balance).forEach(function (s) {
      var r = fx.balance[s], rel = m.atMaster[s] - ref;
      if (!isFinite(rel)) { silent.push(s); notes.push(s + ' is silent'); return; }
      if (rel >= r[0] - 1e-9 && rel <= r[1] + 1e-9) good++;
      else notes.push(s + ' sits ' + r1(Math.abs(rel < r[0] ? r[0] - rel : rel - r[1])) + ' dB too ' + (rel < r[0] ? 'quiet' : 'loud') + ' against ' + fx.reference + ' (aim ' + r[0] + ' to ' + r[1] + ' dB; now ' + r1(rel) + ' dB)');
    });
    var nb = Object.keys(fx.balance).length;
    obj.push({ id: 'balance', points: isFinite(ref) ? W.balance * good / nb : 0, max: W.balance, observed: good + ' of ' + nb + ' stems in range', expected: 'every stem within its range relative to ' + fx.reference, feedbackCode: good === nb ? 'balance-ok' : 'balance-off',
      feedback: good === nb ? 'The stems sit in a sensible relative balance.' : 'Balance: ' + notes.join('; ') + '. Use trims or insert gains for individual stems; the master fader keeps the balance unchanged.' });
    // headroom
    var pk = m.master, lo = fx.peakRange[0], hi = fx.peakRange[1], hp, hc, hf;
    if (pk > fx.clipAt) { hp = 0; hc = 'headroom-clip'; hf = 'The master peaks at ' + fmt(pk) + ' and clips. Lower it by at least ' + r1(pk - hi) + ' dB with trims, insert gain or the master fader. The monitor knob only changes what you hear, not the signal.'; }
    else if (pk > hi) { hp = W.headroom * 0.5; hc = 'headroom-hot'; hf = 'Peak ' + fmt(pk) + ' is below clipping but leaves too little headroom. Lower it by about ' + r1(pk - hi) + ' dB more.'; }
    else if (pk < lo) { hp = W.headroom * 0.5; hc = 'headroom-quiet'; hf = 'Peak ' + fmt(pk) + ' is lower than needed. Raise it by about ' + r1(lo - pk) + ' dB.'; }
    else { hp = W.headroom; hc = 'headroom-ok'; hf = 'Master peak ' + fmt(pk) + ' sits inside the safe headroom window.'; }
    obj.push({ id: 'headroom', points: hp, max: W.headroom, observed: fmt(pk), expected: lo + ' to ' + hi + ' dBFS at the master', feedbackCode: hc, feedback: hf });
    // critical
    if (m.upstream.length) crit.push({ code: 'upstream-clip', feedback: 'Signal already exceeds 0 dBFS upstream (' + m.upstream.join(', ') + '). Turning down later faders hides, but does not repair, a clipped source or insert; reduce the trim of the stems feeding it.' });
    if (pk > fx.clipAt) crit.push({ code: 'master-clip', feedback: 'The master output exceeds 0 dBFS, so the export would clip.' });
    var mutedStems = fx.stems.filter(function (s) { return st.tracks[s].mute || !(m.atMaster[s] > -40); });
    if (mutedStems.length) crit.push({ code: 'missing-signal', feedback: mutedStems.join(', ') + ' is muted or below -40 dBFS at the master. Every stem must stay audible.' });
    return { objectives: obj, criticalFailures: crit };
  }

  function h(doc, tag, attrs, kids) {
    var e = doc.createElement(tag); attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) { if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { e.appendChild(c); }); return e;
  }
  function slider(doc, id, label, min, max, step, val, unit, onChange) {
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
    el.innerHTML = '';
    var box = h(doc, 'div', { style: 'max-width:100%;box-sizing:border-box' });
    fx.stems.forEach(function (s) {
      var t = st.tracks[s], fs = h(doc, 'fieldset', { style: 'margin:.4rem 0;min-width:0;max-width:100%' }), lg = h(doc, 'legend', { text: s });
      fs.appendChild(lg);
      fs.appendChild(slider(doc, 'mix-trim-' + s, s + ' trim', RANGES.trim[0], RANGES.trim[1], 0.5, t.trim, 'dB', function (v) { d({ type: 'trim', stem: s, value: v }); }));
      var row = h(doc, 'div', { style: 'display:flex;flex-wrap:wrap;gap:.5rem;align-items:center' });
      row.appendChild(h(doc, 'label', { 'for': 'mix-route-' + s, text: s + ' route' }));
      var sel = h(doc, 'select', { id: 'mix-route-' + s });
      fx.inserts.forEach(function (i) { var o = h(doc, 'option', { value: i, text: 'Insert ' + i }); if (i === t.insert) o.setAttribute('selected', 'selected'); sel.appendChild(o); });
      sel.addEventListener('change', function () { d({ type: 'route', stem: s, insert: Number(sel.value) }); });
      row.appendChild(sel);
      var cb = h(doc, 'input', { type: 'checkbox', id: 'mix-mute-' + s }); if (t.mute) cb.setAttribute('checked', 'checked');
      cb.addEventListener('change', function () { d({ type: 'mute', stem: s, value: cb.checked }); });
      row.appendChild(cb); row.appendChild(h(doc, 'label', { 'for': 'mix-mute-' + s, text: 'Mute ' + s }));
      fs.appendChild(row); box.appendChild(fs);
    });
    var fi = h(doc, 'fieldset', { style: 'min-width:0;max-width:100%' }); fi.appendChild(h(doc, 'legend', { text: 'Inserts and master' }));
    fx.inserts.forEach(function (i) { fi.appendChild(slider(doc, 'mix-ig-' + i, 'Insert ' + i + ' gain', RANGES.insertGain[0], RANGES.insertGain[1], 0.5, st.insertGain[i], 'dB', function (v) { d({ type: 'insertGain', insert: i, value: v }); })); });
    fi.appendChild(slider(doc, 'mix-master', 'Master fader', RANGES.master[0], RANGES.master[1], 0.5, st.master, 'dB', function (v) { d({ type: 'master', value: v }); }));
    fi.appendChild(slider(doc, 'mix-monitor', 'Monitor level (listening only)', RANGES.monitor[0], RANGES.monitor[1], 1, st.monitor, 'dB', function (v) { d({ type: 'monitor', value: v }); }));
    box.appendChild(fi);
    // meter view: bars for each used insert input and master, window for target
    var W = 300, Hh = 120, svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + Hh); svg.setAttribute('role', 'img'); svg.setAttribute('style', 'width:100%;max-width:100%;height:auto');
    svg.setAttribute('aria-label', 'Peak meters. Master peak ' + fmt(m.master) + '. Safe window ' + fx.peakRange[0] + ' to ' + fx.peakRange[1] + ' dBFS.');
    var y = function (d0) { return Hh - 10 - Math.max(0, Math.min(1, (d0 + 36) / 42)) * (Hh - 20); };
    function R(x, yy, w, hh, fill) { var r = doc.createElementNS(svg.namespaceURI, 'rect'); r.setAttribute('x', x); r.setAttribute('y', yy); r.setAttribute('width', w); r.setAttribute('height', Math.max(0, hh)); r.setAttribute('fill', fill); svg.appendChild(r); }
    R(0, y(fx.peakRange[1]), W, y(fx.peakRange[0]) - y(fx.peakRange[1]), '#cfe8cf');
    var bars = fx.inserts.filter(function (i) { return m.insertIn[i] !== undefined; }).map(function (i) { return { l: 'In' + i, v: m.insertIn[i] }; }); bars.push({ l: 'Mst', v: m.master });
    bars.forEach(function (b, i) { var x = 10 + i * (W - 20) / bars.length, w = (W - 20) / bars.length - 8, top = y(b.v); R(x, top, w, Hh - 10 - top, b.v > 0 ? '#c0392b' : '#2c6fb0');
      var tx = doc.createElementNS(svg.namespaceURI, 'text'); tx.setAttribute('x', x); tx.setAttribute('y', Hh - 1); tx.setAttribute('font-size', '8'); tx.textContent = b.l; svg.appendChild(tx); });
    R(0, y(0), W, 1, '#c0392b');
    box.appendChild(svg);
    box.appendChild(h(doc, 'p', { 'aria-live': 'polite', text: 'Master peak ' + fmt(m.master) + '. Safe window ' + fx.peakRange[0] + ' to ' + fx.peakRange[1] + ' dBFS.' }));
    el.appendChild(box);
  }

  var def = {
    id: 'mix', lessonId: '39', title: 'Score Lab: Gain staging, routing and headroom', rubricVersion: 'mix-rubric-3.0', passMark: 80,
    weights: { isolate: 30, preserve: 20, balance: 25, headroom: 25 },
    labels: { isolate: 'Give the problem stem its own free insert', preserve: 'Leave the other stems routed as they were', balance: 'Set trims so every stem sits in its balance range', headroom: 'Keep the master peak inside the headroom window with no clipping' },
    evaluation: 'Deterministic arithmetic model: dBFS peak sums per insert and master (worst-case coherent peaks). It is not rendered audio and not human feedback.',
    task: function (fx) { return 'The ' + fx.isolate + ' stem shares insert ' + fx.sharedInsert + ' with ' + fx.shared + ' and the signal clips. Move ' + fx.isolate + ' to a free insert (' + fx.free.join(', ') + '), keep the other routes, balance the stems against ' + fx.reference + ', and bring the master peak between ' + fx.peakRange[0] + ' and ' + fx.peakRange[1] + ' dBFS without clipping anywhere.'; },
    createFixture: createFixture, createState: createState, edit: edit, score: score, controls: controls, measure: measure
  };
  return def;
}));
