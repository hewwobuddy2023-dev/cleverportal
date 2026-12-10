'use strict';
// Valid-solution action lists (seed 0) for every Score Lab in course.json, shared by the browser pass-through tests.
// Each solver reproduces the route the lab's own node test uses and is checked with ScoreLabKit.score before a browser run.
const path=require('path');
const ROOT=path.join(__dirname,'../..');
const KIT=require(path.join(ROOT,'app/scorelab/labkit.js'));
const LAB=id=>require(path.join(ROOT,'app/scorelab/labs',id+'.js'));
const fxOf=(id,seed=0)=>LAB(id).createFixture(seed);
const solvers={
  roll(){const def=LAB('roll'),fx=fxOf('roll');const up=(pc,lo)=>{let p=lo;while(p%12!==pc)p++;return p;};
    // solution A (lab-roll.test.js): root-position whole-bar chords, whole-bar root bass
    const notes=[];fx.chords.forEach((c,b)=>{const base=b*16;let prev=55;c.pcs.slice().sort((x,y)=>((x-c.rootPc+12)%12)-((y-c.rootPc+12)%12)).forEach(pc=>{prev=up(pc,prev);notes.push({step:base,pitch:prev,len:16});prev++;});notes.push({step:base,pitch:up(c.rootPc,28),len:16});});
    return[{type:'set',notes}];},
  voice(){const fx=fxOf('voice');// lab-voice.test.js: every valid voicing per chord, then every pair within maxLeap
    const cands=c=>{const out=[];for(let b=fx.bass.min;b<=fx.bass.max;b++)for(let t=fx.upper.min;t<=fx.upper.max;t++)for(let a=t+1;a<=fx.upper.max;a++)for(let s=a+1;s<=fx.upper.max;s++){
      if(a-t>fx.maxGap||s-a>fx.maxGap||b>=t)continue;const v=[b,t,a,s],have=new Set(v.map(x=>x%12));
      if(!c.pcs.includes(b%12)||!v.every(x=>c.pcs.includes(x%12))||!c.pcs.every(p=>have.has(p)))continue;out.push(v);}return out;};
    const c0=cands(fx.chords[0]),c1=cands(fx.chords[1]),pairs=[];for(const x of c0)for(const y of c1)if(x.every((p,i)=>Math.abs(y[i]-p)<=fx.maxLeap))pairs.push([x,y]);
    const v=pairs[Math.floor(pairs.length/2)];
    return[{type:'voicing',slot:0,pitches:v[0]},{type:'voicing',slot:1,pitches:v[1]}];},
  melody(){const fx=fxOf('melody');const m=fx.range.min;// lab-melody.test.js solution A
    const bar=(base,offs,lens,ints)=>{const ev=[{off:offs[0],len:lens[0],pitch:base}];ints.forEach((iv,i)=>ev.push({off:offs[i+1],len:lens[i+1],pitch:ev[i].pitch+iv}));return ev;};
    const A=[bar(m+4,[0,2,4,8],[2,2,4,2],[3,-2,5]),bar(m+9,[0,2,4,8],[2,2,4,2],[3,-2,5]),bar(m+4,[0,2,4,8],[2,4,2,4],[3,-2,5])];
    return A.map((events,slot)=>({type:'slot',slot,events}));},
  synth(){const def=LAB('synth'),fx=fxOf('synth');// lab-synth.test.js route A, note length searched
    const routeA=[['note',fx.rootMidi],['wave','sine'],['level',-12],['sustain',1],['attack',1],['decay',1],['release',10]];
    const base=routeA.map(([k,v])=>({type:'set',key:k,value:v}));
    for(let nb=1.25;nb<=2.25;nb+=0.25){const acts=base.concat([{type:'set',key:'noteBeats',value:nb}]);let st=def.createState(fx);acts.forEach(a=>{st=def.edit(st,a);});
      if(KIT.score(def,st,{fixture:fx}).status==='passed')return acts;}
    throw new Error('synth solver found no solution');},
  arrangement(){const def=LAB('arrangement');const f=fxOf('arrangement');// lab-arrangement.test.js build(0, A)
    const EXPL='I kept the hook in the lead and varied its register; the breakdown thins the layers before the return.';
    const A=[{lanes:['C','P'],m:'S'},{lanes:['C','drums','bass','P'],m:'S',sep:'register'},{lanes:['C','P','drums','bass','fx'],m:'V',k:'register',sep:'register'},{lanes:['P']},
      {lanes:['C','P','drums','bass','fx'],m:'S',sep:'register'},{lanes:['C','drums','P'],m:'V',k:'density',sep:'register'},{lanes:['C','P','drums','bass','fx'],m:'S',sep:'register'},{lanes:['C','P']}];
    const P=f.carrier==='lead'?'harmony':'lead',map={C:f.carrier,P};const acts=[];
    A.forEach((row,i)=>{row.lanes.forEach(l=>acts.push({type:'toggle',section:i,lane:map[l]||l}));
      if(row.m==='S')acts.push({type:'marker',section:i,value:'statement'});
      if(row.m==='V'){acts.push({type:'marker',section:i,value:'variation'});acts.push({type:'kind',section:i,value:row.k});}
      if(row.sep)acts.push({type:'sep',section:i,value:row.sep});});
    acts.push({type:'explain',text:EXPL},{type:'listened',value:true});return acts;},
  mix(){const fx=fxOf('mix');// lab-mix.test.js solve(fx,'trim')
    const rel={};rel[fx.reference]=0;Object.keys(fx.balance).forEach(s=>rel[s]=(fx.balance[s][0]+fx.balance[s][1])/2);
    const S=Object.keys(rel).reduce((a,s)=>a+Math.pow(10,rel[s]/20),0);const mid=(fx.peakRange[0]+fx.peakRange[1])/2,K=mid-20*Math.log10(S);
    const acts=[{type:'route',stem:fx.isolate,insert:fx.free[0]}];fx.stems.forEach(s=>{const trim=K+rel[s]-fx.src[s];acts.push({type:'trim',stem:s,value:Math.round(trim*2)/2});});return acts;},
  eq(){const fx=fxOf('eq');// lab-eq.test.js: one bell on the fault frequency, gain swept, then trim swept
    const bell=(i,f,g,q)=>[{type:'band-type',band:i,value:'bell'},{type:'band-freq',band:i,value:f},{type:'band-gain',band:i,value:g},{type:'band-q',band:i,value:q}];
    for(let g=0;g>=-18;g-=0.5){const acts=bell(0,fx.f0,g,3);const def=LAB('eq');let st=def.createState(fx);acts.forEach(a=>{st=def.edit(st,a);});
      if(KIT.score(def,st,{fixture:fx}).objectives.find(o=>o.id==='ratio').points!==40)continue;
      for(let tr=0;tr<=12;tr+=0.5){const s2=def.edit(st,{type:'trim',value:tr});if(KIT.score(def,s2,{fixture:fx}).objectives.find(o=>o.id==='peak').points===20)return acts.concat([{type:'trim',value:tr}]);}}
    throw new Error('eq solver found no solution');},
  dynamics(){const def=LAB('dynamics');const fx=fxOf('dynamics');// lab-dynamics.test.js: threshold, ratio grid; makeup best for the pair
    const set=(thr,ratio,attack,release,makeup)=>[{type:'threshold',value:thr},{type:'ratio',value:ratio},{type:'attack',value:attack},{type:'release',value:release},{type:'makeup',value:makeup}];
    for(const thr of [-18,-20,-24,-30])for(const ratio of [1.6,1.8,2,2.2,2.4])for(let mk=-12;mk<=12;mk+=0.5){const acts=set(thr,ratio,10,100,mk);let st=def.createState(fx);acts.forEach(a=>{st=def.edit(st,a);});
      if(KIT.score(def,st,{fixture:fx}).status==='passed')return acts;}
    throw new Error('dynamics solver found no solution');},
  balance(){const def=LAB('balance');const fx=fxOf('balance');// lab-balance.test.js route A: trims only, master 0 dB
    const rel={};rel[fx.reference]=0;Object.keys(fx.balance).forEach(s=>rel[s]=(fx.balance[s][0]+fx.balance[s][1])/2);
    const S=Object.keys(rel).reduce((a,s)=>a+Math.pow(10,rel[s]/20),0);const mid=(fx.peakRange[0]+fx.peakRange[1])/2,K=mid-0-20*Math.log10(S);
    const acts=[{type:'master',value:0}];fx.stems.forEach(s=>acts.push({type:'trim',stem:s,value:Math.round((K+rel[s]-fx.src[s])*2)/2}));
    acts.push({type:'graph',value:'Peak check'});return acts;},
  sidechain(){// lab-sidechain.test.js route A (kick-keyed, shallow dip)
    return[['key','kick'],['bypass',false],['depth',4],['attack',2],['hold',0],['release',300],['bass',-10],['kick',-8]].map(([k,v])=>({type:'set',key:k,value:v}));},
  phase(){const def=LAB('phase');const fx=fxOf('phase');// lab-phase.test.js: first passing (pad spread, lead spread) on the grid
    for(const p of [0.5,0.6,0.7,0.75,0.8,0.9,1.0])for(const l of [0,0.5]){const acts=[{type:'spread',stem:'pad',value:p},{type:'spread',stem:'lead',value:l},{type:'spread',stem:'bass',value:0}];
      let st=def.createState(fx);acts.forEach(a=>{st=def.edit(st,a);});if(KIT.score(def,st,{fixture:fx}).status==='passed')return acts;}
    throw new Error('phase solver found no solution');},
};

module.exports={solvers,fxOf,LAB};
