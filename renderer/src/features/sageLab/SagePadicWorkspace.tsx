import { useEffect, useRef, useState } from "react";
import { buildAlgebraOperationRequest, createAlgebraObjectRecord, createProjectAlgebraEvidence,
  createProjectAlgebraObjectId, parsePadicRationalText, parseSagePadicInput, upsertMath3DProjectAlgebraObject,
  type AlgebraObjectRecord, type Math3DProject, type ProjectAlgebraEvidence, type SagePadicResult } from "@math3d/core";
import { sageExecutionRegistry, type SageOperationHandle } from "../../services/sageOperationExecution";
import { exactFraction } from "./numberTheoryStudy";
import example from "./examples/sage-padic-zp-sage95.json";

type Props = {
  project: Math3DProject | null;
  selected: ProjectAlgebraEvidence | null;
  runtimeBlock: string | null;
  onCreateField: () => void;
  onClearStudy: () => void;
  onSaveEvidence: (evidence: ProjectAlgebraEvidence, newParent?: AlgebraObjectRecord) => void | Promise<void>;
  onSaved: (id: string) => void;
};

export default function SagePadicWorkspace({ project, selected, runtimeBlock, onCreateField, onClearStudy,
  onSaveEvidence, onSaved }: Props) {
  const [domain, setDomain] = useState<"Zp" | "Qp">("Zp");
  const [prime, setPrime] = useState("7");
  const [precision, setPrecision] = useState("6");
  const [a, setA] = useState("3");
  const [b, setB] = useState("4");
  const [polynomial, setPolynomial] = useState("");
  const [seed, setSeed] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [showExample, setShowExample] = useState(false);
  const active = useRef<SageOperationHandle | null>(null);
  const generation = useRef(0);

  const cancel = () => {
    generation.current += 1;
    active.current?.cancel();
    active.current = null;
  };
  useEffect(() => cancel, []);
  useEffect(() => {
    if (!selected) return;
    cancel();
    setBusy(false);
    const input = parseSagePadicInput(selected.request.params);
    setDomain(input.domain);
    setPrime(String(input.prime));
    setPrecision(String(input.precision));
    setA(exactFraction(input.a));
    setB(exactFraction(input.b));
    setPolynomial(input.hensel?.coefficients.join(", ") ?? "");
    setSeed(input.hensel ? String(input.hensel.seed) : "");
    setShowExample(false);
  }, [selected?.id]);

  const kind = domain === "Zp" ? "integer-ring" : "rational-field";
  const parentLabel = domain === "Zp" ? "ℤ" : "ℚ";
  const parent = project?.algebraObjects?.find((entry) => !entry.archived &&
    entry.revisions.at(-1)?.kind === kind)?.revisions.at(-1);
  const result = selected ? selected.result as SagePadicResult : showExample ? example as SagePadicResult : null;
  const runBlock = project ? runtimeBlock : "Open or create a project to run and save a study.";

  const loadExample = () => {
    onClearStudy();
    setDomain("Zp");
    setPrime(String(example.prime));
    setPrecision(String(example.precision));
    setA(exactFraction(example.entries.a.source));
    setB(exactFraction(example.entries.b.source));
    setPolynomial(example.hensel.coefficients.join(", "));
    setSeed(String(example.hensel.seed));
    setShowExample(true);
    setMessage("");
  };

  const run = async () => {
    if (!project || runtimeBlock || busy) return;
    const token = ++generation.current;
    setMessage("");
    setBusy(true);
    try {
      if (!/^[0-9]+$/.test(prime.trim()) || !/^[0-9]+$/.test(precision.trim()))
        throw new TypeError("Prime and precision must be whole numbers.");
      if (polynomial.trim() && !/^[0-9]+$/.test(seed.trim()))
        throw new TypeError("Enter a residue seed for Hensel lifting.");

      const record = parent ?? createAlgebraObjectRecord({
        id: createProjectAlgebraObjectId(project.identity.id, crypto.randomUUID()),
        label: domain === "Zp" ? "ZZ" : "QQ", revision: 1, definition: { kind },
      });
      const newParent = parent ? undefined : record;
      const working = newParent ? upsertMath3DProjectAlgebraObject(project, newParent) : project;
      const request = buildAlgebraOperationRequest(working, { objectId: record.id, revision: record.revision },
        "sage.numberTheory.padic", "docker", {
          prime: Number(prime.trim()), precision: Number(precision.trim()),
          a: parsePadicRationalText(a), b: parsePadicRationalText(b),
          hensel: polynomial.trim() ? { coefficients: polynomial.split(",").map((item) => item.trim()),
            seed: Number(seed.trim()) } : null,
        });
      const handle = sageExecutionRegistry.run({ operation: request.operation, params: request.params,
        backend: request.backend });
      active.current = handle;
      const { response, broker } = await handle.promise;
      if (token !== generation.current) return;
      if (!broker.ok || !response.success) throw new Error(response.error ?? "Sage p-adic operation failed.");
      if (response.engine !== "sagemath" || response.operation !== request.operation || !response.engineVersion)
        throw new Error("Sage response lacks matching operation and version provenance.");
      const saved = createProjectAlgebraEvidence(project.identity.id, working.algebraObjects ?? [], request,
        response.result, { engine: "sagemath", version: response.engineVersion, backend: "docker",
          jobId: handle.jobId, elapsedMs: response.elapsedMs ?? 0, warnings: response.warnings });
      await onSaveEvidence(saved, newParent);
      if (token === generation.current) {
        onSaved(saved.id);
        setShowExample(false);
        setMessage("Saved precision-explicit p-adic evidence to Project.");
      }
    } catch (error) {
      if (token === generation.current) setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      if (token === generation.current) { setBusy(false); active.current = null; }
    }
  };

  return <section data-testid="number-theory-padic-workspace" aria-label="p-adic workspace" className="sage-study">
    <div className="sage-study-actions">
      <h2>p-adic workspace</h2>
      <button type="button" disabled={busy} onClick={loadExample}>Try an example</button>
      {project && !project.algebraObjects?.some((entry) => !entry.archived && entry.revisions.at(-1)?.kind === "number-field") &&
        <button type="button" disabled={busy} onClick={onCreateField}>Create a number field</button>}
    </div>
    <fieldset className="sage-structure-grid sage-study-fields" disabled={busy} aria-label="p-adic study inputs">
      <label>Domain<select value={domain} onChange={(event) => setDomain(event.target.value as "Zp" | "Qp")}>
        <option value="Zp">ℤₚ · p-adic integers</option><option value="Qp">ℚₚ · p-adic field</option>
      </select></label>
      <label>Prime p<input inputMode="numeric" value={prime} onChange={(event) => setPrime(event.target.value)} /></label>
      <label>Precision digits N<input inputMode="numeric" value={precision}
        onChange={(event) => setPrecision(event.target.value)} /></label>
      <label>Operand a<input value={a} onChange={(event) => setA(event.target.value)} /></label>
      <label>Operand b<input value={b} onChange={(event) => setB(event.target.value)} /></label>
    </fieldset>
    <small>{domain === "Zp" ? "Enter exact integers." : "Enter exact reduced fractions such as 1/5."}
      {parent ? ` Pinned parent: ${parent.label}@${parent.revision}.` : project ? ` Saving a study also creates its ${parentLabel} parent.` : ""}</small>
    <details>
      <summary>Optional simple-root Hensel lift</summary>
      <fieldset className="sage-structure-grid sage-study-fields" disabled={busy} aria-label="Hensel lift inputs">
        <label>Polynomial coefficients, constant first<input value={polynomial}
          onChange={(event) => setPolynomial(event.target.value)} /></label>
        <label>Root seed modulo p<input inputMode="numeric" value={seed} onChange={(event) => setSeed(event.target.value)} /></label>
      </fieldset>
      <small>Enter a polynomial and a simple root modulo p, or clear the coefficients to run arithmetic only.</small>
    </details>
    <div className="sage-study-actions">
      <button type="button" className="sage-study-primary" disabled={!!runBlock || busy}
        aria-describedby={runBlock ? "sage-padic-run-block" : undefined} onClick={() => { void run(); }}>
        {busy ? "Running…" : "Run and save p-adic study"}</button>
      {busy && <button type="button" onClick={() => { cancel(); setBusy(false); setMessage("p-adic operation cancelled."); }}>Cancel</button>}
    </div>
    {runBlock && <p id="sage-padic-run-block" className="sage-study-note">{runBlock}</p>}
    {message && <div role="status" data-testid="padic-run-status">{message}</div>}
    {result && <section data-testid="padic-saved-result" aria-label="p-adic result" className="sage-study">
      <h3>{selected ? "Saved result" : "Example result · precomputed with SageMath 9.5"}</h3>
      <strong>{result.domain === "Zp" ? "ℤ" : "ℚ"}ₚ at p={result.prime} · requested precision {result.precision} digits</strong>
      <div className="sage-study-table"><table><thead><tr><th>Value</th><th>Exact source</th>
        <th>p-adic display</th><th>Valuation</th><th>Absolute precision</th>
        <th>Relative precision</th><th>Zero status</th><th>Unit digits</th></tr></thead><tbody>
        {(["a", "b", "sum", "product"] as const).map((key) => {
          const item = result.entries[key];
          return <tr key={key}><th scope="row">{key}</th>
            <td>{exactFraction(item.source)}</td><td>{item.text}</td>
            <td>{item.valuation ?? "unknown"}</td><td>{item.absolutePrecision === null ? "∞" : item.absolutePrecision}</td>
            <td>{item.relativePrecision}</td><td>{item.zeroStatus}{item.precisionLost ? " · precision lost" : ""}</td>
            <td>{item.digits.length ? `[${item.digits.join(", ")}]` : "—"}</td></tr>;
        })}
      </tbody></table></div>
      <small>O(p<sup>N</sup>) denotes an approximation that is zero modulo p<sup>N</sup>. Its exact value may be nonzero.</small>
      {result.hensel && <div>Hensel root of [{result.hensel.coefficients.join(", ")}], seed {result.hensel.seed}:
        residue {result.hensel.rootResidue} modulo {result.hensel.modulus}; absolute precision {result.hensel.absolutePrecision},
        relative precision {result.hensel.relativePrecision}; {result.hensel.zeroStatus}. {result.hensel.text}</div>}
    </section>}
  </section>;
}
