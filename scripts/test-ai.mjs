// Dev-only E2E test for AI Mode: mock OpenAI-compatible model + bundled local proxy + PWA checks.
import { chromium } from 'playwright-core';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'shots');
fs.mkdirSync(outDir, { recursive: true });
const fileUrl = 'file:///' + path.join(root, 'dist', 'index.html').replace(/\\/g, '/');
const MOCK_PORT = 8791;
const MOCK_BASE = `http://127.0.0.1:${MOCK_PORT}/v1`;
const PROXY_PORT = 4399;

const results = [];
const check = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`); };

/* ----------------------------- mock model server ----------------------------- */
const requests = [];
function mockReply(userText) {
  const t = String(userText);
  if (t.includes('MAKE_LAMP')) {
    return {
      say: 'Built a holographic desk lamp for you ✨ — base, stem, glowing ring head and a floating orb.',
      actions: [
        { type: 'new_scene' },
        { type: 'add_model_parts', name: 'AI Lamp', parts: [
          { shape: 'cylinder', name: 'Base', params: { rt: 0.16, rb: 0.2, h: 0.05 }, pos: [0, 0.025, 0], color: '#2b3640', material: 'steel' },
          { shape: 'cylinder', name: 'Stem', params: { rt: 0.022, rb: 0.03, h: 0.5 }, pos: [0, 0.3, 0], color: '#c9d4dc', material: 'chrome' },
          { shape: 'torus', name: 'Ring head', params: { r: 0.16, t: 0.028 }, pos: [0, 0.62, 0], color: '#ffe45e', material: 'emissive' },
        ] },
        { type: 'add_primitive', key: 'sphere', name: 'Glow orb', params: { r: 0.09 }, pos: [0, 0.5, 0], color: '#3ee8ff', material: 'emissive' },
        { type: 'view', view: 'iso' },
      ],
    };
  }
  if (t.includes('DISCOVER_NEW')) {
    return {
      say: 'Discovered Unbihexium (Z=126, N=184) — a predicted superheavy element sitting near the island of stability.',
      actions: [{ type: 'add_atom', protons: 126, neutrons: 184, electrons: 126 }, { type: 'view', view: 'iso' }],
    };
  }
  if (t.includes('TRANSMUTE_FE')) {
    return {
      say: 'Iron-56 plus one proton becomes Cobalt-57 (now an ion, since electrons were unchanged).',
      actions: [{ type: 'add_atom', protons: 26, neutrons: 30, electrons: 26 }, { type: 'adjust_atom', target: 'last', delta: { p: 1 } }],
    };
  }
  if (t.includes('ASK_ONLY')) return { say: 'Just a question answer — no actions needed.', actions: [] };
  return { say: 'Mock reply: ' + t.slice(0, 40), actions: [] };
}
const mock = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'content-type, authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
  if (req.url === '/_requests') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(requests)); return; }
  if (req.url === '/v1/chat/completions' && req.method === 'POST') {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      let p = {};
      try { p = JSON.parse(body); } catch (_) {}
      const msgs = Array.isArray(p.messages) ? p.messages : [];
      const lastUser = [...msgs].reverse().find((m) => m.role === 'user')?.content || '';
      const sys = msgs[0]?.role === 'system' ? msgs[0].content : '';
      requests.push({ auth: req.headers.authorization || null, origin: req.headers.origin || null, model: p.model, lastUser, responseFormat: p.response_format?.type || null, systemHasScene: sys.includes('CURRENT SCENE'), systemLen: sys.length, nMessages: msgs.length });
      const reply = mockReply(lastUser);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: 'mock', object: 'chat.completion', choices: [{ index: 0, message: { role: 'assistant', content: JSON.stringify(reply) }, finish_reason: 'stop' }] }));
    });
    return;
  }
  res.writeHead(404); res.end('not found');
});
await new Promise((resolve) => mock.listen(MOCK_PORT, '127.0.0.1', resolve));

/* ----------------------------- start proxy server ----------------------------- */
let proxyProc = null;
async function waitHealth(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (_) {}
    await new Promise((r) => setTimeout(r, 250));
  }
  return null;
}
proxyProc = spawn(process.execPath, [path.join(root, 'scripts', 'serve.mjs'), '--port', String(PROXY_PORT)], { cwd: root, stdio: 'ignore' });
const health = await waitHealth(`http://localhost:${PROXY_PORT}/api/ai/health`);
check('bundled app server + AI proxy starts', !!health?.ok, JSON.stringify(health));

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-gpu-sandbox'] });
const errors = [];
const attach = (page, label) => {
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(`[${label}] ${m.text()}`); console.log(`[${label}] CONSOLE.ERROR`, m.text().slice(0, 260)); } });
  page.on('pageerror', (e) => { errors.push(`[${label}] ${e.message}`); console.log(`[${label}] PAGEERROR`, e.message.slice(0, 300)); });
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ============================== 1. direct API mode (file://) ============================== */
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
attach(page, 'file');
await page.goto(fileUrl);
await sleep(1600);
await page.locator('#welcome-start').click();
await sleep(400);

check('AI chip exists in top bar', (await page.locator('#btn-ai').count()) === 1);
await page.locator('#btn-ai').click();
await sleep(300);
check('AI panel opens from the top bar', await page.locator('#ai-panel.open').count() === 1);

// configure a custom OpenAI-compatible provider pointing at the mock
await page.locator('#ai-provider').selectOption('custom');
await page.locator('#ai-base').fill(MOCK_BASE);
await page.locator('#ai-model').fill('mock-model');
await page.locator('#ai-key').fill('test-key-123');
await page.locator('#ai-quote-none, #ai-title').first().waitFor({ state: 'attached' }).catch(() => {});
check('status shows ready with provider + model', /ready · Custom OpenAI-compatible · mock-model/.test(await page.locator('#ai-status').innerText()), await page.locator('#ai-status').innerText());

const ask = async (pg, text) => {
  const before = await pg.locator('.ai-msg.bot:not(.thinking)').count();
  await pg.locator('#ai-input').fill(text);
  await pg.locator('#ai-input').press('Enter');
  await pg.waitForFunction((n) => { const ai = window.__app.ai; return ai && !ai.busy && document.querySelectorAll('.ai-msg.bot:not(.thinking)').length > n; }, before, { timeout: 30000 });
  await sleep(350);
  return pg.locator('.ai-msg.bot').last().innerText();
};

// 1a. build a design with add_model_parts + add_primitive + view
let bot = await ask(page, 'MAKE_LAMP please');
let scene = await page.evaluate(() => ({ parts: window.__app.model.parts.map((p) => ({ name: p.name, group: p.group, shape: p.shape, mat: p.material })) }));
check('AI builds a multi-part design (add_model_parts + add_primitive)', scene.parts.length === 4 && scene.parts.some((p) => p.name === 'Stem' && p.group === 'AI Lamp') && scene.parts.some((p) => p.name === 'Glow orb' && p.mat === 'emissive'), JSON.stringify(scene.parts.map((p) => p.name)));
check('AI reply text + action chips shown', /Built a holographic desk lamp/.test(bot) && (await page.locator('.ai-msg.bot').last().locator('.ai-act').count()) >= 4, `chips=${await page.locator('.ai-msg.bot').last().locator('.ai-act').count()}`);
check('mock received key, model, system prompt with scene + JSON mode', requests[0].auth === 'Bearer test-key-123' && requests[0].model === 'mock-model' && requests[0].responseFormat === 'json_object' && requests[0].systemHasScene && requests[0].systemLen > 2500, JSON.stringify({ auth: requests[0].auth, fmt: requests[0].responseFormat, sysLen: requests[0].systemLen }));
await page.screenshot({ path: path.join(outDir, 'ai-01-lamp.png') });

// 1b. discover a new element through adjust/add_atom
bot = await ask(page, 'DISCOVER_NEW superheavy element');
const atoms1 = await page.evaluate(() => { const app = window.__app; const id = app.lastAtomId(); return { id, c: app.atomCounts(id), parts: app.model.parts.length, sel: app.selectedAtomId() }; });
check('AI discovers a new predicted element (Z=126, N=184, E=126)', atoms1.c && atoms1.c.z === 126 && atoms1.c.n === 184 && atoms1.c.e === 126 && atoms1.parts === 22, JSON.stringify({ counts: atoms1.c, parts: atoms1.parts }));
check('new element appears in Atomic Lab with predicted badge', (await page.locator('.atom-name').first().textContent()).includes('Unbihexium') && /predicted/i.test(await page.locator('.atom-badges').first().innerText()), (await page.locator('.atom-name').first().textContent()));
await page.screenshot({ path: path.join(outDir, 'ai-02-discovered-element.png') });

// 1c. transmute via adjust_atom
bot = await ask(page, 'TRANSMUTE_FE now');
const atoms2 = await page.evaluate(() => { const app = window.__app; const id = app.lastAtomId(); return { c: app.atomCounts(id), parts: app.model.parts.length }; });
check('AI transmutes Fe-56 +1 proton → Co-57 ion (Z=27, E=26)', atoms2.c && atoms2.c.z === 27 && atoms2.c.n === 30 && atoms2.c.e === 26 && atoms2.parts === 32, JSON.stringify({ c: atoms2.c, parts: atoms2.parts }));
check('assistant explains transmutation', /Cobalt/.test(bot) && /proton/.test(bot), bot.slice(0, 90));

// 1d. chat-only answer executes no actions
bot = await ask(page, 'ASK_ONLY what can you do?');
const afterAsk = await page.evaluate(() => window.__app.model.parts.length);
check('chat-only reply leaves the scene untouched', afterAsk === 32 && /Just a question answer/.test(bot), `parts=${afterAsk}`);
check('history is sent back to the model on later turns', requests[requests.length - 1].nMessages >= 3, `messages=${requests[requests.length - 1].nMessages}`);

// 1e. error handling: unreachable provider shows a friendly error bubble
check('settings collapse after a successful turn', await page.locator('#ai-settings').evaluate((el) => el.classList.contains('collapsed')));
await page.locator('#ai-settings-toggle').click();
await page.locator('#ai-provider').selectOption('ollama');
await page.locator('#ai-base').fill('http://127.0.0.1:9/v1');
await page.locator('#ai-model').fill('nope');
const beforeErr = await page.locator('.ai-msg.bot').count();
await page.locator('#ai-input').fill('hello');
await page.locator('#ai-input').press('Enter');
await page.waitForFunction((n) => !window.__app.ai.busy && document.querySelectorAll('.ai-msg.bot').length > n, beforeErr, { timeout: 20000 }).catch(() => {});
await sleep(300);
const errTxt = await page.locator('.ai-msg.bot.err').last().innerText().catch(() => '');
check('unreachable local model shows a friendly error with proxy hint', /Could not reach|Network error|local/i.test(errTxt), errTxt.slice(0, 120));

// 1f. settings persist across reload (localStorage) — textarea state check via app.ai.settings
const persisted = await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('holoforge-ai-v2')); } catch (_) { return null; } });
check('AI settings persist in localStorage', persisted && persisted.provider === 'ollama' && persisted.model === 'nope', JSON.stringify({ provider: persisted?.provider, model: persisted?.model }));

// 1g. closing the panel
await page.locator('#ai-close').click();
await sleep(200);
check('AI panel closes', (await page.locator('#ai-panel.open').count()) === 0 && !(await page.locator('#btn-ai').evaluate((el) => el.classList.contains('on'))));
await ctx.close();

/* ============================== 2. served app: proxy + PWA ============================== */
const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page2 = await ctx2.newPage();
attach(page2, 'server');
const base = `http://localhost:${PROXY_PORT}/`;
await page2.goto(base);
await sleep(1700);
await page2.locator('#welcome-start').click();
await sleep(400);

// PWA plumbing
const manifestHref = await page2.evaluate(() => document.querySelector('link[rel="manifest"]')?.href || null);
const manifest = manifestHref ? await (await page2.request.get(manifestHref)).json().catch(() => null) : null;
check('PWA manifest linked and valid', !!manifest && /HOLOFORGE/.test(manifest.name || '') && manifest.icons?.length >= 3 && manifest.display === 'standalone', manifest ? manifest.short_name : 'no manifest');
const iconOk = await page2.evaluate(async (m) => { const h = document.querySelector('link[rel="manifest"]').href; const j = await (await fetch(h)).json(); const res = await fetch(new URL(j.icons[0].src, h)); return { ok: res.ok, type: res.headers.get('content-type') }; }, null);
check('manifest icon served', iconOk.ok && /image\/png/.test(iconOk.type || ''), JSON.stringify(iconOk));
const swReady = await page2.evaluate(async () => {
  if (!('serviceWorker' in navigator)) return 'unsupported';
  try {
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((res) => setTimeout(() => res(null), 8000))]);
    return reg && reg.active ? 'active' : 'timeout';
  } catch (e) { return 'error: ' + e.message; }
});
check('service worker registered & active (offline-ready)', swReady === 'active', swReady);
check('Install chip visible on http(s) origin', await page2.locator('#btn-install').evaluate((el) => !el.classList.contains('hidden')));

// AI panel via proxy (auto-detected)
await page2.locator('#btn-ai').click();
await sleep(800);
const proxyState = await page2.locator('#ai-proxy-state').innerText();
const proxyChecked = await page2.locator('#ai-proxy').isChecked();
check('local proxy auto-detected and enabled', /available/.test(proxyState) && proxyChecked, `${proxyState} · checked=${proxyChecked}`);
await page2.locator('#ai-provider').selectOption('custom');
await page2.locator('#ai-base').fill(MOCK_BASE);
await page2.locator('#ai-model').fill('mock-model');
await page2.locator('#ai-key').fill('proxy-key-456');
const reqBefore = requests.length;
bot = await ask(page2, 'MAKE_LAMP via the proxy');
const scene2 = await page2.evaluate(() => ({ parts: window.__app.model.parts.length, hasStem: window.__app.model.parts.some((p) => p.name === 'Stem') }));
const lastReq = requests[requests.length - 1];
check('AI request succeeds through the local server proxy', requests.length === reqBefore + 1 && scene2.parts === 4 && scene2.hasStem && /holographic desk lamp/.test(bot), JSON.stringify(scene2));
check('proxy forwards key server-side without browser origin', lastReq.auth === 'Bearer proxy-key-456' && lastReq.origin === null, JSON.stringify({ auth: lastReq.auth, origin: lastReq.origin }));
await page2.screenshot({ path: path.join(outDir, 'ai-03-proxy-pwa.png') });

// direct call of the proxy endpoint (health + error shape)
const badProxy = await page2.request.post(base + 'api/ai/chat', { data: { provider: 'openai', baseUrl: 'http://127.0.0.1:9/v1', model: 'x', apiKey: 'k', messages: [{ role: 'user', content: 'hi' }] } });
const badJson = await badProxy.json().catch(() => null);
check('proxy returns structured error when upstream is unreachable', badProxy.status() === 502 && !!badJson?.error?.message, `status=${badProxy.status()}`);

await ctx2.close();
await browser.close();
mock.close();
try { proxyProc.kill(); } catch (_) {}

console.log('\nERRORS:\n' + (errors.join('\n') || '(none)'));
const fails = results.filter((r) => r.startsWith('FAIL'));
console.log(`\nSUMMARY: ${results.length - fails.length}/${results.length} passed`);
if (fails.length) console.log(fails.join('\n'));
process.exit(fails.length ? 1 : 0);
