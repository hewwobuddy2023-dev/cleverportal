/* Score Lab: complete workflow around the FL-navigation routing practical (lab id 'nav').
   Original, dependency-free UMD. Model + scoring are pure; mount() is the DOM layer.
   Evaluation is a deterministic arithmetic model of routing and meters, NOT a rendered audio signal. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ScoreLab = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  var LAB_ID = 'nav', RUBRIC_VERSION = 'nav-rubric-3.0', DRAFT_KEY = 'producer-academy-scorelab-v1', ARCHIVE_KEY = DRAFT_KEY + ':archive';
  var WEIGHTS = { scope: 30, route: 30, keys: 20, song: 20 };
  var OBJ_ORDER = ['scope', 'route', 'keys', 'song'];
  var OBJ_LABEL = { scope: 'Choose the correct edit scope', route: 'Isolate Bass routing', keys: 'Preserve Keys (and Pad)', song: 'Verify Song playback' };
  var NEG = -Infinity, SILENT_DB = -40, PASS_MARK = 80;
  var WIN = { playlist: 'F5', channelRack: 'F6', pianoRoll: 'F7', mixer: 'F9' };
  var WIN_LABEL = { playlist: 'Playlist', channelRack: 'Channel rack', pianoRoll: 'Piano roll', mixer: 'Mixer' };
  var KEYMAP = { F5: 'playlist', F6: 'channelRack', F7: 'pianoRoll', F9: 'mixer' };

  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var P2D = function (p) { return p > 0 ? 10 * Math.log10(p) : NEG; };
  var D2P = function (d) { return d === NEG ? 0 : Math.pow(10, d / 10); };
  var clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); };
  var r1 = function (x) { return Math.round(x * 10) / 10; };
  function fmt(d) { return d === NEG || d === null || d === undefined ? 'silent (-inf)' : (r1(d)).toFixed(1) + ' dBFS'; }
  function fnv(str) { var h = 0x811c9dc5; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('00000000' + h.toString(16)).slice(-8); }
  function rng(seed) { var a = seed | 0; return function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function deepEq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  /* ---------- fixture ---------- */
  // seed 0 = canonical task. seed > 0 = equivalent transfer task: different insert count, levels, channel names, clip roles, shared insert.
  function createFixture(seed) {
    seed = seed | 0; var r = rng(seed + 101), pick = function (a) { return a[Math.floor(r() * a.length)]; };
    var f;
    if (seed === 0) {
      f = { seed: 0, insertCount: 4, channels: [{ name: 'Bass', role: 'bass' }, { name: 'Keys', role: 'keys' }, { name: 'Pad', role: 'pad' }],
        sources: { Bass: -4, Keys: -10, Pad: -12 }, baseRoutes: { Bass: 1, Keys: 1, Pad: 2 },
        clips: [{ id: 'c1', name: 'Verse', lane: 1, bar: 1 }, { id: 'c2', name: 'Drop', lane: 1, bar: 5 }], targetClip: 'c2' };
    } else {
      var names = pick([['Sub', 'Rhodes', 'Strings'], ['808', 'Piano', 'Choir'], ['Low synth', 'EP', 'Wash']]);
      var bs = pick([-3, -5, -6]), ks = pick([-9, -11, -12]), ps = pick([-11, -13, -14]);
      var shared = 1 + Math.floor(r() * 2), padIns = shared === 1 ? 2 : 1, cn = pick([['Intro', 'Chorus'], ['Verse', 'Bridge'], ['A section', 'B section']]);
      var src = {}; src[names[0]] = bs; src[names[1]] = ks; src[names[2]] = ps;
      var br = {}; br[names[0]] = shared; br[names[1]] = shared; br[names[2]] = padIns;
      f = { seed: seed, insertCount: 5 + Math.floor(r() * 3), channels: [{ name: names[0], role: 'bass' }, { name: names[1], role: 'keys' }, { name: names[2], role: 'pad' }],
        sources: src, baseRoutes: br, clips: [{ id: 'c1', name: cn[0], lane: 1 + Math.floor(r() * 2), bar: 1 }, { id: 'c2', name: cn[1], lane: 1 + Math.floor(r() * 2), bar: 5 }],
        targetClip: r() < 0.5 ? 'c1' : 'c2' };
      f.bassSrcForWindow = bs;
    }
    var bassSrc = f.sources[f.channels[0].name];
    f.window = [bassSrc - 10, bassSrc - 4]; f.keysToleranceDb = 0.5; f.basePattern = 'P1'; f.basePatternName = 'Groove';
    delete f.bassSrcForWindow;
    f.sig = LAB_ID + ':' + seed + ':' + fnv(JSON.stringify(f)); f.hash = f.sig.split(':')[2];
    return f;
  }
  function roleName(f, role) { return f.channels.filter(function (c) { return c.role === role; })[0].name; }
  function createState(fixture) {
    var f = clone(fixture), ins = {}, i;
    for (i = 1; i <= f.insertCount; i++) ins[i] = { name: 'Insert ' + i, gainDb: 0, mute: false, solo: false };
    var pats = {}; pats[f.basePattern] = { id: f.basePattern, name: f.basePatternName, routes: clone(f.baseRoutes) };
    return { v: 1, fixture: f, revision: 0, mode: 'pattern', patterns: pats,
      clips: f.clips.map(function (c) { return { id: c.id, name: c.name, patternId: f.basePattern, lane: c.lane, bar: c.bar }; }),
      inserts: ins, master: { gainDb: 0 }, nextPattern: 2, renderFault: null,
      ui: { windows: { playlist: true, channelRack: true, pianoRoll: false, mixer: true }, pattern: f.basePattern, meterClip: f.targetClip } };
  }

  /* ---------- editing (every mutator bumps revision; ui changes do not) ---------- */
  function touch(s) { s.revision++; return s; }
  function pat(s, id) { var p = s.patterns[id]; if (!p) throw new Error('unknown pattern ' + id); return p; }
  function clipOf(s, id) { var c = s.clips.filter(function (x) { return x.id === id; })[0]; if (!c) throw new Error('unknown clip ' + id); return c; }
  function setPatternRoute(s, patternId, channel, insert) {
    var p = pat(s, patternId); if (!(channel in p.routes)) throw new Error('unknown channel');
    if (insert !== null && !(insert >= 1 && insert <= s.fixture.insertCount)) throw new Error('bad insert'); p.routes[channel] = insert === null ? null : +insert; return touch(s);
  }
  function setInsertGain(s, insert, db) { db = clamp(+db, -60, 6); if (insert === 'master') s.master.gainDb = db; else s.inserts[insert].gainDb = db; return touch(s); }
  function renameInsert(s, insert, name) { s.inserts[insert].name = String(name).slice(0, 24); return touch(s); }
  function toggleMute(s, insert) { s.inserts[insert].mute = !s.inserts[insert].mute; return touch(s); }
  function toggleSolo(s, insert) { s.inserts[insert].solo = !s.inserts[insert].solo; return touch(s); }
  function setMode(s, m) { if (m !== 'pattern' && m !== 'song') throw new Error('bad mode'); s.mode = m; return touch(s); }
  function moveClip(s, clipId, lane) { clipOf(s, clipId).lane = clamp(+lane | 0, 1, 3); return touch(s); }
  function duplicatePattern(s, patternId) {
    var p = pat(s, patternId), id = 'P' + s.nextPattern++;
    s.patterns[id] = { id: id, name: p.name + ' (copy ' + (id.slice(1) - 1) + ')', routes: clone(p.routes) }; touch(s); return id;
  }
  function assignClipPattern(s, clipId, patternId) { pat(s, patternId); clipOf(s, clipId).patternId = patternId; return touch(s); }
  // "Make unique": the clip gets its own copy of its pattern; other clips keep the original.
  function makeUnique(s, clipId) { var c = clipOf(s, clipId), id = duplicatePattern(s, c.patternId); c.patternId = id; return id; }
  function clipsUsing(s, patternId) { return s.clips.filter(function (c) { return c.patternId === patternId; }); }

  /* ---------- meters: real arithmetic ---------- */
  function computeSection(s, patternId) {
    var p = pat(s, patternId), f = s.fixture, n = f.insertCount, k;
    var anySolo = Object.keys(s.inserts).some(function (i) { return s.inserts[i].solo; });
    var audible = function (i) { var x = s.inserts[i]; return !x.mute && (!anySolo || x.solo); };
    var channels = {}, insP = {}, mg = s.master.gainDb;
    for (k = 1; k <= n; k++) insP[k] = 0;
    f.channels.forEach(function (c) {
      var ins = p.routes[c.name], lvl = NEG;
      if (ins !== null && ins !== undefined) {
        if (!s.inserts[ins]) throw new Error('route to missing insert ' + ins);
        var g = s.inserts[ins].gainDb; if (!isFinite(g)) throw new Error('non-finite gain');
        if (audible(ins)) lvl = f.sources[c.name] + g;
        insP[ins] += D2P(lvl);
      }
      channels[c.name] = { insert: ins === undefined ? null : ins, level: lvl };
    });
    var inserts = {}, mp = 0; for (k = 1; k <= n; k++) { inserts[k] = P2D(insP[k]); mp += insP[k]; }
    return { patternId: patternId, channels: channels, inserts: inserts, master: mp > 0 ? P2D(mp) + mg : NEG };
  }
  function renderSong(s) {
    if (s.renderFault) throw new Error(s.renderFault);
    var out = { clips: {} };
    s.clips.forEach(function (c) { if (!s.patterns[c.patternId]) throw new Error('clip ' + c.id + ' references missing pattern'); out.clips[c.id] = computeSection(s, c.patternId); });
    if (!isFinite(s.master.gainDb)) throw new Error('non-finite master gain');
    return out;
  }
  function insertSharers(s, patternId, channel) {
    var p = pat(s, patternId), ins = p.routes[channel];
    return ins === null || ins === undefined ? [] : s.fixture.channels.filter(function (c) { return c.name !== channel && p.routes[c.name] === ins; }).map(function (c) { return c.name; });
  }

  /* ---------- REQUIRED state (from fixture) vs OBSERVED state (from the learner's state) ---------- */
  function rubricFor(fixture) { return { version: RUBRIC_VERSION, labId: LAB_ID, weights: WEIGHTS, passMark: PASS_MARK, bassWindowDb: fixture.window, keysToleranceDb: fixture.keysToleranceDb, silentBelowDb: SILENT_DB }; }
  function requiredState(fixture) {
    var tgt = fixture.clips.filter(function (c) { return c.id === fixture.targetClip; })[0], keep = fixture.clips.filter(function (c) { return c.id !== fixture.targetClip; })[0];
    return { targetClip: tgt.name, keepClip: keep.name, bassName: roleName(fixture, 'bass'), bassWindowDb: fixture.window.slice(), masterGainDb: 0, keepClipRoutes: clone(fixture.baseRoutes), mode: 'song', masterBelowDb: 0 };
  }
  function observe(s, R) {
    var f = s.fixture, bass = roleName(f, 'bass'), tgt = clipOf(s, f.targetClip), keep = s.clips.filter(function (c) { return c.id !== f.targetClip; })[0];
    var tp = pat(s, tgt.patternId), kp = pat(s, keep.patternId), sec = R.clips[tgt.id], bi = tp.routes[bass];
    var o = { mode: s.mode, masterGainDb: s.master.gainDb, targetClipPattern: tgt.patternId, keepClipPattern: keep.patternId, separated: tgt.patternId !== keep.patternId,
      patternsShared: clipsUsing(s, tgt.patternId).length, keepRoutes: clone(kp.routes), targetRoutes: clone(tp.routes), bassInsert: bi === undefined ? null : bi,
      bassSharedWith: insertSharers(s, tgt.patternId, bass), bassDb: sec.channels[bass].level, bassInsertName: bi ? s.inserts[bi].name : null, perClip: {} };
    s.clips.forEach(function (c) { var x = R.clips[c.id], ch = {}; f.channels.forEach(function (k) { ch[k.name] = x.channels[k.name].level; }); o.perClip[c.id] = { channels: ch, master: x.master, pattern: c.patternId }; });
    return o;
  }
  function baselineSections(f) { return renderSong(createState(f)); }

  /* ---------- scoring ---------- */
  function unscorable(base, reason) {
    base.objectives = OBJ_ORDER.map(function (id) { return { id: id, label: OBJ_LABEL[id], points: 0, max: WEIGHTS[id], observed: 'not evaluated', expected: 'a successful render', feedbackCode: 'UNSCORABLE',
      feedback: 'This objective could not be evaluated because the lab could not render: ' + reason + ' Nothing was graded; this is not a zero. Press Score Lab again after the problem is resolved (or Reset).' }; });
    base.total = null; base.criticalFailures = []; base.status = 'unscorable'; base.reason = reason; base.evaluation = 'deterministic model (render failed)'; return base;
  }
  // Pure: never mutates state, never touches audio.
  function score(state, rubric, opts) {
    opts = opts || {}; var f = state.fixture; rubric = rubric || rubricFor(f);
    var base = { labId: LAB_ID, rubricVersion: rubric.version, fixtureHash: f.hash, submittedAt: opts.now || new Date().toISOString(), attemptId: opts.attemptId || null, stateRevision: state.revision };
    var R, obs, baseR;
    try {
      R = (opts.render || renderSong)(state);
      if (!R || !R.clips || state.clips.some(function (c) { return !R.clips[c.id] || !isFinite(R.clips[c.id].master === NEG ? 0 : R.clips[c.id].master); })) throw new Error('render returned no usable meters.');
      obs = observe(state, R); baseR = baselineSections(f);
    } catch (e) { return unscorable(base, String(e && e.message || e).replace(/\.?$/, '.')); }

    var req = requiredState(f), bass = roleName(f, 'bass'), win = rubric.bassWindowDb, tol = rubric.keysToleranceDb;
    var tgt = clipOf(state, f.targetClip), keep = state.clips.filter(function (c) { return c.id !== f.targetClip; })[0];
    var kRoutes = pat(state, keep.patternId).routes, tRoutes = pat(state, tgt.patternId).routes;
    var others = f.channels.filter(function (c) { return c.role !== 'bass'; });
    var objs = {}, crit = [];

    // SCOPE
    var sep = obs.separated, keepSame = deepEq(kRoutes, f.baseRoutes), sharedChanged = !deepEq(tRoutes, f.baseRoutes) || !keepSame, sc;
    if (sep && keepSame) sc = [30, 'SCOPE_OK', 'The ' + req.targetClip + ' clip has its own pattern and the ' + req.keepClip + ' clip still plays the original routing. Edit scope is correct.'];
    else if (sep) sc = [15, 'SCOPE_VERSE_ALTERED', 'The clips are separated, but the original pattern used by ' + req.keepClip + ' was also changed. Restore its routing to the starting values (Bass back on its original insert) so only ' + req.targetClip + ' differs.'];
    else if (sharedChanged) sc = [0, 'SCOPE_SHARED_EDIT', 'You edited a pattern that both clips use, so the change landed on ' + req.keepClip + ' as well as ' + req.targetClip + '. Use Make unique (or duplicate the pattern and assign it) on ' + req.targetClip + ' first, put the shared pattern back, then edit the new copy.'];
    else sc = [0, 'SCOPE_NOT_SEPARATED', 'Both clips still point at the same pattern, so any routing edit would change both. Decide the scope first: give ' + req.targetClip + ' its own pattern (Make unique), then edit that copy.'];
    objs.scope = { points: sc[0], observed: (sep ? req.targetClip + ' uses ' + obs.targetClipPattern + ', ' + req.keepClip + ' uses ' + obs.keepClipPattern : 'both clips use ' + obs.targetClipPattern) + '; ' + req.keepClip + ' routing ' + (keepSame ? 'unchanged' : 'changed'),
      expected: req.targetClip + ' on its own pattern; ' + req.keepClip + ' pattern routing unchanged', code: sc[1], feedback: sc[2] };

    // ROUTE (target clip)
    var bi = obs.bassInsert, own = bi !== null && obs.bassSharedWith.length === 0, lvl = obs.bassDb, inWin = lvl !== NEG && lvl >= win[0] && lvl <= win[1];
    var masterZero = state.master.gainDb === 0, nm = bi ? state.inserts[bi].name : '', named = !!bi && /\S/.test(nm) && nm.trim().toLowerCase() !== 'insert ' + bi;
    var pts = (own ? 10 : 0) + (inWin ? 10 : 0) + (masterZero ? 5 : 0) + (named ? 5 : 0), rc, rf;
    if (bi === null) { rc = 'ROUTE_UNROUTED'; rf = bass + ' has no output insert in the ' + req.targetClip + ' pattern, so it is silent. Open the Channel rack and choose a free insert (one no other channel uses) for ' + bass + '.'; }
    else if (lvl === NEG) { rc = 'ROUTE_SILENT'; rf = bass + ' is routed but silent: its insert is muted, or another insert is soloed. Un-mute / un-solo and check the meter text.'; }
    else if (!masterZero && !inWin) { rc = 'ROUTE_MASTER_ONLY'; rf = 'The Master fader was moved but the ' + bass + ' insert level is still ' + fmt(lvl) + '. Return Master to 0 dB and set the level on the ' + bass + ' insert so its peak lands between ' + win[0] + ' and ' + win[1] + ' dBFS.'; }
    else if (!own) { rc = 'ROUTE_SHARED'; rf = bass + ' still shares its insert with ' + obs.bassSharedWith.join(', ') + ', so changing it also changes them. Move ' + bass + ' to a free insert instead of processing the shared one.'; }
    else if (lvl > win[1]) { rc = 'ROUTE_TOO_HOT'; rf = bass + ' peaks at ' + fmt(lvl) + ', above the ' + win[1] + ' dBFS ceiling. Lower the ' + bass + ' insert fader by about ' + r1(lvl - (win[0] + win[1]) / 2) + ' dB.'; }
    else if (lvl < win[0]) { rc = 'ROUTE_TOO_QUIET'; rf = bass + ' peaks at ' + fmt(lvl) + ', below the ' + win[0] + ' dBFS floor. Raise the ' + bass + ' insert fader by about ' + r1((win[0] + win[1]) / 2 - lvl) + ' dB.'; }
    else if (!masterZero) { rc = 'ROUTE_MASTER_MOVED'; rf = 'Bass is isolated and in range, but the Master fader is at ' + r1(state.master.gainDb) + ' dB. Put the Master back to 0 dB; levels belong on the inserts.'; }
    else if (!named) { rc = 'ROUTE_UNNAMED'; rf = 'Bass is isolated and in range. Give its insert a descriptive name (for example "Bass bus") so the routing is readable.'; }
    else { rc = 'ROUTE_OK'; rf = bass + ' sits alone on ' + nm + ' at ' + fmt(lvl) + ', inside the target window.'; }
    objs.route = { points: pts, observed: bass + ' on ' + (bi ? 'insert ' + bi + (named ? ' "' + nm + '"' : ' (unnamed)') : 'no insert') + (obs.bassSharedWith.length ? ' shared with ' + obs.bassSharedWith.join(', ') : '') + ', peak ' + fmt(lvl) + ', master ' + r1(state.master.gainDb) + ' dB',
      expected: bass + ' alone on a free named insert, peak ' + win[0] + ' to ' + win[1] + ' dBFS, master 0 dB', code: rc, feedback: rf };

    // KEYS (+ other channels)
    var bd = baselineSections(f), allIns = Object.keys(state.inserts);
    var touched = sep || !deepEq(tRoutes, f.baseRoutes) || !masterZero || allIns.some(function (i) { var x = state.inserts[i]; return x.gainDb !== 0 || x.mute || x.solo; });
    var keysName = roleName(f, 'keys'), keysAudible = true, levelOk = true, routeOk = true, detail = [];
    state.clips.forEach(function (c) {
      var p = pat(state, c.patternId), bp = f.baseRoutes;
      if (R.clips[c.id].channels[keysName].level === NEG) keysAudible = false;
      others.forEach(function (o) {
        if (p.routes[o.name] !== bp[o.name]) { routeOk = false; detail.push(o.name + ' moved to ' + (p.routes[o.name] === null ? 'nothing' : 'insert ' + p.routes[o.name])); }
        var a = R.clips[c.id].channels[o.name].level, b = bd.clips[c.id].channels[o.name].level;
        if (a === NEG ? b !== NEG : (b === NEG || Math.abs(a - b) > tol)) { levelOk = false; detail.push(o.name + ' now ' + fmt(a) + ' (was ' + fmt(b) + ')'); }
      });
    });
    var kk;
    if (!touched) kk = [0, 'KEYS_NOT_TESTED', 'Nothing has been changed yet, so there is nothing to preserve. Fix the bass first, then confirm Keys and Pad still sit exactly where they started.'];
    else {
      var kp = (keysAudible ? 6 : 0) + (levelOk ? 8 : 0) + (routeOk ? 6 : 0);
      if (!keysAudible) kk = [kp, 'KEYS_MUTED', keysName + ' is silent: an insert is muted or another is soloed. Un-mute it; silencing Keys is not a way to isolate Bass.'];
      else if (!routeOk) kk = [kp, 'KEYS_REROUTED', 'A non-bass channel was re-routed (' + detail[0] + '). Move only Bass; leave ' + others.map(function (o) { return o.name; }).join(' and ') + ' on their original inserts.'];
      else if (!levelOk) kk = [kp, 'KEYS_LEVEL_CHANGED', 'Keys or Pad levels changed (' + detail[0] + '), usually from adjusting an insert they share with Bass. Restore that insert to 0 dB and set the level on the Bass insert instead.'];
      else kk = [kp, 'KEYS_OK', keysName + ' and the other channels are on their original inserts at their original levels.'];
    }
    objs.keys = { points: kk[0], observed: touched ? (keysAudible ? 'Keys audible' : 'Keys silent') + '; ' + (detail.length ? detail.join('; ') : 'routes and levels unchanged') : 'no edits yet', expected: 'Keys and Pad routes unchanged and levels within ' + tol + ' dB of start', code: kk[1], feedback: kk[2] };

    // SONG
    var clipsBass = state.clips.map(function (c) { return R.clips[c.id].channels[bass].level; }), bassAud = clipsBass.every(function (l) { return l !== NEG && l > rubric.silentBelowDb; });
    var peaks = state.clips.map(function (c) { return R.clips[c.id].master; }), clipped = peaks.some(function (m) { return m !== NEG && m > 0; });
    var sp = (state.mode === 'song' ? 10 : 0) + (bassAud ? 5 : 0) + (!clipped ? 5 : 0), scode, sfeed;
    if (state.mode !== 'song') { scode = 'SONG_PATTERN_MODE'; sfeed = 'The project is in Pattern mode, which only plays the selected pattern. Switch to Song mode and confirm Bass is audible in both clips.'; }
    else if (!bassAud) { scode = 'SONG_BASS_SILENT'; sfeed = 'In Song mode Bass is silent or nearly silent in at least one clip. Check each clip in the meter selector and fix the routing that silences it.'; }
    else if (clipped) { scode = 'SONG_CLIPPING'; sfeed = 'The Master peaks above 0 dBFS in Song mode. Lower the Bass insert fader (not the Master) until the Master peak is below 0 dBFS.'; }
    else { scode = 'SONG_OK'; sfeed = 'Song mode is on; Bass is audible in every clip and the Master peaks stay below 0 dBFS (model meters).'; }
    objs.song = { points: sp, observed: 'mode ' + state.mode + '; Bass per clip ' + state.clips.map(function (c, i) { return c.name + ' ' + fmt(clipsBass[i]); }).join(', ') + '; Master peaks ' + peaks.map(fmt).join(', '),
      expected: 'Song mode; Bass audible in all clips; Master below 0 dBFS', code: scode, feedback: sfeed };

    // critical failures
    if (!bassAud) crit.push({ code: 'CRIT_BASS_INAUDIBLE', feedback: bass + ' is inaudible in at least one clip. A silent Bass blocks mastery whatever the other points are.' });
    if (touched && !keysAudible) crit.push({ code: 'CRIT_KEYS_MUTED', feedback: keysName + ' is muted or soloed out. Keys must stay audible.' });
    if (touched && (!routeOk || !levelOk)) crit.push({ code: 'CRIT_COLLATERAL_CHANGE', feedback: 'Keys or Pad were changed as a side effect (' + detail[0] + '). Fixing Bass must not alter other channels.' });
    if (touched && bassAud && objs.route.points < WEIGHTS.route * 0.8) crit.push({ code: 'CRIT_BASS_ROUTING_INCOMPLETE', feedback: 'Bass isolation is incomplete (' + objs.route.points + '/' + WEIGHTS.route + '): ' + objs.route.feedback });
    if (clipped) crit.push({ code: 'CRIT_MASTER_CLIPPING', feedback: 'The Master exceeds 0 dBFS in the model meters, which would clip.' });

    base.objectives = OBJ_ORDER.map(function (id) { var o = objs[id]; return { id: id, label: OBJ_LABEL[id], points: o.points, max: WEIGHTS[id], observed: o.observed, expected: o.expected, feedbackCode: o.code, feedback: o.feedback }; });
    base.total = base.objectives.reduce(function (a, o) { return a + o.points; }, 0);
    base.criticalFailures = crit;
    base.status = base.total >= PASS_MARK && crit.length === 0 ? 'passed' : 'needs-work';
    base.evaluation = 'deterministic arithmetic model of routing and meters (not a rendered audio signal, not human feedback)';
    base.observedState = obs; base.requiredState = req;
    return base;
  }

  /* ---------- session, attempts, drafts ---------- */
  function newSession(seed, mode, prev) {
    var f = createFixture(seed || 0), n = prev ? prev.attemptNo + 1 : 1;
    return { seed: f.seed, state: createState(f), attemptNo: n, attemptId: 'att-' + n + '-s' + f.seed, retryMode: mode || 'first', transferOf: prev && mode === 'transfer' ? prev.attemptId : null,
      attempts: prev ? prev.attempts : [], lastResult: null, lastScoredRevision: null };
  }
  function recordScore(sess, result) {
    sess.lastResult = result; sess.lastScoredRevision = result.stateRevision;
    sess.attempts.push({ attemptId: result.attemptId, retryMode: sess.retryMode, transferOf: sess.transferOf, seed: sess.seed, fixtureHash: result.fixtureHash, rubricVersion: result.rubricVersion,
      stateRevision: result.stateRevision, submittedAt: result.submittedAt, total: result.total, status: result.status, criticalFailures: result.criticalFailures.map(function (c) { return c.code; }),
      objectives: result.objectives.map(function (o) { return { id: o.id, points: o.points, max: o.max, feedbackCode: o.feedbackCode }; }) });
    return sess;
  }
  function isStale(sess) { return !!sess.lastResult && sess.lastScoredRevision !== sess.state.revision; }
  function scoreSession(sess, opts) { var r = score(sess.state, null, Object.assign({ attemptId: sess.attemptId }, opts || {})); recordScore(sess, r); return r; }
  function revise(sess) { sess.retryMode = 'revise'; sess.attemptNo++; sess.attemptId = 'att-' + sess.attemptNo + '-s' + sess.seed; return sess; }   // keeps the state and attempt history
  function transfer(sess) { return newSession(sess.seed + 1, 'transfer', sess); }                                                                           // new equivalent task, different seed
  function reset(sess) { var f = createFixture(sess.seed); sess.state = createState(f); sess.lastResult = null; sess.lastScoredRevision = null; return sess; }

  function memStore() { var m = {}; return { getItem: function (k) { return k in m ? m[k] : null; }, setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; } }; }
  function defaultStore() { try { var g = typeof window !== 'undefined' ? window : globalThis; if (g.localStorage) return g.localStorage; } catch (e) {} return memStore(); }
  function save(sess, store) {
    store = store || defaultStore();
    try { store.setItem(DRAFT_KEY, JSON.stringify({ schema: 1, fixtureSig: sess.state.fixture.sig, revision: sess.state.revision, rubricVersion: RUBRIC_VERSION, savedAt: new Date().toISOString(), session: sess })); return { ok: true }; }
    catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  }
  function archive(store, raw, reason) {
    var list = []; try { list = JSON.parse(store.getItem(ARCHIVE_KEY) || '[]'); } catch (e) { list = []; }
    list.push({ archivedAt: new Date().toISOString(), reason: reason, raw: raw }); try { store.setItem(ARCHIVE_KEY, JSON.stringify(list.slice(-5))); store.removeItem(DRAFT_KEY); } catch (e) {}
  }
  // outcome: 'fresh' | 'resumed' | 'archived' (corrupt or incompatible draft kept in the archive, never applied)
  function load(store, opts) {
    store = store || defaultStore(); opts = opts || {}; var raw = null, d;
    try { raw = store.getItem(DRAFT_KEY); } catch (e) { return { session: newSession(0), outcome: 'fresh', error: String(e.message || e) }; }
    if (raw === null) return { session: newSession(0), outcome: 'fresh' };
    try {
      d = JSON.parse(raw); var s = d.session, st = s && s.state;
      if (!d || d.schema !== 1 || !st || !st.fixture || typeof s.seed !== 'number') throw new Error('unrecognised draft shape');
      var cur = (opts.fixtureFor || createFixture)(s.seed);
      if (d.fixtureSig !== cur.sig || st.fixture.sig !== cur.sig || st.fixture.hash !== cur.hash) throw new Error('fixture signature ' + d.fixtureSig + ' does not match ' + cur.sig);
      if (!Array.isArray(s.attempts) || typeof st.revision !== 'number' || !st.patterns || !st.inserts) throw new Error('incomplete draft');
      return { session: s, outcome: 'resumed' };
    } catch (e) { archive(store, raw, String(e.message || e)); return { session: newSession(0), outcome: 'archived', reason: String(e.message || e) }; }
  }

  /* ---------- receipts ---------- */
  function makeReceipt(result, now) {
    return { schema: 3, id: 'nav', rubricVersion: result.rubricVersion, at: now || result.submittedAt, passed: result.status === 'passed', score: result.total, total: 100, status: result.status,
      attemptId: result.attemptId, stateRevision: result.stateRevision, fixtureHash: result.fixtureHash, criticalFailures: result.criticalFailures.map(function (c) { return c.code; }),
      checks: result.objectives.map(function (o) { return { name: o.label, ok: o.points === o.max, points: o.points, max: o.max, feedbackCode: o.feedbackCode }; }) };
  }
  // Old schema 1/2 receipts (from app/pilot/nav-lab.js) and new schema 3 receipts are all readable.
  function legacyReceiptCompatible(r) {
    if (!r || typeof r !== 'object' || r.id !== 'nav' || !Array.isArray(r.checks) || typeof r.passed !== 'boolean') return false;
    if (r.schema === 1 || r.schema === 2) return r.checks.every(function (c) { return c && typeof c.ok === 'boolean'; });
    return r.schema === 3 && typeof r.rubricVersion === 'string' && typeof r.score === 'number' || (r.schema === 3 && r.status === 'unscorable');
  }
  function readReceipt(r) {
    if (!legacyReceiptCompatible(r)) return null; var legacy = r.schema !== 3;
    return { schema: r.schema, id: 'nav', legacy: legacy, rubricVersion: r.rubricVersion || 'legacy-nav-schema-' + r.schema, passed: r.passed, score: r.score, total: r.total, at: r.at };
  }

  /* ---------- UI ---------- */
  function mount(el, options) {
    options = options || {}; var doc = el.ownerDocument || document, store = options.storage || defaultStore(), loaded = load(store, options), sess = loaded.session, notice = '';
    if (loaded.outcome === 'archived') notice = 'A saved draft did not match this lab version, so it was archived (not applied) and a fresh task was started.';
    else if (loaded.outcome === 'resumed') notice = 'Resumed your last draft (revision ' + sess.state.revision + ').';
    var destroyed = false;
    function h(tag, attrs, kids) {
      var n = doc.createElement(tag);
      Object.keys(attrs || {}).forEach(function (a) { var v = attrs[a]; if (a === 'text') n.textContent = v; else if (a.slice(0, 2) === 'on') n.addEventListener(a.slice(2), v); else if (v === true) n.setAttribute(a, ''); else if (v !== false && v !== null && v !== undefined) n.setAttribute(a, v); });
      (kids || []).forEach(function (x) { if (x) n.appendChild(x); }); return n;
    }
    el.textContent = ''; el.classList.add('scorelab');
    var head = h('header', {}, [h('h2', { id: 'sl-title', text: 'Score Lab: fix the Drop bass without touching the Verse' })]);
    var brief = h('p', { id: 'sl-brief' });
    var noticeEl = h('p', { id: 'sl-notice', role: 'status', 'aria-live': 'polite' });
    var rail = h('aside', { 'aria-label': 'Objective checklist', id: 'sl-rail' });
    var work = h('div', { id: 'sl-work' });
    var results = h('section', { id: 'sl-results', 'aria-label': 'Score results', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'false' });
    var hist = h('section', { id: 'sl-history', 'aria-label': 'Attempt history' });
    var bar = h('div', { id: 'sl-bar', role: 'group', 'aria-label': 'Lab actions', style: (typeof window !== 'undefined' && window.innerHeight >= 700 && window.innerWidth >= 700 ? 'position:sticky;bottom:0;' : '') + 'background:#fff;border-top:1px solid #999;padding:6px;z-index:5' });
    [head, brief, noticeEl, rail, work, results, hist, bar].forEach(function (n) { el.appendChild(n); });

    function persist() { var r = save(sess, store); if (!r.ok) setNotice('Draft could not be saved (' + r.error + '). Your work is still on screen; free storage space or export it.'); }
    function setNotice(t) { notice = t; noticeEl.textContent = t; }
    function S() { return sess.state; }
    function f() { return S().fixture; }
    function edit(fn) { fn(S()); persist(); render(); }
    function slide(key, fn) { fn(); persist(); refreshLive(); }
    function meterSection() { var s = S(); return computeSection(s, s.mode === 'pattern' ? s.ui.pattern : clipOf(s, s.ui.meterClip).patternId); }

    function renderBrief() {
      var req = requiredState(f()); brief.textContent = 'Clips ' + S().clips.map(function (c) { return c.name; }).join(' and ') + ' share one pattern, and ' + req.bassName + ' and ' + roleName(f(), 'keys') + ' share an insert. The ' + req.targetClip +
        ' needs ' + req.bassName + ' on its own named insert with its peak between ' + req.bassWindowDb[0] + ' and ' + req.bassWindowDb[1] + ' dBFS, while the ' + req.keepClip + ' keeps its current sound, ' + roleName(f(), 'keys') + ' and ' + roleName(f(), 'pad') + ' stay as they are, and the project is verified in Song mode. No click path is given.';
    }
    function renderRail() {
      rail.textContent = ''; var r = sess.lastResult, stale = isStale(sess);
      rail.appendChild(h('h3', { text: 'Objectives' }));
      var ol = h('ol', {});
      OBJ_ORDER.forEach(function (id) {
        var o = r && r.objectives.filter(function (x) { return x.id === id; })[0];
        ol.appendChild(h('li', { 'data-obj': id, text: OBJ_LABEL[id] + ' (' + WEIGHTS[id] + ') ' + (!o ? 'not scored' : r.status === 'unscorable' ? 'unscorable' : o.points + '/' + o.max + (o.points === o.max ? ' met' : ' not yet')) + (o && stale ? ' (stale)' : '') }));
      }); rail.appendChild(ol);
      rail.appendChild(h('p', { id: 'sl-rail-note', text: 'Pass: 80 or more points and no critical failure.' }));
    }
    function stale() { return isStale(sess); }
    function renderBar() {
      bar.textContent = '';
      bar.appendChild(h('button', { type: 'button', id: 'sl-score', text: 'Score Lab', onclick: doScore }));
      bar.appendChild(h('span', { id: 'sl-stale', role: 'note', text: stale() ? 'STALE: edited after scoring (scored revision ' + sess.lastScoredRevision + ', now ' + S().revision + ')' : '' }));
      bar.appendChild(h('button', { type: 'button', id: 'sl-submit', disabled: !(sess.lastResult && sess.lastResult.status === 'passed' && !stale()), text: 'Submit receipt', onclick: doSubmit }));
      bar.appendChild(h('button', { type: 'button', id: 'sl-revise', text: 'Revise this attempt', onclick: function () { revise(sess); persist(); setNotice('Revising: your work is kept; attempt ' + sess.attemptNo + ' started.'); render(); } }));
      bar.appendChild(h('button', { type: 'button', id: 'sl-transfer', text: 'Try a new equivalent task', onclick: function () { sess = transfer(sess); persist(); setNotice('New equivalent task (different inserts, levels and names). Earlier attempts are kept.'); render(); } }));
      bar.appendChild(h('button', { type: 'button', id: 'sl-reset', text: 'Reset to starting state', onclick: function () { reset(sess); persist(); setNotice('Reset: the starting state of this task was restored. Attempt history is kept.'); render(); } }));
    }
    function renderResults() {
      results.textContent = ''; var r = sess.lastResult; if (!r) { results.appendChild(h('p', { text: 'No score yet. Score Lab evaluates your current state without changing it.' })); return; }
      results.appendChild(h('h3', { text: 'Result: ' + (r.status === 'unscorable' ? 'unscorable (not a zero)' : r.total + '/100, ' + r.status) + (stale() ? ' (STALE)' : '') }));
      results.appendChild(h('p', { text: 'Rubric ' + r.rubricVersion + ', revision ' + r.stateRevision + ', evaluated by ' + r.evaluation + '.' }));
      if (r.criticalFailures.length) { var cu = h('ul', { id: 'sl-critical' }); r.criticalFailures.forEach(function (c) { cu.appendChild(h('li', { 'data-code': c.code, text: 'Critical: ' + c.feedback })); }); results.appendChild(cu); }
      var ul = h('ul', {});
      r.objectives.forEach(function (o) {
        ul.appendChild(h('li', { 'data-obj': o.id, 'data-code': o.feedbackCode }, [h('strong', { text: o.label + ': ' + o.points + '/' + o.max + ' [' + o.feedbackCode + '] ' }),
          h('div', { text: 'Observed: ' + o.observed }), h('div', { text: 'Expected: ' + o.expected }), h('div', { text: o.feedback })]));
      }); results.appendChild(ul);
    }
    function renderHistory() {
      hist.textContent = ''; hist.appendChild(h('h3', { text: 'Attempt history' }));
      if (!sess.attempts.length) { hist.appendChild(h('p', { text: 'No scored attempts yet.' })); return; }
      var ol = h('ol', {}); sess.attempts.forEach(function (a) { ol.appendChild(h('li', { text: a.attemptId + ' (' + a.retryMode + ') rev ' + a.stateRevision + ': ' + (a.total === null ? 'unscorable' : a.total + '/100') + ' ' + a.status + ', rubric ' + a.rubricVersion })); }); hist.appendChild(ol);
    }
    function doScore() { var r = scoreSession(sess); persist(); renderResults(); renderHistory(); refreshLive(); }   // no state mutation, no audio, focus stays on the button
    function doSubmit() { var rec = makeReceipt(sess.lastResult); if (options.onResult) options.onResult(sess.lastResult, rec); setNotice('Receipt saved for revision ' + rec.stateRevision + '.'); }

    function winSection(k, title, body) { return h('section', { id: 'sl-win-' + k, 'aria-label': title }, [h('h3', { text: title + ' (' + WIN[k] + ')' })].concat(body)); }
    function renderWork() {
      var s = S(), u = s.ui; work.textContent = '';
      var tb = h('div', { role: 'toolbar', 'aria-label': 'Windows', 'aria-keyshortcuts': 'F5 F6 F7 F9' });
      Object.keys(WIN).forEach(function (k) { tb.appendChild(h('button', { type: 'button', id: 'sl-tog-' + k, 'aria-pressed': String(!!u.windows[k]), 'aria-keyshortcuts': WIN[k], text: WIN_LABEL[k] + ' (' + WIN[k] + ')', onclick: function () { u.windows[k] = !u.windows[k]; persist(); render(); } })); });
      var mg = h('div', { role: 'group', 'aria-label': 'Playback mode' });
      ['pattern', 'song'].forEach(function (m) { mg.appendChild(h('button', { type: 'button', id: 'sl-mode-' + m, 'aria-pressed': String(s.mode === m), text: m === 'song' ? 'Song mode' : 'Pattern mode', onclick: function () { edit(function (x) { setMode(x, m); }); } })); });
      work.appendChild(tb); work.appendChild(mg);
      if (u.windows.playlist) {
        var rows = s.clips.map(function (c) {
          var sel = h('select', { id: 'sl-clippat-' + c.id, 'aria-label': c.name + ' clip pattern', onchange: function (e) { var v = e.target.value; edit(function (x) { assignClipPattern(x, c.id, v); }); } });
          Object.keys(s.patterns).forEach(function (pid) { var o = h('option', { value: pid, text: pid + ' ' + s.patterns[pid].name }); if (pid === c.patternId) o.setAttribute('selected', ''); sel.appendChild(o); });
          var lane = h('select', { id: 'sl-lane-' + c.id, 'aria-label': c.name + ' lane', onchange: function (e) { var v = e.target.value; edit(function (x) { moveClip(x, c.id, v); }); } });
          [1, 2, 3].forEach(function (l) { var o = h('option', { value: String(l), text: 'Lane ' + l }); if (l === c.lane) o.setAttribute('selected', ''); lane.appendChild(o); });
          var n = clipsUsing(s, c.patternId).length;
          return h('li', {}, [h('strong', { text: c.name + ' (bar ' + c.bar + ')' }), h('span', { text: ' uses ' + c.patternId + ', shared by ' + n + ' clip' + (n === 1 ? '' : 's') + '. ' }), sel, lane,
            h('button', { type: 'button', id: 'sl-unique-' + c.id, disabled: n < 2, text: 'Make ' + c.name + ' unique', onclick: function () { edit(function (x) { var id = makeUnique(x, c.id); x.ui.pattern = id; }); } }),
            h('button', { type: 'button', id: 'sl-dup-' + c.id, text: 'Duplicate ' + c.patternId, onclick: function () { edit(function (x) { duplicatePattern(x, c.patternId); }); } })]);
        });
        work.appendChild(winSection('playlist', 'Playlist', [h('ul', {}, rows)]));
      }
      if (u.windows.channelRack) {
        var ps = h('select', { id: 'sl-edit-pattern', onchange: function (e) { u.pattern = e.target.value; persist(); render(); } });
        Object.keys(s.patterns).forEach(function (pid) { var o = h('option', { value: pid, text: pid + ' ' + s.patterns[pid].name }); if (pid === u.pattern) o.setAttribute('selected', ''); ps.appendChild(o); });
        var users = clipsUsing(s, u.pattern), body = [h('div', {}, [h('label', { for: 'sl-edit-pattern', text: 'Editing pattern ' }), ps]),
          h('p', { id: 'sl-scope-note', text: 'Edits to this pattern apply to ' + users.length + ' clip' + (users.length === 1 ? '' : 's') + ': ' + (users.map(function (c) { return c.name; }).join(', ') || 'none') + '.' })];
        f().channels.forEach(function (c) {
          var sel = h('select', { id: 'sl-route-' + c.name.replace(/\W/g, '_'), onchange: function (e) { var v = e.target.value; edit(function (x) { setPatternRoute(x, u.pattern, c.name, v === '' ? null : +v); }); } });
          sel.appendChild(h('option', { value: '', text: 'Unrouted' }));
          for (var i = 1; i <= f().insertCount; i++) { var o = h('option', { value: String(i), text: 'Insert ' + i + (s.inserts[i].name !== 'Insert ' + i ? ' (' + s.inserts[i].name + ')' : '') }); if (s.patterns[u.pattern].routes[c.name] === i) o.setAttribute('selected', ''); sel.appendChild(o); }
          if (s.patterns[u.pattern].routes[c.name] === null) sel.value = '';
          body.push(h('div', {}, [h('label', { for: sel.getAttribute('id'), text: c.name + ' output insert ' }), sel]));
        });
        work.appendChild(winSection('channelRack', 'Channel rack', body));
      }
      if (u.windows.pianoRoll) work.appendChild(winSection('pianoRoll', 'Piano roll', [h('p', { text: 'Pattern ' + u.pattern + ' holds a fixed bass line and chord notes. The notes are not part of this task; the question is which pattern a routing edit lands in.' })]));
      if (u.windows.mixer) {
        var cs = h('div', {}, [h('label', { for: 'sl-meter-clip', text: 'Meters show ' }), (function () {
          var sel = h('select', { id: 'sl-meter-clip', disabled: s.mode === 'pattern', onchange: function (e) { u.meterClip = e.target.value; persist(); render(); } });
          s.clips.forEach(function (c) { var o = h('option', { value: c.id, text: 'clip ' + c.name }); if (c.id === u.meterClip) o.setAttribute('selected', ''); sel.appendChild(o); }); return sel; })(),
          h('span', { text: s.mode === 'pattern' ? ' (Pattern mode: the pattern being edited)' : ' (Song mode)' })]);
        var mx = [cs, h('p', { id: 'sl-channels', 'aria-label': 'Channel levels' }), h('div', { id: 'sl-strips' })];
        work.appendChild(winSection('mixer', 'Mixer', mx));
        var strips = doc.getElementById ? null : null;
        var holder = mx[2];
        for (var k = 1; k <= f().insertCount; k++) holder.appendChild(strip(k, s.inserts[k]));
        holder.appendChild(strip('master', null));
      }
      refreshLive();
    }
    function strip(key, ins) {
      var s = S(), title = ins ? ins.name : 'Master', gain = ins ? ins.gainDb : s.master.gainDb;
      var st = h('div', { role: 'group', 'aria-label': (ins ? 'Insert ' + key : 'Master') + ' strip' });
      if (ins) st.appendChild(h('input', { type: 'text', id: 'sl-name-' + key, value: ins.name, maxlength: '24', 'aria-label': 'Insert ' + key + ' name', onchange: function (e) { var v = e.target.value; edit(function (x) { renameInsert(x, key, v); }); } }));
      else st.appendChild(h('strong', { text: 'Master' }));
      st.appendChild(h('input', { type: 'range', id: 'sl-fader-' + key, min: '-60', max: '6', step: '0.5', value: String(gain), 'aria-label': (ins ? 'Insert ' + key + ' ' + ins.name : 'Master') + ' fader in dB',
        oninput: function (e) { var v = +e.target.value; slide('f' + key, function () { setInsertGain(s, key, v); }); } }));
      st.appendChild(h('output', { id: 'sl-gain-' + key, text: ' ' + gain + ' dB ' }));
      st.appendChild(h('meter', { id: 'sl-meter-' + key, min: '-60', max: '6', value: '-60', 'aria-label': (ins ? 'Insert ' + key : 'Master') + ' meter' }));
      st.appendChild(h('span', { id: 'sl-peak-' + key, text: '' }));
      if (ins) {
        st.appendChild(h('button', { type: 'button', id: 'sl-mute-' + key, 'aria-pressed': String(ins.mute), text: 'Mute', 'aria-label': 'Mute insert ' + key, onclick: function () { edit(function (x) { toggleMute(x, key); }); } }));
        st.appendChild(h('button', { type: 'button', id: 'sl-solo-' + key, 'aria-pressed': String(ins.solo), text: 'Solo', 'aria-label': 'Solo insert ' + key, onclick: function () { edit(function (x) { toggleSolo(x, key); }); } }));
      }
      return st;
    }
    // Updates numeric meter text, stale badge and rail without rebuilding (keeps slider focus).
    var lastOver = false;
    function refreshLive() {
      var s = S(), sec; try { sec = meterSection(); } catch (e) { sec = null; }
      var g = function (id) { return doc.getElementById(id); }, set = function (id, t) { var n = g(id); if (n) n.textContent = t; };
      if (sec) {
        for (var k = 1; k <= f().insertCount; k++) { var d = sec.inserts[k]; set('sl-peak-' + k, ' peak ' + fmt(d)); var m = g('sl-meter-' + k); if (m) m.value = d === NEG ? -60 : clamp(d, -60, 6); set('sl-gain-' + k, ' ' + s.inserts[k].gainDb + ' dB '); }
        set('sl-peak-master', ' peak ' + fmt(sec.master)); set('sl-gain-master', ' ' + s.master.gainDb + ' dB '); var mm = g('sl-meter-master'); if (mm) mm.value = sec.master === NEG ? -60 : clamp(sec.master, -60, 6);
        var over = sec.master !== NEG && sec.master > 0;
        if (over !== lastOver) { lastOver = over; setNotice(over ? 'Warning: the Master is over its 0 dBFS limit, peak ' + fmt(sec.master) + '.' : 'The Master is back under its 0 dBFS limit.'); }
        set('sl-channels', f().channels.map(function (c) { var x = sec.channels[c.name]; return c.name + ' on ' + (x.insert ? 'insert ' + x.insert : 'no insert') + ': ' + fmt(x.level); }).join(' | '));
      } else set('sl-channels', 'Meters unavailable: the pattern or insert state could not be rendered.');
      var sb = g('sl-stale'); if (sb) sb.textContent = stale() ? 'STALE: edited after scoring (scored revision ' + sess.lastScoredRevision + ', now ' + s.revision + ')' : '';
      var sub = g('sl-submit'); if (sub) sub.disabled = !(sess.lastResult && sess.lastResult.status === 'passed' && !stale());
      var rl = results.querySelector('h3'); if (rl && sess.lastResult) { var base = sess.lastResult.status === 'unscorable' ? 'Result: unscorable (not a zero)' : 'Result: ' + sess.lastResult.total + '/100, ' + sess.lastResult.status; var t = base + (stale() ? ' (STALE)' : ''); if (rl.textContent !== t) rl.textContent = t; }
      renderRail();
    }
    function render() {
      var ae = doc.activeElement, fid = ae && ae.id && el.contains(ae) ? ae.id : null;
      renderBrief(); renderWork(); renderRail(); renderBar(); renderResults(); renderHistory(); noticeEl.textContent = notice;
      if (fid) { var n = doc.getElementById(fid); if (n && n.focus) n.focus(); }
    }
    function onKey(e) {
      var w = KEYMAP[e.key]; if (!w) return; var a = doc.activeElement; if (a && a !== doc.body && !el.contains(a)) return;
      e.preventDefault(); S().ui.windows[w] = !S().ui.windows[w]; persist(); render();
    }
    doc.addEventListener('keydown', onKey);
    render();
    return { get session() { return sess; }, destroy: function () { destroyed = true; doc.removeEventListener('keydown', onKey); }, render: render };
  }

  return { LAB_ID: LAB_ID, RUBRIC_VERSION: RUBRIC_VERSION, DRAFT_KEY: DRAFT_KEY, ARCHIVE_KEY: ARCHIVE_KEY, WEIGHTS: WEIGHTS, PASS_MARK: PASS_MARK,
    createFixture: createFixture, createState: createState, rubricFor: rubricFor, requiredState: requiredState, observe: observe, roleName: roleName,
    setPatternRoute: setPatternRoute, setInsertGain: setInsertGain, renameInsert: renameInsert, toggleMute: toggleMute, toggleSolo: toggleSolo, setMode: setMode, moveClip: moveClip,
    duplicatePattern: duplicatePattern, assignClipPattern: assignClipPattern, makeUnique: makeUnique, clipsUsing: clipsUsing,
    computeSection: computeSection, renderSong: renderSong, score: score, newSession: newSession, scoreSession: scoreSession, recordScore: recordScore, isStale: isStale, revise: revise, transfer: transfer, reset: reset,
    save: save, load: load, memStore: memStore, makeReceipt: makeReceipt, legacyReceiptCompatible: legacyReceiptCompatible, readReceipt: readReceipt, mount: mount };
});
