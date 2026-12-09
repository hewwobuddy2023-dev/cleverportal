'use strict';
/* Score Lab definition: Register, spacing and voicing (lesson 17). Deterministic model of four-voice chord voicings. Original synthetic content. */
(function (root, factory) {
  const def = factory();
  if (typeof module === 'object' && module.exports) module.exports = def;
  if (root && root.ScoreLabKit && typeof root.ScoreLabKit.register === 'function') root.ScoreLabKit.register(def);
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const VOICES = ['bass', 'tenor', 'alto', 'soprano'];
  const QUAL = { major: [0, 4, 7], minor: [0, 3, 7] };
  const CHORDS = 2;
  const pcName = pc => NAMES[((pc % 12) + 12) % 12];
  const flName = m => NAMES[m % 12] + Math.floor(m / 12); // FL numbering: MIDI 60 = C5
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16).padStart(8, '0'); };
  const r1 = x => Math.round(x * 100) / 100;
  const isInt = Number.isInteger;

  function createFixture(seed) {
    seed = seed | 0; if (seed < 0) seed = 0;
    const rootPc = (2 + 5 * seed) % 12;
    const specs = [
      { root: rootPc, quality: seed % 2 ? 'major' : 'minor' },
      { root: (rootPc + (seed % 2 ? 5 : 7)) % 12, quality: seed % 2 ? 'minor' : 'major' }
    ];
    const chords = specs.map(s => {
      const pcs = QUAL[s.quality].map(x => (s.root + x) % 12);
      return { name: pcName(s.root) + (s.quality === 'minor' ? ' minor' : ' major'), rootPc: s.root, quality: s.quality, pcs: pcs.slice().sort((a, b) => a - b) };
    });
    const fx = {
      labId: 'voice', seed, voices: VOICES, slots: CHORDS, chords,
      bass: { min: 36, max: 55 }, upper: { min: 52, max: 79 }, maxGap: 12, maxLeap: 4,
      tolerance: { note: 'Tenor, alto and soprano sit in the upper register; each neighbouring pair of upper voices is in order and no more than an octave (12 semitones) apart. The bass sits below all three upper voices. Each voice moves no more than a major third (4 semitones) from chord 1 to chord 2.' }
    };
    fx.hash = hash(JSON.stringify(fx));
    fx.sig = 'voice:' + seed + ':' + fx.hash;
    return fx;
  }

  function task(fx) {
    return 'Voice ' + fx.chords.length + ' chords in order: ' + fx.chords.map((c, i) => (i + 1) + ' (' + c.name + ')').join(', then ') +
      '. Give each chord four voices: bass, tenor, alto and soprano. The bass is in MIDI ' + fx.bass.min + '–' + fx.bass.max +
      '; the upper three are in MIDI ' + fx.upper.min + '–' + fx.upper.max + ' (FL ' + flName(fx.upper.min) + '–' + flName(fx.upper.max) +
      '). Each chord must contain all of its chord tones and no other pitch class. Keep the voices in order from bass to soprano, with no gap over an octave between neighbouring upper voices, the bass below all upper voices, and no voice moving more than a major third (4 semitones) between the two chords. Any inversion, spacing or doubling is fine.';
  }

  const createState = fx => ({ revision: 0, seed: (fx && fx.seed) | 0, slots: Array.from({ length: CHORDS }, () => [null, null, null, null]) });

  function edit(state, a) {
    if (!a || typeof a.type !== 'string') throw new Error('Unknown action.');
    const slots = (state.slots || []).map(s => s.slice());
    const si = s => { if (!isInt(s) || s < 0 || s >= CHORDS) throw new Error('Chord must be 1–' + CHORDS + '.'); return s; };
    const vi = v => { const i = typeof v === 'string' ? VOICES.indexOf(v) : v; if (!isInt(i) || i < 0 || i > 3) throw new Error('Voice must be bass, tenor, alto or soprano.'); return i; };
    const pitch = p => { if (p === null || p === undefined) return null; if (!isInt(p) || p < 28 || p > 96) throw new Error('Pitch must be a whole MIDI number 28–96, or empty.'); return p; };
    let next;
    if (a.type === 'set') { const s = si(a.slot), v = vi(a.voice); next = slots; next[s][v] = pitch(a.pitch); }
    else if (a.type === 'voicing') { const s = si(a.slot); if (!Array.isArray(a.pitches) || a.pitches.length !== 4) throw new Error('Provide four voices: bass, tenor, alto, soprano.'); next = slots; next[s] = a.pitches.map(pitch); }
    else if (a.type === 'clear') next = Array.from({ length: CHORDS }, () => [null, null, null, null]);
    else throw new Error('Unknown action ' + a.type + '.');
    return { revision: (state.revision | 0) + 1, seed: state.seed | 0, slots: next };
  }

  function score(state, opts) {
    const fx = (opts && opts.fixture) || createFixture(state && state.seed);
    const W = def.weights;
    const okShape = state && Array.isArray(state.slots) && state.slots.length === CHORDS &&
      state.slots.every(s => Array.isArray(s) && s.length === 4 && s.every(p => p === null || (isInt(p) && p >= 0 && p <= 127)));
    if (!okShape) return { status: 'unscorable', reason: 'The saved voicings could not be read. Reset the lab or re-enter the voices.', objectives: [], criticalFailures: [] };
    const S = state.slots;

    // Chord membership: every chord tone present, no foreign pitch class
    let chordPts = 0; const chordMsg = [], chordObs = [];
    S.forEach((sl, s) => {
      const c = fx.chords[s], have = new Set(sl.filter(p => p !== null).map(p => p % 12));
      const matched = c.pcs.filter(p => have.has(p)), missing = c.pcs.filter(p => !have.has(p)), foreign = [...have].filter(p => !c.pcs.includes(p));
      chordPts += (W.chord / CHORDS) * Math.max(0, (matched.length - foreign.length) / 3);
      chordObs.push('chord ' + (s + 1) + ': ' + ([...have].sort((x, y) => x - y).map(pcName).join(' ') || 'empty'));
      if (!have.size) chordMsg.push('Chord ' + (s + 1) + ' (' + c.name + ') has no voices yet; add ' + c.pcs.map(pcName).join(', ') + '.');
      else if (missing.length || foreign.length) chordMsg.push('Chord ' + (s + 1) + ' (' + c.name + '): ' + (missing.length ? 'add ' + missing.map(pcName).join(', ') : '') + (missing.length && foreign.length ? '; ' : '') + (foreign.length ? 'remove ' + foreign.map(pcName).join(', ') + ' (not in the chord)' : '') + '.');
    });

    // Register: bass in bass range, upper voices in upper range
    let rangePts = 0; const rangeMsg = [], rangeObs = [];
    const perVoice = W.range / (CHORDS * 4);
    S.forEach((sl, s) => sl.forEach((p, v) => {
      const r = v === 0 ? fx.bass : fx.upper, who = VOICES[v] + ' of chord ' + (s + 1), kind = v === 0 ? 'bass' : 'upper';
      if (p === null) { rangeMsg.push('The ' + who + ' is empty; place it in MIDI ' + r.min + '–' + r.max + '.'); return; }
      if (p >= r.min && p <= r.max) rangePts += perVoice;
      else if (p < r.min) rangeMsg.push('The ' + who + ' (' + flName(p) + ') is below the ' + kind + ' register (MIDI ' + r.min + '–' + r.max + '); move it up.');
      else rangeMsg.push('The ' + who + ' (' + flName(p) + ') is above the ' + kind + ' register (MIDI ' + r.min + '–' + r.max + '); move it down.');
    }));
    S.forEach((sl, s) => rangeObs.push('chord ' + (s + 1) + ': ' + sl.map((p, v) => VOICES[v] + ' ' + (p === null ? '-' : flName(p))).join(', ')));

    // Spacing: upper voices in order and no gap over an octave between neighbours
    let spacePts = 0; const spaceMsg = [], spaceObs = [];
    const perPair = W.spacing / (CHORDS * 2);
    S.forEach((sl, s) => {
      [[1, 2], [2, 3]].forEach(([lo, hi]) => {
        const a = sl[lo], b = sl[hi];
        if (a === null || b === null) return;
        if (b <= a) { spaceMsg.push('Chord ' + (s + 1) + ': the ' + VOICES[hi] + ' (' + flName(b) + ') is not above the ' + VOICES[lo] + ' (' + flName(a) + '); keep the upper voices in order from tenor to soprano.'); return; }
        if (b - a > fx.maxGap) { spaceMsg.push('Chord ' + (s + 1) + ': the ' + VOICES[hi] + ' and ' + VOICES[lo] + ' are ' + (b - a) + ' semitones apart; bring the ' + VOICES[hi] + ' down or the ' + VOICES[lo] + ' up so the gap is at most ' + fx.maxGap + ' semitones.'); return; }
        spacePts += perPair;
      });
      spaceObs.push('chord ' + (s + 1) + ' upper gaps: ' + [[1, 2], [2, 3]].map(([lo, hi]) => (sl[lo] === null || sl[hi] === null) ? '-' : (sl[hi] - sl[lo])).join(', '));
    });

    // Bass: below every upper voice and a chord tone
    let bassPts = 0; const bassMsg = [], bassObs = [];
    const perHalf = W.bass / (CHORDS * 2);
    S.forEach((sl, s) => {
      const c = fx.chords[s], b = sl[0], uppers = sl.slice(1).filter(p => p !== null);
      if (b === null) { bassMsg.push('Chord ' + (s + 1) + ' has no bass note; put a ' + c.name + ' chord tone in the bass.'); bassObs.push('chord ' + (s + 1) + ' bass: empty'); return; }
      const below = uppers.length === 3 && b < Math.min(...uppers), tone = c.pcs.includes(b % 12);
      if (below) bassPts += perHalf;
      else if (uppers.length === 3) bassMsg.push('Chord ' + (s + 1) + ': the bass (' + flName(b) + ') is not below every upper voice; lower the bass or raise the lowest upper voice.');
      else bassMsg.push('Chord ' + (s + 1) + ': place all three upper voices so the bass can be judged against them.');
      if (tone) bassPts += perHalf;
      else bassMsg.push('Chord ' + (s + 1) + ': the bass is ' + pcName(b % 12) + ', which is not in the chord; use ' + c.pcs.map(pcName).join(', ') + ' for the bass.');
      bassObs.push('chord ' + (s + 1) + ' bass ' + flName(b) + (below ? ', below uppers' : ', not below uppers') + (tone ? ', chord tone' : ', not a chord tone'));
    });

    // Voice leading: each voice moves at most maxLeap between chords
    let leadPts = 0; const leadMsg = [], leadObs = [];
    const perVoiceLead = W.leading / 4;
    const [a, b] = S;
    for (let v = 0; v < 4; v++) {
      if (a[v] === null || b[v] === null) { leadMsg.push('The ' + VOICES[v] + ' needs a note in both chords before its movement can be judged.'); leadObs.push(VOICES[v] + ' -'); continue; }
      const d = b[v] - a[v];
      leadObs.push(VOICES[v] + ' ' + (d > 0 ? '+' : '') + d);
      if (Math.abs(d) <= fx.maxLeap) leadPts += perVoiceLead;
      else leadMsg.push('The ' + VOICES[v] + ' jumps ' + Math.abs(d) + ' semitones from chord 1 to chord 2; ' + (d > 0 ? 'bring it down' : 'raise it') + ' so the move is at most ' + fx.maxLeap + ' semitones.');
    }

    const mk = (id, pts, obs, exp, msgs, okText) => {
      const p = r1(pts), full = p >= W[id] - 0.001;
      return { id, points: full ? W[id] : p, max: W[id], observed: obs.join('; '), expected: exp, feedbackCode: full ? id + '.ok' : id + '.partial', feedback: full ? okText : msgs.join(' ') };
    };
    return {
      objectives: [
        mk('chord', chordPts, chordObs, fx.chords.map(c => c.name + ' = ' + c.pcs.map(pcName).join(' ')).join('; '), chordMsg, 'Both chords hold exactly their chord tones.'),
        mk('range', rangePts, rangeObs, 'bass in MIDI ' + fx.bass.min + '–' + fx.bass.max + '; upper voices in MIDI ' + fx.upper.min + '–' + fx.upper.max, rangeMsg, 'Every voice sits in its register.'),
        mk('spacing', spacePts, spaceObs, 'upper voices in order, neighbours at most ' + fx.maxGap + ' semitones apart', spaceMsg, 'The upper voices are in order with no gap over an octave.'),
        mk('bass', bassPts, bassObs, 'bass below all upper voices and a chord tone', bassMsg, 'The bass sits below the upper voices and is a chord tone in both chords.'),
        mk('leading', leadPts, leadObs, 'each voice moves at most ' + fx.maxLeap + ' semitones from chord 1 to chord 2', leadMsg, 'Every voice moves smoothly between the chords.')
      ],
      criticalFailures: []
    };
  }

  /* ---- controls ---- */
  function controls(el, state, ctx) {
    const d = el.ownerDocument, fx = (ctx && ctx.fixture) || createFixture(state.seed);
    const h = ctx.h;
    const dispatch = a => { try { ctx.dispatch(a); } catch (err) { msg.textContent = err.message; } };
    el.textContent = '';
    const wrap = h('div', { class: 'lab-voice', style: 'max-width:100%;box-sizing:border-box' });
    wrap.appendChild(h('p', { text: 'For each chord, choose one pitch per voice with the menus. Choose "empty" to clear a voice. Menus work with the keyboard: Tab to a menu, then use the arrow keys.' }));
    const msg = h('p', { role: 'status', 'aria-live': 'polite', text: '' });
    state.slots.forEach((sl, s) => {
      const fs = h('fieldset', { style: 'margin:.6em 0;padding:.4em' }, [h('legend', { text: 'Chord ' + (s + 1) + ': ' + fx.chords[s].name + ' (' + fx.chords[s].pcs.map(pcName).join(' ') + ')' })]);
      VOICES.forEach((vn, v) => {
        const r = v === 0 ? fx.bass : fx.upper, id = 'voice-' + s + '-' + v;
        const sel = h('select', { id, 'aria-label': 'Chord ' + (s + 1) + ' ' + vn + ' pitch', onchange: e => dispatch({ type: 'set', slot: s, voice: v, pitch: e.target.value === '' ? null : +e.target.value }) });
        sel.appendChild(h('option', { value: '', text: 'empty' }));
        for (let p = r.min; p <= r.max; p++) sel.appendChild(h('option', { value: String(p), text: flName(p) + ' (' + p + ')' }));
        sel.value = sl[v] === null ? '' : String(sl[v]);
        fs.appendChild(h('div', { style: 'display:flex;flex-wrap:wrap;gap:.6em;align-items:center;margin:.2em 0' }, [
          h('label', { for: id, text: vn[0].toUpperCase() + vn.slice(1) + ' (MIDI ' + r.min + '–' + r.max + ') ' }), sel]));
      });
      wrap.appendChild(fs);
    });
    wrap.appendChild(h('button', { type: 'button', text: 'Clear all voices', onclick: () => dispatch({ type: 'clear' }) }));
    wrap.appendChild(msg);
    el.appendChild(wrap);
  }

  const def = {
    id: 'voice', lessonId: '17', title: 'Score Lab: Voice two chords in register and spacing', rubricVersion: 'voice-rubric-1.0', passMark: 80,
    weights: { chord: 25, range: 20, spacing: 20, bass: 15, leading: 20 },
    labels: {
      chord: 'Each chord holds its chord tones and no other pitch class',
      range: 'Upper voices sit in the upper register and the bass in the bass register',
      spacing: 'Upper voices stay in order, with no gap over an octave between neighbours',
      bass: 'The bass sits below the upper voices and is a chord tone',
      leading: 'Each voice moves no more than a major third from chord 1 to chord 2'
    },
    evaluation: 'Deterministic model of the four voices you place for each chord (MIDI pitch, register, gaps and movement). It is not rendered audio and not human feedback.',
    task, createFixture, createState, edit, score, controls
  };
  return def;
}));
