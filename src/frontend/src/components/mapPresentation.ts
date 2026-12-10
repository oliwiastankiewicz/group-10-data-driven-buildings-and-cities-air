import { tempColor } from '../data/cityData';

// Both renderers, legends and the timeline share these presentation values.
export const HIGH_CONTRAST_COLORS = { route: '#005a9c', barrier: '#a12900', ink: '#000000', canvas: '#ffffff' };
export const COLORBLIND_COLORS = { route: '#0072b2', barrier: '#d55e00', ink: '#000000', canvas: '#ffffff' };
export const STANDARD_COLORS = { route: '#378b75', barrier: '#c65b4b', ink: '#193f3b', canvas: '#f4f1e9' };
export const presentationColors = (highContrast: boolean, colorblind: boolean) => highContrast ? HIGH_CONTRAST_COLORS : colorblind ? COLORBLIND_COLORS : STANDARD_COLORS;

// Blue → neutral → orange avoids the default red/green temperature transition.
export function temperatureColor(value: number, colorblind: boolean): string {
  if (!colorblind) return tempColor(value);
  const t = Math.max(24, Math.min(40, value));
  const low = t <= 32 ? [0,114,178] : [247,247,247];
  const high = t <= 32 ? [247,247,247] : [213,94,0];
  const fraction = (t <= 32 ? t - 24 : t - 32) / 8;
  return `rgb(${low.map((v,i) => Math.round(v + (high[i] - v) * fraction)).join(',')})`;
}
export const temperatureRamp = (colorblind: boolean) => `linear-gradient(90deg, ${(colorblind ? [24,32,40] : [24,27,30,33,36,39,40]).map(t=>`${temperatureColor(t,colorblind)} ${(t - 24) / 16 * 100}%`).join(', ')})`;
export const SERIES_COLORS = ['#0072b2','#d55e00','#6f3c8d'];
