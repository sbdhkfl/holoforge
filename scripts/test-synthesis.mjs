// Unit tests for the "How to make it" synthesis engine (criteria + factors for every element).
import { synthesisInfo, synthesisSummary, productionData, bindingEnergy, coulombBarrier, MAKE_KINDS, DIFFICULTY } from '../src/data/synthesis.js';
import { describeAtom, elementInfo, defaultAtomCounts, MAX_Z } from '../src/data/atomic.js';

const results = [];
const check = (name, cond, extra = '') => {
  results.push({ name, cond: !!cond, extra });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`);
};

/* 1. every element Z=1..MAX_Z produces a complete plan for its default atom and a neutron-rich variant */
let complete = 0, withReaction = 0, withPair = 0;
const bad = [];
for (let z = 1; z <= MAX_Z; z++) {
  for (const dn of [0, 2, 6]) {
    const c = defaultAtomCounts(z);
    const s = synthesisInfo({ z, n: Math.min(400, c.n + dn), e: c.e });
    const ok = s && s.kind && MAKE_KINDS[s.kind] && s.difficulty >= 1 && s.difficulty <= 5 && DIFFICULTY[s.difficulty] &&
      s.origin && s.feed && s.route && s.conditions && s.facility && s.qty && s.kindLabel && s.kindIcon &&
      Array.isArray(s.criteria) && s.criteria.length >= 7 && Array.isArray(s.factors) && s.factors.length >= 3 &&
      s.criteria.every((r) => r.label && r.value && ['ok', 'info', 'warn', 'bad'].includes(r.state)) &&
      s.factors.every((f) => f.icon && f.title && f.text);
    if (ok) complete++; else bad.push(`${z}/${dn}`);
    if (dn === 0 && s?.reaction) withReaction++;
    if (dn === 0 && s?.barrier) withPair++;
  }
}
check('every element Z=1..200 has a complete synthesis plan (600 variants)', complete === MAX_Z * 3, `${complete}/${MAX_Z * 3}${bad.length ? ' bad: ' + bad.slice(0, 8).join(',') : ''}`);
check('z=0 / null returns null', synthesisInfo({ z: 0, n: 1, e: 0 }) === null && productionData(0) === null);

/* 2. curated facts: natural, reactor, accelerator, predicted */
const fe = synthesisInfo({ z: 26, n: 30, e: 26 });
check('Fe: natural industrial route (blast furnace) + reaction', fe.kind === 'natural' && /Blast furnace/.test(fe.route) && /Fe₂O₃ \+ 3CO/.test(fe.reaction) && /1\.3 Gt\/yr/.test(fe.qty), fe.kind);
check('Fe-56 criteria all ok (protons, neutrons, electrons, lifetime, N/Z, occurrence)', fe.criteria.filter((c) => c.state === 'ok').length >= 6 && fe.criteria.some((c) => /56Fe/.test(c.value) && c.state === 'ok'));
check('Fe: criteria include target/feed and facility rows', fe.criteria.some((c) => c.label === 'Target / feed' && /Haematite/.test(c.value)) && fe.criteria.some((c) => c.label === 'Facility & yield'));
check('Fe factors: cosmic origin + binding energy near iron peak', fe.factors.some((f) => /iron\/nickel peak/.test(f.text)) && fe.factors.some((f) => /Cosmic origin/.test(f.title)));

const tc = synthesisInfo({ z: 43, n: 56, e: 43 });
check('Tc: reactor-made, no stable isotope, difficulty 5', tc.kind === 'reactor' && /²³⁵U/.test(tc.reaction) && /Perrier/.test(tc.note) && tc.difficulty === 5);

const pu = synthesisInfo({ z: 94, n: 145, e: 94 });
check('Pu-239: reactor neutron capture chain + PUREX', pu.kind === 'reactor' && /²³⁸U\(n,γ\)²³⁹U/.test(pu.reaction) && /PUREX/.test(pu.route));

const fm = synthesisInfo({ z: 100, n: 157, e: 100 });
check('Fm-257: reactor, heaviest made by neutron capture, picograms', fm.kind === 'reactor' && /HFIR/.test(fm.facility) && /picogram/i.test(fm.qty) && /fermium gap/.test(fm.route));

const md = synthesisInfo({ z: 101, n: 155, e: 101 });
check('Md-256: accelerator, ²⁵³Es(α,n)²⁵⁶Md, Coulomb barrier computed', md.kind === 'accelerator' && md.reaction === '²⁵³Es(α,n)²⁵⁶Md' && md.barrier && md.barrier.Ecm > 15 && md.barrier.Ecm < 40, md.barrier ? `Ecm=${md.barrier.Ecm.toFixed(1)} MeV, ${md.barrier.perNucleon.toFixed(2)} MeV/u` : 'no barrier');

const og = synthesisInfo({ z: 118, n: 176, e: 118 });
check('Og-294: ²⁴⁹Cf(⁴⁸Ca,3n)²⁹⁴Og, difficulty 5, ~5 atoms', og.kind === 'accelerator' && og.reaction === '²⁴⁹Cf(⁴⁸Ca,3n)²⁹⁴Og' && /5 atoms/.test(og.qty) && og.difficulty === 5);
check('Og: beam-energy criterion states Coulomb barrier in MeV', og.criteria.some((c) => c.label === 'Beam energy' && /Coulomb barrier ≈ \d+ MeV/.test(c.value)));

/* 3. heavy-ion pairs match their reaction equations for all superheavies Z=104..118 */
let shOK = 0;
for (let z = 104; z <= 118; z++) {
  const c = defaultAtomCounts(z);
  const s = synthesisInfo(c);
  const [bz, ba, tz, ta] = s.predictedPair || [];
  const el = elementInfo(z);
  const sum = bz + tz;
  if (sum === z && s.predictedPair && s.barrier && s.barrier.Ecm > 60 && s.barrier.Ecm < 260) {
    // composite mass must exceed the listed reaction product by 1–6 evaporated neutrons
    const compA = ba + ta;
    const evaporated = compA - s.targetA;
    if (evaporated >= 1 && evaporated <= 6) shOK++;
  }
}
check('Z=104..118: beam Z + target Z = product Z and Coulomb barrier 60–260 MeV', shOK === 15, `${shOK}/15`);

/* 4. predicted superheavies Z=119..126 + beyond */
const uue = synthesisInfo({ z: 119, n: 177, e: 119 });
check('Z=119: predicted kind, ⁵⁰Ti + ²⁴⁹Bk reaction reaches ²⁹⁶Uue', uue.kind === 'predicted' && /⁵⁰Ti \+ ²⁴⁹Bk/.test(uue.reaction) && /3n → 296Uue/.test(uue.reaction), uue.reaction);
check('Z=119: showstopper criterion flags never-synthesised route (warn/bad)', uue.criteria.some((c) => c.state === 'bad' || c.state === 'warn'));
check('Z=119: reaction string contains systematic symbol Uue', /Uue/.test(uue.reaction));

const ubn = synthesisInfo({ z: 120, n: 184, e: 120 });
check('Z=120 N=184: island of stability factor + magic neutron shell criterion ok', ubn.island === true && ubn.criteria.some((c) => c.label === 'Shell closure' && c.state === 'ok' && /N = 184/.test(c.value)) && ubn.factors.some((f) => /Island of stability/.test(f.title)));
check('Z=120 N=184: too neutron-rich for Ti+Cf pair — says cannot reach A=304', /cannot reach 304Ubn/.test(ubn.reaction) && /multinucleon transfer/.test(ubn.reaction), ubn.reaction);

let predOK = 0;
for (let z = 119; z <= 126; z++) {
  const c = defaultAtomCounts(z);
  const s = synthesisInfo(c);
  const [bz, ba, tz, ta] = s.predictedPair || [];
  if (s.kind === 'predicted' && bz + tz === z && s.reaction.includes(elementInfo(z).symbol) && s.difficulty === 5) predOK++;
}
check('Z=119..126: each has a valid beam+target pair summing to Z', predOK === 8, `${predOK}/8`);

const z130 = synthesisInfo({ z: 130, n: 184, e: 130 });
check('Z=130 N=184: predicted, island factor, no beam pair but generic MNT feed', z130.kind === 'predicted' && z130.predictedPair === null && /multinucleon transfer/.test(z130.feed) && z130.island === true);

const z150 = synthesisInfo({ z: 150, n: 226, e: 150 });
check('Z=150: beyond-current-technology route flagged', z150.beyond === true && z150.criteria.some((c) => c.state === 'bad' && /beyond current technology/i.test(c.value)));

/* 5. ion & isotope sensitivity of the criteria checklist */
const feIon = synthesisInfo({ z: 26, n: 30, e: 25 });
check('Fe⁺ ion: electron criterion becomes warn with ionisation energy hint', feIon.criteria.some((c) => c.label === 'Electrons' && c.state === 'warn' && /ion charge \+1/.test(c.value) && /76\d/.test(c.hint)), feIon.criteria.find((c) => c.label === 'Electrons')?.hint);
const feAn = synthesisInfo({ z: 26, n: 30, e: 28 });
check('Fe²⁻ anion: electron criterion explains electron affinity', feAn.criteria.some((c) => c.label === 'Electrons' && /ion charge −2/.test(c.value) && /electron affinity/i.test(c.hint)));
const fe58 = synthesisInfo({ z: 26, n: 32, e: 26 });
const feNeutron = fe58.criteria.find((c) => c.label.startsWith('Neutrons'));
check('Fe-58 (N=32) vs standard Fe-56: neutron criterion flags +2 and notes stability', feNeutron && /standard product 56Fe has N = 30/.test(feNeutron.value) && feNeutron.state === 'info');
const tc98 = synthesisInfo({ z: 43, n: 55, e: 43 });
check('Tc-98 (N=55) lifetime criterion reports decay mode + half-life', tc98.criteria.some((c) => c.label === 'Lifetime' && /t½/.test(c.value) && /β/.test(c.value)));

/* 6. physics helpers */
const beFe = bindingEnergy(26, 30);
check('Binding energy of Fe-56 ≈ 8.7–8.9 MeV/nucleon', beFe.per > 8.6 && beFe.per < 8.95, beFe.per.toFixed(3));
const beU = bindingEnergy(92, 146);
check('Binding energy of U-238 ≈ 7.4–7.7 MeV/nucleon', beU.per > 7.3 && beU.per < 7.8, beU.per.toFixed(3));
const bar = coulombBarrier(20, 48, 98, 249);
check('Coulomb barrier ⁴⁸Ca + ²⁴⁹Cf: Ecm ≈ 190–210 MeV, beam ≈ 4.5–5.5 MeV/u', bar.Ecm > 180 && bar.Ecm < 215 && bar.perNucleon > 4.2 && bar.perNucleon < 5.6, `${bar.Ecm.toFixed(1)} MeV CM, ${bar.Elab.toFixed(1)} MeV lab, ${bar.perNucleon.toFixed(2)} MeV/u`);
check('Coulomb barrier scales with Z1·Z2', coulombBarrier(26, 58, 82, 208).Ecm > coulombBarrier(20, 48, 82, 208).Ecm);

/* 7. integration with describeAtom */
const d = describeAtom({ z: 26, n: 30, e: 26 });
const note = d.notes.find((n) => n.title === 'How to make it');
check('describeAtom includes the "How to make it" note and synthesis object', note && /Blast furnace/.test(note.text) && d.synthesis && d.synthesis.kind === 'natural');
const dz = describeAtom({ z: 0, n: 4, e: 0 });
check('neutron cluster (Z=0) has no synthesis plan', dz.synthesis === null && !dz.notes.some((n) => n.title === 'How to make it'));

/* 8. summary helper */
const sum = synthesisSummary(119, 177, 119);
check('synthesisSummary gives kind, difficulty, route and reaction', /Predicted/.test(sum) && /difficulty 5\/5/.test(sum) && /reaction:/.test(sum), sum.slice(0, 90));

const fails = results.filter((r) => !r.cond);
console.log(`\nSUMMARY: ${results.length - fails.length}/${results.length} passed`);
if (fails.length) console.log(fails.map((f) => `FAIL  ${f.name}${f.extra ? ' — ' + f.extra : ''}`).join('\n'));
process.exit(fails.length ? 1 : 0);
