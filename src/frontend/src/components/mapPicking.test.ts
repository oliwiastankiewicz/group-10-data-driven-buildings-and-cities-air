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

it('favors an outlined route for a near tie without taking hits from a distinct route', () => {
  const routes = [
    { id: 'near', points: [{ x: 0, y: 0 }, { x: 100, y: 0 }] },
    {
      id: 'highlighted',
      points: [{ x: 0, y: 0.5 }, { x: 50, y: 0.5 }, { x: 100, y: 8 }],
      highlighted: true
    }
  ];

  expect(pickMapFeature({ x: 25, y: 0 }, [], routes)).toEqual({
    kind: 'route',
    id: 'highlighted'
  });
  expect(pickMapFeature({ x: 95, y: 0 }, [], routes)).toEqual({
    kind: 'route',
    id: 'near'
  });
});
