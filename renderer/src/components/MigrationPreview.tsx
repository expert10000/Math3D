import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { reviewMigration, type MigrationContext } from "../kernel/migrationReview";
import "./migrationPreview.css";

export function MigrationPreview(props: { source: string; context: MigrationContext }) {
  const [active, show] = useState(false);
  return (
    <>
      <button type="button" onClick={() => show(true)}>
        Preview translation
      </button>
      {active && createPortal(<Review {...props} close={() => show(false)} />, document.body)}
    </>
  );
}

function inspect(source: string, context: MigrationContext) {
  try {
    return { review: reviewMigration(source, context) };
  } catch (e) {
    return { error: String(e) };
  }
}
function Review({
  source,
  context,
  close,
}: {
  source: string;
  context: MigrationContext;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    left = useRef<HTMLTextAreaElement>(null),
    right = useRef<HTMLTextAreaElement>(null);
  const [initial] = useState(source);
  const [text, edit] = useState(source);
  const [{ review, error }, replace] = useState(() => inspect(source, context));
  const [draft, setDraft] = useState(review?.plan.draft ?? "");
  const [notice, setNotice] = useState("");
  const plan = review?.plan;
  const stale = source !== initial || review?.stale(text, context);
  const changed = draft !== plan?.draft;
  const disabled = stale || changed || !review || !!review.errors.length;
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  function refresh() {
    const next = inspect(text, context);
    replace(next);
    setDraft(next.review?.plan.draft ?? "");
    setNotice("");
  }
  function action(run: () => void) {
    try {
      run();
    } catch (e) {
      setNotice(String(e));
    }
  }
  function transfer(download: boolean) {
    if (!review || source !== initial) return;
    const code = review.strictExport(text, draft, context);
    if (download) {
      const url = URL.createObjectURL(new Blob([code], { type: "text/plain;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "translated.m3dlang";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else if (context.kind === "scene" && context.open) {
      close();
      context.open(code);
    }
  }
  const label = context.kind === "scene" ? "Scene Script" : "Journey v1";
  return (
    <dialog
      className="migration-dialog"
      ref={dialog}
      aria-label="Translation preview"
      onCancel={close}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header>
        <h2>{label} → Math3D Language</h2>
        <button type="button" onClick={close}>
          Cancel translation
        </button>
      </header>
      <p>
        These are working copies. The original source and scene stay unchanged. Refresh replaces the command
        copy.
      </p>
      <div className="migration-editors">
        <label>
          {label} copy
          <textarea
            ref={left}
            value={text}
            onChange={(e) => {
              edit(e.target.value);
              setNotice("");
            }}
            maxLength={80000}
            spellCheck={false}
          />
        </label>
        <label>
          Command copy
          <textarea
            ref={right}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setNotice("");
            }}
            spellCheck={false}
          />
        </label>
      </div>
      <div className="migration-actions">
        <button type="button" onClick={refresh} disabled={source !== initial}>
          Refresh translation
        </button>
        <button
          type="button"
          disabled={disabled || !plan?.strict}
          onClick={() => action(() => transfer(true))}
        >
          Export strict commands
        </button>
        {context.kind === "scene" && context.open && (
          <button
            type="button"
            disabled={disabled || !plan?.strict}
            onClick={() => action(() => transfer(false))}
          >
            Review in command bar
          </button>
        )}
        {context.kind === "journey" && plan && "manifest" in plan && (
          <button
            type="button"
            disabled={stale || changed || !plan.ready || context.blocked}
            onClick={() =>
              action(() => {
                const result = review!.checkJourney(text, draft, context);
                setNotice(
                  result.outputs
                    .map(
                      (r) =>
                        r.id +
                        " · " +
                        (r.formula ??
                          (typeof r.value === "string"
                            ? r.value
                            : typeof r.value === "object" && !Array.isArray(r.value)
                              ? "Plot"
                              : JSON.stringify(r.value))),
                    )
                    .join(" / "),
                );
              })
            }
          >
            Check native plan
          </button>
        )}
      </div>
      <p role="status">
        {stale
          ? "LANG008 · Source or scene changed"
          : changed && plan
            ? "Edited commands · source map out of date"
            : plan?.strict && !disabled
              ? "Exact mapping available"
              : "Strict export blocked"}
        {notice && " · " + notice}
      </p>
      {error && <p role="alert">{error}</p>}
      {review?.errors.map((e, i) => (
        <p key={i} role="alert">
          {e}
        </p>
      ))}
      {plan && "manifest" in plan && (
        <details>
          <summary>
            Journey plan · revision {plan.manifest.revision} · {plan.manifest.backend} · outputs{" "}
            {plan.manifest.outputs.join(", ")}
          </summary>
          <pre>{JSON.stringify(plan.manifest, null, 2)}</pre>
        </details>
      )}
      {plan && "datasetObjectIds" in plan && plan.datasetObjectIds.length > 0 && (
        <p>Imported datasets stay attached · {plan.datasetObjectIds.join(", ")}</p>
      )}
      {plan && (
        <ol aria-label="Source map">
          {plan.rows.map((r, i) => (
            <li key={i}>
              <button
                type="button"
                disabled={!!stale}
                onClick={() => {
                  const el = left.current!;
                  const offset = (n: number) => text.slice(0, n).replace(/\r\n/g, "\n").length;
                  el.focus();
                  el.setSelectionRange(offset(r.range.start), offset(r.range.end));
                  el.scrollTop = Math.max(0, (r.range.line - 3) * 21);
                }}
              >
                Line {r.range.line}
              </button>{" "}
              <strong>{r.label}</strong> · {r.status}
              {"affected" in r && r.affected.length > 0 && " · " + r.affected.join(", ")}
              {r.target && (
                <button
                  type="button"
                  disabled={!!stale || changed}
                  onClick={() => {
                    const el = right.current!;
                    el.focus();
                    el.setSelectionRange(r.target!.start, r.target!.end);
                  }}
                >
                  Locate command
                </button>
              )}
              {r.issues.map((message, j) => (
                <div key={j}>{message}</div>
              ))}
            </li>
          ))}
        </ol>
      )}
    </dialog>
  );
}
