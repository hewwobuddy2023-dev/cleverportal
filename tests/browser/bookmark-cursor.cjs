'use strict';
// T-22 bookmark lesson cursor on the canonical shell. Run: (python3 -m http.server 8124 --bind 127.0.0.1 &) ; BASE=http://127.0.0.1:8124 NODE_PATH=$(npm root -g) node tests/browser/bookmark-cursor.cjs
// A bookmarked lesson remembers its stage and scroll offset (value.cursor on the bookmark) and restores them on open.
// A lesson without a bookmark keeps no cursor. Malformed stored cursors are ignored, not shown and not fatal.
const assert=require('node:assert/strict');const fs=require('fs');const path=require('path');const {chromium}=require('playwright');
const U=(process.env.BASE||'http://localhost:8124')+'/app/academy/index.html';
const CANON='producer-academy-canonical-v1',LEG='producer-academy-v4';
const absentLabs=['roll','voice','melody','synth','arrangement','mix','eq','dynamics','sidechain','phase'].filter(f=>!fs.existsSync(path.join(__dirname,'../../app/scorelab/labs',f+'.js'))).map(f=>'/app/scorelab/labs/'+f+'.js');
const expectedMiss=u=>u.endsWith('/favicon.ico')||absentLabs.some(a=>u.endsWith(a));
const cursorOf=(p,target)=>p.evaluate(([k,t])=>{const s=JSON.parse(localStorage.getItem(k)||'null');const b=s&&s.bookmarks.find(q=>q.type!=='tab'&&q.target===t);return b&&b.value?(b.value.cursor===undefined?null:b.value.cursor):undefined;},[CANON,target]);
const bmCount=p=>p.evaluate(k=>{const s=JSON.parse(localStorage.getItem(k)||'null');return s?s.bookmarks.length:-1;},CANON);
const scrollY=p=>p.evaluate(()=>Math.round(window.scrollY));
async function openLesson(p,id){await p.goto(U+'#/lesson/'+id);await p.waitForSelector('#lesson-h');await p.waitForSelector('.stages');}
(async()=>{const b=await chromium.launch();const results=[];const run=async(name,fn)=>{try{await fn();results.push('ok - '+name);console.log('ok - '+name);}catch(e){results.push('FAIL - '+name);console.log('FAIL - '+name+'\n  '+(e.stack||e.message).split('\n').slice(0,4).join('\n  '));process.exitCode=1;}};
 try{
  const PREFS=JSON.stringify({schema:1,experience:'',welcome:'done'});
  const ctx=await b.newContext({viewport:{width:1000,height:420}});await ctx.addInitScript(pr=>{if(!localStorage.getItem('producer-academy-prefs-v1'))localStorage.setItem('producer-academy-prefs-v1',pr);},PREFS);const p=await ctx.newPage();const errs=[];
  p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!expectedMiss(m.location().url||''))errs.push(m.text());});
  await p.goto(U);await p.waitForSelector('#outline .item',{state:'attached'});
  await p.evaluate(()=>{localStorage.clear();});await p.reload();await p.waitForSelector('#outline .item',{state:'attached'});

  await run('a bookmark is created for lesson 06 through the shared writer',async()=>{
    const r=await p.evaluate(()=>AcademyState.appendItems(localStorage,[Portability.makeBookmark('06','Lesson six',Date.now())],AcademyShell.opts()));
    assert.equal(r.ok,true);assert.equal(await bmCount(p),1);assert.equal(await cursorOf(p,'06'),null);});

  await run('scrolling a bookmarked lesson saves its stage and scroll offset after scrolling pauses',async()=>{
    await openLesson(p,'06');
    await p.click('.stages button[data-s=try]');await p.waitForSelector('.stages button[data-s=try][aria-current="true"]');
    const tall=await p.evaluate(()=>document.documentElement.scrollHeight-window.innerHeight);
    assert.ok(tall>300,'lesson is not scrollable enough for this test ('+tall+'px)');
    await p.evaluate(()=>window.scrollTo(0,300));await p.waitForTimeout(1500);
    const c=await cursorOf(p,'06');assert.ok(c&&c.stage==='try','stage saved: '+JSON.stringify(c));
    assert.ok(Math.abs(c.scroll-(await scrollY(p)))<=2,'scroll saved '+c.scroll+' vs page '+(await scrollY(p)));
    assert.equal(await bmCount(p),1,'no bookmark was added');});

  await run('reopening restores the saved stage and scroll, even without the stage key kept by the shell',async()=>{
    const saved=await cursorOf(p,'06');
    await p.evaluate(()=>localStorage.removeItem('academy-cursor:06'));
    await p.goto(U+'#/lesson/06');await p.reload();await p.waitForSelector('#lesson-h');await p.waitForSelector('.stages button[data-s=try][aria-current="true"]');
    await p.waitForTimeout(300);
    assert.ok(Math.abs((await scrollY(p))-saved.scroll)<=2,'scroll restored to '+(await scrollY(p))+', saved '+saved.scroll);});

  await run('a lesson without a bookmark keeps no cursor and creates no bookmark',async()=>{
    await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('producer-academy-canonical-v1'));s.bookmarks=s.bookmarks.filter(q=>q.target!=='06');s.rev++;localStorage.setItem('producer-academy-canonical-v1',JSON.stringify(s));});
    await openLesson(p,'06');await p.evaluate(()=>window.scrollTo(0,200));await p.waitForTimeout(1200);
    assert.equal(await bmCount(p),0,'a bookmark was created');assert.equal(await cursorOf(p,'06'),undefined,'a cursor was written for an unbookmarked lesson');
    await p.evaluate(()=>AcademyState.appendItems(localStorage,[Portability.makeBookmark('06','Lesson six',Date.now())],AcademyShell.opts()));});

  await run('a stage change on the bookmarked lesson is saved at once',async()=>{
    await openLesson(p,'06');await p.click('.stages button[data-s=check]');await p.waitForTimeout(1200);
    assert.equal((await cursorOf(p,'06')).stage,'check');});

  await run('a malformed stored cursor is ignored: the lesson opens, no error, nothing rewritten by the reader',async()=>{
    await p.evaluate(([k])=>{const s=JSON.parse(localStorage.getItem(k));s.bookmarks.find(q=>q.target==='06').value.cursor={stage:'<img src=x onerror=window.__x=1>',scroll:'bad'};localStorage.setItem(k,JSON.stringify(s));},[CANON]);
    await p.goto(U+'#/lesson/06');await p.reload();await p.waitForSelector('#lesson-h');await p.waitForSelector('#lesson-h');
    assert.equal(await p.evaluate(()=>window.__x),undefined,'markup in a stored cursor ran');
    assert.equal(await p.locator('#stage img[src="x"]').count(),0);});

  await run('the legacy v4 key is never written by cursor saves',async()=>{
    assert.equal(await p.evaluate(k=>localStorage.getItem(k),LEG),null);});

  await run('no page errors',async()=>{assert.deepEqual(errs,[]);});
 }finally{await b.close();}
 const failed=results.filter(r=>r.startsWith('FAIL')).length;
 console.log('\n'+(results.length-failed)+' passed, '+failed+' failed');
})().catch(e=>{console.error(e);process.exit(1);});
