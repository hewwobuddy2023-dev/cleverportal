'use strict';
const assert = require('assert'); const L = require('../app/scorelab/scorelab.js'); const Nav = require('../app/pilot/nav-lab.js');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok - ' + name); };
const fresh = seed => L.createState(L.createFixture(seed || 0));
const codes = r => Object.fromEntries(r.objectives.map(o => [o.id, o.feedbackCode]));
const pts = r => Object.fromEntries(r.objectives.map(o => [o.id, o.points]));
// valid solution A: Make unique on the target clip, route Bass to free insert, name, gain, Song mode
function solveA(s, ins, gain) {
  const F = s.fixture, bass = L.roleName(F, 'bass'); ins = ins || 3; gain = gain === undefined ? -6 : gain;
  const id = L.makeUnique(s, F.targetClip); L.setPatternRoute(s, id, bass, ins); L.setInsertGain(s, ins, gain); L.renameInsert(s, ins, 'Bass bus'); L.setMode(s, 'song'); return s;
}
// valid solution B: duplicate the pattern first, route, then assign it to the target clip (different free insert, different clip lane)
function solveB(s, ins, gain) {
  const F = s.fixture, bass = L.roleName(F, 'bass'); ins = ins || 4; gain = gain === undefined ? -7 : gain;
  const id = L.duplicatePattern(s, F.basePattern); L.setPatternRoute(s, id, bass, ins); L.setInsertGain(s, ins, gain); L.renameInsert(s, ins, 'Sub only');
  L.assignClipPattern(s, F.targetClip, id); L.moveClip(s, F.targetClip, 2); L.setMode(s, 'song'); return s;
}
t('weights and contract fields', () => {
  const r = L.score(fresh()); assert.deepStrictEqual(r.objectives.map(o => o.max), [30, 30, 20, 20]);
  ['labId', 'rubricVersion', 'fixtureHash', 'submittedAt', 'attemptId', 'stateRevision', 'objectives', 'total', 'criticalFailures', 'status'].forEach(k => assert.ok(k in r, k));
  r.objectives.forEach(o => ['id', 'points', 'max', 'observed', 'expected', 'feedbackCode', 'feedback'].forEach(k => assert.ok(o[k] !== undefined, k)));
  assert.strictEqual(r.labId, 'nav'); assert.ok(/^nav-rubric/.test(r.rubricVersion));
});
t('failing default', () => { const r = L.score(fresh()); assert.strictEqual(r.status, 'needs-work'); assert.ok(r.total < 80); assert.strictEqual(codes(r).scope, 'SCOPE_NOT_SEPARATED'); assert.strictEqual(codes(r).keys, 'KEYS_NOT_TESTED'); assert.strictEqual(r.criticalFailures.length, 0); });
t('score is pure: no state mutation', () => { const s = solveA(fresh()), before = JSON.stringify(s); const r = L.score(s); assert.strictEqual(JSON.stringify(s), before); assert.strictEqual(r.stateRevision, s.revision); });
t('valid solution A (make unique, insert 3)', () => { const s = solveA(fresh()), r = L.score(s); assert.strictEqual(r.total, 100); assert.strictEqual(r.status, 'passed'); assert.deepStrictEqual(r.criticalFailures, []); r.objectives.forEach(o => assert.ok(/_OK$/.test(o.feedbackCode))); });
t('valid solution B (duplicate+assign, insert 4, other lane, other gain)', () => { const s = solveB(fresh()), r = L.score(s); assert.strictEqual(r.status, 'passed'); assert.strictEqual(r.total, 100); });
t('solution A at window edges and extra free insert accepted', () => { assert.strictEqual(L.score(solveA(fresh(), 4, -4)).status, 'passed'); assert.strictEqual(L.score(solveA(fresh(), 3, -10)).status, 'passed'); });
t('clips reference patterns: editing shared pattern changes both clips', () => {
  const s = fresh(); L.setPatternRoute(s, 'P1', 'Bass', 3); const m = L.renderSong(s);
  assert.strictEqual(m.clips.c1.channels.Bass.insert, 3); assert.strictEqual(m.clips.c2.channels.Bass.insert, 3);
  const id = L.makeUnique(s, 'c2'); L.setPatternRoute(s, id, 'Bass', 4); const m2 = L.renderSong(s); assert.strictEqual(m2.clips.c1.channels.Bass.insert, 3); assert.strictEqual(m2.clips.c2.channels.Bass.insert, 4);
});
t('meters use real arithmetic (power sum of shared insert)', () => {
  const s = fresh(), sec = L.computeSection(s, 'P1'); const expect = 10 * Math.log10(Math.pow(10, -0.4) + Math.pow(10, -1)); assert.ok(Math.abs(sec.inserts[1] - expect) < 1e-9); assert.strictEqual(sec.channels.Bass.level, -4);
  L.setInsertGain(s, 1, -6); assert.strictEqual(L.computeSection(s, 'P1').channels.Keys.level, -16);
});
// ---- plausible failures, each with a specific feedback code ----
t('failure 1: edit shared pattern (replace only one visible instance without separating) -> SCOPE_SHARED_EDIT, fails', () => {
  const s = fresh(); L.setPatternRoute(s, 'P1', 'Bass', 3); L.setInsertGain(s, 3, -6); L.renameInsert(s, 3, 'Bass bus'); L.setMode(s, 'song'); const r = L.score(s);
  assert.strictEqual(codes(r).scope, 'SCOPE_SHARED_EDIT'); assert.strictEqual(pts(r).scope, 0); assert.strictEqual(codes(r).route, 'ROUTE_OK'); assert.ok(r.total < 80); assert.strictEqual(r.status, 'needs-work'); assert.ok(/Make unique/.test(r.objectives[0].feedback));
});
t('failure 2: shared effects (gain on shared insert 1) -> ROUTE_SHARED + collateral critical', () => {
  const s = fresh(); L.makeUnique(s, 'c2'); L.setInsertGain(s, 1, -6); L.setMode(s, 'song'); const r = L.score(s);
  assert.strictEqual(codes(r).route, 'ROUTE_SHARED'); assert.strictEqual(codes(r).keys, 'KEYS_LEVEL_CHANGED'); assert.ok(r.criticalFailures.some(c => c.code === 'CRIT_COLLATERAL_CHANGE')); assert.strictEqual(r.status, 'needs-work');
});
t('failure 3: mute Keys hack -> KEYS_MUTED + critical', () => {
  const s = fresh(); const id = L.makeUnique(s, 'c2'); L.toggleMute(s, 1); L.setMode(s, 'song'); const r = L.score(s);
  assert.strictEqual(codes(r).keys, 'KEYS_MUTED'); assert.ok(r.criticalFailures.some(c => c.code === 'CRIT_KEYS_MUTED')); assert.ok(r.criticalFailures.some(c => c.code === 'CRIT_BASS_INAUDIBLE')); assert.strictEqual(r.status, 'needs-work');
});
t('failure 4: master-only attenuation -> ROUTE_MASTER_ONLY', () => {
  const s = fresh(); L.makeUnique(s, 'c2'); L.setInsertGain(s, 'master', -8); L.setMode(s, 'song'); const r = L.score(s); assert.strictEqual(codes(r).route, 'ROUTE_MASTER_ONLY'); assert.strictEqual(r.status, 'needs-work');
});
t('failure 5: bass left unrouted -> ROUTE_UNROUTED, critical bass inaudible', () => {
  const s = fresh(); const id = L.makeUnique(s, 'c2'); L.setPatternRoute(s, id, 'Bass', null); L.setMode(s, 'song'); const r = L.score(s); assert.strictEqual(codes(r).route, 'ROUTE_UNROUTED'); assert.ok(r.criticalFailures.some(c => c.code === 'CRIT_BASS_INAUDIBLE')); assert.strictEqual(codes(r).song, 'SONG_BASS_SILENT');
});
t('failure 6: routed to Pad insert (shared) -> ROUTE_SHARED; too hot; too quiet; unnamed', () => {
  let s = fresh(); let id = L.makeUnique(s, 'c2'); L.setPatternRoute(s, id, 'Bass', 2); L.setInsertGain(s, 2, -6); L.setMode(s, 'song'); let r = L.score(s); assert.strictEqual(codes(r).route, 'ROUTE_SHARED'); assert.ok(r.criticalFailures.some(c => c.code === 'CRIT_COLLATERAL_CHANGE'));
  s = solveA(fresh(), 3, 0); r = L.score(s); assert.strictEqual(codes(r).route, 'ROUTE_TOO_HOT'); assert.ok(/Lower/.test(r.objectives[1].feedback));
  s = solveA(fresh(), 3, -20); r = L.score(s); assert.strictEqual(codes(r).route, 'ROUTE_TOO_QUIET'); assert.ok(/Raise/.test(r.objectives[1].feedback));
  s = solveA(fresh()); L.renameInsert(s, 3, 'Insert 3'); r = L.score(s); assert.strictEqual(codes(r).route, 'ROUTE_UNNAMED'); assert.strictEqual(r.total, 95); assert.strictEqual(r.status, 'passed');
});
t('failure 7: Pattern mode left on -> SONG_PATTERN_MODE', () => { const s = solveA(fresh()); L.setMode(s, 'pattern'); const r = L.score(s); assert.strictEqual(codes(r).song, 'SONG_PATTERN_MODE'); assert.strictEqual(r.total, 90); assert.strictEqual(r.status, 'passed'); });
t('failure 8: separated but verse altered -> partial scope', () => { const s = solveA(fresh()); L.setPatternRoute(s, 'P1', 'Bass', 3); const r = L.score(s); assert.strictEqual(codes(r).scope, 'SCOPE_VERSE_ALTERED'); assert.strictEqual(pts(r).scope, 15); });
t('failure 9: Keys rerouted to isolate Bass instead -> KEYS_REROUTED collateral', () => {
  const s = fresh(); const id = L.makeUnique(s, 'c2'); L.setPatternRoute(s, id, 'Keys', 3); L.setMode(s, 'song'); const r = L.score(s); assert.strictEqual(codes(r).keys, 'KEYS_REROUTED'); assert.ok(r.criticalFailures.some(c => c.code === 'CRIT_COLLATERAL_CHANGE')); assert.strictEqual(r.status, 'needs-work');
});
t('critical failure holds despite high partial credit (clipping)', () => {
  const s = solveA(fresh(), 3, -6); L.setInsertGain(s, 3, 6); L.setInsertGain(s, 'master', 0); // bass +2 dBFS
  const r = L.score(s); assert.ok(r.criticalFailures.some(c => c.code === 'CRIT_MASTER_CLIPPING')); assert.ok(r.total >= 80, 'partial high: ' + r.total); assert.strictEqual(r.status, 'needs-work');
});
t('T-05: routing below 80% of route weight after an edit -> CRIT_BASS_ROUTING_INCOMPLETE and needs-work', () => {
  const s = solveA(fresh()); assert.strictEqual(L.score(s).status, 'passed');
  L.setInsertGain(s, 3, 0); // edit after scoring: Bass isolated but too hot, route points drop below 80% of 30
  const r = L.score(s), route = r.objectives.find(o => o.id === 'route');
  assert.ok(route.points < 0.8 * 30, 'route points ' + route.points); assert.strictEqual(route.feedbackCode, 'ROUTE_TOO_HOT');
  assert.ok(r.criticalFailures.some(c => c.code === 'CRIT_BASS_ROUTING_INCOMPLETE'));
  assert.ok(r.total >= 80, 'total ' + r.total + ' shows the critical rule, not the total, blocks the pass'); assert.strictEqual(r.status, 'needs-work');
});
t('solo hack on Bass insert silences others -> critical', () => { const s = solveA(fresh()); L.toggleSolo(s, 3); const r = L.score(s); assert.strictEqual(r.status, 'needs-work'); assert.ok(r.criticalFailures.length >= 1); });
t('unscorable: render failure and missing pattern are never zero/complete', () => {
  let s = solveA(fresh()); let r = L.score(s, null, { render() { throw new Error('render failed'); } }); assert.strictEqual(r.status, 'unscorable'); assert.strictEqual(r.total, null); r.objectives.forEach(o => { assert.strictEqual(o.feedbackCode, 'UNSCORABLE'); });
  s = solveA(fresh()); s.clips[1].patternId = 'P99'; r = L.score(s); assert.strictEqual(r.status, 'unscorable');
  s = solveA(fresh()); s.renderFault = 'audio asset failed to load'; r = L.score(s); assert.strictEqual(r.status, 'unscorable'); assert.ok(/asset/.test(r.reason));
  s = solveA(fresh()); s.inserts[3].gainDb = NaN; assert.strictEqual(L.score(s).status, 'unscorable');
});
t('stale after edit, lastScoredRevision stored', () => {
  const sess = L.newSession(0); solveA(sess.state); const r = L.scoreSession(sess); assert.strictEqual(sess.lastScoredRevision, sess.state.revision); assert.ok(!L.isStale(sess));
  L.setInsertGain(sess.state, 3, -7); assert.ok(L.isStale(sess)); assert.strictEqual(sess.lastResult.stateRevision, sess.lastScoredRevision); L.scoreSession(sess); assert.ok(!L.isStale(sess)); assert.strictEqual(sess.attempts.length, 2);
});
t('draft: save, resume, reset', () => {
  const store = L.memStore(), sess = L.newSession(0); solveA(sess.state); L.scoreSession(sess); assert.ok(L.save(sess, store).ok);
  const ld = L.load(store); assert.strictEqual(ld.outcome, 'resumed'); assert.strictEqual(ld.session.state.revision, sess.state.revision); assert.strictEqual(ld.session.lastResult.total, 100); assert.ok(!L.isStale(ld.session));
  L.setMode(ld.session.state, 'pattern'); assert.ok(L.isStale(ld.session));
  L.reset(ld.session); assert.strictEqual(L.score(ld.session.state).total, L.score(L.createState(L.createFixture(0))).total); assert.strictEqual(ld.session.state.revision, 0); assert.strictEqual(ld.session.lastResult, null); assert.strictEqual(ld.session.attempts.length, 1, 'history kept');
});
t('draft: incompatible fixture signature archived, not applied; corrupt archived', () => {
  const store = L.memStore(), sess = L.newSession(0); solveA(sess.state); L.save(sess, store);
  const raw = JSON.parse(store.getItem(L.DRAFT_KEY)); raw.fixtureSig = 'nav:0:deadbeef'; raw.session.state.fixture.sig = 'nav:0:deadbeef'; store.setItem(L.DRAFT_KEY, JSON.stringify(raw));
  let ld = L.load(store); assert.strictEqual(ld.outcome, 'archived'); assert.strictEqual(ld.session.state.revision, 0); assert.strictEqual(JSON.parse(store.getItem(L.ARCHIVE_KEY)).length, 1); assert.strictEqual(store.getItem(L.DRAFT_KEY), null);
  store.setItem(L.DRAFT_KEY, '{not json'); ld = L.load(store); assert.strictEqual(ld.outcome, 'archived'); assert.strictEqual(JSON.parse(store.getItem(L.ARCHIVE_KEY)).length, 2);
  L.save(sess, store); ld = L.load(store, { fixtureFor: seed => Object.assign(L.createFixture(seed), { sig: 'nav:0:v2', hash: 'v2' }) }); assert.strictEqual(ld.outcome, 'archived');
  assert.deepStrictEqual(L.load(L.memStore()).outcome, 'fresh');
});
t('storage failure reported, not thrown', () => { const bad = { getItem() { return null; }, setItem() { throw new Error('quota'); } }; const r = L.save(L.newSession(0), bad); assert.strictEqual(r.ok, false); assert.ok(/quota/.test(r.error)); });
t('revise keeps attempt state/history; transfer gives new equivalent task', () => {
  let sess = L.newSession(0); L.scoreSession(sess); const rev = sess.state.revision; L.revise(sess); assert.strictEqual(sess.retryMode, 'revise'); assert.strictEqual(sess.state.revision, rev); assert.strictEqual(sess.attemptId, 'att-2-s0'); assert.strictEqual(sess.attempts.length, 1);
  const tr = L.transfer(sess); assert.strictEqual(tr.retryMode, 'transfer'); assert.strictEqual(tr.transferOf, 'att-2-s0'); assert.strictEqual(tr.attempts.length, 1); assert.notStrictEqual(tr.state.fixture.hash, sess.state.fixture.hash); assert.strictEqual(tr.state.revision, 0);
});
t('transfer variant differs (insert count, levels, names) and is gradable with a different solution', () => {
  const a = L.createFixture(0); let diffs = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const f = L.createFixture(seed); assert.notStrictEqual(f.hash, a.hash); assert.ok(f.insertCount >= 5);
    const s = L.createState(f), d = L.score(s); assert.strictEqual(d.status, 'needs-work'); assert.ok(d.total < 80); assert.strictEqual(L.score(L.createState(f)).fixtureHash, f.hash);
    const free = [...Array(f.insertCount)].map((_, i) => i + 1).filter(i => !Object.values(f.baseRoutes).includes(i)); assert.ok(free.length >= 2);
    const bassSrc = f.sources[L.roleName(f, 'bass')], gain = Math.round(((f.window[0] + f.window[1]) / 2 - bassSrc) * 2) / 2;
    const sA = solveA(L.createState(f), free[0], gain), sB = solveB(L.createState(f), free[1], gain - 1);
    const rA = L.score(sA), rB = L.score(sB); assert.strictEqual(rA.status, 'passed', 'seed ' + seed + ' A ' + JSON.stringify(rA.objectives.map(o => o.feedbackCode))); assert.strictEqual(rB.status, 'passed', 'seed ' + seed + ' B');
    if (Object.keys(f.sources).join() !== Object.keys(a.sources).join() || f.targetClip !== a.targetClip) diffs++;
    // canonical solution on a different fixture is not accidentally valid when it hits a shared insert
    const wrong = L.createState(f); L.setPatternRoute(wrong, 'P1', L.roleName(f, 'bass'), free[0]); assert.strictEqual(codes(L.score(wrong)).scope, 'SCOPE_SHARED_EDIT');
  }
  assert.ok(diffs >= 5);
});
t('transfer solved flow through session API', () => {
  const sess = L.newSession(0); solveA(sess.state); L.scoreSession(sess); const tr = L.transfer(sess); const f = tr.state.fixture;
  const free = [...Array(f.insertCount)].map((_, i) => i + 1).filter(i => !Object.values(f.baseRoutes).includes(i)); const gain = Math.round(((f.window[0] + f.window[1]) / 2 - f.sources[L.roleName(f, 'bass')]) * 2) / 2;
  solveB(tr.state, free[free.length - 1], gain); const r = L.scoreSession(tr); assert.strictEqual(r.status, 'passed'); assert.strictEqual(tr.attempts.length, 2); assert.ok(tr.attempts.every(a => a.rubricVersion === L.RUBRIC_VERSION));
});
t('legacy receipts (schema 1/2 from nav-lab) readable; schema 3 versioned', () => {
  const s = Nav.createSession(); const old = Nav.makeReceipt(s); assert.strictEqual(old.schema, 2); assert.ok(L.legacyReceiptCompatible(old)); const rd = L.readReceipt(old); assert.ok(rd.legacy); assert.strictEqual(rd.passed, false);
  const v1 = Object.assign({}, old, { schema: 1 }); assert.ok(L.legacyReceiptCompatible(v1)); assert.strictEqual(L.readReceipt(v1).rubricVersion, 'legacy-nav-schema-1');
  const res = L.score(solveA(fresh()), null, { attemptId: 'x' }), rc = L.makeReceipt(res); assert.strictEqual(rc.schema, 3); assert.strictEqual(rc.id, 'nav'); assert.ok(rc.rubricVersion); assert.strictEqual(rc.passed, true); assert.ok(L.legacyReceiptCompatible(rc)); assert.ok(!L.readReceipt(rc).legacy);
  assert.ok(!L.legacyReceiptCompatible({ schema: 9, id: 'nav', checks: [], passed: true })); assert.ok(!L.legacyReceiptCompatible(null)); assert.ok(!L.legacyReceiptCompatible({ schema: 2, id: 'other', checks: [], passed: true }));
  const un = L.makeReceipt(L.score(fresh(), null, { render() { throw new Error('x'); } })); assert.strictEqual(un.passed, false); assert.strictEqual(un.status, 'unscorable'); assert.ok(L.legacyReceiptCompatible(un));
});
t('feedback is directional plain language for every failed objective', () => {
  const r = L.score(fresh()); r.objectives.forEach(o => { assert.ok(o.feedback.length > 40); assert.ok(!/^wrong$/i.test(o.feedback)); });
});
console.log(n + ' tests passed');
