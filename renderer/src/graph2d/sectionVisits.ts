import {
  computeGraphReport,
  graphReportSingularityEvents,
  graph2DSingularityLoopChoices,
  prepareGraphReportSingularityLoop,
  promoteGraph2DToCurve,
  parseProjectGraphReport,
  type Graph2DDocument,
  type GraphReportSettings,
} from "@math3d/core";

export function loopVisits(doc: Graph2DDocument, id: string) {
  const path = doc.source.objects.find((p) => p.id === id);
  if (path?.kind !== "parametric") throw Error("Select a parametric curve");
  const settings: GraphReportSettings = {
    min: path.domain.min,
    max: path.domain.max,
    tolerance: 1e-6,
    maxEvaluations: 12000,
    fixedX: 0,
    secondObjectId: "",
    parameter: "",
    parameterMin: -1,
    parameterMax: 1,
    samples: 3,
    closureTolerance: 1e-8,
  };
  const parent = computeGraphReport(
    doc,
    id,
    "parametric-singularities",
    settings,
  );
  const events = graphReportSingularityEvents(doc, parent);
  return events.flatMap((event) =>
    graph2DSingularityLoopChoices(event, events).map((choice) => ({
      label: choice.label,
      min: choice.min,
      max: choice.max,
      event: event.id,
      capture(reverse: boolean) {
        const s = prepareGraphReportSingularityLoop(
          doc,
          parent,
          event.id,
          { ...choice, reverse },
          settings,
        );
        const row = computeGraphReport(
          doc,
          id,
          "parametric-singularity-loop",
          s,
        );
        if (row.status !== "complete")
          throw Error("Loop closure or measurement unresolved");
        const curve = promoteGraph2DToCurve(doc, id, undefined, undefined, {
          min: s.min,
          max: s.max,
          reverse,
        });
        const report = parseProjectGraphReport({
          format: "math3d.graph-report.v1",
          id: "section-loop",
          name: "Oriented visit",
          createdAt: Date.now(),
          source: doc.identity,
          settings: s,
          plan: {
            scope: "selected",
            objectIds: [id],
            operations: ["parametric-singularity-loop"],
          },
          results: [parent, row],
          figure: null,
          units: { x: "", y: "" },
          layout: {
            title: "Oriented visit",
            annotation: "",
            orientation: "landscape",
            resultIds: [parent.id, row.id],
          },
        });
        return {
          curve,
          report,
          area: Number(row.rows[0][2]),
          length: Number(row.rows[0][4]),
        };
      },
    })),
  );
}
