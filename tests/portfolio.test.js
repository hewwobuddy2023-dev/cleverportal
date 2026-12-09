#!/usr/bin/env node
'use strict';
// Portfolio unit tests (manual rubric evidence, metadata-only files). Run: node tests/portfolio.test.js
const path = require('path');
const P = require(path.join(__dirname, '..', 'app', 'academy', 'portfolio.js'));
const AS = require(path.join(__dirname, '..', 'app', 'state', 'canonical.js'));
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('FAIL  ' + name + '\n      ' + e.message); } }
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a)); };
const ok = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };

function memStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _m: m };
}
const REFLECTION = 'I compared my gain staging with the reference and moved the fader two steps.';
const GOOD = { title: 'Drum loop v2', reflection: REFLECTION, lessonId: '06', checked: ['exported', 'compared', 'revised', 'reflected'],
  file: { name: 'C:\\Users\\me\\drums.flp', size: 2048, type: 'application/octet-stream', lastModified: 1700000000000 } };
const NOW = () => 1767225600000;

console.log('# validation');
t('good input is valid', () => { const v = P.validate(GOOD); ok(v.ok, JSON.stringify(v.errors)); });
t('title required and capped at 120', () => {
  eq(Object.keys(P.validate(Object.assign({}, GOOD, { title: '   ' })).errors), ['title']);
  ok(!P.validate(Object.assign({}, GOOD, { title: 'x'.repeat(121) })).ok);
  ok(P.validate(Object.assign({}, GOOD, { title: 'x'.repeat(120) })).ok);
});
t('reflection must be at least 40 characters after trimming (boundary 39 fails, 40 passes)', () => {
  ok(!P.validate(Object.assign({}, GOOD, { reflection: 'a'.repeat(39) })).ok);
  ok(P.validate(Object.assign({}, GOOD, { reflection: 'a'.repeat(40) })).ok);
  ok(!P.validate(Object.assign({}, GOOD, { reflection: '  ' + 'a'.repeat(38) + '  ' })).ok, 'whitespace does not count');
  ok(!P.validate(Object.assign({}, GOOD, { reflection: 'a'.repeat(4001) })).ok);
});
t('lesson link must be a two-digit id 01 to 72', () => {
  for (const bad of ['', '0', '1', '73', '00', '6', 6, 'ab']) ok(!P.validate(Object.assign({}, GOOD, { lessonId: bad })).ok, 'accepted ' + bad);
  ok(P.validate(Object.assign({}, GOOD, { lessonId: '72' })).ok);
});
t('checklist ids must be known; checked must be an array', () => {
  ok(!P.validate(Object.assign({}, GOOD, { checked: ['made-up'] })).ok);
  ok(!P.validate(Object.assign({}, GOOD, { checked: 'exported' })).ok);
});

console.log('# file metadata only');
t('fileMetadata keeps basename, size, type, lastModified and drops contents/path', () => {
  const m = P.fileMetadata({ name: 'C:\\a\\b/song.flp', size: 10, type: 'x', lastModified: 5, arrayBuffer: () => 'SECRET', text: () => 'SECRET' });
  eq(m, { name: 'song.flp', size: 10, type: 'x', lastModified: 5 });
});
t('fileMetadata rejects non-objects and nameless files; clamps bad numbers', () => {
  eq(P.fileMetadata(null), null); eq(P.fileMetadata('song.flp'), null); eq(P.fileMetadata({ name: '' }), null);
  eq(P.fileMetadata({ name: 'a.wav', size: -1, lastModified: NaN }), { name: 'a.wav', size: 0, type: '', lastModified: 0 });
});
t('file contents are never read: a File-like with throwing readers still saves', () => {
  const bomb = { name: 'x.wav', size: 3, type: 'audio/wav', lastModified: 1, get text() { throw new Error('read'); }, arrayBuffer() { throw new Error('read'); } };
  const r = P.save(Object.assign({}, GOOD, { file: bomb }), { storage: memStorage(), now: NOW });
  ok(r.ok, JSON.stringify(r));
  eq(r.evidence.outcome.file, { name: 'x.wav', size: 3, type: 'audio/wav', lastModified: 1 });
});

console.log('# evidence shape (AcademyState-compatible, method portfolio)');
t('buildEvidence yields method portfolio, origin portfolio, objective and rubric version', () => {
  const b = P.buildEvidence(GOOD, { now: NOW }); ok(b.ok);
  const e = b.evidence;
  eq(e.method, 'portfolio'); eq(e.origin, 'portfolio'); eq(e.lessonId, '06'); eq(e.objectiveId, 'portfolio:06');
  eq(e.rubricVersion, 'portfolio-v1'); eq(e.at, 1767225600000); eq(e.attemptId, 'portfolio-1767225600000');
  eq(e.outcome.checked, 4); eq(e.outcome.total, 4); eq(e.outcome.pass, true); eq(e.outcome.manual, true);
});
t('pass is false when the checklist is incomplete', () => {
  eq(P.buildEvidence(Object.assign({}, GOOD, { checked: ['exported'] }), { now: NOW }).evidence.outcome.pass, false);
});
t('checked list is de-duplicated', () => {
  eq(P.buildEvidence(Object.assign({}, GOOD, { checked: ['exported', 'exported'] }), { now: NOW }).evidence.outcome.checked, 1);
});
t('saved item passes AcademyState canonical validation (makeEvidence + validate)', () => {
  const st = memStorage();
  const r = P.save(GOOD, { storage: st, now: NOW });
  ok(r.ok, JSON.stringify(r));
  eq(r.item.kind, 'evidence'); eq(r.item.origin, 'portfolio'); ok(typeof r.item.id === 'string' && r.item.id.indexOf('portfolio|') === 0, r.item.id);
  const canon = AS.loadCanonical(st);
  ok(canon.state, 'canonical state written: ' + (canon.error || 'none'));
  const stored = canon.state.evidence.find(x => x.method === 'portfolio');
  ok(stored, 'evidence stored');
  eq(stored.lessonId, '06'); eq(stored.outcome.title, 'Drum loop v2');
  const v = AS.validateCanonical(canon.state);
  eq(v, null, 'canonical validation');
});
t('saving the same entry twice is idempotent by evidence id', () => {
  const st = memStorage();
  P.save(GOOD, { storage: st, now: NOW });
  P.save(GOOD, { storage: st, now: NOW });
  eq(AS.loadCanonical(st).state.evidence.filter(x => x.method === 'portfolio').length, 1);
});
t('a new save at a different time adds a second entry, keeping the first', () => {
  const st = memStorage();
  P.save(GOOD, { storage: st, now: NOW });
  P.save(GOOD, { storage: st, now: () => NOW() + 60000 });
  eq(AS.loadCanonical(st).state.evidence.filter(x => x.method === 'portfolio').length, 2);
});
t('invalid input is rejected without writing', () => {
  const st = memStorage();
  const r = P.save(Object.assign({}, GOOD, { reflection: 'short' }), { storage: st, now: NOW });
  eq(r.ok, false); eq(r.reason, 'invalid'); ok(r.errors.reflection);
  eq(st._m.size, 0, 'nothing written');
});
t('evidenceApi is used in place of storage; its failure is reported', () => {
  const seen = []; const r = P.save(GOOD, { evidenceApi: { append(item) { seen.push(item); return { ok: true }; } }, now: NOW });
  ok(r.ok); eq(seen.length, 1); eq(seen[0].data.method, 'portfolio');
  const bad = P.save(GOOD, { evidenceApi: { append() { return { ok: false, reason: 'quota' }; } }, now: NOW });
  eq(bad.ok, false); eq(bad.reason, 'quota');
});
t('save without storage or evidenceApi reports no-storage', () => {
  eq(P.save(GOOD, { now: NOW }).reason, 'no-storage');
});

console.log('# mount (fake DOM)');
function fakeEl(tag) {
  const listeners = {};
  const n = { tagName: tag, children: [], attrs: {}, parentNode: null, textContent: '', value: '', checked: false, files: [],
    ownerDocument: null,
    setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'id') this.id = String(v); },
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
    removeChild(c) { this.children = this.children.filter(x => x !== c); c.parentNode = null; },
    addEventListener(name, f) { (listeners[name] = listeners[name] || []).push(f); },
    fire(name, ev) { (listeners[name] || []).forEach(f => f(ev || { preventDefault() {} })); },
    walk(f) { f(this); this.children.forEach(c => c.walk(f)); } };
  return n;
}
const doc = { createElement: tag => { const e = fakeEl(tag); e.ownerDocument = doc; return e; } };
function mountWith(storage, opts) {
  const host = fakeEl('div'); host.ownerDocument = doc;
  const handle = P.mount(host, Object.assign({ storage, lessons: [{ id: '06', title: 'Navigation' }], now: NOW }, opts || {}));
  const find = id => { let hit = null; host.walk(n => { if (n.attrs.id === id) hit = n; }); return hit; };
  return { host, handle, find };
}

t('mount requires an element and storage or evidenceApi', () => {
  let threw = false; try { P.mount(null, { storage: memStorage() }); } catch (e) { threw = /element/.test(e.message); }
  ok(threw, 'no element');
  threw = false; try { P.mount(fakeEl('div'), {}); } catch (e) { threw = /storage/.test(e.message); }
  ok(threw, 'no storage');
});
t('mount renders labelled fields, a file input with metadata-only note, and checklist', () => {
  const { find } = mountWith(memStorage());
  ok(find('pf-title') && find('pf-reflection') && find('pf-lesson-sel') && find('pf-file'));
  eq(find('pf-file').attrs.type, 'file');
  ok(/not uploaded or read/.test(find('pf-file-note').textContent));
  P.CHECKLIST.forEach(c => ok(find('pf-c-' + c.id), c.id));
  eq(find('pf-status').attrs.role, 'status');
});
t('form submit saves evidence from DOM inputs and reports success', () => {
  const st = memStorage(); const { find, host } = mountWith(st);
  find('pf-title').value = 'Bass pass'; find('pf-reflection').value = REFLECTION; find('pf-lesson-sel').value = '06';
  P.CHECKLIST.forEach(c => { find('pf-c-' + c.id).checked = true; });
  let prevented = false; host.children[0].fire('submit', { preventDefault() { prevented = true; } });
  ok(prevented, 'default submit prevented');
  ok(/Saved evidence for lesson 06/.test(find('pf-status').textContent), find('pf-status').textContent);
  eq(AS.loadCanonical(st).state.evidence.filter(x => x.method === 'portfolio').length, 1);
});
t('form submit with invalid fields shows the reason and writes nothing', () => {
  const st = memStorage(); const { find, host } = mountWith(st);
  find('pf-title').value = 'T'; find('pf-reflection').value = 'too short'; find('pf-lesson-sel').value = '';
  host.children[0].fire('submit');
  ok(/Not saved/.test(find('pf-status').textContent), find('pf-status').textContent);
  ok(/at least 40/.test(find('pf-status').textContent));
  eq(st._m.size, 0);
});
t('file change keeps metadata only in the draft; destroy removes the form', () => {
  const st = memStorage(); const { find, handle, host } = mountWith(st);
  find('pf-file').files = [{ name: 'D:/work/hook.wav', size: 99, type: 'audio/wav', lastModified: 7, text() { throw new Error('read'); } }];
  find('pf-file').fire('change');
  eq(handle.getDraft().file, { name: 'hook.wav', size: 99, type: 'audio/wav', lastModified: 7 });
  handle.destroy(); eq(host.children.length, 0);
});
t('mount handle save() shares the same write path', () => {
  const st = memStorage(); const { handle } = mountWith(st);
  ok(handle.save(GOOD).ok); eq(AS.loadCanonical(st).state.evidence.filter(x => x.method === 'portfolio').length, 1);
});

console.log('# browser global path');
t('loads as plain browser scripts (AcademyState global) and saves through it', () => {
  const vm = require('vm'), fs = require('fs');
  const sandbox = { console, Date, JSON, Math, TextEncoder, Map, Set, Object, Array, Number, String, Error };
  sandbox.self = sandbox; sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'app', 'state', 'canonical.js'), 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'app', 'academy', 'portfolio.js'), 'utf8'), sandbox);
  ok(sandbox.Portfolio && typeof sandbox.Portfolio.save === 'function', 'Portfolio global');
  const st = memStorage();
  const r = sandbox.Portfolio.save(GOOD, { storage: st, now: NOW });
  ok(r.ok, JSON.stringify(r));
  eq(AS.loadCanonical(st).state.evidence.filter(x => x.method === 'portfolio').length, 1);
});

console.log('# timeline (T-24)');
t('timelineOf lists only portfolio entries, newest first, with title, checklist count, reflection and file name only', () => {
  const mk = (at, id, extra) => AS.makeEvidence(Object.assign({ lessonId: '04', objectiveId: 'portfolio:04', attemptId: 'portfolio-' + at, method: 'portfolio', origin: 'portfolio', at, rubricVersion: 'portfolio-v1',
    outcome: { pass: true, checked: 4, total: 4, manual: true, title: 'Entry ' + id, reflection: REFLECTION, reflectionChars: REFLECTION.length, file: { name: 'drums.flp', size: 2048, type: '', lastModified: 0 } } }, extra || {}));
  const quiz = AS.makeEvidence({ lessonId: '04', objectiveId: '04:check', attemptId: 'q1', method: 'quiz', outcome: { pass: true } });
  const items = [mk(1767225600000, 'old'), quiz, mk(1767312000000, 'new', { outcome: { pass: false, checked: 2, total: 4, manual: true, title: 'New one', reflection: REFLECTION, reflectionChars: REFLECTION.length, file: null } })].map(x => x.data || x);
  const list = P.timelineOf(items);
  eq(list.length, 2, 'quiz evidence is not on the portfolio timeline');
  eq(list.map(x => x.title), ['New one', 'Entry old'], 'newest first');
  eq(list[0].checked + '/' + list[0].total, '2/4');
  eq(list[1].file, 'drums.flp', 'file name only');
  eq(list[0].date, '2026-01-02', 'date from the saved time');
  ok(!('content' in list[1]) && !('size' in list[1]), 'no file contents or sizes are carried into the timeline');
});
t('timelineOf tolerates missing or malformed input', () => {
  eq(P.timelineOf(undefined), []);
  eq(P.timelineOf([null, 'x', { method: 'portfolio' }]), []);
});

console.log('\n' + pass + ' pass, ' + fail + ' fail');
if (fail) process.exit(1);
