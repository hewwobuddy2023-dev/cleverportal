'use strict';
/* Score Lab definition: Piano roll (lesson 10). Deterministic model of note data. Original synthetic content. */
(function (root, factory) {
  const def = factory();
  if (typeof module === 'object' && module.exports) module.exports = def;
  if (root && root.ScoreLabKit && typeof root.ScoreLabKit.register === 'function') root.ScoreLabKit.register(def);
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const SCALE = [0, 2, 3, 5, 7, 8, 10]; // natural minor
  const ROMAN = ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'];
  const STEPS = 16, BARS = 4, TOTAL = STEPS * BARS;
  const pcName = pc => NAMES[((pc % 12) + 12) % 12];
  const flName = m => NAMES[m % 12] + Math.floor(m / 12); // FL numbering: MIDI 60 = C5
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16).padStart(8, '0'); };
  const r1 = x => Math.round(x * 100) / 100;
  const isInt = Number.isInteger;

  function createFixture(seed) {
    seed = seed | 0; if (seed < 0) seed = 0;
    const rootPc = (1 + 5 * seed) % 12;
    const degrees = seed % 2 ? [0, 5, 6, 5] : [0, 6, 5, 6];
    const chords = degrees.map(d => {
      const pcs = [SCALE[d], SCALE[(d + 2) % 7], SCALE[(d + 4) % 7]].map(x => (rootPc + x) % 12);
      return { roman: ROMAN[d], rootPc: pcs[0], pcs: pcs.slice().sort((a, b) => a - b), name: pcName(pcs[0]) + (d === 0 ? ' minor' : (d === 5 || d === 6 || d === 2 ? ' major' : '')) };
    });
    const fx = {
      labId: 'roll', seed, bpm: [96, 88, 104, 92, 100][seed % 5], bars: BARS, stepsPerBar: STEPS, grid: 2,
      rootPc, key: pcName(rootPc) + ' natural minor', chords,
      upper: { min: 55, max: 83 }, bass: { min: 28, max: 54 },
      tolerance: { chordOnsetSteps: 0, bassOnsetSteps: 2, note: 'Chord attacks must land on beat 1 of each bar; the bass may arrive up to one eighth note (2 steps) after it. Attacks must sit on the 8th-note grid (even steps).' }
    };
    fx.hash = hash(JSON.stringify(fx));
    fx.sig = 'roll:' + seed + ':' + fx.hash;
    return fx;
  }

  function task(fx) {
    return 'Program ' + fx.bars + ' bars at ' + fx.bpm + ' BPM in ' + fx.key + ': ' + fx.chords.map(c => c.roman + ' (' + c.name + ')').join(' – ') +
      '. One chord per bar: three chord tones in MIDI ' + fx.upper.min + '–' + fx.upper.max + ' (FL ' + flName(fx.upper.min) + '–' + flName(fx.upper.max) +
      ') attacked on beat 1, and a separate bass note on the chord root in MIDI ' + fx.bass.min + '–' + fx.bass.max + '. Any inversion or voicing is fine; keep every hit on the 8th-note grid and inside its bar.';
  }

  const createState = fx => ({ revision: 0, seed: (fx && fx.seed) | 0, notes: [] });
  const sortNotes = a => a.sort((x, y) => x.step - y.step || x.pitch - y.pitch);
  function checkNote(n) {
    if (!n || !isInt(n.step) || !isInt(n.pitch) || !isInt(n.len)) throw new Error('A note needs whole-number step, pitch and length.');
    if (n.step < 0 || n.step >= TOTAL) throw new Error('Step must be 0–' + (TOTAL - 1) + '.');
    if (n.pitch < 28 || n.pitch > 83) throw new Error('Pitch must be MIDI 28–83.');
    if (n.len < 1 || n.len > TOTAL) throw new Error('Length must be 1–' + TOTAL + ' steps.');
    return { step: n.step, pitch: n.pitch, len: n.len };
  }
  function edit(state, a) {
    const notes = (state.notes || []).map(n => ({ step: n.step, pitch: n.pitch, len: n.len }));
    const same = (n, s, p) => n.step === s && n.pitch === p;
    let out;
    if (!a || typeof a.type !== 'string') throw new Error('Unknown action.');
    if (a.type === 'add') { const n = checkNote(a); out = notes.filter(x => !same(x, n.step, n.pitch)); out.push(n); }
    else if (a.type === 'remove') { out = notes.filter(x => !same(x, a.step, a.pitch)); }
    else if (a.type === 'toggle') { const n = checkNote(a); out = notes.some(x => same(x, n.step, n.pitch)) ? notes.filter(x => !same(x, n.step, n.pitch)) : notes.concat([n]); }
    else if (a.type === 'clear') out = [];
    else if (a.type === 'set') { if (!Array.isArray(a.notes) || a.notes.length > 64) throw new Error('Provide up to 64 notes.'); out = a.notes.map(checkNote); }
    else throw new Error('Unknown action ' + a.type + '.');
    return { revision: (state.revision | 0) + 1, seed: state.seed | 0, notes: sortNotes(out) };
  }

  function score(state, opts) {
    const fx = (opts && opts.fixture) || createFixture(state && state.seed);
    const W = def.weights;
    if (!state || !Array.isArray(state.notes) || state.notes.some(n => !n || !isInt(n.step) || !isInt(n.pitch) || !isInt(n.len) || n.step < 0 || n.step >= TOTAL))
      return { status: 'unscorable', reason: 'The saved piano-roll notes could not be read. Reset the lab or re-enter the notes.', objectives: [], criticalFailures: [] };
    const bars = [];
    for (let b = 0; b < BARS; b++) bars.push(state.notes.filter(n => Math.floor(n.step / STEPS) === b));
    const perBar = max => max / BARS;
    // Chord membership
    let chordPts = 0; const chordMsg = [], chordObs = [];
    bars.forEach((nb, b) => {
      const c = fx.chords[b], up = nb.filter(n => n.pitch >= fx.upper.min && n.pitch <= fx.upper.max);
      const have = new Set(up.map(n => n.pitch % 12));
      const matched = c.pcs.filter(p => have.has(p)), missing = c.pcs.filter(p => !have.has(p)), foreign = [...have].filter(p => !c.pcs.includes(p));
      chordPts += perBar(W.chord) * Math.max(0, (matched.length - foreign.length) / 3);
      chordObs.push('bar ' + (b + 1) + ': ' + ([...have].sort((x, y) => x - y).map(pcName).join(' ') || 'no chord notes'));
      if (!up.length) chordMsg.push('Bar ' + (b + 1) + ' has no chord notes in MIDI ' + fx.upper.min + '–' + fx.upper.max + '; add ' + c.pcs.map(pcName).join(', ') + '.');
      else if (missing.length || foreign.length) chordMsg.push('Bar ' + (b + 1) + ' (' + c.roman + '): ' + (missing.length ? 'add ' + missing.map(pcName).join(', ') : '') + (missing.length && foreign.length ? '; ' : '') + (foreign.length ? 'remove ' + foreign.map(pcName).join(', ') + ' (not in the chord)' : '') + '.');
    });
    // Harmonic rhythm
    let rhyPts = 0; const rhyMsg = [], rhyObs = [];
    bars.forEach((nb, b) => {
      const base = b * STEPS, up = nb.filter(n => n.pitch >= fx.upper.min);
      if (!nb.length) { rhyObs.push('bar ' + (b + 1) + ': empty'); rhyMsg.push('Bar ' + (b + 1) + ' is empty, so the chord change is missing.'); return; }
      // A beat-1 attack only counts as the chord change when it is a chord tone of this bar (an off-chord note is not a chord).
      const beat1 = up.filter(n => n.step - base <= fx.tolerance.chordOnsetSteps), c = fx.chords[b];
      const down = beat1.some(n => c.pcs.includes(n.pitch % 12));
      const grid = nb.every(n => (n.step - base) % fx.grid === 0);
      const inside = nb.every(n => n.step + n.len <= base + STEPS);
      rhyPts += perBar(W.rhythm) * ((down ? 1 : 0) + (grid ? 1 : 0) + (inside ? 1 : 0)) / 3;
      rhyObs.push('bar ' + (b + 1) + ': ' + (down ? 'downbeat chord' : 'no downbeat chord') + (grid ? '' : ', off-grid hit') + (inside ? '' : ', crosses barline'));
      if (!down && beat1.length) rhyMsg.push('Bar ' + (b + 1) + ': beat 1 holds no chord tone of ' + c.roman + '; put the chord root or another chord tone on step 0.');
      else if (!down) { const first = up.length ? Math.min(...up.map(n => n.step - base)) : null; rhyMsg.push('Bar ' + (b + 1) + ': the chord ' + (first === null ? 'never starts' : 'starts at step ' + first + ', ' + first + ' step' + (first === 1 ? '' : 's') + ' late') + '; move it to step 0 (beat 1).'); }
      if (!grid) rhyMsg.push('Bar ' + (b + 1) + ' has a hit off the 8th-note grid; snap it to the nearest even step.');
      if (!inside) rhyMsg.push('Bar ' + (b + 1) + ' has a note that rings into the next bar; shorten it so one chord is heard per bar.');
    });
    // Independent bass
    let bassPts = 0; const bassMsg = [], bassObs = [];
    bars.forEach((nb, b) => {
      const base = b * STEPS, c = fx.chords[b];
      if (!nb.length) { bassObs.push('bar ' + (b + 1) + ': empty'); bassMsg.push('Bar ' + (b + 1) + ' has no bass.'); return; }
      const lead = nb.filter(n => n.step - base <= fx.tolerance.bassOnsetSteps), low = (lead.length ? lead : nb).reduce((m, n) => (n.pitch < m.pitch ? n : m), (lead.length ? lead : nb)[0]);
      const bn = nb.filter(n => n.pitch >= fx.bass.min && n.pitch <= fx.bass.max);
      const early = bn.some(n => n.step - base <= fx.tolerance.bassOnsetSteps);
      const rootLow = low.pitch % 12 === c.rootPc;
      bassPts += perBar(W.bass) * (rootLow ? 0.5 + (bn.length ? 0.25 : 0) + (early ? 0.25 : 0) : 0);
      bassObs.push('bar ' + (b + 1) + ': lowest note ' + flName(low.pitch));
      if (!bn.length) bassMsg.push('Bar ' + (b + 1) + ' has no note in the bass register (MIDI ' + fx.bass.min + '–' + fx.bass.max + '); doubling the root up high is not an independent bass. Add ' + pcName(c.rootPc) + ' lower down.');
      else if (!early) bassMsg.push('Bar ' + (b + 1) + ': the bass arrives too late; start it by step ' + fx.tolerance.bassOnsetSteps + '.');
      if (!rootLow) bassMsg.push('Bar ' + (b + 1) + ': the lowest note on beat 1 is ' + pcName(low.pitch) + ', but the chord root is ' + pcName(c.rootPc) + '; lower the root beneath it or change the bass note to ' + pcName(c.rootPc) + '.');
    });
    const mk = (id, pts, obs, exp, msgs, okText) => {
      const p = r1(pts), full = p >= W[id] - 0.001;
      return { id, points: full ? W[id] : p, max: W[id], observed: obs.join('; '), expected: exp, feedbackCode: full ? id + '.ok' : id + '.partial', feedback: full ? okText : msgs.join(' ') };
    };
    return {
      objectives: [
        mk('chord', chordPts, chordObs, fx.chords.map(c => c.roman + ' = ' + c.pcs.map(pcName).join(' ')).join('; '), chordMsg, 'Every bar holds exactly its chord tones in the stated register.'),
        mk('rhythm', rhyPts, rhyObs, 'one chord attack per bar on beat 1, on the 8th-note grid, inside the bar', rhyMsg, 'One chord change per bar, landing on beat 1 and staying on the grid.'),
        mk('bass', bassPts, bassObs, 'chord root as the lowest note, in MIDI ' + fx.bass.min + '–' + fx.bass.max + ' by step ' + fx.tolerance.bassOnsetSteps, bassMsg, 'The bass sits below the chord on each root, independent of the upper notes.')
      ],
      criticalFailures: []
    };
  }

  /* ---- controls ---- */
  const ui = { bar: 0, reg: 'upper', len: 16, focus: null };
  const UI_KEY = 'producer-academy-roll-ui';   // view preferences only; not graded, not part of the draft
  try { const s = JSON.parse(localStorage.getItem(UI_KEY) || 'null'); if (s) { if (s.reg === 'upper' || s.reg === 'bass') ui.reg = s.reg; if ([2, 4, 8, 16].indexOf(+s.len) >= 0) ui.len = +s.len; } } catch (e) {}
  const saveUi = () => { try { localStorage.setItem(UI_KEY, JSON.stringify({ reg: ui.reg, len: ui.len })); } catch (e) {} };
  function controls(el, state, ctx) {
    const d = el.ownerDocument, fx = (ctx && ctx.fixture) || createFixture(state.seed);
    const h = (tag, attrs, kids) => { const e = d.createElement(tag); Object.keys(attrs || {}).forEach(k => { if (k === 'text') e.textContent = attrs[k]; else if (k === 'on') Object.keys(attrs.on).forEach(ev => e.addEventListener(ev, attrs.on[ev])); else e.setAttribute(k, attrs[k]); }); (kids || []).forEach(c => e.appendChild(c)); return e; };
    const dispatch = a => { try { ctx.dispatch(a); } catch (err) { msg.textContent = err.message; } };
    const render = () => {
      el.textContent = '';
      const wrap = h('div', { class: 'lab-roll', style: 'max-width:100%;box-sizing:border-box' });
      wrap.appendChild(h('p', { text: 'Choose a bar and register, then press grid cells to place or remove a note. Arrow keys move around the grid; Space or Enter toggles. Each cell is an 8th note; the Length menu sets how long a new note rings.' }));
      const bar = h('div', { role: 'group', 'aria-label': 'Bar', style: 'display:flex;flex-wrap:wrap;gap:.4em' });
      for (let b = 0; b < BARS; b++) bar.appendChild(h('button', { type: 'button', 'aria-pressed': String(ui.bar === b), text: 'Bar ' + (b + 1), on: { click: () => { ui.bar = b; render(); } } }));
      wrap.appendChild(bar);
      const regSel = h('select', { 'aria-label': 'Register', id: 'roll-reg', on: { change: e => { ui.reg = e.target.value; ui.focus = null; saveUi(); render(); } } }, [
        h('option', { value: 'upper', text: 'Chord register (MIDI 55–83)' }), h('option', { value: 'bass', text: 'Bass register (MIDI 28–54)' })]);
      regSel.value = ui.reg;
      const lenSel = h('select', { 'aria-label': 'New note length', id: 'roll-len', on: { change: e => { ui.len = +e.target.value; saveUi(); } } },
        [[2, 'Eighth note (2 steps)'], [4, 'Quarter (4)'], [8, 'Half (8)'], [16, 'Whole bar (16)']].map(o => h('option', { value: String(o[0]), text: o[1] })));
      lenSel.value = String(ui.len);
      wrap.appendChild(h('div', { style: 'display:flex;flex-wrap:wrap;gap:.8em;margin:.5em 0' }, [
        h('label', { for: 'roll-reg', text: 'Register ' }), regSel, h('label', { for: 'roll-len', text: 'Length ' }), lenSel]));
      const lo = ui.reg === 'upper' ? fx.upper.min : fx.bass.min, hi = ui.reg === 'upper' ? fx.upper.max : fx.bass.max, base = ui.bar * STEPS;
      const rows = []; for (let p = hi; p >= lo; p--) rows.push(p);
      const cols = []; for (let s = 0; s < STEPS; s += fx.grid) cols.push(s);
      const table = h('table', { role: 'grid', 'aria-label': 'Piano roll, bar ' + (ui.bar + 1) + ', ' + (ui.reg === 'upper' ? 'chord' : 'bass') + ' register', style: 'border-collapse:collapse;table-layout:fixed;width:100%' });
      const head = h('tr'); head.appendChild(h('th', { scope: 'col', text: 'Pitch', style: 'width:5em' }));
      cols.forEach(s => head.appendChild(h('th', { scope: 'col', text: s % 4 === 0 ? 'Beat ' + (s / 4 + 1) : '·', title: 'Step ' + s })));
      table.appendChild(h('thead', {}, [head]));
      const tb = h('tbody'); const cells = [];
      const fr = ui.focus && ui.focus.reg === ui.reg ? ui.focus : { r: 0, c: 0 };
      rows.forEach((p, ri) => {
        const tr = h('tr'); tr.appendChild(h('th', { scope: 'row', text: flName(p) + ' (' + p + ')', style: 'font-weight:normal;text-align:left;white-space:nowrap' })); cells[ri] = [];
        cols.forEach((s, ci) => {
          const on = state.notes.some(n => n.pitch === p && n.step === base + s);
          const held = !on && state.notes.some(n => n.pitch === p && n.step < base + s && n.step + n.len > base + s);
          const btn = h('button', { type: 'button', 'aria-pressed': String(on), 'aria-label': 'Bar ' + (ui.bar + 1) + ' step ' + s + ' ' + flName(p) + ' MIDI ' + p + (on ? ' on' : held ? ' held' : ' off'), tabindex: ri === fr.r && ci === fr.c ? '0' : '-1',
            style: 'width:100%;min-width:0;height:1.6em;padding:0;' + (on ? 'background:#2b6cb0;color:#fff' : held ? 'background:#bcd2ea' : ''), text: on ? '■' : held ? '─' : '' ,
            on: { click: () => { ui.focus = { reg: ui.reg, r: ri, c: ci }; dispatch({ type: 'toggle', step: base + s, pitch: p, len: ui.len }); },
              keydown: e => { const dr = { ArrowUp: -1, ArrowDown: 1 }[e.key] || 0, dc = { ArrowLeft: -1, ArrowRight: 1 }[e.key] || 0; if (!dr && !dc) return; e.preventDefault(); const nr = Math.max(0, Math.min(rows.length - 1, ri + dr)), nc = Math.max(0, Math.min(cols.length - 1, ci + dc)); ui.focus = { reg: ui.reg, r: nr, c: nc }; const t = cells[nr][nc]; if (t) { btn.setAttribute('tabindex', '-1'); t.setAttribute('tabindex', '0'); t.focus(); } } } });
          cells[ri][ci] = btn; tr.appendChild(h('td', { style: 'padding:1px;' + (s % 4 === 0 ? 'border-left:2px solid #888' : '') }, [btn]));
        });
        tb.appendChild(tr);
      });
      table.appendChild(tb);
      wrap.appendChild(h('div', { style: 'max-width:100%;max-height:22em;overflow:auto' }, [table]));
      // list editor
      const ta = h('textarea', { id: 'roll-text', rows: '5', style: 'width:100%;box-sizing:border-box', 'aria-label': 'All notes as text, one per line: step pitch length' });
      ta.value = state.notes.map(n => n.step + ' ' + n.pitch + ' ' + n.len).join('\n');
      const msg = h('p', { role: 'status', 'aria-live': 'polite', text: '' });
      wrap.appendChild(h('details', { open: 'open' }, [h('summary', { text: 'Text editor (step 0–63, MIDI pitch, length in steps; one note per line)' }), h('label', { for: 'roll-text', text: 'Notes' }), ta,
        h('button', { type: 'button', text: 'Apply text', on: { click: () => { try { const notes = ta.value.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const p = l.split(/[\s,:]+/).map(Number); return { step: p[0], pitch: p[1], len: p[2] }; }); ctx.dispatch({ type: 'set', notes }); } catch (err) { msg.textContent = err.message; } } } }), msg]));
      const list = h('ul', { 'aria-label': 'Placed notes' });
      state.notes.forEach(n => list.appendChild(h('li', {}, [d.createTextNode('Bar ' + (Math.floor(n.step / STEPS) + 1) + ' step ' + (n.step % STEPS) + ': ' + flName(n.pitch) + ', ' + n.len + ' steps '),
        h('button', { type: 'button', 'aria-label': 'Remove note at step ' + n.step + ' ' + flName(n.pitch), text: 'Remove', on: { click: () => dispatch({ type: 'remove', step: n.step, pitch: n.pitch }) } })])));
      wrap.appendChild(list);
      wrap.appendChild(h('button', { type: 'button', text: 'Clear all notes', on: { click: () => dispatch({ type: 'clear' }) } }));
      el.appendChild(wrap);
      if (ui.focus && ui.focus.reg === ui.reg && cells[ui.focus.r] && cells[ui.focus.r][ui.focus.c] && d.activeElement === d.body) cells[ui.focus.r][ui.focus.c].focus();
    };
    render();
  }

  const def = {
    id: 'roll', lessonId: '10', title: 'Score Lab: Construct a minor-key progression', rubricVersion: 'roll-rubric-3.0', passMark: 80,
    weights: { chord: 40, rhythm: 30, bass: 30 },
    labels: { chord: 'Each bar contains its chord tones (any inversion, any octave in range)', rhythm: 'One chord change per bar, on beat 1, on the 8th-note grid', bass: 'An independent bass note on the chord root, below the chord' },
    evaluation: 'Deterministic model of the note data you place (pitch classes, steps and lengths). It is not rendered audio and not human feedback.',
    task, createFixture, createState, edit, score, controls
  };
  return def;
}));
