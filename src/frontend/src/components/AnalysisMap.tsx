import { useRef, useState } from 'react';
import { CityMap, CityMapHandle } from './CityMap';
import { LayerName, useAppState } from '../state/AppContext';
import { ScenarioMods } from '../data/cityData';

export function AnalysisMap({ mods = {} }: { mods?: ScenarioMods }) {
  const ref = useRef<CityMapHandle>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<'3d' | '2d'>('3d');
  const { layers, toggleLayer } = useAppState();
  const items: [LayerName, string][] = [
    ['thermal', 'Temperature field'],
    ['nodes', 'Cooling nodes'],
    ['routes', 'Cooling routes'],
    ['barriers', 'Heat barriers']
  ];
  return (
    <div className="stage__canvas">
      <CityMap
        ref={ref}
        selectedNodeId={selected}
        onPickNode={(pick) => setSelected(pick?.id ?? null)}
        mods={mods}
      />
      <div className="mapcard layers">
        <div className="mapcard__head">
          <span className="kicker">Display</span>
        </div>
        <div className="layers__body">
          {items.map(([key, label]) => (
            <div className="layer" key={key}>
              <span>{label}</span>
              <button
                className="switch"
                role="switch"
                aria-label={label}
                aria-checked={layers[key]}
                onClick={() => toggleLayer(key)}
              />
            </div>
          ))}
        </div>
      </div>
      <div className="mapcard maptools">
        <div className="rig">
          <button
            aria-label="Zoom in"
            onClick={() => ref.current?.zoomBy(0.85)}
          >
            +
          </button>
          <button
            aria-label="Zoom out"
            onClick={() => ref.current?.zoomBy(1.18)}
          >
            −
          </button>
          <button
            aria-label="Reset camera"
            onClick={() => ref.current?.reset()}
          >
            ↺
          </button>
        </div>
        <div className="seg">
          {(['3d', '2d'] as const).map((m) => (
            <button
              key={m}
              aria-pressed={mode === m}
              onClick={() => {
                setMode(m);
                ref.current?.setMode(m);
              }}
            >
              {m.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
