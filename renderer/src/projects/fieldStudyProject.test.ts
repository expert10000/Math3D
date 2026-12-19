import assert from "node:assert/strict";
import {it} from "vitest";
import {runFieldStudy,fieldProbe} from "../kernel/fieldStudy";
import {exportFieldProject,replayFieldProject} from "./fieldStudyProject";
import {movingSection,saveExperiment} from "./geometryExperiment";
it("recomputes the saved field, selected mesh sample, convergence and orientation offline",()=>{
  for(const domain of ["square","cylinder"] as const){
    const original=runFieldStudy({domain,n:16,orientation:-1});
    const raw=exportFieldProject(original,39),fresh=replayFieldProject(raw);
    assert.deepEqual(fresh.result.grid,original.grid);
    assert.deepEqual(fresh.result.identities,original.identities);
    assert.deepEqual(fieldProbe(fresh.result,fresh.index),fieldProbe(original,39));
    assert.deepEqual(fresh.result.convergence,original.convergence);
    original.grid.values[0]+=1;
    assert.throws(()=>replayFieldProject(exportFieldProject(original,39)),/mismatch/);
  }
  assert.throws(()=>replayFieldProject(saveExperiment(movingSection(1))));
});
