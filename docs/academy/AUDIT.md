# Academy acceptance audit, re-run (branch claude/academy-slice)

Date: 2026-12-09. Re-audit of every row of the previous AUDIT.md (HEAD a13731e) against the current working tree. Old row IDs are kept. Read-only except this file and docs/academy/BACKLOG.md. Git was not used in this run (instruction: "No git"), so commit SHAs and research-branch identity are taken from BASELINE.md and STATUS.md and are marked UNVERIFIED where they would need git.

Status key: DONE (verified by the test or check named), PARTIAL, MISSING, EXT (external blocker, see BACKLOG.md), UNVERIFIED (could not be checked in this run; stated as such, not counted as a pass).

## Verification run (this session)

Server: `python3 -m http.server 8124 --bind 127.0.0.1` was already up (HTTP 200 on /app/academy/index.html); not restarted. `NODE_PATH=$(npm root -g)`.

Node (all exit 0, 0 FAIL lines):

| File | Result |
|---|---|
| tests/run.js | 28 passed, 0 failed |
| tests/course.test.js | 28 passed, 0 failed |
| tests/state.test.js | 42 passed, 0 failed |
| tests/exam.test.js | 38 passed, 0 failed |
| tests/scorelab.test.js | 29 passed (summary "29 tests passed"; no fail lines) |
| tests/portability.test.js | 19 passed, 0 failed |
| tests/search.test.js | 21 passed, 0 failed |
| tests/review.test.js | 16 passed, 0 failed |
| tests/video.test.js | 40 passed, 0 failed |
| tests/earcheck.test.js | 24 passed, 0 failed |
| tests/audio.test.js | 22 pass, 0 fail (own summary) |
| tests/portfolio.test.js | 24 pass, 0 fail (own summary) |
| tests/labkit.test.js | 30 passed, 0 failed |
| tests/lab-roll.test.js | 26 passed, 0 failed |
| tests/lab-synth.test.js | 40 passed, 0 failed |
| tests/lab-sidechain.test.js | 38 passed, 0 failed |
| tests/lab-phase.test.js | 26 passed, 0 failed |
| tests/lab-arrangement.test.js | 23 passed, 0 failed |
| tests/lab-eq.test.js | 38 passed, 0 failed |
| tests/lab-mix.test.js | 34 passed, 0 failed |
| tests/lab-dynamics.test.js | 30 passed, 0 failed |
| tests/lab-melody.test.js | 22 passed, 0 failed |
| tests/lab-voice.test.js | 20 passed, 0 failed |
| tests/pilot-audio.test.js | 20 passed, 0 failed |

Node total: 24 files, 678 assertions, 0 failures.

Browser (tests/browser, Playwright chromium, against 127.0.0.1:8124). All 15 scripts exit 0:
audio.cjs, earcheck.cjs, exam.cjs, labkit.cjs, labs-all.cjs ("20/20 lesson-viewport runs passed"), labs-shell.cjs (lessons 10 and 40), portability.cjs, scorelab.cjs ("9 browser steps passed"), shell-extras.cjs, shell-redraw.cjs, shell-ux.cjs, shell-wire2.cjs, shell.cjs, video.cjs, labs-audio.js (11/11 peak checks ok).

Note on labs-audio.js: the first batch run exited 1 because I passed a BASE without its `?id=` suffix (my error). Rerun with `BASE=http://127.0.0.1:8124/labs/index.html?id=` exited 0 with 11/11 ok. The legacy labs/ tests use the old reader's lab pages, not the canonical shell.

Extra probes (scratch scripts outside the repo, nothing written to the repo):
- Tab order at 1280x800 on #/lesson/06: 9 tab stops before focus enters `<main>` (skip link first). `#outline` is outside `<main>` (116 focusable elements, 21 of 22 stage groups collapsed by default).
- Stage graph vs docs/academy-research/curriculum.md: all 22 stages match on legacy-ID set and parent set; all 72 IDs appear exactly once.
- Objective verb scan: 157 of 157 objectives begin with an action verb.

## Measured data facts (current)

- course.json: 72 lessons, 22 stages (15 core, 7 electives), 157 objectives (was 155). Lesson `labs` lists 10 legacy labs (10 roll, 17 voice, 19 melody, 31 synth, 36 arrangement, 39 mix, 40 eq, 41 dynamics, 42 sidechain, 43 phase). Lesson 06 uses the separate nav lab (SCORELAB map in app/academy/shell.js).
- Score Lab definitions exist for all ten legacy labs in app/scorelab/labs/*.js, plus app/scorelab/scorelab.js (nav lab, lesson 06). The previous claim "app/scorelab/labs is empty" is stale.
- app/data/item-map.json: 275 of 275 items (242 lesson checks plus 33 exam-only) carry objectiveId, lessonId and version 1. Method is heuristic: 159 keyword, 116 round-robin. Not approved content.
- Objectives with at least one mapped item: 127 of 157. Objectives with none: 30 (listed in item-map `lab-or-practice-only`). Of those 30, 4 sit in lessons with a lab or the nav lab (L06-O3, L10-O2, L10-O3, L19-O2), and 26 sit in lessons with no scored practical at all (list in BACKLOG T-02).
- Stage exam bank sizes (mapped items per stage): S1-GRID 3, S4-COLLAB 4, E-SWITCH 4, S4-PORTFOLIO 8, S1-SETUP 10, S3-DELIVERY 10. Largest: S1-HARM 24.
- Glossary (app/data/glossary.json): headings present for 72 of 72 lessons; glossary terms for 40 of 72 lessons (64 terms total).
- curriculum.json: worked, misconception, assignment, lecture and resources present for all 72 lessons; demo (hear-and-predict) on 18 of 72.
- Answer keys: all 72 lessons' questions carry `correct` (curriculum.json). Unchanged from the prior audit.
- Canonical shell loads: state/canonical.js, search/search.js, scorelab/scorelab.js, exam.js, review.js, portability.js, lesson-view.js, shell.js. Loaded on demand: scorelab/labkit.js and labs, video.js, portfolio.js, audio/audio.js, earcheck.js. Previous "canonical shell loads no audio code" is stale (audio loads through AcademyExtras).
- Video: content/video/segments.json and lesson-04/06 JSON are synthetic text lessons; every segment has `verified: null`, `synthetic: true`, empty videoId.
- Ear check: content/earcheck/lesson-05.json only (synthetic tones; text answers never count).

## Criteria table

| # | Requirement (source) | Status | Evidence / gap |
|---|---|---|---|
| **Governance** |
| G1 | Work on integration/child branch; main and research immutable; no release or publication (AGENTS, SPRINT) | DONE | STATUS.md: "Not merged to main. No deployment." Branch name from the task. Git not run in this session, so the branch state itself is UNVERIFIED here. |
| G2 | Preserve routes, lesson IDs, raw progress, attempts, backups, music files | PARTIAL | IDs 01-72 unique (course.test). Legacy keys byte-identical after preview, import and rollback (state.test "promote leaves legacy byte-identical", "rollback removes only canonical/staging; legacy intact"; portability.cjs "rollback keeps legacy bytes"). Still live as separate UIs: root index.html (v6 reader, has one link to app/academy/index.html, no redirect), content/pilot classroom. app/pilot has a notice with a link, no redirect. |
| G3 | Research docs unmodified | UNVERIFIED | Needs `git diff 5a629144 -- docs/academy-research` (git disallowed this run). File mtimes do not settle it. |
| G4 | Journal exact commits, failures, tests; verify remote pushes; unique journals | PARTIAL | STATUS.md, BASELINE.md, coordination/journals/claude-20261209-academy.md exist. STATUS cites remote a2ea6ea0...; remote not verified in this run (UNVERIFIED). |
| G5 | Record usage only if observable | DONE | STATUS.md: telemetry unavailable. This report claims no usage percentage. |
| **A0 baseline** |
| A0.1 | Source, deployed and rollback SHA; archive lineage; dependency inventory | DONE | BASELINE.md lists live main 3c64ed2c, rollback 54c29335 (archive branch), integration base 5aacc262, research 5a629144. SHAs are as written in the document (not re-checked against git). |
| A0.2 | Reproducible test baseline | DONE | tests/run.js 28 passed, 0 failed (this run). All 24 Node files: 678 assertions, 0 failures. |
| **A1 state** |
| A1.1 | Additive canonical adapters; versioned evidence (origin, attemptId, versions, method, outcome, ts) | DONE | app/state/canonical.js (337 lines); state.test 42 passed. |
| A1.2 | Read-only inventory, then migration preview with imported/duplicate/recheck/unresolved counts | DONE | state.test "inventory lists every known key read-only", "all prior keys mixed: preview does not write; counts add up". shell.cjs: migrated preview shows "Nothing has been changed". |
| A1.3 | Raw snapshot/backup; stage-then-promote with readback; rollback leaves legacy intact | DONE | state.test "rollback removes only canonical/staging; legacy intact"; "quota exhaustion mid-write ... prior canonical bytes and legacy unchanged". |
| A1.4 | Malformed, oversized, quota, repeat, mixed, unknown IDs, interrupted write, cross-tab, bytes unchanged on failed write | DONE | state.test: corrupt JSON archived with raw text; oversized archived by size; three quota cases; "interrupted write: stale staging key never read as canonical"; "cross-tab: other tab writes canonical between read and promote"; repeat import idempotent; unknown IDs archived. portability.cjs "quota on import: message in context, nothing written". |
| A1.5 | Dedup by origin + attempt + content hash; preserve conflicting drafts | DONE | state.test "same attempt present in v3 and v4 ... dedupes by origin+attemptId+hash"; "conflicting lab drafts preserved by revision"; "draft conflict on import: both versions kept". |
| A1.6 | Inventory reader v1-v4 keys, lab receipts, pilot quizzes/notes, w01 practice, bookmarks, tabs | DONE | state.test "mapping: pilot/w01/bookmark/tab keys reported per key; unmapped fields archived"; portability.test fixture for w01 key. Pilot, bookmark and tab fixtures were byte-checked in REVIEW-A8-R2 section 4 (that probe was not re-run here). |
| A1.7 | Separate music IndexedDB inventory/export; never export audio by default | PARTIAL | state.test "music metadata: IndexedDB record fields kept ... blob never copied"; portability never exports audio. No live IndexedDB reader in the canonical shell and no browser test against a real `producer-academy-music` database (name appears only in app/pilot/music.js and app/academy/portability.js). |
| A1.8 | Crosswalk: historical pass kept; mastery only where equivalence approved; changed bank triggers recheck | PARTIAL | Recheck works: state.test "edited exam/question-bank signature -> recheck, never current mastery"; "lab receipt signature change -> recheck". Crosswalk is heuristic (item-map.json rule: keyword overlap, else round-robin); no equivalence approval record. |
| A1.9 | Resume: deep link wins, reason exposed, last activity only if eligible | DONE | state.test "resolveResume: deep link wins, reports reason; unknown link falls back; ineligible last activity explained". shell.js legacyLast (lines 163-165) honours legacy v4 `last` only while no academy activity exists and the lesson is open and unmastered; shell-ux.cjs "legacy last=06 resumes from Home". |
| A1.10 | Versioned export envelope with histories, notes, bookmarks, drafts; required vs elective percentages separate | DONE | state.test "envelope export/import roundtrip into fresh profile; no audio; legacy untouched", "live exam and lab drafts are folded into the envelope". portability.js:32 required and elective sums. |
| A1.11 | Phone: oversized and quota messages shown in context | DONE | portability.cjs "quota on import: message in context, nothing written" (exit 0). |
| **A2 shell** |
| A2.1 | One canonical entry and reader; no duplicate classrooms | PARTIAL | app/academy/index.html is the canonical shell. Still live: root index.html (legacy v6 reader, 350 KB, one link to the canonical shell), app/pilot/index.html (notice and link), content/pilot/index.html (classroom). |
| A2.2 | First visit reaches the first audible or guided exercise directly | PARTIAL | #/welcome leads to lesson 06 and its Try tab (shell.cjs fresh flow exit 0). The first exercise is a Score Lab on a model, not audio. No audible exercise on this path (REVIEW-A8-R2 section 6; audio not in lesson views). |
| A2.3 | Deep links #/lesson/NN, #/exam/ID, #/progress, #/notes; back/forward; legacy deep links preserved | PARTIAL | shell.js parse() routes: lesson, exam, stage, progress, notes, portfolio, review, search, welcome. `?lesson=06` and `#lesson-06` open lesson 06 (shell-ux.cjs). Legacy root index.html deep links are not redirected. |
| A2.4 | Continue with reason; outline by semester and stage | DONE | shell.js outline (lines 108-111), resume reason; shell-ux.cjs passes at 320, 390 and 1280. |
| A2.5 | Persistent progress summary, required vs elective | DONE | Outline "Required course: N%" (shell.js:111); progress page bars "Required course" and "Optional electives" (portability.js:115); portability.cjs exit 0. |
| A2.6 | Welcome/setup: experience selector, first guided project, optional audio check | PARTIAL | #/welcome exists (shell.js:147-150): experience selector (wording only, gates nothing), first lesson. No audio check on the welcome screen; earcheck is only on lesson 05. Previously MISSING. |
| A2.7 | Module screen: breadcrumb, outcome, applied project, core/optional status, readiness checklist | PARTIAL | Stage page (shell.js:131-145): breadcrumb, required/elective label, outcome, objectives preview. No applied-project block and no readiness checklist. |
| A2.8 | Lesson: measurable objectives; Learn/Try/Check/Reflect in one flow; previous/continue | DONE | lesson-view.js:19 stages learn, try, check, reflect, sources; navBlock() previous/next (lines 25-27); shell-ux.cjs navigation at 320/390/1280. No notes rail (design choice, see A2.9). |
| A2.9 | Mobile: outline and notes as sheets with focus return; no fixed rails | PARTIAL | No fixed rails found. Outline is a collapsible accordion (shell.js:108), not a sheet. No sheet or dialog code anywhere in app/academy (grep: sheet, drawer, dialog absent). |
| A2.10 | Header search button or full-screen search on phone; back restores query | PARTIAL | #q is always visible; Enter navigates to #/search/<query> (shell.js:201), so back and forward keep the query through the hash. No full-screen button; restore of scroll position not verified. |
| A2.11 | Gate by prerequisites; locked deep link explained; locked preview allowed | PARTIAL | Gating: shell-wire2.cjs and shell.cjs pass; REVIEW-A8-R2 section 2 reports 13 locked deep links (not re-run). Stage page preview always readable (shell.js:131-145); electives show "Preview only". Worked example absent from previews. |
| A2.12 | Keyboard everywhere; focus to heading; skip link; live-region announcements | PARTIAL | shell-ux.cjs "route change: focus on the new h1 and the title announced in #announce" (exit 0). 21 aria-live occurrences across app/academy and app/scorelab. Keyboard tour from REVIEW-A8-R2 (232 stops, 0 without outline) not re-run. Screen-reader runs EXT. |
| A2.13 | 320 no horizontal scroll; 390 usable; 1280; 200% zoom; ChromeOS | PARTIAL | shell-ux.cjs: no overflow at 320/390/1280 on welcome, stage and lesson. labkit.cjs "320px: horizontal overflow = 0". 200% zoom not tested. ChromeOS EXT. |
| A2.14 | No auto-play; no no-op buttons; lazy media; fallback with source link | PARTIAL | No-gesture refusal (audio.cjs "programmatic play without gesture refused, no context"; audio.test). Text fallbacks for video and ear check (video.cjs, earcheck.cjs). No-op-button and lazy-load audit not done. |
| **A3 content** |
| A3.1 | All 72 IDs exactly once in the stage crosswalk | DONE | Node check this run: stage legacyIds cover 01-72 exactly once. course.test "all 72 legacy ids appear exactly once across stages". |
| A3.2 | Four semesters; stage prerequisites; acyclic; missing or cyclic fails validation | DONE | course.test "stage parents exist, core stages depend only on core, graph acyclic" (28 passed). Cyclic and missing-parent negative fixtures are not confirmed by name. |
| A3.3 | Stage graph matches curriculum.md table | DONE | Node diff: all 22 stages match the research table on legacy-ID sets and parents. Order within a stage was not reviewed. |
| A3.4 | Measurable objectives: verb plus one observable evidence | PARTIAL | 157 of 157 objectives begin with an action verb (scan). Observability not audited. Not observable as written: L45-O2 "Use proper resampling"; L11-O2 "Ask a listener which feels more settled..." (subjective). 26 objectives have no assessment at all (A3.5). |
| A3.5 | Objective-to-assessment matrix: each objective maps to an item, lab or practical | PARTIAL | item-map.json maps all 275 items to an objective (heuristic). 127 of 157 objectives have at least one item. 26 objectives have neither an item nor a lab (BACKLOG T-02). Lab weight keys do not reference objective IDs (roll: chord, rhythm, bass; lessons use L10-O1..O3). Previously MISSING. |
| A3.6 | Lesson template: worked case, hear-and-predict, transfer at different key/tempo, reflection, provenance | PARTIAL | worked, misconception, assignment, lecture, resources in curriculum.json for 72 of 72. demo on 18 of 72. Transfer variants only for the 11 Score Lab lessons. Reflect is a UI tab, not data. |
| A3.7 | First deliverable: S1-SETUP, GRID, PITCH and HARM independently testable with alternatives when video is unavailable | PARTIAL | Stage content and banks exist (S1-GRID bank 3 items, S1-PITCH 12, S1-HARM 24). Only S1-SETUP has a Score Lab. Video fallback text in segments.json. |
| A3.8 | Real FL Studio control names; no fabricated screenshots | PARTIAL | fl-studio.md research document; FL C5=60 check in tests/run.js (pass). No record of checking control names against the Image-Line manual. |
| A3.9 | Practical-first start: setup demo and audible four-bar result before advanced theory | PARTIAL | S1-SETUP is first in the order. Its exercise is a Score Lab on a model; no audible four-bar result; no setup demo. |
| A3.10 | Glossary, headings and transcripts for search | PARTIAL | Headings 72 of 72; glossary terms 40 of 72 lessons. Transcripts: none (A7.2). |
| A3.11 | Each new stage: worked case, different practical fixture, scored failure, alternative solutions | PARTIAL | Labs with fixtures, scored failures and two solutions exist for 11 lessons (10 labs plus lesson 06). 61 of 72 lessons have no practical. |
| A3.12 | Direct monitoring and buffer taught in 45; reference-analysis tooling optional | PARTIAL | Lesson 45 exists in course data. Content not audited. |
| A3.13 | Electives: open when parent complete; never block core; preview before | PARTIAL | Electives excluded from required percentage and from core gating (shell.js partsFor, pct; REVIEW-A8-R2 section 2). Elective "Preview only" (shell.js:141). Elective exam awarding its own completion not verified. |
| **A5 Score Lab** |
| A5.1 | Objective-level scoring, plain feedback, retry, resume (lesson 06) | DONE | app/scorelab/scorelab.js; scorelab.test 29 passed; scorelab.cjs "9 browser steps passed"; shell.cjs fresh and migrated flows (exit 0). |
| A5.2 | 30/30/20/20 weights for FL navigation | DONE | scorelab.js:10 WEIGHTS {scope 30, route 30, keys 20, song 20}. |
| A5.3 | Observed vs expected separate; accepted alternatives; partial credit; critical failures | DONE | scorelab.test: two valid solutions (A and B); "critical failure holds despite high partial credit (clipping)". scorelab.js:224 CRIT_BASS_ROUTING_INCOMPLETE. |
| A5.4 | Stale after edit; prior attempts kept with rubric version; Reset | DONE | scorelab.test "stale after edit, lastScoredRevision stored"; labkit.test "reset restores starting state, keeps history". |
| A5.5 | Two retry modes: adjust, and equivalent transfer task (altered tempo, key or routing) | DONE | Kit: labkit.js revise and transfer; each lab's createFixture(seed) gives equivalent tasks (lab tests assert differing signatures per seed). UI: tests/browser/labkit.cjs has three lines that exercise transfer (exit 0); scorelab.cjs "transfer task offers different insert count" (nav lab). |
| A5.6 | Scoring contract fields (labId, rubricVersion, fixtureHash, attemptId, stateRevision, observed/expected/points/feedbackCode, critical, status); unscorable | DONE | labkit.js makeReceipt (RECEIPT_SCHEMA 3) and unscorable path (labkit.js:34); labkit.test 30 passed. |
| A5.7 | Old receipts preserved and versioned | DONE | scorelab.test "legacy receipts (schema 1/2 from nav-lab) readable; schema 3 versioned". |
| A5.8 | Pass requires each objective met or marked critical; no pass with a failed objective | DONE | labkit.js:56-58: pass requires total >= passMark, no critical failure, every objective >= 80% of its weight, revision > 0. labkit.test "objective below 80% blocks pass". Nav lab: scorelab.js:224 critical; no test names it (BACKLOG T-05). |
| A5.9 | Piano roll (lesson 10; 40/30/30) | DONE | labs/roll.js weights {chord 40, rhythm 30, bass 30}; lab-roll.test 26 passed (two solutions and negatives, regression H1); labs-shell.cjs lesson 10 scores. |
| A5.10 | Sub envelope (lesson 31; 35/35/30) | DONE | labs/synth.js weights {sustain 35, release 35, output 30}; lab-synth.test 40 passed (regression H3). Residual sustain issue: see REVIEW rows. |
| A5.11 | Mixer (lesson 39; 35/25/25/15) | PARTIAL | labs/mix.js:183 weights {isolate 30, preserve 20, balance 25, headroom 25}, which differs from the contract in labs-and-assessment.md. lab-mix.test 34 passed. |
| A5.12 | EQ (lesson 40; 40/40/20) | DONE | labs/eq.js weights {ratio 40, preserve 40, peak 20}; lab-eq.test 38 passed (regression M3: 374 Hz bell is not a pass; centre tolerance). labs-shell.cjs lesson 40 scores. |
| A5.13 | Balance (40/40/20: measured peak, relative balance, named graph) | MISSING | No lab implements this contract. labs/dynamics.js (lesson 41; transient 40, body 30, margin 30) and labs/phase.js (lesson 43; widen 35, mono 25, bass 25, polarity 15) are different objectives. |
| A5.14 | Instrumental arrangement (lesson 36; 30/30/20/20; manual 20) | PARTIAL | labs/arrangement.js weights {motif 30, variation 30, constraints 20, explanation 20}. lab-arrangement.test 23 passed (regressions M2). Explanation is self-reported (checkbox plus at least 40 characters); no separate manual-evidence record. |
| A5.15 | Ear checks: calibration and repeat, matched level, transcript fallback; no competence from reading text | DONE | app/academy/earcheck.js (596 lines): reference tone calibration, level-match item type, text fallback that never counts (content/earcheck/lesson-05.json). earcheck.test 24 passed; earcheck.cjs exit 0. Listening validation EXT. |
| A5.16 | Score Lab never starts audio; optional preview only on explicit button | DONE | No AudioContext or startAudio in app/scorelab (grep empty). |
| A5.17 | Lab intro (device support, time estimate), workspace tabs, results at heading, sticky bar with safe-area | PARTIAL | Results focus and sticky rule: labkit.cjs "320px horizontal overflow = 0, bar not sticky" and "not sticky when viewport height < 700". No intro page: no time estimate or device-support statement (grep empty). |
| A5.18 | Negative paths: unsupported audio, failed asset fetch, corrupted progress, incomplete form, stale mapping, concurrent edits | PARTIAL | Corrupted progress: state.test L3 block; shell-redraw.cjs. Unsupported audio: earcheck.cjs fallback. Failed manifest fetch falls back to an empty manifest (shell.js:179-181), not browser-tested. Concurrent edits: state.test cross-tab and lab-draft revision tests. Incomplete form and stale objective mapping not tested. |
| **A6 assessment** |
| A6.1 | Stage exams: briefing, timer, navigator, flag, review, submit warning | DONE | app/academy/exam.js (220 lines); exam.test 38 passed; exam.cjs exit 0. Navigator and flag not individually browser-tested. |
| A6.2 | Pass threshold 85%; strict per-lesson mastery | DONE | exam.js:20 PASS_PCT=85, LESSON_MIN_PCT=50; exam.test "85% boundary: 85/100 passes, 84/100 fails" and the item-mode overall boundary. |
| A6.3 | Item fields: itemId, objectiveId, version, difficulty, stimulusId, rationale per alternative, misconception, remediationLink, provenance, approval | PARTIAL | item-map.json holds itemId, lessonId, objectiveId, kind, method, version. Missing: difficulty, stimulusId, per-option rationale, misconception, remediationLink, provenance, approval. |
| A6.4 | Objective coverage requirement, not a global average | PARTIAL | exam.js:53-56 objectiveMode 'item': each objective with items needs one correct answer; exam.test "objectives met in both". Applies only to banks built from mapped items; 26 objectives have no items. |
| A6.5 | Equivalent retake variants; retry gated on remediation | PARTIAL | Retake lock applies only to a lesson below 50% or with an unmet objective (exam.js; exam.test lines 111-119). A score-only failure with full coverage may retake without remediation (advisory). No equivalent variant bank; reseeded shuffle only. |
| A6.6 | Only approved items count; signatures include item versions; stale invalidation | PARTIAL | Bank signature and stale archive: state.test "edited exam/question-bank signature -> recheck"; exam.test stale draft. No approval state in item-map.json. |
| A6.7 | Exam pass status persisted and visible to returning learners | DONE | shell-wire2.cjs "exam status: real pass (objectiveMode item) shown on the stage page, outline row and after reload" (exit 0). shell.js examLine (line 25). |
| A6.8 | Adequate bank size per stage (S1-GRID 3, S4-COLLAB 4, E-SWITCH 4 today) | PARTIAL | Mapped item counts: S1-GRID 3, S4-COLLAB 4, E-SWITCH 4. Below sensible coverage for those stages. |
| A6.9 | Distractor quality and question-to-objective alignment review | EXT | No independent review record. Needs a human reviewer. Previously MISSING. |
| A6.10 | Review and remediation queue; missed-objective retest; spaced revisit | PARTIAL | app/academy/review.js (99 lines): a miss stays in the queue until a later success; review.test 16 passed; #/review route (shell.js:38). No spaced revisit scheduling; no gated missed-objective retest. |
| A6.11 | Exam 5- and 1-minute announcements; expiry auto-submit | PARTIAL | exam.js:93 announceMark (pure; exam.test has one reference). Wall-clock deadline persisted (exam.js header). Real-time announcements and expiry auto-submit not browser-verified (UNVERIFIED). |
| A6.12 | Answers withheld until submission; draft resume; stale draft archived | DONE | exam.test (38 passed) covers grading at submission, draft handling and stale draft archive; exam.cjs exit 0. |
| **A7 discovery and portability** |
| A7.1 | Global search over headings, objective aliases and glossary; exact term before synonyms; no answer keys in snippets | DONE | app/search/search.js (232 lines); search.test 21 passed; shell.cjs "#/search/compressor" returns a match (exit 0). |
| A7.2 | Transcripts indexed | MISSING | No transcript data or index. "transcript" appears only in fallback copy (earcheck.js, video.js). |
| A7.3 | Search facets and scope; results with lesson and objective context; open target | PARTIAL | search.js supports facets (stageId, stages, match glossary or lesson) and pagination (header comment; search.test). shell.js has no facet or scope control. |
| A7.4 | Common-synonym search from mobile and desktop | PARTIAL | Desktop at 1280: shell.cjs. Mobile search not recorded. |
| A7.5 | Notes: per lesson; editor kept across interruptions; unresolved targets archived | PARTIAL | #/notes list, filter and edit (portability.js); unresolved bookmark targets archived (portability.js REASON_TEXT). Draft persistence across interruption not tested. |
| A7.6 | Bookmarks: add, edit, delete; saved cursor | PARTIAL | Add, update and delete in portability.js. No lesson-position cursor (no cursor in portability.js). |
| A7.7 | Import review with errors and accessible status | DONE | portability.js previewImport and applyImport; portability.test 19 passed; portability.cjs exit 0. |
| A7.8 | Progress: studied vs passed vs optional; attempts retained | DONE | portability.js:116 text defines studied, passed and optional; attempt counts in the summary (line 32). |
| A7.9 | Notes are not evidence of performance | PARTIAL | Notes are kept out of evidence (canonical.js). But mastery still requires a note of at least 20 characters (shell.js:69-70, `note: ... length>=20`), which conflicts with progress.md rule 5 ("supporting reflection rather than evidence"). Decision needed (BACKLOG D-1). |
| **A4 audio** |
| A4.1 | Diagnostic fixtures labelled; no synthetic pulse presented as dembow | PARTIAL | app/audio/manifest.json: 5 entries, kind synthetic-diagnostic, role fixture, label "not a bass part or musical example". grep for "dembow" in app/ returns nothing. Pilot page copy in app/pilot and content/pilot not audited on screen. |
| A4.2 | Single lifecycle owner; stop on navigation, pagehide, visibility; release contexts | DONE | app/audio/audio.js bindLifecycle (pagehide, blur, hashchange, popstate, hidden visibility). audio.test "bindLifecycle ... stop everything", "dispose closes the context". audio.cjs passes all lifecycle steps. shell-extras "AcademyAudio: route change stopped the fake player". |
| A4.3 | Playback controls: play/stop, two variants, position; no gesture dependency | PARTIAL | Play and stop after a trusted gesture; refused without one (audio.cjs). Two variants and a position control not implemented. |
| A4.4 | Measure actual browser audio; no oscillators after stop | PARTIAL | audio.cjs checks a registry of live nodes, not signal output. tests/browser/labs-audio.js measures real AudioContext output for the 10 legacy labs (11/11 ok). Canonical-shell audio is harness-only. |
| A4.5 | Musical replacements with rights and producer approval | EXT | Licensed assets and producer listening. |
| A4.6 | Asset manifest with role, rights and provenance | DONE | app/audio/manifest.json (role, license, provenance per entry); validateManifest checks in audio.test (22 pass). |
| **Instructional controls** |
| I1 | Video segments: objective, start/end, verified, checkpoints, fallback activity | PARTIAL | Implementation: content/video/segments.json, app/academy/video.js (472 lines), video.test 40 passed, video.cjs exit 0. Data: every segment `verified: null`, `synthetic: true`, empty videoId, so no real media. Verified media EXT. |
| I2 | Evidence checkpoints (provenance links) | DONE | docs/academy-research/evidence-checkpoints.md exists (research document). |
| I3 | Reference-product claims vs unknown CertMaster mechanisms labelled | PARTIAL | decisions.md and interface.md carry the labels. No in-app wording audit. |
| I4 | Motion only for state or audio change; reduced motion | PARTIAL | `prefers-reduced-motion` present in app/academy/index.html. Behaviour not browser-tested. |
| I5 | Meters: numeric text; announce limits | PARTIAL | Numeric dBFS text in Score Lab results. Limit announcements not verified. |
| **Portfolio / S4** |
| P1 | Portfolio: timeline, rubric, revision checklist, local filenames, share-free | PARTIAL | app/academy/portfolio.js (194 lines): reflection 40-4000 characters, checklist, lesson link, file metadata only (name, size, type, never contents). portfolio.test 24 pass; shell-extras "reflection of 96 characters persisted after reload". No timeline view; not linked to S4-PORTFOLIO. Previously MISSING. |
| P2 | Manual/rubric (human) evidence method for compose and arrangement | PARTIAL | portfolio.js RUBRIC_VERSION 'portfolio-v1' with checklist. No per-objective evaluator rubric. Arrangement explanation is the only manual lab evidence (A5.14). |
| **Release gates** |
| R1 | Exact source, deploy and rollback SHAs; build vs URL verification | PARTIAL | BASELINE.md SHAs (UNVERIFIED against git). Deploy verification EXT (no deployment permitted). |
| R2 | Fresh and migrated learners complete the loop (fail, revise, pass, reload) | DONE | Lesson 06 only: shell.cjs (fresh loop, migrated preview), scorelab.cjs, shell-redraw.cjs, all exit 0. Other labs: see A5.9-A5.14. |
| R3 | Desktop and 320/390 emulation; keyboard | DONE | Emulation: shell-ux.cjs, labkit.cjs, labs-all.cjs (20/20). Physical iOS Safari and Chromebook EXT; screen reader EXT. |
| R4 | Producer listening review | EXT | |
| R5 | Asset rights and public payload approval; no release without approval | EXT | |
| R6 | Authenticated CertMaster behaviour | EXT | No authenticated session evidence available. |
| R7 | Scratch pages removed before release | PARTIAL | app/scorelab/demo.html ("Score Lab demo") still present. app/academy exam-demo and portability-demo pages are gone. |
| R8 | Legacy app/pilot entry points redirect to the canonical shell | PARTIAL | app/pilot/index.html notice links to ../academy/index.html. No redirect. |

## Review findings: REVIEW-A8.md (round 1)

| Finding | Status | Evidence |
|---|---|---|
| D1 Sticky Score Lab bar covers focused controls at 320x568 (WCAG 2.4.11) | FIXED | labkit.js:142: sticky only when width and height are both >= 700. labkit.cjs "320px: horizontal overflow = 0, bar not sticky" and "not sticky when viewport height < 700" (exit 0). |
| D2 Lab pass with a failed objective (lesson 06 bass routing 20/30 passes at 90) | FIXED | Generic 80% floor (labkit.js:56-58; labkit.test "objective below 80% blocks pass"). Nav lab critical rule scorelab.js:224. No test names the nav-lab critical rule (BACKLOG T-05). |
| D3 Lesson 06 objectives L06-O1/O2 do not match what Score Lab scores | FIXED (content) | course.json L06-O1..O4 now: edit scope, Bass routing isolation, Keys preserved, Song-mode verification; weights 30/30/20/20 (scorelab.js:10). No automated assertion ties these IDs to the lab (BACKLOG T-16). |
| D4 Exam result not persisted; revisit shows intro only | FIXED | shell-wire2.cjs: exam status shown on stage page, outline row and after reload (exit 0). |
| D5 Legacy `last` resume ignored | FIXED | shell.js legacyLast (lines 163-165); shell-ux.cjs lines 155-162 (exit 0). |
| D6 About 70 outline tab stops before main | FIXED for skip-link path at 1280 | Probe: 9 tab stops reach `<main>` on #/lesson/06; #outline sits after `<main>` in the DOM. 320px not re-measured. |
| D7 Info: full-page screenshot artifact | N/A | Informational. |
| Section 6 Audio stop on navigation not verifiable | PARTIAL | Lifecycle now verified in the audio layer (audio.cjs: pagehide, blur, hashchange, dispose). Canonical lesson views still have no audio source, so the claim is for the harness only. |

## Review findings: REVIEW-A8-R2.md (round 2)

| Finding | Status | Evidence |
|---|---|---|
| H1 Roll: half-wrong chords pass at 80 | FIXED | lab-roll.test "regression H1: half-wrong chords do not pass via ScoreLabKit.score" (26 passed). |
| H2 Sidechain: depth 2 passes at 84 | FIXED | lab-sidechain.test "regression H2: depth 2 (shallow duck) is not a pass" (38 passed). |
| H3 Synth: 1 ms release passes | FIXED for release; residual OPEN | lab-synth.test "regression H3" (40 passed). Residual: sustain at 28/35 meets the 80% floor, so partial sustain can still pass. STATUS.md lists this. R2's seed-3 Node probe was not re-run. |
| M1 Phase: spread 0.35 passes; feedback names the exact target | FIXED | lab-phase.test "regression M1" (26 passed). phase.js:95-96 now gives only the window ("aim lo to hi"). |
| M2 Arrangement: structure-only pass with filler text | FIXED | lab-arrangement.test "regression M2" x3 (23 passed). |
| M3 EQ: 374 Hz bell (15% off) passes | FIXED | lab-eq.test "regression M3" x2 (38 passed). |
| M4 Forged legacy lab receipt passes the lab gate | OPEN (partly mitigated, EXT) | state.test M4/M5 consistency tests archive inconsistent receipts (checks-not-all-ok, score-total-mismatch, future-timestamp). A consistent forged receipt still passes. STATUS.md "Known integrity limits". Needs server-side attestation. |
| M5 Quiz answer key ships with the page | OPEN (EXT) | curriculum.json: all 72 lessons carry `correct`. Needs a grading service. |
| L1 Dynamics and mix: no trivial pass found | INFO | Mix: no one-action pass (R2, not re-run). Dynamics margin thin. |
| L2 Stale mastery line after a lab receipt | FIXED | shell-redraw.cjs (exit 0); STATUS.md refreshStatus. |
| L3 Corrupt lab-receipt key dropped silently | FIXED | state.test "L3: corrupt lab-receipts JSON is reported by the preview", "L3: import archives the corrupt receipts text verbatim with reason corrupt-json"; shell-redraw.cjs. |
| Section 3 Exam retake lock falls back to all lessons | FIXED | exam.js examStatus; exam.test lines 111-119 ("locks NOTHING" at full coverage; lesson below 50% locks only that lesson). |
| Section 5 D1 and D6 | See above | D1 verified fixed; D6 measured fixed on the skip-link path. |
| Section 1 labs not clicked through the UI (voice, melody, mix, eq, dynamics, arrangement) | PARTIAL | labs-all.cjs mounts all ten Try pages at 2 widths (20/20). Click-through pass only verified for roll and eq (labs-shell.cjs). |

## Counts

Criteria table (105 rows): DONE 44, PARTIAL 53, MISSING 2 (A5.13 balance lab, A7.2 transcripts), EXT 5 (A4.5, A6.9, R4, R5, R6), UNVERIFIED 1 (G3). Previous audit comparison: MISSING fell from about 30 rows to 2, mainly because labs, video, audio, portfolio, review, earcheck and search now exist. PARTIAL is the main remaining category.

Review findings: REVIEW-A8: D1 to D6 fixed (D6 on the skip-link path), D7 informational, section 6 (audio stop on navigation) partly open. REVIEW-A8-R2: H1, H2, M1, M2, M3, L2, L3 and the exam retake lock are fixed; H3 is fixed for the 1 ms release but leaves a sustain residual; M4 and M5 are open and external; L1 is informational.

## Caveats

- Git was not used in this run. G1, G3, G4 and R1 are not verified against git.
- Browser scripts were run once each; REVIEW-A8 and REVIEW-A8-R2 probes were not re-run, except the tab-order probe described above.
- DONE for Score Lab applies to lesson 06 fully and to the ten legacy labs at definition and mount level. Full UI pass-through for the other labs is open (BACKLOG T-11).
- Score Lab and quiz results are self-study records. They are not competence evidence while M4 and M5 stand (STATUS.md).
- Nothing here is a fabricated pass. Items marked UNVERIFIED were not checked.
