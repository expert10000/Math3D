import React, { useId, useState } from "react";
import { type MathematicalSymbol } from "@math3d/core";
import {
  architectureAstNodeLabel, findArchitectureAstNode, inspectArchitectureAst,
  type ArchitectureAstInspection, type ArchitectureAstNode,
} from "./architectureAstExplorerModel";

const SAMPLE = "x^2 + sin(x)";
const SAMPLE_SCOPE = "s_x:x";

function AstBranch({ item, selected, expanded, symbols, onSelect, onToggle }: {
  item: ArchitectureAstNode; selected: string; expanded: ReadonlySet<string>;
  symbols: readonly MathematicalSymbol[]; onSelect: (path: string) => void; onToggle: (path: string) => void;
}) {
  const hasChildren = item.children.length > 0;
  const open = expanded.has(item.path);
  return <li className="architecture-ast-branch">
    <div className="architecture-ast-row">
      {hasChildren ? <button type="button" className="architecture-ast-disclosure"
        aria-label={(open ? "Collapse " : "Expand ") + item.path} aria-expanded={open}
        onClick={() => onToggle(item.path)}>{open ? "−" : "+"}</button> :
        <span className="architecture-ast-leaf" aria-hidden="true" />}
      <button type="button" className="architecture-ast-node" data-testid={"architecture-ast-node-" + item.path}
        aria-pressed={selected === item.path} onClick={() => onSelect(item.path)}>
        <small>{item.role}</small> {architectureAstNodeLabel(item.node, symbols)}
      </button>
    </div>
    {hasChildren && open && <ul>
      {item.children.map(child => <AstBranch key={child.path} item={child} selected={selected}
        expanded={expanded} symbols={symbols} onSelect={onSelect} onToggle={onToggle} />)}
    </ul>}
  </li>;
}

/** An independent transient lens over the portable mathematical parser. */
export function ArchitectureAstExplorer() {
  const formId = useId();
  const expressionId = formId + "-expression";
  const symbolsId = formId + "-symbols";
  const [source, setSource] = useState(SAMPLE);
  const [declarations, setDeclarations] = useState(SAMPLE_SCOPE);
  const [inspection, setInspection] = useState<ArchitectureAstInspection | null>(null);
  const [selected, setSelected] = useState("root");
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(["root"]));
  const invalidate = () => {
    setInspection(null);
    setSelected("root");
    setExpanded(new Set(["root"]));
  };
  const parse = () => {
    setInspection(inspectArchitectureAst(source, declarations));
    setSelected("root");
    setExpanded(new Set(["root"]));
  };
  const toggle = (path: string) => {
    const next = new Set(expanded);
    if (next.has(path)) {
      next.delete(path);
      // A collapsed ancestor cannot leave an invisible selected descendant.
      setSelected(value => value.startsWith(path + "/") ? path : value);
    } else next.add(path);
    setExpanded(next);
  };
  const result = inspection?.ok ? inspection : null;
  const active = result ? findArchitectureAstNode(result.root, selected) : undefined;
  const diagnostic = inspection && !inspection.ok ? inspection : null;
  return <section className="architecture-ast-explorer" aria-label="Portable mathematical AST explorer"
    data-testid="architecture-ast-explorer">
    <h3>Portable mathematical AST</h3>
    <p>Inspect the expression structure, exact literals and source spans. Parsing does not establish mathematical validity or execute a calculation.</p>
    <form className="architecture-ast-form" onSubmit={event => { event.preventDefault(); parse(); }}>
      <div className="architecture-ast-field">
        <label htmlFor={expressionId}>Expression</label>
        <textarea id={expressionId} value={source} rows={3} spellCheck={false} aria-invalid={diagnostic?.field === "expression"}
          onChange={event => { setSource(event.target.value); invalidate(); }} />
      </div>
      <div className="architecture-ast-field">
        <label htmlFor={symbolsId}>Declared symbols (id:name or name, comma-separated)</label>
        <input id={symbolsId} value={declarations} spellCheck={false} aria-invalid={diagnostic?.field === "symbols"}
          onChange={event => { setDeclarations(event.target.value); invalidate(); }} />
      </div>
      <div className="architecture-nav-actions">
        <button type="submit">Parse expression</button>
        <button type="button" onClick={() => { setSource(SAMPLE); setDeclarations(SAMPLE_SCOPE); invalidate(); }}>Load example</button>
      </div>
    </form>
    {diagnostic && <div role="alert" data-testid="architecture-ast-diagnostic">
      <strong>{diagnostic.field === "symbols" ? "Symbol declarations" : "Expression"} · {diagnostic.code}</strong>
      <p>{diagnostic.message}</p>
      {diagnostic.span && <p>Source offsets [{diagnostic.span.start}, {diagnostic.span.end})</p>}
    </div>}
    {!inspection && <p role="status">Parse the current expression to inspect its tree.</p>}
    {result && active && <>
      <p role="status">AST v{result.ast.schemaVersion} · {result.nodeCount} node occurrences</p>
      <dl className="architecture-ast-identity">
        <dt>Structural SHA-256 (not mathematical equivalence)</dt>
        <dd><code data-testid="architecture-ast-hash">{result.hash}</code></dd>
        <dt>Declared symbols</dt>
        <dd>{result.ast.symbols.length === 0 ? "None" : <ul>{result.ast.symbols.map(symbol =>
          <li key={symbol.id}><code>{symbol.id}</code> : {symbol.name}</li>)}</ul>}</dd>
      </dl>
      <div className="architecture-ast-columns">
        <section className="architecture-ast-box" aria-label="AST nodes">
          <h4>Expression tree</h4>
          <ul className="architecture-ast-tree">
            <AstBranch item={result.root} selected={active.path} expanded={expanded} symbols={result.ast.symbols}
              onSelect={setSelected} onToggle={toggle} />
          </ul>
        </section>
        <section className="architecture-ast-box" aria-label="Selected AST node" data-testid="architecture-ast-selected">
          <h4>Selected node</h4>
          <dl className="architecture-ast-identity">
            <dt>Path / child role</dt><dd><code>{active.path}</code> · {active.role}</dd>
            <dt>Node kind</dt><dd>{active.node.kind}</dd>
            <dt>Source offsets (UTF-16)</dt><dd>[{active.span.start}, {active.span.end})</dd>
          </dl>
          <pre className="architecture-ast-source" data-testid="architecture-ast-source">
            {result.source.slice(0, active.span.start)}
            <mark data-testid="architecture-ast-highlight">{result.source.slice(active.span.start, active.span.end)}</mark>
            {result.source.slice(active.span.end)}
          </pre>
          <pre className="architecture-json" data-testid="architecture-ast-node-json">{JSON.stringify(active.node, null, 2)}</pre>
        </section>
      </div>
      <section className="architecture-ast-box" aria-label="Portable representation">
        <h4>Portable representation</h4>
        <dl className="architecture-ast-identity">
          <dt>Canonical expression</dt><dd><code data-testid="architecture-ast-canonical-text">{result.canonicalText}</code></dd>
          <dt>LaTeX source</dt><dd><code>{result.latex}</code></dd>
        </dl>
        <details><summary>Canonical AST JSON</summary>
          <pre className="architecture-json" data-testid="architecture-ast-json">{result.canonicalJson}</pre>
        </details>
      </section>
    </>}
  </section>;
}
