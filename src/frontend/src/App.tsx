import { lazy, Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import { AppProvider } from './state/AppContext';
import { Workspace } from './components/Workspace';
const SourceViewer = lazy(() =>
  import('./source/SourceViewer').then((m) => ({ default: m.SourceViewer }))
);
export default function App() {
  const { pathname } = useLocation();
  return (
    <AppProvider>
      {pathname === '/' || pathname === '/data' ? (
        <Suspense fallback={<p role="status">Loading source viewer…</p>}>
          <SourceViewer />
        </Suspense>
      ) : (
        <Workspace />
      )}
    </AppProvider>
  );
}
