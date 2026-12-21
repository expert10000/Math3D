import { useEffect, useRef } from "react";

// One pending frame per mounted controller. Cancellation also invalidates
// computations which already started and settle after a newer generation.
export function previewQueue(schedule: (cb: () => void) => number, cancel: (id: number) => void) {
  let generation = 0,
    frame: number | undefined;
  function clear() {
    generation++;
    if (frame !== undefined) cancel(frame);
    frame = undefined;
  }
  function submit<T>(
    compute: () => T | Promise<T>,
    publish: (result: T) => void,
    failed: (error: unknown) => void,
  ) {
    clear();
    const ticket = generation;
    frame = schedule(async () => {
      if (ticket !== generation) return;
      frame = undefined;
      try {
        const result = await compute();
        if (ticket === generation) publish(result);
      } catch (e) {
        if (ticket === generation) failed(e);
      }
    });
  }
  return { submit, clear };
}
export function useLatestPreview() {
  const ref = useRef<ReturnType<typeof previewQueue> | null>(null);
  if (!ref.current)
    ref.current = previewQueue(
      (cb) => requestAnimationFrame(cb),
      (id) => cancelAnimationFrame(id),
    );
  const queue = ref.current;
  useEffect(() => queue.clear, [queue]);
  return queue;
}
