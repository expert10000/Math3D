import {pauliXStudy} from "../../packages/core/src/twoStateQuantum";
import path from "node:path";
import {randomUUID} from "node:crypto";
import {admitWolfram} from "../../src/main/wolfram/dispatch";
import {runLocalWolfram} from "../../src/main/wolfram/localProcess";

const filenames={
  graphidentity:"graphidentity.wls",editreplay:"editreplay.wls",
  scenebounds:"scenebounds.wls",journeyroots:"journeyroots.wls",
  boxmetrics:"boxmetrics.wls",programplots:"programplots.wls",
  definitions:"definitions.wls",sessionplots:"sessionplots.wls",
  rationals:"rationals.wls",
  reductions:"reductions.wls",
  derivatives:"derivatives.wls",polynomials:"polynomials.wls",
  solids3d:"solids3d.wls",transforms3d:"transforms3d.wls",
  curveinvariants:"curveinvariants.wls",graphplots:"graphplots.wls",graphcontrols:"graphcontrols.wls",
  surfaceplots:"surfaceplots.wls",surfaceatlas:"surfaceatlas.wls",
  gates:"gates.wls",teleportation:"teleportation.wls",
  channels:"channels.wls",bell:"bell.wls",
  density:"density.wls",spectral:"spectral.wls",quantum:"quantum.wls",field:"field-transfer.wls",solid:"solid-measures.wls",chain:"chain-matrices.wls",
  factor:"factor-domains.wls",numeric:"numerical-reference.wls",
  oscillator:"oscillator.wls",heat:"heat.wls",contour:"contour.wls",
  transform:"transform.wls",optimum:"optimum.wls",statistics:"statistics.wls"
} as const;
export async function geometryWire(executable:string,root:string,permission:unknown,signal:AbortSignal,
  kind:keyof typeof filenames){
  const cwd=path.join(root,"wolfram");
  const admission=admitWolfram(0,randomUUID(),"qualification","geometry."+kind,permission,false);
  try{
    const reply=await runLocalWolfram(executable,cwd,["-file",path.join(cwd,filenames[kind]),...(kind==="quantum"?[JSON.stringify(pauliXStudy())]:[])],
      90,admission.budget.timeoutMs,signal,true,admission.budget.maxOutputBytes);
    if(!reply.ok)throw Error(reply.message);
    const prefix="MATH3D_"+kind.toUpperCase()+" ",line=reply.stdout.trim();
    if(!line.startsWith(prefix)||/[\r\n]/.test(line))throw Error("Expected one geometry record.");
    return JSON.parse(line.slice(prefix.length)) as unknown;
  }finally{admission.close();}
}
