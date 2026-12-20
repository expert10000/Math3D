import { GRAPH2D_TOOLS } from "./graph2dTools";
import type { CommandDescriptor, ConstructorDescriptor, ExporterDescriptor,
  PlatformFunctionalDescriptor, VisualizationDescriptor } from "./platformDiscovery";

const graphSources = [
  ["explicit", "Explicit function", "Graph2DFunctionDraft"],
  ["parametric", "Parametric curve", "Graph2DParametricDraft"],
  ["polar", "Polar curve", "Graph2DPolarDraft"],
  ["implicit", "Implicit contour", "Graph2DImplicitDraft"],
  ["inequality", "Inequality region", "Graph2DInequalityDraft"],
  ["point-series", "Point series", "Graph2DPointSeriesDraft"],
  ["piecewise", "Piecewise function", "Graph2DPiecewiseDraft"],
  ["slope-field", "Slope field", "Graph2DSlopeFieldDraft"],
  ["trajectory", "Trajectory", "Graph2DTrajectoryDraft"],
  ["phase-portrait", "Phase portrait", "Graph2DPhasePortraitDraft"],
  ["time-ode", "Time ODE", "Graph2DTimeOdeDraft"],
] as const;

const graphViews = [
  ["view", "Graph viewport and gallery", "Graph2DDocument"],
  ["view.crosshair", "Shared Cartesian curve readout", "Graph2DSampledSeries"],
  ["view.spatial-inspection", "Direct plotted geometry inspection", "Graph2DSampledSeries"],
  ["view.parameter-inspection", "Parametric and polar parameters", "Graph2DSampledSeries"],
  ["view.branch-inspection", "Choose nearby Graph branches", "Graph2DSampledSeries"],
  ["view.axes", "Graph axes, grids and scales", "Graph2DDocument"],
] as const;

const graphCommands = [
  ["report.pdf", "Export paginated Graph PDF", "render-isolated-publication-pdf"],
  ["report.recipes", "Rerun saved Graph recipe revisions", "rerun-source-checked-recipe"],
  ["report.selection", "Bidirectional plot and report selection", "reveal-source-card-and-highlight-result"],
  ["report.convergence", "Convergence and numerical uncertainty studies", "refine-bounded-measurement-budgets"],
  ["report.study-map", "Two-parameter measurement maps", "compute-discrete-parameter-map"],
  ["report.workspace-evidence", "Include checked workspace evidence", "include-current-analysis-and-probes"],
  ["report.calculus", "Report derivatives and interval behavior", "compute-source-calculus-report"],
  ["report.curves", "Report parametric and polar differential geometry", "compute-curve-report"],
  ["report.parametric-area", "Report parametric signed loop area", "compute-authored-parametric-signed-area"],
  ["report.parametric-self-crossings", "Report parametric self-crossings", "compute-bounded-parametric-self-crossings"],
  ["report.parametric-singularity-loop", "Measure a linked parametric traversal", "replay-singularity-and-measure-closed-traversal"],
  ["report.parametric-singularities", "Report parametric singularities", "compute-bounded-native-parametric-singularities"],
  ["report.fitting", "Report data fits and residual diagnostics", "compute-checked-data-fit-report"],
  ["report.dynamics", "Report ODE events and equilibria", "compute-bounded-dynamics-report"],
  ["report.measurement-sweeps", "Report parameter-dependent measurements", "sweep-bounded-source-measurements"],
  ["report.compute", "Compute Graph Report analyses", "queue-bounded-report-analyses"],
  ["report.locate", "Locate report evidence in the plot", "frame-current-report-result"],
  ["report.projects", "Named reports saved in Projects", "persist-source-linked-report-evidence"],
  ["report.compare", "Function differences and parameter sweeps", "compute-bounded-report-comparisons"],
  ["report.publication", "Compose Graph publications", "preview-and-export-report-layout"],
  ["report", "Graph Report", "open-graph-evidence-report"],
  ["edit", "Edit Graph objects", "open-graph-source-editor"],
  ["view.layers", "Graph layers and series visibility", "configure-plot-layers"],
  ["view.fit", "Fit and navigate the Graph viewport", "fit-pan-zoom-viewport"],
  ["view.accessible-inspection", "Keyboard and touch inspection", "inspect-with-keyboard-or-touch"],
  ["study.probes", "Saved Graph probes and comparison", "pin-and-compare-source-checked-probes"],
  ["study.anchored-probes", "Checked data row, orbit and ODE probes", "pin-source-linked-row-or-orbit"],
  ["export.probes", "Include saved probes in publication", "export-verified-saved-probes"],
  ["edit.parameters", "Shared parameters and playback", "edit-graph-parameters"],
  ["area", "Area on an interval", "open-explicit-interval-area"],
  ["arc-length", "Arc length", "open-explicit-arc-length"],
  ["polar-area", "Polar swept area", "open-polar-area"],
  ["polar-arc-length", "Polar arc length", "open-polar-arc-length"],
  ["phase", "Phase equilibria", "open-phase-equilibria"],
  ["vector-field", "Vector field diagnostics", "open-vector-field-diagnostics"],
] as const;

const constructors: ConstructorDescriptor[] = graphSources.map(([id, title, inputType]) => ({
  kind: "constructors", id: `graph2d.constructor.${id}`, version: "1.0.0", title: `Create ${title}`,
  description: `Author a ${title.toLowerCase()} source in the Graphs workspace.`, status: "registered",
  module: "graph2d", inputType, outputObjectType: "Graph2DDocument",
  workspaceFeatureId: `graph2d.create.${id}`, references: {},
}));

const visualizations: VisualizationDescriptor[] = graphViews.map(([id, title, subjectType]) => ({
  kind: "visualizations", id: `graph2d.visualization.${id}`, version: "1.0.0", title,
  description: `Display ${title.toLowerCase()} in the Graphs workspace.`, status: "registered",
  module: "graph2d", subjectTypes: [subjectType], workspaceFeatureId: `graph2d.${id}`,
  references: {},
}));

const commands: CommandDescriptor[] = [...graphCommands,
  ...GRAPH2D_TOOLS.slice(3).map(tool => [`tool.${tool.id}`, tool.label, `open-${tool.id}-tool`] as const)]
  .map(([id, title, effect]) => ({
    kind: "commands", id: `graph2d.command.${id}`, version: "1.0.0", title,
    description: `Route the ${title.toLowerCase()} control in the Graphs workspace; a compatible source is required.`,
    status: "registered", module: "graph2d", contextType: "Graph2DDocument", effect,
    workspaceFeatureId: `graph2d.${id}`, references: {},
  }));

const exporter: ExporterDescriptor = {
  kind: "exporters", id: "graph2d.export", version: "1.0.0",
  title: "Graph publication and data export",
  description: "Export a checked Graph publication as SVG, PNG, CSV, HTML or desktop PDF.",
  status: "registered", module: "graph2d", artifactTypes: ["Graph2DPublication"],
  formatIds: ["svg", "png", "csv", "html", "pdf"], workspaceFeatureId: "graph2d.export",
  references: {},
};

/** Graph workspace roles are discoverable; they do not imply a headless scientific operation. */
export const GRAPH2D_PLATFORM_FUNCTIONS: readonly PlatformFunctionalDescriptor[] = [
  ...constructors, ...visualizations, ...commands, exporter,
];
