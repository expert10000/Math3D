import {defineConfig} from "@playwright/test";
export default defineConfig({
  testDir:"./tests/kernel-web",timeout:120000,expect:{timeout:20000},workers:1,retries:0,
  use:{baseURL:"http://127.0.0.1:4173",browserName:"chromium",viewport:{width:1440,height:900},trace:"retain-on-failure"},
  webServer:{command:"npm --prefix renderer run preview:web",url:"http://127.0.0.1:4173",timeout:60000},
});
