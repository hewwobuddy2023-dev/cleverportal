/* Test-only fake lab def ('fake'): set fader+trim so the channel lands in a target level window; do not mute. */
(function (root, factory) {
  var def = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = def;
  if (root.ScoreLabKit) root.ScoreLabKit.register(def);
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  function hash(s) { var h = 0x811c9dc5; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('00000000' + h.toString(16)).slice(-8); }
  var def = {
    id: 'fake', lessonId: '99', title: 'Score Lab: set the fake level', rubricVersion: 'fake-rubric-1.0', passMark: 80,
    weights: { level: 60, clean: 40 }, labels: { level: 'Land the level in the window', clean: 'Keep trim gentle and the channel audible' },
    evaluation: 'deterministic model of fader plus trim (not rendered audio, not human feedback)',
    task: function (f) { return 'Set fader plus trim so the channel sits between ' + f.window[0] + ' and ' + f.window[1] + ' dB, with trim no more than 6 dB, and leave it unmuted.'; },
    createFixture: function (seed) { seed = seed | 0; var c = -6 - seed * 3, f = { seed: seed, window: [c - 1, c + 1], tol: 1 }; f.hash = hash(JSON.stringify(f)); f.sig = 'fake:' + seed + ':' + f.hash; return f; },
    createState: function () { return { revision: 0, fader: 0, trim: 0, muted: false, broken: false }; },
    edit: function (s, a) {
      if (a.type === 'fader') { if (!isFinite(+a.value) || a.value === '' || a.value === null) throw new Error('fader needs a number'); s.fader = Math.max(-60, Math.min(6, +a.value)); }
      else if (a.type === 'trim') { if (!isFinite(+a.value)) throw new Error('trim needs a number'); s.trim = Math.max(-12, Math.min(12, +a.value)); }
      else if (a.type === 'mute') s.muted = !s.muted;
      else if (a.type === 'break') s.broken = !s.broken;
      else throw new Error('unknown action ' + a.type);
      s.revision++; return s;
    },
    score: function (s, o) {
      var f = o.fixture; if (s.broken) return { status: 'unscorable', reason: 'the fake renderer is broken.' };
      var lvl = s.fader + s.trim, inWin = lvl >= f.window[0] && lvl <= f.window[1], dist = lvl < f.window[0] ? f.window[0] - lvl : lvl - f.window[1];
      var lp = inWin ? 60 : Math.max(0, Math.round(60 - dist * 15)), dir = lvl < f.window[0] ? 'too quiet: raise it' : 'too loud: lower it';
      var cp = Math.abs(s.trim) <= 6 ? 40 : 10, crit = [];
      if (s.muted) crit.push({ code: 'CRIT_MUTED', feedback: 'The channel is muted.' });
      return { objectives: [
        { id: 'level', points: lp, observed: lvl.toFixed(1) + ' dB', expected: f.window[0] + '..' + f.window[1] + ' dB', feedbackCode: inWin ? 'LEVEL_OK' : 'LEVEL_OFF', feedback: inWin ? 'Level is inside the window.' : 'Level is ' + dir + ' by ' + dist.toFixed(1) + ' dB.' },
        { id: 'clean', points: cp, observed: 'trim ' + s.trim + ' dB', expected: '|trim| <= 6 dB', feedbackCode: cp === 40 ? 'CLEAN_OK' : 'TRIM_HARSH', feedback: cp === 40 ? 'Trim is gentle.' : 'Trim is too aggressive; use the fader for most of the change.' }], criticalFailures: crit };
    },
    controls: function (el, s, ctx) {
      var h = ctx.h, f = ctx.fixture;
      function num(id, label, val, type) { return h('div', {}, [h('label', { for: id, text: label }), h('input', { id: id, type: 'number', step: '1', value: String(val), onchange: function (e) { ctx.dispatch({ type: type, value: e.target.value }); } })]); }
      el.appendChild(num('fk-fader', 'Fader (dB)', s.fader, 'fader')); el.appendChild(num('fk-trim', 'Trim (dB)', s.trim, 'trim'));
      el.appendChild(h('button', { type: 'button', id: 'fk-mute', 'aria-pressed': String(s.muted), text: 'Mute', onclick: function () { ctx.dispatch({ type: 'mute' }); } }));
      el.appendChild(h('button', { type: 'button', id: 'fk-break', 'aria-pressed': String(s.broken), text: 'Break renderer', onclick: function () { ctx.dispatch({ type: 'break' }); } }));
      el.appendChild(h('p', { id: 'fk-target', text: 'Target window ' + f.window[0] + '..' + f.window[1] + ' dB (very long unbroken text to exercise wrapping: ' + 'x'.repeat(60) + ')' }));
    }
  };
  return def;
});
