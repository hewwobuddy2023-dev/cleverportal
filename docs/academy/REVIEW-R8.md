# R8 review: commit 1121469 (search refresh uses route query)

Scope: `git show 1121469 -- app`, the one-token change in `loadSearchVideo` (app/academy/shell.js:330). Read-only review; the browser suite was not run and the server on 8124 was not touched.

## Change under review

`runSearch('sr',SEARCH.q)` became `runSearch('sr',route.search)`, guarded by `route&&route.search!=null&&$('sr-res')&&!$('sr-res').contains(document.activeElement)&&document.activeElement!==$('q')`.

## Checks

1. **route.search is a decoded string when the guard passes.** Yes. `parse()` (shell.js:240) returns `{search: decodeURIComponent(h.slice(7))}`, and the guard only passes when `route.search != null`. Other routes return an object without `search`, so the guard fails. Results are the same as the heading (`searchPage(route.search)`, shell.js:298), which is the intended source of truth.
2. **Empty query.** `#/search/` gives `route.search === ''`, the guard passes, and `runSearch('sr','')` returns early (shell.js:285) with the "Type a term" message and an empty list. Correct.
3. **Special characters.** Links are built with `encodeURIComponent` (shell.js:296 and 337), so `/`, `#`, `?`, `%`, `+` round-trip through `decodeURIComponent`. Output escaping is sound: heading `esc(q)` (shell.js:298), count line uses `textContent` (shell.js:287-288), result titles, ids, and snippets go through `esc` (shell.js:292, `LessonView.esc` escapes `& < > " '`). `q` is never placed raw into HTML. No XSS found.
4. **Heading, #q and results after this change.** Consistent for the video-load refresh path: the heading, `route.search` and the results all come from the same hash value.
5. **Other call sites still using the SEARCH.q leak.** See Finding M1.

## Findings

### Medium

**M1. The search page's own facet handler still reads `SEARCH.q`, so the page can show results for a query other than its heading.**
- shell.js:300: `bindSearchControls('sr',()=>runSearch('sr',SEARCH.q));`
- shell.js:336: `$('sfs-q').oninput=e=>{SEARCH.q=e.target.value;...}` writes the shared `SEARCH.q` from the overlay input without navigating.
- shell.js:307: `closeSearchOverlay` sets `$('q').value=SEARCH.q`.
- Scenario: on `#/search/bar`, open the search overlay (qbtn, shell.js:335), type `foo` (SEARCH.q becomes `foo`), press Escape. The page still says "Search: bar" with bar results, and `#q` now shows `foo`. Changing the Stage or Track facet on the page then calls `runSearch('sr','foo')`, so the results and count switch to `foo` while the heading still says `bar`. If the video index loads later, the refresh uses `route.search` and flips the results back to `bar`. The result depends on timing.
- Fix: change line 300 to `bindSearchControls('sr',()=>runSearch('sr',route.search));`. Better still, keep the overlay draft in its own variable so `SEARCH.q` means "committed query" only, or have `closeSearchOverlay` restore the page query.
- This is the same leak the commit removes from loadSearchVideo, left on the facet path.

### Low

**L1. A malformed percent sequence in the hash throws inside `draw()`.** shell.js:240 `decodeURIComponent(h.slice(7))` throws `URIError` for input such as `#/search/100%`. `draw()` calls `parse()` on every hashchange (shell.js:327, 347), so the view does not update. Reachable only by typing a hand-made URL, since the in-app links use `encodeURIComponent`. Same pattern exists for `stage/` (shell.js:238). Pre-existing, not introduced by 1121469. Fix: wrap the decode in try/catch and fall back to `''` or `{}`.

**L2. Video hits are not shown if the result list has focus when the video index loads.** shell.js:330 skips the refresh when `document.activeElement` is inside `#sr-res` or is `#q`, and nothing re-runs the search afterwards. A learner who is tabbing through results when the video load finishes keeps the text-only list until they interact again. This is a deliberate focus-preservation trade-off, so it is noted rather than a defect. A `aria-live` count update or a deferred refresh on blur would close it.

**L3. `trim()` mismatch between Enter and overlay typing.** The Enter handlers trim the query (shell.js:337, 346), but `SEARCH.q` from the overlay input is untrimmed (shell.js:336). Combined with M1, a query with trailing spaces can show a heading and count that differ slightly from the typed text. Cosmetic.

## Verdict

The one-token change in 1121469 is correct for the loadSearchVideo path: `route.search` is a decoded string whenever the guard passes, empty and special-character queries are handled, and output is escaped. The leak is not fully gone, because shell.js:300 still uses `SEARCH.q` for the search page's facets (M1). Recommend fixing M1 before calling R7 closed. No High findings.
