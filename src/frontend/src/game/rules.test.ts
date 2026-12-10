import { describe, expect, it } from 'vitest';
import {
  cellAt,
  decodeMask,
  heatCategory,
  isFreeAt,
  isHeatIsland,
  nearestLandmarkId,
  utciForCell
} from './rules';

const W = 4;
const H = 3;
const code = new Uint8Array([
  0, 1, 2, 127,
  3, 130, 200, 255,
  4, 5, 6, 7
]);

describe('cellAt', () => {
  it('reads the mask row-major', () => {
    expect(cellAt(code, W, H, 2, 0)).toBe(2);
    expect(cellAt(code, W, H, 1, 1)).toBe(130);
    expect(cellAt(code, W, H, 3, 2)).toBe(7);
  });

  it('returns blocked outside the mask', () => {
    expect(cellAt(code, W, H, -1, 0)).toBe(0);
    expect(cellAt(code, W, H, W, 0)).toBe(0);
    expect(cellAt(code, W, H, 0, H)).toBe(0);
  });

  it('truncates fractional coordinates like the renderer', () => {
    expect(cellAt(code, W, H, 0.9, 0.9)).toBe(0);
    expect(cellAt(code, W, H, 1.9, 1.9)).toBe(130);
  });
});

it('uses the heat-island flag rather than the rounded UTCI temperature', () => {
  expect(isHeatIsland(127)).toBe(false);
  expect(isHeatIsland(128)).toBe(true);
  expect(isHeatIsland(255)).toBe(true);
});

describe('utciForCell', () => {
  it('has no temperature for blocked or water cells', () => {
    expect(utciForCell(0)).toBeNull();
    expect(utciForCell(1)).toBeNull();
  });

  it('decodes walkable and heat-island codes', () => {
    expect(utciForCell(2)).toBeCloseTo(35.5, 5);
    expect(utciForCell(127)).toBeCloseTo(46.75, 5);
    expect(utciForCell(130)).toBeCloseTo(35.5, 5);
    expect(utciForCell(200)).toBeCloseTo(41.8, 5);
  });
});

describe('isFreeAt', () => {
  const open = new Uint8Array([2, 2, 2, 2, 2, 2, 2, 2, 2]);

  it('accepts a walkable position with all four corners clear', () => {
    expect(isFreeAt(open, 3, 3, 1.5, 1.5)).toBe(true);
  });

  it('rejects a position whose sampled corners leave the walkable area', () => {
    expect(isFreeAt(open, 3, 3, 0, 1.5)).toBe(false);
    expect(isFreeAt(open, 3, 3, 1.5, 0)).toBe(false);
  });

  it('rejects blocked and water cells', () => {
    const blocked = new Uint8Array([1, 1, 1, 1, 1, 1, 1, 1, 1]);
    expect(isFreeAt(blocked, 3, 3, 1.5, 1.5)).toBe(false);
  });
});

describe('heatCategory', () => {
  it('uses the game thresholds', () => {
    expect(heatCategory(46)).toBe('Extreme heat stress');
    expect(heatCategory(45.9)).toBe('Very strong heat stress');
    expect(heatCategory(38)).toBe('Very strong heat stress');
    expect(heatCategory(37.9)).toBe('Strong heat stress');
    expect(heatCategory(32)).toBe('Strong heat stress');
    expect(heatCategory(31.9)).toBe('Moderate heat stress');
  });
});

describe('decodeMask', () => {
  it('round-trips the base64 mask', () => {
    const bytes = new Uint8Array([0, 1, 2, 130, 255]);
    const encoded = btoa(String.fromCharCode(...bytes));
    expect(Array.from(decodeMask(encoded))).toEqual(Array.from(bytes));
  });
});

describe('nearestLandmarkId', () => {
  const landmarks = [
    { id: 'a', r: 0, c: 0, utci: 40 },
    { id: 'b', r: 10, c: 10, utci: 45 }
  ];

  it('returns the closest landmark centre', () => {
    expect(nearestLandmarkId(landmarks, 1, 1)).toBe('a');
    expect(nearestLandmarkId(landmarks, 9, 9)).toBe('b');
  });
});
