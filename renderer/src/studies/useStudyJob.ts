import { useEffect, useRef, useState } from "react";

/** Callers memoize the request including the immutable source buffers. A superseded
 * job cannot publish its previous payload during the next render or after unmount. */
export function useStudyJob<T>(Factory: new () => Worker, request: object | null) {
  type Update = { request: object; attempt: number; elapsedMs: number } & ({ progress: string } | { result?: T; error?: string });
  const [reply, setReply] = useState<Update>();
  const [cancelled, setCancelled] = useState<object | null>(null);
  const [attempt, retry] = useState(0);
  const cancelCurrent = useRef<() => void>(() => {});
  useEffect(() => {
    if (!request || cancelled === request) return;
    let worker: Worker | undefined, active = true, started = 0;
    function stop() {
      active = false;
      window.clearTimeout(timer);
      worker?.terminate();
      worker = undefined;
    }
    function update(message: { result?: T; error?: string } | { progress: string }) {
      if (!active) return;
      setReply({ ...message, request: request!, attempt, elapsedMs: performance.now() - started });
      if (!("progress" in message)) stop();
    }
    const timer = window.setTimeout(() => {
      started = performance.now();
      try {
        worker = new Factory();
        worker.onmessage = e => update(e.data);
        worker.onerror = e => update({ error: e.message || "Study worker unavailable." });
        worker.onmessageerror = () => update({ error: "Could not read the study result." });
        worker.postMessage(request);
      } catch (e) { update({ error: (e as Error).message }); }
    }, 125);
    cancelCurrent.current = stop;
    return stop;
  }, [Factory, request, cancelled, attempt]);
  const current = reply?.request === request && reply.attempt === attempt && request !== cancelled ? reply : undefined;
  const finished = current && !("progress" in current) ? current : undefined;
  return {
    result: finished?.result, error: finished?.error, elapsedMs: finished?.elapsedMs ?? 0,
    progress: current && "progress" in current ? current.progress : undefined,
    pending: !!request && !finished && request !== cancelled, cancelled: !!request && cancelled === request,
    cancel: () => { cancelCurrent.current(); setCancelled(request); },
    retry: () => { cancelCurrent.current(); setCancelled(null); retry(n => n + 1); },
  };
}
