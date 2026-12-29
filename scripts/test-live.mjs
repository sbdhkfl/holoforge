// Verifies the deployed GitHub Pages app loads and works in real Chrome over https.
import { chromium } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(path.resolve(__dirname, '..'), 'shots');
fs.mkdirSync(outDir, { recursive: true });
const URL = process.env.HOLO_URL || 'https://sbdhkfl.github.io/holoforge/';

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-gpu-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text().slice(0, 160)); });
const res = await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
await page.waitForTimeout(2200);
const title = await page.title();
const hasWelcome = (await page.locator('#welcome-start').count()) > 0;
if (hasWelcome) await page.locator('#welcome-start').click();
await page.waitForTimeout(600);
const info = await page.evaluate(async () => {
  const app = window.__app;
  const sw = 'serviceWorker' in navigator ? await Promise.race([navigator.serviceWorker.ready.then((r) => !!(r && r.active)), new Promise((r) => setTimeout(() => r(false), 9000))]) : false;
  return { app: !!app, parts: app ? app.model.parts.length : -1, tools: document.querySelectorAll('#dock .tool').length, sw, ai: !!app?.ai, manifest: !!document.querySelector('link[rel="manifest"]'), install: !document.getElementById('btn-install')?.classList.contains('hidden') };
});
await page.screenshot({ path: path.join(outDir, 'live-pages.png') });
check('HTTP 200 from GitHub Pages', res?.status() === 200);
check('app boots and renders the HUD', info.app && info.tools >= 14, JSON.stringify(info));
check('service worker active on the live site', info.sw === true);
check('AI mode + install button available on live site', info.ai && info.manifest && info.install, JSON.stringify({ ai: info.ai, manifest: info.manifest, install: info.install }));
check('no runtime console/page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log('TITLE:', title, '| PARTS:', info.parts);
await browser.close();

function check(name, cond, extra = '') { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`); if (!cond) process.exitCode = 1; }
