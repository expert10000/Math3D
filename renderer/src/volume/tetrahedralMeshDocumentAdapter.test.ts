import { describe, expect, it } from "vitest";
import { decodeTetrahedralMeshResource } from "./tetrahedralMeshDocumentAdapter";
const encode = (points: number[][], cells: number[][]) => {
  const bytes = new Uint8Array(16 + 24*points.length + 16*cells.length), view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode("M3DT"));
  view.setUint32(4,1,true); view.setUint32(8,points.length,true); view.setUint32(12,cells.length,true);
  points.forEach((p,i) => p.forEach((v,a) => view.setFloat64(16+24*i+8*a,v,true)));
  cells.forEach((c,i) => c.forEach((v,a) => view.setUint32(16+24*points.length+16*i+4*a,v,true)));
  return bytes;
};
describe("tetrahedral resource geometry", () => {
  it("rejects same-sided cells and accepts opposite-sided neighbours", () => {
    const points = [[0,0,0],[1,0,0],[0,1,0],[0,0,1],[0,0,2]];
    expect(() => decodeTetrahedralMeshResource(encode(points,[[0,1,2,3],[0,1,2,4]]))).toThrow(/same-sided/);
    points[4] = [0,0,-1];
    const mesh = decodeTetrahedralMeshResource(encode(points,[[0,1,2,3],[0,2,1,4]]));
    expect(mesh.volume).toBeCloseTo(1/3); expect(mesh.boundary).toHaveLength(6);
  });
  it("computes bounds at the point limit without argument spreading", () => {
    const points: number[][] = [], cells: number[][] = [];
    for(let i=0;i<50000;i++) {
      points.push([2*i,0,0],[2*i+1,0,0],[2*i,1,0],[2*i,0,1]);
      cells.push([4*i,4*i+1,4*i+2,4*i+3]);
    }
    const mesh = decodeTetrahedralMeshResource(encode(points,cells));
    expect(mesh.bounds).toEqual([0,99999,0,1,0,1]);
    expect(mesh.volume).toBeCloseTo(50000/6,5);
  },15000);
});
