import { expect, it } from 'vitest';
import { pickMapFeature } from './mapPicking';
it('uses a touch-sized radius, prioritizes nodes, and ignores misses and hidden candidates', () => {
  const nodes = [{ id: 'node', point: { x: 50, y: 50 } }];
  const routes = [
    {
      id: 'route',
      points: [
        { x: 0, y: 50 },
        { x: 100, y: 50 }
      ]
    }
  ];
  expect(pickMapFeature({ x: 58, y: 54 }, nodes, routes)).toEqual({
    kind: 'node',
    id: 'node'
  });
  expect(pickMapFeature({ x: 80, y: 59 }, nodes, routes)).toEqual({
    kind: 'route',
    id: 'route'
  });
  expect(pickMapFeature({ x: 80, y: 75 }, nodes, routes)).toBeNull();
  expect(pickMapFeature({ x: 80, y: 50 }, [], [])).toBeNull();
  expect(
    pickMapFeature(
      { x: 50, y: 50 },
      [],
      [
        {
          id: 'zero',
          points: [
            { x: 50, y: 50 },
            { x: 50, y: 50 }
          ]
        }
      ]
    )
  ).toEqual({ kind: 'route', id: 'zero' });
});
