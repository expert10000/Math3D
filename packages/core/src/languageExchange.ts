import { assertAdmittedTree } from "./languagePlan";
import { structuralHash } from "./documentIdentity";
import { parseSessionProgram, type SyntaxNode } from "./languageParser";
import { planLanguage } from "./languagePlan";
import { validSceneId, isSceneHead } from "./languageGeometry";
import { panelHeads } from "./languagePanel";
import { languageFixtures } from "./languageFixtures";

const admitted = new Set<string>(
  languageFixtures.filter((f) => f.profile === "WL-Core" || f.profile === "WL-Graphics").map((f) => f.head),
);
export function portableProgram(original: string, placements: readonly string[] = []) {
  const parsed = parseSessionProgram(original);
  assertAdmittedTree(parsed.root);
  const omissions: { head: string; reason: string; offset: number }[] = [];
  const references = new Set<string>(),
    created = new Set<string>(),
    statements: string[] = [];
  const plan = planLanguage(original, { frontend: true });
  if (placements.length > 32 || placements.some((p) => !validSceneId(p))) throw Error("Invalid placement ID");
  for (const p of placements) omissions.push({ head: p, reason: "Math3D toolbar placement", offset: -1 });
  for (const statement of parsed.root.args) {
    const before = omissions.length;
    function inspect(n: SyntaxNode) {
      if (n.kind === "call") {
        if (isSceneHead(n.text) && n.args[0]?.kind === "string") {
          const id = n.args[0].text.slice(1, -1);
          if (!validSceneId(id)) throw Error("Invalid reference");
          if (n.text === "M3DSceneAdd") created.add(id);
          else if (!created.has(id)) references.add(id);
        }
        if (!admitted.has(n.text) || panelHeads.includes(n.text))
          omissions.push({
            head: n.text,
            reason: n.text.startsWith("M3D") ? "Math3D operation" : "Host or unsupported signature",
            offset: n.span.start,
          });
      }
      n.args.forEach(inspect);
    }
    inspect(statement);
    for (const d of plan.diagnostics.filter(
      (d) => d.span.start >= statement.span.start && d.span.start < statement.span.end,
    ))
      omissions.push({ head: statement.text, reason: d.message, offset: d.span.start });
    if (omissions.length === before)
      statements.push(original.slice(statement.span.start, statement.span.end));
  }
  if (plan.status !== "ready" && !omissions.length) throw Error("Cannot export an invalid program.");
  // A removed statement can bind names used later. Withhold the entire dependent program.
  const source = omissions.some((o) => o.offset >= 0)
    ? ""
    : statements.join(";\n") + (parsed.suppressed ? ";" : "");
  const manifest = {
    format: "math3d.language-export.v1",
    original,
    source,
    placements: [...placements],
    references: [...references],
    omissions,
    lossless: !omissions.length,
    provider: "native",
    requiresReview: true,
  };
  return { ...manifest, checksum: structuralHash(manifest) };
}

/** Parse only. No session, frontend, provider or scene executor is created here. */
export function readPortableProgram(
  text: string,
  available: readonly string[] = [],
  mapping: ReadonlyMap<string, string> = new Map(),
) {
  if (typeof text !== "string" || text.length > 65536) throw Error("Manifest limit");
  const data = JSON.parse(text);
  if (
    !data ||
    typeof data.original !== "string" ||
    !Array.isArray(data.placements) ||
    data.placements.some((p: unknown) => typeof p !== "string")
  )
    throw Error("Malformed manifest");
  const expected = portableProgram(data.original, data.placements);
  if (structuralHash(expected) !== structuralHash(data)) throw Error("Manifest changed");
  const resolved = expected.references.map((id) => {
    const target = mapping.get(id) ?? id;
    if (!validSceneId(target) || !available.includes(target)) throw Error("Unresolved reference " + id);
    return { id, target };
  });
  return { source: expected.source, resolved, omissions: expected.omissions };
}
