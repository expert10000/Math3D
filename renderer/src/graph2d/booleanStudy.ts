import {
  booleanSolid,
  solidOperations,
  type SolidBooleanReport,
  type SolidOperation,
} from "../../../packages/core/src/solidBoolean";
import { meshInput, exampleBox, type MeshInput } from "../../../packages/core/src/closedMesh";
import { closedMeshBytes } from "../../../packages/core/src/closedMeshReference";
import { sha256Checksum } from "../../../packages/core/src/documentIdentity";
import type { SliceMesh } from "../../../packages/core/src/planeSlice";
import { decodeOperand, encodeOperand, packStudy, unpackStudy } from "./solidStudy";

export type BooleanStudy = { a: MeshInput; b: MeshInput; report: SolidBooleanReport; face: number };
export const cutters = ["Offset box", "Inside box", "Disjoint box", "Same as A", "Edge contact"] as const;
export type Cutter = (typeof cutters)[number];
export function cutterMesh(name: Cutter, a: SliceMesh) {
  if (name === "Same as A") return meshInput(a);
  const b = exampleBox();
  const shift =
    name === "Offset box"
      ? [1, 0.5, 1]
      : name === "Inside box"
        ? [0.5, 0.75, 1]
        : name === "Disjoint box"
          ? [4, 0, 0]
          : [2, 3, 0];
  return { ...b, positions: b.positions.map((x, i) => x * (name === "Inside box" ? 0.5 : 1) + shift[i % 3]) };
}
export function runBooleanStudy(
  a: SliceMesh,
  b: SliceMesh,
  operation: SolidOperation,
  budget: number,
): BooleanStudy {
  const report = booleanSolid(a, b, operation, budget);
  return { a: meshInput(a), b: meshInput(b), report, face: report.mesh ? 0 : -1 };
}
const method = "math3d.boolean-study/1";
export const outputChecksum = (r: SolidBooleanReport) =>
  r.mesh ? sha256Checksum(closedMeshBytes(r.mesh)) : null;
export function saveBooleanStudy({ a, b, report, face }: BooleanStudy) {
  const x = encodeOperand(a),
    y = encodeOperand(b);
  if (x.checksum !== report.inputs[0].checksum || y.checksum !== report.inputs[1].checksum)
    throw Error("Stale Boolean operands");
  if (!Number.isSafeInteger(face) || (report.mesh ? !report.sources[face] : face !== -1))
    throw Error("Invalid output face selection");
  const { mesh, ...summary } = report;
  return packStudy({ method, a: x, b: y, summary, face, output: mesh ? outputChecksum(report) : null });
}
export function replayBooleanStudy(raw: string, locked?: SliceMesh) {
  const p = unpackStudy(raw, method);
  if (!solidOperations.includes(p.summary?.operation)) throw Error("Unknown operation");
  const a = decodeOperand(p.a, locked),
    b = decodeOperand(p.b);
  const study = { ...runBooleanStudy(a, b, p.summary.operation, p.summary.budget), face: p.face };
  if (saveBooleanStudy(study) !== JSON.stringify(JSON.parse(raw)))
    throw Error("Recomputed Boolean evidence differs");
  return study;
}
export function booleanRows(r: SolidBooleanReport) {
  if (r.volume === null || r.status === "withheld") throw Error("Result withheld");
  return [...r.inputs.map((i) => i.volume!), r.volume].map((y, x) => ({ id: "row_" + (x + 1), x, y }));
}
export function booleanCsv(r: SolidBooleanReport) {
  const [a, b] = r.inputs;
  const meta = [
    r.method,
    r.operation,
    r.status,
    r.budget,
    a.checksum,
    b.checksum,
    outputChecksum(r),
    a.volume,
    b.volume,
    r.volume,
  ];
  return (
    [
      "method,operation,status,budget,checksum_a,checksum_b,checksum_output,volume_a,volume_b,volume_output,output_face,operand,source_face",
      ...(r.sources.length
        ? r.sources.map((s, i) => [...meta, i, s.operand, s.face].join(","))
        : [[...meta, "", "", ""].join(",")]),
    ].join("\r\n") + "\r\n"
  );
}
