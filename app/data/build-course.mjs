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
    'Isolate the Bass routing on its own mixer insert at a level inside the stated window',
    'Preserve the Keys (and Pad) level and routing while you fix the Bass',
    'Verify the result in Song mode, not only in Pattern mode',
  ],
};
function objectivesFor(l) {
  const out = [];
  const push = s => { s = cap(s); if (s.length > 12 && !out.some(o => o.toLowerCase() === s.toLowerCase())) out.push(s); };
  for (const s of sentences(l.assignment)) if (!NEG.test(s)) push(s);
  if (out.length < 2) for (const s of sentences(l.exercise)) if (!NEG.test(s)) push(s);
  if (out.length < 2) push('Explain the key idea of "' + l.title + '" with one example from your own project');
  const res = out.slice(0, 4).map((text, i) => ({ id: `L${l.id}-O${i + 1}`, text }));
  return OBJECTIVE_OVERRIDES[l.id] ? OBJECTIVE_OVERRIDES[l.id].map((text, i) => ({ id: `L${l.id}-O${i + 1}`, text })) : res;
}

// ---------- 5. labs, glossary, headings ----------
const labsByLesson = {};
for (const [labId, sc] of Object.entries(engine.scenarios)) (labsByLesson[sc.lesson] ||= []).push(labId);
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
fs.writeFileSync(path.join(root, 'app/data/course.json'), JSON.stringify(course, null, 1) + '\n');
console.log(`course.json: ${stages.length} stages, ${Object.keys(lessons).length} lessons, ${course.totals.minutes} min`);
