import {solveMathematicalOdeSystem,type MathematicalOdeRequest,type MathematicalOdeResult,type MathematicalOdeNativeEvaluation} from "./mathematicalOde";
import {computeMathematicalIntrinsicConnection,type IntrinsicVector2} from "./mathematicalIntrinsicDifferential";
import type {ParametricDifferentialPlan} from "./mathematicalParametricDifferential";
import type {MathematicalSurfaceVector3} from "./mathematicalSurfaceMetric";
import {checked,finite,statusOf,type ScientificControl} from "./mathematicalScientificSolverControl";

export type MathematicalSurfaceGeodesicPoint=Readonly<{time:number;parameters:IntrinsicVector2;turns?:IntrinsicVector2;velocity:IntrinsicVector2;position:MathematicalSurfaceVector3;speed:number;transport?:{vector:MathematicalSurfaceVector3;norm:number;dotVelocity:number}}>;
export type MathematicalSurfaceGeodesicResult=Readonly<{
  schemaVersion:1;precision:"binary64";exact:false;source:ParametricDifferentialPlan["source"];status:MathematicalOdeResult["status"];reason:string;
  ode:MathematicalOdeResult;trajectory:readonly MathematicalSurfaceGeodesicPoint[];
  maxAbsoluteSpeedDrift:number|null;maxRelativeSpeedDrift:number|null;initialSpeed:number|null;
  chartPolicy:"stop-at-chart-boundary-or-singularity"|"checked-periodic";
}>;
/** Affinely parametrized IVP q''^k = -Gamma^k_ij q'^i q'^j.
 * Integrate lifted coordinates. Periodic translations preserve velocity and orientation.
 */
export function solveMathematicalSurfaceGeodesic(surface:ParametricDifferentialPlan,initial:readonly number[],velocity:readonly number[],
  start:number,end:number,settings:MathematicalOdeRequest["settings"] & {continuePeriodic?:boolean;transport?:IntrinsicVector2},control:ScientificControl={}):MathematicalSurfaceGeodesicResult{
  const accepted:MathematicalSurfaceGeodesicPoint[]=[];
  const shapeOK=surface.axes.length===2&&surface.ambientDimension===3&&initial.length===2&&velocity.length===2;
  const transport=settings.transport;
  const ode=solveMathematicalOdeSystem({timeId:"affineTime",stateIds:["q0","q1","v0","v1",...(transport?["w0","w1"]:[])],initialState:shapeOK?[...initial,...velocity,...(transport??[])]:[],start,end,settings,
    evaluateRhs:(time,state,phase,budget,c):MathematicalOdeNativeEvaluation=>{
      let work=0;
      const fail=(status:MathematicalOdeNativeEvaluation["status"],reason:string)=>({status,reason,values:null,work});
      try{
        const q:[number,number]=[state[0]!,state[1]!],v:[number,number]=[state[2]!,state[3]!];
        const turns:[number,number]=[0,0];
        for(const i of [0,1] as const){
          const a=surface.axes[i]!,period=a.max-a.min;
          if(!settings.continuePeriodic||!a.periodic||!a.includeMin)continue;
          turns[i]=Math.floor((q[i]-a.min)/period);
          if(!Number.isSafeInteger(turns[i])||Math.abs(turns[i])>10000)return fail("limit","periodic-turn-limit");
          q[i]-=turns[i]*period;
        }
        if(q.some((x,i)=>x<surface.axes[i]!.min||x>surface.axes[i]!.max||x===surface.axes[i]!.min&&!surface.axes[i]!.includeMin||x===surface.axes[i]!.max&&!surface.axes[i]!.includeMax))return fail("unconverged","chart-boundary");
        const sample=(point:number[])=>{
          const remaining=(budget.maxWork??0)-work;
          if(remaining<=0)return null;
          const d=surface.evaluate(point,{method:"automatic",...budget,maxWork:remaining},c);
          work+=d.work;
          return d;
        };
        for(const i of [0,1] as const){
          if(!turns[i])continue;
          const a=surface.axes[i]!,p=[...q];
          const jet=(x:number)=>{
            p[i]=x;
            const r=sample(p);
            if(!r||r.status!=="value"||r.regularity!=="regular"||!r.position||!r.jacobian||!r.hessians)return null;
            return [...r.position,...r.jacobian.flat(),...r.hessians.flat(2)];
          };
          const left=jet(a.min),right=jet(a.includeMax?a.max:a.max-(a.max-a.min)*1e-12);
          if(!left||!right||left.some((x,j)=>Math.abs(x-right[j])>1e-8*Math.max(1,Math.abs(x),Math.abs(right[j]))))
            return fail("unconverged","unqualified-periodic-seam");
        }
        const d=sample(q);
        if(!d)return fail("limit","geodesic-evaluation-budget");
        if(d.status!=="value")return fail(d.status==="undefined"?"unconverged":d.status,d.reason);
        if(work+160>(budget.maxWork??0))return fail("limit","geodesic-connection-work-budget");
        work+=160;
        const connection=computeMathematicalIntrinsicConnection(d);
        if(connection.status!=="value"||!connection.christoffel||!connection.tangents||!connection.position)
          return fail("unconverged","singular-or-unqualified-chart:"+connection.reason);
        const gamma=connection.christoffel,t=connection.tangents;
        const acceleration=[0,1].map(k=>checked(-gamma[k]![0][0]*v[0]*v[0]-2*gamma[k]![0][1]*v[0]*v[1]-gamma[k]![1][1]*v[1]*v[1]));
        const speed=checked(Math.hypot(...t[0].map((x,i)=>checked(x*v[0]+t[1][i]!*v[1]))));
        // Integrate the covariant equation with the same stages as the path.
        const dw:number[]=[];
        let transported:MathematicalSurfaceGeodesicPoint["transport"];
        if(transport){
          if(work+64>(budget.maxWork??0))return fail("limit","parallel-transport-budget");
          work+=64;
          const w0=state[4]!,w1=state[5]!;
          for(const g of gamma)dw.push(checked(-v[0]*(g[0][0]*w0+g[0][1]*w1)-v[1]*(g[1][0]*w0+g[1][1]*w1)));
          const component=(i:number)=>checked(t[0][i]!*w0+t[1][i]!*w1);
          const vector:MathematicalSurfaceVector3=[component(0),component(1),component(2)];
          transported={vector,norm:checked(Math.hypot(...vector)),dotVelocity:checked(vector.reduce((s,x,i)=>s+x*(t[0][i]!*v[0]+t[1][i]!*v[1]),0))};
        }
        if(phase==="accepted")accepted.push({time,parameters:q,...(settings.continuePeriodic?{turns}:{}),velocity:v,position:connection.position,speed,...(transported?{transport:transported}:{})});
        return {status:"value",reason:"geodesic-rhs",values:[...v,...acceleration,...dw],work};
      }catch(e){const r=statusOf(e);return fail(r.status,r.message);}
    }},control);
  // A cancellation or exhausted budget between callback and C06 publication must not expose an unaccepted point.
  const trajectory=accepted.slice(0,ode.trajectory.length),initialSpeed=trajectory[0]?.speed??null;
  const drift=initialSpeed===null?null:Math.max(...trajectory.map(p=>Math.abs(p.speed-initialSpeed)));
  const relative=drift!==null&&initialSpeed!==null&&initialSpeed>0?drift/initialSpeed:null;
  return {schemaVersion:1,precision:"binary64",exact:false,source:surface.source,status:ode.status,reason:ode.reason,ode,trajectory,
    initialSpeed,maxAbsoluteSpeedDrift:drift,maxRelativeSpeedDrift:finite(relative)?relative:null,chartPolicy:settings.continuePeriodic?"checked-periodic":"stop-at-chart-boundary-or-singularity"};
}
