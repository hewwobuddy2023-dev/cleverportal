# Academy interface and feature-gap specification

All layouts below are **proposed Producer Academy designs**. Reference products inform interaction behavior. Use original typography, language, icons, and media. Single canonical navigation and progress authority. Preserve historic routes as compatibility entries. Do not embed independent classroom chrome inside canonical pages.

| Screen | Desktop hierarchy, left to right or top to bottom | Phone behavior and interaction |
|---|---|---|
| Welcome and setup | Current experience selector → first guided project → optional audio check → Start | One starting action, optional diagnostic and skip; audio starts only on tap |
| Learning plan | Course switcher and search → Continue and reason → semester/module outline and next recommended item → progress summary | Collapsible outline with current location and continue always in reach |
| Search | Search field and scope → facets → results with lesson and objective context → open target | Header button opens full screen; back restores query and position |
| Module | Breadcrumb → outcome and applied project → core/optional status → ordered activities → readiness checklist | Outline cards become compact rows; current activity stays visible |
| Lesson | Outline rail → breadcrumb, title, measurable objectives → instruction and practice → optional notes rail → previous/continue | No fixed rails. Outline and notes open as sheets, with focus returned to trigger |
| Demo | Context and listen prompt → play/stop, two variants and position → observation → technical explanation | Audio controls precede explanations and remain operable without gesture dependencies |
| Knowledge check | Objective and question → answer controls → submit → reason and related practice → Next | Single question per screen, keyboard native controls, no auto-submit on option click |
| Lab introduction | Task outcome and evidence rules → prerequisites → objective checklist → time estimate → Start or Resume | One page, clearly state whether device supports all required actions |
| Lab workspace | Task checklist rail → original simulator → observations/meter panel → Score Lab | Task and tool tabs preserve workspace; Score Lab sticky with safe-area padding |
| Lab results | Overall pass/needs work → task-by-task credit → observed versus expected → targeted retry | Enter results at heading. Retain points and specific feedback together |
| Exam briefing | Coverage → conditions → time policy → accommodations → Start or Resume | Show network/storage dependence and attempt behavior before launch |
| Exam attempt | Timer and question navigator → question/PBQ → flag, back, next → review/submit | Navigator drawer, flag remains reachable, warning before irreversible submit |
| Review and remediation | Items and objectives → mistakes → feedback → assigned replacement checks | Focused missed-objective queue with return to prior position |
| Notes and bookmarks | Search/filter → saved entries linked to exact lesson → note editor | Keep editor open across brief interruptions; no request to enter private audio or credentials |
| Progress and portability | Module/skill outcomes → retained evidence/attempts → export/import preview → Settings | Clearly distinguish studied, passed, and optional; accessible export and import status |
| Portfolio | Project timeline → rubric and evidence links → revision checklist | Support written rationale and local filenames with share-free defaults |

## State transitions and acceptance

- First visit → orientation → first playable exercise → independent attempt → next action. On resume choose most recent incomplete activity; respect an explicitly opened deep link.
- Lab Ready → Working → Scored snapshot → Remediate/Passed; any edit after scoring marks the result stale. Keep previous attempt in history with rubric version.
- Navigation is visible from every learner screen. Search indexes lesson headings, objective aliases, glossaries and transcripts; rank exact term, then synonyms; do not expose answer keys in search snippets.
- Each objective uses a human-readable verb and one piece of observable evidence. Keep Learn, Try, Check, and Reflect in context, with no route forks presented as separate courses.
- Keyboard operation for every interaction. Restore focus to new stage heading or surviving activation control. Announce new results without moving focus mid-edit. Every meter has numerical text and limits update announcements. Keep audio under one lifecycle owner; stepping away stops voices and releases contexts. Support reduced motion; animation only shows changes in signal/state.
- At 320px no sideways page scroll. At 390px interactions remain usable under touch and on-screen keyboard. Test desktop 1280px, 200% zoom and ChromeOS in addition to real iOS Safari. Screenshots from emulation are evidence of viewport layout only.
- Performance: lazy load media and simulators, keep text readable without audio, no auto-play or no-op buttons. Show missing illustration fallback with source link and useful description.
- Evidence hierarchy: source screenshot and timestamp document what a reference product visibly does; proposed screen states describe what the Academy should do. Unknown CertMaster mechanisms remain unknown.

## Priority feature gaps

| Gap | Priority | Correction | Proof |
|---|---|---|---|
| Learner routes and progress split | P0 | Route consolidation, migration preview, canonical resume | Old route and storage fixture opens equivalent lesson, only one progress authority |
| Unclear starting activity and advanced topics first | P0 | First guided project and skill-based prerequisites | Complete project as beginner before students encounter advanced notation |
| Technical controls and audio untrustworthy | P0 | Verify control screenshots; contextual licensed or original examples | Recorded source/version, classroom A/B, release listening review |
| Assessment mismatches and distractors | P0 | Objective mapping and independent variants; provenance gate | Approved version, equivalent retry, automatic and human grading distinct |
| Labs lack observable objectives and feedback | P1 | Score Lab, task outcomes, review and clear retry actions | Multiple valid solutions, partial outcomes, state persists |
| Search and resource discovery | P1 | Global search and linked evidence | Find lesson by common synonym from mobile and desktop |
| Visual quality | P1 | Typographic hierarchy, focus, mobile layout, instrument/meter motion tied to results | Screenshots, keyboard run, tap target checks, real device follow-up |
