import { scienceCommand, scienceCommands } from "./languageScience";
import { studyCommands, surfaceStudy } from "./languageSurfaceStudy";
import { rhStudyCommand, rhStudyCommands } from "./languageRHStudy";
import { matrixCommand } from "./languageMatrices";
import { calculus } from "./languageCalculus";
import { algebra } from "./languageAlgebra";
import { delayedRule, languageValues, type ScientificValue, type FunctionDefinition } from "./languageValues";
import type { PanelDescription } from "./languagePanel";
import { lowerGeometryCommand, isSceneHead, type GeometryIntent, type LanguageBox } from "./languageGeometry";
import { LanguageError, parseLanguage, parseSessionProgram, type SyntaxNode } from "./languageParser";
import { planLanguage, type LanguagePolicy } from "./languagePlan";
import { runStandaloneCommand } from "./nativeStandalone";
import { exactCommandValue, runSymbolicCommand, type NativeSymbolicValue } from "./nativeSymbolicCommands";
import { runGraphCommand, type NativeGraphPlot } from "./nativeGraphCommands";
import { constant } from "./nativePlotSyntax";
import type { NativeCommandContext } from "./nativeNumericCommands";

type Value =
  | ScientificValue
  | PanelDescription
  | LanguageBox
  | undefined
  | ReturnType<typeof runStandaloneCommand>
  | { kind: "Rule"; display: string };
type Binding = { name: string; display: string };
type SessionPolicy = Pick<
  LanguagePolicy,
  "limits" | "signal" | "generation" | "currentGeneration" | "expectedRevision" | "currentRevision"
> & {onDispatch?:(handler:string)=>void};
const isSet = (n: SyntaxNode) =>
  (n.kind === "binary" && n.text === "=") || (n.kind === "call" && n.text === "Set");
const isReplace = (n: SyntaxNode) =>
  (n.kind === "binary" && n.text === "/.") || (n.kind === "call" && n.text === "ReplaceAll");
const isRule = (n: SyntaxNode) =>
  (n.kind === "binary" && n.text === "->") || (n.kind === "call" && n.text === "Rule");

const isCalculation = (n: SyntaxNode) =>
  isReplace(n) || (n.kind === "call" && ["D", "Integrate", "Factor", "Expand"].includes(n.text));

// Only replace symbol leaves. Parentheses protect negative values, powers and
// implicit products. A replacement's RHS is inserted once, never visited again.
function render(
  n: SyntaxNode,
  resolve: (name: string) => string | undefined,
  evaluate?: (node: SyntaxNode) => NativeSymbolicValue,
): string {
  if (evaluate && isCalculation(n)) return "(" + evaluate(n).display + ")";
  const part = (child: SyntaxNode) => render(child, resolve, evaluate);
  const [a, b] = n.args;
  switch (n.kind) {
    case "symbol": {
      const bound = resolve(n.text);
      return bound === undefined ? n.text : "(" + bound + ")";
    }
    case "call":
      return n.text + "[" + n.args.map(part).join(",") + "]";
    case "list":
      return "{" + n.args.map(part).join(",") + "}";
    case "binary":
      return "(" + part(a) + n.text + part(b) + ")";
    case "group":
      return "(" + part(a) + ")";
    case "unary":
      return "(" + n.text + part(a) + ")";
    default:
      return n.text;
  }
}

/** Each owner keeps a separate session. Only a successful program publishes
 * definitions. Receipts contain snapshots, never references to live bindings. */
export function createLanguageSession() {
  return sessionFrom(new Map<string, string>());
}
function sessionFrom(definitions: Map<string, string>, stored = new Map<string, FunctionDefinition>()) {
  function run(source: string, policy: SessionPolicy = {}) {
    const started=Date.now();
    const plan = planLanguage(source, policy, stored.keys());
    const error = plan.diagnostics[0];
    if (error)
      throw new LanguageError(error.code, error.message.replace(/^LANG\d+ at \d+:\d+ · /, ""), error.span);
    const { root, suppressed } = parseSessionProgram(source);
    function checkpoint(n:SyntaxNode){
      if(policy.signal?.aborted||Date.now()-started>plan.limits.ms)
        throw new LanguageError("LANG010","Cancelled or elapsed time limit",n.span);
      if(policy.currentGeneration&&policy.currentGeneration()!==plan.generation)
        throw new LanguageError("LANG008","Stale generation",n.span);
    }
    const next = new Map(definitions);
    const functions = new Map(stored);
    const values = languageValues(next, functions, policy.signal, policy.limits?.work);
    const lookup = (name: string) => next.get(name);
    const raw = (n: SyntaxNode) => source.slice(n.span.start, n.span.end);
    function expanded(n: SyntaxNode, local = false) {
      return values.evaluate(n, local ? new Map([["x", { head: "Symbol", display: "x" }]]) : undefined)
        .display;
    }
    function scalar(n: SyntaxNode, local = false): NativeSymbolicValue {
      const [a, b] = n.args;
      const resolve = (name: string) => (local && name === "x" ? undefined : lookup(name));
      if (n.kind === "group") return scalar(a, local);
      if (isReplace(n)) {
        const body = scalar(a, true),
          rhs = scalar(b.args[1], local);
        const expression = parseLanguage(body.display).root.args[0];
        const text = render(expression, (name) => (name === "x" ? rhs.display : undefined));
        const result = exactCommandValue(text, "ReplaceAll", true);
        return {
          ...result,
          source: raw(n),
          rules: ["single replacement x → " + rhs.display, ...result.rules],
        };
      }
      if (n.kind === "call" && n.text === "D") {
        const body = scalar(a, true);
        policy.onDispatch?.("runSymbolicCommand.D");
        return runSymbolicCommand("D[" + body.display + "," + render(b, () => undefined) + "]");
      }
      if (n.kind === "call" && ["Integrate", "Expand", "Factor"].includes(n.text)) {
        const body = scalar(a, true);
        return runSymbolicCommand(n.text + "[" + body.display + (b ? "," + raw(b) : "") + "]");
      }
      if (values.uses(n)) return exactCommandValue(expanded(n, local), "Expression", true);
      const text = render(n, resolve, (child) => scalar(child, local));
      return exactCommandValue(text, "Expression", true);
    }
    function coordinate(arg: SyntaxNode) {
      const text = values.uses(arg) ? expanded(arg) : render(arg, lookup, (child) => scalar(child));
      return constant(parseLanguage(text).tokens.map((t) => t.text));
    }
    function plot(n: SyntaxNode): NativeGraphPlot {
      const [body, range, ...options] = n.args;
      if (range.kind !== "list" || range.args.length !== 3) throw Error("Use {variable,min,max}.");
      const [variable, min, max] = range.args;
      const resolve = (name: string) => (name === variable.text ? undefined : lookup(name));
      const curve = (arg: SyntaxNode) =>
        values.uses(arg) ? expanded(arg, true) : render(arg, resolve, (child) => scalar(child, true));
      const plotSource =
        "Plot[" +
        curve(body) +
        ",{" +
        variable.text +
        "," +
        render(min, lookup) +
        "," +
        render(max, lookup) +
        "}]";
      const graph = runGraphCommand(plotSource);
      graph.source = raw(n);
      for (const option of options) {
        const [key, value] = option.args;
        if (key.text === "PlotPoints") graph.plotPoints = Number(value.text);
        else {
          const [lo, hi] = value.args.map(coordinate);
          if (!(lo < hi && Number.isFinite(hi - lo))) throw Error("Use increasing finite PlotRange bounds.");
          graph.plotRange = [lo, hi];
        }
      }
      return graph;
    }
    let studyCount = 0;
    const effects: GeometryIntent[] = [];
    function evaluate(n: SyntaxNode): Value {
      policy.onDispatch?.("languageSession.evaluate");
      if(n.kind==="binary"&&(n.text==="=="||n.text===">")&&n.args.every(a=>a.kind==="integer")){
        const [a,b]=n.args.map(arg=>BigInt(arg.text));
        const data=n.text==="=="?a===b:a>b;
        return {kind:"Scientific",head:"Boolean",display:data?"True":"False",data,precision:"exact"};
      }
      if (isSet(n) && n.args[0]?.kind==="symbol" && n.args[1]?.kind==="call" && n.args[1].text==="M3DPlaneSection") {
        const [name, rhs] = n.args;
        const result = evaluate(rhs);
        const recipe = raw(rhs).replace(/^M3DPlaneSection\s*\[/,"M3DPlaneSection[");
        values.reserve(name.text,recipe,name);
        next.set(name.text,recipe);
        return result;
      }
      if (n.kind === "call" && (n.text === "M3DBox" || isSceneHead(n.text))) {
        const command = lowerGeometryCommand(n, coordinate);
        if (command.kind === "M3DBox") return command;
        effects.push(command);
        return;
      }
      if (n.kind === "call" && n.text === "Plot") return plot(n);
      if (n.kind === "call" && ["Circle", "Point", "Line", "Polygon"].includes(n.text)) {
        if (
          n.text === "Circle" ||
          (n.args[0].args.length === 2 && n.args[0].args[0]?.kind !== "list") ||
          n.args[0].args[0]?.args.length === 2
        )
          return { ...runGraphCommand("Graphics[" + raw(n) + "]"), source: raw(n) };
      }
      if (n.kind === "call" && ["RGBColor", "Opacity"].includes(n.text)) {
        const data = n.args.map(coordinate);
        if (data.some((c) => !(c >= 0 && c <= 1))) throw Error("Expected color and opacity in [0,1]");
        return { kind: "Scientific", head: n.text, display: raw(n), data, precision: "binary64" };
      }
      if (n.kind === "call" && scienceCommands.has(n.text)) {
        if (++studyCount > 3) throw new LanguageError("LANG010", "Use at most three studies per program", n.span);
        const ref = n.args[0];
        if (["M3DSectionArea","M3DSectionLength","M3DSectionContours"].includes(n.text) && ref?.kind==="symbol") {
          const recipe = next.get(ref.text);
          if (!recipe?.startsWith("M3DPlaneSection[")) throw Error("Expected a saved plane section");
          return scienceCommand(n.text+"["+recipe+"]", policy.signal);
        }
        return scienceCommand(raw(n), policy.signal);
      }
      if (n.kind === "call" && studyCommands.has(n.text)) {
        if (++studyCount > 3)
          throw new LanguageError("LANG010", "Use at most three surface studies per program", n.span);
        return surfaceStudy(raw(n), policy.signal);
      }
      if (n.kind === "call" && rhStudyCommands.has(n.text)) {
        if (++studyCount > 3) throw new LanguageError("LANG010", "Use at most three studies per program", n.span);
        return rhStudyCommand(raw(n), policy.signal);
      }
      const inX = (arg: SyntaxNode) =>
        values.uses(arg)
          ? expanded(arg, true)
          : render(arg, (name) => (name === "x" ? undefined : lookup(name)));
      const matrix = matrixCommand(n, (arg) => render(arg, lookup), policy.signal);
      if (matrix) return matrix;
      if (n.kind === "call" && ["Limit", "NIntegrate"].includes(n.text))
        return calculus(n, inX, policy.signal, policy.limits?.work);
      if (n.kind === "call" && ["Solve", "Together", "Cancel"].includes(n.text)) return algebra(n, inX);
      if (
        n.kind === "call" &&
        ["Expand", "Factor", "Integrate", "Simplify"].includes(n.text) &&
        values.uses(n.args[0])
      )
        return runSymbolicCommand(
          n.text + "[" + inX(n.args[0]) + (n.args[1] ? "," + raw(n.args[1]) : "") + "]",
        );
      if ((n.kind === "call" && n.text === "D") || (isReplace(n) && !delayedRule(n.args[1])))
        return scalar(n);
      if (n.kind === "call" && n.text === "FullSimplify")
        return {
          ...runSymbolicCommand("Simplify[" + inX(n.args[0]) + (n.args[1] ? "," + raw(n.args[1]) : "") + "]"),
          head: n.text,
          source: raw(n),
        };
      if (
        values.uses(n) ||
        (isSet(n) && (n.args[0].kind === "call" || n.args[1].kind === "list")) ||
        n.kind === "list"
      )
        return values.run(n);
      if (isRule(n)) {
        if (n.args[0].kind !== "symbol" || n.args[0].text !== "x") throw Error("Use x -> value");
        return { kind: "Rule", display: "x -> " + scalar(n.args[1]).display };
      }
      if (isSet(n)) {
        const [name, rhs] = n.args;
        const result = scalar(rhs);
        values.reserve(name.text, result.display, name);
        next.set(name.text, result.display);
        return result;
      }
      const usesBinding = (node: SyntaxNode): boolean =>
        isCalculation(node) || (node.kind === "symbol" && next.has(node.text)) || node.args.some(usesBinding);
      if (!(n.kind === "call" ? n.args.some(usesBinding) : usesBinding(n)))
        return runStandaloneCommand(raw(n));
      if (n.kind === "call" && ["Expand", "Factor", "Integrate", "Simplify"].includes(n.text)) {
        const [body, other] = n.args;
        return runSymbolicCommand(
          n.text +
            "[" +
            render(
              body,
              (name) => (name === "x" ? undefined : lookup(name)),
              (child) => scalar(child, true),
            ) +
            (other ? "," + raw(other) : "") +
            "]",
        );
      }
      if (
        n.kind === "call" &&
        ["Manipulate", "ArcLength", "FrenetSerretSystem", "M3DTraversalLength", "PolarPlot", "ContourPlot", "ParametricPlot", "Plot3D", "ParametricPlot3D"].includes(n.text)
      )
        return runStandaloneCommand(raw(n));
      return scalar(n);
    }
    let value: Value | undefined;
    if (plan.panel) policy.onDispatch?.("describePanel");
    if (plan.panel) value = plan.panel.root.kind === "plot" ? runGraphCommand(source) : plan.panel;
    else
      for (const n of root.args) {
        try {
          checkpoint(n);
          value = evaluate(n);
        } catch (e) {
          if (e instanceof LanguageError && (n.text === "M3DBox" || isSceneHead(n.text))) throw e;
          throw new LanguageError(
            e instanceof LanguageError ? e.code : "LANG005",
            e instanceof Error ? e.message : String(e),
            n.span,
          );
        }
      }
    if (
      policy.signal?.aborted ||
      (policy.currentGeneration && policy.currentGeneration() !== plan.generation)
    )
      throw new LanguageError(
        policy.signal?.aborted ? "LANG010" : "LANG008",
        "Cancelled or stale program",
        root.span,
      );
    const bindings: readonly Binding[] = Object.freeze(
      Array.from(
        new Map([...next, ...Array.from(functions, ([k, v]) => [k, v.display] as const)]),
        ([name, display]) => Object.freeze({ name, display }),
      ),
    );
    const bytes=JSON.stringify({value,bindings,effects},(_,v)=>typeof v==="bigint"?v.toString():v).length*2;
    if(bytes>plan.limits.output||bytes+plan.usage.memory>plan.limits.memory)
      throw new LanguageError("LANG010","Serialized output or memory limit",root.span);
    checkpoint(root);
    stored = functions;
    definitions = next;
    const precision = typeof value === "number" || Array.isArray(value) ? ("binary64" as const) : undefined;
    return {
      value: suppressed ? undefined : value,
      bindings,
      suppressed,
      effects,
      ...(precision && !suppressed ? { precision } : {}),
    };
  }
  return {
    run,
    clear: () => {
      definitions.clear();
      stored.clear();
    },
    functionNames: () => Array.from(stored.keys()),
    fork: () => sessionFrom(new Map(definitions), new Map(stored)),
  };
}

export function runLanguageCommand(source: string, context?: NativeCommandContext) {
  if (context) return runStandaloneCommand(source, context);
  return createLanguageSession().run(source).value;
}
