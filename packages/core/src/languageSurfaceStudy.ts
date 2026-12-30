import { surfaceMeshStudy } from "./surfaceMeshStudy";
import { parseSessionProgram, LanguageError, type SyntaxNode } from "./languageParser";
import { runSurfaceCommand } from "./nativeSurfaceCommands";
import { constant } from "./nativePlotSyntax";
import { runNativeGeometryStudy, NATIVE_GEOMETRY_LEVELS } from "./nativeGeometryStudy";
import { surfaceSnapshot } from "./nativeSurfaceSnapshot";
import { prepareSurfaceDocumentDifferential } from "./mathematicalParametricDocuments";
import { computeMathematicalSurfaceMetric } from "./mathematicalSurfaceMetric";
import { computeMathematicalSurfaceCurvature } from "./mathematicalSurfaceCurvature";
import { solveMathematicalSurfaceGeodesic } from "./mathematicalSurfaceGeodesic";
import type { ScientificValue } from "./languageValues";

const chart = "Plot3D[x*y,{x,0,1},{y,0,1}]";
export const studyCommands = new Map<string, [string, string, number]>([
  ...[
    "M3DMetricTensor",
    "M3DFundamentalForms",
    "M3DPrincipalDirections",
    "M3DPrincipalCurvatures",
    "M3DGaussianCurvature",
  ].map((head): [string, [string, string, number]] => [
    head,
    [head + "[surface,{u,v}]", head + "[" + chart + ",{1/2,1/2}]", 2],
  ]),
  [
    "M3DGeodesic",
    ["M3DGeodesic[surface,{u,v},{du,dv},duration]", "M3DGeodesic[" + chart + ",{1/2,1/2},{1/10,0},1]", 4],
  ],
  // Two refinement levels demonstrate convergence within the interactive session budget.
  ["M3DSurfaceMeshStudy", ["M3DSurfaceMeshStudy[surface,side]", "M3DSurfaceMeshStudy[Sphere[2],17]", 2]],
  ["M3DMeshFrom", ["M3DMeshFrom[surface,side]", "M3DMeshFrom[" + chart + ",9]", 2]],
  ["M3DRefine", ["M3DRefine[surface,side]", "M3DRefine[" + chart + ",17]", 2]],
  ["M3DMeshQuality", ["M3DMeshQuality[surface,side]", "M3DMeshQuality[" + chart + ",17]", 2]],
  ["M3DReport", ["M3DReport[surface]", "M3DReport[" + chart + "]", 1]],
]);

export function surfaceStudy(source: string, signal?: AbortSignal): ScientificValue {
  const parsed = parseSessionProgram(source);
  const n = parsed.root.args[0],
    head = n.text;
  if (head === "M3DSurfaceMeshStudy") {
    const { report, document } = surfaceMeshStudy(source, signal);
    const last = report.summary[report.summary.length - 1];
    return { kind: "Scientific", head, precision: "binary64", data: report,
      evidence: { identity: document.identity, alignment: "same-parameter-vertex", mesh: "float32" },
      display: report.source + " · " + last.faces + " triangles · K RMSE " + last.rmseK.toPrecision(4) +
        " · H RMSE " + last.rmseH.toPrecision(4) + " · " + report.common + " common probes" };
  }
  const [body, arg, velocity, duration] = n.args;
  if (
    parsed.root.args.length !== 1 ||
    n.kind !== "call" ||
    studyCommands.get(head)?.[2] !== n.args.length ||
    body.kind !== "call" ||
    !["ParametricPlot3D", "Plot3D"].includes(body.text)
  )
    throw Error("Expected an analytic surface command");
  const plot = runSurfaceCommand(source.slice(body.span.start, body.span.end));
  if (typeof plot === "number" || Array.isArray(plot)) throw Error("Expected a surface");
  const { document } = plot;
  const coordinate = (t: SyntaxNode) =>
    constant(parsed.tokens.filter((x) => x.start >= t.span.start && x.end <= t.span.end).map((x) => x.text));
  const pair = (t: SyntaxNode) => {
    if (t.kind !== "list" || t.args.length !== 2) throw Error("Expected a parameter pair");
    return t.args.map(coordinate);
  };
  const base = { kind: "Scientific", head, precision: "binary64" } as const;
  const sourceInfo = {
    identity: document.identity,
    orientation: document.source.orientation,
    bounds: document.source.domain,
  };
  if (["M3DMeshFrom", "M3DMeshQuality", "M3DRefine", "M3DReport"].includes(head)) {
    const side = head === "M3DReport" ? 33 : coordinate(arg);
    if ((side !== 9 && side !== 17 && side !== 33) || (head === "M3DRefine" && side === 9))
      throw Error("Use 9, 17 or 33 samples per side, starting refinement at 17");
    const levels =
      head === "M3DRefine" || head === "M3DReport"
        ? NATIVE_GEOMETRY_LEVELS.filter((l) => l <= side)
        : ([side] as const);
    const study = runNativeGeometryStudy(document, { levels }, { signal });
    const { report, reportHash } = study;
    if (report.status === "cancelled" || report.status === "limit")
      throw new LanguageError("LANG010", report.reason, n.span);
    const summary = report.levels.map(
      ({ side, vertexCount, faceCount, meshChecksum, commonK, commonH, compared, status }) => ({
        side,
        vertexCount,
        faceCount,
        meshChecksum,
        commonK,
        commonH,
        compared,
        status,
      }),
    );
    const evidence = {
      ...sourceInfo,
      status: report.status,
      reason: report.reason,
      reportHash,
      chartPolicy: report.chartPolicy,
      commonSamples: report.commonSamples,
      work: report.work,
      evaluations: report.evaluations,
      method: report.estimator?.method,
      comparison: report.comparison,
      levels: summary,
    };
    const display =
      report.status +
      " · " +
      report.commonSamples +
      " common interior samples · " +
      summary
        .map((l) => l.side + "² K RMSE " + (l.commonK?.rmse.toPrecision(4) ?? "unavailable"))
        .join(" · ");
    if (head === "M3DMeshFrom" || head === "M3DRefine") {
      const mesh = surfaceSnapshot(document, side, study);
      return {
        ...base,
        display,
        evidence,
        data: { ...mesh, positions: Array.from(mesh.positions), indices: Array.from(mesh.indices) },
      };
    }
    return { ...base, display, evidence, data: summary };
  }
  const prepared = prepareSurfaceDocumentDifferential(document);
  if (prepared.status !== "ready") throw Error(prepared.reason);
  const point = pair(arg);
  if (head === "M3DGeodesic") {
    const end = coordinate(duration);
    if (!(end > 0 && end <= 100)) throw Error("Use duration in (0,100]");
    const r = solveMathematicalSurfaceGeodesic(
      prepared.plan,
      point,
      pair(velocity),
      0,
      end,
      { method: "adaptive-rk4", stepSize: end / 40, maxSteps: 512, maxAttempts: 1024, stabilityCheck: false },
      { signal },
    );
    if (r.status !== "completed")
      throw new LanguageError(
        r.status === "cancelled" || r.status === "limit" ? "LANG010" : "LANG005",
        r.reason,
        n.span,
      );
    return {
      ...base,
      display: r.trajectory.length + " geodesic samples",
      data: r.trajectory,
      evidence: {
        ...sourceInfo,
        status: r.status,
        method: "adaptive-rk4",
        work: r.ode.work,
        speedDrift: r.maxAbsoluteSpeedDrift,
        chartPolicy: r.chartPolicy,
      },
    };
  }
  const diff = prepared.plan.evaluate(point, { method: "automatic" }, { signal });
  const metric = computeMathematicalSurfaceMetric(diff, 1);
  const c = computeMathematicalSurfaceCurvature(metric);
  const data =
    head === "M3DMetricTensor"
      ? metric.metricTensor
      : head === "M3DFundamentalForms"
        ? [metric.firstFundamentalForm, metric.secondFundamentalForm]
        : head === "M3DPrincipalDirections"
          ? c.principalDirections
          : head === "M3DPrincipalCurvatures"
            ? [c.k1, c.k2]
            : c.K;
  const missing =
    metric.regularity !== "regular" || data === null || (Array.isArray(data) && data.includes(null));
  return {
    ...base,
    data: missing ? null : data,
    display: missing ? "Unavailable · " + (c.umbilic ? "umbilic" : c.reason) : JSON.stringify(data),
    evidence: {
      ...sourceInfo,
      status: missing ? "unavailable" : c.status,
      method: diff.method,
      work: diff.work,
      point,
      regularity: metric.regularity,
      normal: metric.normal,
      eigenResidual: c.eigenResidual,
      inverseResidual: metric.inverseResidualInfinity,
    },
  };
}
