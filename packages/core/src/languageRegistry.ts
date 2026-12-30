import { scienceCommand, scienceCommands } from "./languageScience";
import { studyCommands, surfaceStudy } from "./languageSurfaceStudy";
import { panelHeads } from "./languagePanel";
import {runCurveStudyCommand} from "./nativeCurveStudy";
import {runGraphRegion} from "./nativeGraphRegions";
import { runSpaceCurve } from "./nativeSpaceCurve";
import { runSymbolicCommand } from "./nativeSymbolicCommands";
import { languageFixtures } from "./languageFixtures";
import { validateReservedHeads, type LanguageEffect, type LanguageProfile } from "./languageDocument";
import { getNativeMathematicalOperation } from "./nativeMathematicalOperationRegistry";
import { SCIENTIFIC_CAPABILITY_REGISTRY } from "./scientificCapabilityRegistry";
import { runGraphCommand } from "./nativeGraphCommands";
import { runSolidCommand } from "./nativeSolidCommands";
import { runSurfaceCommand } from "./nativeSurfaceCommands";
import { runNumericCommand } from "./nativeNumericCommands";
import { rhStudyCommand, rhStudyCommands } from "./languageRHStudy";

export const isSolidComposite = (source: string) =>
  /\b(Graphics3D|Sphere|Cuboid|Cylinder|Cone|Tube)\s*\[/.test(source);
export const commandHandlers = Object.freeze({
  science: scienceCommand,
  surfaceStudy,
  rhStudy: rhStudyCommand,
  symbolic: runSymbolicCommand,
  numeric: runNumericCommand,
  graph: runGraphCommand,
  region: runGraphRegion,
  curve: runSpaceCurve,
  study: runCurveStudyCommand,
  solid: runSolidCommand,
  surface: runSurfaceCommand,
  composite: (source: string) =>
    isSolidComposite(source) ? runSolidCommand(source) : runGraphCommand(source),
});
type Handler = keyof typeof commandHandlers;
export type LanguageCommandDescriptor = Readonly<{
  id: string;
  head: string;
  aliases: readonly string[];
  syntax: string;
  profile: LanguageProfile;
  handler: Handler | null;
  program?: "session" | "geometry" | "controls";
  version: 1;
  operation: string | null;
  arity: readonly [number, number];
  held: readonly number[];
  binders: readonly number[];
  effect: LanguageEffect;
  domain: string;
  exactness: string;
  options: Readonly<Record<string, number | string>>;
  limits: { characters: number; tokens: number };
  fixtures: readonly string[];
  example: string;
  help: string;
}>;

type Spec = [Handler, number, number?, string?];
const bindings = new Map<string, Spec>();
function bind(names: string, ...spec: Spec) {
  for (const name of names.split(" ")) {
    if (bindings.has(name)) throw Error("Duplicate head " + name);
    bindings.set(name, spec);
  }
}
for (const [head, [, , arity]] of scienceCommands) bind(head, "science", arity);
for (const [head, [, , arity]] of studyCommands) bind(head, "surfaceStudy", arity);
for (const [head, [, , arity]] of rhStudyCommands) bind(head, "rhStudy", arity);
bind("Abs Exp Log Length Range", "numeric", 1);
bind("Plus Times Power", "numeric", 2);
bind("Rational", "symbolic", 2);
bind("D", "symbolic", 2, 2, "math.symbolic.differentiate");
bind("Simplify", "symbolic", 1, 2, "math.symbolic.simplify");
bind("Factor", "symbolic", 1);
bind("Expand", "symbolic", 1);
bind("Integrate", "symbolic", 2);
bind(
  "N Det Inverse DiagonalMatrix Diagonal HadamardMatrix Conjugate Norm Normalize IdentityMatrix PauliMatrix Tr Transpose ConjugateTranspose Total Sqrt Sin Cos M3DCorrelationTensor M3DCHSHMaximum M3DConcurrence M3DTeleportationAverage",
  "numeric",
  1,
);
bind("LinearSolve UnitVector MatrixPower M3DQubitFidelity M3DTeleport KroneckerProduct", "numeric", 2);
bind("Dot", "numeric", 2, 128);
bind("Eigenvalues", "numeric", 1, 2);
bind("M3DCNOT", "numeric", 0);
bind("M3DCorrelation", "numeric", 3);
bind("M3DCHSH", "numeric", 5);
bind("ArcLength FrenetSerretSystem M3DTraversalLength","study",2);
bind("PolarPlot","region",2);
bind("ContourPlot","region",3);
bind("Plot ParametricPlot", "graph", 2);
bind("Graphics ListPlot ListLinePlot", "graph", 1);
bind("Show", "composite", 1, 128);
bind("Manipulate", "composite", 2);
bind("Graphics3D Point Line Polygon", "solid", 1);
bind("Sphere Cuboid Cylinder Cone", "solid", 0, 2);
bind("Translate", "solid", 2);
bind("Rotate", "solid", 3, 4);
bind("Scale", "solid", 2, 3);
bind("Tube", "solid", 1, 2);
bind("Plot3D", "surface", 3);
bind("ParametricPlot3D", "surface", 2, 3);
bind("M3DSurfacePoint M3DCurvature M3DMeanCurvature", "surface", 2);

// Examples use only inputs accepted in a standalone command cell. Catalog
// proposals may describe a wider domain, such as a two-dimensional Point.
const density = "DiagonalMatrix[{1,0,0,0}]";
const message = "DiagonalMatrix[{1,0}]";
const chart = "Plot3D[x*y,{x,0,1},{y,0,1}]";
const examples: Record<string, string> = {
  ArcLength:"ArcLength[{Cos[t],Sin[t]},{t,0,2 Pi}]",
  FrenetSerretSystem:"FrenetSerretSystem[{Cos[t],Sin[t],t},t]",
  M3DTraversalLength:"M3DTraversalLength[{Cos[t],Sin[t]},{t,0,4 Pi}]",
  PolarPlot:"PolarPlot[1+Cos[q],{q,0,2 Pi}]",
  ContourPlot:"ContourPlot[x^2+y^2==1,{x,-2,2},{y,-2,2}]",
  Plus: "Plus[2,3]",
  Times: "Times[2,3]",
  Power: "Power[2,3]",
  Length: "Length[{1,2,3}]",
  DiagonalMatrix: "DiagonalMatrix[{2,3}]",
  Diagonal: "Diagonal[IdentityMatrix[3]]",
  HadamardMatrix: "HadamardMatrix[2]",
  Conjugate: "Conjugate[PauliMatrix[2]]",
  Norm: "Norm[{3,4}]",
  Normalize: "Normalize[{3,4}]",
  PauliMatrix: "PauliMatrix[2]",
  Tr: "Tr[IdentityMatrix[3]]",
  ConjugateTranspose: "ConjugateTranspose[PauliMatrix[2]]",
  M3DCorrelationTensor: "M3DCorrelationTensor[" + density + "]",
  M3DCHSHMaximum: "M3DCHSHMaximum[" + density + "]",
  M3DConcurrence: "M3DConcurrence[" + density + "]",
  M3DTeleportationAverage: "M3DTeleportationAverage[" + density + "]",
  UnitVector: "UnitVector[3,2]",
  MatrixPower: "MatrixPower[HadamardMatrix[2],2]",
  M3DQubitFidelity: "M3DQubitFidelity[" + message + "," + message + "]",
  M3DTeleport: "M3DTeleport[" + message + "," + density + "]",
  KroneckerProduct: "KroneckerProduct[IdentityMatrix[2],PauliMatrix[1]]",
  Eigenvalues: "Eigenvalues[PauliMatrix[3]]",
  M3DCNOT: "M3DCNOT[]",
  M3DCorrelation: "M3DCorrelation[" + density + ",{1,0,0},{1,0,0}]",
  M3DCHSH: "M3DCHSH[" + density + ",{1,0,0},{0,0,1},{1,0,0},{0,0,1}]",
  ListLinePlot: "ListLinePlot[{{0,1},{1,2},{2,1}}]",
  Point: "Point[{1,2,3}]",
  Line: "Line[{{0,0,0},{1,1,1}}]",
  Polygon: "Polygon[{{0,0,0},{1,0,0},{0,1,0}}]",
  Cylinder: "Cylinder[]",
  Cone: "Cone[]",
  Translate: "Translate[Sphere[],{1,2,3}]",
  Rotate: "Rotate[Cuboid[],Pi/4,{0,0,1}]",
  Scale: "Scale[Cuboid[],2]",
  Tube: "Tube[{{0,0,0},{1,2,3}},1/4]",
  M3DSurfacePoint: "M3DSurfacePoint[" + chart + ",{1/2,1/2}]",
  M3DCurvature: "M3DCurvature[" + chart + ",{1/2,1/2}]",
  M3DMeanCurvature: "M3DMeanCurvature[" + chart + ",{1/2,1/2}]",
};

// Program operations need a session or an owner. They cannot be invoked by
// the stateless, single-command numeric dispatcher.
const programs = new Map<string, [string, string, number, number]>([
  ...languageFixtures
    .filter((f) => f.milestone === "MK-L25" && !bindings.has(f.head))
    .map((f): [string, [string, string, number, number]] => {
      const count = ["Hold", "Head", "Clear"].includes(f.head) ? 1 : 2;
      return [f.head, [f.signature, f.input, f.head === "Blank" ? 0 : count, f.head === "Blank" ? 1 : count]];
    }),
  ["Circle", ["Circle[center,radius]", "Circle[]", 0, 2]],
  ["RGBColor", ["RGBColor[r,g,b]", "RGBColor[1,0,0]", 3, 3]],
  ["Opacity", ["Opacity[a]", "Opacity[1/2]", 1, 1]],
  ["MatrixRank", ["MatrixRank[m]", "MatrixRank[{{1,2,3},{2,4,6}}]", 1, 1]],
  ["Limit", ["Limit[Sin[x]/x,x->0]", "Limit[Sin[x]/x,x->0]", 2, 2]],
  ["Sum", ["Sum[e,{i,m,n}]", "Sum[i,{i,1,4}]", 2, 2]],
  ["NIntegrate", ["NIntegrate[e,{x,a,b}]", "NIntegrate[Exp[-x^2],{x,-1,1}]", 2, 2]],
  ["Solve", ["Solve[eq,x,domain]", "Solve[x^2==2,x]", 2, 3]],
  ["FullSimplify", ["FullSimplify[e,assumptions]", "FullSimplify[Sqrt[x^2],x>0]", 1, 2]],
  ["Cancel", ["Cancel[p/q]", "Cancel[(x^2-1)/(x-1)]", 1, 1]],
  ["Together", ["Together[p/q+r/s]", "Together[1/x+1/(x+1)]", 1, 1]],
  ["Set", ["Set[name,expr]", "a=3", 2, 2]],
  ["Rule", ["Rule[x,expr]", "x->2", 2, 2]],
  ["ReplaceAll", ["ReplaceAll[expr,x->value]", "x^2 /. x->3", 2, 2]],
  ["M3DBox", ["M3DBox[{x,y,z},properties…]", 'M3DBox[{1,2,3},"Color"->"#ff0000"]', 1, 6]],
  ["M3DSceneAdd", ["M3DSceneAdd[id,box]", 'M3DSceneAdd["box1",M3DBox[{1,2,3}]]', 2, 2]],
  ["M3DSceneSet", ["M3DSceneSet[id,properties…]", 'M3DSceneSet["box1","Width"->4]', 2, 6]],
  ["M3DSceneClear", ["M3DSceneClear[]", "M3DSceneClear[]", 0, 0]],
  ["M3DSceneDelete", ["M3DSceneDelete[id]", 'M3DSceneDelete["box1"]', 1, 1]],
  ...["M3DSceneShow", "M3DSceneHide", "M3DSelect"].map((head): [string, [string, string, number, number]] => [
    head,
    [head + "[id]", head + '["box1"]', 1, 1],
  ]),
]);

function descriptor(head: string, spec?: Spec): LanguageCommandDescriptor {
  const program = programs.get(head);
  const catalog = languageFixtures.filter((f) => f.head === head);
  const handler = spec?.[0] ?? null;
  const min = spec?.[1] ?? 0,
    max = spec?.[2] ?? min;
  const operation = spec?.[3] ?? null;
  const graphics =
    handler === "region" || handler === "solid" || handler === "graph" || handler === "surface" || handler === "composite";
  const binders =
    head === "ContourPlot" || head === "ParametricPlot3D" || head === "Plot3D"
      ? [2, 3]
      : [
            "D", "ArcLength", "FrenetSerretSystem", "M3DTraversalLength", "PolarPlot",
            "Solve",
            "Sum",
            "Table",
            "NIntegrate",
            "Integrate",
            "Plot",
            "ParametricPlot",
            "Manipulate",
          ].includes(head)
        ? [2]
        : [];
  const profile = head.startsWith("M3D")
    ? "M3D"
    : (catalog[0]?.profile ?? (graphics ? "WL-Graphics" : "WL-Core"));
  const syntax =
    catalog.map((f) => f.signature).join(" or ") ||
    head +
      "[" +
      Array.from({ length: min }, (_, i) => "a" + (i + 1)).join(",") +
      (max > min ? ",…" : "") +
      "]";
  return {
    id: "native.v1." + head,
    head,
    aliases: [],
    version: 1,
    profile,
    handler,
    operation,
    arity: [min, max],
    syntax: handler==="study"?examples[head]:head==="PolarPlot"?"PolarPlot[r,{q,min,max}]":head==="ContourPlot"?"ContourPlot[f==level,{x,a,b},{y,c,d}]":head==="ParametricPlot3D" ? "ParametricPlot3D[{x,y,z},{t,a,b}] or "+syntax : syntax,
    held: ["SetDelayed", "RuleDelayed", "Module"].includes(head)
      ? [1, 2]
      : binders.length || ["Set", "Clear", "Hold", "Table", "Pattern"].includes(head)
        ? [1]
        : [],
    binders,
    effect: graphics
      ? "preview"
      : profile === "WL-Notebook"
        ? "project"
        : ["Set", "SetDelayed", "Clear", "DynamicModule"].includes(head)
          ? "session"
          : "pure",
    domain: handler==="study"?"Real bounded curves or exact unit helix":
      head === "Rational"
        ? "integer arguments, nonzero denominator"
        : !handler
          ? "unavailable"
          : handler === "symbolic"
            ? "real x, exact coefficients"
            : graphics
              ? "bounded real coordinates"
              : "finite scalars, real vectors or square matrices up to 16",
    exactness: ["Det", "Inverse", "Transpose", "Dot", "IdentityMatrix", "LinearSolve"].includes(head)
      ? "exact rational or binary64"
      : (handler === "study" && head !== "M3DTraversalLength") || handler === "symbolic"
        ? "exact"
        : handler
          ? "machine"
          : "unavailable",
    limits: { characters: 1024, tokens: 256 },
    options: {},
    fixtures: catalog.map((f) => f.id),
    example: examples[head] ?? catalog[0]?.input ?? "",
    ...(scienceCommands.has(head) ? {
      syntax: head+"["+scienceCommands.get(head)![0]+"]",
      example: head+"["+scienceCommands.get(head)![1]+"]",
      domain: scienceCommands.get(head)![3],
      exactness: scienceCommands.get(head)![3].startsWith("Exact") ? "exact" : "binary64",
    } : {}),
    ...(rhStudyCommands.has(head) ? {
      syntax: head + "[" + rhStudyCommands.get(head)![0] + "]",
      example: head + "[" + rhStudyCommands.get(head)![1] + "]",
      domain: "Bounded real and complex analysis study inputs",
      exactness: "binary64, with exact real exponent classification",
    } : {}),
    ...(studyCommands.has(head)
      ? {
          syntax: studyCommands.get(head)![0],
          example: studyCommands.get(head)![1],
          domain: "analytic open chart, 9/17/33 samples per axis",
          exactness: "binary64, float32 mesh positions",
        }
      : {}),
    ...(program
      ? {
          program: head.startsWith("M3D") ? ("geometry" as const) : ("session" as const),
          arity: [program[2], program[3]] as const,
          syntax: program[0],
          example: program[1],
          effect:
            head === "M3DBox"
              ? ("preview" as const)
              : head.startsWith("M3D")
                ? ("project" as const)
                : ["Set", "SetDelayed", "Clear"].includes(head)
                  ? ("session" as const)
                  : ("pure" as const),
          exactness:
            head.startsWith("M3D") || ["NIntegrate", "Circle", "RGBColor", "Opacity"].includes(head)
              ? "binary64"
              : "exact",
          domain: head.startsWith("M3D")
            ? "procedural Geometry"
            : "exact scalars, held expressions and bounded lists",
        }
      : {}),
    ...(panelHeads.includes(head)
      ? {
          program: "controls" as const,
          effect: "preview" as const,
          arity: [
            ["DynamicModule", "Button", "InputField", "Cell"].includes(head) ? 2 : 1,
            ["DynamicModule", "Button", "InputField", "Cell", "Slider"].includes(head) ? 2 : 1,
          ] as const,
          held: head === "Button" ? [2] : [1],
          domain: "bounded private controls",
          exactness: "machine",
        }
      : {}),
    ...(["Equal","Greater"].includes(head)?{domain:"Two nonnegative integer literals in infix form",exactness:"exact"}:{}),
    help: ["Equal","Greater"].includes(head)?"Session infix comparison of unsigned integer literals":
      ["NotebookPut","NotebookWrite","CreateDocument"].includes(head)?"Command editor front end · Title and Text string cells only":panelHeads.includes(head)
      ? "Private panel values. Buttons run only on activation."
      : handler==="study"?head==="M3DTraversalLength"?"Numerical distance counts repeated visits, estimated tolerance 1e-8.":head==="ArcLength"?"Unit circle or unit helix from 0 to 2 Pi or reversed.":"Exact unit helix only. Returns invariants and tangent, normal, binormal.":handler==="region"?"One radius or one equality with a constant level. Finite increasing ranges, no options.":head==="ParametricPlot3D" ? "One iterator opens Curves. Two iterators open Surfaces." : program
      ? head.startsWith("M3D")
        ? "Position uses the procedural anchor. Review scene edits before applying."
        : "Immediate definition or single rule in Commands"
      : head === "Plot"
        ? "Commands supports PlotPoints and vertical PlotRange"
        : !handler
          ? "Syntax only · execution unavailable"
          : handler === "solid"
            ? "3D coordinates only at top level"
            : "Native " + handler + " subset",
  };
}

export function validateCommandRegistry(entries: readonly LanguageCommandDescriptor[]) {
  const ids = new Set<string>();
  validateReservedHeads(entries.flatMap((e) => [e.head, ...e.aliases]));
  for (const entry of entries) {
    const { id, handler, head, operation, fixtures, arity } = entry;
    if (
      ids.has(id) ||
      !id ||
      arity.length !== 2 ||
      !arity.every(Number.isSafeInteger) ||
      arity[0] < 0 ||
      arity[1] < arity[0]
    )
      throw Error("Duplicate signature or invalid arity " + id);
    ids.add(id);
    if (
      handler !== null &&
      (!Object.hasOwn(commandHandlers, handler) ||
        typeof commandHandlers[handler] !== "function" ||
        bindings.get(head)?.[0] !== handler)
    )
      throw Error("Unknown handler for " + head);
    if (
      operation &&
      (!getNativeMathematicalOperation(operation) || !SCIENTIFIC_CAPABILITY_REGISTRY.getOperation(operation))
    )
      throw Error("Missing scientific operation " + operation);
    if (fixtures.some((fid) => !languageFixtures.some((f) => f.id === fid && f.head === head)))
      throw Error("Unknown fixture for " + head);
  }
}

const descriptors = [
  ...new Set<string>([...bindings.keys(), ...programs.keys(), ...languageFixtures.map((f) => f.head)]),
].map((h) => descriptor(h, bindings.get(h)));
validateCommandRegistry(descriptors);
export const commandRegistry = Object.freeze(
  descriptors.map((entry) => {
    for (const value of Object.values(entry)) if (value && typeof value === "object") Object.freeze(value);
    return Object.freeze(entry);
  }),
);
export function exploreCommands(prefix: string) {
  return commandRegistry.filter((d) => d.head.toLowerCase().startsWith(prefix.toLowerCase()));
}
/** Untrusted plans may specify only a head, count and declared options. */
export function planCommand(request: unknown) {
  const r = request as { head: string; arity: number; options?: Record<string, unknown> };
  if (
    !r ||
    typeof r.head !== "string" ||
    !Number.isSafeInteger(r.arity) ||
    Object.keys(r).some((k) => !["head", "arity", "options"].includes(k))
  )
    throw Error("LANG001 Invalid request");
  const entry = commandRegistry.find((e) => e.head === r.head);
  if (!entry?.handler) throw Error("LANG001 " + r.head + " unavailable");
  if (
    r.options !== undefined &&
    (!r.options ||
      typeof r.options !== "object" ||
      Array.isArray(r.options) ||
      Object.keys(r.options).some((key) => !Object.hasOwn(entry.options, key)))
  )
    throw Error("LANG003 Unknown option");
  if (r.arity < entry.arity[0] || r.arity > entry.arity[1])
    throw Error("LANG002 Wrong argument count for " + entry.head);
  return {
    entry,
    handler: entry.head==="ParametricPlot3D"&&r.arity===2 ? "curve" as const : entry.handler,
    provider: "native" as const,
    options: { ...entry.options, ...r.options },
  };
}
