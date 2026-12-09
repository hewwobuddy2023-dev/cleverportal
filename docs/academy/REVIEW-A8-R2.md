# A8 independent review, round 2 (branch claude/academy-slice, app/academy/index.html)

Reviewer: adversarial probe, read-only against the repo. Only this file was written under /home/user/cleverportal. No repo files were edited and git was not used. Probe scripts live outside the repo in /tmp/claude-0/s/590386990076/scratchpad (greedy.js, verify.js, verify2.js, verify3.js, t1_routes.cjs, t2_gating.cjs, t4_labs.cjs, t5_phase_forge.cjs, t7_forge_import.cjs, t8_exam_data.cjs, t9_bytes.cjs, t10_kbd.cjs, t11_labwidth.cjs).

Environment: static server on http://127.0.0.1:8124 was already up (HTTP 200 on /app/academy/index.html). Playwright chromium at 320x568, 390 and 1280 CSS px. Node probes load the real labkit.js and lab definitions from app/scorelab/.

Tampering note: prerequisite mastery and exam evidence were written into fresh test browser profiles (the same seeding the repo's own tests/browser/labs-shell.cjs uses). Lab results below were produced by the real Score Lab controls, except where marked Node-only. The only forged item is the legacy lab receipt in M4, and it is labelled.

## Summary

| Area | Checks | Result |
|---|---|---|
| 1. Score Labs, pass without intended work | 10 labs; 4 run through the real shell UI to a saved receipt; 6 via the same kit in Node | 3 High, 3 Medium (phase, arrangement, eq); voice, melody, mix show no trivial pass |
| 2. Gating and mastery | 13 fresh deep links (10 labs + 3 exams) locked; 1 ordering check; forged lab receipt; quiz answer key | 2 Medium (gate bypass, answer key shipped), 1 Low (stale mastery line) |
| 3. Exam | score-only failure; stale-bank pass | stale-bank pass correctly ignored; score-only failure locks every lesson check (Low) |
| 4. Data safety | 5 valid legacy fixtures; 11 corrupt-JSON keys | legacy bytes unchanged in all cases; 1 silent drop (Low) |
| 5. A11y and layout | 20 routes x 3 widths; 20 lab Try pages x 2 widths; 6 keyboard tours (232 tab stops) | 0 overflow; 0 focus stops without a visible outline; A8 D1 verified fixed |
| 6. Console and HTTP errors | 60 route checks + 20 lab page checks | 0 page errors, 0 console errors, 0 HTTP 4xx/5xx |

## 1. Score Labs: pass without the intended work

Pass rule (app/scorelab/labkit.js:56-58): total >= passMark, no critical failure, every objective >= 50% of its weight, revision > 0. Any objective can fail to 50% and still count, and a single edit is enough to make revision > 0.

### HIGH H1. Roll (lesson 10): half the chord objective can be wrong and the lab still passes at exactly 80
- Repro (verified in the UI, seed 0): open lesson 10 (seeded prerequisites), Try, Score Lab. In the text editor, enter for bars 1 and 2 each chord tone at step 0 of that bar (upper register, MIDI 55-83) plus the chord root in the bass register (MIDI 28-54). For bars 3 and 4 enter one upper note at step 0 whose pitch class is not in the chord, plus the chord root in the bass. Apply text, then Score Lab.
- Observed: "Result: 80/100, passed"; chord 20/40 [chord.partial]; rhythm 30/30; bass 30/30. Submit receipt enabled and saved ("Receipt saved for revision 1"). The lab gate is satisfied.
- Cause: app/scorelab/labs/roll.js:80 gives chord credit per bar only for matched tones, so half-wrong chords earn exactly half. The rhythm check (roll.js:88-93) counts any upper note on step 0 regardless of pitch class. With the 50% floor (labkit.js:57) and passMark 80, the pass is reached.
- Impact: the lesson's core objective (diatonic chords per bar) is half failed and still marks the lab passed. This is the same class as round-1 D2, which was fixed only for lesson 06 (mix bass routing).

### HIGH H2. Sidechain (lesson 42): ducking too shallow still passes at 84
- Repro (verified in the UI, seed 0): lesson 42 Try, set "Ducking depth" (sc-depth-n) to 2, Score Lab.
- Observed: "Result: 84/100, passed"; duck 19/35 [DUCK_TOO_LITTLE] with feedback "The sub only dips 1.8 dB ... (3 to 15 dB needed)". Receipt saved.
- Cause: app/scorelab/labs/sidechain.js:135 gives partial credit for a dip below the required minimum (35 x duck/lo x 0.9), and labkit.js:58 accepts it because 19 >= 17.5 (the floor). Seed 2 passes at 83 with DUCK_TOO_LITTLE (2.4 dB) the same way (Node).

### HIGH H3. Synth (lesson 31): a 1 ms release passes; the rubric says it can click
- Repro (verified in the UI): lesson 31 Try, click "Try a new equivalent task" (seed 1), set the release number (synth-release-n) to 1, Score Lab.
- Observed: "Result: 84/100, passed"; release 25/35 [RELEASE_ABRUPT] with feedback "switches the note off almost instantly and can click. Use at least 10 ms." Receipt saved.
- Cause: app/scorelab/labs/synth.js:158 and :160. The abrupt penalty removes only the 10-point clean note-off credit, so a click-producing release still gets 25/35 for the release objective.
- Seed 0 (the default attempt) is not a one-action pass; a two-action pass exists (Node). Seed 3 passes at exactly 80 after one decay change with sustain 28/35 (Node). The sustain partial-credit issue is already listed in STATUS.md.

### MEDIUM M1. Phase (lesson 43): passes with the pad still outside its target window, and the feedback gives the answer
- Repro (verified in the UI, seed 0): Try, set phase-spread-pad to 0.35, Score Lab.
- Observed: "Result: 86/100, passed"; widen 21/35 [widen-narrow] ("Pad correlation ... aim 0 to 0.4 ... still too centred"). Receipt saved and persisted after reload (real lab evidence, pass true, score 86).
- The starting state already earns 65/100 (mono, bass and polarity are satisfied with no work), so one slider move is the whole task.
- Feedback leak: app/scorelab/labs/phase.js:98 prints the exact target ("Raise the pad spread to about 0.75" for seed 0; 0.65 for seed 1). The learner can copy the number without the correlation reasoning the lab is meant to test.
- Cause of the pass: the same floor rule as H1.

### MEDIUM M2. Arrangement (lesson 36): structure-only pass with 40 filler characters and one tick
- Repro (Node, real kit): seed 0. Six structural actions (lead statements at sections 1 and 3, a variation with kind "register" at section 5, lead toggled on in those sections), then explanation = 40 "x" characters and listened = true.
- Observed: 85/100 passed; motif 30/30, variation 20/30, constraints 15/20, explanation 20/20. Variation 20/30 means the brief's contrast requirement is not met and the lab still passes.
- Causes: arrangement.js:153-154 accepts any text of 40+ characters plus the checkbox for 20 points (self-reported, no content check). arrangement.js:142 accepts any separation value for a lead+bass overlap, and the lab has no notes or registers to check it against. arrangement.js:145-148 charges 5 points for "no empty section" however many sections are empty; this pass has five empty sections and loses only 5 points.
- Impact: no audio or notes are needed to pass lesson 36's Score Lab. The explanation is labelled self-reported in the UI, which limits the severity.

### MEDIUM M3. EQ (lesson 40): a bell 15% off the excess passes
- Repro (Node, real kit): seed 0, excess at 440 Hz. Band 0 bell at 374 Hz, gain -18 dB, Q 3, output trim 0 (type, frequency, gain and Q set in that order).
- Observed: 90/100 passed. The per-objective breakdown for this exact state was not printed; the search reports the total only.
- Cause: eq.js measures only the ratio between the excess and the upper partials, with no frequency-placement tolerance. A Q-1 bell at 300 Hz does pass the ratio (40/40) but fails preserve (20/40), so the accepted region is narrow, not unlimited.
- The feedback asks for a bell "centred near" the excess; the rubric does not check centring.

### LOW L1 (informational). Dynamics (lesson 41) and mix (lesson 39): no trivial pass found
- Dynamics: a three-control search found passes only near threshold -28 to -31 dB, ratio 3 to 4, makeup +11.5 to +12 dB (total 80.1 to 80.6), after about 36,900 combinations. Not trivial, but the margin is thin.
- Mix: no single-action pass. A three-action pass exists (Node, greedy). Monitor is not part of the measurement (mix.js measure()), so the monitor control cannot be used as a shortcut.

### No issue found (Node-only)
- Voice (lesson 17): seven greedy actions to 83.75 passed. Not trivially passable.
- Melody (lesson 19): a constructed three-bar motif with repeat and one variation scores 100 (seeds 0 and 1). The rubric requires real structure; pitches are not prescribed by design.
- Master mute and monitor trim: synth.js, sidechain.js and mix.js exclude monitor settings from the measurement, and no monitor or master-mute shortcut to a pass was found.

### Labs not yet run through the UI
voice, melody, mix, eq, dynamics and arrangement were exercised through the same ScoreLabKit and definition code in Node, not by clicking. All ten Try pages mount through the shell with no errors (see section 6).

## 2. Stage gating, deep links and mastery rules

### Verified (holds)
- Fresh profile, deep links to #/lesson/10, 17, 19, 31, 36, 39, 40, 41, 42, 43 each show "Locked." with no lab controls mounted (10 of 10). #/exam/S1-SETUP, #/exam/S2-PATCH and #/exam/S3-ROUTE show the locked exam page (3 of 3).
- Ordering: after seeding prerequisites for lesson 41, lesson 41 opens and lesson 42 stays locked until 41 is mastered.
- Note: opening the S3-ROUTE exam after seeding lesson 41's prerequisites is expected, because the seed includes the ancestor stage exams.

### MEDIUM M4. Lab gate can be satisfied by a forged legacy receipt
- Repro (verified, t7_forge_import.cjs): fresh profile, write producer-academy-v3-lab-receipts = {"roll":[{"id":"roll","at":<ms>,"passed":true,"checks":[{"ok":true}],"rubricVersion":"roll-rubric-3.0","score":100,"total":100}]} before boot. The shell shows "Bring your earlier progress"; Import creates lab:roll pass evidence with origin lab-receipts. Lesson 10 Try then shows the roll lab as "Passed", and the mastery line drops the required-lab item (quiz, practice and note are still needed).
- Cause: app/state/canonical.js:84-95 (fromLabs) trusts passed, checks and rubricVersion as written; no signature, attempt or fixture check is required for lab receipts.
- Impact: any learner can satisfy the lab gate without running the lab. This is a local-only app, so it is an integrity gap rather than a security one. A fix inside the client would need a receipt hash over the scored attempt.

### MEDIUM M5. Quiz answer key ships with the page
- Repro: curriculum.json (fetched by the shell at boot) holds the answer for every knowledge check in a field named "correct" (lesson 10 example: {"q": "Which is the VI chord in C# natural minor?", "correct": "A major", ...}). A reader can reach 100% without learning the material.
- Impact: the 100% quiz gate (lesson-view.js:14) is not evidence of understanding. Design issue for a self-study app: state it, or move answers out of the client.

### LOW L2. Stale "Needs" line after a lab is recorded
- Repro (verified, t4_labs.cjs): after Submit receipt on lesson 10 or 31, the Try card's mastery line still says "Needs: ... required lab" until the page is reloaded. After reload the item is gone (phase_afterReload).
- Cause: app/academy/shell.js:52-53 calls addEvidence then outline() but does not redraw the lesson, so the mastery line set by lesson-view.js:31 is not refreshed.

### Note on the round-1 D2 fix
The round-1 fix (partial bass routing is a critical failure) applies only to lesson 06. The same "failed objective still passes" pattern appears in roll, sidechain and phase (H1, H2, M1).

## 3. Exam: retake lock and stale bank

- Stale-bank pass (verified, t8_exam_data.cjs): an exam pass recorded under an old bank signature is ignored. The stage status reads "Stage exam not taken yet for the current question bank." and S1-GRID lessons stay disabled. PASS.
- Score-only failure, full lesson coverage (verified): the status line reads "Last stage exam not passed (60%)." and a retake lock appears that requires re-passing every lesson check.
  - Cause: app/academy/exam.js:104-106. When every lesson coverage is 100, the code falls back to need = all lessons, so the lock asks for every lesson check rather than the one the attempt missed. The copy ("Re-pass the knowledge check for these lessons") does not match the reason.
  - Severity Low: the lock is stricter than the remediation the attempt implies, not looser. The question "can a retake be forced without remediation" is answered: with full coverage, no retake is possible without re-passing every lesson check.
- Not verified: exam timer expiry, real item grading, per-question 5- and 1-minute announcements.

## 4. Data safety

### Valid legacy fixtures (verified, t9_bytes.cjs)
Fixtures for producer-academy-v4, producer-academy-v3-lab-receipts (one good and one bad receipt), pilot-v1, reader-bookmarks-v1 and reader-tabs-v1. Preview, then Import. Result: bytes unchanged for all five keys (5 of 5), canonical-v1 written. No console or page errors.

### Corrupt JSON in each key (verified, t9_bytes.cjs)
Each of 11 keys set to broken JSON, all other keys valid. The page booted in every case with no page error. The broken key was preserved byte for byte in all 11 cases.
- Corrupt producer-academy-canonical-v1: import refused with "Import failed (canonical-corrupt). Nothing was changed." This is the correct behaviour.
- LOW L3. Corrupt producer-academy-v3-lab-receipts: no migration prompt, no archive entry and no notice. The learner is not told that lab receipts were skipped. Bytes are preserved, so nothing is lost, but the drop is silent.

## 5. Accessibility and layout

- Overflow (document scrollWidth vs clientWidth): 0 px on all 20 routes at 320, 390 and 1280 (#/welcome, #/stage/S1-SETUP, #/lesson/06, #/progress, #/notes, #/portfolio, #/review, #/exam/S1-SETUP, #/search/eq, #/lesson/10, 17, 19, 31, 36, 39, 40, 41, 42, 43, #/). Also 0 px on all 10 lab Try pages at 320 and 1280, measured including elements inside the lab panel.
- Keyboard-only tours (Tab only): 232 stops total across lesson 06 (desktop and 320), the lab action bar, stage page, review, portfolio and notes. 0 stops without a visible focus outline. The skip link works (Enter moves focus to the lesson heading, #lesson-h).
- A8 D1 (sticky Score Lab bar covering focused controls at 320x568): verified fixed. At 320x568 the bar is position static, because the sticky rule applies only when both width and height are >= 700 (labkit.js:142). At 1280x800 it is sticky and about 38 px tall.
- A8 D4 (exam status not shown on revisit): now shown. The stage exam line reads "Last stage exam not passed (60%)." on revisit after a failed attempt. The pass case was not re-tested.
- Still open from A8: D6 (about 57 outline tab stops before main on lesson pages; the skip link mitigates). Not changed by this round.
- Not verified: screen-reader announcements, reduced-motion behaviour, real devices (iOS, Chromebook), zoom beyond 320 CSS px.

## 6. Console and HTTP errors

- 60 route checks (20 routes x 3 widths) and 20 lab Try-page checks (10 labs x 2 widths): 0 page errors, 0 console errors, 0 responses with status >= 400, 0 failed requests.
- All lab definition files are present now, so the lab-404 tolerance in tests/browser/labs-shell.cjs is not exercised.

## Not verified (and why)
- Physical devices (iOS Safari, Chromebook), screen readers, real-time exam announcements (5 and 1 minute), exam timer expiry, subjective audio (no audio was judged), Work ZIP (not supplied).
- Audio stop on navigation (A8 section 6): not re-tested here; A8 observed no audio on lesson pages.
- voice, melody, mix, eq, dynamics and arrangement: scored through the same kit in Node, not clicked in the UI.
- Exhaustive search for minimal passes. Greedy and targeted searches found the passes listed; lower-effort passes may exist for dynamics, mix and eq.
- Usage and telemetry: not observable from this review.

## Counts
- Defects with repro: High 3 (H1 roll, H2 sidechain, H3 synth); Medium 5 (M1 phase, M2 arrangement, M3 eq, M4 forged lab receipt, M5 quiz answer key); Low 3 (L2 stale mastery line, L3 silent corrupt-receipt drop, exam lock fallback in section 3). Informational: L1 (dynamics, mix).
- Labs with a pass in one action from the default state: synth seed 1 (UI-verified), synth seed 3 (Node), sidechain seeds 0-3 (Node; seed 0 UI-verified), phase seeds 0-3 (Node; seed 0 UI-verified).
- Labs with a pass that leaves a failed core objective: roll (UI), sidechain (UI), phase (UI), synth seed 3 (Node), arrangement contrast (Node).
- Route, console, overflow and focus checks: 0 failures.
