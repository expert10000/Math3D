import { PreviewSampling } from "./previewSampling";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Graph2DSamplingJobController,
  sampleGraph2DScene,
  resolveGraph2DConstructions,
  isGraph2DConstructionArtifactCurrent,
  graph2DSamplingPresentationContext,
  presentGraph2DSampling,
  type DocumentIdentity,
  type Graph2DSceneSamplingRequest,
  type Graph2DSampledSeries,
  type Graph2DConstructionArtifact,
} from "@math3d/core";
import { startGraph2DSamplingTask, type Graph2DSamplingWorker } from "./graph2dSamplingTask";
import { graph2DSceneSamplingKey } from "./graph2dSamplingKey";

export type Graph2DSamplingFrame = Readonly<{
  context: string;
  request: Graph2DSceneSamplingRequest;
  series: readonly Graph2DSampledSeries[];
}>;

/** Only successful interactive jobs can release a worker for reuse. */
export function useGraph2DSampling(request: Graph2DSceneSamplingRequest, previewBase?: DocumentIdentity) {
  const idle = useRef<Graph2DSamplingWorker | null>(null);
  const expiry = useRef<ReturnType<typeof setTimeout> | null>(null);
  function closeIdle() {
    if (expiry.current !== null) clearTimeout(expiry.current);
    expiry.current = null;
    idle.current?.terminate();
    idle.current = null;
  }
  useEffect(() => closeIdle, []);
  function recycle(worker: Graph2DSamplingWorker) {
    closeIdle();
    idle.current = worker;
    expiry.current = setTimeout(closeIdle, 5000);
  }
  const stats = useRef(new PreviewSampling()).current;
  const controller = useRef(new Graph2DSamplingJobController());
  const key = useMemo(() => graph2DSceneSamplingKey(request), [request]);
  // Point-table rows are part of the continuity hash. Hash them only when the
  // sampling request changes, not for every Inspector or Gallery state update.
  const context = useMemo(
    () => graph2DSamplingPresentationContext(request, previewBase),
    [request, previewBase],
  );
  const latest = useRef(key);
  latest.current = key;
  const previous = useRef<Graph2DSamplingFrame | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    context: string;
    series: readonly Graph2DSampledSeries[];
    constructions?: Graph2DConstructionArtifact;
    error?: string;
  } | null>(null);
  useEffect(() => {
    if (previous.current?.context !== context) previous.current = null;
    const handle = controller.current.begin("scene", key);
    const received = performance.now(),
      finish = stats.begin();
    let started = received,
      scheduled = 0,
      paint = 0,
      hit = false;
    let dispose: (() => void) | null = null,
      timer: ReturnType<typeof setTimeout> | null = null;
    const publish = (
      series: readonly Graph2DSampledSeries[],
      error?: string,
      constructions?: Graph2DConstructionArtifact,
    ) => {
      finish();
      if (controller.current.settle(handle, key) === "accepted" && latest.current === key) {
        stats.computeMs = performance.now() - started;
        if (!error && request.interaction && !hit) stats.keep(key, { series, constructions });
        if (typeof requestAnimationFrame === "function")
          paint = requestAnimationFrame(() => {
            if (latest.current === key) stats.frame(performance.now() - received);
          });
        const next = { key, context, series, constructions, error };
        if (!error)
          previous.current = {
            context,
            request,
            series: presentGraph2DSampling(context, key, next, previous.current).series,
          };
        setResult(next);
      }
    };
    const start = () => {
      started = performance.now();
      stats.queueMs = started - received;
      if (!request.interaction) closeIdle();
      if (request.interaction && attempt === 0) {
        const cached = stats.get(key);
        if (cached) {
          hit = true;
          publish(cached.series, undefined, cached.constructions);
          return;
        }
      }
      if (typeof Worker !== "undefined") {
        try {
          const worker =
            idle.current ??
            new Worker(new URL("./graph2dSamplingWorker.ts", import.meta.url), { type: "module" });
          idle.current = null;
          closeIdle();
          dispose = startGraph2DSamplingTask(
            worker as unknown as Graph2DSamplingWorker,
            handle.jobId,
            request,
            publish,
            5000,
            (workerMessage) => {
              // A failed worker script or runtime can leave a usable previous curve on screen.
              // Try the same bounded sampler once on the host before reporting failure.
              timer = setTimeout(() => {
                try {
                  publish(
                    sampleGraph2DScene(request),
                    undefined,
                    resolveGraph2DConstructions(request.document),
                  );
                } catch (error) {
                  publish(
                    [],
                    `Graph sampling failed after worker error (${workerMessage}): ${(error as Error).message}`,
                  );
                }
              }, 0);
            },
            request.interaction ? recycle : undefined,
          );
        } catch (error) {
          timer = setTimeout(() => {
            try {
              publish(sampleGraph2DScene(request), undefined, resolveGraph2DConstructions(request.document));
            } catch (fallbackError) {
              publish(
                [],
                `Graph sampling failed: ${(fallbackError as Error).message || (error as Error).message}`,
              );
            }
          }, 0);
        }
      } else {
        timer = setTimeout(() => {
          try {
            publish(sampleGraph2DScene(request), undefined, resolveGraph2DConstructions(request.document));
          } catch (error) {
            publish([], (error as Error).message);
          }
        }, 0);
      }
    };
    if (request.interaction && typeof requestAnimationFrame === "function")
      scheduled = requestAnimationFrame(start);
    else start();
    return () => {
      if (scheduled) cancelAnimationFrame(scheduled);
      if (paint) cancelAnimationFrame(paint);
      finish(true);
      dispose?.();
      if (timer) clearTimeout(timer);
      controller.current.cancel(handle.jobId);
      controller.current.settle(handle, key);
    };
    // Selection/metadata-only changes share the sampling key and do not restart work.
  }, [key, context, attempt]);
  const presentation = useMemo(
    () => presentGraph2DSampling(context, key, result, previous.current),
    [context, key, result],
  );
  // Saved constructions depend on the source generation, so they can be
  // reprojected while a new viewport's curve samples are pending.
  const constructions = useMemo(
    () =>
      result?.constructions && isGraph2DConstructionArtifactCurrent(result.constructions, request.document)
        ? result.constructions
        : null,
    [result?.constructions, request.document],
  );
  return {
    previewStats: () => stats.summary(),
    key,
    ...presentation,
    frame: previous.current?.context === context ? previous.current : null,
    retry: () => {
      setResult(null);
      setAttempt((value) => value + 1);
    },
    constructions,
  };
}
