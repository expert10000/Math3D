import {checkedRealPrimitive,createExactMathematicalMatrix,createExactMathematicalVector,
  formatMathematicalExpression,makeExactInteger as integer,parseMathematicalExpression,
  requireBoundedMathData,solveMathematicalLinearSystem,structuralHash} from "@math3d/core";
import {WORKBOOK_STAGE_ORDER,type Workbook,type WorkbookBlock} from "@math3d/workbook";

type Input={id:string}&(
  |{kind:"assumption"|"expression";text:string}
  |{kind:"matrix";rows:string[][]}
  |{kind:"interval";bounds:[string,string]}
  |{kind:"equation";matrix:string;rhs:string[]}
  |{kind:"result";operation:"solve"|"primitive";source:string;interval?:string});
export const typedExample:{version:2;cells:Input[]}={version:2,cells:[
  {id:"A",kind:"matrix",rows:[["2","1"],["1","-1"]]},
  {id:"eq",kind:"equation",matrix:"A",rhs:["5","1"]},
  {id:"solution",kind:"result",operation:"solve",source:"eq"},
  {id:"domain",kind:"assumption",text:"x > 0"},
  {id:"f",kind:"expression",text:"1/x"},
  {id:"I",kind:"interval",bounds:["1","3"]},
  {id:"F",kind:"result",operation:"primitive",source:"f",interval:"I"}
]};
function exact(s:string){
  if(typeof s!=="string"||!/^[-]?\d{1,128}$/.test(s)) throw Error("Expected an integer string.");
  return integer(s);
}
// Assumptions are cumulative labels. They never discharge a domain check.
export function evaluateTypedNotebook(data:unknown){
  requireBoundedMathData(data);
  const book=data as typeof typedExample;
  if(book?.version!==2||!Array.isArray(book.cells)||!book.cells.length||book.cells.length>48)
    throw Error("Expected 1–48 typed cells, version 2.");
  const seen=new Map<string,Input>(),conditions:string[]=[];
  function ref<K extends Input["kind"]>(id:string,kind:K){
    const c=seen.get(id);
    if(!c||c.kind!==kind)throw Error("Expected an earlier "+kind+" named "+id);
    return c as Input & {kind:K};
  }
  function expression(text:string){
    if(typeof text!=="string"||text.length>1024)throw Error("Invalid expression.");
    const p=parseMathematicalExpression(text,[{id:"x",name:"x"}]);
    if(!p.ok)throw Error(p.diagnostic.message);
    return p.ast;
  }
  const matrix=(rows:string[][])=>createExactMathematicalMatrix(rows.map(r=>r.map(exact)));
  function compute(c:Input){
    switch(c.kind){
      case "assumption":
        if(typeof c.text!=="string"||!c.text.trim()||c.text.length>256)throw Error("Expected a condition.");
        conditions.push(c.text);break;
      case "expression":expression(c.text);break;
      case "matrix":matrix(c.rows);break;
      case "interval":if(!Array.isArray(c.bounds)||c.bounds.length!==2)throw Error("Two endpoints required.");
        c.bounds.map(exact);break;
      case "equation":
        if(matrix(ref(c.matrix,"matrix").rows).type.rows!==createExactMathematicalVector(c.rhs.map(exact)).type.length)
          throw Error("Equation dimensions differ.");
        break;
      case "result":{
        if(c.operation==="solve"&&c.interval===undefined){
          const eq=ref(c.source,"equation");
          const r=solveMathematicalLinearSystem(matrix(ref(eq.matrix,"matrix").rows),createExactMathematicalVector(eq.rhs.map(exact)));
          return {status:r.status,particular:r.particular?.values??null,nullspace:r.nullspace,residual:r.residual?.values??null};
        }
        if(c.operation!=="primitive")throw Error("Unsupported result request.");
        const bounds=c.interval===undefined?undefined:ref(c.interval,"interval").bounds;
        const r=checkedRealPrimitive(expression(ref(c.source,"expression").text),"x",bounds&&[exact(bounds[0]),exact(bounds[1])]);
        return r.status==="verified"?{status:r.status,formula:formatMathematicalExpression(r.expression),
          intervals:r.intervals,excluded:r.excluded,within:bounds??null}:r;
      }
      default:throw Error("Unknown typed cell.");
    }
  }
  return book.cells.map(c=>{
    if(typeof c.id!=="string"||!/^\w{1,32}$/.test(c.id)||seen.has(c.id))throw Error("Invalid or duplicate cell name.");
    const value=compute(c);
    seen.set(c.id,c);
    return {id:c.id,conditions:[...conditions],value:value??null};
  });
}
export function typedWorkbook(data:unknown,now=Date.now()):Workbook{
  // Derive the entire transfer from the inputs, ignoring any cached values.
  const results=evaluateTypedNotebook(data);
  const cells=(data as typeof typedExample).cells;
  const blocks:WorkbookBlock[]=results.map(({id,conditions,value},i)=>({
    id,type:"text",title:id+" · "+cells[i].kind,
    text:[...conditions.map(s=>"Assuming "+s),JSON.stringify(cells[i]),value?JSON.stringify(value):""].join("\n")
  }));
  return {id:"typed-"+structuralHash(data).slice(-16),title:"Exact notebook",updatedAt:now,
    stages:WORKBOOK_STAGE_ORDER.map(stage=>({...stage,blocks:stage.id==="compute"?blocks:[]}))};
}
