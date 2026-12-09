/* MusicLibrary: local-only mini player. Files stay in the browser (IndexedDB). UMD, no dependencies. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root);
  else root.MusicLibrary = factory(root);
})(typeof window !== 'undefined' ? window : this, function (win) {
  'use strict';
  var DB = 'producer-academy-music', STORE = 'tracks';
  var CSS = '.ml-bar{position:fixed;left:0;right:0;bottom:0;z-index:9999;background:#1b1e22;color:#e8eaed;font:13px/1.3 system-ui,sans-serif;border-top:1px solid #2f343a}' +
    '.ml-row{display:flex;align-items:center;gap:6px;min-height:56px;padding:4px 8px;flex-wrap:nowrap}' +
    '.ml-bar button,.ml-bar .ml-btn{background:#2a2f35;color:#e8eaed;border:1px solid #3a4047;border-radius:6px;min-width:34px;height:34px;padding:0 8px;font:inherit;cursor:pointer;flex:none}' +
    '.ml-bar button:hover,.ml-bar .ml-btn:hover{background:#363c44}.ml-bar button[aria-pressed=true]{background:#0e5c4a;border-color:#0e5c4a}' +
    '.ml-bar button:focus-visible,.ml-bar input:focus-visible,.ml-bar .ml-btn:focus-within{outline:3px solid #6aa8ff;outline-offset:1px}' +
    '.ml-title{flex:1 1 90px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.ml-seek{flex:2 1 80px;min-width:50px}.ml-vol{flex:0 1 70px;width:70px;min-width:40px}.ml-time{color:#9aa0a6;flex:none;font-size:11px}' +
    '.ml-file{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden}.ml-btn{display:inline-flex;align-items:center;position:relative}' +
    '.ml-note{padding:2px 10px;color:#ffcf7a;font-size:12px}.ml-note:empty{display:none}' +
    '.ml-panel{max-height:40vh;overflow:auto;border-top:1px solid #2f343a;padding:4px 8px}.ml-panel[hidden]{display:none}' +
    '.ml-list{list-style:none;margin:0;padding:0}.ml-item{display:flex;align-items:center;gap:6px;padding:2px 0}' +
    '.ml-item .ml-pick{flex:1;min-width:0;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.ml-item[aria-current=true] .ml-pick{border-color:#0e5c4a;background:#12382f}.ml-empty{color:#9aa0a6;padding:6px 0}' +
    '@media(max-width:480px){.ml-row{gap:4px;padding:4px}.ml-vol,.ml-time{display:none}.ml-bar button,.ml-bar .ml-btn{min-width:32px;padding:0 5px}}';

  var inst = null;

  function rng(seed) { // mulberry32
    var a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function fisherYates(arr, rand) {
    for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1)), t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
    return arr;
  }
  function fmt(s) { if (!isFinite(s)) return '0:00'; s = Math.floor(s); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function el(tag, cls, attrs, text) {
    var e = document.createElement(tag); if (cls) e.className = cls;
    for (var k in (attrs || {})) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text; return e;
  }
  function openDB() {
    return new Promise(function (res, rej) {
      if (!win.indexedDB) return rej(new Error('IndexedDB unavailable'));
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true }); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function tx(db, mode, fn) {
    return new Promise(function (res, rej) {
      var t = db.transaction(STORE, mode), out;
      t.oncomplete = function () { res(out); };
      t.onabort = t.onerror = function () { rej(t.error || new Error('Transaction failed')); };
      out = fn(t.objectStore(STORE));
    }).then(function (v) { return v && v.result !== undefined ? v.result : v; });
  }

  function Player(container, opts) {
    var self = this; opts = opts || {};
    this.tracks = [];            // {id,name,size,type,blob}
    this.cur = -1;               // id of current track or -1
    this.shuffle = true;
    this.order = []; this.pos = -1; this.played = [];
    this.seed = opts.seed != null ? opts.seed : (Date.now() ^ (Math.random() * 4294967296));
    this.rand = rng(this.seed);
    this.url = null; this.ducked = false; this.fails = 0; this.root = container;
    this.audio = new Audio(); this.audio.preload = 'metadata'; this.audio.volume = 0.5; this.audio.className = 'ml-audio';
    // A4.2: register with the shared lifecycle owner (app/pilot/audio-bridge.js) so navigation/pagehide/visibility stop playback.
    // Playback of user-owned files stays on HTMLAudio: AcademyAudio never plays user-owned entries.
    var lifecycle = win && win.PilotAudio;
    this.unregister = lifecycle ? lifecycle.register({ id: 'pilot-music', stop: function () { self.ducked = false; self.audio.pause(); } }) : function () {};
    this.dbp = openDB().catch(function (e) { self.note('Storage unavailable: ' + e.message + ' (library will not persist).'); return null; });
    this.build(); this.bind();
    this.dbp.then(function (db) {
      if (!db) return;
      return tx(db, 'readonly', function (s) { return s.getAll(); }).then(function (rows) {
        self.tracks = rows.sort(function (a, b) { return a.id - b.id; }); self.rebuildOrder(); self.renderList();
        self.setTitle(); self.ready = true;
      });
    }).catch(function (e) { self.note('Could not restore library: ' + e.message); });
  }
  var P = Player.prototype;

  P.build = function () {
    var h = this, bar = this.bar = el('div', 'ml-bar', { role: 'region', 'aria-label': 'Music player' });
    if (!document.getElementById('ml-style')) { var st = el('style', '', { id: 'ml-style' }); st.textContent = CSS; document.head.appendChild(st); }
    var row = el('div', 'ml-row');
    function btn(cls, label, txt) { var b = el('button', cls, { type: 'button', 'aria-label': label, title: label }, txt); row.appendChild(b); return b; }
    this.bPrev = btn('ml-prev', 'Previous track', '⏮');
    this.bPlay = btn('ml-play', 'Play', '▶');
    this.bNext = btn('ml-next', 'Next track', '⏭');
    this.bShuf = btn('ml-shuffle', 'Shuffle', '⇄'); this.bShuf.setAttribute('aria-pressed', 'true');
    this.title = el('div', 'ml-title', { 'aria-live': 'polite' }, 'No music loaded'); row.appendChild(this.title);
    this.time = el('span', 'ml-time', {}, '0:00'); row.appendChild(this.time);
    this.seek = el('input', 'ml-seek', { type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Seek' }); row.appendChild(this.seek);
    this.vol = el('input', 'ml-vol', { type: 'range', min: 0, max: 100, value: 50, 'aria-label': 'Volume' }); row.appendChild(this.vol);
    // import controls: labels wrapping visually-hidden inputs (keyboard focusable)
    function picker(label, txt, dir) {
      var l = el('label', 'ml-btn', { title: label }); l.appendChild(document.createTextNode(txt));
      var i = el('input', 'ml-file', { type: 'file', multiple: '', accept: 'audio/*', 'aria-label': label });
      if (dir) { i.setAttribute('webkitdirectory', ''); i.removeAttribute('accept'); }
      l.appendChild(i); row.appendChild(l); return i;
    }
    this.fFiles = picker('Import audio files', '+Files'); this.fFiles.classList.add('ml-input-files');
    this.fDir = picker('Import audio folder', '+Folder', true); this.fDir.classList.add('ml-input-dir');
    this.bList = btn('ml-toggle-list', 'Show track list', '☰'); this.bList.setAttribute('aria-expanded', 'false');
    bar.appendChild(row);
    this.noteEl = el('div', 'ml-note', { role: 'status' }); bar.appendChild(this.noteEl);
    this.panel = el('div', 'ml-panel', { id: 'ml-panel-' + Math.floor(Math.random() * 1e6) }); this.panel.hidden = true;
    this.bList.setAttribute('aria-controls', this.panel.id);
    this.count = el('div', 'ml-count', {}, '0 tracks');
    this.bClear = el('button', 'ml-clear', { type: 'button', 'aria-label': 'Clear all tracks' }, 'Clear all');
    var head = el('div', 'ml-item'); head.appendChild(this.count); head.appendChild(this.bClear);
    this.list = el('ul', 'ml-list'); this.panel.appendChild(head); this.panel.appendChild(this.list); bar.appendChild(this.panel);
    this.root.appendChild(bar);
    this.root.style.minHeight = '56px'; // reserve space so page content isn't hidden
    this.renderList();
  };

  P.note = function (m) { this.noteEl.textContent = m || ''; };
  P.setTitle = function () {
    var t = this.byId(this.cur);
    this.title.textContent = t ? t.name : (this.tracks.length ? 'Press play' : 'No music loaded');
    this.audio.setAttribute('title', this.title.textContent);
  };
  P.byId = function (id) { for (var i = 0; i < this.tracks.length; i++) if (this.tracks[i].id === id) return this.tracks[i]; return null; };
  P.idx = function (id) { for (var i = 0; i < this.tracks.length; i++) if (this.tracks[i].id === id) return i; return -1; };

  P.bind = function () {
    var self = this, a = this.audio;
    this.bPlay.onclick = function () { self.toggle(); };
    this.bNext.onclick = function () { self.next(true); };
    this.bPrev.onclick = function () { self.prev(); };
    this.bShuf.onclick = function () {
      self.shuffle = !self.shuffle; self.bShuf.setAttribute('aria-pressed', String(self.shuffle));
      self.bShuf.title = self.shuffle ? 'Shuffle on' : 'Sequential'; self.bShuf.setAttribute('aria-label', self.bShuf.title);
      self.rebuildOrder();
    };
    this.bList.onclick = function () {
      var open = self.panel.hidden; self.panel.hidden = !open;
      self.bList.setAttribute('aria-expanded', String(open)); self.bList.setAttribute('aria-label', open ? 'Hide track list' : 'Show track list');
    };
    this.bClear.onclick = function () { self.clearAll(); };
    this.seek.oninput = function () { if (a.duration) a.currentTime = a.duration * self.seek.value / 1000; };
    this.vol.oninput = function () { a.volume = self.vol.value / 100; };
    this.fFiles.onchange = function () { self.importFiles(self.fFiles.files); self.fFiles.value = ''; };
    this.fDir.onchange = function () { self.importFiles(self.fDir.files); self.fDir.value = ''; };
    a.addEventListener('timeupdate', function () {
      self.time.textContent = fmt(a.currentTime) + (a.duration ? ' / ' + fmt(a.duration) : '');
      if (a.duration) self.seek.value = Math.round(a.currentTime / a.duration * 1000);
    });
    a.addEventListener('play', function () { self.bPlay.textContent = '⏸'; self.bPlay.setAttribute('aria-label', 'Pause'); self.bPlay.title = 'Pause'; if (win.navigator.mediaSession) navigator.mediaSession.playbackState = 'playing'; });
    a.addEventListener('pause', function () { self.bPlay.textContent = '▶'; self.bPlay.setAttribute('aria-label', 'Play'); self.bPlay.title = 'Play'; if (win.navigator.mediaSession) navigator.mediaSession.playbackState = 'paused'; });
    a.addEventListener('playing', function () { self.fails = 0; });
    a.addEventListener('ended', function () { self.next(false); });
    a.addEventListener('error', function () {
      if (!self.url) return;
      var t = self.byId(self.cur); self.fails++;
      self.note('Skipped unplayable file: ' + (t ? t.name : 'unknown'));
      if (self.fails >= self.tracks.length) { self.note('None of the imported files could be played.'); return; }
      self.next(true);
    });
    if (win.navigator && navigator.mediaSession) {
      var ms = navigator.mediaSession;
      [['play', function () { self.play(); }], ['pause', function () { a.pause(); }],
       ['nexttrack', function () { self.next(true); }], ['previoustrack', function () { self.prev(); }]].forEach(function (p) { try { ms.setActionHandler(p[0], p[1]); } catch (e) {} });
    }
  };

  // ---- ordering ----
  P.rebuildOrder = function () {
    var ids = this.tracks.map(function (t) { return t.id; });
    if (this.shuffle) {
      var cur = this.cur, rest = ids.filter(function (i) { return i !== cur; });
      fisherYates(rest, this.rand);
      this.order = cur !== -1 && this.byId(cur) ? [cur].concat(rest) : rest;
      this.pos = this.order.length && this.order[0] === cur ? 0 : -1;
    } else { this.order = ids; this.pos = ids.indexOf(this.cur); }
  };
  P.stepNext = function () {
    if (!this.order.length) return -1;
    if (this.pos + 1 >= this.order.length) {
      if (this.shuffle) { // new round; avoid immediate repeat across the boundary
        var last = this.order[this.pos]; fisherYates(this.order, this.rand);
        if (this.order.length > 1 && this.order[0] === last) { var t = this.order[0]; this.order[0] = this.order[1]; this.order[1] = t; }
      }
      this.pos = 0;
    } else this.pos++;
    return this.order[this.pos];
  };

  // ---- playback ----
  P.load = function (id) {
    if (this.url) { URL.revokeObjectURL(this.url); this.url = null; }
    var t = this.byId(id); this.cur = t ? id : -1;
    if (!t) { this.audio.removeAttribute('src'); this.audio.load(); this.setTitle(); this.renderList(); return false; }
    this.url = URL.createObjectURL(t.blob); this.audio.src = this.url;
    this.setTitle(); this.renderList(); this.seek.value = 0; this.time.textContent = '0:00';
    if (win.navigator && navigator.mediaSession && win.MediaMetadata) { try { navigator.mediaSession.metadata = new MediaMetadata({ title: t.name, artist: 'My library', album: 'Producer Academy' }); } catch (e) {} }
    return true;
  };
  P.play = function () {
    if (this.cur === -1 || !this.byId(this.cur)) { if (!this.tracks.length) return; this.playId(this.shuffle ? this.stepNext() : this.tracks[0].id); return; }
    var p = this.audio.play(); if (p && p.catch) p.catch(function () {});
  };
  P.playId = function (id) {
    if (this.shuffle) { // keep "no repeat until all played": slot the chosen track in as next
      var k = this.order.indexOf(id);
      if (k > this.pos) { var n = this.pos + 1, t = this.order[n]; this.order[n] = id; this.order[k] = t; this.pos = n; } else if (k !== -1) this.pos = k;
    } else this.pos = this.order.indexOf(id);
    if (this.load(id)) { var p = this.audio.play(); if (p && p.catch) p.catch(function () {}); }
  };
  P.toggle = function () { if (this.audio.paused) { this.ducked = false; this.play(); } else this.audio.pause(); };
  P.next = function (user) {
    if (!this.tracks.length) return;
    var id = this.shuffle ? this.stepNext() : this.tracks[(this.idx(this.cur) + 1) % this.tracks.length].id;
    if (!this.shuffle) this.pos = this.order.indexOf(id);
    if (this.load(id)) { var p = this.audio.play(); if (p && p.catch) p.catch(function () {}); }
  };
  P.prev = function () {
    if (!this.tracks.length) return;
    if (this.audio.currentTime > 3) { this.audio.currentTime = 0; return; }
    var id;
    if (this.shuffle) { if (this.pos <= 0) { this.audio.currentTime = 0; return; } this.pos--; id = this.order[this.pos]; }
    else { var i = this.idx(this.cur); id = this.tracks[(i <= 0 ? this.tracks.length : i) - 1].id; this.pos = this.order.indexOf(id); }
    if (this.load(id)) { var p = this.audio.play(); if (p && p.catch) p.catch(function () {}); }
  };

  // ---- library ----
  P.importFiles = function (fileList) {
    var self = this, files = Array.prototype.filter.call(fileList || [], function (f) {
      return /^audio\//.test(f.type) || /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|weba|webm)$/i.test(f.name);
    });
    var skipped = (fileList ? fileList.length : 0) - files.length;
    if (!files.length) { this.note('No audio files found in selection.'); return Promise.resolve(0); }
    var done = 0, added = 0;
    this.note('Importing 0/' + files.length + '…');
    return this.dbp.then(function (db) {
      var chain = Promise.resolve();
      files.forEach(function (f) {
        chain = chain.then(function () {
          var rec = { name: f.name.replace(/\.[^.]+$/, ''), size: f.size, type: f.type, blob: f, added: Date.now() };
          var save = db ? tx(db, 'readwrite', function (s) { return s.add(rec); }) : Promise.resolve(self.tracks.length + 1 + done);
          return save.then(function (id) { rec.id = id; self.tracks.push(rec); added++; });
        }).catch(function (e) {
          if (e && (e.name === 'QuotaExceededError' || /quota/i.test(e.message || ''))) { chain = Promise.reject(e); throw e; }
          self.note('Could not store ' + f.name + ': ' + (e && e.message));
        }).then(function () { done++; self.note('Importing ' + done + '/' + files.length + '…'); self.renderList(); });
      });
      return chain;
    }).then(function () {
      self.note('Imported ' + added + ' file' + (added === 1 ? '' : 's') + (skipped ? ' (' + skipped + ' non-audio skipped)' : '') + '.');
    }, function (e) {
      self.note('Storage full: imported ' + added + ' of ' + files.length + ' files. Remove some tracks or free up browser storage. (' + (e && e.message) + ')');
    }).then(function () { self.rebuildOrder(); self.renderList(); self.setTitle(); return added; });
  };
  P.remove = function (id) {
    var self = this, wasCur = id === this.cur, wasPlaying = !this.audio.paused;
    var i = this.idx(id); if (i < 0) return Promise.resolve();
    return this.dbp.then(function (db) { return db && tx(db, 'readwrite', function (s) { return s.delete(id); }); }).then(function () {
      self.tracks.splice(i, 1);
      var k = self.order.indexOf(id); if (k !== -1) { self.order.splice(k, 1); if (k <= self.pos) self.pos--; }
      if (wasCur) {
        self.audio.pause(); self.cur = -1;
        if (self.tracks.length) {
          var nid = self.shuffle ? self.stepNext() : self.tracks[Math.min(i, self.tracks.length - 1)].id;
          self.load(nid); if (!self.shuffle) self.pos = self.order.indexOf(nid);
          if (wasPlaying) { var p = self.audio.play(); if (p && p.catch) p.catch(function () {}); }
        } else self.load(-1);
      }
      self.setTitle(); self.renderList();
    }).catch(function (e) { self.note('Could not remove track: ' + e.message); });
  };
  P.clearAll = function () {
    var self = this; this.audio.pause(); this.load(-1);
    return this.dbp.then(function (db) { return db && tx(db, 'readwrite', function (s) { return s.clear(); }); }).then(function () {
      self.tracks = []; self.order = []; self.pos = -1; self.note('Library cleared.'); self.setTitle(); self.renderList();
    }).catch(function (e) { self.note('Could not clear: ' + e.message); });
  };
  P.renderList = function () {
    var self = this; this.list.textContent = '';
    this.count.textContent = this.tracks.length + ' track' + (this.tracks.length === 1 ? '' : 's');
    this.bClear.disabled = !this.tracks.length;
    if (!this.tracks.length) this.list.appendChild(el('li', 'ml-empty', {}, 'Import your own audio files; they stay on this device.'));
    this.tracks.forEach(function (t) {
      var li = el('li', 'ml-item', t.id === self.cur ? { 'aria-current': 'true' } : {});
      var pick = el('button', 'ml-pick', { type: 'button', 'aria-label': 'Play ' + t.name }, t.name);
      var rm = el('button', 'ml-remove', { type: 'button', 'aria-label': 'Remove ' + t.name }, '✕');
      pick.onclick = function () { self.playId(t.id); }; rm.onclick = function () { self.remove(t.id); };
      li.appendChild(pick); li.appendChild(rm); self.list.appendChild(li);
    });
  };
  P.duck = function (on) {
    if (on) { if (!this.audio.paused) { this.ducked = true; this.audio.pause(); } }
    else if (this.ducked) { this.ducked = false; this.play(); }
  };

  return {
    mount: function (containerEl, opts) {
      if (!containerEl) throw new Error('MusicLibrary.mount: container element required');
      if (inst) return inst;
      inst = new Player(containerEl, opts); return inst;
    },
    duck: function (on) { if (inst) inst.duck(!!on); },
    getState: function () {
      return inst ? { count: inst.tracks.length, current: inst.cur, shuffle: inst.shuffle, paused: inst.audio.paused, volume: inst.audio.volume, order: inst.order.slice(), pos: inst.pos, names: inst.tracks.map(function (t) { return t.name; }) } : null;
    },
    _player: function () { return inst; }
  };
});
