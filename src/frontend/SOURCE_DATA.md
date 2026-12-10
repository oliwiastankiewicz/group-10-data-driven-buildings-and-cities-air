# Supplied SOLWEIG source viewer

Open `/` or `/data`. This frontend-only viewer loads committed GeoTIFFs directly; it requires neither the API nor a Groq key. Run `npm ci` and `npm run dev`, or `npm run build` and `npm run preview`, in this directory. Vite emits raster assets and decoder chunks into the build. Static hosting must serve those assets and provide SPA navigation fallback.

The explicitly labeled sample application remains at `/thermal`, `/connectivity`, `/planning` and `/settings`. Its analysis/chat endpoints still require the backend. No backend was changed to use SOLWEIG data.

## Raster behavior

Tracked single-band outputs named `UTCI_YYYYMMDD_HHMM.tif` in `src/backend/data/pet/` are discovered at build time. Add a matching file and rebuild to expose another timestamp. Available timestamps are taken verbatim: no absent hours are invented or interpolated. The current bundle has 23 outputs for 2026-07-08, 01:00–23:00. Timezone is unverified, so there is no UTC/local conversion or present-day recommendation.

DEM, Building_DSM, Trees and Landcover inputs are independently selectable. Source vertical units/datum and class labels remain unverified. UTCI °C follows the supplied model implementation; this is a source preview, not provenance certification or a calibrated analysis service.

The loader accepts north-up projected-metre pixel-area single-band GeoTIFFs up to four million cells. Unsupported coordinates and entirely missing grids are rejected. Pixel `(column,row)` is inspected at `(originX+(column+0.5)*dx, originY+(row+0.5)*dy)`. Missing values are masked, not converted to zero. The 2D renderer uses nearest pixels. The 3D source surface interpolates the elevation mesh between source pixel centers at full resolution, with height relative to that source's minimum and no guessed DEM/DSM/canopy combination. It supports 250,000 cells; larger grids remain in 2D. Thermal missing cells are neutral gray in 3D without invented UTCI.

UTCI uses a common 10–50 color domain for the current bundle (expanded if a future selected raster exceeds it); exact values remain inspectable. Other continuous layers show their own min/max. Landcover uses numbered classes without guessed meanings. Colorblind/high-contrast preferences share existing browser-session settings.

Independent standard-library TIFF/Deflate decoding of the 15:00 output gives 65,828 valid pixels, min 36.21336364746094, max 46.55027770996094. Column 100/row 100 is 38.605079650878906 at E 396377.5, N 4991687.5. Column 0/row 0 is missing. The corresponding DEM value is 237.96937561035156; DEM minimum 211.35000610351562. Literal reference values are checked at the public decoder/inspection seam.

Decoder API: [geotiff.js](https://geotiffjs.github.io/geotiff.js/).

## Future walking-network display contract

No real network is bundled. **Load network display JSON** accepts results from a future backend/data producer. `NetworkDisplay` and `validateNetwork` define the reusable boundary. Validation checks display compatibility; it cannot certify walking access/topology or calculate routes/reachability.

Example shape (synthetic display coordinates/annotations, not a real route):

```json
{
  "version": 1,
  "datasetId": "torino-supplied-20260708",
  "epsg": 32632,
  "source": "Replace with actual source/run provenance",
  "timestamp": "2026-07-08T15:00",
  "routes": [{
    "id": "route-1", "name": "Provided route",
    "points": [[396377.5, 4991687.5], [396877.5, 4991687.5]],
    "status": "unknown", "peakUtci": null, "lengthM": 500
  }],
  "destinations": [{
    "id": "destination-1", "name": "Provided destination",
    "point": [396877.5, 4991687.5], "reachable": null
  }]
}
```

Coordinates are projected easting/northing in exactly the raster CRS and rectangular coverage. IDs must be unique across routes/destinations. Routes need at least two points, a finite nonnegative supplied length, `passable`/`blocked`/`unknown` status, and finite supplied `peakUtci` or null. Destinations require true/false/null reachability. Any non-unknown analysis annotation requires the exact selected file timestamp. Changing timestamp hides incompatible annotations with an explicit error. Geometry-only unknown results can persist across hours.

Wrong dataset/CRS, malformed geometry, duplicate IDs, out-of-bounds points and stale analysis are rejected. Limits:5MB,10,000 routes,10,000 destinations,100,000 route points. Dashes and textual readouts distinguish statuses without color alone. Full real-data API, verified routing, provenance and intervention tickets remain open.
