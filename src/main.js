import './styles/app.css';
import './styles/swiss-nordic.css';
import './styles/mobile-home-density.css';
import './styles/butcem-design-system.css';
import './app/modal-accessibility.js';
import './app/keyboard-viewport.js';

// Load the application runtime dynamically so a module/bootstrap failure is
// caught and shown instead of leaving the branded splash screen indefinitely.
import('./app/legacy-runtime.js').catch((error) => {
  console.error('Denge başlangıç hatası:', error);
  if (typeof window.__dengeShowBootRecovery === 'function') {
    window.__dengeShowBootRecovery('runtime-error');
  }
});
