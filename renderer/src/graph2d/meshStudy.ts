import { meshHeat } from "../../../packages/core/src/meshHeat";
import { discreteSurface } from "../../../packages/core/src/discreteSurface";
import { meshHomology } from "../../../packages/core/src/meshHomology";
import { meshInput, type MeshInput } from "../../../packages/core/src/closedMesh";
import type { SliceMesh } from "../../../packages/core/src/planeSlice";
import { encodeOperand, decodeOperand, packStudy, unpackStudy } from "./solidStudy";
export const modes = ["Topology", "Curvature", "Heat"] as const;
export type Mode = (typeof modes)[number];
export type Recipe = { mode: "Topology" | "Curvature" } | { mode: "Heat"; source: number; time: number };
export type Sample = { id: number; value: number | null };
export type Series = { vertex?: boolean; label: string; unit: string; points: Sample[] };
export type Selection = { trace: number; series: number; point: number };
function compute(mesh: MeshInput, recipe: Recipe) {
  if (!recipe || !modes.includes(recipe.mode)) throw Error("Unknown mesh study");
  if (recipe.mode === "Heat")
    return { mode: "Heat" as const, report: meshHeat(mesh, [recipe.source, recipe.time]) };
  if (recipe.mode === "Curvature") return { mode: "Curvature" as const, report: discreteSurface(mesh) };
  return { mode: "Topology" as const, report: meshHomology(mesh) };
}
export type Result = ReturnType<typeof compute>;
export type MeshStudy = { mesh: MeshInput; recipe: Recipe; result: Result; selection: Selection };
export function seriesFor(result: Result): Series[] {
  if (result.mode === "Heat") {
    const r = result.report;
    const field = (label: string, unit: string, values: number[]): Series => ({
      label,
      unit,
      vertex: true,
      points: r.ids.map((id, i) => ({ id, value: values[i] })),
    });
    return [
      field("Heat density at t=" + r.time + " from vertex " + r.source, "1/u²", r.values),
      {
        label: "Eigenvalue by mode",
        unit: "1/u²",
        points: r.modes.map((m, id) => ({ id, value: m.lambda })),
      },
      { label: "Mass by time", unit: "mass", points: r.history.map((h) => ({ id: h.time, value: h.total })) },
      {
        label: "Squared L2 norm by time",
        unit: "1/u²",
        points: r.history.map((h) => ({ id: h.time, value: h.energy })),
      },
      ...r.modes.map((m, i) => field("Eigenmode " + i + " · λ=" + m.lambda.toPrecision(6), "1/u", m.values)),
    ];
  }
  if (result.mode === "Curvature") {
    const field = (
      key: "defect" | "area" | "gaussian" | "meanMagnitude",
      label: string,
      unit: string,
    ): Series => ({
      label,
      unit,
      vertex: true,
      points: result.report.vertices.map((v) => ({ id: v.id, value: v[key] })),
    });
    return [
      field("defect", "Angle defect or boundary turn", "rad"),
      field("area", "Barycentric area", "u²"),
      field("gaussian", "Interior Gaussian curvature", "1/u²"),
      field("meanMagnitude", "Interior mean magnitude", "1/u"),
    ];
  }
  const r = result.report;
  return [
    {
      label: "Betti number by dimension",
      unit: "count",
      points: r.betti.map((value, id) => ({ id, value })),
    },
    {
      label: "Euler characteristic by component",
      unit: "count",
      points: r.components.map((c) => ({ id: c.id, value: c.chi })),
    },
  ];
}
export function tracesFor(result: Result) {
  if (result.mode === "Heat") return [{ name: "Full mesh", path: [] as number[] }];
  const r = result.report;
  return [
    { name: "Full mesh", path: [] as number[] },
    ...(result.mode === "Topology" ? result.report.cycles : []).map((path, i) => ({
      name: "H1 cycle " + (i + 1),
      path,
    })),
    ...r.loops.map((path, i) => ({ name: "Boundary " + (i + 1), path })),
  ];
}
export function runMeshStudy(source: SliceMesh, recipe: Recipe): MeshStudy {
  const mesh = meshInput(source),
    result = compute(mesh, recipe);
  return {
    mesh,
    recipe,
    result,
    selection: { trace: tracesFor(result).length > 1 ? 1 : 0, series: 0, point: 0 },
  };
}
export function graphRows(series: Series) {
  if (series.points.some((p) => p.value === null || !Number.isFinite(p.value)))
    throw Error("Incomplete series");
  return series.points.map(({ id, value }, i) => ({ id: "row_" + (i + 1), x: id, y: value! }));
}
export function meshStudyCsv(study: MeshStudy) {
  const { result, selection } = study,
    r = result.report;
  const series = seriesFor(result)[selection.series];
  const extra =
    result.mode === "Heat" ? [result.report.source, result.report.time, result.report.maxResidual] : [];
  return (
    [
      "method,source,series,unit,id,value,status" +
        (extra.length ? ",impulse_vertex,time,max_relative_residual" : ""),
      ...series.points.map(({ id, value }) =>
        [
          r.method,
          r.meshChecksum,
          series.label,
          series.unit,
          id,
          value,
          value === null ? "unavailable" : "measured",
          ...extra,
        ].join(","),
      ),
    ].join("\r\n") + "\r\n"
  );
}
const method = "math3d.indexed-mesh-study/1";
export function saveMeshStudy(study: MeshStudy) {
  const { mesh, recipe, result, selection } = study,
    source = encodeOperand(mesh);
  const { series, trace, point } = selection;
  if (
    ![series, trace, point].every(Number.isSafeInteger) ||
    !seriesFor(result)[series]?.points[point] ||
    !tracesFor(result)[trace]
  )
    throw Error("Invalid mesh study selection");
  if (source.checksum !== result.report.meshChecksum || recipe.mode !== result.mode)
    throw Error("Stale mesh study");
  return packStudy({ method, source, recipe, result, selection });
}
export function replayMeshStudy(raw: string, locked?: SliceMesh) {
  const p = unpackStudy(raw, method);
  const study = runMeshStudy(decodeOperand(p.source, locked), p.recipe);
  study.selection = p.selection;
  if (saveMeshStudy(study) !== JSON.stringify(JSON.parse(raw)))
    throw Error("Recomputed mesh evidence differs");
  return study;
}
