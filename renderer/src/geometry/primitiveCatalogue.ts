import type { ParamSurfaceId } from "@math3d/core";
import { GEOMETRY_CONSTRUCT_FAMILIES } from "./constructCatalog";
import { GEOMETRY_GALLERY_CARDS, type GeometryGalleryCard } from "./objectGalleryCatalog";

export const PRIMITIVE_CATALOGUE_CATEGORIES = [
  ["basic-objects", "Basic objects"],
  ["elementary-solids", "Elementary solids"],
  ["regular-polyhedra", "Regular polyhedra"],
  ["other-polyhedra", "Other polyhedra"],
  ["quadrics", "Quadrics"],
  ["conics", "Conics"],
  ["parametric-objects", "Parametric objects"],
  ["implicit-objects", "Implicit objects"],
  ["generated-solids", "Generated solids"],
  ["mathematical-objects", "Mathematical objects"],
  ["reference-objects", "Reference objects"],
] as const;

export type PrimitiveCatalogueCategory = typeof PRIMITIVE_CATALOGUE_CATEGORIES[number][0];
export type PrimitiveCatalogueView = "grid" | "compact" | "list";
export type PrimitiveCatalogueShelf = "all" | "recent" | "favorites" | "saved";

type CatalogueEntry = {
  id: string;
  name: string;
  description: string;
  keywords?: string;
  category: PrimitiveCatalogueCategory;
};

export type PrimitiveCatalogueCard = CatalogueEntry & { kind: "card"; card: GeometryGalleryCard };
export type PrimitiveCatalogueSaved = CatalogueEntry & { kind: "saved"; presetId: string };
type CatalogueAction =
  | { kind: "construct"; toolId: string }
  | { kind: "lines"; toolId: "line-through-objects" | "edge-direction-vector" | "normal-to-object-at-object" }
  | { kind: "tangent-plane" }
  | { kind: "place"; cardId: string }
  | { kind: "bounding"; sphere: "inscribed" | "circumscribed" }
  | { kind: "analyze"; target: "measurements" | "section" }
  | { kind: "curve"; presetId: string; curvature?: boolean }
  | { kind: "parametric-surface"; presetId: ParamSurfaceId }
  | { kind: "equation"; presetId: "ellipsoid" | "paraboloid" | "hyperboloid" | "cone" | "implicit_custom" | "graph_custom" }
  | { kind: "volume" }
  | { kind: "import-polyhedron" };

export type PrimitiveCatalogueCommand = CatalogueEntry & {
  kind: "command";
  action: CatalogueAction;
  searchOnly?: boolean;
};

export type PrimitiveCatalogueEntry = PrimitiveCatalogueCard | PrimitiveCatalogueCommand | PrimitiveCatalogueSaved;

const cardGroups: Partial<Record<string, PrimitiveCatalogueCategory>> = {
  point: "basic-objects",
  "line-segment": "basic-objects",
  plane: "basic-objects",
  polygon: "basic-objects",
  sphere: "elementary-solids",
  box: "elementary-solids",
  cylinder: "elementary-solids",
  cone: "elementary-solids",
  prism: "elementary-solids",
  pyramid: "elementary-solids",
  torus: "elementary-solids",
  tetrahedron: "regular-polyhedra",
  cube: "regular-polyhedra",
  octahedron: "regular-polyhedra",
  dodecahedron: "regular-polyhedra",
  icosahedron: "regular-polyhedra",
  cuboctahedron: "other-polyhedra",
  "rhombic-dodecahedron": "other-polyhedra",
  circle: "conics",
  arc: "conics",
  axis: "reference-objects",
  "reference-plane": "reference-objects",
  "grid-plane": "reference-objects",
  frame: "reference-objects",
  "measurement-ruler": "reference-objects",
  "box-cutter": "mathematical-objects",
  "sphere-cutter": "mathematical-objects",
  "cylinder-cutter": "mathematical-objects",
  "half-space-plane": "mathematical-objects",
};

const cardKeywords: Partial<Record<string, string>> = {
  box: "cube cuboid rectangular prism equal sides",
  cube: "box cuboid regular hexahedron equal sides",
  sphere: "ball spherical surface center centre radius",
  "line-segment": "segment",
  axis: "axes",
  frame: "coordinate system",
  "grid-plane": "grid",
};

export const PRIMITIVE_CATALOGUE_CARDS = GEOMETRY_GALLERY_CARDS.flatMap((card): PrimitiveCatalogueCard[] => {
  const category = cardGroups[card.id];
  if (!category) return [];
  return [{
    kind: "card",
    id: card.id,
    name: card.name,
    description: card.description,
    keywords: [cardKeywords[card.id], ...card.tags].filter(Boolean).join(" "),
    category,
    card,
  }];
});

const command = (
  category: PrimitiveCatalogueCategory,
  id: string,
  name: string,
  description: string,
  action: CatalogueAction,
  keywords?: string
): PrimitiveCatalogueCommand => ({ kind: "command", id, category, name, description, action, keywords });

const construct = (
  category: PrimitiveCatalogueCategory,
  toolId: string,
  name: string,
  description: string,
  keywords?: string
) => command(category, toolId, name, description, { kind: "construct", toolId }, keywords);

const catalogueCommands = [
  command("basic-objects", "line", "Line", "Construct a line through two scene objects.", { kind: "lines", toolId: "line-through-objects" }),
  command("basic-objects", "ray", "Ray", "Open a ray parametrized over t ≥ 0 in Curves.", { kind: "curve", presetId: "ray3d" }),
  command("basic-objects", "vector", "Vector", "Construct a direction vector from a selected edge.", { kind: "lines", toolId: "edge-direction-vector" }),
  command("other-polyhedra", "polyhedron-families", "Polyhedron families", "Start placement and choose a polyhedron family.", { kind: "place", cardId: "prism" }, "frustum bipyramid antiprism geodesic"),
  command("other-polyhedra", "custom-polyhedron", "Custom polyhedron", "Import a polyhedron from an OFF, OBJ, or supported mesh file.", { kind: "import-polyhedron" }),
  command("quadrics", "ellipsoid", "Ellipsoid", "Open the ellipsoid equation in Surfaces.", { kind: "equation", presetId: "ellipsoid" }),
  command("quadrics", "paraboloid", "Paraboloid", "Open the paraboloid equation in Surfaces.", { kind: "equation", presetId: "paraboloid" }),
  command("quadrics", "hyperboloid", "Hyperboloid", "Open the hyperboloid equation in Surfaces.", { kind: "equation", presetId: "hyperboloid" }),
  command("quadrics", "quadric-cone", "Cone", "Open the conical surface equation in Surfaces.", { kind: "equation", presetId: "cone" }, "double cone quadric"),
  command("conics", "ellipse", "Ellipse", "Open an editable ellipse in Curves.", { kind: "curve", presetId: "ellipse2d" }),
  command("conics", "parabola", "Parabola", "Open an editable parabola in Curves.", { kind: "curve", presetId: "parabola2d" }),
  command("conics", "hyperbola", "Hyperbola", "Open an editable branch of a hyperbola in Curves.", { kind: "curve", presetId: "hyperbola2d" }),
  command("parametric-objects", "parametric-curve", "Parametric curve", "Open the editable three-dimensional formulas in Curves.", { kind: "curve", presetId: "custom3d" }),
  command("parametric-objects", "parametric-surface", "Parametric surface", "Open the parametric formulas in Surfaces.", { kind: "parametric-surface", presetId: "custom" }),
  command("parametric-objects", "parametric-solid", "Parametric solid", "Browse solid presets and their parameters in Volume.", { kind: "volume" }),
  construct("parametric-objects", "curve-polyline", "Polyline", "Configure a piecewise linear curve."),
  construct("parametric-objects", "curve-helix", "Helix", "Configure radius, height, and turns."),
  command("parametric-objects", "explicit-surface", "Explicit surface", "Edit a graph of the form z = f(x,y) in Surfaces.", { kind: "equation", presetId: "graph_custom" }),
  command("implicit-objects", "implicit-curve", "Implicit curve", "Open the implicit circle example in Curves.", { kind: "curve", presetId: "implicitCircle2d" }),
  command("implicit-objects", "implicit-surface", "Implicit surface", "Edit an equation of the form F(x,y,z) = 0 in Surfaces.", { kind: "equation", presetId: "implicit_custom" }),
  construct("generated-solids", "solid-extrusion", "Extrusion", "Extrude a closed profile."),
  construct("generated-solids", "solid-revolution", "Revolution", "Revolve a profile around an axis."),
  construct("generated-solids", "solid-sweep", "Sweep", "Sweep a closed profile along a path."),
  construct("generated-solids", "solid-loft", "Loft", "Build a solid through section profiles."),
  command("parametric-objects", "tube-along-curve", "Tube along curve", "Open a tubular surface along a path in Surfaces.", { kind: "parametric-surface", presetId: "tubeConstant" }),
  command("parametric-objects", "mobius-strip", "Möbius strip", "Open the one-sided surface in Surfaces.", { kind: "parametric-surface", presetId: "mobius" }, "mobius"),
  ...([
    ["kleinBottle", "Klein bottle"],
    ["catenoid", "Catenoid"],
    ["helicoid", "Helicoid"],
    ["enneper", "Enneper surface"],
    ["pseudosphere", "Pseudosphere"],
  ] as const).map(([presetId, name]) =>
    command("parametric-objects", presetId, name, `Open the ${name} parametrization in Surfaces.`, { kind: "parametric-surface", presetId })
  ),
  command("mathematical-objects", "tangent-plane", "Tangent plane", "Construct a tangent plane from a surface reference.", { kind: "tangent-plane" }),
  command("mathematical-objects", "normal", "Normal", "Construct the normal to a surface at a reference point.", { kind: "lines", toolId: "normal-to-object-at-object" }),
  command("mathematical-objects", "curvature-circle", "Curvature circle", "Open the osculating circle for an ellipse in Curves.", { kind: "curve", presetId: "ellipse2d", curvature: true }, "osculating curvature"),
  command("reference-objects", "section-plane", "Section plane", "Open plane section controls for the selected object.", { kind: "analyze", target: "section" }),
  construct("mathematical-objects", "sphere-through-four-points", "Sphere through four points", "Fit a sphere to four noncoplanar scene positions.", "4 points circumsphere"),
  command("mathematical-objects", "inscribed-sphere", "Inscribed sphere", "Use the selected solid to create an inscribed reference sphere.", { kind: "bounding", sphere: "inscribed" }, "insphere bounding"),
  command("mathematical-objects", "circumscribed-sphere", "Circumscribed sphere", "Use the selected solid to create a circumscribed reference sphere.", { kind: "bounding", sphere: "circumscribed" }, "circumsphere bounding"),
];

export const PRIMITIVE_CATALOGUE_COMMANDS: readonly PrimitiveCatalogueCommand[] = [
  ...catalogueCommands,
  ...[
    command("elementary-solids", "sphere-centre-radius", "Sphere with centre and radius", "Edit the radius, then place the centre in the scene.", { kind: "place", cardId: "sphere" }, "sphere center"),
    command("parametric-objects", "spherical-surface", "Spherical surface", "Open the spherical parametrization in Surfaces.", { kind: "parametric-surface", presetId: "sphere" }, "sphere surface"),
    command("mathematical-objects", "sphere-plane-intersection", "Sphere-plane intersection", "Select a sphere and cut it with a section plane.", { kind: "analyze", target: "section" }, "sphere cross section"),
    command("mathematical-objects", "sphere-properties", "Sphere properties", "Open measurements for the selected sphere.", { kind: "analyze", target: "measurements" }, "sphere area volume"),
  ].map(entry => ({ ...entry, searchOnly: true })),
  ...GEOMETRY_CONSTRUCT_FAMILIES.flatMap(family => family.tools)
    .filter(tool => tool.family !== "primitives" && !catalogueCommands.some(entry => entry.id === tool.id))
    .map(tool => ({
      ...construct("mathematical-objects", tool.id, tool.label, tool.description),
      searchOnly: true,
    })),
];

const normalize = (value: string) => value.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(" ") ?? "";

export function searchPrimitiveCatalogue<T extends PrimitiveCatalogueEntry>(entries: readonly T[], query: string): T[] {
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) return [...entries];
  const tokens = normalizedQuery.split(" ");
  return entries
    .flatMap(entry => {
      const name = normalize(entry.name);
      const keywords = normalize(entry.keywords ?? "");
      const text = `${name} ${keywords} ${normalize(entry.description)}`;
      if (!tokens.every(token => text.includes(token))) return [];
      const score = name === normalizedQuery ? 0
        : name.startsWith(`${normalizedQuery} `) ? 1
        : tokens.every(token => name.includes(token)) ? 2
        : tokens.every(token => `${name} ${keywords}`.includes(token)) ? 3
        : 4;
      return [{ entry, score }];
    })
    .sort((a, b) => a.score - b.score)
    .map(match => match.entry);
}

export const hasPrimitiveCatalogueQuery = (query: string) => normalize(query).length > 0;
