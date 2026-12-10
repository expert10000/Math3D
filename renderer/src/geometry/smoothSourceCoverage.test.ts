import {describe,it,expect} from "vitest";
import {smoothPathCoveredByMesh} from "./smoothSourceCoverage";
import {getGeometryExactSurfacePreset} from "./exactSurfaceAnalysis";
type UV=[number,number];
describe("smooth-source represented-region checks",()=>{
  it("rejects shortcuts across holes while accepting a route along their boundary",()=>{
    const d={...getGeometryExactSurfacePreset("plane"),domain:{u:{min:-1,max:1,periodic:false,seam:"none" as const},v:{min:-1,max:1,periodic:false,seam:"none" as const}}};
    const uv:UV[]=[[-1,-1],[1,-1],[1,1],[-1,1],[-.25,-.25],[.25,-.25],[.25,.25],[-.25,.25]],indices=[0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];
    expect(smoothPathCoveredByMesh([[-.75,0],[.75,0]],d,uv,indices)).toBe(false);
    expect(smoothPathCoveredByMesh([[-.75,0],[-.25,.25],[.25,.25],[.75,0]],d,uv,indices)).toBe(true);
    expect(smoothPathCoveredByMesh([[-.75,0],[.75,0]],{...d,trims:[{id:"trim",description:"not executable"}]},uv,indices)).toBe(false);
  });
  it("withholds polar faces whose inverse longitude is ambiguous",()=>{
    const d=getGeometryExactSurfacePreset("sphere");
    expect(smoothPathCoveredByMesh([[.3,.1],[.5,.15]],d,[[0,0],[0,.2],[2,.2]],[0,1,2])).toBe(false);
    expect(smoothPathCoveredByMesh([[.05,.5],[.1,.55]],d,[[0,.3],[0,.6],[.3,.6]],[0,1,2])).toBe(true);
  });
  it("checks seam-crossing segments using the represented periodic faces",()=>{
    const d=getGeometryExactSurfacePreset("torus"),t=2*Math.PI,uv:UV[]=[[t-.1,.2],[t-.1,.4],[0,.2],[0,.4],[.1,.2],[.1,.4]],indices=[0,2,3,0,3,1,2,4,5,2,5,3];
    expect(smoothPathCoveredByMesh([[t-.05,.3],[.05,.3]],d,uv,indices)).toBe(true);
    expect(smoothPathCoveredByMesh([[t-.05,.6],[.05,.6]],d,uv,indices)).toBe(false);
  });
});
