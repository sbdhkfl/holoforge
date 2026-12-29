import * as THREE from 'three';
import { Viewport } from './core/viewport.js';
import { Model, on } from './core/state.js';
import { Gizmo } from './tools/gizmo.js';
import { PointerController } from './tools/controller.js';
import { applyBooleanToSelection } from './tools/boolean.js';
import { geometryFromDesc, extrudePoints, geometryStats } from './core/geometry.js';
import { CATALOG, buildCatalogItem, buildPrimitive, buildSubatomic, PRIMITIVES, ELEMENTS, SUBATOMIC } from './data/library.js';
import {
  buildAtomModel, describeAtom, elementInfo, defaultAtomCounts, clampCounts,
  neutronGapToStable, stabiliseNeutrons, MAX_Z, MAX_N, MAX_E,
} from './data/atomic.js';
import { MATERIALS, COLOR_SWATCHES, DENSITY } from './core/materials.js';
import { worldToScreen, round, uid } from './core/util.js';
import * as IO from './core/io.js';

export class Emitter {
  constructor() { this.map = new Map(); }
  on(evt, fn) {
    if (!this.map.has(evt)) this.map.set(evt, new Set());
    this.map.get(evt).add(fn);
    return () => this.map.get(evt)?.delete(fn);
  }
  emit(evt, payload) {
    this.map.get(evt)?.forEach((fn) => {
      try { fn(payload); } catch (e) { console.error(e); }
    });
  }
}

const HINTS = {
  select: 'Tap a part to inspect · drag to orbit · two fingers pinch / pan · long-press to multi-select · double-tap to focus',
  move: 'Drag the coloured arrows or squares to move · tap another part to switch · Shift disables snapping',
  rotate: 'Drag a coloured ring to rotate on that axis · white ring rotates on screen axis · snaps to 15°',
  scale: 'Drag an axis handle to stretch · drag the white cube for uniform scale',
  add: 'Tap a surface or the floor to place the held part · choose another shape in the right panel',
  paint: 'Pick a material & colour on the right, then tap parts to paint them',
  delete: 'Tap any part to remove it · undo with Ctrl+Z',
  boolean: 'Tap parts to pick A then B (A is the base) · choose Union, Cut or Intersect on the right',
  draw: 'Tap a face or floor to start · tap points or drag freehand · Finish extrudes the profile',
  sketch: 'Tap on the floor plane to add points · Finish extrudes upward · drag to orbit',
  measure: 'Tap two surfaces or points to measure the distance between them',
  clone: 'Tap a part to clone it',
};

export class App {
  constructor(canvas) {
    this.bus = new Emitter();
    this.vp = new Viewport(canvas);
    this.model = new Model(this.vp);
    this.gizmo = new Gizmo();
    this.vp.scene.add(this.gizmo.root);

    this.tool = 'select';
    this.projectName = 'Untitled Build';
    this.opts = { snap: true, booleanOp: 'subtract', extrudeHeight: 0.2, selectedOnlyExport: false };
    this.brush = { material: 'steel', color: '#b9c6d0' };
    this.addShape = buildPrimitive('box');
    this.explode = 0;
    this.lastAdded = []; // ids created by the most recent add action (AI targets “last”)

    // helpers for draw / measure / sketch
    this.drawGroup = new THREE.Group();
    this.measureGroup = new THREE.Group();
    this.vp.scene.add(this.drawGroup, this.measureGroup);
    this.labelsEl = document.createElement('div');
    this.labelsEl.id = 'overlay-labels';
    document.getElementById('app').appendChild(this.labelsEl);
    this._initOverlay();

    this.resetTransientState();

    // model events → UI bus
    on('selection', () => {
      this.model.refreshSelectionVisuals();
      this.bus.emit('selection');
    });
    on('model', () => { this.bus.emit('model'); this.updateStatusInfo(); });
    on('history', () => this.bus.emit('history'));

    this.controller = new PointerController(this);
    this.vp.controls.addEventListener('start', () => { this.vp.gizmoInteracting = true; });
    this._bindKeys();

    this.tick = this.tick.bind(this);
  }

  /* ================================================================== */
  /* transient state                                                     */
  /* ================================================================== */

  resetTransientState() {
    this.draw = { active: false, points: [], plane: null, u: null, v: null, normal: null, origin: null };
    this.sketch = { points: [] };
    this.measure = { pts: [], labels: [] };
    this.clearMeasureVisuals();
    this.updateDrawVisuals();
    this.explode = 0;
    this.model?.setExplode(0);
    this.exitSketch(true);
    if (this.labelsEl) this.labelsEl.innerHTML = '';
  }

  toast(msg, kind = '') {
    const host = document.getElementById('toasts');
    if (!host) return;
    const t = document.createElement('div');
    t.className = `toast ${kind}`;
    t.textContent = msg;
    host.appendChild(t);
    while (host.children.length > 3) host.firstChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, 2600);
  }

  /* ================================================================== */
  /* tools                                                               */
  /* ================================================================== */

  setTool(name) {
    if (name === 'clone') { this.cloneSelection(); return; }
    if (name === this.tool) return;
    if (this.tool === 'sketch') this.exitSketch();
    if (this.tool === 'draw') this.cancelDraw(true);
    this.tool = name;
    if (name === 'sketch') this.enterSketch();
    if (name === 'boolean' && this.model.selection.size === 0) {
      // keep empty; user picks parts
    }
    this.bus.emit('tool', name);
    this.bus.emit('options');
    this.updateStatusInfo();
  }

  setOpt(key, value) {
    this.opts[key] = value;
    this.bus.emit('options');
  }

  updateStatusInfo() {
    const modeEl = document.getElementById('stat-mode');
    const hintEl = document.getElementById('stat-hint');
    const infoEl = document.getElementById('stat-info');
    if (modeEl) modeEl.textContent = this.tool.toUpperCase();
    if (hintEl) hintEl.textContent = HINTS[this.tool] || '';
    if (infoEl) {
      const s = this.model.stats();
      infoEl.textContent = `${s.parts} part${s.parts === 1 ? '' : 's'} · ${(s.tris / 1000).toFixed(1)}k tris`;
    }
  }

  /* ================================================================== */
  /* picking                                                             */
  /* ================================================================== */

  hitPart(ray) {
    const meshes = [];
    for (const rec of this.model.partMap.values()) if (rec.mesh.visible) meshes.push(rec.mesh);
    if (!meshes.length) return null;
    const hits = ray.intersectObjects(meshes, false);
    return hits.length ? hits[0] : null;
  }

  hitGround(ray, y = 0) {
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y);
    const p = ray.ray.intersectPlane(plane, new THREE.Vector3());
    if (!p) return null;
    if (Math.abs(ray.ray.direction.y) < 1e-5) return null;
    return p;
  }

  faceNormalWorld(hit) {
    const n = hit.face ? hit.face.normal.clone() : new THREE.Vector3(0, 1, 0);
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld);
    n.applyMatrix3(normalMatrix).normalize();
    // face the camera
    const camDir = new THREE.Vector3();
    this.vp.camera.getWorldDirection(camDir);
    if (n.dot(camDir) > 0) n.negate();
    return n;
  }

  /** Generic surface hit: part first, floor second. Returns {point, normal, partId?} */
  surfaceHit(ray, floor = true) {
    const hit = this.hitPart(ray);
    if (hit) return { point: hit.point.clone(), normal: this.faceNormalWorld(hit), partId: hit.object.userData.partId };
    if (floor) {
      const p = this.hitGround(ray);
      if (p) return { point: p, normal: new THREE.Vector3(0, 1, 0) };
    }
    return null;
  }

  /* ================================================================== */
  /* selection                                                           */
  /* ================================================================== */

  toggleSelect(id) {
    this.model.toggleSelection(id);
    const n = this.model.selection.size;
    if (n > 1) this.toast(`${n} parts selected — long-press more, or use Combine / Group`, 'ok');
  }

  focusSelection() {
    const box = this.model.selection.size ? this.model.selectionBox() : this.model.totalBox();
    if (box.isEmpty()) { this.vp.setView('iso'); return; }
    this.vp.frameBox(box, 480);
  }

  setView(name) { this.vp.setView(name); }

  /* ================================================================== */
  /* adding things                                                       */
  /* ================================================================== */

  findSpawnPoint(w, d) {
    const t = this.vp.controls.target;
    const boxes = this.model.parts.map((p) => this.model.worldBoxOf(p.id)).filter(Boolean);
    const baseX = Math.round(t.x * 2) / 2, baseZ = Math.round(t.z * 2) / 2;
    const stepX = Math.max(w, 0.25) + 0.35, stepZ = Math.max(d, 0.25) + 0.35;
    const offsets = [[0, 0]];
    for (let r = 1; r <= 6; r++) {
      for (const [ox, oz] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        offsets.push([ox * r, oz * r]);
      }
    }
    for (const [ox, oz] of offsets) {
      const x = round(baseX + ox * stepX, 2), z = round(baseZ + oz * stepZ, 2);
      const cand = new THREE.Box3(new THREE.Vector3(x - w / 2 - 0.05, -0.001, z - d / 2 - 0.05), new THREE.Vector3(x + w / 2 + 0.05, 0.4, z + d / 2 + 0.05));
      // flatten candidate in Y: test XZ overlap against each existing part's box
      let clash = false;
      for (const b of boxes) {
        if (cand.max.x < b.min.x || cand.min.x > b.max.x) continue;
        if (cand.max.z < b.min.z || cand.min.z > b.max.z) continue;
        clash = true; break;
      }
      if (!clash) return [x, z];
    }
    return [baseX, baseZ];
  }

  measurePartsBox(parts) {
    const box = new THREE.Box3();
    for (const s of parts) {
      const g = geometryFromDesc({ shape: s.shape, params: s.params || {} });
      if (!g.boundingBox) g.computeBoundingBox();
      const b = g.boundingBox.clone();
      const sc = s.scale || [1, 1, 1];
      b.min.multiply(new THREE.Vector3(...sc)); b.max.multiply(new THREE.Vector3(...sc));
      const pos = s.pos || [0, 0, 0];
      b.translate(new THREE.Vector3(...pos));
      box.union(b);
    }
    return box;
  }

  addSpecs(parts, name, { group = true, frame = true } = {}) {
    if (!parts.length) return [];
    const box = this.measurePartsBox(parts);
    const size = box.getSize(new THREE.Vector3());
    const [sx, sz] = this.findSpawnPoint(size.x, size.z);
    const dx = sx - (box.min.x + box.max.x) / 2;
    const dz = sz - (box.min.z + box.max.z) / 2;
    const shifted = parts.map((s) => ({ ...s, pos: [s.pos[0] + dx, s.pos[1], s.pos[2] + dz] }));
    const created = this.model.addParts(shifted, { select: true, name: group ? name : null, commit: true });
    this.lastAdded = created.map((c) => c.id);
    this.toast(`Added ${name} · ${created.length} part${created.length === 1 ? '' : 's'}`, 'ok');
    if (frame) {
      const selBox = this.model.selectionBox();
      if (!selBox.isEmpty()) this.vp.frameBox(selBox, 620);
    }
    return created;
  }

  addCatalog(key) {
    const item = buildCatalogItem(key);
    if (!item.parts.length) return;
    this.addSpecs(item.parts, item.name, { group: true });
    this.bus.emit('options');
  }

  addAtom(z, opts = {}) {
    z = Math.max(0, Math.min(MAX_Z, Math.round(z)));
    const base = defaultAtomCounts(z);
    const counts = clampCounts({ z, n: opts.neutrons ?? base.n, e: opts.electrons ?? base.e });
    const atomId = uid('a');
    const atom = buildAtomModel({ ...counts, atomId });
    // centre the atom model around its local origin, then drop on the floor
    const box = this.measurePartsBox(atom.parts);
    const c = box.getCenter(new THREE.Vector3());
    const grounded = atom.parts.map((s) => ({ ...s, pos: [s.pos[0] - c.x, s.pos[1] - c.y + (box.max.y - box.min.y) / 2, s.pos[2] - c.z] }));
    const groupName = this.uniqueGroupName(`${atom.element.name} atom`);
    for (const s of grounded) s.group = groupName;
    this.addSpecs(grounded, groupName, { group: true });
    const d = describeAtom(counts);
    this.toast(`⚛ ${d.isotope} — ${d.element.name} · ${d.stability.label}`, 'ok');
    this.bus.emit('selection');
    return atomId;
  }

  /** Unique group name for an atom, avoiding collisions with existing atoms/assemblies */
  uniqueGroupName(base, exclude = null) {
    const used = new Set();
    for (const p of this.model.parts) if (p.group && p.group !== exclude) used.add(p.group);
    if (!used.has(base)) return base;
    let k = 2;
    while (used.has(`${base} ${k}`) && k < 9999) k++;
    return `${base} ${k}`;
  }

  /* ================================================================== */
  /* Atomic Lab — add / remove protons, neutrons & electrons             */
  /* ================================================================== */

  atomParts(atomId) { return this.model.parts.filter((p) => p.atom && p.atom.id === atomId); }

  atomCounts(atomId) {
    const ps = this.atomParts(atomId);
    if (!ps.length) return null;
    const a = ps[0].atom;
    return { z: a.z ?? 0, n: a.n ?? 0, e: a.e ?? 0 };
  }

  /** Id of the atom that owns the current selection (last selected atom part wins) */
  selectedAtomId() {
    const sel = this.model.selectedParts();
    for (let i = sel.length - 1; i >= 0; i--) if (sel[i].atom) return sel[i].atom.id;
    return null;
  }

  lastAtomId() {
    for (let i = this.model.parts.length - 1; i >= 0; i--) if (this.model.parts[i].atom) return this.model.parts[i].atom.id;
    return null;
  }

  /**
   * Change the proton / neutron / electron count of an atom by any delta.
   * delta = { z, n, e } (or p for protons). Positive adds, negative removes.
   */
  adjustAtom(atomId, delta = {}, opts = {}) {
    const cur = this.atomCounts(atomId);
    if (!cur) { this.toast('That atom no longer exists', 'warn'); return null; }
    const dz = (delta.z || delta.p || 0), dn = (delta.n || 0), de = (delta.e || 0);
    const want = { z: cur.z + dz, n: cur.n + dn, e: cur.e + de };
    const next = clampCounts(want);
    let clamped = '';
    if (next.z !== want.z) clamped = `protons are limited to 0–${MAX_Z}`;
    else if (next.n !== want.n) clamped = `neutrons are limited to 0–${MAX_N}`;
    else if (next.e !== want.e) clamped = `electrons are limited to 0–${MAX_E}`;
    if (next.z === cur.z && next.n === cur.n && next.e === cur.e) {
      this.toast(clamped || 'Nothing to change', 'warn');
      return null;
    }
    if (next.z === 0 && next.n === 0) {
      this.toast('An atom needs at least one proton or neutron', 'warn');
      return null;
    }
    if (clamped) this.toast(`Limit reached — ${clamped}`, 'warn');
    return this.rebuildAtom(atomId, next, { prev: cur, commit: opts.commit !== false, quiet: opts.quiet, viaDelete: opts.viaDelete });
  }

  /** Jump straight to exact counts (used by AI actions & tests) */
  setAtomCounts(atomId, counts, opts = {}) {
    const cur = this.atomCounts(atomId);
    if (!cur) return null;
    const want = { z: counts.z ?? cur.z, n: counts.n ?? cur.n, e: counts.e ?? cur.e };
    const next = clampCounts(want);
    if (next.z === 0 && next.n === 0) { this.toast('An atom needs at least one proton or neutron', 'warn'); return null; }
    if (next.z === cur.z && next.n === cur.n && next.e === cur.e) return describeAtom(next);
    return this.rebuildAtom(atomId, next, { prev: cur, commit: opts.commit !== false, quiet: opts.quiet });
  }

  /** Move an atom's neutron count to the nearest stable isotope of its element (if it has one) */
  stabiliseAtom(atomId) {
    const cur = this.atomCounts(atomId);
    if (!cur) return;
    if (cur.z === 0 || cur.z > 83 || [43, 61].includes(cur.z)) {
      this.toast(`${elementInfo(cur.z).name} has no stable isotope — try changing the proton count or watch it decay`, 'warn');
      return;
    }
    const target = stabiliseNeutrons(cur.z, cur.n);
    if (target === cur.n) { this.toast(`${describeAtom(cur).isotope} is already stable`, 'ok'); return; }
    this.rebuildAtom(atomId, { z: cur.z, n: target, e: cur.e }, { prev: cur, reason: 'stabilise' });
  }

  /** Rebuild an atom's 3D parts for new counts, keeping its centre and group. */
  rebuildAtom(atomId, counts, opts = {}) {
    const parts = this.atomParts(atomId);
    if (!parts.length) return null;
    const next = clampCounts(counts);
    if (next.z === 0 && next.n === 0) return null;
    const prev = opts.prev || this.atomCounts(atomId);
    const oldBox = this.measurePartsBox(parts);
    const center = oldBox.getCenter(new THREE.Vector3());
    const oldGroup = parts[0].group || null;
    const el = elementInfo(next.z);
    const built = buildAtomModel({ ...next, atomId });
    const nb = this.measurePartsBox(built.parts);
    const nc = nb.getCenter(new THREE.Vector3());
    const dx = center.x - nc.x, dy = center.y - nc.y, dz = center.z - nc.z;
    const groupName = this.uniqueGroupName(`${el.name} atom`, oldGroup);
    const specs = built.parts.map((s) => ({ ...s, pos: [s.pos[0] + dx, s.pos[1] + dy, s.pos[2] + dz], group: groupName }));
    const ids = parts.map((p) => p.id);
    const created = this.model.replaceParts(ids, specs, { select: true, group: groupName, commit: false });
    this.model.setSelection(created.map((c) => c.id));
    if (opts.commit !== false) this.model.commit();
    const d = describeAtom(next);
    if (!opts.quiet) {
      this.toast(this.atomChangeMessage(prev, next, d), opts.viaDelete ? '' : 'ok');
      try { navigator.vibrate?.(6); } catch (_) {}
    }
    this.bus.emit('selection');
    this.bus.emit('options');
    return d;
  }

  atomChangeMessage(prev, next, d) {
    const bits = [];
    const dz = next.z - prev.z, dn = next.n - prev.n, de = next.e - prev.e;
    if (dz) {
      const from = prev.z === 0 ? 'neutrons' : elementInfo(prev.z).name;
      bits.push(`Z ${prev.z} → ${next.z}: ${from} ${dz > 0 ? 'transmuted into' : 'became'} ${d.element.name}${d.element.predicted ? ' (predicted new element)' : ''}`);
    }
    if (dn) {
      const stab = d.stability;
      bits.push(`${Math.abs(dn)} neutron${Math.abs(dn) === 1 ? '' : 's'} ${dn > 0 ? 'added' : 'removed'} → ${d.isotope}${d.isotopeName ? ' ' + d.isotopeName : ''} · ${stab.label}${stab.status === 'stable' ? '' : ` · ${stab.mode} · ${stab.halfLife}`}`);
    }
    if (de) {
      bits.push(`${Math.abs(de)} electron${Math.abs(de) === 1 ? '' : 's'} ${de > 0 ? 'added' : 'removed'} → ${d.charge === 0 ? 'neutral ' + d.symbol : 'ion ' + d.ionLabel + ' (charge ' + (d.charge > 0 ? '+' : '') + d.charge + ')'}`);
    }
    if (!bits.length && prev.z === next.z) bits.push(`${describeAtom(next).isotope}`);
    return '⚛ ' + bits.join(' · ');
  }

  addSubatomic(key) {
    const model = buildSubatomic(key);
    if (!model.parts.length) return;
    const box = this.measurePartsBox(model.parts);
    const c = box.getCenter(new THREE.Vector3());
    const grounded = model.parts.map((s) => ({ ...s, pos: [s.pos[0] - c.x, s.pos[1] - c.y + (box.max.y - box.min.y) / 2, s.pos[2] - c.z] }));
    this.addSpecs(grounded, model.name, { group: true });
  }

  addPrimitive(key) {
    const spec = buildPrimitive(key);
    if (!spec) return;
    const g = geometryFromDesc({ shape: spec.shape, params: spec.params });
    if (!g.boundingBox) g.computeBoundingBox();
    const size = g.boundingBox.getSize(new THREE.Vector3());
    const [x, z] = this.findSpawnPoint(size.x, size.z);
    spec.pos = [x, -g.boundingBox.min.y, z];
    spec.scale = [1, 1, 1];
    spec.rot = [0, 0, 0];
    const part = this.model.addPart(spec, { select: true, commit: true });
    this.lastAdded = [part.id];
    this.toast(`Added ${spec.name} — drag the arrows to move it, or sculpt its size on the right`, 'ok');
    return part;
  }

  /** Parts created by the most recent add action (falls back to selection, then the last part) */
  lastAddedParts(fallback = []) {
    const ids = new Set(this.lastAdded || []);
    const parts = this.model.parts.filter((p) => ids.has(p.id));
    if (parts.length) return parts;
    if (fallback && fallback.length) return fallback;
    const sel = this.model.selectedParts();
    if (sel.length) return sel;
    const last = this.model.parts[this.model.parts.length - 1];
    return last ? [last] : [];
  }

  /** Add tool: place the held shape onto the tapped surface, aligned to its normal */
  addAtRay(ray, e) {
    const hit = this.surfaceHit(ray);
    if (!hit) { this.toast('Aim at a surface or the floor to place the part', 'warn'); return; }
    const spec = { ...this.addShape, params: { ...this.addShape.params } };
    const g = geometryFromDesc({ shape: spec.shape, params: spec.params });
    if (!g.boundingBox) g.computeBoundingBox();
    const halfY = (g.boundingBox.max.y - g.boundingBox.min.y) / 2;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), hit.normal);
    const eul = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    const pos = hit.point.clone().addScaledVector(hit.normal, halfY + 0.002);
    if (this.opts.snap) {
      // snap position on the tangent plane to 5 cm grid when the surface is axis-aligned
      pos.x = Math.round(pos.x / 0.05) * 0.05;
      pos.z = Math.round(pos.z / 0.05) * 0.05;
      if (Math.abs(hit.normal.y) < 0.99) pos.y = Math.round(pos.y / 0.05) * 0.05;
    }
    spec.pos = pos.toArray();
    spec.rot = eul.toArray();
    if (hit.normal.y > 0.99) { spec.rot = [0, 0, 0]; }
    const part = this.model.addPart(spec, { select: true, commit: true });
    this.toast(`Placed ${part.name}`, 'ok');
  }

  /* ================================================================== */
  /* editing actions                                                     */
  /* ================================================================== */

  applyMaterialToSelection(materialKey, color) {
    const parts = this.model.selectedParts();
    this.brush = { material: materialKey, color: color || this.brush.color };
    if (!parts.length) return;
    for (const p of parts) {
      p.material = materialKey;
      p.color = color || MATERIALS[materialKey]?.color || p.color;
      this.model._syncNode(p);
    }
    this.model.commit();
  }

  paintPart(id) {
    const p = this.model.get(id);
    if (!p) return;
    p.material = this.brush.material;
    p.color = this.brush.color;
    this.model._syncNode(p);
    this.model.commit();
    this.bus.emit('selection');
    try { navigator.vibrate?.(8); } catch (_) {}
  }

  deletePart(id) {
    const p = this.model.get(id);
    if (!p) return;
    if (p.atom) { this._atomAwareDelete([id]); return; }
    this.model.remove([id], { commit: true });
    this.toast(`Removed ${p.name}`, '');
  }

  deleteSelection() {
    const sel = Array.from(this.model.selection);
    if (!sel.length) { this.toast('Select a part first', 'warn'); return; }
    this._atomAwareDelete(sel);
  }

  /**
   * Delete parts — but when they belong to an atom, deleting a particle part
   * removes ONE subatomic particle (protons / neutrons / electrons) and the
   * atom is rebuilt for the new counts, transmuting the element if protons change.
   * Selecting every part of an atom deletes the whole atom.
   */
  _atomAwareDelete(ids) {
    const selected = ids.map((id) => this.model.get(id)).filter(Boolean);
    if (!selected.length) return;
    const byAtom = new Map();
    const plain = [];
    for (const p of selected) {
      if (p.atom) {
        if (!byAtom.has(p.atom.id)) byAtom.set(p.atom.id, []);
        byAtom.get(p.atom.id).push(p);
      } else plain.push(p);
    }
    const removeIds = plain.map((p) => p.id);
    const partial = [];
    let wholeAtoms = 0;
    for (const [atomId, sel] of byAtom) {
      const all = this.atomParts(atomId);
      if (sel.length >= all.length) { wholeAtoms++; removeIds.push(...all.map((p) => p.id)); continue; }
      let dz = 0, dn = 0, de = 0;
      for (const p of sel) {
        const role = p.atom.role;
        if (role === 'protons') dz -= 1;
        else if (role === 'neutrons') dn -= 1;
        else if (role === 'electrons') de -= 1;
      }
      if (!dz && !dn && !de) { removeIds.push(...sel.map((p) => p.id)); continue; }
      const a = all[0].atom;
      const next = clampCounts({ z: Math.max(0, a.z + dz), n: Math.max(0, a.n + dn), e: Math.max(0, a.e + de) });
      if (next.z === 0 && next.n === 0) { this.toast('An atom needs at least one proton or neutron', 'warn'); continue; }
      partial.push({ atomId, next });
    }
    if (!removeIds.length && !partial.length) return;
    if (removeIds.length) this.model.remove(removeIds, { commit: false });
    let rebuilt = 0;
    for (const ch of partial) {
      const d = this.rebuildAtom(ch.atomId, ch.next, { commit: false, viaDelete: true });
      if (d) rebuilt++;
    }
    this.model.commit();
    if (rebuilt) return; // rebuildAtom already described the transmutation
    if (wholeAtoms) this.toast(`Removed ${wholeAtoms} atom${wholeAtoms === 1 ? '' : 's'} — Ctrl+Z to undo`, '');
    else this.toast(`Removed ${plain.length} part${plain.length === 1 ? '' : 's'} — Ctrl+Z to undo`, '');
  }

  cloneSelection() {
    const ids = Array.from(this.model.selection).map((id) => this.model.get(id)).filter(Boolean);
    if (!ids.length) { this.toast('Select something first, then clone it', 'warn'); return; }
    // one undo step for the whole clone
    this.model.beginAction();
    const created = this.model.duplicate(Array.from(this.model.selection), [0.12, 0, 0.12]);
    this.model.finishAction();
    void created;
    if (this.tool === 'select' || this.tool === 'clone') this.setTool('move');
    else this.bus.emit('tool', this.tool);
    this.toast(`Cloned ${ids.length} part${ids.length === 1 ? '' : 's'}`, 'ok');
  }

  applyBoolean(op) {
    const ids = Array.from(this.model.selection);
    const res = applyBooleanToSelection(this.model, op || this.opts.booleanOp, ids);
    this.toast(res.message, res.ok ? 'ok' : 'warn');
    if (res.ok) {
      this.bus.emit('selection');
      this.bus.emit('options');
    }
    return res.ok;
  }

  groupSelection() {
    const ok = this.model.groupSelected();
    this.toast(ok ? 'Grouped into a new assembly' : 'Select one or more loose parts to group', ok ? 'ok' : 'warn');
    if (ok) this.bus.emit('options');
  }

  ungroupSelection() {
    const ok = this.model.ungroupSelected();
    this.toast(ok ? 'Ungrouped' : 'Selected parts are not in a group', ok ? 'ok' : 'warn');
    if (ok) this.bus.emit('options');
  }

  /* ================================================================== */
  /* gizmo / transform glue                                              */
  /* ================================================================== */

  applyWorldMatrixToSelection(M, baseline) {
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
    const eul = new THREE.Euler();
    for (const [id, base] of baseline) {
      const part = this.model.get(id);
      if (!part) continue;
      const local = new THREE.Matrix4().compose(base.pos, base.quat, base.scale);
      const out = new THREE.Matrix4().multiplyMatrices(M, local);
      out.decompose(pos, quat, scl);
      eul.setFromQuaternion(quat, 'XYZ');
      part.pos = [pos.x, pos.y, pos.z];
      part.rot = [eul.x, eul.y, eul.z];
      part.scale = [scl.x, scl.y, scl.z];
      this.model._syncNode(part);
    }
    this.bus.emit('live');
  }

  gizmoCenter() {
    const sel = this.model.selectedParts();
    const c = new THREE.Vector3();
    if (!sel.length) return c;
    for (const p of sel) c.add(new THREE.Vector3(...p.pos));
    return c.multiplyScalar(1 / sel.length);
  }

  /* ================================================================== */
  /* view toggles                                                        */
  /* ================================================================== */

  toggleXray() {
    this.model.setXray(!this.model.xray);
    this.bus.emit('options');
    this.updateStatusInfo();
  }

  toggleSection() {
    const enabled = !this.vp.section.enabled;
    this.vp.setSection({ enabled });
    this.bus.emit('options');
    this.toast(enabled ? 'Section cut on — adjust axis and offset on the right' : 'Section cut off', '');
  }

  setSection(patch, quiet = false) {
    this.vp.setSection(patch);
    this.bus.emit(quiet ? 'view' : 'options');
  }

  toggleExplode() {
    if (this.explode > 0) { this.setExplode(0); this.toast('Exploded view off', ''); }
    else {
      if (!this.model.parts.length) { this.toast('Add some parts first', 'warn'); return; }
      this.setExplode(0.6);
      this.toast('Exploded view — drag the slider on the right (gizmo pauses while exploded)', '');
    }
  }

  setExplode(v, quiet = false) {
    this.explode = v;
    this.model.setExplode(v);
    if (v > 0 && this.model.selection.size) this.model.clearSelection();
    this.bus.emit(quiet ? 'view' : 'options');
  }

  /* ================================================================== */
  /* Draw tool (3D profile → extrude)                                    */
  /* ================================================================== */

  _drawPlaneFromRay(ray) {
    const hit = this.surfaceHit(ray);
    if (!hit) return null;
    const normal = hit.normal.clone();
    const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(this.vp.camera.quaternion);
    let u = camRight.clone().sub(normal.clone().multiplyScalar(camRight.dot(normal)));
    if (u.lengthSq() < 1e-4) u.set(1, 0, 0).cross(normal);
    if (u.lengthSq() < 1e-4) u.set(0, 0, 1).cross(normal);
    u.normalize();
    const v = new THREE.Vector3().crossVectors(normal, u).normalize();
    return { origin: hit.point.clone(), normal, u, v };
  }

  _rayPlane(ray, origin, normal) {
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, origin);
    return ray.ray.intersectPlane(plane, new THREE.Vector3());
  }

  drawDown(ray, e) {
    if (!this.draw.active) {
      const pl = this._drawPlaneFromRay(ray);
      if (!pl) return;
      Object.assign(this.draw, { active: true, points: [], plane: pl.origin, normal: pl.normal, u: pl.u, v: pl.v });
      this.draw._stroke = { p0: this._rayPlane(ray, pl.origin, pl.normal), addedOnDown: false, firstAdded: false };
      this.bus.emit('options');
      return;
    }
    const p = this._rayPlane(ray, this.draw.plane, this.draw.normal);
    if (!p) return;
    this.draw._stroke = { p0: p, addedOnDown: false, firstAdded: false };
    if (this.draw.points.length > 0) {
      this._addDrawPoint(p, e);
      this.draw._stroke.addedOnDown = true;
    }
  }

  drawMove(ray, e, stroke) {
    if (!this.draw.active || !this.draw._stroke) return;
    const st = this.draw._stroke;
    if (stroke.moved < 8) return;
    // freehand stroke
    if (!st.firstAdded) {
      if (st.p0) { this.draw.points.push(st.p0.clone()); st.firstAdded = true; }
    }
    const p = this._rayPlane(ray, this.draw.plane, this.draw.normal);
    if (!p) return;
    const last = this.draw.points[this.draw.points.length - 1];
    const spacing = Math.max(0.008, this.vp.pixelSizeAt(p) * 12);
    if (!last || p.distanceTo(last) > spacing) {
      this.draw.points.push(p);
      this.updateDrawVisuals();
    }
  }

  drawUp(stroke) {
    if (!this.draw.active) return;
    const st = this.draw._stroke;
    this.draw._stroke = null;
    if (!st) return;
    if (!this.draw.points.length && st.p0) {
      // a simple tap: first point of the profile
      this.draw.points.push(st.p0.clone());
      this.updateDrawVisuals();
      this.bus.emit('options');
      return;
    }
    if (st.firstAdded) {
      // freehand stroke finished
      if (this.draw.points.length >= 3) this.finishDraw();
      else { this.draw.points = []; this.updateDrawVisuals(); this.toast('Draw a bigger loop', 'warn'); }
    }
  }

  _addDrawPoint(p, e) {
    const pts = this.draw.points;
    if (pts.length >= 3) {
      const s0 = worldToScreen(pts[0], this.vp.camera, this.vp.width, this.vp.height);
      const sp = worldToScreen(p, this.vp.camera, this.vp.width, this.vp.height);
      if (Math.hypot(s0.x - sp.x, s0.y - sp.y) < 16) { this.finishDraw(); return; }
    }
    pts.push(p.clone());
    this.updateDrawVisuals();
    this.bus.emit('options');
  }

  undoDrawPoint() {
    if (!this.draw.active) return;
    if (this.draw.points.length === 0) { this.cancelDraw(); return; }
    this.draw.points.pop();
    this.updateDrawVisuals();
    this.bus.emit('options');
  }

  cancelDraw(silent = false) {
    this.draw = { active: false, points: [], plane: null, u: null, v: null, normal: null, origin: null };
    this.updateDrawVisuals();
    if (!silent) { this.bus.emit('options'); this.toast('Drawing cancelled', ''); }
  }

  finishDraw() {
    const d = this.draw;
    if (!d.active || d.points.length < 3) { this.toast('Add at least 3 points (tap the floor to place them)', 'warn'); return; }
    const h = Math.max(0.01, +this.opts.extrudeHeight || 0.2);
    const pts2 = d.points.map((p) => {
      const rel = p.clone().sub(d.origin || d.plane);
      return [rel.dot(d.u), rel.dot(d.v)];
    });
    // remove duplicate end point if user closed the loop manually
    const geo = extrudePoints(pts2, h, true);
    const basis = new THREE.Matrix4().makeBasis(d.u, d.v, d.normal);
    basis.setPosition(d.plane.clone().addScaledVector(d.normal, h / 2));
    geo.applyMatrix4(basis);
    geo.computeBoundingBox();
    const c = geo.boundingBox.getCenter(new THREE.Vector3());
    geo.translate(-c.x, -c.y, -c.z);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    const part = this.model.addPart({
      name: 'Extrusion', shape: 'mesh', params: {}, material: this.brush.material, color: this.brush.color,
      pos: c.toArray(), rot: [0, 0, 0], scale: [1, 1, 1], _geometry: geo,
    }, { select: true, commit: true });
    this.draw = { active: false, points: [], plane: null, u: null, v: null, normal: null, origin: null };
    this.updateDrawVisuals();
    this.setTool('move');
    this.toast(`Extruded ${part.name} (${round(h * 100, 1)} cm) — drag the handles to refine`, 'ok');
  }

  updateDrawVisuals() {
    this.drawGroup.clear();
    const d = this.draw;
    if (!d.active || d.points.length === 0) return;
    const amber = new THREE.MeshBasicMaterial({ color: 0xffb547, depthTest: false, toneMapped: false });
    const cyan = new THREE.MeshBasicMaterial({ color: 0x3ee8ff, depthTest: false, toneMapped: false });
    const dotGeo = new THREE.SphereGeometry(0.012, 12, 8);
    d.points.forEach((p, i) => {
      const m = new THREE.Mesh(dotGeo, i === 0 ? amber : cyan);
      m.position.copy(p);
      m.renderOrder = 50;
      this.drawGroup.add(m);
    });
    const linePts = d.points.slice();
    if (linePts.length >= 2) {
      if (linePts.length >= 3) linePts.push(linePts[0]);
      const lg = new THREE.BufferGeometry().setFromPoints(linePts);
      const line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0x3ee8ff, depthTest: false, toneMapped: false, transparent: true, opacity: 0.95 }));
      line.renderOrder = 49;
      this.drawGroup.add(line);
    }
    this.drawGroup.children.forEach((c) => { c.userData.isHelper = true; });
  }

  /* ================================================================== */
  /* Sketch 2D overlay                                                   */
  /* ================================================================== */

  _initOverlay() {
    const c = document.createElement('canvas');
    c.id = 'sketch-overlay';
    document.getElementById('app').appendChild(c);
    this.sketchCanvas = c;
    this.sketchCtx = c.getContext('2d');
  }

  enterSketch() {
    this.sketch = { points: [] };
    this.sketchCanvas.classList.add('on');
    this.bus.emit('options');
    const sel = this.model.selectionBox();
    const center = sel.isEmpty() ? new THREE.Vector3(0, 0, 0) : new THREE.Vector3(sel.getCenter(new THREE.Vector3()).x, 0, sel.getCenter(new THREE.Vector3()).z);
    const d = 2.2;
    this.vp.flyTo(center.clone().add(new THREE.Vector3(0, d, 0.0001)), center, 520);
  }

  exitSketch(silent = false) {
    if (this.sketchCanvas) this.sketchCanvas.classList.remove('on');
    this.sketch = { points: [] };
    if (!silent) this.bus.emit('options');
  }

  sketchTapAt(ray, e) {
    const p = this.hitGround(ray);
    if (!p) return;
    let x = p.x, z = p.z;
    if (this.opts.snap) { x = Math.round(x / 0.05) * 0.05; z = Math.round(z / 0.05) * 0.05; }
    const pts = this.sketch.points;
    if (pts.length >= 3) {
      const s0 = worldToScreen(new THREE.Vector3(pts[0][0], 0, pts[0][1]), this.vp.camera, this.vp.width, this.vp.height);
      const sp = worldToScreen(new THREE.Vector3(x, 0, z), this.vp.camera, this.vp.width, this.vp.height);
      if (Math.hypot(s0.x - sp.x, s0.y - sp.y) < 16) { this.finishSketch(); return; }
    }
    pts.push([x, z]);
    this.bus.emit('options');
  }

  undoSketchPoint() {
    if (this.tool !== 'sketch') return;
    this.sketch.points.pop();
    this.bus.emit('options');
  }

  clearSketch() {
    this.sketch.points = [];
    this.bus.emit('options');
  }

  finishSketch() {
    if (this.tool !== 'sketch') return;
    const pts = this.sketch.points;
    if (pts.length < 3) { this.toast('Tap at least 3 points on the grid', 'warn'); return; }
    const h = Math.max(0.01, +this.opts.extrudeHeight || 0.2);
    const pts2 = pts.map(([x, z]) => [x, -z]);
    const geo = extrudePoints(pts2, h, true);
    geo.rotateX(-Math.PI / 2);
    // now extruded along +Y, from 0 to h (either sign depending on winding) → recenter & sit on floor
    geo.computeBoundingBox();
    const c = geo.boundingBox.getCenter(new THREE.Vector3());
    geo.translate(-c.x, -c.y, -c.z);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    const pos = [c.x, (geo.boundingBox.max.y - geo.boundingBox.min.y), c.z];
    // geometry is centred; lift so the bottom sits on y=0
    const part = this.model.addPart({
      name: 'Sketch Extrusion', shape: 'mesh', params: {}, material: this.brush.material, color: this.brush.color,
      pos: [c.x, -geo.boundingBox.min.y, c.z], rot: [0, 0, 0], scale: [1, 1, 1], _geometry: geo,
    }, { select: true, commit: true });
    void pos;
    this.exitSketch(true);
    this.setTool('move');
    this.toast(`Sketch extruded into ${part.name} (${round(h * 100, 1)} cm)`, 'ok');
  }

  drawSketchOverlay() {
    const c = this.sketchCanvas;
    if (!c || !c.classList.contains('on')) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = this.vp.width, H = this.vp.height;
    if (c.width !== Math.floor(W * dpr) || c.height !== Math.floor(H * dpr)) { c.width = Math.floor(W * dpr); c.height = Math.floor(H * dpr); }
    c.style.width = W + 'px'; c.style.height = H + 'px';
    const ctx = this.sketchCtx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const cam = this.vp.camera;
    const proj = (x, z) => worldToScreen(new THREE.Vector3(x, 0, z), cam, W, H);
    const extent = 4;
    const step = 0.25;
    // fade grid
    ctx.lineWidth = 1;
    for (let i = -extent / step; i <= extent / step; i++) {
      const v = i * step;
      const major = i % 4 === 0;
      ctx.strokeStyle = major ? 'rgba(62,232,255,0.28)' : 'rgba(62,232,255,0.10)';
      let a = proj(v, -extent), b = proj(v, extent);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      a = proj(-extent, v); b = proj(extent, v);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // axes
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(255,181,71,0.65)';
    let a = proj(-extent, 0), b = proj(extent, 0);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.strokeStyle = 'rgba(87,242,164,0.55)';
    a = proj(0, -extent); b = proj(0, extent);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();

    const pts = this.sketch.points;
    if (pts.length) {
      const scr = pts.map(([x, z]) => proj(x, z));
      // polygon shading
      if (scr.length >= 3) {
        ctx.beginPath();
        scr.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.closePath();
        ctx.fillStyle = 'rgba(62,232,255,0.10)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,181,71,0.7)';
        ctx.setLineDash([6, 5]);
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(scr[scr.length - 1].x, scr[scr.length - 1].y); ctx.lineTo(scr[0].x, scr[0].y); ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.strokeStyle = '#3ee8ff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      scr.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
      scr.forEach((p, i) => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, i === 0 ? 7 : 5, 0, Math.PI * 2);
        ctx.fillStyle = i === 0 ? '#ffb547' : '#04121c';
        ctx.fill();
        ctx.strokeStyle = i === 0 ? '#fff3df' : '#3ee8ff';
        ctx.lineWidth = 2;
        ctx.stroke();
      });
      // segment lengths
      ctx.font = '600 11px ui-monospace, Consolas, monospace';
      ctx.fillStyle = 'rgba(216,243,251,0.65)';
      for (let i = 0; i < pts.length; i++) {
        const p = scr[i], q = scr[(i + 1) % scr.length];
        if (i === scr.length - 1 && scr.length < 3) continue;
        const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
        const len = Math.hypot(pts[i][0] - pts[(i + 1) % pts.length][0], pts[i][1] - pts[(i + 1) % pts.length][1]);
        ctx.fillText(`${len.toFixed(2)} m`, mx + 6, my - 6);
      }
    }
    // corner HUD text
    ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(125,249,255,0.85)';
    ctx.fillText(`2D SKETCH PLANE · ${pts.length} point${pts.length === 1 ? '' : 's'} · extrude ↑ ${(+this.opts.extrudeHeight * 100).toFixed(0)} cm`, 18, H - 112);
  }

  /* ================================================================== */
  /* Measure tool                                                        */
  /* ================================================================== */

  measureTap(ray) {
    const hit = this.surfaceHit(ray);
    if (!hit) return;
    const m = this.measure;
    if (m.pts.length >= 2) this.clearMeasureVisuals();
    m.pts.push(hit.point.clone());
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xffb547, depthTest: false, toneMapped: false });
    const dot = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.008, this.vp.pixelSizeAt(hit.point) * 5), 14, 10), dotMat);
    dot.position.copy(hit.point); dot.renderOrder = 60; dot.userData.isHelper = true;
    this.measureGroup.add(dot);
    if (m.pts.length === 2) {
      const [A, B] = m.pts;
      const geo = new THREE.BufferGeometry().setFromPoints([A, B]);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffb547, depthTest: false, toneMapped: false }));
      line.renderOrder = 59; line.userData.isHelper = true;
      this.measureGroup.add(line);
      const dist = A.distanceTo(B);
      const label = document.createElement('div');
      label.className = 'measure-label';
      label.textContent = `${dist.toFixed(3)} m  ·  ${(dist * 100).toFixed(1)} cm`;
      this.labelsEl.appendChild(label);
      m.labels.push({ el: label, pos: A.clone().add(B).multiplyScalar(0.5) });
      m.dist = dist;
    }
    this.bus.emit('options');
  }

  clearMeasureVisuals() {
    this.measureGroup.clear();
    if (this.measure) { this.measure.pts = []; this.measure.labels = []; this.measure.dist = null; }
    if (this.labelsEl) this.labelsEl.querySelectorAll('.measure-label').forEach((n) => n.remove());
  }

  clearMeasure() {
    this.clearMeasureVisuals();
    this.bus.emit('options');
  }

  /* ================================================================== */
  /* project / export                                                    */
  /* ================================================================== */

  saveProject() { IO.saveProject(this); }
  openProjectFile(file) { file.text().then((txt) => IO.loadProjectData(this, JSON.parse(txt))).catch((err) => this.toast('Could not open file: ' + err.message, 'err')); }
  exportGLB(sel) { IO.exportGLB(this, sel ?? this.opts.selectedOnlyExport); }
  exportSTL(sel) { IO.exportSTL(this, sel ?? this.opts.selectedOnlyExport); }
  exportPNG() { IO.exportPNG(this); }
  importFile(file) { IO.importFile(this, file); }

  newScene() {
    this.resetTransientState();
    this.model.clearAll(true);
    this.projectName = 'Untitled Build';
    this.setTool('select');
    this.bus.emit('project');
    this.toast('New scene — your previous build is one Ctrl+Z away', '');
  }

  undo() {
    if (this.tool === 'sketch') this.exitSketch(true);
    if (this.tool === 'draw') this.cancelDraw(true);
    if (this.model.undo()) { this.measure.dist && this.clearMeasureVisuals(); this.updateStatusInfo(); }
  }
  redo() {
    if (this.model.redo()) { this.updateStatusInfo(); }
  }

  /* ================================================================== */
  /* keyboard                                                            */
  /* ================================================================== */

  _bindKeys() {
    window.addEventListener('keydown', (e) => {
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (ctrl && k === 'z') { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); return; }
      if (ctrl && k === 'y') { e.preventDefault(); this.redo(); return; }
      if (ctrl && k === 's') { e.preventDefault(); this.saveProject(); return; }
      if (ctrl && k === 'd') { e.preventDefault(); this.cloneSelection(); return; }
      if (ctrl && k === 'g') { e.preventDefault(); if (e.shiftKey) this.ungroupSelection(); else this.groupSelection(); return; }
      if (ctrl) return;
      const map = { '1': 'select', '2': 'move', '3': 'rotate', '4': 'scale', a: 'add', p: 'paint', b: 'boolean', d: 'draw', s: 'sketch', m: 'measure' };
      if (map[k]) { this.setTool(map[k]); return; }
      if (k === 'delete' || k === 'backspace') { e.preventDefault(); this.deleteSelection(); return; }
      if (k === 'escape') {
        if (this.tool === 'draw' && this.draw.active) { this.cancelDraw(); return; }
        if (this.tool === 'sketch') { this.setTool('select'); return; }
        if (this.tool === 'measure' && this.measure.pts.length) { this.clearMeasure(); return; }
        if (this.model.selection.size) { this.model.clearSelection(); return; }
        if (this.tool !== 'select') { this.setTool('select'); return; }
        return;
      }
      if (k === 'f') { this.focusSelection(); return; }
      if (k === 'x') { this.toggleXray(); return; }
      if (k === 't') { this.toggleSection(); return; }
      if (k === 'e' && !ctrl) { this.toggleExplode(); return; }
      if (k === 'c') { this.cloneSelection(); return; }
      if (k === 'home') { this.setView('iso'); return; }
    });
  }

  /* ================================================================== */
  /* per-frame tick                                                      */
  /* ================================================================== */

  tick() {
    const mode = this.tool === 'move' ? 'translate' : this.tool === 'rotate' ? 'rotate' : this.tool === 'scale' ? 'scale' : null;
    const hasSel = this.model.selection.size > 0 && !!mode && this.explode === 0;
    this.gizmo.show(hasSel);
    if (hasSel) {
      this.gizmo.setMode(mode);
      const q = this.vp.camera.quaternion;
      this.gizmo.update(this.gizmoCenter(), q, this.vp.camera, this.vp.height);
    }
    // measure labels
    for (const l of this.measure.labels) {
      const s = worldToScreen(l.pos, this.vp.camera, this.vp.width, this.vp.height);
      l.el.style.transform = `translate(-50%, -140%) translate(${s.x}px, ${s.y}px)`;
      l.el.style.display = s.behind ? 'none' : 'block';
    }
    // drifting stars for depth
    if (this.vp.stars) this.vp.stars.rotation.y += 0.00012;
    // sketch overlay
    this.drawSketchOverlay();
  }
}
