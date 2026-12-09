(function (root, factory) {
  var def = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = def;
  if (root && root.ScoreLabKit && typeof root.ScoreLabKit.register === 'function') root.ScoreLabKit.register(def);
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';
  // Score Lab: instrumental arrangement (lesson 36). Score STRUCTURE only: which role lanes play in which
  // section, where the motif is stated/varied, and how lead/bass overlap is separated. No melodies or drums
  // are written here; the learner programs those in their own DAW.
  var LANES = ['drums', 'bass', 'harmony', 'lead', 'fx'];
  var LANE_LABEL = { drums: 'Drums', bass: 'Bass', harmony: 'Harmony', lead: 'Lead', fx: 'FX' };
  var KINDS = ['register', 'rest', 'density', 'order'];
  var KIND_LABEL = { register: 'register move', rest: 'added rests', density: 'reduced density', order: 'reordered phrase' };
  var SEPS = ['register', 'rhythm'];
  var SEP_LABEL = { register: 'different register', rhythm: 'interlocking rhythm' };
  var N = 8;
  var KEYS = ['C minor', 'A minor', 'F# minor', 'D minor', 'G minor', 'E minor'];
  var WEIGHTS = { motif: 30, variation: 30, constraints: 20, explanation: 20 };

  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return ('00000000' + h.toString(16)).slice(-8); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function count(sec) { return LANES.filter(function (l) { return sec.lanes[l]; }).length; }

  function createFixture(seed) {
    seed = seed | 0;
    var f = {
      id: 'arrangement', seed: seed, sections: N,
      tempo: seed === 0 ? 96 : 84 + (seed * 11) % 44,
      key: KEYS[seed % KEYS.length],
      carrier: seed % 2 === 1 ? 'harmony' : 'lead',
      requireContrast: seed % 3 !== 2,
      introBy: 3, openingMaxLanes: 3, minExplainChars: 40,
      tolerances: 'Motif must be introduced by section 3 and return after at least one section without a statement; opening has at most 3 lanes; no empty section; every lead+bass overlap needs a stated separation.'
    };
    f.hash = hash(JSON.stringify(f));
    f.sig = 'arrangement:' + seed + ':' + f.hash;
    return f;
  }

  function createState(fixture) {
    var sections = [];
    for (var i = 0; i < fixture.sections; i++) {
      var lanes = {}; LANES.forEach(function (l) { lanes[l] = false; });
      sections.push({ lanes: lanes, marker: '', kind: '', sep: '' });
    }
    return {
      revision: 0,
      brief: { carrier: fixture.carrier, requireContrast: fixture.requireContrast, introBy: fixture.introBy, openingMaxLanes: fixture.openingMaxLanes, minExplainChars: fixture.minExplainChars, sections: fixture.sections },
      sections: sections,
      explanation: { text: '', listened: false }
    };
  }

  function edit(state, a) {
    if (!state || !Array.isArray(state.sections)) throw new Error('invalid state');
    if (!a || typeof a !== 'object') throw new Error('invalid action');
    var s = clone(state);
    function sec() {
      var i = a.section;
      if (typeof i !== 'number' || i % 1 !== 0 || i < 0 || i >= s.sections.length) throw new Error('section out of range');
      return s.sections[i];
    }
    switch (a.type) {
      case 'toggle':
        if (LANES.indexOf(a.lane) < 0) throw new Error('unknown lane');
        var c = sec(); c.lanes[a.lane] = !c.lanes[a.lane]; break;
      case 'marker':
        if (['', 'statement', 'variation'].indexOf(a.value) < 0) throw new Error('unknown marker');
        var m = sec(); m.marker = a.value; if (a.value !== 'variation') m.kind = ''; break;
      case 'kind':
        if (['', ].concat(KINDS).indexOf(a.value) < 0) throw new Error('unknown variation kind');
        var k = sec(); k.kind = a.value; if (a.value && k.marker !== 'variation') k.marker = 'variation'; break;
      case 'sep':
        if (['', ].concat(SEPS).indexOf(a.value) < 0) throw new Error('unknown separation');
        sec().sep = a.value; break;
      case 'explain':
        if (typeof a.text !== 'string') throw new Error('text required');
        s.explanation.text = a.text.slice(0, 2000); break;
      case 'listened':
        s.explanation.listened = !!a.value; break;
      default: throw new Error('unknown action ' + a.type);
    }
    s.revision = (state.revision | 0) + 1;
    return s;
  }

  function valid(state) {
    return state && state.brief && Array.isArray(state.sections) && state.sections.length === state.brief.sections &&
      state.sections.every(function (x) { return x && x.lanes && LANES.every(function (l) { return typeof x.lanes[l] === 'boolean'; }); }) &&
      state.explanation && typeof state.explanation.text === 'string';
  }
  function obj(id, pts, observed, expected, code, fb) {
    return { id: id, points: Math.max(0, Math.round(pts)), max: WEIGHTS[id], observed: observed, expected: expected, feedbackCode: code, feedback: fb };
  }
  function sn(i) { return 'section ' + (i + 1); }

  function score(state) {
    if (!valid(state)) return { status: 'unscorable', reason: 'The arrangement data is missing or damaged, so it cannot be scored. Reset the lab and try again.', objectives: [], criticalFailures: [] };
    var b = state.brief, S = state.sections, car = b.carrier, cl = LANE_LABEL[car];
    var cnt = S.map(count), peak = Math.max.apply(null, cnt);
    var live = function (i) { return S[i].lanes[car]; };
    var stmts = [], vars = [], offCarrier = [], crit = [];
    S.forEach(function (x, i) {
      if (x.marker === 'statement' || x.marker === 'variation') { if (!live(i)) offCarrier.push(i); else (x.marker === 'statement' ? stmts : vars).push(i); }
    });

    // 1. introduce and return motif (15 + 15)
    var intro = stmts.filter(function (i) { return i < b.introBy; })[0];
    var ret = -1;
    if (intro !== undefined) stmts.forEach(function (j) { if (ret < 0 && j > intro + 1) { for (var q = intro + 1; q < j; q++) if (S[q].marker !== 'statement') { ret = j; break; } } });
    var mp = (intro !== undefined ? 15 : 0) + (ret >= 0 ? 15 : 0), mfb = [];
    if (intro === undefined) mfb.push('The hook is not introduced early enough. Mark a motif statement in one of the first ' + b.introBy + ' sections, with the ' + cl + ' lane switched on there' + (offCarrier.length ? ' (a marker sits where the ' + cl + ' lane is off)' : '') + '.');
    else mfb.push('The hook is introduced in ' + sn(intro) + '.');
    if (ret < 0) mfb.push(intro === undefined ? 'Once the hook is introduced, let it leave and come back.' : 'The hook never returns. Leave at least one section without a motif statement, then state the motif again so the listener recognises it.');
    else mfb.push('The hook returns in ' + sn(ret) + ' after a departure.');
    var o1 = obj('motif', mp, { introduced: intro === undefined ? null : intro + 1, returned: ret < 0 ? null : ret + 1 }, 'statement in first ' + b.introBy + ' sections, then a return after a gap', mp === 30 ? 'MOTIF_OK' : intro === undefined ? 'MOTIF_NO_INTRO' : 'MOTIF_NO_RETURN', mfb.join(' '));

    // 2. intentional variation (10 present + 10 consistent + 10 contrast)
    var withKind = vars.filter(function (i) { return KINDS.indexOf(S[i].kind) >= 0; });
    var vp = 0, vfb = [], vcode = 'VAR_OK';
    if (withKind.length) { vp += 10; } else { vcode = vars.length ? 'VAR_NO_KIND' : 'VAR_NONE'; vfb.push(vars.length ? 'A variation is marked but you have not said what changes. Pick a kind (register move, added rests, reduced density or reordered phrase).' : 'No intentional variation yet. Mark a section as a variation of the hook and choose how it differs.'); }
    var consistent = withKind.length > 0 && withKind.every(function (i) {
      if (S[i].kind !== 'density') return true;
      var prev = -1; stmts.forEach(function (j) { if (j < i) prev = j; });
      return prev >= 0 && cnt[i] < cnt[prev];
    });
    if (withKind.length && consistent) vp += 10;
    else if (withKind.length) { vcode = 'VAR_INCONSISTENT'; vfb.push('A "reduced density" variation needs fewer lanes playing than the statement before it. Switch off a lane there or choose another kind.'); }
    var low = -1, high = -1;
    for (var i = 0; i < N && low < 0; i++) if (cnt[i] <= peak - 2 && i > 0) { for (var j = i + 1; j < N; j++) if (cnt[j] >= peak - 1) { low = i; high = j; break; } }
    var unchanged = S.every(function (x, i) { return i === 0 || LANES.every(function (l) { return x.lanes[l] === S[0].lanes[l]; }); });
    if (b.requireContrast) {
      if (low >= 0 && withKind.length) vp += 10;
      else { vcode = unchanged ? 'VAR_UNCHANGED' : vcode === 'VAR_OK' ? 'VAR_NO_CONTRAST' : vcode;
        vfb.push(unchanged ? 'Every section plays the same layers, so the repetition never changes. This brief asks for contrast: thin out a section, then bring the full layers back.' : low < 0 ? 'There is no clear drop in energy followed by a lift. Reduce the layers by at least two in one section, then return to a fuller one.' : 'Contrast exists in the layers but no section is marked as a variation of the hook.'); }
    } else if (withKind.length) vp += 10;
    if (!vfb.length) vfb.push('Variation is intentional: ' + withKind.map(function (i) { return sn(i) + ' (' + KIND_LABEL[S[i].kind] + ')'; }).join(', ') + (low >= 0 ? '; contrast in ' + sn(low) + ' returns to a fuller sound in ' + sn(high) + '.' : '.'));
    var o2 = obj('variation', vp, { variations: vars.map(function (i) { return i + 1; }), kinds: withKind.map(function (i) { return S[i].kind; }), unchanged: unchanged, contrast: low >= 0 }, 'at least one variation with a stated kind' + (b.requireContrast ? ' and a drop then lift in layers' : ''), vp === 30 ? 'VAR_OK' : vcode, vfb.join(' '));

    // 3. timing and collision constraints (10 collisions + 10 timing)
    // Collisions come from lane data: a collision is any section where the lead lane and the bass lane are both on.
    // A separation can only be declared on such a section; a declared separation on a section without that overlap is not counted.
    // The lab stores no notes or registers, so the declaration itself is self-reported; an undeclared overlap is a critical failure.
    var coll = [], unres = [];
    S.forEach(function (x, i) { if (x.lanes.lead && x.lanes.bass) { coll.push(i); if (SEPS.indexOf(x.sep) < 0) unres.push(i); } });
    var cp = coll.length ? 10 * (coll.length - unres.length) / coll.length : 10, cfb = [];
    if (unres.length) cfb.push('Lead and bass play together in ' + unres.map(sn).join(', ') + ' with no separation. Move one to a different register or interlock their rhythms, and record it.');
    unres.forEach(function (i) { crit.push({ code: 'COLLISION_UNSEPARATED', feedback: 'Lead and bass both play in ' + sn(i) + ' with no declared separation.' }); });
    var empties = S.map(function (x, i) { return cnt[i] === 0 ? i : -1; }).filter(function (i) { return i >= 0; });
    var tp = 10;
    if (cnt[0] > b.openingMaxLanes) { tp -= 5; cfb.push('The opening has ' + cnt[0] + ' lanes. Start with at most ' + b.openingMaxLanes + ' so there is room to build.'); }
    if (empties.length) {
      tp = 0; cfb.push('Empty section(s): ' + empties.map(sn).join(', ') + '. Keep at least one lane playing, or use FX for the gap.');
      empties.forEach(function (i) { crit.push({ code: 'EMPTY_SECTION', feedback: sn(i).charAt(0).toUpperCase() + sn(i).slice(1) + ' has no lanes playing.' }); });
    }
    if (!cfb.length) cfb.push(coll.length ? 'All ' + coll.length + ' lead/bass overlaps are separated and the timing is sound.' : 'No lead/bass collisions and the timing is sound.');
    var o3 = obj('constraints', cp + tp, { unresolvedCollisions: unres.map(function (i) { return i + 1; }), openingLanes: cnt[0], emptySections: empties.map(function (i) { return i + 1; }) }, 'every lead+bass overlap separated, opening <= ' + b.openingMaxLanes + ' lanes, no empty section', cp + tp === 20 ? 'CONSTRAINTS_OK' : unres.length ? 'COLLISION' : 'TIMING', cfb.join(' '));

    // 4. explanation: MANUAL, self-reported
    var txt = state.explanation.text.trim(), okTxt = txt.length >= b.minExplainChars, okChk = !!state.explanation.listened;
    var o4 = obj('explanation', okTxt && okChk ? 20 : 0, { chars: txt.length, listened: okChk, manual: true }, 'manual: explanation of ' + b.minExplainChars + '+ characters and a listening checkbox', okTxt && okChk ? 'MANUAL_RECORDED' : 'MANUAL_INCOMPLETE',
      okTxt && okChk ? 'Manual objective recorded from your own explanation and listening; it is self-reported and not machine-checked.' :
        'Manual objective, self-reported: ' + (!okTxt ? 'write at least ' + b.minExplainChars + ' characters on what you kept and what you changed (' + txt.length + ' so far)' : '') + (!okTxt && !okChk ? ' and ' : '') + (!okChk ? 'tick the box to confirm you listened to your arrangement in your DAW' : '') + '.');
    o4.manual = true;
    // T-25: the explanation is stored as a manual-evidence entry with a self-reported flag. It is kept verbatim from the draft
    // (not machine-checked), and it counts toward the explanation objective only when both the text and the listening tick are present.
    var manualEvidence = [{ objective: 'explanation', kind: 'manual-evidence', selfReported: true, counted: okTxt && okChk, chars: txt.length, minChars: b.minExplainChars, listened: okChk, text: state.explanation.text }];
    return { objectives: [o1, o2, o3, o4], criticalFailures: crit, manualEvidence: manualEvidence };
  }

  function controls(el, state, ctx) {
    var d = el.ownerDocument || document;
    function mk(tag, attrs, text) { var n = d.createElement(tag); Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); }); if (text !== undefined) n.textContent = text; return n; }
    el.textContent = '';
    var wrap = mk('div', { 'class': 'arr-lab', style: 'max-width:100%;min-width:0;overflow-wrap:anywhere' });
    var carrier = state.brief.carrier;
    wrap.appendChild(mk('p', { style: 'margin:0 0 .5rem' }, 'Score structure only: turn lanes on per section, mark where the ' + LANE_LABEL[carrier] + ' hook is stated (S) or varied (V), and say how lead and bass are kept apart. You program the notes and drums yourself in your DAW.'));
    var grid = mk('div', { role: 'group', 'aria-label': 'Arrangement grid: sections 1 to ' + state.sections.length, style: 'display:grid;grid-template-columns:minmax(0,4.2rem) repeat(' + state.sections.length + ',minmax(0,1fr));gap:2px;max-width:100%;min-width:0;font-size:.8rem' });
    function head(t) { return mk('span', { style: 'min-width:0;overflow:hidden;text-align:center' }, t); }
    grid.appendChild(head(''));
    state.sections.forEach(function (x, i) { grid.appendChild(head(String(i + 1))); });
    function btn(label, pressed, text, onclick) {
      var b = mk('button', { type: 'button', 'aria-label': label, style: 'min-width:0;width:100%;min-height:2rem;padding:0;font:inherit;box-sizing:border-box' }, text);
      if (pressed !== null) b.setAttribute('aria-pressed', pressed ? 'true' : 'false');
      b.addEventListener('click', onclick); return b;
    }
    LANES.forEach(function (lane) {
      grid.appendChild(mk('span', { style: 'min-width:0;overflow:hidden;align-self:center' }, LANE_LABEL[lane] + (lane === carrier ? ' (hook)' : '')));
      state.sections.forEach(function (x, i) {
        var on = x.lanes[lane];
        grid.appendChild(btn(LANE_LABEL[lane] + ', section ' + (i + 1) + ', ' + (on ? 'on' : 'off'), on, on ? 'on' : '-', function () { ctx.dispatch({ type: 'toggle', section: i, lane: lane }); }));
      });
    });
    var mnext = { '': 'statement', statement: 'variation', variation: '' }, mtxt = { '': '-', statement: 'S', variation: 'V' };
    grid.appendChild(mk('span', { style: 'min-width:0;overflow:hidden;align-self:center' }, 'Motif'));
    state.sections.forEach(function (x, i) {
      grid.appendChild(btn('Motif marker, section ' + (i + 1) + ': ' + (x.marker || 'none') + '. Activate to change.', null, mtxt[x.marker], function () { ctx.dispatch({ type: 'marker', section: i, value: mnext[x.marker] }); }));
    });
    var kcyc = [''].concat(KINDS), ktxt = { '': '-', register: 'Rg', rest: 'Rs', density: 'De', order: 'Or' };
    grid.appendChild(mk('span', { style: 'min-width:0;overflow:hidden;align-self:center' }, 'Change'));
    state.sections.forEach(function (x, i) {
      grid.appendChild(btn('Variation kind, section ' + (i + 1) + ': ' + (x.kind ? KIND_LABEL[x.kind] : 'none') + '. Activate to change.', null, ktxt[x.kind], function () { ctx.dispatch({ type: 'kind', section: i, value: kcyc[(kcyc.indexOf(x.kind) + 1) % kcyc.length] }); }));
    });
    var scyc = [''].concat(SEPS), stxt = { '': '-', register: 'Rg', rhythm: 'Rh' };
    grid.appendChild(mk('span', { style: 'min-width:0;overflow:hidden;align-self:center' }, 'Lead/bass'));
    state.sections.forEach(function (x, i) {
      grid.appendChild(btn('Lead and bass separation, section ' + (i + 1) + ': ' + (x.sep ? SEP_LABEL[x.sep] : 'none') + (x.lanes.lead && x.lanes.bass ? ' (lead and bass overlap here)' : '') + '. Activate to change.', null, stxt[x.sep], function () { ctx.dispatch({ type: 'sep', section: i, value: scyc[(scyc.indexOf(x.sep) + 1) % scyc.length] }); }));
    });
    wrap.appendChild(grid);
    wrap.appendChild(mk('p', { style: 'margin:.4rem 0;font-size:.8rem' }, 'Keys: S statement, V variation. Change: Rg register move, Rs added rests, De reduced density, Or reordered phrase. Lead/bass: Rg different register, Rh interlocking rhythm.'));
    var fs = mk('fieldset', { style: 'min-width:0;max-width:100%;box-sizing:border-box' });
    fs.appendChild(mk('legend', {}, 'Explanation and listening (manual, self-reported)'));
    var ta = mk('textarea', { id: 'arr-explain', rows: '4', style: 'width:100%;max-width:100%;box-sizing:border-box' });
    ta.value = state.explanation.text;
    ta.addEventListener('change', function () { ctx.dispatch({ type: 'explain', text: ta.value }); });
    var lab = mk('label', { 'for': 'arr-explain' }, 'What did you keep, what did you change, and why? (' + state.brief.minExplainChars + '+ characters)');
    fs.appendChild(lab); fs.appendChild(d.createElement('br')); fs.appendChild(ta);
    var cb = mk('input', { type: 'checkbox', id: 'arr-listened' }); cb.checked = !!state.explanation.listened;
    cb.addEventListener('change', function () { ctx.dispatch({ type: 'listened', value: cb.checked }); });
    var l2 = mk('label', { 'for': 'arr-listened' }, ' I listened to my arrangement in my DAW and checked the hook, contrast and return.');
    var row = mk('div', {}); row.appendChild(cb); row.appendChild(l2); fs.appendChild(row);
    wrap.appendChild(fs);
    el.appendChild(wrap);
  }

  return {
    id: 'arrangement', lessonId: '36', title: 'Score Lab: instrumental arrangement and energy map',
    rubricVersion: 'arrangement-rubric-3.0', passMark: 80,
    weights: WEIGHTS,
    labels: {
      motif: 'Introduce the hook early and bring it back after a departure',
      variation: 'Vary the hook on purpose and create contrast in the layers',
      constraints: 'Keep lead and bass apart, open with room to build, no empty sections',
      explanation: 'Explain what you kept and changed, and confirm you listened (manual, self-reported)'
    },
    evaluation: 'deterministic model of your section and lane choices (structure only; not rendered audio, not human feedback). The explanation objective is manual and self-reported.',
    task: function (f) {
      return 'Arrange an original ' + f.sections + '-section instrumental at ' + f.tempo + ' BPM in ' + f.key + '. Use drums, bass, harmony, lead and FX lanes. Keep the ' + LANE_LABEL[f.carrier] + ' hook recognisable: introduce it by section ' + f.introBy + ', leave it, bring it back, and vary it at least once.' +
        (f.requireContrast ? ' This brief requires contrast: thin the layers, then return to a fuller sound.' : ' Contrast in the layers is optional for this brief; the variation still needs a stated kind.') +
        ' Open with at most ' + f.openingMaxLanes + ' lanes, separate lead and bass whenever they overlap, then write a short explanation. Write your own notes and drums in your DAW.';
    },
    createFixture: createFixture, createState: createState, edit: edit, score: score, controls: controls
  };
});
