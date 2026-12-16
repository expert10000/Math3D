import { getGeometryExactSurfacePreset } from "../geometry/exactSurfaceAnalysis";
import { compileExpression } from "../math/expression";
import { marchingCubesVolume } from "../math/marchingCubes";
import { computeMeshFaceComponents } from "../mesh/meshFaceComponents";
import { measureMeshShellVolumes } from "../mesh/meshShellVolumes";
import { getGraphFunction } from "../math/surfaceInvariants";
import type { SurfaceId } from "../components/SurfaceViewer";
import type { CanonicalSurfaceDefinition, SurfaceAxisDomain, SurfaceConvergenceOffsetQualification, SurfaceConvergencePayload, SurfaceConvergenceQuantity, SurfaceConvergenceRow, SurfaceFluxField } from "./contracts";
import { analyzeExactSurfaceDifferentialPoint, analyzeParametricDifferentialPoint, type SurfaceParametricEvaluator, type SurfaceDifferentialPoint, type SurfaceDifferentialVec3 } from "./differentialGeometry";
import { BUILT_IN_TORUS_VOLUME, presetMarkerMatches, representedNumericPreset } from "./surfaceReportDifferential";
import { restrictSurfaceChartDomain, SURFACE_PATCH_MESH_RESOLUTION, surfaceChartAxes, torusChartPatchMeshTopology,
  surfaceChartPatchMeshGrid, supportsFormulaChartPatchDisk, torusSeamAvailability, type SurfaceChartSeamAxis, type SurfaceChartBounds, type SurfaceChartDomain,
  type SurfaceChartPatchMeshTopology } from "./surfaceChartBounds";
import { torusPatchGaussBonnet } from "./torusPatchGaussBonnet";

export type SurfaceConvergenceInput = {
  definition: CanonicalSurfaceDefinition;
  footprint: SurfaceConvergencePayload["footprint"];
  chartBounds?: SurfaceChartBounds;
  fluxField?: SurfaceFluxField;
};
export type SurfaceChartPatchMesh = {
  bounds: SurfaceChartBounds;
  resolution: number;
  positions: Float32Array;
  indices: Uint32Array;
  parameterCoordinates: Float64Array;
  stitchedU?: true;
  stitchedV?: true;
};

type CaptureChartMesh = (grid: Omit<SurfaceChartPatchMesh, "bounds">) => void;

export const SURFACE_CONVERGENCE_LEVELS = [16, 32, SURFACE_PATCH_MESH_RESOLUTION] as const;
const chartFamilies = ["plane", "sphere", "cylinder", "hyperbolicParaboloid", "torus", "catenoid"];
const exactFamily = (family: string) => family === "hyperbolicParaboloid" ? "saddle" : family;
export const compileSurfaceChartCoordinates = (expressions: Readonly<Record<string, string>> | undefined) => {
  if (!expressions || !["x", "y", "z"].every((axis) => expressions[axis] && !expressions[axis].startsWith("preset:"))) return null;
  const [x, y, z] = ["x", "y", "z"].map((axis) => compileExpression(expressions[axis], ["u", "v"]).fn);
  return x && y && z ? (u: number, v: number): SurfaceDifferentialVec3 => {
    const parameters = { u, v };
    return [x(parameters), y(parameters), z(parameters)];
  } : null;
};

function chartEvaluator(definition: CanonicalSurfaceDefinition, periodicAxis?: SurfaceChartSeamAxis) {
  const { domain, representation, orientation, units, source } = definition;
  let evaluate: SurfaceParametricEvaluator | null = null;
  let expressionChart = false;
  let axis: { u: SurfaceAxisDomain; v: SurfaceAxisDomain };
  if (representation === "explicit" && domain.kind === "graph") {
    axis = { u: domain.x, v: domain.y };
    const formula = source.expressions?.formula;
    const graph = formula?.startsWith("preset:graph_")
      ? getGraphFunction(formula.slice(7) as SurfaceId) : null;
    const compiled = formula && !formula.startsWith("preset:") ? compileExpression(formula, ["x", "y"]).fn : null;
    if (graph) evaluate = (x, y) => [x, y, graph(x, y)];
    else if (compiled) evaluate = (x, y) => [x, y, compiled({ x, y })];
  } else if (representation === "parametric" && domain.kind === "parameter") {
    axis = { u: domain.u, v: domain.v };
    const family = source.familyId;
    if (chartFamilies.slice(0, 4).includes(family) && presetMarkerMatches(definition, family)) {
      const preset = getGeometryExactSurfacePreset(exactFamily(family));
      const exact = { ...preset, domain: {
        u: { ...preset.domain.u, ...domain.u }, v: { ...preset.domain.v, ...domain.v },
      } };
      return { axis, evaluate: exact.evaluate, derivative: (u: number, v: number) =>
        analyzeExactSurfaceDifferentialPoint({ definition: exact, u, v, orientation, units }),
      derivatives: "analytic derivatives", expressionChart };
    }
    const preset = representedNumericPreset(definition);
    evaluate = preset ?? compileSurfaceChartCoordinates(source.expressions);
    expressionChart = !preset && !!evaluate;
  } else return null;
  if (!evaluate) return null;
  // Use periodic stencils only for an explicitly qualified seam crossing.
  const derivativeDomain = { u: { ...axis.u, periodic: periodicAxis === "u" }, v: { ...axis.v, periodic: periodicAxis === "v" } };
  return { axis, evaluate, derivative: (u: number, v: number) =>
    analyzeParametricDifferentialPoint({ evaluate, u, v, domain: derivativeDomain, orientation, units,
      representation: representation === "explicit" ? "explicit" : "parametric" }),
  derivatives: "numerical derivatives", expressionChart };
}

export function surfaceConvergenceAvailability(definition: CanonicalSurfaceDefinition) {
  if (definition.representation === "implicit" && definition.domain.kind === "spatial-bounds") {
    const formula = definition.source.expressions?.formula;
    return formula && !formula.startsWith("preset:") && compileExpression(formula, ["x", "y", "z"]).fn
      ? { whole: true, selection: false, reason: "Implicit formula and bounds support derived Mesh area. Selected sample masks need a chart." }
      : { whole: false, selection: false, reason: "This source has no usable implicit formula and bounds." };
  }
  if (chartEvaluator(definition))
    return { whole: true, selection: true, reason: "The chart and derived Mesh will use the same domain or selected UV footprint." };
  return { whole: false, selection: false, reason: "This source has no supported evaluator for independent resampling." };
}

const emptyValues = (): Record<SurfaceConvergenceQuantity, number | null> =>
  ({ area: null, gaussian: null, mean: null, meshArea: null });
const quantities = ["area", "gaussian", "mean", "meshArea"] as const;
const covered = (row: SurfaceConvergenceRow, quantity: SurfaceConvergenceQuantity) =>
  quantity === "area" ? row.coverage.chart : quantity === "meshArea" ? row.coverage.mesh : row.coverage.curvature;

function nearestIndex(sorted: readonly number[], value: number) {
  let low = 0;
  let high = sorted.length - 1;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (value > (sorted[middle] + sorted[middle + 1]) / 2) low = middle + 1;
    else high = middle;
  }
  return low;
}

function regionClassifier(footprint: SurfaceConvergenceInput["footprint"]) {
  if (!footprint) return () => true;
  const { parameterCoordinates, selected } = footprint;
  if (parameterCoordinates.length !== 2 * selected.length || !selected.some(Boolean))
    throw new Error("The selected UV footprint does not match the recorded samples.");
  const byV = new Map<number, Map<number, boolean>>();
  selected.forEach((value, index) => {
    const u = parameterCoordinates[2 * index];
    const v = parameterCoordinates[2 * index + 1];
    if (!Number.isFinite(u) || !Number.isFinite(v)) return;
    const row = byV.get(v) ?? new Map<number, boolean>();
    row.set(u, !!value || row.get(u) === true);
    byV.set(v, row);
  });
  const vs = [...byV.keys()].sort((a, b) => a - b);
  const rows = vs.map((v) => {
    const row = byV.get(v)!;
    const us = [...row.keys()].sort((a, b) => a - b);
    return { us, included: us.map((u) => !!row.get(u)) };
  });
  if (!rows.length) throw new Error("No finite UV coordinates define the selected region.");
  return (u: number, v: number) => {
    const row = rows[nearestIndex(vs, v)];
    return row.included[nearestIndex(row.us, u)];
  };
}

export function triangleArea(a: SurfaceDifferentialVec3, b: SurfaceDifferentialVec3, c: SurfaceDifferentialVec3) {
  const [x, y, z] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [i, j, k] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return .5 * Math.hypot(y * k - z * j, z * i - x * k, x * j - y * i);
}

function createChartMesh(
  points: SurfaceDifferentialVec3[], indices: Uint32Array, resolution: number,
  uAt: (i: number) => number, vAt: (i: number) => number, topology: SurfaceChartPatchMeshTopology,
): Parameters<CaptureChartMesh>[0] | undefined {
  const size = resolution + 1;
  const { width, height, stitchedU, stitchedV } = surfaceChartPatchMeshGrid(topology, resolution);
  // Keep the lower endpoint's representative on each certified seam.
  const vertices = Array.from({ length: width * height }, (_, i): SurfaceDifferentialVec3 => {
    const [x, y, z] = points[Math.floor(i / width) * size + i % width];
    return [Math.fround(x), Math.fround(y), Math.fround(z)];
  });
  if (vertices.some(vertex => !vertex.every(Number.isFinite))) return;
  const positions = new Float32Array(3 * vertices.length);
  const parameterCoordinates = new Float64Array(2 * vertices.length);
  for (let i = 0; i < vertices.length; i++) {
    positions.set(vertices[i], 3 * i);
    parameterCoordinates[2 * i] = uAt(i % width);
    parameterCoordinates[2 * i + 1] = vAt(Math.floor(i / width));
  }
  if (stitchedU || stitchedV) {
    // Preserve face order and winding while identifying the final row or column with its first.
    for (let i = 0; i < indices.length; i++) {
      const index = indices[i];
      indices[i] = (Math.floor(index / size) % height) * width + (index % size) % width;
    }
  }
  // A positive-area triangle can collapse when converted to Mesh's Float32 buffers.
  for (let i = 0; i < indices.length; i += 3) {
    if (!(triangleArea(vertices[indices[i]], vertices[indices[i + 1]], vertices[indices[i + 2]]) > 0)) return;
  }
  return { resolution, positions, indices, parameterCoordinates,
    ...(stitchedU ? { stitchedU: true } : {}), ...(stitchedV ? { stitchedV: true } : {}) };
}

const chartAreaScale = (point: SurfaceDifferentialPoint) =>
  point.masks.valid && point.metricDeterminant !== null && point.metricDeterminant > 0
    ? Math.sqrt(point.metricDeterminant) : NaN;

function qualifyOffsets(samples: readonly { value: number; scale: number }[]): SurfaceConvergenceOffsetQualification {
  const [midpoint, ...shifted] = samples;
  if (samples.some(({ value, scale }) => !Number.isFinite(value) || !Number.isFinite(scale))) return "offset-incomplete";
  // For signed flux, scale the disagreement by the contributions before they cancel.
  return shifted.some(sample => Math.abs(sample.value - midpoint.value) > 0.1 * Math.max(sample.scale, midpoint.scale))
    ? "offset-disagreement" : "offset-checked";
}

function checkChartOffsets(
  resolution: number, { axis, derivative }: NonNullable<ReturnType<typeof chartEvaluator>>,
  checkArea: boolean, normalFlux?: ReturnType<typeof compileFluxField>,
) {
  const strata = Math.min(16, resolution);
  const du = (axis.u.max - axis.u.min) / resolution;
  const dv = (axis.v.max - axis.v.min) / resolution;
  const offsets = [[0.5, 0.5], [0.23, 0.37], [0.61, 0.125]] as const;
  const totals = offsets.map(([u, v]) => {
    let area = 0, flux = 0, fluxMagnitude = 0;
    for (let j = 0; j < strata; j++) for (let i = 0; i < strata; i++) {
      const column = Math.floor((i + 0.5) * resolution / strata);
      const row = Math.floor((j + 0.5) * resolution / strata);
      const point = derivative(axis.u.min + (column + u) * du, axis.v.min + (row + v) * dv);
      const scale = chartAreaScale(point);
      area += scale;
      if (normalFlux) {
        const contribution = point.jet && point.normal ? normalFlux(point.jet.position, point.normal) * scale : NaN;
        flux += contribution;
        fluxMagnitude += Math.abs(contribution);
      }
    }
    return { area, flux, fluxMagnitude };
  });
  return {
    areaQualification: checkArea ? qualifyOffsets(totals.map(({ area }) => ({ value: area, scale: area }))) : undefined,
    fluxQualification: normalFlux ? qualifyOffsets(totals.map(({ flux, fluxMagnitude }) => ({ value: flux, scale: fluxMagnitude }))) : undefined,
  };
}

function compileFluxField(field: SurfaceFluxField) {
  const variables = ["x", "y", "z"] as const;
  const [fx, fy, fz] = variables.map((axis) => {
    const compiled = compileExpression(field[axis], [...variables]);
    if (!compiled.fn) throw new Error("Enter a valid F" + axis + " expression using x, y, and z.");
    return compiled.fn;
  });
  return ([x, y, z]: SurfaceDifferentialVec3, [nx, ny, nz]: SurfaceDifferentialVec3) => {
    const position = { x, y, z };
    return fx(position) * nx + fy(position) * ny + fz(position) * nz;
  };
}

function runChart(
  resolution: number, evaluator: NonNullable<ReturnType<typeof chartEvaluator>>,
  includes: (u: number, v: number) => boolean, capture?: CaptureChartMesh, topology: SurfaceChartPatchMeshTopology = "disk",
  normalFlux?: ReturnType<typeof compileFluxField>,
): SurfaceConvergenceRow {
  const { axis, evaluate, derivative } = evaluator;
  const du = (axis.u.max - axis.u.min) / resolution;
  const dv = (axis.v.max - axis.v.min) / resolution;
  const uAt = (index: number) => index === resolution ? axis.u.max : axis.u.min + index * du;
  const vAt = (index: number) => index === resolution ? axis.v.max : axis.v.min + index * dv;
  const size = resolution + 1;
  const points = Array.from({ length: size * size }, (_, i) => evaluate(uAt(i % size), vAt(Math.floor(i / size))));
  const measureVolume = topology === "closed-torus";
  const indices = capture || measureVolume ? new Uint32Array(6 * resolution ** 2) : null;
  const coverage = { requested: 0, chart: 0, curvature: 0, mesh: 0 };
  let area = 0, gaussian = 0, mean = 0, meshArea = 0, meshTriangles = 0;
  let fluxTotal = 0, fluxCovered = 0;
  for (let j = 0; j < resolution; j++) for (let i = 0; i < resolution; i++) {
    const u = axis.u.min + (i + .5) * du;
    const v = axis.v.min + (j + .5) * dv;
    if (!includes(u, v)) continue;
    coverage.requested++;
    const point = derivative(u, v);
    const weight = chartAreaScale(point) * du * dv;
    if (Number.isFinite(weight)) {
      coverage.chart++;
      area += weight;
      if (normalFlux && point.normal && point.jet) {
        const contribution = normalFlux(point.jet.position, point.normal) * weight;
        if (Number.isFinite(contribution)) {
          fluxTotal += contribution;
          fluxCovered++;
        }
      }
      if (!point.masks.uncertain && point.gaussianCurvature !== null && point.meanCurvature !== null &&
        Number.isFinite(point.gaussianCurvature) && Number.isFinite(point.meanCurvature)) {
        coverage.curvature++;
        gaussian += point.gaussianCurvature * weight;
        mean += point.meanCurvature * weight;
      }
    }
    const a = j * size + i, b = a + 1, c = a + size, d = c + 1;
    const left = triangleArea(points[a], points[b], points[d]), right = triangleArea(points[a], points[d], points[c]);
    if (Number.isFinite(left + right) && left + right > 0) {
      coverage.mesh++;
      meshArea += left + right;
      meshTriangles += Number(left > 0) + Number(right > 0);
      if (indices && left > 0 && right > 0) indices.set([a, b, d, a, d, c], 6 * (j * resolution + i));
    }
  }
  const measured = { area: coverage.chart ? area : null, gaussian: coverage.curvature ? gaussian : null,
    mean: coverage.curvature ? mean : null, meshArea: coverage.mesh ? meshArea : null };
  const chartMeshDifference = coverage.requested > 0 && coverage.chart === coverage.requested && coverage.mesh === coverage.requested
    ? meshArea - area : null;
  let signedMeshVolume: number | null = null;
  if (indices && coverage.chart === resolution ** 2 && meshTriangles === indices.length / 3) {
    const mesh = createChartMesh(points, indices, resolution, uAt, vAt, topology);
    if (mesh) {
      if (measureVolume) {
        const shells = computeMeshFaceComponents(mesh.indices, mesh.positions.length / 3);
        if (shells.components.length === 1) {
          signedMeshVolume = measureMeshShellVolumes(mesh.positions, mesh.indices, shells)[0].signedVolume;
        }
      }
      capture?.(mesh);
    }
  }
  return { resolution, measured, change: emptyValues(), coverage, meshTriangles, chartMeshDifference,
    ...(measureVolume ? { signedMeshVolume } : {}),
    ...(normalFlux ? { flux: { covered: fluxCovered,
      value: fluxCovered > 0 && fluxCovered === coverage.requested && Number.isFinite(fluxTotal) ? fluxTotal : null } } : {}) };
}

function runImplicit(resolution: number, domain: Extract<CanonicalSurfaceDefinition["domain"], { kind: "spatial-bounds" }>,
  evaluate: (values: Record<string, number>) => number, iso: number): SurfaceConvergenceRow {
  const size = resolution + 1;
  const spacing = domain.min.map((min, index) => (domain.max[index] - min) / resolution) as [number, number, number];
  // Keep the formula's signs and finite values intact until edge interpolation.
  const scalars = new Float64Array(size ** 3);
  let finite = 0;
  const point = { x: 0, y: 0, z: 0 };
  for (let k = 0, offset = 0; k < size; k++) for (let j = 0; j < size; j++) for (let i = 0; i < size; i++, offset++) {
    point.x = domain.min[0] + i * spacing[0];
    point.y = domain.min[1] + j * spacing[1];
    point.z = domain.min[2] + k * spacing[2];
    scalars[offset] = evaluate(point);
    if (Number.isFinite(scalars[offset])) finite++;
  }
  const mesh = finite === scalars.length ? marchingCubesVolume({ dims: [size, size, size], scalars, spacing, origin: [...domain.min] }, iso) : null;
  let area = 0, meshTriangles = 0;
  if (mesh) {
    const vertex = (i: number): SurfaceDifferentialVec3 => [mesh.positions[i * 3], mesh.positions[i * 3 + 1], mesh.positions[i * 3 + 2]];
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const face = triangleArea(vertex(mesh.indices[i]), vertex(mesh.indices[i + 1]), vertex(mesh.indices[i + 2]));
      if (face > 0 && Number.isFinite(face)) { area += face; meshTriangles++; }
    }
  }
  return { resolution, measured: { ...emptyValues(), meshArea: meshTriangles ? area : null }, change: emptyValues(),
    coverage: { requested: scalars.length, chart: null, curvature: null, mesh: finite }, meshTriangles, chartMeshDifference: null };
}

function referenceFor(input: SurfaceConvergenceInput) {
  const { definition, footprint, chartBounds } = input;
  const domain = definition.domain;
  const close = (a: number, b: number) => Math.abs(a - b) <= 1e-8;
  if (footprint || chartBounds || !presetMarkerMatches(definition, "sphere") || domain.kind !== "parameter" ||
      !close(domain.u.max - domain.u.min, 2 * Math.PI) || !close(domain.v.min, 0) || !close(domain.v.max, Math.PI)) return null;
  return { area: 4 * Math.PI, gaussian: 4 * Math.PI, label: "Full built-in unit sphere · analytic reference" };
}

export function computeSurfaceConvergence(
  input: SurfaceConvergenceInput,
  progress?: (complete: number) => void,
  onPatchMesh?: (mesh: SurfaceChartPatchMesh) => void,
): SurfaceConvergencePayload {
  const { definition, footprint, chartBounds, fluxField } = input;
  if (fluxField && !chartBounds) throw new Error("Measuring signed flux requires chart bounds.");
  const normalFlux = fluxField ? compileFluxField(fluxField) : undefined;
  const domain = definition.domain;
  const requestedSeam = chartBounds?.crossUSeam ? "u" : chartBounds?.crossVSeam ? "v" : undefined;
  const certifiedSeam = requestedSeam && torusSeamAvailability(definition, requestedSeam) === "full-turn" ? requestedSeam : undefined;
  const chart = chartEvaluator(definition, certifiedSeam);
  let patchDomain: SurfaceChartDomain | undefined;
  let seam: SurfaceConvergencePayload["seam"];
  if (chartBounds) {
    if (!chart || footprint || (domain.kind !== "graph" && domain.kind !== "parameter")) {
      throw new Error("Measuring by chart bounds requires a supported graph or parameter chart.");
    }
    patchDomain = restrictSurfaceChartDomain(domain, chartBounds, certifiedSeam);
    if (certifiedSeam && domain.kind === "parameter") {
      const { min, max } = domain[certifiedSeam];
      const [start, end] = certifiedSeam === "u" ? [chartBounds.horizontalMin, chartBounds.horizontalMax]
        : [chartBounds.verticalMin, chartBounds.verticalMax];
      seam = { axis: certifiedSeam, start, end, period: max - min };
    }
  }
  const meshTopology = patchDomain && torusChartPatchMeshTopology(definition, patchDomain, seam?.axis === "u");
  const customDisk = chart?.expressionChart && supportsFormulaChartPatchDisk(definition);
  let patchMesh: SurfaceChartPatchMesh | undefined;
  const capturePatch: CaptureChartMesh | undefined = chartBounds && onPatchMesh && (meshTopology || customDisk)
    ? (grid) => { patchMesh = { ...grid, bounds: chartBounds }; }
    : undefined;
  let evaluateRow: (resolution: number) => SurfaceConvergenceRow;
  let offsetChart: NonNullable<ReturnType<typeof chartEvaluator>> | undefined;
  let method: SurfaceConvergencePayload["method"];
  let notes: string[];
  if (chart) {
    method = "chart-midpoint";
    const includes = regionClassifier(footprint);
    const axes = patchDomain && surfaceChartAxes(patchDomain);
    let studyChart = axes ? { ...chart, axis: { u: axes.horizontal, v: axes.vertical } } : chart;
    let captureStudyPatch = capturePatch;
    if (seam && domain.kind === "parameter") {
      const { min, max } = domain[seam.axis];
      const wrap = (value: number) => value > max ? min + (value - max) : value;
      const crossedCoordinate = seam.axis === "u" ? 0 : 1;
      const parameters = (u: number, v: number): [number, number] =>
        crossedCoordinate === 0 ? [wrap(u), v] : [u, wrap(v)];
      studyChart = { ...studyChart,
        evaluate: (u: number, v: number) => chart.evaluate(...parameters(u, v)),
        derivative: (u: number, v: number) => chart.derivative(...parameters(u, v)) };
      captureStudyPatch = capturePatch ? (grid) => {
        for (let i = crossedCoordinate; i < grid.parameterCoordinates.length; i += 2) {
          grid.parameterCoordinates[i] = wrap(grid.parameterCoordinates[i]);
        }
        capturePatch(grid);
      } : undefined;
    }
    if (!footprint) offsetChart = studyChart;
    evaluateRow = (resolution) => runChart(resolution, studyChart, includes,
      resolution === SURFACE_PATCH_MESH_RESOLUTION ? captureStudyPatch : undefined, meshTopology ?? "disk", normalFlux);
    notes = [
      `Chart midpoint quadrature using ${chart.derivatives}. Two triangles per valid parameter cell approximate Mesh area.`,
      footprint ? "The selection footprint is frozen in UV using the nearest original sample row and column. Each grid includes cells whose centers fall inside that footprint."
        : seam ? "Every grid covers one continuous chart rectangle across the " + seam.axis + " seam."
          : chartBounds ? "Every grid covers the entered chart rectangle."
            : "Every grid covers the same recorded chart domain.",
      "Changes are signed differences from the previous complete run. Mesh minus chart uses complete results on the same cells.",
    ];
  } else if (definition.representation === "implicit" && domain.kind === "spatial-bounds" && !footprint) {
    const compiled = compileExpression(definition.source.expressions?.formula ?? "", ["x", "y", "z"]);
    if (!compiled.fn) throw new Error("The implicit source formula cannot be evaluated.");
    const fn = compiled.fn;
    const iso = Number(definition.source.settings?.isoValue ?? 0);
    method = "implicit-isosurface";
    evaluateRow = (resolution) => runImplicit(resolution, domain, fn, iso);
    notes = ["Marching cubes on the recorded implicit formula, iso value, and fixed spatial bounds. Derived triangle areas may differ from the viewer preview.",
      "Coverage counts finite lattice samples. Chart area and curvature integrals are unavailable for this implicit study."];
  } else throw new Error("The source or selected region has no supported resampling method.");

  const rows: SurfaceConvergenceRow[] = [];
  for (const resolution of SURFACE_CONVERGENCE_LEVELS) {
    const row = evaluateRow(resolution);
    const previous = rows.at(-1);
    if (previous && row.coverage.requested > 0 && previous.coverage.requested > 0) for (const quantity of quantities) {
      const value = row.measured[quantity], baseline = previous.measured[quantity];
      if (value !== null && baseline !== null && covered(row, quantity) === row.coverage.requested &&
        covered(previous, quantity) === previous.coverage.requested) row.change[quantity] = value - baseline;
    }
    rows.push(row);
    progress?.(rows.length);
  }
  const finest = rows.at(-1);
  const checkArea = !!chart?.expressionChart && finest !== undefined && finest.coverage.chart === finest.resolution ** 2;
  const checkFlux = rows.some(row => row.flux?.value != null) ? normalFlux : undefined;
  const { areaQualification, fluxQualification } = offsetChart && finest && (checkArea || checkFlux)
    ? checkChartOffsets(finest.resolution, offsetChart, checkArea, checkFlux) : {};
  const areaUnresolved = areaQualification !== undefined && areaQualification !== "offset-checked";
  const fluxUnresolved = fluxQualification !== undefined && fluxQualification !== "offset-checked";
  if (areaUnresolved || fluxUnresolved) {
    for (const row of rows) {
      if (areaUnresolved) {
        row.change.area = null;
        row.change.meshArea = null;
        row.chartMeshDifference = null;
      }
      if (row.flux) row.flux.value = null;
    }
  }
  if (patchMesh && (meshTopology || areaQualification === "offset-checked")) onPatchMesh?.(patchMesh);
  const patchGaussBonnet = patchDomain?.kind === "parameter" && presetMarkerMatches(definition, "torus")
    ? torusPatchGaussBonnet(patchDomain, rows) : undefined;
  return { kind: "convergence", scope: chartBounds ? "chart-bounds" : footprint ? "selection" : "whole",
    domain: patchDomain ?? domain, ...(seam ? { seam } : {}), ...(patchGaussBonnet ? { patchGaussBonnet } : {}),
    ...(meshTopology === "closed-torus" ? { torusVolumeReference: BUILT_IN_TORUS_VOLUME } : {}),
    ...(areaQualification ? { areaQualification } : {}),
    ...(fluxField ? { fluxField } : {}),
    ...(fluxQualification ? { fluxQualification } : {}),
    footprint, method, rows, reference: referenceFor(input), notes };
}
