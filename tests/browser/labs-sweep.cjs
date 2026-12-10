'use strict';
// Score Lab UI sweep for the labs whose controls are buttons and checkboxes (review A8-R3 N7): melody (lesson 19) and
// arrangement (lesson 36). For each lab, in the real shell at 1280x800, every enabled button and checkbox inside the lab
// controls is clicked ONCE from a freshly reset default state (the saved draft is removed, then the lesson is reopened).
// After each click the lab must not be passed, checked two ways: the kit's own score of the saved draft, and the
// "Result:" heading after pressing Score Lab. A click that leaves the state unchanged is reported, not hidden.
// Run: (python3 -m http.server 8124 --bind 127.0.0.1 &) ; NODE_PATH=$(npm root -g) node tests/browser/labs-sweep.cjs
// BASE env overrides http://localhost:8124.
const assert=require('node:assert/strict');const {chromium}=require('playwright');
const cur=require('../../curriculum.json'),C=require('../../app/data/course.json');
const LV=require('../../app/academy/lesson-view.js'),EX=require('../../app/academy/exam.js');
const BASE=process.env.BASE||'http://localhost:8124';const U=BASE+'/app/academy/index.html';
const DRAFT_PREFIX='producer-academy-scorelab-v2:';
const LABS=[['19','melody',3+1],['36','arrangement',8*5+8*3+1]];   // [lesson, lab, minimum number of candidate controls expected]
const VIEWPORT={width:1280,height:800};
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

let BOX='#practical-box-0';
const candSel=()=>`${BOX} [id^="sl-controls-"] button, ${BOX} [id^="sl-controls-"] input[type=checkbox]`;
async function openLab(p,lessonId){
  await p.goto(U+'#/lesson/'+lessonId);await p.reload();await p.waitForSelector('.stages');
  assert.equal(await p.locator('.callout b:text-is("Locked.")').count(),0,'lesson '+lessonId+' is open (not locked)');
  await p.click('.stages >> text=Try');await p.waitForSelector(BOX+' [id^="sl-title-"]');
}
// Enabled, visible buttons and checkboxes in the lab controls; each gets a stable index for this DOM.
async function candidates(p){return p.evaluate(sel=>{const els=[...document.querySelectorAll(sel)].filter(e=>!e.disabled&&e.getClientRects().length);
  els.forEach((e,i)=>e.setAttribute('data-sweep',String(i)));
  return els.map(e=>({type:e.tagName==='BUTTON'?'button':'checkbox',label:(e.getAttribute('aria-label')||e.textContent||e.id||'').trim().slice(0,80)}));},candSel());}
async function draftRevision(p,labId){return p.evaluate(k=>{const d=localStorage.getItem(k);return d?JSON.parse(d).session.state.revision:null;},DRAFT_PREFIX+labId);}
// The kit's own score of the saved draft (or of the fresh default when no draft has been written yet).
async function kitStatus(p,labId){return p.evaluate(id=>{const raw=localStorage.getItem('producer-academy-scorelab-v2:'+id);
  const st=raw?JSON.parse(raw).session.state:ScoreLabKit.load(ScoreLabKit.get(id),localStorage).session.state;
  const r=ScoreLabKit.score(ScoreLabKit.get(id),st);return{status:r.status,total:r.total};},labId);}

(async()=>{
 const b=await chromium.launch();const failures=[];const report=[];const log=m=>console.log(m);
 try{
  for(const [lessonId,labId,minCands] of LABS){
    BOX='#practical-box-'+C.lessons[lessonId].labs.indexOf(labId);
    const tag='lesson '+lessonId+' ('+labId+') @'+VIEWPORT.width+'x'+VIEWPORT.height;
    const ctx=await b.newContext({viewport:VIEWPORT});const p=await ctx.newPage();const errs=[];
    p.on('pageerror',e=>errs.push('pageerror: '+e.message));
    p.on('console',m=>{if(m.type()!=='error')return;const u=m.location().url||'';if(u.endsWith('/favicon.ico'))return;errs.push('console: '+m.text()+(u?' @ '+u:''));});
    try{
      await p.goto(U);await p.waitForSelector('#outline .item',{state:'attached'});
      await seed(p,prereqSpecs(lessonId));
      await openLab(p,lessonId);
      await p.evaluate(k=>localStorage.removeItem(k),DRAFT_PREFIX+labId);
      const n=(await candidates(p)).length;
      assert.ok(n>=minCands,'expected at least '+minCands+' enabled button/checkbox controls, found '+n);
      log('ok - '+tag+': '+n+' enabled buttons and checkboxes to sweep');
      for(let i=0;i<n;i++){
        // fresh default state for every candidate
        await p.evaluate(k=>localStorage.removeItem(k),DRAFT_PREFIX+labId);
        await openLab(p,lessonId);
        const list=await candidates(p);assert.equal(list.length,n,'control count is stable from the default state');
        const c=list[i];
        assert.equal((await kitStatus(p,labId)).status,'needs-work','default state is not a pass before the click');
        const before=await draftRevision(p,labId);
        await p.locator(BOX+' [data-sweep="'+i+'"]').click();
        await p.waitForFunction(([k,r])=>{const d=localStorage.getItem(k);return d&&JSON.parse(d).session.state.revision>(r??-1);},[DRAFT_PREFIX+labId,before],{timeout:3000}).catch(()=>{});
        const after=await draftRevision(p,labId);
        const k=await kitStatus(p,labId);
        await p.click(BOX+' [id^="sl-score-"]');
        await p.waitForSelector(BOX+' [id^="sl-results-"] h3');
        const heading=(await p.textContent(BOX+' [id^="sl-results-"]'))||'';
        const row={control:c.type+'#'+i+' '+c.label,revision:(before===null?'none':before)+'->'+(after??'-'),total:k.total,status:k.status};
        report.push(row);
        log('   '+row.control+' | revision '+row.revision+' | kit total '+k.total+' '+k.status+' | '+(heading.match(/Result: [^\n]*/)||['(no result)'])[0].slice(0,60));
        if(k.status==='passed'||/Result: \d+\/100, passed/.test(heading))failures.push(tag+' | '+row.control+' passed after one click');
        if(after===before)failures.push(tag+' | '+row.control+' did not change the draft (click had no effect)');
      }
      assert.deepEqual(errs,[],'page/console errors');
      log('ok - '+tag+': every control swept, none passed');
    }catch(e){failures.push(tag+' | '+String(e&&e.message||e).split('\n')[0]);log('FAIL - '+tag+': '+String(e&&e.message||e).split('\n')[0]);}
    finally{await ctx.close();}
  }
 }finally{await b.close();}
 log('\nsummary: '+report.length+' single-click states checked, '+failures.length+' failed');
 if(failures.length){log('failures:');failures.forEach(f=>log('  '+f));process.exit(1);}
 log('labs sweep browser test passed');
})().catch(e=>{console.error(e);process.exit(1);});
