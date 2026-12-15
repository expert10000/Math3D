import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { DiagramVertexMove } from "../geometry/diagramVertexDrag";
import type { OverlayLabelSet } from "./SurfaceViewer";
import type { GeometryScene } from "../geometry/types";
import {
  canonicalJsonStringify,
  createGeometryDocument,
  createSceneProjectDocument,
  createProjectHandoff,
  deserializeProjectHandoff,
  deserializeSceneProject,
  sceneProjectRevision,
  serializeProjectHandoff,
  serializeSceneProject,
  type CanonicalJsonValue,
  type SceneDocument,
} from "@math3d/core";
import {
  buildPointLabelSet,
  type ConstructionConstraintDef,
  evaluateConstructionGraph,
  evaluateProblemChecks,
  nodeDependencies,
  type ConstructionNode,
  type ConstructionObjectSummary,
  type ProblemCheckDef,
  type ProblemCheckResult,
} from "../geometry/problemGraph";
import { dynamicResultKind, validDynamicRecipe } from "../geometry/dynamicConstructions";
import { GeometryDocumentAdapter } from "../geometry/geometryDocumentAdapter";
import { geometryDocumentScratchGraph, replaceGeometryScratchGraph, type ScratchConstructionGraph } from "../geometry/geometryCommandBridge";
import { GeometryDynamicConstructionsPanel } from "./GeometryDynamicConstructionsPanel";
import { formatConstraintValue } from "../geometry/analysis";
import { constructionDiagramSvg } from "../geometry/constructionDiagramSvg";
import { constructionDiagramScene, constructionLineDisplaySegment } from "../geometry/constructionDiagramScene";
import { GeometryScriptWorkspace, type GeometryScriptRunResult } from "./GeometryScriptWorkspace";
import { GeometryScriptPlacementContext } from "./GeometryScriptPlacement";
import { useGeometryWorkspaceLink } from "./GeometryWorkspaceLink";
import { GeometryOlympiadPath } from "./GeometryOlympiadPath";
import { reconcileConstructionScript } from "../geometry/reconcileConstructionScript";
import { OLYMPIAD_ARC_ID, OLYMPIAD_ARC_SCRIPT, OLYMPIAD_PROBLEMS, isOlympiadProblemId, olympiadAssumptionErrors, olympiadProblemFromScript, type OlympiadProblemId } from "../geometry/olympiadProblems";
import { createOm78Construction, om78DiagramScene, OM78_TASK_ID, OM78_TASK_TITLE,
  OM78_TASK_EN, OM78_TASK_PL, OM78_SOURCE_URL, OM78_SCRIPT, OM78_SCRIPT_MARKER } from "../geometry/om78MidpointTangents";

type BuildMode = "select" | "create" | "check" | "operations";
export type ConstructionWorkspaceTab = "task" | "build" | "inspect" | "claims" | "script" | "scene" | "proof";

type ToolKind =
  | "point"
  | "line"
  | "perpendicular"
  | "parallel"
  | "perpBisector"
  | "angleBisector"
  | "circle"
  | "circle3"
  | "circumcircle"
  | "circumcenter"
  | "midpoint"
  | "arcMidpoint"
  | "intersection"
  | "secondIntersection";

type CheckKind = "collinear" | "concyclic" | "perpendicular" | "parallel" | "pointOnCircle" | "equalDistance";
type OperationKind =
  | "rename"
  | "duplicate"
  | "convert"
  | "project"
  | "extend"
  | "trim"
  | "offset"
  | "align"
  | "mirror"
  | "copy";

type ParseResult =
  | { ok: true; summary: string; node?: ConstructionNode; check?: ProblemCheckDef; constraint?: ConstructionConstraintDef }
  | { ok: false; error: string };

type ScriptPreset = {
  name: string;
  script: string;
  savedAt: number;
};

type SceneMode = "plane2d" | "space3d";
type SceneType = "task" | "free" | "demo";
type ScriptSyncMode = "overwrite" | "appendNew" | "keepComments";
type ClaimsSortMode = "status" | "name" | "residual";

type SceneBundle = {
  version: number;
  sceneName: string;
  sceneType: SceneType;
  sceneMode: SceneMode;
  metadata: string;
  script: string;
  nodes: ConstructionNode[];
  checks: ProblemCheckDef[];
  constraints?: ConstructionConstraintDef[];
};

type ConstructionLabExtension = {
  taskId?: string;
  proofNotes?: string;
  sceneType: SceneType;
  sceneMode: SceneMode;
  metadata: string;
  script: string;
  scriptDraft?: string;
  nodes: ConstructionNode[];
  checks: ProblemCheckDef[];
  constraints?: ConstructionConstraintDef[];
};

export type ConstructionLabState = {
  taskId?: string;
  proofNotes?: string;
  sceneMode: SceneMode;
  scene: GeometryScene;
  labels: OverlayLabelSet[] | null;
  checks: ProblemCheckResult[];
  graphObjects: ConstructionObjectSummary[];
  errors: string[];
  nodes: ConstructionNode[];
  checkDefs: ProblemCheckDef[];
  constraints: ConstructionConstraintDef[];
  selectedNodeId: string;
  lockedNodeIds?: string[];
  scriptText: string;
};

export type ConstructionLabSeed = {
  taskId?: string;
  proofNotes?: string;
  nodes: ConstructionNode[];
  checkDefs: ProblemCheckDef[];
  constraints?: ConstructionConstraintDef[];
  selectedNodeId?: string | null;
  scriptText?: string;
};

type ConstructionLabPanelProps = {
  onChange: (next: ConstructionLabState) => void;
  onPointPlacementModeChange?: (enabled: boolean) => void;
  viewportPickPoint?: { x: number; y: number; z: number } | null;
  onViewportPickConsumed?: () => void;
  viewportMovePoint?: DiagramVertexMove | null;
  onViewportMoveConsumed?: () => void;
  onFocusObjectInScene?: (focus: { target: { x: number; y: number; z: number }; radius?: number }) => void;
  seed?: ConstructionLabSeed | null;
  workspaceTab?: ConstructionWorkspaceTab;
  onWorkspaceTabChange?: (tab: ConstructionWorkspaceTab) => void;
  hideWorkspaceTabs?: boolean;
  scriptSessionId?: string;
  workbookClaims?: readonly { workbookId: string; stageId: string; blockId: string; title: string; text: string; status: string; reason: string }[];
  onOpenWorkbookClaim?: (workbookId: string, stageId: string, blockId: string) => void;
};

type ConstructionHistoryState = {
  taskId?: string;
  nodes: ConstructionNode[];
  checkDefs: ProblemCheckDef[];
  constraints: ConstructionConstraintDef[];
  selectedNodeId: string;
  lockedNodeIds: string[];
  helperNodeIds: string[];
  disabledCheckIds: string[];
};

const scratchHistorySignature = ({ selectedNodeId: _selected, ...state }: ConstructionHistoryState) =>
  canonicalJsonStringify(JSON.parse(JSON.stringify(state)));

const scratchHistoryGraph = (state: ConstructionHistoryState): ScratchConstructionGraph & CanonicalJsonValue =>
  JSON.parse(JSON.stringify({
    ...state,
    scriptText: buildScriptFromState(state.nodes, state.checkDefs, state.constraints, state.taskId),
  }));

const PRESET_STORAGE_KEY = "math3d.geometry.sceneScriptPresets.v1";
const BUILTIN_TASK_PRESET_NAME = "__builtin_olympiad_arc_task__";
const BUILTIN_TASK_PRESET_LABEL = "Task: Olympiad Arc";
const OM78_PRESET_NAME = "__builtin_om78_2__";
const CONSTRUCTION_LAB_EXTENSION_KEY = "constructionLab";

const DEFAULT_FREE_POINTS: ConstructionNode[] = [
  { id: "A", type: "freePoint", label: "A", point: { x: -0.2, y: 1.35, z: 0 }, style: { color: 0xef4444, size: 0.05 } },
  { id: "B", type: "freePoint", label: "B", point: { x: -1.4, y: -0.7, z: 0 }, style: { color: 0xef4444, size: 0.05 } },
  { id: "C", type: "freePoint", label: "C", point: { x: 1.6, y: -0.55, z: 0 }, style: { color: 0xef4444, size: 0.05 } },
];

const DEFAULT_OLYMPIAD_ARC_SCRIPT = OLYMPIAD_ARC_SCRIPT;

const OLYMPIAD_ARC_TASK_TEXT_PL =
  "Dany jest nierownoramienny trojkat ABC wpisany w okrag Omega o srodku O. " +
  "Punkt M jest srodkiem tego luku BC okregu Omega, ktory nie zawiera punktu A. " +
  "Okreg opisany na trojkacie AOM przecina proste AB i AC odpowiednio w punktach P != A i Q != A. " +
  "Zakladajac kolejnosc A-B-P na AB oraz Q-A-C na AC, wykazac, ze symetralna odcinka PQ " +
  "przecina prosta prostopadla do BC przechodzaca przez A w punkcie lezacym na okregu Omega.";

const OLYMPIAD_ARC_TASK_TEXT_EN =
  "Given a non-isosceles triangle ABC inscribed in circle Omega with center O. " +
  "Let M be the midpoint of arc BC not containing A. " +
  "The circumcircle of triangle AOM meets lines AB and AC at P != A and Q != A. " +
  "Assuming A-B-P are collinear in that order and Q-A-C are collinear in that order, " +
  "prove that the perpendicular bisector of PQ meets the line through A perpendicular to BC at a point on Omega.";

const TOOL_LABELS: Record<ToolKind, string> = {
  point: "Add free point",
  line: "Through 2 points",
  perpendicular: "Perpendicular through point",
  parallel: "Parallel through point",
  perpBisector: "Perpendicular bisector",
  angleBisector: "Angle bisector",
  circle: "Center + point",
  circle3: "Through 3 points",
  circumcircle: "Circumcircle",
  circumcenter: "Circumcenter",
  midpoint: "Midpoint",
  arcMidpoint: "Arc midpoint",
  intersection: "Intersection",
  secondIntersection: "Second intersection",
};

const CHECK_LABELS: Record<CheckKind, string> = {
  collinear: "Collinear",
  concyclic: "Concyclic",
  perpendicular: "Perpendicular",
  parallel: "Parallel",
  pointOnCircle: "Point on circle",
  equalDistance: "Equal distance",
};

const BUILD_MODE_LABELS: Record<BuildMode, string> = {
  select: "Select",
  create: "Create by type",
  check: "Relationships",
  operations: "Operations",
};

const OPERATION_LABELS: Record<OperationKind, string> = {
  rename: "Rename",
  duplicate: "Duplicate",
  convert: "Convert",
  project: "Project",
  extend: "Extend",
  trim: "Trim",
  offset: "Offset",
  align: "Align",
  mirror: "Mirror",
  copy: "Copy",
};

const OPERATION_GROUPS: Array<{ title: string; operations: OperationKind[] }> = [
  { title: "Identity", operations: ["rename", "duplicate", "copy"] },
  { title: "Conversion", operations: ["convert", "project"] },
  { title: "Shape edits", operations: ["extend", "trim", "offset"] },
  { title: "Placement", operations: ["align", "mirror"] },
];

const CONSTRAINT_TYPE_LABELS: Record<ConstructionConstraintDef["type"], string> = {
  parallel: "parallel",
  perpendicular: "perpendicular",
  equalLength: "equal length",
  equalRadius: "equal radius",
  coincident: "coincident",
  concentric: "concentric",
  tangent: "tangent",
};

const CHECK_BADGE_COLORS = {
  ok: "#2e7d32",
  fail: "#c62828",
  invalid: "#6b7280",
};

const CREATE_GROUPS: Array<{ title: string; tools: ToolKind[] }> = [
  { title: "Points", tools: ["point"] },
  { title: "Lines", tools: ["line", "perpendicular", "parallel", "perpBisector", "angleBisector"] },
  { title: "Circles", tools: ["circle", "circle3", "circumcircle"] },
  { title: "Derived", tools: ["midpoint", "arcMidpoint", "intersection", "secondIntersection", "circumcenter"] },
];

const SCRIPT_TEMPLATES: Array<{ label: string; command: string }> = [
  { label: "Free point", command: "point P 0 0 0" },
  { label: "Line through points", command: "line A B as AB" },
  { label: "Perpendicular through point", command: "perp AB through C as C_perp_AB" },
  { label: "Parallel through point", command: "parallel AB through C as C_parallel_AB" },
  { label: "Circle center-point", command: "circle O A as omega" },
  { label: "Circumcircle", command: "circumcircle A B C as Omega" },
  { label: "Intersection", command: "intersection AB AC as A1" },
  { label: "Second intersection", command: "second-intersection AB Omega exclude A as X" },
  { label: "Constraint perpendicular", command: "constraint perpendicular L2 L1" },
  { label: "Constraint equal radius", command: "constraint equal-radius c2 c1" },
  { label: "Claim point on circle", command: "check point-on-circle X Omega" },
];

const isPointNode = (node: ConstructionNode) =>
  (node.type === "dynamic" && validDynamicRecipe(node.recipe) && dynamicResultKind(node.recipe) === "point") ||
  node.type === "freePoint" ||
  node.type === "midpoint" ||
  node.type === "circumcenter" ||
  node.type === "lineLineIntersection" ||
  node.type === "lineCircleIntersection" ||
  node.type === "circleCircleIntersection" ||
  node.type === "arcMidpointOnCircle";

const isLineNode = (node: ConstructionNode) =>
  (node.type === "dynamic" && validDynamicRecipe(node.recipe) && dynamicResultKind(node.recipe) === "line") ||
  node.type === "lineThroughPoints" ||
  node.type === "lineFromPointDir" ||
  node.type === "parallelLine" ||
  node.type === "perpendicularLine" ||
  node.type === "perpendicularBisector" ||
  node.type === "angleBisector";

const isCircleNode = (node: ConstructionNode) =>
  (node.type === "dynamic" && validDynamicRecipe(node.recipe) && dynamicResultKind(node.recipe) === "circle") ||
  node.type === "circleCenterRadius" || node.type === "circleCenterPoint" || node.type === "circleThrough3Points";

const parseNumber = (value: string, fallback: number) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const cleanId = (text: string) => (text || "").replace(/[^A-Za-z0-9_]/g, "");

const uniqueId = (base: string, existingIds: Set<string>) => {
  const root = cleanId(base) || "obj";
  let id = root;
  let i = 1;
  while (existingIds.has(id)) {
    id = `${root}${i}`;
    i += 1;
  }
  return id;
};

const checkReferencedIds = (check: ProblemCheckDef): string[] => {
  if (check.type === "pointOnCircle") return [check.point, check.circle];
  if (check.type === "collinear" || check.type === "concyclic") return [...check.points];
  if (check.type === "perpendicular" || check.type === "parallel") return [...check.lines];
  if (check.type === "equalLength") return [...check.segments[0], ...check.segments[1]];
  if (check.type === "equalAngle") return [...check.angles[0], ...check.angles[1]];
  if (check.type === "samePower") return [check.point, ...check.circles];
  return [];
};

export const buildScriptFromState = (
  nodes: ConstructionNode[],
  checks: ProblemCheckDef[],
  constraints: ConstructionConstraintDef[] = [],
  taskId?: string,
) => {
  const nodeLines = nodes.map((node) => {
    switch (node.type) {
      case "freePoint":
        return `point ${node.id} ${node.point.x} ${node.point.y} ${node.point.z}`;
      case "dynamic":
        return `dynamic ${node.id} ${JSON.stringify(node.recipe)}`;
      case "lineThroughPoints":
        return `line ${node.a} ${node.b} as ${node.id}`;
      case "perpendicularLine":
        return `perp ${node.line} through ${node.point} as ${node.id}`;
      case "parallelLine":
        return `parallel ${node.line} through ${node.point} as ${node.id}`;
      case "perpendicularBisector":
        return `perp-bisector ${node.a} ${node.b} as ${node.id}`;
      case "angleBisector":
        return `angle-bisector ${node.vertex} ${node.a} ${node.c} as ${node.id}`;
      case "circleCenterPoint":
        return `circle ${node.center} ${node.point} as ${node.id}`;
      case "circleCenterRadius":
        if (!node.normal && !node.normalRef) return `circle-radius ${node.center} ${node.radius}${node.hidden ? " hidden" : ""} as ${node.id}`;
        return `# unsupported ${node.type} ${node.id}`;
      case "circleCircleIntersection":
        if (!node.choice || node.choice.mode === "first" || node.choice.mode === "second") {
          return `circle-circle-intersection ${node.circleA} ${node.circleB} ${node.choice?.mode ?? "first"} as ${node.id}`;
        }
        return `# unsupported ${node.type} ${node.id}`;
      case "circleThrough3Points":
        return `circle3 ${node.a} ${node.b} ${node.c} as ${node.id}`;
      case "circumcenter":
        return `circumcenter ${node.a} ${node.b} ${node.c} as ${node.id}`;
      case "midpoint":
        return `midpoint ${node.a} ${node.b} as ${node.id}`;
      case "arcMidpointOnCircle":
        return node.excludePoint
          ? `arc-midpoint ${node.circle} ${node.b} ${node.c} exclude ${node.excludePoint} as ${node.id}`
          : `arc-midpoint ${node.circle} ${node.b} ${node.c} as ${node.id}`;
      case "lineLineIntersection":
        return `intersection ${node.lineA} ${node.lineB} as ${node.id}`;
      case "lineCircleIntersection":
        if (node.choice?.mode === "otherThan") {
          return `second-intersection ${node.line} ${node.circle} exclude ${node.choice.point} as ${node.id}`;
        }
        return `line-circle-intersection ${node.line} ${node.circle} as ${node.id}`;
      default:
        return `# unsupported ${node.type} ${node.id}`;
    }
  });

  const checkLines = checks.map((check) => {
    if (check.type === "pointOnCircle") return `check point-on-circle ${check.point} ${check.circle}`;
    if (check.type === "collinear") return `check collinear ${check.points[0]} ${check.points[1]} ${check.points[2]}`;
    if (check.type === "concyclic")
      return `check concyclic ${check.points[0]} ${check.points[1]} ${check.points[2]} ${check.points[3]}`;
    if (check.type === "perpendicular") return `check perpendicular ${check.lines[0]} ${check.lines[1]}`;
    if (check.type === "parallel") return `check parallel ${check.lines[0]} ${check.lines[1]}`;
    if (check.type === "equalLength")
      return `check equal-distance ${check.segments[0][0]} ${check.segments[0][1]} ${check.segments[1][0]} ${check.segments[1][1]}`;
    return `# unsupported check ${check.id}`;
  });

  const constraintLines = constraints.map((constraint) => {
    const disabled = constraint.enabled === false ? " disabled" : "";
    return `constraint ${constraint.type} ${constraint.targetId} ${constraint.sourceId}${disabled}`;
  });

  return [...(isOlympiadProblemId(taskId) ? [`# task: ${taskId}`, ...(taskId === OM78_TASK_ID ? [`# ${OM78_SOURCE_URL}`] : [])] : []), ...nodeLines, ...constraintLines, ...checkLines].join("\n");
};

const parseCommandLine = (
  line: string,
  existingNodeIds: Set<string>,
  nextCheckIndex: number,
  nextConstraintIndex = 1
): ParseResult => {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) return { ok: true, summary: "comment/empty" };

  const dynamic = /^dynamic\s+([A-Za-z0-9_]+)\s+(\{.*\})$/i.exec(trimmed);
  if (dynamic && dynamic[2].length <= 4096) {
    try {
      const recipe: unknown = JSON.parse(dynamic[2]);
      if (validDynamicRecipe(recipe)) {
        const id = uniqueId(dynamic[1], existingNodeIds);
        return { ok: true, summary: `dynamic construction ${id}`, node: { id, type: "dynamic", recipe } };
      }
    } catch { /* The parser reports the invalid recipe below. */ }
    return { ok: false, error: "Invalid dynamic construction recipe." };
  }

  const rawTokens = trimmed.split(/\s+/);
  const asIndex = rawTokens.findIndex((token) => token.toLowerCase() === "as");
  const alias = asIndex >= 0 ? rawTokens[asIndex + 1] : undefined;
  const tokens = asIndex >= 0 ? rawTokens.slice(0, asIndex) : rawTokens;
  const head = (tokens[0] ?? "").toLowerCase();
  const makeId = (base: string) => uniqueId(alias || base, existingNodeIds);

  if (head === "circle-radius") {
    const [, center, amount, visibility] = tokens;
    const radius = Number(amount);
    if (!center || !Number.isFinite(radius) || radius <= 0 ||
      (tokens.length !== 3 && !(tokens.length === 4 && visibility === "hidden"))) {
      return { ok: false, error: "Use circle-radius CENTER RADIUS [hidden] as ID." };
    }
    const id = makeId("Circle");
    return { ok: true, summary: `circle ${id}`, node: { id, type: "circleCenterRadius", center, radius, hidden: visibility === "hidden" } };
  }
  if (head === "circle-circle-intersection") {
    const [, circleA, circleB, mode] = tokens;
    if (tokens.length !== 4 || (mode !== "first" && mode !== "second")) {
      return { ok: false, error: "Use circle-circle-intersection CIRCLE CIRCLE first|second as ID." };
    }
    const id = makeId("P");
    return { ok: true, summary: `intersection ${id}`, node: { id, type: "circleCircleIntersection", circleA, circleB, choice: { mode } } };
  }
  if (head === "point") {
    if (tokens.length >= 4 && Number.isFinite(Number(tokens[2])) && Number.isFinite(Number(tokens[3]))) {
      const id = uniqueId(tokens[1], existingNodeIds);
      const x = Number(tokens[2]);
      const y = Number(tokens[3]);
      const z = Number.isFinite(Number(tokens[4])) ? Number(tokens[4]) : 0;
      return {
        ok: true,
        summary: `free point ${id} = (${x.toFixed(3)}, ${y.toFixed(3)}, ${z.toFixed(3)})`,
        node: { id, label: id, type: "freePoint", point: { x, y, z }, style: { color: 0xef4444, size: 0.045 } },
      };
    }
    if (tokens.length >= 3 && Number.isFinite(Number(tokens[1])) && Number.isFinite(Number(tokens[2]))) {
      const id = makeId("P");
      const x = Number(tokens[1]);
      const y = Number(tokens[2]);
      const z = Number.isFinite(Number(tokens[3])) ? Number(tokens[3]) : 0;
      return {
        ok: true,
        summary: `free point ${id} = (${x.toFixed(3)}, ${y.toFixed(3)}, ${z.toFixed(3)})`,
        node: { id, label: id, type: "freePoint", point: { x, y, z }, style: { color: 0xef4444, size: 0.045 } },
      };
    }
    return { ok: false, error: "point command expects: point <id> <x> <y> [z] or point <x> <y> [z] as <id>" };
  }

  if (head === "line" && tokens.length >= 3) {
    const id = makeId(`${tokens[1]}${tokens[2]}`);
    return {
      ok: true,
      summary: `line ${id}: through ${tokens[1]}, ${tokens[2]}`,
      node: { id, label: id, type: "lineThroughPoints", a: tokens[1], b: tokens[2], style: { color: 0x6b7280, length: 6 } },
    };
  }
  if (head === "circle" && tokens.length >= 3) {
    const id = makeId("C");
    return {
      ok: true,
      summary: `circle ${id}: center ${tokens[1]}, point ${tokens[2]}`,
      node: { id, label: id, type: "circleCenterPoint", center: tokens[1], point: tokens[2], style: { color: 0x2563eb, segments: 96 } },
    };
  }
  if (head === "circle3" && tokens.length >= 4) {
    const id = makeId("Gamma");
    return {
      ok: true,
      summary: `circle ${id}: through ${tokens[1]}, ${tokens[2]}, ${tokens[3]}`,
      node: { id, label: id, type: "circleThrough3Points", a: tokens[1], b: tokens[2], c: tokens[3], style: { color: 0x7c3aed, segments: 96 } },
    };
  }
  if (head === "circumcircle" && tokens.length >= 4) {
    const id = makeId("Omega");
    return {
      ok: true,
      summary: `circumcircle ${id}: (${tokens[1]}, ${tokens[2]}, ${tokens[3]})`,
      node: { id, label: id, type: "circleThrough3Points", a: tokens[1], b: tokens[2], c: tokens[3], style: { color: 0x2563eb, segments: 96 } },
    };
  }
  if (head === "circumcenter" && tokens.length >= 4) {
    const id = makeId("O");
    return {
      ok: true,
      summary: `circumcenter ${id}: (${tokens[1]}, ${tokens[2]}, ${tokens[3]})`,
      node: { id, label: id, type: "circumcenter", a: tokens[1], b: tokens[2], c: tokens[3], style: { color: 0xf59e0b, size: 0.045 } },
    };
  }
  if (head === "midpoint" && tokens.length >= 3) {
    const id = makeId("M");
    return {
      ok: true,
      summary: `midpoint ${id}: ${tokens[1]}-${tokens[2]}`,
      node: { id, label: id, type: "midpoint", a: tokens[1], b: tokens[2], style: { color: 0x22c55e, size: 0.045 } },
    };
  }
  if (head === "arc-midpoint" && tokens.length >= 4) {
    const excludeIndex = tokens.findIndex((token) => token.toLowerCase() === "exclude");
    const excludePoint = excludeIndex >= 0 ? tokens[excludeIndex + 1] : undefined;
    const id = makeId("M");
    return {
      ok: true,
      summary: `arc midpoint ${id} on ${tokens[1]} with ${tokens[2]}, ${tokens[3]}${excludePoint ? ` excluding ${excludePoint}` : ""}`,
      node: { id, label: id, type: "arcMidpointOnCircle", circle: tokens[1], b: tokens[2], c: tokens[3], excludePoint, style: { color: 0x22c55e, size: 0.05 } },
    };
  }
  if (head === "perp-bisector" && tokens.length >= 3) {
    const id = makeId(`bis${tokens[1]}${tokens[2]}`);
    return {
      ok: true,
      summary: `perp bisector ${id}: ${tokens[1]}-${tokens[2]}`,
      node: { id, label: id, type: "perpendicularBisector", a: tokens[1], b: tokens[2], style: { color: 0x0891b2, length: 6 } },
    };
  }
  if (head === "perp" && tokens.length >= 4) {
    const throughIndex = tokens.findIndex((token) => token.toLowerCase() === "through");
    if (throughIndex < 0 || throughIndex + 1 >= tokens.length) {
      return { ok: false, error: "perp command expects: perp <lineId> through <pointId> [as <id>]" };
    }
    const lineId = tokens[1];
    const pointId = tokens[throughIndex + 1];
    const id = makeId(`${pointId}_perp_${lineId}`);
    return {
      ok: true,
      summary: `perpendicular line ${id}: through ${pointId} to ${lineId}`,
      node: { id, label: id, type: "perpendicularLine", line: lineId, point: pointId, style: { color: 0x0f766e, length: 6 } },
    };
  }
  if (head === "parallel" && tokens.length >= 4) {
    const throughIndex = tokens.findIndex((token) => token.toLowerCase() === "through");
    if (throughIndex < 0 || throughIndex + 1 >= tokens.length) {
      return { ok: false, error: "parallel command expects: parallel <lineId> through <pointId> [as <id>]" };
    }
    const lineId = tokens[1];
    const pointId = tokens[throughIndex + 1];
    const id = makeId(`${pointId}_parallel_${lineId}`);
    return {
      ok: true,
      summary: `parallel line ${id}: through ${pointId} to ${lineId}`,
      node: { id, label: id, type: "parallelLine", line: lineId, point: pointId, style: { color: 0x7c3aed, length: 6 } },
    };
  }
  if (head === "angle-bisector" && tokens.length >= 4) {
    const id = makeId(`bis${tokens[2]}${tokens[1]}${tokens[3]}`);
    return {
      ok: true,
      summary: `angle bisector ${id}: at ${tokens[1]} between ${tokens[2]} and ${tokens[3]}`,
      node: {
        id,
        label: id,
        type: "angleBisector",
        vertex: tokens[1],
        a: tokens[2],
        c: tokens[3],
        style: { color: 0xa855f7, length: 6 },
      },
    };
  }
  if (head === "intersection" && tokens.length >= 3) {
    const id = makeId("X");
    return {
      ok: true,
      summary: `intersection ${id}: ${tokens[1]} x ${tokens[2]}`,
      node: { id, label: id, type: "lineLineIntersection", lineA: tokens[1], lineB: tokens[2], style: { color: 0xdc2626, size: 0.05 } },
    };
  }
  if (head === "second-intersection" && tokens.length >= 3) {
    const excludeIndex = tokens.findIndex((token) => token.toLowerCase() === "exclude");
    const excludePoint = excludeIndex >= 0 ? tokens[excludeIndex + 1] : "";
    if (!excludePoint) return { ok: false, error: "second-intersection expects: second-intersection <line> <circle> exclude <point> [as <id>]" };
    const id = makeId("P");
    return {
      ok: true,
      summary: `second intersection ${id}: ${tokens[1]} with ${tokens[2]}, excluding ${excludePoint}`,
      node: {
        id,
        label: id,
        type: "lineCircleIntersection",
        line: tokens[1],
        circle: tokens[2],
        choice: { mode: "otherThan", point: excludePoint },
        style: { color: 0xf97316, size: 0.045 },
      },
    };
  }

  if (head === "check" && tokens.length >= 2) {
    const checkType = (tokens[1] ?? "").toLowerCase();
    if (checkType === "point-on-circle" && tokens.length >= 4) {
      return {
        ok: true,
        summary: `check point-on-circle ${tokens[2]} ${tokens[3]}`,
        check: { id: `check_${nextCheckIndex}`, label: `${tokens[2]} on ${tokens[3]}`, type: "pointOnCircle", point: tokens[2], circle: tokens[3], tolerance: 2e-3 },
      };
    }
    if (checkType === "collinear" && tokens.length >= 5) {
      return {
        ok: true,
        summary: `check collinear ${tokens[2]} ${tokens[3]} ${tokens[4]}`,
        check: { id: `check_${nextCheckIndex}`, label: `${tokens[2]},${tokens[3]},${tokens[4]} collinear`, type: "collinear", points: [tokens[2], tokens[3], tokens[4]], tolerance: 1e-3 },
      };
    }
    if (checkType === "concyclic" && tokens.length >= 6) {
      return {
        ok: true,
        summary: `check concyclic ${tokens[2]} ${tokens[3]} ${tokens[4]} ${tokens[5]}`,
        check: { id: `check_${nextCheckIndex}`, label: `${tokens[2]},${tokens[3]},${tokens[4]},${tokens[5]} concyclic`, type: "concyclic", points: [tokens[2], tokens[3], tokens[4], tokens[5]], tolerance: 2e-3 },
      };
    }
    if (checkType === "perpendicular" && tokens.length >= 4) {
      return {
        ok: true,
        summary: `check perpendicular ${tokens[2]} ${tokens[3]}`,
        check: { id: `check_${nextCheckIndex}`, label: `${tokens[2]} perpendicular ${tokens[3]}`, type: "perpendicular", lines: [tokens[2], tokens[3]], toleranceDeg: 0.6 },
      };
    }
    if (checkType === "parallel" && tokens.length >= 4) {
      return {
        ok: true,
        summary: `check parallel ${tokens[2]} ${tokens[3]}`,
        check: { id: `check_${nextCheckIndex}`, label: `${tokens[2]} parallel ${tokens[3]}`, type: "parallel", lines: [tokens[2], tokens[3]], toleranceDeg: 0.6 },
      };
    }
    if (checkType === "equal-distance" && tokens.length >= 6) {
      return {
        ok: true,
        summary: `check equal-distance ${tokens[2]} ${tokens[3]} ${tokens[4]} ${tokens[5]}`,
        check: { id: `check_${nextCheckIndex}`, label: `|${tokens[2]}${tokens[3]}| = |${tokens[4]}${tokens[5]}|`, type: "equalLength", segments: [[tokens[2], tokens[3]], [tokens[4], tokens[5]]], tolerance: 2e-3 },
      };
    }
    return { ok: false, error: "Unsupported check command." };
  }

  if ((head === "constraint" || head === "constrain") && tokens.length >= 4) {
    const rawType = (tokens[1] ?? "").toLowerCase();
    const typeMap: Record<string, ConstructionConstraintDef["type"]> = {
      parallel: "parallel",
      perpendicular: "perpendicular",
      perp: "perpendicular",
      "equal-length": "equalLength",
      equallength: "equalLength",
      "equal-distance": "equalLength",
      "equal-radius": "equalRadius",
      equalradius: "equalRadius",
      coincident: "coincident",
      concentric: "concentric",
      tangent: "tangent",
    };
    const type = typeMap[rawType];
    if (!type) {
      return { ok: false, error: "constraint expects type: parallel, perpendicular, equal-length, equal-radius, coincident, concentric, tangent." };
    }
    const targetId = tokens[2];
    const sourceId = tokens[3];
    const disabled = tokens.some((token) => token.toLowerCase() === "disabled");
    const id = cleanId(alias || `constraint_${nextConstraintIndex}_${type}_${targetId}_${sourceId}`);
    return {
      ok: true,
      summary: `constraint ${targetId} ${CONSTRAINT_TYPE_LABELS[type]} ${sourceId}`,
      constraint: {
        id,
        label: `${targetId} ${CONSTRAINT_TYPE_LABELS[type]} ${sourceId}`,
        type,
        targetId,
        sourceId,
        enabled: disabled ? false : undefined,
      },
    };
  }

  return { ok: false, error: `Unsupported command: ${trimmed}` };
};

export const parseSceneScript = (script: string) => {
  const draftNodes: ConstructionNode[] = [];
  const draftChecks: ProblemCheckDef[] = [];
  const draftConstraints: ConstructionConstraintDef[] = [];
  const ids = new Set<string>();
  const references: Array<{ line: number; ids: string[]; check?: ProblemCheckDef }> = [];
  const diagnostics: Array<{ severity: "error"; kind: "reference"; line: number; message: string }> = [];

  const lines = script.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith("#")) continue;
    const parsed = parseCommandLine(line, ids, draftChecks.length + 1, draftConstraints.length + 1);
    if (!parsed.ok) {
      return { nodes: draftNodes, checks: draftChecks, constraints: draftConstraints, diagnostics: undefined, error: `Line ${i + 1}: ${parsed.error}` };
    }
    if (parsed.node) {
      if (ids.has(parsed.node.id)) diagnostics.push({ severity: "error", kind: "reference", line: i + 1, message: `Duplicate object '${parsed.node.id}'. Use a unique alias.` });
      draftNodes.push(parsed.node);
      ids.add(parsed.node.id);
      references.push({ line: i + 1, ids: nodeDependencies(parsed.node) });
    }
    if (parsed.check) {
      draftChecks.push(parsed.check);
      references.push({ line: i + 1, ids: checkReferencedIds(parsed.check), check: parsed.check });
    }
    if (parsed.constraint) {
      draftConstraints.push(parsed.constraint);
      references.push({ line: i + 1, ids: [parsed.constraint.sourceId, parsed.constraint.targetId] });
    }
  }
  const nodesById = new Map(draftNodes.map(node => [node.id, node]));
  for (const reference of references) {
    for (const id of new Set(reference.ids)) {
      const node = nodesById.get(id);
      if (!node) diagnostics.push({ severity: "error", kind: "reference", line: reference.line, message: `Unknown object '${id}'. Define it or correct the reference.` });
      else if (reference.check) {
        const check = reference.check;
        const expected = check.type === "perpendicular" || check.type === "parallel" ? "line"
          : check.type === "pointOnCircle" && id === check.circle ? "circle" : "point";
        const actual = isLineNode(node) ? "line" : isPointNode(node) ? "point" : isCircleNode(node) ? "circle" : "path";
        if (actual !== expected) diagnostics.push({ severity: "error", kind: "reference", line: reference.line, message: `'${id}' is a ${actual}; this check requires a ${expected}.` });
      }
    }
  }
  return { nodes: draftNodes, checks: draftChecks, constraints: draftConstraints, diagnostics,
    error: diagnostics.length ? `Line ${diagnostics[0].line}: ${diagnostics[0].message}` : null as string | null };
};

export const constructionScriptDiagnostics = (source: string) => {
  const parsed = parseSceneScript(source);
  if (parsed.diagnostics?.length) return parsed.diagnostics;
  if (parsed.error) return [{ severity: "error" as const, line: Number(parsed.error.match(/^Line (\d+)/)?.[1]) || undefined, message: parsed.error.replace(/^Line \d+: /, "") }];
  return evaluateConstructionGraph(parsed.nodes, parsed.constraints).errors.map(message => ({ severity: "error" as const, kind: "construction" as const, message }));
};

const DEFAULT_INITIAL_SCENE = (() => {
  const parsed = parseSceneScript(DEFAULT_OLYMPIAD_ARC_SCRIPT);
  if (!parsed.error && parsed.nodes.length > 0) {
    return {
      nodes: parsed.nodes,
      checks: parsed.checks,
      constraints: parsed.constraints,
      script: DEFAULT_OLYMPIAD_ARC_SCRIPT,
    };
  }
  return {
    nodes: DEFAULT_FREE_POINTS,
    checks: [] as ProblemCheckDef[],
    constraints: [] as ConstructionConstraintDef[],
    script: buildScriptFromState(DEFAULT_FREE_POINTS, []),
  };
})();

const normalizeConstructionSeed = (seed: ConstructionLabSeed | null | undefined) => {
  if (!seed || !Array.isArray(seed.nodes) || !Array.isArray(seed.checkDefs) || !seed.nodes.length) return null;
  const nodes = seed.nodes.map((node) => ({ ...node }));
  const checks = seed.checkDefs.map((check) => ({ ...check }));
  const constraints = Array.isArray(seed.constraints) ? seed.constraints.map((constraint) => ({ ...constraint })) : [];
  const selectedNodeId =
    typeof seed.selectedNodeId === "string" && nodes.some((node) => node.id === seed.selectedNodeId)
      ? seed.selectedNodeId
      : nodes[0].id;
  const scriptText =
    typeof seed.scriptText === "string" && seed.scriptText.trim().length
      ? seed.scriptText
      : buildScriptFromState(nodes, checks, constraints, seed.taskId);
  return { nodes, checks, constraints, selectedNodeId, scriptText, proofNotes: typeof seed.proofNotes === "string" ? seed.proofNotes : "",
    taskId: isOlympiadProblemId(seed.taskId) ? seed.taskId : olympiadProblemFromScript(scriptText) };
};

const loadPresets = (): ScriptPreset[] => {
  try {
    const raw = globalThis.localStorage?.getItem(PRESET_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((entry) => ({
        name: String(entry?.name ?? ""),
        script: String(entry?.script ?? ""),
        savedAt: Number(entry?.savedAt ?? Date.now()),
      }))
      .filter((entry) => entry.name.length > 0 && entry.script.length > 0);
  } catch {
    return [];
  }
};

const savePresets = (presets: ScriptPreset[]) => {
  try {
    globalThis.localStorage?.setItem(PRESET_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // ignore storage failures
  }
};

export const ConstructionLabPanel: React.FC<ConstructionLabPanelProps> = ({
  onChange,
  onPointPlacementModeChange,
  viewportPickPoint = null,
  onViewportPickConsumed,
  viewportMovePoint = null,
  onViewportMoveConsumed,
  onFocusObjectInScene,
  seed = null,
  workspaceTab: controlledWorkspaceTab,
  onWorkspaceTabChange,
  hideWorkspaceTabs = false,
  scriptSessionId = "construction",
  workbookClaims = [], onOpenWorkbookClaim,
}) => {
  const seededState = normalizeConstructionSeed(seed);
  const [taskId, setTaskId] = useState<string | undefined>(() => seededState?.taskId ?? (!seededState ? OLYMPIAD_ARC_ID : undefined));
  const [editorSessionId, setEditorSessionId] = useState(() => seededState?.taskId ?? (!seededState ? OLYMPIAD_ARC_ID : "free"));
  const [proofNotes, setProofNotes] = useState(seededState?.proofNotes ?? "");
  const scriptPlacement = useContext(GeometryScriptPlacementContext);
  const workspaceLink = useGeometryWorkspaceLink();
  const lastValidConstruction = useRef<Record<string, ConstructionLabSeed>>({});
  const lastDragBefore = useRef<ConstructionHistoryState | null>(null);
  const problemRecoveryKey = `math3d.olympiad.v1:${scriptPlacement.sessionScope ?? "workspace"}:${scriptSessionId}`;
  const problemSessions = useRef<Record<string, ConstructionLabSeed> | null>(null);
  if (!problemSessions.current) {
    problemSessions.current = {};
    try {
      const saved = JSON.parse(globalThis.localStorage?.getItem(problemRecoveryKey) ?? "{}");
      for (const [id, value] of Object.entries(saved)) {
        if (id !== "_previous" && !isOlympiadProblemId(id)) continue;
        const safe = normalizeConstructionSeed(value as ConstructionLabSeed);
        if (safe) problemSessions.current[id] = { ...safe, checkDefs: safe.checks };
      }
    } catch { /* Invalid recovery data never replaces the live construction. */ }
  }
  const [problemStorageIssue, setProblemStorageIssue] = useState(false);
  const [nodes, setNodes] = useState<ConstructionNode[]>(() =>
    seededState?.nodes ?? DEFAULT_INITIAL_SCENE.nodes.map((node) => ({ ...node }))
  );
  const [checkDefs, setCheckDefs] = useState<ProblemCheckDef[]>(() =>
    seededState?.checks ?? DEFAULT_INITIAL_SCENE.checks.map((check) => ({ ...check }))
  );
  const [constraints, setConstraints] = useState<ConstructionConstraintDef[]>(() =>
    seededState?.constraints ?? DEFAULT_INITIAL_SCENE.constraints.map((constraint) => ({ ...constraint }))
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string>(() => seededState?.selectedNodeId ?? DEFAULT_INITIAL_SCENE.nodes[0]?.id ?? "");

  const [buildMode, setBuildMode] = useState<BuildMode>("create");
  const [workspaceTabState, setWorkspaceTabState] = useState<ConstructionWorkspaceTab>("build");
  const [tool, setTool] = useState<ToolKind>("point");
  const [toolForm, setToolForm] = useState<Record<string, string>>({});
  const [toolError, setToolError] = useState<string | null>(null);

  const [checkKind, setCheckKind] = useState<CheckKind>("pointOnCircle");
  const [checkForm, setCheckForm] = useState<Record<string, string>>({});
  const [checkError, setCheckError] = useState<string | null>(null);
  const [operationStatus, setOperationStatus] = useState<string | null>(null);

  const [sceneName, setSceneName] = useState(seededState?.taskId === OM78_TASK_ID ? OM78_TASK_TITLE : "Olympiad construction");
  const handoffSceneRef = useRef<SceneDocument | null>(null);
  const [sceneType, setSceneType] = useState<SceneType>("task");
  const [sceneMode, setSceneMode] = useState<SceneMode>("plane2d");
  const [sceneMetadata, setSceneMetadata] = useState(
    seededState?.taskId === OM78_TASK_ID ? `${OM78_TASK_EN} Source: ${OM78_SOURCE_URL}` :
      "Construct X as in the embedded olympiad-style arc problem."
  );
  const [scriptSyncMode, setScriptSyncMode] = useState<ScriptSyncMode>("overwrite");
  const [claimsSortMode, setClaimsSortMode] = useState<ClaimsSortMode>("status");
  const [disabledCheckIds, setDisabledCheckIds] = useState<Set<string>>(() => new Set());
  const [helpersVisible, setHelpersVisible] = useState(true);
  const [highlightRequiredInputs, setHighlightRequiredInputs] = useState(false);
  const [selectionAId, setSelectionAId] = useState("");
  const [selectionBId, setSelectionBId] = useState("");
  const [selectedScriptTemplate, setSelectedScriptTemplate] = useState(SCRIPT_TEMPLATES[0]?.command ?? "");
  const [lockedNodeIds, setLockedNodeIds] = useState<Set<string>>(() => new Set());
  const [helperNodeIds, setHelperNodeIds] = useState<Set<string>>(() => new Set());
  const [claimExplainId, setClaimExplainId] = useState<string | null>(null);
  const importSceneInputRef = useRef<HTMLInputElement | null>(null);
  const scriptEditorRef = useRef<HTMLTextAreaElement | null>(null);
  const historyRef = useRef<{ adapter: GeometryDocumentAdapter | null; signature: string; applying: boolean }>({
    adapter: null,
    signature: "",
    applying: false,
  });
  const [historyAvailability, setHistoryAvailability] = useState({ undo: false, redo: false });

  const viewportDragRef = useRef<{ id: string; before: ConstructionHistoryState } | null>(null);
  const motionDragRef = useRef<{ id: string; phase: number } | null>(null);
  const lastViewportMoveRef = useRef<DiagramVertexMove | null>(null);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteInput, setPaletteInput] = useState("");
  const [paletteError, setPaletteError] = useState<string | null>(null);

  const [scriptText, setScriptText] = useState<string>(() => seededState?.scriptText ?? DEFAULT_INITIAL_SCENE.script);
  const [scriptError, setScriptError] = useState<string | null>(null);
  const [presetName, setPresetName] = useState("my-scene");
  const [presets, setPresets] = useState<ScriptPreset[]>(() => loadPresets());
  const [selectedPresetName, setSelectedPresetName] = useState(BUILTIN_TASK_PRESET_NAME);
  const workspaceTab = controlledWorkspaceTab ?? workspaceTabState;
  const setWorkspaceTab = useCallback(
    (tab: ConstructionWorkspaceTab) => {
      if (controlledWorkspaceTab == null) setWorkspaceTabState(tab);
      onWorkspaceTabChange?.(tab);
    },
    [controlledWorkspaceTab, onWorkspaceTabChange]
  );

  const nodesForSolve = useMemo(
    () =>
      helpersVisible
        ? nodes
        : nodes.map((node) => (helperNodeIds.has(node.id) ? { ...node, hidden: true } : node)),
    [helperNodeIds, helpersVisible, nodes]
  );
  const solved = useMemo(() => evaluateConstructionGraph(nodesForSolve, constraints), [constraints, nodesForSolve]);
  const isOm78Task = taskId === OM78_TASK_ID;
  const currentProblem = OLYMPIAD_PROBLEMS.find(problem => problem.id === taskId);
  const assumptionErrors = useMemo(() => olympiadAssumptionErrors(taskId, solved.points), [taskId, solved.points]);
  const displayScene = useMemo(() => isOm78Task ? om78DiagramScene(solved)
    : isOlympiadProblemId(taskId) ? constructionDiagramScene(solved.scene) : solved.scene, [isOm78Task, taskId, solved]);
  const currentSceneScript = useMemo(
    () => buildScriptFromState(nodes, checkDefs, constraints, taskId),
    [nodes, checkDefs, constraints, taskId]
  );
  const activeCheckDefs = useMemo(
    () => checkDefs.filter((check) => !disabledCheckIds.has(check.id)),
    [checkDefs, disabledCheckIds]
  );
  const checkResults = useMemo(() => {
    const results = evaluateProblemChecks(solved, activeCheckDefs);
    return assumptionErrors.length ? results.map(check => ({ ...check, status: "invalid" as const, residual: null })) : results;
  }, [solved, activeCheckDefs, assumptionErrors]);
  const labels = useMemo<OverlayLabelSet[] | null>(() => {
    const pointLabels = buildPointLabelSet(Object.fromEntries((displayScene.points ?? []).map(p => [p.id!, p])),
      isOm78Task ? { size: 4.5, offset: 0.18 } : undefined);
    if (!isOlympiadProblemId(taskId)) return pointLabels;
    const lineLabels = nodesForSolve.flatMap(node => {
      if (node.hidden || node.type !== "perpendicularBisector") return [];
      const line = solved.lines[node.id];
      const segment = line && constructionLineDisplaySegment(line, displayScene.points ?? []);
      if (!segment) return [];
      return [{ text: `Perpendicular bisector of ${node.a}${node.b}`, color: 0x0f172a, screenHeight: 30,
        position: { x: (segment.a.x + segment.b.x) / 2, y: (segment.a.y + segment.b.y) / 2, z: (segment.a.z + segment.b.z) / 2 } }];
    });
    return [...(pointLabels ?? []), ...(lineLabels.length ? [{ labels: lineLabels, font: '600 32px "Segoe UI", sans-serif' }] : [])];
  }, [displayScene.points, isOm78Task, taskId, nodesForSolve, solved.lines]);
  const presetOptions = useMemo(() => {
    const userPresets = presets.filter((preset) => preset.name !== BUILTIN_TASK_PRESET_NAME && preset.name !== OM78_PRESET_NAME);
    return [
      { name: BUILTIN_TASK_PRESET_NAME, script: DEFAULT_OLYMPIAD_ARC_SCRIPT, savedAt: 0 },
      { name: OM78_PRESET_NAME, script: OM78_SCRIPT, savedAt: 0 },
      ...userPresets,
    ];
  }, [presets]);
  const selectedPresetIsBuiltin = selectedPresetName === BUILTIN_TASK_PRESET_NAME || selectedPresetName === OM78_PRESET_NAME;

  useEffect(() => {
    onChange({
      taskId,
      proofNotes,
      sceneMode,
      scene: displayScene,
      labels,
      checks: checkResults,
      graphObjects: solved.objects,
      errors: [...assumptionErrors, ...solved.errors],
      nodes,
      checkDefs,
      constraints,
      selectedNodeId,
      lockedNodeIds: Array.from(lockedNodeIds),
      scriptText,
    });
  }, [onChange, taskId, proofNotes, sceneMode, displayScene, assumptionErrors, solved, labels, checkResults, nodes, checkDefs, constraints, selectedNodeId, lockedNodeIds, scriptText]);
  useEffect(() => {
    if (!isOlympiadProblemId(taskId)) return;
    problemSessions.current![taskId] = { taskId, proofNotes, nodes, checkDefs, constraints, selectedNodeId, scriptText };
    const persist = () => { try { globalThis.localStorage?.setItem(problemRecoveryKey, JSON.stringify(problemSessions.current)); return true; } catch { return false; } };
    const timer = setTimeout(() => setProblemStorageIssue(!persist()), 200);
    return () => { clearTimeout(timer); persist(); };
  }, [problemRecoveryKey, taskId, proofNotes, nodes, checkDefs, constraints, selectedNodeId, scriptText]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const isPaletteShortcut = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k";
      if (!isPaletteShortcut) return;
      event.preventDefault();
      setWorkspaceTab("script");
      setPaletteOpen(true);
    };
    globalThis.addEventListener("keydown", onKeyDown);
    return () => globalThis.removeEventListener("keydown", onKeyDown);
  }, []);

  const pointIds = useMemo(() => nodes.filter(isPointNode).map((node) => node.id), [nodes]);
  const lineIds = useMemo(() => nodes.filter(isLineNode).map((node) => node.id), [nodes]);
  const circleIds = useMemo(() => nodes.filter(isCircleNode).map((node) => node.id), [nodes]);

  const selectedNode = useMemo(() => nodes.find((node) => node.id === selectedNodeId) ?? null, [nodes, selectedNodeId]);
  const selectedGraphObject = useMemo(
    () => solved.objects.find((entry) => entry.id === selectedNodeId) ?? null,
    [solved.objects, selectedNodeId]
  );

  const selectedNodeParameters = useMemo(
    () =>
      selectedNode
        ? Object.entries(selectedNode).filter(
            ([key]) => !["id", "label", "type", "hidden", "style"].includes(key)
          )
        : [],
    [selectedNode]
  );
  const selectedNodeLocked = !!(selectedNode && lockedNodeIds.has(selectedNode.id));
  const selectedNodeHelper = !!(selectedNode && helperNodeIds.has(selectedNode.id));
  const selectedNodeUsedBy = useMemo(() => {
    if (!selectedNode) return [] as string[];
    return nodes
      .filter((node) => node.id !== selectedNode.id && nodeDependencies(node).includes(selectedNode.id))
      .map((node) => node.id);
  }, [nodes, selectedNode]);
  const selectedNodeUsedByClaims = useMemo(() => {
    if (!selectedNode) return [] as string[];
    return checkDefs
      .filter((check) => checkReferencedIds(check).includes(selectedNode.id))
      .map((check) => check.label);
  }, [checkDefs, selectedNode]);
  const selectedNodeUsedByConstraints = useMemo(() => {
    if (!selectedNode) return [] as string[];
    return constraints
      .filter((constraint) => constraint.sourceId === selectedNode.id || constraint.targetId === selectedNode.id)
      .map((constraint) => constraint.label ?? constraint.id);
  }, [constraints, selectedNode]);

  const graphObjectById = useMemo(() => {
    const map = new Map<string, ConstructionObjectSummary>();
    for (const obj of solved.objects) map.set(obj.id, obj);
    return map;
  }, [solved.objects]);

  const checkDefById = useMemo(() => {
    const map = new Map<string, ProblemCheckDef>();
    for (const check of checkDefs) map.set(check.id, check);
    return map;
  }, [checkDefs]);

  const scriptParsePreview = useMemo(() => parseSceneScript(scriptText), [scriptText]);
  const scriptDiagnostics = useMemo(() => {
    const diagnostics: Array<{ line: number; kind: "error" | "warning"; message: string }> = [];
    const ids = new Set<string>();
    let objectCount = 0;
    let claimCount = 0;
    let constraintCount = 0;
    const lines = scriptText.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const parsed = parseCommandLine(trimmed, ids, claimCount + 1, constraintCount + 1);
      if (!parsed.ok) {
        diagnostics.push({ line: i + 1, kind: "error", message: parsed.error });
        break;
      }
      if (parsed.node) {
        if (ids.has(parsed.node.id)) {
          diagnostics.push({ line: i + 1, kind: "warning", message: `Alias ${parsed.node.id} already exists.` });
        }
        ids.add(parsed.node.id);
        objectCount += 1;
      }
      if (parsed.check) claimCount += 1;
      if (parsed.constraint) constraintCount += 1;
    }
    return {
      parsedSteps: objectCount + claimCount + constraintCount,
      objectCount,
      claimCount,
      constraintCount,
      warnings: diagnostics.filter((d) => d.kind === "warning"),
      errors: diagnostics.filter((d) => d.kind === "error"),
      diagnostics,
    };
  }, [scriptText]);

  const explainCheckInputs = useCallback((checkId: string) => {
    const check = checkDefById.get(checkId);
    if (!check) return "No check definition.";
    const resolved = (id: string) => graphObjectById.get(id)?.summary ?? "(missing)";
    if (check.type === "pointOnCircle") {
      return `point ${check.point}: ${resolved(check.point)} | circle ${check.circle}: ${resolved(check.circle)}`;
    }
    if (check.type === "collinear" || check.type === "concyclic") {
      return check.points.map((id) => `${id}: ${resolved(id)}`).join(" | ");
    }
    if (check.type === "perpendicular" || check.type === "parallel") {
      return check.lines.map((id) => `${id}: ${resolved(id)}`).join(" | ");
    }
    if (check.type === "equalLength") {
      const [ab, cd] = check.segments;
      return `${ab[0]}: ${resolved(ab[0])} | ${ab[1]}: ${resolved(ab[1])} | ${cd[0]}: ${resolved(cd[0])} | ${cd[1]}: ${resolved(cd[1])}`;
    }
    if (check.type === "equalAngle") {
      return check.angles
        .flat()
        .map((id) => `${id}: ${resolved(id)}`)
        .join(" | ");
    }
    if (check.type === "samePower") {
      return `point ${check.point}: ${resolved(check.point)} | circles ${check.circles[0]}, ${check.circles[1]}`;
    }
    return "Unsupported claim explainer.";
  }, [checkDefById, graphObjectById]);

  const checkFocusRefs = useCallback((checkId: string) => {
    const check = checkDefById.get(checkId);
    if (!check) return [] as string[];
    return checkReferencedIds(check);
  }, [checkDefById]);

  const focusNodeInScene = useCallback((id: string) => {
    if (!onFocusObjectInScene) return;
    const point = solved.points[id];
    if (point) {
      onFocusObjectInScene({ target: { x: point.x, y: point.y, z: point.z }, radius: 0.8 });
      return;
    }
    const line = solved.lines[id];
    if (line?.origin) {
      onFocusObjectInScene({ target: { x: line.origin.x, y: line.origin.y, z: line.origin.z }, radius: 2.5 });
      return;
    }
    const circle = solved.circles[id];
    if (circle?.center) {
      onFocusObjectInScene({
        target: { x: circle.center.x, y: circle.center.y, z: circle.center.z },
        radius: Math.max(1, Number(circle.radius) * 1.6),
      });
      return;
    }
    const samples = solved.paths[id]?.filter((sample) => sample !== null);
    if (samples?.length) {
      const bounds = (["x", "y", "z"] as const).map((axis) => {
        const values = samples.map((sample) => sample[axis]);
        const min = Math.min(...values), max = Math.max(...values);
        return { center: min / 2 + max / 2, extent: max / 2 - min / 2 };
      });
      onFocusObjectInScene({
        target: { x: bounds[0].center, y: bounds[1].center, z: bounds[2].center },
        radius: Math.max(0.8, ...bounds.map((axis) => axis.extent)),
      });
    }
  }, [onFocusObjectInScene, solved.circles, solved.lines, solved.paths, solved.points]);

  const checkResultById = useMemo(() => {
    const map = new Map<string, ProblemCheckResult>();
    for (const row of checkResults) map.set(row.id, row);
    return map;
  }, [checkResults]);
  const claimRows = useMemo(() => {
    const rows = checkDefs.map((def) => {
      const result = checkResultById.get(def.id);
      const disabled = disabledCheckIds.has(def.id);
      const status = disabled ? "invalid" : result?.status ?? "invalid";
      const residual = disabled ? null : result?.residual ?? null;
      const tolerance =
        def.type === "perpendicular" || def.type === "parallel"
          ? Math.abs(def.toleranceDeg ?? 0.6)
          : Math.abs(("tolerance" in def ? def.tolerance : undefined) ?? 1e-3);
      const unit = def.type === "perpendicular" || def.type === "parallel" ? "deg" : "unit";
      return { def, result, disabled, status, residual, tolerance, unit };
    });
    if (claimsSortMode === "name") {
      rows.sort((a, b) => a.def.label.localeCompare(b.def.label));
    } else if (claimsSortMode === "residual") {
      rows.sort((a, b) => {
        const ar = a.residual == null ? Number.POSITIVE_INFINITY : Math.abs(a.residual);
        const br = b.residual == null ? Number.POSITIVE_INFINITY : Math.abs(b.residual);
        return ar - br;
      });
    } else {
      const rank: Record<string, number> = { fail: 0, invalid: 1, ok: 2 };
      rows.sort((a, b) => (rank[a.status] ?? 3) - (rank[b.status] ?? 3));
    }
    return rows;
  }, [checkDefs, checkResultById, claimsSortMode, disabledCheckIds]);

  const snapshotCurrent = useCallback((): ConstructionHistoryState => ({
    taskId,
    nodes: nodes.map((node) => ({ ...node, style: node.style ? { ...node.style } : undefined })),
    checkDefs: checkDefs.map((check) => ({ ...check })),
    constraints: constraints.map((constraint) => ({ ...constraint })),
    selectedNodeId,
    lockedNodeIds: Array.from(lockedNodeIds).sort(),
    helperNodeIds: Array.from(helperNodeIds).sort(),
    disabledCheckIds: Array.from(disabledCheckIds).sort(),
  }), [taskId, checkDefs, constraints, disabledCheckIds, helperNodeIds, lockedNodeIds, nodes, selectedNodeId]);

  useEffect(() => {
    const history = historyRef.current;
    if (history.applying || viewportDragRef.current || motionDragRef.current) return;
    const next = snapshotCurrent();
    const signature = scratchHistorySignature(next);
    if (history.signature === signature) return;
    const graph = scratchHistoryGraph(next);
    if (!history.adapter) {
      history.adapter = new GeometryDocumentAdapter(createGeometryDocument({
        stableKey: "geometry-scratch-history",
        source: {
          geometry: null, objects: [], surfaces: [], constructions: [], relationships: [], parameters: {},
          extensions: { "math3d.geometry.scratch.v1": graph },
        },
      }), 199);
    } else {
      replaceGeometryScratchGraph(history.adapter, graph);
      setHistoryAvailability({ undo: true, redo: false });
    }
    history.signature = signature;
  }, [snapshotCurrent]);

  const applyHistoryState = useCallback((state: ConstructionHistoryState) => {
    historyRef.current.applying = true;
    setTaskId(state.taskId);
    setNodes(state.nodes.map((node) => ({ ...node, style: node.style ? { ...node.style } : undefined })));
    setCheckDefs(state.checkDefs.map((check) => ({ ...check })));
    setConstraints(state.constraints.map((constraint) => ({ ...constraint })));
    setSelectedNodeId(state.selectedNodeId);
    setLockedNodeIds(new Set(state.lockedNodeIds));
    setHelperNodeIds(new Set(state.helperNodeIds));
    setDisabledCheckIds(new Set(state.disabledCheckIds));
    queueMicrotask(() => {
      historyRef.current.applying = false;
    });
  }, []);

  const stepHistory = useCallback((direction: "undo" | "redo") => {
    const history = historyRef.current;
    const adapter = history.adapter;
    if (!adapter || viewportDragRef.current || motionDragRef.current || !adapter[direction]()) return;
    const restored = geometryDocumentScratchGraph(adapter);
    if (!restored.ok) return;
    const { scriptText: _source, ...state } = restored.graph as unknown as ConstructionHistoryState & { scriptText: string };
    history.signature = scratchHistorySignature(state);
    applyHistoryState(state);
    const status = adapter.history();
    setHistoryAvailability({ undo: status.undoDepth > 0, redo: status.redoDepth > 0 });
  }, [applyHistoryState]);
  const undoHistory = useCallback(() => stepHistory("undo"), [stepHistory]);
  const redoHistory = useCallback(() => stepHistory("redo"), [stepHistory]);

  const restoreGeometry = useCallback((state: ConstructionLabSeed) => {
    if (state.taskId !== taskId) return;
    setNodes(state.nodes); setCheckDefs(state.checkDefs); setConstraints(state.constraints ?? []);
    setSelectedNodeId(state.selectedNodeId ?? "A"); lastDragBefore.current = null;
  }, [taskId]);
  const undoLastDrag = useCallback(() => { if (lastDragBefore.current) restoreGeometry(lastDragBefore.current); }, [restoreGeometry]);
  const restoreValid = useCallback(() => {
    const key = taskId ?? "free", saved = lastValidConstruction.current[key];
    if (saved) { restoreGeometry(saved); return; }
    const problem = OLYMPIAD_PROBLEMS.find(entry => entry.id === taskId);
    if (!problem) return;
    const parsed = parseSceneScript(problem.script); if (parsed.error) return;
    const initial = taskId === OM78_TASK_ID ? createOm78Construction() : { nodes: parsed.nodes, checkDefs: parsed.checks };
    restoreGeometry({ ...initial, taskId, constraints: parsed.constraints, selectedNodeId: "A" });
  }, [taskId, restoreGeometry]);
  useEffect(() => {
    workspaceLink.setGraph(solved);
  }, [workspaceLink.setGraph, solved]);
  useEffect(() => {
    const selected = workspaceLink.selection.ids[0];
    if (selected && nodes.some(node => node.id === selected)) setSelectedNodeId(selected);
  }, [workspaceLink.selection, nodes]);
  useEffect(() => {
    const key = taskId ?? "free";
    if (!assumptionErrors.length && !solved.errors.length && checkResults.every(check => check.status === "ok") && !viewportDragRef.current) {
      lastValidConstruction.current[key] = { taskId, nodes, checkDefs, constraints, selectedNodeId };
      try { localStorage.setItem(`${problemRecoveryKey}:valid:${key}`, JSON.stringify(lastValidConstruction.current[key])); } catch { /* Keep recovery in memory. */ }
    } else if (!lastValidConstruction.current[key]) {
      try {
        const saved = JSON.parse(localStorage.getItem(`${problemRecoveryKey}:valid:${key}`) ?? "null") as ConstructionLabSeed | null;
        if (saved && saved.taskId === taskId && Array.isArray(saved.nodes) && Array.isArray(saved.checkDefs)) {
          const result = evaluateConstructionGraph(saved.nodes, saved.constraints ?? []);
          if (!result.errors.length && !olympiadAssumptionErrors(taskId, result.points).length && evaluateProblemChecks(result, saved.checkDefs).every(check => check.status === "ok")) lastValidConstruction.current[key] = saved;
        }
      } catch { /* Invalid recovery data must not replace the construction. */ }
    }
    workspaceLink.setRecovery({ canUndoDrag: !!lastDragBefore.current && lastDragBefore.current.taskId === taskId,
      canRestore: !!lastValidConstruction.current[key] || isOlympiadProblemId(taskId),
      restoreLabel: lastValidConstruction.current[key] ? "Restore last valid construction" : "Restore valid starting construction",
      undoDrag: undoLastDrag, restore: restoreValid });
  }, [nodes, checkDefs, constraints, taskId, selectedNodeId, assumptionErrors, solved, checkResults, problemRecoveryKey, undoLastDrag, restoreValid, workspaceLink.setRecovery]);
  useEffect(() => () => { workspaceLink.setRecovery(null); workspaceLink.setGraph(null); workspaceLink.select([], "script"); }, [workspaceLink.setRecovery, workspaceLink.setGraph, workspaceLink.select]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if ((event.target as HTMLElement | null)?.closest("textarea,input,[contenteditable='true']")) return;
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        undoHistory();
        return;
      }
      if (key === "y" || (key === "z" && event.shiftKey)) {
        event.preventDefault();
        redoHistory();
      }
    };
    globalThis.addEventListener("keydown", onKeyDown);
    return () => globalThis.removeEventListener("keydown", onKeyDown);
  }, [redoHistory, undoHistory]);

  const sceneObjectStats = useMemo(() => {
    const stats = {
      total: solved.objects.length,
      visible: 0,
      invalid: 0,
      point: 0,
      line: 0,
      circle: 0,
    };
    for (const obj of solved.objects) {
      if (!obj.hidden) stats.visible += 1;
      if (!obj.valid) stats.invalid += 1;
      if (obj.type === "point") stats.point += 1;
      if (obj.type === "line") stats.line += 1;
      if (obj.type === "circle") stats.circle += 1;
    }
    return stats;
  }, [solved.objects]);

  const toggleNodeVisible = useCallback((id: string) => {
    if (lockedNodeIds.has(id)) return;
    setNodes((prev) =>
      prev.map((node) => (node.id === id ? { ...node, hidden: !node.hidden } : node))
    );
  }, [lockedNodeIds]);

  const updateToolField = (key: string, value: string) => {
    setToolForm((prev) => ({ ...prev, [key]: value }));
  };
  const updateCheckField = (key: string, value: string) => {
    setCheckForm((prev) => ({ ...prev, [key]: value }));
  };
  const toolValue = (key: string) => toolForm[key] ?? "";
  const checkValue = (key: string) => checkForm[key] ?? "";
  const toolRequiredFields: Record<ToolKind, string[]> = {
    point: [],
    line: ["a", "b"],
    perpendicular: ["line", "point"],
    parallel: ["line", "point"],
    perpBisector: ["a", "b"],
    angleBisector: ["vertex", "a", "c"],
    circle: ["center", "point"],
    circle3: ["a", "b", "c"],
    circumcircle: ["a", "b", "c"],
    circumcenter: ["a", "b", "c"],
    midpoint: ["a", "b"],
    arcMidpoint: ["circle", "b", "c"],
    intersection: ["lineA", "lineB"],
    secondIntersection: ["line", "circle", "exclude"],
  };
  const missingRequiredToolFields = useMemo(
    () => toolRequiredFields[tool].filter((field) => !String(toolForm[field] ?? "").trim().length),
    [tool, toolForm]
  );
  const pointPlacementMode = workspaceTab === "build" && buildMode === "create" && tool === "point";

  const useSelectedObjectsForTool = useCallback(() => {
    if (!selectedNodeId) {
      setToolError("Select an object in scene contents first.");
      return;
    }
    const selected = graphObjectById.get(selectedNodeId);
    if (!selected) {
      setToolError("Selected object is not solved.");
      return;
    }
    const pointFieldsByTool: Record<ToolKind, string[]> = {
      point: [],
      line: ["a", "b"],
      perpendicular: ["point"],
      parallel: ["point"],
      perpBisector: ["a", "b"],
      angleBisector: ["vertex", "a", "c"],
      circle: ["center", "point"],
      circle3: ["a", "b", "c"],
      circumcircle: ["a", "b", "c"],
      circumcenter: ["a", "b", "c"],
      midpoint: ["a", "b"],
      arcMidpoint: ["b", "c", "exclude"],
      intersection: [],
      secondIntersection: ["exclude"],
    };
    const lineFieldsByTool: Record<ToolKind, string[]> = {
      point: [],
      line: [],
      perpendicular: ["line"],
      parallel: ["line"],
      perpBisector: [],
      angleBisector: [],
      circle: [],
      circle3: [],
      circumcircle: [],
      circumcenter: [],
      midpoint: [],
      arcMidpoint: [],
      intersection: ["lineA", "lineB"],
      secondIntersection: ["line"],
    };
    const circleFieldsByTool: Record<ToolKind, string[]> = {
      point: [],
      line: [],
      perpendicular: [],
      parallel: [],
      perpBisector: [],
      angleBisector: [],
      circle: [],
      circle3: [],
      circumcircle: [],
      circumcenter: [],
      midpoint: [],
      arcMidpoint: ["circle"],
      intersection: [],
      secondIntersection: ["circle"],
    };

    const fieldPool =
      selected.type === "point"
        ? pointFieldsByTool[tool]
        : selected.type === "line"
          ? lineFieldsByTool[tool]
          : circleFieldsByTool[tool];
    if (!fieldPool.length) {
      setToolError(`Selected ${selected.type} cannot be used for this tool.`);
      return;
    }
    setToolForm((prev) => {
      const next = { ...prev };
      const target = fieldPool.find((field) => !String(prev[field] ?? "").trim().length) ?? fieldPool[0];
      next[target] = selected.id;
      return next;
    });
    setToolError(null);
  }, [graphObjectById, selectedNodeId, tool]);

  const swapToolInputs = useCallback(() => {
    const pair: [string, string] | null =
      tool === "line" || tool === "perpBisector" || tool === "midpoint"
        ? ["a", "b"]
        : tool === "circle3" || tool === "circumcircle" || tool === "circumcenter"
          ? ["a", "b"]
          : tool === "intersection"
            ? ["lineA", "lineB"]
            : tool === "arcMidpoint"
              ? ["b", "c"]
              : null;
    if (!pair) {
      setToolError("Swap is not available for this tool.");
      return;
    }
    setToolForm((prev) => ({ ...prev, [pair[0]]: prev[pair[1]] ?? "", [pair[1]]: prev[pair[0]] ?? "" }));
    setToolError(null);
  }, [tool]);

  const clearBuildSelections = useCallback(() => {
    setToolForm({});
    setSelectedNodeId("");
    setToolError(null);
  }, []);

  const addNode = useCallback((node: ConstructionNode, nextMode: BuildMode = "select") => {
    setNodes((prev) => [...prev, node]);
    setSelectedNodeId(node.id);
    setBuildMode(nextMode);
  }, []);

  const addDynamicConstruction = useCallback((construction: ConstructionNode[], selected: string) => {
    setNodes((previous) => [...previous, ...construction]);
    setSelectedNodeId(selected);
    setBuildMode("select");
  }, []);

  const updateMotion = useCallback((id: string, phase: number, gesture: "start" | "change" | "end" | "cancel") => {
    if (gesture === "start") {
      motionDragRef.current = { id, phase };
      return;
    }
    if (gesture === "end" || gesture === "cancel") {
      const current = motionDragRef.current;
      if (current?.id !== id) return;
      motionDragRef.current = null;
      if (gesture === "cancel") phase = current.phase;
    }
    setNodes((previous) => previous.map((node) =>
      node.id === id && node.type === "dynamic" && node.recipe.kind === "motion"
        ? { ...node, recipe: { ...node.recipe, phase } } : node
    ));
  }, []);

  const deleteNode = useCallback((nodeId: string) => {
    setNodes((prev) => prev.filter((node) => node.id !== nodeId));
    setConstraints((prev) => prev.filter((constraint) => constraint.sourceId !== nodeId && constraint.targetId !== nodeId));
  }, []);

  useEffect(() => {
    onPointPlacementModeChange?.(pointPlacementMode);
  }, [onPointPlacementModeChange, pointPlacementMode]);

  useEffect(() => {
    if (!pointPlacementMode || !viewportPickPoint) return;
    const ids = new Set(nodes.map((node) => node.id));
    const requestedId = cleanId(toolForm["id"] ?? "");
    const id = uniqueId(requestedId || "P", ids);
    addNode({
      id,
      label: id,
      type: "freePoint",
      point: { x: viewportPickPoint.x, y: viewportPickPoint.y, z: viewportPickPoint.z },
      style: { color: 0xef4444, size: 0.045 },
    }, "create");
    setToolForm((prev) => ({
      ...prev,
      x: viewportPickPoint.x.toFixed(3),
      y: viewportPickPoint.y.toFixed(3),
      z: viewportPickPoint.z.toFixed(3),
    }));
    onViewportPickConsumed?.();
  }, [addNode, nodes, onViewportPickConsumed, pointPlacementMode, toolForm, viewportPickPoint]);

  useEffect(() => {
    if (!viewportMovePoint || lastViewportMoveRef.current === viewportMovePoint) return;
    lastViewportMoveRef.current = viewportMovePoint;
    if ((viewportMovePoint.sessionId && viewportMovePoint.sessionId !== taskId) || lockedNodeIds.has(viewportMovePoint.id)) {
      viewportDragRef.current = null;
      onViewportMoveConsumed?.();
      return;
    }
    const id = viewportMovePoint.id;
    const phase = viewportMovePoint.phase;
    if ((phase === "start" || phase === "move") && !viewportDragRef.current) viewportDragRef.current = { id, before: snapshotCurrent() };
    if (phase === "start") { setSelectedNodeId(id); setBuildMode("select"); onViewportMoveConsumed?.(); return; }
    if (phase === "cancel") {
      const before = viewportDragRef.current?.before;
      viewportDragRef.current = null;
      if (before) { setNodes(before.nodes); setSelectedNodeId(before.selectedNodeId); onViewportMoveConsumed?.(); return; }
    }
    if (phase === "end") { if (viewportDragRef.current) lastDragBefore.current = viewportDragRef.current.before; viewportDragRef.current = null; }
    const p = viewportMovePoint.point;
    const nextPoint = {
      x: Number(p.x),
      y: Number(p.y),
      z: Number(p.z),
    };
    if (!id || !Number.isFinite(nextPoint.x) || !Number.isFinite(nextPoint.y) || !Number.isFinite(nextPoint.z)) {
      onViewportMoveConsumed?.();
      return;
    }
    setNodes((prev) =>
      prev.map((node) =>
        node.id === id && node.type === "freePoint" && !lockedNodeIds.has(node.id)
          ? { ...node, point: { ...nextPoint, z: taskId === OM78_TASK_ID && sceneMode === "plane2d" ? node.point.z : nextPoint.z } }
          : node
      )
    );
    setSelectedNodeId(id);
    setBuildMode("select");
    onViewportMoveConsumed?.();
  }, [taskId, sceneMode, lockedNodeIds, onViewportMoveConsumed, viewportMovePoint, snapshotCurrent]);

  useEffect(() => {
    const ids = new Set(nodes.map((node) => node.id));
    if (!ids.size) {
      if (selectedNodeId) setSelectedNodeId("");
      return;
    }
    if (!selectedNodeId || !ids.has(selectedNodeId)) {
      setSelectedNodeId(nodes[0]?.id ?? "");
    }
  }, [nodes, selectedNodeId]);

  useEffect(() => {
    const ids = new Set(nodes.map((node) => node.id));
    setLockedNodeIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (ids.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
    setHelperNodeIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (ids.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [nodes]);

  useEffect(() => {
    const ids = new Set(checkDefs.map((check) => check.id));
    setDisabledCheckIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (ids.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [checkDefs]);

  const parseWithCurrentState = useCallback(
    (command: string) => {
      const ids = new Set(nodes.map((node) => node.id));
      return parseCommandLine(command, ids, checkDefs.length + 1, constraints.length + 1);
    },
    [nodes, checkDefs.length, constraints.length]
  );

  const palettePreview = useMemo(() => parseWithCurrentState(paletteInput), [parseWithCurrentState, paletteInput]);

  const executeParsedCommand = (parsed: ParseResult) => {
    if (!parsed.ok) return;
    if (parsed.node) addNode(parsed.node);
    if (parsed.check) {
      setCheckDefs((prev) => [...prev, parsed.check!]);
      setBuildMode("check");
    }
    if (parsed.constraint) {
      setConstraints((prev) => [...prev, parsed.constraint!]);
      setBuildMode("select");
    }
  };

  const handleAddFromCreateTool = () => {
    setToolError(null);
    const ids = new Set(nodes.map((node) => node.id));
    const requestedId = cleanId(toolValue("id"));
    const makeId = (base: string) => uniqueId(requestedId || base, ids);

    const fail = (message: string) => {
      setToolError(message);
      return;
    };

    if (tool === "point") {
      const id = makeId("P");
      addNode({
        id,
        label: id,
        type: "freePoint",
        point: {
          x: parseNumber(toolValue("x"), 0),
          y: parseNumber(toolValue("y"), 0),
          z: parseNumber(toolValue("z"), 0),
        },
        style: { color: 0xef4444, size: 0.045 },
      });
      return;
    }
    if (tool === "line") {
      if (!toolValue("a") || !toolValue("b")) return fail("Line requires points a and b.");
      const id = makeId(`${toolValue("a")}${toolValue("b")}`);
      addNode({ id, label: id, type: "lineThroughPoints", a: toolValue("a"), b: toolValue("b"), style: { color: 0x6b7280, length: 6 } });
      return;
    }
    if (tool === "perpendicular") {
      if (!toolValue("line") || !toolValue("point")) return fail("Perpendicular requires line and point.");
      const id = makeId(`${toolValue("point")}_perp_${toolValue("line")}`);
      addNode({ id, label: id, type: "perpendicularLine", line: toolValue("line"), point: toolValue("point"), style: { color: 0x0f766e, length: 6 } });
      return;
    }
    if (tool === "parallel") {
      if (!toolValue("line") || !toolValue("point")) return fail("Parallel requires line and point.");
      const id = makeId(`${toolValue("point")}_parallel_${toolValue("line")}`);
      addNode({ id, label: id, type: "parallelLine", line: toolValue("line"), point: toolValue("point"), style: { color: 0x7c3aed, length: 6 } });
      return;
    }
    if (tool === "perpBisector") {
      if (!toolValue("a") || !toolValue("b")) return fail("Perpendicular bisector requires points a and b.");
      const id = makeId(`bis${toolValue("a")}${toolValue("b")}`);
      addNode({ id, label: id, type: "perpendicularBisector", a: toolValue("a"), b: toolValue("b"), style: { color: 0x0891b2, length: 6 } });
      return;
    }
    if (tool === "angleBisector") {
      if (!toolValue("vertex") || !toolValue("a") || !toolValue("c")) return fail("Angle bisector requires vertex, a, c.");
      const id = makeId(`bis${toolValue("a")}${toolValue("vertex")}${toolValue("c")}`);
      addNode({
        id,
        label: id,
        type: "angleBisector",
        vertex: toolValue("vertex"),
        a: toolValue("a"),
        c: toolValue("c"),
        style: { color: 0xa855f7, length: 6 },
      });
      return;
    }
    if (tool === "circle") {
      if (!toolValue("center") || !toolValue("point")) return fail("Circle requires center and point.");
      const id = makeId("C");
      addNode({ id, label: id, type: "circleCenterPoint", center: toolValue("center"), point: toolValue("point"), style: { color: 0x2563eb, segments: 96 } });
      return;
    }
    if (tool === "circle3") {
      if (!toolValue("a") || !toolValue("b") || !toolValue("c")) return fail("Circle through 3 points requires a,b,c.");
      const id = makeId("Gamma");
      addNode({ id, label: id, type: "circleThrough3Points", a: toolValue("a"), b: toolValue("b"), c: toolValue("c"), style: { color: 0x7c3aed, segments: 96 } });
      return;
    }
    if (tool === "circumcircle") {
      if (!toolValue("a") || !toolValue("b") || !toolValue("c")) return fail("Circumcircle requires a,b,c.");
      const id = makeId("Omega");
      addNode({ id, label: id, type: "circleThrough3Points", a: toolValue("a"), b: toolValue("b"), c: toolValue("c"), style: { color: 0x2563eb, segments: 96 } });
      return;
    }
    if (tool === "circumcenter") {
      if (!toolValue("a") || !toolValue("b") || !toolValue("c")) return fail("Circumcenter requires a,b,c.");
      const id = makeId("O");
      addNode({ id, label: id, type: "circumcenter", a: toolValue("a"), b: toolValue("b"), c: toolValue("c"), style: { color: 0xf59e0b, size: 0.045 } });
      return;
    }
    if (tool === "midpoint") {
      if (!toolValue("a") || !toolValue("b")) return fail("Midpoint requires a,b.");
      const id = makeId("M");
      addNode({ id, label: id, type: "midpoint", a: toolValue("a"), b: toolValue("b"), style: { color: 0x22c55e, size: 0.045 } });
      return;
    }
    if (tool === "arcMidpoint") {
      if (!toolValue("circle") || !toolValue("b") || !toolValue("c")) return fail("Arc midpoint requires circle,b,c.");
      const id = makeId("M");
      addNode({
        id,
        label: id,
        type: "arcMidpointOnCircle",
        circle: toolValue("circle"),
        b: toolValue("b"),
        c: toolValue("c"),
        excludePoint: toolValue("exclude") || undefined,
        style: { color: 0x22c55e, size: 0.05 },
      });
      return;
    }
    if (tool === "intersection") {
      if (!toolValue("lineA") || !toolValue("lineB")) return fail("Intersection requires lineA and lineB.");
      const id = makeId("X");
      addNode({ id, label: id, type: "lineLineIntersection", lineA: toolValue("lineA"), lineB: toolValue("lineB"), style: { color: 0xdc2626, size: 0.05 } });
      return;
    }
    if (!toolValue("line") || !toolValue("circle") || !toolValue("exclude")) return fail("Second intersection requires line, circle, exclude point.");
    const id = makeId("P");
    addNode({
      id,
      label: id,
      type: "lineCircleIntersection",
      line: toolValue("line"),
      circle: toolValue("circle"),
      choice: { mode: "otherThan", point: toolValue("exclude") },
      style: { color: 0xf97316, size: 0.045 },
    });
  };

  const handleAddCheck = () => {
    setCheckError(null);
    const id = `check_${checkDefs.length + 1}`;
    if (checkKind === "pointOnCircle") {
      if (!checkValue("point") || !checkValue("circle")) {
        setCheckError("Point-on-circle requires point and circle.");
        return;
      }
      setCheckDefs((prev) => [...prev, { id, label: `${checkValue("point")} on ${checkValue("circle")}`, type: "pointOnCircle", point: checkValue("point"), circle: checkValue("circle"), tolerance: 2e-3 }]);
      return;
    }
    if (checkKind === "collinear") {
      if (!checkValue("a") || !checkValue("b") || !checkValue("c")) {
        setCheckError("Collinear requires a, b, c.");
        return;
      }
      setCheckDefs((prev) => [...prev, { id, label: `${checkValue("a")},${checkValue("b")},${checkValue("c")} collinear`, type: "collinear", points: [checkValue("a"), checkValue("b"), checkValue("c")], tolerance: 1e-3 }]);
      return;
    }
    if (checkKind === "concyclic") {
      if (!checkValue("a") || !checkValue("b") || !checkValue("c") || !checkValue("d")) {
        setCheckError("Concyclic requires a, b, c, d.");
        return;
      }
      setCheckDefs((prev) => [...prev, { id, label: `${checkValue("a")},${checkValue("b")},${checkValue("c")},${checkValue("d")} concyclic`, type: "concyclic", points: [checkValue("a"), checkValue("b"), checkValue("c"), checkValue("d")], tolerance: 2e-3 }]);
      return;
    }
    if (checkKind === "perpendicular" || checkKind === "parallel") {
      if (!checkValue("lineA") || !checkValue("lineB")) {
        setCheckError("Perpendicular/parallel requires lineA and lineB.");
        return;
      }
      setCheckDefs((prev) => [
        ...prev,
        checkKind === "perpendicular"
          ? { id, label: `${checkValue("lineA")} perpendicular ${checkValue("lineB")}`, type: "perpendicular", lines: [checkValue("lineA"), checkValue("lineB")], toleranceDeg: 0.6 }
          : { id, label: `${checkValue("lineA")} parallel ${checkValue("lineB")}`, type: "parallel", lines: [checkValue("lineA"), checkValue("lineB")], toleranceDeg: 0.6 },
      ]);
      return;
    }
    if (!checkValue("a") || !checkValue("b") || !checkValue("c") || !checkValue("d")) {
      setCheckError("Equal distance requires a,b,c,d.");
      return;
    }
    setCheckDefs((prev) => [...prev, { id, label: `|${checkValue("a")}${checkValue("b")}| = |${checkValue("c")}${checkValue("d")}|`, type: "equalLength", segments: [[checkValue("a"), checkValue("b")], [checkValue("c"), checkValue("d")]], tolerance: 2e-3 }]);
  };

  const executePalette = () => {
    setPaletteError(null);
    const parsed = parseWithCurrentState(paletteInput);
    if (!parsed.ok) {
      setPaletteError(parsed.error);
      return;
    }
    executeParsedCommand(parsed);
    setPaletteInput("");
    setPaletteOpen(false);
  };

  const applyScriptToScene = useCallback((script: string): GeometryScriptRunResult => {
    const parsed = parseSceneScript(script);
    if (parsed.error) {
      setScriptError(parsed.error);
      return { ok: false, error: parsed.error };
    }
    if (!parsed.nodes.length) {
      setScriptError("Script produced no construction objects.");
      return { ok: false, error: "Script produced no construction objects." };
    }
    const evaluated = evaluateConstructionGraph(parsed.nodes, parsed.constraints);
    if (evaluated.errors.length) {
      const error = evaluated.errors.join("\n");
      setScriptError(error);
      return { ok: false, error };
    }
    setScriptError(null);
    lastDragBefore.current = null;
    const nextTaskId = olympiadProblemFromScript(script);
    setTaskId(nextTaskId);
    const reconciled = reconcileConstructionScript(parsed.nodes, parsed.checks, nodes, checkDefs);
    setNodes(reconciled.nodes);
    setCheckDefs(reconciled.checks);
    setConstraints(parsed.constraints);
    setDisabledCheckIds(new Set());
    setLockedNodeIds(new Set());
    setHelperNodeIds(new Set());
    setSelectedNodeId(parsed.nodes[0].id);
    setBuildMode("select");
    return { ok: true, message: `Applied ${parsed.nodes.length} construction objects and ${parsed.checks.length} checks.`,
      sceneSource: buildScriptFromState(reconciled.nodes, reconciled.checks, parsed.constraints, nextTaskId) };
  }, [nodes, checkDefs]);

  const focusScriptLine = useCallback((lineNumber: number) => {
    const textarea = scriptEditorRef.current;
    if (!textarea || lineNumber < 1) return;
    const lines = textarea.value.split(/\r?\n/);
    let start = 0;
    for (let i = 0; i < Math.min(lineNumber - 1, lines.length); i++) start += lines[i].length + 1;
    const end = start + (lines[lineNumber - 1]?.length ?? 0);
    textarea.focus();
    textarea.setSelectionRange(start, end);
  }, [scriptText]);

  const runScriptFragment = useCallback((fragment: string, startLine = 1) => {
    const lines = fragment.split(/\r?\n/);
    const ids = new Set(nodes.map((node) => node.id));
    const nextNodes = nodes.slice();
    const nextChecks = checkDefs.slice();
    const nextConstraints = constraints.slice();
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const parsed = parseCommandLine(line, ids, nextChecks.length + 1, nextConstraints.length + 1);
      if (!parsed.ok) {
        const absoluteLine = startLine + i;
        setScriptError(`Line ${absoluteLine}: ${parsed.error}`);
        focusScriptLine(absoluteLine);
        return;
      }
      if (parsed.node) {
        nextNodes.push(parsed.node);
        ids.add(parsed.node.id);
      }
      if (parsed.check) nextChecks.push(parsed.check);
      if (parsed.constraint) nextConstraints.push(parsed.constraint);
    }
    const evaluated = evaluateConstructionGraph(nextNodes, nextConstraints);
    if (evaluated.errors.length) { setScriptError(evaluated.errors.join("\n")); return; }
    setNodes(nextNodes);
    setCheckDefs(nextChecks);
    setConstraints(nextConstraints);
    setScriptError(null);
  }, [checkDefs, constraints, focusScriptLine, nodes]);

  const runSelectedScript = useCallback(() => {
    const textarea = scriptEditorRef.current;
    if (!textarea) return;
    const text = scriptText;
    const start = textarea.selectionStart ?? 0;
    const end = textarea.selectionEnd ?? start;
    if (end > start) {
      const selected = text.slice(start, end);
      const lineOffset = text.slice(0, start).split(/\r?\n/).length;
      runScriptFragment(selected, lineOffset);
      return;
    }
    const lines = text.split(/\r?\n/);
    const lineIndex = text.slice(0, start).split(/\r?\n/).length - 1;
    const current = lines[lineIndex] ?? "";
    runScriptFragment(current, lineIndex + 1);
  }, [runScriptFragment, scriptText]);

  const runScriptFromCursor = useCallback(() => {
    const textarea = scriptEditorRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart ?? 0;
    const lineIndex = scriptText.slice(0, start).split(/\r?\n/).length - 1;
    const lines = scriptText.split(/\r?\n/);
    const fragment = lines.slice(lineIndex).join("\n");
    runScriptFragment(fragment, lineIndex + 1);
  }, [runScriptFragment, scriptText]);

  const regenerateScriptFromScene = () => {
    const generated = buildScriptFromState(nodes, checkDefs, constraints, taskId);
    if (scriptSyncMode === "overwrite") {
      setScriptText(generated);
      setScriptError(null);
      return;
    }
    if (scriptSyncMode === "appendNew") {
      const currentLines = new Set(scriptText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean));
      const additions = generated
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !currentLines.has(line));
      if (additions.length) {
        setScriptText((prev) => `${prev.trimEnd()}\n${additions.join("\n")}`);
      }
      setScriptError(null);
      return;
    }
    const comments = scriptText
      .split(/\r?\n/)
      .filter((line) => line.trim().startsWith("#"));
    setScriptText([...comments, generated].join("\n"));
    setScriptError(null);
  };

  const saveScriptPreset = useCallback((nameRaw: string, script: string) => {
    const name = cleanId(nameRaw) || `preset_${Date.now()}`;
    const next: ScriptPreset[] = [
      { name, script, savedAt: Date.now() },
      ...presets.filter((preset) => preset.name !== name),
    ].slice(0, 30);
    setPresets(next);
    setSelectedPresetName(name);
    savePresets(next);
    return name;
  }, [presets]);

  const saveCurrentScriptPreset = () => {
    saveScriptPreset(presetName, scriptText);
  };

  const loadSelectedPreset = () => {
    if (selectedPresetName === OM78_PRESET_NAME) { loadOm78Task(); return; }
    if (selectedPresetName === BUILTIN_TASK_PRESET_NAME) { resetToEmbeddedTask(); return; }
    const preset = presetOptions.find((entry) => entry.name === selectedPresetName);
    if (!preset) return;
    setScriptText(preset.script);
    applyScriptToScene(preset.script);
  };

  const deleteSelectedPreset = () => {
    if (!selectedPresetName || selectedPresetIsBuiltin) return;
    const next = presets.filter((preset) => preset.name !== selectedPresetName);
    setPresets(next);
    setSelectedPresetName(BUILTIN_TASK_PRESET_NAME);
    savePresets(next);
  };

  const restoreProblemSeed = (next: ConstructionLabSeed) => {
    setEditorSessionId(next.taskId ?? "free");
    setTaskId(next.taskId); setProofNotes(next.proofNotes ?? "");
    setNodes(next.nodes); setCheckDefs(next.checkDefs); setConstraints(next.constraints ?? []);
    setSelectedNodeId(next.selectedNodeId ?? next.nodes[0]?.id ?? "");
    setScriptText(next.scriptText ?? buildScriptFromState(next.nodes, next.checkDefs, next.constraints, next.taskId));
    const problem = OLYMPIAD_PROBLEMS.find(entry => entry.id === next.taskId);
    setSceneName(problem?.title ?? "Construction"); setSceneMetadata(problem?.statement ?? "");
    setSceneMode("plane2d"); setSceneType(problem ? "task" : "free");
    setDisabledCheckIds(new Set()); setLockedNodeIds(new Set()); setHelperNodeIds(new Set());
    setHelpersVisible(true); setScriptError(null); setBuildMode("select");
  };
  const openOlympiadProblem = (id: OlympiadProblemId, reset = false) => {
    const previous: ConstructionLabSeed = { taskId, proofNotes, nodes, checkDefs, constraints, selectedNodeId, scriptText };
    problemSessions.current!._previous = previous;
    if (isOlympiadProblemId(taskId)) problemSessions.current![taskId] = previous;
    const problem = OLYMPIAD_PROBLEMS.find(entry => entry.id === id)!;
    const parsed = parseSceneScript(problem.script);
    if (parsed.error) { setScriptError(parsed.error); return; }
    const initial = id === OM78_TASK_ID ? createOm78Construction() : { nodes: parsed.nodes, checkDefs: parsed.checks };
    const next = !reset && problemSessions.current![id] || { ...initial, taskId: id, proofNotes: "", constraints: parsed.constraints, selectedNodeId: "A", scriptText: problem.script };
    restoreProblemSeed(next); setWorkspaceTab("task");
  };
  const returnToPreviousConstruction = () => {
    const previous = problemSessions.current!._previous;
    if (!previous) return;
    problemSessions.current!._previous = { taskId, proofNotes, nodes, checkDefs, constraints, selectedNodeId, scriptText };
    restoreProblemSeed(previous); setWorkspaceTab(isOlympiadProblemId(previous.taskId) ? "task" : "build");
  };
  const openOlympiadStep = (tab: ConstructionWorkspaceTab) => {
    scriptPlacement.onChange(tab !== "script" && scriptPlacement.placement === "viewport" ? "docked" : scriptPlacement.placement);
    setWorkspaceTab(tab);
  };

  const focusClaimInputs = useCallback((checkId: string) => {
    const refs = checkFocusRefs(checkId);
    const target = refs.find((id) => nodes.some((node) => node.id === id));
    if (!target) return;
    setSelectedNodeId(target);
    setWorkspaceTab("inspect");
    setBuildMode("select");
  }, [checkFocusRefs, nodes]);

  const toggleClaimEnabled = useCallback((checkId: string) => {
    setDisabledCheckIds((prev) => {
      const next = new Set(prev);
      if (next.has(checkId)) next.delete(checkId);
      else next.add(checkId);
      return next;
    });
  }, []);

  const updateClaimTolerance = useCallback((checkId: string, value: number) => {
    if (!Number.isFinite(value) || value < 0) return;
    setCheckDefs((prev) =>
      prev.map((check) => {
        if (check.id !== checkId) return check;
        if (check.type === "perpendicular" || check.type === "parallel") {
          return { ...check, toleranceDeg: value };
        }
        return { ...check, tolerance: value };
      })
    );
  }, []);

  const resetToEmbeddedTask = useCallback(() => {
    setTaskId(OLYMPIAD_ARC_ID);
    setScriptText(DEFAULT_OLYMPIAD_ARC_SCRIPT);
    setSelectedPresetName(BUILTIN_TASK_PRESET_NAME);
    setSceneName("Olympiad construction");
    setSceneType("task");
    setSceneMode("plane2d");
    setSceneMetadata("Construct X as in the embedded olympiad-style arc problem.");
    setDisabledCheckIds(new Set());
    setWorkspaceTab("build");
    setBuildMode("create");
    applyScriptToScene(DEFAULT_OLYMPIAD_ARC_SCRIPT);
  }, [applyScriptToScene]);

  const loadOm78Task = () => openOlympiadProblem(OM78_TASK_ID);

  const cloneSceneToPreset = useCallback(() => {
    const cloneScript = buildScriptFromState(nodes, checkDefs, constraints, taskId);
    setScriptText(cloneScript);
    const suggestedName = `${cleanId(sceneName) || "scene"}_copy`;
    setPresetName(suggestedName);
    saveScriptPreset(suggestedName, cloneScript);
  }, [taskId, checkDefs, constraints, nodes, saveScriptPreset, sceneName]);

  const currentSceneProject = useCallback(() => {
    const extension: ConstructionLabExtension = {
      taskId,
      proofNotes,
      sceneType,
      sceneMode,
      metadata: sceneMetadata,
      script: currentSceneScript,
      scriptDraft: scriptText,
      nodes,
      checks: checkDefs,
      constraints,
    };
    const doc: SceneDocument = {
      id: handoffSceneRef.current?.id ?? (cleanId(sceneName) || "problem_scene"),
      title: sceneName,
      createdAt: handoffSceneRef.current?.createdAt ?? 0,
      updatedAt: handoffSceneRef.current?.updatedAt ?? 0,
      geometry: displayScene,
      metadata: sceneMetadata ? { description: sceneMetadata } : undefined,
      extensions: {
        [CONSTRUCTION_LAB_EXTENSION_KEY]: extension,
      },
    };
    return createSceneProjectDocument(doc);
  }, [taskId, proofNotes, checkDefs, constraints, nodes, sceneMetadata, sceneMode, sceneName, sceneType, currentSceneScript, scriptText, displayScene]);

  const exportDiagram = () => {
    try {
      const svg = constructionDiagramSvg(displayScene, isOm78Task ? OM78_TASK_TITLE : sceneName);
      const href = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      const a = document.createElement("a");
      a.href = href;
      a.download = `${isOm78Task ? OM78_TASK_ID : cleanId(sceneName) || "construction"}.svg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
      setScriptError(null);
    } catch (error) { setScriptError(`Diagram export failed: ${String(error)}`); }
  };

  const exportSceneBundle = useCallback(() => {
    try {
      const blob = new Blob([serializeSceneProject(currentSceneProject())], { type: "application/json" });
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href;
      a.download = `${cleanId(sceneName) || "problem_scene"}.math3d.scene.json`;
      a.click();
      URL.revokeObjectURL(href);
    } catch (err) {
      setScriptError(`Scene export failed: ${String(err)}`);
    }
  }, [currentSceneProject, sceneName]);

  const exportDesktopHandoff = useCallback(() => {
    try {
      const project = currentSceneProject();
      handoffSceneRef.current = project.scene;
      const handoff = createProjectHandoff(project, {
        producer: { platform: "desktop", name: "Math3D Desktop", version: "1.5.0" },
        requiredCapabilities: ["scene.geometry", "constructionLab"],
      });
      const blob = new Blob([serializeProjectHandoff(handoff)], { type: "application/json" });
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href;
      a.download = `${cleanId(sceneName) || "problem_scene"}.math3d.handoff.json`;
      a.click();
      URL.revokeObjectURL(href);
    } catch (err) {
      setScriptError(`Handoff export failed: ${String(err)}`);
    }
  }, [currentSceneProject, sceneName]);

  const exportSceneScript = useCallback(() => {
    try {
      const blob = new Blob([currentSceneScript], { type: "text/plain" });
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href;
      a.download = `${cleanId(sceneName) || "problem_scene"}.scene.txt`;
      a.click();
      URL.revokeObjectURL(href);
    } catch (err) {
      setScriptError(`Scene script export failed: ${String(err)}`);
    }
  }, [currentSceneScript, sceneName]);

  const importSceneBundle = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = String(reader.result ?? "");
        const parsedHandoff = deserializeProjectHandoff(raw);
        const parsedProject = parsedHandoff.ok
          ? { ok: true as const, value: parsedHandoff.value.project }
          : deserializeSceneProject(raw);
        if (!parsedHandoff.ok && raw.includes('"math3d.project-handoff"'))
          throw new Error(parsedHandoff.errors.join("; "));
        let importedScene = parsedProject.ok ? parsedProject.value.scene : null;
        if (parsedHandoff.ok && parsedHandoff.value.producer.platform !== "legacy" && importedScene) {
          const current = currentSceneProject();
          if (current.scene.id === parsedHandoff.value.projectId) {
            const matchesBase = parsedHandoff.value.baseRevision === sceneProjectRevision(current);
            const useCopy = matchesBase
              ? !window.confirm("Matching base revision found. OK: replace this project. Cancel: import a copy.")
              : window.confirm("This handoff diverged from the current project. OK: import a copy. Cancel: stop importing.");
            if (!matchesBase && !useCopy) return;
            if (useCopy) importedScene = { ...importedScene, id: `${importedScene.id}-copy-${Date.now()}`, title: `${importedScene.title} copy` };
          }
        }

        let nextNodes: ConstructionNode[] | null = null;
        let nextChecks: ProblemCheckDef[] | null = null;
        let nextConstraints: ConstructionConstraintDef[] = [];
        let nextScript: string | null = null;
        let nextSceneName: string | null = null;
        let nextSceneType: SceneType = "task";
        let nextSceneMode: SceneMode = "plane2d";
        let nextMetadata = "";
        let nextTaskId: string | undefined;
        let nextProofNotes = "";

        if (parsedProject.ok) {
          const ext = importedScene?.extensions?.[CONSTRUCTION_LAB_EXTENSION_KEY];
          const extObj = ext && typeof ext === "object" ? (ext as Partial<ConstructionLabExtension>) : null;
          if (extObj && Array.isArray(extObj.nodes) && Array.isArray(extObj.checks)) {
            nextTaskId = isOlympiadProblemId(extObj.taskId) ? extObj.taskId : undefined;
            nextProofNotes = typeof extObj.proofNotes === "string" ? extObj.proofNotes : "";
            nextNodes = extObj.nodes as ConstructionNode[];
            nextChecks = extObj.checks as ProblemCheckDef[];
            nextConstraints = Array.isArray(extObj.constraints) ? (extObj.constraints as ConstructionConstraintDef[]) : [];
            nextScript = typeof extObj.scriptDraft === "string" ? extObj.scriptDraft
              : typeof extObj.script === "string" ? extObj.script : null;
            nextSceneName = importedScene?.title || "Imported scene";
            nextSceneType = extObj.sceneType === "demo" || extObj.sceneType === "free" ? extObj.sceneType : "task";
            nextSceneMode = extObj.sceneMode === "space3d" ? "space3d" : "plane2d";
            nextMetadata =
              typeof extObj.metadata === "string"
                ? extObj.metadata
                : typeof importedScene?.metadata?.description === "string"
                  ? importedScene.metadata.description
                  : "";
          }
        }

        if (!nextNodes || !nextChecks) {
          const parsedLegacy = JSON.parse(raw) as Partial<SceneBundle>;
          if (!Array.isArray(parsedLegacy.nodes) || !Array.isArray(parsedLegacy.checks)) {
            throw new Error("Missing nodes/checks arrays.");
          }
          nextNodes = parsedLegacy.nodes as ConstructionNode[];
          nextChecks = parsedLegacy.checks as ProblemCheckDef[];
          nextConstraints = Array.isArray(parsedLegacy.constraints) ? (parsedLegacy.constraints as ConstructionConstraintDef[]) : [];
          nextScript = typeof parsedLegacy.script === "string" ? parsedLegacy.script : null;
          nextSceneName = typeof parsedLegacy.sceneName === "string" && parsedLegacy.sceneName.trim() ? parsedLegacy.sceneName : "Imported scene";
          nextSceneType = parsedLegacy.sceneType === "demo" || parsedLegacy.sceneType === "free" ? parsedLegacy.sceneType : "task";
          nextSceneMode = parsedLegacy.sceneMode === "space3d" ? "space3d" : "plane2d";
          nextMetadata = typeof parsedLegacy.metadata === "string" ? parsedLegacy.metadata : "";
        }

        if (!nextNodes.length) throw new Error("Imported scene has no nodes.");
        setTaskId(nextTaskId ?? olympiadProblemFromScript(nextScript ?? ""));
        setProofNotes(nextProofNotes);
        setNodes(nextNodes);
        setCheckDefs(nextChecks);
        setConstraints(nextConstraints);
        setLockedNodeIds(new Set());
        setHelperNodeIds(new Set());
        setDisabledCheckIds(new Set());
        setSelectedNodeId(nextNodes[0].id);
        setScriptText(
          typeof nextScript === "string" && nextScript.trim().length
            ? nextScript
            : buildScriptFromState(nextNodes, nextChecks, nextConstraints, nextTaskId)
        );
        setSceneName(nextSceneName ?? "Imported scene");
        handoffSceneRef.current = importedScene;
        setSceneType(nextSceneType);
        setSceneMode(nextSceneMode);
        setSceneMetadata(nextMetadata);
        setScriptError(null);
        setWorkspaceTab("scene");
      } catch (err) {
        setScriptError(`Scene import failed: ${String(err)}`);
      }
    };
    reader.onerror = () => setScriptError("Scene import failed while reading file.");
    reader.readAsText(file);
  }, [currentSceneProject]);

  const insertScriptTemplate = useCallback(() => {
    if (!selectedScriptTemplate) return;
    setScriptText((prev) => (prev.trim().length ? `${prev.trimEnd()}\n${selectedScriptTemplate}` : selectedScriptTemplate));
  }, [selectedScriptTemplate]);

  const cloneIntoGeometry3D = useCallback(() => {
    try {
      globalThis.dispatchEvent(
        new CustomEvent("math3d:problem-scene:clone-to-geometry3d", {
          detail: {
            scene: displayScene,
            labels,
            name: sceneName,
          },
        })
      );
      setScriptError(null);
    } catch (err) {
      setScriptError(`Clone to Geometry 3D failed: ${String(err)}`);
    }
  }, [labels, sceneName, displayScene]);

  const createFromSelection = useCallback(() => {
    if (!selectedNodeId) {
      setToolError("Select an object first.");
      return;
    }
    const selected = graphObjectById.get(selectedNodeId);
    if (!selected || selected.type !== "point") {
      setToolError("Create from selection currently supports point objects.");
      return;
    }
    const point = solved.points[selectedNodeId];
    if (!point) {
      setToolError("Selected point is not solved.");
      return;
    }
    const ids = new Set(nodes.map((node) => node.id));
    const id = uniqueId(`${selectedNodeId}_copy`, ids);
    addNode(
      {
        id,
        label: `${selectedNodeId} copy`,
        type: "freePoint",
        point: { x: point.x, y: point.y, z: point.z },
        style: { color: 0xef4444, size: 0.045 },
      },
      "create"
    );
    setToolError(null);
  }, [addNode, graphObjectById, nodes, selectedNodeId, solved.points]);

  const useSelectedAsSelectionSlot = useCallback((slot: "a" | "b") => {
    if (!selectedNodeId) return;
    if (slot === "a") setSelectionAId(selectedNodeId);
    else setSelectionBId(selectedNodeId);
  }, [selectedNodeId]);

  const selectionA = selectionAId ? graphObjectById.get(selectionAId) ?? null : null;
  const selectionB = selectionBId ? graphObjectById.get(selectionBId) ?? null : null;

  const createClaimFromSelection = useCallback(() => {
    setCheckError(null);
    if (!selectionA || !selectionB) {
      setCheckError("Select two objects for claim creation.");
      return;
    }
    const id = `check_${checkDefs.length + 1}`;
    if (selectionA.type === "point" && selectionB.type === "circle") {
      setCheckDefs((prev) => [
        ...prev,
        {
          id,
          label: `${selectionA.id} on ${selectionB.id}`,
          type: "pointOnCircle",
          point: selectionA.id,
          circle: selectionB.id,
          tolerance: 2e-3,
        },
      ]);
      return;
    }
    if (selectionA.type === "circle" && selectionB.type === "point") {
      setCheckDefs((prev) => [
        ...prev,
        {
          id,
          label: `${selectionB.id} on ${selectionA.id}`,
          type: "pointOnCircle",
          point: selectionB.id,
          circle: selectionA.id,
          tolerance: 2e-3,
        },
      ]);
      return;
    }
    if (selectionA.type === "line" && selectionB.type === "line") {
      setCheckDefs((prev) => [
        ...prev,
        {
          id,
          label: `${selectionA.id} parallel ${selectionB.id}`,
          type: "parallel",
          lines: [selectionA.id, selectionB.id],
          toleranceDeg: 0.6,
        },
      ]);
      return;
    }
    setCheckError("No automatic claim rule for this selection pair.");
  }, [checkDefs.length, selectionA, selectionB]);

  const createObjectFromSelectionAssistant = useCallback((kind: "line" | "midpoint" | "perpBisector" | "perpendicular" | "parallel") => {
    setToolError(null);
    if (!selectionA || !selectionB) {
      setToolError("Select two objects first.");
      return;
    }
    const ids = new Set(nodes.map((node) => node.id));
    if (kind === "line" || kind === "midpoint" || kind === "perpBisector") {
      if (!(selectionA.type === "point" && selectionB.type === "point")) {
        setToolError("This suggestion requires two points.");
        return;
      }
      if (kind === "line") {
        const id = uniqueId(`${selectionA.id}${selectionB.id}`, ids);
        addNode({
          id,
          label: id,
          type: "lineThroughPoints",
          a: selectionA.id,
          b: selectionB.id,
          style: { color: 0x6b7280, length: 6 },
        }, "create");
        return;
      }
      if (kind === "midpoint") {
        const id = uniqueId("M", ids);
        addNode({
          id,
          label: id,
          type: "midpoint",
          a: selectionA.id,
          b: selectionB.id,
          style: { color: 0x22c55e, size: 0.045 },
        }, "create");
        return;
      }
      const id = uniqueId(`bis${selectionA.id}${selectionB.id}`, ids);
      addNode({
        id,
        label: id,
        type: "perpendicularBisector",
        a: selectionA.id,
        b: selectionB.id,
        style: { color: 0x0891b2, length: 6 },
      }, "create");
      return;
    }

    const lineObj = selectionA.type === "line" ? selectionA : selectionB.type === "line" ? selectionB : null;
    const pointObj = selectionA.type === "point" ? selectionA : selectionB.type === "point" ? selectionB : null;
    if (!lineObj || !pointObj) {
      setToolError("Needs one line and one point.");
      return;
    }
    if (kind === "perpendicular") {
      const id = uniqueId(`${pointObj.id}_perp_${lineObj.id}`, ids);
      addNode({
        id,
        label: id,
        type: "perpendicularLine",
        line: lineObj.id,
        point: pointObj.id,
        style: { color: 0x0f766e, length: 6 },
      }, "create");
      return;
    }
    const id = uniqueId(`${pointObj.id}_parallel_${lineObj.id}`, ids);
    addNode({
      id,
      label: id,
      type: "parallelLine",
      line: lineObj.id,
      point: pointObj.id,
      style: { color: 0x7c3aed, length: 6 },
    }, "create");
  }, [addNode, nodes, selectionA, selectionB]);

  const getSolvedPoint = useCallback((id: string) => solved.points[id] ?? null, [solved.points]);

  const cloneConstructionNode = useCallback((node: ConstructionNode, id: string, label: string): ConstructionNode => {
    const clone = {
      ...node,
      id,
      label,
      style: node.style ? { ...node.style } : undefined,
    } as ConstructionNode;
    if (clone.type === "freePoint") {
      clone.point = {
        x: clone.point.x + 0.25,
        y: clone.point.y + 0.25,
        z: clone.point.z,
      };
    }
    return clone;
  }, []);

  const addDetachedPoint = useCallback(
    (baseId: string, label: string, point: { x: number; y: number; z: number }, color = 0xf97316) => {
      const ids = new Set(nodes.map((node) => node.id));
      const id = uniqueId(baseId, ids);
      addNode(
        {
          id,
          label,
          type: "freePoint",
          point: { x: point.x, y: point.y, z: point.z },
          style: { color, size: 0.045 },
        },
        "operations"
      );
      return id;
    },
    [addNode, nodes]
  );

  const updateSelectedFreePoint = useCallback(
    (updater: (point: { x: number; y: number; z: number }) => { x: number; y: number; z: number }, fallbackLabel: string) => {
      if (!selectedNode) {
        setOperationStatus("Select a point first.");
        return;
      }
      const point = getSolvedPoint(selectedNode.id);
      if (!point) {
        setOperationStatus("Selected object does not resolve to a point.");
        return;
      }
      const nextPoint = updater({ x: point.x, y: point.y, z: point.z });
      if (selectedNode.type === "freePoint" && !selectedNodeLocked) {
        setNodes((prev) =>
          prev.map((node) => (node.id === selectedNode.id && node.type === "freePoint" ? { ...node, point: nextPoint } : node))
        );
        setOperationStatus(`${fallbackLabel} applied to ${selectedNode.id}.`);
        return;
      }
      const id = addDetachedPoint(`${selectedNode.id}_${cleanId(fallbackLabel).toLowerCase() || "point"}`, `${selectedNode.id} ${fallbackLabel}`, nextPoint);
      setOperationStatus(`${fallbackLabel} created as ${id}.`);
    },
    [addDetachedPoint, getSolvedPoint, selectedNode, selectedNodeLocked]
  );

  const applyConstructionOperation = useCallback(
    async (operation: OperationKind) => {
      setOperationStatus(null);
      if (!selectedNode) {
        setOperationStatus("Select a construction object first.");
        return;
      }
      if (operation !== "copy" && operation !== "rename" && selectedNodeLocked) {
        setOperationStatus("Unlock the selected object before editing it.");
        return;
      }

      if (operation === "rename") {
        const nextName = globalThis.prompt?.("Rename construction object", selectedNode.label ?? selectedNode.id);
        if (nextName == null) return;
        const trimmed = nextName.trim();
        if (!trimmed) {
          setOperationStatus("Name cannot be empty.");
          return;
        }
        setNodes((prev) => prev.map((node) => (node.id === selectedNode.id ? { ...node, label: trimmed } : node)));
        setOperationStatus(`Renamed ${selectedNode.id}.`);
        return;
      }

      if (operation === "duplicate") {
        const ids = new Set(nodes.map((node) => node.id));
        const id = uniqueId(`${selectedNode.id}_copy`, ids);
        addNode(cloneConstructionNode(selectedNode, id, `${selectedNode.label ?? selectedNode.id} copy`), "operations");
        setOperationStatus(`Duplicated ${selectedNode.id} as ${id}.`);
        return;
      }

      if (operation === "copy") {
        const command = buildScriptFromState([selectedNode], [], []);
        try {
          await globalThis.navigator?.clipboard?.writeText(command);
          setOperationStatus(`Copied command for ${selectedNode.id}.`);
        } catch {
          setOperationStatus(command || `Selected ${selectedNode.id}.`);
        }
        return;
      }

      if (operation === "convert") {
        const point = getSolvedPoint(selectedNode.id);
        if (!point) {
          setOperationStatus("Convert currently supports solved point objects.");
          return;
        }
        const id = addDetachedPoint(`${selectedNode.id}_free`, `${selectedNode.id} free point`, point);
        setOperationStatus(`Converted ${selectedNode.id} to detached free point ${id}.`);
        return;
      }

      if (operation === "project") {
        updateSelectedFreePoint((point) => ({ ...point, z: 0 }), "projected");
        return;
      }

      if (operation === "extend" || operation === "trim") {
        if (!isLineNode(selectedNode)) {
          setOperationStatus(`${OPERATION_LABELS[operation]} requires a line object.`);
          return;
        }
        const delta = operation === "extend" ? 1 : -1;
        setNodes((prev) =>
          prev.map((node) =>
            node.id === selectedNode.id
              ? {
                  ...node,
                  style: {
                    ...(node.style ?? {}),
                    length: Math.max(0.5, Number(node.style?.length ?? 6) + delta),
                  },
                }
              : node
          )
        );
        setOperationStatus(`${OPERATION_LABELS[operation]} updated display length for ${selectedNode.id}.`);
        return;
      }

      if (operation === "offset") {
        updateSelectedFreePoint((point) => ({ x: point.x + 0.25, y: point.y + 0.25, z: point.z }), "offset");
        return;
      }

      if (operation === "align") {
        const ref = selectionAId ? getSolvedPoint(selectionAId) : null;
        if (!ref) {
          setOperationStatus("Align needs Selection A set to a solved point.");
          return;
        }
        updateSelectedFreePoint((point) => ({ x: point.x, y: ref.y, z: ref.z }), `aligned to ${selectionAId}`);
        return;
      }

      const axisA = selectionAId ? getSolvedPoint(selectionAId) : null;
      const axisB = selectionBId ? getSolvedPoint(selectionBId) : null;
      const point = getSolvedPoint(selectedNode.id);
      if (!point || !axisA || !axisB) {
        setOperationStatus("Mirror needs a selected point plus Selection A and B as the mirror axis.");
        return;
      }
      const ab = { x: axisB.x - axisA.x, y: axisB.y - axisA.y, z: axisB.z - axisA.z };
      const lenSq = ab.x * ab.x + ab.y * ab.y + ab.z * ab.z;
      if (lenSq <= 1e-10) {
        setOperationStatus("Mirror axis points must be distinct.");
        return;
      }
      updateSelectedFreePoint((p) => {
        const ap = { x: p.x - axisA.x, y: p.y - axisA.y, z: p.z - axisA.z };
        const t = (ap.x * ab.x + ap.y * ab.y + ap.z * ab.z) / lenSq;
        const foot = { x: axisA.x + ab.x * t, y: axisA.y + ab.y * t, z: axisA.z + ab.z * t };
        return { x: 2 * foot.x - p.x, y: 2 * foot.y - p.y, z: 2 * foot.z - p.z };
      }, `mirrored across ${selectionAId}${selectionBId}`);
    },
    [
      addDetachedPoint,
      addNode,
      cloneConstructionNode,
      getSolvedPoint,
      nodes,
      selectedNode,
      selectedNodeLocked,
      selectionAId,
      selectionBId,
      updateSelectedFreePoint,
    ]
  );

  const renderToolInputs = () => {
    if (tool === "point") {
      return (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
          <input type="number" placeholder="x" value={toolValue("x")} onChange={(e) => updateToolField("x", e.target.value)} />
          <input type="number" placeholder="y" value={toolValue("y")} onChange={(e) => updateToolField("y", e.target.value)} />
          <input type="number" placeholder="z" value={toolValue("z")} onChange={(e) => updateToolField("z", e.target.value)} />
        </div>
      );
    }
    if (tool === "line" || tool === "perpBisector" || tool === "midpoint") {
      return (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
          <select value={toolValue("a")} onChange={(e) => updateToolField("a", e.target.value)}>
            <option value="">point a</option>
            {pointIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
          <select value={toolValue("b")} onChange={(e) => updateToolField("b", e.target.value)}>
            <option value="">point b</option>
            {pointIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
        </div>
      );
    }
    if (tool === "circle") {
      return (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
          <select value={toolValue("center")} onChange={(e) => updateToolField("center", e.target.value)}>
            <option value="">center</option>
            {pointIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
          <select value={toolValue("point")} onChange={(e) => updateToolField("point", e.target.value)}>
            <option value="">point</option>
            {pointIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
        </div>
      );
    }
    if (tool === "circle3" || tool === "circumcircle" || tool === "circumcenter") {
      return (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
          <select value={toolValue("a")} onChange={(e) => updateToolField("a", e.target.value)}>
            <option value="">a</option>
            {pointIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
          <select value={toolValue("b")} onChange={(e) => updateToolField("b", e.target.value)}>
            <option value="">b</option>
            {pointIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
          <select value={toolValue("c")} onChange={(e) => updateToolField("c", e.target.value)}>
            <option value="">c</option>
            {pointIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
        </div>
      );
    }
    if (tool === "perpendicular" || tool === "parallel") {
      return (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
          <select value={toolValue("line")} onChange={(e) => updateToolField("line", e.target.value)}>
            <option value="">line</option>
            {lineIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
          <select value={toolValue("point")} onChange={(e) => updateToolField("point", e.target.value)}>
            <option value="">through point</option>
            {pointIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
        </div>
      );
    }
    if (tool === "angleBisector") {
      return (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
          <select value={toolValue("vertex")} onChange={(e) => updateToolField("vertex", e.target.value)}>
            <option value="">vertex</option>
            {pointIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
          <select value={toolValue("a")} onChange={(e) => updateToolField("a", e.target.value)}>
            <option value="">a</option>
            {pointIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
          <select value={toolValue("c")} onChange={(e) => updateToolField("c", e.target.value)}>
            <option value="">c</option>
            {pointIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
        </div>
      );
    }
    if (tool === "intersection") {
      return (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
          <select value={toolValue("lineA")} onChange={(e) => updateToolField("lineA", e.target.value)}>
            <option value="">line A</option>
            {lineIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
          <select value={toolValue("lineB")} onChange={(e) => updateToolField("lineB", e.target.value)}>
            <option value="">line B</option>
            {lineIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
        </div>
      );
    }
    if (tool === "secondIntersection") {
      return (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
          <select value={toolValue("line")} onChange={(e) => updateToolField("line", e.target.value)}>
            <option value="">line</option>
            {lineIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
          <select value={toolValue("circle")} onChange={(e) => updateToolField("circle", e.target.value)}>
            <option value="">circle</option>
            {circleIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
          <select value={toolValue("exclude")} onChange={(e) => updateToolField("exclude", e.target.value)}>
            <option value="">exclude point</option>
            {pointIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
        </div>
      );
    }
    return (
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 6 }}>
        <select value={toolValue("circle")} onChange={(e) => updateToolField("circle", e.target.value)}>
          <option value="">circle</option>
          {circleIds.map((id) => <option key={id} value={id}>{id}</option>)}
        </select>
        <select value={toolValue("b")} onChange={(e) => updateToolField("b", e.target.value)}>
          <option value="">B</option>
          {pointIds.map((id) => <option key={id} value={id}>{id}</option>)}
        </select>
        <select value={toolValue("c")} onChange={(e) => updateToolField("c", e.target.value)}>
          <option value="">C</option>
          {pointIds.map((id) => <option key={id} value={id}>{id}</option>)}
        </select>
        <select value={toolValue("exclude")} onChange={(e) => updateToolField("exclude", e.target.value)}>
          <option value="">exclude</option>
          {pointIds.map((id) => <option key={id} value={id}>{id}</option>)}
        </select>
      </div>
    );
  };

  const renderCheckInputs = () => {
    if (checkKind === "pointOnCircle") {
      return (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
          <select value={checkValue("point")} onChange={(e) => updateCheckField("point", e.target.value)}>
            <option value="">point</option>
            {pointIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
          <select value={checkValue("circle")} onChange={(e) => updateCheckField("circle", e.target.value)}>
            <option value="">circle</option>
            {circleIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
        </div>
      );
    }
    if (checkKind === "perpendicular" || checkKind === "parallel") {
      return (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
          <select value={checkValue("lineA")} onChange={(e) => updateCheckField("lineA", e.target.value)}>
            <option value="">line A</option>
            {lineIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
          <select value={checkValue("lineB")} onChange={(e) => updateCheckField("lineB", e.target.value)}>
            <option value="">line B</option>
            {lineIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
        </div>
      );
    }
    if (checkKind === "collinear") {
      return (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
          {(["a", "b", "c"] as const).map((key) => (
            <select key={key} value={checkValue(key)} onChange={(e) => updateCheckField(key, e.target.value)}>
              <option value="">{key}</option>
              {pointIds.map((id) => <option key={id} value={id}>{id}</option>)}
            </select>
          ))}
        </div>
      );
    }
    return (
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
        {(["a", "b", "c", "d"] as const).map((key) => (
          <select key={key} value={checkValue(key)} onChange={(e) => updateCheckField(key, e.target.value)}>
            <option value="">{key}</option>
            {pointIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
        ))}
      </div>
    );
  };

  const olympiadPath = (currentProblem || workspaceTab === "task" || workspaceTab === "proof") && <GeometryOlympiadPath
    problemId={taskId} tab={workspaceTab} checks={checkResults} errors={[...assumptionErrors, ...solved.errors]}
    onProblem={openOlympiadProblem} onTab={openOlympiadStep}
    canReturn={!!problemSessions.current!._previous} onReturn={returnToPreviousConstruction} />;

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0, gap: 12 }}>
      {!(workspaceTab === "script" && scriptPlacement.placement === "docked") && olympiadPath}
      {problemStorageIssue && <p role="status">Problem recovery is unavailable. Export the scene to keep your construction and proof notes.</p>}
      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
        {!hideWorkspaceTabs &&
          (["task", "build", "inspect", "claims", "script", "proof", "scene"] as ConstructionWorkspaceTab[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setWorkspaceTab(tab)}
              style={{
                padding: "4px 10px",
                borderRadius: 999,
                border: "1px solid " + (workspaceTab === tab ? "#0a66c2" : "#d1d5db"),
                background: workspaceTab === tab ? "#e6f0ff" : "#fff",
                fontWeight: workspaceTab === tab ? 700 : 500,
                fontSize: 11,
              }}
            >
              {tab[0].toUpperCase() + tab.slice(1)}
            </button>
          ))}
        <button
          type="button"
          onClick={undoHistory}
          disabled={!historyAvailability.undo}
          title="Undo (Ctrl/Cmd+Z)"
        >
          Undo
        </button>
        <button
          type="button"
          onClick={redoHistory}
          disabled={!historyAvailability.redo}
          title="Redo (Ctrl/Cmd+Y or Shift+Ctrl/Cmd+Z)"
        >
          Redo
        </button>
      </div>

      {workspaceTab === "task" && (
        <div
          style={{
            border: "1px solid #e5e7eb",
            borderRadius: 10,
            padding: 10,
            display: "grid",
            gap: 8,
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 700 }}>Task statement</div>
          {!currentProblem && <p>Choose an Olympiad problem above. The current construction is kept for return.</p>}
          {isOm78Task && <a href={OM78_SOURCE_URL} target="_blank" rel="noreferrer">{OM78_TASK_TITLE} · 6 November 2026</a>}
          {currentProblem && <><div style={{ fontSize: 12, lineHeight: 1.5 }}>{currentProblem.statement}</div>
            <details><summary>Polish statement</summary><p>{currentProblem.statementPl}</p></details>
            <strong>Assumptions</strong><ul>{currentProblem.assumptions.map(text => <li key={text}>{text}</li>)}</ul></>}
          <div style={{ fontSize: 11, opacity: 0.75 }}>
            {isOm78Task ? "Select a vertex below, then drag in the viewer or edit its coordinates in Inspect. Derived points follow automatically. Purple segments show AQ and QM. Numerical checks are not a proof." :
              "Move a free vertex in Inspect or edit the construction script. Dependent points follow automatically."}
          </div>
          {isOm78Task && <div style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12 }}>
            Move vertex:
            {(["A", "B", "C"] as const).map(id => <button key={id} type="button" aria-pressed={selectedNodeId === id}
              onClick={() => { setSelectedNodeId(id); setBuildMode("select"); }}>{id}</button>)}
          </div>}
          {isOm78Task && <div data-testid="om78-task-status" role="status" style={{ fontSize: 12 }}>
            {assumptionErrors.length || solved.errors.length ? [...assumptionErrors, ...solved.errors].join(" ") :
              `AB < AC. AQ = ${formatConstraintValue(Math.hypot(solved.points.A.x - solved.points.Q.x, solved.points.A.y - solved.points.Q.y), "unit")}; QM = ${formatConstraintValue(Math.hypot(solved.points.Q.x - solved.points.M.x, solved.points.Q.y - solved.points.M.y), "unit")}. Numerical check only.`}
          </div>}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button type="button" onClick={() => setWorkspaceTab("build")}>Open Build</button>
            <button type="button" onClick={() => setWorkspaceTab("claims")}>Open Claims</button>
            <button type="button" onClick={() => setWorkspaceTab("script")}>Open Script</button>
            {currentProblem && <button type="button" onClick={() => openOlympiadProblem(currentProblem.id, true)}>Reload embedded task</button>}
            <button type="button" onClick={exportDiagram}>Export diagram SVG</button>
            <button type="button" onClick={() => setWorkspaceTab("proof")}>Write proof notes</button>
          </div>
        </div>
      )}

      {workspaceTab === "proof" && <section className="geometry-olympiad-proof" data-testid="geometry-olympiad-proof">
        <strong>{currentProblem ? `Proof notes · ${currentProblem.goal}` : "Construction notes"}</strong>
        <p>State the argument, justify each step, and cite any numerical observations separately. These notes are saved with the construction; the app does not verify a proof.</p>
        <label htmlFor="geometry-proof-notes">Your proof notes</label>
        <textarea id="geometry-proof-notes" aria-label="Olympiad proof notes" value={proofNotes} onChange={event => setProofNotes(event.target.value)} />
        <button type="button" onClick={exportSceneBundle}>Export scene with proof notes</button>
      </section>}
      {workspaceTab === "build" && (
        <>
          <GeometryDynamicConstructionsPanel nodes={nodes} solved={solved}
            onAdd={addDynamicConstruction} onMotion={updateMotion} />
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ fontSize: 12, fontWeight: 700, marginRight: 6 }}>Guided build:</div>
            {(["select", "create", "check", "operations"] as BuildMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setBuildMode(mode)}
                style={{
                  padding: "4px 10px",
                  borderRadius: 999,
                  border: "1px solid " + (buildMode === mode ? "#0a66c2" : "#d1d5db"),
                  background: buildMode === mode ? "#e6f0ff" : "#fff",
                  fontWeight: buildMode === mode ? 700 : 500,
                  fontSize: 11,
                }}
              >
                {BUILD_MODE_LABELS[mode]}
              </button>
            ))}
          </div>

      <div
        style={{
          border: "1px solid #e5e7eb",
          borderRadius: 10,
          padding: 8,
          display: "grid",
          gap: 6,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <div style={{ fontSize: 12, fontWeight: 700 }}>Scene contents</div>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <div style={{ fontSize: 10, opacity: 0.72 }}>
              {sceneObjectStats.visible}/{sceneObjectStats.total} visible
            </div>
            <button type="button" onClick={() => setHelpersVisible((v) => !v)} style={{ fontSize: 10, padding: "2px 6px" }}>
              {helpersVisible ? "Hide helpers" : "Show helpers"}
            </button>
          </div>
        </div>
        {sceneObjectStats.total > 0 ? (
          <>
            <div style={{ fontSize: 10, opacity: 0.72 }}>
              Points {sceneObjectStats.point} · Lines {sceneObjectStats.line} · Circles {sceneObjectStats.circle}
              {sceneObjectStats.invalid > 0 ? ` · Invalid ${sceneObjectStats.invalid}` : ""}
            </div>
            <div style={{ display: "grid", gap: 4, maxHeight: 180, overflowY: "auto" }}>
              {solved.objects.map((obj) => (
                <div
                  key={obj.id}
                  onClick={() => {
                    setSelectedNodeId(obj.id);
                    setBuildMode("select");
                  }}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "auto 1fr auto auto",
                    gap: 6,
                    alignItems: "center",
                    border: selectedNodeId === obj.id ? "1px solid #93c5fd" : "1px solid #e5e7eb",
                    borderRadius: 8,
                    padding: "4px 6px",
                    background: selectedNodeId === obj.id ? "#eff6ff" : "#fff",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={!obj.hidden}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => toggleNodeVisible(obj.id)}
                    title="Visible"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedNodeId(obj.id);
                      setBuildMode("select");
                    }}
                    style={{
                      border: "none",
                      background: "transparent",
                      textAlign: "left",
                      padding: 0,
                      cursor: "pointer",
                      display: "flex",
                      gap: 6,
                      alignItems: "baseline",
                    }}
                  >
                    <span style={{ fontSize: 11, fontWeight: 600 }}>{obj.label || obj.id}</span>
                    <span style={{ fontSize: 10, opacity: 0.65 }}>{obj.type}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      focusNodeInScene(obj.id);
                    }}
                    style={{ padding: "2px 6px", fontSize: 10 }}
                  >
                    Focus
                  </button>
                  <span style={{ fontSize: 10, color: obj.valid ? "#2e7d32" : "#b42318", fontWeight: 700 }}>
                    {obj.valid ? "OK" : "ERR"}
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div style={{ fontSize: 11, opacity: 0.7 }}>No scene objects yet.</div>
        )}
        {solved.errors.length > 0 && (
          <div style={{ fontSize: 10, color: "#b42318" }}>{solved.errors[0]}</div>
        )}
      </div>

      {buildMode === "create" && (
        <div style={{ display: "grid", gap: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 700 }}>Construction tools</div>
          {CREATE_GROUPS.map((group) => (
            <div key={group.title} style={{ display: "grid", gap: 6 }}>
              <div style={{ fontSize: 11, fontWeight: 700, opacity: 0.8 }}>{group.title}</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {group.tools.map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setTool(kind)}
                    style={{
                      padding: "4px 8px",
                      borderRadius: 8,
                      border: "1px solid " + (tool === kind ? "#0a66c2" : "#d1d5db"),
                      background: tool === kind ? "#e6f0ff" : "#fff",
                      fontSize: 11,
                    }}
                  >
                    {TOOL_LABELS[kind]}
                  </button>
                ))}
              </div>
            </div>
          ))}

          <div style={{ borderTop: "1px solid #e5e7eb", paddingTop: 8, display: "grid", gap: 6 }}>
            <div style={{ fontSize: 11, fontWeight: 700 }}>
              Action: {TOOL_LABELS[tool]}
            </div>
            <div style={{ fontSize: 10, opacity: 0.75 }}>
              Required inputs: {toolRequiredFields[tool].length ? toolRequiredFields[tool].join(", ") : "none"}
              {missingRequiredToolFields.length
                ? ` · missing: ${missingRequiredToolFields.join(", ")}`
                : " · ready"}
            </div>
            {tool === "point" && (
              <div style={{ fontSize: 11, opacity: 0.72 }}>
                Click in the 3D viewer to place a free point on the construction workplane.
              </div>
            )}
            <input
              type="text"
              placeholder="optional id/alias"
              value={toolValue("id")}
              onChange={(e) => updateToolField("id", e.target.value)}
            />
            {renderToolInputs()}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button type="button" onClick={handleAddFromCreateTool}>
                Add object
              </button>
              <button type="button" onClick={createFromSelection}>
                Create from selection
              </button>
              <button type="button" onClick={useSelectedObjectsForTool}>
                Use selected objects
              </button>
              <button type="button" onClick={swapToolInputs}>
                Swap inputs
              </button>
              <button type="button" onClick={clearBuildSelections}>
                Clear selection
              </button>
              <button type="button" onClick={() => setHighlightRequiredInputs((v) => !v)}>
                {highlightRequiredInputs ? "Hide required hints" : "Highlight required inputs"}
              </button>
            </div>
            <div style={{ borderTop: "1px dashed #e5e7eb", paddingTop: 8, display: "grid", gap: 6 }}>
              <div style={{ fontSize: 11, fontWeight: 700 }}>Selection assistant</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr auto", gap: 6, alignItems: "center" }}>
                <select value={selectionAId} onChange={(e) => setSelectionAId(e.target.value)}>
                  <option value="">Selection A</option>
                  {solved.objects.map((obj) => (
                    <option key={`a-${obj.id}`} value={obj.id}>{obj.id}</option>
                  ))}
                </select>
                <button type="button" onClick={() => useSelectedAsSelectionSlot("a")}>Use selected</button>
                <select value={selectionBId} onChange={(e) => setSelectionBId(e.target.value)}>
                  <option value="">Selection B</option>
                  {solved.objects.map((obj) => (
                    <option key={`b-${obj.id}`} value={obj.id}>{obj.id}</option>
                  ))}
                </select>
                <button type="button" onClick={() => useSelectedAsSelectionSlot("b")}>Use selected</button>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button type="button" onClick={createClaimFromSelection}>Create claim from selection</button>
                <button type="button" onClick={() => createObjectFromSelectionAssistant("midpoint")}>Suggest midpoint</button>
                <button type="button" onClick={() => createObjectFromSelectionAssistant("line")}>Suggest segment/line</button>
                <button type="button" onClick={() => createObjectFromSelectionAssistant("perpBisector")}>
                  Suggest perpendicular bisector
                </button>
                <button type="button" onClick={() => createObjectFromSelectionAssistant("perpendicular")}>
                  Suggest perpendicular through point
                </button>
                <button type="button" onClick={() => createObjectFromSelectionAssistant("parallel")}>
                  Suggest parallel through point
                </button>
              </div>
              <div style={{ fontSize: 10, opacity: 0.7 }}>
                A={selectionA?.id ?? "-"} ({selectionA?.type ?? "-"}) · B={selectionB?.id ?? "-"} ({selectionB?.type ?? "-"})
              </div>
            </div>
            {highlightRequiredInputs && missingRequiredToolFields.length > 0 && (
              <div style={{ fontSize: 11, color: "#b42318" }}>
                Missing required inputs: {missingRequiredToolFields.join(", ")}
              </div>
            )}
            {toolError && <div style={{ fontSize: 11, color: "#b42318" }}>{toolError}</div>}
          </div>
        </div>
      )}

      {buildMode === "check" && (
        <div style={{ display: "grid", gap: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 700 }}>Checks</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {(Object.keys(CHECK_LABELS) as CheckKind[]).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => setCheckKind(kind)}
                style={{
                  padding: "4px 8px",
                  borderRadius: 8,
                  border: "1px solid " + (checkKind === kind ? "#0a66c2" : "#d1d5db"),
                  background: checkKind === kind ? "#e6f0ff" : "#fff",
                  fontSize: 11,
                }}
              >
                {CHECK_LABELS[kind]}
              </button>
            ))}
          </div>
          {renderCheckInputs()}
          <button type="button" onClick={handleAddCheck}>Add check</button>
          {checkError && <div style={{ fontSize: 11, color: "#b42318" }}>{checkError}</div>}

          <div style={{ display: "grid", gap: 6 }}>
            {checkResults.map((check) => (
              <div
                key={check.id}
                style={{
                  display: "grid",
                  gridTemplateColumns: "auto 1fr auto auto",
                  gap: 8,
                  alignItems: "center",
                  fontSize: 11,
                }}
              >
                <span style={{ color: CHECK_BADGE_COLORS[check.status], fontWeight: 700 }}>{check.status}</span>
                <span>{check.label}</span>
                <span style={{ fontFamily: "monospace", opacity: 0.75 }}>
                  {formatConstraintValue(check.residual, check.unit === "deg" ? "deg" : "unit")}
                </span>
                <button type="button" onClick={() => setCheckDefs((prev) => prev.filter((entry) => entry.id !== check.id))}>
                  Delete
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {buildMode === "select" && (
        <div style={{ display: "grid", gap: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 700 }}>Inspector</div>
          {selectedNode ? (
            <div style={{ display: "grid", gap: 6, fontSize: 11 }}>
              <div>Selected object type: <b>{selectedNode.type}</b></div>
              <label>
                Rename
                <input
                  type="text"
                  value={selectedNode.label ?? ""}
                  onChange={(e) =>
                    setNodes((prev) =>
                      prev.map((node) => (node.id === selectedNode.id ? { ...node, label: e.target.value } : node))
                    )
                  }
                  style={{ width: "100%", marginTop: 4 }}
                />
              </label>
              <div>Dependencies: {nodeDependencies(selectedNode).join(", ") || "-"}</div>
              <div>Constraints: {selectedNodeUsedByConstraints.join(", ") || "-"}</div>
              <div style={{ fontFamily: "monospace", opacity: 0.75 }}>
                Parameters:{" "}
                {selectedNodeParameters.length
                  ? selectedNodeParameters.map(([key, value]) => `${key}=${typeof value === "string" ? value : JSON.stringify(value)}`).join(", ")
                  : "-"}
              </div>
              <div style={{ fontFamily: "monospace", opacity: 0.75 }}>
                Solved: {selectedGraphObject?.summary ?? "No solved value"}
              </div>
            </div>
          ) : (
            <div style={{ fontSize: 11, opacity: 0.7 }}>No selected object.</div>
          )}

          <div style={{ borderTop: "1px solid #e5e7eb", paddingTop: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Construction graph</div>
            <div style={{ display: "grid", gap: 6 }}>
              {nodes.map((node, idx) => (
                <div
                  key={node.id}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "auto auto 1fr auto auto auto",
                    gap: 6,
                    alignItems: "center",
                    border: selectedNodeId === node.id ? "1px solid #93c5fd" : "1px solid #e5e7eb",
                    borderRadius: 8,
                    padding: "4px 6px",
                  }}
                >
                  <span style={{ fontSize: 10, opacity: 0.7 }}>{idx + 1}</span>
                  <input
                    type="checkbox"
                    checked={!node.hidden}
                    onChange={() =>
                      setNodes((prev) => prev.map((entry) => (entry.id === node.id ? { ...entry, hidden: !entry.hidden } : entry)))
                    }
                    title="Visible"
                  />
                  <div style={{ display: "grid", gap: 3 }}>
                    <input
                      type="text"
                      value={node.label ?? node.id}
                      onChange={(e) =>
                        setNodes((prev) => prev.map((entry) => (entry.id === node.id ? { ...entry, label: e.target.value } : entry)))
                      }
                      style={{ width: "100%", fontSize: 11 }}
                    />
                    <button
                      type="button"
                      onClick={() => setSelectedNodeId(node.id)}
                      style={{ background: "transparent", border: "none", textAlign: "left", padding: 0, cursor: "pointer", fontSize: 10, opacity: 0.7 }}
                    >
                      {node.id} ({node.type})
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setNodes((prev) => {
                        const i = prev.findIndex((entry) => entry.id === node.id);
                        if (i <= 0) return prev;
                        const next = prev.slice();
                        [next[i - 1], next[i]] = [next[i], next[i - 1]];
                        return next;
                      })
                    }
                  >
                    Up
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setNodes((prev) => {
                        const i = prev.findIndex((entry) => entry.id === node.id);
                        if (i < 0 || i >= prev.length - 1) return prev;
                        const next = prev.slice();
                        [next[i + 1], next[i]] = [next[i], next[i + 1]];
                        return next;
                      })
                    }
                  >
                    Down
                  </button>
                  <button type="button" onClick={() => deleteNode(node.id)}>
                    Delete
                  </button>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setNodes((prev) => prev.map((node) => ({ ...node })))} style={{ marginTop: 8 }}>
              Rebuild
            </button>
          </div>
        </div>
      )}

      {buildMode === "operations" && (
        <div style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
            <div style={{ fontSize: 12, fontWeight: 700 }}>Operations</div>
            <div style={{ fontSize: 10, opacity: 0.72 }}>
              {selectedNode ? `Selected ${selectedNode.id}` : "No selected object"}
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr auto", gap: 6, alignItems: "center" }}>
            <select value={selectionAId} onChange={(e) => setSelectionAId(e.target.value)}>
              <option value="">Selection A</option>
              {solved.objects.map((obj) => (
                <option key={`ops-a-${obj.id}`} value={obj.id}>{obj.id}</option>
              ))}
            </select>
            <button type="button" onClick={() => useSelectedAsSelectionSlot("a")}>Use selected</button>
            <select value={selectionBId} onChange={(e) => setSelectionBId(e.target.value)}>
              <option value="">Selection B</option>
              {solved.objects.map((obj) => (
                <option key={`ops-b-${obj.id}`} value={obj.id}>{obj.id}</option>
              ))}
            </select>
            <button type="button" onClick={() => useSelectedAsSelectionSlot("b")}>Use selected</button>
          </div>
          {OPERATION_GROUPS.map((group) => (
            <div key={group.title} style={{ display: "grid", gap: 6 }}>
              <div style={{ fontSize: 11, fontWeight: 700, opacity: 0.8 }}>{group.title}</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {group.operations.map((operation) => (
                  <button
                    key={operation}
                    type="button"
                    onClick={() => void applyConstructionOperation(operation)}
                    disabled={!selectedNode}
                    title={
                      operation === "align"
                        ? "Align selected point to Selection A on the workplane."
                        : operation === "mirror"
                          ? "Mirror selected point across the line through Selection A and Selection B."
                          : operation === "extend" || operation === "trim"
                            ? "Adjust the display length of a selected line."
                            : undefined
                    }
                    style={{
                      padding: "4px 8px",
                      borderRadius: 8,
                      border: "1px solid #d1d5db",
                      background: "#fff",
                      fontSize: 11,
                    }}
                  >
                    {OPERATION_LABELS[operation]}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div style={{ borderTop: "1px dashed #e5e7eb", paddingTop: 8, display: "grid", gap: 4, fontSize: 11 }}>
            <div><strong>Current:</strong> {selectedNode ? `${selectedNode.label ?? selectedNode.id} (${selectedNode.type})` : "-"}</div>
            <div><strong>A:</strong> {selectionA?.id ?? "-"} ({selectionA?.type ?? "-"})</div>
            <div><strong>B:</strong> {selectionB?.id ?? "-"} ({selectionB?.type ?? "-"})</div>
            {operationStatus && (
              <div style={{ color: operationStatus.includes("requires") || operationStatus.includes("needs") || operationStatus.includes("Select") || operationStatus.includes("Unlock") ? "#b42318" : "#166534" }}>
                {operationStatus}
              </div>
            )}
          </div>
        </div>
      )}
        </>
      )}

      {workspaceTab === "inspect" && (
        <div style={{ display: "grid", gap: 8 }}>
          <div style={{ fontSize: 12, fontWeight: 700 }}>Inspector</div>
          {selectedNode ? (
            <div style={{ display: "grid", gap: 8, fontSize: 11 }}>
              <div>Type: <b>{selectedNode.type}</b></div>
              <div>Alias: <code>{selectedNode.id}</code></div>
              <div>Role: <b>{selectedNode.type === "freePoint" ? "free" : "derived"}</b></div>
              <label>
                Name / label
                <input
                  type="text"
                  value={selectedNode.label ?? ""}
                  disabled={selectedNodeLocked}
                  onChange={(e) =>
                    setNodes((prev) =>
                      prev.map((node) => (node.id === selectedNode.id ? { ...node, label: e.target.value } : node))
                    )
                  }
                  style={{ width: "100%", marginTop: 4 }}
                />
              </label>
              <div style={{ fontFamily: "monospace", opacity: 0.8 }}>
                Coordinates / equation: {selectedGraphObject?.summary ?? "No solved value"}
              </div>
              {selectedNode.type === "freePoint" && <div style={{ display: "flex", gap: 8 }}>
                {(["x", "y", "z"] as const).map(axis => <label key={axis} style={{ minWidth: 0, flex: 1 }}>
                  {axis.toUpperCase()}
                  <input type="number" step="any" aria-label={`${selectedNode.id} ${axis} coordinate`}
                    value={selectedNode.point[axis]} disabled={selectedNodeLocked || (axis === "z" && sceneMode === "plane2d")}
                    style={{ width: "100%", boxSizing: "border-box" }} onChange={event => {
                      const value = event.currentTarget.valueAsNumber;
                      if (Number.isFinite(value)) setNodes(previous => previous.map(node => node.id === selectedNode.id && node.type === "freePoint"
                        ? { ...node, point: { ...node.point, [axis]: value } } : node));
                    }} />
                </label>)}
              </div>}
              <div style={{ fontFamily: "monospace", opacity: 0.8 }}>
                Parameters:{" "}
                {selectedNodeParameters.length
                  ? selectedNodeParameters
                      .map(([key, value]) => `${key}=${typeof value === "string" ? value : JSON.stringify(value)}`)
                      .join(", ")
                  : "-"}
              </div>
              <div>Dependencies: {nodeDependencies(selectedNode).join(", ") || "-"}</div>
              <div>Used by: {selectedNodeUsedBy.join(", ") || "-"}</div>
              <div>Used in claims: {selectedNodeUsedByClaims.join(" | ") || "-"}</div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <input
                    type="checkbox"
                    checked={!selectedNode.hidden}
                    disabled={selectedNodeLocked}
                    onChange={() => toggleNodeVisible(selectedNode.id)}
                  />
                  visible
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <input
                    type="checkbox"
                    checked={selectedNodeLocked}
                    onChange={() =>
                      setLockedNodeIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(selectedNode.id)) next.delete(selectedNode.id);
                        else next.add(selectedNode.id);
                        return next;
                      })
                    }
                  />
                  locked
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <input
                    type="checkbox"
                    checked={selectedNodeHelper}
                    onChange={() =>
                      setHelperNodeIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(selectedNode.id)) next.delete(selectedNode.id);
                        else next.add(selectedNode.id);
                        return next;
                      })
                    }
                  />
                  helper
                </label>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button type="button" onClick={() => focusNodeInScene(selectedNode.id)}>
                  Focus in scene
                </button>
                <button
                  type="button"
                  disabled={selectedNodeLocked}
                  onClick={() => deleteNode(selectedNode.id)}
                >
                  Delete
                </button>
                <button type="button" onClick={() => setWorkspaceTab("build")}>Go To Build</button>
              </div>
            </div>
          ) : (
            <div style={{ fontSize: 11, opacity: 0.7 }}>No selected object.</div>
          )}
        </div>
      )}

      {workspaceTab === "claims" && (
        <div style={{ display: "grid", gap: 8 }}>
          <section data-testid="geometry-workbook-evidence-claims" style={{ border: "1px solid #bfdbfe", padding: 8, borderRadius: 8 }}>
            <strong>Workbook evidence claims</strong>
            <p style={{ fontSize: 11 }}>Saved result and snapshot citations with scoped scalar checks.</p>
            {workbookClaims.map(claim => <div key={`${claim.workbookId}:${claim.blockId}`} style={{ fontSize: 11, margin: "6px 0" }}>
              <strong>{claim.title} · {claim.status}</strong><p>{claim.text || "No claim text."}</p><p>{claim.reason}</p>
              <button type="button" onClick={() => onOpenWorkbookClaim?.(claim.workbookId, claim.stageId, claim.blockId)}>Open Workbook claim</button>
            </div>)}
            {!workbookClaims.length && <p style={{ fontSize: 11 }}>No evidence claims in the active Workbook. Add one to a Workbook Check block.</p>}
          </section>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 700 }}>Construction claims</div>
            <select
              value={claimsSortMode}
              onChange={(e) => setClaimsSortMode(e.target.value as ClaimsSortMode)}
              style={{ fontSize: 11 }}
            >
              <option value="status">Sort by status</option>
              <option value="name">Sort by name</option>
              <option value="residual">Sort by residual</option>
            </select>
          </div>
          <div style={{ border: "1px solid #e5e7eb", borderRadius: 8, padding: "6px 8px", display: "grid", gap: 6 }}>
            <div style={{ fontSize: 11, fontWeight: 700 }}>Add new claim</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {(Object.keys(CHECK_LABELS) as CheckKind[]).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setCheckKind(kind)}
                  style={{
                    padding: "4px 8px",
                    borderRadius: 8,
                    border: "1px solid " + (checkKind === kind ? "#0a66c2" : "#d1d5db"),
                    background: checkKind === kind ? "#e6f0ff" : "#fff",
                    fontSize: 11,
                  }}
                >
                  {CHECK_LABELS[kind]}
                </button>
              ))}
            </div>
            {renderCheckInputs()}
            <div style={{ display: "flex", gap: 6 }}>
              <button type="button" onClick={handleAddCheck}>Add claim</button>
              <button type="button" onClick={createClaimFromSelection}>Create claim from selection</button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr auto", gap: 6, alignItems: "center" }}>
              <select value={selectionAId} onChange={(e) => setSelectionAId(e.target.value)}>
                <option value="">Selection A</option>
                {solved.objects.map((obj) => (
                  <option key={`claims-a-${obj.id}`} value={obj.id}>{obj.id}</option>
                ))}
              </select>
              <button type="button" onClick={() => useSelectedAsSelectionSlot("a")}>Use selected</button>
              <select value={selectionBId} onChange={(e) => setSelectionBId(e.target.value)}>
                <option value="">Selection B</option>
                {solved.objects.map((obj) => (
                  <option key={`claims-b-${obj.id}`} value={obj.id}>{obj.id}</option>
                ))}
              </select>
              <button type="button" onClick={() => useSelectedAsSelectionSlot("b")}>Use selected</button>
            </div>
            {checkError && <div style={{ fontSize: 11, color: "#b42318" }}>{checkError}</div>}
          </div>
          <div style={{ border: "1px solid #e5e7eb", borderRadius: 8, padding: "6px 8px", display: "grid", gap: 6 }}>
            <div style={{ fontSize: 11, fontWeight: 700 }}>Active constraints</div>
            {constraints.map((constraint) => (
              <div
                key={constraint.id}
                style={{ display: "grid", gridTemplateColumns: "auto 1fr auto", gap: 8, alignItems: "center", fontSize: 11 }}
              >
                <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <input
                    type="checkbox"
                    checked={constraint.enabled !== false}
                    onChange={() =>
                      setConstraints((prev) =>
                        prev.map((entry) =>
                          entry.id === constraint.id
                            ? { ...entry, enabled: entry.enabled === false ? undefined : false }
                            : entry
                        )
                      )
                    }
                  />
                  enabled
                </label>
                <span>
                  {constraint.label ?? `${constraint.targetId} ${CONSTRAINT_TYPE_LABELS[constraint.type]} ${constraint.sourceId}`}
                </span>
                <button type="button" onClick={() => setConstraints((prev) => prev.filter((entry) => entry.id !== constraint.id))}>
                  Delete
                </button>
              </div>
            ))}
            {!constraints.length && <div style={{ fontSize: 11, opacity: 0.7 }}>No active constraints.</div>}
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {claimRows.map((claim) => (
              <div
                key={claim.def.id}
                onClick={() => focusClaimInputs(claim.def.id)}
                style={{
                  border: "1px solid #e5e7eb",
                  borderRadius: 8,
                  padding: "6px 8px",
                  display: "grid",
                  gap: 6,
                  cursor: "pointer",
                }}
              >
                <div style={{ display: "grid", gridTemplateColumns: "auto 1fr auto", gap: 8, alignItems: "center", fontSize: 11 }}>
                  <span style={{ color: CHECK_BADGE_COLORS[claim.status], fontWeight: 700 }}>
                    {claim.disabled ? "DISABLED" : claim.status.toUpperCase()}
                  </span>
                  <span>{claim.def.label}</span>
                  <span style={{ fontFamily: "monospace", opacity: 0.75 }}>
                    {formatConstraintValue(claim.residual, claim.unit === "deg" ? "deg" : "unit")}
                    {" / "}
                    {formatConstraintValue(claim.tolerance, claim.unit === "deg" ? "deg" : "unit")}
                  </span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: 8, alignItems: "center", fontSize: 11 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <input
                      type="checkbox"
                      checked={!claim.disabled}
                      onChange={() => toggleClaimEnabled(claim.def.id)}
                    />
                    enabled
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    tolerance
                    <input
                      type="number"
                      min={0}
                      step={claim.unit === "deg" ? 0.1 : 0.0005}
                      value={claim.tolerance}
                      onChange={(e) => updateClaimTolerance(claim.def.id, Number(e.target.value))}
                      style={{ width: 90 }}
                    />
                    <span style={{ opacity: 0.7 }}>{claim.unit}</span>
                  </label>
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button type="button" onClick={() => focusClaimInputs(claim.def.id)} disabled={!checkFocusRefs(claim.def.id).length}>
                    Focus in scene
                  </button>
                  <button type="button" onClick={() => setClaimExplainId((prev) => (prev === claim.def.id ? null : claim.def.id))}>
                    Explain inputs
                  </button>
                  <button type="button" onClick={() => setCheckDefs((prev) => prev.filter((entry) => entry.id !== claim.def.id))}>
                    Delete
                  </button>
                </div>
                {claimExplainId === claim.def.id && (
                  <div style={{ fontFamily: "monospace", fontSize: 10, opacity: 0.85 }}>
                    {explainCheckInputs(claim.def.id)}
                  </div>
                )}
              </div>
            ))}
            {!claimRows.length && <div style={{ fontSize: 11, opacity: 0.7 }}>No claims yet.</div>}
          </div>
        </div>
      )}

      {workspaceTab === "script" && (
        <div style={{ borderTop: "1px solid #e5e7eb", paddingTop: 10, display: "grid", gap: 8 }}>
          <div style={{ display: "flex", gap: 6, alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ fontSize: 12, fontWeight: 700 }}>Scene script editor</div>
            <button type="button" onClick={() => setPaletteOpen(true)}>
              Command palette (Ctrl/Cmd+K)
            </button>
          </div>
          <GeometryScriptWorkspace language="Construction commands" draft={scriptText} sceneSource={currentSceneScript}
            onClearFeedback={() => setScriptError(null)}
            workflow={<>
              {scriptPlacement.placement === "docked" ? olympiadPath && <details className="geometry-script-task"><summary>{currentProblem?.title ?? "Olympiad problem"}</summary>{olympiadPath}</details>
                : currentProblem && <nav className="geometry-script-toolbar" aria-label="Olympiad editor path"><span>{currentProblem.goal}</span>
                  <button type="button" onClick={() => openOlympiadStep("task")}>Problem</button>
                  <button type="button" onClick={() => openOlympiadStep("claims")}>Checks</button>
                  <button type="button" onClick={() => openOlympiadStep("proof")}>Proof notes</button></nav>}
              <div className="geometry-script-toolbar" aria-label="Scene history">
                <button type="button" onClick={undoHistory} disabled={!historyAvailability.undo}>Undo</button>
                <button type="button" onClick={redoHistory} disabled={!historyAvailability.redo}>Redo</button>
              </div>
            </>}
            checks={{ errors: [...assumptionErrors, ...solved.errors], results: checkResults }}
            sessionId={`${scriptSessionId}:${editorSessionId}`}
            validate={constructionScriptDiagnostics}
            onDraftChange={setScriptText} onRun={applyScriptToScene} editorRef={scriptEditorRef}
            editorLabel="Editable scene script draft" sourceLabel="Current scene script" error={scriptError}
            draftActions={<><button type="button" onClick={runSelectedScript}>Run selected</button>
              <button type="button" onClick={runScriptFromCursor}>Run from cursor</button></>}
          />
          <details>
          <summary>Advanced draft tools and diagnostics</summary>
          <div style={{ fontSize: 11, color: scriptParsePreview.error ? "#b42318" : "#166534" }}>
            {scriptParsePreview.error
              ? `Parse error: ${scriptParsePreview.error}`
              : `Parse OK: ${scriptParsePreview.nodes.length} objects, ${scriptParsePreview.checks.length} claims`}
          </div>
          <div
            style={{
              border: "1px solid #e5e7eb",
              borderRadius: 8,
              padding: "6px 8px",
              fontSize: 11,
              fontFamily: "monospace",
              display: "grid",
              gap: 2,
            }}
          >
            <div>parsed steps: {scriptDiagnostics.parsedSteps}</div>
            <div>objects created: {scriptDiagnostics.objectCount}</div>
            <div>constraints created: {scriptDiagnostics.constraintCount}</div>
            <div>claims created: {scriptDiagnostics.claimCount}</div>
            <div>warnings: {scriptDiagnostics.warnings.length}</div>
            <div>errors: {scriptDiagnostics.errors.length}</div>
          </div>
          <details style={{ fontSize: 11, opacity: 0.78 }}>
            <summary>Command examples</summary>
            <div style={{ display: "grid", gap: 2, marginTop: 4 }}>
              <code>point A -0.2 1.35 0</code>
              <code>line A B as AB</code>
              <code>circumcircle A B C as Omega</code>
              <code>check point-on-circle X Omega</code>
            </div>
          </details>
          {scriptDiagnostics.diagnostics.length > 0 && (
            <div style={{ display: "grid", gap: 4 }}>
              {scriptDiagnostics.diagnostics.map((diag, idx) => (
                <button
                  key={`${diag.line}:${idx}`}
                  type="button"
                  onClick={() => focusScriptLine(diag.line)}
                  style={{
                    textAlign: "left",
                    border: "1px solid " + (diag.kind === "error" ? "#fca5a5" : "#fde68a"),
                    background: diag.kind === "error" ? "#fef2f2" : "#fffbeb",
                    borderRadius: 6,
                    padding: "4px 6px",
                    fontSize: 11,
                    fontFamily: "monospace",
                    cursor: "pointer",
                  }}
                >
                  line {diag.line}: {diag.message}
                </button>
              ))}
            </div>
          )}
          <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 6, alignItems: "center" }}>
            <select value={selectedScriptTemplate} onChange={(e) => setSelectedScriptTemplate(e.target.value)}>
              {SCRIPT_TEMPLATES.map((entry) => (
                <option key={entry.label} value={entry.command}>
                  {entry.label}: {entry.command}
                </option>
              ))}
            </select>
            <button type="button" onClick={insertScriptTemplate}>Insert command template</button>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button type="button" onClick={regenerateScriptFromScene}>Generate from scene</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 6, alignItems: "center" }}>
            <select value={scriptSyncMode} onChange={(e) => setScriptSyncMode(e.target.value as ScriptSyncMode)}>
              <option value="overwrite">Sync mode: overwrite script from scene</option>
              <option value="appendNew">Sync mode: append new steps only</option>
              <option value="keepComments">Sync mode: keep manual comments</option>
            </select>
            <button type="button" onClick={regenerateScriptFromScene}>Apply sync mode</button>
          </div>
          <div style={{ fontSize: 10, opacity: 0.72 }}>
            Failed run keeps previous valid scene; fix diagnostics then rerun.
          </div>
          <div style={{ fontSize: 11, opacity: 0.8 }}>
            Preview:{" "}
            {palettePreview.ok ? (
              <span style={{ color: "#166534" }}>{palettePreview.summary}</span>
            ) : (
              <span style={{ color: "#b42318" }}>{palettePreview.error}</span>
            )}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 6, alignItems: "center" }}>
            <input
              type="text"
              list="construction-command-suggestions"
              value={paletteInput}
              onChange={(e) => setPaletteInput(e.target.value)}
              placeholder="Quick command autocomplete"
              style={{ fontFamily: "monospace", fontSize: 11 }}
            />
            <button type="button" onClick={executePalette}>Execute command</button>
            <datalist id="construction-command-suggestions">
              {SCRIPT_TEMPLATES.map((entry) => (
                <option key={entry.label} value={entry.command} />
              ))}
            </datalist>
          </div>
          </details>
        </div>
      )}

      {workspaceTab === "scene" && (
        <div style={{ display: "grid", gap: 8, border: "1px solid #e5e7eb", borderRadius: 10, padding: 8 }}>
          <div style={{ fontSize: 12, fontWeight: 700 }}>Scene card</div>
          <label style={{ fontSize: 11 }}>
            Scene name
            <input
              type="text"
              value={sceneName}
              onChange={(e) => setSceneName(e.target.value)}
              style={{ width: "100%", marginTop: 4 }}
            />
          </label>
          <label style={{ fontSize: 11 }}>
            Scene type
            <select
              value={sceneType}
              onChange={(e) => setSceneType(e.target.value as SceneType)}
              style={{ width: "100%", marginTop: 4 }}
            >
              <option value="task">Task</option>
              <option value="free">Free scene</option>
              <option value="demo">Demo</option>
            </select>
          </label>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", fontSize: 11 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <input type="radio" checked={sceneMode === "plane2d"} onChange={() => setSceneMode("plane2d")} />
              plane2d
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <input type="radio" checked={sceneMode === "space3d"} onChange={() => setSceneMode("space3d")} />
              space3d
            </label>
          </div>
          <label style={{ fontSize: 11 }}>
            Embedded task metadata
            <textarea
              value={sceneMetadata}
              onChange={(e) => setSceneMetadata(e.target.value)}
              rows={3}
              style={{ width: "100%", marginTop: 4 }}
            />
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr auto auto auto", gap: 6, alignItems: "center" }}>
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="preset name"
            />
            <button type="button" onClick={saveCurrentScriptPreset}>Save as preset</button>
            <select value={selectedPresetName} onChange={(e) => setSelectedPresetName(e.target.value)}>
              <option value="">Preset...</option>
              {presetOptions.map((preset) => (
                <option key={preset.name} value={preset.name}>
                  {preset.name === BUILTIN_TASK_PRESET_NAME ? BUILTIN_TASK_PRESET_LABEL : preset.name === OM78_PRESET_NAME ? "Task: OM78 problem 2" : preset.name}
                </option>
              ))}
            </select>
            <button type="button" onClick={loadSelectedPreset} disabled={!selectedPresetName}>Load</button>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button type="button" onClick={deleteSelectedPreset} disabled={!selectedPresetName || selectedPresetIsBuiltin}>
              Delete preset
            </button>
            <button type="button" onClick={isOm78Task ? loadOm78Task : resetToEmbeddedTask}>Restore embedded task</button>
            <button type="button" onClick={cloneSceneToPreset}>Duplicate</button>
            <button type="button" onClick={() => importSceneInputRef.current?.click()}>Import</button>
            <button type="button" onClick={exportSceneBundle}>Export scene JSON</button>
            <button type="button" onClick={exportDesktopHandoff}>Export mobile handoff</button>
            <button type="button" onClick={exportSceneScript}>Export scene script</button>
            <button type="button" onClick={exportDiagram}>Export diagram SVG</button>
            <button type="button" onClick={cloneIntoGeometry3D}>Clone into Geometry 3D</button>
          </div>
          <input
            ref={importSceneInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: "none" }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) importSceneBundle(file);
              e.currentTarget.value = "";
            }}
          />
        </div>
      )}

      {paletteOpen && (
        <div
          onClick={() => setPaletteOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15,23,42,0.35)",
            zIndex: 70,
            display: "grid",
            placeItems: "start center",
            paddingTop: 80,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "min(700px, calc(100vw - 32px))",
              background: "#fff",
              border: "1px solid #d1d5db",
              borderRadius: 12,
              boxShadow: "0 10px 30px rgba(15,23,42,0.2)",
              padding: 12,
              display: "grid",
              gap: 8,
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 700 }}>Command palette</div>
            <input
              autoFocus
              type="text"
              value={paletteInput}
              onChange={(e) => setPaletteInput(e.target.value)}
              placeholder="Type geometry command..."
              style={{ fontFamily: "monospace", fontSize: 12 }}
            />
            <div style={{ fontSize: 11, opacity: 0.8 }}>
              Preview:{" "}
              {palettePreview.ok ? (
                <span style={{ color: "#166534" }}>{palettePreview.summary}</span>
              ) : (
                <span style={{ color: "#b42318" }}>{palettePreview.error}</span>
              )}
            </div>
            {paletteError && <div style={{ fontSize: 11, color: "#b42318" }}>{paletteError}</div>}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
              <button type="button" onClick={() => setPaletteOpen(false)}>Close</button>
              <button type="button" onClick={executePalette}>Execute</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
