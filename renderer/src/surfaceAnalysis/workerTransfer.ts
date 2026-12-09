/** Transfer each owned backing store once, even when the payload contains shared views. */
export function surfaceWorkerTransferBuffers(value: unknown): ArrayBuffer[] {
  const seen = new Set<object>();
  const buffers = new Set<ArrayBuffer>();
  const visit = (entry: unknown): void => {
    if (!entry || typeof entry !== "object" || seen.has(entry)) return;
    seen.add(entry);
    if (ArrayBuffer.isView(entry)) {
      if (entry.buffer instanceof ArrayBuffer) buffers.add(entry.buffer);
      return;
    }
    if (entry instanceof ArrayBuffer) { buffers.add(entry); return; }
    for (const child of Object.values(entry)) visit(child);
  };
  visit(value);
  return [...buffers];
}
