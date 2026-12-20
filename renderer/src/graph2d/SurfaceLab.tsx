import { ViewRecipe } from "./ViewRecipe";
import { panes, readLab, useLabStorage } from "./graphLabStorage";
import { useMemo, useState } from "react";
import {
  horizontalSection,
  makeSurface,
  plots,
  camera,
  type Surface,
  type XYZ,
} from "./linkedSurface";
const fmt = (x: number | null | undefined) =>
  x == null ? "—" : String(+x.toPrecision(5));
export function SurfaceLab({ scope }: { scope: string }) {
  const key = scope + ".surface";
  const [init] = useState(() => readLab(key));
  const [source, edit] = useState<string>(init?.source ?? plots[0]),
    [yaw, rotate] = useState<number>(init?.yaw ?? 35),
    [index, pick] = useState<number>(init?.index ?? 220);
  const [layout, arrange] = useState<number>(init?.layout ?? 2),
    [views, choose] = useState<string[]>(
      init?.views ?? ["Surface", "Height", "Curvature", "Table"],
    );
  const [height, level] = useState<number>(init?.height ?? 1),
    [arc, locate] = useState<number | null>(init?.arc ?? null);
  const { status, raw } = useLabStorage(key, {
    kind: "surface",
    source,
    index,
    yaw,
    layout,
    views,
    height,
    arc,
  });
  const model = useMemo(() => {
    try {
      return makeSurface(source);
    } catch (e) {
      return String(e);
    }
  }, [source]);
  const section =
    typeof model === "string" ? null : horizontalSection(model, height);
  const physical = arc === null ? null : (section?.points[arc] ?? null);
  function changeSource(s: string) {
    edit(s);
    pick(220);
    locate(null);
  }
  function probe(i: number) {
    pick(i);
    locate(null);
  }
  return (
    <>
      <h3>Graph 3D</h3>
      <small>{status}</small>
      <ViewRecipe
        storageKey={key}
        raw={raw}
        apply={(v) => {
          const m = makeSurface(v.source);
          const xy = horizontalSection(m, v.height);
          if (v.arc !== null && !xy?.points[v.arc])
            throw Error("Section point outside the current slice.");
          edit(v.source);
          rotate(v.yaw);
          pick(v.index);
          arrange(v.layout);
          choose(v.views);
          level(v.height);
          locate(v.arc);
        }}
      />
      <div className="gux-controls">
        {plots.map((p, i) => (
          <button
            type="button"
            key={p}
            onClick={() => {
              changeSource(p);
            }}
          >
            {["Saddle", "Paraboloid", "Parametric torus"][i]}
          </button>
        ))}
      </div>
      <label>
        Surface command
        <input
          maxLength={1024}
          value={source}
          onChange={(e) => {
            changeSource(e.target.value);
          }}
        />
      </label>
      {typeof model === "string" ? (
        <p role="alert">{model}</p>
      ) : (
        <>
          <label>
            Camera azimuth · {yaw}°
            <input
              type="range"
              min="-180"
              max="180"
              value={yaw}
              onChange={(e) => rotate(+e.target.value)}
            />
          </label>
          <div className="gux-controls">
            <label>
              Linked layout
              <select value={layout} onChange={(e) => arrange(+e.target.value)}>
                <option value="1">Single</option>
                <option value="2">Split</option>
                <option value="4">Quad</option>
              </select>
            </label>
            {["u", "v"].map((k, i) => (
              <label key={k}>
                {k} = {fmt(model.grid.points[index].point[i])}
                <input
                  type="range"
                  min="0"
                  max="20"
                  aria-label={"Probe " + k}
                  value={i ? index % 21 : Math.floor(index / 21)}
                  onChange={(e) =>
                    probe(
                      i
                        ? index - (index % 21) + +e.target.value
                        : 21 * +e.target.value + (index % 21),
                    )
                  }
                />
              </label>
            ))}
          </div>
          <output aria-label="Surface location">
            XYZ (
            {model.grid.points[index].position?.map(fmt).join(", ") ??
              "undefined"}
            ) · K {fmt(model.grid.points[index].K)} · unitless
          </output>
          {section && (
            <div>
              <label>
                Section height · {height}
                <input
                  aria-label="Section height"
                  type="range"
                  min="-1"
                  max="4"
                  step=".05"
                  value={height}
                  onChange={(e) => {
                    level(+e.target.value);
                    locate(+e.target.value < 0 ? null : 0);
                    if (!views.slice(0, layout).includes("Section")) {
                      arrange(Math.max(2, layout));
                      choose(["Surface", "Section", views[2], views[3]]);
                    }
                  }}
                />
              </label>
              <p>
                {section.radius === null
                  ? "No real section"
                  : section.radius === 0
                    ? "Point at the origin"
                    : "Circle · radius " + fmt(section.radius)}
              </p>
              {physical && (
                <output aria-label="Physical selection">
                  Section XYZ ({physical.map(fmt).join(", ")})
                </output>
              )}
            </div>
          )}
          <div className="gux-tiles">
            {views.slice(0, layout).map((pane, i) => (
              <div key={i}>
                <label>
                  View {i + 1}
                  <select
                    aria-label={"View " + (i + 1)}
                    value={pane}
                    onChange={(e) =>
                      choose(
                        views.map((v, j) => (j === i ? e.target.value : v)),
                      )
                    }
                  >
                    {panes.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                {pane === "Surface" ? (
                  <Scene
                    model={model}
                    yaw={yaw}
                    point={physical ?? model.grid.points[index].position}
                    pick={probe}
                    section={section?.points}
                  />
                ) : pane === "Section" ? (
                  section ? (
                    <>
                      <svg
                        role="img"
                        aria-label="XY cross-section"
                        viewBox="-2.2 -2.2 4.4 4.4"
                      >
                        <path
                          d="M-2 0H2M0 -2V2"
                          stroke="currentColor"
                          opacity=".2"
                          strokeWidth=".015"
                        />
                        {section.points.map(([x, y], j) => (
                          <circle
                            key={j}
                            cx={x}
                            cy={-y}
                            r={arc === j ? 0.085 : 0.05}
                            fill={arc === j ? "#dc7921" : "#178e97"}
                            onClick={() => locate(j)}
                          />
                        ))}
                      </svg>
                      {section.points.length > 1 && (
                        <label>
                          Section point
                          <input
                            type="range"
                            min="0"
                            max="95"
                            value={arc ?? 0}
                            onChange={(e) => locate(+e.target.value)}
                          />
                        </label>
                      )}
                      <small>
                        Section selection links XY and the 3D marker. Sampled
                        rows retain their own UV probe.
                      </small>
                    </>
                  ) : (
                    <p>
                      Choose the Paraboloid preset for analytic XY sections.
                    </p>
                  )
                ) : (
                  <Profile
                    model={model}
                    index={index}
                    pick={probe}
                    name={pane}
                  />
                )}
              </div>
            ))}
          </div>
          <small>
            Shared sample on the same surface · {model.grid.missing} undefined
            samples. Coordinates from other units or data sources stay
            independent.
          </small>
        </>
      )}
    </>
  );
}
function Scene({
  model,
  yaw,
  point,
  pick,
  section,
}: {
  section?: XYZ[];
  model: Surface;
  yaw: number;
  point: XYZ | null;
  pick: (i: number) => void;
}) {
  const { faces, project } = useMemo(
    () => camera(model.grid, yaw),
    [model, yaw],
  );
  const selected = point ? project(point) : null;
  return (
    <svg viewBox="0 0 240 200" role="img" aria-label="Rotatable surface">
      {faces.map((f) => (
        <polygon
          key={f.id}
          points={f.points}
          stroke="#186d86"
          strokeWidth=".38"
          fill={
            "hsl(" + (192 - 25 * f.shade) + " 56% " + (67 - 26 * f.shade) + "%)"
          }
          onClick={() => pick(f.id)}
        />
      ))}
      {section && section.length > 1 && (
        <polygon
          points={section
            .map((p) => project(p).slice(0, 2).join(","))
            .join(" ")}
          stroke="#fead54"
          strokeWidth="1.7"
          fill="none"
        />
      )}
      {selected && (
        <circle
          cx={selected[0]}
          cy={selected[1]}
          r="3.5"
          stroke="white"
          fill="#df7520"
        />
      )}
    </svg>
  );
}

function Profile({
  model,
  index,
  pick,
  name,
}: {
  model: Surface;
  index: number;
  pick: (i: number) => void;
  name: string;
}) {
  const row = index % 21;
  const data = model.grid.points.filter((_, k) => k % 21 === row);
  const values = data.map((p) => {
    if (!p.position) return null;
    if (name === "Curvature") return p.K;
    if (name === "Derivative") {
      const t = model.evaluator.probe(p.point);
      return t.normal && Math.abs(t.normal[2]) > 1e-10
        ? -t.normal[0] / t.normal[2]
        : null;
    }
    return p.position[2];
  });
  if (name === "Table")
    return (
      <div style={{ maxHeight: 224, overflow: "auto" }}>
        <table>
          <thead>
            <tr>
              <th>u</th>
              <th>z</th>
              <th>K</th>
            </tr>
          </thead>
          <tbody>
            {data.map((p, i) => (
              <tr key={i}>
                <td>
                  <button
                    type="button"
                    aria-pressed={i === Math.floor(index / 21)}
                    onClick={() => pick(i * 21 + row)}
                  >
                    {fmt(p.point[0])}
                  </button>
                </td>
                <td>{fmt(p.position?.[2])}</td>
                <td>{fmt(p.K)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  const numbers = values.filter(
    (v): v is number => v !== null && Number.isFinite(v),
  );
  if (!numbers.length) return <p>No regular samples here.</p>;
  const min = Math.min(...numbers),
    max = Math.max(...numbers);
  const sy = (v: number) =>
    max === min ? 60 : 106 - (92 * (v - min)) / (max - min);
  return (
    <>
      <svg viewBox="0 0 230 120" role="img" aria-label={name + " along u"}>
        {values.map((v, i) => {
          const a = values[i - 1];
          return v == null ? null : (
            <g key={i}>
              {a != null && (
                <line
                  x1={5 + i * 10}
                  x2={15 + i * 10}
                  y1={sy(a)}
                  y2={sy(v)}
                  stroke="#278e9b"
                  strokeWidth="1.7"
                />
              )}
              <circle
                cx={15 + i * 10}
                cy={sy(v)}
                r="3.7"
                fill={i === Math.floor(index / 21) ? "#e2822f" : "#278e9b"}
                onClick={() => pick(i * 21 + row)}
              />
            </g>
          );
        })}
      </svg>
      <small>
        {name === "Derivative"
          ? "Local ∂z/∂x at fixed y"
          : name === "Curvature"
            ? "Gaussian K"
            : "Height z"}{" "}
        along u · [{fmt(min)}, {fmt(max)}]
      </small>
    </>
  );
}
