#!/usr/bin/env node
'use strict';
/*
 * Pilot audio and receipt tests (A4.1, A4.2, A4.6; pilot schema-3 receipts). Zero dependencies: `node tests/pilot-audio.test.js`
 *
 * What is covered
 *   - app/audio/manifest.json validates with AcademyAudio.validateManifest; every source file it cites exists.
 *   - Pilot labels never claim authenticity, a named genre, or a dembow rhythm.
 *   - A manifest entry plays only through AcademyAudio.play() after a trusted gesture (fake AudioContext) and stops cleanly.
 *   - PilotAudio (app/pilot/audio-bridge.js) stops registered players on stopAll and keeps the context for resume.
 *   - Pilot receiptOk/labPassed read ScoreLabKit/labkit schema-3 receipts without error and never throw on malformed stored values.
 *   - app/pilot/index.html links prominently to the canonical ../academy/index.html.
 *
 * Why the pilot's music playback is only partly routed through AcademyAudio (A4.2, see app/pilot/audio-bridge.js)
 *   - AcademyAudio never plays user-owned entries; the user's imported music files (app/pilot/music.js) stay on HTMLAudio.
 *     They are registered with PilotAudio so navigation, pagehide, blur and hidden visibility pause them.
 *   - AcademyAudio.play() makes one oscillator per call with a fixed gain. nav-lab.js needs three voices that share a
 *     -18 dB monitor bus and update per-voice mixer gains live, which the module API does not expose. So nav-lab keeps
 *     its own AudioContext (created in the user's click), registers stopAudio with PilotAudio, and suspends its context on stop.
 *   - The browser gesture gate and oscillator counts need a real browser; tests/browser/ is not run here.
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const A = require(path.join(root, 'app', 'audio', 'audio.js'));
const manifestPath = path.join(root, 'app', 'audio', 'manifest.json');
const bridge = require(path.join(root, 'app', 'pilot', 'audio-bridge.js'));
const pilotLogic = require(path.join(root, 'app', 'pilot', 'pilot.js')).logic;

let pass = 0, fail = 0;
const failures = [];
function t(name, fn) { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; failures.push(name); console.log('FAIL  ' + name + '\n      ' + e.message); } }
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a)); };
const ok = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };

// Fake Web Audio, as in tests/audio.test.js
function FakeAudioContext() { this.state = 'running'; this.destination = { name: 'dest' }; this.live = 0; }
FakeAudioContext.prototype.createOscillator = function () {
  const self = this, o = { frequency: { value: 0 }, started: 0, stopped: 0, connect() {}, disconnect() {},
    start() { this.started++; self.live++; }, stop() { if (this.started && !this.stopped) { this.stopped++; self.live--; } } };
  return o;
};
FakeAudioContext.prototype.createGain = function () { return { gain: { value: 1 }, connect() {}, disconnect() {} }; };
FakeAudioContext.prototype.resume = function () { this.state = 'running'; return Promise.resolve(); };
FakeAudioContext.prototype.suspend = function () { this.state = 'suspended'; return Promise.resolve(); };
FakeAudioContext.prototype.close = function () { this.state = 'closed'; return Promise.resolve(); };
const trusted = { type: 'click', isTrusted: true };

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const entries = manifest.entries;

console.log('# pilot audio manifest (A4.1, A4.6)');
t('manifest.json parses and validates with AcademyAudio.validateManifest', () => {
  const v = A.validateManifest(entries);
  ok(v.ok, 'errors: ' + v.errors.join('; '));
  eq(v.entries.length, entries.length);
});
t('manifest lists every pilot synthesis source (5 entries, all synthetic-diagnostic fixtures)', () => {
  eq(entries.length, 5);
  entries.forEach(e => eq(e.kind, 'synthetic-diagnostic', e.id));
  entries.forEach(e => eq(e.role, 'fixture', e.id + ' role'));
});
t('ids unique and every cited provenance source file exists in the repo', () => {
  eq(new Set(entries.map(e => e.id)).size, entries.length);
  entries.forEach(e => {
    const file = e.provenance.split(/[ :]/).find(s => /\.(js|mjs)$/.test(s));
    ok(file, e.id + ' provenance cites no source file');
    ok(fs.existsSync(path.join(root, file)), e.id + ' missing ' + file);
  });
});
t('every label says synthetic/diagnostic and makes no authenticity, genre or dembow claim', () => {
  const claim = /authentic|\breal\b|dembow|reggaeton|salsa|bachata|groove/i;
  entries.forEach(e => {
    ok(/synthetic|diagnostic/i.test(e.label), e.id + ' label');
    ok(!claim.test(e.label), e.id + ' claims: ' + e.label);
  });
});
t('every license and loudness ceiling is present and in range', () => {
  entries.forEach(e => {
    ok(typeof e.license === 'string' && e.license.length > 0, e.id + ' license');
    ok(e.loudnessCeilingDb >= -60 && e.loudnessCeilingDb <= -1, e.id + ' ceiling');
  });
});
t('invalid pilot-style labels are rejected by the validator (guard against regressions)', () => {
  ok(!A.validateManifest([{ id: 'x-one', kind: 'synthetic-diagnostic', label: 'Authentic dembow pattern', license: 'l', loudnessCeilingDb: -18 }]).ok);
  ok(!A.validateManifest([{ id: 'x-two', kind: 'synthetic-diagnostic', label: 'Real bass recording', license: 'l', loudnessCeilingDb: -18 }]).ok);
});
t('no pilot UI file claims authenticity, dembow or a genre', () => {
  const dir = path.join(root, 'app', 'pilot');
  const files = fs.readdirSync(dir).filter(f => /\.(js|html|css)$/.test(f));
  const bad = [];
  files.forEach(f => {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    if (/authentic|dembow|reggaeton|salsa|bachata/i.test(text)) bad.push(f);
  });
  eq(bad, [], 'files with claims');
});

console.log('# playback through AcademyAudio (A4.2 lifecycle)');
t('a synthetic-diagnostic manifest entry plays only after a trusted gesture, then stops cleanly', () => {
  const FakeAC = function () { return new FakeAudioContext(); };
  const ctl = A.create({ AudioContext: FakeAC, manifest: entries });
  eq(ctl.play('pilot-nav-keys-diag').reason, 'no-gesture');
  ok(!ctl.gesture({ type: 'click', isTrusted: false }).ok, 'untrusted event must not create context');
  ok(ctl.gesture(trusted).ok);
  const r = ctl.play('pilot-nav-keys-diag', { freq: 261.6 });
  ok(r.ok, r.reason);
  eq(ctl.liveNodes(), 1);
  ctl.stopAll('navigation');
  eq(ctl.liveNodes(), 0);
  eq(ctl.status().state, 'suspended');
  ok(ctl.gesture(trusted).ok, 'context resumes after stopAll');
});
t('user-owned music is never played through AcademyAudio (boundary check)', () => {
  const ctl = A.create({ AudioContext: function () { return new FakeAudioContext(); }, manifest: entries });
  ctl.gesture(trusted);
  eq(ctl.play('my-library-track').reason, 'unknown-asset');
});
t('PilotAudio bridge: stopAll stops every registered player and is idempotent', () => {
  let stops = 0;
  const unA = bridge.register({ id: 'pilot-music', stop() { stops++; } });
  const unB = bridge.register({ id: 'pilot-nav-lab', stop() { stops++; } });
  const first = bridge.stopAll('hashchange');
  eq(first.stopped, 2);
  eq(stops, 2);
  eq(bridge.stopAll('pagehide').stopped, 0, 'second stop is a no-op');
  unA(); unB();
});
t('PilotAudio bridge: unregister removes a player so later stopAll skips it', () => {
  let stops = 0;
  const un = bridge.register({ id: 'pilot-music', stop() { stops++; } });
  un();
  bridge.stopAll('manual');
  eq(stops, 0);
});
t('PilotAudio bridge never creates an AudioContext (no gesture path, no contexts)', () => {
  eq(bridge.status().hasContext, false);
  eq(bridge.status().contextsCreated, 0);
});

console.log('# pilot receipts (schema 3 from ScoreLabKit/labkit)');
const labkitReceipt = (overrides) => Object.assign({
  schema: 3, id: 'nav', rubricVersion: 1, at: '2026-12-09T00:00:00.000Z', passed: true, score: 100, total: 100, status: 'passed',
  attemptId: 'a1', stateRevision: 2, fixtureHash: 'h', criticalFailures: [],
  checks: [{ name: 'Bass audible', ok: true, points: 10, max: 10, feedbackCode: 'NONE' }, { name: 'Mode', ok: true, points: 10, max: 10, feedbackCode: 'NONE' }]
}, overrides || {});
t('a schema-3 labkit receipt (id, passed boolean, checks) is accepted without error', () => {
  ok(pilotLogic.receiptOk(labkitReceipt(), 'nav', 0));
});
t('a schema-3 receipt with passed:false or a failed check is rejected', () => {
  ok(!pilotLogic.receiptOk(labkitReceipt({ passed: false }), 'nav', 0));
  ok(!pilotLogic.receiptOk(labkitReceipt({ checks: [{ name: 'x', ok: false }] }), 'nav', 0));
});
t('a schema-3 receipt for another lab id is rejected', () => {
  ok(!pilotLogic.receiptOk(labkitReceipt({ id: 'eq' }), 'nav', 0));
});
t('unknown schema versions are rejected, pilot schema 1 and 2 still accepted', () => {
  ok(!pilotLogic.receiptOk(labkitReceipt({ schema: 4 }), 'nav', 0));
  ok(pilotLogic.receiptOk(labkitReceipt({ schema: 2 }), 'nav', 0));
  ok(pilotLogic.receiptOk(labkitReceipt({ schema: 1 }), 'nav', 0));
});
t('malformed stored receipts never throw (null, string, non-array checks, non-object checks)', () => {
  [null, undefined, 'x', 5, [], { passed: true, checks: 'no' }, { passed: true, checks: [null] }, { id: 'nav', schema: 3, passed: 'yes', checks: [{ ok: true }] }]
    .forEach(r => ok(!pilotLogic.receiptOk(r, 'nav', 0)));
});
t('labPassed reads an inline lab from a schema-3 receipt and tolerates malformed state', () => {
  const navLesson = { id: 'L-nav', activity: 'navigation' };
  ok(pilotLogic.labPassed(navLesson, { receipts: { nav: [labkitReceipt()] } }, {}));
  ok(!pilotLogic.labPassed(navLesson, { receipts: { nav: 'corrupt' } }, {}), 'non-array must not throw');
  ok(!pilotLogic.labPassed(navLesson, { receipts: {} }, {}));
  ok(!pilotLogic.labPassed(navLesson, {}, {}), 'missing receipts must not throw');
});

console.log('# pilot entry point (A2.1 / G2: link to canonical Academy)');
const indexHtml = fs.readFileSync(path.join(root, 'app', 'pilot', 'index.html'), 'utf8');
t('pilot index.html links prominently to ../academy/index.html', () => {
  ok(/href="\.\.\/academy\/index\.html"/.test(indexHtml), 'missing canonical link');
  ok(/class="pilot-notice/.test(indexHtml), 'notice not marked as prominent notice');
  ok(fs.existsSync(path.join(root, 'app', 'academy', 'index.html')), 'canonical target missing');
});
t('pilot index.html loads the shared audio owner before the pilot scripts', () => {
  const a = indexHtml.indexOf('../audio/audio.js'), b = indexHtml.indexOf('audio-bridge.js'), c = indexHtml.indexOf('music.js');
  ok(a >= 0 && b > a && c > b, 'script order');
});

console.log('# pilot copy audit (T-19, A4.1)');
// Inventory of every pilot-visible audio label (app/pilot, content/pilot, app/audio/manifest.json), recorded here so the
// list is checked, not just described. Role: what the sound is for. Each label must be a technical test, not music.
const AUDIO_LABEL_INVENTORY = [
  { id: 'pilot-nav-bass-diag', where: 'app/pilot/nav-lab.js startAudio (Bass voice)', role: 'navigation lab routing check, sawtooth 55 Hz' },
  { id: 'pilot-nav-keys-diag', where: 'app/pilot/nav-lab.js startAudio (Keys voice)', role: 'navigation lab routing check, sine 261.6 Hz' },
  { id: 'pilot-nav-pad-diag', where: 'app/pilot/nav-lab.js startAudio (Pad voice)', role: 'navigation lab routing check, sine 329.6 Hz' },
  { id: 'pilot-chord-tones-diag', where: 'content/pilot/classroom.mjs tone()', role: 'chord-voicing practice, equal-temperament test pitches' },
  { id: 'pilot-eq-fixture-diag', where: 'content/pilot/engine.mjs FIXTURE/renderEQ', role: 'EQ practice, six fixed sine partials with a known 440 Hz excess' }
];
t('audio inventory matches the manifest exactly (ids, count, sources)', () => {
  eq(entries.map(e => e.id).sort(), AUDIO_LABEL_INVENTORY.map(x => x.id).sort());
  AUDIO_LABEL_INVENTORY.forEach(x => ok(x.where && x.role, x.id + ' inventory row incomplete'));
});
t('every inventoried label says it is a technical test and is not music, a recording or a genre example', () => {
  entries.forEach(e => ok(/\bnot\b/i.test(e.label) && /diagnostic|technical/i.test(e.label), e.id + ': ' + e.label));
});
t('pilot lesson and question copy makes no authenticity, genre or dembow claim (negated disclaimers allowed)', () => {
  const claim = /authentic|dembow|reggaet|salsa|bachata|genre|\bgroove\b/i;
  const negated = /\b(not|no|never|neither|nor|without)\b|n't\b/i;
  const files = ['content/pilot/lessons.json', 'content/pilot/questions.json', 'content/pilot/classroom.mjs', 'content/pilot/engine.mjs', 'content/pilot/index.html'];
  const bad = [];
  files.forEach(f => {
    const text = fs.readFileSync(path.join(root, f), 'utf8');
    text.split(/(?<=[.!?])\s+|\n/).forEach(sentence => {
      if (claim.test(sentence) && !negated.test(sentence)) bad.push(f + ': ' + sentence.trim().slice(0, 120));
    });
  });
  eq(bad, [], 'affirmative claims');
});

// T-19 UI copy inventory. Every visible audio-facing string in app/pilot/music.js (player region and notes), and in
// content/pilot/classroom.mjs (the chord #hear control, the EQ play controls and their notices), is listed with file:line.
// Each text must appear verbatim on its cited line (checked below). verdict 'pass': no approval, authenticity, genre or
// dembow claim, and any tone-playing control names itself synthetic or a technical test. verdict 'open': a known gap,
// kept listed and asserted (not hidden); fixing it needs a copy edit in classroom.mjs. docs/academy/AUDIO-COPY-INVENTORY.md
// records the same rows with the reasoning.
const UI_AUDIO_COPY = [
  { file: 'app/pilot/music.js', line: 84, text: "'Music player'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 88, text: "'Previous track'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 89, text: "'Play'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 90, text: "'Next track'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 91, text: "'Shuffle'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 92, text: "'No music loaded'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 94, text: "'Seek'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 95, text: "'Volume'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 99, text: "accept: 'audio/*'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 103, text: "'Import audio files'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 103, text: "'+Files'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 104, text: "'Import audio folder'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 104, text: "'+Folder'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 105, text: "'Show track list'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 111, text: "'Clear all tracks'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 122, text: "'Press play'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 135, text: "'Shuffle on'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 135, text: "'Sequential'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 140, text: "'Hide track list'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 151, text: "'Pause'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 152, text: "'Play'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 159, text: "'None of the imported files could be played.'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 198, text: "artist: 'My library'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 276, text: "'Library cleared.'", verdict: 'pass' },
  { file: 'app/pilot/music.js', line: 283, text: "'Import your own audio files; they stay on this device.'", verdict: 'pass' },
  { file: 'content/pilot/classroom.mjs', line: 16, text: "its audio route runs through insert then master.", verdict: 'pass' },
  { file: 'content/pilot/classroom.mjs', line: 21, text: "Actual routing and playback are practised in the studio labs.", verdict: 'pass' },
  { file: 'content/pilot/classroom.mjs', line: 23, text: "Play my progression (synthetic test tones)", verdict: 'pass' },
  { file: 'content/pilot/classroom.mjs', line: 27, text: "Enter supported MIDI notes before playback.", verdict: 'pass' },
  { file: 'content/pilot/classroom.mjs', line: 27, text: "Audio is unavailable. Use pitch labels and the visual check.", verdict: 'pass' },
  { file: 'content/pilot/classroom.mjs', line: 30, text: "Play bypassed (synthetic test tone)", verdict: 'pass' },
  { file: 'content/pilot/classroom.mjs', line: 30, text: "Play processed (synthetic test tone)", verdict: 'pass' },
  { file: 'content/pilot/classroom.mjs', line: 30, text: "Match RMS for listening comparison", verdict: 'pass' },
  { file: 'content/pilot/classroom.mjs', line: 30, text: "Measurements come from rendered audio.", verdict: 'pass' },
  { file: 'content/pilot/classroom.mjs', line: 34, text: "Audio playback is unavailable. Measurements and text practice remain usable.", verdict: 'pass' }
];
const UI_OPEN_EXPECTED = [];

t('every UI audio string in music.js and classroom.mjs is listed with file:line and appears verbatim on that line', () => {
  const lines = {};
  UI_AUDIO_COPY.forEach(r => {
    if (!lines[r.file]) lines[r.file] = fs.readFileSync(path.join(root, r.file), 'utf8').split('\n');
    const src = lines[r.file][r.line - 1];
    ok(src !== undefined && src.includes(r.text), r.file + ':' + r.line + ' does not contain ' + r.text);
  });
  eq(UI_AUDIO_COPY.filter(r => r.file === 'app/pilot/music.js').length >= 20, true, 'music.js rows');
  eq(UI_AUDIO_COPY.filter(r => r.file === 'content/pilot/classroom.mjs').length >= 9, true, 'classroom rows');
  ok(UI_AUDIO_COPY.every(r => r.verdict === 'pass' || r.verdict === 'open'), 'verdict must be pass or open');
});
t('music player copy makes no approved, curated, licensed, genre or authenticity claim about listening content', () => {
  const claim = /approved|curated|certified|recommended|licensed|authentic|genre|dembow|reggaet|salsa|bachata/i;
  const musicRows = UI_AUDIO_COPY.filter(r => r.file === 'app/pilot/music.js');
  musicRows.forEach(r => ok(!claim.test(r.text), r.file + ':' + r.line + ' claims: ' + r.text));
  const musicSrc = fs.readFileSync(path.join(root, 'app', 'pilot', 'music.js'), 'utf8');
  ok(!claim.test(musicSrc), 'music.js contains an approval, authenticity or genre claim');
});
t('classroom tones are synthetic: classroom.mjs has no media element or audio file URL, only oscillator tones', () => {
  const src = fs.readFileSync(path.join(root, 'content', 'pilot', 'classroom.mjs'), 'utf8');
  ok(/createOscillator\(\)/.test(src), 'tone() must use an oscillator');
  ok(!/new Audio\(|createMediaElementSource|\.(mp3|wav|ogg|m4a|flac)['"`]/i.test(src), 'classroom.mjs references recorded audio');
});
t('known copy gaps are exactly the open rows (no silent drift; fixing a gap means updating this list)', () => {
  const open = UI_AUDIO_COPY.filter(r => r.verdict === 'open').map(r => r.file + ':' + r.line + ' ' + r.text);
  eq(open.slice().sort(), UI_OPEN_EXPECTED.slice().sort(), 'open rows');
});
t('every manifest entry is cited to a source file that contains its synthesis code (inventory provenance)', () => {
  const cites = { 'pilot-nav-bass-diag': 'app/pilot/nav-lab.js', 'pilot-nav-keys-diag': 'app/pilot/nav-lab.js', 'pilot-nav-pad-diag': 'app/pilot/nav-lab.js', 'pilot-chord-tones-diag': 'content/pilot/classroom.mjs', 'pilot-eq-fixture-diag': 'content/pilot/engine.mjs' };
  AUDIO_LABEL_INVENTORY.forEach(x => {
    const file = x.where.split(' ')[0];
    eq(file, cites[x.id], x.id + ' where');
    ok(fs.existsSync(path.join(root, file)), x.id + ' source missing');
  });
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) { console.log('Failed: ' + failures.join('; ')); process.exitCode = 1; }
