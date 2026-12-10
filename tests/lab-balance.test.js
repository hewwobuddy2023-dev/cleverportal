'use strict';
// Score Lab balance (A5.13, T-04) tests: `node tests/lab-balance.test.js`
const assert = require('assert'), path = require('path');
const LAB = path.join(__dirname, '..', 'app', 'scorelab', 'labs', 'balance.js');
const KIT = require(path.join(__dirname, '..', 'app', 'scorelab', 'labkit.js'));
let pass = 0, fail = 0;
function t(n, f) { try { f(); pass++; console.log('  ok  ' + n); } catch (e) { fail++; console.log('FAIL ' + n + '\n  ' + (e.stack || e.message).split('\n').slice(0, 3).join('\n  ')); } }
const total = r => r.objectives.reduce((a, o) => a + o.points, 0);
const obj = (r, id) => r.objectives.find(o => o.id === id);
const codes = r => r.criticalFailures.map(c => c.code);
const act = (type, stem, value) => ({ type, stem, value });

// Registration hook: the def registers itself only when ScoreLabKit exists as a global.
const registered = [];
globalThis.ScoreLabKit = { register: d => registered.push(d) };
delete require.cache[require.resolve(LAB)];
const def = require(LAB);
delete globalThis.ScoreLabKit;

// Route A: trims only, master 0 dB. Route B: trims raised 6 dB with the master fader at -6 dB.
// Both solve the same arithmetic: stems keep their relative levels, the master peak lands mid-window.
function solve(fx, route) {
  const rel = {}; rel[fx.reference] = 0;
  Object.keys(fx.balance).forEach(s => rel[s] = (fx.balance[s][0] + fx.balance[s][1]) / 2);
  const S = Object.keys(rel).reduce((a, s) => a + Math.pow(10, rel[s] / 20), 0);
  const mid = (fx.peakRange[0] + fx.peakRange[1]) / 2, m = route === 'B' ? -6 : 0;
  const K = mid - m - 20 * Math.log10(S);
  let st = def.createState(fx);
  st = def.edit(st, { type: 'master', value: m });
  fx.stems.forEach(s => { st = def.edit(st, act('trim', s, Math.round((K + rel[s] - fx.src[s]) * 2) / 2)); });
  return def.edit(st, { type: 'graph', value: 'Peak check' });
}
const apply = (st, acts) => acts.reduce((s, a) => def.edit(s, a), st);

t('metadata: weights 40/40/20 sum to 100, labels, lesson placeholder, evaluation is arithmetic not audio', () => {
  assert.deepStrictEqual(def.weights, { peak: 40, balance: 40, graph: 20 });
  assert.strictEqual(Object.values(def.weights).reduce((a, b) => a + b), 100);
  Object.keys(def.weights).forEach(k => assert(typeof def.labels[k] === 'string' && def.labels[k].length > 10, 'label ' + k));
  assert.strictEqual(def.id, 'balance'); assert.strictEqual(def.passMark, 80); assert.strictEqual(def.lessonId, '41');
  assert(/arithmetic/i.test(def.evaluation)); assert(/not rendered audio/i.test(def.evaluation));
  ['task', 'createFixture', 'createState', 'edit', 'score', 'controls'].forEach(k => assert.strictEqual(typeof def[k], 'function', k));
});
t('registers with ScoreLabKit when the global exists, exports the same def, and passes kit validation', () => {
  assert.strictEqual(registered.length, 1); assert.strictEqual(registered[0], def);
  assert.strictEqual(KIT.register(def), def); assert.strictEqual(KIT.get('balance'), def);
});
t('initial (unedited) state is scorable, not a pass, and clips at the master', () => {
  [0, 1, 2].forEach(seed => { const r = KIT.score(def, def.createState(def.createFixture(seed))); assert.notStrictEqual(r.status, 'unscorable'); assert.notStrictEqual(r.status, 'passed'); assert(codes(r).includes('master-clip'), 'seed ' + seed); });
});
[0, 1, 2, 3, 4, 5, 6, 7, 8].forEach(seed => {
  const fx = def.createFixture(seed);
  ['A', 'B'].forEach(route => t('seed ' + seed + ' route ' + route + ' passes with 100 and no critical failure', () => {
    const r = KIT.score(def, solve(fx, route), { fixture: fx });
    assert.strictEqual(r.status, 'passed', JSON.stringify(r.objectives.map(o => [o.id, o.points, o.feedbackCode])));
    assert.strictEqual(total(r), 100); assert.deepStrictEqual(codes(r), []);
  }));
});
t('the two routes are genuinely different (master fader and every trim differ)', () => {
  const fx = def.createFixture(0), a = solve(fx, 'A'), b = solve(fx, 'B');
  assert.notStrictEqual(a.master, b.master); fx.stems.forEach(s => assert.notStrictEqual(a.tracks[s].trim, b.tracks[s].trim, s));
});
t('negative: monitor-only attenuation changes no objective and does not pass a failing mix', () => {
  const fx = def.createFixture(0), hot = apply(def.createState(fx), [act('master', null, 2)]);
  const quiet = def.edit(hot, act('monitor', null, -40));
  const a = def.score(hot), b = def.score(quiet);
  assert.deepStrictEqual(a.objectives, b.objectives); assert.deepStrictEqual(a.criticalFailures, b.criticalFailures);
  assert.notStrictEqual(KIT.score(def, quiet, { fixture: fx }).status, 'passed');
  assert(/monitor/i.test(obj(b, 'peak').feedback));
});
t('negative: monitor-only attenuation on a passing solution is not what made it pass (signal unchanged)', () => {
  const fx = def.createFixture(1), s = solve(fx, 'A'), m = def.edit(s, act('monitor', null, -30));
  assert.deepStrictEqual(def.score(m).objectives, def.score(s).objectives);
});
t('negative: upstream clipping fails even when the master peak is in the window', () => {
  const fx = def.createFixture(0), s = solve(fx, 'A');
  const hotDrums = def.edit(s, act('trim', 'drums', 1 - fx.src.drums)); // drums source + trim = +1 dBFS
  const mid = (fx.peakRange[0] + fx.peakRange[1]) / 2;
  const lowered = def.edit(hotDrums, act('master', null, hotDrums.master + (mid - def.measure(fx, hotDrums).master))); // master pulled back to the window midpoint
  const r = def.score(lowered);
  assert(codes(r).includes('upstream-clip')); assert.strictEqual(obj(r, 'peak').points, 40, 'master itself is in the window');
  assert.notStrictEqual(KIT.score(def, lowered, { fixture: fx }).status, 'passed');
});
t('negative: master-only fix (trims left at zero) cannot pass: balance is not met', () => {
  const fx = def.createFixture(0), r = def.score(apply(def.createState(fx), [act('master', null, -12)]));
  assert(obj(r, 'balance').points < 40); assert.notStrictEqual(KIT.score(def, apply(def.createState(fx), [act('master', null, -12)]), { fixture: fx }).status, 'passed');
});
t('negative: muting a stem is missing signal (critical) and cannot pass', () => {
  const fx = def.createFixture(0), s = solve(fx, 'A'), r = def.score(def.edit(s, act('mute', 'bass', true)));
  assert(codes(r).includes('missing-signal')); assert.strictEqual(KIT.score(def, def.edit(s, act('mute', 'bass', true)), { fixture: fx }).status, 'needs-work');
});
t('graph: unnamed or default-named graph loses its 10 points and cannot pass', () => {
  const fx = def.createFixture(0), s = solve(fx, 'A');
  const unnamed = def.edit(s, act('graph', null, ''));
  let r = def.score(unnamed); assert.strictEqual(obj(r, 'graph').feedbackCode, 'GRAPH_UNNAMED'); assert.strictEqual(obj(r, 'graph').points, 10);
  assert.strictEqual(KIT.score(def, unnamed, { fixture: fx }).status, 'needs-work');
  r = def.score(def.edit(s, act('graph', null, 'graph'))); assert.strictEqual(obj(r, 'graph').feedbackCode, 'GRAPH_UNNAMED');
});
t('partial credit: bass left at 0 dB gets directional balance feedback with partial points', () => {
  const fx = def.createFixture(0), s = solve(fx, 'A'), base = s.tracks.bass.trim;
  const off = def.edit(s, act('trim', 'bass', base + 6)), r = def.score(off), b = obj(r, 'balance');
  assert(b.points > 0 && b.points < 40, 'points ' + b.points); assert.strictEqual(b.feedbackCode, 'BALANCE_OFF');
  assert(/bass sits [\d.]+ dB too loud/.test(b.feedback), b.feedback);
  assert.notStrictEqual(KIT.score(def, off, { fixture: fx }).status, 'passed');
});
t('partial credit: peak outside the window gets points falling with distance and "lower" direction', () => {
  const fx = def.createFixture(0), s = solve(fx, 'A');
  const near = obj(def.score(def.edit(s, act('master', null, 2))), 'peak'), far = obj(def.score(def.edit(s, act('master', null, 4))), 'peak');
  assert(near.points > far.points && far.points > 0 && near.points < 40); assert.strictEqual(near.feedbackCode, 'PEAK_HOT'); assert(/Lower/.test(near.feedback) || /lower/.test(near.feedback));
});
t('score purity: score does not mutate state and is deterministic; edit bumps revision and does not mutate input', () => {
  const fx = def.createFixture(2), s = solve(fx, 'B'), snap = JSON.stringify(s);
  const r1 = def.score(s), r2 = def.score(s); assert.strictEqual(JSON.stringify(s), snap); assert.deepStrictEqual(r1, r2);
  const s2 = def.edit(s, act('master', null, -1)); assert.strictEqual(s2.revision, s.revision + 1); assert.strictEqual(JSON.stringify(s), snap);
});
t('edit throws on invalid input', () => {
  const s = def.createState(def.createFixture(0));
  assert.throws(() => def.edit(s, act('trim', 'bass', 99))); assert.throws(() => def.edit(s, act('trim', 'nope', 0)));
  assert.throws(() => def.edit(s, act('trim', 'bass', NaN))); assert.throws(() => def.edit(s, act('master', null, 'abc')));
  assert.throws(() => def.edit(s, act('monitor', null, -61))); assert.throws(() => def.edit(s, { type: 'graph', value: 5 }));
  assert.throws(() => def.edit(s, { type: 'nudge' })); assert.throws(() => def.edit(null, act('master', null, 0)));
});
t('fixtures: sig and hash deterministic and distinct per seed; transfer seeds change the task', () => {
  const sigs = new Set(), hashes = new Set();
  for (let i = 0; i < 9; i++) { const f = def.createFixture(i); sigs.add(f.sig); hashes.add(f.hash); assert.strictEqual(f.sig, def.createFixture(i).sig); assert(f.sig.startsWith('balance:' + i + ':')); }
  assert.strictEqual(sigs.size, 9); assert.strictEqual(hashes.size, 9);
  assert.notStrictEqual(def.task(def.createFixture(0)), def.task(def.createFixture(1)));
  assert(def.task(def.createFixture(0)).indexOf('between -6 and -3 dBFS') >= 0);
});
t('fixture tolerances are stated and the reference stem is drums', () => {
  const f = def.createFixture(0); assert.strictEqual(f.reference, 'drums'); assert(/-6 to -3 dBFS/.test(f.tolerances)); assert(/-40 dBFS/.test(f.tolerances));
});
t('stored graph name is truncated to 40 characters, not rejected', () => {
  const s = def.edit(def.createState(def.createFixture(0)), act('graph', null, 'x'.repeat(60)));
  assert.strictEqual(s.graphName.length, 40);
});

// ---- DOM: minimal fake document, enough for controls() ----
function fakeDoc() {
  const doc = {};
  function N(tag, ns) { this.tagName = tag; this.ns = ns || null; this.attrs = {}; this.children = []; this.listeners = {}; this._text = ''; this.parentNode = null; this.ownerDocument = doc; this.value = ''; this.checked = false; }
  N.prototype.setAttribute = function (k, v) { this.attrs[k] = String(v); };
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
t('controls(): every control has an id and a label; trims, mute, master, monitor and graph dispatch actions', () => {
  const doc = fakeDoc(), el = doc.createElement('div'), calls = [];
  def.controls(el, def.createState(def.createFixture(0)), { dispatch: a => calls.push(a) });
  const nodes = walk(el), inputs = nodes.filter(n => n.tagName === 'input');
  const labelFor = new Set(nodes.filter(n => n.tagName === 'label' && n.attrs['for']).map(n => n.attrs['for']));
  inputs.forEach(n => { assert(n.attrs.id, 'control without id'); assert(labelFor.has(n.attrs.id) || n.attrs['aria-label'], 'unlabelled ' + n.attrs.id); });
  ['bal-trim-drums', 'bal-trim-bass', 'bal-trim-keys', 'bal-trim-pad', 'bal-mute-bass', 'bal-master', 'bal-monitor', 'bal-graph'].forEach(id => assert(byId(el, id), 'missing ' + id));
  byId(el, 'bal-trim-bass').value = '-4'; byId(el, 'bal-trim-bass').fire('change');
  byId(el, 'bal-master').value = '-3'; byId(el, 'bal-master').fire('change');
  byId(el, 'bal-monitor').value = '-12'; byId(el, 'bal-monitor').fire('change');
  byId(el, 'bal-graph').value = 'Level check'; byId(el, 'bal-graph').fire('change');
  const cb = byId(el, 'bal-mute-keys'); cb.checked = true; cb.fire('change');
  assert.deepStrictEqual(calls, [{ type: 'trim', stem: 'bass', value: -4 }, { type: 'master', value: -3 }, { type: 'monitor', value: -12 }, { type: 'graph', value: 'Level check' }, { type: 'mute', stem: 'keys', value: true }]);
  const s = def.createState(def.createFixture(0)); calls.forEach(a => def.edit(s, a));
});
t('controls() re-renders into the same element without duplicates', () => {
  const doc = fakeDoc(), el = doc.createElement('div');
  def.controls(el, def.createState(def.createFixture(0)), { dispatch() {} });
  const first = walk(el).filter(n => n.attrs.id === 'bal-master').length;
  def.controls(el, def.createState(def.createFixture(1)), { dispatch() {} });
  assert.strictEqual(walk(el).filter(n => n.attrs.id === 'bal-master').length, first); assert.strictEqual(first, 1);
});
// Regression (review A8-R3 single-edit sweep): from the default state of every seed 0-8, each stem trim and mute, master and
// monitor at min, max and mid, and the graph name (empty, a generic word, a named graph). No single edit may pass via ScoreLabKit.score.
[0, 1, 2, 3, 4, 5, 6, 7, 8].forEach(seed => t('single-edit sweep: seed ' + seed + ' default is not a pass and no single UI edit passes', () => {
  const base = def.createState(def.createFixture(seed)), failing = [], mid3 = (lo, hi) => [lo, hi, (lo + hi) / 2], acts = [];
  assert.notStrictEqual(KIT.score(def, base).status, 'passed');
  Object.keys(base.tracks).forEach(s => { mid3(-36, 12).forEach(v => acts.push(act('trim', s, v))); [true, false].forEach(v => acts.push(act('mute', s, v))); });
  mid3(-36, 6).forEach(v => acts.push(act('master', undefined, v)));
  mid3(-60, 0).forEach(v => acts.push(act('monitor', undefined, v)));
  ['', 'graph', 'Peak check'].forEach(v => acts.push(act('graph', undefined, v)));
  acts.forEach(a => { const r = KIT.score(def, def.edit(base, a)); if (r.status === 'passed') failing.push(JSON.stringify(a) + ' total ' + r.total); });
  assert.deepStrictEqual(failing, []);
}));
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
