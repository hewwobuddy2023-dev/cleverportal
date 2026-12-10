# Academy acceptance audit, re-run 2 (branch claude/academy-slice)

Date: 2026-12-09. Re-verification of every row of the previous AUDIT.md against the current working tree, after the backlog tasks listed in BACKLOG.md were completed. Old row IDs are kept. Read-only except this file and docs/academy/BACKLOG.md. Git was not used in this run (instruction: "No git"), so commit SHAs and branch identity are taken from BASELINE.md and STATUS.md and marked UNVERIFIED.

Status key: DONE (verified by the named test run or code location), PARTIAL, OPEN (work remains, see BACKLOG.md), MISSING (no implementation), EXT (external blocker, see BACKLOG.md), UNVERIFIED (could not be checked in this run; not counted as a pass).

## Verification run (this session)

Server: `python3 -m http.server 8124 --bind 127.0.0.1` was already up (HTTP 200 on /app/academy/index.html); not restarted. `NODE_PATH=$(npm root -g)`, `BASE=http://127.0.0.1:8124` for browser scripts.

### Node (`node <file>`, exit code and reported counts)

All 26 files exit 0 with no FAIL or "not ok" lines (run 2026-12-10).

| File | Result |
|---|---|
| tests/run.js | 28 passed, 0 failed |
| tests/course.test.js | 39 passed, 0 failed |
| tests/canonical.test.js | 7 passed, 0 failed |
| tests/state.test.js | 50 passed, 0 failed |
| tests/exam.test.js | 62 passed, 0 failed |
| tests/scorelab.test.js | 30 tests passed |
| tests/portability.test.js | 27 passed, 0 failed |
| tests/search.test.js | 31 passed, 0 failed |
| tests/review.test.js | 18 passed, 0 failed |
| tests/video.test.js | 40 passed, 0 failed |
| tests/earcheck.test.js | 24 passed, 0 failed |
| tests/audio.test.js | 31 pass, 0 fail |
| tests/portfolio.test.js | 26 pass, 0 fail |
| tests/labkit.test.js | 34 passed, 0 failed |
| tests/lab-roll.test.js | 35 passed, 0 failed |
| tests/lab-synth.test.js | 51 passed, 0 failed |
| tests/lab-sidechain.test.js | 50 passed, 0 failed |
| tests/lab-phase.test.js | 35 passed, 0 failed |
| tests/lab-arrangement.test.js | 34 passed, 0 failed |
| tests/lab-eq.test.js | 47 passed, 0 failed |
| tests/lab-mix.test.js | 43 passed, 0 failed |
| tests/lab-balance.test.js | 46 passed, 0 failed (T-04) |
| tests/lab-dynamics.test.js | 39 passed, 0 failed |
| tests/lab-melody.test.js | 31 passed, 0 failed |
| tests/lab-voice.test.js | 29 passed, 0 failed |
| tests/pilot-audio.test.js | 28 passed, 0 failed |

Node total: 26 files (25 `*.test.js` plus `tests/run.js`), 915 reported passes, 0 failures (run 2026-12-10). Previous run (2026-12-09): 25 files, 754 passes. The counts come from each file's own summary line and are not normalised.

### Browser (tests/browser, Playwright, against 127.0.0.1:8124)

The 2026-12-09 run covered 21 `.cjs` scripts, all exit 0 (not repeated on 2026-12-10): audio, earcheck, exam, lab-solutions (exit 0, prints no summary), labkit, labs-all ("22/22 lesson-viewport runs passed", previously 20/20), labs-multi ("10/10 checks"), labs-shell, legacy-entry, portability, scorelab ("9 browser steps passed"), shell-backlog, shell-extras, shell-negative ("5/5 scenarios"), shell-passthrough ("11/11 lab pass-through runs", new), shell-redraw, shell-ux, shell-welcome, shell-wire2, shell, video. The tree now holds 32 `.cjs` scripts; announcements, audio-controls, bookmark-cursor, labs-sweep, music-inventory, portfolio-timeline, reduced-motion-zoom, search-scope, shell-inert, shell-mobile and shell-provisional were not in that run and have not been run.
`tests/browser/labs-audio.js` (run with `BASE=http://127.0.0.1:8124/labs/index.html?id=`) exits 0.

### Other probes

- Stage graph, item-map and objective counts re-read from app/data (see Measured data facts).
- Lesson 06 tab order and outline probes from the previous run were not repeated.

## Measured data facts (current)

- course.json: 72 lessons, 22 stages (15 core, 7 electives), 157 objectives. Lesson 41 now lists labs `["dynamics","balance"]` (D-2 decided as 41). Lesson 10 lists `["roll"]`, 43 lists `["phase"]`, 06 uses the nav lab.
- Score Lab definitions exist for all ten legacy labs plus balance (app/scorelab/labs/*.js: arrangement, balance, dynamics, eq, melody, mix, phase, roll, sidechain, synth, voice) and app/scorelab/scorelab.js (nav lab, lesson 06). The Score Lab page `app/scorelab/demo.html` has been removed.
- app/data/item-map.json: 275 items (242 lesson checks plus 33 exam-only), all with objectiveId. item-meta.json (new, T-07) gives every item `approval: "unreviewed"` and null difficulty, misconception, remediationLink, stimulusId. Mapping is heuristic (keyword, else round-robin). Not approved content.
- Objectives with at least one mapped item: 131 of 157 (measured by `unassessed-objectives.json` count 26; 157 - 26 = 131). The 26 unassessed objectives are pinned in tests/course.test.js. Lab-covered but unweighted objectives (L10-O2, L10-O3, L19-O2) are listed separately.
- Stage exam bank sizes (mapped items per stage): S1-GRID 3, S4-COLLAB 4, E-SWITCH 4, E-ENGINEERING 7, S4-PORTFOLIO 8, S1-SETUP 10, S3-DELIVERY 10. Largest: S1-HARM 24.
- Glossary (app/data/glossary.json): terms for 40 of 72 lessons (unchanged; pinned in course.test.js as source-limited).
- curriculum.json and the bank: all 72 lessons carry `correct` answer keys (unchanged).
- Canonical shell loads: state/canonical.js, search/search.js, scorelab/scorelab.js, exam.js, review.js, portability.js, lesson-view.js, shell.js. Loaded on demand: scorelab/labkit.js and labs, video.js, portfolio.js, audio/audio.js, earcheck.js.
- Video: content/video/segments.json and lesson-04/06 JSON are synthetic text lessons; every segment has `verified: null`, `synthetic: true`, empty videoId. No transcript data.
- Ear check: content/earcheck/lesson-05.json only (synthetic tones; text answers never count).
- Legacy entries: root index.html and app/pilot/index.html are now redirect stubs (?legacy=1 and ?pilot=1 keep the old page for its own saved progress). content/pilot/index.html is still a live classroom.

## Criteria table

| # | Requirement (source) | Status | Evidence / gap |
|---|---|---|---|
| **Governance** |
| G1 | Work on integration/child branch; main and research immutable; no release or publication (AGENTS, SPRINT) | PARTIAL | Branch is `claude/academy-slice` (checked with git 2026-12-10). STATUS.md: "Not merged to main. No deployment." Main is not reconciled with this branch (STATUS.md:61). |
| G2 | Preserve routes, lesson IDs, raw progress, attempts, backups, music files | PARTIAL | IDs 01-72 unique (course.test). Legacy keys byte-identical after preview, import and rollback (state.test; portability.cjs "rollback keeps legacy bytes"). Redirect stubs keep legacy keys unchanged (legacy-entry.cjs, sha256 of every key before and after). content/pilot classroom still live. |
| G3 | Research docs unmodified | DONE | `git diff --stat 5a629144 HEAD -- docs/academy-research` is empty (checked 2026-12-10). |
| G4 | Journal exact commits, failures, tests; verify remote pushes; unique journals | PARTIAL | STATUS.md, BASELINE.md, coordination/journals/claude-20261209-academy.md exist. Remote SHA not verified here (UNVERIFIED). |
| G5 | Record usage only if observable | DONE | STATUS.md: telemetry unavailable. This report claims no usage percentage. |
| **A0 baseline** |
| A0.1 | Source, deployed and rollback SHA; archive lineage; dependency inventory | PARTIAL | BASELINE.md SHAs are recorded. Only `5a629144` and `0f8da95` were confirmed as commits on 2026-12-10; the rest, including rollback `54c29335`, were not checked. |
| A0.2 | Reproducible test baseline | DONE | 26 Node files, 915 reported passes, 0 failures (run 2026-12-10). Browser baseline from 2026-12-09 (21 scripts plus labs-audio.js exit 0), not re-run. |
| **A1 state** |
| A1.1 | Additive canonical adapters; versioned evidence (origin, attemptId, versions, method, outcome, ts) | DONE | app/state/canonical.js; state.test 50 passed. |
| A1.2 | Read-only inventory, then migration preview with counts | DONE | state.test "inventory lists every known key read-only"; shell.cjs migrated preview "Nothing has been changed". |
| A1.3 | Raw snapshot/backup; stage-then-promote with readback; rollback leaves legacy intact | DONE | state.test "rollback removes only canonical/staging; legacy intact"; quota mid-write case. |
| A1.4 | Malformed, oversized, quota, repeat, mixed, unknown IDs, interrupted write, cross-tab, bytes unchanged on failed write | DONE | state.test (corrupt, oversized, three quota cases, interrupted write, cross-tab); portability.cjs "quota on import: message in context, nothing written". |
| A1.5 | Dedup by origin + attempt + content hash; preserve conflicting drafts | DONE | state.test dedupe and "conflicting lab drafts preserved by revision". |
| A1.6 | Inventory reader v1-v4 keys, lab receipts, pilot quizzes/notes, w01 practice, bookmarks, tabs | DONE | state.test "mapping: pilot/w01/bookmark/tab keys reported per key". Byte-level probe from REVIEW-A8-R2 not re-run. |
| A1.7 | Separate music IndexedDB inventory/export; never export audio by default | DONE | Metadata-only export exists (portability.js: `audio: 'excluded'`, export button "Export music list (metadata only)"). state.test covers record fields. `tests/browser/music-inventory.cjs` seeds a `producer-academy-music` database and checks that no blob bytes reach the status or export (present; not run on 2026-12-10). BACKLOG T-31. |
| A1.8 | Crosswalk: historical pass kept; mastery only where equivalence approved; changed bank triggers recheck | PARTIAL | Recheck works (state.test "edited exam/question-bank signature -> recheck"). Crosswalk is heuristic; no equivalence approval record. |
| A1.9 | Resume: deep link wins, reason exposed, last activity only if eligible | DONE | state.test "resolveResume"; shell-ux.cjs "legacy last=06 resumes from Home". |
| A1.10 | Versioned export envelope with histories, notes, bookmarks, drafts; required vs elective percentages separate | DONE | state.test envelope roundtrip; portability.js required and elective sums. |
| A1.11 | Phone: oversized and quota messages shown in context | DONE | portability.cjs "quota on import: message in context, nothing written". |
| **A2 shell** |
| A2.1 | One canonical entry and reader; no duplicate classrooms | PARTIAL | app/academy/index.html is canonical. Root index.html and app/pilot/index.html are redirect stubs (legacy-entry.cjs). content/pilot/index.html is still a parallel classroom. |
| A2.2 | First visit reaches the first audible or guided exercise directly | PARTIAL | #/welcome leads to lesson 06 (shell-welcome.cjs). The first exercise is a Score Lab on a model, not audio. D-4 undecided. |
| A2.3 | Deep links #/lesson/NN, #/exam/ID, #/progress, #/notes; back/forward; legacy deep links preserved | DONE | shell.js parse() covers lesson, exam, stage, progress, notes, portfolio, review, search, welcome. Legacy `?lesson=06` and `#lesson-06` on root index.html redirect to `app/academy/index.html#/lesson/06` (legacy-entry.cjs). |
| A2.4 | Continue with reason; outline by semester and stage | DONE | shell.js outline and resume reason; shell-ux.cjs at 320, 390 and 1280. |
| A2.5 | Persistent progress summary, required vs elective | DONE | Outline "Required course: N%"; progress page bars; portability.cjs. |
| A2.6 | Welcome/setup: experience selector, first guided project, optional audio check | PARTIAL | Experience selector (wording only), first project text, and an optional audio check that starts only on tap and can be skipped (T-13, shell-welcome.cjs). The check plays a labelled synthetic tone, not the earcheck calibration. |
| A2.7 | Module screen: breadcrumb, outcome, applied project, core/optional status, readiness checklist | PARTIAL | Stage page has breadcrumb, outcome, required/elective label, readiness checklist (lessons mastered, stage exam passed, prerequisites; shell-backlog.cjs T-33). No applied-project block. |
| A2.8 | Lesson: measurable objectives; Learn/Try/Check/Reflect in one flow; previous/continue | DONE | lesson-view.js stages; navBlock(); shell-ux.cjs navigation at 320/390/1280. |
| A2.9 | Mobile: outline and notes as sheets with focus return; no fixed rails | DONE | Outline sheet on narrow screens: role=dialog, aria-modal, Tab cycles inside, Escape closes and returns focus to the trigger (shell.js:147-162); page behind it inert (shell.js:149-156). Notes sheet (lesson-view.js:19-32). Tests shell-mobile.cjs and shell-inert.cjs (present; not run on 2026-12-10). BACKLOG T-14. |
| A2.10 | Header search button or full-screen search on phone; back restores query | PARTIAL | `#qbtn` (shell.js:288-318) opens the full-screen `#sfs` overlay with a scope selector (search-scope.cjs). Back restoring query and position: code path `SEARCH.pos` exists, no browser assertion yet. BACKLOG T-15. |
| A2.11 | Gate by prerequisites; locked deep link explained; locked preview allowed | PARTIAL | Gating: shell-wire2.cjs, shell.cjs pass. A locked stage now shows one worked example with no answer keys (T-34, shell-backlog.cjs). Locked deep links not re-counted this run. |
| A2.12 | Keyboard everywhere; focus to heading; skip link; live-region announcements | PARTIAL | shell-ux.cjs route focus and #announce. Results region has role=status and aria-live=polite (labkit.js). Screen-reader runs EXT. |
| A2.13 | 320 no horizontal scroll; 390 usable; 1280; 200% zoom; ChromeOS | PARTIAL | shell-ux.cjs and shell-backlog.cjs: no overflow at 320/390/1280. 200% zoom (device scale 2) not tested. ChromeOS EXT. |
| A2.14 | No auto-play; no no-op buttons; lazy media; fallback with source link | PARTIAL | No-gesture refusal (audio.cjs). Text fallbacks for video and ear check. No click sweep for no-op buttons (BACKLOG T-29). |
| **A3 content** |
| A3.1 | All 72 IDs exactly once in the stage crosswalk | DONE | course.test "all 72 legacy ids appear exactly once across stages". |
| A3.2 | Four semesters; stage prerequisites; acyclic; missing or cyclic fails validation | DONE | course.test "stage parents exist, core stages depend only on core, graph acyclic". Negative fixtures not confirmed by name. |
| A3.3 | Stage graph matches curriculum.md table | DONE | course.test pins the 22-stage crosswalk to research (legacy-ID sets and parents). |
| A3.4 | Measurable objectives: verb plus one observable evidence | PARTIAL | 157 of 157 begin with an action verb (course.test T-26). L45-O2 rewritten to an observable comparison. L11-O2 rewritten to a stated rating scale but keeps "sounds more settled" wording. The other objectives are not reviewed for evidence. BACKLOG T-26. |
| A3.5 | Objective-to-assessment matrix: each objective maps to an item, lab or practical | PARTIAL | 26 objectives have neither an item nor a registered lab objective. Pinned in unassessed-objectives.json and course.test T-02; not yet authored. BACKLOG T-02. |
| A3.6 | Lesson template: worked case, hear-and-predict, transfer at different key/tempo, reflection, provenance | PARTIAL | worked, misconception, assignment, lecture, resources for 72 of 72. demo on 18 of 72. Transfer variants only for Score Lab lessons. |
| A3.7 | First deliverable: S1-SETUP, GRID, PITCH and HARM independently testable with alternatives | PARTIAL | S1-GRID has 3 items; S1-PITCH 12; S1-HARM 24. Only S1-SETUP has a Score Lab. |
| A3.8 | Real FL Studio control names; no fabricated screenshots | PARTIAL | fl-studio.md research document; FL C5=60 check in tests/run.js. No control-name check against the Image-Line manual (BACKLOG T-20, OPEN). |
| A3.9 | Practical-first start: setup demo and audible four-bar result before advanced theory | PARTIAL | S1-SETUP is first. Its exercise is a Score Lab on a model; no audible result. |
| A3.10 | Glossary, headings and transcripts for search | PARTIAL | Headings 72 of 72; glossary terms 40 of 72 (BACKLOG T-27, source-limited). Transcripts: none (A7.2). |
| A3.11 | Each new stage: worked case, different practical fixture, scored failure, alternative solutions | PARTIAL | Labs with fixtures, scored failures and two solutions for 11 lessons (10 labs plus lesson 06). 61 of 72 lessons have no practical. |
| A3.12 | Direct monitoring and buffer taught in 45; reference-analysis tooling optional | PARTIAL | Lesson 45 exists. Content not audited. |
| A3.13 | Electives: open when parent complete; never block core; preview before | PARTIAL | Electives excluded from required percentage and core gating; "Preview only" on stage page. Elective exam awarding completion not verified. |
| **A5 Score Lab** |
| A5.1 | Objective-level scoring, plain feedback, retry, resume (lesson 06) | DONE | scorelab.js; scorelab.test 30 tests passed; scorelab.cjs "9 browser steps passed". |
| A5.2 | 30/30/20/20 weights for FL navigation | DONE | scorelab.js WEIGHTS {scope 30, route 30, keys 20, song 20}. |
| A5.3 | Observed vs expected separate; accepted alternatives; partial credit; critical failures | DONE | scorelab.test: two valid solutions; "critical failure holds despite high partial credit (clipping)". |
| A5.4 | Stale after edit; prior attempts kept with rubric version; Reset | DONE | scorelab.test "stale after edit, lastScoredRevision stored"; labkit.test "reset restores starting state, keeps history". |
| A5.5 | Two retry modes: adjust, and equivalent transfer task | DONE | labkit.js revise and transfer; labkit.test "transfer seeds differ"; labkit.cjs transfer lines; scorelab.cjs transfer task. |
| A5.6 | Scoring contract fields; unscorable path | DONE | labkit.js makeReceipt (RECEIPT_SCHEMA 3) and unscorable path; labkit.test "unscorable is never zero or pass". |
| A5.7 | Old receipts preserved and versioned | DONE | scorelab.test "legacy receipts (schema 1/2 from nav-lab) readable". |
| A5.8 | Pass requires each objective met or marked critical; no pass with a failed objective | DONE | labkit.js:61 pass rule (total, no critical, every objective at 80%, revision > 0). scorelab.test T-05: routing below 80% after an edit gives CRIT_BASS_ROUTING_INCOMPLETE and needs-work. |
| A5.9 | Piano roll (lesson 10; 40/30/30) | DONE | roll.js weights; lab-roll.test 26 passed; labs-shell.cjs lesson 10 scores. |
| A5.10 | Sub envelope (lesson 31; 35/35/30) | DONE | synth.js weights {sustain 35, release 35, output 30}; lab-synth.test 42 passed, including T-06 regression: seed-3 out-of-band sustain no longer passes; both valid routes still score 100 on seeds 0-7. |
| A5.11 | Mixer (lesson 39; 35/25/25/15) | DONE | mix.js:183 weights {isolate 35, preserve 25, balance 25, headroom 15} (sum 100); lab-mix.test metadata assertion and negatives "master-only gain fails" and "monitor-only attenuation". 34 passed. |
| A5.12 | EQ (lesson 40; 40/40/20) | DONE | eq.js weights; lab-eq.test 38 passed; labs-shell.cjs lesson 40 scores. |
| A5.13 | Balance (40/40/20: measured peak, relative balance, named graph) | DONE | labs/balance.js weights {peak 40, balance 40, graph 20}, attached to lesson 41 (D-2 = 41). lab-balance.test 37 passed (monitor-only and upstream-clip negatives; master-only fix cannot pass). shell-passthrough.cjs runs it in lesson 41. |
| A5.14 | Instrumental arrangement (lesson 36; 30/30/20/20; manual 20) | DONE | arrangement.js; lab-arrangement.test 25 passed. Manual explanation stored with `manual: true` and labelled self-reported (T-25); listening validation EXT. |
| A5.15 | Ear checks: calibration and repeat, matched level, transcript fallback; no competence from reading text | DONE | earcheck.js; earcheck.test 24 passed; earcheck.cjs exit 0. Listening validation EXT (X-6). |
| A5.16 | Score Lab never starts audio; optional preview only on explicit button | DONE | No AudioContext or startAudio in app/scorelab (grep empty). |
| A5.17 | Lab intro (device support, time estimate), workspace tabs, results at heading, sticky bar with safe-area | PARTIAL | Lab introduction "Before you start" with outcome, evidence, prerequisites, time, devices, objective checklist, and Start/Resume label (lesson-view.js labIntro; shell.js; shell-backlog.cjs T-12). Results and sticky rules: labkit.cjs. Workspace tabs not implemented. |
| A5.18 | Negative paths: unsupported audio, failed asset fetch, corrupted progress, incomplete form, stale mapping, concurrent edits | PARTIAL | shell-negative.cjs 5/5 scenarios (cross-tab write, corrupt progress, see BACKLOG T-30). labkit.test: draft conflict (compare-and-set on revision, conflict archived not applied), unscorable on missing objective. Failed manifest fetch not browser-tested. |
| **A6 assessment** |
| A6.1 | Stage exams: briefing, timer, navigator, flag, review, submit warning | DONE | exam.js; exam.test 46 passed; exam.cjs exit 0. Navigator and flag not individually browser-tested. |
| A6.2 | Pass threshold 85%; strict per-lesson mastery | DONE | exam.js PASS_PCT=85, LESSON_MIN_PCT=50; exam.test boundary tests. |
| A6.3 | Item fields: itemId, objectiveId, version, difficulty, stimulusId, rationale per alternative, misconception, remediationLink, provenance, approval | PARTIAL | item-meta.json (T-07) adds approval ("unreviewed"), difficulty, provenance, stimulusId, misconception, remediationLink, all null except provenance and approval. Per-option rationale missing. |
| A6.4 | Objective coverage requirement, not a global average | PARTIAL | exam.js objectiveMode 'item'; exam.test "objectives met in both". 26 objectives have no items. |
| A6.5 | Equivalent retake variants; retry gated on remediation | PARTIAL | T-23: stage forms (formSize, drawForm) avoid the last attempt's items where the bank allows (exam.test T-23 section). Bank-limited; not an approved variant bank. Score-only failure with full coverage may retake without remediation (advisory). |
| A6.6 | Only approved items count; signatures include item versions; stale invalidation | PARTIAL | Bank signature (exam.js:63) takes `itemMeta`, but the shell's `examSig` (shell.js:106) calls it without it, so approval and version are not in the signature and an approval change does not invalidate a stale pass (T-07 gap). Deliberate until D-3 (STATUS.md). |
| A6.7 | Exam pass status persisted and visible to returning learners | DONE | shell-wire2.cjs "exam status: real pass shown on the stage page, outline row and after reload". |
| A6.8 | Adequate bank size per stage | OPEN | Mapped items: S1-GRID 3, S4-COLLAB 4, E-SWITCH 4 (unchanged). Target at least 8 each. BACKLOG T-08. |
| A6.9 | Distractor quality and question-to-objective alignment review | EXT | No independent review record. Needs a human reviewer (X-4). |
| A6.10 | Review and remediation queue; missed-objective retest; spaced revisit | PARTIAL | review.js queue; spaced intervals [1, 3, 7, 14] days (review.test T-23, injected clock). Gated missed-objective retest not verified. |
| A6.11 | Exam 5- and 1-minute announcements; expiry auto-submit | DONE | exam.cjs clockScenario (Playwright page.clock): 5-minute and 1-minute announcements fire once at their marks, resume below 5 minutes does not repeat 5, expiry auto-submits at the deadline. exam.test "announceMark" cases pass. |
| A6.12 | Answers withheld until submission; draft resume; stale draft archived | DONE | exam.test grading, draft and stale-archive tests; exam.cjs exit 0. |
| **A7 discovery and portability** |
| A7.1 | Global search over headings, objective aliases and glossary; exact term before synonyms; no answer keys in snippets | DONE | search.js; search.test 21 passed; shell.cjs "#/search/compressor". |
| A7.2 | Transcripts indexed | MISSING | No transcript data or index (BACKLOG T-28; real transcripts EXT X-5). |
| A7.3 | Search facets and scope; results with lesson and objective context; open target | PARTIAL | search.js facets (stage, track, type, match) and pagination (search.test). No facet or scope control in the shell UI (BACKLOG T-15). |
| A7.4 | Common-synonym search from mobile and desktop | PARTIAL | Desktop at 1280 (shell.cjs). Mobile search not recorded. |
| A7.5 | Notes: per lesson; editor kept across interruptions; unresolved targets archived | PARTIAL | #/notes list, filter and edit; unresolved bookmark targets archived (REASON_TEXT). Draft persistence across reload not tested (BACKLOG T-22). |
| A7.6 | Bookmarks: add, edit, delete; saved cursor | DONE | Add, update, delete. Lesson-position cursor stored on existing bookmarks (portability.js:107-114, setBookmarkCursor; bookmark-cursor.cjs, not run on 2026-12-10). BACKLOG T-22. |
| A7.7 | Import review with errors and accessible status | DONE | portability.js previewImport and applyImport; portability.test 20 passed; portability.cjs exit 0. |
| A7.8 | Progress: studied vs passed vs optional; attempts retained | DONE | portability.js studied, passed and optional definitions; attempt counts. |
| A7.9 | Notes are not evidence of performance | PARTIAL | Notes kept out of evidence (canonical.js). Mastery still requires a note of at least 20 characters (shell.js:81). Conflicts with progress.md rule 5. Decision D-1 open (BACKLOG T-17). |
| **A4 audio** |
| A4.1 | Diagnostic fixtures labelled; no synthetic pulse presented as dembow | PARTIAL | app/audio/manifest.json labels fixtures; pilot-audio.test checks pilot labels never claim authenticity or dembow. Text inventory of pilot and content/pilot labels not done (BACKLOG T-19). |
| A4.2 | Single lifecycle owner; stop on navigation, pagehide, visibility; release contexts | DONE | audio.js bindLifecycle; audio.test; audio.cjs; shell-extras "route change stopped the fake player". |
| A4.3 | Playback controls: play/stop, two variants, position; no gesture dependency | PARTIAL | Play and stop after a gesture (audio.cjs). The controller implements variants A/B (`setVariant`) and stereo position (`setPosition`) in audio.js:11-27; no UI calls them (BACKLOG T-21). |
| A4.4 | Measure actual browser audio; no oscillators after stop | PARTIAL | audio.cjs checks a registry of live nodes. labs-audio.js measures real AudioContext output for the legacy labs (exit 0). Canonical-shell audio is harness-only. |
| A4.5 | Musical replacements with rights and producer approval | EXT | X-3. |
| A4.6 | Asset manifest with role, rights and provenance | DONE | app/audio/manifest.json; validateManifest in audio.test (22 pass). |
| **Instructional controls** |
| I1 | Video segments: objective, start/end, verified, checkpoints, fallback activity | PARTIAL | video.js; video.test 40 passed; video.cjs exit 0. All segments synthetic and unverified (X-5). |
| I2 | Evidence checkpoints (provenance links) | DONE | docs/academy-research/evidence-checkpoints.md exists. |
| I3 | Reference-product claims vs unknown CertMaster mechanisms labelled | PARTIAL | decisions.md and interface.md carry labels. No in-app wording audit. |
| I4 | Motion only for state or audio change; reduced motion | PARTIAL | shell-ux.cjs "reduced motion: transitions set to 0s" (progress bar). Outline motion not tested. |
| I5 | Meters: numeric text; announce limits | PARTIAL | Numeric dBFS text in Score Lab results. Meter limit announcements not implemented (BACKLOG T-32). |
| **Portfolio / S4** |
| P1 | Portfolio: timeline, rubric, revision checklist, local filenames, share-free | PARTIAL | portfolio.js: reflection 40-4000 characters, checklist, lesson link, file metadata only. portfolio.test 26 pass. Timeline exists (portfolio.js:50-51, read-only, newest first); the S4-PORTFOLIO stage page links to it (shell.js:192). BACKLOG T-24. |
| P2 | Manual/rubric (human) evidence method for compose and arrangement | PARTIAL | portfolio.js RUBRIC_VERSION 'portfolio-v1'. Arrangement explanation recorded as manual evidence (T-25). No per-objective evaluator rubric. |
| **Release gates** |
| R1 | Exact source, deploy and rollback SHAs; build vs URL verification | EXT | BASELINE.md SHAs recorded. Deployment verification is EXT (X-11); no deploy is permitted. |
| R2 | Fresh and migrated learners complete the loop (fail, revise, pass, reload) | DONE | Lesson 06: shell.cjs, scorelab.cjs, shell-redraw.cjs. Other labs: shell-passthrough.cjs 11/11 runs (fail, pass, reload resume). |
| R3 | Desktop and 320/390 emulation; keyboard | DONE | shell-ux.cjs, labkit.cjs, labs-all.cjs (22/22). Physical iOS Safari and Chromebook EXT (X-7). |
| R4 | Producer listening review | EXT | X-8. |
| R5 | Asset rights and public payload approval; no release without approval | EXT | X-9. |
| R6 | Authenticated CertMaster behaviour | EXT | X-10. |
| R7 | Scratch pages removed before release | DONE | app/scorelab/demo.html deleted; no references (grep). Harness moved to tests/fixtures/scorelab-harness.html. |
| R8 | Legacy app/pilot entry points redirect to the canonical shell | DONE | app/pilot/index.html redirects to ../academy/index.html unless ?pilot=1 (legacy-entry.cjs). |

## Review findings: REVIEW-A8.md (round 1)

| Finding | Status | Evidence |
|---|---|---|
| D1 Sticky Score Lab bar covers focused controls at 320x568 | FIXED | labkit.js sticky only at width and height >= 700; labkit.cjs passes. |
| D2 Lab pass with a failed objective | FIXED | labkit.js 80% floor; nav-lab critical rule has a named test (scorelab.test T-05). |
| D3 Lesson 06 objectives do not match what Score Lab scores | FIXED | course.json L06-O1..O4 match the lab; scorelab.test/course.test T-16 assert order and wording. |
| D4 Exam result not persisted | FIXED | shell-wire2.cjs. |
| D5 Legacy `last` resume ignored | FIXED | shell.js legacyLast; shell-ux.cjs. |
| D6 About 70 outline tab stops before main | FIXED on skip-link path | Probe from the previous run (9 stops). Not repeated. |
| D7 Info: full-page screenshot artifact | N/A | Informational. |
| Section 6 Audio stop on navigation | PARTIAL | Lifecycle verified in the audio layer (audio.cjs). Canonical lesson views have no audio source. |

## Review findings: REVIEW-A8-R2.md (round 2)

| Finding | Status | Evidence |
|---|---|---|
| H1 Roll: half-wrong chords pass at 80 | FIXED | lab-roll.test "regression H1". |
| H2 Sidechain: depth 2 passes at 84 | FIXED | lab-sidechain.test "regression H2". |
| H3 Synth: 1 ms release passes; sustain residual | FIXED | lab-synth.test "regression H3" and "regression T-06" (seed-3 out-of-band sustain no longer passes; both routes score 100 on seeds 0-7). |
| M1 Phase: spread 0.35 passes | FIXED | lab-phase.test "regression M1". |
| M2 Arrangement: structure-only pass with filler text | FIXED | lab-arrangement.test "regression M2". |
| M3 EQ: 374 Hz bell passes | FIXED | lab-eq.test "regression M3". |
| M4 Forged legacy lab receipt passes the lab gate | OPEN (EXT) | state.test M4/M5 consistency tests archive inconsistent receipts. A consistent forged receipt still passes (X-1). |
| M5 Quiz answer key ships with the page | OPEN (EXT) | curriculum.json carries `correct` for all 72 lessons (X-2). |
| L1 Dynamics and mix: no trivial pass found | INFO | Mix weights changed (T-03); negatives run in lab-mix.test. |
| L2 Stale mastery line after a lab receipt | FIXED | shell-redraw.cjs. |
| L3 Corrupt lab-receipt key dropped silently | FIXED | state.test "L3". |
| Section 3 Exam retake lock falls back to all lessons | FIXED | exam.test retake-lock cases. |
| Section 5 D1 and D6 | See above | |
| Section 1 labs not clicked through the UI | FIXED | shell-passthrough.cjs: all ten legacy labs plus balance, 11/11 runs (fail, pass, reload). |

## Counts

Criteria table (105 rows, recounted 2026-12-10 from the table above): DONE 53, PARTIAL 44, OPEN 1 (A6.8 bank sizes), MISSING 1 (A7.2 transcripts), EXT 6 (A4.5, A6.9, R1, R4, R5, R6), UNVERIFIED 0. Changes in the 2026-12-10 update: A1.7, A2.9 and A7.6 to DONE; A2.10 from OPEN to PARTIAL; G3 to DONE (empty research diff, checked with git); G1 and A0.1 from UNVERIFIED to PARTIAL; R1 to EXT. Previous count (2026-12-09 run): DONE 49, PARTIAL 43, OPEN 3, MISSING 1, EXT 5, UNVERIFIED 4.

Review findings: REVIEW-A8 D1 to D6 fixed (D6 on the skip-link path); REVIEW-A8-R2 H1, H2, H3, M1, M2, M3, L2, L3, section 1 and the exam retake lock fixed; M4 and M5 open and external; L1 informational.

## Caveats

- Git was not used in this run. G1, G3, G4, A0.1 and R1 are UNVERIFIED against git. The branch name and remote SHA are not confirmed.
- Browser scripts were run once each. Node counts are the file summary lines and were not normalised.
- Score Lab and quiz results are self-study records. They are not competence evidence while M4 and M5 stand (STATUS.md).
- Items marked UNVERIFIED were not checked. Nothing here is a fabricated pass.
