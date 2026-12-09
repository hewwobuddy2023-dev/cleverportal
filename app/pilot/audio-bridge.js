'use strict';
/* PilotAudio: lifecycle bridge for the pilot's own playback (music.js, nav-lab.js) on top of AcademyAudio (app/audio/audio.js).
 * Lifecycle only: this controller never constructs an AudioContext (no gesture() call) and plays nothing (play() needs
 * synthetic-diagnostic assets; user music files are metadata-only for AcademyAudio). Players register here and are stopped
 * by stopAll() on pagehide, blur, hashchange, popstate, or visibilitychange while hidden (AcademyAudio.bindLifecycle). */
(function (root) {
  var A = root.AcademyAudio || null;
  if (!A && typeof require === 'function') { try { A = require('../audio/audio.js'); } catch (e) { A = null; } }
  var ctl = A ? A.create({ AudioContext: null, manifest: [] }) : null;
  var bridge = {
    available: !!ctl,
    register: function (player) { return ctl ? ctl.register(player) : function () {}; },
    stopAll: function (reason) { return ctl ? ctl.stopAll(reason) : { stopped: 0, suspended: false, reason: reason || 'manual' }; },
    status: function () { return ctl ? ctl.status() : null; },
    controller: ctl
  };
  if (ctl && typeof root.addEventListener === 'function') bridge.unbind = ctl.bindLifecycle(root, root.document || null);
  if (typeof module === 'object' && module.exports) module.exports = bridge;
  else root.PilotAudio = bridge;
})(typeof window !== 'undefined' ? window : globalThis);
