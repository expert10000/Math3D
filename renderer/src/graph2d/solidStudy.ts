import { checkSolid, type SolidReport } from "../../../packages/core/src/solidValidity";
import { meshInput, type MeshInput } from "../../../packages/core/src/closedMesh";
import { sha256Checksum } from "../../../packages/core/src/documentIdentity";
import { closedMeshBytes, readClosedMeshBytes, maxClosedArchiveBytes } from "./closedMeshArchive";
import type { SliceMesh } from "../../../packages/core/src/planeSlice";
export type SolidStudy = { mesh: MeshInput; report: SolidReport; selected: number };
export function encodeOperand(mesh: MeshInput) {
  const bytes = closedMeshBytes(mesh);
  let raw = "";
  for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return { encoding: "f64-u32-le/1", bytes: btoa(raw), checksum: sha256Checksum(bytes) };
}
export function decodeOperand(v: ReturnType<typeof encodeOperand>, locked?: SliceMesh) {
  if (v?.encoding !== "f64-u32-le/1" || typeof v.bytes !== "string" || v.bytes.length > 480012)
    throw Error("Invalid solid source");
  const bytes = Uint8Array.from(atob(v.bytes), (x) => x.charCodeAt(0));
  if (sha256Checksum(bytes) !== v.checksum) throw Error("Solid checksum mismatch");
  if (locked && sha256Checksum(closedMeshBytes(meshInput(locked))) !== v.checksum)
    throw Error("Archive does not match the live mesh");
  return readClosedMeshBytes(bytes);
}
const evidence = {
  installedWindows: "unverified",
  installedAndroid: "unverified",
  independentReproduction: "unverified",
};
const digest = (v: unknown) => sha256Checksum(new TextEncoder().encode(JSON.stringify(v)));
export function packStudy(data: object) {
  const payload = { ...data, evidence };
  const raw = JSON.stringify({ payload, checksum: digest(payload) });
  if (new TextEncoder().encode(raw).length > maxClosedArchiveBytes)
    throw Error("Study exceeds archive size limit");
  return raw;
}
export function unpackStudy(raw: string, method: string) {
  if (
    typeof raw !== "string" ||
    raw.length > maxClosedArchiveBytes ||
    new TextEncoder().encode(raw).length > maxClosedArchiveBytes
  )
    throw Error("Oversized study");
  const a = JSON.parse(raw),
    p = a?.payload;
  if (
    p?.method !== method ||
    a.checksum !== digest(p) ||
    JSON.stringify(p.evidence) !== JSON.stringify(evidence)
  )
    throw Error("Study version, provenance or checksum mismatch");
  return p;
}
const method = "math3d.solid-study/1";
export function saveSolidStudy({ mesh, report, selected }: SolidStudy) {
  const source = encodeOperand(mesh);
  if (source.checksum !== report.meshChecksum || !Number.isSafeInteger(selected) || !report.shells[selected])
    throw Error("Invalid source or shell selection");
  return packStudy({ method, source, report, selected });
}
export function replaySolidStudy(raw: string, locked?: SliceMesh): SolidStudy {
  const p = unpackStudy(raw, method),
    mesh = decodeOperand(p.source, locked);
  const report = checkSolid(mesh, p.report?.budget);
  if (JSON.stringify(report) !== JSON.stringify(p.report))
    throw Error("Solid results differ from recomputation");
  const study = { mesh, report, selected: p.selected };
  if (saveSolidStudy(study) !== JSON.stringify(JSON.parse(raw))) throw Error("Unexpected study fields");
  return study;
}
export function shellRows(r: SolidReport) {
  if (r.status !== "valid" || !r.search.complete || r.volume === null) throw Error("Valid solid required");
  return r.shells.map((s) => ({ id: "row_" + (s.id + 1), x: s.id, y: s.signedVolume! }));
}
export function shellCsv(r: SolidReport) {
  return (
    [
      "method,mesh_checksum,budget,status,visited,pruned,shell,first_face,parent,depth,role,genus,signed_volume,material_volume",
      ...r.shells.map((s) =>
        [
          r.method,
          r.meshChecksum,
          r.budget,
          r.status,
          r.search.examined,
          r.search.pruned,
          s.id,
          s.firstFace,
          s.parent,
          s.depth,
          s.role,
          s.genus,
          s.signedVolume,
          r.volume,
        ].join(","),
      ),
    ].join("\r\n") + "\r\n"
  );
}
