import { fromArrayBuffer } from 'geotiff';

export interface RasterGrid {
  width: number;
  height: number;
  epsg: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  values: Float32Array;
  min: number;
  max: number;
}
export interface Cell {
  col: number;
  row: number;
}
export async function decodeRaster(buffer: ArrayBuffer): Promise<RasterGrid> {
  const image = await (await fromArrayBuffer(buffer)).getImage();
  const keys = image.getGeoKeys();
  const [x, y] = image.getOrigin(),
    [dx, dy] = image.getResolution();
  const transform = image.getFileDirectory().getValue('ModelTransformation');
  if (
    !keys?.ProjectedCSTypeGeoKey ||
    keys.ProjLinearUnitsGeoKey !== 9001 ||
    keys.GTRasterTypeGeoKey !== 1 ||
    !(dx > 0 && dy < 0) ||
    (transform && (transform[1] !== 0 || transform[4] !== 0))
  ) {
    throw new Error(
      'Unsupported raster coordinates: use a north-up projected metre grid with pixel-area georeferencing.'
    );
  }
  if (image.getSamplesPerPixel() !== 1)
    throw new Error('Expected one raster band.');
  const width = image.getWidth(),
    height = image.getHeight();
  if (width * height > 4_000_000)
    throw new Error(
      'Raster exceeds the source viewer limit of four million cells.'
    );
  const data = await image.readRasters({ interleave: true });
  const values = Float32Array.from(data),
    nodata = image.getGDALNoData();
  let min = Infinity,
    max = -Infinity;
  for (let i = 0; i < values.length; i++) {
    if (
      !Number.isFinite(values[i]) ||
      (nodata !== null && values[i] === Math.fround(nodata))
    )
      values[i] = NaN;
    else {
      min = Math.min(min, values[i]);
      max = Math.max(max, values[i]);
    }
  }
  if (!Number.isFinite(min)) throw new Error('Raster has no valid values.');
  return {
    width,
    height,
    epsg: Number(keys.ProjectedCSTypeGeoKey),
    x,
    y,
    dx,
    dy,
    values,
    min,
    max
  };
}
export async function loadRaster(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok)
    throw new Error(`Raster download failed (${response.status}).`);
  const grid = await decodeRaster(await response.arrayBuffer());
  signal.throwIfAborted();
  return grid;
}
export function cellCenter(
  g: RasterGrid,
  col: number,
  row: number
): [number, number] {
  return [g.x + (col + 0.5) * g.dx, g.y + (row + 0.5) * g.dy];
}
export function cellAt(
  g: RasterGrid,
  easting: number,
  northing: number
): Cell | null {
  const col = Math.floor((easting - g.x) / g.dx),
    row = Math.floor((northing - g.y) / g.dy);
  return col >= 0 && row >= 0 && col < g.width && row < g.height
    ? { col, row }
    : null;
}
export function aligned(a: RasterGrid, b: RasterGrid) {
  return ['width', 'height', 'epsg', 'x', 'y', 'dx', 'dy'].every(
    (k) => a[k as keyof RasterGrid] === b[k as keyof RasterGrid]
  );
}
export interface NetworkRoute {
  id: string;
  name: string;
  points: [number, number][];
  status: 'passable' | 'blocked' | 'unknown';
  peakUtci: number | null;
  lengthM: number;
}
export interface NetworkDestination {
  id: string;
  name: string;
  point: [number, number];
  reachable: boolean | null;
}
export interface NetworkDisplay {
  version: 1;
  datasetId: string;
  epsg: number;
  source: string;
  timestamp: string | null;
  routes: NetworkRoute[];
  destinations: NetworkDestination[];
}
export function validateNetwork(
  raw: unknown,
  g: RasterGrid,
  datasetId: string,
  timestamp?: string
): NetworkDisplay {
  const fail = (message: string): never => {
    throw new Error(message);
  };
  if (!raw || typeof raw !== 'object')
    return fail('Invalid network display data.');
  const v = raw as Record<string, unknown>;
  if (v.version !== 1 || v.datasetId !== datasetId)
    return fail('Network dataset/version does not match the raster dataset.');
  if (v.epsg !== g.epsg)
    return fail('Network coordinate system does not match the raster.');
  if (typeof v.source !== 'string' || !v.source.trim())
    return fail('Network source is required.');
  if (
    !Array.isArray(v.routes) ||
    !Array.isArray(v.destinations) ||
    v.routes.length > 10000 ||
    v.destinations.length > 10000
  )
    return fail('Invalid network feature count.');
  const point = (p: unknown): [number, number] => {
    if (
      !Array.isArray(p) ||
      p.length !== 2 ||
      !p.every(Number.isFinite) ||
      !cellAt(g, p[0], p[1])
    )
      return fail(
        'Network position lies outside raster coverage or is invalid.'
      );
    return [p[0], p[1]];
  };
  const ids = new Set<string>();
  const feature = (item: unknown): Record<string, unknown> => {
    if (!item || typeof item !== 'object')
      return fail('Invalid network feature.');
    const f = item as Record<string, unknown>;
    if (
      typeof f.id !== 'string' ||
      !f.id ||
      ids.has(f.id) ||
      typeof f.name !== 'string' ||
      !f.name.trim()
    )
      return fail('Network feature IDs/names must be unique and nonblank.');
    ids.add(f.id);
    return f;
  };
  let points = 0;
  const routes = v.routes.map((item) => {
    const f = feature(item);
    if (
      !Array.isArray(f.points) ||
      f.points.length < 2 ||
      (points += f.points.length) > 100000
    )
      return fail('Invalid route geometry.');
    if (
      !['passable', 'blocked', 'unknown'].includes(String(f.status)) ||
      typeof f.lengthM !== 'number' ||
      !Number.isFinite(f.lengthM) ||
      f.lengthM < 0
    )
      return fail('Invalid route annotation.');
    if (
      f.peakUtci !== null &&
      (typeof f.peakUtci !== 'number' || !Number.isFinite(f.peakUtci))
    )
      return fail('Invalid route exposure.');
    return {
      id: f.id as string,
      name: f.name as string,
      points: f.points.map(point),
      status: f.status as NetworkRoute['status'],
      peakUtci: f.peakUtci as number | null,
      lengthM: f.lengthM
    };
  });
  const destinations = v.destinations.map((item) => {
    const f = feature(item);
    if (f.reachable !== null && typeof f.reachable !== 'boolean')
      return fail('Invalid destination reachability.');
    return {
      id: f.id as string,
      name: f.name as string,
      point: point(f.point),
      reachable: f.reachable as boolean | null
    };
  });
  const hasAnalysis =
    routes.some((r) => r.status !== 'unknown' || r.peakUtci !== null) ||
    destinations.some((d) => d.reachable !== null);
  if (hasAnalysis && (!timestamp || v.timestamp !== timestamp))
    return fail(
      'Network analysis timestamp does not match the selected raster.'
    );
  return {
    version: 1,
    datasetId,
    epsg: g.epsg,
    source: v.source,
    timestamp: typeof v.timestamp === 'string' ? v.timestamp : null,
    routes,
    destinations
  };
}
