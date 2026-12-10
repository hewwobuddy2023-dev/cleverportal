'use strict';
const assert = require('assert'), path = require('path');
const LAB = path.join(__dirname, '..', 'app', 'scorelab', 'labs', 'synth.js');
let pass = 0, fail = 0;
function t(n, f) { try { f(); pass++; } catch (e) { fail++; console.log('FAIL ' + n + '\n  ' + e.message); } }
const total = r => r.objectives.reduce((a, o) => a + o.points, 0);
// kit rule: total >= passMark, no critical failure, and every objective at least 50% of its weight
const passed = r => total(r) >= 80 && !r.criticalFailures.length && r.objectives.every(o => o.points >= o.max / 2);
const obj = (r, id) => r.objectives.find(o => o.id === id);
const act = (k, v) => ({ type: 'set', key: k, value: v });
const apply = (st, pairs) => pairs.reduce((s, [k, v]) => def.edit(s, act(k, v)), st);

// Fresh require so the UMD registration hook can be observed.
const registered = [];
globalThis.ScoreLabKit = { register: d => registered.push(d) };
delete require.cache[require.resolve(LAB)];
const def = require(LAB);
delete globalThis.ScoreLabKit;

// Solution routes. Both keep the sustain and release clean; they differ in waveform, octave, level and sustain.
// Route A: sine, root, flat sustain at full level, output -12 dB (mean -12 dB sits on the band edge with tolerance).
// Route B: triangle, root one octave up, sustain 0.8 at -9 dB output (mean -10.9 dB, mid-band).
const ROUTES = {
  A: fx => [['note', fx.rootMidi], ['wave', 'sine'], ['level', -12], ['sustain', 1], ['attack', 1], ['decay', 1], ['release', 10]],
  B: fx => [['note', fx.rootMidi + 12], ['wave', 'triangle'], ['level', -9], ['sustain', 0.8], ['attack', 1], ['decay', 1], ['release', 10]]
};
// Note length is the one free parameter: it must reach the end of the sustain window and clear before the rest.
function solve(fx, route) {
  const base = apply(def.createState(fx), ROUTES[route](fx));
  for (let nb = 1.25; nb <= 2.25; nb += 0.25) {
    const s = def.edit(base, act('noteBeats', nb));
    if (total(def.score(s)) === 100) return s;
  }
  return null;
}

t('metadata: weights sum to 100, required fields, objective labels', () => {
  assert.strictEqual(Object.values(def.weights).reduce((a, b) => a + b), 100);
  assert.deepStrictEqual(Object.keys(def.weights).sort(), ['output', 'release', 'sustain']);
  Object.keys(def.weights).forEach(k => assert(typeof def.labels[k] === 'string' && def.labels[k].length > 10, 'label ' + k));
  assert.strictEqual(def.id, 'synth'); assert.strictEqual(def.lessonId, '31'); assert.strictEqual(def.passMark, 80);
  assert(/arithmetic/i.test(def.evaluation)); assert(/not rendered audio/i.test(def.evaluation));
  ['title', 'rubricVersion'].forEach(k => assert(typeof def[k] === 'string' && def[k].length > 0, k));
  ['task', 'createFixture', 'createState', 'edit', 'score', 'controls'].forEach(k => assert.strictEqual(typeof def[k], 'function', k));
});
t('registers with ScoreLabKit when the global exists, and exports the same def', () => {
  assert.strictEqual(registered.length, 1); assert.strictEqual(registered[0], def);
});
t('initial (unedited) state is not a pass and is scorable', () => {
  const r = def.score(def.createState(def.createFixture(0)));
  assert.notStrictEqual(r.status, 'unscorable'); assert(!passed(r));
  // root note and peak margin earn 24 of 30; the sawtooth start earns no clean-wave credit
  assert.strictEqual(obj(r, 'output').points, 24); assert.strictEqual(obj(r, 'output').feedbackCode, 'OUTPUT_HARSH_WAVE');
});
[0, 1, 2, 3, 4, 5, 6, 7].forEach(seed => {
  const fx = def.createFixture(seed);
  ['A', 'B'].forEach(route => t('seed ' + seed + ' route ' + route + ' passes with full marks', () => {
    const s = solve(fx, route); assert(s, 'no passing note length found');
    const r = def.score(s); assert(passed(r), JSON.stringify(r.objectives.map(o => [o.id, o.points, o.feedbackCode])));
    assert.strictEqual(total(r), 100); assert.deepStrictEqual(r.criticalFailures, []);
  }));
});
t('the two routes are genuinely different patches', () => {
  const fx = def.createFixture(0), a = solve(fx, 'A').patch, b = solve(fx, 'B').patch;
  ['wave', 'note', 'level', 'sustain'].forEach(k => assert.notStrictEqual(a[k], b[k], k + ' should differ'));
});
t('negative: wrong note (a semitone off the root) cannot pass and gets directional feedback', () => {
  const fx = def.createFixture(0), s = apply(solve(fx, 'A'), [['note', fx.rootMidi + 1]]), r = def.score(s), o = obj(r, 'output');
  assert(!passed(r)); assert(r.criticalFailures.some(c => c.code === 'OUTPUT_WRONG_NOTE'));
  assert.strictEqual(o.feedbackCode, 'OUTPUT_WRONG_NOTE'); assert(/Move it down/.test(o.feedback));
});
t('negative: out-of-range octave gets partial output credit, not zero', () => {
  const fx = def.createFixture(0), s = apply(solve(fx, 'A'), [['note', fx.rootMidi + 24]]), o = obj(def.score(s), 'output');
  assert.strictEqual(o.feedbackCode, 'OUTPUT_OCTAVE'); assert(o.points > 0 && o.points < 30); assert(/Move it down by octaves/.test(o.feedback));
});
t('negative: master mute on an otherwise failing patch leaves it failing and changes no score', () => {
  const fx = def.createFixture(0), base = def.createState(fx), muted = def.edit(base, act('masterMute', true));
  const r0 = def.score(base), r1 = def.score(muted);
  assert(!passed(r1)); assert.deepStrictEqual(r1.objectives, r0.objectives);
});
t('negative: monitor trim at -40 dB cannot rescue a failing patch and does not change the measurement', () => {
  const fx = def.createFixture(0), loud = apply(def.createState(fx), [['level', 0]]);
  const trimmed = def.edit(loud, act('monitorTrim', -40));
  assert(!passed(def.score(trimmed))); assert.deepStrictEqual(def.score(trimmed).objectives, def.score(loud).objectives);
  assert.strictEqual(obj(def.score(trimmed), 'sustain').points, obj(def.score(loud), 'sustain').points);
});
t('negative: master mute and monitor trim on a passing solution do not affect its score', () => {
  const fx = def.createFixture(2), s = solve(fx, 'A'), m = def.edit(def.edit(s, act('masterMute', true)), act('monitorTrim', -40));
  assert.deepStrictEqual(def.score(m).objectives, def.score(s).objectives); assert.strictEqual(total(def.score(m)), 100);
});
t('partial credit: quiet sustain (-14 dB) gets partial level credit with "too quiet, raise" feedback', () => {
  const fx = def.createFixture(0), s = apply(solve(fx, 'A'), [['level', -14]]), r = def.score(s), o = obj(r, 'sustain');
  assert(o.points > 0 && o.points < 35, 'points ' + o.points); assert.strictEqual(o.feedbackCode, 'SUSTAIN_LOW');
  assert(/too quiet/.test(o.feedback) && /Raise/.test(o.feedback)); assert.deepStrictEqual(r.criticalFailures, []);
  assert(o.points < obj(def.score(solve(fx, 'A')), 'sustain').points, 'quieter than the band must score below a pass');
});
t('partial credit: loud sustain (0 dB) gets "too loud, lower" feedback', () => {
  const fx = def.createFixture(0), s = apply(solve(fx, 'A'), [['level', 0]]), o = obj(def.score(s), 'sustain');
  assert.strictEqual(o.feedbackCode, 'SUSTAIN_HIGH'); assert(/too loud/.test(o.feedback) && /Lower/.test(o.feedback));
});
t('partial credit: release that overlaps the rest gets directional "shorten the release" feedback', () => {
  const fx = def.createFixture(0), s = apply(solve(fx, 'A'), [['release', 900]]), r = def.score(s), o = obj(r, 'release');
  assert.strictEqual(o.feedbackCode, 'RELEASE_OVERLAP'); assert(o.points > 0 && o.points < 35); assert(/Shorten the release/.test(o.feedback)); assert(!passed(r));
});
t('negative: abrupt release (below minimum) is flagged and loses the clean note-off credit', () => {
  const fx = def.createFixture(0), s = apply(solve(fx, 'A'), [['release', 1]]), o = obj(def.score(s), 'release');
  assert.strictEqual(o.feedbackCode, 'RELEASE_ABRUPT'); assert(/click/.test(o.feedback)); assert(o.points < 35);
});
t('negative: sawtooth (harsh) waveform loses output credit with a waveform hint', () => {
  const fx = def.createFixture(0), s = apply(solve(fx, 'A'), [['wave', 'sawtooth']]), o = obj(def.score(s), 'output');
  assert.strictEqual(o.feedbackCode, 'OUTPUT_HARSH_WAVE'); assert(o.points < 30); assert(/sine or triangle/.test(o.feedback));
});
t('negative: note too short to finish the sustain window is flagged', () => {
  const fx = def.createFixture(0), s = apply(solve(fx, 'A'), [['noteBeats', 0.5]]), o = obj(def.score(s), 'sustain');
  assert(!passed(def.score(s))); assert(/before the sustain window finishes/.test(o.feedback));
});
t('score purity: score() does not mutate state and is deterministic', () => {
  const fx = def.createFixture(1), s = solve(fx, 'B'), snap = JSON.stringify(s);
  const r1 = def.score(s), r2 = def.score(s); assert.strictEqual(JSON.stringify(s), snap); assert.deepStrictEqual(r1, r2);
});
t('edit bumps revision by one and does not mutate the input state', () => {
  const s = def.createState(def.createFixture(0)), snap = JSON.stringify(s);
  const s2 = def.edit(s, act('level', -11)); assert.strictEqual(s2.revision, s.revision + 1); assert.strictEqual(s2.patch.level, -11);
  assert.strictEqual(JSON.stringify(s), snap); assert.strictEqual(s.patch.level, def.createFixture(0).start.level);
  const s3 = def.edit(s2, act('wave', 'sine')); assert.strictEqual(s3.revision, 2);
});
t('edit throws on invalid input', () => {
  const s = def.createState(def.createFixture(0));
  assert.throws(() => def.edit(s, act('level', 1)));                     // above range
  assert.throws(() => def.edit(s, act('note', 61)));                     // above range
  assert.throws(() => def.edit(s, act('attack', 0)));                    // below range
  assert.throws(() => def.edit(s, act('sustain', NaN)));                 // not finite
  assert.throws(() => def.edit(s, act('sustain', '0.5')));               // not a number
  assert.throws(() => def.edit(s, act('wave', 'pulse')));                // unknown waveform
  assert.throws(() => def.edit(s, act('masterMute', 'yes')));            // not boolean
  assert.throws(() => def.edit(s, act('monitorTrim', -41)));             // below range
  assert.throws(() => def.edit(s, act('bogus', 1)));                     // unknown control
  assert.throws(() => def.edit(s, { type: 'nudge', key: 'level', value: 1 })); // unknown action
  assert.throws(() => def.edit(null, act('level', 1)));                  // invalid state
});
t('fixture sig and hash are deterministic, distinct per seed, and seeds > 0 differ from seed 0', () => {
  const sigs = new Set(), hashes = new Set();
  for (let i = 0; i < 9; i++) {
    const f = def.createFixture(i); sigs.add(f.sig); hashes.add(f.hash);
    assert.strictEqual(f.sig, def.createFixture(i).sig); assert.strictEqual(f.sig, 'synth:' + i + ':' + f.hash);
  }
  assert.strictEqual(sigs.size, 9); assert.strictEqual(hashes.size, 9);
  const f0 = def.createFixture(0);
  for (let i = 1; i < 9; i++) {
    const f = def.createFixture(i);
    assert(f.bpm !== f0.bpm || f.rootMidi !== f0.rootMidi || f.symptom !== f0.symptom, 'seed ' + i + ' must differ from seed 0');
    assert.notStrictEqual(def.task(f), def.task(f0), 'task text for seed ' + i);
  }
  assert(def.createFixture(4).bpm !== def.createFixture(0).bpm, 'seed 4 is a tempo transfer of seed 0');
  assert(typeof def.task(def.createFixture(1)) === 'string' && def.task(def.createFixture(1)).indexOf(String(def.createFixture(1).bpm)) >= 0);
});

// ---- DOM: a minimal fake document, enough for controls() ----
function fakeDoc() {
  const doc = {};
  function N(tag, ns) { this.tagName = tag; this.ns = ns || null; this.attrs = {}; this.children = []; this.listeners = {}; this._text = ''; this.parentNode = null; this.ownerDocument = doc; this.value = ''; this.checked = false; }
  N.prototype.setAttribute = function (k, v) { this.attrs[k] = String(v); };
  N.prototype.getAttribute = function (k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; };
  N.prototype.appendChild = function (c) { c.parentNode = this; this.children.push(c); return c; };
  N.prototype.addEventListener = function (ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); };
  N.prototype.fire = function (ev) { (this.listeners[ev] || []).forEach(fn => fn({ type: ev, target: this })); };
  Object.defineProperty(N.prototype, 'textContent', {
    get() { return this._text + this.children.map(c => c.textContent).join(''); },
    set(v) { this.children = []; this._text = String(v); }
  });
  doc.createElement = tag => new N(tag, null);
  doc.createElementNS = (ns, tag) => new N(tag, ns);
  return doc;
}
function walk(node, out) { out = out || []; out.push(node); node.children.forEach(c => walk(c, out)); return out; }
const byId = (root, id) => walk(root).find(n => n.attrs.id === id);

t('controls() renders labelled controls that dispatch set actions', () => {
  const doc = fakeDoc(), el = doc.createElement('div'), calls = [];
  const state = def.createState(def.createFixture(0));
  def.controls(el, state, { dispatch: a => calls.push(a) });
  const nodes = walk(el);
  const inputs = nodes.filter(n => n.tagName === 'input' || n.tagName === 'select');
  const labelFor = new Set(nodes.filter(n => n.tagName === 'label' && n.attrs['for']).map(n => n.attrs['for']));
  assert(inputs.length >= 16, 'controls rendered: ' + inputs.length);
  inputs.forEach(n => {
    assert(n.attrs.id, 'control without id: ' + n.tagName);
    assert(n.attrs['aria-label'] || labelFor.has(n.attrs.id), 'unlabelled control ' + n.attrs.id);
  });
  ['synth-note', 'synth-level', 'synth-attack', 'synth-decay', 'synth-sustain', 'synth-release', 'synth-noteBeats', 'synth-wave', 'synth-mute', 'synth-monitorTrim'].forEach(id => assert(byId(el, id), 'missing ' + id));
  assert(walk(el).some(n => n.tagName === 'svg' && n.attrs.role === 'img' && /Envelope level/.test(n.attrs['aria-label'])), 'envelope svg');
  // range and number mirror each other and report the current value in the label
  assert.strictEqual(byId(el, 'synth-level').value, String(state.patch.level));
  assert(/Output level: -10 dB/.test(walk(el).find(n => n.tagName === 'label' && n.attrs['for'] === 'synth-level').textContent));
});
t('controls(): range input change dispatches the set action; out-of-range input is clamped, never sent invalid', () => {
  const doc = fakeDoc(), el = doc.createElement('div'), calls = [];
  def.controls(el, def.createState(def.createFixture(0)), { dispatch: a => calls.push(a) });
  byId(el, 'synth-level').value = '-14'; byId(el, 'synth-level').fire('input');
  byId(el, 'synth-sustain-n').value = '7'; byId(el, 'synth-sustain-n').fire('change');
  byId(el, 'synth-attack').value = '-5'; byId(el, 'synth-attack').fire('input');
  assert.deepStrictEqual(calls[0], act('level', -14));
  assert.deepStrictEqual(calls[1], act('sustain', 1));
  assert.deepStrictEqual(calls[2], act('attack', 1));
  // every dispatched action must be accepted by edit()
  const s = def.createState(def.createFixture(0)); calls.forEach(a => def.edit(s, a));
});
t('controls(): mute, waveform and trim dispatch the right actions', () => {
  const doc = fakeDoc(), el = doc.createElement('div'), calls = [];
  def.controls(el, def.createState(def.createFixture(0)), { dispatch: a => calls.push(a) });
  const cb = byId(el, 'synth-mute'); cb.checked = true; cb.fire('change');
  const sel = byId(el, 'synth-wave'); sel.value = 'triangle'; sel.fire('change');
  byId(el, 'synth-monitorTrim').value = '-12'; byId(el, 'synth-monitorTrim').fire('input');
  assert.deepStrictEqual(calls, [act('masterMute', true), act('wave', 'triangle'), act('monitorTrim', -12)]);
  assert(byId(el, 'synth-wave').children.length === 4, 'four waveform options');
});
t('controls() re-renders cleanly into the same element (no duplicated controls)', () => {
  const doc = fakeDoc(), el = doc.createElement('div');
  def.controls(el, def.createState(def.createFixture(0)), { dispatch() {} });
  const first = walk(el).filter(n => n.attrs.id === 'synth-level').length;
  def.controls(el, def.createState(def.createFixture(1)), { dispatch() {} });
  assert.strictEqual(walk(el).filter(n => n.attrs.id === 'synth-level').length, first); assert.strictEqual(first, 1);
});

// Regression (review A8-R2 H3): a 1 ms release on the seed-1 task must not pass through ScoreLabKit.score.
const KIT = require('../app/scorelab/labkit.js');
t('regression H3: 1 ms release (seed 1) is not a pass via ScoreLabKit.score and names the click', () => {
  const base = solve(def.createFixture(1), 'A'); assert(base, 'no seed-1 route A solution');
  const r = KIT.score(def, apply(base, [['release', 1]]));
  assert.notStrictEqual(r.status, 'passed'); assert.strictEqual(obj(r, 'release').feedbackCode, 'RELEASE_ABRUPT');
  assert(obj(r, 'release').points < 0.8 * 35, 'release ' + obj(r, 'release').points); assert(/click/.test(obj(r, 'release').feedback));
});
// Regression (T-06, review A8-R2 H3 sustain residual): seed 3, root note, sine, release 10, note 1.25 beats, then one decay change to 905 ms.
// Before the fix this state scored 93 and status passed with the sustain objective at 28/35 (mean -13.8 dBFS, 1.3 dB below the band).
t('regression T-06: seed-3 out-of-band sustain (28/35 before the fix) no longer returns passed', () => {
  const fx = def.createFixture(3);
  const base = apply(def.createState(fx), [['note', fx.rootMidi], ['wave', 'sine'], ['release', 10], ['noteBeats', 1.25]]);
  const s = def.edit(base, act('decay', 905)), r = KIT.score(def, s);
  assert.notStrictEqual(r.status, 'passed', 'total ' + total(r));
  assert(obj(r, 'sustain').points < 0.8 * 35, 'sustain ' + obj(r, 'sustain').points); assert.strictEqual(obj(r, 'sustain').feedbackCode, 'SUSTAIN_LOW');
  assert(/too quiet/.test(obj(r, 'sustain').feedback));
});
t('regression T-06: both valid routes still score 100 on every seed 0-7 after the sustain rule change', () => {
  [0, 1, 2, 3, 4, 5, 6, 7, 8].forEach(seed => ['A', 'B'].forEach(route => { const r = def.score(solve(def.createFixture(seed), route)); assert.strictEqual(total(r), 100, 'seed ' + seed + ' ' + route); }));
});
// Regression (review A8-R3 sweep, synth seed 3): exhaustive single UI edit from the default state of every seed 0-8. Each
// range control is tried at min, max, mid and every slider step, each waveform option and the mute toggle. No single edit
// may pass through ScoreLabKit.score. (seed 3 sustain-only fix used to pass at 87 because the release was already fine.)
const UI_RANGES = { note: [12, 60, 1], level: [-36, 0, 0.5], attack: [1, 500, 1], decay: [1, 2000, 1], sustain: [0, 1, 0.01], release: [1, 2000, 1], noteBeats: [0.25, 4, 0.25], monitorTrim: [-40, 0, 1] };
function uiEdits() {
  const out = [];
  Object.keys(UI_RANGES).forEach(k => { const [lo, hi, st] = UI_RANGES[k]; for (let i = 0; lo + i * st <= hi + 1e-9; i++) out.push(act(k, Math.round((lo + i * st) * 1000) / 1000)); });
  ['sine', 'triangle', 'sawtooth', 'square'].forEach(w => out.push(act('wave', w)));
  [true, false].forEach(v => out.push(act('masterMute', v)));
  return out;
}
[0, 1, 2, 3, 4, 5, 6, 7, 8].forEach(seed => t('single-edit sweep: seed ' + seed + ' default is not a pass and no single UI edit passes', () => {
  const base = def.createState(def.createFixture(seed));
  assert.notStrictEqual(KIT.score(def, base).status, 'passed');
  const failing = [];
  uiEdits().forEach(a => { const r = KIT.score(def, def.edit(base, a)); if (r.status === 'passed') failing.push(JSON.stringify(a) + ' total ' + r.total); });
  assert.deepStrictEqual(failing, []);
}));
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
