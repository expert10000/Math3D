import { comparisonSamplers, vectorField3DComparisonTransferKey, vectorField3DIsosurfaceSampler,
  type VectorField3DDocument, type VerifiedVectorFieldTransfer } from "@math3d/core";

type Point = readonly [number, number, number];
export function calculateFieldEnsemble(documents: readonly VectorField3DDocument[],
  transfers: ReadonlyMap<string, VerifiedVectorFieldTransfer>, axis: 0 | 1 | 2, coordinate: number) {
  if (documents.length < 2 || documents.length > 8 || new Set(documents.map(d => d.identity.id)).size !== documents.length)
    throw new RangeError("Choose two to eight distinct run documents.");
  const first = documents[0]!, axes = first.source.axes, bundle = first.source.field.kind === "scientific-bundle";
  if (!Number.isFinite(coordinate) || coordinate < axes[axis].min || coordinate > axes[axis].max)
    throw new RangeError("Slice is outside the reference domain.");
  const shape = 16;
  const policy = { frame: "cartesian-identical", units: "identical", grid: [shape, shape, 2],
    interpolation: bundle ? "verified-volume-trilinear" : "analytic-direct",
    coverage: "complete-or-withhold" } as const;
  const a = transfers.get(first.identity.id);
  const pairs = documents.slice(1).map(document =>
    comparisonSamplers(first, document, policy, { a, b: transfers.get(document.identity.id) }));
  const samplers = [pairs[0]!.samplerA?.sample ?? vectorField3DIsosurfaceSampler(first),
    ...pairs.map((p, index) => p.samplerB?.sample ?? vectorField3DIsosurfaceSampler(documents[index + 1]!))];
  const unit = pairs[0]!.unit;
  const sumSquared = samplers.map(() => 0);
  let valid = 0;
  const rows = Array.from({ length: shape * shape }, (_, index) => {
    let slot = 0;
    const position = axes.map((item, i) => {
      if (i === axis) return coordinate;
      const step = slot++ ? index % shape : Math.floor(index / shape);
      return item.min + step / (shape - 1) * (item.max - item.min);
    }) as unknown as Point;
    const vectors = samplers.map(sample => sample(position));
    if (vectors.some(v => !v || !v.every(Number.isFinite))) return { position, statistics: null };
    const values = vectors.map(v => Math.hypot(...v!));
    let mean = 0, m2 = 0;
    values.forEach((speed, i) => {
      const delta = speed - mean; mean += delta / (i + 1); m2 += delta * (speed - mean);
      sumSquared[i]! += vectors[i]!.reduce((sum, component, d) => sum + (component - vectors[0]![d]!) ** 2, 0);
    });
    valid++;
    return { position, statistics: { mean, standardDeviation: Math.sqrt(Math.max(0, m2) / (values.length - 1)),
      min: Math.min(...values), max: Math.max(...values), values } };
  });
  return { format: "math3d.field-ensemble-slice", version: 1, shape: [shape, shape], axis, coordinate, unit,
    axes, sampled: rows.length, valid, rows, interpolation: policy.interpolation,
    spread: "sample standard deviation across run speeds",
    runs: documents.map((document, i) => {
      const transfer = transfers.get(document.identity.id);
      return { identity: document.identity, title: document.metadata.title,
        transfer: transfer ? vectorField3DComparisonTransferKey(transfer) : null,
        rmsVectorDifferenceFromFirst: valid ? Math.sqrt(sumSquared[i]! / valid) : null };
    }) };
}
