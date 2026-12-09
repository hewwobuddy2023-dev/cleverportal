'use strict';
// Canonical shell smoke: fresh flow (fail quiz -> retry -> pass -> practice -> note -> mastered -> reload), locked deep link, legacy route,
// search synonym, migrated-progress preview (legacy bytes unchanged), 320px no horizontal scroll. Needs playwright + `python3 -m http.server 8124`.
const assert=require('node:assert/strict');const {chromium}=require('playwright');const cur=require('../../curriculum.json');
const U=(process.env.BASE||'http://localhost:8124')+'/app/academy/index.html';
(async()=>{const b=await chromium.launch();try{
 const ctx=await b.newContext({viewport:{width:1280,height:900}});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto(U);await p.waitForSelector('#go');await p.click('#go');await p.waitForSelector('.stages');
 const id=(await p.evaluate(()=>location.hash)).split('/').pop(),L=cur.find(l=>l.id===id);
 await p.click('.stages >> text=Check');
 const answer=async ok=>{for(let i=0;i<L.questions.length;i++){const q=L.questions[i],txt=ok?q.correct:q.options.find(o=>o!==q.correct);const re=new RegExp('^\\s*'+txt.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*$');await p.locator(`fieldset:nth-of-type(${i+1}) label`,{hasText:re}).first().locator('input').check();}await p.click('text=Submit answers');return p.textContent('#qr');};
 assert.match(await answer(false),/100% is required/);await p.click('#rt');assert.match(await answer(true),/passed/);
 await p.click('.stages >> text=Try');await p.check('#pr');
 const res=()=>p.locator('#sl-results').innerText();
 await p.selectOption('#sl-route-Bass','3');await p.fill('#sl-name-3','Bass bus');await p.locator('#sl-name-3').blur();await p.locator('#sl-fader-3').focus();for(let i=0;i<12;i++)await p.keyboard.press('ArrowLeft');await p.click('#sl-mode-song');
 await p.click('#sl-score');assert.match(await res(),/needs-work/,'plausible mistake must fail first');
 await p.click('#sl-unique-c2');await p.selectOption('#sl-edit-pattern','P1');await p.selectOption('#sl-route-Bass','1');await p.selectOption('#sl-edit-pattern','P2');await p.selectOption('#sl-route-Bass','3');await p.fill('#sl-name-3','Bass bus');await p.locator('#sl-name-3').blur();
 await p.click('#sl-score');assert.match(await res(),/passed/);await p.click('#sl-submit');await p.waitForTimeout(300);await p.click('.stages >> text=Reflect');await p.fill('#note','I did the practice and checked the result.');await p.waitForTimeout(1000);
 assert.match(await p.textContent('.mastery'),/mastered/);await p.reload();await p.waitForSelector('.mastery');assert.match(await p.textContent('.mastery'),/mastered/);
 await p.goto(U+'#/lesson/72');await p.waitForSelector('.callout');assert.match(await p.textContent('.callout'),/Locked/);
 await p.goto(U+'#lesson-06');await p.waitForSelector('.stages');assert.equal(await p.textContent('h1'),cur.find(l=>l.id==='06').title);
 await p.goto(U+'#/search/compressor');assert.match(await p.locator('.res li a').first().textContent(),/ompress/);
 assert.equal(await p.locator('#outline .item').count(),72);
 const m=await (await b.newContext({viewport:{width:320,height:700}})).newPage();await m.goto(U);
 await m.evaluate(()=>localStorage.setItem('producer-academy-v4',JSON.stringify({schema:3,release:4,name:'',last:'06',lessons:{'06':{best:5,practice:true,note:'Legacy note that is long enough.',attempts:1,history:[]}},ear:{total:0,correct:0},projects:{},skills:{},labs:{},exams:{},updated:1})));
 const before=await m.evaluate(()=>localStorage.getItem('producer-academy-v4'));await m.reload();await m.waitForSelector('#imp');await m.click('#imp');await m.waitForTimeout(400);
 assert.equal(await m.evaluate(()=>localStorage.getItem('producer-academy-v4')),before,'legacy bytes must not change');
 assert.equal(await m.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'320px overflow');
 assert.deepEqual(errs,[]);console.log('shell browser smoke passed');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
