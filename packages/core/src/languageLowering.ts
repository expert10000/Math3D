import {
  validateMathematicalAst,
  type MathematicalAst,
  type MathematicalNode,
  type MathematicalSymbol,
  type MathematicalFunction,
} from "./mathematicalAst";
import {
  makeExactInteger,
  addExact,
  subtractExact,
  multiplyExact,
  divideExact,
  powerExact,
  negateExact,
  type MathematicalExactValue,
} from "./mathematicalExactArithmetic";
import { createMathematicalAssumptions, type MathematicalPredicate } from "./mathematicalAssumptions";
import { parseLanguage, LanguageError, type SyntaxNode, type LanguageSpan } from "./languageParser";

type Unit = Readonly<{ symbolId: string; unit: string }>;
export type LanguageEnvironment = {
  symbols?: readonly MathematicalSymbol[];
  assumptions?: readonly MathematicalPredicate[];
  units?: readonly Unit[];
};
const exact = (n: MathematicalNode): n is MathematicalExactValue =>
  n.kind === "integer" || n.kind === "rational";
function canonical(n: MathematicalExactValue) {
  return n.kind === "rational" && n.denominator === "1" ? makeExactInteger(n.numerator) : n;
}
const unary = new Map<string, MathematicalFunction>([
  ["Sin", "sin"],
  ["Cos", "cos"],
  ["Tan", "tan"],
  ["Cosh", "cosh"],
  ["Sinh", "sinh"],
  ["Abs", "abs"],
  ["Log", "ln"],
  ["Exp", "exp"],
  ["Sqrt", "sqrt"],
]);
function binary(op: string, a: MathematicalNode, b: MathematicalNode, n: SyntaxNode): MathematicalNode {
  if (exact(a) && exact(b)) {
    const arithmetic = new Map([
      ["+", addExact],
      ["-", subtractExact],
      ["*", multiplyExact],
      ["/", divideExact],
      ["^", powerExact],
    ]);
    const f = arithmetic.get(op);
    if (f && (op !== "^" || b.kind === "integer")) return canonical(f(a, b));
  }
  switch (op) {
    case "+":
      return { kind: "add", args: [a, b] };
    case "-":
      return { kind: "add", args: [a, { kind: "negate", operand: b }] };
    case "*":
      return { kind: "multiply", args: [a, b] };
    case "/":
      return { kind: "divide", numerator: a, denominator: b };
    case "^":
      return { kind: "power", base: a, exponent: b };
    case "==":
      return { kind: "equation", left: a, right: b };
    default:
      throw new LanguageError("LANG004", "Unsupported scalar operator " + op, n.span);
  }
}
function dimensions(n: MathematicalNode, span: LanguageSpan): number[] {
  if (n.kind !== "list") return [];
  const rows = n.args.map((x) => dimensions(x, span));
  if (rows.some((r) => r.join() !== rows[0].join())) throw new LanguageError("LANG005", "Ragged list", span);
  return [n.args.length, ...(rows[0] ?? [])];
}
function dataRecord(value: object, fields: string[]) {
  if (!value || ![null, Object.prototype].includes(Object.getPrototypeOf(value)))
    throw TypeError("Invalid environment prototype");
  for (const key of Reflect.ownKeys(value)) {
    const d = Object.getOwnPropertyDescriptor(value, key)!;
    if (typeof key !== "string" || !fields.includes(key) || !d.enumerable || !("value" in d))
      throw TypeError("Invalid environment field");
  }
}
/** Validated portable v1 payloads. Scope facts and unit annotations live outside the wire schema. */
export function lowerLanguage(source: string, env: LanguageEnvironment = {}) {
  const { root } = parseLanguage(source);
  dataRecord(env, ["symbols", "units", "assumptions"]);
  if (env.units !== undefined) {
    const a = env.units;
    if (
      !Array.isArray(a) ||
      Object.getPrototypeOf(a) !== Array.prototype ||
      a.length > 128 ||
      Reflect.ownKeys(a).length !== a.length + 1
    )
      throw TypeError("Invalid units");
    for (let i = 0; i < a.length; i++) {
      const d = Object.getOwnPropertyDescriptor(a, i);
      if (!d?.enumerable || !("value" in d)) throw TypeError("Invalid unit descriptor");
      dataRecord(d.value, ["symbolId", "unit"]);
    }
  }
  const base = validateMathematicalAst({
    schemaVersion: 1,
    symbols: env.symbols ?? [],
    root: makeExactInteger("0"),
  });
  const outer = createMathematicalAssumptions(base, env.assumptions ?? []);
  const units = (env.units ?? []).map((u) => {
    if (
      !base.symbols.some((s) => s.id === u.symbolId) ||
      typeof u.unit !== "string" ||
      !u.unit.trim() ||
      u.unit.length > 64
    )
      throw Error("Invalid unit annotation");
    return Object.freeze({ symbolId: u.symbolId, unit: u.unit });
  });
  function math(node: SyntaxNode, locals: MathematicalSymbol[] = []) {
    const names = new Map(base.symbols.map((s) => [s.name, s]));
    const ids = new Set(base.symbols.map((s) => s.id));
    for (const local of locals) {
      names.set(local.name, local);
      ids.add(local.id);
    }
    const map: { span: LanguageSpan; value: MathematicalNode }[] = [];
    let approximate = false;
    function convert(n: SyntaxNode): MathematicalNode {
      const value = visit(n);
      map.push({ span: n.span, value });
      return value;
    }
    function visit(n: SyntaxNode): MathematicalNode {
      const [a, b] = n.args;
      switch (n.kind) {
        case "group":
          return convert(a);
        case "integer":
          return makeExactInteger(n.text.replace(/^0+(?=\d)/, ""));
        case "decimal": {
          approximate = true;
          const [whole, fraction] = n.text.split(".");
          const tail = fraction.replace(/0+$/, "");
          return {
            kind: "decimal",
            value: (whole.replace(/^0+(?=\d)/, "") || "0") + (tail ? "." + tail : ""),
          };
        }
        case "symbol": {
          if (n.text === "Pi" || n.text === "E" || n.text === "I")
            return { kind: "constant", name: n.text === "Pi" ? "pi" : n.text === "E" ? "e" : "i" };
          if (!names.has(n.text)) {
            let id = n.text;
            while (ids.has(id)) id += "0";
            ids.add(id);
            names.set(n.text, { name: n.text, id });
          }
          return { kind: "symbol", id: names.get(n.text)!.id };
        }
        case "list":
          return { kind: "list", args: n.args.map(convert) };
        case "unary": {
          const value = convert(a);
          return n.text === "+"
            ? value
            : exact(value)
              ? negateExact(value)
              : { kind: "negate", operand: value };
        }
        case "binary":
          return binary(n.text, convert(a), convert(b), n);
        case "call": {
          const name = unary.get(n.text);
          if (name && n.args.length === 1) return { kind: "call", name, args: [convert(a)] };
          if (n.text === "List") return { kind: "list", args: n.args.map(convert) };
          if (n.text === "Rational" && n.args.length === 2) {
            const l = convert(a),
              r = convert(b);
            if (l.kind !== "integer" || r.kind !== "integer")
              throw new LanguageError("LANG005", "Rational needs integers", n.span);
            return canonical(divideExact(l, r));
          }
          const op = new Map([
            ["Plus", "+"],
            ["Times", "*"],
            ["Power", "^"],
          ]).get(n.text);
          if (op && n.args.length === 2) return binary(op, convert(a), convert(b), n);
          if (op || name || n.text === "Rational")
            throw new LanguageError("LANG002", "Wrong arity for " + n.text, n.span);
        }
      }
      throw new LanguageError("LANG004", "Expected mathematical value", n.span);
    }
    const value = convert(node);
    const ast: MathematicalAst = validateMathematicalAst({
      schemaVersion: 1,
      symbols: [...names.values()],
      root: value,
    });
    const visible = (id: string) => ast.symbols.some((s) => s.id === id);
    const context = createMathematicalAssumptions(
      ast,
      outer.assumptions.filter((p) => visible(p.symbolId)),
    );
    return {
      kind: "math" as const,
      ast,
      context,
      units: units.filter((u) => visible(u.symbolId)),
      shape: dimensions(value, node.span),
      approximate,
      map,
    };
  }
  function lower(n: SyntaxNode) {
    const [first, second] = n.args;
    if (n.kind === "binary" && n.text === "->")
      return { kind: "rule" as const, left: math(first), right: math(second) };
    if (
      n.kind === "call" &&
      ["D", "ArcLength", "FrenetSerretSystem", "M3DTraversalLength", "Plot", "PolarPlot", "ContourPlot", "Integrate", "ParametricPlot", "Plot3D", "ParametricPlot3D"].includes(n.text)
    ) {
      const iterators = n.args.slice(1);
      if (iterators.length !== (n.text==="ContourPlot" || n.text.endsWith("Plot3D") && !(n.text==="ParametricPlot3D"&&iterators.length===1) ? 2 : 1))
        throw new LanguageError("LANG002", "Wrong binder count", n.span);
      const locals: MathematicalSymbol[] = [];
      const bounds = iterators.map((iter) => {
        const [variable, ...limits] = iter.kind === "list" ? iter.args : [iter];
        if (
          variable?.kind !== "symbol" ||
          ["Pi", "I", "E"].includes(variable.text) ||
          locals.some((s) => s.name === variable.text)
        )
          throw new LanguageError("LANG005", "Invalid local variable", iter.span);
        if (
          n.text === "D"
            ? iter.kind === "list" &&
              (limits.length !== 1 || limits[0].kind !== "integer" || !/^[1-4]$/.test(limits[0].text))
            : !((n.text === "Integrate" || n.text==="FrenetSerretSystem") && iter.kind === "symbol") && limits.length !== 2
        )
          throw new LanguageError("LANG005", "Invalid iterator", iter.span);
        let id = "local" + variable.span.start;
        while (base.symbols.some((s) => s.id === id) || locals.some((s) => s.id === id)) id += "0";
        locals.push({ name: variable.text, id });
        return limits.map((t) => math(t));
      });
      const body = math(first, locals);
      const size = n.text === "ParametricPlot" ? 2 : n.text === "ParametricPlot3D" ? 3 : undefined;
      const study=["ArcLength","FrenetSerretSystem","M3DTraversalLength"].includes(n.text);
      const curves = study ? body.shape.length===1 && [2,3].includes(body.shape[0]) : n.text === "Plot" && body.shape.length === 1 && body.shape[0] > 0 && body.shape[0] <= 12;
      if (!curves && (study || (size ? body.shape.join() !== String(size) : body.shape.length)))
        throw new LanguageError("LANG005", "Wrong expression shape", first.span);
      return { kind: "held" as const, head: n.text, locals, bounds, body };
    }
    if (n.kind === "call" && ["Graphics", "Graphics3D"].includes(n.text)) {
      if (n.args.length !== 1) throw new LanguageError("LANG002", "Expected graphics body", n.span);
      const dimension = n.text === "Graphics" ? 2 : 3;
      const objects = (first.kind === "list" ? first.args : [first]).map((item) => {
        if (
          item.kind !== "call" ||
          !["Point", "Line", "Polygon"].includes(item.text) ||
          item.args.length !== 1
        )
          throw new LanguageError("LANG005", "Expected a coordinate primitive", item.span);
        const coordinates = math(item.args[0]);
        const shape = coordinates.shape;
        if (
          shape.at(-1) !== dimension ||
          shape.length !== (item.text === "Point" ? 1 : 2) ||
          shape[0] < (item.text === "Polygon" ? 3 : item.text === "Line" ? 2 : 1)
        )
          throw new LanguageError("LANG005", "Wrong graphics dimensions", item.span);
        return { head: item.text, coordinates };
      });
      return { kind: "graphics" as const, dimension, objects };
    }
    return math(n);
  }
  return root.args.map(lower);
}
