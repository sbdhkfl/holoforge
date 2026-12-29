import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import helvetiker from '../assets/helvetiker_regular.typeface.json';

let FONT = null;
function getFont() {
  if (!FONT) FONT = new FontLoader().parse(helvetiker);
  return FONT;
}

const PI = Math.PI;

/* ------------------------------------------------------------------ */
/* 2D outline shapes (used by extrude + gear + sketches)               */
/* ------------------------------------------------------------------ */

export function starPoints(outer = 0.5, inner = 0.22, points = 5) {
  const pts = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return pts;
}

export function polygonPoints(radius = 0.5, sides = 6, rotation = -PI / 2) {
  const pts = [];
  for (let i = 0; i < sides; i++) {
    const a = rotation + (i / sides) * Math.PI * 2;
    pts.push([Math.cos(a) * radius, Math.sin(a) * radius]);
  }
  return pts;
}

export function gearPoints(teeth = 12, rOuter = 0.5, rRoot = 0.4) {
  const pts = [];
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const t = step * 0.28;
    pts.push([Math.cos(a - t) * rRoot, Math.sin(a - t) * rRoot]);
    pts.push([Math.cos(a - t * 0.55) * rOuter, Math.sin(a - t * 0.55) * rOuter]);
    pts.push([Math.cos(a + t * 0.55) * rOuter, Math.sin(a + t * 0.55) * rOuter]);
    pts.push([Math.cos(a + t) * rRoot, Math.sin(a + t) * rRoot]);
  }
  return pts;
}

export function heartPoints(scale = 0.5) {
  const pts = [];
  const n = 48;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push([(x / 17) * scale, (y / 17) * scale]);
  }
  return pts;
}

export function arrowPoints(w = 0.5, h = 0.6) {
  return [
    [-w * 0.25, -h * 0.5], [w * 0.25, -h * 0.5], [w * 0.25, h * 0.1], [w * 0.5, h * 0.1],
    [0, h * 0.5], [-w * 0.5, h * 0.1], [-w * 0.25, h * 0.1],
  ];
}

export function crossPoints(size = 0.5, thick = 0.32) {
  const a = size, b = size * thick;
  return [[-b, -a], [b, -a], [b, -b], [a, -b], [a, b], [b, b], [b, a], [-b, a], [-b, b], [-a, b], [-a, -b], [-b, -b]];
}

export function lightningPoints(s = 0.5) {
  return [
    [0.1, 0.5], [-0.28, -0.02], [-0.02, -0.02], [-0.14, -0.5], [0.3, 0.08], [0.03, 0.08], [0.22, 0.5],
  ].map(([x, y]) => [x * s * 2, y * s * 2]);
}

export function circlePoints(r = 0.5, seg = 40) {
  const pts = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return pts;
}

function shapeFromPoints(points) {
  // centre points around their bounding-box centre
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of points) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => {
    const px = x - cx, py = y - cy;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  });
  shape.closePath();
  return shape;
}

export function extrudePoints(points, depth = 0.2, bevel = true) {
  const shape = shapeFromPoints(points);
  const bevelSize = bevel ? Math.min(0.02, depth * 0.12) : 0;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    steps: 1,
    curveSegments: 24,
    bevelEnabled: bevel,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

/* ------------------------------------------------------------------ */
/* Primitive geometry factory                                          */
/* ------------------------------------------------------------------ */

const cache = new Map();

/**
 * Build a BufferGeometry from a serialisable descriptor:
 * { shape, params: {...} }
 * All geometries are centred on their local origin (except plane/floor which lie in XZ).
 */
export function geometryFromDesc(desc) {
  const shape = desc.shape || 'box';
  const p = desc.params || {};
  const key = shape + '|' + JSON.stringify(p);
  if (cache.has(key)) return cache.get(key);
  const geo = buildGeometry(shape, p);
  // keep the cache bounded
  if (cache.size > 400) cache.delete(cache.keys().next().value);
  cache.set(key, geo);
  return geo;
}

function buildGeometry(shape, p) {
  let g;
  const num = (v, d) => (Number.isFinite(+v) && +v > 0 ? +v : d);
  switch (shape) {
    case 'box': {
      const w = num(p.w, 0.4), h = num(p.h, 0.4), d = num(p.d, 0.4);
      g = new THREE.BoxGeometry(w, h, d);
      break;
    }
    case 'roundedBox': {
      const w = num(p.w, 0.4), h = num(p.h, 0.4), d = num(p.d, 0.4);
      const r = Math.min(num(p.r, 0.04), w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
      g = new RoundedBoxGeometry(w, h, d, 3, Math.max(r, 0.0005));
      break;
    }
    case 'sphere': {
      const r = num(p.r, 0.25);
      g = new THREE.SphereGeometry(r, 40, 28);
      break;
    }
    case 'lowSphere': {
      const r = num(p.r, 0.04);
      g = new THREE.SphereGeometry(r, 10, 7);
      break;
    }
    case 'hemisphere': {
      const r = num(p.r, 0.25);
      g = new THREE.SphereGeometry(r, 36, 18, 0, PI * 2, 0, PI / 2);
      break;
    }
    case 'cylinder': {
      const rt = num(p.rt, 0.18), rb = num(p.rb, rt), h = num(p.h, 0.5);
      g = new THREE.CylinderGeometry(rt, rb, h, p.segs || 44, 1, !!p.open);
      break;
    }
    case 'cone': {
      const r = num(p.r, 0.22), h = num(p.h, 0.5);
      g = new THREE.ConeGeometry(r, h, p.segs || 40);
      break;
    }
    case 'capsule': {
      const r = num(p.r, 0.14), len = num(p.len, 0.4);
      g = new THREE.CapsuleGeometry(r, len, 10, 24);
      break;
    }
    case 'torus': {
      const r = num(p.r, 0.28), t = num(p.t, 0.08);
      g = new THREE.TorusGeometry(r, Math.min(t, r * 0.95), 22, 56);
      break;
    }
    case 'torusKnot': {
      const r = num(p.r, 0.22), t = num(p.t, 0.07);
      g = new THREE.TorusKnotGeometry(r, t, 140, 18, p.p || 2, p.q || 3);
      break;
    }
    case 'tube': {
      const r = num(p.r, 0.12), len = num(p.len, 0.6);
      g = new THREE.CylinderGeometry(r, r, len, 36, 1, true);
      const inner = new THREE.CylinderGeometry(r * 0.78, r * 0.78, len, 36, 1, true);
      inner.scale(-1, 1, 1);
      inner.rotateY(PI);
      const ring1 = new THREE.RingGeometry(r * 0.78, r, 36);
      const ring2 = ring1.clone();
      ring2.rotateX(PI);
      ring1.translate(0, len / 2, 0);
      ring2.translate(0, -len / 2, 0);
      g = merge([g, inner, ring1, ring2]);
      break;
    }
    case 'pipe': {
      const ro = num(p.ro, 0.2), ri = Math.min(num(p.ri, ro * 0.72), ro * 0.95), h = num(p.h, 0.6);
      g = hollowCylinder(ro, ri, h, 48);
      break;
    }
    case 'gear': {
      const teeth = Math.max(5, Math.round(p.teeth || 14));
      const ro = num(p.ro, 0.4), depth = num(p.depth, 0.16);
      const ri = num(p.ri, ro * 0.28);
      const outer = shapeFromPoints(gearPoints(teeth, ro, ro * 0.8));
      const hole = new THREE.Path();
      hole.absarc(0, 0, ri, 0, PI * 2, true);
      outer.holes.push(hole);
      g = new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 20 });
      g.translate(0, 0, -depth / 2);
      break;
    }
    case 'star': {
      g = extrudePoints(starPoints(num(p.r, 0.5), num(p.r, 0.5) * 0.45, p.points || 5), num(p.depth, 0.14), p.bevel !== false);
      break;
    }
    case 'prism': {
      g = extrudePoints(polygonPoints(num(p.r, 0.4), p.sides || 6), num(p.depth, 0.3), p.bevel !== false);
      break;
    }
    case 'heart': {
      g = extrudePoints(heartPoints(num(p.r, 0.5)), num(p.depth, 0.18), true);
      break;
    }
    case 'arrow': {
      g = extrudePoints(arrowPoints(num(p.r, 0.5) * 1.4, num(p.r, 0.5) * 2.4), num(p.depth, 0.1), true);
      break;
    }
    case 'cross': {
      g = extrudePoints(crossPoints(num(p.r, 0.5), 0.32), num(p.depth, 0.14), true);
      break;
    }
    case 'boltShape': {
      g = extrudePoints(lightningPoints(num(p.r, 0.5)), num(p.depth, 0.08), true);
      break;
    }
    case 'wedge': {
      const w = num(p.w, 0.5), h = num(p.h, 0.4), d = num(p.d, 0.5);
      g = extrudePoints([[-w / 2, -h / 2], [w / 2, -h / 2], [-w / 2, h / 2]], d, p.bevel !== false);
      break;
    }
    case 'lens': {
      const r = num(p.r, 0.25), t = num(p.t, 0.06);
      const pts = [];
      const n = 16;
      for (let i = 0; i <= n; i++) { const a = (i / n) * PI / 2; pts.push(new THREE.Vector2(Math.sin(a) * r, Math.cos(a) * t)); }
      for (let i = n; i >= 0; i--) { const a = (i / n) * PI / 2; pts.push(new THREE.Vector2(Math.sin(a) * r, -Math.cos(a) * t)); }
      g = new THREE.LatheGeometry(pts, 48);
      break;
    }
    case 'coneShell': {
      const r = num(p.r, 0.3), h = num(p.h, 0.4);
      const pts = [];
      const n = 14;
      for (let i = 0; i <= n; i++) { const a = (i / n) * PI / 2; pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * h)); }
      pts.push(new THREE.Vector2(r * 0.04, h));
      for (let i = n; i >= 0; i--) { const a = (i / n) * PI / 2; pts.push(new THREE.Vector2(Math.cos(a) * r * 0.86, Math.sin(a) * h * 0.84)); }
      pts.push(new THREE.Vector2(r * 0.86, 0));
      pts.push(new THREE.Vector2(r, 0));
      g = new THREE.LatheGeometry(pts, 48);
      break;
    }
    case 'lathe': {
      const pts = (p.points || [[0.01, -0.25], [0.2, -0.25], [0.25, 0], [0.2, 0.25], [0.01, 0.25]]).map(([r, y]) => new THREE.Vector2(r, y));
      g = new THREE.LatheGeometry(pts, p.segs || 48);
      break;
    }
    case 'spring': {
      const R = num(p.r, 0.22), wire = num(p.wire, 0.03), turns = Math.max(1, p.turns || 6), len = num(p.len, 0.6);
      const pts = [];
      const steps = Math.round(turns * 20);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const a = t * turns * PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * R, t * len - len / 2, Math.sin(a) * R));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      g = new THREE.TubeGeometry(curve, steps * 2, wire, 8, false);
      break;
    }
    case 'plane': {
      const w = num(p.w, 0.6), h = num(p.h, 0.6);
      g = new THREE.PlaneGeometry(w, h);
      break;
    }
    case 'floor': {
      const w = num(p.w, 0.6), d = num(p.d, 0.6);
      g = new THREE.PlaneGeometry(w, d);
      g.rotateX(-PI / 2);
      break;
    }
    case 'text': {
      const text = (p.text || 'HOLO').toString().slice(0, 24);
      const size = num(p.size, 0.25);
      const depth = num(p.depth, 0.08);
      g = new TextGeometry(text, {
        font: getFont(), size, depth, curveSegments: 6,
        bevelEnabled: true, bevelThickness: Math.min(0.01, depth * 0.15), bevelSize: Math.min(0.008, depth * 0.1), bevelSegments: 2,
      });
      g.computeBoundingBox();
      const bb = g.boundingBox;
      g.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, -(bb.min.z + bb.max.z) / 2);
      break;
    }
    case 'sketch': {
      const pts = p.points && p.points.length >= 3 ? p.points : [[-0.3, -0.2], [0.3, -0.2], [0.3, 0.2], [-0.3, 0.2]];
      g = extrudePoints(pts, num(p.depth, 0.2), p.bevel !== false);
      break;
    }
    case 'compound': {
      const parts = [];
      for (const part of p.parts || []) {
        const pg = geometryFromDesc({ shape: part.shape, params: part.params }).clone();
        const m = new THREE.Matrix4();
        const pos = new THREE.Vector3(...(part.pos || [0, 0, 0]));
        const rot = new THREE.Euler(...(part.rot || [0, 0, 0]));
        const scl = new THREE.Vector3(...(part.scale || [1, 1, 1]));
        m.compose(pos, new THREE.Quaternion().setFromEuler(rot), scl);
        pg.applyMatrix4(m);
        parts.push(pg);
      }
      g = parts.length ? merge(parts) : new THREE.BoxGeometry(0.2, 0.2, 0.2);
      break;
    }
    default: {
      g = new THREE.BoxGeometry(0.4, 0.4, 0.4);
    }
  }
  if (g.attributes.uv) g.deleteAttribute('uv');
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

function merge(geos) {
  const list = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  // keep only position + normal so merging never fails on attribute mismatch
  for (const g of list) {
    if (!g.attributes.normal) g.computeVertexNormals();
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    }
  }
  const merged = mergeGeometries(list, false);
  return merged || list[0];
}

/** Hollow cylinder (outer radius ro, inner radius ri, height h) built as one watertight lathe */
export function hollowCylinder(ro, ri, h, segs = 48) {
  const pts = [
    new THREE.Vector2(ri, -h / 2), new THREE.Vector2(ro, -h / 2), new THREE.Vector2(ro, h / 2),
    new THREE.Vector2(ri, h / 2), new THREE.Vector2(ri, -h / 2),
  ];
  const g = new THREE.LatheGeometry(pts, segs);
  g.computeVertexNormals();
  return g;
}

/** Compute bounding box size + volume (approx, signed tetrahedra) of a geometry */
export function geometryStats(geo) {
  if (!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const size = new THREE.Vector3();
  bb.getSize(size);
  let volume = 0;
  const pos = geo.attributes.position;
  const idx = geo.index;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const count = idx ? idx.count : pos.count;
  for (let i = 0; i < count; i += 3) {
    const ia = idx ? idx.getX(i) : i, ib = idx ? idx.getX(i + 1) : i + 1, ic = idx ? idx.getX(i + 2) : i + 2;
    a.fromBufferAttribute(pos, ia); b.fromBufferAttribute(pos, ib); c.fromBufferAttribute(pos, ic);
    volume += a.dot(b.cross(c)) / 6;
  }
  return { size, volume: Math.abs(volume), tris: Math.floor(count / 3) };
}

/** Apply an affine transform (pos, quat, scale) to a geometry and return a new one (non-indexed) */
export function transformedGeometry(geo, position, quaternion, scale) {
  const g = geo.clone();
  const m = new THREE.Matrix4().compose(position, quaternion, scale);
  g.applyMatrix4(m);
  return g;
}

/** Build a BufferGeometry from raw triangle vertices (used by CSG results & imports) */
export function normalizeForCSG(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
