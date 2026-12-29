import { App } from './app.js';
import { initHud, helpModal } from './ui/hud.js';
import { Inspector } from './ui/inspector.js';
import { WorldPanel } from './ui/world-panel.js';
import { Outliner } from './ui/outliner.js';
import { AIPanel } from './ui/ai-panel.js';

function boot() {
  const stage = document.getElementById('stage');
  let app;
  try {
    app = new App(stage);
  } catch (err) {
    console.error(err);
    const bootEl = document.getElementById('boot');
    if (bootEl) {
      bootEl.innerHTML = `<div style="max-width:520px;text-align:center;padding:24px;line-height:1.6">
        <div style="font-size:32px">⚠️</div>
        <h2 style="color:#7df9ff;letter-spacing:.08em">WEBGL COULD NOT START</h2>
        <p style="color:#9fc2d4;font-size:14px">HOLOFORGE needs WebGL 2. Please open this page in Microsoft Edge, Google Chrome or Firefox with hardware acceleration enabled.</p>
        <p style="color:#ff8a95;font-size:12px;font-family:monospace">${String(err && err.message || err)}</p>
      </div>`;
    }
    return;
  }
  window.__app = app;

  initHud(app);
  new Inspector(app);
  new WorldPanel(app);
  new Outliner(app);
  app.ai = new AIPanel(app);
  app.updateStatusInfo();

  // PWA: installable app when served over http(s), plus the top-bar Install button
  initInstall(app);

  // main loop
  let frames = 0;
  const loop = () => {
    requestAnimationFrame(loop);
    try {
      app.vp.controls.update();
      app.tick();
      app.vp.renderer.render(app.vp.scene, app.vp.camera);
    } catch (e) {
      if (frames++ < 3) console.error('frame error', e);
    }
  };
  loop();

  // hide boot screen
  const bootEl = document.getElementById('boot');
  if (bootEl) {
    requestAnimationFrame(() => {
      bootEl.classList.add('gone');
      setTimeout(() => bootEl.remove(), 650);
    });
  }

  // one-time welcome
  let seen = false;
  try { seen = !!localStorage.getItem('holoforge-welcome-v1'); } catch (_) {}
  if (!seen) {
    setTimeout(() => {
      helpModal(app, { welcome: true });
      try { localStorage.setItem('holoforge-welcome-v1', '1'); } catch (_) {}
    }, 650);
  }
}

function initInstall(app) {
  const installBtn = document.getElementById('btn-install');
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      // if a new version ships, activate it cleanly on next load
      reg.addEventListener?.('updatefound', () => {});
    }).catch((err) => console.warn('SW registration skipped:', err?.message || err));
  }
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    installBtn?.classList.remove('hidden');
  });
  installBtn?.addEventListener('click', async () => {
    if (deferred) {
      deferred.prompt();
      const choice = await deferred.userChoice.catch(() => null);
      deferred = null;
      installBtn.classList.add('hidden');
      if (choice?.outcome === 'accepted') app.toast('HOLOFORGE installed — launch it from your apps ✦', 'ok');
    } else {
      app.toast('Install: browser menu → “Install HOLOFORGE” / “Install this site as an app” (needs http(s) hosting, e.g. GitHub Pages)', '');
    }
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installBtn?.classList.add('hidden');
    app.toast('HOLOFORGE installed as an app ✦', 'ok');
  });
  // show the install chip when running standalone-capable origin even before the event fires
  if (/^https?:$/.test(location.protocol) && !window.matchMedia?.('(display-mode: standalone)')?.matches) {
    installBtn?.classList.remove('hidden');
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
