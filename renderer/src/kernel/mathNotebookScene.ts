import {createGeometryDocument, createGraph2DDocument, createMixedWorkspaceDocument,
  extrudeGraph2DProfile, parseGraph2DExpression} from "@math3d/core";
import {plotData} from "./kernelLab";
import type {Notebook, Result} from "./mathNotebook";

export function notebookScene(book:Notebook, result:Result) {
  const {a,b}=book.parameters;
  const parsed=parseGraph2DExpression(result.formula,["x"]);
  const plot=plotData(result.formula,"real");
  if(!parsed.ok || !plot) throw Error("The selected cell cannot be plotted");
  const graph=createGraph2DDocument({stableKey:["notebook",result.fingerprint],
    source:{objects:[{id:"function_1",kind:"explicit-cartesian",label:result.id,
      expression:{source:result.formula,variable:"x",ast:parsed.ast},
      domain:{min:-3,max:3,includeMin:true,includeMax:true}}],variables:[],assumptions:[]}});
  const promotion=extrudeGraph2DProfile(graph,"function_1",{direction:[0,0,1],length:a,caps:"none"});
  const surface=promotion.document;
  const geometry=createGeometryDocument({stableKey:["notebook-sphere",a,b],
    metadata:{title:"Parameter sphere"},
    source:{geometry:null,objects:[{id:"sphere1",type:"sphere",params:{radius:a,widthSegments:32,heightSegments:20},
      transform:{position:{x:b,y:0,z:0},rotation:{x:0,y:0,z:0},scale:{x:1,y:1,z:1}}}],
      parameters:{a,b},surfaces:[],constructions:[],relationships:[],extensions:{}},
    display:{objects:{sphere1:{name:"Radius a",visible:true,material:{color:0x258789,opacity:1,roughness:0.3,metalness:0.1}}}}});
  const workspace=createMixedWorkspaceDocument({entries:[
      {module:"graph2d",checkpoint:graph,expected:graph.identity,replay:null},
      {module:"surface",checkpoint:surface,expected:surface.identity,replay:null},
      {module:"geometry",checkpoint:geometry,expected:geometry.identity,replay:null}],
    activeDocumentIds:[graph.identity.id,surface.identity.id,geometry.identity.id],
    constructions:[],results:[],artifacts:[],relations:[promotion.relation],committedSelection:null});
  return {workspace,plot};
}
