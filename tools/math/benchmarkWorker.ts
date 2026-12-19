import {EventEmitter} from "node:events";
import {randomUUID} from "node:crypto";
import {resolve} from "node:path";
import {invokeWorker} from "../../src/main/ipc/mathWorker";
import {defaults} from "../../renderer/src/kernel/mathRuntime";
import type {Dispatch} from "./engineBench";

export function benchmarkWorker():Dispatch{
  const owner=Object.assign(new EventEmitter(),{id:0});
  return (provider,input)=>invokeWorker(owner,resolve(__dirname,"../.."),false,provider,randomUUID(),
    input,true,{...defaults,provider,offline:provider!=="wolfram"},input.method!=="probe");
}
