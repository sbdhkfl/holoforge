const root = () => document.getElementById('modal-root');
let closer = null;

export function openModal(html, { onMount, wide = false } = {}) {
  const host = root();
  host.innerHTML = `<div class="modal" role="dialog" aria-modal="true" style="${wide ? 'width:min(980px,100%)' : ''}">${html}</div>`;
  host.classList.remove('hidden');
  const modal = host.firstElementChild;
  const close = () => {
    host.classList.add('hidden');
    host.innerHTML = '';
    closer = null;
  };
  closer = close;
  host.onclick = (e) => { if (e.target === host) close(); };
  modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  if (onMount) onMount(modal, close);
  return close;
}

export function closeModal() {
  if (closer) closer();
}

export function modalOpen() {
  return !root().classList.contains('hidden');
}

// Escape closes any open modal before other handlers see it
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && modalOpen()) {
    e.stopPropagation();
    e.preventDefault();
    closeModal();
  }
}, true);
