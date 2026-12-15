import { nativeNumericPreviewEnabled } from "../math/nativeNumericPreviewFlag";
import { useEffect, useRef, useState } from "react";
import {
  graph2DAxisCoordinate, graph2DAxisValue, graph2DVisibleCurveDomains, resolveGraph2DViewport,
  type Graph2DCurveExtension, type Graph2DCurveExtensionRequest, type Graph2DCurveRange,
  type Graph2DScreenSize, type Graph2DViewport,
} from "@math3d/core";
import type { Graph2DSamplingFrame } from "./useGraph2DSampling";

type CurveCoverage = { domain: Graph2DCurveRange; min: number; max: number };
export type Graph2DViewportPreview = Readonly<{ viewport: Graph2DViewport; gesture: "pan" | "wheel" }>;
type PreviewView = Graph2DViewportPreview & { size: Graph2DScreenSize };
const MAX_EXTENSION_BATCHES = 24;
const EMPTY_EXTENSIONS: readonly Graph2DCurveExtension[] = [];

function extensionRanges(coverage: Iterable<CurveCoverage>, viewport: Graph2DViewport): Graph2DCurveRange[] {
  const scale = viewport.xScale;
  const axis = (value: number) => graph2DAxisCoordinate(value, scale);
  const left = axis(viewport.xMin), right = axis(viewport.xMax);
  const span = right - left;
  const low = graph2DAxisValue(scale === "log10" ? Math.max(-100, left - span) : left - span, scale);
  const high = graph2DAxisValue(scale === "log10" ? Math.min(100, right + span) : right + span, scale);
  const ranges: Graph2DCurveRange[] = [];
  for (const { domain, min, max } of coverage) {
    const newMin = Math.max(low, domain.min), newMax = Math.min(high, domain.max);
    if (left - axis(min) < span / 4 && newMin < Math.min(min, domain.max)) {
      ranges.push({ objectId: domain.objectId, min: newMin, max: min });
    }
    if (axis(max) - right < span / 4 && newMax > Math.max(max, domain.min)) {
      ranges.push({ objectId: domain.objectId, min: max, max: newMax });
    }
  }
  return ranges;
}

/** Keep extensions with their sampled frame, including while its replacement is pending. */
export function useGraph2DCurveExtensions(frame: Graph2DSamplingFrame | null,
  preview: Graph2DViewportPreview | null, size: Graph2DScreenSize): readonly Graph2DCurveExtension[] {
  const updateView = useRef<((view: PreviewView | null) => void) | null>(null);
  const [snapshot, setSnapshot] = useState<{ frame: Graph2DSamplingFrame;
    extensions: readonly Graph2DCurveExtension[] } | null>(null);

  useEffect(() => {
    setSnapshot(null);
    if (!frame?.request.bufferCurves || typeof Worker === "undefined") return;
    const { document, viewport, width, height } = frame.request;
    const domains = graph2DVisibleCurveDomains(document);
    if (!domains.length) return;
    const base = resolveGraph2DViewport(viewport, { width, height });
    const axis = (value: number) => graph2DAxisCoordinate(value, base.xScale);
    const baseSpan = axis(base.xMax) - axis(base.xMin);
    const coverage = new Map<string, CurveCoverage>();
    for (const domain of domains) {
      const item = frame.series.find(entry => entry.objectId === domain.objectId);
      let min = base.xMin, max = base.xMax;
      for (const segment of item?.displaySegments ?? item?.artifact.segments ?? []) {
        min = Math.min(min, segment.points[0]?.x ?? min);
        max = Math.max(max, segment.points.at(-1)?.x ?? max);
      }
      coverage.set(domain.objectId, { domain, min, max });
    }

    let view: PreviewView | null = null;
    let worker: Worker | null = null;
    let pending: readonly Graph2DCurveRange[] | null = null;
    let timeout: ReturnType<typeof setTimeout> | null = null;
    let batches = 0;
    let stopped = false;
    const stop = () => {
      stopped = true;
      if (timeout !== null) clearTimeout(timeout);
      timeout = null;
      if (worker) { worker.onmessage = null; worker.onerror = null; worker.terminate(); }
      worker = null;
    };
    const requestNext = () => {
      if (!view || stopped || pending || batches >= MAX_EXTENSION_BATCHES) return;
      const current = resolveGraph2DViewport(view.viewport, view.size);
      if (view.gesture === "wheel" && axis(current.xMax) - axis(current.xMin) <= baseSpan) return;
      const ranges = extensionRanges(coverage.values(), current);
      if (!ranges.length) return;
      pending = ranges;
      batches += 1;
      try {
        worker ??= new Worker(new URL("./graph2dCurveExtensionWorker.ts", import.meta.url), { type: "module" });
        worker.onerror = stop;
        worker.onmessage = ({ data }: MessageEvent<readonly Graph2DCurveExtension[] | null>) => {
          if (stopped || !pending) return;
          if (data === null) { stop(); return; }
          if (timeout !== null) clearTimeout(timeout);
          timeout = null;
          for (const range of pending) {
            const item = coverage.get(range.objectId)!;
            item.min = Math.min(item.min, range.min);
            item.max = Math.max(item.max, range.max);
          }
          pending = null;
          if (data.length) setSnapshot(previous => ({ frame,
            extensions: [...(previous?.frame === frame ? previous.extensions : []), ...data] }));
          requestNext();
        };
        const request: Graph2DCurveExtensionRequest = { document, viewport: view.viewport, ...view.size, ranges, nativeNumericPreview: nativeNumericPreviewEnabled };
        worker.postMessage(request);
        timeout = setTimeout(stop, 2000);
      } catch { stop(); }
    };
    updateView.current = next => { view = next; requestNext(); };
    return () => { updateView.current = null; stop(); };
  }, [frame]);

  useEffect(() => {
    updateView.current?.(preview ? { ...preview, size } : null);
  }, [frame, preview, size]);
  return snapshot?.frame === frame ? snapshot.extensions : EMPTY_EXTENSIONS;
}
