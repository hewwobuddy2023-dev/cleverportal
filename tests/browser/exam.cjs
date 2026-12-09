'use strict';
// Stage exam browser test on the canonical shell (app/academy/index.html#/exam/S1-SETUP).
// Precondition: every S1-SETUP lesson is mastered. It is seeded through AcademyState with the same evidence the shell writes.
// Flow: fail (lesson 06 wrong) -> retake locked -> re-pass lesson 06 check -> retake with new order -> pass -> resume after reload
//       -> tampered draft archived, not resumed -> expired draft auto-submits on reload.
// Needs playwright + static server on :8124 from repo root (python3 -m http.server 8124 --bind 127.0.0.1).
// NODE_PATH=$(npm root -g) if playwright is installed globally.
const assert=require('node:assert/strict');const fs=require('fs');const path=require('path');const {chromium}=require('playwright');
const cur=require('../../curriculum.json'),C=require('../../app/data/course.json');
const LV=require('../../app/academy/lesson-view.js'),EX=require('../../app/academy/exam.js');
const BASE=process.env.BASE||'http://localhost:8124',U=BASE+'/app/academy/index.html';
const stage=C.stages.find(s=>s.id==='S1-SETUP'),by=Object.fromEntries(cur.map(l=>[l.id,l]));
const bank=stage.legacyIds.flatMap(id=>[...by[id].questions,...(by[id].examQuestions||[])].map(q=>({...q,lesson:id})));
const byQ=Object.fromEntries(bank.map(q=>[q.q,q]));
const rx=t=>new RegExp('^\\s*'+t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*$');
// Evidence a learner produces for a fully mastered lesson (quiz at the current bank, practice, reflection note, required labs).
function masterySpecs(id){const L=by[id],sig=LV.bankSig(L),labs=[...(C.lessons[id].labs||[]),...(id==='06'?['sl-nav']:[])];
  const out=[{ev:{lessonId:id,objectiveId:id+':check',attemptId:'seed-quiz-'+id,method:'quiz',signature:sig,sigKey:'lesson:'+id,rubricVersion:'quiz-v1',itemVersion:sig,outcome:{pass:true,score:L.questions.length,total:L.questions.length}}},
    {ev:{lessonId:id,objectiveId:id+':practice',attemptId:'seed-practice-'+id,method:'practice',outcome:{pass:true,selfReported:true}}},
    {note:{target:id,text:'Seeded reflection for the browser test, long enough to count.'}}];
  labs.forEach(lb=>out.push({ev:{lessonId:id,objectiveId:'lab:'+lb,attemptId:'seed-lab-'+lb,method:'lab',signature:'seed',sigKey:'lab:'+lb,rubricVersion:'seed',outcome:{pass:true,status:'passed',total:100}}}));
  return out;}
async function seed(p,specs){const r=await p.evaluate(specs=>{const items=specs.map(s=>s.note?AcademyState.makeNote(s.note.target,s.note.text):AcademyState.makeEvidence(s.ev));return AcademyState.appendItems(localStorage,items,AcademyShell.opts());},specs);
  assert.ok(r&&r.ok!==false,'seed committed: '+JSON.stringify(r));}
// Console 404s for lab files that are not shipped are expected (the shell tolerates them); anything else is a failure.
const absentLabs=['roll','voice','melody','synth','arrangement','mix','eq','dynamics','sidechain','phase'].filter(f=>!fs.existsSync(path.join(__dirname,'../../app/scorelab/labs',f+'.js'))).map(f=>'/app/scorelab/labs/'+f+'.js');
const expectedMiss=u=>u.endsWith('/favicon.ico')||absentLabs.some(a=>u.endsWith(a));

// T-18: the clock is controlled with page.clock (Playwright >= 1.45). The attempt is 12 minutes (minutesFor(10 items)).
// Checks: the 5-minute and 1-minute announcements fire once each at their marks; a resume with less than 5 minutes left does not
// announce 5; expiry auto-submits exactly at the deadline (not one second earlier).
async function clockScenario(b){const ctx=await b.newContext({viewport:{width:1100,height:900}});const p=await ctx.newPage();const errs=[];
 p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!expectedMiss(m.location().url||''))errs.push(m.text());});
 const T0=Date.parse('2026-12-09T09:00:00Z');await p.clock.install({time:T0});
 await p.goto(U);await p.waitForSelector('#outline .item',{state:'attached'});
 await seed(p,['06','04','45'].flatMap(masterySpecs));
 await p.goto(U+'#/exam/S1-SETUP');await p.reload();await p.waitForSelector('#ex-go');
 await p.clock.pauseAt(T0+3600000);
 const recorder=()=>p.evaluate(()=>{window.__live=[];let prev='';   // records each transition of #ex-live from empty to a message
   new MutationObserver(()=>{const t=document.getElementById('ex-live');const cur=t?t.textContent:'';if(cur&&cur!==prev)window.__live.push(cur);prev=cur;}).observe(document.body,{childList:true,characterData:true,subtree:true});});
 await recorder();
 const S=await p.evaluate(()=>Date.now());await p.click('#ex-go');
 const D=await p.evaluate(()=>Object.values(JSON.parse(localStorage.getItem('producer-academy-exam-draft-v1')).drafts)[0].deadline);
 assert.equal(D-S,12*60000,'deadline is 12 minutes after start');
 const live=()=>p.evaluate(()=>window.__live.slice());
 // Answer every question correctly (no lock, so a retake stays available), then let the clock run out.
 for(let i=0;i<10;i++){const q=(await p.textContent('fieldset legend')).trim();const Q=byQ[q];assert(Q,'known question');
   await p.locator('label',{hasText:rx(Q.correct)}).first().locator('input').check();if(i<9)await p.click('#ex-next');}
 // 1. advance to the 5-minute mark
 await p.clock.runFor(D-5*60000-(await p.evaluate(()=>Date.now())));
 assert.deepEqual(await live(),['5 minutes remaining.'],'5-minute announcement');
 assert.match(await p.textContent('#ex-clock'),/Time left: 5:00/);
 // 2. advance to the 1-minute mark
 await p.clock.runFor(4*60000);assert.deepEqual(await live(),['5 minutes remaining.','1 minute remaining.'],'1-minute announcement');
 // 3. one second before the deadline the exam is still open
 await p.clock.runFor(59000);assert.match(await p.textContent('h1'),/Question 10 of 10/,'still open before deadline');
 await p.clock.runFor(1000);await p.waitForSelector('#ex-retake');
 assert.match(await p.textContent('main'),/time ran out/,'expiry auto-submit at the deadline');
 assert.match(await p.textContent('h1'),/passed/);
 assert.deepEqual(await live(),['5 minutes remaining.','1 minute remaining.'],'no extra announcements');
 const subs=await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('producer-academy-exam-draft-v1'));return{drafts:Object.keys(s.drafts).length,archived:s.archive.filter(a=>a.archiveReason==='submitted').length};});
 assert.deepEqual(subs,{drafts:0,archived:1},'draft dropped, one submitted attempt archived');
 // 4. second attempt, reload with 4:30 left: resume does not announce 5 minutes, and still announces 1 minute
 await p.click('#ex-retake');await p.click('#ex-go');const S2=await p.evaluate(()=>Date.now());const D2=S2+12*60000;
 await p.clock.runFor(7*60000+30000);
 await p.reload();await p.waitForSelector('#ex-go');await recorder();
 await p.click('#ex-go');await p.clock.runFor(3000);
 assert.deepEqual(await live(),[],'resume below 5 minutes does not announce 5');
 assert.match(await p.textContent('#ex-clock'),/Time left: 4:2\d/,'clock continues after resume');
 await p.clock.runFor((D2-60000)-(await p.evaluate(()=>Date.now())));
 assert.deepEqual(await live(),['1 minute remaining.'],'1-minute announcement after resume');
 await p.clock.runFor(60000);await p.waitForSelector('#ex-retake');assert.match(await p.textContent('main'),/time ran out/,'second expiry');
 assert.deepEqual(errs,[],'no page errors in clock scenario');
 await ctx.close();}

(async()=>{const b=await chromium.launch();try{
 await clockScenario(b);
 const p=await (await b.newContext({viewport:{width:1100,height:900}})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 p.on('console',m=>{if(m.type()==='error'&&!expectedMiss(m.location().url||''))errs.push(m.text());});
 await p.goto(U);await p.waitForSelector('#outline .item',{state:'attached'});
 await seed(p,['06','04','45'].flatMap(masterySpecs));
 await p.goto(U+'#/exam/S1-SETUP');await p.reload();await p.waitForSelector('#ex-go');
 assert.match(await p.textContent('main'),/85% overall/);assert.match(await p.textContent('main'),/keeps running/);
 const n=bank.length;
 // answer every question; wrongFn(q) decides whether to answer wrongly. Returns order of questions seen.
 async function run(wrongFn){const order=[];for(let i=0;i<n;i++){const q=(await p.textContent('fieldset legend')).trim();order.push(q);const Q=byQ[q];assert(Q,'known question');
   assert.equal(await p.locator('.fb').count(),0,'no feedback during exam');
   const want=wrongFn(Q)?Q.options.find(o=>o!==Q.correct):Q.correct;await p.locator('label',{hasText:rx(want)}).first().locator('input').check();
   assert.equal(await p.locator('h1').textContent(),'Question '+(i+1)+' of '+n,'option click does not advance/submit');
   if(i<n-1)await p.click('#ex-next');}return order;}
 const submit=async()=>{await p.click('#ex-review');await p.click('#ex-sub');await p.click('#ex-yes');await p.waitForSelector('#ex-retake');};
 // Attempt 1: fail one whole lesson (still high overall)
 await p.click('#ex-go');const dead=stage.legacyIds[0];const order1=await run(q=>q.lesson===dead);
 await p.click('#ex-review');assert.match(await p.textContent('main'),/Review before you submit/);await p.click('#ex-sub');assert.match(await p.textContent('main'),/Submit now/);await p.click('#ex-no');await p.click('#ex-sub');await p.click('#ex-yes');await p.waitForSelector('h1:has-text("Not passed")');
 assert.match(await p.textContent('h1'),/Not passed/);assert.match(await p.textContent('main'),/Re-pass these lessons/);assert.match(await p.textContent('main'),/Competency gap/);
 assert(await p.locator('a[href="#/lesson/'+dead+'"]').count()>0,'review lesson link');assert.match(await p.textContent('main'),/Your answer:/);
 // Retake is locked until the failed lesson's knowledge check is re-passed (lock shown, no retake button yet)
 assert.equal(await p.locator('#ex-retake').count(),0,'retake locked');assert.match(await p.textContent('.ex-lock'),/Retake locked/);
 let evs=await p.evaluate(()=>JSON.parse(localStorage.getItem('producer-academy-canonical-v1')).evidence.filter(e=>e.method==='exam'&&e.sigKey==='exam:S1-SETUP'));assert.equal(evs.length,1);assert.equal(evs[0].outcome.pass,false);
 // Remediation: re-pass the lesson check for the failed lesson, then come back to the exam
 await p.locator('.ex-lock a[href="#/lesson/'+dead+'"]').click();await p.waitForSelector('.stages');await p.click('.stages >> text=Check');
 for(let i=0;i<by[dead].questions.length;i++){const Q=by[dead].questions[i];await p.locator(`fieldset:nth-of-type(${i+1}) label`,{hasText:rx(Q.correct)}).first().locator('input').check();}
 await p.click('text=Submit answers');assert.match(await p.textContent('#qr'),/passed/);
 await p.evaluate(()=>{location.hash='#/exam/S1-SETUP';});await p.waitForSelector('#ex-retake');
 // Retake with new order, pass
 await p.click('#ex-retake');await p.click('#ex-go');const order2=await run(()=>false);assert.notDeepEqual(order2,order1,'retake reorders');
 await submit();assert.match(await p.textContent('h1'),/passed/);
 evs=await p.evaluate(()=>JSON.parse(localStorage.getItem('producer-academy-canonical-v1')).evidence.filter(e=>e.method==='exam'&&e.sigKey==='exam:S1-SETUP'));
 assert.equal(evs.length,2);const last=evs.sort((a,c)=>a.at-c.at)[1];assert.equal(last.outcome.pass,true);assert.equal(last.outcome.percent,100);assert.equal(last.signature.split(':')[0],String(n));assert.equal(last.method,'exam');
 // Resume: start, answer 1, reload
 await p.click('#ex-retake');await p.click('#ex-go');const a=(await p.textContent('fieldset legend')).trim();const Q=byQ[a];
 await p.locator('label',{hasText:rx(Q.correct)}).first().locator('input').check();await p.click('#ex-next');
 await p.reload();await p.waitForSelector('#ex-go');assert.match(await p.textContent('main'),/Attempt in progress: 1 of/);assert.equal((await p.textContent('#ex-go')).trim(),'Resume exam');
 await p.click('#ex-go');assert.equal(await p.locator('h1').textContent(),'Question 2 of '+n);await p.click('.ex-nav[data-i="0"]');assert.equal(await p.locator('input[name=a]:checked').count(),1,'answer restored');
 // stale: tamper signature -> archived not resumed (the restored result of the last submitted attempt is shown instead, with the archive notice)
 await p.evaluate(()=>{const k='producer-academy-exam-draft-v1',s=JSON.parse(localStorage.getItem(k));for(const d of Object.keys(s.drafts)){s.drafts[d].sig='0:stale';s.drafts['S1-SETUP|0:stale']=s.drafts[d];delete s.drafts[d];}localStorage.setItem(k,JSON.stringify(s));});
 await p.reload();await p.waitForSelector('#ex-retake');assert.equal(await p.locator('#ex-go').count(),0,'no draft resumed');assert.match(await p.textContent('main'),/archived/);
 await p.click('#ex-retake');await p.waitForSelector('#ex-go');assert.equal((await p.textContent('#ex-go')).trim(),'Start exam');
 // expired deadline on reload auto-submits saved answers
 await p.click('#ex-go');await p.evaluate(()=>{const k='producer-academy-exam-draft-v1',s=JSON.parse(localStorage.getItem(k));for(const d of Object.values(s.drafts))d.deadline=Date.now()-1000;localStorage.setItem(k,JSON.stringify(s));});
 await p.reload();await p.waitForSelector('#ex-retake');assert.match(await p.textContent('main'),/time ran out/);
 assert.deepEqual(errs,[]);console.log('exam browser test passed');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
