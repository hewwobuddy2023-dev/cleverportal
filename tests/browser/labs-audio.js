#!/usr/bin/env node
'use strict';
// Browser audio smoke (needs playwright + a static server on :8123 — `python3 -m http.server 8123`).
// Taps the real AudioContext destination feed and measures peak; verifies UI->audio path, not isolated DSP.
const {chromium}=require('playwright');
const base=process.env.BASE||'http://localhost:8123/labs/index.html?id=';
// Labs that start with no notes/layers are silent BY DESIGN; phase starts with inverted right channel, so a mono tap cancels to 0 (the fault being taught).
const expectSignal={eq:1,mix:1,synth:1,dynamics:1,sidechain:1,melody:1}, expectSilent={roll:1,voice:1,arrangement:1,phase:1};
(async()=>{const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});let fail=0;
for(const id of [...Object.keys(expectSignal),...Object.keys(expectSilent)]){const p=await b.newPage();
await p.addInitScript(()=>{const c=AudioNode.prototype.connect;window.__an=null;AudioNode.prototype.connect=function(d,...r){if(d instanceof AudioDestinationNode&&!window.__an){const a=this.context.createAnalyser();a.fftSize=2048;c.call(this,a);window.__an=a;}return c.call(this,d,...r);};});
await p.goto(base+id);await p.click('#play');await p.waitForTimeout(800);
const peak=await p.evaluate(async()=>{const a=window.__an;if(!a)return -1;let m=0;for(let k=0;k<50;k++){const d=new Float32Array(a.fftSize);a.getFloatTimeDomainData(d);for(const v of d)m=Math.max(m,Math.abs(v));await new Promise(r=>setTimeout(r,60));}return m;});
// FIX (false positive): peak=-1 means the analyser tap never attached (no audio graph) and must FAIL for every lab, including by-design-silent ones.
const good=peak>=0&&(expectSignal[id]?peak>0.001&&peak<=1:peak<=0.001);if(!good)fail++;
console.log((good?'  ok  ':'FAIL  ')+id+' peak='+peak.toFixed(4));await p.close();}
// Positive control: fixing the polarity fault through the UI must make the same mono tap audible (proves the tap + the fix path, not just silence).
{const p=await b.newPage();await p.addInitScript(()=>{const c=AudioNode.prototype.connect;window.__an=null;AudioNode.prototype.connect=function(d,...r){if(d instanceof AudioDestinationNode&&!window.__an){const a=this.context.createAnalyser();a.fftSize=2048;c.call(this,a);window.__an=a;}return c.call(this,d,...r);};});
 await p.goto(base+'phase');await p.click('[data-toggle="rightInvert"]');await p.click('#play');await p.waitForTimeout(800);
 const peak=await p.evaluate(async()=>{const a=window.__an;if(!a)return -1;let m=0;for(let k=0;k<50;k++){const d=new Float32Array(a.fftSize);a.getFloatTimeDomainData(d);for(const v of d)m=Math.max(m,Math.abs(v));await new Promise(r=>setTimeout(r,60));}return m;});
 const good=peak>0.001;if(!good)fail++;console.log((good?'  ok  ':'FAIL  ')+'phase after UI polarity fix is audible peak='+peak.toFixed(4));await p.close();}
await b.close();process.exit(fail?1:0);})();
