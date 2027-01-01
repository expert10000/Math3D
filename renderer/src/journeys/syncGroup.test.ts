import {expect,test} from "vitest";
import {adapterPick,groupClock} from "./syncGroup";

test("independent windows converge under opposite delivery orders without replaying older picks",()=>{
  const accepts=(p:unknown):p is {kind:"station";parameter:number}=>{
    const station=p as {kind?:string;parameter?:number}|null;
    return station?.kind==="station" && (station.parameter===0 || station.parameter===2);
  };
  const views=["curves","graph","mesh"].map(name=>groupClock("sweep-7",name,accepts));
  const a=views[0].publish({kind:"station",parameter:0})!;
  const b=views[1].publish({kind:"station",parameter:2})!;
  expect(views[1].receive(a)).toBeNull();
  expect(views[0].receive(b)).toEqual(b.pick);
  expect(views[2].receive(b)).toEqual(b.pick);
  expect(views[2].receive(a)).toBeNull();
  expect(views[2].receive(b)).toBeNull();
  expect(views[2].receive({...b,clock:50,revision:"sweep-6"})).toBeNull();
  expect(views[2].receive({...b,clock:51,pick:{kind:"station",parameter:1}})).toBeNull();
  expect(views[2].publish(a.pick)?.clock).toBe(2);
});

test("Field Explorer and RH validate envelope shape separately from their own revision lookup",()=>{
  expect(adapterPick("physical",{kind:"physical",xyz:[1,2,3],unit:"m"})).toBe(true);
  expect(adapterPick("physical",{kind:"physical",xyz:[1,Infinity,3],unit:"m"})).toBe(false);
  expect(adapterPick("physical",{kind:"physical",xyz:new Array(3),unit:"m"})).toBe(false);
  expect(adapterPick("complex",{kind:"complex",sigma:"1/2",t:"14.1347251417"})).toBe(true);
  expect(adapterPick("complex",{kind:"complex",sigma:0.5,t:"0"})).toBe(false);
  const channel=groupClock("RH:grid1","rh",v=>adapterPick("complex",v));
  expect(channel.receive({schema:1,revision:"RH:grid2",sender:"field",clock:1,pick:{kind:"complex",sigma:"1/2",t:"0"}})).toBeNull();
});
