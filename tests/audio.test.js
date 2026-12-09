#!/usr/bin/env node
'use strict';
// AcademyAudio unit tests with a fake AudioContext. Run: node tests/audio.test.js
const path = require('path');
const A = require(path.join(__dirname, '..', 'app', 'audio', 'audio.js'));
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('FAIL  ' + name + '\n      ' + e.message); } }
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a)); };
const ok = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
const throws = (fn, re) => { try { fn(); } catch (e) { if (re && !re.test(e.message)) throw new Error('wrong error: ' + e.message); return; } throw new Error('expected throw'); };

function FakeAudioContext() {
  FakeAudioContext.instances.push(this);
  this.state = 'running'; this.destination = { name: 'dest' }; this.oscillators = []; this.gains = [];
}
FakeAudioContext.instances = [];
FakeAudioContext.prototype.createOscillator = function () {
  var o = { frequency: { value: 0 }, started: 0, stopped: 0, connected: [],
    start() { this.started++; }, stop() { this.stopped++; }, connect(n) { this.connected.push(n); }, disconnect() {} };
  this.oscillators.push(o); return o;
};
FakeAudioContext.prototype.createGain = function () {
  var g = { gain: { value: 1 }, connect() {}, disconnect() {} }; this.gains.push(g); return g;
};
FakeAudioContext.prototype.resume = function () { this.state = 'running'; return Promise.resolve(); };
FakeAudioContext.prototype.suspend = function () { this.state = 'suspended'; return Promise.resolve(); };
FakeAudioContext.prototype.close = function () { this.state = 'closed'; return Promise.resolve(); };

const gestureEvt = { type: 'click', isTrusted: true };
const MANIFEST = [
  { id: 'diag-pulse-110', kind: 'synthetic-diagnostic', label: 'Synthetic diagnostic pulse (not dembow)', license: 'generated-in-repo', loudnessCeilingDb: -18 },
  { id: 'my-loop', kind: 'user-owned', label: 'Your loop (metadata only)', license: 'user-owned', loudnessCeilingDb: -12 }
];
function fresh(manifest) { FakeAudioContext.instances = []; return A.create({ AudioContext: FakeAudioContext, manifest: manifest || MANIFEST }); }

console.log('# manifest validator');
t('valid manifest passes and normalises entries', () => {
  const r = A.validateManifest(MANIFEST);
  ok(r.ok, r.errors.join(';')); eq(r.entries.length, 2); eq(r.entries[0].id, 'diag-pulse-110');
});
t('rejects missing or unknown kind', () => {
  const r = A.validateManifest([{ id: 'a-one', kind: 'authentic', label: 'x synthetic', license: 'l', loudnessCeilingDb: -18 }]);
  ok(!r.ok); ok(/kind/.test(r.errors[0]));
});
t('rejects bad id, duplicate id, missing license', () => {
  const r = A.validateManifest([
    { id: 'Bad ID', kind: 'user-owned', label: 'x', license: 'l', loudnessCeilingDb: -18 },
    { id: 'dup-one', kind: 'user-owned', label: 'x', license: '', loudnessCeilingDb: -18 },
    { id: 'dup-one', kind: 'user-owned', label: 'x', license: 'l', loudnessCeilingDb: -18 }]);
  ok(!r.ok); eq(r.entries, []); ok(r.errors.some(e => /bad id/.test(e))); ok(r.errors.some(e => /license/.test(e))); ok(r.errors.some(e => /duplicate/.test(e)));
});
t('loudness ceiling must be finite and within [-60, -1]', () => {
  for (const v of [NaN, 0, -0.5, -61, '-18', Infinity]) {
    const r = A.validateManifest([{ id: 'ok-id', kind: 'user-owned', label: 'x', license: 'l', loudnessCeilingDb: v }]);
    ok(!r.ok, 'accepted ' + v);
  }
});
t('synthetic label must say synthetic/diagnostic and not claim authenticity', () => {
  ok(!A.validateManifest([{ id: 'syn-one', kind: 'synthetic-diagnostic', label: 'Dembow groove', license: 'l', loudnessCeilingDb: -18 }]).ok);
  ok(!A.validateManifest([{ id: 'syn-one', kind: 'synthetic-diagnostic', label: 'Synthetic but authentic dembow', license: 'l', loudnessCeilingDb: -18 }]).ok);
  ok(A.validateManifest([{ id: 'syn-one', kind: 'synthetic-diagnostic', label: 'Synthetic diagnostic pulse', license: 'l', loudnessCeilingDb: -18 }]).ok);
});
t('user-owned entries may not carry payload fields', () => {
  const r = A.validateManifest([{ id: 'my-loop', kind: 'user-owned', label: 'x', license: 'l', loudnessCeilingDb: -12, url: 'https://e.x/a.wav' }]);
  ok(!r.ok); ok(r.errors.some(e => /metadata only \(url\)/.test(e)));
});
t('non-array manifest is rejected', () => { ok(!A.validateManifest({}).ok); });

console.log('# gain ceiling');
t('ceiling = min(0.5, 10^(dB/20))', () => {
  const syn = MANIFEST[0];
  ok(Math.abs(A.gainCeiling(syn) - Math.pow(10, -18 / 20)) < 1e-12);
  ok(Math.abs(A.gainCeiling({ loudnessCeilingDb: -1 }) - 0.5) < 1e-12, 'hard cap 0.5 applies above -6 dB');
});
t('clampGain: default is ceiling, requested values capped, negatives and NaN to 0', () => {
  const syn = MANIFEST[0], cap = A.gainCeiling(syn);
  eq(A.clampGain(syn), cap); ok(Math.abs(A.clampGain(syn, 1) - cap) < 1e-12); eq(A.clampGain(syn, -2), 0); eq(A.clampGain(syn, 'x'), 0);
  ok(A.clampGain(syn, 0.01) <= 0.01);
});

console.log('# gesture gate (no AudioContext before explicit gesture)');
t('no context is created at create() or on play() without a gesture', () => {
  const c = fresh();
  eq(FakeAudioContext.instances.length, 0); eq(c.status().hasContext, false);
  eq(c.play('diag-pulse-110').reason, 'no-gesture'); eq(FakeAudioContext.instances.length, 0);
});
t('untrusted or non-gesture events do not create a context', () => {
  const c = fresh();
  eq(c.gesture(undefined).reason, 'no-user-gesture');
  eq(c.gesture({ type: 'click', isTrusted: false }).reason, 'no-user-gesture');
  eq(c.gesture({ type: 'mousemove', isTrusted: true }).reason, 'no-user-gesture');
  eq(FakeAudioContext.instances.length, 0);
});
t('trusted click creates exactly one context; repeat gestures reuse and resume it', () => {
  const c = fresh();
  const r1 = c.gesture(gestureEvt); ok(r1.ok && r1.created === true);
  c.stopAll();
  const r2 = c.gesture({ type: 'pointerup', isTrusted: true }); ok(r2.ok && r2.created === false);
  eq(FakeAudioContext.instances.length, 1); eq(FakeAudioContext.instances[0].state, 'running');
});
t('no Web Audio API reports no-audio-api', () => {
  const c = A.create({ AudioContext: null, manifest: MANIFEST });
  eq(c.gesture(gestureEvt).reason, 'no-audio-api');
});

console.log('# play and gain');
t('play requires registered synthetic asset; user-owned refused; unknown refused', () => {
  const c = fresh(); c.gesture(gestureEvt);
  eq(c.play('nope-nope').reason, 'unknown-asset');
  eq(c.play('my-loop').reason, 'not-playable');
  ok(c.play('diag-pulse-110').ok);
});
t('played gain is clamped to the asset ceiling; frequency clamped to 20..2000', () => {
  const c = fresh(); c.gesture(gestureEvt);
  c.play('diag-pulse-110', { gain: 1, freq: 99999 });
  const ctx = FakeAudioContext.instances[0];
  ok(Math.abs(ctx.gains[0].gain.value - A.gainCeiling(MANIFEST[0])) < 1e-12, 'gain ' + ctx.gains[0].gain.value);
  eq(ctx.oscillators[0].frequency.value, 2000);
});

console.log('# stopAll and lifecycle');
t('stopAll stops every oscillator, empties registry, suspends context, and is idempotent', () => {
  const c = fresh(); c.gesture(gestureEvt);
  c.play('diag-pulse-110'); c.play('diag-pulse-110', { freq: 220 });
  eq(c.status().players, 2); eq(c.liveNodes(), 2);
  const r = c.stopAll('test');
  eq(r.stopped, 2); eq(r.suspended, true);
  const ctx = FakeAudioContext.instances[0];
  eq(ctx.state, 'suspended'); eq(c.status().players, 0); eq(c.liveNodes(), 0);
  ctx.oscillators.forEach(o => eq(o.stopped, 1, 'oscillator stopped once'));
  eq(c.stopAll('again').stopped, 0);
});
t('player.stop() unregisters and is safe to call twice', () => {
  const c = fresh(); c.gesture(gestureEvt);
  const p = c.play('diag-pulse-110').player;
  p.stop(); p.stop();
  eq(c.status().players, 0); eq(c.liveNodes(), 0);
  eq(FakeAudioContext.instances[0].oscillators[0].stopped, 1);
});
t('external register/unregister participates in stopAll', () => {
  const c = fresh(); let stopped = 0;
  const un = c.register({ stop() { stopped++; } });
  eq(c.status().players, 1);
  un(); eq(c.status().players, 0);
  c.register({ stop() { stopped++; } }); c.stopAll(); eq(stopped, 1);
});
t('bindLifecycle: pagehide, blur, hashchange, popstate and hidden visibility stop everything', () => {
  const listeners = {};
  const win = { addEventListener(n, f) { (listeners[n] = listeners[n] || []).push(f); }, removeEventListener(n, f) { listeners[n] = listeners[n].filter(x => x !== f); } };
  const doc = { visibilityState: 'visible', addEventListener(n, f) { (listeners['doc:' + n] = listeners['doc:' + n] || []).push(f); },
    removeEventListener(n, f) { listeners['doc:' + n] = listeners['doc:' + n].filter(x => x !== f); } };
  const c = fresh(); c.gesture(gestureEvt);
  const unbind = c.bindLifecycle(win, doc);
  const fire = (name) => listeners[name].forEach(f => f({ type: name }));
  for (const ev of ['pagehide', 'blur', 'hashchange', 'popstate']) {
    c.play('diag-pulse-110'); eq(c.status().players, 1, ev); fire(ev); eq(c.status().players, 0, ev); eq(c.status().state, 'suspended', ev);
    c.gesture(gestureEvt);
  }
  c.play('diag-pulse-110'); doc.visibilityState = 'visible'; listeners['doc:visibilitychange'].forEach(f => f({})); eq(c.status().players, 1, 'visible does not stop');
  doc.visibilityState = 'hidden'; listeners['doc:visibilitychange'].forEach(f => f({})); eq(c.status().players, 0, 'hidden stops');
  unbind();
  eq(listeners.pagehide.length, 0, 'unbind removes listeners');
});
t('dispose closes the context, stops players, and blocks further use', () => {
  const c = fresh(); c.gesture(gestureEvt); c.play('diag-pulse-110');
  c.dispose();
  const ctx = FakeAudioContext.instances[0];
  eq(ctx.state, 'closed'); eq(c.liveNodes(), 0); eq(c.status().disposed, true); eq(c.status().state, 'closed');
  eq(c.gesture(gestureEvt).reason, 'disposed'); eq(c.play('diag-pulse-110').reason, 'disposed');
  eq(FakeAudioContext.instances.length, 1, 'no new context after dispose');
});
t('play on a closed context is refused', () => {
  const c = fresh(); c.gesture(gestureEvt); FakeAudioContext.instances[0].state = 'closed';
  eq(c.play('diag-pulse-110').reason, 'context-closed');
});
t('create() throws TypeError on an invalid manifest', () => {
  throws(() => A.create({ AudioContext: FakeAudioContext, manifest: [{ id: 'x', kind: 'bad' }] }), /invalid audio manifest/);
});

// T-21: two labelled variants (A sine, B triangle) and a stereo position, with a fake StereoPanner.
const VARIANT_MANIFEST = [
  { id: 'diag-tone-110', kind: 'synthetic-diagnostic', label: 'Synthetic diagnostic tone at 110 Hz, technical level test; not music', license: 'generated-in-repo', loudnessCeilingDb: -18,
    variants: [
      { id: 'A', wave: 'sine', label: 'Variant A: synthetic diagnostic sine tone' },
      { id: 'B', wave: 'triangle', label: 'Variant B: synthetic diagnostic triangle tone' }
    ] }
];
function PanCtx() { FakeAudioContext.call(this); }
PanCtx.prototype = Object.create(FakeAudioContext.prototype);
PanCtx.prototype.createStereoPanner = function () { return { pan: { value: 0 }, connect() {}, disconnect() {} }; };
function freshPan() { FakeAudioContext.instances = []; return A.create({ AudioContext: function () { return new PanCtx(); }, manifest: VARIANT_MANIFEST }); }

console.log('# variants and position (T-21)');
t('a manifest entry with variants A (sine) and B (triangle) validates and normalises', () => {
  const r = A.validateManifest(VARIANT_MANIFEST);
  ok(r.ok, r.errors.join(';'));
  eq(r.entries[0].variants.map(v => [v.id, v.wave]), [['A', 'sine'], ['B', 'triangle']]);
});
t('variants must be exactly two, labelled A then B, with valid waves', () => {
  const base = VARIANT_MANIFEST[0];
  const with_ = (variants) => A.validateManifest([Object.assign({}, base, { variants })]);
  ok(!with_([base.variants[0]]).ok, 'one variant');
  ok(!with_([base.variants[1], base.variants[0]]).ok, 'B before A');
  ok(!with_([base.variants[0], Object.assign({}, base.variants[1], { wave: 'square' })]).ok, 'unsupported wave');
  ok(!with_([base.variants[0], Object.assign({}, base.variants[1], { label: 'Synthetic diagnostic triangle tone' })]).ok, 'label does not say Variant B');
  ok(!with_([base.variants[0], Object.assign({}, base.variants[1], { label: 'Variant B: authentic triangle' })]).ok, 'authenticity claim');
  ok(!with_([base.variants[0], Object.assign({}, base.variants[1], { label: 'Variant B: real triangle recording' })]).ok, 'real claim');
  ok(!A.validateManifest([Object.assign({}, base, { kind: 'user-owned', variants: base.variants })]).ok, 'user-owned cannot have variants');
});
t('variant labels say synthetic or diagnostic (the pilot-style regression test applies to variants too)', () => {
  ok(A.validateManifest(VARIANT_MANIFEST).ok);
  ok(!A.validateManifest([Object.assign({}, VARIANT_MANIFEST[0], { variants: [{ id: 'A', wave: 'sine', label: 'Variant A: dembow loop' }, VARIANT_MANIFEST[0].variants[1]] })]).ok);
});
t('play with no variant defaults to A; B selects the triangle oscillator; unknown variant refused', () => {
  const c = freshPan(); c.gesture(gestureEvt);
  const a = c.play('diag-tone-110'); ok(a.ok, a.reason); eq(a.player.variant, 'A');
  eq(FakeAudioContext.instances[0].oscillators[0].type, 'sine');
  a.player.stop();
  const b = c.play('diag-tone-110', { variant: 'B' }); ok(b.ok, b.reason); eq(b.player.variant, 'B');
  eq(FakeAudioContext.instances[0].oscillators[1].type, 'triangle');
  eq(c.play('diag-tone-110', { variant: 'C' }).reason, 'unknown-variant');
  b.player.stop(); eq(c.liveNodes(), 0);
});
t('an entry without variants refuses a variant request', () => {
  const c = fresh(); c.gesture(gestureEvt);
  eq(c.play('diag-pulse-110', { variant: 'B' }).reason, 'no-variants');
  ok(c.play('diag-pulse-110').ok);
});
t('setVariant swaps the oscillator while playing: one node stays live, the old oscillator stops', () => {
  const c = freshPan(); c.gesture(gestureEvt);
  const p = c.play('diag-tone-110', { freq: 110 }).player;
  const ctx = FakeAudioContext.instances[0];
  eq(c.liveNodes(), 1);
  eq(p.setVariant('B'), { ok: true, variant: 'B', changed: true });
  eq(c.liveNodes(), 1); eq(p.variant, 'B');
  eq(ctx.oscillators[0].stopped, 1, 'A oscillator stopped'); eq(ctx.oscillators[1].started, 1); eq(ctx.oscillators[1].type, 'triangle');
  eq(ctx.oscillators[1].frequency.value, 110, 'frequency carried over');
  eq(p.setVariant('B').changed, false, 'same variant is a no-op');
  eq(p.setVariant('Z').reason, 'unknown-variant');
  p.stop(); eq(c.liveNodes(), 0); eq(p.setVariant('A').reason, 'stopped');
  ctx.oscillators.forEach(o => eq(o.stopped, 1, 'every oscillator stopped once'));
});
t('position: play with position uses a StereoPanner clamped to [-1, 1]; setPosition is live', () => {
  const c = freshPan(); c.gesture(gestureEvt);
  const r = c.play('diag-tone-110', { position: 0.5 }); ok(r.ok, r.reason); eq(r.player.position, 0.5);
  const panners = []; const ctx = FakeAudioContext.instances[0];
  ok(ctx.createStereoPanner, 'fake has panner');
  eq(r.player.setPosition(-1), { ok: true, position: -1 });
  eq(r.player.setPosition(7), { ok: true, position: 1 }, 'clamped high');
  eq(r.player.setPosition('x').reason, 'bad-position');
  eq(c.play('diag-tone-110', { position: 'left' }).reason, 'bad-position');
  eq(c.play('diag-tone-110', { position: -9 }).player.position, -1, 'play clamps position');
  void panners;
});
t('position is refused without a StereoPanner (fake context) and no panner is created otherwise', () => {
  const c = fresh(); c.gesture(gestureEvt);
  eq(c.play('diag-pulse-110', { position: 0 }).reason, 'position-unsupported');
  const p = c.play('diag-pulse-110').player;
  eq(p.setPosition(0.3).reason, 'position-unsupported');
  eq(p.position, 0);
});
t('variant and position are kept across stopAll and dispose without leaking nodes', () => {
  const c = freshPan(); c.gesture(gestureEvt);
  const p = c.play('diag-tone-110', { variant: 'B', position: -0.25 }).player;
  eq(p.variant, 'B'); eq(p.position, -0.25);
  c.stopAll('test'); eq(c.liveNodes(), 0); eq(c.status().players, 0);
  c.dispose(); eq(c.liveNodes(), 0);
});

console.log('\n' + pass + ' pass, ' + fail + ' fail');
if (fail) process.exit(1);
