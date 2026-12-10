import { useEffect, useRef, useState } from "react";
import { MAX_SAGE_PADIC_PRECISION, buildAlgebraOperationRequest, createAlgebraObjectRecord, createProjectAlgebraEvidence,
  formatSagePadicEntry, formatSagePadicHensel,
  createProjectAlgebraObjectId, parsePadicRationalText, parseSagePadicInput, upsertMath3DProjectAlgebraObject,
  type AlgebraObjectRecord, type Math3DProject, type ProjectAlgebraEvidence, type SagePadicResult } from "@math3d/core";
import { sageExecutionRegistry, type SageOperationHandle } from "../../services/sageOperationExecution";
import { exactFraction, padicComparisonBaseline } from "./numberTheoryStudy";
import SagePadicDigits from "./SagePadicDigits";
import { padicExamples, type PadicExampleId } from "./examples/padicExamples";

type Props = {
  project: Math3DProject | null;
  selected: ProjectAlgebraEvidence | null;
  runtimeBlock: string | null;
  onCreateField: () => void;
  onClearStudy: () => void;
  onSaveEvidence: (evidence: ProjectAlgebraEvidence, newParent?: AlgebraObjectRecord) => void | Promise<void>;
  onSaved: (id: string) => void;
};
const calculationLabels = { a: "a", b: "b", sum: "Sum", product: "Product" } as const;
const calculations = ["a", "b", "sum", "product"] as const;
type OperandDraft = { a: string; b: string };
type SavedStudyRun = { study: ProjectAlgebraEvidence } & ({ precision: number } | { operands: OperandDraft });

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
  const [tableRun, setTableRun] = useState(false);
  const [operandDraft, setOperandDraft] = useState<OperandDraft | null>(null);
  const [exampleChoice, setExampleChoice] = useState<PadicExampleId>("hensel");
  const [loadedExample, setLoadedExample] = useState<PadicExampleId | null>(null);
  const [calculation, setCalculation] = useState<(typeof calculations)[number]>("sum");
  const [rerunPrecision, setRerunPrecision] = useState<number | null>(null);
  const [comparison, setComparison] = useState<{ studyId: string; baselineId: string } | null>(null);
  const active = useRef<SageOperationHandle | null>(null);
  const generation = useRef(0);

  const cancel = () => {
    generation.current += 1;
    active.current?.cancel();
    active.current = null;
  };
  const cancelRun = () => {
    cancel();
    setBusy(false);
    setMessage("p-adic operation cancelled.");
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
    setLoadedExample(null);
    setRerunPrecision(null);
    setOperandDraft(null);
  }, [selected?.id]);

  const kind = domain === "Zp" ? "integer-ring" : "rational-field";
  const parentLabel = domain === "Zp" ? "ℤ" : "ℚ";
  const parent = project?.algebraObjects?.find((entry) => !entry.archived &&
    entry.revisions.at(-1)?.kind === kind)?.revisions.at(-1);
  const sample = loadedExample ? padicExamples[loadedExample] : null;
  const result = selected ? selected.result as SagePadicResult : sample?.result ?? null;
  const runBlock = project ? runtimeBlock : "Open or create a project to run and save a study.";
  const priorStudy = selected ? padicComparisonBaseline(project, selected,
    comparison?.studyId === selected.id ? comparison.baselineId : undefined) : undefined;
  const prior = priorStudy?.result as SagePadicResult | undefined;
  const higherPrecisions = selected && result
    ? Array.from({ length: MAX_SAGE_PADIC_PRECISION - result.precision }, (_, index) => result.precision + index + 1)
    : [];
  const savedParent = selected && project?.algebraObjects?.find((entry) => entry.id === selected.request.target.objectId);
  const canRerun = savedParent && !savedParent.archived && savedParent.revisions.length === selected?.request.target.revision;
  const savedOperands = selected && result
    ? { a: exactFraction(result.entries.a.source), b: exactFraction(result.entries.b.source) }
    : null;
  const editedOperands = operandDraft ?? savedOperands;
  const operandsChanged = !!(editedOperands && savedOperands &&
    (editedOperands.a.trim() !== savedOperands.a || editedOperands.b.trim() !== savedOperands.b));
  const canRecalculate = !!(selected && canRerun && !runBlock && !busy && operandsChanged);
  const runStatus = message && <div role="status" data-testid="padic-run-status">{message}</div>;

  const loadExample = () => {
    const preset = padicExamples[exampleChoice];
    const { domain, prime, precision, entries, hensel } = preset.result;
    onClearStudy();
    setDomain(domain);
    setPrime(String(prime));
    setPrecision(String(precision));
    setA(exactFraction(entries.a.source));
    setB(exactFraction(entries.b.source));
    setPolynomial(hensel?.coefficients.join(", ") ?? "");
    setSeed(hensel ? String(hensel.seed) : "");
    setCalculation(preset.calculation);
    setLoadedExample(exampleChoice);
    setMessage("");
    setOperandDraft(null);
  };

  const run = async (savedRun?: SavedStudyRun) => {
    if (!project || runtimeBlock || busy) return;
    const token = ++generation.current;
    const newOperands = savedRun && "operands" in savedRun ? savedRun.operands : null;
    const refinement = savedRun && "precision" in savedRun ? savedRun : null;
    setTableRun(!!newOperands);
    setMessage("");
    setBusy(true);
    try {
      let working = project;
      let newParent: AlgebraObjectRecord | undefined;
      let request;
      if (savedRun) {
        const input = parseSagePadicInput(savedRun.study.request.params);
        request = buildAlgebraOperationRequest(project, input.target, "sage.numberTheory.padic", "docker", {
          prime: input.prime, precision: refinement?.precision ?? input.precision, hensel: input.hensel,
          a: newOperands ? parsePadicRationalText(newOperands.a) : input.a,
          b: newOperands ? parsePadicRationalText(newOperands.b) : input.b,
        });
      } else {
        if (!/^[0-9]+$/.test(prime.trim()) || !/^[0-9]+$/.test(precision.trim()))
          throw new TypeError("Prime and precision must be whole numbers.");
        if (polynomial.trim() && !/^[0-9]+$/.test(seed.trim()))
          throw new TypeError("Enter a residue seed for Hensel lifting.");

        const record = parent ?? createAlgebraObjectRecord({
          id: createProjectAlgebraObjectId(project.identity.id, crypto.randomUUID()),
          label: domain === "Zp" ? "ZZ" : "QQ", revision: 1, definition: { kind },
        });
        if (!parent) {
          newParent = record;
          working = upsertMath3DProjectAlgebraObject(project, newParent);
        }
        request = buildAlgebraOperationRequest(working, { objectId: record.id, revision: record.revision },
          "sage.numberTheory.padic", "docker", {
            prime: Number(prime.trim()), precision: Number(precision.trim()),
            a: parsePadicRationalText(a), b: parsePadicRationalText(b),
            hensel: polynomial.trim() ? { coefficients: polynomial.split(",").map((item) => item.trim()),
              seed: Number(seed.trim()) } : null,
          });
      }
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
        setComparison(refinement ? { studyId: saved.id, baselineId: refinement.study.id } : null);
        onSaved(saved.id);
        setLoadedExample(null);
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
      <label className="sage-padic-example">Example <select value={exampleChoice} disabled={busy}
        onChange={(event) => setExampleChoice(event.target.value as PadicExampleId)}>
        {Object.entries(padicExamples).map(([id, example]) => <option key={id} value={id}>{example.label}</option>)}
      </select></label>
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
      {busy && !tableRun && <button type="button" onClick={cancelRun}>Cancel</button>}
    </div>
    {runBlock && <p id="sage-padic-run-block" className="sage-study-note">{runBlock}</p>}
    {!tableRun && runStatus}
    {result && <section data-testid="padic-saved-result" aria-label="p-adic result" className="sage-study">
      <h3>{selected ? "Saved result" : `Example result · precomputed with SageMath ${sample?.sageVersion}`}</h3>
      {!selected && sample && <p>{sample.detail}</p>}
      <strong>{result.domain === "Zp" ? "ℤ" : "ℚ"}ₚ at p={result.prime} · requested precision {result.precision} digits</strong>
      {selected && (higherPrecisions.length ? <div className="sage-study-actions sage-padic-refinement">
        <label>Higher precision <select value={rerunPrecision ?? higherPrecisions[0]}
          disabled={busy || !!runBlock || !canRerun} onChange={(event) => setRerunPrecision(Number(event.target.value))}>
          {higherPrecisions.map((value) => <option value={value} key={value}>{value} digits</option>)}
        </select></label>
        <button type="button" disabled={busy || !!runBlock || !canRerun}
          onClick={() => { void run({ study: selected, precision: rerunPrecision ?? higherPrecisions[0] }); }}>
          Rerun at higher precision</button>
        {!canRerun && <p className="sage-study-note">Rerunning requires an active parent at the saved revision.</p>}
      </div> : <p className="sage-study-note">Maximum requested precision reached ({MAX_SAGE_PADIC_PRECISION} digits).</p>)}
      <form className="sage-study" onSubmit={(event) => {
        event.preventDefault();
        if (canRecalculate && selected && editedOperands)
          void run({ study: selected, operands: editedOperands });
      }}>
        <div className="sage-study-table"><table><thead><tr><th>Value</th><th>Exact source</th>
          <th>p-adic display</th><th>Valuation</th><th>Absolute precision</th>
          <th>Relative precision</th><th>Zero status</th></tr></thead><tbody>
          {calculations.map((key) => {
            const item = result.entries[key];
            const source = exactFraction(item.source);
            return <tr key={key} className="sage-padic-calculation" data-selected={calculation === key}
              onClick={() => setCalculation(key)}>
              <th scope="row"><button type="button" aria-pressed={calculation === key}>{calculationLabels[key]}</button></th>
              <td>{editedOperands && (key === "a" || key === "b") ? <>
                <input className="sage-padic-operand" aria-label={`Edit operand ${key} in results`}
                  value={editedOperands[key]} disabled={busy || !canRerun}
                  onChange={(event) => setOperandDraft({ ...editedOperands, [key]: event.target.value })} />
                {editedOperands[key].trim() !== source && <small className="sage-study-note sage-padic-saved-operand">Saved: {source}</small>}
              </> : source}</td><td>{formatSagePadicEntry(item, result.prime)}</td>
              <td>{item.zeroStatus === "exact-zero" ? "∞" : item.valuation ?? "unknown"}</td>
              <td>{item.absolutePrecision === null ? "∞" : item.absolutePrecision}</td>
              <td>{item.zeroStatus === "exact-zero" ? "—" : item.relativePrecision}</td>
              <td>{item.zeroStatus}{item.precisionLost ? " · precision lost" : ""}</td>
            </tr>;
          })}
        </tbody></table></div>
        {selected && <div className="sage-study-actions">
          <button type="submit" className="sage-study-primary" disabled={!canRecalculate}>
            {busy && tableRun ? "Recalculating…" : "Recalculate"}</button>
          {busy && tableRun && <button type="button" onClick={cancelRun}>Cancel</button>}
          {operandsChanged && <p className="sage-study-note">Recalculate to save the edited operands with this study’s settings.</p>}
        </div>}
        {tableRun && runStatus}
      </form>
      <SagePadicDigits label={calculationLabels[calculation]} prime={result.prime}
        entry={result.entries[calculation]} precision={result.precision}
        baseline={prior && { entry: prior.entries[calculation], precision: prior.precision }} />
      <small>O(p<sup>N</sup>) gives the cutoff at power N. Digits at that power and above are unknown.</small>
      {result.hensel && <div>Hensel root of [{result.hensel.coefficients.join(", ")}], seed {result.hensel.seed}:
        residue {result.hensel.rootResidue} modulo {result.hensel.modulus}; absolute precision {result.hensel.absolutePrecision},
        relative precision {result.hensel.relativePrecision}; {result.hensel.zeroStatus}. {formatSagePadicHensel(result.hensel, result.prime)}</div>}
    </section>}
  </section>;
}
