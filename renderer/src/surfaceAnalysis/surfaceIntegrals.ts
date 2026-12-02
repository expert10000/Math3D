import type { CanonicalSurfaceDefinition, SurfaceChartPayload, SurfaceCurvatureFieldPayload, SurfaceIntegralMeasure, SurfaceIntegralPayload } from "./contracts";

const unavailable = (reason: string): SurfaceIntegralMeasure => ({ value: null, coveredArea: 0, status: "unavailable", reason });
const close = (a: number, b: number) => Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b));
const axisKey = (value: number) => value.toPrecision(12);

/** Row and strip trapezoid quadrature also supports the viewer's staggered parameter rows. */
export function computeSurfaceIntegrals(args: {
  definition: CanonicalSurfaceDefinition;
  chart: SurfaceChartPayload | null;
  curvature?: SurfaceCurvatureFieldPayload | null;
  selection?: Uint8Array | null;
}): SurfaceIntegralPayload {
  const { definition, chart, curvature } = args;
  const count = chart?.sampleCount ?? 0;
  const weights = new Float64Array(count);
  let cells = 0; let covered = 0; let extendedEdges = false;
  if (chart && count && chart.parameterCoordinates.length === count * 2) {
    const rowsByV = new Map<string, number[]>();
    for (let i = 0; i < count; i++) {
      const key = axisKey(chart.parameterCoordinates[i * 2 + 1]);
      rowsByV.set(key, [...(rowsByV.get(key) ?? []), i]);
    }
    const rows = [...rowsByV.values()].sort((a, b) => chart.parameterCoordinates[a[0] * 2 + 1] - chart.parameterCoordinates[b[0] * 2 + 1]);
    const uMin = chart.domain.u.min; const uMax = chart.domain.u.max;
    const polarSphere = definition.representation === "parametric" && definition.source.familyId === "sphere" &&
      ["x", "y", "z"].every((axis) => definition.source.expressions?.[axis] === `preset:sphere:${axis}`) &&
      definition.domain.kind === "parameter" && close(definition.domain.v.min, 0) && close(definition.domain.v.max, Math.PI);
    const scaleAt = (i: number) => {
      const value = chart.areaScale[i];
      if (Number.isFinite(value) && value >= 0) return value;
      const v = chart.parameterCoordinates[i * 2 + 1];
      return polarSphere && chart.degeneracyMask[i] && (close(v, 0) || close(v, Math.PI)) ? 0 : NaN;
    };
    const rowWeights = rows.map((row) => {
      row.sort((a, b) => chart.parameterCoordinates[a * 2] - chart.parameterCoordinates[b * 2]);
      const result = new Map<number, number>();
      if (row.length < 2) return null;
      const start = chart.parameterCoordinates[row[0] * 2]; const end = chart.parameterCoordinates[row.at(-1)! * 2];
      const firstStep = chart.parameterCoordinates[row[1] * 2] - start;
      const lastStep = end - chart.parameterCoordinates[row.at(-2)! * 2];
      const steps = row.slice(1).map((index, j) => chart.parameterCoordinates[index * 2] - chart.parameterCoordinates[row[j] * 2]);
      const sortedSteps = [...steps].sort((a, b) => a - b);
      const typicalStep = sortedSteps[Math.floor(sortedSteps.length / 2)];
      if (start < uMin - 1e-7 || end > uMax + 1e-7 || start - uMin > firstStep * 0.6 + 1e-7 ||
        uMax - end > lastStep * 0.6 + 1e-7 || steps.some((step) => step <= 0 || step > typicalStep * 1.6 + 1e-7)) return null;
      for (let j = 0; j < row.length - 1; j++) {
        const left = row[j]; const right = row[j + 1];
        const delta = chart.parameterCoordinates[right * 2] - chart.parameterCoordinates[left * 2];
        const a = scaleAt(left); const b = scaleAt(right);
        if (delta <= 0 || !Number.isFinite(a) || !Number.isFinite(b)) return null;
        result.set(left, (result.get(left) ?? 0) + delta * a / 2);
        result.set(right, (result.get(right) ?? 0) + delta * b / 2);
      }
      if (start > uMin + 1e-7) { const i = row[0]; result.set(i, (result.get(i) ?? 0) + (start - uMin) * scaleAt(i)); extendedEdges = true; }
      if (end < uMax - 1e-7) { const i = row.at(-1)!; result.set(i, (result.get(i) ?? 0) + (uMax - end) * scaleAt(i)); extendedEdges = true; }
      return result;
    });
    if (rows.length > 1 && close(chart.parameterCoordinates[rows[0][0] * 2 + 1], chart.domain.v.min) &&
        close(chart.parameterCoordinates[rows.at(-1)![0] * 2 + 1], chart.domain.v.max)) {
      cells = rows.length - 1;
      for (let j = 0; j < cells; j++) {
        const before = rowWeights[j]; const after = rowWeights[j + 1];
        if (!before || !after) continue;
        const delta = chart.parameterCoordinates[rows[j + 1][0] * 2 + 1] - chart.parameterCoordinates[rows[j][0] * 2 + 1];
        if (delta <= 0) continue;
        for (const [i, value] of before) weights[i] += value * delta / 2;
        for (const [i, value] of after) weights[i] += value * delta / 2;
        covered++;
      }
    }
  }
  const areaValue = weights.reduce((sum, weight) => sum + weight, 0);
  const area: SurfaceIntegralMeasure = covered ? { value: areaValue, coveredArea: areaValue,
    status: covered === cells ? "sampled" : "partial",
    reason: covered === cells ? `Sampled chart metric, row and strip trapezoid quadrature.${extendedEdges ? " Short row edges are extended using their nearest metric sample." : ""}` : `${covered} of ${cells} chart strips have valid metric samples; this is covered area only.` }
    : unavailable(chart ? "No complete, valid parameter strips; area unavailable." : "Compute chart diagnostics for a parameterized Surface first.");
  const aligned = !!chart && !!curvature && curvature.sampleCount === count && curvature.positions.length === chart.positions.length &&
    Array.from({ length: count }, (_, i) => i).every((i) => close(curvature.positions[i * 3], chart.positions[i * 3]) &&
      close(curvature.positions[i * 3 + 1], chart.positions[i * 3 + 1]) && close(curvature.positions[i * 3 + 2], chart.positions[i * 3 + 2]));
  const integral = (values: Float64Array | undefined, subset?: Uint8Array): SurfaceIntegralMeasure => {
    if (!covered) return unavailable("No valid chart area is available.");
    if (!aligned || !curvature || !values) return unavailable("Current curvature samples do not align with chart positions; compute curvature for this source.");
    let value = 0; let validArea = 0; let requestedArea = 0;
    for (let i = 0; i < count; i++) {
      if (subset && !subset[i]) continue;
      requestedArea += weights[i];
      if (!curvature.validityMask[i] || curvature.uncertaintyMask[i] || !Number.isFinite(values[i])) continue;
      validArea += weights[i]; value += weights[i] * values[i];
    }
    if (!validArea) return unavailable("No area has valid, certain curvature samples.");
    const complete = covered === cells && close(validArea, requestedArea);
    return { value, coveredArea: validArea, status: complete ? "sampled" : "partial",
      reason: complete ? "Sampled curvature integrated against sampled chart area weights." : `Curvature covers ${validArea.toPrecision(4)} of ${requestedArea.toPrecision(4)} chart area; this is a partial integral.` };
  };
  const gaussian = integral(curvature?.gaussianCurvature);
  const mean = integral(curvature?.meanCurvature);
  const selection = args.selection && args.selection.length === count && chart && args.selection.some((flag) => flag !== 0)
    ? args.selection : null;
  const selectedArea = selection ? weights.reduce((sum, weight, i) => sum + (selection[i] ? weight : 0), 0) : 0;
  const selected = selection ? {
    sampleCount: selection.reduce((sum, flag) => sum + Number(!!flag), 0),
    area: areaValue ? { value: selectedArea,
      coveredArea: selectedArea, status: (covered === cells ? "sampled" : "partial") as "sampled" | "partial", reason: "Vertex-weighted selected area on the covered chart; boundary strips are fractional." } : unavailable("No valid chart area."),
    gaussian: integral(curvature?.gaussianCurvature, selection), mean: integral(curvature?.meanCurvature, selection),
  } : null;
  const domain = definition.domain;
  const family = definition.source.familyId;
  const fullU = domain.kind === "parameter" && chart && close(chart.domain.u.min, domain.u.min) && close(chart.domain.u.max, domain.u.max) && close(domain.u.max - domain.u.min, 2 * Math.PI);
  const fullV = domain.kind === "parameter" && chart && close(chart.domain.v.min, domain.v.min) && close(chart.domain.v.max, domain.v.max);
  const builtIn = definition.representation === "parametric" && ["x", "y", "z"].every((axis) =>
    definition.source.expressions?.[axis] === `preset:${family}:${axis}`);
  const chi = builtIn && family === "torus" && fullU && fullV && domain.kind === "parameter" && close(domain.v.max - domain.v.min, 2 * Math.PI) ? 0
    : builtIn && family === "sphere" && fullU && fullV && domain.kind === "parameter" && close(domain.v.min, 0) && close(domain.v.max, Math.PI) ? 2 : null;
  const gaussBonnet: SurfaceIntegralPayload["gaussBonnet"] = chi !== null && gaussian.status === "sampled" && area.status === "sampled"
    ? { status: "sampled", eulerCharacteristic: chi, expected: 2 * Math.PI * chi,
      residual: gaussian.value! - 2 * Math.PI * chi, reason: "Known full sphere/torus parameter domain; sampled ∫K dA compared with 2πχ." }
    : { status: "unavailable", eulerCharacteristic: null, expected: null, residual: null,
      reason: "Closed topology and full valid curvature coverage are not established; boundary geodesic curvature is not measured." };
  return { kind: "integrals", sampleCount: count, cellCount: cells, coveredCellCount: covered, areaWeights: weights,
    area, gaussian, mean, selected, gaussBonnet,
    qualification: "Sampled metric quadrature; selected regions use vertex weights. No analytic integral is claimed." };
}
