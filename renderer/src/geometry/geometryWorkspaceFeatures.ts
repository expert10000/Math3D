import type {ModuleWorkspaceFeature} from "../components/moduleWorkspaceFeatures";
import {DEFAULT_GEOMETRY_ANALYSIS_DEFINITIONS} from "./analysisInfrastructure";
import {GEOMETRY_CONSTRUCT_FAMILIES,GEOMETRY_EXISTING_REFERENCE_TOOL_IDS} from "./constructCatalog";
import {GEOMETRY_DERIVED_PRODUCT_SPECS} from "./GeometryDerivedProductsPanel";
import {GEOMETRY_MODIFY_COMMAND_CATALOG} from "./modifyOperations";

// Pure Geometry metadata: journeys and the UI registry share it without a runtime UI dependency.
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
  geometryFeature("view", "Viewport", "Inspect objects, coordinate overlays and selection in the viewport.", "View", "Inspect and navigate"),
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

export const GEOMETRY_WORKSPACE_FEATURES:readonly ModuleWorkspaceFeature[] = [
    ...geometryCoreFeatures,
    ...geometryConstructFeatures,
    ...geometryReferenceFeatures,
    ...geometryModifyFeatures,
    ...geometryDerivedFeatures,
    ...DEFAULT_GEOMETRY_ANALYSIS_DEFINITIONS.map(item=>({id:`geometry.${item.kind}`,title:item.label,detail:`${item.family.replaceAll("-", " ")} · ${item.domain} domain`,group:"Analyze" as const,family:"Analysis and evidence",availability:"supported" as const})),
  ];
