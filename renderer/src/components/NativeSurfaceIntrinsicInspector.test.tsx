import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {describe,expect,it} from "vitest";
import {parseMathematicalExpression,prepareMathematicalParametricMap} from "@math3d/core";
import {NativeSurfaceIntrinsicInspector} from "./NativeSurfaceIntrinsicInspector";
import {MathematicalSurfaceMetricInspector} from "./MathematicalSurfaceMetricInspector";

describe("MK-D05 native surface intrinsic inspector",()=>{
  it("integrates as lazy controls in the D02 surface metric inspector without computing a path",()=>{
    const axes=["u","v"].map(id=>({id,min:-2,max:2,includeMin:true,includeMax:true,periodic:false}));
    const components=["u","v","0"].map(expression=>{const p=parseMathematicalExpression(expression,axes.map(a=>({id:a.id,name:a.id})));
      if(!p.ok)throw Error("Invalid fixture");return p.ast;});
    const plan=prepareMathematicalParametricMap({axes,components}),differential=plan.evaluate([0,0],{method:"automatic"});
    const html=renderToStaticMarkup(<MathematicalSurfaceMetricInspector differential={differential} axes={["u","v"]} plan={plan}/>);
    expect(html).toContain('data-testid="native-surface-intrinsic-inspector"');
    expect(html).toContain("Intrinsic differential operators (MK-D05)");
    expect(renderToStaticMarkup(<NativeSurfaceIntrinsicInspector differential={differential} plan={plan}/>)).not.toContain("Integrate geodesic");
    expect(html).not.toContain('data-testid="native-geodesic-result"');
  });
});
