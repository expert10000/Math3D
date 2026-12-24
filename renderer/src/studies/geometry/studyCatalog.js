import { defaultPath, readPath } from "./tubePath.js";
import { regular } from "./studyProfile.js";
export const groups = ["Build a solid", "Cut and compare", "Curves and surfaces", "Test a claim"];
// phase, user prompt and one or more dimensions [label,default,min,max,increment]
export const studies = [
  [
    "bend",
    "Bent tube",
    [
      "Profile",
      "Drag a vertex or use arrow keys to shape the section.",
      ["Profile radius", 0.45, 0.15, 2, 0.05],
      ["Wall", 0.1, 0.01, 0.5, 0.01],
    ],
    ["Path", "Set the centerline and its tangent ends.", ["Path length", 4, 1, 10, 0.1]],
    ["Bend", "Drag the handle. At zero degrees the arc disappears.", ["Bend angle", 90, 0, 180, 1]],
    ["Compare", "Refine the bend and compare with the straight volume.", ["Path segments", 36, 4, 96, 1]],
  ],
  [
    "vase",
    "Turned vase",
    [
      "Profile",
      "Size the foot and shoulder.",
      ["Foot radius", 0.65, 0.4, 1, 0.05],
      ["Belly radius", 1, 0.5, 1.6, 0.05],
    ],
    [
      "Revolve",
      "Turn the profile around Z.",
      ["Neck radius", 0.45, 0.25, 1, 0.05],
      ["Height", 2.5, 1, 4, 0.1],
    ],
    ["Hollow", "Inset the wall and floor. Check the capacity.", ["Radial inset", 0.1, 0.03, 0.35, 0.01]],
  ],
  [
    "hopper",
    "Tapered hopper",
    [
      "Openings",
      "Choose two square half-widths.",
      ["Outlet", 0.4, 0.15, 1, 0.05],
      ["Inlet", 1, 0.45, 2, 0.05],
    ],
    ["Loft", "Shift the inlet sideways.", ["Height", 1.6, 0.4, 3, 0.1], ["Shift", 0.35, -1, 1, 0.05]],
    ["Shell", "Check capacity with the bottom sealed.", ["Inset", 0.08, 0.02, 0.3, 0.01]],
  ],
  [
    "plate",
    "Counterbored plate",
    [
      "Stock",
      "Set the stock and pilot hole.",
      ["Thickness", 0.6, 0.25, 1, 0.05],
      ["Bore radius", 0.23, 0.1, 0.4, 0.01],
    ],
    [
      "Recess",
      "Cut a wider pocket at the top.",
      ["Recess radius", 0.4, 0.15, 0.65, 0.01],
      ["Depth", 0.2, 0.05, 0.8, 0.05],
    ],
    ["Repeat", "Space the holes along the plate.", ["Hole count", 4, 1, 6, 1]],
  ],
  [
    "spring",
    "Helical spring",
    [
      "Wire",
      "Choose wire and coil radii.",
      ["Wire radius", 0.08, 0.04, 0.16, 0.01],
      ["Coil radius", 0.7, 0.4, 1.2, 0.05],
    ],
    ["Wind", "Distribute the turns.", ["Turns", 5, 2, 8, 1], ["Pitch", 0.45, 0.2, 0.9, 0.05]],
    ["Compress", "Watch the clearance approach zero.", ["Compression %", 15, 0, 85, 1]],
  ],
  [
    "cylinder",
    "Oblique cylinder cut",
    ["Cylinder", "Set a radius and height.", ["Radius", 1, 0.5, 2, 0.1], ["Height", 3, 1, 5, 0.1]],
    ["Tilt", "Tilt the cut away from horizontal.", ["Tilt angle", 30, 0, 70, 1]],
    ["Trace", "Refine the boundary of the ellipse.", ["Samples", 48, 12, 72, 1]],
  ],
  [
    "torus",
    "Torus sections",
    [
      "Torus",
      "Choose the ring and tube radius.",
      ["Major radius", 1.5, 0.9, 2, 0.1],
      ["Minor radius", 0.5, 0.2, 0.8, 0.05],
    ],
    ["Slice", "Move the plane x = d through tangencies.", ["Offset", 0.5, 0, 3, 0.05]],
    ["Loops", "Inspect the number of loops and refine the trace.", ["Samples", 48, 20, 96, 1]],
  ],
  [
    "fraction",
    "Equal-volume cuts",
    ["Stock", "Create a tapered solid.", ["Base radius", 1, 0.4, 2, 0.1], ["Height", 3, 1, 5, 0.1]],
    ["Target", "Request a fraction from the tip.", ["Fraction %", 50, 5, 95, 1]],
    ["Solve", "Solve for height by bisection.", ["Iterations", 12, 1, 24, 1]],
  ],
  [
    "cap",
    "Sphere and cap",
    ["Sphere", "Set the sphere radius.", ["Radius", 1.3, 0.5, 2, 0.1]],
    ["Slice", "Move the cut from the pole.", ["Cap % of diameter", 30, 5, 95, 1]],
    ["Verify", "Compare the closed cap with the exact formula.", ["Bands", 16, 4, 24, 1]],
  ],
  [
    "cavalieri",
    "Cavalieri’s principle",
    ["Prisms", "Create two identical square prisms.", ["Side", 1, 0.6, 1.6, 0.1], ["Height", 2, 1, 3, 0.1]],
    ["Shear", "Shift the upper face of one prism.", ["Shear", 0.8, 0, 2, 0.1]],
    ["Slice", "Compare sections at equal heights.", ["Level %", 60, 5, 95, 1]],
  ],
  [
    "rolling",
    "Rolling circle",
    ["Circles", "Choose the fixed and moving radii.", ["Fixed", 5, 3, 9, 1], ["Rolling", 2, 1, 5, 1]],
    ["Trace", "Move the pen along the rolling radius.", ["Pen ratio", 0.75, 0.2, 1, 0.05]],
    ["Close", "Follow the orbit to its first complete period.", ["Orbit %", 100, 5, 100, 1]],
  ],
  [
    "helix",
    "Helix frame",
    ["Helix", "Size the helix and its rise.", ["Radius", 1, 0.5, 1.6, 0.1], ["Pitch", 0.7, 0.3, 1.5, 0.1]],
    ["Frame", "Move the tangent, normal and binormal.", ["Travel %", 40, 0, 100, 1]],
    ["Unroll", "Unwind the curve at constant length.", ["Unroll %", 60, 0, 100, 1]],
  ],
  [
    "saddle",
    "Saddle curvature",
    ["Surface", "Build a hyperbolic paraboloid.", ["Strength", 0.5, 0.1, 1, 0.05]],
    ["Point", "Move the sampling point.", ["X", 0, -0.8, 0.8, 0.05], ["Y", 0, -0.8, 0.8, 0.05]],
    ["Section", "Rotate a section through the point.", ["Direction", 30, 0, 180, 1]],
  ],
  [
    "mobius",
    "Möbius strip",
    ["Band", "Set the half-width.", ["Half width", 0.4, 0.15, 0.55, 0.05]],
    ["Join", "Twist a rectangular band before joining its ends.", ["Half turns", 1, 1, 3, 1]],
    ["Cut", "Separate the two sides of the centerline.", ["Gap", 0.06, 0.02, 0.12, 0.01]],
  ],
  [
    "route",
    "Shortest surface route",
    ["Start", "Select a sphere.", ["Radius", 1.5, 0.5, 2, 0.1]],
    ["End", "Move the second point along a great circle.", ["Angle", 128, 10, 180, 1]],
    ["Refine", "Refine inscribed chords along the arc.", ["Segments", 8, 1, 32, 1]],
  ],
  [
    "pythagoras",
    "Pythagoras by dissection",
    ["Triangle", "Choose both perpendicular sides.", ["Side a", 3, 1, 6, 0.1], ["Side b", 4, 1, 6, 0.1]],
    ["Arrange", "Rotate four copies into the outer square.", ["Copies", 4, 1, 4, 1]],
    ["Verify", "Lift the center square and compare areas.", ["Lift", 0.4, 0, 1, 0.05]],
  ],
  [
    "euler",
    "Euler characteristic",
    ["Solid", "Create a square prism.", ["Half width", 1, 0.6, 1.5, 0.1]],
    ["Tunnel", "Open a tunnel through the solid.", ["Tunnel radius", 0.4, 0, 0.55, 0.05]],
    ["Count", "Retriangulate the boundary. Check V − E + F.", ["Sides", 20, 6, 48, 1]],
  ],
  [
    "dual",
    "Dual polyhedra",
    ["Cube", "Start from the cube.", ["Half width", 0.7, 0.4, 1, 0.05]],
    ["Dual", "Connect the six face centers.", ["Dual scale", 1, 0.5, 1.5, 0.05]],
    ["Return", "Take the dual again.", ["Return scale", 1, 0.5, 1.5, 0.05]],
  ],
  [
    "mass",
    "Center of mass",
    ["Drill", "Remove a cylinder from a uniform plate.", ["Radius", 0.65, 0.15, 0.9, 0.05]],
    ["Move", "Move the bore and observe the centroid.", ["Bore X", 1, -1.5, 1.5, 0.05]],
    [
      "Balance",
      "Compare the marker with the support footprint.",
      ["Support X", 0, -1.5, 1.5, 0.05],
      ["Support half-width", 0.35, 0.1, 0.8, 0.05],
    ],
  ],
  [
    "refine",
    "Volume by refinement",
    ["Sphere", "Predict the sphere volume.", ["Radius", 1, 0.2, 2, 0.1]],
    ["Mesh", "Choose the coarsest subdivision.", ["Initial bands", 5, 3, 8, 1]],
    ["Refine", "Double the subdivision and inspect absolute error.", ["Doublings", 2, 1, 3, 1]],
  ],
].map(([id, title, ...steps]) => ({ id, title, steps, fields: steps.flatMap((s) => s.slice(2)) }));
const steps = [
  ["Ports", "Pick two faces or circular rims. The arrows point away from each part."],
  [
    "Waypoint",
    "Drag in two projections to set the planes of the bends.",
    ["Tube radius", 0.08, 0.02, 1, 0.01],
    ["Wall", 0.02, 0.005, 0.5, 0.005],
    ["Bend radius", 0.18, 0.025, 5, 0.01],
    ["Lead", 0.5, 0.05, 20, 0.05],
  ],
  ["Section", "Slide along the centerline to inspect the wall and tangent."],
];
export const connection = {
  id: "ports",
  title: "Connect ports",
  steps,
  fields: steps.flatMap((s) => s.slice(2)),
};
export const definition = (id) => (id === "ports" ? connection : studies.find((s) => s.id === id));
export function begin(id) {
  return {
    id,
    ...(id === "ports" ? { ports: [null, null], waypoint: null, station: 0.5 } : {}),
    ...(id === "bend" ? { path: { ...defaultPath } } : {}),
    stage: 0,
    values: definition(id).fields.map((f) => f[1]),
    sketch: regular(),
    closed: true,
  };
}
export function validate(input) {
  const { id, values, stage } = input,
    s = definition(id);
  if (
    !s ||
    !Array.isArray(values) ||
    values.length !== s.fields.length ||
    !Number.isInteger(stage) ||
    stage < 0 ||
    stage > s.steps.length
  )
    throw Error("Invalid study step.");
  s.fields.forEach(([name, , min, max, step], i) => {
    let x = values[i];
    if (!Number.isFinite(x) || x < min || x > max || (step === 1 && !Number.isInteger(x)))
      throw Error(
        name + " must be " + (step === 1 ? "an integer " : "") + "between " + min + " and " + max + ".",
      );
  });
  if (input.path !== undefined) {
    if (id !== "bend") throw Error("Unexpected path.");
    readPath(input.path);
  }
  return s;
}
