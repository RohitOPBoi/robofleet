import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import { units } from "./units";
const dark = "#25272a",
  trim = "#414347",
  black = "#111315",
  bone = "#e4dfd2";

export class Workshop {
  shapes = new Map<string, T.BufferGeometry>();
  paints = new Map<string, T.Material>();
  textures: T.Texture[] = [];
  shape(key: string, build: () => T.BufferGeometry) {
    if (!this.shapes.has(key)) this.shapes.set(key, build());
    return this.shapes.get(key)!;
  }
  paint(c: string) {
    if (!this.paints.has(c))
      this.paints.set(
        c,
        c.startsWith("!")
          ? new T.MeshBasicMaterial({ color: c.slice(1) })
          : new T.MeshStandardMaterial({
              color: c,
              roughness: 0.69,
              metalness: 0.05,
            }),
      );
    return this.paints.get(c)!;
  }
  part(
    p: T.Object3D,
    g: T.BufferGeometry,
    c: string | T.Material,
    x: number,
    y: number,
    z: number,
  ) {
    const m = new T.Mesh(g, typeof c === "string" ? this.paint(c) : c);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    p.add(m);
    return m;
  }
  box(
    p: T.Object3D,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0.09,
  ) {
    return this.part(
      p,
      this.shape(
        [w, h, d, r].join(),
        () => new RoundedBoxGeometry(w, h, d, r > 0.15 ? 4 : 2, r),
      ),
      c,
      x,
      y,
      z,
    );
  }
  cylinder(
    p: T.Object3D,
    c: string,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    axis = "y",
  ) {
    const m = this.part(
      p,
      this.shape("c" + [r, h], () => new T.CylinderGeometry(r, r, h, 32)),
      c,
      x,
      y,
      z,
    );
    if (axis === "x") m.rotation.z = Math.PI / 2;
    if (axis === "z") m.rotation.x = Math.PI / 2;
    return m;
  }
  group(p: T.Object3D, x = 0, y = 0, z = 0) {
    const o = new T.Group();
    o.position.set(x, y, z);
    p.add(o);
    return o;
  }
  print(
    p: T.Object3D,
    text: string,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
  ) {
    const key = text + c;
    if (!this.paints.has(key)) {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 256;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = c;
      ctx.font = "1000 230px Arial";
      ctx.textAlign = "center";
      ctx.fillText(text, 256, 210, 490);
      const t = new T.CanvasTexture(canvas);
      t.colorSpace = T.SRGBColorSpace;
      this.textures.push(t);
      this.paints.set(
        key,
        new T.MeshStandardMaterial({
          map: t,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        }),
      );
    }
    const m = this.part(
      p,
      this.shape("l" + [w, h], () => new T.PlaneGeometry(w, h)),
      this.paints.get(key)!,
      x,
      y,
      z,
    );
    m.castShadow = false;
  }
  cable(p: T.Object3D, c: string, points: number[][], r: number) {
    return this.part(
      p,
      this.shape(
        "wire" + points.flat().join() + r,
        () =>
          new T.TubeGeometry(
            new T.CatmullRomCurve3(
              points.map(([x, y, z]) => new T.Vector3(x, y, z)),
            ),
            20,
            r,
            9,
          ),
      ),
      c,
      0,
      0,
      0,
    );
  }
  build(i: number) {
    const root = new T.Group(),
      u = units[i],
      shell = u.shell,
      accent = u.color;
    const swift = i === 1,
      scout = i === 2,
      dock = i === 3;
    const lens = ["#ff570b", "#ffe4c5", "#65ffee", "#fff4a5"][i];
    const box = this.box.bind(this),
      cy = this.cylinder.bind(this),
      group = this.group.bind(this);
    const torso = group(root, 0, 2.28, 0);
    const head = group(torso, 0, 2.04, 0.29);
    const fans: T.Group[] = [],
      tracks: T.Group[] = [];
    const arms: T.Group[] = [],
      wrists: T.Group[] = [],
      jets: T.Group[] = [],
      fingers: T.Group[] = [],
      legs: T.Group[] = [];
    box(torso, black, 0, 0.02, 0, 1.62, 0.68, 1.27, 0.23);
    for (let n = 0; n < 3; n++)
      box(torso, trim, 0, 0.18 + n * 0.19, 0.07, 1.45, 0.145, 1.32, 0.07);
    box(torso, dark, 0, 1.05, -0.1, 2.4, 1.32, 1.55, 0.38);
    box(torso, shell, 0, 1.15, 0.39, 2.23, 1.09, 1.17, 0.31).rotation.x = -0.13;
    box(torso, black, 0, 1.19, 1.005, 1.24, 0.36, 0.11, 0.05).rotation.x =
      -0.13;
    for (let k = -3; k <= 3; k++)
      box(
        torso,
        k === -3 ? "!" + lens : trim,
        k * 0.15,
        1.18,
        1.07,
        0.079,
        0.2,
        0.038,
        0.016,
      ).rotation.z = -0.25;
    box(torso, accent, 0, 0.72, 0.89, 0.65, 0.115, 0.115, 0.05);
    box(torso, trim, 0, 1.27, -0.99, 1.62, 1.85, 0.85, 0.17);
    cy(torso, black, 0, 1.81, 0.12, 0.61, 0.5);
    const visorWidth = scout ? 1.57 : swift ? 1.54 : 1.72;
    box(head, dark, 0, 0.22, 0, visorWidth, 1.06, 1.49, 0.31);
    box(head, shell, 0, 0.46, -0.02, visorWidth + 0.14, 0.91, 1.61, 0.32);
    box(head, black, 0, 0.18, 0.57, visorWidth - 0.02, 0.57, 0.64, 0.21);
    box(head, trim, 0, -0.125, 0.48, 1.35, 0.29, 0.69, 0.12);
    if (scout) {
      for (const s of [-1, 1])
        for (const [r, z, c] of [
          [0.31, 0.89, dark],
          [0.245, 0.98, trim],
          [0.21, 1.01, black],
          [0.135, 1.04, "!" + lens],
        ] as const)
          cy(head, c, s * 0.39, 0.2, z, r, 0.085, "z");
    } else {
      box(head, "!" + lens, 0, 0.19, 0.902, 1.16, 0.075, 0.044, 0.02);
      box(head, "!#fff3d5", 0, 0.19, 0.93, 0.87, 0.023, 0.012, 0.005);
      for (const s of [-1, 1])
        box(
          head,
          "!" + lens,
          s * 0.57,
          0.15,
          0.887,
          0.22,
          0.069,
          0.054,
          0.021,
        ).rotation.z = -s * 0.45;
    }
    for (const s of [-1, 1]) {
      if (dock) {
        const drive = group(root, s * 0.89, 0, 0);
        box(drive, black, 0, 0.66, 0, 1.31, 1.31, 3.23, 0.53);
        box(drive, shell, 0, 1.32, 0, 1.35, 0.42, 3.12, 0.17);
        for (let j = -4; j <= 4; j++) {
          box(drive, dark, 0, 0.08, j * 0.32, 1.34, 0.16, 0.207, 0.045);
          box(
            drive,
            dark,
            s * 0.683,
            1.32,
            j * 0.28,
            0.046,
            0.29,
            0.114,
            0.014,
          ).rotation.x = -0.46;
        }
        for (const z of [-1, 1]) {
          for (let j = 0; j < 3; j++)
            box(
              drive,
              trim,
              0,
              0.43 + 0.245 * j,
              z * 1.62,
              1.18,
              0.137,
              0.11,
              0.036,
            );
          box(drive, black, 0, 1.37, z * 1.568, 0.78, 0.23, 0.066, 0.028);
          box(drive, "!#ffea98", 0, 1.37, z * 1.608, 0.56, 0.095, 0.033, 0.011);
        }
        for (let j = -1; j <= 1; j++) {
          const wheel = group(drive, s * 0.661, 0.67, j * 0.91);
          tracks.push(wheel);
          cy(wheel, trim, 0, 0, 0, 0.426, 0.085, "x");
          cy(wheel, black, s * 0.054, 0, 0, 0.33, 0.073, "x");
          cy(wheel, shell, s * 0.107, 0, 0, 0.214, 0.071, "x");
          for (const k of [-1, 1])
            cy(wheel, black, s * 0.15, k * 0.12, 0, 0.046, 0.037, "x");
        }
        box(root, dark, 0, 1.69, 0, 2.59, 0.55, 2.15, 0.21);
        box(root, shell, 0, 1.81, 0.95, 2.25, 0.44, 0.47, 0.12);
        box(root, black, 0, 1.8, 1.21, 1.6, 0.245, 0.065, 0.025);
        for (let j = -3; j <= 3; j++)
          box(
            root,
            shell,
            j * 0.2,
            1.8,
            1.25,
            0.095,
            0.24,
            0.035,
            0.01,
          ).rotation.z = -0.42;
        box(head, trim, s * 0.68, 0.88, -0.06, 0.15, 0.24, 1.15, 0.065);
        box(head, dark, 0, 0.72, 0.77, 1.88, 0.15, 0.38, 0.07);
      } else if (scout) {
        const pod = group(torso, s * 1.34, -0.51, 0);
        pod.rotation.z = s * 0.22;
        box(pod, trim, -s * 0.48, 0.15, 0, 0.96, 0.37, 0.49, 0.11);
        cy(pod, dark, 0, 0, 0, 0.69, 0.64);
        cy(pod, bone, 0, 0.02, 0, 0.73, 0.42);
        cy(pod, accent, 0, -0.24, 0, 0.705, 0.119);
        cy(pod, "!#70ffe1", 0, -0.342, 0, 0.657, 0.078);
        const rot = group(pod, 0, 0.329, 0);
        fans.push(rot);
        for (let j = 0; j < 4; j++)
          box(rot, trim, 0, 0, 0, 1.23, 0.061, 0.122, 0.028).rotation.y =
            (j * Math.PI) / 4;
        cy(rot, accent, 0, 0.059, 0, 0.19, 0.123);
        for (let j = 0; j < 3; j++)
          cy(pod, "!#70ffe1", 0, -0.62 - j * 0.23, 0, 0.53 - j * 0.11, 0.036);
        const fin = group(torso, s * 1.24, 0.95, -0.66);
        fin.rotation.z = -s * 0.57;
        box(fin, bone, 0, 0.31, 0, 0.52, 2.31, 0.54, 0.22);
        for (let j = 0; j < 3; j++)
          box(
            fin,
            accent,
            0,
            0.64 + j * 0.17,
            0.265,
            0.35,
            0.073,
            0.056,
            0.022,
          );
      } else {
        const leg = group(root, s * (swift ? 0.63 : 0.78), 0, -s * 0.19);
        legs.push(leg);
        leg.rotation.y = s * 0.19;
        box(leg, black, 0, 1.82, 0, 0.88, 1.05, 0.96, 0.2).rotation.x = -0.23;
        box(leg, shell, 0, 1.55, 0.13, 1, 1.05, 1.05, 0.24).rotation.x = -0.22;
        cy(leg, dark, 0, 1.15, 0.2, 0.41, 1.11, "x");
        cy(leg, trim, s * 0.56, 1.15, 0.2, 0.275, 0.07, "x");
        box(leg, dark, 0, 0.78, 0.03, 1.02, 0.91, 1.22, 0.2);
        box(
          leg,
          swift ? dark : shell,
          0,
          0.92,
          0.41,
          1.15,
          0.85,
          0.87,
          0.18,
        ).rotation.x = -0.15;
        box(leg, accent, 0, 1.13, 0.857, 0.71, 0.076, 0.042, 0.02);
        box(leg, black, 0, 0.19, 0.21, 1.27, 0.38, 1.94, 0.14);
        box(leg, trim, 0, 0.43, 0.27, 1.23, 0.45, 1.87, 0.17);
        box(leg, shell, 0, 0.52, 0.79, 1.25, 0.45, 1.02, 0.18);
        for (let n = -2; n <= 2; n++)
          box(leg, dark, 0, 0.12, 0.23 + n * 0.357, 1.285, 0.24, 0.22, 0.045);
        for (let n = 0; n < 3; n++)
          box(
            leg,
            black,
            (n - 1) * 0.24,
            0.47,
            1.302,
            0.115,
            0.06,
            0.028,
            0.014,
          );
        if (swift) {
          leg.scale.set(0.83, 1.05, 0.87);
          const wing = group(torso, s * 1.27, 0.96, -0.86);
          wing.rotation.z = -s * 0.87;
          box(wing, shell, 0, 0.82, 0, 0.42, 2.24, 0.72, 0.17);
          for (let j = 0; j < 2; j++)
            box(
              wing,
              bone,
              0,
              1.41 + j * 0.16,
              0.355,
              0.29,
              0.088,
              0.05,
              0.018,
            );
          box(
            head,
            black,
            s * 0.43,
            0.48,
            0.739,
            0.88,
            0.14,
            0.36,
            0.065,
          ).rotation.z = s * 0.055;
        }
      }
      for (const [r, x, c] of [
        [0.43, 0.86, black],
        [0.36, 0.94, accent],
        [0.27, 1.01, dark],
        [0.18, 1.05, trim],
        [0.095, 1.09, bone],
      ] as const)
        cy(head, c, s * x, 0.26, 0, r, 0.12, "x");
      if (s === 1 || scout) {
        cy(head, trim, s * 0.745, 0.87, -0.36, 0.052, 0.96);
        cy(head, black, s * 0.745, 0.82, -0.36, 0.095, 0.46);
        cy(head, accent, s * 0.745, 1.36, -0.36, 0.058, 0.13);
      }
      box(
        head,
        swift ? bone : accent,
        s * 0.32,
        0.884,
        0.01,
        0.125,
        0.045,
        0.91,
        0.018,
      );
      this.cable(
        torso,
        dark,
        [
          [s * 0.68, 1.55, -0.9],
          [s * 1.08, 2.13, -1],
          [s * 1.61, 2.05, -0.56],
          [s * 1.69, 1.39, -0.29],
        ],
        0.115,
      );
      this.cable(
        torso,
        accent,
        [
          [s * 0.68, 0.19, -0.3],
          [s * 1.08, 0.38, -0.35],
          [s * 1.22, 1, -0.24],
        ],
        0.084,
      );
      const jet = group(torso, s * (swift ? 1.45 : 1.08), 1.5, -1.01);
      jet.rotation.z = swift ? s * 0.13 : -s * 0.11;
      box(
        jet,
        swift ? shell : dark,
        0,
        0.18,
        0,
        0.52,
        swift ? 3.18 : 1.62,
        0.78,
        0.16,
      );
      if (swift || scout)
        box(jet, scout ? bone : dark, 0, 1.25, 0, 0.32, 1.75, 0.52, 0.1);
      const plume = group(jet, 0, -1.41, 0);
      jets.push(plume);
      cy(plume, "!#ff7633", 0, -0.5, 0, 0.2, 1);
      cy(plume, "!#ffde9c", 0, -0.88, 0, 0.14, 0.73);
      const arm = group(torso, s * 1.49, 1.28, 0.04);
      arms.push(arm);
      arm.rotation.z = s * 0.22;
      const pad = group(arm);
      pad.scale.setScalar(swift ? 0.76 : scout ? 0.84 : dock ? 1.1 : 1);
      box(pad, dark, 0, -0.16, 0, 1.25, 1.28, 1.61, 0.37);
      box(
        pad,
        s === 1 && !i ? accent : shell,
        0,
        0.13,
        0,
        1.43,
        1.26,
        1.73,
        0.34,
      );
      this.print(
        pad,
        "0" + (i + 1),
        i === 0 && s < 0 ? dark : bone,
        0,
        0.17,
        0.874,
        0.82,
        0.53,
      );
      for (let j = 0; j < 3; j++)
        box(
          pad,
          black,
          s * 0.72,
          0.1,
          0.28 - j * 0.26,
          0.043,
          0.41,
          0.11,
          0.021,
        ).rotation.x = 0.22;
      for (const j of [-1, 1])
        cy(pad, trim, j * 0.44, -0.218, 0.835, 0.047, 0.06, "z");
      box(arm, black, 0, -0.89, 0, 0.74, 1.19, 0.83, 0.16);
      cy(arm, trim, 0, -1.11, 0.05, 0.435, 1.14, "x");
      cy(arm, black, s * 0.59, -1.11, 0.05, 0.31, 0.09, "x");
      cy(arm, accent, s * 0.644, -1.11, 0.05, 0.18, 0.065, "x");
      const wrist = group(arm, 0, -1.08, 0.06);
      wrists.push(wrist);
      if (scout) arm.scale.set(0.84, 0.61, 0.88);
      if (swift) arm.scale.set(0.88, 0.92, 0.91);
      const cuff = group(wrist, 0, -0.69, 0);
      cuff.scale.setScalar(swift ? 0.74 : scout ? 0.81 : dock ? 1.13 : 1);
      box(cuff, shell, 0, 0, 0, 1.25, 1.19, 1.39, 0.27);
      box(cuff, dark, 0, -0.42, 0, 1.28, 0.34, 1.41, 0.135);
      box(cuff, accent, 0, -0.24, 0, 1.265, 0.11, 1.404, 0.052);
      box(cuff, black, 0, 0.1, 0.696, 0.74, 0.27, 0.055, 0.026);
      for (let j = -1; j <= 1; j++)
        box(
          cuff,
          j === -1 ? "!" + lens : trim,
          j * 0.195,
          0.11,
          0.734,
          0.12,
          0.12,
          0.033,
          0.012,
        );
      cy(wrist, black, 0, -1.39, 0, 0.44, 0.48);
      box(wrist, dark, 0, -1.72, 0, 1.07, 0.64, 0.91, 0.19);
      if (dock) {
        box(wrist, accent, 0, -1.77, 0, 1.185, 0.49, 0.96, 0.15);
        for (const edge of [-1, 1]) {
          const jaw = group(wrist, 0, -1.91, edge * 0.39);
          fingers.push(jaw);
          box(jaw, dark, 0, -0.23, 0, 0.86, 0.58, 0.223, 0.058);
          box(jaw, trim, -s * 0.22, -0.53, 0, 1.29, 0.215, 0.28, 0.052);
          box(jaw, accent, -s * 0.68, -0.427, 0, 0.22, 0.212, 0.285, 0.041);
        }
      } else {
        for (let j = -1; j <= 1; j++) {
          const finger = group(wrist, s * 0.18, -1.81, j * 0.31);
          fingers.push(finger);
          box(finger, trim, 0, -0.21, 0, 0.5, 0.55, 0.276, 0.091);
          box(
            finger,
            black,
            -s * 0.15,
            -0.49,
            0,
            dock ? 0.95 : 0.52,
            0.29,
            0.27,
            0.073,
          );
        }
        box(
          wrist,
          black,
          -s * 0.4,
          -1.78,
          0.41,
          0.44,
          0.55,
          0.45,
          0.12,
        ).rotation.z = -s * 0.31;
      }
    }
    const cargo = group(root, 0, 1, 2.2);
    box(cargo, dark, 0, 0, 0, 2.66, 1.28, 1.12, 0.17);
    for (const s of [-1, 1])
      box(cargo, accent, s * 0.94, 0, 0, 0.19, 1.31, 1.15, 0.07);
    this.print(cargo, "RF", bone, 0, 0, 0.568, 0.61, 0.4);
    if (swift) torso.scale.set(0.88, 1, 0.92);
    if (scout) torso.scale.set(1.06, 1.04, 1.06);
    const trails: T.Mesh[] = [];
    if (swift) {
      for (const jet of jets)
        for (let j = 0; j < 13; j++) {
          const b = j * 2.4;
          const trace = box(
            jet,
            j % 2 ? "!#ffbb4e" : "!#fc4d08",
            0.31 * Math.sin(b),
            0,
            0.31 * Math.cos(b),
            0.031,
            0.19,
            0.031,
            0.012,
          );
          trace.castShadow = false;
          trails.push(trace);
        }
    }
    const sensor = group(head, 0, 1.16, 0);
    sensor.visible = scout;
    cy(sensor, black, 0, 0, 0, 0.64, 0.28);
    cy(sensor, bone, 0, 0.15, 0, 0.56, 0.08);
    box(sensor, "!" + lens, 0, 0, 0.641, 0.36, 0.09, 0.04);
    const beam = this.part(
      sensor,
      this.shape("beam", () => new T.ConeGeometry(1.6, 5, 32, 1, true)),
      new T.MeshBasicMaterial({
        color: lens,
        transparent: true,
        opacity: 0.19,
        depthWrite: false,
        side: T.DoubleSide,
      }),
      0,
      -1.18,
      2.15,
    );
    beam.rotation.x = -Math.PI / 2 + 0.48;
    beam.castShadow = false;
    function pose(t: number, a: number, walking = false) {
      const idle = Math.sin(t * 1.8);
      torso.position.y =
        2.28 + idle * (scout ? 0.133 : 0.034) + (swift ? a * 0.5 : 0);
      fans.forEach((f) => (f.rotation.y = t * 7));
      tracks.forEach((f) => (f.rotation.x = walking ? t * 2 : 0));
      torso.rotation.x = (swift ? 0.155 : 0.046) + a * (swift ? 0.22 : -0.055);
      head.rotation.y = Math.sin(t * 0.78) * 0.155 + 0.1;
      head.rotation.x = 0.038 + Math.sin(t * 1.4) * 0.038 - a * 0.09;
      trails.forEach((o, n) => {
        const u = (t * 1.73 + n * 0.283) % 1;
        o.position.y = -0.37 - u * 1.44;
        o.scale.y = (1 - u) * 1.5;
      });
      sensor.rotation.y = Math.sin(t * (1 + 3 * a)) * 1.28;
      beam.visible = scout && a > 0.01;
      cargo.visible = (!i || dock) && a > 0.05;
      cargo.scale.setScalar(Math.min(1, a * 4));
      cargo.position.y = 0.68 + a * (dock ? 1.21 : 1.47);
      cargo.position.z = 2.56;
      for (let j = 0; j < 2; j++) {
        const s = j * 2 - 1;
        jets[j].visible = swift && a > 0.01;
        jets[j].rotation.z = s * 0.6;
        jets[j].scale.y = a * (1.65 + 0.15 * Math.sin(t * 48));
        arms[j].rotation.x = swift
          ? 0.14 + a * 0.43
          : -0.1 + s * 0.085 + idle * 0.023 - a * 0.24;
        arms[j].rotation.z = s * (0.24 - 0.16 * a);
        wrists[j].rotation.x = -0.48 + s * 0.105 - a * (scout ? 0.4 : 0.46);
        wrists[j].rotation.z = -s * (0.32 + a * 0.028);
        if (!legs[j]) continue;
        legs[j].position.y = walking
          ? Math.max(0, s * Math.sin(t * 6)) * 0.26
          : swift
            ? a * 0.58
            : 0;
        legs[j].rotation.x = walking ? s * Math.cos(t * 6) * 0.145 : 0;
      }
      fingers.forEach((f, n) => {
        if (dock) f.rotation.x = (n % 2 ? -1 : 1) * (0.47 - 0.61 * a);
        else f.rotation.z = (n < 3 ? -1 : 1) * (0.18 + a * 0.43);
      });
    }
    // Omit tiny fasteners when a unit is only a few pixels across on the floor.
    const details: T.Mesh[] = [];
    root.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.computeBoundingSphere();
        if ((o.geometry.boundingSphere?.radius ?? 1) < 0.39) details.push(o);
      }
    });
    pose(0, 0);
    return {
      root, pose, details,
      joints: { torso, head, arms, wrists, legs, fingers, fans, tracks, jets, sensor, cargo, beam, trails },
    };
  }
  dispose() {
    this.shapes.forEach((g) => g.dispose());
    this.paints.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
  }
}
