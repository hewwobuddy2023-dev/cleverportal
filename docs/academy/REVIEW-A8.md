# A8 independent review (branch claude/academy-slice, app/academy/index.html)

Method: Playwright (chromium) against http://127.0.0.1:8124, fresh browser contexts, scripts outside the repo. Read-only; no repo files edited.
Not verified: real iOS/Chromebook devices, screen readers, real-time exam 5/1-minute announcements, audio (see 6), exam timer expiry, Work ZIP.

## Passes (observed)
1. Fresh flow, lesson 06 Score Lab: wrong edit (shared pattern, hot fader, Pattern mode) -> 50/100 needs-work with per-objective observed/expected/fix text (SCOPE_SHARED_EDIT, ROUTE_TOO_HOT, SONG_PATTERN_MODE). Reload mid-attempt restores state and last result. Fix via Make unique + Song mode -> 90/100 passed; submit; reload restores. Quiz+practice+lab+note -> "Lesson mastered", persisted.
2. Migrated flow: seeded producer-academy-v4 + producer-academy-v3-lab-receipts (incl. unknown lesson 99, malformed lab entry). Preview shown, "Nothing has been changed"; legacy keys byte-identical after preview, after Import, and after reload; snapshot + canonical key created; unmatched items archived; legacy note appears in #/notes. No console errors.
3. Gating: locked deep links (#/lesson/07, 09) and #/exam/S1-SETUP show Locked before stage lessons are mastered; stage 2 stays locked until the exam passes. Exam: all-wrong -> 0/10, per-lesson gaps, remediation links, explanations; retake all-correct -> passed; stage 2 then unlocks.
4. Layout: no horizontal overflow (scrollWidth == clientWidth) at 320/390/1280 for #/lesson/06 (all 5 tabs), #/progress, #/notes, #/exam/S1-SETUP (intro + question), #/.
5. Keyboard: skip link first; lesson tabs, Score Lab controls, Enter-to-score work; focus returns to Score Lab button; default outline 3px visible on interactive elements.

## Defects
- D1 (Medium, a11y, WCAG 2.4.11 focus not obscured): #sl-bar is position:sticky bottom. At 320x568 it is 112px tall (about 20% of viewport, 5 stacked buttons) and covers focused controls (sl-route-Keys/Pad, mute/solo, sl-name-3, sl-fader-3) while tabbing. Repro: 320x568, #/lesson/06 > Try, Tab from #sl-edit-pattern. Fix: scroll-padding-bottom equal to bar height, or make bar non-sticky at narrow/short viewports.
- D2 (Medium, pedagogy): lab pass threshold lets learner pass at 90/100 with objective "Isolate Bass routing" at 20/30 (ROUTE_TOO_HOT, peak -4 dBFS vs -14..-8 required) and mark the lesson mastered. Spec says objective-level evidence; a failed/partial objective counts toward mastery. Require each objective met (or mark critical) for lab pass.
- D3 (Low, content): lesson 06 objectives (L06-O1 template/mute verification, O2 save as new FLP) do not match the Score Lab objectives (edit scope, bass routing, Keys preserved, Song mode). Objective-to-evidence mapping is not honest for O1/O2.
- D4 (Low/known): exam results screen not persisted; revisiting #/exam/S1-SETUP after pass or fail shows the intro/"Start exam" with no pass status. Retake is not gated on remediation (advisory only). Both already in STATUS.md.
- D5 (Low): legacy "last: 08" in v4 is ignored; home says "Continue: FL Studio workflow" (first unmastered). Acceptable per the stated rule, but resume point is not migrated.
- D6 (Low, a11y): Tab order puts the whole 72-lesson outline (~70+ stops) before main; skip link mitigates. Opened outline details also reachable on desktop only after skip. Consider collapsing non-current stages from tab order.
- D7 (Info): fullPage screenshots at 320 show the sticky bar overlaying mid-content; this is a screenshot artifact, not a rendering bug.

## 6. Audio stop on navigation: NOT VERIFIABLE
The canonical shell loads no audio code (no <audio>, no AudioContext created across lesson 06, exam, progress, notes). music.js/nav-lab.js exist only under app/pilot and are not wired in. Zero AudioContexts observed. The acceptance item "stepping away stops voices" is untestable until audio is integrated.

## Other not verified
Migration of reader tabs/bookmarks/pilot keys beyond the two fixture keys; exam timer expiry auto-submit; 3-item stages (S1-GRID, S4-COLLAB) per STATUS.md; reduced-motion; screen-reader announcements.
