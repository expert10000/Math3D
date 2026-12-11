import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import previewHtml from "../../../docs/design/scientific-computation-journey.html?raw";
import "./scientificComputationPreview.css";

export function ScientificComputationPreview({ onOpenWorkspace }: { onOpenWorkspace: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState(false);

  function openPreview() {
    dialog.current?.showModal();
    setActive(true);
  }

  return <>
    <article className="project-gallery-card scientific-computation-card" aria-labelledby="scientific-computation-card-title">
      <div className="project-gallery-card-content">
        <h4 id="scientific-computation-card-title">Scientific Computation</h4>
        <p>Explore the computation flow with torus curvature as the first example.</p>
        <div className="project-gallery-card-actions">
          <button type="button" onClick={onOpenWorkspace}>Open Scientific Computation</button>
          <button type="button" aria-haspopup="dialog" onClick={openPreview}>Preview Scientific Computation</button>
        </div>
      </div>
    </article>
    {createPortal(<dialog ref={dialog} className="scientific-computation-preview" aria-labelledby="scientific-computation-preview-title"
      onClose={() => setActive(false)} onKeyDown={event => event.stopPropagation()}>
      <header>
        <button type="button" onClick={() => dialog.current?.close()}>Back to Journeys</button>
        <span id="scientific-computation-preview-title">Scientific Computation · design preview</span>
      </header>
      {active && <iframe title="Scientific Computation flow" sandbox="allow-scripts" srcDoc={previewHtml} />}
    </dialog>, document.body)}
  </>;
}
