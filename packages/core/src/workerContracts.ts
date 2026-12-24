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

export type CgalMeshResponse =
  | { ok: true; positions: number[]; indices: number[]; scalars?: { name: string; values: number[] }[] }
  | { ok: false; error: string };

export type CgalValidateMeshRequest = {
  jobId: string;
  positions: ArrayBuffer | ArrayBufferView;
  indices: ArrayBuffer | ArrayBufferView;
  options?: {
    selfIntersectionSampleLimit?: number;
  };
};

export type CgalValidateMeshResponse =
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

export type CgalRepairSummary = {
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

export type CgalRepairMeshResponse =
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

export type CgalRemeshSummary = {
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

export type CgalRemeshMeshResponse =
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

export type CgalBooleanSummary = {
  operation: CgalBooleanOperation;
  kernel: "native-cgal" | "vtk-validated";
  inputAFaces: number;
  inputBFaces: number;
  outputFaces: number;
  diagnostics: string[];
  warnings: string[];
};

export type CgalBooleanMeshResponse =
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

export type CgalHealthResponse = { ok: boolean; error?: string };
export type CgalPingResponse = { ok: boolean; pong?: boolean; error?: string };
export const WORKER_CAPABILITY_IDS = [
  "jobs.async",
  "jobs.cancel",
  "cgal.health",
  "cgal.mesh",
  "cgal.geodesic-heat",
  "vtk.preview-implicit",
  "vtk.clean-normals",
  "vtk.decimate",
  "vtk.smooth",
  "vtk.boolean",
  "volume.slice",
  "volume.isosurface",
  "volume.distance",
  "volume.streamlines",
] as const;
export type WorkerCapabilityId = (typeof WORKER_CAPABILITY_IDS)[number];
export type WorkerEngineIdentity = {
  id: string;
  version: string;
};
export type CgalVersionResponse = {
  ok: boolean;
  version?: string;
  protocol?: string;
  serverVersion?: string;
  engine?: WorkerEngineIdentity;
  capabilities?: WorkerCapabilityId[];
  error?: string;
};
export type CgalStopResponse = { ok: boolean; error?: string };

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

export type GeodesicHeatResponse =
  | { ok: true; polyline: number[][]; length: number; phi_vertex?: number[] }
  | { ok: false; error: string };

export type GeodesicSurfaceLocation = {
  face: number;
  bary: [number, number, number];
  vertex?: number;
  sourceKind?: "selected-vertex" | "selected-point" | "selection-set";
};

export type GeodesicSurfacePathRequest = {
  jobId: string;
  mesh: { V: number[][]; F: number[][] };
  sources: GeodesicSurfaceLocation[];
  target: GeodesicSurfaceLocation;
};

export type GeodesicSurfacePathResponse =
  | {
      ok: true;
      method: "cgal-surface-shortest-path";
      polyline: number[][];
      length: number;
      sourceIndex: number;
      source: GeodesicSurfaceLocation;
      target: GeodesicSurfaceLocation;
    }
  | { ok: false; error: string; disconnected?: boolean };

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

export type WorkerComputeJobStatus = "queued" | "running" | "succeeded" | "failed" | "cancelled";

export type VtkPreviewJobRequest = {
  jobId: string;
  operation: "vtk.preview-implicit";
  inputHash: string;
  sceneId: string;
  sceneSchemaVersion: number;
  parameters: Omit<VtkPreviewRequest, "jobId">;
};

export type VtkPreviewJobSnapshot = {
  jobId: string;
  operation: "vtk.preview-implicit";
  inputHash: string;
  sceneId: string;
  sceneSchemaVersion: number;
  status: WorkerComputeJobStatus;
  progress: number;
  phase?: string;
  message?: string;
  createdAt: number;
  updatedAt: number;
  engine?: WorkerEngineIdentity;
  result?: VtkMeshResponse;
  error?: string;
  diagnostics?: string[];
};

export type SliceAxis = "x" | "y" | "z";

export type VtkVolumeSliceRequest = {
  jobId: string;
  dims: [number, number, number];
  scalars: ArrayBuffer | ArrayBufferView;
  axis?: SliceAxis;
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
  | { ok: true; lines: [number, number, number][][] }
  | { ok: false; error: string };

export type MeshContract = {
  positions: ArrayBuffer | ArrayBufferView | number[];
  indices: ArrayBuffer | ArrayBufferView | number[];
  normals?: ArrayBuffer | ArrayBufferView | number[];
  scalars?: { name: string; values: ArrayBuffer | ArrayBufferView | number[] }[];
};

export type MeshResult = MeshContract & {
  vertexCount?: number;
  triCount?: number;
};

export type WorkerRequest =
  | { kind: "cgal.mesh"; payload: Omit<CgalMeshRequest, "jobId"> }
  | { kind: "cgal.validate"; payload: Omit<CgalValidateMeshRequest, "jobId"> }
  | { kind: "cgal.repair"; payload: Omit<CgalRepairMeshRequest, "jobId"> }
  | { kind: "cgal.remesh"; payload: Omit<CgalRemeshMeshRequest, "jobId"> }
  | { kind: "cgal.boolean"; payload: Omit<CgalBooleanMeshRequest, "jobId"> }
  | { kind: "cgal.geodesic-heat"; payload: Omit<GeodesicHeatRequest, "jobId"> }
  | { kind: "cgal.geodesic-surface-path"; payload: Omit<GeodesicSurfacePathRequest, "jobId"> }
  | { kind: "vtk.preview-implicit"; payload: Omit<VtkPreviewRequest, "jobId"> }
  | { kind: "vtk.clean-normals"; payload: Omit<VtkMeshRequest, "jobId"> }
  | { kind: "vtk.decimate"; payload: Omit<VtkMeshRequest, "jobId"> }
  | { kind: "vtk.smooth"; payload: Omit<VtkMeshRequest, "jobId"> }
  | { kind: "vtk.boolean"; payload: Omit<VtkBooleanRequest, "jobId"> }
  | { kind: "vtk.volume.slice"; payload: Omit<VtkVolumeSliceRequest, "jobId"> }
  | { kind: "vtk.volume.isosurface"; payload: Omit<VtkVolumeIsosurfaceRequest, "jobId"> }
  | { kind: "vtk.volume.distance"; payload: Omit<VtkVolumeDistanceRequest, "jobId"> }
  | { kind: "vtk.volume.streamlines"; payload: Omit<VtkVolumeStreamlinesRequest, "jobId"> };

export type WorkerResponse =
  | CgalMeshResponse
  | CgalValidateMeshResponse
  | CgalRepairMeshResponse
  | CgalRemeshMeshResponse
  | CgalBooleanMeshResponse
  | GeodesicHeatResponse
  | GeodesicSurfacePathResponse
  | VtkMeshResponse
  | VtkVolumeSliceResponse
  | VtkVolumeIsosurfaceResponse
  | VtkVolumeDistanceResponse
  | VtkVolumeStreamlinesResponse;
