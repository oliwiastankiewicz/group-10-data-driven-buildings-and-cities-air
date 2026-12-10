import { useAnalysis } from '../state/useAnalysis';
import { fetchConnectivity, fetchInterventions, fetchThermal } from '../api/analysis';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CityMap, CityMapHandle } from './CityMap';
import { downloadFigure } from './exportFigure';
import { ModePanel } from './ModePanel';
import { Timeline } from './Timeline';
import { ChatPanel } from './ChatPanel';
import { scenarios } from '../data/cityData';
import { LayerState, useAppState } from '../state/AppContext';

export type AnalysisMode = 'thermal' | 'connectivity' | 'interventions';
const MODES: [AnalysisMode, string, string][] = [
  ['thermal', 'Thermal', '/thermal'],
  ['connectivity', 'Connectivity', '/connectivity'],
  ['interventions', 'Interventions', '/planning']
];
const LAYERS = [
  ['thermal', 'Temperature field'],
  ['buildings', 'Buildings'],
  ['routes', 'Cooling routes'],
  ['nodes', 'Cooling nodes'],
  ['barriers', 'Heat barriers']
] as const;
function defaultLayers(mode: AnalysisMode): LayerState {
  return {
    thermal: mode !== 'connectivity',
    buildings: true,
    routes: mode !== 'thermal',
    nodes: true,
    barriers: mode !== 'thermal'
  };
}

export function Workspace() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const mode: AnalysisMode =
    pathname === '/connectivity'
      ? 'connectivity'
      : pathname === '/planning'
        ? 'interventions'
        : 'thermal';
  const [utility, setUtility] = useState<'layers' | 'settings' | 'info' | null>(
    () => (pathname === '/settings' ? 'settings' : null)
  );
  const [panelOpen, setPanelOpen] = useState(true);
  const [panelTab, setPanelTab] = useState<'analysis' | 'chat'>('analysis');
  const [selectedRoute, setSelectedRoute] = useState('r1');
  const [openRoutes, setOpenRoutes] = useState(true);
  const [supports3D, setSupports3D] = useState(true);
  const [dimension, setDimension] = useState<'2d' | '3d'>('2d');
  const mapRef = useRef<CityMapHandle>(null);
  const utilitiesRef = useRef<HTMLDivElement>(null);
  const utilityButton = useRef<HTMLButtonElement | null>(null);
  const [pickedKind, setPickedKind] = useState<'node' | 'route' | null>(null);
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const layerPath = useRef<string | null>(null);
  const {
    scenario,
    setScenario,
    hour,
    layers,
    setLayers,
    toggleLayer,
    activeInterventions,
    comparison,
    setComparison,
    activeMods,
    unit,
    setUnit,
    threshold,
    setThreshold,
    temperature,
    resetState
  } = useAppState();
  const query = { scenario, hour, threshold, activeInterventions, comparison };
  const thermal = useAnalysis(query, mode === 'thermal', fetchThermal, 'Thermal');
  const connectivity = useAnalysis(query, mode === 'connectivity', fetchConnectivity, 'Connectivity');
  const planning = useAnalysis(query, mode === 'interventions', fetchInterventions, 'Interventions');
  const remote = mode === 'thermal' ? thermal : mode === 'connectivity' ? connectivity : planning;
  const remoteLabel = MODES.find((entry) => entry[0] === mode)![1];
  const analysisUnavailable = !remote.data;
  useEffect(() => {
    if (layerPath.current === pathname) return;
    layerPath.current = pathname;
    const next = defaultLayers(mode);
    // Keep the inspected corridor visible when Thermal would normally hide it.
    if (mode === 'thermal' && pickedKind === 'route') {
      next.routes = layers.routes;
      next.barriers = layers.barriers;
    }
    setLayers(next);
    setUtility(pathname === '/settings' ? 'settings' : null);
    document.title = `Open City · ${MODES.find((m) => m[0] === mode)![1]}`;
  }, [layers, mode, pathname, pickedKind, setLayers]);
  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      if (!utilitiesRef.current?.contains(event.target as Node))
        setUtility(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && utility) {
        setUtility(null);
        utilityButton.current?.focus();
      }
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [utility]);
  const toggleUtility = (
    value: 'layers' | 'settings' | 'info',
    button: HTMLButtonElement
  ) => {
    utilityButton.current = button;
    setUtility(utility === value ? null : value);
  };
  const reset = () => {
    resetState();
    setLayers(defaultLayers(mode));
    setSelectedNode(null);
    setPickedKind(null);
    setSelectedRoute('r1');
    setOpenRoutes(true);
    setDimension('2d');
    mapRef.current?.setMode('2d');
    mapRef.current?.reset();
  };
  const selectionKind = pickedKind ?? (mode === 'connectivity' ? 'route' : null);

  return (
    <main className="map-workspace" data-panel-open={panelOpen}>
      <header className="workspace-toolbar">
        <h1 className="workspace-brand">
          Open City <span>Torino</span>
        </h1>
        <div
          role="tablist"
          aria-label="Map view"
          className="mode-tabs"
          onKeyDown={(e) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key))
              return;
            e.preventDefault();
            const index = MODES.findIndex((m) => m[0] === mode);
            const next =
              e.key === 'Home'
                ? 0
                : e.key === 'End'
                  ? 2
                  : (index + (e.key === 'ArrowRight' ? 1 : 2)) % 3;
            setPanelTab('analysis');
            navigate({ pathname: MODES[next][2], search });
            e.currentTarget
              .querySelectorAll<HTMLButtonElement>('[role="tab"]')[next].focus();
          }}
        >
          {MODES.map(([id, label, path]) => (
            <button
              key={id}
              role="tab"
              id={`tab-${id}`}
              aria-selected={mode === id}
              aria-controls="analysis-panel"
              tabIndex={mode === id ? 0 : -1}
              onClick={() => { setPanelTab('analysis'); navigate({ pathname: path, search }); }}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="scenario-control">
          <span className="visually-hidden">Scenario</span>
          <select
            aria-label="Scenario"
            value={scenario}
            onChange={(e) => setScenario(e.target.value)}
          >
            {scenarios.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        {activeInterventions.length > 0 && (
          <div
            className="comparison-control"
            role="group"
            aria-label="Intervention comparison"
          >
            {(['before', 'after'] as const).map((value) => (
              <button
                key={value}
                aria-pressed={comparison === value}
                onClick={() => setComparison(value)}
              >
                {value === 'before' ? 'Before' : 'After'}
              </button>
            ))}
          </div>
        )}
        <div className="dimension-control" aria-label="Map dimensions">
          {(['2d', '3d'] as const).map((value) => (
            <button
              key={value}
              aria-pressed={dimension === value}
              disabled={value === '3d' && !supports3D}
              title={
                value === '3d' && !supports3D ? '3D requires WebGL' : undefined
              }
              onClick={() => {
                setDimension(value);
                mapRef.current?.setMode(value);
              }}
            >
              {value.toUpperCase()}
            </button>
          ))}
        </div>
        <div className="toolbar-actions" ref={utilitiesRef}>
          {(['layers', 'settings', 'info'] as const).map((value) => (
            <button
              key={value}
              aria-label={value[0].toUpperCase() + value.slice(1)}
              title={value[0].toUpperCase() + value.slice(1)}
              aria-expanded={utility === value}
              aria-controls="workspace-utility"
              onClick={(e) => toggleUtility(value, e.currentTarget)}
            >
              <svg
                className="utility-icon"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                {value === 'layers' ? (
                  <path d="m3 8 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5M3 18l9 5 9-5" />
                ) : value === 'settings' ? (
                  <>
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2" />
                  </>
                ) : (
                  <>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 10v7m0-11v1" />
                  </>
                )}
              </svg>
              <span>{value[0].toUpperCase() + value.slice(1)}</span>
            </button>
          ))}
          {utility && (
            <section
              id="workspace-utility"
              className="utility-popover"
              role="dialog"
              aria-label={utility[0].toUpperCase() + utility.slice(1)}
            >
              <div className="utility-heading">
                <h2>{utility[0].toUpperCase() + utility.slice(1)}</h2>
                <button
                  aria-label="Close menu"
                  onClick={() => {
                    setUtility(null);
                    utilityButton.current?.focus();
                  }}
                >
                  ×
                </button>
              </div>
              {utility === 'layers' &&
                LAYERS.map(([key, label]) => (
                  <label className="check-label" key={key}>
                    <input
                      type="checkbox"
                      checked={layers[key]}
                      onChange={() => toggleLayer(key)}
                    />
                    {label}
                  </label>
                ))}
              {utility === 'settings' && (
                <>
                  <label className="field-label" htmlFor="units">
                    Temperature units
                  </label>
                  <select
                    id="units"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as 'C' | 'F')}
                  >
                    <option value="C">Celsius (°C)</option>
                    <option value="F">Fahrenheit (°F)</option>
                  </select>
                  <label className="field-label" htmlFor="settings-threshold">
                    Comfort threshold{' '}
                    <span>
                      {temperature(threshold)} °{unit}
                    </span>
                  </label>
                  <input
                    id="settings-threshold"
                    type="range"
                    min="26"
                    max="36"
                    step="0.5"
                    value={threshold}
                    aria-valuetext={`${temperature(threshold)} °${unit}`}
                    onChange={(e) => setThreshold(Number(e.target.value))}
                  />
                  <button className="reset-settings" onClick={reset}>
                    Reset all settings
                  </button>
                </>
              )}
              {utility === 'info' && (
                <>
                  <p>
                    Temperatures, cooling spaces, routes, intervention effects
                    and costs are deterministic sample data for Torino. No live
                    sensor feed or calibrated thermal-comfort model is
                    connected.
                  </p>
                  <p>
                    Usability compares local temperature with your comfort
                    threshold. Connected hours measure fractional chain
                    availability from 07:00 to 22:00.
                  </p>
                  <p>
                    Selected interventions apply across views. Before shows the
                    baseline; After shows their projected effects. Preferences
                    last for this browser session.
                  </p>
                </>
              )}
            </section>
          )}
        </div>
        <button
          className="export-control"
          aria-label="Export"
          disabled={analysisUnavailable}
          title="Export figure"
          onClick={() =>
            downloadFigure({
              mode,
              thermal: mode === 'thermal' ? thermal.data : undefined,
              connectivity: mode === 'connectivity' ? connectivity.data : undefined,
              planning: mode === 'interventions' ? planning.data : undefined,
              scenario,
              hour,
              threshold,
              unit,
              activeInterventions,
              comparison,
              showOpenRoutes: openRoutes,
              showBarriers: layers.barriers
            })
          }
        >
          <svg
            className="utility-icon"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" />
          </svg>
          <span>Export</span>
        </button>
        <button
          className="panel-toggle"
          aria-label={panelOpen ? 'Hide panel' : 'Show panel'}
          aria-expanded={panelOpen}
          aria-controls="workspace-panel"
          onClick={() => setPanelOpen(!panelOpen)}
        >
          <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
            <rect
              x="2"
              y="3"
              width="16"
              height="14"
              rx="1"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <path d="M12 3v14" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
      </header>
      <div className="workspace-map" style={{ visibility: analysisUnavailable ? 'hidden' : 'visible' }} aria-busy={remote.loading}>
        <CityMap
          analysis={remote.data?.state}
          ref={mapRef}
          selectedNodeId={selectionKind === 'node' ? selectedNode : null}
          selectedRouteId={selectionKind === 'route' ? selectedRoute : null}
          onPickRoute={(id) => {
            setSelectedRoute(id);
            setPickedKind('route');
            setPanelOpen(true);
          }}
          onPickNode={(pick) => {
            if (pick) {
              setSelectedNode(pick.id);
              setPickedKind('node');
              setPanelOpen(true);
            }
          }}
          initialMode="2d"
          on3DAvailable={setSupports3D}
          mods={remote.data?.mods ?? activeMods}
          showOpenRoutes={openRoutes}
        />
      </div>
      {analysisUnavailable && <div className="analysis-fetch-state" role={remote.error ? 'alert' : 'status'}>
        <p>{remote.error ?? `Loading ${remoteLabel} analysis…`}</p>
        {remote.error && <button onClick={remote.retry}>Retry {remoteLabel} analysis</button>}
      </div>}
      <aside
        id="workspace-panel"
        className="workspace-panel"
        hidden={!panelOpen}
      >
        <div role="tablist" aria-label="Panel content" className="mode-tabs mb-5"
          onKeyDown={(event) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const next = event.key === 'Home' ? 'analysis' : event.key === 'End' ? 'chat' : panelTab === 'analysis' ? 'chat' : 'analysis';
            setPanelTab(next);
            document.getElementById(`panel-tab-${next}`)?.focus();
          }}>
          {(['analysis', 'chat'] as const).map((tab) => <button key={tab} role="tab" id={`panel-tab-${tab}`}
            aria-selected={panelTab === tab} aria-controls={tab === 'analysis' ? 'analysis-panel' : 'chat-panel'}
            tabIndex={panelTab === tab ? 0 : -1} onClick={() => setPanelTab(tab)}>{tab === 'analysis' ? 'Analysis' : 'Chat'}</button>)}
        </div>
        <div id="analysis-panel" role="tabpanel" aria-labelledby={`tab-${mode} panel-tab-analysis`} hidden={panelTab !== 'analysis' || analysisUnavailable}>
        <div className="panel-heading">
          <h2>{MODES.find((m) => m[0] === mode)![1]}</h2>
        </div>
        <ModePanel
          thermal={mode === 'thermal' ? thermal.data : undefined}
          connectivity={mode === 'connectivity' ? connectivity.data : undefined}
          planning={mode === 'interventions' ? planning.data : undefined}
          key={mode}
          mode={mode}
          selectedNode={selectedNode}
          selectNode={(id) => {
            setSelectedNode(id);
            setPickedKind(id ? 'node' : null);
          }}
          selectedRoute={selectedRoute}
          selectRoute={(id) => {
            setSelectedRoute(id);
            setPickedKind('route');
          }}
          selectionKind={selectionKind}
          openRoutes={openRoutes}
          setOpenRoutes={setOpenRoutes}
        />
        </div>
        <div id="chat-panel" role="tabpanel" aria-labelledby="panel-tab-chat" hidden={panelTab !== 'chat'}><ChatPanel /></div>
      </aside>
      <div className="map-legend" aria-label="Map legend">
        {layers.thermal ? (
          <>
            <span className="temperature-ramp" />
            <span>
              {temperature(24)}–{temperature(40)} °{unit}
            </span>
          </>
        ) : (
          <>
            <span className="legend-route" />
            Open route
            <span className="legend-route blocked" />
            Heat barrier
          </>
        )}
      </div>
      <div className="workspace-maptools">
        <button
          aria-label="Zoom in"
          onClick={() => mapRef.current?.zoomBy(0.85)}
        >
          +
        </button>
        <button
          aria-label="Zoom out"
          onClick={() => mapRef.current?.zoomBy(1.18)}
        >
          −
        </button>
        <button
          aria-label="Reset camera"
          onClick={() => {
            mapRef.current?.reset();
            mapRef.current?.setMode(dimension);
          }}
        >
          ↺
        </button>
      </div>
      <div className="workspace-timeline">
        <Timeline caption="Torino time" airProfile={remote.data?.air_profile ?? null} />
      </div>
    </main>
  );
}
