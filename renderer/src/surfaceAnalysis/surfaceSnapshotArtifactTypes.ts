export const MAX_SURFACE_ARTIFACT_BYTES = 64 * 1024 * 1024;
// Packages escape the exact inner JSON and repeat small receipt metadata.
export const MAX_SURFACE_PORTABLE_FILE_BYTES = 192 * 1024 * 1024;

export type SurfaceSnapshotArtifact = Readonly<{
  version: 1;
  id: string;
  byteLength: number;
  encoding: "math3d.surface-snapshot-json.v1";
}>;

export const surfaceSnapshotFingerprint = (artifact: SurfaceSnapshotArtifact) => artifact.id.slice(7, 19);

export const isSurfaceSnapshotArtifact = (value: unknown): value is SurfaceSnapshotArtifact => {
  if (!value || typeof value !== "object") return false;
  const artifact = value as SurfaceSnapshotArtifact;
  return artifact.version === 1 && /^sha256:[0-9a-f]{64}$/.test(artifact.id) &&
    Number.isSafeInteger(artifact.byteLength) && artifact.byteLength > 0 && artifact.byteLength <= MAX_SURFACE_ARTIFACT_BYTES &&
    artifact.encoding === "math3d.surface-snapshot-json.v1";
};
