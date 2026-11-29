import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { FirebaseAuthProvider } from './contexts/FirebaseAuthContext.tsx';
import { FriendsProvider } from './contexts/FriendsContext.tsx';
import { isFileOrElectronRuntime } from './shared/runtimeEnv.ts';
import './index.css';

if (!isFileOrElectronRuntime() && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  import('virtual:pwa-register')
    .then(({ registerSW }) => {
      registerSW({ immediate: true });
    })
    .catch(() => {
      // Ignore SW registration failures in unsupported contexts
    });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <FirebaseAuthProvider>
      <FriendsProvider>
        <App />
      </FriendsProvider>
    </FirebaseAuthProvider>
  </ErrorBoundary>,
);
