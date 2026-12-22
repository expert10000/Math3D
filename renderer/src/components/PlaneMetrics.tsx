import type { ObliqueSection } from "@math3d/core";
const show = (v: number | null) =>
  v === null ? "—" : Number(v.toPrecision(7)).toString();
export function PlaneMetrics({
  cut,
  active,
  select,
}: {
  cut: ObliqueSection & { reference: { area: number; length: number } | null };
  active: number;
  select: (i: number) => void;
}) {
  const c = cut.contours[active];
  return (
    <div style={{ overflowX: "auto" }}>
      {cut.status === "ambiguous" && (
        <p role="alert">
          Area withheld · {cut.isolated} isolated vertices, {cut.branched}{" "}
          branching components, {cut.coplanar} coplanar faces.
        </p>
      )}
      {cut.status === "open" && <p>Open paths have no enclosed area.</p>}
      {cut.reference && (
        <table aria-label="Analytic comparison">
          <thead>
            <tr>
              <th>Measure</th>
              <th>Mesh</th>
              <th>Analytic</th>
              <th>Abs. error</th>
            </tr>
          </thead>
          <tbody>
            {(["area", "length"] as const).map((key) => (
              <tr key={key}>
                <th>{key}</th>
                <td>{show(cut[key])}</td>
                <td>{show(cut.reference![key])}</td>
                <td>
                  {show(
                    cut[key] === null
                      ? null
                      : Math.abs(cut[key] - cut.reference![key]),
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {c && (
        <>
          <table aria-label="Contour measurements">
            <thead>
              <tr>
                <th>Contour</th>
                <th>Type</th>
                <th>Vertices</th>
                <th>Length</th>
                <th>Area</th>
              </tr>
            </thead>
            <tbody>
              {cut.contours.map((p) => (
                <tr key={p.id}>
                  <th>
                    <button
                      type="button"
                      aria-pressed={active === p.id}
                      onClick={() => select(p.id)}
                    >
                      Path {p.id + 1}
                    </button>
                  </th>
                  <td>
                    {p.depth === null ? "Open" : p.depth % 2 ? "Hole" : "Outer"}
                  </td>
                  <td>{p.world.length}</td>
                  <td>{show(p.length)}</td>
                  <td>{show(p.area)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            Path {active + 1} · first point ({c.world[0].map(show).join(", ")})
          </p>
        </>
      )}
    </div>
  );
}
