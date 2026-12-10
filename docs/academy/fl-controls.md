# FL Studio control and shortcut names: vendor-manual check (T-20)

Scope: every FL Studio control, window, shortcut or menu name that appears in `app/pilot/nav-lab.js` and `content/pilot/` (`lessons.json`, `questions.json`, `classroom.mjs`). Lesson 06 (`fl-navigation`, the lesson that carries the FL material) is included.

## Verification status

**The vendor manual could not be read in this session. Every row is UNVERIFIED.**

- Attempted: `https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/channelrack.htm` (the manual page listed in `docs/academy-research/fl-studio.md`).
- Result: DNS lookup failed (`getaddrinfo ENOTFOUND www.image-line.com`). The session's network does not allow the host. The host has to be allowed in the session's network settings before the manual can be checked.
- No manual copy exists in the repository. `docs/academy-research/fl-studio.md` links to the manual but does not contain its text.
- The research note's "Official manual" column records page titles retrieved 2026-12-09 (for example "Channel Rack and Step Sequencer", "Playlist documentation", "Mixer functions", "Browser"). Those titles are a secondhand record. They are shown in the "Manual name (research note)" column for orientation only. They do not establish a MATCH, and no verdict was taken from memory.
- The research note also says its screenshots sit in an adjacent `fl-studio-screenshots/` directory. That directory is not present in `docs/academy-research/`, so the screenshot evidence cannot be checked either.

Verdict key: MATCH = manual name confirmed identical. DIFFERS = manual name confirmed different. UNVERIFIED = manual could not be read in this session.

## Table

| # | Name as used | Where it is used | Manual name (research note, not re-verified) | Verdict | Note |
|---|---|---|---|---|---|
| 1 | F5 (shortcut, toggles Playlist) | `app/pilot/nav-lab.js:5,7,122`; `content/pilot/lessons.json` line 53; `content/pilot/questions.json` lines 276-281 | not recorded | UNVERIFIED | Shortcut binding; no manual text available. |
| 2 | F6 (shortcut, toggles Channel rack) | `nav-lab.js:5,7,122`; `lessons.json` line 53; `questions.json` lines 285-286 | not recorded | UNVERIFIED | Wording differs across files: `lessons.json` says "Channel Rack", `questions.json` says "Channel Rack/Step Sequencer", `nav-lab.js` says "Channel rack". |
| 3 | F7 (shortcut, toggles Piano roll) | `nav-lab.js:5,7,122`; `lessons.json` line 53; `questions.json` lines 290-291 | not recorded | UNVERIFIED | Shortcut binding. |
| 4 | F9 (shortcut, toggles Mixer) | `nav-lab.js:5,7,122`; `lessons.json` lines 53, 78; `questions.json` lines 295-296 | not recorded | UNVERIFIED | `questions.json` rationale says F9 "shows or hides the Mixer". |
| 5 | Playlist (window name) | `nav-lab.js:6,172`; `lessons.json` lines 38, 46, 53; `questions.json` (many); `classroom.mjs` line 19, 21 | Playlist documentation | UNVERIFIED | Title in research note is a page title, not a control label. |
| 6 | Channel rack / Channel Rack (window name) | `nav-lab.js:6,139`; `lessons.json` lines 38, 46, 53, 54; `classroom.mjs` line 21 | Channel Rack and Step Sequencer | UNVERIFIED | Casing differs between files (`Channel rack` in `nav-lab.js`, `Channel Rack` elsewhere). Research-note title is longer. |
| 7 | Piano roll (window name) | `nav-lab.js:6,173`; `lessons.json` lines 38, 53, 78; `questions.json` line 21-22; `classroom.mjs` lines 19, 21 | Piano roll | UNVERIFIED | Matches the research-note page title. Not confirmed against the manual. |
| 8 | Mixer (window name) | `nav-lab.js:6,151`; `lessons.json` lines 38, 53, 78; `questions.json` (many); `classroom.mjs` line 21 | Mixer functions | UNVERIFIED | Research-note title is a page title. |
| 9 | Step sequencer / step or note sequences | `lessons.json` line 38; `questions.json` rationale at line 286 | Channel Rack and Step Sequencer (page title) | UNVERIFIED | Used descriptively; not a labelled control. |
| 10 | Windows (toolbar label) | `nav-lab.js:122` | not recorded | UNVERIFIED | UI label of the app's own toolbar, not an FL name. Listed because it is in scope. |
| 11 | Pattern mode / Song mode | `nav-lab.js:131-132`; `lessons.json` lines 60-61 (section 4), 78-81; `questions.json` lines 100-119 | not recorded | UNVERIFIED | The manual's transport-mode wording was not checked. |
| 12 | Pattern (as a container of note events) | `lessons.json` glossary line 117, 46-47; `questions.json` line 56 | not recorded | UNVERIFIED | Glossary term. |
| 13 | Clip / Playlist clip / pattern clip | `lessons.json` glossary line 118; `lessons.json` line 38; `questions.json` lines 56, 511 | Playlist documentation (page) | UNVERIFIED | Glossary definition is "a placed reference... in the Playlist". Manual term not checked. |
| 14 | Playlist lane | `lessons.json` lines 46; `questions.json` lines 144, 188, 1333 | not recorded | UNVERIFIED | Research note refers to "clip lanes" in the Playlist, not "lane" as a label. |
| 15 | Mixer insert / Insert 1-4 | `nav-lab.js:17,143,155`; `lessons.json` glossary line 119, 78; `questions.json` (several) | Mixer functions (page) | UNVERIFIED | `nav-lab.js` labels inserts "Insert 1"-"Insert 4". Naming in the manual not checked. |
| 16 | Output insert (routing select) | `nav-lab.js:141,145` ("output insert") | not recorded | UNVERIFIED | Wording of the route control in the manual not checked. |
| 17 | Unrouted | `nav-lab.js:142` | not recorded | UNVERIFIED | Label of an empty route option. |
| 18 | Master (mixer strip) | `nav-lab.js:169`; `questions.json` lines 412-427 | not recorded | UNVERIFIED | |
| 19 | Mute (mixer strip button) | `nav-lab.js:163`; `lessons.json` section 4 | not recorded | UNVERIFIED | |
| 20 | Solo (mixer strip button) | `nav-lab.js:164` | not recorded | UNVERIFIED | |
| 21 | Fader / meter / peak dBFS | `nav-lab.js:157-161`; `lessons.json` section 4; `questions.json` lines 320-340 | Mixer functions (page); research note mentions "fader, effect slots and meter roles" | UNVERIFIED | Research note uses "fader" and "meter" generically. |
| 22 | Browser | `lessons.json` lines 38, 147 (`officialFigure.prompt`), 349-350 area; `questions.json` lines 31-32, 334 | Browser (page) | UNVERIFIED | Research note's page title is "Browser". Name matches the title only. |
| 23 | Ctrl+L (routing shortcut) | `lessons.json` line 54 | not recorded | UNVERIFIED | The lesson says the official shortcut table describes different behaviour in Channel Rack and Mixer contexts. That table was not read. |
| 24 | Link selected channels (menu item) | `lessons.json` line 54 | not recorded | UNVERIFIED | Menu label in the Mixer track menu. |
| 25 | Channel Rack mixer-track selector | `lessons.json` line 54 | not recorded | UNVERIFIED | Control label not checked. |
| 26 | View menu | `lessons.json` line 53 | not recorded | UNVERIFIED | |
| 27 | File export menu | `lessons.json` line 123 area (section 5) | not recorded | UNVERIFIED | |
| 28 | Song start / playhead | `questions.json` line 115; `lessons.json` section 4 | not recorded | UNVERIFIED | Playhead is a generic transport term. |
| 29 | Instrument-track (workflow) | `lessons.json` line 46 | not recorded | UNVERIFIED | Described as a workflow, not a control. |
| 30 | Fn (laptop function-key modifier) | `lessons.json` line 53 | not an FL name | UNVERIFIED | Keyboard term, not an FL control. Listed for completeness. |
| 31 | IL-WORKFLOW, IL-SHORTCUTS, IL-MIXER, IL-PIANOROLL, IL-EQ2, IL-LEVELS (source IDs) | `content/pilot/lessons.json` lines 123-128, 274, 427-429 | not applicable | UNVERIFIED | Source IDs are not defined anywhere in the repository (grep found only the references). The lesson cites sources that cannot be resolved here. |

## Counts

- Rows checked: 31 names (30 control, window, shortcut or term names, plus 1 set of source IDs).
- MATCH: 0
- DIFFERS: 0
- UNVERIFIED: 31

## Findings for the main session

1. The manual is unreachable from this session. The host `www.image-line.com` fails DNS resolution. To finish T-20, allow that host in the session's network settings and rerun the check.
2. Naming is not consistent across files. Row 2 (F6) is described three ways: "Channel Rack", "Channel Rack/Step Sequencer" and "Channel rack". Row 6 has a casing difference. Decide one canonical label before the check, so the manual comparison has one target.
3. The IL-* source IDs in `lessons.json` have no definitions in the repo. Their URLs and titles need to be recorded somewhere before the lesson's sources can be verified.
4. The research note refers to a `fl-studio-screenshots/` directory that is not in `docs/academy-research/`.
5. No code, tests, BACKLOG.md or research files were changed. Nothing was committed.
