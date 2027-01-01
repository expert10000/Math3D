import {test} from "@playwright/test";
import {counts,measureNativePair} from "./comparisonReceipt";

for(const count of counts){
  test("native pair at "+count+" triangles per pane",async({page,browser,baseURL},info)=>{
    await measureNativePair({
      page,baseURL:baseURL!,count,variant:process.env.MATH3D_COMPARISON_VARIANT ?? "",host:"chromium",info,
      async readGpu(){
        const session=await browser.newBrowserCDPSession();
        try {
          const {gpu}=await session.send("SystemInfo.getInfo");
          return {devices:gpu.devices,featureStatus:gpu.featureStatus};
        } finally {await session.detach();}
      },
    });
  });
}
