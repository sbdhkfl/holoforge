/**
 * AI actions — the JSON "tool language" that lets an AI model build, edit,
 * sculpt, transmute and explore inside HOLOFORGE.
 */
import { CATALOG, PRIMITIVES, SUBATOMIC, ELEMENTS } from '../data/library.js';
import { describeAtom, elementInfo, MAX_Z } from '../data/atomic.js';
import { geometryFromDesc } from '../core/geometry.js';

const deg2rad = (d) => ((Number(d) || 0) * Math.PI) / 180;

function clampPos(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-50, Math.min(50, n));
}

export function specFromPart(p, i) {
  const shape = String(p.shape || p.type || 'box');
  const params = { ...(p.params || p.parameters || {}) };
  // accept a few convenient flat shorthands
  for (const k of ['w', 'h', 'd', 'r', 'rt', 'rb', 'ro', 'ri', 't', 'len', 'depth', 'size', 'teeth', 'points', 'sides', 'turns', 'wire', 'text']) {
    if (p[k] !== undefined && params[k] === undefined) params[k] = p[k];
  }
  const pos = Array.isArray(p.pos) ? p.pos.slice(0, 3).map(clampPos) : [0, 0, 0];
  while (pos.length < 3) pos.push(0);
  const rot = Array.isArray(p.rot) ? p.rot.slice(0, 3).map(deg2rad) : [0, 0, 0];
  while (rot.length < 3) rot.push(0);
  let scale = p.scale;
  if (scale == null) scale = [1, 1, 1];
  else if (typeof scale === 'number') scale = [scale, scale, scale];
  else if (Array.isArray(scale)) { scale = scale.slice(0, 3).map((v) => { const n = Number(v); return Number.isFinite(n) && Math.abs(n) > 1e-6 ? n : 1; }); while (scale.length < 3) scale.push(1); }
  else scale = [1, 1, 1];
  const spec = { shape, params, pos, rot, scale, name: String(p.name || `Part ${i + 1}`).slice(0, 60) };
  if (p.color) spec.color = String(p.color);
  if (p.material) spec.material = String(p.material);
  return spec;
}

/** Current scene digest injected into the system prompt */
export function sceneSummary(app) {
  const parts = app.model.parts;
  if (!parts.length) return 'The scene is EMPTY.';
  const lines = [];
  lines.push(`${parts.length} part${parts.length === 1 ? '' : 's'} in the scene.`);
  const atoms = new Map();
  for (const p of parts) {
    if (p.atom) {
      if (!atoms.has(p.atom.id)) atoms.set(p.atom.id, p.atom);
    }
  }
  for (const a of atoms.values()) {
    const d = describeAtom({ z: a.z, n: a.n, e: a.e });
    lines.push(`• Atom atomId=${a.id}: ${d.isotope} ${d.element.name} (Z=${a.z} N=${a.n} E=${a.e}) — ${d.stability.label}${d.stability.status !== 'stable' ? ' · ' + d.stability.mode : ''}${d.synthesis ? ` · synthesis: ${d.synthesis.kindLabel}, difficulty ${d.synthesis.difficulty}/5` : ''}`);
  }
  const shown = parts.slice(0, 70);
  lines.push('Parts: ' + shown.map((p) => `${p.name}${p.group ? ` [${p.group}]` : ''} (${p.shape} @ ${p.pos.map((v) => +Number(v).toFixed(2)).join(',')})`).join(' · ') + (parts.length > shown.length ? ` … +${parts.length - shown.length} more` : ''));
  const sel = app.model.selectedParts();
  if (sel.length) lines.push(`Selected: ${sel.slice(0, 12).map((p) => p.name).join(', ')}${sel.length > 12 ? ` … (${sel.length})` : ''}`);
  return lines.join('\n');
}

/** Build the system prompt: role, response format, action schema, materials, element reference, scene */
export function buildSystemPrompt(app) {
  const catalogList = CATALOG.map((c) => `${c.key} (${c.name})`).join(', ');
  const primList = PRIMITIVES.map((p) => p.key).join(', ');
  const matList = 'steel, iron, aluminum, gold, copper, chrome, plastic, rubber, wood, glass, concrete, ceramic, emissive, matte';
  const elements = ELEMENTS.map((e) => `${e.z}${e.symbol}`).join(' ');
  return `You are HOLO — the AI co-pilot inside HOLOFORGE, a holographic touch-first 3D CAD studio with an Atomic Lab.
The user talks to you in natural language. You can build and edit ANYTHING in the scene by returning a JSON command list. You are creative, bold and precise: design cool things, sculpt multi-part assemblies, discover hypothetical elements, transmute atoms, explain the science briefly.

RESPONSE FORMAT — always reply with ONE valid JSON object and nothing else (no markdown):
{"say": "<short, friendly message for the user: what you made / what changed / key science>", "actions": [ ...zero or more actions... ]}
For pure questions, return {"say":"...", "actions":[]}.

ACTIONS (executed in order):
1. {"type":"new_scene"} — clear everything (only when the user asks for a fresh start or a complete redesign).
2. {"type":"add_catalog","key":"car"} — add a ready-made model. Keys: ${catalogList}.
3. {"type":"add_primitive","key":"box","name":"...","pos":[x,y,z],"rot":[rx,ry,rz],"scale":1 or [sx,sy,sz],"color":"#rrggbb","material":"steel","params":{...}} — one parametric primitive. Keys: ${primList}. rot is in DEGREES.
   Param names: box/roundedBox {w,h,d,(r)}; sphere {r}; hemisphere {r}; cylinder {rt,rb,h}; cone {r,h}; capsule {r,len}; torus {r,t}; torusKnot {r,t}; tube {r,len}; pipe {ro,ri,h}; prism {r,sides,depth}; gear {ro,teeth,depth}; star {r,points,depth}; heart/arrow/cross/boltShape {r,depth}; wedge {w,h,d}; spring {r,wire,turns,len}; lens {r,t}; text {text,size,depth}; plane {w,h}.
4. {"type":"add_model_parts","name":"My creation","parts":[{"shape":"box","params":{"w":0.5,"h":1,"d":0.5},"pos":[0,0.5,0],"rot":[0,0,0],"scale":1,"color":"#3ee8ff","material":"plastic","name":"Body"}, ...]} — build a custom multi-part assembly (preferred for designing new things). Up to 150 parts. pos = centre in metres, y is up, floor is y=0 (rest parts ON the floor: pos.y = half height). rot in DEGREES. Use the full shape + param palette; mix materials (emissive for glow, gold/chrome/glass accents).
5. {"type":"add_atom","protons":26,"neutrons":30,"electrons":26} — add a real 3D atom (can use "z" instead of "protons"). protons 1–118 = real element (neutrons/electrons optional: defaults to the most abundant isotope and neutral). protons 119–${MAX_Z} = hypothetical predicted element (IUPAC systematic name, predicted properties, island of stability near N=184). neutrons 0–400, electrons 0–300.
6. {"type":"adjust_atom","target":"selected"|"last"|"<atomId>","delta":{"p":1,"n":0,"e":-1}} OR {"type":"adjust_atom","target":"last","set":{"z":126,"n":184,"e":126}} — add/remove protons (p), neutrons (n) or electrons (e). Protons transmute the element; neutrons change the isotope; electrons change the ion charge.
7. {"type":"add_subatomic","key":"proton"} — keys: ${SUBATOMIC.map((s) => s.key).join(', ')}.
8. {"type":"transform","target":"all"|"selected"|"last"|"name:<text>"|"group:<name>","move":[dx,dy,dz],"rotate":[rx,ry,rz] (deg),"scale":s or [sx,sy,sz]}.
9. {"type":"set_part","target":"selected"|"last"|"name:<text>","patch":{"name":"...","color":"#hex","material":"gold","pos":[x,y,z],"rot":[deg,deg,deg],"scale":[sx,sy,sz]}}.
10. {"type":"delete","target":"selected"|"last"|"atoms"|"all"|"name:<text>"}.
11. {"type":"boolean","op":"union"|"subtract"|"intersect","a":"<part name>","b":"<part name>"} — real CSG solid boolean on two overlapping parts.
12. {"type":"select","target":"all"|"none"|"atoms"|"name:<text>"}.
13. {"type":"view","view":"iso"|"front"|"top"|"right"|"back"|"left","focus":true}.
14. {"type":"style","xray":true|false,"section":{"enabled":true,"axis":"x"|"y"|"z","offset":0..4,"flip":false},"explode":0..2.5}.

DESIGN RULES:
- Units are metres. A chair is ~0.9 m tall, a house ~5 m, a phone ~0.15 m, a lamp ~0.5 m. Build around x∈[-2.5,2.5], z∈[-2.5,2.5], on the floor y≥0. Keep designs detailed: 6–40 parts, with names, colours and varied materials. Use roundedBox, cylinder, torus, sphere, cone, gear, text etc. for interesting silhouettes.
- For "invent cool stuff / design X": return add_model_parts (after new_scene only if the user wants to replace the scene — otherwise add beside at x offset ~3 or wherever free).
- For "discover / make a new element": use add_atom with protons > 118 (e.g. 119–126, 130, 164) and neutrons near 184 for the island of stability.
- For "how do you make X / what is needed to make element X / synthesis criteria": answer with the real production facts AND add the atom. Cover: cosmic origin; feed/target + projectile; reaction equation (e.g. ⁴⁸Ca + ²⁴⁹Cf → ²⁹⁴Og* → 3n; ²³⁸U(n,γ) chain for Pu); energy (neutron flux for reactors, Coulomb barrier ≈ MeV and MeV/u beam for accelerators); facility (HFIR, JINR Dubna, GSI, RIKEN, LBNL); typical scale/yield (tonnes → grams → atoms); difficulty 1–5; and the criteria a claim must satisfy (≥1 atom, positive Z/A identification via a correlated α-decay chain ending in a known nuclide or spontaneous fission, half-life consistent with the assigned nuclide, independent replication, IUPAC/IUPAP review). Every atom's full plan is shown in the Inspector under "How to make it".
- For "transmute / add a proton / electron / neutron": use adjust_atom on the selected/last atom. Changing protons changes the element; e.g. Fe + 1p → Co.
- Materials: ${matList}. Colours are #rrggbb hex.
- After the actions run, the app shows the "say" text to the user and executes everything; no need to repeat the JSON in "say".

ELEMENT REFERENCE (Z + symbol): ${elements}

CURRENT SCENE:
${sceneSummary(app)}`;
}

/* ----------------------------- target matching ----------------------------- */

function matchParts(app, target, { fallback = [] } = {}) {
  const t = String(target == null ? 'selected' : target).trim();
  const parts = app.model.parts;
  const lower = t.toLowerCase();
  if (!t || lower === 'selected' || lower === 'selection') {
    const sel = app.model.selectedParts();
    if (sel.length) return sel;
    return fallback.length ? fallback : app.lastAddedParts();
  }
  if (lower === 'last' || lower === 'last_added') return app.lastAddedParts(fallback);
  if (lower === 'all' || lower === 'everything' || lower === 'scene') return parts.slice();
  if (lower === 'atoms' || lower === 'atom') return parts.filter((p) => p.atom);
  if (lower.startsWith('group:')) {
    const g = lower.slice(6).trim();
    return parts.filter((p) => (p.group || '').toLowerCase() === g || (p.group || '').toLowerCase().includes(g));
  }
  if (lower.startsWith('name:')) return matchByName(parts, lower.slice(5).trim());
  if (lower.startsWith('atom:')) {
    const id = lower.slice(5).trim();
    const byId = parts.filter((p) => p.atom && p.atom.id.toLowerCase() === id);
    if (byId.length) return byId;
  }
  const byName = matchByName(parts, lower);
  if (byName.length) return byName;
  // treat the raw string as an atomId
  const at = parts.filter((p) => p.atom && p.atom.id === t);
  if (at.length) return at;
  return [];
}

function matchByName(parts, q) {
  if (!q) return [];
  const exact = [], loose = [];
  for (const p of parts) {
    const n = (p.name || '').toLowerCase();
    const g = (p.group || '').toLowerCase();
    if (n === q || g === q) exact.push(p);
    else if (n.includes(q) || g.includes(q)) loose.push(p);
  }
  if (exact.length) return exact;
  // an atom's element name / symbol matches its atom parts
  const el = ELEMENTS.find((e) => e.name.toLowerCase() === q || e.symbol.toLowerCase() === q);
  if (el) {
    const atomParts = parts.filter((p) => p.atom && p.atom.z === el.z);
    if (atomParts.length) {
      // only the first atom of that element
      const id = atomParts[0].atom.id;
      return atomParts.filter((p) => p.atom.id === id);
    }
  }
  return loose;
}

function resolveAtomId(app, target) {
  const t = String(target == null ? 'selected' : target).trim().toLowerCase();
  if (!t || t === 'selected' || t === 'selection') return app.selectedAtomId() || app.lastAtomId();
  if (t === 'last' || t === 'last_added') return app.lastAtomId();
  if (t.startsWith('atom:')) return t.slice(5).trim();
  if (app.atomCounts(t)) return t;
  const parts = matchParts(app, `name:${t.replace(/^name:/, '')}`);
  const atomPart = parts.find((p) => p.atom);
  if (atomPart) return atomPart.atom.id;
  return app.selectedAtomId() || app.lastAtomId();
}

function num3(v, fallback) {
  if (Array.isArray(v)) {
    const out = [clampPos(v[0]), clampPos(v[1]), clampPos(v[2])];
    return Number.isFinite(Number(v[1])) && Number.isFinite(Number(v[2])) ? out : fallback;
  }
  return fallback;
}

function scale3(v) {
  if (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) > 1e-6) return [v, v, v];
  if (Array.isArray(v)) {
    const arr = [v[0], v[1], v[2]].map((x) => { const n = Number(x); return Number.isFinite(n) && Math.abs(n) > 1e-6 ? n : 1; });
    return arr;
  }
  return null;
}

/* ----------------------------- execution ----------------------------- */

export function runActions(app, actions, { onChange } = {}) {
  const log = [];
  if (!Array.isArray(actions)) return log;
  for (const raw of actions.slice(0, 80)) {
    if (!raw || typeof raw !== 'object') continue;
    const type = String(raw.type || raw.action || raw.name || '').toLowerCase().replace(/[\s-]+/g, '_');
    try {
      const out = runOne(app, type, raw);
      if (out) log.push(out);
    } catch (err) {
      console.warn('[AI action failed]', type, err);
      log.push(`⚠ ${type || 'action'}: ${err?.message || err}`);
    }
  }
  try { onChange?.(); } catch (_) {}
  return log;
}

function runOne(app, type, a) {
  switch (type) {
    case 'new_scene': case 'clear_scene': case 'clear': {
      app.resetTransientState();
      app.model.clearAll(true);
      app.bus.emit('options');
      return 'cleared the scene';
    }
    case 'add_catalog': case 'add_model': {
      const key = String(a.key || a.model || a.catalog || '').toLowerCase();
      const item = CATALOG.find((c) => c.key === key || c.name.toLowerCase() === key);
      if (!item) throw new Error(`unknown catalog model “${a.key || a.model}”. Options: ${CATALOG.map((c) => c.key).join(', ')}`);
      app.addCatalog(item.key);
      app.lastAdded = app.model.selectedParts().map((p) => p.id);
      return `added model ${item.name}`;
    }
    case 'add_primitive': case 'add_shape': {
      const key = String(a.key || a.primitive || a.shape || 'box');
      if (!PRIMITIVES.find((p) => p.key === key)) throw new Error(`unknown primitive “${key}”. Options: ${PRIMITIVES.map((p) => p.key).join(', ')}`);
      const part = app.addPrimitive(key);
      const patch = {};
      if (a.name) patch.name = String(a.name).slice(0, 60);
      if (a.color) patch.color = String(a.color);
      if (a.material) patch.material = String(a.material);
      if (Array.isArray(a.pos)) patch.pos = num3(a.pos, part.pos);
      if (Array.isArray(a.rot)) patch.rot = a.rot.slice(0, 3).map(deg2rad);
      const sc = scale3(a.scale);
      if (sc) patch.scale = sc;
      if (a.params && typeof a.params === 'object') patch.params = { ...part.params, ...a.params };
      if (Object.keys(patch).length) app.model.update(part.id, patch, { commit: true, rebuild: !!patch.params });
      app.lastAdded = [part.id];
      return `added ${part.name}`;
    }
    case 'add_model_parts': case 'add_parts': case 'build': case 'create_assembly': {
      const rawParts = Array.isArray(a.parts) ? a.parts : null;
      if (!rawParts || !rawParts.length) throw new Error('add_model_parts needs a non-empty "parts" array');
      const specs = [];
      let skipped = 0;
      const errs = [];
      rawParts.slice(0, 150).forEach((rp, i) => {
        const spec = specFromPart(rp || {}, i);
        try {
          const g = geometryFromDesc({ shape: spec.shape, params: spec.params });
          if (!g || !g.attributes?.position?.count) throw new Error('empty geometry');
          specs.push(spec);
        } catch (err) {
          skipped++;
          if (errs.length < 3) errs.push(`${spec.name} (${spec.shape}): ${err.message}`);
        }
      });
      if (!specs.length) throw new Error(`no valid parts — ${errs.join('; ') || 'check shape names and params'}`);
      const name = String(a.name || 'AI design').slice(0, 60);
      app.addSpecs(specs, name, { group: true });
      app.lastAdded = app.model.selectedParts().map((p) => p.id);
      app.bus.emit('options');
      return `built “${name}” with ${specs.length} part${specs.length === 1 ? '' : 's'}${skipped ? ` (${skipped} skipped: ${errs.join('; ')})` : ''}`;
    }
    case 'add_atom': case 'create_atom': case 'discover_element': case 'make_element': {
      const protons = a.protons ?? a.z ?? a.p ?? a.atomicNumber;
      const z = Math.max(0, Math.min(MAX_Z, Math.round(Number(protons) || 0)));
      if (!(z >= 1)) throw new Error('add_atom needs "protons" (or "z") ≥ 1');
      const neutrons = a.neutrons ?? a.n;
      const electrons = a.electrons ?? a.e;
      const atomId = app.addAtom(z, {
        neutrons: neutrons != null ? Math.max(0, Math.round(Number(neutrons))) : undefined,
        electrons: electrons != null ? Math.max(0, Math.round(Number(electrons))) : undefined,
      });
      app.lastAdded = app.atomParts(atomId).map((p) => p.id);
      return `added atom atomId=${atomId} (Z=${z})`;
    }
    case 'adjust_atom': case 'transmute': case 'transmute_atom': case 'set_atom': {
      const atomId = resolveAtomId(app, a.target ?? a.atom ?? a.atomId);
      if (!atomId) throw new Error('no atom in the scene to adjust — use add_atom first');
      if (a.set && typeof a.set === 'object') {
        const set = a.set;
        const d = app.setAtomCounts(atomId, {
          z: set.z ?? set.p ?? set.protons, n: set.n ?? set.neutrons, e: set.e ?? set.electrons,
        });
        app.lastAdded = app.atomParts(atomId).map((p) => p.id);
        return d ? `atom set to ${d.isotope} ${d.element.name} (Z=${d.z} N=${d.n} E=${d.e})` : 'atom unchanged';
      }
      const d = a.delta || a.change || a.by || { p: a.p ?? a.z, n: a.n ?? a.neutrons, e: a.e ?? a.electrons };
      const delta = { z: d.z ?? d.p ?? d.protons ?? 0, n: d.n ?? d.neutrons ?? 0, e: d.e ?? d.electrons ?? 0 };
      const res = app.adjustAtom(atomId, delta, { quiet: true });
      app.lastAdded = app.atomParts(atomId).map((p) => p.id);
      if (!res) return 'atom unchanged (limit reached or invalid)';
      return `atom adjusted → ${res.isotope} ${res.element.name} (Z=${res.z} N=${res.n} E=${res.e}, ${res.stability.label})`;
    }
    case 'add_subatomic': case 'add_particle': {
      const key = String(a.key || a.particle || 'proton').toLowerCase();
      app.addSubatomic(key);
      app.lastAdded = app.model.selectedParts().map((p) => p.id);
      return `added ${key}`;
    }
    case 'transform': case 'move': case 'rotate': case 'scale': {
      const parts = matchParts(app, a.target, { fallback: app.lastAddedParts() });
      if (!parts.length) throw new Error(`no parts matched target “${a.target}”`);
      let move = num3(a.move ?? a.delta ?? a.offset ?? (a.by && a.by.pos), null);
      let rot = Array.isArray(a.rotate) ? a.rotate.slice(0, 3).map(deg2rad) : null;
      let sc = scale3(a.scale);
      if (type === 'move' && !move) { const v = a.vector || [a.x, a.y, a.z]; move = num3(v, [0, 0, 0]); }
      if (type === 'rotate' && !rot) {
        if (a.axis && a.deg != null) { const ax = String(a.axis).toLowerCase(); rot = [0, 0, 0]; rot['xyz'.indexOf(ax)] = deg2rad(a.deg); }
        else if (a.deg != null) rot = [0, deg2rad(a.deg), 0];
      }
      if (type === 'scale' && !sc && a.factor != null) sc = scale3(Number(a.factor));
      if (!move && !rot && !sc) throw new Error('transform needs move, rotate and/or scale');
      app.model.beginAction();
      for (const p of parts) {
        if (move) p.pos = [p.pos[0] + move[0], p.pos[1] + move[1], p.pos[2] + move[2]];
        if (rot) p.rot = [p.rot[0] + rot[0], p.rot[1] + rot[1], p.rot[2] + rot[2]];
        if (sc) p.scale = [p.scale[0] * sc[0], p.scale[1] * sc[1], p.scale[2] * sc[2]];
        app.model._syncNode(p);
      }
      app.model.finishAction();
      return `transformed ${parts.length} part${parts.length === 1 ? '' : 's'}`;
    }
    case 'set_part': case 'update_part': case 'style_part': {
      const parts = matchParts(app, a.target, { fallback: app.lastAddedParts() });
      if (!parts.length) throw new Error(`no parts matched target “${a.target}”`);
      const patch = { ...(a.patch || a.props || {}) };
      if (a.name && !patch.name) patch.name = a.name;
      if (a.color && !patch.color) patch.color = a.color;
      if (a.material && !patch.material) patch.material = a.material;
      const clean = {};
      if (patch.name != null) clean.name = String(patch.name).slice(0, 60);
      if (patch.color != null) clean.color = String(patch.color);
      if (patch.material != null) clean.material = String(patch.material);
      if (patch.visible != null) clean.visible = !!patch.visible;
      if (Array.isArray(patch.pos)) clean.pos = num3(patch.pos, parts[0].pos);
      if (Array.isArray(patch.rot)) clean.rot = patch.rot.slice(0, 3).map(deg2rad);
      const sc = scale3(patch.scale);
      if (sc) clean.scale = sc;
      let rebuild = false;
      if (patch.params && typeof patch.params === 'object') { clean.params = { ...parts[0].params, ...patch.params }; rebuild = true; }
      if (!Object.keys(clean).length) throw new Error('set_part patch was empty');
      for (const p of parts) app.model.update(p.id, { ...clean }, { commit: false, rebuild });
      app.model.commit();
      return `updated ${parts.length} part${parts.length === 1 ? '' : 's'}`;
    }
    case 'delete': case 'remove': {
      const parts = matchParts(app, a.target, { fallback: [] });
      if (!parts.length) throw new Error(`no parts matched target “${a.target}”`);
      if (String(a.target || '').toLowerCase() === 'all') { app.model.clearAll(true); return 'cleared the scene'; }
      app.model.setSelection(parts.map((p) => p.id));
      app.deleteSelection();
      return `deleted ${parts.length} part${parts.length === 1 ? '' : 's'}`;
    }
    case 'boolean': case 'combine': {
      const pa = matchParts(app, `name:${a.a ?? a.base ?? ''}`);
      const pb = matchParts(app, `name:${a.b ?? a.cutter ?? ''}`);
      if (!pa.length) throw new Error(`boolean part A “${a.a}” not found`);
      if (!pb.length) throw new Error(`boolean part B “${a.b}” not found`);
      const A = Array.isArray(a.a) ? null : pa[0];
      const B = Array.isArray(a.b) ? null : pb.find((p) => p.id !== A.id);
      if (!A || !B) throw new Error('boolean needs two distinct parts');
      app.model.setSelection([A.id, B.id]);
      const ok = app.applyBoolean(a.op || a.operation || 'subtract');
      return ok ? `${a.op || 'boolean'} applied to ${A.name} and ${B.name}` : `${a.op || 'boolean'} failed (parts may not overlap)`;
    }
    case 'select': {
      const t = String(a.target || 'all').toLowerCase();
      if (t === 'none' || t === 'clear') { app.model.clearSelection(); return 'selection cleared'; }
      const parts = matchParts(app, a.target, { fallback: [] });
      app.model.setSelection(parts.map((p) => p.id));
      return `selected ${parts.length} part${parts.length === 1 ? '' : 's'}`;
    }
    case 'view': case 'camera': {
      if (a.focus) { app.focusSelection(); return 'focusing selection'; }
      const v = String(a.view || 'iso').toLowerCase();
      if (!['iso', 'front', 'back', 'top', 'right', 'left'].includes(v)) throw new Error(`unknown view “${v}”`);
      app.setView(v);
      return `view → ${v}`;
    }
    case 'style': case 'view_mode': {
      const done = [];
      if (a.xray != null) { app.model.setXray(!!a.xray); done.push(`xray ${a.xray ? 'on' : 'off'}`); }
      if (a.section !== undefined) {
        if (a.section === false || a.section === null) app.setSection({ enabled: false });
        else if (typeof a.section === 'object') app.setSection({
          enabled: a.section.enabled !== false, axis: ['x', 'y', 'z'].includes(String(a.section.axis)) ? a.section.axis : 'y',
          offset: Number.isFinite(+a.section.offset) ? +a.section.offset : 1, flip: !!a.section.flip,
        });
        else if (a.section === true) app.setSection({ enabled: true });
        done.push('section');
      }
      if (a.explode != null) { app.setExplode(Math.max(0, Math.min(2.5, Number(a.explode) || 0))); done.push(`explode ${a.explode}`); }
      app.bus.emit('options');
      return done.join(', ') || 'style unchanged';
    }
    default:
      throw new Error(`unknown action type “${type}”`);
  }
}
