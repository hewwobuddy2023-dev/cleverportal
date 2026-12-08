'use strict';
/* Producer Academy storage contract v1 (C01). Pure functions; no DOM. Works in browser (window.AcademyStorage) and Node.
   Additive over legacy schema 1-3 / release 4 progress. Never drops learner data; stamps legacy attempts with contentVersion. */
(function(root){
const CONTRACT_VERSION=1, LEGACY_CONTENT='legacy-v6', RECEIPT_CAP=20;
const num=(v,a,b)=>Math.min(b,Math.max(a,Number(v)||0));
function mergeReceipts(a,b){const m=new Map();[...(a||[]),...(b||[])].forEach(r=>{if(r&&Number.isFinite(r.at))m.set(r.at,r);});return [...m.values()].sort((x,y)=>x.at-y.at).slice(-RECEIPT_CAP);}
function migrate(s,opt){
  if(!s||typeof s!=='object'||Array.isArray(s)||typeof s.lessons!=='object'||!s.lessons||Array.isArray(s.lessons))throw new Error('Invalid progress object');
  if(s.contract&&s.contract.version===CONTRACT_VERSION)return s;
  const ids=new Set((opt&&opt.lessonIds)||Object.keys(s.lessons)),o=JSON.parse(JSON.stringify(s));
  o.lessons={};
  for(const id of Object.keys(s.lessons)){ // keep unknown ids too: never discard (a future content version may restore them)
    const a=s.lessons[id]||{};
    o.lessons[id]=Object.assign({},a,{history:(Array.isArray(a.history)?a.history:[]).map(h=>Object.assign({},h,{contentVersion:h.contentVersion||LEGACY_CONTENT})),orphan:!ids.has(id)||undefined});
    if(o.lessons[id].orphan===undefined)delete o.lessons[id].orphan;
  }
  o.labs=o.labs||{};o.exams=o.exams||{};
  o.ear={total:num(o.ear&&o.ear.total,0,1e5),correct:num(o.ear&&o.ear.correct,0,1e5)};o.ear.correct=Math.min(o.ear.correct,o.ear.total);
  o.activities=o.activities||{};o.video=o.video||{};o.review=o.review||{};
  o.legacy={sourceSchema:s.schema,sourceRelease:s.release||null};
  o.contract={version:CONTRACT_VERSION,migratedAt:0};
  return o;
}
function tryMigrate(raw,opt){try{return {ok:true,state:migrate(JSON.parse(raw),opt)};}catch(e){return {ok:false,error:e.message,raw};}}
const api={CONTRACT_VERSION,LEGACY_CONTENT,RECEIPT_CAP,migrate,tryMigrate,mergeReceipts};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.AcademyStorage=api;
})(typeof window!=='undefined'?window:globalThis);
