import React from "react";
import { architectureImplementations, architectureSourceUrl, type ArchitectureCapability } from "@math3d/core";

export function ArchitectureImplementationExplorer({capability}: {capability:ArchitectureCapability}) {
  const implementations=architectureImplementations(capability);
  return <section data-testid="architecture-implementation-explorer">
    <h3>Implementation and source</h3>
    <p>Source links are pinned to the reviewed repository revision, not the running build. Declaration, binding and algorithm references are distinct; a reference is not execution evidence.</p>
    {!implementations.length&&<p>No implementation catalogued.</p>}
    {implementations.map(implementation=><article className="architecture-operation-card" key={implementation.id+":"+implementation.operationId}>
      <h4>{implementation.operationId??"Local mathematical source"}</h4>
      <dl className="architecture-implementation-details">
        <dt>Implementation key</dt><dd><code>{implementation.id}</code></dd>
        <dt>Declared owner</dt><dd>{implementation.owner}</dd>
        <dt>Method</dt><dd>{implementation.method??"Not declared as a registry operation"}</dd>
        <dt>Environments</dt><dd>{implementation.environments.join(", ")||"Not registered"}</dd>
      </dl>
      {!implementation.sourceLinks.length&&<p>Source location not catalogued.</p>}
      {implementation.sourceLinks.map(ref=>{
        const url=architectureSourceUrl(ref);
        return <div key={ref.path+":"+ref.symbol} className="architecture-source-reference">
          <strong>{ref.role==="algorithm"?"Algorithm / source":ref.role==="binding"?"Adapter / binding":"Registry declaration"}</strong>
          <code>{ref.path}</code><code>{ref.symbol}</code>
          <small>Reviewed revision: {ref.revision.slice(0,12)}</small>
          {url&&<a href={url} target="_blank" rel="noopener noreferrer">Open pinned source on GitHub</a>}
        </div>;
      })}
    </article>)}
  </section>;
}
