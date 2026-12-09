#!/usr/bin/env node
// Reproducible generator for app/data/course.json.  Run: node app/data/build-course.mjs
// Inputs : docs/academy-research/curriculum.md (stage + elective graphs, evidence text),
//          curriculum.json (72 legacy lessons), labs/engine.js (lab scenarios),
//          content/{pilot,foundations}/lessons.json (glossary terms + section headings).
// Output : app/data/course.json   (no question text, options or explanations are copied).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const cur = JSON.parse(read('curriculum.json'));
const engine = require(path.join(root, 'labs/engine.js'));
const byId = Object.fromEntries(cur.map(l => [l.id, l]));

// ---------- 1. parse the research graphs ----------
const md = read('docs/academy-research/curriculum.md');
const rows = md.split('\n').filter(l => l.startsWith('|')).map(l => l.split('|').slice(1, -1).map(c => c.trim()));
const ids = s => s.split(',').map(x => x.trim()).filter(Boolean);
const coreRows = rows.filter(r => r.length === 5 && /^S\d-/.test(r[1]));
const elecRows = rows.filter(r => r.length === 4 && /^E-/.test(r[0]));

// ---------- 2. editorial text keyed by stage id ----------
const META = {
  'S1-SETUP': ['Set up and trace the signal path', 'Save a playable FL Studio project, trace every route to the output and explain MIDI versus rendered audio.'],
  'S1-GRID': ['Pulse, tempo and the grid', 'Build and render a four-bar groove with an intentional subdivision.'],
  'S1-PITCH': ['Pitch, intervals and ear', 'Find notes and intervals on the keyboard and by ear.'],
  'S1-HARM': ['Scales, triads and progressions', 'Construct, transpose and voice a minor progression (i-VII-VI-VII).'],
  'S1-LOOP': ['First eight-bar loop', 'Produce an eight-bar sketch with a motif, a variation and a supporting bassline.'],
  'S2-LAYERS': ['Layers, register and space', 'Revise a pluck/stab and its register or density while keeping room for a vocal.'],
  'S2-SHAPE': ['Shape sound: waveform, envelope, filter, LFO', 'Diagnose articulation and filter behavior with level-matched A/B changes.'],
  'S2-PATCH': ['Patch design: bass, pad, pluck, space', 'Design a sustained bass and a distinct pad/pluck with documented settings.'],
  'S2-FORM': ['Form and vocal-ready arrangement', 'Build a vocal-ready section map with a verse-to-hook contrast.'],
  'S3-ROUTE': ['Gain staging, routing and EQ', 'Fix a misassigned insert and a masking fault in a session.'],
  'S3-DYNAMICS': ['Compression, sidechain and stereo', 'Correct dynamics and stereo problems with an A/B explanation and a meter check.'],
  'S3-DELIVERY': ['Mastering and delivery', 'Deliver a labeled mix, premaster and aligned stems.'],
  'S4-EVIDENCE': ['Reference evidence and context', 'Separate verified facts from estimates in a reference analysis and document reggaeton context.'],
  'S4-COLLAB': ['Rights, credits and collaboration', 'Write a credit log, delivery notes and a revision handoff.'],
  'S4-PORTFOLIO': ['Portfolio and capstone defense', 'Submit a finished instrumental with stems, revision comparisons and a defense of choices.'],
  'E-LITERACY': ['Notation and dictation', 'Notate and dictate contrasting meters and a short melody.'],
  'E-HARMONY': ['Extended and functional harmony', 'Compare added-tone and functional/chromatic revisions of a progression.'],
  'E-WRITING': ['Counterpoint and part writing', 'Two-voice and four-part exercises plus a harmonic analysis of a loop.'],
  'E-COMPOSITION': ['Composition seminar', 'Rework contour and hypermeter and document register and texture decisions.'],
  'E-SYNTHESIS': ['Advanced synthesis', 'Compare two synthesis methods under a shared envelope or input.'],
  'E-SWITCH': ['Beat switches and tempo changes', 'Produce an intentional contrast transition.'],
  'E-ENGINEERING': ['Engineering II', 'Demonstrate an aliasing/oversampling or recording/room test with a controlled comparison.'],
};
const SEMESTERS = [
  [1, 'Semester 1: Setup, pulse, pitch and harmony'],
  [2, 'Semester 2: Layers, sound design and form'],
  [3, 'Semester 3: Mixing and delivery'],
  [4, 'Semester 4: Evidence, collaboration and portfolio'],
];

// ---------- 3. aliases (search synonyms), per lesson ----------
const ALIASES = {
  '01': ['notes', 'piano keys', 'octave', 'fundamental', 'frequency', 'hertz', 'midi note numbers', 'c5'],
  '02': ['interval', 'semitone', 'third', 'fifth', 'seventh', 'half step', 'whole step', 'distance between notes'],
  '03': ['rhythm', 'beat', 'bpm', 'tempo', 'meter', 'time signature', 'steps', 'step sequencer', 'grid', 'offbeat', 'subdivision', 'groove', 'dembow', 'hi-hat roll'],
  '04': ['midi', 'audio', 'render', 'export', 'wav', 'bounce', 'sampler', 'gate', 'one-shot'],
  '05': ['ear training', 'relative pitch', 'interval recognition', 'hearing', 'pitch direction'],
  '06': ['fl studio', 'daw', 'project', 'flp', 'channel rack', 'playlist', 'piano roll', 'mixer', 'insert', 'template', 'save project', 'browser', 'pattern', 'song mode'],
  '49': ['staff', 'clef', 'treble clef', 'bass clef', 'sheet music', 'reading music', 'notation'],
  '50': ['rhythm notation', 'tie', 'compound meter', '6/8', 'dotted notes', 'note values', 'triplet'],
  '51': ['key signature', 'circle of fifths', 'sharps', 'flats', 'relative minor'],
  '52': ['solfege', 'sight singing', 'do re mi', 'scale degrees by ear', 'singing'],
  '53': ['dictation', 'transcribe', 'transcription by ear', 'melodic dictation', 'harmonic dictation'],
  '07': ['scale', 'major scale', 'minor scale', 'natural minor', 'key', 'relative major', 'tonic', 'root note', 'c# minor'],
  '08': ['progression', 'chord loop', '1-7-6-7', 'i-vii-vi-vii', 'scale degree', 'roman numerals', 'perreo chords'],
  '09': ['triad', 'chord', 'major chord', 'minor chord', 'diminished', 'chord quality', 'chord construction'],
  '10': ['diatonic', 'roman numeral', 'chord numbers', 'chords in a key', 'piano roll chords', 'minor progression'],
  '11': ['harmonic rhythm', 'chord changes', 'chord loop', 'chord progression', 'loop', 'pacing'],
  '12': ['inversion', 'voice leading', 'chord voicing', 'smooth chords', 'common tones'],
  '13': ['seventh chords', '7th', 'ninth', 'extended chords', 'maj7', 'm7', 'jazz chords', 'dominant 7'],
  '14': ['suspension', 'sus4', 'sus2', 'added tone', 'add9', 'slash chord', 'inversion bass'],
  '15': ['harmonic function', 'cadence', 'dominant', 'tonic', 'subdominant', 'resolution', 'leading tone', 'v7'],
  '16': ['harmonic minor', 'modes', 'dorian', 'phrygian', 'borrowed chords', 'modal interchange', 'pedal point'],
  '17': ['voicing', 'register', 'spacing', 'open voicing', 'close voicing', 'chord register', 'mud', 'voice leading practical'],
  '18': ['modulation', 'key change', 'pivot chord', 'contrast section', 'relative key'],
  '54': ['counterpoint', 'two voices', 'species', 'contrary motion', 'parallel fifths'],
  '55': ['four-part writing', 'satb', 'part writing', 'chord resolution', 'doubling'],
  '56': ['secondary dominant', 'tonicization', 'chromatic chords', 'v of v'],
  '57': ['borrowed chord', 'modal mixture', 'chromatic color', 'minor iv'],
  '58': ['jazz', 'guide tones', 'ii-v-i', 'shell voicing', 'jazz voicings'],
  '59': ['harmonic analysis', 'loop analysis', 'tonal center', 'chord analysis', 'analyze a loop'],
  '19': ['motif', 'hook', 'melody', 'lead', 'riff', 'melodic idea', 'rhythmic cell', 'topline', 'melody motif'],
  '20': ['phrase', 'question and answer', 'call and response', 'sentence', 'antecedent', 'consequent', 'eight-bar'],
  '21': ['chord tones', 'non-chord tones', 'passing tone', 'neighbor tone', 'melody notes', 'wrong notes'],
  '22': ['syncopation', 'melodic rhythm', 'stabs', 'rests', 'off-beat melody', 'tresillo'],
  '23': ['arpeggio', 'chord stab', 'stab', 'articulation', 'arp', 'plucky chords'],
  '24': ['bassline', 'bass', '808', 'sub bass line', 'root notes', 'bass rhythm', 'kick and bass'],
  '25': ['countermelody', 'counter melody', 'negative space', 'space', 'answer line', 'gaps'],
  '26': ['arrangement', 'repetition', 'variation', 'loop variation', 'layers entrance', 'a b section'],
  '60': ['contour', 'sequence', 'climax', 'melodic shape', 'melodic sequence'],
  '61': ['hypermeter', 'phrase rhythm', 'pickup', 'anacrusis', 'phrase length', 'downbeat'],
  '62': ['texture', 'orchestration', 'register', 'density', 'foreground background'],
  '63': ['reggaeton history', 'dembow', 'perreo', 'style analysis', 'genre history', 'riddim', 'reggaeton'],
  '27': ['waveform', 'harmonics', 'oscillator', 'sine', 'saw', 'square', 'triangle', 'overtones', 'spectrum', 'timbre'],
  '28': ['adsr', 'envelope', 'attack', 'decay', 'sustain', 'release', 'articulation', 'note off', 'click'],
  '29': ['filter', 'cutoff', 'resonance', 'low pass', 'lowpass', 'high pass', 'filter sweep', 'q'],
  '30': ['lfo', 'modulation', 'wobble', 'vibrato', 'tremolo', 'movement', 'automation of sound'],
  '31': ['sub bass', 'reese', 'distorted bass', '808 bass', 'bass patch', 'saturation bass', 'sine bass', 'low end'],
  '32': ['pluck', 'pad', 'synth stab', 'sound design patch', 'lead sound', 'preset'],
  '33': ['sampling', 'sample', 'tuning samples', 'root note', 'one shot', 'sampler', 'pitched sample'],
  '34': ['delay', 'reverb', 'echo', 'space', 'dotted eighth', 'tail', 'send', 'wet dry', 'spatial'],
  '64': ['fm', 'frequency modulation', 'am', 'amplitude modulation', 'ring mod', 'sidebands'],
  '65': ['wavetable', 'additive', 'waveshaping', 'partials', 'serum-style'],
  '66': ['granular', 'resynthesis', 'time stretch', 'texture sample', 'atmosphere'],
  '35': ['critical listening', 'reference track', 'reference', 'a b comparison', 'listening log', 'analysis'],
  '36': ['form', 'energy map', 'song structure', 'arrangement map', 'verse', 'hook', 'drop', 'build', 'layer matrix', 'arrangement lab'],
  '37': ['beat switch', 'tempo change', 'transition', 'switch up', 'drop', 'tempo automation'],
  '38': ['vocal ready', 'vocal space', 'instrumental arrangement', 'beat for vocals', 'vocal pocket'],
  '39': ['gain staging', 'routing', 'headroom', 'mixer routing', 'bus', 'insert', 'send', 'unity gain', 'master level', 'balance', 'levels', 'clipping'],
  '40': ['eq', 'equalizer', 'equalization', 'masking', 'frequency', 'muddy', 'harsh', 'muffled', 'boost', 'cut', 'high shelf', 'parametric'],
  '41': ['compressor', 'compression', 'dynamics', 'threshold', 'ratio', 'attack time', 'release time', 'transient', 'gain reduction', 'punch', 'limiter', 'dynamic range'],
  '42': ['sidechain', 'side chain', 'ducking', 'pumping', 'kick and sub', 'kick bass', 'fruity limiter', 'duck the bass'],
  '43': ['stereo', 'phase', 'polarity', 'mono compatibility', 'mono', 'stereo width', 'widening', 'cancellation', 'comb filter', 'haas'],
  '44': ['saturation', 'clipping', 'limiting', 'limiter', 'mastering', 'loudness', 'master', 'premaster', 'distortion', 'clipper'],
  '45': ['audio fundamentals', 'sample rate', 'bit depth', 'latency', 'buffer', 'asio', 'audio interface', 'direct monitoring', 'recording', 'dropouts', 'crackle', 'wav', 'mp3'],
  '67': ['aliasing', 'oversampling', 'digital filters', 'nyquist', 'foldback'],
  '68': ['microphone', 'mic', 'recording vocals', 'room acoustics', 'room', 'reflections', 'mic placement', 'noise floor'],
  '69': ['loudness', 'lufs', 'perception', 'fletcher munson', 'ear fatigue', 'level matching', 'true peak', 'dynamics loudness'],
  '70': ['automation', 'editing', 'stems', 'export stems', 'delivery', 'bounce stems', 'alignment', 'render', 'rendering'],
  '46': ['transcription', 'source separation', 'stem separation', 'ai transcription', 'pitch detection'],
  '47': ['reference forensics', 'evidence', 'reproducibility', 'verified', 'uncertain', 'analysis ledger'],
  '71': ['rights', 'credits', 'copyright', 'licensing', 'sample clearance', 'collaboration', 'split sheet', 'royalties', 'credit log'],
  '48': ['portfolio', 'critique', 'producer identity', 'feedback', 'finish a track', 'revision'],
  '72': ['capstone', 'defense', 'final project', 'presentation', 'professional critique'],
};

// ---------- 4. objectives derived from the legacy assignment / exercise ----------
const NEG = /^(do not|don't|never|take breaks|use comfortable)/i;
const sentences = t => (t || '').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z])/).map(s => s.trim()).filter(Boolean);
const cap = s => s.replace(/[.\s]+$/, '').replace(/^./, c => c.toUpperCase());
// Lesson 06 is assessed by the Score Lab practical; its objectives mirror exactly what Score Lab scores (ids L06-O1/O2 stay stable).
const OBJECTIVE_OVERRIDES = {
  '06': [
    'Choose the correct edit scope: give the target clip its own unique pattern so the other section is unchanged',
    'Isolate the Bass routing on its own free, named mixer insert with its peak inside the stated window and the Master at 0 dB',
    'Preserve the Keys (and Pad) level and routing while you fix the Bass',
    'Verify the result in Song mode, not only in Pattern mode',
  ],
};
// Objective text rewrites keyed by stable objective id (text starting with a non-verb, or a non-observable verb form).
const OBJECTIVE_REWRITES = {
  'L02-O2': 'Play minor/major thirds, fifths, minor sevenths and octaves on each root, both simultaneously and sequentially',
  'L02-O3': 'Reach 8/10 correct in random trials before moving on',
  // T-26: rewrites of subjective or non-observable wording (source text: docs in curriculum.json assignment/exercise).
  'L05-O2': 'Repeat the missed trial types in a later session, not only the types you found easy, and log the new accuracy',
  'L07-O3': 'Play a cadence that ends on the tonic of each scale and name that tonic',
  'L11-O2': 'Ask a listener to rate which version sounds more settled on a scale you state in advance, record the rating, and explain what changed',
  'L15-O2': 'Compare the two endings and state which one ends on the tonic chord',
  'L18-O2': 'Record each cue (melody, bass or duration) that establishes the new center',
  'L45-O2': 'Export the loop at a second sample rate and compare its file size and spectrum with the original export',
  'L63-O2': 'Describe one technique with its timestamp and state how you would adapt it in your own sketch',
  'L05-O1': 'Complete five pitch-direction trials, ten interval trials and ten quality trials; keep a mistake list',
  'L18-O1': 'Test pivot vs direct transitions on a copy of an exercise, holding tempo constant, then vary tempo separately',
  'L19-O1': 'Write three four-event motifs in which the motif repeats with one variation; choose the strongest by singing it without the DAW',
  'L27-O3': 'Use sine only in 3x Osc and check F#2 against MIDI 30 / 46.25 Hz',
  'L41-O1': 'Match the level of three versions of one sound: bypass, slow attack, fast attack',
  'L44-O2': 'Prepare a clean premaster and document the changes',
  'L55-O2': 'Adapt the voiced progression into a synth arrangement',
  'L68-O2': 'Preserve the original takes',
};
// Every objective must open with one of these action verbs (checked below and in tests/course.test.js).
const ACTION_VERBS = new Set(('add adapt analyze annotate ask assign audition automate balance build change choose compare complete construct convert count create describe develop diagnose draw explain export finish flag identify isolate label locate log make mark match measure play pick preserve prepare present produce reach record render repeat report revise route save sing tap test transcribe transfer use verify voice write').split(' '));
function objectivesFor(l) {
  const out = [];
  const push = s => { s = cap(s); if (s.length > 12 && !out.some(o => o.toLowerCase() === s.toLowerCase())) out.push(s); };
  for (const s of sentences(l.assignment)) if (!NEG.test(s)) push(s);
  if (out.length < 2) for (const s of sentences(l.exercise)) if (!NEG.test(s)) push(s);
  if (out.length < 2) push('Explain the key idea of "' + l.title + '" with one example from your own project');
  const res = out.slice(0, 4).map((text, i) => ({ id: `L${l.id}-O${i + 1}`, text }));
  const base = OBJECTIVE_OVERRIDES[l.id] ? OBJECTIVE_OVERRIDES[l.id].map((text, i) => ({ id: `L${l.id}-O${i + 1}`, text })) : res;
  return base.map(o => ({ id: o.id, text: OBJECTIVE_REWRITES[o.id] || o.text }));
}

// ---------- 5. labs, glossary, headings ----------
const labsByLesson = {};
for (const [labId, sc] of Object.entries(engine.scenarios)) (labsByLesson[sc.lesson] ||= []).push(labId);
// D-2 (coordinator decision): the Score Lab 'balance' practical (docs/academy-research/labs-and-assessment.md, Balance row) is carried by lesson 41.
const EXTRA_LABS = { 41: ['balance'] };
for (const [lid, ids] of Object.entries(EXTRA_LABS)) for (const id of ids) (labsByLesson[lid] ||= []).includes(id) || labsByLesson[lid].push(id);
const glossary = {}, headings = {};
for (const dir of ['pilot', 'foundations']) {
  const f = JSON.parse(read(`content/${dir}/lessons.json`));
  for (const pl of f.lessons) for (const id of pl.legacyMappings || []) {
    Object.assign(glossary[id] ||= {}, pl.glossary || {});
    (headings[id] ||= new Set()).add(pl.title);
    for (const s of pl.sections || []) if (s.title) headings[id].add(s.title);
  }
}

// ---------- 6. assemble ----------
const stages = [];
for (const r of coreRows) {
  const id = r[1], semester = +r[0];
  stages.push({ id, title: META[id][0], semester, required: true, track: 'core',
    outcome: META[id][1], parents: /^none/i.test(r[3]) ? [] : ids(r[3]), legacyIds: ids(r[2]), performanceEvidence: r[4] });
}
for (const r of elecRows) {
  const id = r[0];
  stages.push({ id, title: META[id][0], semester: null, required: false, track: 'elective',
    outcome: META[id][1], parents: ids(r[2]), legacyIds: ids(r[1]), performanceEvidence: r[3] });
}
const stageOf = {};
for (const s of stages) for (const lid of s.legacyIds) { if (stageOf[lid]) throw new Error('duplicate placement ' + lid); stageOf[lid] = s.id; }
for (const l of cur) if (!stageOf[l.id]) throw new Error('unplaced lesson ' + l.id);
for (const s of stages) {
  s.estimatedMinutes = s.legacyIds.reduce((a, i) => a + byId[i].minutes, 0);
  s.labs = [...new Set(s.legacyIds.flatMap(i => labsByLesson[i] || []))];
  s.legacyModules = [...new Set(s.legacyIds.map(i => byId[i].module))];
}
const lessons = {};
const order = [];
for (const s of stages) s.legacyIds.forEach((id, i) => {
  const l = byId[id]; order.push(id);
  lessons[id] = { id, title: l.title, legacyModule: l.module, legacySequence: l.sequence, stageId: s.id,
    required: s.required, orderInStage: i + 1, minutes: l.minutes, objectives: objectivesFor(l),
    aliases: [...new Set((ALIASES[id] || []).map(a => a.toLowerCase()))], labs: labsByLesson[id] || [],
    glossary: glossary[id] || {}, headings: [...(headings[id] || [])] };
});
const crosswalk = {};
for (const l of cur) crosswalk[l.id] = { stageId: stageOf[l.id], track: stages.find(s => s.id === stageOf[l.id]).track };
const moduleCrosswalk = {};
for (const l of cur) (moduleCrosswalk[l.module] ||= new Set()).add(stageOf[l.id]);
for (const k of Object.keys(moduleCrosswalk)) moduleCrosswalk[k] = [...moduleCrosswalk[k]];

const course = {
  schemaVersion: 1, courseId: 'producer-academy', version: '1.0.0',
  generatedBy: 'app/data/build-course.mjs',
  source: { stageGraph: 'docs/academy-research/curriculum.md', legacy: 'curriculum.json (72 lessons, unchanged)' },
  notes: [
    'Stage ids are new and distinct from lesson ids; legacy lesson ids remain the stable identity.',
    'Elective parents may be core stages or other electives; electives never block core stages.',
    'Search aliases and objective text carry no quiz questions, options or explanations.'],
  semesters: SEMESTERS.map(([n, title]) => ({ id: 'SEM' + n, number: n, title, stageIds: stages.filter(s => s.semester === n).map(s => s.id) })),
  stages, crosswalk, moduleCrosswalk, lessonOrder: order, lessons,
  totals: { lessons: cur.length, minutes: cur.reduce((a, l) => a + l.minutes, 0),
    coreMinutes: stages.filter(s => s.required).reduce((a, s) => a + s.estimatedMinutes, 0),
    electiveMinutes: stages.filter(s => !s.required).reduce((a, s) => a + s.estimatedMinutes, 0) },
};
for (const l of Object.values(lessons)) for (const o of l.objectives) {
  const first = (o.text.match(/^[A-Za-z]+/) || [''])[0].toLowerCase();
  if (!ACTION_VERBS.has(first)) throw new Error(`objective ${o.id} does not start with an action verb: "${o.text}"`);
}
fs.writeFileSync(path.join(root, 'app/data/course.json'), JSON.stringify(course, null, 1) + '\n');
console.log(`course.json: ${stages.length} stages, ${Object.keys(lessons).length} lessons, ${course.totals.minutes} min`);

// ---------- 7. deterministic item -> objective map (app/data/item-map.json) ----------
// Items are every lesson check (curriculum.json `questions`) and exam-only item (`examQuestions`).
// Each item maps to the objective of ITS lesson with the most shared content words (ties: earlier objective);
// items with no shared word are assigned round-robin across that lesson's objectives.
// Objectives that no item maps to are listed under "lab-or-practice-only" (assessed by lab/practice, not by quiz items).
const MAP_STOP = new Set('the and with from that this your each one two three for not only into what which when where then than they them their does most more some about over under is are was were be it its of to in on at by or as an a you can how why use used using'.split(' '));
const mapToks = s => (s.toLowerCase().match(/[a-z0-9#]+/g) || []).filter(w => w.length >= 3 && !MAP_STOP.has(w));
const items = [];
for (const l of cur) {
  const objs = lessons[l.id].objectives;
  const entries = [
    ...(l.questions || []).map((q, i) => ({ kind: 'lesson-check', itemId: `L${l.id}-C${String(i + 1).padStart(2, '0')}`, text: q.q + ' ' + q.correct })),
    ...(l.examQuestions || []).map((q, i) => ({ kind: 'exam-only', itemId: `L${l.id}-X${String(i + 1).padStart(2, '0')}`, text: q.q + ' ' + q.correct })),
  ];
  let rr = 0;
  for (const e of entries) {
    const et = new Set(mapToks(e.text));
    let best = -1, bestIdx = 0;
    objs.forEach((o, k) => { const n = mapToks(o.text).filter(w => et.has(w)).length; if (n > best) { best = n; bestIdx = k; } });
    let objectiveId, method;
    if (best > 0) { objectiveId = objs[bestIdx].id; method = 'keyword'; }
    else { objectiveId = objs[rr % objs.length].id; rr++; method = 'round-robin'; }
    items.push({ itemId: e.itemId, lessonId: l.id, objectiveId, kind: e.kind, method, version: 1 });
  }
}
const objectiveItems = {};
for (const l of Object.values(lessons)) for (const o of l.objectives) objectiveItems[o.id] = [];
for (const it of items) objectiveItems[it.objectiveId].push(it.itemId);
const itemMap = {
  schemaVersion: 1, generatedBy: 'app/data/build-course.mjs', source: 'curriculum.json (root, read-only)',
  rule: 'keyword overlap with the objectives of the item lesson; no overlap -> round-robin over that lesson objectives',
  itemCount: items.length, items,
  objectiveItems,
  'lab-or-practice-only': Object.keys(objectiveItems).filter(id => objectiveItems[id].length === 0),
};
fs.writeFileSync(path.join(root, 'app/data/item-map.json'), JSON.stringify(itemMap, null, 1) + '\n');
console.log(`item-map.json: ${items.length} items, ${itemMap['lab-or-practice-only'].length} lab-or-practice-only objectives`);

// ---------- 7b. lab registry, item sidecar and unassessed report (T-02, T-07, T-16) ----------
// Lab registry: lesson 06 objectives are scored by the Score Lab (app/scorelab/scorelab.js). Objective i of lesson 06 maps to
//   the i-th Score Lab objective; tests/course.test.js checks the order and the label wording.
// LAB_UNWEIGHTED: the lesson has a lab, but that lab's weight keys do not name the objective (app/scorelab/labs/roll.js:198
//   weights chord/rhythm/bass; app/scorelab/labs/melody.js:174 weights motif/repeat/variation/range/timing). Recorded, not counted as assessed.
const ScoreLab = require(path.join(root, 'app/scorelab/scorelab.js'));
const slObjs = ScoreLab.score(ScoreLab.createState(ScoreLab.createFixture(0)), null, {}).objectives;
if (slObjs.length !== lessons['06'].objectives.length) throw new Error('Score Lab objective count differs from lesson 06');
const LAB_OBJECTIVE_MAP = lessons['06'].objectives.map((o, i) => ({ objectiveId: o.id, lab: 'nav', labObjectiveId: slObjs[i].id, labObjectiveLabel: slObjs[i].label }));
const LAB_UNWEIGHTED = [
  { objectiveId: 'L10-O2', lab: 'roll', labWeightKeys: ['chord', 'rhythm', 'bass'] },
  { objectiveId: 'L10-O3', lab: 'roll', labWeightKeys: ['chord', 'rhythm', 'bass'] },
  { objectiveId: 'L19-O2', lab: 'melody', labWeightKeys: ['motif', 'repeat', 'variation', 'range', 'timing'] },
];
const registeredLab = new Set(LAB_OBJECTIVE_MAP.map(x => x.objectiveId));
const unweightedLab = new Set(LAB_UNWEIGHTED.map(x => x.objectiveId));
for (const u of LAB_UNWEIGHTED) if (!lessons[u.objectiveId.slice(1, 3)].labs.includes(u.lab)) throw new Error('unweighted lab not in lesson ' + u.objectiveId);
// Unassessed: no item in item-map.json and no registered lab objective. Partition check below in tests/course.test.js.
const unassessed = [];
for (const l of Object.values(lessons)) for (const o of l.objectives) {
  if ((objectiveItems[o.id] || []).length || registeredLab.has(o.id) || unweightedLab.has(o.id)) continue;
  unassessed.push({ objectiveId: o.id, lessonId: l.id, text: o.text, labsInLesson: l.labs });
}
const unassessedDoc = {
  schemaVersion: 1, generatedBy: 'app/data/build-course.mjs',
  rule: 'objective with no item in item-map.json and no registered lab objective; objectives whose lesson lab does not weight them are listed separately and are not counted here',
  count: unassessed.length, unassessed,
  registeredLabObjectives: LAB_OBJECTIVE_MAP, labCoveredUnweighted: LAB_UNWEIGHTED,
};
fs.writeFileSync(path.join(root, 'app/data/unassessed-objectives.json'), JSON.stringify(unassessedDoc, null, 1) + '\n');
console.log(`unassessed-objectives.json: ${unassessed.length} unassessed objectives; ${LAB_OBJECTIVE_MAP.length} registered lab objectives; ${LAB_UNWEIGHTED.length} lab-covered but unweighted`);

// Item sidecar (T-07). Approval is never set by the build: every item stays "unreviewed" until a human reviewer records approval.
// No difficulty, misconception, rationale, remediation or stimulus is authored here, so those fields are null.
const itemMeta = {
  schemaVersion: 1, generatedBy: 'app/data/build-course.mjs', source: 'app/data/item-map.json',
  note: 'approval is "unreviewed" for every item; the build never sets approval. Nullable fields are null until sourced from a reviewed origin.',
  items: items.map(it => ({ itemId: it.itemId, lessonId: it.lessonId, objectiveId: it.objectiveId, kind: it.kind, version: it.version,
    difficulty: null, provenance: 'curriculum.json', approval: 'unreviewed', stimulusId: null, misconception: null, remediationLink: null })),
};
fs.writeFileSync(path.join(root, 'app/data/item-meta.json'), JSON.stringify(itemMeta, null, 1) + '\n');
console.log(`item-meta.json: ${itemMeta.items.length} items, all approval "unreviewed"`);

// ---------- 8. glossary + headings derived from root curriculum.json (app/data/glossary.json) ----------
// Glossary: a sentence in a lesson's explanatory fields (lecture, body, detail, worked) that defines a term with
//   "<Term> is|are|means|refers to ..." (optional leading The/A/An). The entry stores that whole sentence verbatim as
//   `definition` plus the field it came from; tests/course.test.js checks every definition occurs verbatim in that field.
//   Sentences that negate ("X is not ..."), contain digits in the term, or start with a determiner/pronoun are skipped.
// Headings: the lesson title, the demo title (if any) and each linked resource title, all verbatim from curriculum.json.
//   No text is written by hand; a lesson with fewer than three usable headings is reported, not padded.
const GLOSS_FIELDS = ['lecture', 'body', 'detail', 'worked'];
const GLOSS_RE = /^(?:(?:The|A|An) )?([A-Za-z][A-Za-z0-9#\/\-]*(?: [A-Za-z0-9#\/\-]+){0,2}) (is|are|means|refers to|measures|describes|names|counts|denotes|controls|determines) (.+)$/;
const NOT_TERM = new Set('this that these those it its there here each every both one two three four five six seven eight nine ten which what who whom when where if then also note such same their they he she we you your our not no all some many most any other next once from in on for with at by to of as after before during while below above'.split(' '));
const TERM_BAD = new Set('the of to is are was be do does did have has had can will would should may might must whether treats decide detected existing make makes use uses get gets let lets need needs keep keeps which that for in on at by with from or and'.split(' '));
const splitSentences = t => String(t || '').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z])/).map(s => s.trim()).filter(Boolean);
const glossaryOut = {}, headingsOut = {};
for (const l of cur) {
  const seen = new Set(), entries = [];
  for (const field of GLOSS_FIELDS) for (const sent of splitSentences(l[field])) {
    const m = sent.match(GLOSS_RE);
    if (!m) continue;
    const [, term, verb, rest] = m;
    if (/\d/.test(term) || NOT_TERM.has(term.split(' ')[0].toLowerCase()) || term.split(' ').some(w => TERM_BAD.has(w.toLowerCase())) || /^not\b/.test(rest) || rest.length < 12 || sent.length > 260) continue;
    const key = term.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({ term, definition: sent, source: 'curriculum.json', field });
  }
  glossaryOut[l.id] = entries;
  const hs = [];
  const addH = (heading, field) => { if (typeof heading === 'string' && heading.trim() && !hs.some(h => h.heading === heading)) hs.push({ heading: heading.trim(), source: 'curriculum.json', field }); };
  addH(l.title, 'title');
  if (l.demo && typeof l.demo.title === 'string') addH(l.demo.title, 'demo.title');
  (l.resources || []).forEach((r, i) => addH(r[0], `resources[${i}][0]`));
  headingsOut[l.id] = hs;
}
const glossaryDoc = {
  schemaVersion: 1, generatedBy: 'app/data/build-course.mjs', source: 'curriculum.json (root, read-only)',
  rule: 'glossary: defining sentence "<Term> is|are|means|refers to ..." in lecture/body/detail/worked, stored verbatim; headings: title, demo.title, resources[i][0] verbatim',
  glossary: glossaryOut, headings: headingsOut,
};
fs.writeFileSync(path.join(root, 'app/data/glossary.json'), JSON.stringify(glossaryDoc, null, 1) + '\n');
const gCount = Object.values(glossaryOut).filter(e => e.length >= 3).length, hCount = Object.values(headingsOut).filter(e => e.length >= 3).length;
console.log(`glossary.json: ${Object.values(glossaryOut).reduce((a, e) => a + e.length, 0)} terms; >=3 terms in ${gCount}/72 lessons; >=3 headings in ${hCount}/72 lessons`);
