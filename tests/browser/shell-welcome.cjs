'use strict';
// T-13 welcome: the optional audio check never starts audio by itself, can be skipped, and skipping still reaches lesson 06.
//   1. fresh profile: the welcome screen shows the audio check; no AudioContext exists before the learner presses it.
//   2. skip path: "Skip for now" stores welcome=done, creates no audio context, and Home offers Continue to lesson 06 (#go).
//   3. Continue from Home opens lesson 06 (#/lesson/06) and the lesson's Learn stage mounts without audio.
// Run: (python3 -m http.server 8124 --bind 127.0.0.1 &) ; NODE_PATH=$(npm root -g) BASE=http://127.0.0.1:8124 node tests/browser/shell-welcome.cjs
const assert=require('node:assert/strict');const path=require('path');const {chromium}=require('playwright');
const C=require(path.join(__dirname,'../../app/data/course.json'));
const BASE=process.env.BASE||'http://localhost:8124';const U=BASE+'/app/academy/index.html';
const waitShell=p=>p.waitForFunction(()=>window.AcademyShell&&typeof AcademyShell.audio==='function'&&AcademyShell.audio());
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1280,height:800}});const p=await ctx.newPage();
 const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!(m.location().url||'').endsWith('/favicon.ico'))errs.push(m.text());});
 try{
  await p.goto(U);await p.waitForSelector('#wel-h');await waitShell(p);
  assert.equal(await p.evaluate(()=>AcademyShell.audio().status().contextsCreated),0,'no AudioContext on the welcome screen before a tap');
  assert.ok(await p.isVisible('#aud'),'optional audio check button shown');
  console.log('ok - 1. welcome: audio check offered, no AudioContext before a tap');
  await p.click('#skipw');
  await p.waitForSelector('#go');
  assert.equal(await p.evaluate(()=>AcademyShell.audio().status().contextsCreated),0,'skipping creates no audio context');
  assert.equal(await p.evaluate(()=>AcademyShell.audio().status().players),0,'no tone playing after skip');
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('producer-academy-prefs-v1')).welcome),'done','skip stores welcome=done');
  const h2=await p.textContent('#main article h2');assert.match(h2,/Continue: /,'Home offers Continue');
  assert.match(await p.textContent('#main article'),new RegExp(C.lessons['06'].title.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')),'Continue names lesson 06');
  console.log('ok - 2. skip path: welcome done, no audio, Home offers Continue to lesson 06');
  await p.click('#go');
  await p.waitForSelector('.stages');
  assert.equal(await p.evaluate(()=>location.hash),'#/lesson/06','Continue opens lesson 06');
  assert.equal(await p.evaluate(()=>AcademyShell.audio().status().contextsCreated),0,'lesson 06 Learn stage does not start audio');
  console.log('ok - 3. Continue from Home opens lesson 06 with no audio started');
  assert.deepEqual(errs,[],'page/console errors');
  console.log('shell-welcome browser test passed');
 }catch(e){console.log('FAIL - '+String(e&&e.message||e).split('\n')[0]+(errs.length?' | errors: '+errs.slice(0,2).join('; '):''));process.exitCode=1;}
 finally{await b.close();}
})();
