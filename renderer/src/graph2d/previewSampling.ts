import type { Graph2DConstructionArtifact, Graph2DSampledSeries } from "@math3d/core";
type Entry = { series: readonly Graph2DSampledSeries[]; constructions?: Graph2DConstructionArtifact };
export class PreviewSampling {
  private entries = new Map<string, Entry>();
  private paints: number[] = [];
  private recorded = 0;
  hits = 0;
  cancelled = 0;
  outstanding = 0;
  samples = 0;
  peakSamples = 0;
  queueMs = 0;
  computeMs = 0;
  begin() {
    this.outstanding++;
    let active = true;
    return (cancel = false) => {
      if (!active) return;
      active = false;
      this.outstanding--;
      if (cancel) this.cancelled++;
    };
  }
  get(key: string) {
    const cached = this.entries.get(key);
    if (cached) {
      this.hits++;
      this.entries.delete(key);
      this.entries.set(key, cached);
    }
    return cached;
  }
  keep(key: string, entry: Entry) {
    const count = entry.series.reduce((s, v) => s + v.artifact.samplesEvaluated, 0);
    this.samples += count;
    if (!count || count > 12000 || !entry.series.every((v) => v.artifact.converged && !v.continuation))
      return;
    this.entries.set(key, entry);
    while (this.entries.size > 3) this.entries.delete(this.entries.keys().next().value!);
    this.peakSamples = Math.max(
      this.peakSamples,
      [...this.entries.values()].reduce(
        (s, e) => s + e.series.reduce((a, v) => a + v.artifact.samplesEvaluated, 0),
        0,
      ),
    );
  }
  frame(ms: number) {
    this.paints.push(ms);
    if (this.paints.length > 100) this.paints.shift();
    this.recorded++;
  }
  summary() {
    const t = [...this.paints].sort((a, b) => a - b);
    return {
      count: this.recorded,
      p50: t[Math.ceil(t.length * 0.5) - 1] ?? null,
      p95: t[Math.ceil(t.length * 0.95) - 1] ?? null,
      cacheEntries: this.entries.size,
      hits: this.hits,
      cancellations: this.cancelled,
      outstanding: this.outstanding,
      samples: this.samples,
      peakCachedSamples: this.peakSamples,
      queueMs: this.queueMs,
      computeMs: this.computeMs,
    };
  }
}
