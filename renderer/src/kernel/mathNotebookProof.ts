import {resultFormula} from "./kernelLab";
import {structuralHash} from "@math3d/core";
import {validRequest} from "../../../src/shared/mathExecution";
import {parseOperation} from "./mathProviders";
import {verifyMath} from "./mathVerification";
import type {Cell,Result} from "./mathNotebook";

// Check the claim against the original request, independently of trace replay.
export function checkClaim(cell:Cell,result:Result,claim:string) {
  const request=parseOperation(result.input,cell.method,"real");
  const {primary}=result.run;
  if(cell.id!==result.id || resultFormula(result.run)!==result.formula || structuralHash(request)!==primary.evidence.inputHash ||
      structuralHash(primary.output)!==primary.evidence.outputHash ||
      verifyMath(request,primary.output).status!=="proven") throw Error("Source or evidence changed");
  const candidate=parseOperation(claim,"expand","real");
  if(!validRequest("native",candidate)) throw Error("Claim exceeds the exact polynomial limits");
  const expected=parseOperation(result.formula,"expand","real");
  const a=expected.rows[0], b=candidate.rows[0];
  for(let i=0;i<Math.max(a.length,b.length);i++) {
    if((a[i]??"0")!==(b[i]??"0")) return {ok:false,detail:
      "Different coefficient at x^"+i+" · expected "+(a[i]??"0")+", received "+(b[i]??"0")};
  }
  return {ok:true,detail:"Identity proven over ℚ[x] · all coefficients agree. "+primary.evidence.check.detail};
}
