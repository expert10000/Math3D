import type { CutSource, SectionLink } from "./linkedSections";
export type History = {
  v: 1;
  steps: CutSource[];
  index: number;
  link?: SectionLink;
  links?: SectionLink[];
  evidence?: import("../components/SectionLab").SectionEvidence;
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
  if (
    t.links !== undefined &&
    (!Array.isArray(t.links) ||
      t.links.length + (t.link ? 1 : 0) > 12 ||
      (t.link !== undefined && t.links.some(l => l?.id === t.link?.id)) ||
      new Set(t.links.map((l) => l.id)).size !== t.links.length)
  )
    throw Error("Invalid section set");
  for (const l of [
    ...(t.links ?? []),
    ...(t.link === undefined ? [] : [t.link]),
  ]) {
    const v = l?.visit;
    if (
      !l ||
      l.doc !== doc ||
      typeof l.id !== "string" ||
      typeof l.hash !== "string" || (l.family!==undefined&&typeof l.family!=="string")||
      !validSection(l.source) ||
      (v !== undefined &&
        (!v ||
          typeof v.key !== "string" ||
          !Number.isInteger(v.count) ||
          v.count < 1 ||
          !Array.isArray(v.point) ||
          v.point.length !== 2 ||
          !v.point.every(Number.isFinite) ||
          ![v.closed, v.clipped, v.reverse].every(
            (b) => typeof b === "boolean",
          )))
    )
      throw Error("Invalid Graph link");
  }
  if (
    t.evidence &&
    (!Array.isArray(t.evidence.rows) ||
      typeof t.evidence.source !== "string" ||
      typeof t.evidence.recordedAt !== "string")
  )
    throw Error("Invalid evidence");
  return t;
}
export function recordSection(t: History, next: CutSource): History {
  const steps = [...t.steps.slice(0, t.index + 1), next].slice(-60);
  return { ...t, steps, index: steps.length - 1 };
}

export function allLinks(h: History) {
  const rest = h.links ?? [];
  return h.link ? [...rest.filter((l) => l.id !== h.link!.id), h.link] : rest;
}
export function activate(h: History, link: SectionLink | undefined): History {
  const links = allLinks(h).filter((l) => l.id !== (link ?? h.link)?.id);
  if (links.length >= 12 && link)
    throw Error("A study supports up to twelve sections");
  return { ...h, links, link };
}
