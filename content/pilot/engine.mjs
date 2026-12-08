// Original educational fixtures. Pure scoring is independent of monitor volume.
export const KEYS={cs:{label:'C# natural minor',root:61,scale:[61,63,64,66,68,69,71],roots:[61,59,57,59],chords:[[61,64,68],[59,63,66],[57,61,64],[59,63,66]]},d:{label:'D natural minor',root:62,scale:[62,64,65,67,69,70,72],roots:[62,60,58,60],chords:[[62,65,69],[60,64,67],[58,62,65],[60,64,67]]},e:{label:'E natural minor',root:64,scale:[64,66,67,69,71,72,74],roots:[64,62,60,62],chords:[[64,67,71],[62,66,69],[60,64,67],[62,66,69]]}};
export const FIXTURE={frequencies:[220,440,880,1760,3520,7040],amplitudes:[.08,.13,.055,.04,.03,.02],sampleRate:44100,duration:2};
export const fl=m=>['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][((m%12)+12)%12]+(Math.floor(m/12));
const pc=n=>((n%12)+12)%12;
export function gradeChords(bars,key='d'){
 const spec=KEYS[key];if(!spec||!Array.isArray(bars)||bars.length!==4)return {passed:false,checks:[{ok:false,text:'Exactly four bars in a supported key are required.'}]};
 const checks=bars.flatMap((b,i)=>{
 const ns=b.notes,valid=Array.isArray(ns)&&ns.length===3&&ns.every(n=>Number.isInteger(n)&&n>=36&&n<=96);const set=valid?[...new Set(ns.map(pc))].sort((a,b)=>a-b):[];
 return [{ok:valid&&JSON.stringify(set)===JSON.stringify(spec.chords[i].map(pc).sort((a,b)=>a-b)),text:`Bar ${i+1}: three intended chord pitch classes (any octave distribution).`},{ok:Number.isInteger(b.bass)&&b.bass>=24&&b.bass<=48&&pc(b.bass)===pc(spec.roots[i])&&valid&&b.bass<Math.min(...ns),text:`Bar ${i+1}: independent lower root-following bass.`},{ok:b.onset===i*4&&b.duration===4,text:`Bar ${i+1}: four-beat chord starts on the requested bar.`}];});return {passed:checks.every(c=>c.ok),checks};
}
export function gradeEQ(metrics){
 if(!metrics||!['targetRatio','upperRelativeDb','peak','bodyRelativeDb'].every(k=>Number.isFinite(metrics[k])))return {passed:false,checks:[{ok:false,text:'Render the current settings before evaluating.'}]};
 const checks=[{ok:metrics.targetRatio>=.50&&metrics.targetRatio<=1.10,text:'440/220 Hz amplitude ratio between 0.50 and 1.10 (fixture baseline 1.625).'}, {ok:metrics.upperRelativeDb>=-1.5&&metrics.upperRelativeDb<=4,text:'3520/220 Hz balance preserved within -1.5 to +4 dB of baseline.'},{ok:metrics.bodyRelativeDb>=-3&&metrics.bodyRelativeDb<=1,text:'220/1760 Hz body preserved within -3 to +1 dB of baseline.'},{ok:metrics.peak>.01&&metrics.peak<.85,text:'Audible measurable signal with peak below 0.85 full-scale.'}];return {passed:checks.every(c=>c.ok),checks};
}
export function scoreItem(item,response){
 if(item.type==='numeric'){if(response===''||response==null)return false;const n=Number(response);return Number.isFinite(n)&&Math.abs(n-item.answer.value)<=item.answer.tolerance;}
 if(!Array.isArray(response)||new Set(response).size!==response.length)return false;
 return JSON.stringify([...response].sort())===JSON.stringify([...item.answer].sort());
}
export function shuffle(array,seed){let n=seed>>>0;const random=()=>{n=(Math.imul(1664525,n)+1013904223)>>>0;return n/4294967296};const a=[...array];for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a;}
export function spectrum(samples,sampleRate,frequencies){const start=Math.floor(samples.length/4),N=Math.floor(samples.length/2);return frequencies.map(f=>{let re=0,im=0;for(let i=0;i<N;i++){const phase=2*Math.PI*f*i/sampleRate;re+=samples[start+i]*Math.cos(phase);im-=samples[start+i]*Math.sin(phase)}return 2*Math.hypot(re,im)/N;});}
export function analyzeEQ(buffer){const a=spectrum(buffer.getChannelData(0),buffer.sampleRate,FIXTURE.frequencies);let sum=0,peak=0;for(const x of buffer.getChannelData(0)){sum+=x*x;peak=Math.max(peak,Math.abs(x));}const db=(ratio)=>20*Math.log10(Math.max(1e-12,ratio));return {amplitudes:a,rms:Math.sqrt(sum/buffer.length),peak,targetRatio:a[1]/a[0],upperRelativeDb:db((a[4]/a[0])/(FIXTURE.amplitudes[4]/FIXTURE.amplitudes[0])),bodyRelativeDb:db((a[0]/a[3])/(FIXTURE.amplitudes[0]/FIXTURE.amplitudes[3]))};}
export async function renderEQ(settings){
 const Context=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;if(!Context)throw Error('This browser does not support offline audio rendering. Use the text exercise.');
 const c=new Context(1,FIXTURE.sampleRate*FIXTURE.duration,FIXTURE.sampleRate),buffer=c.createBuffer(1,c.length,c.sampleRate),data=buffer.getChannelData(0);
 for(let i=0;i<data.length;i++){const t=i/c.sampleRate,env=Math.min(1,t/.02,(FIXTURE.duration-t)/.02);data[i]=env*FIXTURE.frequencies.reduce((s,f,j)=>s+FIXTURE.amplitudes[j]*Math.cos(2*Math.PI*f*t),0);}
 const src=c.createBufferSource();src.buffer=buffer;const filter=c.createBiquadFilter();filter.type=settings.type||'peaking';filter.frequency.value=Math.max(40,Math.min(10000,Number(settings.frequency)||440));filter.Q.value=Math.max(.2,Math.min(10,Number(settings.q)||1));filter.gain.value=Math.max(-15,Math.min(12,Number(settings.gain)||0));src.connect(filter);filter.connect(c.destination);src.start();return c.startRendering();
}
