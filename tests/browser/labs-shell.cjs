'use strict';
// Score Lab in the canonical shell: lesson 10 (roll, S1-HARM) and lesson 40 (eq, S3-ROUTE).
// For each lesson: the prerequisites (ancestor stages' lessons and exams, earlier lessons in the stage) are seeded through
// AcademyState with the evidence the shell writes, then the lesson is opened, the Try stage must mount the lab from the
// ScoreLabKit registry (not the legacy lab link), and Score Lab must produce a per-objective feedback table.
// Run: (python3 -m http.server 8124 --bind 127.0.0.1 &) ; node tests/browser/labs-shell.cjs
// NODE_PATH=$(npm root -g) if playwright is installed globally.
const assert=require('node:assert/strict');const fs=require('fs');const path=require('path');const {chromium}=require('playwright');
const cur=require('../../curriculum.json'),C=require('../../app/data/course.json');
const LV=require('../../app/academy/lesson-view.js'),EX=require('../../app/academy/exam.js');
const U=(process.env.BASE||'http://localhost:8124')+'/app/academy/index.html';
const by=Object.fromEntries(cur.map(l=>[l.id,l]));
const stageOf=id=>C.stages.find(s=>s.id===C.lessons[id].stageId);
function ancestors(stageId){const out=new Set();const walk=s=>(C.stages.find(x=>x.id===s).parents||[]).forEach(p=>{if(!out.has(p)){out.add(p);walk(p);}});walk(stageId);return[...out];}
// Evidence a learner produces for a fully mastered lesson (same shapes the shell's check, practice, reflection and lab handlers write).
function masterySpecs(id){const L=by[id],sig=LV.bankSig(L),labs=[...(C.lessons[id].labs||[]),...(id==='06'?['sl-nav']:[])];
  const out=[{ev:{lessonId:id,objectiveId:id+':check',attemptId:'seed-quiz-'+id,method:'quiz',signature:sig,sigKey:'lesson:'+id,rubricVersion:'quiz-v1',itemVersion:sig,outcome:{pass:true,score:L.questions.length,total:L.questions.length}}},
    {ev:{lessonId:id,objectiveId:id+':practice',attemptId:'seed-practice-'+id,method:'practice',outcome:{pass:true,selfReported:true}}},
    {note:{target:id,text:'Seeded reflection for the browser test, long enough to count.'}}];
  labs.forEach(lb=>out.push({ev:{lessonId:id,objectiveId:'lab:'+lb,attemptId:'seed-lab-'+lb,method:'lab',signature:'seed',sigKey:'lab:'+lb,rubricVersion:'seed',outcome:{pass:true,status:'passed',total:100}}}));
  return out;}
// Stage exam passed for the current bank (exam evidence signature = ExamView.bankSignature, as the shell checks it).
function examSpec(stageId){const st=C.stages.find(s=>s.id===stageId),sig=EX.bankSignature(st,cur);
  return{ev:{objectiveId:'exam:'+stageId,attemptId:'seed-exam-'+stageId,method:'exam',signature:sig,sigKey:'exam:'+stageId,rubricVersion:'exam-v1',itemVersion:sig,outcome:{pass:true,score:1,total:1,percent:100,coverage:{}}}};}
function prereqSpecs(lessonId){const sid=C.lessons[lessonId].stageId,anc=ancestors(sid),ids=[];
  anc.forEach(s=>C.stages.find(x=>x.id===s).legacyIds.forEach(i=>ids.push(i)));
  const own=stageOf(lessonId).legacyIds;ids.push(...own.slice(0,own.indexOf(lessonId)));
  return[...ids.flatMap(masterySpecs),...anc.map(examSpec)];}
async function seed(p,specs){const r=await p.evaluate(specs=>{const items=specs.map(s=>s.note?AcademyState.makeNote(s.note.target,s.note.text):AcademyState.makeEvidence(s.ev));return AcademyState.appendItems(localStorage,items,AcademyShell.opts());},specs);
  assert.ok(r&&r.ok!==false,'seed committed: '+JSON.stringify(r));}
// Console 404s for lab files that are not shipped are expected (the shell tolerates them); anything else is a failure.
const absentLabs=['roll','voice','melody','synth','arrangement','mix','eq','dynamics','sidechain','phase'].filter(f=>!fs.existsSync(path.join(__dirname,'../../app/scorelab/labs',f+'.js'))).map(f=>'/app/scorelab/labs/'+f+'.js');
const expectedMiss=u=>u.endsWith('/favicon.ico')||absentLabs.some(a=>u.endsWith(a));

(async()=>{const b=await chromium.launch();try{
 const p=await (await b.newContext({viewport:{width:1280,height:900}})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 p.on('console',m=>{if(m.type()==='error'&&!expectedMiss(m.location().url||''))errs.push(m.text());});
 await p.goto(U);await p.waitForSelector('#outline .item',{state:'attached'});
 const registered=await p.evaluate(()=>window.ScoreLabKit?ScoreLabKit.list().map(d=>d.id):[]);
 assert.ok(registered.includes('roll')&&registered.includes('eq'),'roll and eq defs registered by the loader: '+registered.join(','));
 for(const [lessonId,labId] of [['10','roll'],['40','eq']]){
   await seed(p,prereqSpecs(lessonId));
   await p.goto(U+'#/lesson/'+lessonId);await p.reload();await p.waitForSelector('.stages');
   assert.equal(await p.locator('.callout b:text-is("Locked.")').count(),0,'lesson '+lessonId+' is open (not locked)');
   await p.click('.stages >> text=Try');
   await p.waitForSelector('#practical-box-0 [id^="sl-title-"]');
   assert.match(await p.textContent('#practical-box-0 [id^="sl-title-"]'),/Score Lab/,'lab title mounted');
   assert.equal(await p.locator('#practical-box-0 [id^="sl-controls-"]').count(),1,'lab controls mounted');
   assert.equal(await p.locator('a[href*="labs/index.html?id='+labId+'"]').count(),0,'inline lab replaces the legacy link');
   await p.click('#practical-box-0 [id^="sl-score-"]');
   await p.waitForSelector('#practical-box-0 [id^="sl-table-"] tbody tr');
   const rows=await p.locator('#practical-box-0 [id^="sl-table-"] tbody tr').count();assert.ok(rows>=2,'feedback table has per-objective rows');
   assert.match(await p.textContent('#practical-box-0 [id^="sl-results-"]'),/Result: /,'result heading shown');
   console.log('ok - lesson '+lessonId+' ('+labId+'): lab mounted, Score produced a feedback table with '+rows+' objective rows');
 }
 assert.deepEqual(errs,[]);console.log('labs shell browser test passed');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
