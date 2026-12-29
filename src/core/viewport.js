import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { edgeMaterial } from './materials.js';

/**
 * Viewport — owns renderer, scene, camera, orbit + transform controls,
 * lighting, environment, grid, glow backdrop and the section clip plane.
 */
export class Viewport {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.localClippingEnabled = true;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#050a12');
    this.scene.fog = new THREE.FogExp2('#050a12', 0.028);

    // camera
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.01, 120);
    this.camera.position.set(2.4, 1.9, 3.1);

    // orbit controls (mouse + 1-finger orbit + 2-finger pinch/pan)
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.rotateSpeed = 0.85;
    this.controls.zoomSpeed = 0.9;
    this.controls.panSpeed = 0.8;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 0.06;
    this.controls.maxDistance = 40;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.target.set(0, 0.3, 0);
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };

    // environment (procedural studio — no external HDR needed, works offline)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this._setupLights();
    this._setupGrid();
    this._setupBackdrop();
    this._setupSection();

    // glow halo: a thin inverted shell rendered behind models for a hologram rim
    this.world = new THREE.Group();
    this.world.name = 'world';
    this.scene.add(this.world);

    this.resize();
    window.addEventListener('resize', () => this.resize());
    if (window.ResizeObserver) new ResizeObserver(() => this.resize()).observe(canvas.parentElement || canvas);
  }

  _setupLights() {
    const hemi = new THREE.HemisphereLight(0x9fdcff, 0x0a1420, 0.55);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 2.3);
    key.position.set(3.2, 5.5, 4.0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -4; key.shadow.camera.right = 4;
    key.shadow.camera.top = 4; key.shadow.camera.bottom = -4;
    key.shadow.camera.near = 0.5; key.shadow.camera.far = 20;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 4;
    this.scene.add(key);
    this.keyLight = key;

    const rim = new THREE.DirectionalLight(0x3ee8ff, 1.3);
    rim.position.set(-4.5, 2.2, -3.5);
    this.scene.add(rim);
    const warm = new THREE.DirectionalLight(0xffb060, 0.55);
    warm.position.set(1.5, 1.0, -4.5);
    this.scene.add(warm);
  }

  _setupGrid() {
    const grid = new THREE.GridHelper(24, 96, 0x2b8aa3, 0x123746);
    grid.material.transparent = true;
    grid.material.opacity = 0.55;
    grid.material.depthWrite = false;
    grid.position.y = -0.001;
    this.grid = grid;
    this.scene.add(grid);

    // soft shadow catcher so parts feel grounded
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.32, color: 0x000a12 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), shadowMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.002;
    floor.receiveShadow = true;
    floor.name = 'shadow-floor';
    this.scene.add(floor);

    // glowing floor rings
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x1f7f9c, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false });
    for (const [r, w] of [[2.2, 0.012], [4.4, 0.016], [7.0, 0.02]]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(r - w, r + w, 128), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.0005;
      this.scene.add(ring);
    }
  }

  _setupBackdrop() {
    // starfield points far away for depth
    const n = 600;
    const pos = new Float32Array(n * 3);
    let seed = 1337;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < n; i++) {
      const r = 28 + rnd() * 30;
      const th = rnd() * Math.PI * 2;
      const ph = Math.acos(rnd() * 1.6 - 0.8);
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = Math.abs(r * Math.cos(ph)) * 0.7 + 1;
      pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color: 0x6fd8ff, size: 0.12, transparent: true, opacity: 0.55, depthWrite: false, fog: false });
    this.stars = new THREE.Points(g, m);
    this.scene.add(this.stars);
  }

  _setupSection() {
    this.clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.0);
    this.section = { enabled: false, axis: 'x', offset: 0, flip: false };
    // visual plane indicator
    const pg = new THREE.PlaneGeometry(4, 4);
    const pm = new THREE.MeshBasicMaterial({ color: 0xffb547, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false });
    this.sectionPlaneMesh = new THREE.Mesh(pg, pm);
    this.sectionPlaneMesh.visible = false;
    this.sectionPlaneMesh.renderOrder = 2;
    this.scene.add(this.sectionPlaneMesh);
    this._updateSectionPlane();
  }

  _updateSectionPlane() {
    const s = this.section;
    const n = new THREE.Vector3(s.axis === 'x' ? 1 : 0, s.axis === 'y' ? 1 : 0, s.axis === 'z' ? 1 : 0);
    if (s.flip) n.negate();
    this.clipPlane.normal.copy(n);
    this.clipPlane.constant = s.flip ? s.offset : -s.offset;
    this.sectionPlaneMesh.visible = s.enabled;
    if (s.enabled) {
      this.sectionPlaneMesh.position.copy(n).multiplyScalar(s.offset);
      this.sectionPlaneMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    }
  }

  setSection(patch) {
    Object.assign(this.section, patch);
    this._updateSectionPlane();
    const planes = this.section.enabled ? [this.clipPlane] : [];
    this.scene.traverse((o) => {
      if (o.isMesh && o.userData.clipSection) {
        o.material.clippingPlanes = planes;
        o.material.needsUpdate = true;
      }
    });
    edgeMaterial.clippingPlanes = planes;
    edgeMaterial.needsUpdate = true;
  }

  resize() {
    const parent = this.canvas.parentElement || document.body;
    const w = Math.max(1, parent.clientWidth || window.innerWidth);
    const h = Math.max(1, parent.clientHeight || window.innerHeight);
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** World units per screen pixel at a given world point (for touch-friendly handles) */
  pixelSizeAt(point) {
    const d = this.camera.position.distanceTo(point);
    const fov = (this.camera.fov * Math.PI) / 180;
    return (2 * Math.tan(fov / 2) * d) / Math.max(1, this.height);
  }

  /** Smoothly fly camera to frame a world-space box */
  frameBox(box, duration = 450) {
    if (!box || box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const radius = Math.max(size.length() * 0.5, 0.12);
    const fov = (this.camera.fov * Math.PI) / 180;
    const dist = (radius / Math.sin(fov / 2)) * 1.05;
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    if (dir.lengthSq() < 1e-6) dir.set(1, 0.8, 1).normalize();
    const targetPos = center.clone().add(dir.multiplyScalar(dist));
    this.flyTo(targetPos, center, duration);
  }

  flyTo(pos, target, duration = 450) {
    const p0 = this.camera.position.clone();
    const t0 = this.controls.target.clone();
    const start = performance.now();
    if (this._fly) cancelAnimationFrame(this._fly);
    const step = (now) => {
      const k = Math.min(1, (now - start) / duration);
      const e = 1 - Math.pow(1 - k, 3);
      this.camera.position.lerpVectors(p0, pos, e);
      this.controls.target.lerpVectors(t0, target, e);
      this.controls.update();
      if (k < 1) this._fly = requestAnimationFrame(step);
      else this._fly = null;
    };
    this._fly = requestAnimationFrame(step);
  }

  setView(name) {
    this.world.updateMatrixWorld(true);
    const box = new THREE.Box3();
    let any = false;
    this.world.traverse((o) => {
      if (o.isMesh && o.visible && !o.userData.isHelper) {
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
        box.union(b); any = true;
      }
    });
    if (!any) box.set(new THREE.Vector3(-0.6, 0, -0.6), new THREE.Vector3(0.6, 1.2, 0.6));
    const c = box.getCenter(new THREE.Vector3());
    const r = Math.max(box.getSize(new THREE.Vector3()).length() * 0.5, 0.3);
    const d = r * 2.6;
    const dirs = { front: [0, 0.15, 1], back: [0, 0.15, -1], left: [-1, 0.15, 0], right: [1, 0.15, 0], top: [0, 1, 0.001], iso: [1, 0.75, 1] };
    const v = new THREE.Vector3(...(dirs[name] || dirs.iso)).normalize();
    this.flyTo(c.clone().add(v.multiplyScalar(d)), c, 500);
  }
}
