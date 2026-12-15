import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {describe,expect,it} from "vitest";
import {ParametricDifferentialInspector} from "./ParametricDifferentialInspector";

describe("MK-D01 opt-in inspector",()=>{
  it("renders a closed inspector without preparing or evaluating a source",()=>{
    let calls=0;
    const html=renderToStaticMarkup(<ParametricDifferentialInspector prepare={()=>{calls++;return {status:"unsupported",reason:"Fixture"};}}/>);
    expect(html).toContain("Shared parametric derivatives");
    expect(html).not.toContain("parametric-differential-result");
    expect(calls).toBe(0);
  });
});
