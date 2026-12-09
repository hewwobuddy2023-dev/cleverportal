#!/usr/bin/env node
'use strict';
// Stage exam pure logic. `node tests/exam.test.js`
const assert=require('assert'),path=require('path');
const E=require('../app/academy/exam.js'),C=require('../app/data/course.json'),cur=require('../curriculum.json');
let pass=0,fail=0;const t=(n,f)=>{try{f();pass++;console.log('  ok  '+n);}catch(e){fail++;console.log('FAIL  '+n+'\n      '+e.message);}};
const byId=Object.fromEntries(cur.map(l=>[l.id,l]));
const core=C.stages.filter(s=>s.required&&s.track==='core');
// synthetic stage: 4 lessons x 25 items = 100
const mk=(id,n)=>({id,title:'L'+id,questions:Array.from({length:n},(_,i)=>({q:id+' q'+i,correct:'right',options:['right','w1','w2'],explanation:'because '+id+i}))});
const syn=lessons=>({stage:{id:'SYN',title:'Syn',legacyIds:lessons.map(l=>l.id)},lessons});
const answersFor=(att,wrongKeys)=>{const a={};att.items.forEach(i=>{a[i.key]=wrongKeys.has(i.key)?i.options.find(o=>o!==i.correct):i.correct;});return a;};

t('all 15 core stages build a non-empty bank from real data',()=>{assert.strictEqual(C.stages.filter(s=>s.required).length,15);
  C.stages.filter(s=>s.required).forEach(s=>{const b=E.bankItems(s,byId);assert(b.length>=s.legacyIds.length*3,s.id);s.legacyIds.forEach(id=>assert(b.some(x=>x.lesson===id),s.id+' lesson '+id+' has no items'));assert(E.bankSignature(s,byId).startsWith(b.length+':'));
    assert.strictEqual(new Set(b.map(x=>x.key)).size,b.length);});});
t('bank includes exam-only questions',()=>{const s=C.stages.find(s=>s.legacyIds.some(id=>(byId[id].examQuestions||[]).length));const b=E.bankItems(s,byId);assert(b.some(x=>x.exam));});
t('bank signature changes when a question changes',()=>{const {stage,lessons}=syn([mk('a',5)]);const s1=E.bankSignature(stage,lessons);lessons[0].questions[0].correct='w1';assert.notStrictEqual(E.bankSignature(stage,lessons),s1);});
t('buildAttempt deterministic per seed, different across seeds',()=>{const s=core[0],b=E.bankItems(s,byId);const a1=E.buildAttempt(b,42),a2=E.buildAttempt(b,42),a3=E.buildAttempt(b,43);
  assert.deepStrictEqual(a1,a2);assert.notDeepStrictEqual(a1.items.map(i=>i.key),a3.items.map(i=>i.key));assert.notDeepStrictEqual(a1.items.map(i=>i.options.join()),a3.items.map(i=>i.options.join()));
  assert.deepStrictEqual(a1.items.map(i=>i.key).sort(),b.map(i=>i.key).sort());a1.items.forEach(i=>assert(i.options.includes(i.correct)));});
t('nextSeed never repeats previous seed',()=>{for(let p=0;p<50;p++)assert.notStrictEqual(E.nextSeed(p,1000),p);});
t('85% boundary: 85/100 passes, 84/100 fails',()=>{const {stage,lessons}=syn([mk('a',25),mk('b',25),mk('c',25),mk('d',25)]);const att=E.buildAttempt(E.bankItems(stage,lessons),1);
  const keys=att.items.map(i=>i.key);
  const g85=E.grade(att,answersFor(att,new Set(keys.slice(0,15)))),g84=E.grade(att,answersFor(att,new Set(keys.slice(0,16))));
  assert.strictEqual(g85.score,85);assert.strictEqual(g85.passed,true);assert.strictEqual(g84.score,84);assert.strictEqual(g84.passed,false);assert.strictEqual(g84.overallOk,false);assert.deepStrictEqual(g85.remediation,[]);});
t('coverage rule: 90% overall with one lesson at 0% fails',()=>{const {stage,lessons}=syn([mk('a',10),mk('b',10),mk('c',10),mk('d',10),mk('e',10),mk('f',10),mk('g',10),mk('h',10),mk('i',10),mk('j',10)]);
  // 10 lessons x10; wipe lesson j entirely -> 90/100 overall
  const att=E.buildAttempt(E.bankItems(stage,lessons),7);const wrong=new Set(att.items.filter(i=>i.lesson==='j').map(i=>i.key));const g=E.grade(att,answersFor(att,wrong));
  assert.strictEqual(g.percent,90);assert.strictEqual(g.overallOk,true);assert.strictEqual(g.coverageOk,false);assert.strictEqual(g.passed,false);
  assert.strictEqual(g.byLesson.j.covered,false);assert.strictEqual(g.remediation.length,1);assert.strictEqual(g.remediation[0].lessonId,'j');assert.strictEqual(g.remediation[0].belowCoverage,true);assert(/Competency gap/.test(g.remediation[0].text));});
t('exactly 50% in a lesson satisfies coverage',()=>{const {stage,lessons}=syn([mk('a',10),mk('b',90)]);const att=E.buildAttempt(E.bankItems(stage,lessons),3);
  const wrong=new Set(att.items.filter(i=>i.lesson==='a').slice(0,5).map(i=>i.key));const g=E.grade(att,answersFor(att,wrong));assert.strictEqual(g.byLesson.a.covered,true);assert.strictEqual(g.passed,true);});
t('remediation lists lessons with misses, ordered by severity; byObjective coverage',()=>{const L=[mk('a',10),mk('b',10),mk('c',10)];L[0].objectives=[{id:'O1'}];const {stage,lessons}=syn(L);const att=E.buildAttempt(E.bankItems(stage,lessons),9);
  const miss=[...att.items.filter(i=>i.lesson==='a').slice(0,2),...att.items.filter(i=>i.lesson==='b').slice(0,6)].map(i=>i.key);const g=E.grade(att,answersFor(att,new Set(miss)));
  assert.strictEqual(g.passed,false);assert.deepStrictEqual(g.remediation.map(r=>r.lessonId),['b','a']);assert.strictEqual(g.remediation[0].belowCoverage,true);assert.strictEqual(g.remediation[1].belowCoverage,false);
  assert.strictEqual(g.byObjective.O1.right,8);assert.strictEqual(g.missed.length,8);g.missed.forEach(m=>assert(m.explanation));});
t('unanswered counts as wrong',()=>{const {stage,lessons}=syn([mk('a',5)]);const att=E.buildAttempt(E.bankItems(stage,lessons),1);const g=E.grade(att,{});assert.strictEqual(g.score,0);assert.strictEqual(g.missed[0].chosen,null);});
t('timer minutes = max(12, n)',()=>{assert.strictEqual(E.minutesFor(5),12);assert.strictEqual(E.minutesFor(40),40);});
t('deadline auto-submit logic and 5/1 minute announcements only',()=>{const d=E.newDraft({id:'S'},'sig',20,5,1000);assert.strictEqual(d.deadline,1000+20*60000);
  assert.strictEqual(E.timeState(d,d.deadline-1).expired,false);assert.strictEqual(E.timeState(d,d.deadline).expired,true);assert.strictEqual(E.timeState(d,d.deadline+5000).remainingMs,0);
  assert.strictEqual(E.announceMark(5*60000+1000,5*60000),5);assert.strictEqual(E.announceMark(60000+1000,60000),1);assert.strictEqual(E.announceMark(10*60000,9*60000),0);assert.strictEqual(E.announceMark(3*60000,2*60000),0);assert.strictEqual(E.announceMark(2000,0),0);});
t('stale draft is archived, not resumed; matching draft resumes',()=>{const d1=E.newDraft({id:'S1'},'old',20,1,0),d2=E.newDraft({id:'S2'},'x',20,1,0);let store={v:1,drafts:{'S1|old':d1,'S2|x':d2},archive:[]};
  const r=E.resolveDraft(store,'S1','new',500);assert.strictEqual(r.draft,null);assert.strictEqual(r.archived.length,1);assert.strictEqual(r.store.archive[0].archiveReason,'bank-changed');assert(!r.store.drafts['S1|old']);assert(r.store.drafts['S2|x']);
  const r2=E.resolveDraft(store,'S1','old',500);assert.strictEqual(r2.draft.seed,1);assert.strictEqual(r2.archived.length,0);});
t('store read/write tolerates corrupt storage',()=>{const m={v:null,getItem(){return this.v;},setItem(k,v){this.v=v;}};m.v='{bad';assert.deepStrictEqual(E.readStore(m),{v:1,drafts:{},archive:[]});const s=E.readStore(m);s.drafts.a=1;E.writeStore(m,s);assert.strictEqual(E.readStore(m).drafts.a,1);});
/* ---- per-objective coverage (item-map) ---- */
const IM=require('../app/data/item-map.json');
const pad=i=>String(i).padStart(2,'0');
// lesson a: 10 items; a-O1 = items 1,2 ; a-O2 = items 3..10.  lesson b: 90 items, all b-O1.  Bank total 100.
const objScenario=()=>{const L=[mk('a',10),mk('b',90)];const stage={id:'OBJ',title:'Obj',legacyIds:['a','b']};const lessons=L;
  const im={};for(let i=1;i<=10;i++)im['La-C'+pad(i)]=i<=2?'a-O1':'a-O2';for(let i=1;i<=90;i++)im['Lb-C'+pad(i)]='b-O1';
  const att=E.buildAttempt(E.bankItems(stage,lessons,E.objectiveIndex(im)),11);return{stage,lessons,im,att};};
const wrongOf=(att,keys)=>answersFor(att,new Set(keys));
t('objectiveIndex: item-map document, record array and plain map give the same index',()=>{const a=E.objectiveIndex(IM);assert.strictEqual(a['L01-C01'],'L01-O1');assert.strictEqual(Object.keys(a).length,275);
  assert.deepStrictEqual(E.objectiveIndex([{itemId:'X-C01',objectiveId:'X-O1'}]),{'X-C01':'X-O1'});assert.deepStrictEqual(E.objectiveIndex({'X-C01':'X-O1',schemaVersion:1}),{'X-C01':'X-O1'});assert.strictEqual(E.objectiveIndex(null),null);});
t('itemIdOf matches build-course.mjs ids (questions -> C, examQuestions -> X, 1-based)',()=>{assert.strictEqual(E.itemIdOf('01',0,false),'L01-C01');assert.strictEqual(E.itemIdOf('10',9,true),'L10-X10');});
t('every core-stage bank item maps to exactly its item-map objective (no unmapped items)',()=>{const idx=E.objectiveIndex(IM);
  C.stages.filter(s=>s.required).forEach(s=>{const b=E.bankItems(s,byId,idx);assert.strictEqual(b.filter(x=>!x.mapped).length,0,s.id+' unmapped');
    b.forEach(x=>assert.deepStrictEqual(x.objectives,[IM.items.find(r=>r.itemId===x.itemId).objectiveId],s.id+' '+x.itemId));});});
t('without itemMap the bank and attempt keep legacy lesson objectives and objectiveMode "lesson"',()=>{const {stage,lessons}=syn([mk('a',3)]);const b=E.bankItems(stage,lessons);assert.strictEqual(b[0].mapped,false);
  assert.strictEqual(E.buildAttempt(b,1).objectiveMode,'lesson');});
t('objective rule: 1 correct answer demonstrates an objective (boundary), 0 correct does not, overall 99% still fails',()=>{const {stage,lessons,att}=objScenario();assert.strictEqual(att.objectiveMode,'item');
  const g1=E.grade(att,wrongOf(att,['a-1']));assert.strictEqual(g1.passed,true,'a-O1 has C01 correct');assert.deepStrictEqual(g1.unmetObjectives,[]);assert(g1.demonstrated.includes('a-O1'));
  const g2=E.grade(att,wrongOf(att,['a-0','a-1']));assert.strictEqual(g2.overallOk,true);assert.strictEqual(g2.coverageOk,true);assert.strictEqual(g2.objectivesOk,false);assert.strictEqual(g2.passed,false);
  assert.deepStrictEqual(g2.unmetObjectives,[{objectiveId:'a-O1',lessonId:'a'}]);assert.strictEqual(g2.score,98);assert.strictEqual(g2.percent,98);});
t('overall boundary still applies in item mode: 85/100 passes, 84/100 fails, objectives met in both',()=>{const {att}=objScenario();
  const keys=att.items.map(i=>i.key);const bKeys=keys.filter(k=>k.startsWith('b-'));
  const g85=E.grade(att,wrongOf(att,bKeys.slice(0,15)));const g84=E.grade(att,wrongOf(att,bKeys.slice(0,16)));
  assert.strictEqual(g85.score,85);assert.strictEqual(g85.passed,true);assert.strictEqual(g85.objectivesOk,true);
  assert.strictEqual(g84.score,84);assert.strictEqual(g84.passed,false);assert.strictEqual(g84.overallOk,false);assert.strictEqual(g84.objectivesOk,true);});
t('per-lesson 50% rule is preserved in item mode (exactly 50% passes, below fails)',()=>{const {stage,lessons,im}=objScenario();
  const att=E.buildAttempt(E.bankItems(stage,lessons,E.objectiveIndex(im)),11);
  // lesson a: 5 of 10 right (a-O1 right via a-0, a-O2 right via 2..4) -> covered; a-O1 demonstrated
  const g=E.grade(att,wrongOf(att,['a-1','a-3','a-4','a-5','a-6']));assert.strictEqual(g.byLesson.a.covered,true);assert.strictEqual(g.coverageOk,true);
  const g2=E.grade(att,wrongOf(att,['a-1','a-3','a-4','a-5','a-6','a-7']));assert.strictEqual(g2.byLesson.a.covered,false);assert.strictEqual(g2.passed,false);});
t('objective with an item only in the exam-only bank is required; objective absent from bank is not',()=>{
  const L=[{id:'c',title:'C',questions:[{q:'c q0',correct:'right',options:['right','w']}],examQuestions:[{q:'c x0',correct:'right',options:['right','w']}]}];
  const stage={id:'EX',title:'EX',legacyIds:['c']};const im={'Lc-C01':'c-O1','Lc-X01':'c-O2','z-C01':'z-O9'};
  const att=E.buildAttempt(E.bankItems(stage,L,E.objectiveIndex(im)),5);
  const g=E.grade(att,{'c-0':'right'});assert.deepStrictEqual(g.unmetObjectives,[{objectiveId:'c-O2',lessonId:'c'}]);assert.strictEqual(g.passed,false);
  assert(!g.demonstrated.includes('z-O9'));assert(!Object.keys(g.byObjective).includes('z-O9'));
  const g2=E.grade(att,{'c-0':'right','c-exam-0':'right'});assert.strictEqual(g2.passed,true);});
t('unmapped item: counts toward overall but never gates an objective; objective met by another item stays met',()=>{const {stage,lessons,im}=objScenario();delete im['Lb-C90'];
  const att=E.buildAttempt(E.bankItems(stage,lessons,E.objectiveIndex(im)),11);
  const g=E.grade(att,wrongOf(att,['a-0','a-1']));assert.strictEqual(g.unmappedItems,1);assert.strictEqual(g.objectivesOk,false);
  const g2=E.grade(att,{...answersFor(att,new Set()),'a-0':'nope'});assert.strictEqual(g2.unmappedItems,1);assert.strictEqual(g2.objectivesOk,true,'a-O1 still demonstrated by a-1');assert.strictEqual(g2.score,99);});
t('exam with every item right passes and reports all objectives demonstrated (item mode)',()=>{const {att}=objScenario();const g=E.grade(att,answersFor(att,new Set()));
  assert.strictEqual(g.passed,true);assert.deepStrictEqual(g.unmetObjectives,[]);assert.deepStrictEqual(g.demonstrated.sort(),['a-O1','a-O2','b-O1']);});
t('remediation in item mode names the unmet objective and its lesson',()=>{const {att}=objScenario();const g=E.grade(att,wrongOf(att,['a-0','a-1']));
  const r=g.remediation.find(x=>x.lessonId==='a');assert(r,'lesson a listed');assert.deepStrictEqual(r.objectives,['a-O1']);assert(/Objective not yet shown: a-O1/.test(r.text));
  assert.strictEqual(g.remediation.some(x=>x.lessonId==='b'),false);});
t('legacy (no itemMap) grade is unaffected: no objective requirement, unmetObjectives empty',()=>{const {stage,lessons}=syn([mk('a',10),mk('b',10)]);const att=E.buildAttempt(E.bankItems(stage,lessons),4);
  const g=E.grade(att,answersFor(att,new Set(att.items.filter(i=>i.lesson==='a').slice(0,2).map(i=>i.key))));assert.strictEqual(g.objectiveMode,'lesson');assert.strictEqual(g.objectivesOk,true);assert.deepStrictEqual(g.unmetObjectives,[]);assert.strictEqual(g.passed,true);});

/* ---- statusFor ---- */
const exEv=(o)=>Object.assign({method:'exam',objectiveId:'exam:S1',signature:'sig1',outcome:{pass:false,score:0,total:10,percent:0}},o);
t('statusFor: none without exam evidence; other stages ignored',()=>{assert.deepStrictEqual(E.statusFor('S1',[],'sig1'),{state:'none',score:null,at:null});
  assert.deepStrictEqual(E.statusFor('S1',[exEv({objectiveId:'exam:S2',at:5})],'sig1'),{state:'none',score:null,at:null});});
t('statusFor: failed reports latest failed attempt percent and time',()=>{const ev=[exEv({at:5,outcome:{pass:false,score:7,total:10,percent:70}}),exEv({at:9,outcome:{pass:false,score:6,total:10,percent:60}})];
  assert.deepStrictEqual(E.statusFor('S1',ev,'sig1'),{state:'failed',score:60,at:9});});
t('statusFor: pass is persisted after a later failed retake; boundary pass 85%',()=>{const ev=[exEv({at:10,outcome:{pass:true,score:9,total:10,percent:90}}),exEv({at:20,outcome:{pass:false,score:8,total:10,percent:80}})];
  assert.deepStrictEqual(E.statusFor('S1',ev,'sig1'),{state:'passed',score:90,at:10});
  assert.strictEqual(E.statusFor('S1',[exEv({at:3,outcome:{pass:true,score:85,total:100,percent:85}})],'sig1').state,'passed');});
t('statusFor: stale signature is none with reason stale-signature; recheck evidence ignored; no sig means latest counts',()=>{
  const old=[exEv({at:4,signature:'old',outcome:{pass:true,score:10,total:10,percent:100}})];
  assert.deepStrictEqual(E.statusFor('S1',old,'new'),{state:'none',score:null,at:null,reason:'stale-signature'});
  assert.strictEqual(E.statusFor('S1',[exEv({at:4,recheck:true,outcome:{pass:true,percent:100}})],'sig1').state,'none');
  assert.strictEqual(E.statusFor('S1',old).state,'passed');});

/* ---- retake lock rule (examStatus): lock only lessons below 50% or with an unmet objective ---- */
const sigOf=id=>'qsig-'+id;
const failedExam=(o,at)=>({method:'exam',objectiveId:'exam:S',signature:'sig',at:at||100,outcome:Object.assign({pass:false,score:7,total:10,percent:70,coverage:{}, unmetObjectives:[]},o)});
const repass=(id,at)=>({method:'quiz',lessonId:id,signature:sigOf(id),at,outcome:{pass:true,score:3,total:3}});
t('lock rule: score-only failure with every lesson >=50% and all objectives shown locks NOTHING (retake allowed)',()=>{
  const ev=[failedExam({coverage:{a:100,b:100,c:100}})];const s=E.examStatus(ev,'S','sig',sigOf);assert.strictEqual(s.passed,false);assert.strictEqual(s.lock,null);assert.ok(s.last);});
t('lock rule: a lesson at 60% (not below 50%) does not lock on a score-only failure',()=>{
  const s=E.examStatus([failedExam({coverage:{a:100,b:60}})],'S','sig',sigOf);assert.strictEqual(s.lock,null);});
t('lock rule: a lesson below 50% locks exactly that lesson; re-pass recorded after the attempt unlocks it',()=>{
  const ev=[failedExam({coverage:{a:100,b:40,c:100}})];let s=E.examStatus(ev,'S','sig',sigOf);
  assert.deepStrictEqual(s.lock.pending,['b']);assert.deepStrictEqual(s.lock.done,[]);
  ev.push(repass('b',200));s=E.examStatus(ev,'S','sig',sigOf);assert.strictEqual(s.lock,null);});
t('lock rule: a re-pass recorded BEFORE the failed attempt does not unlock',()=>{
  const ev=[repass('b',50),failedExam({coverage:{a:100,b:40}})];assert.deepStrictEqual(E.examStatus(ev,'S','sig',sigOf).lock.pending,['b']);});
t('lock rule: a lesson with an unmet objective is locked even at 100% coverage',()=>{
  const s=E.examStatus([failedExam({coverage:{a:100,b:100},unmetObjectives:[{objectiveId:'a-O2',lessonId:'a'}]})],'S','sig',sigOf);assert.deepStrictEqual(s.lock.pending,['a']);});
t('lock rule: a passed stage is never locked, even after a later failed retake',()=>{
  const ev=[failedExam({coverage:{a:10}}),failedExam({coverage:{a:10}},300),failedExam({coverage:{a:100}},400)];
  ev.push(Object.assign(failedExam({coverage:{a:100}},500),{outcome:{pass:true,percent:90,coverage:{a:100},unmetObjectives:[]}}));
  assert.strictEqual(E.examStatus(ev,'S','sig',sigOf).lock,null);});
t('weakestLessons: lowest coverage first, ties by id, lessons at 100% left out, n defaults to 2',()=>{
  assert.deepStrictEqual(E.weakestLessons({a:100,b:60,c:40,d:50},2),[{lessonId:'c',percent:40},{lessonId:'d',percent:50}]);
  assert.deepStrictEqual(E.weakestLessons({x:50,a:50}),[{lessonId:'a',percent:50},{lessonId:'x',percent:50}]);
  assert.deepStrictEqual(E.weakestLessons({a:100,b:100}),[]);assert.deepStrictEqual(E.weakestLessons(null),[]);
  assert.strictEqual(E.weakestLessons({a:10,b:20,c:30}).length,2);});
t('grade remediation text: re-pass wording only for lessons that lock; review wording for the rest',()=>{
  const L=[{id:'a',title:'A',questions:Array.from({length:10},(_,i)=>({q:'a'+i,correct:'r',options:['r','w'],explanation:'e'}))},{id:'b',title:'B',questions:Array.from({length:10},(_,i)=>({q:'b'+i,correct:'r',options:['r','w'],explanation:'e'}))}];
  const stage={id:'SX',title:'SX',legacyIds:['a','b']};const att=E.buildAttempt(E.bankItems(stage,L),2);
  const wrongA=new Set(att.items.filter(i=>i.lesson==='a').slice(0,4).map(i=>i.key));
  const answers={};att.items.forEach(i=>{answers[i.key]=wrongA.has(i.key)?i.options.find(o=>o!==i.correct):i.correct;});
  const g=E.grade(att,answers);assert.strictEqual(g.passed,false);
  const ra=g.remediation.find(x=>x.lessonId==='a');assert.strictEqual(ra.belowCoverage,false);assert.ok(/Review this lesson before you retake/.test(ra.text),ra.text);
  assert.strictEqual(g.remediation.length,1);});
/* ---- T-18: announcements fire only on a crossing; the smallest crossed mark wins ---- */
t('announceMark: a crossing of both marks in one tick announces the smaller (most recent) mark',()=>{assert.strictEqual(E.announceMark(6*60000,30000),1);});
t('announceMark: a session that starts below the 5-minute mark never announces 5 (resume does not repeat it)',()=>{assert.strictEqual(E.announceMark(2*60000,2*60000-1000),0);assert.strictEqual(E.announceMark(2*60000-1000,2*60000-2000),0);});

/* ---- T-23: stage forms (retake variants) ---- */
// lesson a: 10 items, a-O1 = items 0,1 ; a-O2 = items 2..9.  lesson b: 10 items, all b-O1.
const formBank=()=>{const stage={id:'FB',title:'FB',legacyIds:['a','b']};const L=[mk('a',10),mk('b',10)];
  const im={};for(let i=1;i<=10;i++){im['La-C'+String(i).padStart(2,'0')]=i<=2?'a-O1':'a-O2';im['Lb-C'+String(i).padStart(2,'0')]='b-O1';}
  return E.bankItems(stage,L,E.objectiveIndex(im));};
const perLesson=f=>f.reduce((o,x)=>(o[x.lesson]=(o[x.lesson]||0)+1,o),{});
const objsOf=f=>[...new Set(f.map(x=>x.objectives[0]))].sort();
t('formSizeFor: whole bank when no size or size >= bank; never below one item per objective per lesson',()=>{const b=formBank();
  assert.strictEqual(E.formSizeFor(b),20);assert.strictEqual(E.formSizeFor(b,20),20);assert.strictEqual(E.formSizeFor(b,8),8);assert.strictEqual(E.formSizeFor(b,1),3);});
t('drawForm: whole bank when the form size is not smaller than the bank (historical behaviour)',()=>{const b=formBank();assert.deepStrictEqual(E.drawForm(b,5,0,[]).map(x=>x.key),b.map(x=>x.key));});
t('drawForm: every form keeps the same per-lesson counts and covers every objective, for many seeds',()=>{const b=formBank();const ref=perLesson(E.drawForm(b,1,8,[]));
  for(let s=1;s<=40;s++){const f=E.drawForm(b,s,8,[]);assert.strictEqual(f.length,8,'size seed '+s);assert.deepStrictEqual(perLesson(f),ref,'quota seed '+s);assert.deepStrictEqual(objsOf(f),['a-O1','a-O2','b-O1'],'objectives seed '+s);}});
t('drawForm: a retake draws items not seen in the last form where the bank allows (disjoint), and different order otherwise',()=>{const b=formBank();
  for(let s=1;s<=20;s++){const f1=E.drawForm(b,s,8,[]),k1=f1.map(x=>x.key);const f2=E.drawForm(b,s+100,8,k1);const k2=f2.map(x=>x.key);
    assert.strictEqual(k2.filter(k=>k1.includes(k)).length,0,'overlap seed '+s);assert.strictEqual(f2.length,8);}
  const full=formBank(),a1=E.buildAttempt(full,11),a2=E.buildAttempt(full,12);assert.notDeepStrictEqual(a1.items.map(i=>i.key),a2.items.map(i=>i.key));});
t('drawForm: when the bank cannot give unseen items the form still covers every objective (overlap allowed, coverage kept)',()=>{const b=formBank();
  const f1=E.drawForm(b,3,12,[]);const f2=E.drawForm(b,4,12,f1.map(x=>x.key));assert.strictEqual(f2.length,12);assert.deepStrictEqual(objsOf(f2),['a-O1','a-O2','b-O1']);});
t('drawForm: attempt built from a form is graded with the same objective rule (item mode, every objective shown)',()=>{const b=formBank();const f=E.drawForm(b,9,8,[]);
  const att=E.buildAttempt(f,9);assert.strictEqual(att.objectiveMode,'item');const ans={};att.items.forEach(i=>ans[i.key]=i.correct);
  assert.strictEqual(E.grade(att,ans).passed,true);});

/* ---- T-07: item version and approval in the bank signature; only eligible items count ---- */
const META=require('../app/data/item-meta.json');
const stageById=id=>C.stages.find(s=>s.id===id);
const metaWith=(over)=>({schemaVersion:1,items:META.items.map(r=>over&&over[r.itemId]?Object.assign({},r,over[r.itemId]):r)});
const S1=stageById('S1-SETUP'),firstId=E.bankItems(S1,byId)[0].itemId;
t('T-07 metaIndex: document, record array and plain map give the same index; null when absent',()=>{const a=E.metaIndex(META);
  assert.strictEqual(Object.keys(a).length,275);assert.deepStrictEqual(a['L01-C01'],{version:1,approval:'unreviewed'});
  assert.deepStrictEqual(E.metaIndex(META.items),a);assert.deepStrictEqual(E.metaIndex({'X-C01':{version:2,approval:'approved'}}),{'X-C01':{version:2,approval:'approved'}});
  assert.strictEqual(E.metaIndex(undefined),null);});
t('T-07 bankSignature without itemMeta is the legacy form (no version/approval parts), unchanged by the new argument being absent',()=>{
  const sig=E.bankSignature(S1,byId);assert.match(sig,/^\d+:[0-9a-f]+$/);assert.strictEqual(E.bankSignature(S1,byId,undefined),sig);});
t('T-07 bankSignature with itemMeta differs from legacy and is deterministic',()=>{const legacy=E.bankSignature(S1,byId);
  const s1=E.bankSignature(S1,byId,META);assert.notStrictEqual(s1,legacy);assert.strictEqual(E.bankSignature(S1,byId,META),s1);assert.match(s1,/\|au1$/);
  assert.strictEqual(E.bankSignature(S1,byId,META,{allowUnreviewed:false}).endsWith('|au0'),true);});
t('T-07 an approval change alters the bank signature',()=>{const base=E.bankSignature(S1,byId,META);
  const appr=E.bankSignature(S1,byId,metaWith({[firstId]:{approval:'approved'}}));assert.notStrictEqual(appr,base);
  const rej=E.bankSignature(S1,byId,metaWith({[firstId]:{approval:'rejected'}}));assert.notStrictEqual(rej,base);assert.notStrictEqual(rej,appr);});
t('T-07 a version change alters the bank signature even when the question text does not',()=>{const base=E.bankSignature(S1,byId,META);
  assert.notStrictEqual(E.bankSignature(S1,byId,metaWith({[firstId]:{version:2}})),base);});
t('T-07 approval change invalidates a stale draft (archived, not resumed)',()=>{const sigA=E.bankSignature(S1,byId,META),sigB=E.bankSignature(S1,byId,metaWith({[firstId]:{approval:'approved'}}));
  const d=E.newDraft({id:'S1-SETUP'},sigA,10,1,0),store={v:1,drafts:{['S1-SETUP|'+sigA]:d},archive:[]};
  assert.strictEqual(E.resolveDraft(store,'S1-SETUP',sigA,1).draft.seed,1,'same signature resumes');
  const r=E.resolveDraft(store,'S1-SETUP',sigB,500);assert.strictEqual(r.draft,null);assert.strictEqual(r.archived.length,1);assert.strictEqual(r.store.archive[0].archiveReason,'bank-changed');});
t('T-07 approval change makes a stale pass ignored (stale-signature), so the stage is not passed',()=>{const sigA=E.bankSignature(S1,byId,META),sigB=E.bankSignature(S1,byId,metaWith({[firstId]:{approval:'approved'}}));
  const pass={method:'exam',objectiveId:'exam:S1-SETUP',signature:sigA,at:10,outcome:{pass:true,score:10,total:10,percent:100,coverage:{},unmetObjectives:[]}};
  assert.deepStrictEqual(E.statusFor('S1-SETUP',[pass],sigB),{state:'none',score:null,at:null,reason:'stale-signature'});
  assert.strictEqual(E.statusFor('S1-SETUP',[pass],sigA).state,'passed');
  assert.strictEqual(E.examStatus([pass],'S1-SETUP',sigB,null).passed,false);});
t('T-07 eligibility: all 275 items are unreviewed, so every required-stage item counts by default (no block today)',()=>{const meta=E.metaIndex(META);
  C.stages.filter(s=>s.required).forEach(s=>{const all=E.bankItems(s,byId,null,meta),elig=all.filter(x=>x.eligible);
    assert.strictEqual(elig.length,E.bankItems(s,byId).length,s.id+' default eligible == full bank');});
  assert.strictEqual(E.bankItems(S1,byId,null,E.metaIndex(META),false).filter(x=>x.eligible).length,0,'allowUnreviewed:false with all unreviewed: none count');});
t('T-07 eligibility: approved counts, unreviewed counts only with allowUnreviewed, rejected never counts',()=>{const m=E.metaIndex(metaWith({[firstId]:{approval:'approved'},[E.bankItems(S1,byId)[1].itemId]:{approval:'rejected'}}));
  const b=E.bankItems(S1,byId,null,m,true);assert.strictEqual(b[0].eligible,true);assert.strictEqual(b[1].eligible,false);assert.strictEqual(b[2].eligible,true);
  const c=E.bankItems(S1,byId,null,m,false);assert.strictEqual(c[0].eligible,true,'approved counts without allowUnreviewed');assert.strictEqual(c[2].eligible,false,'unreviewed excluded');
  assert.strictEqual(c.filter(x=>x.eligible).length,1);});
t('T-07 eligibility: an item with no metadata record does not count when metadata is given; no metadata means all count',()=>{const m=E.metaIndex({items:[]});
  assert.ok(E.bankItems(S1,byId,null,m,true).every(x=>x.eligible===false));assert.ok(E.bankItems(S1,byId).every(x=>x.eligible===true));});
t('T-07 approval gating does not leak: bank items keep their approval and version fields',()=>{const b=E.bankItems(S1,byId,null,E.metaIndex(META),true);
  assert.ok(b.every(x=>x.approval==='unreviewed'&&x.version===1));assert.strictEqual(E.bankItems(S1,byId)[0].approval,null);});

/* ---- T-08: small-bank policy. The stages below 8 items are listed explicitly so that a change to any of them fails here. ---- */
const bankSizes=Object.fromEntries(C.stages.map(s=>[s.id,E.bankItems(s,byId).length]));
t('T-08 stages with fewer than 8 items are exactly S1-GRID 3, S4-COLLAB 4, E-SWITCH 4, E-ENGINEERING 7 (no other stage changes size silently)',()=>{
  const small=Object.keys(bankSizes).filter(id=>bankSizes[id]<8).sort();assert.deepStrictEqual(small,['E-ENGINEERING','E-SWITCH','S1-GRID','S4-COLLAB']);
  assert.strictEqual(bankSizes['S1-GRID'],3);assert.strictEqual(bankSizes['S4-COLLAB'],4);assert.strictEqual(bankSizes['E-SWITCH'],4);assert.strictEqual(bankSizes['E-ENGINEERING'],7);});
t('T-08 small stages that require every question (85% needs all: 3 and 4 items) get the briefing statement: S1-GRID, S4-COLLAB, E-SWITCH',()=>{
  const req=Object.keys(bankSizes).filter(id=>E.smallBankPolicy(bankSizes[id]).small&&E.smallBankPolicy(bankSizes[id]).requiresEvery).sort();
  assert.deepStrictEqual(req,['E-SWITCH','S1-GRID','S4-COLLAB']);assert.strictEqual(E.SMALL_BANK_PHRASE,'Small bank: pass requires every question');});
t('T-08 E-ENGINEERING (7 items) is small but NOT every-question: 6 of 7 is 85.7% and passes, so no statement',()=>{const p=E.smallBankPolicy(7);
  assert.strictEqual(p.small,true);assert.strictEqual(p.requiresEvery,false);
  const sc=E.grade(E.buildAttempt(E.bankItems(stageById('E-ENGINEERING'),byId),1),{});assert.strictEqual(sc.total,7);});
t('T-08 the every-question rule is consistent with grade(): n-1 correct fails and n correct passes for each small stage',()=>{
  ['S1-GRID','S4-COLLAB','E-SWITCH'].forEach(id=>{const b=E.bankItems(stageById(id),byId),n=b.length,att=E.buildAttempt(b,3);
    const all={};att.items.forEach(i=>all[i.key]=i.correct);assert.strictEqual(E.grade(att,all).passed,true,id+' all right');
    const miss={...all};miss[att.items[0].key]=att.items[0].options.find(o=>o!==att.items[0].correct);assert.strictEqual(E.grade(att,miss).passed,false,id+' one wrong');
    assert.strictEqual(E.smallBankPolicy(n).requiresEvery,true,id);});});
t('T-08 minimum minutes rule stays: max(12, items) for small banks and larger ones',()=>{[3,4,7,8,10].forEach(n=>assert.strictEqual(E.smallBankPolicy(n).minutes,Math.max(12,n)));
  assert.strictEqual(E.smallBankPolicy(3).minutes,12);assert.strictEqual(E.smallBankPolicy(4).minutes,12);assert.strictEqual(E.minutesFor(30),30);});

console.log(`\n${pass} passed, ${fail} failed`);process.exit(fail?1:0);
