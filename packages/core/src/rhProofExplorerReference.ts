import { canonicalJsonStringify, sha256Checksum } from "./documentIdentity";

type SourceFile = Readonly<{ path: string; sha256: string }>;
export type RHProofExplorerReference = Readonly<{
  format: "math3d.rh-proof-explorer-reference";
  version: 1;
  repository: string;
  revision: string;
  volume: string;
  chapterId: string;
  leanSource: SourceFile;
  chapterCertificate: SourceFile;
  declaration?: Readonly<{ name: string; axiomsA: readonly string[]; axiomsO: readonly string[] }>;
  checksum: string;
}>;

const digest = /^[a-f0-9]{64}$/;
const leanName = /^[A-Za-z_][A-Za-z0-9_'.]{0,255}$/;
const hash = (value: unknown) => sha256Checksum(new TextEncoder().encode(canonicalJsonStringify(value)));
const file = (value: SourceFile, suffix: string): boolean => !!value &&
  Object.keys(value).sort().join("|") === "path|sha256" &&
  typeof value.path === "string" && value.path.length <= 256 && value.path.endsWith(suffix) &&
  value.path.split("/").every(segment => /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,100}$/.test(segment)) &&
  typeof value.sha256 === "string" && digest.test(value.sha256);

function validBody(reference: Omit<RHProofExplorerReference, "checksum">): boolean {
  const declaration = reference.declaration;
  const axioms = (value: readonly string[]) => Array.isArray(value) && value.length <= 64 &&
    value.every((name, index) => typeof name === "string" && leanName.test(name) &&
      (index === 0 || value[index - 1] < name));
  return Object.keys(reference).sort().join("|") ===
    ("chapterCertificate|chapterId|" + (declaration ? "declaration|" : "") + "format|leanSource|repository|revision|version|volume") &&
    (!declaration || (Object.keys(declaration).sort().join("|") === "axiomsA|axiomsO|name" &&
      typeof declaration.name === "string" && leanName.test(declaration.name) &&
      axioms(declaration.axiomsA) && axioms(declaration.axiomsO))) &&
    reference.format === "math3d.rh-proof-explorer-reference" && reference.version === 1 &&
    typeof reference.repository === "string" && /^[A-Za-z0-9_-]{1,39}\/[A-Za-z0-9_.-]{1,100}$/.test(reference.repository) &&
    !reference.repository.endsWith("/.") && !reference.repository.endsWith("/..") &&
    typeof reference.revision === "string" && /^[a-f0-9]{40}$/.test(reference.revision) &&
    typeof reference.volume === "string" && /^[IVXLCDM0-9]{1,12}$/.test(reference.volume) &&
    typeof reference.chapterId === "string" && /^(?:RH-)?[AFGDO]\d{2}(?:R\d*)?$/.test(reference.chapterId) &&
    file(reference.leanSource, ".lean") && file(reference.chapterCertificate, ".json");
}

export function createRHProofExplorerReference(input: Omit<RHProofExplorerReference, "format" | "version" | "checksum">) {
  const body = { format: "math3d.rh-proof-explorer-reference", version: 1, ...input } as const;
  if (!validBody(body)) throw new TypeError("Invalid commit-pinned Proof Explorer source reference.");
  return { ...body, checksum: hash(body) };
}

export function readRHProofExplorerReference(value: unknown): RHProofExplorerReference | null {
  if (!value || typeof value !== "object") return null;
  try {
    const { checksum, ...body } = value as RHProofExplorerReference;
    return validBody(body) && checksum === hash(body) ? { ...body, checksum } : null;
  } catch {
    return null;
  }
}

export function rhProofExplorerLinks(reference: RHProofExplorerReference) {
  if (!readRHProofExplorerReference(reference)) throw new TypeError("Invalid Proof Explorer source reference.");
  const prefix = "https://github.com/" + reference.repository + "/blob/" + reference.revision + "/";
  const pinned = (path: string) => prefix + path.split("/").map(encodeURIComponent).join("/");
  return { lean: pinned(reference.leanSource.path), certificate: pinned(reference.chapterCertificate.path) };
}
