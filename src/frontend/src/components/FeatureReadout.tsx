import type { DerivedState } from '../data/cityData';
import type { MapFeature } from './mapPicking';
import { useAppState } from '../state/AppContext';

// One readout for hover, keyboard selection and map taps.
export function FeatureReadout({ feature, state }: { feature: MapFeature; state: DerivedState }) {
  const { temperature, unit } = useAppState();
  if (feature.kind === 'node') {
    const node = state.nodes.find(n => n.id === feature.id);
    return node && <div className="selection-readout"><strong>{node.name}</strong><span>{temperature(node.temp)} °{unit} · {node.usable ? 'Usable' : 'Above threshold'}</span></div>;
  }
  const route = state.routes.find(r => r.id === feature.id);
  return route && <div className="selection-readout"><strong>{route.name}</strong><span>{route.length.toLocaleString()} m · {temperature(route.temp)} °{unit}</span><span>{route.passable ? 'Open' : 'Heat barrier'}</span></div>;
}
