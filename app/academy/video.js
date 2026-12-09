/*!
 * VideoCheckpoints - Producer Academy text-lesson checkpoints (UMD: browser global or CommonJS).
 *
 * MOUNT API
 *   var ctl = VideoCheckpoints.mount(el, {
 *     lessonId:   '04',                  // required, string. Must equal every segment's lessonId.
 *     segments:   [ ... ],               // required, array of segment objects (see SEGMENT SHAPE).
 *     onEvidence: function (ev) {},      // called once per ACCEPTED answer attempt, wrong or right:
 *                                        //   { lessonId, segmentId, checkpointId, correct, at }
 *                                        //   checkpointId = checkpoints[].itemId; at = now() in ms.
 *     storage:    {getItem(k), setItem(k,v)}, // optional. Default window.localStorage, else in-memory.
 *     tickMs:     1000,                  // optional. Real ms per timeline step while Play is on.
 *     now:        function () { return Date.now(); }, // optional clock for evidence.at
 *     schema:     {...}                  // optional parsed app/contracts/video.schema.json.
 *                                        //   Default: embedded copy (tests/video.test.js checks it matches the file).
 *   });
 *   ctl.valid            boolean; false when segments failed validation (error panel is rendered, no playback)
 *   ctl.errors           array of human-readable validation messages
 *   ctl.getState()       {lessonId, segmentId, t, passed:{itemId:true}, done:{segmentId:true}, gate, playing} or null
 *   ctl.destroy()        stops playback and empties el
 *
 * SEGMENT SHAPE (app/contracts/video.schema.json plus text-lesson extensions)
 *   id, provider ("youtube", the only value the schema allows), videoId (must be "" here),
 *   objective, start, end (seconds, end > start), verified (null), fallback {kind:"text-lesson", activityId},
 *   checkpoints [{at, itemId}], lessonId, title, publisher, synthetic (must be true), media (must be null),
 *   transcript [{t, text}] (strictly increasing t within [start,end]),
 *   items {itemId: {prompt, options[>=2], correct (index), explanation}}.
 *
 * BEHAVIOUR
 *   - There is no media playback: the timeline is virtual. Next/Previous step through transcript steps.
 *     Play advances one step per tickMs and stops at every checkpoint.
 *   - A checkpoint at time T stops the timeline at T. Nothing past T is revealed and Next/Play are disabled
 *     until the checkpoint is answered correctly. Wrong answers are recorded as evidence and can be retried.
 *   - Segments run in order. Next segment unlocks only when the current segment reaches its end with every
 *     checkpoint answered.
 *   - Resume: storage key producer-academy-video-v1 -> {v:1, lessons:{<lessonId>:{segmentId, t, passed, done}}}.
 *     On resume the position is clamped so it never lies past an unanswered checkpoint. If the stored JSON cannot
 *     be read, the widget does not write over it and says so.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.VideoCheckpoints = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  var KEY = 'producer-academy-video-v1';
  var VERSION = 1;
  var instanceCounter = 0;

  // Copy of app/contracts/video.schema.json (tests/video.test.js asserts equality with the file).
  var SCHEMA = {"$schema":"https://json-schema.org/draft/2020-12/schema","title":"Producer Academy video segment v1","type":"object","required":["id","provider","videoId","objective","start","end","verified","checkpoints","fallback"],"properties":{"id":{"type":"string"},"provider":{"enum":["youtube"]},"videoId":{"type":"string"},"publisher":{"type":"string"},"objective":{"type":"string"},"start":{"type":"number","minimum":0},"end":{"type":"number"},"verified":{"oneOf":[{"type":"null"},{"type":"object","required":["by","at","method"],"properties":{"by":{"type":"string"},"at":{"type":"string"},"method":{"type":"string"}}}]},"checkpoints":{"type":"array","items":{"type":"object","required":["at","itemId"],"properties":{"at":{"type":"number"},"itemId":{"type":"string"}}}},"fallback":{"type":"object","required":["kind","activityId"]}}};

  /* ---------- schema check (subset of JSON Schema used by video.schema.json) ---------- */
  function typeMatches(v, want) {
    if (want === 'null') return v === null;
    if (want === 'array') return Array.isArray(v);
    if (want === 'object') return v !== null && typeof v === 'object' && !Array.isArray(v);
    if (want === 'integer') return typeof v === 'number' && Number.isInteger(v);
    if (want === 'number') return typeof v === 'number' && isFinite(v);
    if (want === 'string') return typeof v === 'string';
    if (want === 'boolean') return typeof v === 'boolean';
    return false;
  }
  function check(v, s, p, errs) {
    if (s.oneOf) {
      var pass = s.oneOf.filter(function (o) { var e = []; check(v, o, p, e); return e.length === 0; }).length;
      if (pass !== 1) errs.push(p + ': must match exactly one allowed form');
      return;
    }
    if (s.type && ![].concat(s.type).some(function (w) { return typeMatches(v, w); })) {
      errs.push(p + ': expected ' + [].concat(s.type).join(' or '));
      return;
    }
    if (s.enum && s.enum.indexOf(v) < 0) errs.push(p + ': must be one of ' + s.enum.join(', '));
    if (typeof v === 'number' && s.minimum !== undefined && v < s.minimum) errs.push(p + ': below minimum ' + s.minimum);
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      (s.required || []).forEach(function (k) { if (!(k in v)) errs.push(p + '.' + k + ': required'); });
      Object.keys(s.properties || {}).forEach(function (k) { if (k in v) check(v[k], s.properties[k], p + '.' + k, errs); });
    }
    if (Array.isArray(v) && s.items) v.forEach(function (x, i) { check(x, s.items, p + '[' + i + ']', errs); });
  }

  /* ---------- validation ---------- */
  function validateSegment(seg, schema, lessonId) {
    var errs = [];
    var label = seg && typeof seg.id === 'string' && seg.id ? 'segment ' + seg.id : 'segment';
    check(seg, schema || SCHEMA, label, errs);
    if (!seg || typeof seg !== 'object' || Array.isArray(seg)) return errs;

    if (lessonId !== undefined && seg.lessonId !== String(lessonId)) errs.push(label + ': lessonId must be "' + lessonId + '"');
    if (typeof seg.title !== 'string' || !seg.title) errs.push(label + ': title required');
    if (seg.videoId !== '') errs.push(label + ': videoId must be "" (no third-party or other media is embedded in text lessons)');
    if (seg.media !== undefined && seg.media !== null) errs.push(label + ': media must be null (text-lesson segment)');
    if (seg.synthetic !== true) errs.push(label + ': synthetic must be true (only synthetic technical diagnostics are allowed)');
    if (!seg.fallback || seg.fallback.kind !== 'text-lesson') errs.push(label + ': fallback.kind must be "text-lesson"');
    if (!(typeof seg.start === 'number' && typeof seg.end === 'number' && seg.end > seg.start)) errs.push(label + ': end must be greater than start');

    if (!Array.isArray(seg.transcript) || seg.transcript.length === 0) {
      errs.push(label + ': transcript required');
    } else {
      var prev = -Infinity;
      seg.transcript.forEach(function (s, i) {
        if (!s || typeof s.t !== 'number' || typeof s.text !== 'string' || !s.text) { errs.push(label + ': transcript[' + i + '] needs numeric t and text'); return; }
        if (s.t < seg.start || s.t > seg.end) errs.push(label + ': transcript[' + i + '].t outside [start,end]');
        if (s.t <= prev) errs.push(label + ': transcript times must be strictly increasing');
        prev = s.t;
      });
    }

    var items = seg.items && typeof seg.items === 'object' ? seg.items : {};
    var seen = {};
    if (!Array.isArray(seg.checkpoints) || seg.checkpoints.length === 0) errs.push(label + ': at least one checkpoint required');
    (Array.isArray(seg.checkpoints) ? seg.checkpoints : []).forEach(function (c, i) {
      if (!c || typeof c !== 'object') return;
      if (typeof c.at === 'number' && (c.at < seg.start || c.at > seg.end)) errs.push(label + ': checkpoint ' + c.itemId + ' at outside [start,end]');
      if (seen[c.itemId]) errs.push(label + ': duplicate checkpoint ' + c.itemId);
      seen[c.itemId] = true;
      var it = items[c.itemId];
      if (!it) { errs.push(label + ': checkpoint ' + c.itemId + ' has no item'); return; }
      if (typeof it.prompt !== 'string' || !it.prompt) errs.push(c.itemId + ': prompt required');
      if (!Array.isArray(it.options) || it.options.length < 2 || it.options.some(function (o) { return typeof o !== 'string' || !o; })) errs.push(c.itemId + ': needs at least two text options');
      if (!Number.isInteger(it.correct) || it.correct < 0 || it.correct >= (Array.isArray(it.options) ? it.options.length : 0)) errs.push(c.itemId + ': correct must index an option');
      if (typeof it.explanation !== 'string' || !it.explanation) errs.push(c.itemId + ': explanation required');
    });
    return errs;
  }

  function validateSegments(segments, schema, lessonId) {
    var errors = [];
    if (!Array.isArray(segments) || segments.length === 0) return { valid: false, errors: ['segments must be a non-empty array'] };
    var ids = {}, items = {};
    segments.forEach(function (seg) {
      if (seg && typeof seg.id === 'string') {
        if (ids[seg.id]) errors.push('duplicate segment id ' + seg.id);
        ids[seg.id] = true;
      }
      errors.push.apply(errors, validateSegment(seg, schema, lessonId));
      if (seg && seg.items && typeof seg.items === 'object') Object.keys(seg.items).forEach(function (k) {
        if (items[k]) errors.push('item id ' + k + ' used in two segments');
        items[k] = true;
      });
    });
    return { valid: errors.length === 0, errors: errors };
  }

  /* ---------- pure engine (no DOM) ----------
     st = {t: number (virtual seconds), passed: {itemId: true}} (passed is lesson-wide). */
  function pendingCps(seg, passed) {
    return seg.checkpoints.filter(function (c) { return !passed[c.itemId]; }).sort(function (a, b) { return a.at - b.at; });
  }
  function gateFor(seg, st) {
    var p = pendingCps(seg, st.passed);
    return p.length && p[0].at <= st.t ? p[0] : null;
  }
  function isDone(seg, st) {
    return st.t >= seg.end && pendingCps(seg, st.passed).length === 0;
  }
  // Next time the timeline can stop. Returns st.t when blocked by a gate or at the end.
  function nextStop(seg, st) {
    if (gateFor(seg, st)) return st.t;
    var target = seg.end, p = pendingCps(seg, st.passed);
    seg.transcript.forEach(function (s) { if (s.t > st.t && s.t < target) target = s.t; });
    if (p.length && p[0].at < target) target = p[0].at;
    return Math.max(target, st.t);
  }
  function advance(seg, st) {
    var t = nextStop(seg, st);
    return t === st.t ? st : Object.assign({}, st, { t: t });
  }
  function retreat(seg, st) {
    if (st.t <= 0) return st;
    var prev = 0;
    seg.transcript.forEach(function (s) { if (s.t < st.t && s.t > prev) prev = s.t; });
    return Object.assign({}, st, { t: prev });
  }
  // Answers the active gate. Returns {ok, correct, state, evidence}. Wrong answers do not change state.
  function answer(seg, st, lessonId, itemId, choice, now) {
    var g = gateFor(seg, st);
    if (!g || g.itemId !== itemId) return { ok: false, reason: 'not-active', state: st };
    if (!Number.isInteger(choice)) return { ok: false, reason: 'no-choice', state: st };
    var correct = choice === seg.items[itemId].correct;
    var passed = Object.assign({}, st.passed);
    if (correct) passed[itemId] = true;
    return {
      ok: true,
      correct: correct,
      state: correct ? Object.assign({}, st, { passed: passed }) : st,
      evidence: { lessonId: lessonId, segmentId: seg.id, checkpointId: itemId, correct: correct, at: now }
    };
  }
  // Clamps a saved position so it never lies past the first unanswered checkpoint of the segment.
  function resumeT(seg, passed, savedT) {
    var t = typeof savedT === 'number' && isFinite(savedT) ? Math.min(Math.max(savedT, 0), seg.end) : 0;
    var p = pendingCps(seg, passed);
    if (p.length && p[0].at < t) t = p[0].at;
    return t;
  }

  /* ---------- storage ---------- */
  function memoryStore() {
    var m = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
      setItem: function (k, v) { m[k] = String(v); }
    };
  }
  function defaultStorage() {
    try { return root.localStorage || null; } catch (e) { return null; }
  }
  function readStore(storage) {
    var raw;
    try { raw = storage.getItem(KEY); } catch (e) { return { ok: false, error: 'Storage is not readable.' }; }
    if (raw === null || raw === undefined || raw === '') return { ok: true, data: { v: VERSION, lessons: {} } };
    var d;
    try { d = JSON.parse(raw); } catch (e) { return { ok: false, error: 'Saved video progress is not valid JSON, so it will not be overwritten.' }; }
    if (!d || typeof d !== 'object' || Array.isArray(d) || !d.lessons || typeof d.lessons !== 'object' || (d.v !== undefined && d.v !== VERSION)) {
      return { ok: false, error: 'Saved video progress has an unexpected format, so it will not be overwritten.' };
    }
    return { ok: true, data: d };
  }
  function writeStore(storage, lessonId, rec) {
    var r = readStore(storage);
    if (!r.ok) return { ok: false, error: r.error };
    r.data.v = VERSION;
    r.data.lessons[lessonId] = rec;
    try { storage.setItem(KEY, JSON.stringify(r.data)); return { ok: true }; }
    catch (e) { return { ok: false, error: 'Progress could not be saved (storage full or blocked).' }; }
  }

  /* ---------- DOM ---------- */
  var STYLE = '.vc{font:inherit;max-width:100%;box-sizing:border-box;overflow-wrap:anywhere;word-break:break-word}' +
    '.vc *{box-sizing:border-box;max-width:100%}' +
    '.vc button{min-height:44px;padding:.5rem .9rem;margin:.25rem .25rem .25rem 0;font:inherit}' +
    '.vc button:focus-visible,.vc input:focus-visible,.vc [tabindex]:focus-visible{outline:3px solid #1a5fb4;outline-offset:2px}' +
    '.vc-controls{display:flex;flex-wrap:wrap;gap:.25rem;align-items:center}' +
    '.vc-gate fieldset{border:1px solid #888;padding:.5rem;margin:.5rem 0;min-width:0}' +
    '.vc-choice{display:flex;gap:.5rem;align-items:flex-start;padding:.25rem 0}' +
    '.vc-choice label{min-width:0}' +
    '.vc-transcript{max-height:14rem;overflow-y:auto;overflow-x:hidden;border:1px solid #888;padding:.5rem}' +
    '.vc-transcript ol{list-style:none;margin:0;padding:0}' +
    '.vc-transcript li{padding:.25rem .4rem;border-left:3px solid transparent}' +
    '.vc-transcript li[aria-current="step"]{border-left-color:#1a5fb4;font-weight:600}' +
    '.vc-badge{display:inline-block;border:1px solid currentColor;padding:0 .4rem;border-radius:4px;font-size:.9em}';

  function ensureStyle() {
    if (!root.document || root.document.getElementById('vc-style')) return;
    var s = root.document.createElement('style');
    s.id = 'vc-style';
    s.textContent = STYLE;
    root.document.head.appendChild(s);
  }
  function h(tag, props, kids) {
    var e = root.document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      var v = props[k];
      if (v === undefined || v === null || v === false) return;
      if (k === 'text') e.textContent = v;
      else if (k === 'class') e.className = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : String(v));
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? root.document.createTextNode(c) : c); });
    return e;
  }
  function fmt(n) { return String(Math.round(n * 10) / 10); }
  function copyPassed(p) { return Object.assign({}, p || {}); }

  function errorPanel(el, errors) {
    el.textContent = '';
    el.appendChild(h('p', { role: 'alert', class: 'vc-error' }, ['Video checkpoints unavailable: ' + errors.join('; ')]));
    return { valid: false, errors: errors, getState: function () { return null; }, destroy: function () { el.textContent = ''; } };
  }

  /* ---------- mount ---------- */
  function mount(el, opts) {
    if (!el || el.nodeType !== 1) throw new TypeError('VideoCheckpoints.mount needs an element');
    opts = opts || {};
    var lessonId = typeof opts.lessonId === 'string' ? opts.lessonId : '';
    if (!lessonId) return errorPanel(el, ['lessonId required']);
    var v = validateSegments(opts.segments, opts.schema || SCHEMA, lessonId);
    if (!v.valid) return errorPanel(el, v.errors);

    ensureStyle();
    var segs = opts.segments;
    var nowFn = typeof opts.now === 'function' ? opts.now : function () { return Date.now(); };
    var tickMs = opts.tickMs > 0 ? opts.tickMs : 1000;
    var onEvidence = typeof opts.onEvidence === 'function' ? opts.onEvidence : function () {};
    var storage = opts.storage !== undefined ? opts.storage : (defaultStorage() || memoryStore());
    var prefix = 'vc-' + lessonId + '-' + (++instanceCounter);

    // Load saved progress (lesson record only).
    var rd = readStore(storage);
    var rec = rd.ok ? (rd.data.lessons[lessonId] || null) : null;
    var persistError = rd.ok ? null : rd.error;
    var doneMap = rec && rec.done && typeof rec.done === 'object' ? copyPassed(rec.done) : {};
    var segIndex = -1;
    if (rec && typeof rec.segmentId === 'string') segIndex = segs.findIndex(function (s) { return s.id === rec.segmentId; });
    if (segIndex < 0) { segIndex = segs.findIndex(function (s) { return !doneMap[s.id]; }); }
    if (segIndex < 0) segIndex = 0;
    var passedAll = rec && rec.passed && typeof rec.passed === 'object' ? copyPassed(rec.passed) : {};
    var st = { t: 0, passed: passedAll };
    if (segs[segIndex]) st.t = resumeT(segs[segIndex], passedAll, rec && rec.segmentId === segs[segIndex].id ? rec.t : 0);

    var timer = null, gateShown = null;
    var cur = function () { return segs[segIndex]; };

    // Static skeleton
    var titleId = prefix + '-title';
    var meta = h('p', { class: 'vc-meta', tabindex: '-1' });
    var badge = h('span', { class: 'vc-badge', text: 'Synthetic technical diagnostic. No media file: text lesson.' });
    var objective = h('p', { class: 'vc-objective' });
    var position = h('p', { class: 'vc-time' });
    var btnPlay = h('button', { type: 'button', 'aria-pressed': 'false', onclick: togglePlay }, ['Play']);
    var btnPrev = h('button', { type: 'button', onclick: prevStep }, ['Previous step']);
    var btnNext = h('button', { type: 'button', onclick: nextStep }, ['Next step']);
    var legend = h('legend', { tabindex: '-1' });
    var fieldset = h('fieldset', { class: 'vc-choices' }, [legend]);
    var gateForm = h('form', { class: 'vc-gate', hidden: true, novalidate: true, onsubmit: submitGate }, [
      fieldset, h('button', { type: 'submit' }, ['Check answer'])
    ]);
    var status = h('p', { class: 'vc-status', role: 'status', 'aria-live': 'polite' });
    var transcriptHead = h('h3', { id: prefix + '-tx', text: 'Transcript and captions' });
    var transcriptList = h('ol', {});
    var transcriptPanel = h('div', { class: 'vc-transcript', tabindex: '0', role: 'region', 'aria-labelledby': prefix + '-tx' }, [transcriptList]);
    var btnSeg = h('button', { type: 'button', onclick: nextSegment }, ['Next segment']);
    var persistNote = h('p', { class: 'vc-persist', role: 'note' });
    var root$ = h('section', { class: 'vc', 'aria-labelledby': titleId }, [
      h('h2', { id: titleId, text: 'Checkpoints: lesson ' + lessonId }),
      meta, h('p', {}, [badge]), objective,
      h('div', { class: 'vc-controls', role: 'group', 'aria-label': 'Timeline controls' }, [btnPlay, btnPrev, btnNext, position]),
      gateForm, status, transcriptHead, transcriptPanel,
      h('div', { class: 'vc-segnav' }, [btnSeg]), persistNote
    ]);
    el.textContent = '';
    el.appendChild(root$);

    function say(msg) { status.textContent = msg; }

    function saveNow() {
      var seg = cur();
      var r = writeStore(storage, lessonId, { segmentId: seg.id, t: st.t, passed: st.passed, done: doneMap });
      persistError = r.ok ? null : r.error;
    }
    function commit(next) {
      st = next;
      var seg = cur();
      if (isDone(seg, st)) doneMap[seg.id] = true;
      saveNow();
    }
    function stop() { if (timer) { clearInterval(timer); timer = null; } }

    function stepForward() {
      var seg = cur();
      var nxt = advance(seg, st);
      if (nxt !== st) commit(nxt);
      if (gateFor(seg, st)) { stop(); say('Checkpoint: answer it to continue.'); }
      else if (isDone(seg, st)) { stop(); say(segIndex < segs.length - 1 ? 'Segment complete. Choose Next segment.' : 'All checkpoints in this lesson are complete.'); }
      render();
    }
    function nextStep() { stop(); if (gateFor(cur(), st)) { say('Checkpoint: answer it to continue.'); render(); return; } stepForward(); }
    function prevStep() { stop(); commit(retreat(cur(), st)); say(''); render(); }
    function togglePlay() {
      if (timer) { stop(); say('Paused.'); render(); return; }
      if (gateFor(cur(), st)) { say('Checkpoint: answer it to continue.'); render(); return; }
      if (isDone(cur(), st)) { say('Segment complete.'); render(); return; }
      timer = setInterval(stepForward, tickMs);
      say('Playing.');
      render();
    }
    function submitGate(ev) {
      ev.preventDefault();
      var seg = cur();
      var g = gateFor(seg, st);
      if (!g) return render();
      var sel = fieldset.querySelector('input[type=radio]:checked');
      if (!sel) { say('Choose an answer first.'); return; }
      var r = answer(seg, st, lessonId, g.itemId, Number(sel.value), nowFn());
      if (!r.ok) { say('Choose an answer first.'); return; }
      try { onEvidence(r.evidence); } catch (e) { /* host errors must not block learning */ }
      if (!r.correct) { say('Not yet. Review the transcript above and choose again.'); return; }
      commit(r.state);
      say('Correct. ' + seg.items[g.itemId].explanation);
      render();
      if (isDone(seg, st)) say(segIndex < segs.length - 1 ? 'Segment complete. Choose Next segment.' : 'All checkpoints in this lesson are complete.');
      btnNext.focus();
    }
    function nextSegment() {
      var seg = cur();
      if (!isDone(seg, st) || segIndex >= segs.length - 1) return;
      stop();
      segIndex += 1;
      commit({ t: 0, passed: st.passed });
      say('Segment ' + (segIndex + 1) + ' started.');
      render();
      meta.focus();
    }
    function buildGate(seg, cp) {
      gateShown = cp.itemId;
      var item = seg.items[cp.itemId];
      legend.textContent = 'Checkpoint: ' + item.prompt;
      Array.prototype.slice.call(fieldset.querySelectorAll('.vc-choice')).forEach(function (n) { n.parentNode.removeChild(n); });
      item.options.forEach(function (opt, i) {
        var id = prefix + '-' + cp.itemId + '-' + i;
        fieldset.appendChild(h('div', { class: 'vc-choice' }, [
          h('input', { type: 'radio', name: prefix + '-choice', id: id, value: String(i) }),
          h('label', { for: id }, [opt])
        ]));
      });
    }

    function render() {
      var seg = cur();
      var gate = gateFor(seg, st);
      var done = isDone(seg, st);
      meta.textContent = 'Segment ' + (segIndex + 1) + ' of ' + segs.length + ': ' + seg.title;
      objective.textContent = 'Objective: ' + seg.objective;
      position.textContent = 'Timeline ' + fmt(st.t) + ' of ' + fmt(seg.end) + ' s';
      if (gate) {
        if (gateShown !== gate.itemId) { buildGate(seg, gate); legend.focus(); }
        say(status.textContent || 'Checkpoint: answer it to continue.');
      } else {
        gateShown = null;
      }
      gateForm.hidden = !gate;
      btnPlay.textContent = timer ? 'Pause' : 'Play';
      btnPlay.setAttribute('aria-pressed', timer ? 'true' : 'false');
      btnPlay.disabled = !!gate || done;
      btnNext.disabled = !!gate || done;
      btnPrev.disabled = st.t <= 0;
      btnSeg.disabled = !done || segIndex >= segs.length - 1;
      transcriptList.textContent = '';
      var revealed = seg.transcript.filter(function (s) { return s.t <= st.t; });
      revealed.forEach(function (s, i) {
        var li = h('li', {}, [h('span', { text: fmt(s.t) + ' s  ' }), s.text]);
        if (i === revealed.length - 1) li.setAttribute('aria-current', 'step');
        transcriptList.appendChild(li);
      });
      persistNote.textContent = persistError || '';
    }

    if (!rd.ok) persistError = rd.error;
    render();

    return {
      valid: true,
      errors: [],
      getState: function () {
        var seg = cur(), gate = gateFor(seg, st);
        return {
          lessonId: lessonId, segmentId: seg.id, t: st.t, passed: copyPassed(st.passed),
          done: copyPassed(doneMap), gate: gate ? gate.itemId : null, playing: !!timer,
          persistError: persistError
        };
      },
      destroy: function () { stop(); el.textContent = ''; }
    };
  }

  return {
    KEY: KEY,
    VERSION: VERSION,
    SCHEMA: SCHEMA,
    mount: mount,
    validateSegment: validateSegment,
    validateSegments: validateSegments,
    engine: {
      pendingCps: pendingCps, gateFor: gateFor, isDone: isDone, nextStop: nextStop,
      advance: advance, retreat: retreat, answer: answer, resumeT: resumeT
    },
    storage: { readStore: readStore, writeStore: writeStore, memoryStore: memoryStore }
  };
});
