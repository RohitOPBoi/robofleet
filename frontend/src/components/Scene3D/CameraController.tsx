/**
 * CameraController: High-performance camera management for RoboFleet 3D.
 * Supports: Orbit, Top Isometric, Follow AMR, Stations Preset, Dispatch Preset,
 * and Cinematic Tour with automated alert cuts, manual interruption handling,
 * keyboard controls, and reduced-motion adaptation.
 */

import React, { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { setStore, useStore } from "../../store/useStore";

interface Waypoint {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  duration: number; // seconds
}

const CAMERA_MODES: Array<
  "orbit" | "isometric" | "follow" | "stations" | "dispatch" | "cinematic"
> = ["orbit", "isometric", "follow", "stations", "dispatch", "cinematic"];

const LIGHTING_PRESETS: Array<"daylight" | "warm_evening" | "night_ops"> = [
  "daylight",
  "warm_evening",
  "night_ops",
];

export const CameraController: React.FC = () => {
  const { camera, size } = useThree();
  const controlsRef = useRef<any>(null);

  const {
    cameraMode,
    lightingPreset,
    selectedRobotId,
    robots,
    alerts,
    staticWorld,
  } = useStore();

  const layout = staticWorld?.layout;
  const storeWidth = layout?.width ?? 28;
  const storeHeight = layout?.height ?? 20;
  const centerX = (storeWidth - 1) / 2;
  const centerZ = (storeHeight - 1) / 2;

  const stations = (
    layout as { stations?: { pos: { x: number; y: number } }[] }
  )?.stations;
  const dispatch = (layout as { dispatch_cells?: { x: number; y: number }[] })
    ?.dispatch_cells;
  const bay = dispatch?.[0] ?? { x: 4, y: storeHeight - 2 };
  const desk = stations?.[Math.floor(stations.length / 2)]?.pos ?? {
    x: centerX,
    y: storeHeight - 2,
  };

  // Waypoints for Cinematic Tour
  const waypoints = React.useMemo<Waypoint[]>(
    () => [
      {
        pos: new THREE.Vector3(centerX - 10, 14, centerZ + 12),
        target: new THREE.Vector3(centerX, 0, centerZ),
        duration: 6,
      },
      {
        pos: new THREE.Vector3(12, 4.5, 4),
        target: new THREE.Vector3(12, 0.5, 12),
        duration: 7,
      },
      {
        pos: new THREE.Vector3(desk.x, 6, desk.y + 4),
        target: new THREE.Vector3(desk.x, 0.5, desk.y),
        duration: 6,
      },
      {
        pos: new THREE.Vector3(bay.x + 3, 4.5, bay.y + 3),
        target: new THREE.Vector3(bay.x, 0.5, bay.y),
        duration: 6,
      },
    ],
    [centerX, centerZ, desk.x, desk.y, bay.x, bay.y],
  );

  const tourIndex = useRef(0);
  const tourProgress = useRef(0);
  const alertCutTimer = useRef<number | null>(null);
  const lastHandledAlertId = useRef<string | null>(null);

  // Smooth lerp targets
  const currentLookAt = useRef(new THREE.Vector3(centerX, 0, centerZ));

  const destination = useRef<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
  } | null>(null);
  const dragging = useRef(false);
  const initial = useRef(true);
  const [reset, reframe] = React.useReducer((n) => n + 1, 0);
  useEffect(() => {
    destination.current = null;
    if (
      dragging.current ||
      cameraMode === "follow" ||
      cameraMode === "cinematic"
    )
      return;
    const aspect = size.width / Math.max(1, size.height);
    const distance = Math.max(
      storeHeight * 1.81,
      (storeWidth * 1.7) / Math.max(0.22, aspect),
    );
    const target = new THREE.Vector3(
      centerX,
      -Math.min(2.7, aspect * 1.72),
      centerZ,
    );
    const pos = new THREE.Vector3(-0.38, 0.97, 1)
      .normalize()
      .multiplyScalar(distance)
      .add(target);
    if (cameraMode === "isometric")
      pos
        .set(1, 1.55, 1)
        .normalize()
        .multiplyScalar(distance * 1.11)
        .add(target);
    if (cameraMode === "stations") {
      pos.set(desk.x, 6.5, desk.y + 5);
      target.set(desk.x, 0.5, desk.y);
    }
    if (cameraMode === "dispatch") {
      pos.set(bay.x, 5, bay.y + 4);
      target.set(bay.x, 0.5, bay.y);
    }
    if (initial.current) {
      camera.position.copy(pos);
      currentLookAt.current.copy(target);
      controlsRef.current?.target.copy(target);
      camera.lookAt(target);
      initial.current = false;
    } else destination.current = { pos, target };
  }, [
    cameraMode,
    centerX,
    centerZ,
    camera,
    size.width,
    size.height,
    storeWidth,
    storeHeight,
    reset,
    desk.x,
    desk.y,
    bay.x,
    bay.y,
  ]);

  // Global Keyboard camera controls (C: cycle cameras, L: cycle lighting, R: reset, Arrows: pan)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      if (e.code === "KeyC") {
        e.preventDefault();
        const nextIdx =
          (CAMERA_MODES.indexOf(cameraMode) + 1) % CAMERA_MODES.length;
        setStore({ cameraMode: CAMERA_MODES[nextIdx] });
      } else if (e.code === "KeyL") {
        e.preventDefault();
        const nextIdx =
          (LIGHTING_PRESETS.indexOf(lightingPreset) + 1) %
          LIGHTING_PRESETS.length;
        setStore({ lightingPreset: LIGHTING_PRESETS[nextIdx] });
      } else if (e.code === "KeyR") {
        e.preventDefault();
        reframe();
        setStore({ cameraMode: "orbit" });
      } else if (cameraMode === "orbit" && controlsRef.current) {
        const panStep = 1.0;
        if (e.key === "ArrowLeft") {
          camera.position.x -= panStep;
          controlsRef.current.target.x -= panStep;
        } else if (e.key === "ArrowRight") {
          camera.position.x += panStep;
          controlsRef.current.target.x += panStep;
        } else if (e.key === "ArrowUp") {
          camera.position.z -= panStep;
          controlsRef.current.target.z -= panStep;
        } else if (e.key === "ArrowDown") {
          camera.position.z += panStep;
          controlsRef.current.target.z += panStep;
        }
      }
    };

    const resetCamera = () => {
      reframe();
      setStore({ cameraMode: "orbit" });
    };
    window.addEventListener("reset-camera", resetCamera);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("reset-camera", resetCamera);
    };
  }, [cameraMode, lightingPreset, centerX, centerZ, camera]);

  // Frame loop camera update
  useFrame((_, delta) => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const goal = destination.current;
    if (goal) {
      const t = prefersReducedMotion ? 1 : 1 - Math.exp(-delta * 8);
      camera.position.lerp(goal.pos, t);
      currentLookAt.current.lerp(goal.target, t);
      controlsRef.current?.target.copy(currentLookAt.current);
      camera.lookAt(currentLookAt.current);
      if (
        camera.position.distanceToSquared(goal.pos) < 0.00001 &&
        currentLookAt.current.distanceToSquared(goal.target) < 0.00001
      )
        destination.current = null;
      return;
    }
    if (cameraMode === "orbit" && controlsRef.current)
      currentLookAt.current.copy(controlsRef.current.target);
    // 1. Follow Selected Robot Camera Mode
    if (cameraMode === "follow" && selectedRobotId && robots[selectedRobotId]) {
      const r = robots[selectedRobotId];
      let rx = r.coord?.x ?? 0;
      let rz = r.coord?.y ?? 0;
      if (r.motion?.from_coord && r.motion?.to_coord) {
        const prog = Math.max(0, Math.min(1, r.motion.progress ?? 0));
        rx =
          r.motion.from_coord.x +
          (r.motion.to_coord.x - r.motion.from_coord.x) * prog;
        rz =
          r.motion.from_coord.y +
          (r.motion.to_coord.y - r.motion.from_coord.y) * prog;
      }

      // Three-quarter view keeps the working grippers visible at both ends.
      const angle = (r.heading_deg * Math.PI) / 180 + 0.84;
      const targetPos = new THREE.Vector3(
        rx + Math.cos(angle) * 2.45,
        1.83,
        rz + Math.sin(angle) * 2.45,
      );
      const targetLookAt = new THREE.Vector3(
        rx,
        size.width <= 740 ? 0.09 : 0.57,
        rz,
      );
      if (size.width > 740) {
        targetLookAt.x += Math.sin(angle) * 0.61;
        targetLookAt.z -= Math.cos(angle) * 0.61;
      }

      if (prefersReducedMotion) {
        camera.position.copy(targetPos);
        currentLookAt.current.copy(targetLookAt);
      } else {
        camera.position.lerp(targetPos, 1 - Math.exp(-delta * 6.0));
        currentLookAt.current.lerp(targetLookAt, 1 - Math.exp(-delta * 8.0));
      }
      camera.lookAt(currentLookAt.current);

      if (controlsRef.current) {
        controlsRef.current.target.copy(currentLookAt.current);
      }
      return;
    }

    // 2. Cinematic Tour Camera Mode
    if (cameraMode === "cinematic") {
      // Check for incoming uncleared critical or warn alerts
      const activeAlert = alerts.find((a) => !a.cleared && a.coord);
      if (
        activeAlert &&
        activeAlert.id !== lastHandledAlertId.current &&
        alertCutTimer.current === null
      ) {
        lastHandledAlertId.current = activeAlert.id;
        alertCutTimer.current = 4.0; // dwell for 4 seconds on alert
      }

      if (alertCutTimer.current !== null && alertCutTimer.current > 0) {
        alertCutTimer.current -= delta;
        if (activeAlert?.coord) {
          const ax = activeAlert.coord.x;
          const az = activeAlert.coord.y;
          const alertCamPos = new THREE.Vector3(ax - 2.5, 4.0, az + 3.0);
          const alertTarget = new THREE.Vector3(ax, 0.5, az);

          if (prefersReducedMotion) {
            camera.position.copy(alertCamPos);
            currentLookAt.current.copy(alertTarget);
          } else {
            camera.position.lerp(alertCamPos, 1 - Math.exp(-delta * 2.5));
            currentLookAt.current.lerp(alertTarget, 1 - Math.exp(-delta * 3.0));
          }
          camera.lookAt(currentLookAt.current);
          return;
        }
      } else {
        alertCutTimer.current = null;
      }

      // Loop through waypoints
      const pts = waypoints;
      const curr = pts[tourIndex.current];
      const next = pts[(tourIndex.current + 1) % pts.length];

      tourProgress.current += delta / curr.duration;
      if (tourProgress.current >= 1.0) {
        tourProgress.current = 0;
        tourIndex.current = (tourIndex.current + 1) % pts.length;
      }

      // Smooth cosine easing
      const t = 0.5 - 0.5 * Math.cos(tourProgress.current * Math.PI);
      const interpolatedPos = new THREE.Vector3().lerpVectors(
        curr.pos,
        next.pos,
        t,
      );
      const interpolatedTarget = new THREE.Vector3().lerpVectors(
        curr.target,
        next.target,
        t,
      );

      if (prefersReducedMotion) {
        camera.position.copy(interpolatedPos);
        currentLookAt.current.copy(interpolatedTarget);
      } else {
        camera.position.lerp(interpolatedPos, 1 - Math.exp(-delta * 2.0));
        currentLookAt.current.lerp(
          interpolatedTarget,
          1 - Math.exp(-delta * 2.5),
        );
      }
      camera.lookAt(currentLookAt.current);

      if (controlsRef.current) {
        controlsRef.current.target.copy(currentLookAt.current);
      }
    }
  });

  // Manual drag in cinematic mode or chase mode switches back to orbit
  const handleStartInteraction = () => {
    dragging.current = true;
    destination.current = null;
    if (cameraMode === "cinematic" || cameraMode === "follow") {
      setStore({ cameraMode: "orbit" });
    }
  };

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={1.45}
      maxDistance={230}
      onEnd={() => {
        dragging.current = false;
      }}
      maxPolarAngle={Math.PI / 2.05} // Do not dip below ground plane
      onStart={handleStartInteraction}
    />
  );
};
