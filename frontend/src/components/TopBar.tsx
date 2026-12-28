import React, { useState } from "react";
import { Mark } from "../Mark";
import {
  KeyRound,
  PencilRuler,
  SlidersHorizontal,
  Flame,
  Moon,
  Pause,
  Play,
  RotateCcw,
  StepForward,
  Sun,
  Plus,
  Minus,
  Warehouse,
  ChartNoAxesCombined,
  History,
  Box,
} from "lucide-react";
import {
  setControlToken,
  pauseSimulation,
  restartSimulation,
  resumeSimulation,
  scaleFleet,
  setBrainMode,
  setBrainProvider,
  setSimulationSpeed,
  stepSimulation,
  triggerRush,
} from "../services/api";
import { setStore, useStore } from "../store/useStore";

export const TopBar: React.FC = () => {
  const store = useStore();
  const local = store.environmentDisclosure?.local_controls === true;
  const access = React.useRef<HTMLDialogElement>(null);
  const [hasToken, setHasToken] = useState(false);
  const [problem, setProblem] = useState("");
  const showProblem = () => {
    if (local) {
      setProblem("Command failed. Check the simulator connection and retry.");
      return;
    }
    setProblem(
      "Command failed. Check your token and server connection, then retry.",
    );
    access.current?.showModal();
  };
  React.useEffect(() => {
    const ask = () =>
      access.current
        ? access.current.showModal()
        : setProblem(
            "Command failed. Check the simulator connection and retry.",
          );
    window.addEventListener("control-access", ask);
    return () => {
      window.removeEventListener("control-access", ask);
      setControlToken("");
    };
  }, []);
  const {
    activeWorkspaceView,
    aiMode,
    brainConnectionState,
    environmentDisclosure,
    isPaused,
    robots,
    simTimeMs,
    speedMultiplier,
    staticWorld,
    theme,
  } = store;

  const [rushPending, setRushPending] = useState(false);

  // Format sim time in HH:mm:ss
  const totalSeconds = Math.floor(simTimeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600) % 24;
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const formattedTime = `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;

  const robotCount = Object.keys(robots).length;
  const scenarioRaw =
    environmentDisclosure?.scenario ||
    staticWorld?.meta?.scenario_name ||
    "standard";
  const scenarioBase =
    scenarioRaw.charAt(0).toUpperCase() + scenarioRaw.slice(1);

  const togglePause = async () => {
    const nextPaused = !isPaused;
    try {
      if (nextPaused) {
        await pauseSimulation();
      } else {
        await resumeSimulation();
      }
      setStore({ isPaused: nextPaused });
    } catch (e) {
      if (hasToken || local) showProblem();
    }
  };

  const handleSpeed = async (multiplier: number) => {
    try {
      await setSimulationSpeed(multiplier);
      setStore({ speedMultiplier: multiplier });
    } catch (e) {
      if (hasToken || local) showProblem();
    }
  };

  const handleStep = async () => {
    try {
      if (!isPaused) {
        await pauseSimulation();
        setStore({ isPaused: true });
      }
      await stepSimulation();
    } catch (e) {
      if (hasToken || local) showProblem();
    }
  };

  const handleRestart = async () => {
    try {
      await restartSimulation();
      setStore({
        tick: 0,
        simTimeMs: 0,
        orders: {},
        activeFaults: [],
        alerts: [],
        kpiHistory: [],
        selectedRobotId: null,
      });
    } catch (e) {
      if (hasToken || local) showProblem();
    }
  };

  const handleRush = async () => {
    if (rushPending) return;
    setRushPending(true);
    try {
      await triggerRush(2.5, 300);
    } catch (e) {
      if (hasToken || local) showProblem();
    } finally {
      setTimeout(() => setRushPending(false), 600);
    }
  };

  const toggleTheme = () => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setStore({ theme: nextTheme });
    if (nextTheme === "light") {
      document.documentElement.classList.remove("dark");
      document.documentElement.classList.add("light");
    } else {
      document.documentElement.classList.remove("light");
      document.documentElement.classList.add("dark");
    }
  };

  const handleSelectOperatingMode = async (
    mode: "baseline" | "heuristic" | "ai" | "local_llm",
  ) => {
    try {
      const res =
        mode === "baseline"
          ? await setBrainMode(false)
          : await setBrainProvider(mode);
      if (res) {
        setStore({
          aiMode: res.mode || mode,
          brainProvider: res.provider || mode,
          brainConnectionState: res.connection_state || brainConnectionState,
          brainModelName: res.model_name || "",
        });
      }
    } catch (e) {
      if (hasToken || local) showProblem();
    }
  };

  const saveToken = (value: string) => {
    setControlToken(value.trim());
    setHasToken(Boolean(value.trim()));
    access.current?.close();
  };
  const [expanded, expand] = useState(false);
  const [scaleProblem, report] = useState("");
  const resize = async (count: number) => {
    report("");
    try {
      await scaleFleet(count);
    } catch (error) {
      if (hasToken || local) report((error as Error).message);
    }
  };
  React.useEffect(() => {
    expand(false);
    report("");
  }, [activeWorkspaceView]);
  const editing = activeWorkspaceView === "layout";
  const floor = activeWorkspaceView === store.viewMode;
  return (
    <header className="cc-head">
      <div className="cc-mast">
        <a className="cc-brand" href="#hangar" title="Return to the hangar">
          <Mark />
          RoboFleet
        </a>
        <nav aria-label="Workspace">
          <button
            aria-pressed={floor}
            onClick={() => setStore({ activeWorkspaceView: store.viewMode })}
          >
            <Warehouse />
            Fleet floor
          </button>
          <button
            disabled={store.isReplayMode}
            aria-pressed={editing}
            onClick={() => setStore({ activeWorkspaceView: "layout" })}
          >
            <PencilRuler />
            Layout
          </button>
          <button
            aria-pressed={activeWorkspaceView === "overview"}
            onClick={() => setStore({ activeWorkspaceView: "overview" })}
          >
            <ChartNoAxesCombined />
            Analytics
          </button>
          <button
            aria-pressed={activeWorkspaceView === "replay"}
            onClick={() => setStore({ activeWorkspaceView: "replay" })}
          >
            <History />
            Replay
          </button>
        </nav>
        <div className="cc-tools">
          <span
            className="cc-status"
            data-live={store.connected && !isPaused && !store.isReplayMode}
          >
            {!store.connected
              ? "Offline"
              : store.isReplayMode
                ? "Replay"
                : isPaused
                  ? "Paused"
                  : "Live"}{" "}
            <time>{formattedTime}</time>
          </span>
          <button onClick={toggleTheme} title="Toggle Light/Dark Theme">
            {theme === "light" ? <Moon /> : <Sun />}
          </button>
          {store.environmentDisclosure && !local && (
            <button
              title={hasToken ? "Change control token" : "Set token"}
              onClick={() => access.current?.showModal()}
            >
              <KeyRound />
              <span>{hasToken ? "Token set" : "Set token"}</span>
            </button>
          )}
        </div>
      </div>
      <div className="cc-strip">
        <div className="cc-name">
          <button
            aria-label="DIGITAL TWIN"
            title="Digital twin environment"
            onClick={() => setStore({ isEnvironmentModalOpen: true })}
          >
            <i />
            {scenarioBase} · Digital twin
          </button>
          <h1>
            {editing
              ? "Layout editor"
              : activeWorkspaceView === "overview"
                ? "Analytics"
                : activeWorkspaceView === "replay"
                  ? "Replay"
                  : "Command centre"}
            <span>.</span>
          </h1>
        </div>
        {!editing && !store.isReplayMode && (
          <div className="cc-actions">
            <div className="cc-cluster">
              <button
                className="cc-run"
                onClick={togglePause}
                title={isPaused ? "Resume simulation" : "Pause simulation"}
              >
                <span key={String(isPaused)}>
                  {isPaused ? (
                    <Play fill="currentColor" />
                  ) : (
                    <Pause fill="currentColor" />
                  )}
                  {isPaused ? "Resume" : "Pause"}
                </span>
              </button>
              <button onClick={handleStep} title="Advance one step">
                <StepForward />
              </button>
              <button onClick={handleRestart} title="Restart simulation">
                <RotateCcw />
              </button>
            </div>
            <div className="cc-cluster cc-speeds" aria-label="Simulation speed">
              {[1, 2, 5, 10].map((speed) => (
                <button
                  key={speed}
                  aria-pressed={speedMultiplier === speed}
                  onClick={() => handleSpeed(speed)}
                >
                  {speed}×
                </button>
              ))}
            </div>
            <button
              className="cc-options"
              aria-expanded={expanded}
              title="Simulation options"
              onClick={() => expand(!expanded)}
            >
              <SlidersHorizontal />
            </button>
            {expanded && (
              <div className="cc-advanced">
                <button
                  disabled={rushPending}
                  className="cc-rush"
                  title="Trigger a demand rush"
                  onClick={handleRush}
                >
                  <Flame />
                  Rush
                </button>
                <div className="cc-cluster cc-scale">
                  <button
                    title="Remove one robot"
                    onClick={() => resize(Math.max(1, robotCount - 1))}
                  >
                    <Minus />
                  </button>
                  <span title="Fleet size">
                    <Box />
                    {robotCount}
                  </span>
                  <button
                    title="Add one robot"
                    onClick={() => resize(Math.min(100, robotCount + 1))}
                  >
                    <Plus />
                  </button>
                </div>
                <select
                  value={aiMode}
                  aria-label="Operating mode"
                  onChange={(event) =>
                    handleSelectOperatingMode(
                      event.target.value as Parameters<
                        typeof handleSelectOperatingMode
                      >[0],
                    )
                  }
                >
                  <option value="baseline">Baseline</option>
                  <option value="heuristic">Heuristic</option>
                  <option value="ai">Cloud AI</option>
                  <option value="local_llm">Ollama</option>
                </select>
                {scaleProblem && (
                  <p className="cc-scale-error" role="alert">
                    {scaleProblem}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      {local && problem && (
        <button role="alert" onClick={() => setProblem("")}>
          {problem} ×
        </button>
      )}
      {!local && (
        <dialog
          ref={access}
          aria-label="Control access"
          onClose={(event) => {
            setProblem("");
            event.currentTarget.querySelector("form")?.reset();
          }}
        >
          <form
            method="dialog"
            onSubmit={(event) => {
              event.preventDefault();
              saveToken(
                String(new FormData(event.currentTarget).get("access") || ""),
              );
            }}
          >
            <h2>
              Control access<span>.</span>
            </h2>
            {problem && <p role="alert">{problem}</p>}
            <label>
              Control token
              <input
                name="access"
                type="password"
                autoComplete="off"
                autoFocus
              />
            </label>
            <p>
              Enter the server's ROBOFLEET_TOKEN or load a local text file. The
              token stays in memory until you leave this console. Apply a blank
              value to forget it.
            </p>
            <input
              type="file"
              accept=".txt"
              aria-label="Load token file"
              onChange={async (event) => {
                const file = event.currentTarget.files?.[0];
                if (!file) return;
                if (file.size > 4096) {
                  setProblem("Choose a token file under 4 KB.");
                  return;
                }
                try {
                  const value = await file.text();
                  if (access.current?.open) saveToken(value);
                } catch {
                  setProblem("Unable to read the token file.");
                }
              }}
            />
            <div>
              <button type="button" onClick={() => access.current?.close()}>
                Cancel
              </button>
              <button className="cc-run">Apply</button>
            </div>
          </form>
        </dialog>
      )}
    </header>
  );
};
