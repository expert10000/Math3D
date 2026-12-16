import {useState} from "react";
import {createRoot} from "react-dom/client";
import {AtlasCataloguePanel} from "../../src/components/AtlasCataloguePanel";
import {atlasImplicitEditorSeed,instantiateGraph2DPreset,sampleGraph2DScene,type AtlasMode} from "@math3d/core";
import {surfaceEditorSeed} from "../../src/projects/nativeProjectRestore";
function Fixture(){
  const [mode,setMode]=useState<AtlasMode>("curve"),[receipt,setReceipt]=useState("");
  return <main><button onClick={()=>{setMode("curve");setReceipt("");}}>Curves</button><button onClick={()=>{setMode("surface");setReceipt("");}}>Surfaces</button>
    <AtlasCataloguePanel key={mode} mode={mode}
      onOpenCurve={preset=>{
        const {document}=instantiateGraph2DPreset(preset,crypto.randomUUID());
        const series=sampleGraph2DScene({document,viewport:document.display.viewport,width:640,height:480,interaction:false,timeBudgetMs:1500});
        setReceipt(JSON.stringify({kind:"Graph",title:preset.title,id:document.identity.id,segments:series.reduce((n,s)=>n+s.artifact.segments.length,0)}));
      }}
      onOpenSurface={document=>{const seed=surfaceEditorSeed(document);setReceipt(JSON.stringify({kind:"Surface",seed,construction:document.source.parameters.construction}));}}
      onOpenImplicit={document=>setReceipt(JSON.stringify({kind:"Implicit",seed:atlasImplicitEditorSeed(document)}))}/>
    <output aria-label="Launch receipt">{receipt}</output>
  </main>;
}
createRoot(document.getElementById("root")!).render(<Fixture/>);
