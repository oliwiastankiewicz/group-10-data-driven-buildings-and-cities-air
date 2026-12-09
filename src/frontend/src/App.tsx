import { Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { OverviewPage } from './pages/OverviewPage';
import { ThermalPage } from './pages/ThermalPage';
import { ConnectivityPage } from './pages/ConnectivityPage';
import { PlanningPage } from './pages/PlanningPage';
import { SettingsPage } from './pages/SettingsPage';
import { AppProvider } from './state/AppContext';

export default function App() {
  return (
    <AppProvider>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<OverviewPage />} />
          <Route path="/thermal" element={<ThermalPage />} />
          <Route path="/connectivity" element={<ConnectivityPage />} />
          <Route path="/planning" element={<PlanningPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </AppProvider>
  );
}
