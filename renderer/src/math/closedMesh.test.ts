import { describe, expect, it } from "vitest";
import { closedMeshVolume, exampleBox, inspectShell, qualifyClosedMeshVolume, runLanguageCommand } from "@math3d/core";
import { runMeshStudy } from "../studies/meshStudyModel";
describe("closed triangular shell", () => {
  it("MK-N147/148 detects boundary, bad winding, non-manifold and invalid indices", () => {
    const b = exampleBox();
    expect(inspectShell(b).volume).toBe(24);
    expect(inspectShell({...b, indices:b.indices.slice(3)}).volume).toBeNull();
    const reverse = b.indices.map((_, i, a) => i%3===0?a[i]:i%3===1?a[i+1]:a[i-1]);
    expect(inspectShell({...b,indices:reverse}).volume).toBeNull();
    expect(inspectShell({...b,indices:[...b.indices,...b.indices.slice(0,3)]}).issues.some(x=>x.reason==="non-manifold")).toBe(true);
    const wrong = [...b.indices]; [wrong[1],wrong[2]]=[wrong[2],wrong[1]];
    expect(inspectShell({...b,indices:wrong}).issues.some(x=>x.reason==="winding")).toBe(true);
    expect(()=>inspectShell({...b,indices:[100,0,1]})).toThrow();
  });
  it("MK-N149 compares independent integrals and preserves translation and rotation", () => {
    const b = exampleBox(), shift = [1e6,-2e6,3e6];
    const moved = {indices:b.indices,positions:b.positions.map((_,i,a)=>{
      const j=i-i%3; return [-a[j+1],a[j],a[j+2]][i%3]+shift[i%3];
    })};
    for (const mesh of [b,moved]) {
      const r = closedMeshVolume(mesh,[0,0,1],32);
      expect(r.shell.volume).toBeCloseTo(24,9);
      expect(r.volume).toBeCloseTo(24,9);
      expect(r.difference).toBeCloseTo(0,9);
    }
    const a=closedMeshVolume(moved,[1,1,1],64);
    expect(a.volume).not.toBeNull();
    expect(a.relativeDifference!).toBeLessThan(.005);
    expect(a.rows[0].lower).toBe(a.min);
    expect(a.rows.at(-1)?.upper).toBe(a.max);
    expect(closedMeshVolume({...b,indices:b.indices.slice(3)},[0,0,1],32).rows).toEqual([]);
    expect(()=>closedMeshVolume(b,[0,0,0],32)).toThrow();
    expect(()=>closedMeshVolume(b,[0,0,1],32,AbortSignal.abort())).toThrow();
  });
  it("MK-N150 exposes the zero-based mesh command", () => {
    const b=exampleBox();
    const cmd=`M3DClosedMeshVolume[{${b.positions}},{${b.indices}},{0,0,1},32]`;
    expect(runLanguageCommand(cmd)).toMatchObject({kind:"Scientific",data:{shell:{volume:24},volume:24}});
  });
  it.each([true, false])("shares Guided and native qualification with a closed source of %s", closed => {
    const box = exampleBox();
    const indices = closed ? box.indices : box.indices.slice(3);
    const source = { label: "Indexed source", positions: Float32Array.from(box.positions), indices: Uint32Array.from(indices) };
    const guided = runMeshStudy({ stage: "volume", source, axis: "z", slabs: 16 });
    if (guided.stage !== "volume") throw Error("Missing Guided section result");
    const native = runLanguageCommand(`M3DClosedMeshVolume[{${box.positions}},{${indices}},{0,0,1},16]`);
    expect(native).toMatchObject({ kind: "Scientific", data: guided.volume, evidence: {
      method: guided.volume.method, qualification: qualifyClosedMeshVolume(guided.volume),
    } });
    expect(qualifyClosedMeshVolume(guided.volume)).toMatchObject({ requestedSlabs: 16,
      resolvedSlabs: closed ? 16 : 0, midpointStatus: closed ? "numerical" : "withheld", selfIntersectionsChecked: false,
    });
  });
});
