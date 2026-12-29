// Research step 2: fetch READMEs + file trees for all 100 repos, and download+extract tarballs for repos up to 150 MB.
import { execFileSync, execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPOS = path.join(__dirname, '..', '_repos');
const SRC = path.join(REPOS, 'src');
const META = path.join(REPOS, 'meta');
fs.mkdirSync(SRC, { recursive: true });
fs.mkdirSync(META, { recursive: true });

const ghJson = (args) => JSON.parse(execFileSync('gh', ['api', ...args], { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 }));
const list = JSON.parse(fs.readFileSync(path.join(__dirname, 'top100.json'), 'utf8')).repos;
const mode = process.argv[2] || 'all'; // all | meta | clone
const MAX_KB = 260 * 1024; // 260 MB repo size cap

const safe = (full) => full.replace('/', '__');

async function fetchMeta(r, i) {
  const out = path.join(META, `${r.rank}.json`);
  if (fs.existsSync(out)) return;
  const rec = { full_name: r.full_name, rank: r.rank, readme_path: null, readme: null, tree: null, truncated: false, error: null };
  try {
    try {
      const m = ghJson([`repos/${r.full_name}/readme`]);
      rec.readme_path = m.path;
      rec.readme = await (await fetch(m.download_url, { signal: AbortSignal.timeout(30000) })).text();
    } catch (e) { rec.error = 'readme: ' + String(e.message || e).slice(0, 100); }
    try {
      const t = ghJson([`repos/${r.full_name}/git/trees/${encodeURIComponent(r.default_branch)}?recursive=1`]);
      rec.truncated = !!t.truncated;
      rec.tree = (t.tree || []).map((x) => ({ p: x.path, t: x.type, s: x.size || 0 }));
    } catch (e) { rec.error = (rec.error || '') + ' tree: ' + String(e.message || e).slice(0, 100); }
  } catch (e) { rec.error = String(e.message || e).slice(0, 200); }
  fs.writeFileSync(out, JSON.stringify(rec));
}

const pool = async (items, n, fn) => {
  let idx = 0; let done = 0;
  const worker = async () => {
    while (idx < items.length) {
      const k = idx++;
      try { await fn(items[k], k); } catch (e) { console.error('worker error', k, String(e.message || e).slice(0, 120)); }
      done++;
      if (done % 10 === 0) console.log(`  progress ${done}/${items.length}`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
};

if (mode === 'all' || mode === 'meta') {
  console.log('fetching READMEs + trees for 100 repos…');
  await pool(list, 5, fetchMeta);
  console.log('meta done');
}

function run(cmd, args) {
  return new Promise((resolve) => execFile(cmd, args, { maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => resolve({ code: err ? (err.code ?? 1) : 0, stdout, stderr })));
}

async function fetchTarball(r) {
  const dir = path.join(SRC, safe(r.full_name));
  const okFlag = path.join(dir, '.scan_ok');
  if (fs.existsSync(okFlag)) return { full_name: r.full_name, rank: r.rank, status: 'cached', dir };
  const sizeMB = r.size_kb / 1024;
  if (r.size_kb > MAX_KB) return { full_name: r.full_name, rank: r.rank, status: 'skipped-too-large', size_kb: r.size_kb };
  const tgz = path.join(REPOS, 'raw', `${safe(r.full_name)}.tgz`);
  fs.mkdirSync(path.dirname(tgz), { recursive: true });
  const url = `https://codeload.github.com/${r.full_name}/tar.gz/refs/heads/${encodeURIComponent(r.default_branch)}`;
  const t0 = Date.now();
  try {
    if (!fs.existsSync(tgz) || fs.statSync(tgz).size < 1000) {
      const res = await fetch(url, { signal: AbortSignal.timeout(240000) });
      if (!res.ok) return { full_name: r.full_name, rank: r.rank, status: 'download-failed', http: res.status, size_kb: r.size_kb };
      await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tgz));
    }
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const bsdtar = 'C:/Windows/System32/tar.exe';
    const tarCmd = fs.existsSync(bsdtar) ? bsdtar : 'tar';
    const x = await run(tarCmd, ['-xzf', tgz, '-C', dir, '--strip-components=1']);
    if (x.code !== 0) return { full_name: r.full_name, rank: r.rank, status: 'extract-failed', err: String(x.stderr || '').slice(0, 160), size_kb: r.size_kb };
    fs.writeFileSync(okFlag, new Date().toISOString());
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    return { full_name: r.full_name, rank: r.rank, status: 'cloned', size_kb: r.size_kb, secs: +secs, dir };
  } catch (e) {
    return { full_name: r.full_name, rank: r.rank, status: 'error', err: String(e.message || e).slice(0, 160), size_kb: r.size_kb };
  }
}

if (mode === 'all' || mode === 'clone') {
  const eligible = list.filter((r) => r.size_kb <= MAX_KB);
  console.log(`downloading tarballs for ${eligible.length}/100 repos ≤ ${MAX_KB / 1024} MB (${list.length - eligible.length} skipped as larger)…`);
  const results = [];
  const t0 = Date.now();
  await pool(eligible, 6, async (r) => {
    const res = await fetchTarball(r);
    results.push(res);
    if (res.status !== 'cloned' && res.status !== 'cached') console.log('  !', r.full_name, res.status, res.err || res.http || '');
    else if (res.status === 'cloned') console.log('  ✓', r.full_name, `${(res.size_kb / 1024).toFixed(1)} MB in ${res.secs}s`);
  });
  fs.writeFileSync(path.join(REPOS, 'clone-status.json'), JSON.stringify(results, null, 2));
  console.log(`clone phase done in ${((Date.now() - t0) / 1000).toFixed(0)}s:`, results.reduce((a, r) => { a[r.status] = (a[r.status] || 0) + 1; return a; }, {}));
}
