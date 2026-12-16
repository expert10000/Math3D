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
  ["elliptick", -4, 1.0094529099892116, 0.0603020242087607, 0.01451774951907717],
  ["elliptick", -0.01, 1.5668912730681963, 0.38832677138068855, 0.43272163774784567],
  ["elliptick", 0, 1.5707963267948966, 0.39269908169872414, 0.44178646691106466],
  ["elliptick", 0.4, 1.7775193714912534, 0.6935010750055839, 1.2736651161320691],
  ["elliptick", 0.9, 2.5780921133481733, 4.7053640076069785, 48.98682482691808],
  ["elliptick", 0.98, 3.3541414456991596, 24.528359441754855, 1244.1714502810933],
  ["elliptice", -4, 2.63518358159563, -0.2032163339508023, -0.0178642887177552],
  ["elliptice", -0.01, 1.5747159850169885, -0.39123559743960273, -0.1454413029457087],
  ["elliptice", 0, 1.5707963267948966, -0.39269908169872414, -0.14726215563702155],
  ["elliptice", 0.4, 1.3993921388974322, -0.4726590407422763, -0.27605254282913444],
  ["elliptice", 0.9, 1.1047747327040733, -0.8185096559133889, -2.159363528718661],
  ["elliptice", 0.98, 1.0285945190307744, -1.1865035340144823, -11.909110157010394],
  ["besselj0", -24, -0.056230274166859266, -0.15403806518312121, 0.04981202145089588],
  ["besselj0", -8, 0.1716508071375539, 0.23463634685391463, -0.14232126378081458],
  ["besselj0", -0.25, 0.9844359292958527, 0.12402597732272692, -0.488332020004945],
  ["besselj0", 0, 1.0, 0.0, -0.5],
  ["besselj0", 0.125, 0.9960975630419852, -0.062378009134494684, -0.49707348996602774],
  ["besselj0", 3, -0.26005195490193345, -0.3390589585259365, 0.37307160774391224],
  ["besselj0", 14, 0.17107347611045867, -0.13337515469879324, -0.16154667934625913],
  ["besselj0", 24, -0.056230274166859266, 0.15403806518312121, 0.04981202145089588],
  ["besselj1", -24, 0.15403806518312121, -0.04981202145089588, -0.15584613888041007],
  ["besselj1", -8, -0.23463634685391463, 0.14232126378081458, 0.24876031190692402],
  ["besselj1", -0.25, -0.12402597732272692, 0.488332020004945, 0.09293842017887621],
  ["besselj1", 0, 0.0, 0.5, 0.0],
  ["besselj1", 0.125, 0.062378009134494684, 0.49707348996602774, -0.04677334425505714],
  ["besselj1", 3, 0.3390589585259365, -0.37307160774391224, -0.17702853833063945],
  ["besselj1", 14, 0.13337515469879324, 0.16154667934625913, -0.14423371774036894],
  ["besselj1", 24, -0.15403806518312121, -0.04981202145089588, 0.15584613888041007],
  ["besseli0", -24, 2168619088.2413764, -2122947893.2873137, 2080162926.0210717],
  ["besseli0", -8, 427.5641157218048, -399.8731367825601, 377.57997362398476],
  ["besseli0", -0.25, 1.015686141223608, -0.12597910894546793, 0.5117697054417362],
  ["besseli0", 0, 1.0, 0.0, 0.5],
  ["besseli0", 0.125, 1.0039100663533544, 0.06262214981123483, 0.5029328678634759],
  ["besseli0", 3, 4.8807925858650245, 3.9533702174026093, 3.5630025133974876],
  ["besseli0", 14, 129418.56270064856, 124707.25914906985, 120510.90133285786],
  ["besseli0", 24, 2168619088.2413764, 2122947893.2873137, 2080162926.0210717],
  ["besseli1", -24, -2122947893.2873137, 2080162926.0210717, -2039960111.4622817],
  ["besseli1", -8, -399.8731367825601, 377.57997362398476, -358.9236578417895],
  ["besseli1", -0.25, -0.12597910894546793, 0.5117697054417362, -0.09456603030600987],
  ["besseli1", 0, 0.0, 0.5, 0.0],
  ["besseli1", 0.125, 0.06262214981123483, 0.5029328678634759, 0.0469767948224566],
  ["besseli1", 3, 3.9533702174026093, 3.5630025133974876, 3.204966070425959],
  ["besseli1", 14, 124707.25914906985, 120510.90133285786, 116735.59915156507],
  ["besseli1", 24, 2122947893.2873137, 2080162926.0210717, 2039960111.4622817],
  ["airyai", -5, 0.35076100902411433, 0.32719281855444315, -1.7538050451205716],
  ["airyai", -3, -0.37881429367765806, 0.3145837692165988, 1.1364428810329743],
  ["airyai", -0.25, 0.41872461427545293, -0.24638918992017597, -0.10468115356886323],
  ["airyai", 0, 0.3550280538878172, -0.2588194037928068, 0.0],
  ["airyai", 0.25, 0.2911639543485452, -0.24906211200489714, 0.0727909885871363],
  ["airyai", 2, 0.03492413042327438, -0.05309038443365363, 0.06984826084654876],
  ["airyai", 4, 0.0009515638512048018, -0.001958640950204179, 0.0038062554048192074],
  ["airybi", -5, -0.13836913490160058, 0.7784117730018992, 0.6918456745080029],
  ["airybi", -3, -0.19828962637492653, -0.6756112226852585, 0.5948688791247796],
  ["airybi", -0.25, 0.5013998734692334, 0.4651514883371537, -0.12534996836730836],
  ["airybi", 0, 0.6149266274460007, 0.4482883573538264, 3.141819817790545e-89],
  ["airybi", 0.25, 0.728746903936215, 0.4698611937679594, 0.18218672598405375],
  ["airybi", 2, 3.2980949999782148, 4.10068204993289, 6.5961899999564295],
  ["airybi", 4, 83.84707140846814, 161.9266835046134, 335.38828563387256],
  ["gamma", 0.125, 7.533941598797612, -63.19841382721321, 1022.7698093504381],
  ["gamma", 0.5, 1.772453850905516, -3.480230906913262, 15.580177442406253],
  ["gamma", 1, 1.0, -0.5772156649015329, 1.978111990655945],
  ["gamma", 1.4616, 0.885603194853648, -2.7547795469510787e-05, 0.8569988425925349],
  ["gamma", 2, 1.0, 0.42278433509846713, 0.8236806608528794],
  ["gamma", 5, 24.0, 36.146824042363214, 59.753121285589394],
  ["gamma", 16, 1307674368000.0, 3584352871800.1885, 9909095862484.885],
  ["gamma", 32, 8.222838654177922e+33, 2.8369036181738407e+34, 9.81350331610499e+34],
  ["loggamma", 0.125, 2.0194183575537963, -8.388492663295855, 65.38813344498803],
  ["loggamma", 0.5, 0.5723649429247001, -1.9635100260214235, 4.934802200544679],
  ["loggamma", 1, 0.0, -0.5772156649015329, 1.6449340668482264],
  ["loggamma", 1.4616, -0.12148629003589732, -3.110625123034165e-05, 0.9677007114650835],
  ["loggamma", 2, 0.0, 0.42278433509846713, 0.6449340668482264],
  ["loggamma", 5, 3.1780538303479458, 1.5061176684318005, 0.22132295573711533],
  ["loggamma", 16, 27.89927138384089, 2.7410133283274605, 0.06449378340323936],
  ["loggamma", 32, 78.0922235533153, 3.4500295305349873, 0.03174336652030209],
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
    for(const [name,x] of [["ci",0],["ci",-1],["si",65],["erfc",9],["fresnelc",-9],["elliptick",1],["elliptice",-5],["besselj0",25],["besseli1",-25],["airyai",5],["airybi",-6],["gamma",0],["loggamma",33]] as const){
      expect(evaluateNativeSpecialFunction(name,x)).toBeNaN();
      const p=parseGraph2DExpression(name+"(x)",["x"]);if(!p.ok)throw Error(name);
      expect(evaluateGraph2DExpression(p.ast,{x}).ok).toBe(false);
      expect(compileExpression(name+"(x)",["x"]).fn!({x})).toBeNaN();
      expect(compileExpression(name+"(1,2)",[]).error).toBeDefined();
    }
  });
});

import {evaluateNativeLegendreIncomplete} from "../../packages/core/src/nativeSpecialFunctions";
describe("Native incomplete Legendre integrals",()=>{
  it("uses amplitude and parameter convention including negative amplitude and multiple periods",()=>{
    for(const m of [-4,0,.4,.98]){
      for(const kind of ["F","E"] as const){
        near(evaluateNativeLegendreIncomplete(kind,Math.PI/2,m),evaluateNativeSpecialFunction(kind==="F"?"elliptick":"elliptice",m));
        near(evaluateNativeLegendreIncomplete(kind,-Math.PI,m),-2*evaluateNativeSpecialFunction(kind==="F"?"elliptick":"elliptice",m));
        near(evaluateNativeLegendreIncomplete(kind,2*Math.PI,m),4*evaluateNativeSpecialFunction(kind==="F"?"elliptick":"elliptice",m));
      }
    }
    near(evaluateNativeLegendreIncomplete("F",.8,0),.8);
    near(evaluateNativeLegendreIncomplete("E",.8,0),.8);
    // Independent mpmath references, not just complete-period identities.
    near(evaluateNativeLegendreIncomplete("F",0.37,0.98),0.37855699429336465);
    near(evaluateNativeLegendreIncomplete("F",2.8,-4),1.6990822361527034);
    near(evaluateNativeLegendreIncomplete("F",-1.3,0.4),-1.430670947401506);
    near(evaluateNativeLegendreIncomplete("F",5.7,0.95),11.016101588779065);
    near(evaluateNativeLegendreIncomplete("E",0.37,0.98),0.3617866333773781);
    near(evaluateNativeLegendreIncomplete("E",2.8,-4),4.904341251573591);
    near(evaluateNativeLegendreIncomplete("E",-1.3,0.4),-1.1879619216533723);
    near(evaluateNativeLegendreIncomplete("E",5.7,0.95),3.6894976074959245);
    expect(evaluateNativeLegendreIncomplete("F",1,1)).toBeNaN();
    expect(evaluateNativeLegendreIncomplete("E",65,.5)).toBeNaN();
  });
});
