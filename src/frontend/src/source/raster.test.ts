import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { decodeRaster, cellAt, cellCenter, validateNetwork } from './raster';

it('decodes the supplied real UTCI grid and round-trips projected pixel centers', async () => {
  const b = readFileSync(
    resolve(process.cwd(), '../../data/outputs/UTCI/UTCI_20260708_1500.tif')
  );
  const g = await decodeRaster(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
  );
  expect([g.width, g.height, g.epsg, g.dx, g.dy]).toEqual([
    403, 448, 32632, 5, -5
  ]);
  expect(cellCenter(g, 0, 0)).toEqual([395877.5, 4992187.5]);
  expect(cellAt(g, 395877.5, 4992187.5)).toEqual({ col: 0, row: 0 });
  expect(cellAt(g, 395874, 4992190)).toBeNull();
  expect(cellAt(g, 397890, 4992190)).toBeNull();
  expect(g.values).toHaveLength(180544);
  expect(g.values[40400]).toBe(38.605079650878906);
  expect(Number.isNaN(g.values[0])).toBe(true);
  expect(g.min).toBe(36.21336364746094);
  expect(g.max).toBe(46.55027770996094);
});
it('rejects future networks with wrong CRS, invalid positions or invented analysis values', () => {
  const g = {
    width: 2,
    height: 2,
    epsg: 32632,
    x: 100,
    y: 200,
    dx: 5,
    dy: -5,
    values: new Float32Array(4),
    min: 0,
    max: 1
  };
  const base = {
    version: 1,
    datasetId: 'fixture',
    epsg: 32632,
    source: 'reference',
    routes: [
      {
        id: 'a',
        name: 'A',
        points: [
          [102, 198],
          [107, 193]
        ],
        status: 'unknown',
        peakUtci: null,
        lengthM: 7
      }
    ],
    destinations: []
  };
  expect(validateNetwork(base, g, 'fixture').routes[0].status).toBe('unknown');
  expect(() => validateNetwork({ ...base, epsg: 4326 }, g, 'fixture')).toThrow(
    /coordinate/
  );
  expect(() =>
    validateNetwork({ ...base, datasetId: 'other' }, g, 'fixture')
  ).toThrow(/dataset/);
  expect(() =>
    validateNetwork(
      {
        ...base,
        routes: [
          {
            ...base.routes[0],
            points: [
              [0, 0],
              [1, 1]
            ]
          }
        ]
      },
      g,
      'fixture'
    )
  ).toThrow(/coverage/);
});
