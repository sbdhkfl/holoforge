import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { normalizeForCSG } from './geometry.js';
import { download } from './util.js';

/* ----------------------------- project save / load ----------------------------- */

function encodeGeometry(geo) {
  const g = normalizeForCSG(geo);
  const pos = g.attributes.position.array;
  const nor = g.attributes.normal.array;
  const r = (arr) => Array.from(arr, (v) => Math.round(v * 1e5) / 1e5);
  return { position: r(pos), normal: r(nor) };
}

export function serializeProject(app) {
  const data = app.model.serialize();
  data.format = 'holoforge-project';
  data.version = 1;
  data.name = app.projectName;
  data.savedAt = new Date().toISOString();
  data.brush = { ...app.brush };
  data.parts = data.parts.map((p) => {
    const { _geometry, ...rest } = p;
    if (_geometry) rest.geometry = encodeGeometry(_geometry);
    return rest;
  });
  return data;
}

export function saveProject(app) {
  const data = serializeProject(app);
  const safe = (app.projectName || 'holoforge').replace(/[^\w\-]+/g, '_');
  download(`${safe}.holo.json`, JSON.stringify(data), 'application/json');
  app.toast('Project saved as .holo.json', 'ok');
}

export function loadProjectData(app, data) {
  if (!data || data.format !== 'holoforge-project' || !Array.isArray(data.parts)) {
    throw new Error('This file is not a HOLOFORGE project.');
  }
  app.resetTransientState();
  app.model.load(data);
  app.projectName = data.name || 'Untitled Build';
  if (data.brush) app.brush = { ...data.brush };
  app.vp.setSection({ ...app.vp.section, ...(data.section || {}) });
  app.bus.emit('project');
  app.bus.emit('view');
  app.toast(`Opened “${app.projectName}” · ${app.model.parts.length} parts`, 'ok');
}

/* ----------------------------- exports ----------------------------- */

function exportGroup(app, selectedOnly) {
  const group = new THREE.Group();
  group.name = app.projectName || 'HoloForge Export';
  const list = selectedOnly ? app.model.selectedParts() : app.model.parts.filter((p) => p.visible !== false);
  for (const p of list) {
    const rec = app.model.rec(p.id);
    if (!rec) continue;
    const mesh = new THREE.Mesh(rec.geo, rec.mesh.material);
    mesh.name = p.name || 'Part';
    mesh.position.copy(rec.mesh.position);
    mesh.quaternion.copy(rec.mesh.quaternion);
    mesh.scale.copy(rec.mesh.scale);
    mesh.updateMatrix();
    group.add(mesh);
  }
  group.updateMatrixWorld(true);
  return { group, count: list.length };
}

export function exportGLB(app, selectedOnly = false) {
  const { group, count } = exportGroup(app, selectedOnly);
  if (!count) { app.toast('Nothing to export', 'warn'); return; }
  const exporter = new GLTFExporter();
  exporter.parse(
    group,
    (result) => {
      download(`${safeName(app)}.glb`, new Blob([result], { type: 'model/gltf-binary' }), 'model/gltf-binary');
      app.toast(`Exported GLB · ${count} parts`, 'ok');
    },
    (err) => { console.error(err); app.toast('GLB export failed: ' + (err?.message || err), 'err'); },
    { binary: true, onlyVisible: true },
  );
}

export function exportSTL(app, selectedOnly = false) {
  const { group, count } = exportGroup(app, selectedOnly);
  if (!count) { app.toast('Nothing to export', 'warn'); return; }
  try {
    const exporter = new STLExporter();
    const data = exporter.parse(group, { binary: true });
    download(`${safeName(app)}.stl`, new Blob([data], { type: 'model/stl' }), 'model/stl');
    app.toast(`Exported STL · ${count} parts (ready for 3D printing)`, 'ok');
  } catch (err) {
    console.error(err);
    app.toast('STL export failed: ' + (err?.message || err), 'err');
  }
}

export function exportPNG(app) {
  // Make sure the current frame is drawn, hide transform helpers for a clean shot
  const g = app.gizmo.root;
  const wasVisible = g.visible;
  g.visible = false;
  app.vp.renderer.render(app.vp.scene, app.vp.camera);
  app.vp.canvas.toBlob((blob) => {
    if (blob) download(`${safeName(app)}.png`, blob, 'image/png');
    app.toast('Snapshot saved as PNG', 'ok');
  }, 'image/png');
  g.visible = wasVisible;
}

function safeName(app) {
  return (app.projectName || 'holoforge').replace(/[^\w\-]+/g, '_').slice(0, 48) || 'holoforge';
}

/* ----------------------------- imports ----------------------------- */

function fitAndCenter(geo) {
  const g = normalizeForCSG(geo);
  g.computeBoundingBox();
  const bb = g.boundingBox;
  const c = bb.getCenter(new THREE.Vector3());
  g.translate(-c.x, -c.y, -c.z);
  const size = bb.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);
  if (maxDim > 1e-6) {
    const s = 1 / maxDim;
    g.scale(s, s, s);
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

function mergeObjectGeometry(root) {
  root.updateMatrixWorld(true);
  const geos = [];
  root.traverse((o) => {
    if (o.isMesh && o.geometry) {
      const g = normalizeForCSG(o.geometry);
      g.applyMatrix4(o.matrixWorld);
      geos.push(g);
    }
  });
  if (!geos.length) return null;
  return geos.length === 1 ? geos[0] : (mergeGeometries(geos, false) || geos[0]);
}

export async function importFile(app, file) {
  const name = file.name || 'import';
  const ext = name.toLowerCase().split('.').pop();
  try {
    if (ext === 'json' || ext === 'holo') {
      const text = await file.text();
      loadProjectData(app, JSON.parse(text));
      return;
    }
    let geo = null;
    if (ext === 'stl') {
      const buf = await file.arrayBuffer();
      geo = new STLLoader().parse(buf);
    } else if (ext === 'obj') {
      const text = await file.text();
      const obj = new OBJLoader().parse(text);
      geo = mergeObjectGeometry(obj);
    } else if (ext === 'glb' || ext === 'gltf') {
      const buf = await file.arrayBuffer();
      const gltf = await new GLTFLoader().parseAsync(buf, '');
      geo = mergeObjectGeometry(gltf.scene);
    } else {
      app.toast(`Unsupported file type “.${ext}” — use .holo.json, .glb, .gltf, .stl or .obj`, 'err');
      return;
    }
    if (!geo) throw new Error('No mesh found in the file');
    const fitted = fitAndCenter(geo);
    app.resetTransientState();
    const baseName = name.replace(/\.[^.]+$/, '');
    const part = app.model.addPart({
      name: baseName, shape: 'mesh', params: {}, material: 'steel', color: '#b9c6d0',
      pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1], _geometry: fitted,
    }, { select: true, commit: true });
    // put the imported mesh on the floor at the origin
    const bb = fitted.boundingBox.clone();
    app.model.update(part.id, { pos: [0, -bb.min.y, 0] }, { commit: true });
    app.focusSelection();
    app.setTool('move');
    app.toast(`Imported ${name} as a 3D part (fits 1 m)`, 'ok');
  } catch (err) {
    console.error(err);
    app.toast('Import failed: ' + (err?.message || err), 'err');
  }
}
