import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['01-x1xhlol-json', '02-last30days-any', '03-crawl4ai-amazon-json', '04-crawl4ai-webhook-dead-code', '05-firecrawl-types-all', '06-metagpt-docs-links'];
const resFile = path.join(__dirname, 'prs-results.json');
const results = fs.existsSync(resFile) ? JSON.parse(fs.readFileSync(resFile, 'utf8')) : [];

for (const id of ids) {
  console.log(`\n=== ${id} ===`);
  try {
    const out = execFileSync(process.execPath, [path.join(__dirname, 'make-pr.mjs'), path.join(__dirname, 'pr-specs', `${id}.json`)], { encoding: 'utf8', timeout: 900000, cwd: path.resolve(__dirname, '..') });
    console.log(out.trim());
    const url = (out.match(/PR: (\S+)/) || [])[1] || null;
    results.push({ id, ok: true, url, out: out.trim() });
  } catch (e) {
    const msg = `${e.stdout || ''}\n${e.stderr || e.message}`.trim();
    console.log('FAILED:', msg.slice(0, 700));
    results.push({ id, ok: false, err: msg.slice(0, 900), out: String(e.stdout || '').slice(0, 400) });
  }
  fs.writeFileSync(resFile, JSON.stringify(results, null, 2));
}
console.log('\nDONE');
