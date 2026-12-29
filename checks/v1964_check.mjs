/* v1.9.64: Properties follow selection (+ Settings toggle, L5-8 props). */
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
const check = (name, ok, extra = '') => {
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
};
const errors = [];
const FILE = 'file:///home/hatch/workspace/holomapper/holomapper.html';

async function openPage(w, h, device) {
  const page = await browser.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width: w, height: h });
  const q = device ? `?fresh=1&device=${device}` : '?fresh=1';
  await page.goto(FILE + q, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.querySelector('#pvmon'),
    { timeout: 30000 });
  await sleep(2200);
  return page;
}
const state = page => page.evaluate(() => ({
  version: APP_VERSION, followSel: S.followSel, sel: S.sel, selLayer: S.selLayer,
  propsLayer, propsClip, numLayers: numLayers(), fired: S.fired.slice(),
  layerTitle: (document.querySelector('#ptab-layer .ptitle')||{}).textContent || '',
  clipTitle: (document.querySelector('#ptab-clip .ptitle')||{}).textContent || '',
  inspTitle: (document.querySelector('#cibody .ptitle')||{}).textContent || '',
  tab: (document.querySelector('#ptabbar button.on')||{}).dataset?.ptab || '',
  pvLab: document.querySelector('#pvlab').textContent,
  ckFollow: (() => { const c = document.querySelector('#ckFollowSel');
    return c ? c.checked : null; })(),
  settingsLabel: [...document.querySelectorAll('#ptab-comp summary')]
    .map(e => e.textContent.trim()).join('|'),
}));
const click = async (page, sel) => { await page.click(sel); await sleep(250); };

const page = await openPage(1600, 1000);
let s = await state(page);
check('version 1.9.64', s.version === '1.9.64', s.version);
check('follow default ON + checkbox checked', s.followSel === true && s.ckFollow === true);
check('Settings section in Composition tab', /Settings/.test(s.settingsLabel), s.settingsLabel);

/* select L2 by its name button */
await click(page, '.lstrip[data-i="1"] .lname');
s = await state(page);
check('select L2 -> Layer props L2, Layer tab', s.layerTitle.includes('L2') && s.tab === 'layer',
  `${s.layerTitle} tab=${s.tab}`);
check('select L2 -> Clip props on L2 (fired/prev/first rule)',
  s.propsClip.i === 1 && s.clipTitle.includes('L2'), `${s.clipTitle} propsClip=${JSON.stringify(s.propsClip)}`);
check('select L2 -> inspector follows props clip', s.inspTitle.includes('L2'), s.inspTitle);

/* manual tab flip: no stale, selection untouched */
await click(page, '#ptabbar button[data-ptab="clip"]');
s = await state(page);
check('flip to Clip tab: L2 clip shown, sel still layer L2',
  s.clipTitle.includes('L2') && s.sel.kind === 'layer' && s.sel.i === 1,
  `${s.clipTitle} sel=${JSON.stringify(s.sel)}`);
await click(page, '#ptabbar button[data-ptab="layer"]');
s = await state(page);
check('flip back to Layer tab: L2, sel unchanged',
  s.layerTitle.includes('L2') && s.sel.kind === 'layer' && s.sel.i === 1, s.layerTitle);

/* select clip L3 C2 by name */
await click(page, '.clip[data-i="2"][data-k="1"] .cname');
s = await state(page);
check('select clip L3C2 -> Clip props + Clip tab',
  s.clipTitle.includes('L3') && s.clipTitle.includes('2') && s.tab === 'clip',
  `${s.clipTitle} tab=${s.tab}`);
check('select clip L3C2 -> Layer props L3', s.layerTitle.includes('L3'), s.layerTitle);
check('select clip L3C2 -> inspector L3 C2', s.inspTitle.includes('L3') && s.inspTitle.includes('C2'), s.inspTitle);

/* keyboard layer select */
await page.evaluate(() => document.body.focus());
await page.keyboard.press('2'); await sleep(250);
s = await state(page);
check('key 2 -> Layer props L2 + Layer tab', s.layerTitle.includes('L2') && s.tab === 'layer',
  `${s.layerTitle} tab=${s.tab}`);

/* grow to 6 layers via the + button, select L6 */
const plus = await page.$$('.layerctl .lbtn');
await plus[1].click(); await sleep(200);
const plus2 = await page.$$('.layerctl .lbtn');
await plus2[1].click(); await sleep(300);
s = await state(page);
check('grew to 6 layers', s.numLayers === 6, String(s.numLayers));
await click(page, '.lstrip[data-i="5"] .lname');
s = await state(page);
check('select L6 -> Layer props L6 (not L4)', s.layerTitle.includes('L6') && s.propsLayer === 5,
  `${s.layerTitle} propsLayer=${s.propsLayer}`);
check('select L6 -> Clip props L6 + preview label L6',
  s.clipTitle.includes('L6') && s.pvLab.includes('L6'), `${s.clipTitle} pv=${s.pvLab}`);
await page.keyboard.press('1'); await sleep(200);
await page.keyboard.press('6'); await sleep(250);
s = await state(page);
check('key 6 -> Layer props L6', s.layerTitle.includes('L6') && s.selLayer === 5, s.layerTitle);

/* toggle OFF: properties pinned, no tab switch, selection/preview move */
await click(page, '#ptabbar button[data-ptab="comp"]');
await click(page, '#ckFollowSel');
s = await state(page);
check('toggle OFF stored', s.followSel === false && s.ckFollow === false);
await click(page, '.lstrip[data-i="1"] .lname');
s = await state(page);
check('OFF select L2: sel moves, props pinned L6, tab stays comp',
  s.selLayer === 1 && s.layerTitle.includes('L6') && s.clipTitle.includes('L6') && s.tab === 'comp',
  `selLayer=${s.selLayer} ${s.layerTitle} / ${s.clipTitle} tab=${s.tab}`);
await click(page, '.clip[data-i="0"][data-k="0"] .cname');
s = await state(page);
check('OFF select clip L1C1: sel+preview move, props pinned L6, no tab switch',
  s.sel.kind === 'clip' && s.sel.i === 0 && s.pvLab.includes('L1') &&
  s.layerTitle.includes('L6') && s.clipTitle.includes('L6') && s.tab === 'comp',
  `sel=${JSON.stringify(s.sel)} pv=${s.pvLab} ${s.layerTitle} tab=${s.tab}`);
check('OFF explicit clip click still opens inspector (documented)',
  s.inspTitle.includes('L1'), s.inspTitle);

/* toggle ON: immediate sync to current selection */
await click(page, '#ptabbar button[data-ptab="comp"]');
await click(page, '#ckFollowSel');
s = await state(page);
check('toggle ON syncs to selected clip L1C1 + Clip tab',
  s.followSel === true && s.layerTitle.includes('L1') && s.clipTitle.includes('L1') && s.tab === 'clip',
  `${s.layerTitle} / ${s.clipTitle} tab=${s.tab}`);

/* keyboard/MIDI clip trigger must not yank properties/tab */
await page.evaluate(() => { S.snap = 'off'; CTRLS['clip2.3'].set(1); });
await sleep(400);
s = await state(page);
check('clip trigger (CTRLS) fires but props/tab stay L1 clip',
  s.fired[2] === 3 && s.layerTitle.includes('L1') && s.clipTitle.includes('L1') && s.tab === 'clip',
  `fired=${JSON.stringify(s.fired)} ${s.clipTitle} tab=${s.tab}`);

/* preset snapshot must not carry/flip the setting */
let preset = await page.evaluate(() => {
  const snap = snapshot();
  const has = Object.prototype.hasOwnProperty.call(snap, 'followSel');
  S.followSel = false; applySnapshot(snap);
  const afterOff = S.followSel;
  S.followSel = true; applySnapshot(snap);
  return { has, afterOff, afterOn: S.followSel };
});
await sleep(300);
check('preset snapshot excludes followSel, load does not flip it',
  preset.has === false && preset.afterOff === false && preset.afterOn === true,
  JSON.stringify(preset));

/* persistence across reload */
await page.evaluate(() => { S.followSel = false; saveState(); });
await page.waitForFunction(() => {
  try { return JSON.parse(localStorage.getItem('holomapper.state.v1')).followSel === false; }
  catch (e) { return false; }
}, { timeout: 20000 });
await page.goto(FILE, { waitUntil: 'load' });
await page.waitForFunction(() => typeof S !== 'undefined' && document.querySelector('#ckFollowSel'),
  { timeout: 30000 });
await sleep(1800);
s = await state(page);
check('reload: follow OFF persists, checkbox unchecked',
  s.followSel === false && s.ckFollow === false, `followSel=${s.followSel}`);
await page.evaluate(() => { S.followSel = true; saveState(); });
await page.waitForFunction(() => {
  try { return JSON.parse(localStorage.getItem('holomapper.state.v1')).followSel === true; }
  catch (e) { return false; }
}, { timeout: 20000 });
await page.goto(FILE, { waitUntil: 'load' });
await page.waitForFunction(() => typeof S !== 'undefined' && document.querySelector('#ckFollowSel'),
  { timeout: 30000 });
await sleep(1800);
s = await state(page);
check('reload: follow ON persists', s.followSel === true && s.ckFollow === true);
await page.screenshot({ path: '/home/hatch/workspace/holomapper/checks/v1964_shot.png' });
await page.close();

/* phone: same toggle/behavior, single Properties panel */
const ph = await openPage(390, 844, 'phone');
s = await state(ph);
check('phone: follow default ON, Settings toggle present',
  s.followSel === true && s.ckFollow === true);
await ph.evaluate(() => selectLayer(1));
await sleep(300);
s = await state(ph);
check('phone: select L2 -> Layer props L2 + Layer tab',
  s.layerTitle.includes('L2') && s.tab === 'layer', `${s.layerTitle} tab=${s.tab}`);
await ph.evaluate(() => selectClip(2, 1));
await sleep(300);
s = await state(ph);
check('phone: select clip L3C2 -> Clip props + Layer props L3',
  s.clipTitle.includes('L3') && s.layerTitle.includes('L3') && s.tab === 'clip',
  `${s.clipTitle} / ${s.layerTitle} tab=${s.tab}`);
await ph.close();

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`\n${pass}/${pass + fail} passed`);
await browser.close();
process.exit(fail ? 1 : 0);
