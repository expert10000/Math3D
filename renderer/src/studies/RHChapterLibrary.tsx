import { useEffect, useState } from "react";
import { readRHProofExplorerReference, type RHProofExplorerReference } from "@math3d/core";

const key = "math3d.rh.chapter-library.v1";

function readLibrary(): RHProofExplorerReference[] {
  try {
    const entries: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (Array.isArray(entries)) return entries.slice(0, 64).flatMap(entry => {
      const pin = readRHProofExplorerReference(entry);
      return pin ? [pin] : [];
    });
  } catch { /* An imported Project still carries its own pinned reference. */ }
  return [];
}

export function RHChapterLibrary({ active, bind }: {
  active?: RHProofExplorerReference;
  bind: (pin: RHProofExplorerReference) => void;
}) {
  const [entries, setEntries] = useState(readLibrary);
  useEffect(() => {
    if (!active) return;
    const updated = [active, ...readLibrary().filter(pin => pin.checksum !== active.checksum)].slice(0, 64);
    setEntries(updated);
    try { localStorage.setItem(key, JSON.stringify(updated)); } catch {}
  }, [active]);
  if (!entries.length) return null;
  return <section aria-label="Imported research chapters"><h3>Imported chapters</h3>
    {entries.map(pin => <button key={pin.checksum} type="button" aria-pressed={active?.checksum === pin.checksum}
      title={pin.repository + " · " + pin.revision} onClick={() => bind(pin)}>
      {pin.volume} · {pin.chapterId} · {pin.declaration?.name ?? pin.revision.slice(0, 9)}
    </button>)}
  </section>;
}
