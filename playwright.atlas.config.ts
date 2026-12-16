import {defineConfig} from "@playwright/test";
export default defineConfig({
  testDir:"./renderer/tests/atlas-browser",workers:1,timeout:60000,
  use:{baseURL:"http://127.0.0.1:4217",browserName:"chromium",viewport:{width:1280,height:900}},
  webServer:{command:"npm --prefix renderer run dev -- --host 127.0.0.1 --port 4217 --strictPort",url:"http://127.0.0.1:4217/tests/atlas-browser/fixture.html",reuseExistingServer:false,timeout:60000},
});
