import type {Graph2DDocument} from "./graph2dDocument";
import type {VectorField3DDocument} from "./vectorField3DDocument";
import {scientificVelocityUnit} from "./scientificDatasetCoordinates";
import {prepareMathExpressionWithPortableAst} from "./mathematicalLegacyBridge";
import {prepareMathematicalField,type MathematicalFieldAxis,type MathematicalFieldPlan,type MathematicalFieldSource} from "./mathematicalFieldAnalysis";
import type {MathematicalAst} from "./mathematicalAst";

export type MathematicalFieldDocumentAdapter=Readonly<{status:"ready";plan:MathematicalFieldPlan}>|
  Readonly<{status:"unsupported"|"invalid";reason:string}>;
const unsupported=(reason:string):MathematicalFieldDocumentAdapter=>({status:"unsupported",reason});

function prepare(kind:"scalar"|"vector",axes:readonly MathematicalFieldAxis[],formulas:readonly string[],componentUnits:readonly string[],
  bindings:Readonly<Record<string,number>>,source:MathematicalFieldSource):MathematicalFieldDocumentAdapter{
  const scope=[...axes.map(a=>a.id),...Object.keys(bindings)],components:MathematicalAst[]=[];
  for(const formula of formulas){
    // Both Graph2D and VectorField3D expression documents use the Graph dialect (log = log10).
    const b=prepareMathExpressionWithPortableAst(formula,"graph",scope,true);
    if(!b.portable)return unsupported(b.reason??"Formula is not in the portable Graph dialect.");
    components.push(b.portable.ast);
  }
  try{return {status:"ready",plan:prepareMathematicalField({kind,axes,components,componentUnits,bindings,source})};}
  catch(e){return {status:"invalid",reason:e instanceof Error?e.message:"Invalid Cartesian field."};}
}
/** Inspect committed implicit scalar and autonomous planar vector expressions; preserve document and object identity. */
export function prepareGraphDocumentField(document:Graph2DDocument,objectId:string):MathematicalFieldDocumentAdapter{
  const object=document.source.objects.find(o=>o.id===objectId);
  if(!object||object.kind!=="implicit"&&object.kind!=="phase-portrait")return unsupported("Select an implicit scalar or autonomous phase-portrait vector field.");
  const source:MathematicalFieldSource={kind:"graph-document",id:document.identity.id,revision:document.identity.revision,structuralHash:document.identity.structuralHash,objectId};
  const isVector=object.kind==="phase-portrait",units=isVector?object.fieldUnits:undefined;
  const xUnit=units?.x||"unitless",yUnit=units?.y||"unitless",time=units?.time||"unitless";
  const axes:MathematicalFieldAxis[]=[{id:"x",...object.domain,unit:xUnit},{id:"y",...object.yDomain,unit:yUnit}];
  const bindings=Object.fromEntries(document.source.variables.map(v=>[v.name,v.value]));
  return isVector?prepare("vector",axes,[object.xDerivative.source,object.yDerivative.source],
    [scientificVelocityUnit(xUnit,time),scientificVelocityUnit(yUnit,time)],bindings,source):
    prepare("scalar",axes,[object.expression.source],["unitless"],bindings,source);
}
/** Only direct expression fields are portable; verified scientific bundles keep the existing dataset evaluator. */
export function prepareVectorField3DDocumentField(document:VectorField3DDocument):MathematicalFieldDocumentAdapter{
  if(document.source.field.kind!=="expressions")return unsupported("Scientific-bundle data requires its verified dataset calculus path.");
  const axes:MathematicalFieldAxis[]=document.source.axes.map(a=>({id:a.role,min:a.min,max:a.max,includeMin:true,includeMax:true,unit:a.unit}));
  const source:MathematicalFieldSource={kind:"vector-field3d-document",id:document.identity.id,revision:document.identity.revision,structuralHash:document.identity.structuralHash};
  return prepare("vector",axes,document.source.field.components.map(c=>c.source),document.source.field.components.map(c=>c.unit),{},source);
}
