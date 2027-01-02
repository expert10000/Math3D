import { useEffect, useRef, useState } from "react";
import { validRHPrecisionGrid, validRHPrecisionProbe, type RHStudyState } from "@math3d/core";
import type { RHPrecisionDigits, RHProviderBridge, RHProviderRequest, RHRectangleBounds } from "../../../src/shared/rhProviderContract";
import { planeDownload } from "../graph2d/PlaneActions";

type Props = {
  state: RHStudyState;
  change: <K extends keyof RHStudyState>(key: K, value: RHStudyState[K]) => void;
};

const initialBounds: RHRectangleBounds = [".499", ".501", "14.133", "14.136"];

function describeArb(value: unknown): string {
  if (!value || typeof value !== "object") return "Invalid provider response.";
  const receipt = value as { status?: unknown; reason?: unknown; zerosWithMultiplicity?: unknown };
  if (receipt.status === "success" && Number.isSafeInteger(receipt.zerosWithMultiplicity))
    return `Fresh Arb result · ${receipt.zerosWithMultiplicity} zeros with multiplicity within the verified rectangle.`;
  if ((receipt.status === "inconclusive" || receipt.status === "failure") && typeof receipt.reason === "string")
    return receipt.status + " · " + receipt.reason;
  return "Invalid provider response.";
}

export function RHLiveProviders({ state, change }: Props) {
  const provider = (window as Window & { rhProvider?: RHProviderBridge }).rhProvider;
  const active = useRef(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [arb, setArb] = useState<unknown>(null);
  const [inputs, setInputs] = useState<RHRectangleBounds>(initialBounds);
  const [size, setSize] = useState(9);
  const [bits, setBits] = useState(128);
  const [refinements, setRefinements] = useState(0);
  const digits = state.precisionDigits ?? 50;
  useEffect(() => () => { if (active.current) { active.current = false; void provider?.cancel(); } }, [provider]);

  async function run(request: RHProviderRequest, comparison = false) {
    if (!provider || active.current) return;
    active.current = true;
    setPending(true);
    setNotice("");
    if (request.kind === "rectangle") setArb(null);
    try {
      const reply = await provider.run(request);
      if (!active.current) return;
      if (reply.status !== "returned") setNotice(reply.reason);
      else if (request.kind === "point" && validRHPrecisionProbe(reply.receipt)) {
        change("precisionProbe", reply.receipt);
        setNotice("Computed an approximate decimal ζ point.");
      } else if (request.kind === "grid" && validRHPrecisionGrid(reply.receipt)) {
        change(comparison ? "comparisonPrecisionGrid" : "precisionGrid", reply.receipt);
        setNotice(comparison ? "Computed comparison decimal grid B." : "Computed an approximate decimal ζ grid.");
      } else if (request.kind === "rectangle") {
        setArb(reply.receipt);
        setNotice(describeArb(reply.receipt));
      } else setNotice("The response did not match the requested numerical experiment.");
    } catch { if (active.current) setNotice("Could not communicate with the desktop provider."); }
    finally {
      if (active.current) { active.current = false; setPending(false); }
    }
  }
  return <section aria-label="Local numerical providers" className="rh-report">
    <h3>Local numerical providers</h3>
    {!provider && <p>Run Python computations in desktop Math3D. In the browser, open a saved decimal receipt from Parameters.</p>}
    <label>Decimal digits <select value={digits} onChange={event => change("precisionDigits", Number(event.target.value) as RHPrecisionDigits)}>
      {[24,50,80,120].map(value => <option key={value}>{value}</option>)}
    </select></label>
    <button disabled={!provider || pending} onClick={() => void run({ kind: "point", sigma: state.sigma, t: state.t, digits })}>Evaluate selected ζ probe</button>
    {state.id === "RH-S09" && <fieldset><legend>Rectangular experiments</legend>
      {["Minimum σ", "Maximum σ", "Minimum t", "Maximum t"].map((label, index) => <label key={label}>{label}
        <input value={inputs[index]} maxLength={96} onChange={event => {
          const next: [string, string, string, string] = [...inputs];
          next[index] = event.target.value;
          setInputs(next);
        }} />
      </label>)}
      <label>Samples per axis <select value={size} onChange={e => setSize(Number(e.target.value))}>
        {[3,5,9,13,17].map(value => <option key={value}>{value}</option>)}</select></label>
      <button disabled={!provider || pending} onClick={() => void run({ kind: "grid", bounds: inputs, size, digits })}>Evaluate decimal grid</button>
      <button disabled={!provider || pending || !state.precisionGrid}
        onClick={() => void run({ kind: "grid", bounds: inputs, size, digits }, true)}>Evaluate comparison grid B</button>
      <label>Arb precision (bits) <select value={bits} onChange={e => setBits(Number(e.target.value))}>
        {[96,128,192,256].map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Maximum isolation steps <select value={refinements} onChange={e => setRefinements(Number(e.target.value))}>
        {[0,1,2,3,4,5,6].map(value => <option key={value}>{value}</option>)}</select></label>
      <button disabled={!provider || pending} onClick={() => void run({ kind: "rectangle", bounds: inputs, bits, refinements })}>Verify ζ rectangle</button>
    </fieldset>}
    {pending && <button onClick={() => void provider?.cancel()}>Cancel local computation</button>}
    {(pending || notice) && <p role="status">{pending ? "Computing locally…" : notice}</p>}
    {arb !== null && <details><summary>Arb receipt</summary>
      <pre>{JSON.stringify(arb, null, 2)}</pre>
      <button onClick={() => planeDownload("rh-arb-rectangle.json", JSON.stringify(arb, null, 2))}>Export Arb receipt</button>
    </details>}
  </section>;
}
