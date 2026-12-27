import { useRef, useState } from "react";
import "./mini.css";

const point = (x: number, y: number) => [
  380 + (x - y) * 39,
  170 + (x + y) * 19.5,
];
const stops = [2, 4, 6];
const paints = [
  ["tile", "#8495cd", "#445c94", "#2c4376"],
  ["wall", "#6076ac", "#314876", "#243961"],
  ["rim", "#758ec9", "#3c5087", "#22345b"],
  ["cream", "#fffbe4", "#ffe7ba", "#c18c70"],
  ["clay", "#ffcd7b", "#ff8837", "#bf492b"],
  ["mint", "#ddfff0", "#88e2c9", "#3a9a9b"],
  ["black", "#42527a", "#1d2947", "#111b34"],
  ["glass", "#49608b", "#1a2d4d", "#0d162a"],
];

// The illustrated aisle has a passing lane on either side.
function route(block: number | null, spill: boolean) {
  const queue = [[[0, 4]]];
  const visited = new Set(["0,4"]);
  while (queue.length) {
    const path = queue.shift()!;
    const [x, y] = path[path.length - 1];
    if (x === 8 && y === 4) return path;
    for (const next of [
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
      [x - 1, y],
    ]) {
      const [a, b] = next;
      if (a < 0 || a > 8 || b < 3 || b > 5 || visited.has(String(next)))
        continue;
      if (b === 4 && (a === block || (spill && a === 5))) continue;
      visited.add(String(next));
      queue.push([...path, next]);
    }
  }
  return [];
}

function Parcel({ tone = "clay" }: { tone?: string }) {
  return (
    <g>
      <ellipse
        cy="1"
        rx="34"
        ry="13"
        fill="#0c163d"
        opacity=".42"
        filter="url(#rfBlur)"
      />
      <path
        d="M-32 -43 Q-32 -48 -25 -51 L-5 -61 Q0 -63 6 -61 L27 -51 Q33 -48 33 -42 L33 -9 Q33 -4 27 -1 L6 10 Q0 13 -6 10 L-27 0 Q-32 -3 -32 -9Z"
        fill={"url(#rf" + tone + ")"}
      />
      <path
        d="M0 -30L32 -46V-9Q32 -4 27 -1L5 10L0 11Z"
        fill="#72353e"
        opacity=".31"
      />
      <path d="M-30 -46L0 -31L31 -46L0 -61Z" fill="#fff1b8" opacity=".45" />
      <path d="M-20 -55L11 -39V-24L20 -29V-43L-11 -59Z" fill="#fff0c7" />
      <path
        d="M-24 -27L-10 -20M-24 -20L-17 -17"
        stroke="#984535"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </g>
  );
}

function Shelf({ x, y, low = false }: { x: number; y: number; low?: boolean }) {
  return (
    <g transform={"translate(" + point(x, y) + ") skewY(26.565)"}>
      <path
        d="M0 0h108l36 -36H36Z"
        fill="#142249"
        opacity=".65"
        filter="url(#rfBlur)"
      />
      <rect
        y={low ? -40 : -93}
        width="108"
        height={low ? 42 : 95}
        rx="7"
        fill="url(#rfblack)"
      />
      <path
        transform={low ? "scale(1 .48)" : ""}
        d="M106 -89l32 -31v85L106 0Z"
        fill="#293962"
      />
      {(low ? [0] : [0, 1]).map((row) => (
        <g key={row} transform={"translate(0," + -45 * row + ")"}>
          {[0, 1, 2, 3].map((i) => (
            <g key={i} transform={"translate(" + (7 + i * 24) + ",-7)"}>
              <rect
                y={-28 + (i % 2) * 5}
                width="21"
                height={28 - (i % 2) * 5}
                rx="5"
                fill={
                  "url(#rf" +
                  ["clay", "cream", "mint", "cream"][(i + row + x) % 4] +
                  ")"
                }
              />
              <rect
                x="5"
                y="-16"
                width="10"
                height="5"
                rx="2"
                fill="#fff9db"
                opacity=".82"
              />
            </g>
          ))}
          <rect
            x="-2"
            y="-8"
            width="113"
            height="9"
            rx="4"
            fill="url(#rfrim)"
          />
        </g>
      ))}
      <g transform={"translate(0," + (low ? -38 : -84) + ")"}>
        <path
          d="M-2 0L28 -30Q31 -33 37 -33H134Q144 -33 138 -27L110 1Z"
          fill="#91a2ce"
        />
        <rect
          x="-3"
          y="-3"
          width="114"
          height="10"
          rx="5"
          fill="url(#rfcream)"
        />
        <path d="M7 -2H102" stroke="white" strokeWidth="2" opacity=".6" />
      </g>
    </g>
  );
}

function Bot({ small = false, low = false, picked = false }) {
  return (
    <g transform={small ? "scale(-.72 .72)" : "scale(1)"}>
      <ellipse
        rx="61"
        ry="18"
        cy="2"
        fill="#0b1834"
        opacity=".6"
        filter="url(#rfBlur)"
      />
      {[-36, 30].map((x) => (
        <g key={x} transform={"translate(" + x + ",-9)"}>
          <rect
            x="-16"
            y="-24"
            width="32"
            height="38"
            rx="15"
            fill="url(#rfblack)"
          />
          <ellipse cx="-6" cy="-4" rx="10" ry="13" fill="#556384" />
          <ellipse cx="-7" cy="-4" rx="5" ry="7" fill="#202441" />
        </g>
      ))}
      <rect
        x="-48"
        y="-63"
        width="96"
        height="52"
        rx="24"
        fill={small ? "url(#rfmint)" : "url(#rfclay)"}
      />
      <path
        d="M-35 -27Q-19 -17 24 -23"
        fill="none"
        stroke="#ffd280"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <g className="rf-head">
        <path d="M-23 -94L-31 -123" stroke="#ffdb9d" strokeWidth="7" />
        <circle
          cx="-32"
          cy="-124"
          r="11"
          fill={low ? "#ff644d" : "url(#rfclay)"}
        />
        <circle cx="-35" cy="-128" r="3" fill="#fff7ce" />
        <rect
          x="-58"
          y="-99"
          width="116"
          height="64"
          rx="29"
          fill={small ? "url(#rfmint)" : "url(#rfclay)"}
        />
        <rect
          x="-54"
          y="-109"
          width="107"
          height="74"
          rx="31"
          fill="url(#rfcream)"
        />
        <path
          d="M-37 -96Q-28 -105 0 -104"
          stroke="#fffeef"
          strokeWidth="5"
          fill="none"
          strokeLinecap="round"
        />
        <rect
          x="-33"
          y="-98"
          width="85"
          height="54"
          rx="23"
          fill="url(#rfglass)"
        />
        <ellipse cx="-48" cy="-69" rx="11" ry="17" fill="url(#rfclay)" />
        <ellipse cx="-50" cy="-70" rx="5" ry="10" fill="#ffc27b" />
        <g fill={low ? "#ff9672" : "#92ffdc"} className="rf-eyes">
          {[-5, 27].map((x) => (
            <rect
              key={x}
              x={x}
              y="-82"
              width="10"
              height={low ? 8 : 19}
              rx="5"
            />
          ))}
        </g>
        <path
          d={low ? "M10 -59q5 -5 10 0" : "M10 -60q5 6 10 0"}
          fill="none"
          stroke="#a4ffe6"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </g>
      {picked && (
        <g transform="translate(45,-8) scale(.65)">
          <Parcel />
        </g>
      )}
    </g>
  );
}

export default function Miniature({
  chapter,
  approved,
}: {
  chapter: number;
  approved: boolean;
}) {
  const [block, setBlock] = useState<number | null>(null);
  const [target, setTarget] = useState(4);
  const [drag, setDrag] = useState(false);
  const [run, setRun] = useState(0);
  const svg = useRef<SVGSVGElement>(null);
  const moved = useRef(false);
  const spill = chapter === 4 || chapter === 5;
  const path = route(block, spill);
  const coords = path.map(([x, y]) => point(x, y));
  const dest =
    block !== null
      ? path.length - 1
      : [1, 1, 3, 4, 4, approved ? path.length - 1 : 4, path.length - 1][
          chapter
        ];
  const line = "M" + coords.join(" ");
  const end = coords[dest];
  const travel =
    "M" +
    coords
      .slice(0, dest + 1)
      .map(([x, y]) => [x - end[0], y - end[1]])
      .join(" ");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function drop(next: number | null) {
    setBlock(next);
    setDrag(false);
    setRun((r) => r + 1);
  }
  function nearest(e: React.PointerEvent) {
    const matrix = svg.current!.getScreenCTM()!;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      matrix.inverse(),
    );
    const distances = stops.map((x) => {
      const [a, b] = point(x, 4);
      return Math.hypot(p.x - a, p.y - b);
    });
    return stops[distances.indexOf(Math.min(...distances))];
  }
  return (
    <div className="rf-mini">
      <svg
        ref={svg}
        viewBox="0 0 760 554"
        role="img"
        aria-label={
          "Illustrated store. " +
          (block
            ? "The robot detours around your crate."
            : "The lit aisle leads to dispatch.")
        }
      >
        <defs>
          {paints.map(([id, a, b, c]) => (
            <linearGradient
              key={id}
              id={"rf" + id}
              x1="30%"
              x2="60%"
              y1="0%"
              y2="100%"
            >
              <stop stopColor={a} />
              <stop offset=".52" stopColor={b} />
              <stop offset="1" stopColor={c} />
            </linearGradient>
          ))}
          <filter id="rfBlur" x="-60%" y="-90%" width="220%" height="280%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
          <radialGradient id="rfLight">
            <stop stopColor="#ffb352" stopOpacity=".42" />
            <stop offset="1" stopColor="#ffb352" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path
          d="M34 308L380 138L726 308V345Q726 362 707 371L402 524Q380 534 358 524L53 371Q34 362 34 345Z"
          fill="url(#rfrim)"
          stroke="#172645"
          strokeWidth="7"
        />
        <rect
          x="-246"
          y="228"
          width="493"
          height="493"
          rx="26"
          transform="translate(715,158) scale(1 .5) rotate(45)"
          fill="url(#rftile)"
        />
        <g stroke="#b9c5ed" strokeWidth="1.5" opacity=".25">
          {Array.from({ length: 9 }, (_, i) => (
            <path
              key={i}
              d={
                "M" +
                point(i - 0.5, -0.25) +
                "L" +
                point(i - 0.5, 8.25) +
                "M" +
                point(-0.25, i - 0.5) +
                "L" +
                point(8.25, i - 0.5)
              }
            />
          ))}
        </g>
        {[-1, 1].map((side) => (
          <g
            key={side}
            transform={"translate(380,150) scale(" + side + ",1) skewY(26.565)"}
          >
            <rect
              y="-132"
              width="346"
              height="137"
              rx="9"
              fill="url(#rfwall)"
            />
            <rect
              x="-3"
              y="-135"
              width="351"
              height="14"
              rx="7"
              fill="url(#rfrim)"
            />
            <rect
              x="330"
              y="-127"
              width="16"
              height="134"
              rx="8"
              fill="url(#rfrim)"
            />
            {[35, 133, 231].map((x, i) => (
              <g key={x} transform={"translate(" + x + ",-102)"}>
                <rect
                  width="73"
                  height="62"
                  rx="12"
                  fill="#162849"
                  stroke="#7389b4"
                  strokeWidth="5"
                />
                {i === 1 && side === 1 ? (
                  <path
                    d="M36 11A20 20 0 1 0 57 35Q30 43 36 11"
                    fill="#fff1af"
                  />
                ) : (
                  <>
                    <path
                      d="M6 49V32H19V18H32V41H44V26H59V39H67V56H6Z"
                      fill="#344975"
                    />
                    <path
                      d="M24 26h4m19 9h4m-28 5h4"
                      stroke="#ffd38a"
                      strokeWidth="4"
                    />
                    <circle cx="44" cy="12" r="2" fill="white" />
                  </>
                )}
              </g>
            ))}
            <rect
              x="115"
              y="-118"
              width="104"
              height="9"
              rx="4"
              fill="#ffdb91"
              filter="url(#rfBlur)"
            />
            <rect
              x="115"
              y="-118"
              width="104"
              height="6"
              rx="3"
              fill="#fff1bf"
            />
            <ellipse cx="160" cy="-42" rx="146" ry="95" fill="url(#rfLight)" />
          </g>
        ))}
        <Shelf x={1} y={2} />
        <Shelf x={5} y={2} />
        <g transform="translate(513,424) skewY(26.565)">
          <rect width="128" height="20" rx="9" fill="url(#rfblack)" />
          {Array.from({ length: 10 }, (_, i) => (
            <path
              key={i}
              d={"M" + (6 + i * 13) + " 0l39 -39"}
              stroke="url(#rfcream)"
              strokeWidth="11"
              strokeLinecap="round"
            />
          ))}
        </g>
        <path
          d={line}
          stroke="#73fbd1"
          strokeWidth="16"
          opacity=".4"
          filter="url(#rfBlur)"
          fill="none"
        />
        <path
          key={chapter + "-" + run}
          d={line}
          pathLength="1"
          className="rf-path"
          stroke="#afffe6"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        {stops.map((x) => (
          <g key={x} transform={"translate(" + point(x, 4) + ")"}>
            <path
              d="M-32 0L0 -16L32 0L0 16Z"
              stroke={x === target ? "#fff1bd" : "#abf8e0"}
              strokeWidth="4"
              fill={x === target ? "#ff9239" : "#4b799b"}
            />
          </g>
        ))}
        {spill && (
          <g transform={"translate(" + point(5, 4) + ")"}>
            <path
              d="M-30 0q-10 -14 19 -11t27 -1q30 1 11 14t-29 6t-28 -8"
              fill="#75dcff"
              stroke="#cdffff"
              strokeWidth="3"
            />
          </g>
        )}
        {chapter === 3 && (
          <g transform={"translate(" + point(6, 4) + ")"}>
            <g className="rf-yield">
              <Bot small />
            </g>
          </g>
        )}
        {block && (
          <g transform={"translate(" + point(block, 4) + ") scale(.82)"}>
            <g className="rf-fall">
              <Parcel />
            </g>
          </g>
        )}
        <g transform={"translate(" + end + ")"}>
          <g key={run + "-" + chapter + "-" + approved}>
            {!still && (
              <animateMotion
                path={travel}
                dur={block ? "1.8s" : "1s"}
                begin="indefinite"
                ref={(el) => (el as SVGAnimationElement | null)?.beginElement()}
              />
            )}
            <Bot low={spill && !approved} picked={chapter === 2} />
          </g>
          {chapter === 0 && (
            <g transform="translate(63,-139) rotate(8)">
              <g className="rf-fall">
                <rect
                  x="-27"
                  y="-28"
                  width="54"
                  height="58"
                  rx="9"
                  fill="url(#rfcream)"
                />
                <path
                  d="M-14 -14h28M-14 -5H2"
                  stroke="#a16d50"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                <path
                  d="M-9 10l6 6L9 4"
                  stroke="#278578"
                  fill="none"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
              </g>
            </g>
          )}
        </g>
        <Shelf x={0} y={7} low />
        <Shelf x={5} y={7} low />
        {chapter === 6 && (
          <g transform="translate(651,447)">
            <g className="rf-ship">
              <Parcel tone="mint" />
            </g>
            {!still &&
              Array.from({ length: 12 }, (_, i) => (
                <g key={i} transform={"rotate(" + i * 30 + ")"}>
                  <rect
                    className="rf-pop"
                    width="6"
                    height="13"
                    rx="3"
                    fill={i % 2 ? "#ffc471" : "#9effdf"}
                  />
                </g>
              ))}
          </g>
        )}
        {drag && (
          <g transform={"translate(" + point(target, 4) + ") translate(0,-12)"}>
            <Parcel />
          </g>
        )}
      </svg>
      <div className="rf-tray">
        <button
          type="button"
          className="rf-grip"
          aria-label="Drop a crate. Use left and right arrows to choose an aisle tile, Enter to place, Escape to undo."
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            moved.current = false;
            setDrag(true);
          }}
          onPointerMove={(e) => {
            if (drag) {
              moved.current = true;
              setTarget(nearest(e));
            }
          }}
          onPointerUp={(e) => {
            if (drag) drop(moved.current ? nearest(e) : target);
          }}
          onPointerCancel={() => setDrag(false)}
          onClick={(e) => {
            if (e.detail === 0) drop(target);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") drop(null);
            if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
              e.preventDefault();
              setTarget(
                stops[
                  (stops.indexOf(target) + (e.key === "ArrowRight" ? 1 : 2)) % 3
                ],
              );
            }
          }}
        >
          <svg width="42" height="44" viewBox="-42 -68 84 87" aria-hidden>
            <Parcel />
          </svg>
          <span>{block ? "Move crate" : "Drop a crate"}</span>
        </button>
        <span role="status">
          {drag ? "Release to place" : block ? "Route changed" : "Drag or tap"}
        </span>
        <button type="button" disabled={!block} onClick={() => drop(null)}>
          Undo
        </button>
      </div>
    </div>
  );
}
