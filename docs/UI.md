# Interface guide

The hangar at the root shows four concept models. Drag a model to rotate it or focus the canvas and use the arrow keys. Outside the canvas the arrows switch units. Escape resets the view. Select Fleet floor to see all four stations. The illustration runs independently of the simulator. Open `#app` on the local server to use the command centre.

The live workspace mounts `App.tsx`. The shared store in `frontend/src/store/useStore.ts` consumes the initial snapshot and WebSocket updates. Components subscribe to that store. The sidebar and workspace switch in App control which views mount. The registry supplies metadata for tooling.

- The live floor opens in 3D. Search the Fleet panel by ID or state and select a robot to follow it. Press Escape to clear the selection. Drag to orbit or press R to reset the camera.
- Open Order journey using the package icon. Search by product, order, tote or robot ID. Expand a card for the timeline, assigned robots, picked quantities and any delay breakdown.
- Switch between the canvas, [Three.js scene](UI3D.md) and split view.
- Open Environment Disclosure to inspect the active simulation adapters.
- The local CLI server accepts commands directly from its own loopback page. A key appears only on servers configured for token access.
- See [supervisor commands](SUPERVISOR.md) and [failure recovery](RESILIENCE.md).

## Edit the warehouse

1. Open **Layout**. The live simulation keeps running while you edit a draft.
2. Adjust width, height, rack rows, rack length and aisle width. Adding a rack row can increase the height. Reducing the height or widening aisles can reduce the number of rows that fit.
3. Select **Rack**, **Wall** or **Erase**. Drag across the grid to paint a line, turn a corner or open a passage. You can also focus the grid, move with the arrow keys and press Space. The perimeter, service points, parking bays and station queues stay reserved.
4. Use Undo and Redo to revise the draft. Choose **Apply layout**, then **Start new run**. Unreachable shelves and disconnected paths block the change. A valid layout replaces the current run on every connected screen and rebuilds stock locations, robot assignments and routes.

Edits persist in the running server until it exits. Switching away from the editor discards an unapplied draft. Painted layouts allow travel in both directions to avoid trapping robots behind a new wall. Temporary aisle closures are also available in the 2D map without replacing the floor.
