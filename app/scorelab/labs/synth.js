(function (root, factory) {
  var def = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = def;
  if (root && root.ScoreLabKit && typeof root.ScoreLabKit.register === 'function') root.ScoreLabKit.register(def);
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';
  // Score Lab: sustained sub envelope (lesson 31). A deterministic arithmetic model of a linear ADSR amplitude
  // envelope is measured against fixture-defined output windows (a sustain band and a rest that the release must
  // clear). Nothing is rendered or played. Master mute and monitor trim are NOT part of the measurement.
  var WEIGHTS = { sustain: 35, release: 35, output: 30 };
  var NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var STEP_MS = 1;
  // seed % 4 picks a symptom/tempo/root variant; seeds >= 4 shift the tempo again so every seed is a distinct transfer task.
  var VARIANTS = [
    { bpm: 90, root: 30, sus: [0.25, 1.25], rest: 2.0, symptom: 'sag', start: { attack: 5, decay: 400, sustain: 0.25, release: 120, noteBeats: 2, level: -10 } },
    { bpm: 120, root: 33, sus: [0.25, 1.5], rest: 2.25, symptom: 'overlap', start: { attack: 5, decay: 30, sustain: 0.9, release: 900, noteBeats: 2, level: -4 } },
    { bpm: 75, root: 28, sus: [0.25, 1.25], rest: 2.0, symptom: 'both', start: { attack: 10, decay: 600, sustain: 0.2, release: 1200, noteBeats: 2, level: -10 } },
    { bpm: 105, root: 35, sus: [0.25, 1.0], rest: 1.75, symptom: 'sag', start: { attack: 5, decay: 300, sustain: 0.3, release: 300, noteBeats: 1.75, level: -11 } }
  ];
  var SYMPTOM_TEXT = {
    sag: 'The level sags soon after the attack, so the held sub does not stay steady.',
    overlap: 'The release rings on into the rest and muddies the next note.',
    both: 'The level sags while the note is held and the release then runs on into the rest.'
  };
  var RANGES = {
    note: [12, 60, 1], wave: null, level: [-36, 0, 0.5], attack: [1, 500, 1], decay: [1, 2000, 1], sustain: [0, 1, 0.01],
    release: [1, 2000, 1], noteBeats: [0.25, 4, 0.25], monitorTrim: [-40, 0, 1], masterMute: null
  };
  var WAVES = ['sine', 'triangle', 'sawtooth', 'square'];

  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return ('00000000' + h.toString(16)).slice(-8); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function r1(x) { return Math.round(x * 10) / 10; }
  function noteName(m) { return NAMES[((m % 12) + 12) % 12] + Math.floor(m / 12); }
  function fin(x) { return typeof x === 'number' && isFinite(x); }

  function createFixture(seed) {
    seed = Math.max(0, seed | 0);
    var v = VARIANTS[seed % 4];
    var bpm = v.bpm + 3 * Math.floor(seed / 4);
    var beat = 60000 / bpm;
    var f = {
      id: 'synth', seed: seed, bpm: bpm, beatMs: Math.round(beat * 10) / 10, rootMidi: v.root, rootName: noteName(v.root),
      rootRange: [24, 48], symptom: v.symptom,
      sustainBeats: v.sus.slice(), sustainWindowMs: [Math.round(v.sus[0] * beat), Math.round(v.sus[1] * beat)],
      sustainBandDb: [-12, -6], maxRippleDb: 2, restFromBeats: v.rest, restFromMs: Math.round(v.rest * beat),
      restFloorDb: -60, minReleaseMs: 10, peakMaxDb: -3, cleanWaves: ['sine', 'triangle'],
      tolDb: 0.5, tolMs: 10,
      start: clone(v.start)
    };
    f.tolerances = 'Sustain level ' + f.sustainBandDb[0] + ' to ' + f.sustainBandDb[1] + ' dBFS (+/-' + f.tolDb + ' dB) with at most ' + f.maxRippleDb +
      ' dB of movement across ' + f.sustainWindowMs[0] + '-' + f.sustainWindowMs[1] + ' ms; output below ' + f.restFloorDb + ' dBFS by ' + f.restFromMs +
      ' ms (+/-' + f.tolMs + ' ms); release at least ' + f.minReleaseMs + ' ms; peak at or below ' + f.peakMaxDb + ' dBFS; note ' + f.rootName + ' in any octave from ' + noteName(24) + ' to ' + noteName(48) + '.';
    f.hash = hash(JSON.stringify(f));
    f.sig = 'synth:' + seed + ':' + f.hash;
    return f;
  }

  function createState(fixture) {
    var s = fixture.start;
    return {
      revision: 0,
      brief: {
        bpm: fixture.bpm, beatMs: fixture.beatMs, rootMidi: fixture.rootMidi, rootRange: fixture.rootRange.slice(),
        sustainWindowMs: fixture.sustainWindowMs.slice(), sustainBandDb: fixture.sustainBandDb.slice(), maxRippleDb: fixture.maxRippleDb,
        restFromMs: fixture.restFromMs, restFloorDb: fixture.restFloorDb, minReleaseMs: fixture.minReleaseMs, peakMaxDb: fixture.peakMaxDb,
        cleanWaves: fixture.cleanWaves.slice(), tolDb: fixture.tolDb, tolMs: fixture.tolMs, symptom: fixture.symptom
      },
      patch: { note: fixture.rootMidi, wave: 'sawtooth', level: s.level, attack: s.attack, decay: s.decay, sustain: s.sustain, release: s.release, noteBeats: s.noteBeats },
      monitor: { masterMute: false, monitorTrim: 0 }
    };
  }

  function edit(state, a) {
    if (!state || !state.patch || !state.monitor) throw new Error('invalid state');
    if (!a || typeof a !== 'object') throw new Error('invalid action');
    var s = clone(state);
    if (a.type !== 'set') throw new Error('unknown action ' + a.type);
    var key = a.key, v = a.value;
    if (key === 'wave') {
      if (WAVES.indexOf(v) < 0) throw new Error('unknown waveform');
      s.patch.wave = v;
    } else if (key === 'masterMute') {
      if (typeof v !== 'boolean') throw new Error('masterMute must be true or false');
      s.monitor.masterMute = v;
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
    if (!fin(b.bpm) || !fin(b.restFromMs) || !Array.isArray(b.sustainWindowMs) || b.sustainWindowMs.length !== 2) return false;
    var keys = ['note', 'level', 'attack', 'decay', 'sustain', 'release', 'noteBeats'];
    for (var i = 0; i < keys.length; i++) if (!fin(p[keys[i]])) return false;
    return WAVES.indexOf(p.wave) >= 0 && p.attack > 0 && p.decay > 0 && p.release > 0 && p.noteBeats > 0;
  }

  // Linear ADSR amplitude (0..1, before output level) at t ms after note-on. Note-off at gate ms.
  function amp(p, gate, t) {
    var A = p.attack, D = p.decay, S = p.sustain;
    function held(x) { return x < A ? x / A : x < A + D ? 1 + (S - 1) * (x - A) / D : S; }
    if (t < 0) return 0;
    if (t <= gate) return held(t);
    var L0 = held(gate), k = (t - gate) / p.release;
    return k >= 1 ? 0 : L0 * (1 - k);
  }
  function dbOf(p, gate, t) { var a = amp(p, gate, t) * Math.pow(10, p.level / 20); return a < 1e-6 ? -120 : 20 * Math.log10(a); }

  // Pure measurement used by score() and by the SVG view. Only the patch counts; monitor settings are ignored.
  function measure(state) {
    var b = state.brief, p = state.patch, gate = p.noteBeats * b.beatMs;
    var end = Math.max(gate + p.release, b.restFromMs) + 1, t, d;
    var s0 = b.sustainWindowMs[0], s1 = b.sustainWindowMs[1], sum = 0, n = 0, lo = Infinity, hi = -Infinity;
    for (t = s0; t <= s1; t += STEP_MS) { d = dbOf(p, gate, t); sum += d; n++; if (d < lo) lo = d; if (d > hi) hi = d; }
    var peak = -120;
    for (t = 0; t <= end; t += STEP_MS) { d = dbOf(p, gate, t); if (d > peak) peak = d; }
    // when does the tail finally fall below the rest floor (and stay there)?
    var clear = 0;
    for (t = end; t >= gate; t -= STEP_MS) { if (dbOf(p, gate, t) > b.restFloorDb) { clear = t + STEP_MS; break; } }
    if (peak <= b.restFloorDb) clear = 0;
    return { gate: gate, sustainMean: sum / n, sustainMin: lo, sustainMax: hi, ripple: hi - lo, peak: peak, clearMs: clear, end: end };
  }

  function obj(id, pts, observed, expected, code, fb) {
    return { id: id, points: Math.max(0, Math.min(WEIGHTS[id], Math.round(pts))), max: WEIGHTS[id], observed: observed, expected: expected, feedbackCode: code, feedback: fb };
  }

  function score(state) {
    if (!valid(state)) return { status: 'unscorable', reason: 'The synth settings are missing or damaged, so the envelope cannot be measured. Reset the lab and try again.', objectives: [], criticalFailures: [] };
    var b = state.brief, p = state.patch, m = measure(state), tol = b.tolDb, tms = b.tolMs;
    var band = b.sustainBandDb, win = b.sustainWindowMs;
    var cf = [], notes = [];
    if (state.monitor && (state.monitor.masterMute || state.monitor.monitorTrim)) notes.push('Master mute and monitor trim are only for listening. They are not part of the measured patch, so they cannot fix or break any objective.');

    // 1. Sustain band (level 20 + steadiness 15; see levelPts below)
    var out = m.sustainMean < band[0] - tol ? band[0] - tol - m.sustainMean : m.sustainMean > band[1] + tol ? m.sustainMean - band[1] - tol : 0;
    // Rubric (T-06): level earns 20 points in band, falling linearly to 0 at 1 dB beyond the band (out is measured past the tolerance).
    // Sustain needs 28 of 35 to meet the objective floor, so a held level more than about 0.35 dB past tolerance cannot pass.
    var levelPts = 20 * Math.max(0, 1 - out / 1);
    var steadyPts = m.ripple <= b.maxRippleDb + 0.01 ? 15 : 15 * Math.max(0, 1 - (m.ripple - b.maxRippleDb) / 10);
    var sfb = [], scode = 'SUSTAIN_OK';
    if (m.gate < win[1]) { sfb.push('The note ends at ' + Math.round(m.gate) + ' ms, before the sustain window finishes at ' + win[1] + ' ms, so the release starts inside it. Make the note longer.'); scode = 'SUSTAIN_NOTE_SHORT'; }
    if (out > 0 && m.sustainMean < band[0] - tol) { sfb.push('The held level averages ' + r1(m.sustainMean) + ' dBFS, which is ' + r1(out) + ' dB too quiet. Raise the sustain or the output level so it sits between ' + band[0] + ' and ' + band[1] + ' dBFS.'); if (scode === 'SUSTAIN_OK') scode = 'SUSTAIN_LOW'; }
    else if (out > 0) { sfb.push('The held level averages ' + r1(m.sustainMean) + ' dBFS, which is ' + r1(out) + ' dB too loud. Lower the sustain or the output level so it sits between ' + band[0] + ' and ' + band[1] + ' dBFS.'); if (scode === 'SUSTAIN_OK') scode = 'SUSTAIN_HIGH'; }
    if (steadyPts < 15) { sfb.push('The level moves by ' + r1(m.ripple) + ' dB while the note is held (allowed ' + b.maxRippleDb + ' dB). ' + (p.sustain < 0.7 && p.decay > 1 ? 'Raise the sustain level or shorten the decay so the level stops falling after the attack.' : 'Shorten the decay or bring the sustain closer to the peak so the held level stays flat.')); if (scode === 'SUSTAIN_OK') scode = 'SUSTAIN_UNSTEADY'; }
    if (!sfb.length) sfb.push('The held level is steady at about ' + r1(m.sustainMean) + ' dBFS, inside the ' + band[0] + ' to ' + band[1] + ' dBFS band.');
    // A note that ends before the sustain window finishes never holds the level through the window, so it cannot earn full
    // sustain credit (review A8-R3 N-sweep: a note shortened to 0.5 beats passed at exactly the floor). Capped below the 80% floor.
    var sustainPts = m.gate < win[1] ? Math.min(levelPts + steadyPts, 0.75 * WEIGHTS.sustain) : levelPts + steadyPts;
    var o1 = obj('sustain', sustainPts, { meanDb: r1(m.sustainMean), rippleDb: r1(m.ripple), noteEndsMs: Math.round(m.gate) }, 'mean ' + band[0] + ' to ' + band[1] + ' dBFS, movement <= ' + b.maxRippleDb + ' dB over ' + win[0] + '-' + win[1] + ' ms', scode, sfb.join(' '));

    // 2. Release clears the rest (clearing 25 + clean note-off 10)
    var over = m.clearMs - b.restFromMs - tms, relPts = 25, rfb = [], rcode = 'RELEASE_OK';
    if (m.gate > b.restFromMs) { relPts = 0; rcode = 'RELEASE_NOTE_INTO_REST'; rfb.push('The note itself runs to ' + Math.round(m.gate) + ' ms, past the start of the rest at ' + b.restFromMs + ' ms. Shorten the note length.'); }
    else if (over > 0) { relPts = 25 * Math.max(0, 1 - over / 300); rcode = 'RELEASE_OVERLAP'; rfb.push('The tail is still audible until about ' + Math.round(m.clearMs) + ' ms and the rest starts at ' + b.restFromMs + ' ms, so it overlaps by ' + Math.round(over + tms) + ' ms. Shorten the release or end the note a little earlier.'); }
    var abrupt = p.release < b.minReleaseMs;
    if (abrupt) { rfb.push('A release of ' + p.release + ' ms switches the note off almost instantly and can click. Use at least ' + b.minReleaseMs + ' ms.'); if (rcode === 'RELEASE_OK') rcode = 'RELEASE_ABRUPT'; }
    if (!rfb.length) rfb.push('The note ends at ' + Math.round(m.gate) + ' ms and the tail is below ' + b.restFloorDb + ' dBFS by about ' + Math.round(m.clearMs) + ' ms, clear of the rest at ' + b.restFromMs + ' ms.');
    var o2 = obj('release', relPts + (abrupt ? 0 : 10), { noteEndsMs: Math.round(m.gate), releaseMs: p.release, silentByMs: Math.round(m.clearMs) }, 'silent (below ' + b.restFloorDb + ' dBFS) by ' + b.restFromMs + ' ms (+/-' + tms + ' ms), release >= ' + b.minReleaseMs + ' ms', rcode, rfb.join(' '));

    // 3. Valid note/root and measurable output (root 12 + clean waveform 6 + peak margin 12)
    var pc = ((p.note - b.rootMidi) % 12 + 12) % 12, inRange = p.note >= b.rootRange[0] && p.note <= b.rootRange[1];
    var rootPts = 12, ofb = [], ocode = 'OUTPUT_OK';
    if (pc !== 0) {
      rootPts = 0; ocode = 'OUTPUT_WRONG_NOTE';
      var semis = pc <= 6 ? pc : pc - 12;
      var wrongFb = 'The note is ' + noteName(p.note) + ', which is ' + Math.abs(semis) + ' semitone' + (Math.abs(semis) === 1 ? '' : 's') + ' ' + (semis > 0 ? 'too high' : 'too low') + ' for the root ' + noteName(b.rootMidi).replace(/\d+$/, '') + '. Move it ' + (semis > 0 ? 'down' : 'up') + '.';
      ofb.push(wrongFb);
      // A wrong pitch class is not a partial mark: the brief asks for the root, so it cannot pass.
      cf.push({ code: 'OUTPUT_WRONG_NOTE', feedback: wrongFb });
    } else if (!inRange) {
      rootPts = 6; ocode = 'OUTPUT_OCTAVE';
      ofb.push('The pitch class is right but ' + noteName(p.note) + ' is outside the sub range ' + noteName(b.rootRange[0]) + ' to ' + noteName(b.rootRange[1]) + '. Move it ' + (p.note > b.rootRange[1] ? 'down' : 'up') + ' by octaves.');
    }
    var cleanOk = b.cleanWaves.indexOf(p.wave) >= 0, wavePts = cleanOk ? 6 : 0;
    if (!cleanOk) { ofb.push('A ' + p.wave + ' wave adds upper harmonics that do not belong in a clean sub. Choose sine or triangle.'); if (ocode === 'OUTPUT_OK') ocode = 'OUTPUT_HARSH_WAVE'; }
    var peakOver = m.peak - b.peakMaxDb - tol, peakPts = 12;
    if (m.peak < -30) { peakPts = 0; ofb.push('The output peaks at only ' + r1(m.peak) + ' dBFS, which is practically silent. Raise the output level.'); if (ocode === 'OUTPUT_OK') ocode = 'OUTPUT_SILENT'; }
    else if (peakOver > 0) { peakPts = 12 * Math.max(0, 1 - peakOver / 6); ofb.push('The peak reaches ' + r1(m.peak) + ' dBFS, which is ' + r1(peakOver) + ' dB over the ' + b.peakMaxDb + ' dBFS limit. Lower the output level.'); if (ocode === 'OUTPUT_OK') ocode = 'OUTPUT_HOT'; }
    if (!ofb.length) ofb.push('Right note (' + noteName(p.note) + '), clean ' + p.wave + ' wave, and the peak of ' + r1(m.peak) + ' dBFS leaves headroom.');
    var o3 = obj('output', rootPts + wavePts + peakPts, { note: noteName(p.note), wave: p.wave, peakDb: r1(m.peak) }, 'note ' + noteName(b.rootMidi).replace(/\d+$/, '') + ' between ' + noteName(b.rootRange[0]) + ' and ' + noteName(b.rootRange[1]) + ', sine or triangle, peak <= ' + b.peakMaxDb + ' dBFS and audible', ocode, ofb.join(' '));

    return { objectives: [o1, o2, o3], criticalFailures: cf, notes: notes };
  }

  // ---- DOM ----
  var FIELDS = [
    { key: 'note', label: 'Note (MIDI number)', unit: '' },
    { key: 'level', label: 'Output level', unit: ' dB' },
    { key: 'attack', label: 'Attack', unit: ' ms' },
    { key: 'decay', label: 'Decay', unit: ' ms' },
    { key: 'sustain', label: 'Sustain level (0 to 1)', unit: '' },
    { key: 'release', label: 'Release', unit: ' ms' },
    { key: 'noteBeats', label: 'Note length', unit: ' beats' }
  ];
  var NS = 'http://www.w3.org/2000/svg';

  function controls(el, state, ctx) {
    var d = el.ownerDocument || document;
    function mk(tag, attrs, text) { var n = d.createElement(tag); Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); }); if (text !== undefined) n.textContent = text; return n; }
    function sv(tag, attrs, text) { var n = d.createElementNS(NS, tag); Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); }); if (text !== undefined) n.textContent = text; return n; }
    el.textContent = '';
    var wrap = mk('div', { 'class': 'synth-lab', style: 'max-width:100%;min-width:0;overflow-wrap:anywhere' });
    var b = state.brief;
    wrap.appendChild(mk('p', { style: 'margin:0 0 .5rem' }, 'Symptom: ' + SYMPTOM_TEXT[b.symptom] + ' Play the root ' + noteName(b.rootMidi).replace(/\d+$/, '') + ' at ' + b.bpm + ' BPM (one beat is ' + Math.round(b.beatMs) + ' ms). Settings are scored by arithmetic on the envelope curve, not by rendering audio.'));
    wrap.appendChild(envelopeSvg(state));

    var fs = mk('fieldset', { style: 'min-width:0;max-width:100%;box-sizing:border-box;margin:.4rem 0' });
    fs.appendChild(mk('legend', {}, 'Sub patch (scored)'));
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
    FIELDS.forEach(function (f) {
      var rg = RANGES[f.key];
      fs.appendChild(row('synth-' + f.key, f.label, rg[0], rg[1], rg[2], state.patch[f.key], f.unit, function (v) { ctx.dispatch({ type: 'set', key: f.key, value: v }); }));
    });
    var wr = mk('div', { style: 'margin:.25rem 0' });
    wr.appendChild(mk('label', { 'for': 'synth-wave' }, 'Oscillator waveform '));
    var sel = mk('select', { id: 'synth-wave', style: 'max-width:100%' });
    WAVES.forEach(function (w) { var o = mk('option', { value: w }, w); if (w === state.patch.wave) o.setAttribute('selected', 'selected'); sel.appendChild(o); });
    sel.value = state.patch.wave;
    sel.addEventListener('change', function () { ctx.dispatch({ type: 'set', key: 'wave', value: sel.value }); });
    wr.appendChild(sel); fs.appendChild(wr);
    wrap.appendChild(fs);

    var ms = mk('fieldset', { style: 'min-width:0;max-width:100%;box-sizing:border-box;margin:.4rem 0' });
    ms.appendChild(mk('legend', {}, 'Monitoring (not scored)'));
    var cb = mk('input', { type: 'checkbox', id: 'synth-mute' }); cb.checked = !!state.monitor.masterMute;
    cb.addEventListener('change', function () { ctx.dispatch({ type: 'set', key: 'masterMute', value: cb.checked }); });
    var mr = mk('div', {}); mr.appendChild(cb); mr.appendChild(mk('label', { 'for': 'synth-mute' }, ' Master mute (listening only; does not change the measurement)'));
    ms.appendChild(mr);
    ms.appendChild(row('synth-monitorTrim', 'Monitor trim (listening only)', -40, 0, 1, state.monitor.monitorTrim, ' dB', function (v) { ctx.dispatch({ type: 'set', key: 'monitorTrim', value: v }); }));
    wrap.appendChild(ms);
    el.appendChild(wrap);

    function envelopeSvg(st) {
      var br = st.brief, m = measure(st), W = 320, H = 150, L = 34, R = 6, T = 8, B = 22;
      var tEnd = Math.max(br.restFromMs * 1.3, m.gate + st.patch.release + 50);
      function X(t) { return L + (W - L - R) * Math.min(t, tEnd) / tEnd; }
      function Y(db) { return T + (H - T - B) * (0 - Math.max(-60, Math.min(0, db))) / 60; }
      var svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', role: 'img', 'aria-label': 'Envelope level over time. Green band: sustain window and level band. Red band: the rest, which must be silent.', style: 'display:block;max-width:100%;height:auto', focusable: 'false' });
      svg.appendChild(sv('title', {}, 'Output level (dBFS) over time (ms)'));
      svg.appendChild(sv('desc', {}, 'Held level averages ' + r1(m.sustainMean) + ' dBFS; tail silent by ' + Math.round(m.clearMs) + ' ms; rest starts at ' + br.restFromMs + ' ms.'));
      svg.appendChild(sv('rect', { x: X(br.sustainWindowMs[0]), y: Y(br.sustainBandDb[1]), width: X(br.sustainWindowMs[1]) - X(br.sustainWindowMs[0]), height: Y(br.sustainBandDb[0]) - Y(br.sustainBandDb[1]), fill: 'rgba(40,160,80,.25)', stroke: '#1d7a45' }));
      svg.appendChild(sv('text', { x: X(br.sustainWindowMs[0]) + 2, y: Y(br.sustainBandDb[1]) - 2, 'font-size': '8', fill: 'currentColor' }, 'sustain band'));
      svg.appendChild(sv('rect', { x: X(br.restFromMs), y: T, width: Math.max(0, X(tEnd) - X(br.restFromMs)), height: H - T - B, fill: 'rgba(200,60,60,.15)', stroke: '#b33' , 'stroke-dasharray': '3 2' }));
      svg.appendChild(sv('text', { x: X(br.restFromMs) + 2, y: T + 9, 'font-size': '8', fill: 'currentColor' }, 'rest: silent'));
      var pts = [];
      for (var t = 0; t <= tEnd; t += tEnd / 160) pts.push(X(t).toFixed(1) + ',' + Y(dbOf(st.patch, m.gate, t)).toFixed(1));
      svg.appendChild(sv('polyline', { points: pts.join(' '), fill: 'none', stroke: 'currentColor', 'stroke-width': '2' }));
      svg.appendChild(sv('line', { x1: X(m.gate), x2: X(m.gate), y1: T, y2: H - B, stroke: 'currentColor', 'stroke-dasharray': '2 2' }));
      svg.appendChild(sv('text', { x: X(m.gate) + 2, y: H - B - 3, 'font-size': '8', fill: 'currentColor' }, 'note off'));
      svg.appendChild(sv('text', { x: L, y: H - 6, 'font-size': '8', fill: 'currentColor' }, '0 ms'));
      svg.appendChild(sv('text', { x: W - R - 40, y: H - 6, 'font-size': '8', fill: 'currentColor' }, Math.round(tEnd) + ' ms'));
      svg.appendChild(sv('text', { x: 2, y: Y(0) + 8, 'font-size': '8', fill: 'currentColor' }, '0 dB'));
      svg.appendChild(sv('text', { x: 2, y: Y(-60), 'font-size': '8', fill: 'currentColor' }, '-60'));
      return svg;
    }
  }

  return {
    id: 'synth', lessonId: '31', title: 'Score Lab: build a sustained sub envelope',
    rubricVersion: 'synth-rubric-3.0', passMark: 80,
    weights: WEIGHTS,
    labels: {
      sustain: 'Hold the sub at a steady level while the note is held',
      release: 'Let the release finish before the rest, without a click',
      output: 'Play the right note with a clean waveform and healthy peak level'
    },
    evaluation: 'deterministic arithmetic model of your ADSR envelope, note length and output level against measured windows (not rendered audio, not human feedback). Master mute and monitor trim are not measured.',
    task: function (f) {
      return 'Build a monophonic sub bass on ' + f.rootName.replace(/\d+$/, '') + ' (any octave from ' + noteName(f.rootRange[0]) + ' to ' + noteName(f.rootRange[1]) + ') at ' + f.bpm + ' BPM. ' + SYMPTOM_TEXT[f.symptom] +
        ' Hold the level between ' + f.sustainBandDb[0] + ' and ' + f.sustainBandDb[1] + ' dBFS from ' + f.sustainWindowMs[0] + ' to ' + f.sustainWindowMs[1] + ' ms, and have the tail silent by ' + f.restFromMs + ' ms, where the rest begins. Use the envelope controls; the monitor mute and trim do not count.';
    },
    createFixture: createFixture, createState: createState, edit: edit, score: score, controls: controls,
    measure: measure
  };
});
