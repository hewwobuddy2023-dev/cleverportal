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
/* Video checkpoints (app/academy/video.js): content/video/lesson-NN.json optional. Absent file = no Watch step. Video never affects mastery. */
const videoCache={};
let videoIndex=null;function videoIds(){return videoIndex||(videoIndex=fetch('../../content/video/index.json').then(r=>r.ok?r.json():{lessons:[]}).then(d=>Array.isArray(d.lessons)?d.lessons:[]).catch(()=>[]));}
function loadVideo(id){if(id in videoCache)return Promise.resolve(videoCache[id]);return videoIds().then(ids=>ids.indexOf(id)<0?null:fetch('../../content/video/lesson-'+id+'.json').then(r=>r.ok?r.json():null)).then(d=>{videoCache[id]=d&&Array.isArray(d.segments)?d:null;return videoCache[id];}).catch(()=>{videoCache[id]=null;return null;});}
function videoEvidence(e){return AS.makeEvidence({lessonId:String(e.lessonId),objectiveId:'video:'+e.segmentId,attemptId:'video-'+e.checkpointId+'-'+e.at,method:'video',rubricVersion:'video-v1',sigKey:'video:'+e.lessonId,at:Number(e.at)||Date.now(),
  outcome:{pass:e.correct===true,correct:e.correct===true,checkpointId:String(e.checkpointId),segmentId:String(e.segmentId)}});}
function mountVideo(id,box){const d=videoCache[id];if(!d||!window.VideoCheckpoints){box.textContent='Video checkpoints are unavailable in this browser.';return null;}
  return VideoCheckpoints.mount(box,{lessonId:id,segments:d.segments,onEvidence:e=>{addEvidence([videoEvidence(e)]);}});}
/* Exam item map (app/data/item-map.json), fetched once. A missing or invalid file gives null: the exam keeps legacy per-lesson grading. */
const LOW_COVERAGE_NOTICE='Objective coverage data unavailable - this attempt uses lesson-level grading and is recorded as provisional';
let itemMapP=null,drawSeq=0;function itemMap(){return itemMapP||(itemMapP=fetch('../data/item-map.json').then(r=>r.ok?r.json():null).catch(()=>null));}
/* Persisted stage-exam status (ExamView.statusFor). Shown on the outline rows, the stage page and the exam page. */
/* Provisional exam evidence (outcome.provisional, written when the item map is unavailable) never satisfies the stage gate: its pass is shown as not passed. */
const isProvisionalPass=e=>!!(e&&e.method==='exam'&&e.outcome&&e.outcome.provisional===true&&e.outcome.pass===true);
function gateEvidence(evs){return evs.map(e=>isProvisionalPass(e)?Object.assign({},e,{outcome:Object.assign({},e.outcome,{pass:false})}):e);}
function examStat(s){return ExamView.statusFor(s.id,gateEvidence(cs&&cs.evidence||[]),examSig(s));}
function provisionalOnly(s){return(cs&&cs.evidence||[]).some(e=>isProvisionalPass(e)&&e.objectiveId==='exam:'+s.id&&e.signature===examSig(s))&&!examPassed(s);}
function examLine(s){const x=examStat(s),sc=x.score!=null?' ('+x.score+'%)':'';const pv=provisionalOnly(s)?' A provisional (lesson-level) pass does not count toward the stage gate.':'';return (x.state==='passed'?'Stage exam passed'+sc+'.':x.state==='failed'?'Last stage exam not passed'+sc+'.':'Stage exam not taken yet for the current question bank.')+pv;}
function examTag(s){const x=examStat(s);return x.state==='passed'?' · exam passed':x.state==='failed'?' · exam not passed':'';}
/* EarCheck panel (app/academy/earcheck.js, loaded after the audio owner): content/earcheck/index.json lists lessons that show it;
   content/earcheck/lesson-NN.json gives its seed and count. Text-transcript answers are 'ear-fallback' and never count as competence. */
const earCache={};let earIndex=null;
function earIds(){return earIndex||(earIndex=Promise.resolve(window.AcademyEarCheck).then(()=>fetch('../../content/earcheck/index.json')).then(r=>r.ok?r.json():{lessons:[]}).then(d=>Array.isArray(d.lessons)?d.lessons:[]).catch(()=>[]));}
function loadEar(id){if(id in earCache)return Promise.resolve(earCache[id]);return earIds().then(ids=>ids.indexOf(id)<0?null:fetch('../../content/earcheck/lesson-'+id+'.json').then(r=>r.ok?r.json():null)).then(d=>{earCache[id]=d&&typeof d==='object'?d:null;return earCache[id];}).catch(()=>{earCache[id]=null;return null;});}
function earEvidence(e){const fallback=e.method==='ear-fallback',o=Object.assign({},e.outcome||{});if(fallback){o.pass=false;o.competence=false;}
  return AS.makeEvidence({lessonId:e.lessonId?String(e.lessonId):null,objectiveId:String(e.objectiveId||'ear-check'),attemptId:String(e.attemptId),method:fallback?'ear-fallback':'ear',rubricVersion:String(e.rubricVersion||'ear-v1'),signature:e.signature,sigKey:e.sigKey,itemVersion:e.itemVersion,at:Number(e.at)||Date.now(),outcome:o});}
function mountEar(id,box){const d=earCache[id];if(!d||!window.EarCheck){box.textContent='Ear check is unavailable in this browser.';return null;}
  const hasAudioApi=!!(window.AudioContext||window.webkitAudioContext);
  return EarCheck.mount(box,{seed:Number(d.seed)||1,count:Number(d.count)||6,audio:hasAudioApi?audio:null,lessonId:id,objectiveId:d.objectiveId||'ear-check',storage:st,onEvidence:e=>{addEvidence([earEvidence(e)]);}});}
/* Academy review queue (app/academy/review.js): misses from canonical evidence; a revisit record is appended, never a pass. */
function reviewHint(){const n=window.ReviewQueue?ReviewQueue.due(cs&&cs.evidence||[],Date.now()).length:0;return n?`<article><h2>Reviews due</h2><p><a href="#/review">${n} ${n===1?'review':'reviews'} due</a></p></article>`:'';}
function reviewPage(){const el=$('main');el.innerHTML='<p class="eyebrow">Producer Academy</p><h1 id="rv-h" tabindex="-1">Review</h1><p>Misses from knowledge checks, stage exams and Score Labs come back here on a spaced schedule (1, 3, 7, then 14 days). Marking an item revisited does not clear it; only a later pass does.</p><div id="rv-box"></div>';
  if(!window.ReviewQueue){$('rv-box').textContent='Review is unavailable in this browser.';return;}
  const titles=Object.fromEntries(Object.entries(C.lessons).map(([k,v])=>[k,v.title]));
  view=ReviewQueue.mount($('rv-box'),{evidence:()=>cs&&cs.evidence||[],titles,onOpenLesson:id=>{location.hash='#/lesson/'+id;},onRevisit:rec=>{addEvidence([AS.makeEvidence(rec)]);outline();}});}
/* Portfolio (app/academy/portfolio.js): manual evidence saved through the shell's evidence append. */
function portfolioPage(){const el=$('main');el.innerHTML='<h1 id="pf-h" tabindex="-1">Portfolio</h1><p>Save evidence of your own work: a reflection of at least 40 characters linked to a lesson. Files are never uploaded; only their name, size and type are kept.</p><div id="pf-box"></div>';
  if(!window.Portfolio){$('pf-box').textContent='Portfolio is unavailable in this browser.';return;}
  view=Portfolio.mount($('pf-box'),{storage:st,evidenceApi:{append:item=>addEvidence([item])},lessons:CUR.map(l=>({id:l.id,title:l.title})),entries:()=>cs&&cs.evidence||[]});}
/* Generic Score Lab wiring: any lab def registered with ScoreLabKit (app/scorelab/labs/<id>.js) that a lesson lists in course.json `labs` is mounted inline. */
function kitDef(id){const K=window.ScoreLabKit;if(!K||typeof K.get!=='function'||typeof K.mount!=='function')return null;const d=K.get(String(id));return d&&d.id===id?d:null;}
function labEvidence(lessonId,labId,res){res=res||{};return AS.makeEvidence({lessonId,objectiveId:'lab:'+labId,attemptId:String(res.attemptId||Date.now()),method:'lab',signature:res.fixtureHash||(res.fixture&&res.fixture.hash)||String(res.rubricVersion||'v1'),sigKey:'lab:'+labId,rubricVersion:String(res.rubricVersion||'v1'),
  outcome:{pass:res.status==='passed',score:res.total,status:res.status,criticalFailures:res.criticalFailures,objectives:(res.objectives||[]).map(o=>({id:o.id,points:o.points,max:o.max,feedbackCode:o.feedbackCode}))}});}
/* Redraw the mastery status line and the outline after evidence is saved, without reloading. Only the .mastery line is rewritten
   (the open lesson stage and any mounted Score Lab keep their state). Text mirrors lesson-view.js (Needs: ... / Lesson mastered). */
function refreshStatus(id){outline();if(route.lesson!==id)return;const m=$('main')&&$('main').querySelector('.mastery');if(!m)return;const p=partsFor(id);
  m.innerHTML=p.mastered?'<b>Lesson mastered ✓</b>':'Needs: '+[!p.quiz&&'100% check',!p.practice&&'practice recorded',!p.note&&'written note',!p.lab&&'required lab'].filter(Boolean).join(', ');
  /* Continue/Previous follow mastery: refresh the nav block of the open lesson too (lesson-view.js refreshNav). */
  if(view&&typeof view.refreshNav==='function')view.refreshNav();}
/* Result announcements (T-32): quiz, Score Lab and stage-exam results are written to #result-live. Focus never moves for them. */
function announceResult(text){const a=$('result-live');if(!a)return;a.textContent='';setTimeout(()=>{a.textContent=String(text||'').trim();},40);}
function labResultText(res){res=res||{};return 'Score Lab result: '+(res.status==='passed'?'passed':'needs work')+(res.total!=null?', '+res.total+' points':'')+'.';}
/* Note drafts (T-22): unsaved note text is kept in this browser while the learner types, so an interruption does not lose it. */
const draftApi={key:id=>'academy-note-draft:'+id,
  get(id){try{const j=JSON.parse(st.getItem(draftApi.key(id))||'null');return j&&typeof j.text==='string'?j:null;}catch{return null;}},
  set(id,text){try{st.setItem(draftApi.key(id),JSON.stringify({text:String(text).slice(0,30000),at:Date.now()}));}catch{}},
  clear(id){try{st.removeItem(draftApi.key(id));}catch{}}};
/* Lesson cursor (T-22): the stage a learner last had open in a lesson is restored when the lesson is opened again (and from a bookmark to that lesson). */
const CURSOR_KEY=id=>'academy-cursor:'+id;
function cursorGet(id){try{const v=st.getItem(CURSOR_KEY(id));return typeof v==='string'&&/^[a-z]{3,8}$/.test(v)?v:null;}catch{return null;}}
function cursorSet(id,stg){try{st.setItem(CURSOR_KEY(id),String(stg));}catch{}}
/* Before-you-start text for a Score Lab (T-12). Only facts the code enforces: evidence is saved on Submit; drafts persist in this browser. */
function labStarted(lid){const drafted=()=>{try{return !!(window.ScoreLabKit&&ScoreLabKit.draftKey&&st.getItem(ScoreLabKit.draftKey(lid)));}catch{return false;}};
  return (cs&&cs.evidence||[]).some(e=>e.method==='lab'&&e.objectiveId==='lab:'+lid)||drafted();}
function labIntro(i,d){const L=C.lessons[i],stg=C.stages.find(x=>x.id===L.stageId),lid=d?d.id:SCORELAB[i];
  return{outcome:d?'Complete the task in this Score Lab and submit a scored result.':'Make the routing edit in this Score Lab and submit a scored result.',
    evidence:(d&&d.evaluation?'Scored by a '+d.evaluation:'Scored by the lab rubric.')+' A result is saved only when you press Submit.',
    prerequisites:'This lesson is open: the earlier lessons in '+(stg?stg.title:'this stage')+' are mastered.',
    minutes:L.minutes,objectives:L.objectives,started:labStarted(lid),
    device:'Keyboard and mouse. Tested in desktop Chromium only so far; iOS Safari and Chromebook runs are still pending, so use a desktop browser if a control does not respond.'};}
function practicals(i){const out=[];
  if(SCORELAB[i]&&window.ScoreLab)out.push({id:SCORELAB[i],title:'Score Lab: fix the Bass routing',intro:labIntro(i,null),mount:box=>ScoreLab.mount(box,{onResult:res=>{addEvidence([labEvidence(i,SCORELAB[i],res)]);refreshStatus(i);announceResult(labResultText(res));}})});
  (C.lessons[i].labs||[]).forEach(lid=>{const d=kitDef(lid);if(d)out.push({id:d.id,title:d.title||('Score Lab: '+d.id),intro:labIntro(i,d),mount:box=>ScoreLabKit.mount(box,d.id,{onResult:res=>{addEvidence([labEvidence(i,d.id,res)]);refreshStatus(i);announceResult(labResultText(res));}})});});
  return out;}
const labsOf=id=>(C.lessons[id].labs||[]).concat(SCORELAB[id]?[SCORELAB[id]]:[]);
function required(id){return['quiz','practice'].concat(labsOf(id).length?['lab']:[]);}
function opts(){const labLessons={};Object.values(C.lessons).forEach(l=>(l.labs||[]).forEach(x=>labLessons[x]=l.id));
  return{lessonIds:Object.keys(lessonsById),objectives:Object.fromEntries(Object.entries(C.lessons).map(([k,v])=>[k,v.objectives.map(o=>o.id)])),labIds:Object.keys(LAB_COUNTS),labLessons,requiredLabs:Object.fromEntries(Object.keys(lessonsById).map(i=>[i,labsOf(i)])),signatures:sigs(),required:Object.fromEntries(Object.keys(lessonsById).map(i=>[i,required(i)]))};}
function reload(){const r=AS.loadCanonical(st);cs=r.state||null;partsCache={};}
function migrate(){return AS.stageAndPromote(st,opts());}
/* Fresh browser with legacy data: the preview is shown when something can be imported, re-checked, or could not be read (a corrupt legacy key is never silent). */
function ensure(){reload();if(!cs){const pv=AS.previewMigration(st,opts());if(pv&&pv.counts&&(pv.counts.imported||pv.counts.recheck||(pv.corruptKeys&&pv.corruptKeys.length))){return pv;}AS.appendItems(st,[],opts());}return null;}
function partsFor(id){if(partsCache[id])return partsCache[id];if(!cs)return partsCache[id]={quiz:false,practice:false,note:false,lab:!(C.lessons[id].labs||[]).length,mastered:false};
  const m=meth=>AS.derive(cs,{lessonIds:[id],required:{[id]:[meth]},signatures:sigs()})[id].status==='mastered';
  /* Lab requirement: EVERY lab listed for the lesson must have a passing receipt (lesson 41 has dynamics AND balance). derive('lab') alone is any-of. */
  const labsReq=labsOf(id).length>0;const p={quiz:m('quiz'),practice:m('practice'),lab:labsReq?labsOf(id).every(labPassed):true,note:(cs.notes||[]).some(n=>n.target===id&&String(n.text||'').trim().length>=20)};
  p.mastered=p.quiz&&p.practice&&p.lab&&p.note;return partsCache[id]=p;}
function evFor(id){const e=(cs&&cs.evidence||[]).filter(x=>x.lessonId===id);const notes=(cs&&cs.notes||[]).filter(n=>n.target===id);const last=notes[notes.length-1];
  return{attempts:e.filter(x=>x.method==='quiz'&&x.origin==='academy').length,note:last?last.text:'',stage:uiStage[id]};}
const uiStage={};
function addEvidence(items){const r=AS.appendItems(st,items,opts());if(r&&r.ok===false){$('status').textContent='Could not save ('+(r.reason||'error')+'). Your progress on screen may not persist.';}reload();return r;}
function labPassed(id){return(cs&&cs.evidence||[]).some(e=>e.method==='lab'&&e.objectiveId==='lab:'+id&&e.outcome&&e.outcome.pass===true&&!e.recheck);}
const mastered=id=>partsFor(id).mastered;
function examSig(s){return ExamView.bankSignature(s,lessonsById);}
/* The stage gate: a coverage-checked pass only. A provisional (lesson-level, item map missing) pass is recorded but does not satisfy the gate. */
function examPassed(s){return(cs&&cs.evidence||[]).some(e=>e.method==='exam'&&e.objectiveId==='exam:'+s.id&&e.outcome&&e.outcome.pass===true&&e.outcome.provisional!==true&&e.signature===examSig(s)&&!e.recheck);}
const sigOf=id=>LessonView.bankSig(lessonsById[id]);
const examInfo=s=>{const i=ExamView.examStatus(cs&&cs.evidence||[],s.id,examSig(s),sigOf);return Object.assign(i,{passed:examPassed(s)});};
const lessonsDone=s=>s.legacyIds.every(mastered);
const stageDone=s=>lessonsDone(s)&&examPassed(s);
const stageById=Object.create(null);
function stageOpen(s){return s.parents.every(p=>stageDone(stageById[p]));}
function lessonOpen(id){const s=stageById[C.lessons[id].stageId];if(!stageOpen(s))return false;return s.legacyIds.slice(0,s.legacyIds.indexOf(id)).every(mastered);}
function nextRequired(){for(const s of C.stages){if(!s.required)continue;if(!stageOpen(s))continue;const id=s.legacyIds.find(i=>!mastered(i));if(id)return id;}return null;}
function pct(){const core=C.stages.filter(s=>s.required).flatMap(s=>s.legacyIds);return core.length?Math.round(core.filter(mastered).length/core.length*100):0;}
const openStages=new Set();
/* Welcome and preferences. Preferences are a note-like record in producer-academy-prefs-v1; nothing reads the experience value to gate a lesson. */
const EXP=[['new','I am new to music production'],['some','I have some DAW experience'],['experienced','I produce regularly']];
const PREFS_KEY='producer-academy-prefs-v1',FIRST='06';
function prefs(){try{const j=JSON.parse(st.getItem(PREFS_KEY)||'null');if(j&&j.schema===1)return j;}catch{}return{schema:1,experience:'',welcome:'pending'};}
function savePrefs(patch){const p=Object.assign(prefs(),patch,{updated:Date.now()});try{st.setItem(PREFS_KEY,JSON.stringify(p));}catch{}return p;}
/* A profile is fresh when it has no canonical or legacy progress. Legacy v4 progress (a resume pointer, lesson, lab or exam record) is not fresh. */
function legacyProgress(){try{const j=JSON.parse(st.getItem('producer-academy-v4')||'null');return!!j&&(!!j.last||Object.keys(j.lessons||{}).length>0||Object.keys(j.labs||{}).length>0||Object.keys(j.exams||{}).length>0);}catch{return false;}}
function fresh(){return!(cs&&((cs.evidence||[]).length||(cs.notes||[]).length))&&!legacyProgress()&&!st.getItem('producer-academy-v3-lab-receipts');}
/* Previous/next follow the course order (stage order, then lesson order inside a stage). */
const FLAT=()=>C.stages.flatMap(s=>s.legacyIds);
function neighbours(id){const f=FLAT(),i=f.indexOf(id);if(i<0)return{prev:null,next:null};return{prev:i>0?{id:f[i-1],title:C.lessons[f[i-1]].title}:null,next:i<f.length-1?{id:f[i+1],title:C.lessons[f[i+1]].title,open:lessonOpen(f[i+1])}:null};}
/* Route changes are announced in the aria-live region; the new h1 takes focus (see draw). */
function announce(text){const a=$('announce');if(!a)return;a.textContent='';setTimeout(()=>{a.textContent=String(text||'').trim();},40);}
/* Outline: stage toggles are real buttons with aria-expanded; non-current stages start collapsed. Roving tabindex keeps ONE tab stop. */
const rowKey=x=>x.dataset.tog?'t'+x.dataset.tog:x.dataset.l?'l'+x.dataset.l:x.dataset.x?'x'+x.dataset.x:x.dataset.st?'o'+x.dataset.st:'';
const outlineRows=()=>[...$('outline').querySelectorAll('.stg-t, .stg-body:not([hidden]) button:not(:disabled)')];
function setRoving(key){const r=outlineRows();r.forEach(x=>x.tabIndex=-1);const t=(key&&r.find(x=>rowKey(x)===key))||r.find(x=>x.getAttribute('aria-current')==='true')||(route.lesson&&r.find(x=>rowKey(x)==='t'+C.lessons[route.lesson].stageId))||r[0];if(t)t.tabIndex=0;return t;}
function stageBlock(s,open){const o=stageOpen(s),n=s.legacyIds.filter(mastered).length,isOpen=s.id===open||openStages.has(s.id);let ex='';
  if(lessonsDone(s)){const i=examInfo(s);ex=`<button class="xb" data-x="${s.id}">${i.passed?'✓ Stage exam passed':i.lock?'⚠ Stage exam: re-pass '+i.lock.pending.length+' lesson check'+(i.lock.pending.length===1?'':'s')+' to retake':'▶ Stage exam (85% and every lesson covered)'}</button>`;}
  return `<section class="stg" data-stage="${s.id}"><h3><button type="button" class="stg-t" aria-expanded="${isOpen}" aria-controls="sg-${s.id}" data-tog="${s.id}">${esc(s.title)} <span class="pill">${n}/${s.legacyIds.length}${s.required?'':' · elective'}${o?'':' · locked'}${examTag(s)}</span></button></h3><div class="stg-body" id="sg-${s.id}" ${isOpen?'':'hidden'}><button class="ov" data-st="${s.id}">Stage overview</button>${ex}${s.legacyIds.map(id=>`<button class="item" data-l="${id}" ${lessonOpen(id)?'':'disabled title="Locked: finish the earlier lessons and stages first"'} aria-current="${route.lesson===id}">${mastered(id)?'✓':lessonOpen(id)?'○':'🔒'} ${esc(C.lessons[id].title)}</button>`).join('')}</div></section>`;}
function outline(){const af=document.activeElement,keep=af&&$('outline').contains(af)?rowKey(af):null;
  const open=route.lesson?C.lessons[route.lesson].stageId:(route.stage||null);const inSem=new Set(C.semesters.flatMap(se=>se.stageIds));
  $('outline').innerHTML=`<button type="button" class="ghost" id="oclose">Close outline</button><div class="card"><b>Required course: ${pct()}%</b><div class="bar" aria-hidden="true"><i style="width:${pct()}%"></i></div></div>`+C.semesters.map(se=>`<h2>${esc(se.title)}</h2>`+se.stageIds.map(id=>stageBlock(stageById[id],open)).join('')).join('')+`<h2>Electives</h2>`+C.stages.filter(s=>!inSem.has(s.id)).map(s=>stageBlock(s,open)).join('');
  const oc=$('oclose');if(oc)oc.onclick=()=>setOutline(false,true);
  $('outline').querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{focusNext=true;location.hash='#/exam/'+b.dataset.x;});
  $('outline').querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>{focusNext=true;go('lesson',b.dataset.l);});
  $('outline').querySelectorAll('[data-st]').forEach(b=>b.onclick=()=>{focusNext=true;location.hash='#/stage/'+b.dataset.st;});
  const t=setRoving(keep);if(keep&&t)t.focus();}
/* Outline as a sheet on narrow screens (T-14): role=dialog while open, Tab cycles inside, Escape closes and returns focus to the trigger. */
let outlineOn=false;const narrow=()=>matchMedia('(max-width: 860px)').matches;
/* While the outline sheet or the search overlay is open, the page behind it is inert and hidden from assistive tech (N3): every
   ancestor-level sibling of the open sheet (header, main, skip link, ...) gets inert + aria-hidden. Live regions and scripts are left alone.
   Recomputed on every change and restored when nothing is open. Focus returns only after the restore. */
const LIVE_IDS=['announce','result-live'];let inertNodes=[];
function syncInert(){inertNodes.forEach(n=>{n.inert=false;n.removeAttribute('inert');n.removeAttribute('aria-hidden');});inertNodes=[];
  const top=!$('sfs').hidden?$('sfs'):(outlineOn?$('outline'):null);if(!top)return;
  for(let node=top;node&&node.parentElement&&node!==document.body;node=node.parentElement){
    [...node.parentElement.children].forEach(s=>{if(s===node||s.tagName==='SCRIPT'||LIVE_IDS.includes(s.id))return;s.setAttribute('inert','');s.setAttribute('aria-hidden','true');inertNodes.push(s);});}}
function setOutline(on,restore){const a=$('outline'),m=$('menu');outlineOn=!!on&&narrow();
  a.classList.toggle('open',outlineOn);
  if(outlineOn){a.setAttribute('role','dialog');a.setAttribute('aria-modal','true');}else{a.removeAttribute('role');a.removeAttribute('aria-modal');}
  m.setAttribute('aria-expanded',String(outlineOn));
  syncInert();
  if(outlineOn){const t=setRoving(null)||$('oclose');t.focus();}
  else if(restore&&m.getClientRects().length)m.focus();}
function outlineStops(){return [$('oclose'),...outlineRows().filter(x=>x.tabIndex===0)].filter(Boolean);}
function setExpanded(id,on){const t=$('outline').querySelector('.stg-t[data-tog="'+id+'"]');const body=document.getElementById('sg-'+id);if(t)t.setAttribute('aria-expanded',String(on));if(body)body.hidden=!on;if(on)openStages.add(id);else openStages.delete(id);}
function outlineKeys(){const o=$('outline');
  o.addEventListener('focusin',e=>{const r=e.target.closest&&e.target.closest('.stg-t,.stg-body button');if(r&&r.tabIndex===-1){outlineRows().forEach(x=>x.tabIndex=-1);r.tabIndex=0;}});
  o.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('.stg-t');if(!t)return;setExpanded(t.dataset.tog,t.getAttribute('aria-expanded')!=='true');setRoving(rowKey(t));});
  /* Up/Down/Home/End move through visible rows; Right expands a stage (or enters an expanded one); Left collapses (or returns to the stage). */
  o.addEventListener('keydown',e=>{const cur=e.target.closest&&e.target.closest('.stg-t,.stg-body button');if(!cur)return;const r=outlineRows(),i=r.indexOf(cur),isTog=cur.classList.contains('stg-t'),expanded=isTog&&cur.getAttribute('aria-expanded')==='true';let n=null;
    if(e.key==='ArrowDown')n=r[Math.min(r.length-1,i+1)];
    else if(e.key==='ArrowUp')n=r[Math.max(0,i-1)];
    else if(e.key==='Home')n=r[0];
    else if(e.key==='End')n=r[r.length-1];
    else if(e.key==='ArrowRight'&&isTog){if(expanded)n=cur.closest('.stg').querySelector('.stg-body button:not(:disabled)');else setExpanded(cur.dataset.tog,true);}
    else if(e.key==='ArrowLeft'){if(expanded)setExpanded(cur.dataset.tog,false);else if(!isTog)n=cur.closest('.stg').querySelector('.stg-t');else return;}
    else return;
    e.preventDefault();const t=n||cur;setRoving(rowKey(t));t.focus();});
}
/* Stage page (#/stage/ID): breadcrumb, outcome, readiness checklist, lessons with status, and a preview that is always readable (locked or not). */
function stagePage(id){const el=$('main'),s=stageById[id];
  if(!s){el.innerHTML='<h1 id="stg-h" tabindex="-1">Stage not found</h1><p>No stage has the ID “'+esc(id)+'”.</p><p><a href="#/">Back to the course plan</a></p>';return;}
  const sem=C.semesters.find(x=>x.stageIds.includes(s.id)),ids=s.legacyIds,open=stageOpen(s),done=ids.filter(mastered).length,exam=examInfo(s);
  const pend=s.parents.filter(p=>!stageDone(stageById[p]));const nextId=ids.find(i=>lessonOpen(i)&&!mastered(i));
  const pre=pend.map(p=>{const ps=stageById[p],n=ps.legacyIds.filter(mastered).length;return `<li>${esc(ps.title)}: ${n}/${ps.legacyIds.length} lessons mastered${lessonsDone(ps)?', stage exam still to pass':''}</li>`;}).join('');
  const checks=[[done===ids.length,`All ${ids.length} lessons mastered (${done}/${ids.length})`],[!!exam.passed,'Stage exam passed'],...s.parents.map(p=>[stageDone(stageById[p]),'Prerequisite complete: '+stageById[p].title])];
  el.innerHTML=`<nav aria-label="Breadcrumb"><ol class="crumb"><li><a href="#/">Course plan</a></li><li>${esc(sem?sem.title:'Electives')}</li><li aria-current="page">${esc(s.title)}</li></ol></nav>
   <p class="eyebrow">${s.required?'Required stage':'Elective (optional)'} · about ${s.estimatedMinutes||0} min</p>
   <h1 id="stg-h" tabindex="-1">${esc(s.title)}</h1>
   ${open?'':`<div class="callout" role="note"><p><b>${s.required?'Locked until':'Preview only.'}</b> ${s.required?'the prerequisite stages below are complete:':'Electives can be previewed before their prerequisites. Their lessons open after:'}</p><ul>${pre}</ul><p>${s.required?'You can still read the outcome and objectives below.':'Electives are optional; nothing here is required.'}</p></div>`}${open?'':workedPreview(s)}
   <article><h2>Outcome</h2><p>${esc(s.outcome||'')}</p><h2>Applied project</h2><p>${esc(s.performanceEvidence||'')}</p></article>
   ${s.id==='S4-PORTFOLIO'?`<article><h2>Portfolio</h2><p><a class="primary" href="#/portfolio">Open your portfolio timeline</a> <span class="obj">${(cs&&cs.evidence||[]).filter(e=>e.method==='portfolio').length} entries saved</span></p></article>`:''}
   <article><h2>Readiness checklist</h2><ul>${checks.map(([ok,t])=>`<li>${ok?'✓ Done':'○ Not yet'}: ${esc(t)}</li>`).join('')}</ul><p class="obj" id="stg-exam">${esc(examLine(s))}</p></article>
   <article><h2>Items and status</h2><p class="obj">Each objective is covered by the check items in the item map. Lesson check status is shown; results are not recorded per item.</p><ul id="stg-items"><li>Loading item map…</li></ul></article>
   <article><h2>Lessons</h2><ol>${ids.map(i=>{const L=C.lessons[i],sx=mastered(i)?'Mastered ✓':lessonOpen(i)?'Open':'Locked';return `<li>${lessonOpen(i)?`<a href="#/lesson/${i}">${esc(L.title)}</a>`:esc(L.title)} <span class="pill">${sx}</span> <small>${L.minutes} min</small></li>`;}).join('')}</ol>${open&&nextId?`<p><a class="primary" href="#/lesson/${nextId}">Continue this stage</a></p>`:''}</article>
   <article><h2>Objectives preview</h2>${ids.map(i=>`<h3>${esc(C.lessons[i].title)}</h3><ul>${C.lessons[i].objectives.map(o=>`<li>${esc(o.text)}</li>`).join('')}</ul>`).join('')}</article>
   <p><a href="#/">Back to the course plan</a></p>`;
  fillItems(s);}
/* Items and status for the stage page (T-33): item-map objectives, with the lesson check status. Item-level results are not stored. */
function fillItems(s){itemMap().then(im=>{const box=$('stg-items');if(!box||route.stage!==s.id)return;
  if(!im||typeof im!=='object'){box.innerHTML='<li>Item map unavailable in this browser.</li>';return;}
  const labOnly=new Set(im['lab-or-practice-only']||[]),byObj=im.objectiveItems||{},rows=[];
  s.legacyIds.forEach(id=>{const quiz=partsFor(id).quiz;C.lessons[id].objectives.forEach(o=>{const n=(byObj[o.id]||[]).length;
    const status=n?n+' item'+(n===1?'':'s')+' · lesson check '+(quiz?'passed':'not yet passed'):labOnly.has(o.id)?'assessed through a Score Lab or practice':'no item yet';
    rows.push(`<li><b>${esc(o.id)}</b> ${esc(o.text)} <span class="pill">${esc(status)}</span></li>`);});});
  box.innerHTML=rows.join('')||'<li>No objectives.</li>';});}
/* One worked example for a locked stage (T-34). Picks the first lesson whose worked text contains no answer key of the stage. */
function workedPreview(s){const Ls=s.legacyIds.map(i=>lessonsById[i]).filter(Boolean);const keys=Ls.flatMap(L=>(L.questions||[]).map(q=>String(q.correct||'')).filter(a=>a.length>=4));
  const L=Ls.find(x=>typeof x.worked==='string'&&x.worked.trim()&&!keys.some(a=>x.worked.includes(a)));
  return L?`<article class="worked-preview"><h2>Worked example</h2><p>From “${esc(L.title)}”:</p><p>${esc(L.worked)}</p><p class="obj">Answer keys are never shown in locked previews.</p></article>`:'';}
/* Welcome (#/welcome, and the Home of a fresh profile until it is dismissed). The experience choice never gates anything. */
function welcomePage(){const el=$('main'),pr=prefs(),L=C.lessons[FIRST];
  el.innerHTML=`<p class="eyebrow">Producer Academy · Setup</p><h1 id="wel-h" tabindex="-1">Welcome: make your first project</h1>
   <fieldset><legend>Your experience (changes wording only; it never locks or skips a lesson)</legend>${EXP.map(([v,t])=>`<label><input type="radio" name="exp" value="${v}" ${pr.experience===v?'checked':''}> ${esc(t)}</label>`).join('')}</fieldset><p id="expst" role="status"></p>
   <article><h2>Your first guided project</h2><p>${esc(L.title)}: save a playable project, trace the route from each track to the output, and tell MIDI from rendered audio. About ${L.minutes} minutes.</p></article>
   <article><h2>Optional audio check</h2><p>Plays a generated test tone, not a musical example. Audio starts only after you press the button, and it stops by itself after 1.5 seconds or when you leave this page.</p><button type="button" class="ghost" id="aud">Play synthetic diagnostic tone</button> <span id="audst" role="status"></span>
   <fieldset id="tonectl"><legend>Technical test tone settings (synthetic diagnostic, not music)</legend>
   <p class="obj">Generated test tones for checking your output. Nothing plays until you press the test tone button.</p>
   <fieldset><legend>Variant</legend><label><input type="radio" name="tone-variant" value="A" checked> Variant A (sine synthetic test tone)</label><label><input type="radio" name="tone-variant" value="B"> Variant B (triangle synthetic test tone)</label></fieldset>
   <fieldset><legend>Position</legend><label><input type="radio" name="tone-pos" value="-1"> Left</label><label><input type="radio" name="tone-pos" value="0" checked> Centre</label><label><input type="radio" name="tone-pos" value="1"> Right</label></fieldset>
   <button type="button" class="ghost" id="tonego">Play synthetic technical test tone with these settings</button> <span id="tonest" role="status"></span></fieldset></article>
   <p><button type="button" class="primary" id="go">Start first project →</button> <button type="button" class="ghost" id="skipw">Skip for now</button></p>`;
  el.querySelectorAll('input[name=exp]').forEach(i=>i.onchange=()=>{savePrefs({experience:i.value});$('expst').textContent='Saved on this browser.';});
  $('go').onclick=()=>{savePrefs({welcome:'done'});go('lesson',FIRST);};
  $('skipw').onclick=()=>{savePrefs({welcome:'done'});location.hash='#/';draw();};
  $('aud').onclick=e=>{const s=$('audst');if(!audio){s.textContent='Audio is not available in this browser.';return;}const g=audio.gesture(e);if(!g.ok){s.textContent='Audio did not start ('+g.reason+').';return;}const r=audio.play('pilot-nav-keys-diag',{freq:261.6});if(!r.ok){s.textContent='Test tone unavailable ('+r.reason+').';return;}s.textContent='Playing a synthetic diagnostic tone: a generated 261.6 Hz sine test tone, not a musical example. It stops after 1.5 seconds.';setTimeout(()=>{if(r.player&&r.player.stop)r.player.stop();},1500);};
  /* Technical test tone controls (T-21): variant and position reach the controller's player when one is playing; otherwise they apply to the next press. */
  let tone=null,toneStop=0;const tonest=m=>{$('tonest').textContent=m;},posName=v=>v<0?'left':v>0?'right':'centre';
  el.querySelectorAll('input[name=tone-variant]').forEach(i=>i.onchange=()=>{if(tone&&tone.setVariant){const r=tone.setVariant(i.value);tonest(r.ok?'Variant '+i.value+' selected.':'Variant change unavailable ('+r.reason+').');}else tonest('Variant '+i.value+' selected. Press the test tone button to hear it.');});
  el.querySelectorAll('input[name=tone-pos]').forEach(i=>i.onchange=()=>{const v=Number(i.value);if(tone&&tone.setPosition){const r=tone.setPosition(v);tonest(r.ok?'Position '+posName(v)+'.':'Position change unavailable ('+r.reason+').');}else tonest('Position '+posName(v)+' selected. Press the test tone button to hear it.');});
  $('tonego').onclick=e=>{const s=$('tonest');if(!audio){s.textContent='Audio is not available in this browser.';return;}const g=audio.gesture(e);if(!g.ok){s.textContent='Audio did not start ('+g.reason+').';return;}
    if(tone&&tone.stop)tone.stop();clearTimeout(toneStop);const v=el.querySelector('input[name=tone-variant]:checked').value,p=Number(el.querySelector('input[name=tone-pos]:checked').value);
    const r=audio.play('pilot-chord-tones-diag',{variant:v,position:p});if(!r.ok){tone=null;s.textContent='Test tone unavailable ('+r.reason+').';return;}
    tone=r.player;s.textContent='Playing a synthetic technical test tone (variant '+v+', '+posName(p)+'): a generated test tone, not music. It stops after 3 seconds.';
    toneStop=setTimeout(()=>{if(tone&&tone.stop)tone.stop();tone=null;s.textContent='Synthetic technical test tone stopped.';},3000);};
}
function go(type,id){location.hash=type==='lesson'?'#/lesson/'+id:'#/'+(type||'');}
function parse(){const hh=location.hash.replace(/^#\/?/,'');if(hh==='progress')return{view:'progress'};if(hh==='notes')return{view:'notes'};if(hh==='portfolio')return{view:'portfolio'};if(hh==='review')return{review:true};if(hh==='welcome')return{welcome:true};if(hh.startsWith('stage/'))return{stage:decodeURIComponent(hh.slice(6))};if(hh.startsWith('exam/'))return{exam:hh.slice(5)};const h=location.hash.replace(/^#\/?/,''),q=new URLSearchParams(location.search);let m;
  if((m=h.match(/^lesson[-/](\d\d)$/))||(m=[0,q.get('lesson')])[1]&&/^\d\d$/.test(m[1]))return{lesson:m[1]};
  if(h.startsWith('search/'))return{search:(()=>{try{return decodeURIComponent(h.slice(7));}catch(e){return h.slice(7);}})()};return{};}
function legacyLast(){try{const j=JSON.parse(st.getItem('producer-academy-v4')||'null'),l=j&&j.last;return typeof l==='string'&&lessonsById[l]?l:null;}catch{return null;}}
const academyActive=()=>!!cs&&((cs.evidence||[]).some(e=>e.origin==='academy')||(cs.notes||[]).some(n=>n.origin==='academy'));
/* Resume: the legacy v4 `last` lesson is honoured only until the learner has academy-shell activity, and only if it is open and not yet mastered. */
function resumeTarget(){if(!academyActive()){const l=legacyLast();if(l&&lessonOpen(l)&&!mastered(l))return{id:l,legacy:true};}const n=nextRequired();return n?{id:n,legacy:false}:null;}
function home(){if(fresh()&&prefs().welcome!=='done'){welcomePage();return;}const rt=resumeTarget(),n=rt&&rt.id,l=n&&C.lessons[n];$('main').innerHTML=`<p class="eyebrow">Producer Academy · Music production & engineering</p><h1>${pct()?'Welcome back':'Start here'}</h1>
 <article><h2>${n?'Continue: '+esc(l.title):'All required lessons mastered'}</h2>${n?`<p>Why this one: ${rt.legacy?'it is where you stopped in an earlier version of the Academy':'it is the first unmastered lesson in the earliest unlocked required stage ('+esc(C.stages.find(s=>s.id===l.stageId).title)+')'}. ${l.minutes} minutes.</p><button class="primary" id="go">${pct()?'Resume':'Begin'} →</button>`:'<p>Review your portfolio and electives.</p>'}</article>
 ${reviewHint()}<article><h2>Your path</h2><p>${C.stages.filter(s=>s.required).length} required stages across four semesters, plus electives. Every one of the 72 original lessons is included; advanced ones sit in clearly marked electives rather than being dropped.</p></article>`;
  if(n)$('go').onclick=()=>go('lesson',n);}
function lessonPage(id){if(!lessonsById[id])return home();if(!(id in videoCache)||!(id in earCache)){$('main').innerHTML='<p>Loading lesson…</p>';Promise.all([loadVideo(id),loadEar(id)]).then(()=>draw());return;}if(!lessonOpen(id)){const need=C.stages.find(s=>s.id===C.lessons[id].stageId);$('main').innerHTML=`<h1>${esc(C.lessons[id].title)}</h1><div class="callout"><b>Locked.</b> Finish the previous lessons and stages first (${esc(need.title)} requires ${need.parents.map(p=>esc(stageById[p].title)).join(', ')||'the lessons before it'}). <button class="primary" id="go">Go to next required lesson</button></div>`;const n=nextRequired();if(n)$('go').onclick=()=>go('lesson',n);return;}
  const el=$('main');if(!uiStage[id]&&cursorGet(id))uiStage[id]=cursorGet(id);view=LessonView.render(el,lessonsById[id],{neighbours,navigate:i=>go('lesson',i),stage:uiStage[id],announceResult,draft:draftApi,objectives:i=>C.lessons[i].objectives,requiredLabs:i=>C.lessons[i].labs||[],extra:i=>extra[i]||null,practical:practicals,video:videoCache[id]?(box=>mountVideo(id,box)):null,earcheck:earCache[id]?(box=>mountEar(id,box)):null,labPassed,evidence:evFor,parts:partsFor,
   onStage:x=>{uiStage[id]=x;cursorSet(id,x);},
   recordQuiz:(i,r)=>{addEvidence([AS.makeEvidence({lessonId:i,objectiveId:i+':check',attemptId:'q'+Date.now(),method:'quiz',signature:r.sig,sigKey:'lesson:'+i,rubricVersion:'quiz-v1',itemVersion:r.sig,outcome:{pass:!!r.passed,score:r.right,total:r.total,results:r.results}})]);refreshStatus(i);},
   setPractice:(i,v)=>{addEvidence([AS.makeEvidence({lessonId:i,objectiveId:i+':practice',attemptId:'p'+Date.now(),method:'practice',outcome:{pass:!!v,selfReported:true}})]);outline();},
   setNote:(i,t)=>{draftApi.set(i,t);clearTimeout(noteT);noteT=setTimeout(()=>{if(String(t).trim()){addEvidence([AS.makeNote(i,String(t).slice(0,30000))]);refreshStatus(i);}draftApi.clear(i);},700);}});}
let noteT=0,view=null,focusNext=false,navNext=false,audio=null;
/* AcademyAudio lifecycle: one controller, lifecycle bound once. Manifest entries come from app/audio/manifest.json; a missing or invalid manifest falls back to an empty one. */
async function initAudio(){if(!window.AcademyAudio)return;let entries=[];try{const j=await fetch('../audio/manifest.json').then(r=>r.json());entries=Array.isArray(j.entries)?j.entries:[];}catch{}
  const AC=window.AudioContext||window.webkitAudioContext||null;
  try{audio=AcademyAudio.create({AudioContext:AC,manifest:entries});}catch{try{audio=AcademyAudio.create({AudioContext:AC,manifest:[]});}catch{audio=null;}}
  if(audio)audio.bindLifecycle(window,document);}
/* Search (T-15). SEARCH remembers the query, facets and the last opened result, so Back to the search page restores them. Facets use AcademySearch.page. */
const SEARCH={q:'',stage:'',track:'all',match:'',scope:'all',pos:null};let pendingFocus=null;
/* Scope (T-15, overlay only): All | This stage | This lesson | Notes. Stage and lesson use the page the learner was on when the overlay opened. */
const SCOPES=[['all','All'],['stage','This stage'],['lesson','This lesson'],['notes','Notes']];
function searchCtx(){const lid=route.lesson&&C.lessons[route.lesson]?route.lesson:null;return{scopeLessonId:lid,scopeStageId:lid?C.lessons[lid].stageId:(route.stage&&C.stages.some(s=>s.id===route.stage)?route.stage:null)};}
const searchOpts=p=>{const o={pageSize:20,stageId:SEARCH.stage||undefined,track:SEARCH.track,match:SEARCH.match||undefined};
  if(p==='sfs'&&SEARCH.scope!=='all'){o.scope=SEARCH.scope;Object.assign(o,searchCtx());if(SEARCH.scope==='notes')o.notes=(cs&&cs.notes||[]).map(n=>({target:n.target,text:n.text}));}
  return o;};
function searchControls(p){const stages=C.stages.map(x=>`<option value="${esc(x.id)}" ${SEARCH.stage===x.id?'selected':''}>${esc(x.title)}</option>`).join('');
  const radios=[['all','All'],['required','Required'],['elective','Elective']].map(([v,t])=>`<label><input type="radio" name="${p}-track" value="${v}" ${SEARCH.track===v?'checked':''}> ${t}</label>`).join('');
  const scope=p!=='sfs'?'':`<fieldset class="sf-scope"><legend>Scope</legend>${SCOPES.map(([v,t])=>`<label><input type="radio" name="${p}-scope" value="${v}" ${SEARCH.scope===v?'checked':''}> ${t}</label>`).join('')}</fieldset>`;
  return scope+`<div class="sf-row"><label for="${p}-stage">Stage</label> <select id="${p}-stage"><option value="">All stages</option>${stages}</select></div>`+
    `<fieldset class="sf-track"><legend>Track</legend>${radios}</fieldset>`+
    `<div class="sf-row"><label for="${p}-match">Match</label> <select id="${p}-match"><option value="">Any match</option><option value="lesson" ${SEARCH.match==='lesson'?'selected':''}>Lesson text</option><option value="glossary" ${SEARCH.match==='glossary'?'selected':''}>Glossary term</option></select></div>`;}
/* Notes scope has no stage, track or match facets: they are disabled (not removed) so the layout stays put. */
function syncScopeFacets(p){const off=SEARCH.scope==='notes';[$(p+'-stage'),$(p+'-match')].forEach(x=>{if(x)x.disabled=off;});
  document.querySelectorAll('input[name="'+p+'-track"]').forEach(r=>r.disabled=off);}
function bindSearchControls(p,onChange){const st_=$(p+'-stage'),mt=$(p+'-match');
  st_.onchange=()=>{SEARCH.stage=st_.value;onChange();};mt.onchange=()=>{SEARCH.match=mt.value;onChange();};
  document.querySelectorAll('input[name="'+p+'-track"]').forEach(r=>r.onchange=()=>{if(r.checked){SEARCH.track=r.value;onChange();}});
  document.querySelectorAll('input[name="'+p+'-scope"]').forEach(r=>r.onchange=()=>{if(r.checked){SEARCH.scope=r.value;syncScopeFacets(p);onChange();}});
  if(p==='sfs')syncScopeFacets(p);}
/* Renders the results into prefix-res and the count into prefix-count. Returns the link to restore focus to, if any. */
function runSearch(p,q){const res=$(p+'-res'),cnt=$(p+'-count');if(!res||!cnt)return null;
  if(!String(q).trim()){res.innerHTML='';cnt.textContent='Type a term, for example “EQ”, “sidechain” or “chord”.';return null;}
  const o=searchOpts(p);
  if((o.scope==='stage'&&!o.scopeStageId)||(o.scope==='lesson'&&!o.scopeLessonId)){res.innerHTML='';cnt.textContent='Open a lesson or stage first, then search within it. Choose All to search the whole course.';return null;}
  const r=AcademySearch.page(q,o),F=r.facets;
  if(r.scope==='notes')cnt.textContent=r.total+(r.total===1?' note matches':' notes match')+' “'+q+'”'+(r.total?'':'. Notes are only searched when every word starts a word in the note.');
  else cnt.textContent=r.total+(r.total===1?' result':' results')+(r.total?' · lesson text '+F.match.lesson+', glossary '+F.match.glossary+' · required '+F.track.required+', elective '+F.track.elective:'')+(r.nextCursor?' · showing the first '+r.results.length:'');
  if(!r.results.length){res.innerHTML='<li>No results. Try a simpler term (e.g. “EQ”, “chord”, “sidechain”).</li>';return null;}
  res.innerHTML=r.results.map((x,i)=>`<li><a href="#/lesson/${esc(x.lessonId)}" data-idx="${i}" data-lid="${esc(x.lessonId)}"><b>${esc(x.title)}</b></a> <span class="pill">${esc(x.stageId)}</span><br><small>${esc(x.snippet||x.objective||'')}</small></li>`).join('');
  res.querySelectorAll('a[data-idx]').forEach(a=>a.onclick=e=>{e.preventDefault();openSearchResult(q,+a.dataset.idx,a.dataset.lid,p);});
  return SEARCH.pos&&SEARCH.pos.q===q?res.querySelector('a[data-idx="'+SEARCH.pos.i+'"]'):null;}
function openSearchResult(q,i,lid,p){SEARCH.pos={q,i,lid};if(p==='sfs')closeSearchOverlay(false);
  const search='#/search/'+encodeURIComponent(q);
  if(location.hash!==search){location.hash=search;setTimeout(()=>{location.hash='#/lesson/'+lid;},0);}else location.hash='#/lesson/'+lid;}
function searchPage(q){if(SEARCH.q!==q){SEARCH.q=q;if(!(SEARCH.pos&&SEARCH.pos.q===q))SEARCH.pos=null;}$('q').value=q;
  $('main').innerHTML=`<h1>Search: ${esc(q)}</h1><div id="sr-ctl">${searchControls('sr')}</div><p class="obj" id="sr-count" role="status"></p><ul class="res" id="sr-res"></ul>`;
  bindSearchControls('sr',()=>runSearch('sr',route.search!=null?route.search:SEARCH.q));
  pendingFocus=runSearch('sr',q);}
function openSearchOverlay(){SEARCH.q=SEARCH.q||$('q').value||'';const o=$('sfs');o.hidden=false;$('qbtn').setAttribute('aria-expanded','true');syncInert();
  $('sfs-q').value=SEARCH.q;$('sfs-ctl').innerHTML=searchControls('sfs');
  bindSearchControls('sfs',()=>runSearch('sfs',SEARCH.q));
  runSearch('sfs',SEARCH.q);
  const back=SEARCH.pos&&SEARCH.pos.q===SEARCH.q&&$('sfs-res').querySelector('a[data-idx="'+SEARCH.pos.i+'"]');(back||$('sfs-q')).focus();}
function closeSearchOverlay(restore){const o=$('sfs');if(o.hidden)return;o.hidden=true;$('qbtn').setAttribute('aria-expanded','false');$('q').value=SEARCH.q;syncInert();if(restore)$('qbtn').focus();}
function searchOverlayStops(){return [...$('sfs').querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),[tabindex="0"]')].filter(x=>x.getClientRects().length>0);}
function showMigration(pv){const c=pv.counts,bad=pv.corruptKeys||[];
  const why={'corrupt-json':'is not valid JSON','bad-shape':'does not have the expected shape','oversized':'is too large to read'};
  const notice=bad.length?`<div class="callout" role="status"><p><b>Could not read ${bad.length===1?'a saved record':bad.length+' saved records'}.</b></p><ul>${bad.map(k=>`<li><code>${esc(k.key)}</code> ${why[k.parse]||'could not be read'} (${k.bytes} bytes). Its stored bytes are not changed; the raw text is kept in the archive if you import or start fresh, and nothing from it is imported.</li>`).join('')}</ul></div>`:'';
  $('main').innerHTML=`<h1>Bring your earlier progress</h1>${notice}<article><p>We found progress from earlier versions on this browser. Nothing has been changed. Preview: <b>${c.imported||0}</b> items to import, <b>${c.duplicate||0}</b> duplicates, <b>${c.recheck||0}</b> to re-check (the question bank or lab rules changed), <b>${c.unresolved||0}</b> that could not be matched (kept in an archive).</p><p>Importing keeps your old data untouched and takes a raw snapshot first. Past passes on changed questions are kept as history but you will re-check them before they count.</p><button class="primary" id="imp">Import and continue</button> <button class="ghost" id="skp">Start fresh (keep old data)</button></article>`;$('imp').onclick=()=>{const r=migrate();if(r&&r.ok===false){$('status').textContent='Import failed ('+r.reason+'). Nothing was changed.';return;}reload();draw();};
  /* Start fresh imports nothing, but unreadable legacy text is still archived (raw, with reason) so it is never lost. */
  $('skp').onclick=()=>{AS.appendItems(st,AS.corruptArchiveItems(st,opts()),opts());reload();draw();};}
/* Exam page: the persisted status line is shown first (returning learners); the exam mounts once the item map has loaded (or failed).
   A route change during the fetch cancels the mount (drawSeq). */
function examPage(id){const sg=stageById[id];if(!sg||!lessonsDone(sg)){$('main').innerHTML='<h1>Stage exam</h1><div class="callout"><b>Locked.</b> Master every lesson in the stage first.</div>';return;}
  const token=drawSeq;$('main').innerHTML=`<p class="obj" id="ex-status" role="status">${esc(examLine(sg))}</p><div id="ex-mount"><p>Loading exam…</p></div>`;
  itemMap().then(im=>{if(token!==drawSeq||!$('ex-mount'))return;$('ex-mount').innerHTML='';
    /* No usable item map: grading is lesson-level only. The attempt says so, and its evidence is recorded as provisional (never a gate pass). */
    const lessonOnly=!im||typeof im!=='object';
    if(lessonOnly)$('ex-status').insertAdjacentHTML('afterend','<p class="callout" id="ex-prov" role="status">'+LOW_COVERAGE_NOTICE+'</p>');
    view=ExamView.mount($('ex-mount'),{stage:sg,lessons:lessonsById,titles:Object.fromEntries(Object.entries(C.lessons).map(([k,v])=>[k,v.title])),storage:st,itemMap:im||undefined,evidence:()=>cs&&cs.evidence||[],sigOf,evidenceApi:{makeEvidence:AS.makeEvidence,append:items=>{addEvidence(lessonOnly?items.map(markProvisional):items);outline();}},onDone:()=>{reload();outline();const x=$('ex-status');if(x)x.textContent=examLine(sg);announceResult(examLine(sg));
      const pv=$('ex-prov');if(pv&&lessonOnly)pv.textContent=LOW_COVERAGE_NOTICE+'. This provisional result does not count toward the stage gate.';}});});}
/* Lesson-only exam evidence: rubricVersion exam-v1 and provisional true in the outcome. Re-made through makeEvidence so its id matches the new outcome. */
function markProvisional(item){const d=item&&item.data;if(!d||d.method!=='exam')return item;return AS.makeEvidence(Object.assign({},d,{outcome:Object.assign({},d.outcome,{rubricVersion:'exam-v1',provisional:true})}));}
function draw(){drawSeq++;if(view){view.destroy();view=null;}if(!cs&&AS.previewMigration){const pv=ensure();if(pv)return showMigration(pv);}route=parse();outline();if(route.view==='progress')Portability.mountProgress($('main'),{course:C,lessons:CUR,opts,storage:st});else if(route.view==='notes')Portability.mountNotes($('main'),{course:C,lessons:CUR,opts,storage:st});else if(route.view==='portfolio')portfolioPage();else if(route.review)reviewPage();else if(route.welcome)welcomePage();else if(route.stage!=null)stagePage(route.stage);else if(route.exam)examPage(route.exam);else if(route.search!=null)searchPage(route.search);else if(route.lesson)lessonPage(route.lesson);else home();setOutline(false,false);if(pendingFocus){const t=pendingFocus;pendingFocus=null;focusNext=false;navNext=false;if(t.isConnected)t.focus();}if(focusNext||navNext){const h=$('main').querySelector('h1');if(h){focusNext=false;navNext=false;h.tabIndex=-1;h.focus({preventScroll:true});announce(h.textContent);}}}
/* Search video text (T-28): text lesson segments listed in content/video/index.json are loaded after the search index is ready
   (not blocking boot) and the index is rebuilt with them. Transcript text only; labelled as not a transcript in search.js. */
function loadSearchVideo(src){return fetch('../../content/video/index.json').then(r=>r.ok?r.json():{lessons:[]}).then(d=>Promise.all((Array.isArray(d.lessons)?d.lessons:[]).map(id=>fetch('../../content/video/lesson-'+id+'.json').then(r=>r.ok?r.json():null).catch(()=>null)))).then(docs=>{const video=docs.filter(d=>d&&Array.isArray(d.segments));if(!video.length)return;AcademySearch.init(Object.assign({},src,{video}));if(!$('sfs').hidden&&!$('sfs-res').contains(document.activeElement))runSearch('sfs',SEARCH.q);if(route&&route.search!=null&&$('sr-res')&&!$('sr-res').contains(document.activeElement)&&document.activeElement!==$('q'))runSearch('sr',route.search);}).catch(()=>{});}
async function boot(){
  try{const[a,b,w1,w2]=await Promise.all([fetch('../data/course.json').then(r=>r.json()),fetch('../../curriculum.json').then(r=>r.json()),fetch('../../content/pilot/lessons.json').then(r=>r.json()).catch(()=>({lessons:[]})),fetch('../../content/foundations/lessons.json').then(r=>r.json()).catch(()=>({lessons:[]}))]);C=a;CUR=b;[...w1.lessons,...w2.lessons].forEach(w=>{const id=PRIMARY[w.id];if(id)extra[id]=w;});}catch(e){$('main').textContent='Failed to load course: '+e.message;return;}
  try{await window.AcademyAssets;}catch{}try{await window.AcademyExtras;}catch{}await initAudio();outlineKeys();CUR.forEach(l=>lessonsById[l.id]=l);C.stages.forEach(s=>stageById[s.id]=s);const searchSrc={course:C,curriculum:CUR,glossary:await fetch('../data/glossary.json').then(r=>r.ok?r.json():null).catch(()=>null)};AcademySearch.init(searchSrc);loadSearchVideo(searchSrc);const pend=ensure();if(pend)showMigration(pend);
  $('menu').onclick=()=>setOutline(!outlineOn,true);
  $('qbtn').onclick=()=>openSearchOverlay();$('sfs-back').onclick=()=>closeSearchOverlay(true);
  $('sfs-q').oninput=e=>{SEARCH.q=e.target.value;runSearch('sfs',SEARCH.q);};
  $('sfs-q').onkeydown=e=>{if(e.key==='Enter'&&e.target.value.trim()){e.preventDefault();location.hash='#/search/'+encodeURIComponent(e.target.value.trim());closeSearchOverlay(false);}};
  /* One key handler for the open sheets: Escape closes, Tab cycles inside the open sheet. */
  document.addEventListener('keydown',e=>{
    const sfsOpen=!$('sfs').hidden;
    if(!outlineOn&&!sfsOpen)return;
    if(e.key==='Escape'){e.preventDefault();if(sfsOpen)closeSearchOverlay(true);else setOutline(false,true);return;}
    if(e.key!=='Tab')return;
    const f=outlineOn?outlineStops():searchOverlayStops();if(!f.length)return;const i=f.indexOf(document.activeElement);
    e.preventDefault();(e.shiftKey?(i<=0?f[f.length-1]:f[i-1]):(i<0||i>=f.length-1?f[0]:f[i+1])).focus();});
  $('q').onkeydown=e=>{if(e.key==='Enter'&&e.target.value.trim())location.hash='#/search/'+encodeURIComponent(e.target.value.trim());};
  window.addEventListener('hashchange',()=>{if(audio)audio.stopAll('route');navNext=true;draw();});let labSeen=null;function syncLabs(){let raw='';try{raw=st.getItem('producer-academy-v3-lab-receipts')||'';}catch{}if(labSeen===null){labSeen=raw;return;}if(raw!==labSeen){labSeen=raw;if(cs){const r=migrate();if(r&&r.ok===false)$('status').textContent='Could not record lab result ('+r.reason+').';}}reload();}
  /* Focus only redraws when lab receipts changed: a full redraw on every window focus would drop keyboard focus in the outline. Other-tab progress arrives through 'storage'. */
  syncLabs();window.addEventListener('storage',()=>{syncLabs();draw();});window.addEventListener('focus',()=>{const before=labSeen;syncLabs();if(labSeen!==before)draw();});draw();}
window.AcademyShell={opts:()=>opts(),resume:()=>resumeTarget(),nextRequired:()=>nextRequired(),kitDef,audio:()=>audio};
boot();
})();
