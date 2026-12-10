# Open City backend

From the repository root, create a Python virtual environment and install dependencies:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt -r requirements-dev.txt
.venv/bin/python -m uvicorn backend.main:app --app-dir src --host 127.0.0.1 --port 8000
```

Set `GROQ_API_KEY` in your environment or an ignored `.env` in the repository root or `src/backend/` to enable chat. Environment variables take precedence, followed by the root `.env`. Optional settings are `GROQ_MODEL` and `SHADEPATH_TIMEZONE` (default `Europe/Amsterdam`). The API starts without a key; chat then returns HTTP 503. `GET /api/health`, `GET /api/status`, and `/docs` remain available. No key is required for tests.

`POST /api/chat` accepts `message` (1–4000 nonblank characters), `session_id` (1–128 letters, digits, hyphens or underscores), and `user_role` (`citizen`, `delivery_driver`, or `urban_planner`). It returns `reply`, `session_id`, and `demo_data`. Validation errors return 422 and provider failures return 502. Chat tools use bundled, dated datasets; their results are not live conditions. The analysis views use illustrative data.

This is a local, single-process hackathon application, not an authenticated public service. Use an unguessable session identifier per browser conversation. Histories are held in memory, are lost on restart, and do not work across multiple worker processes. At most 128 sessions are held; restart the local server to clear them. Turns are serialized to keep tool sequences coherent. The external client has a 20-second timeout and one retry. Do not expose the server publicly without authentication and abuse protection.

Layers: `api` validates HTTP requests; `services` orchestrates conversations; `clients` constructs external transports; configuration, prompts and validated tool execution have separate modules. Run the terminal interface with `PYTHONPATH=src .venv/bin/python -m backend.chatbot`.

```sh
.venv/bin/python -m pytest
PYTHONPATH=src .venv/bin/python -m backend.build_check
```

Tests exercise the real HTTP/application/service path and substitute only the external Groq transport. They do not call the live model.

CI runs separate lint, build and test jobs for frontend and backend on pull requests into `dev` and pushes to `dev`. Locally, run frontend checks from its directory with `npm ci`, `npm run lint`, `npm run build`, and `npm test -- --run`. Backend lint is `.venv/bin/python -m ruff check src/backend src/tests`; the build command above compiles every backend module and checks application imports and API schema without a Groq key. Any failing command fails its CI job. There is no deployment step.

## Frontend connection

Start the API on port 8000 using the command above. In a second terminal, run `npm ci` and `npm run dev` from the frontend directory. The frontend and built preview forward same-origin `/api` requests to `http://127.0.0.1:8000`; set `OPEN_CITY_API_TARGET` when launching Vite if your backend uses another local address. No API key belongs in frontend code. For a hosted static build, the host must route `/api` to the backend under the same origin; deployment is not configured here.

To repeat the cross-application chat check, install both backend development dependencies and frontend dependencies, then run `PYTHON_BIN=/absolute/path/to/your/venv/bin/python npm run check:chat` from the frontend directory. It starts temporary local servers, uses the real typed Axios functions through Vite's proxy into FastAPI and the chat service, and replaces only the external model transport. It checks conversation continuation, session isolation, role changes, provider failure and recovery, then stops the servers. No live Groq calls are made. The normal browser UI uses the real provider when `GROQ_API_KEY` is configured and shows a recoverable unavailable message otherwise.

## Thermal analysis

`GET /api/analysis/thermal` accepts `scenario` (`heatwave`, `typical`, `breeze`), `hour` (0–24), `threshold` (26–36 Celsius), comma-separated `interventions`, and `comparison` (`before` or `after`). It returns current, baseline and projected state, hourly node profiles, an air-temperature profile and explicit illustrative-data provenance. It works without a Groq key.

The shared deterministic source is `data/demo-city.json`; it is sample prototype data rather than measured weather or calibrated SOLWEIG output. The Thermal workspace, map selections, charts, timeline and SVG export consume one response for the active inputs. Loading/errors hide Thermal results and disable export until a matching response is available; Retry repeats the request. Superseded requests are cancelled/ignored. All three analysis modes consume backend results from the same deterministic fixture source.

## Connectivity analysis

`GET /api/analysis/connectivity` accepts the same inputs as Thermal and returns the shared analysis state plus reachable usable node IDs/count, current/baseline/projected connected hours, and hourly chain-credit profiles. Reachability follows passable undirected prototype corridors from Home and excludes disconnected usable nodes. Connected hours integrate the illustrative Home → Piazza → Park chain in quarter-hour intervals over 07:00–22:00 and remain within 0–15 h. The browser, map inspections and Connectivity SVG use the response; unavailable requests hide results, neutralize the timeline and disable export until Retry succeeds. Mode changes retain the persistent map, selected scenario/time and feature selection. These are sample corridors, not validated pedestrian routing or real SOLWEIG outputs. Interventions comparison uses the backend endpoint described below.

## Interventions comparison

`GET /api/analysis/interventions` accepts the same validated analysis inputs and returns current/baseline/projected state, comparison profiles, connected hours, the intervention catalogue, and a numeric EUR cost estimate. Before keeps baseline conditions even when a plan is selected; After applies the selected illustrative coefficients. The cost estimate describes the selected plan in either view. Catalogue labels/costs, profiles, map modifiers, metrics and SVG exports come from the backend; pending/error/retry behavior matches the other modes. Selection stays in the shared workspace across mode changes. Costs and cooling effects are placeholders rather than quotes or calibrated predictions.

Every analysis response includes explicit map modifiers so browser heat-field styling follows the backend's selected coefficients, including when a server fixture changes. All three endpoints return identical current state for identical inputs. The application still uses illustrative spatial geometry/texture and no supplied UTCI/SOLWEIG file has been treated as a calibrated input.
