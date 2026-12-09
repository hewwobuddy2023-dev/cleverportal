'use strict';
/*
 * EarCheck (A5.15): technical-diagnostic ear-check items for the Producer Academy. Dependency-free UMD.
 * Synthesized tones only. No music, genre, or authenticity claims. Labels describe the stimulus structure.
 *
 * MOUNT API
 *   EarCheck.mount(el, {
 *     items?,      // optional item array (validated by EarCheck.validateItems). Default: generated from seed.
 *     seed?,       // integer, default 1. Same seed + count => identical items and identical signature.
 *     count?,      // number of generated items, default 8 (1..200).
 *     audio?,      // AcademyAudio controller from AcademyAudio.create(...). Omitted/null => text-transcript mode only.
 *     assetId?,    // synthetic-diagnostic asset id on the controller. Default: first synthetic entry in audio.manifest.
 *     onEvidence?, // function(evidenceInput) called once per answered item. evidenceInput is a plain object
 *                  // shaped for AcademyState.makeEvidence(...) (see evidenceFor below). Throwing shows a notice.
 *     storage?,    // Storage-like { getItem(key), setItem(key, value) }. Persists calibration + answered items.
 *     lessonId?, objectiveId?, // copied into evidence (defaults: null, 'ear-check')
 *     now?,        // () => ms, default Date.now
 *     timer?       // { setTimeout, clearTimeout } injection (tests); default globals
 *   }) -> { destroy(), state(), items }
 *
 * GESTURE GATE: no tone is created without a trusted click/keydown on a control in this widget. Every
 *   play path calls AcademyAudio.gesture(event) with the real DOM event; the controller refuses untrusted events.
 *   Nothing plays on mount, on slider change, or on item change.
 *
 * CALIBRATION: "Play reference" plays a 440 Hz diagnostic tone. The learner sets a level slider (0..100%
 *   of the device ceiling, see AcademyAudio.gainCeiling). The chosen gain is frac * ceiling, so it can never
 *   exceed the ceiling. Items are unavailable until a level is confirmed, unless text mode is chosen.
 *
 * EVIDENCE: after each answer, onEvidence receives:
 *   audio mode:  method 'ear',          outcome { pass: correct, competence: true,  correct, score, total, itemId, type, mode:'audio', plays }
 *   text mode:   method 'ear-fallback', outcome { pass: false,   competence: false, correct, score, total, itemId, type, mode:'text',  plays }
 *   Text mode (no audio, or the learner chose the transcript) is NOT evidence of ear competence. Reading a
 *   transcript never produces a pass, and the flag competence:false is always present on those attempts.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../audio/audio.js'));
  else root.EarCheck = factory(root.AcademyAudio || null);
})(typeof self !== 'undefined' ? self : this, function (AA) {
  var STORE_KEY = 'producer-academy-earcheck-v1';
  var TYPES = ['interval', 'direction', 'band', 'level-match'];
  var TYPE_LABEL = {
    'interval': 'Interval (semitone count)',
    'direction': 'Direction (up or down)',
    'band': 'Frequency band',
    'level-match': 'Level match (comparison trim)'
  };
  var INTERVAL_STEPS = [1, 3, 5, 7, 12];
  var DIRECTION_STEPS = [3, 5, 7, 12];
  var BANDS = [
    { hz: 100, label: 'About 100 Hz' },
    { hz: 250, label: 'About 250 Hz' },
    { hz: 600, label: 'About 600 Hz' },
    { hz: 1500, label: 'About 1.5 kHz' }
  ];
  var LEVEL_OFFSETS = [-6, -3, 3, 6];
  var TRIM_MIN = -6, TRIM_MAX = 6, LEVEL_TOL_DB = 1.5;
  var BASE_HZ_INTERVAL = 220, BASE_HZ_DIR = 330, REF_HZ = 440;
  var TONE_MS = 600, GAP_MS = 250, CAL_MS = 1200;
  var REF_NOMINAL_FRACTION = 0.25; // headroom: +6 dB offset and +6 dB trim stay under the ceiling
  var GAIN_MAX = 0.5;

  function seg(freq, gain, startMs, durMs) { return { freq: freq, gain: gain, startMs: startMs, durMs: durMs }; }

  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function pick(r, arr) { return arr[Math.floor(r() * arr.length)]; }
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h.toString(16);
  }
  function round1(x) { return Math.round(x * 10) / 10; }
  function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
  function clampInt(v, lo, hi, dflt) {
    var n = Math.floor(Number(v));
    if (!isFinite(n)) return dflt;
    return Math.max(lo, Math.min(hi, n));
  }
  function clampTrim(t) {
    var n = Number(t);
    if (!isFinite(n)) return 0;
    return Math.max(TRIM_MIN, Math.min(TRIM_MAX, n));
  }
  function ceilingOf(entry) {
    if (AA && typeof AA.gainCeiling === 'function') return AA.gainCeiling(entry);
    return Math.min(GAIN_MAX, Math.pow(10, entry.loudnessCeilingDb / 20));
  }

  /* ---- item generation (deterministic) ---- */
  function makeItem(type, id, r) {
    if (type === 'interval') {
      var n = pick(r, INTERVAL_STEPS);
      return {
        id: id, type: type, version: 'ec-v1',
        prompt: 'Tone 2 follows tone 1. How many semitones apart is it, above tone 1?',
        stimulus: { baseHz: BASE_HZ_INTERVAL, semitones: n },
        choices: INTERVAL_STEPS.map(function (s) { return { value: String(s), label: s + (s === 1 ? ' semitone' : ' semitones') }; }),
        answer: String(n)
      };
    }
    if (type === 'direction') {
      var dir = r() < 0.5 ? 'up' : 'down';
      var k = pick(r, DIRECTION_STEPS);
      return {
        id: id, type: type, version: 'ec-v1',
        prompt: 'Is tone 2 higher or lower than tone 1?',
        stimulus: { baseHz: BASE_HZ_DIR, semitones: k, dir: dir },
        choices: [{ value: 'up', label: 'Higher (up)' }, { value: 'down', label: 'Lower (down)' }],
        answer: dir
      };
    }
    if (type === 'band') {
      var b = Math.floor(r() * BANDS.length);
      return {
        id: id, type: type, version: 'ec-v1',
        prompt: 'Which frequency band is the single tone in?',
        stimulus: { hz: BANDS[b].hz },
        choices: BANDS.map(function (x, i) { return { value: 'band' + i, label: x.label }; }),
        answer: 'band' + b
      };
    }
    var off = pick(r, LEVEL_OFFSETS);
    return {
      id: id, type: 'level-match', version: 'ec-v1',
      prompt: 'Adjust the comparison trim until the comparison tone matches the reference loudness.',
      stimulus: { baseHz: REF_HZ, offsetDb: off },
      choices: null,
      answer: null
    };
  }

  function generateItems(opts) {
    opts = opts || {};
    var seed = clampInt(opts.seed, 0, 2147483647, 1);
    var count = clampInt(opts.count, 1, 200, 8);
    var r = rng(seed), out = [];
    for (var i = 0; i < count; i++) {
      var type = TYPES[Math.floor(r() * TYPES.length)];
      out.push(makeItem(type, 'ec-' + seed + '-' + (i + 1), r));
    }
    return out;
  }

  function itemsSignature(items) {
    return hash(JSON.stringify(items.map(function (it) {
      return [it.id, it.type, it.version, it.stimulus, it.answer];
    })));
  }

  function validateItems(items) {
    var errors = [];
    if (!Array.isArray(items) || items.length === 0) return { ok: false, errors: ['items must be a non-empty array'] };
    var seen = {};
    items.forEach(function (it, i) {
      var at = 'item ' + i;
      if (!isObj(it) || typeof it.id !== 'string' || !it.id) { errors.push(at + ': id required'); return; }
      at = 'item ' + it.id;
      if (seen[it.id]) errors.push(at + ': duplicate id');
      seen[it.id] = true;
      if (TYPES.indexOf(it.type) < 0) { errors.push(at + ': type must be one of ' + TYPES.join(', ')); return; }
      if (!isObj(it.stimulus)) { errors.push(at + ': stimulus required'); return; }
      var s = it.stimulus;
      if (it.type === 'level-match') {
        if (typeof s.offsetDb !== 'number' || !isFinite(s.offsetDb) || Math.abs(s.offsetDb) > 6) errors.push(at + ': offsetDb must be within +/-6');
        return;
      }
      if (!Array.isArray(it.choices) || !it.choices.length) { errors.push(at + ': choices required'); return; }
      if (it.choices.map(function (c) { return c.value; }).indexOf(it.answer) < 0) errors.push(at + ': answer not among choices');
      if (it.type === 'band' && (typeof s.hz !== 'number' || s.hz < 20 || s.hz > 2000)) errors.push(at + ': hz must be 20..2000');
      if (it.type !== 'band' && (typeof s.baseHz !== 'number' || s.baseHz < 20 || s.baseHz > 2000)) errors.push(at + ': baseHz must be 20..2000');
    });
    return { ok: errors.length === 0, errors: errors };
  }

  /* ---- pure stimulus planning, scoring, transcript ---- */
  // calGain: linear gain already capped by the caller (frac * ceiling). Returns [{freq,gain,startMs,durMs}].
  function planStimulus(item, calGain, trimDb) {
    var s = item.stimulus, g = calGain;
    if (item.type === 'interval') {
      return [seg(s.baseHz, g, 0, TONE_MS), seg(s.baseHz * Math.pow(2, s.semitones / 12), g, TONE_MS + GAP_MS, TONE_MS)];
    }
    if (item.type === 'direction') {
      var sign = s.dir === 'up' ? 1 : -1;
      return [seg(s.baseHz, g, 0, TONE_MS), seg(s.baseHz * Math.pow(2, sign * s.semitones / 12), g, TONE_MS + GAP_MS, TONE_MS)];
    }
    if (item.type === 'band') {
      return [seg(s.hz, g, 0, TONE_MS)];
    }
    var ref = g * REF_NOMINAL_FRACTION;
    var t = clampTrim(trimDb);
    return [seg(REF_HZ, ref, 0, TONE_MS), seg(REF_HZ, ref * Math.pow(10, (s.offsetDb + t) / 20), TONE_MS + GAP_MS, TONE_MS)];
  }

  function scoreItem(item, response) {
    if (item.type === 'level-match') {
      if (response === null || response === undefined || !isFinite(Number(response))) return { correct: false, reason: 'no-response' };
      var t = clampTrim(response);
      var err = item.stimulus.offsetDb + t; // trim that cancels the hidden offset is correct
      return { correct: Math.abs(err) <= LEVEL_TOL_DB, errorDb: round1(err) };
    }
    if (response === null || response === undefined) return { correct: false, reason: 'no-response' };
    return { correct: String(response) === String(item.answer) };
  }

  function transcriptOf(item) {
    var s = item.stimulus;
    if (item.type === 'interval') {
      return 'Tone 1: ' + s.baseHz + ' Hz. Tone 2: ' + round1(s.baseHz * Math.pow(2, s.semitones / 12)) + ' Hz. Played in order, tone 1 then tone 2.';
    }
    if (item.type === 'direction') {
      var f2 = s.baseHz * Math.pow(2, (s.dir === 'up' ? 1 : -1) * s.semitones / 12);
      return 'Tone 1: ' + s.baseHz + ' Hz. Tone 2: ' + round1(f2) + ' Hz. Played in order, tone 1 then tone 2.';
    }
    if (item.type === 'band') return 'One tone at ' + s.hz + ' Hz.';
    return 'Reference tone at ' + REF_HZ + ' Hz. Comparison tone at ' + REF_HZ + ' Hz, ' +
      (s.offsetDb > 0 ? '+' : '') + s.offsetDb + ' dB relative to the reference before your trim. Text cannot show a loudness match.';
  }

  // rec: { mode:'audio'|'text', correct, plays }. ctx: { sig, lessonId, objectiveId, at }
  function evidenceFor(item, rec, ctx) {
    var audio = rec.mode === 'audio';
    var objectiveId = ctx.objectiveId || 'ear-check';
    return {
      source: 'earcheck',
      lessonId: ctx.lessonId || null,
      objectiveId: objectiveId,
      attemptId: 'ec-' + ctx.sig + '-' + item.id,
      method: audio ? 'ear' : 'ear-fallback',
      sigKey: 'ear:' + objectiveId,
      signature: ctx.sig,
      rubricVersion: 'ear-v1',
      itemVersion: item.version || 'ec-v1',
      at: ctx.at,
      outcome: {
        pass: audio && rec.correct === true,
        competence: audio,
        correct: rec.correct === true,
        score: rec.correct === true ? 1 : 0,
        total: 1,
        itemId: item.id,
        type: item.type,
        mode: rec.mode,
        plays: rec.plays | 0
      }
    };
  }

  /* ---- playback: one gesture-gated plan through the AcademyAudio controller ---- */
  function defaultTimer() {
    return {
      setTimeout: function (fn, ms) { return setTimeout(fn, ms); },
      clearTimeout: function (h) { clearTimeout(h); }
    };
  }
  // Returns { ok:true, cancel() } or { ok:false, reason }. The first segment must start at 0 and is played synchronously.
  function runPlan(audio, assetId, plan, event, timer) {
    if (!audio || typeof audio.gesture !== 'function') return { ok: false, reason: 'no-audio-api' };
    if (!plan || !plan.length || plan[0].startMs !== 0) return { ok: false, reason: 'empty-plan' };
    var gate = audio.gesture(event);
    if (!gate || !gate.ok) return { ok: false, reason: (gate && gate.reason) || 'no-user-gesture' };
    var tm = timer || defaultTimer(), timers = [], players = [], cancelled = false;
    function fire(s) {
      if (cancelled) return { ok: false, reason: 'cancelled' };
      var r = audio.play(assetId, { freq: s.freq, gain: s.gain });
      if (!r || !r.ok) return { ok: false, reason: (r && r.reason) || 'play-failed' };
      players.push(r.player);
      timers.push(tm.setTimeout(function () { try { r.player.stop(); } catch (e) {} }, s.durMs));
      return { ok: true };
    }
    var head = fire(plan[0]);
    if (!head.ok) return { ok: false, reason: head.reason };
    for (var i = 1; i < plan.length; i++) {
      (function (s) { timers.push(tm.setTimeout(function () { fire(s); }, s.startMs)); })(plan[i]);
    }
    return {
      ok: true,
      cancel: function () {
        cancelled = true;
        timers.forEach(function (h) { try { tm.clearTimeout(h); } catch (e) {} });
        players.forEach(function (p) { try { p.stop(); } catch (e) {} });
      }
    };
  }

  /* ---- persistence ---- */
  function freshState(sig) { return { v: 1, sig: sig, cal: null, index: 0, results: {} }; }
  function loadState(storage, sig) {
    if (!storage || typeof storage.getItem !== 'function') return freshState(sig);
    try {
      var j = JSON.parse(storage.getItem(STORE_KEY) || 'null');
      if (!isObj(j) || j.v !== 1 || j.sig !== sig || !isObj(j.results)) return freshState(sig);
      var cal = (typeof j.cal === 'number' && isFinite(j.cal) && j.cal >= 0 && j.cal <= 1) ? j.cal : null;
      return { v: 1, sig: sig, cal: cal, index: clampInt(j.index, 0, 1e6, 0), results: j.results };
    } catch (e) { return freshState(sig); }
  }
  function saveState(storage, st) {
    if (!storage || typeof storage.setItem !== 'function') return null;
    try { storage.setItem(STORE_KEY, JSON.stringify(st)); return null; } catch (e) { return 'Progress could not be saved: ' + e.message; }
  }

  /* ---- DOM ---- */
  function h(doc, tag, attrs, kids) {
    var n = doc.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'text') n.textContent = String(v);
      else if (k === 'onclick' && typeof v === 'function') n.addEventListener('click', v);
      else if (k === 'oninput' && typeof v === 'function') n.addEventListener('input', v);
      else if (k === 'onchange' && typeof v === 'function') n.addEventListener('change', v);
      else if (k === 'disabled') { if (v) n.disabled = true; }
      else if (k === 'checked') { if (v) n.checked = true; }
      else n.setAttribute(k, v === true ? '' : String(v));
    });
    (kids || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      n.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c);
    });
    return n;
  }
  function findEntry(manifest, id) {
    for (var i = 0; i < manifest.length; i++) if (manifest[i].id === id) return manifest[i];
    return null;
  }
  function defaultAssetId(audio) {
    if (!audio || !Array.isArray(audio.manifest)) return null;
    for (var i = 0; i < audio.manifest.length; i++) {
      if (audio.manifest[i].kind === 'synthetic-diagnostic') return audio.manifest[i].id;
    }
    return null;
  }

  function mount(el, opts) {
    opts = opts || {};
    if (!el || !el.ownerDocument) throw new TypeError('EarCheck.mount: element required');
    var doc = el.ownerDocument;
    var now = opts.now || function () { return Date.now(); };
    var audio = opts.audio || null;
    var assetId = opts.assetId || defaultAssetId(audio);
    var entry = audio && audio.manifest && assetId ? findEntry(audio.manifest, assetId) : null;
    var cap = entry && entry.kind === 'synthetic-diagnostic' ? ceilingOf(entry) : 0;
    var timer = opts.timer || defaultTimer();

    var items, problem = null;
    if (opts.items) {
      var v = validateItems(opts.items);
      if (!v.ok) problem = v.errors.join('; ');
      items = v.ok ? opts.items : [];
    } else {
      items = generateItems({ seed: opts.seed, count: opts.count });
    }
    var sig = itemsSignature(items);
    var st = loadState(opts.storage, sig);
    var ui = {
      audioDown: !(audio && cap > 0),
      reason: audio && cap > 0 ? null : (audio ? 'no-synthetic-asset' : 'no-audio-api'),
      notice: '', storeNotice: '', calHeard: false, calFrac: st.cal !== null ? st.cal : 0.5,
      heard: {}, textMode: {}, trim: 0, response: null, lastPlan: null, active: null, feedback: null
    };
    var root = null, destroyed = false;

    function stopActive() { if (ui.active) { try { ui.active.cancel(); } catch (e) {} ui.active = null; } }
    function calGain() { return (st.cal !== null ? st.cal : 0.5) * cap; }

    // Returns true when playback started. A failure switches the widget to text mode (explicit, visible).
    function playPlan(plan, event) {
      stopActive();
      var r = runPlan(audio, assetId, plan, event, timer);
      if (!r.ok) {
        ui.audioDown = true; ui.reason = r.reason;
        ui.notice = 'Audio unavailable (' + r.reason + '). Use the text transcript. Those answers are not ear evidence.';
        render(); return false;
      }
      ui.active = r; ui.lastPlan = { plan: plan };
      return true;
    }

    function calibrate(ev) {
      if (!playPlan([seg(REF_HZ, ui.calFrac * cap, 0, CAL_MS)], ev)) return;
      ui.calHeard = true; ui.lastPlan.kind = 'cal';
      render();
    }
    function repeat(ev) {
      if (!ui.lastPlan) return;
      if (ui.lastPlan.kind === 'cal') { calibrate(ev); return; }
      playItem(ev);
    }

    // Plays the current item with the current trim. Counts as heard only when playback actually started.
    function playItem(ev) {
      var it = items[st.index];
      if (!it) return;
      if (!playPlan(planStimulus(it, calGain(), ui.trim), ev)) return;
      ui.lastPlan.kind = 'item';
      ui.heard[it.id] = (ui.heard[it.id] || 0) + 1;
      render();
    }

    function confirmCal() {
      st.cal = ui.calFrac;
      ui.storeNotice = saveState(opts.storage, st) || '';
      render();
    }

    function submit() {
      var it = items[st.index];
      if (!it) return;
      var audioOk = !ui.audioDown && !ui.textMode[it.id] && (ui.heard[it.id] || 0) > 0;
      var mode = audioOk ? 'audio' : 'text';
      var response = it.type === 'level-match' ? ui.trim : ui.response;
      var sc = scoreItem(it, response);
      var rec = { mode: mode, correct: sc.correct === true, plays: ui.heard[it.id] || 0, response: response === null ? null : response, type: it.type };
      st.results[it.id] = rec;
      st.index = st.index + 1;
      ui.storeNotice = saveState(opts.storage, st) || '';
      stopActive();
      try {
        if (typeof opts.onEvidence === 'function') {
          opts.onEvidence(evidenceFor(it, rec, { sig: sig, lessonId: opts.lessonId, objectiveId: opts.objectiveId, at: now() }));
        }
        ui.evNotice = '';
      } catch (e) {
        ui.evNotice = 'Result could not be saved to the record: ' + (e && e.message ? e.message : 'unknown error') + '. It is shown here only.';
      }
      ui.feedback = { mode: mode, correct: rec.correct, errorDb: sc.errorDb, itemId: it.id, type: it.type, answer: it.answer };
      ui.focusFeedback = true;
      ui.response = null; ui.trim = 0;
      render();
    }

    function feedbackNode(f) {
      var msg;
      if (f.mode === 'audio') {
        msg = (f.correct ? 'Correct.' : 'Not correct.') + ' Recorded as ear evidence.';
        if (f.type === 'level-match') msg += ' Your comparison was ' + (f.errorDb > 0 ? 'too loud' : 'too quiet') + ' by about ' + Math.abs(f.errorDb) + ' dB before matching.';
      } else {
        msg = 'Recorded as a text-mode attempt. It is not ear evidence and does not count toward ear competence.';
      }
      return h(doc, 'div', { role: 'status', tabindex: '-1', 'class': 'ec-feedback' }, [h(doc, 'p', { text: msg })]);
    }

    function itemPanel(it) {
      var textShown = ui.audioDown || ui.textMode[it.id];
      var children = [];
      children.push(h(doc, 'p', { text: 'Item ' + (st.index + 1) + ' of ' + items.length + ' - ' + TYPE_LABEL[it.type] }));
      children.push(h(doc, 'p', { text: it.prompt }));
      if (!textShown) {
        children.push(h(doc, 'button', { type: 'button', 'data-k': 'play-item', onclick: function (e) { playItem(e); } },
          [ui.heard[it.id] ? 'Play again' : 'Play']));
        children.push(h(doc, 'button', { type: 'button', 'data-k': 'repeat', onclick: repeat, disabled: !ui.lastPlan }, ['Repeat last']));
        children.push(h(doc, 'button', { type: 'button', 'data-k': 'text-mode', onclick: function () { ui.textMode[it.id] = true; render(); } },
          ['Use text transcript instead (not ear evidence)']));
      } else {
        children.push(h(doc, 'div', { 'class': 'ec-transcript' }, [
          h(doc, 'p', { text: 'Text transcript. Reading this does NOT count as ear evidence.' }),
          h(doc, 'p', { text: transcriptOf(it) })
        ]));
      }
      if (it.type === 'level-match') {
        var trimOut = h(doc, 'output', { 'for': 'ec-trim', text: String(ui.trim) + ' dB' });
        var slider = h(doc, 'input', { type: 'range', id: 'ec-trim', 'data-k': 'trim', min: TRIM_MIN, max: TRIM_MAX, step: 1, 'aria-label': 'Comparison trim in dB',
          oninput: function (e) { ui.trim = Number(e.target.value); trimOut.textContent = ui.trim + ' dB'; } });
        slider.value = String(ui.trim);
        children.push(h(doc, 'label', { 'for': 'ec-trim', text: 'Comparison trim (dB)' }));
        children.push(slider); children.push(trimOut);
      } else {
        var fs = h(doc, 'fieldset', { 'class': 'ec-choices' }, [h(doc, 'legend', { text: 'Answer' })]);
        it.choices.forEach(function (c, i) {
          var id = 'ec-' + it.id + '-' + i;
          var rb = h(doc, 'input', { type: 'radio', name: 'ec-answer', id: id, value: c.value, 'data-k': 'ans-' + i,
            onchange: function () { ui.response = c.value; var b = root.querySelector('[data-ec-submit]'); if (b) b.disabled = false; } });
          if (ui.response === c.value) rb.checked = true;
          fs.appendChild(h(doc, 'div', null, [rb, h(doc, 'label', { 'for': id, text: ' ' + c.label })]));
        });
        children.push(fs);
      }
      var answered = it.type === 'level-match' || ui.response !== null;
      var canSubmit = textShown ? answered : ((ui.heard[it.id] || 0) > 0 && answered);
      children.push(h(doc, 'button', { type: 'button', 'data-ec-submit': '1', 'data-k': 'submit', disabled: !canSubmit, onclick: submit }, ['Submit answer']));
      return h(doc, 'section', { 'aria-label': 'Ear-check item' }, children);
    }

    function calPanel() {
      var children = [
        h(doc, 'p', { text: 'Step 1 of 2: calibrate. Press Play reference, then set a comfortable level. The level cannot go above the device ceiling.' }),
        h(doc, 'button', { type: 'button', 'data-k': 'play-ref', onclick: function (e) { calibrate(e); } }, ['Play reference']),
        h(doc, 'button', { type: 'button', 'data-k': 'repeat', onclick: repeat, disabled: !ui.lastPlan }, ['Repeat']),
        h(doc, 'label', { 'for': 'ec-level', text: 'Comfortable level (percent of ceiling)' })
      ];
      var out = h(doc, 'output', { 'for': 'ec-level', text: Math.round(ui.calFrac * 100) + '%' });
      var range = h(doc, 'input', { type: 'range', id: 'ec-level', 'data-k': 'level', min: 0, max: 100, step: 5, 'aria-label': 'Comfortable level, percent of ceiling',
        oninput: function (e) { ui.calFrac = Number(e.target.value) / 100; out.textContent = Math.round(ui.calFrac * 100) + '%'; } });
      range.value = String(Math.round(ui.calFrac * 100));
      children.push(range, out);
      children.push(h(doc, 'button', { type: 'button', 'data-k': 'confirm', disabled: !ui.calHeard, onclick: confirmCal }, ['Confirm level']));
      return h(doc, 'section', { 'aria-label': 'Calibration' }, children);
    }

    function summaryPanel() {
      var audioN = 0, audioOk = 0, textN = 0;
      Object.keys(st.results).forEach(function (k) {
        var r = st.results[k];
        if (r.mode === 'audio') { audioN++; if (r.correct) audioOk++; } else textN++;
      });
      return h(doc, 'section', { 'aria-label': 'Ear-check summary' }, [
        h(doc, 'h2', { text: 'Ear check finished' }),
        h(doc, 'p', { text: 'Audio-mode answers: ' + audioOk + ' of ' + audioN + ' correct (recorded as method ear).' }),
        h(doc, 'p', { text: 'Text-mode answers: ' + textN + ' (recorded as ear-fallback with competence false). Text answers never count as ear competence.' })
      ]);
    }

    function restoreFocus(key, toFeedback) {
      var target = null;
      if (toFeedback) target = root.querySelector('.ec-feedback');
      else if (key) target = root.querySelector('[data-k="' + key + '"]');
      if (target && typeof target.focus === 'function') target.focus();
    }

    // Rebuilding the DOM drops focus; restore it to the same control key (or the feedback message) afterwards.
    function render() {
      if (destroyed || !root) return;
      var prev = doc.activeElement && doc.activeElement.getAttribute ? doc.activeElement.getAttribute('data-k') : null;
      var focusFeedback = ui.focusFeedback; ui.focusFeedback = false;
      renderBody();
      restoreFocus(prev, focusFeedback);
    }

    function renderBody() {
      root.textContent = '';
      root.appendChild(h(doc, 'h2', { text: 'Ear check' }));
      root.appendChild(h(doc, 'p', { text: 'Technical diagnostic tones (synthetic). Labels describe the signal, not a musical style.' }));
      if (problem) { root.appendChild(h(doc, 'p', { role: 'alert', text: 'Items could not be loaded: ' + problem })); return; }
      if (ui.audioDown) {
        root.appendChild(h(doc, 'p', { role: 'status', text: 'Audio is unavailable' + (ui.reason ? ' (' + ui.reason + ')' : '') +
          '. Items use the text transcript and are not ear evidence.' }));
      }
      if (ui.notice) root.appendChild(h(doc, 'p', { role: 'status', text: ui.notice }));
      if (ui.storeNotice) root.appendChild(h(doc, 'p', { role: 'status', text: ui.storeNotice }));
      if (ui.evNotice) root.appendChild(h(doc, 'p', { role: 'alert', text: ui.evNotice }));
      if (ui.feedback) {
        root.appendChild(feedbackNode(ui.feedback));
      }
      if (st.index >= items.length) { root.appendChild(summaryPanel()); return; }
      if (!ui.audioDown && st.cal === null) {
        root.appendChild(calPanel());
        root.appendChild(h(doc, 'button', { type: 'button', onclick: function () {
          ui.audioDown = true; ui.reason = 'text-mode-chosen';
          ui.notice = 'Text transcript mode. These answers are not ear evidence.';
          render();
        } }, ['Continue with text transcript (not ear evidence)']));
        return;
      }
      if (ui.feedback) {
        root.appendChild(h(doc, 'button', { type: 'button', 'data-k': 'next', onclick: function () { ui.feedback = null; render(); } }, ['Next item']));
      }
      root.appendChild(itemPanel(items[st.index]));
    }

    if (el.setAttribute) el.setAttribute('data-earcheck', '1');
    root = h(doc, 'div', { 'class': 'earcheck', style: 'max-width:100%;box-sizing:border-box;overflow-wrap:anywhere' });
    el.appendChild(root);
    render();

    return {
      items: items,
      destroy: function () { stopActive(); destroyed = true; if (root && root.parentNode) root.parentNode.removeChild(root); },
      state: function () { return JSON.parse(JSON.stringify({ index: st.index, cal: st.cal, results: st.results, audioDown: ui.audioDown })); }
    };
  }

  return {
    STORE_KEY: STORE_KEY,
    TYPES: TYPES.slice(),
    LEVEL_TOL_DB: LEVEL_TOL_DB,
    TRIM_MIN: TRIM_MIN,
    TRIM_MAX: TRIM_MAX,
    REF_NOMINAL_FRACTION: REF_NOMINAL_FRACTION,
    generateItems: generateItems,
    validateItems: validateItems,
    itemsSignature: itemsSignature,
    planStimulus: planStimulus,
    scoreItem: scoreItem,
    transcriptOf: transcriptOf,
    evidenceFor: evidenceFor,
    runPlan: runPlan,
    mount: mount
  };
});
