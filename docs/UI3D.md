# Live warehouse rendering

## From simulator to screen

The server sends the layout and product catalogue in a `static_world` frame followed by a `snapshot`. Updates include the full fleet and order collections. The React external store in `frontend/src/store/useStore.ts` normalizes these frames for both maps and the order board. Layout replacement sends a new world and snapshot on the same connection.

Each active robot exposes its assignment through `ext.activity`. This includes the task, product, order IDs, station, destination, planned route and handling ticks. A route is a plan. The safety guard still checks each movement against other robots and blocked cells.

## Robot models and handling

The hangar and warehouse share `hangar/Workshop.ts`. The warehouse renderer in `components/Scene3D` uses three layers.

- `CarrierSkin.ts` combines parts into shared meshes with articulated joints. Distant units use lighter geometry. A close inspection restores the detailed surfaces and markings.
- `CarrierRig.ts` poses the head, arms, grippers and drive system. Travel distance drives the stride or tracks. Handling progress drives the reach, grasp, lift and release.
- `Robots3D.tsx` interpolates the latest motion and draws the planned route. The robot ID selects a stable model. The product category sets the accent on the bin.

The warehouse simulates goods-to-person picking. A robot takes a bin to the station, where the system verifies the product and quantity. The robot returns the bin to its shelf. Packing and rider handover are separate stages.

## Inspect a run

Select a robot on the floor or in the Fleet panel. The camera follows from a three-quarter angle and nearby racks cut away to reveal the grippers. Escape clears selection. Drag to orbit and press R to reframe the warehouse.

Press C to cycle through the camera modes or use Orbit, Iso, Chase, Stations, Dispatch and Tour. The station and dispatch views follow the loaded layout. Press L to change lighting. Display options also include the planned routes, mini-map and performance diagnostics.

The scene respects reduced motion when posing robots and switching views. If WebGL 2 is unavailable at startup, the live 2D map remains available.
