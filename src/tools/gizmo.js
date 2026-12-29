import * as THREE from 'three';

const AXIS = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
};
const AXIS_COLOR = { x: 0xff5d6c, y: 0x57f2a4, z: 0x3ee8ff };
const PLANE_COLOR = { xy: 0xffd166, xz: 0x5ef2d6, yz: 0x7ab8ff };
const GIZMO_PX = 104;

/**
 * Holographic transform gizmo — built for touch (fat invisible pick volumes)
 * with translate / rotate / scale modes. Drag maths live in PointerController.
 */
export class Gizmo {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'gizmo';
    this.root.renderOrder = 999;
    this.root.visible = false;
    this.mode = 'translate';
    this.visuals = [];
    this.picks = [];
    this.hover = null;
    this.hovered = null;
    this.size = 1;
    this.center = new THREE.Vector3();
    this.viewRing = null;
    this.modeGroups = {};
    for (const mode of ['translate', 'rotate', 'scale']) {
      const g = new THREE.Group();
      g.visible = false;
      this.root.add(g);
      this.modeGroups[mode] = g;
      this._buildMode(mode, g);
    }
    this._setModeVisible(this.mode);
  }

  _mat(color, opacity = 1) {
    return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, toneMapped: false, fog: false });
  }

  _pickMat() {
    return new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false, colorWrite: false });
  }

  _addHandle(group, { visualGeo, visualMat, pickGeo, handle, viewRing = false }) {
    const visual = new THREE.Mesh(visualGeo, visualMat);
    visual.renderOrder = 1000;
    visual.userData.isHelper = true;
    visual.userData.baseColor = visualMat.color.getHex();
    visual.userData.handle = handle;
    const pick = new THREE.Mesh(pickGeo, this._pickMat());
    pick.renderOrder = 1001;
    pick.userData.isHelper = true;
    pick.userData.handle = handle;
    pick.userData.visual = visual;
    if (viewRing) {
      // screen-space ring: handled separately (not scaled/oriented with root orientation)
      pick.userData.viewRing = true;
      visual.userData.viewRing = true;
    }
    group.add(visual, pick);
    this.visuals.push(visual);
    this.picks.push(pick);
    return { visual, pick };
  }

  _buildMode(mode, g) {
    if (mode === 'translate' || mode === 'scale') {
      for (const axis of ['x', 'y', 'z']) {
        const mat = this._mat(AXIS_COLOR[axis]);
        const rot = axis === 'x' ? new THREE.Euler(0, 0, -Math.PI / 2) : axis === 'z' ? new THREE.Euler(Math.PI / 2, 0, 0) : new THREE.Euler(0, 0, 0);
        const q = new THREE.Quaternion().setFromEuler(rot);
        let shaft, head, pickShaft, pickHead;
        if (mode === 'translate') {
          shaft = new THREE.CylinderGeometry(0.022, 0.022, 0.62, 10).translate(0, 0.45, 0).applyQuaternion(q);
          head = new THREE.ConeGeometry(0.075, 0.2, 16).translate(0, 0.86, 0).applyQuaternion(q);
          pickShaft = new THREE.CylinderGeometry(0.11, 0.11, 0.95, 8).translate(0, 0.5, 0).applyQuaternion(q);
          pickHead = new THREE.ConeGeometry(0.17, 0.3, 8).translate(0, 0.86, 0).applyQuaternion(q);
        } else {
          shaft = new THREE.CylinderGeometry(0.018, 0.018, 0.66, 10).translate(0, 0.45, 0).applyQuaternion(q);
          head = new THREE.BoxGeometry(0.13, 0.13, 0.13).translate(0, 0.84, 0).applyQuaternion(q);
          pickShaft = new THREE.CylinderGeometry(0.11, 0.11, 0.95, 8).translate(0, 0.5, 0).applyQuaternion(q);
          pickHead = new THREE.BoxGeometry(0.26, 0.26, 0.26).translate(0, 0.84, 0).applyQuaternion(q);
        }
        const handle = { kind: mode === 'translate' ? 'moveAxis' : 'scaleAxis', axis };
        this._addHandle(g, { visualGeo: shaft, visualMat: mat.clone(), pickGeo: pickShaft, handle });
        this._addHandle(g, { visualGeo: head, visualMat: mat.clone(), pickGeo: pickHead, handle });
      }
      if (mode === 'translate') {
        // plane handles
        const planes = { xy: [0.27, 0.27, 0], xz: [0.27, 0, 0.27], yz: [0, 0.27, 0.27] };
        const planeRots = { xy: [0, 0, 0], xz: [-Math.PI / 2, 0, 0], yz: [0, Math.PI / 2, 0] };
        for (const key of ['xy', 'xz', 'yz']) {
          const mat = this._mat(PLANE_COLOR[key], 0.55);
          const vis = new THREE.PlaneGeometry(0.19, 0.19);
          const pick = new THREE.PlaneGeometry(0.27, 0.27);
          const p = new THREE.Vector3(...planes[key]);
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...planeRots[key]));
          vis.applyQuaternion(q); pick.applyQuaternion(q);
          const handle = { kind: 'movePlane', plane: key };
          const a = this._addHandle(g, { visualGeo: vis, visualMat: mat.clone(), pickGeo: pick, handle });
          a.visual.position.copy(p); a.pick.position.copy(p);
        }
      }
      // centre free handle
      const centreMat = this._mat(0xffffff, mode === 'translate' ? 0.85 : 0.95);
      const cVis = mode === 'translate' ? new THREE.SphereGeometry(0.065, 16, 12) : new THREE.BoxGeometry(0.15, 0.15, 0.15);
      const cPick = mode === 'translate' ? new THREE.SphereGeometry(0.16, 8, 6) : new THREE.BoxGeometry(0.3, 0.3, 0.3);
      this._addHandle(g, {
        visualGeo: cVis, visualMat: centreMat, pickGeo: cPick,
        handle: { kind: mode === 'translate' ? 'moveView' : 'scaleUniform', axis: 'all' },
      });
    } else if (mode === 'rotate') {
      const torusGeo = new THREE.TorusGeometry(0.8, 0.02, 8, 72);
      const pickGeo = new THREE.TorusGeometry(0.8, 0.1, 6, 36);
      const qMap = { x: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)), y: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), z: new THREE.Quaternion() };
      for (const axis of ['x', 'y', 'z']) {
        const mat = this._mat(AXIS_COLOR[axis]);
        const vis = torusGeo.clone().applyQuaternion(qMap[axis]);
        const pick = pickGeo.clone().applyQuaternion(qMap[axis]);
        this._addHandle(g, { visualGeo: vis, visualMat: mat.clone(), pickGeo: pick, handle: { kind: 'rotateAxis', axis } });
      }
      // screen-space rotation ring (billboarded)
      const viewMat = this._mat(0xffffff, 0.8);
      const vr = this._addHandle(g, {
        visualGeo: new THREE.TorusGeometry(1.02, 0.016, 8, 80),
        visualMat: viewMat, pickGeo: new THREE.TorusGeometry(1.02, 0.09, 6, 40),
        handle: { kind: 'rotateView', axis: 'view' }, viewRing: true,
      });
      this.viewRing = vr;
    }
  }

  _setModeVisible(mode) {
    for (const [k, g] of Object.entries(this.modeGroups)) g.visible = k === mode;
  }

  setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this._setModeVisible(mode);
    this.setHover(null);
  }

  get active() { return this.root.visible; }

  show(on) { this.root.visible = on; if (!on) this.setHover(null); }

  /** Update placement + constant screen size. `viewQuat` is the camera world quaternion. */
  update(center, viewQuat, camera, height) {
    if (!this.root.visible) return;
    this.center.copy(center);
    const d = camera.position.distanceTo(center);
    const fov = (camera.fov * Math.PI) / 180;
    const px = (2 * Math.tan(fov / 2) * d) / Math.max(1, height);
    this.size = px * GIZMO_PX;
    this.root.position.copy(center);
    this.root.scale.setScalar(this.size);
    // billboard view ring + its pick
    for (const m of this.visuals) {
      if (m.userData.viewRing) {
        m.quaternion.copy(viewQuat);
      }
    }
    for (const p of this.picks) {
      if (p.userData.viewRing) p.quaternion.copy(viewQuat);
    }
  }

  /** highlight a handle key on hover; pass null to clear */
  setHover(pick) {
    if (this.hovered === pick) return;
    if (this.hovered) this._colorPick(this.hovered, null);
    this.hovered = pick || null;
    if (pick) this._colorPick(pick, 0xffe45e);
  }

  _colorPick(pick, hex) {
    const vis = pick.userData.visual;
    if (!vis) return;
    if (hex === null) vis.material.color.setHex(vis.userData.baseColor);
    else vis.material.color.setHex(hex);
  }

  hitTest(raycaster) {
    if (!this.root.visible) return null;
    this.root.updateMatrixWorld(true);
    // only picks belonging to the active mode group are eligible
    const group = this.modeGroups[this.mode];
    const picks = this.picks.filter((p) => p.parent === group);
    const hits = raycaster.intersectObjects(picks, false);
    return hits.length ? hits[0].object : null;
  }
}

export { AXIS, AXIS_COLOR };
