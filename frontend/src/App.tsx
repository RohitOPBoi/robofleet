import { WarehouseEditor } from "./components/WarehouseEditor";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { TopBar } from "./components/TopBar";
import { SidebarNav } from "./components/SidebarNav";
import { OverviewDashboard } from "./components/OverviewDashboard";
import { CanvasMap } from "./components/CanvasMap";
const LazyScene = React.lazy(() => import("./components/Scene3D/Scene3D"));
function Scene3D() {
  return (
    <React.Suspense
      fallback={
        <p role="status" className="cc-loading">
          Loading warehouse...
        </p>
      }
    >
      <LazyScene />
    </React.Suspense>
  );
}
import { OrderBoard } from "./components/OrderBoard";
import { FleetDock } from "./components/FleetDock";
import "./command.css";
import { AlertBanner } from "./components/AlertBanner";

import { SelectedRobotPanel } from "./components/SelectedRobotPanel";
import { EnvironmentModal } from "./components/EnvironmentModal";
import { ControlModals } from "./components/ControlModals";
import { DecisionLogPanel } from "./components/Brain/DecisionLogPanel";
import { ApprovalsDrawer } from "./components/Brain/ApprovalsDrawer";
import { SupervisorCommandBar } from "./components/Brain/SupervisorCommandBar";
import { AISettingsModal } from "./components/Brain/AISettingsModal";
import { ChaosControlModal } from "./components/Chaos/ChaosControlModal";
import { ExceptionsQueueDrawer } from "./components/Chaos/ExceptionsQueueDrawer";
import { AuditLogViewerModal } from "./components/Chaos/AuditLogViewerModal";
import { ReplayTimeline } from "./components/ReplayTimeline";
import {
  pauseSimulation,
  resumeSimulation,
  setSimulationSpeed,
} from "./services/api";
import { setStore, useStore, useWebSocketConnection } from "./store/useStore";
import {
  BatteryCharging,
  Gauge,
  Package,
  Truck,
  Box,
  TriangleAlert,
} from "lucide-react";

const VIEW_MODES: Array<"2d" | "3d" | "split"> = ["2d", "3d", "split"];

export const App: React.FC = () => {
  // Establish persistent WebSocket connection & reactive state
  useWebSocketConnection();
  const store = useStore();
  const {
    activeWorkspaceView,
    isPaused,
    leftPanelOpen,
    rightPanelOpen,
    kpis,
    robots,
    orders,
    viewMode,
    isSupervisorBarOpen,
    theme,
  } = store;

  const liveMetrics = useMemo(() => {
    const robotList = Object.values(robots);
    const orderList = Object.values(orders);
    const totalRobots = robotList.length;
    const moving = robotList.filter(
      (r) => String(r.state).startsWith("MOVING") || r.state === "PICKING",
    ).length;
    const charging = robotList.filter((r) => r.state === "CHARGING").length;
    const avgBattery =
      totalRobots > 0
        ? Math.round(
            robotList.reduce(
              (acc, r) => acc + Number(r.battery_percent ?? 100),
              0,
            ) / totalRobots,
          )
        : 100;
    const delivered = orderList.filter(
      (o) => o.status === "HANDED_OVER",
    ).length;
    const atRisk = orderList.filter((o) => o.at_risk).length;
    const utilPct =
      totalRobots > 0
        ? Math.round((moving / totalRobots) * 100)
        : Math.round((kpis.fleet_utilization ?? 0) * 100);
    return {
      totalRobots,
      moving,
      charging,
      avgBattery,
      delivered: Math.max(delivered, kpis.completed_orders_total ?? 0),
      atRisk: Math.max(atRisk, kpis.at_risk_orders ?? 0),
      utilPct,
      throughput: Math.round(kpis.throughput_orders_per_hr ?? 0),
      queueDepth: kpis.queue_depth ?? 0,
    };
  }, [robots, orders, kpis]);

  // Sync html root class with store theme
  useEffect(() => {
    if (theme === "light") {
      document.documentElement.classList.remove("dark");
      document.documentElement.classList.add("light");
    } else {
      document.documentElement.classList.remove("light");
      document.documentElement.classList.add("dark");
    }
  }, [theme]);

  // Draggable Split Divider State
  const [splitRatio, setSplitRatio] = useState<number>(0.45);
  const [isDraggingSplit, setIsDraggingSplit] = useState<boolean>(false);
  const mainRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isDraggingSplit) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!mainRef.current) return;
      const rect = mainRef.current.getBoundingClientRect();
      const relativeX = e.clientX - rect.left;
      const newRatio = Math.max(0.2, Math.min(0.8, relativeX / rect.width));
      setSplitRatio(newRatio);
    };

    const handleMouseUp = () => {
      setIsDraggingSplit(false);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDraggingSplit]);

  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 1249px)");
    const avoidOverlap = () => {
      if (mobile.matches && leftPanelOpen && rightPanelOpen) {
        setStore({ rightPanelOpen: false });
      }
    };
    avoidOverlap();
    mobile.addEventListener("change", avoidOverlap);
    return () => mobile.removeEventListener("change", avoidOverlap);
  }, [leftPanelOpen, rightPanelOpen]);

  // Global Keyboard shortcuts
  useEffect(() => {
    const applySpeed = async (multiplier: number) => {
      try {
        await setSimulationSpeed(multiplier);
        setStore({ speedMultiplier: multiplier });
      } catch (err) {
        window.dispatchEvent(new Event("control-access"));
      }
    };

    const handleKeyDown = async (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        (activeWorkspaceView === "layout" && e.key !== "Escape") ||
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLButtonElement && e.code === "Space") ||
        target?.isContentEditable
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setStore({ isSupervisorBarOpen: !isSupervisorBarOpen });
        return;
      }

      if (e.key === "Escape") {
        if (
          activeWorkspaceView === "layout" &&
          !document.querySelector("dialog[open]")
        )
          setStore({ activeWorkspaceView: viewMode });
        setStore({
          isEnvironmentModalOpen: false,
          isEStopModalOpen: false,
          isDecisionLogOpen: false,
          isApprovalsDrawerOpen: false,
          isSupervisorBarOpen: false,
          isAISettingsOpen: false,
          isChaosControlOpen: false,
          isExceptionsQueueOpen: false,
          isAuditLogOpen: false,
          selectedRobotId: null,
          cameraMode:
            store.cameraMode === "follow" ? "orbit" : store.cameraMode,
          selectedOrderId: null,
          blockModeActive: false,
        });
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        const nextPaused = !isPaused;
        try {
          if (nextPaused) {
            await pauseSimulation();
          } else {
            await resumeSimulation();
          }
          setStore({ isPaused: nextPaused });
        } catch (err) {
          window.dispatchEvent(new Event("control-access"));
        }
      } else if (e.code === "Digit1") {
        await applySpeed(1.0);
      } else if (e.code === "Digit2") {
        await applySpeed(2.0);
      } else if (e.code === "Digit5") {
        await applySpeed(5.0);
      } else if (e.code === "KeyV") {
        e.preventDefault();
        const nextMode =
          VIEW_MODES[(VIEW_MODES.indexOf(viewMode) + 1) % VIEW_MODES.length];
        setStore({ viewMode: nextMode, activeWorkspaceView: nextMode });
      } else if (e.code === "BracketLeft") {
        setStore({ leftPanelOpen: !leftPanelOpen });
      } else if (e.code === "BracketRight") {
        setStore({ rightPanelOpen: !rightPanelOpen });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    activeWorkspaceView,
    store.cameraMode,
    isPaused,
    leftPanelOpen,
    rightPanelOpen,
    viewMode,
    isSupervisorBarOpen,
  ]);

  const isTwinView =
    activeWorkspaceView === "2d" ||
    activeWorkspaceView === "3d" ||
    activeWorkspaceView === "split";

  return (
    <div className="flex h-screen w-screen overflow-hidden studio-backdrop text-[var(--studio-text-primary)] font-sans">
      {/* Workspace tools */}
      <SidebarNav />

      {/* Main Studio Column */}
      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden relative">
        {/* Simulation controls */}
        <TopBar />

        {/* Floating High-Priority Alert Banner */}
        <AlertBanner />

        {/* Main Operations Workspace */}
        <div className="flex flex-1 overflow-hidden relative min-h-0">
          {/* Left Docked Orders Queue (Visible Directly in Twin Modes) */}
          {isTwinView && leftPanelOpen && (
            <aside className="studio-drawer-left w-64 xl:w-72 flex-shrink-0 h-full pt-2.5 pl-3 pb-2.5 flex flex-col z-20 overflow-hidden">
              <div className="w-full h-full rounded-2xl overflow-hidden border border-[var(--studio-border-strong)] studio-card flex flex-col">
                <OrderBoard />
              </div>
            </aside>
          )}

          {/* Center Canvas Area */}
          <main
            ref={mainRef}
            className="flex-1 min-w-0 h-full relative overflow-hidden flex"
          >
            {activeWorkspaceView === "layout" && <WarehouseEditor />}
            {activeWorkspaceView === "overview" && (
              <div className="w-full h-full overflow-y-auto relative studio-enter">
                <OverviewDashboard />
                <SelectedRobotPanel />
              </div>
            )}

            {isTwinView && (
              <div
                key={activeWorkspaceView}
                className="cc-viewport flex-1 min-w-0 h-full p-2.5 relative overflow-hidden flex"
              >
                <div
                  className="w-full h-full rounded-2xl overflow-hidden border border-[var(--studio-border-strong)] bg-[var(--studio-canvas)] relative"
                  style={{ boxShadow: "var(--studio-shadow)" }}
                >
                  {activeWorkspaceView === "2d" && (
                    <div className="w-full h-full relative">
                      <CanvasMap />
                    </div>
                  )}

                  {activeWorkspaceView === "3d" && (
                    <div className="w-full h-full relative">
                      <Scene3D />
                    </div>
                  )}

                  {activeWorkspaceView === "split" && (
                    <div className="flex w-full h-full relative overflow-hidden">
                      <div
                        style={{ width: `${splitRatio * 100}%` }}
                        className="h-full relative overflow-hidden"
                      >
                        <CanvasMap />
                      </div>

                      {/* Draggable Divider */}
                      <div
                        role="separator"
                        tabIndex={0}
                        aria-orientation="vertical"
                        aria-label="Resize 2D and 3D split view"
                        aria-valuemin={20}
                        aria-valuemax={80}
                        aria-valuenow={Math.round(splitRatio * 100)}
                        onMouseDown={() => setIsDraggingSplit(true)}
                        onKeyDown={(e) => {
                          if (e.key === "ArrowLeft") {
                            e.preventDefault();
                            setSplitRatio((prev) =>
                              Math.max(0.2, +(prev - 0.05).toFixed(2)),
                            );
                          } else if (e.key === "ArrowRight") {
                            e.preventDefault();
                            setSplitRatio((prev) =>
                              Math.min(0.8, +(prev + 0.05).toFixed(2)),
                            );
                          }
                        }}
                        className={`w-1.5 h-full cursor-col-resize z-20 flex items-center justify-center transition-colors duration-150 select-none ${
                          isDraggingSplit
                            ? "bg-[var(--studio-accent-solid)] shadow-md"
                            : "bg-[var(--studio-border-strong)] hover:bg-[var(--studio-accent)]"
                        }`}
                        title="Drag or use Left/Right arrows to resize 2D/3D split view"
                      >
                        <div className="w-0.5 h-8 bg-[var(--studio-text-muted)]/60 rounded-full" />
                      </div>

                      <div
                        style={{ width: `${(1 - splitRatio) * 100}%` }}
                        className="h-full relative overflow-hidden"
                      >
                        <Scene3D />
                      </div>
                    </div>
                  )}

                  <SelectedRobotPanel />
                  {store.isReplayMode && <ReplayTimeline />}
                </div>
              </div>
            )}

            {/* Orders & SLA Focus */}
            {activeWorkspaceView === "orders" && (
              <div className="w-full h-full p-2.5 flex gap-2.5 relative overflow-hidden studio-enter">
                <div className="w-80 xl:w-96 shrink-0 h-full rounded-2xl overflow-hidden border border-[var(--studio-border-strong)] studio-card flex flex-col">
                  <OrderBoard />
                </div>
                <div className="flex-1 min-w-0 h-full rounded-2xl overflow-hidden border border-[var(--studio-border-strong)] bg-[var(--studio-canvas)] relative">
                  <CanvasMap />
                  <SelectedRobotPanel />
                </div>
              </div>
            )}

            {/* Run Replay & Historical Scrubber */}
            {activeWorkspaceView === "replay" && (
              <div className="w-full h-full p-2.5 relative overflow-hidden studio-enter">
                <div className="w-full h-full rounded-2xl overflow-hidden border border-[var(--studio-border-strong)] bg-[var(--studio-canvas)] relative">
                  {viewMode === "3d" ? <Scene3D /> : <CanvasMap />}
                  <SelectedRobotPanel />
                  <ReplayTimeline />
                </div>
              </div>
            )}
          </main>

          {rightPanelOpen && isTwinView && <FleetDock />}
        </div>
        {isTwinView && (
          <footer className="cc-metrics">
            <div>
              <Box />
              <span>Active robots</span>
              <strong>
                {liveMetrics.moving}
                <small> / {liveMetrics.totalRobots}</small>
              </strong>
            </div>
            <div>
              <Gauge />
              <span>Throughput</span>
              <strong>
                {liveMetrics.throughput}
                <small> / hr</small>
              </strong>
            </div>
            <div>
              <Package />
              <span>In queue</span>
              <strong>{liveMetrics.queueDepth}</strong>
            </div>
            <div>
              <Truck />
              <span>Delivered</span>
              <strong>{liveMetrics.delivered}</strong>
            </div>
            <div>
              <TriangleAlert />
              <span>At risk</span>
              <strong>{liveMetrics.atRisk}</strong>
            </div>
            <div>
              <BatteryCharging />
              <span>Avg battery</span>
              <strong>
                {liveMetrics.avgBattery}
                <small>%</small>
              </strong>
            </div>
          </footer>
        )}
      </div>

      {/* Modals & Dialogs */}
      <EnvironmentModal />
      <ControlModals />

      {/* AI Operations Brain Overlays */}
      <DecisionLogPanel />
      <ApprovalsDrawer />
      <SupervisorCommandBar />
      <AISettingsModal />

      {/* Chaos & Resilience Studio Overlays */}
      <ChaosControlModal />
      <ExceptionsQueueDrawer />
      <AuditLogViewerModal />
    </div>
  );
};

export default App;
