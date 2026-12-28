import { useEffect, useMemo, useRef, useState } from "react";
import { filterStudies, galleryModules, galleryStudies, type GalleryModule, type GalleryStudy } from "./studyGalleryModel";
import { studyChoices } from "./ViewerStudies";
import "./studyGallery.css";

function StudyIcon({ module }: { module: GalleryModule }) {
  const marks = {
    Graph: "M3 16h18M7 3v18M3 12c5 0 5-11 10-2s5 4 8-5",
    Curves: "M3 17C6-6 23 6 13 13S8 22 21 6M5 8l8-4",
    Mesh: "M3 15 8 4l11 3 2 11-10 3zM8 4l3 17 8-14-16 8 18 3",
    Geometry: "M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10",
  };
  return <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6"
    strokeLinejoin="round" strokeLinecap="round" viewBox="0 0 24 24" aria-hidden="true"><path d={marks[module]} /></svg>;
}

export function StudyGallery({ initial, recorded, launch, close, source }: {
  initial: GalleryModule; recorded: boolean; launch: (study: GalleryStudy) => void; close: () => void;
  source: Record<GalleryModule, string>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const [scope, select] = useState<GalleryModule | "All">(initial);
  const [query, search] = useState("");
  const all = useMemo(() => galleryStudies(studyChoices, recorded), [recorded]);
  const items = filterStudies(all, scope, query);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  useEffect(() => { if (results.current) results.current.scrollTop = 0; }, [scope, query]);
  return <dialog ref={dialog} className="module-study study-gallery" aria-labelledby="gallery-title"
    data-testid="study-gallery" onCancel={close} onKeyDown={e => e.stopPropagation()}>
    <header>
      <div><small>Math3D · Interactive analysis</small><h2 id="gallery-title">Scientific studies</h2></div>
      <button type="button" onClick={close} aria-label="Close study gallery">Close</button>
    </header>
    <div className="gallery-filters">
      <div role="group" aria-label="Study modules">
        {(["All", ...galleryModules] as const).map(m => <button key={m} type="button"
          aria-pressed={m === scope} onClick={() => select(m)}>{m}</button>)}
      </div>
      <input type="search" aria-label="Find a study" placeholder="Find a study or method" value={query}
        onChange={e => search(e.target.value)} />
    </div>
    <div className="gallery-results" ref={results}>
      <div role="status">{items.length} {items.length === 1 ? "study" : "studies"}
        {scope !== "All" && <span>{source[scope]}</span>}</div>
      <div className="gallery-cards">
        {items.map(item => <button type="button" key={item.module + item.id} data-module={item.module}
          data-testid={"launch-" + item.module.toLowerCase() + "-" + item.id}
          aria-label={"Open " + item.title + " in " + item.module} onClick={() => launch(item)}>
          <span className="gallery-category"><StudyIcon module={item.module} />{item.module} · {item.category}</span>
          <strong>{item.title}</strong>
          <span>{item.description}</span>
          {item.stages && <small>{item.stages.join(" → ")}</small>}
          <span className="gallery-start">Open study <span aria-hidden="true">→</span></span>
        </button>)}
      </div>
      {!items.length && <p>No matches in this category. <button type="button"
        onClick={() => { select("All"); search(""); }}>See all studies</button></p>}
    </div>
  </dialog>;
}
