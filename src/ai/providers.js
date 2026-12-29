/**
 * AI providers for HOLOFORGE AI Mode.
 * Works with remote APIs (OpenAI, Anthropic, Gemini, OpenRouter…) and with
 * locally running models (Ollama, LM Studio, any OpenAI-compatible server).
 * Requests can also be routed through the bundled local Node proxy ("npm run app")
 * which avoids browser CORS limits for local servers.
 */

export const PROVIDERS = [
  { id: 'openai', name: 'OpenAI (GPT)', kind: 'openai', base: 'https://api.openai.com/v1', model: 'gpt-4o-mini', keyLabel: 'OpenAI API key', keyHint: 'sk-…', needsKey: true },
  { id: 'anthropic', name: 'Anthropic (Claude)', kind: 'anthropic', base: 'https://api.anthropic.com', model: 'claude-sonnet-4-5', keyLabel: 'Anthropic API key', keyHint: 'sk-ant-…', needsKey: true },
  { id: 'gemini', name: 'Google Gemini', kind: 'gemini', base: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-2.0-flash', keyLabel: 'Gemini API key', keyHint: 'AIza…', needsKey: true },
  { id: 'openrouter', name: 'OpenRouter', kind: 'openai', base: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini', keyLabel: 'OpenRouter API key', keyHint: 'sk-or-…', needsKey: true },
  { id: 'ollama', name: 'Ollama (local)', kind: 'openai', base: 'http://localhost:11434/v1', model: 'llama3.2', keyLabel: 'API key (not needed)', keyHint: 'leave empty', needsKey: false },
  { id: 'lmstudio', name: 'LM Studio (local)', kind: 'openai', base: 'http://localhost:1234/v1', model: 'local-model', keyLabel: 'API key (not needed)', keyHint: 'leave empty', needsKey: false },
  { id: 'custom', name: 'Custom OpenAI-compatible', kind: 'openai', base: 'http://localhost:8000/v1', model: 'my-model', keyLabel: 'API key (optional)', keyHint: 'optional', needsKey: false },
];

export function providerById(id) {
  return PROVIDERS.find((p) => p.id === id) || PROVIDERS[0];
}

export function defaultSettings() {
  return { provider: 'openai', baseUrl: '', model: '', apiKey: '', proxy: false, temperature: 0.75 };
}

/** Merge saved settings with provider defaults */
export function resolveSettings(s = {}) {
  const p = providerById(s.provider);
  const base = String(s.baseUrl || '').trim().replace(/\/+$/, '') || p.base;
  const model = String(s.model || '').trim() || p.model;
  const cfg = {
    providerId: p.id, providerName: p.name, kind: p.kind, base, model,
    apiKey: String(s.apiKey || s.key || '').trim(),
    proxy: !!s.proxy, temperature: Number.isFinite(+s.temperature) ? +s.temperature : 0.75,
  };
  cfg.preview = proxyUrl();
  return cfg;
}

function proxyUrl() {
  try {
    if (typeof location !== 'undefined' && /^https?:$/.test(location.protocol)) return new URL('api/ai/chat', location.href).href;
  } catch (_) {}
  return null;
}

/** Check whether the bundled local server proxy is available on this origin */
export async function probeProxy() {
  const url = proxyUrl();
  if (!url) return false;
  // Only probe when the page is served by our own app server (injects a meta marker) or on localhost.
  // Static hosts (GitHub Pages, file://) skip the request entirely so there are no 404s in the console.
  if (typeof document !== 'undefined') {
    const marked = !!document.querySelector('meta[name="holoforge-proxy"]');
    const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname || '');
    if (!marked && !isLocal) return false;
  }
  try {
    const health = new URL('api/ai/health', location.href).href;
    const res = await fetch(health, { cache: 'no-store' });
    if (!res.ok) return false;
    const data = await res.json().catch(() => null);
    return !!(data && data.ok);
  } catch (_) {
    return false;
  }
}

function friendlyHttpError(status, detail, cfg) {
  const base = `(${status}) ${detail || ''}`.trim();
  if (status === 401) return `Authentication failed ${base} — check the API key for ${cfg.providerName}.`;
  if (status === 403) return `Access denied ${base} — the key may not have permission for model “${cfg.model}”.`;
  if (status === 404) return `Endpoint or model not found ${base} — check the base URL and model “${cfg.model}”.`;
  if (status === 429) return `Rate limit / quota reached ${base} — wait a moment or switch model/provider.`;
  if (status >= 500) return `The AI provider had a server error ${base}.`;
  return `AI request failed ${base}`;
}

async function readJson(res, cfg) {
  const txt = await res.text();
  let data;
  try { data = txt ? JSON.parse(txt) : {}; } catch (_) { data = { raw: txt }; }
  if (!res.ok) {
    const detail = data?.error?.message || data?.message || (typeof data?.raw === 'string' ? data.raw.slice(0, 240) : '');
    throw new Error(friendlyHttpError(res.status, detail, cfg));
  }
  return data;
}

async function safeFetch(url, init, cfg) {
  try {
    return await fetch(url, init);
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    const local = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])/i.test(url);
    if (local) {
      throw new Error(`Could not reach ${url} — is the local AI server running? If it is, the browser may be blocking CORS: run “npm run app” and enable “Use local server proxy”, or set OLLAMA_ORIGINS=* for Ollama.`);
    }
    throw new Error(`Network error contacting ${cfg?.providerName || 'the AI provider'}: ${err?.message || err}. Check your internet connection / base URL.`);
  }
}

/* ----------------------------- protocols ----------------------------- */

async function openaiChat(cfg, { system, messages, jsonMode, temperature, signal }) {
  const url = `${cfg.base}/chat/completions`;
  const headers = { 'Content-Type': 'application/json' };
  if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
  const body = {
    model: cfg.model,
    messages: [{ role: 'system', content: system }, ...messages.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content }))],
    temperature, stream: false,
  };
  if (jsonMode) body.response_format = { type: 'json_object' };
  let res = await safeFetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal }, cfg);
  if (!res.ok && jsonMode && (res.status === 400 || res.status === 422)) {
    // some local / compatible servers don't support response_format — retry without it
    delete body.response_format;
    res = await safeFetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal }, cfg);
  }
  const data = await readJson(res, cfg);
  const msg = data?.choices?.[0]?.message;
  let text = msg?.content;
  if (Array.isArray(text)) text = text.map((p) => p.text || p.content || '').join('');
  if ((!text || !String(text).trim()) && typeof msg?.reasoning_content === 'string' && msg.reasoning_content.trim()) {
    // reasoning models sometimes leave content empty; salvage embedded JSON from reasoning
    text = msg.reasoning_content;
  }
  if (typeof text !== 'string' || !text.trim()) throw new Error('The model returned an empty response. Try again or pick another model.');
  return { text };
}

async function anthropicChat(cfg, { system, messages, jsonMode, temperature, signal }) {
  const url = `${cfg.base}/v1/messages`;
  const headers = {
    'content-type': 'application/json',
    'x-api-key': cfg.apiKey,
    'anthropic-version': '2023-06-01',
    // required for direct browser requests to the Anthropic API
    'anthropic-dangerous-direct-browser-access': 'true',
  };
  // Anthropic needs alternating user / assistant turns starting with user
  const msgs = [];
  for (const m of messages) {
    const role = m.role === 'assistant' ? 'assistant' : 'user';
    if (!msgs.length && role === 'assistant') msgs.push({ role: 'user', content: '(continue)' });
    if (msgs.length && msgs[msgs.length - 1].role === role) msgs[msgs.length - 1].content += '\n\n' + m.content;
    else msgs.push({ role, content: m.content });
  }
  const sys = jsonMode ? `${system}\n\nRespond with a single valid JSON object only — no markdown fences, no commentary before or after it.` : system;
  const body = { model: cfg.model, max_tokens: 2048, system: sys, messages: msgs, temperature };
  const res = await safeFetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal }, cfg);
  const data = await readJson(res, cfg);
  const text = (data?.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
  if (!text.trim()) throw new Error('Claude returned an empty response. Try again.');
  return { text };
}

async function geminiChat(cfg, { system, messages, jsonMode, temperature, signal }) {
  const url = `${cfg.base}/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
  const headers = { 'Content-Type': 'application/json' };
  const contents = messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
  const body = {
    system_instruction: { parts: [{ text: system }] },
    contents,
    generationConfig: { temperature, ...(jsonMode ? { responseMimeType: 'application/json' } : {}) },
  };
  const res = await safeFetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal }, cfg);
  const data = await readJson(res, cfg);
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const text = parts.map((p) => p.text || '').join('');
  if (!text.trim()) {
    const reason = data?.candidates?.[0]?.finishReason || data?.promptFeedback?.blockReason;
    throw new Error(`Gemini returned an empty response${reason ? ` (${reason})` : ''}. Try rephrasing or another model.`);
  }
  return { text };
}

async function chatViaProxy(rawCfg, o) {
  const url = proxyUrl();
  if (!url) throw new Error('The local server proxy is only available when HOLOFORGE is served over http(s) by “npm run app”.');
  const body = {
    provider: rawCfg.kind, baseUrl: rawCfg.base, apiKey: rawCfg.apiKey, model: rawCfg.model,
    system: o.system, messages: o.messages, temperature: o.temperature, jsonMode: !!o.jsonMode,
    providerName: rawCfg.providerName,
  };
  const res = await safeFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: o.signal }, rawCfg);
  const data = await readJson(res, rawCfg);
  if (!data || typeof data.text !== 'string') throw new Error('Proxy returned no text');
  return { text: data.text };
}

/** Send a chat turn to the configured provider. Returns { text }. */
export async function chatCompletion(rawCfg, opts = {}) {
  const cfg = rawCfg.kind ? rawCfg : resolveSettings(rawCfg);
  const o = { system: opts.system || '', messages: opts.messages || [], jsonMode: opts.jsonMode !== false, temperature: opts.temperature ?? cfg.temperature ?? 0.75, signal: opts.signal };
  if (cfg.kind !== 'anthropic' && cfg.kind !== 'gemini' && !cfg.apiKey && cfg.providerId !== 'ollama' && cfg.providerId !== 'lmstudio' && cfg.providerId !== 'custom' && !cfg.proxy) {
    // remote provider without a key: give a clear error before hitting the network
    const p = providerById(cfg.providerId);
    if (p.needsKey) throw new Error(`${p.name} needs an API key. Paste one in AI settings, or switch to a local provider (Ollama / LM Studio).`);
  }
  if (cfg.proxy) return chatViaProxy(cfg, o);
  if (cfg.kind === 'anthropic') return anthropicChat(cfg, o);
  if (cfg.kind === 'gemini') return geminiChat(cfg, o);
  return openaiChat(cfg, o);
}

/** Extract the first JSON object from a model reply (handles code fences / chatter). */
export function extractJson(text) {
  if (!text) return null;
  let s = String(text).trim();
  // strip markdown fences
  s = s.replace(/^```(?:json|JSON)?\s*/m, '').replace(/```\s*$/m, '').trim();
  const tryParse = (cand) => { try { return JSON.parse(cand); } catch (_) { return null; } };
  let v = tryParse(s);
  if (v && typeof v === 'object') return v;
  // find the first '{' and try progressively trimmed balanced candidates
  const start = s.indexOf('{');
  if (start < 0) return null;
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        v = tryParse(s.slice(start, i + 1));
        if (v && typeof v === 'object') return v;
        break;
      }
    }
  }
  return null;
}
