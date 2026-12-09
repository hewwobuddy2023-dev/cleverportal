'use strict';
// T-31: live IndexedDB music inventory on the canonical progress page (app/academy/index.html#/progress).
// Seeds a real `producer-academy-music` database shaped like app/pilot/music.js writes it (v1, store `tracks`,
// keyPath `id`, autoIncrement; records { name, size, type, blob, added }), then checks that:
//   - the status lists metadata only (names, sizes, dates); no blob bytes appear on the page or in the export,
//   - the metadata export carries size as bytes, added as addedAt, audio:'excluded', and a checksum that verifies,
//   - the database is not modified by reading it (version, record count, blobs intact),
//   - a profile without the database neither lists anything nor creates the database.
// Run: (python3 -m http.server 8124 --bind 127.0.0.1 &) ; NODE_PATH=$(npm root -g) node tests/browser/music-inventory.cjs
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const U = BASE + '/app/academy/index.html';
const DB = 'producer-academy-music';
const MARKER = 'AUDIOMARKER-7731-';
const B64_MARKER = Buffer.from(MARKER).toString('base64');
// Expected file names for the fixture tracks; sizes are the blob sizes.
const TRACKS = [
  { name: 'Demo loop one', n: 4096, type: 'audio/mpeg', added: 1767000000000 },
  { name: 'Demo loop two', n: 2048, type: 'audio/wav', added: 1767100000000 },
  { name: 'Demo loop three', n: 8192, type: 'audio/ogg', added: 1767200000000 }
];
const expectedMiss = u => u.endsWith('/favicon.ico') || /\/app\/scorelab\/labs\/[a-z]+\.js$/.test(u);

const step = m => console.log('ok - ' + m);

(async () => {
  const b = await chromium.launch();
  const errs = [];
  try {
    // ---- profile A: the database is present ----
    const ctxA = await b.newContext({ acceptDownloads: true });
    const p = await ctxA.newPage();
    p.on('pageerror', e => errs.push('pageerror: ' + e.message));
    p.on('console', m => { if (m.type() === 'error' && !expectedMiss(m.location().url || '')) errs.push('console: ' + m.text()); });

    await p.goto(U);
    await p.waitForSelector('#outline .item', { state: 'attached' });
    await p.evaluate(async ([db, tracks, marker]) => {
      await new Promise((res, rej) => {
        const r = indexedDB.open(db, 1);
        r.onupgradeneeded = () => r.result.createObjectStore('tracks', { keyPath: 'id', autoIncrement: true });
        r.onsuccess = () => {
          const d = r.result; const tx = d.transaction('tracks', 'readwrite'); const st = tx.objectStore('tracks');
          tracks.forEach(t => {
            const bytes = new Uint8Array(t.n); bytes.fill(65);
            const blob = new Blob([marker, bytes], { type: t.type });
            st.add({ name: t.name, size: blob.size, type: t.type, added: t.added, blob });
          });
          tx.oncomplete = () => { d.close(); res(); };
          tx.onerror = () => rej(tx.error);
        };
        r.onerror = () => rej(r.error);
      });
    }, [DB, TRACKS, MARKER]);
    step('seeded ' + DB + ' v1 with ' + TRACKS.length + ' records shaped like app/pilot/music.js');

    // read-only state before the page reads it
    const before = await p.evaluate(async (db) => {
      const names = (await indexedDB.databases()).map(d => d.name);
      const d = await new Promise((res, rej) => { const r = indexedDB.open(db); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      const rows = await new Promise((res, rej) => { const tx = d.transaction('tracks', 'readonly'); const q = tx.objectStore('tracks').getAll(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
      const out = { version: d.version, count: rows.length, blobsAreBlobs: rows.every(r => r.blob instanceof Blob), sizes: rows.map(r => r.blob.size) };
      d.close();
      return Object.assign(out, { present: names.includes(db) });
    }, DB);
    assert.equal(before.present, true); assert.equal(before.version, 1); assert.equal(before.count, TRACKS.length);
    assert.equal(before.blobsAreBlobs, true);
    assert.deepEqual(before.sizes, TRACKS.map(t => t.n + MARKER.length));
    const sizeBefore = before.sizes.slice();
    step('database state before the page reads it: v1, ' + before.count + ' records, blobs intact');

    // the progress page lists metadata only
    await p.goto(U + '#/progress');
    await p.waitForSelector('#pt-music', { state: 'attached' });
    await p.waitForFunction(() => /Music library: \d+ tracks/.test(document.getElementById('pt-music')?.textContent || ''), null, { timeout: 8000 });
    const musicText = (await p.textContent('#pt-music')).trim();
    assert.match(musicText, /Music library: 3 tracks\./);
    assert.match(musicText, /Only names, sizes and dates are listed; audio is never exported\./);
    assert.doesNotMatch(musicText, /AUDIOMARKER|blob|AAAA/);
    const pageHtml = await p.content();
    assert.ok(!pageHtml.includes(MARKER) && !pageHtml.includes(B64_MARKER), 'audio marker leaked into the page');
    step('status says "' + musicText.slice(0, 60) + '..." and no audio bytes appear on the page');

    // metadata export
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#pt-music-export')]);
    assert.match(dl.suggestedFilename(), /^producer-academy-music-metadata-\d{4}-\d{2}-\d{2}\.json$/);
    const file = fs.readFileSync(await dl.path(), 'utf8');
    assert.ok(!file.includes(MARKER) && !file.includes(B64_MARKER), 'export carries audio bytes');
    const env = JSON.parse(file);
    assert.equal(env.format, 'producer-academy-music-metadata'); assert.equal(env.version, 1); assert.equal(env.audio, 'excluded');
    assert.equal(env.body.tracks.length, TRACKS.length);
    const byName = Object.fromEntries(env.body.tracks.map(t => [t.name, t]));
    for (const t of TRACKS) {
      const got = byName[t.name];
      assert.ok(got, 'missing track ' + t.name);
      assert.equal(got.bytes, t.n + MARKER.length, 'size for ' + t.name);
      assert.equal(got.addedAt, t.added, 'added for ' + t.name);
      assert.equal(got.type, t.type);
      assert.deepEqual(Object.keys(got).filter(k => !['name', 'type', 'bytes', 'addedAt', 'trackId', 'durationSec'].includes(k)), [], 'unexpected field for ' + t.name);
    }
    const sum = await p.evaluate(body => AcademyState.hash(body), env.body);
    assert.equal(env.checksum, sum, 'checksum does not verify');
    step('metadata export: ' + env.body.tracks.length + ' tracks, bytes/addedAt/type only, audio excluded, checksum verifies');

    // reading must not modify the database
    const after = await p.evaluate(async (db) => {
      const d = await new Promise((res, rej) => { const r = indexedDB.open(db); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      const rows = await new Promise((res, rej) => { const tx = d.transaction('tracks', 'readonly'); const q = tx.objectStore('tracks').getAll(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
      const out = { version: d.version, count: rows.length, sizes: rows.map(r => r.blob.size), names: rows.map(r => r.name) };
      d.close(); return out;
    }, DB);
    assert.equal(after.version, 1); assert.equal(after.count, TRACKS.length); assert.deepEqual(after.sizes, sizeBefore);
    assert.deepEqual(after.names, TRACKS.map(t => t.name));
    step('database unchanged after the status read and export: v1, ' + after.count + ' records, same blob sizes');
    await ctxA.close();

    // ---- profile B: no database ----
    const ctxB = await b.newContext({ acceptDownloads: true });
    const q = await ctxB.newPage();
    q.on('pageerror', e => errs.push('pageerror: ' + e.message));
    q.on('console', m => { if (m.type() === 'error' && !expectedMiss(m.location().url || '')) errs.push('console: ' + m.text()); });
    await q.goto(U + '#/progress');
    await q.waitForSelector('#pt-music', { state: 'attached' });
    await q.waitForFunction(() => /No music library is stored/.test(document.getElementById('pt-music')?.textContent || ''), null, { timeout: 8000 });
    assert.equal(await q.locator('#pt-music-export').count(), 0, 'no export button without tracks');
    await q.reload();
    await q.waitForSelector('#pt-music', { state: 'attached' });
    await q.waitForFunction(() => /No music library is stored/.test(document.getElementById('pt-music')?.textContent || ''), null, { timeout: 8000 });
    const created = await q.evaluate(async (db) => (await indexedDB.databases()).some(d => d.name === db), DB);
    assert.equal(created, false, 'the music database was created by reading');
    step('no database: status says none is stored, no export button, and the database is still not created after reload');
    await ctxB.close();
    assert.deepEqual(errs, []); step('no console or page errors');
    console.log('music inventory browser test passed');
  } finally {
    await b.close();
  }
})().catch(e => { console.error('FAIL', e); process.exit(1); });
