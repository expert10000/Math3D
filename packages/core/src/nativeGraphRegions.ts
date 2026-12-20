import {LanguageError,parseLanguage,type SyntaxNode} from "./languageParser";
import {plotIterator,plotCoordinate} from "./nativeSpaceCurve";
import {constant} from "./nativePlotSyntax";
import {plotTokens} from "./nativeSpaceCurve";
import {validateGraph2DPolarDraft,validateGraph2DImplicitDraft,type Graph2DPolarDraft,type Graph2DImplicitDraft} from "./graph2dAuthoring";

export type NativeGraphRegion={kind:"GraphRegion";source:string;review:
  {kind:"polar";draft:Graph2DPolarDraft} |
  {kind:"implicit";draft:Graph2DImplicitDraft;equation:{lhs:string;level:number}}};
const domain=({min,max}:{min:number;max:number})=>({min,max,includeMin:true,includeMax:true});

export function regionSpec(source:string,n:SyntaxNode):NativeGraphRegion{
  const [body,a,b]=n.args;
  const first=plotIterator(source,a);
  const style={visible:true,color:"#2875c7",lineWidth:2,lineStyle:"solid" as const};
  const origin={source,layer:0,iterator:first.name,control:null};
  if(n.text==="PolarPlot"){
    const rExpression=plotCoordinate(source,body,[first.name],["theta"]).replaceAll("log(","ln(");
    const draft={label:"Kernel Lab polar",style,domain:domain(first),rExpression,labOrigin:origin};
    const errors=validateGraph2DPolarDraft(draft);
    if(errors.length)throw new LanguageError("LANG005",errors.join(" "),body.span);
    return {kind:"GraphRegion",source,review:{kind:"polar",draft}};
  }
  const second=plotIterator(source,b);
  if(second.name===first.name)throw new LanguageError("LANG005","Use two distinct local variables",b.span);
  if(body.kind!=="binary"||body.text!=="==")throw new LanguageError("LANG005","Use one equality f[x,y] == constant, not a region predicate",body.span);
  const [left,right]=body.args;
  const lhs=plotCoordinate(source,left,[first.name,second.name],["x","y"]).replaceAll("log(","ln(");
  let level:number;
  try{level=constant(plotTokens(source,right));}
  catch{throw new LanguageError("LANG005","Expected one finite constant level",right.span);}
  const draft={label:"Kernel Lab contour",style,domain:domain(first),yDomain:domain(second),
    expression:"("+lhs+")-("+level+")",labOrigin:{...origin,iterator:first.name+", "+second.name}};
  const errors=validateGraph2DImplicitDraft(draft);
  if(errors.length)throw new LanguageError("LANG005",errors.join(" "),body.span);
  return {kind:"GraphRegion",source,review:{kind:"implicit",draft,equation:{lhs,level}}};
}
export function runGraphRegion(source:string){
  const n=parseLanguage(source).root.args[0];
  if((n.text!=="PolarPlot"||n.args.length!==2)&&(n.text!=="ContourPlot"||n.args.length!==3))
    throw new LanguageError("LANG002","Expected a radius or a bounded equality",n.span);
  return regionSpec(source,n);
}
