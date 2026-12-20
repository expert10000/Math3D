import { createCurveDocument, type CurveDocument } from "./curveDocument";
import { structuralHash } from "./documentIdentity";
import { LanguageError, parseLanguage, type SyntaxNode } from "./languageParser";
import { constant, formula, heads } from "./nativePlotSyntax";
import { prepareCurveDocumentDifferential } from "./mathematicalParametricDocuments";

export type NativeSpaceCurve={kind:"SpaceCurve";source:string;document:CurveDocument};
export function plotTokens(source:string,node:SyntaxNode){
  return source.slice(node.span.start,node.span.end).match(/[A-Za-z][A-Za-z0-9]*|\d+(?:\.\d+)?|\.\d+|[^\s]/g)??[];
}
export function plotIterator(source:string,node:SyntaxNode){
  const [variable,a,b]=node.args;
  if(node.kind!=="list"||node.args.length!==3||variable.kind!=="symbol"||heads.has(variable.text)||["Pi","I","E"].includes(variable.text))
    throw new LanguageError("LANG005","Expected {local, min, max}",node.span);
  const number=(n:SyntaxNode)=>{
    try{return constant(plotTokens(source,n));}
    catch{throw new LanguageError("LANG005","Expected a finite real bound",n.span);}
  };
  const min=number(a),max=number(b);
  if(!(min<max)||!Number.isFinite(max-min))throw new LanguageError("LANG005","Use increasing finite bounds",node.span);
  return {name:variable.text,min,max};
}
export function plotCoordinate(source:string,node:SyntaxNode,names:string[],targets:string[]){
  try{return formula(plotTokens(source,node),names,targets);}
  catch(e){throw new LanguageError("LANG005",String(e),node.span);}
}
export function spaceCurveSpec(source:string,n:SyntaxNode){
  const [coords,range]=n.args;
  if(coords.kind!=="list"||coords.args.length!==3)throw new LanguageError("LANG005","Expected three coordinates {x,y,z}",coords.span);
  const {name,min,max}=plotIterator(source,range);
  const [x,y,z]=coords.args.map(c=>plotCoordinate(source,c,[name],["t"]));
  return {name,min,max,x,y,z};
}
export function runSpaceCurve(source:string):NativeSpaceCurve{
  const n=parseLanguage(source).root.args[0];
  if(n.text!=="ParametricPlot3D"||n.args.length!==2)throw new LanguageError("LANG002","Expected a space curve and one iterator",n.span);
  const {x,y,z,name,min,max}=spaceCurveSpec(source,n);
  const document=createCurveDocument({stableKey:{command:source},metadata:{title:"ParametricPlot3D",legacyCurveId:"command-"+structuralHash(source)},
    source:{dimension:3,representation:"parametric",domain:{parameter:"t",min,max,periodic:false,closed:false},
      definition:{familyId:"custom3d",expressions:{x,y,z},settings:{originalIterator:name,originalCommand:source}},
      orientation:{direction:"increasing-parameter"},units:{position:"unitless",parameter:"unitless",angle:"rad"},dependencies:[],derivatives:{}}});
  const prepared=prepareCurveDocumentDifferential(document);
  if(prepared.status!=="ready")throw new LanguageError("LANG005",prepared.reason,n.args[0].span);
  return {kind:"SpaceCurve",source,document};
}
