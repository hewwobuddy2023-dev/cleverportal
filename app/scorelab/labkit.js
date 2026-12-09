/* ScoreLabKit: shared session / draft / receipt / mount layer for Score Lab definitions (see docs/academy/LABKIT.md).
   Original, dependency-free UMD. Everything except mount() is pure and Node-testable.
   A def supplies only the model; evaluation is whatever def.evaluation says (never presented as audio unless it is). */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ScoreLabKit = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  var DRAFT_PREFIX = 'producer-academy-scorelab-v2:', DRAFT_SCHEMA = 2, RECEIPT_SCHEMA = 3, MAX_ARCHIVE = 5;
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var defs = {}, order = [];

  /* ---------- registry ---------- */
  function validate(def) {
    if (!def || typeof def !== 'object') throw new Error('lab def must be an object');
    ['id', 'lessonId', 'title', 'rubricVersion', 'evaluation'].forEach(function (k) { if (typeof def[k] !== 'string' || !def[k]) throw new Error('lab def needs string ' + k); });
    ['task', 'createFixture', 'createState', 'edit', 'score'].forEach(function (k) { if (typeof def[k] !== 'function') throw new Error('lab def ' + def.id + ' needs function ' + k); });
    if (typeof def.passMark !== 'number') throw new Error('lab def ' + def.id + ' needs numeric passMark');
    if (!def.weights || !def.labels) throw new Error('lab def ' + def.id + ' needs weights and labels');
    var sum = 0; Object.keys(def.weights).forEach(function (k) { sum += def.weights[k]; if (!def.labels[k]) throw new Error('lab def ' + def.id + ' missing label for ' + k); });
    if (sum !== 100) throw new Error('lab def ' + def.id + ' weights sum to ' + sum + ', expected 100');
  }
  function register(def) { validate(def); if (!defs[def.id]) order.push(def.id); defs[def.id] = def; return def; }   // re-registering an id replaces it
  function get(id) { return defs[id] || null; }
  function byLesson(lessonId) { return order.filter(function (i) { return defs[i].lessonId === String(lessonId); }).map(function (i) { return defs[i]; }); }
  function list() { return order.map(function (i) { return defs[i]; }); }
  function resolve(d) { var x = typeof d === 'string' ? get(d) : d; if (!x) throw new Error('unknown lab ' + d); return x; }
  function objIds(def) { return Object.keys(def.weights); }

  /* ---------- scoring ---------- */
  function unscorable(def, base, reason) {
    base.objectives = objIds(def).map(function (id) { return { id: id, label: def.labels[id], points: 0, max: def.weights[id], observed: 'not evaluated', expected: 'a successful evaluation', feedbackCode: 'UNSCORABLE',
      feedback: 'This objective could not be evaluated: ' + reason + ' Nothing was graded; this is not a zero. Press Score Lab again after the problem is resolved (or Reset).' }; });
    base.total = null; base.criticalFailures = []; base.status = 'unscorable'; base.reason = reason; base.evaluation = def.evaluation + ' (evaluation failed)'; return base;
  }
  // Pure: never mutates state (def.score receives a deep copy), never starts audio.
  function score(def, state, opts) {
    def = resolve(def); opts = opts || {};
    var base = { labId: def.id, rubricVersion: def.rubricVersion, fixtureHash: opts.fixtureHash || (opts.fixture && opts.fixture.hash) || (state && state.fixture && state.fixture.hash) || null,
      submittedAt: opts.now || new Date().toISOString(), attemptId: opts.attemptId || null, stateRevision: state && state.revision, passMark: def.passMark, evaluation: def.evaluation };
    var raw;
    try { raw = def.score(clone(state), Object.assign({}, opts)); } catch (e) { return unscorable(def, base, 'the model failed (' + String(e && e.message || e) + ').'); }
    if (!raw || typeof raw !== 'object') return unscorable(def, base, 'the model returned nothing.');
    if (raw.status === 'unscorable') return unscorable(def, base, raw.reason || 'the model reported it cannot evaluate this state.');
    var byId = {}; (raw.objectives || []).forEach(function (o) { if (o) byId[o.id] = o; });
    var missing = objIds(def).filter(function (id) { return !byId[id]; });
    if (missing.length) return unscorable(def, base, 'the model did not evaluate: ' + missing.join(', ') + '.');
    base.objectives = objIds(def).map(function (id) {
      var o = byId[id], max = def.weights[id], p = +o.points;
      if (!isFinite(p)) p = NaN; else p = Math.max(0, Math.min(max, p));
      var out = { id: id, label: def.labels[id], points: p, max: max, observed: o.observed === undefined ? '' : String(o.observed), expected: o.expected === undefined ? '' : String(o.expected), feedbackCode: o.feedbackCode || 'NONE', feedback: o.feedback || '' };
      if (o.manual === true) out.manual = true;   // self-reported objective (T-25): flag kept so receipts can mark it
      return out;
    });
    if (base.objectives.some(function (o) { return o.points !== o.points; })) return unscorable(def, base, 'the model returned a non-numeric score.');
    base.total = base.objectives.reduce(function (a, o) { return a + o.points; }, 0);
    base.criticalFailures = (raw.criticalFailures || []).map(function (c) { return { code: c.code, feedback: c.feedback }; });
    if (Array.isArray(raw.manualEvidence) && raw.manualEvidence.length) base.manualEvidence = clone(raw.manualEvidence);
    // passed = total >= passMark, no critical failure, every objective >= 80% of its weight (objective floor equals the pass mark); an unedited state (revision 0) never passes.
    var floor = base.objectives.every(function (o) { return o.points >= o.max * 0.8; });
    base.status = base.total >= def.passMark && !base.criticalFailures.length && floor && state.revision > 0 ? 'passed' : 'needs-work';
    return base;
  }

  /* ---------- pure session API ---------- */
  function newSession(def, seed, mode, prev) {
    def = resolve(def); seed = seed | 0; var f = def.createFixture(seed), n = prev ? prev.attemptNo + 1 : 1;
    return { labId: def.id, seed: seed, fixtureSig: f.sig, fixtureHash: f.hash, fixture: f, state: def.createState(f), attemptNo: n, attemptId: 'att-' + n + '-s' + seed, retryMode: mode || 'first',
      transferOf: prev && mode === 'transfer' ? prev.attemptId : null, attempts: prev ? prev.attempts : [], lastResult: null, lastScoredRevision: null };
  }
  // def.edit mutates a copy; the kit guarantees the revision increases even if the def forgot to bump it. Throws on invalid input (session unchanged).
  function edit(def, sess, action) {
    def = resolve(def); var before = sess.state.revision, next = clone(sess.state); var out = def.edit(next, action) || next;
    if (!(out.revision > before)) out.revision = before + 1;
    sess.state = out; return sess;
  }
  function isStale(sess) { return !!sess.lastResult && sess.lastScoredRevision !== sess.state.revision; }
  function recordScore(sess, r) {
    sess.lastResult = r; sess.lastScoredRevision = r.stateRevision;
    sess.attempts.push({ attemptId: r.attemptId, retryMode: sess.retryMode, transferOf: sess.transferOf, seed: sess.seed, fixtureHash: r.fixtureHash, rubricVersion: r.rubricVersion, stateRevision: r.stateRevision,
      submittedAt: r.submittedAt, total: r.total, status: r.status, criticalFailures: r.criticalFailures.map(function (c) { return c.code; }),
      objectives: r.objectives.map(function (o) { return { id: o.id, points: o.points, max: o.max, feedbackCode: o.feedbackCode }; }) });
    return sess;
  }
  function scoreSession(def, sess, opts) { def = resolve(def); var r = score(def, sess.state, Object.assign({ attemptId: sess.attemptId, fixture: sess.fixture, fixtureHash: sess.fixtureHash }, opts || {})); recordScore(sess, r); return r; }
  function revise(sess) { sess.retryMode = 'revise'; sess.attemptNo++; sess.attemptId = 'att-' + sess.attemptNo + '-s' + sess.seed; return sess; }    // keeps state and history
  function transfer(def, sess) { return newSession(def, sess.seed + 1, 'transfer', sess); }                                                            // equivalent task, different seed
  function reset(def, sess) { def = resolve(def); var f = def.createFixture(sess.seed); sess.fixture = f; sess.fixtureSig = f.sig; sess.fixtureHash = f.hash; sess.state = def.createState(f); sess.lastResult = null; sess.lastScoredRevision = null; return sess; }

  /* ---------- drafts ---------- */
  function memStore() { var m = {}; return { getItem: function (k) { return k in m ? m[k] : null; }, setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; } }; }
  function defaultStore() { try { var g = typeof window !== 'undefined' ? window : globalThis; if (g.localStorage) return g.localStorage; } catch (e) {} return memStore(); }
  function draftKey(id) { return DRAFT_PREFIX + id; }
  function archiveKey(id) { return draftKey(id) + ':archive'; }
  function serialize(def, sess) { return JSON.stringify({ schema: DRAFT_SCHEMA, labId: def.id, fixtureSig: sess.fixtureSig, revision: sess.state.revision, rubricVersion: def.rubricVersion, savedAt: new Date().toISOString(), session: sess }); }
  // Compare-and-set on the revision. `expected` is the stored revision this session last synced with (mount tracks it; -1 = no draft
  // seen); when omitted it is the session's own revision. If the stored draft is at a HIGHER revision than expected (another tab saved
  // first), the stored draft is left untouched, this session's copy is archived (not applied) and { conflict: true, storedRevision } is
  // returned; the caller adopts the stored draft (mount does this through load()). Using the synced revision, not the current one, lets
  // reset / equivalent-task (which legitimately restart at revision 0) save without tripping the check. An unreadable stored value is no conflict.
  function save(def, sess, store, expected) {
    def = resolve(def); store = store || defaultStore();
    try {
      var cur = null; try { var prev = JSON.parse(store.getItem(draftKey(def.id)) || 'null'); if (prev && typeof prev.revision === 'number') cur = prev.revision; } catch (e) { cur = null; }
      var base = typeof expected === 'number' ? expected : sess.state.revision;
      if (cur !== null && cur > base) {
        archive(def, store, serialize(def, sess), 'superseded: a newer draft (revision ' + cur + ') was saved in another tab; this older copy (revision ' + sess.state.revision + ') was not applied', true);
        return { ok: true, conflict: true, storedRevision: cur, revision: sess.state.revision };
      }
      store.setItem(draftKey(def.id), serialize(def, sess)); return { ok: true };
    }
    catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }
  function archive(def, store, raw, reason, keepDraft) {
    var list = []; try { list = JSON.parse(store.getItem(archiveKey(def.id)) || '[]'); if (!Array.isArray(list)) list = []; } catch (e) { list = []; }
    list.push({ archivedAt: new Date().toISOString(), reason: reason, raw: raw });
    try { store.setItem(archiveKey(def.id), JSON.stringify(list.slice(-MAX_ARCHIVE))); if (!keepDraft) store.removeItem(draftKey(def.id)); } catch (e) {}
  }
  // outcome: 'fresh' | 'resumed' | 'archived' (corrupt or incompatible draft moved to the archive, never applied)
  function load(def, store) {
    def = resolve(def); store = store || defaultStore(); var raw = null, d;
    try { raw = store.getItem(draftKey(def.id)); } catch (e) { return { session: newSession(def, 0), outcome: 'fresh', error: String(e && e.message || e) }; }
    if (raw === null || raw === undefined) return { session: newSession(def, 0), outcome: 'fresh' };
    try {
      d = JSON.parse(raw); var s = d && d.session, st = s && s.state;
      if (!d || d.schema !== DRAFT_SCHEMA || d.labId !== def.id || !s || !st || typeof s.seed !== 'number' || typeof st.revision !== 'number' || !Array.isArray(s.attempts)) throw new Error('unrecognised draft shape');
      if (d.rubricVersion !== def.rubricVersion) throw new Error('rubric ' + d.rubricVersion + ' does not match ' + def.rubricVersion);
      var cur = def.createFixture(s.seed);
      if (d.fixtureSig !== cur.sig || s.fixtureSig !== cur.sig || !s.fixture || s.fixture.sig !== cur.sig || s.fixture.hash !== cur.hash) throw new Error('fixture signature ' + d.fixtureSig + ' does not match ' + cur.sig);
      var probe = def.createState(cur); if (Object.keys(probe).sort().join() !== Object.keys(st).sort().join()) throw new Error('state shape changed');
      return { session: s, outcome: 'resumed' };
    } catch (e) { archive(def, store, raw, String(e && e.message || e)); return { session: newSession(def, 0), outcome: 'archived', reason: String(e && e.message || e) }; }
  }
  function readArchive(def, store) { def = resolve(def); store = store || defaultStore(); try { return JSON.parse(store.getItem(archiveKey(def.id)) || '[]'); } catch (e) { return []; } }

  /* ---------- receipts (schema 3, same fields as scorelab.js makeReceipt) ---------- */
  function makeReceipt(def, result, now) {
    def = resolve(def);
    var rec = { schema: RECEIPT_SCHEMA, id: def.id, rubricVersion: result.rubricVersion, at: now || result.submittedAt, passed: result.status === 'passed', score: result.total, total: 100, status: result.status,
      attemptId: result.attemptId, stateRevision: result.stateRevision, fixtureHash: result.fixtureHash, criticalFailures: result.criticalFailures.map(function (c) { return c.code; }),
      checks: result.objectives.map(function (o) { var c = { name: o.label, ok: o.points === o.max, points: o.points, max: o.max, feedbackCode: o.feedbackCode }; if (o.manual) c.selfReported = true; return c; }) };
    if (result.manualEvidence) rec.manualEvidence = clone(result.manualEvidence);   // present only for labs with manual evidence
    return rec;
  }

  /* ---------- UI ---------- */
  var CSS = '.scorelab{max-width:100%;box-sizing:border-box;overflow-wrap:anywhere}.scorelab *{box-sizing:border-box;max-width:100%}.scorelab button{min-height:44px;margin:2px;padding:6px 10px;font:inherit}' +
    '.scorelab table{width:100%;table-layout:fixed;border-collapse:collapse}.scorelab th,.scorelab td{border:1px solid #999;padding:4px;vertical-align:top;overflow-wrap:anywhere;word-break:break-word;font-size:.9em}' +
    '.scorelab input,.scorelab select,.scorelab textarea{max-width:100%}.scorelab .sl-stale{font-weight:bold;color:#7a2e00}.scorelab #sl-bar,.scorelab .sl-bar{display:flex;flex-wrap:wrap;align-items:center;gap:4px}';
  function mount(el, defOrId, options) {
    var def = resolve(defOrId); options = options || {}; var doc = el.ownerDocument || document, store = options.storage || defaultStore(), loaded = load(def, store), sess = loaded.session, notice = '';
    if (loaded.outcome === 'archived') notice = 'A saved draft did not match this lab version, so it was archived (not applied) and a fresh task was started.';
    else if (loaded.outcome === 'resumed') notice = 'Resumed your last draft (revision ' + sess.state.revision + ').';
    function h(tag, attrs, kids) {
      var n = doc.createElement(tag);
      Object.keys(attrs || {}).forEach(function (a) { var v = attrs[a]; if (a === 'text') n.textContent = v; else if (a.slice(0, 2) === 'on') n.addEventListener(a.slice(2), v); else if (v === true) n.setAttribute(a, ''); else if (v !== false && v !== null && v !== undefined) n.setAttribute(a, v); });
      (kids || []).forEach(function (x) { if (x) n.appendChild(x); }); return n;
    }
    if (!doc.getElementById('sl-kit-style')) { var st = h('style', { id: 'sl-kit-style' }); st.textContent = CSS; (doc.head || doc.documentElement).appendChild(st); }
    el.textContent = ''; el.classList.add('scorelab');
    var big = typeof window !== 'undefined' && window.innerHeight >= 700 && window.innerWidth >= 700;
    // DOM ids are scoped per lab (sl-<part>-<labId>) so two labs on one page never share an id (lesson 41: dynamics + balance).
    // Lab-owned controls keep their own prefixes; the ids here are the only ones the kit generates.
    function sid(part) { return 'sl-' + part + '-' + def.id; }
    function byId(fid) { return fid ? el.querySelector('[id="' + fid + '"]') : null; }   // focus restore searches this lab's mount only
    function focusedId() { var ae = doc.activeElement; return ae && ae.id && el.contains(ae) ? ae.id : null; }
    var head = h('header', {}, [h('h2', { id: sid('title'), text: def.title })]);
    var brief = h('p', { id: sid('brief') }), evalNote = h('p', { id: sid('eval'), text: 'How this is evaluated: ' + def.evaluation + '.' });
    var noticeEl = h('p', { id: sid('notice'), role: 'status', 'aria-live': 'polite' });
    var ctl = h('section', { id: sid('controls'), 'aria-label': 'Lab controls' });
    var results = h('section', { id: sid('results'), 'aria-label': 'Score results', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'false' });
    var hist = h('section', { id: sid('history'), 'aria-label': 'Attempt history' });
    var bar = h('div', { id: sid('bar'), class: 'sl-bar', role: 'group', 'aria-label': 'Lab actions', style: (big ? 'position:sticky;bottom:0;' : '') + 'background:#fff;border-top:1px solid #999;padding:6px;z-index:5' });
    [head, brief, evalNote, noticeEl, ctl, results, hist, bar].forEach(function (n) { el.appendChild(n); });

    function setNotice(t) { notice = t; noticeEl.textContent = t; }
    // Compare-and-set: another tab saved a newer draft first. Our older copy is archived by save(); adopt the stored draft and say so.
    // synced = the stored revision this tab last loaded or wrote (-1 when no draft was seen).
    var synced = loaded.outcome === 'resumed' ? sess.state.revision : -1;
    function persist() {
      var r = save(def, sess, store, synced);
      if (r.conflict) {
        var older = r.revision, l = load(def, store); sess = l.session; synced = l.outcome === 'resumed' ? sess.state.revision : -1;
        setNotice(l.outcome === 'archived' ? 'A saved draft did not match this lab version, so it was archived (not applied) and a fresh task was started.'
          : 'Another tab saved a newer draft (revision ' + sess.state.revision + '). Your older copy (revision ' + older + ') was archived and not applied; the newer draft is loaded.');
        return false;
      }
      if (!r.ok) { setNotice('Draft could not be saved (' + r.error + '). Your work is still on screen; free storage space and edit again.'); return false; }
      synced = sess.state.revision; return true;
    }
    function stale() { return isStale(sess); }
    function dispatch(action) {
      try { edit(def, sess, action); } catch (e) { setNotice('That change was not applied: ' + String(e && e.message || e)); render(); return false; }
      persist(); render(); return true;
    }
    function renderBar() {
      bar.textContent = '';
      bar.appendChild(h('button', { type: 'button', id: sid('score'), text: 'Score Lab', onclick: doScore }));
      bar.appendChild(h('span', { id: sid('stale'), role: 'note', class: 'sl-stale', text: stale() ? 'STALE: edited after scoring (scored revision ' + sess.lastScoredRevision + ', now ' + sess.state.revision + '). Score again.' : '' }));
      bar.appendChild(h('button', { type: 'button', id: sid('submit'), disabled: !(sess.lastResult && sess.lastResult.status === 'passed' && !stale()), text: 'Submit receipt', onclick: doSubmit }));
      bar.appendChild(h('button', { type: 'button', id: sid('revise'), text: 'Revise this attempt', onclick: function () { revise(sess); persist(); setNotice('Revising: your work is kept; attempt ' + sess.attemptNo + ' started.'); render(); } }));
      bar.appendChild(h('button', { type: 'button', id: sid('transfer'), text: 'Try an equivalent task', onclick: function () { sess = transfer(def, sess); persist(); setNotice('New equivalent task (different values). Earlier attempts are kept.'); render(); } }));
      bar.appendChild(h('button', { type: 'button', id: sid('reset'), text: 'Reset to starting state', onclick: function () { reset(def, sess); persist(); setNotice('Reset: the starting state of this task was restored. Attempt history is kept.'); render(); } }));
    }
    function renderResults() {
      results.textContent = ''; var r = sess.lastResult;
      if (!r) { results.appendChild(h('p', { text: 'No score yet. Score Lab evaluates your current state without changing it.' })); return; }
      results.appendChild(h('h3', { text: 'Result: ' + (r.status === 'unscorable' ? 'unscorable (not a zero)' : r.total + '/100, ' + r.status) + (stale() ? ' (STALE)' : '') }));
      if (stale()) results.appendChild(h('p', { id: sid('banner'), role: 'note', class: 'sl-stale', text: 'This result is for revision ' + r.stateRevision + '; you have edited since. Score again for current feedback.' }));
      results.appendChild(h('p', { text: 'Rubric ' + r.rubricVersion + ', revision ' + r.stateRevision + ', pass mark ' + r.passMark + ', evaluated by ' + r.evaluation + '.' }));
      if (r.status === 'unscorable') results.appendChild(h('p', { id: sid('unscorable'), text: 'Could not evaluate: ' + r.reason }));
      if (r.criticalFailures.length) { var cu = h('ul', { id: sid('critical'), 'aria-label': 'Critical failures' }); r.criticalFailures.forEach(function (c) { cu.appendChild(h('li', { 'data-code': c.code, text: 'Critical: ' + c.feedback })); }); results.appendChild(cu); }
      var tb = h('tbody');
      r.objectives.forEach(function (o) {
        tb.appendChild(h('tr', { 'data-obj': o.id, 'data-code': o.feedbackCode }, [h('th', { scope: 'row', text: o.label }), h('td', { text: r.status === 'unscorable' ? 'n/a' : o.points + '/' + o.max }), h('td', { text: o.observed }), h('td', { text: o.expected }), h('td', { text: '[' + o.feedbackCode + '] ' + o.feedback })]));
      });
      var th = ['Objective', 'Points', 'Observed', 'Expected', 'Feedback'].map(function (t) { return h('th', { scope: 'col', text: t }); });
      results.appendChild(h('table', { id: sid('table') }, [h('caption', { text: 'Per-objective feedback' }), h('thead', {}, [h('tr', {}, th)]), tb]));
    }
    function renderHistory() {
      hist.textContent = ''; hist.appendChild(h('h3', { text: 'Attempt history' }));
      if (!sess.attempts.length) { hist.appendChild(h('p', { text: 'No scored attempts yet.' })); return; }
      var ol = h('ol', {}); sess.attempts.forEach(function (a) { ol.appendChild(h('li', { text: a.attemptId + ' (' + a.retryMode + ') rev ' + a.stateRevision + ': ' + (a.total === null ? 'unscorable' : a.total + '/100') + ' ' + a.status + ', rubric ' + a.rubricVersion })); }); hist.appendChild(ol);
    }
    function doScore() { scoreSession(def, sess); persist(); var fid = focusedId(); renderBar(); renderResults(); renderHistory(); var n = byId(fid); if (n && n.focus) n.focus(); }   // never mutates state, never starts audio; focus stays on the button
    function doSubmit() { var rec = makeReceipt(def, sess.lastResult); if (options.onResult) options.onResult(sess.lastResult, rec); setNotice('Receipt saved for revision ' + rec.stateRevision + '.'); }
    function render() {
      var fid = focusedId();
      brief.textContent = def.task(sess.fixture);
      ctl.textContent = ''; if (typeof def.controls === 'function') def.controls(ctl, sess.state, { dispatch: dispatch, fixture: sess.fixture, state: sess.state, doc: doc, h: h, labId: def.id });
      renderBar(); renderResults(); renderHistory(); noticeEl.textContent = notice;
      var n = byId(fid); if (n && n.focus) n.focus();
    }
    render();
    return { get session() { return sess; }, def: def, render: render, destroy: function () { el.textContent = ''; } };
  }

  return { DRAFT_PREFIX: DRAFT_PREFIX, DRAFT_SCHEMA: DRAFT_SCHEMA, RECEIPT_SCHEMA: RECEIPT_SCHEMA, register: register, get: get, byLesson: byLesson, list: list,
    score: score, newSession: newSession, edit: edit, scoreSession: scoreSession, recordScore: recordScore, isStale: isStale, revise: revise, transfer: transfer, reset: reset,
    save: save, load: load, readArchive: readArchive, draftKey: draftKey, archiveKey: archiveKey, memStore: memStore, makeReceipt: makeReceipt, mount: mount };
});
