import { readPattern, localName } from "./languagePatterns";
import { describePanel, panelHeads, type PanelDescription } from "./languagePanel";
import { validSceneId, checkGeometrySyntax, isSceneHead } from "./languageGeometry";
import {curveStudySpec} from "./nativeCurveStudy";
import {regionSpec} from "./nativeGraphRegions";
import { spaceCurveSpec, plotIterator } from "./nativeSpaceCurve";
import {
  parseLanguage,
  LanguageError,
  type LanguageCode,
  type LanguageSpan,
  type SyntaxNode,
} from "./languageParser";
import { commandRegistry, isSolidComposite } from "./languageRegistry";
import { validRequest, type Provider, type Request } from "./mathExecution";
import { mathematicalPolynomialFromAst } from "./mathematicalPolynomial";
import { lowerLanguage } from "./languageLowering";
import { structuralHash } from "./documentIdentity";

type Effect = "pure" | "preview" | "document" | "session" | "frontend" | "prohibited";
export const planLimits = Object.freeze({ work: 2048, memory: 524288, output: 131072, ms: 1000 });
export type LanguagePolicy = {
  generation?: number;
  currentGeneration?: () => number;
  signal?: AbortSignal;
  limits?: Partial<Record<keyof typeof planLimits, number>>;
  expectedRevision?: string;
  currentRevision?: string;
  target?: "geometry" | "notebook";
  frontend?: boolean;
  provider?: Provider;
  available?: Partial<Record<Provider, boolean>>;
  allowExternal?: boolean;
  domain?: "real" | "positive";
};
type Step = {
  head: string;
  span: LanguageSpan;
  effect: Effect;
  result: string;
  depth: number;
  binders: string[];
};
type Diagnostic = { code: LanguageCode; message: string; span: LanguageSpan };
const forbidden = new Set([
  "Get",
  "Put",
  "PutAppend",
  "Run",
  "RunProcess",
  "StartProcess",
  "Import",
  "Export",
  "OpenWrite",
  "Read",
  "Write",
  "Needs",
  "Install",
  "ExternalEvaluate",
  "ToExpression",
  "SystemOpen",
  "URLRead", "URLExecute", "URLDownload", "SocketConnect", "GetEnvironment", "LibraryFunctionLoad", "ReadString", "FilePrint", "DeleteFile", "System", "OpenRead", "StartExternalSession",
  "NotebookEvaluate",
]);
const controls = new Set(["Button", "Slider", "Dynamic", "DynamicModule", "InputField"]);
const directives = new Set(["Circle", "RGBColor", "Opacity", "Tan", "Sinh", "Cosh", "Tanh"]);
const providers: Provider[] = ["native", "sage", "python", "wolfram"];
/** The sole bridge candidate is a generated coefficient vector, never an editor string. */
function providerRequest(
  n: SyntaxNode,
  source: string,
  domain: LanguagePolicy["domain"],
): Request | undefined {
  if (!domain || n.kind !== "call") return;
  const [body, binder] = n.args;
  const methods = {
    D: "differentiate",
    Expand: "expand",
    Factor: "factor",
    Simplify: "simplify",
    Integrate: "integrate",
  } as const;
  if (!Object.hasOwn(methods, n.text) || !body) return;
  const method = methods[n.text as keyof typeof methods];
  if (
    method === "differentiate" || method === "integrate"
      ? n.args.length !== 2 || binder.kind !== "symbol" || binder.text !== "x"
      : n.args.length !== 1
  )
    return;
  try {
    const [v] = lowerLanguage(source.slice(body.span.start, body.span.end));
    if (v.kind !== "math" || v.approximate || v.shape.length || v.ast.symbols.some((s) => s.id !== "x"))
      return;
    const p = mathematicalPolynomialFromAst(v.ast, "x", "Q").polynomial;
    if (!p || p.terms.some((t) => t.exponent > 12)) return;
    const row = Array<string>(Math.max(0, ...p.terms.map((t) => t.exponent)) + 1).fill("0");
    for (const t of p.terms) {
      const c = t.coefficient;
      row[t.exponent] = c.kind === "integer" ? c.value : c.numerator + "/" + c.denominator;
    }
    return { domain, method, rows: [row] };
  } catch {
    return;
  }
}
/** Inspect held syntax only. No handler dispatch, service probes, undo history or project references. */
export function planLanguage(
  source: string,
  policy: LanguagePolicy = {},
  sessionFunctions: Iterable<string> = [],
) {
  const generation = policy.generation ?? 0;
  const diagnostics: Diagnostic[] = [],
    steps: Step[] = [];
  const limits = { ...planLimits, ...policy.limits };
  const start = Date.now();
  let panel: PanelDescription | undefined;
  let work = 0,
    memory = 0,
    output = 0;
  let status: "ready" | "blocked" | "cancelled" | "stale" = "ready";
  const initial = { start: 0, end: 0, line: 1, column: 1 };
  let span = initial;
  let request: Request | undefined, hash: string | undefined;
  const selected = policy.provider ?? "native";
  const routes: { provider: Provider; eligible: boolean; reason: string }[] = [];
  const intended: { target: string; expectedRevision: string; span: LanguageSpan }[] = [];
  function issue(code: LanguageCode, message: string, at = span) {
    diagnostics.push({ code, message, span: at });
  }
  function check() {
    if (policy.signal?.aborted) throw new LanguageError("LANG010", "Cancelled", span);
    if (policy.currentGeneration && policy.currentGeneration() !== generation)
      throw new LanguageError("LANG008", "Stale generation", span);
    if (
      Date.now() - start > limits.ms ||
      work > limits.work ||
      memory > limits.memory ||
      output > limits.output
    )
      throw new LanguageError("LANG010", "Planning budget exceeded", span);
  }
  function stage(target: string, at: LanguageSpan) {
    if (!policy.expectedRevision || policy.expectedRevision !== policy.currentRevision)
      issue("LANG008", "Expected current revision for " + target, at);
    else intended.push({ target, expectedRevision: policy.expectedRevision, span: at });
  }
  const functions = new Set(sessionFunctions);
  const localSets = new Set<SyntaxNode>();
  function walk(n: SyntaxNode, depth: number, held = false, parent?: SyntaxNode) {
    span = n.span;
    work += 1 + n.args.length;
    memory += 160 + 2 * n.text.length;
    check();
    let hold = held;
    if (
      n.kind === "call" ||
      depth === 0 ||
      (n.kind === "binary" && ["=", ":=", "/.", ":>"].includes(n.text))
    ) {
      const head =
        n.kind === "call"
          ? n.text
          : n.kind === "binary" && n.text === "="
            ? "Set"
            : n.kind === "binary" && n.text === "/."
              ? "ReplaceAll"
              : n.kind === "binary" && n.text === ":>"
                ? "RuleDelayed"
                : n.kind === "binary" && n.text === ":="
                  ? "SetDelayed"
                  : n.kind === "list"
                    ? "List"
                    : "Expression";
      const entry = commandRegistry.find((e) => e.head === head);
      let effect: Effect = "pure";
      const binders: string[] = [];
      if (
        (n.kind !== "call" && (head === "Expression" || head === "List")) ||
        (depth > 0 && directives.has(head))
      ) {
        /* structural node */
      } else if (
        head === "M3DBox" ||
        (isSceneHead(head) && (head !== "M3DSceneAdd" || n.args[1]?.text === "M3DBox"))
      ) {
        const write = head !== "M3DBox";
        effect = write ? "document" : "preview";
        hold = true;
        if (write && depth) issue("LANG009", "A write cannot be nested");
        try {
          checkGeometrySyntax(n);
          if (write) stage("geometry", span);
        } catch (e) {
          if (!(e instanceof LanguageError)) throw e;
          issue(e.code, e.message, e.span);
        }
      } else if (head === "M3DSceneAdd") {
        effect = "document";
        hold = true;
        const [alias, shape] = n.args;
        if (depth !== 0) issue("LANG009", "A write cannot be nested");
        else if (n.args.length !== 2) issue("LANG002", "Expected an alias and a solid");
        else if (
          alias.kind !== "string" ||
          !validSceneId(alias.text.slice(1, -1)) ||
          shape.kind !== "call" ||
          !commandRegistry.some((e) => e.head === shape.text && e.handler === "solid")
        )
          issue("LANG005", "Expected an alias and a supported solid");
        else stage("geometry", span);
      } else if (forbidden.has(head)) {
        effect = "prohibited";
        issue("LANG009", "External action blocked: " + head);
      } else if (controls.has(head) || head === "NotebookPut" || head === "NotebookWrite" || head === "CreateDocument") {
        effect = "frontend";
        hold = true;
        if (!policy.frontend) issue("LANG007", "Front end required for " + head);
        else issue("LANG004", "Interaction unavailable in preview: " + head);
      } else if (head === "Clear") {
        effect = "session";
        hold = true;
        if (depth) issue("LANG009", "Clear must be top-level");
        else if (n.args.length !== 1 || !localName(n.args[0])) issue("LANG005", "Expected a local symbol");
        else functions.delete(n.args[0].text);
      } else if (head === "Set" || head === "SetDelayed") {
        effect = "session";
        hold = true;
        const name = n.args[0];
        if (localSets.has(n)) effect = "pure";
        else if (depth) issue("LANG009", "Definitions must be top-level");
        else if (n.args.length !== 2) issue("LANG002", "Expected a name and a value");
        else if (
          name.kind === "call" &&
          localName(name, true) &&
          name.args.length === 1 &&
          readPattern(name.args[0])?.name
        ) {
          functions.add(name.text);
          binders.push(readPattern(name.args[0])!.name!);
        } else if (head === "SetDelayed") issue("LANG004", "Use f[x_] := expression", name.span);
        else if (name.kind !== "symbol" || !/^[a-z][a-zA-Z0-9]{0,62}$/.test(name.text))
          issue("LANG005", "Use a symbol starting with a lowercase letter", name.span);
      } else if (functions.has(head) && localName(n, true)) {
        if (n.args.length !== 1) issue("LANG002", "Expected one argument");
      } else if (head === "Module") {
        hold = true;
        const locals = n.args[0];
        if (n.args.length !== 2 || locals.kind !== "list" || !locals.args.length)
          issue("LANG005", "Use Module[{a=value},expression]");
        else
          for (const arg of locals.args) {
            if (
              arg.kind !== "binary" ||
              arg.text !== "=" ||
              !localName(arg.args[0]) ||
              binders.includes(arg.args[0].text)
            )
              issue("LANG005", "Use distinct initialized locals", arg.span);
            else {
              localSets.add(arg);
              binders.push(arg.args[0].text);
            }
          }
      } else if (
        head === "RuleDelayed" ||
        (head === "ReplaceAll" && [":>", "RuleDelayed"].includes(n.args[1]?.text))
      ) {
        hold = true;
        const rule = head === "RuleDelayed" ? n : n.args[1];
        const pat = readPattern(rule.args[0]);
        if (n.args.length !== 2 || rule.args.length !== 2 || !pat)
          issue("LANG004", "Use a single blank pattern");
        else if (pat.name) binders.push(pat.name);
      } else if (head === "ReplaceAll" || head === "Rule") {
        const rule = head === "Rule" ? n : n.args[1];
        if (n.args.length !== 2) issue("LANG002", "Expected two arguments");
        else if (
          !(
            (rule.kind === "binary" && rule.text === "->") ||
            (rule.kind === "call" && rule.text === "Rule")
          ) ||
          rule.args.length !== 2 ||
          rule.args[0].kind !== "symbol" ||
          rule.args[0].text !== "x"
        )
          issue("LANG005", "Use a single x -> value rule", rule.span);
      } else if (head === "Torus" && parent?.kind === "call" &&
          ["M3DPlaneSection","M3DSectionSweep","M3DSectionProfile","M3DSectionVolume","M3DAdaptiveVolume"].includes(parent.text) && parent.args[0] === n) {
        if (n.args.length !== 2) issue("LANG002", "Expected a major and a tube radius");
      } else if (head === "M3DSaddle" && parent?.kind === "call" &&
          parent.text === "M3DSurfaceMeshStudy" && parent.args[0] === n) {
        // A chart descriptor only. Its argument still goes through the normal tree checks.
        if (n.args.length !== 1) issue("LANG002", "Expected one saddle coefficient");
      } else if (!entry?.handler && entry?.program !== "session") {
        effect = "prohibited";
        issue(held ? "LANG009" : "LANG004", "Unsupported " + (held ? "held " : "") + "command " + head);
      } else {
        effect = entry.effect === "preview" ? "preview" : "pure";
        hold = hold || entry.held.length > 0;
        const option = n.args.find((a) => a.kind === "binary" && ["->", ":>"].includes(a.text));
        if (head === "Plot" && n.args.length >= 2) {
          const seen = new Set<string>();
          for (const arg of n.args.slice(2)) {
            const [key, value] = arg.args;
            if (
              arg.kind !== "binary" ||
              arg.text !== "->" ||
              key.kind !== "symbol" ||
              !["PlotRange", "PlotPoints"].includes(key.text) ||
              seen.has(key.text)
            )
              issue("LANG003", "Unknown or duplicate Plot option", arg.span);
            else {
              seen.add(key.text);
              if (
                key.text === "PlotRange"
                  ? value.kind !== "list" || value.args.length !== 2
                  : value.kind !== "integer" || Number(value.text) < 5 || Number(value.text) > 513
              )
                issue("LANG005", "Use PlotRange -> {min,max} and PlotPoints -> 5 through 513", value.span);
            }
          }
        } else if (option && head !== "Limit") issue("LANG003", "Unknown option", option.span);
        else if (head === "N" && n.args.length > 1) issue("LANG004", "Only binary64 precision is available");
        else if (n.args.length < entry.arity[0] || n.args.length > entry.arity[1])
          issue("LANG002", "Wrong argument count for " + head);
        else if(entry.handler==="study"){
          try{curveStudySpec(source,n);}
          catch(e){if(e instanceof LanguageError)issue(e.code,e.message,e.span);else throw e;}
        }
        else if(head==="PolarPlot"||head==="ContourPlot"){
          try{regionSpec(source,n);}
          catch(e){if(e instanceof LanguageError)issue(e.code,e.message,e.span);else throw e;}
        }
        else if(head==="ParametricPlot3D"){
          try{
            if(n.args.length===2)spaceCurveSpec(source,n);
            else{
              if(n.args[0].kind!=="list"||n.args[0].args.length!==3)issue("LANG005","Expected three coordinates",n.args[0].span);
              if(plotIterator(source,n.args[1]).name===plotIterator(source,n.args[2]).name)
                issue("LANG005","Duplicate parameter",n.args[2].span);
            }
          }catch(e){if(e instanceof LanguageError)issue(e.code,e.message,e.span);else throw e;}
        }
        for (const position of entry.binders) {
          const b = n.args[position - 1];
          const variable = b?.kind === "list" ? b.args[0] : b;
          if (variable?.kind === "symbol") binders.push(variable.text);
          else if (b) issue("LANG005", "Expected local variable", b.span);
        }
        if (
          head === "Part" &&
          n.args[0]?.kind === "list" &&
          n.args[1]?.kind === "integer" &&
          !(Number(n.args[1].text) >= 1 && Number(n.args[1].text) <= n.args[0].args.length)
        )
          issue("LANG005", "Part index out of bounds");
        if (["Pattern", "Blank"].includes(head) && !readPattern(n)) issue("LANG004", "Unsupported pattern");
        if (head === "D" && n.args.length === 2) {
          const arg = n.args[1];
          if (
            arg.kind === "list" &&
            (arg.args.length !== 2 || arg.args[1].kind !== "integer" || !/^[1-4]$/.test(arg.args[1].text))
          )
            issue("LANG005", "Use a derivative order from one to four", arg.span);
        }
        if ((head === "D" || head === "Integrate") && binders.length && binders[0] !== "x")
          issue("LANG004", "The native symbolic profile currently binds x", n.args[1].span);
        if (["Simplify", "FullSimplify"].includes(head) && n.args.length === 2) {
          const a = n.args[1];
          if (
            a.kind !== "binary" ||
            ![">", ">="].includes(a.text) ||
            a.args[0].kind !== "symbol" ||
            a.args[0].text !== "x" ||
            a.args[1].text !== "0"
          )
            issue("LANG005", "Use x>0 or x>=0", a.span);
        }

        if (head === "LinearSolve") {
          const [matrix, rhs] = n.args;
          if (matrix?.kind === "list" && rhs?.kind === "list") {
            const rows = matrix.args;
            if (
              !rows.length ||
              rows.length > 16 ||
              rows.length !== rhs.args.length ||
              rows.some((r) => r.kind !== "list" || r.args.length !== rhs.args.length)
            )
              issue("LANG005", "Matrix and vector dimensions disagree");
            else if (
              [...rows.flatMap((r) => r.args), ...rhs.args].every(
                (t) => t.kind === "integer" && t.text.length <= 256,
              )
            ) {
              // Reject directly contradictory equations without invoking a numerical solver.
              const A = rows.map((r) => r.args.map((t) => BigInt(t.text))),
                b = rhs.args.map((t) => BigInt(t.text));
              if (
                A.some((r, i) => {
                  const k = r.findIndex((x) => x !== 0n);
                  if (k === -1) return b[i] !== 0n;
                  return A.some(
                    (s, j) =>
                      i !== j &&
                      s[k] !== 0n &&
                      r.every((v, c) => v * s[k] === s[c] * r[k]) &&
                      b[i] * s[k] !== b[j] * r[k],
                  );
                })
              )
                issue("LANG006", "Inconsistent right hand sides");
            }
          }
        }
      }
      if (
        depth === 0 &&
        policy.target &&
        effect !== "prohibited" &&
        effect !== "document" &&
        effect !== "session" &&
        effect !== "frontend"
      ) {
        if (policy.target === "geometry" && effect !== "preview")
          issue("LANG005", "Geometry needs a preview");
        else {
          stage(policy.target, span);
          effect = "document";
        }
      }
      steps.push({ head, span, effect, depth, binders, result: entry?.exactness ?? "expression" });
      output += 160 + head.length * 2;
      check();
    }
    for (const arg of n.args) walk(arg, depth + 1, hold, n);
  }
  try {
    for (const k of Object.keys(planLimits) as (keyof typeof planLimits)[])
      if (!Number.isSafeInteger(limits[k]) || limits[k] < 1 || limits[k] > planLimits[k])
        throw new LanguageError("LANG010", "Invalid limit", span);
    check();
    const parsed = parseLanguage(source);
    hash = structuralHash({ source });
    memory += 2 * source.length + parsed.tokens.length * 96;
    work += parsed.tokens.length;
    check();
    // Check held expressions too, before specialized panel or notebook dispatch.
    assertAdmittedTree(parsed.root);
    const last = parsed.root.args.at(-1)!;
    if (
      last.kind === "call" &&
      (panelHeads.includes(last.text) ||
        (last.text === "Manipulate" && parsed.root.args.length === 1 && !isSolidComposite(source)))
    ) {
      try {
        panel = describePanel(source);
      } catch (e) {
        if (e instanceof LanguageError) throw e;
        throw new LanguageError("LANG005", String(e), last.span);
      }
      steps.push({
        head: last.text,
        span: last.span,
        effect: "frontend",
        depth: 0,
        binders: Object.keys(panel.initial),
        result: "local view",
      });
      work += parsed.tokens.length;
      memory += JSON.stringify(panel).length * 2;
    } else for (const n of parsed.root.args) walk(n, 0);
    if (!diagnostics.length && parsed.root.args.length === 1 && steps.every((s) => s.effect === "pure"))
      request = providerRequest(parsed.root.args[0], source, policy.domain);
    for (const provider of providers) {
      const reason = diagnostics.length
        ? "Invalid plan"
        : policy.available?.[provider] === false
          ? "Unavailable"
          : provider === "native"
            ? "Native registry"
            : !policy.allowExternal
              ? "Local policy"
              : !policy.available?.[provider]
                ? "Unavailable"
                : !request || !validRequest(provider, request)
                  ? "No admitted typed payload"
                  : "Validated coefficient vector";
      routes.push({
        provider,
        reason,
        eligible: reason === "Native registry" || reason === "Validated coefficient vector",
      });
    }
    if (!diagnostics.length && !routes.find((r) => r.provider === selected)?.eligible)
      issue("LANG009", "Pinned provider unavailable or ineligible");
    output = JSON.stringify({ steps, routes, diagnostics, intended, request }).length * 2;
    memory += output;
    check();
    if (diagnostics.length) status = "blocked";
  } catch (e) {
    status = policy.signal?.aborted
      ? "cancelled"
      : e instanceof LanguageError && e.message.endsWith("Stale generation")
        ? "stale"
        : "blocked";
    if (e instanceof LanguageError) issue(e.code, e.message, e.span);
    else issue("LANG001", "Invalid input");
    steps.length = 0;
    routes.length = 0;
  }
  return {
    version: 1 as const,
    status,
    hash,
    generation,
    selected,
    steps,
    diagnostics,
    routes,
    usage: { work, memory, output },
    limits,
    panel: status === "ready" ? panel : undefined,
    staged: status === "ready" ? intended : [],
    payload: status === "ready" && selected !== "native" ? request : undefined,
  };
}

export function assertAdmittedTree(root:SyntaxNode){
  function visit(n:SyntaxNode){
    if(n.kind==="call"){
      if(forbidden.has(n.text))throw new LanguageError("LANG009","External action blocked: "+n.text,n.span);
      if(n.text==="IdentityMatrix"&&n.args[0]?.kind==="integer"&&Number(n.args[0].text)>16)
        throw new LanguageError("LANG010","Matrix dimension exceeds 16",n.span);
      if(["Inverse","Det","LinearSolve","Transpose","MatrixRank"].includes(n.text)){
        const m=n.args[0];
        if(m?.kind==="list"&&(m.args.length>16||m.args.some(r=>r.kind==="list"&&r.args.length>16)))
          throw new LanguageError("LANG010","Matrix dimension exceeds 16",m.span);
      }
    }
    n.args.forEach(visit);
  }
  visit(root);
}
