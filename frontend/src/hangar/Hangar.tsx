import { Mark } from "../Mark";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  Orbit,
  Scan,
  Maximize2,
  Play,
  Square,
  MoveHorizontal,
  Boxes,
  View,
} from "lucide-react";
import { units } from "./units";
import type { View as CameraView } from "./render";
import "@fontsource/anton/latin-400.css";
import "@fontsource-variable/manrope/index.css";
import "@fontsource-variable/nunito-sans/index.css";
import "../console.css";
import "./hangar.css";

const sample = import.meta.env.VITE_STATIC_DEMO === "true";
const Console = sample
  ? lazy(() => import("../SampleDesk"))
  : lazy(() => import("../App"));
const url = (name: string) =>
  import.meta.env.BASE_URL + "fleet/" + name + ".webp";

const running = ["Lower cargo", "Cut thrust", "Stop scan", "Release clamps"];
export default function Hangar() {
  const [app, open] = useState(location.hash === "#app");
  const [id, select] = useState(0),
    [floor, layout] = useState(false),
    [active, run] = useState(false),
    [inspect, focus] = useState(false);
  const [rendered, show] = useState(false),
    [fallback, fail] = useState(false);
  const stage = useRef<HTMLCanvasElement>(null);
  const camera = useRef<CameraView>({
    id: 0,
    floor: false,
    active: false,
    inspection: false,
    angle: 0,
  });
  const drag = useRef<{ x: number; angle: number } | null>(null);
  const unit = units[id];
  Object.assign(camera.current, { id, floor, active, inspection: inspect });
  function pick(k: number) {
    select((k + units.length) % units.length);
    run(false);
    focus(false);
    camera.current.angle = 0;
  }
  function mode(next: boolean) {
    layout(next);
    run(false);
    focus(false);
    camera.current.angle = 0;
  }
  useEffect(() => {
    const route = () => {
      const change = () => open(location.hash === "#app");
      if (
        document.startViewTransition &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        document.startViewTransition(change);
      else change();
    };
    window.addEventListener("hashchange", route);
    return () => window.removeEventListener("hashchange", route);
  }, []);
  useEffect(() => {
    if (app) return;
    let dead = false,
      dispose: (() => void) | undefined;
    const el = stage.current!;
    show(false);
    fail(false);
    import("./render")
      .then(({ mount }) => {
        if (dead) return;
        if (!el.getContext("webgl2", { alpha: true, antialias: true })) {
          fail(true);
          return;
        }
        dispose = mount(el, camera.current, () => show(true), pick);
      })
      .catch(() => {
        if (!dead) fail(true);
      });
    return () => {
      dead = true;
      dispose?.();
    };
  }, [app]);
  useEffect(() => {
    if (app) return;
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        if (!fallback && e.target === stage.current)
          camera.current.angle += e.key === "ArrowRight" ? 0.36 : -0.36;
        else pick(id + (e.key === "ArrowRight" ? 1 : -1));
      }
      if (e.key === "Escape") {
        focus(false);
        run(false);
        camera.current.angle = 0;
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [id, app, fallback]);
  if (app)
    return (
      <Suspense
        fallback={<div className="bay-loading">Opening RoboFleet…</div>}
      >
        <Console />
      </Suspense>
    );
  return (
    <main
      className={
        "bay" + (floor ? " is-floor" : "") + (inspect ? " zoomed" : "")
      }
      style={{ "--unit": unit.color } as React.CSSProperties}
    >
      <header className="bay-head">
        <button
          className="bay-mark"
          aria-label="RoboFleet home"
          onClick={() => {
            mode(false);
            pick(0);
          }}
        >
          <Mark />
          RoboFleet
        </button>
        <nav aria-label="Showcase">
          <button aria-pressed={!floor} onClick={() => mode(false)}>
            <View />
            Unit lineup
          </button>
          <button aria-pressed={floor} onClick={() => mode(true)}>
            <Boxes />
            Fleet floor
          </button>
        </nav>
        <a href="#app">
          {sample ? "Open replay" : "Command centre"} <ArrowUpRight size={18} />
        </a>
      </header>
      <div className="bay-main">
        <div className="bay-art">
          <div className="bay-orbit">
            <i />
            <i />
            <i />
            <i />
          </div>
          <div className="bay-figure" key={id} aria-hidden>
            0{id + 1}
          </div>
          {!rendered && (
            <img
              key={unit.name + active + floor}
              className="bay-poster"
              src={url(floor ? "floor" : unit.name + (active ? "-action" : ""))}
              alt=""
            />
          )}
          <canvas
            ref={stage}
            tabIndex={fallback ? -1 : 0}
            aria-label={
              floor
                ? "Illustrated warehouse with four units and moving conveyors"
                : unit.name +
                  " concept model. Drag or press left and right to rotate."
            }
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { x: e.clientX, angle: camera.current.angle };
            }}
            onPointerMove={(e) => {
              if (drag.current)
                camera.current.angle =
                  drag.current.angle + (e.clientX - drag.current.x) * 0.012;
            }}
            onPointerUp={(e) => {
              if (
                fallback &&
                drag.current &&
                Math.abs(e.clientX - drag.current.x) > 35
              )
                pick(id + (e.clientX < drag.current.x ? 1 : -1));
              drag.current = null;
            }}
            onPointerCancel={() => (drag.current = null)}
          />
          <div className="bay-tools">
            {!floor && (
              <button
                title="Inspect armor"
                aria-label="Inspect armor"
                aria-pressed={inspect}
                onClick={() => focus(!inspect)}
              >
                {inspect ? <Maximize2 /> : <Scan />}
              </button>
            )}
            <button
              title="Reset view"
              aria-label="Reset view"
              onClick={() => {
                camera.current.angle = 0;
                focus(false);
                run(false);
              }}
            >
              <RotateCcw />
            </button>
          </div>
          <div className="bay-guide">
            <Orbit size={19} />
            {fallback ? "Swipe to switch" : "Drag to rotate"}
          </div>
        </div>
        <section className="bay-copy" key={id + ":" + floor} aria-live="polite">
          <div className="bay-kicker">
            <i />
            {floor ? "Floor view" : unit.role}
          </div>
          <h1>
            {unit.name}
            <span>.</span>
          </h1>
          <p>
            {floor
              ? [
                  "Lift a case at the inbound belt while Forge takes the other end. Select any unit on the floor.",
                  "Fire the thrusters as Vesper shuttles along the rear lane.",
                  "Sweep the aisle between the racks and the loading crew.",
                  "Clamp down on a case as the packing belts run.",
                ][id]
              : unit.text}
          </p>
          <button
            className="bay-act"
            style={{ color: !active && id === 2 ? "white" : undefined }}
            aria-pressed={active}
            onClick={() => {
              if (fallback && floor) mode(false);
              run(!active);
              focus(false);
            }}
          >
            {active ? (
              <Square fill="currentColor" />
            ) : (
              <Play fill="currentColor" />
            )}
            {active ? running[id] : unit.action}
          </button>
          <div className="bay-cycle">
            <button aria-label="Previous unit" onClick={() => pick(id - 1)}>
              <ArrowLeft />
            </button>
            <button aria-label="Next unit" onClick={() => pick(id + 1)}>
              <ArrowRight />
            </button>
            <span>
              0{id + 1} <b>/</b> 0{units.length}
            </span>
          </div>
        </section>
      </div>
      <footer>
        <div className="bay-meta">
          <span>
            <i />
            Fleet roster
          </span>
          <span>
            Concept models <MoveHorizontal size={16} />{" "}
            {sample ? "Recorded replay" : "Live simulator"} available
          </span>
        </div>
        <div className="bay-cast">
          {units.map((r, i) => (
            <button
              key={r.name}
              aria-pressed={id === i}
              onClick={() => pick(i)}
              style={{ "--tint": r.color } as React.CSSProperties}
            >
              <div className="bay-thumb">
                <img alt="" src={url(r.name)} />
              </div>
              <span>
                <b>{r.name}</b>
                <small>{r.role}</small>
              </span>
              <span className="bay-index">0{i + 1}</span>
            </button>
          ))}
        </div>
      </footer>
    </main>
  );
}
