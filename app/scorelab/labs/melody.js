'use strict';
/* Score Lab definition: Motifs and melodic identity (lesson 19). Deterministic model of motif structure: size, repeat, one-parameter variation, range and timing. Pitches are never prescribed. Original synthetic content. */
(function (root, factory) {
  const def = factory();
  if (typeof module === 'object' && module.exports) module.exports = def;
  if (root && root.ScoreLabKit && typeof root.ScoreLabKit.register === 'function') root.ScoreLabKit.register(def);
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const SLOTS = 3, STEPS = 16, GRID = 2, TOTAL = SLOTS * STEPS, MAX_EVENTS = 8, LENGTHS = [1, 2, 4, 8, 16];
  const ROLE_LABEL = ['Bar 1: motif', 'Bar 2: repeat', 'Bar 3: variation'];
  const flName = m => NAMES[m % 12] + Math.floor(m / 12); // FL numbering: MIDI 60 = C5
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16).padStart(8, '0'); };
  const r1 = x => Math.round(x * 100) / 100;
  const isInt = Number.isInteger;

  function createFixture(seed) {
    seed = seed | 0; if (seed < 0) seed = 0;
    const lo = 57 + 2 * (seed % 3);
    const fx = {
      labId: 'melody', seed, bpm: [92, 84, 100, 96, 88][seed % 5], bars: SLOTS, stepsPerBar: STEPS, grid: GRID,
      range: { min: lo, max: lo + 19 }, maxSpan: 12, motifSize: { min: 3, max: 6 }, roles: ROLE_LABEL.slice(),
      tolerance: { note: 'The motif has 3–6 events. Bar 2 repeats the motif rhythm and interval shape exactly (it may sit at another pitch). Bar 3 changes exactly one parameter: rhythm or contour. Every pitch stays in the fixture range, the motif span is at most 12 semitones, and every event starts on an 8th-note grid step (even sixteenth) and ends inside its bar.' }
    };
    fx.hash = hash(JSON.stringify(fx));
    fx.sig = 'melody:' + seed + ':' + fx.hash;
    return fx;
  }

  function task(fx) {
    return 'Sketch a three-bar melody at ' + fx.bpm + ' BPM. Bar 1 is a motif of ' + fx.motifSize.min + '–' + fx.motifSize.max + ' events. Bar 2 repeats bar 1 exactly in rhythm and interval shape; it may sit at a different pitch. Bar 3 varies the motif by changing exactly one parameter: the rhythm, or the contour (the pattern of rises and falls), but not both. Keep every pitch in MIDI ' + fx.range.min + '–' + fx.range.max +
      ' (FL ' + flName(fx.range.min) + '–' + flName(fx.range.max) + ') and keep the motif span within ' + fx.maxSpan + ' semitones. Start each event on an 8th-note grid step (an even sixteenth step inside the bar) and end it inside its bar. This lab checks structure only: choose the pitches yourself.';
  }

  const createState = fx => ({ revision: 0, seed: (fx && fx.seed) | 0, events: [] });
  const slotOf = e => Math.floor(e.step / STEPS);
  const slotEvents = (state, s) => state.events.filter(e => slotOf(e) === s).sort((x, y) => x.step - y.step || x.pitch - y.pitch).map(e => ({ off: e.step - s * STEPS, pitch: e.pitch, len: e.len }));
  const rhythmKey = evs => evs.map(e => e.off + ':' + e.len).join(',');
  const intervalKey = evs => evs.slice(1).map((e, i) => e.pitch - evs[i].pitch).join(',');
  const contourKey = evs => evs.slice(1).map((e, i) => Math.sign(e.pitch - evs[i].pitch)).join(',');

  function edit(state, a) {
    if (!a || typeof a.type !== 'string') throw new Error('Unknown action.');
    let events;
    if (a.type === 'slot') {
      const s = a.slot;
      if (!isInt(s) || s < 0 || s >= SLOTS) throw new Error('Bar must be 1–' + SLOTS + '.');
      if (!Array.isArray(a.events) || a.events.length > MAX_EVENTS) throw new Error('Provide up to ' + MAX_EVENTS + ' events for a bar.');
      const add = a.events.map(e => {
        if (!e || !isInt(e.off) || e.off < 0 || e.off >= STEPS) throw new Error('Start must be a whole sixteenth step 0–' + (STEPS - 1) + ' inside the bar.');
        if (!isInt(e.pitch) || e.pitch < 28 || e.pitch > 96) throw new Error('Pitch must be a whole MIDI number 28–96.');
        if (!isInt(e.len) || e.len < 1 || e.len > STEPS) throw new Error('Length must be 1–' + STEPS + ' sixteenth steps.');
        return { step: s * STEPS + e.off, pitch: e.pitch, len: e.len };
      });
      events = (state.events || []).filter(e => slotOf(e) !== s).concat(add);
    } else if (a.type === 'clear') events = [];
    else throw new Error('Unknown action ' + a.type + '.');
    return { revision: (state.revision | 0) + 1, seed: state.seed | 0, events: events.map(e => ({ step: e.step, pitch: e.pitch, len: e.len })).sort((x, y) => x.step - y.step || x.pitch - y.pitch) };
  }

  function score(state, opts) {
    const fx = (opts && opts.fixture) || createFixture(state && state.seed);
    const W = def.weights;
    if (!state || !Array.isArray(state.events) || state.events.some(e => !e || !isInt(e.step) || !isInt(e.pitch) || !isInt(e.len) || e.step < 0 || e.step >= TOTAL))
      return { status: 'unscorable', reason: 'The saved melody events could not be read. Reset the lab or re-enter the events.', objectives: [], criticalFailures: [] };
    const A = slotEvents(state, 0), B = slotEvents(state, 1), C = slotEvents(state, 2), all = state.events, n = A.length, nAll = all.length;

    // Motif size: 3–6 events
    const motifMsg = [];
    let motifPts = 0;
    if (n >= 3 && n <= 6) motifPts = W.motif;
    else if (n === 2) { motifPts = W.motif / 3; motifMsg.push('Bar 1 has 2 events; a motif needs 3–6 so it can be sung and repeated. Add ' + (3 - n) + ' more.'); }
    else if (n === 1) motifMsg.push('Bar 1 has 1 event; a motif needs 3–6 events. Add ' + (3 - n) + ' or more.');
    else if (n === 0) motifMsg.push('Bar 1 is empty; write the motif first (3–6 events).');
    else { motifPts = W.motif * 2 / 3; motifMsg.push('Bar 1 has ' + n + ' events; trim the motif to 6 or fewer.'); }

    // Repeat: bar 2 matches bar 1 in rhythm and in interval shape (transposition allowed)
    let repPts = 0; const repMsg = [];
    const rhyRep = B.length > 0 && rhythmKey(B) === rhythmKey(A), ivlRep = B.length > 0 && intervalKey(B) === intervalKey(A);
    if (!n) repMsg.push('Bar 2 cannot repeat an empty motif; write bar 1 first.');
    else if (!B.length) repMsg.push('Bar 2 is empty; repeat the motif there.');
    else {
      if (rhyRep) repPts += W.repeat / 2;
      else repMsg.push(B.length !== n ? 'Bar 2 has ' + B.length + ' events but the motif has ' + n + '; repeat the same number of events with the same starts and lengths.' : 'Bar 2 does not match the motif rhythm; copy each event\'s start and length from bar 1.');
      if (ivlRep) repPts += W.repeat / 2;
      else repMsg.push('Bar 2 does not match the motif shape; keep each step between neighbouring notes the same size and direction as in bar 1 (the whole bar may move to another pitch).');
    }

    // Variation: bar 3 changes exactly one of rhythm or contour
    let varPts = 0; const varMsg = [];
    const rhyVar = rhythmKey(C) === rhythmKey(A), conVar = contourKey(C) === contourKey(A);
    if (!n) varMsg.push('Bar 3 cannot vary an empty motif; write bar 1 first.');
    else if (!C.length) varMsg.push('Bar 3 is empty; add the variation.');
    else if (rhyVar && conVar) varMsg.push('Bar 3 has the same rhythm and contour as the motif, so it is a repeat, not a variation. Change either the rhythm (a start or a length) or the contour (a rise or fall), but not both.');
    else if (!rhyVar && !conVar) { varPts = W.variation * 0.4; varMsg.push('Bar 3 changes both the rhythm and the contour; keep one of them the same as the motif so the single change is clear.'); }
    else varPts = W.variation;

    // Range: every event inside the fixture range, motif span within the limit
    let rangePts = 0; const rangeMsg = [];
    const inR = all.filter(e => e.pitch >= fx.range.min && e.pitch <= fx.range.max).length;
    const hi = all.filter(e => e.pitch > fx.range.max).length, lo = all.filter(e => e.pitch < fx.range.min).length;
    if (nAll) rangePts += (W.range / 2) * inR / nAll;
    if (hi) rangeMsg.push(hi + ' event' + (hi === 1 ? ' is' : 's are') + ' above MIDI ' + fx.range.max + '; lower ' + (hi === 1 ? 'it' : 'them') + '.');
    if (lo) rangeMsg.push(lo + ' event' + (lo === 1 ? ' is' : 's are') + ' below MIDI ' + fx.range.min + '; raise ' + (lo === 1 ? 'it' : 'them') + '.');
    const span = n ? Math.max(...A.map(e => e.pitch)) - Math.min(...A.map(e => e.pitch)) : null;
    if (span !== null) {
      if (span <= fx.maxSpan) rangePts += W.range / 2;
      else rangeMsg.push('The motif spans ' + span + ' semitones; keep it within ' + fx.maxSpan + ' (an octave) so it stays singable.');
    }

    // Timing: 8th-note grid starts, each event ends inside its bar
    const good = all.filter(e => e.step % GRID === 0 && (e.step % STEPS) + e.len <= STEPS).length;
    const timingPts = nAll ? W.timing * good / nAll : 0, timingMsg = [];
    const offGrid = all.filter(e => e.step % GRID !== 0).length, over = all.filter(e => (e.step % STEPS) + e.len > STEPS).length;
    if (offGrid) timingMsg.push(offGrid + ' event' + (offGrid === 1 ? ' starts' : 's start') + ' off the 8th-note grid; move ' + (offGrid === 1 ? 'it' : 'them') + ' to even sixteenth steps.');
    if (over) timingMsg.push(over + ' event' + (over === 1 ? ' runs' : 's run') + ' past the end of its bar; shorten ' + (over === 1 ? 'it' : 'them') + ' so each bar ends inside itself.');

    const mk = (id, pts, obs, exp, msgs, okText) => {
      const p = r1(pts), full = p >= W[id] - 0.001;
      return { id, points: full ? W[id] : p, max: W[id], observed: obs.join('; '), expected: exp, feedbackCode: full ? id + '.ok' : id + '.partial', feedback: full ? okText : msgs.join(' ') };
    };
    return {
      objectives: [
        mk('motif', motifPts, ['bar 1: ' + n + ' events'], 'a motif of ' + fx.motifSize.min + '–' + fx.motifSize.max + ' events', motifMsg, 'The motif has a singable size of 3–6 events.'),
        mk('repeat', repPts, ['bar 2 rhythm ' + (rhyRep ? 'matches' : 'differs'), 'shape ' + (ivlRep ? 'matches' : 'differs')], 'bar 2 repeats bar 1 in rhythm and interval shape', repMsg, 'Bar 2 repeats the motif exactly, at a transposed pitch if you chose.'),
        mk('variation', varPts, ['bar 3 rhythm ' + (rhyVar ? 'same' : 'changed'), 'contour ' + (conVar ? 'same' : 'changed')], 'bar 3 changes exactly one of rhythm or contour', varMsg, 'Bar 3 develops the motif by one parameter change.'),
        mk('range', rangePts, ['motif span ' + (span === null ? '-' : span), inR + ' of ' + nAll + ' events in range'], 'all pitches in MIDI ' + fx.range.min + '–' + fx.range.max + '; motif span at most ' + fx.maxSpan, rangeMsg, 'Every pitch is in range and the motif stays within the span limit.'),
        mk('timing', timingPts, ['events on grid and inside bar: ' + good + ' of ' + nAll], 'every event on an 8th-note grid step and inside its bar', timingMsg, 'Every event starts on the grid and ends inside its bar.')
      ],
      criticalFailures: []
    };
  }

  /* ---- controls ---- */
  function controls(el, state, ctx) {
    const fx = (ctx && ctx.fixture) || createFixture(state.seed);
    const h = ctx.h;
    const dispatch = a => { try { ctx.dispatch(a); } catch (err) { msg.textContent = err.message; } };
    el.textContent = '';
    const wrap = h('div', { class: 'lab-melody', style: 'max-width:100%;box-sizing:border-box' });
    wrap.appendChild(h('p', { text: 'For each bar, add events and set each event\'s start (sixteenth step in the bar), pitch (MIDI number) and length. Only structure is checked: choose the pitches yourself. Every control works with the keyboard.' }));
    const msg = h('p', { role: 'status', 'aria-live': 'polite', text: '' });
    for (let s = 0; s < SLOTS; s++) {
      const cur = slotEvents(state, s);
      const fs = h('fieldset', { style: 'margin:.6em 0;padding:.4em' }, [h('legend', { text: fx.roles[s] + ' (' + cur.length + ' events)' })]);
      cur.forEach((e, i) => {
        // any change in this row rewrites the bar with this row's current values
        let offSel, pitchIn, lenSel;
        const apply = () => dispatch({ type: 'slot', slot: s, events: cur.map((x, j) => j === i ? { off: +offSel.value, pitch: +pitchIn.value, len: +lenSel.value } : { off: x.off, pitch: x.pitch, len: x.len }) });
        offSel = h('select', { 'aria-label': fx.roles[s] + ' event ' + (i + 1) + ' start', onchange: apply });
        for (let o = 0; o < STEPS; o++) offSel.appendChild(h('option', { value: String(o), text: 'step ' + o + (o % GRID ? ' (off grid)' : '') }));
        offSel.value = String(e.off);
        pitchIn = h('input', { type: 'number', min: '28', max: '96', step: '1', value: String(e.pitch), 'aria-label': fx.roles[s] + ' event ' + (i + 1) + ' pitch, MIDI', title: 'Target MIDI range ' + fx.range.min + '–' + fx.range.max, onchange: apply });
        lenSel = h('select', { 'aria-label': fx.roles[s] + ' event ' + (i + 1) + ' length', onchange: apply });
        LENGTHS.forEach(l => lenSel.appendChild(h('option', { value: String(l), text: l + ' step' + (l === 1 ? '' : 's') })));
        lenSel.value = String(e.len);
        fs.appendChild(h('div', { style: 'display:flex;flex-wrap:wrap;gap:.6em;align-items:center;margin:.2em 0' }, [
          h('span', { text: 'Event ' + (i + 1) + ': ' }), h('label', { text: 'start ' }), offSel, h('label', { text: 'pitch ' }), pitchIn, h('label', { text: 'length ' }), lenSel,
          h('button', { type: 'button', 'aria-label': 'Remove event ' + (i + 1) + ' from ' + fx.roles[s], text: 'Remove', onclick: () => dispatch({ type: 'slot', slot: s, events: cur.filter((_, j) => j !== i) }) })]));
      });
      if (cur.length < MAX_EVENTS) fs.appendChild(h('button', { type: 'button', 'aria-label': 'Add an event to ' + fx.roles[s], text: 'Add event', onclick: () => {
        const used = new Set(cur.map(x => x.off));
        let off = 0; while (off < STEPS && used.has(off)) off += GRID; if (off >= STEPS) off = 0;
        dispatch({ type: 'slot', slot: s, events: cur.concat([{ off, pitch: fx.range.min + 4, len: 2 }]) });
      } }));
      wrap.appendChild(fs);
    }
    wrap.appendChild(h('button', { type: 'button', text: 'Clear all bars', onclick: () => dispatch({ type: 'clear' }) }));
    wrap.appendChild(msg);
    el.appendChild(wrap);
  }

  const def = {
    id: 'melody', lessonId: '19', title: 'Score Lab: Write a motif, repeat it and vary it once', rubricVersion: 'melody-rubric-1.0', passMark: 80,
    weights: { motif: 15, repeat: 25, variation: 25, range: 20, timing: 15 },
    labels: {
      motif: 'The motif has 3–6 events',
      repeat: 'Bar 2 repeats the motif rhythm and interval shape exactly (transposition allowed)',
      variation: 'Bar 3 changes exactly one parameter: rhythm or contour, not both',
      range: 'Every pitch stays in the register and the motif spans at most an octave',
      timing: 'Every event starts on the 8th-note grid and ends inside its bar'
    },
    evaluation: 'Deterministic model of the motif structure you place (event count, repetition, single-parameter variation, range and timing). It does not prescribe pitches, is not rendered audio and is not human feedback.',
    task, createFixture, createState, edit, score, controls
  };
  return def;
}));
