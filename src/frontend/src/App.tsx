import { AppProvider } from './state/AppContext';
import { Workspace } from './components/Workspace';

export default function App() {
  return (
    <AppProvider>
      <Workspace />
    </AppProvider>
  );
}
