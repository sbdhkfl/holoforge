#!/usr/bin/env node
/**
 * HOLOFORGE app server:
 *   - serves the built single-file app from dist/ (PWA-ready, works on localhost)
 *   - /api/ai/* local AI proxy so Ollama / LM Studio / any API works without browser CORS limits
 *   - `--open` launches the default (or Chrome/Edge app-mode) window
 *
 * Usage: node scripts/serve.mjs [--port 4173] [--open]
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const DIST = path.join(root, 'dist');
const argv = process.argv.slice(2);
const portIdx = argv.indexOf('--port');
let port = portIdx >= 0 ? parseInt(argv[portIdx + 1], 10) : (parseInt(process.env.PORT || '', 10) || 4173);
const shouldOpen = argv.includes('--open');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8', '.map': 'application/json',
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, authorization',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...CORS });
  res.end(body);
}

function readBody(req, limit = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('Request body too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/* ------------------------------ AI proxy ------------------------------ */

function friendlyUpstream(status, detail) {
  if (status === 401) return `Authentication failed (401) — check the API key. ${detail || ''}`.trim();
  if (status === 404) return `Model or endpoint not found (404) — check the model name and base URL. ${detail || ''}`.trim();
  if (status === 429) return `Rate limit / quota reached (429). ${detail || ''}`.trim();
  return `${detail || 'Upstream request failed'} (HTTP ${status})`;
}

async function forwardChat(payload) {
  const kind = String(payload.provider || 'openai');
  const base = String(payload.baseUrl || '').trim().replace(/\/+$/, '');
  const model = String(payload.model || '').trim();
  const apiKey = String(payload.apiKey || '').trim();
  const system = String(payload.system || '');
  const messages = Array.isArray(payload.messages) ? payload.messages : [];
  const temperature = Number.isFinite(+payload.temperature) ? +payload.temperature : 0.75;
  const jsonMode = payload.jsonMode !== false;
  const signal = AbortSignal.timeout(180000);

  if (!base) throw Object.assign(new Error('Missing base URL for the AI provider'), { status: 400 });
  if (!model) throw Object.assign(new Error('Missing model name'), { status: 400 });

  if (kind === 'anthropic') {
    const url = `${base}/v1/messages`;
    const msgs = [];
    for (const m of messages) {
      const role = m.role === 'assistant' ? 'assistant' : 'user';
      if (!msgs.length && role === 'assistant') msgs.push({ role: 'user', content: '(continue)' });
      if (msgs.length && msgs[msgs.length - 1].role === role) msgs[msgs.length - 1].content += '\n\n' + m.content;
      else msgs.push({ role, content: m.content });
    }
    const sys = jsonMode ? `${system}\n\nRespond with a single valid JSON object only.` : system;
    const r = await fetch(url, {
      method: 'POST', signal,
      headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: 2048, system: sys, messages: msgs, temperature }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(friendlyUpstream(r.status, data?.error?.message)), { status: 502 });
    const text = (data.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
    return { text };
  }

  if (kind === 'gemini') {
    const url = `${base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const r = await fetch(url, {
      method: 'POST', signal, headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: system }] },
        contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        generationConfig: { temperature, ...(jsonMode ? { responseMimeType: 'application/json' } : {}) },
      }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(friendlyUpstream(r.status, data?.error?.message)), { status: 502 });
    const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
    return { text };
  }

  // OpenAI-compatible (OpenAI, OpenRouter, Ollama, LM Studio, custom)
  const url = `${base}/chat/completions`;
  const headers = { 'content-type': 'application/json' };
  if (apiKey) headers.authorization = `Bearer ${apiKey}`;
  const body = {
    model,
    messages: [{ role: 'system', content: system }, ...messages.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content }))],
    temperature, stream: false,
  };
  if (jsonMode) body.response_format = { type: 'json_object' };
  let r = await fetch(url, { method: 'POST', signal, headers, body: JSON.stringify(body) });
  if (!r.ok && jsonMode && (r.status === 400 || r.status === 422)) {
    delete body.response_format;
    r = await fetch(url, { method: 'POST', signal, headers, body: JSON.stringify(body) });
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(friendlyUpstream(r.status, data?.error?.message || data?.message)), { status: 502 });
  const msg = data?.choices?.[0]?.message;
  let text = msg?.content;
  if (Array.isArray(text)) text = text.map((p) => p.text || p.content || '').join('');
  if ((!text || !String(text).trim()) && typeof msg?.reasoning_content === 'string') text = msg.reasoning_content;
  return { text: text || '' };
}

async function handleAi(req, res, pathname) {
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); res.end(); return true; }
  if (pathname === '/api/ai/health' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, service: 'holoforge-ai-proxy', version: 1 });
    return true;
  }
  if (pathname === '/api/ai/chat' && req.method === 'POST') {
    try {
      const raw = await readBody(req);
      const payload = JSON.parse(raw || '{}');
      const out = await forwardChat(payload);
      sendJson(res, 200, out);
    } catch (err) {
      const status = err?.status && err.status >= 400 && err.status < 600 ? (err.status === 400 ? 400 : 502) : 502;
      sendJson(res, status, { error: { message: String(err?.message || err) } });
    }
    return true;
  }
  return false;
}

/* ------------------------------ static files ------------------------------ */

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const filePath = path.normalize(path.join(DIST, rel));
  if (!filePath.startsWith(DIST)) { res.writeHead(403); res.end('Forbidden'); return; }
  fs.stat(filePath, (err, st) => {
    let target = filePath;
    if (err || !st.isFile()) {
      // SPA fallback for extension-less paths
      if (!path.extname(rel)) target = path.join(DIST, 'index.html');
      else { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); return; }
    }
    const ext = path.extname(target).toLowerCase();
    const noCache = /\/(sw\.js|index\.html)$/.test(target) || target.endsWith('manifest.webmanifest');
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': noCache ? 'no-cache' : 'public, max-age=3600',
      'Service-Worker-Allowed': '/',
    };
    if (req.method === 'HEAD') { res.writeHead(200, headers); res.end(); return; }
    fs.readFile(target, (e2, buf) => {
      if (e2) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); return; }
      // inject the proxy marker so the client knows the local AI proxy is available
      if (target.endsWith('index.html')) {
        buf = Buffer.from(buf.toString('utf8').replace('<head>', '<head><meta name="holoforge-proxy" content="1" />'));
      }
      res.writeHead(200, { ...headers, 'Content-Length': buf.length });
      res.end(buf);
    });
  });
}

/* ------------------------------ server ------------------------------ */

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;
    if (pathname.startsWith('/api/')) {
      if (await handleAi(req, res, pathname)) return;
      sendJson(res, 404, { error: { message: 'Unknown API route' } });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end('Method not allowed'); return; }
    serveStatic(req, res, pathname);
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end(String(err?.message || err));
  }
});

function listen(p) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(p, '0.0.0.0', () => resolve(p));
  });
}

function openBrowser(url) {
  try {
    const pf = process.env['PROGRAMFILES'] || 'C:/Program Files';
    const pf86 = process.env['PROGRAMFILES(X86)'] || 'C:/Program Files (x86)';
    const local = process.env['LOCALAPPDATA'] || '';
    const candidates = [
      path.join(pf, 'Google/Chrome/Application/chrome.exe'),
      path.join(pf86, 'Google/Chrome/Application/chrome.exe'),
      path.join(local, 'Google/Chrome/Application/chrome.exe'),
      path.join(pf86, 'Microsoft/Edge/Application/msedge.exe'),
      path.join(pf, 'Microsoft/Edge/Application/msedge.exe'),
    ];
    const exe = candidates.find((p) => p && fs.existsSync(p));
    if (process.platform === 'win32' && exe) {
      const profile = path.join(os.tmpdir(), 'holoforge-app-profile');
      spawn(exe, [`--app=${url}`, `--user-data-dir=${profile}`, '--window-size=1440,900', '--no-first-run', '--no-default-browser-check'], { detached: true, stdio: 'ignore' }).unref();
      return true;
    }
    if (process.platform === 'win32') { spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref(); return true; }
    if (process.platform === 'darwin') { spawn('open', [url], { detached: true, stdio: 'ignore' }).unref(); return true; }
    spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    return true;
  } catch (_) { return false; }
}

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('dist/index.html not found — run “npm run build” first.');
  process.exit(1);
}

(async () => {
  for (let i = 0; i < 20; i++) {
    try { await listen(port); break; } catch (err) {
      if (err.code === 'EADDRINUSE') { port++; continue; }
      throw err;
    }
  }
  const local = `http://localhost:${port}/`;
  const nets = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const ni of list || []) if (ni.family === 'IPv4' && !ni.internal) nets.push(`http://${ni.address}:${port}/`);
  }
  console.log('\n  ⬡  HOLOFORGE app server');
  console.log(`     Local:    ${local}`);
  for (const n of nets) console.log(`     Network:  ${n}`);
  console.log(`     AI proxy: ${local}api/ai/health`);
  console.log('     Install as an app: open Local URL in Chrome/Edge → address-bar Install icon (or menu → Install HOLOFORGE).\n');
  console.log('     Press Ctrl+C to stop.\n');
  if (shouldOpen) openBrowser(local);
})();
