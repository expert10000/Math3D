import { describe, expect, it } from "vitest";
import { addSceneCurve, curveFromSceneDefinition, emptyCurveScene, editSceneCurve } from "./curveScene";
import { adaptCurveDefinition } from "./infrastructure";
import { createCurveAnalysisWorkspaceDocument } from "./persistence";
import { CurveReportCoordinator, type CurveReportWorkerLike } from "./curveReportCoordinator";
import { executeCurveReportRequest, type CurveReportRequest } from "./curveReportExecution";
import { analyzeCurveReport, curveReportReliability, DEFAULT_REPORT_SETTINGS } from "./curveReportAnalysis";
import { retainCurveSceneStudy, startCurveSceneStudy } from "./curveSceneStudy";

class Worker implements CurveReportWorkerLike {
  onmessage: CurveReportWorkerLike["onmessage"] = null; onerror: CurveReportWorkerLike["onerror"] = null; onmessageerror: CurveReportWorkerLike["onmessageerror"] = null;
  request: CurveReportRequest | null = null; terminated = false;
  postMessage(request: CurveReportRequest) { this.request = request; }
  terminate() { this.terminated = true; }
  complete() { const result = executeCurveReportRequest(this.request!, p => this.onmessage?.({ data: p } as MessageEvent)); this.onmessage?.({ data: result } as MessageEvent); }
}
const definition = (id: string, polyline = false) => adaptCurveDefinition({ id, revision: 1, label: id, dimension: 2, representation: polyline ? "polyline" : "parametric",
  domain: { parameter: "t", min: 0, max: 1, closed: false, periodic: false }, ...(polyline ? { points: [[0,0],[1,1]] } : { expressions: { x: "t", y: "t*t" } }) });
const workspace = () => createCurveAnalysisWorkspaceDocument({ scene: addSceneCurve(addSceneCurve(emptyCurveScene(), definition("A"), null, { id: "A" }), definition("B", true), null, { id: "B" }) });
const options = { scope: "all" as const, name: "Study", reliability: true };
function fixture() {
  let current = workspace(); const workers: Worker[] = [];
  const environment = { currentWorkspace: () => current, coordinatorFactory: (fingerprint: () => string) => new CurveReportCoordinator(() => { const w = new Worker(); workers.push(w); return w; }, fingerprint) };
  return { workers, environment, get current() { return current; }, set current(value) { current = value; } };
}
const flush = async () => { for(let i=0;i<8;i++)await Promise.resolve(); };

describe("background scene studies", () => {
  it("reuses exact numerical reports, sequences workers, and merges concurrent evidence atomically", async () => {
    const f = fixture(), phases: string[] = [];
    const job = startCurveSceneStudy(f.current, options, { ...f.environment, onProgress: (_, phase) => phases.push(phase) });
    if(!f.workers.length)throw new Error(JSON.stringify(await job.promise));
    expect(f.workers).toHaveLength(1);
    f.workers[0].complete(); await flush(); expect(f.workers).toHaveLength(2); expect(f.current.reportSnapshots).toHaveLength(0);
    f.workers[1].complete(); await flush(); expect(f.workers).toHaveLength(3);
    f.current = { ...f.current, sceneStudies: [{ id: "other", name: "Concurrent study", createdAt: 1, rows: [] }] };
    f.workers[2].complete(); const result = await job.promise;
    if(result.state!=="ready")throw new Error(JSON.stringify(result));
    const d = f.current.scene.entries[0].definition, curve = curveFromSceneDefinition(d);
    expect(result.reports[0].analysis).toEqual(JSON.parse(JSON.stringify(analyzeCurveReport(d,curve))));
    expect(result.reports[0].reliability).toEqual(curveReportReliability(d,curve,DEFAULT_REPORT_SETTINGS));
    expect(result.reports[1].analysis.length).toBeCloseTo(Math.SQRT2); expect(result.reports[1].reliability).toBeNull();
    const retained = retainCurveSceneStudy(f.current,result);
    expect(retained.sceneStudies.map(s=>s.id)).toEqual(["other",result.study.id]); expect(retained.reportSnapshots).toHaveLength(2);
    expect(f.workers.every(w=>w.terminated)).toBe(true); expect(phases.some(p=>p.startsWith("A:"))).toBe(true);
  });
  it("cancels after a completed source without storing partial reports and permits retry", async () => {
    const f=fixture(),job=startCurveSceneStudy(f.current,{...options,reliability:false},f.environment);
    f.workers[0].complete();await flush();job.cancel();
    expect((await job.promise).state).toBe("cancelled");expect(f.workers[1].terminated).toBe(true);expect(f.current.reportSnapshots).toHaveLength(0);
    const retry=startCurveSceneStudy(f.current,{...options,scope:"selected",reliability:false},f.environment);
    f.workers[2].complete();expect((await retry.promise).state).toBe("ready");
  });
  it("rejects edited sources, inventory changes and failed workers without partial publication", async () => {
    for(const metadata of [false,true]){
      const f=fixture(),job=startCurveSceneStudy(f.current,options,f.environment);
      f.current={...f.current,scene:editSceneCurve(f.current.scene,"A",metadata?{group:"changed"}:{definition:JSON.parse(JSON.stringify(definition("A",true)))})};
      f.workers[0].complete();expect((await job.promise).state).toBe("stale");expect(f.current.reportSnapshots).toHaveLength(0);
    }
    const f=fixture(),job=startCurveSceneStudy(f.current,options,f.environment);f.workers[0].onerror?.(new Event("error"));
    expect((await job.promise).state).toBe("failed");expect(f.current.sceneStudies).toHaveLength(0);
  });
  it("rechecks capacity at publication and does not mutate prior snapshots", async () => {
    const f=fixture(),job=startCurveSceneStudy(f.current,{...options,scope:"selected",reliability:false},f.environment);
    f.workers[0].complete();const result=await job.promise;if(result.state!=="ready")throw new Error("Missing result");
    const full={...f.current,reportSnapshots:Array.from({length:12},()=>result.reports[0])};
    expect(()=>retainCurveSceneStudy(full,result)).toThrow(/12 reports/);expect(full.reportSnapshots).toHaveLength(12);
    expect(()=>retainCurveSceneStudy({...f.current,scene:editSceneCurve(f.current.scene,"B",{group:"changed after completion"})},result)).toThrow(/inventory/);
    const rejected=startCurveSceneStudy(full,options,{...f.environment,currentWorkspace:()=>full});expect((await rejected.promise).state).toBe("failed");
  });
});
