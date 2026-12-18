import { ARCHITECTURE_PROJECTION, type ArchitectureCapability } from "./architectureExplorer";
import { ARCHITECTURE_NATIVE_SOURCE_IDS as S } from "./architectureNativeSourceCatalog";
import { MATHEMATICAL_INTRINSIC_OPERATORS as I } from "./mathematicalIntrinsicDifferential";
import { MATHEMATICAL_FIELD_OPERATORS as F } from "./mathematicalFieldAnalysis";
import { MATHEMATICAL_SURFACE_CURVATURE_OPERATOR as C } from "./mathematicalSurfaceCurvature";
import { architectureImplementations, type ArchitectureSourceLink } from "./architectureImplementationIndex";

export const ARCHITECTURE_DEPENDENCY_KINDS = ["requires","declares-implementation","declares-provider"] as const;
export type ArchitectureDependencyKind = typeof ARCHITECTURE_DEPENDENCY_KINDS[number];
export type ArchitectureDependencyNode = Readonly<{
  id: string; title: string; kind: "capability"|"implementation"|"provider"|"theorem";
  capabilityId?: string; sourceLinks?: readonly ArchitectureSourceLink[];
}>;
export type ArchitectureDependencyEdge = Readonly<{
  from: string; to: string; kind: ArchitectureDependencyKind; reason: string;
  evidence?: ArchitectureSourceLink;
}>;
const cap = (id: string) => `capability:${id}`;
const imp = (id: string) => `implementation:${id}`;
const provider = (id: string) => `provider:${id}`;
type Prerequisite = Readonly<{dependent:string; prerequisite:string; reason:string}>;
const requires = (dependent:string, prerequisite:string, reason:string):Prerequisite => ({dependent,prerequisite,reason});
/** Reviewed source/input relationships. Not a complete import graph or a log of runtime calls. */
export const ARCHITECTURE_MATHEMATICAL_PREREQUISITES: readonly Prerequisite[] = [
  requires(S.metric,S.parametric,"The metric calculation consumes the parametric differential two-jet result."),
  requires(C.id,S.metric,"The curvature calculation consumes the qualified surface metric and fundamental forms."),
  requires(I.connection,S.metric,"The connection computes a qualified metric and inverse from the supplied two-jet."),
  ...[I.gradient,I.covariantDerivative,I.divergence,I.laplaceBeltrami].flatMap(id=>[
    requires(id,I.connection,"Intrinsic field evaluation computes the connection for the regular surface chart."),
    requires(id,S.automaticDifferentiation,"Intrinsic field derivatives come from the numeric vector differentiation API."),
  ]),
  requires(I.geodesic,I.connection,"The geodesic right-hand side evaluates the chart connection."),
  requires(I.geodesic,S.ode,"The geodesic initial-value problem uses solveMathematicalOdeSystem."),
  requires(S.parametric,S.ast,"Parametric map preparation validates component ASTs."),
  requires(S.parametric,S.assumptions,"Parametric preparation explicitly constructs assumptions."),
  requires(S.parametric,S.differentiate,"Symbolic parametric derivative branch uses symbolic differentiation."),
  requires(S.parametric,S.automaticDifferentiation,"Automatic parametric derivative branch uses numeric vector differentiation."),
  requires(S.differentiate,S.ast,"Symbolic differentiation validates the portable AST."),
  requires(S.differentiate,S.assumptions,"Symbolic differentiation verifies domain assumptions."),
  requires(S.differentiate,S.simplify,"Symbolic differentiation uses bounded mathematical simplification."),
  requires(S.simplify,S.ast,"Simplification operates on a validated mathematical AST."),
  requires(S.simplify,S.assumptions,"Simplification includes an assumption-aware rewrite preview."),
  requires(S.roots,S.differentiate,"Root solver includes a symbolic derivative path."),
  requires(S.roots,S.ast,"Root preparation validates the expression AST."),
  requires(S.quadrature,S.integrate,"Quadrature includes a supported symbolic polynomial integration branch."),
  requires(S.quadrature,S.ast,"Quadrature validates the expression AST."),
  ...[F.gradient,F.directionalDerivative,F.hessian,F.jacobian,F.divergence,F.curl,F.laplacian,F.criticalPoint]
    .map(id=>requires(id,S.automaticDifferentiation,"Cartesian field evaluation derives numeric derivatives from the vector differentiation API.")),
  requires(F.criticalPoint,S.eigen,"Symmetric local critical-point classification uses symmetric numerical eigenpairs."),
];
export function createArchitectureDependencyGraph(entries:readonly ArchitectureCapability[]=ARCHITECTURE_PROJECTION.entries,
  prerequisites:readonly Prerequisite[]=ARCHITECTURE_MATHEMATICAL_PREREQUISITES) {
  const nodes=new Map<string,ArchitectureDependencyNode>();
  const edges=new Map<string,ArchitectureDependencyEdge>();
  const addNode=(node:ArchitectureDependencyNode)=>{
    const prior=nodes.get(node.id);
    if(prior && (prior.title!==node.title||prior.kind!==node.kind)) throw new TypeError("Conflicting dependency node: "+node.id);
    if(!prior)nodes.set(node.id,node);
  };
  const addEdge=(edge:ArchitectureDependencyEdge)=>{
    if(!nodes.has(edge.from)||!nodes.has(edge.to))throw new TypeError("Unknown dependency endpoint: "+edge.from+" -> "+edge.to);
    const key=`${edge.from}|${edge.to}|${edge.kind}`;
    if(!edges.has(key))edges.set(key,edge);
  };
  const byId=new Map<string,ArchitectureCapability>();
  for(const entry of entries){
    if(byId.has(entry.id))throw new TypeError("Duplicate dependency capability: "+entry.id);
    byId.set(entry.id,entry);
    addNode({id:cap(entry.id),title:entry.title,kind:"capability",capabilityId:entry.id});
    for(const implementation of architectureImplementations(entry)){
      const implId=imp(implementation.id);
      addNode({id:implId,title:implementation.operationId??implementation.sourceLinks[0]?.symbol??implementation.id,
        kind:"implementation",sourceLinks:implementation.sourceLinks});
      addEdge({from:cap(entry.id),to:implId,kind:"declares-implementation",
        reason:implementation.operationId?"Registered operation implementation key; not an observed invocation.":"Reviewed local source declaration; not a broker registration."});
      if(implementation.owner!=="unmapped"){
        addNode({id:provider(implementation.owner),title:implementation.owner,kind:"provider"});
        addEdge({from:implId,to:provider(implementation.owner),kind:"declares-provider",reason:"Declared canonical owner; not runtime availability."});
      }
    }
  }
  for(const relation of prerequisites){
    const from=byId.get(relation.dependent);
    if(!from||!byId.has(relation.prerequisite))throw new TypeError("Unknown reviewed mathematical prerequisite");
    addEdge({from:cap(relation.dependent),to:cap(relation.prerequisite),kind:"requires",reason:relation.reason,
      evidence:architectureImplementations(from)[0]?.sourceLinks[0]});
  }
  const compare=(a:string,b:string)=>a<b?-1:a>b?1:0;
  return {nodes:[...nodes.values()].sort((a,b)=>compare(a.id,b.id)),
    edges:[...edges.values()].sort((a,b)=>compare(a.from+a.kind+a.to,b.from+b.kind+b.to))};
}
export const ARCHITECTURE_DEPENDENCY_GRAPH=createArchitectureDependencyGraph();
export type ArchitectureDependencyGraph=ReturnType<typeof createArchitectureDependencyGraph>;
export function exploreArchitectureDependencies(graph:ArchitectureDependencyGraph, capabilityId:string, options:{
  direction:"prerequisites"|"dependents"; kinds:readonly ArchitectureDependencyKind[]; depth:number; maxNodes:number;
}) {
  const root=cap(capabilityId);
  const known=new Map(graph.nodes.map(n=>[n.id,n]));
  if(!known.has(root))return {nodes:[],edges:[],truncated:false};
  const depth=Number.isFinite(options.depth)?Math.max(1,Math.min(5,Math.trunc(options.depth))):1;
  const maxNodes=Number.isFinite(options.maxNodes)?Math.max(1,Math.min(80,Math.trunc(options.maxNodes))):1;
  const seen=new Map([[root,0]]);
  const queue=[root];
  let truncated=false;
  const eligible=graph.edges.filter(e=>options.kinds.includes(e.kind));
  for(let i=0;i<queue.length;i++){
    const current=queue[i]!, level=seen.get(current)!;
    const adjacent=eligible.filter(e=>options.direction==="prerequisites"?e.from===current:e.to===current);
    for(const edge of adjacent){
      const next=options.direction==="prerequisites"?edge.to:edge.from;
      if(seen.has(next)||!known.has(next))continue;
      if(level>=depth||seen.size>=maxNodes){truncated=true;continue;}
      seen.set(next,level+1);queue.push(next);
    }
  }
  return {nodes:[...seen].map(([id,level])=>({...known.get(id)!,level})),
    edges:eligible.filter(e=>seen.has(e.from)&&seen.has(e.to)),truncated};
}
