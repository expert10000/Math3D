import { useEffect, useMemo, useRef, useState } from "react";
import { buildAlgebraOperationRequest, createProjectAlgebraEvidence, parseSageLocalExtensionInput,
  compareImaginaryQuadraticPrimeClasses, inspectImaginaryQuadraticPrime, inspectImaginaryQuadraticPrimePower,
  MAX_IMAGINARY_QUADRATIC_POWER_DISCRIMINANT,
  summarizeSageLocalExtensionPrimes, translateSageLocalExtensionPolynomial,
  type AlgebraObjectRef, type ImaginaryQuadraticPrimeBranchRef, type Math3DProject,
  type ProjectAlgebraEvidence, type SageLocalExtensionResult } from "@math3d/core";
import { sageExecutionRegistry, type SageOperationHandle } from "../../services/sageOperationExecution";
import { formatIntegralElement, formatSquarefreeGeneratorImage, studyTargetLabel } from "./numberTheoryStudy";
import SageLocalElementEvaluation from "./SageLocalElementEvaluation";
import SageImaginaryIdealClasses from "./SageImaginaryIdealClasses";

type Props = { project: Math3DProject | null;
  selected: ProjectAlgebraEvidence | null;
  runtimeBlock: string | null;
  preferredFieldId?: string;
  focusEvaluation?: boolean;
  onCreateField: () => void;
  onSelectField?: (target: AlgebraObjectRef) => void;
  onSelectStudy: (id: string | null) => void;
  onSaveEvidence: (evidence: ProjectAlgebraEvidence) => void | Promise<void> };

function formatPrimeIdeal(prime: number | null, residue: bigint | null): string {
  return residue === null ? `(${prime})` : `(${prime}, ω − ${residue})`;
}

function formatClassComparison(result: ReturnType<typeof compareImaginaryQuadraticPrimeClasses>): string {
  if (!result.equivalent) return "Distinct ideal classes";
  const { coefficients, denominator } = result.multiplier;
  const alpha = `(${formatIntegralElement(coefficients)})/${denominator}`;
  return `Same ideal class · P = (α)Q with α = ${alpha} · Norm ${result.norm.join("/")}`;
}

export default function SageLocalExtensionWorkspace({ project, selected, runtimeBlock, preferredFieldId, focusEvaluation,
  onCreateField, onSelectField, onSelectStudy, onSaveEvidence }: Props) {
  const [fieldId, setFieldId] = useState("");
  const [prime, setPrime] = useState("3");
  const [precision, setPrecision] = useState("8");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [inspection, setInspection] = useState<{ fieldId: string; revision: number; prime: number } | null>(null);
  const [principalPower, setPrincipalPower] = useState<{ source: string; residue: bigint | null } &
    ({ result: ReturnType<typeof inspectImaginaryQuadraticPrimePower> } | { error: string }) | null>(null);
  const [classReference, setClassReference] = useState<ImaginaryQuadraticPrimeBranchRef | null>(null);
  const [classComparison, setClassComparison] = useState<{ prime: number; residue: bigint } &
    ({ result: ReturnType<typeof compareImaginaryQuadraticPrimeClasses> } | { error: string }) | null>(null);
  const primeInput = useRef<HTMLInputElement>(null);
  const savedResult = useRef<HTMLElement>(null);
  const evaluationSection = useRef<HTMLElement>(null);
  const idealInspection = useRef<HTMLElement>(null);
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
    (focusEvaluation ? evaluationSection.current ?? savedResult.current : savedResult.current)?.focus();
  }, [selected?.id]);
  const fields = (project?.algebraObjects ?? []).filter((entry) => !entry.archived &&
    entry.revisions.at(-1)?.kind === "number-field");
  const chosen = fieldId ? fields.find((entry) => entry.id === fieldId)
    : fields.find((entry) => entry.id === preferredFieldId) ?? fields[0];
  const record = chosen?.revisions.at(-1);
  const result = selected?.result as SageLocalExtensionResult | undefined;
  const squarefree = result?.splitGenerator ?? result?.inertGenerator ?? result?.ramifiedGenerator;
  const integral = result?.splitIntegralGenerator ?? result?.inertIntegralGenerator;
  const inertIntegral = result?.inertIntegralGenerator;
  const ramifiedUniformizer = result?.ramifiedIntegralUniformizer;
  const fieldLabel = selected ? studyTargetLabel(project, selected) : null;
  const pinnedField = result && project?.algebraObjects?.find((entry) => entry.id === result.target.objectId)
    ?.revisions[result.target.revision - 1]?.definition;
  const originalGenerator = pinnedField?.kind === "number-field" ? pinnedField.generator : "the field generator";
  const preview = useMemo(() => {
    if (!project || !record) return null;
    try {
      return { table: summarizeSageLocalExtensionPrimes(project, { objectId: record.id, revision: record.revision }) };
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
  }, [project, record]);
  const fieldDiscriminant = Number(preview?.table?.fieldDiscriminant);
  const imaginary = fieldDiscriminant < 0;
  const inspectedPrime = inspection && inspection.fieldId === record?.id && inspection.revision === record.revision
    ? inspection.prime : null;
  const idealResult = useMemo(() => {
    if (inspectedPrime === null || !imaginary || !project || !record) return null;
    return inspectImaginaryQuadraticPrime(project, { objectId: record.id, revision: record.revision }, inspectedPrime);
  }, [imaginary, inspectedPrime, project, record]);
  useEffect(() => { if (inspectedPrime !== null) idealInspection.current?.focus(); }, [inspectedPrime]);
  const canFindPrincipalPower = imaginary && -fieldDiscriminant <= MAX_IMAGINARY_QUADRATIC_POWER_DISCRIMINANT;
  const powerSource = record && inspectedPrime !== null ? `${record.id}@${record.revision}:${record.contentHash}:${inspectedPrime}` : null;
  const findPrincipalPower = (residue: bigint | null) => {
    if (!project || !record || inspectedPrime === null || !powerSource) return;
    try {
      const result = inspectImaginaryQuadraticPrimePower(project, { objectId: record.id, revision: record.revision },
        inspectedPrime, residue);
      setPrincipalPower({ source: powerSource, residue, result });
    } catch (error) {
      setPrincipalPower({ source: powerSource, residue, error: error instanceof Error ? error.message : String(error) });
    }
  };
  const reference = classReference?.field.objectId === record?.id && classReference?.field.revision === record?.revision
    ? classReference : null;
  const chooseClassReference = (residue: bigint) => {
    if (!record || inspectedPrime === null) return;
    const alreadySelected = reference?.prime === inspectedPrime && reference.residue === residue;
    setClassReference(alreadySelected ? null
      : { field: { objectId: record.id, revision: record.revision }, prime: inspectedPrime, residue });
    setClassComparison(null);
  };
  const compareClasses = (residue: bigint) => {
    if (!project || !reference || !record || inspectedPrime === null) return;
    try {
      const result = compareImaginaryQuadraticPrimeClasses(project, reference,
        { field: { objectId: record.id, revision: record.revision }, prime: inspectedPrime, residue });
      setClassComparison({ prime: inspectedPrime, residue, result });
    } catch (error) {
      setClassComparison({ prime: inspectedPrime, residue, error: error instanceof Error ? error.message : String(error) });
    }
  };
  const draftPrime = preview?.table?.rows.find((row) => row.prime === Number(prime));
  const draftPrecision = /^[0-9]+$/.test(precision.trim()) ? Number(precision) : null;
  const savedByPrime = new Map<number, string>();
  for (const study of project?.algebraEvidence ?? []) {
    if (!record || study.request.operation !== "sage.numberField.localExtensions") continue;
    const local = study.result as SageLocalExtensionResult;
    if (local.target.objectId === record.id && local.target.revision === record.revision &&
        local.targetHash === record.contentHash && local.precision === draftPrecision &&
        (!savedByPrime.has(local.prime) || study.id === selected?.id)) savedByPrime.set(local.prime, study.id);
  }
  const runBlock = !project ? "Open or create a project to run and save a study."
    : !record ? "Select an active quadratic number field to run this study."
    : preview?.error ?? (draftPrime && !draftPrime.localModelAvailable
      ? "Could not determine a local model for this field and prime." : runtimeBlock);

  const selectPrime = (rowPrime: number) => {
    setMessage("");
    const studyId = savedByPrime.get(rowPrime);
    if (studyId) {
      if (studyId === selected?.id) savedResult.current?.focus();
      else onSelectStudy(studyId);
    } else {
      onSelectStudy(null);
      setPrime(String(rowPrime));
      primeInput.current?.focus();
    }
  };

  const run = async () => {
    if (!project || !record || runBlock || busy) return;
    const token = ++generation.current;
    setBusy(true); setMessage("");
    try {
      if (!/^[0-9]+$/.test(prime.trim()) || !/^[0-9]+$/.test(precision.trim()))
        throw new TypeError("Prime and precision must be whole numbers.");
      const request = buildAlgebraOperationRequest(project, { objectId: record.id, revision: record.revision },
        "sage.numberField.localExtensions", "docker", { prime: Number(prime), precision: Number(precision) });
      const handle = sageExecutionRegistry.run({ operation: request.operation, params: request.params,
        backend: request.backend });
      active.current = handle;
      const { response, broker } = await handle.promise;
      if (token !== generation.current) return;
      if (!broker.ok || !response.success) {
        if (request.params.prime === 2 && (response.error?.includes("odd prime") ||
            response.error?.includes("require a split quadratic field") ||
            response.error?.includes("split and ramified fields")))
          throw new Error("Update the direct Sage worker to build the selected 2-adic model.");
        if (draftPrime?.usesSquarefreeGenerator && response.error?.includes("power-basis index"))
          throw new Error("This Sage worker needs an update to build this squarefree local model. Rebuild and restart the direct worker.");
        throw new Error(response.error ?? "Sage local-field operation failed.");
      }
      if (response.engine !== "sagemath" || response.operation !== request.operation || !response.engineVersion)
        throw new Error("Sage response lacks matching operation and version provenance.");
      const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects ?? [], request,
        response.result, { engine: "sagemath", version: response.engineVersion, backend: "docker",
          jobId: handle.jobId, elapsedMs: response.elapsedMs ?? 0, warnings: response.warnings });
      await onSaveEvidence(evidence);
      if (token === generation.current) {
        onSelectField?.(request.target);
        onSelectStudy(evidence.id);
        setMessage("Saved local-extension evidence to Project.");
      }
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
          onChange={(event) => {
            const field = fields.find((entry) => entry.id === event.target.value)?.revisions.at(-1);
            if (field) onSelectField?.({ objectId: field.id, revision: field.revision });
            setFieldId(event.target.value); setMessage(""); setInspection(null); onSelectStudy(null);
            setClassReference(null); setClassComparison(null);
          }}>
          {!chosen && <option value="" disabled>Select a field</option>}
          {fields.map((entry) => <option key={entry.id} value={entry.id}>
            {entry.revisions.at(-1)?.label}@{entry.revisions.at(-1)?.revision}</option>)}</select></label>
        <label>Rational prime p<input ref={primeInput} inputMode="numeric" value={prime}
          onChange={(event) => setPrime(event.target.value)} /></label>
        <label>ℚₚ precision digits<input inputMode="numeric" value={precision}
          onChange={(event) => setPrecision(event.target.value)} /></label>
      </fieldset>
      <small>{record ? `Pinned field: ${record.label}@${record.revision}.` : ""}
        {" "}Use precision 2–16 at a prime from 2 to 31.
        Odd primes dividing the defining power-basis index use a squarefree generator.</small>
      <div className="sage-study-actions"><button type="button" className="sage-study-primary" disabled={!!runBlock || busy}
        aria-describedby={runBlock ? "sage-local-run-block" : undefined}
        onClick={() => { void run(); }}>{busy ? "Running…" : "Run and save local extensions"}</button>
        {busy && <button type="button" onClick={() => { cancel();
          setBusy(false); setMessage("Local-extension operation cancelled."); }}>Cancel</button>}</div>
      {message && <div role="status" data-testid="local-extension-run-status">{message}</div>}
      {runBlock && <p id="sage-local-run-block" className="sage-study-note">{runBlock}</p>}
      {result && <section ref={savedResult} tabIndex={-1} data-testid="local-extension-saved-result" aria-label="Saved local extensions"
        style={{ display: "grid", gap: 8 }}>
        <h3>Saved result</h3>
        <strong>{fieldLabel}@{result.target.revision} at p={result.prime} · {result.splitting}</strong>
        <div>Global field discriminant {result.fieldDiscriminant}; defining polynomial coefficients
          [{result.polynomial.join(", ")}]. Base ℚₚ precision {result.precision} digits.</div>
        {result.generatorShift !== undefined && <div>
          Local uniformizer π = {originalGenerator} − {result.generatorShift}.
          Its Eisenstein polynomial has coefficients [{translateSageLocalExtensionPolynomial(
            result.polynomial, result.generatorShift).join(", ")}], constant term first.
        </div>}
        {squarefree && <div>
          Local {result.ramifiedGenerator ? "uniformizer" : "generator"} θ satisfies θ² = {squarefree.radicand}.
          {" "}Original generator {originalGenerator} = {formatSquarefreeGeneratorImage(squarefree)}.
        </div>}
        {integral && <div>
          Integral generator ω = (1 + √D)/2 for field discriminant D.
          {" "}Original generator {originalGenerator} = {formatIntegralElement([BigInt(integral.offset), BigInt(integral.multiplier)])}.
        </div>}
        {inertIntegral && <div>
          Integral generator polynomial coefficients [{inertIntegral.polynomial.join(", ")}], constant term first.
          {" "}Residue field 𝔽₄ has basis (1, ω̄) with ω̄² + ω̄ + 1 = 0.
        </div>}
        {ramifiedUniformizer && <div>
          Ramified uniformizer π has Eisenstein polynomial coefficients [{ramifiedUniformizer.polynomial.join(", ")}],
          constant term first. Original generator {originalGenerator} = {formatIntegralElement([
            BigInt(ramifiedUniformizer.offset), BigInt(ramifiedUniformizer.multiplier)], "π")}.
        </div>}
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
            <span>Residue field order {branch.residueOrder}. {squarefree || integral || ramifiedUniformizer
              ? "Original generator" : "Generator"} residue {branch.generatorResidue}</span>
            <span>Uniformizer {branch.uniformizer} (valuation {branch.uniformizerValuation});
              v(p)={branch.basePrimeValuation}</span>
            {branch.squarefreeRootResidue !== undefined && <span>
              θ residue {String(BigInt(branch.squarefreeRootResidue) % BigInt(result.prime))} modulo {result.prime}.
              {" "}θ root {branch.squarefreeRootResidue} modulo {result.prime}^{branch.rootPrecision}.
            </span>}
            {branch.integralRootResidue !== undefined && <span>
              ω residue {String(BigInt(branch.integralRootResidue) % 2n)} modulo 2.
              {" "}ω root {branch.integralRootResidue} modulo 2^{branch.rootPrecision}.
            </span>}
            {branch.rootResidue !== null && <span>{squarefree || integral ? "Original generator root" : "Generator root"} {branch.rootResidue} modulo
              {" "}{result.prime}^{result.precision}. Absolute precision {branch.rootPrecision}.</span>}
            <small>{branch.localField}</small>
          </div>)}
        </div>
        {selected && <SageLocalElementEvaluation key={selected.id} study={result}
          request={selected.request.params} generator={originalGenerator} sectionRef={evaluationSection} />}
        <small>Finite-precision local models are tied to these prime ideals by residue data. A canonical
          NumberField.completion map is not asserted.</small>
      </section>}
      {preview?.table && <section className="sage-study" aria-label="Prime splitting">
        <h3>Prime splitting</h3>
        <p>Exact splitting from field discriminant {preview.table.fieldDiscriminant} for {record?.label}@{record?.revision}.
          Saved models match the field revision and precision in the form.</p>
        {canFindPrincipalPower && project && record?.definition.kind === "number-field" &&
          <SageImaginaryIdealClasses key={`${record.id}@${record.revision}:${record.contentHash}`} project={project} field={record}
            generator={record.definition.generator} />}
        {idealResult && record?.definition.kind === "number-field" && <section className="sage-study"
          id="quadratic-prime-inspection" ref={idealInspection} tabIndex={-1} aria-label="Prime ideal inspection">
          <h4>Prime ideals above {inspectedPrime} · {record.label}@{record.revision}</h4>
          <p>Integral basis (1, ω), with {record.definition.generator} = {formatIntegralElement(idealResult.originalGenerator)}.</p>
          {reference && <p>Class comparison reference P = {formatPrimeIdeal(reference.prime, reference.residue)}.
            {reference.prime === inspectedPrime && " Inspect a degree-one branch above another prime to compare."}</p>}
          <ul>{idealResult.ideals.map(({ residue, norm, generator }) => {
            const label = formatPrimeIdeal(inspectedPrime, residue);
            const power = principalPower?.source === powerSource && principalPower.residue === residue ? principalPower : null;
            const comparison = reference && classComparison?.prime === inspectedPrime && classComparison.residue === residue
              ? classComparison : null;
            return <li key={String(residue)}>
              <span data-testid="prime-ideal-summary"><strong>{label}</strong>
                {generator ? ` · Principal · Generator ${formatIntegralElement(generator)}` : " · Nonprincipal"}
                { ` · Ideal norm ${norm}` }
              </span>
              {canFindPrincipalPower && <div>
                <button type="button" aria-label={`Find first principal power for ${label}`}
                  onClick={() => findPrincipalPower(residue)}>Find first principal power</button>
                {power && <div role="status">{ "result" in power
                  ? `Least exponent k = ${power.result.exponent} · Generator of this power ${formatIntegralElement(power.result.generator)} · Norm ${power.result.norm} · Field class number ${power.result.classNumber}`
                  : power.error}</div>}
              </div>}
              {canFindPrincipalPower && residue !== null && <div>
                <button type="button" aria-label={`Use ${label} as class comparison reference`}
                  aria-pressed={reference?.prime === inspectedPrime && reference?.residue === residue}
                  onClick={() => chooseClassReference(residue)}>Use as comparison reference</button>
                {reference && reference.prime !== inspectedPrime && <button type="button"
                  aria-label={`Compare ${label} with reference`} onClick={() => compareClasses(residue)}>
                  Compare with reference
                </button>}
                {comparison && <div role="status">
                  {"result" in comparison ? formatClassComparison(comparison.result) : comparison.error}
                </div>}
              </div>}
            </li>;
          })}</ul>
          {idealResult.ideals.some(({ generator }) => generator === null) && <small>
            The exact norm equation has no integral element that generates the indicated ideal.
          </small>}
          {!canFindPrincipalPower && <p>First principal power is available for absolute field discriminants up to {MAX_IMAGINARY_QUADRATIC_POWER_DISCRIMINANT}.</p>}
        </section>}
        <div className="sage-study-table">
          <table aria-label="Quadratic prime splitting">
            <thead><tr><th scope="col">Prime</th><th scope="col">Splitting</th><th scope="col">Expected (e, f)</th>
              <th scope="col">Local model</th>{imaginary && <th scope="col">Prime ideals</th>}</tr></thead>
            <tbody>{preview.table.rows.map(({ prime: rowPrime, splitting, branchDegrees, localModelAvailable, usesSquarefreeGenerator }) => {
              const saved = savedByPrime.has(rowPrime);
              return <tr key={rowPrime}>
                <th scope="row">{rowPrime}</th><td>{splitting}</td>
                <td>{branchDegrees.map(([e, f]: readonly [number, number]) => `(${e}, ${f})`).join(", ")}</td>
                <td>{localModelAvailable
                  ? <><button type="button" disabled={busy} onClick={() => selectPrime(rowPrime)}
                    aria-label={saved ? `Open saved study for prime ${rowPrime}` : `Use prime ${rowPrime}`}>
                    {saved ? "Open saved study" : "Use prime"}
                  </button>{usesSquarefreeGenerator && <div>Uses a squarefree generator</div>}</>
                  : "Local model unavailable."}</td>
                {imaginary && <td>{rowPrime !== 2 && <button type="button" aria-label={`Inspect prime ideals for p=${rowPrime}`}
                  aria-expanded={inspectedPrime === rowPrime}
                  aria-controls={inspectedPrime === rowPrime ? "quadratic-prime-inspection" : undefined}
                  onClick={() => {
                    if (inspectedPrime === rowPrime) setInspection(null);
                    else if (record) setInspection({ fieldId: record.id, revision: record.revision, prime: rowPrime });
                  }}>Inspect prime ideals</button>}</td>}
              </tr>;
            })}</tbody>
          </table>
        </div>
      </section>}
  </section>;
}
