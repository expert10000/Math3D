import { comparisonSamplers, vectorField3DComparisonTransferKey, vectorField3DIsosurfaceSampler,
  type VectorField3DDocument, type VerifiedVectorFieldTransfer } from "@math3d/core";

type Point = readonly [number, number, number];
export function summarizeFieldRuns(values: readonly number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  let mean = 0, m2 = 0;
  values.forEach((v, i) => { const delta = v - mean; mean += delta / (i + 1); m2 += delta * (v - mean); });
  const quantile = (p: number) => {
    const index = p * (sorted.length - 1), low = Math.floor(index), weight = index - low;
    return sorted[low]! * (1 - weight) + sorted[Math.ceil(index)]! * weight;
  };
  const variance = values.length > 1 && Number.isFinite(m2) ? Math.max(0, m2 / (values.length - 1)) : null;
  return { mean, variance, standardDeviation: variance === null ? null : Math.sqrt(variance),
    min: sorted[0]!, max: sorted.at(-1)!, q25: quantile(.25), median: quantile(.5), q75: quantile(.75),
    values, count: sorted.length };
}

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
  const pairCounts = samplers.map(() => 0), covered = samplers.map(() => 0);
  let valid = 0;
  const rows = Array.from({ length: shape * shape }, (_, index) => {
    let slot = 0;
    const position = axes.map((item, i) => {
      if (i === axis) return coordinate;
      const step = slot++ ? index % shape : Math.floor(index / shape);
      return item.min + step / (shape - 1) * (item.max - item.min);
    }) as unknown as Point;
    const vectors = samplers.map(sample => {
      const v = sample(position);
      return v && v.every(Number.isFinite) && Number.isFinite(Math.hypot(...v)) ? v : null;
    });
    const values = vectors.map((v, i) => {
      if (!v) return null;
      covered[i]!++;
      const reference = vectors[0];
      if (reference) {
        const squared = v.reduce((sum, component, d) => sum + (component - reference[d]!) ** 2, 0);
        if (Number.isFinite(squared)) { sumSquared[i]! += squared; pairCounts[i]!++; }
      }
      return Math.hypot(...v);
    });
    const available = summarizeFieldRuns(values.filter((value): value is number => value !== null));
    const complete = available?.count === documents.length;
    if (complete) valid++;
    return { position, statistics: complete ? available : null, available, values };
  });
  return { format: "math3d.field-ensemble-slice", version: 2, shape: [shape, shape], axis, coordinate, unit,
    axes, sampled: rows.length, valid, rows, interpolation: policy.interpolation,
    spread: "sample standard deviation across run speeds",
    runs: documents.map((document, i) => {
      const transfer = transfers.get(document.identity.id);
      return { identity: document.identity, title: document.metadata.title,
        transfer: transfer ? vectorField3DComparisonTransferKey(transfer) : null,
        covered: covered[i]!, paired: pairCounts[i]!,
        rmsVectorDifferenceFromFirst: pairCounts[i] && Number.isFinite(sumSquared[i])
          ? Math.sqrt(sumSquared[i]! / pairCounts[i]!) : null };
    }) };
}
