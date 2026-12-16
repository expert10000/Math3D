import { useEffect, useRef, useState } from "react";
import { MAX_SAGE_PADIC_PRECISION, buildAlgebraOperationRequest, createAlgebraObjectRecord, createProjectAlgebraEvidence,
  formatSagePadicEntry, formatSagePadicHensel, sagePadicHenselEntry,
  createProjectAlgebraObjectId, parsePadicRationalText, parseSagePadicInput, upsertMath3DProjectAlgebraObject,
  type AlgebraObjectRecord, type Math3DProject, type ProjectAlgebraEvidence, type SagePadicResult } from "@math3d/core";
import { sageExecutionRegistry, type SageOperationHandle } from "../../services/sageOperationExecution";
import { exactFraction, padicComparisonBaselines } from "./numberTheoryStudy";
import SagePadicDigits from "./SagePadicDigits";
import SageHenselSeedScan from "./SageHenselSeedScan";
import SageSingularHenselResult from "./SageSingularHenselResult";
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
const calculationLabels = { a: "a", b: "b", sum: "Sum", product: "Product", hensel: "Hensel root" } as const;
const calculations = ["a", "b", "sum", "product"] as const;
const initialDraft = { domain: "Zp" as "Zp" | "Qp", prime: "7", precision: "6",
  a: "3", b: "4", polynomial: "", seed: "" };

export default function SagePadicWorkspace({ project, selected, runtimeBlock, onCreateField, onClearStudy,
  onSaveEvidence, onSaved }: Props) {
  const [draft, setDraft] = useState(initialDraft);
  const [editingStudy, setEditingStudy] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [exampleChoice, setExampleChoice] = useState<PadicExampleId>("hensel");
  const [loadedExample, setLoadedExample] = useState<PadicExampleId | null>(null);
  const [calculation, setCalculation] = useState<keyof typeof calculationLabels>("sum");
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

  const { domain, prime, precision, a, b, polynomial, seed } = draft;
  const editing = !!selected && editingStudy === selected.id;
  const showDraft = !selected || editing;
  const savedInput = selected ? parseSagePadicInput(selected.request.params) : null;
  const kind = domain === "Zp" ? "integer-ring" : "rational-field";
  const parentLabel = domain === "Zp" ? "ℤ" : "ℚ";
  const savedParent = savedInput && project?.algebraObjects?.find((entry) => entry.id === savedInput.target.objectId);
  const canRerun = !!(savedInput && savedParent && !savedParent.archived &&
    savedParent.revisions.at(-1)?.revision === savedInput.target.revision);
  const parent = editing && savedInput?.domain === domain && canRerun ? savedParent?.revisions.at(-1)
    : project?.algebraObjects?.find((entry) => !entry.archived &&
      entry.revisions.at(-1)?.kind === kind)?.revisions.at(-1);
  const sample = loadedExample ? padicExamples[loadedExample] : null;
  const result = selected ? selected.result as SagePadicResult : sample?.result ?? null;
  const runBlock = project ? runtimeBlock : "Open or create a project to run and save a study.";
  const baselineId = comparison?.studyId === selected?.id ? comparison?.baselineId : undefined;
  const baselines = selected ? padicComparisonBaselines(project, selected, baselineId) : [];
  const priorStudy = (baselines.find(([, study]) => study.id === baselineId) ?? baselines[0])?.[1];
  const prior = priorStudy?.result as SagePadicResult | undefined;
  const root = result?.hensel;
  const previousRoot = prior?.hensel;
  const simpleMatch = root && "rootResidue" in root && previousRoot && "rootResidue" in previousRoot
    ? BigInt(root.rootResidue) % BigInt(previousRoot.modulus) === BigInt(previousRoot.rootResidue)
    : null;
  const activeCalculation = calculation === "hensel" && !result?.hensel ? "sum" : calculation;
  const digitEntry = (study: SagePadicResult | undefined | null) => study && (activeCalculation === "hensel"
    ? study.hensel && "rootResidue" in study.hensel && sagePadicHenselEntry(study.hensel, study.prime)
    : study.entries[activeCalculation]);
  const entry = digitEntry(result);
  const priorEntry = digitEntry(prior);
  const higherPrecisions = selected && result
    ? Array.from({ length: MAX_SAGE_PADIC_PRECISION - result.precision }, (_, index) => result.precision + index + 1)
    : [];
  const runStatus = message && <div role="status" data-testid="padic-run-status">{message}</div>;

  const updateDraft = <K extends keyof typeof initialDraft>(key: K, value: (typeof initialDraft)[K]) => {
    setDraft(current => ({ ...current, [key]: value }));
    setLoadedExample(null);
    setMessage("");
  };
  const startNewStudy = () => {
    onClearStudy();
    setEditingStudy(null);
    setDraft(initialDraft);
    setLoadedExample(null);
    setCalculation("sum");
    setMessage("");
  };
  const editSavedStudy = () => {
    if (!selected || !savedInput) return;
    setDraft({ domain: savedInput.domain, prime: String(savedInput.prime), precision: String(savedInput.precision),
      a: exactFraction(savedInput.a), b: exactFraction(savedInput.b),
      polynomial: savedInput.hensel?.coefficients.join(", ") ?? "",
      seed: savedInput.hensel ? String(savedInput.hensel.seed) : "" });
    setEditingStudy(selected.id);
    setMessage("");
  };
  const loadExample = () => {
    const preset = padicExamples[exampleChoice];
    const { domain, prime, precision, entries, hensel } = preset.result;
    setDraft({ domain, prime: String(prime), precision: String(precision), a: exactFraction(entries.a.source),
      b: exactFraction(entries.b.source), polynomial: hensel?.coefficients.join(", ") ?? "",
      seed: hensel ? String(hensel.seed) : "" });
    setCalculation(preset.calculation);
    setLoadedExample(exampleChoice);
    setMessage("");
  };

  const run = async (higherPrecision?: number) => {
    if (!project || runtimeBlock || busy ||
        (higherPrecision === undefined ? !showDraft : showDraft || !savedInput || !canRerun)) return;
    const token = ++generation.current;
    setMessage("");
    setBusy(true);
    try {
      let working = project;
      let newParent: AlgebraObjectRecord | undefined;
      let request;
      if (higherPrecision !== undefined && savedInput) {
        request = buildAlgebraOperationRequest(project, savedInput.target, "sage.numberTheory.padic", "docker", {
          prime: savedInput.prime, precision: higherPrecision, hensel: savedInput.hensel,
          a: savedInput.a, b: savedInput.b,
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
      if (!broker.ok || !response.success) {
        if (response.error?.includes("Hensel seed must be a simple root modulo p."))
          throw new Error("This Sage worker only supports simple seeds. Rebuild and restart the direct Sage worker for singular seeds.");
        throw new Error(response.error ?? "Sage p-adic operation failed.");
      }
      if (response.engine !== "sagemath" || response.operation !== request.operation || !response.engineVersion)
        throw new Error("Sage response lacks matching operation and version provenance.");
      const saved = createProjectAlgebraEvidence(project.identity.id, working.algebraObjects ?? [], request,
        response.result, { engine: "sagemath", version: response.engineVersion, backend: "docker",
          jobId: handle.jobId, elapsedMs: response.elapsedMs ?? 0, warnings: response.warnings });
      await onSaveEvidence(saved, newParent);
      if (token === generation.current) {
        setComparison(higherPrecision !== undefined && selected ? { studyId: saved.id, baselineId: selected.id } : null);
        setRerunPrecision(null);
        setEditingStudy(null);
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
      {!selected && <>
        <label className="sage-padic-example">Example <select value={exampleChoice} disabled={busy}
          onChange={(event) => setExampleChoice(event.target.value as PadicExampleId)}>
          {Object.entries(padicExamples).map(([id, example]) => <option key={id} value={id}>{example.label}</option>)}
        </select></label>
        <button type="button" disabled={busy} onClick={loadExample}>Try an example</button>
      </>}
      {selected && !editing && <>
        <button type="button" disabled={busy} onClick={startNewStudy}>New study</button>
        <button type="button" disabled={busy} onClick={editSavedStudy}>Edit as new study</button>
      </>}
      {project && !project.algebraObjects?.some((entry) => !entry.archived && entry.revisions.at(-1)?.kind === "number-field") &&
        <button type="button" disabled={busy} onClick={onCreateField}>Create a number field</button>}
    </div>
    {showDraft && <form className="sage-study" onSubmit={(event) => { event.preventDefault(); void run(); }}>
      <h3>{editing ? "Edit study inputs" : "New study inputs"}</h3>
      {editing && <p className="sage-study-note">Run these inputs to save a separate study.</p>}
      <fieldset className="sage-structure-grid sage-study-fields" disabled={busy} aria-label="p-adic study inputs">
        <label>Domain<select value={domain} onChange={(event) => updateDraft("domain", event.target.value as "Zp" | "Qp")}>
          <option value="Zp">ℤₚ · p-adic integers</option><option value="Qp">ℚₚ · p-adic field</option>
        </select></label>
        <label>Prime p<input inputMode="numeric" value={prime} aria-describedby="padic-bounds"
          onChange={(event) => updateDraft("prime", event.target.value)} /></label>
        <label>Precision digits N<input inputMode="numeric" value={precision} aria-describedby="padic-bounds"
          onChange={(event) => updateDraft("precision", event.target.value)} /></label>
        <label>Operand a<input value={a} aria-describedby="padic-operand-hint"
          onChange={(event) => updateDraft("a", event.target.value)} /></label>
        <label>Operand b<input value={b} aria-describedby="padic-operand-hint"
          onChange={(event) => updateDraft("b", event.target.value)} /></label>
      </fieldset>
      <p className="sage-study-note" id="padic-bounds">Use a prime from 2 to 31 and 2–{MAX_SAGE_PADIC_PRECISION} relative digits.</p>
      <p className="sage-study-note" id="padic-operand-hint">{domain === "Zp" ? "Enter exact integers up to 15 digits."
        : "Enter integers or reduced fractions such as 1/5, up to 15 digits per numerator and denominator."}</p>
      {project && <p className="sage-study-note">{parent ? `Pinned parent: ${parent.label}@${parent.revision}.`
        : `Saving a study also creates its ${parentLabel} parent.`}</p>}
      <details open={editing && !!savedInput?.hensel}>
        <summary>Optional Hensel lift</summary>
        <fieldset className="sage-structure-grid sage-study-fields" disabled={busy} aria-label="Hensel lift inputs">
          <label>Polynomial coefficients, constant first<input value={polynomial} aria-describedby="padic-hensel-hint"
            onChange={(event) => updateDraft("polynomial", event.target.value)} /></label>
          <label>Root seed modulo p<input inputMode="numeric" value={seed} aria-describedby="padic-hensel-hint"
            onChange={(event) => updateDraft("seed", event.target.value)} /></label>
        </fieldset>
        <small id="padic-hensel-hint">Use 2–5 comma-separated integer coefficients, up to 6 digits each, and a root from 0 to p − 1.
          Singular seeds give candidate residues. Leave the coefficients blank for arithmetic only.</small>
        <SageHenselSeedScan key={JSON.stringify([prime, precision, polynomial])} polynomial={polynomial}
          prime={prime} precision={precision} busy={busy} onChooseSeed={(chosen) => updateDraft("seed", String(chosen))} />
      </details>
      <div className="sage-study-actions">
        <button type="submit" className="sage-study-primary" disabled={!!runBlock || busy}
          aria-describedby={runBlock ? "sage-padic-run-block" : undefined}>
          {busy ? "Running…" : editing ? "Run and save as new study" : "Run and save p-adic study"}</button>
        {editing && <button type="button" disabled={busy} onClick={() => {
          setEditingStudy(null);
          setMessage("");
        }}>Discard changes</button>}
        {busy && <button type="button" onClick={cancelRun}>Cancel</button>}
      </div>
    </form>}
    {runBlock && <p id="sage-padic-run-block" className="sage-study-note">{runBlock}</p>}
    {runStatus}
    {result && <section data-testid="padic-saved-result" aria-label="p-adic result" className="sage-study">
      <h3>{selected ? "Saved result" : `Example result · precomputed with SageMath ${sample?.sageVersion}`}</h3>
      {!selected && sample && <p>{sample.detail}</p>}
      <strong>{result.domain === "Zp" ? "ℤ" : "ℚ"}ₚ at p={result.prime} · requested precision {result.precision} digits</strong>
      {selected && !editing && (higherPrecisions.length ? <div className="sage-study-actions sage-padic-refinement">
        <label>Higher precision <select value={rerunPrecision ?? higherPrecisions[0]}
          disabled={busy || !!runBlock || !canRerun} onChange={(event) => setRerunPrecision(Number(event.target.value))}>
          {higherPrecisions.map((value) => <option value={value} key={value}>{value} digits</option>)}
        </select></label>
        <button type="button" disabled={busy || !!runBlock || !canRerun}
          onClick={() => { void run(rerunPrecision ?? higherPrecisions[0]); }}>
          {busy ? "Running…" : "Rerun at higher precision"}</button>
        {busy && <button type="button" onClick={cancelRun}>Cancel</button>}
        {!canRerun && <p className="sage-study-note">Rerunning requires an active parent at the saved revision.</p>}
      </div> : <p className="sage-study-note">Maximum requested precision reached ({MAX_SAGE_PADIC_PRECISION} digits).</p>)}
      <div className="sage-study-table"><table><thead><tr><th>Value</th><th>Exact source</th>
          <th>p-adic display</th><th>Valuation</th><th>Absolute precision</th>
          <th>Relative precision</th><th>Zero status</th></tr></thead><tbody>
          {calculations.map((key) => {
            const item = result.entries[key];
            const source = exactFraction(item.source);
            return <tr key={key} className="sage-padic-calculation" data-selected={activeCalculation === key}
              onClick={() => setCalculation(key)}>
              <th scope="row"><button type="button" aria-pressed={activeCalculation === key}>{calculationLabels[key]}</button></th>
              <td>{source}</td><td>{formatSagePadicEntry(item, result.prime)}</td>
              <td>{item.zeroStatus === "exact-zero" ? "∞" : item.valuation ?? "unknown"}</td>
              <td>{item.absolutePrecision === null ? "∞" : item.absolutePrecision}</td>
              <td>{item.zeroStatus === "exact-zero" ? "—" : item.relativePrecision}</td>
              <td>{item.zeroStatus}{item.precisionLost ? " · precision lost" : ""}</td>
            </tr>;
          })}
      </tbody></table></div>
      {root && <div>
        <button type="button" aria-pressed={activeCalculation === "hensel"}
          onClick={() => setCalculation("hensel")}>{"kind" in root ? "Hensel candidates" : "Hensel root"}</button>{" "}
        of [{root.coefficients.join(", ")}], seed {root.seed}.{" "}
        {"kind" in root ? <span>{root.rootResidues.length} candidate residues modulo {root.modulus}.</span>
          : <span>Residue {root.rootResidue} modulo {root.modulus}. Absolute precision {root.absolutePrecision},
            relative precision {root.relativePrecision}. {root.zeroStatus}. {formatSagePadicHensel(root, result.prime)}</span>}
      </div>}
      {selected && baselines.length > 1 && <div className="sage-study-actions sage-padic-refinement">
        <label>Compare with saved precision
          <select value={priorStudy?.id} disabled={busy}
            onChange={(event) => setComparison({ studyId: selected.id, baselineId: event.target.value })}>
            {baselines.map(([precision, study]) => <option key={study.id} value={study.id}>{precision} requested digits</option>)}
          </select>
        </label>
      </div>}
      {activeCalculation === "hensel" && simpleMatch !== null && <p>
        {simpleMatch ? "Certified continuation. The higher residue extends the same simple root."
          : "The higher residue does not match the earlier root at its cutoff."}
      </p>}
      {activeCalculation === "hensel" && root && "kind" in root && <SageSingularHenselResult prime={result.prime}
        current={{ roots: root, requested: result.precision }}
        earlier={prior && previousRoot && "kind" in previousRoot
          ? { roots: previousRoot, requested: prior.precision } : undefined} />}
      {entry && <SagePadicDigits label={calculationLabels[activeCalculation]} prime={result.prime}
        entry={entry} precision={result.precision}
        baseline={prior && priorEntry && (activeCalculation !== "hensel" || simpleMatch)
          ? { entry: priorEntry, precision: prior.precision } : undefined} />}
      <small>The exponent in O(p<sup>k</sup>) is the absolute cutoff. Digits at that power and above are unknown.</small>
    </section>}
  </section>;
}
