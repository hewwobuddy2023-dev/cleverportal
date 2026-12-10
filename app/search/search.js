/* AcademySearch: client-side lesson search. UMD, no dependencies.
 * Indexed text: lesson titles, legacy module, section headings, objective text, aliases,
 * glossary terms (+definitions), derived headings (demo/resource titles) and lesson prose
 * (body/detail/lecture/worked/assignment/exercise).
 * NEVER indexed: questions, examQuestions, options, correct answers, explanations.
 * Usage: const s = AcademySearch.create({course, curriculum, glossary}); s.query('compressor')
 * curriculum and glossary are optional. glossary is the parsed app/data/glossary.json
 * ({glossary:{lessonId:[{term,definition,...}]}, headings:{lessonId:[{heading,...}]}}); without it the
 * course.json glossary/headings (legacy pilot content) are still indexed. Omitting curriculum gives a
 * small index without body-text tokens.
 *
 * Facets / pagination (additive; query(q, opts) is unchanged for existing callers):
 *   opts.stageId (string) | opts.stages (array)   stage facet
 *   opts.requiredOnly (bool, legacy) | opts.track  'required' | 'elective' | 'all'
 *   opts.lessonTypes (array)                       'lab' | 'demo' | 'reading' | 'lesson'
 *   opts.match (string | array)                    'glossary' (hit on a glossary term) | 'lesson' (any other hit)
 *   page(q, opts) -> {results, total, facets, nextCursor, cursor}
 *      opts.pageSize (default 20), opts.cursor (from a previous page / bookmark()).
 *      Keyset cursor "score|lessonId|queryHash": survives index edits and returns the
 *      results strictly after the bookmarked item. A cursor made for another query is ignored (starts at top).
 *      facets = {stage:{id:n}, track:{required:n,elective:n}, type:{t:n}, match:{glossary:n,lesson:n}};
 *      each facet's counts ignore that facet's own filter so the UI can show what selecting another value would give.
 *   bookmark(q, result) -> cursor string that resumes right after that result.
 * Scope (T-15): opts.scope 'all' (default) | 'stage' (opts.scopeStageId) | 'lesson' (opts.scopeLessonId) | 'notes'.
 *   'stage'/'lesson' filter hits and facet counts to the given context; a missing context gives no hits.
 *   'notes' searches opts.notes ([{target, text}], the learner's own notes) and returns one note hit per lesson
 *   (matchedOn 'note', no facets, no cursor). query() and page() both honour it.
 * Glossary hits: matchedOn === 'glossary' and snippet === 'Glossary: <term>: <definition>' (clipped to 140).
 * Video text (T-28): opts-free. create({..., video}) with video = [{lessonId, segments:[{id, transcript:[{t,text}]}]}]
 * (the parsed content/video/lesson-NN.json files). Only transcript[].text is indexed, never checkpoints, items,
 * options or answers. These are text lesson segments written for the course, NOT real video transcripts, so a
 * video hit's snippet is prefixed 'Text lesson segment (not a transcript): '. matchedOn === 'video' when the
 * best token match is in that text. Video hits count under facets.match.lesson (lesson text).
 * matchedOn values: term | prefix | alias | objective | body | glossary | heading | video. */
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
  function glossarySnippet(e) { return clip('Glossary: ' + e.term + ': ' + e.definition, 140); }
  var VIDEO_LABEL = 'Text lesson segment (not a transcript): ';

  function create(src) {
    var course = src.course, cur = src.curriculum || [];
    var gsrc = src.glossary || {}, gmap = gsrc.glossary || {}, hmap = gsrc.headings || {};
    var legacy = {}; cur.forEach(function (l) { legacy[l.id] = l; });
    var stages = {}; course.stages.forEach(function (s) { stages[s.id] = s; });
    // T-28: transcript text of text lesson segments only (never checkpoints, items, options or answers)
    var vmap = {};
    (src.video || []).forEach(function (v) {
      if (!v || !Array.isArray(v.segments)) return;
      v.segments.forEach(function (seg) {
        var lid = String((seg && (seg.lessonId || v.lessonId)) || '');
        if (!seg || !course.lessons[lid] || !Array.isArray(seg.transcript)) return;
        seg.transcript.forEach(function (e) {
          var txt = e && typeof e.text === 'string' ? e.text.trim() : '';
          if (txt) (vmap[lid] = vmap[lid] || []).push({ s: txt, seg: String(seg.id || '') });
        });
      });
    });
    var docs = course.lessonOrder.map(function (id) {
      var L = course.lessons[id], leg = legacy[id] || {};
      // glossary: course.json (pilot) entries first, then derived entries from glossary.json; first term wins
      var seenG = {}, gEntries = [];
      Object.keys(L.glossary || {}).map(function (g) { return { term: g, definition: L.glossary[g] }; })
        .concat((gmap[id] || []).filter(function (e) { return e && e.term && e.definition; }))
        .forEach(function (e) { var k = norm(e.term); if (k && !seenG[k]) { seenG[k] = 1; gEntries.push(e); } });
      var terms = [L.title].concat(L.headings || []);            // exact-term pool
      var titleN = norm(L.title), seenT = {}; terms.forEach(function (t) { seenT[norm(t)] = 1; });
      var hs = [];                                               // derived headings (demo/resource titles): lower weight
      (hmap[id] || []).forEach(function (h) { var k = norm(h && h.heading); if (k && !seenT[k]) { seenT[k] = 1; hs.push(h.heading); } });
      var d = {
        id: id, lessonType: lessonType(L, leg), stageId: L.stageId, title: L.title, minutes: L.minutes, required: L.required,
        terms: terms.map(norm),
        gterms: gEntries.map(function (e) { return { t: norm(e.term), e: e }; }),
        hterms: hs.map(norm),
        aliases: (L.aliases || []).map(norm),
        objectives: L.objectives || [],
        objTokens: {}, bodyTokens: {}, sentences: [], videoTokens: {}, videoSents: vmap[id] || []
      };
      d.objectives.forEach(function (o) { words(o.text).forEach(function (w) { d.objTokens[w] = 1; }); });
      gEntries.forEach(function (e) { d.sentences.push(e.term + ': ' + e.definition); });
      PROSE.forEach(function (f) { sents(leg[f]).forEach(function (s) { d.sentences.push(s); }); });
      d.sentences.forEach(function (s) { words(s).forEach(function (w) { d.bodyTokens[w] = 1; }); });
      d.videoSents.forEach(function (v) { words(v.s).forEach(function (w) { d.videoTokens[w] = 1; }); });
      words(L.title + ' ' + (L.headings || []).join(' ') + ' ' + gEntries.map(function (e) { return e.term; }).join(' ') + ' ' + hs.join(' ')).forEach(function (w) { d.bodyTokens[w] = 1; });
      return d;
    });

    // score one query token against one doc; returns {s, how, ref}
    function tokenScore(d, q, qs) {
      var best = { s: 0, how: '', ref: null }, i, t;
      function up(s, how, ref) { if (s > best.s) best = { s: s, how: how, ref: ref || null }; }
      for (i = 0; i < d.terms.length; i++) {
        t = d.terms[i];
        if (t === q) up(100, 'term');
        else if ((' ' + t + ' ').indexOf(' ' + q + ' ') >= 0 || words(t).indexOf(qs) >= 0) up(90, 'term');
        else if (q.length >= 2 && t.split(/[ \/\-]+/).some(function (w) { return w.indexOf(q) === 0; })) up(60, 'prefix');
      }
      for (i = 0; i < d.gterms.length; i++) {       // glossary terms: just below exact lesson titles/headings
        t = d.gterms[i].t;
        if (t === q) up(95, 'glossary', d.gterms[i].e);
        else if ((' ' + t + ' ').indexOf(' ' + q + ' ') >= 0 || words(t).indexOf(qs) >= 0) up(88, 'glossary', d.gterms[i].e);
        else if (q.length >= 2 && t.split(/[ \/\-]+/).some(function (w) { return w.indexOf(q) === 0; })) up(58, 'glossary', d.gterms[i].e);
      }
      for (i = 0; i < d.hterms.length; i++) {       // derived headings (demo/resource titles): above body text, below aliases
        t = d.hterms[i];
        if (t === q || words(t).indexOf(qs) >= 0) up(45, 'heading');
        else if (q.length >= 3 && t.split(/[ \/\-]+/).some(function (w) { return w.indexOf(q) === 0; })) up(25, 'heading');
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
      if (d.videoTokens[qs]) up(8, 'video');                  // text lesson segments: below body, above prefix-only body
      else if (q.length >= 4) for (var vw in d.videoTokens) if (vw.indexOf(q) === 0) { up(5, 'video'); break; }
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

    // snippet for a video hit: the transcript line with the most query words, labelled as a text lesson segment
    function videoSnippet(d, toks) {
      var best = '', bs = 0;
      d.videoSents.forEach(function (v) { var ws = words(v.s), sc = toks.filter(function (t) { return ws.some(function (w) { return w.indexOf(t) === 0; }); }).length; if (sc > bs) { bs = sc; best = v.s; } });
      return clip(VIDEO_LABEL + (best || d.videoSents[0].s), 140);
    }

    // whole-query phrase match (handles 'hi-hat roll', 'circle of fifths'); only for multi-word / hyphenated queries
    function phrase(d, nq) {
      if (nq.indexOf(' ') < 0 && nq.indexOf('-') < 0) return { s: 0 };
      var i, has = function (h) { return (' ' + h.replace(/[\/\-]/g, ' ') + ' ').indexOf(' ' + nq.replace(/[\/\-]/g, ' ') + ' ') >= 0; };
      for (i = 0; i < d.terms.length; i++) if (d.terms[i] === nq) return { s: 110, how: 'term' };
      for (i = 0; i < d.gterms.length; i++) if (d.gterms[i].t === nq) return { s: 100, how: 'glossary', ref: d.gterms[i].e };
      for (i = 0; i < d.aliases.length; i++) if (d.aliases[i] === nq) return { s: 55, how: 'alias' };
      for (i = 0; i < d.terms.length; i++) if (has(d.terms[i])) return { s: 90, how: 'term' };
      for (i = 0; i < d.gterms.length; i++) if (has(d.gterms[i].t)) return { s: 88, how: 'glossary', ref: d.gterms[i].e };
      for (i = 0; i < d.aliases.length; i++) if (has(d.aliases[i])) return { s: 45, how: 'alias' };
      return { s: 0 };
    }
    // all matches (unfiltered, unsorted-limit) as {d, item, how}
    function matchAll(q) {
      var nq = norm(q); if (!nq) return [];
      var rawToks = nq.split(' ').filter(function (t) { return t && !STOP[t]; });
      if (!rawToks.length) return [];
      var toks = rawToks.map(stem), out = [];
      docs.forEach(function (d) {
        var total = 0, how = '', ref = null, ok = true, ph = phrase(d, nq);
        if (ph.s) { push(d, ph.s + (norm(d.title).indexOf(nq) >= 0 ? 20 : 0), ph.how, ph.ref); return; }
        for (var i = 0; i < toks.length; i++) {
          var r = tokenScore(d, rawToks[i], toks[i]);
          if (!r.s) { ok = false; break; }
          total += r.s;
          if (i === 0) { how = r.how; ref = r.ref; }
        }
        if (!ok) return;
        var score = total / toks.length;
        if (toks.length > 1 && norm(d.title).indexOf(nq) >= 0) score += 20;
        push(d, score, how, ref);
      });
      function push(d, score, how, ref) {
        if (d.required) score += 1; // core beats elective on ties
        out.push({ d: d, how: how, item: {
          lessonId: d.id, stageId: d.stageId, title: clip(d.title, 80),
          stageTitle: clip(stages[d.stageId].title, 60), required: d.required, minutes: d.minutes,
          objective: clip(pickObjective(d, toks), 140),
          snippet: how === 'glossary' && ref ? glossarySnippet(ref) : how === 'video' ? videoSnippet(d, toks) : pickSnippet(d, toks),
          matchedOn: how, score: Math.round(score * 10) / 10
        } });
      }
      out.sort(function (a, b) { return b.item.score - a.item.score || (a.item.lessonId < b.item.lessonId ? -1 : 1); });
      return out;
    }
    // Scope (T-15): opts.scope 'stage' | 'lesson' restricts every hit and facet count to opts.scopeStageId /
    // opts.scopeLessonId (the shell's current context). A missing context matches nothing. 'notes' is handled by
    // notesHits(); any other value means 'all'.
    function scopeOf(opts) { return opts.scope === 'stage' || opts.scope === 'lesson' || opts.scope === 'notes' ? opts.scope : 'all'; }
    // Notes search: a note matches when every query word is a prefix of a word in the note. One hit per lesson,
    // in course order. The snippet is the first sentence of the note that contains the first query word.
    function notesHits(q, opts) {
      var nq = norm(q), toks = nq.split(' ').filter(function (t) { return t && !STOP[t]; }).map(stem);
      if (!toks.length) return [];
      var byNote = {};
      (opts.notes || []).forEach(function (n) {
        var k = String(n && n.target == null ? '' : n.target), text = String(n && n.text || '');
        if (k && text.trim()) (byNote[k] = byNote[k] || []).push(text);
      });
      var out = [];
      docs.forEach(function (d) {
        var texts = byNote[d.id] || [], hit = null;
        texts.forEach(function (text) {
          if (hit) return;
          var ws = words(text);
          if (toks.every(function (qs) { return ws.some(function (w) { return w.indexOf(qs) === 0; }); })) hit = text;
        });
        if (!hit) return;
        var first = toks[0], snip = sents(hit).filter(function (s) { return words(s).some(function (w) { return w.indexOf(first) === 0; }); })[0] || hit;
        out.push({
          lessonId: d.id, stageId: d.stageId, title: clip(d.title, 80), stageTitle: clip(stages[d.stageId].title, 60),
          required: d.required, minutes: d.minutes, lessonType: d.lessonType, objective: '',
          snippet: clip(snip, 140), matchedOn: 'note', score: 1
        });
      });
      return out;
    }
    function notesPage(q, opts) {
      var all = notesHits(q, opts), size = Math.max(1, Math.min(100, opts.pageSize || 20));
      return { results: all.slice(0, size), total: all.length, scope: 'notes',
        facets: { stage: {}, track: { required: 0, elective: 0 }, type: {}, match: { glossary: 0, lesson: 0 } },
        cursor: null, nextCursor: null };
    }
    // filters take a match object m ({d, how, item}); skip names the facet whose own filter is ignored
    function facetFilter(opts, skip) {
      var st = opts.stages ? [].concat(opts.stages) : (opts.stageId ? [opts.stageId] : null);
      var track = opts.track || (opts.requiredOnly ? 'required' : 'all');
      var types = opts.lessonTypes && opts.lessonTypes.length ? [].concat(opts.lessonTypes) : null;
      var match = opts.match ? [].concat(opts.match) : null;
      var scope = scopeOf(opts);
      return function (m) {
        var d = m.d;
        if (scope === 'stage' && d.stageId !== opts.scopeStageId) return false;
        if (scope === 'lesson' && d.id !== opts.scopeLessonId) return false;
        if (skip !== 'stage' && st && st.indexOf(d.stageId) < 0) return false;
        if (skip !== 'track' && track !== 'all' && (track === 'required' ? !d.required : d.required)) return false;
        if (skip !== 'type' && types && types.indexOf(d.lessonType) < 0) return false;
        if (skip !== 'match' && match && match.indexOf(m.how === 'glossary' ? 'glossary' : 'lesson') < 0) return false;
        return true;
      };
    }
    function query(q, opts) {
      opts = opts || {};
      if (scopeOf(opts) === 'notes') return notesHits(q, opts).slice(0, opts.limit || 20);
      var f = facetFilter(opts);
      return matchAll(q).filter(f).map(function (m) { return m.item; }).slice(0, opts.limit || 20);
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
      if (scopeOf(opts) === 'notes') return notesPage(q, opts);
      var all = matchAll(q), size = Math.max(1, Math.min(100, opts.pageSize || 20));
      var facets = { stage: {}, track: { required: 0, elective: 0 }, type: {}, match: { glossary: 0, lesson: 0 } };
      all.forEach(function (m) {
        if (facetFilter(opts, 'stage')(m)) facets.stage[m.d.stageId] = (facets.stage[m.d.stageId] || 0) + 1;
        if (facetFilter(opts, 'track')(m)) facets.track[m.d.required ? 'required' : 'elective']++;
        if (facetFilter(opts, 'type')(m)) facets.type[m.d.lessonType] = (facets.type[m.d.lessonType] || 0) + 1;
        if (facetFilter(opts, 'match')(m)) facets.match[m.how === 'glossary' ? 'glossary' : 'lesson']++;
      });
      var f = facetFilter(opts), hits = all.filter(f).map(function (m) { m.item.lessonType = m.d.lessonType; return m.item; }); // page() results add lessonType; query() shape is unchanged
      var c = parseCursor(q, opts.cursor), start = 0;
      if (c) { while (start < hits.length && !after(hits[start], c)) start++; }
      var results = hits.slice(start, start + size), end = start + results.length;
      return { results: results, total: hits.length, facets: facets,
        cursor: c ? opts.cursor : null,
        nextCursor: end < hits.length && results.length ? cursorOf(q, results[results.length - 1]) : null };
    }
    function bookmark(q, result) { return result && result.lessonId != null ? cursorOf(q, result) : null; }
    // text that is searchable, exposed so tests can prove no answer keys are in it
    function indexedText() { return docs.map(function (d) { return [d.terms.join(' | '), d.gterms.map(function (g) { return g.t; }).join(' | '), d.hterms.join(' | '), d.aliases.join(' | '), d.objectives.map(function (o) { return o.text; }).join(' | '), d.sentences.join(' | '), d.videoSents.map(function (v) { return v.s; }).join(' | ')].join(' || '); }); }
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
