import { expect, it } from 'vitest';
import { HIGH_CONTRAST_COLORS } from './mapPresentation';

const luminance = (hex: string) => {
  const channels = hex.slice(1).match(/../g)!.map(x => parseInt(x, 16) / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4);
  return channels.reduce((sum, x, i) => sum + x * [.2126, .7152, .0722][i], 0);
};
it('keeps high-contrast markers above 3:1 against their opaque white halo', () => {
  const background = luminance(HIGH_CONTRAST_COLORS.canvas);
  for (const color of [HIGH_CONTRAST_COLORS.route, HIGH_CONTRAST_COLORS.barrier, HIGH_CONTRAST_COLORS.ink]) {
    expect((background + .05) / (luminance(color) + .05)).toBeGreaterThanOrEqual(3);
  }
});

it('clamps the accessible temperature ramp and uses the same endpoints as its legend', async () => {
  const { temperatureColor, temperatureRamp } = await import('./mapPresentation');
  expect(temperatureColor(0, true)).toBe('rgb(0,114,178)');
  expect(temperatureColor(32, true)).toBe('rgb(247,247,247)');
  expect(temperatureColor(50, true)).toBe('rgb(213,94,0)');
  expect(temperatureRamp(true)).toContain('rgb(0,114,178)');
  expect(temperatureRamp(true)).toContain('rgb(213,94,0)');
  expect(temperatureRamp(true)).toContain('rgb(247,247,247) 50%');
});
