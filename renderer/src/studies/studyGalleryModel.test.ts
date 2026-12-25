import { expect, test } from "vitest";
import { filterStudies, galleryModules, galleryStudies } from "./studyGalleryModel";
import { studyChoices } from "./ViewerStudies";

test("the gallery exposes every registered Geometry study and opens well-defined steps in all modules", () => {
  const all = galleryStudies(studyChoices, false);
  expect(new Set(all.map(s => s.module + "/" + s.id)).size).toBe(all.length);
  expect(filterStudies(all, "Geometry", "").map(item => item.id)).toEqual(studyChoices.map(s => s.id));
  for (const m of galleryModules) expect(filterStudies(all, m, "").length).toBeGreaterThan(1);
  expect(filterStudies(all, "All", "VOLUME mesh").some(item => item.id === "solid")).toBe(true);
  expect(filterStudies(all, "Geometry", "profile bend").some(item => item.id === "bend")).toBe(true);
  expect(filterStudies(all, "Graph", "area")).toContainEqual(expect.objectContaining({ step: 1 }));
  expect(filterStudies(all, "Curves", "sweep")).toContainEqual(expect.objectContaining({ step: 2 }));
});

test("recorded curves show vertex stations and discrete turns instead of smooth derivatives", () => {
  const rows = filterStudies(galleryStudies(studyChoices, true), "Curves", "");
  expect(rows.map(item => item.id)).toEqual(["stations", "turns"]);
});
