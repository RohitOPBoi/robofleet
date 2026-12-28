import { useState } from "react";
import { Search, X, Crosshair } from "lucide-react";
import { setStore, useStore } from "../store/useStore";
import { AlertDrawer } from "./AlertDrawer";
import { EventFeed } from "./EventFeed";

import { identity, operation, product } from "../store/robotActivity";
export function FleetDock() {
  const {
    robots,
    staticWorld,
    activeRightTab,
    alerts,
    selectedRobotId,
    activeWorkspaceView,
    cameraMode,
  } = useStore();
  const [filter, search] = useState("");
  const units = Object.values(robots);
  const results = units.filter((r) =>
    [
      r.id,
      identity(r.id).name,
      operation(r),
      r.state,
      product(staticWorld, r)?.name,
    ]
      .join(" ")
      .toLowerCase()
      .includes(filter.trim().toLowerCase()),
  );
  const count = alerts.filter((a) => !a.cleared).length;
  return (
    <aside
      className="cc-dock studio-drawer-right"
      aria-label="Fleet and activity"
    >
      <div className="cc-tabs">
        {(["fleet", "alerts", "events"] as const).map((tab) => (
          <button
            key={tab}
            aria-pressed={activeRightTab === tab}
            onClick={() => setStore({ activeRightTab: tab })}
          >
            {tab}
            {tab === "alerts" && count > 0 && <b>{count}</b>}
          </button>
        ))}
        <button
          aria-label="Close fleet panel"
          onClick={() => setStore({ rightPanelOpen: false })}
        >
          <X size={15} />
        </button>
      </div>
      <div key={activeRightTab} className="cc-pane">
        {activeRightTab === "alerts" ? (
          <AlertDrawer />
        ) : activeRightTab === "events" ? (
          <EventFeed />
        ) : (
          <>
            <label className="cc-search">
              <Search size={15} />
              <input
                type="search"
                placeholder="Find robot or state"
                aria-label="Find robot or state"
                value={filter}
                onChange={(e) => search(e.target.value)}
              />
              <span>{results.length}</span>
            </label>
            <div className="cc-list">
              {results.map((r) => {
                const selected = selectedRobotId === r.id;
                const power = Math.round(r.battery_percent ?? 100);
                const tracking = ["3d", "split"].includes(activeWorkspaceView);
                return (
                  <button
                    key={r.id}
                    aria-pressed={selected}
                    title={tracking ? "Follow " + r.id : "Inspect " + r.id}
                    onClick={() =>
                      setStore({
                        selectedRobotId: selected ? null : r.id,
                        cameraMode:
                          tracking && !selected
                            ? "follow"
                            : cameraMode === "follow"
                              ? "orbit"
                              : cameraMode,
                        rightPanelOpen: window.innerWidth >= 780,
                      })
                    }
                  >
                    <img
                      className="cc-carrier"
                      src={
                        import.meta.env.BASE_URL +
                        "fleet/" +
                        identity(r.id).name +
                        ".webp"
                      }
                      alt=""
                    />
                    <span>
                      <strong>
                        {identity(r.id).name} <em>{r.id}</em>
                      </strong>
                      <small>{operation(r)}</small>
                    </span>
                    <span className="cc-power">
                      {power}%
                      <i>
                        <b style={{ width: power + "%" }} />
                      </i>
                    </span>
                    <Crosshair size={16} />
                  </button>
                );
              })}
              {!results.length && (
                <p>
                  {units.length
                    ? "No matching units"
                    : "Waiting for fleet data…"}
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
