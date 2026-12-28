import * as T from "three";
import { units } from "./units";
import { Workshop } from "./Workshop";

export type View = {
  id: number;
  floor: boolean;
  active: boolean;
  inspection: boolean;
  angle: number;
};
const ease = (x: number) => x * x * (3 - 2 * x);

export function mount(
  canvas: HTMLCanvasElement,
  view: View,
  ready: () => void,
  select?: (id: number) => void,
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const camera = new T.PerspectiveCamera(28, 1, 0.15, 100);
  const scene = new T.Scene(),
    shop = new Workshop();
  const robots = units.map((_, i) => shop.build(i));
  const hemi = new T.HemisphereLight(0xf6f9ff, 0xb5aa9b, 1.28);
  const key = new T.DirectionalLight(0xfff8ed, 2.24);
  key.position.set(-5, 10, 7);
  const rim = new T.DirectionalLight(0xf9fcff, 2.35);
  rim.position.set(3, 6, -6);
  const edge = new T.DirectionalLight(0xe1ebff, 0.61);
  edge.position.set(5, 3, 4);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(innerWidth < 700 ? 768 : 1024);
  Object.assign(key.shadow.camera, {
    left: -5,
    right: 5,
    top: 6,
    bottom: -5,
    near: 0.2,
    far: 32,
  });
  key.shadow.bias = -0.00028;
  key.shadow.normalBias = 0.024;
  key.shadow.radius = 8;
  scene.add(hemi, key, rim, edge);
  const shade = new T.ShadowMaterial({ opacity: 0.12 });
  const ground = shop.part(
    scene,
    shop.shape("plane", () => new T.PlaneGeometry(90, 90)),
    shade,
    0,
    -0.009,
    0,
  );
  ground.rotation.x = -Math.PI / 2;
  ground.castShadow = false;
  const grad = document.createElement("canvas");
  grad.width = grad.height = 256;
  const ctx = grad.getContext("2d")!,
    g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, "#151619b5");
  g.addColorStop(0.38, "#16181a67");
  g.addColorStop(1, "#16181a00");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const shadowMap = new T.CanvasTexture(grad);
  const contact = new T.MeshBasicMaterial({
    map: shadowMap,
    transparent: true,
    depthWrite: false,
  });
  robots.forEach(({ root }) => {
    scene.add(root);
    for (const s of [-1, 0, 1]) {
      const plane = shop.part(
        root,
        shop.shape(
          "shade" + Math.abs(s),
          () => new T.PlaneGeometry(s ? 2.75 : 8, s ? 3.1 : 4.8),
        ),
        contact,
        s * 0.78,
        0.007,
        -s * 0.19 + 0.15,
      );
      plane.rotation.x = -Math.PI / 2;
      plane.castShadow = plane.receiveShadow = false;
    }
  });
  const floor = shop.group(scene);
  const box = shop.box.bind(shop);
  box(floor, "#77776e", 0, -0.21, 0, 14, 0.38, 9.8, 0.19);
  box(floor, "#c4c1b7", 0, -0.025, 0, 13.92, 0.088, 9.72, 0.044);
  for (let i = -6; i < 7; i++)
    box(floor, "#aaa69d", i, 0.02, 0, 0.018, 0.012, 9.25, 0.004);
  for (let i = -4; i < 5; i++)
    box(floor, "#aaa69d", 0, 0.02, i, 13.54, 0.012, 0.018, 0.004);
  const cases: T.Group[] = [];
  for (let row = -1; row <= 1; row++) {
    const rack = shop.group(floor, row * 3.35, 0, -0.43);
    box(rack, "#282a29", 0, 0.13, 0, 2.3, 0.26, 2.66);
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        box(rack, "#323232", x, 0.86, z * 1.18, 0.11, 1.7, 0.1, 0.035);
    for (const y of [0.31, 1.04]) {
      box(rack, "#464746", 0, y, 0, 2.2, 0.103, 2.57, 0.04);
      for (let j = 0; j < 3; j++)
        for (let k = 0; k < 2; k++) {
          const x = (k - 0.5) * 0.91,
            z = (j - 1) * 0.78;
          box(
            rack,
            (k + j + row) % 3 ? "#e8dcc3" : "#e76324",
            x,
            y + 0.32,
            z,
            0.84,
            0.55,
            0.716,
            0.072,
          );
          box(rack, "#fff0d5", x, y + 0.31, z, 0.14, 0.59, 0.735, 0.022);
        }
    }
  }
  for (const s of [-1, 1]) {
    for (let k = -5; k <= 5; k++)
      box(floor, "#fff6da", k, 0.04, s * 3.88, 0.61, 0.014, 0.078, 0.005);
    for (let k = -3; k <= 3; k++)
      box(floor, "#fff6da", s * 6, 0.04, k, 0.078, 0.014, 0.61, 0.005);
    box(floor, "#373633", 0, 0.22, s * 4.53, 8, 0.42, 0.69, 0.11);
    for (let j = -16; j <= 16; j++)
      shop.cylinder(
        floor,
        "#86847c",
        j * 0.233,
        0.46,
        s * 4.53,
        0.087,
        0.63,
        "z",
      );
    for (let j = 0; j < 4; j++) {
      const carton = shop.group(floor, 0, 0.84, s * 4.53);
      box(
        carton,
        j % 2 ? "#ff6417" : "#e7ded0",
        0,
        0,
        0,
        0.81,
        0.61,
        0.64,
        0.065,
      );
      box(carton, "#fff1ce", 0, 0, 0, 0.15, 0.63, 0.657, 0.02);
      cases.push(carton);
    }
  }
  const disk = shop.shape("bay", () => new T.CircleGeometry(1, 48));
  for (const x of [-4.16, 4.16]) {
    const pad = shop.part(floor, disk, "#565854", x, 0.038, 2.56);
    pad.rotation.x = -Math.PI / 2;
    for (const z of [-1, 1]) {
      box(
        floor,
        "#e05816",
        x,
        0.049,
        2.56 + z * 0.98,
        1.35,
        0.02,
        0.102,
        0.009,
      );
    }
  }
  const beacon = shop.group(floor);
  for (const x of [-6.38, 6.38])
    for (const z of [-4.24, 4.24]) {
      box(beacon, "#393835", x, 0.46, z, 0.24, 0.93, 0.24, 0.078);
      box(beacon, "!#ffa239", x, 1.02, z, 0.225, 0.27, 0.225, 0.075);
    }
  const ring = shop.part(
    floor,
    shop.shape("ring", () => new T.RingGeometry(0.76, 0.826, 48)),
    new T.MeshBasicMaterial({ color: 0xff4e00, side: T.DoubleSide }),
    0,
    0.05,
    0,
  );
  ring.rotation.x = -Math.PI / 2;
  ring.castShadow = false;
  const media = matchMedia("(prefers-reduced-motion:reduce)");
  let paused = false,
    raf = 0,
    t = 0,
    last = 0,
    action = 0,
    angle = 0,
    fly = 1,
    zoom = 0,
    layout = 0,
    id = view.id,
    old = id,
    first = true;
  let down: T.Vector2 | undefined;
  function start(e: PointerEvent) {
    down = new T.Vector2(e.clientX, e.clientY);
  }
  function end(e: PointerEvent) {
    if (
      !view.floor ||
      !down ||
      down.distanceTo(new T.Vector2(e.clientX, e.clientY)) > 6
    )
      return;
    const rect = canvas.getBoundingClientRect();
    const ray = new T.Raycaster();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - rect.left) * 2) / rect.width - 1,
        1 - ((e.clientY - rect.top) * 2) / rect.height,
      ),
      camera,
    );
    const hit = ray.intersectObjects(robots.map((r) => r.root))[0];
    if (!hit) return;
    let obj: T.Object3D = hit.object;
    while (obj.parent && obj.parent !== scene) obj = obj.parent;
    const k = robots.findIndex((r) => r.root === obj);
    if (k >= 0) select?.(k);
  }
  canvas.addEventListener("pointerdown", start);
  canvas.addEventListener("pointerup", end);
  const resize = () => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5, 1340 / w));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();
  let previous = "";
  function frame(now: number) {
    if (paused || document.hidden) {
      raf = 0;
      return;
    }
    raf = requestAnimationFrame(frame);
    if (now - last < 1000 / 55) return;
    const dt = Math.min((now - last) / 1000, 0.115);
    last = now;
    const still = media.matches;
    const stamp = [
      view.id,
      view.floor,
      view.angle,
      view.active,
      view.inspection,
      canvas.width,
      canvas.height,
    ].join();
    if (still && stamp === previous) return;
    previous = still ? stamp : "";
    if (!still) t += dt;
    const blend = still ? 1 : 1 - Math.exp(-dt * 9);
    if (view.id !== id) {
      old = id;
      id = view.id;
      fly = still || view.floor ? 1 : 0;
      action = 0;
    }
    fly = Math.min(1, fly + dt * 1.75);
    layout = T.MathUtils.lerp(layout, +view.floor, blend);
    zoom = T.MathUtils.lerp(zoom, +view.inspection, blend);
    angle = T.MathUtils.lerp(angle, view.angle, blend);
    action = T.MathUtils.lerp(action, +view.active, blend);
    const f = ease(layout),
      step = ease(fly),
      wide = Math.max(1, 1.04 / camera.aspect);
    const distance =
      (13.8 + action * 1.55 + (id === 2 ? 0.55 : 0) - zoom * 5.4) *
        wide *
        (1 - f) +
      f * 29.6 * Math.max(1, 1.33 / camera.aspect);
    const pitch = 0.09 + zoom * 0.035 + f * 0.66;
    const center =
      2.72 +
      zoom * 1.14 -
      f * 2.07 +
      (id === 1 ? (0.09 + action * 0.38) * (1 - f) : 0);
    camera.position.set(
      0,
      center + Math.sin(pitch) * distance,
      Math.cos(pitch) * distance,
    );
    camera.lookAt(0, center, 0);
    floor.visible = f > 0.004;
    floor.rotation.y = -0.38 + angle * 0.54;
    floor.scale.setScalar(Math.max(0.001, f));
    ground.visible = f < 0.92;
    renderer.shadowMap.enabled = f < 0.9;

    cases.forEach(
      (o, j) =>
        (o.position.x =
          (((t * 0.91 + (j % 4) * 2) % 8) - 4) * (j < 4 ? 1 : -1)),
    );
    robots.forEach(({ root, pose, details }, k) => {
      const selected = k === id,
        out = k === old && step < 1 && !selected;
      root.visible = selected || out || f > 0.004;
      if (!root.visible) return;
      const move = selected ? step : out ? 1 - step : 0;
      // Loading and packing face the front belt. The courier runs the rear lane.
      const shuttle = Math.sin(t * 0.87);
      const x = [-4.16, shuttle * 5.23, Math.sin(t * 0.5) * 2.87, 4.16][k];
      const z = [2.56, -3.24, 1.96, 2.56][k];
      const loc = new T.Vector3(x, 0, z);
      if (selected) ring.position.set(x, 0.05, z);
      loc.applyAxisAngle(new T.Vector3(0, 1, 0), floor.rotation.y);
      const rest = -0.53 + angle + Math.sin(t * 0.52) * 0.044;
      const a = [
        0.53 + Math.sin(t * 1.4) * 0.48,
        Math.tanh(5 * Math.cos(t * 0.87)) * 1.57,
        Math.sin(t * 0.76) * 1.8,
        -0.53 + Math.cos(t * 1.4) * 0.48,
      ][k];
      details.forEach((m) => (m.visible = f < 0.8));
      root.position.set(
        loc.x * f +
          (out ? -1 : 1) * (1 - move) * 7 * (1 - f) * (selected || out ? 1 : 0),
        f * 0.04 + (1 - f) * Math.sin(move * Math.PI) * 0.29,
        loc.z * f,
      );
      root.rotation.y =
        (rest + (out ? -1 : 1) * (1 - move) * 1.65) * (1 - f) +
        (a + floor.rotation.y) * f;
      root.scale.setScalar(Math.max(0.001, (1 - f) * move + 0.266 * f));
      const job =
        k === 1 ? 0.42 : k === 2 ? 1 : 0.5 + 0.5 * Math.sin(t * 1.4 + k);
      pose(t, selected ? action : job * f, f > 0.6 && !still && k === 1);
    });
    renderer.render(scene, camera);
    if (first) {
      first = false;
      ready();
    }
  }
  function wake() {
    if (!raf && !paused && !document.hidden) raf = requestAnimationFrame(frame);
  }
  const io = new IntersectionObserver(([entry]) => {
    paused = !entry.isIntersecting;
    wake();
  });
  io.observe(canvas);
  document.addEventListener("visibilitychange", wake);
  wake();
  return () => {
    canvas.removeEventListener("pointerdown", start);
    canvas.removeEventListener("pointerup", end);
    cancelAnimationFrame(raf);
    ro.disconnect();
    io.disconnect();
    document.removeEventListener("visibilitychange", wake);
    scene.traverse((o) => {
      if (o instanceof T.Mesh) o.material.dispose();
    });
    key.shadow.dispose();
    shadowMap.dispose();
    shop.dispose();
    renderer.dispose();
  };
}
