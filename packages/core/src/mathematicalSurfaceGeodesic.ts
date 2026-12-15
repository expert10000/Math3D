import {solveMathematicalOdeSystem,type MathematicalOdeRequest,type MathematicalOdeResult,type MathematicalOdeNativeEvaluation} from "./mathematicalOde";
import {computeMathematicalIntrinsicConnection,type IntrinsicVector2} from "./mathematicalIntrinsicDifferential";
import type {ParametricDifferentialPlan} from "./mathematicalParametricDifferential";
import type {MathematicalSurfaceVector3} from "./mathematicalSurfaceMetric";
import {checked,finite,statusOf,type ScientificControl} from "./mathematicalScientificSolverControl";

export type MathematicalSurfaceGeodesicPoint=Readonly<{time:number;parameters:IntrinsicVector2;velocity:IntrinsicVector2;position:MathematicalSurfaceVector3;speed:number}>;
export type MathematicalSurfaceGeodesicResult=Readonly<{
  schemaVersion:1;precision:"binary64";exact:false;source:ParametricDifferentialPlan["source"];status:MathematicalOdeResult["status"];reason:string;
  ode:MathematicalOdeResult;trajectory:readonly MathematicalSurfaceGeodesicPoint[];
  maxAbsoluteSpeedDrift:number|null;maxRelativeSpeedDrift:number|null;initialSpeed:number|null;
  chartPolicy:"stop-at-chart-boundary-or-singularity";
}>;
/** Affinely parametrized IVP q''^k = -Gamma^k_ij q'^i q'^j.
 * No periodic wrap or implicit chart transition. Every RK stage and accepted endpoint is checked.
 */
export function solveMathematicalSurfaceGeodesic(surface:ParametricDifferentialPlan,initial:readonly number[],velocity:readonly number[],
  start:number,end:number,settings:MathematicalOdeRequest["settings"],control:ScientificControl={}):MathematicalSurfaceGeodesicResult{
  const accepted:MathematicalSurfaceGeodesicPoint[]=[];
  const shapeOK=surface.axes.length===2&&surface.ambientDimension===3&&initial.length===2&&velocity.length===2;
  const ode=solveMathematicalOdeSystem({timeId:"affineTime",stateIds:["q0","q1","v0","v1"],initialState:shapeOK?[...initial,...velocity]:[],start,end,settings,
    evaluateRhs:(time,state,phase,budget,c):MathematicalOdeNativeEvaluation=>{
      let work=0;
      const fail=(status:MathematicalOdeNativeEvaluation["status"],reason:string)=>({status,reason,values:null,work});
      try{
        const q:[number,number]=[state[0]!,state[1]!],v:[number,number]=[state[2]!,state[3]!];
        if(q.some((x,i)=>x<surface.axes[i]!.min||x>surface.axes[i]!.max||x===surface.axes[i]!.min&&!surface.axes[i]!.includeMin||x===surface.axes[i]!.max&&!surface.axes[i]!.includeMax))return fail("unconverged","chart-boundary");
        const d=surface.evaluate(q,{method:"automatic",...budget},c);work=d.work;
        if(d.status!=="value")return fail(d.status==="undefined"?"unconverged":d.status,d.reason);
        if(work+160>(budget.maxWork??0))return fail("limit","geodesic-connection-work-budget");
        work+=160;
        const connection=computeMathematicalIntrinsicConnection(d);
        if(connection.status!=="value"||!connection.christoffel||!connection.tangents||!connection.position)
          return fail("unconverged","singular-or-unqualified-chart:"+connection.reason);
        const gamma=connection.christoffel,t=connection.tangents;
        const acceleration=[0,1].map(k=>checked(-gamma[k]![0][0]*v[0]*v[0]-2*gamma[k]![0][1]*v[0]*v[1]-gamma[k]![1][1]*v[1]*v[1]));
        const speed=checked(Math.hypot(...t[0].map((x,i)=>checked(x*v[0]+t[1][i]!*v[1]))));
        if(phase==="accepted")accepted.push({time,parameters:q,velocity:v,position:connection.position,speed});
        return {status:"value",reason:"geodesic-rhs",values:[...v,...acceleration],work};
      }catch(e){const r=statusOf(e);return fail(r.status,r.message);}
    }},control);
  // A cancellation or exhausted budget between callback and C06 publication must not expose an unaccepted point.
  const trajectory=accepted.slice(0,ode.trajectory.length),initialSpeed=trajectory[0]?.speed??null;
  const drift=initialSpeed===null?null:Math.max(...trajectory.map(p=>Math.abs(p.speed-initialSpeed)));
  const relative=drift!==null&&initialSpeed!==null&&initialSpeed>0?drift/initialSpeed:null;
  return {schemaVersion:1,precision:"binary64",exact:false,source:surface.source,status:ode.status,reason:ode.reason,ode,trajectory,
    initialSpeed,maxAbsoluteSpeedDrift:drift,maxRelativeSpeedDrift:finite(relative)?relative:null,chartPolicy:"stop-at-chart-boundary-or-singularity"};
}
