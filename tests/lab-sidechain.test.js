'use strict';
const assert = require('assert'), path = require('path');
const LAB = path.join(__dirname, '..', 'app', 'scorelab', 'labs', 'sidechain.js');
let pass = 0, fail = 0;
function t(n, f) { try { f(); pass++; } catch (e) { fail++; console.log('FAIL ' + n + '\n  ' + e.message); } }
const total = r => r.objectives.reduce((a, o) => a + o.points, 0);
// kit rule (labkit.js score): total >= passMark, no critical failure, and every objective at least 80% of its weight
const passed = r => total(r) >= 80 && !r.criticalFailures.length && r.objectives.every(o => o.points >= o.max * 0.8);
const obj = (r, id) => r.objectives.find(o => o.id === id);
const act = (k, v) => ({ type: 'set', key: k, value: v });
const apply = (st, pairs) => pairs.reduce((s, [k, v]) => def.edit(s, act(k, v)), st);

// Fresh require so the UMD registration hook can be observed.
const registered = [];
globalThis.ScoreLabKit = { register: d => registered.push(d) };
delete require.cache[require.resolve(LAB)];
const def = require(LAB);
delete globalThis.ScoreLabKit;

// Two distinct kick-keyed solutions. A: shallow dip, fast attack, no hold. B: deeper dip with a short hold and a
// faster release. Both are scored against each fixture's own kick interval, so they transfer across seeds.
const ROUTES = {
  A: [['key', 'kick'], ['bypass', false], ['depth', 4], ['attack', 2], ['hold', 0], ['release', 300], ['bass', -10], ['kick', -8]],
  B: [['key', 'kick'], ['bypass', false], ['depth', 6], ['attack', 5], ['hold', 10], ['release', 200], ['bass', -10], ['kick', -8]]
};
const route = r => apply(def.createState(def.createFixture(0)), ROUTES[r]);
const withChange = (base, k, v) => apply(base, [[k, v]]);
const solved = (seed, r) => apply(def.createState(def.createFixture(seed)), ROUTES[r]);

t('metadata: weights sum to 100, required fields, objective labels', () => {
  assert.strictEqual(Object.values(def.weights).reduce((a, b) => a + b), 100);
  assert.deepStrictEqual(Object.keys(def.weights).sort(), ['duck', 'preserve', 'recover']);
  Object.keys(def.weights).forEach(k => assert(typeof def.labels[k] === 'string' && def.labels[k].length > 10, 'label ' + k));
  assert.strictEqual(def.id, 'sidechain'); assert.strictEqual(def.lessonId, '42'); assert.strictEqual(def.passMark, 80);
  assert(/arithmetic/i.test(def.evaluation)); assert(/not rendered audio/i.test(def.evaluation));
  ['title', 'rubricVersion'].forEach(k => assert(typeof def[k] === 'string' && def[k].length > 0, k));
  ['task', 'createFixture', 'createState', 'edit', 'score', 'controls'].forEach(k => assert.strictEqual(typeof def[k], 'function', k));
});
t('registers with ScoreLabKit when the global exists, and exports the same def', () => {
  assert.strictEqual(registered.length, 1); assert.strictEqual(registered[0], def);
});
t('initial (unedited) state is scorable, not a pass, and shows no ducking yet', () => {
  const r = def.score(def.createState(def.createFixture(0)));
  assert.notStrictEqual(r.status, 'unscorable'); assert(!passed(r)); assert(total(r) < 80);
  assert.strictEqual(obj(r, 'duck').points, 0); assert.strictEqual(obj(r, 'duck').feedbackCode, 'DUCK_TOO_LITTLE');
  assert.strictEqual(obj(r, 'recover').feedbackCode, 'RECOVER_NA');
});
[0, 1, 2, 3, 4, 5, 6, 7, 8].forEach(seed => {
  ['A', 'B'].forEach(r => t('seed ' + seed + ' route ' + r + ' passes with full marks', () => {
    const s = solved(seed, r), res = def.score(s);
    assert(passed(res), JSON.stringify(res.objectives.map(o => [o.id, o.points, o.feedbackCode])));
    assert.strictEqual(total(res), 100); assert.deepStrictEqual(res.criticalFailures, []);
  }));
});
t('the two routes are genuinely different patches', () => {
  const a = solved(0, 'A').patch, b = solved(0, 'B').patch;
  ['depth', 'attack', 'hold', 'release'].forEach(k => assert.notStrictEqual(a[k], b[k], k + ' should differ'));
});
t('negative: bypass cannot pass even with otherwise good settings', () => {
  const s = withChange(solved(0, 'A'), 'bypass', true), r = def.score(s);
  assert(!passed(r)); assert.strictEqual(obj(r, 'duck').feedbackCode, 'DUCK_BYPASSED'); assert(/Switch bypass off/.test(obj(r, 'duck').feedback));
  assert.strictEqual(obj(r, 'duck').points, 0);
});
t('negative: keying the ducking from the bass cannot pass and is named', () => {
  const s = withChange(solved(0, 'A'), 'key', 'bass'), r = def.score(s);
  assert(!passed(r)); assert.strictEqual(obj(r, 'duck').feedbackCode, 'DUCK_WRONG_KEY'); assert(/keyed from the bass/.test(obj(r, 'duck').feedback));
  assert.strictEqual(obj(r, 'recover').points, 0);
});
t('partial credit: shallow dip (2 dB, below 3 dB) gets partial duck credit and "increase the depth" feedback', () => {
  const s = withChange(solved(0, 'A'), 'depth', 2), r = def.score(s), o = obj(r, 'duck');
  assert(o.points > 0 && o.points < 35, 'points ' + o.points); assert.strictEqual(o.feedbackCode, 'DUCK_TOO_LITTLE');
  assert(/Increase the ducking depth/.test(o.feedback)); assert(o.points < 17.5, 'below the 50% kit rule');
  assert(!passed(r));
});
t('partial credit: over-deep dip (24 dB, long hold) is flagged "reduce the depth"', () => {
  const s = apply(solved(0, 'A'), [['depth', 24], ['hold', 200]]), r = def.score(s), o = obj(r, 'duck');
  assert.strictEqual(o.feedbackCode, 'DUCK_TOO_MUCH'); assert(o.points > 0 && o.points < 35); assert(/Reduce the ducking depth/.test(o.feedback));
  assert(!passed(r));
});
t('partial credit: release too long to recover before the next kick gets "shorten the release" feedback', () => {
  const s = withChange(solved(0, 'A'), 'release', 900), r = def.score(s), o = obj(r, 'recover');
  assert.strictEqual(o.feedbackCode, 'RECOVER_LATE'); assert(o.points > 0 && o.points < 35); assert(/Shorten the release/.test(o.feedback));
  assert(o.feedback.indexOf(String(def.createFixture(0).intervalMs)) >= 0, 'feedback names the next kick');
});
t('negative: a sub that is never ducked cannot "recover" its way to a pass', () => {
  const r = def.score(withChange(solved(0, 'A'), 'depth', 0));
  assert(!passed(r)); assert.strictEqual(obj(r, 'recover').points, 0); assert.strictEqual(obj(r, 'recover').feedbackCode, 'RECOVER_NA');
});
t('negative: bass pulled below -18 dB is flagged as levels-turned-down and loses preserve credit', () => {
  const s = withChange(solved(0, 'A'), 'bass', -20), o = obj(def.score(s), 'preserve');
  assert.strictEqual(o.feedbackCode, 'PRESERVE_LEVELS'); assert(o.points < 30); assert(/fix the overlap with the ducking, not the faders/.test(o.feedback));
});
t('negative: a 50 ms attack misses the kick transient and is flagged', () => {
  const s = withChange(solved(0, 'A'), 'attack', 50), o = obj(def.score(s), 'preserve');
  assert.strictEqual(o.feedbackCode, 'PRESERVE_ATTACK'); assert(o.points < 30); assert(/Shorten it/.test(o.feedback));
});
t('negative: master mute and monitor trim do not change any objective of a passing or failing state', () => {
  const fail0 = def.createState(def.createFixture(0)), pass0 = solved(0, 'A');
  const f1 = def.edit(def.edit(fail0, act('masterMute', true)), act('monitorTrim', -40));
  const p1 = def.edit(def.edit(pass0, act('masterMute', true)), act('monitorTrim', -40));
  assert.deepStrictEqual(def.score(f1).objectives, def.score(fail0).objectives); assert(!passed(def.score(f1)));
  assert.deepStrictEqual(def.score(p1).objectives, def.score(pass0).objectives); assert(passed(def.score(p1)));
});
t('score purity: score() does not mutate state and is deterministic', () => {
  const s = solved(3, 'B'), snap = JSON.stringify(s);
  const r1 = def.score(s), r2 = def.score(s); assert.strictEqual(JSON.stringify(s), snap); assert.deepStrictEqual(r1, r2);
});
t('edit bumps revision by one and does not mutate the input state', () => {
  const s = def.createState(def.createFixture(0)), snap = JSON.stringify(s);
  const s2 = def.edit(s, act('depth', 5)); assert.strictEqual(s2.revision, s.revision + 1); assert.strictEqual(s2.patch.depth, 5);
  assert.strictEqual(JSON.stringify(s), snap); assert.strictEqual(s.patch.depth, 0);
  assert.strictEqual(def.edit(s2, act('key', 'bass')).revision, 2);
});
t('edit throws on invalid input', () => {
  const s = def.createState(def.createFixture(0));
  assert.throws(() => def.edit(s, act('depth', 25)));                 // above range
  assert.throws(() => def.edit(s, act('depth', -1)));                 // below range
  assert.throws(() => def.edit(s, act('attack', 0)));                 // below range
  assert.throws(() => def.edit(s, act('release', 0)));                // below range
  assert.throws(() => def.edit(s, act('hold', NaN)));                 // not finite
  assert.throws(() => def.edit(s, act('hold', '40')));                // not a number
  assert.throws(() => def.edit(s, act('key', 'snare')));              // unknown key source
  assert.throws(() => def.edit(s, act('bypass', 'on')));              // not boolean
  assert.throws(() => def.edit(s, act('masterMute', 1)));             // not boolean
  assert.throws(() => def.edit(s, act('monitorTrim', 3)));            // above range
  assert.throws(() => def.edit(s, act('bogus', 1)));                  // unknown control
  assert.throws(() => def.edit(s, { type: 'nudge', key: 'depth', value: 1 })); // unknown action
  assert.throws(() => def.edit(null, act('depth', 1)));               // invalid state
});
t('fixture sig and hash are deterministic, distinct per seed, and seeds > 0 differ from seed 0', () => {
  const sigs = new Set(), hashes = new Set();
  for (let i = 0; i < 9; i++) {
    const f = def.createFixture(i); sigs.add(f.sig); hashes.add(f.hash);
    assert.strictEqual(f.sig, def.createFixture(i).sig); assert.strictEqual(f.sig, 'sidechain:' + i + ':' + f.hash);
  }
  assert.strictEqual(sigs.size, 9); assert.strictEqual(hashes.size, 9);
  const f0 = def.createFixture(0);
  for (let i = 1; i < 9; i++) {
    const f = def.createFixture(i);
    assert(f.intervalMs !== f0.intervalMs || f.bpm !== f0.bpm || f.symptom !== f0.symptom, 'seed ' + i + ' must differ from seed 0');
    assert.notStrictEqual(def.task(f), def.task(f0), 'task text for seed ' + i);
  }
  assert.notStrictEqual(def.createFixture(4).intervalMs, def.createFixture(0).intervalMs, 'seed 4 is a tempo transfer of seed 0');
  assert(def.task(def.createFixture(1)).indexOf(String(def.createFixture(1).intervalMs)) >= 0, 'task names the kick interval');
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

t('controls() renders labelled controls for every scored field and the monitoring section', () => {
  const doc = fakeDoc(), el = doc.createElement('div');
  def.controls(el, def.createState(def.createFixture(0)), { dispatch() {} });
  const nodes = walk(el);
  const inputs = nodes.filter(n => n.tagName === 'input' || n.tagName === 'select');
  const labelFor = new Set(nodes.filter(n => n.tagName === 'label' && n.attrs['for']).map(n => n.attrs['for']));
  // key select, bypass, 6 scored fields x (range + number), mute, monitor trim x (range + number)
  assert.strictEqual(inputs.length, 17, 'controls rendered: ' + inputs.length);
  inputs.forEach(n => {
    assert(n.attrs.id, 'control without id: ' + n.tagName);
    assert(n.attrs['aria-label'] || labelFor.has(n.attrs.id), 'unlabelled control ' + n.attrs.id);
  });
  ['sc-key', 'sc-bypass', 'sc-depth', 'sc-attack', 'sc-hold', 'sc-release', 'sc-bass', 'sc-kick', 'sc-mute', 'sc-monitorTrim'].forEach(id => assert(byId(el, id), 'missing ' + id));
  assert(nodes.some(n => n.tagName === 'svg' && n.attrs.role === 'img' && /Sub gain reduction/.test(n.attrs['aria-label'])), 'curve svg');
  assert(/Ducking depth: 0 dB/.test(nodes.find(n => n.tagName === 'label' && n.attrs['for'] === 'sc-depth').textContent));
});
t('controls(): depth, key and bypass dispatch set actions; out-of-range input is clamped, never sent invalid', () => {
  const doc = fakeDoc(), el = doc.createElement('div'), calls = [];
  const state = def.createState(def.createFixture(0));
  def.controls(el, state, { dispatch: a => calls.push(a) });
  byId(el, 'sc-depth').value = '6'; byId(el, 'sc-depth').fire('input');
  byId(el, 'sc-hold-n').value = '999'; byId(el, 'sc-hold-n').fire('change');
  const key = byId(el, 'sc-key'); key.value = 'bass'; key.fire('change');
  const bp = byId(el, 'sc-bypass'); bp.checked = true; bp.fire('change');
  assert.deepStrictEqual(calls, [act('depth', 6), act('hold', 200), act('key', 'bass'), act('bypass', true)]);
  calls.forEach(a => def.edit(state, a)); // every dispatched action is accepted by edit()
});
t('controls(): mute and monitor trim dispatch the right actions', () => {
  const doc = fakeDoc(), el = doc.createElement('div'), calls = [];
  def.controls(el, def.createState(def.createFixture(0)), { dispatch: a => calls.push(a) });
  const cb = byId(el, 'sc-mute'); cb.checked = true; cb.fire('change');
  byId(el, 'sc-monitorTrim').value = '-12'; byId(el, 'sc-monitorTrim').fire('input');
  assert.deepStrictEqual(calls, [act('masterMute', true), act('monitorTrim', -12)]);
  assert.strictEqual(byId(el, 'sc-key').children.length, 2, 'two key sources');
});
t('controls() re-renders cleanly into the same element (no duplicated controls)', () => {
  const doc = fakeDoc(), el = doc.createElement('div');
  def.controls(el, def.createState(def.createFixture(0)), { dispatch() {} });
  def.controls(el, def.createState(def.createFixture(1)), { dispatch() {} });
  assert.strictEqual(walk(el).filter(n => n.attrs.id === 'sc-depth').length, 1);
});

// Regression (review A8-R2 H2): a 2 dB dip (depth 2) must not pass through the kit ScoreLabKit.score.
const KIT = require('../app/scorelab/labkit.js');
t('regression H2: depth 2 (shallow duck) is not a pass via ScoreLabKit.score and asks for more depth', () => {
  const r = KIT.score(def, withChange(solved(0, 'A'), 'depth', 2));
  assert.notStrictEqual(r.status, 'passed'); assert.strictEqual(obj(r, 'duck').feedbackCode, 'DUCK_TOO_LITTLE');
  assert(obj(r, 'duck').points < 0.8 * 35, 'duck ' + obj(r, 'duck').points); assert(/Increase the ducking depth/.test(obj(r, 'duck').feedback));
});

// Regression (review A8-R3 N1): the symptom state of every seed must need real work. Exhaustive over the UI: every
// range control at every step on its slider grid (min..max, so min, max and mid are included), each select option and
// each checkbox toggle, applied as ONE edit from the default state. No single edit may pass through ScoreLabKit.score.
const KIT_SC = require('../app/scorelab/labkit.js');
function uiSingleEdits() {
  const out = [];
  const RG = { depth: [0, 24, 0.5], attack: [1, 100, 1], hold: [0, 200, 5], release: [5, 900, 5], bass: [-24, 0, 0.5], kick: [-24, 0, 0.5], monitorTrim: [-40, 0, 1] };
  Object.keys(RG).forEach(k => { const [lo, hi, st] = RG[k]; for (let i = 0; lo + i * st <= hi + 1e-9; i++) out.push(act(k, Math.round((lo + i * st) * 1000) / 1000)); });
  ['kick', 'bass'].forEach(v => out.push(act('key', v)));
  [true, false].forEach(v => out.push(act('bypass', v)));
  [true, false].forEach(v => out.push(act('masterMute', v)));
  return out;
}
for (let seed = 0; seed <= 8; seed++) {
  t('regression N1: seed ' + seed + ' default state is not a pass, and no single UI edit passes it', () => {
    const base = def.createState(def.createFixture(seed));
    assert(KIT_SC.score(def, base).status !== 'passed');
    const failing = [];
    uiSingleEdits().forEach(a => {
      const r = KIT_SC.score(def, def.edit(base, a));
      if (r.status === 'passed') failing.push(JSON.stringify(a) + ' total ' + r.total);
    });
    assert.deepStrictEqual(failing, [], 'single edits that pass on seed ' + seed);
  });
}
// Regression N1 (transfer seed 1): changing only the key select from bass to kick must not pass.
t('regression N1: seed 1 key bass->kick alone is not a pass (was 100 before the fix)', () => {
  const r = KIT_SC.score(def, def.edit(def.createState(def.createFixture(1)), act('key', 'kick')));
  assert.notStrictEqual(r.status, 'passed'); assert(r.total < 80, 'total ' + r.total);
});
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
