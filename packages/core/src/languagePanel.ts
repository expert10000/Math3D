import { LanguageError, parseSessionProgram, type SyntaxNode as Node } from "./languageParser";
import { checkSlider, readSlider, sliderSpec, type SliderSpec } from "./languageSlider";
import { runGraphCommand } from "./nativeGraphCommands";

export type LocalValue = number | boolean;
export type PanelValues = Record<string, LocalValue>;
export type PanelNode =
  | { kind: "text"; text: string }
  | { kind: "Panel" | "Grid" | "Row" | "Column" | "Notebook"; children: PanelNode[] }
  | { kind: "Cell"; style: string; text: string }
  | { kind: "Slider"; spec: SliderSpec }
  | { kind: "Checkbox" | "InputField"; name: string }
  | { kind: "Button"; label: string; name: string; rhs: Node }
  | { kind: "Dynamic"; expression: Node }
  | { kind: "plot"; spec: SliderSpec };
export type PanelDescription = {
  kind: "Controls";
  source: string;
  initial: PanelValues;
  sliders: SliderSpec[];
  root: PanelNode;
  output?: Node;
};
export const panelHeads = [
  "DynamicModule",
  "Slider",
  "InputField",
  "Button",
  "Dynamic",
  "Checkbox",
  "Panel",
  "Row",
  "Column",
  "Grid",
  "Cell",
  "Notebook",
];
const unary = new Map<string, (v: number) => number>([
  ["Sin", Math.sin],
  ["Cos", Math.cos],
  ["Sqrt", Math.sqrt],
  ["Exp", Math.exp],
  ["Log", Math.log],
  ["Abs", Math.abs],
  ["Tan", Math.tan],
] as const);
function reject(n: Node, message: string): never {
  throw new LanguageError("LANG009", message, n.span);
}
function number(v: LocalValue): number {
  if (typeof v !== "number" || !Number.isFinite(v)) throw Error("Expected a finite real number.");
  return v;
}
export function localValue(n: Node, values: PanelValues): LocalValue {
  const [a, b] = n.args;
  const arg = (child: Node) => number(localValue(child, values));
  if (n.kind === "integer" || n.kind === "decimal") return number(Number(n.text));
  if (n.kind === "symbol") {
    if (n.text === "Pi") return Math.PI;
    if (n.text === "True" || n.text === "False") return n.text === "True";
    if (Object.hasOwn(values, n.text)) return values[n.text];
  }
  if (n.kind === "group") return localValue(a, values);
  if (n.kind === "unary") return n.text === "-" ? -arg(a) : arg(a);
  if (n.kind === "binary") {
    switch (n.text) {
      case "+":
        return number(arg(a) + arg(b));
      case "-":
        return number(arg(a) - arg(b));
      case "*":
        return number(arg(a) * arg(b));
      case "/":
        return number(arg(a) / arg(b));
      case "^":
        return number(arg(a) ** arg(b));
    }
  }
  if (n.kind === "call" && n.args.length === 1) {
    const f = unary.get(n.text);
    if (f) return number(f(arg(a)));
  }
  return reject(n, "Unsupported action or unbound local " + n.text);
}
export function checkValues(panel: PanelDescription, values: PanelValues) {
  if (!values || Object.keys(panel.initial).length !== Object.keys(values).length)
    throw Error("Local variables changed.");
  for (const [key, value] of Object.entries(panel.initial)) {
    if (!Object.hasOwn(values, key) || typeof values[key] !== typeof value)
      throw Error("Invalid local " + key);
    if (typeof value === "number") number(values[key]);
  }
  for (const spec of panel.sliders) checkSlider(spec, number(values[spec.variable]));
}
function list(n: Node) {
  if (n.kind !== "list") reject(n, "Expected a list");
  return n.args;
}
function string(n: Node) {
  if (n.kind !== "string") reject(n, "Expected a text label");
  return JSON.parse(n.text) as string;
}
function symbol(n: Node) {
  if (
    n.kind !== "symbol" ||
    !/^[a-z][A-Za-z0-9]{0,62}$/.test(n.text) ||
    Object.hasOwn(Object.prototype, n.text) ||
    n.text === "prototype"
  )
    reject(n, "Expected a private lowercase variable");
  return n.text;
}
export function describePanel(source: string): PanelDescription {
  const parsed = parseSessionProgram(source);
  const args = parsed.root.args,
    top = args.at(-1)!;
  const initial: PanelValues = {},
    sliders: SliderSpec[] = [];
  const base = { kind: "Controls" as const, source, initial, sliders };
  const tokens = (n: Node) =>
    parsed.tokens.filter((t) => t.start >= n.span.start && t.end <= n.span.end).map((t) => t.text);
  function define(n: Node) {
    if (n.kind !== "binary" || n.text !== "=") reject(n, "Only private initial values may precede a panel");
    const name = symbol(n.args[0]);
    if (Object.hasOwn(initial, name)) reject(n, "Duplicate local " + name);
    initial[name] = localValue(n.args[1], initial);
  }
  function control(n: Node): PanelNode {
    const [a, b] = n.args;
    if (n.kind === "string") return { kind: "text", text: string(n) };
    if (n.kind !== "call" || unary.has(n.text)) {
      localValue(n, initial);
      return { kind: "Dynamic", expression: n };
    }
    const kind = n.text;
    const arity = (count: number) => {
      if (n.args.length !== count) reject(n, "Unexpected arguments for " + kind);
    };
    if (kind === "Panel") {
      arity(1);
      return { kind, children: [control(a)] };
    }
    if (kind === "Cell") {
      arity(2);
      return { kind, text: string(a), style: string(b) };
    }
    if (kind === "Grid" || kind === "Column" || kind === "Row" || kind === "Notebook") {
      arity(1);
      const rows = list(a);
      if (kind === "Notebook" && rows.some((r) => r.text !== "Cell")) reject(n, "Expected inert Cells");
      return {
        kind,
        children:
          kind === "Grid"
            ? rows.map((row) => ({ kind: "Row", children: list(row).map(control) }))
            : rows.map(control),
      };
    }
    if (kind === "Dynamic") {
      arity(1);
      localValue(a, initial);
      return { kind, expression: a };
    }
    if (kind === "Button") {
      arity(2);
      if (b.kind !== "binary" || b.text !== "=") reject(b, "Expected one held local assignment");
      const name = symbol(b.args[0]),
        rhs = b.args[1];
      // Validate held syntax without evaluating the action or writing local state.
      function validate(x: Node) {
        if (
          x.kind === "symbol" &&
          (Object.hasOwn(initial, x.text) || ["Pi", "True", "False"].includes(x.text))
        )
          return;
        if (x.kind === "decimal" || x.kind === "integer") return;
        if (
          x.kind === "group" ||
          x.kind === "unary" ||
          (x.kind === "binary" && ["+", "-", "*", "/", "^"].includes(x.text)) ||
          (x.kind === "call" && unary.has(x.text) && x.args.length === 1)
        ) {
          x.args.forEach(validate);
          return;
        }
        reject(x, "Unsupported held action " + x.text);
      }
      if (!Object.hasOwn(initial, name)) reject(b, "Button must write a local");
      validate(rhs);
      return { kind, label: string(a), name, rhs };
    }
    if (!["Slider", "InputField", "Checkbox"].includes(kind)) reject(n, "Unsupported control " + kind);
    arity(kind === "InputField" || (kind === "Slider" && b) ? 2 : 1);
    if (a.kind !== "call" || a.text !== "Dynamic" || a.args.length !== 1)
      reject(a, "Expected Dynamic[local]");
    const name = symbol(a.args[0]);
    if (typeof initial[name] !== (kind === "Checkbox" ? "boolean" : "number"))
      reject(a, "Missing or incompatible local " + name);
    if (kind === "Checkbox") return { kind, name };
    if (kind === "InputField") {
      if (b.kind !== "symbol" || b.text !== "Number") reject(b, "Only Number input is supported");
      return { kind, name };
    }
    const bounds = b ? list(b).map((x) => number(localValue(x, {}))) : [0, 1];
    if (bounds.length < 2 || bounds.length > 3) reject(n, "Expected {min,max,step}");
    const spec = sliderSpec(name, bounds[0], bounds[1], bounds[2], number(initial[name]));
    sliders.push(spec);
    return { kind: "Slider", spec };
  }
  if (top.kind !== "call" || parsed.suppressed) reject(top, "Expected a visible panel");
  if (top.text === "Manipulate") {
    if (args.length !== 1 || top.args.length !== 2) reject(top, "Use a single local Manipulate");
    const [body, range] = top.args;
    const spec = readSlider(tokens(range));
    initial[spec.variable] = spec.initial;
    sliders.push(spec);
    if (body.kind === "call" && ["Plot", "ParametricPlot", "Show"].includes(body.text)) {
      runGraphCommand(source);
      return { ...base, root: { kind: "plot", spec } };
    }
    number(localValue(body, initial));
    return {
      ...base,
      output: body,
      root: {
        kind: "Column",
        children: [
          { kind: "Slider", spec },
          { kind: "Dynamic", expression: body },
        ],
      },
    };
  }
  args.slice(0, -1).forEach(define);
  let content = top;
  if (top.text === "DynamicModule") {
    if (top.args.length !== 2) reject(top, "Expected local declarations and content");
    list(top.args[0]).forEach(define);
    content = top.args[1];
  }
  const root = control(content);
  return { ...base, root };
}
