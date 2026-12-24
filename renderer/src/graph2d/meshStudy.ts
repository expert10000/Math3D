import { meshSplit } from "../../../packages/core/src/meshSplit";
import { meshMirror } from "../../../packages/core/src/meshMirror";
import { meshExtract } from "../../../packages/core/src/meshExtract";
import { meshHarmonic } from "../../../packages/core/src/meshHarmonic";
import { meshDistance } from "../../../packages/core/src/meshDistance";
import { meshContour } from "../../../packages/core/src/meshContour";
import { meshAreaProfile } from "../../../packages/core/src/meshAreaProfile";
import { meshBands } from "../../../packages/core/src/meshBands";
import { meshPath } from "../../../packages/core/src/meshPath";
import { meshHeat } from "../../../packages/core/src/meshHeat";
import { discreteSurface } from "../../../packages/core/src/discreteSurface";
import { meshHomology } from "../../../packages/core/src/meshHomology";
import { meshInput, type MeshInput } from "../../../packages/core/src/closedMesh";
import type { SliceMesh } from "../../../packages/core/src/planeSlice";
import { encodeOperand, decodeOperand, packStudy, unpackStudy } from "./solidStudy";
export const modes = [
  "Topology",
  "Curvature",
  "Heat",
  "Path",
  "Harmonic",
  "Distance",
  "Contour",
  "AreaProfile",
  "Bands",
  "Mirror",
  "Extract",
  "Split",
] as const;
export type Mode = (typeof modes)[number];
export type Recipe =
  | { mode: "Mirror"; plane: number[] }
  | { mode: "Split"; source: number; target: number; level: number }
  | { mode: "Extract"; source: number; target: number; count: number; band: number }
  | { mode: "Bands"; source: number; target: number; count: number }
  | { mode: "AreaProfile"; source: number; target: number; intervals: number }
  | { mode: "Contour"; source: number; target: number; level: number }
  | { mode: "Distance"; source: number; target: number; factor: number }
  | { mode: "Path" | "Harmonic"; source: number; target: number }
  | { mode: "Topology" | "Curvature" }
  | { mode: "Heat"; source: number; time: number };
export type Sample = { id: number; value: number | null };
export type Series = { vertex?: boolean; label: string; unit: string; points: Sample[] };
export type Selection = { trace: number; series: number; point: number };
function compute(mesh: MeshInput, recipe: Recipe) {
  if (!recipe || !modes.includes(recipe.mode)) throw Error("Unknown mesh study");
  if (recipe.mode === "Mirror") return { mode: "Mirror" as const, report: meshMirror(mesh, recipe.plane) };
  if (recipe.mode === "Split")
    return { mode: "Split" as const, report: meshSplit(mesh, [recipe.source, recipe.target, recipe.level]) };
  if (recipe.mode === "Extract")
    return {
      mode: "Extract" as const,
      report: meshExtract(mesh, [recipe.source, recipe.target, recipe.count, recipe.band]),
    };
  if (recipe.mode === "Harmonic")
    return { mode: "Harmonic" as const, report: meshHarmonic(mesh, [recipe.source, recipe.target]) };
  if (recipe.mode === "Distance")
    return {
      mode: "Distance" as const,
      report: meshDistance(mesh, [recipe.source, recipe.target, recipe.factor]),
    };
  if (recipe.mode === "Contour")
    return {
      mode: "Contour" as const,
      report: meshContour(mesh, [recipe.source, recipe.target, recipe.level]),
    };
  if (recipe.mode === "AreaProfile")
    return {
      mode: "AreaProfile" as const,
      report: meshAreaProfile(mesh, [recipe.source, recipe.target, recipe.intervals]),
    };
  if (recipe.mode === "Bands")
    return { mode: "Bands" as const, report: meshBands(mesh, [recipe.source, recipe.target, recipe.count]) };
  if (recipe.mode === "Path")
    return { mode: "Path" as const, report: meshPath(mesh, [recipe.source, recipe.target]) };
  if (recipe.mode === "Heat")
    return { mode: "Heat" as const, report: meshHeat(mesh, [recipe.source, recipe.time]) };
  if (recipe.mode === "Curvature") return { mode: "Curvature" as const, report: discreteSurface(mesh) };
  return { mode: "Topology" as const, report: meshHomology(mesh) };
}
export type Result = ReturnType<typeof compute>;
export type MeshStudy = { mesh: MeshInput; recipe: Recipe; result: Result; selection: Selection };
function vertexSeries(ids: number[], label: string, unit: string, values: (number | null)[]): Series {
  return { label, unit, vertex: true, points: ids.map((id, i) => ({ id, value: values[i] })) };
}
export function selectedPart(study: MeshStudy) {
  const r = study.result.report;
  return "parts" in r ? r.parts[r.parts.length === 1 ? 0 : study.selection.series] : undefined;
}
export function meshStudyObj(study: MeshStudy) {
  const part = selectedPart(study);
  if (!part) throw Error("Choose a surface patch");
  const r = study.result.report;
  const lines = [
    "# Math3D " + r.method + " " + r.meshChecksum,
    "# " + JSON.stringify(study.recipe),
    "o " + part.name,
  ];
  for (let i = 0; i < part.positions.length; i += 3)
    lines.push("v " + part.positions.slice(i, i + 3).join(" "));
  part.sourceFaces.forEach((face, i) =>
    lines.push(
      "# source_face " + face,
      "f " +
        part.indices
          .slice(i * 3, i * 3 + 3)
          .map((v) => v + 1)
          .join(" "),
    ),
  );
  return lines.join("\n") + "\n";
}
export function seriesFor(result: Result): Series[] {
  if (result.mode === "Split" || result.mode === "Extract" || result.mode === "Mirror") {
    const series = result.report.parts.map((p) => ({
      label: p.name + " area by output triangle",
      unit: "u²",
      points: p.faceAreas.map((value, id) => ({ id, value })),
    }));
    if (result.mode === "Mirror")
      series.push(
        {
          label: "Maximum corner displacement by face",
          unit: "u",
          points: result.report.displacements.map((value, id) => ({ id, value })),
        },
        {
          label: "Signed area change by face",
          unit: "u²",
          points: result.report.errors.map((value, id) => ({ id, value })),
        },
      );
    return series;
  }
  if (result.mode === "Bands") {
    const r = result.report;
    return [
      {
        label: "Upper potential by band",
        unit: "V",
        points: r.bands.map((b) => ({ id: b.id, value: b.upper })),
      },
      { label: "Area by band", unit: "u²", points: r.bands.map((b) => ({ id: b.id, value: b.area })) },
      { label: "Signed area error", unit: "u²", points: r.bands.map((b) => ({ id: b.id, value: b.error })) },
      {
        label: "Potential width",
        unit: "V",
        points: r.bands.map((b) => ({ id: b.id, value: b.upper - b.lower })),
      },
    ];
  }

  if (result.mode === "AreaProfile") {
    const r = result.report;
    return [
      {
        label: "Area at or below level (V)",
        unit: "u²",
        points: r.samples.map((s) => ({ id: s.level, value: s.area })),
      },
      {
        label: "Area above level (V)",
        unit: "u²",
        points: r.samples.map((s) => ({ id: s.level, value: s.above })),
      },
      {
        label: "Cumulative area fraction",
        unit: "ratio",
        points: r.samples.map((s) => ({ id: s.level, value: s.fraction })),
      },
      {
        label: "Area exactly at level (V)",
        unit: "u²",
        points: r.samples.map((s) => ({ id: s.level, value: s.atom })),
      },
      vertexSeries(r.ids, "Harmonic potential", "V", r.potential),
    ];
  }

  if (result.mode === "Contour") {
    const r = result.report;
    return [
      vertexSeries(r.ids, "Harmonic potential", "V", r.potential),
      ...(r.segments.length
        ? [
            {
              label: "Length by contour segment",
              unit: "u",
              points: r.segments.map((e, id) => ({ id, value: e.length })),
            },
          ]
        : []),
    ];
  }

  if (result.mode === "Distance") {
    const r = result.report;
    return [
      vertexSeries(r.ids, "Heat distance from " + r.source, "u", r.estimate),
      vertexSeries(r.ids, "Chord from " + r.source, "u", r.chord),
      vertexSeries(r.ids, "Edge distance from " + r.source, "u", r.edge),
      vertexSeries(
        r.ids,
        "Estimate minus chord",
        "u",
        r.estimate.map((v, i) => (v === null ? null : v - r.chord[i])),
      ),
      vertexSeries(
        r.ids,
        "Edge distance minus estimate",
        "u",
        r.estimate.map((v, i) => (v === null ? null : r.edge[i]! - v)),
      ),
    ];
  }
  if (result.mode === "Harmonic") {
    const r = result.report;
    return [
      vertexSeries(r.ids, "Potential from " + r.source + " to " + r.target, "V", r.potential),
      vertexSeries(r.ids, "Integrated flux at unit conductivity", "A", r.flux),
      {
        label: "Relative residual by iteration",
        unit: "ratio",
        points: r.history.map((value, id) => ({ id, value })),
      },
    ];
  }
  if (result.mode === "Path") {
    const r = result.report;
    return [
      vertexSeries(r.ids, "Edge distance from " + r.source, "u", r.distance),
      vertexSeries(r.ids, "Chord from " + r.source, "u", r.chord),
      vertexSeries(
        r.ids,
        "Edge distance minus chord",
        "u",
        r.distance.map((d, i) => (d === null ? null : d - r.chord[i])),
      ),
      ...(r.path.length ? [vertexSeries(r.path, "Cumulative length along path", "u", r.cumulative)] : []),
    ];
  }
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
  if (result.mode === "Split" || result.mode === "Extract" || result.mode === "Mirror")
    return [{ name: "Full mesh", path: [] as number[] }];
  if (result.mode === "Bands") return [{ name: "Full mesh", path: [] as number[] }];
  if (result.mode === "AreaProfile") return [{ name: "Full mesh", path: [] as number[] }];
  if (result.mode === "Contour") return [{ name: "Full mesh", path: [] as number[] }];
  if (result.mode === "Path" || result.mode === "Distance")
    return [
      { name: "Full mesh", path: [] as number[] },
      ...(result.report.path.length ? [{ name: "Shortest edge route", path: result.report.path }] : []),
    ];
  if (result.mode === "Heat" || result.mode === "Harmonic")
    return [{ name: "Full mesh", path: [] as number[] }];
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
  const columns: Record<string, number | null> = {};
  if (result.mode === "Heat") {
    columns.impulse_vertex = result.report.source;
    columns.time = result.report.time;
    columns.max_relative_residual = result.report.maxResidual;
  }
  if (result.mode === "Path") {
    columns.source_vertex = result.report.source;
    columns.target_vertex = result.report.target;
    columns.route_length = result.report.length;
  }
  if (result.mode === "Harmonic") {
    columns.zero_pin = result.report.source;
    columns.unit_pin = result.report.target;
    columns.conductance = result.report.conductance;
    columns.relative_residual = result.report.relative;
  }
  if (result.mode === "Distance") {
    const d = result.report;
    Object.assign(columns, {
      source_vertex: d.source,
      target_vertex: d.target,
      time_factor: d.factor,
      time: d.time,
      heat_residual: d.heatResidual,
      poisson_residual: d.poissonResidual,
      flat_faces: d.flatFaces,
      outside_bounds: d.outside,
    });
  }
  if (result.mode === "Contour") {
    const r = result.report;
    Object.assign(columns, {
      zero_pin: r.source,
      unit_pin: r.target,
      field_residual: r.relative,
      level: r.level,
      plateau_faces: r.plateau.length,
      total_length: r.length,
    });
  }
  if (result.mode === "AreaProfile") {
    const r = result.report;
    Object.assign(columns, {
      zero_pin: r.source,
      unit_pin: r.target,
      field_residual: r.relative,
      intervals: r.intervals,
      component_area: r.total,
      constant_area: r.flatArea,
    });
  }
  if (result.mode === "Bands") {
    const r = result.report;
    Object.assign(columns, {
      zero_pin: r.source,
      unit_pin: r.target,
      field_residual: r.relative,
      band_count: r.count,
      target_area: r.targetArea,
      max_area_error: r.maxError,
    });
  }
  const part = selectedPart(study);
  if (result.mode === "Split")
    Object.assign(columns, {
      zero_pin: result.report.source,
      unit_pin: result.report.target,
      level: result.report.level,
    });
  if (result.mode === "Extract")
    Object.assign(columns, {
      zero_pin: result.report.source,
      unit_pin: result.report.target,
      band: result.report.band.id,
      lower_V: result.report.band.lower,
      upper_V: result.report.band.upper,
    });
  if (result.mode === "Mirror") {
    const [nx, ny, nz] = result.report.normal;
    Object.assign(columns, { nx, ny, nz, offset: result.report.offset });
  }
  const extra = Object.values(columns);
  const bands = result.mode === "Bands" ? result.report.bands : null;
  return (
    [
      "method,source,series,unit,id,value,status" +
        (part ? ",source_face" : "") +
        (extra.length ? "," + Object.keys(columns).join(",") : "") +
        (bands ? ",lower_V,upper_V,band_area,area_error,bisections" : ""),
      ...series.points.map(({ id, value }, i) =>
        [
          r.method,
          r.meshChecksum,
          series.label,
          series.unit,
          id,
          value,
          value === null ? "unavailable" : "measured",
          ...(part ? [part.sourceFaces[i]] : []),
          ...extra,
          ...(bands
            ? [bands[i].lower, bands[i].upper, bands[i].area, bands[i].error, bands[i].iterations]
            : []),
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
