import { Matrix4, Vector3, type BufferAttribute, type BufferGeometry, type Mesh } from "three";
import { getNonIndexedDrawCount, type SurfaceSample } from "./surfaceSampling";

type SampleEntry = { index: number; point: Vector3 };
type Axis = "x" | "y" | "z";
type SampleNode = SampleEntry & { axis: Axis; left: SampleNode | null; right: SampleNode | null };
const axes: readonly Axis[] = ["x", "y", "z"];

function buildSampleTree(entries: SampleEntry[], depth = 0): SampleNode | null {
  if (!entries.length) return null;
  const axis = axes[depth % axes.length];
  entries.sort((a, b) => a.point[axis] - b.point[axis]);
  const middle = Math.floor(entries.length / 2);
  return { ...entries[middle], axis, left: buildSampleTree(entries.slice(0, middle), depth + 1),
    right: buildSampleTree(entries.slice(middle + 1), depth + 1) };
}

function nearestSample(root: SampleNode, point: Vector3) {
  let bestIndex = root.index;
  let bestDistance = Infinity;
  function visit(node: SampleNode | null) {
    if (!node) return;
    const distance = node.point.distanceToSquared(point);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = node.index;
    }
    const delta = point[node.axis] - node.point[node.axis];
    visit(delta < 0 ? node.left : node.right);
    if (delta * delta < bestDistance) visit(delta < 0 ? node.right : node.left);
  }
  visit(root);
  return bestIndex;
}

type Projection = { samples: readonly SurfaceSample[]; matrix: Matrix4; indices: Int32Array };
const projections = new WeakMap<BufferGeometry, Projection>();

/** Project a sampled field to the drawn vertices of the same mesh in world space. */
export function projectSurfaceSampleValues(mesh: Mesh, samples: readonly SurfaceSample[], values: ArrayLike<number>) {
  const geometry = mesh.geometry;
  const positions = geometry.getAttribute("position") as BufferAttribute | undefined;
  if (!positions || values.length !== samples.length) return null;
  mesh.updateWorldMatrix(true, false);
  let projection = projections.get(geometry);
  if (projection?.samples !== samples || !projection.matrix.equals(mesh.matrixWorld)) {
    const meshKey = mesh.userData.__surfaceMeshOverrideId ?? mesh.uuid;
    const entries = samples.flatMap((sample, index) => sample.meshKey === meshKey ? [{ index, point: sample.position }] : []);
    const tree = buildSampleTree(entries);
    if (!tree) return null;
    const indices = new Int32Array(positions.count).fill(-1);
    const drawnCount = getNonIndexedDrawCount(geometry, positions) ?? positions.count;
    const point = new Vector3();
    for (let vertex = 0; vertex < drawnCount; vertex++) {
      point.fromBufferAttribute(positions, vertex).applyMatrix4(mesh.matrixWorld);
      indices[vertex] = nearestSample(tree, point);
    }
    // Preserve the actual sample at every recorded vertex, including coincident vertices.
    samples.forEach(({ meshKey: key, vertexIndex }, index) => {
      if (key === meshKey && vertexIndex !== undefined && vertexIndex < drawnCount) indices[vertexIndex] = index;
    });
    projection = { samples, matrix: mesh.matrixWorld.clone(), indices };
    projections.set(geometry, projection);
  }
  return Float32Array.from(projection.indices, (index) => index < 0 ? NaN : values[index]);
}
