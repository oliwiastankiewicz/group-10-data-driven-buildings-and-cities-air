# Open City frontend

Open City is a Torino thermal-accessibility prototype. Its five React routes cover Overview, Thermal analysis, Connectivity, Interventions, and Settings & data. The implementation lives in `src/frontend/` and uses Vite, TypeScript, React, SVG charts, and a Three.js city map with a canvas fallback.

All temperatures, geometries, cooling effects, and costs are deterministic sample data. The prototype has no live sensor feed or calibrated thermal-comfort model; its results are illustrative.

## Decisions

- **One shared model.** Scenario, hour, and comfort threshold drive the typed calculations used by the pages and maps. Reusing the model avoids independent page calculations drifting apart.
- **Celsius internally, configurable display.** Celsius/Fahrenheit preferences change temperature readouts without changing model inputs. Scenario, hour, threshold, and unit preferences survive reloads within the browser session. Intervention selection survives route navigation and is previewed on the Interventions page.
- **Connectivity follows open corridors.** Reachability starts at Home and follows passable routes; disconnected cooling spaces are excluded from the reachable-space count. Connected outdoor hours integrate fractional chain availability in quarter-hour intervals over [07:00, 22:00), with a maximum of 15 hours.
- **Interventions are illustrative comparisons.** Fixed additive cooling profiles and placeholder costs support baseline-versus-selection exploration. They do not represent validated predictions or quotes.
- **Export actual figures.** SVG downloads include scenario, time, and threshold metadata. The standalone export embeds the displayed SVG styling rather than relying on application CSS.

## Evidence and validation

The [initial shell implementation](https://github.com/oliwiastankiewicz/group-10-data-driven-buildings-and-cities-air/commit/1aad252) and [completed five-route implementation](https://github.com/oliwiastankiewicz/group-10-data-driven-buildings-and-cities-air/commit/9b29afc030ba55075971d1daf316e9927f317b06) are the implementation evidence.

At the completed implementation, all 10 interaction/model tests, TypeScript checking, and the production build passed. Production-browser navigation and visual checks passed without console warnings or errors, and a downloaded thermal SVG parsed with its three profile polylines and metadata. Vite reported a non-failing bundle-size warning. Exhaustive browser/device coverage and live backend integration were not checked.

Run checks from `src/frontend/`: `npm test -- --run`, `npx tsc --noEmit`, and `npm run build`.
