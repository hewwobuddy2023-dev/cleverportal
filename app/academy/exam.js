'use strict';
/* Producer Academy stage exam (UMD). Pure helpers are node-testable; mount() needs a DOM.
   Rules: pass = >=85% overall AND >=50% correct in EVERY lesson of the stage (a global average must not hide a missing competency).
   Objective rule (only when mount gets `itemMap`): every objective that has >=1 item in the exam bank must be demonstrated, i.e. at least
   one item for it answered correctly. Objective of an item comes from app/data/item-map.json (itemId L<lesson>-C<nn> / L<lesson>-X<nn>).
   Without `itemMap` the grade is the per-lesson rule only (legacy behaviour, rubricVersion 'exam-v1'); with it, rubricVersion 'exam-v2'.
   Timer = max(12, items) minutes, wall-clock deadline persisted in the draft so it keeps running while the page is closed.
   Draft store key: producer-academy-exam-draft-v1 -> {v:1, drafts:{'<stageId>|<bankSig>':draft}, archive:[...]}.

   WIRING (for the shell owner; this file does not edit shell.js):
     - Load app/data/item-map.json in the shell and pass it as `itemMap` to ExamView.mount(el,{...,itemMap}). Pass the whole JSON
       document or a plain {itemId: objectiveId} object; both are accepted (see objectiveIndex). Omit it to keep legacy grading.
     - Exam evidence (method 'exam', objectiveId 'exam:'+stageId, sigKey 'exam:'+stageId) carries outcome.unmetObjectives
       [{objectiveId,lessonId}], outcome.demonstrated [objectiveId], outcome.objectiveMode 'item'|'lesson'. Passing evidence is
       outcome.pass===true; examStatus() reads it, so the existing shell check needs no change.
     - ExamView.statusFor(stageId, evidence, sig) -> {state:'none'|'failed'|'passed', score (percent|null), at (ms|null), reason?}
       for the shell's status badge. Pass sig = ExamView.bankSignature(stage, lessons, itemMeta); omit it to ignore staleness.
     - T-07 (approval/version): load app/data/item-meta.json in the shell and pass it as `itemMeta` to ExamView.mount AND to
       bankSignature (the same document, the same allowUnreviewed). ONE-LINE CHANGE for shell.js, not made here: wherever the shell
       builds the exam sig, change `ExamView.bankSignature(stage, lessons)` to `ExamView.bankSignature(stage, lessons, itemMeta)`
       and add `itemMeta` to the mount options next to `itemMap`. Without itemMeta the signature is the legacy one (unchanged).
       Only items with approval 'approved', or 'unreviewed' while allowUnreviewed is not false, count; others are excluded.
       Any approval or version change alters the signature, so it archives a stale draft and makes a stale pass 'stale-signature'.
     - ReviewQueue (app/academy/review.js) reads the same evidence; see the wiring note at the top of that file. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.ExamView=factory();})(typeof self!=='undefined'?self:this,function(){
const DRAFT_KEY='producer-academy-exam-draft-v1',PASS_PCT=85,LESSON_MIN_PCT=50,ARCHIVE_MAX=20;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function hash(str){let h=2166136261;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}return h.toString(16);}
function rng(seed){let a=(seed>>>0)||1;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
function shuffle(arr,seed){const r=rng(seed),a=arr.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}

/* ---- bank ---- */
function lessonList(stage,lessons){const m=Array.isArray(lessons)?Object.fromEntries(lessons.map(l=>[l.id,l])):(lessons||{});return(stage.legacyIds||[]).map(id=>m[id]).filter(Boolean);}
/* item-map ids: lesson check i (0-based) -> L<lesson>-C<i+1>, exam-only item -> L<lesson>-X<i+1> (build-course.mjs). */
const itemIdOf=(lessonId,i,exam)=>'L'+lessonId+(exam?'-X':'-C')+String(i+1).padStart(2,'0');
/* Accepts the item-map.json document ({items:[{itemId,objectiveId}]}), an array of such records, or a plain {itemId: objectiveId} object.
   Returns {itemId: objectiveId} or null when no map was given. */
function objectiveIndex(itemMap){if(!itemMap)return null;const out={};
  if(Array.isArray(itemMap)||Array.isArray(itemMap.items)){(Array.isArray(itemMap)?itemMap:itemMap.items).forEach(r=>{if(r&&r.itemId&&r.objectiveId)out[r.itemId]=String(r.objectiveId);});return out;}
  Object.keys(itemMap).forEach(k=>{const v=itemMap[k];if(typeof v==='string')out[k]=v;else if(v&&typeof v.objectiveId==='string')out[k]=v.objectiveId;});
  return out;}
/* idx (from objectiveIndex) given: each item's objectives = [its mapped objective] and mapped=true/false. Without idx: legacy, the lesson's objectives. */
/* T-07 item metadata (app/data/item-meta.json). Accepts the document ({items:[{itemId,version,approval}]}), an array of such records,
   or a plain {itemId: {version, approval}} object. Returns {itemId: {version, approval}} or null when no metadata was given. */
function metaIndex(itemMeta){if(!itemMeta)return null;const out={},put=(id,v)=>{out[id]={version:v.version==null?null:v.version,approval:v.approval==null?null:String(v.approval)};};
  if(Array.isArray(itemMeta)||Array.isArray(itemMeta.items)){(Array.isArray(itemMeta)?itemMeta:itemMeta.items).forEach(r=>{if(r&&r.itemId)put(r.itemId,r);});return out;}
  Object.keys(itemMeta).forEach(k=>{const v=itemMeta[k];if(v&&typeof v==='object')put(k,v);});
  return out;}
/* An item counts only when approved, or unreviewed while allowUnreviewed is not false (default true, so today's exams are not blocked). */
const eligibleApproval=(a,allowUnreviewed)=>a==='approved'||(allowUnreviewed!==false&&a==='unreviewed');
/* idx: objective index (objectiveIndex). meta: metaIndex result. Every item is returned; `eligible` says whether it counts in an exam built with allowUnreviewed. */
function bankItems(stage,lessons,idx,meta,allowUnreviewed){const out=[];
  const mk=(l,q,i,exam,lessonObjs)=>{const itemId=itemIdOf(l.id,i,exam),mt=meta?(meta[itemId]||{version:null,approval:null}):null;
    const base={key:l.id+(exam?'-exam-':'-')+i,lesson:l.id,exam,itemId,q:q.q,correct:q.correct,options:q.options.slice(),explanation:q.explanation||'',
      version:mt?mt.version:null,approval:mt?mt.approval:null,eligible:!mt||eligibleApproval(mt.approval,allowUnreviewed)};
    if(!idx)return Object.assign(base,{objectives:lessonObjs,mapped:false});const o=idx[itemId];return Object.assign(base,{objectives:o?[o]:[],mapped:!!o});};
  lessonList(stage,lessons).forEach(l=>{const obj=(l.objectives||[]).map(o=>typeof o==='string'?o:o.id);
    (l.questions||[]).forEach((q,i)=>out.push(mk(l,q,i,false,obj)));
    (l.examQuestions||[]).forEach((q,i)=>out.push(mk(l,q,i,true,obj)));});
  return out;}
/* Signature of the whole bank (every item, eligible or not). With itemMeta the version and approval of each item are part of it, so an
   approval or version change yields a new signature; without itemMeta the legacy signature is returned unchanged. */
function bankSignature(stage,lessons,itemMeta,opts){const m=metaIndex(itemMeta),b=bankItems(stage,lessons,null,m,opts&&opts.allowUnreviewed);
  const base=b.length+':'+hash(b.map(x=>x.q+'|'+x.correct+'|'+x.options.join('/')+(m?'|'+x.itemId+'|v'+x.version+'|'+x.approval:'')).join('~'));
  return m?base+(opts&&opts.allowUnreviewed===false?'|au0':'|au1'):base;}
function minutesFor(n){return Math.max(12,n);}
/* T-08 small-bank policy. A bank of fewer than SMALL_BANK items is 'small'. Its pass requires every question when the 85% rule needs all of
   them ((n-1) correct fails). A small bank that does not require every question (7 items: 6/7 passes) gets no 'every question' statement. */
const SMALL_BANK=8,SMALL_BANK_PHRASE='Small bank: pass requires every question';
function smallBankPolicy(n){return{n,small:n<SMALL_BANK,requiresEvery:n>0&&(n-1)*100<PASS_PCT*n,minutes:minutesFor(n)};}

/* ---- attempt / grade ---- */
function buildAttempt(bank,seed){seed=seed>>>0;
  const items=shuffle(bank,seed).map(x=>({key:x.key,lesson:x.lesson,itemId:x.itemId||null,q:x.q,options:shuffle(x.options,(seed^parseInt(hash(x.key),16))>>>0),correct:x.correct,explanation:x.explanation,objectives:x.objectives||[]}));
  return{seed,items,minutes:minutesFor(items.length),objectiveMode:bank.some(b=>b.mapped)?'item':'lesson'};}
/* ---- stage forms (T-23 retake variants) ----
   formSize (mount option; absent = the whole bank, the historical behaviour). A form keeps a quota of items per lesson (proportional to the
   bank, never below one item per mapped objective of that lesson) so every form tests the same lessons and objectives. Within a lesson each
   mapped objective keeps at least one item. Where the bank holds more items than a form needs, items that were in the last submitted form are
   drawn last; where it does not, the form is the same items and only the order changes (buildAttempt's seed). */
function formSizeFor(bank,size){if(!size||size>=bank.length)return bank.length;const per={};
  bank.forEach(x=>{const g=per[x.lesson]||(per[x.lesson]={objs:new Set()});if(x.objectives&&x.objectives[0])g.objs.add(x.objectives[0]);});
  const min=Object.values(per).reduce((a,g)=>a+Math.max(1,g.objs.size),0);return Math.min(bank.length,Math.max(size,min));}
function drawForm(bank,seed,size,avoidKeys){const n=formSizeFor(bank,size);if(n>=bank.length)return bank.slice();
  const avoid=new Set(avoidKeys||[]),lessons=[],byL={};
  bank.forEach(x=>{if(!byL[x.lesson]){byL[x.lesson]=[];lessons.push(x.lesson);}byL[x.lesson].push(x);});
  const quota={};lessons.forEach(L=>{quota[L]=Math.max(1,new Set(byL[L].map(x=>x.objectives&&x.objectives[0]).filter(Boolean)).size);});
  let spare=n-lessons.reduce((a,L)=>a+quota[L],0);
  while(spare>0){let best=null;lessons.forEach(L=>{const slack=byL[L].length-quota[L];if(slack>0&&(best===null||slack>byL[best].length-quota[best]))best=L;});if(best===null)break;quota[best]++;spare--;}
  const picked=new Set();
  lessons.forEach((L,li)=>{const ordered=shuffle(byL[L],(seed+0x9E37*(li+1))>>>0).sort((a,b)=>(avoid.has(a.key)?1:0)-(avoid.has(b.key)?1:0));
    /* one item per mapped objective first; then fill by (seen-in-last-form, items of the same objective already taken), so that
       a retake can still find an unseen item for each objective when the bank has one. */
    const take=[],cnt={},total={};const oOf=x=>x.objectives&&x.objectives[0];
    ordered.forEach(x=>{const o=oOf(x);if(o)total[o]=(total[o]||0)+1;});
    ordered.forEach(x=>{const o=oOf(x);if(o&&!cnt[o]){cnt[o]=1;take.push(x);}});
    while(take.length<quota[L]){let best=null,bk=null;
      ordered.forEach(x=>{if(take.includes(x))return;const o=oOf(x),k=[avoid.has(x.key)?1:0,o?(cnt[o]||0)/total[o]:0];
        if(!best||k[0]<bk[0]||(k[0]===bk[0]&&k[1]<bk[1])){best=x;bk=k;}});
      if(!best)break;take.push(best);if(oOf(best))cnt[oOf(best)]=(cnt[oOf(best)]||0)+1;}
    take.forEach(x=>picked.add(x.key));});
  return bank.filter(x=>picked.has(x.key));}
function nextSeed(prev,now){let s=((now==null?Date.now():now)^Math.imul((prev>>>0)+1,2654435761))>>>0;if(s===(prev>>>0))s=(s+1)>>>0;return s||1;}
/* answers: {itemKey: chosenOption}. */
/* objectiveMode 'item' (attempt built from an item-mapped bank): every objective with >=1 item in the attempt must have >=1 correct answer.
   objectiveMode 'lesson' (legacy): no objective requirement; byObjective is still reported. Unmapped items (item mode) count toward
   overall and lesson coverage, and are reported in unmappedItems. */
function grade(attempt,answers){answers=answers||{};const items=attempt.items,total=items.length,mode=attempt.objectiveMode||'lesson';
  const by={},obj={},lessonOf={};let score=0;
  items.forEach(it=>{const ok=answers[it.key]===it.correct;if(ok)score++;
    const b=by[it.lesson]||(by[it.lesson]={lessonId:it.lesson,right:0,total:0});b.total++;if(ok)b.right++;
    (it.objectives||[]).forEach(o=>{const c=obj[o]||(obj[o]={objectiveId:o,right:0,total:0});c.total++;if(ok)c.right++;if(!lessonOf[o])lessonOf[o]=it.lesson;});});
  Object.values(by).forEach(b=>{b.percent=b.total?Math.round(b.right/b.total*1000)/10:0;b.covered=b.total>0&&b.right*100>=LESSON_MIN_PCT*b.total;});
  Object.values(obj).forEach(c=>{c.percent=c.total?Math.round(c.right/c.total*1000)/10:0;c.covered=c.total>0&&c.right*100>=LESSON_MIN_PCT*c.total;c.demonstrated=c.right>=1;});
  const overall=total>0&&score*100>=PASS_PCT*total,coverageOk=Object.values(by).every(b=>b.covered);
  const required=mode==='item'?Object.keys(obj).filter(o=>obj[o].total>0):[];
  const unmetObjectives=required.filter(o=>!obj[o].demonstrated).map(o=>({objectiveId:o,lessonId:lessonOf[o]||null}));
  const demonstrated=required.filter(o=>obj[o].demonstrated);
  const objectivesOk=unmetObjectives.length===0,passed=overall&&coverageOk&&objectivesOk;
  const unmappedItems=mode==='item'?items.filter(it=>!(it.objectives||[]).length).length:0;
  const missed=items.filter(it=>answers[it.key]!==it.correct).map(it=>({key:it.key,lesson:it.lesson,q:it.q,chosen:answers[it.key]==null?null:answers[it.key],correct:it.correct,explanation:it.explanation}));
  const remediation=passed?[]:Object.values(by).filter(b=>b.right<b.total).map(b=>{const m=missed.filter(x=>x.lesson===b.lessonId);const below=!b.covered;
    const objs=unmetObjectives.filter(u=>u.lessonId===b.lessonId).map(u=>u.objectiveId);
    return{lessonId:b.lessonId,missed:m.length,total:b.total,belowCoverage:below,objectives:objs,
      text:(below?'Competency gap: only '+b.right+' of '+b.total+' correct (at least half is required in every lesson). ':'Missed '+m.length+' of '+b.total+'. ')+
        (objs.length?'Objective not yet shown: '+objs.join(', ')+' (needs one correct answer). ':'')+(below||objs.length?'Re-pass this lesson check, then retake.':'Review this lesson before you retake; no re-pass is needed at 50% or more.')};})
    .sort((a,b)=>(b.belowCoverage-a.belowCoverage)||(b.missed-a.missed)||a.lessonId.localeCompare(b.lessonId));
  return{score,total,percent:total?Math.round(score/total*1000)/10:0,passed,overallOk:overall,coverageOk,objectiveMode:mode,objectivesOk,
    unmetObjectives,demonstrated,unmappedItems,byLesson:by,byObjective:obj,missed,remediation};}

/* ---- drafts ---- */
const dkey=(stageId,sig)=>stageId+'|'+sig;
function emptyStore(){return{v:1,drafts:{},archive:[]};}
function readStore(st){try{const j=JSON.parse(st.getItem(DRAFT_KEY)||'null');if(j&&j.v===1&&j.drafts&&Array.isArray(j.archive))return j;}catch(e){}return emptyStore();}
function writeStore(st,s){try{st.setItem(DRAFT_KEY,JSON.stringify(s));return true;}catch(e){return false;}}
/* Archive (never resume) any draft of this stage whose bank signature differs from the current one. Pure on the store object. */
function resolveDraft(store,stageId,sig,now){const s=JSON.parse(JSON.stringify(store)),arch=[];
  Object.keys(s.drafts).forEach(k=>{const d=s.drafts[k];if(d.stageId===stageId&&d.sig!==sig){s.archive.push(Object.assign({},d,{archivedAt:now==null?Date.now():now,archiveReason:'bank-changed'}));delete s.drafts[k];arch.push(d);}});
  s.archive=s.archive.slice(-ARCHIVE_MAX);
  return{store:s,draft:s.drafts[dkey(stageId,sig)]||null,archived:arch};}
function newDraft(stage,sig,bankLen,seed,now){return{stageId:stage.id,sig,seed:seed>>>0,startedAt:now,deadline:now+minutesFor(bankLen)*60000,answers:{},flags:{},idx:0};}
/* ---- timer ---- */
function timeState(d,now){const rem=Math.max(0,d.deadline-now);return{remainingMs:rem,expired:now>=d.deadline};}
/* returns 5 or 1 when the remaining time crossed that minute mark between two ticks, else 0 (polite announcements only at 5 and 1 minutes). */
function announceMark(prevMs,remMs){for(const m of[1,5])if(prevMs>m*60000&&remMs<=m*60000&&remMs>0)return m;return 0;}
function fmt(ms){const s=Math.ceil(ms/1000),m=Math.floor(s/60);return m+':'+String(s%60).padStart(2,'0');}

/* ---- evidence-derived status (pure) ----
   lastExam: latest exam evidence for the CURRENT bank signature. Evidence is append-only; 'at' orders attempts.
   examStatus: {last, passed, lock}. Retake lock rule (only while the stage is not yet passed and the last attempt failed):
     a lesson is LOCKED when its coverage is below LESSON_MIN_PCT (50%) or it has an objective not yet shown (item mode).
     A locked lesson's knowledge check must be re-passed (quiz pass with the current lesson bank, recorded AFTER the failed attempt).
     A failure with every lesson at 50% or more and every objective shown locks nothing: the learner may retake after reviewing
     the weakest lessons (weakestLessons; advisory, shown in the results text). */
const goodEv=(e,stageId,sig)=>e&&e.method==='exam'&&e.objectiveId==='exam:'+stageId&&e.signature===sig&&!e.recheck&&e.outcome&&typeof e.outcome==='object';
function lastExam(evidence,stageId,sig){const l=(evidence||[]).filter(e=>goodEv(e,stageId,sig));l.sort((a,b)=>(a.at||0)-(b.at||0));return l.length?l[l.length-1]:null;}
function examStatus(evidence,stageId,sig,sigOf){evidence=evidence||[];const last=lastExam(evidence,stageId,sig),passed=evidence.some(e=>goodEv(e,stageId,sig)&&e.outcome.pass===true);
  let lock=null;
  if(last&&!passed&&last.outcome.pass!==true){const cov=last.outcome.coverage||{};let need=Object.keys(cov).filter(id=>cov[id]<LESSON_MIN_PCT);
    (last.outcome.unmetObjectives||[]).forEach(u=>{if(u&&u.lessonId&&!need.includes(u.lessonId))need.push(u.lessonId);});
    if(need.length){const repassed=id=>evidence.some(e=>e.method==='quiz'&&e.lessonId===id&&e.outcome&&e.outcome.pass===true&&!e.recheck&&(!sigOf||e.signature===sigOf(id))&&(e.at||0)>(last.at||0));
      const pending=need.filter(id=>!repassed(id)),done=need.filter(repassed);if(pending.length)lock={pending,done,since:last.at||0};}}
  return{last,passed,lock};}
/* Lessons to review first before a retake that is not locked: lowest coverage first (ties by id), lessons already at 100% left out.
   coverage: {lessonId: percent}. Advisory only; it never locks anything. */
function weakestLessons(coverage,n){return Object.keys(coverage||{}).map(id=>({lessonId:id,percent:coverage[id]})).filter(x=>x.percent<100)
  .sort((a,b)=>(a.percent-b.percent)||a.lessonId.localeCompare(b.lessonId)).slice(0,n==null?2:n);}
/* Shell status badge. sig (current bank signature) optional: when given, evidence with another signature is stale and ignored
   (state 'none', reason 'stale-signature'). A persisted pass stays 'passed' even if a later retake failed (retakes are allowed).
   score = percent (0-100) of the relevant attempt. */
function statusFor(stageId,evidence,sig){
  const all=(evidence||[]).filter(e=>e&&e.method==='exam'&&e.objectiveId==='exam:'+stageId&&e.outcome&&typeof e.outcome==='object'&&!e.recheck);
  const cur=sig==null?all:all.filter(e=>e.signature===sig);
  const byAt=(a,b)=>(a.at||0)-(b.at||0);
  const pct=e=>e.outcome.percent!=null?e.outcome.percent:(e.outcome.total?Math.round(e.outcome.score/e.outcome.total*1000)/10:null);
  if(!cur.length)return sig!=null&&all.length?{state:'none',score:null,at:null,reason:'stale-signature'}:{state:'none',score:null,at:null};
  const passing=cur.filter(e=>e.outcome.pass===true).sort(byAt);
  if(passing.length){const p=passing[passing.length-1];return{state:'passed',score:pct(p),at:p.at||null};}
  const l=cur.slice().sort(byAt).pop();return{state:'failed',score:pct(l),at:l.at||null};}

const api={lastExam,examStatus,weakestLessons,statusFor,DRAFT_KEY,PASS_PCT,LESSON_MIN_PCT,bankItems,bankSignature,objectiveIndex,metaIndex,eligibleApproval,itemIdOf,minutesFor,smallBankPolicy,SMALL_BANK,SMALL_BANK_PHRASE,buildAttempt,formSizeFor,drawForm,nextSeed,grade,readStore,writeStore,resolveDraft,newDraft,timeState,announceMark,fmt,shuffle,esc};
if(typeof document==='undefined')return api;

/* ---- UI ---- */
/* opts: {stage, lessons, evidenceApi:{makeEvidence(o), append(items)}, onDone(result), storage?, now?(), titles?:{id:title},
   evidence?():array (canonical evidence, enables last-result card + retake lock), sigOf?(lessonId):string (current quiz bank signature),
   itemMap?: app/data/item-map.json document (or {itemId:objectiveId}); enables the per-objective rule;
   itemMeta?: app/data/item-meta.json document (T-07); its version and approval enter the bank signature, and only eligible items count;
   allowUnreviewed?: default true; false excludes 'unreviewed' items (only 'approved' count);
   formSize?: items per attempt (T-23). Absent: every attempt is the whole bank (new order per retake). Smaller: each attempt is a form
   drawn by drawForm, and a retake avoids the items of the last submitted form where the bank allows.} */
function mount(el,o){
  const st=o.storage||localStorage,now=o.now||Date.now,stage=o.stage,allowU=o.allowUnreviewed!==false;
  const lessons=lessonList(stage,o.lessons),bank=bankItems(stage,o.lessons,objectiveIndex(o.itemMap),metaIndex(o.itemMeta),allowU).filter(x=>x.eligible),
    sig=bankSignature(stage,o.lessons,o.itemMeta,{allowUnreviewed:allowU}),smallPol=smallBankPolicy(bank.length);
  const formN=o.formSize||0,planN=formSizeFor(bank,formN);
  const itemMode=bank.some(b=>b.mapped);
  const title=id=>(o.titles&&o.titles[id])||((lessons.find(l=>l.id===id)||{}).title)||('Lesson '+id);
  let draft=null,attempt=null,tick=0,prevRem=Infinity,review=false,confirmSubmit=false,notice='',first=true;
  const status=()=>o.evidence?examStatus(o.evidence(),stage.id,sig,o.sigOf):{last:null,passed:false,lock:null};
  /* A stored form (draft.form = item keys, set only when the form is smaller than the bank) is rebuilt from the bank; no form = whole bank. */
  function attemptFor(d){const keys=d.form?new Set(d.form):null;return buildAttempt(keys?bank.filter(x=>keys.has(x.key)):bank,d.seed);}
  function load(){const r=resolveDraft(readStore(st),stage.id,sig,now());if(r.archived.length){writeStore(st,r.store);notice='An earlier unfinished attempt used a different version of the question bank, so it was archived and not resumed.';}
    draft=r.draft;attempt=draft?attemptFor(draft):null;}
  function save(){const s=readStore(st);s.drafts[dkey(stage.id,sig)]=draft;if(!writeStore(st,s)){const m=el.querySelector('#ex-save');if(m)m.textContent='Could not save on this device. Do not close the page.';}}
  function drop(){const s=readStore(st);delete s.drafts[dkey(stage.id,sig)];writeStore(st,s);}
  const stop=()=>{clearInterval(tick);tick=0;};
  function setHead(h){const x=el.querySelector('h1');if(x){x.tabIndex=-1;x.focus();}}
  function lastSubmitted(){const a=readStore(st).archive.filter(x=>x.stageId===stage.id&&x.archiveReason==='submitted'&&x.sig===sig);return a.length?a[a.length-1]:null;}
  function lockHtml(lk){return `<div class="callout ex-lock" role="status"><p><b>Retake locked.</b> Re-pass the knowledge check for ${lk.pending.length===1?'this lesson':'these lessons'} first, then come back (your new check pass is recorded after the failed exam):</p><ul>${lk.pending.map(id=>`<li><a href="#/lesson/${esc(id)}">${esc(title(id))}</a></li>`).join('')}</ul></div>`;}
  function lastCard(sta){const l=sta.last;if(!l)return'';const out=l.outcome,cov=out.coverage||{};
    return `<article class="ex-last" aria-labelledby="ex-lh"><h2 id="ex-lh">Your last result: ${sta.passed?'passed':(out.pass?'passed':'not passed yet')}</h2><p>${esc(out.score)}/${esc(out.total)} (${esc(out.percent)}%)${l.at?' on '+esc(new Date(l.at).toLocaleDateString()):''}.${sta.passed?' This stage exam is complete; you may still retake it.':''}</p><ul>${Object.keys(cov).map(id=>`<li><a href="#/lesson/${esc(id)}">${esc(title(id))}</a>: ${esc(cov[id])}%</li>`).join('')}</ul></article>`;}
  function briefing(){stop();load();if(first){first=false;if(!draft){const s=lastSubmitted();if(s){attempt=attemptFor(s);return results(grade(attempt,s.answers||{}),false,s.archivedAt);}}}
    const sta=status(),lk=draft?null:sta.lock;const mins=minutesFor(planN),ts=draft?timeState(draft,now()):null,shown=attempt?attempt.items.length:planN;
    if(draft&&ts.expired){return submit(true);}
    el.innerHTML=`<p class="eyebrow">Stage exam</p><h1 id="ex-h" tabindex="-1">${esc(stage.title)}</h1>
<article><h2>Coverage</h2><p>${shown} questions drawn from ${lessons.length} lessons:</p><ul>${lessons.map(l=>`<li>${esc(l.title)} <span class="pill">${(attempt?attempt.items:bank).filter(b=>b.lesson===l.id).length} items</span></li>`).join('')}</ul></article>
<article><h2>Conditions</h2><ul><li>Time: <b>${mins} minutes</b>. The clock keeps running if you close this page; an expired attempt is submitted automatically with the answers saved so far.</li>
<li>To pass you need <b>${PASS_PCT}% overall</b> and at least <b>${LESSON_MIN_PCT}% correct in every lesson</b>; a strong average cannot cover a lesson you have not understood.</li>
${itemMode?'<li>Every objective tested in this exam must be shown: at least one correct answer for each objective.</li>':''}
${smallPol.small&&smallPol.requiresEvery?`<li><b>${esc(SMALL_BANK_PHRASE)}.</b></li>`:''}
<li>No answers or feedback are shown until you submit. After submitting you see an explanation for every missed question and which lessons to review.</li>
<li>Answers are saved only on this device (browser storage) as you go. Clearing site data or switching browser loses an attempt in progress. Nothing is sent over the network.</li>
<li>Nothing is submitted by choosing an answer. You can flag questions, jump around and change answers until you confirm.</li></ul></article>
${notice?`<p class="callout" role="status">${esc(notice)}</p>`:''}
${lastCard(sta)}${lk?lockHtml(lk):''}
${draft?`<p role="status">Attempt in progress: ${Object.keys(draft.answers).length} of ${shown} answered, ${fmt(ts.remainingMs)} left.</p><button class="primary" id="ex-go">Resume exam</button>`:`<button class="primary" id="ex-go"${bank.length&&!lk?'':' disabled'}>Start exam</button>`}`;
    el.querySelector('#ex-go').onclick=()=>{if(!draft&&status().lock)return briefing();
      if(!draft){const seed=nextSeed(lastSeed(),now()),form=drawForm(bank,seed,formN,(lastSubmitted()||{}).form||[]);
        draft=newDraft(stage,sig,form.length,seed,now());if(form.length<bank.length)draft.form=form.map(x=>x.key);attempt=attemptFor(draft);save();}
      notice='';review=false;confirmSubmit=false;prevRem=timeState(draft,now()).remainingMs;attemptView();};}
  function lastSeed(){const s=readStore(st);const a=s.archive.filter(x=>x.stageId===stage.id).pop();return a?a.seed:(el._lastSeed||0);}
  function attemptView(){const n=attempt.items.length,it=attempt.items[draft.idx],ans=draft.answers,fl=draft.flags;
    const nav=attempt.items.map((x,i)=>`<button type="button" class="ex-nav ghost" data-i="${i}" aria-current="${i===draft.idx}" aria-label="Question ${i+1}, ${ans[x.key]!=null?'answered':'unanswered'}${fl[x.key]?', flagged for review':''}">${i+1}${fl[x.key]?'⚑':''}${ans[x.key]!=null?'':'·'}</button>`).join(' ');
    el.innerHTML=`<p class="eyebrow">${esc(stage.title)} · exam</p><h1 id="ex-h" tabindex="-1">Question ${draft.idx+1} of ${n}</h1>
<p><b id="ex-clock" aria-hidden="false">Time left: ${fmt(timeState(draft,now()).remainingMs)}</b> <span class="pill" id="ex-save">${Object.keys(ans).length}/${n} answered</span></p><div id="ex-live" class="sr" role="status" aria-live="polite" style="position:absolute;left:-9999px"></div>
<nav aria-label="Question navigator" class="ex-navwrap">${nav}</nav>
${review?reviewPanel():`<form id="ex-f"><fieldset><legend>${esc(it.q)}</legend>${it.options.map((op,k)=>`<label><input type="radio" name="a" value="${k}"${ans[it.key]===op?' checked':''}> ${esc(op)}</label>`).join('')}</fieldset>
<label><input type="checkbox" id="ex-flag"${fl[it.key]?' checked':''}> Flag this question for review</label>
<p><button type="button" class="ghost" id="ex-back"${draft.idx?'':' disabled'}>Back</button> <button type="button" class="ghost" id="ex-next"${draft.idx<n-1?'':' disabled'}>Next</button> <button type="button" class="primary" id="ex-review">Review and submit</button></p></form>`}`;
    el.querySelectorAll('.ex-nav').forEach(b=>b.onclick=()=>{draft.idx=+b.dataset.i;review=false;save();attemptView();setHead();});
    if(review){const b2=el.querySelector('#ex-back2');if(b2)b2.onclick=()=>{review=false;confirmSubmit=false;attemptView();setHead();};
      el.querySelectorAll('[data-j]').forEach(b=>b.onclick=()=>{draft.idx=+b.dataset.j;review=false;confirmSubmit=false;save();attemptView();setHead();});
      const sb=el.querySelector('#ex-sub');if(sb)sb.onclick=()=>{confirmSubmit=true;attemptView();el.querySelector('#ex-yes').focus();};
      if(confirmSubmit){el.querySelector('#ex-yes').onclick=()=>submit(false);el.querySelector('#ex-no').onclick=()=>{confirmSubmit=false;attemptView();};}}
    else{el.querySelectorAll('input[name=a]').forEach(r=>r.onchange=()=>{ans[it.key]=it.options[+r.value];save();const p=el.querySelector('#ex-save');p.textContent=Object.keys(ans).length+'/'+n+' answered';const b=el.querySelector('.ex-nav[data-i="'+draft.idx+'"]');if(b)b.setAttribute('aria-label','Question '+(draft.idx+1)+', answered'+(fl[it.key]?', flagged for review':''));});
      el.querySelector('#ex-flag').onchange=e=>{if(e.target.checked)fl[it.key]=true;else delete fl[it.key];save();attemptView();el.querySelector('#ex-flag').focus();};
      const go=d=>{draft.idx+=d;save();attemptView();setHead();};
      el.querySelector('#ex-back').onclick=()=>go(-1);el.querySelector('#ex-next').onclick=()=>go(1);
      el.querySelector('#ex-review').onclick=()=>{review=true;confirmSubmit=false;attemptView();setHead();};}
    startTick();}
  function reviewPanel(){const un=attempt.items.map((x,i)=>[x,i]).filter(([x])=>draft.answers[x.key]==null),fg=attempt.items.map((x,i)=>[x,i]).filter(([x])=>draft.flags[x.key]);
    const list=(a)=>a.length?a.map(([x,i])=>`<button type="button" class="ghost" data-j="${i}">Question ${i+1}</button>`).join(' '):'none';
    return `<section aria-label="Review before submit"><h2>Review before you submit</h2><p>Unanswered: ${list(un)}</p><p>Flagged for review: ${list(fg)}</p>
${confirmSubmit?`<div class="callout" role="alertdialog" aria-labelledby="ex-cq"><p id="ex-cq"><b>Submit now?</b> ${un.length?un.length+' question(s) are unanswered and will count as incorrect. ':''}You cannot change answers after submitting.</p><button type="button" class="primary" id="ex-yes">Yes, submit my exam</button> <button type="button" class="ghost" id="ex-no">Keep working</button></div>`:`<button type="button" class="ghost" id="ex-back2">Back to questions</button> <button type="button" class="primary" id="ex-sub">Submit exam</button>`}</section>`;}
  function startTick(){stop();tick=setInterval(()=>{if(!draft)return stop();const t=timeState(draft,now());
    if(t.expired){return submit(true);}
    const c=el.querySelector('#ex-clock');if(c)c.textContent='Time left: '+fmt(t.remainingMs);
    const m=announceMark(prevRem,t.remainingMs);prevRem=t.remainingMs;if(m){const l=el.querySelector('#ex-live');if(l)l.textContent=m+(m===1?' minute':' minutes')+' remaining.';}},1000);}
  function submit(auto){stop();if(!draft)return;const res=grade(attempt,draft.answers),seed=draft.seed;drop();
    const s=readStore(st);s.archive.push(Object.assign({},draft,{archivedAt:now(),archiveReason:'submitted'}));s.archive=s.archive.slice(-ARCHIVE_MAX);writeStore(st,s);
    const cov={};Object.values(res.byLesson).forEach(b=>cov[b.lessonId]=b.percent);
    const out={pass:res.passed,score:res.score,total:res.total,percent:res.percent,coverage:cov,objectiveMode:res.objectiveMode,
      unmetObjectives:res.unmetObjectives,demonstrated:res.demonstrated};
    /* submit archives the draft (including its form keys), so the next retake can avoid this form's items (drawForm). */
    try{const api=o.evidenceApi;if(api){api.append([api.makeEvidence({lessonId:null,objectiveId:'exam:'+stage.id,attemptId:'exam-'+stage.id+'-'+seed+'-'+now(),method:'exam',signature:sig,sigKey:'exam:'+stage.id,rubricVersion:res.objectiveMode==='item'?'exam-v2':'exam-v1',itemVersion:sig,outcome:out})]);}}catch(e){notice='Result could not be saved: '+e.message;}
    el._lastSeed=seed;draft=null;attempt=null;results(res,auto);o.onDone&&o.onDone(Object.assign({stageId:stage.id,auto:!!auto},out,{remediation:res.remediation}));}
  function results(r,auto,when){const lk=status().lock;
    /* Retake rule (documented to the learner): locked only for a lesson below 50% or with an objective not yet shown. */
    const weak=weakestLessons(Object.fromEntries(Object.values(r.byLesson).map(b=>[b.lessonId,b.percent])),2);
    const ruleHtml=r.passed?'':`<p class="obj"><b>Retake rule:</b> a retake is locked only for a lesson below 50% or with an objective not yet shown, and then its knowledge check must be re-passed first. ${lk&&!r.passed?'Locked now for the lesson(s) listed below.':(weak.length?'Not locked now: review the weakest lessons first ('+weak.map(w=>esc(title(w.lessonId))+', '+w.percent+'%').join('; ')+'), then retake.':'Not locked now: review the lessons listed below, then retake.')}</p>`;
    el.innerHTML=`<p class="eyebrow">Exam results</p><h1 id="ex-h" tabindex="-1">${r.passed?'Stage exam passed':'Not passed yet'}</h1>
<article role="status"><h2>${r.score}/${r.total} · ${r.percent}%</h2>${when?`<p class="obj">Submitted ${esc(new Date(when).toLocaleString())}. This summary was restored from this device.</p>`:''}<p>${auto?'The time ran out, so your saved answers were submitted. ':''}Needed: ${PASS_PCT}% overall${r.overallOk?' (met)':' (not met)'} and ${LESSON_MIN_PCT}% in every lesson${r.coverageOk?' (met)':' (not met)'}${r.objectiveMode==='item'?` and at least one correct answer for every objective${r.objectivesOk?' (met)':' (not met)'}`:''}.</p>${ruleHtml}${notice?`<p class="callout">${esc(notice)}</p>`:''}</article>
<article><h2>By lesson</h2><table><thead><tr><th scope="col">Lesson</th><th scope="col">Correct</th><th scope="col">Coverage</th><th scope="col"></th></tr></thead><tbody>${lessons.map(l=>{const b=r.byLesson[l.id]||{right:0,total:0,percent:0,covered:false};return `<tr><th scope="row">${esc(l.title)}</th><td>${b.right}/${b.total} (${b.percent}%)</td><td>${b.covered?'Met':'Below 50%'}</td><td><a href="#/lesson/${esc(l.id)}">Review lesson</a></td></tr>`;}).join('')}</tbody></table></article>
${r.objectiveMode==='item'?`<article><h2>${r.objectivesOk?'All tested objectives shown':'Objectives not yet shown'}</h2>${r.objectivesOk?'':`<ul>${r.unmetObjectives.map(u=>`<li>${esc(u.objectiveId)}${u.lessonId?`: <a href="#/lesson/${esc(u.lessonId)}">${esc(title(u.lessonId))}</a>`:''}</li>`).join('')}</ul>`}</article>`:''}
${r.remediation.length?`<article><h2>${lk&&!r.passed?'Re-pass these lessons':'Review these lessons before you retake'}</h2><ul>${r.remediation.map(x=>`<li><a href="#/lesson/${esc(x.lessonId)}">${esc(title(x.lessonId))}</a>: ${esc(x.text)}</li>`).join('')}</ul></article>`:''}
<article><h2>${r.missed.length?'Questions to review':'All questions correct'}</h2>${r.missed.map(m=>`<div class="ex-miss"><p><b>${esc(m.q)}</b></p><p>Your answer: ${m.chosen==null?'<i>not answered</i>':esc(m.chosen)}. Correct answer: <b>${esc(m.correct)}</b>.</p><p>${esc(m.explanation)} <a href="#/lesson/${esc(m.lesson)}">Review lesson</a></p></div>`).join('')}</article>
${lk&&!r.passed?lockHtml(lk):''}${lk&&!r.passed?'':`<p><button class="primary" id="ex-retake">${r.passed?'Take it again':'Retake with a new question order'}</button></p>`}`;
    const h=el.querySelector('#ex-h');h.focus();
    const rt=el.querySelector('#ex-retake');if(rt)rt.onclick=()=>{notice='';briefing();};}
  briefing();
  return{destroy:stop,get draft(){return draft;}};
}
return Object.assign(api,{mount});
});
