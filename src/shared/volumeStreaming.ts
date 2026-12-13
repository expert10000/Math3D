export type VolumeStreamTriple = [number, number, number];
export type VolumeStreamScalar = "float32" | "float64" | "int32" | "uint32" | "int16" | "uint16" | "int8" | "uint8";
export type VolumeStreamMetadata = {
  dimensions: VolumeStreamTriple; spacing: VolumeStreamTriple; origin: VolumeStreamTriple;
  direction: [number,number,number,number,number,number,number,number,number];
  centering: "point" | "cell"; scalarType: VolumeStreamScalar; components: number;
  coordinateSystem: string; positionUnits: string; valueUnits: string;
  byteOrder: "little-endian" | "big-endian";
  missingValuePolicy: "none" | "nan" | "sentinel"; missingValueSentinel: number | null;
};
export type VolumeStreamSource = { id: string; fileName: string; format: "raw" | "npy";
  byteLength: number; metadata: VolumeStreamMetadata; versionToken:string; maxScanThresholds: number;
  tileRanking: { edge: number; tileCount: number; maxTiles: number; maxResults: number } };
export type VolumeStreamOperation = { sourceId: string; requestId: string; component: number };
export type VolumeStreamRequest = VolumeStreamOperation & { origin: VolumeStreamTriple; size: VolumeStreamTriple };
export type VolumeStreamRegion = VolumeStreamRequest & { values: Float32Array | Float64Array;
  bytesRead: number; maxReadBytes: number; sourceBytes: number };
export type VolumeStreamScanRequest = VolumeStreamOperation & {
  thresholds: number[]; locateMatches?: boolean; rankTiles?: boolean; countIsoEdges?: boolean; measureThresholdRegion?: boolean;
};
export type VolumeStreamScanProgress = {
  sourceId: string;
  requestId: string;
  bytesRead: number;
  payloadBytes: number;
};
/** Inclusive, zero-based bounds and the first matching sample in file order. */
export type VolumeStreamMatchBounds = {
  min: VolumeStreamTriple;
  max: VolumeStreamTriple;
  first: VolumeStreamTriple;
};
export type VolumeThresholdCounts = {
  threshold: number;
  belowCount: number;
  equalCount: number;
  aboveCount: number;
  aboveBounds?: VolumeStreamMatchBounds | null;
};
export type VolumeStreamRankedTile = Pick<VolumeStreamRequest, "origin" | "size"> & { aboveCount: number };
export type VolumeStreamTileRanking = {
  matchingTileCount: number;
  counterBytes: number;
  tiles: VolumeStreamRankedTile[];
};
export type VolumeStreamIsoCrossings = {
  axisCounts: VolumeStreamTriple;
  crossingEdgeCount: number;
  neighborBytesRead: number;
  scratchBytes: number;
};
export type VolumeStreamThresholdRegion = {
  faceCounts: { known: VolumeStreamTriple; missing: VolumeStreamTriple; exterior: VolumeStreamTriple };
  neighborBytesRead: number;
  scratchBytes: number;
};
export type VolumeStreamScan = VolumeStreamOperation & {
  versionToken: string;
  finiteCount: number;
  missingCount: number;
  minimum: number | null;
  maximum: number | null;
  counts: VolumeThresholdCounts[];
  tileRanking?: VolumeStreamTileRanking;
  isoCrossings?: VolumeStreamIsoCrossings;
  thresholdRegion?: VolumeStreamThresholdRegion;
  bytesRead: number;
  maxReadBytes: number;
};
export type VolumeStreamResponse<T> = {ok:true; value:T} | {ok:false; error:string; cancelled?:boolean};
export type VolumeStreamApi = {
  open: () => Promise<VolumeStreamResponse<VolumeStreamSource>>;
  read: (request: VolumeStreamRequest) => Promise<VolumeStreamResponse<VolumeStreamRegion>>;
  scan: (request: VolumeStreamScanRequest) => Promise<VolumeStreamResponse<VolumeStreamScan>>;
  onScanProgress: (listener: (progress: VolumeStreamScanProgress) => void) => () => void;
  cancel: (sourceId: string, requestId: string) => Promise<void>;
  close: (sourceId: string) => Promise<void>;
};
export const VOLUME_STREAM_REGION_EDGE = 128;
export const VOLUME_STREAM_MAX_THRESHOLDS = 16;
export const VOLUME_STREAM_SCALAR_BYTES: Readonly<Record<VolumeStreamScalar,number>> = {
  float32:4,float64:8,int32:4,uint32:4,int16:2,uint16:2,int8:1,uint8:1,
};
