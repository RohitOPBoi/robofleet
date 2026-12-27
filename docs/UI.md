# Interface guide

The story at the root is a self-contained illustration. Its route search and shift clock are independent of the simulator. Open `#app` on the local server to use the command centre.

The live workspace mounts `App.tsx`. The shared store in `frontend/src/store/useStore.ts` consumes the initial snapshot and WebSocket updates. Components subscribe to that store. The sidebar and workspace switch in App control which views mount. The registry supplies metadata for tooling.

- Use the order drawer to select an order and the map to inspect a robot.
- Switch between the canvas, [Three.js scene](UI3D.md) and split view.
- Open Environment Disclosure to inspect the active simulation adapters.
- Set the control token in the header before using commands. Reloading forgets the token, theme and view selection.
- See [supervisor commands](SUPERVISOR.md) and [failure recovery](RESILIENCE.md).
