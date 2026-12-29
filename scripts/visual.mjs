// Dev-only visual pass: screenshots at several laptop viewports + several library models.
import { chromium } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'shots');
fs.mkdirSync(outDir, { recursive: true });
const url = 'file:///' + path.join(root, 'dist', 'index.html').replace(/\\/g, '/');
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-gpu-sandbox'] });

async function open(w, h, label) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`[${label}] PAGEERR`, e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log(`[${label}] ERR`, m.text().slice(0, 200)); });
  await page.goto(url);
  await page.waitForTimeout(1500);
  return page;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 1) small laptop viewports
for (const [w, h] of [[1366, 768], [1024, 600], [1920, 1080]]) {
  const page = await open(w, h, `${w}x${h}`);
  await page.screenshot({ path: path.join(outDir, `v-welcome-${w}.png`) });
  await page.locator('#welcome-start').click();
  await sleep(600);
  await page.evaluate(() => { window.__app.addCatalog('car'); });
  await sleep(1400);
  await page.screenshot({ path: path.join(outDir, `v-car-${w}.png`) });
  // select one part through the API and open the outliner tab
  await page.evaluate(() => { const app = window.__app; const p = app.model.parts.find((x) => x.name === 'Windows'); app.model.setSelection([p.id]); });
  await sleep(700);
  await page.screenshot({ path: path.join(outDir, `v-sel-${w}.png`) });
  await page.context().close();
}

// 2) library model showcase at 1440x900
const page = await open(1440, 900, 'models');
await page.locator('#welcome-start').click();
await sleep(400);
const names = ['bicycle', 'drone', 'smartphone', 'laptop', 'headphones', 'watch', 'camera', 'house', 'chair', 'table', 'lamp', 'engine', 'globe', 'telescope'];
for (const n of names) {
  await page.evaluate((id) => { const app = window.__app; app.model.clearAll(false); app.model.undoStack = []; app.model.redoStack = []; app.bus.emit('history'); app.addCatalog(id); app.model.clearSelection(); }, n);
  await sleep(1500);
  await page.screenshot({ path: path.join(outDir, `m-${n}.png`) });
}
// subatomic + a heavy atom
await page.evaluate(() => { const app = window.__app; app.model.clearAll(false); app.model.undoStack = []; app.model.redoStack = []; app.bus.emit('history'); app.addSubatomic('proton'); app.addSubatomic('neutron'); });
await sleep(1500);
await page.screenshot({ path: path.join(outDir, 'm-subatomic.png') });
await page.evaluate(() => { const app = window.__app; app.model.clearAll(false); app.model.undoStack = []; app.model.redoStack = []; app.bus.emit('history'); app.addAtom(79); });
await sleep(1800);
await page.screenshot({ path: path.join(outDir, 'm-gold-atom.png') });
await page.context().close();
await browser.close();
console.log('done');
