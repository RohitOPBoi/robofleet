import { memo, useEffect, useRef, useState } from "react";
import {
  Check,
  Undo2,
  Redo2,
  Eraser,
  BrickWall,
  Rows3,
  ArrowLeft,
  RotateCcw,
} from "lucide-react";
import {
  warehouseLayout,
  type FloorDraft,
  type FloorSpec,
  type FloorView,
  type Paint,
  type TileEdit,
} from "../services/api";
import { setStore } from "../store/useStore";
import "./warehouse.css";

const brushOptions = [
  ["SHELF", "Rack", Rows3],
  ["WALL", "Wall", BrickWall],
  ["FLOOR", "Erase", Eraser],
] as const;
const tools = [
  ["width", "Width", 16, 48],
  ["height", "Height", 14, 36],
  ["rack_rows", "Rack rows", 1, 8],
  ["rack_length", "Rack length", 4, 40],
  ["aisle_width", "Aisle width", 1, 4],
] as const;
function asDraft({
  width,
  height,
  rack_rows,
  rack_length,
  aisle_width,
  edits,
}: FloorView): FloorDraft {
  return { width, height, rack_rows, rack_length, aisle_width, edits };
}
const key = (p: { x: number; y: number }) => p.x + "," + p.y;
function floor() {
  setStore(stateForFloor);
}
const stateForFloor = {
  activeWorkspaceView: "3d",
  viewMode: "3d",
  cameraMode: "orbit",
  selectedRobotId: null,
  leftPanelOpen: false,
} as const;

export const WarehouseEditor = memo(function WarehouseEditor() {
  const [view, show] = useState<FloorView>();
  const [draft, update] = useState<FloorDraft>();
  const [brush, choose] = useState<Paint>("SHELF");
  const [warning, warn] = useState("");
  const [busy, setBusy] = useState(true);
  const [confirm, ask] = useState(false);
  const undo = useRef<FloorDraft[]>([]),
    redo = useRef<FloorDraft[]>([]);
  const stroke = useRef<{ x: number; y: number } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const initial = useRef<FloorDraft>();
  const [cursor, focus] = useState({ x: 1, y: 1 });
  const request = useRef<AbortController>();
  useEffect(() => {
    const controller = new AbortController();
    warehouseLayout(undefined, true, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        show(result);
        initial.current = asDraft(result);
        update(initial.current);
        setBusy(false);
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          warn(e.message);
          setBusy(false);
        }
      });
    return () => {
      controller.abort();
      request.current?.abort();
    };
  }, []);
  if (!draft || !view)
    return <p className="cc-loading">{warning || "Loading layout…"}</p>;
  const locked = new Set(view.protected_cells.map(key));
  const edits = new Map(draft.edits.map((e) => [key(e), e]));
  const remember = () => {
    undo.current = [...undo.current.slice(-39), draft];
    redo.current = [];
    ask(false);
    warn("");
  };
  const generate = async (next: FloorDraft, apply = false) => {
    request.current?.abort();
    const ctl = new AbortController();
    request.current = ctl;
    setBusy(true);
    warn("");
    ask(false);
    try {
      const result = await warehouseLayout(next, !apply, ctl.signal);
      if (ctl.signal.aborted) return;
      if (apply) {
        floor();
        return;
      }
      show(result);
      update(asDraft(result));
      warn(result.errors?.[0] || "");
    } catch (e) {
      if (!ctl.signal.aborted) warn((e as Error).message);
    } finally {
      if (!ctl.signal.aborted) setBusy(false);
    }
  };
  const adjust = (field: keyof FloorSpec, value: number) => {
    remember();
    const next = { ...draft, [field]: value };
    next.rack_length = Math.min(next.width - 8, next.rack_length);
    if (field === "rack_rows")
      next.height = Math.max(
        next.height,
        12 + (value - 1) * (2 + next.aisle_width),
      );
    next.rack_rows = Math.min(
      next.rack_rows,
      1 + Math.floor((next.height - 12) / (2 + next.aisle_width)),
    );
    next.edits = next.edits.filter(
      (c) => c.x < next.width - 1 && c.y < next.height - 1,
    );
    void generate(next);
  };
  function history(back: boolean) {
    const from = back ? undo : redo,
      to = back ? redo : undo;
    const next = from.current.pop();
    if (!next || !draft) return;
    to.current.push(draft);
    void generate(next);
  }
  function paint(x: number, y: number) {
    if (
      !draft ||
      busy ||
      x < 0 ||
      y < 0 ||
      x >= draft.width ||
      y >= draft.height
    )
      return;
    const from = stroke.current ?? { x, y };
    if (!stroke.current) remember();
    stroke.current = { x, y };
    const n = Math.max(Math.abs(from.x - x), Math.abs(from.y - y), 1);
    const changes: TileEdit[] = [];
    for (let i = 1; i <= n; i++) {
      const point = {
        x: Math.round(from.x + ((x - from.x) * i) / n),
        y: Math.round(from.y + ((y - from.y) * i) / n),
      };
      if (!locked.has(key(point))) changes.push({ ...point, cell_type: brush });
    }
    if (changes.length)
      update((prev) => {
        if (!prev) return prev;
        const map = new Map(prev.edits.map((c) => [key(c), c]));
        for (const tile of changes) map.set(key(tile), tile);
        return { ...prev, edits: [...map.values()] };
      });
  }
  const point = (event: React.PointerEvent<SVGSVGElement>) => {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      matrix.inverse(),
    );
    const x = Math.floor(p.x),
      y = Math.floor(p.y);
    focus({ x, y });
    paint(x, y);
  };
  return (
    <section className="we">
      <div className="we-board">
        <div className="we-caption">
          <button onClick={floor}>
            <ArrowLeft size={15} />
            Floor
          </button>
          <span>
            {draft.width} × {draft.height} cells
          </span>
          <button
            title="Undo"
            disabled={busy || !undo.current.length}
            onClick={() => history(true)}
          >
            <Undo2 size={17} />
          </button>
          <button
            title="Redo"
            disabled={busy || !redo.current.length}
            onClick={() => history(false)}
          >
            <Redo2 size={17} />
          </button>
        </div>
        <svg
          ref={svg}
          role="application"
          tabIndex={0}
          aria-label="Warehouse grid. Use the arrow keys and space to paint."
          viewBox={"0 0 " + draft.width + " " + draft.height}
          onPointerDown={(e) => {
            if (busy || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            point(e);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e);
          }}
          onLostPointerCapture={() => (stroke.current = null)}
          onKeyDown={(e) => {
            if (e.key.startsWith("Arrow")) {
              e.preventDefault();
              e.stopPropagation();
              focus({
                x: Math.max(
                  0,
                  Math.min(
                    draft.width - 1,
                    cursor.x +
                      Number(e.key === "ArrowRight") -
                      Number(e.key === "ArrowLeft"),
                  ),
                ),
                y: Math.max(
                  0,
                  Math.min(
                    draft.height - 1,
                    cursor.y +
                      Number(e.key === "ArrowDown") -
                      Number(e.key === "ArrowUp"),
                  ),
                ),
              });
            } else if (e.key === " " || e.key === "Enter") {
              e.preventDefault();
              e.stopPropagation();
              paint(cursor.x, cursor.y);
              stroke.current = null;
            }
          }}
        >
          {view.layout.cells.map(({ pos, cell_type }) => {
            const id = key(pos),
              type = edits.get(id)?.cell_type ?? cell_type;
            return (
              <g
                key={id}
                transform={"translate(" + pos.x + " " + pos.y + ")"}
                data-tile={type}
              >
                <rect x=".035" y=".035" width=".93" height=".93" rx=".13" />
                {type === "SHELF" && <path d="M.2 .3H.8 M.2 .5H.8 M.2 .7H.8" />}
                {locked.has(id) && type === "FLOOR" && (
                  <circle cx=".5" cy=".5" r=".1" fill="#97978c" />
                )}
                <title>
                  {type.toLowerCase()} ({id})
                  {locked.has(id) ? " · Reserved" : ""}
                </title>
              </g>
            );
          })}
          <rect
            className="we-cursor"
            x={cursor.x}
            y={cursor.y}
            width="1"
            height="1"
            stroke="#ff5412"
            strokeWidth=".12"
            fill="none"
          />
        </svg>
        <div className="we-key">
          <span>Station</span>
          <span>Charging</span>
          <span>Parking</span>
          <span>Reserved</span>
        </div>
      </div>
      <aside>
        <h2>Draw on the grid</h2>
        <div className="we-brush">
          {brushOptions.map(([kind, label, Icon]) => (
            <button
              key={kind}
              aria-pressed={brush === kind}
              onClick={() => choose(kind)}
            >
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>
        <p>Drag to paint. Service points and the outer wall are locked.</p>
        <div className="we-dimensions">
          {tools.map(([field, label, min, max]) => (
            <label key={field}>
              {label}
              <div>
                <button
                  disabled={busy || draft[field] <= min}
                  aria-label={"Decrease " + label}
                  onClick={() => adjust(field, draft[field] - 1)}
                >
                  −
                </button>
                <b>{draft[field]}</b>
                <button
                  disabled={
                    busy ||
                    draft[field] >=
                      (field === "rack_length"
                        ? draft.width - 8
                        : field === "rack_rows"
                          ? Math.min(
                              8,
                              1 + Math.floor(24 / (draft.aisle_width + 2)),
                            )
                          : max)
                  }
                  aria-label={"Increase " + label}
                  onClick={() => adjust(field, draft[field] + 1)}
                >
                  +
                </button>
              </div>
            </label>
          ))}
        </div>
        {warning && <p role="alert">{warning}</p>}
        <p>
          {confirm
            ? "Applying starts a new run. Current orders and robot positions will reset."
            : "The live floor keeps running until you apply."}
        </p>
        <div className="we-save">
          <button
            disabled={busy}
            title={confirm ? "Cancel" : "Revert draft"}
            onClick={() => {
              if (confirm) {
                ask(false);
                return;
              }
              remember();
              void generate(initial.current!);
            }}
          >
            {confirm ? "Cancel" : <RotateCcw size={16} />}
          </button>
          <button
            disabled={busy}
            onClick={() => (confirm ? void generate(draft, true) : ask(true))}
          >
            <Check size={17} />
            {busy ? "Updating…" : confirm ? "Start new run" : "Apply layout"}
          </button>
        </div>
      </aside>
    </section>
  );
});
