import { useState } from "react";
import { readLab } from "./graphLabStorage";
// A recipe can be pasted alongside the same Graph project in another browser.
// No raster, derived evidence or previously verified dataset is transferred.
export function ViewRecipe({
  storageKey,
  raw,
  apply,
}: {
  storageKey: string;
  raw: string;
  apply: (v: NonNullable<ReturnType<typeof readLab>>) => void;
}) {
  const [text, change] = useState(""),
    [status, set] = useState("");
  return (
    <details className="gux-recipe">
      <summary>View recipe</summary>
      <p>
        Copy these settings separately from the project. Open the same Graph
        before restoring the view.
      </p>
      <button
        type="button"
        onClick={() => {
          change(raw);
          set("");
        }}
      >
        Capture view
      </button>
      <textarea
        aria-label="View JSON"
        maxLength={8192}
        value={text}
        onChange={(e) => {
          change(e.target.value);
          set("");
        }}
      />
      <button
        type="button"
        disabled={!text}
        onClick={() => {
          try {
            const v = readLab(storageKey, text);
            if (!v) throw Error("Invalid settings or different Graph.");
            apply(v);
            set("View restored.");
          } catch (e) {
            set(String(e));
          }
        }}
      >
        Restore view
      </button>
      <span role="status">{status}</span>
    </details>
  );
}
