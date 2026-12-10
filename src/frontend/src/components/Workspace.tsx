import { presentationColors, temperatureRamp } from './mapPresentation';
import { WorkspaceUtilities } from './WorkspaceUtilities';
import { MODES, WorkspaceModeTabs } from './WorkspaceModeTabs';
import { ComparisonControl, DimensionControl } from './WorkspaceViewControls';
import { useAnalysis } from '../state/useAnalysis';
import { fetchConnectivity, fetchInterventions, fetchThermal } from '../api/analysis';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CityMap, CityMapHandle } from './CityMap';
import { downloadFigure } from './exportFigure';
import { ModePanel } from './ModePanel';
import { Timeline } from './Timeline';
import { ChatPanel } from './ChatPanel';
import { scenarios } from '../data/cityData';
import { LayerState, useAppState } from '../state/AppContext';

const GameMode = lazy(() => import('./GameMode').catch(() => ({ default: GameModeUnavailable })));

function GameModeUnavailable({ onExit }: { onExit: () => void }) {
  return (
    <div className="analysis-fetch-state" role="alert">
      <p>Game mode could not load. Reload Open City to try again.</p>
      <button onClick={onExit}>Dismiss</button>
    </div>
  );
}

export type AnalysisMode = 'thermal' | 'connectivity' | 'interventions';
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
  const [gameMode, setGameMode] = useState(false);
  const closeGame = useCallback(() => setGameMode(false), []);
  const gameButtonRef = useRef<HTMLButtonElement>(null);
  const restoreGameFocus = useRef(false);
  const [panelTab, setPanelTab] = useState<'analysis' | 'chat'>('analysis');
  const [selectedRoute, setSelectedRoute] = useState('r1');
  const [openRoutes, setOpenRoutes] = useState(true);
  const [supports3D, setSupports3D] = useState(true);
  const [dimension, setDimension] = useState<'2d' | '3d'>('2d');
  const mapRef = useRef<CityMapHandle>(null);
  const [pickedKind, setPickedKind] = useState<'node' | 'route' | null>(null);
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const layerPath = useRef<string | null>(null);
  const {
    colorblind,
    highContrast,
    scenario,
    setScenario,
    hour,
    layers,
    setLayers,
    activeInterventions,
    comparison,
    setComparison,
    activeMods,
    unit,
    threshold,
    temperature,
    resetState
  } = useAppState();
  const colors = presentationColors(highContrast, colorblind);
  const query = { scenario, hour, threshold, activeInterventions, comparison };
  const thermal = useAnalysis(query, mode === 'thermal', fetchThermal, 'Thermal');
  const connectivity = useAnalysis(query, mode === 'connectivity', fetchConnectivity, 'Connectivity');
  const planning = useAnalysis(query, mode === 'interventions', fetchInterventions, 'Interventions');
  const remote = mode === 'thermal' ? thermal : mode === 'connectivity' ? connectivity : planning;
  const remoteLabel = MODES.find((entry) => entry[0] === mode)![1];
  const analysisUnavailable = !remote.data;
  useLayoutEffect(() => {
    if (!gameMode && restoreGameFocus.current) {
      restoreGameFocus.current = false;
      gameButtonRef.current?.focus({ preventScroll: true });
    }
  }, [gameMode]);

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
          Open City <span>Sample data · Torino</span>
        </h1>
        <Link className="source-link" to="/data">Supplied data</Link>
        <WorkspaceModeTabs mode={mode} onSelect={(path) => { setPanelTab('analysis'); navigate({ pathname: path, search }); }} />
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
        <ComparisonControl enabled={activeInterventions.length > 0} value={comparison} onChange={setComparison} />
        <DimensionControl dimension={dimension} supports3D={supports3D} onChange={(value) => { setDimension(value); mapRef.current?.setMode(value); }} />
        <button
          ref={gameButtonRef}
          className="game-toggle"
          aria-label="Game mode"
          aria-haspopup="dialog"
          aria-pressed={gameMode}
          title="Game mode"
          onClick={() => {
            restoreGameFocus.current = true;
            setUtility(null);
            setGameMode((open) => !open);
          }}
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
            <path d="M7 8h10a5 5 0 0 1 4.6 7l-1.2 3a2 2 0 0 1-3.4.7L14.5 16h-5l-2.5 2.7a2 2 0 0 1-3.4-.7l-1.2-3A5 5 0 0 1 7 8Z" />
            <path d="M8 11v3m-1.5-1.5h3M16 11.5h.01M18 13.5h.01" />
          </svg>
          <span>Game</span>
        </button>
        <WorkspaceUtilities utility={utility} setUtility={setUtility} reset={reset} />
        <button
          className="export-control"
          aria-label="Export"
          disabled={analysisUnavailable}
          title="Export figure"
          onClick={() =>
            downloadFigure({
              colorblind,
              highContrast,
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
            <span className="temperature-ramp" style={colorblind ? {background:temperatureRamp(true)} : undefined} />
            <span>
              {temperature(24)}–{temperature(40)} °{unit}
            </span>
          </>
        ) : (
          <>
            <span className="legend-route" style={{borderColor:colors.route}} />
            Open route
            <span className="legend-route blocked" style={{borderColor:colors.barrier}} />
            Heat barrier
          </>
        )}
        {colorblind && <span className="selection-key">Outline: selected</span>}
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
        <Timeline caption="Torino time" airProfile={remote.data?.air_profile ?? null} paused={gameMode} />
      </div>
      {gameMode && (
        <Suspense fallback={<span className="visually-hidden" role="status">Loading game mode…</span>}>
          <GameMode onExit={closeGame} />
        </Suspense>
      )}
    </main>
  );
}
