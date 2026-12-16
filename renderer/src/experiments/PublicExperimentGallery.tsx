import { useEffect, useRef, useState } from "react";
import {
  canPublishHere, experimentSignInUrl, ExperimentPublisherSignIn, hostedExperimentsUrl, listPublicExperiments,
  publicationUrl, publishExperiment, readPublicExperiment, unpublishExperiment, type PublicExperimentSummary,
} from "./publicExperimentClient";
import type { Experiment } from "@math3d/core";

type Publication = Awaited<ReturnType<typeof readPublicExperiment>>;
const formatDate = (time: number) => new Date(time).toLocaleDateString();
const message = (error: unknown) => error instanceof Error ? error.message : String(error);

function SignIn() {
  return <a href={experimentSignInUrl} target="_blank" rel="noreferrer">Sign in to publish</a>;
}

export function ShareExperiment({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  const url = publicationUrl(id);
  return <div className="experiment-toolbar">
    <a href={url}>Public worksheet link</a>
    <button type="button" onClick={async () => {
      try { await navigator.clipboard.writeText(url); setCopied(true); }
      catch { setCopied(false); }
    }}>{copied ? "Link copied" : "Copy link"}</button>
  </div>;
}

export function PublishWorksheet({ experiment, onPublished }: { experiment: Experiment; onPublished(publication: PublicExperimentSummary): void }) {
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState<unknown>(null);
  if (!canPublishHere) return <div className="experiment-worksheet__scene">
    <a href={hostedExperimentsUrl} target="_blank" rel="noreferrer">Publish on Math3D web</a>
    <small>Download the definition and import it in the hosted Builder to publish.</small>
  </div>;
  return <section className="experiment-worksheet__scene" aria-label="Public publishing">
    {!expanded ? <button type="button" onClick={() => setExpanded(true)}>Publish to public Gallery</button> : <>
      <p>Anyone can browse, download, and run this worksheet. The publication includes its definition and default controls.
        {experiment.scene && " The link to your local Project scene is excluded."}</p>
      <button type="button" className="experiment-primary" disabled={busy} onClick={async () => {
        setBusy(true); setIssue(null);
        try { onPublished(await publishExperiment(experiment)); setExpanded(false); }
        catch (error) { setIssue(error); }
        finally { setBusy(false); }
      }}>{busy ? "Publishing…" : "Publish worksheet"}</button>
      <button type="button" disabled={busy} onClick={() => { setExpanded(false); setIssue(null); }}>Cancel</button>
      {issue != null && <p role="alert">{message(issue)} {issue instanceof ExperimentPublisherSignIn && <SignIn />}</p>}
    </>}
  </section>;
}

export function PublicExperimentGallery({ initialId, onRun, onDownload }: {
  initialId: string | null; onRun(publication: Publication): void; onDownload(experiment: Experiment): void;
}) {
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const [mine, setMine] = useState(false);
  const [entries, setEntries] = useState<PublicExperimentSummary[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState<unknown>(null);
  const [notice, setNotice] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const initial = useRef(initialId);
  const actions = useRef<AbortController | null>(null);
  const currentList = useRef<AbortController | null>(null);

  const load = (nextCursor?: string) => {
    currentList.current?.abort();
    const request = new AbortController();
    currentList.current = request;
    setBusy(true); setIssue(null);
    if (!nextCursor) { setEntries([]); setCursor(null); }
    void listPublicExperiments({ query, cursor: nextCursor, mine, signal: request.signal }).then(page => {
      if (request.signal.aborted) return;
      setEntries(current => nextCursor ? [...current, ...page.entries] : page.entries);
      setCursor(page.cursor);
    }).catch(error => { if (!request.signal.aborted) setIssue(error); })
      .finally(() => { if (!request.signal.aborted) setBusy(false); });
  };
  useEffect(() => {
    load();
    return () => currentList.current?.abort();
  }, [query, mine, refresh]);

  const openAction = (id: string, action: "run" | "download") => {
    actions.current?.abort();
    const request = new AbortController();
    actions.current = request;
    setOpenId(id);
    setIssue(null);
    void readPublicExperiment(id, request.signal).then(result => {
      if (request.signal.aborted) return;
      if (action === "run") onRun(result);
      else onDownload(result.experiment);
    }).catch(error => { if (!request.signal.aborted) setIssue(error); })
      .finally(() => { if (!request.signal.aborted) setOpenId(null); });
  };
  useEffect(() => {
    if (initial.current) openAction(initial.current, "run");
    return () => actions.current?.abort();
  }, []);

  return <section className="public-experiments" aria-label="Public experiment Gallery">
    <div className="experiment-toolbar">
      {canPublishHere && <>
        <button type="button" aria-pressed={!mine} onClick={() => { setMine(false); setConfirm(null); }}>Browse public worksheets</button>
        <button type="button" aria-pressed={mine} onClick={() => setMine(true)}>My publications</button>
      </>}
      <form className="experiment-toolbar" onSubmit={event => {
        event.preventDefault();
        if (query === queryInput.trim()) setRefresh(value => value + 1);
        else setQuery(queryInput.trim());
      }}>
        <label>Search public worksheets<input type="search" maxLength={100} value={queryInput} onChange={event => setQueryInput(event.currentTarget.value)} /></label>
        <button type="submit">Search</button>
      </form>
    </div>
    {issue != null && <p role="alert">{message(issue)} {issue instanceof ExperimentPublisherSignIn && <SignIn />}</p>}
    {notice && <p role="status">{notice}</p>}
    {(busy || openId) && <p role="status">{openId ? "Opening worksheet…" : "Loading public worksheets…"}</p>}
    {!busy && !issue && !openId && entries.length === 0 && <p>No published worksheets match this view.</p>}
    <div className="experiment-cards">
      {entries.map(item => <article key={item.id} className="public-experiments__card">
        <h3>{item.title}</h3>
        {item.description && <p>{item.description}</p>}
        <small>Published {formatDate(item.publishedAt)}</small>
        <div className="experiment-toolbar">
          <button type="button" disabled={!!openId} onClick={() => openAction(item.id, "run")}>Run worksheet</button>
          <button type="button" disabled={!!openId} onClick={() => openAction(item.id, "download")}>Download</button>
          {mine && <button type="button" onClick={() => setConfirm(item.id)}>Unpublish</button>}
        </div>
        {confirm === item.id && <div className="experiment-toolbar">
          <button type="button" disabled={busy} onClick={async () => {
            setBusy(true); setIssue(null); setNotice("");
            try {
              await unpublishExperiment(item.id);
              setConfirm(null); setNotice("Worksheet removed from the public Gallery."); setRefresh(value => value + 1);
            } catch (error) { setIssue(error); setBusy(false); }
          }}>Confirm unpublish</button>
          <button type="button" disabled={busy} onClick={() => setConfirm(null)}>Cancel</button>
        </div>}
      </article>)}
    </div>
    {cursor && <button type="button" disabled={busy} onClick={() => load(cursor)}>More worksheets</button>}
  </section>;
}
