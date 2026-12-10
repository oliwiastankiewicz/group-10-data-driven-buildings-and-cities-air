import type { Landmark } from './types';

const HITBOX_CORNERS = [
  [-0.3, -0.3],
  [0.3, -0.3],
  [-0.3, 0.3],
  [0.3, 0.3]
] as const;

export function cellAt(
  code: Uint8Array,
  width: number,
  height: number,
  x: number,
  y: number
): number {
  if (x < 0 || y < 0 || x >= width || y >= height) return 0;
  return code[(y | 0) * width + (x | 0)];
}

export function utciForCell(code: number): number | null {
  return code >= 2 ? 35.5 + ((code & 127) - 2) * 0.09 : null;
}

export function isHeatIsland(code: number): boolean {
  return code >= 128;
}

export function isFreeAt(
  code: Uint8Array,
  width: number,
  height: number,
  x: number,
  y: number
): boolean {
  return HITBOX_CORNERS.every(([dx, dy]) => cellAt(code, width, height, x + dx, y + dy) >= 2);
}

export function heatCategory(utci: number): string {
  if (utci >= 46) return 'Extreme heat stress';
  if (utci >= 38) return 'Very strong heat stress';
  if (utci >= 32) return 'Strong heat stress';
  return 'Moderate heat stress';
}

export function decodeMask(mask: string): Uint8Array {
  return Uint8Array.from(atob(mask), (character) => character.charCodeAt(0));
}

export function nearestLandmarkId(
  landmarks: Landmark[],
  x: number,
  y: number
): string {
  let closest = '';
  let shortest = Infinity;
  for (const landmark of landmarks) {
    const distance = (landmark.c + 0.5 - x) ** 2 + (landmark.r + 0.5 - y) ** 2;
    if (distance < shortest) {
      closest = landmark.id;
      shortest = distance;
    }
  }
  return closest;
}
