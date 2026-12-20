import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Tier 1 Google Maps Platform Auth & Quota Listeners
(window as unknown as Record<string, unknown>).gm_authFailure = () => {
  window.dispatchEvent(
    new CustomEvent('gmp-auth-error', {
      detail: { code: 'AUTH_FAILURE' },
    })
  );
};

const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  origConsoleError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  } else if (msg.includes('RefererNotAllowedMapError')) {
    window.dispatchEvent(
      new CustomEvent('gmp-auth-error', {
        detail: { code: 'REFERER_NOT_ALLOWED' },
      })
    );
  } else if (
    msg.includes('ApiNotActivatedMapError') ||
    msg.includes('InvalidKeyMapError') ||
    msg.includes('REQUEST_DENIED')
  ) {
    window.dispatchEvent(
      new CustomEvent('gmp-auth-error', {
        detail: { code: 'API_NOT_ACTIVATED' },
      })
    );
  }
};

createRoot(document.getElementById('root')!).render(<App />);
