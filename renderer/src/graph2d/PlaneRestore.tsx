import { useState } from "react";
import type { PlaneVisit } from "../components/PlaneHistory";
import { restorePlanes } from "./planeArchive";
export function PlaneRestore({
  source,
  restore,
}: {
  source?: string;
  restore: (v: PlaneVisit, history: PlaneVisit[]) => void;
}) {
  const [message, set] = useState("");
  const [busy, lock] = useState(false);
  async function read(file: File) {
    lock(true);
    try {
      if (file.size > 2000000) throw Error("Oversized plane study");
      const { current, visits } = restorePlanes(await file.text());
      if (source && current.recipe.source !== source)
        throw Error("Choose a study of the current solid");
      restore(current, visits);
      set("Replayed the saved Surface and Curves locally.");
    } catch (e) {
      set((e as Error).message);
    } finally {
      lock(false);
    }
  }
  return (
    <div>
      <label>
        Reopen plane project{" "}
        <input
          type="file"
          disabled={busy}
          accept=".json,application/json"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void read(f);
          }}
        />
      </label>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
