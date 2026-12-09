import { derive, getScenario } from '../data/cityData';
import { hourLabel } from '../state/AppContext';

export function exportFigure(
  scenario: string,
  hour: number,
  threshold: number,
  unit: 'C' | 'F',
  route: string
): void {
  const source = document.querySelector<SVGSVGElement>(
    'main .chart svg, main .network-canvas svg'
  );
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  svg.setAttribute(
    'viewBox',
    source
      ? route === '/connectivity'
        ? '0 0 640 510'
        : '0 0 640 250'
      : '0 0 640 200'
  );
  const label = (text: string, y: number) => {
    const node = document.createElementNS(svg.namespaceURI, 'text');
    node.setAttribute('x', '16');
    node.setAttribute('y', String(y));
    node.setAttribute('fill', '#193F3B');
    node.setAttribute('font-family', 'monospace');
    node.setAttribute('font-size', '12');
    node.textContent = text;
    svg.appendChild(node);
  };
  const temp = (c: number) =>
    `${(unit === 'F' ? (c * 9) / 5 + 32 : c).toFixed(1)} °${unit}`;
  label(`Open City · ${getScenario(scenario).label} · ${hourLabel(hour)}`, 20);
  label(`SIMULATED DATA · Comfort threshold ${temp(threshold)}`, 40);
  if (source) {
    const copy = source.cloneNode(true) as SVGSVGElement;
    // SVG downloads do not carry the application's external CSS.
    const originals = source.querySelectorAll('*');
    copy.querySelectorAll('*').forEach((el, i) => {
      const styles = getComputedStyle(originals[i]);
      for (const prop of [
        'fill',
        'stroke',
        'stroke-width',
        'stroke-dasharray',
        'font-size',
        'font-family'
      ]) {
        el.setAttribute(prop, styles.getPropertyValue(prop));
      }
      el.removeAttribute('tabindex');
      el.removeAttribute('role');
    });
    copy.setAttribute('y', '60');
    copy.setAttribute('width', '640');
    copy.setAttribute('height', route === '/connectivity' ? '440' : '180');
    svg.appendChild(copy);
  } else {
    const d = derive(scenario, hour, threshold);
    label(
      `Air ${temp(d.air)} · Usable public realm ${Math.round(d.usableShare * 100)}%`,
      90
    );
    label(
      `${d.accessibleNodes} cooling spaces · ${d.passableRoutes} open routes`,
      120
    );
  }
  const url = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(svg)], {
      type: 'image/svg+xml'
    })
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = `open-city_${route.slice(1) || 'overview'}_${hourLabel(hour).replace(':', '')}.svg`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
