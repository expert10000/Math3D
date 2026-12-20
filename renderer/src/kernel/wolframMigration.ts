import { createLanguageSession, prepareNativeCurve, type NativeGraphPlot } from "@math3d/core";
import { migrateScene } from "../geometry/scripting/sceneMigration";
import { GEOMETRY_OBJECT_REGISTRY } from "../geometry/proceduralObjects";
import type { SceneOwner } from "../geometry/scripting/languageScene";
import { stageProgram } from "./commandProgram";
import { examples } from "./mathJourney";
import { runJourneyPlan } from "./journeyMigration";

export function migrationFixture(kind: "scenebounds" | "journeyroots") {
  const grid = Array.from({ length: 9 }, (_, i) => (i - 4) / 2);
  const series: Record<string, number[]> = {};
  if (kind === "scenebounds") {
    const boxes = grid.map((x) => {
      const owner: SceneOwner = {
        objects: [],
        datasets: [],
        locked: new Set(),
        selectedObjectId: null,
        apply: (r) => {
          owner.objects = r.objects;
          owner.selectedObjectId = r.selectedObjectId;
        },
      };
      const plan = migrateScene(
        [
          "clear",
          "add box as a x=" + x + " y=1 z=-2 height=2 depth=3",
          "set a width=" + (1 + x * x),
          "hide a",
          "show a",
          "select a",
        ].join("\n"),
        owner,
      );
      if (!plan.strict) throw Error("Scene projection differs from Scene Script");
      const session = createLanguageSession();
      stageProgram(session, plan.draft, owner, "migration").commit(session, owner);
      const box = owner.objects[0];
      if (owner.selectedObjectId !== box.id || !box.visible) throw Error("Incorrect box reference");
      const mesh = GEOMETRY_OBJECT_REGISTRY.box.build(box.params);
      try {
        const { x, y, z } = box.transform.position;
        mesh.translate(x, y, z);
        mesh.computeBoundingBox();
        return mesh.boundingBox!;
      } finally {
        mesh.dispose();
      }
    });
    series.minimum = boxes.flatMap((b) => b.min.toArray());
    series.maximum = boxes.flatMap((b) => b.max.toArray());
  } else {
    const { records } = runJourneyPlan(examples.algebra);
    const result = (id: string) => records.find((r) => r.id === id)!.value;
    const layer = (result("curve") as NativeGraphPlot).layers[0];
    if (layer.kind !== "Plot" || result("proof") !== "proven")
      throw Error("Expected a checked derivative plot");
    const curve = prepareNativeCurve(layer);
    series.values = grid.map((x) => curve.probe(x).point![1]);
    series.slopes = grid.map((x) => curve.probe(x).tangent![1]);
    series.roots = (result("roots") as string[]).map(Number);
    series.coefficients = (result("result") as string[]).map(Number);
  }
  return { version: 1, fixture: "migration/" + kind, basis: ["x"], digits: 15, grid, series };
}
