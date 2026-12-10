// Vite emits the tracked source files as versioned build assets; no backend is needed.
// Hourly UTCI rasters live with the routing service, which reads the same files.
const hours = import.meta.glob('../../../backend/data/pet/*.tif', {
  query: '?url',
  import: 'default',
  eager: true
}) as Record<string, string>;
const inputs = import.meta.glob('../../../../data/inputs/*.tif', {
  query: '?url',
  import: 'default',
  eager: true
}) as Record<string, string>;
export const DATASET_ID = 'torino-supplied-20260708';
export const TIMESTEPS = Object.entries(hours)
  .map(([path, url]) => {
    const match = path.match(/UTCI_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})\.tif$/);
    if (!match) throw new Error(`Unrecognized UTCI filename: ${path}`);
    return {
      id: `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}`,
      label: `${match[1]}-${match[2]}-${match[3]} ${match[4]}:${match[5]}`,
      url
    };
  })
  .sort((a, b) => a.id.localeCompare(b.id));
export const INPUTS = Object.fromEntries(
  Object.entries(inputs).map(([path, url]) => [
    path.split('/').pop()!.replace('.tif', ''),
    url
  ])
);
export const LAYERS = [
  'UTCI',
  'DEM',
  'Building_DSM',
  'Trees',
  'Landcover'
] as const;
export type SourceLayer = (typeof LAYERS)[number];
