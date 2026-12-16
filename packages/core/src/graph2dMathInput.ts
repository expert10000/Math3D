import { applyGraph2DAuthoring, type Graph2DAuthoringAction, type Graph2DScene } from "./graph2dAuthoring";
import {
  applyGraph2DConstructionAction, GRAPH2D_INTEGRAL_CONSTRUCTIONS_CAPABILITY,
  GRAPH2D_MAX_CONSTRUCTION_EVALUATIONS, GRAPH2D_ROOT_SET_CONSTRUCTIONS_CAPABILITY,
  nextGraph2DConstructionId, type Graph2DConstructionObject,
} from "./graph2dConstructions";
import {
  graph2DCurvatureConstructionFromPoint, graph2DDerivedConstructionFromPoint, graph2DOsculatingCircleConstructionFromPoint,
  graph2DPointConstructionAt,
} from "./graph2dConstructionResolution";
import type { Graph2DDocument } from "./graph2dDocument";
import {
  evaluateGraph2DExpression, GRAPH2D_FUNCTIONS, parseGraph2DExpression,
  type Graph2DExpressionNode, type Graph2DSpan,
} from "./graph2dExpression";
import { defaultGraph2DParameterDraft, isGraph2DParameterName } from "./graph2dParameterTypes";

export const GRAPH2D_MATH_INPUT_LIMIT = 2200;
export const GRAPH2D_MATH_INPUT_COMMANDS = [
  { name: "Derivative", args: ["function"], example: "g(x) = Derivative(f)",
    description: "Plot the first derivative and keep it linked to its source." },
  { name: "Point", args: ["function", "number"], example: "A = Point(f, 1)",
    description: "Save a point on a function at a constant x-coordinate." },
  { name: "Tangent", args: ["point", "function"], example: "T = Tangent(A, f)",
    description: "Draw the tangent to the function at its saved point." },
  { name: "Normal", args: ["point", "function"], example: "N = Normal(A, f)",
    description: "Draw the normal to the function at its saved point." },
  { name: "Curvature", args: ["point", "function"], example: "K = Curvature(A, f)",
    description: "Measure the signed curvature at a saved point, with the current method and uncertainty status." },
  { name: "Roots", args: ["function"], example: "R = Roots(f)",
    description: "Find numerical candidates for isolated roots across the function’s saved domain." },
  { name: "Integral", args: ["function", "number", "number"], example: "I = Integral(f, −2, 2)",
    description: "Compute the signed integral between two increasing constant bounds." },
  { name: "OsculatingCircle", args: ["point", "function"], example: "C = OsculatingCircle(A, f)",
    description: "Draw the circle with matching tangent and curvature at a saved point." },
] as const;

type Fragment = Readonly<{ text: string; start: number; end: number }>;
type MathInputEdit = Readonly<{ action: Graph2DAuthoringAction }> |
  Readonly<{ construction: Graph2DConstructionObject }>;
export type Graph2DMathInputDiagnostic = Readonly<{ message: string; span: Graph2DSpan }>;
type MathInputResult =
  | Readonly<{ ok: true; edit: MathInputEdit; latex: string; dependencies: readonly string[]; label: string }>
  | Readonly<{ ok: false; diagnostic: Graph2DMathInputDiagnostic }>;

const namePattern = /^[A-Za-z][A-Za-z0-9_]{0,31}$/;
const fragment = (input: string, start = 0): Fragment => {
  const text = input.trim();
  const offset = input.length - input.trimStart().length;
  return { text, start: start + offset, end: start + offset + text.length };
};
class MathInputError extends Error {
  readonly span: Graph2DSpan;
  constructor(message: string, span: Graph2DSpan) {
    super(message);
    this.span = span;
  }
}
const fail = (message: string, { start, end }: Graph2DSpan): never => {
  throw new MathInputError(message, { start, end });
};

const scalars = ["pi", "tau", "e"];
const notation = new Map(Object.entries({ "−": "-", "×": "*", "·": "*", "⋅": "*", "÷": "/", "π": "pi", "τ": "tau" }));
const superscript = "⁰¹²³⁴⁵⁶⁷⁸⁹";

/** Reuse the real-expression parser. Keep offsets into the original entry for diagnostics. */
function parseExpression(part: Fragment, variables: readonly string[]) {
  const values = new Set([...variables, ...scalars]);
  const tokens = part.text.matchAll(/(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[A-Za-z_][A-Za-z_0-9]*|[⁻⁺]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+|\S/g);
  let source = "", previous = "";
  const offsets: number[] = [];
  for (const token of tokens) {
    const raw = token[0];
    const start = part.start + token.index;
    const value = /^[⁻⁺⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(raw)
      ? `^(${Array.from(raw, char => char === "⁻" ? "-" : char === "⁺" ? "+" : superscript.indexOf(char)).join("")})`
      : notation.get(raw) ?? raw;
    const atom = /^[A-Za-z_0-9.(]/.test(value);
    if (atom && (previous === ")" ||
        /^[0-9.]/.test(previous) && /^[A-Za-z_(]/.test(value) ||
        values.has(previous) && value === "(")) {
      source += "*";
      offsets.push(start);
    } else if (offsets.length && offsets[offsets.length - 1] + 1 < start) {
      source += " ";
      offsets.push(start - 1);
    }
    source += value;
    for (let i = 0; i < value.length; i++) offsets.push(start + Math.min(i, raw.length - 1));
    previous = value.endsWith(")") ? ")" : value;
  }
  const parsed = parseGraph2DExpression(source, variables);
  if (!parsed.ok) {
    const { message, span } = parsed.diagnostics[0]!;
    const start = offsets[span.start] ?? part.end;
    const end = span.end <= span.start ? start : (offsets[span.end - 1] ?? part.end - 1) + 1;
    return fail(message, { start, end });
  }
  return { source, ast: parsed.ast, offsets };
}

const latexName = (name: string) => name.length === 1 ? name : `\\mathrm{${name.replaceAll("_", "\\_")}}`;
function latexExpression(node: Graph2DExpressionNode, symbols: Set<string>, parent = 0): string {
  switch (node.kind) {
    case "number": return String(node.value).replace(/e([+-]?\d+)$/, "\\times 10^{$1}");
    case "symbol":
      symbols.add(node.name);
      return node.name === "pi" ? "\\pi" : node.name === "tau" ? "\\tau" : latexName(node.name);
    case "call": {
      const argument = latexExpression(node.argument, symbols)+(node.secondArgument?", "+latexExpression(node.secondArgument,symbols):"");
      if (node.functionName === "sqrt") return `\\sqrt{${argument}}`;
      if (node.functionName === "cbrt") return `\\sqrt[3]{${argument}}`;
      if (node.functionName === "abs") return `\\left|${argument}\\right|`;
      return `\\operatorname{${node.functionName}}\\left(${argument}\\right)`;
    }
    case "unary": {
      const value = node.operator + latexExpression(node.operand, symbols, 3);
      return parent > 3 ? `\\left(${value}\\right)` : value;
    }
    case "binary": {
      const { operator, left, right } = node;
      if (operator === "/") return `\\frac{${latexExpression(left, symbols)}}{${latexExpression(right, symbols)}}`;
      const power = operator === "^" ? 4 : operator === "*" ? 2 : 1;
      const lhs = latexExpression(left, symbols, operator === "^" ? 5 : power);
      const rhs = latexExpression(right, symbols, operator === "-" ? 2 : operator === "^" ? 0 : power);
      const value = operator === "^" ? `{${lhs}}^{${rhs}}` : `${lhs}${operator === "*" ? "\\cdot " : operator}${rhs}`;
      return parent > power ? `\\left(${value}\\right)` : value;
    }
  }
}

function commandArguments(rhs: Fragment, open: number): Fragment[] {
  const args: Fragment[] = [];
  let start = open + 1, depth = 1;
  for (let i = start; i < rhs.text.length; i++) {
    const char = rhs.text[i];
    if (char === "(") depth++;
    if (char === ")") depth--;
    if (depth === 0 || depth === 1 && char === ",") {
      args.push(fragment(rhs.text.slice(start, i), rhs.start + start));
      start = i + 1;
      if (depth === 0) {
        const rest = fragment(rhs.text.slice(start), rhs.start + start);
        if (rest.text) fail("Unexpected input after the command.", rest);
        return args;
      }
    }
  }
  return fail("Close the command with a parenthesis.", { start: rhs.end, end: rhs.end });
}

/** Use labels when they are input names and stable IDs for objects with descriptive labels. */
export function graph2DMathInputReference(item: Readonly<{ id: string; label: string }>): string {
  return namePattern.test(item.label) ? item.label : item.id;
}

function resolveReference<T extends Readonly<{ id: string; label: string }>>(items: readonly T[], arg: Fragment, kind: string): T {
  const byId = items.find(item => item.id === arg.text);
  if (byId) return byId;
  const matches = items.filter(item => graph2DMathInputReference(item) === arg.text);
  if (matches.length > 1) return fail(`'${arg.text}' is ambiguous. Use the object ID.`, arg);
  return matches[0] ?? fail(`Unknown ${kind} '${arg.text}'.`, arg);
}

/** Compile one entry to the same typed edits used by Graphs. This step performs no analysis or mutation. */
export function parseGraph2DMathInput(document: Graph2DDocument, input: string): MathInputResult {
  const whole = fragment(input);
  try {
    if (input.length > GRAPH2D_MATH_INPUT_LIMIT) fail("Graph input is too long.", whole);
    const equals = input.indexOf("=");
    const lhs = equals < 0 ? null : fragment(input.slice(0, equals));
    const rhs = equals < 0 ? whole : fragment(input.slice(equals + 1), equals + 1);
    const functionName = lhs?.text.match(/^([A-Za-z][A-Za-z0-9_]{0,31})\s*\(\s*x\s*\)$/)?.[1];
    const label = functionName ?? lhs?.text;
    if (lhs && (!label || !namePattern.test(label))) fail("Enter a name or a function signature such as f(x).", lhs);
    if (!rhs.text) fail("Enter a mathematical expression or command.", rhs);
    const { objects, variables, constructions } = document.source;
    const functions = objects.filter(item => item.kind === "explicit-cartesian");
    const geometry = constructions?.objects ?? [];
    const occupied = (name: string) => variables.some(item => item.name === name) ||
      [...objects, ...geometry].some(item => item.label === name || item.id === name);
    const complete = (edit: MathInputEdit, latex: string, dependencies: readonly string[], label: string) =>
      ({ ok: true as const, edit, latex, dependencies, label });
    const call = /^([A-Za-z][A-Za-z0-9_]*)\s*\(/.exec(rhs.text);
    const command = call && GRAPH2D_MATH_INPUT_COMMANDS.find(item => item.name.toLowerCase() === call[1]!.toLowerCase());
    if (command && call) {
      const args = commandArguments(rhs, call[0].length - 1);
      if (args.length !== command.args.length) fail(`${command.name} expects ${command.args.length} argument(s).`, rhs);
      if (functionName && command.name !== "Derivative") fail("Use a name without (x) for this construction.", lhs!);
      if (label && occupied(label)) fail(`'${label}' is already in use.`, lhs!);
      let generated: string = command.name;
      for (let i = 2; !label && occupied(generated); i++) generated = `${command.name}_${i}`;
      const name = label ?? generated;
      const sourceIndex = command.args[0] === "point" ? 1 : 0;
      const source = resolveReference(functions, args[sourceIndex]!, "explicit function");
      const dependencies = [source.label];
      const constant = (arg: Fragment) => {
        const { ast } = parseExpression(arg, []);
        const evaluated = evaluateGraph2DExpression(ast, {});
        if (!evaluated.ok) return fail(evaluated.diagnostic.message, arg);
        return { value: evaluated.value, latex: latexExpression(ast.root, new Set()) };
      };
      const sourceName = latexName(args[sourceIndex]!.text);
      const prefix = label ? `${latexName(label)}${functionName ? "(x)" : ""} = ` : "";
      const construction = (object: Graph2DConstructionObject, formattedArgs: readonly string[]) =>
        complete({ construction: { ...object, label: name } },
          `${prefix}\\operatorname{${command.name}}\\left(${formattedArgs.join(", ")}\\right)`, dependencies, name);
      const style = { color: document.display.objects.find(item => item.objectId === source.id)?.color ?? "#2563eb",
        visible: true, lineWidth: 2, lineStyle: "solid" as const };
      switch (command.name) {
        case "Derivative":
          if (source.derivativeOrigin) fail("Choose the original function for Derivative.", args[0]!);
          return complete({ action: { type: "create-derivative-curve", sourceObjectId: source.id, label: name } },
            `${prefix}\\frac{\\mathrm{d}}{\\mathrm{d}x}\\left[${sourceName}(x)\\right]`, dependencies, name);
        case "Point": {
          const x = constant(args[1]!);
          if (x.value < source.domain.min || x.value > source.domain.max ||
              x.value === source.domain.min && !source.domain.includeMin ||
              x.value === source.domain.max && !source.domain.includeMax || Math.abs(x.value) > 1e12)
            fail("Choose a point within the function’s saved domain.", args[1]!);
          return construction(graph2DPointConstructionAt(document, source, { parameter: "x", value: x.value }, name),
            [sourceName, x.latex]);
        }
        case "Tangent":
        case "Normal":
        case "Curvature":
        case "OsculatingCircle": {
          const point = resolveReference(geometry.filter(item => item.kind === "point-on-curve"), args[0]!, "saved point");
          if (point.inputs[0]?.objectId !== source.id) fail("Choose the function that the point is on.", args[1]!);
          dependencies.unshift(point.label);
          const object = command.name === "Tangent" || command.name === "Normal"
            ? graph2DDerivedConstructionFromPoint(document, point.id, command.name === "Tangent" ? "tangent" : "normal")
            : command.name === "Curvature"
              ? graph2DCurvatureConstructionFromPoint(document, point.id)
              : graph2DOsculatingCircleConstructionFromPoint(document, point.id);
          return construction(object, [latexName(args[0]!.text), sourceName]);
        }
        case "Roots":
          return construction({ id: nextGraph2DConstructionId(document.source), kind: "root-set", label: name,
            inputs: [{ kind: "source", objectId: source.id }], anchor: null, style,
            requiredCapability: GRAPH2D_ROOT_SET_CONSTRUCTIONS_CAPABILITY }, [sourceName]);
        case "Integral": {
          const min = constant(args[1]!), max = constant(args[2]!);
          if (min.value < source.domain.min || min.value >= source.domain.max)
            fail("Choose a lower bound inside the function’s saved domain.", args[1]!);
          if (max.value <= min.value || max.value > source.domain.max || max.value - min.value > 1e6)
            fail("Choose a larger upper bound inside the function’s saved domain, at most 1e6 above the lower bound.", args[2]!);
          return construction({ id: nextGraph2DConstructionId(document.source), kind: "definite-integral", label: name,
            inputs: [{ kind: "source", objectId: source.id }], style, requiredCapability: GRAPH2D_INTEGRAL_CONSTRUCTIONS_CAPABILITY,
            anchor: { interval: { min: min.value, max: max.value }, mode: "signed", tolerance: 1e-6,
              maxEvaluations: GRAPH2D_MAX_CONSTRUCTION_EVALUATIONS } }, [sourceName, min.latex, max.latex]);
        }
      }
    }
    if (!label || !lhs) return fail("Start with an assignment such as f(x) = x^2, or enter a Graph command.", whole);
    const explicit = !!functionName || label === "y";
    const matches = objects.filter(item => item.label === label);
    const existing = matches[0];
    if (explicit && (matches.length > 1 || existing && existing.kind !== "explicit-cartesian" ||
        [...objects, ...geometry].some(item => item.id === label && item !== existing) ||
        variables.some(item => item.name === label) || geometry.some(item => item.label === label) ||
        scalars.includes(label) || GRAPH2D_FUNCTIONS.some(name => name === label) ||
        GRAPH2D_MATH_INPUT_COMMANDS.some(item => item.name.toLowerCase() === label.toLowerCase())))
      fail(`'${label}' is unavailable as a function name.`, lhs);
    if (!explicit && (!isGraph2DParameterName(label) || objects.some(item => item.label === label) ||
        geometry.some(item => item.label === label))) fail("Use an available lowercase parameter name.", lhs);
    const names = variables.map(item => item.name);
    const parsed = parseExpression(rhs, explicit ? ["x", ...names] : names);
    const symbols = new Set<string>();
    const formula = latexExpression(parsed.ast.root, symbols);
    const dependencies = names.filter(name => symbols.has(name));
    const latex = `${latexName(label)}${functionName ? "(x)" : ""} = ${formula}`;
    if (explicit) {
      if (existing?.kind === "explicit-cartesian" && existing.derivativeOrigin)
        fail("Edit the source function to update its linked derivative.", lhs);
      const style = document.display.objects.find(item => item.objectId === existing?.id);
      const draft = { label, expression: parsed.source,
        domain: existing?.kind === "explicit-cartesian" ? existing.domain : { min: -10, max: 10, includeMin: true, includeMax: true },
        style: style ? { color: style.color, visible: style.visible, lineWidth: style.lineWidth, lineStyle: style.lineStyle }
          : { color: "#2563eb", visible: true, lineWidth: 2, lineStyle: "solid" as const } };
      return complete({ action: existing ? { type: "edit", objectId: existing.id, draft } : { type: "create", draft } },
        latex, dependencies, label);
    }
    const parameter = variables.find(item => item.name === label);
    if (dependencies.length) {
      if (dependencies.includes(label)) fail("A parameter cannot depend on itself.", rhs);
      return complete({ action: { type: parameter ? "parameter-expression-configure" : "parameter-expression-create",
        name: label, expression: parsed.source } }, latex, dependencies, label);
    }
    const evaluated = evaluateGraph2DExpression(parsed.ast, {});
    if (!evaluated.ok) return fail(evaluated.diagnostic.message, rhs);
    const value = evaluated.value;
    const draft = defaultGraph2DParameterDraft({ name: label, value, control: parameter?.control });
    if (value < draft.min || value > draft.max) fail("The value is outside the parameter’s slider range.", rhs);
    return complete({ action: parameter ? { type: "parameter-configure", name: label, draft }
      : { type: "parameter-create", draft } }, latex, dependencies, label);
  } catch (error) {
    if (error instanceof MathInputError) return { ok: false, diagnostic: { message: error.message, span: error.span } };
    throw error;
  }
}

export function applyGraph2DMathInput(document: Graph2DDocument, input: string): Graph2DScene {
  const parsed = parseGraph2DMathInput(document, input);
  if (!parsed.ok) throw new TypeError(parsed.diagnostic.message);
  if ("action" in parsed.edit) return applyGraph2DAuthoring(document, parsed.edit.action);
  return { source: applyGraph2DConstructionAction(document.source, { type: "create", object: parsed.edit.construction }),
    display: document.display, selection: document.selection };
}
