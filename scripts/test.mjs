// Dev-only end-to-end test: real Chrome drives the built dist/index.html.
import { chromium } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'shots');
fs.mkdirSync(outDir, { recursive: true });
const url = 'file:///' + path.join(root, 'dist', 'index.html').replace(/\\/g, '/');

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-gpu-sandbox'],
});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') { errors.push(`[console.error] ${m.text()}`); console.log('CONSOLE.ERROR', m.text().slice(0, 500)); } });
page.on('pageerror', (e) => { errors.push(`[pageerror] ${e.message}\n${e.stack || ''}`); console.log('PAGEERROR', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); });

const shot = async (name) => { await page.screenshot({ path: path.join(outDir, name + '.png') }); };
const sleep = (ms) => page.waitForTimeout(ms);
const results = [];
const check = (name, cond, extra = '') => {
  results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`);
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`);
};
const S = () => page.evaluate(() => ({
  parts: window.__app.model.parts.length,
  sel: window.__app.model.selection.size,
  tool: window.__app.tool,
  undo: window.__app.model.undoStack.length,
  redo: window.__app.model.redoStack.length,
}));
const waitFn = (fn, arg, timeout = 15000) => page.waitForFunction(fn, arg, { timeout });
const toScreen = (pts) => page.evaluate((arr) => {
  const app = window.__app; const V = app.vp.camera.position.constructor;
  return arr.map((p) => { const v = new V(...p).project(app.vp.camera); return { x: (v.x * 0.5 + 0.5) * app.vp.width, y: (-v.y * 0.5 + 0.5) * app.vp.height }; });
}, pts);
const clickAt = async (x, y, opts = {}) => { await page.mouse.move(x, y); await sleep(60); await page.mouse.down(opts); await sleep(45); await page.mouse.up(opts); };
const clickWorld = async (pt) => { const [s] = await toScreen([pt]); await clickAt(s.x, s.y); return s; };
const clearScene = async () => {
  await page.evaluate(() => {
    const app = window.__app;
    app.resetTransientState();
    app.model.clearAll(false);
    app.model.undoStack = []; app.model.redoStack = [];
    app.setTool('select');
    app.vp.setSection({ enabled: false }); app.model.setXray(false);
    app.bus.emit('history'); app.bus.emit('project'); app.bus.emit('options');
  });
  await sleep(250);
};
const waitGizmo = (mode) => waitFn((m) => { const g = window.__app.gizmo; return g.mode === m && g.root.visible && g.size > 0.02 && g.size < 3; }, mode);
const settleCam = async () => { await waitFn(() => !window.__app.vp._fly, null, 15000); await sleep(200); };

/* ============================== A. boot & demo car ============================== */
await page.goto(url);
await sleep(1600);
check('boot: welcome modal visible', await page.locator('#welcome-demo').count() === 1);
await shot('t01-welcome');
await page.locator('#welcome-demo').click();
await sleep(1400);
let st = await S();
check('demo car loaded', st.parts === 19, `parts=${st.parts}`);
await shot('t02-car');

// tap-select in 3D
await page.evaluate(() => {
  const app = window.__app; app.model.clearSelection();
  const V = app.vp.camera.position.constructor;
  app.vp.flyTo(new V(2.6, 1.9, 3.2), new V(0, 0.5, 0), 80);
});
await sleep(500);
const pickPos = await page.evaluate(() => {
  const app = window.__app;
  const p = app.model.parts.find((x) => x.name === 'Upper body');
  const V = app.vp.camera.position.constructor;
  const b = app.model.worldBoxOf(p.id).getCenter(new V()).project(app.vp.camera);
  return { x: (b.x * 0.5 + 0.5) * app.vp.width, y: (-b.y * 0.5 + 0.5) * app.vp.height };
});
await clickAt(pickPos.x, pickPos.y);
await sleep(350);
st = await S();
check('tap selects a part in 3D', st.sel === 1, `selected=${st.sel}`);
check('selection inspector shown', await page.locator('#part-name').count() === 1);
check('outliner shows parts', (await page.locator('.ol-row').count()) === 19, `rows=${await page.locator('.ol-row').count()}`);
await shot('t03-selected');

// move tool X drag
await page.locator('.tool[data-tool="move"]').click();
await waitGizmo('translate');
const dragInfo = await page.evaluate(() => {
  const app = window.__app; const g = app.gizmo; const V = app.vp.camera.position.constructor;
  const toS = (v) => { const q = v.clone().project(app.vp.camera); return { x: (q.x * 0.5 + 0.5) * app.vp.width, y: (-q.y * 0.5 + 0.5) * app.vp.height }; };
  const c = toS(g.center);
  const xEnd = toS(g.center.clone().add(new V(1, 0, 0).multiplyScalar(g.size * 0.86)));
  const part = app.model.selectedParts()[0];
  return { c, xEnd, before: [...part.pos], size: g.size, name: part.name };
});
const dir = { x: dragInfo.xEnd.x - dragInfo.c.x, y: dragInfo.xEnd.y - dragInfo.c.y };
const dlen = Math.hypot(dir.x, dir.y);
const start = { x: dragInfo.c.x + (dir.x / dlen) * (dlen * 0.8), y: dragInfo.c.y + (dir.y / dlen) * (dlen * 0.8) };
await page.mouse.move(start.x, start.y);
await sleep(120);
await page.mouse.down();
await page.mouse.move(start.x + dir.x * 0.55, start.y + dir.y * 0.55, { steps: 8 });
await sleep(120);
await shot('t04-dragging-gizmo');
await page.mouse.up();
await sleep(300);
const afterMove = await page.evaluate((n) => { const p = window.__app.model.parts.find((x) => x.name === n); return [...p.pos]; }, dragInfo.name);
const dx = afterMove[0] - dragInfo.before[0];
check('gizmo X-axis drag moves part & snaps to 5 cm grid', Math.abs(dx) > 0.05 && Math.abs(Math.round(dx / 0.05) * 0.05 - dx) < 1e-6, `dx=${dx.toFixed(3)} (${dragInfo.name})`);
await shot('t05-moved');

await page.keyboard.press('Control+z');
await sleep(300);
const undone = await page.evaluate((n) => [...window.__app.model.parts.find((x) => x.name === n).pos], dragInfo.name);
check('undo restores position', Math.abs(undone[0] - dragInfo.before[0]) < 1e-3, `x=${undone[0].toFixed(3)}`);
await page.keyboard.press('Control+y');
await sleep(300);
const redone = await page.evaluate((n) => [...window.__app.model.parts.find((x) => x.name === n).pos], dragInfo.name);
check('redo re-applies position', Math.abs(redone[0] - afterMove[0]) < 1e-3, `x=${redone[0].toFixed(3)}`);
await page.keyboard.press('Control+z');
await sleep(300);

// rotate tool drag (Y ring)
await page.locator('.tool[data-tool="rotate"]').click();
await waitGizmo('rotate');
const ringPts = await page.evaluate(() => {
  const app = window.__app; const g = app.gizmo; const V = app.vp.camera.position.constructor;
  const toS = (v) => { const q = v.clone().project(app.vp.camera); return { x: (q.x * 0.5 + 0.5) * app.vp.width, y: (-q.y * 0.5 + 0.5) * app.vp.height }; };
  const rp = (th) => g.center.clone().add(new V(Math.cos(th), 0, Math.sin(th)).multiplyScalar(g.size * 0.8));
  return { p0: toS(rp(0.35)), p1: toS(rp(1.2)), p2: toS(rp(2.0)), rot: [...app.model.selectedParts()[0].rot], name: app.model.selectedParts()[0].name };
});
await page.mouse.move(ringPts.p0.x, ringPts.p0.y);
await sleep(120);
await page.mouse.down();
await page.mouse.move(ringPts.p1.x, ringPts.p1.y, { steps: 8 });
await page.mouse.move(ringPts.p2.x, ringPts.p2.y, { steps: 8 });
await page.mouse.up();
await sleep(300);
const rotAfter = await page.evaluate((n) => [...window.__app.model.parts.find((x) => x.name === n).rot], ringPts.name);
const rotDelta = Math.hypot(rotAfter[0] - ringPts.rot[0], rotAfter[1] - ringPts.rot[1], rotAfter[2] - ringPts.rot[2]);
check('gizmo rotate ring rotates part', rotDelta > 0.05, `delta=${rotDelta.toFixed(3)} rad`);
await shot('t06-rotated');
await page.keyboard.press('Control+z');
await sleep(300);

// scale tool drag (X handle)
await page.locator('.tool[data-tool="scale"]').click();
await waitGizmo('scale');
const scaleInfo = await page.evaluate(() => {
  const app = window.__app; const g = app.gizmo; const V = app.vp.camera.position.constructor;
  const toS = (v) => { const q = v.clone().project(app.vp.camera); return { x: (q.x * 0.5 + 0.5) * app.vp.width, y: (-q.y * 0.5 + 0.5) * app.vp.height }; };
  const c = toS(g.center);
  const xEnd = toS(g.center.clone().add(new V(1, 0, 0).multiplyScalar(g.size * 0.84)));
  const part = app.model.selectedParts()[0];
  return { c, xEnd, before: [...part.scale], name: part.name, size: g.size };
});
{
  const d = { x: scaleInfo.xEnd.x - scaleInfo.c.x, y: scaleInfo.xEnd.y - scaleInfo.c.y };
  const l = Math.hypot(d.x, d.y);
  const sx = scaleInfo.xEnd.x, sy = scaleInfo.xEnd.y;
  await page.mouse.move(sx, sy);
  await sleep(120);
  await page.mouse.down();
  await page.mouse.move(sx + (d.x / l) * 60, sy + (d.y / l) * 60, { steps: 8 });
  await page.mouse.up();
  await sleep(300);
}
const scaleAfter = await page.evaluate((n) => [...window.__app.model.parts.find((x) => x.name === n).scale], scaleInfo.name);
check('gizmo scale handle scales part', scaleAfter[0] > scaleInfo.before[0] * 1.1, `scaleX ${scaleInfo.before[0]} → ${scaleAfter[0].toFixed(2)}`);
await page.keyboard.press('Control+z');
await sleep(250);

/* ============================== B. inspector parametric edits ============================== */
await page.locator('.tool[data-tool="select"]').click();
await clearScene();
await page.evaluate(() => window.__app.addPrimitive('box'));
await sleep(500);
const pname = await page.locator('#part-name').inputValue().catch(() => null);
check('add primitive selects it & inspector shows name', pname === 'Box', `name=${pname}`);
// edit shape width via inspector
const firstSp = page.locator('.sp[data-key="w"]');
await firstSp.fill('0.8');
await firstSp.press('Enter');
await page.locator('.sp[data-key="w"]').blur();
await sleep(300);
const wNow = await page.evaluate(() => { const p = window.__app.model.selectedParts()[0]; return p ? p.params.w : null; });
check('parametric shape edit updates part', wNow === 0.8, `w=${wNow}`);
await page.locator('.mat[data-mat="gold"]').click();
await sleep(250);
const matNow = await page.evaluate(() => window.__app.model.selectedParts()[0]?.material);
check('material preset applies to selection', matNow === 'gold', `material=${matNow}`);
await shot('t07-gold-box');

/* ============================== C. world panel search + primitives ============================== */
await clearScene();
await page.locator('#lib-search').fill('sphere');
await sleep(200);
const sphereRes = page.locator('[data-add-prim="sphere"]');
check('library search finds shape', (await sphereRes.count()) === 1);
await sphereRes.click();
await sleep(600);
check('search result adds primitive', (await S()).parts === 1, `parts=${(await S()).parts}`);
await page.locator('#lib-search').fill('');
await sleep(200);

/* ============================== D. periodic table & atoms ============================== */
await clearScene();
await page.locator('.lib-cat[data-cat="atoms"] .lib-cat-head').click();
await sleep(150);
await page.locator('[data-open-ptable]').click();
await sleep(300);
check('periodic table shows 118 element tiles', (await page.locator('.pel').count()) === 118, `tiles=${await page.locator('.pel').count()}`);
await page.locator('.pel[data-z="26"]').click();
await sleep(150);
await shot('t08-ptable');
const infoTxt = await page.locator('#pt-info').innerText();
check('iron info shows 26 protons & 4 shells', /26 protons/.test(infoTxt) && /K: 2/.test(infoTxt) && /L: 8/.test(infoTxt) && /M: 14/.test(infoTxt), infoTxt.replace(/\s+/g, ' ').slice(0, 120));
await page.locator('#pt-add').click();
await sleep(900);
await page.keyboard.press('Escape');
await sleep(400);
st = await S();
check('Fe atom added as editable parts (protons, neutrons, 4 orbit + 4 electron shells)', st.parts === 10, `parts=${st.parts}`);
await shot('t09-iron-atom');
await page.locator('#lib-search').fill('gold');
await sleep(200);
check('search finds element by name', (await page.locator('[data-add-atom="79"]').count()) >= 1);
await page.locator('#lib-search').fill('');

/* ============================== E. boolean CSG ============================== */
await clearScene();
await page.evaluate(() => {
  const app = window.__app;
  app.addPrimitive('box');
  app.addPrimitive('sphere');
});
await sleep(400);
await page.evaluate(() => {
  const app = window.__app; const [a, b] = app.model.parts;
  app.model.update(b.id, { pos: [a.pos[0] + 0.12, a.pos[1] + 0.1, a.pos[2]] }, { commit: false });
  app.model.setSelection([a.id, b.id]);
  app.bus.emit('selection');
});
await page.locator('.tool[data-tool="boolean"]').click();
await sleep(300);
await shot('t10-boolean-panel');
const subBtn = page.locator('[data-bool="subtract"]');
check('boolean buttons enabled with 2 picks', !(await subBtn.isDisabled().catch(() => true)));
await subBtn.click();
await sleep(900);
st = await S();
const boolInfo = await page.evaluate(() => { const p = window.__app.model.parts[0]; return p ? { name: p.name, shape: p.shape, tris: window.__app.model.rec(p.id)?.geo.attributes.position.count / 3 } : null; });
check('CSG cut produces single baked mesh', st.parts === 1 && boolInfo.shape === 'mesh' && boolInfo.tris > 20, JSON.stringify(boolInfo));
await shot('t11-csg-result');
await page.keyboard.press('Control+z');
await sleep(350);
check('undo restores both boolean operands', (await S()).parts === 2, `parts=${(await S()).parts}`);
await page.locator('.tool[data-tool="select"]').click();

/* ============================== F. draw 3D ============================== */
await clearScene();
await page.locator('.tool[data-tool="draw"]').click();
await sleep(400);
for (const p of [[-0.45, 0, -0.25], [0.45, 0, -0.25], [0.45, 0, 0.35], [-0.45, 0, 0.35]]) {
  await clickWorld(p);
  await sleep(160);
}
await sleep(200);
await shot('t12-draw-profile');
check('draw finish button enabled with 4 points', !(await page.locator('[data-act="draw-finish"]').isDisabled()));
await page.locator('[data-act="draw-finish"]').click();
await sleep(700);
st = await S();
const drawn = await page.evaluate(() => { const p = window.__app.model.parts[0]; return p ? { name: p.name, shape: p.shape } : null; });
check('draw+extrude creates a solid', st.parts === 1 && drawn.name === 'Extrusion' && drawn.shape === 'mesh', JSON.stringify(drawn));
await shot('t13-drawn-extrusion');

/* ============================== G. sketch 2D ============================== */
await clearScene();
await page.locator('.tool[data-tool="sketch"]').click();
await sleep(900);
for (const p of [[-0.5, 0, -0.4], [0.5, 0, -0.4], [0.5, 0, 0.4], [-0.5, 0, 0.4]]) {
  await clickWorld(p);
  await sleep(160);
}
await shot('t14-sketch');
check('sketch finish enabled with 4 points', !(await page.locator('[data-act="sketch-finish"]').isDisabled()));
await page.locator('[data-act="sketch-finish"]').click();
await sleep(800);
st = await S();
const sketched = await page.evaluate(() => { const p = window.__app.model.parts[0]; return p ? { name: p.name, pos: p.pos } : null; });
check('sketch extrudes into a solid', st.parts === 1 && sketched.name === 'Sketch Extrusion', JSON.stringify(sketched));

/* ============================== H. measure ============================== */
await clearScene();
await page.evaluate(() => { window.__app.addPrimitive('box'); const p = window.__app.model.parts[0]; window.__app.model.update(p.id, { pos: [0, 0.3, 0], scale: [2.5, 2.5, 2.5] }, { commit: false }); window.__app.model.clearSelection(); window.__app.vp.setView('iso'); });
await settleCam();
await page.locator('.tool[data-tool="measure"]').click();
await sleep(300);
await clickWorld([0, 0.6, 0]);
await sleep(200);
await clickWorld([0.6, 0, 0.2]);
await sleep(300);
const meas = await page.locator('.measure-label').count() ? await page.locator('.measure-label').innerText() : '';
check('measure shows distance label', /\d\.\d+ m/.test(meas), meas);
await shot('t15-measure');
await page.locator('[data-act="measure-clear"]').click();
await page.locator('.tool[data-tool="select"]').click();

/* ============================== I. xray / section / explode ============================== */
await clearScene();
await page.evaluate(() => window.__app.addCatalog('rocket'));
await sleep(1100);
await page.locator('#btn-xray').click();
await sleep(500);
check('x-ray toggle on', await page.evaluate(() => window.__app.model.xray === true));
await shot('t16-xray');
await page.locator('#btn-xray').click();
await page.locator('#btn-section').click();
await sleep(400);
await page.evaluate(() => window.__app.setSection({ axis: 'y', offset: 1.6 }));
await sleep(500);
check('section cut enabled', await page.evaluate(() => window.__app.vp.section.enabled === true));
await shot('t17-section');
await page.locator('#btn-section').click();
await page.locator('#btn-explode').click();
await sleep(700);
check('explode mode on', await page.evaluate(() => window.__app.explode > 0));
await shot('t18-explode');
await page.locator('#btn-explode').click();
await sleep(400);

/* ============================== J. project save / load roundtrip ============================== */
const roundtrip = await page.evaluate(async () => {
  const app = window.__app;
  const before = app.model.parts.length;
  const snap = {
    parts: app.model.parts.map((p) => ({ ...p })),
  };
  // simulate save/load via public methods: use JSON round-trip of snapshot + load
  const data = { format: 'holoforge-project', version: 1, name: 'Roundtrip', parts: snap.parts.map((p) => { const { _geometry, ...rest } = p; return rest; }), section: { ...app.vp.section }, xray: false };
  app.model.load(data);
  return { before, after: app.model.parts.length, name: app.projectName };
});
check('project round-trip keeps all parts', roundtrip.before === roundtrip.after && roundtrip.after === 14, JSON.stringify(roundtrip));
await sleep(500);

// real save -> open round trip through the buttons and file chooser
const savePath = path.join(root, 'shots', '_roundtrip.holo.json');
{
  const dlSave = page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
  await page.locator('#btn-save').click();
  const dSave = await dlSave;
  check('Save downloads .holo.json', !!dSave && /\.holo\.json$/.test(dSave.suggestedFilename()), dSave ? dSave.suggestedFilename() : 'no download');
  if (dSave) {
    await dSave.saveAs(savePath);
    const saved = JSON.parse(fs.readFileSync(savePath, 'utf8'));
    check('saved file has parts + format', saved.parts?.length === 14, `parts=${saved.parts?.length}`);
    await page.evaluate(() => { const app = window.__app; app.newScene(); });
    await sleep(500);
    check('new scene empties model', (await S()).parts === 0, `parts=${(await S()).parts}`);
    const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 8000 }), page.locator('#btn-open').click()]);
    await fc.setFiles(savePath);
    await sleep(900);
    const afterOpen = await S();
    const opened = await page.evaluate(() => window.__app.model.parts.map((p) => p.name));
    check('Open restores saved project', afterOpen.parts === 14 && opened.includes('Nose cone'), `parts=${afterOpen.parts}`);
  }
  fs.rmSync(savePath, { force: true });
}

// help modal opens and closes
await page.locator('#btn-help').click();
await sleep(300);
check('Help modal opens', (await page.locator('#modal-root .modal').count()) === 1);
await page.keyboard.press('Escape');
await sleep(300);
check('Escape closes modal', (await page.locator('#modal-root .modal').count()) === 0);

/* ============================== K. exports ============================== */
const dl1 = page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
await page.locator('#btn-export').click();
await sleep(250);
await page.locator('[data-exp="glb"]').click();
const d1 = await dl1;
check('GLB export downloads file', !!d1 && /\.glb$/.test(d1.suggestedFilename()), d1 ? d1.suggestedFilename() : 'no download');
const dl2 = page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
await page.locator('#btn-export').click();
await sleep(250);
await page.locator('[data-exp="stl"]').click();
const d2 = await dl2;
check('STL export downloads file', !!d2 && /\.stl$/.test(d2.suggestedFilename()), d2 ? d2.suggestedFilename() : 'no download');
const dl3 = page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
await page.locator('#btn-export').click();
await sleep(250);
await page.locator('[data-exp="png"]').click();
const d3 = await dl3;
check('PNG snapshot downloads file', !!d3 && /\.png$/.test(d3.suggestedFilename()), d3 ? d3.suggestedFilename() : 'no download');

/* ============================== L. touch gestures (CDP) ============================== */
try {
  await clearScene();
  await page.evaluate(() => window.__app.addCatalog('table'));
  await sleep(1100);
  const cdp = await ctx.newCDPSession(page);
  const dist0 = await page.evaluate(() => { const app = window.__app; return app.vp.camera.position.distanceTo(app.vp.controls.target); });
  // pinch out (zoom in) with two touch points
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 640, y: 450, id: 1 }, { x: 800, y: 450, id: 2 }] });
  for (let i = 1; i <= 6; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 640 - i * 12, y: 450, id: 1 }, { x: 800 + i * 12, y: 450, id: 2 }] });
    await sleep(30);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(500);
  const dist1 = await page.evaluate(() => { const app = window.__app; return app.vp.camera.position.distanceTo(app.vp.controls.target); });
  check('two-finger pinch zooms camera', dist1 < dist0 * 0.92, `${dist0.toFixed(2)} → ${dist1.toFixed(2)}`);

  // one-finger tap selects a part on touch
  await page.evaluate(() => { window.__app.model.clearSelection(); window.__app.vp.setView('iso'); });
  await settleCam();
  const tp = await page.evaluate(() => {
    const app = window.__app; const V = app.vp.camera.position.constructor;
    const p = app.model.parts.find((x) => x.name === 'Table top');
    const b = app.model.worldBoxOf(p.id).getCenter(new V()).project(app.vp.camera);
    return { x: (b.x * 0.5 + 0.5) * app.vp.width, y: (-b.y * 0.5 + 0.5) * app.vp.height };
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: tp.x, y: tp.y, id: 3 }] });
  await sleep(60);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(400);
  const tsel = await page.evaluate(() => window.__app.model.selectedParts().map((p) => p.name));
  check('touch tap selects part', tsel.length === 1, JSON.stringify(tsel));

  // one-finger drag on empty space orbits
  const az0 = await page.evaluate(() => { const app = window.__app; return app.vp.camera.position.clone().sub(app.vp.controls.target).normalize().toArray(); });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 420, y: 620, id: 4 }] });
  for (let i = 1; i <= 8; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 420 + i * 14, y: 620 + i * 2, id: 4 }] });
    await sleep(25);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(500);
  const az1 = await page.evaluate(() => { const app = window.__app; return app.vp.camera.position.clone().sub(app.vp.controls.target).normalize().toArray(); });
  const orbitDelta = Math.hypot(az1[0] - az0[0], az1[1] - az0[1], az1[2] - az0[2]);
  check('one-finger drag orbits camera', orbitDelta > 0.05, `azimuth change=${orbitDelta.toFixed(3)}`);
  await shot('t19-touch');
} catch (e) {
  check('touch gestures block ran', false, e.message);
}

console.log('\nERRORS:\n' + (errors.join('\n') || '(none)'));
const fails = results.filter((r) => r.startsWith('FAIL'));
console.log(`\nSUMMARY: ${results.length - fails.length}/${results.length} passed`);
if (fails.length) console.log(fails.join('\n'));
await browser.close();
process.exit(fails.length ? 1 : 0);
