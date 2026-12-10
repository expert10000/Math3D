import type { Image2D, PolylineSet, SurfaceMesh } from "./renderPrimitives";
export type { DatasetKind, SurfaceType } from "@math3d/core";
import type { VolumeSdfMetadata, VolumeRepresentation } from "../volume/contracts";
import type { ManagedVolumeArray } from "../volume/typedArrayStore";
import type { ScientificVolumeMetadata } from "../volume/scientificIO";

export type SurfaceScalarField = {
  name: string;
  values: Float32Array | number[];
};

export type SurfaceVectorField = {
  name: string;
  values: Float32Array | number[];
  itemSize?: number;
};

export type SurfaceFields = {
  scalars?: SurfaceScalarField[];
  vectors?: SurfaceVectorField[];
};

export type MeshDataset = {
  kind: "mesh";
  surfaceType: "mesh";
  mesh: SurfaceMesh;
  fields?: SurfaceFields | null;
};

export type VolumeGrid = {
  dims: [number, number, number];
  scalars: Float32Array | Float64Array;
  spacing?: [number, number, number];
  origin?: [number, number, number];
  /** Row-major index-to-world direction matrix. */
  direction?: [number, number, number, number, number, number, number, number, number];
  centering?: "point" | "cell";
};

export type VectorGrid = {
  dims: [number, number, number];
  vectors: Float32Array;
  spacing?: [number, number, number];
  origin?: [number, number, number];
  /** Row-major index-to-world direction matrix. */
  direction?: [number, number, number, number, number, number, number, number, number];
  centering?: "point" | "cell";
};

export type VolumeFields = {
  scalars?: { name: string; values: Float32Array | number[] }[];
};

export type VolumeDataset = {
  kind: "volume";
  grid: VolumeGrid;
  fields?: VolumeFields | null;
  derived?: { slice?: Image2D | null } | null;
  label?: string;
  note?: string;
  distanceSigned?: boolean;
  sourceId?: string;
  sourceRepresentation?: VolumeRepresentation;
  sdf?: VolumeSdfMetadata;
  /** Exact canonical samples for a restored native source whose viewer grid is derived. */
  canonicalValues?: ManagedVolumeArray;
  spatialUnits?: {positionUnits: string; valueUnits: string; coordinateSystem: string};
  streamed?: {
    source: import("../../../src/shared/volumeStreaming").VolumeStreamSource;
    origin: [number,number,number]; size: [number,number,number]; component: number;
    bytesRead: number; maxReadBytes: number;
  };
  scientific?: {
    format: "raw" | "npy" | "vti";
    scalarType: string;
    components: number;
    positionUnits: string;
    valueUnits: string;
    externalReference: { fileName: string; byteLength: number; contentHash: string };
    /** Authoritative imported samples; the main grid is one explicitly selected component. */
    sourceValues?: ManagedVolumeArray;
    metadata?: ScientificVolumeMetadata;
    selectedComponent?: number;
  };
};

export type Dataset = MeshDataset | VolumeDataset;

export type SurfaceDerivedView =
  | { kind: "polylines"; data: PolylineSet }
  | { kind: "scalarField"; data: SurfaceScalarField }
  | { kind: "vectorField"; data: SurfaceVectorField }
  | { kind: "image"; data: Image2D };
