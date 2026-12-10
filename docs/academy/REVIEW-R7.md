# R7 review: commit b89ca51 (app/academy/shell.js, tests/search.test.js)

Scope: `git show b89ca51 -- app tests`. Read-only review; the browser suite was not run and server 8124 was not touched. `node tests/search.test.js` was run: 39 passed, 0 failed.

## Medium

**M1. The #/search/ refresh uses `SEARCH.q`, which the overlay can change without a submit.**
- `app/academy/shell.js:330` (new): `runSearch('sr',SEARCH.q)`.
- `app/academy/shell.js:336`: the overlay input writes `SEARCH.q=e.target.value` on every keystroke.
- `app/academy/shell.js:307`: `closeSearchOverlay` does not restore `SEARCH.q`, and Escape closes without navigating.
- `app/academy/shell.js:298`: `searchPage` resets `SEARCH.q` to the route query. The old `draw()` call went through this, so it self-healed. The new direct call does not.

Scenario: on `#/search/bass`, open the overlay, type "fader" (so `SEARCH.q='fader'`), press Escape. `#q` now shows "fader" and the heading still reads "Search: bass". When the video lessons finish loading (`boot` does not await `loadSearchVideo`, so this can happen after the learner has interacted), `#sr-res` is replaced with fader results under the "Search: bass" heading and the count describes them. The mismatch stays until the next redraw.

The same stale-query root cause already affects facet changes on the search page, because `bindSearchControls('sr', ...)` at `shell.js:300` also uses `SEARCH.q`. That part is pre-existing; line 330 extends it to the video-load path.

Fix: use the route's query, `runSearch('sr', route.search)`, which is what the heading shows. Optionally also set `SEARCH.q=route.search` in the same branch.

## Low

**L1. Test gap: the ranking property is no longer tested anywhere.** `tests/search.test.js:226-231`. The removed assertion ("body text outranks a video-only match") was honest to drop, but nothing now asserts that body matches rank above video-only matches. If that ordering is a product requirement, it needs its own test.

**L2. Fixture-dependent assertion.** `tests/search.test.js:230`: `!s.query('fader')...some(lessonId==='06')` holds only because lesson 06's body text does not contain "fader". This is correct for the current corpus but breaks if course text changes. The assertion is a precondition check, so this is acceptable, but a comment or a stable fixture would make it clearer.

**L3. Video-load refresh has no unit coverage.** The `shell.js:330` branch is exercised only by the browser suite, which was not run here. The unit test covers the index, not the DOM refresh.

**L4. Live-region re-announcement (minor).** `#sr-count` is `role="status"` (`shell.js:299`). When video lessons load and change the count, the refresh announces the new count without any user action. Expected behaviour, but worth knowing.

## Checked and found OK

- **No call without the element.** `shell.js:330` guards with `$('sr-res')`, and `runSearch` returns early when `#sr-res` or `#sr-count` is missing (`shell.js:284`). The migration screen replaces `#main` and `route` can be stale there, but the `sr-res` guard covers it.
- **Focus preserved.** The guard skips the refresh when focus is inside `#sr-res` or on `#q`. Controls in `#sr-ctl` are not re-rendered. The return value of `runSearch` (which would focus `SEARCH.pos`, the last opened result) is discarded, so there is no focus jump. The old `pendingFocus=runSearch(...)` path that caused the jump is no longer reached from this branch.
- **Typed-but-unsubmitted `#q` text kept.** The refresh does not write `$('q').value`, so text the learner has typed into `#q` is not clobbered.
- **Overlay state preserved.** `SEARCH.pos`, stage, track and match are not reset by the refresh.
- **Route and overlay independent.** The overlay branch and the search-page branch are now both evaluated. If the overlay is open, `#sr-res` is still refreshed when the route is search, which is harmless.

## Renamed ranking test: mutation analysis

The test now asserts (a) ordinary `bass` results are identical with and without video, compared as `lessonId + matchedOn` in order, and (b) `fader` gives a video-only hit for lesson 06 and no hit without video.

Plausible mutations and whether they are caught:
- Video ignored entirely: caught by the `fader` assertions.
- Video hits relabelled as `video` for lessons that have body matches: caught by the ordered `matchedOn` comparison.
- Duplicate lesson rows from video: caught by the length and order comparison.
- Video boosts lesson 06 above the term/prefix group: caught by the ordered comparison, since 06 sits at position 10 in the `objective` group.
- Video hits emitted without the `video` label: caught by the `matchedOn === 'video'` assertion.

Note that the `bass` check does not exercise a video-only `bass` hit: lesson 06's video text contains "bass" but is absorbed into its existing `objective` match, and lesson 04 has no "bass". The test is sound against the mutations above, but the "video-only" half of the name rests on the `fader` assertion alone.

## Verdict

One Medium finding (M1: the refresh should use the route query, not `SEARCH.q`). No High findings. The focus, guard and state-reset concerns raised in the brief check out.
