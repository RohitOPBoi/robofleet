import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import * as THREE from "three";
import { setStore, useStore } from "../../store/useStore";
import {
  modelIndex,
  loadState,
  position,
  cargoColor,
  identity,
  product,
  type FleetRobot,
} from "../../store/robotActivity";
import { createCarrierRig } from "./CarrierRig";

interface Props {
  robot: FleetRobot;
  selected: boolean;
  warning?: string;
  time: number;
  showPath: boolean;
  color: string;
}
const radians = (degrees: number) => Math.PI / 2 - (degrees * Math.PI) / 180;

function Carrier({ robot, selected, warning, time, showPath, color }: Props) {
  const model = modelIndex(robot.id);
  const rig = useMemo(() => createCarrierRig(model), [model]);
  useEffect(() => () => rig.dispose(), [rig]);
  const body = useRef<THREE.Group>(null);
  const target = position(robot);
  const state = loadState(robot);
  const travel = useRef({
    distance: 0,
    time,
    x: target.x,
    z: target.y,
    yaw: radians(robot.heading_deg),
    phase: state.phase,
    progress: state.progress,
  });
  const preference = useMemo(
    () => matchMedia("(prefers-reduced-motion: reduce)"),
    [],
  );
  useFrame(({ camera }, dt) => {
    const group = body.current;
    if (!group) return;
    const prev = travel.current;
    const jump =
      time < prev.time ||
      time - prev.time > 1 ||
      Math.hypot(target.x - prev.x, target.y - prev.z) > 1.5;
    const snap = jump || preference.matches;
    const k = snap ? 1 : 1 - Math.exp(-dt * 23);
    const dx = (target.x - prev.x) * k,
      dz = (target.y - prev.z) * k;
    prev.x += dx;
    prev.z += dz;
    if (!jump) prev.distance += Math.hypot(dx, dz);
    const angle = radians(robot.heading_deg) - prev.yaw;
    prev.yaw +=
      Math.atan2(Math.sin(angle), Math.cos(angle)) *
      (snap ? 1 : 1 - Math.exp(-dt * 13));
    group.position.set(prev.x, 0, prev.z);
    group.rotation.y = prev.yaw;
    prev.progress =
      prev.phase === state.phase && !snap
        ? THREE.MathUtils.lerp(prev.progress, state.progress, k)
        : state.progress;
    prev.phase = state.phase;
    prev.time = time;
    rig.update({
      time: time + model * 0.62,
      distance: prev.distance,
      speed: jump ? 0 : Math.hypot(dx, dz) / Math.max(0.001, dt),
      phase: state.phase,
      progress: prev.progress,
      selected,
      cargoColor: color,
      cameraDistance: camera.position.distanceTo(group.position),
      reducedMotion: preference.matches,
    });
  });
  const route = robot.activity?.route;
  return (
    <>
      <group
        ref={body}
        onClick={(e) => {
          e.stopPropagation();
          if (e.delta > 5) return;
          setStore({
            selectedRobotId: selected ? null : robot.id,
            cameraMode: selected ? "orbit" : "follow",
          });
        }}
      >
        <primitive object={rig.root} dispose={null} />
        <mesh rotation-x={-Math.PI / 2} position-y={0.024}>
          <circleGeometry args={[0.42, 22]} />
          <meshBasicMaterial
            transparent
            opacity={0.19}
            depthWrite={false}
            color="#211e17"
          />
        </mesh>
        {(selected || warning) && (
          <mesh rotation-x={-Math.PI / 2} position-y={0.032}>
            <ringGeometry args={[0.51, 0.56, 40]} />
            <meshBasicMaterial
              color={warning ? "#d73721" : identity(robot.id).color}
            />
          </mesh>
        )}
        {warning && (
          <mesh position-y={1.27}>
            <sphereGeometry args={[0.085, 12, 8]} />
            <meshBasicMaterial
              color={warning === "CRITICAL" ? "#f02e15" : "#ffb91b"}
            />
          </mesh>
        )}
      </group>
      {showPath && route?.length ? (
        <Line
          points={[
            [target.x, 0.055, target.y],
            ...route.map((c) => [c.x, 0.055, c.y] as [number, number, number]),
          ]}
          color={identity(robot.id).color}
          transparent
          opacity={selected ? 0.98 : 0.52}
          lineWidth={selected ? 3 : 1.7}
          dashed
          dashSize={0.25}
          gapSize={0.13}
        />
      ) : null}
    </>
  );
}

export function Robots3D() {
  const {
    robots,
    selectedRobotId,
    show3DPaths,
    alerts,
    activeFaults,
    simTimeMs,
    staticWorld,
  } = useStore();
  const warnings = new Map<string, string>();
  for (const a of alerts)
    if (!a.cleared && a.entity_id) warnings.set(a.entity_id, a.severity);
  for (const f of activeFaults)
    if (f.target_id) warnings.set(f.target_id, "CRITICAL");
  return (
    <group>
      {Object.values(robots).map((r) => (
        <Carrier
          robot={r}
          key={r.id}
          time={simTimeMs / 1000}
          color={cargoColor(product(staticWorld, r)?.category)}
          warning={warnings.get(r.id) ?? r.fault_code ?? undefined}
          selected={r.id === selectedRobotId}
          showPath={
            show3DPaths && (!selectedRobotId || selectedRobotId === r.id)
          }
        />
      ))}
    </group>
  );
}
