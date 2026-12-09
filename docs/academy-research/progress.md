# Progress and migration

GitHub Pages paths on the same origin share browser storage. A changed origin requires user-exported data or an authorized migration mechanism. Do not assume that a key name alone establishes compatibility or provenance.

| Entity | Contract |
|---|---|
| Lesson, objective, activity | Immutable ID, semantic version, aliases, equivalence class; display sequence separate |
| Evidence | Source schema and origin, attempt ID, objective/rubric/item version, method, outcome and timestamp |
| Activity | notStarted / inProgress / submitted / mastered / optional, derived from required evidence |
| Lab draft | Fixture signature, version, edits, current revision, last score revision |
| Notes/bookmarks | Target IDs, user text and cursor with archived unresolved targets |
| Assessment | Pool signature based on IDs/versions, approved status, minutes where applicable, recorded answers/history |

1. Inventory legacy reader v1–v4 keys, lab receipts, pilot quizzes/notes and separate practice records. Inventory and export any music IndexedDB separately. Read-only before showing a migration preview.
2. Validate size, shape, schema, IDs and allowed values. Keep old data intact. Archive unresolved and malformed entries locally with explanation. Render imported text as text.
3. Crosswalk by objective, rubric and version. Keep historical pass. Grant current mastery only where equivalence is approved. Changed question banks or lab criteria receive a targeted recheck, not silent carryover.
4. Preview imported, duplicate, recheck and unresolved counts. Stage canonical write; validate readback and promote only when successful. Leave old keys intact through rollback window.
5. Deduplicate by origin, stable attempt identity and content hash. Preserve drafts with conflicting revisions. Restore last meaningful activity only if eligible, favor explicit deep links and expose reason for suggested continuation.
6. Separate required course percentage from elective completion. Export a versioned envelope with histories, notes, bookmarks and drafts. Never include user audio by default.

Tests: fresh profile, all prior keys mixed, unknown IDs, corrupt/oversized JSON, quota exhaustion, cross-tab edits, repeat import, older/current draft conflict, edited exam version, interrupted writes, arbitrary old route and mobile reload. Verify prior bytes never change on failed writes.
