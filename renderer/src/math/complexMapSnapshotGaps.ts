export const SNAPSHOT_BREAK_REASONS = ['pole', 'branch-cut', 'branch-collision', 'sheet-match', 'unresolved'] as const;
export type SnapshotPreviewBreak = typeof SNAPSHOT_BREAK_REASONS[number];
export type SnapshotPreviewInterval = { start: number; end: number; reasons: SnapshotPreviewBreak[] };
export type SnapshotPreviewGap = { imaginary: number; intervals: SnapshotPreviewInterval[] };

/** Merge neighboring intervals only when both carry the same evidence. */
export function appendSnapshotGap(intervals: SnapshotPreviewInterval[], left: number, right: number, reasons: SnapshotPreviewBreak[]) {
  const start = Math.min(left, right), end = Math.max(left, right);
  const previous = intervals.at(-1);
  if (previous && (previous.end === start || previous.start === end)
    && previous.reasons.length === reasons.length && previous.reasons.every(reason => reasons.includes(reason))) {
    previous.start = Math.min(previous.start, start);
    previous.end = Math.max(previous.end, end);
  } else {
    intervals.push({ start, end, reasons });
  }
}

export function snapshotSliceAt(imaginary: number, domain: Pick<import('./complexMapSweep').ComplexMapSweepSpec, 'vMin' | 'vMax'>, gaps?: readonly SnapshotPreviewGap[]) {
  if (imaginary < Math.min(domain.vMin, domain.vMax) || imaginary > Math.max(domain.vMin, domain.vMax)) return { state: 'unsampled' } as const;
  if (!gaps) return { state: 'pending' } as const;
  const gap = gaps.find(entry => entry.imaginary === imaginary);
  return gap?.intervals.length ? { state: 'gaps', intervals: gap.intervals } as const : { state: 'no-gap' } as const;
}

export function snapshotRangesOverlap(a: SnapshotPreviewInterval, b: SnapshotPreviewInterval) {
  return a.start <= b.end && b.start <= a.end;
}

/** Fit a shared axis around reported ranges with a visible margin, including point intervals. */
export function snapshotGapAxis(ranges: readonly Pick<SnapshotPreviewInterval,'start'|'end'>[]) {
  const lower = Math.min(...ranges.map(range => range.start));
  const upper = Math.max(...ranges.map(range => range.end));
  const scale = Math.max(Math.abs(lower), Math.abs(upper)) || 1;
  const span = upper / scale - lower / scale;
  const padding = Math.max(span * .12, 16 * Number.EPSILON);
  const start = lower / scale - padding, end = upper / scale + padding;
  const finite = (value: number) => Math.max(-Number.MAX_VALUE, Math.min(Number.MAX_VALUE, value));
  return {
    start: finite(start * scale), end: finite(end * scale),
    percent: (value: number) => 100 * Math.max(0, Math.min(1, (value / scale - start) / (end - start))),
  };
}
