import { stageLabDraft, useLabDraft } from "../../kernel/labDraft";
import { MathRuntimeManager } from "../../components/MathRuntimeManager";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { isLocalSageOperation } from "../../integrations/sage/sageClient";
import { isBrokeredSageOperation, sageExecutionRegistry, SAGE_JOB_OPERATIONS, type SageBackend, type SageOperationHandle } from "../../services/sageOperationExecution";
import {
  type SageSymbolicOperation,
  type SageRunResponse,
  type SageRunRequest,
} from "../../integrations/sage/sageSchemas";
import type { WorkbookSageEvidence } from "@math3d/workbook";
import { SCIENTIFIC_OPERATION_CATALOG, type ScientificOperationEntry } from "../scientificServices/operationCatalog";

export type SymbolicResultRecord = {
  response: SageRunResponse;
  expression: string;
  variables: string[];
  backend: SageBackend;
  request: SageRunRequest;
  source?: WorkbookSageEvidence["source"];
  sourceExpression?: string;
};

const DEFAULT_EXPRESSION = "sin(x)^2 + cos(x)^2";

const panelStyle: React.CSSProperties = {
  border: "1px solid #dbe2ea",
  borderRadius: 8,
  padding: "8px 10px",
  background: "#fff",
};

const fieldStyle: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  fontSize: 11,
  borderRadius: 6,
  border: "1px solid #d0d7de",
  padding: 6,
};

const resultText = (response: SageRunResponse | null): string => {
  if (!response) return "";
  const text = response.result.text;
  if (typeof text === "string") return text;
  const value = response.result.value;
  if (typeof value === "string") return value;
  return JSON.stringify(response.result, null, 2);
};

const SageSymbolicPanel: React.FC<{
  compact?: boolean;
  workbench?: string;
  sourceExpression?: string;
  sourceProvenance?: SymbolicResultRecord["source"];
  sourceLabel?: string;
  sourceVariables?: string;
  operations?: readonly ScientificOperationEntry[];
  onResult?: (record: SymbolicResultRecord) => void;
  onOpenRuntimes?: () => void;
}> = ({ workbench, compact = false, sourceExpression, sourceProvenance, sourceLabel = "Use current surface F(x,y,z)", sourceVariables = "x,y,z",
  operations = SCIENTIFIC_OPERATION_CATALOG, onResult, onOpenRuntimes }) => {
  const [backend, setBackend] = useState<SageBackend>(
    isLocalSageOperation(operations[0]?.id ?? "sage.symbolic.simplify") ? "local" : "docker"
  );
  const [operation, setOperation] = useState<SageSymbolicOperation>(operations[0]?.id ?? "sage.symbolic.simplify");
  const labDraft = useLabDraft("algebra");
  const [expression, setExpression] = useState(DEFAULT_EXPRESSION);
  const [coefficientsText, setCoefficientsText] = useState("-1, 0, 1");
  const [variablesText, setVariablesText] = useState("x");
  const [matrixText, setMatrixText] = useState("[[1, 2], [3, 4]]");
  const [polynomialsText, setPolynomialsText] = useState("x^2 + y^2 - 1\nx - y");
  const [groebnerVariablesText, setGroebnerVariablesText] = useState("x,y");
  const [gcdValuesText, setGcdValuesText] = useState("84, 30");
  const [inverseValueText, setInverseValueText] = useState("3");
  const [modulusText, setModulusText] = useState("11");
  const [response, setResponse] = useState<SageRunResponse | null>(null);
  const [busy, setBusy] = useState<"none" | "run">("none");
  const [error, setError] = useState<string | null>(null);
  const [showJson, setShowJson] = useState(false);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [capability, setCapability] = useState<string>("Checking backend capability…");
  const activeHandle = useRef<SageOperationHandle | null>(null);
  const localPolynomial = operation === "sage.polynomial.factor" || operation === "sage.polynomial.roots_exact";
  const matrixOperation = operation === "sage.matrix.eigen_exact" || operation === "sage.matrix.charpoly";
  const groebnerOperation = operation === "sage.groebner.compute";
  const gcdOperation = operation === "sage.numberTheory.gcd";
  const inverseOperation = operation === "sage.numberTheory.modInverse";
  const localCapable = isLocalSageOperation(operation);
  const localSage = backend === "local" && localCapable;

  useEffect(() => {
    let active = true;
    setCapability("Checking backend capability…");
    void sageExecutionRegistry.probeBackend(backend).then(({ health, operations }) => {
      if (!active) return;
      const operationType = isBrokeredSageOperation(operation) ? SAGE_JOB_OPERATIONS[operation].type : null;
      setCapability(health.available && operations.some((item) => item.operationType === operationType)
        ? "Backend available for this operation"
        : health.available ? "Operation unavailable on this backend" : health.status);
    }).catch((error: unknown) => {
      if (active) setCapability(error instanceof Error ? error.message : "Backend capability check failed.");
    });
    return () => { active = false; };
  }, [backend, operation]);

  const variables = useMemo(
    () => variablesText.split(",").map((part) => part.trim()).filter(Boolean),
    [variablesText]
  );

  const onRun = async () => {
    setBusy("run");
    setError(null);
    setResponse(null);
    try {
      let jobId: string | undefined;
      let params: Record<string, unknown> = {
        expression,
        variables: variables.length ? variables : ["x"],
      };
      let inputSummary = expression;
      if (localPolynomial) {
        const coefficients = coefficientsText.split(",").map((part) => part.trim());
        if (
          coefficients.length < 2 || coefficients.length > 13 ||
          coefficients.some((value) => !/^-?(?:0|[1-9][0-9]{0,17})$/.test(value)) ||
          /^-?0$/.test(coefficients[coefficients.length - 1])
        ) {
          throw new Error("Enter 2–13 integer coefficients, constant first, with a nonzero leading coefficient (up to 18 digits each).");
        }
        params = localSage ? { coefficients } : {
          polynomial: coefficients.map((coefficient, index) => `(${coefficient})*x^${index}`).join(" + "),
          variables: ["x"],
        };
        inputSummary = coefficientsText;
      } else if (matrixOperation) {
        let matrix: unknown;
        try { matrix = JSON.parse(matrixText); } catch { throw new Error("Enter a square matrix as JSON, for example [[1,2],[3,4]]."); }
        if (!Array.isArray(matrix) || matrix.length < 1 || matrix.length > 8 ||
            !matrix.every((row) => Array.isArray(row) && row.length === matrix.length &&
              row.every((cell) => (typeof cell === "string" && cell.trim().length > 0) ||
                (typeof cell === "number" && Number.isFinite(cell))))) {
          throw new Error("Matrix must be a square JSON array of 1–8 rows with finite number or nonempty expression cells.");
        }
        params = { matrix, variable: "lambda" };
        inputSummary = matrixText;
      } else if (groebnerOperation) {
        const polynomials = polynomialsText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
        const names = groebnerVariablesText.split(",").map((name) => name.trim()).filter(Boolean);
        if (polynomials.length < 1 || polynomials.length > 12 ||
            polynomials.some((item) => item.length > 1200) ||
            names.length < 1 || names.length > 8 ||
            names.some((name) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) ||
            new Set(names).size !== names.length) {
          throw new Error("Enter 1–12 polynomials, one per line, and 1–8 distinct variable names.");
        }
        params = { polynomials, variables: names };
        inputSummary = polynomials.join("; ");
      } else if (gcdOperation) {
        const values = gcdValuesText.split(",").map((value) => value.trim());
        if (values.length < 2 || values.length > 32 || values.some((value) => !/^-?[0-9]{1,128}$/.test(value))) {
          throw new Error("Enter 2–32 decimal integers, separated by commas.");
        }
        params = { values };
        inputSummary = values.join(", ");
      } else if (inverseOperation) {
        if (!/^-?[0-9]{1,128}$/.test(inverseValueText.trim()) ||
            !/^[0-9]{1,128}$/.test(modulusText.trim()) ||
            BigInt(modulusText.trim()) <= 1n) {
          throw new Error("Enter an integer and a modulus greater than 1.");
        }
        params = { a: inverseValueText.trim(), modulus: modulusText.trim() };
        inputSummary = `${inverseValueText.trim()} mod ${modulusText.trim()}`;
      }
      jobId = crypto.randomUUID();
      setActiveJobId(jobId);
      const request: SageRunRequest = { operation, jobId, params: JSON.parse(JSON.stringify(params)), backend };
      if (!isBrokeredSageOperation(operation)) throw new Error("Sage operation is not registered for scientific execution.");
      const handle = sageExecutionRegistry.run({ operation, jobId, params, backend });
      activeHandle.current = handle;
      const result = (await handle.promise).response;
      setResponse(result);
      const linkedExpression = !localPolynomial && !matrixOperation && !groebnerOperation && !gcdOperation && !inverseOperation &&
        sourceExpression === expression;
      onResult?.({ response: result, request, expression: inputSummary,
        variables: groebnerOperation ? (params.variables as string[]) : variables.length ? variables : ["x"], backend,
        source: linkedExpression ? sourceProvenance : undefined,
        sourceExpression: linkedExpression ? sourceExpression : undefined });
      if (!result.success && result.error) setError(result.error);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run SageMath operation.");
    } finally {
      activeHandle.current = null;
      setActiveJobId(null);
      setBusy("none");
    }
  };

  const onCancel = async () => {
    if (!activeJobId) return;
    try {
      if (!activeHandle.current?.cancel()) setError("The Sage job has already finished.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel Sage job.");
    }
  };

  return (
    <details style={panelStyle} open>
      <summary style={{ cursor: "pointer", fontWeight: 700, fontSize: 12 }}>Symbolic Mathematics</summary>
      <div style={{ marginTop: 8, display: "grid", gap: 8, fontSize: 11 }}>
        <div style={{ display: "grid", gap: 3, padding: "7px 8px", borderRadius: 7, background: "#eef6ff" }}>
          {workbench==="cas" && labDraft && <button type="button" disabled={busy!=="none"} onClick={()=>{
            setExpression(labDraft.formula); setVariablesText("x"); setResponse(null); setError(null);
            setOperation("sage.symbolic.simplify"); stageLabDraft("algebra");
          }}>Load Kernel Lab expression · {labDraft.formula.slice(0,60)}</button>}
          {workbench && <MathRuntimeManager workbench={workbench}
            sourceExpression={sourceExpression ?? (expression === DEFAULT_EXPRESSION ? undefined : expression)}
            sourceId={sourceExpression ? sourceProvenance?.id : undefined}
            matrixJson={matrixOperation ? matrixText : undefined} />}
          <strong>Scientific engines</strong>
          <span>Choose an operation here. Inspect its exact result and actions in Analysis.</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span style={{ fontWeight: 700 }}>Engine</span>
          <select aria-label="SageMath backend" value={backend} disabled={busy !== "none"} onChange={(event) => {
            setBackend(event.target.value as SageBackend);
            setResponse(null);
            setError(null);
          }}>
            <option value="local" disabled={!localCapable}>Local WSL</option>
            <option value="docker">Docker service</option>
            <option value="private" disabled={!gcdOperation && !inverseOperation}>Private gateway</option>
          </select>
          <span>{localSage ? "Bounded local worker · Sage startup may take about a minute; 75-second WSL run limit"
            : backend === "private" ? "Authenticated private gateway · server-side credential · bounded Number Theory jobs" : "Separate Docker service"}</span>
          <span role="status">{capability}</span>
        </div>

        <strong>Symbolic operations</strong>
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }} aria-label="Symbolic shortcuts">
          {operations.filter((entry) => (["sage.symbolic.gradient", "sage.symbolic.hessian", "sage.symbolic.solve", "sage.symbolic.factor", "sage.symbolic.singularities"] as SageSymbolicOperation[]).includes(entry.id)).map((entry) => (
            <button key={entry.id} type="button" disabled={busy !== "none"} aria-pressed={operation === entry.id}
              onClick={() => {
                setOperation(entry.id);
                if (["sage.symbolic.gradient", "sage.symbolic.hessian", "sage.symbolic.singularities"].includes(entry.id)) setVariablesText("x,y,z");
                if (sourceExpression) {
                  setExpression(sourceExpression); setVariablesText(sourceVariables);
                }
                setResponse(null); setError(null);
              }}>
              {entry.label}
            </button>
          ))}
        </div>

        <label style={{ display: "grid", gap: 4 }}>
          <span style={{ fontWeight: 600 }}>Operation</span>
          <select aria-label="Operation" value={operation} disabled={busy !== "none"} onChange={(event) => {
            const next = event.target.value as SageSymbolicOperation;
            setOperation(next);
            if (["sage.symbolic.gradient", "sage.symbolic.hessian", "sage.symbolic.singularities"].includes(next)) setVariablesText("x,y,z");
            if (backend === "private") {
              if (!next.startsWith("sage.numberTheory.")) setBackend(isLocalSageOperation(next) ? "local" : "docker");
            } else if (!isLocalSageOperation(next)) setBackend("docker");
            setError(null);
            setResponse(null);
          }} style={fieldStyle}>
            {operations.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.id === "sage.polynomial.roots_exact" && backend === "docker"
                  ? "Polynomial roots (rational, Docker)" : entry.label}
              </option>
            ))}
          </select>
        </label>

          {!localCapable && <span>This operation currently requires the Docker SageMath service. Symbolic and polynomial operations can use either backend.</span>}

        {matrixOperation ? <label style={{ display: "grid", gap: 4 }}>
          <span style={{ fontWeight: 600 }}>Square matrix (JSON, up to 8 × 8)</span>
          <textarea value={matrixText} disabled={busy !== "none"} onChange={(event) => setMatrixText(event.target.value)}
            rows={3} style={{ ...fieldStyle, resize: "vertical" }} />
        </label> : groebnerOperation ? <>
          <label style={{ display: "grid", gap: 4 }}>
            <span style={{ fontWeight: 600 }}>Polynomials (one per line)</span>
            <textarea value={polynomialsText} disabled={busy !== "none"} onChange={(event) => setPolynomialsText(event.target.value)}
              rows={3} style={{ ...fieldStyle, resize: "vertical" }} />
          </label>
          <label style={{ display: "grid", gap: 4 }}>
            <span style={{ fontWeight: 600 }}>Polynomial variables</span>
            <input value={groebnerVariablesText} disabled={busy !== "none"} onChange={(event) => setGroebnerVariablesText(event.target.value)} style={fieldStyle} />
          </label>
        </> : gcdOperation ? <label style={{ display: "grid", gap: 4 }}>
          <span style={{ fontWeight: 600 }}>Integers (comma separated)</span>
          <input value={gcdValuesText} disabled={busy !== "none"} onChange={(event) => setGcdValuesText(event.target.value)} style={fieldStyle} />
        </label> : inverseOperation ? <>
          <label style={{ display: "grid", gap: 4 }}>
            <span style={{ fontWeight: 600 }}>Integer</span>
            <input value={inverseValueText} disabled={busy !== "none"} onChange={(event) => setInverseValueText(event.target.value)} style={fieldStyle} />
          </label>
          <label style={{ display: "grid", gap: 4 }}>
            <span style={{ fontWeight: 600 }}>Modulus (greater than 1)</span>
            <input value={modulusText} disabled={busy !== "none"} onChange={(event) => setModulusText(event.target.value)} style={fieldStyle} />
          </label>
        </> : localPolynomial ? <label style={{ display: "grid", gap: 4 }}>
          <span style={{ fontWeight: 600 }}>Integer coefficients (constant first)</span>
          <input value={coefficientsText} disabled={busy !== "none"} onChange={(event) => setCoefficientsText(event.target.value)} style={fieldStyle} placeholder="-1, 0, 1" />
          <span>Example: -1, 0, 1 means x² − 1. Local WSL receives only coefficients and supplies algebraic root certificates. Docker receives a polynomial built from those coefficients and currently returns roots over the rationals.</span>
        </label> : <>
        {sourceExpression && <button type="button" onClick={() => {
          setExpression(sourceExpression); setVariablesText(sourceVariables); setResponse(null); setError(null);
        }} style={{ justifySelf: "start" }}>{sourceLabel}</button>}
        <label style={{ display: "grid", gap: 4 }}>
          <span style={{ fontWeight: 600 }}>Expression</span>
          <textarea
            value={expression}
            onChange={(event) => setExpression(event.target.value)}
            rows={compact ? 2 : 3}
            style={{ ...fieldStyle, resize: "vertical" }}
          />
        </label>

        <label style={{ display: "grid", gap: 4 }}>
          <span style={{ fontWeight: 600 }}>Variables</span>
          <input value={variablesText} onChange={(event) => setVariablesText(event.target.value)} style={fieldStyle} />
        </label>
        </>}

        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {onOpenRuntimes && <button type="button" onClick={onOpenRuntimes}>Open Compute → Runtimes</button>}
          <button type="button" onClick={() => void onRun()} disabled={busy !== "none"}>
            {busy === "run" ? "Running..." : "Run"}
          </button>
          {activeJobId && <button type="button" onClick={() => void onCancel()}>Cancel</button>}
          <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <input type="checkbox" checked={showJson} onChange={(event) => setShowJson(event.target.checked)} />
            JSON
          </label>
        </div>

        {response && (
          <details style={{ padding: "6px 8px", border: "1px solid #e2e8f0", borderRadius: 6, background: "#f8fafc" }}>
            <summary role="status" style={{ cursor: "pointer", fontWeight: 700 }}>
              {response.success ? "Completed · Inspect and use result in Analysis" : "Operation failed · View technical response"}
            </summary>
            <div><strong>Success:</strong> {response.success ? "yes" : "no"}</div>
            <div><strong>Engine:</strong> {response.engine}</div>
            <div><strong>Backend:</strong> {backend === "local" ? "Local WSL" : backend === "docker" ? "Docker service" : "Private gateway"}</div>
            {response.elapsedMs != null && <div><strong>Elapsed:</strong> {response.elapsedMs}ms</div>}
            {(response.operation === "sage.polynomial.factor" || response.operation === "sage.polynomial.roots_exact") && <>
              {localSage && <div><strong>Exact reconstruction:</strong> {response.result.verified === true ? "verified" : "not verified"}</div>}
              {typeof response.result.inputHash === "string" && <div><strong>Input SHA-256:</strong> <code>{response.result.inputHash}</code></div>}
              {Array.isArray(response.result.diagnostics) && response.result.diagnostics.map((diagnostic, index) =>
                typeof diagnostic === "string" ? <div key={index}><strong>Diagnostic:</strong> {diagnostic}</div> : null
              )}
            </>}
            {response.operation === "sage.polynomial.roots_exact" && Array.isArray(response.result.roots) && <div>
              <strong>{backend === "local"
                ? `Algebraic roots (${String(response.result.rootCount ?? "?")} counting multiplicity)`
                : `Rational roots (${response.result.roots.length} distinct)`}</strong>
              {response.result.roots.map((item, index) => {
                if (!item || typeof item !== "object") return null;
                const root = item as Record<string, unknown>;
                return <div key={index} style={{ marginTop: 4 }}>
                  <code>{String(root.approximation ?? root.value ?? "?")}</code> · multiplicity {String(root.multiplicity ?? "?")}
                  {Array.isArray(root.minimalPolynomialCoefficients) && <div>Minimal polynomial (constant first): <code>{root.minimalPolynomialCoefficients.join(", ")}</code></div>}
                  {root.isolatingInterval != null && <div>Isolating interval: <code>{String(root.isolatingInterval)}</code></div>}
                </div>;
              })}
            </div>}
            <pre style={{ margin: "6px 0 0", whiteSpace: "pre-wrap", fontFamily: fieldStyle.fontFamily }}>
              {showJson ? JSON.stringify(response, null, 2) : resultText(response)}
            </pre>
            {response.latex && <div style={{ marginTop: 6, wordBreak: "break-word" }}><strong>LaTeX:</strong> {response.latex}</div>}
          </details>
        )}

        {error && <div style={{ color: "#b42318" }}>{error}</div>}
      </div>
    </details>
  );
};

export default SageSymbolicPanel;
