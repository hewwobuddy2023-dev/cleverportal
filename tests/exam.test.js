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
console.log(`\n${pass} passed, ${fail} failed`);process.exit(fail?1:0);
