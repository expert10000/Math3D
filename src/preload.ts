import { contextBridge, ipcRenderer } from "electron";
import type { RHProviderBridge, RHProviderRequest } from "./shared/rhProviderContract";
import type { VolumeStreamApi, VolumeStreamScanProgress } from "./shared/volumeStreaming";
import type { QuantumSceneOpenResponse, QuantumSceneRelinkResponse } from "./main/quantumScene/ipcContract";
import type { FieldSample, FieldSampleRequest, FieldSlice, FieldSliceRequest } from "./main/quantumScene/fieldSlice";
import type { FieldSurface, FieldSurfaceRequest } from "./main/quantumScene/fieldSurface";
import type { FieldVolume, FieldVolumeRequest } from "./main/quantumScene/fieldVolume";
import type { BandSample, BandSampleRequest } from "./main/quantumScene/bandSelection";
import type { QwzCursorProjection, QwzCursorProjectionRequest } from "./main/quantumScene/cursorProjection";
import type { ScalarSample, ScalarSampleRequest } from "./main/quantumScene/scalarSelection";
import type { Ute2LandauSample, Ute2LandauSampleRequest } from "./main/quantumScene/ute2LandauSample";
import type { Ute2BdgSampleRequest, Ute2ReducedBdgSample, Ute2LatticeBdgSample } from "./main/quantumScene/ute2BdgSample";
import type { Ute2TopologyRequest, Ute2TopologyReceipt, Ute2EdgeReceipt } from "./main/quantumScene/ute2TopologyReceipt";
import type { StudySourceRunRequest } from "./main/quantumScene/studySourceRun";
import type { FluxSourceRunRequest } from "./main/quantumScene/fluxSourceRun";
import type { QuantumSceneExampleSummary } from "./main/quantumScene/examples";
import type { ScientificSceneOpenResponse, ScientificGraphDatasetOpenResponse, ScientificGraphReferenceOpenResponse, ScientificGraphRelinkPickResponse, Graph2DFieldLocator,
  PythonPublisherPrepareResponse } from "./main/ipc/scientificSceneIpc";
import type { TopologySample, TopologySampleRequest, VectorSample, VectorSampleRequest } from "./main/quantumScene/topologyDisplay";
import type { WorkspaceFileOpenResponse } from "./main/ipc/workspaceFileIpc";

export type PresetKind = "graph" | "implicit" | "param";

console.log("[preload] LOADED");

const asFlag = (value: unknown): boolean =>
  ["1", "true", "yes", "on", "y"].includes(String(value ?? "").toLowerCase());

const readRuntimeFlags = (): { geometrySmoke?: boolean; nativeSha256?: boolean } | null => {
  try {
    return ipcRenderer.sendSync("app:runtime:get-flags") as { geometrySmoke?: boolean; nativeSha256?: boolean } | null;
  } catch {
    return null;
  }
};

const runtimeFlags = readRuntimeFlags();
const geometrySmokeEnabled = runtimeFlags?.geometrySmoke === true || asFlag(process.env.MATH3D_GEOMETRY_SMOKE);
const e2eRuntimeEnabled = asFlag(process.env.MATH3D_E2E);
const meshTraceAutoRun = String(process.env.MATH3D_MESH_TRACE_AUTORUN ?? "").trim();
const meshTraceId = String(process.env.MATH3D_MESH_TRACE_ID ?? "").trim();
if (geometrySmokeEnabled) {
  console.log("[preload] GEOMETRY_SMOKE=1");
}

export type SurfacePresetRecord = {
  id: string;
  kind: PresetKind;
  label: string;
  expr?: string;      // graph / implicit
  xExpr?: string;     // param
  yExpr?: string;     // param
  zExpr?: string;     // param
  createdAt: number;
  updatedAt: number;
};

export type CgalMeshRequest = {
  jobId: string;
  f: string;
  iso: number;
  domain: { min: [number, number, number]; max: [number, number, number] };
  quality: { target_edge: number; radiusBound?: number };
  scalars?: string[];
  verbose?: boolean;
  preflightSamples?: number;
};

export type CgalValidateMeshRequest = {
  jobId: string;
  positions: ArrayBuffer | ArrayBufferView;
  indices: ArrayBuffer | ArrayBufferView;
  options?: {
    selfIntersectionSampleLimit?: number;
  };
};

export type CgalRepairMeshRequest = {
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

export type CgalRemeshMeshRequest = {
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

export type CgalBooleanOperation = "union" | "difference" | "intersection";
export type CgalBooleanMeshRequest = {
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

export type GeodesicHeatRequest = {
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

export type GeodesicSurfacePathRequest = {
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

export type VtkMeshRequest = {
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

export type VtkBooleanOperation = "union" | "difference" | "intersection" | "imprint";
export type VtkBooleanRequest = {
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

export type VtkMeshResponse =
  | {
      ok: true;
      positions: ArrayBuffer | ArrayBufferView;
      indices: ArrayBuffer | ArrayBufferView;
      normals?: ArrayBuffer | ArrayBufferView;
      vertexCount: number;
      triCount: number;
    }
  | { ok: false; error: string };

export type VtkPreviewRequest = {
  jobId: string;
  expr: string;
  iso: number;
  domain: { min: [number, number, number]; max: [number, number, number] };
  resolution: number;
  targetFaces?: number;
  targetReduction?: number;
};

export type VtkVolumeSliceRequest = {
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

export type VtkVolumeSliceResponse =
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

export type VtkVolumeIsosurfaceRequest = {
  jobId: string;
  dims: [number, number, number];
  scalars: ArrayBuffer | ArrayBufferView;
  iso: number;
  spacing?: [number, number, number];
  origin?: [number, number, number];
};

export type VtkVolumeIsosurfaceResponse =
  | {
      ok: true;
      positions: ArrayBuffer | ArrayBufferView;
      indices: ArrayBuffer | ArrayBufferView;
      normals?: ArrayBuffer | ArrayBufferView;
      vertexCount: number;
      triCount: number;
    }
  | { ok: false; error: string };

export type VtkVolumeDistanceRequest = {
  jobId: string;
  dims: [number, number, number];
  positions: ArrayBuffer | ArrayBufferView;
  indices: ArrayBuffer | ArrayBufferView;
  spacing?: [number, number, number];
  origin?: [number, number, number];
  signed?: boolean;
  windingNumber?: boolean;
};

export type VtkVolumeDistanceResponse =
  | {
      ok: true;
      scalars: ArrayBuffer | ArrayBufferView;
      dims: [number, number, number];
    }
  | { ok: false; error: string };

export type VtkVolumeStreamlinesRequest = {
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

export type VtkVolumeStreamlinesResponse =
  | { ok: true; lines: number[][][] }
  | { ok: false; error: string };

export type AppCaptureScreenshotRequest = {
  target: "scene" | "window";
  rect?: { x: number; y: number; width: number; height: number };
};

export type AppCaptureScreenshotResponse =
  | { ok: true; path: string; folder: string }
  | { ok: false; error: string };
export type AppCaptureListRequest = {
  limit?: number;
};
export type AppCaptureListResponse =
  | { ok: true; folder: string; paths: string[] }
  | { ok: false; error: string };

export type TopologyDocumentSaveRequest = {
  suggestedName?: string;
  defaultPath?: string;
  content: string;
};

export type TopologyDocumentSaveResponse =
  | { ok: true; canceled: false; path: string }
  | { ok: false; canceled: true }
  | { ok: false; canceled: false; error: string };

export type TopologyDocumentOpenResponse =
  | { ok: true; canceled: false; path: string; content: string }
  | { ok: false; canceled: true }
  | { ok: false; canceled: false; error: string };

export type MeshFileDialogEntry = {
  fileName: string;
  bytes: Uint8Array;
};
export type MeshFileOpenResponse =
  | { ok: true; canceled: false; files: MeshFileDialogEntry[] }
  | { ok: false; canceled: true }
  | { ok: false; canceled: false; error: string };
export type VolumeFileSaveRequest = {
  suggestedName: string;
  artifacts: { fileName: string; bytes: Uint8Array }[];
};
export type VolumeFileSaveResponse =
  | { ok: true; canceled: false; paths: string[] }
  | { ok: false; canceled: true }
  | { ok: false; canceled: false; error: string };
export type VolumeFileOpenResponse = MeshFileOpenResponse;

export type MeshBenchmarkCategory = "basic" | "standard" | "mathematical" | "problematic" | "stress" | "libigl";
export type MeshBenchmarkTestKind = "import" | "topology" | "boundary" | "selection" | "analysis" | "performance";

export type MeshBenchmarkModel = {
  id: string;
  label: string;
  category: MeshBenchmarkCategory;
  relativePath: string;
  fileName: string;
  tests: MeshBenchmarkTestKind[];
  expected?: MeshBenchmarkExpected;
};
export type MeshBenchmarkExpectedMetrics = {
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
export type MeshBenchmarkExpected = {
  computedReference?: MeshBenchmarkExpectedMetrics & { closedByEdgeIncidence?: boolean };
  expected?: MeshBenchmarkExpectedMetrics;
  expectedAfterSpatialWeld?: MeshBenchmarkExpectedMetrics & { uniqueVertices?: number };
  file?: string;
  generated?: boolean;
  purpose?: string;
  rawTriangleCornerCount?: number;
};

export type MeshBenchmarkListResponse =
  | { ok: true; entries: MeshBenchmarkModel[] }
  | { ok: false; error: string };

export type MeshBenchmarkLoadResponse =
  | { ok: true; entry: MeshBenchmarkModel; bytes: Uint8Array }
  | { ok: false; error: string };

export type MeshBenchmarkMatchResponse =
  | { ok: true; entry: MeshBenchmarkModel | null }
  | { ok: false; error: string };

export type AppWindowStatePacket = {
  reason?: string;
  maximized: boolean;
  fullscreen: boolean;
  bounds?: { x: number; y: number; width: number; height: number };
};

export type PythonWorkerFailureCategory =
  | "worker-missing"
  | "startup-crash"
  | "dependency-load-failure"
  | "operation-timeout"
  | "unknown";

export type PythonWorkerDiagnosticsError = {
  category: PythonWorkerFailureCategory;
  code: string;
  message: string;
  detail: string;
  context: string;
  fatal: boolean;
  at: number;
};

export type PythonWorkerDiagnosticsSnapshot = {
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
};

export type SageOperation =
  | "sage.symbolic.simplify"
  | "sage.symbolic.factor"
  | "sage.symbolic.expand"
  | "sage.symbolic.solve"
  | "sage.matrix.eigen_exact"
  | "sage.matrix.charpoly"
  | "sage.matrix.linear_dossier"
  | "sage.matrix.integer_forms"
  | "sage.polynomial.roots_exact"
  | "sage.polynomial.factor"
  | "sage.polynomial.dossier"
  | "sage.groebner.compute"
  | "sage.ideal.groebner"
  | "sage.ideal.eliminate"
  | "sage.ideal.membership"
  | "sage.ideal.quotientDimension"
  | "sage.ideal.syzygies"
  | "sage.ideal.hilbertSeries"
  | "sage.numberTheory.gcd"
  | "sage.numberTheory.modInverse"
  | "sage.numberField.elementDossier"
  | "sage.numberField.primeDecomposition"
  | "sage.topology.integer_homology"
  | "sage.complex.analyze"
  | "sage.algebra.reconstruct"
  | "sage.algebra.inspectDomains";

export type SageRunRequest = {
  operation: SageOperation;
  params: Record<string, unknown>;
  jobId?: string;
  backend?: "local" | "docker";
};

export type ComputeEngineId = "sage" | "octave";
export type ComputeEngineAction = "install" | "start" | "stop" | "update" | "logs" | "reset";

contextBridge.exposeInMainWorld("rhProvider", Object.freeze({
  run: (request: RHProviderRequest) => ipcRenderer.invoke("rh-provider:run", request),
  cancel: () => ipcRenderer.invoke("rh-provider:cancel"),
} satisfies RHProviderBridge));

contextBridge.exposeInMainWorld("surfacePresets", {
  list: (kind: PresetKind): Promise<SurfacePresetRecord[]> =>
    ipcRenderer.invoke("surfacePresets:list", kind),

  upsert: (preset: SurfacePresetRecord): Promise<void> =>
    ipcRenderer.invoke("surfacePresets:upsert", preset),

  remove: (id: string): Promise<void> =>
    ipcRenderer.invoke("surfacePresets:remove", id),
});

contextBridge.exposeInMainWorld("cgalMesh", {
  ping: (): Promise<{ ok: boolean; pong?: boolean; error?: string }> =>
    ipcRenderer.invoke("mesh:cgal:ping"),
  version: (): Promise<{ ok: boolean; version?: string; protocol?: string; error?: string }> =>
    ipcRenderer.invoke("mesh:cgal:version"),
  health: (): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke("mesh:cgal:health"),
  mesh: (req: CgalMeshRequest): Promise<any> =>
    ipcRenderer.invoke("mesh:cgal", req),
  validateMesh: (req: CgalValidateMeshRequest): Promise<any> =>
    ipcRenderer.invoke("mesh:cgal:validate", req),
  repairMesh: (req: CgalRepairMeshRequest): Promise<any> =>
    ipcRenderer.invoke("mesh:cgal:repair", req),
  remeshMesh: (req: CgalRemeshMeshRequest): Promise<any> =>
    ipcRenderer.invoke("mesh:cgal:remesh", req),
  booleanMesh: (req: CgalBooleanMeshRequest): Promise<any> =>
    ipcRenderer.invoke("mesh:cgal:boolean", req),
  geodesicHeat: (req: GeodesicHeatRequest): Promise<any> =>
    ipcRenderer.invoke("mesh:geodesic:heat", req),
  geodesicSurfacePath: (req: GeodesicSurfacePathRequest): Promise<any> =>
    ipcRenderer.invoke("mesh:geodesic:surface-path", req),
  stop: (): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke("mesh:cgal:stop"),
});

contextBridge.exposeInMainWorld("vtkMesh", {
  cleanNormals: (req: VtkMeshRequest): Promise<VtkMeshResponse> =>
    ipcRenderer.invoke("mesh:vtk:clean", req),
  decimate: (req: VtkMeshRequest): Promise<VtkMeshResponse> =>
    ipcRenderer.invoke("mesh:vtk:decimate", req),
  smooth: (req: VtkMeshRequest): Promise<VtkMeshResponse> =>
    ipcRenderer.invoke("mesh:vtk:smooth", req),
  boolean: (req: VtkBooleanRequest): Promise<VtkMeshResponse> =>
    ipcRenderer.invoke("mesh:vtk:boolean", req),
  previewImplicit: (req: VtkPreviewRequest): Promise<VtkMeshResponse> =>
    ipcRenderer.invoke("mesh:vtk:preview", req),
});

contextBridge.exposeInMainWorld("vtkVolume", {
  slice: (req: VtkVolumeSliceRequest): Promise<VtkVolumeSliceResponse> =>
    ipcRenderer.invoke("volume:vtk:slice", req),
  isosurface: (req: VtkVolumeIsosurfaceRequest): Promise<VtkVolumeIsosurfaceResponse> =>
    ipcRenderer.invoke("volume:vtk:isosurface", req),
  distanceField: (req: VtkVolumeDistanceRequest): Promise<VtkVolumeDistanceResponse> =>
    ipcRenderer.invoke("volume:vtk:distance", req),
  streamlines: (req: VtkVolumeStreamlinesRequest): Promise<VtkVolumeStreamlinesResponse> =>
    ipcRenderer.invoke("volume:vtk:streamlines", req),
});

contextBridge.exposeInMainWorld("appMenu", {
  onModeChange: (handler: (mode: string) => void) => {
    const listener = (_evt: Electron.IpcRendererEvent, mode: string) => handler(mode);
    ipcRenderer.on("app:mode", listener);
    return () => ipcRenderer.removeListener("app:mode", listener);
  },
  onCommand: (handler: (command: string, payload?: unknown) => void) => {
    const listener = (
      _evt: Electron.IpcRendererEvent,
      packet: { command?: string; payload?: unknown } | null | undefined
    ) => {
      const command = typeof packet?.command === "string" ? packet.command : "";
      if (!command) return;
      handler(command, packet?.payload);
    };
    ipcRenderer.on("app:menu-command", listener);
    return () => ipcRenderer.removeListener("app:menu-command", listener);
  },
});

contextBridge.exposeInMainWorld("projectDurability", Object.freeze({
  write: (snapshot: { id: string; savedAt: number; projectBytes: string; libraryBytes: string; activate: boolean }): void => {
    const result = ipcRenderer.sendSync("projects:durability:write", snapshot) as { ok: boolean; error?: string };
    if (!result?.ok) throw new Error(result?.error || "Durable Project checkpoint failed.");
  },
  read: (): { id: string; savedAt: number; projectBytes: string; libraryBytes: string; activate: boolean }[] => {
    const result = ipcRenderer.sendSync("projects:durability:read") as { ok: boolean; error?: string; snapshots?: unknown[] };
    if (!result?.ok || !Array.isArray(result.snapshots)) throw new Error(result?.error || "Durable Project recovery failed.");
    return result.snapshots as { id: string; savedAt: number; projectBytes: string; libraryBytes: string; activate: boolean }[];
  },
  ...(e2eRuntimeEnabled ? { clearForTest: (): void => {
    const result = ipcRenderer.sendSync("projects:durability:clear-for-test") as { ok: boolean; error?: string };
    if (!result?.ok) throw new Error(result?.error || "Durable Project test reset failed.");
  } } : {}),
}));

contextBridge.exposeInMainWorld("appCapture", {
  captureProjectThumbnail: (rect: { x: number; y: number; width: number; height: number }): Promise<{ ok: true; dataUrl: string } | { ok: false; error: string }> =>
    ipcRenderer.invoke("app:capture-project-thumbnail", rect),
  copySceneView: (rect: AppCaptureScreenshotRequest["rect"]): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke("app:copy-scene-view", rect),
  captureScreenshot: (req: AppCaptureScreenshotRequest): Promise<AppCaptureScreenshotResponse> =>
    ipcRenderer.invoke("app:capture-screenshot", req),
  listScreenshots: (req?: AppCaptureListRequest): Promise<AppCaptureListResponse> =>
    ipcRenderer.invoke("app:capture-list", req ?? {}),
});

contextBridge.exposeInMainWorld("topologyDocuments", {
  save: (req: TopologyDocumentSaveRequest): Promise<TopologyDocumentSaveResponse> =>
    ipcRenderer.invoke("topology:document:save", req),
  open: (): Promise<TopologyDocumentOpenResponse> =>
    ipcRenderer.invoke("topology:document:open"),
});

contextBridge.exposeInMainWorld("quantumScenes", Object.freeze({
  pinProjectSources: (projectId: string, references: { directory: string; sceneFingerprint: string }[]) =>
    ipcRenderer.invoke("quantumScenes:pinProjectSources", projectId, references),
  openLatestFromLabBus: (): Promise<import("./main/quantumScene/ipcContract").QuantumSceneOpenResponse> =>
    ipcRenderer.invoke("quantumScenes:openLatestFromLabBus"),
  projectStudySample: (source: { directory: string; sceneFingerprint: string }, sourceObjectId: string,
    sourceSampleIndex: number, target: { directory: string; sceneFingerprint: string }, targetObjectId: string) =>
    ipcRenderer.invoke("quantumScenes:projectStudySample", source, sourceObjectId, sourceSampleIndex, target, targetObjectId),
  timeFrames: (reference: { directory: string; sceneFingerprint: string }) =>
    ipcRenderer.invoke("quantumScenes:timeFrames", reference),
  compare: (a: { directory: string; sceneFingerprint: string }, b: { directory: string; sceneFingerprint: string }, policy:"exact"|"linear-1d") =>
    ipcRenderer.invoke("quantumScenes:compare", a, b, policy),
  consumeStudyLaunch: (): Promise<
    { ok: true; canceled: false; mode: "new" | "attach"; title: string; model: "qwz" | "hofstadter"; roles: string[]; runId: string; resultSha256: string;
      references: { format: "quantum-scene/v1" | "quantum-scene/v2"; title: string; directory: string; sceneFingerprint: string }[] } |
    { ok: false; canceled: true } | { ok: false; canceled: false; error: string }> =>
    ipcRenderer.invoke("quantumScenes:consumeStudyLaunch"),
  openStudyHandoff: (): Promise<
    { ok: true; canceled: false; mode: "new" | "attach"; title: string; model: "qwz" | "hofstadter"; roles: string[]; runId: string; resultSha256: string;
      references: { format: "quantum-scene/v1" | "quantum-scene/v2"; title: string; directory: string; sceneFingerprint: string }[] } |
    { ok: false; canceled: true } | { ok: false; canceled: false; error: string }> =>
    ipcRenderer.invoke("quantumScenes:openStudyHandoff"),
  theoryLabTargetStatus: (): Promise<import("./main/quantumScene/theoryLabLaunch").TheoryLabTargetStatus> =>
    ipcRenderer.invoke("quantumScenes:theoryLabTargetStatus"),
  configureTheoryLabTarget: (kind: "installed" | "checkout"): Promise<import("./main/quantumScene/theoryLabLaunch").TheoryLabTargetStatus> =>
    ipcRenderer.invoke("quantumScenes:configureTheoryLabTarget", kind),
  open: (): Promise<QuantumSceneOpenResponse> => ipcRenderer.invoke("quantumScenes:open"),
  exportPortableProject: (request: { projectJson: string; references: { sceneFingerprint: string; directory: string }[] }): Promise<
    { ok: true; canceled: false; directory: string } | { ok: false; canceled: true } | { ok: false; canceled: false; error: string }> =>
    ipcRenderer.invoke("quantumScenes:exportPortableProject", request),
  openPortableProject: (): Promise<
    { ok: true; canceled: false; projectJson: string; references: { sceneFingerprint: string; directory: string }[] } |
    { ok: false; canceled: true } | { ok: false; canceled: false; error: string }> =>
    ipcRenderer.invoke("quantumScenes:openPortableProject"),
  examples: (): Promise<QuantumSceneExampleSummary[]> => ipcRenderer.invoke("quantumScenes:examples"),
  openExample: (id: string): Promise<QuantumSceneOpenResponse> => ipcRenderer.invoke("quantumScenes:openExample", id),
  reopenRecent: (): Promise<QuantumSceneOpenResponse> => ipcRenderer.invoke("quantumScenes:reopenRecent"),
  consumeLaunch: (): Promise<QuantumSceneOpenResponse> => ipcRenderer.invoke("quantumScenes:consumeLaunch"),
  openReference: (reference: unknown): Promise<QuantumSceneOpenResponse> => ipcRenderer.invoke("quantumScenes:openReference", reference),
  promoteQwzCurvature: (reference: unknown): Promise<{ directory: string; fingerprint: string;
    manifestJson: string; sourceFingerprint: string }> => ipcRenderer.invoke("quantumScenes:promoteQwzCurvature", reference),
  loadStreamLevel: (fingerprint: string, level: number): Promise<QuantumSceneOpenResponse> =>
    ipcRenderer.invoke("quantumScenes:loadStreamLevel", fingerprint, level),
  cancelStreamLevel: (fingerprint: string): Promise<boolean> => ipcRenderer.invoke("quantumScenes:cancelStreamLevel", fingerprint),
  verifyActive: (fingerprint: string): Promise<boolean> => ipcRenderer.invoke("quantumScenes:verifyActive", fingerprint),
  bandSample: (request: BandSampleRequest): Promise<BandSample> => ipcRenderer.invoke("quantumScenes:bandSample", request),
  scalarSample: (request: ScalarSampleRequest): Promise<ScalarSample> => ipcRenderer.invoke("quantumScenes:scalarSample", request),
  ute2LandauSample: (request: Ute2LandauSampleRequest): Promise<Ute2LandauSample> => ipcRenderer.invoke("quantumScenes:ute2LandauSample",request),
  ute2ReducedBdgSample: (request: Ute2BdgSampleRequest): Promise<Ute2ReducedBdgSample> =>
    ipcRenderer.invoke("quantumScenes:ute2ReducedBdgSample", request),
  ute2LatticeBdgSample: (request: Ute2BdgSampleRequest): Promise<Ute2LatticeBdgSample> =>
    ipcRenderer.invoke("quantumScenes:ute2LatticeBdgSample", request),
  ute2TopologyReceipt: (request: Ute2TopologyRequest): Promise<Ute2TopologyReceipt> =>
    ipcRenderer.invoke("quantumScenes:ute2TopologyReceipt", request),
  ute2EdgeReceipt: (request: Ute2TopologyRequest): Promise<Ute2EdgeReceipt> =>
    ipcRenderer.invoke("quantumScenes:ute2EdgeReceipt", request),
  topologySample: (request: TopologySampleRequest): Promise<TopologySample> => ipcRenderer.invoke("quantumScenes:topologySample", request),
  projectQwzCursor: (request: QwzCursorProjectionRequest): Promise<QwzCursorProjection> =>
    ipcRenderer.invoke("quantumScenes:projectQwzCursor", request),
  vectorSample: (request: VectorSampleRequest): Promise<VectorSample> => ipcRenderer.invoke("quantumScenes:vectorSample", request),
  pickMatchingReference: (fingerprint: string): Promise<QuantumSceneRelinkResponse> => ipcRenderer.invoke("quantumScenes:pickMatchingReference", fingerprint),
  fieldSlice: (request: FieldSliceRequest): Promise<FieldSlice> => ipcRenderer.invoke("quantumScenes:fieldSlice", request),
  fieldSample: (request: FieldSampleRequest): Promise<FieldSample> => ipcRenderer.invoke("quantumScenes:fieldSample", request),
  fieldSurface: (request: FieldSurfaceRequest): Promise<FieldSurface> => ipcRenderer.invoke("quantumScenes:fieldSurface", request),
  fieldVolume: (request: FieldVolumeRequest): Promise<FieldVolume> => ipcRenderer.invoke("quantumScenes:fieldVolume", request),
  cancelFieldVolume: (requestId: string): Promise<boolean> => ipcRenderer.invoke("quantumScenes:cancelFieldVolume", requestId),
  revealSource: (fingerprint: string): Promise<{ ok: true; directory: string } | { ok: false; error: string }> =>
    ipcRenderer.invoke("quantumScenes:revealSource", { fingerprint }),
  openSourceRun: (fingerprint: string): Promise<
    { ok: true; canceled: false; runId: string; resultSha256: string } |
    { ok: false; canceled: true } | { ok: false; canceled: false; error: string }> =>
    ipcRenderer.invoke("quantumScenes:openSourceRun", { fingerprint }),
  forkSourceRun: (fingerprint: string): Promise<
    { ok: true; canceled: false; runId: string; resultSha256: string } |
    { ok: false; canceled: true } | { ok: false; canceled: false; error: string }> =>
    ipcRenderer.invoke("quantumScenes:forkSourceRun", { fingerprint }),
  openStudySourceRun: (request: StudySourceRunRequest): Promise<
    { ok: true; canceled: false; runId: string; resultSha256: string } |
    { ok: false; canceled: true } | { ok: false; canceled: false; error: string }> =>
    ipcRenderer.invoke("quantumScenes:openStudySourceRun", request),
  openFluxSourceRun: (request: FluxSourceRunRequest): Promise<
    { ok: true; canceled: false; runId: string; resultSha256: string } |
    { ok: false; canceled: true } | { ok: false; canceled: false; error: string }> =>
    ipcRenderer.invoke("quantumScenes:openFluxSourceRun", request),
}));

contextBridge.exposeInMainWorld("scientificScenes", Object.freeze({
  openGraphDataset: (): Promise<ScientificGraphDatasetOpenResponse> => ipcRenderer.invoke("scientificScenes:openGraphDataset"),
  openGraphDatasetPreset: (id: "sincos" | "thermal" | "quadraticPotential" | "saddlePotential" |
    "gaussianBump" | "quadraticVolume" | "complexWave" | "complexWaveVolume" | "vortexFlow" |
    "vortexVolume" | "vortex80" | "burgersMeasured"):
    Promise<ScientificGraphDatasetOpenResponse> =>
    ipcRenderer.invoke("scientificScenes:openGraphDatasetPreset", id),
  openGraphDatasetReference: (request: { locator: Graph2DFieldLocator; sceneFingerprint: string }):
    Promise<ScientificGraphReferenceOpenResponse> => ipcRenderer.invoke("scientificScenes:openGraphDatasetReference", request),
  checkGraphDatasetReference: (request: { locator: Graph2DFieldLocator; sceneFingerprint: string; verifyResources?: true }):
    Promise<ScientificGraphReferenceOpenResponse> => ipcRenderer.invoke("scientificScenes:checkGraphDatasetReference", request),
  chooseGraphDatasetRelink: (): Promise<ScientificGraphRelinkPickResponse> =>
    ipcRenderer.invoke("scientificScenes:chooseGraphDatasetRelink"),
  previewGraphSlice: (request: { fingerprint: string; datasetId: string; component?: string; varyingAxis: 0 | 1; fixedIndex: number }) =>
    ipcRenderer.invoke("scientificScenes:previewGraphSlice", request),
  previewGraphVolumeLine: (request: { fingerprint: string; datasetId: string;
    normalAxis: 0 | 1 | 2; planeFixedIndex: number; varyingAxis: 0 | 1 | 2; fixedIndex: number }) =>
    ipcRenderer.invoke("scientificScenes:previewGraphVolumeLine", request),
  previewGraphVectorVolumeLine: (request: { fingerprint: string; datasetId: string;
    components: [string, string, string]; component: string;
    normalAxis: 0 | 1 | 2; planeFixedIndex: number; varyingAxis: 0 | 1 | 2; fixedIndex: number }) =>
    ipcRenderer.invoke("scientificScenes:previewGraphVectorVolumeLine", request),
  previewGraphComplexVolumeLines: (request: { fingerprint: string; datasetId: string;
    normalAxis: 0 | 1 | 2; planeFixedIndex: number; varyingAxis: 0 | 1 | 2; fixedIndex: number }) =>
    ipcRenderer.invoke("scientificScenes:previewGraphComplexVolumeLines", request),
  previewGraphPlane: (request: { fingerprint: string; datasetId: string; component: string;
    normalAxis: 0 | 1 | 2 | null; fixedIndex: number | null }) =>
    ipcRenderer.invoke("scientificScenes:previewGraphPlane", request),
  previewVectorPlane: (request: { fingerprint: string; datasetId: string;
    components: [string, string] }) => ipcRenderer.invoke("scientificScenes:previewVectorPlane", request),
  previewGraphVolume: (request: { fingerprint: string; datasetId: string; component: string }) =>
    ipcRenderer.invoke("scientificScenes:previewGraphVolume", request),
  previewVectorVolume: (request: { fingerprint: string; datasetId: string;
    components: [string, string, string]; sampleLimit?: number }) =>
    ipcRenderer.invoke("scientificScenes:previewVectorVolume", request),
  previewVectorSamples: (request: { fingerprint: string; datasetId: string;
    components: [string, string, string]; selection: { kind: "slice" | "stencil-slice" |
      "source-stencil-slice"; normalAxis: 0 | 1 | 2;
      fixedIndex: number } | { kind: "probe" | "source-stencil-probe";
        indices: [number, number, number] } }) =>
    ipcRenderer.invoke("scientificScenes:previewVectorSamples", request),
  previewVectorTile: (request: { fingerprint: string; datasetId: string;
    components: [string, string, string]; indices: [number, number, number] }) =>
    ipcRenderer.invoke("scientificScenes:previewVectorTile", request),
  previewVectorTiles: (request: { fingerprint: string; datasetId: string;
    components: [string, string, string]; indicesBatch: [number, number, number][] }) =>
    ipcRenderer.invoke("scientificScenes:previewVectorTiles", request),
  closeGraphDataset: (fingerprint: string): Promise<boolean> => ipcRenderer.invoke("scientificScenes:closeGraphDataset", fingerprint),
  openExample: (): Promise<ScientificSceneOpenResponse> => ipcRenderer.invoke("scientificScenes:openExample"),
  openDirectory: (): Promise<ScientificSceneOpenResponse> => ipcRenderer.invoke("scientificScenes:openDirectory"),
  openReference: (reference: { directory: string; sceneFingerprint: string }): Promise<ScientificSceneOpenResponse> =>
    ipcRenderer.invoke("scientificScenes:openReference", reference),
  pickMatchingReference: (fingerprint: string) => ipcRenderer.invoke("scientificScenes:pickMatchingReference", fingerprint),
  preparePublisher: (mode: "reference" | "custom"): Promise<PythonPublisherPrepareResponse> =>
    ipcRenderer.invoke("scientificScenes:preparePublisher", mode),
  runPublisher: (request: { sessionId: string; sourceHash: string; jobId: string }): Promise<ScientificSceneOpenResponse> =>
    ipcRenderer.invoke("scientificScenes:runPublisher", request),
  cancelPublisher: (jobId: string): Promise<boolean> => ipcRenderer.invoke("scientificScenes:cancelPublisher", jobId),
  sample: (request: { fingerprint: string; datasetId: string; sampleIndex: number }) =>
    ipcRenderer.invoke("scientificScenes:sample", request),
  close: (fingerprint: string): Promise<boolean> => ipcRenderer.invoke("scientificScenes:close", fingerprint),
}));

contextBridge.exposeInMainWorld("workspaceFiles", Object.freeze({
  open: (): Promise<WorkspaceFileOpenResponse> => ipcRenderer.invoke("workspaceFiles:open"),
}));
contextBridge.exposeInMainWorld("graphReportPdf", Object.freeze({
  render: (html: string, save = false): Promise<{ bytes: Uint8Array; saved: boolean; cancelled: boolean }> => ipcRenderer.invoke("graphReport:pdf", html, save),
}));
contextBridge.exposeInMainWorld("meshReportPdf", Object.freeze({
  render: (html: string, save = false): Promise<{ bytes: Uint8Array; saved: boolean; cancelled: boolean }> => ipcRenderer.invoke("meshReport:pdf", html, save),
}));
contextBridge.exposeInMainWorld("curveReportPdf", Object.freeze({
  render: (html: string, save = false): Promise<{ bytes: Uint8Array; saved: boolean; cancelled: boolean }> => ipcRenderer.invoke("curveReport:pdf", html, save),
}));

contextBridge.exposeInMainWorld("meshFiles", {
  open: (): Promise<MeshFileOpenResponse> =>
    ipcRenderer.invoke("meshFiles:open"),
});

contextBridge.exposeInMainWorld("volumeFiles", {
  open: (): Promise<VolumeFileOpenResponse> => ipcRenderer.invoke("volumeFiles:open"),
  save: (req: VolumeFileSaveRequest): Promise<VolumeFileSaveResponse> => ipcRenderer.invoke("volumeFiles:save", req),
});
contextBridge.exposeInMainWorld("volumeStream", {
  open: () => ipcRenderer.invoke("volumeStream:open"),
  read: request => ipcRenderer.invoke("volumeStream:read",request),
  scan: request => ipcRenderer.invoke("volumeStream:scan", request),
  onScanProgress: handler => {
    const listener = (_event: Electron.IpcRendererEvent, progress: VolumeStreamScanProgress) => handler(progress);
    ipcRenderer.on("volumeStream:scanProgress", listener);
    return () => { ipcRenderer.removeListener("volumeStream:scanProgress", listener); };
  },
  cancel: (sourceId,requestId) => ipcRenderer.invoke("volumeStream:cancel",sourceId,requestId),
  close: sourceId => ipcRenderer.invoke("volumeStream:close",sourceId),
} satisfies VolumeStreamApi);

contextBridge.exposeInMainWorld("meshBenchmarks", {
  list: (): Promise<MeshBenchmarkListResponse> =>
    ipcRenderer.invoke("meshBenchmark:list"),
  load: (id: string): Promise<MeshBenchmarkLoadResponse> =>
    ipcRenderer.invoke("meshBenchmark:load", id),
  match: (fileName: string): Promise<MeshBenchmarkMatchResponse> =>
    ipcRenderer.invoke("meshBenchmark:match", fileName),
});

contextBridge.exposeInMainWorld("appWindow", {
  openWorkspace: ():Promise<boolean> => ipcRenderer.invoke("app:open-workspace-window"),
  onStateChange: (handler: (packet: AppWindowStatePacket) => void) => {
    const listener = (_evt: Electron.IpcRendererEvent, packet: AppWindowStatePacket | null | undefined) => {
      if (!packet) return;
      handler(packet);
    };
    ipcRenderer.on("app:window-state", listener);
    return () => ipcRenderer.removeListener("app:window-state", listener);
  },
});

contextBridge.exposeInMainWorld("appDiagnostics", {
  getSystemInfo: (): Promise<unknown> => ipcRenderer.invoke("app:system-info"),
  getRendererMemory: (): Promise<unknown> =>
    ipcRenderer.invoke("app:renderer-memory"),
  traceMeshEvent: (packet: unknown): void => {
    ipcRenderer.send("app:mesh-debug-trace", packet);
  },
  onRendererMemoryPressure: (handler: (packet: unknown) => void) => {
    const listener = (_evt: Electron.IpcRendererEvent, packet: unknown) => handler(packet);
    ipcRenderer.on("app:renderer-memory-pressure", listener);
    return () => ipcRenderer.removeListener("app:renderer-memory-pressure", listener);
  },
});

contextBridge.exposeInMainWorld("pythonWorkerDiagnostics", {
  getStatus: (): Promise<PythonWorkerDiagnosticsSnapshot> =>
    ipcRenderer.invoke("python-worker:diagnostics:get"),
  retry: (): Promise<PythonWorkerDiagnosticsSnapshot> =>
    ipcRenderer.invoke("python-worker:diagnostics:retry"),
});

contextBridge.exposeInMainWorld("sageService", {
  health: (scope?: "local" | "docker" | "private"): Promise<unknown> =>
    ipcRenderer.invoke("sage:health", scope),
  getStatus: (): Promise<unknown> =>
    ipcRenderer.invoke("sage:health"),
  run: (req: SageRunRequest): Promise<unknown> =>
    ipcRenderer.invoke("sage:run", req),
  cancel: (jobId: string): Promise<unknown> =>
    ipcRenderer.invoke("sage:cancel", jobId),
});

contextBridge.exposeInMainWorld("sageConsole", {
  setTrusted: (trusted: boolean, scope?: string): Promise<{ trusted: boolean }> => ipcRenderer.invoke("sage:console:trust", trusted, scope),
  run: (request: { jobId: string; code: string; scope?: string }): Promise<unknown> => ipcRenderer.invoke("sage:console:run", request),
  cancel: (jobId: string): Promise<{ ok: boolean }> => ipcRenderer.invoke("sage:console:cancel", jobId),
});

contextBridge.exposeInMainWorld("wolframTorus", Object.freeze({
  status: (probe = false, policy?:unknown) => ipcRenderer.invoke("wolfram:torus-status", probe, policy),
  openSetup: () => ipcRenderer.invoke("wolfram:torus-setup"),
  run: (request: import("./shared/wolframTorusContract").WolframTorusRequest, policy?:unknown) => ipcRenderer.invoke("wolfram:torus-run", request, policy),
  cancel: (jobId: string) => ipcRenderer.invoke("wolfram:torus-cancel", jobId),
}));

contextBridge.exposeInMainWorld("computeEngines", {
  getStatus: (): Promise<unknown> =>
    ipcRenderer.invoke("compute-engines:get-status"),
  runAction: (engineId: ComputeEngineId, action: ComputeEngineAction): Promise<unknown> =>
    ipcRenderer.invoke("compute-engines:run-action", { engineId, action }),
  openDockerGuide: (): Promise<unknown> =>
    ipcRenderer.invoke("compute-engines:open-docker-guide"),
});

contextBridge.exposeInMainWorld("appRuntime", {
  sha256Hex: runtimeFlags?.nativeSha256 === true ? (bytes: Uint8Array): string | null => {
    try { return ipcRenderer.sendSync("app:checksum:sha256", bytes) as string | null; }
    catch { return null; }
  } : undefined,
  enableGeometrySceneFocusShortcut: (enabled: boolean): void => {
    ipcRenderer.send("app:geometry-scene-focus-shortcut", enabled);
  },
  geometrySmoke: geometrySmokeEnabled,
  e2e: e2eRuntimeEnabled || meshTraceAutoRun.length > 0,
  meshTraceAutoRun: meshTraceAutoRun || null,
  meshTraceId: meshTraceId || null,
  finishMeshTrace: (packet: unknown): void => {
    ipcRenderer.send("app:mesh-trace-finished", packet);
  },
});

contextBridge.exposeInMainWorld("mathExecution", Object.freeze({
  probe: (provider: string, policy?:unknown) => ipcRenderer.invoke("math:probe", provider, policy),
  run: (provider: string, id: string, input: unknown, policy?:unknown) => ipcRenderer.invoke("math:run", provider, id, input, policy),
  cancel: (id: string) => ipcRenderer.invoke("math:cancel", id),
}));
