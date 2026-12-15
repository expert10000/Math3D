import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {describe,expect,it} from "vitest";
import {parseMathematicalExpression,prepareMathematicalParametricMap} from "@math3d/core";
import {MathematicalSurfaceMetricInspector} from "./MathematicalSurfaceMetricInspector";

const differential=(functions:string[])=>{
  const axes=["u","v"].map(id=>({id,min:-1,max:1,includeMin:true,includeMax:true,periodic:false}));
  const components=functions.map(expression=>{const parsed=parseMathematicalExpression(expression,axes.map(a=>({id:a.id,name:a.id})));
    if(!parsed.ok)throw Error("Invalid test formula");return parsed.ast;});
  return prepareMathematicalParametricMap({axes,components}).evaluate([0,0],{method:"automatic"});
};
describe("MK-D02 surface metric inspector",()=>{
  it("renders metric, inverse, oriented normal and pointwise direction measurements",()=>{
    const html=renderToStaticMarkup(<MathematicalSurfaceMetricInspector differential={differential(["u+v","v","0"])} axes={["u","v"]} sourceOrientationSign={-1}/>);
    expect(html).toContain('data-status="value"');expect(html).toContain('aria-label="Metric tensor"');
    expect(html).toContain('aria-label="Inverse metric"');expect(html).toContain("Second fundamental form II");
    expect(html).toContain("Source cross-product sign: −1");expect(html).toContain("Local tangent directions");
  });
  it("shows a singular metric without supplying a normal, inverse or angle controls",()=>{
    const html=renderToStaticMarkup(<MathematicalSurfaceMetricInspector differential={differential(["u+v","0","0"])} axes={["u","v"]}/>);
    expect(html).toContain('data-status="degenerate"');expect(html).toContain("Unit normal and tangent frame withheld.");
    expect(html).toContain("Inverse withheld: not-regular");expect(html).not.toContain('aria-label="Inverse metric"');
    expect(html).not.toContain("Local tangent directions");
  });
});
