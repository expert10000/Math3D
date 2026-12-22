import {
  sectionWorld,
  type SectionVector,
  type SliceMesh,
  type ObliqueSection,
} from "@math3d/core";
import { useMemo, useState, useRef } from "react";

export function ObliquePlanePlot({
  mesh,
  overlay,
  move,
  cut,
  limit,
  active,
  select,
}: {
  mesh: SliceMesh;
  overlay?: ObliqueSection;
  move: (distance: number) => void;
  cut: ObliqueSection;
  limit: number;
  active: number;
  select: (i: number) => void;
}) {
  const drag = useRef<{ y: number; offset: number; id: number } | null>(null);
  function cancel() {
    if (drag.current) move(drag.current.offset);
    drag.current = null;
  }
  const [yaw, rotate] = useState(34);
  const [fraction, scrub] = useState(0);
  const path = cut.contours[active];
  const index = path
    ? Math.round((fraction * (path.world.length - 1)) / 100)
    : 0;
  const scale = 84 / limit,
    angle = (yaw * Math.PI) / 180,
    c = Math.cos(angle),
    s = Math.sin(angle);
  function view([x, y, z]: SectionVector) {
    return [
      scale * (x * c - y * s),
      scale * (0.45 * (x * s + y * c) - 0.893 * z),
    ];
  }
  const wire = useMemo(() => {
    const { positions: p, indices: t } = mesh;
    const at = (k: number) =>
      view([p[3 * k], p[3 * k + 1], p[3 * k + 2]])
        .map((x) => x.toFixed(2))
        .join(",");
    let line = "";
    const stride = 3 * Math.ceil(t.length / 12000);
    for (let k = 0; k < t.length; k += stride)
      line += "M" + at(t[k]) + "L" + at(t[k + 1]) + " " + at(t[k + 2]) + "Z";
    return line;
  }, [mesh, yaw, limit]);
  const square = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]
    .map(([x, y]) => view(sectionWorld(cut.frame, [x * limit, y * limit])))
    .join(" ");
  return (
    <div className="plane-views">
      {[true, false].map((space) => (
        <figure key={String(space)}>
          <figcaption>
            {space
              ? "Spatial view · drag vertically to move the plane"
              : "Plane coordinates · u, v"}
          </figcaption>
          <svg
            viewBox="-105 -105 210 210"
            role="img"
            style={
              space ? { touchAction: "none", cursor: "ns-resize" } : undefined
            }
            tabIndex={space ? 0 : undefined}
            onKeyDown={(e) => {
              if (e.key === "Escape" && drag.current) {
                e.preventDefault();
                e.stopPropagation();
                cancel();
              }
            }}
            onPointerDown={(e) => {
              if (
                (e.target as Element).hasAttribute("data-contour") ||
                !space ||
                !e.isPrimary ||
                e.button !== 0
              )
                return;
              e.currentTarget.focus();
              drag.current = {
                id: e.pointerId,
                y: e.clientY,
                offset: cut.frame.distance,
              };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const start = drag.current;
              if (!start || start.id !== e.pointerId) return;
              const dy = start.y - e.clientY;
              if (Math.abs(dy) < 2) return;
              const max = Math.ceil(limit * 1.25);
              move(
                Math.round(
                  Math.min(
                    max,
                    Math.max(
                      -max,
                      start.offset +
                        (dy * 2 * limit) /
                          e.currentTarget.getBoundingClientRect().height,
                    ),
                  ) * 100,
                ) / 100,
              );
            }}
            onPointerCancel={cancel}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
            onPointerUp={() => {
              drag.current = null;
            }}
            aria-label={
              space ? "Surface and cutting plane" : "Projected plane contours"
            }
          >
            {space ? (
              <>
                <path
                  d={wire}
                  stroke="currentColor"
                  opacity=".14"
                  fill="none"
                  strokeWidth=".35"
                />
                <polygon
                  points={square}
                  fill="#429ede"
                  fillOpacity=".18"
                  stroke="#4d92c7"
                  strokeWidth=".7"
                />
              </>
            ) : (
              <path
                d="M-96 0H96 M0 -96V96"
                stroke="currentColor"
                opacity=".4"
                strokeWidth=".5"
              />
            )}
            {space &&
              overlay?.contours.map((p) => (
                <path
                  data-testid="pinned-plane-path"
                  key={"pin" + p.id}
                  d={"M" + p.world.map(view).join("L") + (p.closed ? "Z" : "")}
                  pointerEvents="none"
                  fill="none"
                  stroke="#9470d6"
                  strokeDasharray="3 2"
                  strokeWidth="1.5"
                />
              ))}
            {cut.contours.map((p) => {
              const xy = space
                ? p.world.map(view)
                : p.vertices.map(([x, y]) => [scale * x, -scale * y]);
              return (
                <path
                  key={p.id}
                  data-contour={p.id}
                  d={"M" + xy.join("L") + (p.closed ? "Z" : "")}
                  stroke={active === p.id ? "#df791c" : "#159e9a"}
                  strokeWidth={active === p.id ? 2.6 : 1.6}
                  strokeLinejoin="round"
                  fill="none"
                  style={{ cursor: "pointer" }}
                  onClick={() => select(p.id)}
                >
                  <title>Contour {p.id + 1}</title>
                </path>
              );
            })}
            {path && (
              <circle
                data-testid={space ? "world-probe" : "plane-probe"}
                r="3"
                fill="#7956dc"
                stroke="white"
                strokeWidth=".8"
                cx={
                  space
                    ? view(path.world[index])[0]
                    : scale * path.vertices[index][0]
                }
                cy={
                  space
                    ? view(path.world[index])[1]
                    : -scale * path.vertices[index][1]
                }
              />
            )}
          </svg>
          {space && (
            <label>
              View angle{" "}
              <input
                type="range"
                min="-180"
                max="180"
                value={yaw}
                onChange={(e) => rotate(+e.target.value)}
              />
            </label>
          )}
        </figure>
      ))}
      {path && (
        <label style={{ gridColumn: "1/-1" }}>
          Linked sample · {index + 1}/{path.world.length}
          <input
            type="range"
            aria-label="Linked sample"
            value={fraction}
            onChange={(e) => scrub(+e.target.value)}
          />
          <output>
            u, v (
            {path.vertices[index]
              .map((x) => Number(x.toPrecision(5)))
              .join(", ")}
            ) · x, y, z (
            {path.world[index].map((x) => Number(x.toPrecision(5))).join(", ")})
          </output>
        </label>
      )}
    </div>
  );
}
