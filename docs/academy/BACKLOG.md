# Academy implementation backlog (from docs/academy/AUDIT.md, re-verified 2026-12-09)

Scope: every AUDIT row that is not DONE and not EXT, plus the open review findings. Ordered by priority. Each task names the owner, the files that owner may write, and an acceptance test. Owners do not write outside their file claims. Nothing here authorises a release or a deployment.

Re-verification run 2026-12-09 (no git): 25 Node files, 754 reported passes; 21 browser `.cjs` scripts plus `tests/browser/labs-audio.js` exit 0 against `http://127.0.0.1:8124`. Update 2026-12-10: 26 Node files, 915 reported passes, 0 failures (run that day); the tree holds 32 `.cjs` scripts plus `labs-audio.js`, not re-run. Details in AUDIT.md.

Status key: DONE (acceptance evidence named), PARTIAL (some acceptance met, remaining work listed), OPEN (not started or blocked), EXT (external).

Test command base: `cd /home/user/cleverportal && NODE_PATH=$(npm root -g) node <file>`. Browser: `BASE=http://127.0.0.1:8124 NODE_PATH=$(npm root -g) node tests/browser/<file>.cjs`.

Summary (updated 2026-12-10, per-task headings below are authoritative): DONE T-03, T-04, T-05, T-06, T-09, T-10, T-11, T-12, T-13, T-14, T-16, T-18, T-23, T-24, T-25, T-30, T-31, T-32, T-33, T-34. PARTIAL T-02, T-07, T-15, T-19, T-21, T-22, T-26, T-29. OPEN T-01 (see STATUS), T-08, T-17, T-20, T-27, T-28, T-35. See each heading for the exact state.

---

## P0

### T-01 Governance verification (coordinator)  [OPEN]
- Rows: G3, G4, R1, A0.1. Owner: coordinator. Files: docs/academy/STATUS.md, docs/academy/BASELINE.md (docs only).
- Not done in this run: git was disallowed. Nothing was checked against git.
- Remaining: `git diff 5a629144 -- docs/academy-research` is empty; `git ls-remote` SHA equals the STATUS.md remote SHA; STATUS.md stale statements corrected.
- Acceptance: empty research diff; remote SHA matches; STATUS.md does not contradict the code.

### T-02 Objective-to-assessment coverage for 26 unassessed objectives (A3.5, A6.4)  [PARTIAL]
- Owner: content-data. Files: app/data/items.json (new, to be created), app/data/build-course.mjs, app/data/item-map.json (regenerated), tests/course.test.js.
- Done: registry and report. app/data/unassessed-objectives.json lists the 26 (count 26). Lab-covered but unweighted objectives (L10-O2, L10-O3, L19-O2) are recorded in labCoveredUnweighted. Lesson 06 objectives are registered to the nav Score Lab (registeredLabObjectives). tests/course.test.js T-02 section pins the 26 and checks the partition.
- Deviation from the original acceptance: the original asked that the test fail on the current tree. The test instead pins the 26 IDs and passes. A pinned list only documents the gap. It does not close it.
- Remaining: author items for the 26 objectives (L01-O2, L02-O3, L03-O3, L05-O2, L07-O2, L07-O3, L09-O2, L11-O2, L21-O2, L23-O2, L27-O3, L29-O2, L30-O2, L33-O2, L34-O3, L34-O4, L35-O3, L38-O2, L51-O2, L55-O2, L60-O2, L61-O2, L62-O2, L64-O2, L68-O2, L71-O2) in app/data/items.json, with approval "unreviewed". Then the pinned list shrinks and the test asserts it shrinks.
- BLOCKED on content approval for authoring (the items are content, not code). Not a code blocker.
- Acceptance: unassessed count is 0, or each remaining objective has a recorded reason; course.test pinned set matches.

### T-03 Mixer contract alignment (A5.11)  [DONE]
- Evidence: labs/mix.js:183 weights {isolate 35, preserve 25, balance 25, headroom 15}, sum 100 (lab-mix.test "metadata"). Negatives: "master-only gain fails" (isolate 0, not passed), "monitor-only attenuation does not change score", "upstream clip hidden by later attenuation is critical", "muting the problem stem is missing signal". Two valid solutions pass (trim and master routes). lab-mix.test 34 passed.

### T-04 Balance lab (A5.13)  [DONE]
- Evidence: app/scorelab/labs/balance.js exists (weights {peak 40, balance 40, graph 20}); lessons 41 labs `["dynamics","balance"]` in course.json (D-2 = 41). lab-balance.test 37 passed (monitor-only, upstream clip, master-only negatives). labs-all.cjs 22/22 and shell-passthrough.cjs balance run pass.

### T-05 Nav-lab partial-route critical rule has no test (D2 residual, A5.8)  [DONE]
- Evidence: scorelab.test line 72: routing below 80% of route weight after an edit gives CRIT_BASS_ROUTING_INCOMPLETE and needs-work; total >= 80 is asserted so the critical rule, not the total, blocks the pass. scorelab.test 30 tests passed.
- Not done: the mutation check (remove the rule, expect failure) was not run in this session and is not recorded in a journal. Remaining: record it, or accept the test without it.

### T-06 Synth sustain residual (REVIEW-A8-R2 H3)  [DONE]
- Evidence: lab-synth.test lines 233-243: "regression T-06: seed-3 out-of-band sustain (28/35 before the fix) no longer returns passed" and "both valid routes still score 100 on every seed 0-7". lab-synth.test 42 passed.

### T-07 Item metadata and approval state (A6.3, A6.6)  [PARTIAL]
- Owner: exam (with content-data for data). Files: app/data/build-course.mjs, app/data/item-meta.json (new), app/academy/exam.js (bank signature only), tests/course.test.js, tests/exam.test.js.
- Done: app/data/item-meta.json carries approval "unreviewed" for all 275 items, and nullable difficulty, misconception, remediationLink, stimulusId, provenance. course.test T-07 checks these (lines 285-304).
- Remaining: (a) add approval and version to the bank signature in app/academy/exam.js:63 (currently question text, correct answer and options only; bankSignature at exam.js:63, called from shell.js:106 without itemMeta). (b) Add the new test: changing an item's approval changes the bank signature and invalidates a stale draft. Grading unchanged until D-3.
- Acceptance: exam.test passes with the approval-signature assertion added.

### T-08 Exam bank sizes (A6.8)  [OPEN]
- Owner: content-data. Depends on T-02 and T-07. Files: app/data/items.json (new), app/data/build-course.mjs, tests/exam.test.js.
- Current mapped items: S1-GRID 3, S4-COLLAB 4, E-SWITCH 4, E-ENGINEERING 7, S4-PORTFOLIO 8. Target at least 8 each for S1-GRID, S4-COLLAB, E-SWITCH, with at least 2 per objective in the stage.
- The existing exam.test assertion (bank >= 3 per legacy lesson) does not enforce 8. Remaining: add the count test and the items. Blocked on content approval for the new items.
- Acceptance: a new test asserts >= 8 per stage and >= 2 per objective.

### T-09 Legacy entry points: redirect instead of parallel classrooms (A2.1, A2.3, G2, R8)  [DONE]
- Evidence: root index.html has a compatibility script before any legacy code (`#lesson-NN` and `?lesson=NN` redirect to app/academy/index.html#/lesson/NN; `?legacy=1` keeps the old page). app/pilot/index.html redirects to ../academy/index.html unless `?pilot=1`. Both read and write no storage. tests/browser/legacy-entry.cjs passes, including the sha256-per-key check (redirect visit changes no legacy key).
- Note: content/pilot/index.html is still a separate classroom (A2.1 stays PARTIAL until it is handled).

### T-10 Remove scratch page (R7)  [DONE]
- Evidence: app/scorelab/demo.html does not exist. No reference to scorelab/demo in html, js, cjs or mjs files (grep empty). Harness is tests/fixtures/scorelab-harness.html (770 bytes). shell.cjs passes.

### T-11 Full UI pass-through for the ten legacy labs (A5.9-A5.14; REVIEW-A8-R2 section 1)  [DONE]
- Evidence: tests/browser/shell-passthrough.cjs: "11/11 lab pass-through runs passed" covering roll (10), voice (17), melody (19), synth (31), arrangement (36), mix (39), eq (40), dynamics (41), balance (41), sidechain (42), phase (43). Each run: prerequisites seeded, valid solution replayed, UI submit, receipt, reload resume.

### T-12 Lab introduction page (A5.17)  [DONE]
- Evidence: lesson-view.js labIntro (line 55) and shell.js labIntro (line 60) render a "Before you start" section with outcome, evidence, prerequisites, time, devices, objective checklist; Start/Resume labels. tests/browser/shell-backlog.cjs T-12 checks pass on lesson 10.
- Note: the intro text is checked in the browser, not by a node test in labkit.test (no intro generation test found there). Node coverage for intro content is absent.

### T-13 Welcome: optional audio check and first-exercise path (A2.2, A2.6, A3.9; D-4)  [DONE for the welcome check; D-4 OPEN]
- Evidence: app/academy/shell.js welcome page has an optional "Optional audio check" button that plays a labelled synthetic diagnostic tone only after a tap, and "Skip for now". tests/browser/shell-welcome.cjs: no AudioContext before the tap (contextsCreated 0); skip path creates no context and Home offers Continue to lesson 06; no autoplay.
- Not done: the check does not reuse earcheck.js calibration. D-4 is undecided, so no exercise is made audible yet.

### T-14 Mobile outline and notes as sheets with focus return (A2.9)  [DONE (outline and notes sheets; focus return, inert background incl. notes sheet; shell-mobile.cjs, shell-inert.cjs)]
- Owner: shell. Files: app/academy/shell.js, app/academy/index.html (CSS for the sheet), app/academy/lesson-view.js.
- Done: outline sheet on narrow screens with role=dialog, Tab cycling, Escape and focus return (shell.js:147-162); notes sheet (lesson-view.js:19-32); page behind a sheet made inert (shell.js:149-156).
- Acceptance: browser test at 390 and 320: open, tab cycles inside, Escape closes, focus returns to the trigger; no horizontal overflow.

### T-15 Search: full-screen mobile search, facets and scope (A2.10, A7.3, A7.4)  [PARTIAL]
- Owner: search (UI) with shell for the header button. Files: app/search/search.js (facet UI hooks only), app/academy/shell.js (header button and #/search route), tests/search.test.js, tests/browser/shell-ux.cjs, tests/browser/search-scope.cjs.
- Done: search.js facets (stage, track, type, match) and pagination are implemented and tested (search.test 21 passed, now 31 with the scope block).
- Done: scope selector in the full-screen overlay only (All / This stage / This lesson / Notes). search.js `opts.scope` filters hits and facet counts to `scopeStageId` or `scopeLessonId`; `scope:'notes'` searches the learner's notes (one hit per lesson). With no lesson or stage open, stage and lesson scopes return nothing and say so. Node tests: search.test "scope" block. Browser: tests/browser/search-scope.cjs at 390 (the overlay exists only below 561px; the header button is `#qbtn`, which shell-mobile.cjs already checks).
- Remaining: back restores query and result position (code path exists in shell.js SEARCH.pos; no browser assertion for it yet); mobile synonym query recorded (not started); the results page (#/search/...) has no scope selector by design.
- Acceptance: browser test at 390: button opens full-screen, "eq" and "sidechain" return results, back restores query. The scope part is covered by search-scope.cjs; the rest is still to be added to shell-ux.cjs.

### T-16 Lesson 06 objective-to-lab assertion (REVIEW-A8 D3)  [DONE]
- Evidence: tests/course.test.js T-16 (line 272): lesson 06 objectives follow the Score Lab objective order (scope, route, keys, song) and name the scored behaviour. The task named tests/scorelab.test.js as the file; the assertion lives in course.test.js instead. Both run and pass.

### T-17 Mastery note rule (A7.9; decision D-1)  [OPEN, blocked on D-1]
- Owner: shell after the decision. Files: app/academy/shell.js (partsFor, line 95; gate at line 98), app/academy/lesson-view.js (copy), tests/browser/shell.cjs.
- Current: mastery requires a note of at least 20 characters (shell.js:98 `note: ... length>=20`).
- Remaining after D-1: keep the 20-character gate with copy saying so, or remove it from mastery. Add state.test "note is not evidence".
- Acceptance: browser test matches the chosen decision.

### T-18 Exam timer and announcements in real time (A6.11)  [DONE]
- Evidence: tests/browser/exam.cjs clockScenario uses Playwright page.clock: 5-minute and 1-minute announcements fire once at their marks; a resume with less than 5 minutes left does not announce 5; expiry auto-submits at the deadline. exam.cjs passed. exam.test "announceMark" cases pass.

---

## P1

### T-19 Audio copy audit for the pilot (A4.1)  [DONE for manifest, music.js and classroom copy (AUDIO-COPY-INVENTORY.md, pilot-audio.test.js 28 pass); nav-lab.js/engine.mjs labels not inventoried]
- Owner: audio (copy only). Files: app/pilot/index.html and content/pilot copy (text only), app/audio/manifest.json (labels only).
- Current: pilot-audio.test checks pilot labels do not claim authenticity, genre or dembow. docs/academy/AUDIO-COPY-INVENTORY.md inventories the manifest and classroom copy. nav-lab.js and engine.mjs labels are not inventoried.
- Remaining: add the nav-lab.js and engine.mjs labels to AUDIO-COPY-INVENTORY.md, with their roles.
- Acceptance: inventory lists each label; none implies authentic genre material.

### T-20 FL Studio control names against the vendor manual (A3.8)  [OPEN]
- Owner: content-data. Files: new docs/academy/fl-controls.md (docs only). Do not edit docs/academy-research.
- Current: no fl-controls.md. The Image-Line manual was not consulted in this session (no network check attempted).
- Remaining: table of each FL control in lesson 06 and the nav lab, with the manual page and exact label. Flag any name not found; do not rename silently.
- Acceptance: table complete for lesson 06.

### T-21 Audio controls: two variants and position (A4.3, A4.4)  [PARTIAL (variants A/B in manifest, controller tested; UI controls and canonical-shell measurement open; 75471eb)]
- Owner: audio. Files: app/audio/audio.js, tests/audio.test.js, tests/browser/audio.cjs.
- Current: audio.js:11-27 implements variants A/B (`setVariant`) and stereo position (`setPosition`); no UI calls them. Canonical-shell output measurement is still harness-only.
- Acceptance: play/stop/position and two-variant switch tests; browser output measurement for the canonical demo.

### T-22 Notes draft persistence across interruption; bookmark lesson cursor (A7.5, A7.6)  [PARTIAL: bookmark cursor DONE (0f8da95); draft text persistence not tested]
- Owner: portability. Files: app/academy/portability.js, tests/portability.test.js, tests/browser/portability.cjs.
- Current: cursor field on existing bookmarks in portability.js:107-114 (bookmark-cursor.cjs). No browser test of draft text surviving reload; commit 0f8da95 added none.
- Acceptance: text typed, page reloaded, text restored; cursor saved and restored per bookmark.

### T-23 Equivalent retake variants and spaced review (A6.5, A6.10)  [DONE]
- Evidence: exam.js stage forms (formSize, drawForm): a retake avoids the last attempt's items where the bank allows (exam.test T-23 section). review.js spaced intervals INTERVAL_DAYS [1, 3, 7, 14]; review.test T-23: a missed objective reappears after 1 day, injected clock; a later exam removes it. review.test 18 passed; exam.test 46 passed.
- Limit: variants are bank-limited, not a separate approved variant bank (see A6.5 PARTIAL). Retake gating on remediation remains advisory.

### T-24 Portfolio timeline and S4 integration (P1, P2)  [DONE (existing timeline and S4 link; real-browser test cddb531)]
- Owner: portfolio. Files: app/academy/portfolio.js, tests/portfolio.test.js, tests/browser/shell-extras.cjs.
- Current: timeline in app/academy/portfolio.js (timelineOf, lines 50-51; read-only). The S4-PORTFOLIO stage page links to it (shell.js:192).
- Acceptance: timeline lists entries by date; S4-PORTFOLIO stage links to the page; no file contents read.

### T-25 Manual evidence record for arrangement explanation (A5.14, P2)  [DONE]
- Evidence: labs/arrangement.js explanation objective carries `manual: true`, label "manual", "self-reported" (lab-arrangement.test lines 54, 114-117, 184-193). Receipt marks it self-reported. lab-arrangement.test 25 passed.

### T-26 Objective wording: observable verbs (A3.4)  [PARTIAL]
- Owner: content-data. Files: app/data/build-course.mjs, app/data/items.json.
- Done: L45-O2 rewritten ("Export the loop at a second sample rate and compare its file size and spectrum with the original export"). L11-O2 rewritten to a stated rating scale, but still contains "sounds more settled" (kept in SUBJECTIVE_PINNED). course.test T-26 pins the subjective-wording hits; all 157 objectives begin with an action verb.
- Remaining: review the other objectives for observable evidence; reduce the pinned set; add a per-objective evidence-phrase listing as the acceptance asks.
- Acceptance: evidence-phrase listing exists for all 157; the pinned subjective set is empty or justified per objective.

### T-27 Glossary coverage (A3.10)  [OPEN]
- Owner: content-data. Files: app/data/glossary.json, tests/course.test.js.
- Current: 40 of 72 lessons have a term. course.test T-27 pins exactly 32 lessons with none ("source-limited; reported, not padded").
- Remaining: add terms from source for the 32 lessons (the source must support them). The pin then changes deliberately.
- Acceptance: at least one term per lesson for all 72, each with verbatim source text (existing glossary test rules).

### T-28 Transcripts for search (A7.2)  [OPEN]
- Owner: search and content. Files: app/search/search.js, content/video/*.json (text only).
- Current: no transcript field; segments are synthetic text only. search.js has no transcript index.
- Acceptance: search for a phrase in a segment's text returns that lesson. Real video transcripts are EXT (X-5).

### T-29 Motion, reduced motion, zoom, no-op buttons (I4, A2.13, A2.14)  [PARTIAL]
- Owner: tests (browser). Files: tests/browser/shell-ux.cjs.
- Done: shell-ux.cjs "reduced motion: transitions set to 0s" (progress bar, shell-ux.cjs:197); reduced motion on the outline sheet (shell-ux.cjs:235-244); 200% zoom proxy at 640x480, deviceScaleFactor 2, no horizontal overflow (shell-ux.cjs:245-268); no-op audit on the main routes (shell-ux.cjs:269).
- Remaining: a click sweep that covers every route (the no-op audit covers main routes; labs-sweep.cjs covers lab controls).
- Acceptance: all three checks added to shell-ux.cjs and passing.

### T-30 Lab negative paths: incomplete form, stale mapping, concurrent edits (A5.18)  [DONE, with caveat]
- Evidence: tests/browser/shell-negative.cjs 5/5 scenarios pass (header describes cross-tab N5/N5b and corrupt-progress cases; scenario list read from the header, not each scenario re-read). labkit.test: draft conflict on save (compare-and-set on revision; conflict archived, not applied); unscorable on missing objective and throwing model. Browser tests/browser/labkit.cjs stale banner and unscorable paths pass.
- Caveat: an explicit "incomplete form gives a message and no receipt" check was not confirmed by name in this session.

### T-31 Music IndexedDB live inventory (A1.7)  [DONE (tests/browser/music-inventory.cjs; present, not run on 2026-12-10)]
- Owner: state. Files: app/academy/portability.js, tests/browser/portability.cjs.
- Done: portability.js reads `producer-academy-music` tracks (MUSIC_DB constant) and exports metadata only ("audio excluded", checksum). portability.test "music metadata: store missing -> empty library; open/read failures and timeout reported".
- Done: tests/browser/music-inventory.cjs seeds a `producer-academy-music` database and checks that status and export carry metadata only, never blobs.
- Acceptance: browser test passes.

### T-32 Accessible result announcements (A2.12, I5)  [DONE (exam, lab result, receipt and Master over-limit announcements; announcements.cjs 10aa46c)]
- Owner: scorelab. Files: app/scorelab/labkit.js, tests/browser/labkit.cjs.
- Done: results section and notice have role=status and aria-live=polite (labkit.js:169, 171).
- Remaining: confirm the score announcement on Submit does not move focus mid-edit (browser assertion); meter limit announcements (none implemented).
- Acceptance: labkit.cjs asserts the live-region text on Submit and focus unchanged; meter limit announcement added.

### T-33 Module readiness checklist and applied project on the stage page (A2.7)  [DONE, with caveat]
- Evidence: shell.js stagePage builds a readiness checklist (all lessons mastered, stage exam passed, each prerequisite complete). shell-backlog.cjs T-33 checks pass.
- Caveat: the checklist lists lesson and exam status, not each performance evidence item. The applied-project block is absent (A2.7 stays PARTIAL for that).

### T-34 Worked example in locked previews (A2.11)  [DONE]
- Evidence: shell.js workedPreview(s) (line 170) picks one lesson worked text that contains no answer key of the stage, rendered as `.worked-preview`. shell-backlog.cjs T-34: a locked stage shows exactly one worked example; no answer keys (checked in the same run). Overflow checked at 320/390/1280.

### T-35 Content rollout per stage (A3.6, A3.7, A3.11, A3.12, A3.13; A9)  [OPEN]
- Owners per batch: S1-LOOP/S2-*; S3-*; S4-*; electives (E-*). Files per batch: app/data/stages/<stage>.* (partial files, introduced by T-02). Each stage needs: worked case, hear-and-predict where audio is labelled as a fixture, one practical with a different fixture, one scored failure, two valid solutions, and an objective-to-item matrix.
- Current: 61 of 72 lessons have no practical. Content not started in this session.
- Blocked on content approval (T-02, T-07) and D-3 for item counting.
- Acceptance per batch: course.test, stage-specific lab tests, browser route run at 320/390/1280, and an A8 re-review that writes a new REVIEW file (reads only).

---

## Decisions

- D-1 (T-17): keep the 20-character note as a mastery requirement, or treat it as reflection only. Research (progress.md rule 5) says reflection, not evidence. OPEN.
- D-2 (T-04): which lesson carries the balance lab, 41 or 43. DECIDED: 41. Implemented: course.json lesson 41 labs `["dynamics","balance"]`.
- D-3 (T-07): may items with approval "unreviewed" count toward mastery. Research says only approved items count. OPEN. Grading unchanged.
- D-4 (T-13): may a labelled synthetic technical fixture serve as the first audible exercise. Research allows synthetic only for explicitly labelled technical training. OPEN. The welcome check uses a labelled synthetic tone only after a tap; no exercise is audible yet.

---

## EXTERNAL BLOCKERS (do not fabricate; do not work around)

- X-1 M4, forged legacy lab receipts pass the lab gate. Needs server-side attestation or a grading service. Client-side checks reduce but do not remove this (STATUS.md).
- X-2 M5, answer keys are in curriculum.json and the bank (all 72 lessons). Needs a grading service.
- X-3 A4.5, licensed or original musical assets and producer listening approval.
- X-4 A6.9, independent human review of distractors.
- X-5 I1 and A7.2, verified real video media and real transcripts, plus a human `verified: true` flag. Current segments are synthetic and unverified.
- X-6 A5.15, listening validation of ear checks on real devices.
- X-7 R3 and A2.12, physical iOS Safari and Chromebook runs; screen-reader runs.
- X-8 R4, producer listening review.
- X-9 R5, rights and public payload approval; release authorisation. No release without it.
- X-10 R6, authenticated CertMaster behaviour. Research evidence is not a claim of current CertMaster behaviour.
- X-11 R1, deployment verification (no deployment permitted).
- X-12 User-specific data migration with real learner records (not tested here).
- X-13 Original Work ZIP: private and not supplied; not inspected.
- X-14 Research gaps owned by Work/HQ (evidence screenshots, FL native validation, wireframe fidelity).
- X-15 Content approval for new items (T-02, T-07, T-08, T-35). Authoring of approved items needs a human approver; "unreviewed" items are not approved content.

### T-27 note (2026-12-10, Haiku trial, reverted)
- A trial added 15 lecture-derived terms (lessons 18, 29, 33, 41, 42, 46, 61, 65, 66, 69, 70), lifting coverage 40 to 51 of 72. It was NOT kept: course.test.js deliberately pins coverage to what the strict generator rule (`<Term> is|are|means|refers to`) supports, and a rebuild via build-course.mjs would drop the entries.
- To raise coverage: decide whether looser definition verbs are acceptable, change the generator regex and the pins together, then rebuild. Lesson 10 has six defined terms in content/pilot lessons.json (not curriculum.json). 20 lessons have no defining sentence at all and need authored content (X-15).
