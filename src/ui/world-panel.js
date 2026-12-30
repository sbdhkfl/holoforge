import { CATALOG, PRIMITIVES, ELEMENTS, SUBATOMIC, SHELL_NAMES } from '../data/library.js';
import { describeAtom, fmtTemp, fmtDensity, formatHalfLife, shellText, defaultAtomCounts } from '../data/atomic.js';
import { openModal } from './modals.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const COMMON = [1, 2, 3, 6, 7, 8, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 22, 26, 29, 30, 47, 79, 80, 82, 92];

/** grid position [row, col] (rows 1-7 main table, 9 = lanthanides, 10 = actinides) */
export function ptablePos(z) {
  if (z === 1) return [1, 1];
  if (z === 2) return [1, 18];
  if (z <= 10) return [2, [1, 2, 13, 14, 15, 16, 17, 18][z - 3]];
  if (z <= 18) return [3, [1, 2, 13, 14, 15, 16, 17, 18][z - 11]];
  if (z <= 36) return [4, z - 18];
  if (z <= 54) return [5, z - 36];
  if (z <= 56) return [6, z - 54];
  if (z <= 71) return [9, z - 57 + 4];
  if (z <= 86) return [6, z - 72 + 4];
  if (z <= 88) return [7, z - 86];
  if (z <= 103) return [10, z - 89 + 4];
  return [7, z - 104 + 4];
}

export class WorldPanel {
  constructor(app) {
    this.app = app;
    this.tree = document.getElementById('lib-tree');
    this.search = document.getElementById('lib-search');
    this.search.addEventListener('input', () => this.render());
    this.render();
  }

  render() {
    const q = this.search.value.trim().toLowerCase();
    if (q) { this.tree.innerHTML = this.searchResults(q); this.bind(); return; }
    this.tree.innerHTML = `
      ${this.cat('models', '🧩', 'Real-world Models', CATALOG.length, CATALOG.map((c) => `
        <button class="lib-item" data-add-catalog="${c.key}">
          <span class="em">${c.em}</span><span><span class="nm">${esc(c.name)}</span><span class="sub">${esc(c.desc)}</span></span><span class="plus">＋</span>
        </button>`).join(''))}

      ${this.cat('atoms', '⚛', 'Atomic Elements (118)', 'all 118', `
        <button class="lib-item" data-open-ptable style="background:rgba(255,181,71,.12);border-color:rgba(255,181,71,.4)">
          <span class="em">🔬</span><span><span class="nm">Open Periodic Table</span><span class="sub">All 118 elements · protons, neutrons &amp; electron shells</span></span><span class="plus">▸</span>
        </button>
        <div class="lib-sub">Quick add — tap an element</div>
        <div class="elem-chips">
          ${COMMON.map((z) => { const e = ELEMENTS[z - 1]; return `<button class="el-chip" data-add-atom="${z}" title="${esc(e.name)} · Z=${z}" style="border-color:${e.color}66;color:${e.color}">${e.symbol}<small>${z}</small></button>`; }).join('')}
        </div>
        <div class="lib-sub">Subatomic particles</div>
        ${SUBATOMIC.map((s) => `<button class="lib-item" data-add-subatomic="${s.key}"><span class="em">${s.em}</span><span><span class="nm">${esc(s.name)}</span><span class="sub">${esc(s.sub)}</span></span><span class="plus">＋</span></button>`).join('')}
      `)}

      ${this.cat('prims', '◼', 'Shapes & Parts', PRIMITIVES.length, PRIMITIVES.map((p) => `
        <button class="lib-item" data-add-prim="${p.key}">
          <span class="em">${p.em}</span><span><span class="nm">${esc(p.name)}</span><span class="sub">parametric · resizable</span></span><span class="plus">＋</span>
        </button>`).join(''))}
    `;
    // open first category by default
    this.tree.querySelector('[data-cat="models"]')?.classList.add('open');
    this.bind();
  }

  cat(id, em, title, count, body) {
    return `<div class="lib-cat" data-cat="${id}">
      <button class="lib-cat-head"><span class="arrow">▶</span><span>${em} ${title}</span><span class="cnt">${count}</span></button>
      <div class="lib-cat-body">${body}</div>
    </div>`;
  }

  searchResults(q) {
    const items = [];
    for (const c of CATALOG) {
      if ((c.name + ' ' + c.desc + ' ' + c.cat).toLowerCase().includes(q)) {
        items.push(`<button class="lib-item" data-add-catalog="${c.key}"><span class="em">${c.em}</span><span><span class="nm">${esc(c.name)}</span><span class="sub">Model · ${esc(c.desc)}</span></span><span class="plus">＋</span></button>`);
      }
    }
    for (const p of PRIMITIVES) {
      if ((p.name + ' shape ' + p.key).toLowerCase().includes(q)) {
        items.push(`<button class="lib-item" data-add-prim="${p.key}"><span class="em">${p.em}</span><span><span class="nm">${esc(p.name)}</span><span class="sub">Shape · parametric</span></span><span class="plus">＋</span></button>`);
      }
    }
    for (const s of SUBATOMIC) {
      if ((s.name + ' ' + s.sub).toLowerCase().includes(q)) {
        items.push(`<button class="lib-item" data-add-subatomic="${s.key}"><span class="em">${s.em}</span><span><span class="nm">${esc(s.name)}</span><span class="sub">${esc(s.sub)}</span></span><span class="plus">＋</span></button>`);
      }
    }
    for (const e of ELEMENTS) {
      if (e.symbol.toLowerCase() === q || e.name.toLowerCase().includes(q) || String(e.z) === q) {
        items.push(`<button class="lib-item" data-add-atom="${e.z}"><span class="em" style="color:${e.color};font-weight:800">${e.symbol}</span><span><span class="nm">${esc(e.name)}</span><span class="sub">Element · Z=${e.z} · ${esc(e.cat)}</span></span><span class="plus">＋</span></button>`);
      }
    }
    if (!items.length) return `<div class="lib-empty">No match for “${esc(q)}”.<br>Try “car”, “gear”, “gold”, “Fe” or “atom”.</div>`;
    return `<div class="lib-sub">${items.length} result${items.length === 1 ? '' : 's'}</div><div class="lib-out">${items.slice(0, 60).join('')}</div>`;
  }

  bind() {
    const app = this.app;
    this.tree.querySelectorAll('.lib-cat-head').forEach((h) => {
      h.addEventListener('click', () => h.parentElement.classList.toggle('open'));
    });
    this.tree.querySelectorAll('[data-add-catalog]').forEach((b) => b.addEventListener('click', () => app.addCatalog(b.dataset.addCatalog)));
    this.tree.querySelectorAll('[data-add-prim]').forEach((b) => b.addEventListener('click', () => app.addPrimitive(b.dataset.addPrim)));
    this.tree.querySelectorAll('[data-add-atom]').forEach((b) => b.addEventListener('click', () => app.addAtom(+b.dataset.addAtom)));
    this.tree.querySelectorAll('[data-add-subatomic]').forEach((b) => b.addEventListener('click', () => app.addSubatomic(b.dataset.addSubatomic)));
    this.tree.querySelectorAll('[data-open-ptable]').forEach((b) => b.addEventListener('click', () => this.openPeriodicTable()));
  }

  /* ---------------- Periodic table modal ---------------- */

  openPeriodicTable() {
    const app = this.app;
    const tiles = ELEMENTS.map((e) => {
      const [row, col] = ptablePos(e.z);
      return `<button class="pel" data-z="${e.z}" style="grid-row:${row};grid-column:${col};--ec:${e.color}" title="${esc(e.name)} · ${esc(e.cat)}">
        <span class="pz">${e.z}</span><span class="ps">${e.symbol}</span><span class="pn">${esc(e.name)}</span>
      </button>`;
    }).join('');
    const cats = [...new Set(ELEMENTS.map((e) => e.cat))];
    openModal(`
      <div style="display:flex;align-items:flex-start;gap:12px;flex-wrap:wrap">
        <div style="flex:1;min-width:200px">
          <h1>⚛ The <em>Periodic Table</em></h1>
          <p class="lead" style="margin-bottom:8px">Every one of the 118 elements is a real, editable 3D atom: a proton cluster, a neutron cluster and concentric electron shells. Select an atom in the scene to open the <b>Atomic Lab</b> — add or remove protons, neutrons or electrons and watch it transmute, become an isotope or an ion, with live scientific predictions.</p>
        </div>
        <button class="btn" data-close style="min-height:40px">✕ Close</button>
      </div>
      <div class="ptable-wrap"><div class="ptable">${tiles}</div></div>
      <div class="pt-legend">${cats.map((c) => `<span><i style="background:${ELEMENTS.find((e) => e.cat === c).color}"></i>${esc(c)}</span>`).join('')}</div>
      <div id="pt-info" class="pt-info"></div>
      <div class="modal-actions">
        <button class="btn" data-close>Done</button>
      </div>
    `, {
      wide: true,
      onMount: (modal, close) => {
        const info = modal.querySelector('#pt-info');
        let current = 26;
        const showInfo = (z) => {
          current = z;
          const counts = defaultAtomCounts(z);
          const d = describeAtom(counts);
          const el = d.element;
          const e = ELEMENTS[z - 1];
          modal.querySelectorAll('.pel').forEach((t) => t.classList.toggle('sel', +t.dataset.z === z));
          info.innerHTML = `
            <div class="pt-symbol" style="color:${e.color};border-color:${e.color}66;background:${e.color}18">
              <span class="pz">${e.z}</span><b>${e.symbol}</b><span class="pn">${esc(e.name)}</span>
            </div>
            <div class="pt-meta">
              <div class="kv"><span>Nucleus</span><span>${d.z} proton${d.z === 1 ? '' : 's'} · ${d.n} neutron${d.n === 1 ? '' : 's'} · ${esc(d.isotope)} (${esc(d.stability.label)})</span></div>
              <div class="kv"><span>Atomic mass</span><span>${el.mass ?? '—'} u</span></div>
              <div class="kv"><span>Category</span><span>${esc(el.cat)}</span></div>
              <div class="kv"><span>Phase at 0 °C</span><span>${esc(el.phase || '—')}</span></div>
              <div class="kv"><span>Melting point</span><span>${fmtTemp(el.melt)}</span></div>
              <div class="kv"><span>Boiling point</span><span>${fmtTemp(el.boil)}</span></div>
              <div class="kv"><span>Density</span><span>${fmtDensity(el.density)}</span></div>
              <div class="kv"><span>Electronegativity</span><span>${el.en != null ? el.en + ' (Pauling)' : '—'}</span></div>
              <div class="kv"><span>Electron config</span><span>${esc(el.cfg || '—')}</span></div>
              <div class="kv"><span>Shells</span><span>${esc(shellText(d.shells))}</span></div>
              ${d.stability.status !== 'stable' ? `<div class="kv"><span>Decay</span><span>${esc(d.stability.mode)} · t½ ${esc(d.stability.halfLife)}</span></div>` : ''}
              ${d.synthesis ? `
                <div class="kv"><span>How it's made</span><span>${d.synthesis.kindIcon} ${esc(d.synthesis.kindLabel)} · difficulty ${d.synthesis.difficulty}/5</span></div>
                <div class="kv"><span>Synthesis route</span><span>${esc(d.synthesis.route)}</span></div>
                ${d.synthesis.reaction ? `<div class="kv"><span>Reaction</span><span>${esc(d.synthesis.reaction)}</span></div>` : ''}
                <div class="kv"><span>Feed · facility · scale</span><span>${esc(d.synthesis.feed)} · ${esc(d.synthesis.facility)} · ${esc(d.synthesis.qty)}</span></div>` : ''}
              <div class="kv"><span>Parts in 3D model</span><span>${2 - (d.n === 0 ? 1 : 0) + d.shells.length * 2} editable parts</span></div>
              ${el.summary ? `<div class="kv-note" style="margin-top:4px">${esc(el.summary)}</div>` : ''}
            </div>
            <div class="pt-actions">
              <button class="btn primary" id="pt-add">＋ Add ${esc(e.name)} atom to scene</button>
              <button class="btn" id="pt-close">Close</button>
            </div>`;
          info.querySelector('#pt-add').addEventListener('click', () => {
            app.addAtom(current);
            info.querySelector('#pt-add').textContent = `✓ Added — add another ${e.symbol} atom`;
          });
          info.querySelector('#pt-close').addEventListener('click', close);
        };
        modal.querySelectorAll('.pel').forEach((t) => t.addEventListener('click', () => showInfo(+t.dataset.z)));
        showInfo(26);
      },
    });
  }
}
