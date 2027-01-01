/** A channel belongs to one immutable scientific revision. Adapters resolve local IDs. */
export type ScientificPick =
  | { kind: "face"; index: number }
  | { kind: "sample"; index: number }
  | { kind: "station"; parameter: number }
  | { kind: "physical"; xyz: readonly [number, number, number]; unit: string }
  | { kind: "complex"; sigma: string; t: string };
export type SelectionEvent = Readonly<{ revision: string; sequence: number; pick: ScientificPick }>;
export function selectionChannel(revision: string, accepts: (pick: ScientificPick) => boolean) {
  let sequence = 0, notifying = false;
  const listeners = new Set<(event: SelectionEvent) => void>();
  return {
    revision,
    subscribe(listener: (event: SelectionEvent) => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    revisionNumber: () => sequence,
    publish(key: string, expectedSequence: number, pick: ScientificPick) {
      if (key !== revision || expectedSequence !== sequence || notifying || !accepts(pick)) return false;
      notifying = true;
      const event = { revision, sequence: ++sequence, pick };
      try { for (const listener of [...listeners]) if (listeners.has(listener)) listener(event); }
      finally { notifying = false; }
      return true;
    },
  };
}
