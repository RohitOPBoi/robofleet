# RoboFleet

Design a warehouse, follow six working robots and see how new orders move from the shelves to dispatch.

![Atlas in the RoboFleet hangar](docs/hangar.png)

The hangar introduces the fleet. The live floor below shows the robots handling orders in the editable warehouse.

![Live RoboFleet command centre](docs/command-centre.png)

![Command centre and order journey preview](docs/command-centre.gif)

[Explore the hangar locally](http://127.0.0.1:8190/) · [Open the command centre](http://127.0.0.1:8190/#app)

Both links use the server below. The [Pages workflow](.github/workflows/pages.yml) publishes a recorded demo once GitHub Pages is enabled for Actions.

## What you can do

- Choose a unit, rotate its model and test its mechanism. Switch to **Fleet floor** to see the team at work.
- Follow Atlas, Vesper, Echo and Forge as they collect bins, deliver them to picking stations and return them to storage. Each robot has a unique fleet ID.
- Open **Layout** to change rack rows and aisle widths, draw corners, or erase obstructions. Applying a validated layout starts a new run for all connected operators.
- Pause the simulation, block an aisle or inject a fault to inspect a bottleneck.
- Review suggested interventions before approving them.

```mermaid
flowchart LR
  A[Scenario and orders] --> B[Assign picks] --> C[Reserve routes]
  C --> D[Move robots] --> E[Pack orders]
  D --> F[Stream fleet state] --> G[Command centre]
  G -->|Operator controls| C
```

## In the command centre

The live floor runs continuously. The order journey follows each order from receipt through retrieval, picking, packing and dispatch. Open an order to inspect its products, quantities, assigned robots, tote and elapsed time. Search by order, product or tote, or filter the list to active, delivered or at-risk orders.

The layout editor changes aisles, racks, corners and obstacles. Preview validates a proposed layout before applying it. Robots receive the revised walkable map and plan routes around occupied cells. The smaller fleet shares work across randomized incoming orders.

The animation above cycles through the live floor and order panel. It is a visual preview. Run the local server to interact with the simulation.

## Quickstart

From the repository root in PowerShell 7, use Python 3.12 or newer, uv, Node.js and npm.

```powershell
uv sync --frozen --extra dev
npm --prefix frontend ci
npm --prefix frontend run build
uv run python -m robofleet.cli serve --host 127.0.0.1 --port 8190
```

Open the command centre on the same local server. The default loopback server accepts commands from its own page without a token. To require authentication even on loopback, set `ROBOFLEET_TOKEN` before starting the server. Other network bindings require a configured token for commands. Never put credentials in URLs or frontend builds.

## Live runs

The server defaults to [live.yaml](scenarios/live.yaml). Six robots start with four randomized orders. Further orders arrive at random intervals averaging 185 per simulated hour. A live restart generates a new demand seed. The [standard scenario](scenarios/standard.yaml) remains available with its 20 robots and fixed seed via `--scenario standard`.

Layout edits last for the server session, including simulation restarts. A server restart reloads the scenario file. Read the [editor guide](docs/UI.md) before changing a shared floor.

<details>
<summary>Tests and demo data</summary>

Build the frontend first. Install Chromium with `uv run --extra dev python -m playwright install chromium`, then run `uv run --extra dev python -m pytest -q`.

The hangar demonstrates the four models independently. In the live warehouse, the models share one routing and handling system. Their different appearances do not affect task eligibility. The static build uses `VITE_STATIC_DEMO=true` and opens a read-only replay. [The sample](frontend/src/shift.json) contains selected fields from standard-scenario WebSocket snapshots. Each robot row holds its ID, column, row, state and battery percentage rounded to one decimal place.

</details>

## Project layout

- [Backend](backend/src/robofleet/) contains the simulator, planners, API and CLI.
- [Frontend](frontend/src/) contains the React 18 hangar and Three.js command centre.
- [Scenarios](scenarios/), [rules](rules/) and [prompts](prompts/) supply runtime inputs.
- [Contracts](contracts/) contains schemas and example payloads. See the [architecture guide](docs/ARCHITECTURE.md) and [API reference](docs/API.md).

## Limitations

Only the local server runs the simulation. Keep it on a trusted network because telemetry is readable without a control token. The simulation cannot establish physical robot safety or real delivery times.

## Credits and licence

Copyright © 2026 RoboFleet Contributors. Retain the copyright notice as required by the [RoboFleet Open Source License](LICENSE). See [third-party credits](docs/THIRD_PARTY.md). The interface uses Anton, Manrope and Nunito Sans through Fontsource.
