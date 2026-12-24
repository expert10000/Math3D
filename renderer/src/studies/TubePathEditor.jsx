import React from "react";
import { defaultPath, tubePath } from "./geometry/tubePath.js";

const fields = [
  ["inlet", "Inlet length"],
  ["radius", "Bend radius"],
  ["outlet", "Outlet length"],
];
const fmt = (x) => Number(x.toFixed(4));
export function TubePathEditor({ input, change, originX }) {
  const active = React.useRef(null);
  const path = input.path;
  const patch = (changes) => change({ ...input, path: { ...path, ...changes } });
  const set = (key, x) =>
    key === "join" || key === "radius2" || key === "turn"
      ? patch({ second: { ...path.second, [key === "radius2" ? "radius" : key]: x } })
      : patch({ [key]: x });
  if (!path)
    return <button onClick={() => change({ ...input, path: { ...defaultPath } })}>Add straight ends</button>;
  let route;
  try {
    route = tubePath(path, input.values[3]);
  } catch {
    /* the panel displays the validation message */
  }
  const xy = ([x, , z]) => [z, -x];
  const points = route?.stations(40).map((s) => xy(route.frame(s).origin)) ?? [];
  const handles = route ? [points[0], [0, path.radius], points.at(-1)] : [];
  const controls = [...fields];
  if (path.second) {
    controls.push(["join", "Connector"], ["radius2", "Second radius"]);
    if (route) handles.push(xy(route.frame(route.start2).origin), xy(route.frame(route.end1).origin));
  }
  const value = (key) =>
    key === "join"
      ? (route?.join ?? path.second.join)
      : key === "radius2"
        ? path.second.radius
        : key === "outlet"
          ? (route?.outlet ?? path.outlet)
          : path[key];
  const fixed = (key) => !!path.lock && (key === "join" || key === "outlet");
  const all = [...points, ...handles, [0, 0]];
  const bounds = [0, 1].map((i) => [Math.min(...all.map((p) => p[i])), Math.max(...all.map((p) => p[i]))]);
  const unit = Math.max((bounds[0][1] - bounds[0][0]) / 248, (bounds[1][1] - bounds[1][0]) / 107, 0.01);
  const pixel = (pt) => pt.map((x, i) => (x - (bounds[i][0] + bounds[i][1]) / 2) / unit + (i ? 71 : 140));
  function drag(e) {
    const a = active.current;
    if (!a || e.pointerId !== a.id) return;
    const dx = e.clientX - a.x,
      dy = e.clientY - a.y;
    const delta = dx * a.direction[0] + dy * a.direction[1];
    set(a.key, Math.max(a.min, Math.min(10, Math.round((a.value + delta * a.scale) * 100) / 100)));
  }
  return (
    <section className="tube-editor" aria-label="Path editor">
      {route && (
        <>
          <svg
            viewBox="0 0 280 142"
            className="dial31"
            width="100%"
            aria-label="Straight–arc–straight path"
            onPointerMove={drag}
            onLostPointerCapture={() => (active.current = null)}
          >
            <polyline
              fill="none"
              stroke="#7097b0"
              strokeDasharray="4 3"
              points={[[0, 0], handles[1], xy(route.frame(route.end1).origin)].map(pixel).join(" ")}
            />
            <polyline fill="none" stroke="#0f766e" strokeWidth="4" points={points.map(pixel).join(" ")} />
            {handles.map((h, i) => {
              const [cx, cy] = pixel(h),
                [key, label] = controls[i],
                min = key.startsWith("radius") ? 0.05 : 0.1;
              if (fixed(key))
                return <rect key={key} x={cx - 5} y={cy - 5} width="10" height="10" fill="#777" />;
              // The first join changes the first radius. The opposite join slides along the tangent.
              const dragKey = i === 4 ? "radius" : key;
              const dir =
                i === 4
                  ? [Math.sin(route.theta), 1 - Math.cos(route.theta)]
                  : [
                      [-1, 0],
                      [0, 1],
                      xy(route.frame(route.length).tangent),
                      xy(route.frame(route.end1).tangent),
                    ][i];
              if (i === 4 && !route.theta) return null;
              return (
                <circle
                  key={key}
                  cx={cx}
                  cy={cy}
                  r="7"
                  stroke="white"
                  strokeWidth="2"
                  fill={i === 4 ? "#c35818" : i === 3 ? "#008975" : i === 1 ? "#c35818" : "#075985"}
                  role="slider"
                  aria-label={i === 4 ? "First join handle" : label + " handle"}
                  tabIndex={0}
                  aria-valuenow={value(dragKey)}
                  aria-valuemin={min}
                  aria-valuemax={10}
                  onPointerDown={(e) => {
                    const svg = e.currentTarget.ownerSVGElement;
                    svg.setPointerCapture(e.pointerId);
                    active.current = {
                      id: e.pointerId,
                      x: e.clientX,
                      y: e.clientY,
                      key: dragKey,
                      min,
                      value: value(dragKey),
                      scale: unit / svg.getScreenCTM().a,
                      direction: dir.map((v) => v / (dir[0] ** 2 + dir[1] ** 2)),
                    };
                  }}
                  onKeyDown={(e) => {
                    if (!e.key.startsWith("Arrow")) return;
                    e.preventDefault();
                    e.stopPropagation();
                    set(
                      dragKey,
                      Math.min(
                        10,
                        Math.max(
                          min,
                          fmt(value(dragKey) + (["ArrowRight", "ArrowUp"].includes(e.key) ? 0.05 : -0.05)),
                        ),
                      ),
                    );
                  }}
                >
                  <title>{i === 4 ? "First join" : label}</title>
                </circle>
              );
            })}
          </svg>
          <small>Drag blue endpoints along their tangents. The orange handle sets the radius.</small>
          <strong data-testid="tube-length">
            Centerline {fmt(route.length)} u · arc {fmt(route.arc)} u
          </strong>
        </>
      )}
      <div className="tube-fields">
        {controls.map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              type="number"
              disabled={fixed(key)}
              min={key.startsWith("radius") ? 0.05 : 0.1}
              max="10"
              step=".05"
              value={Number.isFinite(value(key)) ? (fixed(key) ? fmt(value(key)) : value(key)) : ""}
              onChange={(e) => set(key, e.target.valueAsNumber)}
            />
          </label>
        ))}
      </div>
      {!path.second ? (
        <button
          onClick={() => patch({ second: { join: 1, radius: path.radius, turn: -(input.values[3] || 90) } })}
        >
          Add second bend
        </button>
      ) : (
        <>
          <small>
            Drag the orange join to resize the first arc and the green join to slide the connector.
          </small>
          <div className="row31">
            <label>
              Turn direction
              <select
                value={path.second.turn > 0 ? 1 : -1}
                onChange={(e) => set("turn", Number(e.target.value) * Math.abs(path.second.turn))}
              >
                <option value="-1">Reverse · S</option>
                <option value="1">Continue · C</option>
              </select>
            </label>
            <label>
              Second angle (°)
              <input
                type="number"
                min="1"
                max="180"
                value={Number.isFinite(path.second.turn) ? Math.abs(path.second.turn) : ""}
                onChange={(e) => set("turn", (path.second.turn > 0 ? 1 : -1) * e.target.valueAsNumber)}
              />
            </label>
          </div>
          {path.lock ? (
            <button
              onClick={() =>
                patch({
                  lock: undefined,
                  second: { ...path.second, join: route?.join ?? path.second.join },
                  outlet: route?.outlet ?? path.outlet,
                })
              }
            >
              Unlock outlet
            </button>
          ) : (
            <button
              disabled={!route || !Number.isFinite(originX) || Math.abs(path.second.turn) === 180}
              onClick={() => {
                const [x, , z] = route.frame(route.length).origin;
                patch({ lock: [x, z, originX] });
              }}
            >
              Lock outlet
            </button>
          )}
          {path.lock && (
            <small>
              Fixed X {fmt(path.lock[0] + path.lock[2])} · Z {fmt(path.lock[1] + (path.obstacle?.z ?? 0))} u.
              Connector and outlet lengths follow the bend.
            </small>
          )}
          <button onClick={() => patch({ second: undefined, lock: undefined })}>Remove second bend</button>
        </>
      )}
      <button
        type="button"
        onClick={() => {
          const { path, variant, ...rest } = input;
          change(rest);
        }}
      >
        {input.variant ? "Use single arc and remove A" : "Use single arc"}
      </button>
    </section>
  );
}
