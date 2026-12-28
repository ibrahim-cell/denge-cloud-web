import './styles/app.css';
import './styles/butcem-source.css';
import './styles/butcem-native-port.css';
import './styles/ios-finance-screens.css';
import './app/modal-accessibility.js';
import './app/keyboard-viewport.js';

import('./app/legacy-runtime.js').catch((error) => {
  console.error('Denge başlangıç hatası:', error);
  if (typeof window.__dengeShowBootRecovery === 'function') {
    window.__dengeShowBootRecovery('runtime-error');
  }
});
