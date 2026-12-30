import * as THREE from 'three';
import { MATERIALS, MATERIAL_KEYS, COLOR_SWATCHES, DENSITY } from '../core/materials.js';
import { fmtLen, fmtVolume, fmtNum, round, el, $, $$ } from '../core/util.js';
import { PRIMITIVES } from '../data/library.js';
import { geometryStats } from '../core/geometry.js';
import {
  describeAtom, elementInfo, fmtTemp, fmtDensity, shellText, defaultAtomCounts,
  stabiliseNeutrons, MAX_Z, MAX_N, MAX_E,
} from '../data/atomic.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const SHAPE_NAMES = {
  box: 'Box', roundedBox: 'Rounded Box', sphere: 'Sphere', hemisphere: 'Hemisphere', cylinder: 'Cylinder', cone: 'Cone',
  capsule: 'Capsule', torus: 'Torus', torusKnot: 'Torus Knot', tube: 'Hollow Tube', pipe: 'Pipe', gear: 'Gear',
  star: 'Star', prism: 'Prism', heart: 'Heart', arrow: 'Arrow', cross: 'Cross', boltShape: 'Lightning', wedge: 'Wedge',
  lens: 'Lens', coneShell: 'Cone Shell', lathe: 'Lathe', spring: 'Spring', plane: 'Plane', floor: 'Floor', text: '3D Text',
  sketch: 'Sketch', mesh: 'Baked Mesh', compound: 'Compound',
};

const SHAPE_PARAMS = {
  box: [['w', 'Width', 0.01, 0.01], ['h', 'Height', 0.01, 0.01], ['d', 'Depth', 0.01, 0.01]],
  roundedBox: [['w', 'Width', 0.01, 0.01], ['h', 'Height', 0.01, 0.01], ['d', 'Depth', 0.01, 0.01], ['r', 'Radius', 0.001, 0.005]],
  sphere: [['r', 'Radius', 0.01, 0.01]],
  hemisphere: [['r', 'Radius', 0.01, 0.01]],
  cylinder: [['rt', 'Top R', 0.005, 0.01], ['rb', 'Bottom R', 0.005, 0.01], ['h', 'Height', 0.01, 0.01]],
  cone: [['r', 'Radius', 0.01, 0.01], ['h', 'Height', 0.01, 0.01]],
  capsule: [['r', 'Radius', 0.005, 0.01], ['len', 'Length', 0.01, 0.01]],
  torus: [['r', 'Radius', 0.01, 0.01], ['t', 'Tube', 0.005, 0.005]],
  torusKnot: [['r', 'Radius', 0.01, 0.01], ['t', 'Tube', 0.005, 0.005]],
  tube: [['r', 'Radius', 0.005, 0.01], ['len', 'Length', 0.01, 0.01]],
  pipe: [['ro', 'Outer R', 0.005, 0.01], ['ri', 'Inner R', 0.005, 0.01], ['h', 'Height', 0.01, 0.01]],
  gear: [['ro', 'Radius', 0.01, 0.01], ['teeth', 'Teeth', 5, 1], ['depth', 'Thickness', 0.01, 0.01]],
  star: [['r', 'Radius', 0.01, 0.01], ['points', 'Points', 3, 1], ['depth', 'Thickness', 0.01, 0.01]],
  prism: [['r', 'Radius', 0.01, 0.01], ['sides', 'Sides', 3, 1], ['depth', 'Thickness', 0.01, 0.01]],
  heart: [['r', 'Size', 0.01, 0.01], ['depth', 'Thickness', 0.01, 0.01]],
  arrow: [['r', 'Size', 0.01, 0.01], ['depth', 'Thickness', 0.01, 0.01]],
  cross: [['r', 'Size', 0.01, 0.01], ['depth', 'Thickness', 0.01, 0.01]],
  boltShape: [['r', 'Size', 0.01, 0.01], ['depth', 'Thickness', 0.01, 0.01]],
  wedge: [['w', 'Width', 0.01, 0.01], ['h', 'Height', 0.01, 0.01], ['d', 'Depth', 0.01, 0.01]],
  spring: [['r', 'Coil R', 0.01, 0.01], ['wire', 'Wire R', 0.002, 0.002], ['turns', 'Turns', 1, 1], ['len', 'Length', 0.01, 0.01]],
  lens: [['r', 'Radius', 0.01, 0.01], ['t', 'Bulge', 0.005, 0.005]],
  coneShell: [['r', 'Radius', 0.01, 0.01], ['h', 'Height', 0.01, 0.01]],
  text: [['text', 'Text', 0, 0, 'text'], ['size', 'Size', 0.02, 0.01], ['depth', 'Depth', 0.005, 0.005]],
  plane: [['w', 'Width', 0.01, 0.01], ['h', 'Height', 0.01, 0.01]],
  floor: [['w', 'Width', 0.01, 0.01], ['d', 'Depth', 0.01, 0.01]],
};

const VIEW_BUTTONS = [['iso', 'Iso'], ['front', 'Front'], ['top', 'Top'], ['right', 'Side'], ['back', 'Back'], ['left', 'Left']];

export class Inspector {
  constructor(app) {
    this.app = app;
    this.root = document.getElementById('inspector');
    for (const evt of ['tool', 'selection', 'options', 'history', 'project']) {
      app.bus.on(evt, () => this.render());
    }
    app.bus.on('model', () => { if (!this._editing()) this.render(); else this.syncLive(); });
    app.bus.on('live', () => this.syncLive());
    app.bus.on('view', () => this.syncView());
    this.render();
  }

  _editing() {
    const a = document.activeElement;
    return !!(a && this.root.contains(a) && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA'));
  }

  render() {
    const app = this.app;
    const tool = app.tool;
    const special = ['add', 'paint', 'delete', 'boolean', 'draw', 'sketch', 'measure'].includes(tool);
    this._atomId = app.selectedAtomId();
    let html = '';
    if (special) html += this.toolPanel(tool);
    else {
      const sel = app.model.selectedParts();
      html += sel.length ? this.selectionPanel(sel) : this.emptyPanel();
    }
    html += this.viewPanel();
    this.root.innerHTML = html;
    this.bind();
  }

  /* ------------------------- Atomic Lab panel ------------------------- */

  atomLabPanel(atomId, d) {
    const app = this.app;
    const el = d.element;
    const { z, n, e } = d;
    const stab = d.stability;
    const prevEl = z > 0 ? elementInfo(z - 1) : null;
    const nextEl = elementInfo(Math.min(MAX_Z, z + 1));
    const statusClass = stab.status === 'stable' ? 'stable' : stab.status === 'predicted' ? 'predicted' : 'radioactive';
    const canMinusZ = z > 0 && !(z === 1 && n === 0);
    const canMinusN = n > 0 && !(z === 0 && n === 1);
    const targetN = z >= 1 && z <= 83 && z !== 43 && z !== 61 ? stabiliseNeutrons(z, n) : n;
    const neutral = (Math.abs(d.charge) > 0 && z > 0);
    const row = (key, label, hint, value, color, canMinus, canPlus) => `
      <div class="ac-row">
        <div class="ac-lab"><i style="background:${color}"></i><span>${label}<small>${hint}</small></span></div>
        <button class="ac-btn minus" data-ad="${key}" data-dd="-1" ${canMinus ? '' : 'disabled'} aria-label="Remove one ${label}">−</button>
        <div class="ac-val" data-count="${key}">${value}</div>
        <button class="ac-btn plus" data-ad="${key}" data-dd="1" ${canPlus ? '' : 'disabled'} aria-label="Add one ${label}">+</button>
      </div>`;
    const pv = (label, value) => `<div class="kv"><span>${label}</span><span>${value}</span></div>`;
    const syn = z > 0 ? d.synthesis : null;
    const synthRows = syn ? [
      ['Origin', syn.origin],
      ['Feed / target', syn.feed],
      ['Route', syn.route],
      syn.reaction ? ['Reaction', syn.reaction] : null,
      ['Conditions', syn.conditions],
      ['Facility', syn.facility],
      ['Typical scale', syn.qty],
      syn.note ? ['Notes', syn.note] : null,
    ].filter(Boolean).map(([k, v]) => `<div class="synth-row"><b>${esc(k)}</b><span>${esc(v)}</span></div>`).join('') : '';
    const synthCrit = syn ? syn.criteria.map((c) => `
      <div class="synth-crit ${c.state}">
        <span class="sc-ic">${c.icon}</span>
        <div class="sc-body">
          <b>${esc(c.label)}</b>
          <span class="sc-val">${esc(c.value)}</span>
          ${c.hint ? `<small>${esc(c.hint)}</small>` : ''}
        </div>
        <span class="sc-dot" title="${c.state === 'ok' ? 'met' : c.state === 'info' ? 'information' : c.state === 'warn' ? 'attention needed' : 'not achievable'}"></span>
      </div>`).join('') : '';
    const synthFactors = syn ? syn.factors.map((f) => `<div class="atom-note"><b>${f.icon} ${esc(f.title)}</b><span>${esc(f.text)}</span></div>`).join('') : '';
    const synthSection = syn ? `
      <div class="sec synth-sec">
        <div class="sec-title">How to make it <span class="sp">synthesis · criteria · factors</span></div>
        <div class="synth-head">
          <span class="synth-kind ${syn.kindCls}">${syn.kindIcon} ${esc(syn.kindLabel)}</span>
          <span class="synth-diff" title="${esc(syn.difficultyLabel)}">${'●'.repeat(syn.difficulty)}${'○'.repeat(Math.max(0, 5 - syn.difficulty))}<em>${syn.difficulty}/5</em></span>
        </div>
        <div class="synth-route">${synthRows}</div>
        <div class="synth-sub">Criteria to make ${esc(d.isotope)} ${d.charge !== 0 ? `<span>(${esc(d.ionLabel)})</span>` : ''}</div>
        <div class="synth-crits">${synthCrit}</div>
        <div class="synth-sub">Factors that decide whether it can be made</div>
        <div class="synth-factors">${synthFactors}</div>
      </div>` : '';
    const propRows = el.z === 0 ? '' : `
      ${pv('Atomic mass', `${el.mass ?? '—'} u${el.massEstimated ? ' <em class="pred-em">predicted</em>' : ''}`)}
      ${pv('Phase at STP', esc(el.phase || '—'))}
      ${pv('Melting point', fmtTemp(el.melt))}
      ${pv('Boiling point', fmtTemp(el.boil))}
      ${pv('Density', fmtDensity(el.density))}
      ${pv('Electronegativity', el.en != null ? `${el.en} Pauling` : '—')}
      ${pv('Electron configuration', esc(el.cfg || shellText(d.shells) || '—'))}
      ${pv('Ionisation energy', el.ion != null ? `${Math.round(el.ion)} kJ/mol` : '—')}
      ${pv('Shells (current)', esc(d.shellText || '—'))}
      ${pv('Mass number', `A = Z + N = ${d.a}`)}
      ${pv('Charge', d.charge === 0 ? '0 (neutral)' : `${d.charge > 0 ? '+' : ''}${d.charge} e · ${esc(d.ionLabel)}`)}
      ${el.block ? pv('Block · Period · Group', `${el.block}${el.predicted ? ' (pred.)' : ''} · ${el.period ?? '—'} · ${el.group ?? '—'}`) : ''}
    `;
    return `
      <div class="insp-head atom-head">
        <div class="atom-sym" style="border-color:${el.color};color:${el.color};background:${el.color}1c;box-shadow:0 0 18px ${el.color}55"><b>${esc(el.symbol)}</b><small>Z ${z}</small></div>
        <div class="atom-title">
          <div class="atom-name">${esc(el.name)} ${el.predicted ? '<span class="atag pred">predicted new element</span>' : ''}${d.charge !== 0 ? `<span class="atag ion">${esc(d.ionLabel)}</span>` : ''}</div>
          <div class="atom-sub">${esc(d.isotope)}${d.isotopeName ? ' · ' + esc(d.isotopeName) : ''} · ${esc(el.cat)}</div>
        </div>
      </div>
      <div class="sec atom-lab">
        <div class="sec-title">Atomic Lab <span class="sp">add / remove subatomic particles</span></div>
        <div class="atom-badges">
          <span class="abadge ${statusClass}">${esc(stab.label)}</span>
          ${stab.status !== 'stable' ? `<span class="abadge mode">☢ ${esc(stab.mode)}</span><span class="abadge hl">t½ ${esc(stab.halfLife)}</span>` : ''}
        </div>
        ${row('z', 'Protons', 'Z — defines the element', z, '#ff5d6c', canMinusZ, z < MAX_Z)}
        ${row('n', 'Neutrons', `N — mass number A = ${d.a}`, n, '#6fa8ff', canMinusN, n < MAX_N)}
        ${row('e', 'Electrons', d.charge === 0 ? 'charge = Z − E = 0 (neutral)' : `charge = Z − E = ${d.charge > 0 ? '+' : ''}${d.charge}`, e, '#ffe45e', e > 0, e < MAX_E)}
        <div class="atom-xm">−1 proton → <b>${prevEl ? esc(prevEl.name) : 'neutron cluster'}</b> · +1 proton → <b>${esc(nextEl.name)}</b>${nextEl.predicted ? ' (predicted)' : ''}</div>
        <div class="act-grid" style="margin-top:7px">
          <button class="act small" data-act="atom-stabilise" ${targetN !== n && d.neutronGap != null ? '' : 'disabled'} title="Move to the nearest stable isotope">🎯 Stabilise isotope</button>
          <button class="act small" data-act="atom-neutral" ${neutral ? '' : 'disabled'} title="Balance electrons and protons">⚡ Neutralise ion</button>
        </div>
        <div class="atom-jump">
          <label><span>Jump to element Z</span><input id="atom-z" type="number" min="0" max="${MAX_Z}" step="1" value="${z}"></label>
          <button class="act small" data-act="atom-goto">Go ⚛</button>
        </div>
      </div>
      ${el.z === 0 ? '' : `<div class="sec">
        <div class="sec-title">Scientific properties <span class="sp">${el.predicted ? 'extrapolated' : el.propsEstimated ? 'some predicted' : 'measured'}</span></div>
        ${propRows}
        ${d.neutronGap != null && el.z >= 1 && el.z <= 83 ? `<div class="kv"><span>Distance to stability</span><span>${d.neutronGap === 0 ? '0 — stable' : `${d.neutronGap > 0 ? '−' : '+'}${Math.abs(d.neutronGap)} neutron${Math.abs(d.neutronGap) === 1 ? '' : 's'} to reach stable`}</span></div>` : ''}
      </div>`}
      ${synthSection}
      <div class="sec">
        <div class="sec-title">Behaviour &amp; predictions</div>
        <div class="atom-notes">
          ${d.notes.map((nt) => `<div class="atom-note"><b>${nt.icon} ${esc(nt.title)}</b><span>${esc(nt.text)}</span></div>`).join('')}
        </div>
      </div>`;
  }

  /* ------------------------- tool panels ------------------------- */

  toolPanel(tool) {
    const app = this.app;
    if (tool === 'add') {
      const held = app.addShape;
      return `
        <div class="insp-head"><span class="em">✚</span><div class="insp-title">Add — place parts</div></div>
        <div class="sec">
          <div class="sec-title">Held shape <span class="sp">${esc(held.name)}</span></div>
          <div class="tool-note">Tap a surface or the floor to drop a <b>${esc(held.name)}</b>, aligned to that face. Pick another shape below.</div>
          <div class="add-grid" id="add-grid">
            ${PRIMITIVES.map((p) => `<button class="add-tile ${p.name === held.name ? 'sel' : ''}" data-add="${p.key}" title="${esc(p.name)}"><span class="em">${p.em}</span><span>${esc(p.name)}</span></button>`).join('')}
          </div>
          <div class="act-grid" style="margin-top:8px">
            <button class="act amber" data-act="add-center">✚ Add at centre</button>
            <button class="act" data-act="tool-select">◈ Done</button>
          </div>
        </div>`;
    }
    if (tool === 'paint') {
      const b = app.brush;
      const selected = app.model.selection.size;
      return `
        <div class="insp-head"><span class="em">◐</span><div class="insp-title">Paint materials</div></div>
        <div class="sec">
          <div class="sec-title">Brush <span class="sp">${esc(MATERIALS[b.material]?.name || b.material)}</span></div>
          <div class="tool-note">Pick a finish, then <b>tap any part</b> to paint it. Each tap is one undo step.</div>
          ${this.materialGrid(b.material)}
          <div class="sec-title" style="margin-top:10px">Colour</div>
          ${this.swatchGrid(b.color, b.color)}
          ${selected ? `<button class="act amber" style="width:100%;margin-top:8px" data-act="paint-selection">◐ Paint ${selected} selected part${selected === 1 ? '' : 's'}</button>` : ''}
        </div>`;
    }
    if (tool === 'delete') {
      return `
        <div class="insp-head"><span class="em">✖</span><div class="insp-title">Delete parts</div></div>
        <div class="sec"><div class="tool-note">Tap any part in the scene to remove it. Every delete can be undone with <b>Ctrl+Z</b> or the Undo button.</div>
        <button class="act danger" style="width:100%" data-act="delete-selection">✖ Delete selected (${app.model.selection.size})</button></div>`;
    }
    if (tool === 'boolean') {
      const ids = Array.from(app.model.selection);
      const chips = ids.map((id, i) => {
        const p = app.model.get(id);
        return `<div class="kv"><span>${String.fromCharCode(65 + i)}${i === 0 ? ' · base' : ''}</span><span>${esc(p?.name || '?')}</span></div>`;
      }).join('') || `<div class="kv-note">No parts selected yet. Tap a part to add it as <b>A</b>, then another as <b>B</b>.</div>`;
      const enough = ids.length >= 2;
      return `
        <div class="insp-head"><span class="em">⊕</span><div class="insp-title">Combine solids</div></div>
        <div class="sec">
          <div class="sec-title">Operands <span class="sp">${ids.length} selected</span></div>
          ${chips}
          <div class="kv-note">Tap parts in the scene to add / remove them. Ordered: A is the base for every operation.</div>
        </div>
        <div class="sec">
          <div class="sec-title">Operation</div>
          <div class="booleans">
            <button class="boolean-btn" data-bool="union" ${enough ? '' : 'disabled'}><span class="bsym">∪</span>Union<small>A + B merge</small></button>
            <button class="boolean-btn" data-bool="subtract" ${enough ? '' : 'disabled'}><span class="bsym">−</span>Cut<small>A minus B</small></button>
            <button class="boolean-btn" data-bool="intersect" ${enough ? '' : 'disabled'}><span class="bsym">∩</span>Intersect<small>only overlap</small></button>
            <button class="boolean-btn" data-bool="clear" ${ids.length ? '' : 'disabled'}><span class="bsym">⟲</span>Clear picks<small>start over</small></button>
          </div>
          <div class="kv-note">Tip: overlapping parts work best. CSG needs closed solids, so combine primitives &amp; extrusions.</div>
        </div>`;
    }
    if (tool === 'draw') {
      const d = app.draw;
      const n = d.points.length;
      return `
        <div class="insp-head"><span class="em">✎</span><div class="insp-title">Draw 3D</div></div>
        <div class="sec">
          <div class="tool-note">${d.active ? `Drawing on a <b>${Math.abs(d.normal.y) > 0.9 ? 'horizontal' : 'vertical / angled'}</b> plane · <b>${n}</b> point${n === 1 ? '' : 's'}` : 'Tap a face or the floor to choose your drawing plane. Then tap points around a loop, or drag to draw freehand.'}</div>
          <div class="range-row"><span>Extrude</span><input id="extrude-height" type="range" min="0.02" max="1.5" step="0.02" value="${app.opts.extrudeHeight}"><span class="val" id="extrude-val">${Math.round(app.opts.extrudeHeight * 100)}cm</span></div>
          <div class="act-grid">
            <button class="act amber" data-act="draw-finish" ${n >= 3 ? '' : 'disabled'}>⬆ Extrude solid</button>
            <button class="act" data-act="draw-undo" ${n ? '' : 'disabled'}>↶ Undo point</button>
          </div>
          <button class="act danger" style="width:100%;margin-top:5px" data-act="draw-cancel">✖ Cancel drawing</button>
        </div>`;
    }
    if (tool === 'sketch') {
      const n = app.sketch.points.length;
      return `
        <div class="insp-head"><span class="em">▱</span><div class="insp-title">Sketch 2D → 3D</div></div>
        <div class="sec">
          <div class="tool-note">The camera looks straight down at the floor grid. <b>Tap points</b> to trace a closed profile (snaps to 5 cm), then extrude it upward. Drag to orbit &amp; inspect.</div>
          <div class="range-row"><span>Height</span><input id="extrude-height" type="range" min="0.02" max="2" step="0.02" value="${app.opts.extrudeHeight}"><span class="val" id="extrude-val">${Math.round(app.opts.extrudeHeight * 100)}cm</span></div>
          <div class="act-grid">
            <button class="act amber" data-act="sketch-finish" ${n >= 3 ? '' : 'disabled'}>⬆ Finish &amp; extrude</button>
            <button class="act" data-act="sketch-undo" ${n ? '' : 'disabled'}>↶ Undo point</button>
          </div>
          <div class="act-grid" style="margin-top:5px">
            <button class="act" data-act="sketch-top" title="Look straight down">⌖ Top view</button>
            <button class="act danger" data-act="tool-select">✖ Cancel</button>
          </div>
          <div class="kv-note">${n} point${n === 1 ? '' : 's'} placed · tap near the first point to close the loop.</div>
        </div>`;
    }
    if (tool === 'measure') {
      const m = app.measure;
      return `
        <div class="insp-head"><span class="em">↔</span><div class="insp-title">Measure</div></div>
        <div class="sec">
          <div class="tool-note">Tap two points on any surface (or the floor) to measure the straight-line distance.</div>
          <div class="kv"><span>Status</span><span>${m.pts.length === 0 ? 'Pick point A' : m.pts.length === 1 ? 'Pick point B' : 'Measured'}</span></div>
          ${m.dist ? `<div class="kv"><span>Distance</span><span>${m.dist.toFixed(4)} m</span></div><div class="kv"><span>Metric</span><span>${(m.dist * 100).toFixed(2)} cm · ${(m.dist * 1000).toFixed(1)} mm</span></div>` : ''}
          <button class="act" style="width:100%;margin-top:8px" data-act="measure-clear">⟲ Clear measurement</button>
        </div>`;
    }
    return '';
  }

  materialGrid(current) {
    return `<div class="mats">${MATERIAL_KEYS.map((k) => {
      const m = MATERIALS[k];
      const bg = m.emissive ? `radial-gradient(circle at 35% 30%, #fff, ${m.color} 45%, #06303c)` : `radial-gradient(circle at 35% 30%, rgba(255,255,255,.85), ${m.color} 45%, #0a1118)`;
      return `<button class="mat ${k === current ? 'sel' : ''}" data-mat="${k}" title="${esc(m.name)}"><span class="orb" style="background:${bg}"></span><span>${esc(m.name)}</span></button>`;
    }).join('')}</div>`;
  }

  swatchGrid(currentColor, brushColor) {
    return `<div class="swatches">${COLOR_SWATCHES.map((c) => `<button class="sw ${c.toLowerCase() === String(currentColor).toLowerCase() || c.toLowerCase() === String(brushColor).toLowerCase() ? 'sel' : ''}" data-color="${c}" style="background:${c}" title="${c}"></button>`).join('')}
      <label class="sw" style="background:conic-gradient(red,yellow,lime,cyan,blue,magenta,red);display:inline-flex;align-items:center;justify-content:center;cursor:pointer" title="Custom colour"><input id="custom-color" type="color" value="${/^#[0-9a-f]{6}$/i.test(currentColor || '') ? currentColor : '#3ee8ff'}" style="opacity:0;width:100%;height:100%;position:absolute;pointer-events:none"><span style="font-size:13px;color:#fff;text-shadow:0 1px 2px #000">＋</span></label>
    </div>`;
  }

  emptyPanel() {
    return `
      <div class="sec">
        <div class="sec-title">Inspector</div>
        <div class="insp-empty"><b>Nothing selected.</b> Tap a part to inspect and sculpt it, or pick a tool from the dock below.</div>
        <div class="insp-empty" style="margin-top:6px">• <b>Drag on empty space</b> to orbit · <b>two fingers</b> pinch zoom &amp; pan<br>• <b>Long-press</b> a part (or Shift+tap) to multi-select<br>• <b>Double-tap</b> a part to zoom to it<br>• Open <b>World</b> on the left to add elements &amp; real-world models</div>
      </div>`;
  }

  /* ------------------------- selection panel ------------------------- */

  selectionPanel(sel) {
    const app = this.app;
    const part = sel[sel.length - 1];
    const rec = app.model.rec(part.id);
    const stats = rec ? geometryStats(rec.geo) : null;
    const sc = part.scale || [1, 1, 1];
    const size = stats ? stats.size.clone().multiply(new THREE.Vector3(Math.abs(sc[0]), Math.abs(sc[1]), Math.abs(sc[2]))) : null;
    const volume = stats ? stats.volume * Math.abs(sc[0] * sc[1] * sc[2]) : 0;
    const massG = volume * 1e6 * (DENSITY[part.material] ?? 1);
    const multi = sel.length > 1;
    const rotDeg = (part.rot || [0, 0, 0]).map((r) => (r * 180) / Math.PI);

    let html = `
      <div class="insp-head">
        <span class="em">${multi ? '⧉' : '◈'}</span>
        ${multi
          ? `<div class="insp-title" style="flex:1;font-size:14px;font-weight:700">${sel.length} parts selected <span style="color:var(--muted);font-weight:500;font-size:12px">· last: ${esc(part.name)}</span></div>`
          : `<input class="insp-name" id="part-name" value="${esc(part.name)}" aria-label="Part name" />`}
      </div>`;

    // Atomic Lab: when the selection belongs to an atom, show the live atom editor on top
    const atomId = app.selectedAtomId();
    if (atomId) {
      const counts = app.atomCounts(atomId);
      if (counts) html += this.atomLabPanel(atomId, describeAtom(counts));
    }

    if (multi) {
      html += `
        <div class="sec">
          <div class="sec-title">Multi-selection <span class="sp">${sel.length} parts</span></div>
          <div class="kv-note" style="margin-top:0">${sel.slice(0, 12).map((p) => esc(p.name)).join(' · ')}${sel.length > 12 ? ' …' : ''}</div>
          <div class="act-grid" style="margin-top:8px">
            <button class="act amber" data-act="group">⛶ Group</button>
            <button class="act" data-act="focus">⌖ Focus</button>
            <button class="act" data-act="clone">⧉ Clone all</button>
            <button class="act danger" data-act="delete">✖ Delete all</button>
          </div>
          <div class="act-grid" style="margin-top:5px">
            <button class="act amber" data-act="goto-boolean">⊕ Combine solids…</button>
            <button class="act" data-act="deselect">◌ Deselect</button>
          </div>
        </div>`;
    } else {
      const params = SHAPE_PARAMS[part.shape];
      html += `
        <div class="sec">
          <div class="sec-title">Transform <span class="sp">${fmtLen(size ? Math.max(size.x, size.y, size.z) : 0)} max</span>${atomId ? ' · atom part' : ''}</div>
          <div class="row3" style="margin-bottom:6px">
            ${['X', 'Y', 'Z'].map((ax, i) => `<label class="num ${ax.toLowerCase()}"><span>POS ${ax}</span><input class="tf" data-f="pos" data-i="${i}" type="number" step="0.01" value="${fmtNum(part.pos[i], 3)}"></label>`).join('')}
          </div>
          <div class="row3" style="margin-bottom:6px">
            ${['X', 'Y', 'Z'].map((ax, i) => `<label class="num ${ax.toLowerCase()}"><span>ROT ${ax}°</span><input class="tf" data-f="rot" data-i="${i}" type="number" step="5" value="${fmtNum(rotDeg[i], 1)}"></label>`).join('')}
          </div>
          <div class="row3">
            ${['X', 'Y', 'Z'].map((ax, i) => `<label class="num ${ax.toLowerCase()}"><span>SCALE ${ax}</span><input class="tf" data-f="scale" data-i="${i}" type="number" step="0.05" value="${fmtNum(sc[i], 3)}"></label>`).join('')}
          </div>
          <div class="act-grid three" style="margin-top:7px">
            <button class="act small" data-act="focus">⌖ Focus</button>
            <button class="act small" data-act="drop">⤓ Drop to floor</button>
            <button class="act small" data-act="reset-rot">⟲ Reset rot</button>
          </div>
        </div>`;

      if (params) {
        html += `
        <div class="sec">
          <div class="sec-title">Shape · ${esc(SHAPE_NAMES[part.shape] || part.shape)} <span class="sp">live parametric</span></div>
          <div class="row3">
            ${params.map(([key, label, min, step, type]) => {
              const v = part.params?.[key];
              if (type === 'text') return `<label class="num" style="grid-column:span 2"><span>${label}</span><input class="sp" data-key="${key}" data-type="text" type="text" maxlength="24" value="${esc(v ?? '')}"></label>`;
              return `<label class="num"><span>${label}</span><input class="sp" data-key="${key}" data-type="number" data-min="${min}" type="number" step="${step}" value="${fmtNum(v ?? 0, 3)}"></label>`;
            }).join('')}
          </div>
        </div>`;
      }

      html += `
        <div class="sec">
          <div class="sec-title">Material <span class="sp">${esc(MATERIALS[part.material]?.name || part.material)}</span></div>
          ${this.materialGrid(part.material)}
          <div class="sec-title" style="margin-top:9px">Colour</div>
          ${this.swatchGrid(part.color, part.color)}
        </div>

        <div class="sec">
          <div class="sec-title">Actions</div>
          <div class="act-grid">
            <button class="act" data-act="clone">⧉ Clone <span style="color:var(--muted);font-weight:500">(Ctrl+D)</span></button>
            <button class="act" data-act="hide">${part.visible === false ? '◉ Show' : '◎ Hide'}</button>
            <button class="act amber" data-act="group">⛶ Group</button>
            <button class="act danger" data-act="delete">✖ Delete</button>
          </div>
        </div>

        <div class="sec">
          <div class="sec-title">Part info</div>
          <div class="kv"><span>Type</span><span>${esc(SHAPE_NAMES[part.shape] || part.shape)}</span></div>
          ${part.shape === 'mesh' ? '' : `<div class="kv"><span>Size (W×H×D)</span><span>${fmtLen(size.x)} × ${fmtLen(size.y)} × ${fmtLen(size.z)}</span></div>`}
          <div class="kv"><span>Volume</span><span>${fmtVolume(volume)}</span></div>
          <div class="kv"><span>Est. mass</span><span>${massG >= 1000 ? round(massG / 1000, 2) + ' kg' : round(massG, 1) + ' g'}</span></div>
          <div class="kv"><span>Triangles</span><span>${stats ? stats.tris.toLocaleString() : '—'}</span></div>
          <div class="kv"><span>Assembly</span><span>${part.group ? esc(part.group) : '—'}</span></div>
        </div>`;
    }
    return html;
  }

  /* ------------------------- scene & view panel ------------------------- */

  viewPanel() {
    const app = this.app;
    const vp = app.vp;
    const s = app.model.stats();
    const sec = vp.section;
    const explode = app.explode;
    const mass = s.mass >= 1000 ? `${round(s.mass / 1000, 2)} kg` : `${round(s.mass, 1)} g`;
    return `
      <div class="sec view-sec">
        <div class="sec-title">Scene &amp; View <span class="sp">${s.parts} parts · ${(s.tris / 1000).toFixed(1)}k tris</span></div>
        <div class="act-grid three" style="margin-bottom:6px">
          <button class="act small ${app.model.xray ? 'on' : ''}" data-act="xray" title="See-through X-ray mode (X)">◎ X-Ray</button>
          <button class="act small ${sec.enabled ? 'on' : ''}" data-act="section" title="Section cut (T)">◫ Section</button>
          <button class="act small ${explode > 0 ? 'on' : ''}" data-act="explode" title="Exploded view (E)">❖ Explode</button>
        </div>
        ${explode > 0 ? `<div class="range-row"><span>Explode</span><input id="explode-range" type="range" min="0" max="2.5" step="0.05" value="${explode}"><span class="val" id="explode-val">${Math.round(explode * 100)}%</span></div>` : ''}
        ${sec.enabled ? `
        <div class="sec-title" style="margin-top:6px">Section cut <span class="sp">offset ${round(sec.offset, 2)} m</span></div>
        <div class="row3" style="margin-bottom:6px">
          ${['x', 'y', 'z'].map((a) => `<button class="act small ${sec.axis === a ? 'on' : ''}" data-sec-axis="${a}">Axis ${a.toUpperCase()}</button>`).join('')}
        </div>
        <div class="range-row"><span>Move</span><input id="section-range" type="range" min="-4" max="4" step="0.01" value="${sec.offset}"><span class="val" id="section-val">${round(sec.offset, 2)}</span></div>
        <button class="act small ${sec.flip ? 'on' : ''}" data-act="sec-flip" style="width:100%;margin-bottom:6px">⇄ Flip side (currently keeping ${sec.flip ? '−' : '+'}${sec.axis.toUpperCase()})</button>` : ''}
        <div class="act-grid" style="margin-bottom:6px">
          <button class="act small ${app.opts.snap ? 'on' : ''}" data-act="snap" title="Snap to 5 cm grid, 15° rotation, 5% scale">⌁ Snap: ${app.opts.snap ? 'On' : 'Off'}</button>
          <button class="act small" data-act="fit">⛶ Fit all</button>
        </div>
        <div class="act-grid three">
          ${VIEW_BUTTONS.map(([v, label]) => `<button class="act small" data-view="${v}">${label}</button>`).join('')}
        </div>
        <div class="kv" style="margin-top:8px"><span>Total volume</span><span>${fmtVolume(s.volume)}</span></div>
        <div class="kv"><span>Est. mass</span><span>${mass}</span></div>
      </div>`;
  }

  /* ------------------------- event binding ------------------------- */

  syncLive() {
    const app = this.app;
    const sel = app.model.selectedParts();
    if (sel.length !== 1) return;
    const part = sel[0];
    const rotDeg = (part.rot || [0, 0, 0]).map((r) => (r * 180) / Math.PI);
    this.root.querySelectorAll('.tf').forEach((inp) => {
      if (document.activeElement === inp) return;
      const i = +inp.dataset.i;
      const v = inp.dataset.f === 'rot' ? rotDeg[i] : part[inp.dataset.f][i];
      inp.value = fmtNum(v, 3);
    });
  }

  syncView() {
    // called for live view changes (explode / section sliders) — no DOM rebuild
    const app = this.app;
    const expVal = document.getElementById('explode-val');
    if (expVal) expVal.textContent = `${Math.round(app.explode * 100)}%`;
    const secVal = document.getElementById('section-val');
    if (secVal) secVal.textContent = round(app.vp.section.offset, 2);
  }

  bind() {
    const app = this.app;
    const root = this.root;

    // generic actions
    root.querySelectorAll('[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => this.action(btn.dataset.act, btn));
    });

    // view buttons
    root.querySelectorAll('[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => app.setView(btn.dataset.view));
    });

    // section axis
    root.querySelectorAll('[data-sec-axis]').forEach((btn) => {
      btn.addEventListener('click', () => app.setSection({ axis: btn.dataset.secAxis }));
    });

    // part name
    const nameInp = root.querySelector('#part-name');
    if (nameInp) {
      nameInp.addEventListener('change', () => {
        const sel = app.model.selectedParts();
        if (sel.length !== 1) return;
        const v = nameInp.value.trim() || 'Part';
        app.model.update(sel[0].id, { name: v }, { commit: true });
      });
    }

    // transform inputs
    root.querySelectorAll('.tf').forEach((inp) => {
      inp.addEventListener('change', () => {
        const sel = app.model.selectedParts();
        if (sel.length !== 1) return;
        const part = sel[0];
        const i = +inp.dataset.i;
        const f = inp.dataset.f;
        let v = parseFloat(inp.value);
        if (!Number.isFinite(v)) { this.syncLive(); return; }
        if (f === 'rot') v = (v * Math.PI) / 180;
        if (f === 'scale') v = Math.max(0.001, Math.abs(v));
        const arr = [...part[f]];
        arr[i] = v;
        app.model.update(part.id, { [f]: arr }, { commit: true });
      });
    });

    // shape params
    root.querySelectorAll('.sp').forEach((inp) => {
      inp.addEventListener('change', () => {
        const sel = app.model.selectedParts();
        if (sel.length !== 1) return;
        const part = sel[0];
        const key = inp.dataset.key;
        let v;
        if (inp.dataset.type === 'text') {
          v = inp.value.trim() || 'HOLO';
        } else {
          v = parseFloat(inp.value);
          const min = parseFloat(inp.dataset.min || '0');
          if (!Number.isFinite(v)) return;
          v = Math.max(min, v);
          if (key === 'teeth' || key === 'points' || key === 'sides' || key === 'turns') v = Math.max(min, Math.round(v));
        }
        const params = { ...(part.params || {}), [key]: v };
        app.model.update(part.id, { params }, { commit: true, rebuild: true });
      });
    });

    // material tiles
    root.querySelectorAll('.mat').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.mat;
        if (app.tool === 'paint' && !app.model.selection.size) {
          app.brush = { material: key, color: MATERIALS[key].color };
          app.bus.emit('options');
        } else {
          app.applyMaterialToSelection(key, MATERIALS[key].color);
          app.bus.emit('options');
        }
      });
    });

    // colour swatches
    root.querySelectorAll('.sw[data-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const color = btn.dataset.color;
        if (app.tool === 'paint' && !app.model.selection.size) {
          app.brush = { ...app.brush, color };
          app.bus.emit('options');
        } else {
          const sel = app.model.selectedParts();
          const mat = sel.length ? sel[sel.length - 1].material : app.brush.material;
          app.applyMaterialToSelection(mat, color);
          app.bus.emit('options');
        }
      });
    });

    const custom = root.querySelector('#custom-color');
    if (custom) {
      custom.addEventListener('change', () => {
        const color = custom.value;
        if (app.tool === 'paint' && !app.model.selection.size) {
          app.brush = { ...app.brush, color };
          app.bus.emit('options');
        } else {
          const sel = app.model.selectedParts();
          const mat = sel.length ? sel[sel.length - 1].material : app.brush.material;
          app.applyMaterialToSelection(mat, color);
          app.bus.emit('options');
        }
      });
    }

    // Atomic Lab: add / remove protons, neutrons, electrons
    root.querySelectorAll('[data-ad]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const atomId = app.selectedAtomId();
        if (!atomId) return;
        const key = btn.dataset.ad;
        const dd = parseInt(btn.dataset.dd, 10) || 1;
        app.adjustAtom(atomId, { [key]: dd });
      });
    });
    const zJump = root.querySelector('#atom-z');
    if (zJump) {
      zJump.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.action('atom-goto'); } });
    }

    // add palette
    root.querySelectorAll('[data-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.add;
        const found = PRIMITIVES.find((p) => p.key === key);
        if (!found) return;
        // use the current brush material/colour for new shapes (except emissive/glass presets stay as designed)
        app.addShape = { ...found, params: { ...found.params }, material: app.brush.material, color: app.brush.color };
        app.bus.emit('options');
      });
    });

    // boolean buttons
    root.querySelectorAll('[data-bool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const op = btn.dataset.bool;
        if (op === 'clear') { app.model.clearSelection(); return; }
        app.applyBoolean(op);
      });
    });

    // sliders (live, no rebuild)
    const exp = root.querySelector('#explode-range');
    if (exp) exp.addEventListener('input', () => {
      const v = parseFloat(exp.value);
      const active = document.activeElement === exp;
      app.setExplode(v, true);
      if (active) { /* keep slider alive */ }
      const lab = document.getElementById('explode-val');
      if (lab) lab.textContent = `${Math.round(v * 100)}%`;
    });
    const secR = root.querySelector('#section-range');
    if (secR) secR.addEventListener('input', () => {
      const v = parseFloat(secR.value);
      app.setSection({ offset: v }, true);
      const lab = document.getElementById('section-val');
      if (lab) lab.textContent = `${round(v, 2)}`;
    });
    const exH = root.querySelector('#extrude-height');
    if (exH) exH.addEventListener('input', () => {
      const v = parseFloat(exH.value);
      app.opts.extrudeHeight = v;
      const lab = document.getElementById('extrude-val');
      if (lab) lab.textContent = `${Math.round(v * 100)}cm`;
    });
  }

  action(act, btn) {
    const app = this.app;
    switch (act) {
      case 'clone': app.cloneSelection(); break;
      case 'delete': app.deleteSelection(); break;
      case 'focus': app.focusSelection(); break;
      case 'group': app.groupSelection(); break;
      case 'ungroup': app.ungroupSelection(); break;
      case 'deselect': app.model.clearSelection(); break;
      case 'goto-boolean': app.setTool('boolean'); break;
      case 'tool-select': app.setTool('select'); break;
      case 'hide': {
        const sel = app.model.selectedParts();
        if (sel.length === 1) app.model.update(sel[0].id, { visible: sel[0].visible === false }, { commit: true });
        break;
      }
      case 'drop': {
        const sel = app.model.selectedParts();
        if (sel.length === 1) {
          const p = sel[0];
          const b = app.model.worldBoxOf(p.id);
          if (b) {
            // account for explode? explode is 0 when using inspector normally; use local bbox for safety
            const rec = app.model.rec(p.id);
            const bb = rec.geo.boundingBox;
            const s = p.scale || [1, 1, 1];
            const bottom = bb.min.y * s[1];
            app.model.update(p.id, { pos: [p.pos[0], p.pos[1] - (b.min.y), p.pos[2]] }, { commit: true });
            void bottom;
          }
        }
        break;
      }
      case 'reset-rot': {
        const sel = app.model.selectedParts();
        if (sel.length === 1) app.model.update(sel[0].id, { rot: [0, 0, 0] }, { commit: true });
        break;
      }
      case 'xray': app.toggleXray(); break;
      case 'section': app.toggleSection(); break;
      case 'explode': app.toggleExplode(); break;
      case 'sec-flip': app.setSection({ flip: !app.vp.section.flip }); break;
      case 'snap': app.setOpt('snap', !app.opts.snap); break;
      case 'fit': app.vp.setView('iso'); break;
      case 'add-center': {
        const key = app.addShape.shape;
        app.addPrimitive(key);
        app.setTool('move');
        break;
      }
      case 'paint-selection': {
        const sel = app.model.selectedParts();
        if (!sel.length) break;
        for (const p of sel) { p.material = app.brush.material; p.color = app.brush.color; app.model._syncNode(p); }
        app.model.commit();
        app.bus.emit('selection');
        app.toast(`Painted ${sel.length} part${sel.length === 1 ? '' : 's'}`, 'ok');
        break;
      }
      case 'delete-selection': app.deleteSelection(); break;
      case 'measure-clear': app.clearMeasure(); break;
      case 'draw-finish': app.finishDraw(); break;
      case 'draw-undo': app.undoDrawPoint(); break;
      case 'draw-cancel': app.cancelDraw(); break;
      case 'sketch-finish': app.finishSketch(); break;
      case 'sketch-undo': app.undoSketchPoint(); break;
      case 'sketch-top': app.setView('top'); break;
      case 'atom-stabilise': { const id = app.selectedAtomId(); if (id) app.stabiliseAtom(id); break; }
      case 'atom-neutral': { const id = app.selectedAtomId(); if (id) app.setAtomCounts(id, { e: app.atomCounts(id).z }); break; }
      case 'atom-goto': {
        const id = app.selectedAtomId();
        const inp = this.root.querySelector('#atom-z');
        if (!id || !inp) break;
        const z = Math.max(0, Math.min(MAX_Z, Math.round(parseFloat(inp.value))));
        if (!Number.isFinite(z)) break;
        const base = defaultAtomCounts(z);
        app.setAtomCounts(id, { z, n: base.n, e: z });
        break;
      }
      default: break;
    }
  }
}
