import * as THREE from 'three';
import { colorFromHex } from './util.js';

/** Physical material presets — every one is a real, renderable PBR material. */
export const MATERIALS = {
  steel: { name: 'Steel', color: '#b9c6d0', metalness: 0.92, roughness: 0.26 },
  iron: { name: 'Iron', color: '#6c737a', metalness: 0.85, roughness: 0.42 },
  aluminum: { name: 'Aluminium', color: '#dfe6ea', metalness: 0.9, roughness: 0.3 },
  gold: { name: 'Gold', color: '#ffc24a', metalness: 1.0, roughness: 0.18 },
  copper: { name: 'Copper', color: '#d2794a', metalness: 0.95, roughness: 0.3 },
  chrome: { name: 'Chrome', color: '#eef3f7', metalness: 1.0, roughness: 0.06 },
  plastic: { name: 'Plastic', color: '#3e8ed0', metalness: 0.0, roughness: 0.42 },
  rubber: { name: 'Rubber', color: '#1d2126', metalness: 0.0, roughness: 0.88 },
  wood: { name: 'Wood', color: '#a9713d', metalness: 0.0, roughness: 0.72 },
  glass: { name: 'Glass', color: '#9fe6ff', metalness: 0.0, roughness: 0.05, transparent: true, opacity: 0.28 },
  concrete: { name: 'Concrete', color: '#9a9a94', metalness: 0.0, roughness: 0.95 },
  ceramic: { name: 'Ceramic', color: '#f2eee6', metalness: 0.0, roughness: 0.22 },
  emissive: { name: 'Glow', color: '#3ee8ff', metalness: 0.0, roughness: 0.3, emissive: true },
  matte: { name: 'Matte', color: '#d9dee3', metalness: 0.0, roughness: 0.85 },
};

/** Approximate densities in g/cm³ for the mass estimator */
export const DENSITY = {
  steel: 7.85, iron: 7.87, aluminum: 2.7, gold: 19.3, copper: 8.96, chrome: 7.19,
  plastic: 1.2, rubber: 1.1, wood: 0.7, glass: 2.5, concrete: 2.4, ceramic: 2.4,
  emissive: 1.0, matte: 1.0,
};

export const MATERIAL_KEYS = Object.keys(MATERIALS);

export const COLOR_SWATCHES = [
  '#3ee8ff', '#2f7bff', '#5b4bff', '#9b5cff', '#ff5fa2', '#ff4d5e', '#ff7a3d', '#ffb547',
  '#ffe45e', '#8ee04a', '#3ddc84', '#1fb5a3', '#f2f4f7', '#b9c6d0', '#7d8790', '#3a4048',
  '#22262c', '#0e1116', '#8b5a2b', '#c98a4b', '#e9d8b4', '#5a6b3b', '#264a6b', '#7a1f2b',
];

export function makeMaterial(presetKey, colorHex) {
  const def = MATERIALS[presetKey] || MATERIALS.plastic;
  const col = colorFromHex(colorHex || def.color);
  const params = {
    color: col,
    metalness: def.metalness,
    roughness: def.roughness,
    transparent: !!def.transparent,
    opacity: def.opacity ?? 1,
    side: THREE.DoubleSide,
    envMapIntensity: 1.05,
  };
  if (def.emissive) {
    params.emissive = col.clone();
    params.emissiveIntensity = 0.9;
    params.metalness = 0.0;
    params.roughness = 0.4;
  }
  if (def.transparent) {
    params.depthWrite = false;
  }
  const mat = new THREE.MeshPhysicalMaterial(params);
  if (presetKey === 'glass') {
    mat.transmission = 0.0;
    mat.clearcoat = 1.0;
    mat.clearcoatRoughness = 0.05;
    mat.ior = 1.5;
    mat.reflectivity = 0.9;
  }
  if (presetKey === 'chrome' || presetKey === 'gold' || presetKey === 'copper' || presetKey === 'steel') {
    mat.clearcoat = 0.35;
    mat.clearcoatRoughness = 0.12;
  }
  return mat;
}

/** Shared edge-line material (clipped with the section plane too) */
export const edgeMaterial = new THREE.LineBasicMaterial({
  color: 0x0b1c26,
  transparent: true,
  opacity: 0.55,
});
