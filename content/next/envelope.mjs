export const noteSeconds = (beats, bpm) => beats * 60 / bpm;
export function diagnoseEnvelope(sustain, release) {
  return [
    {label:'Keep the sustained level at or above 60% of peak.', ok:sustain >= .6},
    {label:'Finish the release before the 312.5 ms gap ends.', ok:release <= .3125}
  ];
}
export function mountEnvelope(parent) {
  const section = document.createElement('section');
  section.innerHTML = `<h3>Listen to note length and release separately</h3>
<p>At 92 BPM, compare the same pitch with a short and long gate. Then keep the gate fixed and change only its release.</p>
<p><label>Gate <select><option value=".5">Half beat</option><option value="2">Two beats</option></select></label>
<label>Sustain <select aria-label="Sustain"><option value=".15">15% of peak</option><option value=".65">65% of peak</option><option value="1">100% of peak</option></select></label>
<label>Release <select><option value=".04">40 ms</option><option value=".45">450 ms</option></select></label></p>
<p>Repair a sub that drops while the note is held and overlaps the next note. Keep at least 60% sustain and release before a 312.5 ms gap ends.</p>
<button type="button" data-check>Check envelope</button> <button type="button" data-play>Play bass note</button> <button type="button" data-stop>Stop</button>
<p role="status"></p>`;
  parent.append(section);
  const [gate, sustain, release] = section.querySelectorAll('select');
  const status = section.querySelector('[role=status]');
  let context, voice, generation = 0;
  function stop() {
    generation++;
    if (voice) {
      voice.stop();
      voice = null;
    }
  }
  section.querySelector('[data-stop]').onclick = stop;
  section.querySelector('[data-check]').onclick = () => {
    status.textContent = diagnoseEnvelope(Number(sustain.value), Number(release.value))
      .map(check => (check.ok ? 'Pass: ' : 'Revise: ') + check.label).join(' ');
  };
  section.querySelector('[data-play]').onclick = async () => {
    stop();
    const token = generation;
    const duration = noteSeconds(Number(gate.value), 92);
    const tail = Number(release.value);
    const sustainedGain = .12 * Number(sustain.value);
    status.textContent = `Note-off at ${(1000 * duration).toFixed(0)} ms. The envelope then fades for ${(1000 * tail).toFixed(0)} ms.`;
    try {
      context ||= new AudioContext();
      await context.resume();
      if (token !== generation || !section.isConnected) return;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const time = context.currentTime;
      oscillator.type = 'triangle';
      oscillator.frequency.value = 55;
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(.12, time + .012);
      gain.gain.linearRampToValueAtTime(sustainedGain, time + .11);
      gain.gain.setValueAtTime(sustainedGain, time + duration);
      gain.gain.linearRampToValueAtTime(0, time + duration + tail);
      oscillator.connect(gain).connect(context.destination);
      voice = oscillator;
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
        if (voice === oscillator) voice = null;
      };
      oscillator.start(time);
      oscillator.stop(time + duration + tail);
    } catch {
      status.textContent += ' Audio unavailable. The timing values provide the comparison.';
    }
  };
  const cleanup = new MutationObserver(() => {
    if (section.isConnected) return;
    cleanup.disconnect();
    stop();
    context?.close().catch(() => {});
  });
  cleanup.observe(document.body, {childList:true, subtree:true});
}
