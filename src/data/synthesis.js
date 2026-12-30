/**
 * How to make an element — synthesis routes, criteria and factors.
 *
 * For any (Z, N) this module answers:
 *   • where the element comes from (cosmic origin / natural decay / reactor / accelerator)
 *   • how it is actually produced in industry or the lab (feed, route, reaction, conditions, facility, quantity)
 *   • which criteria must be met to make THIS atom (protons, neutrons, electrons, lifetime, N/Z balance, energy, target, facility)
 *   • which physical factors govern feasibility (binding energy, Coulomb barrier, magic numbers, isotopic balance)
 *
 * Data is curated from standard nuclear/industrial chemistry references; liquid-drop energies and
 * Coulomb barriers are computed live so they work for isotopes and elements that have never been made.
 */
import { elementInfo, stability, neutronGapToStable } from './atomic.js';

export const SYSTEMATIC_PREDICTED = 'Predicted — never synthesised';

/* ------------------------------------------------------------------ */
/* Kinds & difficulty                                                  */
/* ------------------------------------------------------------------ */

export const MAKE_KINDS = {
  natural: { icon: '⛏', label: 'From nature / industry', cls: 'natural' },
  decay: { icon: '☢', label: 'Natural decay chain', cls: 'decay' },
  reactor: { icon: '⚛', label: 'Nuclear reactor', cls: 'reactor' },
  accelerator: { icon: '⚡', label: 'Particle accelerator', cls: 'accelerator' },
  predicted: { icon: '🧪', label: SYSTEMATIC_PREDICTED, cls: 'predicted' },
};

export const DIFFICULTY = [
  '',
  'Easy — found in nature or routine industry',
  'Standard industrial process',
  'Demanding industry / hazardous chemistry',
  'Specialist lab, extreme conditions',
  'Extreme — few atoms ever made',
];

const MAGIC = [2, 8, 20, 28, 50, 82, 126, 184];
const isMagic = (v) => MAGIC.includes(v);
const nearestMagic = (v) => {
  let best = null;
  for (const m of MAGIC) if (best == null || Math.abs(m - v) < Math.abs(best - v)) best = m;
  return best;
};

/* ------------------------------------------------------------------ */
/* Curated production data (Z = 1…118)                                 */
/*  k = kind, d = difficulty 1–5, a = standard product mass number,    */
/*  o = cosmic/natural origin, f = feed/target, r = route,             */
/*  c = conditions, e = reaction, fac = facility, qty = typical scale, */
/*  pair = [beamZ, beamA, targetZ, targetA] for accelerator routes     */
/* ------------------------------------------------------------------ */

const mk = (k, d, a, o, f, r, c, e, fac, qty, pair = null, note = '') => ({ k, d, a, o, f, r, c, e, fac, qty, pair, note });

const MAKE = {
  1: mk('natural', 1, 1, 'Big Bang nucleosynthesis (first ~3 minutes); ~73% of baryonic mass; stars burn H into He.', 'Natural gas + steam; water', 'Steam methane reforming (SMR) or water electrolysis', 'SMR: 700–1000 °C, 20–30 bar, Ni catalyst; electrolysis: 1.8–2.0 V in KOH or PEM cells', 'CH₄ + H₂O → CO + 3H₂', 'Refineries & electrolysers worldwide', '≈ 95 Mt/yr', null, 'Deuterium: Girdler-sulfide extraction from water (0.015% natural); tritium: ⁶Li(n,α)³H in reactors.'),
  2: mk('natural', 2, 4, 'Big Bang (~24% by mass) + α-decay of U/Th in Earth\'s crust.', 'Natural gas (0.5–7% He)', 'Cryogenic fractional distillation of natural gas', 'Cool to −269 °C; repeated distillation columns', '', 'Gas plants (US, Qatar, Russia)', '≈ 160 Mm³/yr', null, 'Helium-3 comes from tritium β⁻ decay in nuclear stockpiles.'),
  3: mk('natural', 2, 7, 'Big Bang (trace ⁷Li) + cosmic-ray spallation + AGB stars.', 'Spodumene or brine (Salar de Atacama)', 'Brine evaporation → Li₂CO₃ → HCl → LiCl–KCl electrolysis', 'Molten-salt electrolysis at 400–450 °C, 8–12 V', 'LiCl → Li + ½Cl₂ (molten salt)', 'Brine ponds & conversion plants', '≈ 130 kt/yr'),
  4: mk('natural', 4, 9, 'Cosmic-ray spallation of heavy nuclei (like B); not made in ordinary stars.', 'Beryl (Be₃Al₂Si₆O₁₈)', 'Beryl → Be(OH)₂ → BeF₂ → Mg reduction', 'BeF₂ + Mg at ~1300 °C under Ar; toxic dust controls', 'BeF₂ + Mg → Be + MgF₂', 'Specialty plants (US, China, Kazakhstan)', '≈ 200 t/yr'),
  5: mk('natural', 3, 11, 'Cosmic-ray & neutrino spallation (supernovae); stars destroy it.', 'Borax (Na₂B₄O₇·10H₂O) / kernite', 'Ore → boric acid → B₂O₃ → Mg or H₂ reduction', 'Mg reduction ~800 °C or H₂ reduction ~1500 °C', 'B₂O₃ + 3Mg → 2B + 3MgO', 'Borate mines (Turkey, US)', '≈ 1.2 Mt/yr (mineral)'),
  6: mk('natural', 1, 12, 'Triple-alpha (3 ⁴He → ¹²C) in red-giant stars; AGB winds.', 'Coal, graphite, CO₂', 'Mining graphite/coal; synthetic diamond by HPHT or CVD', 'Diamond: graphite + Fe/Ni at 5–6 GPa, 1400–1600 °C; CVD: CH₄/H₂ plasma ~1000 °C', '', 'Mines worldwide', '≈ 100 Mt/yr'),
  7: mk('natural', 1, 14, 'CNO cycle in stars; ¹⁴N(n,p)¹⁴C in cosmic-ray interactions.', 'Air (78% N₂)', 'Fractional distillation of liquid air; Haber–Bosch for fixed nitrogen (NH₃)', 'Liquid-air distillation at −196 °C; Haber–Bosch 400–500 °C, 150–300 bar, Fe catalyst', 'N₂ + 3H₂ ⇌ 2NH₃', 'Air-separation & ammonia plants', '≈ 150 Mt/yr (as NH₃)'),
  8: mk('natural', 1, 16, 'Helium burning in massive stars (¹⁶O); most abundant crust element (~46%).', 'Air (21% O₂), water', 'Fractional distillation of liquid air or water electrolysis', 'Distillation at −183 °C; electrolysis 1.23 V theoretical', '2H₂O → 2H₂ + O₂', 'Cryogenic air plants', '≈ 100 Mt/yr'),
  9: mk('natural', 3, 19, 'AGB/neutrino-process nucleosynthesis (¹⁹F).', 'Fluorite CaF₂ + H₂SO₄ → HF', 'Electrolysis of anhydrous HF + KF (Moissan cell)', 'KF·2HF melt ~100 °C, Ni/Cu cell; extremely corrosive & toxic', '2HF → H₂ + F₂', 'Fluorspar processors (China, Mexico)', '≈ 400 kt/yr'),
  10: mk('natural', 2, 20, 'Carbon burning in massive stars (¹⁶O + α → ²⁰Ne).', 'Air (18 ppm Ne)', 'Fractional distillation of liquid air', '−246 °C', '', 'Air-separation units', '≈ 600 t/yr'),
  11: mk('natural', 2, 23, 'Carbon burning in massive stars; supernova ejecta.', 'Halite NaCl / seawater', 'Molten-salt electrolysis of NaCl–CaCl₂ (Downs cell)', '600 °C, 6–7 V', '2NaCl → 2Na + Cl₂', 'Chlor-alkali & sodium plants', '≈ 100 kt/yr'),
  12: mk('natural', 2, 24, 'Neon burning (²⁰Ne + α → ²⁴Mg) in massive stars.', 'Dolomite, magnesite, seawater', 'Electrolysis of MgCl₂ (Dow) or silicothermic Pidgeon process', 'MgCl₂ melt at 700 °C; Pidgeon: 1200 °C vacuum, ferrosilicon', 'MgCl₂ → Mg + Cl₂', 'Chinese dolomite plants (~85%)', '≈ 1 Mt/yr'),
  13: mk('natural', 3, 27, 'Oxygen burning in massive stars → supernova.', 'Bauxite → Al₂O₃ (Bayer process)', 'Hall–Héroult electrolysis of Al₂O₃ in molten cryolite', '950 °C, cryolite Na₃AlF₆, carbon anodes, ~14 kWh/kg', '2Al₂O₃ → 4Al + 3O₂', 'Smelters (China ~60%)', '≈ 70 Mt/yr'),
  14: mk('natural', 3, 28, 'Silicon burning in massive stars; supernova ejecta.', 'Quartz sand SiO₂', 'Carbothermal reduction → metallurgical Si → Siemens/zone refining → 99.9999999% poly-Si', 'Arc furnace 1900 °C; Siemens: SiHCl₃ + H₂ at 1100 °C', 'SiO₂ + 2C → Si + 2CO', 'Arc furnaces; polysilicon plants (China ~80%)', '≈ 9 Mt/yr'),
  15: mk('natural', 2, 31, 'Neon/oxygen burning; explosive Si burning (³¹P).', 'Phosphate rock (fluorapatite)', 'Phosphate rock → white P in electric arc furnace → red P at 250–300 °C', '1400–1500 °C with SiO₂ + C', '2Ca₃(PO₄)₂ + 6SiO₂ + 10C → 4P + 6CaSiO₃ + 10CO', 'Phosphate processors (China, US, Morocco)', '≈ 1 Mt/yr (P₄)'),
  16: mk('natural', 1, 32, 'Oxygen burning in massive stars; supernova.', 'H₂S in natural gas / crude oil; native & volcanic deposits', 'Claus process from sour gas (or Frasch mining)', '2H₂S + SO₂ → 3S + 2H₂O at 300 °C on Al₂O₃', '2H₂S + SO₂ → 3S + 2H₂O', 'Refineries & gas plants', '≈ 80 Mt/yr'),
  17: mk('natural', 2, 35, 'Oxygen burning in massive stars.', 'NaCl brine / seawater', 'Chlor-alkali membrane electrolysis', '85–90 °C, 3–4 V, brine; membrane cell', '2NaCl + 2H₂O → Cl₂ + H₂ + 2NaOH', 'Chlor-alkali plants', '≈ 80 Mt/yr'),
  18: mk('natural', 2, 40, '⁴⁰K electron capture in Earth\'s crust; 0.93% of air.', 'Air', 'Fractional distillation of liquid air', '−186 °C', '', 'Air-separation units', '≈ 1 Mt/yr'),
  19: mk('natural', 2, 39, 'Explosive carbon/oxygen burning in supernovae.', 'Sylvite KCl, carnallite (potash)', 'KCl + Na reduction at 850 °C (or electrolysis)', '850 °C with Na vapour; very reactive — stored under oil', 'KCl + Na → K + NaCl', 'Potash processors', '≈ 100 t/yr (metal)'),
  20: mk('natural', 3, 40, 'Silicon burning → α-capture chain; supernovae.', 'Limestone CaCO₃, gypsum', 'Electrolysis of molten CaCl₂ (or aluminothermic reduction)', '800 °C, molten CaCl₂, 20–30 V', 'CaCl₂ → Ca + Cl₂', 'Electrolytic plants', '≈ 10 kt/yr'),
  21: mk('natural', 4, 45, 'Explosive Si/O burning in supernovae.', 'Thortveitite, laterite/U by-products', 'ScF₃ + Ca reduction → vacuum distillation', 'ScF₃ + 3Ca at 1600 °C under Ar; distill at 1550 °C', '2ScF₃ + 3Ca → 2Sc + 3CaF₂', 'Specialty metal plants (China)', '≈ 30 t/yr'),
  22: mk('natural', 4, 48, 'Explosive silicon burning in supernovae.', 'Rutile/ilmenite → TiO₂; Mg', 'Kroll process: chlorinate to TiCl₄ → Mg reduction → Ti sponge → arc melting', 'TiCl₄ + 2Mg → Ti + 2MgCl₂ at 850 °C under Ar', 'TiCl₄ + 2Mg → Ti + 2MgCl₂', 'Kroll plants (China, Japan, Russia, US)', '≈ 300 kt/yr'),
  23: mk('natural', 4, 51, 'Si/O burning in supernovae.', 'Vanadiferous magnetite slag, oil residues', 'Roast → V₂O₅ → aluminothermic reduction (or VCl₄ + Mg)', 'Al thermite ~2000 °C; vacuum', '3V₂O₅ + 10Al → 6V + 5Al₂O₃', 'Steel-alloy plants (China, Russia, South Africa)', '≈ 100 kt/yr'),
  24: mk('natural', 3, 52, 'Supernova Si/O burning.', 'Chromite FeCr₂O₄', 'Roast → Na₂CrO₄ → Cr₂O₃ → aluminothermic reduction (or CrCl₃ electrolysis)', 'Thermite ~2000 °C', 'Cr₂O₃ + 2Al → 2Cr + Al₂O₃', 'Chromite smelters (South Africa, Kazakhstan)', '≈ 40 kt/yr (metal)'),
  25: mk('natural', 3, 55, 'Explosive Si/O burning; supernovae.', 'Pyrolusite MnO₂', 'Aluminothermic reduction or electrolysis of MnSO₄', 'Thermite ~2000 °C; or electrolysis 4 V', '3MnO₂ + 4Al → 3Mn + 2Al₂O₃', 'Smelters (South Africa, China, Australia)', '> 90% goes into steel as ferromanganese'),
  26: mk('natural', 2, 56, 'Fusion peak: most tightly bound nuclei; end of stellar fusion; supernova ejecta.', 'Haematite Fe₂O₃, magnetite, coke, limestone', 'Blast furnace → pig iron → basic oxygen converter → steel', '1500 °C with CO from coke; ~1.9 Gt steel/yr', 'Fe₂O₃ + 3CO → 2Fe + 3CO₂', 'Integrated steel mills (China ~55%)', '≈ 1.3 Gt/yr'),
  27: mk('natural', 3, 59, 'Explosive Si burning; s- & r-process.', 'Copper-cobalt ores (DR Congo), Ni laterites, arsenides', 'Flotation → smelt/matte → leach → Co(OH)₂ → Co₃O₄ → H₂ reduction or electrowinning', 'H₂ reduction 500–700 °C or electrowinning; solvent extraction', 'Co₃O₄ + 4H₂ → 3Co + 4H₂O', 'DR Congo (~70%)', '≈ 200 kt/yr'),
  28: mk('natural', 3, 58, 'Si burning in supernovae; ⁵⁶Ni decay powers supernova light curves.', 'Pentlandite (Fe,Ni)₉S₈, laterites', 'Flotation → smelting → matte → Mond carbonyl or electrolysis', 'Mond: Ni + 4CO → Ni(CO)₄ at 50–60 °C, decompose at 200 °C; electrolysis 99.99%', 'Ni(CO)₄ → Ni + 4CO', 'Indonesia, Philippines, Russia', '≈ 3.5 Mt/yr'),
  29: mk('natural', 2, 63, 'Explosive O/Si burning in supernovae.', 'Chalcopyrite CuFeS₂, malachite', 'Flotation → smelting → blister copper → electrorefining', 'Flash smelting 1200–1300 °C; electrorefining in CuSO₄/H₂SO₄ ~0.3 V', 'Cu₂S + O₂ → 2Cu + SO₂', 'Chile, Peru, DR Congo', '≈ 22 Mt/yr'),
  30: mk('natural', 2, 64, 'Si burning + s-process.', 'Sphalerite ZnS', 'Roast → leach → electrowinning (RLE) or Imperial Smelting', 'Roast 900 °C; electrowinning 3.3–3.5 V in ZnSO₄/H₂SO₄', '2ZnS + 3O₂ → 2ZnO + 2SO₂', 'China ~35%', '≈ 13 Mt/yr'),
  31: mk('natural', 4, 69, 'Weak s-process.', 'Bayer process aluminate liquor', 'Precipitate NaGaO₂ from Bayer liquor → electrolysis or GaCl₃ reduction', 'Electrolysis in NaOH at 50–60 °C; zone refining 99.9999%', '', 'China ~90%', '≈ 300 t/yr', null, 'Liquid near room temperature (29.8 °C); used in GaN LEDs & chips.'),
  32: mk('natural', 4, 74, 's- and r-process.', 'Zinc-refinery flue dust, coal fly ash', 'Distil GeCl₄ → hydrolyse to GeO₂ → H₂ reduction → zone refining', 'GeO₂ + 2H₂ → Ge + 2H₂O at 650 °C; zone refining to 13N purity', 'GeO₂ + 2H₂ → Ge + 2H₂O', 'China ~60%', '≈ 130 t/yr'),
  33: mk('natural', 3, 75, 'r/s-process.', 'Arsenopyrite FeAsS, copper ores', 'Roast → As₂O₃ → carbon reduction or direct sublimation', '700 °C roasting; sealed handling (toxic)', 'As₂O₃ + 3C → 2As + 3CO', 'By-product smelters (China)', '≈ 50 kt/yr', null, 'Highly toxic; ⁷⁵As is the only stable isotope.'),
  34: mk('natural', 4, 80, 'r/s-process.', 'Copper anode slimes', 'Roast slimes → SeO₂ → SO₂ reduction → distillation', 'SeO₂ + 2SO₂ + 2H₂O → Se + 2H₂SO₄; vacuum distillation 300 °C', 'SeO₂ + 2SO₂ + 2H₂O → Se + 2H₂SO₄', 'Copper refineries', '≈ 3 kt/yr'),
  35: mk('natural', 2, 79, 'r-process.', 'Salt-lake brine / Dead Sea (Br ~5,000 ppm)', 'Cl₂ oxidation + air blow-out; absorption in Na₂CO₃', 'pH ~3.5 brine', '2Br⁻ + Cl₂ → Br₂ + 2Cl⁻', 'Dead Sea (Israel/Jordan), China, US', '≈ 600 kt/yr'),
  36: mk('natural', 3, 84, 'r-process + fission; 1 ppm in air.', 'Air', 'Fractional distillation of liquid air', '−153 °C', '', 'Air-separation units', '≈ 50 t/yr'),
  37: mk('natural', 4, 85, 's/r-process.', 'Lepidolite, pollucite (Cs) ores', 'RbCl + Ca reduction under vacuum', '700 °C vacuum', '2RbCl + Ca → 2Rb + CaCl₂', 'Specialty chemical plants', '≈ 10 t/yr'),
  38: mk('natural', 3, 88, 'r-process; ⁹⁰Sr from fallout.', 'Celestite SrSO₄', 'SrSO₄ → SrCO₃ → SrO → aluminothermic reduction under vacuum; or SrCl₂ electrolysis', '1100 °C vacuum', '3SrO + 2Al → 3Sr + Al₂O₃', 'Celestite processors (China, Spain, Mexico)', '≈ 100 kt/yr (compounds)'),
  39: mk('natural', 4, 89, 's/r-process.', 'Monazite, xenotime', 'YF₃ + Ca reduction (or YCl₃ electrolysis)', '1500 °C Ar; vacuum distillation', '2YF₃ + 3Ca → 2Y + 3CaF₂', 'Rare-earth plants (China)', '≈ 10 kt/yr'),
  40: mk('natural', 4, 90, 's/r-process.', 'Zircon ZrSiO₄', 'Zircon → ZrCl₄ → Kroll (Mg) reduction; Hf removal by solvent extraction for nuclear grade', 'ZrCl₄ + 2Mg → Zr + 2MgCl₂ at 850 °C under Ar; Hf < 100 ppm', 'ZrCl₄ + 2Mg → Zr + 2MgCl₂', 'Nuclear-grade Zr plants (China, Russia, US)', '≈ 150 kt/yr'),
  41: mk('natural', 4, 93, 'r-process.', 'Columbite–tantalite (coltan), pyrochlore', 'Nb₂O₅ → aluminothermic reduction or NbCl₅ + Mg; electron-beam melting', '1500 °C vacuum; e-beam melting', '3Nb₂O₅ + 10Al → 6Nb + 5Al₂O₃', 'Brazil ~90%', '≈ 70 kt/yr'),
  42: mk('natural', 3, 98, 'r/s-process; ⁹⁹Mo is the ⁹⁹ᵐTc parent.', 'Molybdenite MoS₂', 'Roast → MoO₃ → H₂ reduction', 'MoO₃ + 3H₂ → Mo + 3H₂O at 1000–1100 °C', 'MoO₃ + 3H₂ → Mo + 3H₂O', 'China, US, Chile', '≈ 300 kt/yr'),
  43: mk('reactor', 5, 99, 'No primordial Tc; trace natural only from uranium spontaneous fission.', '²³⁵U fission products / ⁹⁸Mo(n,γ)⁹⁹Mo targets', 'Reactor fission or ⁹⁸Mo capture → ⁹⁹Mo → ⁹⁹ᵐTc generator (t½ 66 h); ⁹⁹Tc recovered from spent fuel', 'High-flux reactor; ion-exchange separation', '²³⁵U(n,f)⁹⁹Mo →(β⁻, 66 h) ⁹⁹ᵐTc →(γ, 6 h) ⁹⁹Tc', 'Research reactors (Mo-99); generators', 'tonne-scale in spent fuel; ⁹⁹ᵐTc generators supply tens of millions of scans/yr', null, 'No stable isotope — first artificially made element (Perrier & Segrè, 1937).'),
  44: mk('natural', 5, 102, 'r-process (neutron-star mergers).', 'Platinum-group metal (PGM) anode slimes', 'Oxidative distillation of RuO₄ (bp 40 °C) → H₂ reduction', 'RuO₄ distillation; H₂ reduction 700–900 °C', 'RuO₄ + 4H₂ → Ru + 4H₂O', 'South Africa, Russia', '≈ 30 t/yr'),
  45: mk('natural', 5, 103, 'r-process.', 'PGM anode slimes', 'Solvent extraction / ion exchange → H₂ reduction of Rh salts', 'Multi-stage separation; H₂ reduction 800–900 °C', '', 'South Africa (~80%)', '≈ 25 t/yr'),
  46: mk('natural', 5, 106, 'r-process.', 'PGM slimes, Ni–Cu ores (Norilsk)', 'Dissolve → Pd(NH₃)₂Cl₂ → H₂ reduction', '500–800 °C under H₂', '', 'Russia, South Africa', '≈ 200 t/yr'),
  47: mk('natural', 3, 107, 'r-process.', 'Argentite Ag₂S, galena/copper ores, anode slimes', 'Roasting or cyanidation → Zn cementation → electrorefining in AgNO₃', 'Ag₂S + O₂ → 2Ag + SO₂ (roast ~900 °C); cyanide leach + Zn', 'Ag₂S + O₂ → 2Ag + SO₂', 'Mexico, China, Peru', '≈ 25 kt/yr'),
  48: mk('natural', 3, 114, 'r/s-process.', 'Zinc-smelter flue dust / leach residues', 'CdSO₄ electrolysis or vacuum distillation of Cd metal', 'Electrolysis in CdSO₄/H₂SO₄; distil at 770 °C', '', 'Zinc smelters (China, Korea, Japan)', '≈ 20 kt/yr'),
  49: mk('natural', 4, 115, 'r-process.', 'Zinc leach residues, tin ores', 'Leach → cementation on Zn/Al → electrolysis in In₂(SO₄)₃', 'Electrolysis at room temperature; zone refining 99.9999%', '', 'China, Korea, Japan', '≈ 900 t/yr'),
  50: mk('natural', 3, 120, 'r/s-process.', 'Cassiterite SnO₂', 'Smelt with carbon → fire-refining → electrolytic refining', '1200–1300 °C reverberatory furnace', 'SnO₂ + 2C → Sn + 2CO', 'China, Indonesia, Myanmar', '≈ 300 kt/yr'),
  51: mk('natural', 3, 121, 's/r-process.', 'Stibnite Sb₂S₃', 'Roast → Sb₂O₃ → C reduction, or direct smelting with iron', '1000 °C', 'Sb₂S₃ + 3Fe → 2Sb + 3FeS', 'China ~55%', '≈ 130 kt/yr'),
  52: mk('natural', 4, 130, 'r/s-process.', 'Copper anode slimes', 'Soda leach → Na₂TeO₃ electrolysis or SO₂ reduction → zone refining', '80 °C alkaline electrolysis', 'TeO₂ + 2SO₂ + 2H₂O → Te + 2H₂SO₄', 'Copper refineries (China, Japan)', '≈ 500 t/yr'),
  53: mk('natural', 3, 127, 'r-process.', 'Chilean caliche / brine / seaweed', 'Blow-out with Cl₂ → absorb in SO₂ solution → I₂ crystals', '2I⁻ + Cl₂ → I₂ + 2Cl⁻; sublimation', '2I⁻ + Cl₂ → I₂ + 2Cl⁻', 'Chile, Japan, US', '≈ 35 kt/yr'),
  54: mk('natural', 3, 132, 'r-process + fission.', 'Air (0.087 ppm)', 'Fractional distillation of liquid air', '−108 °C', '', 'Air-separation units', '≈ 500 t/yr'),
  55: mk('natural', 5, 133, 'r/s-process.', 'Pollucite (Bernic Lake, Zimbabwe)', 'Pollucite → CsCl → Ca reduction under vacuum', '700–800 °C vacuum', '2CsCl + Ca → 2Cs + CaCl₂', 'Canada, Namibia, Zimbabwe', '≈ 30 t/yr'),
  56: mk('natural', 3, 138, 'r/s-process.', 'Barite BaSO₄', 'BaSO₄ + 4C → BaS + 4CO → BaCO₃ → BaO + Al reduction under vacuum', '1100–1200 °C', 'BaSO₄ + 4C → BaS + 4CO', 'China, India', '≈ 10 kt/yr'),
  57: mk('natural', 4, 139, 's/r-process.', 'Bastnäsite, monazite (rare-earth ores)', 'LaCl₃ molten-salt electrolysis (LiCl–KCl) or Ca reduction of LaF₃', '450–500 °C electrolysis; or LaF₃ + 3Ca at 1500 °C', '2LaF₃ + 3Ca → 2La + 3CaF₂', 'China (~70%)', '≈ 10 kt/yr'),
  58: mk('natural', 4, 140, 's/r-process; ~50% of rare-earth content.', 'Bastnäsite, monazite', 'CeCl₃ electrolysis in molten NaCl–KCl or Ca reduction of CeF₃', '850 °C electrolysis', '2CeF₃ + 3Ca → 2Ce + 3CaF₂', 'China, US (Mountain Pass)', '≈ 30 kt/yr'),
  59: mk('natural', 4, 141, 's/r-process.', 'Bastnäsite / monazite', 'PrF₃ + Ca reduction or PrCl₃ electrolysis', '1500 °C under Ar', '2PrF₃ + 3Ca → 2Pr + 3CaF₂', 'China', '≈ 7 kt/yr'),
  60: mk('natural', 4, 142, 's/r-process.', 'Bastnäsite, monazite', 'Nd₂O₃ electrolysis in NdF₃–LiF melt (or NdF₃ + Ca)', '1050 °C; Ca route 1500 °C', '2NdF₃ + 3Ca → 2Nd + 3CaF₂', 'China (NdFeB magnets)', '≈ 30 kt/yr'),
  61: mk('reactor', 5, 145, 'No stable isotope; trace natural from U fission (less than 1 g in the crust).', 'Spent nuclear fuel; ¹⁴⁶Nd targets', 'Fission-product extraction from spent fuel; or ¹⁴⁶Nd(n,γ)¹⁴⁷Nd → β⁻ → ¹⁴⁷Pm', 'Reactor irradiation; ion-exchange separation from other lanthanides', '¹⁴⁶Nd(n,γ)¹⁴⁷Nd →(β⁻, 11 d) ¹⁴⁷Pm', 'Research reactors (HFIR, ORNL)', '≈ 1 kg ever made', null, 'No stable isotope; ¹⁴⁵Pm t½ 17.7 y, ¹⁴⁷Pm t½ 2.62 y.'),
  62: mk('natural', 4, 152, 's/r-process.', 'Monazite, bastnäsite', 'Ca reduction of SmF₃, or Sm₂O₃ + La reduction under vacuum', '1500 °C or 1200 °C vacuum', '2SmF₃ + 3Ca → 2Sm + 3CaF₂', 'China', '≈ 1 kt/yr'),
  63: mk('natural', 4, 153, 's/r-process.', 'Bastnäsite, monazite', 'Eu₂O₃ + 2La reduction under vacuum', '1200 °C vacuum; store under oil/Ar', 'Eu₂O₃ + 2La → 2Eu + La₂O₃', 'China', '≈ 300 t/yr'),
  64: mk('natural', 4, 158, 's/r-process.', 'Monazite, bastnäsite', 'GdF₃ + Ca reduction', '1500 °C, Ta crucible', '2GdF₃ + 3Ca → 2Gd + 3CaF₂', 'China', '≈ 2 kt/yr'),
  65: mk('natural', 4, 159, 'r-process.', 'Monazite, xenotime', 'TbF₃ + Ca reduction → vacuum distillation', '1500 °C under Ar', '2TbF₃ + 3Ca → 2Tb + 3CaF₂', 'China', '≈ 300 t/yr'),
  66: mk('natural', 4, 164, 'r/s-process.', 'Xenotime, monazite', 'DyF₃ + Ca reduction or DyCl₃ + Li', '1500 °C', '2DyF₃ + 3Ca → 2Dy + 3CaF₂', 'China', '≈ 1.5 kt/yr'),
  67: mk('natural', 4, 165, 'r-process.', 'Monazite, xenotime', 'HoF₃ + Ca reduction', '1500 °C', '2HoF₃ + 3Ca → 2Ho + 3CaF₂', 'China', '≈ 20 t/yr'),
  68: mk('natural', 4, 166, 'r-process.', 'Monazite, xenotime', 'ErF₃ + Ca reduction or Er₂O₃ electrolysis in fluoride melt', '1500 °C', '2ErF₃ + 3Ca → 2Er + 3CaF₂', 'China', '≈ 500 t/yr'),
  69: mk('natural', 4, 169, 'r-process.', 'Monazite (trace), xenotime', 'TmF₃ + Ca reduction', '1500 °C', '2TmF₃ + 3Ca → 2Tm + 3CaF₂', 'China', '≈ 50 t/yr'),
  70: mk('natural', 4, 174, 'r-process.', 'Monazite, xenotime', 'Yb₂O₃ + La reduction under vacuum (or YbF₃ + Ca)', '1300 °C vacuum', 'Yb₂O₃ + 2La → 2Yb + La₂O₃', 'China', '≈ 100 t/yr'),
  71: mk('natural', 5, 175, 'r-process.', 'Monazite, xenotime (trace)', 'LuF₃ + Ca reduction or LuCl₃ electrolysis', '1700 °C under Ar; vacuum distillation', '2LuF₃ + 3Ca → 2Lu + 3CaF₂', 'China', '≈ 100 t/yr'),
  72: mk('natural', 5, 180, 'r/s-process.', 'Zircon ZrSiO₄ (Hf 1–3% of Zr)', 'ZrCl₄ → Hf-free solvent extraction → HfCl₄ → Kroll Mg reduction → e-beam melting', '850 °C Ar; e-beam melting', 'HfCl₄ + 2Mg → Hf + 2MgCl₂', 'Hf plants (France, US, China)', '≈ 70 t/yr'),
  73: mk('natural', 4, 181, 'r-process.', 'Columbite–tantalite (coltan)', 'K₂TaF₇ + Na reduction → electron-beam melting', '800–900 °C; e-beam melting > 3000 °C', 'K₂TaF₇ + 5Na → Ta + 5NaF + 2KF', 'DR Congo, Rwanda, Brazil', '≈ 2 kt/yr'),
  74: mk('natural', 4, 184, 'r/s-process.', 'Wolframite, scheelite', 'Roast/leach → APT → WO₃ → H₂ reduction → powder metallurgy/arc melting', 'WO₃ + 3H₂ → W + 3H₂O at 700–900 °C; melts at 3422 °C', 'WO₃ + 3H₂ → W + 3H₂O', 'China ~80%', '≈ 80 kt/yr'),
  75: mk('natural', 5, 187, 'r-process; one of the rarest elements (~0.7 ppb crust).', 'Molybdenite roasting flue dust (Re 1–50 ppm)', 'Leach → NH₄ReO₄ → H₂ reduction → electron-beam melting', '500–900 °C H₂; e-beam melting at 3186 °C', 'NH₄ReO₄ + 2H₂ → Re + 2H₂O + 2NH₃', 'Chile, US, Kazakhstan', '≈ 60 t/yr'),
  76: mk('natural', 5, 192, 'r-process.', 'PGM anode slimes, osmiridium', 'Oxidative distillation of OsO₄ → absorption in NaOH → H₂ reduction', 'Distil OsO₄ at ~130 °C (very toxic); reduce 700–800 °C', 'OsO₄ + 4H₂ → Os + 4H₂O', 'South Africa, Russia', '≈ 1 t/yr'),
  77: mk('natural', 5, 193, 'r-process; enriched in the K–Pg boundary clay.', 'PGM anode slimes', '(NH₄)₂IrCl₆ precipitation → H₂ reduction', '800–900 °C H₂', '', 'South Africa (~80%)', '≈ 7 t/yr'),
  78: mk('natural', 5, 195, 'r-process (neutron-star mergers).', 'Sperrylite PtAs₂, Ni–Cu PGM ores', 'Dissolution → (NH₄)₂PtCl₆ → thermal decomposition / hydrazine reduction', '800 °C decomposition', '(NH₄)₂PtCl₆ → Pt + 2NH₄Cl + 2Cl₂', 'South Africa ~70%, Russia', '≈ 200 t/yr'),
  79: mk('natural', 3, 197, 'r-process in neutron-star mergers & rare supernovae.', 'Native gold, tellurides, Cu anode slimes', 'Cyanide leach + carbon adsorption → electrowinning → Wohlwill electrorefining', '4Au + 8CN⁻ + O₂ + 2H₂O → 4Au(CN)₂⁻ + 4OH⁻; refining 99.99%', '4Au + 8CN⁻ + O₂ + 2H₂O → 4Au(CN)₂⁻ + 4OH⁻', 'Mines (China, Russia, Australia, South Africa)', '≈ 3,600 t/yr', null, 'Transmutation is possible in principle (¹⁹⁸Pt + n → ¹⁹⁹Pt → β⁻ → ¹⁹⁹Au) but yields are vanishingly small compared with mining.'),
  80: mk('natural', 3, 202, 'r/s-process.', 'Cinnabar HgS', 'Roast cinnabar and condense Hg vapour', 'HgS + O₂ → Hg + SO₂ at 600–700 °C; Hg boils at 357 °C', 'HgS + O₂ → Hg + SO₂', 'China, Mexico, Tajikistan', '≈ 2 kt/yr'),
  81: mk('natural', 4, 205, 'r/s-process.', 'Pb/Zn smelter flue dust, pyrite burn', 'Leach → cementation with Zn or electrolysis of Tl₂SO₄', 'Electrolysis; extremely toxic', '', 'Smelters (China)', '≈ 30 t/yr'),
  82: mk('natural', 3, 208, 'r/s-process; end product of the ²³⁸U, ²³⁵U & ²³²Th decay chains.', 'Galena PbS', 'Roast → blast furnace reduction with C → refining (Parkes process)', '900 °C roast; 1200 °C reduction', '2PbS + 3O₂ → 2PbO + 2SO₂ · PbO + C → Pb + CO', 'China, Australia, Peru', '≈ 12 Mt/yr'),
  83: mk('natural', 4, 209, 'r/s-process; ²⁰⁹Bi t½ 2.01×10¹⁹ y (α).', 'Bismuthinite, Pb/Cu smelter by-products', 'Roast → Bi₂O₃ + C reduction; Betterton–Kroll refining (Mg/Ca + KOH)', '~800 °C; Betterton–Kroll 400–500 °C', '', 'China ~80%', '≈ 20 kt/yr'),
  84: mk('decay', 5, 209, 'Natural decay chain of ²³⁸U (tiny trace in uranium ores).', '²⁰⁹Bi target in a high-flux reactor', '²⁰⁹Bi(n,γ)²¹⁰Bi → β⁻ → ²¹⁰Po; separated by ion exchange / electrodeposition', 'High flux (≈10¹⁵ n/cm²·s); microgram–gram scale', '²⁰⁹Bi(n,γ)²¹⁰Bi →(β⁻, 5.0 d) ²¹⁰Po', 'HFIR (Oak Ridge); historically USSR reactors', '≈ 50 g/yr (²¹⁰Po)', null, '²¹⁰Po t½ 138.4 d; antistatic brushes & heat sources (Luna/Mars rovers); radiotoxic.'),
  85: mk('accelerator', 5, 211, 'Natural decay chain of ²³⁵U (trace ²¹⁸At/²¹⁷At).', '²⁰⁹Bi target + α beam', '²⁰⁹Bi(α,2n)²¹¹At → dry distillation at 650 °C', 'Cyclotron α beam 28–30 MeV; dry distillation', '²⁰⁹Bi(α,2n)²¹¹At', 'Cyclotrons (Texas A&M, JRC Karlsruhe, Dubna)', 'millicurie-scale batches (²¹¹At)', [2, 4, 83, 209], 'No stable isotope; ²¹¹At t½ 7.2 h — targeted alpha therapy research.'),
  86: mk('decay', 5, 222, 'Decay chain of ²³⁸U (²²²Rn) and ²³²Th (²²⁰Rn).', '²²⁶Ra source (from uranium ore residues)', 'Flush ²²⁶Ra solution with He/air → cold trap; or ²¹¹Rn from ²¹¹At', '²²⁶Ra (t½ 1600 y) → α → ²²²Rn; radon freezes at −71 °C', '²²⁶Ra →(α) ²²²Rn', 'Radon generators', 'microcurie–millicurie scale', null, '²²²Rn t½ 3.82 d; the only gaseous decay-chain element.'),
  87: mk('accelerator', 5, 223, 'Decay product in the ²³⁵U chain (²²⁷Ac → α → ²²³Fr, trace).', '²²⁷Ac source, or spallation/fusion at an ISOL facility', 'Collect ²²³Fr from ²²⁷Ac (t½ 21.8 y) or produce at ISOL facilities; laser trapping', 'Single atoms; no weighable sample', '²²⁷Ac →(α, 1.4%) ²²³Fr', 'TRIUMF (laser trapping), ISOLDE', 'atoms only', null, 'Most unstable of the first 101 elements; ²²³Fr t½ 22 min.'),
  88: mk('decay', 5, 226, 'Decay chains of ²³⁸U (²²⁶Ra), ²³⁵U (²²³Ra) and ²³²Th (²²⁸Ra).', 'Uranium ore (pitchblende): ~1 g ²²⁶Ra per 3 t U', 'Ore residues → barium-salt coprecipitation → repeated fractional crystallisation (Curie process)', 'Fractional crystallisation of Ra/Ba chlorides', '', 'Historical (France, Czechia, Canada)', '≈ 1 kg ²²⁶Ra ever isolated', null, '²²⁶Ra t½ 1600 y (α); ²²³Ra t½ 11.4 d (from ²²⁷Ac/²²⁷Th generators).'),
  89: mk('reactor', 5, 227, 'Trace natural in U ores (²³⁵U chain).', '²²⁶Ra target in a high-flux reactor', '²²⁶Ra(n,γ)²²⁷Ra → β⁻ → ²²⁷Ac; ion-exchange separation', 'High-flux reactor; ²²⁷Ac t½ 21.8 y', '²²⁶Ra(n,γ)²²⁷Ra →(β⁻, 42 min) ²²⁷Ac', 'HFIR (Oak Ridge), IPPE (Russia)', 'grams ever made', null, '²²⁵Ac (t½ 10 d) is used in ²²⁵Ac-²¹³Bi targeted alpha therapy.'),
  90: mk('natural', 4, 232, 'r-process (neutron-star mergers); primordial radioactive.', 'Monazite (Th 4–12%), thorite', 'ThO₂ → ThCl₄ → Ca reduction or ThO₂ + Ca; Mg/Na reduction', '1100 °C under Ar', 'ThO₂ + 2Ca → Th + 2CaO', 'Rare-earth/Th processors', '≈ 6 kt/yr (by-product)', null, '²³²Th t½ 14.05 Gyr; fertile → ²³³U; ~6× more abundant than U.'),
  91: mk('reactor', 5, 231, 'Trace natural in U ores (²³⁵U chain: ²³¹Pa → α → ²²⁷Ac).', 'Spent fuel / U ore residues; ²³²Th targets', '²³²Th(n,γ)²³³Th → β⁻ → ²³³Pa; or extract ²³¹Pa from U ores', 'Reactor irradiation or solvent extraction; Pa₂O₅ + Ca reduction', '²³²Th(n,γ)²³³Th →(β⁻, 22 min) ²³³Pa', 'Research labs (UKAEA, ORNL)', '≈ 100 g stockpiled (²³¹Pa)', null, '²³¹Pa t½ 32.76 kyr; ²³³Pa t½ 27 d.'),
  92: mk('natural', 4, 238, 'r-process (neutron-star mergers, >2 Gyr ago); primordial.', 'Uraninite/pitchblende → U₃O₈ → UF₆', 'Milling → conversion to UF₆ → enrichment (²³⁵U 0.72% → 3–5%) → UF₄ → Mg/Ca reduction (Ames)', 'Ames: UF₄ + 2Mg → U + 2MgF₂ at 1300 °C; centrifuges for enrichment', 'UF₄ + 2Mg → U + 2MgF₂', 'Kazakhstan (~40% of supply); enrichment plants', '≈ 60 kt/yr (mined U)', null, '²³⁸U t½ 4.47 Gyr, ²³⁵U 704 Myr; ²³⁵U sustains the fission chain reaction.'),
  93: mk('reactor', 5, 237, 'Trace natural (neutron capture on ²³⁸U).', 'Spent nuclear fuel; ²³⁷Np target for ²³⁸Pu', '²³⁸U(n,γ)²³⁹U → β⁻ → ²³⁹Np; recovered from spent fuel by PUREX', 'Reprocessing: TBP/dodecane extraction', '²³⁸U(n,γ)²³⁹U →(β⁻, 23.5 min) ²³⁹Np', 'Reprocessing plants (La Hague, Mayak)', 'tonnes in spent fuel', null, 'First synthetic transuranium element (1940); ²³⁷Np t½ 2.14 Myr.'),
  94: mk('reactor', 5, 239, 'Trace natural (²³⁸U capture); primordial ²⁴⁴Pu.', '²³⁸U targets in reactors', 'Reactors: ²³⁸U(n,γ)²³⁹U → β⁻ → ²³⁹Np → β⁻ → ²³⁹Pu → PUREX separation → Ca reduction of PuF₄', 'Low-burnup U fuel (weapon-grade ²³⁹Pu > 93%) or high-burnup reactor grade; PUREX', '²³⁸U(n,γ)²³⁹U →(β⁻, 23.5 min) ²³⁹Np →(β⁻, 2.36 d) ²³⁹Pu', 'Reprocessing plants; HFIR (²³⁸Pu from ²³⁷Np)', '≈ 100 t in civilian stockpiles', null, '²³⁹Pu t½ 24.1 kyr; ²³⁸Pu t½ 87.7 y (RTG, 0.57 W/g); critical mass ≈ 10 kg δ-phase.'),
  95: mk('reactor', 5, 243, 'None natural.', 'Spent fuel / ²³⁹Pu targets', '²³⁹Pu + 2n → ²⁴¹Pu → β⁻ → ²⁴¹Am; separated by PUREX / ion exchange', 'High-flux reactor; AmO₂ for smoke detectors', '²⁴¹Pu →(β⁻, 14.3 y) ²⁴¹Am', 'Spent-fuel reprocessing (Oak Ridge, Mayak)', 'tonnes in spent fuel; kg/yr recovered', null, '²⁴¹Am t½ 432.6 y (α, 5.49 MeV); ²⁴³Am t½ 7,370 y.'),
  96: mk('reactor', 5, 247, 'None natural.', '²⁴¹Am / Pu targets in HFIR', '²⁴¹Am(n,γ)²⁴²Am → β⁻ → ²⁴²Cm; further captures → ²⁴⁴Cm, ²⁴⁸Cm', 'High-flux reactor (HFIR) multi-cycle irradiation; chromatographic separation', '²⁴¹Am(n,γ)²⁴²Am →(β⁻, 16 h) ²⁴²Cm', 'HFIR/ATR (Oak Ridge)', 'grams per year', null, '²⁴⁴Cm t½ 18.1 y; ²⁴⁸Cm t½ 3.48×10⁵ y (target for ⁴⁸Ca beams).'),
  97: mk('reactor', 5, 249, 'None natural.', '²⁴⁸Cm targets in HFIR', '²⁴⁸Cm(n,γ)²⁴⁹Cm → β⁻ → ²⁴⁹Bk; ion-exchange separation', 'HFIR high flux; ²⁴⁹Bk t½ 330 d', '²⁴⁸Cm(n,γ)²⁴⁹Cm →(β⁻, 64 min) ²⁴⁹Bk', 'HFIR (Oak Ridge)', '≈ 1 g/yr', null, '²⁴⁹Bk t½ 330 d; target for ²⁹⁴Ts synthesis and ²⁴⁹Cf production.'),
  98: mk('reactor', 5, 252, 'None natural.', '²⁴⁹Bk targets in HFIR', '²⁴⁹Bk(n,γ)²⁵⁰Bk → β⁻ → ²⁵⁰Cf; further (n,γ) → ²⁵¹Cf, ²⁵²Cf; cation-exchange separation', 'HFIR (2.5×10¹⁵ n/cm²·s); chromatographic separation', '²⁴⁹Bk(n,γ)²⁵⁰Bk →(β⁻, 3.2 h) ²⁵⁰Cf(n,γ)²⁵¹Cf(n,γ)²⁵²Cf', 'HFIR (Oak Ridge)', '≈ 0.5 g/yr of ²⁵²Cf', null, '²⁵²Cf t½ 2.645 y — strongest neutron source (2.3×10¹² n/s/µg); ²⁵¹Cf t½ 898 y.'),
  99: mk('reactor', 5, 253, 'None natural.', '²⁵²Cf targets in HFIR', '²⁵²Cf(n,γ)²⁵³Cf → β⁻ → ²⁵³Es; first found in 1952 H-bomb debris (²³⁸U + 15 n)', 'HFIR; ²⁵³Es t½ 20.47 d; milligram scale', '²⁵²Cf(n,γ)²⁵³Cf →(β⁻, 17.8 d) ²⁵³Es', 'HFIR (Oak Ridge)', '≈ milligrams', null, '²⁵³Es t½ 20.47 d; ²⁵⁵Es t½ 39.8 d — target for Md synthesis.'),
  100: mk('reactor', 5, 257, 'None natural; first found in 1952 H-bomb debris (²³⁸U + 17 n).', 'Heavy actinide targets in HFIR', 'Successive neutron captures + β⁻ on actinide targets in HFIR; the "fermium gap" stops the chain at A = 257 because ²⁵⁸Fm fissions in 370 µs', 'HFIR long irradiation; picogram quantities', '²³⁸U + 17 n → ²⁵⁵Fm (β⁻ chain)', 'HFIR (Oak Ridge)', 'picograms', null, '²⁵⁷Fm t½ 100.5 d; heaviest element made by neutron bombardment.'),
  101: mk('accelerator', 5, 256, 'None natural.', '²⁵³Es target + α beam', '²⁵³Es(α,n)²⁵⁶Md in a cyclotron — one atom at a time, recoil-collected', 'Billion-atom Es target; α beam; recoil catcher', '²⁵³Es(α,n)²⁵⁶Md', 'Cyclotrons (LBNL 60-inch; ORNL)', 'atoms', [2, 4, 99, 253], 'First element that cannot be made by neutron bombardment; ²⁵⁸Md t½ 51.5 d.'),
  102: mk('accelerator', 5, 259, 'None natural.', '²⁴⁸Cm target + ¹⁸O beam', '²⁴⁸Cm(¹⁸O,α3n)²⁵⁹No / ²⁴⁸Cm(¹⁸O,4n)²⁶²No; gas-jet / recoil transport', 'Heavy-ion cyclotron; single atoms', '²⁴⁸Cm(¹⁸O,α3n)²⁵⁹No', 'LBNL, JINR Dubna, GSI', 'atoms', [8, 18, 96, 248], 'Longest-lived ²⁵⁹No t½ 58 min.'),
  103: mk('accelerator', 5, 256, 'None natural.', '²⁴⁹Cf target + ¹¹B beam (or ²⁴⁸Cm + ¹⁵N)', '²⁴⁹Cf(¹¹B,4n)²⁵⁶Lr; recoil separator', 'Heavy-ion accelerator; single atoms', '²⁴⁹Cf(¹¹B,4n)²⁵⁶Lr', 'LBNL (1971), JINR, GSI', 'atoms', [5, 11, 98, 249], '²⁵⁶Lr t½ 27 s; ²⁶⁶Lr t½ ≈ 11 h.'),
  104: mk('accelerator', 5, 257, 'None natural.', '²⁴⁹Cf target + ¹²C beam (or ²⁴²Pu + ²²Ne)', 'Hot fusion: ²⁴⁹Cf(¹²C,4n)²⁵⁷Rf (Berkeley 1969); ²⁴²Pu(²²Ne,5n)²⁵⁹Rf (Dubna 1964)', 'Heavy-ion accelerator; in-flight recoil separator; single atoms', '²⁴⁹Cf(¹²C,4n)²⁵⁷Rf', 'LBNL, JINR Dubna, GSI', 'atoms; ²⁶⁷Rf t½ 1.3 h (longest)', [6, 12, 98, 249]),
  105: mk('accelerator', 5, 260, 'None natural.', '²⁴⁹Cf target + ¹⁵N beam (or ²⁴³Am + ²²Ne)', '²⁴⁹Cf(¹⁵N,4n)²⁶⁰Db (Berkeley 1970); ²⁴³Am(²²Ne,5n)²⁶⁰Db', 'Heavy-ion accelerator; recoil separator; atoms', '²⁴⁹Cf(¹⁵N,4n)²⁶⁰Db', 'LBNL, JINR, GSI', 'atoms', [7, 15, 98, 249]),
  106: mk('accelerator', 5, 263, 'None natural.', '²⁴⁹Cf target + ¹⁸O beam (or ²⁰⁸Pb + ⁵⁴Cr)', '²⁴⁹Cf(¹⁸O,4n)²⁶³Sg (Berkeley 1974); cold fusion ²⁰⁸Pb(⁵⁴Cr,n)²⁶¹Sg (GSI)', 'Heavy-ion accelerator; recoil separator', '²⁴⁹Cf(¹⁸O,4n)²⁶³Sg', 'LBNL, GSI, JINR', 'atoms; ²⁶⁹Sg t½ ≈ 14 min', [8, 18, 98, 249]),
  107: mk('accelerator', 5, 261, 'None natural.', '²⁰⁹Bi target + ⁵⁴Cr beam (or ²⁴⁹Bk + ²²Ne)', 'Cold fusion: ²⁰⁹Bi(⁵⁴Cr,2n)²⁶¹Bh (GSI 1981); ²⁴⁹Bk(²²Ne,4n)²⁶²Bh', 'GSI UNILAC; SHIP recoil separator', '²⁰⁹Bi(⁵⁴Cr,2n)²⁶¹Bh', 'GSI Darmstadt', 'atoms; ²⁷⁰Bh t½ 1 min', [24, 54, 83, 209]),
  108: mk('accelerator', 5, 265, 'None natural.', '²⁰⁸Pb target + ⁵⁸Fe beam', 'Cold fusion: ²⁰⁸Pb(⁵⁸Fe,n)²⁶⁵Hs (GSI 1984)', '⁵⁸Fe beam ~5 MeV/u; SHIP', '²⁰⁸Pb(⁵⁸Fe,n)²⁶⁵Hs', 'GSI Darmstadt', 'atoms; ²⁶⁹Hs t½ 16 s', [26, 58, 82, 208]),
  109: mk('accelerator', 5, 266, 'None natural.', '²⁰⁹Bi target + ⁵⁸Fe beam', 'Cold fusion: ²⁰⁹Bi(⁵⁸Fe,n)²⁶⁶Mt (GSI 1982)', '⁵⁸Fe beam; SHIP', '²⁰⁹Bi(⁵⁸Fe,n)²⁶⁶Mt', 'GSI Darmstadt', 'atoms; ²⁷⁸Mt t½ 4 s', [26, 58, 83, 209]),
  110: mk('accelerator', 5, 269, 'None natural.', '²⁰⁸Pb target + ⁶²Ni beam', 'Cold fusion: ²⁰⁸Pb(⁶²Ni,n)²⁶⁹Ds (GSI 1994)', '⁶²Ni beam; SHIP', '²⁰⁸Pb(⁶²Ni,n)²⁶⁹Ds', 'GSI Darmstadt', 'atoms; ²⁸¹Ds t½ 10 s', [28, 62, 82, 208]),
  111: mk('accelerator', 5, 272, 'None natural.', '²⁰⁹Bi target + ⁶⁴Ni beam', 'Cold fusion: ²⁰⁹Bi(⁶⁴Ni,n)²⁷²Rg (GSI 1994)', '⁶⁴Ni beam; SHIP', '²⁰⁹Bi(⁶⁴Ni,n)²⁷²Rg', 'GSI Darmstadt', 'atoms; ²⁸²Rg t½ 1.7 min', [28, 64, 83, 209]),
  112: mk('accelerator', 5, 277, 'None natural.', '²⁰⁸Pb target + ⁷⁰Zn beam', 'Cold fusion: ²⁰⁸Pb(⁷⁰Zn,n)²⁷⁷Cn (GSI 1996)', '⁷⁰Zn beam; SHIP', '²⁰⁸Pb(⁷⁰Zn,n)²⁷⁷Cn', 'GSI Darmstadt', 'atoms; ²⁸⁵Cn t½ 28 s', [30, 70, 82, 208]),
  113: mk('accelerator', 5, 278, 'None natural.', '²⁰⁹Bi target + ⁷⁰Zn beam', 'Cold fusion: ²⁰⁹Bi(⁷⁰Zn,n)²⁷⁸Nh (RIKEN 2004)', 'RIKEN GARIS separator; ⁷⁰Zn beam', '²⁰⁹Bi(⁷⁰Zn,n)²⁷⁸Nh', 'RIKEN (Japan)', 'atoms; ²⁸⁶Nh t½ 10 s', [30, 70, 83, 209]),
  114: mk('accelerator', 5, 289, 'None natural.', '²⁴⁴Pu target + ⁴⁸Ca beam', 'Hot fusion: ²⁴⁴Pu(⁴⁸Ca,3n)²⁸⁹Fl (GSI 1998–99)', '⁴⁸Ca beam ~5 MeV/u; gas-filled separator', '²⁴⁴Pu(⁴⁸Ca,3n)²⁸⁹Fl', 'GSI, JINR Dubna', '≈ 100 atoms made; ²⁸⁹Fl t½ 2 s', [20, 48, 94, 244]),
  115: mk('accelerator', 5, 288, 'None natural.', '²⁴³Am target + ⁴⁸Ca beam', 'Hot fusion: ²⁴³Am(⁴⁸Ca,3n)²⁸⁸Mc (JINR Dubna 2003)', '⁴⁸Ca beam; gas-filled separator (DGFRS)', '²⁴³Am(⁴⁸Ca,3n)²⁸⁸Mc', 'JINR Dubna', '≈ 100 atoms; ²⁹⁰Mc t½ 0.65 s', [20, 48, 95, 243]),
  116: mk('accelerator', 5, 293, 'None natural.', '²⁴⁸Cm target + ⁴⁸Ca beam', 'Hot fusion: ²⁴⁸Cm(⁴⁸Ca,3n)²⁹³Lv (JINR Dubna 2000)', '⁴⁸Ca beam; DGFRS', '²⁴⁸Cm(⁴⁸Ca,3n)²⁹³Lv', 'JINR Dubna', '≈ 10 atoms; ²⁹³Lv t½ 57 ms', [20, 48, 96, 248]),
  117: mk('accelerator', 5, 294, 'None natural.', '²⁴⁹Bk target + ⁴⁸Ca beam', 'Hot fusion: ²⁴⁹Bk(⁴⁸Ca,3n/4n)²⁹⁴Ts/²⁹³Ts (JINR Dubna / ORNL 2010)', '²⁴⁹Bk target (t½ 330 d, ~10 mg); ⁴⁸Ca beam; DGFRS', '²⁴⁹Bk(⁴⁸Ca,3n)²⁹⁴Ts', 'JINR Dubna with ORNL ²⁴⁹Bk', '< 10 atoms; ²⁹⁴Ts t½ 51 ms', [20, 48, 97, 249]),
  118: mk('accelerator', 5, 294, 'None natural.', '²⁴⁹Cf target + ⁴⁸Ca beam', 'Hot fusion: ²⁴⁹Cf(⁴⁸Ca,3n)²⁹⁴Og (JINR Dubna 2002)', '⁴⁸Ca beam; DGFRS; only a handful of atoms observed', '²⁴⁹Cf(⁴⁸Ca,3n)²⁹⁴Og', 'JINR Dubna', '≈ 5 atoms ever; ²⁹⁴Og t½ 0.7 ms', [20, 48, 98, 249], 'Predicted noble gas at STP, but relativistic effects may make it a solid semiconductor.'),
};

/* Predicted superheavy routes (Z = 119…126): proposed beam + target pairs [beamZ, beamA, targetZ, targetA] */
const PREDICTED_PAIRS = {
  119: [22, 50, 97, 249], // ⁵⁰Ti + ²⁴⁹Bk  (also ⁴⁸Ca + ²⁵³Es)
  120: [22, 50, 98, 249], // ⁵⁰Ti + ²⁴⁹Cf  (also ⁵⁴Cr + ²⁴⁸Cm, ⁴⁸Ca + ²⁵⁷Fm)
  121: [24, 54, 97, 249], // ⁵⁴Cr + ²⁴⁹Bk  (also ⁵⁸Fe + ²⁴³Am)
  122: [26, 58, 96, 248], // ⁵⁸Fe + ²⁴⁸Cm  (also ⁵⁴Cr + ²⁴⁹Cf)
  123: [26, 58, 97, 249], // ⁵⁸Fe + ²⁴⁹Bk
  124: [28, 64, 96, 248], // ⁶⁴Ni + ²⁴⁸Cm  (also ⁷⁰Zn + ²⁴⁹Pu)
  125: [28, 64, 97, 249], // ⁶⁴Ni + ²⁴⁹Bk
  126: [28, 64, 98, 249], // ⁶⁴Ni + ²⁴⁹Cf  (also ⁷⁰Zn + ²⁴⁸Cm)
};

function symOf(z) {
  if (z <= 0) return 'n';
  return elementInfo(z).symbol;
}
const sup = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const nu = (n) => [...String(n)].map((d) => sup[d] || d).join('');
const nuclide = (z, a) => `${nu(a)}${symOf(z)}`;

/* ------------------------------------------------------------------ */
/* Physics estimates (work for any Z, N)                               */
/* ------------------------------------------------------------------ */

/** Semi-empirical (liquid-drop) binding energy in MeV. Good to ~1% for known nuclei. */
export function bindingEnergy(z, n) {
  const A = z + n;
  if (A < 2 || z < 1) return { A, B: 0, per: 0 };
  const aV = 15.75, aS = 17.8, aC = 0.711, aA = 23.7, aP = 11.18;
  let pairing = 0;
  if (z % 2 === 0 && n % 2 === 0) pairing = aP / Math.sqrt(A);
  else if (z % 2 === 1 && n % 2 === 1) pairing = -aP / Math.sqrt(A);
  const B = aV * A - aS * Math.pow(A, 2 / 3) - aC * (z * (z - 1)) / Math.cbrt(A) - aA * Math.pow(n - z, 2) / A + pairing;
  return { A, B: Math.max(0, B), per: Math.max(0, B) / A };
}

/** Classical Coulomb barrier (MeV) for a spherical projectile + target, plus lab-frame beam energy. */
export function coulombBarrier(z1, a1, z2, a2) {
  // r0 = 1.4 fm reproduces measured fusion barriers (e.g. ⁴⁸Ca + ²⁰⁸Pb ≈ 174 MeV CM, beam ≈ 4.4 MeV/u)
  const r0 = 1.4;
  const R = r0 * (Math.cbrt(a1) + Math.cbrt(a2));
  const Ecm = (1.44 * z1 * z2) / R;
  const Elab = (Ecm * (a1 + a2)) / a2;
  return { R, Ecm, Elab, perNucleon: Elab / a1 };
}

const OPTIMAL_NZ = (z) => 1 + 0.0155 * Math.pow(Math.max(2, 2.6 * z), 2 / 3) * 0.55;

/* ------------------------------------------------------------------ */
/* Synthesis plan                                                      */
/* ------------------------------------------------------------------ */

function predictedData(z) {
  const info = elementInfo(z);
  const pair = PREDICTED_PAIRS[z] || null;
  const beyond = z > 126;
  const bSym = pair ? symOf(pair[0]) : null;
  const tSym = pair ? symOf(pair[2]) : null;
  const eq = pair ? `${nu(pair[1])}${bSym} + ${nu(pair[3])}${tSym} → ${info.symbol}* → evaporation` : '';
  const feed = pair
    ? `${nu(pair[1])}${bSym} beam + ${nu(pair[3])}${tSym} target`
    : z <= 138 ? 'Radioactive heavy-ion beam (⁵⁰Ti, ⁵⁴Cr, ⁵⁸Fe, ⁶⁴Ni, ⁷⁰Zn, ⁷⁶Ge, ⁸²Se) + actinide target, or multinucleon transfer (²³⁸U + ²³⁸U / ²³⁸U + ²⁴⁸Cm)' : 'No known target + beam combination';
  const route = beyond
    ? `Never made and beyond current technology: would need multinucleon transfer or radioactive-beam fusion at new facilities (FRIB, FAIR, SHE Factory). Predicted to be extremely unstable (half-life µs or less unless N approaches 184).`
    : `Never made yet. Predicted to form as a superheavy compound nucleus that cools by evaporating 3–4 neutrons, or by multinucleon transfer (MNT) in actinide-on-actinide collisions (²³⁸U + ²³⁸U at GANIL/GSI/RIKEN). Searches at JINR Dubna, RIKEN, GSI and FRIB target Z = 119–120 first.`;
  const fac = beyond ? 'None — requires facilities not yet built' : 'JINR Dubna, RIKEN, GSI, FRIB (search stage)';
  return {
    k: 'predicted', d: 5, a: z > 126 ? Math.round(2.6 * z) : (pair ? pair[1] + pair[3] - 3 : Math.round(2.6 * z)), pair,
    o: `Not produced in nature${z <= 126 ? ' — may form in extreme r-process events (neutron-star mergers / supernova explosions) but decays before accumulating' : '; only theoretical predictions exist'}.`,
    f: feed,
    r: route,
    c: beyond ? 'No accessible target/beam route; predicted half-lives ≪ 1 ms' : 'Heavy-ion beam ~5–6 MeV/u; cross-section predicted fb–pb; need hours–weeks of beam time per atom; recoil separator (DGFRS/GARIS/SHIP)',
    e: eq,
    fac, qty: '0 atoms made so far', note: '', beyond,
  };
}

export function productionData(z) {
  if (z <= 0) return null;
  if (z <= 118) return MAKE[z] || null;
  return predictedData(z);
}

/**
 * Full "how to make it" plan for an atom with (z, n, e).
 * All criteria are evaluated against the selected particle counts.
 */
export function synthesisInfo({ z, n, e }) {
  if (!z || z < 1) return null;
  const el = elementInfo(z);
  const data = productionData(z);
  if (!data) return null;
  const kind = MAKE_KINDS[data.k] || MAKE_KINDS.predicted;
  const A = z + n;
  const charge = z - e;
  const stab = stability(z, n, el);
  const targetN = Math.max(0, (data.a ?? A) - z);
  const targetIsCommon = n === targetN;
  const be = bindingEnergy(z, n);
  const barrier = data.pair ? coulombBarrier(data.pair[0], data.pair[1], data.pair[2], data.pair[3]) : null;
  const predicted = z > 118;
  const island = predicted && n >= 174 && n <= 192 && z >= 110 && z <= 130;
  const beyond = z > 126;

  /* ---------------- criteria ---------------- */
  const criteria = [];
  const push = (icon, label, value, state = 'info', hint = '') => criteria.push({ icon, label, value, state, hint });

  // 1. protons
  push('🔴', 'Protons', `${z} → ${el.name} (${el.symbol})`, 'ok', `Exactly Z = ${z} protons define the element.`);

  // 2. neutrons
  const nDiff = n - targetN;
  let nState = 'ok';
  let nText;
  if (targetIsCommon) nText = `${n} — matches the standard product ${data.a}${el.symbol}`;
  else if (predicted && targetN === 0) nText = `${n} — A = ${A} (predicted isotope)`;
  else nText = `${n} — standard product ${data.a}${el.symbol} has N = ${targetN} (you have ${nDiff > 0 ? '+' : ''}${nDiff})`;
  if (!targetIsCommon) nState = predicted ? 'info' : (Math.abs(nDiff) <= 2 ? 'info' : 'warn');
  if (stab.status === 'stable' && predicted) nState = 'ok';
  push('🔵', 'Neutrons (this isotope)', nText, nState,
    stab.status === 'stable' ? 'Stable isotope — once made it persists.' : `This isotope: ${stableShort(stab)}`);

  // 3. electrons
  if (charge === 0) push('🟡', 'Electrons', `${e} — neutral atom (E = Z)`, 'ok', 'A neutral atom needs exactly Z electrons.');
  else push('🟡', 'Electrons', `${e} — ion charge ${charge > 0 ? '+' : '−'}${Math.abs(charge)} (neutral needs ${z})`, 'warn',
    charge > 0 ? `Remove ${charge} electron${charge === 1 ? '' : 's'}: ionisation energy ≈ ${el.ion != null ? Math.round(el.ion) + ' kJ/mol for the first electron' : 'not available'}.`
      : `Add ${-charge} electron${charge === -1 ? '' : 's'} — needs a reducing environment / electron affinity ≈ ${el.ea != null ? Math.round(el.ea) + ' kJ/mol' : 'unknown'}.`);

  // 4. lifetime
  if (stab.status === 'stable') push('🛡', 'Lifetime', 'Stable (t½ = ∞)', 'ok', 'Accumulates in macroscopic amounts.');
  else {
    const hl = typeof stab.halfLifeSec === 'number' ? stab.halfLifeSec : null;
    const state = hl != null && hl < 0.001 ? 'bad' : hl != null && hl < 1 ? 'warn' : 'info';
    push('☢', 'Lifetime', `t½ ${stab.halfLife} · ${stab.mode}`, state,
      hl != null && hl < 0.001 ? 'Shorter than a millisecond: can only be identified in situ from its decay.'
        : hl != null && hl < 1 ? 'Shorter than a second: no chemistry possible, only single-atom decay spectroscopy.'
          : 'Long enough to isolate or study.');
  }

  // 5. N/Z balance
  const nz = n / Math.max(1, z);
  const opt = OPTIMAL_NZ(z);
  const gap = neutronGapToStable(z, n);
  let nzState = 'ok';
  let nzHint = `N/Z = ${nz.toFixed(3)}; stability ≈ ${opt.toFixed(2)}.`;
  if (gap != null && gap !== 0) {
    nzState = Math.abs(gap) <= 2 ? 'info' : 'warn';
    nzHint += ` ${gap > 0 ? 'Neutron-rich' : 'Proton-rich'} by ${Math.abs(gap)} neutron${Math.abs(gap) === 1 ? '' : 's'} → ${nzHintTail(gap)}.`;
  } else if (predicted) {
    nzHint = `N/Z = ${nz.toFixed(3)}; superheavy nuclei need N/Z ≈ 1.5–1.6 and N ≈ 184 for the island of stability.`;
    nzState = island ? 'ok' : 'info';
  }
  push('⚖', 'Neutron–proton balance', `N/Z = ${nz.toFixed(2)} (optimal ≈ ${opt.toFixed(2)})`, nzState, nzHint);

  // 6. route / energy
  if (data.k === 'natural') {
    push('🌍', 'Occurrence', 'Present in nature — no reaction needed', 'ok', data.o);
  } else if (data.k === 'decay') {
    push('⏳', 'Occurrence', 'Natural decay chain of U/Th', 'ok', data.o);
  } else if (data.k === 'reactor') {
    push('⚛', 'Neutron flux', 'Thermal neutrons 0.025 eV · flux ≈ 10¹⁵ n/cm²·s', 'info', 'Neutron capture (n,γ) or fission product; high-flux reactor needed.');
  } else if (data.k === 'accelerator') {
    if (barrier) push('⚡', 'Beam energy', `Coulomb barrier ≈ ${barrier.Ecm.toFixed(0)} MeV (CM) · beam ≈ ${barrier.perNucleon.toFixed(1)} MeV/u`, 'info',
      `${nu(data.pair[1])}${symOf(data.pair[0])} on ${nu(data.pair[3])}${symOf(data.pair[2])}: barrier radius ${barrier.R.toFixed(1)} fm; beams run near or just below it (quantum tunnelling).`);
    else push('⚡', 'Beam energy', 'Heavy-ion beam (MeV/u)', 'info', '');
  } else {
    push('🧪', 'Feasibility', beyond ? 'No known route — beyond current technology' : 'Never made — predicted route only', beyond ? 'bad' : 'warn',
      beyond ? 'Superactinides (Z > 126) require beams/targets that do not exist yet.' : 'Cross-sections predicted at femtobarn–picobarn level; a few atoms per month of beam time at best.');
  }

  // 7. target / feed
  push('🎯', 'Target / feed', data.f, predicted ? 'warn' : 'info', '');

  // 8. shell closure
  const zM = isMagic(z), nM = isMagic(n);
  if (zM || nM || predicted) {
    let txt, state;
    if (zM && nM) { txt = `Doubly magic: Z = ${z}, N = ${n}`; state = 'ok'; }
    else if (nM) { txt = `Magic N = ${n} (closed neutron shell)`; state = 'ok'; }
    else if (zM) { txt = `Magic Z = ${z} (closed proton shell)`; state = 'ok'; }
    else { txt = `Not magic — nearest magic N: ${nearestMagic(n)}`; state = 'info'; }
    push('✨', 'Shell closure', txt, state, `Magic numbers: ${MAGIC.join(', ')}${n >= 178 && n <= 190 ? ' — N = 184 is the predicted superheavy island of stability.' : ''}`);
  }

  // 9. facility & yield
  push('🏭', 'Facility & yield', `${data.fac} · ${data.qty}`, predicted ? (beyond ? 'bad' : 'warn') : 'info', '');

  /* ---------------- factors ---------------- */
  const factors = [];
  factors.push({ icon: '🌌', title: 'Cosmic origin', text: data.o });
  if (be.A >= 2) {
    const where = be.per > 8.79 ? 'above' : 'below';
    const trend = z < 26 ? 'Fusion of lighter nuclei into this one releases energy (it sits on the climbing side of the binding-energy curve).'
      : z > 28 ? 'Splitting it into lighter fragments (fission) releases energy — it sits past the iron peak.'
        : 'At the iron/nickel peak — neither fusion nor fission releases energy here; that is why fusion stops at iron in stars.';
    factors.push({ icon: '🔗', title: 'Binding energy', text: `Liquid-drop estimate: ${be.per.toFixed(2)} MeV per nucleon (peak ≈ 8.79 MeV for ⁶²Ni — ${where} the peak). ${trend}` });
  } else {
    factors.push({ icon: '🔗', title: 'Binding energy', text: z === 1 && n === 0 ? 'A single proton: no strong-force bond and no binding energy. It is the lightest possible nucleus, so making it needs no nuclear reaction at all — just strip electrons from hydrogen.' : 'A single free neutron: unbound outside a nucleus and β⁻-decays in about 10 minutes — it must be captured by a nucleus (e.g. ¹H + n → ²H, or reactor production) to be kept.' });
  }
  if (barrier) {
    factors.push({ icon: '🧱', title: 'Coulomb barrier', text: `To make the compound nucleus the beam must overcome ≈ ${barrier.Ecm.toFixed(0)} MeV of electrostatic repulsion (CM frame) ≈ ${barrier.Elab.toFixed(0)} MeV lab, i.e. ≈ ${barrier.perNucleon.toFixed(1)} MeV per nucleon of the ${nu(data.pair[1])}${symOf(data.pair[0])} beam. Heavier beams raise the barrier and shrink fusion probability.` });
  }
  if (data.k === 'reactor') {
    factors.push({ icon: '⚛', title: 'Neutron economy', text: 'Successive neutron captures compete with β⁻ decay and fission; each step needs a high flux and the right half-life window (too short and it decays before the next capture, too long and it poisons the chain). Reactor production scales from kg (Am, Cm) to g (Bk, Cf) to mg (Es) to pg (Fm).' });
  }
  const isotopeNote = data.note || (stab.status === 'stable' ? 'Stable isotope.' : `${stableShort(stab)}.`);
  factors.push({ icon: '📌', title: 'Isotope & yield notes', text: `${isotopeNote}${data.qty ? ` Typical scale: ${data.qty}.` : ''}` });
  if (predicted) {
    factors.push({ icon: '🏝', title: 'Island of stability', text: `Predicted shell closure at N = 184 (and Z ≈ 114–126): ${island ? 'your atom has N = ' + n + ' — right inside the predicted island, so it may live much longer (seconds–minutes) than its neighbours.' : 'add/remove neutrons to bring N near 184 if you want the longest-lived superheavy; current N = ' + n + '. Relativistic 7s/7p contraction will also change its chemistry.'}` });
  }
  if (charge !== 0) {
    factors.push({ icon: '⚡', title: 'Charge engineering', text: `Your atom is the ion ${el.symbol}${charge > 0 ? '^' + charge + '+' : '^' + -charge + '−'}: making it means stripping ${charge > 0 ? charge : 0} electron${charge === 1 ? '' : 's'} (ionisation energy${el.ion != null ? ' ' + Math.round(el.ion) + ' kJ/mol first' : ''}) ${charge < 0 ? 'or attaching ' + -charge + ' electrons (electron affinity' + (el.ea != null ? ' ' + Math.round(el.ea) + ' kJ/mol' : '') + ')' : ''} — e.g. in a plasma, ion source or discharge.` });
  }

  // predicted reaction for Z > 118
  let reaction = data.e || '';
  if (predicted && data.pair) {
    const [bz, ba, tz, ta] = data.pair;
    const compA = ba + ta;
    const neutrons = compA - A;
    const head = `${nu(ba)}${symOf(bz)} + ${nu(ta)}${symOf(tz)} → ${compA}${el.symbol}*`;
    if (neutrons >= 1 && neutrons <= 6) reaction = `${head} → ${neutrons}n → ${A}${el.symbol}`;
    else if (neutrons < 1) reaction = `${head} (A = ${compA}) cannot reach ${A}${el.symbol} — too neutron-rich for this beam/target; needs multinucleon transfer or a heavier actinide target`;
    else reaction = `${head} → ${neutrons}n → ${A}${el.symbol} (very neutron-rich; evaporating ${neutrons} neutrons is unlikely)`;
  }

  return {
    z, n, e, A,
    kind: data.k, kindLabel: kind.label, kindIcon: kind.icon, kindCls: kind.cls,
    difficulty: data.d, difficultyLabel: DIFFICULTY[data.d] || '', beyond,
    origin: data.o, feed: data.f, route: data.r, conditions: data.c, reaction, facility: data.fac, qty: data.qty, note: data.note || '',
    criteria, factors, barrier, binding: be, targetA: data.a, targetN,
    island, predicted, predictedPair: data.pair || null,
  };
}

function stableShort(stab) {
  if (stab.status === 'stable') return 'Stable';
  return `${stab.mode} · t½ ${stab.halfLife}`;
}

function nzHintTail(gap) {
  return gap > 0 ? 'β⁻ decay (a neutron turns into a proton)' : 'β⁺ / electron capture (a proton turns into a neutron)';
}

/** Short one-line summary used by AI prompts and the periodic-table info card. */
export function synthesisSummary(z, n, e) {
  const s = synthesisInfo({ z, n, e });
  if (!s) return '';
  return `${s.kindLabel} (difficulty ${s.difficulty}/5) · ${s.route}${s.reaction ? ` · reaction: ${s.reaction}` : ''}`;
}
