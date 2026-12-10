'use strict';
/* Canonical lesson renderer for the 72 legacy lessons (curriculum.json). Pure helpers are node-testable; render() needs a DOM.
   Stages: Learn -> Try -> Check -> Reflect -> Sources. Mastery = quiz 100% for the current bank signature + practice evidence + note>=20 + required lab (if any). */
(function(root){
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function hash(str){let h=2166136261;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}return h.toString(16);}
function bankSig(l){return (l.questions||[]).length+':'+hash((l.questions||[]).map(q=>q.q+'|'+q.correct+'|'+q.options.join('/')).join('~'));}
function rng(seed){let a=seed>>>0||1;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
function shuffle(arr,seed){const r=rng(seed),a=arr.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
// Correct answer is stored FIRST in legacy data; order is randomised per attempt so position never leaks the key.
function presentQuestion(q,seed){return{q:q.q,options:shuffle(q.options,seed)};}
function gradeAnswers(l,answers){const res=(l.questions||[]).map((q,i)=>({i,ok:answers[i]===q.correct,chosen:answers[i]??null,explanation:q.explanation}));return{right:res.filter(r=>r.ok).length,total:res.length,results:res};}
function lessonEvidence(l,ev,labOk){ // ev: {quiz:{sig,passed},practice,note,labs}
  const quiz=!!(ev.quiz&&ev.quiz.passed&&ev.quiz.sig===bankSig(l)),practice=!!ev.practice,note=(ev.note||'').trim().length>=20,lab=labOk;
  return{quiz,practice,note,lab,mastered:quiz&&practice&&note&&lab};}
const api={esc,hash,bankSig,shuffle,presentQuestion,gradeAnswers,lessonEvidence,openSheet};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}

/* Sheet (T-14): a modal panel for narrow screens. Tab cycles inside it, Escape closes it, and focus returns to the trigger. */
function sheetFocusables(root){return [...root.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')].filter(x=>x.getClientRects().length>0);}
function openSheet(o){
  const sh=document.createElement('section');sh.className='sheet';sh.setAttribute('role','dialog');sh.setAttribute('aria-modal','true');sh.setAttribute('aria-label',o.label);
  const close=document.createElement('button');close.type='button';close.className='ghost';close.textContent='Close';
  const body=document.createElement('div');sh.appendChild(close);sh.appendChild(body);o.build(body);document.body.appendChild(sh);
  // The page behind a modal sheet must not be reachable (N3): inert every other body child, and restore only what this sheet changed.
  const held=[...document.body.children].filter(n=>n!==sh&&!n.inert&&!/^(SCRIPT|STYLE)$/.test(n.tagName)&&!n.hasAttribute('aria-live'));
  held.forEach(n=>{n.inert=true;n.setAttribute('inert','');});
  let done=false;
  const fin=()=>{if(done)return;done=true;document.removeEventListener('keydown',key,true);sh.remove();held.forEach(n=>{n.inert=false;n.removeAttribute('inert');});if(o.trigger&&o.trigger.isConnected)o.trigger.focus();};
  const key=e=>{if(e.key==='Escape'){e.preventDefault();fin();return;}if(e.key!=='Tab')return;
    const f=sheetFocusables(sh);if(!f.length)return;const i=f.indexOf(document.activeElement);
    const n=e.shiftKey?(i<=0?f[f.length-1]:f[i-1]):(i<0||i>=f.length-1?f[0]:f[i+1]);e.preventDefault();n.focus();};
  close.onclick=fin;document.addEventListener('keydown',key,true);
  const first=body.querySelector('textarea,input,button,a')||close;first.focus();
  return{close:fin,el:sh};}
const STAGES=[['learn','Learn'],['try','Try'],['check','Check'],['reflect','Reflect'],['sources','Sources']];
// Watch is inserted after Learn only when the shell supplies ctx.video (a lesson with content/video/lesson-NN.json).
const STAGES_VIDEO=[['learn','Learn'],['watch','Watch'],['try','Try'],['check','Check'],['reflect','Reflect'],['sources','Sources']];
let scrollListener=null;
function render(el,l,ctx){
  /* Bookmark cursor adapter (T-22): ctx.bookmarkCursor if the shell passes one, else the canonical store via Portability. */
  const cur=ctx.bookmarkCursor||(root.Portability&&root.Portability.lessonCursor&&typeof root.localStorage!=='undefined'?root.Portability.lessonCursor(root.localStorage):null);let saveT=null;
  let stage=ctx.stage||'learn';const $=s=>el.querySelector(s);const STG=ctx.video?STAGES_VIDEO:STAGES;if(!STG.some(x=>x[0]===stage))stage='learn';
  const ev=()=>ctx.evidence(l.id),labs=ctx.requiredLabs(l.id),labOk=()=>labs.every(id=>ctx.labPassed(id));
  /* Previous/Continue: Continue is disabled (with the reason) until the next lesson is open. */
  function navBlock(){const nb=ctx.neighbours?ctx.neighbours(l.id):null;if(!nb)return'';const p=nb.prev,n=nb.next;
    return `<nav class="lnav" aria-label="Previous and next lesson">${p?`<button type="button" class="ghost" data-nav="${esc(p.id)}">← Previous: ${esc(p.title)}</button>`:'<span></span>'}${!n?'':n.open?`<button type="button" class="primary" data-nav="${esc(n.id)}">Continue: ${esc(n.title)} →</button>`:`<span><button type="button" class="primary" disabled aria-describedby="nxt-hint">Continue: ${esc(n.title)} →</button><br><small id="nxt-hint">Unlocks when this lesson is mastered.</small></span>`}</nav>`;}
  function bar(){return `<nav class="stages" aria-label="Lesson stages">${STG.map(([k,t],i)=>`<button data-s="${k}" aria-current="${k===stage}"><span>${i+1}</span>${t}</button>`).join('')}</nav>`;}
  const parts=()=>ctx.parts?ctx.parts(l.id):lessonEvidence(l,ev(),labOk());
  /* Practical status text for the Try card. Lab status is derived from ctx.labPassed, so it is re-synced whenever the shell
     rewrites the .mastery line after saving evidence (shell refreshStatus); the stage itself is not redrawn. */
  const labText=(id,kind)=>kind==='practical'
    ?(ctx.labPassed(id)?'<b>Passed ✓</b> — you may retry.':'Goal and constraints only. Score Lab checks the result without changing it; every objective is explained.')
    :(ctx.labPassed(id)?'✓ passed':'not yet passed');
  function syncLabStates(){el.querySelectorAll('[data-lab-state]').forEach(n=>{const t=labText(n.dataset.labState,n.dataset.kind);if(n.innerHTML!==t)n.innerHTML=t;});}
  function bindNav(){el.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{ctx.navigate&&ctx.navigate(b.dataset.nav);});}
  /* Continue unlocks when this lesson becomes mastered, which happens on the open page (a lab submit). Re-render only the nav block; the stage is untouched. */
  function refreshNav(){const n=el.querySelector('nav.lnav');if(n){n.outerHTML=navBlock();bindNav();}}
  /* Notes sheet (T-14): same note as Reflect. Keystrokes also go to the draft store (ctx.draft) so an interruption keeps them. */
  function openNotesSheet(trigger){const saved=ev().note||'',dr=ctx.draft&&ctx.draft.get(l.id);
    openSheet({trigger,label:'Notes for '+l.title,build(box){box.innerHTML='<h2>Notes</h2><p class="obj">Saved with your Reflect note. Drafts are kept in this browser while you type.</p><label for="sheet-note">Your note</label><textarea id="sheet-note" rows="8"></textarea>';
      const ta=box.querySelector('#sheet-note');ta.value=dr?dr.text:saved;
      ta.oninput=()=>{ctx.setNote(l.id,ta.value);const r=el.querySelector('#note');if(r)r.value=ta.value;};}});}
  function draw(){runCleanups();const m=parts();
    el.innerHTML=`<p class="eyebrow">${esc(l.module)} · ${l.minutes} min</p><h1 id="lesson-h" tabindex="-1">${esc(l.title)}</h1><ul class="obj" aria-label="Objectives">${(ctx.objectives(l.id)||[]).map(o=>`<li><b>${esc(o.id)}</b> ${esc(o.text)}</li>`).join('')}</ul>${bar()}${ctx.setNote?'<p><button type="button" class="ghost sheet-open" id="notes-open" aria-haspopup="dialog">Notes</button></p>':''}<section id="stage" aria-live="off"></section>${ctx.earcheck?'<section class="card ear-panel" aria-label="Optional ear check"><div id="earbox"></div></section>':''}<p class="mastery" role="status">${m.mastered?'<b>Lesson mastered ✓</b>':`Needs: ${[!m.quiz&&'100% check',!m.practice&&'practice recorded',!m.note&&'written note',!m.lab&&'required lab'].filter(Boolean).join(', ')}`}</p>${navBlock()}`;
    bindNav();
    const no=el.querySelector('#notes-open');if(no)no.onclick=()=>openNotesSheet(no);
    el.querySelectorAll('.stages button').forEach(b=>b.onclick=()=>{stage=b.dataset.s;ctx.onStage&&ctx.onStage(stage);draw();$('#lesson-h').focus();});
    const s=$('#stage');({learn,watch:watchIt,try:tryIt,check,reflect,sources})[stage](s);
    /* Optional ear-check panel (ctx.earcheck): mounted on every stage; it is not part of mastery. */
    if(ctx.earcheck){const r=ctx.earcheck($('#earbox'));if(typeof r==='function')cleanups.push(r);else if(r&&typeof r.destroy==='function')cleanups.push(()=>r.destroy());}
    scheduleSave();
  }
  /* Bookmark cursor (T-22): only a bookmarked lesson keeps one. Saved after scrolling pauses and on every stage change. */
  function scheduleSave(){if(!cur)return;clearTimeout(saveT);saveT=setTimeout(()=>{saveT=null;if(el.isConnected)cur.set(l.id,{stage,scroll:Math.round(window.scrollY||0)});},800);}
  const next=()=>{const i=STG.findIndex(x=>x[0]===stage);return i<STG.length-1?`<p><button class="primary" data-go="${STG[i+1][0]}">Continue: ${STG[i+1][1]} →</button></p>`:'';};
  const wire=s=>s.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{stage=b.dataset.go;ctx.onStage&&ctx.onStage(stage);draw();$('#lesson-h').focus();});
  function learn(s){s.innerHTML=`<article><h2>What it means</h2><p>${esc(l.body)}</p><h2>In detail</h2><p>${esc(l.detail)}</p>${l.lecture&&l.lecture!==l.body?`<h2>Lecture</h2><p>${esc(l.lecture)}</p>`:''}<h2>Worked example</h2><p>${esc(l.worked)}</p><div class="callout"><b>Common misconception:</b> ${esc(l.misconception)}</div></article>${studyBlock()}${next()}`;wire(s);}
  function studyBlock(){const w=ctx.extra&&ctx.extra(l.id);if(!w)return'';const wk=w.workedExample;return `<details class="card" open><summary><b>Studio study: ${esc(w.title)}</b> <span class="pill">${esc(w.reviewStatus||'')}</span></summary>${w.sections.map(x=>`<h3>${esc(x.title)}</h3>${x.paragraphs.map(p=>`<p>${esc(p)}</p>`).join('')}${x.figure?`<figure><img src="../../${esc(String(x.figure).replace(/^(\.\.\/)+/,''))}" alt="Original diagram: ${esc(x.title)}" onerror="this.parentNode.hidden=true" style="max-width:100%"></figure>`:''}`).join('')}${wk?`<h3>Worked example: ${esc(wk.title)}</h3><ol>${wk.steps.map(z=>`<li>${esc(z)}</li>`).join('')}</ol><p><b>Expected:</b> ${esc(wk.expected)}</p>`:''}${w.independentExercise?`<h3>Independent transfer</h3><p>${esc(w.independentExercise.scenario)}</p><ul>${w.independentExercise.deliverables.map(d=>`<li>${esc(d)}</li>`).join('')}</ul>`:''}</details>`;}
  let cleanups=[];const runCleanups=()=>{const c=cleanups;cleanups=[];c.forEach(f=>{try{f();}catch(e){}});};
  function watchIt(s){s.innerHTML=`<article><h2>Watch and check</h2><p>Work through each checkpoint in order. The timeline stops at every checkpoint until you answer it correctly. Answers are saved as video evidence; this step does not change lesson mastery.</p><div id="vbox"></div></article>${next()}`;wire(s);
    const r=ctx.video?ctx.video($('#vbox')):null;if(typeof r==='function')cleanups.push(r);else if(r&&typeof r.destroy==='function')cleanups.push(()=>r.destroy());}
  /* Before-you-start intro for each Score Lab on the Try card (T-12). Fields come from the shell (pr.intro); a practical without intro shows nothing. */
  function labIntro(pr,i){const it=pr.intro;if(!it)return'';
    const objs=(it.objectives||[]).map(o=>`<li><b>${esc(o.id)}</b> ${esc(o.text)}</li>`).join('');
    return `<section class="labintro" aria-label="Before you start: ${esc(pr.title)}"><h3>Before you start</h3><dl>`+
      `<dt>Outcome</dt><dd>${esc(it.outcome)}</dd><dt>Evidence</dt><dd>${esc(it.evidence)}</dd><dt>Prerequisites</dt><dd>${esc(it.prerequisites)}</dd>`+
      `<dt>Time</dt><dd>Lesson estimate: about ${esc(it.minutes)} minutes.</dd><dt>Devices</dt><dd>${esc(it.device)}</dd></dl>`+
      `<p><b>Objective checklist</b></p><ul class="obj">${objs}</ul>`+
      `<p><button type="button" class="primary" data-lab-start="${i}">${it.started?'Resume':'Start'}</button> <small>Your draft is saved in this browser as you work.</small></p></section>`;}
  function tryIt(s){const done=!!parts().practice,prs=[].concat((ctx.practical&&ctx.practical(l.id))||[]),inline=new Set(prs.map(p=>p.id)),legacy=labs.filter(id=>!inline.has(id));
    s.innerHTML=`<article><h2>Practice</h2><p>${esc(l.assignment||l.exercise)}</p>${legacy.length?`<p><b>Required lab:</b> ${legacy.map(id=>`<a class="primary" target="_blank" rel="noopener" href="../../labs/index.html?id=${esc(id)}">Open ${esc(id)} lab ↗</a> <span data-lab-state="${esc(id)}" data-kind="legacy">${labText(id,'legacy')}</span>`).join(' ')}</p>`:''}<label><input type="checkbox" id="pr" ${done?'checked':''}> I completed this practice (self-reported evidence; not independently verified).</label></article>${prs.map((pr,i)=>`<article><h2>${esc(pr.title)}</h2>${labIntro(pr,i)}<p><span data-lab-state="${esc(pr.id)}" data-kind="practical">${labText(pr.id,'practical')}</span></p><div id="practical-box-${i}" class="navlab" tabindex="-1"></div></article>`).join('')}${next()}`;
    /* Start/Resume only moves focus to the lab; the lab stays mounted and nothing is gated by the intro. */
    s.querySelectorAll('[data-lab-start]').forEach(b=>b.onclick=()=>{const box=$('#practical-box-'+b.dataset.labStart);if(box){box.focus();box.scrollIntoView&&box.scrollIntoView({block:'start'});}});
    prs.forEach((pr,i)=>{const r=pr.mount($('#practical-box-'+i));if(typeof r==='function')cleanups.push(r);else if(r&&typeof r.destroy==='function')cleanups.push(()=>r.destroy());});
    /* A disabled Submit must say why (no-op audit, T-29). The Score Lab draws its button; this keeps a reason on it while it is disabled. */
    const WHY='Enabled only after a passing Score Lab result for the current attempt. Press Score Lab first.';
    const explainSubmit=()=>{s.querySelectorAll('button[id^="sl-submit"]').forEach(b=>{if(b.disabled&&b.title!==WHY)b.title=WHY;else if(!b.disabled&&b.title===WHY)b.removeAttribute('title');});};
    explainSubmit();
    if(typeof MutationObserver==='function'&&prs.length){const ob=new MutationObserver(explainSubmit);ob.observe(s,{subtree:true,childList:true,attributes:true,attributeFilter:['disabled']});cleanups.push(()=>ob.disconnect());}
    $('#pr').onchange=e=>{ctx.setPractice(l.id,e.target.checked);draw();};wire(s);}
  function check(s){const attempt=ev().attempts||0,seed=attempt*7919+parseInt(l.id,10)*31+1,qs=(l.questions||[]).map((q,i)=>presentQuestion(q,seed+i)),m=parts();
    s.innerHTML=`<article><h2>Knowledge check</h2><p>All ${qs.length} must be correct. ${m.quiz?'<b>Passed ✓</b> for the current question bank.':''}</p><form id="qf">${qs.map((q,i)=>`<fieldset><legend>${i+1}. ${esc(q.q)}</legend>${q.options.map(o=>`<label><input type="radio" name="q${i}" value="${esc(o)}"> ${esc(o)}</label>`).join('')}<div class="fb" aria-live="polite"></div></fieldset>`).join('')}<button class="primary" type="submit">Submit answers</button></form><div id="qr"></div></article>`;
    $('#qf').onsubmit=e=>{e.preventDefault();const ans=qs.map((q,i)=>(s.querySelector(`input[name=q${i}]:checked`)||{}).value);const g=gradeAnswers(l,ans);
      s.querySelectorAll('fieldset').forEach((fs,i)=>{const r=g.results[i],fb=fs.querySelector('.fb');fb.className='fb '+(r.ok?'good':'bad');fb.textContent=r.chosen===null?'Not answered.':(r.ok?'Correct. ':'Not quite. ')+r.explanation;});
      ctx.recordQuiz(l.id,{right:g.right,total:g.total,sig:bankSig(l),passed:g.right===g.total,results:g.results.map(r=>r.ok)});
      if(ctx.announceResult)ctx.announceResult(g.right===g.total?'Knowledge check passed: '+g.right+' of '+g.total+' correct.':'Knowledge check: '+g.right+' of '+g.total+' correct. 100% is required; retry is available.');$('#qr').innerHTML=g.right===g.total?'<b>100% — passed.</b>'+next():`<b>${g.right}/${g.total}.</b> 100% is required; retry reshuffles options. <button type="button" id="rt">Retry</button>`;if($('#rt'))$('#rt').onclick=()=>draw();wire($('#qr'));};}
  function reflect(s){const saved=ev().note||'',dr=ctx.draft&&ctx.draft.get(l.id),restored=!!dr&&dr.text!==saved;
    /* A restored draft is saved as the note, the same way typing is (a reload drops the pending save). */
    if(restored)ctx.setNote(l.id,dr.text);
    s.innerHTML=`<article><h2>Reflect</h2><p>Write what you did, what you observed and what you would change (20+ characters; self-reported).</p>${restored?'<p class="draft-note" role="status">Restored an unsaved draft of this note from this browser.</p>':''}<textarea id="note" rows="6">${esc(restored?dr.text:saved)}</textarea></article>${next()}`;$('#note').oninput=e=>{ctx.setNote(l.id,e.target.value);const st=el.querySelector('.mastery');const m=parts();st.innerHTML=m.mastered?'<b>Lesson mastered ✓</b>':st.innerHTML;};wire(s);}
  function sources(s){s.innerHTML=`<article><h2>Sources and further study</h2><ul>${(l.resources||[]).map(r=>`<li><a href="${esc(r[1])}" target="_blank" rel="noopener noreferrer">${esc(r[0])} ↗</a>${r[2]?' — '+esc(r[2]):''}</li>`).join('')}</ul><p>${esc(l.reading_task||'')}</p></article>`;}
  /* Restore the bookmark cursor before the first draw: the saved stage applies; the saved scroll applies only when the page is at the top (so a redraw never moves a reader who has scrolled). */
  const saved=cur?cur.get(l.id):null;
  if(saved&&saved.stage&&STG.some(x=>x[0]===saved.stage))stage=saved.stage;
  draw();
  if(saved&&typeof saved.scroll==='number'&&(window.scrollY||0)<50)window.scrollTo(0,saved.scroll);
  if(cur){if(scrollListener)window.removeEventListener('scroll',scrollListener);scrollListener=()=>scheduleSave();window.addEventListener('scroll',scrollListener,{passive:true});}
  /* Live Try-card status: fires when the shell rewrites the .mastery line (after a lab, quiz or note is saved). */
  const obs=typeof MutationObserver==='function'?new MutationObserver(recs=>{if(recs.some(r=>{const t=r.target.nodeType===1?r.target:r.target.parentElement;return !!(t&&t.closest&&t.closest('.mastery'));}))syncLabStates();}):null;
  if(obs)obs.observe(el,{childList:true,subtree:true,characterData:true});
  return{destroy:()=>{if(obs)obs.disconnect();runCleanups();clearTimeout(saveT);saveT=null;if(scrollListener){window.removeEventListener('scroll',scrollListener);scrollListener=null;}},refreshNav};
}
root.LessonView=Object.assign(api,{render});
})(typeof window!=='undefined'?window:globalThis);
