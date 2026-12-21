import {describe,it,expect} from "vitest";
import {classifyTrianglePair,diagnoseMeshGeometry,combineIndexedMeshes,exampleBox,runLanguageCommand,type Triangle} from "@math3d/core";
const a:Triangle=[[0,0,0],[1,0,0],[0,1,0]];
const t=(p:number[][])=>p as Triangle;
describe("MK-N155–158 bounded geometric triangle diagnostics",()=>{
  it("distinguishes proper crossing, coplanar overlap, contact, separation and near-plane uncertainty",()=>{
    expect(classifyTrianglePair(a,t([[.25,.25,-1],[.25,.25,1],[.25,.8,0]]))).toBe("crossing");
    expect(classifyTrianglePair(a,t([[.1,.1,0],[.8,.1,0],[.1,.8,0]]))).toBe("coplanar-overlap");
    expect(classifyTrianglePair(a,t([[1,0,0],[2,0,0],[1,1,0]]))).toBe("contact");
    expect(classifyTrianglePair(a,t([[2,0,0],[3,0,0],[2,1,0]]))).toBe("separated");
    expect(classifyTrianglePair(a,t([[.25,.25,1.1e-10],[.25,0,-1],[.25,.5,-1]]))).toBe("unresolved");
    expect(classifyTrianglePair(a,t([[0,0,1e-12],[1,0,1e-12],[0,1,1e-12]]))).toBe("unresolved");
    expect(classifyTrianglePair(a,t([[0,0,0],[0,0,0],[1,0,0]]))).toBe("unresolved");
  });
  it("clean box is complete with explicit adjacent exclusions and per-component volume",()=>{
    const r=diagnoseMeshGeometry(exampleBox());
    expect(r.complete).toBe(true);expect(r.issueCount).toBe(0);
    expect(r.excludedAdjacency).toBeGreaterThan(0);
    expect(r.unvisitedPairs).toBe(0);
    expect(r.components).toHaveLength(1);
    expect(r.components[0]).toMatchObject({faceCount:12,orientation:"outward",boundaryEdges:0,signedVolume:24});
    expect(r.pruned+r.excludedAdjacency+r.candidatePairs).toBe(r.totalPairs);
  });
  it("keeps disjoint components separate; flags overlapping and touching shells",()=>{
    const box=exampleBox();
    const separate=diagnoseMeshGeometry(combineIndexedMeshes(box,box,[4,0,0]));
    expect(separate.components.map(c=>c.faceCount)).toEqual([12,12]);expect(separate.issueCount).toBe(0);
    const overlap=diagnoseMeshGeometry(combineIndexedMeshes(box,box,[1,.5,1]));
    expect(overlap.counts.crossing).toBeGreaterThan(0);
    expect(overlap.issues.some(i=>i.componentA!==i.componentB)).toBe(true);
    const touch=diagnoseMeshGeometry(combineIndexedMeshes(box,box,[2,0,0]));
    expect(touch.counts["coplanar-overlap"]).toBeGreaterThan(0);
    expect(touch.components.every(c=>c.orientation==="outward")).toBe(true);
  });
  it("stable issue IDs, translation and scaling, degenerate and partial search",()=>{
    const mesh=combineIndexedMeshes(exampleBox(),exampleBox(),[1,.5,1]),r=diagnoseMeshGeometry(mesh);
    expect(diagnoseMeshGeometry(mesh)).toEqual(r);
    const moved={...mesh,positions:mesh.positions.map(v=>v*1024+1e6)};
    expect(diagnoseMeshGeometry(moved).issues).toEqual(r.issues);
    const partial=diagnoseMeshGeometry(mesh,1);
    expect(partial.complete).toBe(false);expect(partial.examined).toBe(1);expect(partial.unvisitedPairs).toBeGreaterThan(0);
    expect(()=>diagnoseMeshGeometry(mesh,0)).toThrow("budget");
    expect(()=>diagnoseMeshGeometry(mesh,100,AbortSignal.abort())).toThrow();
    const degenerate=diagnoseMeshGeometry({positions:[0,0,0,1,0,0,2,0,0],indices:[0,1,2]});
    expect(degenerate.degenerateFaces).toEqual([0]);expect(degenerate.components[0].orientation).toBe("unresolved");
  });
  it("issue row cap cannot masquerade as zero findings; deterministic counts",()=>{
    const positions:number[]=[],indices:number[]=[];
    for(let i=0;i<46;i++){positions.push(0,0,0,1,0,0,0,1,0);indices.push(3*i,3*i+1,3*i+2);}
    const report=diagnoseMeshGeometry({positions,indices});
    expect(report.issueCount).toBe(1035);expect(report.counts["coplanar-overlap"]).toBe(1035);
    expect(report.truncated).toBe(true);expect(report.issues).toHaveLength(1000);
  });
});

it("native command and typed result match direct bounded diagnostics",()=>{const b=exampleBox();const r=runLanguageCommand(`M3DMeshGeometry[{${b.positions}},{${b.indices}},10000]`);expect(r).toMatchObject({kind:"Scientific",data:diagnoseMeshGeometry(b,10000)});});

it("preserves finite normalization at subnormal mesh scale",()=>{const s=Number.MIN_VALUE,report=diagnoseMeshGeometry({positions:[0,0,0,s,0,0,0,s,0],indices:[0,1,2]});expect(report.complete).toBe(true);expect(report.degenerateFaces).toEqual([]);expect(report.components[0].orientation).toBe("unresolved");});
