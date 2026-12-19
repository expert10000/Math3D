import {EngineStatus} from "./EngineStatus";
import { retainChecks } from "../kernel/mathVerification";
import { MathExpressionEditor } from "./MathExpressionEditor";
import { MathCheck } from "./MathCheck";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { capabilities, matrixMethod, type Method, type Provider, type Request } from "@math3d/core/mathExecution";
import { parseOperation } from "../kernel/mathProviders";
import { defaults, executeMath, providers, type Policy } from "../kernel/mathRuntime";

import { cancelScan, runtimeSnapshot, subscribeRuntime, savePolicy, scanRuntimes } from "../kernel/mathPreferences";

const names = { auto: "Automatic", native: "Math3D Native", sage: "SageMath",
  python: "Python Scientific", wolfram: "Wolfram Engine (development)" };
const methods = [...new Set<Method>(Object.values(capabilities).flat())];
const flags = { offline: "Offline (exclude Wolfram)", openSource: "Open source only",
  exact: "Exact only", highPrecision: "Require high precision", fallback: "Allow fallback if unavailable or busy",
  verify: "Compare two providers" };
const hints: Partial<Record<Method, string>> = {
  evaluate: "Exact rational input, rounded to the requested number of significant digits",
  eigenvalues: "Symmetric rational matrix, eigenvalues in ascending order",
  differentiate: "Also supports sin(p), cos(p) and exp(p) for polynomial p",
  simplify: "Try sqrt(x^2) with real and positive x",
  limit: "Right limit at zero", solve: "Solve p(x) = 0, rational answers only",
  evaluate50: "Evaluate at ½ to 50 digits", quadrature: "Integral on [0,1] and error estimate",
  root: "Bracketed root on [0,1]", minimum: "Local minimum on [0,1], returning x and p(x)",
  interpolate: "Cubic spline at ½ from six equally spaced samples on [0,1]",
  ode: "y′ = p(t)y, y(0) = 1. Returns y(1).", integrate: "Primitive with zero constant",
};
type Context = {
  workbench?: string;
  settingsOnly?: boolean;
  sourceId?: string;
  sourceExpression?: string;
  matrixJson?: string;
};
type Receipt = Awaited<ReturnType<typeof executeMath>> & {
  workbench: string; inputText: string; sourceId?: string;
};

export function MathRuntimeManager({ workbench = "Scientific Computation", sourceExpression,
    sourceId, matrixJson, settingsOnly }: Context = {}) {
  const { inventory, policy, scanning, testing, temporary } = useSyncExternalStore(subscribeRuntime, runtimeSnapshot, runtimeSnapshot);
  const [method, setMethod] = useState<Method>(workbench === "quantum" ? "eigenvalues" :
    workbench === "number_theory" ? "rationalRoots" : "differentiate");
  const [domain, setDomain] = useState<Request["domain"]>("real");
  const [digits, setDigits] = useState(50);
  const [point, setPoint] = useState("1/2");
  const [expression, setExpression] = useState(sourceExpression ?? "x^2 - 1");
  const [matrix, setMatrix] = useState(workbench === "quantum" ? "0 1; 1 0" : "1/2 1; 1 2");
  const [evidenceMessage,setEvidenceMessage]=useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<Receipt>();
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    setReceipt(undefined);
    return () => controller.current?.abort();
  }, [policy, sourceId, sourceExpression, matrixJson]);
  const bridge = typeof window === "undefined" ? undefined : window.mathExecution;
  const isMatrix = matrixMethod(method);
  async function run() {
    const job = new AbortController();
    controller.current = job;
    setEvidenceMessage(""); setBusy("Running"); setError(""); setReceipt(undefined);
    try {
      const input = parseOperation(isMatrix ? matrix : expression, method, domain);
      if (method === "evaluate") Object.assign(input, { digits, point });
      const result = await executeMath(input, policy, inventory, bridge, job.signal);
      if (!job.signal.aborted) setReceipt({ ...result, workbench, inputText: isMatrix ? matrix : expression,
        ...(!isMatrix && sourceId && expression === sourceExpression ? { sourceId } : {}) });
    } catch (e) { setError(job.signal.aborted ? "Cancelled" : (e as Error).message); }
    finally { controller.current = null; setBusy(""); }
  }
  function loadMatrix() {
    try {
      const rows = JSON.parse(matrixJson ?? "");
      if (!Array.isArray(rows) || !rows.length || rows.length > 8 || !rows.every(row =>
        Array.isArray(row) && row.length <= 8 && row.every(x => Number.isSafeInteger(x) ||
          (typeof x === "string" && /^-?\d+(\/[1-9]\d*)?$/.test(x))))) throw Error();
      setMatrix(rows.map(row => row.join(" ")).join("; "));
      setMethod("rank"); setReceipt(undefined); setError("");
    } catch { setError("Enter a JSON matrix of safe integers or quoted fractions."); }
  }
  return <details data-testid={"math-runtime-" + workbench} style={{ minWidth: 0, padding: 8,
    border: "1px solid var(--border, #b9c9d6)", borderRadius: 6, overflowWrap: "anywhere" }}>
    <summary style={{ cursor: "pointer", fontWeight: 600 }}>Scientific execution · Runtime Manager</summary>
    {workbench === "quantum" && <p>Independent matrix calculation. The initial matrix is a Pauli X example.</p>}
    <p>{bridge ? "Discover installed engines before selecting an optional provider." : "This session supports Native only."}</p>
    <button type="button" disabled={!bridge || !!busy || scanning || testing} onClick={() => bridge && void scanRuntimes(bridge)}>
      {scanning ? "Discovering…" : "Discover runtimes"}</button>
    {scanning && <button type="button" onClick={cancelScan}>Cancel discovery</button>}
    <button type="button" disabled={!!busy || scanning || testing} onClick={() => savePolicy(defaults)}>Reset policy</button>
    <small>{temporary ? "Storage unavailable. Policy applies to this session only." : "Policy shared across workbenches."}</small>
    <EngineStatus/>
    {providers.map(p => <details key={p}>
      <summary>{names[p]} · {inventory[p]?.version || inventory[p]?.reason || "Unchecked"}</summary>
      {inventory[p]?.checkedAt && <p>Checked {new Date(inventory[p]!.checkedAt!).toLocaleTimeString()} · {inventory[p]?.elapsedMs} ms</p>}
      <small>{capabilities[p].join(", ")}</small>
    </details>)}
    <fieldset disabled={!!busy || scanning || testing} style={{ display: "grid", gap: 8, minWidth: 0 }}
      onChange={() => { setError(""); setReceipt(undefined); }}>
      <legend>{settingsOnly?"Execution policy":"Mathematical operation"}</legend>
      {!settingsOnly && <>
      {sourceExpression && <button type="button" onClick={() => {
        setExpression(sourceExpression); if (isMatrix) setMethod("differentiate");
        setReceipt(undefined); setError("");
      }}>Load current expression</button>}
      {matrixJson && <button type="button" onClick={loadMatrix}>Load current matrix</button>}
      <label>Provider <select aria-label="Provider" value={policy.provider} onChange={e => savePolicy({ ...policy, provider: e.target.value as Policy["provider"] })}>
        {(["auto", ...providers] as const).map(p => <option key={p} value={p}>{names[p]}</option>)}
      </select></label>
      <label>Method <select aria-label="Method" value={method} onChange={e => setMethod(e.target.value as Method)}>
        {methods.map(m => <option key={m}>{m}</option>)}
      </select></label>
      {!isMatrix && <label>Domain <select aria-label="Domain" value={domain} onChange={e => setDomain(e.target.value as Request["domain"])}>
        <option value="real">Real x</option><option value="positive">Positive x</option>
      </select></label>}
      {isMatrix ? <label>Rational matrix · separate rows with ;
        <input value={matrix} maxLength={2048} onChange={e => setMatrix(e.target.value)} />
      </label> : <MathExpressionEditor label="Formula in x" value={expression} onChange={text => {
        setExpression(text);
        // Tool buttons insert text without a bubbling input change.
        setReceipt(undefined);
        setError("");
      }} />}
      {method === "evaluate" && <>
        <label>Rational x <input value={point} maxLength={26} onChange={e => setPoint(e.target.value)} /></label>
        <label>Digits (16–150) <input type="number" min={16} max={150} value={digits}
          onChange={e => setDigits(Number(e.target.value))} /></label>
      </>}
      {hints[method] && <small>{hints[method]}</small>}
      </>}
      {(Object.keys(flags) as (keyof typeof flags)[]).map(k => <label key={k}>
        <input type="checkbox" checked={policy[k]} onChange={e => savePolicy({ ...policy, [k]: e.target.checked })} /> {flags[k]}
      </label>)}
      {!settingsOnly && <button type="button" onClick={() => void run()}>Run operation</button>}
    </fieldset>
    {busy && <p role="status">{busy}… {controller.current &&
      <button type="button" onClick={() => controller.current?.abort()}>Cancel operation</button>}</p>}
    {error && <p role="alert">{error} {bridge && !scanning && !busy &&
      <button type="button" onClick={() => void scanRuntimes(bridge)}>Recheck engines</button>}</p>}
    {receipt && <section aria-label="Operation result" aria-live="polite">
      <strong>{names[receipt.primary.backendId as Provider]} · {receipt.primary.output.precision}</strong>
      <p>Requested {names[receipt.policy.provider]} · {receipt.primary.backendVersion} · {receipt.elapsedMs} ms</p>
      <p style={{ overflowWrap: "anywhere" }}>{receipt.primary.output.kind} {JSON.stringify(receipt.primary.output.value)}</p>
      {!isMatrix && <small>Coefficient lists start at the constant term. {method === "factor" && "The first factor is the unit."}</small>}
      <MathCheck result={receipt.primary.evidence.check} />
      {receipt.fallback && <p>{receipt.fallback}</p>}
      {receipt.comparison && <p>{receipt.comparison.backendId} · {receipt.verified ? "Agreement" : "Disagreement"}</p>}
      <button type="button" onClick={()=>{
        try {
          retainChecks(localStorage,[receipt.primary,...(receipt.comparison?[receipt.comparison]:[])].map(job=>
            ({...job.evidence,backendId:job.backendId,backendVersion:job.backendVersion})));
          setEvidenceMessage("Verification saved locally.");
        } catch { setEvidenceMessage("Unable to save verification."); }
      }}>Save verification</button>
      {evidenceMessage && <p role="status">{evidenceMessage}</p>}
      <details><summary>Execution record</summary>
        <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{JSON.stringify(receipt, null, 2)}</pre>
      </details>
      <a download="math3d-execution.json" href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(receipt, null, 2))}>Save execution record</a>
    </section>}
  </details>;
}
