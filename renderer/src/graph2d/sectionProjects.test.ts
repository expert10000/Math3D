import { it, expect } from "vitest";
import {
  applyGraph2DAuthoring,
  createEmptyGraph2DDocument,
  structuralHash,
  type Graph2DAuthoringAction,
} from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";
import {
  buildSectionProject,
  importSectionProject,
  sectionBytes,
} from "./sectionProjects";
import { activate, recordSection, type History } from "./sectionHistory";
import {
  sectionDraft,
  predictLink,
  regularWalks,
  walkVisit,
  matchVisit,
  liftSection,
  type CutSource,
} from "./linkedSections";
import { previewUpdates, confirmUpdates } from "./sectionUpdates";
import { loopVisits } from "./sectionVisits";
import { experiment, examples } from "../kernel/experiment";
import { studyDraft, sourceKey } from "./experimentProjection";
import { buildGraphRevolutionStudy } from "../projects/graphRevolutionStudy";
import { revolution } from "./experimentLinks";
const ring = (h: number, R = 3): CutSource => ({
  kind: "ring",
  cut: { R, r: 1, h, angle: 45, branch: 1 },
});
function fixture() {
  const adapter = new Graph2DCommandAdapter(
    createEmptyGraph2DDocument("section-tests"),
  );
  const doc = () => adapter.document();
  function commit(action: Graph2DAuthoringAction) {
    return adapter.commitScene(
      applyGraph2DAuthoring(doc(), action),
      action.type,
    );
  }
  function add(s: CutSource) {
    const a = sectionDraft(s),
      link = predictLink(doc(), s, a);
    commit(a);
    return link;
  }
  return { adapter, doc, commit, add };
}
it("GC85/86 retains the driver interval through promotion and rejects ambiguous correspondence", () => {
  const { doc, add } = fixture();
  for (const b of [1, 2]) {
    const s: CutSource = {
      kind: "fields",
      f: "y-x^2",
      g: "0",
      bound: 5,
      driver: { min: -b, max: b, includeMin: true, includeMax: true },
    };
    const l = add(s),
      paths = regularWalks(doc(), l);
    expect(paths.length).toBeGreaterThan(0);
    const v = walkVisit(paths, paths[0].key, true);
    expect(matchVisit([...paths].reverse(), v)).toBe(v.key);
    expect(matchVisit([...paths, paths[0]], v)).toBeUndefined();
    const curve = liftSection(doc(), { ...l, visit: v }, s, v.key);
    const pts = curve.document.source.definition.points!;
    expect(pts.every(([x]) => Math.abs(x) <= b)).toBe(true);
    expect(pts[0].slice(0, 2)).toEqual(paths[0].points.at(-1));
  }
});
it("GC87 reopens both signed lobe choices and an oriented Curve and report together", () => {
  const { doc, commit } = fixture();
  commit({
    type: "create-parametric",
    draft: {
      xExpression: "sin(t)",
      yExpression: "sin(2*t)",
      label: "Eight",
      domain: { min: 0, max: 2 * Math.PI, includeMin: true, includeMax: true },
      style: {
        color: "#123456",
        visible: true,
        lineStyle: "solid",
        lineWidth: 2,
      },
    },
  });
  const visits = loopVisits(doc(), doc().selection.objectId!);
  const lobes = visits.filter((v) => Math.abs(v.max - v.min - Math.PI) < 1e-5);
  const signs = lobes.map((v) => v.capture(false).area);
  expect(signs.some((x) => Math.abs(x - 4 / 3) < 1e-5)).toBe(true);
  expect(signs.some((x) => Math.abs(x + 4 / 3) < 1e-5)).toBe(true);
  const capture = lobes[0].capture(true);
  expect(capture.area).toBeCloseTo(-signs[0]);
  const h: History = { v: 1, steps: [ring(0)], index: 0 };
  const project = importSectionProject(
    sectionBytes(buildSectionProject(doc(), h, "eight", capture)),
  ).project;
  expect(project.graphReports![0].settings.singularityLoop!.reverse).toBe(true);
  expect(project.workspace.entries).toHaveLength(2);
});
it("GC88–90 restores two cuts and verifies the associated profile, Surface and Mesh evidence", () => {
  const { doc, add, commit } = fixture();
  const a = add(ring(0)),
    b = add(ring(0.6));
  const history = activate(
    { v: 1, index: 1, steps: [a.source, b.source], link: a },
    b,
  );
  const raw = sectionBytes(buildSectionProject(doc(), history, "two-cuts"));
  const saved = importSectionProject(raw);
  expect(saved.project.workspace.relations).toHaveLength(2);
  expect(saved.history).toEqual(history);
  expect(() =>
    importSectionProject(
      raw
        .replace("Linked sections", "Missing sections")
        .replaceAll("Linked sections", "Missing sections"),
    ),
  ).toThrow();
  const cmd = experiment(examples.ring, sourceKey(doc()));
  commit(studyDraft(doc(), cmd));
  const project = buildGraphRevolutionStudy({
    graph: doc(),
    objectId: doc().selection.objectId!,
    options: revolution,
    stableKey: "profile",
    graphEntry: {
      module: "graph2d",
      expected: doc().identity,
      checkpoint: doc(),
      replay: null,
    },
  }).project;
  expect(project.workspace.entries.map((p) => p.module)).toEqual([
    "graph2d",
    "curve",
    "surface",
    "mesh",
  ]);
  expect(project.workspace.results[0].provenance.operation.type).toBe(
    "mesh.saved.curvature",
  );
  expect(importSectionProject(raw).graph.identity).toEqual(
    saved.graph.identity,
  );
});
it("GC89 updates a shared ring atomically, isolates plane edits and rejects conflicting changes", () => {
  const { doc, adapter, add, commit } = fixture(),
    a = add(ring(0)),
    b = add(ring(0.6));
  a.family=b.family="same-ring";
  const state: History = {
    v: 1,
    index: 0,
    steps: [b.source],
    links: [a],
    link: b,
  };
  expect(
    previewUpdates(doc(), recordSection(state, ring(0.4))).changes,
  ).toHaveLength(1);
  const next = recordSection(state, ring(0.6, 4)),
    plan = previewUpdates(doc(), next);
  expect(plan.changes).toHaveLength(2);
  const op = confirmUpdates(doc(), next, structuralHash(plan));
  const before = doc().source;
  commit(op.action);
  expect(doc().source).not.toEqual(before);
  expect(() => commit(op.action)).toThrow();
  expect(adapter.undo()?.source).toEqual(before);
  const action = sectionDraft(ring(0.2, 5));
  if (action.type !== "create-parametric") throw Error("circle");
  commit({ type: "edit-parametric", draft: action.draft, objectId: a.id });
  expect(previewUpdates(doc(), next).conflicts).toHaveLength(1);
  expect(() => confirmUpdates(doc(), next, structuralHash(plan))).toThrow();
});
