import * as THREE from 'three';
import { AXIS } from './gizmo.js';

const TAP_MS = 480;
const TAP_PX = 9;
const ORBIT_TOOLS = new Set(['select', 'move', 'rotate', 'scale', 'sketch']);
const SNAP_MOVE = 0.05;
const SNAP_ROT = Math.PI / 12;

/**
 * PointerController — unified mouse / touch / pen input:
 *  - 1 pointer on gizmo handle → constrained transform (works with fingers)
 *  - 1 pointer elsewhere in select/move/rotate/scale → orbit (OrbitControls) + tap to select
 *  - 2 pointers → pinch zoom, pan and twist (OrbitControls)
 *  - tools (add / paint / delete / boolean / measure / draw / sketch) get direct taps
 *  - long-press on a part toggles multi-selection
 */
export class PointerController {
  constructor(app) {
    this.app = app;
    this.canvas = app.vp.canvas;
    this.raycaster = new THREE.Raycaster();
    this.pointers = new Map();
    this.tap = null;
    this.drag = null;
    this.stroke = null;
    this.longPressTimer = null;
    this.lastTap = { id: null, time: 0 };
    this._bind();
  }

  _ndc(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 };
  }

  _ray(e) {
    const n = this._ndc(e);
    this.raycaster.setFromCamera(new THREE.Vector2(n.x, n.y), this.app.vp.camera);
    return this.raycaster;
  }

  _bind() {
    const opts = { capture: true, passive: false };
    window.addEventListener('pointerdown', (e) => this._onDown(e), opts);
    window.addEventListener('pointermove', (e) => this._onMove(e), opts);
    window.addEventListener('pointerup', (e) => this._onUp(e), opts);
    window.addEventListener('pointercancel', (e) => this._onCancel(e), opts);
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  get tool() { return this.app.tool; }

  _onDown(e) {
    // sketch overlay has its own hit target
    const isCanvas = e.target === this.canvas;
    const isSketch = this.tool === 'sketch' && e.target === this.app.sketchCanvas;
    if (!isCanvas && !isSketch) return;

    if (isSketch) {
      // let sketch taps be managed entirely here
      e.stopPropagation();
      e.preventDefault();
      if (e.button !== undefined && e.button !== 0) return;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.tap = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, target: e.target, sketch: true };
      return;
    }

    // mouse non-primary buttons go to OrbitControls (pan / dolly)
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    // additional pointers (pinch etc.) are left to OrbitControls unless we are dragging
    if (this.pointers.size >= 1) {
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this._cancelLongPress();
      if (this.drag) {
        // second finger while transforming: ignore it completely
        e.stopPropagation();
        e.preventDefault();
        return;
      }
      if (this.tap) this.tap.multi = true;
      if (this.stroke) this._finishStroke();
      return;
    }

    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const tool = this.tool;

    // 1) gizmo handles first
    if (this.app.gizmo.active && ORBIT_TOOLS.has(tool)) {
      const ray = this._ray(e);
      const pick = this.app.gizmo.hitTest(ray);
      if (pick) {
        this._startGizmoDrag(pick, e, ray);
        e.stopPropagation();
        e.preventDefault();
        this._capture(e);
        return;
      }
    }

    // 2) direct tools
    if (!ORBIT_TOOLS.has(tool)) {
      e.stopPropagation();
      e.preventDefault();
      this._capture(e);
      const ray = this._ray(e);
      if (tool === 'draw') {
        this.stroke = { mode: 'draw', id: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: 0, freehand: false };
        this.app.drawDown(ray, e);
      } else {
        this.tap = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, tool };
      }
      return;
    }

    // 3) orbit tools: tap candidate + long-press multi-select
    this.tap = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, tool };
    if (tool !== 'sketch' && e.target === this.canvas) {
      const ray = this._ray(e);
      const hit = this.app.hitPart(ray);
      if (hit) {
        const pid = hit.object.userData.partId;
        this.longPressTimer = setTimeout(() => {
          if (this.tap && this.tap.moved < 10 && this.pointers.size === 1) {
            this.tap.consumed = true;
            this.app.toggleSelect(pid);
            try { navigator.vibrate?.(15); } catch (_) {}
          }
        }, 560);
      } else if (tool === 'sketch') {
        this._sketchDown(e);
      }
    }
  }

  _onMove(e) {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.drag && this.drag.pointerId === e.pointerId) {
      e.stopPropagation();
      e.preventDefault();
      this._updateGizmoDrag(e);
      return;
    }

    if (this.stroke && this.stroke.id === e.pointerId) {
      e.stopPropagation();
      e.preventDefault();
      const dx = e.clientX - this.stroke.startX, dy = e.clientY - this.stroke.startY;
      this.stroke.moved = Math.max(this.stroke.moved, Math.hypot(dx, dy));
      const ray = this._ray(e);
      if (this.stroke.mode === 'draw') this.app.drawMove(ray, e, this.stroke);
      else if (this.stroke.mode === 'sketch') this.app.sketchDragMove(ray, e, this.stroke);
      return;
    }

    if (this.tap) {
      const dx = e.clientX - this.tap.x, dy = e.clientY - this.tap.y;
      this.tap.moved = Math.max(this.tap.moved || 0, Math.hypot(dx, dy));
      if (this.tap.moved > 10) this._cancelLongPress();
      if (this.tap.sketch) {
        // sketch overlay drag = orbit: forward events manually is complex; just cancel the tap
        if (this.tap.moved > 10) { /* no orbit from overlay */ }
      }
    } else if (!this.drag && this.app.gizmo.active && ORBIT_TOOLS.has(this.tool)) {
      const ray = this._ray(e);
      const pick = this.app.gizmo.hitTest(ray);
      this.app.gizmo.setHover(pick);
      if (e.target === this.canvas) this.canvas.style.cursor = pick ? 'grab' : (this.tool === 'select' && this.app.hitPart(ray) ? 'pointer' : '');
    }
  }

  _onUp(e) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);
    this._release(e);

    if (this.drag && this.drag.pointerId === e.pointerId) {
      e.stopPropagation();
      this._endGizmoDrag();
      return;
    }
    if (this.stroke && this.stroke.id === e.pointerId) {
      e.stopPropagation();
      this._finishStroke();
      return;
    }
    const tap = this.tap;
    this.tap = null;
    this._cancelLongPress();
    if (!tap || tap.id !== e.pointerId) return;
    if (tap.multi || tap.consumed) return;
    const dt = performance.now() - tap.t;
    if (dt > TAP_MS || (tap.moved || 0) > TAP_PX) return;

    if (tap.sketch) {
      e.stopPropagation();
      const ray = this._ray(e);
      this.app.sketchTapAt(ray, e);
      return;
    }

    const tool = tap.tool;
    const ray = this._ray(e);
    if (ORBIT_TOOLS.has(tool)) {
      if (tool === 'sketch') { this.app.sketchTapAt(ray, e); return; }
      this._orbitTap(ray, e);
    } else if (tool === 'add') {
      this.app.addAtRay(ray, e);
    } else if (tool === 'paint') {
      const hit = this.app.hitPart(ray);
      if (hit) this.app.paintPart(hit.object.userData.partId);
      else this.app.toast('Tap a part to paint it', 'warn');
    } else if (tool === 'delete') {
      const hit = this.app.hitPart(ray);
      if (hit) this.app.deletePart(hit.object.userData.partId);
    } else if (tool === 'boolean') {
      const hit = this.app.hitPart(ray);
      if (hit) this.app.toggleSelect(hit.object.userData.partId);
    } else if (tool === 'measure') {
      this.app.measureTap(ray);
    }
  }

  _onCancel(e) {
    if (this.drag && this.drag.pointerId === e.pointerId) { this._cancelGizmoDrag(); this.pointers.delete(e.pointerId); return; }
    if (this.stroke && this.stroke.id === e.pointerId) { this._finishStroke(); this.pointers.delete(e.pointerId); return; }
    this.pointers.delete(e.pointerId);
    this._cancelLongPress();
    this.tap = null;
  }

  _orbitTap(ray, e) {
    const hit = this.app.hitPart(ray);
    if (!hit) {
      this.app.model.clearSelection();
      this.lastTap.id = null;
      return;
    }
    const id = hit.object.userData.partId;
    const now = performance.now();
    const isDouble = this.lastTap.id === id && now - this.lastTap.time < 340;
    this.lastTap = { id, time: now };
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      this.app.toggleSelect(id);
      return;
    }
    if (isDouble) {
      this.app.model.setSelection([id]);
      this.app.focusSelection();
      return;
    }
    this.app.model.setSelection([id]);
  }

  _capture(e) {
    try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
  }
  _release(e) {
    try { if (this.canvas.hasPointerCapture?.(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId); } catch (_) {}
  }

  _cancelLongPress() {
    if (this.longPressTimer) { clearTimeout(this.longPressTimer); this.longPressTimer = null; }
  }

  /* ------------------------- gizmo dragging ------------------------- */

  _startGizmoDrag(pick, e, ray) {
    const app = this.app;
    const g = app.gizmo;
    const handle = pick.userData.handle;
    const center = g.center.clone();
    const camDir = new THREE.Vector3();
    app.vp.camera.getWorldDirection(camDir);
    const drag = {
      pointerId: e.pointerId, handle, center, camDir: camDir.clone(), size: g.size,
      started: false, baseline: new Map(), camQuat: app.vp.camera.quaternion.clone(),
    };
    // baseline local transforms
    for (const id of app.model.selection) {
      const p = app.model.get(id);
      if (!p) continue;
      drag.baseline.set(id, {
        pos: new THREE.Vector3(...p.pos), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(...p.rot)), scale: new THREE.Vector3(...p.scale),
      });
    }
    const kind = handle.kind;
    if (kind === 'moveAxis' || kind === 'scaleAxis') {
      const A = AXIS[handle.axis].clone();
      // plane containing axis, as perpendicular to camera as possible
      const n = new THREE.Vector3().crossVectors(camDir, A);
      if (n.lengthSq() < 1e-4) n.set(0, 1, 0).cross(A);
      if (n.lengthSq() < 1e-4) n.set(1, 0, 0).cross(A);
      n.normalize();
      drag.A = A; drag.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, center);
      const p0 = ray.ray.intersectPlane(drag.plane, new THREE.Vector3());
      drag.p0 = p0 || center.clone();
    } else if (kind === 'movePlane') {
      const normals = { xy: new THREE.Vector3(0, 0, 1), xz: new THREE.Vector3(0, 1, 0), yz: new THREE.Vector3(1, 0, 0) };
      drag.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normals[handle.plane], center);
      drag.p0 = ray.ray.intersectPlane(drag.plane, new THREE.Vector3()) || center.clone();
    } else if (kind === 'moveView') {
      drag.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camDir, center);
      drag.p0 = ray.ray.intersectPlane(drag.plane, new THREE.Vector3()) || center.clone();
    } else if (kind === 'rotateAxis' || kind === 'rotateView') {
      const A = kind === 'rotateView' ? camDir.clone() : AXIS[handle.axis].clone();
      drag.A = A;
      drag.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(A, center);
      const p0 = ray.ray.intersectPlane(drag.plane, new THREE.Vector3());
      drag.p0 = p0 || center.clone();
      drag.v0 = drag.p0.clone().sub(center);
      if (drag.v0.lengthSq() < 1e-8) drag.v0.set(1, 0, 0);
      drag.v0.normalize();
      const coords = this._ring2D(center, A, e);
      drag.a0 = coords;
    } else if (kind === 'scaleUniform') {
      drag.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camDir, center);
      const p0 = ray.ray.intersectPlane(drag.plane, new THREE.Vector3()) || center.clone();
      drag.p0 = p0;
      drag.d0 = p0.distanceTo(center);
    }
    this.drag = drag;
    app.gizmo.setHover(null);
    this.canvas.style.cursor = 'grabbing';
    document.body.classList.add('dragging');
    if (app.onGizmoDragStart) app.onGizmoDragStart(handle);
  }

  _ring2D(center, axis, e) {
    // 2D angle of pointer around projected center, in the plane's orientation
    const vp = this.app.vp;
    const r = vp.camera.position.clone().sub(center).normalize();
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), r).normalize();
    if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
    const up = new THREE.Vector3().crossVectors(r, right).normalize();
    const c = center.clone().project(vp.camera);
    const n = this._ndc(e);
    const dx = n.x - c.x;
    const dy = -(n.y - c.y) * (vp.height / vp.width) * (vp.width / vp.height); // NDC y is already aspect-independent
    void right; void up; void axis;
    return Math.atan2(dy, dx);
  }

  _updateGizmoDrag(e) {
    const drag = this.drag;
    if (!drag) return;
    const app = this.app;
    const ray = this._ray(e);
    const snap = app.opts.snap && !e.shiftKey;
    const h = drag.handle;
    let M = null;

    if (h.kind === 'moveAxis') {
      const p1 = ray.ray.intersectPlane(drag.plane, new THREE.Vector3());
      if (!p1) return;
      let d = p1.sub(drag.p0).dot(drag.A);
      if (snap) d = Math.round(d / SNAP_MOVE) * SNAP_MOVE;
      M = new THREE.Matrix4().makeTranslation(drag.A.x * d, drag.A.y * d, drag.A.z * d);
      drag.lastInfo = d;
    } else if (h.kind === 'movePlane' || h.kind === 'moveView') {
      const p1 = ray.ray.intersectPlane(drag.plane, new THREE.Vector3());
      if (!p1) return;
      const delta = p1.sub(drag.p0);
      if (snap) { delta.x = Math.round(delta.x / SNAP_MOVE) * SNAP_MOVE; delta.y = Math.round(delta.y / SNAP_MOVE) * SNAP_MOVE; delta.z = Math.round(delta.z / SNAP_MOVE) * SNAP_MOVE; }
      M = new THREE.Matrix4().makeTranslation(delta.x, delta.y, delta.z);
      drag.lastInfo = delta.length();
    } else if (h.kind === 'rotateAxis' || h.kind === 'rotateView') {
      let angle = null;
      const p1 = ray.ray.intersectPlane(drag.plane, new THREE.Vector3());
      if (p1) {
        const v1 = p1.clone().sub(drag.center);
        if (v1.lengthSq() > 1e-8) {
          v1.normalize();
          const cross = new THREE.Vector3().crossVectors(drag.v0, v1);
          let a = Math.atan2(cross.dot(drag.A), drag.v0.dot(v1));
          // unwrap relative to previous? plane method is absolute from drag start so fine
          angle = a;
        }
      }
      if (angle === null) {
        // edge-on ring: fall back to screen-space angle around projected centre
        const a1 = this._ring2D(drag.center, drag.A, e);
        angle = a1 - drag.a0;
        if (drag.A.dot(drag.camDir) > 0) angle = -angle;
      }
      if (snap) angle = Math.round(angle / SNAP_ROT) * SNAP_ROT;
      const q = new THREE.Quaternion().setFromAxisAngle(drag.A, angle);
      const R = new THREE.Matrix4().makeRotationFromQuaternion(q);
      const C = drag.center;
      M = new THREE.Matrix4().makeTranslation(C.x, C.y, C.z).multiply(R).multiply(new THREE.Matrix4().makeTranslation(-C.x, -C.y, -C.z));
      drag.lastInfo = (angle * 180) / Math.PI;
    } else if (h.kind === 'scaleAxis') {
      const p1 = ray.ray.intersectPlane(drag.plane, new THREE.Vector3());
      if (!p1) return;
      const d = p1.sub(drag.p0).dot(drag.A);
      let f = 1 + d / (drag.size * 0.85);
      f = Math.max(0.03, f);
      if (snap) f = Math.max(0.05, Math.round(f / 0.05) * 0.05);
      const s = new THREE.Vector3(1, 1, 1);
      s[h.axis] = f;
      const C = drag.center;
      M = new THREE.Matrix4().makeTranslation(C.x, C.y, C.z).multiply(new THREE.Matrix4().makeScale(s.x, s.y, s.z)).multiply(new THREE.Matrix4().makeTranslation(-C.x, -C.y, -C.z));
      drag.lastInfo = f;
    } else if (h.kind === 'scaleUniform') {
      const p1 = ray.ray.intersectPlane(drag.plane, new THREE.Vector3());
      if (!p1) return;
      const d1 = p1.distanceTo(drag.center);
      let f = 1 + (d1 - drag.d0) / (drag.size * 0.85);
      f = Math.max(0.03, f);
      if (snap) f = Math.max(0.05, Math.round(f / 0.05) * 0.05);
      const C = drag.center;
      M = new THREE.Matrix4().makeTranslation(C.x, C.y, C.z).multiply(new THREE.Matrix4().makeScale(f, f, f)).multiply(new THREE.Matrix4().makeTranslation(-C.x, -C.y, -C.z));
      drag.lastInfo = f;
    }
    if (!M) return;

    if (!drag.started) {
      // skip no-op start
      drag.started = true;
      app.model.beginAction();
    }
    app.applyWorldMatrixToSelection(M, drag.baseline);
    if (app.onGizmoDrag) app.onGizmoDrag(h, drag.lastInfo);
  }

  _endGizmoDrag() {
    const drag = this.drag;
    this.drag = null;
    this.canvas.style.cursor = '';
    document.body.classList.remove('dragging');
    if (drag?.started) this.app.model.finishAction();
    if (this.app.onGizmoDragEnd) this.app.onGizmoDragEnd();
    // re-evaluate hover under pointer
    this.app.gizmo.setHover(null);
  }

  _cancelGizmoDrag() {
    const drag = this.drag;
    this.drag = null;
    this.canvas.style.cursor = '';
    document.body.classList.remove('dragging');
    if (drag?.started) this.app.model.cancelAction?.();
  }

  _finishStroke() {
    const s = this.stroke;
    this.stroke = null;
    if (!s) return;
    if (s.mode === 'draw') this.app.drawUp(s);
  }
}
