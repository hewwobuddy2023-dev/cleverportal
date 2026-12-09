'use strict';
// T-11: UI pass-through for every lab lesson in course.json: roll (10), voice (17), melody (19), synth (31), arrangement (36),
// mix (39), eq (40), dynamics (41), balance (41), sidechain (42), phase (43).
// For each lab, in a fresh browser context at 1280x800:
//   1. prerequisites are seeded through AcademyState (same evidence shapes as labs-all.cjs); the lesson is opened.
//   2. a valid solution (seed 0) is computed in node from the lab's own model (the same routes the lab tests use) and checked with
//      ScoreLabKit.score before any browser step, so a failure here means the solver or the lab model is wrong, not the shell.
//   3. the action list is replayed into the lab's draft through the ScoreLabKit session API (ScoreLabKit.load / edit / save).
//      Nothing else is written by the test: the draft is then resumed by the mounted lab on navigation.
//   4. the real UI drives the rest: Score Lab button, then the Submit receipt button (enabled only for a passing, current score).
//   5. the lesson shows the lab as "Passed" and the canonical store holds evidence with objectiveId 'lab:<id>', method 'lab', pass true.
//   6. reload: the lab resumes and still shows "Passed" (the receipt is not lost).
// Lesson 41 mounts two labs on one page; each run is scoped to its own practical box (#practical-box-<index>).
// Run: (python3 -m http.server 8124 --bind 127.0.0.1 &) ; NODE_PATH=$(npm root -g) BASE=http://127.0.0.1:8124 node tests/browser/shell-passthrough.cjs
const assert=require('node:assert/strict');const path=require('path');const {chromium}=require('playwright');
const ROOT=path.join(__dirname,'../..');
const cur=require(path.join(ROOT,'curriculum.json')),C=require(path.join(ROOT,'app/data/course.json'));
const LV=require(path.join(ROOT,'app/academy/lesson-view.js')),EX=require(path.join(ROOT,'app/academy/exam.js'));
const BASE=process.env.BASE||'http://localhost:8124';const U=BASE+'/app/academy/index.html';
const by=Object.fromEntries(cur.map(l=>[l.id,l]));
const stageOf=id=>C.stages.find(s=>s.id===C.lessons[id].stageId);
function ancestors(stageId){const out=new Set();const walk=s=>(C.stages.find(x=>x.id===s).parents||[]).forEach(p=>{if(!out.has(p)){out.add(p);walk(p);}});walk(stageId);return[...out];}
function masterySpecs(id){const L=by[id],sig=LV.bankSig(L),labs=[...(C.lessons[id].labs||[]),...(id==='06'?['sl-nav']:[])];
  const out=[{ev:{lessonId:id,objectiveId:id+':check',attemptId:'seed-quiz-'+id,method:'quiz',signature:sig,sigKey:'lesson:'+id,rubricVersion:'quiz-v1',itemVersion:sig,outcome:{pass:true,score:L.questions.length,total:L.questions.length}}},
    {ev:{lessonId:id,objectiveId:id+':practice',attemptId:'seed-practice-'+id,method:'practice',outcome:{pass:true,selfReported:true}}},
    {note:{target:id,text:'Seeded reflection for the browser test, long enough to count.'}}];
  labs.forEach(lb=>out.push({ev:{lessonId:id,objectiveId:'lab:'+lb,attemptId:'seed-lab-'+lb,method:'lab',signature:'seed',sigKey:'lab:'+lb,rubricVersion:'seed',outcome:{pass:true,status:'passed',total:100}}}));
  return out;}
function examSpec(stageId){const st=C.stages.find(s=>s.id===stageId),sig=EX.bankSignature(st,cur);
  return{ev:{objectiveId:'exam:'+stageId,attemptId:'seed-exam-'+stageId,method:'exam',signature:sig,sigKey:'exam:'+stageId,rubricVersion:'exam-v1',itemVersion:sig,outcome:{pass:true,score:1,total:1,percent:100,coverage:{}}}};}
function prereqSpecs(lessonId){const sid=C.lessons[lessonId].stageId,anc=ancestors(sid),ids=[];
  anc.forEach(s=>C.stages.find(x=>x.id===s).legacyIds.forEach(i=>ids.push(i)));
  const own=stageOf(lessonId).legacyIds;ids.push(...own.slice(0,own.indexOf(lessonId)));
  return[...ids.flatMap(masterySpecs),...anc.map(examSpec)];}
async function seed(p,specs){const r=await p.evaluate(specs=>{const items=specs.map(s=>s.note?AcademyState.makeNote(s.note.target,s.note.text):AcademyState.makeEvidence(s.ev));return AcademyState.appendItems(localStorage,items,AcademyShell.opts());},specs);
  assert.ok(r&&r.ok!==false,'seed committed: '+JSON.stringify(r));}

const {solvers,fxOf,LAB}=require('./lab-solutions.cjs');
const KIT=require(path.join(ROOT,'app/scorelab/labkit.js'));
// lab id -> lesson (course.json). Lesson 41 carries dynamics and balance; each lab is its own run.
const LABS=[['10','roll'],['17','voice'],['19','melody'],['31','synth'],['36','arrangement'],['39','mix'],['40','eq'],['41','dynamics'],['41','balance'],['42','sidechain'],['43','phase']];

(async()=>{const b=await chromium.launch();const results=[];let failed=0;
 try{
  for(const [lessonId,labId] of LABS){
    const idx=C.lessons[lessonId].labs.indexOf(labId);const BOX='#practical-box-'+idx;
    const tag='lesson '+lessonId+' ('+labId+')';let step='solver';
    const ctx=await b.newContext({viewport:{width:1280,height:800}});const p=await ctx.newPage();const errs=[];
    p.on('pageerror',e=>errs.push('pageerror: '+e.message));
    p.on('console',m=>{if(m.type()==='error'&&!(m.location().url||'').endsWith('/favicon.ico'))errs.push('console: '+m.text());});
    try{
      // 2. the solution is valid in node before any browser step
      const acts=solvers[labId]();const def=LAB(labId),fx=fxOf(labId);
      const r0=KIT.score(def,acts.reduce((s,a)=>def.edit(s,a),def.createState(fx)),{fixture:fx});
      assert.equal(r0.status,'passed','node solver for '+labId+' does not pass: total '+r0.total+' '+JSON.stringify(r0.objectives.map(o=>[o.id,o.points,o.max])));
      step='prerequisites seeded';await p.goto(U);await p.waitForSelector('#outline .item',{state:'attached'});await seed(p,prereqSpecs(lessonId));
      // 3. replay the valid solution into the lab's draft through the session API
      step='solution replayed into draft';
      const rep=await p.evaluate(([id,acts])=>{const d=ScoreLabKit.get(id);const ld=ScoreLabKit.load(d,localStorage);const sess=ld.session;acts.forEach(a=>ScoreLabKit.edit(d,sess,a));const sv=ScoreLabKit.save(d,sess,localStorage);return{ok:sv.ok,rev:sess.state.revision,outcome:ld.outcome};},[labId,acts]);
      assert.ok(rep.ok,'draft saved');assert.equal(rep.outcome,'fresh');assert.ok(rep.rev>0,'revision advanced by replay: '+rep.rev);
      // 4. the real UI from here
      step='lesson opened, lab resumed';
      await p.goto(U+'#/lesson/'+lessonId);await p.reload();await p.waitForSelector('.stages');
      assert.equal(await p.locator('.callout b:text-is("Locked.")').count(),0,'lesson '+lessonId+' is open');
      await p.click('.stages >> text=Try');await p.waitForSelector(BOX+' [id^="sl-title-"]');
      await p.waitForFunction(b=>/Resumed your last draft/.test((document.querySelector(b+' [id^="sl-notice-"]')||{}).textContent||''),BOX,{timeout:5000});
      step='Score Lab pressed';await p.click(BOX+' [id^="sl-score-"]');
      await p.waitForFunction(b=>/Result: [\d.]+\/100, passed/.test((document.querySelector(b+' [id^="sl-results-"]')||{}).textContent||''),BOX,{timeout:5000});
      step='Submit receipt pressed';await p.waitForFunction(b=>!(document.querySelector(b+' [id^="sl-submit-"]')||{disabled:true}).disabled,BOX,{timeout:5000});
      await p.click(BOX+' [id^="sl-submit-"]');
      step='lesson shows lab Passed';
      await p.waitForFunction(id=>/Passed/.test((document.querySelector('[data-lab-state="'+id+'"]')||{}).textContent||''),labId,{timeout:5000});
      assert.match(await p.textContent('[data-lab-state="'+labId+'"]'),/Passed ✓/);
      step='canonical evidence lab:'+labId+' exists';
      const ev=await p.evaluate(([id,lesson])=>{const s=AcademyState.loadCanonical(localStorage).state;return s.evidence.filter(e=>e.objectiveId==='lab:'+id&&e.method==='lab'&&e.outcome&&e.outcome.pass===true).map(e=>({lessonId:e.lessonId,pass:e.outcome.pass,score:e.outcome.score,status:e.outcome.status,lessonOk:e.lessonId===lesson}));},[labId,lessonId]);
      assert.ok(ev.length>=1,'canonical evidence lab:'+labId+' with pass=true');
      assert.ok(ev.some(e=>e.lessonOk),'evidence is filed under lesson '+lessonId+': '+JSON.stringify(ev));
      // 6. reload: the pass survives
      step='reload keeps Passed';
      await p.reload();await p.goto(U+'#/lesson/'+lessonId);await p.reload();await p.waitForSelector('.stages');await p.click('.stages >> text=Try');await p.waitForSelector('[data-lab-state="'+labId+'"]');
      assert.match(await p.textContent('[data-lab-state="'+labId+'"]'),/Passed ✓/,'Passed after reload');
      assert.deepEqual(errs,[],'page/console errors');
      results.push({tag,ok:true,evidence:ev.length,score:ev[0].score});
      console.log('ok - '+tag+': Score Lab passed (score '+ev[0].score+'), receipt saved, canonical lab:'+labId+' x'+ev.length+', Passed after reload');
    }catch(e){failed++;results.push({tag,ok:false});const shown=await p.textContent(BOX+' [id^="sl-results-"]').catch(()=>'(no results panel)');
      console.log('FAIL - '+tag+' | '+step+' | '+String(e&&e.message||e).split('\n')[0]+' | results panel: '+String(shown).replace(/\s+/g,' ').slice(0,300)+(errs.length?' | '+errs.slice(0,2).join('; '):''));}
    finally{await ctx.close();}
  }
 }finally{await b.close();}
 console.log('\nsummary: '+(results.length-failed)+'/'+LABS.length+' lab pass-through runs passed');
 if(failed){console.log('shell-passthrough FAILED');process.exit(1);}
 console.log('shell-passthrough browser test passed');
})().catch(e=>{console.error(e);process.exit(1);});
