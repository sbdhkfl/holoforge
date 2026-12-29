// Research step 3: static analysis of the top 100 AI repositories.
// Checks: broken relative README/doc links & images, invalid JSON, invalid YAML, Python syntax errors,
// JS syntax errors, merge-conflict markers, and ruff pyflakes-class findings (F821/F822/F823/F811).
import fs from 'node:fs';
import path from 'node:path';
import { execFile, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const REPOS = path.join(ROOT, '_repos');
const SRC = path.join(REPOS, 'src');
const META = path.join(REPOS, 'meta');
const require = createRequire(path.join(ROOT, '_tools', 'x.js'));
const YAML = require('yaml');

const list = JSON.parse(fs.readFileSync(path.join(__dirname, 'top100.json'), 'utf8')).repos;
const cloneStatus = fs.existsSync(path.join(REPOS, 'clone-status.json')) ? JSON.parse(fs.readFileSync(path.join(REPOS, 'clone-status.json'), 'utf8')) : [];
const clonedSet = new Set(cloneStatus.filter((c) => c.status === 'cloned' || c.status === 'cached').map((c) => c.full_name));

const SKIP_DIRS = new Set(['node_modules', '.git', '.hg', '.svn', '.venv', 'venv', 'env', '.env', 'site-packages', '__pycache__', '.next', '.nuxt', '.turbo', '.cache', 'coverage', '.pytest_cache', '.mypy_cache', '.ruff_cache', 'bower_components', 'jspm_packages', '.idea', '.gradle', '.tox', '.eggs', 'wheels', 'target']);
const VENDOR_DIRS = new Set(['vendor', 'third_party', 'third-party', '3rdparty', 'external', 'deps', 'submodules', 'Pods']);

/* ============================== markdown link checks ============================== */

const LINK_EXT_ALT = ['', '.md', '.mdx', '.rst', '.txt', '/README.md', '/index.md', '/README.rst', '/readme.md'];

function maskCode(md) {
  let out = md.replace(/```[\s\S]*?```/g, (m) => m.replace(/[^\n]/g, ' '));
  out = out.replace(/~~~[\s\S]*?~~~/g, (m) => m.replace(/[^\n]/g, ' '));
  return out;
}

function lineOf(text, idx) {
  let n = 1;
  for (let i = 0; i < idx && i < text.length; i++) if (text.charCodeAt(i) === 10) n++;
  return n;
}

function extractLinks(md) {
  const masked = maskCode(md);
  // also mask inline code spans
  const spans = [];
  const text = masked.replace(/`[^`\n]*`/g, (m) => { spans.push(m); return '`' + ' '.repeat(Math.max(0, m.length - 2)) + '`'; });
  const links = [];
  const re1 = /!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^)]*["'])?\s*\)/g;
  let m;
  while ((m = re1.exec(text))) links.push({ url: m[1], idx: m.index });
  const re2 = /(?:src|href)\s*=\s*["']([^"']+)["']/gi;
  while ((m = re2.exec(text))) links.push({ url: m[1], idx: m.index });
  return links;
}

function isSkippableUrl(u) {
  if (!u) return true;
  if (/^(https?:|mailto:|tel:|data:|javascript:|ftp:|#|\/\/)/i.test(u)) return true;
  if (u.startsWith('/')) return true; // root-relative web link (site path, not repo file)
  if (/[{}<>*|$]/.test(u)) return true; // template syntax
  if (/\s/.test(u)) return true;
  if (u.startsWith('../') && u.split('/').filter((s) => s === '..').length > 12) return true;
  return false;
}

function checkLinksInMarkdown(md, baseDir, exists) {
  const findings = [];
  const links = extractLinks(md);
  const seen = new Set();
  for (const { url, idx } of links) {
    if (isSkippableUrl(url)) continue;
    let rel = url.replace(/[#?].*$/, '');
    if (!rel) continue;
    try { rel = decodeURIComponent(rel); } catch (_) { continue; }
    rel = rel.replace(/\\/g, '/');
    let p = path.posix.normalize(path.posix.join(baseDir, rel));
    if (p.startsWith('..')) continue;
    p = p.replace(/^\.\//, '').replace(/\/+$/, '');
    if (!p || p === '.') continue;
    const trailingSlash = rel.endsWith('/');
    const key = p + (trailingSlash ? '/' : '');
    if (seen.has(key)) continue;
    seen.add(key);
    const alts = [p, ...LINK_EXT_ALT.slice(1).map((s) => (s.startsWith('/') ? p + s : p + s)), trailingSlash ? p + 'index.md' : null].filter(Boolean);
    let state = 'missing', actual = null;
    for (const a of alts) {
      const r = exists(a, trailingSlash);
      if (r === 'exact') { state = 'ok'; break; }
      if (r === 'case' && state !== 'exact') { state = 'wrong-case'; actual = a; }
    }
    if (state === 'missing') findings.push({ kind: 'broken-link', file: null, line: lineOf(md, idx), target: url.slice(0, 140), resolved: p.slice(0, 140) });
    else if (state === 'wrong-case') findings.push({ kind: 'wrong-case-link', file: null, line: lineOf(md, idx), target: url.slice(0, 140), resolved: actual.slice(0, 140) });
  }
  return findings;
}

function treeExistsFn(treePaths) {
  const exact = new Set(treePaths);
  const lower = new Map();
  for (const p of treePaths) { const l = p.toLowerCase(); if (!lower.has(l)) lower.set(l, p); }
  return (p) => {
    if (exact.has(p)) return 'exact';
    const l = p.toLowerCase();
    if (lower.has(l)) return 'case';
    return null;
  };
}

/* ============================== local repo walker ============================== */

function walkRepo(dir) {
  const files = []; // {rel, abs, size}
  const stack = [''];
  while (stack.length) {
    const relDir = stack.pop();
    let entries;
    try { entries = fs.readdirSync(path.join(dir, relDir), { withFileTypes: true }); } catch (_) { continue; }
    for (const e of entries) {
      const rel = relDir ? relDir + '/' + e.name : e.name;
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) stack.push(rel); continue; }
      if (!e.isFile()) continue;
      if (e.name.startsWith('._')) continue; // AppleDouble resource-fork junk
      let st; try { st = fs.statSync(path.join(dir, rel)); } catch (_) { continue; }
      if (st.size > 4 * 1024 * 1024) continue;
      files.push({ rel, abs: path.join(dir, rel), size: st.size });
    }
  }
  return files;
}

const TEXT_EXT = new Set(['.py', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.json', '.yml', '.yaml', '.md', '.mdx', '.txt', '.toml', '.cfg', '.ini', '.sh', '.bash', '.zsh', '.ps1', '.bat', '.cmd', '.html', '.htm', '.css', '.scss', '.go', '.rs', '.java', '.kt', '.c', '.h', '.cc', '.cpp', '.hpp', '.rb', '.php', '.sql', '.xml', '.vue', '.svelte', '.astro', '.env', '.example', '.conf', '.rst', '.adoc', '.dockerfile', '.tf', '.lua', '.r', '.jl', '.dart', '.swift', '.cs', '.proto', '.graphql', '.gql']);
const BINARY_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.svg', '.pdf', '.zip', '.gz', '.tgz', '.tar', '.rar', '.7z', '.mp4', '.mp3', '.wav', '.woff', '.woff2', '.ttf', '.otf', '.eot', '.so', '.dll', '.exe', '.bin', '.pt', '.pth', '.onnx', '.parquet', '.arrow', '.npy', '.npz', '.pkl', '.pickle', '.safetensors', '.h5', '.hdf5', '.db', '.sqlite', '.class', '.jar', '.wasm']);

function extOf(p) { const b = p.slice(p.lastIndexOf('/') + 1); const i = b.lastIndexOf('.'); return i <= 0 ? '' : b.slice(i).toLowerCase(); }

function runFile(cmd, args, timeout = 20000, input = null) {
  return new Promise((resolve) => {
    const child = execFile(cmd, args, { maxBuffer: 8 * 1024 * 1024, timeout }, (err, stdout, stderr) => {
      resolve({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, stdout: String(stdout || ''), stderr: String(stderr || ''), timedOut: !!err?.killed });
    });
    if (input != null && child.stdin) { child.stdin.end(input); }
  });
}

async function poolRun(items, n, fn) {
  let i = 0;
  const workers = Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; await fn(items[k], k); }
  });
  await Promise.all(workers);
}

const JS_IGNORE_ERR = /Unexpected token '<'|Unexpected token 'interface'|Unexpected token 'type'|Unexpected token 'enum'|Cannot use import statement outside a module|Unexpected reserved word|Unexpected identifier 'from'|Missing initializer in const declaration|Invalid or unexpected token|Unexpected token '@'/;

async function scanRepo(r, meta) {
  const dir = path.join(SRC, r.full_name.replace('/', '__'));
  const findings = { json: [], yaml: [], pySyntax: [], jsSyntax: [], conflict: [], ruff: [], mdLinks: [] };
  const skipped = { json: 0, yaml: 0 };
  let linesOfCode = 0;
  const files = walkRepo(dir);
  const stat = { files: files.length };

  // ---- JSON ----
  const jsonFiles = files.filter((f) => {
    if (extOf(f.rel) !== '.json') return false;
    const b = path.basename(f.rel);
    if (/^(tsconfig|jsconfig).*\.json$/i.test(b) || b === 'settings.json' || b.endsWith('.code-workspace')) return false;
    if (/\.vscode\/|\.devcontainer\/|\.zed\/|\.idea\//.test(f.rel)) return false;
    if (/package-lock\.json$|npm-shrinkwrap\.json$|yarn\.lock$/.test(b)) return false;
    if (/\/?(test|tests|__tests__|fixtures|testdata|samples?)\//i.test('/' + f.rel)) return false;
    if (VENDOR_DIRS.has(f.rel.split('/')[0])) return false;
    return true;
  });
  for (const f of jsonFiles) {
    try { JSON.parse(fs.readFileSync(f.abs, 'utf8')); } catch (e) {
      const msg = String(e.message || e);
      // JSONC-ish files (comments) are not real JSON, but plain .json must be valid; keep as finding only if no comment markers
      const txt = fs.readFileSync(f.abs, 'utf8').slice(0, 4000);
      const commented = /^\s*\/\//m.test(txt) || /\/\*/.test(txt.slice(0, 2000));
      findings.json.push({ file: f.rel, msg: msg.slice(0, 160), commented });
    }
  }

  // ---- YAML ----
  const yamlFiles = files.filter((f) => ['.yml', '.yaml'].includes(extOf(f.rel)) && !VENDOR_DIRS.has(f.rel.split('/')[0]) && !/helm|charts?\//.test(f.rel) && f.size < 1024 * 1024);
  for (const f of yamlFiles) {
    const txt = fs.readFileSync(f.abs, 'utf8');
    if (/\{\{|\{%|\{%-|<%|(^|\s)![A-Za-z][\w-]*/m.test(txt)) { skipped.yaml++; continue; } // templated YAML (Helm/Ansible/mkdocs macros/Jinja, custom tags)
    try {
      const docs = YAML.parseAllDocuments(txt, { uniqueKeys: false, strict: false, prettyErrors: false });
      let errs = [];
      let multi = false;
      for (const doc of docs) {
        for (const e of doc.errors || []) {
          const m = String(e.message || e);
          if (/Unresolved tag|Unknown tag/i.test(m)) continue;
          if (/Source contains multiple documents/i.test(m)) { multi = true; continue; }
          errs.push({ msg: m, line: e.linePos?.[0]?.line || null });
        }
      }
      void multi;
      if (errs.length) findings.yaml.push({ file: f.rel, msg: String(errs[0].msg).slice(0, 180), line: errs[0].line });
    } catch (e) { findings.yaml.push({ file: f.rel, msg: String(e.message || e).slice(0, 180), line: null }); }
  }

  // ---- conflict markers ----
  for (const f of files) {
    const ext = extOf(f.rel);
    if (BINARY_EXT.has(ext)) continue;
    if (f.size > 2 * 1024 * 1024) continue;
    if (ext && !TEXT_EXT.has(ext) && !/dockerfile|makefile|license|readme/i.test(f.rel)) continue;
    let txt; try { txt = fs.readFileSync(f.abs, 'latin1'); } catch (_) { continue; }
    if (txt.includes('<<<<<<<') && txt.includes('>>>>>>>')) {
      const idx = txt.indexOf('<<<<<<<');
      // require the marker at line start followed by space or newline
      const lineStart = txt.lastIndexOf('\n', idx) + 1;
      if (/^<{7}( |\r?$)/m.test(txt.slice(lineStart)) && /^>{7}( |\r?$)/m.test(txt)) findings.conflict.push({ file: f.rel, line: txt.slice(0, idx).split('\n').length });
    }
  }

  // ---- Python syntax ----
  const pyFiles = files.filter((f) => extOf(f.rel) === '.py' && !VENDOR_DIRS.has(f.rel.split('/')[0]) && f.size < 1024 * 1024).slice(0, 5000);
  stat.pyFiles = pyFiles.length;
  if (pyFiles.length) {
    const res = await runFile('python3.13', [path.join(__dirname, 'py_syntax.py')], 120000, JSON.stringify(pyFiles.map((f) => f.abs)));
    try {
      const arr = JSON.parse(res.stdout || '[]');
      for (const a of arr) findings.pySyntax.push({ file: pyFiles[a.i]?.rel || '?', line: a.line, msg: a.msg });
    } catch (_) { stat.pyErr = res.stderr.slice(0, 120); }
  }

  // ---- JS syntax ----
  const jsFiles = files.filter((f) => {
    const e = extOf(f.rel);
    if (e !== '.js' && e !== '.mjs' && e !== '.cjs') return false;
    if (/\.min\.js$|\.bundle\.js$/.test(f.rel)) return false;
    if (VENDOR_DIRS.has(f.rel.split('/')[0])) return false;
    if (/\/(dist|build|out|coverage|public\/assets|static\/js|www|bundle)\//.test('/' + f.rel)) return false;
    if (f.size > 600 * 1024) return false;
    return true;
  }).slice(0, 700);
  stat.jsFiles = jsFiles.length;
  const jsHits = [];
  await poolRun(jsFiles, 10, async (f) => {
    const res = await runFile(process.execPath, ['--check', f.abs], 15000);
    if (res.code !== 0) {
      const txt = (res.stderr || '').split('\n').find((l) => /SyntaxError|Error:/.test(l)) || (res.stderr || '').slice(0, 160);
      if (JS_IGNORE_ERR.test(txt)) return;
      // count long lines (minified) etc.
      jsHits.push({ file: f.rel, msg: String(txt).trim().slice(0, 180) });
    }
  });
  findings.jsSyntax = jsHits.slice(0, 20);

  // ---- ruff pyflakes-class ----
  if (stat.pyFiles > 0 && stat.pyFiles < 4000) {
    const res = await runFile('python3.13', ['-m', 'ruff', 'check', '--isolated', '--no-cache', '--exit-zero', '--output-format', 'json', '--select', 'F821,F822,F823,F811', '--extend-exclude', 'node_modules,.venv,venv,site-packages,third_party,vendor,build,dist', dir], 180000);
    try {
      const arr = JSON.parse(res.stdout || '[]');
      for (const x of arr) findings.ruff.push({ file: path.relative(dir, x.filename).replace(/\\/g, '/'), line: x.location?.row, col: x.location?.column, code: x.code, msg: String(x.message || '').slice(0, 160) });
    } catch (_) { stat.ruffErr = res.stderr.slice(0, 100); }
  }

  // ---- markdown local link checks ----
  const mdFiles = files.filter((f) => ['.md', '.mdx'].includes(extOf(f.rel)) && !VENDOR_DIRS.has(f.rel.split('/')[0]) && !/node_modules|site-packages|(^|\/)(macros|includes|snippets|partials|shortcodes|templates|_snippets)\//.test(f.rel) && f.size < 1500 * 1024)
    .filter((f) => { const t = fs.readFileSync(f.abs, 'utf8'); return !(/\{\{|\{%|\{%-/.test(t.slice(0, 20000))); })
    .sort((a, b) => (a.rel.split('/').length - b.rel.split('/').length) || (b.size - a.size)).slice(0, 80);
  stat.mdFiles = mdFiles.length;
  const dirCache = new Map();
  const dirList = (relDir) => {
    if (dirCache.has(relDir)) return dirCache.get(relDir);
    let set = null;
    try { set = new Set(fs.readdirSync(path.join(dir, relDir || '.'))); } catch (_) { set = null; }
    dirCache.set(relDir, set); return set;
  };
  const existsLocal = (p, isDir) => {
    const lastSlash = p.lastIndexOf('/');
    const d = lastSlash > 0 ? p.slice(0, lastSlash) : '';
    const name = lastSlash >= 0 ? p.slice(lastSlash + 1) : p;
    const set = dirList(d);
    if (!set) return null;
    // GitHub resolves relative links to files OR directories (with or without a trailing slash)
    if (set.has(name)) return 'exact';
    for (const n of set) if (n.toLowerCase() === name.toLowerCase()) return 'case';
    return null;
  };
  for (const f of mdFiles) {
    const txt = fs.readFileSync(f.abs, 'utf8');
    const base = f.rel.includes('/') ? f.rel.slice(0, f.rel.lastIndexOf('/')) : '';
    const res = checkLinksInMarkdown(txt, base, existsLocal);
    for (const x of res) findings.mdLinks.push({ file: f.rel, line: x.line, kind: x.kind, target: x.target, resolved: x.resolved });
  }

  return { findings, stat, skipped };
}

/* ============================== run over all 100 ============================== */

const out = { generated_at: new Date().toISOString(), repos: {} };
const catTotals = {};
let idx = 0;
for (const r of list) {
  idx++;
  const meta = fs.existsSync(path.join(META, `${r.rank}.json`)) ? JSON.parse(fs.readFileSync(path.join(META, `${r.rank}.json`), 'utf8')) : null;
  const rec = { rank: r.rank, full_name: r.full_name, stars: r.stars, language: r.language, size_kb: r.size_kb, cloned: clonedSet.has(r.full_name), findings: {}, counts: {}, clone: null };
  // README (API tree) link checks for ALL repos
  if (meta && meta.readme && meta.tree && !meta.truncated) {
    const base = meta.readme_path.includes('/') ? meta.readme_path.slice(0, meta.readme_path.lastIndexOf('/')) : '';
    const res = checkLinksInMarkdown(meta.readme, base, treeExistsFn(meta.tree.map((x) => x.p)));
    rec.findings.mdLinks = res.map((x) => ({ file: meta.readme_path, ...x }));
  }
  rec.truncatedTree = !!meta?.truncated;
  if (clonedSet.has(r.full_name)) {
    const t0 = Date.now();
    try {
      const { findings, stat } = await scanRepo(r, meta);
      // merge: prefer local mdLinks if local scan covered README (it does for root README; use local mdLinks as authoritative, keep API-only ones only if local missed README)
      const localFiles = new Set(findings.mdLinks.map((x) => x.file));
      const apiLinks = (rec.findings.mdLinks || []).filter((x) => !localFiles.has(x.file));
      rec.findings = { ...findings, mdLinks: [...findings.mdLinks, ...apiLinks] };
      rec.stat = stat;
      rec.scanSecs = +((Date.now() - t0) / 1000).toFixed(1);
    } catch (e) { rec.error = String(e.stack || e).slice(0, 300); console.error('scan failed', r.full_name, rec.error); }
  } else {
    const st = cloneStatus.find((c) => c.full_name === r.full_name);
    rec.clone = st ? { status: st.status, size_kb: r.size_kb } : { status: 'not-attempted' };
  }
  for (const [k, v] of Object.entries(rec.findings || {})) {
    if (Array.isArray(v) && v.length) {
      catTotals[k] = catTotals[k] || { repos: 0, items: 0 };
      catTotals[k].repos++; catTotals[k].items += v.length;
    }
  }
  out.repos[r.full_name] = rec;
  if (idx % 10 === 0) console.log(`scanned ${idx}/100  (${r.full_name})  elapsed ${(Date.now() - out.startedAt || 0)}`);
}
fs.writeFileSync(path.join(__dirname, 'scan-results.json'), JSON.stringify(out, null, 2));

// compact summary
console.log('\n=== CATEGORY TOTALS (repos / items) ===');
for (const [k, v] of Object.entries(catTotals).sort((a, b) => b[1].items - a[1].items)) console.log(`${k.padEnd(10)} ${String(v.repos).padStart(3)} repos  ${String(v.items).padStart(4)} items`);
const clonedCount = Object.values(out.repos).filter((r) => r.cloned).length;
console.log(`cloned & deep-scanned: ${clonedCount}/100`);
