import * as THREE from 'three';
import { uid } from './util.js';
import { makeMaterial, edgeMaterial, MATERIALS, DENSITY } from './materials.js';
import { geometryFromDesc, geometryStats, normalizeForCSG } from './geometry.js';

/**
 * Model — the single source of truth. Scene graph is built from plain
 * serialisable "part" records so save / load / undo / redo are trivial.
 *
 * part = {
 *   id, name, shape, params, material, color,
 *   pos:[x,y,z], rot:[x,y,z], scale:[x,y,z],
 *   visible, group, geometry (non-serialisable CSG/import mesh)
 * }
 */

const listeners = new Map();
export function on(evt, fn) {
  if (!listeners.has(evt)) listeners.set(evt, new Set());
  listeners.get(evt).add(fn);
  return () => listeners.get(evt)?.delete(fn);
}
export function emit(evt, payload) {
  listeners.get(evt)?.forEach((fn) => {
    try { fn(payload); } catch (e) { console.error(e); }
  });
}

export class Model {
  constructor(viewport) {
    this.vp = viewport;
    this.parts = [];
    this.partMap = new Map(); // id -> { part, mesh, edge, group }
    this.selection = new Set(); // part ids
    this.hiddenGroups = new Set();
    this.collapsedGroups = new Set();
    this.materialCache = new Map();
    this.xray = false;
    this.explode = 0;
    this.undoStack = [];
    this.redoStack = [];
    this.maxUndo = 60;
    this._clip = [];
    // state as of the last commit; commit() moves it onto the undo stack
    this._lastState = this.snapshot();
    this._actionBase = null;
    this._actionActive = false;
  }

  /* ---------------- serialisation ---------------- */

  serialize() {
    return {
      parts: this.parts.map((p) => ({ ...p, _geo: undefined })),
      section: { ...this.vp.section },
      xray: this.xray,
    };
  }

  load(data, { silent = false } = {}) {
    this.clearAll(false);
    for (const raw of data.parts || []) {
      const part = { ...raw };
      if (part.geometry) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(part.geometry.position, 3));
        if (part.geometry.normal) g.setAttribute('normal', new THREE.Float32BufferAttribute(part.geometry.normal, 3));
        g.computeVertexNormals();
        g.computeBoundingBox();
        g.computeBoundingSphere();
        part._geometry = g;
        delete part.geometry;
      }
      this.parts.push(part);
      this._buildNode(part);
    }
    if (data.section) this.vp.setSection(data.section);
    this.xray = !!data.xray;
    this.undoStack = []; this.redoStack = [];
    this._actionActive = false; this._actionBase = null;
    this._lastState = this.snapshot();
    this.refreshSelectionVisuals();
    this.applyXray();
    if (!silent) { emit('model'); emit('selection'); emit('history'); }
  }

  /** Snapshot for undo (CSG geometries are included via reference) */
  snapshot() {
    return {
      parts: this.parts.map((p) => ({ ...p })),
      section: { ...this.vp.section },
      xray: this.xray,
    };
  }

  /**
   * Record a completed change. The undo stack always stores the state *before*
   * each change, so call commit() once after mutating the model.
   */
  commit() {
    if (this._actionActive) return; // folded into the surrounding beginAction/finishAction
    this.undoStack.push(this._lastState);
    if (this.undoStack.length > this.maxUndo) this.undoStack.shift();
    this.redoStack = [];
    this._lastState = this.snapshot();
    emit('history');
    emit('model');
  }

  /** Begin a continuous action (gizmo drag): remember the base state, commit once on finish. */
  beginAction() {
    this._actionBase = this.snapshot();
    this._actionActive = true;
    emit('history');
  }

  finishAction() {
    if (!this._actionActive) return;
    this._actionActive = false;
    const base = this._actionBase || this._lastState;
    this._actionBase = null;
    this.undoStack.push(base);
    if (this.undoStack.length > this.maxUndo) this.undoStack.shift();
    this.redoStack = [];
    this._lastState = this.snapshot();
    emit('history');
    emit('model');
  }

  cancelAction() {
    if (!this._actionActive) return;
    this._actionActive = false;
    const snap = this._actionBase || this._lastState;
    this._actionBase = null;
    this._lastState = snap;
    this._restore(snap);
  }

  _restore(snap) {
    // dispose current nodes, then rebuild from snapshot
    const prevSelection = Array.from(this.selection);
    const prevAtoms = new Set();
    for (const id of prevSelection) {
      const rec = this.partMap.get(id);
      if (rec?.part?.atom) prevAtoms.add(rec.part.atom.id);
    }
    for (const rec of this.partMap.values()) this._disposeRec(rec);
    this.partMap.clear();
    this.vp.world.clear();
    this.parts = snap.parts.map((p) => ({ ...p }));
    for (const p of this.parts) this._buildNode(p);
    this.vp.setSection(snap.section);
    this.xray = snap.xray;
    // keep parts that still exist selected so undo/redo feels continuous
    this.selection = new Set(prevSelection.filter((id) => this.partMap.has(id)));
    if (!this.selection.size && prevAtoms.size) {
      // parts were rebuilt (e.g. an atom transmuted → different part ids): re-select the same atom
      for (const p of this.parts) if (p.atom && prevAtoms.has(p.atom.id)) this.selection.add(p.id);
    }
    this.refreshSelectionVisuals();
    this.applyXray();
    this.applyExplode();
    emit('model'); emit('selection'); emit('history');
  }

  undo() {
    if (!this.undoStack.length) return false;
    this.redoStack.push(this._lastState);
    const snap = this.undoStack.pop();
    this._lastState = snap;
    this._restore(snap);
    return true;
  }

  redo() {
    if (!this.redoStack.length) return false;
    this.undoStack.push(this._lastState);
    const snap = this.redoStack.pop();
    this._lastState = snap;
    this._restore(snap);
    return true;
  }

  /* ---------------- materials & nodes ---------------- */

  getMaterial(part) {
    const key = `${part.material}|${part.color}`;
    if (this.materialCache.has(key)) {
      const m = this.materialCache.get(key);
      m.clippingPlanes = this.vp.section.enabled ? [this.vp.clipPlane] : [];
      return m;
    }
    const m = makeMaterial(part.material, part.color);
    m.clippingPlanes = this.vp.section.enabled ? [this.vp.clipPlane] : [];
    m.userData.clipSection = true;
    // x-ray tint
    m.userData.baseOpacity = m.opacity;
    m.userData.baseTransparent = m.transparent;
    this.materialCache.set(key, m);
    return m;
  }

  _buildNode(part) {
    const geo = part._geometry || geometryFromDesc({ shape: part.shape, params: part.params });
    const mat = this.getMaterial(part);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.partId = part.id;
    mesh.userData.clipSection = true;
    mesh.name = part.name;

    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 28), edgeMaterial);
    edges.userData.partId = part.id;
    edges.raycast = () => {};
    mesh.add(edges);

    const outlineMat = part.id === this._primaryId ? this._outlineMats().primary : this._outlineMats().normal;
    const outline = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), outlineMat);
    outline.visible = false;
    outline.raycast = () => {};
    outline.renderOrder = 20;
    outline.userData.isOutline = true;
    mesh.add(outline);

    mesh.position.fromArray(part.pos || [0, 0, 0]);
    mesh.rotation.fromArray(part.rot || [0, 0, 0]);
    mesh.scale.fromArray(part.scale || [1, 1, 1]);
    mesh.visible = part.visible !== false;

    // halo shell for the hologram glow
    const halo = new THREE.Mesh(geo, this._haloMaterial());
    halo.scale.setScalar(1.02);
    halo.raycast = () => {};
    halo.visible = false;
    halo.userData.isHalo = true;
    mesh.add(halo);

    this.vp.world.add(mesh);
    const rec = { part, mesh, edges, halo, outline, geo };
    this.partMap.set(part.id, rec);
    return rec;
  }

  _outlineMats() {
    if (!this._outlineCache) {
      this._outlineCache = {
        normal: new THREE.LineBasicMaterial({ color: 0x7df9ff, transparent: true, opacity: 0.5, depthTest: false, toneMapped: false, fog: false }),
        primary: new THREE.LineBasicMaterial({ color: 0xffb547, transparent: true, opacity: 0.95, depthTest: false, toneMapped: false, fog: false }),
      };
    }
    return this._outlineCache;
  }

  /** Show glowing wire outlines on the selected parts (amber on primary) */
  refreshSelectionVisuals() {
    const mats = this._outlineMats();
    const sel = Array.from(this.selection);
    const primary = sel[sel.length - 1];
    for (const rec of this.partMap.values()) {
      const id = rec.part.id;
      const selected = this.selection.has(id);
      rec.outline.visible = selected;
      if (selected) {
        rec.outline.material = id === primary ? mats.primary : mats.normal;
      }
      // halo is an X-ray only effect so solid materials keep their true colours
      rec.halo.visible = this.xray;
    }
  }

  _haloMaterial() {
    if (!this._haloMat) {
      this._haloMat = new THREE.MeshBasicMaterial({
        color: 0x3ee8ff, transparent: true, opacity: 0.16, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      this._haloMat.clippingPlanes = [];
      this._haloMat.userData.clipSection = true;
    }
    return this._haloMat;
  }

  _disposeRec(rec) {
    this.vp.world.remove(rec.mesh);
    rec.mesh.removeFromParent();
    rec.edges.geometry.dispose();
  }

  _syncNode(part) {
    const rec = this.partMap.get(part.id);
    if (!rec) return;
    rec.mesh.position.fromArray(part.pos || [0, 0, 0]);
    rec.mesh.rotation.fromArray(part.rot || [0, 0, 0]);
    rec.mesh.scale.fromArray(part.scale || [1, 1, 1]);
    rec.mesh.visible = part.visible !== false && !this.hiddenGroups.has(part.group);
    rec.mesh.material = this.getMaterial(part);
  }

  refreshAll() {
    for (const p of this.parts) this._syncNode(p);
    this.applyXray();
    this.applyExplode();
    this.refreshSelectionVisuals();
    emit('model');
    emit('selection');
  }

  /* ---------------- CRUD ---------------- */

  get(id) { return this.parts.find((p) => p.id === id); }
  rec(id) { return this.partMap.get(id); }
  mesh(id) { return this.partMap.get(id)?.mesh; }

  addPart(spec, { select = true, commit = true } = {}) {
    const rm = resolveMaterial(spec.material, spec.color);
    const part = {
      id: spec.id || uid('p'),
      name: spec.name || 'Part',
      shape: spec.shape || 'box',
      params: spec.params || {},
      material: rm.material,
      color: rm.color,
      pos: spec.pos || [0, 0, 0],
      rot: spec.rot || [0, 0, 0],
      scale: spec.scale || [1, 1, 1],
      visible: spec.visible !== false,
      group: spec.group || null,
      atom: spec.atom ? { ...spec.atom } : null,
      _geometry: spec._geometry || null,
    };
    if (part._geometry) {
      part.shape = 'mesh';
      part.params = {};
    }
    this.parts.push(part);
    this._buildNode(part);
    if (select) this.setSelection([part.id]);
    this.refreshSelectionVisuals();
    if (commit) this.commit();
    else { emit('model'); emit('selection'); }
    return part;
  }

  /** Replace a set of parts with new ones in a single undo step, keeping their z-order position. */
  replaceParts(ids, specs, { select = true, group = null, commit = true } = {}) {
    const set = new Set(ids);
    const firstIdx = this.parts.findIndex((p) => set.has(p.id));
    for (const id of set) {
      const rec = this.partMap.get(id);
      if (rec) { this._disposeRec(rec); this.partMap.delete(id); }
      this.selection.delete(id);
    }
    this.parts = this.parts.filter((p) => !set.has(p.id));
    let idx = firstIdx < 0 ? this.parts.length : Math.min(firstIdx, this.parts.length);
    const created = [];
    for (const s of specs) {
      const rm = resolveMaterial(s.material, s.color);
      const part = {
        id: uid('p'),
        name: s.name || 'Part',
        shape: s.shape || 'box',
        params: s.params || {},
        material: rm.material,
        color: rm.color,
        pos: [...(s.pos || [0, 0, 0])],
        rot: [...(s.rot || [0, 0, 0])],
        scale: [...(s.scale || [1, 1, 1])],
        visible: s.visible !== false,
        group: s.group !== undefined ? s.group : group,
        atom: s.atom ? { ...s.atom } : null,
        _geometry: s._geometry || null,
      };
      if (part._geometry) { part.shape = 'mesh'; part.params = {}; }
      this.parts.splice(idx++, 0, part);
      this._buildNode(part);
      created.push(part);
    }
    if (select) this.setSelection(created.map((c) => c.id));
    this.refreshSelectionVisuals();
    if (commit) this.commit();
    else { emit('model'); emit('selection'); }
    return created;
  }

  /** Add many parts in one undo step (library models) */
  addParts(specs, { select = true, commit = true, name } = {}) {
    const group = name || null;
    const created = [];
    const base = this.selectionBase();
    for (const s of specs) {
      const rm = resolveMaterial(s.material, s.color);
      const part = {
        id: uid('p'),
        name: s.name || 'Part',
        shape: s.shape || 'box',
        params: s.params || {},
        material: rm.material,
        color: rm.color,
        pos: [...(s.pos || [0, 0, 0])],
        rot: [...(s.rot || [0, 0, 0])],
        scale: [...(s.scale || [1, 1, 1])],
        visible: true,
        group: s.group !== undefined ? s.group : group,
        atom: s.atom ? { ...s.atom } : null,
        _geometry: s._geometry || null,
      };
      if (part._geometry) { part.shape = 'mesh'; part.params = {}; }
      this.parts.push(part);
      this._buildNode(part);
      created.push(part);
    }
    if (select) this.setSelection(created.map((p) => p.id));
    this.refreshSelectionVisuals();
    if (commit) this.commit(); else { emit('model'); emit('selection'); }
    return created;
  }

  /** World-space offset so newly added things appear on the build surface */
  selectionBase() {
    return new THREE.Vector3(0, 0, 0);
  }

  remove(ids, { commit = true } = {}) {
    const set = new Set(Array.isArray(ids) ? ids : [ids]);
    if (!set.size) return;
    let removed = 0;
    this.parts = this.parts.filter((p) => {
      if (set.has(p.id)) {
        const rec = this.partMap.get(p.id);
        if (rec) { this._disposeRec(rec); this.partMap.delete(p.id); }
        this.selection.delete(p.id);
        removed++;
        return false;
      }
      return true;
    });
    if (removed) this.refreshSelectionVisuals();
    if (removed && commit) this.commit();
    else if (removed) { emit('model'); emit('selection'); }
  }

  clearAll(commit = true) {
    for (const rec of this.partMap.values()) this._disposeRec(rec);
    this.partMap.clear();
    this.parts = [];
    this.selection.clear();
    this.hiddenGroups.clear();
    this.refreshSelectionVisuals();
    if (commit) this.commit();
    else { emit('model'); emit('selection'); }
  }

  update(id, patch, { commit = true, rebuild = false } = {}) {
    const part = this.get(id);
    if (!part) return;
    Object.assign(part, patch);
    if (rebuild && part.shape !== 'mesh') {
      const rec = this.partMap.get(id);
      const geo = geometryFromDesc({ shape: part.shape, params: part.params });
      rec.mesh.geometry = geo;
      rec.geo = geo;
      rec.edges.geometry.dispose();
      rec.edges.geometry = new THREE.EdgesGeometry(geo, 28);
      rec.outline.geometry.dispose();
      rec.outline.geometry = new THREE.EdgesGeometry(geo, 25);
      rec.halo.geometry = geo;
    }
    this._syncNode(part);
    this.refreshSelectionVisuals();
    if (commit) this.commit();
    else emit('model');
  }

  duplicate(ids, offset = [0.12, 0, 0.12]) {
    const src = (ids || Array.from(this.selection)).map((id) => this.get(id)).filter(Boolean);
    if (!src.length) return [];
    const created = [];
    const atomIdMap = new Map();
    const groupSuffix = nextCopySuffix(this.groups());
    for (const p of src) {
      let atom = null;
      if (p.atom) {
        if (!atomIdMap.has(p.atom.id)) atomIdMap.set(p.atom.id, uid('a'));
        atom = { ...p.atom, id: atomIdMap.get(p.atom.id) };
      }
      const copy = {
        ...p, id: uid('p'), name: nextCopyName(p.name),
        pos: [p.pos[0] + offset[0], p.pos[1] + offset[1], p.pos[2] + offset[2]],
        rot: [...p.rot], scale: [...p.scale], params: { ...p.params }, atom,
        group: p.group ? `${baseGroupName(p.group)} ${groupSuffix}` : null,
      };
      this.parts.push(copy);
      this._buildNode(copy);
      created.push(copy);
    }
    this.setSelection(created.map((c) => c.id));
    this.refreshSelectionVisuals();
    if (this._actionActive) { emit('history'); emit('model'); } else this.commit();
    return created;
  }

  /* ---------------- selection ---------------- */

  setSelection(ids) {
    this.selection = new Set(ids.filter((id) => this.partMap.has(id)));
    this.refreshSelectionVisuals();
    emit('selection');
  }
  toggleSelection(id) {
    if (this.selection.has(id)) this.selection.delete(id); else this.selection.add(id);
    this.refreshSelectionVisuals();
    emit('selection');
  }
  clearSelection() { if (this.selection.size) { this.selection.clear(); this.refreshSelectionVisuals(); emit('selection'); } }
  selectedParts() { return Array.from(this.selection).map((id) => this.get(id)).filter(Boolean); }

  /* ---------------- visibility & groups ---------------- */

  setGroupHidden(group, hidden) {
    if (hidden) this.hiddenGroups.add(group); else this.hiddenGroups.delete(group);
    for (const p of this.parts) if (p.group === group) {
      const rec = this.partMap.get(p.id);
      if (rec) rec.mesh.visible = p.visible !== false && !hidden;
    }
    emit('model');
  }

  groups() {
    const map = new Map();
    for (const p of this.parts) {
      if (!p.group) continue;
      if (!map.has(p.group)) map.set(p.group, []);
      map.get(p.group).push(p);
    }
    return map;
  }

  groupSelected(name) {
    const sel = this.selectedParts().filter((p) => !p.group);
    if (!sel.length) return false;
    const g = name || `Assembly ${this.groups().size + 1}`;
    for (const p of sel) p.group = g;
    this.commit();
    return true;
  }

  ungroupSelected() {
    const sel = this.selectedParts().filter((p) => p.group);
    if (!sel.length) return false;
    for (const p of sel) p.group = null;
    this.commit();
    return true;
  }

  /* ---------------- x-ray & explode ---------------- */

  setXray(on) { this.xray = on; this.applyXray(); emit('model'); }
  applyXray() {
    for (const rec of this.partMap.values()) {
      const mat = rec.mesh.material;
      if (mat.userData._xraySaved === undefined) {
        mat.userData._xraySaved = { transparent: mat.transparent, opacity: mat.opacity, depthWrite: mat.depthWrite };
      }
      if (this.xray) {
        mat.transparent = true;
        mat.opacity = Math.min(mat.userData._xraySaved.opacity, 0.24);
        mat.depthWrite = false;
        mat.needsUpdate = true;
      } else {
        const s = mat.userData._xraySaved;
        mat.transparent = s.transparent;
        mat.opacity = s.opacity;
        mat.depthWrite = s.depthWrite;
        mat.needsUpdate = true;
      }
    }
    edgeMaterial.opacity = this.xray ? 0.9 : 0.55;
    for (const rec of this.partMap.values()) rec.halo.visible = this.xray;
  }

  setExplode(t) { this.explode = t; this.applyExplode(); }
  applyExplode() {
    if (!this.parts.length) return;
    // centre of the whole model
    const box = new THREE.Box3();
    for (const p of this.parts) {
      const rec = this.partMap.get(p.id);
      if (!rec) continue;
      box.expandByPoint(new THREE.Vector3(...p.pos));
    }
    const c = box.getCenter(new THREE.Vector3());
    for (const p of this.parts) {
      const rec = this.partMap.get(p.id);
      if (!rec) continue;
      const base = new THREE.Vector3(...p.pos);
      const dir = base.clone().sub(c);
      if (dir.lengthSq() < 1e-8) dir.set(0, 1, 0);
      rec.mesh.position.copy(base).addScaledVector(dir, this.explode);
    }
  }

  /* ---------------- info ---------------- */

  stats() {
    let tris = 0, volume = 0, mass = 0;
    for (const p of this.parts) {
      const rec = this.partMap.get(p.id);
      if (!rec) continue;
      const st = geometryStats(rec.geo);
      const s = p.scale || [1, 1, 1];
      tris += st.tris;
      const v = st.volume * Math.abs(s[0] * s[1] * s[2]);
      volume += v;
      mass += v * 1e6 * (DENSITY[p.material] ?? 1.0); // g/cm³ * cm³
    }
    return { parts: this.parts.length, tris, volume, mass };
  }

  worldBoxOf(id) {
    const rec = this.partMap.get(id);
    if (!rec) return null;
    if (!rec.geo.boundingBox) rec.geo.computeBoundingBox();
    rec.mesh.updateMatrixWorld(true);
    return rec.geo.boundingBox.clone().applyMatrix4(rec.mesh.matrixWorld);
  }

  selectionBox() {
    const box = new THREE.Box3();
    for (const id of this.selection) {
      const b = this.worldBoxOf(id);
      if (b) box.union(b);
    }
    return box;
  }

  totalBox() {
    const box = new THREE.Box3();
    for (const p of this.parts) {
      if (p.visible === false) continue;
      const b = this.worldBoxOf(p.id);
      if (b) box.union(b);
    }
    return box;
  }
}

/** Accept either (materialKey, color) or a bare '#rrggbb' colour in the material slot */
function resolveMaterial(material, color) {
  if (material && MATERIALS[material]) {
    return { material, color: color || MATERIALS[material].color };
  }
  if (typeof material === 'string' && material.startsWith('#')) {
    return { material: 'plastic', color: material };
  }
  return { material: 'plastic', color: color || MATERIALS.plastic.color };
}

function nextCopyName(name) {
  const m = /^(.*?)(?:\s+(\d+))?$/.exec(name || 'Part');
  const base = m[1] || 'Part';
  const n = m[2] ? parseInt(m[2], 10) + 1 : 2;
  return `${base} ${n}`;
}

function baseGroupName(group) {
  return String(group || 'Assembly').replace(/\s+\d+$/, '');
}

/** Smallest suffix ≥ 2 that no existing group uses (for cloned assemblies / atoms) */
function nextCopySuffix(groupsMap) {
  const used = new Set(groupsMap.keys());
  let k = 2;
  while (k < 10000) {
    let clash = false;
    for (const name of used) {
      if (new RegExp(`\\s+${k}$`).test(name)) { clash = true; break; }
    }
    if (!clash) return String(k);
    k++;
  }
  return String(Date.now() % 1000);
}

export { normalizeForCSG };
