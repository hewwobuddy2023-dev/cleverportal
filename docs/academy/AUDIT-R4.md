# AUDIT R4: verdicts for BACKLOG T-14, T-19, T-20

Scope: read-only check of the code and tests against the acceptance text in docs/academy/BACKLOG.md. No browser or Node suite was run in this pass (a run was already in progress). Verdicts rest on code and test presence, not on a fresh pass/fail result.

Status key: MET (acceptance met by code and named test), PARTIAL, OPEN, EXTERNAL.

## Verdict table

| Task | Acceptance item | Verdict | Evidence (file:line, test name) |
|---|---|---|---|
| T-14 | Outline is a dialog at 390 and 320 while open | MET | app/academy/shell.js:157-159 sets role=dialog and aria-modal on `#outline` when `narrow()` (max-width 860px, shell.js:148). Test: shell-mobile.cjs "T-14 outline sheet at 320px / 390px: dialog, Tab stays inside, Escape closes, focus returns to the trigger" (lines 35-57). |
| T-14 | Focus moves into the sheet on open; Tab cycles inside | MET | shell.js:162 focuses the roving row or Close. shell.js:321-329 document keydown: Tab cycles over `outlineStops()` (shell.js:164). Test: same outline test, 8 Tabs asserted inside `#outline`; shell-inert.cjs "N3 outline sheet at 320/390px ..." (lines 57-79), 12 Tabs and 4 Shift+Tab. |
| T-14 | Escape closes; focus returns to the trigger | MET | shell.js:325 Escape calls `setOutline(false,true)`; shell.js:163 focuses `#menu` (restore). Test: outline test asserts `active === 'menu'` and aria-expanded false (shell-mobile.cjs lines 50-54). |
| T-14 | Notes sheet on narrow screens (same behaviour) | MET | app/academy/lesson-view.js:19-32 `openSheet` (role=dialog, Tab trap at capture phase, Escape, `fin()` returns focus to trigger at line 26). Trigger and wiring: lesson-view.js:56-60 `openNotesSheet`, line 62 `#notes-open`, line 64 onclick. CSS: app/academy/index.html:27-28 (`#oclose`, `.sheet-open` hidden on desktop; `.sheet` fixed) and line 36 (shown at max-width 860px). Test: shell-mobile.cjs "T-14 notes sheet at 320px / 390px: dialog, Tab stays inside, Escape closes, focus returns to Notes" (lines 58-76). |
| T-14 | No horizontal overflow at 390 and 320 | MET | shell-mobile.cjs line 55 (outline) and line 71 (notes sheet) assert `scrollWidth - innerWidth === 0`. |
| T-14 | Notes sheet text is the same note as Reflect | MET | lesson-view.js:58-60 and 105-108 both use `ctx.setNote`. Test: shell-mobile.cjs "T-14 notes sheet text is the same note as Reflect" (lines 78-88). |
| T-14 | Background inert while the outline sheet is open (N3, supports focus safety) | MET for outline; not applied to notes sheet | shell.js:149-156 `syncInert()`, called from setOutline (shell.js:161). Test: shell-inert.cjs "N3 outline sheet ..." (lines 57-79) and the Close-button test (line 80). Residual: `openSheet` (lesson-view.js:19-32) does not call inert on the page behind, so the notes sheet is Tab-trapped but not inert for screen-reader virtual cursor. Not in the T-14 acceptance text. |
| T-14 | Backlog status text | STALE | BACKLOG.md:74-79 still says "[OPEN] ... Not started" and AUDIT.md:103 and :225 still list A2.9 OPEN. The code and tests named above exist. Update the backlog and AUDIT rows after the in-progress run confirms the tests pass. |
| T-19 | Text inventory of every visible audio label in app/pilot and content/pilot | PARTIAL | Inventory exists only as a constant in tests/pilot-audio.test.js:189-195 (`AUDIO_LABEL_INVENTORY`, 5 rows). It covers only the manifest entries (app/audio/manifest.json:6-52, 5 entries) and the test "audio inventory matches the manifest exactly". Visible audio-facing labels outside the manifest are not inventoried: app/pilot/music.js:84-99 (region "Music player", buttons "Play", "Pause", "Shuffle on"/"Sequential", "Show track list", "Seek", "Volume", file input `accept: 'audio/*'`, "Clear all", "No music loaded" at music.js:122); content/pilot/classroom.mjs:27 (`#hear` button) and the tone copy at classroom.mjs:12. |
| T-19 | Inventory recorded in the journal (docs/academy or journal) | OPEN | No journal file exists in docs/academy (grep for "journal" hits only STATUS.md, AUDIT.md, BACKLOG.md). The only record is the test constant. |
| T-19 | No label implies authentic genre material (manifest) | MET | app/audio/manifest.json: every label contains "not" and "diagnostic" or "technical" (e.g. line 9, 18, 27, 36, 49). Test: pilot-audio.test.js "every inventoried label says it is a technical test and is not music, a recording or a genre example" (line 200). |
| T-19 | No affirmative authenticity, genre or dembow claim in pilot copy | MET with a weak check | Test: pilot-audio.test.js "pilot lesson and question copy makes no authenticity, genre or dembow claim (negated disclaimers allowed)" (line 203). Files checked: content/pilot/lessons.json, questions.json, classroom.mjs, engine.mjs, index.html. Not checked: app/pilot/music.js, nav-lab.js, pilot.js. Weakness: a sentence passes if it contains any negation word anywhere, even if the claim is not negated. |
| T-20 | Table of each FL control in lesson 06 and the nav lab, with manual page and exact label | OPEN | docs/academy/fl-controls.md does not exist (checked). Source material: app/pilot/nav-lab.js:5-7 (shortcuts F5, F6, F7, F9 and labels "Playlist", "Channel rack", "Piano roll", "Mixer"), nav-lab.js:122-126 (toolbar `aria-keyshortcuts`), lesson 06 text in curriculum.json (id 06: worked example, detail, assignment). |
| T-20 | Manual evidence | OPEN, not EXTERNAL | docs/academy-research/fl-studio.md:3 says the official Image-Line manual pages were retrieved 9 December 2026, and lines 7-12 link each surface's manual page. The doc gives manual URLs and a note that MIDI 60 is C5 (line 17), but no table of control labels for lesson 06. The access needed to finish the table is present, so this is not EXTERNAL. |
| T-20 | Flag unverified names; do not rename silently | OPEN | content/video/lesson-06.json note field: "Menu and control names are generic; check them against the FL Studio manual before release. verified stays null until a human reviews." The flag exists in the data but the table that would record each name's status does not. |

## Summary

- T-14: MET by code and named tests. The BACKLOG and AUDIT status text is stale. Re-run the two browser scripts (shell-mobile.cjs, shell-inert.cjs) to convert this from "code and tests present" to "passed".
- T-19: PARTIAL. The manifest inventory is complete and tested. The visible labels in app/pilot/music.js and content/pilot/classroom.mjs are not inventoried, and there is no journal entry.
- T-20: OPEN. No fl-controls.md. The lesson 06 and nav-lab control table has not been written. Manual access is available per fl-studio.md:3, so this is not blocked by an external party.

## Notes for the owner

- This audit made no code, test or content change. The only new file is this one.
- The verdicts above do not reflect a fresh test run in this pass.
