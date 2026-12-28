import * as T from "three";
import { units } from "../../hangar/units";
import { createSkin } from "./CarrierSkin";

export interface CarrierFrame {
  time: number; // simulator seconds
  distance: number; // accumulated travel in grid cells
  speed: number; // cells per second
  phase: "empty" | "pickup" | "carry" | "deliver";
  progress: number;
  cameraDistance: number;
  selected?: boolean;
  reducedMotion?: boolean;
  cargoColor?: string;
}
export interface CarrierRig {
  root: T.Group;
  update(frame: CarrierFrame): void;
  dispose(): void;
}

const { smoothstep, lerp, clamp } = T.MathUtils;
const SIZE = 0.186;

// All posing is a function of simulation state. A paused or scrubbed run
// must show the same hand position regardless of the display refresh rate.
export function createCarrierRig(model: number): CarrierRig {
  const root = new T.Group();
  root.name = units[model].name;
  root.scale.setScalar(SIZE);
  const swift = model === 1,
    scout = model === 2,
    dock = model === 3;
  let skin: ReturnType<typeof createSkin> | undefined;
  let lastColor = "";
  const wristContact = new T.Vector3();

  function update(frame: CarrierFrame) {
    // Allocate GPU resources on first frame only, after the React commit.
    const rig = (skin ??= createSkin(model, root));
    rig.setDetail(frame.cameraDistance, !!frame.selected);
    const { torso, head, legs, arms, wrists, cargo } = rig;
    const still = !!frame.reducedMotion;
    const t = still ? 0 : frame.time;
    const p = still ? +(frame.progress >= 0.5) : clamp(frame.progress, 0, 1);
    const pickup = frame.phase === "pickup",
      delivery = frame.phase === "deliver";
    const carrying = frame.phase === "carry";
    const reach = pickup
      ? smoothstep(p, 0, 0.35)
      : delivery
        ? 1 - smoothstep(p, 0.68, 0.98)
        : +carrying;
    const grasp = pickup
      ? smoothstep(p, 0.32, 0.47)
      : delivery
        ? 1 - smoothstep(p, 0.53, 0.68)
        : +carrying;
    const lift = pickup
      ? smoothstep(p, 0.47, 0.94)
      : delivery
        ? 1 - smoothstep(p, 0.05, 0.53)
        : +carrying;
    const low = pickup ? reach - lift : 0;
    const high = delivery ? reach - lift : 0;
    const stride = still ? 0 : smoothstep(Math.abs(frame.speed), 0, 0.55);
    const gait = (frame.distance * 2 * Math.PI) / (swift ? 0.79 : 0.96);
    const step = Math.sin(gait) * stride;
    const idle = Math.sin(t * 1.76);
    const boost = swift ? stride * (1 - reach * 0.32) : 0;

    torso.position.y =
      2.28 +
      idle * (scout ? 0.115 : 0.027) -
      low * (dock ? 0.05 : 0.19) +
      high * 0.12 +
      boost * 0.35 +
      Math.abs(step) * (dock || scout ? 0 : 0.065);
    torso.rotation.set(
      (swift ? 0.125 : 0.04) * (1 - reach) +
        stride * 0.055 +
        low * 0.35 +
        high * 0.21,
      -0.048 * step * (1 - reach),
      scout ? -0.05 * step : 0,
    );
    head.rotation.y = Math.sin(t * 0.83) * 0.17 * (1 - reach);
    head.rotation.x =
      0.065 + idle * 0.025 + low * 0.33 + lift * 0.16 - high * 0.085;
    rig.sensor.rotation.y = Math.sin(t * 1.42) * 1.3 * (1 - reach);
    for (let j = 0; j < 2; j++) {
      const s = 2 * j - 1;
      const leg = legs[j];
      if (leg) {
        leg.position.z = -s * 0.19 * (1 - stride) + s * step * 0.91;
        leg.position.y =
          Math.max(0, s * Math.cos(gait)) * stride * 0.36 + boost * 0.43;
        leg.rotation.x = s * step * 0.082;
      }
      const arm = arms[j],
        wrist = wrists[j];
      // The scout's telescoping forearms extend below the sensor pods.
      arm.scale.y = lerp(scout ? 0.61 : swift ? 0.92 : 1, 1, reach);
      const resting = swift ? 0.02 : -0.13;
      arm.rotation.x =
        lerp(resting + s * step * 0.28 + idle * 0.024, -0.43, reach) -
        low * 0.56 -
        high * 0.98;
      arm.rotation.z = s * (lerp(0.19, 0.09, reach) + 0.09 * (reach - grasp));
      wrist.rotation.x = lerp(-0.51, -1.19, reach) + low * 0.67 + high * 0.31;
      wrist.rotation.z = -s * lerp(0.31, 0.08, reach);
      const jet = rig.jets[j];
      jet.rotation.z = s * 0.22;
      const radius = boost > 0 ? 0.9 : 0;
      jet.scale.set(radius, boost * (1 + 0.13 * Math.sin(t * 47)), radius);
      if (scout) rig.fans[j].rotation.y = s * t * 10;
    }
    for (const wheel of rig.tracks)
      wheel.rotation.x = still ? 0 : frame.distance / (SIZE * 0.426);
    for (let n = 0; n < rig.fingers.length; n++) {
      const finger = rig.fingers[n];
      if (dock) finger.rotation.x = (n % 2 ? -1 : 1) * (0.51 - 0.59 * grasp);
      else finger.rotation.z = (n < 3 ? -1 : 1) * (0.11 + 0.58 * grasp);
    }

    cargo.visible =
      carrying || (pickup && p > 0.015) || (delivery && p < 0.985);
    if (!cargo.visible) return;
    const color = frame.cargoColor || units[model].color;
    if (color !== lastColor) {
      rig.band.color.set(color);
      lastColor = color;
    }
    // Keep the crate level between the grippers. Evaluate the contact in
    // local space to avoid feeding the camera, heading or grid scale back in.
    wristContact.set(0, dock ? -2.17 : -1.92, 0);
    for (const part of rig.gripChain)
      wristContact
        .multiply(part.scale)
        .applyQuaternion(part.quaternion)
        .add(part.position);
    const transfer = pickup
      ? smoothstep(p, 0.06, 0.34)
      : delivery
        ? 1 - smoothstep(p, 0.64, 0.94)
        : 1;
    const arrival = pickup
      ? smoothstep(p, 0, 0.18)
      : delivery
        ? 1 - smoothstep(p, 0.81, 1)
        : 1;
    cargo.position.set(
      0,
      lerp(pickup ? 1.72 : 4.51, wristContact.y, transfer),
      lerp(4.21, wristContact.z, transfer),
    );
    cargo.scale.set(
      (swift ? 0.69 : dock ? 0.65 : scout ? 0.84 : 0.78) * arrival,
      0.84 * arrival,
      0.92 * arrival,
    );
  }
  return {
    root,
    update,
    dispose() {
      skin?.dispose();
      skin = undefined;
      lastColor = "";
    },
  };
}
