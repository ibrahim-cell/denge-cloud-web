export function mountAccessibleModal(markup) {
  const template = document.createElement('template');
  template.innerHTML = String(markup || '').trim();
  const modal = template.content.firstElementChild;
  if (!modal) throw new Error('Modal içerik şablonu boş.');
  document.body.appendChild(modal);
  prepareModal(modal);
  return modal;
}

// Only full-screen overlay roots belong to the stack. Nested [role=dialog]
// panels are content, not separate layers; stacking them caused the form and
// its picker to compete with one another in Android WebView.
const MODAL_ROOT_SELECTOR = [
  '.settings-modal',
  '.quick-add-overlay',
  '.form-editor-overlay',
  '.cal-modal',
  '.profile-photo-modal',
  '.photo-crop-modal',
  '.cloud-auth-overlay',
  '.alert-card-wrap',
  '.tx-detail-modal',
  '.export-modal-overlay',
  '.lock-premium-overlay',
  '.pin-lock-overlay',
  '[role="dialog"][aria-modal="true"]'
].join(',');
const FOCUSABLE_SELECTOR = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
const modalStack = [];
const MODAL_LAYER_BASE = 10000;
const MODAL_LAYER_STEP = 40;
const originalInert = new WeakMap();
const inertedElements = new Set();
let titleSequence = 0;
let originalBodyOverflow = null;

function isModalRoot(element) {
  if (!(element instanceof Element) || !element.matches(MODAL_ROOT_SELECTOR)) return false;
  return !element.parentElement?.closest(MODAL_ROOT_SELECTOR);
}

function setInert(element, inert) {
  if (!originalInert.has(element)) {
    originalInert.set(element, element.inert);
    inertedElements.add(element);
  }
  element.inert = inert;
}

function restoreInert() {
  inertedElements.forEach(element => {
    if (element.isConnected && originalInert.has(element)) {
      element.inert = originalInert.get(element);
    }
    originalInert.delete(element);
  });
  inertedElements.clear();
}

function isolatePathToModal(container, modal) {
  const pathChild = Array.from(container.children).find(child =>
    child === modal || child.contains(modal)
  );
  Array.from(container.children).forEach(child => {
    if (child !== pathChild) setInert(child, true);
  });
  if (pathChild && pathChild !== modal) isolatePathToModal(pathChild, modal);
}

function syncBackgroundInteraction() {
  // A hidden/detached modal must never leave the whole app inert or the page
  // scroll-locked. This can happen when a screen rerenders while an optional
  // dialog is closing, especially in installed desktop/PWA windows.
  while (modalStack.length) {
    const candidate = modalStack.at(-1)?.modal;
    if (candidate && isVisible(candidate)) break;
    modalStack.pop();
  }
  const top = modalStack.at(-1)?.modal || null;
  if (top && originalBodyOverflow === null) {
    originalBodyOverflow = document.body.style.overflow;
  }
  restoreInert();
  if (top) {
    document.body.style.overflow = 'hidden';
    isolatePathToModal(document.body, top);
  } else {
    if (originalBodyOverflow !== null) {
      document.body.style.overflow = originalBodyOverflow;
      originalBodyOverflow = null;
    } else if (document.body.style.overflow === 'hidden') {
      document.body.style.removeProperty('overflow');
    }
  }
}

function syncModalLayers() {
  modalStack.forEach((entry, index) => {
    if (!entry.modal.isConnected) return;
    // The overlay root owns the layer. Do not put z-index on its inner dialog.
    entry.modal.style.setProperty('position', 'fixed', 'important');
    entry.modal.style.setProperty('z-index', String(MODAL_LAYER_BASE + index * MODAL_LAYER_STEP), 'important');
    entry.modal.style.setProperty('isolation', 'isolate', 'important');
    entry.modal.style.setProperty('pointer-events', 'auto', 'important');
  });
  syncBackgroundInteraction();
}

function isVisible(element) {
  if (!element || !element.isConnected || element.hidden
    || element.getAttribute('aria-hidden') === 'true'
    || element.getClientRects().length === 0) return false;
  const style = window.getComputedStyle(element);
  return style.display !== 'none' && style.visibility !== 'hidden'
    && style.pointerEvents !== 'none';
}

function prepareModal(modal) {
  if (!isModalRoot(modal) || modal.dataset.dengeA11yReady === '1') return;
  modal.dataset.dengeA11yReady = '1';
  const dialog = modal.matches('[role="dialog"]') ? modal : modal.querySelector('[role="dialog"]');
  const accessibleTarget = dialog || modal;
  if (!accessibleTarget.hasAttribute('role')) accessibleTarget.setAttribute('role', 'dialog');
  accessibleTarget.setAttribute('aria-modal', 'true');
  if (!accessibleTarget.hasAttribute('aria-labelledby') && !accessibleTarget.hasAttribute('aria-label')) {
    const heading = accessibleTarget.querySelector('[data-modal-title],h1,h2,h3');
    if (heading) {
      if (!heading.id) heading.id = 'denge-dialog-title-' + (++titleSequence);
      accessibleTarget.setAttribute('aria-labelledby', heading.id);
    } else {
      accessibleTarget.setAttribute('aria-label', 'Denge iletişim penceresi');
    }
  }
  if (!accessibleTarget.hasAttribute('tabindex')) accessibleTarget.setAttribute('tabindex', '-1');
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  modalStack.push({ modal, dialog: accessibleTarget, previous });
  syncModalLayers();
  requestAnimationFrame(() => {
    if (!isVisible(modal)) return;
    const first = Array.from(accessibleTarget.querySelectorAll(FOCUSABLE_SELECTOR)).find(isVisible);
    (first || accessibleTarget).focus({ preventScroll: true });
  });
}

function inspectNode(node) {
  if (!(node instanceof Element)) return;
  if (isModalRoot(node)) prepareModal(node);
  node.querySelectorAll(MODAL_ROOT_SELECTOR).forEach(candidate => {
    if (isModalRoot(candidate)) prepareModal(candidate);
  });
}

export function releaseAccessibleModal(node) {
  if (!(node instanceof Element)) return;
  const removed = modalStack.filter(entry =>
    entry.modal === node || (typeof node.contains === 'function' && node.contains(entry.modal))
  );
  if (!removed.length) return;
  for (const entry of removed) {
    const index = modalStack.indexOf(entry);
    if (index >= 0) modalStack.splice(index, 1);
  }
  // Restore the background synchronously. Waiting for MutationObserver after
  // an overlay is removed can leave the app inert during immediate navigation.
  syncModalLayers();
  const restore = removed[0].previous;
  if (restore && restore.isConnected && !modalStack.length) {
    requestAnimationFrame(() => restore.focus({ preventScroll: true }));
  } else if (modalStack.length) {
    const top = modalStack.at(-1);
    requestAnimationFrame(() => {
      if (!isVisible(top.modal)) return;
      const first = Array.from(top.dialog.querySelectorAll(FOCUSABLE_SELECTOR)).find(isVisible);
      (first || top.dialog).focus({ preventScroll: true });
    });
  }
}

export function releaseAllAccessibleModals() {
  // Offline entry is a hard transition out of the auth overlay. Clear any
  // stale modal-stack entries as well as the current one so #app cannot stay inert.
  modalStack.splice(0, modalStack.length);
  syncModalLayers();
}

function removeNode(node) {
  releaseAccessibleModal(node);
}

function activeModal() {
  for (let index = modalStack.length - 1; index >= 0; index--) {
    const entry = modalStack[index];
    if (isVisible(entry.modal)) return entry.dialog;
  }
  return null;
}

document.addEventListener('keydown', event => {
  const modal = activeModal();
  if (!modal || event.key !== 'Tab') return;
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
  const observer = new MutationObserver(records => {
    let attributesChanged = false;
    for (const record of records) {
      record.addedNodes.forEach(inspectNode);
      record.removedNodes.forEach(removeNode);
      if (record.type === 'attributes') attributesChanged = true;
    }
    if (attributesChanged) syncModalLayers();
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['hidden', 'style', 'class', 'aria-hidden']
  });
  inspectNode(document.body);
}
