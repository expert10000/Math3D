import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {describe,expect,it} from "vitest";
import {parseMathematicalExpression,prepareMathematicalParametricMap} from "@math3d/core";
import {NativeSurfaceCurvatureComparisonPanel} from "./NativeSurfaceCurvatureComparisonPanel";
import {MathematicalSurfaceMetricInspector} from "./MathematicalSurfaceMetricInspector";

const makePlan=()=>{
  const axes=["u","v"].map(id=>({id,min:-1,max:1,includeMin:true,includeMax:true,periodic:false}));
  const components=["u","v","u^2-v^2"].map(expression=>{
    const p=parseMathematicalExpression(expression,axes.map(a=>({id:a.id,name:a.id})));
    if(!p.ok)throw Error("Invalid fixture");return p.ast;
  });
  return prepareMathematicalParametricMap({axes,components});
};
describe("MK-D03 native curvature and mesh comparison inspector",()=>{
  it("renders explicit comparison and refinement actions without precomputing a mesh",()=>{
    const html=renderToStaticMarkup(<NativeSurfaceCurvatureComparisonPanel plan={makePlan()} method="automatic" orientationSign={1}/>);
    expect(html).toContain("Compare mesh");expect(html).toContain("Refinement study");
    expect(html).not.toContain('data-testid="native-curvature-comparison-result"');
  });
  it("adds qualified native shape and principal directions to the D02 inspector",()=>{
    const plan=makePlan(),d=plan.evaluate([0,0],{method:"automatic"});
    const html=renderToStaticMarkup(<MathematicalSurfaceMetricInspector differential={d} axes={["u","v"]} plan={plan}/>);
    expect(html).toContain('data-testid="native-surface-curvature-result" data-status="value"');
    expect(html).toContain('aria-label="Shape operator"');expect(html).toContain("Principal directions:");
    expect(html).toContain('data-testid="native-surface-curvature-comparison"');
  });
});
