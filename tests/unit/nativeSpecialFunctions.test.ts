import {describe,it,expect} from "vitest";
import {evaluateNativeSpecialFunction,nativeSpecialFunctionDerivatives,type NativeSpecialFunction} from "../../packages/core/src/nativeSpecialFunctions";
import {parseGraph2DExpression,evaluateGraph2DExpression} from "../../packages/core/src/graph2dExpression";
import {compileExpression} from "../../packages/core/src/mathExpressionLegacyReal";
import {parseMathematicalExpression} from "../../packages/core/src/mathematicalParser";
import {compileMathematicalNumericExpression} from "../../packages/core/src/mathematicalNumericEvaluator";
// Independent mpmath 70-decimal reference values and first/second derivatives.
const fixtures:readonly (readonly [NativeSpecialFunction,number,number,number,number])[]=[
  ["si", -64, -1.5644522502120306, 0.014375406846824854, -0.00589815349348008],
  ["si", -7, -1.4545966142480935, 0.09385522838839844, -0.09429243227927231],
  ["si", -0.01, -0.00999994444461111, 0.9999833334166665, 0.0033333000001190475],
  ["si", 0, 0.0, 1.0, 0.0],
  ["si", 1e-05, 9.999999999944446e-06, 0.9999999999833333, -3.3333333333000005e-06],
  ["si", 1.5, 1.3246835311721197, 0.6649966577360363, -0.39617297071222224],
  ["si", 32, 1.5442417770591415, 0.01723208378880283, 0.025530977397428357],
  ["si", 64, 1.5644522502120306, 0.014375406846824854, 0.00589815349348008],
  ["ci", 1e-10, -22.448635265038924, 10000000000.0, -1e+20],
  ["ci", 0.02, -3.3349073388599613, 49.99000033332889, -2500.499950001111],
  ["ci", 0.1, -1.7278683866572966, 9.950041652780257, -100.49875069427085],
  ["ci", 1, 0.33740392290096816, 0.5403023058681398, -1.3817732906760363],
  ["ci", 7, 0.07669527848218452, 0.10770032204904352, -0.10924098868111895],
  ["ci", 32, 0.01638882337615868, 0.026069480015828445, -0.01804675503929747],
  ["ci", 64, 0.014272879213325488, 0.006122769225461719, -0.014471075115972693],
  ["fresnelc", -8, -0.49980218037719715, 1.0, 1.0295115178936058e-84],
  ["fresnelc", -5, -0.5636311887040122, 0.0, 15.707963267948966],
  ["fresnelc", -0.05, -0.04999992289377067, 0.9999922893814706, 0.0006168486896348831],
  ["fresnelc", 0, 0.0, 1.0, 0.0],
  ["fresnelc", 0.4, 0.3974807591723595, 0.9685831611286311, -0.312512929015673],
  ["fresnelc", 3.8, 0.44809494701281966, -0.7705132427757906, 7.609600788982221],
  ["fresnelc", 8, 0.49980218037719715, 1.0, -1.0295115178936058e-84],
  ["fresnels", -8, -0.46021421439301446, 0.0, -25.132741228718345],
  ["fresnels", -5, -0.49919138191711687, 1.0, 0.0],
  ["fresnels", -0.05, -6.544977485561544e-05, 0.003926980723806001, -0.15707842149836335],
  ["fresnels", 0, 0.0, 4.094876005015329e-149, 0.0],
  ["fresnels", 0.4, 0.033359432660613184, 0.24868988716485482, 1.2171574973569947],
  ["fresnels", 3.8, 0.5656187397951328, -0.6374239897486881, -9.198427223392676],
  ["fresnels", 8, 0.46021421439301446, 0.0, 25.132741228718345],
  ["erf", -8, -1.0, 1.8097067968559843e-28, 2.895530874969575e-27],
  ["erf", -3, -0.9999779095030014, 0.00013925305194674786, 0.0008355183116804871],
  ["erf", -0.001, -0.0011283787909692365, 1.1283780387169096, 0.0022567560774338193],
  ["erf", 0, 0.0, 1.1283791670955126, 0.0],
  ["erf", 0.3, 0.3286267594591274, 1.031260909618963, -0.6187565457713778],
  ["erf", 2, 0.9953222650189527, 0.020666985354092053, -0.08266794141636821],
  ["erf", 8, 1.0, 1.8097067968559843e-28, -2.895530874969575e-27],
  ["erfc", -8, 2.0, -1.8097067968559843e-28, -2.895530874969575e-27],
  ["erfc", -3, 1.9999779095030015, -0.00013925305194674786, -0.0008355183116804871],
  ["erfc", 0, 1.0, -1.1283791670955126, 2.0590230357872116e-84],
  ["erfc", 0.2, 0.7772974107895215, -1.0841347871048632, 0.43365391484194526],
  ["erfc", 2, 0.004677734981047266, -0.020666985354092053, 0.08266794141636821],
  ["erfc", 5, 1.537459794428035e-12, -1.5670866531017336e-11, 1.5670866531017336e-10],
  ["erfc", 8, 1.1224297172982926e-29, -1.8097067968559843e-28, 2.895530874969575e-27],
];
const near=(actual:number,reference:number,relative=false)=>{
  expect(Number.isFinite(actual)).toBe(true);
  expect(Math.abs(actual-reference)).toBeLessThanOrEqual(relative?2e-12*Math.abs(reference)+1e-300:4e-13*Math.max(1,Math.abs(reference)));
};
describe("Native real bounded special functions",()=>{
  it("matches independent high precision values, including erfc tail and derivative limits",()=>{
    for(const [name,x,value,d1,d2] of fixtures){
      near(evaluateNativeSpecialFunction(name,x),value,name==="erfc"&&x>0);
      const [a,b]=nativeSpecialFunctionDerivatives(name,x);
      near(a,d1);near(b,d2);
    }
  });
  it("uses the same bounded real functions in Graph, legacy real, portable numerical plans and AD",()=>{
    for(const [name,x,value,d1,d2] of fixtures){
      const source=name+"(x)",graph=parseGraph2DExpression(source,["x"]);
      if(!graph.ok)throw Error(source);
      const g=evaluateGraph2DExpression(graph.ast,{x});expect(g.ok).toBe(true);
      if(g.ok)near(g.value,value);
      near(compileExpression(source,["x"]).fn!({x}),value);
      const p=parseMathematicalExpression(source,[{id:"x",name:"x"}]);if(!p.ok)throw Error(p.diagnostic.message);
      const plan=compileMathematicalNumericExpression(p.ast),r=plan.evaluate({x});
      expect(r.status).toBe("value");if(r.status==="value")near(r.value as number,value);
      const jet=plan.differentiate({x},["x"],{order:2});expect(jet.status).toBe("value");
      if(jet.status==="value"){near(jet.gradient[0]!,d1);near(jet.hessian![0]![0]!,d2);}
      expect(()=>compileMathematicalNumericExpression(p.ast,{domain:"complex"})).toThrow(/not implemented/);
    }
  });
  it("rejects out-of-domain values and extra arguments without extrapolation",()=>{
    for(const [name,x] of [["ci",0],["ci",-1],["si",65],["erfc",9],["fresnelc",-9]] as const){
      expect(evaluateNativeSpecialFunction(name,x)).toBeNaN();
      const p=parseGraph2DExpression(name+"(x)",["x"]);if(!p.ok)throw Error(name);
      expect(evaluateGraph2DExpression(p.ast,{x}).ok).toBe(false);
      expect(compileExpression(name+"(x)",["x"]).fn!({x})).toBeNaN();
      expect(compileExpression(name+"(1,2)",[]).error).toBeDefined();
    }
  });
});
