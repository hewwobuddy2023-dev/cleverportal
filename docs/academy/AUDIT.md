# Academy acceptance audit (branch claude/academy-slice, HEAD a13731e)

Method: read AGENTS.md, SPRINT_NOW.md and academy-research/{curriculum,interface,progress,labs-and-assessment,implementation,evidence-checkpoints,decisions}.md; ran `node tests/{run,state,course,scorelab,exam,portability}.test.js` (all pass: 28/24/14/29/14/9) and node one-liners on app/data/course.json and curriculum.json. Browser tests (tests/browser/*.cjs) were NOT re-run in this audit (starting a local server was denied); browser claims below rely on docs/academy/REVIEW-A8.md and are marked "(A8)". Nothing here is a fabricated pass.

Status key: DONE, PARTIAL, MISSING, EXT (external blocker).

## Measured data facts
- course.json: 72 lessons, IDs 01..72 contiguous and unique, each with stageId; 4 semesters (SEM1-4); 22 stages (15 core S1..S4, 7 electives E-*); each of 72 lessons in exactly one stage; totals 4335 min (2910 core / 1425 elective). Objectives per lesson 2-4 (155 total), all with id Lnn-On + text. Aliases >=3 for every lesson.
- course.json lessons carry NO questions, practice or checkpoints; those live in root curriculum.json (242 lesson checks: 59 lessons x3, 13 lessons x5; 33 exam-only items; 0 questions carry objectiveId; 0 lessons have an item bank beyond that). Stage exam banks derived at runtime: 3 to 24 items (S1-GRID 3, S4-COLLAB 4, S1-SETUP 10 ...).
- Labs: course.json maps 10 legacy labs (roll 10, voice 17, melody 19, synth 31, arrangement 36, mix 39, eq 40, dynamics 41, sidechain 42, phase 43). Score Lab (objective-level) exists for lesson 06 only (`SCORELAB={'06':'sl-nav'}` in app/academy/shell.js). app/scorelab/labs/ is empty.
- Glossary populated in 10/72 lessons, headings in 10/72. 18/72 lessons have a `demo`. All 72 have resources (incl. YouTube IDs), worked, misconception, lecture, assignment.
- Search: self-title search finds all 72 lessons; synonyms (eq, sidechain, bpm, midi, LUFS, stems, aliasing, cadence) return hits; "dembow" 2 hits. Tests assert no answer keys in snippets.
- Video schema (app/contracts/video.schema.json) exists but NO video segment data, no checkpoints, no player code anywhere.
- Canonical shell loads no audio code (A8 6). Audio exists only in app/pilot (music.js/nav-lab.js), not wired.

## Criteria table

| # | Requirement (source) | Status | Evidence / gap |
|---|---|---|---|
| **Governance** |
| G1 | Work in integration branch/child branches; main/research immutable; no release; no publication (AGENTS, SPRINT) | DONE | Branch claude/academy-slice; docs/academy/BASELINE.md/STATUS.md; nothing merged |
| G2 | Preserve existing routes, lesson IDs, raw progress, attempts, backups, music files | PARTIAL | IDs stable (verified); legacy keys byte-identical after preview/import (state tests, A8). Legacy root index.html and app/pilot still separate; pilot not redirected (STATUS) |
| G3 | Research docs unmodified | DONE | docs/academy-research untouched since baseline (not diff-verified here; no commits touching it in log head) |
| G4 | Journal exact commits/failures/tests; verify remote pushes; unique journals (AGENTS) | PARTIAL | STATUS.md/BASELINE.md exist; coordination/journals present; remote SHA not verified here |
| G5 | Record actual usage only if observable | DONE | STATUS says telemetry unavailable |
| **A0 baseline** |
| A0.1 | Source, deployed, rollback SHA, archive lineage, dependency inventory | DONE | docs/academy/BASELINE.md |
| A0.2 | Reproducible test baseline | DONE | tests/run.js 28 pass |
| **A1 state** |
| A1.1 | Additive canonical adapters, versioned evidence (source schema/origin, attemptId, objective/rubric/item version, method, outcome, ts) | DONE | app/state/canonical.js ev(); tests/state.test.js |
| A1.2 | Read-only inventory then migration preview with imported/duplicate/recheck/unresolved counts | DONE | previewMigration; state tests; A8 pass 2 |
| A1.3 | Raw snapshot/backup, stage-then-promote with readback, rollback leaves legacy intact | DONE | stageAndPromote, rollback test |
| A1.4 | Malformed/oversized/quota/repeat/mixed imports, unknown IDs, interrupted writes, bytes unchanged on failed write | PARTIAL | corrupt, repeat, unknown IDs, quota covered in state/portability tests; cross-tab edits and older/current draft conflict untested; no explicit interrupted-write test found |
| A1.5 | Dedup by origin+attempt+content hash; preserve conflicting drafts | PARTIAL | dedup done (ev id); draft-conflict preservation not demonstrated |
| A1.6 | Inventory v1-v4 reader keys, lab receipts, pilot quizzes/notes, w01 practice | PARTIAL | reader v4 + lab receipts verified (A8); pilot (`producer-academy-pilot-v1`), w01 practice, reader bookmarks/tabs keys not verified end to end (A8 "not verified") |
| A1.7 | Separate music IndexedDB inventory/export; never export audio by default | PARTIAL | portability.js never exports audio; IndexedDB `producer-academy-music` metadata inventory/export not implemented |
| A1.8 | Crosswalk: historical pass kept, mastery only where equivalence approved; changed bank/criteria -> targeted recheck | PARTIAL | signatures on lesson/exam banks cause stale/recheck (exam.test stale draft, state tests); no per-objective crosswalk because questions have no objectiveId |
| A1.9 | Resume: deep link wins, reason exposed, last meaningful activity only if eligible | PARTIAL | resolveResume done+tested; legacy `last` ignored (A8 D5); shell home shows next required lesson, reason text present |
| A1.10 | Export versioned envelope with histories, notes, bookmarks, drafts; required vs elective % separated | PARTIAL | export/import envelope DONE (portability.test); drafts (lab/exam) inclusion unverified; elective % separation shown? progress() exists, unverified in UI |
| A1.11 | Phone: oversized/quota messages shown in context | PARTIAL | status messages exist; no browser quota test |
| **A2 shell** |
| A2.1 | One canonical entry/reader; no duplicate classrooms | PARTIAL | app/academy canonical; root index.html (v6) still ships with banner linking both; app/pilot and content/pilot classroom remain. Three UIs still live |
| A2.2 | First visit to first audible/guided exercise directly | PARTIAL | home shows next required lesson (06) with no audible exercise (no audio in shell); no welcome/setup screen with audio check |
| A2.3 | Deep links #/lesson/NN, #/exam/ID, #/progress, #/notes; back/forward; legacy deep links preserved | PARTIAL | hash routes DONE (shell.cjs); legacy `?lesson=`/reader-v6 deep-link redirects not implemented |
| A2.4 | Continue + reason; outline with current location; semester/module outline | DONE | shell home, outline by semester/stage |
| A2.5 | Persistent progress summary, required vs elective | PARTIAL | pct() core only; elective completion display unverified |
| A2.6 | Welcome/setup screen: experience selector, first guided project, optional audio check | MISSING | no such screen |
| A2.7 | Module screen: breadcrumb, outcome, applied project, core/optional status, readiness checklist | PARTIAL | stage block lists lessons; no dedicated module/stage page, breadcrumb, readiness checklist |
| A2.8 | Lesson: measurable objectives visible, Learn/Try/Check/Reflect in one flow, previous/continue | PARTIAL | lesson-view.js has Learn/Try/Check/Reflect/Sources tabs, objectives list; no prev/next buttons verified; no notes rail |
| A2.9 | Mobile: outline/notes as sheets with focus return; no fixed rails | PARTIAL | outline is a details tree; no sheet/focus-return; ~70 tab stops (A8 D6) |
| A2.10 | Header search button/full-screen on phone; back restores query | PARTIAL | #q field always visible; search page route; restoring query/position unverified |
| A2.11 | Gate by stage prerequisites; locked deep link explained; preview of locked stage allowed | PARTIAL | gating DONE (A8 3); locked preview (description + worked example) MISSING; electives preview before prerequisites MISSING |
| A2.12 | Keyboard everywhere; focus to new heading; skip link; announce results with live region | PARTIAL | skip link + heading focus DONE (A8); only 6 aria-live/reduced-motion refs total; no `prefers-reduced-motion` CSS |
| A2.13 | 320px no horizontal scroll; 390px usable; 1280; 200% zoom | PARTIAL | 320/390/1280 DONE (A8); 200% zoom and ChromeOS not tested; sticky bar fixed |
| A2.14 | No auto-play, no no-op buttons, lazy media, fallback with source link | PARTIAL | no audio at all; fallback/link coverage unchecked |
| **A3 content** |
| A3.1 | All 72 IDs exactly once in stage crosswalk | DONE | verified; tests/course.test.js |
| A3.2 | Four semesters, stage prerequisites, acyclic, missing/cyclic fail validation | DONE | course.json; course.test.js validation (14 pass) |
| A3.3 | Stage graph matches curriculum.md table | PARTIAL | counts/IDs match; S1-HARM order lists 10,11,12,07,08,09 (spec 07..12): verify intentional (legacy sequence); parents per spec assumed, not diffed line by line |
| A3.4 | Every lesson has measurable objectives with verb + one observable evidence | PARTIAL | 2-4 objectives each; verb variety includes non-verbs ("On", "In", "For", "Then", "Do", "Aim"); ~ "Ask/Keep/Aim" not observable -> needs rewrite pass |
| A3.5 | Objective-to-assessment matrix (each objective maps to quiz item, lab or practical) | MISSING | questions have no objectiveId; shell scores quiz as lesson-level; L06-O1/O2 do not match lab (A8 D3) |
| A3.6 | Lesson template: worked case, hear-and-predict, transfer at different key/tempo, reflection, provenance | PARTIAL | worked, misconception, assignment, reflect, resources exist for all 72; hear-and-predict only on 18 demos; transfer only via Score Lab for 06 |
| A3.7 | First deliverable: S1-SETUP/GRID/PITCH/HARM independently testable with alt when video unavailable | PARTIAL | content present; per-stage labs/practicals mostly legacy; no video fallback text since no video integration |
| A3.8 | Real FL control names; no fabricated screenshots | PARTIAL | fl-studio.md research + FL C5=60 test; control-name verification vs vendor manual not audited |
| A3.9 | Practical-first start (setup demo and audible 4-bar result before advanced theory) | PARTIAL | order is correct (S1-SETUP first) but no audible result; no setup demo |
| A3.10 | Glossary/headings/transcripts for search | PARTIAL | glossary 10/72, headings 10/72, no transcripts |
| A3.11 | Each new stage: worked case, different practical fixture, scored failure, alt solutions | PARTIAL | only S1-SETUP (06) |
| A3.12 | Direct monitoring/buffer taught in 45; ref analysis tooling kept optional/separate | PARTIAL | lesson 45 content exists; not audited for specifics |
| A3.13 | Elective rules: open once parent complete, never block core; preview before | PARTIAL | electives excluded from core pct and gating (shell); preview MISSING; elective exam awards own completion verified by exam.test? unverified |
| **A5 Score Lab** |
| A5.1 | Objective-level scoring, plain feedback, retry, resume (lesson 06) | DONE | app/scorelab/scorelab.js, 29 tests, A8 pass 1 |
| A5.2 | 30/30/20/20 weights for FL navigation | DONE | scorelab.test.js |
| A5.3 | Observed vs expected separate; accepted alternatives; partial credit; critical failures | DONE | scorelab tests; A8 |
| A5.4 | Stale after edit; previous attempts kept with rubric version; Reset | DONE | scorelab tests |
| A5.5 | Two retry modes (adjust, equivalent transfer task with altered tempo/key/routing) | PARTIAL | adjust DONE; transfer fixture seed in scorelab (test "transfer solved flow") DONE for nav lab only |
| A5.6 | Scoring contract fields (labId, rubricVersion, fixtureHash, attemptId, stateRevision, observed/expected/points/feedbackCode, critical, status) and `unscorable` | DONE | per LABKIT/test "schema 3 receipts"; unscorable handling in kit spec |
| A5.7 | Old receipts preserved/versioned | DONE | test "legacy receipts schema 1/2 readable; schema 3 versioned" |
| A5.8 | Pass requires each objective met or marks critical; no pass with failed objective | PARTIAL | partial routing critical added; A8 D2 addressed only for bass routing; labkit rule "every objective >=50%" not yet implemented (kit absent: app/scorelab/labkit.js does not exist) |
| A5.9 | Labs: piano roll (40/30/30) | MISSING | no Score Lab; legacy lab `roll` only |
| A5.10 | Sub envelope (35/35/30) | MISSING | legacy `synth` only |
| A5.11 | Mixer (35/25/25/15) | MISSING | legacy `mix` |
| A5.12 | EQ (40/40/20) | MISSING | legacy `eq`; note `eq-diagnosis` lab in PRIMARY map |
| A5.13 | Balance (40/40/20) | MISSING | legacy `dynamics`/`phase` not mapped |
| A5.14 | Instrumental arrangement (30/30/20/20, 20 manual) | MISSING | legacy `arrangement`; manual-evidence path absent |
| A5.15 | Ear checks: calibration/repeat, matched level, transcript fallback; no competence from reading text | MISSING | no ear-check implementation (EXT part: listening validation) |
| A5.16 | Score Lab never starts audio; optional preview only on explicit button | DONE (trivially) | no audio |
| A5.17 | Lab intro, workspace tabs, results at heading, sticky bar with safe-area | PARTIAL | results/focus DONE; intro page ("device supports all actions", time estimate) not verified; task/tool tabs unknown |
| A5.18 | Negative paths: unsupported audio, failed asset fetch, corrupted progress, concurrent edits | PARTIAL | corrupted progress tested; others untested |
| **A6 assessment** |
| A6.1 | Stage exams from item bank, briefing, timer, navigator, flag, review, submit warning | DONE | exam.js; exam tests; A8 3 |
| A6.2 | Pass threshold 85%, strict mastery preserved | PARTIAL | run.js has 85% boundary; exam.js threshold use assumed, A8 shows pass |
| A6.3 | Item fields (itemId, objectiveId, version, difficulty, stimulusId, rationale per alternative, misconception, remediationLink, provenance, approval) | MISSING | items have only q/correct/options/explanation; no itemId/objectiveId/version/approval |
| A6.4 | Objective coverage requirement, not global average | MISSING | exam results have per-lesson gaps, not per-objective coverage |
| A6.5 | Equivalent retake variants; retry gated on remediation | PARTIAL | reseeded shuffle only; retake not gated (advisory) |
| A6.6 | Only approved items count; signatures include item versions; stale invalidation | PARTIAL | content-hash signatures + stale archive DONE; no approval state |
| A6.7 | Exam pass status persisted/visible to returning learners; results survive reload | MISSING | A8 D4 |
| A6.8 | Small banks: S1-GRID (3), S1-SETUP 10, S4-COLLAB 4 | PARTIAL | below sensible coverage for 3-4 item stages; minutes policy |
| A6.9 | Distractor quality / question-to-objective alignment review | MISSING | curriculum.json has 3 options per check; independent review (A8-style) not recorded |
| A6.10 | Review/remediation queue, missed-objective retest, spaced revisit | PARTIAL | per-lesson remediation links DONE; review queue screen MISSING |
| A6.11 | Exam 5/1 minute announcements, time expiry auto-submit | PARTIAL | code present (announceMark, tick); real-time unverified (A8, STATUS) |
| A6.12 | Exams withhold answers until submission; attempt draft resume; stale draft archived | DONE | exam.test |
| **A7 discovery/portability** |
| A7.1 | Global search over headings, objective aliases, glossary; exact term before synonyms; no answer keys | DONE | search.js, course.test (14); queries above |
| A7.2 | Transcripts indexed | MISSING | no transcripts |
| A7.3 | Search facets/scope (lesson, objective, glossary); results with lesson and objective context; open target | PARTIAL | results show lesson+objective; facets/scope selector MISSING |
| A7.4 | Common-synonym search from mobile and desktop | PARTIAL | desktop unit-level; mobile browser run not recorded |
| A7.5 | Notes: per lesson, editor kept across interruptions, linked to exact lesson, archived unresolved targets | PARTIAL | #/notes list, filter, edit; draft-persist across interruption and unresolved-target archive unverified |
| A7.6 | Bookmarks add/edit/delete; saved cursor | PARTIAL | add/update/delete in portability.js; lesson-position cursor MISSING |
| A7.7 | Import review with errors, accessible status | DONE | previewImport/applyImport; portability.cjs |
| A7.8 | Progress screen: studied vs passed vs optional, attempts retained | PARTIAL | mountProgress exists; distinction labels unverified |
| A7.9 | Notes are not evidence of performance | DONE | state/lessonEvidence keeps note separate (note counts only as reflection part of "mastered"; design review needed: note is required for mastery in lesson-view) -> see gap |
| **A4 audio** |
| A4.1 | Audit/label diagnostic fixtures; stop presenting synthetic pulse as authentic dembow | MISSING | app/pilot/music.js unaudited/unlabelled; not touched; shell has no audio |
| A4.2 | Single audio lifecycle owner; stop on navigation/pagehide/visibility; release contexts | PARTIAL | nav-lab stopAudio exists; no global owner, no pagehide/visibility handling in repo |
| A4.3 | Playback controls: play/stop, two variants, position; works without gesture dependency | MISSING | |
| A4.4 | Measure actual browser audio; no oscillators after stop | MISSING | tests/browser/labs-audio.js targets legacy labs only |
| A4.5 | Musical replacements with rights and producer approval | EXT | licensed assets/producer listening |
| A4.6 | Asset manifest with role (fixture / demo / reference), rights, provenance | MISSING | no manifest file |
| **Instructional controls** |
| I1 | Video segments with objective, start/end, verified, checkpoints, fallback activity | MISSING | schema only; no data/player/checkpoint UI; 72 lessons have YouTube links as plain resources |
| I2 | Evidence checkpoints doc (provenance links) | DONE (doc) | docs/academy-research/evidence-checkpoints.md is research provenance; app does not surface source/provenance per lesson beyond resources |
| I3 | Reference-product claims vs unknown CertMaster mechanisms labeled | PARTIAL | decisions honoured; no in-app wording audit |
| I4 | Motion only for state/audio change; reduced motion | PARTIAL | no `prefers-reduced-motion`; minimal animation |
| I5 | Meters: numeric text, announce limits | PARTIAL | Score Lab shows dBFS text; limit-announcement unverified |
| **Portfolio / S4** |
| P1 | Portfolio screen: timeline, rubric, revision checklist, local filenames, share-free | MISSING | lessons 48/72 content only |
| P2 | Manual/rubric (human) evidence method for compose/arrangement | MISSING | no manual-evidence UI |
| **Release gates** |
| R1 | Exact source/deploy/rollback SHAs; build vs URL verification | PARTIAL | BASELINE has SHAs; deploy verification EXT (no deploy permitted) |
| R2 | Fresh and migrated learners complete loop (fail, revise, pass, reload) | DONE for lesson 06 | A8 passes 1-2 |
| R3 | Desktop 320/390 emulation, keyboard | DONE (A8) | physical iOS Safari/Chromebook EXT; screen reader EXT |
| R4 | Producer listening review | EXT | |
| R5 | Asset rights/public payload approval; no release without approval | EXT | release auth |
| R6 | Authenticated CertMaster behavior | EXT | not available; research only |
| R7 | scratch pages removed before release (exam-demo, portability-demo, scorelab/demo) | MISSING | still present |
| R8 | Legacy `app/pilot` entry points at canonical shell | MISSING | STATUS |

## Prioritized backlog (parallel-safe; ownership = files the task may write)

Shared rule: only the named owner edits listed files; read-only on everything else. Contracts first: P0-1 below must land before P1 lab tasks.

### P0
1. LABKIT (owner: scorelab) - create `app/scorelab/labkit.js` (+ `tests/labkit.test.js`) implementing docs/academy/LABKIT.md: sessions, drafts, stale, revise/transfer, receipts, and the "every objective >= 50% unless critical" pass rule (closes A5.8/A8 D2). Refactor `app/scorelab/scorelab.js` to a def under `app/scorelab/labs/nav.js`. Owns: app/scorelab/** only.
2. Objective-to-evidence mapping (owner: content-data) - add `objectiveId` + `itemId` + `version` to every one of 242 + 33 items via new `app/data/items.json` and builder extension in `app/data/build-course.mjs`; fix L06-O1/O2 to match lab scoring; rewrite non-verb objectives (list via verb scan). Owns: app/data/**, tests/course.test.js (new assertions: each objective has >=1 item/lab/practical).
3. Exam objective coverage + persisted result (owner: exam) - per-objective coverage gate, persist last result/pass status, remediation-gated retake, larger banks for S1-GRID/S4-COLLAB. Depends on #2. Owns: app/academy/exam.js, tests/exam.test.js, tests/browser/exam.cjs.
4. Audio lifecycle + manifest (owner: audio) - new `app/audio/lifecycle.js` (single owner: stop on route change/pagehide/visibilitychange, close contexts), `app/audio/manifest.json` (role: fixture/demo/reference, rights, provenance), relabel app/pilot/music.js diagnostics as "technical fixture, not dembow". Tests incl. browser oscillator count. Owns: app/audio/**, app/pilot/music.js, tests/audio*.js.

### P1 (after P0-1 contract; each lab independent)
5-10. One Score Lab per file, each with two valid solutions and negative tests, in `app/scorelab/labs/<id>.js` + `tests/lab-<id>.test.js`: piano roll (lesson 10, 40/30/30), sub envelope (31, 35/35/30), mixer (39, 35/25/25/15), EQ (40, 40/40/20), balance (41/43, 40/40/20), arrangement (36, 30/30/20/20 with manual evidence flag). Registration in shell.js is done by the shell owner (#11), not lab agents.
11. Shell wiring (owner: shell) - SCORELAB map -> multi-lab, welcome/setup screen with optional audio check, stage/module page with breadcrumb + readiness checklist, locked-stage/elective preview, previous/next, outline collapse of non-current stages (A8 D6), search-button/overlay with query restore, sheets with focus return, legacy deep link redirects from root index.html and app/pilot, resume using legacy `last`. Owns: app/academy/index.html, shell.js, lesson-view.js. Also remove scratch demo pages (R7) and add reduced-motion CSS.
12. State gaps (owner: state) - interrupted-write, cross-tab, draft-conflict, pilot/w01/bookmark-key migration fixtures, music IndexedDB metadata inventory (separate export), draft inclusion in envelope. Owns: app/state/**, app/contracts/storage.js, tests/state.test.js.
13. Discovery (owner: search/portability) - search facets/scope, transcript/headings/glossary coverage (populate glossary/headings for the 62 empty lessons in coordination with #2 data), notes interruption persistence, bookmark cursor, elective vs required progress display. Owns: app/search/**, app/academy/portability.js, tests/{course,portability}.test.js. Glossary data edits go via app/data (owner #2).
14. Video segments (owner: media) - `content/video/segments.json` validated against app/contracts/video.schema.json, checkpoint UI component `app/academy/video.js`, text fallback activity per segment; only verified links. Marked unverified until `verified` set by a human. Owns: content/video/**, app/academy/video.js.
15. Portfolio + manual rubric (owner: portfolio) - `app/academy/portfolio.js` for S4-PORTFOLIO and manual evidence method. Owns that file + tests.

### P2
16. Content rollout (A9) per stage batches with different practical fixtures, hear-and-predict, transfer variants; owners per stage group: S1-LOOP/S2-*, S3-*, S4-*, electives; write only `app/data/stages/<id>.*` partials (introduce partial-file layout in #2 first to avoid conflicts).
17. Independent A8 re-review after each batch (reads only; writes docs/academy/REVIEW-*.md).

### External blockers (do not fabricate)
Producer listening approval, licensed/original musical assets, authenticated CertMaster evidence, physical iOS Safari/Chromebook, screen reader runs, release authorization/deployment verification, user data migration, Work ZIP.

## Caveats
- Browser tests not re-run here; browser-based statuses rely on A8 review. Unit tests re-run and passing.
- "DONE" for Score Lab applies only to lesson 06, not the full rollout.
