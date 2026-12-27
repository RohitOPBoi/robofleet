# RoboFleet

Guide a picker through a miniature dark store, then take control of a simulated warehouse fleet.

![The Ten-Minute Night Shift with a clay picker and a glowing aisle](docs/night-shift.png)

[Play the night shift locally](http://127.0.0.1:8190/) · [Open the command centre](http://127.0.0.1:8190/#app)

Both links use the server below. The [Pages workflow](.github/workflows/pages.yml) publishes a recorded demo once GitHub Pages is enabled for Actions.

## What you can do

- Drop a crate on the mint route to see a detour. With a keyboard, focus **Drop a crate**, choose a tile with the arrow keys and press Enter. Escape removes the crate.
- Watch simulated robots pick orders and deliver them to packing stations in 2D or 3D.
- Pause the simulation, block an aisle or inject a fault to inspect a bottleneck.
- Review suggested interventions before approving them.

```mermaid
flowchart LR
  A[Scenario and orders] --> B[Assign picks] --> C[Reserve routes]
  C --> D[Move robots] --> E[Pack orders]
  D --> F[Stream fleet state] --> G[Command centre]
  G -->|Operator controls| C
```

## Quickstart

From the repository root in PowerShell, use Python 3.12 or newer, uv, Node.js and npm.

```powershell
uv sync --frozen --extra dev
npm --prefix frontend ci
npm --prefix frontend run build
$env:ROBOFLEET_TOKEN = [guid]::NewGuid().ToString("N")
uv run python -m robofleet.cli serve --host 127.0.0.1 --port 8190
```

The server reads the token from its environment. To use a private token you already have, set it in place of the generated value. Choose **Set token** in the command centre and enter that same value. Reloading or leaving the console forgets it. Never put it in a URL or frontend build.

<details>
<summary>Tests and demo data</summary>

Build the frontend first. Install Chromium with `uv run python -m playwright install chromium`, then run `uv run python -m pytest -q`.

The story has its own illustrative aisle search. Its countdown follows scroll position. The static build uses `VITE_STATIC_DEMO=true` and opens a read-only replay. [The sample](frontend/src/shift.json) contains selected fields from standard-scenario WebSocket snapshots. Each robot row holds its ID, column, row, state and battery percentage rounded to one decimal place.

</details>

## Project layout

- [Backend](backend/src/robofleet/) contains the simulator, planners, API and CLI.
- [Frontend](frontend/src/) contains the React 18 story and Three.js command centre.
- [Scenarios](scenarios/), [rules](rules/) and [prompts](prompts/) supply runtime inputs.
- [Contracts](contracts/) contains schemas and example payloads. See the [architecture guide](docs/ARCHITECTURE.md) and [API reference](docs/API.md).

## Limitations

Only the local server runs the simulation. Keep it on a trusted network because telemetry is readable without a control token. The simulation cannot establish physical robot safety or real delivery times.

## Credits and licence

Copyright © 2026 RoboFleet Contributors. Retain the copyright notice as required by the [RoboFleet Open Source License](LICENSE). See [third-party credits](docs/THIRD_PARTY.md). The interface uses Fredoka and Nunito Sans through Fontsource.
