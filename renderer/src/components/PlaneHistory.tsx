import type { PlaneRecipe } from "./PlaneInspector";
import type { ObliqueSection } from "@math3d/core";
export type PlaneVisit = { recipe: PlaneRecipe; active: number };
export function PlaneHistory({
  visits,
  pin,
  restore,
  remove,
  cut,
}: {
  visits: PlaneVisit[];
  pin: () => void;
  restore: (v: PlaneVisit) => void;
  remove: (i: number) => void;
  cut: ObliqueSection;
}) {
  return (
    <div>
      <button
        type="button"
        disabled={!cut.contours.length || cut.status === "ambiguous"}
        onClick={pin}
      >
        Pin plane
      </button>
      <span> {visits.length}/8 saved views</span>
      {visits.map((v, i) => (
        <div key={i}>
          <button type="button" onClick={() => restore(v)}>
            Recall {i + 1} · ({v.recipe.normal.join(", ")}) · d ={" "}
            {v.recipe.distance} · Path {v.active + 1}
          </button>{" "}
          <button
            type="button"
            aria-label={"Remove plane " + (i + 1)}
            onClick={() => remove(i)}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
