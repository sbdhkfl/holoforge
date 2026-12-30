/**
 * Atomic Lab — nuclear & electronic bookkeeping for interactive atoms.
 *
 *  - Real element identity & scientific properties for Z = 1…118 (from elements-data.js)
 *  - IUPAC systematic names + predicted properties for hypothetical Z > 118
 *  - Live isotope / ion / decay-behaviour prediction for arbitrary (Z, N, e⁻)
 *  - Builds the editable 3D Bohr-style atom model from any (Z, N, e⁻)
 *
 * All heuristics for unstable nuclides are clearly labelled as estimates; the
 * stable-isotope ranges and famous nuclide half-lives are curated real data.
 */
import { ELEMENTS, SHELL_NAMES, shellsFor } from './library.js';
import { ELEMENT_PROPS } from './elements-data.js';
import { synthesisInfo } from './synthesis.js';

export const MAX_Z = 200;
export const MAX_N = 400;
export const MAX_E = 300;

const clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(v)));

/* ------------------------------------------------------------------ */
/* Curated nuclear data                                                */
/* ------------------------------------------------------------------ */

/** Most abundant natural isotope (or longest-lived for synthetic elements): mass number A. Index = Z */
const COMMON_A = [0,
  1, 4, 7, 9, 11, 12, 14, 16, 19, 20, 23, 24, 27, 28, 31, 32, 35, 40, 39, 40, 45, 48, 51, 52, 55, 56, 59, 58, 63, 64,
  69, 74, 75, 80, 79, 84, 85, 88, 89, 90, 93, 98, 98, 102, 103, 106, 107, 114, 115, 120, 121, 130, 127, 132, 133, 138,
  139, 140, 141, 142, 145, 152, 153, 158, 159, 164, 165, 166, 169, 174, 175, 180, 181, 184, 187, 192, 193, 195, 197, 202,
  205, 208, 209, 209, 210, 222, 223, 226, 227, 232, 231, 238, 237, 244, 243, 247, 247, 251, 252, 257, 258, 259, 266, 267,
  268, 269, 270, 270, 278, 281, 282, 285, 286, 289, 290, 293, 294, 294,
];

/** Stable / primordial mass-number range [Amin, Amax] per element Z ≤ 83; null = no stable isotope */
const STABLE_RANGE = [null,
  [1, 2], [3, 4], [6, 7], [9, 9], [10, 11], [12, 13], [14, 15], [16, 18], [19, 19], [20, 22],
  [23, 23], [24, 26], [27, 27], [28, 30], [31, 31], [32, 36], [35, 37], [36, 40], [39, 41], [40, 48],
  [45, 45], [46, 50], [50, 51], [50, 54], [55, 55], [54, 58], [59, 59], [58, 64], [63, 65], [64, 70],
  [69, 71], [70, 76], [75, 75], [74, 82], [79, 81], [78, 86], [85, 87], [84, 88], [89, 89], [90, 96],
  [93, 93], [92, 100], null, [96, 104], [103, 103], [102, 110], [107, 109], [106, 116], [113, 115], [112, 124],
  [121, 123], [120, 130], [127, 127], [124, 136], [133, 133], [130, 138], [138, 139], [136, 142], [141, 141], [142, 150],
  null, [144, 154], [151, 153], [152, 160], [159, 159], [156, 164], [165, 165], [162, 170], [169, 169], [168, 176],
  [175, 176], [174, 180], [180, 181], [180, 186], [185, 187], [184, 192], [191, 193], [190, 198], [197, 197], [196, 204],
  [203, 205], [204, 208], [209, 209],
];

/** Approximate half-life (seconds) of the longest-lived / most stable isotope for Z = 43, 61, 84…118 */
const ELEMENT_HALFLIFE = {
  43: 1.32e14, 61: 5.60e8,
  84: 3.94e9, 85: 2.86e4, 86: 3.30e5, 87: 1320, 88: 5.05e10, 89: 6.89e8, 90: 1.405e17, 91: 3.276e4 * 3.156e7,
  92: 1.410e17, 93: 6.75e13, 94: 2.55e15, 95: 2.33e11, 96: 4.70e14, 97: 4.35e10, 98: 2.83e10, 99: 4.10e7,
  100: 8.70e6, 101: 4.45e6, 102: 3500, 103: 3.96e4, 104: 4680, 105: 3.0e4, 106: 840, 107: 60, 108: 16, 109: 4,
  110: 14, 111: 100, 112: 28, 113: 20, 114: 1.9, 115: 0.65, 116: 0.057, 117: 0.051, 118: 0.0007,
};

/** Famous nuclides with measured half-life (s), dominant decay, optional label. Key = "Z:A" */
const KNOWN_NUCLIDES = {
  '1:3': [3.888e8, 'β⁻', 'Tritium'], '6:14': [1.808e11, 'β⁻', 'Radiocarbon'],
  '11:22': [8.21e7, 'β⁺', 'Sodium-22'], '15:32': [1.232e6, 'β⁻', 'Phosphorus-32'],
  '19:40': [3.94e16, 'β⁻ / EC', 'Primordial potassium-40'], '27:60': [1.663e8, 'β⁻', 'Cobalt-60'],
  '38:90': [9.09e8, 'β⁻', 'Strontium-90'], '43:99': [7.6e4, 'β⁻ (isomeric)', 'Technetium-99m'],
  '53:131': [6.93e5, 'β⁻', 'Iodine-131'], '55:137': [9.48e8, 'β⁻', 'Caesium-137'],
  '83:209': [6.34e17, 'α', 'Primordial bismuth-209'], '84:210': [1.196e7, 'α', 'Polonium-210'],
  '86:222': [3.30e5, 'α', 'Radon-222'], '88:226': [5.05e10, 'α', 'Radium-226'], '88:223': [9.88e5, 'α', 'Radium-223'],
  '90:232': [4.43e17, 'α', 'Thorium-232'], '92:238': [1.41e17, 'α', 'Uranium-238'],
  '92:235': [2.22e16, 'α', 'Uranium-235'], '92:234': [7.75e12, 'α', 'Uranium-234'], '92:233': [5.02e12, 'α', 'Uranium-233'],
  '93:237': [6.75e13, 'α', 'Neptunium-237'], '94:239': [7.61e11, 'α', 'Plutonium-239'], '94:238': [2.77e9, 'α', 'Pu-238 (RTG fuel)'],
  '94:244': [2.55e15, 'α', 'Plutonium-244'], '95:241': [1.363e10, 'α', 'Americium-241'], '96:244': [5.72e8, 'α', 'Curium-244'],
  '98:252': [8.35e7, 'α / SF', 'Californium-252'], '84:214': [1.64e-4, 'α', 'Polonium-214'], '82:210': [7.0e8, 'β⁻', 'Lead-210'],
  '86:220': [55.6, 'α', 'Radon-220 (thoron)'], '85:211': [2.16e-3, 'α / EC', 'Astatine-211'], '87:221': [288, 'α', 'Francium-221'],
  '61:145': [5.60e8, 'EC', 'Promethium-145'], '61:147': [8.27e7, 'β⁻', 'Promethium-147'], '37:87': [4.92e10 * 3.156e7, 'β⁻', 'Rubidium-87'],
  '49:115': [4.41e14 * 3.156e7, 'β⁻', 'Indium-115'], '57:138': [1.02e11 * 3.156e7, 'EC / β⁻', 'Lanthanum-138'],
  '62:147': [1.06e11 * 3.156e7, 'α', 'Samarium-147'], '71:176': [3.76e10 * 3.156e7, 'β⁻', 'Lutetium-176'],
  '75:187': [4.12e10 * 3.156e7, 'β⁻', 'Rhenium-187'], '52:128': [2.2e24 * 3.156e7, '2×EC', 'Tellurium-128 (rarest decay)'],
};

const HALFLIFE_NAMES = { '1:2': 'Deuterium (D)', '1:3': 'Tritium (T)', '1:1': 'Protium' };

/* ------------------------------------------------------------------ */
/* Element identity                                                    */
/* ------------------------------------------------------------------ */

export function clampCounts({ z = 0, n = 0, e = 0 } = {}) {
  return { z: clamp(z, 0, MAX_Z), n: clamp(n, 0, MAX_N), e: clamp(e, 0, MAX_E) };
}

/** Default atom for element Z: most abundant natural isotope, electrically neutral */
export function defaultAtomCounts(z) {
  z = clamp(z, 0, MAX_Z);
  let n = 0;
  if (z >= 1 && z <= 118) n = Math.max(0, COMMON_A[z] - z);
  else if (z > 118) n = Math.max(0, Math.round(2.55 * z - z));
  return { z, n, e: z };
}

const DIGITS = ['nil', 'un', 'bi', 'tri', 'quad', 'pent', 'hex', 'sept', 'oct', 'enn'];

/** IUPAC systematic temporary name & symbol for an element never given a trivial name (Z ≥ 119) */
export function systematicName(z) {
  const s = String(z);
  const raw = [...s].map((d) => DIGITS[+d]).join('');
  let name = raw.charAt(0).toUpperCase() + raw.slice(1);
  // IUPAC: add -ium, eliding a final "i" of "bi"/"tri" before "ium" ("Unbinilium", not "Unbinililium")
  name = name.replace(/ii+um$/, 'ium');
  name += 'ium';
  const init = [...s].map((d) => DIGITS[+d][0]);
  const symbol = init[0].toUpperCase() + init.slice(1).join('');
  return { name, symbol };
}

/** Extended Madelung-style shell filling for hypothetical elements Z > 118 (8s, 5g, 6f, 7d, 8p, 9s …) */
function extendedShells(z) {
  const order = [[1, 2], [2, 2], [2, 6], [3, 2], [3, 6], [4, 2], [3, 10], [4, 6], [5, 2], [4, 10], [5, 6], [6, 2], [4, 14], [5, 10], [6, 6], [7, 2], [5, 14], [6, 10], [7, 6],
    [8, 2], [5, 18], [6, 14], [7, 10], [8, 6], [9, 2], [6, 18], [7, 14], [8, 10], [9, 6]];
  let left = z;
  const shells = new Array(9).fill(0);
  for (const [n, cap] of order) {
    if (left <= 0) break;
    const take = Math.min(cap, left);
    shells[n - 1] += take;
    left -= take;
  }
  return shells.filter((c) => c > 0);
}

const FAMILY_BY_CAT = {
  'Nonmetal': 'nonmetal', 'Noble gas': 'noble', 'Alkali metal': 'alkali', 'Alkaline earth': 'alkaline',
  'Metalloid': 'metalloid', 'Halogen': 'halogen', 'Post-transition metal': 'post',
  'Transition metal': 'transition', 'Lanthanide': 'lanthanide', 'Actinide': 'actinide', 'Superheavy': 'superheavy',
};

export const FAMILY_INFO = {
  alkali: { ox: '+1', commonIon: 1, text: 'Soft, silvery metal with a single valence electron. Reacts violently with water (→ H₂ + metal hydroxide), tarnishes in air in seconds and is never found free in nature — only as +1 salts.' },
  alkaline: { ox: '+2', commonIon: 2, text: 'Reactive silvery metal with two valence electrons. Burns in air to an oxide, reacts with water (Mg slowly, Ca readily) and forms +2 salts; its carbonates and sulfates are often insoluble.' },
  transition: { ox: 'variable (e.g. +2, +3)', commonIon: null, text: 'Hard, dense, high-melting metal with delocalised d-electrons. Malleable, conducts heat & electricity, forms coloured compounds and variable-oxidation-state catalysts; many are strongly magnetic.' },
  post: { ox: '+1 or +3', commonIon: null, text: 'Soft, low-melting metal with weak metallic bonding. Forms +1 and +3 ions, is easily oxidised and is often used in low-melting alloys, solder and semiconductors.' },
  metalloid: { ox: '±4 / +3 / −3', commonIon: null, text: 'Semiconductor with mixed metal / non-metal character. Conductivity rises with temperature; brittle, glassy and central to chips, solar cells and glass-making.' },
  nonmetal: { ox: 'variable (−4 … +5)', commonIon: null, text: 'Covalent, insulating or semiconducting element; forms acidic oxides, gains or shares electrons in molecules and is essential to organic chemistry and life.' },
  halogen: { ox: '−1 (+1 … +7)', commonIon: -1, text: 'Very reactive diatomic non-metal, one electron short of a full shell. Forms −1 halide ions, is a powerful oxidising agent and its reactivity decreases down the group.' },
  noble: { ox: '0 (Xe: +2…+8)', commonIon: null, text: 'Complete outer shell → chemically inert, monatomic gas. Only krypton, xenon (and possibly radon/oganesson) form compounds, and only under extreme conditions.' },
  lanthanide: { ox: '+3 (Ce: +4, Eu: +2)', commonIon: 3, text: 'Soft, reactive metal almost always +3. Strong magnetism, sharp 4f absorption lines and phosphors make it essential in magnets, lasers and displays.' },
  actinide: { ox: '+3 / +4 (U: +6)', commonIon: 3, text: 'Dense, radioactive metal; pyrophoric in air. +3/+4 common (U, Np, Pu also +5/+6); every isotope is unstable and decays mainly by α emission.' },
  superheavy: { ox: 'predicted (relativistic)', commonIon: null, text: 'Predicted superheavy metal: relativistic effects dominate (7s/7p contraction, 6d/5f expansion), it should be dense and chemically odd, with a half-life of milliseconds to seconds — decaying by α emission and spontaneous fission.' },
  superactinide: { ox: 'predicted +3 / +4', commonIon: 3, text: 'Predicted 5g-block metal: a 5g/6f/7d orbital mix should give +3/+4 chemistry, extreme density and a half-life far below one second. Only periodic-trend extrapolations exist.' },
};

const SYNTH_COLORS = { alkali: '#ff5fa2', alkaline: '#ffb547', superactinide: '#ff5d6c', superheavy: '#ff5d6c' };

function syntheticElement(z) {
  const { name, symbol } = systematicName(z);
  let family, cat, block, period, group;
  if (z === 119) { family = 'alkali'; cat = 'Alkali metal (predicted)'; block = 's'; period = 8; group = 1; }
  else if (z === 120) { family = 'alkaline'; cat = 'Alkaline earth (predicted)'; block = 's'; period = 8; group = 2; }
  else if (z <= 153) { family = 'superactinide'; cat = 'Superactinide (predicted)'; block = 'g'; period = 8; group = 3; }
  else { family = 'superheavy'; cat = z <= 163 ? 'Superheavy (predicted, d-block)' : 'Superheavy (predicted, p-block)'; block = z <= 163 ? 'd' : 'p'; period = 8 + Math.floor((z - 119) / 32); group = null; }
  const info = {
    z, symbol, name, color: SYNTH_COLORS[family] || '#ff5d6c', cat, family, predicted: true, synthetic: true,
    mass: Math.round(2.55 * z), massEstimated: true, melt: null, boil: null, density: null, en: null, ion: null, ea: null,
    phase: 'Solid (predicted)', phasePredicted: true, cfg: null, sh: extendedShells(z), block, period, group,
    summary: `Hypothetical element Z=${z} (${symbol}), named with the IUPAC systematic temporary name "${name}". It has never been observed: its properties are extrapolated from periodic trends, and relativistic effects are expected to make it a dense, short-lived ${family === 'alkali' ? 'alkali metal' : family === 'alkaline' ? 'alkaline-earth metal' : 'superheavy metal'}.`,
    propsEstimated: true,
  };
  buildBehavior(info);
  return info;
}

const INFO_CACHE = [];
export function elementInfo(z) {
  z = Math.round(z);
  if (z <= 0) {
    return {
      z: 0, symbol: '–', name: 'Neutron cluster', color: '#6fa8ff', cat: 'No protons — not an element', family: 'none', predicted: false, synthetic: true,
      mass: null, melt: null, boil: null, density: null, en: null, ion: null, ea: null, phase: '—', cfg: '—', sh: [], block: '—', period: '—', group: '—',
      summary: 'A nucleus with no protons is not a chemical element. An isolated neutron decays with a half-life of about 10 minutes (β⁻ → proton + electron + antineutrino); a cluster of neutrons alone is unbound.',
      propsEstimated: true,
    };
  }
  if (INFO_CACHE[z]) return INFO_CACHE[z];
  if (z > 118) return (INFO_CACHE[z] = syntheticElement(z));
  const base = ELEMENTS[z - 1];
  const p = ELEMENT_PROPS[z] || {};
  const family = FAMILY_BY_CAT[base.cat] || 'nonmetal';
  const info = {
    z, symbol: base.symbol, name: base.name, color: base.color, cat: base.cat, family, predicted: false, synthetic: z >= 95,
    datasetCat: p.cat || null,
    mass: p.m ?? null, melt: p.melt ?? null, boil: p.boil ?? null, density: p.d ?? null, en: p.en ?? null,
    ion: p.ion ?? null, ea: p.ea ?? null, phase: p.ph ?? null, cfg: p.cfg ?? null, sh: p.sh && p.sh.length ? p.sh : base.shells,
    block: p.bl ?? null, period: p.pe ?? null, group: p.gr ?? null, summary: p.sum ?? null,
    massEstimated: false, propsEstimated: z >= 104,
  };
  buildBehavior(info);
  return (INFO_CACHE[z] = info);
}

function buildBehavior(info) {
  const fam = FAMILY_INFO[info.family] || FAMILY_INFO.superheavy;
  const notes = [];
  if (info.predicted) notes.push('Values are extrapolated from periodic trends — never measured.');
  else if (info.z >= 104) notes.push('Only a few atoms have ever been made; most properties are predicted.');
  notes.push(`Common oxidation state: ${fam.ox}.`);
  if (info.z === 43 || info.z === 61) notes.push('No stable isotopes exist for this element.');
  else if (info.z >= 84) notes.push('Every isotope of this element is radioactive.');
  info.behavior = {
    oxidation: fam.ox, commonIon: fam.commonIon,
    text: (info.predicted ? `Predicted chemistry: ` : '') + fam.text,
    notes,
  };
}

/* ------------------------------------------------------------------ */
/* Formatting helpers                                                  */
/* ------------------------------------------------------------------ */

function sig(v, digits = 3) {
  if (!isFinite(v)) return '∞';
  if (Math.abs(v) >= 100) return String(Math.round(v));
  return String(+v.toPrecision(digits));
}

export function formatHalfLife(sec) {
  if (sec == null) return 'unknown';
  if (sec === Infinity) return 'stable';
  const s = Math.abs(sec);
  if (s < 1e-6) return `${sig(s * 1e9, 2)} ns`;
  if (s < 1e-3) return `${sig(s * 1e6, 2)} µs`;
  if (s < 1) return `${sig(s * 1e3, 2)} ms`;
  if (s < 60) return `${sig(s, 2)} s`;
  if (s < 3600) return `${sig(s / 60, 2)} min`;
  if (s < 86400) return `${sig(s / 3600, 2)} h`;
  if (s < 3.156e7) return `${sig(s / 86400, 2)} days`;
  const y = s / 3.156e7;
  if (y < 1e4) return `${sig(y, 3)} years`;
  if (y < 1e6) return `${sig(y / 1e3, 3)} thousand years`;
  if (y < 1e9) return `${sig(y / 1e6, 3)} million years`;
  if (y < 1e12) return `${sig(y / 1e9, 3)} billion years`;
  return `${sig(y / 1e12, 3)} trillion years`;
}

export function kelvinToC(k) { return k == null ? null : k - 273.15; }
export function fmtTemp(k) {
  if (k == null) return '—';
  const c = kelvinToC(k);
  return `${k} K · ${Math.abs(c) >= 100 ? Math.round(c) : c.toFixed(1)} °C`;
}
export function fmtDensity(d) {
  if (d == null) return '—';
  if (d < 0.01) return `${(d * 1000).toPrecision(3)} g/L`;
  return `${d} g/cm³`;
}
export function shellText(shells) {
  return shells.map((c, i) => `${SHELL_NAMES[i] || i + 1}: ${c}`).join(' · ');
}

/* ------------------------------------------------------------------ */
/* Electron shell filling for arbitrary electron count                 */
/* ------------------------------------------------------------------ */

export function electronShells(z, e) {
  let out;
  if (z >= 1 && z <= 118 && ELEMENT_PROPS[z]?.sh?.length) out = [...ELEMENT_PROPS[z].sh];
  else if (z >= 1) out = extendedShells(z);
  else out = [];
  if (!out.length) out = e > 0 ? [0] : [];
  // For real & synthetic elements the neutral electron count is Z, so diff = electrons added/removed.
  const diff = z >= 1 ? e - z : e;
  if (diff === 0) return out.filter((c) => c > 0);
  if (diff < 0) {
    let rem = -diff;
    for (let i = out.length - 1; i >= 0 && rem > 0; i--) {
      const take = Math.min(out[i], rem);
      out[i] -= take; rem -= take;
    }
    return out.filter((c) => c > 0);
  }
  let add = diff;
  let i = Math.max(0, out.length - 1);
  if (!out.length) { out = [0]; i = 0; }
  while (add > 0) {
    if (i >= out.length) out.push(0);
    const n = i + 1;
    const cap = 2 * n * n;
    if (out[i] >= cap) { i++; continue; }
    const take = Math.min(cap - out[i], add);
    out[i] += take; add -= take;
  }
  return out.filter((c) => c > 0);
}

/* ------------------------------------------------------------------ */
/* Nuclear stability & decay prediction                                */
/* ------------------------------------------------------------------ */

function nearestStableA(z, n) {
  const range = z >= 1 && z <= 83 ? STABLE_RANGE[z] : null;
  if (!range) return null;
  const A = z + n;
  return Math.max(range[0], Math.min(range[1], A));
}

/** Distance (in neutrons) from the closest stable isotope; null when the element has no stable isotope */
export function neutronGapToStable(z, n) {
  const a = nearestStableA(z, n);
  return a == null ? null : n - (a - z);
}

export function stabiliseNeutrons(z, n) {
  const a = nearestStableA(z, n);
  if (a == null) return n;
  return Math.max(0, Math.min(MAX_N, a - z));
}

export function stability(z, n, el) {
  const A = z + n;
  const known = KNOWN_NUCLIDES[`${z}:${A}`];
  if (z === 0) {
    return {
      status: 'none', label: 'No protons — not an element', mode: 'n → p + e⁻ + ν̄ (free neutron)', halfLifeSec: 611.4, halfLife: '10.2 min (isolated neutron)',
      note: 'A cluster with zero protons cannot hold neutrons together; isolated neutrons β⁻-decay in about 10 minutes.',
    };
  }
  if (z > 118) {
    // predicted superheavy nuclide
    const nCenter = 184, zCenter = 120;
    const island = Math.max(0, 1 - (Math.abs(n - nCenter) / 14 + Math.abs(z - zCenter) / 10));
    let hl;
    if (island > 0.05) hl = 10 ** (-1 + 5.5 * island);
    else hl = 10 ** (-2.2 - (z - 118) / 22 - Math.abs(n - (2.55 * z - z)) / 60);
    hl = Math.max(1e-6, Math.min(hl, 3e7));
    const even = z % 2 === 0 ? (n % 2 === 0 ? 'even-even' : 'even-odd') : (n % 2 === 0 ? 'odd-even' : 'odd-odd');
    const modes = ['α decay'];
    if (z >= 120 && n % 2 === 0) modes.push('spontaneous fission');
    if (n - (2.55 * z - z) > 10) modes.push('β⁻ branch');
    if (n - (2.55 * z - z) < -10) modes.push('EC / β⁺ branch');
    return {
      status: 'predicted', label: 'Predicted radioactive (never observed)', mode: modes.join(' / '), halfLifeSec: hl, halfLife: `~${formatHalfLife(hl)} (rough estimate)`,
      note: `Hypothetical ${even} nuclide Z=${z}, N=${n}. Superheavy nuclei are expected to decay mainly by α emission${modes.length > 1 ? ' (with fission / weak branches)' : ''}.${island > 0 ? ' It lies close to the predicted “island of stability” (Z ≈ 120, N ≈ 184), so it could live far longer than its neighbours.' : ' The predicted island of stability sits near Z ≈ 120, N = 184.'}`,
    };
  }
  const range = z <= 83 ? STABLE_RANGE[z] : null;
  if (range && A >= range[0] && A <= range[1]) {
    const borderline = ['19:40', '37:87', '49:115', '52:128', '57:138', '62:147', '71:176', '75:187', '83:209'].includes(`${z}:${A}`);
    return {
      status: 'stable', label: borderline ? 'Primordial (extremely long-lived)' : 'Stable isotope', mode: 'none',
      halfLifeSec: borderline && known ? known[0] : Infinity,
      halfLife: borderline && known ? `~${formatHalfLife(known[0])}` : 'stable',
      note: borderline ? 'Practically stable: its half-life exceeds the age of the Universe by many orders of magnitude.' : 'This nuclide lies inside the valley of stability and does not spontaneously decay.',
    };
  }
  if (known) {
    return {
      status: 'radioactive', label: 'Radioactive', mode: known[1], halfLifeSec: known[0], halfLife: formatHalfLife(known[0]),
      note: `${known[2] || `Nuclide ${A}${el.symbol}`}: decays mainly by ${known[1]} with a half-life of ${formatHalfLife(known[0])}.`,
    };
  }
  // Heuristic for unstable nuclides outside the known table
  const N0 = COMMON_A[z] - z;
  if (z === 43 || z === 61) {
    const base = ELEMENT_HALFLIFE[z];
    const delta = n - N0;
    const hl = Math.max(1e-3, Math.min(1e22, base * 10 ** (-1.15 * Math.abs(delta))));
    const mode = delta > 0 ? 'β⁻' : delta < 0 ? 'EC / β⁺' : (z === 43 ? 'β⁻' : 'EC');
    return {
      status: 'radioactive', label: 'Radioactive (no stable isotopes)', mode, halfLifeSec: hl, halfLife: `~${formatHalfLife(hl)} (estimate)`,
      note: `${el.name} has no stable isotopes. This ${delta > 0 ? 'neutron-rich' : delta < 0 ? 'proton-rich' : ''} nuclide is expected to decay by ${mode}${delta !== 0 ? ` (${Math.abs(delta)} neutron${Math.abs(delta) === 1 ? '' : 's'} ${delta > 0 ? 'above' : 'below'} the most stable isotope)` : ''}.`,
    };
  }
  if (z >= 84) {
    const base = ELEMENT_HALFLIFE[z] ?? 1e-3;
    const delta = n - N0;
    const hl = Math.max(1e-6, Math.min(1e22, base * 10 ** (-1.05 * Math.abs(delta))));
    const isEvenEven = z % 2 === 0 && n % 2 === 0;
    let mode = 'α decay';
    if (z >= 98 && isEvenEven) mode = 'α decay / spontaneous fission';
    else if (z >= 100) mode = 'α decay / spontaneous fission';
    if (delta >= 5) mode += ' / β⁻ branch';
    if (delta <= -5) mode += ' / EC branch';
    return {
      status: 'radioactive', label: 'Radioactive', mode, halfLifeSec: hl, halfLife: `~${formatHalfLife(hl)} (estimate)`,
      note: `All ${el.name} isotopes are radioactive. ${isEvenEven ? 'Even-even nuclei gain pairing energy, favouring α decay.' : 'α emission dominates for heavy nuclei.'}${delta !== 0 ? ` This isotope is ${Math.abs(delta)} neutron${Math.abs(delta) === 1 ? '' : 's'} ${delta > 0 ? 'away from' : 'below'} the longest-lived isotope ${COMMON_A[z]}${el.symbol}, so it should be shorter-lived.` : ''}`,
    };
  }
  // Z ≤ 83, unstable, not in the known table → compare with stable range
  const aLo = range[0], aHi = range[1];
  const kind = A < aLo ? 'proton-rich' : 'neutron-rich';
  const gap = kind === 'neutron-rich' ? n - (aHi - z) : (aLo - z) - n;
  const mode = kind === 'proton-rich' ? (z >= 60 && A > 200 ? 'α decay / EC' : 'β⁺ / electron capture') : (A >= 210 ? 'α decay / β⁻' : 'β⁻');
  const hl = Math.max(1e-6, Math.min(1e22, 10 ** (kind === 'neutron-rich' ? 3.9 : 4.4) / 10 ** (1.15 * Math.max(1, gap))));
  const heavy = z >= 60;
  return {
    status: 'radioactive', label: 'Radioactive', mode,
    halfLifeSec: hl, halfLife: `~${formatHalfLife(hl)} (estimate)`,
    note: `${kind === 'neutron-rich' ? 'Neutron-rich' : 'Proton-rich'} relative to the stable range (${aLo}–${aHi} u): ${kind === 'neutron-rich' ? 'a neutron converts to a proton, emitting an electron and an antineutrino (β⁻ decay).' : 'a proton converts to a neutron, emitting a positron or capturing an orbital electron (β⁺ / EC).'}${heavy ? ' For heavy nuclei α emission is also possible.' : ''}`,
  };
}

/* ------------------------------------------------------------------ */
/* Complete atom description                                           */
/* ------------------------------------------------------------------ */

const SUP = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
function supNum(n) { return [...String(Math.abs(n))].map((d) => SUP[d] || d).join(''); }

export function describeAtom({ z, n, e }) {
  z = clamp(z, 0, MAX_Z); n = clamp(n, 0, MAX_N); e = clamp(e, 0, MAX_E);
  const el = elementInfo(z);
  const info = el.z > 0 ? el : null;
  const A = z + n;
  const charge = z - e;
  const shells = electronShells(z, e);
  const totalE = shells.reduce((a, b) => a + b, 0);
  const neutrGap = neutronGapToStable(z, n);
  const stab = stability(z, n, info || { symbol: 'n', name: 'neutron cluster' });
  const known = KNOWN_NUCLIDES[`${z}:${A}`];
  const isotopeName = HALFLIFE_NAMES[`${z}:${A}`] || (z === 1 ? (A === 1 ? 'Protium' : A === 2 ? 'Deuterium' : A === 3 ? 'Tritium' : null) : null);
  const symbol = info ? info.symbol : 'n';
  const isotope = info ? `${A}${symbol}` : `${n}n`;
  const chargeSuffix = charge === 0 ? '' : (charge === 1 ? '⁺' : charge === -1 ? '⁻' : `${supNum(charge)}${charge > 0 ? '⁺' : '⁻'}`);
  const ionLabel = `${symbol}${chargeSuffix}`;
  const commonA = z >= 1 && z <= 118 ? COMMON_A[z] : null;
  const isCommon = commonA != null && A === commonA;

  const notes = [];
  // 1. identity / transmutation
  if (info) {
    notes.push({
      icon: '⚛', title: 'Nucleus',
      text: `${z} proton${z === 1 ? '' : 's'} + ${n} neutron${n === 1 ? '' : 's'} → ${isotope}${isotopeName ? ' · ' + isotopeName : ''} (mass number A=${A}). Protons define the element: ${z - 1 >= 1 ? `${z - 1} → ${elementInfo(z - 1).name}` : 'remove one → no element'}, ${z + 1 <= MAX_Z ? `${z + 1} → ${elementInfo(z + 1).name}` : '—'}.`,
    });
  } else {
    notes.push({
      icon: '⚛', title: 'Nucleus',
      text: `${n} neutron${n === 1 ? '' : 's'} and no protons → not a chemical element. Add a proton to create hydrogen (H).`,
    });
  }
  // 2. chemistry
  if (info) {
    notes.push({ icon: '⚗', title: el.predicted ? 'Predicted chemistry' : 'Chemistry', text: el.behavior.text + ` Common oxidation state: ${el.behavior.ox}.` });
  }
  // 3. electron / charge state
  if (charge === 0) {
    notes.push({
      icon: '⚡', title: 'Charge state',
      text: info ? `Neutral atom: ${e} electron${e === 1 ? '' : 's'} balance ${z} proton${z === 1 ? '' : 's'}. Net charge 0.` : 'No electrons.',
    });
  } else if (charge > 0) {
    const fam = info ? FAMILY_INFO[el.family] : null;
    let extra = '';
    if (fam?.commonIon === charge) extra = ` Matches the most common ionic charge of ${el.name} (${el.behavior.ox}).`;
    else if (fam) extra = ` ${el.name} usually shows ${el.behavior.ox}; ${charge === 1 && (el.family === 'noble' || el.family === 'halogen') ? 'removing an electron from a nearly-full or full shell costs a lot of energy — very reactive, strongly oxidising.' : 'an unusual charge for this element.'}`;
    notes.push({
      icon: '⚡', title: 'Charge state',
      text: `Cation ${ionLabel}: lost ${charge} electron${charge === 1 ? '' : 's'} → net charge +${charge} e.${extra}${charge > 6 ? ' Such a high charge is exotic and would tear electrons from nearby molecules.' : ''}`,
    });
  } else {
    const q = -charge;
    const fam = info ? FAMILY_INFO[el.family] : null;
    let extra = '';
    if (fam?.commonIon === charge) extra = ` Matches the common ${charge} anion of ${el.name}.`;
    else if (fam) extra = ` ${el.name} normally forms ${el.behavior.ox}; ${q > 4 ? 'this is an extremely electron-rich, exotic species.' : 'an unusual charge for this element.'}`;
    notes.push({
      icon: '⚡', title: 'Charge state',
      text: `Anion ${ionLabel}: gained ${q} electron${q === 1 ? '' : 's'} → net charge −${q} e.${extra}`,
    });
  }
  // 4. nuclear stability
  notes.push({ icon: stab.status === 'stable' ? '🛡' : '☢', title: stab.status === 'stable' ? 'Stability' : 'Decay behaviour', text: `${stab.note}${stab.status === 'stable' ? '' : ` Dominant mode: ${stab.mode}; half-life ${stab.halfLife}.`}` });
  if (neutrGap != null && neutrGap !== 0 && info) {
    notes.push({
      icon: '🎯', title: 'Nearest stable isotope',
      text: `${neutrGap > 0 ? 'Remove' : 'Add'} ${Math.abs(neutrGap)} neutron${Math.abs(neutrGap) === 1 ? '' : 's'} to reach the stable isotope ${z + n - neutrGap}${symbol} (${Math.abs(neutrGap)} neutron${Math.abs(neutrGap) === 1 ? '' : 's'} ${neutrGap > 0 ? 'fewer' : 'more'}).`,
    });
  }
  if (z > 118) {
    const island = n >= 176 && n <= 192 && z >= 110 && z <= 130;
    notes.push({
      icon: '🔬', title: 'Predicted element',
      text: `${el.name} (${el.symbol}) is element ${z} — never synthesised. IUPAC assigns systematic names until discovery is confirmed. Predicted: period ${el.period}, ${el.block}-block, ${el.phase}, atomic mass ≈ ${el.mass} u, density a few g/cm³ to 30+ g/cm³, oxidation ${el.behavior.ox}. ${island ? 'N ≈ 184 and Z ≈ 110–130 may sit in the predicted island of stability, where half-lives could reach seconds to minutes.' : 'It is expected to decay by α emission and spontaneous fission within milliseconds to seconds.'}`,
    });
  } else if (isCommon && info) {
    notes.push({ icon: '🌍', title: 'Natural occurrence', text: `${isotope} is the most abundant natural isotope of ${el.name}.` });
  }
  if (info && info.summary) notes.push({ icon: '📖', title: 'About the element', text: info.summary });
  // 9. how to make it — synthesis route, criteria and feasibility factors
  let synth = null;
  if (info) {
    try { synth = synthesisInfo({ z, n, e }); } catch (err) { console.warn('synthesisInfo failed', err); }
    if (synth) {
      notes.push({
        icon: synth.kindIcon, title: 'How to make it',
        text: `${synth.kindLabel} · difficulty ${synth.difficulty}/5. Feed: ${synth.feed}. Route: ${synth.route}.${synth.reaction ? ` Reaction: ${synth.reaction}.` : ''} Conditions: ${synth.conditions}. Scale: ${synth.qty}.`,
      });
    }
  }

  return {
    z, n, e, a: A, charge, totalE, shells,
    info, element: el, symbol, ionLabel, isotope, isotopeName, isotopeCommon: isCommon,
    shellText: shellText(shells),
    stability: stab, neutronGap: neutrGap,
    canBeNeutral: z >= 0,
    notes, synthesis: synth,
    estimatedStability: stab.label.includes('estimate') || !!stab.halfLife?.includes('estimate'),
    known,
  };
}

/* ------------------------------------------------------------------ */
/* 3D atom builder                                                     */
/* ------------------------------------------------------------------ */

function packCluster(n, R, minDist, rnd) {
  const pts = [];
  let guard = 0;
  while (pts.length < n && guard < n * 60) {
    guard++;
    const x = (rnd() * 2 - 1) * R, y = (rnd() * 2 - 1) * R, z = (rnd() * 2 - 1) * R;
    if (x * x + y * y + z * z > R * R) continue;
    let ok = true;
    for (const p of pts) {
      const dx = p[0] - x, dy = p[1] - y, dz = p[2] - z;
      if (dx * dx + dy * dy + dz * dz < minDist * minDist) { ok = false; break; }
    }
    if (ok) pts.push([x, y, z]);
  }
  return pts;
}

/**
 * Build the editable Bohr-style atom parts for (z, n, e). Every part carries
 * an `atom` metadata record { id, role, shell?, count?, z, n, e } so the app
 * can find it again and rebuild after any particle change.
 */
export function buildAtomModel({ z, n, e, atomId = null }) {
  z = clamp(z, 0, MAX_Z); n = clamp(n, 0, MAX_N); e = clamp(e, 0, MAX_E);
  const el = elementInfo(z);
  const shells = electronShells(z, e);
  const parts = [];
  let seed = 1000 + z * 977 + n * 131 + e * 17;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const meta = (role, extra = {}) => ({ id: atomId, role, z, n, e, ...extra });

  const pShown = Math.min(z, 20);
  const nShown = Math.min(n, 24);
  const nucleonR = 0.055;
  const R = 0.06 + Math.cbrt(Math.max(1, pShown + nShown)) * 0.05;
  const minDist = nucleonR * 1.55;

  if (z > 0) {
    const pPts = packCluster(pShown, R, minDist, rnd);
    parts.push({
      shape: 'compound', name: `Protons ×${z}`, material: 'emissive', color: '#ff5d6c', pos: [0, 0, 0], rot: [0, 0, 0],
      params: { parts: pPts.map((p) => ({ shape: 'lowSphere', params: { r: nucleonR }, pos: p })) },
      atom: meta('protons'),
    });
  }
  if (n > 0) {
    const nPts = packCluster(nShown, R, minDist, rnd);
    parts.push({
      shape: 'compound', name: `Neutrons ×${n}`, material: 'steel', color: '#6fa8ff', pos: [0, 0, 0], rot: [0, 0, 0],
      params: { parts: nPts.map((p) => ({ shape: 'lowSphere', params: { r: nucleonR }, pos: p })) },
      atom: meta('neutrons'),
    });
  }

  const tilt = [0.55, -0.95, 0.28, 1.15, -0.42, 0.82, -0.2, 0.4];
  shells.forEach((count, si) => {
    const radius = R * 1.25 + 0.15 + si * 0.13;
    const rot = [tilt[si % tilt.length], si * 0.55, 0];
    parts.push({
      shape: 'torus', params: { r: radius, t: 0.0045 }, pos: [0, 0, 0], rot, material: 'emissive', color: el.color,
      name: `Shell ${SHELL_NAMES[si] || si + 1} orbit`, atom: meta('orbit', { shell: si }),
    });
    const eParts = [];
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + si * 0.4;
      eParts.push({ shape: 'lowSphere', params: { r: 0.028 }, pos: [Math.cos(a) * radius, Math.sin(a) * radius, 0] });
    }
    parts.push({
      shape: 'compound', params: { parts: eParts }, pos: [0, 0, 0], rot, material: 'emissive', color: '#e9fbff',
      name: `Shell ${SHELL_NAMES[si] || si + 1} · ${count} e⁻`, atom: meta('electrons', { shell: si, count }),
    });
  });

  if (!parts.length) {
    parts.push({
      shape: 'lowSphere', params: { r: 0.04 }, pos: [0, 0, 0], name: 'Empty', material: 'matte', color: '#ffffff',
      atom: meta('empty'),
    });
  }
  return { parts, element: el, shells, counts: { z, n, e } };
}

/** Short label for an atom selected in the scene, e.g. "⁵⁶Fe²⁺" */
export function atomBadge(z, n, e) {
  const d = describeAtom({ z, n, e });
  if (d.z === 0) return `n×${n}`;
  return `${d.a}${d.symbol}${d.charge === 0 ? '' : d.ionLabel.slice(d.symbol.length)}`;
}
