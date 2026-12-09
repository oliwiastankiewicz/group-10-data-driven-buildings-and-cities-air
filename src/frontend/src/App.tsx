import { Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { OverviewPage } from './pages/OverviewPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { AppProvider } from './state/AppContext';

export default function App() {
  return (
    <AppProvider>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<OverviewPage />} />
          <Route
            path="/thermal"
            element={<PlaceholderPage title="Thermal analysis" ticketNumber={2} />}
          />
          <Route
            path="/connectivity"
            element={<PlaceholderPage title="Connectivity" ticketNumber={3} />}
          />
          <Route
            path="/planning"
            element={<PlaceholderPage title="Interventions" ticketNumber={4} />}
          />
          <Route
            path="/settings"
            element={<PlaceholderPage title="Settings & data" ticketNumber={5} />}
          />
        </Route>
      </Routes>
    </AppProvider>
  );
}
