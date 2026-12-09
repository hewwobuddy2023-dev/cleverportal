'use strict';
// Lesson 41 carries TWO Score Labs (course.json labs ['dynamics','balance']). Lesson mastery must require BOTH.
// Checks, in one fresh browser context at 1280x800:
//   1. prerequisites and the lesson's own quiz, practice and note are seeded; the lab evidence is NOT seeded.
//   2. both labs mount in the Try stage, one practical box each, with separate drafts (producer-academy-scorelab-v2:dynamics and :balance).
//   3. dynamics passes through the real UI (replayed solution, Score, Submit): the lesson is NOT mastered, the outline and the
//      Continue control stay locked, and the Try card still lists balance as not passed.
//   4. balance passes through the real UI: the lesson becomes "Lesson mastered" and Continue unlocks.
//   5. the two drafts stay separate: balance edits do not change the dynamics draft; canonical evidence has lab:dynamics and lab:balance
//      as separate items, each filed under lesson 41.
//   6. reload keeps mastery.
//   7. DEFECT CHECK (expected to fail until labkit scopes its DOM ids): with two labs mounted, every element id on the page is unique.
//      Two Score Labs on one lesson both render #sl-title, #sl-controls, #sl-score ... so the id is duplicated.
// Run: (python3 -m http.server 8124 --bind 127.0.0.1 &) ; NODE_PATH=$(npm root -g) BASE=http://127.0.0.1:8124 node tests/browser/labs-multi.cjs
const assert=require('node:assert/strict');const path=require('path');const {chromium}=require('playwright');
const ROOT=path.join(__dirname,'../..');
const cur=require(path.join(ROOT,'curriculum.json')),C=require(path.join(ROOT,'app/data/course.json'));
const LV=require(path.join(ROOT,'app/academy/lesson-view.js')),EX=require(path.join(ROOT,'app/academy/exam.js'));
const {solvers,fxOf,LAB}=require('./lab-solutions.cjs');
const KIT=require(path.join(ROOT,'app/scorelab/labkit.js'));
const BASE=process.env.BASE||'http://localhost:8124';const U=BASE+'/app/academy/index.html';
const LESSON='41',LABS=['dynamics','balance'];
const by=Object.fromEntries(cur.map(l=>[l.id,l]));
const stageOf=id=>C.stages.find(s=>s.id===C.lessons[id].stageId);
function ancestors(stageId){const out=new Set();const walk=s=>(C.stages.find(x=>x.id===s).parents||[]).forEach(p=>{if(!out.has(p)){out.add(p);walk(p);}});walk(stageId);return[...out];}
// Quiz, practice and note for one lesson (same shapes the shell writes); labs are excluded on purpose.
function ownSpecs(id){const L=by[id],sig=LV.bankSig(L);
  return[{ev:{lessonId:id,objectiveId:id+':check',attemptId:'seed-quiz-'+id,method:'quiz',signature:sig,sigKey:'lesson:'+id,rubricVersion:'quiz-v1',itemVersion:sig,outcome:{pass:true,score:L.questions.length,total:L.questions.length}}},
    {ev:{lessonId:id,objectiveId:id+':practice',attemptId:'seed-practice-'+id,method:'practice',outcome:{pass:true,selfReported:true}}},
    {note:{target:id,text:'Seeded reflection for the browser test, long enough to count.'}}];}
function labSpecs(id){return(C.lessons[id].labs||[]).map(lb=>({ev:{lessonId:id,objectiveId:'lab:'+lb,attemptId:'seed-lab-'+lb,method:'lab',signature:'seed',sigKey:'lab:'+lb,rubricVersion:'seed',outcome:{pass:true,status:'passed',total:100}}}));}
function examSpec(stageId){const st=C.stages.find(s=>s.id===stageId),sig=EX.bankSignature(st,cur);
  return{ev:{objectiveId:'exam:'+stageId,attemptId:'seed-exam-'+stageId,method:'exam',signature:sig,sigKey:'exam:'+stageId,rubricVersion:'exam-v1',itemVersion:sig,outcome:{pass:true,score:1,total:1,percent:100,coverage:{}}}};}
function prereqIds(lessonId){const sid=C.lessons[lessonId].stageId,anc=ancestors(sid),ids=[];
  anc.forEach(s=>C.stages.find(x=>x.id===s).legacyIds.forEach(i=>ids.push(i)));
  const own=stageOf(lessonId).legacyIds;ids.push(...own.slice(0,own.indexOf(lessonId)));return{ids,anc};}
async function seed(p,specs){const r=await p.evaluate(specs=>{const items=specs.map(s=>s.note?AcademyState.makeNote(s.note.target,s.note.text):AcademyState.makeEvidence(s.ev));return AcademyState.appendItems(localStorage,items,AcademyShell.opts());},specs);
  assert.ok(r&&r.ok!==false,'seed committed: '+JSON.stringify(r));}
async function prereqSpecs(){const {ids,anc}=prereqIds(LESSON);
  return[...ids.flatMap(i=>[...ownSpecs(i),...labSpecs(i)]),...anc.map(examSpec)];}
// Replay a valid solution into one lab's draft through the session API, then the real UI scores and submits it.
async function passLabThroughUi(p,labId,boxIndex){
  const acts=solvers[labId](),def=LAB(labId),fx=fxOf(labId);
  const r0=KIT.score(def,acts.reduce((s,a)=>def.edit(s,a),def.createState(fx)),{fixture:fx});
  assert.equal(r0.status,'passed','node solver for '+labId+' passes: total '+r0.total);
  const rep=await p.evaluate(([id,acts])=>{const d=ScoreLabKit.get(id);const ld=ScoreLabKit.load(d,localStorage);const sess=ld.session;acts.forEach(a=>ScoreLabKit.edit(d,sess,a));const sv=ScoreLabKit.save(d,sess,localStorage);return{ok:sv.ok,outcome:ld.outcome};},[labId,acts]);
  assert.ok(rep.ok&&rep.outcome==='fresh','draft for '+labId+' replayed: '+JSON.stringify(rep));
  const BOX='#practical-box-'+boxIndex;
  await p.goto(U+'#/lesson/'+LESSON);await p.reload();await p.waitForSelector('.stages');
  await p.click('.stages >> text=Try');await p.waitForSelector(BOX+' #sl-title');
  await p.waitForFunction(b=>/Resumed your last draft/.test((document.querySelector(b+' #sl-notice')||{}).textContent||''),BOX,{timeout:5000});
  await p.click(BOX+' #sl-score');
  await p.waitForFunction(b=>/Result: [\d.]+\/100, passed/.test((document.querySelector(b+' #sl-results')||{}).textContent||''),BOX,{timeout:5000});
  await p.waitForFunction(b=>!(document.querySelector(b+' #sl-submit')||{disabled:true}).disabled,BOX,{timeout:5000});
  await p.click(BOX+' #sl-submit');
  await p.waitForFunction(id=>/Passed/.test((document.querySelector('[data-lab-state="'+id+'"]')||{}).textContent||''),labId,{timeout:5000});
}
const mastery=p=>p.textContent('#main .mastery');
const continueBtn=p=>p.evaluate(()=>{const b=[...document.querySelectorAll('#main .lnav button.primary')].find(x=>/Continue/.test(x.textContent));return b?{text:b.textContent.trim(),disabled:b.disabled}:null;});

(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1280,height:800}});const p=await ctx.newPage();
 const errs=[];p.on('pageerror',e=>errs.push('pageerror: '+e.message));
 p.on('console',m=>{if(m.type()==='error'&&!(m.location().url||'').endsWith('/favicon.ico'))errs.push('console: '+m.text());});
 let failed=[],total=0;const check=async(name,fn)=>{total++;try{await fn();console.log('ok - '+name);}catch(e){failed.push(name);console.log('FAIL - '+name+' | '+String(e&&e.message||e).split('\n')[0]);}};
 try{
  await p.goto(U);await p.waitForSelector('#outline .item',{state:'attached'});
  const reg=await p.evaluate(()=>ScoreLabKit.list().map(d=>d.id));
  assert.ok(LABS.every(x=>reg.includes(x)),'both labs registered');
  await seed(p,await prereqSpecs());
  await seed(p,ownSpecs(LESSON));
  await p.goto(U+'#/lesson/'+LESSON);await p.reload();await p.waitForSelector('.stages');
  await p.click('.stages >> text=Try');await p.waitForSelector('#practical-box-1 #sl-title');

  await check('both labs mount on lesson 41 with separate practical boxes',async()=>{
    assert.equal(await p.locator('#practical-box-0 #sl-title').count(),1);assert.equal(await p.locator('#practical-box-1 #sl-title').count(),1);
    const t0=await p.textContent('#practical-box-0 #sl-title'),t1=await p.textContent('#practical-box-1 #sl-title');
    assert.notEqual(t0,t1,'two different labs: '+t0+' / '+t1);
    console.log('   box0: '+t0+'  box1: '+t1);});
  await check('before any lab: mastery lists the required lab, lesson not mastered',async()=>{
    const m=await mastery(p);assert.match(m,/Needs: required lab/);assert.doesNotMatch(m,/mastered/i);
    const c=await continueBtn(p);assert.ok(c&&c.disabled,'Continue is locked: '+JSON.stringify(c));});
  await check('dynamics passes through the real UI; lesson stays unmastered (balance still open)',async()=>{
    await passLabThroughUi(p,'dynamics',0);
    const m=await mastery(p);assert.match(m,/Needs: required lab/,'mastery line: '+m);assert.doesNotMatch(m,/Lesson mastered/);
    assert.match(await p.textContent('[data-lab-state="dynamics"]'),/Passed ✓/);
    assert.doesNotMatch(await p.textContent('[data-lab-state="balance"]'),/Passed ✓/,'balance not yet passed');
    const c=await continueBtn(p);assert.ok(c&&c.disabled,'Continue still locked after one lab: '+JSON.stringify(c));});
  let dynDraftAfterDyn=null;
  await check('dynamics draft and canonical lab:dynamics exist; lab:balance does not',async()=>{
    dynDraftAfterDyn=await p.evaluate(()=>localStorage.getItem('producer-academy-scorelab-v2:dynamics'));
    assert.ok(dynDraftAfterDyn,'dynamics draft key present');
    const ev=await p.evaluate(()=>AcademyState.loadCanonical(localStorage).state.evidence.filter(e=>e.method==='lab').map(e=>({id:e.objectiveId,lesson:e.lessonId,pass:e.outcome.pass})));
    assert.ok(ev.some(e=>e.id==='lab:dynamics'&&e.lesson==='41'&&e.pass===true),'lab:dynamics filed under 41: '+JSON.stringify(ev));
    assert.ok(!ev.some(e=>e.id==='lab:balance'&&e.pass===true),'no balance pass yet');});
  await check('balance passes through the real UI; lesson 41 becomes mastered and Continue unlocks',async()=>{
    await passLabThroughUi(p,'balance',1);
    const m=await mastery(p);assert.match(m,/Lesson mastered ✓/,'mastery line: '+m);
    const c=await continueBtn(p);assert.ok(c&&!c.disabled,'Continue unlocked after both labs: '+JSON.stringify(c));});
  await check('drafts stay separate: balance work did not change the dynamics draft',async()=>{
    const now=await p.evaluate(()=>localStorage.getItem('producer-academy-scorelab-v2:dynamics'));
    assert.equal(now,dynDraftAfterDyn,'dynamics draft unchanged');
    const keys=await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('producer-academy-scorelab-v2:')&&!k.endsWith(':archive')).sort());
    assert.deepEqual(keys,['producer-academy-scorelab-v2:balance','producer-academy-scorelab-v2:dynamics']);
    const labIds=await p.evaluate(()=>['dynamics','balance'].map(id=>JSON.parse(localStorage.getItem('producer-academy-scorelab-v2:'+id)).labId));
    assert.deepEqual(labIds,['dynamics','balance']);});
  await check('canonical evidence: one lab:dynamics and one lab:balance, both under lesson 41',async()=>{
    const ev=await p.evaluate(()=>AcademyState.loadCanonical(localStorage).state.evidence.filter(e=>e.method==='lab'&&e.outcome.pass===true).map(e=>({id:e.objectiveId,lesson:e.lessonId})));
    assert.deepEqual(ev.filter(e=>e.id==='lab:dynamics'&&e.lesson==='41').length,1,'lab:dynamics x1');
    assert.deepEqual(ev.filter(e=>e.id==='lab:balance'&&e.lesson==='41').length,1,'lab:balance x1');});
  await check('reload keeps lesson 41 mastered',async()=>{
    await p.reload();await p.goto(U+'#/lesson/'+LESSON);await p.reload();await p.waitForSelector('.stages');
    assert.match(await mastery(p),/Lesson mastered ✓/);});
  await check('no page or console errors',async()=>{assert.deepEqual(errs,[]);});
  await check('DEFECT: with both labs mounted, element ids are unique (labkit duplicates sl-* ids)',async()=>{
    await p.click('.stages >> text=Try');await p.waitForSelector('#practical-box-1 #sl-title');
    const dups=await p.evaluate(()=>{const c={};document.querySelectorAll('[id]').forEach(e=>c[e.id]=(c[e.id]||0)+1);return Object.keys(c).filter(k=>c[k]>1);});
    assert.deepEqual(dups,[],'duplicate ids on the lesson page: '+dups.join(', '));});
 }finally{await b.close();}
 console.log('\nlabs-multi: '+(total-failed.length)+'/'+total+' checks passed'+(failed.length?' (failed: '+failed.join('; ')+')':''));
 if(failed.length){console.log('labs-multi FAILED');process.exit(1);}
 console.log('labs-multi browser test passed');
})().catch(e=>{console.error(e);process.exit(1);});
