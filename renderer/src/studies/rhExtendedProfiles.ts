import {
  rhArithmeticTable, rhCatalogueCount, rhDiscrepancy, rhEulerProduct, rhExactReal, rhHardy, rhOrdinaryTail,
  rhPartialSums, rhSymmetry, rhZeroEnclosures, rhZeta, type RHResearchSettings, type RHStudyState, type RHSample,
} from "@math3d/core";
import type { StudyProfile } from "./studyProfile";

type Data = {profile:StudyProfile; residual?: (number|null)[]; caption:string};
const colors = ["#005f73","#9b2226","#745000"];
const values = (series: readonly RHSample[], part: "re" | "modulus") =>
  series.map(sample => sample.status === "ok" ? (part === "re" ? sample.value.re : sample.modulus) : null);
const ticks = (first:number,last:number) => [...new Set(Array.from({length:97},(_,i)=>Math.round(first+(last-first)*i/96)))];

export function rhExtendedProfile(settings: RHResearchSettings, state: RHStudyState): Data | undefined {
  const {kind,last,interval,arithmetic} = settings;
  if (kind === "Arithmetic functions") {
    const table = rhArithmeticTable(last), x = ticks(1,last), rows = x.map(n=>table[n-1]);
    const series = arithmetic === "Chebyshev functions" ? [
      {label:"θ(x)",values:rows.map(r=>r.theta)}, {label:"ψ(x)",values:rows.map(r=>r.psi)},
    ] : arithmetic === "Von Mangoldt" ? [
      {label:"Λ(n)",values:rows.map(r=>r.mangoldt),pointsOnly:true},
    ] : arithmetic === "Möbius and Mertens" ? [
      {label:"μ(n)",values:rows.map(r=>r.mu),pointsOnly:true},{label:"M(x)",values:rows.map(r=>r.mertens)},
    ] : [{label:"π(x)",values:rows.map(r=>r.pi)},{label:"li(x)",values:rows.map(r=>r.li)}];
    return {profile:{x,axis:"Integer station n",unit:"Arithmetic value",series:series.map((item,i)=>({...item,color:colors[i]}))},
      caption:"Discrete sieve samples. Values at unplotted integers are available in the table or CSV. li(x) uses Ei(log x)."};
  }
  if (kind === "Zero catalogue counts") {
    const enclosures = rhZeroEnclosures("0","100");
    const x = [...new Set([...ticks(1,100),...enclosures.flatMap(row=>[Number(row.lower),Number(row.upper)])])].sort((a,b)=>a-b);
    const rows = x.map(t=>rhCatalogueCount(t)!);
    return {profile:{x,axis:"Ordinate T",unit:"Counts",series:[
      {label:"Catalogue intervals strictly below T",color:colors[0],values:rows.map(row=>row.complete),step:true},
      {label:"Catalogue intervals with lower bound below T",color:colors[2],values:rows.map(row=>row.possible),step:true},
      {label:"Smooth Riemann–von Mangoldt term",color:colors[1],values:rows.map(row=>row.smooth)},
    ]},caption:"Only bundled Arb intervals are counted. The smooth term concerns full strip counts and can exceed this catalogue."};
  }
  const sigma = rhExactReal(state.sigma)!.value;
  if (kind === "Dirichlet convergence") {
    const s = {re:sigma,im:rhExactReal(state.t)!.value};
    const partial = rhPartialSums(s,last), prime = rhEulerProduct(s,last), reference = rhZeta(s).sample;
    const x = ticks(1,last);
    let event = 0;
    const series = x.map(n=>{
      while (event < prime.rows.length && prime.rows[event].p <= n) event++;
      const sample = partial.rows[n]?.sum;
      const product = prime.rows[event - 1]?.product;
      return {ordinary:sigma > 1 && sample ? rhDiscrepancy(sample,reference) : null,
        euler:sigma > 1 && product ? rhDiscrepancy(product,reference) : null,
        magnitude:sample?.status === "ok" ? sample.modulus : null};
    });
    const differences = sigma > 1;
    return {profile:{x,axis:"Cutoff N",unit:differences ? "Observed absolute discrepancy" : "Finite modulus",series:differences ? [
      {label:"Dirichlet sum vs ζ",color:colors[0],values:series.map(row=>row.ordinary)},
      {label:"Euler product vs ζ",color:colors[1],values:series.map(row=>row.euler)},
      {label:"Analytic sum-tail majorant (rounded)",color:colors[2],values:x.map(n=>rhOrdinaryTail(sigma,n).bound)},
    ]:[{label:"Finite partial sums",color:colors[0],values:series.map(row=>row.magnitude)}]},
    caption:differences ? "At the selected s, the ordinary series and Euler product converge absolutely. The analytic tail formula is evaluated in binary64." :
      "At the selected s, the ordinary series and Euler identity are outside their absolute-convergence domain. Continuation uses a separate evaluation."};
  }
  if (kind === "Critical strip slices" || kind === "Xi symmetry") {
    const [lo,hi] = interval ?? [10,40];
    const x = Array.from({length:81},(_,i)=>lo+(hi-lo)*i/80);
    if (kind === "Critical strip slices") {
      const selected = x.map(im=>rhZeta({re:sigma,im},{budget:state.end}).sample);
      return {profile:{x,axis:"Ordinate t",unit:"Modulus",series:[
        {label:`|ζ(${state.sigma} + it)|`,color:colors[0],values:values(selected,"modulus")},
        {label:"|ζ(1/2 + it)|",color:colors[1],values:values(x.map(r=>rhHardy(r,state.end).zeta),"modulus")},
      ]},caption:"The adjustable vertical slice shares ordinate stations with the critical line. A small modulus gives a numerical observation."};
    }
    const rows = x.map(im=>rhSymmetry({re:sigma,im},state.end));
    return {profile:{x,axis:"Ordinate t",unit:"Completed ξ modulus",series:[
      {label:"|ξ(s)|",color:colors[0],values:values(rows.map(row=>row.xi.sample),"modulus")},
      {label:"|ξ(1−s)|",color:colors[1],values:values(rows.map(row=>row.reflectedXi.sample),"modulus")},
    ]},residual:rows.map(row=>row.xiResidual),caption:"Independent ξ discrepancies are omitted when one path uses reflection or a factor is unresolved."};
  }
}
