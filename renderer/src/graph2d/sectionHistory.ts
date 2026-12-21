import type { CutSource, SectionLink } from "./linkedSections";
export type History = {
  v: 1;
  steps: CutSource[];
  index: number;
  link?: SectionLink;
};
export function validSection(s: CutSource) {
  if (!s) return false;
  if (s.kind === "fields")
    return (
      [s.f, s.g].every((x) => typeof x === "string" && x.length <= 100) &&
      (!("driver" in s) ||
        (!!s.driver &&
          Number.isFinite(s.driver.min) &&
          Number.isFinite(s.driver.max) &&
          s.driver.min < s.driver.max &&
          typeof s.driver.includeMin === "boolean" &&
          typeof s.driver.includeMax === "boolean")) &&
      (!("probe" in s) ||
        (Array.isArray(s.probe) &&
          s.probe.length === 3 &&
          s.probe.every(Number.isFinite))) &&
      Number.isFinite(s.bound) &&
      s.bound >= 0 &&
      s.bound <= 1000
    );
  if (s.kind !== "ring" || !s.cut) return false;
  const { R, r, h, angle, branch } = s.cut;
  return (
    [R, r, h, angle].every(Number.isFinite) &&
    r >= 0.1 &&
    r <= 4 &&
    R > r &&
    R <= 10 &&
    angle >= 0 &&
    angle <= 360 &&
    Math.abs(h) <= r * 1.4 + 1e-9 &&
    (branch === 0 || branch === 1)
  );
}
export function restoreSection(raw: string, doc: string): History {
  if (raw.length > 64000) throw Error("Invalid section history size");
  const t = JSON.parse(raw) as History;
  if (
    t?.v !== 1 ||
    !Array.isArray(t.steps) ||
    !t.steps.length ||
    t.steps.length > 60 ||
    !t.steps.every(validSection) ||
    !Number.isInteger(t.index) ||
    !t.steps[t.index]
  )
    throw Error("Invalid section history");
  const l = t.link;
  if (
    l !== undefined &&
    (!l ||
      l.doc !== doc ||
      typeof l.id !== "string" ||
      typeof l.hash !== "string" ||
      !validSection(l.source))
  )
    throw Error("Invalid Graph link");
  return t;
}
export function recordSection(t: History, next: CutSource): History {
  const steps = [...t.steps.slice(0, t.index + 1), next].slice(-60);
  return { ...t, steps, index: steps.length - 1 };
}
