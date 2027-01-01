import {test} from "@playwright/test";
import {launchRepoElectron} from "./helpers/electronLauncher";
import {resizeSurfaceAppWindow} from "./helpers/surfaceAppHarness";
import {counts,measureNativePair} from "../../renderer/tests/comparison-browser/comparisonReceipt";

test.skip(process.env.MATH3D_COMPARISON_HOST!=="electron","Opt in to the local desktop benchmark");

for(const count of counts){
  test("desktop native pair at "+count+" triangles per pane",async({baseURL},info)=>{
    const profileDir=info.outputPath("profile");
    const v8Mode=process.env.MATH3D_V8_MODE ?? "default";
    const flags=["--force-device-scale-factor=1","--enable-precise-memory-info"];
    if(process.env.MATH3D_COMPARISON_NVIDIA==="1"){
      flags.push("--use-angle=d3d11","--force_high_performance_gpu");
    }
    const app=await launchRepoElectron({
      args:process.env.MATH3D_PACKAGED_APP_EXE?flags:[...flags,"."],
      env:{...process.env,MATH3D_GPU_MODE:"hardware",MATH3D_V8_MODE:v8Mode,MATH3D_E2E_PROFILE_ROOT:profileDir},
    });
    try {
      const page=await app.firstWindow();
      await resizeSurfaceAppWindow({app,page,profileDir},1440,900);
      await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0]?.focus());
      await page.bringToFront();
      await measureNativePair({
        page,baseURL:baseURL!,count,variant:process.env.MATH3D_COMPARISON_VARIANT ?? "",host:"electron",info,
        readGpu:()=>app.evaluate(async({app})=>({
          featureStatus:app.getGPUFeatureStatus(),
          gpuInfo:await app.getGPUInfo("complete"),
          v8Mode:process.env.MATH3D_V8_MODE,
        })),
      });
    } finally {await app.close();}
  });
}
