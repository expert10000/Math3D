import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {describe,expect,it} from "vitest";
import {NativeCartesianFieldInspector} from "./NativeCartesianFieldInspector";

describe("MK-D04 native Cartesian inspector",()=>{
  it("is opt-in and does not prepare or evaluate a committed field when closed",()=>{
    let calls=0;
    const html=renderToStaticMarkup(<NativeCartesianFieldInspector prepare={()=>{calls++;return {status:"unsupported",reason:"fixture"};}}/>);
    expect(html).toContain("Native Cartesian field analysis (MK-D04)");
    expect(html).not.toContain("Analyze point with native AD");
    expect(calls).toBe(0);
  });
});
