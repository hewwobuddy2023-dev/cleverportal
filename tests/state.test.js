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
console.log('\n'+pass+' passed, '+fail+' failed');process.exit(fail?1:0);
