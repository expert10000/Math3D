import { ALGEBRA_OPERATION_REGISTRY, GRAPH2D_TOOLS, type ScientificModule } from "@math3d/core";
import { DEFAULT_CURVE_ANALYSIS_DEFINITIONS } from "../curveAnalysis/infrastructure";
import { DEFAULT_GEOMETRY_ANALYSIS_DEFINITIONS } from "../geometry/analysisInfrastructure";
import { GEOMETRY_CONSTRUCT_FAMILIES, GEOMETRY_EXISTING_REFERENCE_TOOL_IDS,
  type GeometryConstructTool } from "../geometry/constructCatalog";
import { GEOMETRY_DERIVED_PRODUCT_SPECS } from "../geometry/GeometryDerivedProductsPanel";
import { GEOMETRY_MODIFY_COMMAND_CATALOG } from "../geometry/modifyOperations";
import { DEFAULT_MESH_ANALYSIS_DEFINITIONS } from "../mesh/analysisRegistry";
import { DEFAULT_SURFACE_ANALYSIS_DEFINITIONS } from "../surfaceAnalysis/infrastructure";
import { VECTOR_FIELD_DERIVED_OPERATIONS } from "../vectorfield3d/VectorField3DDerivedOperationsPanel";
import type { GeometryMode, GeometryProceduralPanelTab } from "../geometry/geometryModeConfig";

export type ModuleWorkspaceFeature = Readonly<{
  id: string;
  title: string;
  detail: string;
  group: "Create" | "Edit" | "View" | "Analyze" | "Export" | "Study";
  family?: string;
  availability?: "supported" | "limited" | "registered-only";
}>;

const named = (id: string, title: string, detail: string,
  group: ModuleWorkspaceFeature["group"] = "Analyze"): ModuleWorkspaceFeature =>
  ({ id, title, detail, group });

const fromAnalysisRegistry = (module: ScientificModule,
  definitions: readonly { kind: string; label: string; family: string; domain: string }[]): ModuleWorkspaceFeature[] =>
  definitions.map(item => named(`${module}.${item.kind}`, item.label,
    `${item.family.replaceAll("-", " ")} · ${item.domain} domain`));

const numberTheoryAlgebra = (id: string, category: string) =>
  category === "number-theory" || /galois|finiteField|group\./i.test(id);

const sourceChoices = (module: ScientificModule, choices: readonly string[], detail: string) =>
  choices.map(choice => named(`${module}.create.${choice.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-")}`,
    choice, detail, "Create"));

const geometryFeature = (id: string, title: string, detail: string,
  group: ModuleWorkspaceFeature["group"], family: string,
  availability: ModuleWorkspaceFeature["availability"] = "supported"): ModuleWorkspaceFeature =>
  ({ id: `geometry.${id}`, title, detail, group, family, availability });

const geometryCoreFeatures: readonly ModuleWorkspaceFeature[] = [
  geometryFeature("journey", "Geometry Journey", "Explore hierarchical Geometry tasks and follow native guided subflows in the navbar, with source requirements and Project resume.", "View", "Navigation"),
  geometryFeature("journey-studies", "Object-bound guided studies", "Follow the created source and complete action steps from committed creation, placement, transforms and current evidence.", "Study", "Navigation"),
  geometryFeature("journey-recommendations", "Contextual next tasks", "Suggest Geometry tasks for selected curves, surfaces, solids, Mesh data and stale results.", "View", "Navigation"),
  geometryFeature("journey-templates", "Reusable Project journeys", "Save successful studies as Project templates, edit inputs, preview each repeat step and explicitly apply it.", "Study", "Navigation"),
  geometryFeature("services", "Geometry scientific services", "Open symbolic services and inspect runtime requirements before running a request.", "Analyze", "Services"),
  geometryFeature("create", "Geometry construction", "Create procedural objects and constructions.", "Create", "Workspaces"),
  geometryFeature("gallery.objects", "Object Gallery", "Search, filter, preview and add editable object presets.", "Create", "Workspaces"),
  geometryFeature("gallery.scenes", "Scene Gallery", "Open canonical and replayable construction scenes.", "Create", "Workspaces"),
  geometryFeature("demos", "Demo preview", "Inspect and replay prepared Geometry demonstrations.", "Study", "Workspaces"),
  geometryFeature("scratch", "Scratch editor", "Author a construction and publish it to the scene.", "Create", "Workspaces"),
  geometryFeature("workbook", "Workbook scene", "Author and inspect a construction workbook scene.", "Create", "Workspaces"),
  geometryFeature("construction-lab", "Construction Lab", "Build, inspect, claim and script a dependency-based construction.", "Create", "Workspaces"),
  geometryFeature("scene-script", "Scene Script", "Preview and apply scene scripts; serialize a scene back to editable source.", "Edit", "Workspaces"),
  geometryFeature("edit", "Transform and constrain", "Edit constructed objects, transforms and constraints.", "Edit", "Workspaces"),
  geometryFeature("view", "Geometry viewer", "Inspect objects, coordinate overlays and selection in the viewport.", "View", "Inspect and navigate"),
  geometryFeature("scene-tree", "Scene tree", "Browse grouped or flat scene contents, visibility and object actions.", "View", "Inspect and navigate"),
  geometryFeature("semantic-navigation", "Semantic selection and Navigate", "Filter semantic entities and follow parent, child, connected, source and derivative relationships.", "View", "Inspect and navigate"),
  geometryFeature("picking", "Object, face, edge and vertex picking", "Choose a pick level and inspect stable selection identities and topology references.", "View", "Inspect and navigate"),
  geometryFeature("dependencies", "Dependency overlay", "Show construction dependencies in the viewer.", "View", "Inspect and navigate"),
  geometryFeature("lineage-atlas", "Construction & Lineage Atlas", "Map sources, operations, results, revisions and Mesh handoffs; fit, zoom and compare revisions.", "View", "Inspect and navigate"),
  geometryFeature("impact-triage", "Impact Triage", "Filter stale, frozen and broken descendants; preview a safe regeneration order.", "Analyze", "Lineage and results"),
  geometryFeature("metadata-lineage", "Metadata and lineage", "Inspect provenance, source revisions, dependencies and result lifecycle actions.", "Study", "Lineage and results"),
  geometryFeature("derived-products", "Derived products", "Generate and manage versioned Geometry products with stale-state inspection.", "Create", "Lineage and results"),
  geometryFeature("mesh-handoff", "Geometry ↔ Mesh handoff", "Promote a Geometry source to Mesh and navigate the saved relation and selection correspondence.", "Create", "Lineage and results"),
  geometryFeature("history", "Operation and revision history", "Review scene edits, selected-object revisions and saved result history.", "Study", "Lineage and results"),
  geometryFeature("claims", "Claims and scripts", "Use recorded construction claims and scripts as evidence.", "Study", "Lineage and results"),
  geometryFeature("report-export", "Geometry report publication", "Save a versioned local report snapshot; export JSON or CSV, or print with a viewer capture.", "Export", "Output"),
  geometryFeature("report-views", "Geometry report object views", "Inspect actual object images in four standard views, open their cameras in the viewer, and preserve recorded figures in reports and Projects.", "View", "Report workflows"),
  geometryFeature("report-queue", "Scene analysis queue", "Compute metrics, topology and curvature across selected scene objects with progress and cancellation.", "Analyze", "Report workflows"),
  geometryFeature("object-curvature", "Object-aware curvature", "Evaluate exact primitive charts with world transforms, or explicitly use discrete display Mesh curvature.", "Analyze", "Report workflows"),
  geometryFeature("evidence-layers", "Geometry Evidence Layers", "Inspect K, H, k1 and k2 heatmaps and principal directions on the current source object.", "Analyze", "Report workflows"),
  geometryFeature("evidence-quality", "Analysis quality map", "Inspect valid, uncertain, boundary, sharp-edge and unsupported display vertices with coverage and local probe reasons.", "Analyze", "Report workflows"),
  geometryFeature("construction-analysis", "Construction-aware analysis", "Analyze the actual curve and patch evaluators used by constructed scene objects, with explicit sampled derivative fidelity.", "Analyze", "Report workflows"),
  geometryFeature("evidence-resolution", "Guided analysis resolution", "Inspect invalid regions or preview source tessellation changes and their impact before applying them.", "Analyze", "Report workflows"),
  geometryFeature("geometry-studies", "Project Geometry studies", "Preserve report snapshots, analysis results, queue settings, comparison pairs and viewer layers in the Geometry Project document.", "Study", "Report workflows"),
  geometryFeature("report-comparison", "Saved Geometry report comparison", "Compare saved reports and the live scene with qualified numeric deltas and changed dependencies.", "Analyze", "Report workflows"),
  geometryFeature("export", "Geometry scene export", "Export supported scene meshes as GLB.", "Export", "Output"),
];

const geometryConstructFeatures: readonly ModuleWorkspaceFeature[] = GEOMETRY_CONSTRUCT_FAMILIES.flatMap(family =>
  family.tools.map(tool => geometryFeature(`construct.${tool.id}`, `${family.label}: ${tool.label}`,
    `${tool.description}${tool.referenceCount ? ` Requires ${tool.referenceCount} source reference${tool.referenceCount === 1 ? "" : "s"}.` : ""}`,
    "Create", `Construct · ${family.label}`)));

const referenceCategoryLabels: Record<keyof typeof GEOMETRY_EXISTING_REFERENCE_TOOL_IDS, string> = {
  points: "Points", lines: "Lines", planes: "Planes", circles: "Circles",
  axes: "Axes", bounding: "Bounding",
};
const geometryReferenceFeatures: readonly ModuleWorkspaceFeature[] =
  (Object.entries(GEOMETRY_EXISTING_REFERENCE_TOOL_IDS) as
    [keyof typeof GEOMETRY_EXISTING_REFERENCE_TOOL_IDS, readonly string[]][]).flatMap(([category, ids]) =>
    ids.map(id => geometryFeature(`reference.${id}`,
      id.replaceAll("-", " ").replace(/\b\w/g, letter => letter.toUpperCase()),
      `Existing ${referenceCategoryLabels[category]} construction command. Open the category and choose compatible references.`,
      "Create", `Construct · Reference · ${referenceCategoryLabels[category]}`)));

const modifyFamily: Record<(typeof GEOMETRY_MODIFY_COMMAND_CATALOG)[number]["group"], string> = {
  transform: "Transform", curve: "Curve", surface: "Surface", body: "Body",
  reference: "Reference", discrete: "Discrete topology",
};
const geometryModifyFeatures: readonly ModuleWorkspaceFeature[] = GEOMETRY_MODIFY_COMMAND_CATALOG.map(command =>
  geometryFeature(`modify.${command.id}`, `${modifyFamily[command.group]}: ${command.label}`,
    command.support === "exact-future" ? "Registered for this entity; exact execution is unavailable in this build."
      : command.support === "registered" ? "Registered for this entity; no execution adapter is available in this build."
        : `Selection-dependent ${command.backend.replaceAll("-", " ")} command${command.support === "sampled" ? "; uses a sampled compatibility path" : ""}.`,
    "Edit", `Modify · ${modifyFamily[command.group]}`,
    command.support === "exact-future" || command.support === "registered" ? "registered-only"
      : command.support === "sampled" ? "limited" : "supported"));

const geometryDerivedFeatures: readonly ModuleWorkspaceFeature[] = GEOMETRY_DERIVED_PRODUCT_SPECS.map(spec =>
  geometryFeature(`derived.${spec.operation}`, `Derived product: ${spec.label}`,
    spec.defaultStatus === "planned" ? "Shown in the derived-product panel; generation depends on a supported section source."
      : "Generate from a selected source; inspect revision and stale status in Derived products.",
    "Create", "Derived products", spec.defaultStatus === "planned" ? "limited" : "supported"));

/** Existing workspace entries. A listed control may still need a suitable source or runtime. */
export const MODULE_WORKSPACE_FEATURES: Readonly<Record<ScientificModule,
  readonly ModuleWorkspaceFeature[]>> = {
  graph2d: [
    named("graph2d.report.workspace-evidence", "Include checked workspace evidence", "Automatically include current source-linked analyses and checked saved probes as report/publication cards.", "Study"),
    named("graph2d.report.calculus", "Report derivatives and interval behavior", "Compute first/second derivatives, monotonicity and concavity using existing bounded kernels.", "Study"),
    named("graph2d.report.curves", "Report parametric and polar differential geometry", "Inspect authored-coordinate differential results and approximate parametric traversal length.", "Study"),
    named("graph2d.report.fitting", "Report data fits and residual diagnostics", "Fit checked original tables and retain kernel coefficients, fit metrics, assumptions and residuals.", "Study"),
    named("graph2d.report.dynamics", "Report ODE events and equilibria", "Inspect integration stops, bracketed sample events and bounded phase-equilibrium linearizations.", "Study"),
    named("graph2d.report.pdf", "Export paginated Graph PDF", "Desktop PDF export and matching page preview with repeated table headers.", "Export"),
    named("graph2d.report.recipes", "Rerun saved Graph recipe revisions", "Save source snapshots, domains and settings; rerun as a new Project report revision with changes.", "Study"),
    named("graph2d.report.selection", "Bidirectional plot and report selection", "Reveal current source evidence from plot selection and highlight geometry from result rows.", "View"),
    named("graph2d.report.convergence", "Convergence and numerical uncertainty studies", "Refine measurement budgets and retain kernel errors, successive differences and unresolved diagnostics.", "Study"),
    named("graph2d.report.study-map", "Two-parameter measurement maps", "Discrete heatmaps with masked incomplete cells and accessible detailed cell evidence.", "Study"),
    named("graph2d.report.measurement-sweeps", "Report parameter-dependent measurements", "Compare bounded integrals, lengths and root-candidate counts across saved parameter controls.", "Study"),
    named("graph2d.report.compute", "Compute Graph Report analyses", "Run compatible selected-graph or scene jobs with progress and cancellation.", "Study"),
    named("graph2d.report.locate", "Locate report evidence in the plot", "Frame current roots, extrema, intersections, intervals and probes with source validity.", "View"),
    named("graph2d.report.projects", "Named reports saved in Projects", "Retain report settings, checked results and figures; label historical source evidence.", "Study"),
    named("graph2d.report.compare", "Function differences and parameter sweeps", "Inspect bounded difference curves, intersection candidates and parameter samples.", "Study"),
    named("graph2d.report.publication", "Compose Graph publications", "Select result cards, annotations, provenance and warnings with matching preview and HTML export.", "Export"),
    named("graph2d.report", "Graph Report", "Explore a split plot/report workspace with grouped checked evidence, computation, lineage and reports saved in Projects.", "Study"),
    ...sourceChoices("graph2d", ["Explicit", "Parametric", "Polar", "Implicit", "Inequality",
      "Point series", "Piecewise", "Slope field", "Trajectory", "Phase portrait", "Time ODE"],
    "Author or edit this Graph source in the Graphs workspace."),
    named("graph2d.edit", "Edit Graph objects", "Reopen a saved Graph source and change its definition or style.", "Edit"),
    named("graph2d.view", "Graph viewport and gallery", "Inspect plotted sources, presets and the Graph gallery.", "View"),
    named("graph2d.view.layers", "Graph layers and series visibility", "Show or hide authored series and plot overlays without changing saved analysis results.", "View"),
    named("graph2d.view.fit", "Fit and navigate the Graph viewport", "Fit the selected or all plotted objects, pan, zoom and reset the view.", "View"),
    named("graph2d.view.crosshair", "Shared Cartesian curve readout", "Inspect sampled function values at one cursor x; gaps and incomplete samples are identified.", "View"),
    named("graph2d.view.spatial-inspection", "Direct plotted geometry inspection", "Find the nearest plotted point, boundary or orbit for non-function Graph objects.", "View"),
    named("graph2d.view.parameter-inspection", "Parametric and polar parameters", "Inspect a plotted position with its t or θ parameter, including crossings.", "View"),
    named("graph2d.view.branch-inspection", "Choose nearby Graph branches", "Inspect and pin a chosen branch when plotted curves meet or overlap.", "View"),
    named("graph2d.view.accessible-inspection", "Keyboard and touch inspection", "Select a visible object by keyboard, step along parameterized curves, or tap a plotted point.", "View"),
    named("graph2d.study.probes", "Saved Graph probes and comparison", "Pin source-checked plotted points and compare two saved coordinates and parameters.", "Study"),
    named("graph2d.study.anchored-probes", "Checked data row, orbit and ODE probes", "Pin a verified data row, phase orbit, trajectory or time ODE position with its source anchor and validity state.", "Study"),
    named("graph2d.edit.parameters", "Shared parameters and playback", "Edit shared source variables and preview requested parameter changes.", "Edit"),
    named("graph2d.view.axes", "Graph axes, grids and scales", "Configure Cartesian or polar grid, axis units and supported logarithmic scales.", "View"),
    ...GRAPH2D_TOOLS.slice(3).map(tool => named(`graph2d.tool.${tool.id}`, tool.label,
      tool.hint, "Analyze")),
    named("graph2d.area", "Area on an interval", "Explicit y(x) source and interval required."),
    named("graph2d.arc-length", "Arc length", "Explicit y(x) source and interval required."),
    named("graph2d.polar-area", "Polar swept area", "Polar source and angular bounds required."),
    named("graph2d.polar-arc-length", "Polar arc length", "Polar source and angular bounds required."),
    named("graph2d.phase", "Phase equilibria", "Phase portrait source required."),
    named("graph2d.vector-field", "Vector field diagnostics", "Vector field source required."),
    named("graph2d.export", "Graph publication and data export", "Use the Graph export controls for supported images, data and reports.", "Export"),
    named("graph2d.export.probes", "Include saved probes in publication", "Optionally include current source-checked probes in Graph figures and tables.", "Export"),
  ],
  graph3d: [],
  curve: [
    ...sourceChoices("curve", ["Parametric", "Explicit", "Implicit", "Polar", "Bézier",
      "B-spline", "NURBS", "Polyline", "Curve on Surface"],
    "Define this Curve representation in the Curves workspace where its source is supported."),
    named("curve.edit", "Definition and saved Curve editing", "Change a Curve definition and inspect its source revision.", "Edit"),
    named("curve.view", "Curve gallery and viewport", "Open examples and inspect the Curve in its viewer.", "View"),
    named("curve.derived", "Derived curves and CurveMesh", "Use the Derived curves and CurveMesh workspace tabs.", "Create"),
    ...fromAnalysisRegistry("curve", DEFAULT_CURVE_ANALYSIS_DEFINITIONS),
    named("curve.export", "Curve probe and diagnostic export", "Download saved probes or diagnostic tables as JSON or CSV.", "Export"),
  ],
  surface: [
    ...sourceChoices("surface", ["Explicit", "Implicit", "Parametric", "Spline", "Constructed"],
      "Create this Surface source family in the Surfaces workspace."),
    named("surface.edit", "Edit a saved Surface", "Reopen the source definition while preserving Project relationships.", "Edit"),
    named("surface.view", "Surface viewport and layers", "Inspect a Surface with chart, seam, normal and analysis layers where supported.", "View"),
    named("surface.mesh", "Create a project Mesh", "Tessellate a supported Surface and retain the source relationship.", "Create"),
    ...fromAnalysisRegistry("surface", DEFAULT_SURFACE_ANALYSIS_DEFINITIONS),
    named("surface.export", "Surface evidence export", "Export supported layer evidence as JSON or CSV.", "Export"),
  ],
  mesh: [
    named("mesh.create", "Mesh presets and import", "Create a preset Mesh or load supported STL, OBJ, PLY and GLTF sources.", "Create"),
    named("mesh.edit", "Mesh repair and processing", "Use available repair, remesh, smooth and simplification controls on a compatible Mesh.", "Edit"),
    named("mesh.view", "Mesh viewport and topology", "Inspect the Mesh, normals, faces and topology information.", "View"),
    ...fromAnalysisRegistry("mesh", DEFAULT_MESH_ANALYSIS_DEFINITIONS),
    named("mesh.export", "Mesh export", "Export supported Mesh data as GLB, OBJ or PLY.", "Export"),
  ],
  geometry: [
    ...geometryCoreFeatures,
    ...geometryConstructFeatures,
    ...geometryReferenceFeatures,
    ...geometryModifyFeatures,
    ...geometryDerivedFeatures,
    ...fromAnalysisRegistry("geometry", DEFAULT_GEOMETRY_ANALYSIS_DEFINITIONS)
      .map(feature => ({ ...feature, family: "Analysis and evidence", availability: "supported" as const })),
  ],
  volume: [
    named("volume.create", "Volume sources", "Create or open sampled scalar Volume data in a Project.", "Create"),
    named("volume.view", "Volume viewer and slices", "Inspect the 3D Volume, orthogonal slices and slice histogram.", "View"),
    named("volume.isosurface", "Isosurface visualization", "Extract and view a supported isovalue surface.", "View"),
    named("volume.volume-statistics", "Volume statistics", "Finite samples, histogram and percentiles."),
    named("volume.derivative-fields", "Derivative fields", "Gradient, Hessian and Laplacian on a sampled grid."),
    named("volume.threshold-region", "Threshold region", "Region size, centroid, bounds and components."),
    named("volume.critical-points", "Critical point candidates", "Sampled gradient and local classification."),
    named("volume.iso-statistics", "Isovalue statistics", "Counts and crossing edges for an isovalue."),
    named("volume.export", "Volume scientific export", "Export supported arrays as NPY with JSON metadata; export pinned probes as CSV.", "Export"),
  ],
  topology: [
    named("topology.create", "Complex presets and editor", "Start from a preset or edit a finite complex.", "Create"),
    named("topology.view", "Complex and realization views", "Inspect algebraic data and supported 3D realizations.", "View"),
    named("topology.structural-validation", "Structural validation", "Check a canonical finite 2-complex."),
    named("topology.cellular-boundaries", "Cellular boundary operators", "Exact cellular chain data."),
    named("topology.homology", "Homology", "Exact homology of a finite 2-complex."),
    named("topology.euler-consistency", "Euler and homology consistency", "Compare independent topological invariants."),
    named("topology.fundamental-group", "Fundamental group", "Derive a presentation from the complex."),
    named("topology.surface-classification", "Surface classification", "Classify a certified surface."),
  ],
  cas: [
    named("cas.create", "Symbolic expressions and operations", "Enter a supported expression or exact algebra request.", "Create"),
    named("cas.view", "Exact result and provenance", "Inspect the returned exact result and its recorded method.", "View"),
    ...ALGEBRA_OPERATION_REGISTRY.filter(item => !numberTheoryAlgebra(item.id, item.category))
    .map(item => named(`cas.${item.id}`, item.label,
      `${item.category} · ${item.domain} domain · Sage backend required`)),
  ],
  "number-theory": [
    named("number-theory.create", "Number theory workbench", "Enter supported integers, polynomials, fields or groups for exact operations.", "Create"),
    named("number-theory.view", "Exact result and provenance", "Inspect an exact Sage result and its recorded source.", "View"),
    ...ALGEBRA_OPERATION_REGISTRY.filter(item => numberTheoryAlgebra(item.id, item.category))
    .map(item => named(`number-theory.${item.id}`, item.label,
      `${item.category} · ${item.domain} domain · Sage backend required`)),
  ],
  complex: [
    named("complex.create", "Function and contour definition", "Enter a Complex function and define a supported contour.", "Create"),
    named("complex.view", "Domain coloring and sphere views", "Inspect complex values in domain coloring and Riemann sphere views.", "View"),
    named("complex.mapping", "Möbius mapping lab", "Inspect mapped points and Z/W plane views.", "View"),
    named("complex.exact-derivative", "Exact derivative", "Supported normalized expression required."),
    named("complex.singularity-residue-series", "Singularities, residues and series", "Reviewed exact profiles only."),
    named("complex.contour-integral", "Contour integral", "Committed closed contour required."),
    named("complex.argument-principle", "Argument principle", "Numerical winding on a committed contour."),
    named("complex.export", "Z/W plane image export", "Export supported mapping views as SVG.", "Export"),
  ],
  field: [
    named("field.create", "Vector field source", "Define or open a supported 3D vector field.", "Create"),
    named("field.view", "Field, stream and slice views", "Inspect vector arrows, trajectories, slices and derived geometry.", "View"),
    named("field.divergence", "Divergence", "Verified 3D vector field required."),
    named("field.curl", "Curl", "Verified 3D vector field required."),
    named("field.streamlines", "Streamlines", "Verified field and seed group required."),
    ...VECTOR_FIELD_DERIVED_OPERATIONS.map(id => named(`field.derived.${id}`,
      id.replaceAll("-", " ").replace(/\b\w/g, letter => letter.toUpperCase()),
      "Saved Project and compatible field source required.", "Analyze")),
  ],
  quantum: [
    named("quantum.create", "Verified quantum scene examples", "Open a bundled quantum scene or a Project Study with verified source data.", "Create"),
    named("quantum.view", "Quantum scene preview and overlays", "Inspect field, slice, Volume and topology overlays where the scene provides them.", "View"),
    named("quantum.qwz-curvature", "QWZ curvature evidence", "Verified QWZ Study source required.", "Study"),
    named("quantum.band-profile", "Band profile", "Verified quantum Study source required.", "Study"),
    named("quantum.scene-inspector", "Quantum scene inspection", "Open a verified quantum scene bundle.", "Study"),
  ],
};

export const MODULE_WORKSPACE_ENTRY: Readonly<Record<ScientificModule, string>> = {
  graph2d: "Graphs", graph3d: "No dedicated Graph 3D workspace in this build",
  curve: "Curves", surface: "Surfaces", mesh: "Mesh",
  geometry: "Geometry", volume: "Volume", topology: "Topology",
  cas: "CAS / Algebra → Operations", "number-theory": "Number Theory → Operations",
  complex: "Complex Analysis → Function Explorer", field: "Graphs → Field Explorer",
  quantum: "File → Verified quantum examples / Project Studies",
};

export type GeometryWorkspaceDestination = Readonly<{
  mode: GeometryMode;
  panel?: GeometryProceduralPanelTab;
  report?: boolean;
  atlasView?: "map" | "triage";
  constructToolId?: string;
  referenceTarget?: NonNullable<GeometryConstructTool["legacyTarget"]>;
  inspector?: "provenance";
  workspaceTab?: "build" | "claims";
  showDependencies?: boolean;
}>;

/** Routes discovery entries to existing workspaces. Context-dependent tools still check the live selection. */
export const geometryWorkspaceDestinationForFeature = (featureId: string): GeometryWorkspaceDestination => {
  if (["geometry.report", "geometry.report-export", "geometry.report-views", "geometry.report-queue", "geometry.object-curvature", "geometry.report-comparison", "geometry.evidence-layers", "geometry.evidence-quality", "geometry.construction-analysis", "geometry.evidence-resolution", "geometry.geometry-studies"].includes(featureId))
    return { mode: "procedural", panel: "analysis", report: true };
  if (featureId === "geometry.scratch") return { mode: "scratch" };
  if (featureId === "geometry.workbook") return { mode: "workbook" };
  if (featureId === "geometry.demos") return { mode: "demo" };
  if (featureId === "geometry.construction-lab") return { mode: "scratch", workspaceTab: "build" };
  if (featureId === "geometry.claims") return { mode: "scratch", workspaceTab: "claims" };
  if (featureId === "geometry.lineage-atlas" || featureId === "geometry.impact-triage")
    return { mode: "procedural", panel: "scene", atlasView: featureId === "geometry.impact-triage" ? "triage" : "map" };
  if (featureId.startsWith("geometry.construct."))
    return { mode: "procedural", panel: "construct", constructToolId: featureId.slice("geometry.construct.".length) };
  if (featureId.startsWith("geometry.reference.")) {
    const id = featureId.slice("geometry.reference.".length);
    const category = (Object.entries(GEOMETRY_EXISTING_REFERENCE_TOOL_IDS) as
      [NonNullable<GeometryConstructTool["legacyTarget"]>, readonly string[]][])
      .find(([, ids]) => ids.includes(id))?.[0];
    if (category) return { mode: "procedural", panel: "construct", referenceTarget: category };
  }
  if (featureId.startsWith("geometry.modify.") || featureId === "geometry.edit")
    return { mode: "procedural", panel: "transform" };
  if (featureId.startsWith("geometry.derived.") || featureId === "geometry.derived-products" ||
    featureId === "geometry.mesh-handoff") return { mode: "procedural", panel: "object" };
  if (DEFAULT_GEOMETRY_ANALYSIS_DEFINITIONS.some(definition => featureId === `geometry.${definition.kind}`))
    return { mode: "procedural", panel: "analysis" };
  if (featureId === "geometry.metadata-lineage")
    return { mode: "procedural", panel: "object", inspector: "provenance" };
  if (featureId === "geometry.dependencies")
    return { mode: "procedural", panel: "scene", showDependencies: true };
  const panels: Record<string, GeometryProceduralPanelTab> = {
    "geometry.journey": "create", "geometry.services": "debug", "geometry.create": "create", "geometry.gallery.objects": "create", "geometry.gallery.scenes": "scene",
    "geometry.scene-script": "script",
    "geometry.view": "view", "geometry.scene-tree": "scene", "geometry.semantic-navigation": "scene",
    "geometry.picking": "scene", "geometry.history": "history", "geometry.export": "object",
  };
  return { mode: "procedural", panel: panels[featureId] ?? "scene" };
};
