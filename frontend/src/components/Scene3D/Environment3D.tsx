/**
 * Environment3D: Procedural dark store environment with lighting presets,
 * instanced floor tiles, thermal zone overlays, and boundary walls.
 */

import { RoundedBox } from "@react-three/drei";
import React, { useMemo } from "react";
import * as THREE from "three";
import { useStore } from "../../store/useStore";

export const Environment3D: React.FC = () => {
  const { staticWorld, lightingPreset, activeOverlays } = useStore();
  const layout = staticWorld?.layout;

  const width = layout?.width ?? 28;
  const height = layout?.height ?? 20;

  // 1. Lighting Presets Configuration (Crisp Light Theme default)
  const lights = useMemo(() => {
    switch (lightingPreset) {
      case "warm_evening":
        return {
          ambientColor: "#FEF3C7",
          ambientIntensity: 0.75,
          sunColor: "#FDE68A",
          sunIntensity: 1.6,
          sunPos: [width - 5, 18, height + 8] as [number, number, number],
          shadowBias: -0.0005,
        };
      case "night_ops":
        return {
          ambientColor: "#1E293B",
          ambientIntensity: 0.45,
          sunColor: "#38BDF8",
          sunIntensity: 1.3,
          sunPos: [width / 2, 14, height / 2] as [number, number, number],
          shadowBias: -0.0005,
        };
      case "daylight":
      default:
        return {
          ambientColor: "#FFFFFF",
          ambientIntensity: 0.66,
          sunColor: "#FFFFFF",
          sunIntensity: 1.8,
          sunPos: [width, 27, height * 0.8] as [number, number, number],
          shadowBias: -0.0005,
        };
    }
  }, [lightingPreset, width, height]);

  // 2. Thermal Zone Floor Slabs
  const zoneSlabs = useMemo(() => {
    const cells = (layout as any)?.cells;
    if (!activeOverlays.showZones || !Array.isArray(cells)) return [];
    const list: { x: number; z: number; type: string }[] = [];

    cells.forEach((cell: any) => {
      if (cell.zone === "CHILLED" || cell.zone === "FROZEN") {
        const pos = cell.pos || cell.coord || { x: 0, y: 0 };
        list.push({ x: pos.x, z: pos.y, type: cell.zone });
      }
    });
    return list;
  }, [activeOverlays.showZones, layout]);

  // 3. Parking Bay Floor Markings
  const parkingBays: { x: number; z: number }[] = useMemo(() => {
    const list = Array.isArray((layout as any)?.parking_cells)
      ? (layout as any).parking_cells
      : [];
    return list.map((c: any) => ({
      x: Number(c.x ?? c.pos?.x ?? 0),
      z: Number(c.y ?? c.pos?.y ?? 0),
    }));
  }, [layout]);

  // Project painted aisle markings onto the deck in warehouse coordinates.
  const paint = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = width * 48;
    canvas.height = height * 48;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(48, 48);
    ctx.translate(0.5, 0.5);
    ctx.fillStyle = "#44433b";
    ctx.lineWidth = 0.055;
    ctx.strokeStyle = "#585850";
    for (const charger of layout?.chargers ?? []) {
      const at = ("pos" in charger ? charger.pos : charger) as {
        x: number;
        y: number;
      };
      ctx.save();
      ctx.translate(at.x, at.y);
      ctx.strokeRect(-0.63, -0.62, 1.26, 1.24);
      ctx.transform(1, -0.45, 0, 1, 0, 0);
      for (let i = -2; i <= 2; i++)
        ctx.fillRect(-0.91, i * 0.23 - 0.42, 0.24, 0.11);
      ctx.restore();
    }
    ctx.setLineDash([0.52, 0.34]);
    for (const y of [2.85, height - 3.85]) {
      ctx.beginPath();
      ctx.moveTo(0.1, y);
      ctx.lineTo(width - 1.1, y);
      ctx.stroke();
    }
    if (width >= 26 && height >= 18) {
      ctx.save();
      ctx.translate(width - 5.5, height - 6.1);

      ctx.font = "900 1.3px sans-serif";
      ctx.textAlign = "center";
      ctx.globalAlpha = 0.62;
      ctx.fillText("RoboFleet", 0, 0, 6.6);
      ctx.fillStyle = "#ed4a0a";
      ctx.fillRect(-3.1, 0.24, 6.2, 0.12);
      ctx.restore();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }, [width, height, layout]);
  React.useEffect(() => () => paint.dispose(), [paint]);

  return (
    <group>
      {/* Lighting Rig */}
      <ambientLight
        color={lights.ambientColor}
        intensity={lights.ambientIntensity}
      />
      <directionalLight
        position={lights.sunPos}
        color={lights.sunColor}
        intensity={lights.sunIntensity}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={0.5}
        shadow-camera-far={60}
        shadow-camera-left={-width}
        shadow-camera-right={width}
        shadow-camera-top={height}
        shadow-camera-bottom={-height}
        shadow-bias={lights.shadowBias}
      />
      <hemisphereLight args={[lights.sunColor, "#E2E8F0", 0.5]} />

      <group position={[(width - 1) / 2, 0, (height - 1) / 2]}>
        <RoundedBox
          args={[width + 1, 0.68, height + 1]}
          radius={0.28}
          smoothness={3}
          position={[0, -0.56, 0]}
          castShadow
        >
          <meshStandardMaterial color="#343532" roughness={0.85} />
        </RoundedBox>
        <RoundedBox
          args={[width + 0.7, 0.44, height + 0.7]}
          radius={0.2}
          smoothness={3}
          position={[0, -0.22, 0]}
          receiveShadow
        >
          <meshStandardMaterial color="#ddd9cb" roughness={0.9} />
        </RoundedBox>
        <mesh position={[0, -0.91, 0]} rotation-x={-Math.PI / 2} receiveShadow>
          <planeGeometry args={[width * 3, height * 3]} />
          <shadowMaterial transparent opacity={0.18} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.012, 0]}>
          <planeGeometry args={[width, height]} />
          <meshBasicMaterial transparent map={paint} depthWrite={false} />
        </mesh>
        <gridHelper
          args={[width, width, "#bab7ac", "#bab7ac"]}
          position={[0, 0.006, 0]}
          scale={[1, 1, height / width]}
        />
        {[-1, 1].map((side) => (
          <group key={side}>
            <mesh position={[0, 0.012, side * (height / 2 - 2.5)]}>
              <boxGeometry args={[width - 0.4, 0.01, 0.07]} />
              <meshBasicMaterial color="#ff671e" />
            </mesh>
            {[-1, 1].map((end) => (
              <RoundedBox
                key={end}
                args={[2.1, 0.23, 0.2]}
                radius={0.07}
                position={[
                  end * (width / 2 - 1.4),
                  0.04,
                  side * (height / 2 + 0.1),
                ]}
              >
                <meshStandardMaterial color="#ff5611" />
              </RoundedBox>
            ))}
          </group>
        ))}
      </group>

      {/* Thermal Zone Floor Slabs (Vibrant Saturated Overlays) */}
      {zoneSlabs.map((slab, i) => (
        <mesh
          key={i}
          rotation-x={-Math.PI / 2}
          position={[slab.x, 0.005, slab.z]}
        >
          <planeGeometry args={[0.96, 0.96]} />
          <meshBasicMaterial
            color={slab.type === "CHILLED" ? "#2563EB" : "#06B6D4"}
            transparent
            opacity={slab.type === "CHILLED" ? 0.22 : 0.26}
          />
        </mesh>
      ))}

      {/* Dedicated AMR Home Parking Bay Floor Stalls */}
      {parkingBays.map((bay: { x: number; z: number }, i: number) => (
        <group key={`park-${i}`} position={[bay.x, 0.004, bay.z]}>
          <mesh rotation-x={-Math.PI / 2}>
            <planeGeometry args={[0.88, 0.88]} />
            <meshBasicMaterial color="#6e8c81" transparent opacity={0.25} />
          </mesh>
          {/* High-Visibility Parking Stall Border */}
          <lineSegments rotation-x={-Math.PI / 2}>
            <edgesGeometry args={[new THREE.PlaneGeometry(0.88, 0.88)]} />
            <lineBasicMaterial color="#424d47" />
          </lineSegments>
        </group>
      ))}
    </group>
  );
};
