/// <reference types="vite/client" />
export {};

declare global {
  type PresetKind = "graph" | "implicit" | "param";

  type SurfacePresetRecord = {
    id: string;
    kind: PresetKind;
    label: string;

    // graph / implicit
    expr?: string;

    // param
    xExpr?: string;
    yExpr?: string;
    zExpr?: string;

    createdAt: number;
    updatedAt: number;
  };

  type CgalMeshRequest = {
    jobId: string;
    f: string;
    iso: number;
    domain: { min: [number, number, number]; max: [number, number, number] };
    quality: { target_edge: number; radiusBound?: number };
    scalars?: string[];
    verbose?: boolean;
    preflightSamples?: number;
  };

  type CgalMeshResponse =
    | { ok: true; positions: number[]; indices: number[]; scalars?: { name: string; values: number[] }[] }
    | { ok: false; error: string };

  type CgalValidateMeshRequest = {
    jobId: string;
    positions: ArrayBuffer | ArrayBufferView;
    indices: ArrayBuffer | ArrayBufferView;
    options?: {
      selfIntersectionSampleLimit?: number;
    };
  };

  type CgalValidateMeshResponse =
    | {
        ok: true;
        vertexCount: number;
        faceCount: number;
        edgeCount: number;
        componentCount: number;
        boundaryEdgeCount: number;
        nonManifoldEdgeCount: number;
        invalidFaceCount: number;
        degenerateFaceCount: number;
        duplicateFaceCount: number;
        watertight: boolean;
        manifold: boolean;
        oriented: boolean;
        selfIntersection: {
          checked: boolean;
          suspectedPairs: number;
          sampledFaces: number;
          truncated: boolean;
          complete?: boolean;
          method?: string;
        };
        diagnostics: string[];
        warnings: string[];
      }
    | { ok: false; error: string };

  type CgalRepairMeshRequest = {
    jobId: string;
    positions: ArrayBuffer | ArrayBufferView;
    indices: ArrayBuffer | ArrayBufferView;
    options?: {
      orientFaces?: boolean;
      removeDegenerateFaces?: boolean;
      removeDuplicateFaces?: boolean;
      compactVertices?: boolean;
      fillSmallHoles?: boolean;
      maxHoleEdges?: number;
    };
  };

  type CgalRepairSummary = {
    inputVertices: number;
    inputFaces: number;
    outputVertices: number;
    outputFaces: number;
    removedInvalidFaces: number;
    removedDegenerateFaces: number;
    removedDuplicateFaces: number;
    removedUnusedVertices: number;
    orientedComponents: number;
    filledHoles: number;
    diagnostics: string[];
    warnings: string[];
  };

  type CgalRepairMeshResponse =
    | {
        ok: true;
        positions: ArrayBuffer | ArrayBufferView;
        indices: ArrayBuffer | ArrayBufferView;
        normals?: ArrayBuffer | ArrayBufferView;
        vertexCount: number;
        triCount: number;
        repair: CgalRepairSummary;
      }
    | { ok: false; error: string };

  type CgalRemeshMeshRequest = {
    jobId: string;
    positions: ArrayBuffer | ArrayBufferView;
    indices: ArrayBuffer | ArrayBufferView;
    options?: {
      targetEdgeLength?: number;
      iterations?: number;
      preserveSharpEdges?: boolean;
      smoothIterations?: number;
    };
  };

  type CgalRemeshSummary = {
    inputVertices: number;
    inputFaces: number;
    outputVertices: number;
    outputFaces: number;
    targetEdgeLength: number;
    iterations: number;
    splitEdges: number;
    smoothedVertices: number;
    preservedVertices: number;
    diagnostics: string[];
    warnings: string[];
  };

  type CgalRemeshMeshResponse =
    | {
        ok: true;
        positions: ArrayBuffer | ArrayBufferView;
        indices: ArrayBuffer | ArrayBufferView;
        normals?: ArrayBuffer | ArrayBufferView;
        vertexCount: number;
        triCount: number;
        remesh: CgalRemeshSummary;
      }
    | { ok: false; error: string };

  type CgalBooleanOperation = "union" | "difference" | "intersection";
  type CgalBooleanMeshRequest = {
    jobId: string;
    positionsA: ArrayBuffer | ArrayBufferView;
    indicesA: ArrayBuffer | ArrayBufferView;
    positionsB: ArrayBuffer | ArrayBufferView;
    indicesB: ArrayBuffer | ArrayBufferView;
    operation: CgalBooleanOperation;
    options?: {
      computeNormals?: boolean;
      allowVtkFallback?: boolean;
    };
  };

  type CgalBooleanSummary = {
    operation: CgalBooleanOperation;
    kernel: "native-cgal" | "vtk-validated";
    inputAFaces: number;
    inputBFaces: number;
    outputFaces: number;
    diagnostics: string[];
    warnings: string[];
  };

  type CgalBooleanMeshResponse =
    | {
        ok: true;
        positions: ArrayBuffer | ArrayBufferView;
        indices: ArrayBuffer | ArrayBufferView;
        normals?: ArrayBuffer | ArrayBufferView;
        vertexCount: number;
        triCount: number;
        boolean: CgalBooleanSummary;
      }
    | { ok: false; error: string };

  type GeodesicHeatRequest = {
    jobId: string;
    mesh: { V: number[][]; F: number[][] };
    source: { face: number; bary: [number, number, number] };
    target: { face: number; bary: [number, number, number] };
    options?: {
      t_factor?: number;
      step_factor?: number;
      max_steps?: number;
      stop_eps?: number;
      return_phi?: boolean;
    };
  };

  type GeodesicHeatResponse =
    | { ok: true; polyline: number[][]; length: number; phi_vertex?: number[] }
    | { ok: false; error: string };

  type GeodesicSurfacePathRequest = {
    jobId: string;
    mesh: { V: number[][]; F: number[][] };
    sources: Array<{
      face: number;
      bary: [number, number, number];
      vertex?: number;
      sourceKind?: "selected-vertex" | "selected-point" | "selection-set";
    }>;
    target: { face: number; bary: [number, number, number]; vertex?: number };
  };

  type VtkMeshRequest = {
    jobId: string;
    positions: ArrayBuffer | ArrayBufferView;
    indices: ArrayBuffer | ArrayBufferView;
    options?: {
      targetReduction?: number;
      targetFaces?: number;
      iterations?: number;
      passband?: number;
      computeNormals?: boolean;
    };
  };
  type VtkBooleanOperation = "union" | "difference" | "intersection" | "imprint";
  type VtkBooleanRequest = {
    jobId: string;
    positionsA: ArrayBuffer | ArrayBufferView;
    indicesA: ArrayBuffer | ArrayBufferView;
    positionsB: ArrayBuffer | ArrayBufferView;
    indicesB: ArrayBuffer | ArrayBufferView;
    operation: VtkBooleanOperation;
    options?: {
      computeNormals?: boolean;
      curveRadius?: number;
    };
  };

  type VtkMeshResponse =
    | {
        ok: true;
        positions: ArrayBuffer | ArrayBufferView;
        indices: ArrayBuffer | ArrayBufferView;
        normals?: ArrayBuffer | ArrayBufferView;
        vertexCount: number;
        triCount: number;
      }
    | { ok: false; error: string };

  type VtkPreviewRequest = {
    jobId: string;
    expr: string;
    iso: number;
    domain: { min: [number, number, number]; max: [number, number, number] };
    resolution: number;
    targetFaces?: number;
    targetReduction?: number;
  };

  type VtkVolumeSliceRequest = {
    jobId: string;
    dims: [number, number, number];
    scalars: ArrayBuffer | ArrayBufferView;
    axis?: "x" | "y" | "z";
    index?: number;
    spacing?: [number, number, number];
    origin?: [number, number, number];
    plane?: {
      center: [number, number, number];
      normal: [number, number, number];
      u: [number, number, number];
      v: [number, number, number];
      width: number;
      height: number;
      resolution?: [number, number];
    };
    window?: { low: number; high: number };
  };

  type VtkVolumeSliceResponse =
    | {
        ok: true;
        data: ArrayBuffer | ArrayBufferView;
        width: number;
        height: number;
        format: "rgba8";
        min?: number;
        max?: number;
      }
    | { ok: false; error: string };

  type VtkVolumeIsosurfaceRequest = {
    jobId: string;
    dims: [number, number, number];
    scalars: ArrayBuffer | ArrayBufferView;
    iso: number;
    spacing?: [number, number, number];
    origin?: [number, number, number];
  };

  type VtkVolumeIsosurfaceResponse =
    | {
        ok: true;
        positions: ArrayBuffer | ArrayBufferView;
        indices: ArrayBuffer | ArrayBufferView;
        normals?: ArrayBuffer | ArrayBufferView;
        vertexCount: number;
        triCount: number;
      }
    | { ok: false; error: string };

  type VtkVolumeDistanceRequest = {
    jobId: string;
    dims: [number, number, number];
    positions: ArrayBuffer | ArrayBufferView;
    indices: ArrayBuffer | ArrayBufferView;
    spacing?: [number, number, number];
    origin?: [number, number, number];
    signed?: boolean;
    windingNumber?: boolean;
  };

  type VtkVolumeDistanceResponse =
    | {
        ok: true;
        scalars: ArrayBuffer | ArrayBufferView;
        dims: [number, number, number];
      }
    | { ok: false; error: string };

  type VtkVolumeStreamlinesRequest = {
    jobId: string;
    dims: [number, number, number];
    vectors: ArrayBuffer | ArrayBufferView;
    spacing?: [number, number, number];
    origin?: [number, number, number];
    seeds: [number, number, number][];
    stepSize?: number;
    maxSteps?: number;
    maxLength?: number;
  };

  type VtkVolumeStreamlinesResponse =
    | { ok: true; lines: number[][][] }
    | { ok: false; error: string };

  type AppCaptureScreenshotRequest = {
    target: "scene" | "window";
    rect?: { x: number; y: number; width: number; height: number };
  };

  type AppCaptureScreenshotResponse =
    | { ok: true; path: string; folder: string }
    | { ok: false; error: string };
  type AppCaptureListRequest = {
    limit?: number;
  };
  type AppCaptureListResponse =
    | { ok: true; folder: string; paths: string[] }
    | { ok: false; error: string };

  type MeshBenchmarkCategory = "basic" | "standard" | "mathematical" | "problematic" | "stress" | "libigl";
  type MeshBenchmarkTestKind = "import" | "topology" | "boundary" | "selection" | "analysis" | "performance";
  type MeshBenchmarkExpectedMetrics = {
    boundaryEdges?: number;
    boundaryLoops?: number;
    closed?: boolean;
    components?: number;
    degenerateFacesAtLeast?: number;
    edges?: number;
    eulerCharacteristic?: number;
    faces?: number;
    genus?: number;
    nonManifoldEdges?: number;
    orientationConsistent?: boolean;
    selfIntersectionPairsAtLeast?: number;
    vertices?: number;
  };
  type MeshBenchmarkExpected = {
    computedReference?: MeshBenchmarkExpectedMetrics & { closedByEdgeIncidence?: boolean };
    expected?: MeshBenchmarkExpectedMetrics;
    expectedAfterSpatialWeld?: MeshBenchmarkExpectedMetrics & { uniqueVertices?: number };
    file?: string;
    generated?: boolean;
    purpose?: string;
    rawTriangleCornerCount?: number;
  };
  type MeshBenchmarkModelRecord = {
    id: string;
    label: string;
    category: MeshBenchmarkCategory;
    relativePath: string;
    fileName: string;
    tests: MeshBenchmarkTestKind[];
    expected?: MeshBenchmarkExpected;
  };
  type MeshBenchmarkListResponse =
    | { ok: true; entries: MeshBenchmarkModelRecord[] }
    | { ok: false; error: string };
  type MeshBenchmarkLoadResponse =
    | { ok: true; entry: MeshBenchmarkModelRecord; bytes: Uint8Array }
    | { ok: false; error: string };
  type MeshBenchmarkMatchResponse =
    | { ok: true; entry: MeshBenchmarkModelRecord | null }
    | { ok: false; error: string };
  type MeshFileDialogEntry = {
    fileName: string;
    bytes: Uint8Array;
  };
  type MeshFileOpenResponse =
    | { ok: true; canceled: false; files: MeshFileDialogEntry[] }
    | { ok: false; canceled: true }
    | { ok: false; canceled: false; error: string };
  type VolumeFileSaveRequest = {
    suggestedName: string;
    artifacts: { fileName: string; bytes: Uint8Array }[];
  };
  type VolumeFileSaveResponse =
    | { ok: true; canceled: false; paths: string[] }
    | { ok: false; canceled: true }
    | { ok: false; canceled: false; error: string };
  type VolumeFileOpenResponse = MeshFileOpenResponse;

  type TopologyDocumentSaveRequest = {
    suggestedName?: string;
    defaultPath?: string;
    content: string;
  };

  type TopologyDocumentSaveResponse =
    | { ok: true; canceled: false; path: string }
    | { ok: false; canceled: true }
    | { ok: false; canceled: false; error: string };

  type TopologyDocumentOpenResponse =
    | { ok: true; canceled: false; path: string; content: string }
    | { ok: false; canceled: true }
    | { ok: false; canceled: false; error: string };

  type AppWindowStatePacket = {
    reason?: string;
    maximized: boolean;
    fullscreen: boolean;
    bounds?: { x: number; y: number; width: number; height: number };
  };

  type PythonWorkerFailureCategory =
    | "worker-missing"
    | "startup-crash"
    | "dependency-load-failure"
    | "operation-timeout"
    | "unknown";

  type PythonWorkerDiagnosticsError = {
    category: PythonWorkerFailureCategory;
    code: string;
    message: string;
    detail: string;
    context: string;
    fatal: boolean;
    at: number;
  };

  type PythonWorkerDiagnosticsSnapshot = {
    startupChecked: boolean;
    available: boolean;
    statusMessage: string;
    backend?: "python-script" | "bundled-exe";
    version?: string;
    protocol?: string;
    command?: string;
    args?: string[];
    logPath: string;
    lastCheckAt: number;
    lastError?: PythonWorkerDiagnosticsError;
    restartFailuresInWindow?: number;
    restartRetryAfter?: number | null;
    admission?: { active: number; queued: number; queuedBytes: number };
  };

  type OctaveHealthResponse = {
    status: string;
    engine: string;
    available: boolean;
  };

  type OctaveEigResponse = {
    ok: boolean;
    engine: string;
    inputShape: [number, number];
    eigenvalues: number[];
    eigenvectors: number[][];
    elapsedMs: number;
    error?: string;
  };

  type OctaveSolveResponse = {
    ok: boolean;
    engine: string;
    inputShape: [number, number];
    solution: number[];
    residualNorm: number;
    elapsedMs: number;
    error?: string;
  };

  type SageOperation =
    | "sage.symbolic.simplify"
    | "sage.symbolic.factor"
    | "sage.symbolic.expand"
    | "sage.symbolic.solve"
    | "sage.symbolic.gradient"
    | "sage.symbolic.hessian"
    | "sage.symbolic.singularities"
    | "sage.matrix.eigen_exact"
    | "sage.matrix.charpoly"
    | "sage.matrix.linear_dossier"
    | "sage.matrix.integer_forms"
    | "sage.polynomial.roots_exact"
    | "sage.polynomial.factor"
    | "sage.polynomial.dossier"
    | "sage.galois.analyze"
    | "sage.group.dossier"
    | "sage.group.actionCharacters"
    | "sage.module.invariantFactors"
    | "sage.chain.homology"
    | "sage.finiteField.explore"
    | "sage.numberTheory.padic"
    | "sage.numberField.localExtensions"
    | "sage.ellipticCurve.dossier"
    | "sage.groebner.compute"
    | "sage.ideal.groebner"
    | "sage.ideal.eliminate"
    | "sage.ideal.membership"
    | "sage.ideal.quotientDimension"
    | "sage.ideal.syzygies"
    | "sage.ideal.hilbertSeries"
    | "sage.ideal.radical"
    | "sage.ideal.primaryDecomposition"
    | "sage.ideal.hilbertPolynomial"
    | "sage.numberTheory.gcd"
    | "sage.numberTheory.modInverse"
    | "sage.numberField.elementDossier"
    | "sage.numberField.primeDecomposition"
    | "sage.topology.integer_homology"
    | "sage.complex.analyze"
    | "sage.algebra.reconstruct"
    | "sage.algebra.inspectDomains";

  type SageHealthResponse = {
    status: string;
    engine: string;
    engineVersion?: string;
    available: boolean;
    operations: SageOperation[];
    limits?: { maxInputBytes: number; maxConcurrent: number; maxRequestsPerMinute: number; timeoutMs: number };
  };

  type SageRunRequest = {
    operation: SageOperation;
    params: Record<string, unknown>;
    jobId?: string;
    backend?: "local" | "docker" | "private";
  };

  type SageRunResponse = {
    engine: string;
    operation: SageOperation | string;
    success: boolean;
    latex: string;
    result: Record<string, unknown>;
    warnings: string[];
    errorCode?: string;
    elapsedMs?: number;
    error?: string;
  };

  type ComputeEngineId = "sage" | "octave";
  type ComputeEngineAction = "install" | "start" | "stop" | "update" | "logs" | "reset";

  type ComputeEngineSnapshot = {
    native: {
      label: "Native Math3D";
      installed: true;
      statusText: string;
    };
    docker: {
      cliAvailable: boolean;
      dockerAvailable: boolean;
      composeAvailable: boolean;
      command?: string;
      clientVersion?: string;
      dockerVersion?: string;
      composeVersion?: string;
      error?: string;
    };
    engines: Array<{
      id: ComputeEngineId;
      label: string;
      installed: boolean;
      running: boolean;
      healthy: boolean;
      statusText: string;
      containerName: string;
      healthUrl: string;
      version?: string;
      lastError?: string;
    }>;
    checkedAt: number;
  };

  type ComputeEngineActionResult = {
    ok: boolean;
    engineId: ComputeEngineId;
    action: ComputeEngineAction;
    stdout?: string;
    stderr?: string;
    error?: string;
    snapshot: ComputeEngineSnapshot;
  };

  interface Window {
    graphReportPdf?: { render: (html: string, save?: boolean) => Promise<{ bytes: Uint8Array; saved: boolean; cancelled: boolean }> };
    curveReportPdf?: { render: (html: string, save?: boolean) => Promise<{ bytes: Uint8Array; saved: boolean; cancelled: boolean }> };
    meshReportPdf?: { render: (html: string, save?: boolean) => Promise<{ bytes: Uint8Array; saved: boolean; cancelled: boolean }> };
    projectDurability?: {
      write: (snapshot: { id: string; savedAt: number; projectBytes: string; libraryBytes: string; activate: boolean }) => void;
      read: () => { id: string; savedAt: number; projectBytes: string; libraryBytes: string; activate: boolean }[];
      clearForTest?: () => void;
    };
    scientificScenes?: {
      openGraphDataset: () => Promise<{ ok: true; source: { manifestJson: string; fingerprint: string;
          locator: import("@math3d/core").Graph2DFieldLocator;
          datasets: ({ datasetId: string; component: string; values: number[]; shape?: never } |
            { datasetId: string; component: string; shape: [number, number] | [number, number, number]; values?: never })[] } } |
        { ok: false; canceled: true } | { ok: false; canceled: false; error: string }>;
      openGraphDatasetPreset: (id: "sincos" | "thermal" | "quadraticPotential" | "saddlePotential" |
        "gaussianBump" | "quadraticVolume" | "complexWave" | "complexWaveVolume" | "vortexFlow" | "vortexVolume" |
        "vortex80" | "burgersMeasured") =>
        ReturnType<NonNullable<Window["scientificScenes"]>["openGraphDataset"]>;
      openGraphDatasetReference: (request: { locator: import("@math3d/core").Graph2DFieldLocator; sceneFingerprint: string }) =>
        Promise<{ ok: true; source: Awaited<ReturnType<NonNullable<Window["scientificScenes"]>["openGraphDataset"]>> extends infer R ?
          R extends { ok: true; source: infer S } ? S : never : never } |
          { ok: false; status: "missing" | "changed" | "error"; error: string }>;
      checkGraphDatasetReference: (request: { locator: import("@math3d/core").Graph2DFieldLocator; sceneFingerprint: string; verifyResources?: true }) =>
        ReturnType<NonNullable<Window["scientificScenes"]>["openGraphDatasetReference"]>;
      chooseGraphDatasetRelink: () => Promise<{ ok: true; source: { manifestJson: string; fingerprint: string;
        locator: import("@math3d/core").Graph2DFieldLocator;
        datasets: { datasetId: string; component: string; shape: [number, number] | [number, number, number] }[] } } |
        { ok: false; canceled: true } | { ok: false; canceled: false; error: string }>;
      previewGraphSlice: (request: { fingerprint: string; datasetId: string; component?: string; varyingAxis: 0 | 1; fixedIndex: number }) =>
        Promise<{ fingerprint: string; datasetId: string; component: string; varyingAxis: 0 | 1; fixedIndex: number;
          shape: [number, number]; resourceSha256: string; sliceSha256: string; values: number[] }>;
      previewGraphVolumeLine: (request: { fingerprint: string; datasetId: string;
        normalAxis: 0 | 1 | 2; planeFixedIndex: number; varyingAxis: 0 | 1 | 2; fixedIndex: number }) =>
        Promise<{ fingerprint: string; datasetId: string; component: "scalar";
          shape: [number, number, number]; normalAxis: 0 | 1 | 2; planeFixedIndex: number;
          varyingAxis: 0 | 1 | 2; fixedIndex: number; resourceSha256: string;
          sliceSha256: string; values: number[] }>;
      previewGraphVectorVolumeLine: (request: { fingerprint: string; datasetId: string;
        components: [string, string, string]; component: string;
        normalAxis: 0 | 1 | 2; planeFixedIndex: number; varyingAxis: 0 | 1 | 2; fixedIndex: number }) =>
        Promise<{ fingerprint: string; datasetId: string; component: string;
          shape: [number, number, number]; normalAxis: 0 | 1 | 2; planeFixedIndex: number;
          varyingAxis: 0 | 1 | 2; fixedIndex: number; resourceSha256: string;
          sliceSha256: string; values: number[] }>;
      previewGraphComplexVolumeLines: (request: { fingerprint: string; datasetId: string;
        normalAxis: 0 | 1 | 2; planeFixedIndex: number; varyingAxis: 0 | 1 | 2; fixedIndex: number }) =>
        Promise<readonly [{ fingerprint: string; datasetId: string; component: "real";
          shape: [number, number, number]; normalAxis: 0 | 1 | 2; planeFixedIndex: number;
          varyingAxis: 0 | 1 | 2; fixedIndex: number; resourceSha256: string;
          sliceSha256: string; values: number[] }, { fingerprint: string; datasetId: string; component: "imaginary";
          shape: [number, number, number]; normalAxis: 0 | 1 | 2; planeFixedIndex: number;
          varyingAxis: 0 | 1 | 2; fixedIndex: number; resourceSha256: string;
          sliceSha256: string; values: number[] }]>;
      previewGraphPlane: (request: { fingerprint: string; datasetId: string; component: string;
        normalAxis: 0 | 1 | 2 | null; fixedIndex: number | null }) =>
        Promise<import("@math3d/core").Graph2DScientificPlane>;
      previewVectorPlane: (request: { fingerprint: string; datasetId: string;
        components: [string, string] }) =>
        Promise<[import("@math3d/core").Graph2DScientificPlane, import("@math3d/core").Graph2DScientificPlane]>;
      previewGraphVolume: (request: { fingerprint: string; datasetId: string; component: string }) =>
        Promise<import("@math3d/core").Graph2DScientificVolume>;
      previewVectorVolume: (request: { fingerprint: string; datasetId: string;
        components: [string, string, string]; sampleLimit?: number }) =>
        Promise<[import("@math3d/core").Graph2DScientificVolume,
          import("@math3d/core").Graph2DScientificVolume, import("@math3d/core").Graph2DScientificVolume]>;
      previewVectorSamples: (request: { fingerprint: string; datasetId: string;
        components: [string, string, string]; selection: import("@math3d/core").VectorField3DSparseSelection }) =>
        Promise<import("@math3d/core").VectorField3DSparseSamples>;
      previewVectorTile: (request: { fingerprint: string; datasetId: string;
        components: [string, string, string]; indices: [number, number, number] }) =>
        Promise<import("@math3d/core").VectorField3DVerifiedTile>;
      previewVectorTiles: (request: { fingerprint: string; datasetId: string;
        components: [string, string, string]; indicesBatch: [number, number, number][] }) =>
        Promise<import("@math3d/core").VectorField3DVerifiedTile[]>;
      closeGraphDataset: (fingerprint: string) => Promise<boolean>;
      openExample: () => Promise<import("./components/ScientificScenePreview").ScientificSceneOpenResponse>;
      openDirectory: () => Promise<import("./components/ScientificScenePreview").ScientificSceneOpenResponse>;
        openReference: (reference: { directory: string; sceneFingerprint: string }) => Promise<import("./components/ScientificScenePreview").ScientificSceneOpenResponse>;
        pickMatchingReference: (fingerprint: string) => Promise<
          { ok: true; reference: import("@math3d/core").ProjectScientificSceneReference } |
          { ok: false; canceled: true } | { ok: false; canceled: false; error: string }>;
      preparePublisher: (mode: "reference" | "custom") => Promise<
        { ok: true; sessionId: string; executable: string; script: string; spec: string; output: string;
          scriptSha256: string; specSha256: string; sourceHash: string; reference: boolean } |
        { ok: false; canceled: true } | { ok: false; canceled: false; error: string }>;
      runPublisher: (request: { sessionId: string; sourceHash: string; jobId: string }) =>
        Promise<import("./components/ScientificScenePreview").ScientificSceneOpenResponse>;
      cancelPublisher: (jobId: string) => Promise<boolean>;
      close: (fingerprint: string) => Promise<boolean>;
      sample: (request: { fingerprint: string; datasetId: string; sampleIndex: number }) => Promise<{
        fingerprint: string; sceneId: string; datasetId: string; sampleIndex: number; sampleId: string;
        grid: [number, number]; coordinates: [number, number]; coordinateUnits: [string, string];
        value: number; valueUnit: string;
      }>;
    };
    workspaceFiles?: {
      open: () => Promise<{ ok: true; canceled: false; content: string } |
        { ok: false; canceled: true } | { ok: false; canceled: false; error: string }>;
    };
    quantumScenes?: {
      pinProjectSources: (projectId: string, references: { directory: string; sceneFingerprint: string }[]) =>
        Promise<{ pinnedBlobs: number }>;
      openLatestFromLabBus: () => Promise<import("./components/QuantumScenePreview").QuantumSceneOpenResponse>;
      projectStudySample: (source: { directory: string; sceneFingerprint: string }, sourceObjectId: string,
        sourceSampleIndex: number, target: { directory: string; sceneFingerprint: string }, targetObjectId: string) =>
        Promise<{ axis: "ky"; value: number; unit: string; candidateCount: number;
          status: "outside" | "matched" | "ambiguous"; sampleIndex: number | null }>;
      timeFrames: (reference: { directory: string; sceneFingerprint: string }) => Promise<{
        frameId: string; index: number; time: number; unit: string; runId: string; resultSha256: string;
        tracks: { id: string; object?: string; xyz: number[] }[] }[]>;
      compare: (a: { directory: string; sceneFingerprint: string }, b: { directory: string; sceneFingerprint: string }, policy:"exact"|"linear-1d") =>
        Promise<{ status: "compatible" | "incompatible"; reasons: string[]; warnings: string[];
          metadataDiffs: { key: string; a: string | number | null; b: string | number | null }[];
          convergence: { quantity: "bulk gap"; gridA: [number, number]; gridB: [number, number];
            absoluteChange: number; status: "two-resolution-indicator" } | null;
          quantity: string | null; unit: string | null; samples: number; meanAbsolute: number | null;
          rootMeanSquare: number | null; maximumAbsolute: number | null; bulkGapDelta: number | null;
          alignment:"exact"|"linear-1d"|null;stateMatching:"unavailable" }>;
      consumeStudyLaunch: () => Promise<
        { ok: true; canceled: false; mode: "new" | "attach"; title: string; model: "qwz" | "hofstadter"; roles: string[]; runId: string; resultSha256: string;
          references: { format: "quantum-scene/v1" | "quantum-scene/v2"; title: string; directory: string; sceneFingerprint: string }[] } |
        { ok: false; canceled: true } | { ok: false; canceled: false; error: string }>;
      openStudyHandoff: () => Promise<
        { ok: true; canceled: false; mode: "new" | "attach"; title: string; model: "qwz" | "hofstadter"; roles: string[]; runId: string; resultSha256: string;
          references: { format: "quantum-scene/v1" | "quantum-scene/v2"; title: string; directory: string; sceneFingerprint: string }[] } |
        { ok: false; canceled: true } | { ok: false; canceled: false; error: string }>;
      theoryLabTargetStatus: () => Promise<{ state: "ready" | "unconfigured" | "invalid"; source: "saved" | "environment" | null;
        kind?: "installed" | "checkout"; path?: string; error?: string }>;
      configureTheoryLabTarget: (kind: "installed" | "checkout") => Promise<{ state: "ready" | "unconfigured" | "invalid";
        source: "saved" | "environment" | null; kind?: "installed" | "checkout"; path?: string; error?: string }>;
      open: () => Promise<import("./components/QuantumScenePreview").QuantumSceneOpenResponse>;
      exportPortableProject: (request: { projectJson: string; references: { sceneFingerprint: string; directory: string }[] }) => Promise<
        { ok: true; canceled: false; directory: string } | { ok: false; canceled: true } | { ok: false; canceled: false; error: string }>;
      openPortableProject: () => Promise<
        { ok: true; canceled: false; projectJson: string; references: { sceneFingerprint: string; directory: string }[] } |
        { ok: false; canceled: true } | { ok: false; canceled: false; error: string }>;
      examples: () => Promise<{ id: string; label: string; description: string; model: "SSH" | "Rice–Mele" | "QWZ" | "BHZ" | "BBH" | "Kitaev" | "Weyl" | "Nodal" | "Landau" | "Hofstadter" | "Hydrogenic" }[]>;
      openExample: (id: string) => Promise<import("./components/QuantumScenePreview").QuantumSceneOpenResponse>;
      reopenRecent: () => Promise<import("./components/QuantumScenePreview").QuantumSceneOpenResponse>;
      consumeLaunch: () => Promise<import("./components/QuantumScenePreview").QuantumSceneOpenResponse>;
      openReference: (reference: unknown) => Promise<import("./components/QuantumScenePreview").QuantumSceneOpenResponse>;
      promoteQwzCurvature: (reference: unknown) => Promise<{ directory: string; fingerprint: string;
        manifestJson: string; sourceFingerprint: string }>;
      loadStreamLevel: (fingerprint: string, level: number) => Promise<import("./components/QuantumScenePreview").QuantumSceneOpenResponse>;
      cancelStreamLevel: (fingerprint: string) => Promise<boolean>;
      verifyActive: (fingerprint: string) => Promise<boolean>;
      bandSample: (request: { fingerprint: string; objectId: string; sampleIndex: number }) => Promise<{
        objectId: string; bandIndex: number; bandId: string; bandLabel: string; sampleIndex: number; sampleId: string;
        coordinateDatasetId: string; energyDatasetId: string; k: [number, number, number]; kUnit: string;
        energy: number; energyUnit: string; bulkGap: number; runId: string; resultSha256: string; fingerprint: string;
      }>;
      scalarSample: (request: { fingerprint: string; objectId: string; sampleIndex: number }) => Promise<{
        objectId: string; objectLabel: string; sampleIndex: number; sampleId: string;
        position: [number, number, number]; coordinateAxes: [string, string, string];
        coordinateUnits: [string, string, string]; positionDatasetId: string;
        value: number; valueUnit: string; valueDatasetId: string;
        runId: string; resultSha256: string; fingerprint: string;
      }>;
      ute2LandauSample: (request: { fingerprint: string; sampleIndex: number }) => Promise<{
        fingerprint: string; runId: string; resultSha256: string; sampleIndex: number;
        amplitudes: [number, number]; freeEnergy: number; state: "normal" | "order-1" | "order-2" | "mixed";
        locallyStable: boolean; globalMinimum: boolean;
        units: { amplitude: "dimensionless"; freeEnergy: "dimensionless" };
        qualification: "producer-supplied stationary candidate";
      }>;
      ute2ReducedBdgSample: (request: { fingerprint: string; sampleIndex: number }) => Promise<{
        fingerprint: string; runId: string; resultSha256: string; sampleIndex: number; model: "reduced_bdg_2x2";
        coordinate: { xi: number; unit: "dimensionless"; meaning: "dispersion parameter, not momentum" };
        energies: { negative: number; positive: number; unit: "dimensionless" };
        gapMagnitude: number; pairingPhaseRad: number | null; sampledNode: boolean;
        electronWeight: number | null; holeWeight: number | null;
        qualification: "producer-supplied reduced Nambu sector sample";
      }>;
      ute2LatticeBdgSample: (request: { fingerprint: string; sampleIndex: number }) => Promise<{
        fingerprint: string; runId: string; resultSha256: string; sampleIndex: number; model: "square_lattice_px_py";
        momentum: { kx: number; ky: number; unit: "rad/a" };
        energy: { xi: number; negative: number; positive: number; unit: "t=1" };
        pairing: { real: number; imaginary: number; magnitude: number; phaseRad: number | null; phaseDefined: boolean };
        coherence: { electronWeight: number | null; holeWeight: number | null; defined: boolean };
        sampledNode: boolean; grid: { size: number; order: "kx-major/ky-minor"; domain: "[-pi,pi)" };
        qualification: "producer-supplied finite-grid spinless lattice toy sample";
      }>;
      ute2TopologyReceipt: (request: { fingerprint: string }) => Promise<{
        fingerprint: string; runId: string; resultSha256: string; model: "square_lattice_class_d";
        parameters: { mu: number; delta: number; mesh: number };
        status: "defined" | "gap_closed" | "mesh_unresolved"; chern: -1 | 0 | 1 | null;
        orientation: string; bulkMinimumEnergy: number; bulkGap: number; sampledMinimumEnergy: number;
        diagnostics: { coarseMesh: number; fineMesh: number; coarseLinkChern: number | null;
          fineLinkChern: number | null; coarseMinimumLink: number | null; fineMinimumLink: number | null;
          curvatureIntegralCoarse: number | null; curvatureIntegralFine: number | null };
        qualification: string;
      }>;
      ute2EdgeReceipt: (request: { fingerprint: string }) => Promise<{
        fingerprint: string; runId: string; resultSha256: string;
        source: { bulkRunId: string; bulkResultSha256: string; bulkChern: -1 | 0 | 1 };
        ky: number; status: "localized_in_gap" | "not_resolved";
        widths: readonly { width: number; centralPairDensity: number[] }[]; qualification: string;
      }>;
      topologySample: (request: { fingerprint: string; quantityId: string; sampleIndex: number }) => Promise<
        { quantityId: string; quantityLabel: string; kind: string; objectId: string; sampleIndex: number; sampleId: string;
          position: [number, number, number]; positionDatasetId: string; coordinateAxes: [string, string, string];
          coordinateUnits: [string, string, string]; value: number; valueUnit: string; valueDatasetId: string;
          convention: string; runId: string; resultSha256: string; fingerprint: string }>;
      projectQwzCursor: (request: { fingerprint: string; runId: string; resultSha256: string;
        k: readonly [number, number]; basisId: string }) => Promise<{ sampleIndex: number; k: [number, number];
        distance: number; candidateCount: number; strategy: "nearest-lowest-index";
        target: "bands" | "curvature" }>;
      vectorSample: (request: { fingerprint: string; objectId: string; sampleIndex: number }) => Promise<
        { objectId: string; objectLabel: string; sampleIndex: number; sampleId: string;
          position: [number, number, number]; positionDatasetId: string; positionUnit: string;
          value: [number, number, number]; valueDatasetId: string; valueUnit: string;
          quantityId: string | null; quantityKind: string | null; convention: string | null;
          runId: string; resultSha256: string; fingerprint: string }>;
      pickMatchingReference: (fingerprint: string) => Promise<
        { ok: true; canceled: false; reference: { directory: string; sceneFingerprint: string } } |
        { ok: false; canceled: true } | { ok: false; canceled: false; error: string }>;
      fieldSlice: (request: import("./components/QuantumFieldSlice").FieldSliceRequest) => Promise<import("./components/QuantumFieldSlice").FieldSlice>;
      fieldSample: (request: import("./components/QuantumFieldSlice").FieldSampleRequest) => Promise<import("./components/QuantumFieldSlice").FieldSample>;
      fieldSurface: (request: import("./components/QuantumFieldSurface").FieldSurfaceRequest) => Promise<import("./components/QuantumFieldSurface").FieldSurface>;
      fieldVolume: (request: { fingerprint: string; fieldId: string; quantity: import("./volume/quantumFieldVolumeAdapter").QuantumFieldVolume["quantity"]; requestId: string }) =>
        Promise<import("./volume/quantumFieldVolumeAdapter").QuantumFieldVolume>;
      cancelFieldVolume: (requestId: string) => Promise<boolean>;
      revealSource: (fingerprint: string) => Promise<{ ok: true; directory: string } | { ok: false; error: string }>;
      openSourceRun: (fingerprint: string) => Promise<
        { ok: true; canceled: false; runId: string; resultSha256: string } |
        { ok: false; canceled: true } | { ok: false; canceled: false; error: string }>;
      forkSourceRun: (fingerprint: string) => Promise<
        { ok: true; canceled: false; runId: string; resultSha256: string } |
        { ok: false; canceled: true } | { ok: false; canceled: false; error: string }>;
      openStudySourceRun: (request: { fingerprint: string; series: "periodic" | "chain"; sampleIndex: number;
        runId: string; resultSha256: string }) => Promise<
        { ok: true; canceled: false; runId: string; resultSha256: string } |
        { ok: false; canceled: true } | { ok: false; canceled: false; error: string }>;
      openFluxSourceRun: (request: { fingerprint: string; objectId: string; sampleIndex: number;
        runId: string; resultSha256: string }) => Promise<
        { ok: true; canceled: false; runId: string; resultSha256: string } |
        { ok: false; canceled: true } | { ok: false; canceled: false; error: string }>;
    };
    surfacePresets?: {
      list: (kind: PresetKind) => Promise<SurfacePresetRecord[]>;
      upsert: (preset: SurfacePresetRecord) => Promise<void>;
      remove: (id: string) => Promise<void>;
    };
    cgalMesh?: {
      ping: () => Promise<{ ok: boolean; pong?: boolean; error?: string }>;
      version: () => Promise<{ ok: boolean; version?: string; protocol?: string; error?: string }>;
      health: () => Promise<{ ok: boolean; error?: string }>;
      mesh: (req: CgalMeshRequest) => Promise<CgalMeshResponse>;
      validateMesh: (req: CgalValidateMeshRequest) => Promise<CgalValidateMeshResponse>;
      repairMesh: (req: CgalRepairMeshRequest) => Promise<CgalRepairMeshResponse>;
      remeshMesh: (req: CgalRemeshMeshRequest) => Promise<CgalRemeshMeshResponse>;
      booleanMesh: (req: CgalBooleanMeshRequest) => Promise<CgalBooleanMeshResponse>;
      stop: () => Promise<{ ok: boolean; error?: string }>;
      geodesicHeat: (req: GeodesicHeatRequest) => Promise<GeodesicHeatResponse>;
      geodesicSurfacePath: (req: GeodesicSurfacePathRequest) => Promise<any>;
    };
    vtkMesh?: {
      cleanNormals: (req: VtkMeshRequest) => Promise<VtkMeshResponse>;
      decimate: (req: VtkMeshRequest) => Promise<VtkMeshResponse>;
      smooth: (req: VtkMeshRequest) => Promise<VtkMeshResponse>;
      boolean: (req: VtkBooleanRequest) => Promise<VtkMeshResponse>;
      previewImplicit: (req: VtkPreviewRequest) => Promise<VtkMeshResponse>;
    };
    vtkVolume?: {
      slice: (req: VtkVolumeSliceRequest) => Promise<VtkVolumeSliceResponse>;
      isosurface: (req: VtkVolumeIsosurfaceRequest) => Promise<VtkVolumeIsosurfaceResponse>;
      distanceField: (req: VtkVolumeDistanceRequest) => Promise<VtkVolumeDistanceResponse>;
      streamlines: (req: VtkVolumeStreamlinesRequest) => Promise<VtkVolumeStreamlinesResponse>;
    };
    appMenu?: {
      onModeChange: (handler: (mode: string) => void) => () => void;
      onCommand: (handler: (command: string, payload?: unknown) => void) => () => void;
    };
    meshBenchmarks?: {
      list: () => Promise<MeshBenchmarkListResponse>;
      load: (id: string) => Promise<MeshBenchmarkLoadResponse>;
      match: (fileName: string) => Promise<MeshBenchmarkMatchResponse>;
    };
    meshFiles?: {
      open: () => Promise<MeshFileOpenResponse>;
    };
    volumeFiles?: {
      open: () => Promise<VolumeFileOpenResponse>;
      save: (req: VolumeFileSaveRequest) => Promise<VolumeFileSaveResponse>;
    };
    volumeStream?: import("../../src/shared/volumeStreaming").VolumeStreamApi;
    appCapture?: {
      captureProjectThumbnail?: (rect: { x: number; y: number; width: number; height: number }) => Promise<{ ok: true; dataUrl: string } | { ok: false; error: string }>;
      copySceneView?: (rect: AppCaptureScreenshotRequest["rect"]) => Promise<{ ok: boolean; error?: string }>;
      captureScreenshot: (req: AppCaptureScreenshotRequest) => Promise<AppCaptureScreenshotResponse>;
      listScreenshots: (req?: AppCaptureListRequest) => Promise<AppCaptureListResponse>;
    };
    topologyDocuments?: {
      save: (req: TopologyDocumentSaveRequest) => Promise<TopologyDocumentSaveResponse>;
      open: () => Promise<TopologyDocumentOpenResponse>;
    };
    appWindow?: {
      openWorkspace?: () => Promise<boolean>;
      onStateChange: (handler: (packet: AppWindowStatePacket) => void) => () => void;
    };
    appDiagnostics?: {
      getSystemInfo: () => Promise<Record<string, unknown>>;
      getRendererMemory: () => Promise<{
        ok: boolean;
        sampledAt: number;
        rendererPid?: number;
        workingSetBytes?: number;
        workingSetGb?: number;
        cpuPercent?: number;
        warnThresholdBytes?: number;
        reloadThresholdBytes?: number;
        emergencyThresholdBytes?: number;
        error?: string;
      }>;
      traceMeshEvent?: (packet: unknown) => void;
      onRendererMemoryPressure?: (handler: (packet: {
        level?: "warning" | "recovery" | "emergency";
        sampledAt?: number;
        rendererPid?: number;
        workingSetBytes?: number;
        workingSetGb?: number;
        thresholdBytes?: number;
        thresholdGb?: number;
        samples?: number;
      }) => void) => () => void;
    };
    pythonWorkerDiagnostics?: {
      getStatus: () => Promise<PythonWorkerDiagnosticsSnapshot>;
      retry?: () => Promise<PythonWorkerDiagnosticsSnapshot>;
    };
    octaveService?: {
      health: () => Promise<OctaveHealthResponse>;
      getStatus: () => Promise<OctaveHealthResponse>;
      eig: (matrix: number[][]) => Promise<OctaveEigResponse>;
      solve: (matrix: number[][], rhs: number[]) => Promise<OctaveSolveResponse>;
    };
    sageService?: {
      health: (scope?: "local" | "docker" | "private") => Promise<SageHealthResponse>;
      getStatus: () => Promise<SageHealthResponse>;
      run: (req: SageRunRequest) => Promise<SageRunResponse>;
      cancel: (jobId: string) => Promise<{ ok: boolean }>;
    };
    sageConsole?: {
      setTrusted: (trusted: boolean, scope?: string) => Promise<{ trusted: boolean }>;
      run: (request: { jobId: string; code: string; scope?: string }) => Promise<import("./features/sageLab/sageConsoleTypes").SageConsoleResponse>;
      cancel: (jobId: string) => Promise<{ ok: boolean }>;
    };
    mathExecution?: import("@math3d/core/mathExecution").MathBridge;
    wolframTorus?: import("@math3d/core/wolframTorusContract").WolframTorusBridge;
    computeEngines?: {
      getStatus: () => Promise<ComputeEngineSnapshot>;
      runAction: (engineId: ComputeEngineId, action: ComputeEngineAction) => Promise<ComputeEngineActionResult>;
      openDockerGuide: () => Promise<{ ok: boolean }>;
    };
    appRuntime?: {
      sha256Hex?: (bytes: Uint8Array) => string | null;
      enableGeometrySceneFocusShortcut?: (enabled: boolean) => void;
      geometrySmoke?: boolean;
      e2e?: boolean;
      meshTraceAutoRun?: string | null;
      meshTraceId?: string | null;
      finishMeshTrace?: (packet: unknown) => void;
    };
    __MATH3D_E2E_GEOMETRY_PICK__?: {
      commitGeometryPick: (request: {
        kind: "object" | "face" | "edge" | "vertex";
        objectId?: string;
        faceIndex?: number;
        edgeVertices?: [number, number];
        vertexIndex?: number;
      }) => {
        ok: boolean;
        error?: string;
        kind?: "object" | "face" | "edge" | "vertex";
        objectId?: string;
        faceIndex?: number;
        edgeVertices?: [number, number];
        vertexIndex?: number;
      };
    };
    __MATH3D_E2E_MESH_BENCHMARK__?: {
      loadBenchmarkModel: (id: string) => Promise<{
        ok: boolean;
        error?: string;
      }>;
      runFullTrace: (id: string) => Promise<{
        ok: boolean;
        error?: string;
      }>;
    };
    __MATH3D_E2E_MESH_ANALYSIS__?: {
      compareGraphAndSurfacePath: (
        sourceVertex?: number,
        targetVertex?: number
      ) => Promise<{
        ok: boolean;
        graphLength?: number;
        surfaceLength?: number;
        graphMethod?: string;
        surfaceMethod?: string;
        error?: string;
      }>;
    };
    __MATH3D_E2E_MESH_OPERATION__?: {
      run: (
        operation:
          | "clean-normals"
          | "cgal-validate"
          | "cgal-repair"
          | "cgal-repair-validate"
          | "cgal-remesh"
          | "decimate"
          | "smooth"
          | "implicit-preview"
          | "implicit-mesh"
          | "boolean-union"
          | "boolean-difference"
          | "boolean-intersection"
          | "boolean-imprint",
        options?: {
          implicitExpr?: string;
          resolution?: number;
          targetFaces?: number;
          targetEdge?: number;
          targetEdgeLength?: number;
          iterations?: number;
          preserveSharpEdges?: boolean;
          booleanStrategy?: "auto" | "fast" | "robust";
          validationPass?: boolean;
        }
      ) => Promise<{
        ok: boolean;
        error?: string;
      }>;
    };
    __MATH3D_GEOMETRY_SMOKE_TRIGGER__?: boolean;
  }
}
