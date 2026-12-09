'use strict';
// T-30 negative paths in the canonical shell (lesson 10, roll lab), one fresh browser context per scenario:
//   N1 incomplete quiz form: unanswered questions give a message and no passing quiz evidence.
//   N2 incomplete lab: before a passing score the Submit receipt control is disabled and no lab evidence is written.
//   N3 incomplete reflection: a note under 20 characters does not satisfy the mastery rule (Needs: written note).
//   N4 stale mapping: a draft whose fixture signature no longer matches the lab is archived (not applied) and a fresh task starts.
//   N5 concurrent edit in a second tab: the second tab's edit reaches the first tab through the storage event; the first tab
//      resumes at the higher revision and its next edit builds on it (no lost revision).
//      N5b (same scenario, second phase): tab A misses the storage event (a capture-phase listener stops it), tab B saves two more
//      revisions, then A edits from its older copy. Compare-and-set: A must NOT overwrite the stored draft; its older copy is
//      archived, the newer draft is adopted with a notice, and A's next edit builds on the adopted revision.
// Run: (python3 -m http.server 8124 --bind 127.0.0.1 &) ; NODE_PATH=$(npm root -g) BASE=http://127.0.0.1:8124 node tests/browser/shell-negative.cjs
const assert=require('node:assert/strict');const path=require('path');const {chromium}=require('playwright');
const ROOT=path.join(__dirname,'../..');
const cur=require(path.join(ROOT,'curriculum.json')),C=require(path.join(ROOT,'app/data/course.json'));
const LV=require(path.join(ROOT,'app/academy/lesson-view.js')),EX=require(path.join(ROOT,'app/academy/exam.js'));
const BASE=process.env.BASE||'http://localhost:8124';const U=BASE+'/app/academy/index.html';
const LESSON='10',LAB='roll',BOX='#practical-box-0',DRAFT='producer-academy-scorelab-v2:'+LAB;
const by=Object.fromEntries(cur.map(l=>[l.id,l]));
const stageOf=id=>C.stages.find(s=>s.id===C.lessons[id].stageId);
function ancestors(stageId){const out=new Set();const walk=s=>(C.stages.find(x=>x.id===s).parents||[]).forEach(p=>{if(!out.has(p)){out.add(p);walk(p);}});walk(stageId);return[...out];}
function ownSpecs(id){const L=by[id],sig=LV.bankSig(L);
  return[{ev:{lessonId:id,objectiveId:id+':check',attemptId:'seed-quiz-'+id,method:'quiz',signature:sig,sigKey:'lesson:'+id,rubricVersion:'quiz-v1',itemVersion:sig,outcome:{pass:true,score:L.questions.length,total:L.questions.length}}},
    {ev:{lessonId:id,objectiveId:id+':practice',attemptId:'seed-practice-'+id,method:'practice',outcome:{pass:true,selfReported:true}}},
    {note:{target:id,text:'Seeded reflection for the browser test, long enough to count.'}}];}
function labSpecs(id){return(C.lessons[id].labs||[]).map(lb=>({ev:{lessonId:id,objectiveId:'lab:'+lb,attemptId:'seed-lab-'+lb,method:'lab',signature:'seed',sigKey:'lab:'+lb,rubricVersion:'seed',outcome:{pass:true,status:'passed',total:100}}}));}
function examSpec(stageId){const st=C.stages.find(s=>s.id===stageId),sig=EX.bankSignature(st,cur);
  return{ev:{objectiveId:'exam:'+stageId,attemptId:'seed-exam-'+stageId,method:'exam',signature:sig,sigKey:'exam:'+stageId,rubricVersion:'exam-v1',itemVersion:sig,outcome:{pass:true,score:1,total:1,percent:100,coverage:{}}}};}
// Prerequisites of lesson 10 only (its own quiz, practice, lab and note are left for the scenario).
function prereqSpecs(lessonId){const sid=C.lessons[lessonId].stageId,anc=ancestors(sid),ids=[];
  anc.forEach(s=>C.stages.find(x=>x.id===s).legacyIds.forEach(i=>ids.push(i)));
  const own=stageOf(lessonId).legacyIds;ids.push(...own.slice(0,own.indexOf(lessonId)));
  return[...ids.flatMap(i=>[...ownSpecs(i),...labSpecs(i)]),...anc.map(examSpec)];}
async function seed(p,specs){const r=await p.evaluate(specs=>{const items=specs.map(s=>s.note?AcademyState.makeNote(s.note.target,s.note.text):AcademyState.makeEvidence(s.ev));return AcademyState.appendItems(localStorage,items,AcademyShell.opts());},specs);
  assert.ok(r&&r.ok!==false,'seed committed: '+JSON.stringify(r));}
async function openTry(p){await p.goto(U+'#/lesson/'+LESSON);await p.reload();await p.waitForSelector('.stages');
  await p.click('.stages >> text=Try');await p.waitForSelector(BOX+' [id^="sl-title-"]');}
async function labEvidence(p){return p.evaluate(id=>AcademyState.loadCanonical(localStorage).state.evidence.filter(e=>e.objectiveId==='lab:'+id).length,LAB);}
async function draftRev(p){return p.evaluate(k=>{const d=localStorage.getItem(k);return d?JSON.parse(d).revision:null;},DRAFT);}

const scenarios={
 async 'N1 incomplete quiz form gives a message and no passing quiz evidence'(ctx){
   const p=await ctx.newPage();await p.goto(U);await p.waitForSelector('#outline .item',{state:'attached'});
   await seed(p,prereqSpecs(LESSON));
   await p.goto(U+'#/lesson/'+LESSON);await p.reload();await p.waitForSelector('.stages');
   await p.click('.stages >> text=Check');await p.waitForSelector('#qf');
   await p.click('#qf button[type=submit]');
   assert.match(await p.textContent('#qr'),/\d\/\d+\./,'score line shown for incomplete form');
   assert.ok((await p.locator('#qf .fb.bad').count())>0||(await p.textContent('#qf')).includes('Not answered.'),'unanswered questions flagged');
   assert.ok((await p.textContent('#qf')).includes('Not answered.'),'message "Not answered." shown');
   const passing=await p.evaluate(()=>AcademyState.loadCanonical(localStorage).state.evidence.filter(e=>e.lessonId==='10'&&e.method==='quiz'&&e.outcome.pass===true).length);
   assert.equal(passing,0,'no passing quiz evidence for lesson 10');
   assert.doesNotMatch(await p.textContent('.mastery'),/Lesson mastered/);
 },
 async 'N2 incomplete lab: Submit receipt stays disabled and no lab evidence is written'(ctx){
   const p=await ctx.newPage();await p.goto(U);await p.waitForSelector('#outline .item',{state:'attached'});
   await seed(p,prereqSpecs(LESSON));
   await openTry(p);
   await p.click(BOX+' [id^="sl-score-"]');
   await p.waitForFunction(b=>/Result: /.test((document.querySelector(b+' [id^="sl-results-"]')||{}).textContent||''),BOX,{timeout:5000});
   assert.match(await p.textContent(BOX+' [id^="sl-results-"]'),/needs-work|unscorable/,'default state does not pass');
   assert.ok(await p.isDisabled(BOX+' [id^="sl-submit-"]'),'Submit receipt is disabled');
   assert.equal(await labEvidence(p),0,'no lab evidence written');
   assert.match(await p.textContent('[data-lab-state="'+LAB+'"]'),/not yet passed|Goal and constraints/i,'Try card still says not passed');
 },
 async 'N3 a reflection under 20 characters does not count toward mastery'(ctx){
   const p=await ctx.newPage();await p.goto(U);await p.waitForSelector('#outline .item',{state:'attached'});
   await seed(p,prereqSpecs(LESSON));
   await seed(p,ownSpecs(LESSON).filter(s=>s.ev&&s.ev.method==='quiz'||s.ev&&s.ev.method==='practice'));
   await p.goto(U+'#/lesson/'+LESSON);await p.reload();await p.waitForSelector('.stages');
   await p.click('.stages >> text=Reflect');await p.waitForSelector('#note');
   await p.fill('#note','too short');
   assert.match(await p.textContent('.mastery'),/written note/,'mastery still needs the note');
   await p.fill('#note','now a reflection that is clearly more than twenty characters');
   // the note is saved after a 700 ms debounce and then the status line is refreshed
   await p.waitForFunction(()=>!/written note/.test(document.querySelector('.mastery').textContent),null,{timeout:5000});
   const after=await p.textContent('.mastery');assert.match(after,/required lab/,'note satisfied; only the lab remains: '+after);
 },
 async 'N4 stale mapping: a draft with a mismatched fixture signature is archived and a fresh task starts'(ctx){
   const p=await ctx.newPage();await p.goto(U);await p.waitForSelector('#outline .item',{state:'attached'});
   await seed(p,prereqSpecs(LESSON));
   // a real draft from the kit, then its fixture signature is changed to one this lab version does not produce
   await p.evaluate(([id,key])=>{const d=ScoreLabKit.get(id);const ld=ScoreLabKit.load(d,localStorage);const s=ld.session;ScoreLabKit.edit(d,s,{type:'set',notes:[{step:0,pitch:60,len:16}]});ScoreLabKit.save(d,s,localStorage);
     const raw=JSON.parse(localStorage.getItem(key));raw.fixtureSig='roll:stale-signature';localStorage.setItem(key,JSON.stringify(raw));},[LAB,DRAFT]);
   await openTry(p);
   await p.waitForFunction(b=>/archived/.test((document.querySelector(b+' [id^="sl-notice-"]')||{}).textContent||''),BOX,{timeout:5000});
   assert.match(await p.textContent(BOX+' [id^="sl-notice-"]'),/did not match this lab version, so it was archived/);
   const archive=await p.evaluate(k=>JSON.parse(localStorage.getItem(k+':archive')||'[]'),DRAFT);
   assert.equal(archive.length,1,'one archived draft');
   assert.match(archive[0].reason,/fixture signature/,'archive reason names the fixture signature');
   assert.equal(await draftRev(p),null,'the stale draft is no longer stored under the live key');
   assert.equal(await labEvidence(p),0,'the stale draft did not produce lab evidence');
 },
 async 'N5 concurrent edit in a second tab reaches the first tab; the higher revision is kept'(ctx){
   // Init script (runs before page scripts): storage listeners can be switched off per page with window.__blockStorage.
   await ctx.addInitScript(()=>{const add=window.addEventListener.bind(window);window.addEventListener=(t,f,o)=>t==='storage'?add(t,e=>{if(!window.__blockStorage)f(e);},o):add(t,f,o);});
   const a=await ctx.newPage();await a.goto(U);await a.waitForSelector('#outline .item',{state:'attached'});
   await seed(a,prereqSpecs(LESSON));
   await openTry(a);
   const bTab=await ctx.newPage();await bTab.goto(U+'#/lesson/'+LESSON);await bTab.waitForSelector('.stages');
   await bTab.click('.stages >> text=Try');await bTab.waitForSelector(BOX+' [id^="sl-title-"]');
   // second tab: two real edits through its own control buttons
   // roll grid cells dispatch edits (the Bar buttons only change the view)
   const btn=bTab.locator(BOX+' [id^="sl-controls-"] button:not([disabled])').filter({hasNotText:/^Bar /});
   assert.ok(await btn.count()>=2,'roll lab has editable buttons');
   await btn.nth(0).click();await btn.nth(1).click();
   const revB=await draftRev(bTab);assert.ok(revB>=2,'second tab wrote revision '+revB);
   // first tab: the storage event redraws the lesson and the lab resumes the newer draft
   await a.waitForFunction(([b,r])=>new RegExp('Resumed your last draft \\(revision '+r+'\\)').test((document.querySelector(b+' [id^="sl-notice-"]')||{}).textContent||''),[BOX,revB],{timeout:5000});
   // first tab then edits: it must build on revision revB, not overwrite it
   await a.locator(BOX+' [id^="sl-controls-"] button:not([disabled])').filter({hasNotText:/^Bar /}).nth(2).click();
   const revA=await draftRev(a);
   assert.equal(revA,revB+1,'first tab edit builds on the newer revision (stored '+revA+', expected '+(revB+1)+')');
   const kept=await a.evaluate(k=>JSON.parse(localStorage.getItem(k)).session.state,DRAFT);
   assert.equal(kept.revision,revB+1);
   // N5b: tab A ignores storage events (as if they were missed); tab B then saves two newer revisions.
   await a.evaluate(()=>{window.__blockStorage=true;});
   await bTab.locator(BOX+' [id^="sl-controls-"] button:not([disabled])').filter({hasNotText:/^Bar /}).nth(0).click();
   await bTab.locator(BOX+' [id^="sl-controls-"] button:not([disabled])').filter({hasNotText:/^Bar /}).nth(1).click();
   const revB2=await draftRev(bTab);assert.equal(revB2,revB+3,'second tab wrote two more revisions (stored '+revB2+')');
   // tab A edits from its older copy (revision revB+1 -> revB+2): this must be refused, not written over the newer draft
   await a.locator(BOX+' [id^="sl-controls-"] button:not([disabled])').filter({hasNotText:/^Bar /}).nth(3).click();
   assert.equal(await draftRev(a),revB2,'stored draft (revision '+revB2+') was not overwritten by the older tab');
   await a.waitForFunction(([b,r])=>new RegExp('Another tab saved a newer draft \\(revision '+r+'\\)').test((document.querySelector(b+' [id^="sl-notice-"]')||{}).textContent||''),[BOX,revB2],{timeout:5000});
   const arch=await a.evaluate(k=>JSON.parse(localStorage.getItem(k+':archive')||'[]'),DRAFT);
   assert.ok(arch.length>=1,'older copy archived');
   assert.equal(JSON.parse(arch[arch.length-1].raw).session.state.revision,revB+2,'archived copy is the older revision (revB+2)');
   assert.match(await a.textContent(BOX+' [id^="sl-notice-"]'),/archived and not applied/);
   // the adopted draft is what tab A now shows and builds on
   await a.locator(BOX+' [id^="sl-controls-"] button:not([disabled])').filter({hasNotText:/^Bar /}).nth(4).click();
   assert.equal(await draftRev(a),revB2+1,'tab A edit after adoption builds on revision '+revB2);
 },
};

(async()=>{const b=await chromium.launch();let failed=[];let n=0;
 try{
  for(const [name,fn] of Object.entries(scenarios)){n++;const ctx=await b.newContext({viewport:{width:1280,height:800}});
    const errs=[];
    try{await fn(ctx);console.log('ok - '+name);}
    catch(e){failed.push(name);console.log('FAIL - '+name+' | '+String(e&&e.message||e).split('\n')[0]);}
    finally{await ctx.close();}
  }
 }finally{await b.close();}
 console.log('\nshell-negative: '+(n-failed.length)+'/'+n+' scenarios passed');
 if(failed.length){console.log('shell-negative FAILED: '+failed.join('; '));process.exit(1);}
 console.log('shell-negative browser test passed');
})().catch(e=>{console.error(e);process.exit(1);});
