import type { TemporalLyapunovCell, VectorField3DDocument } from "@math3d/core";

/** Screen candidates using a same-row/column stencil and a user-set contrast floor. */
export function ftleRidgeCandidates(cells: readonly TemporalLyapunovCell[], minimumContrast: number) {
  const width = Math.sqrt(cells.length);
  if (!Number.isInteger(width) || width < 3 || !(minimumContrast >= 0)) return [];
  return cells.map((middle, i) => {
    const horizontal = i % width > 0 && i % width + 1 < width ? [i - 1, i + 1] : [];
    const vertical = i >= width && i + width < cells.length ? [i - width, i + width] : [];
    const contrastAt = (indices: number[]) => indices.length ? Math.min(...indices.map(j =>
      middle.estimate - cells[j]!.estimate - middle.uncertainty - cells[j]!.uncertainty)) : -Infinity;
    return { cell: middle, contrast: Math.max(contrastAt(horizontal), contrastAt(vertical)) };
  }).filter(candidate => candidate.contrast > minimumContrast);
}

export type FieldPointOverlay = Readonly<{ position: TemporalLyapunovCell["seed"]; color: string }>;
export function ftleOverlay(cells: readonly TemporalLyapunovCell[], ridge: readonly TemporalLyapunovCell[]):
  FieldPointOverlay[] {
  const values = cells.map(cell => cell.estimate), min = Math.min(...values), max = Math.max(...values);
  return cells.map(cell => {
    const t = max > min ? (cell.estimate - min) / (max - min) : .5;
    return { position: cell.seed, color: ridge.includes(cell) ? "#fcf5af" :
      `hsl(${210 - 185 * t}, 78%, 57%)` };
  });
}

export function FieldFtleMap({ cells, minimumContrast, document, unit, onPick, onShow3d }: {
  cells: readonly TemporalLyapunovCell[]; minimumContrast: number; document: VectorField3DDocument;
  unit: string; onPick?: (point: TemporalLyapunovCell["seed"]) => void;
  onShow3d?: (points: readonly FieldPointOverlay[]) => void;
}) {
  if (!cells.length) return null;
  const width = Math.sqrt(cells.length);
  const ridge = ftleRidgeCandidates(cells, minimumContrast);
  const points = ftleOverlay(cells, ridge.map(r => r.cell));
  return <section aria-label="Finite-time Lyapunov map">
    <p>{width} × {width} physical samples ({unit}). Yellow cells are sampled ridge candidates whose
      contrast exceeds the selected floor plus the two-scale numerical indicators.
      Material coherence requires separate transport evidence.</p>
    <div role="group" aria-label="FTLE samples" className="fex-scientific-map"
      style={{ gridTemplateColumns: `repeat(${width}, minmax(0, 1fr))` }}>
      {cells.map((cell, index) => <button key={index} type="button" disabled={!onPick}
        style={{ borderColor: points[index]!.color, color: "inherit" }}
        title={cell.seed.map((n, axis) => `${n} ${document.source.axes[axis]!.unit}`).join(", ")}
        onClick={() => onPick?.(cell.seed)}>
        {cell.estimate.toPrecision(4)} <small>± indicator {cell.uncertainty.toPrecision(2)}</small>
      </button>)}
    </div>
    <p>{ridge.length} sampled ridge candidates. A 2 × 2 field has no interior stencil.</p>
    {onShow3d && <><button type="button" onClick={() => onShow3d(points)}>Show FTLE samples in 3D</button>
      <button type="button" onClick={() => onShow3d([])}>Hide FTLE samples</button></>}
  </section>;
}
