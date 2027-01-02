import { useEffect, useMemo, useState } from "react";
import type { Graph2DScientificVolume } from "@math3d/core";
import { packRayVolume } from "./fieldVolumeModel";
import type { VolumePackingResult } from "./fieldVolumePackingWorker";

const workerThreshold = 4096;

/** Source samples remain immutable and separate from the disposable upload buffer. */
export function useFieldVolumePacking(volume: Graph2DScientificVolume, enabled: boolean) {
  const [cancelled, setCancelled] = useState<Graph2DScientificVolume>();
  const [completed, setCompleted] = useState<{ volume: Graph2DScientificVolume; result: VolumePackingResult }>();
  const large = volume.values.length >= workerThreshold;
  const immediate = useMemo<VolumePackingResult | undefined>(() => {
    if (!enabled || large) return undefined;
    try { return { ok: true, packed: packRayVolume(volume) }; }
    catch (error) { return { ok: false, message: (error as Error).message }; }
  }, [enabled, large, volume]);
  useEffect(() => {
    if (!enabled || !large || cancelled === volume || completed?.volume === volume) return;
    let active = true;
    let worker: Worker | undefined;
    const finish = (result: VolumePackingResult) => {
      worker?.terminate();
      if (active) setCompleted({ volume, result });
    };
    try {
      worker = new Worker(new URL("./fieldVolumePackingWorker.ts", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }: MessageEvent<VolumePackingResult>) => finish(data);
      worker.onerror = event => finish({ ok: false, message: event.message || "Volume packing worker failed." });
      const values = Float64Array.from(volume.values);
      worker.postMessage({ sampleShape: volume.sampleShape, values }, [values.buffer]);
    } catch (error) { finish({ ok: false, message: (error as Error).message }); }
    return () => { active = false; worker?.terminate(); };
  }, [cancelled, completed, enabled, large, volume]);
  const result = enabled
    ? (large ? (completed?.volume === volume ? completed.result : undefined) : immediate) : undefined;
  const stopped = cancelled === volume;
  return {
    packed: result?.ok ? result.packed : undefined,
    pending: enabled && large && !result && !stopped,
    reason: stopped ? "Ray texture preparation was cancelled." : result?.ok === false ? result.message : "",
    cancel: () => setCancelled(volume),
    retry: () => { setCancelled(undefined); setCompleted(undefined); },
  };
}
