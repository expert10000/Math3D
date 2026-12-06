import { OM78_SCRIPT, OM78_SOURCE_URL, OM78_TASK_EN, OM78_TASK_ID, OM78_TASK_PL, OM78_TASK_TITLE, om78AssumptionErrors } from "./om78MidpointTangents";
import type { Point3 } from "./types";

export const OLYMPIAD_ARC_ID = "olympiad-arc";
export const INCIRCLE_REFLECTION_ID = "incircle-reflection";
export const OLYMPIAD_ARC_SCRIPT = [
  "# task: olympiad-arc", "point A -0.2 1.35 0", "point B -1.4 -0.7 0", "point C 1.6 -0.55 0",
  "circumcircle A B C as Omega", "circumcenter A B C as O", "arc-midpoint Omega B C exclude A as M",
  "circle3 A O M as Gamma", "line A B as AB", "line A C as AC", "second-intersection AB Gamma exclude A as P",
  "second-intersection AC Gamma exclude A as Q", "line B C as BC", "perp-bisector P Q as bisPQ",
  "perp BC through A as A_perp_BC", "intersection bisPQ A_perp_BC as X", "check point-on-circle X Omega",
].join("\n");
export const INCIRCLE_REFLECTION_SCRIPT = [
  "# task: incircle-reflection", "point A -0.35 1.35 0", "point B -1 0 0", "point C 1 0 0",
  "line A B as AB", "line B C as BC", "line C A as CA", "angle-bisector A B C as bisA", "angle-bisector B A C as bisB",
  "intersection bisA bisB as I", "perp BC through I as i_perp_BC", "perp CA through I as i_perp_CA", "perp AB through I as i_perp_AB",
  "intersection i_perp_BC BC as D", "intersection i_perp_CA CA as E", "intersection i_perp_AB AB as F", "circle I D as incircle",
  "line E F as EF", "perp BC through B as lB", "perp BC through C as lC", "intersection EF lB as X", "intersection EF lC as Y",
  "midpoint B C as M", "line M X as MX", "line M Y as MY",
  "# Reflect B across MX and C across MY using dependent constructions",
  "perp MX through B as B_to_MX", "intersection B_to_MX MX as footB", "circle footB B as mirrorB",
  "second-intersection B_to_MX mirrorB exclude B as Bp",
  "perp MY through C as C_to_MY", "intersection C_to_MY MY as footC", "circle footC C as mirrorC",
  "second-intersection C_to_MY mirrorC exclude C as Cp",
  "line X Bp as reflectedBX", "line Y Cp as reflectedCY", "intersection reflectedBX reflectedCY as Z", "line Z D as ZD",
  "check perpendicular ZD BC", "check collinear D B C",
].join("\n");

export const OLYMPIAD_PROBLEMS = [
  { id: OM78_TASK_ID, title: OM78_TASK_TITLE, statement: OM78_TASK_EN, statementPl: OM78_TASK_PL, source: OM78_SOURCE_URL,
    goal: "AQ = QM", assumptions: ["AB < AC", "Triangle ABC is nondegenerate"], script: OM78_SCRIPT },
  { id: OLYMPIAD_ARC_ID, title: "Olympiad Arc construction", source: null,
    statement: "A non-isosceles triangle ABC is inscribed in Omega with center O. M is the midpoint of arc BC not containing A. The circle through A, O and M meets AB again at P and AC again at Q. Assume the orders A–B–P and Q–A–C. Show that the perpendicular bisector of PQ meets the perpendicular to BC through A at a point X on Omega.",
    statementPl: "Trójkąt nierównoramienny ABC jest wpisany w okrąg Omega o środku O. M jest środkiem łuku BC niezawierającego A. Okrąg AOM przecina AB w P i AC w Q. Przy kolejności A–B–P oraz Q–A–C wykazać, że punkt X leży na Omega.",
    goal: "X lies on Omega", assumptions: ["Triangle ABC is non-isosceles and nondegenerate", "Order A–B–P", "Order Q–A–C"], script: OLYMPIAD_ARC_SCRIPT },
  { id: INCIRCLE_REFLECTION_ID, title: "Incircle reflection theorem", source: null,
    statement: "In an acute triangle ABC with AB < AC, the incircle touches BC, CA and AB at D, E and F. X and Y lie on EF with BX and CY perpendicular to BC. Let M be the midpoint of BC. Reflections of BX about MX and CY about MY meet at Z. Prove that ZD is perpendicular to BC.",
    statementPl: "W trójkącie ostrokątnym ABC, AB < AC, okrąg wpisany jest styczny do BC, CA i AB w D, E i F. Punkty X i Y leżą na EF, BX i CY są prostopadłe do BC. M jest środkiem BC. Odbicia BX względem MX i CY względem MY przecinają się w Z. Wykazać ZD ⟂ BC.",
    goal: "ZD perpendicular to BC", assumptions: ["AB < AC", "Triangle ABC is acute and nondegenerate"], script: INCIRCLE_REFLECTION_SCRIPT },
] as const;
export type OlympiadProblemId = typeof OLYMPIAD_PROBLEMS[number]["id"];
export const isOlympiadProblemId = (id: unknown): id is OlympiadProblemId => OLYMPIAD_PROBLEMS.some(problem => problem.id === id);
export const olympiadProblemFromScript = (source: string): OlympiadProblemId | undefined => {
  const marker = source.split(/\r?\n/).map(line => line.trim().match(/^# task: (.+)$/)?.[1]).find(isOlympiadProblemId);
  return marker;
};
export const olympiadAssumptionErrors = (id: string | undefined, points: Record<string, Point3>): string[] => {
  if (!isOlympiadProblemId(id)) return [];
  if (id === OM78_TASK_ID) return om78AssumptionErrors(points);
  const { A, B, C } = points;
  if (![A, B, C].every(p => p && [p.x, p.y, p.z].every(Number.isFinite))) return ["Triangle ABC needs three finite points."];
  const ab = Math.hypot(B.x - A.x, B.y - A.y), ac = Math.hypot(C.x - A.x, C.y - A.y);
  const scale = Math.max(ab, ac, 1), tolerance = scale * 1e-10;
  const errors: string[] = [];
  if (Math.abs(A.z - B.z) > tolerance || Math.abs(A.z - C.z) > tolerance) errors.push("Keep triangle ABC in the same XY plane.");
  if (Math.abs((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x)) <= tolerance * scale) errors.push("Triangle ABC must be nondegenerate.");
  if (id === INCIRCLE_REFLECTION_ID) {
    if (!(ab + tolerance < ac)) errors.push("The problem requires AB < AC.");
    for (const [v, p, q] of [[A, B, C], [B, A, C], [C, A, B]])
      if ((p.x - v.x) * (q.x - v.x) + (p.y - v.y) * (q.y - v.y) <= tolerance * scale) { errors.push("Triangle ABC must be acute."); break; }
  } else {
    if (Math.abs(ab - ac) <= tolerance) errors.push("Triangle ABC must be non-isosceles.");
    const along = (p: Point3, v: Point3) => ((p.x - A.x) * (v.x - A.x) + (p.y - A.y) * (v.y - A.y)) / Math.max(tolerance, (v.x - A.x) ** 2 + (v.y - A.y) ** 2);
    if (points.P && along(points.P, B) <= 1 + 1e-9) errors.push("Restore the required order A–B–P.");
    if (points.Q && along(points.Q, C) >= -1e-9) errors.push("Restore the required order Q–A–C.");
  }
  return errors;
};
