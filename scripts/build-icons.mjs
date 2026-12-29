// Generates PWA icons into public/ using headless Chrome (no image libraries needed).
import { chromium } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'public');
fs.mkdirSync(outDir, { recursive: true });

const logoSvg = (size, pad) => {
  const s = size, p = pad;
  const cx = s / 2;
  const R = (s / 2 - p);
  const pt = (r, deg) => { const a = (deg - 90) * Math.PI / 180; return `${(cx + r * Math.cos(a)).toFixed(1)},${(cx + r * Math.sin(a)).toFixed(1)}`; };
  const hex = (r) => [0, 60, 120, 180, 240, 300].map((d) => pt(r, d)).join(' ');
  const inner = hex(R * 0.52);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
    <defs>
      <radialGradient id="bg" cx="50%" cy="38%" r="72%">
        <stop offset="0%" stop-color="#12314a"/><stop offset="55%" stop-color="#071522"/><stop offset="100%" stop-color="#03060b"/>
      </radialGradient>
      <radialGradient id="core" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fff7dd"/><stop offset="45%" stop-color="#ffb547"/><stop offset="100%" stop-color="#ff5fa2"/>
      </radialGradient>
      <filter id="glow" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="${s == 512 ? 9 : 4}" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>
    <rect width="${s}" height="${s}" fill="url(#bg)"/>
    <g filter="url(#glow)">
      <polygon points="${hex(R * 0.9)}" fill="none" stroke="#3ee8ff" stroke-width="${s * 0.028}" stroke-linejoin="round"/>
      <polygon points="${inner}" fill="rgba(62,232,255,0.14)" stroke="#7df9ff" stroke-width="${s * 0.02}" stroke-linejoin="round"/>
      <ellipse cx="${cx}" cy="${cx}" rx="${R * 0.74}" ry="${R * 0.26}" fill="none" stroke="#9b5cff" stroke-width="${s * 0.012}" opacity="0.85" transform="rotate(-28 ${cx} ${cx})"/>
      <ellipse cx="${cx}" cy="${cx}" rx="${R * 0.72}" ry="${R * 0.24}" fill="none" stroke="#57f2a4" stroke-width="${s * 0.01}" opacity="0.7" transform="rotate(38 ${cx} ${cx})"/>
      <circle cx="${cx}" cy="${cx}" r="${R * 0.17}" fill="url(#core)"/>
      <circle cx="${(cx + R * 0.62).toFixed(1)}" cy="${(cx - R * 0.22).toFixed(1)}" r="${s * 0.03}" fill="#ffe45e"/>
      <circle cx="${(cx - R * 0.56).toFixed(1)}" cy="${(cx + R * 0.3).toFixed(1)}" r="${s * 0.024}" fill="#7df9ff"/>
    </g>
  </svg>`;
};

const targets = [
  { file: 'icon-512.png', size: 512, pad: 34 },
  { file: 'icon-192.png', size: 192, pad: 13 },
  { file: 'icon-maskable-512.png', size: 512, pad: 92 },
  { file: 'apple-touch-icon.png', size: 180, pad: 14 },
];

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--force-device-scale-factor=1'] });
for (const t of targets) {
  const page = await browser.newPage({ viewport: { width: t.size, height: t.size }, deviceScaleFactor: 1 });
  await page.setContent(`<html><body style="margin:0;background:#03060b;overflow:hidden">${logoSvg(t.size, t.pad)}</body></html>`);
  await page.waitForTimeout(120);
  await page.screenshot({ path: path.join(outDir, t.file), clip: { x: 0, y: 0, width: t.size, height: t.size } });
  await page.close();
  console.log('wrote', t.file);
}
await browser.close();
