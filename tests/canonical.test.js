#!/usr/bin/env node
'use strict';
// Canonical state additive fields (T-22 bookmark cursor). Node, fake Storage: `node tests/canonical.test.js`
// Pins that the cursor is optional, that malformed cursors never break validation or import, and that legacy data is unchanged.
const path=require('path'),assert=require('assert');
const AS=require(path.join(__dirname,'..','app','state','canonical.js'));
let pass=0,fail=0;
function t(name,fn){try{fn();pass++;console.log('  ok  '+name);}catch(e){fail++;console.log('FAIL  '+name+'\n      '+(e.stack||e.message).split('\n').slice(0,3).join('\n      '));}}
class FakeStorage{constructor(o){this.d=new Map();this.writes=[];Object.entries(o||{}).forEach(([k,v])=>this.d.set(k,v));}
 get length(){return this.d.size;}key(i){return [...this.d.keys()][i]??null;}getItem(k){return this.d.has(k)?this.d.get(k):null;}
 setItem(k,v){this.writes.push(k);this.d.set(k,String(v));}removeItem(k){this.d.delete(k);}}
const J=JSON.stringify;
const OP={lessonIds:['01','02'],now:1000};
const base=()=>({v:1,kind:'academy-canonical',rev:1,updatedAt:1,evidence:[],drafts:{},notes:[],bookmarks:[],archive:[],music:[],lessons:{}});

t('sanitizeCursor: keeps valid stage and scroll; drops everything else',()=>{
 assert.deepStrictEqual(AS.sanitizeCursor({stage:'try',scroll:120.7,at:5}),{at:5,stage:'try',scroll:121});
 assert.deepStrictEqual(AS.sanitizeCursor({scroll:0}),{at:0,scroll:0});
 assert.deepStrictEqual(AS.sanitizeCursor({stage:'watch'}),{at:0,stage:'watch'});
 assert.strictEqual(AS.sanitizeCursor({stage:'<b>',scroll:'5'}),null);
 /* an invalid field is dropped, a valid one kept */
 assert.deepStrictEqual(AS.sanitizeCursor({stage:'try',scroll:-1}),{at:0,stage:'try'});
 assert.deepStrictEqual(AS.sanitizeCursor({stage:'try',scroll:Infinity}),{at:0,stage:'try'});
 assert.strictEqual(AS.sanitizeCursor({scroll:-1}),null);
 assert.strictEqual(AS.sanitizeCursor('try'),null);assert.strictEqual(AS.sanitizeCursor(null),null);assert.strictEqual(AS.sanitizeCursor([]),null);
 assert.strictEqual(AS.sanitizeCursor({stage:'try',scroll:1e12}).scroll,10000000);
 assert.strictEqual(AS.sanitizeCursor({stage:'try',scroll:4,at:'x'}).at,0);});

t('bookmarkCursor: null for legacy bookmarks without a cursor (existing shape unchanged)',()=>{
 const s=base();s.bookmarks.push({id:'B|academy|01',kind:'bookmark',data:null,type:'bookmark',target:'01',value:{label:'x',at:3},origin:'academy'});
 assert.strictEqual(AS.bookmarkCursor(s,'01'),null);assert.strictEqual(AS.bookmarkCursor(s,'99'),null);assert.strictEqual(AS.bookmarkCursor(null,'01'),null);});

t('bookmarkCursor: reads the cursor of a non-tab bookmark, ignores tab bookmarks for the same target',()=>{
 const s=base();s.bookmarks.push({id:'T|01',type:'tab',target:'01',value:'lecture',origin:'tabs'});
 s.bookmarks.push({id:'B|academy|01',type:'bookmark',target:'01',value:{label:'x',cursor:{stage:'check',scroll:9}},origin:'academy'});
 assert.deepStrictEqual(AS.bookmarkCursor(s,'01'),{at:0,stage:'check',scroll:9});});

t('validateCanonical accepts bookmarks with a missing, valid or malformed cursor (additive, never rejects)',()=>{
 [undefined,{stage:'try',scroll:3},{stage:'NOPE!!',scroll:'x'},'garbage',null].forEach(c=>{
   const s=base();s.bookmarks.push({id:'B|academy|01',type:'bookmark',target:'01',value:c===undefined?{label:'a'}:{label:'a',cursor:c},origin:'academy'});
   assert.strictEqual(AS.validateCanonical(s),null,'rejected cursor '+J(c));});});

t('a malformed cursor on an existing bookmark does not stop a later write or export',()=>{
 const s=base();s.bookmarks.push({id:'B|academy|01',type:'bookmark',target:'01',value:{label:'a',cursor:'junk'},origin:'academy'});
 const st=new FakeStorage({[AS.CANON_KEY]:J(s)});
 const r=AS.appendItems(st,[AS.makeNote('02','a note long enough to be kept as a note')],OP);assert(r.ok,J(r));
 const env=JSON.parse(AS.exportEnvelope(st,{now:5}));assert.strictEqual(env.body.bookmarks[0].value.cursor,'junk');
 const dst=new FakeStorage();assert(AS.importEnvelope(dst,AS.exportEnvelope(st,{now:5}),OP).ok);});

t('cursor round-trips through export and import unchanged',()=>{
 const s=base();s.bookmarks.push({id:'B|academy|01',type:'bookmark',target:'01',value:{label:'a',at:2,cursor:{stage:'reflect',scroll:88,at:9}},origin:'academy'});
 const src=new FakeStorage({[AS.CANON_KEY]:J(s)});const dst=new FakeStorage();
 assert(AS.importEnvelope(dst,AS.exportEnvelope(src,{now:5}),OP).ok);
 assert.deepStrictEqual(AS.bookmarkCursor(AS.loadCanonical(dst).state,'01'),{at:9,stage:'reflect',scroll:88});});

t('no legacy key is written by the cursor helpers (read-only functions)',()=>{
 const st=new FakeStorage({'producer-academy-v4':'{"schema":3,"release":4,"lessons":{},"projects":{},"labs":{},"exams":{}}'});
 const before=J([...st.d.entries()]);AS.bookmarkCursor(AS.loadCanonical(st).state,'01');AS.sanitizeCursor({stage:'try'});
 assert.strictEqual(J([...st.d.entries()]),before);assert.strictEqual(st.writes.length,0);});

console.log('\n'+pass+' passed, '+fail+' failed');process.exit(fail?1:0);
