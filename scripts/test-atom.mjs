// Dev-only E2E test for the Atomic Lab (transmutation, isotopes, ions, predicted elements).
import { chromium } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'shots');
fs.mkdirSync(outDir, { recursive: true });
const url = 'file:///' + path.join(root, 'dist', 'index.html').replace(/\\/g, '/');

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-gpu-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE.ERROR', m.text().slice(0, 300)); } });
page.on('pageerror', (e) => { errors.push(e.message); console.log('PAGEERROR', e.message, (e.stack || '').split('\n').slice(0, 3).join(' | ')); });
const sleep = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: path.join(outDir, n + '.png') });
const results = [];
const check = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`); };

const atomState = () => page.evaluate(() => {
  const app = window.__app; const id = app.selectedAtomId();
  if (!id) return null;
  const c = app.atomCounts(id);
  const ps = app.atomParts(id);
  return { id, ...c, parts: ps.length, names: ps.map((p) => p.name), group: ps[0].group, sel: app.model.selection.size, total: app.model.parts.length };
});
const labText = (sel) => page.locator(sel).first().innerText();
const rawText = (sel) => page.locator(sel).first().textContent();
const clickAd = async (key, dir) => { await page.locator(`[data-ad="${key}"][data-dd="${dir}"]`).click(); await sleep(450); };

await page.goto(url);
await sleep(1600);
await page.locator('#welcome-start').click();
await sleep(400);

/* ---------- 1. add Fe atom and inspect the lab ---------- */
await page.evaluate(() => window.__app.addAtom(26));
await sleep(900);
let st = await atomState();
check('Fe atom added: 26p 30n 26e in 10 parts', st && st.z === 26 && st.n === 30 && st.e === 26 && st.parts === 10, JSON.stringify({ z: st?.z, n: st?.n, e: st?.e, parts: st?.parts }));
check('atom lab panel visible', await page.locator('.atom-lab').count() === 1);
check('symbol badge shows Fe', (await labText('.atom-sym')).replace(/\s+/g, ' ').includes('Fe'));
const sub0 = (await labText('.atom-sub')).trim();
check('isotope shown as 56Fe, stable', sub0.includes('56Fe') && (await labText('.atom-badges')).includes('Stable'), sub0);
check('Iron properties: melting point 1811 K, density 7.874 g/cm³', (await labText('#inspector')).includes('1811 K') && (await labText('#inspector')).includes('7.874 g/cm³'));
const notes0 = await labText('.atom-notes');
check('behaviour notes mention chemistry + neutral charge', /chemistry/i.test(notes0) && /Neutral atom: 26 electrons balance 26 protons/.test(notes0) && /valley of stability/.test(notes0));
await shot('a01-iron-lab');

/* ---------- 2. +1 proton → transmute to Cobalt ---------- */
await clickAd('z', 1);
st = await atomState();
check('+1 proton transmutes Fe → Co (Z=27, parts rebuilt)', st.z === 27 && st.n === 30 && st.e === 26 && st.parts === 10, JSON.stringify({ z: st.z, n: st.n, e: st.e, parts: st.parts }));
check('element card now shows Cobalt / Co', (await labText('.atom-name')).includes('Cobalt') && (await labText('.atom-sym')).includes('Co'));
check('parts renamed Protons ×27 / Neutrons ×30', st.names.includes('Protons ×27') && st.names.includes('Neutrons ×30'), st.names.join(','));
check('Co-57 predicted proton-rich (β⁺ / EC)', (await labText('.atom-badges')).includes('β⁺') && (await labText('.atom-sub')).includes('57Co'), (await labText('.atom-badges')).replace(/\s+/g, ' '));
await shot('a02-cobalt-transmuted');

/* ---------- 3. +2 neutrons → Co-59 stable; note neutrality restored via -1 electron ---------- */
await clickAd('n', 1);
await clickAd('n', 1);
check('E already 26 → Co⁺ ion (charge +1)', (await atomState()).e === 26 && (await rawText('.atag.ion')) === 'Co⁺', await rawText('.atag.ion'));
await page.locator('[data-act="atom-neutral"]').click();
await sleep(450);
st = await atomState();
check('Neutralise sets electrons = 27', st.e === 27 && (await page.locator('.atag.ion').count()) === 0, `e=${st.e}`);
check('Co-59 (N=32) is stable', (await labText('.atom-sub')).includes('59Co') && (await labText('.atom-badges')).includes('Stable'), (await labText('.atom-sub')).trim());

/* ---------- 4. ion: add electron → anion; remove two → cation ---------- */
await clickAd('e', 1);
check('+1 electron → anion Co⁻ (charge −1)', (await atomState()).e === 28 && (await rawText('.atag.ion')) === 'Co⁻', await rawText('.atag.ion'));
check('anion note mentions gained 1 electron', /Anion Co⁻: gained 1 electron/.test(await labText('.atom-notes')));
await clickAd('e', -1);
await clickAd('e', -1);
check('−2 electrons → cation Co⁺', (await atomState()).e === 26 && (await rawText('.atag.ion')) === 'Co⁺', await rawText('.atag.ion'));
await page.locator('[data-act="atom-neutral"]').click();
await sleep(450);
await shot('a03-cobalt-ion-cycles');

/* ---------- 5. −1 proton → Fe-58 anion (electrons unchanged!), then +1 n → Fe-59 radioactive, stabilise ---------- */
await clickAd('z', -1);
st = await atomState();
check('−1 proton from Co-59 → Fe-58 (stable isotope) with 27 e → anion Fe⁻', st.z === 26 && st.n === 32 && st.e === 27 && (await labText('.atom-name')).includes('Iron') && (await labText('.atom-sub')).includes('58Fe') && (await rawText('.atag.ion')) === 'Fe⁻', JSON.stringify({ z: st.z, n: st.n, e: st.e }));
await page.locator('[data-act="atom-neutral"]').click();
await sleep(450);
await clickAd('n', 1);
check('+1 neutron → Fe-59 radioactive β⁻', (await labText('.atom-sub')).includes('59Fe') && /Radioactive/.test(await labText('.atom-badges')) && /β⁻/.test(await labText('.atom-badges')), (await labText('.atom-badges')).replace(/\s+/g, ' '));
check('Fe-59 notes mention neutron-rich β⁻ decay', /Neutron-rich/.test(await labText('.atom-notes')) && /β⁻ decay/.test(await labText('.atom-notes')));
await page.locator('[data-act="atom-stabilise"]').click();
await sleep(500);
st = await atomState();
check('Stabilise isotope → nearest stable Fe-58 (N=32)', st.z === 26 && st.n === 32 && st.e === 26 && (await labText('.atom-sub')).includes('58Fe') && (await labText('.atom-badges')).includes('Stable'), JSON.stringify({ z: st.z, n: st.n, e: st.e }));

/* ---------- 6. Jump to Z=126 predicted new element + island of stability ---------- */
await page.locator('#atom-z').fill('126');
await page.locator('[data-act="atom-goto"]').click();
await sleep(650);
st = await atomState();
const name126 = await rawText('.atom-name');
check('Jump to Z=126 → Unbihexium (predicted new element), neutral', st.z === 126 && st.e === 126 && st.n === 195 && name126.includes('Unbihexium') && name126.includes('predicted new element'), `${name126} · N=${st.n} E=${st.e}`);
check('predicted badge + systematic symbol Ubh', (await labText('.atom-sym')).includes('Ubh') && (await labText('.atom-badges')).includes('Predicted radioactive'), (await labText('.atom-sym')).replace(/\s+/g, ' '));
check('126 protons part exists + electrons shells (8 shells)', st.names.includes('Protons ×126') && st.names.filter((n) => n.includes('e⁻')).length === 8, st.names.join(','));
await shot('a04-unbihexium');
await page.evaluate(() => { const app = window.__app; const id = app.selectedAtomId(); app.setAtomCounts(id, { n: 184 }); });
await sleep(600);
const islandTxt = await labText('.atom-notes');
check('N=184 at Z=126 flags the island of stability', /island of stability/i.test(islandTxt) && /half-lives could reach/i.test(islandTxt));
await shot('a05-island-of-stability');

/* ---------- 7. deleting the Protons part removes 1 proton (transmutes to Z=125) ---------- */
// select just the protons cluster and press Delete (same path as dock delete button on a selected part)
await page.evaluate(() => {
  const app = window.__app; const id = app.selectedAtomId();
  const pr = app.atomParts(id).find((p) => p.atom.role === 'protons');
  app.model.setSelection([pr.id]);
});
await sleep(400);
await page.keyboard.press('Delete');
await sleep(800);
st = await atomState();
const name125 = st ? await rawText('.atom-name') : '';
check('deleting the Protons part removes 1 proton → Ubp (Z=125)', st && st.z === 125 && name125.includes('Unbipentium'), st ? `z=${st.z} ${name125} parts=${st.names.length}` : 'no atom selected');
check('neutrons preserved at N=184; electrons stay 126 → anion Ubp⁻', st && st.n === 184 && st.e === 126 && (await rawText('.atag.ion')) === 'Ubp⁻', JSON.stringify({ n: st?.n, e: st?.e }));

/* ---------- 8. undo restores Z=126 and re-selects the atom ---------- */
await page.keyboard.press('Control+z');
await sleep(800);
st = await atomState();
check('Undo restores Unbihexium (Z=126) and keeps atom selected', st && st.z === 126 && st.parts >= 18 && (await rawText('.atom-name')).includes('Unbihexium'), st ? `z=${st.z} parts=${st.parts} sel=${st.sel}` : 'no selection');
// delete tool path: app.deletePart() on the neutrons cluster removes exactly 1 neutron
await page.evaluate(() => {
  const app = window.__app; const id = app.selectedAtomId();
  const ne = app.atomParts(id).find((p) => p.atom.role === 'neutrons');
  app.deletePart(ne.id);
});
await sleep(700);
st = await atomState();
check('deletePart on Neutrons cluster removes 1 neutron → N=183', st && st.z === 126 && st.n === 183 && st.e === 126, JSON.stringify({ z: st?.z, n: st?.n, e: st?.e }));

/* ---------- 9. hydrogen isotopes + deleting the whole atom ---------- */
await page.evaluate(() => { const app = window.__app; app.model.clearAll(false); app.model.undoStack = []; app.model.redoStack = []; app.bus.emit('history'); app.addAtom(1); });
await sleep(800);
st = await atomState();
check('H atom: 1 proton, 0 neutrons, 3 parts (no neutron cluster)', st.z === 1 && st.n === 0 && st.e === 1 && st.parts === 3 && st.names.length === 3, JSON.stringify({ z: st.z, n: st.n, parts: st.parts, names: st.names }));
check('1H is named Protium', (await labText('.atom-sub')).includes('Protium'), (await labText('.atom-sub')).trim());
check('neutron − disabled at N=0', await page.locator('[data-ad="n"][data-dd="-1"]').isDisabled());
await clickAd('n', 1);
check('+1 neutron → Deuterium (2H)', (await labText('.atom-sub')).includes('Deuterium') && (await labText('.atom-badges')).includes('Stable'));
await clickAd('n', 1);
check('+1 neutron → Tritium (3H), radioactive β⁻ 12.3 years', (await labText('.atom-sub')).includes('Tritium') && /Radioactive/.test(await labText('.atom-badges')) && /12\.3 years/.test(await labText('.atom-badges')), (await labText('.atom-badges')).replace(/\s+/g, ' '));
check('Tritium decay note explains β⁻', /β⁻/.test(await labText('.atom-notes')) && /12\.3 years/.test(await labText('.atom-notes')));
await shot('a06-tritium');
// add proton to tritium → He-4 nucleus with 1 electron = He⁺ (protons changed, electrons did not)
await clickAd('z', 1);
st = await atomState();
check('+1 proton on tritium → Helium-4 with 1 electron = He⁺ ion', st.z === 2 && st.n === 2 && st.e === 1 && (await labText('.atom-name')).includes('Helium') && (await rawText('.atag.ion')) === 'He⁺', JSON.stringify({ z: st.z, n: st.n, e: st.e }));
await page.locator('[data-act="atom-neutral"]').click();
await sleep(500);
st = await atomState();
check('Neutralise He⁺ → He-4 stable, 2 electrons', st.z === 2 && st.n === 2 && st.e === 2 && (await labText('.atom-badges')).includes('Stable'), JSON.stringify({ z: st.z, n: st.n, e: st.e }));
// select all atom parts via UI (already selected) and delete → whole atom gone
await page.locator('.tool[data-tool="select"]').click();
await sleep(200);
await page.keyboard.press('Delete');
await sleep(500);
const left = await page.evaluate(() => window.__app.model.parts.length);
check('Delete with the whole atom selected removes the whole atom', left === 0, `parts=${left}`);

/* ---------- 9b. "How to make it": synthesis route, criteria & factors ---------- */
const freshAtom = async (z, opts = {}) => {
  await page.evaluate(({ z, opts }) => {
    const app = window.__app;
    app.model.clearAll(false); app.model.undoStack = []; app.model.redoStack = []; app.bus.emit('history');
    app.addAtom(z, opts);
  }, { z, opts });
  await sleep(900);
};
await freshAtom(43);
check('How to make it section appears in the Atomic Lab', await page.locator('.synth-sec').count() === 1);
let syn = (await labText('.synth-sec')).replace(/\s+/g, ' ');
check('Tc: "Nuclear reactor" kind badge + difficulty 5/5', (await labText('.synth-kind')).includes('Nuclear reactor') && /5\/5/.test(await labText('.synth-diff')), (await labText('.synth-head')).replace(/\s+/g, ' '));
check('Tc: route + reaction ²³⁵U(n,f)⁹⁹Mo → ⁹⁹ᵐTc, facility & scale shown', /²³⁵U\(n,f\)⁹⁹Mo/.test(syn) && /Research reactors/i.test(syn) && /tonne-scale/.test(syn));
const critTc = await page.locator('.synth-crit').count();
const facTc = await page.locator('.synth-factors .atom-note').count();
check('Tc: criteria checklist (≥8 rows) + synthesis factors (≥4)', critTc >= 8 && facTc >= 4, `criteria=${critTc} factors=${facTc}`);
check('Tc: criteria include protons, neutrons, electrons, lifetime, N/Z balance, flux, target, facility', ['PROTONS', 'NEUTRONS', 'ELECTRONS', 'LIFETIME', 'NEUTRON–PROTON BALANCE', 'NEUTRON FLUX', 'TARGET / FEED', 'FACILITY & YIELD'].every((t) => syn.toUpperCase().includes(t)));
await shot('a08-how-to-make-tc');

await freshAtom(118);
syn = (await labText('.synth-sec')).replace(/\s+/g, ' ');
check('Og: accelerator kind, reaction ²⁴⁹Cf(⁴⁸Ca,3n)²⁹⁴Og, beam-energy criterion', (await labText('.synth-kind')).includes('Particle accelerator') && /²⁴⁹Cf\(⁴⁸Ca,3n\)²⁹⁴Og/.test(syn) && /Coulomb barrier ≈ \d+ MeV/.test(syn) && /MeV\/u/.test(syn), (await labText('.synth-kind')).trim());
check('Og-294: lifetime flagged red (t½ 0.7 ms) and only ~5 atoms ever made', (await page.locator('.synth-crit.bad').count()) >= 1 && /5 atoms/.test(syn));

await freshAtom(120, { neutrons: 184, electrons: 120 });
syn = (await labText('.synth-sec')).replace(/\s+/g, ' ');
check('Z=120 N=184: predicted badge, island of stability, magic N=184 shell criterion', (await labText('.synth-kind.predicted')).includes('never synthesised') && /Island of stability/i.test(syn) && /closed neutron shell/i.test(syn) && /inside the predicted island/i.test(syn));
check('Z=120 N=184: reaction explains ⁵⁰Ti + ²⁴⁹Cf cannot reach A=304 and suggests MNT', /⁵⁰Ti \+ ²⁴⁹Cf/.test(syn) && /cannot reach 304Ubn/.test(syn) && /multinucleon transfer/.test(syn));
await shot('a09-how-to-make-predicted');

await freshAtom(26);
await clickAd('e', -1);
syn = (await labText('.synth-sec')).replace(/\s+/g, ' ');
check('Fe⁺ ion: electron criterion flips to warning and explains ionisation', /ion charge \+1/.test(syn) && /ionisation energy/i.test(syn) && (await page.locator('.synth-crit.warn').count()) >= 1);

/* ---------- 10. periodic table modal shows real scientific properties ---------- */
await page.locator('.lib-cat[data-cat="atoms"] .lib-cat-head').click();
await sleep(150);
await page.locator('[data-open-ptable]').click();
await sleep(300);
await page.locator('.pel[data-z="79"]').click();
await sleep(200);
const ptTxt = (await labText('#pt-info')).replace(/\s+/g, ' ');
check('Periodic table info: gold melting 1337.33 K, density 19.3, electronegativity 2.54', /1337\.33 K/.test(ptTxt) && /19\.3 g\/cm³/.test(ptTxt) && /2\.54/.test(ptTxt) && /\[Xe\] 4f14 5d10 6s1/.test(ptTxt), ptTxt.slice(0, 170));
check('Periodic table info: "How it\'s made" + synthesis route + reaction for gold', /How it's made/.test(ptTxt) && /From nature \/ industry/.test(ptTxt) && /Synthesis route/.test(ptTxt) && /Cyanide leach/i.test(ptTxt) && /4Au \+ 8CN⁻/.test(ptTxt), ptTxt.slice(-220));
await shot('a07-ptable-gold');
await page.keyboard.press('Escape');

console.log('\nERRORS:\n' + (errors.join('\n') || '(none)'));
const fails = results.filter((r) => r.startsWith('FAIL'));
console.log(`\nSUMMARY: ${results.length - fails.length}/${results.length} passed`);
if (fails.length) console.log(fails.join('\n'));
await browser.close();
process.exit(fails.length ? 1 : 0);
