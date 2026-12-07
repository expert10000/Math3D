import { useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { GeometryScriptOverlay, GeometryScriptPlacementContext } from "./GeometryScriptPlacement";
import { indentScriptSelection, readScriptEditorSession, retainScriptSnapshot, writeScriptEditorSession, type ScriptSnapshot } from "../geometry/scriptEditorSession";
import "./geometryScriptWorkspace.css";

export type GeometryScriptRunResult = {
  ok: boolean;
  message?: string;
  error?: string;
  sceneSource?: string;
  sceneUnchanged?: boolean;
};
export type GeometryScriptDiagnostic = { severity: "error" | "warning"; message: string; line?: number; kind?: "reference" | "construction" };

type Props = {
  language: string;
  draft: string;
  sceneSource: string;
  onDraftChange: (source: string) => void;
  onRun: (source: string) => GeometryScriptRunResult;
  editorLabel: string;
  sourceLabel: string;
  editorRef?: RefObject<HTMLTextAreaElement | null>;
  editorTestId?: string;
  runTestId?: string;
  captureTestId?: string;
  errorTestId?: string;
  statusTestId?: string;
  error?: string | null;
  status?: string | null;
  captureMessage?: string;
  note?: ReactNode;
  draftActions?: ReactNode;
  sessionId?: string;
  validate?: (source: string) => readonly GeometryScriptDiagnostic[];
  workflow?: ReactNode;
  onClearFeedback?: () => void;
};

/** Shared presentation; the native scene adapter remains responsible for execution. */
export function GeometryScriptWorkspace(props: Props) {
  const placement = useContext(GeometryScriptPlacementContext);
  return <GeometryScriptWorkspaceBody key={`${placement.sessionScope ?? "workspace"}:${props.sessionId ?? props.language}`} {...props} />;
}
function GeometryScriptWorkspaceBody(props: Props) {
  const { draft, sceneSource } = props;
  const placement = useContext(GeometryScriptPlacementContext);
  const sessionKey = `math3d.script-editor.v1:${placement.sessionScope ?? "workspace"}:${props.sessionId ?? props.language}`;
  const [saved] = useState(() => readScriptEditorSession(sessionKey));
  const [recoveryPending, setRecoveryPending] = useState(!!saved && (saved.draft !== draft || saved.snapshot !== null && saved.sceneSource !== sceneSource));
  const [storageIssue, setStorageIssue] = useState(false);
  const inViewport = placement.placement === "viewport" && placement.viewport !== null;
  const localEditorRef = useRef<HTMLTextAreaElement>(null);
  const editorRef = props.editorRef ?? localEditorRef;
  const id = useId();
  const [snapshot, setSnapshot] = useState<ScriptSnapshot | null>(() => saved?.sceneSource === sceneSource ? saved.snapshot : null);
  const [previousSnapshots, setPreviousSnapshots] = useState<ScriptSnapshot[]>(saved?.previousSnapshots ?? []);
  const [view, setView] = useState<"draft" | "snapshot">(() => saved?.sceneSource === sceneSource ? saved.view : "draft");
  const gutterRef = useRef<HTMLPreElement>(null);
  const [baseline, setBaseline] = useState({ draft, sceneSource, applied: false });
  const [result, setResult] = useState<GeometryScriptRunResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [runState, setRunState] = useState<"idle" | "applied" | "failed">("idle");
  const [captureError, setCaptureError] = useState<string | null>(null);
  useEffect(() => {
    setResult(current => {
      if (current?.ok && !props.error && (props.status == null || props.status === current.message)) return current;
      if (current && !current.ok && props.error === current.error) return current;
      return null;
    });
  }, [props.error, props.status]);
  useEffect(() => {
    if (recoveryPending) return;
    const data = { version: 1 as const, draft, sceneSource, snapshot, previousSnapshots, view };
    const timer = setTimeout(() => setStorageIssue(!writeScriptEditorSession(sessionKey, data)), 200);
    return () => { clearTimeout(timer); writeScriptEditorSession(sessionKey, data); };
  }, [sessionKey, draft, sceneSource, snapshot, previousSnapshots, view, recoveryPending]);
  const isSnapshot = view === "snapshot" && snapshot !== null;
  const source = isSnapshot ? snapshot.source : draft;
  const diagnostics = useMemo<readonly GeometryScriptDiagnostic[]>(() => {
    try { return props.validate?.(source) ?? []; }
    catch (error) { return [{ severity: "error" as const, message: error instanceof Error ? error.message : "Source validation failed." }]; }
  }, [source, props.validate]);
  const syntaxError = diagnostics.find(entry => entry.severity === "error");
  const draftChanged = draft !== baseline.draft;
  const sceneChanged = sceneSource !== baseline.sceneSource;
  const syncLabel = isSnapshot ? (snapshot.source !== snapshot.base ? "Snapshot changed" : "Scene snapshot")
    : draftChanged && sceneChanged ? "Scene and draft changed"
    : draftChanged ? "Draft changed" : sceneChanged ? "Scene changed"
    : baseline.applied ? "Applied" : "Draft ready";
  const error = result ? (result.ok ? null : result.error ?? "Script execution failed.") : props.error;
  const message = result ? (result.ok ? result.message : null) : props.status;
  const errorLine = error?.match(/\bline\s+(\d+)/i)?.[1];
  const executionLabel = error ? "Run failed" : syntaxError ? syntaxError.kind ? "Script error" : "Syntax error" : sceneChanged ? "Scene changed"
    : runState === "applied" ? "Run applied" : syncLabel;
  const feedbackMessage = error || diagnostics.filter(entry => entry.severity === "error").map(entry => `${entry.line ? `Line ${entry.line}: ` : ""}${entry.message}`).join("\n");
  const feedbackLine = errorLine ? Number(errorLine) : syntaxError?.line;
  useEffect(() => {
    placement.onFeedback?.(feedbackMessage ? { message: feedbackMessage, line: feedbackLine } : null);
    return () => placement.onFeedback?.(null);
  }, [placement.onFeedback, feedbackMessage, feedbackLine]);
  const updateSource = (text: string) => {
    props.onClearFeedback?.();
    if (isSnapshot) setSnapshot({ ...snapshot, source: text });
    else props.onDraftChange(text);
    setResult({ ok: true }); setRunState("idle"); setNotice(null);
    setCaptureError(null);
  };

  const focusLine = (lineNumber: number) => {
    const editor = editorRef.current;
    if (!editor) return;
    const lines = editor.value.split("\n");
    const line = Math.max(1, Math.min(lines.length, lineNumber));
    const start = lines.slice(0, line - 1).reduce((sum, text) => sum + text.length + 1, 0);
    editor.focus({ preventScroll: true });
    editor.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0));
    const lineHeight = Number.parseFloat(getComputedStyle(editor).lineHeight) || 20;
    editor.scrollTop = Math.max(0, (line - 2) * lineHeight);
  };

  const capture = () => {
    props.onClearFeedback?.();
    const omitted = sceneSource.split(/\r?\n/).filter(line => /^# unsupported\b/.test(line.trim()));
    if (omitted.length) { setCaptureError(`Scene capture is incomplete: ${omitted.join("; ")}. Export the scene to preserve its full construction.`); return; }
    setCaptureError(null);
    setPreviousSnapshots(history => retainScriptSnapshot(history, snapshot));
    setSnapshot({ source: sceneSource, base: sceneSource });
    setView("snapshot");
    setResult({ ok: true, message: props.captureMessage });
    setRunState("idle");
    setNotice("Scene captured as an editable snapshot. Your authored draft is retained. Edited earlier snapshots are in History.");
  };
  const run = () => {
    setCaptureError(null);
    let next: GeometryScriptRunResult;
    try { next = syntaxError ? { ok: false, sceneUnchanged: true,
      error: diagnostics.filter(entry => entry.severity === "error").map(entry => `${entry.line ? `Line ${entry.line}: ` : ""}${entry.message}`).join("\n") } : props.onRun(source); }
    catch (error) { next = { ok: false, error: error instanceof Error ? error.message : "Unexpected execution error.", sceneUnchanged: false }; }
    setResult(next);
    setNotice(null);
    setRunState(next.ok ? "applied" : "failed");
    if (next.ok) {
      const appliedScene = next.sceneSource ?? sceneSource;
      setBaseline({ draft, sceneSource: appliedScene, applied: !isSnapshot || source === draft });
      if (isSnapshot) setSnapshot({ source, base: appliedScene });
    } else {
      const line = next.error?.match(/\bline\s+(\d+)/i)?.[1];
      // The failed source is already in the editor. A deferred selection change
      // can interrupt the next edit/paste and insert it into the old error line.
      if (line) focusLine(Number(line));
    }
  };

  const workspace = <section className="geometry-script-workspace" data-testid="geometry-script-workspace" aria-label={`${props.language} script and scene`}>
    <div className={`geometry-script-controls${inViewport ? " is-overlay" : ""}`}>
    {inViewport && props.workflow}
    <div className="geometry-script-heading">{!inViewport && <strong>Script ↔ Scene</strong>}<span>{props.language}</span></div>
    {!inViewport && <div className="geometry-script-toolbar" aria-label="Script editor placement">
      <button type="button" aria-pressed={!inViewport} onClick={() => placement.onChange("sidebar")}>Sidebar</button>
      <button type="button" aria-pressed={inViewport} disabled={!placement.viewport} onClick={() => placement.onChange("viewport")}>Viewport</button>
    </div>}
    <div className="geometry-script-toolbar">
      <button type="button" data-testid={props.runTestId} onClick={run}>Run script → scene</button>
      <button type="button" data-testid={props.captureTestId} onClick={capture}>Scene → script</button>
      <span className={`geometry-script-sync${error ? " geometry-script-failed" : runState === "applied" ? " geometry-script-applied" : ""}`}
        role="status" data-testid="geometry-script-execution-status">{executionLabel}{errorLine || syntaxError?.line ? ` · line ${errorLine ?? syntaxError?.line}` : ""}</span>
    </div>
    {error && <div id={`${id}-error`} className="geometry-script-run-error" role="alert" data-testid={props.errorTestId}>
      <strong>Run failed</strong><p>{error}</p><p>{result?.sceneUnchanged === false ? "Execution stopped unexpectedly. Inspect the scene before rerunning." : "Scene unchanged. Fix the source and run again."}</p>
      {errorLine && <button type="button" onClick={() => focusLine(Number(errorLine))}>Go to line {errorLine}</button>}
    </div>}
    {captureError && <p className="geometry-script-run-error" role="alert">{captureError}</p>}
    {!error && !syntaxError && !sceneChanged && runState === "applied" && <p className="geometry-script-applied">Run applied to the scene.</p>}
    {!error && syntaxError && <div className="geometry-script-run-error" role="alert" data-testid="geometry-script-syntax-error">
      <strong>Script has {diagnostics.filter(entry => entry.severity === "error").length} error(s). Scene unchanged.</strong>
      <ul>{diagnostics.filter(entry => entry.severity === "error").map((entry, index) => <li key={index}>
        {entry.line && <button type="button" onClick={() => focusLine(entry.line!)}>Go to line {entry.line}</button>} {entry.message}
      </li>)}</ul>
    </div>}
    </div>
    {recoveryPending && saved && <div className="geometry-script-recovery" role="status">
      <strong>Recovered editor source is available.</strong><p>The saved scene has not been changed.</p>
      <button type="button" onClick={() => {
        setPreviousSnapshots(history => retainScriptSnapshot(history, { source: draft, base: saved.draft }));
        props.onClearFeedback?.(); setResult({ ok: true }); setRunState("idle");
        props.onDraftChange(saved.draft); setSnapshot(saved.snapshot); setView(saved.view); setRecoveryPending(false);
        setNotice("Recovered source restored. Run it explicitly to update the scene.");
      }}>Restore recovered draft</button>
      <button type="button" onClick={() => { setPreviousSnapshots(history => retainScriptSnapshot(history, saved.snapshot)); setRecoveryPending(false); }}>Keep current draft</button>
    </div>}
    {storageIssue && <p className="geometry-script-warning">Local recovery is unavailable. Export your script to keep a copy.</p>}
    <div className="geometry-script-toolbar" aria-label="Script versions">
      <button type="button" aria-pressed={!isSnapshot} onClick={() => { props.onClearFeedback?.(); setView("draft"); setResult({ ok: true }); setRunState("idle"); }}>Authored draft</button>
      {snapshot && <button type="button" aria-pressed={isSnapshot} onClick={() => { props.onClearFeedback?.(); setView("snapshot"); setResult({ ok: true }); setRunState("idle"); }}>Scene snapshot</button>}
    </div>
    <label htmlFor={`${id}-editor`}>{isSnapshot ? "Editable scene snapshot · authored draft retained" : props.editorLabel}</label>
    <div className="geometry-script-editor-field">
    <pre ref={gutterRef} aria-hidden="true" className="geometry-script-line-numbers">{source.split("\n").map((_, index) => index + 1).join("\n")}</pre>
    <textarea id={`${id}-editor`} ref={editorRef} data-testid={props.editorTestId}
      aria-label={isSnapshot ? "Editable scene snapshot" : props.editorLabel} value={source} rows={16} spellCheck={false} wrap="off"
      aria-invalid={Boolean(error || syntaxError)} aria-describedby={error ? `${id}-error` : undefined}
      onChange={event => updateSource(event.target.value)}
      onScroll={event => { if (gutterRef.current) gutterRef.current.scrollTop = event.currentTarget.scrollTop; }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if ((event.ctrlKey || event.metaKey) && event.key === "Enter") { event.preventDefault(); event.stopPropagation(); run(); }
        else if (event.key === "Tab") {
          event.preventDefault(); event.stopPropagation();
          const next = indentScriptSelection(source, event.currentTarget.selectionStart, event.currentTarget.selectionEnd, event.shiftKey);
          updateSource(next.text); requestAnimationFrame(() => editorRef.current?.setSelectionRange(next.start, next.end));
        }
      }} />
    </div>
    <div className="geometry-script-toolbar"><span className="geometry-script-note">Ctrl/Cmd+Enter: run · Tab/Shift+Tab: indent</span>
      <button type="button" onClick={() => {
        const url = URL.createObjectURL(new Blob([source], { type: "text/plain;charset=utf-8" }));
        const link = document.createElement("a"); link.href = url; link.download = `${(props.sessionId ?? "geometry-script").replace(/[^a-z0-9_-]/gi, "-")}.txt`; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}>Export script</button></div>
    {previousSnapshots.length > 0 && <details><summary>Snapshot history ({previousSnapshots.length}, last 10 edited copies)</summary>
      {previousSnapshots.map((entry, index) => <button key={index} type="button" onClick={() => {
        props.onClearFeedback?.();
        setPreviousSnapshots(history => retainScriptSnapshot(history, snapshot)); setSnapshot(entry); setView("snapshot"); setResult({ ok: true }); setRunState("idle");
      }}>Restore snapshot {index + 1}</button>)}
    </details>}
    {isSnapshot && snapshot.base !== sceneSource && <p className="geometry-script-warning">The scene changed since this snapshot was captured. Capture again to use its latest state.</p>}
    {!isSnapshot && props.draftActions && <div className="geometry-script-toolbar">{props.draftActions}</div>}
    <details>
      <summary>Current scene source (follows scene edits)</summary>
      <textarea aria-label={props.sourceLabel} readOnly value={sceneSource} rows={8} spellCheck={false} />
    </details>
    {props.note && <div className="geometry-script-note">{props.note}</div>}
    <div className="geometry-script-messages" aria-label="Script messages">
      <strong>Messages</strong>
      {notice && <p role="status">{notice}</p>}
      {error ? <p className="geometry-script-failed">Execution stopped. See the error above the editor.</p>
        : message ? <p role="status" data-testid={props.statusTestId}>{message}</p>
        : !notice && <p>Run the active source to update this scene, or capture the scene as a script copy.</p>}
    </div>
  </section>;
  if (!inViewport) return workspace;
  return <>
    <div className="geometry-script-sidebar-placeholder">
      <strong>Script editor is in the viewport</strong>
      <button type="button" onClick={() => placement.onChange("sidebar")}>Dock editor in sidebar</button>
    </div>
    {createPortal(<GeometryScriptOverlay onDock={() => placement.onChange("sidebar")}>{workspace}</GeometryScriptOverlay>, placement.viewport!)}
  </>;
}
