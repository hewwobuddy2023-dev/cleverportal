# Claude implementation handoff

Read the evidence pack and current main. Build one vetted slice before rewriting all 72 lessons. Keep HQ separate, and preserve original material and learner evidence.

| ID | Priority and owner | Files/area | Dependencies | Acceptance |
|---|---|---|---|---|
| A0 | P0 coordinator | release metadata, docs/academy | none | Record source, deployed and rollback commits, archive lineage and dependency inventory |
| A1 | P0 state engineer | progress adapters, state tests | A0 | Dry-run import, raw backup, collision report, idempotent fixture |
| A2 | P0 reader owner | route shell, canonical reader, semantic CSS | A0, A1 contract | First visit, deep link, continue, keyboard focus, back/forward and one course entry |
| A3 | P0 content owner | course/prerequisite manifest | A0, curriculum | First project, i–VII–VI–VII, balance slice and objective crosswalk |
| A4 | P0 audio owner | asset manifest, player and examples | A3 brief | Professional producer review, audio lifecycle, asset rights |
| A5 | P0 lab owner | tool engine, grading and results | A1, A2 | Versioned Score Lab, partial credit and critical checks, reload and resume |
| A6 | P1 assessment owner | item bank, exam and remediation | A1, A3 | Objective coverage, variants, separate feedback and stale version invalidation |
| A7 | P1 discovery owner | search, progress and portability | A1, A2 | Search aliases, saved cursor, notes, import review and errors |
| A8 | P1 independent reviewer | testing and evidence | A2–A7 | Real use, manual/device checks and release evidence |
| A9 | P2 coordinator | curriculum rollout | A8 | Work in batches, verify representative modules and rollback |

Lesson template: what you will create, short prior skill check, vocabulary in context, complete worked case, original visual or verified link plus alternative text, hear-and-predict change, independent transfer at different key/tempo/signal path, criterion feedback, reflection, source and provenance. Use accessible pitch/time input alongside any drag action.

Release gates:
- Exact source/deployment and rollback revision, separate verification for build success versus actual URL.
- New learner completes a real learning loop, fails a lab on a plausible mistake, revises, passes transfer and resumes after reload. Repeat with migrated progress.
- Correct approved item mapping and versioning; no duplicate mastery or stale score.
- Measure actual browser audio; no unwanted oscillators after navigation or stop. Establish reference listening quality with a producer present.
- Desktop and 320/390px emulation, keyboard and screen reader, physical iOS Safari and Chromebook. Document missing device checks and limitations.
- Approve all asset rights and public payloads before release. No automatic publication from research branch. Retain release screenshots, test inputs, workflow and verified links.
