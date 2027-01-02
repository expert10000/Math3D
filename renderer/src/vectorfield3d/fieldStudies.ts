import { createLorenzDynamicsLab, createVectorField3DDocument, defaultVectorField3DWorkspace,
  reviseVectorField3DWorkspace, structuralHash, vectorField3DExpression,
  type VectorField3DDocument, type VectorField3DSource } from "@math3d/core";

type Point = readonly [number, number, number];
type Measurement = Readonly<{ label: string; value: number; unit: string }>;
type Study = Readonly<{ id: string; title: string; document: VectorField3DDocument; instructions: string;
  reference: (point: Point) => readonly Measurement[]; equation?: string; family?: string; parameter?: string }>;

const axes: VectorField3DSource["axes"] = [
  { role: "x", label: "x", min: -4, max: 4, unit: "m" },
  { role: "y", label: "y", min: -4, max: 4, unit: "m" },
  { role: "z", label: "z", min: -4, max: 4, unit: "m" },
];

function analyticStudy(id: string, title: string, expressions: readonly [string, string, string],
  instructions: string, reference: Study["reference"], probe: Point = [1, 0, 0],
  domain = axes): Study {
  const [p, q, r] = expressions;
  const component = (expression: string) => vectorField3DExpression(expression, "m/s");
  const source: VectorField3DSource = { axes: domain, timeUnit: "s",
    field: { kind: "expressions", components: [component(p), component(q), component(r)] },
    seeds: [{ id: "reference-seed", position: probe }],
    display: { density: [5, 5, 5], maxGlyphs: 512, magnitudeScale: 1, colorBy: "speed" },
    solver: { method: "rk45", absoluteTolerance: 1e-8, relativeTolerance: 1e-8, maxTime: 8, maxSteps: 4096,
      ...(id === "magnetic" ? { mode: "normalized-field-line", maxLineLength: 8 } : {}) } };
  const document = createVectorField3DDocument(source, { title, stableKey: `fex-study-v1:${id}` });
  return { id, title, instructions, reference, document: reviseVectorField3DWorkspace(document,
    { ...defaultVectorField3DWorkspace(source), probe, sliceCoordinates: probe }) };
}

const vortex = analyticStudy("vortex", "Solid-body vortex", ["-y", "x", "0"],
  "Integrate the reference seed and run local field analysis. Compare orbit radius, period and vorticity.",
  ([x, y]) => [{ label: "Orbit radius", value: Math.hypot(x, y), unit: "m" },
    { label: "Off-axis orbit period", value: 2 * Math.PI, unit: "s" },
    { label: "Axial vorticity", value: 2, unit: "1/s" },
    { label: "Q criterion", value: 1, unit: "1/s²" },
    { label: "Lambda-2", value: -1, unit: "1/s²" }]);

const helix = analyticStudy("helical-vortex", "Helical vortex with axial transport", ["-2*y", "2*x", "0.5"],
  "Trace the seed using physical time. Compare its axial rise per revolution, vorticity and Q against the probe Inspector.",
  ([x, y]) => [{ label: "Orbit radius", value: Math.hypot(x, y), unit: "m" },
    { label: "Axial rise per revolution", value: Math.PI / 2, unit: "m" },
    { label: "Axial vorticity", value: 4, unit: "1/s" },
    { label: "Q criterion", value: 4, unit: "1/s²" }]);

const gaussianVortex = analyticStudy("gaussian-vortex-core", "Gaussian vortex core",
  ["-y*exp(-(x^2+y^2)/4)", "x*exp(-(x^2+y^2)/4)", "0.2"],
  "Open Scientific tools and scan transverse to Z. Compare the sampled core with the exact axis x = y = 0. Increase the contrast floor to see when the sampled candidates disappear.",
  ([x, y]) => {
    const radius = Math.hypot(x, y), decay = Math.exp(-(radius ** 2) / 4);
    const q = decay ** 2 * (1 - radius ** 2 / 2);
    return [{ label: "Distance to exact core axis", value: radius, unit: "m" },
      { label: "Axial vorticity", value: 2 * decay * (1 - radius ** 2 / 4), unit: "1/s" },
      { label: "Q criterion", value: q, unit: "1/s²" },
      { label: "Axial transport speed", value: .2, unit: "m/s" }];
  }, [0, 0, 0]);

const crossedDrift = analyticStudy("crossed-drift", "Crossed electric and magnetic fields", ["0", "-2", "0"],
  "For uniform E = (2, 0, 0) V/m and B = (0, 0, 1) T, trace the guiding-center drift E × B / |B|². Compare the signed displacement after one second.",
  () => [{ label: "Electric field x", value: 2, unit: "V/m" },
    { label: "Magnetic field z", value: 1, unit: "T" },
    { label: "Guiding-center drift y", value: -2, unit: "m/s" },
    { label: "Electric power per unit charge along drift", value: 0, unit: "W/C" }]);

const electric = analyticStudy("electric", "Electrostatic quadrupole", ["-x", "y", "0"],
  "Inspect the drift field v = μE for mobility 1 m²/(V·s). Use a closed path or a box to check zero circulation and net flux. The drift curves do not model inertial charge trajectories.",
  ([x, y]) => [{ label: "Electric potential", value: (x * x - y * y) / 2, unit: "V" },
    { label: "Electric field x", value: -x, unit: "V/m" },
    { label: "Electric field y", value: y, unit: "V/m" },
    { label: "Drift strain norm", value: Math.SQRT2, unit: "1/s" },
    { label: "Electric field curl magnitude", value: 0, unit: "V/m²" }]);

const magnetic = analyticStudy("magnetic", "Azimuthal magnetic field", ["-y", "x", "0"],
  "Use normalized field lines for the direction of B. The viewer vector is B scaled by 1 m/(s·T). Compare Stokes circulation with the axial curl; this field models neither particle motion nor electric drift.",
  ([x, y]) => [{ label: "Magnetic field magnitude", value: Math.hypot(x, y), unit: "T" },
    { label: "Axial magnetic curl", value: 2, unit: "T/m" }]);

const lorenzDocument = createLorenzDynamicsLab();
const lorenz: Study = { id: "lorenz", title: lorenzDocument.metadata.title, document: lorenzDocument,
  instructions: "Integrate the two nearby initial states and inspect the equilibrium Jacobian. Coordinates and time are nondimensional.",
  reference: ([x, y, z]) => [{ label: "Phase-space speed",
    value: Math.hypot(10 * (y - x), x * (28 - z) - y, x * y - 8 * z / 3), unit: "1" },
    { label: "Phase-space divergence", value: -41 / 3, unit: "1" },
    { label: "Instantaneous squared-radius growth", value: 2 * (10 * x * (y - x) +
      y * (x * (28 - z) - y) + z * (x * y - 8 * z / 3)), unit: "1" },
    { label: "Nonzero equilibrium height", value: 27, unit: "1" },
    { label: "Nonzero equilibrium |x| and |y|", value: Math.sqrt(72), unit: "1" }] };

function heatStudy(time: number) {
  const age = 1 + time;
  const diffusivity = 1;
  const transport = (axis: string) => `${axis}/${2 * age}`;
  return analyticStudy(`heat-${time}`, `Gaussian heat pulse · t = ${time} s`,
    [transport("x"), transport("y"), transport("z")],
    "Compare Gaussian heat distribution at fixed times. The arrows show the transport velocity −κ∇log(T), so T times velocity is the diffusive temperature flux. A frozen snapshot does not trace the evolving pulse.",
    point => {
      const radius = Math.hypot(...point);
      const temperature = 100 / age ** 1.5 * Math.exp(-(radius ** 2) / (4 * diffusivity * age));
      return [{ label: "Temperature above ambient", value: temperature, unit: "K" },
        { label: "Radial diffusive temperature flux", value: temperature * radius / (2 * age), unit: "K·m/s" },
        { label: "Diffusivity", value: diffusivity, unit: "m²/s" },
        { label: "Diffusion time", value: time, unit: "s" }];
    });
}

function doubleGyre(phase: number): Study {
  const epsilon = .25 * Math.sin(phase * Math.PI / 2);
  const f = `(${epsilon}*x^2+${1 - 2 * epsilon}*x)`, fx = `(${2 * epsilon}*x+${1 - 2 * epsilon})`;
  const domain: VectorField3DSource["axes"] = [{ ...axes[0], min: 0, max: 2 },
    { ...axes[1], min: 0, max: 1 }, { ...axes[2], min: -1, max: 1 }];
  const study = analyticStudy(`double-gyre-${phase}`, "Double gyre · frozen phase",
    [`-pi/10*sin(pi*${f})*cos(pi*y)`, `pi/10*cos(pi*${f})*sin(pi*y)*${fx}`, "0"],
    "Compare circulation in the two cells and change the forcing phase. Each displayed field freezes one phase. Its streamlines describe the instantaneous field.",
    ([x, y]) => {
      const q = epsilon * x * x + (1 - 2 * epsilon) * x;
      return [{ label: "Streamfunction", value: .1 * Math.sin(Math.PI * q) * Math.sin(Math.PI * y), unit: "m²/s" },
        { label: "Divergence", value: 0, unit: "1/s" }];
    }, [1, .5, 0], domain);
  return { ...study, equation: "ψ = 0.1 sin(πf) sin(πy), f = εx² + (1 − 2ε)x, v = (−ψᵧ, ψₓ, 0)",
    family: "double-gyre", parameter: `Forcing phase ${phase}π/2` };
}

function abcFlow(amplitude: number): Study {
  const study = analyticStudy(`abc-${amplitude}`, "ABC flow",
    [`${amplitude}*(sin(z)+cos(y))`, `${amplitude}*(sin(x)+cos(z))`, `${amplitude}*(sin(y)+cos(x))`],
    "Compare analytic curl with the differential Inspector. The field has spatial period 2π m. The selected display box uses ordinary stop-at-boundary trajectories.",
    ([x, y, z]) => {
      const speed = amplitude * Math.hypot(Math.sin(z) + Math.cos(y), Math.sin(x) + Math.cos(z), Math.sin(y) + Math.cos(x));
      return [{ label: "Speed", value: speed, unit: "m/s" },
        { label: "Curl magnitude", value: speed, unit: "1/s" },
        { label: "Divergence", value: 0, unit: "1/s" }];
    }, [0, 0, 0]);
  return { ...study, equation: "v = A(sin z + cos y, sin x + cos z, sin y + cos x), using a 1 m spatial scale",
    family: "abc", parameter: `Velocity amplitude ${amplitude} m/s` };
}

function electricDipole(charge: number): Study {
  const take = (a: string) => `${a}*(((x-1)^2+y^2+z^2+0.25)^(-1.5))`;
  const give = (a: string) => `${a}*(((x+1)^2+y^2+z^2+0.25)^(-1.5))`;
  const study = analyticStudy(`dipole-${charge}`, "Softened electric dipole",
    [`${charge}*(${take("(x-1)")}-${give("(x+1)")})`, `${charge}*(${take("y")}-${give("y")})`,
      `${charge}*(${take("z")}-${give("z")})`],
    "Compare the finite drift and the curl Inspector. Softening models a smooth potential near each idealized charge. Velocity represents a unit-mobility drift.",
    ([x, y, z]) => [{ label: "Electric potential", value: charge *
      (1 / Math.sqrt((x - 1) ** 2 + y * y + z * z + .25) - 1 / Math.sqrt((x + 1) ** 2 + y * y + z * z + .25)), unit: "V" },
    { label: "Axial electric field", value: charge *
      ((x - 1) / ((x - 1) ** 2 + y * y + z * z + .25) ** 1.5 -
       (x + 1) / ((x + 1) ** 2 + y * y + z * z + .25) ** 1.5), unit: "V/m" },
    { label: "Drift curl magnitude", value: 0, unit: "1/s" }], [0, 0, 0]);
  return { ...study, equation: "Φ = k(1/√(|r − eₓ|² + 0.25) − 1/√(|r + eₓ|² + 0.25)), E = −∇Φ",
    family: "dipole", parameter: `Potential strength ${charge} V·m` };
}

export const fieldStudies: readonly Study[] = [vortex, electric, magnetic, lorenz, helix, crossedDrift,
  ...[0, 1, 3].map(heatStudy), gaussianVortex, ...[0, 1, 3].map(doubleGyre), ...[1, .5, 2].map(abcFlow),
  ...[1, .5, 2].map(electricDipole)];

/** Reopened checkpoints retain a reference recipe as long as their scientific formula and frame agree. */
export function activeFieldStudy(document: VectorField3DDocument) {
  return fieldStudies.find(study => study.document.identity.id === document.identity.id &&
    structuralHash({ axes: study.document.source.axes, field: study.document.source.field, timeUnit: study.document.source.timeUnit }) ===
    structuralHash({ axes: document.source.axes, field: document.source.field, timeUnit: document.source.timeUnit }));
}
