import {test,expect} from "@playwright/test";
test("recovers a multi-megabyte historical mesh after reload and verifies portable bytes",async({page})=>{
  const url="/tests/comparison-recovery.html";
  await page.route("**"+url,route=>route.fulfill({contentType:"text/html",body:"<!doctype html><title>Repair archive recovery</title>"}));
  await page.goto(url);
  const manifest=await page.evaluate(async()=>{
    const {meshFingerprint}=await import("/src/studies/meshHandoff.ts");
    const {repairArchiveBytes,storeRepairArchive}=await import("/src/studies/repairArchive.ts");
    const faces=96_000;
    const positions=new Float32Array(faces*9);
    for(let i=0;i<faces;i++)positions.set([i,0,0,i+1,0,0,i,1,0],9*i);
    const mesh={positions,indices:null,label:"Historical archive fixture",source:{kind:"detachedMesh"} as const};
    const bytes=repairArchiveBytes(mesh);
    return {ref:await storeRepairArchive(bytes),fingerprint:meshFingerprint(mesh),face:faces-1};
  });
  expect(manifest.ref.byteLength).toBeGreaterThan(1_500_000);
  await page.reload();
  const result=await page.evaluate(async({ref,fingerprint,face})=>{
    const {loadRepairArchive,recoverRepairArchive,repairArchiveBytes}=await import("/src/studies/repairArchive.ts");
    const mesh=await loadRepairArchive(ref,fingerprint,face);
    const exported=repairArchiveBytes(mesh);
    const imported=recoverRepairArchive(exported,fingerprint,face,ref);
    exported[exported.length-1]^=1;
    let refused=false;
    try{recoverRepairArchive(exported,fingerprint,face,ref);}catch{refused=true;}
    return {triangleCount:imported.positions.length/9,refused,tail:[...imported.positions.slice(-9)]};
  },manifest);
  expect(result).toEqual({triangleCount:96000,refused:true,tail:[95999,0,0,96000,0,0,95999,1,0]});
});
