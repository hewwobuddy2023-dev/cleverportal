# Producer Academy curriculum and migration map

Planning basis: the 72 stable lesson IDs in the legacy curriculum and the proposed sequencing in the master plan. The core begins with production and develops music literacy as students need it. Advanced writing, engineering and sound design remain attainable electives with explicit entry prerequisites. The sequence below is an implementation proposal. It makes no claim of accreditation or equivalence to an outside program.

## Evidence behind the teaching design

- Berklee’s undergraduate core includes study across ear training, harmony, arranging and music technology. Pair those skills repeatedly in projects rather than turning the academy into four disconnected tracks. [Berklee Core Music Curriculum](https://college.berklee.edu/academics/undergraduate/core-music-curriculum)
- Berklee Online’s electronic production curriculum offers a coverage reference for sound design and electronic composition. Use it to spot omissions, while selecting assessments around the academy’s original reggaeton production goals. [Berklee Online](https://online.berklee.edu/music-degrees/undergraduate/electronic-music-production-and-sound-design)
- Give a worked, annotated example and then a different problem with fewer hints. Revisit the skill later in another key, tempo, mix or routing arrangement. The IES practice guide supports alternating worked examples with problem solving, spacing study, and asking explanatory questions. [IES Practice Guide](https://ies.ed.gov/ncee/WWC/PracticeGuide/1)
- Match the assessment to the verb in the objective. Recognition can use a scenario item. “Route” or “diagnose” requires a practical with an observed result. “Compose” requires a submitted arrangement with contextual listening and a rubric. [Carnegie Mellon Eberly Center](https://www.cmu.edu/teaching/assessment/basics/alignment.html)
- For formal motif vocabulary, use Open Music Theory’s repetition and fragmentation examples. Its classical sentence is an analytical example rather than a template imposed on popular forms. [Open Music Theory](https://hybrid-pedagogy.github.io/openmusictheory/sentence.html)
- Use Image-Line’s vendor manual for desktop workflow, monitoring and audio controls. Distinguish a local simulator’s controls and buttons from a versioned FL Studio screenshot. [Workflow](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/basics_workflow.htm) · [Audio settings](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/envsettings_audio.htm)

## Core prerequisite graph

IDs in the third column are migration references to existing lessons, in suggested reading and practice order. A stage gateway requires completion of the listed parent stages, its own required work, and the applicable published assessment threshold. Preview access may show a description and worked example. Preserve the locked progression until the learner demonstrates the prerequisite. Stage IDs are new and distinct from lesson IDs.

| Semester | Stage | Legacy IDs or new module | Required parent stages | Performance evidence |
|---|---|---|---|---|
| 1 | S1-SETUP | 06, 04, 45 | None | Save a playable project, trace route to output, distinguish song/pattern playback and identify MIDI versus rendered audio. |
| 1 | S1-GRID | 03 | S1-SETUP | Build and render four bars with an identifiable pulse and intentional subdivision. Learner authors their groove. |
| 1 | S1-PITCH | 01, 02, 05 | S1-GRID | Find notes and intervals by keyboard and ear. Use equivalent pitch-class construction as a separately labeled accommodation for an auditory-only task. |
| 1 | S1-HARM | 07, 08, 09, 10, 11, 12 | S1-PITCH | Construct minor i–VII–VI–VII, transpose it, and compare two valid voicings. |
| 1 | S1-LOOP | 19, 20, 21, 22, 24 | S1-HARM | Produce an eight-bar sketch with one motif variation and a bass part that supports chord changes. Explain a deliberate non-chord note or rest. |
| 2 | S2-LAYERS | 23, 25, 26, 17 | S1-LOOP | Compare one pluck/stab and one register or density revision. Preserve a defined space for a vocal entry. |
| 2 | S2-SHAPE | 27, 28, 29, 30 | S1-LOOP | Diagnose articulation and filter behavior with controlled, level-matched changes. |
| 2 | S2-PATCH | 31, 32, 33, 34 | S2-SHAPE | Design a sustained bass and distinct pad/pluck. Document note length, envelope, source sample and space processing. |
| 2 | S2-FORM | 35, 36, 38 | S2-LAYERS, S2-PATCH | Build a vocal-ready section map and render verse-to-hook contrast. Compare with a referenced production using original notes and analysis. |
| 3 | S3-ROUTE | 39, 40 | S2-FORM | Fix a misassigned insert and an independently measured masking fault. Preserve reference material outside the target. |
| 3 | S3-DYNAMICS | 41, 42, 43 | S3-ROUTE | Correct dynamics and stereo problems with an A/B explanation and a meter or render check. |
| 3 | S3-DELIVERY | 44, 69, 70 | S3-DYNAMICS | Deliver a labeled mix, premaster and stems. Check onset alignment, clipping, true peak as available, tails and mono compatibility. |
| 4 | S4-EVIDENCE | 46, 47, 63 | S3-DELIVERY | Label what a source can verify, distinguish estimates from measured facts, compare alternate interpretations and document reggaeton context. |
| 4 | S4-COLLAB | 71 | S3-DELIVERY | Write a sample/source credit log, delivery notes and a collaborator revision handoff. |
| 4 | S4-PORTFOLIO | 48, 72 | S4-EVIDENCE, S4-COLLAB | Submit a finished instrumental, stems, two revision comparisons, a credit log and a short defense of musical choices. |

Four semesters describe progression, with instruction delivered in smaller modules. A practical-first experience starts with a short setup demo and audible four-bar result. Pitch and harmony arrive before the full eight-bar composition. Direct monitoring and buffer troubleshooting can be taught as the applied part of 45. Optional reference-analysis tooling and unverified media must remain separate from required evidence.

## Elective prerequisite graph

An elective can open as soon as its parent stage is complete. Elective exams award that elective’s own completion and never block unrelated core projects. A learner seeking a more traditional musicianship route can complete E-LITERACY before E-WRITING and take both alongside studio work.

| Elective | Legacy IDs | Entry prerequisites | Artifact |
|---|---|---|---|
| E-LITERACY | 49, 50, 51, 52, 53 | S1-PITCH, S1-GRID | Notate and dictate contrasting meters and a short melody. |
| E-HARMONY | 13, 14, 15, 16, 18 | S1-HARM, S2-LAYERS | Compare added-tone and functional/chromatic revisions and justify the harmonic center. |
| E-WRITING | 54, 55, 56, 57, 58, 59 | E-LITERACY, E-HARMONY | Two-voice and four-part exercise plus defensible harmonic analysis of a loop. |
| E-COMPOSITION | 60, 61, 62 | S2-FORM | Rework contour and hypermeter while documenting register and texture decisions. |
| E-SYNTHESIS | 64, 65, 66 | S2-PATCH | Compare two synthesis methods under a shared envelope or performance input. |
| E-SWITCH | 37 | S2-FORM | Produce an intentional contrast transition, including a same-tempo solution where musically appropriate. |
| E-ENGINEERING | 67, 68 | S3-DELIVERY, S2-SHAPE | Demonstrate either aliasing/oversampling tradeoffs or recording/room influence with a controlled test. |

Every legacy ID 01–72 appears once. ID 17 moves forward as applied register and voicing. IDs 69 and 70 become core delivery skills. ID 63 belongs in reference evidence so history is taught in core. Split content into separately versioned objectives if needed while keeping the original stable lesson identity resolvable.

## Migration rules

The current gate infers prerequisites from lesson array order and module order. Simply sorting that array would retroactively alter eligibility. Existing storage keys include archived lesson attempts, draft and completed module exams, journals and lab receipts. Never rename stored keys in place or reinterpret old exam question indexes against reordered content.

1. Ship an additive curriculum revision with stable stage IDs, explicit stage prerequisite IDs, a primary destination for each legacy lesson, and a new version for revised objectives, exams and rubrics. Preserve old lesson deep links and authoritative archive paths. Treat old module name keys as legacy identifiers and map them separately from stage IDs.
2. Before computing eligibility, keep a recoverable read-only backup of the legacy snapshot. Normalize old records without mutating their original values. Write the new projection version only after all required checks succeed. If storage is full or invalid, keep the prior reader and export option available.
3. Carry over past-mastery credit when the stable lesson ID and evidence requirements match. Keep exact quiz totals and applicable lab receipts. When a new practical proves a changed objective, keep the prior record visible and request only the additional evidence. An old module exam spanning multiple new stages does not automatically pass the first new stage or every successor. Preserve the historical exam and map individual objective evidence only where directly equivalent. Keep active legacy exams resumable in the unchanged legacy bank or archive their draft with an explicit resume link.
4. Implement the graph and compatibility adapter before switching the default progression. Compute the learner’s next required stage from prerequisite closure and their remaining evidence. Existing accessible work stays reopenable for review. Electives may be previewed before prerequisites and taken once prerequisites pass. A pilot can coexist on its own storage key and be merged only when objective equivalence and question version are known.
5. Preserve the legacy strict mastery and 85% module-exam threshold during the initial migration. Scope remediation to missed objectives and equivalent retest variants once that bank is ready. Store assessments by stable item IDs and immutable versions. Keep notes as supporting reflection rather than treating note characters as evidence of a performance outcome.

Acceptance fixtures cover: fresh enrollment reaches the first audible exercise directly; same build maps all legacy IDs exactly once; cyclic or missing prerequisites fail validation; full and partial legacy histories survive repeated import; completed and in-progress exam keys are preserved; a changed objective requires only new evidence; existing completed elective work is reopenable; optional electives do not block the core; real keyboard/mobile and reload checks exercise the first usable path. Verify against original entries in baseline curriculum.json and gate behavior in progression.js before enabling migration.

## First deliverable and expansion

Deliver S1-SETUP, S1-GRID, S1-PITCH and S1-HARM as independently testable sections with all required instructions and alternatives when a video is unavailable. Use device/path diagnosis, chord construction, and a first loop as the learner’s milestones. Add only verified visual and media links as optional material until captions, availability and permissions support integration. Follow with S1-LOOP, S2-LAYERS and EQ transfer exercises. Each new stage needs its objective-to-assessment matrix, worked case, a different practical fixture, scored failure and alternative solutions, and local progress evidence verified in the main reader.
