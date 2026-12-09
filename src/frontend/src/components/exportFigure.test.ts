import { expect, it } from 'vitest';
import { buildFigure } from './exportFigure';

it('exports the active mode from state even with the Details panel collapsed', () => {
  const common = {
    scenario: 'typical',
    hour: 15,
    threshold: 30,
    unit: 'C' as const,
    activeInterventions: []
  };
  const thermal = buildFigure({ ...common, mode: 'thermal' });
  expect(thermal).toContain('Thermal');
  expect(thermal).toContain('Typical summer');
  expect(thermal).toContain('15:00');
  expect(thermal).toContain('30.0 °C');
  const thermalDoc = new DOMParser().parseFromString(thermal, 'image/svg+xml');
  expect(thermalDoc.querySelector('parsererror')).toBeNull();
  expect(thermalDoc.querySelectorAll('polyline')).toHaveLength(3);
  const network = buildFigure({ ...common, mode: 'connectivity' });
  expect(network).toContain('Connectivity');
  expect(
    new DOMParser()
      .parseFromString(network, 'image/svg+xml')
      .querySelectorAll('polyline')
  ).toHaveLength(5);
  const planning = buildFigure({
    ...common,
    mode: 'interventions',
    activeInterventions: ['shade']
  });
  expect(planning).toContain('Interventions');
  expect(planning).toContain('Shade sails over Piazza Castello');
  expect(
    new DOMParser()
      .parseFromString(planning, 'image/svg+xml')
      .querySelectorAll('polyline')
  ).toHaveLength(2);
});
