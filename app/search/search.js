/* AcademySearch: client-side lesson search. UMD, no dependencies.
 * Indexed text: lesson titles, legacy module, section headings, objective text, aliases,
 * glossary terms (+definitions) and lesson prose (body/detail/lecture/worked/assignment).
 * NEVER indexed: questions, examQuestions, options, correct answers, explanations.
 * Usage: const s = AcademySearch.create({course, curriculum}); s.query('compressor')
 * curriculum is optional (omit it for a small index without body-text tokens).
 *
 * Facets / pagination (additive; query(q, opts) is unchanged for existing callers):
 *   opts.stageId (string) | opts.stages (array)   stage facet
 *   opts.requiredOnly (bool, legacy) | opts.track  'required' | 'elective' | 'all'
 *   opts.lessonTypes (array)                       'lab' | 'demo' | 'reading' | 'lesson'
 *   page(q, opts) -> {results, total, facets, nextCursor, cursor}
 *      opts.pageSize (default 20), opts.cursor (from a previous page / bookmark()).
 *      Keyset cursor "score|lessonId|queryHash": survives index edits and returns the
 *      results strictly after the bookmarked item. A cursor made for another query is ignored (starts at top).
 *      facets = {stage:{id:n}, track:{required:n,elective:n}, type:{t:n}}; each facet's counts ignore that
 *      facet's own filter so the UI can show what selecting another value would give.
 *   bookmark(q, result) -> cursor string that resumes right after that result. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AcademySearch = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var PROSE = ['body', 'detail', 'lecture', 'worked', 'assignment', 'exercise']; // whitelist; no question fields
  var STOP = {}; 'a an and are as at be by for from how in is it of on or the to with your you this that into'.split(' ').forEach(function (w) { STOP[w] = 1; });

  function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/[–—]/g, '-').replace(/[^a-z0-9#+\/\- ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function stem(w) { return w.length > 4 && /[^s]s$/.test(w) ? w.slice(0, -1) : w; }
  function words(s) { return norm(s).split(/[ \/\-]+/).filter(function (w) { return w && !STOP[w]; }).map(stem); }
  function clip(s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; }
  function sents(t) { return String(t || '').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).filter(Boolean); }

  // lesson type facet derived from content: has a lab -> 'lab'; legacy demo -> 'demo'; reading task -> 'reading'
  function lessonType(L, leg) {
    if ((L.labs || []).length) return 'lab';
    if (leg && leg.demo) return 'demo';
    if (leg && leg.reading_task) return 'reading';
    return 'lesson';
  }
  function qhash(s) { var h = 5381, i; for (i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); }

  function create(src) {
    var course = src.course, cur = src.curriculum || [];
    var legacy = {}; cur.forEach(function (l) { legacy[l.id] = l; });
    var stages = {}; course.stages.forEach(function (s) { stages[s.id] = s; });
    var docs = course.lessonOrder.map(function (id) {
      var L = course.lessons[id], leg = legacy[id] || {};
      var terms = [L.title].concat(L.headings || []);            // exact-term pool
      var gl = Object.keys(L.glossary || {});
      var d = {
        id: id, lessonType: lessonType(L, leg), stageId: L.stageId, title: L.title, minutes: L.minutes, required: L.required,
        terms: terms.map(norm).concat(gl.map(norm)),
        aliases: (L.aliases || []).map(norm),
        objectives: L.objectives || [],
        objTokens: {}, bodyTokens: {}, sentences: []
      };
      d.objectives.forEach(function (o) { words(o.text).forEach(function (w) { d.objTokens[w] = 1; }); });
      gl.forEach(function (g) { d.sentences.push(g + ': ' + L.glossary[g]); });
      PROSE.forEach(function (f) { sents(leg[f]).forEach(function (s) { d.sentences.push(s); }); });
      d.sentences.forEach(function (s) { words(s).forEach(function (w) { d.bodyTokens[w] = 1; }); });
      words(L.title + ' ' + (L.headings || []).join(' ') + ' ' + gl.join(' ')).forEach(function (w) { d.bodyTokens[w] = 1; });
      return d;
    });

    // score one query token against one doc; returns {s, how}
    function tokenScore(d, q, qs) {
      var best = { s: 0, how: '' }, i, t;
      function up(s, how) { if (s > best.s) best = { s: s, how: how }; }
      for (i = 0; i < d.terms.length; i++) {
        t = d.terms[i];
        if (t === q) up(100, 'term');
        else if ((' ' + t + ' ').indexOf(' ' + q + ' ') >= 0 || words(t).indexOf(qs) >= 0) up(90, 'term');
        else if (q.length >= 2 && t.split(/[ \/\-]+/).some(function (w) { return w.indexOf(q) === 0; })) up(60, 'prefix');
      }
      for (i = 0; i < d.aliases.length; i++) {
        t = d.aliases[i];
        if (t === q || words(t).indexOf(qs) >= 0 && t.split(' ').length === 1) up(50, 'alias');
        else if (q.length >= 2 && t.split(/[ \/\-]+/).some(function (w) { return w.indexOf(q) === 0; })) up(40, 'alias');
        else if (words(t).indexOf(qs) >= 0) up(35, 'alias');
      }
      if (d.objTokens[qs]) up(22, 'objective');
      if (d.bodyTokens[qs]) up(10, 'body');
      else if (q.length >= 4) for (var w in d.bodyTokens) if (w.indexOf(q) === 0) { up(6, 'body'); break; }
      return best;
    }

    function pickObjective(d, toks) {
      var best = d.objectives[0], bs = -1;
      d.objectives.forEach(function (o) { var ws = words(o.text), s = toks.filter(function (t) { return ws.some(function (w) { return w.indexOf(t) === 0; }); }).length; if (s > bs) { bs = s; best = o; } });
      return best ? best.text : '';
    }
    function pickSnippet(d, toks) {
      var best = '', bs = 0;
      d.sentences.forEach(function (s) { var ws = words(s), sc = toks.filter(function (t) { return ws.some(function (w) { return w.indexOf(t) === 0; }); }).length; if (sc > bs) { bs = sc; best = s; } });
      return clip(best || d.sentences[0] || d.title, 140);
    }

    // whole-query phrase match (handles 'hi-hat roll', 'circle of fifths'); only for multi-word / hyphenated queries
    function phrase(d, nq) {
      if (nq.indexOf(' ') < 0 && nq.indexOf('-') < 0) return { s: 0 };
      var i, t, has = function (h) { return (' ' + h.replace(/[\/\-]/g, ' ') + ' ').indexOf(' ' + nq.replace(/[\/\-]/g, ' ') + ' ') >= 0; };
      for (i = 0; i < d.terms.length; i++) if (d.terms[i] === nq) return { s: 110, how: 'term' };
      for (i = 0; i < d.aliases.length; i++) if (d.aliases[i] === nq) return { s: 55, how: 'alias' };
      for (i = 0; i < d.terms.length; i++) if (has(d.terms[i])) return { s: 90, how: 'term' };
      for (i = 0; i < d.aliases.length; i++) if (has(d.aliases[i])) return { s: 45, how: 'alias' };
      return { s: 0 };
    }
    // all matches (unfiltered, unsorted-limit) as {d, item}
    function matchAll(q) {
      var nq = norm(q); if (!nq) return [];
      var rawToks = nq.split(' ').filter(function (t) { return t && !STOP[t]; });
      if (!rawToks.length) return [];
      var toks = rawToks.map(stem), out = [];
      docs.forEach(function (d) {
        var total = 0, how = '', ok = true, ph = phrase(d, nq);
        if (ph.s) { push(d, ph.s + (norm(d.title).indexOf(nq) >= 0 ? 20 : 0), ph.how); return; }
        for (var i = 0; i < toks.length; i++) {
          var r = tokenScore(d, rawToks[i], toks[i]);
          if (!r.s) { ok = false; break; }
          total += r.s; if (!how || r.s > 0 && how === '') how = r.how;
          if (i === 0) how = r.how;
        }
        if (!ok) return;
        var score = total / toks.length;
        if (toks.length > 1 && norm(d.title).indexOf(nq) >= 0) score += 20;
        push(d, score, how);
      });
      function push(d, score, how) {
        if (d.required) score += 1; // core beats elective on ties
        out.push({ d: d, item: {
          lessonId: d.id, stageId: d.stageId, title: clip(d.title, 80),
          stageTitle: clip(stages[d.stageId].title, 60), required: d.required, minutes: d.minutes,
          objective: clip(pickObjective(d, toks), 140), snippet: pickSnippet(d, toks),
          matchedOn: how, score: Math.round(score * 10) / 10
        } });
      }
      out.sort(function (a, b) { return b.item.score - a.item.score || (a.item.lessonId < b.item.lessonId ? -1 : 1); });
      return out;
    }
    function facetFilter(opts, skip) {
      var st = opts.stages ? [].concat(opts.stages) : (opts.stageId ? [opts.stageId] : null);
      var track = opts.track || (opts.requiredOnly ? 'required' : 'all');
      var types = opts.lessonTypes && opts.lessonTypes.length ? [].concat(opts.lessonTypes) : null;
      return function (d) {
        if (skip !== 'stage' && st && st.indexOf(d.stageId) < 0) return false;
        if (skip !== 'track' && track !== 'all' && (track === 'required' ? !d.required : d.required)) return false;
        if (skip !== 'type' && types && types.indexOf(d.lessonType) < 0) return false;
        return true;
      };
    }
    function query(q, opts) {
      opts = opts || {};
      var f = facetFilter(opts);
      return matchAll(q).filter(function (m) { return f(m.d); }).map(function (m) { return m.item; }).slice(0, opts.limit || 20);
    }
    function cursorOf(q, item) { return item.score + '|' + item.lessonId + '|' + qhash(norm(q)); }
    function after(item, c) { return item.score < c.score || (item.score === c.score && item.lessonId > c.id); }
    function parseCursor(q, cur) {
      if (!cur || typeof cur !== 'string') return null;
      var p = cur.split('|'), sc = Number(p[0]);
      if (p.length !== 3 || !isFinite(sc) || !p[1] || p[2] !== qhash(norm(q))) return null;
      return { score: sc, id: p[1] };
    }
    function page(q, opts) {
      opts = opts || {};
      var all = matchAll(q), size = Math.max(1, Math.min(100, opts.pageSize || 20));
      var facets = { stage: {}, track: { required: 0, elective: 0 }, type: {} };
      all.forEach(function (m) {
        if (facetFilter(opts, 'stage')(m.d)) facets.stage[m.d.stageId] = (facets.stage[m.d.stageId] || 0) + 1;
        if (facetFilter(opts, 'track')(m.d)) facets.track[m.d.required ? 'required' : 'elective']++;
        if (facetFilter(opts, 'type')(m.d)) facets.type[m.d.lessonType] = (facets.type[m.d.lessonType] || 0) + 1;
      });
      var f = facetFilter(opts), hits = all.filter(function (m) { return f(m.d); }).map(function (m) { m.item.lessonType = m.d.lessonType; return m.item; }); // page() results add lessonType; query() shape is unchanged
      var c = parseCursor(q, opts.cursor), start = 0;
      if (c) { while (start < hits.length && !after(hits[start], c)) start++; }
      var results = hits.slice(start, start + size), end = start + results.length;
      return { results: results, total: hits.length, facets: facets,
        cursor: c ? opts.cursor : null,
        nextCursor: end < hits.length && results.length ? cursorOf(q, results[results.length - 1]) : null };
    }
    function bookmark(q, result) { return result && result.lessonId != null ? cursorOf(q, result) : null; }
    // text that is searchable, exposed so tests can prove no answer keys are in it
    function indexedText() { return docs.map(function (d) { return [d.terms.join(' | '), d.aliases.join(' | '), d.objectives.map(function (o) { return o.text; }).join(' | '), d.sentences.join(' | ')].join(' || '); }); }
    return { query: query, page: page, bookmark: bookmark, size: docs.length, indexedText: indexedText, normalize: norm };
  }

  var shared = null;
  return {
    create: create,
    init: function (src) { shared = create(src); return shared; },
    query: function (q, o) { if (!shared) throw new Error('AcademySearch.init({course, curriculum}) first'); return shared.query(q, o); },
    page: function (q, o) { if (!shared) throw new Error('AcademySearch.init({course, curriculum}) first'); return shared.page(q, o); },
    bookmark: function (q, r) { if (!shared) throw new Error('AcademySearch.init({course, curriculum}) first'); return shared.bookmark(q, r); }
  };
});
