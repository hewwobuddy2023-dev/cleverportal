'use strict';
/*
 * Portfolio (P1/P2): learner-owned manual-rubric evidence. Dependency-free UMD.
 * Saves AcademyState-compatible evidence entries (method 'portfolio', origin 'portfolio').
 * Never uploads: file input yields METADATA only (basename, size, type, lastModified); content is never read.
 *
 * API
 *   Portfolio.mount(el, { storage, evidenceApi?, lessons?, now? }) -> { save(input), getDraft(), destroy() }
 *     el: element to render into (required).
 *     storage: Storage-like object used with AcademyState.appendItems (required unless evidenceApi given).
 *     evidenceApi: optional { append(item) -> { ok, reason? } }, used instead of storage.
 *     lessons: optional [{ id, title }] for the lesson link select.
 *     now: optional () -> ms timestamp.
 *     save(input) runs the same path as the form submit button and returns the save() result.
 *   Portfolio.save(input, { storage, evidenceApi?, now? }) -> { ok, reason?, errors?, evidence?, item? }
 *   Portfolio.validate(input) -> { ok, errors: { field: message } }
 *     input: { title, reflection, lessonId, checked: [checklistId...], file?: metadata }
 *   Portfolio.buildEvidence(input, { now? }) -> { ok, errors, evidence? }
 *   Portfolio.fileMetadata(fileLike) -> { name, size, type, lastModified } | null  (never reads contents)
 *   Portfolio.timelineOf(evidence) -> [{ at, date, lessonId, title, checked, total, pass, reflection, file, attemptId }] newest first
 *     Only portfolio entries (method 'portfolio', origin 'portfolio') are listed. Read-only: the timeline has no edit controls.
 *   mount(el, { entries: () => evidence[] }) also renders the timeline under the form, refreshed after each save.
 *   Portfolio.CHECKLIST, Portfolio.RUBRIC_VERSION, Portfolio.REFLECTION_MIN (40), Portfolio.REFLECTION_MAX (4000)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Portfolio = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var RUBRIC_VERSION = 'portfolio-v1';
  var REFLECTION_MIN = 40, REFLECTION_MAX = 4000, TITLE_MAX = 120, NAME_MAX = 200;
  var LESSON_RE = /^(0[1-9]|[1-6][0-9]|7[0-2])$/;
  var CHECKLIST = [
    { id: 'exported', label: 'Exported or rendered the final work myself' },
    { id: 'compared', label: 'Compared it against the lesson reference, not memory' },
    { id: 'revised', label: 'Made at least one revision after first feedback' },
    { id: 'reflected', label: 'Named what I would change next time' }
  ];
  var CHECK_IDS = CHECKLIST.map(function (c) { return c.id; });

  // Browser: AcademyState is a global (canonical.js loaded first). Node: require the module.
  function AS() {
    var g = typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : {});
    if (g.AcademyState) return g.AcademyState;
    if (typeof require === 'function') return require('../state/canonical.js');
    throw new Error('AcademyState is not loaded');
  }

  function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }

  // Timeline of saved portfolio entries, newest first. Reads stored metadata and the reflection text only; never a file.
  function timelineOf(evidence) {
    return (Array.isArray(evidence) ? evidence : [])
      .filter(function (e) { return isObj(e) && e.method === 'portfolio' && e.origin === 'portfolio' && isObj(e.outcome); })
      .map(function (e) {
        var o = e.outcome, at = Number(e.at) || 0;
        return {
          at: at, date: at ? new Date(at).toISOString().slice(0, 10) : '',
          lessonId: String(e.lessonId || ''), title: String(o.title || '(untitled)'),
          checked: Number(o.checked) || 0, total: Number(o.total) || CHECK_IDS.length,
          pass: o.pass === true, reflection: String(o.reflection || ''),
          file: o.file && o.file.name ? String(o.file.name) : null, attemptId: String(e.attemptId || '')
        };
      })
      .sort(function (a, b) { return (b.at - a.at) || (a.attemptId < b.attemptId ? 1 : a.attemptId > b.attemptId ? -1 : 0); });
  }

  function renderTimeline(box, doc, entries, lessons) {
    box.textContent = '';
    var h = doc.createElement('h2'); h.id = 'pf-tl-h'; h.textContent = 'Timeline'; box.appendChild(h);
    var items = timelineOf(entries);
    if (!items.length) { var p = doc.createElement('p'); p.className = 'obj'; p.id = 'pf-tl-empty'; p.textContent = 'No portfolio entries yet. Entries you save appear here, newest first.'; box.appendChild(p); return; }
    var sub = doc.createElement('p'); sub.className = 'obj'; sub.textContent = items.length + (items.length === 1 ? ' entry' : ' entries') + '. Review only: entries cannot be edited here.'; box.appendChild(sub);
    var ol = doc.createElement('ol'); ol.className = 'pf-tl'; ol.id = 'pf-tl';
    items.forEach(function (it) {
      var li = doc.createElement('li'); li.setAttribute('data-attempt', it.attemptId);
      var time = doc.createElement('time'); time.setAttribute('datetime', it.date); time.textContent = it.date || 'undated';
      var lesson = (lessons || []).filter(function (l) { return String(l.id) === it.lessonId; })[0];
      var a = doc.createElement('a'); a.href = '#/lesson/' + encodeURIComponent(it.lessonId); a.textContent = 'Lesson ' + it.lessonId + (lesson && lesson.title ? ': ' + lesson.title : '');
      var t = doc.createElement('h3'); t.textContent = it.title;
      var meta = doc.createElement('p'); meta.className = 'obj'; meta.textContent = 'Revision checklist ' + it.checked + ' of ' + it.total + (it.pass ? ' · complete' : ' · incomplete');
      var r = doc.createElement('p'); r.className = 'reflect'; r.textContent = it.reflection;
      li.appendChild(time); li.appendChild(doc.createTextNode(' ')); li.appendChild(a); li.appendChild(t); li.appendChild(meta); li.appendChild(r);
      if (it.file) { var f = doc.createElement('p'); f.className = 'obj'; f.textContent = 'File name only: ' + it.file; li.appendChild(f); }
      ol.appendChild(li);
    });
    box.appendChild(ol);
  }

  function fileMetadata(f) {
    if (!f || typeof f !== 'object' || typeof f.name !== 'string') return null;
    var name = String(f.name).split(/[\\\/]/).pop().slice(0, NAME_MAX);
    if (!name) return null;
    return {
      name: name,
      size: typeof f.size === 'number' && isFinite(f.size) && f.size >= 0 ? f.size : 0,
      type: typeof f.type === 'string' ? f.type.slice(0, 100) : '',
      lastModified: typeof f.lastModified === 'number' && isFinite(f.lastModified) ? f.lastModified : 0
    };
  }

  function validate(input) {
    var errors = {};
    input = isObj(input) ? input : {};
    var title = typeof input.title === 'string' ? input.title.trim() : '';
    if (!title) errors.title = 'Give the work a title.';
    else if (title.length > TITLE_MAX) errors.title = 'Title is over ' + TITLE_MAX + ' characters.';
    var reflection = typeof input.reflection === 'string' ? input.reflection.trim() : '';
    if (reflection.length < REFLECTION_MIN) errors.reflection = 'Reflection needs at least ' + REFLECTION_MIN + ' characters (now ' + reflection.length + ').';
    else if (reflection.length > REFLECTION_MAX) errors.reflection = 'Reflection is over ' + REFLECTION_MAX + ' characters.';
    if (typeof input.lessonId !== 'string' || !LESSON_RE.test(input.lessonId)) errors.lessonId = 'Link the work to a lesson (01 to 72).';
    if (input.checked !== undefined && !Array.isArray(input.checked)) errors.checked = 'Checklist must be a list of item ids.';
    else if (Array.isArray(input.checked) && input.checked.some(function (c) { return CHECK_IDS.indexOf(c) < 0; })) errors.checked = 'Unknown checklist item.';
    if (input.file !== undefined && input.file !== null && !fileMetadata(input.file)) errors.file = 'File metadata is incomplete.';
    return { ok: Object.keys(errors).length === 0, errors: errors };
  }

  function buildEvidence(input, opt) {
    opt = opt || {};
    var v = validate(input);
    if (!v.ok) return { ok: false, errors: v.errors };
    var at = Number(typeof opt.now === 'function' ? opt.now() : Date.now());
    var checked = (input.checked || []).filter(function (c, i, a) { return a.indexOf(c) === i; });
    var total = CHECK_IDS.length;
    var reflection = input.reflection.trim();
    var file = input.file ? fileMetadata(input.file) : null;
    return {
      ok: true, errors: {},
      evidence: {
        source: 'portfolio-manual', schema: RUBRIC_VERSION, lessonId: input.lessonId,
        objectiveId: 'portfolio:' + input.lessonId, origin: 'portfolio',
        attemptId: 'portfolio-' + at, method: 'portfolio', at: at, rubricVersion: RUBRIC_VERSION,
        outcome: {
          pass: checked.length === total && reflection.length >= REFLECTION_MIN,
          checked: checked.length, total: total, manual: true,
          title: input.title.trim(), reflection: reflection, reflectionChars: reflection.length,
          file: file
        }
      }
    };
  }

  function save(input, opt) {
    opt = opt || {};
    var built = buildEvidence(input, opt);
    if (!built.ok) return { ok: false, reason: 'invalid', errors: built.errors };
    var item = AS().makeEvidence(built.evidence);
    var res;
    if (opt.evidenceApi && typeof opt.evidenceApi.append === 'function') {
      res = opt.evidenceApi.append(item);
    } else if (opt.storage) {
      res = AS().appendItems(opt.storage, [item]);
    } else {
      return { ok: false, reason: 'no-storage' };
    }
    if (!res || res.ok === false) return { ok: false, reason: (res && res.reason) || 'write-failed', item: item };
    return { ok: true, evidence: item.data, item: item };
  }

  function mount(el, opt) {
    if (!el || typeof el.appendChild !== 'function') throw new TypeError('Portfolio.mount needs an element');
    opt = opt || {};
    if (!opt.storage && !(opt.evidenceApi && typeof opt.evidenceApi.append === 'function')) throw new TypeError('Portfolio.mount needs storage or evidenceApi');
    var doc = el.ownerDocument || (typeof document !== 'undefined' ? document : null);
    var draft = { title: '', reflection: '', lessonId: '', checked: [], file: null };
    var lessons = Array.isArray(opt.lessons) ? opt.lessons : [];
    var saveOpt = { storage: opt.storage, evidenceApi: opt.evidenceApi, now: opt.now };
    var root_ = doc.createElement('form');
    root_.setAttribute('aria-label', 'Portfolio evidence');
    function field(tag, attrs, text) {
      var n = doc.createElement(tag);
      Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
      if (text) n.textContent = text;
      return n;
    }
    function labelled(id, text, control) {
      var w = field('div', { class: 'pf-field' });
      w.appendChild(field('label', { for: id }, text)); w.appendChild(control); return w;
    }
    var title = field('input', { id: 'pf-title', type: 'text', maxlength: String(TITLE_MAX) });
    var lesson = field('select', { id: 'pf-lesson-sel' });
    lesson.appendChild(field('option', { value: '' }, 'Choose a lesson'));
    lessons.forEach(function (l) { lesson.appendChild(field('option', { value: String(l.id) }, String(l.id) + ' ' + String(l.title || ''))); });
    var reflection = field('textarea', { id: 'pf-reflection', rows: '5' });
    var file = field('input', { id: 'pf-file', type: 'file', accept: 'audio/*,.flp,.wav,.mp3' });
    var list = field('fieldset', { id: 'pf-checklist' });
    list.appendChild(field('legend', {}, 'Revision checklist (self-assessed)'));
    var boxes = CHECKLIST.map(function (c) {
      var cb = field('input', { type: 'checkbox', value: c.id, id: 'pf-c-' + c.id });
      list.appendChild(labelled('pf-c-' + c.id, c.label, cb));
      return { id: c.id, box: cb };
    });
    var status = field('p', { id: 'pf-status', role: 'status' });
    var submit = field('button', { id: 'pf-save', type: 'submit' }, 'Save evidence');
    var fileNote = field('p', { id: 'pf-file-note' }, 'Only the file name, size and type are kept. The file is not uploaded or read.');
    [labelled('pf-title', 'Title', title), labelled('pf-lesson-sel', 'Linked lesson', lesson), labelled('pf-reflection', 'Reflection (at least ' + REFLECTION_MIN + ' characters)', reflection),
      labelled('pf-file', 'Your file (metadata only, optional)', file), fileNote, list, status, submit].forEach(function (n) { root_.appendChild(n); });
    lesson.name = 'lessonId';

    function readInputs() {
      var checked = boxes.filter(function (b) { return b.box.checked; }).map(function (b) { return b.id; });
      return { title: title.value, reflection: reflection.value, lessonId: lesson.value, checked: checked, file: draft.file };
    }
    function onFile() {
      var f = file.files && file.files[0];
      draft.file = f ? fileMetadata(f) : null;
    }
    function doSave() {
      var input = readInputs(); draft = Object.assign({}, draft, input);
      var r = save(input, saveOpt);
      if (r.ok) { status.textContent = 'Saved evidence for lesson ' + input.lessonId + '.'; refreshTimeline(); return r; }
      status.textContent = r.reason === 'invalid' ? 'Not saved: ' + Object.keys(r.errors).map(function (k) { return r.errors[k]; }).join(' ') : 'Not saved (' + r.reason + ').';
      return r;
    }
    root_.addEventListener('submit', function (e) { if (e.preventDefault) e.preventDefault(); doSave(); });
    file.addEventListener('change', onFile);
    el.appendChild(root_);
    var tl = doc.createElement('section'); tl.setAttribute('aria-labelledby', 'pf-tl-h'); tl.id = 'pf-timeline'; el.appendChild(tl);
    function refreshTimeline() { if (typeof opt.entries === 'function') renderTimeline(tl, doc, opt.entries(), lessons); }
    refreshTimeline();
    return {
      save: function (input) { return save(input, saveOpt); },
      getDraft: function () { return Object.assign({}, draft); },
      submit: doSave,
      timeline: refreshTimeline,
      destroy: function () { if (root_.parentNode) root_.parentNode.removeChild(root_); if (tl.parentNode) tl.parentNode.removeChild(tl); }
    };
  }

  return {
    mount: mount,
    timelineOf: timelineOf,
    save: save,
    validate: validate,
    buildEvidence: buildEvidence,
    fileMetadata: fileMetadata,
    CHECKLIST: CHECKLIST.map(function (c) { return { id: c.id, label: c.label }; }),
    RUBRIC_VERSION: RUBRIC_VERSION,
    REFLECTION_MIN: REFLECTION_MIN,
    REFLECTION_MAX: REFLECTION_MAX
  };
});
