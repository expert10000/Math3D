import type { AnalysisHistogramBin, AnalysisIdentity, AnalysisPaletteRangeMetadata, AnalysisParameters, AnalysisResultState } from "../analysis/contracts";

export type SurfaceRepresentation =
  | "explicit"
  | "implicit"
  | "parametric"
  | "spline"
  | "constructed"
  | "weierstrass"
  | "mesh-backed";

export type SurfaceAnalysisMethod =
  | "analytic"
  | "symbolic"
  | "automatic-differentiation"
  | "numerical-derivatives"
  | "surface-sampling"
  | "mesh-approximation"
  | "vtk"
  | "cgal"
  | "composite";

export type SurfaceResultKind =
  | "surface-definition"
  | "surface-samples"
  | "differential-geometry"
  | "curvature-field"
  | "surface-probe"
  | "surface-curves"
  | "surface-features"
  | "chart-diagnostics"
  | "surface-integrals"
  | "surface-convergence"
  | "derived-surface-mesh"
  | "surface-comparison"
  | "surface-report"
  | (string & {});

export type SurfaceAnalysisDomain = "surface" | "point" | "curve" | "feature" | "chart" | "derived-mesh" | "mixed";

export type SurfaceAxisDomain = {
  min: number;
  max: number;
  periodic?: boolean;
  label?: string;
};

export type SurfaceDomain =
  | { kind: "parameter"; u: SurfaceAxisDomain; v: SurfaceAxisDomain }
  | { kind: "graph"; x: SurfaceAxisDomain; y: SurfaceAxisDomain }
  | { kind: "spatial-bounds"; min: readonly [number, number, number]; max: readonly [number, number, number] }
  | { kind: "mesh"; vertexCount: number; faceCount: number };

export type SurfaceSampling = {
  uSegments?: number;
  vSegments?: number;
  resolution?: number;
  adaptive?: boolean;
  tolerance?: number;
  maximumSamples?: number;
};

export type SurfaceUnits = {
  length: string;
  angle: "rad" | "deg";
  parameter?: string;
};

export type SurfaceOrientation = {
  convention: "parameter-cross" | "graph-up" | "gradient" | "mesh-winding" | "source-defined";
  sign: 1 | -1;
  description: string;
};

export type SurfaceIdentity = AnalysisIdentity & {
  surfaceId: string;
  surfaceRevision: number;
  representation: SurfaceRepresentation;
};

export type SurfaceDefinitionSource = {
  familyId: string;
  expressions?: Readonly<Record<string, string>>;
  settings?: Readonly<Record<string, number | string | boolean | null>>;
  sourceIds?: readonly string[];
  meshId?: string;
};

export type CanonicalSurfaceDefinition = {
  version: 1;
  fingerprint: string;
  identity: SurfaceIdentity;
  representation: SurfaceRepresentation;
  domain: SurfaceDomain;
  sampling: SurfaceSampling;
  units: SurfaceUnits;
  orientation: SurfaceOrientation;
  source: SurfaceDefinitionSource;
  warnings: string[];
};

export type SurfacePointwisePayload = {
  kind: "pointwise";
  parameter?: readonly [number, number];
  position: readonly [number, number, number];
  normal?: readonly [number, number, number];
  tangentBasis?: readonly [readonly [number, number, number], readonly [number, number, number]];
  firstFundamentalForm?: readonly [number, number, number];
  secondFundamentalForm?: readonly [number, number, number];
  gaussianCurvature?: number;
  meanCurvature?: number;
  principalCurvatures?: readonly [number, number];
  principalDirections?: readonly [readonly [number, number, number], readonly [number, number, number]];
  valid: boolean;
};

export type SurfaceProbeDomainCoordinate =
  | { kind: "uv"; u: number; v: number }
  | { kind: "xy"; x: number; y: number }
  | { kind: "mesh"; vertexIndex?: number; faceIndex?: number; meshKey?: string }
  | { kind: "world" };

export type SurfaceLocalProbePayload = {
  kind: "local-probe";
  probeId: string;
  domainCoordinate: SurfaceProbeDomainCoordinate;
  position: readonly [number, number, number];
  normal: readonly [number, number, number] | null;
  tangentBasis: readonly [readonly [number, number, number], readonly [number, number, number]] | null;
  firstFundamentalForm: readonly [number, number, number] | null;
  secondFundamentalForm: readonly [number, number, number] | null;
  gaussianCurvature: number | null;
  meanCurvature: number | null;
  principalCurvatures: readonly [number, number] | null;
  principalDirections: readonly [readonly [number, number, number], readonly [number, number, number]] | null;
  shapeIndex: number | null;
  curvedness: number | null;
  classification: SurfaceCurvatureClass;
  normalCurvature: {
    angleDeg: number;
    value: number | null;
    formula: string;
    direction: readonly [number, number, number] | null;
  };
  mapping: { sampleIndex?: number; vertexIndex?: number; faceIndex?: number; meshKey?: string };
  evidence: { tangentPlane: boolean; normal: boolean; principalAxes: boolean; normalSection: boolean; osculatingCircle: boolean };
  missing: Readonly<Record<string, string>>;
  valid: boolean;
};

export type SurfaceFieldPayload = {
  kind: "scalar-field" | "vector-field" | "tensor-field";
  quantity: string;
  domain: "sample" | "parameter" | "vertex" | "face";
  values: Float32Array | Float64Array | Int32Array | Uint32Array;
  validMask?: Uint8Array;
  components: number;
  unit: string;
};

export type SurfaceCurvePayload = {
  kind: "curves";
  curveKind: string;
  polylines: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>>;
  parameters?: ReadonlyArray<ReadonlyArray<readonly [number, number]>>;
};

export type SurfaceFeaturePayload = {
  kind: "features";
  featureKind: string;
  points: ReadonlyArray<readonly [number, number, number]>;
  confidence?: Float32Array;
};

export type SurfaceCurveLayerKind = "geodesic" | "principal-k1" | "principal-k2" | "asymptotic" | "level";
export type SurfaceFeatureLayerKind = "ridge" | "valley" | "umbilic" | "parabolic" | "critical-point" | "representation-singularity";
export type SurfaceLayerState = "ready" | "empty" | "unavailable";
export type SurfaceLayerSelectionSource = {
  kind: "picked-point" | "selected-vertex" | "selected-point" | "selection-set" | "parameters" | "automatic";
  references: readonly string[];
};
export type SurfaceLayerPolicy = {
  confidenceMinimum: number;
  stopping: string;
  branchPolicy: string;
  periodicDomain: boolean;
  boundaryBehavior: string;
  singularBehavior: string;
};
export type SurfaceCurveResultLayer = {
  layerId: string;
  identity: SurfaceIdentity;
  layerKind: SurfaceCurveLayerKind;
  label: string;
  state: SurfaceLayerState;
  visible: boolean;
  selected: boolean;
  method: SurfaceAnalysisMethod;
  parameters: AnalysisParameters;
  selectionSource: SurfaceLayerSelectionSource;
  policy: SurfaceLayerPolicy;
  polylines: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>>;
  parameterPolylines?: ReadonlyArray<ReadonlyArray<readonly [number, number]>>;
  statistics: { curveCount: number; pointCount: number; totalLength: number; minimumLength: number | null; maximumLength: number | null };
  warnings: readonly string[];
};
export type SurfaceFeatureResultLayer = {
  layerId: string;
  identity: SurfaceIdentity;
  layerKind: SurfaceFeatureLayerKind;
  label: string;
  state: SurfaceLayerState;
  visible: boolean;
  selected: boolean;
  method: SurfaceAnalysisMethod;
  parameters: AnalysisParameters;
  selectionSource: SurfaceLayerSelectionSource;
  policy: SurfaceLayerPolicy;
  points: ReadonlyArray<readonly [number, number, number]>;
  polylines: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>>;
  confidence: Float32Array;
  statistics: { pointCount: number; curveCount: number; curvePointCount: number; meanConfidence: number | null };
  warnings: readonly string[];
};
export type SurfaceCurveLayersPayload = { kind: "curve-layers"; layers: readonly SurfaceCurveResultLayer[] };
export type SurfaceFeatureLayersPayload = { kind: "feature-layers"; layers: readonly SurfaceFeatureResultLayer[] };

export type SurfaceChartPayload = {
  kind: "chart";
  chartId: string;
  sampleCount: number;
  parameterCoordinates: Float64Array;
  positions: Float64Array;
  domain: {
    u: SurfaceAxisDomain;
    v: SurfaceAxisDomain;
    boundaryKinds: readonly ("domain" | "trim")[];
    periodicSeams: readonly ("u" | "v")[];
  };
  jacobianRank: Uint8Array;
  orientationSign: Int8Array;
  metricDeterminant: Float64Array;
  areaScale: Float64Array;
  areaDistortion: Float64Array;
  angleDistortion: Float64Array;
  validityMask: Uint8Array;
  degeneracyMask: Uint8Array;
  nearDegeneracyMask: Uint8Array;
  orientationFlipMask: Uint8Array;
  thresholds: { determinant: number; nearDeterminant: number };
  references: {
    area: string;
    angle: string;
    areaScaleMedian: number | null;
  };
  statistics: Readonly<Record<"metricDeterminant" | "areaScale" | "areaDistortion" | "angleDistortion", { min: number; max: number; mean: number; count: number } | null>>;
  regions: {
    invalid: Uint32Array;
    degenerate: Uint32Array;
    nearDegenerate: Uint32Array;
    orientationFlip: Uint32Array;
  };
  overlays: ReadonlyArray<{
    kind: "boundary" | "seam" | "orientation-flip" | "degenerate";
    label: string;
    visible: boolean;
    parameterPolylines: ReadonlyArray<ReadonlyArray<readonly [number, number]>>;
    surfacePolylines: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>>;
    sampleIndices: Uint32Array;
  }>;
  atlas: {
    version: 1;
    charts: ReadonlyArray<{ chartId: string; domain: { u: SurfaceAxisDomain; v: SurfaceAxisDomain } }>;
    overlaps: ReadonlyArray<{ fromChartId: string; toChartId: string; transition: string; validity: "defined" | "partial" | "unavailable" }>;
  };
  quantity?: string;
  values?: Float32Array | Float64Array;
  invalidRegions: ReadonlyArray<ReadonlyArray<readonly [number, number]>>;
};

export type SurfaceDerivedMeshPayload = {
  kind: "derived-mesh";
  identity: DerivedSurfaceMeshIdentity;
  meshId: string;
  sourceSurfaceId: string;
  sourceRevision: number;
  live: boolean;
  vertexCount: number;
  faceCount: number;
  correspondenceId: string;
  correspondence: DerivedSurfaceMeshCorrespondence;
  warnings: readonly string[];
};

export type DerivedSurfaceMeshState = "live-current" | "frozen-snapshot" | "robust-variant" | "detached" | "stale";
export type DerivedSurfaceMeshIdentity = {
  version: 1;
  meshId: string;
  meshRevision: number;
  source: SurfaceIdentity;
  sourceRepresentation: SurfaceRepresentation;
  tessellation: {
    method: string;
    settings: Readonly<Record<string, number | string | boolean | null>>;
  };
  backend: { id: string; version?: string };
  createdAt: number;
  state: DerivedSurfaceMeshState;
  staleReason?: string;
};
export type DerivedSurfaceMeshCorrespondence = {
  correspondenceId: string;
  kind: "parameter" | "implicit-projection" | "nearest-surface" | "unavailable";
  state: "complete" | "partial" | "unavailable";
  sourceSampleIndices?: Uint32Array;
  parameterCoordinates?: Float64Array;
  residuals?: Float32Array;
  sourceCells?: Int32Array;
  confidence?: Float32Array;
  mappedVertexCount: number;
  vertexCount: number;
  meanConfidence: number | null;
  explanation: string;
};

export type SurfaceDifferentialFieldPayload = {
  kind: "differential";
  sampleCount: number;
  parameters: Float64Array;
  positions: Float64Array;
  firstDerivatives: Float64Array;
  secondDerivatives: Float64Array;
  normals: Float64Array;
  firstFundamentalForms: Float64Array;
  secondFundamentalForms: Float64Array;
  shapeOperators: Float64Array;
  gaussianCurvature: Float64Array;
  meanCurvature: Float64Array;
  principalCurvatures: Float64Array;
  principalDirections: Float64Array;
  validityMask: Uint8Array;
  uncertaintyMask: Uint8Array;
  boundaryMask: Uint8Array;
  degeneracyMask: Uint8Array;
  singularityMask: Uint8Array;
  umbilicMask: Uint8Array;
};

export type SurfaceCurvatureClass = "invalid" | "flat" | "elliptic" | "hyperbolic" | "parabolic" | "umbilic";

export type SurfaceCurvatureStatistics = {
  min: number;
  max: number;
  mean: number;
  rms: number;
  std: number;
  median: number;
  p05: number;
  p25: number;
  p75: number;
  p95: number;
  count: number;
  minIndex: number;
  maxIndex: number;
  histogram: AnalysisHistogramBin[];
};

export type SurfaceCurvatureFieldPayload = {
  kind: "curvature";
  sampleCount: number;
  parameters: Float64Array;
  positions: Float64Array;
  gaussianCurvature: Float64Array;
  meanCurvature: Float64Array;
  principalCurvatures: Float64Array;
  principalDirections: Float64Array;
  shapeIndex: Float64Array;
  curvedness: Float64Array;
  classificationCodes: Uint8Array;
  classificationLabels: readonly SurfaceCurvatureClass[];
  classificationCounts: Readonly<Record<SurfaceCurvatureClass, number>>;
  regions: ReadonlyArray<{ classification: SurfaceCurvatureClass; indices: Uint32Array }>;
  validityMask: Uint8Array;
  uncertaintyMask: Uint8Array;
  directionValidityMask: Uint8Array;
  validDomainCount: number;
  units: Readonly<Record<"K" | "H" | "k1" | "k2" | "shapeIndex" | "curvedness" | "d1" | "d2", string>>;
  statistics: Readonly<Record<"K" | "H" | "k1" | "k2" | "shapeIndex" | "curvedness", SurfaceCurvatureStatistics | null>>;
  display: AnalysisPaletteRangeMetadata;
};

export type SurfaceIntegralMeasure = { value: number | null; coveredArea: number; status: "sampled" | "partial" | "unavailable"; reason: string };
export type SurfaceIntegralPayload = {
  kind: "integrals";
  sampleCount: number;
  cellCount: number;
  coveredCellCount: number;
  areaWeights: Float64Array;
  area: SurfaceIntegralMeasure;
  gaussian: SurfaceIntegralMeasure;
  mean: SurfaceIntegralMeasure;
  selected: { sampleCount: number; area: SurfaceIntegralMeasure; gaussian: SurfaceIntegralMeasure; mean: SurfaceIntegralMeasure } | null;
  gaussBonnet: { status: "sampled" | "unavailable"; eulerCharacteristic: number | null; expected: number | null; residual: number | null; reason: string };
  qualification: string;
};

export type SurfaceConvergenceQuantity = "area" | "gaussian" | "mean" | "meshArea";
export type SurfaceFluxField = Readonly<Record<"x" | "y" | "z", string>>;
export type SurfaceConvergenceRow = {
  resolution: number;
  measured: Record<SurfaceConvergenceQuantity, number | null>;
  change: Record<SurfaceConvergenceQuantity, number | null>;
  coverage: { requested: number; chart: number | null; curvature: number | null; mesh: number | null };
  meshTriangles: number;
  chartMeshDifference: number | null;
  signedMeshVolume?: number | null;
  flux?: { value: number | null; covered: number };
};
export type SurfaceTorusPatchGaussBonnet =
  | { status: "unavailable"; reason: "periodic-span" }
  | {
    status: "measured";
    eulerCharacteristic: 1;
    expected: number;
    /** Signed boundary integrals in positive chart-boundary order. */
    edgeTerms: { vMin: number; uEnd: number; vMax: number; uStart: number };
    cornerTurns: [number, number, number, number];
    /** One residual per convergence row, with null for incomplete curvature coverage. */
    residuals: Array<number | null>;
  };
export type SurfaceConvergenceOffsetQualification = "offset-checked" | "offset-disagreement" | "offset-incomplete";
export type SurfaceConvergencePayload = {
  kind: "convergence";
  scope: "whole" | "selection" | "chart-bounds";
  /** The measured rectangle, unwrapped for a seam crossing, otherwise the source domain. */
  domain: CanonicalSurfaceDefinition["domain"];
  seam?: { axis: "u" | "v"; start: number; end: number; period: number };
  patchGaussBonnet?: SurfaceTorusPatchGaussBonnet;
  torusVolumeReference?: number;
  areaQualification?: SurfaceConvergenceOffsetQualification;
  fluxField?: SurfaceFluxField;
  fluxQualification?: SurfaceConvergenceOffsetQualification;
  footprint: { parameterCoordinates: Float64Array; selected: Uint8Array } | null;
  method: "chart-midpoint" | "implicit-isosurface";
  rows: SurfaceConvergenceRow[];
  reference: { area: number; gaussian: number; label: string } | null;
  notes: string[];
};

export type SurfaceReportPayload = {
  kind: "report";
  schema: "math3d.surface-report/v1";
  sections: ReadonlyArray<{ kind: SurfaceResultKind; status: "current" | "historical" | "unavailable"; method: string | null; sourceRevision: number | null }>;
  recordedSections: number;
  omittedSections: number;
};

export type SurfaceAnalysisPayload = {
  version: 1;
  surfaceId: string;
  surfaceRevision: number;
  representation: SurfaceRepresentation;
  method: SurfaceAnalysisMethod;
  units: SurfaceUnits;
  orientation: SurfaceOrientation;
  warnings: string[];
  data:
    | SurfacePointwisePayload
    | SurfaceLocalProbePayload
    | SurfaceFieldPayload
    | SurfaceCurvePayload
    | SurfaceFeaturePayload
    | SurfaceCurveLayersPayload
    | SurfaceFeatureLayersPayload
    | SurfaceChartPayload
    | SurfaceDerivedMeshPayload
    | SurfaceDifferentialFieldPayload
    | SurfaceCurvatureFieldPayload
    | SurfaceIntegralPayload
    | SurfaceConvergencePayload
    | SurfaceReportPayload
    | { kind: "summary"; values: Readonly<Record<string, number | string | boolean | null>> };
};

export type SurfaceAnalysisRequest = {
  version: 1;
  requestId: string;
  kind: SurfaceResultKind;
  variant: string;
  identity: SurfaceIdentity;
  domain: SurfaceAnalysisDomain;
  method: SurfaceAnalysisMethod;
  parameters: AnalysisParameters;
  requestedOutputs: readonly string[];
};

export type SurfaceResultInspection = {
  resultKind: SurfaceResultKind;
  state: AnalysisResultState;
  surfaceId: string;
  surfaceRevision: number;
  representation: SurfaceRepresentation;
  method: SurfaceAnalysisMethod | "unknown";
  units: SurfaceUnits | null;
  warnings: readonly string[];
  dependencyStates: ReadonlyArray<{ kind: SurfaceResultKind; state: AnalysisResultState; resultVersion?: number }>;
};

export type SurfaceAdapterInput = {
  id: string;
  revision: number;
  label: string;
  sourceRevision?: string;
  domain: SurfaceDomain;
  sampling?: SurfaceSampling;
  units?: Partial<SurfaceUnits>;
  orientation?: Partial<SurfaceOrientation> & Pick<SurfaceOrientation, "convention">;
  warnings?: readonly string[];
} & (
  | { representation: "explicit"; formula: string }
  | { representation: "implicit"; formula: string; isoValue?: number }
  | { representation: "parametric"; expressions: { x: string; y: string; z: string }; familyId?: string; settings?: Readonly<Record<string, number | string | boolean | null>> }
  | { representation: "spline"; familyId: "bezier" | "b-spline" | "nurbs" | string; settings: Readonly<Record<string, number | string | boolean | null>> }
  | { representation: "constructed"; familyId: string; sourceIds: readonly string[]; settings?: Readonly<Record<string, number | string | boolean | null>> }
  | { representation: "weierstrass"; gExpression: string; phiExpression: string; settings?: Readonly<Record<string, number | string | boolean | null>> }
  | { representation: "mesh-backed"; meshId: string; sourceLabel?: string }
);
