import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Clock3,
  MoonStar,
} from "lucide-react";
import Store from "./Miniature";
import "@fontsource-variable/fredoka/index.css";
import "@fontsource-variable/nunito-sans/index.css";
import "./night.css";

const Miniature = React.memo(Store);

const sample = import.meta.env.VITE_STATIC_DEMO === "true";

const Studio = sample
  ? lazy(() => import("./SampleDesk"))
  : lazy(() => import("./App"));

const shift = [
  [
    "Order received",
    "The ten-minute",
    "night shift",
    "A ticket lands in a dark store. Help a little picker get the order through the aisles before the van leaves.",
    "Plan the route",
  ],
  [
    "Route planning",
    "Light up",
    "the aisle",
    "The planner reserves space along the mint line. Drop a crate on the path and watch the picker find a way around it.",
    "Follow the picker",
  ],
  [
    "Picking",
    "One box",
    "on board",
    "The picker stops beside the shelf. It needs a clear path to packing before it can hand off the carton.",
    "Check the crossing",
  ],
  [
    "Deadlock",
    "After you,",
    "little bot",
    "Two pickers want the same stretch of floor. One backs into a passing bay so the other can get through.",
    "Follow the spill",
  ],
  [
    "Incident",
    "A spill and",
    "a flat battery",
    "The shortcut is wet. Our picker is out of charge. The order needs a dry route and another robot to finish the job.",
    "Review the fix",
  ],
  [
    "Supervisor review",
    "Send in",
    "a spare?",
    "The suggested fix sends a charged picker around the spill. You decide whether to release the replacement.",
    "Approve reroute",
  ],
  [
    "Dispatch",
    "Packed and",
    "out the door",
    "The spare reaches the rollers. The carton is sealed and ready for the van. Try the route again or take the controls.",
    sample ? "Open sample desk" : "Open command centre",
  ],
];

function Brand() {
  return (
    <a className="rf-brand" href="#story" aria-label="RoboFleet story">
      <svg width="49" height="46" viewBox="0 0 49 46" aria-hidden="true">
        <path d="M26 12l6-8" stroke="#ff994c" strokeWidth="4" />
        <circle cx="33" cy="5" r="4" fill="#ffbe7a" />
        <rect x="1" y="11" width="46" height="33" rx="15" fill="#c2532c" />
        <rect x="1" y="9" width="46" height="32" rx="14" fill="#ff984c" />
        <rect x="6" y="15" width="36" height="21" rx="10" fill="#111f38" />
        <path
          d="M17 24v4m14-4v4"
          stroke="#92ffe1"
          strokeWidth="5"
          strokeLinecap="round"
        />
      </svg>
      RoboFleet
    </a>
  );
}

export default function Night() {
  const [desk, setDesk] = useState(location.hash === "#app");
  const [step, setStep] = useState(0);
  const [decision, decide] = useState<"hold" | "go" | null>(null);
  const dial = useRef<HTMLTimeElement>(null);
  const rail = useRef<HTMLInputElement>(null);
  const last = shift.length - 1;
  const chapter = shift[step];
  const go = (index: number) => {
    window.scrollTo({
      top: index * innerHeight,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  };
  useEffect(() => {
    function route() {
      const enter = location.hash === "#app";
      const change = () => {
        setDesk(enter);
        setStep(0);
        decide(null);
        window.scrollTo(0, 0);
      };
      if (
        document.startViewTransition &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        document.startViewTransition(change);
      else change();
    }
    window.addEventListener("hashchange", route);
    return () => window.removeEventListener("hashchange", route);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("rf-reading", !desk);
    function tick() {
      const progress = desk
        ? step
        : Math.max(0, Math.min(last, scrollY / innerHeight));
      if (!desk) setStep(Math.round(progress));
      const seconds = Math.round(600 * (1 - progress / last));
      if (dial.current)
        dial.current.textContent = [Math.floor(seconds / 60), seconds % 60]
          .map((n) => String(n).padStart(2, "0"))
          .join(":");
      if (rail.current) rail.current.value = String(progress);
    }
    tick();
    window.addEventListener("scroll", tick);
    window.addEventListener("resize", tick);
    return () => {
      window.removeEventListener("scroll", tick);
      window.removeEventListener("resize", tick);
    };
  }, [desk, step]);

  if (desk)
    return (
      <Suspense
        fallback={
          <div className="rf-loading" role="status">
            Opening the command centre…
          </div>
        }
      >
        <Studio />
      </Suspense>
    );
  const hold = step === 6 && decision !== "go";
  return (
    <main id="story" className="rf-night" style={{ height: "calc(600vh + 100dvh)" }}>
      <div className="rf-pin">
        <header className="rf-top">
          <Brand />
          <div className="rf-label">
            <MoonStar size={17} />
            Illustrated sample shift
          </div>
          <a className="rf-skip" href="#app">
            Skip to app <ArrowUpRight size={18} />
          </a>
        </header>
        <div className="rf-scene">
          <section key={step} className="rf-copy" aria-live="polite">
            <div className="rf-kicker">
              <i /> {hold ? "Awaiting approval" : chapter[0]}
            </div>
            <h1>
              {hold ? "On hold" : chapter[1]}
              <br />
              <em>{hold ? "at the aisle" : chapter[2]}</em>
            </h1>
            <p>
              {hold
                ? "The order is waiting. Return to the supervisor to approve the replacement and see dispatch."
                : chapter[3]}
            </p>
            <div className="rf-actions">
              {step === last && !hold ? (
                <a className="rf-action" href="#app">
                  {chapter[4]} <ArrowUpRight />
                </a>
              ) : (
                <button
                  className="rf-action"
                  onClick={() => {
                    if (step === 5) decide("go");
                    go(hold ? 5 : (step + 1) % 7);
                  }}
                >
                  {hold ? "Review decision" : chapter[4]} <ArrowRight />
                </button>
              )}
              {step === 5 && (
                <button
                  className="rf-hold"
                  onClick={() => {
                    decide("hold");
                    go(6);
                  }}
                >
                  Hold
                </button>
              )}
            </div>
          </section>
          <div className="rf-stage">
            <Miniature
              chapter={hold ? 5 : step}
              approved={decision === "go" && step >= 5}
            />
          </div>
        </div>
        <footer className="rf-track">
          <div className="rf-time">
            <Clock3 />
            <time ref={dial}>10:00</time>
            <span>left</span>
          </div>
          <div className="rf-ruler">
            <input
              ref={rail}
              aria-label="Shift chapter"
              aria-valuetext={chapter[0]}
              type="range"
              min="0"
              max={last}
              step="any"
              defaultValue="0"
              onKeyDown={(e) => {
                if (e.key.startsWith("Arrow")) {
                  e.preventDefault();
                  go(
                    Math.min(
                      last,
                      Math.max(0, step + (/Right|Up/.test(e.key) ? 1 : -1)),
                    ),
                  );
                }
              }}
              onInput={(e) => {
                const n = Number(e.currentTarget.value);
                scrollTo(0, n * innerHeight);
              }}
            />
            {shift.map(([name], i) => (
              <button
                key={name}
                aria-current={step === i ? "step" : undefined}
                aria-label={name}
                title={name}
                onClick={() => go(i)}
              />
            ))}
          </div>
          <div className="rf-turn">
            <span>
              <ArrowDown size={16} />
              Scroll
            </span>
            <button
              disabled={!step}
              aria-label="Previous chapter"
              onClick={() => go(step - 1)}
            >
              <ChevronLeft />
            </button>
            <button
              disabled={step === last}
              aria-label="Next chapter"
              onClick={() => go(step + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </footer>
      </div>
    </main>
  );
}
