/** Perspective distance needed to contain a plane with a small border at any pane aspect. */
export function volumeSliceFitDistance(width: number, height: number, aspect: number, fovDegrees = 50) {
  const halfFov = Math.max(1, Math.min(170, fovDegrees)) * Math.PI / 360;
  return Math.max(.001, Math.abs(height), Math.abs(width) / Math.max(.01, aspect)) * .5 / Math.tan(halfFov) * 1.12;
}
