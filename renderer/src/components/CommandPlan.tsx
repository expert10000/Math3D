import { useState } from "react";
import { planLanguage, parseLanguage, type LanguageSpan } from "@math3d/core";

export function CommandPlan({
  source,
  functions,
  locate,
  revision,
}: {
  functions?: readonly string[];
  revision?: string;
  source: string;
  locate: (s: LanguageSpan) => void;
}) {
  const [plan, show] = useState<ReturnType<typeof planLanguage>>();
  function preview() {
    show(planLanguage(source, { frontend: true, expectedRevision: revision, currentRevision: revision },functions));
  }
  return (
    <>
      <button type="button" onClick={preview}>
        Preview plan
      </button>
      {plan && (
        <section aria-label="Command plan" className="command-plan">
          <header>
            <strong>{plan.status === "ready" ? "Plan ready" : "Plan blocked"}</strong>
            <button type="button" onClick={() => show(undefined)}>
              Close plan
            </button>
          </header>
          <p>Analysis only · No project changes or provider calls.</p>
          {plan.diagnostics.map(({ span, code, message }, i) => (
            <p key={i} className="command-diagnostic">
              <button type="button" onClick={() => locate(span)}>
                Line {span.line}, column {span.column}
              </button>{" "}
              {message.startsWith(code) ? message : code + " · " + message}
            </p>
          ))}
          {plan.steps.length > 0 && (
            <ol>
              {plan.steps.map((s) => (
                <li
                  key={s.span.start + "." + s.depth}
                  style={{ paddingInlineStart: Math.min(5, s.depth) * 10 }}
                >
                  <button type="button" onClick={() => locate(s.span)}>
                    {s.head}
                  </button>{" "}
                  {s.effect}
                  {s.binders.length > 0 && " · local " + s.binders.join(", ")}
                  {s.result !== "unavailable" && " · " + s.result}
                </li>
              ))}
            </ol>
          )}
          {plan.hash && (
            <details>
              <summary>Source and provider eligibility</summary>
              <code>{parseLanguage(source).normalized}</code>
              <dl>
                {plan.routes.map((r) => (
                  <div key={r.provider}>
                    <dt>{r.provider}</dt>
                    <dd>{r.reason}</dd>
                  </div>
                ))}
              </dl>
              <small>
                {plan.usage.work} / {plan.limits.work} planning units · {plan.hash}
              </small>
            </details>
          )}
        </section>
      )}
    </>
  );
}
