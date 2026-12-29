import * as THREE from 'three';
import { Brush, Evaluator, SUBTRACTION, ADDITION, INTERSECTION } from 'three-bvh-csg';
import { normalizeForCSG } from '../core/geometry.js';

const evaluator = new Evaluator();
evaluator.useGroups = false;
evaluator.consolidateGroups = false;
// our primitives carry only position + normal (no uv), so tell the evaluator about it
evaluator.attributes = ['position', 'normal'];

const OPS = { union: ADDITION, subtract: SUBTRACTION, intersect: INTERSECTION };
const OP_LABEL = { union: 'Union', subtract: 'Cut', intersect: 'Intersect' };

/** World matrix for a part record */
export function partMatrix(part) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...(part.pos || [0, 0, 0])),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...(part.rot || [0, 0, 0]))),
    new THREE.Vector3(...(part.scale || [1, 1, 1])),
  );
}

/**
 * Combine `target` (A) with `cutter` (B) and return the resulting mesh as a NEW part.
 * The result is baked in world space, recentred, and the caller is responsible for
 * removing the operands.
 */
export function booleanParts(model, op, targetData, cutterData) {
  const tPart = targetData.part, cPart = cutterData.part;
  const tGeo = normalizeForCSG(targetData.geo);
  const cGeo = normalizeForCSG(cutterData.geo);
  const tm = targetData.matrix;
  const cm = cutterData.matrix;

  const a = new Brush(tGeo);
  a.applyMatrix4(tm);
  a.updateMatrixWorld();
  const b = new Brush(cGeo);
  b.applyMatrix4(cm);
  b.updateMatrixWorld();

  const result = evaluator.evaluate(a, b, OPS[op]);
  const geo = normalizeForCSG(result.geometry);

  if (!geo.attributes.position || geo.attributes.position.count < 3) return { empty: true };
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (!bb || bb.isEmpty() || bb.max.distanceTo(bb.min) < 1e-5) return { empty: true };

  const center = bb.getCenter(new THREE.Vector3());
  geo.translate(-center.x, -center.y, -center.z);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  return {
    empty: false,
    spec: {
      name: `${tPart.name} · ${OP_LABEL[op]}`,
      shape: 'mesh',
      params: {},
      material: targetData.part.material,
      color: targetData.part.color,
      pos: [center.x, center.y, center.z],
      rot: [0, 0, 0],
      scale: [1, 1, 1],
      _geometry: geo,
    },
  };
}

export function operandOf(model, id) {
  const part = model.get(id);
  const rec = model.rec(id);
  if (!part || !rec) return null;
  return { part, geo: rec.geo, matrix: partMatrix(part) };
}

/**
 * Apply a boolean op across the ordered selection: (A op B op C ...)
 * Returns { ok, message, resultId }.
 */
export function applyBooleanToSelection(model, op, ids) {
  if (ids.length < 2) return { ok: false, message: 'Select at least two parts (long-press or Shift-tap to multi-select).' };
  const backup = model.snapshot();
  let base = operandOf(model, ids[0]);
  if (!base) return { ok: false, message: 'Base part missing.' };
  const consumed = [];
  for (let i = 1; i < ids.length; i++) {
    const cutter = operandOf(model, ids[i]);
    if (!cutter) { model._restore(backup); return { ok: false, message: 'Cutter part missing.' }; }
    let out;
    try {
      out = booleanParts(model, op, base, cutter);
    } catch (err) {
      console.warn('Boolean failed', err);
      model._restore(backup);
      return { ok: false, message: 'Boolean failed on this geometry — try repositioning the parts.' };
    }
    if (out.empty) {
      model._restore(backup);
      return { ok: false, message: 'Those parts do not overlap, so the result is empty.' };
    }
    const spec = { ...out.spec, id: ids[0], name: out.spec.name.replace(/\s·\s(Union|Cut|Intersect)(\s·\s(Union|Cut|Intersect))+/g, '') };
    // remove operand nodes
    model.remove([base.part.id, cutter.part.id], { commit: false });
    const newPart = { ...spec, group: base.part.group || null };
    const added = model.addPart(newPart, { select: false, commit: false });
    consumed.push(base.part.id, cutter.part.id);
    base = operandOf(model, added.id);
  }
  model.setSelection([base.part.id]);
  model.commit();
  return { ok: true, resultId: base.part.id, message: `${OP_LABEL[op]} complete — ${base.part.name}` };
}
