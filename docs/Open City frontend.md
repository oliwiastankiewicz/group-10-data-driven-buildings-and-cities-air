# Open City frontend

Open City is a Torino thermal-accessibility prototype with one map workspace and three analysis modes: Thermal, Connectivity, and Interventions. The implementation lives in `src/frontend/` and uses Vite, TypeScript, React, SVG charts, and a Three.js city map with a canvas fallback.

All temperatures, geometries, cooling effects, and costs are deterministic sample data. The prototype has no live sensor feed or calibrated thermal-comfort model; its results are illustrative.

## Decisions

- **One persistent map instead of separate pages.** Mode changes update layers and the side panel without recreating the renderer or resetting camera framing, scenario, time, or selections. This replaces the earlier five-page layout so users keep their inspection context.
- **2D first, optional 3D.** The workspace opens in a plan view for inspecting temperature patterns and routes. The 3D control is available when WebGL is supported; otherwise the canvas fallback remains in 2D.
- **Secondary detail stays out of the default view.** A compact neutral toolbar and one collapsible panel replace the navigation rail and repeated page introductions. Charts and full tables start collapsed under Details. Layers, Settings, and Info hold manual overrides, preferences, and data provenance; decorative simulation badges and timestamps are removed. On narrow screens the panel sits below the map. Legacy URLs open the corresponding mode or utility.
- **One shared model.** Scenario, hour, and comfort threshold drive the typed calculations used by the analysis views and map. Reusing the model avoids independent page calculations drifting apart.
- **Celsius internally, configurable display.** Celsius/Fahrenheit preferences change temperature readouts without changing model inputs. Scenario, hour, threshold, and unit preferences survive reloads within the browser session. Intervention selection survives mode changes and is currently previewed within Interventions.
- **Connectivity follows open corridors.** Reachability starts at Home and follows passable routes; disconnected cooling spaces are excluded from the reachable-space count. Connected outdoor hours integrate fractional chain availability in quarter-hour intervals over [07:00, 22:00), with a maximum of 15 hours.
- **Interventions are illustrative comparisons.** Fixed additive cooling profiles and placeholder costs support baseline-versus-selection exploration. They do not represent validated predictions or quotes.
- **Export from explicit analysis state.** SVG downloads target the active mode and include scenario, time, and threshold metadata. Generating figures from state replaces querying visible page charts, so export also works with Details collapsed.

## Evidence and validation

The [single-workspace implementation](https://github.com/oliwiastankiewicz/group-10-data-driven-buildings-and-cities-air/commit/c185c4b1805b559c81a01bbe635428f8ad813709) was [merged into dev](https://github.com/oliwiastankiewicz/group-10-data-driven-buildings-and-cities-air/commit/78eeff06bac989f222fcfcddb4873066e0616b8a). It supersedes the [five-route implementation](https://github.com/oliwiastankiewicz/group-10-data-driven-buildings-and-cities-air/commit/9b29afc030ba55075971d1daf316e9927f317b06).

At the workspace implementation, all 11 interaction/model/export tests, TypeScript checking, production build, and diff checks passed. Browser checks verified 2D/3D, reset, preserved camera framing after pan/zoom and mode changes, readable expanded details, and a 375px layout without horizontal overflow. A downloaded Connectivity SVG parsed with five corridors and correct mode metadata. The production console had no warnings or errors. Vite reported a non-failing bundle-size warning. Exhaustive browser/device coverage and live backend integration were not checked.

Run checks from `src/frontend/`: `npm test -- --run`, `npx tsc --noEmit`, and `npm run build`.
