import type { Coordinate, Robot, StaticWorld } from "../types/generated";
import { units } from "../hangar/units";

export interface Activity {
  task_type: string;
  dwell_ticks: number;
  dwell_total: number;
  order_ids: string[];
  sku_id?: string;
  bin_id?: string;
  bin_cell?: Coordinate;
  target_cell?: Coordinate;
  station_id?: string;
  quantity?: number;
  level?: number;
  route?: Coordinate[];
}
export interface FleetRobot extends Robot {
  carrying?: string[];
  activity?: Activity;
}
export function modelIndex(id: string) {
  const index = Number(id.match(/\d+$/)?.[0] ?? 1);
  return Math.max(0, index - 1) % units.length;
}
export const identity = (id: string) => units[modelIndex(id)];

export function loadState(robot: FleetRobot) {
  const a = robot.activity;
  const loaded = !!robot.carrying?.length;
  const handling = robot.state === "PICKING" && !!a?.dwell_total;
  const returning = a?.task_type === "RETURN_BIN";
  const phase = handling
    ? loaded
      ? "deliver"
      : "pickup"
    : loaded
      ? "carry"
      : "empty";
  const progress = handling
    ? Math.max(0, Math.min(1, a.dwell_ticks / a.dwell_total))
    : 0;
  return { phase, progress, returning } as const;
}
export function operation(r: FleetRobot) {
  const { phase, returning } = loadState(r);
  if (r.fault_code) return "Stopped";
  if (phase === "pickup") return "Picking up";
  if (phase === "deliver") return returning ? "Restocking" : "Handing off";
  if (String(r.state) === "WAITING") return "Waiting";
  if (returning) return "Returning bin";
  if (phase === "carry") return "Delivering";
  if (r.activity?.task_type === "FETCH_BIN") return "To shelf";
  return r.state.replace(/_/g, " ").toLowerCase();
}
export function product(world: StaticWorld | null, r: FleetRobot) {
  const sku = r.activity?.sku_id;
  return sku ? world?.skus?.[sku] : undefined;
}
export function cargoColor(category?: string) {
  const palette = [
    "#f3ac25",
    "#d75832",
    "#9db783",
    "#33918d",
    "#facd75",
    "#bf9075",
  ];
  let index = 0;
  for (const c of category || "")
    index = (index * 31 + c.charCodeAt(0)) % palette.length;
  return palette[index];
}
export function position(r: FleetRobot) {
  const { from_coord: from, to_coord: to, progress: t } = r.motion;
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
}
