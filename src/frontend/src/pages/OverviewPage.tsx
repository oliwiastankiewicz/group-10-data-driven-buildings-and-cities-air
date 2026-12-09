import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CityMap, CityMapHandle, MapPickEvent } from '../components/CityMap';
import { SegmentedStrip } from '../components/SegmentedStrip';
import { Timeline } from '../components/Timeline';
import {
  connectedHours,
  dayProfile,
  derive,
  getScenario,
  kindLabel
} from '../data/cityData';
import { hourLabel, LayerName, useAppState } from '../state/AppContext';

const LAYER_ITEMS: Array<{
  key: LayerName;
  label: string;
  swatchStyle: React.CSSProperties;
}> = [
  {
    key: 'thermal',
    label: 'Temperature field',
    swatchStyle: {
      background: 'linear-gradient(90deg, #E9A46F, #E5D58B, #8DBD91)'
    }
  },
  {
    key: 'buildings',
    label: 'Buildings',
    swatchStyle: { background: '#D9D4C5' }
  },
  {
    key: 'routes',
    label: 'Cooling routes',
    swatchStyle: { background: '#378B75' }
  },
  {
    key: 'nodes',
    label: 'Cooling nodes',
    swatchStyle: { background: '#378B75', borderRadius: '50%' }
  },
  {
    key: 'barriers',
    label: 'Heat barriers',
    swatchStyle: { background: '#C65B4B' }
  }
];

export function OverviewPage() {
  const { scenario, hour, threshold, layers, toggleLayer, showToast, unit, temperature } = useAppState();
  const mapRef = useRef<CityMapHandle | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [mode, setMode] = useState<'3d' | '2d'>('3d');
  const [nodesCollapsed, setNodesCollapsed] = useState(false);
  const [selectedPick, setSelectedPick] = useState<MapPickEvent | null>(null);

  const d = derive(scenario, hour, threshold);
  const hours = connectedHours(scenario, threshold);
  const scn = getScenario(scenario);
  const prof = dayProfile(scenario, threshold);
  const usableHours = prof.slice(0, 24).map((p) => p.chain >= 0.5);

  const above = d.air > threshold;
  const us = Math.round(d.usableShare * 100);
  const sortedNodes = d.nodes.slice().sort((a, b) => a.temp - b.temp).slice(0, 6);

  const selectedNode = selectedPick
    ? d.nodes.find((n) => n.id === selectedPick.id) ?? null
    : null;

  const popoverStyle: React.CSSProperties | undefined = (() => {
    if (!selectedPick || selectedPick.x == null || selectedPick.y == null) {
      return selectedNode
        ? { left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }
        : undefined;
    }
    const stageWidth = stageRef.current?.getBoundingClientRect().width ?? 800;
    const stageHeight = stageRef.current?.getBoundingClientRect().height ?? 600;
    const left = Math.max(10, Math.min(selectedPick.x + 16, stageWidth - 248));
    const top = Math.min(Math.max(selectedPick.y - 60, 12), stageHeight - 190);
    return { left: `${left}px`, top: `${top}px` };
  })();

  const handleModeChange = (nextMode: '3d' | '2d') => {
    setMode(nextMode);
    mapRef.current?.setMode(nextMode);
  };

  return (
    <main className="workspace" id="main">
      <div className="stage">
        <div className="stage__canvas" ref={stageRef}>
          <CityMap
            ref={mapRef}
            selectedNodeId={selectedPick?.id ?? null}
            onPickNode={setSelectedPick}
          />

          <div className="mapcard layers">
            <div className="mapcard__head">
              <span className="kicker">Layers</span>
              <span className="mono" style={{ fontSize: '8.5px', color: 'var(--ink-3)' }}>
                5
              </span>
            </div>
            <div className="layers__body">
              {LAYER_ITEMS.map((item) => (
                <div className="layer" key={item.key}>
                  <i className="layer__swatch" style={item.swatchStyle} />
                  <span>{item.label}</span>
                  <button
                    type="button"
                    className="switch"
                    role="switch"
                    aria-checked={layers[item.key]}
                    aria-label={item.label}
                    onClick={() => toggleLayer(item.key)}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="maptools">
            <div className="rig">
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => mapRef.current?.zoomBy(0.85)}
              >
                <svg width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
                  <path d="M5.5 0v11M0 5.5h11" stroke="currentColor" strokeWidth="1.3" />
                </svg>
              </button>
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => mapRef.current?.zoomBy(1.18)}
              >
                <svg width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
                  <path d="M0 5.5h11" stroke="currentColor" strokeWidth="1.3" />
                </svg>
              </button>
              <button
                type="button"
                aria-label="Reset camera"
                onClick={() => {
                  mapRef.current?.reset();
                  showToast('Camera reset · north-up oblique view');
                }}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <path
                    d="M6 1.2a4.8 4.8 0 1 1-4.6 3.4"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    fill="none"
                  />
                  <path
                    d="M1 1v3.4h3.4"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    fill="none"
                  />
                </svg>
              </button>
            </div>

            <div className="seg" style={{ flexDirection: 'column', padding: '2px' }}>
              <button
                type="button"
                aria-pressed={mode === '3d'}
                style={{ padding: '4px 8px' }}
                onClick={() => handleModeChange('3d')}
              >
                3D
              </button>
              <button
                type="button"
                aria-pressed={mode === '2d'}
                style={{ padding: '4px 8px' }}
                onClick={() => handleModeChange('2d')}
              >
                2D
              </button>
            </div>
          </div>

          <div className="mapcard legend">
            <div className="legend__title">
              <span className="kicker">Surface temperature</span>
              <span className="mono" style={{ fontSize: '8.5px', color: 'var(--ink-3)' }}>
                °C
              </span>
            </div>
            <div
              className="legend__ramp"
              role="img"
              aria-label="Temperature scale from 24 to 40 degrees celsius"
            />
            <div className="legend__ticks">
              <span>24</span>
              <span>28</span>
              <span>32</span>
              <span>36</span>
              <span>40</span>
            </div>
            <div className="legend__row legend__key">
              <span>
                <i className="dot" />
                Node
              </span>
              <span>
                <i className="dot dot--warn" />
                Barrier
              </span>
              <span>
                <i
                  style={{
                    width: '14px',
                    height: '3px',
                    background: 'var(--color-secondary)',
                    display: 'inline-block'
                  }}
                />
                Route
              </span>
            </div>
          </div>

          <div
            className="popover"
            data-open={String(Boolean(selectedNode))}
            style={popoverStyle}
          >
            <div className="popover__head">
              <div>
                <span className="kicker">
                  {selectedNode ? kindLabel(selectedNode.kind) : 'Cooling node'}
                </span>
                <b>{selectedNode ? selectedNode.name : 'Piazza Castello'}</b>
              </div>
              <button
                type="button"
                aria-label="Close"
                style={{
                  border: 0,
                  background: 'none',
                  padding: 0,
                  color: 'var(--ink-3)',
                  lineHeight: 0
                }}
                onClick={() => setSelectedPick(null)}
              >
                <svg width="9" height="9" viewBox="0 0 9 9" aria-hidden="true">
                  <path d="M0 0l9 9M9 0L0 9" stroke="currentColor" strokeWidth="1.2" />
                </svg>
              </button>
            </div>
            <div className="popover__body">
              <div className="popover__row">
                <span>Node temperature</span>
                <span className="mono">
                  {selectedNode ? `${temperature(selectedNode.temp)} °${unit}` : '—'}
                </span>
              </div>
              <div className="popover__row">
                <span>Status</span>
                <span
                  className="mono"
                  style={{
                    color: selectedNode?.usable
                      ? 'var(--color-secondary)'
                      : 'var(--color-warning)'
                  }}
                >
                  {selectedNode
                    ? selectedNode.usable
                      ? 'Thermally usable'
                      : 'Above threshold'
                    : '—'}
                </span>
              </div>
              <div className="popover__row">
                <span>Neighbourhood</span>
                <span className="mono">{selectedNode?.area ?? '—'}</span>
              </div>
              <Link
                className="btn btn--sm btn--block"
                to="/connectivity"
                style={{ marginTop: '4px' }}
              >
                Trace routes from here →
              </Link>
            </div>
          </div>
        </div>

        <Timeline caption="Local time · CET" showPlay />
      </div>

      <aside className="panel">
        <div className="panel__head">
          <div>
            <div className="kicker">Live snapshot</div>
            <h2>Thermal snapshot</h2>
          </div>
          <span className="chip">
            {hourLabel(hour)} · {scn.date.toUpperCase()}
          </span>
        </div>

        <section className="psec">
          <div className="psec__head">
            <span className="kicker">Air temperature</span>
            <span className={`chip ${above ? 'chip--warn' : 'chip--good'}`}>
              {above ? 'Above threshold' : 'Within threshold'}
            </span>
          </div>
          <div className="snapshot">
            <div>
              <div className="tempbig">
                <span data-testid="overview-air">{temperature(d.air)}</span>
                <span className="deg">°{unit}</span>
              </div>
              <div className="metric__hint" style={{ marginTop: '5px' }}>
                Open air · 2 m above ground
              </div>
            </div>
            <div style={{ textAlign: 'right', display: 'grid', gap: '2px' }}>
              <span className="kicker" style={{ fontSize: '8px' }}>
                Threshold
              </span>
              <span
                className="mono"
                style={{ fontSize: '13px', color: 'var(--color-primary)' }}
              >
                {temperature(threshold)} °{unit}
              </span>
            </div>
          </div>
        </section>

        <section className="psec">
          <div className="psec__head">
            <span className="kicker">Day of {scn.date}</span>
            <span className="mono" style={{ fontSize: '8.5px', color: 'var(--ink-3)' }}>
              07—22 h
            </span>
          </div>
          <SegmentedStrip usableHours={usableHours} />
          <div className="strip__axis">
            <span>00</span>
            <span>06</span>
            <span>12</span>
            <span>18</span>
            <span>24</span>
          </div>
          <div className="metric__hint" style={{ marginTop: '6px' }}>
            Connected outdoor hours · Home → Piazza → Valentino
          </div>
        </section>

        <section className="psec">
          <div className="psec__head">
            <span className="kicker">Key indicators</span>
          </div>
          <div className="statlist">
            <div className="stat">
              <span className="stat__label">Thermally usable public realm</span>
              <span className="stat__val">
                <span>{us}</span>
                <small>%</small>
              </span>
              <div className="stat__bar">
                <i style={{ width: `${us}%` }} data-tone={us < 50 ? 'warn' : ''} />
              </div>
            </div>

            <div className="stat">
              <span className="stat__label">Connected outdoor hours</span>
              <span className="stat__val">
                <span>{hours.toFixed(1)}</span>
                <small>h/day</small>
              </span>
              <div className="stat__bar">
                <i style={{ width: `${Math.min(100, (hours / 15) * 100)}%` }} />
              </div>
            </div>

            <div className="stat">
              <span className="stat__label">Accessible cooling nodes</span>
              <span className="stat__val">
                <span>{d.accessibleNodes}</span>
                <small>/ 12</small>
              </span>
              <div className="stat__bar">
                <i style={{ width: `${(d.accessibleNodes / 12) * 100}%` }} />
              </div>
            </div>

            <div className="stat">
              <span className="stat__label">Critical heat barriers</span>
              <span className="stat__val">
                <span>{d.barriers}</span>
                <small>/ 5 routes</small>
              </span>
              <div className="stat__bar">
                <i style={{ width: `${(d.barriers / 5) * 100}%` }} data-tone="critical" />
              </div>
            </div>
          </div>
        </section>

        <section className="psec" data-expand data-collapsed={String(nodesCollapsed)}>
          <div
            className="psec__head"
            onClick={() => setNodesCollapsed((c) => !c)}
          >
            <span className="kicker">Cooling nodes</span>
            <button
              type="button"
              data-action
              aria-label="Collapse section"
              onClick={(e) => {
                e.stopPropagation();
                setNodesCollapsed((c) => !c);
              }}
            >
              <svg
                className="psec__chev"
                width="10"
                height="6"
                viewBox="0 0 10 6"
                aria-hidden="true"
              >
                <path
                  d="M0 0l5 6 5-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.3"
                />
              </svg>
            </button>
          </div>
          <div className="psec__body">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Node</th>
                  <th>Type</th>
                  <th style={{ textAlign: 'right' }}>°{unit}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {sortedNodes.map((n) => (
                  <tr
                    key={n.id}
                    data-selectable="true"
                    aria-selected={selectedPick?.id === n.id ? 'true' : undefined}
                    onClick={() => setSelectedPick({ id: n.id })}
                  >
                    <td className="name">{n.name}</td>
                    <td style={{ fontSize: '10px' }}>
                      {kindLabel(n.kind).replace('Public ', '')}
                    </td>
                    <td className="num">{temperature(n.temp)}</td>
                    <td style={{ width: '12px' }}>
                      <i className={`dot ${n.usable ? '' : 'dot--warn'}`} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Link
              className="btn btn--sm btn--block"
              to="/connectivity"
              style={{ marginTop: '9px' }}
            >
              Open connectivity analysis →
            </Link>
          </div>
        </section>

        <section className="psec" style={{ marginTop: 'auto' }}>
          <div className="statement">
            <span className="kicker">Working hypothesis</span>
            <b>A cool place is not enough.</b>
            <p
              style={{
                fontSize: '11px',
                lineHeight: 1.5,
                color: 'rgba(244,241,233,.72)',
                marginTop: '2px'
              }}
            >
              A park can be cool and still be unreachable within a chosen heat-exposure
              limit.
            </p>
          </div>
          <p className="note" style={{ marginTop: '9px' }}>
            Simulated scenario for prototype demonstration. Geometry simplified; values
            are illustrative, not measured.
          </p>
        </section>
      </aside>
    </main>
  );
}
