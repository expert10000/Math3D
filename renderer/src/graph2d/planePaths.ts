import {
  graph2DPointDomain,
  type Graph2DAuthoringAction,
  type Graph2DPointTableStore,
  type ObliqueSection,
} from "@math3d/core";
export function planeRows(cut: ObliqueSection, id: number) {
  const p = cut.contours[id];
  if (!p || cut.status === "ambiguous")
    throw Error("A regular path is required");
  const points = p.closed ? [...p.vertices, p.vertices[0]] : p.vertices;
  return points.map(([x, y], i) => ({ id: "row_" + (i + 1), x, y }));
}
export function planeGraphAction(
  cut: ObliqueSection,
  id: number,
  store: Graph2DPointTableStore,
): Graph2DAuthoringAction {
  const rows = planeRows(cut, id);
  return {
    type: "create-point-series",
    draft: {
      label: "Plane path " + (id + 1),
      table: store.publish(rows),
      mode: "line",
      domain: graph2DPointDomain(rows),
      style: {
        visible: true,
        color: "#148675",
        lineWidth: 2,
        lineStyle: "solid",
      },
    },
  };
}
