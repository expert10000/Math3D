import { BufferAttribute, type BufferGeometry } from "three";

/** Keep invalid evaluator samples out of rendering, normals and scientific sample sets. */
export function maskInvalidSurfaceGeometry(geometry: BufferGeometry): void {
  const positions = geometry.getAttribute("position");
  if (!positions) return;
  const valid = new Uint8Array(positions.count);
  for (let i = 0; i < positions.count; i++) {
    valid[i] = Number(Number.isFinite(positions.getX(i)) && Number.isFinite(positions.getY(i)) && Number.isFinite(positions.getZ(i)));
  }
  const indices = geometry.getIndex();
  const kept: number[] = [];
  const count = indices?.count ?? positions.count;
  for (let i = 0; i + 2 < count; i += 3) {
    const a = indices ? indices.getX(i) : i;
    const b = indices ? indices.getX(i + 1) : i + 1;
    const c = indices ? indices.getX(i + 2) : i + 2;
    if (valid[a] && valid[b] && valid[c]) kept.push(a, b, c);
  }
  if (valid.some(value => !value)) {
    const remap = new Int32Array(positions.count).fill(-1);
    for (const index of kept) remap[index] = 0;
    const retained: number[] = [];
    for (let i = 0; i < remap.length; i++) if (remap[i] === 0) { remap[i] = retained.length; retained.push(i); }
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      const values = new Float32Array(retained.length * attribute.itemSize);
      retained.forEach((index, output) => {
        for (let component = 0; component < attribute.itemSize; component++)
          values[output * attribute.itemSize + component] = attribute.array[index * attribute.itemSize + component];
      });
      geometry.setAttribute(name, new BufferAttribute(values, attribute.itemSize));
    }
    geometry.setIndex(kept.map(index => remap[index]));
    geometry.setAttribute("surfaceValidity", new BufferAttribute(new Uint8Array(retained.length).fill(1), 1));
  } else {
    geometry.setIndex(kept);
    geometry.setAttribute("surfaceValidity", new BufferAttribute(valid, 1));
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}
