# Independent review A8-R3 (adversarial, haiku reviewer, read-only)
Previous findings re-verified: 16 checked, 12 fixed (A8 D1 D2 D3 D4 D6; R2 H1 H2 H3 M1 M2 M3 L2 L3, exam-lock fallback), 3 unchanged/partial (A8 D5 by design; audio stop partial; arrangement explanation self-reported), 2 open by nature (R2 M4 forged legacy receipt, R2 M5 shipped answer key: see STATUS integrity limits).
New findings: 
- N1 MEDIUM sidechain lesson 42 transfer seed 1: changing only the key select bass->kick scores 100 (single-choice pass).
- N2 MEDIUM exam silently falls back to lesson-only grading (exam-v1) if item-map.json fails to load; pass persisted without notice.
- N3 MEDIUM background not inert/aria-hidden while outline sheet or search overlay is open.
- N4 MEDIUM(pedagogy) Learn text contains answers to Check questions in ~17 lessons (content decision, not code).
- N5 LOW itemMeta not wired into shell (recorded decision in STATUS.md).
- N6 LOW pilot redirect drops #lesson-NN hash.
- N7 LOW UI sweep gave no candidates for melody and arrangement controls (buttons/checkbox only).
Verified clean: 99 route/overflow/console checks at 320/390/1280 (0 failures); lesson 41 two-lab all-of rule holds, no duplicate ids; exam expiry, remediation lock; legacy bytes unchanged; note drafts not exported; 1566 single-edit lab states found 1 pass (N1).
Not verified: physical devices, screen readers, exam 5/1-min announcements in a real device, lab audio, two-edit passes, Work ZIP.
