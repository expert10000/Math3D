import {
  createGraph2DWorkspaceProject,
  createMath3DProject,
  createMixedWorkspaceDocument,
  createProjectNote,
  upsertMath3DProjectNote,
  upsertMath3DProjectGraphReport,
  parseMath3DProject,
  serializeMath3DProject,
  structuralHash,
  type Graph2DDocument,
  type Math3DProject,
  type Graph2DCurvePromotion,
  type ProjectGraphReport,
} from "@math3d/core";
import { allLinks, restoreSection, type History } from "./sectionHistory";
import {
  liftSection,
  linkStatus,
  matchVisit,
  regularWalks,
} from "./linkedSections";
const title = "Linked sections · recipe ";
export function buildSectionProject(
  doc: Graph2DDocument,
  state: History,
  stableKey: string,
  loop?: { curve: Graph2DCurvePromotion; report: ProjectGraphReport },
) {
  const raw = JSON.stringify(state);
  const history = restoreSection(raw, doc.identity.id);
  if (doc.source.objects.some((p) => p.kind === "point-series"))
    throw Error(
      "This graph needs external point tables. Save a self-contained graph for portable sections.",
    );
  const base = createGraph2DWorkspaceProject(doc);
  const curves = allLinks(history).map((l) => {
    if (linkStatus(doc, l, l.source) !== "current")
      throw Error(
        "Resolve edited or missing objects before saving a linked project",
      );
    const key =
      l.source.kind === "fields"
        ? matchVisit(regularWalks(doc, l), l.visit)
        : undefined;
    return liftSection(doc, l, l.source, key);
  });
  if (loop) {
    if (
      loop.report.source.structuralHash !== doc.identity.structuralHash ||
      loop.report.source.revision !== doc.identity.revision
    )
      throw Error("Measure the loop again on the current Graph");
    curves.push(loop.curve);
  }
  const workspace = createMixedWorkspaceDocument({
    ...base,
    entries: [
      ...base.entries,
      ...curves.map((c) => ({
        module: "curve" as const,
        checkpoint: c.document,
        expected: c.document.identity,
        replay: null,
      })),
    ],
    relations: curves.map((p) => p.relation),
  });
  let project = createMath3DProject(workspace, {
    stableKey,
    title: "Linked sections · " + allLinks(history).length + " cuts",
  });
  if (loop) project = upsertMath3DProjectGraphReport(project, loop.report);
  // Keep the existing v1 Project schema. Split Unicode safely within the native Project Note limit.
  const payload = JSON.stringify({
    format: "math3d.sections/1",
    source: doc.identity,
    digest: structuralHash(history),
    history,
  });
  const chars = Array.from(payload);
  for (let i = 0; i < chars.length; i += 3000) {
    const part = i / 3000;
    const note = createProjectNote({
      projectId: project.identity.id,
      kind: "text",
      title: title + part,
      body: chars.slice(i, i + 3000).join(""),
      createdAt: Date.now(),
      stableKey: ["sections", part],
    });
    project = upsertMath3DProjectNote(project, note);
  }
  return project;
}
export function readSectionProject(project: Math3DProject) {
  const notes = (project.notes ?? [])
    .filter((n) => n.title.startsWith(title))
    .sort(
      (a, b) =>
        Number(a.title.slice(title.length)) -
        Number(b.title.slice(title.length)),
    );
  if (!notes.length || notes.some((n, i) => n.title !== title + i))
    throw Error("Incomplete section recipe");
  const data = JSON.parse(notes.map((n) => n.body).join(""));
  const entry = project.workspace.entries.find(
    (p) => p.module === "graph2d" && p.expected.id === data.source?.id,
  );
  if (
    data.format !== "math3d.sections/1" ||
    !entry ||
    structuralHash(entry.expected) !== structuralHash(data.source) ||
    structuralHash(data.history) !== data.digest
  )
    throw Error("Project and saved section revision differ");
  const graph = entry.checkpoint as Graph2DDocument;
  const history = restoreSection(
    JSON.stringify(data.history),
    graph.identity.id,
  );
  for (const l of allLinks(history)) {
    if (linkStatus(graph, l, l.source) !== "current")
      throw Error("Dangling or edited section");
    const relation = project.workspace.relations.find(
      (r) =>
        r.operation === "graph2d.promote-curve" &&
        (r.parameters as { sourceObjectId?: string }).sourceObjectId === l.id,
    );
    if (!relation) throw Error("Missing Curve dependency");
  }
  return { history, graph, project };
}
export function importSectionProject(raw: string) {
  if (raw.length > 8_000_000)
    throw Error("Study exceeds the portable section limit");
  const project = parseMath3DProject(raw);
  return readSectionProject(project);
}
export function sectionBytes(project: Math3DProject) {
  const raw = serializeMath3DProject(project);
  importSectionProject(raw);
  return raw;
}
