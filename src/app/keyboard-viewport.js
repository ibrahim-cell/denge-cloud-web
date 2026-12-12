// Keep modal and transaction-editor sheets inside the actually visible viewport when
// Android's soft keyboard opens. visualViewport is supported by modern Android WebView.
(function installKeyboardViewport(){
  if (typeof window === 'undefined' || !document.documentElement) return;
  const root = document.documentElement;
  let frame = 0;
  const sync = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const vv = window.visualViewport;
      const height = Math.max(240, Math.round(vv && vv.height ? vv.height : window.innerHeight));
      const top = Math.max(0, Math.round(vv && Number.isFinite(vv.offsetTop) ? vv.offsetTop : 0));
      root.style.setProperty('--app-visual-viewport-height', height + 'px');
      root.style.setProperty('--app-visual-viewport-top', top + 'px');
      const active = document.activeElement;
      const editing = !!(active && (active.matches('input,textarea,select,[contenteditable="true"]')));
      const keyboardOpen = editing && (window.innerHeight - height > 100 || (vv && vv.height < window.innerHeight - 100));
      root.classList.toggle('keyboard-visible', !!keyboardOpen);
      if (keyboardOpen && active && typeof active.scrollIntoView === 'function') {
        const modal = active.closest('.quick-add-sheet,.form-editor-sheet,.settings-modal-card,.goal-modal-card');
        if (modal) {
          const r = active.getBoundingClientRect();
          const visibleBottom = height + top - 18;
          if (r.bottom > visibleBottom || r.top < top + 12) {
            active.scrollIntoView({block:'nearest', inline:'nearest', behavior:'auto'});
          }
        }
      }
    });
  };
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', sync, {passive:true});
    window.visualViewport.addEventListener('scroll', sync, {passive:true});
  }
  window.addEventListener('resize', sync, {passive:true});
  document.addEventListener('focusin', sync, true);
  document.addEventListener('focusout', () => setTimeout(sync, 100), true);
  sync();
})();
