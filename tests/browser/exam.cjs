'use strict';
// Exam browser test: fail -> remediation -> retake (new order) pass -> evidence appended -> reload resumes an in-progress attempt.
// Needs playwright + a static server on :8124 from repo root (e.g. `python3 -m http.server 8124`). Uses app/academy/exam-demo.html.
const assert=require('node:assert/strict');const {chromium}=require('playwright');const cur=require('../../curriculum.json'),C=require('../../app/data/course.json');
const BASE=process.env.BASE||'http://localhost:8124',U=BASE+'/app/academy/exam-demo.html?stage=S1-SETUP';
const stage=C.stages.find(s=>s.id==='S1-SETUP'),by=Object.fromEntries(cur.map(l=>[l.id,l]));
const bank=stage.legacyIds.flatMap(id=>[...by[id].questions,...(by[id].examQuestions||[])].map(q=>({...q,lesson:id})));
const byQ=Object.fromEntries(bank.map(q=>[q.q,q]));
(async()=>{const b=await chromium.launch();try{
 const p=await (await b.newContext({viewport:{width:1100,height:900}})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto(U);await p.waitForSelector('#ex-go');
 assert.match(await p.textContent('main'),/85% overall/);assert.match(await p.textContent('main'),/keeps running/);
 const n=bank.length;
 // answer every question; wrongFn(q) decides whether to answer wrongly. Returns order of questions seen.
 async function run(wrongFn){const order=[];for(let i=0;i<n;i++){const q=(await p.textContent('fieldset legend')).trim();order.push(q);const Q=byQ[q];assert(Q,'known question');
   assert.equal(await p.locator('.fb').count(),0,'no feedback during exam');
   const want=wrongFn(Q)?Q.options.find(o=>o!==Q.correct):Q.correct;await p.locator('label',{hasText:new RegExp('^\\s*'+want.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*$')}).first().locator('input').check();
   assert.equal(await p.locator('h1').textContent(),'Question '+(i+1)+' of '+n,'option click does not advance/submit');
   if(i<n-1)await p.click('#ex-next');}return order;}
 const submit=async()=>{await p.click('#ex-review');await p.click('#ex-sub');await p.click('#ex-yes');await p.waitForSelector('#ex-retake');};
 // Attempt 1: fail one whole lesson (still high overall)
 await p.click('#ex-go');const dead=stage.legacyIds[0];const order1=await run(q=>q.lesson===dead);
 await p.click('#ex-review');assert.match(await p.textContent('main'),/Review before you submit/);await p.click('#ex-sub');assert.match(await p.textContent('main'),/Submit now/);await p.click('#ex-no');await p.click('#ex-sub');await p.click('#ex-yes');await p.waitForSelector('#ex-retake');
 assert.match(await p.textContent('h1'),/Not passed/);assert.match(await p.textContent('main'),/Re-pass these lessons/);assert.match(await p.textContent('main'),/Competency gap/);
 assert(await p.locator('a[href="#/lesson/'+dead+'"]').count()>0,'review lesson link');assert.match(await p.textContent('main'),/Your answer:/);
 assert.equal(await p.evaluate(()=>examDone.length),1);
 let evs=await p.evaluate(()=>JSON.parse(localStorage.getItem('producer-academy-canonical-v1')).evidence.filter(e=>e.method==='exam'&&e.sigKey==='exam:S1-SETUP'));assert.equal(evs.length,1);assert.equal(evs[0].outcome.pass,false);
 // Retake with new order, pass
 await p.click('#ex-retake');await p.click('#ex-go');const order2=await run(()=>false);assert.notDeepEqual(order2,order1,'retake reorders');
 await submit();assert.match(await p.textContent('h1'),/passed/);
 evs=await p.evaluate(()=>JSON.parse(localStorage.getItem('producer-academy-canonical-v1')).evidence.filter(e=>e.method==='exam'&&e.sigKey==='exam:S1-SETUP'));
 assert.equal(evs.length,2);const last=evs.sort((a,c)=>a.at-c.at)[1];assert.equal(last.outcome.pass,true);assert.equal(last.outcome.percent,100);assert.equal(last.signature.split(':')[0],String(n));assert.equal(last.method,'exam');
 // Resume: start, answer 2, reload
 await p.click('#ex-retake');await p.click('#ex-go');const a=(await p.textContent('fieldset legend')).trim();const Q=byQ[a];
 await p.locator('label',{hasText:new RegExp('^\\s*'+Q.correct.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*$')}).first().locator('input').check();await p.click('#ex-next');
 await p.reload();await p.waitForSelector('#ex-go');assert.match(await p.textContent('main'),/Attempt in progress: 1 of/);assert.equal((await p.textContent('#ex-go')).trim(),'Resume exam');
 await p.click('#ex-go');assert.equal(await p.locator('h1').textContent(),'Question 2 of '+n);await p.click('.ex-nav[data-i="0"]');assert.equal(await p.locator('input[name=a]:checked').count(),1,'answer restored');
 // stale: tamper signature -> archived not resumed
 await p.evaluate(()=>{const k='producer-academy-exam-draft-v1',s=JSON.parse(localStorage.getItem(k));for(const d of Object.keys(s.drafts)){s.drafts[d].sig='0:stale';s.drafts['S1-SETUP|0:stale']=s.drafts[d];delete s.drafts[d];}localStorage.setItem(k,JSON.stringify(s));});
 await p.reload();await p.waitForSelector('#ex-go');assert.equal((await p.textContent('#ex-go')).trim(),'Start exam');assert.match(await p.textContent('main'),/archived/);
 // expired deadline on reload auto-submits saved answers
 await p.click('#ex-go');await p.evaluate(()=>{const k='producer-academy-exam-draft-v1',s=JSON.parse(localStorage.getItem(k));for(const d of Object.values(s.drafts))d.deadline=Date.now()-1000;localStorage.setItem(k,JSON.stringify(s));});
 await p.reload();await p.waitForSelector('#ex-retake');assert.match(await p.textContent('main'),/time ran out/);
 assert.deepEqual(errs,[]);console.log('exam browser test passed');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
