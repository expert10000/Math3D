import {matchAtlasSurfaceDocument} from "./mathematicalSurfaceAtlas";
import {prepareSurfaceDocumentDifferential} from "./mathematicalParametricDocuments";
import {computeMathematicalSurfaceMetric} from "./mathematicalSurfaceMetric";
import {computeMathematicalSurfaceCurvature} from "./mathematicalSurfaceCurvature";
import {finite,scientificBudget,statusOf,stop,type ScientificBudget,type ScientificControl} from "./mathematicalScientificSolverControl";
import type {SurfaceDocument} from "./surfaceDocument";
import {normalizeSurfaceDocument} from "./surfaceDocument";

export const CLOSED_SURFACE_INTEGRAL_LEVELS=[8,16,32] as const;
export type ClosedSurfaceIntegralLevel=Readonly<{side:number;samples:number;area:number;gaussianIntegral:number;
  areaRelativeError:number;gaussBonnetResidual:number}>;
export type MathematicalClosedSurfaceIntegral=Readonly<{
  schemaVersion:1;method:"tensor-midpoint";source:SurfaceDocument["identity"];
  status:"completed"|"partial"|"invalid"|"unsupported"|"limit"|"cancelled";reason:string;
  reference:Readonly<{surface:"sphere"|"torus";area:number;eulerCharacteristic:number;gaussianIntegral:number}>|null;
  levels:readonly ClosedSurfaceIntegralLevel[];work:number;evaluations:number;
  absoluteGaussBonnetTolerance:number;relativeAreaTolerance:number;
}>;

/** Sample the actual smooth D01/D02/D03 K sqrt(det(g)) integrand independently of PL defects.
 * Only unchanged full sphere/torus recipes have a closed-surface reference.
 * Midpoints avoid sphere chart poles. Numerical residuals are observed, not rigorous error bounds.
 */
export function integrateMathematicalClosedSurface(source:SurfaceDocument,settings:ScientificBudget={},control:ScientificControl={}):MathematicalClosedSurfaceIntegral{
  let reference:MathematicalClosedSurfaceIntegral["reference"]=null,meter:ReturnType<typeof scientificBudget>|undefined;
  const levels:ClosedSurfaceIntegralLevel[]=[];
  const finish=(status:MathematicalClosedSurfaceIntegral["status"],reason:string):MathematicalClosedSurfaceIntegral=>({
    schemaVersion:1,method:"tensor-midpoint",source:source.identity,status,reason,reference,levels,
    ...(meter?.usage()??{work:0,evaluations:0}),absoluteGaussBonnetTolerance:.006,relativeAreaTolerance:.0005
  });
  try{
    if(!normalizeSurfaceDocument(source).ok)return finish("invalid","invalid-source-generation");
    meter=scientificBudget({maxWork:settings.maxWork??2000000,maxEvaluations:settings.maxEvaluations??4096},control);
    meter.check();
    const match=matchAtlasSurfaceDocument(source);
    if(match.status!=="matched"||!(match.reference.surfaceId==="sphere"||match.reference.surfaceId==="torus"))return finish("unsupported","closed-reference-recipe-required");
    const {surfaceId:id,parameters:p}=match.reference,chi=id==="sphere"?2:0;
    reference={surface:id,area:id==="sphere"?4*Math.PI*p.R!**2:4*Math.PI**2*p.R!*p.r!,eulerCharacteristic:chi,gaussianIntegral:2*Math.PI*chi};
    const prepared=prepareSurfaceDocumentDifferential(source);if(prepared.status!=="ready")return finish("invalid",prepared.reason);
    const plan=prepared.plan,[u,v]=plan.axes;
    for(const side of CLOSED_SURFACE_INTEGRAL_LEVELS){
      const du=(u!.max-u!.min)/side,dv=(v!.max-v!.min)/side,weight=du*dv;
      let area=0,gaussianIntegral=0,areaCompensation=0,curvatureCompensation=0;
      for(let i=0;i<side;i++)for(let j=0;j<side;j++){
        meter.startEvaluation();if(meter.remaining()<=256)stop("limit","closed-integral-work-budget");
        const jet=plan.evaluate([u!.min+(i+.5)*du,v!.min+(j+.5)*dv],{method:"automatic",maxWork:meter.remaining()-256,maxEvaluations:1},control);
        meter.consume(jet.work);
        if(jet.status==="cancelled"||jet.status==="limit")stop(jet.status,jet.reason);
        meter.consume(256);
        const metric=computeMathematicalSurfaceMetric(jet),k=computeMathematicalSurfaceCurvature(metric).K;
        if(!finite(metric.areaElement)||!finite(k)||metric.areaElement<=0)return finish("partial","unqualified-integrand-sample");
        // Compensated summation; no omitted samples or fallback analytic values in the integral.
        const a=metric.areaElement*weight-areaCompensation,b=area+a;
        areaCompensation=(b-area)-a;area=b;
        const c=k*metric.areaElement*weight-curvatureCompensation,d=gaussianIntegral+c;
        curvatureCompensation=(d-gaussianIntegral)-c;gaussianIntegral=d;
        if(!finite(area)||!finite(gaussianIntegral))return finish("partial","non-finite-integral");
      }
      levels.push({side,samples:side*side,area,gaussianIntegral,areaRelativeError:Math.abs(area-reference.area)/reference.area,
        gaussBonnetResidual:gaussianIntegral-reference.gaussianIntegral});
    }
    return finish("completed","all-midpoint-samples-qualified");
  }catch(e){const r=statusOf(e);return finish(r.status==="cancelled"||r.status==="limit"||r.status==="unsupported"?r.status:"invalid",r.message);}
}
