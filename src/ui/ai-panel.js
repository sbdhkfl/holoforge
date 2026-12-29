/**
 * HOLOFORGE AI Mode — optional AI co-pilot panel.
 * The AI returns JSON actions that build designs, create/transmute atoms,
 * discover hypothetical elements, apply styles and drive the camera.
 */
import {
  PROVIDERS, providerById, defaultSettings, resolveSettings, probeProxy, chatCompletion, extractJson,
} from '../ai/providers.js';
import { buildSystemPrompt, runActions } from '../ai/actions.js';

const STORE_KEY = 'holoforge-ai-v2';

const QUICK_PROMPTS = [
  ['🚀', 'Mars rover', 'Design a detailed Mars rover with six wheels, a rocker-bogie suspension, a solar panel deck, a camera mast with a head, and an antenna. Rest it on the floor and tell me what you built.'],
  ['⚛', 'Discover element 126', 'Discover a brand-new superheavy element with 126 protons and 184 neutrons, neutral overall. Add it to the scene and explain its predicted properties and why N=184 matters.'],
  ['🔧', 'Transmute Fe → Au', 'Add an iron-56 atom to the scene. Then transmute it step by step into gold-197 by changing protons, neutrons and electrons, and explain what element it becomes at each step.'],
  ['💡', 'Holographic lamp', 'Design a futuristic holographic desk lamp: a weighted base, an articulated arm, a glowing ring light, and a floating hologram projected above it. Use emissive and metal materials.'],
  ['🏎', 'Supercar from scratch', 'Build a sleek futuristic supercar from scratch: low wide body, canopy, glowing light strips, four wheels with hubs, and a rear wing. Keep it on the floor.'],
  ['🔬', 'Transmute to gold?', 'Add a hydrogen atom, then tell me how many protons, neutrons and electrons I would need to change to turn it into gold (Au-197). Do it with adjust_atom and add_atom actions and explain the physics.'],
];

export class AIPanel {
  constructor(app) {
    this.app = app;
    this.open = false;
    this.busy = false;
    this.history = [];
    this.proxyAvailable = false;
    this.settings = this._load();
    this._build();
    this._bind();
    this._applySettings();
    this._probe();
  }

  /* ---------------- settings persistence ---------------- */

  _load() {
    const base = defaultSettings();
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (raw && typeof raw === 'object') return { ...base, ...raw };
    } catch (_) {}
    return base;
  }

  _save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(this.settings)); } catch (_) {}
  }

  _probe() {
    probeProxy().then((ok) => {
      this.proxyAvailable = ok;
      const cb = this.panel.querySelector('#ai-proxy');
      const state = this.panel.querySelector('#ai-proxy-state');
      if (cb) cb.disabled = !ok;
      if (state) state.textContent = ok ? '(available on this server)' : '(run “npm run app” to enable)';
      if (ok && this.settings.autoProxy !== false && this.settings.proxyExplicit !== true) {
        // default ON when the local server proxy is present
        this.settings.proxy = true;
      }
      if (!ok) this.settings.proxy = false;
      this._syncUI();
    }).catch(() => {});
  }

  /* ---------------- DOM ---------------- */

  _build() {
    const panel = document.createElement('aside');
    panel.id = 'ai-panel';
    panel.setAttribute('aria-label', 'HOLO AI Mode');
    panel.innerHTML = `
      <div class="ai-head">
        <div class="ai-title">
          <span class="ai-orb">✦</span>
          <div><b>AI Mode</b><small id="ai-status">starting…</small></div>
        </div>
        <button class="ai-icon-btn" id="ai-settings-toggle" title="Show / hide AI settings" aria-label="AI settings">⚙</button>
        <button class="ai-icon-btn" id="ai-close" title="Close AI mode" aria-label="Close AI mode">✕</button>
      </div>
      <div id="ai-settings" class="ai-settings">
        <label class="ai-field"><span>Provider</span><select id="ai-provider">${PROVIDERS.map((p) => `<option value="${p.id}">${p.name}</option>`).join('')}</select></label>
        <label class="ai-field"><span>Model</span><input id="ai-model" type="text" autocomplete="off" spellcheck="false" placeholder="model name"></label>
        <label class="ai-field"><span id="ai-key-label">API key</span><input id="ai-key" type="password" autocomplete="off" spellcheck="false" placeholder="sk-…"></label>
        <label class="ai-field"><span>Base URL</span><input id="ai-base" type="text" autocomplete="off" spellcheck="false" placeholder=""></label>
        <label class="ai-check"><input id="ai-proxy" type="checkbox"><span>Use local server proxy <small id="ai-proxy-state">(detecting…)</small></span></label>
        <div class="ai-note" id="ai-note"></div>
      </div>
      <div id="ai-log" class="ai-log" aria-live="polite"></div>
      <div class="ai-quick" id="ai-quick">${QUICK_PROMPTS.map(([em, label, prompt], i) => `<button class="ai-chip" data-ai-quick="${i}" title="${prompt.replace(/"/g, '&quot;')}">${em} ${label}</button>`).join('')}</div>
      <div class="ai-compose">
        <textarea id="ai-input" rows="2" placeholder="Tell HOLO what to make… (Enter to send, Shift+Enter for a new line)" aria-label="Message HOLO"></textarea>
        <button id="ai-send" class="ai-send" title="Send" aria-label="Send">➤</button>
      </div>`;
    document.getElementById('app').appendChild(panel);
    this.panel = panel;
    this.logEl = panel.querySelector('#ai-log');
    this.inputEl = panel.querySelector('#ai-input');
    this.sendBtn = panel.querySelector('#ai-send');
    this.statusEl = panel.querySelector('#ai-status');
    this.providerSel = panel.querySelector('#ai-provider');
    this.modelInp = panel.querySelector('#ai-model');
    this.keyInp = panel.querySelector('#ai-key');
    this.baseInp = panel.querySelector('#ai-base');
    this.keyLabel = panel.querySelector('#ai-key-label');
    this.proxyCb = panel.querySelector('#ai-proxy');
    this.noteEl = panel.querySelector('#ai-note');
    this.settingsEl = panel.querySelector('#ai-settings');

    this._appendBot('Hi, I’m <b>HOLO</b> — your AI builder inside HOLOFORGE. Tell me what to design, ask me to discover or transmute elements, or tap a quick idea below.\n\n<span class="ai-hint">Optional: pick a provider in ⚙ settings — OpenAI, Anthropic, Gemini, OpenRouter, or a local model with Ollama / LM Studio. Your key stays in this browser.</span>');
  }

  _bind() {
    const $ = (s) => this.panel.querySelector(s);
    $('#ai-close').addEventListener('click', () => this.setOpen(false));
    $('#ai-settings-toggle').addEventListener('click', () => this.settingsEl.classList.toggle('collapsed'));
    this.sendBtn.addEventListener('click', () => this.send(this.inputEl.value));
    this.inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.send(this.inputEl.value); }
    });
    this.panel.querySelectorAll('[data-ai-quick]').forEach((b) => {
      b.addEventListener('click', () => {
        const q = QUICK_PROMPTS[+b.dataset.aiQuick];
        if (q) this.send(q[2]);
      });
    });

    this.providerSel.addEventListener('change', () => {
      const prev = providerById(this.settings.provider);
      const next = providerById(this.providerSel.value);
      this.settings.provider = next.id;
      if (!this.settings.model || this.settings.model === prev.model) this.settings.model = next.model;
      // reset a custom base URL when switching provider
      if (this.settings.baseUrl && this.settings.baseUrl !== prev.base) this.settings.baseUrl = '';
      this._save(); this._applySettings(); this._syncUI();
    });
    const onField = (inp, key) => {
      inp.addEventListener('input', () => {
        if (key === 'proxy') return;
        this.settings[key] = inp.value;
        this._save(); this._syncUI();
      });
    };
    onField(this.modelInp, 'model');
    onField(this.keyInp, 'apiKey');
    onField(this.baseInp, 'baseUrl');
    this.proxyCb.addEventListener('change', () => {
      this.settings.proxy = this.proxyCb.checked;
      this.settings.proxyExplicit = true;
      this.settings.autoProxy = false;
      this._save(); this._syncUI();
    });

    const btn = document.getElementById('btn-ai');
    if (btn) btn.addEventListener('click', () => this.toggle());
  }

  _applySettings() {
    const p = providerById(this.settings.provider);
    this.providerSel.value = p.id;
    this.modelInp.value = this.settings.model || p.model;
    this.modelInp.placeholder = p.model;
    this.keyInp.value = this.settings.apiKey || '';
    this.keyInp.placeholder = p.keyHint || '';
    this.keyInp.disabled = !p.needsKey && !p.keyLabel.toLowerCase().includes('optional') ? false : false;
    this.keyLabel.textContent = p.keyLabel;
    this.baseInp.value = this.settings.baseUrl || '';
    this.baseInp.placeholder = p.base;
    this.proxyCb.checked = !!this.settings.proxy && this.proxyAvailable;
    const local = ['ollama', 'lmstudio', 'custom'].includes(p.id) || /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(this.settings.baseUrl || p.base);
    this.noteEl.innerHTML = p.needsKey
      ? 'The API key is kept only in this browser (localStorage) and is sent directly to the provider — or through the local proxy when enabled.'
      : `Local / self-hosted model at <code>${p.base}</code>.${p.id === 'ollama' ? ' Start it with <code>ollama serve</code> and allow browser origins: <code>OLLAMA_ORIGINS=*</code>.' : ''} If the browser blocks the request, run <code>npm run app</code> and enable the local server proxy.`;
    void local;
  }

  _syncUI() {
    const p = providerById(this.settings.provider);
    const cfg = resolveSettings({ ...this.settings, provider: p.id });
    let status;
    if (this.busy) status = '✦ thinking…';
    else if (p.needsKey && !cfg.apiKey && !this.settings.proxy) status = `${p.name} · add an API key in ⚙ to start`;
    else status = `✦ ready · ${p.name} · ${cfg.model}${this.settings.proxy ? ' · via local proxy' : ''}`;
    this.statusEl.textContent = status;
    this.statusEl.classList.toggle('warn', !this.busy && p.needsKey && !cfg.apiKey && !this.settings.proxy);
    this.sendBtn.disabled = this.busy;
    this.inputEl.disabled = this.busy;
    this.proxyCb.checked = !!this.settings.proxy && this.proxyAvailable;
  }

  /* ---------------- open / close ---------------- */

  setOpen(open) {
    this.open = !!open;
    this.panel.classList.toggle('open', this.open);
    document.getElementById('btn-ai')?.classList.toggle('on', this.open);
    document.body.classList.toggle('ai-open', this.open);
    if (this.open) {
      this._syncUI();
      this._scrollBottom();
      setTimeout(() => { try { this.inputEl.focus({ preventScroll: true }); } catch (_) {} }, 140);
    }
  }
  toggle() { this.setOpen(!this.open); }

  /* ---------------- chat ---------------- */

  _scrollBottom() { try { this.logEl.scrollTop = this.logEl.scrollHeight; } catch (_) {} }

  _append(role, text) {
    const div = document.createElement('div');
    div.className = `ai-msg ${role}`;
    div.textContent = text;
    this.logEl.appendChild(div);
    this._scrollBottom();
    return div;
  }

  _appendBot(html, log = [], actions = []) {
    const div = document.createElement('div');
    div.className = 'ai-msg bot';
    const body = document.createElement('div');
    body.className = 'ai-text';
    body.innerHTML = html;
    div.appendChild(body);
    if (log.length) {
      const list = document.createElement('div');
      list.className = 'ai-actions';
      for (const line of log) {
        const chip = document.createElement('span');
        chip.className = `ai-act${line.startsWith('⚠') ? ' err' : ''}`;
        chip.textContent = line;
        list.appendChild(chip);
      }
      div.appendChild(list);
    }
    if (actions.length) {
      const n = document.createElement('div');
      n.className = 'ai-act-count';
      n.textContent = `⚡ ${actions.length} action${actions.length === 1 ? '' : 's'} executed`;
      div.appendChild(n);
    }
    this.logEl.appendChild(div);
    this._scrollBottom();
    return div;
  }

  _setBusy(b) {
    this.busy = b;
    this._syncUI();
  }

  /** Send a message to the AI and execute the actions it returns. */
  async send(text) {
    text = String(text ?? '').trim();
    if (!text) return { ok: false, error: 'empty message' };
    if (this.busy) { this.app.toast('HOLO is still thinking…', 'warn'); return { ok: false, error: 'busy' }; }
    this.open && this._syncUI();
    if (this.inputEl) this.inputEl.value = '';
    this._append('user', text);
    this._setBusy(true);
    const thinking = this._append('bot thinking', '✦ thinking…');
    const cfg = resolveSettings(this.settings);
    this.history.push({ role: 'user', content: text });
    if (this.history.length > 16) this.history = this.history.slice(-16);
    try {
      const system = buildSystemPrompt(this.app);
      const messages = this.history.slice(-12).map((m) => ({ role: m.role, content: m.content }));
      const { text: raw } = await chatCompletion(cfg, { system, messages, jsonMode: true });
      const obj = extractJson(raw);
      let say, actions;
      if (obj && typeof obj === 'object' && !Array.isArray(obj) && (Array.isArray(obj.actions) || typeof obj.say === 'string' || typeof obj.reply === 'string' || typeof obj.message === 'string')) {
        say = String(obj.say ?? obj.reply ?? obj.message ?? '').trim();
        actions = Array.isArray(obj.actions) ? obj.actions : [];
      } else {
        say = String(raw || '').trim();
        actions = [];
      }
      const log = actions.length ? runActions(this.app, actions, { onChange: () => { this.app.bus.emit('options'); this.app.bus.emit('selection'); } }) : [];
      thinking.remove();
      this._appendBot(this._formatSay(say || (actions.length ? 'Done — it’s in the scene ✨' : '(no reply)')), log, actions);
      this.history.push({ role: 'assistant', content: JSON.stringify({ say, actions }) });
      // give the conversation the full panel once the provider is clearly working
      this.settingsEl.classList.add('collapsed');
      this._setBusy(false);
      return { ok: true, say, actions, log };
    } catch (err) {
      thinking.remove();
      this._append('bot err', `⚠ ${err?.message || err}`);
      this.history.pop();
      this._setBusy(false);
      return { ok: false, error: String(err?.message || err) };
    }
  }

  _formatSay(s) {
    const esc = String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    return esc.replace(/\n/g, '<br>');
  }
}
