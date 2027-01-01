export type RHCameraVector = readonly [number, number, number];

/** Coordinates relative to the rendered mesh's bounding sphere. */
export type RHSurfaceCamera = Readonly<{
  eye: RHCameraVector;
  target: RHCameraVector;
}>;

export function validRHSurfaceCamera(value: unknown): value is RHSurfaceCamera {
  if (!value || typeof value !== "object" || Object.keys(value).length !== 2) return false;
  const { eye, target } = value as RHSurfaceCamera;
  const valid = (point: RHCameraVector) => Array.isArray(point) && point.length === 3 &&
    [point[0], point[1], point[2]].every(n => Number.isFinite(n) && Math.abs(n) <= 1000);
  return valid(eye) && valid(target) && Math.hypot(
    eye[0] - target[0], eye[1] - target[1], eye[2] - target[2],
  ) >= .001;
}
