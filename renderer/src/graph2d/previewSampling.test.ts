import { it, expect } from "vitest";
import { Graph2DSamplingJobController, type Graph2DSampledSeries } from "@math3d/core";
import { PreviewSampling } from "./previewSampling";
it("GC23 accepts the final generation alone when 100 edits finish in reverse order", () => {
  const jobs = new Graph2DSamplingJobController(),
    stats = new PreviewSampling();
  const batch = Array.from({ length: 100 }, (_, i) => ({
    ticket: jobs.begin("scene", String(i)),
    finish: stats.begin(),
  }));
  const accepted = [];
  for (const { ticket, finish } of batch.reverse()) {
    const ok = jobs.settle(ticket, "99") === "accepted";
    finish(!ok);
    finish(true);
    if (ok) accepted.push(ticket.generationKey);
  }
  expect(accepted).toEqual(["99"]);
  expect(jobs.activeCount).toBe(0);
  expect(stats.summary()).toMatchObject({ outstanding: 0, cancellations: 99 });
});
it("GC23 bounds the viewport cache, records percentiles and excludes incomplete results", () => {
  const stats = new PreviewSampling();
  for (let i = 1; i <= 100; i++) {
    stats.keep(String(i), {
      series: [{ artifact: { samplesEvaluated: 400, converged: i !== 100 } } as Graph2DSampledSeries],
    });
    stats.frame(i);
  }
  expect(stats.get("100")).toBeUndefined();
  expect(stats.get("96")).toBeUndefined();
  expect(stats.get("99")).toBeDefined();
  expect(stats.summary()).toMatchObject({
    hits: 1,
    cacheEntries: 3,
    p50: 50,
    p95: 95,
    peakCachedSamples: 1200,
  });
});
