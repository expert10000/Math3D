import {useSyncExternalStore} from "react";
import {providers} from "../kernel/mathRuntime";
import {cancelEngineTests,runtimeSnapshot,subscribeRuntime,testEngines} from "../kernel/mathPreferences";
import {engineHealth,torusPermitted} from "../kernel/engineHealth";
import {engineExamples} from "../kernel/engineExamples";

export function EngineStatus(){
  const {inventory,policy,trials,testing,scanning,torus}=useSyncExternalStore(subscribeRuntime,runtimeSnapshot,runtimeSnapshot);
  return <section aria-label="Engine readiness" style={{overflowX:"auto"}}>
    <table style={{width:"100%",textAlign:"left",fontSize:"0.92em"}}>
      <thead><tr>{["Engine","Installed","Activation","Policy","Available","Tested"].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{providers.map(p=>{
        const health=engineHealth(p,policy,inventory[p],trials[p],torus);
        return <tr key={p} title={health.detail}>
          <th>{p}</th><td>{health.installed}</td><td>{health.activation}</td>
          <td>{health.permitted?"Allowed":"Blocked"}</td><td>{health.ready?"Yes":"No"}</td>
          <td>{health.tested}{trials[p]&&" · "+engineExamples[trials[p]!.example].method}</td>
        </tr>;
      })}</tbody>
    </table>
    <p>Availability covers the mathematical worker. Wolfram torus route · {torusPermitted(policy)?
      torus?.message??"Unchecked in Scientific Computation":"Excluded by policy"}</p>
    <details>
      <summary>Wolfram execution by build</summary>
      <p>Source desktop and local qualification can use an activated local engine when policy permits.
        A successful test records the calculation only.</p>
      <ul>
        <li>Installed Math3D with a user-installed engine · disabled</li>
        <li>Bundled engine · disabled</li>
        <li>Hosted execution · disabled</li>
      </ul>
      <p>Saved numerical receipts can be checked locally without starting an engine.</p>
    </details>
    <button type="button" disabled={testing||scanning} onClick={()=>void testEngines(0,window.mathExecution)}>
      {testing?"Checking engines…":"Test available engines"}</button>
    {testing&&<button type="button" onClick={cancelEngineTests}>Cancel engine tests</button>}
    <small> Checks the derivative of x³ − 3x + 1 separately on each available engine.</small>
  </section>;
}
