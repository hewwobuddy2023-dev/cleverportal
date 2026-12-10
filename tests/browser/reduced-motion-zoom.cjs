'use strict';
// Reduced motion and zoom (T-29, I4, A2.13). Real browser (Chromium via Playwright).
//   1. prefers-reduced-motion: reduce. On each main route no running CSS animation or transition lasts longer than 0.01s,
//      and no element computes a transition or animation duration above 0.01s.
//   2. 400% zoom equivalent: 320px CSS width. No horizontal overflow on #/lesson/06, #/progress, #/notes, #/portfolio, #/review.
// Run from repo root with the server on 8124 already running:
//   BASE=http://127.0.0.1:8124 NODE_PATH=$(npm root -g) timeout 300 node tests/browser/reduced-motion-zoom.cjs
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const U = BASE + '/app/academy/index.html';
const PREFS = JSON.stringify({ schema: 1, experience: '', welcome: 'done' });
const expectedMiss = u => u.endsWith('/favicon.ico') || /\/content\/video\/lesson-\d\d\.json$/.test(u) || /\/app\/scorelab\/labs\/[a-z]+\.js$/.test(u);
const MOTION_ROUTES = ['#/', '#/welcome', '#/stage/S1-GRID', '#/lesson/06', '#/progress', '#/notes', '#/portfolio', '#/review'];
const ZOOM_ROUTES = ['#/lesson/06', '#/progress', '#/notes', '#/portfolio', '#/review'];
const LIMIT_S = 0.01;

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const failures = [];
  const run = async (name, fn) => {
    try { await fn(); console.log('ok - ' + name); }
    catch (e) { const m = String(e.message).split('\n')[0]; failures.push(name + ': ' + m); console.log('FAIL - ' + name + ': ' + m); }
  };
  const newPage = async (opts) => {
    const ctx = await b.newContext(opts);
    await ctx.addInitScript(p => { if (!localStorage.getItem('producer-academy-prefs-v1')) localStorage.setItem('producer-academy-prefs-v1', p); }, PREFS);
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !expectedMiss(m.location().url || '')) errs.push(m.text()); });
    return { ctx, p };
  };
  const seconds = s => s.split(',').map(x => x.trim()).map(x => x.endsWith('ms') ? parseFloat(x) / 1000 : parseFloat(x));
  const longest = (list) => Math.max(0, ...list);

  try {
    await run('reduced motion: no running animation or transition over 0.01s on main routes', async () => {
      const { ctx, p } = await newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
      const bad = [];
      try {
        for (const route of MOTION_ROUTES) {
          await p.goto(U + route);
          await p.waitForSelector('h1');
          await p.waitForTimeout(150);
          const r = await p.evaluate(() => {
            const toS = s => s.split(',').map(x => x.trim()).map(x => x.endsWith('ms') ? parseFloat(x) / 1000 : parseFloat(x));
            const running = document.getAnimations({ subtree: true })
              .filter(a => a.playState === 'running' || a.playState === 'pending')
              .map(a => {
                const t = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : {};
                const d = typeof t.duration === 'number' ? t.duration / 1000 : Infinity;
                return { kind: a.constructor.name, d, name: a.animationName || a.transitionProperty || '' };
              });
            const styled = [];
            for (const el of document.querySelectorAll('body, body *')) {
              const cs = getComputedStyle(el);
              styled.push(...toS(cs.transitionDuration), ...toS(cs.animationDuration));
            }
            return { running, maxStyled: Math.max(0, ...styled.filter(Number.isFinite)) };
          });
          const longRunning = r.running.filter(a => a.d > 0.01);
          if (longRunning.length) bad.push(route + ': running ' + longRunning.map(a => a.kind + '(' + (a.name || '?') + ' ' + a.d + 's)').join(', '));
          if (r.maxStyled > LIMIT_S) bad.push(route + ': computed duration ' + r.maxStyled + 's');
        }
      } finally { await ctx.close(); }
      assert.deepEqual(bad, [], 'motion over 0.01s under reduced motion: ' + bad.join(' | '));
    });

    await run('reduced motion: outline sheet opened on a narrow screen has no animation over 0.01s', async () => {
      const { ctx, p } = await newPage({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' });
      try {
        await p.goto(U + '#/lesson/06');
        await p.waitForSelector('#lesson-h');
        await p.click('#menu');
        await p.waitForSelector('#outline.open');
        await p.waitForTimeout(100);
        const over = await p.evaluate(() => document.getAnimations({ subtree: true })
          .filter(a => a.playState === 'running' && a.effect && a.effect.getComputedTiming().duration / 1000 > 0.01).length);
        assert.equal(over, 0, 'no running animation over 0.01s in the open outline sheet');
      } finally { await ctx.close(); }
    });

    await run('400% zoom equivalent (320px wide): no horizontal overflow on lesson 06, progress, notes, portfolio and review', async () => {
      const { ctx, p } = await newPage({ viewport: { width: 320, height: 640 } });
      const bad = [];
      try {
        for (const route of ZOOM_ROUTES) {
          await p.goto(U + route);
          await p.waitForSelector('h1');
          await p.waitForTimeout(150);
          const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          if (over > 0) bad.push(route + ' +' + over + 'px');
        }
      } finally { await ctx.close(); }
      assert.deepEqual(bad, [], 'horizontal overflow at 320px: ' + bad.join(' | '));
    });

    await run('text resize: 200% root font size at 320px keeps no horizontal overflow on the same routes', async () => {
      const { ctx, p } = await newPage({ viewport: { width: 320, height: 640 } });
      const bad = [];
      try {
        for (const route of ZOOM_ROUTES) {
          await p.goto(U + route);
          await p.waitForSelector('h1');
          await p.addStyleTag({ content: 'html{font-size:200%!important}' });
          await p.waitForTimeout(150);
          const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          if (over > 0) bad.push(route + ' +' + over + 'px');
        }
      } finally { await ctx.close(); }
      assert.deepEqual(bad, [], 'horizontal overflow with 200% text size at 320px: ' + bad.join(' | '));
    });

    if (failures.length) throw new Error('failed sections: ' + failures.join(' | '));
    assert.deepEqual(errs, [], 'no page errors: ' + errs.join(' | '));
    console.log('reduced-motion-zoom browser test passed');
  } finally {
    await b.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
