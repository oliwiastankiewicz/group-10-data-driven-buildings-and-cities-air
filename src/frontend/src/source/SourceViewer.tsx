import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  INPUTS,
  LAYERS,
  TIMESTEPS,
  DATASET_ID,
  type SourceLayer
} from './assets';
import {
  aligned,
  cellCenter,
  loadRaster,
  validateNetwork,
  type RasterGrid,
  type Cell
} from './raster';
import {
  CLASS_COLORS,
  COLORBLIND_CLASSES,
  rangeFor,
  sourceRamp
} from './colors';
import { RasterMap } from './RasterMap';
import { SurfaceMap } from './SurfaceMap';
import { useAppState } from '../state/AppContext';

export function SourceViewer() {
  useEffect(() => {
    document.title = 'Open City · Supplied SOLWEIG data';
  }, []);
  const { colorblind, setColorblind, highContrast, setHighContrast } =
    useAppState();
  const [step, setStep] = useState(
    TIMESTEPS.find((t) => t.id.endsWith('15:00'))?.id ?? TIMESTEPS[0]?.id ?? ''
  );
  const [layer, setLayer] = useState<SourceLayer>('UTCI'),
    [surface, setSurface] = useState('DEM');
  const [dimension, setDimension] = useState<'2d' | '3d'>('2d'),
    [webgl, setWebgl] = useState(!location.search.includes('fallback=1'));
  const [loaded, setLoaded] = useState<{
      key: string;
      grid: RasterGrid;
      surface: RasterGrid | null;
    } | null>(null),
    [error, setError] = useState<string | null>(null),
    [retry, setRetry] = useState(0);
  const [selection, setSelection] = useState<Cell | null>(null),
    [hover, setHover] = useState<Cell | null>(null),
    [zoom, setZoom] = useState(1),
    [reset, setReset] = useState(0);
  const [rawNetwork, setRawNetwork] = useState<unknown>(null),
    [importError, setImportError] = useState<string | null>(null),
    [selectedFeature, setSelectedFeature] = useState('');
  const time = TIMESTEPS.find((t) => t.id === step),
    key = `${layer}:${layer === 'UTCI' ? step : ''}:${dimension === '3d' ? surface : ''}`;
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setError(null);
    setHover(null);
    const url = layer === 'UTCI' ? time?.url : INPUTS[layer];
    if (!url) {
      setError('No source raster is supplied for this selection.');
      return () => controller.abort();
    }
    Promise.all([
      loadRaster(url, controller.signal),
      dimension === '3d'
        ? loadRaster(INPUTS[surface], controller.signal)
        : Promise.resolve(null)
    ])
      .then(([grid, elevation]) => {
        if (elevation && !aligned(grid, elevation))
          throw new Error('Surface and display grids are not aligned.');
        if (current) {
          if (dimension === '3d' && grid.values.length > 250000) {
            setDimension('2d');
            return;
          }
          setLoaded({ key, grid, surface: elevation });
        }
      })
      .catch((failure) => {
        if (current && !controller.signal.aborted)
          setError(
            failure instanceof Error
              ? failure.message
              : 'Source raster could not be loaded.'
          );
      });
    return () => {
      current = false;
      controller.abort();
    };
  }, [key, retry, time?.url, dimension, layer, surface]);
  const grid = loaded?.key === key ? loaded.grid : null,
    elevation = loaded?.key === key ? loaded.surface : null;
  const network = useMemo(() => {
    if (!rawNetwork || !grid) return { data: null, error: null };
    try {
      return {
        data: validateNetwork(rawNetwork, grid, DATASET_ID, step),
        error: null
      };
    } catch (e) {
      return {
        data: null,
        error: e instanceof Error ? e.message : 'Invalid network'
      };
    }
  }, [rawNetwork, grid, step, layer]);
  const range = grid ? rangeFor(grid, layer) : ([10, 50] as [number, number]);
  const selectedRoute = network.data?.routes.find(
      (r) => r.id === selectedFeature
    ),
    selectedDestination = network.data?.destinations.find(
      (d) => d.id === selectedFeature
    );
  const inspect = (cell: Cell | null) => {
    if (!cell || !grid) return null;
    const [east, north] = cellCenter(grid, cell.col, cell.row),
      value = grid.values[cell.row * grid.width + cell.col];
    return (
      <>
        <strong>
          {Number.isFinite(value)
            ? `${value.toFixed(3)}${layer === 'UTCI' ? ' °C' : ''}`
            : 'No data'}
        </strong>
        <span>
          Column {cell.col} · Row {cell.row}
        </span>
        <span>
          E {east.toFixed(1)} · N {north.toFixed(1)}
        </span>
        {elevation && (
          <span>
            Surface {surface}:{' '}
            {Number.isFinite(elevation.values[cell.row * grid.width + cell.col])
              ? elevation.values[cell.row * grid.width + cell.col].toFixed(3)
              : 'no data'}{' '}
            raw units
          </span>
        )}
      </>
    );
  };
  const sourceValue = (v: number) =>
    Number.isInteger(v) ? String(v) : v.toFixed(1);
  return (
    <main className="source-viewer">
      <header className="source-header">
        <div>
          <h1>
            Open City <span>Source data</span>
          </h1>
          <p>Supplied SOLWEIG files · EPSG:{grid?.epsg ?? '…'}</p>
        </div>
        <Link to="/thermal">Open sample application</Link>
      </header>
      <div className="source-layout">
        <section
          className="source-stage"
          aria-label="Supplied SOLWEIG data map"
          aria-busy={!grid && !error}
        >
          {grid && (
            <>
              {dimension === '3d' && elevation ? (
                <SurfaceMap
                  grid={grid}
                  elevation={elevation}
                  layer={layer}
                  colorblind={colorblind}
                  highContrast={highContrast}
                  selection={selection}
                  onSelect={setSelection}
                  onHover={setHover}
                  network={network.data}
                  selectedFeature={selectedFeature}
                  onFeature={setSelectedFeature}
                  zoom={zoom}
                  reset={reset}
                  onUnavailable={() => {
                    setWebgl(false);
                    setDimension('2d');
                  }}
                />
              ) : (
                <RasterMap
                  grid={grid}
                  layer={layer}
                  colorblind={colorblind}
                  highContrast={highContrast}
                  selection={selection}
                  onSelect={setSelection}
                  onHover={setHover}
                  network={network.data}
                  selectedFeature={selectedFeature}
                  onFeature={setSelectedFeature}
                  zoom={zoom}
                  reset={reset}
                />
              )}
            </>
          )}
          {!grid && (
            <div className="source-message" role={error ? 'alert' : 'status'}>
              {error ?? 'Loading source raster…'}
              {error && (
                <button onClick={() => setRetry((x) => x + 1)}>
                  Retry source raster
                </button>
              )}
            </div>
          )}
          <div className="source-maptools">
            <button
              aria-label="Zoom in"
              onClick={() => setZoom((z) => Math.min(12, z * 1.3))}
            >
              +
            </button>
            <button
              aria-label="Zoom out"
              onClick={() => setZoom((z) => Math.max(0.25, z / 1.3))}
            >
              −
            </button>
            <button
              onClick={() => {
                setZoom(1);
                setReset((x) => x + 1);
              }}
            >
              Fit data
            </button>
          </div>
          {grid && (
            <div className="source-legend" aria-label="Source legend">
              {layer === 'Landcover' ? (
                (colorblind ? COLORBLIND_CLASSES : CLASS_COLORS).map(
                  (color, i) => (
                    <span key={i}>
                      <i style={{ background: color }} />
                      Class {i}
                    </span>
                  )
                )
              ) : (
                <>
                  <span
                    className="source-ramp"
                    style={{ background: sourceRamp(range, layer, colorblind) }}
                  />
                  <span>
                    {sourceValue(range[0])}–{sourceValue(range[1])}
                    {layer === 'UTCI' ? ' °C' : ''}
                  </span>
                </>
              )}
              <span>Checkerboard / gray surface: no data</span>
            </div>
          )}
          {hover && grid && (
            <div role="tooltip" className="source-hover">
              {inspect(hover)}
            </div>
          )}
        </section>
        <aside className="source-panel">
          <h2>Inspect supplied data</h2>
          <p className="source-notice">
            Source-file preview. UTCI °C follows the model code; timestamp
            timezone and surface vertical units/datum still need producer
            confirmation. These are modeled outputs, not live conditions.
          </p>
          <label>
            Raster layer
            <select
              value={layer}
              onChange={(e) => {
                setLayer(e.target.value as SourceLayer);
                setHover(null);
              }}
            >
              {LAYERS.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            File timestamp
            <select
              value={step}
              onChange={(e) => {
                setStep(e.target.value);
                setHover(null);
              }}
            >
              {TIMESTEPS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <p>
            {layer === 'UTCI'
              ? `${TIMESTEPS.length} supplied hours · timezone unverified`
              : 'Static input raster; timestamp applies to UTCI only.'}
          </p>
          <div
            className="source-dimensions"
            role="group"
            aria-label="Map dimensions"
          >
            <button
              aria-pressed={dimension === '2d'}
              onClick={() => setDimension('2d')}
            >
              2D
            </button>
            <button
              aria-pressed={dimension === '3d'}
              disabled={!webgl || Boolean(grid && grid.values.length > 250000)}
              onClick={() => setDimension('3d')}
            >
              3D source surface
            </button>
          </div>
          {grid && grid.values.length > 250000 && (
            <p>
              Use 2D for this grid; the 3D source view supports up to 250,000
              cells without reducing resolution.
            </p>
          )}
          {!webgl && <p>WebGL unavailable; use the 2D source view.</p>}
          {dimension === '3d' && (
            <>
              <label>
                Elevation source
                <select
                  value={surface}
                  onChange={(e) => setSurface(e.target.value)}
                >
                  {['DEM', 'Building_DSM', 'Trees'].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <p>
                Raw source values at 1:1 display scale, relative to this grid’s
                minimum ({elevation?.min.toFixed(3) ?? '…'}). Surfaces are not
                combined or interpreted as verified building/canopy heights.
              </p>
            </>
          )}
          <label className="source-check">
            <input
              type="checkbox"
              checked={highContrast}
              onChange={(e) => setHighContrast(e.target.checked)}
            />
            High contrast
          </label>
          <label className="source-check">
            <input
              type="checkbox"
              checked={colorblind}
              onChange={(e) => setColorblind(e.target.checked)}
            />
            Colorblind-friendly palette
          </label>
          {grid && (
            <>
              <p>
                {grid.width} × {grid.height} pixels · {grid.dx} m × {-grid.dy} m
                <br />
                Source range {grid.min.toFixed(3)}–{grid.max.toFixed(3)}
                {layer === 'Landcover' ? ' · class meanings unverified' : ''}
              </p>
              <h3>Pinned cell</h3>
              <div className="source-readout" aria-live="polite">
                {inspect(selection) ??
                  'Click/tap the map, use its arrow keys, or enter a cell below.'}
              </div>
              <div className="source-cell-controls">
                <label>
                  Column
                  <input
                    type="number"
                    min="0"
                    max={grid.width - 1}
                    value={selection?.col ?? 0}
                    onChange={(e) => {
                      if (e.target.value !== '')
                        setSelection({
                          col: Math.max(
                            0,
                            Math.min(
                              grid.width - 1,
                              Math.floor(Number(e.target.value))
                            )
                          ),
                          row: selection?.row ?? 0
                        });
                    }}
                  />
                </label>
                <label>
                  Row
                  <input
                    type="number"
                    min="0"
                    max={grid.height - 1}
                    value={selection?.row ?? 0}
                    onChange={(e) => {
                      if (e.target.value !== '')
                        setSelection({
                          row: Math.max(
                            0,
                            Math.min(
                              grid.height - 1,
                              Math.floor(Number(e.target.value))
                            )
                          ),
                          col: selection?.col ?? 0
                        });
                    }}
                  />
                </label>
              </div>
            </>
          )}
          <h3>Network results</h3>
          <p>
            No verified walking network is bundled. Import compatible display
            results when supplied; this viewer does not calculate connectivity
            or routes.
          </p>
          <label>
            Load network display JSON
            <input
              type="file"
              accept=".json,application/json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setImportError(null);
                try {
                  if (file.size > 5_000_000)
                    throw new Error('Network file exceeds 5 MB.');
                  const parsed: unknown = JSON.parse(await file.text());
                  setRawNetwork(parsed);
                  setSelectedFeature('');
                } catch (f) {
                  setRawNetwork(null);
                  setImportError(
                    f instanceof Error ? f.message : 'Cannot read network file.'
                  );
                }
                e.target.value = '';
              }}
            />
          </label>
          {(network.error || importError) && (
            <p role="alert">{network.error ?? importError}</p>
          )}
          {network.data && (
            <>
              <p>Source: {network.data.source}</p>
              <label>
                Network feature
                <select
                  value={selectedFeature}
                  onChange={(e) => setSelectedFeature(e.target.value)}
                >
                  <option value="">Choose a route or destination</option>
                  {[...network.data.routes, ...network.data.destinations].map(
                    (f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    )
                  )}
                </select>
              </label>
              <div className="source-readout">
                {selectedRoute && (
                  <>
                    <strong>{selectedRoute.name}</strong>
                    <span>
                      {selectedRoute.status} · {selectedRoute.lengthM} m
                    </span>
                    <span>
                      Peak UTCI:{' '}
                      {selectedRoute.peakUtci === null
                        ? 'unknown'
                        : `${selectedRoute.peakUtci} °C`}
                    </span>
                  </>
                )}
                {selectedDestination && (
                  <>
                    <strong>{selectedDestination.name}</strong>
                    <span>
                      Reachability:{' '}
                      {selectedDestination.reachable === null
                        ? 'unknown'
                        : selectedDestination.reachable
                          ? 'reachable'
                          : 'not reachable'}
                    </span>
                  </>
                )}
              </div>
              <p>
                Solid: passable · Dashed: blocked · Dotted: unknown · Outline:
                selected. Statuses are supplied annotations.
              </p>
              <button
                onClick={() => {
                  setRawNetwork(null);
                  setSelectedFeature('');
                }}
              >
                Clear network
              </button>
            </>
          )}
        </aside>
      </div>
    </main>
  );
}
