import { describe, expect, it } from "vitest";
import {
  PRIMITIVE_CATALOGUE_CARDS,
  PRIMITIVE_CATALOGUE_COMMANDS,
  searchPrimitiveCatalogue,
  type PrimitiveCatalogueEntry,
} from "./primitiveCatalogue";

const entries: PrimitiveCatalogueEntry[] = [...PRIMITIVE_CATALOGUE_CARDS, ...PRIMITIVE_CATALOGUE_COMMANDS];

describe("Geometry primitive catalogue", () => {
  it("finds the Sphere object first, followed by its related constructions and commands", () => {
    const matches = searchPrimitiveCatalogue(entries, "sphere");
    expect(matches[0]).toMatchObject({ kind: "card", id: "sphere" });
    expect(matches.map(entry => entry.id)).toEqual(expect.arrayContaining([
      "sphere-through-four-points",
      "sphere-centre-radius",
      "inscribed-sphere",
      "circumscribed-sphere",
      "spherical-surface",
      "sphere-plane-intersection",
      "sphere-properties",
    ]));
    expect(searchPrimitiveCatalogue(entries, "SPHERE, four POINTS").map(entry => entry.id)).toEqual(["sphere-through-four-points"]);
  });

  it("relates Box and Cube in search while retaining distinct object recipes", () => {
    const matches = searchPrimitiveCatalogue(PRIMITIVE_CATALOGUE_CARDS, "Box");
    const box = matches[0];
    const cube = matches.find(entry => entry.id === "cube");
    expect(box).toMatchObject({ id: "box", category: "elementary-solids", card: { defaultRecipe: { type: "box" } } });
    expect(cube).toMatchObject({
      id: "cube",
      category: "regular-polyhedra",
      card: { defaultRecipe: { type: "polyhedron", params: { family: "platonic", kind: "cube" } } },
    });
  });
});
