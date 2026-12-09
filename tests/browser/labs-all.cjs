'use strict';
// Score Lab in the canonical shell for EVERY lab id in course.json (roll, voice, melody, synth, arrangement, mix, eq, dynamics, balance, sidechain, phase).
// Extends tests/browser/labs-shell.cjs. For each lesson at each viewport (320x568, 1280x800), in a fresh browser context:
//   1. prerequisites are seeded through AcademyState (same evidence shapes as labs-shell.cjs), lesson opened, Try stage mounts the kit lab;
//   2. every visible input, select, textarea and button inside the lab has an accessible name;
//   3. one control is edited by keyboard (fallback: selectOption for selects) and the draft revision must advance;
//   4. Score Lab is pressed and a per-objective feedback table row appears; the draft state must be byte-identical before and after Score;
//   5. reload: the draft resumes (notice shows the saved revision, stored state and control values are unchanged);
//   6. document.documentElement.scrollWidth <= clientWidth at mount and after Score; no page or console errors.
// Only the favicon.ico 404 is exempt from console errors (browser default, not a lab resource).
// Run: (python3 -m http.server 8124 --bind 127.0.0.1 &) ; NODE_PATH=$(npm root -g) node tests/browser/labs-all.cjs
// BASE env overrides http://localhost:8124.
const fs=require('fs');const path=require('path');const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const cur=require('../../curriculum.json'),C=require('../../app/data/course.json');
const LV=require('../../app/academy/lesson-view.js'),EX=require('../../app/academy/exam.js');
const BASE=process.env.BASE||'http://localhost:8124';const U=BASE+'/app/academy/index.html';
const DRAFT_PREFIX='producer-academy-scorelab-v2:';
// Every lab id that course.json lists (11 ids on 10 lessons): lesson 41 carries two labs (dynamics and balance).
const LABS=[['10','roll'],['17','voice'],['19','melody'],['31','synth'],['36','arrangement'],['39','mix'],['40','eq'],['41','dynamics'],['41','balance'],['42','sidechain'],['43','phase']];
const VIEWPORTS=[{width:320,height:568},{width:1280,height:800}];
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

// Browser-side helpers (run inside the page).
// A lesson can mount more than one lab (lesson 41: dynamics and balance). Each lab is scoped to its own practical box, and BOX is set per run.
let BOX='#practical-box-0';
const ctlSel=()=>`${BOX} [id^="sl-controls-"] input:not([type=hidden]), ${BOX} [id^="sl-controls-"] select, ${BOX} [id^="sl-controls-"] textarea`;
const editSel=()=>ctlSel()+`, ${BOX} [id^="sl-controls-"] button`;   // buttons are editable too (e.g. "Add event" in an empty lab)
const namedSel=()=>`${BOX} input:not([type=hidden]), ${BOX} select, ${BOX} textarea, ${BOX} button`;
async function readDraft(p,id){return p.evaluate(([k])=>{const r=localStorage.getItem(k);return r?JSON.parse(r):null;},[DRAFT_PREFIX+id]);}
async function draftState(p,id){const d=await readDraft(p,id);assert.ok(d&&d.session&&d.session.state,'draft exists for '+id);return d.session.state;}
async function initialRevision(p,id){return p.evaluate(([id])=>ScoreLabKit.load(ScoreLabKit.get(id),localStorage).session.state.revision,[id]);}
async function controlsSig(p){return p.evaluate(sel=>[...document.querySelectorAll(sel)].filter(e=>e.getClientRects().length).map(e=>(e.type==='checkbox'||e.type==='radio')?String(e.checked):e.tagName+':'+e.value),ctlSel());}
async function overflow(p){return p.evaluate(()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth}));}

async function openLab(p,lessonId){
  await p.goto(U+'#/lesson/'+lessonId);await p.reload();await p.waitForSelector('.stages');
  assert.equal(await p.locator('.callout b:text-is("Locked.")').count(),0,'lesson '+lessonId+' is open (not locked)');
  await p.click('.stages >> text=Try');await p.waitForSelector(BOX+' [id^="sl-title-"]');
}

// Edit one control by keyboard. Candidates are tried in DOM order; the first whose edit advances the draft revision wins.
// The kit re-renders the panel on every dispatch and some UI-only controls re-render it too, so the candidate list is re-probed before each attempt.
async function probeControls(p){return p.evaluate(sel=>{const els=[...document.querySelectorAll(sel)].filter(e=>!e.disabled&&e.getClientRects().length);
    els.forEach((e,i)=>e.setAttribute('data-labs-probe',String(i)));
    return els.map(e=>({type:e.tagName==='SELECT'?'select':e.tagName==='TEXTAREA'?'textarea':e.tagName==='BUTTON'?'button':(e.type||'text')}));},editSel());}
async function editOneControl(p,id){
  const first=await probeControls(p);
  assert.ok(first.length>0,'lab has at least one enabled editable control');
  const startRev=(await readDraft(p,id))?.session?.state?.revision??(await initialRevision(p,id));
  const tried=[];
  for(let i=0;i<first.length;i++){
    const now=await probeControls(p);if(i>=now.length)break;
    const c=now[i],loc=p.locator(BOX+' [data-labs-probe="'+i+'"]');const seq=[];
    await loc.focus();
    if(c.type==='range'){seq.push('ArrowRight');}
    else if(c.type==='checkbox'||c.type==='radio'){seq.push('Space');}
    else if(c.type==='select'){seq.push('ArrowDown');}
    else if(c.type==='number'){seq.push('ArrowUp');}
    else if(c.type==='button'){seq.push('Enter');}
    else {seq.push('End','1');}
    for(const k of seq){await p.keyboard.press(k);}
    await p.keyboard.press('Tab');
    let ok=await p.waitForFunction(([key,r])=>{const d=localStorage.getItem(key);if(!d)return false;const v=JSON.parse(d).session.state.revision;return v>r;},[DRAFT_PREFIX+id,startRev],{timeout:1500}).then(()=>true,()=>false);
    if(!ok&&c.type==='range'){await probeControls(p);await loc.focus();await p.keyboard.press('ArrowLeft');await p.keyboard.press('Tab');
      ok=await p.waitForFunction(([key,r])=>{const d=localStorage.getItem(key);if(!d)return false;return JSON.parse(d).session.state.revision>r;},[DRAFT_PREFIX+id,startRev],{timeout:1500}).then(()=>true,()=>false);}
    if(!ok&&c.type==='select'){ // keyboard did not change the value: choose a different option instead
      await probeControls(p);
      const alt=await loc.evaluate(s=>{const o=[...s.options].find(o=>o.value!==s.value&&!o.disabled);return o?o.value:null;});
      if(alt!==null){await loc.selectOption(alt);await p.keyboard.press('Tab');
        ok=await p.waitForFunction(([key,r])=>{const d=localStorage.getItem(key);if(!d)return false;return JSON.parse(d).session.state.revision>r;},[DRAFT_PREFIX+id,startRev],{timeout:1500}).then(()=>true,()=>false);}}
    tried.push(c.type+'#'+i);
    if(ok){const st=await draftState(p,id);return{control:c.type+'#'+i,revisionFrom:startRev,revisionTo:st.revision};}
  }
  throw new Error('no control edit advanced the draft revision (tried '+tried.join(', ')+')');
}

(async()=>{
 const b=await chromium.launch();const failures=[];let passed=0;const log=m=>console.log(m);
 try{
  // Registry check: every lab is registered by the loader and bound to the lesson that course.json lists it on.
  {const ctx=await b.newContext({viewport:VIEWPORTS[1]});const p=await ctx.newPage();await p.goto(U);await p.waitForSelector('#outline .item',{state:'attached'});
   const reg=await p.evaluate(()=>ScoreLabKit.list().map(d=>({id:d.id,lessonId:d.lessonId})));
   for(const [lessonId,labId] of LABS){const d=reg.find(r=>r.id===labId);
     assert.ok(d,'lab '+labId+' registered by the loader');
     assert.equal(d.lessonId,lessonId,'lab '+labId+' is bound to lesson '+lessonId);
     assert.ok((C.lessons[lessonId].labs||[]).includes(labId),'course.json lesson '+lessonId+' lists lab '+labId);}
   {const listed=Object.values(C.lessons).flatMap(l=>l.labs||[]).sort();assert.deepEqual(LABS.map(x=>x[1]).sort(),listed,'LABS covers every course.json lab id');}
   log('ok - registry: all '+LABS.length+' labs registered and bound to their course.json lessons');
   await ctx.close();}

  for(const vw of VIEWPORTS){for(const [lessonId,labId] of LABS){
    const tag='lesson '+lessonId+' ('+labId+') @'+vw.width+'x'+vw.height;
    BOX='#practical-box-'+C.lessons[lessonId].labs.indexOf(labId);   // practicals() mounts course.json labs in order
    const ctx=await b.newContext({viewport:vw});const p=await ctx.newPage();const errs=[];
    p.on('pageerror',e=>errs.push('pageerror: '+e.message));
    p.on('console',m=>{if(m.type()!=='error')return;const u=m.location().url||'';if(u.endsWith('/favicon.ico'))return;errs.push('console: '+m.text()+(u?' @ '+u:''));});
    let step='setup';
    const check=async(name,fn)=>{step=name;await fn();log('ok - '+tag+': '+name);};
    try{
      await p.goto(U);await p.waitForSelector('#outline .item',{state:'attached'});
      await check('prerequisites seeded',()=>seed(p,prereqSpecs(lessonId)));
      await check('lab mounted in Try stage (kit, not legacy link)',async()=>{
        await openLab(p,lessonId);
        assert.match(await p.textContent(BOX+' [id^="sl-title-"]'),/Score Lab/);
        assert.equal(await p.locator(BOX+' [id^="sl-controls-"]').count(),1,'controls mounted');
        assert.equal(await p.locator('a[href*="labs/index.html?id='+labId+'"]').count(),0,'legacy lab link absent');});
      await check('every input, select, textarea and button has an accessible name',async()=>{
        const names=await p.evaluate(sel=>{const byId=i=>document.getElementById(i);
          const name=el=>{const lb=el.getAttribute('aria-labelledby');if(lb){const t=lb.split(/\s+/).map(i=>byId(i)?byId(i).textContent:'').join(' ').trim();if(t)return t;}
            const al=(el.getAttribute('aria-label')||'').trim();if(al)return al;
            if(el.labels&&el.labels.length){const t=[...el.labels].map(l=>l.textContent).join(' ').trim();if(t)return t;}
            if(el.tagName==='BUTTON'||(el.tagName==='INPUT'&&['button','submit','reset'].includes(el.type))){const t=(el.textContent||el.value||'').trim();if(t)return t;}
            return (el.getAttribute('title')||'').trim();};
          return [...document.querySelectorAll(sel)].filter(e=>e.getClientRects().length).map(e=>({tag:e.tagName.toLowerCase()+(e.type?'['+e.type+']':''),id:e.id,name:name(e)}));},namedSel());
        assert.ok(names.length>0,'lab has named controls');
        const unnamed=names.filter(n=>!n.name);
        assert.deepEqual(unnamed.map(u=>u.tag+' id='+u.id),[],'unnamed elements');});
      await check('mount does not overflow (scrollWidth <= clientWidth)',async()=>{const o=await overflow(p);assert.ok(o.sw<=o.cw,'scrollWidth '+o.sw+' > clientWidth '+o.cw);});
      await check('keyboard edit of one control advances the draft revision',async()=>{const r=await editOneControl(p,labId);assert.ok(r.revisionTo>r.revisionFrom,'revision '+r.revisionFrom+' -> '+r.revisionTo);
        log('   edited '+r.control+' (revision '+r.revisionFrom+' -> '+r.revisionTo+')');});
      let stateBeforeScore=null,ctlBeforeReload=null;
      await check('Score Lab shows per-objective feedback table rows',async()=>{
        stateBeforeScore=await draftState(p,labId);
        await p.click(BOX+' [id^="sl-score-"]');
        await p.waitForSelector(BOX+' [id^="sl-table-"] tbody tr');
        const rows=await p.locator(BOX+' [id^="sl-table-"] tbody tr').count();assert.ok(rows>=2,'feedback rows: '+rows);
        assert.match(await p.textContent(BOX+' [id^="sl-results-"]'),/Result: /,'result heading shown');
        log('   feedback table rows: '+rows);});
      await check('Score does not alter lab state',async()=>{
        const after=await draftState(p,labId);
        assert.deepEqual(after,stateBeforeScore,'state changed by Score');});
      await check('mount after Score does not overflow',async()=>{const o=await overflow(p);assert.ok(o.sw<=o.cw,'scrollWidth '+o.sw+' > clientWidth '+o.cw);});
      await check('reload resumes the saved draft',async()=>{
        const preState=await draftState(p,labId);ctlBeforeReload=await controlsSig(p);
        await p.reload();await openLab(p,lessonId);
        await p.waitForFunction(b=>/Resumed your last draft/.test((document.querySelector(b+' [id^="sl-notice-"]')||{}).textContent||''),BOX,{timeout:5000});
        const notice=await p.textContent(BOX+' [id^="sl-notice-"]');
        assert.match(notice,new RegExp('revision '+preState.revision+'\\b'),'notice names saved revision '+preState.revision+': '+notice);
        assert.deepEqual(await draftState(p,labId),preState,'stored state unchanged by resume');
        const ctlAfterReload=await controlsSig(p);
        assert.deepEqual(ctlAfterReload,ctlBeforeReload,'control values restored: before '+JSON.stringify(ctlBeforeReload)+' after '+JSON.stringify(ctlAfterReload));});
      await check('no overflow and no console errors after resume',async()=>{const o=await overflow(p);assert.ok(o.sw<=o.cw,'scrollWidth '+o.sw+' > clientWidth '+o.cw);
        assert.deepEqual(errs,[],'page/console errors');});
      passed++;
    }catch(e){failures.push({tag,step,message:String(e&&e.message||e).split('\n')[0]});log('FAIL - '+tag+': '+step+': '+String(e&&e.message||e).split('\n')[0]);}
    finally{await ctx.close();}
  }}
 }finally{await b.close();}
 const total=LABS.length*VIEWPORTS.length;
 log('\nsummary: '+passed+'/'+total+' lesson-viewport runs passed, '+failures.length+' failed');
 if(failures.length){log('failures:');failures.forEach(f=>log('  '+f.tag+' | '+f.step+' | '+f.message));process.exit(1);}
 log('labs all browser test passed');
})().catch(e=>{console.error(e);process.exit(1);});
