/** Runtime checks at the portable-file boundary; no expressions or geometry are evaluated. */
import { matchesSurfaceChartPatchIndices, SURFACE_PATCH_MESH_RESOLUTION, surfaceChartPatchMeshGrid,
  supportsFormulaChartPatchDisk, torusChartPatchMeshTopology, torusSeamAvailability } from "./surfaceChartBounds";
import { BUILT_IN_TORUS_VOLUME, presetMarkerMatches } from "./surfaceReportDifferential";
import { torusPatchGaussBonnet } from "./torusPatchGaussBonnet";

type RecordValue = Record<string, any>;
const object = (value: any): value is RecordValue => !!value && typeof value === "object" && !Array.isArray(value) && !ArrayBuffer.isView(value);
const string = (value: any) => typeof value === "string";
const strings = (value: any) => Array.isArray(value) && value.every(string);
const number = (value: any) => typeof value === "number";
const finite = (value: any) => number(value) && Number.isFinite(value);
const count = (value: any) => Number.isSafeInteger(value) && value >= 0;
const nullable = (value: any, check: (entry: any) => boolean) => value === null || check(value);
const tuple = (value: any, size: number) => Array.isArray(value) && value.length === size && value.every(finite);
const point = (value: any) => tuple(value, 3);
const lines = (value: any, size = 3) => Array.isArray(value) && value.every(line => Array.isArray(line) && line.every(p => tuple(p, size)));
const fields = (value: any, names: string[], check: (entry: any) => boolean) => object(value) && names.every(name => check(value[name]));
const classes = ["invalid", "flat", "elliptic", "hyperbolic", "parabolic", "umbilic"];
const scalars = ["K", "H", "k1", "k2", "shapeIndex", "curvedness"];
const method = (value: any) => ["analytic", "symbolic", "automatic-differentiation", "numerical-derivatives", "surface-sampling", "mesh-approximation", "vtk", "cgal", "composite"].includes(value);
const json = (value: any, depth = 0): boolean => depth <= 48 && (value === null || string(value) || number(value) || typeof value === "boolean" ||
  (Array.isArray(value) ? value.every(entry => json(entry, depth + 1)) : object(value) && Object.values(value).every(entry => json(entry, depth + 1))));
const axis = (value: any) => object(value) && finite(value.min) && finite(value.max) && value.min < value.max &&
  (value.periodic === undefined || typeof value.periodic === "boolean") && (value.label === undefined || string(value.label));
const domain = (value: any): boolean => object(value) && (value.kind === "parameter" ? axis(value.u) && axis(value.v)
  : value.kind === "graph" ? axis(value.x) && axis(value.y)
    : value.kind === "spatial-bounds" ? point(value.min) && point(value.max) && value.min.every((v: number, i: number) => v < value.max[i])
      : value.kind === "mesh" && count(value.vertexCount) && count(value.faceCount));
const units = (value: any) => object(value) && string(value.length) && ["rad", "deg"].includes(value.angle) &&
  (value.parameter === undefined || string(value.parameter));
const orientation = (value: any) => object(value) && ["parameter-cross", "graph-up", "gradient", "mesh-winding", "source-defined"].includes(value.convention) &&
  [1, -1].includes(value.sign) && string(value.description);

export const surfaceSnapshotDefinitionShape = (value: any) => object(value) && domain(value.domain) && units(value.units) && orientation(value.orientation) &&
  strings(value.warnings) && object(value.sampling) && json(value.sampling) && object(value.source) && string(value.source.familyId) &&
  (value.source.expressions === undefined || object(value.source.expressions) && Object.values(value.source.expressions).every(string)) &&
  (value.source.settings === undefined || object(value.source.settings) && json(value.source.settings)) &&
  (value.source.sourceIds === undefined || strings(value.source.sourceIds));

export const surfaceSnapshotProbeShape = (value: any) => object(value) && value.kind === "local-probe" && string(value.probeId) && point(value.position) &&
  nullable(value.normal, point) && nullable(value.tangentBasis, v => Array.isArray(v) && v.length === 2 && v.every(point)) &&
  ["firstFundamentalForm", "secondFundamentalForm"].every(key => nullable(value[key], point)) &&
  ["gaussianCurvature", "meanCurvature", "shapeIndex", "curvedness"].every(key => nullable(value[key], finite)) &&
  nullable(value.principalCurvatures, v => tuple(v, 2)) && nullable(value.principalDirections, v => Array.isArray(v) && v.length === 2 && v.every(point)) &&
  classes.includes(value.classification) && typeof value.valid === "boolean" && object(value.domainCoordinate) &&
  (value.domainCoordinate.kind === "uv" ? finite(value.domainCoordinate.u) && finite(value.domainCoordinate.v)
    : value.domainCoordinate.kind === "xy" ? finite(value.domainCoordinate.x) && finite(value.domainCoordinate.y)
      : ["world", "mesh"].includes(value.domainCoordinate.kind)) &&
  object(value.mapping) && ["sampleIndex", "vertexIndex", "faceIndex"].every(key => value.mapping[key] === undefined || count(value.mapping[key])) &&
  (value.mapping.meshKey === undefined || string(value.mapping.meshKey)) &&
  fields(value.evidence, ["tangentPlane", "normal", "principalAxes", "normalSection", "osculatingCircle"], v => typeof v === "boolean") &&
  object(value.missing) && Object.values(value.missing).every(string) && object(value.normalCurvature) && finite(value.normalCurvature.angleDeg) &&
  nullable(value.normalCurvature.value, finite) && string(value.normalCurvature.formula) && nullable(value.normalCurvature.direction, point);

export const surfaceSnapshotLayerShape = (value: any, feature: boolean) => object(value) && string(value.layerId) && string(value.label) &&
  (feature ? ["ridge", "valley", "umbilic", "parabolic", "critical-point", "representation-singularity"] : ["geodesic", "principal-k1", "principal-k2", "asymptotic", "level"]).includes(value.layerKind) &&
  ["ready", "empty", "unavailable"].includes(value.state) && typeof value.visible === "boolean" && typeof value.selected === "boolean" && method(value.method) &&
  object(value.parameters) && json(value.parameters) && object(value.selectionSource) && string(value.selectionSource.kind) && strings(value.selectionSource.references) &&
  fields(value.policy, ["stopping", "branchPolicy", "boundaryBehavior", "singularBehavior"], string) && finite(value.policy.confidenceMinimum) &&
  typeof value.policy.periodicDomain === "boolean" && strings(value.warnings) && lines(value.polylines) &&
  (feature ? Array.isArray(value.points) && value.points.every(point) && value.confidence instanceof Float32Array &&
    (value.confidence.length === 0 || value.confidence.length === value.points.length) && value.confidence.every((v: number) => finite(v) && v >= 0 && v <= 1) &&
    fields(value.statistics, ["pointCount", "curveCount", "curvePointCount"], count) && nullable(value.statistics.meanConfidence, finite)
    : fields(value.statistics, ["pointCount", "curveCount"], count) && finite(value.statistics.totalLength) &&
      nullable(value.statistics.minimumLength, finite) && nullable(value.statistics.maximumLength, finite) &&
      (value.parameterPolylines === undefined || lines(value.parameterPolylines, 2) && value.parameterPolylines.length === value.polylines.length &&
        value.parameterPolylines.every((line: any[], i: number) => line.length === value.polylines[i].length)));

const arrayFields = (value: any, ctor: any, lengths: Record<string, number>) => Object.entries(lengths).every(([key, size]) => value[key] instanceof ctor && value[key].length === size);
const indexed = (value: any, n: number) => value instanceof Uint32Array && value.every((v: number) => v < n);
const statistics = (value: any, histogram = false) => nullable(value, entry => fields(entry, ["min", "max", "mean"], number) && count(entry.count) &&
  (!histogram || fields(entry, ["rms", "std", "median", "p05", "p25", "p75", "p95"], number) &&
    Array.isArray(entry.histogram) && entry.histogram.every((bin: any) => fields(bin, ["min", "max"], number) && count(bin.count))));
const curvature = (value: any): boolean => {
  if (!object(value) || value.kind !== "curvature" || !count(value.sampleCount)) return false;
  const n = value.sampleCount;
  return arrayFields(value, Float64Array, { parameters: 2 * n, positions: 3 * n, gaussianCurvature: n, meanCurvature: n,
    principalCurvatures: 2 * n, principalDirections: 6 * n, shapeIndex: n, curvedness: n }) &&
    arrayFields(value, Uint8Array, { classificationCodes: n, validityMask: n, uncertaintyMask: n, directionValidityMask: n }) &&
    strings(value.classificationLabels) && fields(value.classificationCounts, classes, count) && count(value.validDomainCount) && value.validDomainCount <= n &&
    Array.isArray(value.regions) && value.regions.every((region: any) => classes.includes(region.classification) && indexed(region.indices, n)) &&
    fields(value.units, [...scalars, "d1", "d2"], string) && fields(value.statistics, scalars, entry => statistics(entry, true));
};
const differential = (value: any): boolean => {
  if (!object(value) || value.kind !== "differential" || !count(value.sampleCount)) return false;
  const n = value.sampleCount;
  return arrayFields(value, Float64Array, { parameters: 2 * n, positions: 3 * n, firstDerivatives: 6 * n, secondDerivatives: 9 * n,
    normals: 3 * n, firstFundamentalForms: 3 * n, secondFundamentalForms: 3 * n, shapeOperators: 4 * n,
    gaussianCurvature: n, meanCurvature: n, principalCurvatures: 2 * n, principalDirections: 6 * n }) &&
    arrayFields(value, Uint8Array, Object.fromEntries(["validityMask", "uncertaintyMask", "boundaryMask", "degeneracyMask", "singularityMask", "umbilicMask"].map(key => [key, n])));
};
const chart = (value: any): boolean => {
  if (!object(value) || value.kind !== "chart" || !count(value.sampleCount)) return false;
  const n = value.sampleCount, quantities = ["metricDeterminant", "areaScale", "areaDistortion", "angleDistortion"];
  return arrayFields(value, Float64Array, { parameterCoordinates: 2 * n, positions: 3 * n, ...Object.fromEntries(quantities.map(key => [key, n])) }) &&
    arrayFields(value, Uint8Array, Object.fromEntries(["jacobianRank", "validityMask", "degeneracyMask", "nearDegeneracyMask", "orientationFlipMask"].map(key => [key, n]))) &&
    arrayFields(value, Int8Array, { orientationSign: n }) && object(value.domain) && axis(value.domain.u) && axis(value.domain.v) &&
    strings(value.domain.boundaryKinds) && strings(value.domain.periodicSeams) && fields(value.statistics, quantities, statistics) &&
    fields(value.regions, ["invalid", "degenerate", "nearDegenerate", "orientationFlip"], entry => indexed(entry, n)) &&
    fields(value.references, ["area", "angle"], string) && fields(value.thresholds, ["determinant", "nearDeterminant"], finite) &&
    Array.isArray(value.overlays) && value.overlays.every((overlay: any) => object(overlay) && string(overlay.kind) && string(overlay.label) &&
      typeof overlay.visible === "boolean" && lines(overlay.parameterPolylines, 2) && lines(overlay.surfacePolylines) && indexed(overlay.sampleIndices, n));
};
const measure = (value: any) => object(value) && nullable(value.value, number) && number(value.coveredArea) &&
  ["sampled", "partial", "unavailable"].includes(value.status) && string(value.reason);
const integrals = (value: any) => object(value) && value.kind === "integrals" && count(value.sampleCount) && count(value.cellCount) && count(value.coveredCellCount) &&
  value.areaWeights instanceof Float64Array && fields(value, ["area", "gaussian", "mean"], measure) &&
  nullable(value.selected, entry => count(entry.sampleCount) && fields(entry, ["area", "gaussian", "mean"], measure)) &&
  object(value.gaussBonnet) && string(value.gaussBonnet.status) && string(value.gaussBonnet.reason) &&
  ["eulerCharacteristic", "expected", "residual"].every(key => nullable(value.gaussBonnet[key], number)) && string(value.qualification);
const boundedStudy = (value: RecordValue, sourceDefinition: any): boolean => {
  const sourceDomain = sourceDefinition?.domain;
  const patch = value.domain;
  if (!object(sourceDomain) || patch.kind !== sourceDomain.kind ||
      value.method !== "chart-midpoint" || value.footprint !== null || value.reference !== null) return false;
  if (patch.kind !== "parameter" && patch.kind !== "graph") return false;
  const within = (key: string) => axis(sourceDomain[key]) && patch[key].min >= sourceDomain[key].min && patch[key].max <= sourceDomain[key].max;
  if (value.seam !== undefined) {
    const seam = value.seam;
    if (patch.kind !== "parameter" || !object(seam) || (seam.axis !== "u" && seam.axis !== "v") ||
        !finite(seam.start) || !finite(seam.end) || !surfaceSnapshotDefinitionShape(sourceDefinition) ||
        torusSeamAvailability(sourceDefinition, seam.axis) !== "full-turn") return false;
    const { min, max } = sourceDomain[seam.axis];
    const crossed = patch[seam.axis];
    return seam.period === max - min && seam.start > seam.end && seam.start <= max && seam.end >= min &&
      crossed.min === seam.start && crossed.max === seam.end + seam.period && !crossed.periodic && within(seam.axis === "u" ? "v" : "u");
  }
  const axes = patch.kind === "parameter" ? ["u", "v"] : ["x", "y"];
  return axes.every(within);
};
const patchGaussBonnet = (value: RecordValue, sourceDefinition: any) => {
  const check = value.patchGaussBonnet;
  if (check === undefined) return true;
  if (!object(check) || value.scope !== "chart-bounds" || value.domain.kind !== "parameter" ||
      !surfaceSnapshotDefinitionShape(sourceDefinition) || !presetMarkerMatches(sourceDefinition, "torus")) return false;
  const expected = torusPatchGaussBonnet(value.domain, value.rows);
  if (check.status !== expected.status) return false;
  if (expected.status === "unavailable") return check.reason === expected.reason;
  // Portable files may cross runtimes with slightly different Math.sin rounding.
  const matches = (actual: any, target: number) => finite(actual) && Math.abs(actual - target) <= 1e-12 * Math.max(1, Math.abs(target));
  return check.eulerCharacteristic === expected.eulerCharacteristic && matches(check.expected, expected.expected) &&
    object(check.edgeTerms) && Object.entries(expected.edgeTerms).every(([edge, term]) => matches(check.edgeTerms[edge], term)) &&
    tuple(check.cornerTurns, 4) && expected.cornerTurns.every((angle, index) => matches(check.cornerTurns[index], angle)) &&
    Array.isArray(check.residuals) && check.residuals.length === expected.residuals.length &&
    expected.residuals.every((residual, index) => residual === null ? check.residuals[index] === null : matches(check.residuals[index], residual));
};
const torusVolume = (value: RecordValue, sourceDefinition: any): boolean => {
  const reference = value.torusVolumeReference;
  if (reference === undefined) return value.rows.every((row: RecordValue) => row.signedMeshVolume === undefined);
  return finite(reference) && Math.abs(reference - BUILT_IN_TORUS_VOLUME) <= 1e-12 &&
    value.scope === "chart-bounds" && surfaceSnapshotDefinitionShape(sourceDefinition) &&
    torusChartPatchMeshTopology(sourceDefinition, value.domain, value.seam?.axis === "u") === "closed-torus" &&
    value.rows.length > 0 && value.rows.every((row: RecordValue) => row.signedMeshVolume === null ||
      (finite(row.signedMeshVolume) && row.coverage.requested > 0 && row.coverage.requested === row.resolution ** 2 &&
        row.coverage.chart === row.coverage.requested && row.coverage.mesh === row.coverage.requested &&
        row.meshTriangles === 2 * row.coverage.requested));
};

const convergenceAreaQualification = ({ areaQualification, method, scope, domain, rows }: RecordValue): boolean => {
  if (areaQualification === undefined) return true;
  if (method !== "chart-midpoint" || scope === "selection" || domain.kind !== "parameter") return false;
  if (areaQualification === "offset-checked") return true;
  return (areaQualification === "offset-disagreement" || areaQualification === "offset-incomplete") &&
    rows.every((row: RecordValue) => row.chartMeshDifference === null && row.change.area === null && row.change.meshArea === null);
};

const convergenceFlux = (value: RecordValue): boolean => {
  const qualification = value.fluxQualification;
  if (value.fluxField === undefined) return qualification === undefined && value.rows.every((row: RecordValue) => row.flux === undefined);
  if (qualification !== undefined && !["offset-checked", "offset-disagreement", "offset-incomplete"].includes(qualification)) return false;
  if (value.scope !== "chart-bounds" || !fields(value.fluxField, ["x", "y", "z"], entry => string(entry) && !!entry.trim())) return false;
  const areaUnresolved = value.areaQualification === "offset-disagreement" || value.areaQualification === "offset-incomplete";
  const fluxUnresolved = qualification !== undefined && qualification !== "offset-checked";
  return value.rows.every((row: RecordValue) => {
    const flux = row.flux;
    return object(flux) && count(flux.covered) && flux.covered <= row.coverage.requested &&
      flux.covered <= (row.coverage.chart ?? 0) && (flux.value === null ||
        (finite(flux.value) && !areaUnresolved && !fluxUnresolved && flux.covered > 0 && flux.covered === row.coverage.requested));
  });
};

const convergence = (value: any, sourceDefinition: any) => object(value) && value.kind === "convergence" &&
  ["whole", "selection", "chart-bounds"].includes(value.scope) && domain(value.domain) &&
  (value.scope === "chart-bounds" ? boundedStudy(value, sourceDefinition) : value.seam === undefined) &&
  ["chart-midpoint", "implicit-isosurface"].includes(value.method) && strings(value.notes) &&
  nullable(value.footprint, entry => object(entry) && entry.selected instanceof Uint8Array && entry.parameterCoordinates instanceof Float64Array && entry.parameterCoordinates.length === 2 * entry.selected.length) &&
  nullable(value.reference, entry => object(entry) && number(entry.area) && number(entry.gaussian) && string(entry.label)) &&
  Array.isArray(value.rows) && value.rows.every((row: any) => count(row.resolution) && count(row.meshTriangles) && nullable(row.chartMeshDifference, number) &&
    fields(row.measured, ["area", "gaussian", "mean", "meshArea"], v => nullable(v, number)) && fields(row.change, ["area", "gaussian", "mean", "meshArea"], v => nullable(v, number)) &&
    object(row.coverage) && count(row.coverage.requested) && ["chart", "curvature", "mesh"].every(key => nullable(row.coverage[key], count))) &&
  convergenceAreaQualification(value) && convergenceFlux(value) &&
  patchGaussBonnet(value, sourceDefinition) && torusVolume(value, sourceDefinition);

const recordedPatchMesh = (mesh: any, report: RecordValue): boolean => {
  const study = report.convergence;
  if (!object(mesh) || study?.scope !== "chart-bounds" || study.domain.kind !== "parameter" ||
      !surfaceSnapshotDefinitionShape(report.definition) || !object(mesh.bounds) ||
      mesh.resolution !== SURFACE_PATCH_MESH_RESOLUTION) return false;
  const { u, v } = study.domain;
  const seam = study.seam;
  const { bounds, resolution } = mesh;
  const crossU = seam?.axis === "u", crossV = seam?.axis === "v";
  if (bounds.horizontalMin !== (crossU ? seam.start : u.min) || bounds.horizontalMax !== (crossU ? seam.end : u.max) ||
      bounds.verticalMin !== (crossV ? seam.start : v.min) || bounds.verticalMax !== (crossV ? seam.end : v.max) ||
      bounds.crossUSeam !== (crossU ? true : undefined) || bounds.crossVSeam !== (crossV ? true : undefined)) return false;
  const formulaDisk = !seam && study.areaQualification === "offset-checked" && supportsFormulaChartPatchDisk(report.definition);
  const topology = formulaDisk ? "disk" : torusChartPatchMeshTopology(report.definition, study.domain, crossU);
  if (!topology) return false;
  const { width, height, stitchedU, stitchedV } = surfaceChartPatchMeshGrid(topology, resolution);
  if (mesh.stitchedU !== (stitchedU ? true : undefined) || mesh.stitchedV !== (stitchedV ? true : undefined)) return false;
  const cells = resolution ** 2;
  const row = study.rows.at(-1);
  if (row?.resolution !== resolution || row.coverage.requested !== cells || row.coverage.chart !== cells ||
      row.coverage.mesh !== cells || row.meshTriangles !== 2 * cells || !finite(row.measured.meshArea) || row.measured.meshArea <= 0) return false;

  const vertices = width * height;
  if (!arrayFields(mesh, Float32Array, { positions: 3 * vertices }) ||
      !arrayFields(mesh, Float64Array, { parameterCoordinates: 2 * vertices }) ||
      !arrayFields(mesh, Uint32Array, { indices: 6 * cells })) return false;

  // An inconsistent custom mesh can be inspected with its report. Opening it requires the content check.
  return formulaDisk || (mesh.positions.every(finite) && mesh.parameterCoordinates.every(finite) &&
    matchesSurfaceChartPatchIndices(mesh.indices, resolution, width, height));
};

export const surfaceSnapshotResultShape = (value: any) => object(value) && count(value.resultVersion) && value.resultVersion > 0 && finite(value.createdAt) &&
  finite(value.updatedAt) && string(value.parameterHash) && string(value.backend) && object(value.parameters) && json(value.parameters) &&
  Array.isArray(value.dependencies) && value.dependencies.every((entry: any) => object(entry) && string(entry.kind) && string(entry.state) &&
    (entry.variant === undefined || string(entry.variant)) && (entry.key === undefined || string(entry.key)) && (entry.resultVersion === undefined || count(entry.resultVersion))) &&
  object(value.payload) && method(value.payload.method) && units(value.payload.units) && orientation(value.payload.orientation) && strings(value.payload.warnings);

export const surfaceSnapshotReportShape = (value: any) => object(value) && string(value.sourceReason) &&
  fields(value, ["validCount", "uncertainCount", "directionCount"], count) && Array.isArray(value.sections) && value.sections.every((section: any) =>
    object(section) && string(section.kind) && ["current", "historical", "unavailable"].includes(section.status) && string(section.reason) &&
    nullable(section.method, string) && nullable(section.resultVersion, count) && nullable(section.sourceRevision, count) && strings(section.warnings)) &&
  nullable(value.curvature, curvature) && nullable(value.differential, differential) && nullable(value.probe, surfaceSnapshotProbeShape) &&
  nullable(value.chart, chart) && nullable(value.integrals, integrals) && nullable(value.convergence, study => convergence(study, value.definition)) &&
  (value.recordedPatchMesh === undefined || recordedPatchMesh(value.recordedPatchMesh, value)) &&
  nullable(value.preset, entry => object(entry) && string(entry.id) && string(entry.label) && Array.isArray(entry.outputs) &&
    entry.outputs.every((output: any) => object(output) && string(output.layer) && typeof output.available === "boolean")) &&
  Array.isArray(value.derivedMeshes) && value.derivedMeshes.every((mesh: any) => object(mesh) && string(mesh.label) && count(mesh.vertexCount) && count(mesh.faceCount) &&
    strings(mesh.warnings) && Array.isArray(mesh.history) && object(mesh.identity) && string(mesh.identity.meshId) && count(mesh.identity.meshRevision) &&
    object(mesh.identity.source) && string(mesh.identity.source.surfaceId) && count(mesh.identity.source.surfaceRevision) && string(mesh.identity.state) &&
    object(mesh.identity.tessellation) && string(mesh.identity.tessellation.method) && object(mesh.identity.backend) && string(mesh.identity.backend.id) &&
    object(mesh.correspondence) && string(mesh.correspondence.kind) && string(mesh.correspondence.state));
