import { useMemo } from "react";
import { rhHardy, type RHRegion } from "@math3d/core";
import { ProfilePlot } from "./ProfilePlot";

export function RHCriticalLineProfile({ region, t, budget, pick }: {
  region: RHRegion; t: number; budget: number; pick:(t:number)=>void;
}) {
  const {minIm,maxIm} = region;
  const profile = useMemo(()=>{
    const lower = Math.max(-200,minIm), upper = Math.min(200,maxIm);
    if (lower >= upper) return null;
    const n = 65;
    const x = [...new Set([...Array.from({length:n},(_,i)=>lower+(upper-lower)*i/(n-1)),
      ...(t >= lower && t <= upper ? [t] : [])])].sort((a,b)=>a-b);
    const values=x.map(ordinate=>rhHardy(ordinate,budget).hardy);
    return {x,axis:"t on Re(s) = 1/2",unit:"Hardy Z",series:[
      {label:"Z(t)",color:"#005f73",values:values.map(sample=>sample.status === "ok" ? sample.value.re : null)},
    ]};
  },[minIm,maxIm,budget,t]);
  return profile ? <ProfilePlot label="Critical-line profile linked to strip" profile={profile} index={profile.x.indexOf(t)}
    onPick={i=>pick(profile.x[i])} /> : <p>The field window lies outside the supported Hardy Z interval.</p>;
}
