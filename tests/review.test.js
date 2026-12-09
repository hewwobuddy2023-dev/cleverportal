#!/usr/bin/env node
'use strict';
// Review queue pure logic (app/academy/review.js). `node tests/review.test.js`
const assert=require('assert');
const R=require('../app/academy/review.js');
let pass=0,fail=0;const t=(n,f)=>{try{f();pass++;console.log('  ok  '+n);}catch(e){fail++;console.log('FAIL  '+n+'\n      '+e.message);}};
const DAY=86400000,T=1700000000000;
const quiz=(lesson,at,results,pass_)=>({method:'quiz',lessonId:lesson,objectiveId:lesson+':check',at,signature:'s',outcome:{pass:pass_!==undefined?pass_:results.every(Boolean),score:results.filter(Boolean).length,total:results.length,results}});
const exam=(at,unmet,demonstrated,extra)=>({method:'exam',objectiveId:'exam:S1',at,signature:'s',outcome:Object.assign({pass:unmet.length===0,unmetObjectives:unmet,demonstrated:demonstrated||[]},extra||{})});
const lab=(at,crit,pass_,lessonId)=>({method:'lab',lessonId:lessonId||'06',objectiveId:'lab:sl-nav',at,outcome:{pass:pass_!==undefined?pass_:crit.length===0,criticalFailures:crit}});
const rev=(target,at)=>({method:'review',objectiveId:'review:'+target,at,lessonId:null,outcome:{pass:true,revisited:true,target}});
const one=(list)=>{assert.strictEqual(list.length,1,'expected one entry, got '+list.length);return list[0];};

t('a failed quiz item opens a queue entry for the lesson check, due 1 day after the miss',()=>{
  const e=one(R.queue([quiz('06',T,[true,false,true])],T));assert.strictEqual(e.target,'06:check');assert.strictEqual(e.source,'quiz');assert.strictEqual(e.lessonId,'06');
  assert.strictEqual(e.missedAt,T);assert.strictEqual(e.misses,1);assert.strictEqual(e.revisits,0);assert.strictEqual(e.dueAt,T+DAY);assert.strictEqual(e.due,false);});
t('a fully correct quiz opens nothing; a passing quiz clears an earlier miss; a later miss re-opens it',()=>{
  assert.deepStrictEqual(R.queue([quiz('06',T,[true,true])],T),[]);
  assert.deepStrictEqual(R.queue([quiz('06',T,[false,true]),quiz('06',T+1000,[true,true])],T+2000),[]);
  const e=one(R.queue([quiz('06',T,[false]),quiz('06',T+1000,[true]),quiz('06',T+2000,[false])],T+3000));assert.strictEqual(e.missedAt,T+2000);assert.strictEqual(e.misses,1);});
t('queue is ordered by recency (most recent miss first)',()=>{const q=R.queue([quiz('01',T,[false]),quiz('02',T+5000,[false]),quiz('03',T+2000,[false])],T+9000);
  assert.deepStrictEqual(q.map(e=>e.lessonId),['02','03','01']);});
t('due boundary: not due one ms before the first revisit date, due exactly at it',()=>{const ev=[quiz('06',T,[false])];
  assert.strictEqual(one(R.queue(ev,T+DAY-1)).due,false);assert.strictEqual(one(R.queue(ev,T+DAY)).due,true);assert.deepStrictEqual(R.due(ev,T+DAY-1),[]);assert.strictEqual(R.due(ev,T+DAY).length,1);});
t('spaced schedule 1,3,7,14 days: each revisit moves the next due date from that revisit, cap at 14 days',()=>{
  const base=[quiz('06',T,[false])];const r1=T+2*DAY;const r2=r1+5*DAY;const r3=r2+9*DAY;const r4=r3+20*DAY;
  assert.strictEqual(one(R.queue(base.concat([rev('06:check',r1)]),T)).dueAt,r1+3*DAY);
  assert.strictEqual(one(R.queue(base.concat([rev('06:check',r1),rev('06:check',r2)]),T)).dueAt,r2+7*DAY);
  const e3=one(R.queue(base.concat([rev('06:check',r1),rev('06:check',r2),rev('06:check',r3)]),T));assert.strictEqual(e3.dueAt,r3+14*DAY);assert.strictEqual(e3.revisits,3);
  assert.strictEqual(one(R.queue(base.concat([rev('06:check',r1),rev('06:check',r2),rev('06:check',r3),rev('06:check',r4)]),T)).dueAt,r4+14*DAY,'cap');});
t('revisits before the latest miss do not count; a new miss restarts the schedule',()=>{const ev=[quiz('06',T,[false]),rev('06:check',T+DAY/2),quiz('06',T+5*DAY,[false])];
  const e=one(R.queue(ev,T+6*DAY));assert.strictEqual(e.revisits,0);assert.strictEqual(e.dueAt,T+6*DAY);});
t('exam: each unmet objective is a queue entry linked to its lesson; a later exam demonstrating it clears it',()=>{
  const q=R.queue([exam(T,[{objectiveId:'L01-O1',lessonId:'01'},{objectiveId:'L02-O2',lessonId:'02'}])],T);
  assert.deepStrictEqual(q.map(e=>[e.target,e.lessonId,e.source]).sort(),[['L01-O1','01','exam'],['L02-O2','02','exam']]);
  const q2=R.queue([exam(T,[{objectiveId:'L01-O1',lessonId:'01'}]),exam(T+1,[],['L01-O1'])],T+2);assert.deepStrictEqual(q2,[]);});
t('legacy exam evidence (no objective data): lessons below 100% coverage are misses, 100% is a success',()=>{
  const ev={method:'exam',objectiveId:'exam:S1',at:T,outcome:{pass:false,coverage:{'03':60,'04':100}}};
  const e=one(R.queue([ev],T));assert.strictEqual(e.target,'03:exam');assert.strictEqual(e.lessonId,'03');});
t('lab critical failure opens an entry for the lab; no critical failure does not; a clean pass clears it',()=>{
  assert.deepStrictEqual(R.queue([lab(T,[],false)],T),[],'failed without critical is not a queue miss');
  const e=one(R.queue([lab(T,['CLIP'])],T));assert.strictEqual(e.target,'lab:sl-nav');assert.strictEqual(e.source,'lab');assert.strictEqual(e.lessonId,'06');
  assert.deepStrictEqual(R.queue([lab(T,['CLIP']),lab(T+1,[],true)],T+2),[]);});
t('recheck evidence, unknown methods and practice entries are ignored',()=>{const bad=quiz('06',T,[false]);bad.recheck=true;
  assert.deepStrictEqual(R.queue([bad,{method:'practice',objectiveId:'06:practice',at:T,outcome:{pass:false}},null],T),[]);});
t('historicalOnly quiz with pass false and no results is not a miss',()=>{assert.deepStrictEqual(R.queue([{method:'quiz',objectiveId:'05:check',lessonId:'05',at:T,outcome:{pass:false,score:0,total:null,historicalOnly:true}}],T),[]);});
t('due(): only entries due at now, most overdue first',()=>{const ev=[quiz('01',T,[false]),quiz('02',T+2*DAY,[false]),quiz('03',T-30*DAY,[false])];
  const d=R.due(ev,T+3*DAY);assert.deepStrictEqual(d.map(e=>e.lessonId),['03','01','02']);});
t('markRevisited: returns a makeEvidence-compatible record for an active miss, null otherwise',()=>{const ev=[quiz('06',T,[false])];
  const rec=R.markRevisited(ev,'06:check',T+DAY);assert.strictEqual(rec.method,'review');assert.strictEqual(rec.objectiveId,'review:06:check');assert.strictEqual(rec.at,T+DAY);assert.strictEqual(rec.lessonId,'06');assert.strictEqual(rec.outcome.revisited,true);
  assert.strictEqual(R.markRevisited(ev,'99:check',T),null,'not in queue');
  assert.strictEqual(R.markRevisited([quiz('06',T,[true])],'06:check',T),null,'nothing missed');
  const after=ev.concat([rec]);assert.strictEqual(one(R.queue(after,T+DAY)).dueAt,T+DAY+3*DAY);assert.strictEqual(R.due(after,T+DAY).length,0);});
t('markRevisited does not clear a miss and a review record never counts as a success',()=>{const ev=[quiz('06',T,[false]),rev('06:check',T+1)];
  assert.strictEqual(one(R.queue(ev,T+2)).target,'06:check');});
t('T-23: a missed stage-exam objective reappears as due after the 1-day interval (injected clock), then 3 days after a revisit',()=>{
  const ev=[exam(T,[{objectiveId:'L01-O1',lessonId:'01'}])];
  assert.strictEqual(one(R.queue(ev,T+DAY-1)).due,false);assert.strictEqual(R.due(ev,T+DAY-1).length,0);
  const d=R.due(ev,T+DAY);assert.deepStrictEqual(d.map(e=>[e.target,e.lessonId,e.source]),[['L01-O1','01','exam']]);
  const rec=R.markRevisited(ev,'L01-O1',T+DAY);assert.strictEqual(rec.objectiveId,'review:L01-O1');
  const after=ev.concat([rec]);assert.strictEqual(R.due(after,T+DAY).length,0);assert.strictEqual(one(R.queue(after,T+DAY)).dueAt,T+DAY+3*DAY);assert.strictEqual(R.due(after,T+4*DAY).length,1);});
t('T-23: a later stage exam that demonstrates the objective removes it from the queue at any time',()=>{const ev=[exam(T,[{objectiveId:'L01-O1',lessonId:'01'}])];
  assert.deepStrictEqual(R.queue(ev.concat([exam(T+2*DAY,[],['L01-O1'])]),T+10*DAY),[]);});
t('spacing intervals are exactly 1,3,7,14 days',()=>{assert.deepStrictEqual(R.INTERVAL_DAYS,[1,3,7,14]);});
t('events() exposes the normalised miss/success/revisit stream',()=>{const ev=R.events([quiz('06',T,[false,true]),exam(T,[{objectiveId:'L01-O1',lessonId:'01'}])]);
  assert.deepStrictEqual(ev.map(e=>e.kind),['miss','miss']);});

console.log(`\n${pass} passed, ${fail} failed`);process.exit(fail?1:0);
