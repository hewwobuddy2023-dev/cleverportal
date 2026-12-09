/* AcademySearch: client-side lesson search. UMD, no dependencies.
 * Indexed text: lesson titles, legacy module, section headings, objective text, aliases,
 * glossary terms (+definitions) and lesson prose (body/detail/lecture/worked/assignment).
 * NEVER indexed: questions, examQuestions, options, correct answers, explanations.
 * Usage: const s = AcademySearch.create({course, curriculum}); s.query('compressor')
 * curriculum is optional (omit it for a small index without body-text tokens). */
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

  function create(src) {
    var course = src.course, cur = src.curriculum || [];
    var legacy = {}; cur.forEach(function (l) { legacy[l.id] = l; });
    var stages = {}; course.stages.forEach(function (s) { stages[s.id] = s; });
    var docs = course.lessonOrder.map(function (id) {
      var L = course.lessons[id], leg = legacy[id] || {};
      var terms = [L.title].concat(L.headings || []);            // exact-term pool
      var gl = Object.keys(L.glossary || {});
      var d = {
        id: id, stageId: L.stageId, title: L.title, minutes: L.minutes, required: L.required,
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
    function query(q, opts) {
      opts = opts || {};
      var nq = norm(q); if (!nq) return [];
      var rawToks = nq.split(' ').filter(function (t) { return t && !STOP[t]; });
      if (!rawToks.length) return [];
      var toks = rawToks.map(stem), out = [];
      docs.forEach(function (d) {
        if (opts.stageId && d.stageId !== opts.stageId) return;
        if (opts.requiredOnly && !d.required) return;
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
        out.push({
          lessonId: d.id, stageId: d.stageId, title: clip(d.title, 80),
          stageTitle: clip(stages[d.stageId].title, 60), required: d.required, minutes: d.minutes,
          objective: clip(pickObjective(d, toks), 140), snippet: pickSnippet(d, toks),
          matchedOn: how, score: Math.round(score * 10) / 10
        });
      }
      out.sort(function (a, b) { return b.score - a.score || (a.lessonId < b.lessonId ? -1 : 1); });
      return out.slice(0, opts.limit || 20);
    }
    // text that is searchable, exposed so tests can prove no answer keys are in it
    function indexedText() { return docs.map(function (d) { return [d.terms.join(' | '), d.aliases.join(' | '), d.objectives.map(function (o) { return o.text; }).join(' | '), d.sentences.join(' | ')].join(' || '); }); }
    return { query: query, size: docs.length, indexedText: indexedText, normalize: norm };
  }

  var shared = null;
  return {
    create: create,
    init: function (src) { shared = create(src); return shared; },
    query: function (q, o) { if (!shared) throw new Error('AcademySearch.init({course, curriculum}) first'); return shared.query(q, o); }
  };
});
