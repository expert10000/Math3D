import { ImplicitAreaPanel } from "./ImplicitAreaPanel";
import { useEffect, useRef, useState } from "react";
import { sageExecutionRegistry, type SageOperationHandle } from "../services/sageOperationExecution";
import { curveTerms } from "./planeCurveEvidence";
import { ImplicitPointInspector } from "./ImplicitPointInspector";
export function PlaneCurveEvidence({ equation, revision }: { equation: string; revision: string }) {
  const job = useRef<SageOperationHandle | null>(null),
    [busy, setBusy] = useState(false),
    [error, warn] = useState("");
  const [receipt, save] = useState<{ revision: string; equation: string; data: unknown }>();
  useEffect(
    () => () => {
      job.current?.cancel();
      job.current = null;
    },
    [],
  );
  async function check() {
    warn("");
    try {
      const curveTermsInput = curveTerms(equation);
      const h = (job.current = sageExecutionRegistry.run({
        operation: "sage.symbolic.singularities",
        backend: "docker",
        params: { variables: ["x", "y"], curveTerms: curveTermsInput },
      }));
      setBusy(true);
      const { response } = await h.promise;
      if (job.current !== h) return;
      const r = response.result;
      if (
        !response.success ||
        response.operation !== "sage.symbolic.singularities" ||
        response.engine !== "sagemath" ||
        r.field !== "QQ" ||
        r.solutionField !== "AA" ||
        JSON.stringify(r.terms) !== JSON.stringify(curveTermsInput) ||
        !Array.isArray(r.points) ||
        r.points.length > 64
      )
        throw Error(response.error || "Unsupported curve evidence");
      save({ revision, equation, data: r });
    } catch (e) {
      warn(e instanceof Error ? e.message : "Sage unavailable");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
    <ImplicitPointInspector key={JSON.stringify([revision,equation])} source={equation} />
    <ImplicitAreaPanel key={"area"+JSON.stringify([revision,equation])} source={equation} />
    <details>
      <summary>Exact plane curve · Sage</summary>
      <p>
        Whole polynomial over QQ. Real algebraic points and tangent directions. Sampled walks require separate
        correspondence.
      </p>
      <button type="button" disabled={busy} onClick={check}>
        Check singular points with Docker Sage
      </button>
      {busy && (
        <button type="button" onClick={() => job.current?.cancel()}>
          Cancel check
        </button>
      )}
      {error && <p role="status">{error}</p>}
      {receipt && (
        <>
          <strong>
            {receipt.revision === revision && equation === receipt.equation
              ? "Equation evidence"
              : "Historical evidence · source changed"}
          </strong>
          <pre style={{ whiteSpace: "pre-wrap" }}>{JSON.stringify(receipt, null, 2)}</pre>
        </>
      )}
    </details>
    </>
  );
}
