import { LanguageError, parseLanguage, type SyntaxNode } from "./languageParser";
import { readPattern, localName } from "./languagePatterns";
import { exactCommandValue, type NativeSymbolicValue } from "./nativeSymbolicCommands";

export type ScientificValue = {
  kind: "Scientific";
  head: string;
  display: string;
  precision: "exact" | "binary64" | "held";
  data: unknown;
  evidence?: Record<string, unknown>;
};
export type FunctionDefinition = { name: string; type?: string; body: SyntaxNode; display: string };
type Term = { display: string; head: string; items?: Term[] };
type Scope = Map<string, Term>;
const canonical = new Map(
  Object.entries({
    "+": "Plus",
    "*": "Times",
    "^": "Power",
    "/": "Divide",
    "-": "Subtract",
    "->": "Rule",
    ":>": "RuleDelayed",
  }),
);
function held(n: SyntaxNode): string {
  if (n.kind === "group") return held(n.args[0]);
  if (!n.args.length && n.kind !== "call" && n.kind !== "list") return n.text;
  const name = n.kind === "binary" ? (canonical.get(n.text) ?? n.text) : n.text;
  return name + "[" + n.args.map(held).join(",") + "]";
}
const list = (items: Term[]): Term => ({
  head: "List",
  items,
  display: "{" + items.map((i) => i.display).join(",") + "}",
});
const atom = (display: string, head = "Symbol"): Term => ({ head, display });
const integer = (n: number) => atom(String(n), "Integer");
const parse = (s: string) => parseLanguage(s).root.args[0];
export const delayedRule = (n: SyntaxNode) => n.text === ":>" || n.text === "RuleDelayed";
const heads = new Set([
  "Part",
  "Clear",
  "Head",
  "Hold",
  "Table",
  "Map",
  "Module",
  "Length",
  "Range",
  "Total",
  "Sum",
  "Pattern",
  "Blank",
  "SetDelayed",
  ":=",
  ":>",
  "RuleDelayed",
]);
export function languageValues(
  defs: Map<string, string>,
  functions: Map<string, FunctionDefinition>,
  signal?: AbortSignal,
  maxWork = 2048,
) {
  let work = 0,
    bytes = 0;
  const cleared = new Set<string>();
  const uses = (n: SyntaxNode): boolean =>
    heads.has(n.text) ||
    (n.kind === "call" && functions.has(n.text)) ||
    (n.kind === "symbol" && (cleared.has(n.text) || defs.get(n.text)?.startsWith("{") === true)) ||
    n.args.some(uses);
  function checked(n: SyntaxNode, t: Term) {
    bytes += t.display.length * 2;
    if (t.display.length > 4096 || bytes > 262144)
      throw new LanguageError("LANG010", "Value budget exceeded", n.span);
    return t;
  }
  function evaluate(n: SyntaxNode, scope: Scope = new Map(), depth = 0): Term {
    if (++work > maxWork || signal?.aborted || depth > 48)
      throw new LanguageError("LANG010", "Iteration or recursion budget exceeded", n.span);
    const visit = (arg: SyntaxNode, env = scope): Term => evaluate(arg, env, depth + 1);
    const [a, b] = n.args;
    const exact = (text: string): Term => {
      const v = exactCommandValue(text, "Expression", true);
      const k = v.expression.root.kind;
      return checked(
        n,
        atom(
          v.display,
          k === "integer"
            ? "Integer"
            : k === "rational"
              ? "Rational"
              : k === "symbol"
                ? "Symbol"
                : "Expression",
        ),
      );
    };
    const sequence = (t: Term) => {
      if (!t.items) throw Error("Expected a list");
      return t.items;
    };
    function index(i: SyntaxNode) {
      const t = visit(i),
        v = Number(t.display);
      if (t.head !== "Integer" || !Number.isSafeInteger(v)) throw Error("Expected a safe integer");
      return v;
    }
    function bounded(lo: number, hi: number, fn: (v: number) => Term) {
      if (hi - lo >= 128) throw new LanguageError("LANG010", "Use at most 128 elements", n.span);
      return Array.from({ length: Math.max(0, hi - lo + 1) }, (_, i) => fn(lo + i));
    }
    function apply(name: string, arg: Term): Term {
      const fn = functions.get(name);
      if (fn) {
        if (fn.type && fn.type !== arg.head) throw Error("Argument does not match " + fn.type);
        return visit(fn.body, new Map([[fn.name, arg]]));
      }
      if (name === "Abs" && ["Integer", "Rational"].includes(arg.head))
        return exact(arg.display.replace(/^-/, ""));
      return exact(name + "[" + arg.display + "]");
    }
    const total = (items: Term[]) =>
      items.reduce((sum, t) => exact("(" + sum.display + ")+(" + t.display + ")"), integer(0));
    if (n.kind === "symbol") {
      const value = scope.get(n.text);
      if (value) return checked(n, value);
      const saved = defs.get(n.text);
      if (saved === undefined) return atom(n.text);
      if (saved.startsWith("{")) return visit(parse(saved), new Map());
      return exact(saved);
    }
    if (n.kind === "group") return visit(a);
    if (n.kind === "list") return checked(n, list(n.args.map((c) => visit(c))));
    if (n.kind === "integer") return exact(n.text);
    switch (n.text) {
      case "Module": {
        const env = new Map(scope);
        for (const binding of a.args) env.set(binding.args[0].text, visit(binding.args[1]));
        return visit(b, env);
      }
      case "Map": {
        if (a.kind !== "symbol" || !(functions.has(a.text) || a.text === "Abs"))
          throw Error("Map expects Abs or a defined function");
        return checked(n, list(sequence(visit(b)).map((t) => apply(a.text, t))));
      }
      case "ReplaceAll":
      case "/.": {
        const [p, rhs] = b.args;
        const pat = readPattern(p);
        if (!pat) throw Error("Use a delayed blank rule on lists");
        const replace = (t: Term): Term => {
          if (pat.type && t.head !== pat.type) return t.items ? checked(n, list(t.items.map(replace))) : t;
          const env = new Map(scope);
          if (pat.name) env.set(pat.name, t);
          return visit(rhs, env);
        };
        return replace(visit(a));
      }
      case "Range":
        return checked(n, list(bounded(1, index(a), integer)));
      case "Sum":
      case "Table": {
        if (b.kind !== "list" || b.args.length !== 3 || !localName(b.args[0]))
          throw Error("Use {i,start,end}");
        const [v, start, end] = b.args;
        const values = bounded(index(start), index(end), (i) =>
          visit(a, new Map(scope).set(v.text, integer(i))),
        );
        return n.text === "Sum" ? total(values) : checked(n, list(values));
      }
      case "Length":
        return integer(sequence(visit(a)).length);
      case "Head":
        return atom(visit(a).head);
      case "Total":
        return total(sequence(visit(a)));
      case "Part": {
        const result = sequence(visit(a))[index(b) - 1];
        if (!result) throw new LanguageError("LANG005", "Part index out of bounds", n.span);
        return result;
      }
    }
    if (n.kind === "unary") return exact(n.text + "(" + visit(a).display + ")");
    if (n.kind === "binary")
      return exact("(" + visit(a).display + ")" + n.text + "(" + visit(b).display + ")");
    if (n.kind === "call" && n.args.length === 1) return apply(n.text, visit(a));
    if (n.kind === "call" && ["Rational", "Plus", "Times", "Power"].includes(n.text))
      return exact(n.text + "[" + n.args.map((c) => visit(c).display).join(",") + "]");
    throw new LanguageError("LANG004", "Unsupported expression in bounded evaluation", n.span);
  }
  function reserve(name: string, display: string, n: SyntaxNode) {
    if (
      display.length > 1024 ||
      (!defs.has(name) && !functions.has(name) && defs.size + functions.size >= 64)
    )
      throw new LanguageError("LANG010", "Definition limit exceeded", n.span);
    defs.delete(name);
    functions.delete(name);
    cleared.delete(name);
  }
  function run(n: SyntaxNode): ScientificValue | NativeSymbolicValue {
    const [a, b] = n.args;
    const result = (
      head: string,
      display: string,
      data: unknown = display,
      precision: ScientificValue["precision"] = "exact",
    ): ScientificValue => ({ kind: "Scientific", head, display, data, precision });
    if (n.text === "Hold" || delayedRule(n) || ["Pattern", "Blank"].includes(n.text))
      return result(n.text === ":>" ? "RuleDelayed" : n.text, held(n), n, "held");
    if (n.text === "Clear") {
      defs.delete(a.text);
      functions.delete(a.text);
      cleared.add(a.text);
      return result("Symbol", "Null");
    }
    const assignment = ["Set", "SetDelayed", "=", ":="].includes(n.text);
    if (assignment && a.kind === "call") {
      const { name, type } = readPattern(a.args[0])!;
      const delayed = n.text === "SetDelayed" || n.text === ":=";
      const snapshot = delayed ? undefined : evaluate(b, new Map([[name!, atom("x")]]));
      const body = snapshot ? parse(snapshot.display) : b;
      const display = held(a) + (delayed ? ":=" : "=") + (snapshot?.display ?? held(b));
      reserve(a.text, display, n);
      functions.set(a.text, { name: snapshot ? "x" : name!, type, body, display });
      return result("Symbol", snapshot?.display ?? "Null");
    }
    const t = evaluate(assignment ? b : n);
    if (assignment) {
      if (t.items && /[a-z]/.test(t.display)) throw Error("Store closed lists only");
      reserve(a.text, t.display, n);
      defs.set(a.text, t.display);
    }
    const data = (v: Term): unknown => (v.items ? v.items.map(data) : v.display);
    if (t.items || t.head === "Symbol") return result(t.head, t.display, data(t));
    return exactCommandValue(t.display, n.text, true);
  }
  return { uses, run, evaluate, reserve };
}
