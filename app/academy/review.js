'use strict';
/* Producer Academy review queue (UMD). Pure functions are node-testable; mount() needs a DOM. Exports: ReviewQueue.
   Derives, from canonical evidence only, the misses a learner should revisit:
     - quiz: a knowledge check with at least one failed item            target '<lessonId>:check'
     - exam: an objective not demonstrated in a stage exam (outcome.unmetObjectives)  target '<objectiveId>'
             (legacy exam evidence without objective data: a lesson below 100% in outcome.coverage) target '<lessonId>:exam'
     - lab:  a Score Lab / lab receipt with critical failures           target 'lab:<labId>'
   A miss stays in the queue until a LATER success for the same target (quiz pass, objective demonstrated, lab pass without
   critical failures). A later miss re-opens it. Evidence with recheck:true is ignored (same rule as exam.js).
   Spaced revisit: the first revisit is due 1 day after the last miss; after each markRevisited the next due date is 3, 7, then 14
   days after that revisit (intervals 1,3,7,14 days; 14 is the cap). Revisits count only after the latest miss.

   WIRING (for the shell owner; this file does not edit shell.js):
     <script src="academy/review.js"> before shell.js (or require it), then e.g. a '#/review' route:
       ReviewQueue.mount(el, {
         evidence: () => cs.evidence || [],                       // canonical evidence array
         titles: Object.fromEntries(C.lessons.map(l => [l.id, l.title])),
         onOpenLesson: id => { location.hash = '#/lesson/' + id; },
         onRevisit: rec => addEvidence([AS.makeEvidence(rec)]),   // rec is makeEvidence-compatible; shell appends it
       });
     The home page can call ReviewQueue.due(cs.evidence, Date.now()).length for a "N to review" badge.
     Revisit records are method 'review' (objectiveId 'review:'+target); they never clear a miss and never count toward a pass. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.ReviewQueue=factory();})(typeof self!=='undefined'?self:this,function(){
const DAY=86400000,INTERVAL_DAYS=[1,3,7,14];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isObj=x=>!!x&&typeof x==='object';
const hasCritical=c=>Array.isArray(c)?c.length>0:(typeof c==='number'&&c>0);

/* Flatten canonical evidence into {target,lessonId,source,kind:'miss'|'success'|'revisit',at}. */
function events(evidence){const out=[];
  (evidence||[]).forEach(e=>{if(!isObj(e)||e.recheck||!isObj(e.outcome))return;const o=e.outcome,at=Number(e.at)||0,lessonId=e.lessonId||null;
    if(e.method==='quiz'&&e.objectiveId){const res=Array.isArray(o.results)?o.results:null;
      const failed=res?res.some(r=>r===false||(isObj(r)&&r.ok===false)):(o.historicalOnly!==true&&o.pass===false&&Number(o.score)<Number(o.total));
      if(failed)out.push({target:e.objectiveId,lessonId,source:'quiz',kind:'miss',at});
      else if(o.pass===true)out.push({target:e.objectiveId,lessonId,source:'quiz',kind:'success',at});}
    else if(e.method==='exam'&&typeof e.objectiveId==='string'&&e.objectiveId.indexOf('exam:')===0){
      if(Array.isArray(o.unmetObjectives)){o.unmetObjectives.forEach(u=>{if(u&&u.objectiveId)out.push({target:u.objectiveId,lessonId:u.lessonId||null,source:'exam',kind:'miss',at});});
        (o.demonstrated||[]).forEach(id=>out.push({target:id,lessonId:lessonOfDemonstrated(o,id),source:'exam',kind:'success',at}));}
      else if(isObj(o.coverage)){Object.keys(o.coverage).forEach(id=>out.push({target:id+':exam',lessonId:id,source:'exam',kind:o.coverage[id]>=100?'success':'miss',at}));}}
    else if(e.method==='lab'&&typeof e.objectiveId==='string'&&e.objectiveId.indexOf('lab:')===0){
      if(hasCritical(o.criticalFailures))out.push({target:e.objectiveId,lessonId,source:'lab',kind:'miss',at});
      else if(o.pass===true)out.push({target:e.objectiveId,lessonId,source:'lab',kind:'success',at});}
    else if(e.method==='review'&&typeof e.objectiveId==='string'&&e.objectiveId.indexOf('review:')===0){
      out.push({target:isObj(o)&&typeof o.target==='string'?o.target:e.objectiveId.slice(7),lessonId,source:'review',kind:'revisit',at});}
  });
  return out;}
/* Exam objectives are not lesson-scoped in the evidence when a lesson is unknown: use the objective's lesson if the evidence gives it. */
function lessonOfDemonstrated(o,id){const u=(o.unmetObjectives||[]).find(x=>x&&x.objectiveId===id);return u&&u.lessonId?u.lessonId:null;}

/* Active misses, most recent first. now: ms (default Date.now). Each entry:
   {target, source:'quiz'|'exam'|'lab', lessonId, missedAt, misses, revisits, lastRevisitAt, dueAt, due} */
function queue(evidence,now){now=now==null?Date.now():now;
  const byTarget={};events(evidence).forEach(ev=>{(byTarget[ev.target]=byTarget[ev.target]||[]).push(ev);});
  const out=[];
  Object.keys(byTarget).forEach(target=>{const list=byTarget[target].slice().sort((a,b)=>a.at-b.at);
    const lastSuccess=list.reduce((acc,ev,i)=>ev.kind==='success'?i:acc,-1);
    const since=list.slice(lastSuccess+1);const misses=since.filter(ev=>ev.kind==='miss');
    if(!misses.length)return;
    const lastMiss=misses[misses.length-1];
    const revisits=since.filter(ev=>ev.kind==='revisit'&&ev.at>=lastMiss.at);
    const lastRevisitAt=revisits.length?revisits[revisits.length-1].at:null;
    const anchor=lastRevisitAt==null?lastMiss.at:lastRevisitAt;
    const dueAt=anchor+INTERVAL_DAYS[Math.min(revisits.length,INTERVAL_DAYS.length-1)]*DAY;
    out.push({target,source:lastMiss.source,lessonId:lastMiss.lessonId||null,missedAt:lastMiss.at,misses:misses.length,revisits:revisits.length,lastRevisitAt,dueAt,due:now>=dueAt});});
  return out.sort((a,b)=>(b.missedAt-a.missedAt)||(a.target<b.target?-1:a.target>b.target?1:0));}

/* Entries whose revisit is due at `now`, most overdue first. */
function due(evidence,now){return queue(evidence,now).filter(e=>e.due).sort((a,b)=>a.dueAt-b.dueAt);}

/* Returns the revisit record to append (makeEvidence-compatible) for an ACTIVE miss, else null. */
function markRevisited(evidence,target,now){now=now==null?Date.now():now;const e=queue(evidence,now).find(x=>x.target===target);if(!e)return null;
  return{source:'academy-review',method:'review',lessonId:e.lessonId,objectiveId:'review:'+target,attemptId:'review-'+target+'-'+now,at:now,
    outcome:{pass:true,revisited:true,target}};}

const api={queue,due,markRevisited,events,INTERVAL_DAYS};
if(typeof document==='undefined')return api;

/* ---- UI ---- */
/* opts: {evidence?():array, titles?:{id:title}, now?():ms, onOpenLesson?(lessonId), onRevisit?(record)} */
function mount(el,o){o=o||{};const now=o.now||Date.now,titles=o.titles||{};
  const title=id=>titles[id]||(id?'Lesson '+id:'');
  const evs=()=>(o.evidence?o.evidence():[])||[];
  const label=e=>e.source==='quiz'?'Knowledge check: '+title(e.lessonId):e.source==='exam'?'Stage exam objective '+e.target+(e.lessonId?' ('+title(e.lessonId)+')':''):'Score Lab '+e.target.slice(4)+(e.lessonId?' ('+title(e.lessonId)+')':'');
  const fmtDate=ms=>new Date(ms).toLocaleDateString();
  let msg='';
  function render(){const t=now();const q=queue(evs(),t);const dueN=q.filter(e=>e.due).length;
    el.innerHTML=`<h2 id="rq-h" tabindex="-1">Review queue</h2><p role="status" id="rq-sum">${q.length?q.length+' to review, '+dueN+' due now.':'Nothing to review.'}</p>${msg?`<p class="callout" role="status">${esc(msg)}</p>`:''}
${q.length?`<ol aria-labelledby="rq-h" class="rq-list">${q.map(e=>`<li><p><b>${esc(label(e))}</b></p><p>Missed ${esc(fmtDate(e.missedAt))}${e.misses>1?' ('+e.misses+' misses)':''}. ${e.due?'<b>Due now.</b>':'Next revisit '+esc(fmtDate(e.dueAt))+'.'} Revisited ${e.revisits} time${e.revisits===1?'':'s'}.</p><p>${e.lessonId?`<button type="button" class="ghost" data-open="${esc(e.lessonId)}" aria-label="Open lesson: ${esc(title(e.lessonId))}">Open lesson</button> `:''}<button type="button" class="primary" data-revisit="${esc(e.target)}" aria-label="Mark revisited: ${esc(label(e))}">Mark revisited</button></p></li>`).join('')}</ol>`:''}`;
    el.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{o.onOpenLesson&&o.onOpenLesson(b.getAttribute('data-open'));});
    el.querySelectorAll('[data-revisit]').forEach(b=>b.onclick=()=>{const target=b.getAttribute('data-revisit');const rec=markRevisited(evs(),target,now());
      if(!rec){msg='This item is no longer in the queue.';render();return;}
      const next=queue(evs().concat([rec]),now()).find(x=>x.target===target);
      o.onRevisit&&o.onRevisit(rec);msg='Marked revisited.'+(next?' Next revisit '+fmtDate(next.dueAt)+'.':'');render();
      const h=el.querySelector('#rq-h');if(h)h.focus();});
    return q;}
  render();
  return{refresh:render,destroy(){el.innerHTML='';}};}
return Object.assign(api,{mount,events,esc});
});
