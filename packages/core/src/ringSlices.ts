import { sliceContours, type SliceMesh } from "./planeSlice";
import { ringSection } from "./sectionAnalysis";
import { ringTriangleMesh, torusMeshSides } from "./torusMeshStudy";
/** The analytic section supplies identities only. Measurements use the mesh. */
export function measureRingSlice(
  mesh: SliceMesh,
  R: number,
  r: number,
  h: number,
  axis: "z" | "y",
  signal?: AbortSignal,
) {
  const ref = ringSection(R, r, h);
  const cut = sliceContours(mesh, h, axis, signal);
  const paths = cut.paths.sort((a, b) => a.maxRadius - b.maxRadius);
  const matched =
    !cut.branched &&
    !cut.coplanar &&
    !cut.isolated &&
    paths.length === ref.radii.length &&
    paths.every((p) => p.closed && p.area !== null && p.area > 0);
  const loops = paths.map((p, i) => {
    const rho = matched ? ref.radii[i] : null;
    let low = p.minRadius;
    for (let j = 0; j < p.vertices.length - (p.closed ? 0 : 1); j++) {
      const [x, y] = p.vertices[j],
        [a, b] = p.vertices[(j + 1) % p.vertices.length];
      const dx = a - x,
        dy = b - y,
        d2 = dx * dx + dy * dy;
      if (d2) {
        const t = Math.max(0, Math.min(1, -(x * dx + y * dy) / d2));
        low = Math.min(low, Math.hypot(x + t * dx, y + t * dy));
      }
    }
    return {
      ...p,
      minRadius: low,
      branch:
        rho === null
          ? "unresolved"
          : paths.length === 1
            ? "tangent"
            : i
              ? "outer"
              : "inner",
      rho,
      radialError:
        rho === null
          ? null
          : Math.max(Math.abs(low - rho), Math.abs(p.maxRadius - rho)),
      lengthError: rho === null ? null : Math.abs(p.length - 2 * Math.PI * rho),
    };
  });
  const area = !matched
    ? null
    : loops.length === 2
      ? loops[1].area! - loops[0].area!
      : 0;
  const referenceArea =
    ref.radii.length === 2
      ? Math.PI * (ref.radii[1] ** 2 - ref.radii[0] ** 2)
      : 0;
  return {
    axis,
    h,
    R,
    r,
    kind: ref.kind,
    loops,
    matched,
    area,
    referenceArea,
    areaError: area === null ? null : Math.abs(area - referenceArea),
    isolated: cut.isolated,
    branched: cut.branched,
    coplanar: cut.coplanar,
  };
}
export function ringSliceAt(
  R: number,
  r: number,
  h: number,
  n: number,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const mesh = ringTriangleMesh(R, r, n);
  // Symmetry planes are exact at integer multiples of pi. Avoid a false
  // crossing from sin(pi), and restore the analytic heights of the poles.
  for (let i = 0; i < n; i++)
    for (const j of [0, n / 2]) mesh.positions[3 * (i * n + j) + 2] = 0;
  const positions = Float64Array.from(mesh.positions);
  for (let i = 0; i < n; i++) {
    positions[3 * (i * n + n / 4) + 2] = r;
    positions[3 * (i * n + (3 * n) / 4) + 2] = -r;
  }
  return measureRingSlice({ ...mesh, positions }, R, r, h, "z", signal);
}
export function ringSliceStudy(
  R: number,
  r: number,
  h: number,
  signal?: AbortSignal,
) {
  let previous: number | null = null;
  const rows = torusMeshSides.map((n) => {
    const { loops, ...summary } = ringSliceAt(R, r, h, n, signal);
    const e = summary.areaError;
    const observedOrder = e && previous ? Math.log2(previous / e) : null;
    previous = e;
    return {
      ...summary,
      n,
      observedOrder,
      loops: loops.map(({ vertices, ...p }) => ({
        ...p,
        samples: vertices.length,
      })),
    };
  });
  return { command: "M3DMeshSection[" + [R, r, h].join(",") + "]", rows };
}
