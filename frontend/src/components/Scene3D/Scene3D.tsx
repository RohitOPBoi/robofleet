/**
 * Scene3D: Master WebGL 3D Digital Twin container for RoboFleet.
 * Integrates procedural racks, stations, AMRs, dynamic cameras, alert beacons,
 * performance diagnostics, 2D radar mini-map, and graceful WebGL2 fallback.
 */

import React, { useState, useEffect } from "react";
import { Canvas } from "@react-three/fiber";
import { Scan, Mouse } from "lucide-react";
import { CanvasMap } from "../CanvasMap";
import { useStore } from "../../store/useStore";
import { CameraController } from "./CameraController";
import { CameraHUD } from "./CameraHUD";
import { DiagnosticsOverlay } from "./DiagnosticsOverlay";
import { Environment3D } from "./Environment3D";
import { QualityController } from "./QualityController";
import { Racks3D } from "./Racks3D";
import { Robots3D } from "./Robots3D";
import { Stations3D } from "./Stations3D";
import { AlertBeacons3D } from "./AlertBeacons3D";
import { MiniMap2D } from "./MiniMap2D";

// WebGL2 support detection
function checkWebGL2(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGL2RenderingContext && canvas.getContext("webgl2"),
    );
  } catch {
    return false;
  }
}

export const Scene3D: React.FC = () => {
  const holder = React.useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) =>
      setVisible(entry.isIntersecting),
    );
    if (holder.current) observer.observe(holder.current);
    return () => observer.disconnect();
  }, []);
  const [hasWebGL] = useState(checkWebGL2);
  const { staticWorld, selectedRobotId, isReplayMode, showMiniMap } =
    useStore();

  if (!hasWebGL) {
    return (
      <div className="relative w-full h-full">
        <CanvasMap />
        <p className="cc-fallback">
          WebGL unavailable. Showing the live 2D map.
        </p>
      </div>
    );
  }

  const width = staticWorld?.layout.width ?? 28;
  const height = staticWorld?.layout.height ?? 20;

  return (
    <div
      ref={holder}
      className="relative flex-1 h-full w-full cc-stage overflow-hidden select-none"
    >
      {/* Three.js R3F WebGL Canvas */}
      <Canvas
        shadows="percentage"
        camera={{ position: [width / 2 - 10, 16, height / 2 + 14], fov: 45 }}
        gl={{
          powerPreference: "high-performance",
          antialias: true,
          alpha: true,
        }}
        frameloop={visible ? "always" : "never"}
        dpr={[1, 1.5]}
      >
        <Environment3D />
        <Racks3D />
        <Stations3D />
        <Robots3D />
        <AlertBeacons3D />
        <CameraController />
        <QualityController />
      </Canvas>

      {/* Camera HUD floating bar */}
      <CameraHUD />
      {!selectedRobotId && !isReplayMode && !showMiniMap && (
        <div className="cc-framing">
          <button
            aria-label="Reset camera"
            title="Reset camera (R)"
            onClick={() => window.dispatchEvent(new Event("reset-camera"))}
          >
            <Scan size={17} />
          </button>
          <span>
            <Mouse size={14} />
            Drag to orbit
          </span>
        </div>
      )}

      {/* MiniMap 2D Picture-in-Picture Radar */}
      <MiniMap2D />

      {/* Diagnostics HUD Overlay */}
      <DiagnosticsOverlay />
    </div>
  );
};

export default Scene3D;
