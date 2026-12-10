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

## Update (A8 review round 2 fixes: L2, L3, exam lock rule, M4/M5 limits)
- L2: after a Score Lab receipt, a quiz result, or a written note is saved, the lesson's mastery line and the outline redraw without a reload (`refreshStatus` in `app/academy/shell.js`). Browser test: `tests/browser/shell-redraw.cjs`.
- L3: a corrupt legacy key (bad JSON, wrong shape, or over the size cap) is named in the migration preview with its size; its bytes are never changed. Import archives the raw text with reason `corrupt-json` (or `bad-shape` / `oversized-json`). "Start fresh" archives it too and imports nothing else. Tests: `tests/state.test.js` (L3 block) and `tests/browser/shell-redraw.cjs`.
- Exam retake lock (`app/academy/exam.js`, `examStatus`): a lesson locks only when its coverage is below 50% or it has an unmet objective. A failure with every lesson at 50% or more and every objective shown locks nothing. The learner may retake after reviewing the weakest lessons; the results text states this rule and lists those lessons (advisory, not enforced). Tests: `tests/exam.test.js`.

## Known integrity limits (M4, M5)
This is a static site. Everything runs in the learner's browser, and the learner can read and write the browser's storage. The limits below cannot be removed on the client side. They are stated here so no one reads a mastery mark or an exam result as verified competence.

- Learner-writable storage (M4). Mastery, exam results, and Score Lab receipts live in localStorage. Any learner can write records there by hand, or edit the legacy keys before import. The app cannot tell a real attempt from a forged one that is internally consistent.
- Shipped answer keys (M5). `curriculum.json` and the exam bank carry the correct answer for every knowledge check (`correct`). A reader can reach 100% by reading the file. Quiz and exam results are self-study feedback, not assessment. Fixing this needs answers held by a grading service, which this static site does not have.
- What the migration import now enforces. Legacy lab receipts (`producer-academy-v3-lab-receipts`, and pilot receipts) are checked for schema consistency before import. An inconsistent receipt is archived with a reason and never becomes lab evidence:
  - `checks-not-all-ok`: `passed:true` but some check is not ok, or there are no checks;
  - `score-total-mismatch`: score and total both present but not finite, total at most 0, score below 0 or above total, or the check points do not add up to the score (tolerance 0.5);
  - `future-timestamp`: `at` more than 5 minutes after the current time.
  Effect to note: Score Lab checks with partial credit already derived `pass:false` in the old import. Those receipts are now archived instead of imported as non-pass evidence. Mastery does not change.
- What the checks do not cover. A receipt that is fully consistent but was never produced by running the lab still passes the lab gate (M4). A stronger check would need a hash over the scored attempt, verified by the lab code. The learner can still run that code or write the hash, so this only raises the effort needed. The same applies to live receipts written by the shell, which do not pass through the import check.
- Consequence for claims. Do not describe lesson mastery, stage exam passes, or Score Lab passes as proof of competence in any Academy copy, report, or certificate. Treat them as self-reported practice records.

## Checkpoint at provider 5-hour limit (resets 18:20 UTC)
- Last verified remote SHA before this note: cbdee1944001 (claude/academy-slice). Main untouched; nothing deployed.
- All unit suites (`node tests/*.test.js`, `tests/run.js`) and 17 browser suites (`tests/browser/*.cjs`, server `python3 -m http.server 8124 --bind 127.0.0.1`, `NODE_PATH=$(npm root -g)`) passed at that SHA per the agents' final runs and the coordinator's earlier run.
- docs/academy/AUDIT.md and BACKLOG.md were being rewritten by an agent that hit the usage limit mid-way: treat them as UNREVIEWED and possibly incomplete. Resume: re-run the audit (see BACKLOG/AUDIT), verify each row against code and tests.
- Known open items: arrangement separation declaration is self-reported; shipped answer keys / learner-writable storage (integrity limits section); glossary covers 40/72 lessons with >=1 term (source text limits); only lessons 04/06 have video and 05 has ear check; objective-to-item map is heuristic and needs content-owner review; physical devices, producer listening approval, licensed assets, CertMaster evidence, release authorization remain external blockers.
- To preview locally: `python3 -m http.server 8124` in repo root, open /app/academy/index.html. No hosted URL exists for this branch (deploying/merging to main requires explicit approval).

## Governance verification (T-01), run with git
- `git diff origin/research/academy-evidence-and-design HEAD -- docs/academy-research` (research 5a62914) is EMPTY: research specs unmodified.
- Remote head of claude/academy-slice is verified with `git ls-remote` after every push (see journal commits).
- NOTICE: origin/main is now bc66596 (college-math review work), not the 3c64ed2 recorded in AGENTS.md; origin/main is NOT an ancestor of this branch, so before any release the branch must be reconciled with main by the owner. Nothing here merged, rebased or pushed to main.

## Decision recorded: exam item metadata not yet wired into shell signatures
`ExamView.bankSignature(stage,lessons,itemMeta)` supports item version/approval (T-07) but the shell intentionally still calls it without itemMeta: adding the suffix would change every existing exam signature and stale learners' saved passes. Wire it together with a one-time recheck/migration decision when an item approval workflow exists (all items are currently 'unreviewed', X-15).
Decision D-2: balance Score Lab attached to lesson 41.

## Checkpoint 2026-12-10 (R3 fixes)
- Remote `claude/academy-slice` verified at `9c31c30` (provisional exam gate, inert background for sheets, pilot deep-link redirect).
- Full run before push: all `tests/*.test.js`, `tests/run.js` and every `tests/browser/*.cjs` finished with no FAIL lines.
- Not deployed or merged to main. Preview locally with `python3 -m http.server 8124` and open `/app/academy/`.
- Remaining backlog is blocked on content approval (T-02, T-08, X-15), decisions D-1/D-3/D-4, or external devices and listening review. See BACKLOG.md.
