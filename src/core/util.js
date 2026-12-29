import * as THREE from 'three';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const round = (v, d = 3) => {
  const m = Math.pow(10, d);
  return Math.round(v * m) / m;
};
export const uid = (() => {
  let n = 1;
  return (prefix = 'p') => `${prefix}${n++}`;
})();

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined && v !== false) node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

/** Format a scene length (1 unit = 1 metre) nicely */
export function fmtLen(m) {
  const a = Math.abs(m);
  if (a < 0.001) return `${round(m * 1e6, 1)} µm`;
  if (a < 0.01) return `${round(m * 1000, 2)} mm`;
  if (a < 1) return `${round(m * 100, 2)} cm`;
  return `${round(m, 3)} m`;
}

export function fmtNum(v, d = 3) {
  const r = round(v, d);
  return (Object.is(r, -0) ? 0 : r).toString();
}

export function fmtVolume(m3) {
  const cm3 = m3 * 1e6;
  if (cm3 < 1) return `${round(cm3 * 1000, 2)} mm³`;
  if (cm3 < 1e6) return `${round(cm3, 1)} cm³`;
  return `${round(m3, 3)} m³`;
}

export function debounce(fn, ms) {
  let t = null;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

/** Trigger a browser download for a Blob or string */
export function download(filename, blobOrString, mime = 'application/octet-stream') {
  const blob = blobOrString instanceof Blob ? blobOrString : new Blob([blobOrString], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1500);
}

/** Convert an sRGB hex string to linear THREE.Color */
export function colorFromHex(hex) {
  return new THREE.Color(hex); // three r152+ treats hex as sRGB and converts to linear working space
}

export function worldToScreen(vec3, camera, width, height) {
  const v = vec3.clone().project(camera);
  return {
    x: (v.x * 0.5 + 0.5) * width,
    y: (-v.y * 0.5 + 0.5) * height,
    behind: v.z > 1,
  };
}
