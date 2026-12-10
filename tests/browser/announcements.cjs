'use strict';
// T-32: result announcements go to an aria-live region, checked in a real browser (Playwright, Chromium).
// Three checks:
//   A. Stage exam result (canonical shell #/exam/S1-SETUP): the result line is written to the persistent #result-live region
//      (role=status, aria-live=polite, present at load). Two fresh attempts: one passed, one not passed.
//   B. Score Lab result and receipt (labkit harness): Score writes the result into the polite results region, and Submit writes
//      the receipt notice into the polite notice region. Focus stays on the Submit button (no focus move mid-edit).
//   C. Score Lab meter limit (lesson 06 Score Lab, app/scorelab/scorelab.js): when the Master meter goes above 0 dBFS, the limit
//      is announced in a live region. Not implemented at the time of writing: this check fails until it is.
// Needs playwright + static server on :8124 from repo root (python3 -m http.server 8124 --bind 127.0.0.1).
// Run: NODE_PATH=$(npm root -g) node tests/browser/announcements.cjs
const assert = require('node:assert/strict');const {chromium}=require('playwright');
const cur=require('../../curriculum.json'),C=require('../../app/data/course.json');
const LV=require('../../app/academy/lesson-view.js');
const BASE=process.env.BASE||'http://127.0.0.1:8124',U=BASE+'/app/academy/index.html',LK=BASE+'/tests/fixtures/labkit-harness.html';
const stage=C.stages.find(s=>s.id==='S1-SETUP'),by=Object.fromEntries(cur.map(l=>[l.id,l]));
const bank=stage.legacyIds.flatMap(id=>[...by[id].questions,...(by[id].examQuestions||[])].map(q=>({...q,lesson:id})));
const byQ=Object.fromEntries(bank.map(q=>[q.q,q]));
const rx=t=>new RegExp('^\\s*'+t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*$');
const step=m=>console.log('ok - '+m);
// Mastery evidence for one lesson, the same shapes the shell writes (quiz, practice, reflection note, required labs).
function masterySpecs(id){const L=by[id],sig=LV.bankSig(L),labs=[...(C.lessons[id].labs||[]),...(id==='06'?['sl-nav']:[])];
  const out=[{ev:{lessonId:id,objectiveId:id+':check',attemptId:'seed-quiz-'+id,method:'quiz',signature:sig,sigKey:'lesson:'+id,rubricVersion:'quiz-v1',itemVersion:sig,outcome:{pass:true,score:L.questions.length,total:L.questions.length}}},
    {ev:{lessonId:id,objectiveId:id+':practice',attemptId:'seed-practice-'+id,method:'practice',outcome:{pass:true,selfReported:true}}},
    {note:{target:id,text:'Seeded reflection for the browser test, long enough to count.'}}];
  labs.forEach(lb=>out.push({ev:{lessonId:id,objectiveId:'lab:'+lb,attemptId:'seed-lab-'+lb,method:'lab',signature:'seed',sigKey:'lab:'+lb,rubricVersion:'seed',outcome:{pass:true,status:'passed',total:100}}}));
  return out;}
async function seed(p,specs){const r=await p.evaluate(specs=>{const items=specs.map(s=>s.note?AcademyState.makeNote(s.note.target,s.note.text):AcademyState.makeEvidence(s.ev));return AcademyState.appendItems(localStorage,items,AcademyShell.opts());},specs);
  assert.ok(r&&r.ok!==false,'seed committed: '+JSON.stringify(r));}
// Logs every text change inside the element matched by sel, with that element's live attributes at the time of the change.
async function recordRegion(p,sel){await p.evaluate(sel=>{window.__region=[];const el=document.querySelector(sel);let prev='';
  new MutationObserver(()=>{const t=el.textContent.trim();if(t&&t!==prev)window.__region.push({text:t,live:el.getAttribute('aria-live'),role:el.getAttribute('role')});prev=t;})
    .observe(el,{childList:true,characterData:true,subtree:true});},sel);}
const regionLog=p=>p.evaluate(()=>window.__region.slice());

(async()=>{const b=await chromium.launch();const errs=[];
 try{
  // ---- A. stage exam result announcement ----
  async function examAttempt(wrongFn){const ctx=await b.newContext({viewport:{width:1100,height:900}});const p=await ctx.newPage();
    p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/favicon|\/app\/scorelab\/labs\//.test(m.location().url||''))errs.push(m.text());});
    await p.goto(U);await p.waitForSelector('#outline .item',{state:'attached'});
    assert.equal(await p.getAttribute('#result-live','aria-live'),'polite','#result-live is a polite live region at load');
    await seed(p,['06','04','45'].flatMap(masterySpecs));
    await p.goto(U+'#/exam/S1-SETUP');await p.reload();await p.waitForSelector('#ex-go');
    await recordRegion(p,'#result-live');
    await p.click('#ex-go');const dead=stage.legacyIds[0];
    for(let i=0;i<bank.length;i++){const q=(await p.textContent('fieldset legend')).trim();const Q=byQ[q];assert(Q,'known question');
      const want=wrongFn(Q)?Q.options.find(o=>o!==Q.correct):Q.correct;await p.locator('label',{hasText:rx(want)}).first().locator('input').check();
      if(i<bank.length-1)await p.click('#ex-next');}
    await p.click('#ex-review');await p.click('#ex-sub');await p.click('#ex-yes');await p.waitForSelector('#ex-h');
    await p.waitForFunction(()=>window.__region&&window.__region.length>0,null,{timeout:5000});
    const log=await regionLog(p);await ctx.close();return log;}
  void 0;
  const passLog=await examAttempt(()=>false);
  assert.ok(passLog.length>=1,'pass: result announced');
  const passLine=passLog[passLog.length-1];
  assert.equal(passLine.live,'polite','pass: announcement sits in a polite live region');
  assert.match(passLine.text,/^Stage exam passed \(100%\)\.$/,'pass: announcement text');
  step('exam passed: result announced in #result-live (aria-live=polite): "'+passLine.text+'"');
  const failLog=await examAttempt(q=>q.lesson===stage.legacyIds[0]);
  assert.ok(failLog.length>=1,'fail: result announced');
  const failLine=failLog[failLog.length-1];
  assert.equal(failLine.live,'polite','fail: announcement sits in a polite live region');
  assert.match(failLine.text,/^Last stage exam not passed \(\d+%\)\.$/,'fail: announcement text');
  step('exam not passed: result announced in #result-live (aria-live=polite): "'+failLine.text+'"');

  // ---- B. Score Lab result and receipt announcements (labkit) ----
  {const ctx=await b.newContext({viewport:{width:1000,height:800}});const p=await ctx.newPage();
   p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/favicon/.test(m.location().url||''))errs.push(m.text());});
   await p.goto(LK);await p.evaluate(()=>localStorage.clear());await p.reload();
   assert.equal(await p.getAttribute('#sl-results-fake','aria-live'),'polite');assert.equal(await p.getAttribute('#sl-notice-fake','aria-live'),'polite');
   await p.fill('#fk-fader','-6');await p.locator('#fk-fader').blur();await p.fill('#fk-trim','0');await p.locator('#fk-trim').blur();
   await recordRegion(p,'#sl-results-fake');
   await p.focus('#sl-score-fake');await p.keyboard.press('Enter');
   await p.waitForFunction(()=>/passed/.test(document.getElementById('sl-results-fake').textContent));
   let log=await regionLog(p);const scoreLine=log[log.length-1];
   assert.equal(scoreLine.live,'polite','score: result in polite region');assert.match(scoreLine.text,/100\/100, passed/,'score: result text');
   step('Score result announced in #sl-results-fake (aria-live=polite): "'+scoreLine.text.split('\n')[0]+'"');
   await p.evaluate(()=>{window.__region=[];const el=document.getElementById('sl-notice-fake');let prev='';new MutationObserver(()=>{const t=el.textContent.trim();if(t&&t!==prev)window.__region.push({text:t,live:el.getAttribute('aria-live')});prev=t;}).observe(el,{childList:true,characterData:true,subtree:true});});
   await p.focus('#sl-submit-fake');await p.keyboard.press('Enter');
   await p.waitForFunction(()=>window.__region.length>0);
   log=await regionLog(p);const rcpt=log[log.length-1];
   assert.equal(rcpt.live,'polite','receipt: notice in polite region');assert.match(rcpt.text,/^Receipt saved for revision \d+\.$/,'receipt text');
   assert.equal(await p.evaluate(()=>document.activeElement.id),'sl-submit-fake','focus stays on Submit after the receipt announcement');
   step('Submit receipt announced in #sl-notice-fake (aria-live=polite): "'+rcpt.text+'"; focus stayed on Submit');
   await ctx.close();}

  // ---- C. Score Lab meter-limit announcement (lesson 06 nav Score Lab) ----
  {const ctx=await b.newContext({viewport:{width:1280,height:900}});const p=await ctx.newPage();
   p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/favicon|\/app\/scorelab\/labs\//.test(m.location().url||''))errs.push(m.text());});
   await p.goto(U);await p.waitForSelector('#outline .item',{state:'attached'});
   await seed(p,['01','02','03','04','05'].flatMap(masterySpecs));
   await p.goto(U+'#/lesson/06');await p.reload();await p.waitForSelector('.stages');
   await p.click('.stages >> text=Try');await p.waitForSelector('#sl-fader-master',{timeout:5000});
   await p.evaluate(()=>{window.__liveLog=[];new MutationObserver(ms=>{for(const m of ms){const n=m.target.nodeType===1?m.target:m.target.parentElement;const lv=n&&n.closest('[aria-live],[role=status],[role=alert]');if(lv)window.__liveLog.push(lv.textContent.trim());}})
     .observe(document.body,{childList:true,characterData:true,subtree:true});});
   await p.evaluate(()=>{const f=document.getElementById('sl-fader-master');f.value='6';f.dispatchEvent(new Event('input',{bubbles:true}));f.dispatchEvent(new Event('change',{bubbles:true}));});
   await p.waitForTimeout(300);
   const peak=await p.textContent('#sl-peak-master');
   // Only a message about the Master meter going over its limit counts (the stage text also contains words such as "clip").
   const announced=await p.evaluate(()=>window.__liveLog.filter(t=>/master[^.]*(over|above|exceed|clip|limit|0 ?dBFS)/i.test(t)));
   assert.ok(announced.length>0,'meter limit announced in a live region (Master peak shown: "'+peak.trim()+'")');
   step('meter limit announced in a live region');
   await ctx.close();}
 }catch(e){console.error('FAIL',e.message);process.exitCode=1;}
 finally{await b.close();}
 assert.deepEqual(errs,[],'no page or console errors');
 if(process.exitCode)console.log('announcements browser test FAILED (see above)');else console.log('announcements browser test passed');
})().catch(e=>{console.error(e);process.exit(1);});
