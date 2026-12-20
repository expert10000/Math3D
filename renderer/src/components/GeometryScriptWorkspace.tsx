import {MigrationPreview} from "./MigrationPreview";
import type {MigrationContext} from "../kernel/migrationReview";
import { useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { GeometryScriptOverlay, GeometryScriptPlacementContext } from "./GeometryScriptPlacement";
import { indentScriptSelection, readScriptEditorSession, retainScriptSnapshot, writeScriptEditorSession, type ScriptSnapshot } from "../geometry/scriptEditorSession";
import { createLiveScriptBuffer, mergeLiveScript, synchronizeLiveScript } from "../geometry/liveScriptMerge";
import { scriptDefinitionId, scriptLineObjectIds } from "../geometry/scriptSceneSelection";
import { useGeometryWorkspaceLink } from "./GeometryWorkspaceLink";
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
  migration?:Extract<MigrationContext,{kind:"scene"}>;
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
  constructionTools?: ReactNode;
  draftActions?: ReactNode;
  sessionId?: string;
  validate?: (source: string) => readonly GeometryScriptDiagnostic[];
  workflow?: ReactNode;
  onClearFeedback?: () => void;
  checks?: { errors: readonly string[]; results: readonly { id: string; label: string; status: string; residual: number | null; tolerance: number }[] };
};

/** Shared presentation; the native scene adapter remains responsible for execution. */
export function GeometryScriptWorkspace(props: Props) {
  const placement = useContext(GeometryScriptPlacementContext);
  return <GeometryScriptWorkspaceBody key={`${placement.sessionScope ?? "workspace"}:${props.sessionId ?? props.language}`} {...props} />;
}
function GeometryScriptWorkspaceBody(props: Props) {
  const { draft, sceneSource } = props;
  const workspaceLink = useGeometryWorkspaceLink();
  const selectionFromScene = useRef(false);
  const resizeDrag = useRef<{ x: number; width: number } | null>(null);
  const placement = useContext(GeometryScriptPlacementContext);
  const sessionKey = `math3d.script-editor.v1:${placement.sessionScope ?? "workspace"}:${props.sessionId ?? props.language}`;
  const [saved] = useState(() => readScriptEditorSession(sessionKey));
  const [recoveryPending, setRecoveryPending] = useState(!!saved && (saved.draft !== draft ||
    (saved.snapshot !== null || saved.live && saved.live.source !== saved.live.applied) && saved.sceneSource !== sceneSource));
  const [storageIssue, setStorageIssue] = useState(false);
  const inViewport = placement.placement === "viewport" && placement.viewport !== null;
  const inDock = placement.placement === "docked" && !!placement.dock;
  const localEditorRef = useRef<HTMLTextAreaElement>(null);
  const editorRef = props.editorRef ?? localEditorRef;
  const id = useId();
  const [snapshot, setSnapshot] = useState<ScriptSnapshot | null>(() => saved?.sceneSource === sceneSource ? saved.snapshot : null);
  const [previousSnapshots, setPreviousSnapshots] = useState<ScriptSnapshot[]>(saved?.previousSnapshots ?? []);
  const [view, setView] = useState<"draft" | "snapshot" | "live">(() => saved?.view === "live" ? "live" : saved?.sceneSource === sceneSource ? saved.view : "draft");
  const [live, setLive] = useState(() => saved?.live ?? createLiveScriptBuffer(sceneSource));
  const liveSync = useMemo(() => synchronizeLiveScript(live, sceneSource), [live, sceneSource]);
  const liveBuffer = liveSync.buffer;
  useEffect(() => {
    if (recoveryPending || live.source === liveBuffer.source && live.base === liveBuffer.base && live.applied === liveBuffer.applied && live.resolutions === liveBuffer.resolutions) return;
    setLive(liveBuffer);
  }, [live, liveBuffer, recoveryPending]);
  const [messageTab, setMessageTab] = useState<"messages" | "checks">("messages");
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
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
    const data = { version: 1 as const, draft, sceneSource, snapshot, previousSnapshots, view, live: liveBuffer };
    const flush = () => { writeScriptEditorSession(sessionKey, data); };
    window.addEventListener("pagehide", flush);
    const timer = setTimeout(() => setStorageIssue(!writeScriptEditorSession(sessionKey, data)), 200);
    return () => { clearTimeout(timer); flush(); window.removeEventListener("pagehide", flush); };
  }, [sessionKey, draft, sceneSource, snapshot, previousSnapshots, view, liveBuffer, recoveryPending]);
  const isSnapshot = view === "snapshot" && snapshot !== null;
  const isLive = view === "live";
  const source = isLive ? liveBuffer.source : isSnapshot ? snapshot.source : draft;
  const liveConflicts = isLive ? liveSync.conflicts : [];
  const liveDirty = liveBuffer.source !== liveBuffer.applied;
  const diagnostics = useMemo<readonly GeometryScriptDiagnostic[]>(() => {
    try { return props.validate?.(source) ?? []; }
    catch (error) { return [{ severity: "error" as const, message: error instanceof Error ? error.message : "Source validation failed." }]; }
  }, [source, props.validate]);
  const syntaxError = diagnostics.find(entry => entry.severity === "error");
  const draftChanged = draft !== baseline.draft;
  const sceneChanged = sceneSource !== baseline.sceneSource;
  const syncLabel = isLive ? "Live scene source" : isSnapshot ? (snapshot.source !== snapshot.base ? "Snapshot changed" : "Scene snapshot")
    : draftChanged && sceneChanged ? "Scene and draft changed"
    : draftChanged ? "Draft changed" : sceneChanged ? "Scene changed"
    : baseline.applied ? "Applied" : "Draft ready";
  const error = result ? (result.ok ? null : result.error ?? "Script execution failed.") : props.error;
  const message = result ? (result.ok ? result.message : null) : props.status;
  const errorLine = error?.match(/\bline\s+(\d+)/i)?.[1];
  const executionLabel = error ? "Run failed" : syntaxError ? syntaxError.kind ? "Script error" : "Syntax error"
    : isLive ? liveConflicts.length ? "Resolve scene changes" : liveDirty ? "Unsaved live edits" : runState === "applied" ? "Run applied" : "Following scene"
    : isSnapshot ? snapshot.base !== sceneSource ? "Snapshot out of date" : runState === "applied" ? "Run applied" : syncLabel
    : sceneChanged ? syncLabel : runState === "applied" ? "Run applied" : syncLabel;
  const feedbackMessage = error || diagnostics.filter(entry => entry.severity === "error").map(entry => `${entry.line ? `Line ${entry.line}: ` : ""}${entry.message}`).join("\n");
  const feedbackLine = errorLine ? Number(errorLine) : syntaxError?.line;
  useEffect(() => {
    placement.onFeedback?.(feedbackMessage ? { message: feedbackMessage, line: feedbackLine } : null);
    return () => placement.onFeedback?.(null);
  }, [placement.onFeedback, feedbackMessage, feedbackLine]);
  const updateSource = (text: string) => {
    props.onClearFeedback?.();
    if (isLive) setLive({ ...liveBuffer, source: text });
    else if (isSnapshot) setSnapshot({ ...snapshot, source: text });
    else props.onDraftChange(text);
    setResult({ ok: true }); setRunState("idle"); setNotice(null);
    setCaptureError(null);
  };

  const focusLine = (lineNumber: number, focus = true) => {
    const editor = editorRef.current;
    if (!editor) return;
    const lines = editor.value.split("\n");
    const line = Math.max(1, Math.min(lines.length, lineNumber));
    const start = lines.slice(0, line - 1).reduce((sum, text) => sum + text.length + 1, 0);
    if (focus) editor.focus({ preventScroll: true });
    editor.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0));
    if (!focus) {
      const expected = editor.value;
      requestAnimationFrame(() => { if (editorRef.current === editor && editor.value === expected && selectionFromScene.current) editor.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0)); });
    }
    const lineHeight = Number.parseFloat(getComputedStyle(editor).lineHeight) || 20;
    editor.scrollTop = Math.max(0, (line - 2) * lineHeight);
    if (gutterRef.current) gutterRef.current.scrollTop = editor.scrollTop;
    setCursor({ line, column: 1 });
  };
  useEffect(() => {
    if (workspaceLink.selection.origin === "script" || !workspaceLink.selection.ids.length) return;
    const lines = source.split("\n");
    let line = lines.findIndex(text => scriptDefinitionId(text) === workspaceLink.selection.ids[0]);
    if (line < 0) line = lines.findIndex(text => workspaceLink.selection.ids.includes(scriptDefinitionId(text) ?? ""));
    if (line < 0) return;
    selectionFromScene.current = true; focusLine(line + 1, false);
  }, [workspaceLink.selection.token]);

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
    if (liveConflicts.length) { setNotice("Resolve the overlapping scene changes before running. Your text is retained."); focusLine(liveConflicts[0].line); return; }
    setCaptureError(null);
    let next: GeometryScriptRunResult;
    try { next = syntaxError ? { ok: false, sceneUnchanged: true,
      error: diagnostics.filter(entry => entry.severity === "error").map(entry => `${entry.line ? `Line ${entry.line}: ` : ""}${entry.message}`).join("\n") } : props.onRun(source); }
    catch (error) { next = { ok: false, error: error instanceof Error ? error.message : "Unexpected execution error.", sceneUnchanged: false }; }
    setResult(next);
    setNotice(null);
    setRunState(next.ok ? "applied" : "failed");
    if (next.ok) {
      workspaceLink.didRun(next.sceneSource);
      const appliedScene = next.sceneSource ?? sceneSource;
      setBaseline({ draft, sceneSource: appliedScene, applied: !isSnapshot || source === draft });
      if (isSnapshot) setSnapshot({ source, base: appliedScene });
      if (isLive) setLive({ source, base: appliedScene, applied: source });
    } else {
      const line = next.error?.match(/\bline\s+(\d+)/i)?.[1];
      // The failed source is already in the editor. A deferred selection change
      // can interrupt the next edit/paste and insert it into the old error line.
      if (line) focusLine(Number(line));
    }
  };

  const workspace = <section className={`geometry-script-workspace${inDock ? " is-docked" : ""}`} data-view={isLive ? "live" : isSnapshot ? "snapshot" : "draft"} data-testid="geometry-script-workspace" aria-label={`${props.language} script and scene`}>
    {inDock && placement.onDockWidthChange && <div className="geometry-script-dock-resizer" role="separator" aria-label="Script dock width" aria-orientation="vertical" aria-valuemin={260} aria-valuemax={720} aria-valuenow={placement.dockWidth ?? 420} tabIndex={0}
      onPointerDown={event => { resizeDrag.current = { x: event.clientX, width: placement.dock?.getBoundingClientRect().width ?? placement.dockWidth ?? 420 }; event.currentTarget.setPointerCapture(event.pointerId); }}
      onPointerMove={event => { if (resizeDrag.current) placement.onDockWidthChange?.(resizeDrag.current.width + event.clientX - resizeDrag.current.x); }}
      onPointerUp={() => { resizeDrag.current = null; }} onPointerCancel={() => { resizeDrag.current = null; }}
      onKeyDown={event => { if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); event.stopPropagation(); placement.onDockWidthChange?.((placement.dockWidth ?? 420) + (event.key === "ArrowRight" ? 20 : -20)); } }} />}
    <div className={`geometry-script-controls${inViewport ? " is-overlay" : ""}`}>
    {(inViewport || inDock) && props.workflow}
    <div className="geometry-script-heading">{!inViewport && <strong>Script ↔ Scene</strong>}<span>{props.language}</span></div>
    {!inViewport && <div className="geometry-script-toolbar" aria-label="Script editor placement">
      <button type="button" aria-pressed={inDock} disabled={!placement.dock} onClick={() => placement.onChange("docked")}>Docked</button>
      <button type="button" aria-pressed={!inDock && !inViewport} onClick={() => placement.onChange("sidebar")}>Sidebar</button>
      <button type="button" aria-pressed={inViewport} disabled={!placement.viewport} onClick={() => placement.onChange("viewport")}>Viewport</button>
    </div>}
    <div className="geometry-script-toolbar">
      <button type="button" className="geometry-script-run" data-testid={props.runTestId} disabled={liveConflicts.length > 0} title="Apply the active editable source · Ctrl/Cmd+Enter" onClick={run}>Run script → scene</button>
      {props.constructionTools}
      {props.migration&&<MigrationPreview source={source} context={props.migration}/>}
      <button type="button" data-testid={props.captureTestId} onClick={capture}>Scene → script</button>
      <span className={`geometry-script-sync${error ? " geometry-script-failed" : runState === "applied" ? " geometry-script-applied" : ""}`}
        role="status" data-testid="geometry-script-execution-status">{executionLabel}{errorLine || syntaxError?.line ? ` · line ${errorLine ?? syntaxError?.line}` : ""}</span>
    </div>
    {liveConflicts.length > 0 && <div className="geometry-script-run-error geometry-script-live-conflict" role="alert" data-testid="geometry-script-live-conflict">
      <strong>Scene changes overlap your edits ({liveConflicts.length}).</strong>
      <p>Your text is retained. Choose which changes to use before Run. Other scene changes have already been merged.</p>
      <details><summary>Review overlapping lines</summary>{liveConflicts.map(conflict => <div key={conflict.key} data-testid="geometry-script-conflict-line">
        <button type="button" onClick={() => focusLine(conflict.line)}>Line {conflict.line}</button>
        <p>Your edit</p><pre>{conflict.yours || "(deleted)"}</pre><p>Scene change</p><pre>{conflict.scene || "(deleted)"}</pre>
        <div className="geometry-script-toolbar">
          <button type="button" onClick={() => setLive({ ...liveBuffer, resolutions: { ...live.resolutions, [conflict.key]: "local" } })}>Keep my edit on line {conflict.line}</button>
          <button type="button" onClick={() => setLive({ ...liveBuffer, resolutions: { ...live.resolutions, [conflict.key]: "scene" } })}>Use scene on line {conflict.line}</button>
        </div>
      </div>)}</details>
      <div className="geometry-script-toolbar">
        <button type="button" onClick={() => { setLive({ ...liveBuffer, base: sceneSource, resolutions: undefined }); setNotice("Your edits are retained for Run."); }}>Keep my edits</button>
        <button type="button" onClick={() => { setLive({ ...liveBuffer, source: mergeLiveScript(live.base, live.source, sceneSource, "scene", live.resolutions).source, base: sceneSource, resolutions: undefined }); setNotice("Overlapping lines now use the scene values. Other edits are retained."); }}>Use scene changes</button>
      </div>
    </div>}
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
        setPreviousSnapshots(history => retainScriptSnapshot(retainScriptSnapshot(history, { source: draft, base: saved.draft }), { source: liveBuffer.source, base: liveBuffer.applied }));
        props.onClearFeedback?.(); setResult({ ok: true }); setRunState("idle");
        props.onDraftChange(saved.draft); setSnapshot(saved.snapshot); setLive(saved.live ?? createLiveScriptBuffer(sceneSource)); setView(saved.view); setRecoveryPending(false);
        setNotice("Recovered source restored. Run it explicitly to update the scene.");
      }}>Restore recovered draft</button>
      <button type="button" onClick={() => { setPreviousSnapshots(history => retainScriptSnapshot(retainScriptSnapshot(retainScriptSnapshot(history, saved.snapshot), saved.live ? { source: saved.live.source, base: saved.live.applied } : null), { source: liveBuffer.source, base: liveBuffer.applied })); setLive(createLiveScriptBuffer(sceneSource)); setRecoveryPending(false); }}>Keep current draft</button>
    </div>}
    {storageIssue && <p className="geometry-script-warning">Local recovery is unavailable. Export your script to keep a copy.</p>}
    <div className="geometry-script-toolbar" aria-label="Script versions">
      <button type="button" aria-pressed={!isSnapshot && !isLive} onClick={() => { props.onClearFeedback?.(); setView("draft"); setResult({ ok: true }); setRunState("idle"); }}>Authored draft</button>
      <button type="button" aria-pressed={isLive} onClick={() => { props.onClearFeedback?.(); setView("live"); setResult({ ok: true }); setRunState("idle"); }}>Live scene source</button>
      {snapshot && <button type="button" aria-pressed={isSnapshot} onClick={() => { props.onClearFeedback?.(); setView("snapshot"); setResult({ ok: true }); setRunState("idle"); }}>Scene snapshot</button>}
    </div>
    <label htmlFor={`${id}-editor`} className="geometry-script-source-label">{isLive ? "Live scene script · editable · scene changes merge with your edits" : isSnapshot ? "Editable scene snapshot · authored draft retained" : props.editorLabel}</label>
    {workspaceLink.selection.ids.length > 0 && <span className="geometry-script-selected" data-testid="geometry-script-selected-object">Selected: {workspaceLink.selection.ids.join(", ")}</span>}
    <div className="geometry-script-editor-field">
    <pre ref={gutterRef} aria-hidden="true" className="geometry-script-line-numbers">{source.split("\n").map((_, index) => <span key={index} data-active={cursor.line === index + 1}>{index + 1}</span>)}</pre>
    <textarea id={`${id}-editor`} ref={editorRef} data-testid={props.editorTestId}
      aria-label={isLive ? "Live scene source" : isSnapshot ? "Editable scene snapshot" : props.editorLabel} value={source} rows={16} spellCheck={false} wrap="off"
      aria-invalid={Boolean(error || syntaxError)} aria-describedby={error ? `${id}-error` : undefined}
      onChange={event => updateSource(event.target.value)}
      onScroll={event => { if (gutterRef.current) gutterRef.current.scrollTop = event.currentTarget.scrollTop; }}
      onPointerDown={() => { selectionFromScene.current = false; }}
      onSelect={event => { const before = event.currentTarget.value.slice(0, event.currentTarget.selectionStart).split("\n"); setCursor({ line: before.length, column: before[before.length - 1].length + 1 });
        if (!selectionFromScene.current) workspaceLink.select(scriptLineObjectIds(source, before.length), "script"); }}
      onKeyDown={event => {
        selectionFromScene.current = false;
        if (event.nativeEvent.isComposing) return;
        if ((event.ctrlKey || event.metaKey) && event.key === "Enter") { event.preventDefault(); event.stopPropagation(); run(); }
        else if (event.key === "Tab") {
          event.preventDefault(); event.stopPropagation();
          const next = indentScriptSelection(source, event.currentTarget.selectionStart, event.currentTarget.selectionEnd, event.shiftKey);
          updateSource(next.text); requestAnimationFrame(() => editorRef.current?.setSelectionRange(next.start, next.end));
        }
      }} />
    </div>
    <div className="geometry-script-editor-status"><span>{isLive ? "Drag to sync · Ctrl/Cmd+Enter: run edits" : "Ctrl/Cmd+Enter: run · Tab/Shift+Tab: indent"}</span><span>Ln {cursor.line}, Col {cursor.column}</span></div>
    <details className="geometry-script-tools" open={!inDock}><summary>Tools &amp; history</summary>
    <div className="geometry-script-toolbar">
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
    {!isSnapshot && !isLive && props.draftActions && <div className="geometry-script-toolbar">{props.draftActions}</div>}
    <details>
      <summary>Current scene source (follows scene edits)</summary>
      <textarea aria-label={props.sourceLabel} readOnly value={sceneSource} rows={8} spellCheck={false} />
    </details>
    {props.note && <div className="geometry-script-note">{props.note}</div>}
    </details>
    <div className="geometry-script-messages" aria-label="Script messages">
      <div className="geometry-script-message-tabs" role="tablist" aria-label="Script feedback">
        <button type="button" role="tab" id={`${id}-messages-tab`} aria-controls={`${id}-messages`} aria-selected={messageTab === "messages"} onClick={() => setMessageTab("messages")}>Messages{diagnostics.length ? ` (${diagnostics.length})` : ""}</button>
        {props.checks && <button type="button" role="tab" id={`${id}-checks-tab`} aria-controls={`${id}-checks`} aria-selected={messageTab === "checks"} onClick={() => setMessageTab("checks")}>Checks ({props.checks.results.filter(check => check.status === "ok").length}/{props.checks.results.length})</button>}
      </div>
      <div className="geometry-script-message-body" id={`${id}-messages`} role="tabpanel" aria-labelledby={`${id}-messages-tab`} hidden={messageTab !== "messages"}>
      {notice && <p role="status">{notice}</p>}
      {error ? <p className="geometry-script-failed">Execution stopped. See the error above the editor.</p>
        : message ? <p role="status" data-testid={props.statusTestId}>{message}</p>
        : !notice && <p>{isLive ? "Edit here and Run to update the scene. Dragging merges scene changes into this script while keeping unsaved edits; overlapping changes require your choice." : sceneChanged ? "Scene changed. Open Live scene source to follow geometry edits, or capture a snapshot to edit them." : "Run the active source to update this scene, or capture the scene as a script copy."}</p>}
      {diagnostics.filter(entry => entry.severity === "warning").map((entry, index) => <p className="geometry-script-warning" key={index}>{entry.line && <button type="button" onClick={() => focusLine(entry.line!)}>Line {entry.line}</button>} {entry.message}</p>)}
      </div>
      {props.checks && <div className="geometry-script-message-body" id={`${id}-checks`} role="tabpanel" aria-labelledby={`${id}-checks-tab`} hidden={messageTab !== "checks"}>
        <p className="geometry-script-note">Checks for the displayed scene</p>
        {props.checks.errors.map((error, index) => <p key={index} className="geometry-script-failed">{error}</p>)}
        {props.checks.results.map(check => <div key={check.id} className="geometry-script-check" data-state={check.status}>
          <strong>{check.label}</strong><span>{check.status}</span><small>Residual {check.residual === null ? "unavailable" : check.residual.toExponential(2)} · tolerance {check.tolerance.toExponential(2)}</small>
        </div>)}
        {!props.checks.results.length && <p>No numerical checks in this scene.</p>}
        <p className="geometry-script-note">Numerical checks support exploration; they are not a proof.</p>
      </div>}
    </div>
  </section>;
  if (!inViewport && !inDock) return workspace;
  if (inDock) return createPortal(workspace, placement.dock!);
  return <>
    <div className="geometry-script-sidebar-placeholder">
      <strong>Script editor is in the viewport</strong>
      <button type="button" onClick={() => placement.onChange("sidebar")}>Dock editor in sidebar</button>
    </div>
    {createPortal(<GeometryScriptOverlay onDock={() => placement.onChange("docked")} onSidebar={() => placement.onChange("sidebar")}>{workspace}</GeometryScriptOverlay>, placement.viewport!)}
  </>;
}
