/* v1.9.63: preview/output monitors fill their dock panels to the bottom.
   Geometry checks in headless Chromium at several viewports + phone/tablet. */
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

async function openPage(w, h, device) {
  const page = await browser.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width: w, height: h });
  const q = device ? `?fresh=1&device=${device}` : '?fresh=1';
  await page.goto('file:///home/hatch/workspace/holomapper/holomapper.html' + q, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof S !== 'undefined' && document.querySelector('#pvmon'),
    { timeout: 30000 });
  await sleep(2200);
  return page;
}
const geom = page => page.evaluate(() => {
  const r = s => { const e = document.querySelector(s); if (!e) return null;
    const b = e.getBoundingClientRect();
    return { top: b.top, bottom: b.bottom, left: b.left, right: b.right,
             w: b.width, h: b.height }; };
  const cs = s => { const e = document.querySelector(s);
    return e ? getComputedStyle(e).objectFit : null; };
  return {
    pvPanel: r('.dockpanel[data-panel="preview"]'), pvWrap: r('#pvmonwrap'),
    pvCol: (()=>{const e=document.querySelector('.dockpanel[data-panel="preview"]');const c=e&&e.closest('.dockcol');if(!c)return null;const b=c.getBoundingClientRect();return{top:b.top,bottom:b.bottom,w:b.width,h:b.height};})(), main: r('#main'),
    pvMon: r('#pvmon'), pvCv: r('#pv'),
    outPanel: r('.dockpanel[data-panel="output"]'), outWrap: r('#outmonwrap'),
    outMon: r('#outmon'), glCv: r('#gl'), master: r('#masterbar'),
    pvFit: cs('#pv'), glFit: cs('#gl'),
    version: (typeof APP_VERSION !== 'undefined') ? APP_VERSION : null,
    device: document.documentElement.dataset.device,
    vh: window.innerHeight,
  };
});
const gap = (a, b) => Math.round((a.bottom - b.bottom) * 10) / 10;

function checkDesktop(tag, g) {
  console.log(`  [${tag}] pvPanel h=${Math.round(g.pvPanel.h)} pvMon h=${Math.round(g.pvMon.h)} ` +
    `pvGap=${gap(g.pvPanel, g.pvMon)}px outPanel h=${Math.round(g.outPanel.h)} ` +
    `outMon h=${Math.round(g.outMon.h)} master h=${Math.round(g.master.h)} ` +
    `outGap=${gap(g.outPanel, g.master)}px`);
  check(`${tag}: preview fills panel to bottom`, Math.abs(gap(g.pvPanel, g.pvMon)) <= 1.5,
    `gap ${gap(g.pvPanel, g.pvMon)}px`);
  check(`${tag}: preview panel reaches bottom of UI column`, Math.abs(gap(g.pvCol, g.pvPanel)) <= 1.5,
    `colGap ${gap(g.pvCol, g.pvPanel)}px col h=${Math.round(g.pvCol.h)}`);
  check(`${tag}: preview canvas fills monitor`, Math.abs(gap(g.pvMon, g.pvCv)) <= 1.5 &&
    Math.abs(g.pvCv.w - g.pvMon.w) <= 1.5, `canvas ${Math.round(g.pvCv.w)}x${Math.round(g.pvCv.h)}`);
  check(`${tag}: output+masterbar fill panel to bottom`, Math.abs(gap(g.outPanel, g.master)) <= 1.5,
    `gap ${gap(g.outPanel, g.master)}px`);
  check(`${tag}: masterbar pinned under output, visible`,
    Math.abs(g.master.top - g.outMon.bottom) <= 1.5 && g.master.h > 20,
    `master top-outMon bottom=${Math.round(g.master.top - g.outMon.bottom)}px h=${Math.round(g.master.h)}`);
  check(`${tag}: object-fit contain both canvases`, g.pvFit === 'contain' && g.glFit === 'contain',
    `pv=${g.pvFit} gl=${g.glFit}`);
}

/* ---- desktop, three viewports (resize on one page) ---- */
const page = await openPage(1600, 1000);
let g = await geom(page);
check('version 1.9.63', g.version === '1.9.63', String(g.version));
checkDesktop('1600x1000', g);
await page.screenshot({ path: '/home/hatch/workspace/holomapper/checks/v1963_shot.png' });
await page.setViewport({ width: 1280, height: 720 }); await sleep(700);
checkDesktop('1280x720', await geom(page));
await page.setViewport({ width: 1920, height: 1200 }); await sleep(700);
checkDesktop('1920x1200', await geom(page));
await page.setViewport({ width: 1600, height: 1000 }); await sleep(700);

/* ---- drag the output/preview divider: preview taller, still fills ---- */
const div = await page.evaluate(() => {
  const out = document.querySelector('.dockpanel[data-panel="output"]');
  const col = out.closest('.dockcol');
  const dh = col.querySelector(':scope > .dockhdiv');
  const b = dh.getBoundingClientRect();
  return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
});
await page.mouse.move(div.x, div.y); await page.mouse.down();
await page.mouse.move(div.x, div.y - 140, { steps: 12 }); await page.mouse.up();
await sleep(700);
g = await geom(page);
check('divider drag made preview taller', g.pvMon.h > 260, `pvMon h=${Math.round(g.pvMon.h)}`);
checkDesktop('after divider drag', g);
await page.setViewport({ width: 1280, height: 800 }); await sleep(700);
checkDesktop('divider drag + resize 1280x800', await geom(page));
await page.setViewport({ width: 1600, height: 1000 }); await sleep(700);

/* ---- PERFORM mode unchanged ---- */
await page.evaluate(() => { document.body.classList.add('perform'); });
await sleep(500);
g = await geom(page);
check('perform: preview hidden, output fills above masterbar',
  g.pvMon.h === 0 && Math.abs(g.master.top - g.outMon.bottom) <= 1.5 && g.outMon.h > 400,
  `pvMon h=${Math.round(g.pvMon.h)} outMon h=${Math.round(g.outMon.h)}`);
await page.evaluate(() => { document.body.classList.remove('perform'); });
await sleep(500);
checkDesktop('perform exit', await geom(page));
await page.close();

/* ---- phone + tablet stacked ---- */
for (const [dev, w, h] of [['phone', 390, 844], ['tablet', 820, 1180]]) {
  const p = await openPage(w, h, dev);
  const gg = await geom(p);
  console.log(`  [${dev}] device=${gg.device} pvMon ${Math.round(gg.pvMon.w)}x${Math.round(gg.pvMon.h)} ` +
    `outMon ${Math.round(gg.outMon.w)}x${Math.round(gg.outMon.h)} pvGap=${gap(gg.pvPanel, gg.pvMon)}px ` +
    `outGap=${gap(gg.outPanel, gg.master)}px`);
  check(`${dev}: device detected`, gg.device === dev, gg.device);
  check(`${dev}: preview sane 16:9-ish, no collapse/balloon`,
    gg.pvMon.h > 100 && gg.pvMon.h < gg.vh * 0.65 &&
    Math.abs(gg.pvMon.w / gg.pvMon.h - 16 / 9) < 0.35,
    `${Math.round(gg.pvMon.w)}x${Math.round(gg.pvMon.h)}`);
  check(`${dev}: preview fills panel, canvas fills monitor`,
    Math.abs(gap(gg.pvPanel, gg.pvMon)) <= 1.5 && Math.abs(gap(gg.pvMon, gg.pvCv)) <= 1.5,
    `panelGap ${gap(gg.pvPanel, gg.pvMon)}px canvasGap ${gap(gg.pvMon, gg.pvCv)}px`);
  check(`${dev}: output sane + masterbar below it, fills panel`,
    gg.outMon.h > 100 && gg.outMon.h < gg.vh * 0.65 &&
    Math.abs(gg.master.top - gg.outMon.bottom) <= 1.5 &&
    Math.abs(gap(gg.outPanel, gg.master)) <= 1.5,
    `outMon h=${Math.round(gg.outMon.h)} gap ${gap(gg.outPanel, gg.master)}px`);
  check(`${dev}: object-fit contain`, gg.pvFit === 'contain' && gg.glFit === 'contain',
    `pv=${gg.pvFit} gl=${gg.glFit}`);
  await p.close();
}

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`\n${pass}/${pass + fail} checks passed`);
await browser.close();
process.exit(fail ? 1 : 0);
