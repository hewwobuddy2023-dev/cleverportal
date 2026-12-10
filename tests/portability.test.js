#!/usr/bin/env node
'use strict';
// Portability tests (node, fake Storage): `node tests/portability.test.js`
const path=require('path'),assert=require('assert');
const AS=require(path.join(__dirname,'..','app','state','canonical.js'));
const PT=require(path.join(__dirname,'..','app','academy','portability.js'));
let pass=0,fail=0;
function t(name,fn){try{fn();pass++;console.log('  ok  '+name);}catch(e){fail++;console.log('FAIL  '+name+'\n      '+(e.stack||e.message).split('\n').slice(0,3).join('\n      '));}}
class FakeStorage{constructor(o){this.d=new Map();this.writes=[];Object.entries(o||{}).forEach(([k,v])=>this.d.set(k,v));}
 get length(){return this.d.size;}key(i){return [...this.d.keys()][i]??null;}getItem(k){return this.d.has(k)?this.d.get(k):null;}
 setItem(k,v){this.writes.push(k);this.d.set(k,String(v));}removeItem(k){this.d.delete(k);}}
const J=JSON.stringify,IDS=['01','02','03','L-nav'];
const OP={lessonIds:IDS,now:1000,labLessons:{nav:'L-nav'},labIds:['nav'],required:{'01':['quiz','practice'],'02':['quiz'],'03':['quiz'],'L-nav':['quiz']}};
const COURSE={stages:[{id:'s1',title:'Core',required:true,legacyIds:['01','02']},{id:'s2',title:'Extra',required:false,legacyIds:['03','L-nav']}],lessons:{'01':{title:'One'},'02':{title:'Two'},'03':{title:'Three'},'L-nav':{title:'Nav'}}};
const X=st=>PT.ctxOf({storage:st,course:COURSE,opts:OP,now:1000});
const reader4={schema:3,release:4,name:'A',last:'01',updated:500,lessons:{'01':{best:2,practice:true,note:'my note about pitch that is long',history:[{at:100,results:[true,true,true]}]},'99':{best:1,history:[{at:3,results:[true]}]}},projects:{},labs:{},exams:{}};
const legacy=()=>new FakeStorage({'producer-academy-v4':J(reader4),'producer-academy-reader-bookmarks-v1':J({'01#s2':{t:1},'zz':{t:2}}),'producer-academy-other':'x'});
const legBytes=st=>J(AS.LEGACY_KEYS.map(k=>st.d.get(k)||null));
function seeded(){const st=legacy();assert(AS.stageAndPromote(st,OP).ok);return st;}
const derived=st=>{const s=AS.loadCanonical(st).state;return J(AS.derive(s,{lessonIds:IDS,required:OP.required}))+J(s.evidence.map(e=>e.id).sort())+J(s.notes.map(n=>n.id).sort())+J(s.bookmarks.map(b=>b.id).sort());};

t('progress: required vs elective percentages separate; stage statuses; retained counts',()=>{const st=seeded();const P=PT.progress(X(st),AS.loadCanonical(st).state);
 assert.strictEqual(P.required.total,2);assert.strictEqual(P.elective.total,2);assert(P.required.pct>=0&&P.required.pct<=100);
 assert.strictEqual(P.stages.length,2);assert(P.stages[0].required&&!P.stages[1].required);assert(P.counts.evidence>0&&P.counts.attempts>0&&P.counts.archive>=1);
 const empty=PT.progress(X(new FakeStorage()),null);assert.strictEqual(empty.required.pct,0);assert.strictEqual(empty.stages[0].status,'not started');});
t('export->import roundtrip into fresh profile gives identical derived state; no audio keys',()=>{const a=seeded();AS.appendItems(a,[PT.makeBookmark('02','later',5)],OP);
 const env=AS.exportEnvelope(a,{now:5});assert(!/audio|blob|dataUrl/i.test(env.replace(/"music":\[\]/,'')));
 const b=new FakeStorage();const r=PT.applyImport(X(b),env);assert(r.ok,J(r));assert.strictEqual(derived(b),derived(a));});
t('malformed / wrong-version / oversized / checksum rejected with message',()=>{const x=X(new FakeStorage());const env=JSON.parse(AS.exportEnvelope(seeded(),{now:5}));
 const cases=[['{not json','corrupt-json'],[J({format:'nope'}),'wrong-format'],[J(Object.assign({},env,{version:9})),'unsupported-version'],[J(Object.assign({},env,{checksum:'x'})),'checksum-mismatch'],['','empty'],['x'.repeat(2*1024*1024+5),'oversized']];
 cases.forEach(([txt,reason])=>{const p=PT.previewImport(x,txt);assert.strictEqual(p.ok,false,reason);assert.strictEqual(p.reason,reason);assert(p.message&&p.message.length>10);});
 assert(/version 9/.test(PT.previewImport(x,J(Object.assign({},env,{version:9}))).message));assert.strictEqual(x.st.d.size,0);});
t('preview before confirm writes nothing; counts match applied result',()=>{const src=seeded(),env=AS.exportEnvelope(src,{now:5});const dst=new FakeStorage({'producer-academy-v4':J(reader4)});const before=J([...dst.d]);const lb=legBytes(dst);const w=dst.writes.length;
 const p=PT.previewImport(X(dst),env);assert(p.ok&&p.wouldChange);assert.strictEqual(dst.writes.length,w);assert.strictEqual(J([...dst.d]),before);
 const r=PT.applyImport(X(dst),env);assert(r.ok);assert.deepStrictEqual(r.counts,p.counts);assert.strictEqual(legBytes(dst),lb,'legacy bytes changed by import');});
t('idempotent import: second preview all duplicate, no change',()=>{const dst=new FakeStorage(),env=AS.exportEnvelope(seeded(),{now:5});PT.applyImport(X(dst),env);const raw=dst.d.get(AS.CANON_KEY);
 const p=PT.previewImport(X(dst),env);assert(p.ok&&!p.wouldChange);assert.strictEqual(p.counts.imported+p.counts.recheck+p.counts.unresolved,0);assert(p.counts.duplicate>0);
 const r=PT.applyImport(X(dst),env);assert(r.ok&&!r.changed);assert.strictEqual(dst.d.get(AS.CANON_KEY),raw);});
t('rollback removes canonical, legacy bytes unchanged, snapshots retained',()=>{const st=seeded();const before=legBytes(st);const snaps=PT.snapshotsOf(X(st));assert.strictEqual(snaps.length,1);
 assert(AS.rollback(st));assert.strictEqual(st.d.has(AS.CANON_KEY),false);assert.strictEqual(legBytes(st),before);assert.strictEqual(PT.snapshotsOf(X(st)).length,1);assert.strictEqual(st.d.get('producer-academy-other'),'x');});
t('bookmark add/edit/delete: canonical item shape, valid state, idempotent id',()=>{const st=seeded();const x=X(st);const it=PT.makeBookmark('02','A',5);
 assert.deepStrictEqual(Object.keys(it.data).sort(),['origin','target','type','value']);assert.strictEqual(it.kind,'bookmark');
 assert(PT.addBookmark(x,'02','A').ok);let s=AS.loadCanonical(st).state;assert.strictEqual(AS.validateCanonical(s),null);let b=s.bookmarks.filter(q=>q.target==='02');assert.strictEqual(b.length,1);assert.strictEqual(b[0].value.label,'A');
 assert(PT.addBookmark(x,'02','B').ok);s=AS.loadCanonical(st).state;b=s.bookmarks.filter(q=>q.target==='02');assert.strictEqual(b.length,1,'re-add updates, no dup');assert.strictEqual(b[0].value.label,'B');
 assert(PT.updateBookmark(x,b[0].id,'C').ok);assert.strictEqual(AS.loadCanonical(st).state.bookmarks.find(q=>q.target==='02').value.label,'C');
 assert.strictEqual(PT.updateBookmark(x,'nope','z').ok,false);
 const rev=AS.loadCanonical(st).state.rev;assert(PT.deleteBookmark(x,b[0].id).ok);s=AS.loadCanonical(st).state;assert(!s.bookmarks.some(q=>q.target==='02'));assert(s.rev>rev);assert(!st.d.has(AS.STAGE_KEY));
 const rt=new FakeStorage();assert(PT.applyImport(X(rt),AS.exportEnvelope(st,{now:5})).ok);});
t('bookmark on a profile with no canonical creates it',()=>{const st=new FakeStorage();assert(PT.addBookmark(X(st),'01','x').ok);assert.strictEqual(AS.loadCanonical(st).state.bookmarks.length,1);
 const st2=new FakeStorage();assert(PT.deleteBookmark(X(st2),'zz').ok);assert.strictEqual(AS.validateCanonical(AS.loadCanonical(st2).state),null);});
t('corrupt canonical: bookmark write refuses, bytes untouched',()=>{const st=new FakeStorage({[AS.CANON_KEY]:'{oops'});const r=PT.addBookmark(X(st),'01','x');assert.strictEqual(r.ok,false);assert.strictEqual(st.d.get(AS.CANON_KEY),'{oops');});
/* ---- T-22 bookmark lesson cursor (value.cursor on an existing bookmark; additive) ---- */
t('T-22 cursor: set on an existing bookmark, read back; saved stage and scroll survive a reload of storage',()=>{const st=seeded();const x=X(st);assert(PT.addBookmark(x,'02','A').ok);
 const r=PT.setBookmarkCursor(x,'02',{stage:'try',scroll:420});assert(r.ok&&r.changed,J(r));
 const b=AS.loadCanonical(st).state.bookmarks.find(q=>q.target==='02');assert.deepStrictEqual([b.value.cursor.stage,b.value.cursor.scroll],['try',420]);assert.strictEqual(b.value.label,'A');
 assert.deepStrictEqual(AS.bookmarkCursor(AS.loadCanonical(st).state,'02'),{at:1000,stage:'try',scroll:420});
 const lc=PT.lessonCursor(st);assert.strictEqual(lc.get('02').scroll,420);assert.strictEqual(lc.get('03'),null);});
t('T-22 cursor: no bookmark for the lesson means nothing is written and no bookmark is created',()=>{const st=seeded();const before=J(AS.loadCanonical(st).state.bookmarks);const w=st.writes.length;
 const r=PT.setBookmarkCursor(X(st),'03',{stage:'try',scroll:10});assert(r.ok&&!r.changed&&r.reason==='no-bookmark');assert.strictEqual(st.writes.length,w);
 assert.strictEqual(J(AS.loadCanonical(st).state.bookmarks),before);assert.strictEqual(PT.lessonCursor(st).set('03',{scroll:5}).changed,false);});
t('T-22 cursor: same values do not write again (no storage churn while scrolling)',()=>{const st=seeded();const x=X(st);PT.addBookmark(x,'02','A');PT.setBookmarkCursor(x,'02',{stage:'try',scroll:300});
 const w=st.writes.length;const again=PT.setBookmarkCursor(x,'02',{stage:'try',scroll:300});assert(again.ok&&!again.changed);assert.strictEqual(st.writes.length,w);});
t('T-22 cursor: malformed input is rejected or ignored, never stored as given',()=>{const st=seeded();const x=X(st);PT.addBookmark(x,'02','A');
 assert.strictEqual(PT.setBookmarkCursor(x,'02',{stage:'<img onerror=1>',scroll:'9'}).reason,'malformed-cursor');
 assert.strictEqual(PT.setBookmarkCursor(x,'02',{scroll:-4}).reason,'malformed-cursor');
 assert.strictEqual(PT.setBookmarkCursor(x,'02',{stage:'try',scroll:NaN}).ok,true);assert.strictEqual(AS.loadCanonical(st).state.bookmarks.find(q=>q.target==='02').value.cursor.scroll===undefined,true);});
t('T-22 cursor: label edit keeps the cursor; delete removes it with the bookmark; tab bookmarks never carry a lesson cursor',()=>{const st=seeded();const x=X(st);PT.addBookmark(x,'02','A');PT.setBookmarkCursor(x,'02',{stage:'check',scroll:77});
 const id=AS.loadCanonical(st).state.bookmarks.find(q=>q.target==='02').id;assert(PT.updateBookmark(x,id,'B').ok);
 assert.deepStrictEqual(AS.bookmarkCursor(AS.loadCanonical(st).state,'02'),{at:1000,stage:'check',scroll:77});
 const s=AS.loadCanonical(st).state;s.bookmarks.push({id:'T|tab|01',type:'tab',target:'01',value:'lecture',origin:'tabs'});
 assert.strictEqual(AS.bookmarkCursor(s,'01'),null);
 assert(PT.deleteBookmark(x,id).ok);assert.strictEqual(AS.bookmarkCursor(AS.loadCanonical(st).state,'02'),null);});
t('T-22 cursor: survives export and import into a fresh profile (cursor is carried, not recomputed)',()=>{const a=seeded();const x=X(a);PT.addBookmark(x,'02','A');PT.setBookmarkCursor(x,'02',{stage:'try',scroll:200});
 const env=AS.exportEnvelope(a,{now:5});const b=new FakeStorage();assert(PT.applyImport(X(b),env).ok);
 assert.strictEqual(AS.bookmarkCursor(AS.loadCanonical(b).state,'02').scroll,200);});
t('T-22 cursor: legacy keys stay byte-for-byte; cursor writes never touch them',()=>{const st=seeded();const legacy=legBytes(st);const x=X(st);PT.addBookmark(x,'02','A');PT.setBookmarkCursor(x,'02',{stage:'try',scroll:1});assert.strictEqual(legBytes(st),legacy);});
/* ---- A1.7 music IndexedDB metadata (fake IDB; never creates the database) ---- */
function fakeIDB(spec){spec=spec||{};const calls={open:0,upgrade:0,aborted:0};
  const idb={calls,open(name){calls.open++;const req={};const db=(spec.dbs||{})[name];
    setTimeout(()=>{
      if(spec.failOpen){req.error=new Error('blocked');return req.onerror&&req.onerror();}
      if(spec.never)return;
      if(!db){calls.upgrade++;req.transaction={abort(){calls.aborted++;}};req.onupgradeneeded&&req.onupgradeneeded();req.error=new Error('AbortError');return req.onerror&&req.onerror();}
      req.result={objectStoreNames:{contains:s=>!!db.stores[s]},close(){db.closed=true;},transaction(store){const rows=db.stores[store]||[];const tx={};
        if(spec.failRead){setTimeout(()=>tx.onerror&&tx.onerror(),0);return tx;}
        tx.objectStore=()=>({openCursor(){const cr={};let i=0;const step=()=>setTimeout(()=>{cr.result=i<rows.length?{value:rows[i],continue(){i++;step();}}:null;cr.onsuccess&&cr.onsuccess();if(!cr.result)setTimeout(()=>tx.oncomplete&&tx.oncomplete(),0);},0);step();return cr;}});
        return tx;}};
      req.onsuccess&&req.onsuccess();},0);
    return req;}};
  if(!spec.noDatabases)idb.databases=()=>Promise.resolve(Object.keys(spec.dbs||{}).map(name=>({name})));
  return idb;}
const musicRows=[{id:1,name:'loop one',type:'audio/wav',size:4096,added:1000,blob:{size:4096,type:'audio/wav'}},{id:2,name:'loop two',type:'audio/mpeg',size:1024,added:2000,blob:'AAAA'}];
const musicDb={stores:{tracks:musicRows}};
(async()=>{
 const tt=async(name,fn)=>{try{await fn();pass++;console.log('  ok  '+name);}catch(e){fail++;console.log('FAIL  '+name+'\n      '+(e.stack||e.message).split('\n').slice(0,3).join('\n      '));}};
 await tt('music metadata: no IndexedDB -> graceful unavailable result, no throw',async()=>{const m=await PT.readMusicMetadata(undefined);assert.strictEqual(m.available,false);assert.strictEqual(m.reason,'indexeddb-missing');assert(/IndexedDB/.test(m.message));assert.deepStrictEqual(m.tracks,[]);});
 await tt('music metadata: lists names, sizes and dates only; no blob or audio bytes; reads without writes',async()=>{const idb=fakeIDB({dbs:{'producer-academy-music':musicDb}});const m=await PT.readMusicMetadata(idb);
   assert.strictEqual(m.available,true);assert.strictEqual(m.present,true);assert.strictEqual(m.tracks.length,2);assert.strictEqual(m.totalBytes,5120);
   assert.deepStrictEqual(m.tracks[0],{trackId:1,name:'loop one',type:'audio/wav',bytes:4096,addedAt:1000});assert(!/blob|AAAA/.test(JSON.stringify(m)));
   assert.strictEqual(idb.calls.upgrade,0);assert.strictEqual(musicDb.closed,true);assert.strictEqual(musicRows.length,2,'source rows changed');});
 await tt('music metadata: database absent -> nothing created, open never called',async()=>{const idb=fakeIDB({dbs:{}});const m=await PT.readMusicMetadata(idb);assert.strictEqual(m.present,false);assert.strictEqual(m.available,true);assert.strictEqual(idb.calls.open,0);});
 await tt('music metadata: absent database without databases() is aborted during upgrade, nothing created',async()=>{const spec={dbs:{},noDatabases:true};const idb=fakeIDB(spec);const m=await PT.readMusicMetadata(idb);assert.strictEqual(m.available,false);assert.strictEqual(m.reason,'open-failed');assert.strictEqual(idb.calls.aborted,1);assert.deepStrictEqual(spec.dbs,{});});
 await tt('music metadata: store missing -> empty library; open/read failures and timeout reported',async()=>{
   const e=await PT.readMusicMetadata(fakeIDB({dbs:{'producer-academy-music':{stores:{}}}}));assert.strictEqual(e.available,true);assert.strictEqual(e.tracks.length,0);
   const o=await PT.readMusicMetadata(fakeIDB({dbs:{'producer-academy-music':musicDb},failOpen:true}));assert.strictEqual(o.reason,'open-failed');
   const r=await PT.readMusicMetadata(fakeIDB({dbs:{'producer-academy-music':musicDb},failRead:true}));assert.strictEqual(r.reason,'read-failed');
   const t=await PT.readMusicMetadata(fakeIDB({dbs:{'producer-academy-music':musicDb},never:true}),{timeoutMs:20});assert.strictEqual(t.reason,'timeout');});
 await tt('music export: separate metadata-only file that declares audio excluded',async()=>{const env=PT.exportMusicMetadata(musicRows,77);const j=JSON.parse(env);assert.strictEqual(j.format,'producer-academy-music-metadata');assert.strictEqual(j.audio,'excluded');assert.strictEqual(j.body.tracks.length,2);assert(!/blob|AAAA/.test(env));assert.strictEqual(j.checksum,AS.hash(j.body));});
 // ---- A1.4/A1.5 import: quota with no partial write; conflicts reported in preview and on apply
 await tt('quota on import: message in context, no key added, removed or changed',async()=>{const src=seeded(),env=AS.exportEnvelope(src,{now:5});const q=new FakeStorage({'producer-academy-v4':J(reader4)});
   const orig=q.setItem.bind(q);q.setItem=(k,v)=>{if(k===AS.CANON_KEY||k===AS.STAGE_KEY){const e=new Error('The quota has been exceeded.');e.name='QuotaExceededError';throw e;}orig(k,v);};
   const before=J([...q.d.entries()]);const r=PT.applyImport(X(q),env);assert.strictEqual(r.ok,false);assert.strictEqual(r.reason,'quota');assert(/no room left to store the import/.test(r.message),r.message);
   assert.strictEqual(J([...q.d.entries()]),before,'partial write after quota');assert.strictEqual(q.d.has(AS.STAGE_KEY),false);});
 await tt('save quota (bookmark) gives in-context save message and writes nothing',async()=>{const q=new FakeStorage(Object.assign({},{'producer-academy-v4':J(reader4)}));assert(AS.stageAndPromote(q,OP).ok);
   const orig=q.setItem.bind(q);q.setItem=(k,v)=>{if(k===AS.STAGE_KEY){const e=new Error('quota');e.name='QuotaExceededError';throw e;}orig(k,v);};
   const before=J([...q.d.entries()]);const r=PT.addBookmark(X(q),'02','x');assert.strictEqual(r.reason,'quota');assert(/no room left to save/.test(PT.saveMsg('quota')));assert.strictEqual(J([...q.d.entries()]),before);});
 await tt('draft conflicts: preview reports them without writing; apply reports them and keeps both versions',async()=>{
   const dst=new FakeStorage({'producer-academy-w01-practice-v1':J({'03':{practice:{at:10,revision:3,v:'local'}}})});assert(AS.stageAndPromote(dst,OP).ok);
   const src=new FakeStorage({'producer-academy-w01-practice-v1':J({'03':{practice:{at:11,revision:3,v:'imported'}}})});assert(AS.stageAndPromote(src,OP).ok);
   const env=AS.exportEnvelope(src,{now:3});const before=dst.d.get(AS.CANON_KEY);const p=PT.previewImport(X(dst),env);assert(p.ok&&p.draftConflicts===1,J(p));assert.strictEqual(dst.d.get(AS.CANON_KEY),before);
   const r=PT.applyImport(X(dst),env);assert(r.ok&&r.draftConflicts===1,J(r));const vals=AS.loadCanonical(dst).state.drafts['practice:03'].revisions.map(x=>x.content.v).sort();assert.deepStrictEqual(vals,['imported','local']);});
 await tt('summary: export envelope carries required and elective percentages separately',async()=>{const a=seeded();const P=PT.progress(X(a),AS.loadCanonical(a).state);const j=JSON.parse(AS.exportEnvelope(a,{now:5,summary:{required:P.required,elective:P.elective}}));assert.strictEqual(j.body.summary.required.total,P.required.total);assert.strictEqual(j.body.summary.elective.total,P.elective.total);assert.notStrictEqual(j.body.summary.required,j.body.summary.elective);});
t('progress: a two-lab lesson is passed only when both labs pass (requiredLabs reaches derive)',()=>{
 const OP2=Object.assign({},OP,{required:{'L-nav':['lab']},requiredLabs:{'L-nav':['nav','eq']},labLessons:{nav:'L-nav',eq:'L-nav'},requireNote:false});
 const ctx=()=>PT.ctxOf({storage:new FakeStorage(),course:COURSE,opts:OP2,now:1000});
 const lab=(lab)=>AS.makeEvidence({method:'lab',lessonId:'L-nav',objectiveId:'lab:'+lab,attemptId:'a-'+lab,at:500,outcome:{pass:true,score:10,total:10}}).data;
 const navOnly={evidence:[lab('nav')],drafts:{},notes:[],bookmarks:[],archive:[],music:[],lessons:{}};
 const both={evidence:[lab('nav'),lab('eq')],drafts:{},notes:[],bookmarks:[],archive:[],music:[],lessons:{}};
 const extra=(s)=>PT.progress(ctx(),s).stages.find(q=>q.id==='s2');
 assert.strictEqual(extra(navOnly).passed,0);assert.strictEqual(extra(both).passed,1);});
 console.log('\n'+pass+' passed, '+fail+' failed');process.exit(fail?1:0);
})();
