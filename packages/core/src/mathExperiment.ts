import { isStructuralHash, type DocumentIdentity } from "./documentIdentity";
import { differentiateGraph2DExpression } from "./graph2dDerivatives";
import { evaluateGraph2DExpression, parseGraph2DExpression, type Graph2DExpressionAst } from "./graph2dExpression";

export const MAX_EXPERIMENT_FILE_BYTES = 512 * 1024;
export type ControlValues = Record<string, number>;
type Slider = { kind: "slider"; name: string; label: string; initial: number; min: number; max: number; step: number };
type Checkbox = { kind: "checkbox"; name: string; label: string; initial: number };
type Curve = { label: string; expression: string; when: string };
type Calculation = { label: string; kind: "value" | "derivative" | "integral"; expression: string; from: string; to: string };
type Action = { label: string; target: string; expression: string };
type Exercise = { prompt: string; answer: string; tolerance: number };
type Iteration = { label: string; seed: string; recurrence: string; steps: number };
export type ExperimentSceneSource = Pick<DocumentIdentity, "revision" | "structuralHash">;
export type ExperimentScene = { projectId: string; documentId: string; label: string; source?: ExperimentSceneSource };
export type Experiment = {
  format: "math3d-experiment";
  version: 1;
  title: string;
  theory: string;
  controls: (Slider | Checkbox)[];
  actions: Action[];
  plot: { min: number; max: number; rows: number; curves: Curve[] };
  calculations: Calculation[];
  iteration: Iteration | null;
  exercises: Exercise[];
  scene: ExperimentScene | null;
};

const record = (input: unknown, label: string): Record<string, unknown> => {
  if (typeof input !== "object" || input === null || Array.isArray(input)) throw new TypeError(`${label} must be an object.`);
  return input as Record<string, unknown>;
};
const string = (input: unknown, label: string, limit: number, allowEmpty = false): string => {
  if (typeof input !== "string" || input.length > limit || (!allowEmpty && !input.trim())) throw new TypeError(`Check ${label}.`);
  return input.trim();
};
const number = (input: unknown, label: string): number => {
  if (typeof input !== "number" || !Number.isFinite(input)) throw new TypeError(`${label} must be finite.`);
  return input;
};
const array = (input: unknown, limit: number, label: string): unknown[] => {
  if (!Array.isArray(input) || input.length > limit) throw new TypeError(`${label} allows up to ${limit} entries.`);
  return input;
};
const integer = (input: unknown, min: number, max: number, label: string) => {
  const parsed = number(input, label);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) throw new RangeError(`${label} must be an integer from ${min} to ${max}.`);
  return parsed;
};
const parse = (expression: string, names: string[], label: string) => {
  const result = parseGraph2DExpression(expression, names);
  if (!result.ok) throw new TypeError(`${label}. ${result.diagnostics[0]?.message ?? "Invalid expression."}`);
  return result.ast;
};

export function newExperiment(): Experiment {
  return {
    format: "math3d-experiment", version: 1, title: "Untitled experiment", theory: "",
    controls: [], actions: [], plot: { min: -4, max: 4, rows: 9, curves: [] },
    calculations: [], iteration: null, exercises: [], scene: null,
  };
}

export function qualifyExperimentScene(link: ExperimentScene, current?: ExperimentScene) {
  const target = current?.projectId === link.projectId && current.documentId === link.documentId ? current : undefined;
  if (!link.source) return { status: "unverified", canOpen: !!target && !target.source } as const;
  if (!target) return { status: "unavailable", canOpen: false } as const;
  const matches = target.source?.revision === link.source.revision && target.source.structuralHash === link.source.structuralHash;
  return matches ? { status: "current", canOpen: true } as const : { status: "stale", canOpen: false } as const;
}

export function readExperiment(input: unknown): Experiment {
  const data = record(input, "Experiment");
  if (data.format !== "math3d-experiment" || data.version !== 1) throw new TypeError("Expected a Math3D experiment, version 1.");
  const title = string(data.title, "the title", 100), theory = string(data.theory, "the theory", 12000, true);
  const names: string[] = [];
  const controls = array(data.controls, 10, "Controls").map((input): Slider | Checkbox => {
    const item = record(input, "Control");
    const name = string(item.name, "the control name", 24);
    if (["x", "n", "constructor", "prototype"].includes(name) || !parseGraph2DExpression("0", [name]).ok || names.includes(name))
      throw new TypeError(`Choose a unique lowercase control name for “${name}”. x and n are reserved.`);
    names.push(name);
    const label = string(item.label, "the control label", 100);
    const initial = number(item.initial, `${label} initial value`);
    if (item.kind === "checkbox") {
      if (initial !== 0 && initial !== 1) throw new RangeError(`${label} uses 0 or 1.`);
      return { kind: "checkbox", name, label, initial };
    }
    if (item.kind !== "slider") throw new TypeError("Choose slider or checkbox.");
    const min = number(item.min, "Minimum"), max = number(item.max, "Maximum"), step = number(item.step, "Step");
    if (min >= max || !Number.isFinite(max - min) || step <= 0 || step > max - min ||
        min + step === min || max - step === max || initial < min || initial > max)
      throw new RangeError(`Check the range, step and initial value of ${label}.`);
    return { kind: "slider", name, label, initial, min, max, step };
  });
  const expression = (input: unknown, scope: string[], label: string) => {
    const source = string(input, label, 2048);
    parse(source, scope, label);
    return source;
  };
  const actions = array(data.actions, 8, "Buttons").map((input): Action => {
    const item = record(input, "Button"), label = string(item.label, "the button label", 100);
    const target = string(item.target, "the target control", 24);
    if (!names.includes(target)) throw new TypeError(`Choose an existing control for “${label}”.`);
    return { label, target, expression: expression(item.expression, names, `Value for ${label}`) };
  });
  const plot = record(data.plot, "Plot");
  const min = number(plot.min, "Plot minimum"), max = number(plot.max, "Plot maximum");
  if (min >= max || !Number.isFinite(max - min)) throw new RangeError("Choose finite increasing plot bounds.");
  const rows = integer(plot.rows, 2, 101, "Sample table rows");
  const curves = array(plot.curves, 8, "Curves").map((input): Curve => {
    const item = record(input, "Curve"), label = string(item.label, "the curve label", 100);
    const when = string(item.when, "the visibility control", 24, true);
    if (when && !controls.some(control => control.kind === "checkbox" && control.name === when))
      throw new TypeError(`Choose a checkbox to control visibility of ${label}.`);
    return { label, when, expression: expression(item.expression, ["x", ...names], `Expression for ${label}`) };
  });
  const calculations = array(data.calculations, 12, "Calculations").map((input): Calculation => {
    const item = record(input, "Calculation"), label = string(item.label, "the calculation label", 100);
    const kind = item.kind;
    if (kind !== "value" && kind !== "derivative" && kind !== "integral") throw new TypeError("Choose value, derivative or integral.");
    return { label, kind, expression: expression(item.expression, ["x", ...names], `Expression for ${label}`),
      from: expression(item.from, names, `Point or lower bound for ${label}`),
      to: kind === "integral" ? expression(item.to, names, `Upper bound for ${label}`) : "" };
  });
  const exercises = array(data.exercises, 8, "Exercises").map((input): Exercise => {
    const item = record(input, "Exercise");
    const tolerance = number(item.tolerance, "Answer tolerance");
    if (tolerance <= 0) throw new RangeError("Answer tolerance must be positive.");
    return { prompt: string(item.prompt, "the exercise prompt", 1200), answer: expression(item.answer, names, "Expected answer"), tolerance };
  });
  let iteration: Iteration | null = null;
  if (data.iteration !== null) {
    const item = record(data.iteration, "Iteration");
    iteration = { label: string(item.label, "the iteration label", 100), seed: expression(item.seed, names, "Initial iterate"),
      recurrence: expression(item.recurrence, ["x", "n", ...names], "Recurrence"), steps: integer(item.steps, 1, 200, "Iterations") };
  }
  let scene: ExperimentScene | null = null;
  if (data.scene !== null) {
    const item = record(data.scene, "Linked scene");
    scene = { projectId: string(item.projectId, "the project identifier", 160),
      documentId: string(item.documentId, "the scene identifier", 160), label: string(item.label, "the scene title", 160) };
    if (Object.hasOwn(item, "source")) {
      const source = record(item.source, "Linked scene source");
      const revision = integer(source.revision, 1, Number.MAX_SAFE_INTEGER, "Scene revision");
      if (!isStructuralHash(source.structuralHash)) throw new TypeError("The linked scene structural hash is invalid.");
      scene.source = { revision, structuralHash: source.structuralHash };
    }
  }
  return { format: "math3d-experiment", version: 1, title, theory, controls, actions, plot: { min, max, rows, curves },
    calculations, iteration, exercises, scene };
}

export const initialExperimentValues = (experiment: Experiment): ControlValues =>
  Object.fromEntries(experiment.controls.map(control => [control.name, control.initial]));

export function validExperimentValue(control: Experiment["controls"][number], value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) &&
    (control.kind === "checkbox" ? value === 0 || value === 1 : value >= control.min && value <= control.max);
}

export function readExperimentFile(input: unknown) {
  const data = record(input, "Math3D file");
  if (data.format === "math3d-experiment") {
    const experiment = readExperiment(data);
    return { experiment, values: initialExperimentValues(experiment) };
  }
  if (data.format !== "math3d-experiment-run" || data.version !== 1) throw new TypeError("Choose a Math3D experiment or experiment run.");
  const experiment = readExperiment(data.experiment), values = record(data.values, "Recorded controls");
  const entries = experiment.controls.map(control => {
    const value = values[control.name];
    if (!validExperimentValue(control, value)) throw new RangeError(`Invalid recorded value for ${control.label}.`);
    return [control.name, value] as const;
  });
  return { experiment, values: Object.fromEntries(entries) };
}

function evaluate(ast: Graph2DExpressionAst, scope: ControlValues) {
  const result = evaluateGraph2DExpression(ast, scope);
  return result.ok ? result.value : null;
}

export function evaluateExperimentExpression(expression: string, scope: ControlValues) {
  const parsed = parseGraph2DExpression(expression, Object.keys(scope));
  return parsed.ok ? evaluate(parsed.ast, scope) : null;
}

export function checkExperimentAnswer(exercise: Exercise, answer: string, scope: ControlValues) {
  const expected = evaluateExperimentExpression(exercise.answer, scope);
  const actual = evaluateExperimentExpression(answer, scope);
  if (expected === null || actual === null) return "undefined";
  return Math.abs(actual - expected) <= exercise.tolerance ? "correct" : "incorrect";
}

export function runExperiment(experiment: Experiment, rawValues: ControlValues) {
  const scope = Object.fromEntries(experiment.controls.map(control => [
    control.name, validExperimentValue(control, rawValues[control.name]) ? rawValues[control.name] : control.initial,
  ]));
  const names = Object.keys(scope);
  const { min, max, rows } = experiment.plot;
  const curves = experiment.plot.curves.filter(curve => !curve.when || scope[curve.when] === 1).map(curve => ({
    label: curve.label, ast: parse(curve.expression, ["x", ...names], curve.label),
  }));
  const samples = (segments: number) => Array.from({ length: segments + 1 }, (_, index) => {
    const x = index === segments ? max : min + (max - min) * (index / segments);
    return { x, values: curves.map(curve => evaluate(curve.ast, { ...scope, x })) };
  });
  const calculations = experiment.calculations.map(calculation => {
    const ast = parse(calculation.expression, ["x", ...names], calculation.label);
    const from = evaluateExperimentExpression(calculation.from, scope);
    const evaluateAt = (x: number) => evaluate(ast, { ...scope, x });
    const result = (value: number | null, method: string) => ({
      label: calculation.label, value: value !== null && Number.isFinite(value) ? value : null, method,
    });
    if (from === null) return result(null, calculation.kind);
    if (calculation.kind === "value") return result(evaluateAt(from), "Point evaluation");
    if (calculation.kind === "derivative") {
      const derivative = differentiateGraph2DExpression(ast, 1);
      return result(derivative.ok && evaluateAt(from) !== null ? evaluate(derivative.ast, { ...scope, x: from }) : null, "Symbolic derivative");
    }
    const to = evaluateExperimentExpression(calculation.to, scope);
    if (to === null || !Number.isFinite(to - from)) return result(null, "Composite Simpson estimate");
    const segments = 256;
    const width = (to - from) / segments;
    let sum = 0;
    for (let index = 0; index <= segments; index++) {
      const value = evaluateAt(index === segments ? to : from + width * index);
      if (value === null) return result(null, "Composite Simpson estimate");
      sum += value * (index === 0 || index === segments ? 1 : index % 2 ? 4 : 2);
    }
    return result(sum * (width / 3), "Composite Simpson estimate");
  });
  const iterates: { n: number; x: number | null }[] = [];
  if (experiment.iteration) {
    const { seed, recurrence, steps } = experiment.iteration;
    const ast = parse(recurrence, ["x", "n", ...names], "Recurrence");
    let x = evaluateExperimentExpression(seed, scope);
    for (let n = 0; n <= steps; n++) {
      iterates.push({ n, x });
      if (x === null || n === steps) break;
      x = evaluate(ast, { ...scope, x, n });
    }
  }
  return {
    curves: curves.map(curve => curve.label), points: curves.length ? samples(200) : [], rows: curves.length ? samples(rows - 1) : [],
    calculations, iterates,
  };
}
