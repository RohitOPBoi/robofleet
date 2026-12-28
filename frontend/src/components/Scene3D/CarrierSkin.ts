import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Workshop } from "../../hangar/Workshop";

type Model = ReturnType<Workshop["build"]>;

// Each vertex belongs to one rigid joint. Retain the hangar's seams and material
// colors while drawing a whole articulated machine in two passes (shell, lights).
function bakeParts(model: Model, joints: T.Object3D[], close: boolean) {
  const solid: T.BufferGeometry[] = [],
    lamps: T.BufferGeometry[] = [];
  const { cargo, beam, trails, sensor } = model.joints;
  const hidden = new Set<T.Object3D>([cargo, beam, ...trails]);
  if (!sensor.visible) hidden.add(sensor);

  function collect(obj: T.Object3D, joint: number, transform: T.Matrix4) {
    if (hidden.has(obj)) return;
    obj.updateMatrix();
    const index = joints.indexOf(obj);
    const local =
      index < 0
        ? new T.Matrix4().multiplyMatrices(transform, obj.matrix)
        : new T.Matrix4();
    if (index >= 0) joint = index;
    if (obj instanceof T.Mesh) {
      const paint = obj.material as
        T.MeshStandardMaterial | T.MeshBasicMaterial;
      if (paint.map) return; // Screen-printed text stays attached to its parent bone.
      const lit = paint instanceof T.MeshBasicMaterial;
      let source: T.BufferGeometry = obj.geometry;
      if (!close) {
        if (!lit && (source.boundingSphere?.radius ?? 1) < 0.39) return;
        if (source instanceof RoundedBoxGeometry) {
          const { width, height, depth } = source.parameters;
          // Retain round silhouettes on the large shells only. Most
          // trim and tread pieces occupy less than a pixel in floor view.
          source =
            Math.min(width, height, depth) >= 0.9 &&
            Math.max(width, height, depth) >= 1.5
              ? new RoundedBoxGeometry(width, height, depth, 1, 0.19)
              : new T.BoxGeometry(width, height, depth);
        } else if (source instanceof T.CylinderGeometry) {
          const { radiusTop, radiusBottom, height } = source.parameters;
          source = new T.CylinderGeometry(radiusTop, radiusBottom, height, 8);
        } else if (source instanceof T.TubeGeometry) return;
      }
      const part = source.index ? source.toNonIndexed() : source.clone();
      part.applyMatrix4(local);
      part.deleteAttribute("uv");
      const count = part.getAttribute("position").count;
      const color = new Uint8Array(count * 3);
      const ids = new Uint8Array(count * 4),
        weights = new Uint8Array(count * 4);
      const c = paint.color;
      for (let i = 0; i < count; i++) {
        color[3 * i] = Math.round(c.r * 255);
        color[3 * i + 1] = Math.round(c.g * 255);
        color[3 * i + 2] = Math.round(c.b * 255);
        ids[4 * i] = joint;
        weights[4 * i] = 1;
      }
      part.setAttribute("color", new T.BufferAttribute(color, 3, true));
      part.setAttribute("skinIndex", new T.BufferAttribute(ids, 4));
      part.setAttribute("skinWeight", new T.BufferAttribute(weights, 4));
      (lit ? lamps : solid).push(part);
    }
    for (const child of obj.children) collect(child, joint, local);
  }
  collect(model.root, 0, new T.Matrix4());
  return [mergeGeometries(solid), mergeGeometries(lamps)];
}

function makeTemplate(index: number) {
  const shop = new Workshop();
  const model = shop.build(index);
  const j = model.joints;
  const joints: T.Object3D[] = [
    model.root,
    j.torso,
    j.head,
    ...j.arms,
    ...j.wrists,
    ...j.legs,
    ...j.fingers,
    ...j.fans,
    ...j.tracks,
    ...j.jets,
    j.sensor,
  ];
  const paints = [
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.69,
      metalness: 0.05,
    }),
    new T.MeshBasicMaterial({ vertexColors: true }),
  ];
  const floor = bakeParts(model, joints, false);
  let full: T.BufferGeometry[] | undefined;
  const detail = (close: boolean) =>
    close ? (full ??= bakeParts(model, joints, true)) : floor;
  return {
    model,
    joints,
    paints,
    detail,
    users: 0,
    dispose() {
      for (const geometry of [...floor, ...(full ?? [])]) geometry.dispose();
      paints.forEach((m) => m.dispose());
      j.beam.material.dispose();
      shop.dispose();
    },
  };
}

const templates = new Map<number, ReturnType<typeof makeTemplate>>();

export function createSkin(index: number, root: T.Group) {
  const template = templates.get(index) ?? makeTemplate(index);
  templates.set(index, template);
  template.users++;
  const { model, joints, paints, detail } = template;
  const j = model.joints;
  const bones = joints.map(() => new T.Bone());
  const bone = (node: T.Object3D) => bones[joints.indexOf(node)];
  for (const node of joints) {
    const b = bone(node);
    // Fans and wheels have fixed intermediate mounts. Preserve those offsets.
    let parent = node.parent;
    while (parent && !joints.includes(parent)) parent = parent.parent;
    const target = parent ? bone(parent) : root;
    if (parent !== node.parent) {
      const pivot = new T.Group();
      const mount = new T.Matrix4();
      for (let p = node.parent; p && p !== parent; p = p.parent)
        mount.premultiply(p.matrix);
      mount.decompose(pivot.position, pivot.quaternion, pivot.scale);
      target.add(pivot);
      pivot.add(b);
    } else {
      target.add(b);
    }
    b.position.copy(node.position);
    b.scale.copy(node.scale);
    b.quaternion.copy(node.quaternion);
  }
  // The compiler already emits bone-local positions, so all bind inverses
  // are identity. World and parent transforms are applied once by the rig.
  const skeleton = new T.Skeleton(
    bones,
    bones.map(() => new T.Matrix4()),
  );
  const meshes = paints.map((material, i) => {
    const mesh = new T.SkinnedMesh(detail(false)[i], material);
    mesh.bind(skeleton, new T.Matrix4());
    mesh.castShadow = mesh.receiveShadow = i === 0;
    mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 3, 0), 4.7);
    root.add(mesh);
    return mesh;
  });
  const prints: T.Mesh[] = [];
  for (const arm of j.arms) {
    arm.traverse((obj) => {
      if (!(obj instanceof T.Mesh) || !obj.material.map) return;
      const mark = obj.clone();
      const matrix = new T.Matrix4().multiplyMatrices(
        obj.parent!.matrix,
        obj.matrix,
      );
      matrix.decompose(mark.position, mark.quaternion, mark.scale);
      bone(arm).add(mark);
      prints.push(mark);
    });
  }
  const cargo = j.cargo.clone();
  const band = (
    cargo.children[1] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  ).material.clone();
  for (const strip of cargo.children.slice(1, 3))
    (strip as T.Mesh).material = band;
  root.add(cargo);
  let close = false;
  prints.forEach((p) => (p.visible = false));
  return {
    torso: bone(j.torso),
    head: bone(j.head),
    arms: j.arms.map(bone),
    wrists: j.wrists.map(bone),
    legs: j.legs.map(bone),
    fingers: j.fingers.map(bone),
    fans: j.fans.map(bone),
    tracks: j.tracks.map(bone),
    jets: j.jets.map(bone),
    sensor: bone(j.sensor),
    cargo,
    band,
    gripChain: [bone(j.wrists[1]), bone(j.arms[1]), bone(j.torso)],
    setDetail(distance: number, selected: boolean) {
      const next = distance < (selected ? 14 : close ? 5.8 : 5);
      if (next === close) return;
      close = next;
      const geometries = detail(close);
      meshes.forEach((m, i) => (m.geometry = geometries[i]));
      prints.forEach((p) => (p.visible = close));
    },
    dispose() {
      skeleton.dispose();
      band.dispose();
      root.clear();
      if (--template.users === 0) {
        template.dispose();
        templates.delete(index);
      }
    },
  };
}
