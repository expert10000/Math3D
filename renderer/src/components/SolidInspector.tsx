import {useState} from "react";
import {geometrySolidCommand,geometrySolidEdit,type GeometryObject} from "@math3d/core";

type Props={openCommand?:(source:string)=>void;object:GeometryObject;locked:boolean;pending:boolean;apply:(patch:ReturnType<typeof geometrySolidEdit>)=>void};
export function SolidInspector(props:Props){
  const {object}=props;
  if(!["box","cone","cylinder","sphere"].includes(object.type))return null;
  const command=geometrySolidCommand(object);
  if(!command)return <p>Native command unavailable for this scale or profile.</p>;
  return <details data-testid="geometry-native-command">
    <summary>Native 3D command</summary>
    <Edit key={object.id+":"+command} {...props} command={command}/>
  </details>;
}
function Edit({openCommand,object,command,locked,pending,apply}:Props&{command:string}){
  const [copied,report]=useState("");
  const [source,set]=useState(command),[error,warn]=useState("");
  function update(){
    try{apply(geometrySolidEdit(object,source));set(command);warn("");}
    catch(e){warn(String(e));}
  }
  return <>
    <textarea rows={4} maxLength={1024} style={{width:"100%",boxSizing:"border-box"}} aria-label="Geometry command"
      value={source} readOnly={locked||pending} onChange={e=>{set(e.target.value);warn("");}}/>
    <button type="button" disabled={locked||pending||source===command} onClick={update}>Apply to object</button>
    <button type="button" onClick={async()=>{
      try{await navigator.clipboard.writeText(source);report("Command copied.");}
      catch{report("Select the source above to copy.");}
    }}>Copy as command</button>
    {copied&&<p role="status">{copied}</p>}
    {openCommand&&<button type="button" onClick={()=>openCommand(source)}>Edit in Kernel Lab</button>}
    {pending&&<p>Apply or discard pending parameter edits first.</p>}
    {error&&<p role="alert">{error}</p>}
  </>;
}
