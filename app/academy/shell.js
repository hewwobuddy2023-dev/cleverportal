'use strict';
/* Canonical Producer Academy shell: ONE outline, search, resume, lesson reader for all 72 legacy ids (course.json crosswalk).
   Legacy routes (#lesson-NN, ?lesson=NN) resolve here. Stage gating: lessons in stage order; a stage opens when parent stages are complete. */
(function(){
const $=id=>document.getElementById(id),esc=LessonView.esc;
let C,CUR,state,lessonsById={},route={};
const LAB_COUNTS={eq:6,mix:6,synth:7,roll:4,voice:7,arrangement:6,dynamics:6,phase:5,sidechain:5,melody:7};
const AS=window.AcademyState,st=localStorage;
let cs=null,derivedCache={},partsCache={};
function sigs(){const o={};Object.keys(lessonsById).forEach(id=>o['lesson:'+id]=LessonView.bankSig(lessonsById[id]));return o;}
const PRIMARY={'fl-navigation':'06','minor-1767':'08','eq-diagnosis':'40','audio-latency':'45','motif-development':'19'},extra={};
const SCORELAB={'06':'sl-nav'};
const labsOf=id=>(C.lessons[id].labs||[]).concat(SCORELAB[id]?[SCORELAB[id]]:[]);
function required(id){return['quiz','practice'].concat(labsOf(id).length?['lab']:[]);}
function opts(){const labLessons={};Object.values(C.lessons).forEach(l=>(l.labs||[]).forEach(x=>labLessons[x]=l.id));
  return{lessonIds:Object.keys(lessonsById),objectives:Object.fromEntries(Object.entries(C.lessons).map(([k,v])=>[k,v.objectives.map(o=>o.id)])),labIds:Object.keys(LAB_COUNTS),labLessons,signatures:sigs(),required:Object.fromEntries(Object.keys(lessonsById).map(i=>[i,required(i)]))};}
function reload(){const r=AS.loadCanonical(st);cs=r.state||null;partsCache={};}
function migrate(){return AS.stageAndPromote(st,opts());}
function ensure(){reload();if(!cs){const pv=AS.previewMigration(st,opts());if(pv&&pv.counts&&(pv.counts.imported||pv.counts.recheck)){return pv;}AS.appendItems(st,[],opts());}return null;}
function partsFor(id){if(partsCache[id])return partsCache[id];if(!cs)return partsCache[id]={quiz:false,practice:false,note:false,lab:!(C.lessons[id].labs||[]).length,mastered:false};
  const m=meth=>AS.derive(cs,{lessonIds:[id],required:{[id]:[meth]},signatures:sigs()})[id].status==='mastered';
  const labsReq=labsOf(id).length>0;const p={quiz:m('quiz'),practice:m('practice'),lab:labsReq?m('lab'):true,note:(cs.notes||[]).some(n=>n.target===id&&String(n.text||'').trim().length>=20)};
  p.mastered=p.quiz&&p.practice&&p.lab&&p.note;return partsCache[id]=p;}
function evFor(id){const e=(cs&&cs.evidence||[]).filter(x=>x.lessonId===id);const notes=(cs&&cs.notes||[]).filter(n=>n.target===id);const last=notes[notes.length-1];
  return{attempts:e.filter(x=>x.method==='quiz'&&x.origin==='academy').length,note:last?last.text:'',stage:uiStage[id]};}
const uiStage={};
function addEvidence(items){const r=AS.appendItems(st,items,opts());if(r&&r.ok===false){$('status').textContent='Could not save ('+(r.reason||'error')+'). Your progress on screen may not persist.';}reload();}
function labPassed(id){return(cs&&cs.evidence||[]).some(e=>e.method==='lab'&&e.objectiveId==='lab:'+id&&e.outcome&&e.outcome.pass===true&&!e.recheck);}
const mastered=id=>partsFor(id).mastered;
function examSig(s){return ExamView.bankSignature(s,lessonsById);}
function examPassed(s){return(cs&&cs.evidence||[]).some(e=>e.method==='exam'&&e.objectiveId==='exam:'+s.id&&e.outcome&&e.outcome.pass===true&&e.signature===examSig(s)&&!e.recheck);}
const lessonsDone=s=>s.legacyIds.every(mastered);
const stageDone=s=>lessonsDone(s)&&examPassed(s);
const stageById=Object.create(null);
function stageOpen(s){return s.parents.every(p=>stageDone(stageById[p]));}
function lessonOpen(id){const s=stageById[C.lessons[id].stageId];if(!stageOpen(s))return false;return s.legacyIds.slice(0,s.legacyIds.indexOf(id)).every(mastered);}
function nextRequired(){for(const s of C.stages){if(!s.required)continue;if(!stageOpen(s))continue;const id=s.legacyIds.find(i=>!mastered(i));if(id)return id;}return null;}
function pct(){const core=C.stages.filter(s=>s.required).flatMap(s=>s.legacyIds);return core.length?Math.round(core.filter(mastered).length/core.length*100):0;}
function stageBlock(s,open){const o=stageOpen(s),n=s.legacyIds.filter(mastered).length;return `<details ${s.id===open?'open':''}><summary>${esc(s.title)} <span class="pill">${n}/${s.legacyIds.length}${s.required?'':' · elective'}${o?'':' · locked'}</span></summary>${lessonsDone(s)?`<button class="item" data-x="${s.id}">${examPassed(s)?'✓':'▶'} Stage exam (85% and every lesson covered)</button>`:''}${s.legacyIds.map(id=>`<button class="item" data-l="${id}" ${lessonOpen(id)?'':'disabled'} aria-current="${route.lesson===id}">${mastered(id)?'✓':lessonOpen(id)?'○':'🔒'} ${esc(C.lessons[id].title)}</button>`).join('')}</details>`;}
function outline(){const open=route.lesson?C.lessons[route.lesson].stageId:null;const inSem=new Set(C.semesters.flatMap(se=>se.stageIds));
  $('outline').innerHTML=`<div class="card"><b>Required course: ${pct()}%</b><div class="bar" aria-hidden="true"><i style="width:${pct()}%"></i></div></div>`+C.semesters.map(se=>`<h2>${esc(se.title)}</h2>`+se.stageIds.map(id=>stageBlock(stageById[id],open)).join('')).join('')+`<h2>Electives</h2>`+C.stages.filter(s=>!inSem.has(s.id)).map(s=>stageBlock(s,open)).join('');
  $('outline').querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{location.hash='#/exam/'+b.dataset.x;});
  $('outline').querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>go('lesson',b.dataset.l));}
function go(type,id){location.hash=type==='lesson'?'#/lesson/'+id:'#/'+(type||'');}
function parse(){const hh=location.hash.replace(/^#\/?/,'');if(hh==='progress')return{view:'progress'};if(hh==='notes')return{view:'notes'};if(hh.startsWith('exam/'))return{exam:hh.slice(5)};const h=location.hash.replace(/^#\/?/,''),q=new URLSearchParams(location.search);let m;
  if((m=h.match(/^lesson[-/](\d\d)$/))||(m=[0,q.get('lesson')])[1]&&/^\d\d$/.test(m[1]))return{lesson:m[1]};
  if(h.startsWith('search/'))return{search:decodeURIComponent(h.slice(7))};return{};}
function home(){const n=nextRequired(),l=n&&C.lessons[n];$('main').innerHTML=`<p class="eyebrow">Producer Academy · Music production & engineering</p><h1>${pct()?'Welcome back':'Start here'}</h1>
 <article><h2>${n?'Continue: '+esc(l.title):'All required lessons mastered'}</h2>${n?`<p>Why this one: it is the first unmastered lesson in the earliest unlocked required stage (${esc(C.stages.find(s=>s.id===l.stageId).title)}). ${l.minutes} minutes.</p><button class="primary" id="go">${pct()?'Resume':'Begin'} →</button>`:'<p>Review your portfolio and electives.</p>'}</article>
 <article><h2>Your path</h2><p>${C.stages.filter(s=>s.required).length} required stages across four semesters, plus electives. Every one of the 72 original lessons is included; advanced ones sit in clearly marked electives rather than being dropped.</p></article>`;
  if(n)$('go').onclick=()=>go('lesson',n);}
function lessonPage(id){if(!lessonsById[id])return home();if(!lessonOpen(id)){const need=C.stages.find(s=>s.id===C.lessons[id].stageId);$('main').innerHTML=`<h1>${esc(C.lessons[id].title)}</h1><div class="callout"><b>Locked.</b> Finish the previous lessons and stages first (${esc(need.title)} requires ${need.parents.map(p=>esc(stageById[p].title)).join(', ')||'the lessons before it'}). <button class="primary" id="go">Go to next required lesson</button></div>`;const n=nextRequired();if(n)$('go').onclick=()=>go('lesson',n);return;}
  const el=$('main');LessonView.render(el,lessonsById[id],{stage:uiStage[id],objectives:i=>C.lessons[i].objectives,requiredLabs:i=>C.lessons[i].labs||[],extra:i=>extra[i]||null,practical:i=>SCORELAB[i]&&window.ScoreLab?{id:SCORELAB[i],title:'Score Lab: fix the Bass routing',mount:box=>ScoreLab.mount(box,{onResult:(res,rec)=>{addEvidence([AS.makeEvidence({lessonId:i,objectiveId:'lab:'+SCORELAB[i],attemptId:String(res.attemptId||Date.now()),method:'lab',signature:res.fixtureHash,sigKey:'lab:'+SCORELAB[i],rubricVersion:String(res.rubricVersion||'v1'),outcome:{pass:res.status==='passed',score:res.total,status:res.status,criticalFailures:res.criticalFailures,objectives:(res.objectives||[]).map(o=>({id:o.id,points:o.points,max:o.max,feedbackCode:o.feedbackCode}))}})]);outline();}})}:null,labPassed,evidence:evFor,parts:partsFor,
   onStage:x=>{uiStage[id]=x;try{sessionStorage.setItem('academy-stage-'+id,x);}catch{}},
   recordQuiz:(i,r)=>{addEvidence([AS.makeEvidence({lessonId:i,objectiveId:i+':check',attemptId:'q'+Date.now(),method:'quiz',signature:r.sig,sigKey:'lesson:'+i,rubricVersion:'quiz-v1',itemVersion:r.sig,outcome:{pass:!!r.passed,score:r.right,total:r.total,results:r.results}})]);outline();},
   setPractice:(i,v)=>{addEvidence([AS.makeEvidence({lessonId:i,objectiveId:i+':practice',attemptId:'p'+Date.now(),method:'practice',outcome:{pass:!!v,selfReported:true}})]);outline();},
   setNote:(i,t)=>{clearTimeout(noteT);noteT=setTimeout(()=>{if(String(t).trim()){addEvidence([AS.makeNote(i,String(t).slice(0,30000))]);outline();const m=document.querySelector('.mastery');if(m&&partsFor(i).mastered)m.innerHTML='<b>Lesson mastered ✓</b>';}},700);}});}
let noteT=0;
function searchPage(q){$('q').value=q;const r=AcademySearch.query(q);$('main').innerHTML=`<h1>Search: ${esc(q)}</h1><ul class="res">${r.slice(0,30).map(x=>`<li><a href="#/lesson/${x.lessonId}"><b>${esc(x.title)}</b></a> <span class="pill">${esc(x.stageId)}</span><br><small>${esc(x.snippet||x.objective||'')}</small></li>`).join('')||'<li>No results. Try a simpler term (e.g. “EQ”, “chord”, “sidechain”).</li>'}</ul>`;}
function showMigration(pv){const c=pv.counts;$('main').innerHTML=`<h1>Bring your earlier progress</h1><article><p>We found progress from earlier versions on this browser. Nothing has been changed. Preview: <b>${c.imported||0}</b> items to import, <b>${c.duplicate||0}</b> duplicates, <b>${c.recheck||0}</b> to re-check (the question bank or lab rules changed), <b>${c.unresolved||0}</b> that could not be matched (kept in an archive).</p><p>Importing keeps your old data untouched and takes a raw snapshot first. Past passes on changed questions are kept as history but you will re-check them before they count.</p><button class="primary" id="imp">Import and continue</button> <button class="ghost" id="skp">Start fresh (keep old data)</button></article>`;$('imp').onclick=()=>{const r=migrate();if(r&&r.ok===false){$('status').textContent='Import failed ('+r.reason+'). Nothing was changed.';return;}reload();draw();};$('skp').onclick=()=>{AS.appendItems(st,[],opts());reload();draw();};}
function examPage(id){const sg=stageById[id];if(!sg||!lessonsDone(sg)){$('main').innerHTML='<h1>Stage exam</h1><div class="callout"><b>Locked.</b> Master every lesson in the stage first.</div>';return;}ExamView.mount($('main'),{stage:sg,lessons:lessonsById,titles:Object.fromEntries(Object.entries(C.lessons).map(([k,v])=>[k,v.title])),storage:st,evidenceApi:{makeEvidence:AS.makeEvidence,append:items=>{addEvidence(items);outline();}},onDone:()=>{reload();outline();}});}
function draw(){if(!cs&&AS.previewMigration){const pv=ensure();if(pv)return showMigration(pv);}route=parse();outline();if(route.view==='progress')Portability.mountProgress($('main'),{course:C,lessons:CUR,opts,storage:st});else if(route.view==='notes')Portability.mountNotes($('main'),{course:C,lessons:CUR,opts,storage:st});else if(route.exam)examPage(route.exam);else if(route.search!=null)searchPage(route.search);else if(route.lesson)lessonPage(route.lesson);else home();$('outline').classList.remove('open');$('menu').setAttribute('aria-expanded','false');}
async function boot(){
  try{const[a,b,w1,w2]=await Promise.all([fetch('../data/course.json').then(r=>r.json()),fetch('../../curriculum.json').then(r=>r.json()),fetch('../../content/pilot/lessons.json').then(r=>r.json()).catch(()=>({lessons:[]})),fetch('../../content/foundations/lessons.json').then(r=>r.json()).catch(()=>({lessons:[]}))]);C=a;CUR=b;[...w1.lessons,...w2.lessons].forEach(w=>{const id=PRIMARY[w.id];if(id)extra[id]=w;});}catch(e){$('main').textContent='Failed to load course: '+e.message;return;}
  CUR.forEach(l=>lessonsById[l.id]=l);C.stages.forEach(s=>stageById[s.id]=s);AcademySearch.init({course:C,curriculum:CUR});const pend=ensure();if(pend)showMigration(pend);
  $('menu').onclick=()=>{const o=$('outline').classList.toggle('open');$('menu').setAttribute('aria-expanded',String(o));};
  $('q').onkeydown=e=>{if(e.key==='Enter'&&e.target.value.trim())location.hash='#/search/'+encodeURIComponent(e.target.value.trim());};
  window.addEventListener('hashchange',draw);let labSeen=null;function syncLabs(){let raw='';try{raw=st.getItem('producer-academy-v3-lab-receipts')||'';}catch{}if(labSeen===null){labSeen=raw;return;}if(raw!==labSeen){labSeen=raw;if(cs){const r=migrate();if(r&&r.ok===false)$('status').textContent='Could not record lab result ('+r.reason+').';}}reload();}
  syncLabs();window.addEventListener('storage',()=>{syncLabs();draw();});window.addEventListener('focus',()=>{syncLabs();draw();});draw();}
boot();
})();
