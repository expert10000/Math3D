import { it, expect } from "vitest";
import { closedMeshVolume, exampleBox } from "@math3d/core";
import { closedMeshBytes, readClosedMeshBytes, saveClosedMesh, replayClosedMesh, parseClosedMesh } from "./closedMeshArchive";
it("GUX-61–64 round trips byte-identical mesh, settings and regenerated result",()=>{
  const mesh=exampleBox(); mesh.positions[0]=-0;
  expect(Object.is(readClosedMeshBytes(closedMeshBytes(mesh)).positions[0],-0)).toBe(true);
  const view={mesh,report:closedMeshVolume(mesh,[0,0,1],16),index:5,metric:"cumulative" as const};
  const raw=saveClosedMesh(view);
  expect(saveClosedMesh(replayClosedMesh(raw))).toBe(raw);
  expect(()=>replayClosedMesh(raw,exampleBox())).toThrow("live mesh");
  const changed=JSON.parse(raw); changed.report.rows[0].area=12;
  expect(()=>replayClosedMesh(JSON.stringify(changed))).toThrow("measurements differ");
  const bad=JSON.parse(raw); bad.mesh.bytes=(bad.mesh.bytes[0]==="A"?"B":"A")+bad.mesh.bytes.slice(1);
  expect(()=>replayClosedMesh(JSON.stringify(bad))).toThrow("checksum");
  expect(()=>parseClosedMesh('{"positions":[],"indices":[]}')).toThrow();
  expect(parseClosedMesh(JSON.stringify(exampleBox()))).toEqual(exampleBox());
});
