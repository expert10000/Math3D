import React, { useId, useMemo, useRef, useState } from "react";
import {
  MATHEMATICAL_AST_LIMITS, MATHEMATICAL_DOMAINS,
  type MathematicalBranchPolicy, type MathematicalDomain, type MathematicalRelation, type MathematicalSymbol,
} from "@math3d/core";
import { parseArchitectureSymbolScope } from "./architectureAstExplorerModel";
import {
  architectureAssumptionPredicateText, inspectArchitectureAssumptions,
  type AssumptionDraft, type AssumptionInspection,
} from "./architectureAssumptionsInspectorModel";

const SAMPLE = "sqrt(x^2)";
const SCOPE = "s_x:x";
const domainDraft = (symbolId = "s_x"): AssumptionDraft => ({ kind: "domain", symbolId, domain: "real" });
const comparisonDraft = (symbolId: string): AssumptionDraft => ({ kind: "comparison", symbolId, relation: "ge", exact: "0" });
const RELATIONS: ReadonlyArray<readonly [MathematicalRelation, string]> = [
  ["eq", "="], ["neq", "≠"], ["lt", "<"], ["le", "≤"], ["gt", ">"], ["ge", "≥"],
];
const STATUS_LABELS = {
  value: "Value in stated context",
  conditional: "Conditional candidate",
  unchanged: "Unchanged",
  undefined: "Undefined in stated context",
} as const;

function PredicateFields({ prefix, draft, symbols, change, remove }: {
  prefix: string; draft: AssumptionDraft; symbols: readonly MathematicalSymbol[];
  change: (draft: AssumptionDraft) => void; remove?: () => void;
}) {
  const id = useId();
  return <div className="architecture-assumptions-predicate">
    <div className="architecture-ast-field">
      <label htmlFor={id + "-symbol"}>{prefix} symbol</label>
      <select id={id + "-symbol"} value={draft.symbolId}
        onChange={event => change({ ...draft, symbolId: event.target.value })}>
        {!symbols.some(s => s.id === draft.symbolId) &&
          <option value={draft.symbolId}>{draft.symbolId || "No symbol selected"} (not declared)</option>}
        {symbols.map(s => <option value={s.id} key={s.id}>{s.name} ({s.id})</option>)}
      </select>
    </div>
    <div className="architecture-ast-field">
      <label htmlFor={id + "-kind"}>{prefix} kind</label>
      <select id={id + "-kind"} value={draft.kind}
        onChange={event => change(event.target.value === "domain" ? domainDraft(draft.symbolId) : comparisonDraft(draft.symbolId))}>
        <option value="domain">Domain membership</option>
        <option value="comparison">Exact comparison</option>
      </select>
    </div>
    {draft.kind === "domain" ? <div className="architecture-ast-field">
      <label htmlFor={id + "-domain"}>{prefix} domain</label>
      <select id={id + "-domain"} value={draft.domain}
        onChange={event => change({ ...draft, domain: event.target.value as MathematicalDomain })}>
        {MATHEMATICAL_DOMAINS.map(domain => <option key={domain} value={domain}>{domain}</option>)}
      </select>
    </div> : <>
      <div className="architecture-ast-field">
        <label htmlFor={id + "-relation"}>{prefix} relation</label>
        <select id={id + "-relation"} value={draft.relation}
          onChange={event => change({ ...draft, relation: event.target.value as MathematicalRelation })}>
          {RELATIONS.map(([relation, label]) => <option key={relation} value={relation}>{label}</option>)}
        </select>
      </div>
      <div className="architecture-ast-field">
        <label htmlFor={id + "-exact"}>{prefix} exact bound</label>
        <input id={id + "-exact"} value={draft.exact} spellCheck={false}
          placeholder="e.g. -2 or 3/7" onChange={event => change({ ...draft, exact: event.target.value })}/>
      </div>
    </>}
    {remove && <button type="button" onClick={remove}>Remove {prefix.toLowerCase()}</button>}
  </div>;
}

type FactRow = Readonly<{ key: number; draft: AssumptionDraft }>;
const startFacts = (): readonly FactRow[] => [{ key: 0, draft: domainDraft() }];

/** The model and the real bounded MK-A05 API own all mathematical decisions.
 * This panel only collects local draft input and renders the returned context.
 */
export function ArchitectureAssumptionsInspector() {
  const id = useId();
  const nextRow = useRef(1);
  const [source, setSource] = useState(SAMPLE);
  const [declarations, setDeclarations] = useState(SCOPE);
  const [facts, setFacts] = useState<readonly FactRow[]>(startFacts);
  const [branchPolicy, setBranchPolicy] = useState<MathematicalBranchPolicy>("unspecified");
  const [query, setQuery] = useState<AssumptionDraft>(domainDraft());
  const [queryEnabled, setQueryEnabled] = useState(false);
  const [inspection, setInspection] = useState<AssumptionInspection | null>(null);
  const symbols = useMemo(() => {
    try { return parseArchitectureSymbolScope(declarations); }
    catch { return []; }
  }, [declarations]);
  const invalidate = () => setInspection(null);
  const addFact = () => {
    if (facts.length >= MATHEMATICAL_AST_LIMITS.maxItems || !symbols.length) return;
    const row = { key: nextRow.current++, draft: domainDraft(symbols[0].id) };
    setFacts(previous => [...previous, row]);
    invalidate();
  };
  const loadExample = () => {
    setSource(SAMPLE); setDeclarations(SCOPE); setFacts(startFacts());
    nextRow.current = 1; setBranchPolicy("unspecified"); setQuery(domainDraft()); setQueryEnabled(false);
    invalidate();
  };
  const result = inspection?.ok ? inspection : null;
  const diagnostic = inspection && !inspection.ok ? inspection : null;
  return <section className="architecture-assumptions-inspector" aria-label="Mathematical assumptions and domain inspector"
    data-testid="architecture-assumptions-inspector">
    <div>
      <h3>Assumptions &amp; domain</h3>
      <p>Inspect scoped facts, three-valued predicates and bounded MK-A05 rewrite obligations. Unknown is not false; a conditional candidate is not an unconditional identity.</p>
    </div>
    <form className="architecture-assumptions-form architecture-ast-form"
      onSubmit={event => {
        event.preventDefault();
        setInspection(inspectArchitectureAssumptions(source, declarations, facts.map(row => row.draft), branchPolicy, queryEnabled ? query : null));
      }}>
      <div className="architecture-ast-field">
        <label htmlFor={id + "-expression"}>Expression</label>
        <textarea id={id + "-expression"} value={source} rows={3} spellCheck={false}
          aria-invalid={diagnostic?.stage === "expression"} onChange={event => { setSource(event.target.value); invalidate(); }}/>
      </div>
      <div className="architecture-ast-field">
        <label htmlFor={id + "-scope"}>Declared symbols (id:name or name, comma-separated)</label>
        <input id={id + "-scope"} value={declarations} spellCheck={false}
          aria-invalid={diagnostic?.stage === "symbols"} onChange={event => { setDeclarations(event.target.value); invalidate(); }}/>
      </div>
      <div className="architecture-ast-field">
        <label htmlFor={id + "-policy"}>Branch policy</label>
        <select id={id + "-policy"} value={branchPolicy}
          onChange={event => { setBranchPolicy(event.target.value as MathematicalBranchPolicy); invalidate(); }}>
          <option value="unspecified">Unspecified</option>
          <option value="principal">Principal</option>
        </select>
      </div>
      <fieldset>
        <legend>Assumptions (facts)</legend>
        {facts.length === 0 && <p>No assumptions. Membership and sign are not inferred by default.</p>}
        {facts.map((row, i) => <PredicateFields key={row.key} prefix={"Assumption " + (i + 1)}
          draft={row.draft} symbols={symbols}
          change={draft => { setFacts(previous => previous.map(item => item.key === row.key ? { ...item, draft } : item)); invalidate(); }}
          remove={() => { setFacts(previous => previous.filter(item => item.key !== row.key)); invalidate(); }}/>)}
        <button type="button" onClick={addFact} disabled={!symbols.length || facts.length >= MATHEMATICAL_AST_LIMITS.maxItems}>Add assumption</button>
      </fieldset>
      <fieldset>
        <legend>Independent predicate query</legend>
        <div className="architecture-assumptions-check">
          <input id={id + "-query"} type="checkbox" checked={queryEnabled}
            onChange={event => { setQueryEnabled(event.target.checked); invalidate(); }}/>
          <label htmlFor={id + "-query"}>Check a predicate (not added to facts)</label>
        </div>
        {queryEnabled && <PredicateFields prefix="Query" draft={query} symbols={symbols}
          change={draft => { setQuery(draft); invalidate(); }}/>}
      </fieldset>
      <div className="architecture-nav-actions">
        <button type="submit">Inspect assumptions</button>
        <button type="button" onClick={loadExample}>Load example</button>
      </div>
    </form>
    {diagnostic && <div role="alert" data-testid="architecture-assumptions-diagnostic">
      <strong>Invalid {diagnostic.stage}</strong><p>{diagnostic.message}</p>
    </div>}
    {!inspection && <p role="status">Inspect the current expression and facts to show the domain and obligations.</p>}
    {result && <div data-testid="architecture-assumptions-result" className="architecture-assumptions-inspector">
      <section className="architecture-ast-box" aria-label="Bounded rewrite result">
        <h4>Bounded rewrite</h4>
        <p role="status" data-testid="architecture-assumptions-status">{STATUS_LABELS[result.rewrite.status]}</p>
        <dl className="architecture-ast-identity">
          <dt>Canonical source</dt><dd><code data-testid="architecture-assumptions-source">{result.sourceText}</code></dd>
          {result.rewrite.status === "undefined" ? <><dt>Candidate</dt><dd>No defined value under these facts.</dd></> :
            result.rewrite.status === "unchanged" ? <><dt>Candidate</dt><dd>No applicable proved rewrite.</dd></> : <>
              <dt>{result.rewrite.status === "conditional" ? "Conditional candidate" : "Value in context"}</dt>
              <dd><code data-testid="architecture-assumptions-candidate">{result.candidateText}</code></dd>
            </>}
          <dt>Rule</dt><dd>{result.rewrite.rule ?? "None applied"}</dd>
          <dt>Branch policy</dt><dd>{result.context.branchPolicy}</dd>
        </dl>
        <h4>Retained conditions</h4>
        {result.rewrite.conditions.length ? <ul className="architecture-assumptions-conditions" data-testid="architecture-assumptions-conditions">
          {result.rewrite.conditions.map((condition, i) => <li key={i}>
            <strong>{condition.role === "source-domain" ? "Source-domain" : "Required assumption"}</strong>
            {" · "}<code>{architectureAssumptionPredicateText(condition.predicate)}</code>{" · "}
            <span data-truth={condition.truth}>{condition.truth}</span>
          </li>)}
        </ul> : <p>No rule conditions returned; this is not a general domain certificate.</p>}
      </section>
      <section className="architecture-ast-box" aria-label="Validated assumptions and domain membership">
        <h4>Validated context · {result.context.assumptions.length} {result.context.assumptions.length === 1 ? "fact" : "facts"}</h4>
        {result.context.assumptions.length ? <ul>{result.context.assumptions.map((predicate, i) =>
          <li key={i}><code>{architectureAssumptionPredicateText(predicate)}</code></li>)}</ul> : <p>No facts asserted.</p>}
        <h4>Domain membership</h4>
        {result.domains.length ? <div className="architecture-assumptions-table-scroll">
          <table className="architecture-assumptions-table" data-testid="architecture-assumptions-domains">
            <thead><tr><th scope="col">Symbol ID</th>{MATHEMATICAL_DOMAINS.map(domain => <th scope="col" key={domain}>{domain}</th>)}</tr></thead>
            <tbody>{result.domains.map(row => <tr key={row.symbolId}>
              <th scope="row"><code>{row.symbolId}</code></th>
              {MATHEMATICAL_DOMAINS.map(domain => <td key={domain} data-domain={domain} data-truth={row.membership[domain]}>{row.membership[domain]}</td>)}
            </tr>)}</tbody>
          </table>
        </div> : <p>No declared symbols.</p>}
        {result.query && <div data-testid="architecture-assumptions-query-result">
          <h4>Independent query</h4>
          <p><code>{architectureAssumptionPredicateText(result.query.predicate)}</code>{" · "}<strong data-truth={result.query.truth}>{result.query.truth}</strong></p>
        </div>}
      </section>
    </div>}
  </section>;
}
