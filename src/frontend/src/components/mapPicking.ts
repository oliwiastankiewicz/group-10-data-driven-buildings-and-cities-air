export interface ScreenPoint {
  x: number;
  y: number;
}
export interface NodeTarget {
  id: string;
  point: ScreenPoint;
}
export interface RouteTarget {
  id: string;
  points: ScreenPoint[];
  highlighted?: boolean;
}
export type MapFeature = { kind: 'node' | 'route'; id: string };

function distanceToSegment(
  p: ScreenPoint,
  a: ScreenPoint,
  b: ScreenPoint
): number {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length
    ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length))
    : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

// Callers supply only visible targets, in screen pixels, so hit areas remain
// usable at any map zoom and dimension. A cooling node wins at a junction.
export function pickMapFeature(
  point: ScreenPoint,
  nodes: NodeTarget[],
  routes: RouteTarget[],
  radius = 12
): MapFeature | null {
  let node: MapFeature | null = null,
    nearest = radius;
  for (const n of nodes) {
    const distance = Math.hypot(point.x - n.point.x, point.y - n.point.y);
    if (distance <= nearest) {
      nearest = distance;
      node = { kind: 'node', id: n.id };
    }
  }
  if (node) return node;
  let route: RouteTarget | null = null;
  let highlighted: RouteTarget | null = null;
  let highlightedDistance = radius;
  nearest = radius;
  for (const r of routes) {
    for (let i = 1; i < r.points.length; i++) {
      const distance = distanceToSegment(point, r.points[i - 1], r.points[i]);
      if (distance < nearest) {
        nearest = distance;
        route = r;
      }
      if (r.highlighted && distance < highlightedDistance) {
        highlightedDistance = distance;
        highlighted = r;
      }
    }
  }
  // Give the highlight priority when route hit distances are within one pixel.
  if (highlighted && highlightedDistance <= nearest + 1) route = highlighted;
  return route ? { kind: 'route', id: route.id } : null;
}
