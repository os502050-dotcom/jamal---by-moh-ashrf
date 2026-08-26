import { createRoot } from 'react-dom/client';
import './index.css';
import { validateClientEnv } from './lib/config/validateClientEnv';
import { ClientEnvErrorScreen } from './components/shared/ClientEnvErrorScreen';

function deferNonCriticalInit() {
  const schedule =
    typeof requestIdleCallback === 'function'
      ? (cb: () => void) => requestIdleCallback(cb, { timeout: 2000 })
      : (cb: () => void) => window.setTimeout(cb, 0);

  schedule(() => {
    void import('./utils/consoleNoiseFilter').then(({ initializeConsoleFilter }) => {
      initializeConsoleFilter();
    });
    void import('./utils/websocketGuard').then(({ installWebSocketGuard }) => {
      installWebSocketGuard();
    });
  });
}

// Safety guard for platform-expected WebSocket connection errors
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  const message = reason ? (reason.message || String(reason)) : '';
  if (
    message.includes('WebSocket') ||
    message.includes('websocket') ||
    message.includes('closed without opened') ||
    message.includes('HMR')
  ) {
    event.preventDefault();
    event.stopPropagation();
  }
});

const rootElement = document.getElementById('root')!;
const envValidation = validateClientEnv();

if (!envValidation.ok && envValidation.message) {
  createRoot(rootElement).render(<ClientEnvErrorScreen message={envValidation.message} />);
} else {
  void import('./App.tsx').then(({ default: App }) => {
    createRoot(rootElement).render(<App />);
    deferNonCriticalInit();
  });
}
