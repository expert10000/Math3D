import { useId, useMemo, useRef } from "react";
import { inspectArchitectureAst } from "./architectureAstExplorerModel";

type Props = {
  label: string;
  value: string;
  onChange: (source: string) => void;
  symbols?: string[];
  polynomial?: boolean;
};

export function MathExpressionEditor({ label, value, onChange, symbols = [], polynomial }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const hint = useId();
  const scope = ["x", ...symbols].join(",");
  const parsed = useMemo(() => inspectArchitectureAst(value, scope), [value, scope]);
  function insert(before: string, after = "", fallback: string | null = "x") {
    const field = input.current!;
    const start = field.selectionStart ?? value.length;
    const end = field.selectionEnd ?? start;
    // Symbols replace the selection. Unary operators wrap it.
    const body = fallback === null ? "" : value.slice(start, end) || fallback;
    const next = value.slice(0, start) + before + body + after + value.slice(end);
    if (next.length > 2048) return;
    onChange(next);
    field.focus();
    requestAnimationFrame(() => field.setSelectionRange(start + before.length, start + before.length + body.length));
  }
  return <div className="math-editor">
    <label>{label}<input ref={input} aria-label={label} spellCheck={false} autoComplete="off"
      value={value} maxLength={2048} aria-invalid={!parsed.ok} aria-describedby={hint}
      onChange={event => onChange(event.target.value)} /></label>
    <div className="architecture-nav-actions" role="group" aria-label={label + " tools"}>
      <button type="button" onClick={() => insert("(", ")^2")}>Square</button>
      <button type="button" onClick={() => insert("(", ")/2")}>Halve</button>
      {!polynomial && ["sin", "cos", "exp", "sqrt"].map(fn =>
        <button type="button" key={fn} onClick={() => insert(fn + "(", ")")}>{fn}</button>)}
      {symbols.map(name => <button type="button" key={name}
        onClick={() => insert(name, "", null)}>{name}</button>)}
    </div>
    <div id={hint}>
      {parsed.ok ? <details><summary><code>{parsed.canonicalText}</code></summary>
        <p>LaTeX <code>{parsed.latex}</code></p>
        <pre className="architecture-json">{parsed.canonicalJson}</pre>
      </details> : <span>{parsed.message} {parsed.span && <button type="button" onClick={() => {
        input.current?.focus();
        input.current?.setSelectionRange(parsed.span!.start, parsed.span!.end);
      }}>Locate error</button>}</span>}
    </div>
  </div>;
}
