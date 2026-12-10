# Academy acceptance audit: independent reviewer (branch claude/academy-slice)

Date: 2026-12-10. Read-only review; no code, commit or server change. The only file written is this one.

## Scope and method

- Branch `claude/academy-slice`. HEAD was `ebcaf2e` when the review started and `19a5f85` (`T-29: reduced-motion and 320px/200% text reflow browser test`) when it ended; the branch moved during the run. The working tree was clean at the end (`git status --short` empty). Verdicts below are for the tree as read, which includes both commits.
- Every criterion row in `docs/academy/AUDIT.md` (105 rows), every task in `docs/academy/BACKLOG.md` (T-01 to T-35), the decisions D-1 to D-4, the external blockers X-1 to X-15, and the completion lists in `docs/SPRINT_NOW.md` and `AGENTS.md` were checked.
- Evidence is from grep and reading the current tree. Node tests were re-run (all `tests/run.js` and `tests/*.test.js`, exit codes and summary lines read). Browser scripts (`tests/browser/*.cjs`) were NOT re-run; for browser-backed rows the verdict rests on the script's presence and content, and the row says so. The server on 8124 was not touched.
- Verdict key: MET (evidence in the tree for the acceptance text), PARTIAL (some acceptance met, named gap remains), OPEN (work remains and is not blocked by an outside party), EXTERNAL (blocked on a person, device, rights or service outside this repo).
- Where a row says "cited", the AUDIT names a test and I confirmed the test file exists, but I did not re-read the assertion.

### Node run (this review, `NODE_PATH=$(npm root -g)`)

All 26 files exit 0 and print no failure summary: `tests/run.js` 28 passed; then `audio` 31, `canonical` 7, `course` 39, `earcheck` 24, `exam` 62, `lab-arrangement` 34, `lab-balance` 46, `lab-dynamics` 39, `lab-eq` 47, `lab-melody` 31, `lab-mix` 43, `lab-phase` 35, `lab-roll` 35, `lab-sidechain` 50, `lab-synth` 51, `lab-voice` 29, `labkit` 34, `pilot-audio` 28, `portability` 27, `portfolio` 26, `review` 18, `scorelab` 30, `search` 31, `state` 50, `video` 40. Total 915 reported passes, 0 failed.

AUDIT.md (lines 11-47) reports 25 files and 754 passes. Those figures are stale. `tests/canonical.test.js` is not in its table and several per-file counts have moved (exam 46 to 62, lab-balance 37 to 46, search 21 to 31, lab-eq 38 to 47).

### Browser inventory

The tree holds 32 browser scripts: 31 `tests/browser/*.cjs` plus `labs-audio.js`. AUDIT.md line 47 and BACKLOG.md line 5 say 21 `.cjs` scripts. Not re-run here.

## Criteria table: AUDIT.md rows

| # | Requirement | Verdict | Evidence / note |
|---|---|---|---|
| G1 | Work on child branch; main and research immutable | PARTIAL | Branch is `claude/academy-slice`. STATUS.md:4 says not merged. origin/main is `bc665967e` (STATUS.md:61), not the 3c64ed2 in AGENTS/BASELINE. Main immutability not checked against the remote in this run. |
| G2 | Preserve routes, IDs, raw progress, backups, music files | PARTIAL | IDs 01-72 unique (course.test). Redirect stubs: `index.html` lines 1-3 and `app/pilot/index.html:3` (`location.replace`, no storage writes). `content/pilot/index.html` still exists as a parallel classroom. Byte-level key checks are in `tests/browser/legacy-entry.cjs` (sha256, not re-run). |
| G3 | Research docs unmodified | MET | `git diff 5a629144 HEAD -- docs/academy-research` is empty (run this review). |
| G4 | Journal commits, failures, tests; verify remote; unique journals | PARTIAL | One journal, `coordination/journals/claude-20261209-academy.md`, 4 lines; no per-commit entries. STATUS.md:59-60 cites `git ls-remote` after each push, but no remote SHA is recorded for the current HEAD. |
| G5 | Record usage only if observable | MET | STATUS.md:4 and journal say telemetry unavailable; no percentages in the docs. |
| A0.1 | Source, deploy and rollback SHAs; dependency inventory | PARTIAL | BASELINE.md SHAs exist as commits (`3c64ed2`, `5aacc262`, `5a629144`, rollback `54c29335`). Only 3c64ed2 and 5a629144 were checked with `git cat-file`; rollback and integration SHAs not checked. Live main has moved (see G1). |
| A0.2 | Reproducible test baseline | MET | 26 Node files exit 0, 915 passes (this review). Browser baseline not re-run. |
| A1.1 | Additive canonical adapters; versioned evidence | MET | `app/state/canonical.js` present; `tests/canonical.test.js` 7 passed; `tests/state.test.js` 50 passed. |
| A1.2 | Read-only inventory, then migration preview | MET | `tests/state.test.js` "inventory lists every known key read-only" (name found). |
| A1.3 | Snapshot; stage-then-promote; rollback leaves legacy intact | MET | `tests/state.test.js` "rollback removes only canonical/staging; legacy intact" (name found); `tests/browser/portability.cjs` "rollback keeps legacy bytes" (cited, not re-run). |
| A1.4 | Malformed, oversized, quota, repeat, interrupted, cross-tab inputs | MET | "quota on import" in `tests/portability.test.js` and `tests/browser/portability.cjs`; state.test corrupt/oversized/quota cases cited. |
| A1.5 | Dedup by origin, attempt, hash; preserve conflicting drafts | MET | `tests/state.test.js` "conflicting lab drafts preserved by revision" (name found). |
| A1.6 | Inventory v1-v4 keys, receipts, pilot, w01, bookmarks, tabs | MET | `tests/state.test.js` "mapping: pilot/w01/bookmark/tab keys reported per key" (name found). |
| A1.7 | Separate music IndexedDB inventory; never export audio | MET | Metadata export with `audio: 'excluded'` in `app/academy/portability.js`. Seeded-database browser check exists: `tests/browser/music-inventory.cjs:3-7` seeds `producer-academy-music` and checks no blob bytes in status or export. Not re-run. (BACKLOG T-31 still says PARTIAL; stale.) |
| A1.8 | Crosswalk: pass kept, mastery only on approved equivalence | PARTIAL | Bank-change recheck works (state.test "edited exam ... recheck", name found). Crosswalk is heuristic; no equivalence approval record exists. |
| A1.9 | Resume: deep link wins, reason exposed | MET | `tests/state.test.js` "resolveResume" (name found); `tests/browser/shell-ux.cjs` "legacy last=06 resumes from Home" (name found). |
| A1.10 | Versioned export envelope with histories, notes, bookmarks, drafts | MET | `tests/canonical.test.js:47-53` export/import round trip including bookmark cursor. |
| A1.11 | Oversized and quota messages shown in context | MET | "quota on import: message in context, nothing written" in `tests/portability.test.js` and `tests/browser/portability.cjs`. |
| A2.1 | One canonical entry; no duplicate classrooms | PARTIAL | `app/academy/index.html` is canonical; legacy entries redirect. `content/pilot/index.html` still exists (checked). Retiring it needs a decision. |
| A2.2 | First visit reaches first audible or guided exercise | PARTIAL | `#/welcome` leads to lesson 06 (shell.js welcome, `tests/browser/shell-welcome.cjs`). The first exercise is a Score Lab on a model, not audio. D-4 open. |
| A2.3 | Deep links, back/forward, legacy deep links | MET | shell.js route parse covers lesson, exam, stage, progress, notes, search, welcome; root `index.html` redirect for `?lesson=` and `#lesson-NN`; `tests/browser/legacy-entry.cjs`. |
| A2.4 | Continue with reason; outline by semester and stage | MET | `tests/browser/shell-ux.cjs` at 320/390/1280 (cited). |
| A2.5 | Persistent progress summary, required vs elective | MET | Outline "Required course" text and progress bars (cited, `tests/browser/portability.cjs`). |
| A2.6 | Welcome: experience selector, first project, optional audio check | PARTIAL | Optional audio check present: `app/academy/shell.js:216` ("Optional audio check" ... "Skip for now"); plays a labelled test tone after a tap only. Not the earcheck calibration. |
| A2.7 | Module screen: breadcrumb, outcome, applied project, readiness | PARTIAL | Readiness checklist present (shell.js stagePage; `tests/browser/shell-backlog.cjs` T-33). No applied-project block. |
| A2.8 | Lesson: objectives; Learn/Try/Check/Reflect; previous/continue | MET | `app/academy/lesson-view.js` stages and `navBlock()`; `tests/browser/shell-ux.cjs` navigation (cited). |
| A2.9 | Mobile outline and notes as sheets with focus return | MET | AUDIT row says OPEN and is stale. `app/academy/shell.js:147-162` outline sheet: `role=dialog`, `aria-modal`, Tab cycles inside, Escape closes to trigger. `app/academy/lesson-view.js:19-32` notes sheet. Inert background `shell.js:149-156`. Tests: `tests/browser/shell-mobile.cjs`, `tests/browser/shell-inert.cjs` (present, not re-run). |
| A2.10 | Header search button or full-screen search on phone; back restores query | PARTIAL | AUDIT "no full-screen search button" is stale: `#qbtn` (`shell.js:288-318`) opens `#sfs` overlay with scope selector. Back restoring query and position: code path `SEARCH.pos` exists but no browser assertion (BACKLOG T-15). |
| A2.11 | Gate by prerequisites; locked deep link explained; locked preview | PARTIAL | Gating covered by `tests/browser/shell-wire2.cjs`, `shell.cjs`. Worked preview `shell.js:208` (`workedPreview`) with no answer keys (T-34). Locked deep-link explanation not re-counted. |
| A2.12 | Keyboard everywhere; focus; skip link; live regions | PARTIAL | `labkit.js:169,171` results and notice have `role=status`, `aria-live=polite` (confirmed). Screen-reader runs are EXT (X-7). |
| A2.13 | 320 no overflow; 390; 1280; 200% zoom; ChromeOS | PARTIAL | 320/390/1280 overflow checks cited. 200% proxy now tested: `tests/browser/shell-ux.cjs:245-267` (640x480 at deviceScaleFactor 2). ChromeOS is EXT (X-7). |
| A2.14 | No autoplay; no no-op buttons; lazy media; fallbacks | PARTIAL | No-gesture refusal in `tests/browser/audio.cjs`. No-op button audit `tests/browser/shell-ux.cjs:234` (section 8) and lab control sweep `tests/browser/labs-sweep.cjs`. Whole-app sweep coverage not established. |
| A3.1 | All 72 IDs exactly once in stage crosswalk | MET | `tests/course.test.js` "all 72 legacy ids appear exactly once across stages" (name found). course.json has 72 lessons. |
| A3.2 | Four semesters; prerequisites; acyclic; invalid graphs fail | PARTIAL | `tests/course.test.js` "stage parents exist, core stages depend only on core, graph acyclic" (name found). No negative fixture (missing or cyclic graph must fail) found. |
| A3.3 | Stage graph matches curriculum.md | MET | course.test pins the 22-stage crosswalk (course.json has 22 stages, 7 electives). |
| A3.4 | Measurable objectives: verb plus observable evidence | PARTIAL | 157 objectives (confirmed). Verb check in course.test T-26. Evidence-phrase listing for all 157 does not exist; subjective pinned set not empty (L11-O2). |
| A3.5 | Objective-to-assessment matrix | PARTIAL | 26 objectives with no item and no lab (`app/data/unassessed-objectives.json` count 26, confirmed). Pinned in course.test; not closed. |
| A3.6 | Lesson template: worked, hear-and-predict, transfer, reflection | PARTIAL | Lesson fields present; transfer variants only for Score Lab lessons. Not re-counted. |
| A3.7 | S1-SETUP, GRID, PITCH, HARM independently testable | PARTIAL | Mapped items: S1-GRID 3, S1-PITCH 12, S1-HARM 24, S1-SETUP 10 (item-map.json, measured). Score Lab only on lesson 06 in stage S1-SETUP. |
| A3.8 | Real FL Studio control names; manual check | OPEN | `docs/academy/fl-controls.md` does not exist (checked). FL C5=60 convention is checked in `tests/run.js` line 24. Manual access per `docs/academy-research/fl-studio.md:3` (not EXTERNAL). |
| A3.9 | Practical-first start with audible result | PARTIAL | S1-SETUP is first; its exercise is a model-based Score Lab with no audible result. D-4 open. |
| A3.10 | Glossary, headings, transcripts for search | PARTIAL | Headings 72 of 72. Glossary coverage 40 of 72 per course.test T-27 pin (`app/data/glossary.json`). No transcripts (A7.2). |
| A3.11 | New stage: worked case, fixture, scored failure, two solutions | PARTIAL | Labs with two valid solutions present for 10 labs plus lesson 06 (`tests/scorelab.test.js` "valid solution A/B"). 61 of 72 lessons have no practical. |
| A3.12 | Direct monitoring and buffer taught in 45 | PARTIAL | Lesson 45 exists (AUDIT). Content not audited in this review. |
| A3.13 | Electives: open when parent complete; never block core | PARTIAL | Electives excluded from required percentage; "Preview only" callout at `shell.js:190`. Elective exam completion rule not verified. |
| A5.1 | Objective-level scoring, feedback, retry, resume | MET | `app/scorelab/scorelab.js`; `tests/scorelab.test.js` 30 passed (this review). |
| A5.2 | 30/30/20/20 weights for FL navigation | MET | `app/scorelab/scorelab.js:10` `WEIGHTS = { scope: 30, route: 30, keys: 20, song: 20 }`. |
| A5.3 | Observed vs expected; alternatives; partial credit; critical failures | MET | `tests/scorelab.test.js` valid solutions A and B (lines 7-28); "critical failure holds despite high partial credit" (name found). |
| A5.4 | Stale after edit; prior attempts kept; Reset | MET | `tests/scorelab.test.js` and `tests/labkit.test.js` "stale after edit" (name found). |
| A5.5 | Two retry modes: adjust and equivalent transfer | MET | `tests/labkit.test.js` and `tests/lab-arrangement.test.js` "transfer seeds differ" (name found); `app/scorelab/labkit.js` transfer mode. |
| A5.6 | Scoring contract fields; unscorable path | MET | `tests/labkit.test.js` "unscorable is never zero or pass" (name found). |
| A5.7 | Old receipts preserved and versioned | MET | `tests/scorelab.test.js` "legacy receipts (schema ...)" (name found). |
| A5.8 | Pass requires each objective met or critical | MET | `app/scorelab/labkit.js:59` pass rule (total, no critical, every objective at floor, revision > 0). `tests/scorelab.test.js` T-05 routing case (line 72). AUDIT cites :61; line moved. |
| A5.9 | Piano roll 40/30/30 | MET | `app/scorelab/labs/roll.js:198` `{ chord: 40, rhythm: 30, bass: 30 }`; `tests/lab-roll.test.js` 35 passed. |
| A5.10 | Sub envelope 35/35/30 | MET | `app/scorelab/labs/synth.js:10` `WEIGHTS = { sustain: 35, release: 35, output: 30 }`; `tests/lab-synth.test.js` T-06 and H3 regressions (3 mentions of T-06). |
| A5.11 | Mixer 35/25/25/15 | MET | `app/scorelab/labs/mix.js:183`; `tests/lab-mix.test.js` "master-only gain fails"; `tests/lab-balance.test.js` monitor-only case. |
| A5.12 | EQ 40/40/20 | MET | `app/scorelab/labs/eq.js:146` `{ ratio: 40, preserve: 40, peak: 20 }`; `tests/lab-eq.test.js` 47 passed. |
| A5.13 | Balance 40/40/20 on lesson 41 | MET | `app/scorelab/labs/balance.js:168` `{ peak: 40, balance: 40, graph: 20 }`; lesson 41 `labs` includes `balance` (course.json); `tests/lab-balance.test.js` 46 passed. |
| A5.14 | Arrangement 30/30/20/20 plus manual 20 | MET | `app/scorelab/labs/arrangement.js:18` `{ motif: 30, variation: 30, constraints: 20, explanation: 20 }`; `tests/lab-arrangement.test.js` manual/self-reported cases (13 mentions of "manual"). Listening validation is EXT (X-8 scope). |
| A5.15 | Ear checks: calibration, repeat, matched level, transcript fallback | MET | `app/audio/earcheck.js`, `tests/earcheck.test.js` 24 passed. Listening validation on real devices is EXT (X-6). |
| A5.16 | Score Lab never starts audio | MET | `grep AudioContext|startAudio app/scorelab` returns nothing. |
| A5.17 | Lab intro, workspace tabs, results at heading, sticky bar | PARTIAL | `app/academy/lesson-view.js:84` `labIntro` and `shell.js:77` render "Before you start". Workspace tabs absent (no tablist in `app/scorelab/labkit.js`). |
| A5.18 | Negative paths: unsupported audio, failed fetch, corrupt progress, concurrent edits | PARTIAL | `tests/browser/shell-negative.cjs` 5 scenarios (cited); `tests/labkit.test.js` draft conflict and unscorable. Failed manifest fetch not browser-tested. |
| A6.1 | Stage exams: briefing, timer, navigator, flag, review, submit warning | MET | `app/academy/exam.js` flagging text and submit warning; `tests/exam.test.js` 62 passed; `tests/browser/exam.cjs`. Navigator and flag not individually browser-tested (caveat). |
| A6.2 | Pass 85%; per-lesson mastery | MET | `app/academy/exam.js:26` `PASS_PCT=85, LESSON_MIN_PCT=50`. |
| A6.3 | Item fields incl. rationale per alternative | PARTIAL | `app/data/item-meta.json` (275 items) has approval `unreviewed`, provenance, and null difficulty, misconception, remediationLink, stimulusId. No per-option rationale. |
| A6.4 | Objective coverage, not global average | PARTIAL | objectiveMode in exam.js; `tests/exam.test.js` "objectives met in both" (name found). 26 objectives have no items. |
| A6.5 | Equivalent retake variants; retry gated on remediation | PARTIAL | Stage forms avoid last attempt's items where the bank allows (exam.test T-23). Bank-limited; no approved variant bank. Retake gating is advisory. |
| A6.6 | Only approved items count; signature includes versions; stale invalidation | PARTIAL | `exam.js:63` `bankSignature(stage,lessons,itemMeta,opts)` accepts approval and version, but `app/academy/shell.js:106` `examSig` calls it without `itemMeta`. Deliberate (STATUS.md:63-65). AUDIT cites exam.js:44; stale. |
| A6.7 | Exam pass persisted and visible on return | MET | `tests/browser/shell-wire2.cjs` "exam status: real pass shown on the stage page, outline row and after reload" (name found). |
| A6.8 | Adequate bank size per stage | OPEN | Mapped items: S1-GRID 3, S4-COLLAB 4, E-SWITCH 4 (item-map.json, measured). Target at least 8. Content approval needed (X-15). |
| A6.9 | Distractor and alignment review by a human | EXTERNAL | No independent review record (X-4). |
| A6.10 | Review queue; missed-objective retest; spaced revisit | PARTIAL | `app/academy/review.js` intervals; `tests/review.test.js` 18 passed. Gated missed-objective retest not verified. |
| A6.11 | Exam 5- and 1-minute announcements; expiry auto-submit | MET | `tests/browser/exam.cjs` clockScenario (page.clock; 2 references); `tests/exam.test.js` "announceMark". |
| A6.12 | Answers withheld; draft resume; stale draft archived | MET | `tests/exam.test.js` stale-draft and grading tests (name found); `tests/browser/shell-negative.cjs`. |
| A7.1 | Global search over headings, aliases, glossary; no answer keys in snippets | MET | `app/search/search.js`; `tests/search.test.js` 31 passed. |
| A7.2 | Transcripts indexed | OPEN | No transcript index in `app/search/search.js` (grep). Segments in `content/video/segments.json` are synthetic text only. Indexing those text fields is actionable (T-28). Real transcripts are EXT (X-5). |
| A7.3 | Facets and scope; results with context | PARTIAL | Facets and pagination in search.js. Scope selector now exists in the overlay only (`search.js:24,176-179`; `tests/browser/search-scope.cjs`). No scope on results page by design. |
| A7.4 | Common-synonym search from mobile and desktop | PARTIAL | Desktop tested. Mobile synonym query not recorded (BACKLOG T-15). |
| A7.5 | Notes per lesson; editor kept across interruptions | PARTIAL | `#/notes` list, filter, edit present. No browser assertion that draft text survives reload (grep of `tests/browser/portability.cjs`, `bookmark-cursor.cjs` finds no draft check). BACKLOG T-22 says done (commit 0f8da95); not evidenced in this tree. |
| A7.6 | Bookmarks: add, edit, delete; saved cursor | MET | Cursor on existing bookmarks: `app/academy/portability.js:106-111` `setBookmarkCursor`; `tests/browser/bookmark-cursor.cjs`; `tests/canonical.test.js` cursor sanitisation. AUDIT "no lesson-position cursor" is stale. |
| A7.7 | Import review with errors and accessible status | MET | `app/academy/portability.js` previewImport/applyImport; `tests/portability.test.js` 27 passed. |
| A7.8 | Studied vs passed vs optional; attempts retained | MET | portability.js definitions; `tests/portability.test.js` (cited, not re-read). |
| A7.9 | Notes are not evidence of performance | OPEN | Mastery still needs a note of at least 20 characters: `app/academy/shell.js:98` `note:...length>=20`. No "note is not evidence" test exists. Blocked on D-1 (decision). |
| A4.1 | Diagnostic fixtures labelled; no dembow claim | PARTIAL | `app/audio/manifest.json` labels; `tests/pilot-audio.test.js` 28 passed. `docs/academy/AUDIO-COPY-INVENTORY.md` (72 lines) covers manifest and classroom copy; nav-lab and engine labels not inventoried (AUDIT-R4). |
| A4.2 | Single lifecycle owner; stop on navigation | MET | `app/audio/audio.js` `bindLifecycle` (3 references); `tests/audio.test.js` 31 passed; `tests/browser/audio.cjs`. |
| A4.3 | Play/stop, two variants, position; no gesture dependency | PARTIAL | Controller now has variants A/B and stereo position: `app/audio/audio.js:11-27` (`play(..., {variant, position})`, `player.setVariant`, `player.setPosition`). No UI calls them (grep `setVariant|setPosition` outside audio.js is empty). AUDIT and BACKLOG T-21 "not implemented" are stale. |
| A4.4 | Measure actual browser audio; no oscillators after stop | PARTIAL | `tests/browser/labs-audio.js` measures legacy labs; canonical shell audio is harness-only. |
| A4.5 | Musical replacements with rights and producer approval | EXTERNAL | X-3. |
| A4.6 | Asset manifest with role, rights, provenance | MET | `app/audio/manifest.json`; `validateManifest` in `tests/audio.test.js` and `tests/pilot-audio.test.js`. |
| I1 | Video segments: objective, verified, checkpoints, fallback | PARTIAL | `app/academy/video.js`; `tests/video.test.js` 40 passed. All segments synthetic and `verified: null` (X-5). |
| I2 | Evidence checkpoints (provenance links) | MET | `docs/academy-research/evidence-checkpoints.md` present. |
| I3 | Reference-product claims labelled | PARTIAL | Labels in research docs. No in-app wording audit. |
| I4 | Motion only for state or audio change; reduced motion | PARTIAL | `tests/browser/reduced-motion-zoom.cjs` checks no animation or transition over 0.01s on main routes under reduced motion (not re-run). Outline transition purpose not audited. |
| I5 | Meters: numeric text; announce limits | PARTIAL | Numeric text present. Master over-limit announcement cited in BACKLOG T-32 (`tests/browser/announcements.cjs`). Meter limit announcements in general not implemented (BACKLOG T-32). |
| P1 | Portfolio: timeline, rubric, revision checklist, local files, share-free | PARTIAL | `app/academy/portfolio.js:20-22,50-51` `timelineOf` and timeline (AUDIT "no timeline view" is stale). Reflection 40-4000 chars, checklist, file metadata only. Rubric is a version string (`portfolio-v1`); no per-criterion rubric. |
| P2 | Manual/rubric evidence for compose and arrangement | PARTIAL | Arrangement explanation recorded as manual, self-reported (`tests/lab-arrangement.test.js`, T-25). No per-objective evaluator rubric. |
| R1 | Exact source, deploy and rollback SHAs; URL verification | EXTERNAL | SHAs recorded in BASELINE.md; deployment verification is EXT (X-11) and no deploy is permitted. |
| R2 | Fresh and migrated learners complete the loop | MET | `tests/browser/shell.cjs`, `scorelab.cjs`, `shell-redraw.cjs`; `tests/browser/shell-passthrough.cjs` 11/11 lab runs (cited, not re-run). |
| R3 | Desktop and 320/390 emulation; keyboard | PARTIAL | Emulation covered by `shell-ux.cjs`, `labkit.cjs`, `labs-all.cjs` (cited). Physical iOS and Chromebook are EXT (X-7). |
| R4 | Producer listening review | EXTERNAL | X-8. |
| R5 | Asset rights and public payload approval | EXTERNAL | X-9. |
| R6 | Authenticated CertMaster behaviour | EXTERNAL | X-10. |
| R7 | Scratch pages removed before release | MET | `app/scorelab/demo.html` does not exist (checked); harness at `tests/fixtures/scorelab-harness.html`. |
| R8 | Legacy app/pilot entries redirect to canonical shell | MET | `app/pilot/index.html:3` `location.replace('../academy/index.html...')` unless `?pilot=1`; `tests/browser/legacy-entry.cjs`. |

Counts for the 105 rows: MET 51, PARTIAL 44, OPEN 4 (A3.8, A6.8, A7.2, A7.9), EXTERNAL 6 (A4.5, A6.9, R1, R4, R5, R6). Rows marked PARTIAL that carry an EXT component (A2.12, A2.13, R3, A5.15 is MET with its listening step external) are counted as PARTIAL.

## Review-round findings (REVIEW-A8, A8-R2, A8-R3, AUDIT-R4)

| Finding | Verdict | Evidence |
|---|---|---|
| A8 D1 sticky bar covers controls at 320x568 | MET | labkit sticky only at width and height >= 700 (AUDIT, cited). |
| A8 D2 pass with failed objective | MET | labkit.js:59 80% floor; scorelab.test T-05. |
| A8 D3 lesson 06 objectives vs lab | MET | course.test T-16 (name found). |
| A8 D4 exam result not persisted | MET | shell-wire2.cjs "exam status" (name found). |
| A8 D5 legacy `last` resume | MET | shell-ux.cjs "legacy last=06" (name found). |
| A8 D6 outline tab stops before main | MET (skip-link path) | Probe from earlier run, not repeated. |
| A8-R2 H1 roll | MET | `tests/lab-roll.test.js` "regression H1" (name found). |
| A8-R2 H2 sidechain depth 2 | MET | `tests/lab-sidechain.test.js` "regression H2" (name found). |
| A8-R2 H3 synth release | MET | `tests/lab-synth.test.js` "regression H3" (name found). |
| A8-R2 M1 phase spread | MET | `tests/lab-phase.test.js` "regression M1" (name found). |
| A8-R2 M2 arrangement filler | MET | `tests/lab-arrangement.test.js` "regression M2" (name found). |
| A8-R2 M3 EQ bell | MET | `tests/lab-eq.test.js` "regression M3" (name found). |
| A8-R2 M4 forged consistent legacy receipt | EXTERNAL | Known integrity limit, STATUS.md:41-48; needs grading service (X-1). |
| A8-R2 M5 answer key ships with page | EXTERNAL | `correct` in curriculum.json and bank (X-2); STATUS.md:42. |
| A8-R2 L2 stale mastery line | MET | `tests/browser/shell-redraw.cjs`. |
| A8-R2 L3 corrupt receipt silent | MET | `tests/state.test.js` L3 block. |
| A8-R2 exam retake lock | MET | `tests/exam.test.js` retake-lock cases (cited). |
| A8-R2 section 1 labs not clicked through UI | MET | `tests/browser/shell-passthrough.cjs` (cited, not re-run). |
| A8-R3 N1 sidechain transfer seed 1 single edit passes | MET | `tests/lab-sidechain.test.js:243` "regression N1: seed 1 key bass->kick alone is not a pass". |
| A8-R3 N2 exam silently falls back to lesson-only grading | PARTIAL | Fallback still exists (`shell.js:21-23`, `itemMap()` returns null on failure), but fallback evidence is marked provisional `exam-v1` (`shell.js:311-312`, `markProvisional`). Disclosed, not silent. |
| A8-R3 N3 background not inert under sheets | MET | `shell.js:149-156` `syncInert`; `tests/browser/shell-inert.cjs`; commit 50badef. |
| A8-R3 N4 Learn text contains Check answers in about 17 lessons | OPEN | Not verified in this review. Content decision. |
| A8-R3 N5 itemMeta not wired into shell | OPEN (decision) | Deliberate, STATUS.md:63-65. |
| A8-R3 N6 pilot redirect drops `#lesson-NN` | MET | `app/pilot/index.html:3` regex keeps `#/lesson/NN`. |
| A8-R3 N7 UI sweep found no candidates for melody and arrangement | INFO | |
| AUDIT-R4 T-14, T-19, T-20 verdicts | Superseded | T-14 MET (confirmed above). T-19 PARTIAL. T-20 OPEN (fl-controls.md absent). |

## Backlog tasks (BACKLOG.md T-01 to T-35)

| Task | Verdict | Evidence / note |
|---|---|---|
| T-01 Governance verification | PARTIAL | Research diff empty (verified). Remote SHA not matched to HEAD (`19a5f85`); STATUS.md:3, :68 cite older SHAs. |
| T-02 Objective coverage, 26 objectives | OPEN | 26 unmapped confirmed. Authoring needs approved content (X-15). |
| T-03 Mixer alignment | MET | `app/scorelab/labs/mix.js:183`; lab-mix.test. |
| T-04 Balance lab | MET | `balance.js:168`; lesson 41 labs; lab-balance.test 46. |
| T-05 Nav-lab critical rule test | MET | scorelab.test line 72. Mutation check not recorded (BACKLOG says so). |
| T-06 Synth sustain residual | MET | lab-synth.test "regression T-06" (3 T-06 mentions). |
| T-07 Item metadata and approval state | PARTIAL | item-meta.json present. Signature lacks approval (`shell.js:106`). Migration decision D-3 open. |
| T-08 Bank sizes | OPEN | S1-GRID 3, S4-COLLAB 4, E-SWITCH 4. Content (X-15). |
| T-09 Legacy entry redirects | MET | root index.html and app/pilot redirect; legacy-entry.cjs. |
| T-10 Remove scratch page | MET | demo.html absent. |
| T-11 Ten legacy labs pass-through | MET | `tests/browser/shell-passthrough.cjs` (cited, not re-run). |
| T-12 Lab introduction | MET | `lesson-view.js:84` and `shell.js:77`. Node coverage absent (BACKLOG notes). |
| T-13 Welcome optional audio check | MET | `shell.js:216`; `tests/browser/shell-welcome.cjs`. D-4 still open. |
| T-14 Mobile sheets | MET | See A2.9. BACKLOG line 76 and summary line 11 still say OPEN. |
| T-15 Search overlay, facets, scope | PARTIAL | Overlay and scope present (`search.js:24`, `shell.js:288`). Back-restore assertion missing. Mobile synonym not recorded. |
| T-16 Lesson 06 objective assertion | MET | course.test T-16 (2 mentions). |
| T-17 Mastery note rule (D-1) | OPEN | `shell.js:98`. No test. Decision D-1. |
| T-18 Exam timer announcements | MET | `tests/browser/exam.cjs` clockScenario; exam.test announceMark. |
| T-19 Audio copy audit | PARTIAL | AUDIO-COPY-INVENTORY.md present; nav-lab.js and engine.mjs labels not inventoried. |
| T-20 FL control names | OPEN | fl-controls.md absent. Actionable (manual access per fl-studio.md:3). |
| T-21 Audio variants and position | PARTIAL | Controller implemented (audio.js:11-27). No UI. Browser output measurement harness-only. BACKLOG text "not implemented" is stale. |
| T-22 Notes draft and bookmark cursor | PARTIAL | Bookmark cursor MET (portability.js:106-111, bookmark-cursor.cjs). Draft persistence not evidenced in tree. |
| T-23 Retake variants and spaced review | MET | review.test 18 passed; exam T-23 section (cited). |
| T-24 Portfolio timeline and S4 link | MET | `portfolio.js:50-51`; `tests/browser/portfolio-timeline.cjs` (not re-run). BACKLOG line 130 "no timeline" is stale. |
| T-25 Manual evidence for arrangement | MET | lab-arrangement.test manual cases (13 mentions). |
| T-26 Observable objective wording | PARTIAL | 157 verb-initial; subjective pinned set not empty; no evidence-phrase listing. |
| T-27 Glossary coverage | OPEN | 40 of 72 pinned. Needs source text or decision. |
| T-28 Transcripts for search | OPEN | No index. Actionable for synthetic segment text; real transcripts EXT. |
| T-29 Motion, zoom, no-op buttons | PARTIAL | Reduced motion and 200% proxy and no-op audit now present (`reduced-motion-zoom.cjs`, `shell-ux.cjs:234-267`). BACKLOG line 156 still lists them as remaining; stale. Outline-transition coverage not confirmed. |
| T-30 Lab negative paths | MET | shell-negative.cjs 5 scenarios (cited); labkit.test draft conflict. Caveat: incomplete-form case not named. |
| T-31 Music IndexedDB inventory | MET | `tests/browser/music-inventory.cjs` seeds a real `producer-academy-music` DB (not re-run). BACKLOG line 166 says no such check; stale. |
| T-32 Accessible result announcements | PARTIAL | `labkit.js:169,171`; `tests/browser/announcements.cjs`. Meter limit announcements not generally implemented. |
| T-33 Readiness checklist | MET | shell.js stagePage checklist; shell-backlog.cjs T-33. Applied-project block absent (A2.7). |
| T-34 Worked example in locked previews | MET | `shell.js:208` workedPreview; shell-backlog.cjs T-34. |
| T-35 Content rollout per stage | OPEN | 61 of 72 lessons no practical. Blocked on content approval (X-15) and D-3. |

## Decisions and external blockers

| Item | Verdict | Note |
|---|---|---|
| D-1 mastery note rule | OPEN (decision) | Blocks T-17 and A7.9. |
| D-2 balance on lesson 41 | DECIDED | Implemented: course.json lesson 41 labs `["dynamics","balance"]`. |
| D-3 unreviewed items count toward mastery | OPEN (decision) | Grading unchanged. Blocks T-07 finish and T-35. |
| D-4 synthetic fixture as first audible exercise | OPEN (decision) | Blocks A2.2, A3.9. |
| X-1 M4 forged receipts | EXTERNAL | Needs grading service or attestation. |
| X-2 M5 answer keys | EXTERNAL | Same. |
| X-3 licensed music, producer approval | EXTERNAL | A4.5. |
| X-4 human distractor review | EXTERNAL | A6.9. |
| X-5 real video and transcripts, verified flag | EXTERNAL | I1, real part of A7.2. |
| X-6 listening validation of ear checks | EXTERNAL | A5.15. |
| X-7 physical iOS, Chromebook, screen readers | EXTERNAL | R3, A2.12, A2.13 ChromeOS. |
| X-8 producer listening review | EXTERNAL | R4. |
| X-9 rights and release approval | EXTERNAL | R5. |
| X-10 authenticated CertMaster behaviour | EXTERNAL | R6. |
| X-11 deployment verification | EXTERNAL | R1. No deploy permitted. |
| X-12 user data migration with real records | EXTERNAL | Not tested. |
| X-13 Original Work ZIP | EXTERNAL | Not supplied; not inspected. |
| X-14 research gaps | EXTERNAL | Owned by Work/HQ. |
| X-15 approval for new items | EXTERNAL (content) | Blocks T-02, T-07 authoring, T-08, T-27, T-35. |

## Completion lists (docs/SPRINT_NOW.md and AGENTS.md)

| Item | Verdict | Evidence |
|---|---|---|
| Work on integration/child branch; research and main immutable | PARTIAL | Research diff empty (G3 MET). Main status not re-checked; AGENTS.md:2 says integration/academy-guided-learning, and the branch here is claude/academy-slice (BASELINE.md "child of integration"). |
| A0 baseline with exact source/rollback SHA and inventory | PARTIAL | BASELINE.md present; SHAs partly checked (A0.1). |
| A1 additive state, dry-run migration, rollback | MET | See A1 rows. |
| A2 one canonical entry, dashboard, resume, search, lesson reader | PARTIAL | Canonical shell and redirects in place. content/pilot still a parallel classroom. |
| A3 first approved practical-first stage | PARTIAL | S1-SETUP lab present; no audible result (D-4). |
| A5 Score Lab workflow, 30/30/20/20, receipts | MET | See A5 rows. |
| A4 audio labels, lifecycle, controls | PARTIAL | Lifecycle MET; controls controller-only; labels partial. |
| A6/A7 assessment and discovery breadth | PARTIAL | Exam and search MET; bank sizes, transcripts, notes-as-evidence open. |
| A8 independent review of integrated work | MET (this document) | Browser runs not repeated here; node suite re-run. |
| First slice gate (one course, guided exercise, meaningful failure, correction, save, resume, next activity) | PARTIAL | Lesson 06 and lab pass-through covered by shell-passthrough, scorelab and shell-redraw (cited). Audible first exercise not met (D-4). |
| Full four-semester rollout (SPRINT_NOW expanded authorization) | PARTIAL | 72 IDs audited (A3.1 MET); content rollout OPEN (T-35). |
| Checkpoints: remote SHA, journal, usage | PARTIAL | STATUS.md latest SHA references are stale (see section 2). One 4-line journal. |
| No release or deploy without approval | MET | No deploy evidence; STATUS.md:4 "Not merged to main. No deployment." |

## 1. Remaining work: actionable vs blocked vs external

| Class | Items |
|---|---|
| Actionable (engineering, no decision needed) | T-15 back-restores-query browser assertion; A2.14/T-29 whole-app no-op sweep; A3.2 negative fixtures (missing and cyclic graph must fail); A3.4/T-26 evidence-phrase listing for all 157 objectives; A3.8/T-20 `docs/academy/fl-controls.md` for lesson 06 and nav lab; A4.3/T-21 UI for variants and position (controller exists); A4.4 canonical-shell audio measurement; A4.1/T-19 inventory of nav-lab.js and engine.mjs labels; A5.17 workspace tabs (or record as not required); A5.18 failed manifest fetch browser test; A6.10 gated missed-objective retest; A7.2/T-28 index segment text (synthetic, labelled) for search; A7.3/A7.4 mobile synonym record; A7.5/T-22 draft persistence browser assertion; T-05 mutation check record; I5/T-32 meter limit announcements; I3 in-app wording audit; A1.8 crosswalk record; docs refresh of STATUS.md, BACKLOG.md and AUDIT.md (section 2). |
| Blocked on decision | D-1 (T-17, A7.9); D-3 (T-07 signature change and migration of stale exam passes; T-35); D-4 (A2.2, A3.9, T-13 audible path); A2.1 retire or keep `content/pilot`; A6.6 signature wiring (STATUS.md:63-65 deliberately deferred); P2 evaluator rubric; N5 itemMeta. |
| Blocked on content approval or authoring | T-02 and A3.5 (26 objectives); T-08 and A6.8 (bank sizes); T-27 and A3.10 (glossary, source-limited); T-35 and A3.6/A3.7/A3.11/A3.12/A3.13 (61 lessons without practicals); A6.3 per-option rationale; A8-R3 N4 (answers in Learn text, not verified here); A2.7 applied project; P1 per-criterion rubric. |
| External | A4.5, A6.9, R1, R4, R5, R6, I1 and A7.2 real media, A5.15 listening, R3 and A2.12 and A2.13 devices and screen readers, M4 and M5 (grading service), X-12 through X-14. |

## 2. Stale claims (exact lines)

AUDIT.md (`docs/academy/AUDIT.md`):
- Line 13 and 43: "All 25 files", "754 reported passes". Now 26 files, 915 passes; the table at lines 17-41 is outdated (exam, lab-balance, search, lab-eq counts changed; canonical.test.js missing).
- Line 47: "All 21 .cjs scripts". Tree has 31 .cjs plus labs-audio.js.
- Line 81: A0.2 "25 Node files, 754 reported passes".
- Line 89: A1.7 "No browser test with a seeded `producer-academy-music` database". `tests/browser/music-inventory.cjs` now seeds one.
- Line 103: A2.9 OPEN. Outline and notes sheets exist (`app/academy/shell.js:147-162`, `app/academy/lesson-view.js:19-32`).
- Line 104: A2.10 "No full-screen search button". `#qbtn` and `#sfs` overlay exist (`shell.js:288-318`).
- Line 137 wording is fine.
- Line 148: A6.6 "Bank signature (exam.js:44)". Function is at `app/academy/exam.js:63`.
- Line 160-161: A7.5 "Draft persistence across reload not tested" and A7.6 "No lesson-position cursor". Cursor now exists (`app/academy/portability.js:106-111`).
- Line 168: A4.3 "Two variants and position not implemented". Controller implements them (`app/audio/audio.js:11-27`); no UI.
- Line 179: P1 "No timeline view ... Not linked to S4-PORTFOLIO". Timeline exists (`app/academy/portfolio.js:50-51`).
- Line 225: counts "DONE 49, PARTIAL 43, OPEN 3 ... UNVERIFIED 4". The UNVERIFIED rows G1, A0.1, R1 are now resolved in part (G3 verified empty research diff; R1 is EXT). Count should be recalculated after this review.

BACKLOG.md (`docs/academy/BACKLOG.md`):
- Line 5: "21 browser `.cjs` scripts". Tree has 31 plus labs-audio.js.
- Line 11 summary: lists T-14 and T-19 under OPEN while their headings say DONE and DONE/PARTIAL.
- Lines 76-77 (T-14 body): "[OPEN] ... Not started." Contradicts heading line 74 and code.
- Line 116 (T-21): "no variant switch or position control in audio.js (grep empty)". Stale; audio.js:11-27.
- Line 119 (T-22): "no cursor field in portability.js". Stale; portability.js:106-111.
- Line 130 (T-24): "no timeline view (grep ... in app/academy/portfolio.js empty)". Stale; portfolio.js:50-51.
- Line 156 (T-29): lists 200% zoom and click sweep as remaining. Stale; shell-ux.cjs:234-267 and reduced-motion-zoom.cjs.
- Line 166 (T-31): "no such check". Stale; music-inventory.cjs.
- Line 90-93 (T-17): cites `shell.js` line 81 for the 20-character gate. Gate is at `app/academy/shell.js:98`.
- Line 62 (T-19 heading range) vs line 11 summary: inconsistent.
- Lines 59 and 50-53 (T-05, line 38): cites line 72 in scorelab.test; still correct.

STATUS.md (`docs/academy/STATUS.md`):
- Line 3: "Remote SHA at last checkpoint: a2ea6ea0...". Superseded.
- Line 15: "Score Lab connected only to lesson 06; other labs ... still legacy." Stale; ten labs and balance are attached (course.json lessons 10, 17, 19, 31, 36, 39-43).
- Line 16: "exam retake not locked behind remediation" and "exam results screen not persisted across reload". Retake lock was changed (line 36) and persistence is tested (shell-wire2.cjs "exam status").
- Line 18: "Legacy app/pilot entry not yet pointed at canonical shell." Stale; R8 MET (`app/pilot/index.html:3`).
- Line 19: "Unverified 5/1-minute exam announcements in real time." Stale; `tests/browser/exam.cjs` clockScenario.
- Line 25: "Next: Run A8 reviewer". This review is that run; state superseded.
- Line 52: "Last verified remote SHA ... cbdee1944001". Superseded.
- Line 68: "Remote ... verified at 9c31c30". Current HEAD is 19a5f85.

SPRINT_NOW.md and AGENTS.md: no stale completion claims found. Both cite `3c64ed2` as live main; origin/main is now `bc665967e` per STATUS.md:61. The live-main pin is a governance fact to refresh, not a completion claim.

## 3. High-severity defects in the final state

None newly found in this review. I did not find a High-severity defect in the tree as read at 19a5f85.

Notes for the owner:
- M4 and M5 (learner-writable storage; answer keys in curriculum.json and the bank) are high-impact by nature. They are already documented as external integrity limits (STATUS.md:38-49, AUDIT rows A5/M4/M5, BACKLOG X-1, X-2). I did not re-rate them; they stay EXTERNAL.
- Medium items, not High: exam approval and version are not in the bank signature (`shell.js:106`), so a later approval change does not invalidate a stale pass (T-07 gap). Learn text possibly containing Check answers (A8-R3 N4) was not verified here.

## Caveats

- Browser scripts were not re-run; browser-backed rows rest on file presence and content.
- Line numbers were read at HEAD `19a5f85`; they may move again.
- No Work ZIP inspected (X-13). No physical devices or screen readers.
- The branch moved during this review (`ebcaf2e` to `19a5f85`); another session committed in that window.

## Addendum 2026-12-10 (after REVIEW-R5)
Rows that read stale-low in the table above: T-21 now has its UI (Welcome tone controls, `audio-ui.cjs`); A4.4 is covered by `audio-shell-measure.cjs`; draft persistence (A7.5) by `search-back-and-draft.cjs`; search text-lesson segments are indexed (A7.2 stays OPEN: real transcripts do not exist); `search.test.js` has 39 passes. REVIEW-R5 found no High defects; its M1-M3 are fixed (search page refresh when video text arrives, no overlay rebuild while a result has focus, ranking assertion added). Remaining lows (L1-L5) are recorded in REVIEW-R5.md.
