import { newExperiment, type Experiment } from "@math3d/core";

type Settings = Partial<Pick<Experiment, "controls" | "actions" | "calculations" | "iteration" | "exercises">>;
const slider = (name: string, label: string, min: number, max: number, step: number, initial: number): Experiment["controls"][number] =>
  ({ kind: "slider", name, label, min, max, step, initial });
const curve = (label: string, expression: string, when = "") => ({ label, expression, when });
const value = (label: string, expression: string, from = "0"): Experiment["calculations"][number] =>
  ({ label, kind: "value", expression, from, to: "" });
const derivative = (label: string, expression: string, from: string): Experiment["calculations"][number] =>
  ({ label, kind: "derivative", expression, from, to: "" });
const integral = (label: string, expression: string, from: string, to: string): Experiment["calculations"][number] =>
  ({ label, kind: "integral", expression, from, to });
const question = (prompt: string, answer: string) => ({ prompt, answer, tolerance: 1e-4 });
const template = (title: string, theory: string, curves: Experiment["plot"]["curves"], settings: Settings,
  min = -4, max = 4): Experiment => ({ ...newExperiment(), title, theory, ...settings, plot: { min, max, rows: 9, curves } });

export const experimentTemplates = [
  template("Understanding the derivative",
    "For f(x) = x², the slope of the secant between a and a + h is 2a + h. Bring h towards zero and compare the secant with the tangent at a.",
    [curve("Function", "x^2"), curve("Secant", "a^2+(2*a+h)*(x-a)"), curve("Tangent", "a^2+2*a*(x-a)", "tangent")], {
      controls: [slider("a", "Base point a", -2, 2, .1, 1), slider("h", "Step h", .05, 2, .05, 1),
        { kind: "checkbox", name: "tangent", label: "Show tangent", initial: 1 }],
      actions: [{ label: "Halve h", target: "h", expression: "(h/2+0.05+abs(h/2-0.05))/2" }],
      calculations: [value("Secant slope", "2*a+h"), derivative("Tangent slope", "x^2", "a")],
      exercises: [question("What is the exact tangent slope at the current base point a?", "2*a")],
    }, -2.5, 2.5),
  template("Fundamental theorem of calculus",
    "A(t) accumulates the signed area under cos(x) from 0 to t. Compare its derivative with the integrand at the current upper bound.",
    [curve("Integrand cos(x)", "cos(x)"), curve("Accumulation sin(x)", "sin(x)")], {
      controls: [slider("t", "Upper bound t", -3, 3, .1, 1)],
      calculations: [integral("Signed area", "cos(x)", "0", "t"), derivative("Accumulation derivative", "sin(x)", "t")],
      exercises: [question("What is A′(t) at the current upper bound?", "cos(t)")],
    }),
  template("Exploring conic sections",
    "This ellipse is the horizontal section of the ellipsoid x²/a² + y²/b² + z² = 1 at z = h. The section shrinks to a point as |h| reaches 1.",
    [curve("Upper branch", "b*sqrt(1-h^2-(x/a)^2)"), curve("Lower branch", "-b*sqrt(1-h^2-(x/a)^2)")], {
      controls: [slider("a", "Ellipsoid semiaxis a", 1, 4, .1, 3), slider("b", "Ellipsoid semiaxis b", 1, 4, .1, 2), slider("h", "Section height h", -1, 1, .05, 0)],
      calculations: [value("Section area", "pi*a*b*(1-h^2)"), value("Horizontal semiaxis", "a*sqrt(1-h^2)")],
      exercises: [question("What is the smaller branch’s value at x = 0?", "-b*sqrt(1-h^2)")],
    }),
  template("Taylor approximation",
    "Compare sin(x) with its fifth-degree Maclaurin polynomial. Use the error curve and table to see how agreement changes away from the expansion point.",
    [curve("sin(x)", "sin(x)"), curve("Fifth-degree polynomial", "x-x^3/6+x^5/120"),
      curve("Signed error", "sin(x)-(x-x^3/6+x^5/120)", "error")], {
      controls: [slider("a", "Evaluation point", -4, 4, .1, 1), { kind: "checkbox", name: "error", label: "Show signed error", initial: 1 }],
      calculations: [value("Absolute error", "abs(sin(x)-(x-x^3/6+x^5/120))", "a")],
      exercises: [question("What is the coefficient of x⁵?", "1/120")],
    }),
  template("Fourier series",
    "Compare one, three and five odd sine harmonics for a square wave of amplitude 1. Observe the overshoot near each jump.",
    [curve("First harmonic", "4/pi*sin(x)"), curve("Three harmonics", "4/pi*(sin(x)+sin(3*x)/3+sin(5*x)/5)", "three"),
      curve("Five harmonics", "4/pi*(sin(x)+sin(3*x)/3+sin(5*x)/5+sin(7*x)/7+sin(9*x)/9)", "five")], {
      controls: [{ kind: "checkbox", name: "three", label: "Show three harmonics", initial: 1 },
        { kind: "checkbox", name: "five", label: "Show five harmonics", initial: 0 }],
      calculations: [value("Third harmonic coefficient", "4/(3*pi)"), value("Fifth harmonic coefficient", "4/(5*pi)")],
      exercises: [question("What is the coefficient of the ninth sine harmonic?", "4/(9*pi)")],
    }, -6.3, 6.3),
  template("Harmonic oscillator",
    "The solution of q″ + ω²q = 0 with q(0) = A and q′(0) = 0 has position A cos(ωt) and velocity −Aω sin(ωt). The energy per unit mass is constant.",
    [curve("Position", "amp*cos(w*x)"), curve("Velocity", "-amp*w*sin(w*x)")], {
      controls: [slider("amp", "Amplitude", 0, 3, .1, 1), slider("w", "Angular frequency ω", .25, 3, .25, 1)],
      calculations: [value("Period", "2*pi/w"), value("Energy per unit mass", "(amp*w)^2/2")],
      exercises: [question("What is the maximum speed?", "amp*w")],
    }, 0, 12),
  template("Curvature of an ellipse",
    "The ellipse (a cos t, b sin t) has curvature ab/(a² sin²t + b² cos²t)^(3/2). Its osculating circle at t has radius 1/κ(t).",
    [curve("Curvature κ(t)", "a*b/(a^2*sin(x)^2+b^2*cos(x)^2)^(3/2)")], {
      controls: [slider("a", "Semiaxis a", .5, 4, .1, 3), slider("b", "Semiaxis b", .5, 4, .1, 2), slider("t", "Angle", 0, 6.3, .1, 0)],
      calculations: [value("Osculating radius", "(a^2*sin(x)^2+b^2*cos(x)^2)^(3/2)/(a*b)", "t")],
      exercises: [question("What is κ(0) for these semiaxes?", "a/b^2")],
    }, 0, 2 * Math.PI),
  template("Surface of revolution",
    "Revolve the profile y = x about the x axis from 0 to h. The disk at x has area πx², and integrating the disks gives the cone volume.",
    [curve("Profile radius", "x"), curve("Disk area", "pi*x^2")], {
      controls: [slider("h", "Cone height", 0, 4, .1, 2)],
      calculations: [integral("Volume by disks", "pi*x^2", "0", "h"), value("Analytic volume", "pi*h^3/3")],
      exercises: [question("What is the radius of the disk at x = h/2?", "h/2")],
    }, 0, 4),
  template("Newton’s method",
    "Apply Newton iteration to x² − 2. Change the initial guess to compare convergence to the positive and negative roots. At x = 0 the iteration is undefined.",
    [curve("x² − 2", "x^2-2")], {
      controls: [slider("s", "Initial guess", -3, 3, .1, 2)],
      iteration: { label: "Newton iterates", seed: "s", recurrence: "x-(x^2-2)/(2*x)", steps: 12 },
      exercises: [question("What is the positive limit for a positive initial guess?", "sqrt(2)")],
    }),
  template("Complex integration",
    "For the counterclockwise circle z(t) = R(cos t + i sin t), the integrand dz/z becomes i dt. The contour winds once around the simple pole at the origin.",
    [curve("Re z(t)", "r*cos(x)"), curve("Im z(t)", "r*sin(x)")], {
      controls: [slider("r", "Contour radius", .5, 4, .1, 1)],
      calculations: [integral("Real part of ∮ dz/z", "0", "0", "2*pi"), integral("Imaginary part of ∮ dz/z", "1", "0", "2*pi")],
      exercises: [question("What is the residue of 1/z at the origin?", "1")],
    }, 0, 2 * Math.PI),
  template("Open and closed sets",
    "Compare the indicator functions of (−r, r) and [−r, r]. Both intervals have the same interior and boundary. Their indicators differ at the endpoints.",
    [curve("Open interval indicator", "(sign(r-abs(x))+abs(sign(r-abs(x))))/2"),
      curve("Closed interval indicator", "1-(sign(abs(x)-r)+abs(sign(abs(x)-r)))/2")], {
      controls: [slider("r", "Half-width r", .5, 3, .1, 2)],
      calculations: [value("Open at x = r", "(sign(r-abs(x))+abs(sign(r-abs(x))))/2", "r"),
        value("Closed at x = r", "1-(sign(abs(x)-r)+abs(sign(abs(x)-r)))/2", "r")],
      exercises: [question("How many points are on the boundary?", "2")],
    }),
  template("Logistic map",
    "Iterate xₙ₊₁ = r xₙ(1 − xₙ). Compare convergence for r = 2.8, a period-two cycle for r = 3.2 and irregular trajectories for r = 3.9.",
    [curve("Logistic map", "r*x*(1-x)"), curve("Identity", "x")], {
      controls: [slider("r", "Growth rate r", 1, 4, .01, 2.8), slider("s", "Initial population", 0, 1, .01, .2)],
      actions: [{ label: "Set r to 3.2", target: "r", expression: "3.2" }, { label: "Set r to 3.9", target: "r", expression: "3.9" }],
      calculations: [value("Fixed point other than the zero branch", "1-1/r")],
      iteration: { label: "Population iterates", seed: "s", recurrence: "r*x*(1-x)", steps: 60 },
      exercises: [question("What is the slope of the map at x = 0?", "r")],
    }, 0, 1),
] satisfies Experiment[];
