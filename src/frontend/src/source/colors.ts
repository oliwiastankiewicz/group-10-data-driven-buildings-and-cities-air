import {
  temperatureColor,
  presentationColors
} from '../components/mapPresentation';
import type { RasterGrid } from './raster';
import type { SourceLayer } from './assets';
export const CLASS_COLORS = [
  '#f1efe6',
  '#526f57',
  '#b7c8a9',
  '#8c8180',
  '#a4a4a4',
  '#507c98',
  '#d0b894',
  '#776a51'
];
export const COLORBLIND_CLASSES = [
  '#f0f0f0',
  '#0072b2',
  '#e69f00',
  '#56b4e9',
  '#d55e00',
  '#cc79a7',
  '#009e73',
  '#000000'
];
export function rangeFor(g: RasterGrid, layer: SourceLayer): [number, number] {
  return layer === 'UTCI'
    ? [
        Math.min(10, Math.floor(g.min / 10) * 10),
        Math.max(50, Math.ceil(g.max / 10) * 10)
      ]
    : [g.min, g.max];
}
export function sourceColor(
  value: number,
  range: [number, number],
  layer: SourceLayer,
  colorblind: boolean
) {
  if (layer === 'Landcover')
    return (
      (colorblind ? COLORBLIND_CLASSES : CLASS_COLORS)[Math.round(value)] ??
      '#777777'
    );
  const t = (value - range[0]) / (range[1] - range[0] || 1);
  return temperatureColor(24 + Math.max(0, Math.min(1, t)) * 16, colorblind);
}
export function sourceRamp(
  range: [number, number],
  layer: SourceLayer,
  colorblind: boolean
) {
  return `linear-gradient(90deg,${(colorblind ? [0, 0.5, 1] : [0, 3 / 16, 6 / 16, 9 / 16, 12 / 16, 15 / 16, 1]).map((t) => `${sourceColor(range[0] + t * (range[1] - range[0]), range, layer, colorblind)} ${t * 100}%`).join(',')})`;
}
export function routeColor(
  status: string,
  highContrast: boolean,
  colorblind: boolean
) {
  const colors = presentationColors(highContrast, colorblind);
  return status === 'passable'
    ? colors.route
    : status === 'blocked'
      ? colors.barrier
      : '#555555';
}
