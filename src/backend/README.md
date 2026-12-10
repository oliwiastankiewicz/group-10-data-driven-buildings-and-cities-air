# Open City backend

From the repository root, create a Python virtual environment and install dependencies:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt -r requirements-dev.txt
.venv/bin/python -m uvicorn backend.main:app --app-dir src --host 127.0.0.1 --port 8000
```

Set `GROQ_API_KEY` in your environment or a local ignored `.env` to enable chat. Optional settings are `GROQ_MODEL` and `SHADEPATH_TIMEZONE` (default `Europe/Amsterdam`). The API starts without a key; chat then returns HTTP 503. `GET /api/health` and `/docs` remain available. No key is required for tests.

`POST /api/chat` accepts `message` (1–4000 nonblank characters), `session_id` (1–128 letters, digits, hyphens or underscores), and `user_role` (`citizen`, `delivery_driver`, or `urban_planner`). It returns `reply`, `session_id`, and `demo_data`. Validation errors return 422 and provider failures return 502. All current tool data is illustrative; route coordinates are placeholder data and are not the Torino workspace geometry.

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

The shared deterministic source is `data/demo-city.json`; it is sample prototype data rather than measured weather or calibrated SOLWEIG output. The Thermal workspace, map selections, charts, timeline and SVG export consume one response for the active inputs. Loading/errors hide Thermal results and disable export until a matching response is available; Retry repeats the request. Superseded requests are cancelled/ignored. Connectivity uses the backend contract described below; Interventions retains its existing calculations until its integration ticket lands, reading the same fixture source.

## Connectivity analysis

`GET /api/analysis/connectivity` accepts the same inputs as Thermal and returns the shared analysis state plus reachable usable node IDs/count, current/baseline/projected connected hours, and hourly chain-credit profiles. Reachability follows passable undirected prototype corridors from Home and excludes disconnected usable nodes. Connected hours integrate the illustrative Home → Piazza → Park chain in quarter-hour intervals over 07:00–22:00 and remain within 0–15 h. The browser, map inspections and Connectivity SVG use the response; unavailable requests hide results, neutralize the timeline and disable export until Retry succeeds. Mode changes retain the persistent map, selected scenario/time and feature selection. These are sample corridors, not validated pedestrian routing or real SOLWEIG outputs. Interventions mode remains on its existing calculations until #23.
