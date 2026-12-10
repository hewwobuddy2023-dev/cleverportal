# Audio copy inventory (T-19)

Scope: every visible audio-facing string in app/pilot/music.js, content/pilot/classroom.mjs, and the five entries in app/audio/manifest.json. Each row is asserted in tests/pilot-audio.test.js (`UI_AUDIO_COPY`): the text must appear verbatim on the cited line.

Verdicts: **pass** = no approval, authenticity, genre or dembow claim; any tone-playing control names itself synthetic or a technical test. **open** = known gap, needs a copy edit in classroom.mjs (outside this audit's files).

Result: 35 UI rows (32 pass, 3 open; 25 in music.js, 10 in classroom.mjs) and 5 manifest rows (all pass). Manifest labels are unchanged.

## app/audio/manifest.json (5 entries, all synthetic-diagnostic fixtures)

| Entry | File:line | Verdict |
|---|---|---|
| pilot-nav-bass-diag label | app/audio/manifest.json:9 | pass: "Synthetic diagnostic sawtooth test tone ... not a bass part or musical example" |
| pilot-nav-keys-diag label | app/audio/manifest.json:18 | pass: synthetic sine test tone, "not a keys part or musical example" |
| pilot-nav-pad-diag label | app/audio/manifest.json:27 | pass: synthetic sine test tone, "not a pad part or musical example" |
| pilot-chord-tones-diag label | app/audio/manifest.json:36 | pass: "equal-temperament test pitches, not an instrument, recording or genre example" |
| pilot-eq-fixture-diag label | app/audio/manifest.json:49 | pass: "technical test signal, not music" |

The chord entry's variants A and B (manifest lines 41-42) are also "synthetic diagnostic ... technical level test; not music": pass.

## app/pilot/music.js (player region, buttons, import, notices)

| String | File:line | Verdict |
|---|---|---|
| 'Music player' (region label) | app/pilot/music.js:84 | pass |
| 'Previous track' | app/pilot/music.js:88 | pass |
| 'Play' (initial button label) | app/pilot/music.js:89 | pass |
| 'Next track' | app/pilot/music.js:90 | pass |
| 'Shuffle' | app/pilot/music.js:91 | pass |
| 'No music loaded' | app/pilot/music.js:92 | pass |
| 'Seek' | app/pilot/music.js:94 | pass |
| 'Volume' | app/pilot/music.js:95 | pass |
| accept: 'audio/*' (file type filter) | app/pilot/music.js:99 | pass |
| 'Import audio files' / '+Files' | app/pilot/music.js:103 | pass |
| 'Import audio folder' / '+Folder' | app/pilot/music.js:104 | pass |
| 'Show track list' | app/pilot/music.js:105 | pass |
| 'Clear all tracks' | app/pilot/music.js:111 | pass |
| 'Press play' | app/pilot/music.js:122 | pass |
| 'Shuffle on' / 'Sequential' (toggle title) | app/pilot/music.js:135 | pass |
| 'Hide track list' | app/pilot/music.js:140 | pass |
| 'Pause' / 'Play' (state toggle) | app/pilot/music.js:151-152 | pass |
| 'None of the imported files could be played.' | app/pilot/music.js:159 | pass |
| artist: 'My library' (media metadata) | app/pilot/music.js:198 | pass |
| 'Library cleared.' | app/pilot/music.js:276 | pass |
| 'Import your own audio files; they stay on this device.' (empty list) | app/pilot/music.js:283 | pass |

The player plays only user-imported files (stored locally) and makes no claim about approved or curated listening content. Track names come from the user's own files.

## content/pilot/classroom.mjs (chord practice and EQ practice)

| String | File:line | Verdict |
|---|---|---|
| Figure alt: "its audio route runs through insert then master." | content/pilot/classroom.mjs:16 | pass |
| "Actual routing and playback are practised in the studio labs." | content/pilot/classroom.mjs:21 | pass |
| "Play my progression" (#hear, plays synthetic chord tones) | content/pilot/classroom.mjs:23 | **open**: the label does not say synthetic or test tone |
| "Enter supported MIDI notes before playback." | content/pilot/classroom.mjs:27 | pass |
| "Audio is unavailable. Use pitch labels and the visual check." | content/pilot/classroom.mjs:27 | pass |
| "Play bypassed" (plays the synthetic EQ fixture) | content/pilot/classroom.mjs:30 | **open**: label does not say synthetic or test |
| "Play processed" (plays the synthetic EQ fixture) | content/pilot/classroom.mjs:30 | **open**: label does not say synthetic or test |
| "Match RMS for listening comparison" | content/pilot/classroom.mjs:30 | pass |
| "Measurements come from rendered audio." | content/pilot/classroom.mjs:30 | pass |
| "Audio playback is unavailable. Measurements and text practice remain usable." | content/pilot/classroom.mjs:34 | pass |

`tone()` (classroom.mjs:12) has no visible text. It uses only an OscillatorNode, and the test checks that classroom.mjs has no media element or recorded-audio URL.

## Open items (unresolved)

1. classroom.mjs:23 and classroom.mjs:30 (two rows): the play controls for synthetic tones should say "synthetic" or "technical test", for example "Play synthetic test chords". Fixing this needs a copy edit in content/pilot/classroom.mjs. That file was out of scope for T-19, so the test pins these three rows as open. When the copy is fixed, update `UI_OPEN_EXPECTED` and the verdicts together.
2. Not inventoried here: app/pilot/nav-lab.js and content/pilot/engine.mjs. Their synthesis is covered by the manifest entries, but their on-screen audio labels were out of the T-19 file list.

## Resolution (2026-12-10)
The three open labels (classroom.mjs lines 23 and 30) now say "synthetic test tone(s)"; tests/pilot-audio.test.js pins them as pass and UI_OPEN_EXPECTED is empty. Still not inventoried: nav-lab.js and engine.mjs on-screen labels (synthesis covered by manifest entries).
