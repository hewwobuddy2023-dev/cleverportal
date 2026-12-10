(function (root, factory) {
  var def = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = def;
  if (root && root.ScoreLabKit && typeof root.ScoreLabKit.register === 'function') root.ScoreLabKit.register(def);
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';
  // Score Lab: sidechain ducking of a sustained sub under a kick (lesson 42). A kick-keyed gain-reduction envelope
  // (depth, attack, hold, release) is evaluated arithmetically over one kick interval and measured in fixture-defined
  // windows: depth while the kick transient sounds, and recovery before the next kick. Nothing is rendered or played.
  // Master mute and monitor trim are NOT part of the measurement.
  var WEIGHTS = { duck: 35, recover: 35, preserve: 30 };
  var STEP_MS = 1;
  var VARIANTS = [
    { bpm: 96, kickBeats: 1, symptom: 'none', start: { depth: 0, attack: 40, hold: 40, release: 120, key: 'kick', bypass: false, bass: -10, kick: -8 } },
    { bpm: 110, kickBeats: 1, symptom: 'selfkey', start: { depth: 2, attack: 40, hold: 40, release: 150, key: 'bass', bypass: false, bass: -10, kick: -8 } },
    { bpm: 84, kickBeats: 1.5, symptom: 'pump', start: { depth: 20, attack: 40, hold: 200, release: 900, key: 'kick', bypass: false, bass: -10, kick: -8 } },
    { bpm: 128, kickBeats: 1, symptom: 'tooLate', start: { depth: 6, attack: 40, hold: 40, release: 900, key: 'kick', bypass: false, bass: -9, kick: -8 } }
  ];
  var SYMPTOM_TEXT = {
    none: 'The sustained sub sits on top of every kick and hides its transient.',
    selfkey: 'The ducking is keyed from the bass instead of the kick, so the kick still collides with the sub.',
    pump: 'The sub is pushed far down and takes so long to come back that it never fully returns before the next kick.',
    tooLate: 'The sub ducks, but the release is so long that the next kick arrives before it has recovered.'
  };
  var RANGES = {
    depth: [0, 24, 0.5], attack: [1, 100, 1], hold: [0, 200, 5], release: [5, 900, 5], bass: [-24, 0, 0.5], kick: [-24, 0, 0.5], monitorTrim: [-40, 0, 1]
  };
  var KEYS = ['kick', 'bass'];

  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return ('00000000' + h.toString(16)).slice(-8); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function r1(x) { return Math.round(x * 10) / 10; }
  function fin(x) { return typeof x === 'number' && isFinite(x); }

  function createFixture(seed) {
    seed = Math.max(0, seed | 0);
    var v = VARIANTS[seed % 4];
    var bpm = v.bpm + 2 * Math.floor(seed / 4);
    var interval = Math.round(60000 / bpm * v.kickBeats);
    var f = {
      id: 'sidechain', seed: seed, bpm: bpm, kickBeats: v.kickBeats, intervalMs: interval, symptom: v.symptom,
      duckWindowMs: [25, 90], duckBandDb: [3, 15],
      recoverWindowMs: [Math.round(0.74 * interval), Math.round(0.96 * interval)], recoverMaxDb: 1,
      attackRangeMs: [2, 20], levelMinDb: -18, maxAverageDb: 6,
      tolDb: 0.3, tolMs: 5,
      start: clone(v.start)
    };
    f.tolerances = 'Average gain reduction ' + f.duckBandDb[0] + ' to ' + f.duckBandDb[1] + ' dB over ' + f.duckWindowMs[0] + '-' + f.duckWindowMs[1] +
      ' ms after each kick; at most ' + f.recoverMaxDb + ' dB over ' + f.recoverWindowMs[0] + '-' + f.recoverWindowMs[1] + ' ms (before the next kick at ' + f.intervalMs +
      ' ms); attack ' + f.attackRangeMs[0] + ' to ' + f.attackRangeMs[1] + ' ms; ducking keyed from the kick; bass and kick at or above ' + f.levelMinDb + ' dB; average reduction over the whole gap at most ' + f.maxAverageDb + ' dB.';
    f.hash = hash(JSON.stringify(f));
    f.sig = 'sidechain:' + seed + ':' + f.hash;
    return f;
  }

  function createState(fixture) {
    var s = fixture.start;
    return {
      revision: 0,
      brief: {
        bpm: fixture.bpm, intervalMs: fixture.intervalMs, duckWindowMs: fixture.duckWindowMs.slice(), duckBandDb: fixture.duckBandDb.slice(),
        recoverWindowMs: fixture.recoverWindowMs.slice(), recoverMaxDb: fixture.recoverMaxDb, attackRangeMs: fixture.attackRangeMs.slice(),
        levelMinDb: fixture.levelMinDb, maxAverageDb: fixture.maxAverageDb, tolDb: fixture.tolDb, tolMs: fixture.tolMs, symptom: fixture.symptom
      },
      patch: { depth: s.depth, attack: s.attack, hold: s.hold, release: s.release, key: s.key, bypass: s.bypass, bass: s.bass, kick: s.kick },
      monitor: { masterMute: false, monitorTrim: 0 }
    };
  }

  function edit(state, a) {
    if (!state || !state.patch || !state.monitor) throw new Error('invalid state');
    if (!a || typeof a !== 'object') throw new Error('invalid action');
    var s = clone(state);
    if (a.type !== 'set') throw new Error('unknown action ' + a.type);
    var key = a.key, v = a.value;
    if (key === 'key') {
      if (KEYS.indexOf(v) < 0) throw new Error('key must be kick or bass');
      s.patch.key = v;
    } else if (key === 'bypass' || key === 'masterMute') {
      if (typeof v !== 'boolean') throw new Error(key + ' must be true or false');
      if (key === 'bypass') s.patch.bypass = v; else s.monitor.masterMute = v;
    } else if (RANGES[key]) {
      var r = RANGES[key];
      if (!fin(v) || v < r[0] || v > r[1]) throw new Error(key + ' must be a number from ' + r[0] + ' to ' + r[1]);
      if (key === 'monitorTrim') s.monitor.monitorTrim = v; else s.patch[key] = v;
    } else throw new Error('unknown control ' + key);
    s.revision = (state.revision | 0) + 1;
    return s;
  }

  function valid(state) {
    if (!state || !state.brief || !state.patch) return false;
    var b = state.brief, p = state.patch;
    if (!fin(b.intervalMs) || b.intervalMs <= 0 || !Array.isArray(b.duckWindowMs) || !Array.isArray(b.recoverWindowMs)) return false;
    var keys = ['depth', 'attack', 'hold', 'release', 'bass', 'kick'];
    for (var i = 0; i < keys.length; i++) if (!fin(p[keys[i]])) return false;
    return KEYS.indexOf(p.key) >= 0 && typeof p.bypass === 'boolean' && p.attack > 0 && p.release > 0;
  }

  // Linear gain (1 = no reduction) at t ms after a kick. Ducking only happens when the detector hears the kick.
  function gain(p, t) {
    if (p.bypass || p.key !== 'kick' || p.depth <= 0) return 1;
    var w = Math.pow(10, -p.depth / 20), A = p.attack, H = p.hold, R = p.release;
    if (t < 0) return 1;
    if (t < A) return 1 + (w - 1) * t / A;
    if (t < A + H) return w;
    if (t < A + H + R) return w + (1 - w) * (t - A - H) / R;
    return 1;
  }
  function grDb(p, t) { var g = gain(p, t); return -20 * Math.log10(g); }
  function meanGr(p, from, to) { var s = 0, n = 0, t; for (t = from; t <= to; t += STEP_MS) { var g = gain(p, t); s += g * g; n++; } return -10 * Math.log10(s / n); }

  function measure(state) {
    var b = state.brief, p = state.patch;
    var duck = meanGr(p, b.duckWindowMs[0], b.duckWindowMs[1]);
    var rec = meanGr(p, b.recoverWindowMs[0], b.recoverWindowMs[1]);
    var avg = meanGr(p, 0, b.intervalMs - 1);
    return { duck: duck, recover: rec, average: avg, fullyBackMs: p.attack + p.hold + p.release };
  }

  function obj(id, pts, observed, expected, code, fb) {
    return { id: id, points: Math.max(0, Math.min(WEIGHTS[id], Math.round(pts))), max: WEIGHTS[id], observed: observed, expected: expected, feedbackCode: code, feedback: fb };
  }

  function score(state) {
    if (!valid(state)) return { status: 'unscorable', reason: 'The sidechain settings are missing or damaged, so the gain curve cannot be measured. Reset the lab and try again.', objectives: [], criticalFailures: [] };
    var b = state.brief, p = state.patch, m = measure(state), tol = b.tolDb, notes = [];
    if (state.monitor && (state.monitor.masterMute || state.monitor.monitorTrim)) notes.push('Master mute and monitor trim are only for listening. They are not part of the measured gain curve, so they cannot fix or break any objective.');
    var lo = b.duckBandDb[0], hi = b.duckBandDb[1];

    // 1. Ducking depth while the kick transient sounds
    var dpts = 35, dfb = '', dcode = 'DUCK_OK';
    if (p.bypass) { dpts = 0; dcode = 'DUCK_BYPASSED'; dfb = 'Ducking is bypassed, so the sub never moves out of the kick\'s way. Switch bypass off.'; }
    else if (p.key !== 'kick') { dpts = 0; dcode = 'DUCK_WRONG_KEY'; dfb = 'The ducking is keyed from the bass, so it does not move when the kick hits. Key the gain reduction from the kick.'; }
    else if (m.duck < lo - tol) { dpts = 35 * Math.max(0, m.duck / lo) * 0.9; dcode = 'DUCK_TOO_LITTLE'; dfb = 'The sub only dips ' + r1(m.duck) + ' dB while the kick sounds (' + lo + ' to ' + hi + ' dB needed). Increase the ducking depth' + (p.attack > 20 ? ' and shorten the attack so the dip arrives in time' : '') + '.'; }
    else if (m.duck > hi + tol) { dpts = 35 * Math.max(0, 1 - (m.duck - hi) / hi); dcode = 'DUCK_TOO_MUCH'; dfb = 'The sub drops ' + r1(m.duck) + ' dB while the kick sounds, deeper than the ' + hi + ' dB limit, so the low end vanishes. Reduce the ducking depth.'; }
    else dfb = 'The sub dips about ' + r1(m.duck) + ' dB under the kick transient, inside the ' + lo + ' to ' + hi + ' dB range.';
    var o1 = obj('duck', dpts, { gainReductionDb: r1(m.duck), key: p.key, bypass: p.bypass }, lo + ' to ' + hi + ' dB average reduction over ' + b.duckWindowMs[0] + '-' + b.duckWindowMs[1] + ' ms after the kick, keyed from the kick', dcode, dfb);

    // 2. Recovery before the next kick
    var rpts = 35, rfb = '', rcode = 'RECOVER_OK';
    var rw = b.recoverWindowMs;
    if (m.recover > b.recoverMaxDb + tol) {
      rpts = 35 * Math.max(0, 1 - (m.recover - b.recoverMaxDb) / 8); rcode = 'RECOVER_LATE';
      rfb = 'The sub is still ' + r1(m.recover) + ' dB down between ' + rw[0] + ' and ' + rw[1] + ' ms, just before the next kick at ' + b.intervalMs + ' ms (at most ' + b.recoverMaxDb + ' dB allowed). It takes about ' + Math.round(m.fullyBackMs) + ' ms to return. Shorten the release or the hold' + (p.depth > hi ? ', or reduce the depth' : '') + ' so it is back sooner.';
      if (p.key !== 'kick' || p.bypass || p.depth <= 0) { rpts = 0; rcode = 'RECOVER_NA'; rfb = 'Recovery cannot be judged because nothing is being ducked yet. Fix the ducking first.'; }
    } else if (p.bypass || p.key !== 'kick' || p.depth <= 0) { rpts = 0; rcode = 'RECOVER_NA'; rfb = 'The sub is back at full level only because it is never ducked. Recovery counts once the kick-keyed dip is working.'; }
    else rfb = 'The sub is back within ' + r1(m.recover) + ' dB of full level by ' + rw[0] + ' ms, ahead of the next kick at ' + b.intervalMs + ' ms.';
    var o2 = obj('recover', rpts, { gainReductionDb: r1(m.recover), backAtFullMs: Math.round(m.fullyBackMs) }, 'at most ' + b.recoverMaxDb + ' dB reduction over ' + rw[0] + '-' + rw[1] + ' ms (before the next kick at ' + b.intervalMs + ' ms)', rcode, rfb);

    // 3. Preserve sources and a natural sound (levels 8 + keyed and active 8 + attack 7 + average 7)
    var pp = 0, pfb = [], pcode = 'PRESERVE_OK';
    var lvlOk = p.bass >= b.levelMinDb && p.kick >= b.levelMinDb;
    if (lvlOk) pp += 8; else { pcode = 'PRESERVE_LEVELS'; pfb.push('The ' + (p.bass < b.levelMinDb ? 'bass' : 'kick') + ' level is below ' + b.levelMinDb + ' dB, so one source has been turned down instead of shaped. Raise it back; fix the overlap with the ducking, not the faders.'); }
    if (!p.bypass && p.key === 'kick') pp += 8; else { if (pcode === 'PRESERVE_OK') pcode = 'PRESERVE_NOT_KEYED'; pfb.push('The ducking must be active and keyed from the kick.'); }
    var ar = b.attackRangeMs;
    if (p.attack >= ar[0] && p.attack <= ar[1]) pp += 7;
    else { if (pcode === 'PRESERVE_OK') pcode = 'PRESERVE_ATTACK'; pfb.push('An attack of ' + p.attack + ' ms is ' + (p.attack < ar[0] ? 'so fast it can click. Lengthen it' : 'so slow the dip misses the kick transient. Shorten it') + ' to between ' + ar[0] + ' and ' + ar[1] + ' ms.'); }
    if (m.average <= b.maxAverageDb + tol) pp += 7;
    else { if (pcode === 'PRESERVE_OK') pcode = 'PRESERVE_PUMPING'; pfb.push('Averaged over the whole gap the sub is pulled down ' + r1(m.average) + ' dB (more than ' + b.maxAverageDb + ' dB), so it will sound like it is pumping rather than breathing. Use a shallower depth or a shorter hold/release.'); }
    if (!pfb.length) pfb.push('Bass and kick levels are intact, the ducking follows the kick, the attack is clean and the sub is only pulled down ' + r1(m.average) + ' dB on average.');
    var o3 = obj('preserve', pp, { bass: p.bass, kick: p.kick, key: p.key, attackMs: p.attack, averageReductionDb: r1(m.average) }, 'levels >= ' + b.levelMinDb + ' dB, kick-keyed and active, attack ' + ar[0] + '-' + ar[1] + ' ms, average reduction <= ' + b.maxAverageDb + ' dB', pcode, pfb.join(' '));

    return { objectives: [o1, o2, o3], criticalFailures: [], notes: notes };
  }

  // ---- DOM ----
  var FIELDS = [
    { key: 'depth', label: 'Ducking depth', unit: ' dB' },
    { key: 'attack', label: 'Attack', unit: ' ms' },
    { key: 'hold', label: 'Hold', unit: ' ms' },
    { key: 'release', label: 'Release', unit: ' ms' },
    { key: 'bass', label: 'Bass level', unit: ' dB' },
    { key: 'kick', label: 'Kick level', unit: ' dB' }
  ];
  var NS = 'http://www.w3.org/2000/svg';

  function controls(el, state, ctx) {
    var d = el.ownerDocument || document;
    function mk(tag, attrs, text) { var n = d.createElement(tag); Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); }); if (text !== undefined) n.textContent = text; return n; }
    function sv(tag, attrs, text) { var n = d.createElementNS(NS, tag); Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); }); if (text !== undefined) n.textContent = text; return n; }
    el.textContent = '';
    var b = state.brief;
    var wrap = mk('div', { 'class': 'sidechain-lab', style: 'max-width:100%;min-width:0;overflow-wrap:anywhere' });
    wrap.appendChild(mk('p', { style: 'margin:0 0 .5rem' }, 'Symptom: ' + SYMPTOM_TEXT[b.symptom] + ' The kick lands every ' + b.intervalMs + ' ms at ' + b.bpm + ' BPM. This is a timed gain-envelope model scored by arithmetic, not a compressor plugin and not rendered audio.'));
    wrap.appendChild(curveSvg(state));

    var fs = mk('fieldset', { style: 'min-width:0;max-width:100%;box-sizing:border-box;margin:.4rem 0' });
    fs.appendChild(mk('legend', {}, 'Kick-keyed gain envelope (scored)'));
    function row(id, label, min, max, step, value, unit, onChange) {
      var r = mk('div', { style: 'display:flex;flex-wrap:wrap;align-items:center;gap:.25rem .5rem;margin:.25rem 0;max-width:100%;min-width:0' });
      r.appendChild(mk('label', { 'for': id, style: 'flex:1 1 100%;min-width:0' }, label + ': ' + value + unit));
      var rng = mk('input', { type: 'range', id: id, min: String(min), max: String(max), step: String(step), 'aria-label': label, style: 'flex:1 1 8rem;min-width:0;max-width:100%' });
      var num = mk('input', { type: 'number', id: id + '-n', min: String(min), max: String(max), step: String(step), 'aria-label': label + ' (number)', style: 'flex:0 1 5.5rem;min-width:0;box-sizing:border-box' });
      rng.value = String(value); num.value = String(value);
      function go(src) { var v = Number(src.value); if (!isFinite(v)) return; v = Math.min(max, Math.max(min, v)); onChange(v); }
      rng.addEventListener('input', function () { go(rng); });
      num.addEventListener('change', function () { go(num); });
      r.appendChild(rng); r.appendChild(num);
      return r;
    }
    var kr = mk('div', { style: 'margin:.25rem 0' });
    kr.appendChild(mk('label', { 'for': 'sc-key' }, 'Detector key input '));
    var sel = mk('select', { id: 'sc-key', style: 'max-width:100%' });
    KEYS.forEach(function (k) { var o = mk('option', { value: k }, k); if (k === state.patch.key) o.setAttribute('selected', 'selected'); sel.appendChild(o); });
    sel.value = state.patch.key;
    sel.addEventListener('change', function () { ctx.dispatch({ type: 'set', key: 'key', value: sel.value }); });
    kr.appendChild(sel); fs.appendChild(kr);
    var bp = mk('input', { type: 'checkbox', id: 'sc-bypass' }); bp.checked = !!state.patch.bypass;
    bp.addEventListener('change', function () { ctx.dispatch({ type: 'set', key: 'bypass', value: bp.checked }); });
    var br = mk('div', {}); br.appendChild(bp); br.appendChild(mk('label', { 'for': 'sc-bypass' }, ' Bypass ducking')); fs.appendChild(br);
    FIELDS.forEach(function (f) {
      var rg = RANGES[f.key];
      fs.appendChild(row('sc-' + f.key, f.label, rg[0], rg[1], rg[2], state.patch[f.key], f.unit, function (v) { ctx.dispatch({ type: 'set', key: f.key, value: v }); }));
    });
    wrap.appendChild(fs);

    var ms = mk('fieldset', { style: 'min-width:0;max-width:100%;box-sizing:border-box;margin:.4rem 0' });
    ms.appendChild(mk('legend', {}, 'Monitoring (not scored)'));
    var cb = mk('input', { type: 'checkbox', id: 'sc-mute' }); cb.checked = !!state.monitor.masterMute;
    cb.addEventListener('change', function () { ctx.dispatch({ type: 'set', key: 'masterMute', value: cb.checked }); });
    var mr = mk('div', {}); mr.appendChild(cb); mr.appendChild(mk('label', { 'for': 'sc-mute' }, ' Master mute (listening only; does not change the measurement)'));
    ms.appendChild(mr);
    ms.appendChild(row('sc-monitorTrim', 'Monitor trim (listening only)', -40, 0, 1, state.monitor.monitorTrim, ' dB', function (v) { ctx.dispatch({ type: 'set', key: 'monitorTrim', value: v }); }));
    wrap.appendChild(ms);
    el.appendChild(wrap);

    function curveSvg(st) {
      var br2 = st.brief, m = measure(st), W = 320, H = 150, L = 34, R = 6, T = 8, B = 22, I = br2.intervalMs, MAXDB = 24;
      function X(t) { return L + (W - L - R) * t / I; }
      function Y(db) { return T + (H - T - B) * Math.min(MAXDB, Math.max(0, db)) / MAXDB; }
      var svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', role: 'img', 'aria-label': 'Sub gain reduction over one kick interval. Top is no reduction. Green box: depth target under the kick. Blue box: must be back to full level before the next kick.', style: 'display:block;max-width:100%;height:auto', focusable: 'false' });
      svg.appendChild(sv('title', {}, 'Gain reduction (dB) over one kick interval (ms)'));
      svg.appendChild(sv('desc', {}, 'Average reduction under the kick ' + r1(m.duck) + ' dB; before the next kick ' + r1(m.recover) + ' dB; next kick at ' + I + ' ms.'));
      svg.appendChild(sv('rect', { x: X(br2.duckWindowMs[0]), y: Y(br2.duckBandDb[0]), width: X(br2.duckWindowMs[1]) - X(br2.duckWindowMs[0]), height: Y(br2.duckBandDb[1]) - Y(br2.duckBandDb[0]), fill: 'rgba(40,160,80,.25)', stroke: '#1d7a45' }));
      svg.appendChild(sv('text', { x: X(br2.duckWindowMs[1]) + 3, y: Y(br2.duckBandDb[0]) + 8, 'font-size': '8', fill: 'currentColor' }, 'depth target'));
      svg.appendChild(sv('rect', { x: X(br2.recoverWindowMs[0]), y: T, width: X(br2.recoverWindowMs[1]) - X(br2.recoverWindowMs[0]), height: Y(br2.recoverMaxDb) - T, fill: 'rgba(50,100,200,.2)', stroke: '#2a5bb8', 'stroke-dasharray': '3 2' }));
      svg.appendChild(sv('text', { x: X(br2.recoverWindowMs[0]) - 54, y: T + 9, 'font-size': '8', fill: 'currentColor' }, 'back to full'));
      var pts = [];
      for (var t = 0; t <= I; t += I / 160) pts.push(X(t).toFixed(1) + ',' + Y(grDb(st.patch, t)).toFixed(1));
      svg.appendChild(sv('polyline', { points: pts.join(' '), fill: 'none', stroke: 'currentColor', 'stroke-width': '2' }));
      svg.appendChild(sv('text', { x: L, y: H - 6, 'font-size': '8', fill: 'currentColor' }, 'kick 0 ms'));
      svg.appendChild(sv('text', { x: W - R - 62, y: H - 6, 'font-size': '8', fill: 'currentColor' }, 'next kick ' + I + ' ms'));
      svg.appendChild(sv('text', { x: 2, y: T + 8, 'font-size': '8', fill: 'currentColor' }, '0 dB'));
      svg.appendChild(sv('text', { x: 2, y: Y(MAXDB), 'font-size': '8', fill: 'currentColor' }, '-24'));
      return svg;
    }
  }

  return {
    id: 'sidechain', lessonId: '42', title: 'Score Lab: make space for the kick and sub',
    rubricVersion: 'sidechain-rubric-3.0', passMark: 80,
    weights: WEIGHTS,
    labels: {
      duck: 'Duck the sub under the kick transient by a useful amount',
      recover: 'Bring the sub fully back before the next kick',
      preserve: 'Keep both sources audible, keyed from the kick, with a clean attack'
    },
    evaluation: 'deterministic arithmetic model of a kick-keyed gain-reduction envelope measured in fixed windows (not rendered audio, not a plugin, not human feedback). Master mute and monitor trim are not measured.',
    task: function (f) {
      return 'A kick hits every ' + f.intervalMs + ' ms (' + f.bpm + ' BPM) over a sustained sub. ' + SYMPTOM_TEXT[f.symptom] + ' Shape a kick-keyed gain envelope so the sub dips ' + f.duckBandDb[0] + ' to ' + f.duckBandDb[1] +
        ' dB between ' + f.duckWindowMs[0] + ' and ' + f.duckWindowMs[1] + ' ms after each kick and is back within ' + f.recoverMaxDb + ' dB by ' + f.recoverWindowMs[0] + ' ms, before the next kick. Do not turn the sources down; monitor mute and trim do not count.';
    },
    createFixture: createFixture, createState: createState, edit: edit, score: score, controls: controls,
    measure: measure
  };
});
