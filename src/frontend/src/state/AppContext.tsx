import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState
} from 'react';
import {
  comparisonMods,
  Comparison,
  ScenarioMods,
  defaultThreshold
} from '../data/cityData';

export type LayerName =
  'thermal' | 'buildings' | 'routes' | 'nodes' | 'barriers';

export type LayerState = Record<LayerName, boolean>;

interface AppContextValue {
  colorblind: boolean;
  setColorblind: (value: boolean) => void;
  highContrast: boolean;
  setHighContrast: (value: boolean) => void;
  scenario: string;
  hour: number;
  threshold: number;
  layers: LayerState;
  setLayers: (layers: LayerState) => void;
  unit: 'C' | 'F';
  setUnit: (unit: 'C' | 'F') => void;
  temperature: (c: number) => string;
  resetState: () => void;
  comparison: Comparison;
  setComparison: (value: Comparison) => void;
  activeMods: ScenarioMods;
  activeInterventions: string[];
  setActiveInterventions: (ids: string[]) => void;
  setScenario: (id: string) => void;
  setHour: (h: number) => void;
  setThreshold: (t: number) => void;
  toggleLayer: (name: LayerName) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function clamp(v: number, a: number, b: number): number {
  return Math.min(b, Math.max(a, v));
}

export function hourLabel(h: number): string {
  let hh = Math.floor(h) % 24;
  let mm = Math.round((h - Math.floor(h)) * 60);

  if (mm === 60) {
    hh = (hh + 1) % 24;
    mm = 0;
  }

  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function readStorage(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [colorblind, setColorblindState] = useState(() => readStorage('oc.colorblind') === 'true');
  const setColorblind = (value: boolean) => {
    setColorblindState(value);
    writeStorage('oc.colorblind', String(value));
  };
  useEffect(() => {
    document.documentElement.dataset.palette = colorblind ? 'colorblind' : 'standard';
  }, [colorblind]);
  const [highContrast, setHighContrastState] = useState(() => readStorage('oc.highContrast') === 'true');
  const setHighContrast = (value: boolean) => {
    setHighContrastState(value);
    writeStorage('oc.highContrast', String(value));
  };
  useEffect(() => {
    document.documentElement.dataset.contrast = highContrast ? 'high' : 'standard';
  }, [highContrast]);
  const [scenario, setScenarioState] = useState<string>(() => {
    return readStorage('oc.scenario') ?? 'heatwave';
  });

  const [hour, setHourState] = useState<number>(() => {
    const stored = readStorage('oc.hour');
    return stored !== null ? parseFloat(stored) : 15;
  });

  const [threshold, setThresholdState] = useState<number>(() => {
    const stored = readStorage('oc.threshold');
    return stored !== null ? parseFloat(stored) : defaultThreshold;
  });

  const [unit, setUnitState] = useState<'C' | 'F'>(() =>
    readStorage('oc.unit') === 'F' ? 'F' : 'C'
  );
  const [activeInterventions, setActiveInterventionsState] = useState<string[]>(
    []
  );
  const [comparison, setComparison] = useState<Comparison>('before');
  const activeMods = comparisonMods(activeInterventions, comparison);
  const setActiveInterventions = (ids: string[]) => {
    setActiveInterventionsState(ids);
    if (!ids.length) setComparison('before');
    else if (!activeInterventions.length) setComparison('after');
  };
  const setUnit = (value: 'C' | 'F') => {
    setUnitState(value);
    writeStorage('oc.unit', value);
  };
  const temperature = (c: number) =>
    (unit === 'F' ? (c * 9) / 5 + 32 : c).toFixed(1);
  const resetState = () => {
    setScenario('heatwave');
    setHour(15);
    setThreshold(defaultThreshold);
    setUnit('C');
    setHighContrast(false);
    setColorblind(false);
    setActiveInterventions([]);
    setLayers({
      thermal: true,
      buildings: true,
      routes: true,
      nodes: true,
      barriers: true
    });
  };

  const [layers, setLayers] = useState<LayerState>({
    thermal: true,
    buildings: true,
    routes: true,
    nodes: true,
    barriers: true
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-scenario', scenario);
  }, [scenario]);

  const setScenario = useCallback((id: string) => {
    setScenarioState(id);
    writeStorage('oc.scenario', id);
  }, []);

  const setHour = useCallback((h: number) => {
    const next = clamp(Math.round(h * 20) / 20, 0, 24);
    setHourState(next);
    writeStorage('oc.hour', String(next));
  }, []);

  const setThreshold = useCallback((t: number) => {
    const next = clamp(Math.round(t * 10) / 10, 26, 36);
    setThresholdState(next);
    writeStorage('oc.threshold', String(next));
  }, []);

  const toggleLayer = useCallback((name: LayerName) => {
    setLayers((prev) => ({
      ...prev,
      [name]: !prev[name]
    }));
  }, []);

  return (
    <AppContext.Provider
      value={{
        colorblind,
        setColorblind,
        highContrast,
        setHighContrast,
        unit,
        setUnit,
        temperature,
        resetState,
        comparison,
        setComparison,
        activeMods,
        activeInterventions,
        setActiveInterventions,
        scenario,
        hour,
        threshold,
        layers,
        setLayers,
        setScenario,
        setHour,
        setThreshold,
        toggleLayer
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppState(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppState must be used inside AppProvider');
  }
  return ctx;
}
