'use strict';
/*
 * AcademyAudio (A4.1-A4.4): single owner of the audio lifecycle. Dependency-free UMD.
 *
 * API
 *   AcademyAudio.validateManifest(entries) -> { ok, errors[], entries[] }
 *     Each entry: { id, kind: 'synthetic-diagnostic' | 'user-owned', label, license, loudnessCeilingDb }
 *     loudnessCeilingDb: finite number in [-60, -1] (peak dBFS ceiling). Synthetic labels must say
 *     synthetic/diagnostic and must not claim to be authentic. user-owned entries carry metadata only
 *     (no src/url/data/bytes fields) and are never played by this module.
 *   AcademyAudio.gainCeiling(entry) -> linear gain cap = min(GAIN_MAX, 10^(loudnessCeilingDb/20))
 *   AcademyAudio.clampGain(entry, requested) -> number in [0, gainCeiling(entry)]
 *   AcademyAudio.create({ AudioContext, manifest, now? }) -> controller (throws TypeError on bad manifest)
 *     AudioContext: constructor, or null when the platform has no Web Audio.
 *     manifest: array validated by validateManifest.
 *   controller.gesture(event) -> { ok, created?, reason? }
 *     The ONLY place an AudioContext is constructed. Requires a trusted (event.isTrusted === true)
 *     click/pointerup/keydown/touchend event. Reuses and resumes an existing context.
 *   controller.play(assetId, { freq?, gain? }) -> { ok, player?, reason? }
 *     Synthetic-diagnostic assets only, after gesture(). Reasons: unknown-asset, not-playable,
 *     no-gesture, context-closed.
 *   controller.register(player) -> unregister()   player = { id?, stop() }
 *   controller.stopAll(reason?) -> { stopped, suspended }
 *     Stops every registered player and suspends the context. Idempotent. Context is kept for resume.
 *   controller.bindLifecycle(win, doc) -> unbind()
 *     stopAll on pagehide, blur, hashchange, popstate, and visibilitychange while hidden.
 *   controller.status() -> { hasContext, state, players, contextsCreated, disposed }
 *   controller.liveNodes() -> number of started, not yet stopped oscillators (leak check)
 *   controller.dispose() -> stopAll, close the context, unbind lifecycle. Further gesture() fails.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AcademyAudio = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var KINDS = ['synthetic-diagnostic', 'user-owned'];
  var GESTURES = ['click', 'pointerup', 'keydown', 'touchend'];
  var LIFECYCLE_EVENTS = ['pagehide', 'blur', 'hashchange', 'popstate'];
  var GAIN_MAX = 0.5; // hard linear ceiling for any player (about -6 dBFS)
  var LOUD_MIN = -60, LOUD_MAX = -1;
  var ID_RE = /^[a-z0-9][a-z0-9-]{1,62}$/;
  var FORBIDDEN_USER_FIELDS = ['src', 'url', 'data', 'bytes', 'blob'];
  var FREQ_MIN = 20, FREQ_MAX = 2000;

  function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }

  function validateManifest(entries) {
    var errors = [], seen = {}, out = [];
    if (!Array.isArray(entries)) return { ok: false, errors: ['manifest must be an array'], entries: [] };
    entries.forEach(function (e, i) {
      var at = 'entry ' + i;
      if (!isObj(e)) { errors.push(at + ': not an object'); return; }
      if (typeof e.id !== 'string' || !ID_RE.test(e.id)) { errors.push(at + ': bad id'); return; }
      at = 'entry ' + e.id;
      if (seen[e.id]) errors.push(at + ': duplicate id');
      seen[e.id] = true;
      if (KINDS.indexOf(e.kind) < 0) errors.push(at + ': kind must be one of ' + KINDS.join(', '));
      if (typeof e.license !== 'string' || !e.license.trim() || e.license.length > 200) errors.push(at + ': license required');
      if (typeof e.label !== 'string' || !e.label.trim() || e.label.length > 200) errors.push(at + ': label required');
      if (typeof e.loudnessCeilingDb !== 'number' || !isFinite(e.loudnessCeilingDb) ||
          e.loudnessCeilingDb < LOUD_MIN || e.loudnessCeilingDb > LOUD_MAX) {
        errors.push(at + ': loudnessCeilingDb must be a number in [' + LOUD_MIN + ', ' + LOUD_MAX + ']');
      }
      if (e.kind === 'synthetic-diagnostic') {
        if (!/synthetic|diagnostic/i.test(e.label)) errors.push(at + ': synthetic label must say synthetic or diagnostic');
        if (/authentic|\breal\b/i.test(e.label)) errors.push(at + ': synthetic label must not claim authenticity');
      }
      if (e.kind === 'user-owned') {
        FORBIDDEN_USER_FIELDS.forEach(function (f) {
          if (Object.prototype.hasOwnProperty.call(e, f)) errors.push(at + ': user-owned entries are metadata only (' + f + ')');
        });
      }
      out.push({ id: e.id, kind: e.kind, label: e.label, license: e.license, loudnessCeilingDb: e.loudnessCeilingDb });
    });
    return { ok: errors.length === 0, errors: errors, entries: errors.length ? [] : out };
  }

  function dbToLinear(db) { return Math.pow(10, db / 20); }

  function gainCeiling(entry) { return Math.min(GAIN_MAX, dbToLinear(entry.loudnessCeilingDb)); }

  function clampGain(entry, requested) {
    var cap = gainCeiling(entry);
    if (requested === undefined || requested === null) return cap;
    var g = Number(requested);
    if (!isFinite(g) || g < 0) return 0;
    return Math.min(g, cap);
  }

  function create(opts) {
    opts = opts || {};
    var manifest = validateManifest(opts.manifest || []);
    if (!manifest.ok) throw new TypeError('invalid audio manifest: ' + manifest.errors.join('; '));
    var byId = {};
    manifest.entries.forEach(function (e) { byId[e.id] = e; });
    var AC = opts.AudioContext || null;
    var ctx = null, contextsCreated = 0, disposed = false;
    var players = [], nodes = 0; // players: [{ player, token }]
    var unbinders = [];

    function resumeCtx() {
      if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        var p = ctx.resume(); if (p && p.catch) p.catch(function () {});
      }
    }

    function gesture(evt) {
      if (disposed) return { ok: false, reason: 'disposed' };
      if (!isObj(evt) || evt.isTrusted !== true || GESTURES.indexOf(evt.type) < 0) {
        return { ok: false, reason: 'no-user-gesture' };
      }
      if (ctx) { resumeCtx(); return { ok: true, created: false, state: ctx.state }; }
      if (typeof AC !== 'function') return { ok: false, reason: 'no-audio-api' };
      ctx = new AC();
      contextsCreated++;
      return { ok: true, created: true, state: ctx.state };
    }

    function register(player) {
      var rec = { player: player };
      players.push(rec);
      return function unregister() {
        var i = players.indexOf(rec);
        if (i >= 0) players.splice(i, 1);
      };
    }

    function play(assetId, o) {
      o = o || {};
      if (disposed) return { ok: false, reason: 'disposed' };
      var e = byId[assetId];
      if (!e) return { ok: false, reason: 'unknown-asset' };
      if (e.kind !== 'synthetic-diagnostic') return { ok: false, reason: 'not-playable' };
      if (!ctx) return { ok: false, reason: 'no-gesture' };
      if (ctx.state === 'closed') return { ok: false, reason: 'context-closed' };
      var freq = Number(o.freq);
      if (!isFinite(freq)) freq = 110;
      freq = Math.max(FREQ_MIN, Math.min(FREQ_MAX, freq));
      var osc = ctx.createOscillator(), g = ctx.createGain();
      g.gain.value = clampGain(e, o.gain);
      osc.frequency.value = freq;
      osc.connect(g); g.connect(ctx.destination);
      nodes++;
      var stopped = false;
      var player = {
        id: assetId,
        stop: function () {
          if (stopped) return;
          stopped = true; nodes--;
          try { osc.stop(); } catch (err) {}
          try { osc.disconnect(); g.disconnect(); } catch (err) {}
          unregister();
        }
      };
      var unregister = register(player);
      try { osc.start(); } catch (err) { player.stop(); return { ok: false, reason: 'start-failed' }; }
      return { ok: true, player: player };
    }

    function stopAll(reason) {
      var list = players.slice(), stoppedCount = 0;
      players = [];
      list.forEach(function (rec) {
        try { rec.player.stop(); stoppedCount++; } catch (err) {}
      });
      var suspended = false;
      if (ctx && ctx.state !== 'closed' && typeof ctx.suspend === 'function') {
        var p = ctx.suspend(); if (p && p.catch) p.catch(function () {});
        suspended = true;
      }
      return { stopped: stoppedCount, suspended: suspended, reason: reason || 'manual' };
    }

    function bindLifecycle(win, doc) {
      if (!win || typeof win.addEventListener !== 'function') return function () {};
      var fn = function (ev) { stopAll(ev && ev.type); };
      var vis = function () { if (doc && doc.visibilityState === 'hidden') stopAll('visibilitychange'); };
      LIFECYCLE_EVENTS.forEach(function (n) { win.addEventListener(n, fn); });
      if (doc && typeof doc.addEventListener === 'function') doc.addEventListener('visibilitychange', vis);
      var unbind = function () {
        LIFECYCLE_EVENTS.forEach(function (n) { win.removeEventListener && win.removeEventListener(n, fn); });
        if (doc && doc.removeEventListener) doc.removeEventListener('visibilitychange', vis);
      };
      unbinders.push(unbind);
      return unbind;
    }

    function status() {
      return { hasContext: !!ctx, state: ctx ? ctx.state : (disposed ? 'closed' : 'none'), players: players.length,
        contextsCreated: contextsCreated, disposed: disposed };
    }

    function dispose() {
      stopAll('dispose');
      if (ctx && typeof ctx.close === 'function') {
        var p = ctx.close(); if (p && p.catch) p.catch(function () {});
      }
      ctx = null; disposed = true;
      unbinders.splice(0).forEach(function (u) { u(); });
    }

    return {
      gesture: gesture, play: play, register: register, stopAll: stopAll,
      bindLifecycle: bindLifecycle, status: status, dispose: dispose,
      liveNodes: function () { return nodes; },
      manifest: manifest.entries.slice()
    };
  }

  return {
    validateManifest: validateManifest,
    gainCeiling: gainCeiling,
    clampGain: clampGain,
    create: create,
    GAIN_MAX: GAIN_MAX,
    GESTURES: GESTURES.slice()
  };
});
