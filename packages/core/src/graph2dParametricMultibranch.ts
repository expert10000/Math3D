import { parametricDot, parametricNorm, parametricScale, parametricSubtract,
  type BoundedParametricEvaluator, type ParametricPoint } from "./graph2dParametricJets";
import type { ParametricPairScan } from "./graph2dParametricBranchCandidates";
import type { ParametricRegularPairEvidence } from "./graph2dParametricTangencies";
import type { ParametricStationaryScan } from "./graph2dParametricStationary";
export type ParametricMixedMeeting = Readonly<{kind:"mixed-branch-meeting";firstParameter:number;secondParameter:number;
  stationaryParameter:number;point:ParametricPoint;residual:number;evidence:"numerically-supported";diagnostics:readonly string[]}>;
export type ParametricBranchCluster = Readonly<{kind:"multibranch-meeting";parameters:readonly number[];point:ParametricPoint;
  pairCount:number;evidence:"numerically-supported"|"candidate";diagnostics:readonly string[]}>;

/** A stationary point and a distinct regular visit can meet without a defined
 * normalized tangent at the stationary branch. Match against the recorded stationary parameter. */
export function findParametricMixedMeetings(e:BoundedParametricEvaluator,scan:ParametricPairScan,
  stationary:ParametricStationaryScan,tolerance:number):readonly ParametricMixedMeeting[] {
  const events:ParametricMixedMeeting[]=[],eps=e.span*1e-7;
  for(const s of stationary.candidates){
    if(s.evidence!=="numerically-supported")continue;
    for(const seed of scan.candidates){
      if(e.stoppedBy||e.cancelled||events.length>=64)return events;
      const inFirst=s.parameter>=seed.first.min&&s.parameter<=seed.first.max;
      const inSecond=s.parameter>=seed.second.min&&s.parameter<=seed.second.max;if(inFirst===inSecond)continue;
      const bounds=inFirst?seed.second:seed.first;
      if(!e.domainIsSafe(bounds.min,bounds.max))continue;
      let t=inFirst?seed.secondParameter:seed.firstParameter;
      for(let i=0;i<24;i++){
        const q=e.point(t),v=e.jet(t,1);if(!q||!v.value||v.method!=="symbolic-rules")break;
        const n=parametricNorm(v.value);if(!(n>scan.coordinateScale/e.span*1e-6)||Math.abs(t-s.parameter)<=eps)break;
        const d=parametricSubtract(q,s.point),res=parametricNorm(d);
        // Require an observed shared point; small positive gaps stay unresolved.
        if(res===0&&res<=tolerance){
          const firstParameter=Math.min(t,s.parameter),secondParameter=Math.max(t,s.parameter);
          if(!events.some(z=>Math.abs(z.firstParameter-firstParameter)<=eps&&Math.abs(z.secondParameter-secondParameter)<=eps))
            events.push({kind:"mixed-branch-meeting",firstParameter,secondParameter,stationaryParameter:s.parameter,point:s.point,residual:res,evidence:"numerically-supported",diagnostics:["mixed-regular-stationary-visit"]});break;
        }
        const next=Math.max(bounds.min,Math.min(bounds.max,t-parametricDot(d,parametricScale(v.value,1/n))/n));
        if(next===t)break;t=next;
      }
    }
  }
  return events.sort((a,b)=>a.firstParameter-b.firstParameter||a.secondParameter-b.secondParameter);
}

/** Group supported pairs by shared parameter visit and coordinate proximity.
 * Keep all underlying pairs; a cluster is not an extra isolated intersection. */
export function clusterParametricVisits(pairs:readonly (ParametricRegularPairEvidence|ParametricMixedMeeting)[],parameterTolerance:number,coordinateTolerance:number):readonly ParametricBranchCluster[] {
  type Cluster={point:ParametricPoint;parameters:number[];pairs:number};const groups:Cluster[]=[];
  for(const pair of pairs){
    if(pair.evidence!=="numerically-supported")continue;
    const visits=[pair.firstParameter,pair.secondParameter];
    const matches=groups.filter(g=>parametricNorm(parametricSubtract(g.point,pair.point))<=coordinateTolerance&&
      visits.some(t=>g.parameters.some(p=>Math.abs(t-p)<=parameterTolerance)));
    const group=matches[0]??{point:pair.point,parameters:[],pairs:0};if(!matches.length)groups.push(group);
    for(const other of matches.slice(1)){group.pairs+=other.pairs;for(const t of other.parameters)if(!group.parameters.some(p=>Math.abs(p-t)<=parameterTolerance))group.parameters.push(t);groups.splice(groups.indexOf(other),1);}
    group.pairs++;for(const t of visits)if(!group.parameters.some(p=>Math.abs(p-t)<=parameterTolerance))group.parameters.push(t);
  }
  return groups.filter(g=>g.parameters.length>=3).map(g=>({kind:"multibranch-meeting",point:g.point,parameters:g.parameters.sort((a,b)=>a-b),pairCount:g.pairs,
    evidence:g.pairs===g.parameters.length*(g.parameters.length-1)/2?"numerically-supported":"candidate",diagnostics:g.pairs===g.parameters.length*(g.parameters.length-1)/2?[]:["not-all-visit-pairs-resolved"]}));
}
