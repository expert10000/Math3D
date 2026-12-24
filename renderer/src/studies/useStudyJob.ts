import { useEffect, useState } from "react";

/** Callers memoize the request including the immutable source buffers. A superseded
 * job cannot publish its previous payload during the next render or after unmount. */
export function useStudyJob<T>(Factory: new () => Worker, request: object | null) {
  const [reply, setReply] = useState<{ request: object; result?: T; error?: string }>();
  const [cancelled, setCancelled] = useState<object | null>(null);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!request || cancelled === request) return;
    let worker: Worker | undefined, active = true;
    function finish(message: { result?: T; error?: string }) {
      if (active) setReply({ request: request!, ...message });
      active = false;
      worker?.terminate();
    }
    const timer = window.setTimeout(() => {
      try {
        worker = new Factory();
        worker.onmessage = e => finish(e.data);
        worker.onerror = e => finish({ error: e.message || "Study worker unavailable." });
        worker.onmessageerror = () => finish({ error: "Could not read the study result." });
        worker.postMessage(request);
      } catch (e) { finish({ error: (e as Error).message }); }
    }, 125);
    return () => { active = false; window.clearTimeout(timer); worker?.terminate(); };
  }, [Factory, request, cancelled, attempt]);
  const current = reply?.request === request ? reply : undefined;
  return {
    result: current?.result, error: current?.error,
    pending: !!request && !current && request !== cancelled, cancelled: !!request && cancelled === request,
    cancel: () => setCancelled(request), retry: () => { setReply(undefined); setCancelled(null); retry(n => n + 1); },
  };
}
