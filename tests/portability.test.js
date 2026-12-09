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
console.log('\n'+pass+' passed, '+fail+' failed');process.exit(fail?1:0);
