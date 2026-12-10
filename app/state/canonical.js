'use strict';
/* AcademyState: canonical progress adapter (A1). Dependency-free UMD. Never writes legacy keys. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.AcademyState=factory();})(typeof self!=='undefined'?self:this,function(){
const CANON_KEY='producer-academy-canonical-v1',STAGE_KEY=CANON_KEY+'-staging',SNAP_PREFIX='producer-academy-snapshot-';
const FORMAT='producer-academy-envelope',ENV_VERSION=1,MAX_BYTES=2*1024*1024,MAX_ITEM=60000;
const READER=['producer-academy-v4','producer-academy-v3','producer-academy-v2','producer-academy-v1','producer-academy-v4-recovery','producer-academy-v3-recovery','producer-academy-v2-recovery','producer-academy-v1-recovery'];
const LEGACY=[
 ...READER.map(k=>({key:k,kind:'reader',origin:'reader'})),
 {key:'producer-academy-v3-lab-receipts',kind:'labs',origin:'lab-receipts'},
 {key:'producer-academy-pilot-v1',kind:'pilot',origin:'pilot'},
 {key:'producer-academy-w01-practice-v1',kind:'w01',origin:'w01-practice'},
 {key:'producer-academy-reader-bookmarks-v1',kind:'bookmarks',origin:'bookmarks'},
 {key:'producer-academy-reader-tabs-v1',kind:'tabs',origin:'tabs'}];
/* Live (non-legacy) draft stores, read only, folded into export envelopes. Never written by this module. */
const EXAM_DRAFT_KEY='producer-academy-exam-draft-v1',LAB_DRAFT_PREFIX='producer-academy-scorelab-v2:';
const TAB_ID=/^[A-Za-z][\w-]{0,39}$/;
/* Declared mapping per legacy key (documentation and preview source). Anything not listed here is archived, never dropped. */
const MAPPING_BY_KIND={
 reader:'notes -> notes; quiz history -> evidence (method quiz, recheck unless v4 current); practice flag -> evidence (practice); best score -> historical recheck only; labs -> lab evidence + lab drafts; exams -> historical evidence only; projects -> project notes; last/name and other fields -> archive',
 labs:'receipts -> lab evidence (rubric and signature kept); receipt state -> lab draft',
 pilot:'quiz history and passedAt -> quiz evidence (bank signature kept); notes -> notes; receipts -> lab evidence; video -> video evidence; attempts and last -> archive',
 w01:'notes -> notes; practice -> draft (w01-practice); checks -> evidence only when practice is present and all checks pass; other fields -> archive',
 bookmarks:'lesson-prefixed targets (e.g. 01#sec2) -> bookmarks; unknown lesson -> archive',
 tabs:'per-lesson tab cursor -> bookmark of type tab (valid tab id only); unknown lesson or malformed id -> archive'};
const MAPPING=Object.fromEntries(LEGACY.map(s=>[s.key,MAPPING_BY_KIND[s.kind]||MAPPING_BY_KIND.reader]));
const isObj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const isEmpty=v=>v==null||v===''||(Array.isArray(v)&&!v.length)||(isObj(v)&&!Object.keys(v).length);
const clone=v=>v===undefined?v:JSON.parse(JSON.stringify(v));
function stable(v){if(Array.isArray(v))return '['+v.map(stable).join(',')+']';if(isObj(v))return '{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';return JSON.stringify(v)===undefined?'null':JSON.stringify(v);}
function hash(s){s=typeof s==='string'?s:stable(s);let a=2166136261,b=5381;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a^=c;a=Math.imul(a,16777619)>>>0;b=(Math.imul(b,33)^c)>>>0;}return a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0')+'.'+s.length;}
const bytes=s=>typeof TextEncoder!=='undefined'?new TextEncoder().encode(s).length:s.length;
function rd(st,k){try{const v=st.getItem(k);return v===undefined?null:v;}catch(e){return null;}}
function allKeys(st){const o=[];try{for(let i=0;i<st.length;i++){const k=st.key(i);if(k!=null)o.push(k);}}catch(e){}return o;}
const isInternal=k=>k===CANON_KEY||k===STAGE_KEY||k.indexOf(SNAP_PREFIX)===0;

function readKey(st,spec,maxBytes){
  const raw=rd(st,spec.key);
  if(raw==null)return{key:spec.key,kind:spec.kind,origin:spec.origin,present:false,bytes:0,parse:'absent',schema:null};
  const b=bytes(raw),r={key:spec.key,kind:spec.kind,origin:spec.origin,present:true,bytes:b,raw};
  if(b>maxBytes){r.parse='oversized';r.schema=null;delete r.raw;r.oversized=true;return r;}
  let j;try{j=JSON.parse(raw);}catch(e){r.parse='corrupt-json';r.schema=null;return r;}
  if(!isObj(j)){r.parse='bad-shape';r.schema=null;return r;}
  r.parse='ok';r.json=j;r.schema=schemaOf(spec,j);return r;}
function schemaOf(spec,j){
  if(spec.kind==='reader')return 'reader-schema'+j.schema+(j.release?'.r'+j.release:'');
  if(spec.kind==='pilot')return 'pilot-v'+j.v;
  if(spec.kind==='labs')return 'lab-receipts-map';
  if(spec.kind==='w01')return 'w01-practice-map';
  return spec.kind+'-map';}
/* inventory: read-only listing */
function inventory(st,opt){opt=opt||{};const mb=opt.maxBytes||MAX_BYTES;
  const known=LEGACY.map(s=>{const r=readKey(st,s,mb);return{key:r.key,kind:r.kind,present:r.present,bytes:r.bytes,parse:r.parse,schema:r.schema};});
  const knownSet=new Set(LEGACY.map(s=>s.key));
  const unknown=allKeys(st).filter(k=>k.indexOf('producer-academy')===0&&!knownSet.has(k)&&!isInternal(k)).map(k=>{const raw=rd(st,k)||'';return{key:k,kind:'unknown',present:true,bytes:bytes(raw),parse:'not-inspected',schema:null};});
  return{known,unknown,music:(opt.musicMeta||[]).length,canonicalPresent:rd(st,CANON_KEY)!=null};}

/* ---------- candidate extraction (validate) ---------- */
function mkArchive(origin,key,path,reason,payload){const p=payload===undefined?undefined:capJson(payload);const d={origin,key,path,reason,payload:p};return{kind:'archive',origin,id:'A|'+origin+'|'+key+'|'+path+'|'+reason+'|'+hash(d.payload===undefined?'':d.payload),data:d};}
function capJson(v){let s;try{s=typeof v==='string'?v:stable(v);}catch(e){s='"[unserialisable]"';}return s.length>100000?s.slice(0,100000)+'…[truncated '+s.length+' chars]':s;}
function ev(o){const e=Object.assign({rubricVersion:'legacy',itemVersion:'legacy'},o);const id=e.origin+'|'+e.attemptId+'|'+hash({s:e.source,m:e.method,o:e.objectiveId,l:e.lessonId,out:e.outcome,at:e.at,sig:e.signature,sc:e.sigKey});e.id=id;return{kind:'evidence',origin:e.origin,id,data:e};}
function lessonKnown(id,ids){return ids.has(String(id));}
function fromReader(r,c,ctx){
  const j=r.json,out=ctx.out,ids=ctx.ids,schema=j.schema,rel=j.release;
  if(![1,2,3].includes(schema)||!isObj(j.lessons)){out.push(mkArchive('reader',r.key,'$','unsupported-schema-or-shape',{schema,release:rel}));return;}
  const cur=schema===3&&rel===4;
  for(const f of Object.keys(j)){if(!['schema','release','updated','lessons','projects','labs','exams'].includes(f)&&!isEmpty(j[f]))out.push(mkArchive('reader',r.key,f,'unmapped-field',j[f]));}
  for(const id of Object.keys(j.lessons)){const a=j.lessons[id],p='lessons.'+id;
    if(!lessonKnown(id,ids)){out.push(mkArchive('reader',r.key,p,'unknown-lesson-id',a));continue;}
    if(!isObj(a)){out.push(mkArchive('reader',r.key,p,'malformed-entry',a));continue;}
    const obj=(ctx.objectives&&ctx.objectives[id]&&ctx.objectives[id][0])||id;
    const base={source:'reader-v'+schema+(rel?'.'+rel:''),schema:'reader-v'+schema,lessonId:String(id),objectiveId:obj,origin:'reader',sigKey:String(id)};
    const hist=Array.isArray(a.history)?a.history:[];
    hist.forEach((h,i)=>{if(!isObj(h)||!Number.isFinite(h.at)||!Array.isArray(h.results)||h.results.length>500){out.push(mkArchive('reader',r.key,p+'.history['+i+']','malformed-history-entry',h));return;}
      const n=h.results.filter(Boolean).length;
      c.push(ev(Object.assign({},base,{attemptId:'h'+h.at,method:'quiz',at:h.at,outcome:{pass:n===h.results.length&&n>0,score:n,total:h.results.length},recheck:cur?undefined:true})));});
    if(!cur&&(Number(a.best)>0||a.legacyBest>0))c.push(ev(Object.assign({},base,{attemptId:'legacyBest',method:'quiz',at:Number(j.updated)||0,outcome:{pass:false,score:Number(a.legacyBest||a.best)||0,total:null,historicalOnly:true},recheck:true})));
    if(a.practice===true||a.legacyPractice===true)c.push(ev(Object.assign({},base,{attemptId:'practice-flag',method:'practice',at:Number(j.updated)||0,outcome:{pass:true},recheck:a.practice===true&&cur?undefined:true})));
    if(typeof a.note==='string'&&a.note.trim()){if(a.note.length>MAX_ITEM)out.push(mkArchive('reader',r.key,p+'.note','oversized-note',a.note));else c.push({kind:'note',origin:'reader',id:'N|reader|'+id+'|'+hash(a.note),data:{target:String(id),text:a.note,origin:'reader'}});}
  }
  if(isObj(j.projects))for(const k of Object.keys(j.projects)){const v=j.projects[k];if(!/^P[1-8]$/.test(k)||typeof v!=='string'){out.push(mkArchive('reader',r.key,'projects.'+k,'unknown-project-id',v));continue;}if(v.length>MAX_ITEM){out.push(mkArchive('reader',r.key,'projects.'+k,'oversized-note',v));continue;}if(v.trim())c.push({kind:'note',origin:'reader',id:'N|reader|'+k+'|'+hash(v),data:{target:'project:'+k,text:v,origin:'reader'}});}
  if(isObj(j.labs))fromLabs({key:r.key,json:j.labs},c,ctx,'lab-receipts');
  if(isObj(j.exams))for(const k of Object.keys(j.exams))c.push(ev({source:'reader-exam',schema:'reader-v'+schema,lessonId:null,objectiveId:'exam:'+k,origin:'reader',attemptId:'exam-'+k,method:'exam',at:Number(j.updated)||0,outcome:{pass:false,historicalOnly:true,raw:capJson(j.exams[k]).slice(0,2000)},recheck:true,sigKey:'exam:'+k}));
}
/* Schema consistency for LEGACY lab receipts (migration import only; live Score Lab receipts are written by the shell, not here).
   Returns a reason string when the receipt must be archived instead of imported, else null:
   - passed:true but some check is not ok (or there are no checks);
   - score/total both present but not finite, total<=0, score<0 or score>total, or the check points do not add up to score;
   - timestamp later than now + FUTURE_SKEW_MS.
   This is a consistency check on what the file says. It cannot prove the attempt happened (see docs/academy/STATUS.md, known integrity limits). */
const FUTURE_SKEW_MS=5*60000;
function receiptFault(x,now){
  if(x.passed===true&&(!x.checks.length||!x.checks.every(k=>k&&k.ok===true)))return 'checks-not-all-ok';
  if(x.score!=null&&x.total!=null){const s=Number(x.score),t=Number(x.total);
    if(!Number.isFinite(s)||!Number.isFinite(t)||t<=0||s<0||s>t)return 'score-total-mismatch';
    const pts=x.checks.map(k=>k&&k.points);
    if(pts.length&&pts.every(p=>Number.isFinite(p))&&Math.abs(pts.reduce((a,b)=>a+b,0)-s)>0.5)return 'score-total-mismatch';}
  if(Number(x.at)>now+FUTURE_SKEW_MS)return 'future-timestamp';
  return null;}
function fromLabs(r,c,ctx,origin){
  origin=origin||'lab-receipts';const j=r.json;
  for(const id of Object.keys(j)){const arr=j[id];
    if(ctx.labIds&&!ctx.labIds.has(id)){ctx.out.push(mkArchive(origin,r.key,id,'unknown-lab-id',arr));continue;}
    if(!Array.isArray(arr)){ctx.out.push(mkArchive(origin,r.key,id,'malformed-entry',arr));continue;}
    arr.forEach((x,i)=>{const p=id+'['+i+']';
      if(!isObj(x)||x.id!==id||!Number.isFinite(x.at)||!Array.isArray(x.checks)){ctx.out.push(mkArchive(origin,r.key,p,'malformed-receipt',x));return;}
      if(bytes(stable(x))>MAX_ITEM){ctx.out.push(mkArchive(origin,r.key,p,'oversized-receipt',{id,at:x.at}));return;}
      const fault=receiptFault(x,ctx.now);if(fault){ctx.out.push(mkArchive(origin,r.key,p,fault,x));return;}
      const sig=x.signature||x.fixtureSig||undefined;
      c.push(ev({source:'lab-receipt',schema:'lab-v'+x.schema,lessonId:(ctx.labLessons&&ctx.labLessons[id])||null,objectiveId:'lab:'+id,origin,attemptId:String(x.at),method:'lab',at:x.at,rubricVersion:String(x.rubricVersion||'legacy'),signature:sig,sigKey:'lab:'+id,outcome:{pass:!!x.passed&&x.checks.length>0&&x.checks.every(k=>k&&k.ok===true),score:Number(x.score)||0,total:Number(x.total)||x.checks.length}}));
      if(isObj(x.state))c.push(draft('lab:'+id,id,origin,x.state,x.revision||x.at,x.at,sig));
    });}
}
function draft(key,target,origin,content,rev,at,sig){const h=hash(content);return{kind:'draft',origin,id:'D|'+key+'|'+h,data:{key,target,origin,rev:Number(rev)||1,at:Number(at)||0,hash:h,content,signature:sig}};}
function fromPilot(r,c,ctx){
  const j=r.json,out=ctx.out;if(j.v!==1){out.push(mkArchive('pilot',r.key,'$','unsupported-schema',{v:j.v}));return;}
  for(const f of Object.keys(j)){if(!['v','quiz','notes','receipts','video'].includes(f)&&!isEmpty(j[f]))out.push(mkArchive('pilot',r.key,f,'unmapped-field',j[f]));}
  if(isObj(j.quiz))for(const id of Object.keys(j.quiz)){const q=j.quiz[id];
    if(!lessonKnown(id,ctx.ids)){out.push(mkArchive('pilot',r.key,'quiz.'+id,'unknown-lesson-id',q));continue;}
    if(!isObj(q)){out.push(mkArchive('pilot',r.key,'quiz.'+id,'malformed-entry',q));continue;}
    const b={source:'pilot-quiz',schema:'pilot-v1',lessonId:id,objectiveId:(ctx.objectives&&ctx.objectives[id]&&ctx.objectives[id][0])||id,origin:'pilot',method:'quiz',itemVersion:String(q.sig||'legacy'),signature:q.sig,sigKey:id};
    (Array.isArray(q.history)?q.history:[]).forEach((h,i)=>{if(!isObj(h)||!Number.isFinite(h.at)){out.push(mkArchive('pilot',r.key,'quiz.'+id+'.history['+i+']','malformed-history-entry',h));return;}
      c.push(ev(Object.assign({},b,{attemptId:'q'+h.at,at:h.at,signature:h.sig||q.sig,itemVersion:String(h.sig||q.sig||'legacy'),outcome:{pass:h.total>0&&h.right===h.total||h.pass===true,score:Number(h.right!=null?h.right:h.last)||0,total:Number(h.total)||0}})));});
    if(q.passedAt>0)c.push(ev(Object.assign({},b,{attemptId:'passedAt-'+q.passedAt,at:q.passedAt,outcome:{pass:true,score:Number(q.last)||0,total:Number(q.total)||0}})));}
  if(isObj(j.notes))for(const id of Object.keys(j.notes)){const t=j.notes[id];if(!lessonKnown(id,ctx.ids)){out.push(mkArchive('pilot',r.key,'notes.'+id,'unknown-lesson-id',t));continue;}if(typeof t!=='string'){out.push(mkArchive('pilot',r.key,'notes.'+id,'malformed-entry',t));continue;}if(t.length>MAX_ITEM){out.push(mkArchive('pilot',r.key,'notes.'+id,'oversized-note',t));continue;}if(t.trim())c.push({kind:'note',origin:'pilot',id:'N|pilot|'+id+'|'+hash(t),data:{target:id,text:t,origin:'pilot'}});}
  if(isObj(j.receipts))fromLabs({key:r.key,json:j.receipts},c,ctx,'pilot-receipts');
  if(isObj(j.video))for(const id of Object.keys(j.video)){const v=j.video[id];if(!lessonKnown(id,ctx.ids)){out.push(mkArchive('pilot',r.key,'video.'+id,'unknown-lesson-id',v));continue;}
    c.push(ev({source:'pilot-video',schema:'pilot-v1',lessonId:id,objectiveId:id,origin:'pilot',attemptId:'video',method:'video',at:Number(v&&v.at)||0,outcome:{pass:!!(isObj(v)&&(v.done||v.complete||v.passed))},sigKey:id}));}
}
function fromW01(r,c,ctx){
  const j=r.json,out=ctx.out;
  for(const id of Object.keys(j)){const p=j[id];
    if(!lessonKnown(id,ctx.ids)){out.push(mkArchive('w01-practice',r.key,id,'unknown-lesson-id',p));continue;}
    if(!isObj(p)){out.push(mkArchive('w01-practice',r.key,id,'malformed-entry',p));continue;}
    for(const f of Object.keys(p)){if(!['notes','practice','checks'].includes(f)&&!isEmpty(p[f]))out.push(mkArchive('w01-practice',r.key,id+'.'+f,'unmapped-field',p[f]));}
    if(p.practice==null&&!isEmpty(p.checks))out.push(mkArchive('w01-practice',r.key,id+'.checks','unmapped-field',p.checks));
    if(typeof p.notes==='string'&&p.notes.trim()){if(p.notes.length>MAX_ITEM)out.push(mkArchive('w01-practice',r.key,id+'.notes','oversized-note',p.notes));else c.push({kind:'note',origin:'w01-practice',id:'N|w01|'+id+'|'+hash(p.notes),data:{target:id,text:p.notes,origin:'w01-practice'}});}
    if(p.practice!=null){if(bytes(stable(p.practice))>MAX_ITEM){out.push(mkArchive('w01-practice',r.key,id+'.practice','oversized-draft',{id}));continue;}
      const pr=isObj(p.practice)?p.practice:{value:p.practice};
      c.push(draft('practice:'+id,id,'w01-practice',pr,pr.revision||pr.at||1,pr.at,pr.signature));
      const checks=Array.isArray(p.checks)?p.checks:[];
      if(pr.passed===true||(checks.length&&checks.every(k=>k&&k.ok===true)))c.push(ev({source:'w01-practice',schema:'w01-v1',lessonId:id,objectiveId:(ctx.objectives&&ctx.objectives[id]&&ctx.objectives[id][0])||id,origin:'w01-practice',attemptId:'practice-'+(pr.at||pr.revision||0),method:'practice',at:Number(pr.at)||0,signature:pr.signature,sigKey:id,outcome:{pass:true,score:checks.length,total:checks.length}}));}
  }
}
function fromMap(r,c,ctx){
  const j=r.json,t=r.kind;
  for(const k of Object.keys(j)){const tid=String(k).split(/[#:/]/)[0];
    if(!lessonKnown(tid,ctx.ids)&&!(ctx.targetIds&&ctx.targetIds.has(tid))){ctx.out.push(mkArchive(r.origin,r.key,k,'unresolved-target',j[k]));continue;}
    if(t==='tabs'&&(typeof j[k]!=='string'||!TAB_ID.test(j[k]))){ctx.out.push(mkArchive(r.origin,r.key,k,'malformed-entry',j[k]));continue;}
    if(bytes(stable(j[k]))>MAX_ITEM){ctx.out.push(mkArchive(r.origin,r.key,k,'oversized-entry',k));continue;}
    c.push({kind:'bookmark',origin:r.origin,id:'B|'+r.origin+'|'+k+'|'+hash(j[k]),data:{type:t==='tabs'?'tab':'bookmark',target:k,value:j[k],origin:r.origin}});}
}
function validate(st,opt){opt=opt||{};const mb=opt.maxBytes||MAX_BYTES;
  const ctx={ids:new Set((opt.lessonIds||[]).map(String)),objectives:opt.objectives,labIds:opt.labIds?new Set(opt.labIds):null,labLessons:opt.labLessons,targetIds:opt.targetIds?new Set(opt.targetIds):null,now:opt.now!=null?opt.now:Date.now(),out:[]};
  const items=[],inv=[];
  for(const spec of LEGACY){const r=readKey(st,spec,mb);inv.push({key:r.key,kind:r.kind,present:r.present,bytes:r.bytes,parse:r.parse,schema:r.schema});
    if(!r.present)continue;
    if(r.parse==='oversized'){ctx.out.push(mkArchive(r.origin,r.key,'$','oversized-json',{bytes:r.bytes,cap:mb}));continue;}
    if(r.parse==='corrupt-json'||r.parse==='bad-shape'){ctx.out.push(mkArchive(r.origin,r.key,'$',r.parse,r.raw));continue;}
    const n0=items.length;
    if(r.kind==='reader')fromReader(r,items,ctx);else if(r.kind==='labs')fromLabs(r,items,ctx,'lab-receipts');else if(r.kind==='pilot')fromPilot(r,items,ctx);else if(r.kind==='w01')fromW01(r,items,ctx);else fromMap(r,items,ctx);
    items.slice(n0).forEach(x=>{x.src=r.key;});}
  (opt.musicMeta||[]).forEach(m=>{items.push({kind:'music',origin:'music',id:'M|'+hash(strip(m)),data:strip(m)});});
  return{items:items.concat(ctx.out),inventory:inv};}
/* Music metadata only. Audio bytes (blob/data/buffer) are never copied: only the fields listed here survive. IndexedDB records use size/added. */
const MUSIC_FIELDS={id:'trackId',trackId:'trackId',name:'name',type:'type',bytes:'bytes',size:'bytes',durationSec:'durationSec',addedAt:'addedAt',added:'addedAt'};
function strip(m){const o={};if(!isObj(m))return o;for(const k of Object.keys(MUSIC_FIELDS)){const v=m[k];if(v===undefined)continue;const t=MUSIC_FIELDS[k];
  if(t==='name'||t==='type'){if(typeof v==='string')o[t]=v.slice(0,300);}else if(typeof v==='number'&&Number.isFinite(v))o[t]=v;else if(t==='trackId'&&typeof v==='string')o[t]=v.slice(0,100);}return o;}
const stripMusic=strip;
/* Per legacy key: what it maps to and how many candidates it produced (preview only, nothing written). */
function planByKey(items,inv){const m={};inv.forEach(k=>{m[k.key]={kind:k.kind,present:k.present,parse:k.parse,bytes:k.bytes,target:MAPPING[k.key]||'',candidates:{evidence:0,notes:0,bookmarks:0,drafts:0,archived:0},reasons:{}};});
  items.forEach(it=>{const k=it.src||(it.data&&it.data.key);const e=k&&m[k];if(!e)return;
    if(it.kind==='archive'){e.candidates.archived++;const rs=it.data.reason;e.reasons[rs]=(e.reasons[rs]||0)+1;return;}
    const t={evidence:'evidence',note:'notes',bookmark:'bookmarks',draft:'drafts'}[it.kind];if(t)e.candidates[t]++;});
  return m;}
/* Live exam/lab drafts (read only), as canonical draft items. Exam store: {v:1,drafts:{'<stage>|<sig>':draft}}. Lab drafts: one key per lab. */
function liveDrafts(st){const out=[];
  const ex=rd(st,EXAM_DRAFT_KEY);if(ex!=null){try{const j=JSON.parse(ex);if(isObj(j)&&isObj(j.drafts))for(const k of Object.keys(j.drafts)){const d=j.drafts[k];if(isObj(d))out.push(draft('exam:'+k,String(d.stageId||k.split('|')[0]),'exam',d,1,d.startedAt,d.sig));}}catch(e){}}
  allKeys(st).filter(k=>k.indexOf(LAB_DRAFT_PREFIX)===0).sort().forEach(k=>{try{const d=JSON.parse(rd(st,k));if(isObj(d)){const id=k.slice(LAB_DRAFT_PREFIX.length);out.push(draft('lab:'+id,id,'scorelab',d,d.revision||1,d.at||d.startedAt||0,d.signature||d.fixtureSig));}}catch(e){}});
  return out;}

/* ---------- canonical state ---------- */
function empty(){return{v:1,kind:'academy-canonical',rev:0,updatedAt:0,evidence:[],drafts:{},notes:[],bookmarks:[],archive:[],music:[],lessons:{}};}
function stale(e,sigs){return !!(sigs&&e.signature!==undefined&&e.sigKey!==undefined&&sigs[e.sigKey]!==undefined&&sigs[e.sigKey]!==e.signature);}
function pickCurrent(d){d.revisions.sort((a,b)=>a.rev-b.rev||a.at-b.at||(a.hash<b.hash?-1:1));const top=d.revisions[d.revisions.length-1];d.current=top.hash;const same=d.revisions.filter(r=>r.rev===top.rev);d.conflict=same.length>1||d.revisions.length>1&&d.revisions.some(r=>r.signature!==top.signature);d.conflictNote=same.length>1?'same revision, different content':undefined;if(d.conflictNote===undefined)delete d.conflictNote;}
function merge(base,items,opt){opt=opt||{};const s=base?clone(base):empty();
  const seen=new Set([...s.evidence.map(e=>e.id),...s.notes.map(n=>n.id),...s.bookmarks.map(n=>n.id),...s.archive.map(a=>a.id),...s.music.map(m=>m.id)]);
  Object.values(s.drafts).forEach(d=>d.revisions.forEach(r=>seen.add('D|'+d.key+'|'+r.hash)));
  const counts={imported:0,duplicate:0,recheck:0,unresolved:0};
  for(const it of items){
    if(seen.has(it.id)){counts.duplicate++;continue;}seen.add(it.id);
    if(it.kind==='archive'){s.archive.push(Object.assign({id:it.id},it.data));counts.unresolved++;continue;}
    if(it.kind==='evidence'){const e=it.data;s.evidence.push(e);if(e.recheck||stale(e,opt.signatures))counts.recheck++;else counts.imported++;continue;}
    if(it.kind==='draft'){const d=it.data;let t=s.drafts[d.key];if(!t)t=s.drafts[d.key]={key:d.key,target:d.target,revisions:[],current:null,conflict:false};
      t.revisions.push({rev:d.rev,at:d.at,hash:d.hash,origin:d.origin,signature:d.signature,content:d.content});pickCurrent(t);counts.imported++;continue;}
    if(it.kind==='note'){s.notes.push(Object.assign({id:it.id},it.data));counts.imported++;continue;}
    if(it.kind==='bookmark'){s.bookmarks.push(Object.assign({id:it.id},it.data));counts.imported++;continue;}
    if(it.kind==='music'){s.music.push(Object.assign({id:it.id},it.data));counts.imported++;continue;}
  }
  return{state:s,counts};}
const changed=c=>c.imported+c.recheck+c.unresolved>0;

/* Option contract for derive() (and for commit/stageAndPromote via their opt):
 *   lessonIds      ids to derive (default: every lesson in state)
 *   signatures     {sigKey: currentSignature}; evidence whose signature differs is stale
 *   required       {lessonId: ['quiz'|'practice'|'lab'|...]} methods that must pass
 *   requiredLabs   {lessonId: [labId,...]} every listed lab must have current passing
 *                  evidence (objectiveId 'lab:'+labId) for the lesson to satisfy 'lab'.
 *                  An empty array means the lesson requires no labs.
 *                  If a lesson has 'lab' in required but no requiredLabs entry, the
 *                  labs are inferred from labLessons ({labId: lessonId}); only if that
 *                  yields none does 'lab' fall back to "any passing lab" (legacy).
 *   labLessons     {labId: lessonId}, used for inference above and for lab evidence.
 */
function derive(state,opt){opt=opt||{};const sigs=opt.signatures,req=opt.required||{},ids=opt.lessonIds||Object.keys(state.lessons||{});
  const rl=opt.requiredLabs||{},ll=opt.labLessons||{};
  const out={};
  for(const id of ids){const es=state.evidence.filter(e=>e.lessonId===id);const needed=req[id]||['quiz'];
    const cur=e=>!e.recheck&&!stale(e,sigs);
    const passed=m=>es.some(e=>e.method===m&&e.outcome&&e.outcome.pass===true&&cur(e));
    const labPassed=lab=>es.some(e=>e.method==='lab'&&e.objectiveId==='lab:'+lab&&e.outcome&&e.outcome.pass===true&&cur(e));
    const labsReq=()=>{if(Array.isArray(rl[id]))return rl[id].every(labPassed);
      const inferred=Object.keys(ll).filter(l=>ll[l]===id);return inferred.length?inferred.every(labPassed):passed('lab');};
    const satisfied=m=>m==='lab'?labsReq():passed(m);
    const everPassed=es.some(e=>e.outcome&&e.outcome.pass===true&&e.outcome.historicalOnly!==true);
    let status='notStarted';
    const hasDraft=Object.values(state.drafts).some(d=>d.target===id)||state.notes.some(n=>n.target===id);
    if(hasDraft||es.length)status='inProgress';
    if(es.some(e=>e.method==='quiz'||e.method==='lab'||e.method==='exam'||e.method==='practice'))status='submitted';
    if(needed.every(satisfied))status='mastered';
    const needsRecheck=status!=='mastered'&&es.some(e=>!cur(e));
    out[id]={status,recheck:needsRecheck,historicalPass:everPassed,evidence:es.length};}
  return out;}
function lastActivity(state){let best=null;const f=(id,at,what)=>{if(id&&Number.isFinite(at)&&at>0&&(!best||at>best.at))best={lessonId:id,at,what};};
  state.evidence.forEach(e=>f(e.lessonId,e.at,e.method));Object.values(state.drafts).forEach(d=>d.revisions.forEach(r=>f(d.target,r.at,'draft')));return best;}

function resolveResume(state,o){o=o||{};const eligible=o.eligible||[],ids=o.lessonIds||null,st=o.statuses||{};
  if(o.deepLink!=null&&o.deepLink!==''){const d=String(o.deepLink);const known=ids?ids.map(String).includes(d):true;
    if(known){const ok=eligible.map(String).includes(d);return{target:d,reason:ok?'explicit deep link':'explicit deep link (not yet eligible: prerequisites incomplete; shown read-only)',eligible:ok,source:'deepLink'};}}
  const note=o.deepLink!=null&&o.deepLink!==''?'deep link '+o.deepLink+' unknown; ':'';
  const la=state&&lastActivity(state);
  if(la&&eligible.map(String).includes(la.lessonId)&&st[la.lessonId]!=='mastered')return{target:la.lessonId,reason:note+'continuing your last activity ('+la.what+')',eligible:true,source:'lastActivity'};
  if(la&&!eligible.map(String).includes(la.lessonId)){/* fall through, explain below */}
  const ip=eligible.find(id=>st[id]==='inProgress'||st[id]==='submitted');if(ip!=null)return{target:String(ip),reason:note+(la?'last activity ('+la.lessonId+') is not currently eligible; ':'')+'first eligible lesson in progress',eligible:true,source:'inProgress'};
  const nx=eligible.find(id=>st[id]!=='mastered');if(nx!=null)return{target:String(nx),reason:note+'next eligible lesson',eligible:true,source:'next'};
  return{target:null,reason:note+(eligible.length?'all eligible lessons mastered':'no eligible lessons'),eligible:false,source:'none'};}

/* ---------- validation of canonical + write path ---------- */
function validateCanonical(s){
  if(!isObj(s)||s.kind!=='academy-canonical'||s.v!==1||!Number.isInteger(s.rev))return 'bad header';
  for(const k of ['evidence','notes','bookmarks','archive','music'])if(!Array.isArray(s[k]))return 'bad '+k;
  if(!isObj(s.drafts)||!isObj(s.lessons))return 'bad drafts/lessons';
  const ids=new Set();
  for(const e of s.evidence){if(!isObj(e)||typeof e.id!=='string'||!e.source||!e.attemptId||!e.objectiveId||!e.method||!isObj(e.outcome)||!Number.isFinite(e.at))return 'bad evidence';if(ids.has(e.id))return 'duplicate evidence';ids.add(e.id);}
  for(const d of Object.values(s.drafts))if(!isObj(d)||!Array.isArray(d.revisions)||!d.revisions.length)return 'bad draft';
  return null;}
function snapshots(st){return allKeys(st).filter(k=>k.indexOf(SNAP_PREFIX)===0);}
function takeSnapshot(st,ts,mb){const keys={},skipped={};let any=false;
  for(const spec of LEGACY){const raw=rd(st,spec.key);if(raw==null)continue;any=true;if(bytes(raw)>mb)skipped[spec.key]={reason:'oversized',bytes:bytes(raw)};else keys[spec.key]=raw;}
  return{any,key:SNAP_PREFIX+ts,body:JSON.stringify({v:1,takenAt:ts,keys,skipped})};}
/* A failed commit must leave no partial write: any snapshot this attempt created is removed again. */
function commit(st,newState,opt,wantSnapshot){const before=new Set(snapshots(st));const r=commitInner(st,newState,opt,wantSnapshot);
  if(!r.ok){for(const k of snapshots(st))if(!before.has(k)){try{st.removeItem(k);}catch(e){}}r.snapshotKey=null;}return r;}
function commitInner(st,newState,opt,wantSnapshot){
  const ts=opt.now||Date.now();let snapKey=null;
  const sigOpt={signatures:opt.signatures,lessonIds:opt.lessonIds,required:opt.required,requiredLabs:opt.requiredLabs,labLessons:opt.labLessons};
  try{
    if(wantSnapshot){const sn=takeSnapshot(st,ts,opt.maxBytes||MAX_BYTES);if(sn.any){const have=snapshots(st).some(k=>rd(st,k)===sn.body);
      if(!have){let k=sn.key;while(rd(st,k)!=null)k+='x';st.setItem(k,sn.body);if(rd(st,k)!==sn.body){try{st.removeItem(k);}catch(e){}return{ok:false,reason:'snapshot-readback-failed'};}snapKey=k;}}}
  }catch(e){return{ok:false,reason:isQuota(e)?'quota':'snapshot-error',error:String(e&&e.message||e)};}
  const prev=rd(st,CANON_KEY);
  newState.rev=(newState.rev||0)+1;newState.updatedAt=ts;newState.lessons=opt.lessonIds?derive(newState,sigOpt):{};
  const body=JSON.stringify(newState);
  try{
    st.setItem(STAGE_KEY,body);
    const back=rd(st,STAGE_KEY);let bad=back!==body?'staging readback mismatch':null;
    if(!bad){try{bad=validateCanonical(JSON.parse(back));}catch(e){bad='staging unparseable';}}
    if(bad){try{st.removeItem(STAGE_KEY);}catch(e){}return{ok:false,reason:'staging-invalid',error:bad,snapshotKey:snapKey};}
    if(rd(st,CANON_KEY)!==prev){try{st.removeItem(STAGE_KEY);}catch(e){}return{ok:false,reason:'conflict',snapshotKey:snapKey};}
    st.setItem(CANON_KEY,body);
    if(rd(st,CANON_KEY)!==body){try{if(prev==null)st.removeItem(CANON_KEY);else st.setItem(CANON_KEY,prev);st.removeItem(STAGE_KEY);}catch(e){}return{ok:false,reason:'promote-readback-failed',snapshotKey:snapKey};}
    try{st.removeItem(STAGE_KEY);}catch(e){}
    return{ok:true,rev:newState.rev,snapshotKey:snapKey};
  }catch(e){try{st.removeItem(STAGE_KEY);}catch(_){}
    const now=rd(st,CANON_KEY);if(now!==prev&&prev!=null){try{st.setItem(CANON_KEY,prev);}catch(_){}}
    return{ok:false,reason:isQuota(e)?'quota':'write-error',error:String(e&&e.message||e),snapshotKey:snapKey};}}
function isQuota(e){return !!e&&(e.name==='QuotaExceededError'||e.name==='NS_ERROR_DOM_QUOTA_REACHED'||e.code===22||e.code===1014||/quota/i.test(String(e.message||e.name||'')));}
function loadCanonical(st){const raw=rd(st,CANON_KEY);if(raw==null)return{state:null,raw:null};
  try{const s=JSON.parse(raw);const bad=validateCanonical(s);if(bad)return{state:null,raw,error:bad};return{state:s,raw};}catch(e){return{state:null,raw,error:'corrupt-json'};}}
/* Legacy keys whose stored text could not be read at all (bad JSON, wrong top-level shape, or over the size cap). Their bytes are never changed. */
const UNREADABLE=['corrupt-json','bad-shape','oversized'];
const UNREADABLE_REASONS=['corrupt-json','bad-shape','oversized-json'];
function previewMigration(st,opt){opt=opt||{};const v=validate(st,opt);const l=loadCanonical(st);
  const r=merge(l.state,v.items,opt);const corruptKeys=v.inventory.filter(k=>UNREADABLE.includes(k.parse)).map(k=>({key:k.key,parse:k.parse,bytes:k.bytes}));
  return{counts:r.counts,wouldChange:changed(r.counts),canonicalExisting:!!l.state,canonicalError:l.error||null,inventory:v.inventory,archivedReasons:summarise(r.state.archive),perKey:planByKey(v.items,v.inventory),corruptKeys};}
/* Archive-only items for unreadable legacy keys (raw text kept verbatim, reason set). Used when the learner starts fresh, so the raw copy is kept without importing anything. */
function corruptArchiveItems(st,opt){return validate(st,opt||{}).items.filter(it=>it.kind==='archive'&&UNREADABLE_REASONS.includes(it.data.reason));}
/* Read-only preview of the live draft stores that export folds into the envelope. */
function draftConflicts(state){return Object.values((state&&state.drafts)||{}).filter(d=>d.conflict).map(d=>({key:d.key,target:d.target,revisions:d.revisions.length,current:d.current}));}
/* Cross-tab refresh: calls cb whenever another tab changes canonical progress (storage event). Returns an unsubscribe function. */
function onCanonicalChange(win,st,cb){if(!win||typeof win.addEventListener!=='function'||typeof cb!=='function')return()=>{};
  const fn=e=>{if(!e||(e.key!==null&&e.key!==CANON_KEY))return;if(st&&e.storageArea&&e.storageArea!==st)return;const l=loadCanonical(st);cb({key:e.key,state:l.state,error:l.error||null});};
  win.addEventListener('storage',fn);return()=>{if(typeof win.removeEventListener==='function')win.removeEventListener('storage',fn);};}
function summarise(a){const o={};a.forEach(x=>o[x.reason]=(o[x.reason]||0)+1);return o;}
function runCommit(st,items,opt,wantSnapshot){
  for(let attempt=0;attempt<3;attempt++){
    const l=loadCanonical(st);
    if(l.error&&l.raw!=null)return{ok:false,reason:'canonical-corrupt',error:l.error,counts:null};
    const r=merge(l.state,items,opt);
    if(!changed(r.counts))return{ok:true,changed:false,counts:r.counts,rev:l.state?l.state.rev:0};
    const c=commit(st,r.state,opt,wantSnapshot);
    if(c.reason==='conflict')continue;
    return Object.assign({changed:c.ok,counts:r.counts},c);}
  return{ok:false,reason:'conflict',counts:null};}
function stageAndPromote(st,opt){opt=opt||{};
  const v=validate(st,opt);try{st.removeItem(STAGE_KEY);}catch(e){} /* discard interrupted staging */
  return runCommit(st,v.items,opt,true);}

/* ---------- envelope ---------- */
function exportEnvelope(st,opt){opt=opt||{};const l=loadCanonical(st);const s=l.state||empty();
  const drafts=clone(s.drafts);
  for(const it of liveDrafts(st)){const d=it.data;const t=drafts[d.key]||(drafts[d.key]={key:d.key,target:d.target,revisions:[]});
    if(!t.revisions.some(r=>r.hash===d.hash))t.revisions.push({rev:d.rev,at:d.at,hash:d.hash,origin:d.origin,signature:d.signature,content:d.content});}
  /* summary: caller-supplied required vs elective completion (kept separate, never blended) */
  const summary=isObj(opt.summary)?clone(opt.summary):null;
  const body={evidence:s.evidence,drafts,notes:s.notes,bookmarks:s.bookmarks,archive:s.archive,music:s.music.map(strip),summary};
  return JSON.stringify({format:FORMAT,version:ENV_VERSION,exportedAt:opt.now||Date.now(),checksum:hash(body),body});}
function importEnvelope(st,text,opt){opt=opt||{};
  if(typeof text!=='string')return{ok:false,reason:'not-text'};
  if(bytes(text)>(opt.maxBytes||MAX_BYTES))return{ok:false,reason:'oversized'};
  let j;try{j=JSON.parse(text);}catch(e){return{ok:false,reason:'corrupt-json'};}
  if(!isObj(j)||j.format!==FORMAT)return{ok:false,reason:'wrong-format'};
  if(j.version!==ENV_VERSION)return{ok:false,reason:'unsupported-version'};
  const b=j.body;if(!isObj(b))return{ok:false,reason:'bad-body'};
  for(const k of ['evidence','notes','bookmarks','archive','music'])if(!Array.isArray(b[k]))return{ok:false,reason:'bad-body'};
  if(!isObj(b.drafts))return{ok:false,reason:'bad-body'};
  if(j.checksum!==hash(b))return{ok:false,reason:'checksum-mismatch'};
  const items=[];
  for(const e of b.evidence){if(!isObj(e)||!e.source||!e.attemptId||!e.objectiveId||!e.method||!isObj(e.outcome)||!Number.isFinite(e.at)||typeof e.origin!=='string')return{ok:false,reason:'bad-evidence'};
    items.push({kind:'evidence',origin:e.origin,id:ev(e).id,data:Object.assign({},e,{id:ev(e).id})});}
  for(const d of Object.values(b.drafts)){if(!isObj(d)||!Array.isArray(d.revisions)||typeof d.key!=='string')return{ok:false,reason:'bad-draft'};
    for(const r of d.revisions){if(!isObj(r)||typeof r.hash!=='string'||r.hash!==hash(r.content))return{ok:false,reason:'bad-draft'};items.push(draft(d.key,d.target,r.origin||'envelope',r.content,r.rev,r.at,r.signature));}}
  for(const n of b.notes){if(!isObj(n)||typeof n.text!=='string'||typeof n.target!=='string'||n.text.length>MAX_ITEM)return{ok:false,reason:'bad-note'};items.push({kind:'note',origin:n.origin||'envelope',id:n.id||'N|env|'+hash(n),data:{target:n.target,text:n.text,origin:n.origin||'envelope'}});}
  for(const n of b.bookmarks){if(!isObj(n)||typeof n.target!=='string')return{ok:false,reason:'bad-bookmark'};items.push({kind:'bookmark',origin:n.origin||'envelope',id:n.id||'B|env|'+hash(n),data:{type:n.type,target:n.target,value:n.value,origin:n.origin||'envelope'}});}
  for(const a of b.archive){if(!isObj(a)||typeof a.reason!=='string')return{ok:false,reason:'bad-archive'};items.push({kind:'archive',origin:a.origin||'envelope',id:a.id||'A|env|'+hash(a),data:{origin:a.origin,key:a.key,path:a.path,reason:a.reason,payload:a.payload}});}
  for(const m of b.music){if(!isObj(m))return{ok:false,reason:'bad-music'};const s=strip(m);items.push({kind:'music',origin:'music',id:'M|'+hash(s),data:s});}
  return runCommit(st,items,opt,false);}
function rollback(st){try{st.removeItem(CANON_KEY);st.removeItem(STAGE_KEY);return true;}catch(e){return false;}}

/* ---------- bookmark lesson cursor (T-22, additive) ----------
   An existing bookmark may carry value.cursor = {stage, scroll, at}. Older bookmarks have no cursor and keep their shape.
   Readers sanitise: a malformed cursor is ignored (never rejected, never breaks validation or import). */
const CURSOR_STAGE=/^[a-z]{3,8}$/,CURSOR_SCROLL_MAX=10000000;
function sanitizeCursor(c){if(!isObj(c))return null;
  const stage=typeof c.stage==='string'&&CURSOR_STAGE.test(c.stage)?c.stage:null;
  const scroll=Number.isFinite(c.scroll)&&c.scroll>=0?Math.min(Math.round(c.scroll),CURSOR_SCROLL_MAX):null;
  if(stage==null&&scroll==null)return null;
  const o={at:Number.isFinite(c.at)&&c.at>0?c.at:0};if(stage!=null)o.stage=stage;if(scroll!=null)o.scroll=scroll;return o;}
/* The cursor of the (non-tab) bookmark for a lesson, or null. */
function bookmarkCursor(state,target){if(!state||!Array.isArray(state.bookmarks))return null;
  const b=state.bookmarks.find(q=>q&&q.type!=='tab'&&q.target===String(target));
  return b&&isObj(b.value)?sanitizeCursor(b.value.cursor):null;}

/* append new first-party evidence/notes (shell activity): no snapshot, idempotent by id, conflict-retrying */
function appendItems(st,items,opt){return runCommit(st,items,opt||{},false);}
function makeEvidence(o){return ev(Object.assign({origin:'academy',source:'academy-shell',at:Date.now()},o));}
function makeNote(target,text,at){at=at||Date.now();return{kind:'note',origin:'academy',id:'N|academy|'+target+'|'+hash(text)+'|'+at,data:{target:String(target),text:String(text),origin:'academy',at}};}
return{appendItems,makeEvidence,makeNote,sanitizeCursor,bookmarkCursor,CANON_KEY,STAGE_KEY,SNAP_PREFIX,EXAM_DRAFT_KEY,LAB_DRAFT_PREFIX,LEGACY_KEYS:LEGACY.map(s=>s.key),MAPPING,inventory,validate,previewMigration,corruptArchiveItems,receiptFault,stageAndPromote,derive,resolveResume,validateCanonical,loadCanonical,exportEnvelope,importEnvelope,rollback,hash,stable,stripMusic,liveDrafts,draftConflicts,onCanonicalChange};
});
