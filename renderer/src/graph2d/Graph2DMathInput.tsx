import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  GRAPH2D_FUNCTIONS, GRAPH2D_MATH_INPUT_COMMANDS, GRAPH2D_MATH_INPUT_LIMIT,
  graph2DMathInputReference, parseGraph2DMathInput, type Graph2DDocument, type Graph2DMathInputDiagnostic,
} from "@math3d/core";
import { renderNotebookMath } from "../workbook/notebookContent";
import "katex/dist/katex.min.css";

type Suggestion = Readonly<{ name: string; insert: string; detail: string }>;

function completions(document: Graph2DDocument, before: string, prefix: string): Suggestion[] {
  const expression = before.slice(before.lastIndexOf("=") + 1).trimStart();
  const call = /^([A-Za-z][A-Za-z0-9_]*)\s*\((.*)$/.exec(expression);
  const command = call && GRAPH2D_MATH_INPUT_COMMANDS.find(item => item.name.toLowerCase() === call[1]!.toLowerCase());
  let depth = 1, argumentIndex = 0;
  for (const char of call?.[2] ?? "") {
    if (char === "(") depth++;
    else if (char === ")") depth--;
    else if (char === "," && depth === 1) argumentIndex++;
    if (depth === 0) break;
  }
  const argument = depth > 0 ? command?.args[argumentIndex] : undefined;
  const reference = (item: Readonly<{ id: string; label: string }>, detail: string) => {
    const name = graph2DMathInputReference(item);
    return { name, insert: name, detail: name === item.label ? detail : item.label };
  };
  let candidates: readonly Suggestion[];
  if (argument === "function") {
    candidates = document.source.objects.filter(item => item.kind === "explicit-cartesian")
      .map(item => reference(item, "Function"));
  } else if (argument === "point") {
    candidates = (document.source.constructions?.objects ?? []).filter(item => item.kind === "point-on-curve")
      .map(item => reference(item, "Saved point"));
  } else if (!prefix) {
    return [];
  } else {
    candidates = [
      ...(expression === prefix ? GRAPH2D_MATH_INPUT_COMMANDS.map(item =>
        ({ name: item.name, insert: item.name + "(", detail: item.args.join(", ") })) : []),
      ...document.source.variables.map(item => ({ name: item.name, insert: item.name, detail: "Parameter" })),
      ...GRAPH2D_FUNCTIONS.map(name => ({ name, insert: name + "(", detail: "Math function" })),
      ...["pi", "tau", "e"].map(name => ({ name, insert: name, detail: "Constant" })),
    ];
  }
  const search = prefix.toLowerCase();
  return candidates.filter(item => item.name.toLowerCase().startsWith(search)).slice(0, 8);
}

export function Graph2DMathInput({ document, onCommit }: {
  document: Graph2DDocument; onCommit: (input: string) => void;
}) {
  const [value, setValue] = useState("");
  const [caret, setCaret] = useState(0);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(-1);
  const [attempted, setAttempted] = useState(false);
  const [commitError, setCommitError] = useState<Graph2DMathInputDiagnostic | null>(null);
  const [saved, setSaved] = useState("");
  const [history, setHistory] = useState<readonly string[]>([]);
  const field = useRef<HTMLInputElement>(null);
  const commands = useRef<HTMLDetailsElement>(null);
  const recent = useRef<HTMLDetailsElement>(null);
  const id = useId();
  const parsed = useMemo(() => value.trim() ? parseGraph2DMathInput(document, value) : null, [document, value]);
  const preview = useMemo(() => parsed?.ok ? renderNotebookMath(parsed.latex) : "", [parsed]);
  const diagnostic = commitError ?? (attempted && parsed && !parsed.ok ? parsed.diagnostic : null);
  const before = value.slice(0, caret);
  const prefix = /[A-Za-z][A-Za-z0-9_]*$/.exec(before)?.[0] ?? "";
  const options = focused && !dismissed ? completions(document, before, prefix) : [];
  const activeOption = options[active];

  const change = (next: string, position: number) => {
    setValue(next);
    setCaret(position);
    setActive(-1);
    setDismissed(false);
    setCommitError(null);
    setSaved("");
  };
  const insert = (next: string, position = next.length) => {
    change(next, position);
    if (commands.current) commands.current.open = false;
    if (recent.current) recent.current.open = false;
    requestAnimationFrame(() => {
      if (field.current?.value !== next) return;
      field.current.focus();
      field.current.setSelectionRange(position, position);
    });
  };
  const pick = (option: Suggestion) => {
    const start = caret - prefix.length;
    const rest = /^[A-Za-z0-9_]*/.exec(value.slice(caret))?.[0].length ?? 0;
    const tail = value.slice(caret + rest);
    const insertion = option.insert.endsWith("(") && tail.startsWith("(") ? option.name : option.insert;
    insert(value.slice(0, start) + insertion + tail, start + insertion.length);
    setDismissed(true);
  };
  const keyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape" && options.length) {
      event.preventDefault();
      event.stopPropagation();
      setDismissed(true);
    } else if (options.length && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      setActive(index => event.key === "ArrowDown" ? (index + 1) % options.length :
        index <= 0 ? options.length - 1 : index - 1);
    } else if (event.key === "Enter" && activeOption) {
      event.preventDefault();
      pick(activeOption);
    }
  };
  return <form className="graph2d-math-input" aria-label="Graph mathematical input" onSubmit={event => {
    event.preventDefault();
    if (!parsed) return;
    setAttempted(true);
    setDismissed(true);
    if (!parsed.ok) {
      field.current?.focus();
      field.current?.setSelectionRange(parsed.diagnostic.span.start, parsed.diagnostic.span.end);
      return;
    }
    try {
      onCommit(value);
      const entry = value.trim();
      setHistory(items => [entry, ...items.filter(item => item !== entry)].slice(0, 30));
      change("", 0);
      setAttempted(false);
      setSaved(`Saved ${parsed.label}.`);
      field.current?.focus();
    } catch (error) {
      setCommitError({ message: (error as Error).message, span: { start: 0, end: value.length } });
    }
  }}>
    <div className="graph2d-math-input-row">
      <label htmlFor={id}>Input</label>
      <div className="graph2d-math-input-field">
        <input ref={field} id={id} role="combobox" aria-autocomplete="list" aria-expanded={options.length > 0}
          aria-controls={options.length ? `${id}-options` : undefined}
          aria-activedescendant={activeOption ? `${id}-option-${active}` : undefined}
          aria-invalid={!!diagnostic} aria-describedby={diagnostic ? `${id}-error` : undefined}
          data-testid="graph2d-math-input" autoComplete="off" autoCapitalize="off" spellCheck={false}
          placeholder="f(x) = x³ − 2x" value={value} maxLength={GRAPH2D_MATH_INPUT_LIMIT}
          onFocus={() => setFocused(true)} onBlur={() => { setFocused(false); setActive(-1); }}
          onSelect={event => {
            const position = event.currentTarget.selectionStart ?? 0;
            if (caret !== position) { setCaret(position); setActive(-1); setDismissed(false); }
          }} onChange={event => change(event.currentTarget.value, event.currentTarget.selectionStart ?? 0)}
          onKeyDown={keyDown} />
        {options.length > 0 && <ul id={`${id}-options`} role="listbox" aria-label="Graph input completions" className="graph2d-input-popup">
          {options.map((option, index) => <li key={option.name} id={`${id}-option-${index}`} role="option"
            aria-selected={index === active} onPointerDown={event => event.preventDefault()} onClick={() => pick(option)}>
            <code>{option.name}</code><small>{option.detail}</small>
          </li>)}
        </ul>}
      </div>
      <button type="submit" disabled={!value.trim()}>Apply</button>
      <details ref={commands} className="graph2d-input-menu" onToggle={event => {
        if (event.currentTarget.open && recent.current) recent.current.open = false;
      }}>
        <summary>Commands</summary>
        <div className="graph2d-input-popup">
          <p>Define a slider with <code>a = 2</code>, then use it in <code>f(x) = x³ − a*x</code>.</p>
          <p>Use <code>^</code> or superscripts for powers, <code>2x</code> for multiplication, and <code>π</code> or <code>pi</code> for pi.</p>
          <ul>{GRAPH2D_MATH_INPUT_COMMANDS.map(command => <li key={command.name}>
            <button type="button" onClick={() => insert(command.example)}><code>{command.example}</code></button>
            <small>{command.description}</small>
          </li>)}</ul>
        </div>
      </details>
      <details ref={recent} className="graph2d-input-menu" onToggle={event => {
        if (event.currentTarget.open && commands.current) commands.current.open = false;
      }}>
        <summary>History</summary>
        <div className="graph2d-input-popup">
          {history.length ? <ul aria-label="Recent Graph inputs">{history.map(entry => <li key={entry}>
            <button type="button" onClick={() => insert(entry)}><code>{entry}</code></button>
          </li>)}</ul> : <p>No inputs applied in this session.</p>}
        </div>
      </details>
    </div>
    {diagnostic ? <div id={`${id}-error`} role="alert" className="graph2d-input-feedback graph2d-input-error">
      <span>{diagnostic.message}</span>
      <code>{value.slice(0, diagnostic.span.start)}<mark>{value.slice(diagnostic.span.start, diagnostic.span.end) || "▏"}</mark>
        {value.slice(diagnostic.span.end)}</code>
    </div> : parsed?.ok ? <div className="graph2d-input-feedback" aria-label="LaTeX preview">
      {preview && <span dangerouslySetInnerHTML={{ __html: preview }} />}
      {parsed.dependencies.length > 0 && <small>Depends on {parsed.dependencies.join(", ")}</small>}
    </div> : saved && <div className="graph2d-input-feedback" role="status">{saved}</div>}
  </form>;
}
