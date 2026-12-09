'use strict';
// Shell wiring 2 (canonical shell, app/academy/index.html):
//   1. #/review: a failed knowledge check is listed; Home shows the due hint; "Mark revisited" appends a 'review' record that never clears the miss.
//   2. Stage exam status: a real stage exam pass (item-map grading, exam-v2) shows on the exam page, the stage page and the outline row.
//   3. Ear check: lesson 05 (listed in content/earcheck/index.json) shows the panel; with no AudioContext it shows the fallback label and
//      its answers are ear-fallback, never ear competence. Lesson 06 (not listed) has no panel.
// Needs playwright + static server on :8124 from repo root (python3 -m http.server 8124 --bind 127.0.0.1).
// NODE_PATH=$(npm root -g) if playwright is installed globally.
const assert=require('node:assert/strict');const fs=require('fs');const path=require('path');const {chromium}=require('playwright');
const cur=require('../../curriculum.json'),C=require('../../app/data/course.json');
const LV=require('../../app/academy/lesson-view.js'),EX=require('../../app/academy/exam.js');
const BASE=process.env.BASE||'http://localhost:8124',U=BASE+'/app/academy/index.html';
const DAY=86400000;
const by=Object.fromEntries(cur.map(l=>[l.id,l]));
const stageOf=id=>C.stages.find(s=>s.id===id);
const examSig=sid=>EX.bankSignature(stageOf(sid),by);
const rx=t=>new RegExp('^\\s*'+t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*$');
// Same mastery evidence the shell writes for a fully mastered lesson (quiz at the current bank, practice, note, required labs).
function masterySpecs(id){const L=by[id],sig=LV.bankSig(L),labs=[...(C.lessons[id].labs||[]),...(id==='06'?['sl-nav']:[])];
  const out=[{ev:{lessonId:id,objectiveId:id+':check',attemptId:'seed-quiz-'+id,method:'quiz',signature:sig,sigKey:'lesson:'+id,rubricVersion:'quiz-v1',itemVersion:sig,outcome:{pass:true,score:L.questions.length,total:L.questions.length}}},
    {ev:{lessonId:id,objectiveId:id+':practice',attemptId:'seed-practice-'+id,method:'practice',outcome:{pass:true,selfReported:true}}},
    {note:{target:id,text:'Seeded reflection for the browser test, long enough to count.'}}];
  labs.forEach(lb=>out.push({ev:{lessonId:id,objectiveId:'lab:'+lb,attemptId:'seed-lab-'+lb,method:'lab',signature:'seed',sigKey:'lab:'+lb,rubricVersion:'seed',outcome:{pass:true,status:'passed',total:100}}}));
  return out;}
// A stage exam pass as the exam page writes it (outcome shape from exam.js submit()).
function examPassSpec(sid){const n=stageOf(sid).legacyIds.reduce((a,id)=>a+by[id].questions.length+(by[id].examQuestions||[]).length,0);
  return{ev:{lessonId:null,objectiveId:'exam:'+sid,attemptId:'seed-exam-'+sid,method:'exam',signature:examSig(sid),sigKey:'exam:'+sid,rubricVersion:'exam-v1',itemVersion:examSig(sid),
    outcome:{pass:true,score:n,total:n,percent:100,coverage:{},objectiveMode:'lesson',unmetObjectives:[],demonstrated:[]}}};}
async function seed(p,specs){const r=await p.evaluate(specs=>{const items=specs.map(s=>s.note?AcademyState.makeNote(s.note.target,s.note.text):AcademyState.makeEvidence(s.ev));return AcademyState.appendItems(localStorage,items,AcademyShell.opts());},specs);
  assert.ok(r&&r.ok!==false,'seed committed: '+JSON.stringify(r));}
const evidence=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('producer-academy-canonical-v1')).evidence);
// Console 404s for lab files that are not shipped are expected (the shell tolerates them); anything else is a failure.
const absentLabs=['roll','voice','melody','synth','arrangement','mix','eq','dynamics','sidechain','phase'].filter(f=>!fs.existsSync(path.join(__dirname,'../../app/scorelab/labs',f+'.js'))).map(f=>'/app/scorelab/labs/'+f+'.js');
const expectedMiss=u=>u.endsWith('/favicon.ico')||absentLabs.some(a=>u.endsWith(a));

(async()=>{const b=await chromium.launch();const errs=[];
 const page=async(init)=>{const ctx=await b.newContext({viewport:{width:1100,height:900}});if(init)await ctx.addInitScript(init);const p=await ctx.newPage();
   p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!expectedMiss(m.location().url||''))errs.push(m.text());});return p;};
 try{
 // ---- 1. Review route ----
 {const p=await page();await p.goto(U);await p.waitForSelector('#outline .item',{state:'attached'});
  const sig06=LV.bankSig(by['06']),n06=by['06'].questions.length;
  await seed(p,[{ev:{lessonId:'06',objectiveId:'06:check',attemptId:'seed-fail-06',method:'quiz',signature:sig06,sigKey:'lesson:06',rubricVersion:'quiz-v1',itemVersion:sig06,at:Date.now()-3*DAY,
    outcome:{pass:false,score:0,total:n06,results:by['06'].questions.map(()=>false)}}}]);
  await p.reload();await p.waitForSelector('#outline .item',{state:'attached'});
  assert.match(await p.textContent('main'),/1 review due/,'Home shows the due hint');
  assert.ok(await p.locator('a[href="#/review"]').count()>=2,'Review nav link and home link');
  await p.click('header nav a[href="#/review"]');await p.waitForSelector('#rv-h');
  const title06=by['06'].title;
  assert.match(await p.textContent('#rv-box'),/Knowledge check: /,'miss listed');
  assert.match(await p.textContent('#rv-box'),new RegExp(title06.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')),'listed under lesson 06 title');
  assert.match(await p.textContent('#rv-box'),/Due now/,'miss is due');
  await p.click('[data-open="06"]');await p.waitForSelector('.stages');assert.equal(await p.evaluate(()=>location.hash),'#/lesson/06','open lesson navigates');
  await p.goto(U+'#/review');await p.waitForSelector('[data-revisit="06:check"]');
  await p.click('[data-revisit="06:check"]');await p.waitForSelector('#rq-sum');
  assert.match(await p.textContent('#rv-box'),/Marked revisited\./,'revisit message');
  assert.match(await p.textContent('#rv-box'),/Revisited 1 time/,'revisit counted');
  const rv=(await evidence(p)).filter(e=>e.method==='review');
  assert.equal(rv.length,1,'one review record appended');
  assert.equal(rv[0].objectiveId,'review:06:check');assert.equal(rv[0].outcome.revisited,true);
  assert.match(await p.textContent('#rv-box'),/to review/,'miss stays in the queue after revisit (a revisit never clears it)');
  console.log('ok - review: failed check listed, due hint on Home, open lesson, mark revisited appends a review record and the miss stays');
  await p.context().close();}

 // ---- 2. Exam status after a real pass ----
 {const p=await page();await p.goto(U);await p.waitForSelector('#outline .item',{state:'attached'});
  await seed(p,['06','04','45'].flatMap(masterySpecs));
  await p.goto(U+'#/exam/S1-SETUP');await p.reload();await p.waitForSelector('#ex-go');
  assert.match(await p.textContent('#ex-status'),/Stage exam not taken yet/,'returning learner sees status before the exam');
  const bank=stageOf('S1-SETUP').legacyIds.flatMap(id=>[...by[id].questions,...(by[id].examQuestions||[])].map(q=>({...q,lesson:id})));
  const byQ=Object.fromEntries(bank.map(q=>[q.q,q]));
  await p.click('#ex-go');
  for(let i=0;i<bank.length;i++){const q=(await p.textContent('fieldset legend')).trim();const Q=byQ[q];assert.ok(Q,'known question: '+q);
    await p.locator('label',{hasText:rx(Q.correct)}).first().locator('input').check();
    if(i<bank.length-1)await p.click('#ex-next');}
  await p.click('#ex-review');await p.click('#ex-sub');await p.click('#ex-yes');await p.waitForSelector('#ex-retake');
  assert.match(await p.textContent('h1'),/Stage exam passed/);
  const exEv=(await evidence(p)).filter(e=>e.method==='exam'&&e.objectiveId==='exam:S1-SETUP');
  assert.equal(exEv.length,1);assert.equal(exEv[0].outcome.pass,true);
  assert.equal(exEv[0].outcome.objectiveMode,'item','item map loaded: objective-level grading');
  await p.evaluate(()=>{location.hash='#/stage/S1-SETUP';});await p.waitForSelector('#stg-exam');
  assert.match(await p.textContent('#stg-exam'),/Stage exam passed \(100%\)/,'stage page shows the persisted pass');
  assert.match(await p.textContent('[data-tog="S1-SETUP"]'),/exam passed/,'outline stage row shows the pass');
  await p.reload();await p.waitForSelector('#stg-exam');
  assert.match(await p.textContent('#stg-exam'),/Stage exam passed/,'pass persists after reload');
  console.log('ok - exam status: real pass (objectiveMode item) shown on the stage page, outline row and after reload');
  await p.context().close();}

 // ---- 3. Ear check panel on lesson 05, no audio ----
 {const noAudio=()=>{Object.defineProperty(window,'AudioContext',{value:undefined,configurable:true});Object.defineProperty(window,'webkitAudioContext',{value:undefined,configurable:true});};
  const p=await page(noAudio);await p.goto(U);await p.waitForSelector('#outline .item',{state:'attached'});
  const specs=['01','02','03','04','06','45'].flatMap(masterySpecs);
  specs.push(examPassSpec('S1-SETUP'),examPassSpec('S1-GRID'));
  await seed(p,specs);
  await p.goto(U+'#/lesson/05');await p.reload();await p.waitForSelector('.stages');
  assert.equal(await p.textContent('h1'),by['05'].title,'lesson 05 open after its prerequisites');
  const panel=p.locator('section[aria-label="Optional ear check"]');
  await panel.waitFor();
  assert.match(await panel.textContent(),/Ear check/,'panel heading');
  assert.match(await panel.textContent(),/Audio is unavailable/,'fallback label shown without audio');
  assert.match(await panel.textContent(),/not ear evidence/,'fallback states it is not ear evidence');
  // Text-transcript answers are ear-fallback: never competence, never pass.
  await p.goto(U+'#/lesson/06');await p.waitForSelector('.stages');
  assert.equal(await p.locator('section[aria-label="Optional ear check"]').count(),0,'lesson 06 is not listed: no panel');
  const fb=(await evidence(p)).filter(e=>e.method==='ear'||e.method==='ear-fallback');
  assert.ok(fb.every(e=>e.method==='ear-fallback'&&e.outcome.pass===false&&e.outcome.competence===false),'no ear competence without audio');
  console.log('ok - ear check: lesson 05 shows the panel with the fallback label when audio is unavailable; lesson 06 has none');
  await p.context().close();}

 assert.deepEqual(errs,[],'no page or console errors: '+errs.join(' | '));
 console.log('shell wire2 browser test passed');
 }finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
