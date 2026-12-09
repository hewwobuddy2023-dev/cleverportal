/* Navigation lab: windows, channel rack, mixer routing. Original, dependency-free; browser + Node. */
(function (root) {
  'use strict';
  var SRC = { Bass: -4, Keys: -10, Pad: -12 };          // fixed source peak levels, dBFS
  var WIN = { playlist: 'F5', channelRack: 'F6', pianoRoll: 'F7', mixer: 'F9' };
  var WIN_LABEL = { playlist: 'Playlist', channelRack: 'Channel rack', pianoRoll: 'Piano roll', mixer: 'Mixer' };
  var KEYS = { F5: 'playlist', F6: 'channelRack', F7: 'pianoRoll', F9: 'mixer' };
  var MONITOR_DB = -18, NEG = -Infinity;
  var P2D = function (p) { return p > 0 ? 10 * Math.log10(p) : NEG; };
  var D2P = function (d) { return d === NEG ? 0 : Math.pow(10, d / 10); };
  var D2G = function (d) { return d === NEG ? 0 : Math.pow(10, d / 20); };
  var clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); };
  var round1 = function (x) { return x === NEG ? x : Math.round(x * 10) / 10; };

  function createSession() {
    var w = {}; Object.keys(WIN).forEach(function (k) { w[k] = { open: k === 'playlist', seen: k === 'playlist' }; });
    var ins = {}; for (var i = 1; i <= 4; i++) ins[i] = { name: 'Insert ' + i, gainDb: 0, mute: false, solo: false };
    return {
      windows: w,
      channels: [{ name: 'Bass', insert: null }, { name: 'Keys', insert: 1 }, { name: 'Pad', insert: 1 }],
      inserts: ins, master: { gainDb: 0 }, mode: 'pattern'
    };
  }
  function ch(s, n) { return s.channels.filter(function (c) { return c.name === n; })[0]; }
  function openWindow(s, name) { if (!s.windows[name]) throw new Error('unknown window ' + name); s.windows[name].open = true; s.windows[name].seen = true; return s; }
  function assignInsert(s, channel, insert) {
    var c = ch(s, channel); if (!c) throw new Error('unknown channel');
    if (insert !== null && !(insert >= 1 && insert <= 4)) throw new Error('bad insert'); c.insert = insert === null ? null : +insert; return s;
  }
  function setGain(s, insert, db) {
    db = clamp(+db, -60, 6);
    if (insert === 'master') s.master.gainDb = db; else s.inserts[insert].gainDb = db; return s;
  }
  function renameInsert(s, insert, name) { s.inserts[insert].name = String(name).slice(0, 24); return s; }
  function toggleMute(s, insert) { s.inserts[insert].mute = !s.inserts[insert].mute; return s; }
  function toggleSolo(s, insert) { s.inserts[insert].solo = !s.inserts[insert].solo; return s; }
  function setMode(s, m) { if (m !== 'pattern' && m !== 'song') throw new Error('bad mode'); s.mode = m; return s; }

  // Routed signal levels in dBFS. Channels sharing an insert sum in power; mute/solo respected; master sums inserts.
  function compute(s) {
    var anySolo = Object.keys(s.inserts).some(function (k) { return s.inserts[k].solo; });
    var audible = function (k) { var x = s.inserts[k]; return !x.mute && (!anySolo || x.solo); };
    var channels = {}, insP = { 1: 0, 2: 0, 3: 0, 4: 0 }, mg = s.master.gainDb;
    s.channels.forEach(function (c) {
      var lvl = NEG;
      if (c.insert !== null && audible(c.insert)) lvl = SRC[c.name] + s.inserts[c.insert].gainDb;
      channels[c.name] = { insert: c.insert, level: lvl, atMaster: lvl === NEG ? NEG : lvl + mg };
      if (c.insert !== null) insP[c.insert] += D2P(lvl);
    });
    var inserts = {}, mp = 0;
    for (var k = 1; k <= 4; k++) { inserts[k] = P2D(insP[k]); mp += insP[k]; }
    return { channels: channels, inserts: inserts, master: P2D(mp) === NEG ? NEG : P2D(mp) + mg };
  }

  function grade(s) {
    var c = compute(s), b = ch(s, 'Bass'), k = ch(s, 'Keys'), p = ch(s, 'Pad');
    var bi = b.insert, def = createSession(), lv = c.channels.Bass.level;
    var shared = bi !== null && s.channels.some(function (x) { return x !== b && x.insert === bi; });
    var named = bi !== null && /\S/.test(s.inserts[bi].name) && s.inserts[bi].name.trim().toLowerCase() !== ('insert ' + bi);
    var noHack = Object.keys(s.inserts).every(function (i) { return !s.inserts[i].mute && !s.inserts[i].solo; });
    var d0 = compute(def).channels;
    var untouched = k.insert === 1 && p.insert === 1 && s.inserts[1].gainDb === 0 &&
      c.channels.Keys.level === d0.Keys.level && c.channels.Pad.level === d0.Pad.level;
    var inRange = lv !== NEG && lv >= -14 && lv <= -8;
    var checks = [
      { name: 'Outcome: Bass is audible in the Mixer meters', ok: lv !== NEG },
      { name: 'Outcome: Bass is routed to its own insert (not shared)', ok: bi !== null && !shared },
      { name: 'Outcome: Bass peak is between -14 and -8 dBFS', ok: inRange },
      { name: 'Outcome: Song mode is selected', ok: s.mode === 'song' },
      { name: 'Technique: routed insert is named', ok: named },
      { name: 'Technique: Keys and Pad routing and levels unchanged', ok: untouched },
      { name: 'Technique: no mute/solo used to hide the bass', ok: noHack },
      { name: 'Technique: level set on the insert, master fader left at 0 dB', ok: s.master.gainDb === 0 },
      { name: 'Technique: Channel rack opened to route', ok: !!s.windows.channelRack.seen },
      { name: 'Technique: Mixer opened to set level', ok: !!s.windows.mixer.seen }
    ];
    var score = checks.filter(function (x) { return x.ok; }).length;
    return { passed: score === checks.length, score: score, total: checks.length, checks: checks };
  }
  function makeReceipt(s, now) {
    var g = grade(s);
    return { schema: 2, id: 'nav', at: now || new Date().toISOString(), passed: g.passed, score: g.score, total: g.total,
      checks: g.checks, state: JSON.parse(JSON.stringify(s)) };
  }

  function fmt(d) { return d === NEG ? '-inf' : (round1(d)).toFixed(1); }

  function mount(el, onReceipt) {
    var s = createSession(), doc = el.ownerDocument || document, audio = null, voices = null;
    function h(tag, attrs, kids) {
      var n = doc.createElement(tag);
      Object.keys(attrs || {}).forEach(function (a) {
        if (a === 'text') n.textContent = attrs[a]; else if (a.slice(0, 2) === 'on') n.addEventListener(a.slice(2), attrs[a]); else n.setAttribute(a, attrs[a]);
      });
      (kids || []).forEach(function (x) { n.appendChild(x); }); return n;
    }
    // Single stop point (A4.2): stops oscillators, releases the monitor bus, suspends the context, unregisters from PilotAudio.
    var unregisterAudio = null;
    function stopAudio() {
      if (voices) { voices.forEach(function (o) { try { o.stop(); } catch (e) {} }); voices = null; }
      if (audio && audio.__mon) { try { audio.__mon.disconnect(); } catch (e) {} audio.__mon = null; }
      if (audio) { audio.__play = false; if (audio.suspend && audio.state !== 'closed') { var p = audio.suspend(); if (p && p.catch) p.catch(function () {}); } }
      if (unregisterAudio) { var u = unregisterAudio; unregisterAudio = null; u(); }
    }
    function startAudio() {
      var AC = root.AudioContext || root.webkitAudioContext; if (!AC) return;
      stopAudio(); audio = audio || new AC(); if (audio.resume) audio.resume();
      var mon = audio.createGain(); mon.gain.value = D2G(MONITOR_DB); mon.connect(audio.destination);   // monitor limited to -18 dB
      audio.__mon = mon;
      var lifecycle = root.PilotAudio; if (lifecycle) unregisterAudio = lifecycle.register({ id: 'pilot-nav-lab', stop: stopAudio });
      var types = { Bass: ['sawtooth', 55], Keys: ['sine', 261.6], Pad: ['sine', 329.6] }; voices = []; audio.__gains = {};
      Object.keys(types).forEach(function (n) {
        var o = audio.createOscillator(), g = audio.createGain(); o.type = types[n][0]; o.frequency.value = types[n][1];
        g.gain.value = D2G(compute(s).channels[n].atMaster); o.connect(g); g.connect(mon); o.start(); voices.push(o); audio.__gains[n] = g;
      }); audio.__play = true;
    }
    function liveAudio() { if (audio && audio.__play) { var c = compute(s).channels; Object.keys(audio.__gains).forEach(function (n) { audio.__gains[n].gain.value = D2G(c[n].atMaster); }); } }

    function render() {
      var c = compute(s), kids = [];
      // window toolbar
      var tb = h('div', { role: 'toolbar', 'aria-label': 'Windows', 'aria-keyshortcuts': 'F5 F6 F7 F9' });
      Object.keys(WIN).forEach(function (k) {
        tb.appendChild(h('button', { type: 'button', 'aria-pressed': String(s.windows[k].open), 'aria-keyshortcuts': WIN[k],
          onclick: function () { s.windows[k].open = !s.windows[k].open; if (s.windows[k].open) s.windows[k].seen = true; render(); },
          text: WIN_LABEL[k] + ' (' + WIN[k] + ')' }));
      });
      kids.push(tb);
      // transport
      var tr = h('div', { role: 'group', 'aria-label': 'Transport mode' });
      ['pattern', 'song'].forEach(function (m) {
        tr.appendChild(h('button', { type: 'button', 'aria-pressed': String(s.mode === m), onclick: function () { setMode(s, m); render(); }, text: m === 'song' ? 'Song' : 'Pattern' }));
      });
      var pb = h('button', { type: 'button', onclick: function () { if (audio && audio.__play) { stopAudio(); } else startAudio(); render(); }, text: audio && audio.__play ? 'Stop audio' : 'Play audio (monitor -18 dB)' });
      tr.appendChild(pb); kids.push(tr);
      kids.push(h('p', { class: 'nav-audio-note', text: 'Audio here is synthetic diagnostic test tones (fixed sawtooth and sine oscillators) for checking routing and meters. It is not a musical example.' }));
      // channel rack
      if (s.windows.channelRack.open) {
        var rack = h('section', { 'aria-label': 'Channel rack' }, [h('h3', { text: 'Channel rack' })]);
        s.channels.forEach(function (x) {
          var sel = h('select', { id: 'nav-ins-' + x.name, onchange: function (e) { assignInsert(s, x.name, e.target.value === '' ? null : +e.target.value); render(); liveAudio(); } });
          sel.appendChild(h('option', { value: '', text: 'Unrouted' }));
          for (var i = 1; i <= 4; i++) { var o = h('option', { value: String(i), text: 'Insert ' + i + (s.inserts[i].name !== 'Insert ' + i ? ' (' + s.inserts[i].name + ')' : '') }); if (x.insert === i) o.setAttribute('selected', ''); sel.appendChild(o); }
          if (x.insert === null) sel.value = '';
          rack.appendChild(h('div', {}, [h('label', { for: 'nav-ins-' + x.name, text: x.name + ' output insert ' }), sel]));
        });
        kids.push(rack);
      }
      // mixer
      if (s.windows.mixer.open) {
        var mx = h('section', { 'aria-label': 'Mixer' }, [h('h3', { text: 'Mixer' })]);
        var strip = function (key, title, db, meter, ins) {
          var st = h('div', { role: 'group', 'aria-label': title + ' strip' });
          if (ins) st.appendChild(h('input', { type: 'text', value: ins.name, 'aria-label': title + ' name', maxlength: '24',
            onchange: function (e) { renameInsert(s, key, e.target.value); render(); } }));
          else st.appendChild(h('strong', { text: title }));
          st.appendChild(h('input', { type: 'range', min: '-60', max: '6', step: '0.5', value: String(db), 'aria-label': title + ' fader (dB)',
            oninput: function (e) { setGain(s, key, +e.target.value); liveAudio(); var m = doc.getElementById('nav-m-' + key); updateMeters(); } }));
          st.appendChild(h('output', { id: 'nav-g-' + key, text: ' ' + db + ' dB' }));
          st.appendChild(h('meter', { id: 'nav-mt-' + key, min: '-60', max: '6', value: String(meter === NEG ? -60 : clamp(meter, -60, 6)), 'aria-label': title + ' meter' }));
          st.appendChild(h('span', { id: 'nav-m-' + key, 'aria-live': 'off', text: ' peak ' + fmt(meter) + ' dBFS' }));
          if (ins) {
            st.appendChild(h('button', { type: 'button', 'aria-pressed': String(ins.mute), onclick: function () { toggleMute(s, key); render(); liveAudio(); }, text: 'Mute' }));
            st.appendChild(h('button', { type: 'button', 'aria-pressed': String(ins.solo), onclick: function () { toggleSolo(s, key); render(); liveAudio(); }, text: 'Solo' }));
          }
          return st;
        };
        for (var k = 1; k <= 4; k++) mx.appendChild(strip(k, s.inserts[k].name, s.inserts[k].gainDb, c.inserts[k], s.inserts[k]));
        mx.appendChild(strip('master', 'Master', s.master.gainDb, c.master, null));
        kids.push(mx);
      }
      if (s.windows.playlist.open) kids.push(h('section', { 'aria-label': 'Playlist' }, [h('h3', { text: 'Playlist' }), h('p', { text: 'Mode: ' + (s.mode === 'song' ? 'Song' : 'Pattern') })]));
      if (s.windows.pianoRoll.open) kids.push(h('section', { 'aria-label': 'Piano roll' }, [h('h3', { text: 'Piano roll' }), h('p', { text: 'Not needed for this task.' })]));
      kids.push(h('p', { role: 'status', id: 'nav-status', text: 'Bass is ' + (c.channels.Bass.level === NEG ? 'silent' : fmt(c.channels.Bass.level) + ' dBFS') + ' in the meters.' }));
      kids.push(h('button', { type: 'button', id: 'nav-submit', onclick: function () { var r = makeReceipt(s); stopAudio(); if (onReceipt) onReceipt(r); render(); }, text: 'Submit' }));
      var task = h('p', { text: 'Task: Bass is silent in the Mixer meters and is sharing nothing; route Bass to its own insert, name it, set bass peak between -14 and -8 dBFS without changing Keys or Pad levels, and be in Song mode.' });
      el.textContent = ''; el.appendChild(task); kids.forEach(function (n) { el.appendChild(n); });
    }
    function updateMeters() {
      var c = compute(s), set = function (key, db, g) {
        var m = doc.getElementById('nav-m-' + key), mt = doc.getElementById('nav-mt-' + key), o = doc.getElementById('nav-g-' + key);
        if (m) m.textContent = ' peak ' + fmt(db) + ' dBFS'; if (mt) mt.value = db === NEG ? -60 : clamp(db, -60, 6); if (o) o.textContent = ' ' + g + ' dB';
      };
      for (var i = 1; i <= 4; i++) set(i, c.inserts[i], s.inserts[i].gainDb); set('master', c.master, s.master.gainDb);
      var st = doc.getElementById('nav-status'); if (st) st.textContent = 'Bass is ' + (c.channels.Bass.level === NEG ? 'silent' : fmt(c.channels.Bass.level) + ' dBFS') + ' in the meters.';
    }
    el.addEventListener('keydown', function (e) {
      var w = KEYS[e.key]; if (!w) return; e.preventDefault(); s.windows[w].open = !s.windows[w].open; if (s.windows[w].open) s.windows[w].seen = true; render();
    });
    render();
    return { state: s, destroy: stopAudio };
  }

  var NavLab = { SRC: SRC, createSession: createSession, openWindow: openWindow, assignInsert: assignInsert, setGain: setGain, renameInsert: renameInsert,
    toggleMute: toggleMute, toggleSolo: toggleSolo, setMode: setMode, compute: compute, grade: grade, makeReceipt: makeReceipt, mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = NavLab; else root.NavLab = NavLab;
})(typeof window !== 'undefined' ? window : globalThis);
