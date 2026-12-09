# Score Lab kit contract (shared by all lab agents)

Every required practical is a **lab definition**: a UMD file `app/scorelab/labs/<id>.js` that registers itself with
`ScoreLabKit.register(def)` when `ScoreLabKit` exists (`root.ScoreLabKit`), and always exports `def` via `module.exports` in Node.
The kit (`app/scorelab/labkit.js`, UMD) provides sessions, drafts (key `producer-academy-scorelab-v2:<id>`), resume/reset,
stale-after-edit, revise/transfer retry, attempt history, schema-3 receipts and the generic mount UI. A def supplies only the model.

```
def = {
  id: 'roll',                        // legacy lab id (roll,voice,melody,synth,arrangement,mix,eq,dynamics,sidechain,phase)
  lessonId: '10',                    // canonical lesson that requires it (see app/data/course.json lessons[x].labs)
  title: 'Score Lab: ...',
  rubricVersion: 'roll-rubric-3.0',
  passMark: 80,
  weights: { objId: points, ... },   // sums to 100
  labels:  { objId: 'Plain-language objective' },
  evaluation: 'deterministic model of ... (not rendered audio, not human feedback)',   // shown to learner
  task(fixture) -> string,           // plain-language task text for this fixture
  createFixture(seed) -> fixture,    // seed 0 canonical; seed>0 equivalent transfer task (different tempo/key/routing/symptom); must set fixture.sig = id+':'+seed+':'+hash, fixture.hash
  createState(fixture) -> state,     // pure JSON-serializable; state.revision:number (kit increments via def.touch or def.edit)
  edit(state, action) -> state       // pure-ish mutator for every control; MUST bump state.revision; throws on invalid input
  score(state, opts) -> { objectives:[{id,points,max,observed,expected,feedbackCode,feedback}], criticalFailures:[{code,feedback}] , status? }
       // pure, never mutates state, never starts audio. Return status:'unscorable' with reason if the model cannot evaluate (never zero).
       // total/passed computed by kit: passed = total>=passMark && no critical failures && every objective >= 80% of its weight (A8-R2 H1-H3, M1: a single weak objective must not pass).
  controls(el, state, ctx)           // DOM: render the lab's interactive controls into el; call ctx.dispatch(action) for every change (kit re-renders). Labelled, keyboard operable, no fixed widths >100%.
}
```
Rules for lab agents: plain-language feedback that says direction not just "wrong" (partial-credit example in labs-and-assessment.md);
at least TWO distinct valid solutions and plausible negative cases per objective (tests must prove both); tolerances stated in fixture;
no network, no audio autoplay (an optional preview may exist only behind an explicit button); do not touch app/academy/*, scorelab.js, labkit.js.
Tests: `tests/lab-<id>.test.js` (Node, assert, prints "N passed, 0 failed"), exercising createFixture/createState/edit/score only.
