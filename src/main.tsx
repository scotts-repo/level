import {Component, type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (import.meta.env.PROD) {
  try {
    registerSW({
      immediate: true,
      onRegisterError() {
        // Ignore SW registration failures in restricted webviews/iframes
      },
    });
  } catch {
    // Ignore SW errors
  }
} else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  // Clean up any stale dev-sw.js registered from earlier dev sessions
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => {
      for (const reg of regs) {
        if (reg.active?.scriptURL.includes('dev-sw.js')) {
          void reg.unregister();
        }
      }
    })
    .catch(() => {});
}

interface ErrorBoundaryState {
  error: Error | null;
}

class ErrorBoundary extends Component<{children: ReactNode}, ErrorBoundaryState> {
  state: ErrorBoundaryState = {error: null};

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {error};
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-slate-50 dark:bg-[#07090E] text-slate-900 dark:text-slate-100 text-center gap-3">
          <h1 className="text-base font-semibold">Unable to render Level</h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-sm break-words">
            {this.state.error.message || 'Unexpected runtime error.'}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium"
          >
            Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
