import { useEffect, useRef, useState } from "react";
import { algebraOperationsFor, analyzeQuadraticNumberField, assessSageIdealCost, buildAlgebraOperationRequest, createProjectAlgebraEvidence,
  enforceSageIdealBudget, inspectProjectAlgebraFreshness, SAGE_IDEAL_BUDGETS, MAX_SAGE_REAL_UNIT_DISCRIMINANT,
  type AlgebraObjectRef, type AlgebraOperationArguments, type AlgebraOperationId,
  type AlgebraRouteCapability, type Math3DProject, type ProjectAlgebraEvidence,
  type SageIdealBudgetProfile, type SagePrimeElement } from "@math3d/core";
import { sageExecutionRegistry, type SageOperationHandle } from "../../services/sageOperationExecution";

type Props = { project: Math3DProject | null; target: AlgebraObjectRef | null;
  onSaveEvidence: (evidence: ProjectAlgebraEvidence) => void | Promise<void>;
  selectedEvidenceId: string | null; onInspectEvidence: (id: string) => void;
  onChangeTool?: () => void;
  requestedOperation?: Readonly<{ id: AlgebraOperationId; token: number; valuationPrime?: number;
    matrix?: readonly (readonly string[])[] }> | null };
const field = { width: "100%", boxSizing: "border-box" as const, padding: 6, fontSize: 12 };
const trimmedFieldElement = (element: SagePrimeElement | null): SagePrimeElement | null => element && ({
  coefficients: [element.coefficients[0].trim(), element.coefficients[1].trim()],
  denominator: element.denominator.trim(),
});
const parseArguments = (id: AlgebraOperationId, text: string, other: AlgebraObjectRef,
  budgetProfile: SageIdealBudgetProfile, primeElement: SagePrimeElement | null, factorPrincipal: boolean, realUnits: boolean):
  AlgebraOperationArguments[AlgebraOperationId] => {
  if (id === "sage.algebra.reconstruct") return {};
  if (id === "sage.group.dossier") return {};
  if (id === "sage.group.actionCharacters") return { point: Number(text.trim()) };
  if (id === "sage.module.invariantFactors") return {};
  if (id === "sage.chain.homology") return {};
  if (id === "sage.finiteField.explore") return { element: text.split(",").map((item) => Number(item.trim())) };
  if (id === "sage.ellipticCurve.dossier") return { point: text.trim() ?
    text.split(",").map((item) => item.trim()) as [string, string] : null };
  if (id === "sage.ideal.groebner" || id === "sage.ideal.quotientDimension" ||
      id === "sage.ideal.syzygies" || id === "sage.ideal.hilbertSeries" ||
      id === "sage.ideal.radical" || id === "sage.ideal.primaryDecomposition" ||
      id === "sage.ideal.hilbertPolynomial") return { budgetProfile };
  if (id === "sage.ideal.eliminate") return { eliminate: text.split(",").map((item) => item.trim()), budgetProfile };
  if (id === "sage.ideal.membership") return { polynomial: text.trim(), budgetProfile };
  if (id === "sage.algebra.inspectDomains") return { other };
  if (id === "sage.numberTheory.gcd") return { values: text.split(",").map((item) => item.trim()) };
  if (id === "sage.numberTheory.modInverse") return { a: text.trim() };
  if (id === "sage.numberField.elementDossier") return realUnits ? { unitStudy: trimmedFieldElement(primeElement) } :
    { element: text.split(",").map((item) => item.trim()) as [string, string] };
  if (id === "sage.numberField.primeDecomposition") {
    const element = trimmedFieldElement(primeElement);
    if (factorPrincipal) {
      if (!element) throw new TypeError("Enter a nonzero field element.");
      return { principalElement: element };
    }
    return { prime: Number(text.trim()), ...(element ? { elementAtPrime: element } : {}) };
  }
  if (id === "sage.groebner.compute") return { polynomials: text.split(/\r?\n/).map((item) => item.trim()) };
  if (id === "sage.matrix.linear_dossier" || id === "sage.matrix.integer_forms") return {
    matrix: text.trim().split(/\r?\n/).map((row) => row.split(",").map((cell) => cell.trim())) };
  return { polynomial: text.trim() };
};

export default function SageObjectOperations({ project, target, onSaveEvidence, selectedEvidenceId,
  onInspectEvidence, onChangeTool, requestedOperation }: Props) {
  const [routes, setRoutes] = useState<readonly AlgebraRouteCapability[]>([]);
  const [checking, setChecking] = useState(false);
  const [selected, setSelected] = useState<AlgebraOperationId | null>(null);
  const [input, setInput] = useState("");
  const [primeElement, setPrimeElement] = useState<SagePrimeElement | null>(null);
  const [factorPrincipal, setFactorPrincipal] = useState(false);
  const [realStudy, setRealStudy] = useState<"units" | "equation" | null>(null);
  const [normTarget, setNormTarget] = useState("11");
  const realUnits = realStudy === "units";
  const [otherId, setOtherId] = useState("");
  const [budgetProfile, setBudgetProfile] = useState<SageIdealBudgetProfile>("standard");
  const [expandedAcknowledged, setExpandedAcknowledged] = useState(false);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("");
  const active = useRef<SageOperationHandle | null>(null);
  const generation = useRef(0);
  const refresh = async () => {
    setChecking(true);
    try {
      const probes = await Promise.all([sageExecutionRegistry.probeBackend("docker"),
        sageExecutionRegistry.probeBackend("private")]);
      setRoutes(probes.map((probe) => ({ backend: probe.backend as "docker" | "private",
        available: probe.health.available, operations: probe.operations.map((item) => item.operationType),
        reason: probe.health.available ? undefined : probe.health.status })));
    } catch (error) { setMessage(String((error as Error).message ?? error)); }
    finally { setChecking(false); }
  };
  useEffect(() => { void refresh(); return () => { generation.current += 1; active.current?.cancel(); }; }, []);
  useEffect(() => { generation.current += 1; active.current?.cancel(); active.current = null;
    setRunning(false); setSelected(null); setInput(""); setMessage("");
    setPrimeElement(null); setFactorPrincipal(false); setRealStudy(null); setNormTarget("11");
    setBudgetProfile("standard"); setExpandedAcknowledged(false);
  }, [project?.identity.id, target?.objectId, target?.revision]);
  useEffect(() => { if (requestedOperation) { setSelected(requestedOperation.id); setMessage("");
    const prime = requestedOperation.valuationPrime;
    setInput(requestedOperation.matrix ? requestedOperation.matrix.map((row) => row.join(", ")).join("\n")
      : prime === undefined ? "" : String(prime));
    setPrimeElement(prime === undefined ? null : { coefficients: ["0", "1"], denominator: "1" });
    setFactorPrincipal(false);
    setRealStudy(null);
    setBudgetProfile("standard"); setExpandedAcknowledged(false); }
  }, [requestedOperation?.token]);
  if (!project || !target) return <section data-testid="cas-object-operations" role="status" style={{ fontSize: 12 }}>
    Select a saved structure to see compatible object operations.</section>;
  const operations = algebraOperationsFor(project, target, routes)
    .filter((item) => item.definition.id !== "sage.numberTheory.padic" &&
      item.definition.id !== "sage.numberField.localExtensions");
  const current = operations.find((item) => item.definition.id === selected);
  const prefilledForms = !!requestedOperation?.matrix && selected === "sage.matrix.integer_forms";
  const otherOptions = (project.algebraObjects ?? []).filter((entry) => !entry.archived).map((entry) => ({
    id: entry.id, record: entry.revisions[entry.revisions.length - 1] }));
  const other = otherOptions.find((item) => item.id === otherId) ?? otherOptions[0];
  const saved = (project.algebraEvidence ?? []).filter((item) => item.request.target.objectId === target.objectId);
  const targetStale = inspectProjectAlgebraFreshness(project).find((item) => item.objectId === target.objectId)?.status === "stale";
  const idealSelection = selected?.startsWith("sage.ideal.") ?? false;
  const targetRecord = project.algebraObjects?.find((item) => item.id === target.objectId)?.revisions[target.revision - 1];
  const targetFieldDegree = targetRecord?.definition.kind === "finite-field" ? targetRecord.definition.degree : null;
  const fieldGenerator = targetRecord?.definition.kind === "number-field" ? targetRecord.definition.generator : "a";
  const elementDossier = selected === "sage.numberField.elementDossier";
  const discriminant = elementDossier && targetRecord?.definition.kind === "number-field" ?
    Number(analyzeQuadraticNumberField(targetRecord.definition.definingPolynomial, fieldGenerator).fieldDiscriminant) : 0;
  const supportsRealUnits = discriminant > 0 && discriminant <= MAX_SAGE_REAL_UNIT_DISCRIMINANT;
  if (targetRecord?.kind === "module-map") return <section
    data-testid="cas-object-operations" role="status" style={{ fontSize: 12 }}>
    This exact module definition is saved in the Project. Select Structures to inspect its pinned matrix and parent revisions.</section>;
  const idealRef = targetRecord?.definition.kind === "quotient-ring" ? targetRecord.definition.ideal : target;
  const ideal = project.algebraObjects?.find((item) => item.id === idealRef.objectId)?.revisions[idealRef.revision - 1];
  const ringRef = ideal?.definition.kind === "ideal" ? ideal.definition.ambientRing : null;
  const ring = project.algebraObjects?.find((item) => item.id === ringRef?.objectId)
    ?.revisions[(ringRef?.revision ?? 0) - 1];
  const idealInputs = idealSelection && ideal?.definition.kind === "ideal" && ring?.definition.kind === "polynomial-ring"
    ? { variables: ring.definition.variables, generators: ideal.definition.generators,
      order: ring.definition.monomialOrder, polynomial: selected === "sage.ideal.membership" ? input.trim() || undefined : undefined }
    : null;
  let idealCost: ReturnType<typeof assessSageIdealCost> | null = null;
  let budgetError: string | null = null;
  if (idealInputs) try {
    idealCost = assessSageIdealCost(idealInputs.variables, idealInputs.generators,
      idealInputs.order, idealInputs.polynomial);
    enforceSageIdealBudget(SAGE_IDEAL_BUDGETS[budgetProfile], idealInputs.variables,
      idealInputs.generators, idealInputs.order, idealInputs.polynomial);
  }
  catch (error) { budgetError = String((error as Error).message ?? error); }
  const run = async () => {
    if (!current?.readyBackend || !other) return;
    setMessage("");
    const token = ++generation.current;
    try {
      const request = buildAlgebraOperationRequest(project, target, current.definition.id,
        current.readyBackend, elementDossier && realStudy === "equation" ? { normEquation: normTarget.trim() } :
          parseArguments(current.definition.id, input, {
          objectId: other.id, revision: other.record.revision }, budgetProfile, primeElement, factorPrincipal, realUnits));
      const handle = sageExecutionRegistry.run({ operation: request.operation, params: request.params,
        backend: request.backend });
      active.current = handle;
      setRunning(true);
      const { response, broker } = await handle.promise;
      if (token !== generation.current) return;
      if (!broker.ok || !response.success) {
        if (Object.hasOwn(request.params, "normEquation") && response.error?.includes("fields do not match its typed envelope"))
          throw new Error("Update the direct Sage worker to solve integral norm equations.");
        if (Object.hasOwn(request.params, "unitStudy") && response.error?.includes("fields do not match its typed envelope"))
          throw new Error("Update the direct Sage worker to calculate real quadratic units.");
        if (request.params.principalElement && response.error?.includes("fields do not match its typed envelope"))
          throw new Error("Update the direct Sage worker to factor a principal fractional ideal.");
        if (request.params.elementAtPrime && response.error?.includes("fields do not match its typed envelope"))
          throw new Error("Update the direct Sage worker to check a field element at these prime ideals.");
        throw new Error(response.error ?? "Sage operation failed.");
      }
      if (response.engine !== "sagemath" || response.operation !== request.operation || !response.engineVersion)
        throw new Error("Sage response lacks matching operation and version provenance.");
      const evidence = createProjectAlgebraEvidence(project.identity.id, project.algebraObjects ?? [], request,
        response.result, { engine: "sagemath", version: response.engineVersion, backend: request.backend,
          jobId: handle.jobId, elapsedMs: response.elapsedMs ?? 0, warnings: response.warnings });
      await onSaveEvidence(evidence);
      const label = Object.hasOwn(request.params, "normEquation") ? "Norm equation" :
        Object.hasOwn(request.params, "unitStudy") ? "Real quadratic units" : current.definition.label;
      if (token === generation.current) setMessage(`Saved ${label} evidence to Project (${handle.jobId}).`);
    } catch (error) { if (token === generation.current) setMessage(String((error as Error).message ?? error)); }
    finally { if (token === generation.current) { active.current = null; setRunning(false); } }
  };
  return <section data-testid="cas-object-operations" style={{ display: "grid", gap: 8, fontSize: 12,
    border: "1px solid #dbe2ea", borderRadius: 8, padding: 10, marginBottom: 12 }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
      <strong>Selected-object operations</strong>
      <button type="button" onClick={() => { void refresh(); }} disabled={checking || running} style={{ fontSize: 11 }}>Refresh</button>
    </div>
    <div style={{ color: "#64748b", fontSize: 11 }}>Results are pinned to this structure revision and saved in the Project.</div>
    {routes.length > 0 && <div data-testid="cas-object-runtime-status" role="status" style={{ color: "#64748b", fontSize: 11 }}>
      {routes.map((route) => `${route.backend}: ${route.available ? "available" : route.reason ?? "unavailable"}`).join(" · ")}
    </div>}
    {operations.map((item) => <div key={item.definition.id} data-testid={`cas-object-operation-${item.definition.id}`}
      style={{ display: "grid", gap: 2, borderTop: "1px solid #e2e8f0", paddingTop: 6 }}>
      <button type="button" disabled={!item.readyBackend || running} title={item.reason ?? item.runtimeReason ?? undefined}
        aria-label={`Select ${item.definition.label}`} onClick={() => { setSelected(item.definition.id);
          onChangeTool?.();
          setInput(item.definition.id === "sage.numberField.elementDossier" ? "1, 1"
            : item.definition.id === "sage.group.actionCharacters" ? "1"
            : item.definition.id === "sage.finiteField.explore" && targetFieldDegree !== null
              ? Array.from({ length: targetFieldDegree }, (_, index) =>
                index === (targetFieldDegree === 1 ? 0 : 1) ? "1" : "0").join(", ")
            : item.definition.id === "sage.numberField.primeDecomposition" ? "5"
              : item.definition.id === "sage.galois.analyze" && targetRecord?.definition.kind === "polynomial-ring"
                ? `${targetRecord.definition.variables[0]}^4-2` : "");
          setPrimeElement(null); setFactorPrincipal(false); setRealStudy(null);
          setBudgetProfile("standard"); setExpandedAcknowledged(false); setMessage(""); }}
        style={{ textAlign: "left", fontWeight: 600 }}>{item.definition.label}</button>
      <span style={{ color: item.readyBackend ? "#16703b" : "#9a3412", fontSize: 11 }}>
        {item.readyBackend ? `${item.readyBackend} route ready` : item.reason ?? item.runtimeReason}
      </span>
    </div>)}
    {current && (current.readyBackend || prefilledForms) && <div data-testid="cas-object-run-controls" style={{ display: "grid", gap: 7 }}>
      <strong>{current.definition.label} · {target.objectId}@{target.revision}</strong>
      {idealSelection && <div data-testid="cas-ideal-budget-warning" style={{ display: "grid", gap: 5,
        border: "1px solid #d9b46b", background: "#fff9ed", borderRadius: 6, padding: 8 }}>
        <strong>Ideal operation budget</strong>
        <span>{idealCost?.warning}{selected === "sage.ideal.primaryDecomposition"
          ? " Primary decomposition can grow sharply; this run is subject to a component cap and hard wall-time limit."
          : selected === "sage.ideal.radical" || selected === "sage.ideal.hilbertPolynomial"
            ? " This exact invariant may require expensive Gröbner work and is subject to the hard wall-time limit." : ""}</span>
        <label>Budget profile <select aria-label="Ideal budget profile" value={budgetProfile}
          onChange={(event) => { setBudgetProfile(event.target.value as SageIdealBudgetProfile);
            setExpandedAcknowledged(false); }}>
          <option value="standard">Standard · 15 s · degree 8 · 48 terms per polynomial</option>
          <option value="expanded">Expanded · 30 s · degree 16 · 128 terms per polynomial</option>
        </select></label>
        <span>Result cap: {SAGE_IDEAL_BUDGETS[budgetProfile].maxResultBytes.toLocaleString()} bytes.
          The worker stops when the wall-time budget expires.</span>
        {budgetProfile === "expanded" && <label><input type="checkbox" checked={expandedAcknowledged}
          onChange={(event) => setExpandedAcknowledged(event.target.checked)} /> I understand this larger exact job may take longer.</label>}
        {budgetError && <span role="status" style={{ color: "#9a3412" }}>{budgetError}</span>}
      </div>}
      {selected === "sage.algebra.inspectDomains" && <label>Other structure
        <select style={field} value={other?.id ?? ""} onChange={(event) => setOtherId(event.target.value)}>
          {otherOptions.map((item) => <option key={item.id} value={item.id}>{item.record.label}@{item.record.revision}</option>)}
        </select></label>}
      {elementDossier && <>
        <label><input type="checkbox" checked={realUnits} disabled={running || !supportsRealUnits}
          aria-describedby={!supportsRealUnits ? "sage-real-units-bound" : undefined}
          onChange={(event) => { setRealStudy(event.target.checked ? "units" : null); setPrimeElement(null); setMessage(""); }} />
          {" "}Real quadratic units</label>
        <label><input type="checkbox" checked={realStudy === "equation"} disabled={running || !supportsRealUnits}
          aria-describedby={!supportsRealUnits ? "sage-real-units-bound" : undefined}
          onChange={(event) => { setRealStudy(event.target.checked ? "equation" : null); setPrimeElement(null); setMessage(""); }} />
          {" "}Solve norm equation</label>
        {realStudy === "equation" && <label>Target norm m
          <input style={field} disabled={running} value={normTarget}
            onChange={(event) => setNormTarget(event.target.value)} />
        </label>}
        {!supportsRealUnits && <small id="sage-real-units-bound">Requires a positive field discriminant at most {MAX_SAGE_REAL_UNIT_DISCRIMINANT}.</small>}
      </>}
      {selected !== "sage.algebra.reconstruct" && selected !== "sage.group.dossier" && selected !== "sage.module.invariantFactors" && selected !== "sage.chain.homology" && selected !== "sage.algebra.inspectDomains" &&
        selected !== "sage.ideal.groebner" && selected !== "sage.ideal.quotientDimension" &&
        selected !== "sage.ideal.syzygies" && selected !== "sage.ideal.hilbertSeries" &&
        selected !== "sage.ideal.radical" && selected !== "sage.ideal.primaryDecomposition" &&
        selected !== "sage.ideal.hilbertPolynomial" &&
        !(selected === "sage.numberField.primeDecomposition" && factorPrincipal) && !realStudy &&
        <label>{selected === "sage.ideal.eliminate" ? "Variables to eliminate, comma separated" :
          selected === "sage.ideal.membership" ? "Polynomial to test" :
          selected === "sage.group.actionCharacters" ? "Action point (1 through the saved permutation degree)" :
          selected === "sage.numberTheory.gcd" ? "Integers, comma separated" :
          selected === "sage.numberTheory.modInverse" ? "Integer to invert" :
          selected === "sage.numberField.elementDossier" ? "Element coefficients u, v for u + v·a" :
          selected === "sage.numberField.primeDecomposition" ? "Rational prime p (2–97)" :
          selected === "sage.finiteField.explore" ? "Element coefficients (constant first, in base p)" :
          selected === "sage.ellipticCurve.dossier" ? "Sample point x, y for doubling; leave blank for invariants only" :
          selected === "sage.galois.analyze" ? "Monic irreducible QQ polynomial (degree 2–4; coefficients ≤ 100)" :
          selected?.startsWith("sage.matrix.") ? "Matrix: comma separated rows, one row per line" :
          selected === "sage.groebner.compute" ? "Polynomials, one per line" : "Polynomial"}
          {selected?.startsWith("sage.matrix.") || selected === "sage.groebner.compute" ?
            <textarea style={field} rows={4} value={input} onChange={(event) => setInput(event.target.value)} /> :
            <input style={field} value={input} onChange={(event) => setInput(event.target.value)} />}
        </label>}
      {selected === "sage.numberField.primeDecomposition" && <>
        <label><input type="checkbox" checked={factorPrincipal} disabled={running}
          onChange={(event) => {
            onChangeTool?.();
            setFactorPrincipal(event.target.checked);
            if (event.target.checked) setPrimeElement((current) => current ?? { coefficients: ["0", "1"], denominator: "1" });
            setMessage("");
          }} />{" "}Factor principal fractional ideal</label>
      </>}
      {(realUnits || (selected === "sage.numberField.primeDecomposition" && !factorPrincipal)) && <label>
        <input type="checkbox" checked={primeElement !== null} disabled={running}
          onChange={(event) => {
            if (!event.target.checked && selected === "sage.numberField.primeDecomposition") onChangeTool?.();
            setPrimeElement(event.target.checked ? { coefficients: ["0", "1"], denominator: "1" } : null);
          }} />
        {" "}Check a field element</label>}
      {primeElement && (realUnits || selected === "sage.numberField.primeDecomposition") &&
        <fieldset style={{ display: "grid", gap: 6 }} disabled={running}>
          <legend>Element (u + v·{fieldGenerator})/d</legend>
          <label>Constant coefficient u<input style={field} inputMode="text" value={primeElement.coefficients[0]}
            onChange={(event) => setPrimeElement({ ...primeElement,
              coefficients: [event.target.value, primeElement.coefficients[1]] })} /></label>
          <label>Generator coefficient v<input style={field} inputMode="text" value={primeElement.coefficients[1]}
            onChange={(event) => setPrimeElement({ ...primeElement,
              coefficients: [primeElement.coefficients[0], event.target.value] })} /></label>
          <label>Denominator d<input style={field} inputMode="numeric" value={primeElement.denominator}
            onChange={(event) => setPrimeElement({ ...primeElement, denominator: event.target.value })} /></label>
          <small>Integer coefficients from −4096 to 4096. Denominator from 1 to 4096.</small>
        </fieldset>}
      <div><button type="button" disabled={!current.readyBackend || running || !!budgetError || (idealSelection && budgetProfile === "expanded" && !expandedAcknowledged)}
        onClick={() => { void run(); }}>Run and save evidence</button>
        {running && <button type="button" onClick={() => { generation.current += 1; active.current?.cancel(); active.current = null;
          setRunning(false); setMessage("Operation cancelled."); }}>Cancel</button>}</div>
    </div>}
    {message && <div role="status" data-testid="cas-object-run-status">{message}</div>}
    <div><strong>Saved evidence for this structure ({saved.length})</strong>
      <div style={{ maxHeight: 240, overflowY: "auto", marginTop: 4 }}>
      {saved.map((item) => <div key={item.id} style={{ borderTop: "1px solid #e2e8f0", padding: 6 }}>
        {Object.hasOwn(item.request.params, "normEquation") ? "Norm equation" :
          Object.hasOwn(item.request.params, "unitStudy") ? "Real quadratic units" : item.request.operation}
        {" "}· revision {item.request.target.revision} · Sage {item.runtime.version} · {item.runtime.backend}
        {item.request.target.revision !== target.revision ? " · historical revision"
          : targetStale ? " · stale parent definition" : ""}
        <div><button type="button" aria-current={selectedEvidenceId === item.id} onClick={() => onInspectEvidence(item.id)}>
          Inspect saved result</button></div>
      </div>)}
      </div>
    </div>
  </section>;
}
