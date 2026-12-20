# Open City

**How much of Turin is still accessible on a hot afternoon?**

A park can stay open all day and still be hard to reach at 3 pm. If the only walk there crosses an exposed square, adding shade along the way could make the park accessible for more of the day.

We built Open City at the **4TU / EC³ Winter School on Digital Built Environment** to explore that question. The prototype combines a viewer for hourly heat simulations, an interactive planning demo and a walking route tool called ShadePath.

![Thermal view of the sample neighbourhood in 3D at 15:00 during a heatwave](docs/screenshots/thermal.png)

[Project slides (PDF)](docs/OPEN_CITY.pdf) · [Run locally](#run-locally) · [Try a walk with ShadePath](#try-a-walk-with-shadepath)

## Explore the city

### How hot does it feel on this street?

The [source viewer](src/frontend/SOURCE_DATA.md) opens at `/`. It reads 23 hourly GeoTIFFs from a SOLWEIG simulation for 8 July 2026. Choose a time and click a cell to inspect the Universal Thermal Climate Index (UTCI), a measure of how hot or cold conditions feel. Switch layers to examine buildings, trees and terrain at the same location.

![SOLWEIG viewer showing the hourly UTCI raster for Turin and controls for inspecting a grid cell](docs/screenshots/source.png)

### Can you still get to the park?

Select **Open sample application** to explore a simplified neighbourhood. The three analysis tabs use [illustrative data](data/demo-city.json) independent of the SOLWEIG rasters. They share the same map, time and weather scenario.

In **Thermal**, move the timeline or adjust the comfort threshold to see which spaces remain usable. Switch to **Connectivity** to see which of those spaces you can reach from home. Green lines mark open routes. Red sections show where heat breaks a connection.

![Connectivity map with two of five cooling spaces reachable from home at 15:00](docs/screenshots/connectivity.png)

### Where would extra shade help?

In **Interventions**, select shade sails over Piazza Castello and a shaded link from Via Po to Valentino. Toggle **Before** and **After** to compare usable public space and the number of hours the route stays connected. The costs and cooling effects are illustrative.

![Interventions view with shade sails and a shaded pedestrian link selected for comparison](docs/screenshots/interventions.png)

## Run locally

Use Node.js 24 and npm for the frontend. The full application also needs Python 3.13. Run the commands below from the repository root in separate terminals.

### Frontend

```sh
cd src/frontend
npm ci
npm run dev
```

Open the URL printed by Vite (usually http://localhost:5173). The source viewer runs entirely in the browser. You can stop here if you only want to inspect the simulation.

### Backend

Start the API for the analysis tabs and ShadePath.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m uvicorn backend.main:app --app-dir src --host 127.0.0.1 --port 8000
```

Vite forwards `/api` requests to port 8000. The [interactive API docs](http://127.0.0.1:8000/docs) are available once the server starts.

## Try a walk with ShadePath

1. Open the sample application and select **Chat → Quick form**.
2. Choose **Coolest walk from A to B**. Keep the example starting coordinates and destination, or enter a place from the dataset.
3. Pick a departure time and select **Run**. Scroll down in the panel to see the result. Try another hour for the same walk.

The form uses the Python backend directly. For conversational queries, set `GROQ_API_KEY` in the backend environment before starting the API. Only chat requires a key.

ShadePath uses a bundled street network and dated heat data. The example routes and simulation layers describe modelled conditions. They cannot tell you whether a walk is safe today.

## Code and data

| Directory | Contents |
| --- | --- |
| [Frontend](src/frontend/) | React, TypeScript, Vite, Three.js and GeoTIFF rendering |
| [Backend](src/backend/README.md) | FastAPI, analysis endpoints, ShadePath and local test instructions |
| [Routing](src/backend/services/routing.py) | NetworkX street graph and raster-based route calculations |
| [SOLWEIG outputs](src/backend/data/pet/) | Hourly UTCI rasters used by the source viewer |
| [Simulation code](solweig_gpu/) | GPU implementation of SOLWEIG |

[MIT License](LICENSE)
