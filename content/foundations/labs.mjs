export function bufferMilliseconds(samples, rate) {
  return samples / rate * 1000;
}

export function evaluateMotif(pitches, onsets) {
  return {
    pitches: [57, 60, 62].every((pitch, index) => pitches[index] === pitch),
    onsets: [1, 2.5, 3.5].every((onset, index) => onsets[index] === onset),
  };
}

const PRACTICE_KEY = 'producer-academy-w01-practice-v1';
function recordPass(lessonId, kind, detail) { // shared with the academy reader: progress[lessonId].practice.passed
  try {
    const raw = localStorage.getItem(PRACTICE_KEY), all = raw ? JSON.parse(raw) : {};
    if (!all || typeof all !== 'object' || Array.isArray(all)) return;
    const st = all[lessonId] || (all[lessonId] = { notes: '', practice: null, checks: [], answers: {} });
    st.practice = { at: Date.now(), kind, passed: true, ...detail };
    localStorage.setItem(PRACTICE_KEY, JSON.stringify(all));
  } catch { /* storage unavailable: result stays visible on screen only */ }
}
function wireLabs() {
  const byId = id => document.getElementById(id);
  byId('simulate').onclick = () => {
    const samples = Number(byId('buffer').value);
    const duration = bufferMilliseconds(samples, 48000);
    const explanation = duration < 4.6
      ? 'The pass misses its deadline. Try a larger buffer.'
      : samples === 256
        ? 'This is the shortest stable choice in the simulation.'
        : 'The pass meets its deadline. Try a smaller buffer to reduce nominal delay.';
    if (samples === 256) recordPass('audio-latency', 'latency-simulation', { samples });
    byId('latency-result').textContent = duration.toFixed(2) + ' ms per block. ' + explanation + ' Actual round-trip delay depends on the remaining signal path.';
  };
  const form = byId('motif-form');
  const read = prefix => [1, 2, 3].map(i => form.elements.namedItem(prefix + i).valueAsNumber);
  form.onsubmit = event => {
    event.preventDefault();
    const result = evaluateMotif(read('p'), read('t'));
    if (result.pitches && result.onsets) recordPass('motif-development', 'motif-transposition', { pitches: read('p'), onsets: read('t') });
    byId('motif-result').textContent = result.pitches && result.onsets
      ? 'Both features match. Compare the two versions and listen for the shared contour and spacings.'
      : (result.pitches ? 'Pitches match. ' : 'Subtract seven semitones from each reference pitch. ') +
        (result.onsets ? 'Onsets match.' : 'Add one beat to each reference onset.');
  };
  let audio;
  let voices = [];
  let generation = 0;
  function stop() {
    generation++;
    for (const voice of voices) {
      try { voice.stop(); } catch { /* Ended voices are already silent. */ }
    }
    voices = [];
  }
  async function play(pitches, onsets) {
    stop();
    const request = generation;
    try {
      audio ??= new AudioContext();
      await audio.resume();
      if (request !== generation) return;
      const start = audio.currentTime + .06;
      for (const [index, pitch] of pitches.entries()) {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        const time = start + onsets[index] * .625;
        oscillator.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
        gain.gain.setValueAtTime(0, time);
        gain.gain.linearRampToValueAtTime(.16, time + .015);
        gain.gain.exponentialRampToValueAtTime(.001, time + [.29, .14, .29][index]);
        oscillator.connect(gain).connect(audio.destination);
        oscillator.onended = () => {
          oscillator.disconnect();
          gain.disconnect();
          voices = voices.filter(voice => voice !== oscillator);
        };
        voices.push(oscillator);
        oscillator.start(time);
        oscillator.stop(time + [.29, .14, .29][index] + .015);
      }
      byId('audio-result').textContent = '';
    } catch {
      byId('audio-result').textContent = 'Audio is unavailable. You can complete the exercise using the written MIDI pitches and onsets.';
    }
  }
  byId('reference').onclick = () => play([64, 67, 69], [0, 1.5, 2.5]);
  byId('variant').onclick = () => {
    if (form.reportValidity()) play(read('p'), read('t'));
  };
  byId('stop').onclick = stop;
  window.addEventListener('pagehide', stop);
}
if (typeof document !== 'undefined') wireLabs();
