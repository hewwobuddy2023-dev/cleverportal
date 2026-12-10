# Review R5: claude/academy-slice (diff 301b6ff..HEAD)

Scope: T-21 Welcome tone controls (app/academy/shell.js:212-234), T-28 video text indexing (app/search/search.js, app/academy/shell.js:330), new browser tests, and docs/academy/ACCEPTANCE-AUDIT.md.
Method: read-only. Read the diff, the audio controller (app/audio/audio.js:139-260), the overlay render path (shell.js:284-294), the new tests, and the content files. Ran `node tests/search.test.js` only (39 passed, 0 failed). The browser suite and the server on 8124 were not run, so the browser tests below are reviewed by reading, not executed.

## High

None found.

- Gesture gate: `gesture()` (audio.js:150-158) requires `evt.isTrusted === true` and a click/key type. The new radio `onchange` handlers (shell.js:229-230) never call `gesture()` or `play()`. They only call `setVariant`/`setPosition` on an existing player, and a player exists only after a trusted press. Radio changes therefore cannot create an AudioContext. `tonego` (shell.js:231) is the only new path to `play()`, and it is gated.
- XSS: the video snippet is built as plain text (search.js:154-158, `clip(VIDEO_LABEL + text)`). The overlay and search page render it through `esc()` (shell.js:292, `esc(x.snippet||x.objective||'')`). `esc` escapes `& < > " '` (lesson-view.js:5). Transcript text cannot inject markup.
- Search answer keys: transcript text comes only from `segments[].transcript[].text`. `checkpoints` and `items` are not read (search.js:66-75). I checked the lesson-04 and lesson-06 segments and their key sets.

## Medium

### M1. Search results page is never refreshed when video text arrives
- Location: shell.js:330 (`loadSearchVideo`) and `searchPage` (shell.js, `searchPage(q)`).
- `loadSearchVideo` re-renders only the overlay (`runSearch('sfs', SEARCH.q)`, guarded by `!$('sfs').hidden`). The `#/search/<q>` page renders with `runSearch('sr', q)` at route time.
- Failure scenario: a learner loads `#/search/diagnostic` directly, or navigates there before `content/video/index.json` resolves. The page renders with no video rows and says "No results" (or the count without video hits). Nothing re-runs it when the index arrives, so the learner sees stale results until they retype.
- The new browser test (tests/browser/search-video.cjs) covers only the overlay, so this path is untested.
- Fix direction: after the rebuild, also re-run `runSearch('sr', SEARCH.q)` when `#sr-res` exists.

### M2. Overlay focus can be lost, and the Back position can point at the wrong result
- Location: shell.js:330 calls `runSearch('sfs', SEARCH.q)`, which runs `res.innerHTML=...` (shell.js:292).
- Failure scenario: a keyboard learner has the overlay open on a slow network and has tabbed into a result (`a[data-idx]`). When the video index resolves, the result list is replaced and focus falls to `body` inside the modal overlay.
- Related: `SEARCH.pos.i` (shell.js:306, `openSearchOverlay`, and `runSearch` restore at shell.js:293) is an index into the result list. If the index is rebuilt with video hits before the learner returns with Back, the index can point at a different result. The T-15 Back test (search-back-and-draft.cjs) does not load video, so it does not catch this.
- Fix direction: keep focus on the same result (match by `data-lid`) or skip the re-render when the overlay has focus inside `#sfs-res`.

### M3. Test name overstates what is asserted
- Location: tests/search.test.js:226-229 ("body text outranks a video-only match; ordinary queries keep their results when video is added").
- The test asserts only that the `bass` result list is unchanged and that `fader` returns a video hit. It never asserts that a body match ranks above a video-only match. Ranking is not tested, and the name says it is.

## Low

### L1. Overlay facet label now counts non-transcript text as "lesson text"
- shell.js:284-293, count line `' · lesson text '+F.match.lesson`. Video hits are counted under `facets.match.lesson` (search.js:137 and the facet test at search.test.js:~240). The count therefore reads as lesson text while the rows say "Text lesson segment (not a transcript)". The label is inconsistent.

### L2. Ranking label can switch to "video" when body text is the stronger match
- search.js:137 `if (d.videoTokens[qs]) up(8, 'video')`. `up` keeps the max score, so a lesson with a body prefix match (6) and an exact video token (8) reports `matchedOn: 'video'` and shows the video snippet. The snippet and label then describe the transcript, not the lesson body. This is a labelling choice, not a broken result, but it is worth a deliberate decision and a test.

### L3. Tone controls state goes stale after a route change or blur
- shell.js:229-233. `lifecycle` `stopAll` (audio.js:245, triggered by hashchange and blur, audio.js:45 and 259) stops the tone without clearing the local `tone` variable. The next radio change then shows "Variant change unavailable (stopped)" (`setVariant` returns `reason:'stopped'`), and the 3-second status text still says "Playing..." until the timer fires. The timer (`toneStop`) is not cleared on re-render, which is harmless but untidy.
- The existing `#aud` button (shell.js:219-220) and `#tonego` are independent. Pressing both overlaps two tones and neither stops the other. Not tested.

### L4. Video index load failures are silent
- shell.js:330 `.catch(()=>{})`. If `index.json` or a lesson file fails, learners get no indication that video text is not searchable. The lesson IDs from `index.json` are interpolated into a URL without validation (`'lesson-'+id+'.json'`). The search index does filter unknown lesson IDs (search.js:~69, `course.lessons[lid]`), so this is not exploitable, but it is unchecked.

### L5. Browser test weaknesses (not run in this review)
- tests/browser/search-video.cjs:14. `expectedMiss` suppresses console errors for any `content/video/lesson-NN.json` request. A 404 on a lesson file is hidden from the error check. The "before load" assertion depends on a fixed 1.5 s route delay and is timing-sensitive.
- tests/browser/audio-ui.cjs covers gesture gating and wiring well (no context before a trusted press, radio changes do not create one, keyboard Enter). It does not test pressing `#tonego` a second time while a tone plays, or a blur/hashchange during playback.

## ACCEPTANCE-AUDIT.md

I found no row that is overstated. The file is mostly stale in the understated direction, and its own tail (lines 252-277) already says so.

- Lines 113 and 190 (A4.3, T-21): "No UI calls them". Stale. shell.js:212-234 has the UI, and audio-ui.cjs tests it.
- Line 114 (A4.4) and line 191 (T-22): "harness-only" and "draft persistence not evidenced". Stale. tests/browser/audio-shell-measure.cjs exists, and search-back-and-draft.cjs:75-80 asserts draft persistence.
- Lines 103 (A7.2, T-28): "No transcript index". Stale. search.js indexes segment text. A7.2 should stay OPEN, because real transcripts are still absent (X-5), but the reason should be updated.
- Line 102 (A7.1): "MET", citing 31 passes. The branch now has 39 passes in tests/search.test.js. The MET status is still supported (answers are not indexed, search.test.js:231-236), but the count is stale.
- Line 29 (G3): verified. `git diff --quiet 5a629144 HEAD -- docs/academy-research` exits 0.
- Recommendation: refresh rows A4.3, A4.4, A7.2, T-21, T-22 and the counts at lines 13, 17, 43 before this branch is reported as an acceptance state.

## Not run and not verified

- The browser suite (audio-ui.cjs, audio-shell-measure.cjs, search-video.cjs, search-back-and-draft.cjs) was not run, per the instruction. Their assertions were reviewed by reading only.
- The 320 px overflow check and the audio measurements were not executed.
- No memory notes were used for this review.
