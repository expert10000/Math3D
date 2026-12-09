import { useEffect, useRef, useState } from "react";
import { buildAlgebraOperationRequest, createProjectAlgebraEvidence, parseSageLocalExtensionInput,
  type Math3DProject, type ProjectAlgebraEvidence, type SageLocalExtensionResult } from "@math3d/core";
import { sageExecutionRegistry, type SageOperationHandle } from "../../services/sageOperationExecution";
import { studyTargetLabel } from "./numberTheoryStudy";

type Props = { project: Math3DProject | null;
  selected: ProjectAlgebraEvidence | null;
  runtimeBlock: string | null;
  onCreateField: () => void;
  onSaved: (id: string) => void;
  onSaveEvidence: (evidence: ProjectAlgebraEvidence) => void | Promise<void> };

export default function SageLocalExtensionWorkspace({ project, selected, runtimeBlock,
  onCreateField, onSaved, onSaveEvidence }: Props) {
  const [fieldId, setFieldId] = useState("");
  const [prime, setPrime] = useState("3");
  const [precision, setPrecision] = useState("8");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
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
    const input = parseSageLocalExtensionInput(selected.request.params);
    setFieldId(selected.request.target.objectId);
    setPrime(String(input.prime));
    setPrecision(String(input.precision));
  }, [selected?.id]);
  const fields = (project?.algebraObjects ?? []).filter((entry) => !entry.archived &&
    entry.revisions.at(-1)?.kind === "number-field");
  const chosen = fieldId ? fields.find((entry) => entry.id === fieldId) : fields[0];
  const record = chosen?.revisions.at(-1);
  const result = selected?.result as SageLocalExtensionResult | undefined;
  const fieldLabel = selected ? studyTargetLabel(project, selected) : null;
  const runBlock = !project ? "Open or create a project to run and save a study."
    : !record ? "Select an active quadratic number field to run this study." : runtimeBlock;

  const run = async () => {
    if (!project || !chosen || !record || runtimeBlock || busy) return;
    const token = ++generation.current;
    setBusy(true); setMessage("");
    try {
      if (!/^[0-9]+$/.test(prime.trim()) || !/^[0-9]+$/.test(precision.trim()))
        throw new TypeError("Prime and precision must be whole numbers.");
      const request = buildAlgebraOperationRequest(project, { objectId: chosen.id, revision: record.revision },
        "sage.numberField.localExtensions", "docker", { prime: Number(prime), precision: Number(precision) });
      const handle = sageExecutionRegistry.run({ operation: request.operation, params: request.params,
        backend: request.backend });
      active.current = handle;
      const { response, broker } = await handle.promise;
      if (token !== generation.current) return;
      if (!broker.ok || !response.success) throw new Error(response.error ?? "Sage local-field operation failed.");
      if (response.engine !== "sagemath" || response.operation !== request.operation || !response.engineVersion)
        throw new Error("Sage response lacks matching operation and version provenance.");
      const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects ?? [], request,
        response.result, { engine: "sagemath", version: response.engineVersion, backend: "docker",
          jobId: handle.jobId, elapsedMs: response.elapsedMs ?? 0, warnings: response.warnings });
      await onSaveEvidence(evidence);
      if (token === generation.current) { onSaved(evidence.id); setMessage("Saved local-extension evidence to Project."); }
    } catch (error) { if (token === generation.current) setMessage(String((error as Error).message ?? error)); }
    finally { if (token === generation.current) { setBusy(false); active.current = null; } }
  };
  return <section data-testid="number-theory-local-extensions" className="sage-study" aria-label="Quadratic local extensions">
      <div className="sage-study-actions">
        <h2>Quadratic local extensions</h2>
        {project && !fields.length && <button type="button" onClick={onCreateField}>Create a number field</button>}
      </div>
      <p>Inspect prime ideals over p and local models over ℚₚ at a chosen precision.</p>
      <fieldset className="sage-structure-grid sage-study-fields" disabled={busy} aria-label="Local extension inputs">
        <label>Saved quadratic field<select value={chosen?.id ?? ""}
          onChange={(event) => setFieldId(event.target.value)}>
          {!chosen && <option value="" disabled>Select a field</option>}
          {fields.map((entry) => <option key={entry.id} value={entry.id}>
            {entry.revisions.at(-1)?.label}@{entry.revisions.at(-1)?.revision}</option>)}</select></label>
        <label>Rational prime p<input inputMode="numeric" value={prime}
          onChange={(event) => setPrime(event.target.value)} /></label>
        <label>ℚₚ precision digits<input inputMode="numeric" value={precision}
          onChange={(event) => setPrecision(event.target.value)} /></label>
      </fieldset>
      <small>{record ? `Pinned field: ${record.label}@${record.revision}.` : ""}
        {" "}Odd primes 3–31 and precision 2–16 are supported when p does not divide the defining power-basis index.</small>
      <div className="sage-study-actions"><button type="button" className="sage-study-primary" disabled={!!runBlock || busy}
        aria-describedby={runBlock ? "sage-local-run-block" : undefined}
        onClick={() => { void run(); }}>{busy ? "Running…" : "Run and save local extensions"}</button>
        {busy && <button type="button" onClick={() => { cancel();
          setBusy(false); setMessage("Local-extension operation cancelled."); }}>Cancel</button>}</div>
      {message && <div role="status" data-testid="local-extension-run-status">{message}</div>}
      {runBlock && <p id="sage-local-run-block" className="sage-study-note">{runBlock}</p>}
      {result && <section data-testid="local-extension-saved-result" aria-label="Saved local extensions"
        style={{ display: "grid", gap: 8 }}>
        <h3>Saved result</h3>
        <strong>{fieldLabel} at p={result.prime} · {result.splitting}</strong>
        <div>Global field discriminant {result.fieldDiscriminant}; defining polynomial coefficients
          [{result.polynomial.join(", ")}]. Base ℚₚ precision {result.precision} digits.</div>
        <div role="list" style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "stretch" }}>
          <div role="listitem" style={{ padding: 8, border: "1px solid #cbd5e1", borderRadius: 6 }}>
            Global field {fieldLabel}</div>
          <span aria-hidden="true">→</span>
          {result.branches.map((branch, index) => <div role="listitem" key={`${branch.ideal}-${index}`}
            style={{ display: "grid", gap: 3, padding: 8, border: "1px solid #cbd5e1", borderRadius: 6,
              minWidth: 220, maxWidth: 360 }}>
            <strong>Prime ideal P{index + 1} → {branch.model === "base" ? "ℚₚ" : "quadratic ℚₚ model"}</strong>
            <span>{branch.ideal}; norm {branch.idealNorm}</span>
            <span>Ramification e={branch.ramificationIndex}; residue degree f={branch.residueDegree};
              local degree {branch.localDegree}</span>
            <span>Residue field order {branch.residueOrder}; generator residue {branch.generatorResidue}</span>
            <span>Uniformizer {branch.uniformizer} (valuation {branch.uniformizerValuation});
              v(p)={branch.basePrimeValuation}</span>
            {branch.rootResidue !== null && <span>Generator root {branch.rootResidue} modulo
              {result.prime}^{result.precision}; absolute precision {branch.rootPrecision}</span>}
            <small>{branch.localField}</small>
          </div>)}
        </div>
        <small>Finite-precision local models are tied to these prime ideals by residue data. A canonical
          NumberField.completion map is not asserted.</small>
      </section>}
  </section>;
}
