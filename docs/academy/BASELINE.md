# A0 baseline (2026-12-09)
- Live main: 3c64ed2c9c4d597a6598ee73888261dc3cc01378 (immutable for this operation). Rollback = same SHA / archive/producer-academy-v6-before-integrated-release 54c29335.
- Integration base: integration/academy-guided-learning 5aacc262b8f2a9cc4bbf3bbb09f44a856a19a242. Frozen research: research/academy-evidence-and-design 5a629144.
- Work branch: claude/academy-slice (child of integration). Nothing is pushed to main; no deployment.
## Inventory (measured)
- Legacy v6 reader: index.html (inline data + KEY='producer-academy-v4', fallbacks v3/v2/v1, '-recovery'), reader-v6.js, progression.js (gate policy), academy.js (bookmarks 'producer-academy-reader-bookmarks-v1', tabs '...-tabs-v1'), curriculum.json (72 lessons/16 modules/242 checks/33 exam-only).
- Labs: labs/ (10 labs; receipts 'producer-academy-v3-lab-receipts', schema 1).
- Already on integration (mirrored from Whatisperiod): app/pilot (pilot reader, nav-lab, music, theme), app/contracts, content/{pilot,foundations,next}; storage keys 'producer-academy-pilot-v1', 'producer-academy-w01-practice-v1'; music IndexedDB 'producer-academy-music'.
- Note: these are three UIs (v6 reader, app/pilot, content/pilot classroom). Operation goal: ONE canonical journey; legacy routes remain as compatibility entries.
## Test baseline
`node tests/run.js` -> 28 passed, 0 failed (curriculum 72/16/242/33, gate policy, 85% boundary, receipts, FL C5=60, migration, pilot stale-pass signature). `node tests/browser/labs-audio.js` requires a static server.
