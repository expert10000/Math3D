import { createLanguageSession, prepareNativeCurve, runSolidCommand, solidMeasures } from "@math3d/core";
import { stageProgram } from "./commandProgram";
import type { SceneOwner } from "../geometry/scripting/languageScene";

// Run the actual candidate/commit path against an isolated procedural scene.
// Only bounded numeric fields cross the comparison boundary.
function fixture(source: string) {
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
  const session = createLanguageSession(),
    program = stageProgram(session, source, owner);
  program.commit(session, owner);
  const box = owner.objects[0];
  if (box?.id !== "box1" || owner.selectedObjectId !== box.id) throw Error("Expected selected box1");
  const { width, height, depth } = box.params;
  return { value: program.receipt.value, dimensions: [width, height, depth].map(Number) };
}

export function programFixture(kind: "boxmetrics" | "programplots") {
  const grid = Array.from({ length: 9 }, (_, i) => (i - 4) / 2);
  const series: Record<string, number[]> = {};
  const add =
    'M3DSceneAdd["box1",M3DBox[{0,0,0},"Height"->2,"Depth"->3]];M3DSceneSet["box1","Width"->w];M3DSelect["box1"];';
  if (kind === "boxmetrics") {
    const rows = grid.map((_, i) => {
      const { dimensions } = fixture("f=1+2*x^2;w=f /. x->(" + (i - 4) + "/2);" + add);
      const [box] = runSolidCommand("Cuboid[{0,0,0},{" + dimensions.join(",") + "}]").objects;
      const m = solidMeasures(box);
      if (!m) throw Error("Expected closed box");
      return { area: m.area, volume: m.volume, diagonal: Math.hypot(...dimensions) };
    });
    series.volume = rows.map((r) => r.volume);
    series.area = rows.map((r) => r.area);
    series.diagonal = rows.map((r) => r.diagonal);
  } else {
    const { value, dimensions } = fixture("f=x^4/4-x^2+5*x;d=D[f,x];w=d /. x->2;" + add + "Plot[d,{x,-2,2}]");
    if (
      !value ||
      typeof value !== "object" ||
      !("kind" in value) ||
      value.kind !== "Graphics" ||
      value.layers[0].kind !== "Plot"
    )
      throw Error("Expected derivative plot");
    const curve = prepareNativeCurve(value.layers[0]);
    const probes = grid.map((x) => curve.probe(x));
    series.ordinates = probes.map((p) => p.point![1]);
    series.slopes = probes.map((p) => p.tangent![1]);
    series.intercepts = grid.map((x, i) => series.ordinates[i] - x * series.slopes[i]);
    series.dimensions = dimensions;
  }
  return { version: 1, fixture: "program/" + kind, basis: ["x"], digits: 15, grid, series };
}
