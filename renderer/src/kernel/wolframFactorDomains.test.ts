import {it} from "vitest";
import assert from "node:assert/strict";
import {compareFactorDomains} from "./wolframFactorDomains";
it("reconstructs both products and blocks incompatible presentations",()=>{
  const data={variable:"x",order:"ascending",embedding:"canonical prime subfield",prime:5,
    rational:[[-1,1],[1,1],[1,0,1]],finite:[[1,1],[2,1],[3,1],[4,1]],arithmetic:[2,2,2]};
  assert.ok(compareFactorDomains(data,{...data,finite:[...data.finite].reverse()}).reconstructed);
  for(const patch of [{prime:7},{embedding:"unknown"},{arithmetic:[2,2,3]},{finite:[[1,1],[1,1],[3,1],[4,1]]}])
    assert.throws(()=>compareFactorDomains(data,{...data,...patch}));
});
