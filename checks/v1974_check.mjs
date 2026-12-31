/* v1.9.74 deck-level cloner stacking, bidirectional.
   Joshua: drop Cloner 3D in clip, drop another on same clip = cloner
   in cloner; click clip + Tab = Studio with both nodes. And reverse:
   build nested in Studio -> stacked clip on deck. */
import puppeteer from 'puppeteer-core';
import { writeFileSync, readFileSync } from 'fs';
import { createHash } from 'crypto';
writeFileSync('/tmp/webgl-policy.txt', 'hatch-webgl-all-origins-v1\n');
const sha = createHash('sha256').update(readFileSync('/tmp/webgl-policy.txt')).digest('hex');
const browser = await puppeteer.launch({ executablePath: '/opt/meta-chromium/chrome',
  args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio',
    '--allow-file-access-from-files','--hatch-webgl-allowed-domains-file=/tmp/webgl-policy.txt',
    '--hatch-webgl-allowed-domains-sha256=' + sha] });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (name, ok, extra = '') => { if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };
const errors = [];
const page = await browser.newPage();
page.on('pageerror', e => errors.push(e.message));
await page.setDragInterception(true);
await page.setViewport({ width: 1600, height: 1000 });
await page.evaluateOnNewDocument(() => { const r = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => setTimeout(() => r(cb), 100); });
page.setDefaultNavigationTimeout(240000); page.setDefaultTimeout(240000);
await page.goto('file:///home/hatch/workspace/holomapper/holomapper.html?fresh=1&v=1974',
  { waitUntil: 'domcontentloaded' });
for (let k = 0; k < 60; k++) {
  try { if (await page.evaluate(() => typeof S !== 'undefined')) break; } catch (e) {}
  await sleep(1000);
}
await sleep(1500);
const ev = (fn, ...a) => page.evaluate(fn, ...a);
await ev(() => { const q = document.querySelector('#qualitySel');
  if (q) { q.value = 'low'; q.dispatchEvent(new Event('change')); }
  buildSrcBrowser();
  document.querySelector('#btabbar button[data-btab="src"]').click();
  window._srcRect=(()=>{const e=document.querySelector('.srcrow[data-src-idx="4"]'); if(!e) return null; e.scrollIntoView(); const r=e.getBoundingClientRect(); return [r.x,r.y,r.width,r.height,getComputedStyle(e).display];})(); });
await sleep(500);

const clipSel = '.clip[data-i="0"][data-k="0"]';
async function dragClonerToClip(sel) {
  const src = await page.$('.srcrow[data-src-idx="4"]');
  const tgt = await page.$(sel);
  if (!src || !tgt) return 'missing ' + (!src ? 'srcrow' : 'clip');
  try { await src.dragAndDrop(tgt); return 'dragAndDrop'; }
  catch (e) { return 'err ' + e.message; }
}
const state = () => ev(() => ({
  version: APP_VERSION,
  src: S.clips[0][0],
  stack: clipStackAt(0,0) ? clipStackAt(0,0).n : null,
  fired: S.fired[0],
  badge: document.querySelector('.clip[data-i="0"][data-k="0"] .cname')?.textContent,
  thlab: document.querySelector('.clip[data-i="0"][data-k="0"] .thlab')?.textContent,
  graphCloners: S.graphs[0].nodes.filter(n => n.type === 'clonernode').length,
  toast: document.querySelector('#toast')?.textContent || '',
}));
let r = await dragClonerToClip(clipSel); await sleep(700);
let st = await state();
console.log('srcRect', await ev(()=>window._srcRect));
check('drag1 Cloner 3D into clip', st.src === 4 && !st.stack, r + ' ' + JSON.stringify(st));

r = await dragClonerToClip(clipSel); await sleep(900);
st = await state();
check('drag2 same clip STACKS x2 + badge + fired', st.stack === 2 && /×2/.test(st.badge||'') && st.fired === 0,
  r + ' ' + JSON.stringify(st));
check('graph has 2 Cloner nodes', st.graphCloners === 2);
await page.screenshot({ path: 'checks/v1974_deck_badge.png' });

/* nested pixels: output monitor lit */
const lit = await ev(() => {
  const cv = document.querySelector('#pv');
  const c = document.createElement('canvas'); c.width = 160; c.height = 90;
  const g = c.getContext('2d'); g.drawImage(cv, 0, 0, 160, 90);
  const d = g.getImageData(0,0,160,90).data; let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i]+d[i+1]+d[i+2] > 60) n++;
  return n;
});
check('nested render lit pixels', lit > 200, 'lit=' + lit);

/* click clip + Tab -> Studio both nodes */
const clipEl = await page.$(clipSel + ' .cname');
await clipEl.click(); await sleep(300);
await page.keyboard.press('Tab'); await sleep(900);
const studio = await ev(() => ({
  open: document.querySelector('#nodeed').style.display,
  title: document.querySelector('#neTitle').textContent,
  clonerNodes: [...document.querySelectorAll('#neworld .nnode .nt')]
    .map(e => e.textContent).filter(t => /^Cloner/.test(t)),
}));
check('Tab opens Studio, both Cloner nodes visible',
  studio.open === 'flex' && studio.clonerNodes.length === 2, JSON.stringify(studio));
await ev(() => neFit()); await sleep(400);
await page.screenshot({ path: 'checks/v1974_studio_two.png' });

/* edit outer count in Studio -> clip render/graph reflects */
const edit = await ev(() => {
  const cloners = S.graphs[0].nodes.filter(n => n.type === 'clonernode');
  const outer = cloners[cloners.length-1];
  const before = eff(nodeParamId(0, outer.id, 'cntX'));
  setParam(nodeParamId(0, outer.id, 'cntX'), 5/11);
  return { before, after: eff(nodeParamId(0, outer.id, 'cntX')),
    stackN: clipStackAt(0,0).n, sameGraph: clipStackAt(0,0).graph === S.graphs[0] };
});
check('Studio edit outer count reflects in clip graph',
  edit.after !== edit.before && edit.stackN === 2 && edit.sameGraph, JSON.stringify(edit));

/* delete a Cloner node in Studio -> badge unstacks (reverse direction) */
await ev(() => {
  const cloners = S.graphs[0].nodes.filter(n => n.type === 'clonernode');
  deleteNode(0, cloners[cloners.length-1].id);
});
await sleep(500);
st = await state();
check('delete Cloner node in Studio unstacks clip', !st.stack && !/×/.test(st.badge||''),
  JSON.stringify(st));
await page.keyboard.press('Tab'); await sleep(600);

/* re-stack to x2 then x3 via deck drags */
await ev(() => buildSrcBrowser()); await sleep(400);
await dragClonerToClip(clipSel); await sleep(800);
await dragClonerToClip(clipSel); await sleep(900);
st = await state();
check('third drop stacks x3', st.stack === 3 && /×3/.test(st.badge||''), JSON.stringify(st));

/* reload persists (no fresh) */
await sleep(800); /* saveState debounce */
await page.goto('file:///home/hatch/workspace/holomapper/holomapper.html?v=1974',
  { waitUntil: 'domcontentloaded' });
await sleep(2500);
st = await state();
check('reload persists stack x3 + badge', st.stack === 3 && /×3/.test(st.badge||''),
  JSON.stringify(st));

/* reverse: fresh layer/clip, build nested in Studio -> deck badge */
const rev = await ev(() => {
  assignSourceToClip(1, 0, 4); fireClipNow(1, 0); selectClip(1, 0);
  openNodes(1, { c: 0, src: 4 });
  neInsertTemplate('nested');
  return { stack: clipStackAt(1,0) ? clipStackAt(1,0).n : null };
});
await sleep(600);
await page.keyboard.press('Tab'); await sleep(700);
const revBadge = await ev(() =>
  document.querySelector('.clip[data-i="1"][data-k="0"] .cname')?.textContent);
check('Studio-built nested -> stacked clip badge on deck',
  rev.stack >= 2 && /×/.test(revBadge || ''), JSON.stringify({ rev, revBadge }));

/* non-cloner drop replaces stack */
await ev(() => { assignSourceToClip(0, 0, 2); });
await sleep(500);
st = await state();
check('non-cloner source replaces stacked clip', st.src === 2 && !st.stack, JSON.stringify(st));

check('no page errors', errors.length === 0, errors.join(' | '));
console.log(`\n${pass} pass, ${fail} fail`);
await browser.close();
process.exit(fail ? 1 : 0);
