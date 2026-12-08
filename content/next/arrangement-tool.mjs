const BEAT = 60 / 96;
const ROOTS = [57,55,53,55];
const PHRASE = [[0,69],[1.5,72],[2.5,74]];
const end = bar => bar === 'full' ? 3.25 : bar === 'short' ? 1.25 : 0;

export function gradeArrangement(bars) {
  if (!Array.isArray(bars) || bars.length !== 4) return [];
  return [
    {label:'Present the complete hook at the opening.', ok:bars[0] === 'full'},
    {label:'Leave bars 2 and 3 beat 3 onward clear for the vocal.', ok:bars.slice(1,3).every(bar => end(bar) <= 2)},
    {label:'Bring back the complete hook in bar 4.', ok:bars[3] === 'full'},
    {label:'Retain a shortened hook in one of the two middle bars.', ok:bars.slice(1,3).includes('short')}
  ];
}

export function mountArrangement(parent) {
  const section = document.createElement('section');
  section.innerHTML = `<h3>Make space for a vocal pickup</h3>
<p>Keep the bass and harmony moving in every bar. Present the full hook in bars 1 and 4. A guide voice enters on beat 3 of bars 2 and 3. Keep a short lead answer in at least one middle bar and leave the pickup clear in both.</p>
<div data-bars></div><p><button type="button" data-play>Play arrangement</button>
<button type="button" data-stop>Stop arrangement</button>
<button type="button" data-check>Check arrangement</button></p>
<p data-status role="status"></p>`;
  const controls = Array.from({length:4}, (_, index) => {
    const label = document.createElement('label');
    label.style.display = 'block';
    label.textContent = 'Bar ' + (index + 1) + ' lead ';
    const input = document.createElement('select');
    input.add(new Option('Full hook','full'));
    input.add(new Option('Short answer','short'));
    input.add(new Option('Rest','rest'));
    input.style.minHeight = '44px';
    label.append(input);
    section.querySelector('[data-bars]').append(label);
    return input;
  });
  parent.append(section);
  const state = () => controls.map(control => control.value);
  const status = section.querySelector('[data-status]');
  controls.forEach(input => input.onchange = () => {
    status.textContent = 'Arrangement changed. Play or check the current version.';
  });
  section.querySelector('[data-check]').onclick = () => {
    status.textContent = gradeArrangement(state()).map(check => (check.ok ? 'Pass: ' : 'Revise: ') + check.label).join(' ');
  };

  let context, voices = new Set(), generation = 0;
  function stop() {
    generation++;
    for (const voice of voices) voice.stop();
    voices.clear();
  }
  function note(midi, start, length, volume, type) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    oscillator.type = type;
    gain.gain.setValueAtTime(0,start);
    gain.gain.linearRampToValueAtTime(volume,start + .025);
    gain.gain.linearRampToValueAtTime(0,start + length);
    oscillator.connect(gain).connect(context.destination);
    voices.add(oscillator);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
      voices.delete(oscillator);
    };
    oscillator.start(start);
    oscillator.stop(start + length);
  }
  section.querySelector('[data-stop]').onclick = stop;
  section.querySelector('[data-play]').onclick = async () => {
    stop();
    const token = generation;
    try {
      context ||= new AudioContext();
      await context.resume();
      if (token !== generation || !section.isConnected) return;
      const start = context.currentTime + .04;
      state().forEach((bar,index) => {
        const at = start + 4 * BEAT * index;
        const root = ROOTS[index];
        note(root - 24, at, 3.8 * BEAT, .08, 'triangle');
        for (const interval of [0,index === 0 ? 3 : 4,7]) note(root + interval,at,3.8 * BEAT,.024,'sine');
        if (index === 1 || index === 2) note(76,at + 2 * BEAT,1.75 * BEAT,.08,'sine');
        const phrase = bar === 'full' ? PHRASE : bar === 'short' ? PHRASE.slice(0,1) : [];
        for (const [beat,pitch] of phrase) note(pitch,at + beat * BEAT,.75 * BEAT,.05,'triangle');
      });
      status.textContent = 'Playing four bars. The higher sustained guide tone represents the vocal pickup.';
    } catch {
      status.textContent = 'Playback unavailable. Check the arrangement using the timing constraints.';
    }
  };
  const cleanup = new MutationObserver(() => {
    if (section.isConnected) return;
    cleanup.disconnect();
    stop();
    context?.close().catch(() => {});
  });
  cleanup.observe(document.body,{childList:true,subtree:true});
}
