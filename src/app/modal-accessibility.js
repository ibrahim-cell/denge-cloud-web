export function mountAccessibleModal(markup) {
  const template = document.createElement('template');
  template.innerHTML = String(markup || '').trim();
  const modal = template.content.firstElementChild;
  if (!modal) throw new Error('Modal içerik şablonu boş.');
  document.body.appendChild(modal);
  prepareModal(modal);
  return modal;
}

const MODAL_SELECTOR = '.settings-modal, .cal-modal, .profile-photo-modal, .photo-crop-modal, .cloud-auth-overlay, .alert-card-wrap, .tx-detail-modal, .export-modal-overlay, [role="dialog"][aria-modal="true"]';
const FOCUSABLE_SELECTOR = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
const modalStack = [];
const MODAL_LAYER_BASE = 10000;
const MODAL_LAYER_STEP = 20;
let titleSequence = 0;

function syncModalLayers() {
  modalStack.forEach((entry, index) => {
    if (!entry.modal.isConnected) return;
    // Inline !important overrides legacy per-modal z-index rules.
    entry.modal.style.setProperty('z-index', String(MODAL_LAYER_BASE + index * MODAL_LAYER_STEP), 'important');
  });
}

function isVisible(element) {
  return !!element && element.isConnected && !element.hidden
    && element.getAttribute('aria-hidden') !== 'true'
    && element.getClientRects().length > 0;
}

function prepareModal(modal) {
  if (!modal || modal.dataset.dengeA11yReady === '1') return;
  modal.dataset.dengeA11yReady = '1';
  if (!modal.hasAttribute('role')) modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  if (!modal.hasAttribute('aria-labelledby') && !modal.hasAttribute('aria-label')) {
    const heading = modal.querySelector('[data-modal-title],h1,h2,h3');
    if (heading) {
      if (!heading.id) heading.id = 'denge-dialog-title-' + (++titleSequence);
      modal.setAttribute('aria-labelledby', heading.id);
    } else {
      modal.setAttribute('aria-label', 'Denge iletişim penceresi');
    }
  }
  if (!modal.hasAttribute('tabindex')) modal.setAttribute('tabindex', '-1');
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  modalStack.push({ modal, previous });
  syncModalLayers();
  requestAnimationFrame(() => {
    if (!isVisible(modal)) return;
    const first = Array.from(modal.querySelectorAll(FOCUSABLE_SELECTOR)).find(isVisible);
    (first || modal).focus({ preventScroll: true });
  });
}

function inspectNode(node) {
  if (!(node instanceof Element)) return;
  if (node.matches(MODAL_SELECTOR)) prepareModal(node);
  node.querySelectorAll(MODAL_SELECTOR).forEach(prepareModal);
}

function removeNode(node) {
  if (!(node instanceof Element)) return;
  const removed = modalStack.filter((entry) =>
    entry.modal === node || (typeof node.contains === 'function' && node.contains(entry.modal))
  );
  if (!removed.length) return;
  for (const entry of removed) {
    const index = modalStack.indexOf(entry);
    if (index >= 0) modalStack.splice(index, 1);
  }
  syncModalLayers();
  const restore = removed[removed.length - 1].previous;
  if (restore && restore.isConnected) requestAnimationFrame(() => restore.focus({ preventScroll: true }));
}

function activeModal() {
  for (let index = modalStack.length - 1; index >= 0; index--) {
    if (isVisible(modalStack[index].modal)) return modalStack[index].modal;
  }
  return Array.from(document.querySelectorAll(MODAL_SELECTOR)).filter(isVisible).at(-1) || null;
}

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Tab') return;
  const modal = activeModal();
  if (!modal) return;
  const focusables = Array.from(modal.querySelectorAll(FOCUSABLE_SELECTOR)).filter(isVisible);
  if (!focusables.length) {
    event.preventDefault();
    modal.focus({ preventScroll: true });
    return;
  }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (event.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) {
    event.preventDefault();
    first.focus();
  }
});

if (typeof MutationObserver !== 'undefined' && document.body) {
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      record.addedNodes.forEach(inspectNode);
      record.removedNodes.forEach(removeNode);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  inspectNode(document.body);
}
