'use strict';
/* Portability: Progress & portability page + Notes & bookmarks page (UMD). Needs AcademyState (canonical.js).
   mountProgress(el,{course,lessons,opts,storage}) / mountNotes(el,{...}). Routes (wired by shell): #/progress, #/notes.
   All user/imported text is rendered with textContent. Never writes legacy keys. Never exports audio bytes. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(root.AcademyState||require('../state/canonical.js'));else root.Portability=factory(root.AcademyState);})(typeof self!=='undefined'?self:this,function(AS){
const MAX_BYTES=2*1024*1024;
const REASONS={'not-text':'The file could not be read as text.','oversized':'This file is larger than 2 MB, which is too large for a progress export. Nothing was imported.','corrupt-json':'This file is not valid JSON, so it is not a Producer Academy export. Nothing was imported.','wrong-format':'This file is not a Producer Academy progress export (wrong format marker). Nothing was imported.','unsupported-version':'This export was made by a different, unsupported version of the Academy. Nothing was imported.','bad-body':'The export is missing required sections. Nothing was imported.','checksum-mismatch':'The checksum does not match: the file was edited or damaged. Nothing was imported.','bad-evidence':'An evidence record in this file is malformed. Nothing was imported.','bad-draft':'A saved draft in this file is malformed. Nothing was imported.','bad-note':'A note in this file is malformed or too long. Nothing was imported.','bad-bookmark':'A bookmark in this file is malformed. Nothing was imported.','bad-archive':'An archive entry in this file is malformed. Nothing was imported.','bad-music':'A music record in this file is malformed. Nothing was imported.','canonical-corrupt':'Your current saved progress could not be read, so an import was not attempted. Nothing was changed.','quota':'This browser has no room left to store the import. Nothing was changed.','conflict':'Your progress changed in another tab while importing. Try again.','empty':'The file is empty. Nothing was imported.'};
const msg=(r,x)=>(REASONS[r]||('Import failed ('+r+').'))+(r==='unsupported-version'&&x?' (file version '+x+')':'');
const REASON_TEXT={'unresolved-target':'This bookmark points at something that is not in the current course.','unknown-lesson-id':'This entry refers to a lesson ID that is not in the current course.','unknown-lab-id':'This lab ID is not in the current course.','malformed-entry':'This entry had an unexpected shape.','malformed-history-entry':'A history entry had an unexpected shape.','malformed-receipt':'A lab receipt had an unexpected shape.','oversized-note':'This note was too long to import as a note.','oversized-entry':'This entry was too large.','oversized-receipt':'This receipt was too large.','oversized-draft':'This draft was too large.','oversized-json':'A stored record was larger than the import limit.','corrupt-json':'A stored record was not valid JSON.','bad-shape':'A stored record had an unexpected shape.','unsupported-schema-or-shape':'An old reader record used an unsupported version.','unsupported-schema':'An old record used an unsupported version.','unknown-project-id':'This project slot does not exist.','malformed-note':'A note had an unexpected shape.'};
function MemStorage(init){const d=new Map(Object.entries(init||{}));return{get length(){return d.size;},key:i=>[...d.keys()][i]??null,getItem:k=>d.has(k)?d.get(k):null,setItem:(k,v)=>{d.set(k,String(v));},removeItem:k=>{d.delete(k);}};}
const isObj=v=>v&&typeof v==='object'&&!Array.isArray(v);
function h(tag,attrs,kids){const e=document.createElement(tag);if(attrs)for(const k of Object.keys(attrs)){const v=attrs[k];if(v==null||v===false)continue;if(k==='text')e.textContent=v;else if(k.slice(0,2)==='on')e[k]=v;else e.setAttribute(k,v===true?'':v);}
  (kids||[]).forEach(c=>{if(c!=null)e.appendChild(typeof c==='string'?document.createTextNode(c):c);});return e;}
function ctxOf(o){o=o||{};const st=o.storage||(typeof localStorage!=='undefined'?localStorage:null);const op=typeof o.opts==='function'?o.opts():(o.opts||{});const C=o.course||{stages:[],lessons:{},semesters:[]};
  const ids=op.lessonIds||Object.keys(C.lessons||{});return{st,op:Object.assign({},op,{lessonIds:ids}),C,lessons:o.lessons,now:o.now,ids};}
function titleOf(x,id){const l=x.C.lessons&&x.C.lessons[id];if(l&&l.title)return l.title;const L=x.lessons;if(Array.isArray(L)){const f=L.find(q=>String(q.id)===String(id));if(f&&f.title)return f.title;}else if(isObj(L)&&L[id]&&L[id].title)return L[id].title;return null;}
function load(x){const r=AS.loadCanonical(x.st);return{state:r.state,error:r.error||null};}
const emptyState=()=>({evidence:[],drafts:{},notes:[],bookmarks:[],archive:[],music:[],lessons:{}});

/* ---------- derived progress ---------- */
function progress(x,s){s=s||emptyState();
  const der=AS.derive(s,{lessonIds:x.ids,required:x.op.required,requiredLabs:x.op.requiredLabs,labLessons:x.op.labLessons,signatures:x.op.signatures});
  const noteOk=id=>s.notes.some(n=>n.target===id&&String(n.text||'').trim().length>=(x.op.noteMin==null?20:x.op.noteMin));
  const need=x.op.requireNote!==false&&x.op.required!=null;
  const passed=id=>der[id]&&der[id].status==='mastered'&&(!need||noteOk(id));
  const studied=id=>der[id]&&der[id].status!=='notStarted';
  const stages=(x.C.stages||[]).map(st=>{const L=(st.legacyIds||[]).filter(i=>x.ids.indexOf(i)>=0);const p=L.filter(passed).length,sd=L.filter(studied).length,rc=L.filter(i=>der[i]&&der[i].recheck).length;
    return{id:st.id,title:st.title,required:!!st.required,total:L.length,passed:p,studied:sd,recheck:rc,status:L.length&&p===L.length?'passed':sd?'in progress':'not started'};});
  const sum=req=>{const S=stages.filter(q=>q.required===req);const t=S.reduce((a,q)=>a+q.total,0),p=S.reduce((a,q)=>a+q.passed,0);return{total:t,passed:p,pct:t?Math.round(p/t*100):0};};
  const methods={};s.evidence.forEach(e=>methods[e.method]=(methods[e.method]||0)+1);
  const attempts=new Set(s.evidence.map(e=>e.origin+'|'+e.attemptId)).size;
  return{required:sum(true),elective:sum(false),stages,counts:{evidence:s.evidence.length,attempts,drafts:Object.keys(s.drafts).length,notes:s.notes.length,bookmarks:s.bookmarks.length,archive:s.archive.length,methods}};}

/* Another tab's write must not wipe what the learner is typing here: skip the redraw while a field in this panel has focus. */
function typingIn(el){const a=typeof document!=='undefined'&&document.activeElement;return !!(a&&el&&el.contains&&el.contains(a)&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));}
/* ---------- import preview (never writes the real storage) ---------- */
/* Save-path messages (notes, bookmarks). A failed save never leaves a partial write behind. */
const SAVE_REASONS={quota:'This browser has no room left to save. Nothing was changed.',conflict:'Your progress changed in another tab. Try again.','canonical-corrupt':'Your saved progress could not be read, so nothing was saved.','staging-invalid':'The save could not be verified, so nothing was saved.','promote-readback-failed':'The save could not be confirmed, so nothing was saved.','write-error':'The browser refused the save. Nothing was changed.'};
const saveMsg=r=>SAVE_REASONS[r]||('Could not save ('+r+').');
/* Draft conflicts after an import: both versions are kept in the canonical record (never overwritten). */
function conflictsIn(state){return AS.draftConflicts?AS.draftConflicts(state).length:0;}
function previewImport(x,text){
  if(typeof text!=='string')return{ok:false,reason:'not-text',message:msg('not-text')};
  if(!text.trim())return{ok:false,reason:'empty',message:msg('empty')};
  let ver;try{const j=JSON.parse(text);if(isObj(j))ver=j.version;}catch(e){}
  const raw=AS.loadCanonical?x.st.getItem(AS.CANON_KEY):null;const mem=MemStorage(raw!=null?{[AS.CANON_KEY]:raw}:{});
  const r=AS.importEnvelope(mem,text,Object.assign({},x.op,{maxBytes:x.op.maxBytes||MAX_BYTES,now:x.now}));
  if(!r.ok)return{ok:false,reason:r.reason,message:msg(r.reason,ver)};
  const after=AS.loadCanonical(mem).state;
  return{ok:true,counts:r.counts,wouldChange:!!r.changed,draftConflicts:conflictsIn(after)};}
function applyImport(x,text){const r=AS.importEnvelope(x.st,text,Object.assign({},x.op,{maxBytes:x.op.maxBytes||MAX_BYTES,now:x.now}));
  if(!r.ok)return Object.assign({},r,{message:msg(r.reason)});
  r.draftConflicts=conflictsIn(AS.loadCanonical(x.st).state);return r;}

/* ---------- music library: IndexedDB metadata only (never audio bytes) ---------- */
const MUSIC_DB='producer-academy-music',MUSIC_STORE='tracks';
function musicUnavailable(reason){const text={'indexeddb-missing':'This browser does not provide IndexedDB, so the music library cannot be listed here.','open-failed':'The music library could not be opened.','read-failed':'The music library could not be read.','timeout':'The music library did not respond in time.'};
  return{available:false,present:false,reason,tracks:[],totalBytes:0,message:(text[reason]||'The music library is unavailable.')+' Audio files are never included in exports.'};}
/* Read-only: never creates or upgrades the database. Resolves, never rejects. */
function readMusicMetadata(idb,opts){opts=opts||{};return new Promise(resolve=>{
  if(!idb||typeof idb.open!=='function')return resolve(musicUnavailable('indexeddb-missing'));
  let done=false;const fin=r=>{if(!done){done=true;clearTimeout(timer);resolve(r);}};
  const timer=setTimeout(()=>fin(musicUnavailable('timeout')),opts.timeoutMs||4000);
  const exists=typeof idb.databases==='function'?Promise.resolve().then(()=>idb.databases()).then(l=>l.some(d=>d&&d.name===MUSIC_DB),()=>true):Promise.resolve(true);
  exists.then(has=>{
    if(!has)return fin({available:true,present:false,reason:null,tracks:[],totalBytes:0,message:'No music library is stored in this browser.'});
    let req;try{req=idb.open(MUSIC_DB);}catch(e){return fin(musicUnavailable('open-failed'));}
    req.onupgradeneeded=()=>{try{req.transaction.abort();}catch(e){}};
    req.onerror=()=>fin(musicUnavailable('open-failed'));
    req.onsuccess=()=>{const db=req.result;
      try{if(!db.objectStoreNames.contains(MUSIC_STORE)){db.close();return fin({available:true,present:true,reason:null,tracks:[],totalBytes:0,message:'The music library is empty.'});}
        const tx=db.transaction(MUSIC_STORE,'readonly');const rows=[];const cur=tx.objectStore(MUSIC_STORE).openCursor();
        cur.onsuccess=()=>{const c=cur.result;if(c){rows.push(AS.stripMusic(c.value));c.continue();}};
        tx.oncomplete=()=>{db.close();const tracks=rows;fin({available:true,present:true,reason:null,tracks,totalBytes:tracks.reduce((a,t)=>a+(Number(t.bytes)||0),0),message:tracks.length?'Music library: '+tracks.length+' tracks.':'The music library is empty.'});};
        tx.onerror=tx.onabort=()=>{try{db.close();}catch(e){}fin(musicUnavailable('read-failed'));};
      }catch(e){try{db.close();}catch(_){}fin(musicUnavailable('read-failed'));}};
  });});}
/* Separate metadata-only export. The envelope itself never carries audio, and this file states that it does not. */
function exportMusicMetadata(tracks,now){const list=(Array.isArray(tracks)?tracks:[]).map(t=>AS.stripMusic(t));
  const body={tracks:list};return JSON.stringify({format:'producer-academy-music-metadata',version:1,exportedAt:now||Date.now(),audio:'excluded',checksum:AS.hash(body),body});}
function readFileText(f){if(f.text)return f.text();return new Promise((res,rej)=>{const fr=new FileReader();fr.onload=()=>res(String(fr.result));fr.onerror=()=>rej(fr.error);fr.readAsText(f);});}
function snapshotsOf(x){const keys=[];try{for(let i=0;i<x.st.length;i++){const k=x.st.key(i);if(k&&k.indexOf(AS.SNAP_PREFIX)===0)keys.push(k);}}catch(e){}
  return keys.sort().map(k=>{let t=null,n=0,skipped=0;try{const j=JSON.parse(x.st.getItem(k));t=j.takenAt;n=Object.keys(j.keys||{}).length;skipped=Object.keys(j.skipped||{}).length;}catch(e){}return{key:k,takenAt:t,keys:n,skipped};});}

/* ---------- bookmarks (own writer: canonical.js exports no delete/edit) ---------- */
function makeBookmark(target,label,at){target=String(target);at=at||Date.now();
  return{kind:'bookmark',origin:'academy',id:'B|academy|'+target,data:{type:'bookmark',target,value:{label:String(label||'').slice(0,500),at},origin:'academy'}};}
function mutateBookmarks(x,fn){
  for(let a=0;a<3;a++){const prev=x.st.getItem(AS.CANON_KEY);const l=AS.loadCanonical(x.st);if(l.error&&prev!=null)return{ok:false,reason:'canonical-corrupt'};
    const s=l.state?JSON.parse(JSON.stringify(l.state)):Object.assign({v:1,kind:'academy-canonical',rev:0,updatedAt:0},emptyState());
    fn(s);s.rev=(s.rev||0)+1;s.updatedAt=x.now||Date.now();
    const body=JSON.stringify(s);
    try{x.st.setItem(AS.STAGE_KEY,body);if(x.st.getItem(AS.STAGE_KEY)!==body||AS.validateCanonical(JSON.parse(body))){x.st.removeItem(AS.STAGE_KEY);return{ok:false,reason:'staging-invalid'};}
      if(x.st.getItem(AS.CANON_KEY)!==prev){x.st.removeItem(AS.STAGE_KEY);continue;}
      x.st.setItem(AS.CANON_KEY,body);if(x.st.getItem(AS.CANON_KEY)!==body){if(prev==null)x.st.removeItem(AS.CANON_KEY);else x.st.setItem(AS.CANON_KEY,prev);x.st.removeItem(AS.STAGE_KEY);return{ok:false,reason:'promote-readback-failed'};}
      x.st.removeItem(AS.STAGE_KEY);return{ok:true,rev:s.rev};
    }catch(e){try{x.st.removeItem(AS.STAGE_KEY);if(prev!=null&&x.st.getItem(AS.CANON_KEY)!==prev)x.st.setItem(AS.CANON_KEY,prev);}catch(_){}return{ok:false,reason:/quota/i.test(String(e&&(e.name||e.message)))?'quota':'write-error'};}}
  return{ok:false,reason:'conflict'};}
function addBookmark(x,target,label){const it=makeBookmark(target,label,x.now);const l=AS.loadCanonical(x.st);
  if(l.state&&l.state.bookmarks.some(b=>b.id===it.id))return updateBookmark(x,it.id,label);
  return AS.appendItems(x.st,[it],x.op);}
function updateBookmark(x,id,label){let found=false;const r=mutateBookmarks(x,s=>{const b=s.bookmarks.find(q=>q.id===id);if(b){found=true;b.value=Object.assign({},isObj(b.value)?b.value:{},{label:String(label||'').slice(0,500),at:x.now||Date.now()});}});return found||!r.ok?r:{ok:false,reason:'not-found'};}
function deleteBookmark(x,id){return mutateBookmarks(x,s=>{s.bookmarks=s.bookmarks.filter(q=>q.id!==id);});}
function bmLabel(b){const v=b.value;if(isObj(v)&&typeof v.label==='string'&&v.label)return v.label;return '';}

/* ---------- bookmark lesson cursor (T-22): value.cursor on an EXISTING bookmark only; never creates a bookmark ---------- */
function setBookmarkCursor(x,target,cursor){
  const c=AS.sanitizeCursor(Object.assign({},cursor,{at:x.now||Date.now()}));if(!c)return{ok:false,reason:'malformed-cursor'};
  const l=AS.loadCanonical(x.st);if(!l.state)return{ok:true,changed:false,reason:'no-bookmark'};
  const b=l.state.bookmarks.find(q=>q&&q.type!=='tab'&&q.target===String(target));if(!b)return{ok:true,changed:false,reason:'no-bookmark'};
  const prev=AS.sanitizeCursor(isObj(b.value)?b.value.cursor:null);
  if(prev&&prev.stage===c.stage&&prev.scroll===c.scroll)return{ok:true,changed:false,reason:'same'};
  const r=mutateBookmarks(x,s=>{const q=s.bookmarks.find(z=>z&&z.id===b.id&&z.type!=='tab');if(q)q.value=Object.assign({},isObj(q.value)?q.value:{},{cursor:c});});
  return Object.assign({},r,{changed:!!r.ok});}
/* Lesson-view adapter: {get(lessonId), set(lessonId, cursor)} over one storage (localStorage in the shell). */
function lessonCursor(st){return{
  get:id=>{try{return AS.bookmarkCursor(AS.loadCanonical(st).state,id);}catch(e){return null;}},
  set:(id,cursor)=>{try{return setBookmarkCursor({st,now:Date.now()},id,cursor);}catch(e){return{ok:false,reason:'write-error'};}}};}

/* ---------- Progress page ---------- */
function dl(name,text,mime){const url=URL.createObjectURL(new Blob([text],{type:mime||'application/json'}));const a=h('a',{href:url,download:name});document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function winOf(o){return (o&&o.win)||(typeof window!=='undefined'?window:null);}
function idbOf(o){if(o&&o.idb)return o.idb;const w=winOf(o);return (w&&w.indexedDB)||(typeof indexedDB!=='undefined'?indexedDB:undefined);}
function musicText(info){if(!info)return 'Checking the music library (metadata only)...';if(!info.available)return info.message;return info.message+(info.tracks.length?' About '+Math.round(info.totalBytes/1024)+' KB in total. Only names, sizes and dates are listed; audio is never exported.':'');}
function mountProgress(el,o){const x=ctxOf(o);let pending=null;let musicInfo=null;
  function render(){const {state,error}=load(x);const P=progress(x,state);el.textContent='';
    const root=h('section',{class:'portability','aria-labelledby':'pt-h'});
    root.appendChild(h('h1',{id:'pt-h',text:'Progress and portability'}));
    if(error)root.appendChild(h('div',{class:'callout',role:'alert',text:'Your saved progress could not be read ('+error+'). Export is disabled; legacy keys are untouched.'}));
    const bar=(label,s)=>h('div',{class:'card','data-k':label.toLowerCase().replace(/\W+/g,'-')},[h('b',{text:label+': '+s.pct+'%'}),h('div',{class:'bar','aria-hidden':'true'},[h('i',{style:'width:'+s.pct+'%'})]),h('div',{class:'obj',text:s.passed+' of '+s.total+' lessons passed'})]);
    root.appendChild(h('div',{class:'summary'},[bar('Required course',P.required),bar('Optional electives',P.elective)]));
    root.appendChild(h('p',{class:'obj',text:'Studied means you have started a lesson; passed means all of its required evidence is current. Electives are optional and never counted in the required percentage.'}));
    root.appendChild(h('h2',{text:'Stages'}));
    const tb=h('table',{class:'stages-tbl'},[h('thead',null,[h('tr',null,['Stage','Type','Status','Passed','Studied','Re-check'].map(t=>h('th',{scope:'col',text:t})))]),h('tbody',null,P.stages.map(s=>h('tr',{'data-stage':s.id},[h('th',{scope:'row',text:s.title}),h('td',{text:s.required?'Required':'Optional'}),h('td',{text:s.status}),h('td',{text:s.passed+'/'+s.total}),h('td',{text:s.studied+'/'+s.total}),h('td',{text:String(s.recheck)})])))]);
    root.appendChild(h('div',{style:'overflow-x:auto'},[tb]));
    const c=P.counts;
    root.appendChild(h('h2',{text:'Retained evidence'}));
    root.appendChild(h('p',{class:'retained',text:c.evidence+' evidence records from '+c.attempts+' attempts ('+(Object.keys(c.methods).map(m=>m+' '+c.methods[m]).join(', ')||'none yet')+'); '+c.drafts+' drafts; '+c.notes+' notes; '+c.bookmarks+' bookmarks; '+c.archive+' archived entries.'}));
    const conflicts=AS.draftConflicts(state).length;
    if(conflicts)root.appendChild(h('p',{class:'obj',id:'pt-conflicts',role:'status',text:conflicts+' saved draft(s) have conflicting versions. Both versions are kept; nothing was overwritten.'}));
    root.appendChild(h('h2',{text:'Music library'}));
    const mb=h('div',{id:'pt-music',class:'card','aria-live':'polite'});mb.appendChild(h('p',{class:'obj',text:musicText(musicInfo)}));
    if(musicInfo&&musicInfo.tracks&&musicInfo.tracks.length)mb.appendChild(h('button',{class:'ghost',id:'pt-music-export',type:'button',text:'Export music list (metadata only)',onclick:()=>{const d=new Date(x.now||Date.now()).toISOString().slice(0,10);dl('producer-academy-music-metadata-'+d+'.json',exportMusicMetadata(musicInfo.tracks,x.now));status.textContent='Exported metadata for '+musicInfo.tracks.length+' tracks. No audio was included.';}}));
    root.appendChild(mb);
    root.appendChild(h('h2',{text:'Export and import'}));
    const status=h('p',{id:'pt-status',role:'status','aria-live':'polite'});
    const exp=h('button',{class:'primary',id:'pt-export',type:'button',disabled:!!error,text:'Export progress',onclick:()=>{try{const t=AS.exportEnvelope(x.st,{now:x.now,summary:{required:P.required,elective:P.elective}});const d=new Date(x.now||Date.now()).toISOString().slice(0,10);dl('producer-academy-progress-'+d+'.json',t);status.textContent='Exported '+c.evidence+' evidence records, '+c.notes+' notes, '+Object.keys(JSON.parse(t).body.drafts).length+' drafts. Required '+P.required.pct+'%, electives '+P.elective.pct+'% (kept separate). Audio files are never included.';}catch(e){status.textContent='Export failed: '+e.message;}}});
    const fin=h('input',{type:'file',id:'pt-file',accept:'application/json,.json','aria-label':'Choose a progress export to import'});
    const prev=h('div',{id:'pt-preview',class:'card',hidden:true,'aria-live':'polite'});
    fin.onchange=()=>{const f=fin.files&&fin.files[0];pending=null;prev.hidden=false;prev.textContent='';
      if(!f){prev.hidden=true;return;}
      if(f.size>(x.op.maxBytes||MAX_BYTES)){prev.appendChild(h('div',{class:'fb bad',role:'alert',text:msg('oversized')}));return;}
      readFileText(f).then(t=>{const p=previewImport(x,t);prev.textContent='';
        if(!p.ok){prev.appendChild(h('div',{class:'fb bad',role:'alert',text:p.message}));return;}
        const k=p.counts;prev.appendChild(h('p',{class:'pv-counts',text:'Preview (nothing saved yet): '+k.imported+' imported, '+k.duplicate+' duplicate, '+k.recheck+' to re-check, '+k.unresolved+' unresolved.'+(p.draftConflicts?' '+p.draftConflicts+' draft(s) with conflicting versions: both kept.':'')}));
        prev.appendChild(h('p',{class:'obj',text:p.wouldChange?'Duplicates are skipped. Re-check items keep their history but must be re-done before they count. Unresolved items are archived with an explanation.':'Everything in this file is already in your progress; importing would change nothing.'}));
        if(p.wouldChange){pending=t;prev.appendChild(h('button',{class:'primary',id:'pt-confirm',type:'button',text:'Confirm import',onclick:()=>{const r=applyImport(x,pending);pending=null;if(!r.ok){prev.textContent='';prev.appendChild(h('div',{class:'fb bad',role:'alert',text:r.message}));return;}render();const s2=document.getElementById('pt-status');if(s2)s2.textContent='Imported '+r.counts.imported+', skipped '+r.counts.duplicate+' duplicates, '+r.counts.recheck+' to re-check, '+r.counts.unresolved+' archived'+(r.draftConflicts?', '+r.draftConflicts+' draft conflict(s) kept in full':'')+'.';}}));}
        prev.appendChild(h('button',{class:'ghost',id:'pt-cancel',type:'button',text:'Cancel',onclick:()=>{pending=null;fin.value='';prev.hidden=true;prev.textContent='';}}));
      },e=>{prev.appendChild(h('div',{class:'fb bad',role:'alert',text:'Could not read the file: '+(e&&e.message||e)}));});};
    root.appendChild(h('div',null,[exp,' ',h('label',{for:'pt-file',text:'Import progress file'}),fin]));
    root.appendChild(prev);root.appendChild(status);
    root.appendChild(h('h2',{text:'Rollback'}));
    const rbStatus=h('p',{id:'pt-rb-status',role:'status'});
    const rb=h('button',{class:'ghost',id:'pt-rollback',type:'button',text:'Rollback canonical (keeps legacy keys)',onclick:()=>{
      if(rb.dataset.armed!=='1'){rb.dataset.armed='1';rb.textContent='Click again to confirm: remove canonical progress';return;}
      const ok=AS.rollback(x.st);render();const s2=document.getElementById('pt-rb-status');if(s2)s2.textContent=ok?'Canonical progress removed. Your earlier (legacy) data and snapshots were not touched.':'Rollback failed; nothing was changed.';}});
    root.appendChild(h('p',{class:'obj',text:'Removes only the new canonical record. Earlier-version keys stay byte-for-byte as they were.'}));
    root.appendChild(h('div',null,[rb]));root.appendChild(rbStatus);
    const sn=snapshotsOf(x);root.appendChild(h('h2',{text:'Snapshots'}));
    root.appendChild(sn.length?h('ul',{id:'pt-snaps'},sn.map(s=>h('li',{text:(s.takenAt?new Date(s.takenAt).toISOString():s.key)+' · '+s.keys+' legacy keys'+(s.skipped?' · '+s.skipped+' too large to copy':'')}))):h('p',{id:'pt-snaps',class:'obj',text:'No snapshots yet. One is taken automatically before an earlier-version import.'}));
    el.appendChild(root);}
  let gone=false;
  /* another tab wrote progress: re-render from storage (the write path already re-reads before it writes) */
  const unsub=AS.onCanonicalChange(winOf(o),x.st,()=>{if(!gone&&!typingIn(el))render();});
  render();
  readMusicMetadata(idbOf(o)).then(i=>{musicInfo=i;if(!gone)render();});
  return{refresh:render,destroy:()=>{gone=true;unsub();el.textContent='';}};}

/* ---------- Notes & bookmarks page ---------- */
function mountNotes(el,o){const x=ctxOf(o);let filter='';const known=new Set(x.ids.map(String));
  function render(){const {state,error}=load(x);const s=state||emptyState();el.textContent='';
    const q=filter.trim().toLowerCase();const match=(...a)=>!q||a.some(t=>String(t||'').toLowerCase().indexOf(q)>=0);
    const root=h('section',{class:'portability','aria-labelledby':'nt-h'});root.appendChild(h('h1',{id:'nt-h',text:'Notes and bookmarks'}));
    if(error)root.appendChild(h('div',{class:'callout',role:'alert',text:'Saved progress could not be read ('+error+').'}));
    const search=h('input',{type:'search',id:'nt-filter',value:filter,placeholder:'Filter notes and bookmarks','aria-label':'Filter notes and bookmarks'});search.value=filter;
    search.oninput=()=>{filter=search.value;const pos=search.selectionStart;render();const n=document.getElementById('nt-filter');if(n){n.focus();try{n.setSelectionRange(pos,pos);}catch(e){}}};
    root.appendChild(search);
    const live=h('p',{id:'nt-status',role:'status','aria-live':'polite'});
    const say=(r,ok)=>{const m=r.ok===false?saveMsg(r.reason):ok;render();const n=document.getElementById('nt-status');if(n)n.textContent=m;};
    const link=(id,txt)=>h('a',{href:'#/lesson/'+id,text:txt||((titleOf(x,id)||'Lesson '+id))});
    /* notes */
    root.appendChild(h('h2',{text:'Notes'}));
    const notes=s.notes.filter(n=>known.has(String(n.target))&&match(n.text,titleOf(x,n.target),n.target));
    root.appendChild(notes.length?h('ul',{class:'res',id:'nt-notes'},notes.map(n=>h('li',{'data-target':n.target},[link(n.target),' ',h('span',{class:'pill',text:'lesson '+n.target}),h('div',{class:'note-text',style:'white-space:pre-wrap',text:String(n.text).length>2000?String(n.text).slice(0,2000)+'…':String(n.text)})]))):h('p',{id:'nt-notes',class:'obj',text:q?'No notes match.':'No notes yet. Notes you write in a lesson appear here.'}));
    /* bookmarks */
    root.appendChild(h('h2',{text:'Bookmarks'}));
    const sel=h('select',{id:'nt-lesson','aria-label':'Lesson to bookmark'},x.ids.map(i=>h('option',{value:i,text:i+' '+(titleOf(x,i)||'')})));
    const lab=h('input',{type:'text',id:'nt-label','aria-label':'Bookmark label',maxlength:'500',placeholder:'Label (optional)'});
    root.appendChild(h('div',{class:'card'},[sel,' ',lab,' ',h('button',{class:'primary',id:'nt-add',type:'button',text:'Add bookmark',onclick:()=>say(addBookmark(x,sel.value,lab.value),'Bookmark saved for lesson '+sel.value+'.')})]));
    const bms=s.bookmarks.filter(b=>b.type!=='tab');const good=bms.filter(b=>known.has(String(b.target).split(/[#:/]/)[0]));const bad=bms.filter(b=>!known.has(String(b.target).split(/[#:/]/)[0]));
    const shown=good.filter(b=>match(bmLabel(b),b.target,titleOf(x,String(b.target).split(/[#:/]/)[0])));
    root.appendChild(shown.length?h('ul',{class:'res',id:'nt-bms'},shown.map(b=>{const lid=String(b.target).split(/[#:/]/)[0];const row=h('li',{'data-id':b.id,'data-target':b.target});
      const view=()=>{row.textContent='';row.appendChild(link(lid));row.appendChild(h('span',{class:'pill',text:b.target}));row.appendChild(h('span',{class:'bm-label',text:' '+(bmLabel(b)||'(no label)')}));
        row.appendChild(h('button',{class:'ghost','data-act':'edit',type:'button',text:'Edit',onclick:()=>{row.textContent='';const inp=h('input',{type:'text',maxlength:'500','aria-label':'Edit bookmark label'});inp.value=bmLabel(b);row.appendChild(inp);row.appendChild(h('button',{class:'primary','data-act':'save',type:'button',text:'Save',onclick:()=>say(updateBookmark(x,b.id,inp.value),'Bookmark updated.')}));row.appendChild(h('button',{class:'ghost',type:'button',text:'Cancel',onclick:view}));inp.focus();}}));
        row.appendChild(h('button',{class:'ghost','data-act':'delete',type:'button',text:'Delete',onclick:()=>say(deleteBookmark(x,b.id),'Bookmark deleted.')}));};
      view();return row;})):h('p',{id:'nt-bms',class:'obj',text:q?'No bookmarks match.':'No bookmarks yet.'}));
    /* unresolved */
    const unNotes=s.notes.filter(n=>!known.has(String(n.target)));
    const unArch=s.archive.filter(a=>a.reason==='unresolved-target'||a.reason==='unknown-lesson-id'||a.reason==='unknown-project-id');
    const items=[].concat(bad.map(b=>({what:'Bookmark',where:String(b.target),text:bmLabel(b)||JSON.stringify(b.value),why:REASON_TEXT['unresolved-target']})),
      unNotes.map(n=>({what:'Note',where:String(n.target),text:String(n.text),why:n.target.indexOf('project:')===0?'This note belongs to a project slot, not a lesson, so it has no lesson link.':REASON_TEXT['unknown-lesson-id']})),
      unArch.map(a=>({what:'Archived',where:(a.origin||'')+' '+(a.path||''),text:typeof a.payload==='string'?a.payload.slice(0,300):'',why:REASON_TEXT[a.reason]||('Archived: '+a.reason)}))).filter(i=>match(i.text,i.where));
    root.appendChild(h('h2',{text:'Unresolved and archived targets'}));
    root.appendChild(h('p',{class:'obj',text:'These items point at lessons or targets that are not in the current course. They are kept safely and never deleted automatically, but they cannot be linked.'}));
    root.appendChild(items.length?h('ul',{class:'res',id:'nt-unresolved'},items.map(i=>h('li',null,[h('span',{class:'pill',text:i.what}),' ',h('b',{text:i.where}),h('div',{class:'obj',text:i.why}),i.text?h('div',{style:'white-space:pre-wrap',text:i.text.length>300?i.text.slice(0,300)+'…':i.text}):null]))):h('p',{id:'nt-unresolved',class:'obj',text:'None.'}));
    root.appendChild(live);el.appendChild(root);}
  const unsub=AS.onCanonicalChange(winOf(o),x.st,()=>{if(!gone&&!typingIn(el))render();});let gone=false;
  render();return{refresh:render,destroy:()=>{gone=true;unsub();el.textContent='';}};}

return{mountProgress,mountNotes,progress,previewImport,applyImport,snapshotsOf,makeBookmark,addBookmark,updateBookmark,deleteBookmark,setBookmarkCursor,lessonCursor,MemStorage,ctxOf,readMusicMetadata,exportMusicMetadata,saveMsg,REASONS};
});
