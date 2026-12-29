// Dev-only browser smoke test: drives the built single-file app in real Chrome.
import { chromium } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'shots');
fs.mkdirSync(outDir, { recursive: true });

const url = 'file:///' + path.join(root, 'dist', 'index.html').replace(/\\/g, '/');
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-gpu-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));

await page.goto(url);
await page.waitForTimeout(1500);
await page.screenshot({ path: path.join(outDir, '01-welcome.png') });

// close welcome, load demo car
const demo = page.locator('#welcome-demo');
if (await demo.count()) await demo.click();
await page.waitForTimeout(1200);
await page.screenshot({ path: path.join(outDir, '02-car.png') });

console.log('parts', await page.evaluate(() => window.__app.model.parts.length));
console.log('LOGS:\n' + logs.join('\n'));
await browser.close();
