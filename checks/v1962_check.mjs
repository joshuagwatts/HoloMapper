/* v1.9.62: keyboard learn + source drag-drop fix + finder preview tabs.
   Real keyboard/mouse/drag events in headless Chromium. */
import puppeteer from 'puppeteer-core';
import { writeFileSync, readFileSync } from 'fs';
import { createHash } from 'crypto';
writeFileSync('/tmp/webgl-policy.txt', 'hatch-webgl-all-origins-v1\n');
const sha = createHash('sha256').update(readFileSync('/tmp/webgl-policy.txt')).digest('hex');
const browser = await puppeteer.launch({ executablePath: '/opt/meta-chromium/chrome',
  args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio',
    '--allow-file-access-from-files','--hatch-webgl-allowed-domains-file=/tmp/webgl-policy.txt',
    '--hatch-webgl-allowed-domains-sha256=' + sha] });
const page = await browser.newPage();
await page.setViewport({ width: 1600, height: 1000 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
let pass = 0, fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ev = (fn, ...a) => page.evaluate(fn, ...a);
await page.goto('file:///home/hatch/workspace/holomapper/holomapper.html?fresh=1', { waitUntil: 'load' });
await page.waitForFunction(() => typeof S !== 'undefined' && document.querySelector('#btnKeyLearn'), { timeout: 30000 });
await sleep(2500);
const blur = () => ev(() => { if (document.activeElement) document.activeElement.blur(); });
async function ctrlShiftK() {
  await page.keyboard.down('Control'); await page.keyboard.down('Shift');
  await page.keyboard.press('k');
  await page.keyboard.up('Shift'); await page.keyboard.up('Control');
  await sleep(150);
}
async function center(sel) {
  return ev((s) => {
    const e = document.querySelector(s); if (!e) return null;
    e.scrollIntoView({ block: 'center' });
    const r = e.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, sel);
}
async function clickSel(sel) {
  await center(sel); await sleep(300);
  const c = await ev((s2) => {
    const e = document.querySelector(s2); const r = e.getBoundingClientRect();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    const hit = document.elementFromPoint(x, y);
    return { x, y, hit: hit ? (hit.className || hit.tagName) : 'none' };
  }, sel);
  await page.mouse.click(c.x, c.y); await sleep(200);
  return c;
}
async function drag(fromSel, toSel) {
  const a = await center(fromSel); await sleep(150);
  const b = await center(toSel); await sleep(150);
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move(a.x + 25, a.y + 8, { steps: 5 }); await sleep(250);
  await page.mouse.move(b.x, b.y, { steps: 22 }); await sleep(250);
  await page.mouse.move(b.x + 4, b.y + 2, { steps: 3 }); await sleep(250);
  const hl = await ev(() => [...document.querySelectorAll('.clip.fxdrop,.clip.drophl')]
    .map(c => c.dataset.i + '.' + c.dataset.k));
  await page.mouse.move(b.x, b.y, { steps: 2 }); await sleep(150);
  await page.mouse.up(); await sleep(500);
  return hl;
}

/* ================= KEYBOARD LEARN ================= */
check('version 1.9.62', await ev(() => APP_VERSION) === '1.9.62');
check('Keyboard Learn button + shortcut title', await ev(() =>
  document.querySelector('#btnKeyLearn').title.includes('Ctrl+Shift+K')));
await blur(); await ctrlShiftK();
check('Ctrl+Shift+K arms keyboard learn', await ev(() =>
  keyLearnArmed && document.body.classList.contains('keylearn')));
const opBefore = await ev(() => { setParam('L0.op', 0.5); return S.params['L0.op']; });
await clickSel('.vfad[data-ctrl="L0.op"]');
check('click fader while armed = pending, fader unmoved', await ev(() =>
  pendingKeyCtrl === 'L0.op' && Math.abs(S.params['L0.op'] - 0.5) < 0.001 &&
  document.querySelector('#keystat').textContent.includes('press a key')));
await page.keyboard.press('q'); await sleep(200);
check('press Q binds step+ and disarms', await ev(() =>
  !keyLearnArmed && S.keys.length === 1 && S.keys[0].id === 'L0.op' &&
  S.keys[0].mode === 'step+' && document.querySelector('#keystat').textContent.includes('Q ->')));
await blur(); await page.keyboard.press('q'); await sleep(150);
check('Q steps opacity +5%', Math.abs(await ev(() => S.params['L0.op']) - 0.55) < 0.001,
  'op=' + await ev(() => S.params['L0.op']));
/* second key same control, mode dropdown to Step - */
await ctrlShiftK(); await clickSel('.vfad[data-ctrl="L0.op"]');
await page.keyboard.down('Shift'); await page.keyboard.press('q'); await page.keyboard.up('Shift');
await sleep(200);
check('Shift+Q second binding same control', await ev(() => S.keys.length === 2));
await ev(() => {
  const sel = document.querySelectorAll('#keylist .keymode')[1];
  sel.value = 'step-'; sel.dispatchEvent(new Event('change', { bubbles: true }));
});
await blur();
await page.keyboard.down('Shift'); await page.keyboard.press('q'); await page.keyboard.up('Shift');
await sleep(150);
check('Shift+Q steps -5% after mode change', Math.abs(await ev(() => S.params['L0.op']) - 0.5) < 0.001);
/* rebind Q to bypass (X/B/S/select learnable) */
check('X/B/S/select have data-ctrl', await ev(() =>
  ['L0.eject','L0.bypass','L0.solo','L0.select'].every(id =>
    document.querySelector(`[data-ctrl="${id}"]`))));
await ctrlShiftK(); await clickSel('[data-ctrl="L0.bypass"]');
const bypBefore = await ev(() => S.layers[0].bypass);
await page.keyboard.press('q'); await sleep(200);
check('rebind Q replaces old, status says so', await ev(() =>
  S.keys.length === 2 && S.keys.some(b => b.code === 'KeyQ' && !b.shift && b.id === 'L0.bypass') &&
  document.querySelector('#keystat').textContent.includes('replaced')));
check('learn click did not toggle bypass', await ev((b) => S.layers[0].bypass === b, bypBefore));
await blur(); await page.keyboard.press('q'); await sleep(150);
check('Q toggles bypass (toggle default)', await ev((b) => S.layers[0].bypass === !b, bypBefore));
await page.keyboard.press('q'); await sleep(150);
/* marker */
check('bound marker class + title', await ev(() => {
  const e = document.querySelector('[data-ctrl="L0.bypass"]');
  return e.classList.contains('kb-bound') && e.title.includes('[Key: Q]');
}));
/* built-in collision: F bound to clip wins over fullscreen */
await ctrlShiftK(); await clickSel('.clip[data-i="0"][data-k="1"] .cthumb');
await page.keyboard.press('f'); await sleep(200);
check('binding F warns override fullscreen', await ev(() =>
  document.querySelector('#keystat').textContent.includes('overrides F fullscreen')));
await ev(() => { S.fired[0] = null; S.snap = 'none'; });
await blur(); await page.keyboard.press('f'); await sleep(600);
check('F fires bound clip, no fullscreen', await ev(() =>
  S.fired[0] === 1 && !document.fullscreenElement));
/* Esc: cancel pending, then disarm */
await ctrlShiftK(); await clickSel('.vfad[data-ctrl="L0.op"]');
await page.keyboard.press('Escape'); await sleep(150);
check('Esc cancels pending, stays armed', await ev(() => keyLearnArmed && !pendingKeyCtrl));
await page.keyboard.press('Escape'); await sleep(150);
check('Esc again disarms', await ev(() => !keyLearnArmed));
/* reserved: Ctrl+Shift+K while pending disarms, never binds */
const keysN = await ev(() => S.keys.length);
await ctrlShiftK(); await clickSel('.vfad[data-ctrl="L0.op"]'); await ctrlShiftK();
check('Ctrl+Shift+K while pending disarms, no bind', await ev((n) =>
  !keyLearnArmed && S.keys.length === n, keysN));
/* modifier-only never binds */
await ctrlShiftK(); await clickSel('.vfad[data-ctrl="L0.op"]');
await page.keyboard.down('Shift'); await sleep(150); await page.keyboard.up('Shift'); await sleep(150);
check('modifier-only press keeps pending', await ev(() => pendingKeyCtrl === 'L0.op'));
await page.keyboard.press('w'); await sleep(200);
check('W then binds', await ev(() => S.keys.some(b => b.code === 'KeyW' && b.id === 'L0.op')));
/* typing guard */
await ev(() => document.querySelector('#presetName').focus());
const byp2 = await ev(() => S.layers[0].bypass);
await page.keyboard.press('q'); await sleep(150);
check('bound key ignored while typing', await ev((b) => S.layers[0].bypass === b, byp2));
await ctrlShiftK();
check('Ctrl+Shift+K works while typing', await ev(() => keyLearnArmed));
await page.keyboard.press('Escape'); await sleep(150);
await blur();
/* modes: momentary, cycle, repeat rules via real keys after bindKey */
await ev(() => {
  S.keys = []; bindKey('macro0', { code: 'KeyR', ctrl: false, alt: false, shift: false, meta: false });
  S.keys[0].mode = 'momentary'; setMacro(0, 0.2); renderKeyList();
});
await page.keyboard.down('r'); await sleep(200);
check('momentary hold = 100%', Math.abs(await ev(() => S.macros[0].val) - 1) < 0.001);
await page.keyboard.up('r'); await sleep(200);
check('momentary release restores', Math.abs(await ev(() => S.macros[0].val) - 0.2) < 0.001);
await ev(() => {
  bindKey('L0.src', { code: 'KeyE', ctrl: false, alt: false, shift: false, meta: false });
  setParam('L0.src', 0);
});
const srcMode = await ev(() => S.keys.find(b => b.code === 'KeyE').mode);
await page.keyboard.press('e'); await sleep(200);
check('discrete default cycle advances', srcMode === 'cycle' &&
  await ev(() => S.params['L0.src']) > 0, 'mode=' + srcMode);
const rep = await ev(() => {
  bindKey('L0.bypass', { code: 'KeyG', ctrl: false, alt: false, shift: false, meta: false });
  const before = S.layers[0].bypass;
  document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG', key: 'g', repeat: true, bubbles: true }));
  const afterRepeat = S.layers[0].bypass;
  bindKey('L0.op', { code: 'KeyH', ctrl: false, alt: false, shift: false, meta: false });
  setParam('L0.op', 0.5);
  document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyH', key: 'h', repeat: true, bubbles: true }));
  return { before, afterRepeat, op: S.params['L0.op'] };
});
check('repeat ignored for toggle, allowed for step',
  rep.before === rep.afterRepeat && Math.abs(rep.op - 0.55) < 0.001, JSON.stringify(rep));
check('sanitizeKeys drops junk/reserved, dedupes', await ev(() => {
  const s = sanitizeKeys([null, { code: 'Escape', id: 'x' }, { code: 'KeyQ', id: 'a', mode: 'bogus' },
    { code: 'KeyQ', id: 'b', mode: 'toggle' }, { code: 'KeyK', shift: true, ctrl: true, id: 'c' }]);
  return s.length === 1 && s[0].id === 'b' && s[0].mode === 'toggle';
}));
/* mutual disarm */
await ev(() => { setKeyLearn(true); setLearn(true); });
check('arming MIDI disarms keyboard', await ev(() => learnArmed && !keyLearnArmed));
await ev(() => setKeyLearn(true));
check('arming keyboard disarms MIDI', await ev(() => keyLearnArmed && !learnArmed));
await ev(() => setKeyLearn(false));
/* persistence: LS + reload + snapshot */
await ev(() => saveState()); await sleep(700);
check('LS_KEYS persisted', await ev(() => {
  const k = JSON.parse(localStorage.getItem('holomapper.keys.v1') || '[]');
  return k.length === S.keys.length && k.length > 0;
}));
const keysBeforeReload = await ev(() => JSON.stringify(S.keys));
await page.goto('file:///home/hatch/workspace/holomapper/holomapper.html', { waitUntil: 'load' }); await sleep(2500);
check('bindings survive reload', await ev((j) => JSON.stringify(S.keys) === j, keysBeforeReload));
check('snapshot carries keys, apply restores', await ev(() => {
  const snap = snapshot(); const n = snap.keys.length;
  S.keys = []; applySnapshot(snap);
  return n > 0 && S.keys.length === n;
}));
await sleep(500);

/* ================= DRAG-DROP ================= */
await ev(() => document.querySelector('[data-btab="src"]').click()); await sleep(400);
await ev(() => { S.clips[3][5] = null; buildDeck(); });
const hl1 = await drag('.srcrow[data-src-idx="2"] .srcname', '.clip[data-i="3"][data-k="5"] .cthumb');
check('drop highlight showed during source drag', hl1.includes('3.5'), hl1.join(','));
check('source drag loads into empty clip', await ev(() => S.clips[3][5] === 2));
check('clip name updated after drop', await ev(() =>
  document.querySelector('.clip[data-i="3"][data-k="5"] .cname').textContent.includes('Nebula')));
check('highlight cleared after drop', await ev(() =>
  !document.querySelector('.clip.fxdrop,.clip.drophl')));
/* occupied + fired: takeover */
await ev(() => { S.clips[0][0] = 0; fireClipNow(0, 0); buildDeck(); syncDeckSel(); });
await sleep(300);
await drag('.srcrow[data-src-idx="1"] .srcname', '.clip[data-i="0"][data-k="0"] .cthumb');
check('drop on fired clip loads + layer switches live', await ev(() =>
  S.clips[0][0] === 1 && S.layers[0].src === 1 && S.fired[0] === 0),
  await ev(() => `clip=${S.clips[0][0]} layerSrc=${S.layers[0].src} fired=${S.fired[0]}`));
/* FX drag (same root cause) */
await ev(() => document.querySelector('[data-btab="fx"]').click()); await sleep(400);
const fxBefore = await ev(() => (S.clipFx[1][2] || []).length);
await drag('.fxrow[data-fxkey="kaleido"] .fxn', '.clip[data-i="1"][data-k="2"] .cthumb');
check('FX drag onto clip adds to chain', await ev((n) => (S.clipFx[1][2] || []).length === n + 1, fxBefore));
/* clip move drag still works */
await ev(() => { S.clips[2][6] = null; S.clips[2][1] = 3; buildDeck(); }); await sleep(300);
await drag('.clip[data-i="2"][data-k="1"] .cthumb', '.clip[data-i="2"][data-k="6"] .cthumb');
check('clip move drag still works', await ev(() => S.clips[2][6] === 3 && S.clips[2][1] === null),
  await ev(() => `dst=${S.clips[2][6]} src=${S.clips[2][1]}`));
/* phone tap-to-place shared assign */
check('phone placeTap loads source', await ev(() => {
  armPlace({ kind: 'src', si: 1, label: 'Flow Field' });
  const ok = window.placeTap(1, 6);
  return ok && S.clips[1][6] === 1;
}));

/* ================= FINDER PREVIEW ================= */
await ev(() => document.querySelector('[data-btab="src"]').click()); await sleep(400);
const stateBefore = await ev(() => JSON.stringify({ c: S.clips, f: S.fired }));
await clickSel('.pvtab[data-pv-src="2"]'); await sleep(600);
check('source preview tab sets finder preview + label', await ev(() =>
  pvFinder && pvFinder.kind === 'src' && pvFinder.si === 2 &&
  document.querySelector('#pvlab').textContent.includes('Nebula') &&
  document.querySelector('#pvlab').textContent.includes('finder')));
check('preview tab selected state', await ev(() =>
  document.querySelector('.pvtab[data-pv-src="2"]').classList.contains('on')));
check('preview does not load/fire anything', await ev((j) =>
  JSON.stringify({ c: S.clips, f: S.fired }) === j, stateBefore));
const px1 = await ev(() => {
  const cv = document.querySelector('#pv'), g = cv.getContext('2d');
  const d = g.getImageData(0, 0, cv.width, cv.height).data;
  let sum = 0, sq = 0, n = 0;
  for (let i = 0; i < d.length; i += 16) { const v = d[i] + d[i+1] + d[i+2]; sum += v; sq += v * v; n++; }
  const mean = sum / n; return { mean, sd: Math.sqrt(sq / n - mean * mean) };
});
check('preview canvas shows real image (variance)', px1.sd > 5, JSON.stringify(px1));
await clickSel('.pvtab[data-pv-src="0"]'); await sleep(600);
const px2 = await ev(() => {
  const cv = document.querySelector('#pv'), g = cv.getContext('2d');
  const d = g.getImageData(0, 0, cv.width, cv.height).data;
  let sum = 0, n = 0;
  for (let i = 0; i < d.length; i += 16) { sum += d[i] + d[i+1] + d[i+2]; n++; }
  return sum / n;
});
check('switching source tab changes preview pixels', Math.abs(px2 - px1.mean) > 1,
  `nebula=${px1.mean.toFixed(1)} tunnel=${px2.toFixed(1)}`);
await clickSel('.pvtab[data-pv-src="0"]'); await sleep(300);
check('same tab again clears preview', await ev(() => pvFinder === null));
/* FX preview */
await ev(() => document.querySelector('[data-btab="fx"]').click()); await sleep(400);
const chainsBefore = await ev(() => JSON.stringify({
  comp: S.compFx.length, layer: S.layerFx.map(a => a.length),
  clip: S.clipFx.map(r => r.map(a => a.length)) }));
const fxHit = await clickSel('.pvtab[data-pv-fx="kaleido"]'); await sleep(600);
console.log('  fx tab click hit:', JSON.stringify(fxHit),
  'pvFinder=', await ev(() => JSON.stringify(pvFinder)),
  'label=', await ev(() => document.querySelector('#pvlab').textContent));
check('FX preview tab sets preview + label', await ev(() =>
  pvFinder && pvFinder.kind === 'fx' && pvFinder.key === 'kaleido' &&
  document.querySelector('#pvlab').textContent.includes('Kaleido')));
check('FX preview adds nothing to any chain', await ev((j) => JSON.stringify({
  comp: S.compFx.length, layer: S.layerFx.map(a => a.length),
  clip: S.clipFx.map(r => r.map(a => a.length)) }) === j, chainsBefore));
/* row body FX click still adds */
const invHit = await clickSel('.fxrow[data-fxkey="invert"] .fxn'); await sleep(400);
console.log('  fx body click hit:', JSON.stringify(invHit),
  'sel=', await ev(() => JSON.stringify(S.sel)),
  'pvFinder=', await ev(() => JSON.stringify(pvFinder && pvFinder.key)),
  'chains=', await ev(() => JSON.stringify({comp:S.compFx.length,
    layer:S.layerFx.map(a=>a.length), clip:S.clipFx.map(r=>r.map(a=>a.length))})));
check('FX row body click still adds', await ev((j) => {
  const now = S.compFx.length + S.layerFx.flat().length + S.clipFx.flat(2).length;
  const before = JSON.parse(j);
  const was = before.comp + before.layer.reduce((a,b)=>a+b,0) +
    before.clip.flat().reduce((a,b)=>a+b,0);
  return now === was + 1;
}, chainsBefore));
/* clip select clears finder */
await ev(() => toggleFinderPreview({ kind: 'src', si: 2 }));
await clickSel('.clip[data-i="0"][data-k="2"] .cname'); await sleep(300);
check('selecting a clip clears finder preview', await ev(() => pvFinder === null));
/* webcam tab: no permission prompt */
await ev(() => document.querySelector('[data-btab="src"]').click()); await sleep(400);
const camSi = await ev(() => camIdx());
await clickSel(`.pvtab[data-pv-src="${camSi}"]`); await sleep(600);
check('webcam preview tab: preview set, camera not started', await ev(() =>
  pvFinder && pvFinder.si === camIdx() && camState === 'off'),
  'camState=' + await ev(() => camState));
await ev(() => clearFinderPreview());
/* row thumbs painted */
await sleep(1500);
check('finder row thumbs painted (non-blank)', await ev(() => {
  const cv = document.querySelector('.pvtab[data-pv-src="2"] .pvthumb');
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let nz = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i+1] + d[i+2] > 30) nz++;
  return nz > 100;
}));
await page.screenshot({ path: 'checks/v1962_shot.png' });
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`\n${pass}/${pass + fail} checks pass`);
await browser.close();
process.exit(fail ? 1 : 0);
