import { useMemo, useState } from "react";
import {
  Package,
  ChevronDown,
  Check,
  Search,
  X,
  Clock3,
  AlertCircle,
} from "lucide-react";
import { useStore, setStore } from "../store/useStore";
import type { Order, OrderStatus } from "../types/generated";
import "./orders.css";

const stages = [
  "Received",
  "Planned",
  "Retrieving",
  "Picking",
  "Consolidating",
  "Packed",
  "Ready for dispatch",
  "Delivered",
];
const phase: Record<OrderStatus, number> = {
  RECEIVED: 0,
  QUEUED: 0,
  PLANNED: 1,
  RETRIEVING: 2,
  AT_STATION: 3,
  PICKING: 3,
  CONSOLIDATING: 4,
  PACKED: 5,
  READY_FOR_DISPATCH: 6,
  HANDED_OVER: 7,
  CANCELLED: -1,
  FAILED: -1,
  FAILED_PARTIAL: -1,
};
const captions: Partial<Record<OrderStatus, string>> = {
  QUEUED: "Queued",
  AT_STATION: "At station",
  CANCELLED: "Cancelled",
  FAILED: "Failed",
  FAILED_PARTIAL: "Partially failed",
};
const filters = {
  Active: (o: Order) => phase[o.status] >= 0 && phase[o.status] < 7,
  Done: (o: Order) => o.status === "HANDED_OVER",
  "At risk": (o: Order) =>
    o.at_risk && phase[o.status] >= 0 && phase[o.status] < 7,
  All: () => true,
};
const tabs = Object.keys(filters) as (keyof typeof filters)[];
function duration(ticks: number, hz: number) {
  const seconds = Math.ceil(Math.abs(ticks) / hz);
  return (
    Math.floor(seconds / 60) +
    "m " +
    String(seconds % 60).padStart(2, "0") +
    "s"
  );
}
function Delay({
  delay,
  hz,
}: {
  delay: NonNullable<Order["delay_attribution"]>;
  hz: number;
}) {
  const rows = {
    "Robot wait": delay.waiting_for_robot_ticks,
    Travel: delay.travel_ticks,
    "Station queue": delay.station_queue_ticks,
    Picking: delay.picking_ticks,
    Consolidation: delay.consolidation_ticks,
    Handoff: delay.supervisor_handoff_ticks,
  };
  return (
    <details>
      <summary>Late by {duration(delay.total_lateness_ticks, hz)}</summary>
      {Object.entries(rows).map(([label, value]) => (
        <div className="oj-line" key={label}>
          <span>{label}</span>
          <b>{(value / hz).toFixed(1)}s</b>
        </div>
      ))}
    </details>
  );
}
export function OrderBoard() {
  const {
    orders,
    tick,
    simTimeMs,
    selectedOrderId,
    staticWorld,
    activeWorkspaceView,
    viewMode,
  } = useStore();
  const [tab, setTab] = useState<keyof typeof filters>("Active");
  const [query, search] = useState("");
  const hz =
    tick && simTimeMs ? Math.round((tick * 1000) / simTimeMs) || 10 : 10;
  const list = useMemo(() => {
    const term = query.trim().toLowerCase();
    return Object.values(orders)
      .filter(
        (o) =>
          !term ||
          [
            o.id,
            o.tote_id,
            o.sla_tier,
            ...(o.assigned_robot_ids ?? []),
            ...o.lines.flatMap((l) => [
              l.sku_id,
              staticWorld?.skus?.[l.sku_id]?.name,
            ]),
          ]
            .join(" ")
            .toLowerCase()
            .includes(term),
      )
      .sort((a, b) =>
        tab === "Done"
          ? (b.handover_tick ?? 0) - (a.handover_tick ?? 0)
          : Number(filters["At risk"](b)) - Number(filters["At risk"](a)) ||
            Number(filters.Active(b)) - Number(filters.Active(a)) ||
            b.priority - a.priority ||
            a.deadline_tick - b.deadline_tick,
      );
  }, [orders, query, tab, staticWorld]);
  const results = list.filter(filters[tab]);
  return (
    <section className="oj" aria-label="Fulfillment order journey">
      <div className="oj-top">
        <div className="oj-line">
          <h2>
            <Package size={17} />
            Order journey
          </h2>
          <button
            aria-label="Close orders"
            onClick={() =>
              setStore({
                leftPanelOpen: false,
                activeWorkspaceView:
                  activeWorkspaceView === "orders"
                    ? viewMode
                    : activeWorkspaceView,
              })
            }
          >
            <X size={17} />
          </button>
        </div>
        <label>
          <Search size={15} />
          <input
            type="search"
            aria-label="Search orders"
            placeholder="Find product, order or tote"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <div className="oj-tabs">
          {tabs.map((t) => (
            <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>
              {t}
              <b>{list.filter(filters[t]).length}</b>
            </button>
          ))}
        </div>
      </div>
      <div key={tab} className="oj-list">
        {results.length === 0 && (
          <p>
            {query
              ? "No matching orders"
              : tab === "At risk"
                ? "No orders at risk"
                : tab === "Done"
                  ? "No deliveries yet"
                  : "Waiting for orders"}
          </p>
        )}
        {results.map((o) => {
          const open = o.id === selectedOrderId,
            stage = phase[o.status],
            done = stage === 7;
          const remaining = o.deadline_tick - tick;
          const risk =
            filters["At risk"](o) || (!done && stage >= 0 && remaining <= 0);
          const status = captions[o.status] ?? stages[stage];
          const items = o.lines.reduce((sum, l) => sum + l.quantity, 0);
          const robots =
            o.assigned_robot_ids?.join(", ") || o.assigned_robot_id;
          return (
            <article
              key={o.id}
              data-state={
                done ? "done" : risk || stage < 0 ? "warning" : "live"
              }
              data-open={open}
            >
              <button
                className="oj-summary"
                aria-expanded={open}
                onClick={() =>
                  setStore({ selectedOrderId: open ? null : o.id })
                }
              >
                <span className="oj-line">
                  <strong>{o.id}</strong>
                  <ChevronDown size={15} />
                </span>
                <span className="oj-line">
                  <span className="oj-status">
                    {done ? (
                      <Check size={13} />
                    ) : risk || stage < 0 ? (
                      <AlertCircle size={13} />
                    ) : (
                      <i />
                    )}
                    {status}
                  </span>
                  <span>
                    {items} {items === 1 ? "item" : "items"}
                  </span>
                </span>
                {stage >= 0 && (
                  <span className="oj-progress" aria-hidden="true">
                    {stages.map((s, i) => (
                      <i key={s} data-filled={i <= stage} />
                    ))}
                  </span>
                )}
                <span className="oj-line">
                  <span>{o.sla_tier}</span>
                  {!done && stage >= 0 ? (
                    <time>
                      <Clock3 size={12} />
                      {risk && remaining > 0 ? "At risk · " : ""}
                      {duration(remaining, hz)}{" "}
                      {remaining > 0 ? "left" : "late"}
                    </time>
                  ) : done && o.handover_tick != null ? (
                    <time>
                      {duration(o.handover_tick - o.received_tick, hz)} total
                    </time>
                  ) : null}
                </span>
              </button>
              {open && (
                <div className="oj-body">
                  {stage >= 0 && (
                    <ol>
                      {stages.map((s, i) => (
                        <li
                          key={s}
                          data-past={i < stage || done}
                          aria-current={i === stage ? "step" : undefined}
                        >
                          <i>{(i < stage || done) && <Check size={10} />}</i>
                          {i === stage ? status : s}
                        </li>
                      ))}
                    </ol>
                  )}
                  {robots && (
                    <div className="oj-line">
                      <span>Robots</span>
                      <b>{robots}</b>
                    </div>
                  )}
                  {o.tote_id && (
                    <div className="oj-line">
                      <span>Tote</span>
                      <b>{o.tote_id}</b>
                    </div>
                  )}
                  <h3 className="oj-line">
                    Products<span>Picked</span>
                  </h3>
                  {o.lines.map((l, index) => (
                    <div className="oj-line oj-product" key={l.sku_id + index}>
                      <span title={l.sku_id}>
                        {staticWorld?.skus?.[l.sku_id]?.name || l.sku_id}
                      </span>
                      <b>
                        {l.picked_quantity} / {l.quantity}
                      </b>
                    </div>
                  ))}
                  {o.delay_attribution &&
                    o.delay_attribution.total_lateness_ticks > 0 && (
                      <Delay delay={o.delay_attribution} hz={hz} />
                    )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
