import { useState } from "react";
import {
  serializeCurveDocument,
  serializeMath3DProject,
  type ObliqueSection,
  type Graph2DAuthoringAction,
} from "@math3d/core";
import { planeCurve, planeGraphAction } from "./planePaths";
import { pointTableStore } from "./pointTableStore";
import { archivePlanes } from "./planeArchive";
import type { PlaneVisit } from "../components/PlaneHistory";
import type { PlaneRecipe } from "../components/PlaneInspector";
export function planeDownload(
  name: string,
  raw: string,
  type = "application/json",
) {
  const a = document.createElement("a"),
    url = URL.createObjectURL(new Blob([raw], { type }));
  a.download = name;
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function PlaneActions({
  recipe,
  visits,
  cut,
  active,
  commit,
}: {
  recipe?: PlaneRecipe;
  visits: PlaneVisit[];
  cut: ObliqueSection;
  active: number;
  commit?: (a: Graph2DAuthoringAction) => void;
}) {
  const [message, tell] = useState("");
  if (!cut.contours[active] || cut.status === "ambiguous") return null;
  function perform(action: () => void) {
    try {
      tell("");
      action();
    } catch (e) {
      tell((e as Error).message);
    }
  }
  return (
    <div>
      {commit && (
        <button
          type="button"
          onClick={() =>
            perform(() => {
              commit(planeGraphAction(cut, active, pointTableStore));
              tell("Projected path added to Graph as a snapshot.");
            })
          }
        >
          Plot selected path in Graph
        </button>
      )}
      <button
        type="button"
        onClick={() =>
          perform(() =>
            planeDownload(
              "plane-path.math3d-curve.json",
              serializeCurveDocument(
                planeCurve(
                  cut,
                  active,
                  recipe ? recipe.source + " @ " + recipe.side : "indexed mesh",
                ),
              ),
            ),
          )
        }
      >
        Export selected 3D Curve
      </button>
      {recipe && (
        <button
          type="button"
          onClick={() =>
            perform(() =>
              planeDownload(
                "plane-paths.math3d.json",
                serializeMath3DProject(
                  archivePlanes(
                    { recipe, active },
                    visits,
                    crypto.randomUUID(),
                  ),
                ),
              ),
            )
          }
        >
          Export Surface and Curves
        </button>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
