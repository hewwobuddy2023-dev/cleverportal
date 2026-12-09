'use strict';
/* Canonical Producer Academy shell: ONE outline, search, resume, lesson reader for all 72 legacy ids (course.json crosswalk).
   Legacy routes (#lesson-NN, ?lesson=NN) resolve here. Stage gating: lessons in stage order; a stage opens when parent stages are complete. */
(function(){
const $=id=>document.getElementById(id),esc=LessonView.esc;
let C,CUR,state,lessonsById={},route={};
const KEY='producer-academy-shell-v1',LAB_KEY='producer-academy-v3-lab-receipts',LAB_COUNTS={eq:6,mix:6,synth:7,roll:4,voice:7,arrangement:6,dynamics:6,phase:5,sidechain:5,melody:7};
function load(){try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(s&&s.v===1)return s;}catch{}return{v:1,lessons:{},last:null};}
function save(){try{localStorage.setItem(KEY,JSON.stringify(state));}catch{$('status').textContent='Storage unavailable — progress will not persist.';}}
const ev=id=>state.lessons[id]||(state.lessons[id]={});
function labReceipts(){try{return JSON.parse(localStorage.getItem(LAB_KEY)||'{}')||{};}catch{return{};}}
function labPassed(id){return(labReceipts()[id]||[]).some(r=>r&&r.schema===1&&r.id===id&&r.passed===true&&Array.isArray(r.checks)&&r.checks.length===LAB_COUNTS[id]&&r.checks.every(c=>c&&c.ok===true));}
const mastered=id=>LessonView.lessonEvidence(lessonsById[id],ev(id),(C.lessons[id].labs||[]).every(labPassed)).mastered;
const stageDone=s=>s.legacyIds.every(mastered);
const stageById=Object.create(null);
function stageOpen(s){return s.parents.every(p=>stageDone(stageById[p]));}
function lessonOpen(id){const s=stageById[C.lessons[id].stageId];if(!stageOpen(s))return false;return s.legacyIds.slice(0,s.legacyIds.indexOf(id)).every(mastered);}
function nextRequired(){for(const s of C.stages){if(!s.required)continue;if(!stageOpen(s))continue;const id=s.legacyIds.find(i=>!mastered(i));if(id)return id;}return null;}
function pct(){const core=C.stages.filter(s=>s.required).flatMap(s=>s.legacyIds);return core.length?Math.round(core.filter(mastered).length/core.length*100):0;}
function stageBlock(s,open){const o=stageOpen(s),n=s.legacyIds.filter(mastered).length;return `<details ${s.id===open?'open':''}><summary>${esc(s.title)} <span class="pill">${n}/${s.legacyIds.length}${s.required?'':' · elective'}${o?'':' · locked'}</span></summary>${s.legacyIds.map(id=>`<button class="item" data-l="${id}" ${lessonOpen(id)?'':'disabled'} aria-current="${route.lesson===id}">${mastered(id)?'✓':lessonOpen(id)?'○':'🔒'} ${esc(C.lessons[id].title)}</button>`).join('')}</details>`;}
function outline(){const open=route.lesson?C.lessons[route.lesson].stageId:null;const inSem=new Set(C.semesters.flatMap(se=>se.stageIds));
  $('outline').innerHTML=`<div class="card"><b>Required course: ${pct()}%</b><div class="bar" aria-hidden="true"><i style="width:${pct()}%"></i></div></div>`+C.semesters.map(se=>`<h2>${esc(se.title)}</h2>`+se.stageIds.map(id=>stageBlock(stageById[id],open)).join('')).join('')+`<h2>Electives</h2>`+C.stages.filter(s=>!inSem.has(s.id)).map(s=>stageBlock(s,open)).join('');
  $('outline').querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>go('lesson',b.dataset.l));}
function go(type,id){location.hash=type==='lesson'?'#/lesson/'+id:'#/'+(type||'');}
function parse(){const h=location.hash.replace(/^#\/?/,''),q=new URLSearchParams(location.search);let m;
  if((m=h.match(/^lesson[-/](\d\d)$/))||(m=[0,q.get('lesson')])[1]&&/^\d\d$/.test(m[1]))return{lesson:m[1]};
  if(h.startsWith('search/'))return{search:decodeURIComponent(h.slice(7))};return{};}
function home(){const n=nextRequired(),l=n&&C.lessons[n];$('main').innerHTML=`<p class="eyebrow">Producer Academy · Music production & engineering</p><h1>${pct()?'Welcome back':'Start here'}</h1>
 <article><h2>${n?'Continue: '+esc(l.title):'All required lessons mastered'}</h2>${n?`<p>Why this one: it is the first unmastered lesson in the earliest unlocked required stage (${esc(C.stages.find(s=>s.id===l.stageId).title)}). ${l.minutes} minutes.</p><button class="primary" id="go">${pct()?'Resume':'Begin'} →</button>`:'<p>Review your portfolio and electives.</p>'}</article>
 <article><h2>Your path</h2><p>${C.stages.filter(s=>s.required).length} required stages across four semesters, plus electives. Every one of the 72 original lessons is included; advanced ones sit in clearly marked electives rather than being dropped.</p></article>`;
  if(n)$('go').onclick=()=>go('lesson',n);}
function lessonPage(id){if(!lessonsById[id])return home();if(!lessonOpen(id)){const need=C.stages.find(s=>s.id===C.lessons[id].stageId);$('main').innerHTML=`<h1>${esc(C.lessons[id].title)}</h1><div class="callout"><b>Locked.</b> Finish the previous lessons and stages first (${esc(need.title)} requires ${need.parents.map(p=>esc(stageById[p].title)).join(', ')||'the lessons before it'}). <button class="primary" id="go">Go to next required lesson</button></div>`;const n=nextRequired();if(n)$('go').onclick=()=>go('lesson',n);return;}
  state.last=id;save();const el=$('main');LessonView.render(el,lessonsById[id],{stage:ev(id).stage,objectives:i=>C.lessons[i].objectives,requiredLabs:i=>C.lessons[i].labs||[],labPassed,evidence:i=>ev(i),
   onStage:s=>{ev(id).stage=s;save();},recordQuiz:(i,r)=>{const e=ev(i);e.attempts=(e.attempts||0)+1;e.quiz={sig:r.sig,passed:r.passed||(e.quiz&&e.quiz.sig===r.sig&&e.quiz.passed),last:r.right,total:r.total};e.history=[...(e.history||[]),{at:Date.now(),right:r.right,sig:r.sig}].slice(-20);save();outline();},
   setPractice:(i,v)=>{ev(i).practice=v;save();outline();},setNote:(i,t)=>{ev(i).note=String(t).slice(0,30000);save();outline();}});}
function searchPage(q){$('q').value=q;const r=window.AcademySearch?AcademySearch.query(q):[];$('main').innerHTML=`<h1>Search: ${esc(q)}</h1><ul class="res">${r.slice(0,30).map(x=>`<li><a href="#/lesson/${x.lessonId}"><b>${esc(x.title)}</b></a> <span class="pill">${esc(x.stageId)}</span><br><small>${esc(x.snippet||x.objective||'')}</small></li>`).join('')||'<li>No results. Try a simpler term (e.g. “EQ”, “chord”, “sidechain”).</li>'}</ul>`;}
function draw(){route=parse();outline();if(route.search!=null)searchPage(route.search);else if(route.lesson)lessonPage(route.lesson);else home();$('outline').classList.remove('open');$('menu').setAttribute('aria-expanded','false');}
async function boot(){
  try{const[a,b]=await Promise.all([fetch('../data/course.json').then(r=>r.json()),fetch('../../curriculum.json').then(r=>r.json())]);C=a;CUR=b;}catch(e){$('main').textContent='Failed to load course: '+e.message;return;}
  CUR.forEach(l=>lessonsById[l.id]=l);C.stages.forEach(s=>stageById[s.id]=s);state=load();
  $('menu').onclick=()=>{const o=$('outline').classList.toggle('open');$('menu').setAttribute('aria-expanded',String(o));};
  $('q').onkeydown=e=>{if(e.key==='Enter'&&e.target.value.trim())location.hash='#/search/'+encodeURIComponent(e.target.value.trim());};
  window.addEventListener('hashchange',draw);window.addEventListener('storage',draw);draw();}
boot();
})();
