import { openModal } from './modals.js';
import { $, $$ } from '../core/util.js';

export function initHud(app) {
  const dock = $('#dock');
  const tools = $$('.tool[data-tool]', dock);

  function setActiveTool(name) {
    tools.forEach((t) => {
      const on = t.dataset.tool === name;
      t.classList.toggle('active', on);
      if (t.dataset.tool === 'delete') t.classList.add('danger-mode');
    });
  }
  app.bus.on('tool', (name) => setActiveTool(name));

  tools.forEach((t) => {
    t.addEventListener('click', () => {
      const tool = t.dataset.tool;
      if (tool === 'xray') { app.toggleXray(); return; }
      if (tool === 'section') { app.toggleSection(); return; }
      if (tool === 'explode') { app.toggleExplode(); return; }
      app.setTool(tool);
    });
  });

  function syncViewButtons() {
    $('#btn-xray').classList.toggle('toggled', app.model.xray);
    $('#btn-section').classList.toggle('toggled', app.vp.section.enabled);
    $('#btn-explode').classList.toggle('toggled', app.explode > 0);
  }
  app.bus.on('view', syncViewButtons);
  app.bus.on('options', syncViewButtons);
  app.bus.on('project', syncViewButtons);
  app.bus.on('tool', syncViewButtons);

  function syncHistory() {
    $('#btn-undo').disabled = app.model.undoStack.length === 0;
    $('#btn-redo').disabled = app.model.redoStack.length === 0;
  }
  app.bus.on('history', syncHistory);
  app.bus.on('project', syncHistory);

  /* ---------- top bar ---------- */
  $('#btn-undo').addEventListener('click', () => app.undo());
  $('#btn-redo').addEventListener('click', () => app.redo());
  $('#btn-new').addEventListener('click', () => {
    if (!app.model.parts.length) { app.toast('Scene is already empty', ''); return; }
    confirmModal('Start a new scene?', 'Your current build will be cleared — you can still press Ctrl+Z (or Undo) to bring it back.', 'New scene', () => app.newScene());
  });
  $('#btn-save').addEventListener('click', () => app.saveProject());
  $('#btn-open').addEventListener('click', () => pickFile(app, '.holo,.json,.glb,.gltf,.stl,.obj', (file) => app.importFile(file)));
  $('#btn-export').addEventListener('click', () => exportModal(app));
  $('#btn-help').addEventListener('click', () => helpModal(app));

  /* ---------- panels toggle ---------- */
  const left = $('#left-panel'), right = $('#right-panel');
  const lt = $('#left-toggle'), rt = $('#right-toggle');
  const isSmall = () => window.innerWidth < 760;
  const setLeft = (open) => {
    left.classList.toggle('collapsed', !open);
    lt.classList.toggle('open', open);
    lt.textContent = open ? '◂' : '▸';
  };
  const setRight = (open) => {
    right.classList.toggle('collapsed', !open);
    rt.classList.toggle('open', open);
    rt.textContent = open ? '▸' : '◂';
  };
  lt.addEventListener('click', () => setLeft(left.classList.contains('collapsed')));
  rt.addEventListener('click', () => setRight(right.classList.contains('collapsed')));

  // tabs
  $$('.ptab').forEach((tab) => {
    tab.addEventListener('click', () => {
      $$('.ptab').forEach((t) => t.classList.toggle('active', t === tab));
      $('#lpanel-world').classList.toggle('hidden', tab.dataset.ltab !== 'world');
      $('#lpanel-outliner').classList.toggle('hidden', tab.dataset.ltab !== 'outliner');
    });
  });
  app.bus.on('project', () => { /* keep tab */ });

  // start with panels open on desktop, inspector collapsed on small screens
  setLeft(true);
  setRight(true);
  if (isSmall()) { setLeft(false); setRight(false); }

  // when user adds from the World panel on a small screen, collapse it so the scene is visible
  app.bus.on('model', () => { /* no-op */ });

  $('#btn-group').addEventListener('click', () => app.groupSelection());
  $('#btn-ungroup').addEventListener('click', () => app.ungroupSelection());

  syncHistory();
  syncViewButtons();
}

/* ------------------------- helpers ------------------------- */

export function pickFile(app, accept, cb) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = accept;
  inp.style.display = 'none';
  inp.addEventListener('change', () => {
    const file = inp.files && inp.files[0];
    if (file) cb(file);
    inp.remove();
  });
  document.body.appendChild(inp);
  inp.click();
}

export function confirmModal(title, body, okLabel, onOk) {
  openModal(`
    <h1 style="font-size:21px">${title}</h1>
    <p class="lead">${body}</p>
    <div class="modal-actions">
      <button class="btn" data-close>Cancel</button>
      <button class="btn primary" id="confirm-ok">${okLabel}</button>
    </div>`, {
    onMount: (modal, close) => {
      modal.querySelector('#confirm-ok').addEventListener('click', () => { close(); onOk(); });
    },
  });
}

/* ------------------------- export modal ------------------------- */

export function exportModal(app) {
  const hasSel = app.model.selection.size > 0;
  openModal(`
    <h1>⇪ <em>Export</em></h1>
    <p class="lead">Take your creation anywhere. STL is ready for 3D printing; GLB keeps materials for other 3D apps &amp; game engines; PNG captures your viewport.</p>
    <div class="export-opts">
      <button class="export-opt" data-exp="stl"><b>STL (binary)</b><span>Watertight meshes · 3D print &amp; slicers</span></button>
      <button class="export-opt" data-exp="glb"><b>GLB (glTF binary)</b><span>Full PBR materials · AR / web / Blender</span></button>
      <button class="export-opt" data-exp="png"><b>PNG snapshot</b><span>Screenshot of the current 3D view</span></button>
      <button class="export-opt" data-exp="save"><b>.holo.json project</b><span>Editable project with undo history</span></button>
    </div>
    <label style="display:flex;align-items:center;gap:8px;margin-top:14px;font-size:13px;color:var(--muted)">
      <input type="checkbox" id="exp-sel" ${app.opts.selectedOnlyExport ? 'checked' : ''} ${hasSel ? '' : 'disabled'} style="width:18px;height:18px;accent-color:#3ee8ff">
      Only export the selected parts ${hasSel ? `(${app.model.selection.size})` : '(nothing selected)'}
    </label>
    <div class="modal-actions"><button class="btn" data-close>Close</button></div>`, {
    onMount: (modal, close) => {
      const selBox = modal.querySelector('#exp-sel');
      selBox.addEventListener('change', () => { app.opts.selectedOnlyExport = selBox.checked; });
      modal.querySelectorAll('[data-exp]').forEach((b) => b.addEventListener('click', () => {
        const kind = b.dataset.exp;
        const only = selBox.checked && hasSel;
        close();
        if (kind === 'stl') app.exportSTL(only);
        else if (kind === 'glb') app.exportGLB(only);
        else if (kind === 'png') app.exportPNG();
        else if (kind === 'save') app.saveProject();
      }));
    },
  });
}

/* ------------------------- help / welcome modal ------------------------- */

export function helpModal(app, { welcome = false } = {}) {
  const features = [
    ['🖐', 'True touch-first 3D', 'One finger orbits, two fingers pinch-zoom &amp; pan, tap to pick, long-press to multi-select, double-tap to zoom to a part.'],
    ['✥', 'Direct manipulation gizmo', 'Big holographic arrows, plane squares and rings — drag parts exactly like you would with your hands. Snaps to a 5 cm / 15° grid.'],
    ['◈', 'Parametric parts', 'Every primitive stays editable: type exact sizes, position, rotation and scale. Change a box into a gear with 24 teeth in one field.'],
    ['⊕', 'Solid modeling (CSG)', 'Union, Cut and Intersect real solids to drill holes, carve windows or fuse parts — like professional CAD.'],
    ['✎', 'Draw 3D &amp; Sketch 2D', 'Draw a profile with your finger on any face and extrude it into a solid, or trace a 2D outline on the floor and pull it up.'],
    ['⧉', 'Take apart &amp; rebuild', 'Every model is made of separate named parts. Tap any part — remove it, clone it, hide it, repaint it, explode the whole assembly.'],
    ['🧩', 'World library', '16 ready-made real-world machines &amp; objects (car, laptop, drone, engine…) built from dozens of editable parts each.'],
    ['⚛', 'All 118 elements + Atomic Lab', 'Open the Periodic Table and drop any element in as a real 3D atom. Select it to add or remove <b>protons, neutrons or electrons</b>: it transmutes into the matching element, becomes an isotope or an ion — with real measured properties and decay predictions. Go past Z=118 to invent predicted new elements (IUPAC names, island of stability, half-life estimates).'],
    ['🏭', 'How to make any element', 'Every atom shows its <b>synthesis plan</b>: cosmic origin, feed/target, production route (mining, reactor neutron capture, heavy-ion fusion), reaction equation, conditions, facility and scale — plus a live <b>criteria checklist</b> (protons, neutrons, electrons, lifetime, N/Z balance, Coulomb barrier, shell closure) and the factors that decide whether it can be made at all, even for superheavies never synthesised.'],
    ['✦', 'AI Mode (optional)', 'Press <b>AI</b> in the top bar to let an AI design, build and transmute for you. Use an API key (OpenAI, Anthropic, Gemini, OpenRouter) or a local model via Ollama / LM Studio — your key stays in this browser. Local server proxy included (<code>npm run app</code>).'],
    ['🎨', '14 physical materials', 'Steel, gold, chrome, copper, glass, rubber, wood, concrete, glowing neon… plus 24 colours and a custom colour picker.'],
    ['◎', 'X-Ray, Section &amp; Explode', 'See through parts, slice the model along any axis to inspect inside, or pull every part apart to understand the assembly.'],
    ['↔', 'Measure', 'Tap two points to get an exact distance in metres, centimetres and millimetres.'],
    ['⇪', 'Save, open &amp; export', 'Projects save as .holo.json. Export STL for 3D printing, GLB for AR/Blender/games, or PNG snapshots. Import GLB/STL/OBJ too.'],
  ];
  const gestures = [
    ['Orbit the camera', 'Drag on empty space (one finger) or left-drag with a mouse'],
    ['Zoom / pan', 'Pinch with two fingers, or scroll / right-drag with a mouse'],
    ['Select a part', 'Tap it'],
    ['Select several parts', 'Long-press a part (or Shift / Ctrl + tap)'],
    ['Zoom to a part', 'Double-tap it, or press <kbd>F</kbd>'],
    ['Move / Rotate / Scale', 'Pick the tool in the dock, then drag the coloured handles'],
    ['Undo / Redo', '<kbd>Ctrl</kbd>+<kbd>Z</kbd> · <kbd>Ctrl</kbd>+<kbd>Y</kbd>'],
    ['Clone · Delete', '<kbd>Ctrl</kbd>+<kbd>D</kbd> or <kbd>C</kbd> · <kbd>Del</kbd>'],
    ['Tools', '<kbd>1</kbd> Select <kbd>2</kbd> Move <kbd>3</kbd> Rotate <kbd>4</kbd> Scale <kbd>A</kbd> Add <kbd>P</kbd> Paint <kbd>B</kbd> Combine <kbd>D</kbd> Draw <kbd>S</kbd> Sketch <kbd>M</kbd> Measure'],
    ['View modes', '<kbd>X</kbd> X-Ray · <kbd>T</kbd> Section · <kbd>E</kbd> Explode · <kbd>F</kbd> Focus'],
  ];
  openModal(`
    <h1>${welcome ? 'Welcome to <em>HOLOFORGE</em>' : 'HOLOFORGE <em>Help</em>'}</h1>
    <p class="lead">${welcome
      ? 'A holographic, touch-first 3D CAD studio for your laptop screen. Build anything from a single atom to a whole car — every part is real, separate and directly editable with your fingers.'
      : 'Everything HOLOFORGE can do, and how to drive it with touch or mouse.'}</p>
    <h3>What it can do</h3>
    <div class="feat-grid">
      ${features.map(([i, t, d]) => `<div class="feat"><span class="fi">${i}</span><span><b>${t}</b>${d}</span></div>`).join('')}
    </div>
    <h3>Gestures &amp; shortcuts</h3>
    <div class="help-grid">
      ${gestures.map(([t, d]) => `<div class="help-card"><b>${t}</b>${d}</div>`).join('')}
    </div>
    <div class="modal-actions">
      <button class="btn" data-close>Close</button>
      ${welcome ? `<button class="btn" id="welcome-demo">▶ Load demo car</button><button class="btn primary" id="welcome-start">✦ Start creating</button>` : ''}
    </div>`, {
    wide: true,
    onMount: (modal, close) => {
      modal.querySelector('#welcome-start')?.addEventListener('click', () => {
        close();
        app.toast('Open “World” on the left to add your first element or model ✨', 'ok');
      });
      modal.querySelector('#welcome-demo')?.addEventListener('click', () => {
        close();
        app.addCatalog('car');
        app.setView('iso');
      });
    },
  });
}
