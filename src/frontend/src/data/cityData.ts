import demoCity from '../../../../data/demo-city.json';

/* ============================================================
   OPEN CITY — shared scenario + geometry data
   All figures are SIMULATED sample values for a design prototype.
   ============================================================ */

export interface Scenario {
  id: 'heatwave' | 'typical' | 'breeze' | string;
  label: string;
  sub: string;
  date: string;
  curve: number[];
}

export interface OpenArea {
  x: number;
  z: number;
  w: number;
  d: number;
  type: 'square' | 'park';
  name: string;
}

export interface PlaceLabel {
  name: string;
  x: number;
  z: number;
  tone: 'ink' | 'park' | 'water';
}

export type NodeKind = 'square' | 'arcade' | 'park' | 'refuge';

export interface CoolingNodeSpec {
  id: string;
  name: string;
  kind: NodeKind;
  x: number;
  z: number;
  shade: number;
  area: string;
}

export interface DerivedNode {
  id: string;
  name: string;
  kind: NodeKind;
  x: number;
  z: number;
  area: string;
  temp: number;
  usable: boolean;
  credit: number;
}

export interface RouteSpec {
  id: string;
  from: string;
  to: string;
  name: string;
  label: string;
  exposure: number;
  length: number;
  path: [number, number][];
}

export interface DerivedRoute {
  id: string;
  name: string;
  label: string;
  from: string;
  to: string;
  path: [number, number][];
  length: number;
  temp: number;
  passable: boolean;
  credit: number;
}

export interface ScenarioMods {
  air?: number;
  route?: number;
  node?: number;
  sample?: number;
}

export interface DerivedState {
  scenario: Scenario;
  hour: number;
  threshold: number;
  air: number;
  nodes: DerivedNode[];
  routes: DerivedRoute[];
  usableShare: number;
  accessibleNodes: number;
  passableRoutes: number;
  barriers: number;
  hottest: DerivedNode;
}

export interface DayProfilePoint {
  h: number;
  air: number;
  usable: number;
  chain: number;
}

export interface Intervention {
  id: string;
  title: string;
  where: string;
  tag: string;
  air: number;
  route: number;
  node: number;
  sample: number;
  cost: string;
  effort: string;
}

export interface CityBlock {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  tone: number;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RAMP: Array<{ v: number; c: [number, number, number] }> = [
  { v: 23, c: [54, 126, 155] },
  { v: 27, c: [85, 175, 165] },
  { v: 30, c: [141, 189, 145] },
  { v: 33, c: [229, 213, 139] },
  { v: 36, c: [233, 164, 111] },
  { v: 39, c: [198, 91, 75] }
];

export function tempColor(t: number): string {
  if (t <= RAMP[0].v) return 'rgb(54,126,155)';
  if (t >= RAMP[RAMP.length - 1].v) return 'rgb(198,91,75)';

  for (let i = 0; i < RAMP.length - 1; i++) {
    const a = RAMP[i];
    const b = RAMP[i + 1];
    if (t >= a.v && t <= b.v) {
      const f = (t - a.v) / (b.v - a.v);
      const r = Math.round(a.c[0] + (b.c[0] - a.c[0]) * f);
      const g = Math.round(a.c[1] + (b.c[1] - a.c[1]) * f);
      const bl = Math.round(a.c[2] + (b.c[2] - a.c[2]) * f);
      return `rgb(${r},${g},${bl})`;
    }
  }

  return 'rgb(198,91,75)';
}

export const scenarios: Scenario[] = demoCity.scenarios as Scenario[];

export function getScenario(id: string): Scenario {
  return scenarios.find((s) => s.id === id) ?? scenarios[0];
}

export function airAt(curve: number[], hour: number): number {
  const i = Math.max(0, Math.min(23, Math.floor(hour)));
  const f = hour - i;
  return curve[i] + (curve[i + 1] - curve[i]) * f;
}

export const streetsX = [-58, -44, -30, -16, -2, 12, 26, 40, 54];
export const streetsZ = [-46, -34, -22, -10, 2, 14, 26, 38];

export const openAreas: OpenArea[] = [
  { x: -12, z: -8, w: 24, d: 16, type: 'square', name: 'PIAZZA CASTELLO' },
  { x: -12, z: 18, w: 12, d: 8, type: 'square', name: 'PIAZZA SAN CARLO' },
  { x: 14, z: 14, w: 12, d: 8, type: 'square', name: 'PIAZZA VITTORIO' },
  { x: -52, z: -34, w: 14, d: 10, type: 'square', name: 'PORTA PALAZZO' },
  { x: 16, z: 26, w: 38, d: 12, type: 'park', name: 'PARCO DEL VALENTINO' },
  { x: -26, z: -22, w: 12, d: 10, type: 'park', name: 'GIARDINI REALI' },
  { x: -4, z: -40, w: 10, d: 10, type: 'park', name: 'GIARDINI CAVOUR' }
];

export const places: PlaceLabel[] = [
  { name: 'PIAZZA CASTELLO', x: 0, z: 0, tone: 'ink' },
  { name: 'PARCO DEL VALENTINO', x: 34, z: 33, tone: 'park' },
  { name: 'PORTICI DI VIA PO', x: 8, z: -12, tone: 'ink' },
  { name: 'PIAZZA VITTORIO', x: 20, z: 18, tone: 'ink' },
  { name: 'F I U M E   P O', x: 26, z: 45, tone: 'water' },
  { name: 'HOME', x: -30, z: -18, tone: 'ink' }
];

export const nodes: CoolingNodeSpec[] = demoCity.nodes as CoolingNodeSpec[];

export const routes: RouteSpec[] = demoCity.routes as RouteSpec[];

export const home = { id: 'home', name: 'Home · San Salvario', x: -30, z: -18 };

const samples = demoCity.sampleOffsets;

export function usabilityShare(
  air: number,
  threshold: number,
  mods: ScenarioMods = {}
): number {
  const delta = mods.air ?? 0;
  const sDelta = mods.sample ?? 0;
  let pass = 0;

  for (let i = 0; i < samples.length; i++) {
    if (air + delta + samples[i].off + sDelta <= threshold) pass++;
  }

  return pass / samples.length;
}

export function credit(temp: number, threshold: number): number {
  const c = (threshold - temp) / 1.5 + 0.5;
  return Math.max(0, Math.min(1, c));
}

function nodeTemperature(air: number, shade: number, mods: ScenarioMods): number {
  return air + shade + (mods.node ?? 0);
}

export function derive(
  scnId: string,
  hour: number,
  threshold: number,
  mods: ScenarioMods = {}
): DerivedState {
  const scn = getScenario(scnId);
  const baselineAir = airAt(scn.curve, hour);
  const air = baselineAir + (mods.air ?? 0);

  const ns: DerivedNode[] = nodes.map((n) => {
    const t = nodeTemperature(air, n.shade, mods);
    return {
      id: n.id,
      name: n.name,
      kind: n.kind,
      x: n.x,
      z: n.z,
      area: n.area,
      temp: t,
      usable: t <= threshold,
      credit: credit(t, threshold)
    };
  });

  const rs: DerivedRoute[] = routes.map((r) => {
    const t = air + r.exposure + (mods.route ?? 0);
    return {
      id: r.id,
      name: r.name,
      label: r.label,
      from: r.from,
      to: r.to,
      path: r.path,
      length: r.length,
      temp: t,
      passable: t <= threshold,
      credit: credit(t, threshold)
    };
  });

  return {
    scenario: scn,
    hour,
    threshold,
    air,
    nodes: ns,
    routes: rs,
    usableShare: usabilityShare(baselineAir, threshold, mods),
    accessibleNodes: ns.filter((n) => n.usable).length,
    passableRoutes: rs.filter((r) => r.passable).length,
    barriers: rs.filter((r) => !r.passable).length,
    hottest: ns.slice().sort((a, b) => b.temp - a.temp)[0]
  };
}

export function nodeDayProfile(
  scenario: string,
  node: CoolingNodeSpec,
  mods: ScenarioMods = {}
): number[] {
  const { curve } = getScenario(scenario);
  const airAdjustment = mods.air ?? 0;
  return curve.map((_, hour) =>
    nodeTemperature(airAt(curve, hour) + airAdjustment, node.shade, mods)
  );
}

export function chainCredit(
  scnId: string,
  hour: number,
  threshold: number,
  mods: ScenarioMods = {}
): number {
  const d = derive(scnId, hour, threshold, mods);
  const r1 = d.routes[0].credit;
  const r2 = d.routes[1].credit;
  return Math.min(r1, r2) * (r1 > 0 && r2 > 0 ? 1 : 0);
}

export function connectedHours(
  scnId: string,
  threshold: number,
  mods: ScenarioMods = {}
): number {
  let total = 0;

  for (let h = 7; h < 22; h += 0.25) {
    total += chainCredit(scnId, h, threshold, mods) * 0.25;
  }

  return total;
}

export function dayProfile(
  scnId: string,
  threshold: number,
  mods: ScenarioMods = {}
): DayProfilePoint[] {
  const out: DayProfilePoint[] = [];

  for (let h = 0; h <= 24; h++) {
    const d = derive(scnId, h, threshold, mods);
    out.push({
      h,
      air: d.air,
      usable: d.usableShare,
      chain: chainCredit(scnId, h, threshold, mods)
    });
  }

  return out;
}

export const interventions: Intervention[] = demoCity.interventions as Intervention[];

export function modsFor(activeIds: string[]): ScenarioMods {
  const m = { air: 0, route: 0, node: 0, sample: 0 };

  interventions.forEach((it) => {
    if (!activeIds.includes(it.id)) return;
    m.air += it.air;
    m.route += it.route;
    m.node += it.node;
    m.sample += it.sample;
  });

  return m;
}

export function buildCity(): CityBlock[] {
  const rnd = mulberry32(90210);
  const blocks: CityBlock[] = [];
  const bx = streetsX;
  const bz = streetsZ;

  const overlapsOpen = (x: number, z: number, w: number, d: number): boolean => {
    for (let i = 0; i < openAreas.length; i++) {
      const o = openAreas[i];
      if (
        x < o.x + o.w + 0.6 &&
        x + w > o.x - 0.6 &&
        z < o.z + o.d + 0.6 &&
        z + d > o.z - 0.6
      ) {
        return true;
      }
    }
    return false;
  };

  for (let i = 0; i < bx.length - 1; i++) {
    for (let j = 0; j < bz.length - 1; j++) {
      if (bz[j] > 30) continue;

      const x0 = bx[i] + 0.75;
      const z0 = bz[j] + 0.75;
      const w = bx[i + 1] - bx[i] - 1.5;
      const d = bz[j + 1] - bz[j] - 1.5;

      if (overlapsOpen(x0, z0, w, d)) continue;

      const split = rnd() > 0.45;
      const count = split ? 2 : 1;

      for (let k = 0; k < count; k++) {
        const bw = split ? w / 2 - 0.4 : w - 0.4 - rnd() * 0.8;
        const bd = d - 0.4 - rnd() * 1.1;
        const bxp = split
          ? x0 + k * (w / 2) + 0.2
          : x0 + 0.2 + rnd() * (w - bw - 0.4);
        const bzp = z0 + 0.2 + rnd() * (d - bd - 0.4);
        const dist = Math.sqrt(bxp * bxp + bzp * bzp);
        let h = 1.7 + rnd() * 2.2 + (dist < 26 ? 0.7 : 0);

        if (rnd() > 0.965) h += 1.6;

        blocks.push({
          x: bxp,
          z: bzp,
          w: Math.max(2.2, bw),
          d: Math.max(2.2, bd),
          h,
          tone: Math.floor(rnd() * 3)
        });
      }
    }
  }

  return blocks;
}

export function kindLabel(kind: string): string {
  const map: Record<string, string> = {
    square: 'Public square',
    arcade: 'Arcade / portico',
    park: 'Park',
    refuge: 'Cooling refuge'
  };
  return map[kind] ?? kind;
}

export const defaultThreshold = 32.0;

export type Comparison = 'before' | 'after';

export function comparisonMods(activeIds: string[], comparison: Comparison): ScenarioMods {
  return comparison === 'after' ? modsFor(activeIds) : {};
}
