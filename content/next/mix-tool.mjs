const RATE = 24000;
const db = amplitude => 20 * Math.log10(Math.max(amplitude, 1e-9));
const linear = gain => 10 ** (gain / 20);

export function renderMix(bassDb, leadDb) {
  const samples = new Float32Array(RATE * 2);
  const bassGain = .45 * linear(bassDb);
  const leadGain = .65 * linear(leadDb);
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / RATE;
    const fade = Math.min(1,t / .012,(2 - t) / .025);
    samples[i] = fade * (bassGain * Math.cos(2 * Math.PI * 55 * t) + leadGain * Math.cos(2 * Math.PI * 440 * t));
    peak = Math.max(peak,Math.abs(samples[i]));
  }
  return {samples,peakDb:db(peak),relativeDb:db(leadGain / bassGain)};
}
export function gradeMix(metrics) {
  return [
    {label:'Leave at least 3 dB of sample-peak headroom.',ok:metrics.peakDb <= -3},
    {label:'Keep the lead 1–4 dB above the bass on this fixture.',ok:metrics.relativeDb >= 1 && metrics.relativeDb <= 4},
    {label:'Avoid an unnecessarily quiet print. Aim above −12 dBFS peak.',ok:metrics.peakDb >= -12}
  ];
}

export function mountMix(parent) {
  const section = document.createElement('section');
  section.innerHTML = `<h3>Balance two sources before adding EQ</h3>
<p>This original two-tone fixture starts with an overloaded sum. Keep the lead 1–4 dB above the bass and the peak between −12 and −3 dBFS. Separate the mix adjustment from your speaker volume.</p>
<label>Bass insert trim (dB) <input type="number" min="-24" max="6" value="0" data-bass></label><br>
<label>Lead insert trim (dB) <input type="number" min="-24" max="6" value="0" data-lead></label>
<p><button type="button" data-check>Measure mix</button> <button type="button" data-play>Play mix quietly</button> <button type="button" data-stop>Stop mix</button></p><p role="status"></p>`;
  parent.append(section);
  const status = section.querySelector('[role=status]');
  const inputs = [...section.querySelectorAll('input')];
  let audio, source, generation = 0;
  function stop() {
    generation++;
    if (source) {
      source.stop();
      source = null;
    }
  }
  function read() {
    if (!inputs.every(input => input.value !== '' && input.checkValidity())) {
      status.textContent = 'Enter insert trim values from −24 to +6 dB.';
      return null;
    }
    return renderMix(...inputs.map(input => input.valueAsNumber));
  }
  section.querySelector('[data-check]').onclick = () => {
    const result = read();
    if (!result) return;
    const summary = gradeMix(result).map(check => (check.ok ? 'Pass: ' : 'Revise: ') + check.label).join(' ');
    status.textContent = `Peak ${result.peakDb.toFixed(1)} dBFS. Lead relative to bass: ${result.relativeDb.toFixed(1)} dB. ${summary}`;
  };
  section.querySelector('[data-stop]').onclick = stop;
  section.querySelector('[data-play]').onclick = async () => {
    stop();
    const result = read();
    if (!result) return;
    const token = generation;
    try {
      audio ||= new AudioContext();
      await audio.resume();
      if (token !== generation || !section.isConnected) return;
      const voice = audio.createBufferSource();
      const monitor = audio.createGain();
      const buffer = audio.createBuffer(1,result.samples.length,RATE);
      // The listening copy clips at full scale like an overloaded fixed-point export.
      buffer.copyToChannel(result.samples.map(sample => Math.max(-1,Math.min(1,sample))),0);
      monitor.gain.value = .17;
      voice.buffer = buffer;
      voice.connect(monitor).connect(audio.destination);
      source = voice;
      voice.onended = () => {
        voice.disconnect();
        monitor.disconnect();
        if (source === voice) source = null;
      };
      voice.start();
      status.textContent = 'Playing at reduced monitor level. Measurements use the mix before monitor attenuation.';
    } catch {
      status.textContent = 'Playback unavailable. You can still measure the mix.';
    }
  };
  const cleanup = new MutationObserver(() => {
    if (section.isConnected) return;
    cleanup.disconnect();
    stop();
    audio?.close().catch(() => {});
  });
  cleanup.observe(document.body,{childList:true,subtree:true});
}
