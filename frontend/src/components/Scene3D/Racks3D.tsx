import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useStore } from "../../store/useStore";
import { position } from "../../store/robotActivity";
import type { Coordinate } from "../../types/generated";

const colors = { AMBIENT: 0x484842, CHILLED: 0x5b7471, FROZEN: 0x597e88 };
type Module = keyof typeof colors | "WALL";
interface LayoutCell {
  cell_type: string;
  zone?: keyof typeof colors;
  pos?: Coordinate;
  coord?: Coordinate;
}

// Bake one reusable mesh per thermal zone and one for the interior barriers.
// A complete cell can then move in the cutaway without separating its bins.
function fixture(kind: Module) {
  const parts: T.BufferGeometry[] = [];
  function box(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
  ) {
    const part = r
      ? new RoundedBoxGeometry(w, h, d, 1, r)
      : new T.BoxGeometry(w, h, d).toNonIndexed();
    part.translate(x, y, z);
    const count = part.getAttribute("position").count;
    const paint = new T.Color(color);
    const shades = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) paint.toArray(shades, 3 * i);
    part.setAttribute("color", new T.BufferAttribute(shades, 3));
    parts.push(part);
  }

  if (kind === "WALL") {
    // Continuous kick plates and a chamfered cap meet at 90-degree corners.
    box(0x2c2d2c, 0, 0.13, 0, 0.997, 0.26, 0.997, 0.035);
    box(0x797a74, 0, 0.67, 0, 0.94, 1.0, 0.94, 0.065);
    box(0x393b3a, 0, 1.12, 0, 0.969, 0.23, 0.969, 0.04);
    box(0xff5712, 0, 1.15, 0, 0.98, 0.09, 0.98, 0.017);
    box(0xe3dfd0, 0, 1.29, 0, 0.996, 0.15, 0.996, 0.045);
    for (const x of [-0.32, 0.32])
      for (const z of [-0.32, 0.32])
        box(0x484842, x, 1.366, z, 0.061, 0.014, 0.061);
  } else {
    const frame = colors[kind];
    for (const x of [-0.4, 0.4])
      for (const z of [-0.35, 0.35]) box(frame, x, 1.1, z, 0.06, 2.2, 0.06);
    for (const y of [0.2, 0.9, 1.6]) box(frame, 0, y, 0, 0.88, 0.04, 0.78);
    for (const [x, y, c] of [
      [-0.2, 0.34, 0xefe9d6],
      [0.2, 0.34, 0xff5916],
      [-0.2, 1.04, 0xbcaa8b],
      [0.2, 1.04, 0x85847c],
      [0, 1.74, 0xefe9d6],
    ]) {
      box(c, x, y, 0, 0.32, 0.22, 0.3, 0.025);
      for (const side of [-1, 1])
        box(0x454642, x, y + 0.028, side * 0.15, 0.112, 0.033, 0.012);
    }
  }
  return mergeGeometries(parts);
}

interface View {
  camera: T.Vector3;
  target: Coordinate;
  bin?: Coordinate;
}

// Project each cell onto the finite camera-to-carrier segment in the XZ plane.
// Ignore cells behind the carrier and those the camera already sees over.
function cutaway(
  cell: Coordinate,
  height: number,
  { camera, target, bin }: View,
) {
  const x = cell.x - target.x,
    z = cell.y - target.y;
  const dx = camera.x - target.x,
    dz = camera.z - target.y;
  const lengthSq = dx * dx + dz * dz;
  if (lengthSq < 0.001) return 1;
  const t = (x * dx + z * dz) / lengthSq;
  if (t <= 0) return 1;
  const u = Math.min(t, 1);
  const distance = Math.hypot(x - dx * u, z - dz * u);
  if (distance >= 0.98) return 1;
  const clearance = camera.y * Math.max(0, u - 0.74 / Math.sqrt(lengthSq));
  if (clearance >= height) return 1;
  const picking = cell.x === bin?.x && cell.y === bin.y;
  const level = Math.max(picking ? 0.19 : 0.055, clearance / height);
  return T.MathUtils.lerp(
    level,
    1,
    T.MathUtils.smoothstep(distance, 0.78, 0.98),
  );
}

function Fixtures({ kind, cells }: { kind: Module; cells: Coordinate[] }) {
  const mesh = useRef<T.InstancedMesh>(null);
  const geometry = useMemo(() => fixture(kind), [kind]);
  const { selectedRobotId, cameraMode, robots } = useStore();
  const followed =
    cameraMode === "follow" && selectedRobotId
      ? robots[selectedRobotId]
      : undefined;
  const matrix = useMemo(() => new T.Matrix4(), []);
  const scales = useMemo(() => new Float32Array(cells.length), [cells]);
  const reduced = useMemo(
    () => matchMedia("(prefers-reduced-motion: reduce)"),
    [],
  );
  const restoring = useRef(false);

  useLayoutEffect(() => () => geometry.dispose(), [geometry]);

  useLayoutEffect(() => {
    const batch = mesh.current!;
    scales.fill(1);
    cells.forEach(({ x, y }, index) =>
      batch.setMatrixAt(index, matrix.makeTranslation(x, 0, y)),
    );
    batch.instanceMatrix.needsUpdate = true;
    batch.computeBoundingSphere();
    restoring.current = false;
  }, [cells, matrix, scales]);

  useFrame(({ camera }, dt) => {
    const batch = mesh.current;
    if (!batch || (!followed && !restoring.current)) return;
    const view = followed
      ? {
          camera: camera.position,
          target: position(followed),
          bin: followed.activity?.bin_cell,
        }
      : null;
    const height = kind === "WALL" ? 1.365 : 2.2;
    let changed = false;
    restoring.current = false;
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      const desired = view ? cutaway(cell, height, view) : 1;
      const previous = scales[i];
      if (Math.fround(desired) === previous) {
        if (previous !== 1) restoring.current = true;
        continue;
      }
      // Clear obstructions immediately, then ease fixtures back into place.
      const next =
        desired < previous ||
        reduced.matches ||
        Math.abs(desired - previous) < 0.002
          ? desired
          : T.MathUtils.damp(previous, desired, 17, dt);
      if (next !== 1) restoring.current = true;
      scales[i] = next;
      matrix.makeScale(1, next, 1).setPosition(cell.x, 0, cell.y);
      batch.setMatrixAt(i, matrix);
      changed = true;
    }
    if (changed) batch.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, undefined, cells.length]}
      castShadow
      receiveShadow
    >
      <meshStandardMaterial vertexColors roughness={0.62} metalness={0.08} />
    </instancedMesh>
  );
}

export function Racks3D() {
  const layout = useStore().staticWorld?.layout;
  const groups = useMemo(() => {
    const result = new Map<Module, Coordinate[]>();
    const cells = (layout as { cells?: LayoutCell[] } | undefined)?.cells;
    if (!layout || !Array.isArray(cells)) return result;
    for (const cell of cells) {
      const coord = cell.pos ?? cell.coord;
      if (!coord) continue;
      let kind: Module;
      if (cell.cell_type === "WALL") {
        if (
          coord.x <= 0 ||
          coord.y <= 0 ||
          coord.x >= layout.width - 1 ||
          coord.y >= layout.height - 1
        )
          continue;
        kind = "WALL";
      } else if (cell.cell_type === "SHELF") {
        kind =
          cell.zone === "CHILLED" || cell.zone === "FROZEN"
            ? cell.zone
            : "AMBIENT";
      } else continue;
      const group = result.get(kind) ?? [];
      group.push(coord);
      result.set(kind, group);
    }
    return result;
  }, [layout]);

  return (
    <group>
      {Array.from(groups, ([kind, cells]) => (
        <Fixtures key={kind} kind={kind} cells={cells} />
      ))}
    </group>
  );
}
