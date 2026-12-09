# Academy status (branch claude/academy-slice)

Remote SHA at last checkpoint: a2ea6ea0541e0aade91e93cb3dfc94a429fc5d0c (before this file).
Not merged to main. No deployment. Usage telemetry unavailable; no percentages claimed.

## Done (all tests below passing at checkpoint)
- Canonical shell `app/academy/index.html` for all 72 lessons: strict stage gating, search, routes `#/lesson/NN`, `#/exam/STAGEID`, `#/progress`, `#/notes`.
- State engine `app/state/canonical.js` (append-only evidence, migration preview, raw snapshots, legacy keys read-only).
- Score Lab (objective-level scoring, feedback, retry, resume) required for lesson 06 only.
- Stage exams (`exam.js`), progress/portability/notes (`portability.js`), lab-receipt sync into canonical evidence.
- Tests: `node tests/{run,state,course,scorelab,exam,portability}.test.js`; browser (server on 127.0.0.1:8124, `NODE_PATH=$(npm root -g)`): `tests/browser/{shell,scorelab,exam,portability}.cjs`.

## Not done / defects
- A8 review done (docs/academy/REVIEW-A8.md). Fixed: partial bass routing (<80% of route points) is now a critical failure once edits exist; Score Lab action bar no longer sticky on small viewports (WCAG 2.4.11). No dedicated unit test yet for the partial-route case. Open from review: lesson 06 objectives L06-O1/O2 don't match what Score Lab scores; exam pass status not shown to returning learners; legacy resume point `last` ignored; ~70 outline tab stops; audio stop untestable (shell loads no audio).
- Score Lab connected only to lesson 06; other labs (piano roll, sub envelope, mixer, EQ, balance, arrangement) still legacy.
- Exam retake not locked behind remediation (advisory); stages S1-GRID and S4-COLLAB have only 3 items; exam results screen not persisted across reload.

- Legacy `app/pilot` entry not yet pointed at canonical shell.
- Unverified 5/1-minute exam announcements in real time.

## Blockers
Subjective audio approval, licensed assets, current CertMaster evidence, physical iOS/Chromebook testing, user data migration, release approval.

## Next
Run A8 reviewer (fresh+migrated flows, 320/390/1280, keyboard, storage); then roll Score Lab to remaining labs per docs/academy-research/labs-and-assessment.md.

## Update (coordinator checkpoint)
- ScoreLabKit (`app/scorelab/labkit.js`) and ten lab definitions (`app/scorelab/labs/*.js`: roll, voice, melody, synth, arrangement, mix, eq, dynamics, sidechain, phase) exist with Node tests; shell mounts them generically (`tests/browser/labs-shell.cjs` covers lessons 10 and 40 only; other labs are not yet browser-tested through the shell).
- Exam/portability browser tests now run through the canonical shell; demo pages removed; exam retake locked until remediation re-pass.
- Open: video checkpoints, audio lifecycle (`app/audio`), portfolio, objective-to-item mapping (AUDIT.md backlog P0 2/3), lesson 19 objective wording vs structure-only lab, voice lab open-voicing reachability, synth out-of-band sustain still passes at partial credit, `app/pilot` pointer, stale claim in AUDIT.md that labkit.js is missing.
- Usage: no telemetry available; no percentage claimed. Main is untouched and nothing is deployed.
