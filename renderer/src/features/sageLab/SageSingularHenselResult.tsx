import { compareSingularHenselRoots, MAX_SAGE_HENSEL_RESIDUES, type SagePadicSingularRoots } from "@math3d/core";

type Run = { roots: SagePadicSingularRoots; requested: number };
type Match = ReturnType<typeof compareSingularHenselRoots>[number];

const matchLabels = {
  certified: "Certified continuation",
  ambiguous: "Ambiguous match",
  none: "No continuation",
};

function checkedLevel({ roots, requested }: Run, prime: number) {
  return <>{roots.rootResidues.length} candidate residues modulo {prime}<sup>{roots.checkedPrecision}</sup>{" "}
    ({roots.checkedPrecision} of {requested} requested powers checked).</>;
}

function unresolvedReason(candidate: Match["unresolved"][number], earlier: number, later: number) {
  switch (candidate.reason) {
    case "zero-derivative":
      return "The derivative at these residues is zero.";
    case "low-precision":
      return `Derivative valuation ${candidate.derivativeOrder} requires checked precision ${candidate.requiredPrecision} or higher. This run checked ${later}.`;
    case "short-agreement":
      return `Guaranteed agreement reaches cutoff ${candidate.agreementPrecision}. Matching the earlier class requires cutoff ${earlier}.`;
  }
}

function HenselMatchEvidence({ match, earlier, later, prime }: {
  match: Match; earlier: SagePadicSingularRoots; later: SagePadicSingularRoots; prime: number;
}) {
  const reasons = new Map<string, string[]>();
  for (const candidate of match.unresolved) {
    const reason = unresolvedReason(candidate, earlier.checkedPrecision, later.checkedPrecision);
    const residues = reasons.get(reason);
    if (residues) residues.push(candidate.residue);
    else reasons.set(reason, [candidate.residue]);
  }
  return <details className="sage-hensel-match-details">
    <summary aria-label={`Why this match? Earlier residue ${match.residue}`}>Why this match?</summary>
    {match.matches.length ? <>
      <h4>{match.groups.length} certified {match.groups.length === 1 ? "branch" : "branches"}</h4>
      {match.groups.length > 0 && <ul>
        {match.groups.map((group) => <li key={`${group.classPrecision}:${group.classResidue}`}>
          <strong>Class {group.classResidue} mod {prime}<sup>{group.classPrecision}</sup></strong>
          <p>Guaranteed root agreement {group.agreementResidue} mod {prime}<sup>{group.agreementPrecision}</sup>.
            Derivative valuation {group.derivativeOrder}.</p>
          <p>{group.residues.length} matching residues · {group.residues.join(", ")}</p>
        </li>)}
      </ul>}
      <h4>{match.unresolved.length} unresolved {match.unresolved.length === 1 ? "candidate" : "candidates"}</h4>
      {reasons.size > 0 && <ul>{[...reasons].map(([reason, residues]) => <li key={reason}>
        <p>{reason}</p>
        <p>Residues · {residues.join(", ")}</p>
      </li>)}</ul>}
    </> : <p>No residue at checked cutoff {later.checkedPrecision} reduces to {match.residue} modulo {earlier.modulus}.</p>}
  </details>;
}

export default function SageSingularHenselResult({ current, earlier, prime }: {
  current: Run; earlier?: Run; prime: number;
}) {
  const bounded = current.roots.checkedPrecision < current.requested ||
    !!earlier && earlier.roots.checkedPrecision < earlier.requested;
  const matches = earlier && !bounded ? compareSingularHenselRoots(earlier.roots, current.roots, prime) : null;
  return <section className="sage-study sage-padic-digits" aria-label="Singular Hensel candidates">
    <h3>{earlier ? "Singular Hensel refinement" : "Singular Hensel candidates"}</h3>
    {earlier && <p>Earlier run. {checkedLevel(earlier, prime)}</p>}
    <p>{earlier && "Current run. "}{checkedLevel(current, prime)}</p>
    {bounded && <p>Search stopped at the last complete level because the next level exceeded {MAX_SAGE_HENSEL_RESIDUES} residues.
      {earlier && " Root matching is unresolved at the requested precision."}</p>}
    {matches && earlier && (matches.length ? <div className="sage-study-table">
      <table aria-label="Singular Hensel root matching" className="sage-hensel-match-table">
        <thead><tr><th scope="col">Earlier residue</th><th scope="col">Matching residue count</th>
          <th scope="col">Root match</th></tr></thead>
        <tbody>{matches.map((match) => <tr key={match.residue}>
          <th scope="row">{match.residue}</th><td>{match.matches.length}</td>
          <td><span>{matchLabels[match.status]}</span>
            <HenselMatchEvidence key={`${earlier.requested}:${current.requested}:${match.residue}`}
              match={match} earlier={earlier.roots} later={current.roots} prime={prime} />
          </td>
        </tr>)}</tbody>
      </table>
    </div> : <p>The earlier run has no candidate residues to continue.</p>)}
    <p className="sage-study-note">Candidate residues solve the polynomial modulo the checked power.
      A certified continuation identifies one p-adic root in the earlier class.</p>
    <details>
      <summary>Candidate residues</summary>
      {earlier && <p>Earlier residues · {earlier.roots.rootResidues.join(", ") || "None"}</p>}
      <p>{earlier && "Current residues · "}{current.roots.rootResidues.join(", ") || "None"}</p>
    </details>
  </section>;
}
