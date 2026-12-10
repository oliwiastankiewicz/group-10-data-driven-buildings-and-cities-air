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

it('exports the active Before or After analysis in every mode', () => {
  const common = {
    scenario: 'heatwave',
    hour: 15,
    threshold: 32,
    unit: 'C' as const,
    activeInterventions: ['shade', 'trees', 'link', 'refuge']
  };
  for (const mode of ['thermal', 'connectivity', 'interventions'] as const) {
    const before = buildFigure({ ...common, mode, comparison: 'before' });
    const after = buildFigure({ ...common, mode, comparison: 'after' });
    expect(before).toContain('Comparison: Before');
    expect(before).toContain('Air 36.4 °C · Usable 27%');
    expect(after).toContain('Comparison: After');
    expect(after).toContain('Air 35.3 °C · Usable 70%');
    const parse = (s: string) =>
      new DOMParser().parseFromString(s, 'image/svg+xml');
    if (mode === 'connectivity') {
      expect(before).toContain('8.8 connected hours');
      expect(after).toContain('15.0 connected hours');
      expect(
        parse(before).querySelectorAll('polyline')[1].getAttribute('stroke')
      ).toBe('#c65b4b');
      expect(
        parse(after).querySelectorAll('polyline')[1].getAttribute('stroke')
      ).toBe('#378b75');
    } else {
      expect(
        parse(before)
          .querySelector('polyline[aria-current="true"]')!
          .getAttribute('points')
      ).not.toBe(
        parse(after)
          .querySelector('polyline[aria-current="true"]')!
          .getAttribute('points')
      );
    }
  }
});

it('keeps the coldest hours inside the same Thermal plot in Before and After', () => {
  const options = {
    mode: 'thermal' as const,
    scenario: 'typical',
    hour: 5,
    threshold: 31.5,
    unit: 'C' as const,
    activeInterventions: ['shade', 'trees', 'link', 'refuge']
  };
  const figures = (['after', 'before'] as const).map((comparison) => {
    const svg = new DOMParser().parseFromString(
      buildFigure({ ...options, comparison }),
      'image/svg+xml'
    );
    expect(svg.querySelector('parsererror')).toBeNull();
    expect(svg.documentElement.textContent).toContain(
      'Typical summer · 05:00 · Threshold 31.5 °C'
    );
    const timeMarker = svg.querySelector(
      'line[stroke="#293d37"]:not([stroke-dasharray])'
    )!;
    const top = Number(timeMarker.getAttribute('y1'));
    const bottom = Number(timeMarker.getAttribute('y2'));
    const threshold = svg.querySelector('line[stroke-dasharray="4 3"]')!;
    const thresholdY = Number(threshold.getAttribute('y1'));
    expect(thresholdY).toBeGreaterThan(top);
    expect(thresholdY).toBeLessThan(bottom);
    const curves = [...svg.querySelectorAll('polyline')];
    expect(curves).toHaveLength(3);
    for (const curve of curves) {
      const points = curve.getAttribute('points')!.split(' ');
      expect(points).toHaveLength(25);
      for (const point of points) {
        const y = Number(point.split(',')[1]);
        expect(y).toBeGreaterThan(top);
        expect(y).toBeLessThan(bottom);
      }
    }
    const grid = [...svg.querySelectorAll('line[stroke="#e1e6df"]')];
    expect(grid.length).toBeGreaterThan(1);
    return {
      timeX: timeMarker.getAttribute('x1'),
      thresholdY,
      scale: grid.map((line) => ({
        position: line.getAttribute('y1'),
        label: line.nextElementSibling?.textContent
      }))
    };
  });
  expect(figures[0]).toEqual(figures[1]);
});

it('exports the chosen palette and non-color barrier pattern', () => {
  const svg = buildFigure({mode:'connectivity',scenario:'heatwave',hour:15,threshold:32,unit:'C',activeInterventions:[],colorblind:true});
  const doc = new DOMParser().parseFromString(svg,'image/svg+xml');
  expect(doc.querySelectorAll('polyline[stroke="#0072b2"]')).toHaveLength(2);
  expect(doc.querySelectorAll('polyline[stroke="#d55e00"][stroke-dasharray="7 4"]')).toHaveLength(3);
});
