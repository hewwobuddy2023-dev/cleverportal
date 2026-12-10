# R6 review: commit ec5e9d1 (search refresh on video load, ranking assertion)

Scope: `git show ec5e9d1 -- app tests`. Reviewed `app/academy/shell.js` (loadSearchVideo, draw, searchPage, runSearch, openSearchOverlay, closeSearchOverlay) and the new assertion in `tests/search.test.js:229`. Read-only apart from this file. The browser suite and the server on 8124 were not touched. `node tests/search.test.js` passes (39/39) in a scratch copy.

## High

None. There is no redraw loop: `loadSearchVideo` is called once from `boot` (shell.js:343) and `draw()` never calls it. `SEARCH.q`, `SEARCH.pos` and the facets survive a redraw, because `searchPage` (shell.js:298) only resets them when the query changes.

## Medium

**M1. Redraw of the search page drops DOM focus (shell.js:330, 327, 298-301).**
When the overlay is hidden and `route.search != null`, `loadSearchVideo` calls `draw()`. `draw()` rebuilds `#main` (including `#sr-ctl` and `#sr-res`), so any control or result link the user has focus on is removed. `draw()` then consumes `pendingFocus`: `searchPage` set it to the restored result link if `SEARCH.pos` matches, otherwise it is null. Scenario: a keyboard user Tabs to the Track radio or the Stage select on `#/search/bass`; the video index finishes loading; focus goes to `body`, or jumps to the last-opened result. The overlay branch already avoids this with the `contains(document.activeElement)` guard. The page branch should do the same, for example `else if(route&&route.search!=null)runSearch('sr',SEARCH.q);` (guarded the same way). That refreshes only the results and count, and keeps the controls.

**M2. Overlay refresh skipped while the search page behind it stays stale (shell.js:330, 307).**
The `else if` redraw runs only when the overlay is hidden. If the overlay is open when the video index arrives, the search page behind it is never refreshed. `closeSearchOverlay` (shell.js:307) does not re-run the search, so after Escape or the back button the page shows results without video hits and a count without the video facet. This persists until the next navigation or query change. Scenario: open `#/search/bass`, open the overlay before the video fetch resolves, then press Escape. Fix: refresh `sr` in the overlay branch too, for example `if(route&&route.search!=null)runSearch('sr',SEARCH.q);`.

**M3. Test name claims a ranking the test does not check, and the data contradicts it for another query (tests/search.test.js:226-231).**
The title is "body text outranks a video-only match". No assertion compares body and video-only positions or scores. Probe results from the scratch copy:
- `sv.query('bass')` has no `matchedOn: 'video'` result at all, so `vb` equals the lesson-only list.
- `sv.query('fader')` returns `06:video:13` before `39:body:11`. Lesson 06 has no body match for `fader` (absent from the plain query). Whether a video-only hit should rank above a body hit is a product decision, but the test name says the opposite and nothing enforces it. The `search.js` comment at line 137-138 says video is "below body", which holds per lesson (`up()` keeps the max) but not across lessons.

## Low

**L1. The new assertion at tests/search.test.js:229 can never fail on its own.**
Line 228 already requires `after` to equal `before` as ordered `lessonId + matchedOn` strings. `before` comes from the lesson-only index, so it contains no `'video'` label. If 228 passes, no video-labelled lesson can appear in the lesson-only set, so the `every(...)` on line 229 is always true. Any mutation that relabels a body-matching lesson as video fails at 228 first. For `bass` there are no video hits, so the assertion checks nothing. A mutation probe (raising the video score from 8 to 12 in `app/search/search.js`) still gave 39 passed. The line adds no coverage; either delete it or replace it with an ordering assertion for a query that has both a body hit and a video-only hit (see M3).

**L2. Overlay results go stale while focus is inside them (shell.js:330).**
The guard is correct for focus, but while focus stays in `#sfs-res` the overlay list and count are not refreshed until the next input or control change. This is not permanent, because `openSearchOverlay` (shell.js:305) re-runs the search each time the overlay opens.

**L3. `draw()` runs the migration preview path (shell.js:327).**
The redraw calls `draw()`, which returns `showMigration(pv)` when `!cs && AS.previewMigration`. On a learner with a pending migration deep-linked to `#/search/...`, the video load re-renders the migration screen over the search page. Only the page branch is affected, so the fix in M1 removes this side effect as well.

## Verdict

No High issues. Three Medium (M1 focus loss on redraw, M2 stale search page after the overlay closes, M3 test name versus behaviour) and three Low (L1 dead assertion, L2 overlay staleness while focused, L3 migration side effect). The new assertion does not prove its claim: it is redundant with line 228, and the claim it names is untested.
