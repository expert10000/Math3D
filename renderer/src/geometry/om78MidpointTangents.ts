import type { ConstructionGraphResult, ConstructionNode, ProblemCheckDef } from "./problemGraph";
import type { GeometryScene, Point3 } from "./types";

export const OM78_TASK_ID = "om78-2" as const;
export const OM78_SOURCE_URL = "https://om.sem.edu.pl/static/app_main/problems/om78_1.pdf?v=1";
export const OM78_TASK_TITLE = "78th Polish Mathematical Olympiad — problem 2";
export const OM78_TASK_EN = "Given triangle ABC with AB < AC. M and N are the midpoints of AB and AC. " +
  "The circumcircle Omega of triangle CMN meets line BC again at P, different from C. " +
  "The tangents to Omega at P and N meet at Q. Prove that AQ = QM.";
export const OM78_TASK_PL = "Dany jest trójkąt ABC, w którym AB < AC. Punkt M jest środkiem odcinka AB, " +
  "a punkt N — środkiem odcinka AC. Okrąg opisany na trójkącie CMN przecina prostą BC ponownie w punkcie P różnym od C. " +
  "Proste QP i QN są styczne do tego okręgu. Wykazać, że AQ = QM.";
export const OM78_SCRIPT_MARKER = "# task: om78-2";
export const OM78_SCRIPT = [
  OM78_SCRIPT_MARKER,
  `# ${OM78_SOURCE_URL}`,
  "point A 0 4 0", "point B -1 0 0", "point C 3 0 0",
  "midpoint A B as M", "midpoint A C as N",
  "line A B as AB", "line A C as AC", "line B C as BC",
  "circumcircle C M N as Omega", "circumcenter C M N as O",
  "second-intersection BC Omega exclude C as P",
  "line O P as OP", "line O N as ON",
  "perp OP through P as tangentP", "perp ON through N as tangentN",
  "intersection tangentP tangentN as Q",
  "check point-on-circle P Omega", "check point-on-circle N Omega",
  "check perpendicular OP tangentP", "check perpendicular ON tangentN",
  "check equal-distance A M M B", "check equal-distance A N N C",
  "check equal-distance A Q Q M",
].join("\n");

export const createOm78Construction = (): { nodes: ConstructionNode[]; checkDefs: ProblemCheckDef[] } => ({
  nodes: [
    ...[["A", 0, 4], ["B", -1, 0], ["C", 3, 0]].map(([id, x, y]): ConstructionNode => ({
      id: String(id), label: String(id), type: "freePoint", point: { x: Number(x), y: Number(y), z: 0 },
      style: { color: 0xdc2626, size: 0.045 },
    })),
    { id: "M", type: "midpoint", a: "A", b: "B", style: { color: 0x15803d } },
    { id: "N", type: "midpoint", a: "A", b: "C", style: { color: 0x15803d } },
    { id: "AB", type: "lineThroughPoints", a: "A", b: "B", hidden: true },
    { id: "AC", type: "lineThroughPoints", a: "A", b: "C", hidden: true },
    { id: "BC", type: "lineThroughPoints", a: "B", b: "C", hidden: true },
    { id: "Omega", label: "Omega", type: "circleThrough3Points", a: "C", b: "M", c: "N", style: { color: 0x2563eb, segments: 160 } },
    { id: "O", type: "circumcenter", a: "C", b: "M", c: "N", hidden: true },
    { id: "P", type: "lineCircleIntersection", line: "BC", circle: "Omega", choice: { mode: "otherThan", point: "C" }, style: { color: 0xd97706 } },
    { id: "OP", type: "lineThroughPoints", a: "O", b: "P", hidden: true },
    { id: "ON", type: "lineThroughPoints", a: "O", b: "N", hidden: true },
    { id: "tangentP", type: "perpendicularLine", point: "P", line: "OP", planeNormalRef: "Omega", hidden: true },
    { id: "tangentN", type: "perpendicularLine", point: "N", line: "ON", planeNormalRef: "Omega", hidden: true },
    { id: "Q", type: "lineLineIntersection", lineA: "tangentP", lineB: "tangentN", style: { color: 0x7c3aed } },
  ],
  checkDefs: [
    { id: "om78-p-circle", label: "P on Omega", type: "pointOnCircle", point: "P", circle: "Omega", tolerance: 1e-8 },
    { id: "om78-n-circle", label: "N on Omega", type: "pointOnCircle", point: "N", circle: "Omega", tolerance: 1e-8 },
    { id: "om78-tangent-p", label: "QP perpendicular to OP", type: "perpendicular", lines: ["tangentP", "OP"], toleranceDeg: 1e-6 },
    { id: "om78-tangent-n", label: "QN perpendicular to ON", type: "perpendicular", lines: ["tangentN", "ON"], toleranceDeg: 1e-6 },
    { id: "om78-midpoint-m", label: "AM = MB", type: "equalLength", segments: [["A", "M"], ["M", "B"]], tolerance: 1e-8 },
    { id: "om78-midpoint-n", label: "AN = NC", type: "equalLength", segments: [["A", "N"], ["N", "C"]], tolerance: 1e-8 },
    { id: "om78-goal", label: "AQ = QM (numerical check)", type: "equalLength", segments: [["A", "Q"], ["Q", "M"]], tolerance: 1e-8 },
  ],
});

export const om78AssumptionErrors = (points: Record<string, Point3>): string[] => {
  const { A, B, C } = points;
  if (![A, B, C].every(p => p && [p.x, p.y, p.z].every(Number.isFinite))) return ["Triangle ABC needs three finite points."];
  const ab = Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z);
  const ac = Math.hypot(C.x - A.x, C.y - A.y, C.z - A.z);
  const scale = Math.max(ab, ac, 1);
  const errors: string[] = [];
  if (Math.abs(A.z - B.z) > scale * 1e-10 || Math.abs(A.z - C.z) > scale * 1e-10)
    errors.push("Keep A, B and C in the same XY plane for this diagram.");
  if (Math.abs((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x)) <= scale * scale * 1e-10)
    errors.push("Triangle ABC must be nondegenerate: its vertices cannot be collinear.");
  if (!(ab + scale * 1e-10 < ac)) errors.push("The problem requires AB < AC. Move A, B or C to restore this assumption.");
  return errors;
};

/** Only display segments are added here; the goal never constrains the construction. */
export const om78DiagramScene = (solved: ConstructionGraphResult): GeometryScene => {
  const segments = [...(solved.scene.segments ?? [])];
  const add = (a: string, b: string, color: number) => {
    if (solved.points[a] && solved.points[b]) segments.push({ a: solved.points[a], b: solved.points[b], color });
  };
  add("A", "B", 0x334155); add("A", "C", 0x334155); add("B", "C", 0x334155);
  add("C", "P", 0x94a3b8); add("Q", "P", 0xd97706); add("Q", "N", 0xd97706);
  add("A", "Q", 0x7c3aed); add("Q", "M", 0x7c3aed);
  const helperLines = ["AB", "AC", "BC", "OP", "ON", "tangentP", "tangentN"].map(id => solved.lines[id]);
  return { ...solved.scene, points: solved.scene.points?.filter(point => point.id !== "O"),
    lines: solved.scene.lines?.filter(line => !helperLines.includes(line)), segments };
};
