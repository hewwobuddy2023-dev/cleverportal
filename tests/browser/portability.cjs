'use strict';
// Progress, import/export, notes/bookmarks and rollback on the canonical shell (app/academy/index.html#/progress, #/notes).
// Run: (python3 -m http.server 8124 --bind 127.0.0.1 &) ; node tests/browser/portability.cjs
// NODE_PATH=$(npm root -g) if playwright is installed globally.
// Legacy v4 progress is imported through the shell's own migration screen (preview, then import). The progress page then
// exports, and a second profile previews and applies the file. Canonical state is compared byte-for-byte where nothing may change.
const assert=require('node:assert/strict');const fs=require('fs');const os=require('os');const path=require('path');const {chromium}=require('playwright');
const C=require('../../app/data/course.json');
const U=(process.env.BASE||'http://localhost:8124')+'/app/academy/index.html';
const LEG='producer-academy-v4',CANON='producer-academy-canonical-v1';
// Console 404s for lab files that are not shipped are expected (the shell tolerates them); anything else is a failure.
const absentLabs=['roll','voice','melody','synth','arrangement','mix','eq','dynamics','sidechain','phase'].filter(f=>!fs.existsSync(path.join(__dirname,'../../app/scorelab/labs',f+'.js'))).map(f=>'/app/scorelab/labs/'+f+'.js');
const expectedMiss=u=>u.endsWith('/favicon.ico')||absentLabs.some(a=>u.endsWith(a));
const legacy=JSON.stringify({schema:3,release:4,lessons:{'01':{best:3,practice:true,history:[{at:100,results:[true,true,true]}]}},projects:{},labs:{},exams:{}});
(async()=>{const b=await chromium.launch();try{
 const ctx=await b.newContext({acceptDownloads:true,viewport:{width:1000,height:900}});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!expectedMiss(m.location().url||''))errs.push(m.text());});
 // fresh profile with legacy progress only: the shell shows the migration preview; import it
 await p.goto(U);await p.waitForSelector('#outline .item',{state:'attached'});
 await p.evaluate(([k,v])=>{localStorage.removeItem('producer-academy-canonical-v1');localStorage.setItem(k,v);},[LEG,legacy]);
 await p.reload();await p.waitForSelector('#imp');assert.match(await p.textContent('#main'),/Bring your earlier progress/);
 await p.click('#imp');await p.waitForSelector('#outline .item',{state:'attached'});
 await p.goto(U+'#/progress');await p.waitForSelector('#pt-export');
 // a note with markup-like text: it must stay inert on the notes page
 await p.evaluate(()=>{AcademyState.appendItems(localStorage,[AcademyState.makeNote('02','xss <img src=x onerror=window.__x=1> note text long enough')],AcademyShell.opts());});
 await p.reload();await p.waitForSelector('#pt-export');
 assert.match(await p.textContent('[data-k=required-course]'),/Required course: \d+%/);assert.match(await p.textContent('[data-k=optional-electives]'),/Optional electives: \d+%/);
 assert.equal(await p.locator('tr[data-stage]').count(),C.stages.length);assert.match(await p.textContent('.retained'),/evidence records/);
 const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#pt-export')]);const dlPath=await dl.path();const env=fs.readFileSync(dlPath,'utf8');
 assert.equal(JSON.parse(env).format,'producer-academy-envelope');assert.match(dl.suggestedFilename(),/^producer-academy-progress-.*\.json$/);console.log('ok - export download captured ('+env.length+' bytes)');
 // new profile
 const p2=await (await b.newContext({acceptDownloads:true})).newPage();p2.on('pageerror',e=>errs.push(e.message));await p2.goto(U+'#/progress');await p2.waitForSelector('#pt-export');
 const before=await p2.evaluate(k=>localStorage.getItem(k),CANON);
 // malformed first
 const bad=path.join(os.tmpdir(),'pt-bad.json');fs.writeFileSync(bad,'{nope');await p2.setInputFiles('#pt-file',bad);await p2.waitForSelector('#pt-preview .fb.bad');assert.match(await p2.textContent('#pt-preview'),/not valid JSON/);assert.equal(await p2.locator('#pt-confirm').count(),0);
 const wv=path.join(os.tmpdir(),'pt-ver.json');fs.writeFileSync(wv,JSON.stringify(Object.assign(JSON.parse(env),{version:7})));await p2.setInputFiles('#pt-file',wv);await p2.waitForFunction(()=>/different, unsupported/.test(document.getElementById('pt-preview').textContent));
 assert.equal(await p2.evaluate(k=>localStorage.getItem(k),CANON),before,'malformed/wrong-version: canonical bytes unchanged');console.log('ok - malformed/wrong-version shown in context, nothing written');
 await p2.setInputFiles('#pt-file',dlPath);await p2.waitForSelector('#pt-confirm');const pv=await p2.textContent('.pv-counts');assert.match(pv,/\d+ imported, \d+ duplicate, \d+ to re-check, \d+ unresolved/);
 assert.equal(await p2.evaluate(k=>localStorage.getItem(k),CANON),before,'preview wrote');console.log('ok - preview before confirm: '+pv);
 await p2.click('#pt-confirm');await p2.waitForFunction(()=>/Imported \d+/.test(document.getElementById('pt-status').textContent));
 assert.match(await p2.textContent('.retained'),/[1-9]\d* evidence records/);
 await p2.reload();await p2.waitForSelector('.retained');assert.match(await p2.textContent('.retained'),/[1-9]\d* evidence records/);console.log('ok - confirm applied, persists after reload');
 // notes page: imported text is inert, bookmark add/edit/delete
 await p2.goto(U+'#/notes');await p2.reload();await p2.waitForSelector('#nt-notes');assert.match(await p2.textContent('#nt-notes'),/xss <img src=x/);assert.equal(await p2.locator('#nt-notes img').count(),0);assert.equal(await p2.evaluate(()=>window.__x),undefined);
 assert.equal(await p2.locator('#nt-notes a[href="#/lesson/02"]').count(),1);
 await p2.selectOption('#nt-lesson','03');await p2.fill('#nt-label','review this');await p2.click('#nt-add');await p2.waitForSelector('#nt-bms [data-target="03"]');
 await p2.click('#nt-bms [data-target="03"] [data-act=edit]');await p2.fill('#nt-bms [data-target="03"] input','edited');await p2.click('[data-act=save]');await p2.waitForFunction(()=>/edited/.test(document.getElementById('nt-bms').textContent));
 await p2.fill('#nt-filter','nomatch');assert.match(await p2.textContent('#nt-bms'),/No bookmarks match/);await p2.fill('#nt-filter','');
 await p2.reload();assert.match(await p2.textContent('#nt-bms'),/edited/);await p2.click('[data-act=delete]');await p2.waitForFunction(()=>/No bookmarks yet/.test(document.getElementById('nt-bms').textContent));console.log('ok - notes/bookmarks add, edit, filter, delete');
 // cross-tab: another tab in the same profile writes a note; the open progress page refreshes from storage (storage event)
 await p2.goto(U+'#/progress');await p2.waitForSelector('.retained');
 const beforeTab=await p2.textContent('.retained');const other=await p2.context().newPage();await other.goto(U);await other.waitForSelector('#outline .item',{state:'attached'});
 await other.evaluate(()=>{AcademyState.appendItems(localStorage,[AcademyState.makeNote('03','written from another tab, long enough to count as a note')],AcademyShell.opts());});
 await p2.waitForFunction(b=>document.querySelector('.retained').textContent!==b,beforeTab,{timeout:5000});
 assert.notEqual(await p2.textContent('.retained'),beforeTab);await other.close();console.log('ok - other tab write refreshes progress page without reload');
 // music library: metadata status only (no audio is listed or exported); a fresh profile without the database says so
 await p2.waitForFunction(()=>/Music library:|No music library|is empty|could not|cannot be|did not respond/.test(document.getElementById('pt-music')?.textContent||''),null,{timeout:8000});
 const musicText=await p2.textContent('#pt-music');assert.doesNotMatch(musicText,/blob|AAAA/);console.log('ok - music status: '+musicText.trim().slice(0,90));
 // quota during a real import: message shown in context, canonical and legacy bytes unchanged, no partial write
 const p4=await (await b.newContext({acceptDownloads:true})).newPage();p4.on('pageerror',e=>errs.push(e.message));await p4.goto(U+'#/progress');await p4.waitForSelector('#pt-export');
 await p4.evaluate(()=>{const orig=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='producer-academy-canonical-v1'||k==='producer-academy-canonical-v1-staging'){const e=new DOMException('The quota has been exceeded.','QuotaExceededError');throw e;}return orig.call(this,k,v);};});
 await p4.setInputFiles('#pt-file',dlPath);await p4.waitForSelector('#pt-confirm');await p4.click('#pt-confirm');
 await p4.waitForFunction(()=>/no room left to store the import/.test(document.getElementById('pt-preview').textContent));
 assert.equal(await p4.evaluate(k=>localStorage.getItem(k),CANON),null,'quota: canonical written');assert.equal(await p4.evaluate(()=>localStorage.getItem('producer-academy-canonical-v1-staging')),null,'quota: staging left behind');
 await p4.evaluate(()=>{location.reload();});await p4.waitForSelector('#pt-export');console.log('ok - quota on import: message in context, nothing written');
 // rollback removes only canonical progress; legacy bytes are untouched
 await p2.evaluate(([k,v])=>localStorage.setItem(k,v),[LEG,legacy]);await p2.goto(U+'#/progress');await p2.reload();await p2.waitForSelector('#pt-rollback');await p2.click('#pt-rollback');await p2.click('#pt-rollback');
 await p2.waitForFunction(()=>/Canonical progress removed/.test(document.getElementById('pt-rb-status').textContent));
 assert.equal(await p2.evaluate(k=>localStorage.getItem(k),LEG),legacy);assert.equal(await p2.evaluate(k=>localStorage.getItem(k),CANON),null);console.log('ok - rollback keeps legacy bytes');
 assert.deepEqual(errs,[]);console.log('portability browser test passed');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
