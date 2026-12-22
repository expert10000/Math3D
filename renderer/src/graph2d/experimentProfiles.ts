import {
  type Graph2DAuthoringAction,
  type Graph2DDocument,
  type Graph2DPointSeriesDraft,
  type Graph2DPointTableStore,
} from "@math3d/core";
import { verifyStudy } from "./experimentProjection";
import type { Experiment } from "../kernel/experiment";

export function profilePair(
  doc: Graph2DDocument,
  run: Experiment,
  store: Pick<Graph2DPointTableStore, "publish">,
): Graph2DAuthoringAction {
  const data = verifyStudy(doc, run);
  if (data.kind === "cubic")
    throw Error("Use the implicit locus for this study.");
  function draft(
    label: string,
    values: number[],
    secondary: boolean,
  ): Graph2DPointSeriesDraft {
    const rows = values.map((y, i) => ({
      id: "row_" + (i + 1),
      x: (2 * Math.PI * i) / (values.length - 1),
      y,
    }));
    return {
      table: store.publish(rows),
      label,
      mode: "line",
      domain: { min: 0, max: 2 * Math.PI, includeMin: true, includeMax: true },
      style: {
        color: secondary ? "#e47628" : "#087c82",
        lineWidth: 2,
        lineStyle: secondary ? "dashed" : "solid",
        visible: true,
      },
    };
  }
  const pair =
    data.kind === "ring"
      ? ([
          draft(
            "Analytic K",
            data.samples.map((p) => p.K),
            false,
          ),
          draft(
            "Mesh K · n=" + data.n,
            data.samples.map((p) => p.meshK),
            true,
          ),
        ] as const)
      : ([
          draft(
            "Circle integral",
            data.samples.map((p) => p.reference),
            false,
          ),
          draft(
            "Polygon · n=" + data.n,
            data.samples.map((p) => p.integral),
            true,
          ),
        ] as const);
  return { type: "create-point-series-pair", drafts: pair };
}
