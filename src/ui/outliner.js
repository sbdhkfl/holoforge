const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class Outliner {
  constructor(app) {
    this.app = app;
    this.root = document.getElementById('outliner');
    for (const evt of ['selection', 'model', 'project']) app.bus.on(evt, () => this.render());
    app.bus.on('history', () => this.render());
    this.render();
  }

  render() {
    const app = this.app;
    const model = app.model;
    if (!model.parts.length) {
      this.root.innerHTML = `<div class="ol-empty">Your scene is empty.<br>Open <b>World</b> to add an element atom or a real-world model, or draw a sketch.</div>`;
      return;
    }
    const html = [];
    const groups = model.groups();
    const loose = model.parts.filter((p) => !p.group);
    const activeTool = app.tool === 'boolean';

    for (const [gname, parts] of groups) {
      const hidden = model.hiddenGroups.has(gname);
      const allSel = parts.every((p) => model.selection.has(p.id));
      html.push(`
        <div class="ol-group" data-group="${esc(gname)}">
          <div class="ol-group-head ${allSel && parts.length > 1 ? 'sel' : ''}" data-gselect="${esc(gname)}">
            <span class="em">⛶</span><span class="nm">${esc(gname)}</span><span class="cnt">${parts.length}</span>
            <button class="eye ${hidden ? 'off' : ''}" data-ghide="${esc(gname)}" title="${hidden ? 'Show group' : 'Hide group'}">${hidden ? '◌' : '◉'}</button>
            <button class="del" data-gdel="${esc(gname)}" title="Delete whole group">✕</button>
          </div>
          ${parts.map((p) => this.row(p, activeTool)).join('')}
        </div>`);
    }
    if (loose.length) {
      if (groups.size) html.push(`<div class="lib-sub" style="padding-left:4px">Loose parts</div>`);
      html.push(loose.map((p) => this.row(p, activeTool, true)).join(''));
    }
    this.root.innerHTML = html.join('');
    this.bind();
  }

  row(p, activeTool, root = false) {
    const sel = this.app.model.selection.has(p.id);
    return `<div class="ol-row ${root ? 'root' : ''} ${sel ? 'sel' : ''}" data-pid="${p.id}">
      <span class="dot" style="background:${p.color}"></span>
      <span class="nm">${esc(p.name)}</span>
      <button class="eye ${p.visible === false ? 'off' : ''}" data-hide="${p.id}" title="Show / hide">${p.visible === false ? '◌' : '◉'}</button>
      <button class="del" data-del="${p.id}" title="Delete part">✕</button>
    </div>`;
  }

  bind() {
    const app = this.app;
    const model = app.model;
    this.root.querySelectorAll('[data-pid]').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        const id = row.dataset.pid;
        if (e.shiftKey || e.ctrlKey || e.metaKey || app.tool === 'boolean') model.toggleSelection(id);
        else model.setSelection([id]);
      });
      row.addEventListener('dblclick', () => { app.model.setSelection([row.dataset.pid]); app.focusSelection(); });
    });
    this.root.querySelectorAll('[data-hide]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      const p = model.get(b.dataset.hide);
      if (p) model.update(p.id, { visible: p.visible === false }, { commit: true });
    }));
    this.root.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      app.deletePart(b.dataset.del);
    }));
    this.root.querySelectorAll('[data-gselect]').forEach((h) => h.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      const g = h.dataset.gselect;
      const ids = model.parts.filter((p) => p.group === g).map((p) => p.id);
      const allSel = ids.every((id) => model.selection.has(id));
      if (allSel) model.clearSelection(); else model.setSelection(ids);
    }));
    this.root.querySelectorAll('[data-ghide]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      const g = b.dataset.ghide;
      model.setGroupHidden(g, !model.hiddenGroups.has(g));
    }));
    this.root.querySelectorAll('[data-gdel]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      const g = b.dataset.gdel;
      const ids = model.parts.filter((p) => p.group === g).map((p) => p.id);
      model.remove(ids, { commit: true });
      app.toast(`Deleted group “${g}” (${ids.length} parts) — Ctrl+Z to undo`, '');
    }));
  }
}
