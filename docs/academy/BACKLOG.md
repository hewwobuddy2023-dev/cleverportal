# Academy implementation backlog (from docs/academy/AUDIT.md, 2026-12-09)

Scope: every AUDIT row that is not DONE and not EXT, plus the open review findings (REVIEW-A8, REVIEW-A8-R2). Ordered by priority. Each task names the owner, the files that owner may write, and an acceptance test that must pass before the task is reviewed. Owners do not write outside their file claims. Nothing here authorises a release or a deployment.

Priority: P0 = affects whether a pass or a mastery mark means what it says, or a governance gap. P1 = needed for a coherent learner journey or a research acceptance criterion. P2 = rollout breadth and polish.

Test command base: `cd /home/user/cleverportal && NODE_PATH=$(npm root -g) node <file>`. Browser tests need the static server on 127.0.0.1:8124 and `BASE=http://127.0.0.1:8124`.

---

## P0

### T-01 Governance verification (coordinator)
- Rows: G3, G4, R1, A0.1. Owner: coordinator.
- Files: docs/academy/STATUS.md, docs/academy/BASELINE.md (docs only).
- Work: with git (not run in the audit), confirm `git diff 5a629144 -- docs/academy-research` is empty; confirm the remote SHA in STATUS.md equals the pushed HEAD of claude/academy-slice; correct the STATUS.md statements that are stale ("labkit.js missing", "Canonical shell loads no audio", "labs dir empty" in the older AUDIT).
- Acceptance: empty research diff; `git ls-remote` SHA equals STATUS.md remote SHA; STATUS.md no longer contradicts the code.

### T-02 Objective-to-assessment coverage for 26 unassessed objectives (A3.5, A6.4)
- Owner: content-data.
- Files: app/data/build-course.mjs, app/data/item-map.json (regenerated), tests/course.test.js. Items are added in a new source file app/data/items.json that the build reads (do not edit curriculum.json, which is root read-only input).
- Unassessed objectives (no item, lesson has no Score Lab): L01-O2, L02-O3, L03-O3, L05-O2, L07-O2, L07-O3, L09-O2, L11-O2, L21-O2, L23-O2, L27-O3, L29-O2, L30-O2, L33-O2, L34-O3, L34-O4, L35-O3, L38-O2, L51-O2, L55-O2, L60-O2, L61-O2, L62-O2, L64-O2, L68-O2, L71-O2.
- Also: the 4 objectives in lab lessons with no item (L06-O3, L10-O2, L10-O3, L19-O2) are assessed only through a lab whose weight keys do not name them; record the mapping explicitly (see T-16).
- Acceptance: new assertion in tests/course.test.js "every objective has at least one item or a registered lab objective" passes; the test fails on the current tree with exactly these 26 IDs listed. Added items carry approval "unreviewed" (see T-07).

### T-03 Mixer contract alignment (A5.11)
- Owner: scorelab.
- Files: app/scorelab/labs/mix.js, tests/lab-mix.test.js.
- Work: set weights to the labs-and-assessment.md contract: bass isolation 35, preserve other routes 25, verify independent levels 25, stable master 15. Current code: isolate 30, preserve 20, balance 25, headroom 25 (mix.js:183). Keep two valid solutions; add a master-only-fix negative.
- Acceptance: `node tests/lab-mix.test.js` passes with updated weight assertions; a master-only fix fails the isolate objective; def.weights sums to 100.

### T-04 Balance lab (A5.13)
- Owner: scorelab (lab), content-data (lesson attachment in app/data/build-course.mjs). Depends on D-2.
- Files: new app/scorelab/labs/balance.js, new tests/lab-balance.test.js, app/data/build-course.mjs (lab attachment only).
- Work: implement the contract: measured peak 40, relative balance range 40, named graph and no missing signal 20. Two valid trim routes; negatives: monitor-only attenuation fails, upstream clipping fails.
- Acceptance: `node tests/lab-balance.test.js` passes; the lab appears in course.json for the lesson chosen in D-2; `tests/browser/labs-all.cjs` still passes.

### T-05 Nav-lab partial-route critical rule has no test (D2 residual, A5.8)
- Owner: scorelab.
- Files: tests/scorelab.test.js only (the rule itself is at app/scorelab/scorelab.js:224).
- Work: add a test that routing points below 80% of the route weight, after an edit, yield CRIT_BASS_ROUTING_INCOMPLETE and status needs-work.
- Acceptance: `node tests/scorelab.test.js` passes with the new test; temporarily removing the rule makes it fail (mutation check recorded in the journal).

### T-06 Synth sustain residual (REVIEW-A8-R2 H3, STATUS.md)
- Owner: scorelab.
- Files: app/scorelab/labs/synth.js, tests/lab-synth.test.js.
- Work: sustain at 28/35 (80%) meets the objective floor, so a sustain that is out of band can still pass once the rest is correct. Reproduce the R2 seed-3 case first (one decay change, sustain 28/35) and record the actual score in the journal, because the R2 result was not re-run. Then make an out-of-band sustain a critical failure or require at least 90% of the sustain weight (choose one; state it in the rubric).
- Acceptance: regression test in tests/lab-synth.test.js: the reproduced state no longer returns status passed; both valid solutions still score 100.

---

## P1

### T-07 Item metadata and approval state (A6.3, A6.6)
- Owner: exam (with content-data for the data).
- Files: app/data/build-course.mjs, app/data/item-map.json, app/academy/exam.js (bank signature only), tests/exam.test.js.
- Work: add fields approval ("unreviewed" by default), difficulty, rationale per option, misconception, remediationLink, provenance, stimulusId (nullable). Include approval and version in the bank signature. Grading does not change until D-3 is decided.
- Acceptance: `node tests/exam.test.js` passes; changing an item's approval changes the bank signature and invalidates a stale draft (new assertion).

### T-08 Exam bank sizes (A6.8)
- Owner: content-data. Depends on T-02 and T-07.
- Files: app/data/items.json (new), app/data/build-course.mjs, tests/exam.test.js.
- Work: raise S1-GRID (3), S4-COLLAB (4) and E-SWITCH (4) to at least 8 items each, with at least 2 per objective in the stage.
- Acceptance: item-map counts per stage meet the minimum (new test); exam.test bank assertion passes.

### T-09 Legacy entry points: redirect instead of parallel classrooms (A2.1, A2.3, G2, R8)
- Owner: shell (new file claim: root index.html redirect stub and app/pilot/index.html redirect stub; the full legacy pages are not deleted).
- Files: index.html (root, legacy v6, redirect stub only), app/pilot/index.html (redirect stub only), tests/browser/shell-ux.cjs (new assertions).
- Work: `/index.html#lesson-06` and `/index.html?lesson=06` land on `app/academy/index.html#/lesson/06`; `app/pilot/index.html` redirects to the canonical shell. Keep the legacy localStorage keys unchanged (verify byte checksum before and after a visit).
- Acceptance: browser assertions above pass; checksum of every legacy key unchanged after the redirect visit.

### T-10 Remove scratch page (R7)
- Owner: shell.
- Files: app/scorelab/demo.html (delete if unreferenced).
- Acceptance: `grep -rn "scorelab/demo" /home/user/cleverportal --include=*.html --include=*.js --include=*.cjs --include=*.mjs` returns nothing; `tests/browser/shell.cjs` passes.

### T-11 Full UI pass-through for the ten legacy labs (A5.9-A5.14; REVIEW-A8-R2 section 1)
- Owner: tests (browser).
- Files: tests/browser/labs-shell.cjs (or new tests/browser/labs-passthrough.cjs).
- Work: for each of roll (10), voice (17), melody (19), synth (31), arrangement (36), mix (39), eq (40), dynamics (41), sidechain (42), phase (43): seed prerequisites, open Try, make one valid edit path to pass through the UI, record a receipt, make a plausible failure, reload and confirm resume.
- Acceptance: script exits 0 for all ten labs. Today only lessons 10 and 40 are exercised (labs-shell.cjs).

### T-12 Lab introduction page (A5.17, interface.md "Lab introduction")
- Owner: scorelab (labkit.js intro rendering) and shell (placement in lesson-view.js).
- Files: app/scorelab/labkit.js, app/academy/lesson-view.js, tests/labkit.test.js, tests/browser/labkit.cjs.
- Work: before the first edit, show task outcome, evidence rules, prerequisites, objective checklist, a time estimate and a device-support statement; button Start or Resume.
- Acceptance: labkit.cjs asserts the intro text and the Start/Resume label on lesson 10; labkit.test covers intro content generation.

### T-13 Welcome: optional audio check and first-exercise path (A2.2, A2.6, A3.9; D-4)
- Owner: shell, with audio (earcheck reuse).
- Files: app/academy/shell.js (welcome page only), tests/browser/shell-ux.cjs.
- Work: add an optional "Check your audio" step that reuses the earcheck calibration (earcheck.js), plays only after an explicit tap, can be skipped, and does not gate any lesson. Decide D-4 before the first exercise is made audible.
- Acceptance: browser test: no AudioContext before the tap; skip path reaches lesson 06; no autoplay.

### T-14 Mobile outline and notes as sheets with focus return (A2.9)
- Owner: shell.
- Files: app/academy/shell.js, app/academy/index.html (CSS for the sheet), app/academy/lesson-view.js.
- Work: at narrow widths the outline opens as a sheet (role dialog, focus moved in, Escape closes, focus returns to the trigger). No fixed rails.
- Acceptance: browser test at 390 and 320: open, tab cycles inside, Escape closes, focus returns to the trigger; no horizontal overflow.

### T-15 Search: full-screen mobile search, facets and scope (A2.10, A7.3, A7.4)
- Owner: search (UI) with shell for the header button.
- Files: app/search/search.js (facet UI hooks only), app/academy/shell.js (header button and #/search route), tests/search.test.js, tests/browser/shell-ux.cjs.
- Work: header search button opens a full-screen search on narrow widths; scope selector (lesson, objective, glossary) using the existing facets; back restores query and result position; mobile synonym query recorded.
- Acceptance: search.test passes with facet assertions; browser test at 390: button opens full screen, query "eq" and "sidechain" return results, back restores query.

### T-16 Lesson 06 objective-to-lab assertion (REVIEW-A8 D3 automated check)
- Owner: scorelab (test only).
- Files: tests/scorelab.test.js.
- Work: assert course.json lesson 06 has four objectives in the same order as scorelab.js OBJ_ORDER and that each objective text names the scored behaviour (edit scope, Bass routing, Keys preserved, Song mode).
- Acceptance: `node tests/scorelab.test.js` passes; changing the course text out of order fails.

### T-17 Mastery note rule (A7.9; decision D-1)
- Owner: shell after the decision.
- Files: app/academy/shell.js (partsFor), app/academy/lesson-view.js (copy), tests/browser/shell.cjs.
- Work: after D-1: either keep the 20-character note as a reflection gate with copy that says so, or remove it from mastery and show it as a separate reflection prompt. Either way notes never count as performance evidence.
- Acceptance: browser test matches the decision; state.test "note is not evidence" assertion added.

### T-18 Exam timer and announcements in real time (A6.11)
- Owner: exam (test).
- Files: tests/browser/exam.cjs (use Playwright clock), app/academy/exam.js only if a defect is found.
- Work: advance the clock to the 5- and 1-minute marks and to expiry; check announcements and auto-submit.
- Acceptance: exam.cjs asserts the two announcements and expiry submit; currently UNVERIFIED.

### T-19 Audio copy audit for the pilot (A4.1)
- Owner: audio (copy only).
- Files: app/pilot/index.html and content/pilot copy (text only), app/audio/manifest.json (labels only).
- Work: check every visible audio label in the pilot and content/pilot pages for "synthetic", "fixture" and "not musical". Record a screenshot-free text inventory in the journal.
- Acceptance: inventory file lists each label and its role; no label implies authentic genre material.

### T-20 FL Studio control names against the vendor manual (A3.8)
- Owner: content-data (research-facing; no change to research docs).
- Files: app/data/glossary.json or a new docs/academy/fl-controls.md table (docs/academy only).
- Work: for each FL control named in lesson 06 and the nav lab, record the Image-Line manual page and the exact label. Do not edit docs/academy-research.
- Acceptance: table complete for lesson 06; any name not found in the manual is flagged, not renamed silently.

---

## P2

### T-21 Audio controls: two variants and position; canonical output measurement (A4.3, A4.4)
- Owner: audio. Files: app/audio/audio.js, tests/audio.test.js, tests/browser/audio.cjs. Acceptance: play/stop/position and two-variant switch tests; browser output measurement for the canonical demo (not only node counts).

### T-22 Notes draft persistence across interruption; bookmark lesson cursor (A7.5, A7.6)
- Owner: portability. Files: app/academy/portability.js, tests/portability.test.js, tests/browser/portability.cjs. Acceptance: text typed, page reloaded, text restored; cursor saved and restored per bookmark.

### T-23 Equivalent retake variants and spaced review (A6.5, A6.10)
- Owner: exam and review. Files: app/academy/exam.js, app/academy/review.js, tests/exam.test.js, tests/review.test.js. Acceptance: retake uses a variant from the bank not seen in the last attempt; missed objectives reappear after a set interval (test uses injected clock).

### T-24 Portfolio timeline and S4 integration (P1, P2)
- Owner: portfolio. Files: app/academy/portfolio.js, tests/portfolio.test.js, tests/browser/shell-extras.cjs. Acceptance: timeline lists entries by date; S4-PORTFOLIO stage links to the page; no file contents read.

### T-25 Manual evidence record for arrangement explanation (A5.14, P2)
- Owner: scorelab. Files: app/scorelab/labs/arrangement.js, tests/lab-arrangement.test.js. Acceptance: explanation stored as a manual-evidence entry with a flag; receipt marks it self-reported.

### T-26 Objective wording: observable verbs (A3.4)
- Owner: content-data. Files: app/data/build-course.mjs, app/data/items.json. Rewrite: L45-O2 "Use proper resampling"; L11-O2 "Ask a listener which feels more settled ..."; review the other 155 for observable evidence. Acceptance: a test lists each objective with its evidence phrase; the two named objectives are rewritten.

### T-27 Glossary coverage (A3.10)
- Owner: content-data. Files: app/data/glossary.json, tests/course.test.js. Acceptance: at least one term for each of 72 lessons (currently 40). New test asserts it.

### T-28 Transcripts for search (A7.2)
- Owner: search and content. Files: app/search/search.js, content/video/*.json (text only). Acceptance: search for a phrase in a segment's text returns that lesson. Real video transcripts are EXT (X-5).

### T-29 Motion, reduced motion, zoom, no-op buttons (I4, A2.13, A2.14)
- Owner: tests (browser). Files: tests/browser/shell-ux.cjs. Acceptance: with prefers-reduced-motion emulated, no transition on the outline; 200% zoom (viewport 640px at device scale 2) has no horizontal overflow; every button has a handler (automated click sweep).

### T-30 Lab negative paths: incomplete form, stale mapping, concurrent edits (A5.18)
- Owner: scorelab (tests). Files: tests/labkit.test.js, tests/browser/labkit.cjs. Acceptance: incomplete form gives a message and no receipt; stale mapping gives unscorable; two tabs editing one draft keep the higher revision.

### T-31 Music IndexedDB live inventory (A1.7)
- Owner: state. Files: app/academy/portability.js, tests/browser/portability.cjs. Acceptance: browser test with a seeded `producer-academy-music` database lists metadata only, never blobs.

### T-32 Accessible result announcements (A2.12, I5)
- Owner: scorelab (labkit.js). Files: app/scorelab/labkit.js, tests/browser/labkit.cjs. Acceptance: a live region announces the score on Submit without moving focus mid-edit; limit announcements for meters.

### T-33 Module readiness checklist and applied project on the stage page (A2.7)
- Owner: shell. Files: app/academy/shell.js, tests/browser/shell-ux.cjs. Acceptance: stage page lists the stage's performance evidence and each item's status.

### T-34 Worked example in locked previews (A2.11)
- Owner: shell and content-data. Files: app/academy/shell.js, app/data/build-course.mjs. Acceptance: locked stage page shows one worked example, no answer keys.

### T-35 Content rollout per stage (A3.6, A3.7, A3.11, A3.12, A3.13; A9)
- Owners per batch: S1-LOOP/S2-*; S3-*; S4-*; electives (E-*). Files per batch: app/data/stages/<stage>.* (partial files, introduced by T-02). Each stage needs: worked case, hear-and-predict where audio is labelled as a fixture, one practical with a different fixture, one scored failure, two valid solutions, and an objective-to-item matrix. Acceptance per batch: course.test, stage-specific lab tests, browser route run at 320/390/1280, and an A8 re-review that writes a new REVIEW file (reads only).

---

## Decisions needed (consequential; not for an agent to choose silently)

- D-1 (T-17): keep the 20-character note as a mastery requirement, or treat it as reflection only. Research (progress.md rule 5) says reflection, not evidence.
- D-2 (T-04): which lesson carries the balance lab, 41 or 43. Research says "41/43".
- D-3 (T-07): may items with approval "unreviewed" count toward mastery. Research says only approved items count.
- D-4 (T-13): may a labelled synthetic technical fixture serve as the first audible exercise. Research allows synthetic only for explicitly labelled technical training.

---

## EXTERNAL BLOCKERS (do not fabricate; do not work around)

- X-1 M4, forged legacy lab receipts pass the lab gate. Needs server-side attestation or a grading service. Client-side checks reduce but do not remove this (STATUS.md).
- X-2 M5, answer keys are in curriculum.json and the bank (all 72 lessons). Needs a grading service.
- X-3 A4.5, licensed or original musical assets and producer listening approval.
- X-4 A6.9, independent human review of distractors.
- X-5 I1, verified real video media and a human `verified: true` flag. Current segments are synthetic and unverified.
- X-6 A5.15, listening validation of ear checks on real devices.
- X-7 R3 and A2.12, physical iOS Safari and Chromebook runs; screen-reader runs.
- X-8 R4, producer listening review.
- X-9 R5, rights and public payload approval; release authorisation. No release without it.
- X-10 R6, authenticated CertMaster behaviour. Research evidence is not a claim of current CertMaster behaviour.
- X-11 R1, deployment verification (no deployment permitted).
- X-12 User-specific data migration with real learner records (not tested here).
- X-13 Original Work ZIP: private and not supplied; not inspected.
- X-14 Research gaps owned by Work/HQ (evidence screenshots, FL native validation, wireframe fidelity).
