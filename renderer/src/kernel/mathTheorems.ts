import { ARCHITECTURE_NATIVE_SOURCE_IDS as S, ARCHITECTURE_DEPENDENCY_GRAPH as base,
  MATHEMATICAL_SURFACE_CURVATURE_OPERATOR as C, type ArchitectureDependencyGraph } from "@math3d/core";

export const theorems=[
  {id:"chain",title:"Chain rule",statement:"(f ∘ g)′(x) = f′(g(x)) g′(x)",
    requires:"g differentiable at x and f differentiable at g(x).",uses:[S.differentiate,S.automaticDifferentiation]},
  {id:"fundamental",title:"Fundamental theorem of calculus",statement:"∫[a,b] f = F(b) − F(a)",
    requires:"Continuous f on [a,b] with primitive F. This checks polynomial quadrature against a primitive.",uses:[S.integrate,S.quadrature]},
  {id:"factor",title:"Factor theorem",statement:"p(a) = 0 iff (x − a) divides p(x)",
    requires:"Polynomial over a field with a in that field. Rational roots need not exhaust complex solutions.",uses:[S.factor,S.solve]},
  {id:"inverse",title:"Inverse matrix theorem",statement:"AB = I implies A and B are invertible and BA = I",
    requires:"Square matrices of the same size over a field. Check every entry exactly over Q.",uses:[S.exactMatrix]},
  {id:"gauss",title:"Gauss equation",statement:"K = (eg − f²) / (EG − F²)",
    requires:"Regular C² surface in Euclidean three-space with EG − F² > 0. Upper and lower case denote first and second forms.",uses:[C.id]},
];
export const theoremGraph:ArchitectureDependencyGraph={nodes:[...base.nodes],edges:[...base.edges]};
for(const theorem of theorems){
  const to="theorem:"+theorem.id;
  theoremGraph.nodes.push({id:to,title:theorem.title,kind:"theorem"});
  for(const id of theorem.uses){
    const from="capability:"+id;
    const evidence=base.edges.find(e=>e.from===from&&e.kind==="declares-implementation");
    theoremGraph.edges.push({from,to,kind:"requires",reason:theorem.statement+" · "+theorem.requires,
      evidence:base.nodes.find(n=>n.id===evidence?.to)?.sourceLinks?.[0]});
  }
}
