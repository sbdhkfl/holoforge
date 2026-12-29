import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync('research/scan-results.json','utf8')).repos;
const by = (k) => Object.values(d).filter(r => (r.findings?.[k]||[]).length).map(r => [r.full_name, r.findings[k].length, r.findings[k]]).sort((a,b)=>b[1]-a[1]);
console.log('--- pySyntax top repos');
for (const [n,c,arr] of by('pySyntax').slice(0,8)) console.log(c, n, '| sample:', arr.slice(0,2).map(x=>`${x.file.split('/').pop()}:${x.line} ${x.msg}`).join(' // '));
const msgCount = {}; for (const [, , arr] of by('pySyntax')) for (const x of arr) { const m = x.msg.slice(0,50); msgCount[m]=(msgCount[m]||0)+1; }
console.log('pySyntax msg types:', Object.entries(msgCount).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([m,c])=>`${c}× ${m}`).join(' | '));
console.log('\n--- mdLinks top repos');
for (const [n,c,arr] of by('mdLinks').slice(0,12)) { const kinds = {}; for (const x of arr) kinds[x.kind]=(kinds[x.kind]||0)+1; console.log(c, n, JSON.stringify(kinds), '| e.g.', arr.slice(0,2).map(x=>`${x.file}:${x.line} ${x.target}`).join(' // ')); }
console.log('\n--- ruff');
for (const [n,c,arr] of by('ruff').slice(0,12)) { const codes = {}; for (const x of arr) codes[x.code]=(codes[x.code]||0)+1; console.log(c, n, JSON.stringify(codes), '| e.g.', arr.slice(0,2).map(x=>`${x.file}:${x.line} ${x.code} ${x.msg.slice(0,60)}`).join(' // ')); }
console.log('\n--- yaml');
for (const [n,c,arr] of by('yaml')) console.log(c, n, '|', arr.slice(0,3).map(x=>`${x.file}:${x.line||'?'} ${x.msg.slice(0,90)}`).join(' // '));
console.log('\n--- json');
for (const [n,c,arr] of by('json')) console.log(c, n, '|', arr.slice(0,3).map(x=>`${x.file} commented=${x.commented} ${x.msg.slice(0,80)}`).join(' // '));
console.log('\n--- conflict');
for (const [n,c,arr] of by('conflict')) console.log(c, n, '|', arr.map(x=>`${x.file}:${x.line}`).join(' // '));
console.log('\n--- jsSyntax');
for (const [n,c,arr] of by('jsSyntax')) console.log(c, n, '|', arr.slice(0,3).map(x=>`${x.file} ${x.msg.slice(0,90)}`).join(' // '));
