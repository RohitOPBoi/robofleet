import { useState } from "react";
import { ArrowLeft, BatteryCharging, MapPin } from "lucide-react";
import { frames, size } from "./shift.json";

export default function SampleDesk() {
  const [at, seek] = useState(0);
  const [selected, select] = useState(
    Math.max(
      0,
      frames[0].robots.findIndex((robot, i) =>
        frames.some((f) => f.robots[i][3] !== "IDLE"),
      ),
    ),
  );
  const { tick, robots } = frames[at];
  const [id, x, y, state, battery] = robots[selected];
  return (
    <main className="rf-replay">
      <header>
        <a href="#hangar">
          <ArrowLeft /> Back to hangar
        </a>
        <strong>Recorded sample · Standard scenario</strong>
      </header>
      <div className="rf-replay-grid">
        <section>
          <p className="rf-kicker">RoboFleet / Replay</p>
          <h1>Floor desk</h1>
          <p>
            Drag through recorded ticks or select a robot to inspect its last
            reported cell.
          </p>
          <select
            value={selected}
            aria-label="Robot"
            onChange={(e) => select(+e.target.value)}
          >
            {robots.map(([name], i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
          </select>
          <div className="rf-stats" aria-live="polite">
            <b>
              {id} · {String(state).replace(/_/g, " ")}
            </b>
            <span>
              <MapPin /> Cell ({x}, {y})
            </span>
            <span>
              <BatteryCharging /> {battery}%
            </span>
          </div>
          <p>
            Read-only samples from the simulator. Use the local command centre
            to issue controls.
          </p>
        </section>
        <section>
          <div
            className="rf-grid"
            aria-label="Recorded robot positions"
            style={{
              aspectRatio: size.join("/"),
              backgroundSize: 100 / size[0] + "% " + 100 / size[1] + "%",
            }}
          >
            {robots.map(([name, c, r], i) => (
              <button
                key={name}
                onClick={() => select(i)}
                aria-label={String(name)}
                aria-pressed={i === selected}
                style={{
                  left: ((Number(c) + 0.5) * 100) / size[0] + "%",
                  top: ((Number(r) + 0.5) * 100) / size[1] + "%",
                }}
              />
            ))}
          </div>
          <label>
            Simulation tick {tick}
            <input
              type="range"
              aria-label="Recorded tick"
              value={at}
              max={frames.length - 1}
              onChange={(e) => seek(+e.target.value)}
            />
          </label>
        </section>
      </div>
    </main>
  );
}
