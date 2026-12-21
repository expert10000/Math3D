// Inputs are the indexed, nondegenerate grid triangles built by surfaceMeshStudy.
// Do not use the masked estimator for topology: poles and boundary vertices count.
export function meshGaussBonnet(p: Float32Array, f: Uint32Array) {
  const V = p.length / 3,
    F = f.length / 3;
  const angles = new Float64Array(V),
    edges = new Map<number, number>();
  for (let i = 0; i < f.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = f[i + k],
        b = f[i + ((k + 1) % 3)],
        c = f[i + ((k + 2) % 3)];
      const key = Math.min(a, b) * V + Math.max(a, b);
      edges.set(key, 1 + (edges.get(key) ?? 0));
      const [x, y, z] = [0, 1, 2].map((j) => p[3 * b + j] - p[3 * a + j]);
      const [u, v, w] = [0, 1, 2].map((j) => p[3 * c + j] - p[3 * a + j]);
      angles[a] += Math.atan2(
        Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u),
        x * u + y * v + z * w,
      );
    }
  const boundary = new Set<number>();
  for (const [key, count] of edges) {
    if (count > 2) throw Error("Non-manifold grid edge");
    if (count === 1) {
      boundary.add(Math.floor(key / V));
      boundary.add(key % V);
    }
  }
  let interior = 0,
    turning = 0;
  angles.forEach((angle, i) => {
    if (boundary.has(i)) turning += Math.PI - angle;
    else interior += 2 * Math.PI - angle;
  });
  const chi = V - edges.size + F,
    expected = 2 * Math.PI * chi;
  return {
    chi,
    edges: edges.size,
    boundaryVertices: boundary.size,
    interior,
    turning,
    expected,
    residual: interior + turning - expected,
  };
}
