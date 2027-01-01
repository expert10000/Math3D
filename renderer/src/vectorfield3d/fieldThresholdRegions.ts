type Cell = { error: number | null; exceeds: boolean } | null;

/** Face adjacency on one sampled slice. Nulls, undefined errors and equality split components. */
export function thresholdRegions(cells: readonly Cell[], shape: readonly [number, number]) {
  const [nx, ny] = shape;
  if (!Number.isSafeInteger(nx) || !Number.isSafeInteger(ny) || nx < 1 || ny < 1 || nx * ny !== cells.length)
    throw new RangeError("Threshold mask and slice dimensions differ.");
  const labels = new Uint32Array(cells.length), sizes: number[] = [], peaks: number[] = [];
  let valid = 0, selected = 0;
  for (const [i, cell] of cells.entries()) {
    if (!cell) continue;
    selected++;
    if (cell.error === null) continue;
    valid++;
    if (!cell.exceeds || labels[i]) continue;
    const label = sizes.length + 1, pending = [i];
    let size = 0, peak = i;
    labels[i] = label;
    const visit = (n: number) => {
      if (!labels[n] && cells[n]?.exceeds && cells[n]?.error != null) {
        labels[n] = label; pending.push(n);
      }
    };
    while (pending.length) {
      const n = pending.pop()!; size++;
      if (cells[n]!.error! > cells[peak]!.error!) peak = n;
      if (n >= ny) visit(n - ny);
      if (n + ny < cells.length) visit(n + ny);
      if (n % ny) visit(n - 1);
      if (n % ny + 1 < ny) visit(n + 1);
    }
    sizes.push(size); peaks.push(peak);
  }
  return { labels, sizes, peaks, valid, selected };
}
