#!/usr/bin/env node
'use strict';
// AcademyState tests (A1). Plain node, in-memory fake Storage: `node tests/state.test.js`
const path=require('path'),assert=require('assert');
const AS=require(path.join(__dirname,'..','app','state','canonical.js'));
let pass=0,fail=0;
function t(name,fn){try{fn();pass++;console.log('  ok  '+name);}catch(e){fail++;console.log('FAIL  '+name+'\n      '+(e.stack||e.message).split('\n').slice(0,3).join('\n      '));}}
class FakeStorage{constructor(o){this.d=new Map();this.quota=Infinity;this.failKeys=null;this.afterSet=null;this.hook=null;this.writes=[];Object.entries(o||{}).forEach(([k,v])=>this.d.set(k,v));}
 get length(){return this.d.size;}key(i){return [...this.d.keys()][i]??null;}
 getItem(k){if(this.hook){const h=this.hook;this.hook=null;h(this);}return this.d.has(k)?this.d.get(k):null;}
 setItem(k,v){v=String(v);if(this.failKeys&&this.failKeys(k,v)){const e=new Error('The quota has been exceeded.');e.name='QuotaExceededError';throw e;}
  let tot=0;this.d.forEach((x,kk)=>{if(kk!==k)tot+=x.length;});if(tot+v.length>this.quota){const e=new Error('quota');e.name='QuotaExceededError';throw e;}
  this.writes.push(k);this.d.set(k,this.afterSet?this.afterSet(k,v):v);}
 removeItem(k){this.d.delete(k);}}
const IDS=['01','02','03','L-nav'];
const OPT=(x)=>Object.assign({lessonIds:IDS,now:1000,labLessons:{nav:'L-nav'},labIds:['nav','eq'],signatures:{'02':'S1'}},x||{});
const legacySnap=st=>{const o={};AS.LEGACY_KEYS.forEach(k=>{if(st.d.has(k))o[k]=st.d.get(k);});return JSON.stringify(o);};
const J=JSON.stringify;
const reader4={schema:3,release:4,name:'A',last:'01',updated:500,lessons:{'01':{best:2,attempts:2,practice:true,note:'my note about pitch',history:[{at:100,results:[true,true,true]},{at:200,results:[true,false,true]}]},'02':{best:1,history:[{at:300,results:[true]}]}},projects:{P1:'proj text'},labs:{},exams:{}};
const reader2={schema:2,lessons:{'01':{best:3,practice:true}}};
const nav={schema:1,id:'nav',at:777,passed:true,score:5,total:5,checks:[{ok:true},{ok:true}],state:{notes:[1,2]},reason:'x'};
const labs={nav:[nav]};
const pilot={v:1,quiz:{'02':{last:3,total:3,sig:'S1',passedAt:900,history:[{at:900,right:3,total:3,sig:'S1'}]}},notes:{'02':'pilot note'},receipts:{},video:{},attempts:{},last:'02'};
const w01={'03':{notes:'w01 notes',practice:{at:50,revision:2,x:1},checks:[{ok:true}],answers:{}}};
const bm={'01#sec2':{t:1},'zz-gone':{t:2}};
function mixed(){return new FakeStorage({'producer-academy-v4':J(reader4),'producer-academy-v2':J(reader2),'producer-academy-v3-lab-receipts':J(labs),'producer-academy-pilot-v1':J(pilot),'producer-academy-w01-practice-v1':J(w01),'producer-academy-reader-bookmarks-v1':J(bm),'producer-academy-reader-tabs-v1':J({'02':{open:1}}),'producer-academy-other':'zzz'});}

t('fresh profile: empty inventory, preview zero, promote is a no-op write',()=>{const st=new FakeStorage();const inv=AS.inventory(st,OPT());assert(inv.known.every(k=>!k.present));
 const p=AS.previewMigration(st,OPT());assert.deepStrictEqual(p.counts,{imported:0,duplicate:0,recheck:0,unresolved:0});
 const r=AS.stageAndPromote(st,OPT());assert(r.ok&&!r.changed);assert.strictEqual(st.d.size,0);});
t('inventory lists every known key read-only, with size/parse/schema, plus unknown keys',()=>{const st=mixed();const before=legacySnap(st);const w=st.writes.length;const inv=AS.inventory(st,OPT());
 assert.strictEqual(inv.known.length,AS.LEGACY_KEYS.length);const v4=inv.known.find(k=>k.key==='producer-academy-v4');assert(v4.present&&v4.parse==='ok'&&v4.schema==='reader-schema3.r4'&&v4.bytes>10);
 assert.deepStrictEqual(inv.unknown.map(k=>k.key),['producer-academy-other']);assert.strictEqual(st.writes.length,w);assert.strictEqual(legacySnap(st),before);});
t('all prior keys mixed: preview does not write; counts add up; promote leaves legacy byte-identical',()=>{const st=mixed();const before=legacySnap(st);const w0=st.writes.length;
 const p=AS.previewMigration(st,OPT());assert.strictEqual(st.writes.length,w0,'preview wrote');
 assert(p.counts.imported>5&&p.counts.recheck>=2&&p.counts.unresolved>=1,J(p.counts));assert(p.counts.duplicate===0);
 const r=AS.stageAndPromote(st,OPT());assert(r.ok&&r.changed,J(r));assert.deepStrictEqual(r.counts,p.counts);
 assert.strictEqual(legacySnap(st),before,'legacy bytes changed');
 const c=AS.loadCanonical(st);assert(c.state&&!c.error);assert.strictEqual(AS.validateCanonical(c.state),null);
 const snapK=[...st.d.keys()].filter(k=>k.startsWith(AS.SNAP_PREFIX));assert.strictEqual(snapK.length,1);assert.strictEqual(snapK[0],r.snapshotKey);
 const sn=JSON.parse(st.d.get(snapK[0]));assert.strictEqual(sn.keys['producer-academy-v4'],st.d.get('producer-academy-v4'));
 assert(!st.d.has(AS.STAGE_KEY));
 assert.strictEqual(c.state.lessons['02'].status,'mastered');assert.strictEqual(c.state.lessons['01'].status,'mastered');assert.strictEqual(c.state.lessons['03'].status,'submitted');assert.strictEqual(c.state.lessons['L-nav'].status,'submitted');});
t('derived status values: all four states',()=>{const st=mixed();AS.stageAndPromote(st,OPT({lessonIds:[...IDS,'04']}));const s=AS.loadCanonical(st).state;
 assert.strictEqual(s.lessons['04'].status,'notStarted');assert.strictEqual(s.lessons['02'].status,'mastered'); assert.strictEqual(s.lessons['03'].status,'submitted');
 const ip=AS.derive({evidence:[],drafts:{},notes:[{target:'05',text:'x'}],bookmarks:[],archive:[],music:[]},{lessonIds:['05']});assert.strictEqual(ip['05'].status,'inProgress');});
t('unknown IDs archived with reason, never dropped',()=>{const st=new FakeStorage({'producer-academy-v4':J({schema:3,release:4,lessons:{'99':{best:1,history:[{at:1,results:[true]}]},'01':{history:[{at:5,results:[true]}]}}}),'producer-academy-v3-lab-receipts':J({ghost:[nav]}),'producer-academy-pilot-v1':J({v:1,quiz:{'xx':{passedAt:5}},notes:{yy:'n'}})});
 const r=AS.stageAndPromote(st,OPT());assert(r.ok);const a=AS.loadCanonical(st).state.archive;
 assert(a.some(x=>x.reason==='unknown-lesson-id'&&x.path==='lessons.99'&&x.payload.includes('history')));assert(a.some(x=>x.reason==='unknown-lab-id'&&x.path==='ghost'));assert(a.some(x=>x.path==='quiz.xx')&&a.some(x=>x.path==='notes.yy'));
 assert.strictEqual(r.counts.unresolved,4);});
t('corrupt JSON archived (raw kept), valid keys still imported',()=>{const st=new FakeStorage({'producer-academy-v4':'{not json','producer-academy-pilot-v1':J(pilot)});const before=legacySnap(st);
 const r=AS.stageAndPromote(st,OPT());assert(r.ok&&r.changed);const s=AS.loadCanonical(st).state;const a=s.archive.find(x=>x.reason==='corrupt-json');assert(a&&a.payload==='{not json'&&a.key==='producer-academy-v4');
 assert(s.evidence.length>0);assert.strictEqual(legacySnap(st),before);});
t('oversized JSON is archived by size without parsing; not copied into snapshot',()=>{const big=J({schema:3,release:4,lessons:{},pad:'x'.repeat(3000)});const st=new FakeStorage({'producer-academy-v4':big,'producer-academy-pilot-v1':J(pilot)});
 const inv=AS.inventory(st,OPT({maxBytes:1000}));assert.strictEqual(inv.known.find(k=>k.key==='producer-academy-v4').parse,'oversized');
 const r=AS.stageAndPromote(st,OPT({maxBytes:1000}));assert(r.ok);const s=AS.loadCanonical(st).state;assert(s.archive.some(a=>a.reason==='oversized-json'&&a.key==='producer-academy-v4'));
 const sn=JSON.parse(st.d.get(r.snapshotKey));assert(sn.skipped['producer-academy-v4']&&!sn.keys['producer-academy-v4']);assert.strictEqual(st.d.get('producer-academy-v4'),big);});
t('oversized single note archived, not truncated',()=>{const st=new FakeStorage({'producer-academy-pilot-v1':J({v:1,notes:{'01':'y'.repeat(70000)}})});const r=AS.stageAndPromote(st,OPT());assert(r.ok);assert(AS.loadCanonical(st).state.archive.some(a=>a.reason==='oversized-note'));});
t('quota exhaustion on snapshot: nothing written, legacy unchanged',()=>{const st=mixed();const before=legacySnap(st),keys=[...st.d.keys()].join();st.failKeys=k=>k.startsWith(AS.SNAP_PREFIX);
 const r=AS.stageAndPromote(st,OPT());assert(!r.ok&&r.reason==='quota');assert.strictEqual([...st.d.keys()].join(),keys);assert.strictEqual(legacySnap(st),before);});
t('quota exhaustion mid-write (staging ok, promote fails): prior canonical bytes and legacy unchanged',()=>{const st=mixed();assert(AS.stageAndPromote(st,OPT()).ok);
 const prior=st.d.get(AS.CANON_KEY),before=legacySnap(st);st.d.set('producer-academy-reader-bookmarks-v1',J(Object.assign({},bm,{'02#new':{t:9}})));const before2=legacySnap(st);
 st.failKeys=k=>k===AS.CANON_KEY;const r=AS.stageAndPromote(st,OPT({now:2000}));assert(!r.ok&&r.reason==='quota',J(r));
 assert.strictEqual(st.d.get(AS.CANON_KEY),prior);assert(!st.d.has(AS.STAGE_KEY));assert.strictEqual(legacySnap(st),before2);assert.notStrictEqual(before,before2);
 st.failKeys=null;const ok=AS.stageAndPromote(st,OPT({now:3000}));assert(ok.ok&&ok.changed&&ok.counts.imported===1,J(ok));});
t('quota on first-ever write leaves no canonical key',()=>{const st=mixed();st.failKeys=k=>k===AS.STAGE_KEY;const before=legacySnap(st);const r=AS.stageAndPromote(st,OPT());assert(!r.ok&&r.reason==='quota');assert(!st.d.has(AS.CANON_KEY));assert.strictEqual(legacySnap(st),before);});
t('interrupted write: stale staging key never read as canonical, cleaned on next run',()=>{const st=mixed();st.d.set(AS.STAGE_KEY,'{"v":1,"half');assert.strictEqual(AS.loadCanonical(st).state,null);
 const r=AS.stageAndPromote(st,OPT());assert(r.ok&&r.changed);assert(!st.d.has(AS.STAGE_KEY));assert(AS.loadCanonical(st).state);
 const st2=mixed();st2.afterSet=(k,v)=>k===AS.CANON_KEY?v.slice(0,v.length-10):v;const r2=AS.stageAndPromote(st2,OPT());assert(!r2.ok&&r2.reason==='promote-readback-failed');assert(!st2.d.has(AS.CANON_KEY),'truncated write must be rolled back');
 const st3=mixed();st3.afterSet=(k,v)=>k===AS.STAGE_KEY?v.slice(0,20):v;const r3=AS.stageAndPromote(st3,OPT());assert(!r3.ok&&r3.reason==='staging-invalid');assert(!st3.d.has(AS.CANON_KEY));});
t('corrupt existing canonical is not overwritten',()=>{const st=mixed();st.d.set(AS.CANON_KEY,'garbage');const r=AS.stageAndPromote(st,OPT());assert(!r.ok&&r.reason==='canonical-corrupt');assert.strictEqual(st.d.get(AS.CANON_KEY),'garbage');});
t('cross-tab: other tab writes canonical between read and promote -> re-merged, no lost data',()=>{const st=mixed();assert(AS.stageAndPromote(st,OPT()).ok);
 st.d.set('producer-academy-reader-bookmarks-v1',J(Object.assign({},bm,{'01#a':1})));
 let fired=false;const other=JSON.parse(st.d.get(AS.CANON_KEY));other.rev=7;other.notes.push({id:'N|other',target:'01',text:'from other tab',origin:'x'});
 const origSet=st.setItem.bind(st);st.setItem=(k,v)=>{if(k===AS.STAGE_KEY&&!fired){fired=true;st.d.set(AS.CANON_KEY,J(other));}origSet(k,v);};
 const r=AS.stageAndPromote(st,OPT({now:5000}));assert(r.ok&&r.changed,J(r));const s=AS.loadCanonical(st).state;assert(s.notes.some(n=>n.id==='N|other'),'other tab note lost');assert(s.bookmarks.some(b=>b.target==='01#a'));assert.strictEqual(s.rev,8);});
t('conflicting lab drafts preserved by revision; highest revision is current; same-rev conflict flagged',()=>{
 const st=new FakeStorage({'producer-academy-w01-practice-v1':J({'03':{practice:{at:10,revision:2,v:'old'}}})});assert(AS.stageAndPromote(st,OPT()).ok);
 st.d.set('producer-academy-w01-practice-v1',J({'03':{practice:{at:20,revision:3,v:'newer'}}}));assert(AS.stageAndPromote(st,OPT()).ok);
 let d=AS.loadCanonical(st).state.drafts['practice:03'];assert.strictEqual(d.revisions.length,2);assert.strictEqual(d.revisions[d.revisions.length-1].content.v,'newer');assert.strictEqual(d.current,d.revisions[1].hash);
 st.d.set('producer-academy-w01-practice-v1',J({'03':{practice:{at:5,revision:1,v:'ancient'}}}));assert(AS.stageAndPromote(st,OPT()).ok);
 d=AS.loadCanonical(st).state.drafts['practice:03'];assert.strictEqual(d.revisions.length,3);assert.strictEqual(d.revisions.find(r=>r.hash===d.current).content.v,'newer');
 st.d.set('producer-academy-w01-practice-v1',J({'03':{practice:{at:21,revision:3,v:'sibling'}}}));assert(AS.stageAndPromote(st,OPT()).ok);
 d=AS.loadCanonical(st).state.drafts['practice:03'];assert.strictEqual(d.revisions.length,4);assert.strictEqual(d.conflict,true);assert(d.conflictNote);});
t('repeat import is idempotent: no duplicates, no new writes, same bytes',()=>{const st=mixed();assert(AS.stageAndPromote(st,OPT()).ok);const bytes1=st.d.get(AS.CANON_KEY),n=st.d.size,w=st.writes.length;
 const r=AS.stageAndPromote(st,OPT({now:9999}));assert(r.ok&&!r.changed);assert.deepStrictEqual(r.counts,{imported:0,duplicate:r.counts.duplicate,recheck:0,unresolved:0});assert(r.counts.duplicate>5);
 assert.strictEqual(st.d.get(AS.CANON_KEY),bytes1);assert.strictEqual(st.d.size,n);assert.strictEqual(st.writes.length,w);
 const p=AS.previewMigration(st,OPT());assert(!p.wouldChange);const s=AS.loadCanonical(st).state;assert.strictEqual(new Set(s.evidence.map(e=>e.id)).size,s.evidence.length);});
t('same attempt present in v3 and v4 reader keys and lab maps dedupes by origin+attemptId+hash',()=>{const l3=Object.assign({},reader4,{release:4});const st=new FakeStorage({'producer-academy-v4':J(Object.assign({},reader4,{labs}) ),'producer-academy-v4-recovery':J(reader4),'producer-academy-v3-lab-receipts':J(labs)});
 const r=AS.stageAndPromote(st,OPT());assert(r.ok);const s=AS.loadCanonical(st).state;assert.strictEqual(s.evidence.filter(e=>e.method==='lab').length,1);assert.strictEqual(s.evidence.filter(e=>e.attemptId==='h100').length,1);assert(r.counts.duplicate>=3);});
t('edited exam/question-bank signature -> recheck, never current mastery; restores when signature matches',()=>{const st=new FakeStorage({'producer-academy-pilot-v1':J(pilot)});
 const same=AS.previewMigration(st,OPT({signatures:{'02':'S1'}}));assert.strictEqual(same.counts.recheck,0);
 const p=AS.previewMigration(st,OPT({signatures:{'02':'S2'}}));assert(p.counts.recheck>=1&&p.counts.imported<same.counts.imported+1);
 assert(AS.stageAndPromote(st,OPT({signatures:{'02':'S2'}})).ok);let s=AS.loadCanonical(st).state;
 assert.notStrictEqual(s.lessons['02'].status,'mastered');assert.strictEqual(s.lessons['02'].recheck,true);assert.strictEqual(s.lessons['02'].historicalPass,true);
 assert.strictEqual(AS.derive(s,{lessonIds:IDS,signatures:{'02':'S3'}})['02'].status,'submitted');
 assert.strictEqual(AS.derive(s,{lessonIds:IDS,signatures:{'02':'S1'}})['02'].status,'mastered');});
t('legacy reader v1-v3 bests are recheck, not mastery',()=>{const st=new FakeStorage({'producer-academy-v2':J(reader2)});const r=AS.stageAndPromote(st,OPT());assert(r.ok&&r.counts.recheck>=1);const s=AS.loadCanonical(st).state;assert.notStrictEqual(s.lessons['01'].status,'mastered');});
t('lab receipt signature change -> recheck on lab objective',()=>{const st=new FakeStorage({'producer-academy-v3-lab-receipts':J({nav:[Object.assign({},nav,{signature:'F1'})]})});
 assert.strictEqual(AS.previewMigration(st,OPT({signatures:{'lab:nav':'F2'}})).counts.recheck,1);assert.strictEqual(AS.previewMigration(st,OPT({signatures:{'lab:nav':'F1'}})).counts.recheck,0);});
t('envelope export/import roundtrip into fresh profile; no audio; legacy untouched',()=>{const st=mixed();assert(AS.stageAndPromote(st,OPT({musicMeta:[{id:'m1',name:'beat',bytes:1000,blob:'AUDIO',data:new Array(3)}]})).ok);
 const env=AS.exportEnvelope(st,{now:1});assert(!/AUDIO/.test(env));const e=JSON.parse(env);assert.strictEqual(e.format,'producer-academy-envelope');assert.strictEqual(e.version,1);assert.strictEqual(e.body.music.length,1);assert(!('blob' in e.body.music[0]));
 const st2=new FakeStorage({'producer-academy-v4':J(reader4)});const b=legacySnap(st2);const r=AS.importEnvelope(st2,env,OPT());assert(r.ok&&r.changed,J(r));assert.strictEqual(legacySnap(st2),b);
 const r2=AS.importEnvelope(st2,env,OPT());assert(r2.ok&&!r2.changed,J(r2));const a=AS.loadCanonical(st).state,c=AS.loadCanonical(st2).state;assert.strictEqual(c.evidence.length,a.evidence.length);assert.strictEqual(Object.keys(c.drafts).length,Object.keys(a.drafts).length);});
t('malformed envelope import: rejected with reason, storage untouched',()=>{const st=mixed();const keys=J([...st.d.entries()]);const good=JSON.parse(AS.exportEnvelope(mixed(),{now:1}));
 const cases={'not json':'{{','wrong format':J({format:'x',version:1}),'future version':J(Object.assign({},good,{version:2})),'no body':J({format:good.format,version:1}),'tampered':J(Object.assign({},good,{body:Object.assign({},good.body,{notes:[{id:'x',target:'01',text:'evil'}]})})),'array body':J({format:good.format,version:1,checksum:'a',body:[]}),'oversized':'{"a":"'+'x'.repeat(300)+'"}'};
 const fresh=AS.exportEnvelope(new FakeStorage(),{now:1});for(const [n,txt] of Object.entries(cases)){const r=AS.importEnvelope(st,txt,OPT(n==='oversized'?{maxBytes:100}:{}));assert(!r.ok,n+' accepted');assert(r.reason,n);}
 const bad=JSON.parse(fresh);bad.body.evidence=[{nope:1}];bad.checksum=AS.hash(bad.body);assert.strictEqual(AS.importEnvelope(st,J(bad),OPT()).reason,'bad-evidence');
 assert.strictEqual(AS.importEnvelope(st,null,OPT()).reason,'not-text');assert.strictEqual(J([...st.d.entries()]),keys);});
t('resolveResume: deep link wins, reports reason; unknown link falls back; ineligible last activity explained',()=>{
 const st=mixed();AS.stageAndPromote(st,OPT());const s=AS.loadCanonical(st).state;const stat={'01':'submitted','02':'mastered','03':'inProgress','L-nav':'notStarted'};
 let r=AS.resolveResume(s,{deepLink:'L-nav',eligible:['01','L-nav'],lessonIds:IDS,statuses:stat});assert.strictEqual(r.target,'L-nav');assert(/deep link/.test(r.reason)&&r.eligible);
 r=AS.resolveResume(s,{deepLink:'03',eligible:['01'],lessonIds:IDS,statuses:stat});assert.strictEqual(r.target,'03');assert(/not yet eligible/.test(r.reason)&&!r.eligible);
 r=AS.resolveResume(s,{deepLink:'nope',eligible:['01','03'],lessonIds:IDS,statuses:stat});assert(/unknown/.test(r.reason)&&r.target);
 r=AS.resolveResume(s,{eligible:['01','L-nav'],statuses:stat});assert(r.reason&&r.target==='01');
 r=AS.resolveResume(null,{eligible:['L-nav'],statuses:stat});assert.strictEqual(r.target,'L-nav');assert(/next eligible/.test(r.reason));
 r=AS.resolveResume(s,{eligible:[],statuses:{}});assert.strictEqual(r.target,null);assert(r.reason);});
t('rollback removes only canonical/staging; legacy intact',()=>{const st=mixed();AS.stageAndPromote(st,OPT());const b=legacySnap(st);assert(AS.rollback(st));assert(!st.d.has(AS.CANON_KEY));assert.strictEqual(legacySnap(st),b);});
/* ---- A1.4-A1.11 additions: legacy pilot / w01 / bookmark / tab mapping, music metadata, live drafts, conflicts, quota, cross-tab ---- */
const pilotFull=Object.assign({},pilot,{attempts:{'02':[{at:1}]},last:'02'});
const w01Full={'03':{notes:'w01 notes',practice:{at:50,revision:2,x:1},checks:[{ok:true}],answers:{q1:'x'}}};
const legacyTabs={'01':'lecture','02':'bad id!','zz':'lecture'};
function mappingStore(){return new FakeStorage({'producer-academy-pilot-v1':J(pilotFull),'producer-academy-w01-practice-v1':J(w01Full),'producer-academy-reader-bookmarks-v1':J({'01#sec2':{t:1},'zz-gone':{t:2}}),'producer-academy-reader-tabs-v1':J(legacyTabs)});}
t('mapping: pilot/w01/bookmark/tab keys reported per key; unmapped fields archived, never dropped',()=>{const st=mappingStore();const before=legacySnap(st),w=st.writes.length;
 const p=AS.previewMigration(st,OPT());assert.strictEqual(st.writes.length,w,'preview wrote');assert.strictEqual(legacySnap(st),before);
 const pk=p.perKey;assert(pk['producer-academy-pilot-v1'].target.includes('attempts and last -> archive'));assert.strictEqual(pk['producer-academy-pilot-v1'].reasons['unmapped-field'],2);assert(pk['producer-academy-pilot-v1'].candidates.evidence>=1);
 assert.strictEqual(pk['producer-academy-w01-practice-v1'].reasons['unmapped-field'],1);assert.strictEqual(pk['producer-academy-w01-practice-v1'].candidates.drafts,1);
 assert.strictEqual(pk['producer-academy-reader-bookmarks-v1'].candidates.bookmarks,1);assert.strictEqual(pk['producer-academy-reader-bookmarks-v1'].reasons['unresolved-target'],1);
 assert.strictEqual(pk['producer-academy-reader-tabs-v1'].candidates.bookmarks,1);assert.strictEqual(pk['producer-academy-reader-tabs-v1'].reasons['malformed-entry'],1);assert.strictEqual(pk['producer-academy-reader-tabs-v1'].reasons['unresolved-target'],1);
 assert(Object.keys(AS.MAPPING).every(k=>AS.MAPPING[k]&&AS.LEGACY_KEYS.includes(k)));
 const r=AS.stageAndPromote(st,OPT());assert(r.ok&&r.changed);assert.strictEqual(legacySnap(st),before,'legacy bytes changed');
 const s=AS.loadCanonical(st).state;const tab=s.bookmarks.find(b=>b.type==='tab');assert(tab&&tab.target==='01'&&tab.value==='lecture','tab cursor mapped');
 assert(s.bookmarks.some(b=>b.target==='01#sec2'&&b.type==='bookmark'),'anchor bookmark kept with its section');
 assert(s.archive.some(a=>a.key==='producer-academy-pilot-v1'&&a.path==='attempts'&&a.reason==='unmapped-field'));
 assert(s.archive.some(a=>a.key==='producer-academy-w01-practice-v1'&&a.path==='03.answers'));});
t('music metadata: IndexedDB record fields kept (size/added -> bytes/addedAt), blob never copied',()=>{const rec={id:7,name:'beat',type:'audio/mpeg',size:2048,added:1700,blob:{big:1},data:'AAAA'};
 const s=AS.stripMusic(rec);assert.deepStrictEqual(s,{trackId:7,name:'beat',type:'audio/mpeg',bytes:2048,addedAt:1700});assert(!/blob|AAAA/.test(JSON.stringify(s)));
 assert.deepStrictEqual(AS.stripMusic({name:'x'.repeat(400),size:NaN}),{name:'x'.repeat(300)});
 const st=new FakeStorage();assert(AS.stageAndPromote(st,OPT({musicMeta:[rec]})).ok);const env=AS.exportEnvelope(st,{now:2});assert(!/AAAA|"blob"/.test(env));});
t('live exam and lab drafts are folded into the envelope; import restores them; summary is carried and checksummed',()=>{
 const exam={v:1,drafts:{'S1-GRID|abc':{stageId:'S1-GRID',sig:'abc',seed:5,startedAt:100,answers:{'0':'a'},idx:1}},archive:[]};
 const st=new FakeStorage({'producer-academy-exam-draft-v1':J(exam),'producer-academy-scorelab-v2:nav':J({revision:2,at:300,signature:'F9',state:{pos:1}})});
 assert(AS.stageAndPromote(st,OPT()).ok);
 const env=AS.exportEnvelope(st,{now:9,summary:{required:{pct:50},elective:{pct:0}}});const e=JSON.parse(env);
 assert(e.body.drafts['exam:S1-GRID|abc'],'exam draft missing');assert(e.body.drafts['lab:nav'],'lab draft missing');assert.strictEqual(e.body.summary.required.pct,50);assert.strictEqual(e.body.summary.elective.pct,0);
 assert.strictEqual(e.checksum,AS.hash(e.body));
 const dst=new FakeStorage();const r=AS.importEnvelope(dst,env,OPT());assert(r.ok&&r.changed,J(r));const d=AS.loadCanonical(dst).state.drafts;
 assert.strictEqual(d['exam:S1-GRID|abc'].revisions[0].content.answers['0'],'a');assert.strictEqual(d['lab:nav'].revisions[0].content.state.pos,1);
 assert.strictEqual(st.d.get('producer-academy-exam-draft-v1'),J(exam),'live draft store was written');
 const r2=AS.importEnvelope(dst,env,OPT());assert(r2.ok&&!r2.changed,'second import not idempotent');});
t('draft conflict on import: both versions kept, nothing overwritten, conflict listed',()=>{
 const st=new FakeStorage({'producer-academy-w01-practice-v1':J({'03':{practice:{at:10,revision:3,v:'local'}}})});assert(AS.stageAndPromote(st,OPT()).ok);
 const src=new FakeStorage({'producer-academy-w01-practice-v1':J({'03':{practice:{at:11,revision:3,v:'imported'}}})});assert(AS.stageAndPromote(src,OPT()).ok);
 const env=AS.exportEnvelope(src,{now:3});const before=st.d.get(AS.CANON_KEY);
 const r=AS.importEnvelope(st,env,OPT());assert(r.ok&&r.changed,J(r));
 const s=AS.loadCanonical(st).state;const dr=s.drafts['practice:03'];assert.strictEqual(dr.revisions.length,2,'a draft revision was dropped');
 const vals=dr.revisions.map(x=>x.content.v).sort();assert.deepStrictEqual(vals,['imported','local']);assert.strictEqual(dr.conflict,true);
 const dc=AS.draftConflicts(s);assert.strictEqual(dc.length,1);assert.strictEqual(dc[0].key,'practice:03');assert.notStrictEqual(st.d.get(AS.CANON_KEY),before);
 assert.strictEqual(AS.validateCanonical(s),null);});
t('quota on first write leaves no snapshot and no canonical key (no partial write)',()=>{const st=mixed();const keys=[...st.d.keys()].sort().join();
 st.failKeys=k=>k===AS.STAGE_KEY;const r=AS.stageAndPromote(st,OPT());assert(!r.ok&&r.reason==='quota',J(r));
 assert.strictEqual([...st.d.keys()].sort().join(),keys,'a key was added or removed');assert(!st.d.has(AS.CANON_KEY));assert(!AS.loadCanonical(st).state);});
t('quota during import: reason quota, storage keys identical before and after',()=>{const src=mixed();assert(AS.stageAndPromote(src,OPT()).ok);const env=AS.exportEnvelope(src,{now:4});
 const dst=new FakeStorage({'producer-academy-v4':J(reader4)});const keys=J([...dst.d.entries()]);dst.failKeys=(k)=>k===AS.CANON_KEY||k===AS.STAGE_KEY;
 const r=AS.importEnvelope(dst,env,OPT());assert(!r.ok&&r.reason==='quota',J(r));assert.strictEqual(J([...dst.d.entries()]),keys,'partial write after quota');});
t('storage-event helper: fires for canonical key or clear only; unsubscribes',()=>{const st=new FakeStorage({'producer-academy-pilot-v1':J(pilot)});const handlers=[];const win={addEventListener:(n,f)=>handlers.push(f),removeEventListener:(n,f)=>{const i=handlers.indexOf(f);if(i>=0)handlers.splice(i,1);}};
 assert(AS.stageAndPromote(st,OPT()).ok);const seen=[];const un=AS.onCanonicalChange(win,st,e=>seen.push(e));
 handlers.forEach(f=>f({key:'producer-academy-v4',storageArea:st}));assert.strictEqual(seen.length,0,'unrelated key fired');
 handlers.forEach(f=>f({key:AS.STAGE_KEY,storageArea:st}));assert.strictEqual(seen.length,0,'staging key fired');
 handlers.forEach(f=>f({key:AS.CANON_KEY,storageArea:new FakeStorage()}));assert.strictEqual(seen.length,0,'other storage area fired');
 handlers.forEach(f=>f({key:AS.CANON_KEY,storageArea:st}));assert.strictEqual(seen.length,1);assert(seen[0].state&&seen[0].state.rev===1);
 handlers.forEach(f=>f({key:null,storageArea:st}));assert.strictEqual(seen.length,2);un();assert.strictEqual(handlers.length,0);
 assert.strictEqual(typeof AS.onCanonicalChange(null,st,()=>{})(),'undefined');});
/* ---- L3: corrupt legacy lab receipts are named, archived with reason, bytes untouched; M4/M5 consistency of legacy receipts ---- */
const CORRUPT_RCPT='{"roll":[{"id":"roll","at":';
t('L3: corrupt lab-receipts JSON is reported by the preview (corruptKeys) and not imported',()=>{const st=new FakeStorage({'producer-academy-v3-lab-receipts':CORRUPT_RCPT,'producer-academy-pilot-v1':J(pilot)});
 const p=AS.previewMigration(st,OPT());assert.deepStrictEqual(p.corruptKeys,[{key:'producer-academy-v3-lab-receipts',parse:'corrupt-json',bytes:CORRUPT_RCPT.length}]);
 assert(p.counts.imported>0,'pilot still previews');assert.strictEqual(st.d.get('producer-academy-v3-lab-receipts'),CORRUPT_RCPT);});
t('L3: import archives the corrupt receipts text verbatim with reason corrupt-json; legacy bytes identical',()=>{const st=new FakeStorage({'producer-academy-v3-lab-receipts':CORRUPT_RCPT,'producer-academy-pilot-v1':J(pilot)});const before=legacySnap(st);
 const r=AS.stageAndPromote(st,OPT());assert(r.ok&&r.changed,J(r));const s=AS.loadCanonical(st).state;
 const a=s.archive.filter(x=>x.key==='producer-academy-v3-lab-receipts');assert.strictEqual(a.length,1,J(a));assert.strictEqual(a[0].reason,'corrupt-json');assert.strictEqual(a[0].payload,CORRUPT_RCPT);assert.strictEqual(a[0].path,'$');
 assert.strictEqual(legacySnap(st),before,'legacy bytes changed');assert(r.counts.unresolved>=1);});
t('L3: start-fresh path archives only the unreadable keys (no evidence imported), once; repeat adds nothing',()=>{const st=new FakeStorage({'producer-academy-v3-lab-receipts':CORRUPT_RCPT,'producer-academy-pilot-v1':J(pilot)});const before=legacySnap(st);
 const items=AS.corruptArchiveItems(st,OPT());assert.strictEqual(items.length,1);assert.strictEqual(items[0].kind,'archive');
 const r=AS.appendItems(st,items,OPT());assert(r.ok&&r.changed);const s=AS.loadCanonical(st).state;assert.strictEqual(s.evidence.length,0,'nothing imported');assert.strictEqual(s.archive.length,1);
 assert.strictEqual(legacySnap(st),before);const r2=AS.appendItems(st,AS.corruptArchiveItems(st,OPT()),OPT());assert(r2.ok&&!r2.changed,'repeat must be idempotent');assert.strictEqual(AS.loadCanonical(st).state.archive.length,1);});
t('L3: bad-shape and oversized legacy keys are also reported as unreadable',()=>{const st=new FakeStorage({'producer-academy-v3-lab-receipts':'[1,2]','producer-academy-v4':J({schema:3,release:4,pad:'x'.repeat(3000),lessons:{}})});
 const p=AS.previewMigration(st,OPT({maxBytes:1000}));assert.deepStrictEqual(p.corruptKeys.map(k=>k.parse).sort(),['bad-shape','oversized']);
 const items=AS.corruptArchiveItems(st,OPT({maxBytes:1000}));assert.deepStrictEqual(items.map(i=>i.data.reason).sort(),['bad-shape','oversized-json']);});
const RC=(o)=>Object.assign({schema:3,id:'roll',at:500,passed:true,score:80,total:100,checks:[{name:'a',ok:true,points:40,max:40},{name:'b',ok:true,points:40,max:40}]},o);
const rcptStore=(list)=>new FakeStorage({'producer-academy-v3-lab-receipts':J({roll:list})});
t('M4/M5 consistency: a fully consistent legacy receipt is imported as a pass',()=>{const st=rcptStore([RC({passed:true,score:80,total:100,checks:[{ok:true,points:40},{ok:true,points:40}]})]);
 const r=AS.stageAndPromote(st,OPT({labIds:['roll'],labLessons:{roll:'L-roll'}}));assert(r.ok&&r.counts.imported>=1,J(r));const e=AS.loadCanonical(st).state.evidence.find(x=>x.method==='lab');assert(e&&e.outcome.pass===true);});
t('M4/M5 consistency: passed:true with a check not ok is archived (checks-not-all-ok), never imported as evidence',()=>{const st=rcptStore([RC({checks:[{ok:true,points:40},{ok:false,points:20}],score:60})]);
 const r=AS.stageAndPromote(st,OPT({labIds:['roll']}));assert(r.ok);const s=AS.loadCanonical(st).state;assert.strictEqual(s.evidence.filter(e=>e.method==='lab').length,0);
 assert(s.archive.some(a=>a.reason==='checks-not-all-ok'&&a.path==='roll[0]'),J(s.archive.map(a=>a.reason)));});
t('M4/M5 consistency: passed:true with no checks is archived',()=>{const st=rcptStore([RC({checks:[]})]);AS.stageAndPromote(st,OPT({labIds:['roll']}));
 assert(AS.loadCanonical(st).state.archive.some(a=>a.reason==='checks-not-all-ok'));});
t('M4/M5 consistency: score above total, negative, non-finite, or check points not adding to score are archived as score-total-mismatch',()=>{
 const cases={above:RC({score:120,total:100}),neg:RC({score:-1,total:100}),nan:RC({score:'x',total:100}),zeroTotal:RC({score:0,total:0}),sumDiff:RC({score:70,total:100})};
 for(const [name,rc] of Object.entries(cases)){const st=rcptStore([rc]);const r=AS.stageAndPromote(st,OPT({labIds:['roll']}));assert(r.ok,name);
   const s=AS.loadCanonical(st).state;assert.strictEqual(s.evidence.filter(e=>e.method==='lab').length,0,name+' imported');assert(s.archive.some(a=>a.reason==='score-total-mismatch'),name+' not archived '+J(s.archive.map(a=>a.reason)));}});
t('M4/M5 consistency: score without total (legacy shape) is not a mismatch and keeps the old defaults',()=>{const st=rcptStore([{schema:1,id:'roll',at:500,passed:false,score:3,checks:[{ok:true}]}]);
 AS.stageAndPromote(st,OPT({labIds:['roll']}));const e=AS.loadCanonical(st).state.evidence.find(x=>x.method==='lab');assert(e&&e.outcome.total===1&&e.outcome.score===3);});
t('M4/M5 consistency: a receipt timestamped in the future is archived (future-timestamp); near-future within skew is kept',()=>{
 const far=RC({at:1000+10*60000}),near=RC({at:1000+60000,passed:false});const st=rcptStore([far,near]);AS.stageAndPromote(st,OPT({labIds:['roll']}));
 const s=AS.loadCanonical(st).state;assert(s.archive.some(a=>a.reason==='future-timestamp'),J(s.archive.map(a=>a.reason)));assert.strictEqual(s.evidence.filter(e=>e.method==='lab').length,1,'near-future kept');
 assert.strictEqual(s.evidence.find(e=>e.method==='lab').at,61000);});
t('M4/M5 consistency: rejected receipt never writes its draft state; legacy bytes unchanged',()=>{const st=rcptStore([RC({checks:[{ok:false,points:0}],state:{notes:[1]},score:0})]);const before=legacySnap(st);
 AS.stageAndPromote(st,OPT({labIds:['roll']}));assert.strictEqual(Object.keys(AS.loadCanonical(st).state.drafts).length,0);assert.strictEqual(legacySnap(st),before);});
/* Lesson 41 requires two labs (dynamics, balance). Every required lab needs current passing evidence. */
const L41={lessonIds:['41'],required:{'41':['quiz','lab']},requiredLabs:{'41':['dynamics','balance']},labLessons:{dynamics:'41',balance:'41'}};
const quizEv={method:'quiz',lessonId:'41',objectiveId:'L41-O1',outcome:{pass:true},recheck:false};
const labEv=(lab,o)=>Object.assign({method:'lab',lessonId:'41',objectiveId:'lab:'+lab,outcome:{pass:true,score:10,total:10},recheck:false},o||{});
const st41=(evs)=>({evidence:evs,drafts:{},notes:[],bookmarks:[],archive:[],music:[],lessons:{}});
t('lesson 41: dynamics lab only -> not mastered (no any-of lab shortcut)',()=>{const r=AS.derive(st41([quizEv,labEv('dynamics')]),Object.assign({},L41));assert.notStrictEqual(r['41'].status,'mastered');assert.strictEqual(r['41'].status,'submitted');});
t('lesson 41: dynamics and balance labs both passing -> mastered',()=>{const r=AS.derive(st41([quizEv,labEv('dynamics'),labEv('balance')]),Object.assign({},L41));assert.strictEqual(r['41'].status,'mastered');});
t('lesson 41: balance lab only -> not mastered (order independent)',()=>{const r=AS.derive(st41([quizEv,labEv('balance')]),Object.assign({},L41));assert.notStrictEqual(r['41'].status,'mastered');});
t('lesson 41: stale signature on one lab -> not mastered; fresh signature on both -> mastered',()=>{
 const evs=[quizEv,labEv('dynamics',{signature:'D1',sigKey:'lab:dynamics'}),labEv('balance',{signature:'B-OLD',sigKey:'lab:balance'})];
 const sigs={'lab:dynamics':'D1','lab:balance':'B-NEW'};
 assert.notStrictEqual(AS.derive(st41(evs),Object.assign({},L41,{signatures:sigs}))['41'].status,'mastered');
 assert.strictEqual(AS.derive(st41(evs),Object.assign({},L41,{signatures:{'lab:dynamics':'D1','lab:balance':'B-OLD'}}))['41'].status,'mastered');
 const failing=[quizEv,labEv('dynamics'),labEv('balance',{outcome:{pass:false,score:3,total:10}})];
 assert.notStrictEqual(AS.derive(st41(failing),Object.assign({},L41))['41'].status,'mastered');});
t('lesson 41: legacy receipt for the dynamics lab only does not master the lesson on import',()=>{
 const st=new FakeStorage({'producer-academy-v3-lab-receipts':J({dynamics:[RC({id:'dynamics',at:500})]})});
 const o=Object.assign({},L41,{now:1000,labIds:['dynamics','balance'],lessonIds:['41'],signatures:{},required:{'41':['lab']}});
 assert(AS.stageAndPromote(st,o).ok);const s=AS.loadCanonical(st).state;
 assert.strictEqual(s.evidence.filter(e=>e.method==='lab'&&e.objectiveId==='lab:dynamics').length,1);
 assert.notStrictEqual(s.lessons['41'].status,'mastered');
 assert.notStrictEqual(AS.derive(s,o)['41'].status,'mastered');
 s.evidence.push(labEv('balance'));assert.strictEqual(AS.derive(s,o)['41'].status,'mastered');});
t('single-lab lesson 06 (sl-nav) behaves as before: one passing lab masters it; a different lab does not',()=>{
 const o={lessonIds:['06'],required:{'06':['quiz','lab']},requiredLabs:{'06':['sl-nav']}};
 assert.strictEqual(AS.derive(st41([Object.assign({},quizEv,{lessonId:'06'}),labEv('sl-nav',{lessonId:'06'})]),o)['06'].status,'mastered');
 assert.notStrictEqual(AS.derive(st41([Object.assign({},quizEv,{lessonId:'06'}),labEv('other',{lessonId:'06'})]),o)['06'].status,'mastered');});
t('lab requirement inferred from labLessons when requiredLabs is absent; no mapping keeps legacy any-of',()=>{
 const ev=[quizEv,labEv('dynamics')];
 assert.notStrictEqual(AS.derive(st41(ev),{lessonIds:['41'],required:{'41':['quiz','lab']},labLessons:{dynamics:'41',balance:'41'}})['41'].status,'mastered');
 assert.strictEqual(AS.derive(st41(ev),{lessonIds:['41'],required:{'41':['quiz','lab']}})['41'].status,'mastered');});
t('explicit requiredLabs [] means no labs needed for that lesson',()=>{assert.strictEqual(AS.derive(st41([quizEv]),{lessonIds:['41'],required:{'41':['quiz','lab']},requiredLabs:{'41':[]}})['41'].status,'mastered');});
console.log('\n'+pass+' passed, '+fail+' failed');process.exit(fail?1:0);
