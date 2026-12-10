import { describe, expect, it } from 'vitest';
import {
  derive,
  connectedHours,
  dayProfile,
  tempColor,
  buildCity
} from './data/cityData';

describe('cityData model', () => {
  it('derives scenario metrics deterministically', () => {
    const heatwave = derive('heatwave', 15, 32.0);
    const typical = derive('typical', 15, 32.0);

    expect(heatwave.air).toBeCloseTo(36.4, 1);
    expect(typical.air).toBeCloseTo(32.0, 1);
    expect(heatwave.nodes).toHaveLength(12);
    expect(heatwave.routes).toHaveLength(5);
    expect(typical.usableShare).toBeGreaterThan(heatwave.usableShare);
  });

  it('computes connected hours, day profile, temp colors, and city blocks', () => {
    expect(connectedHours('typical', 32.0)).toBeGreaterThan(
      connectedHours('heatwave', 32.0)
    );
    expect(connectedHours('typical', 36)).toBeLessThanOrEqual(15);
    expect(dayProfile('heatwave', 32.0)).toHaveLength(25);
    expect(tempColor(22)).toBe('rgb(54,126,155)');
    expect(tempColor(40)).toBe('rgb(198,91,75)');
    expect(buildCity().length).toBeGreaterThan(20);
  });
});
