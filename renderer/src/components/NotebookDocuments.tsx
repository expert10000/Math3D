import { useState } from "react";
import { readNotebook, replayNotebook, runNotebook, type Book, type NotebookReceipt } from "@math3d/core";
const key = "math3d.language.notebook.v1";
export function useNotebookDocuments() {
  const [state, set] = useState(() => {
    try {
      return { rows: readNotebook(localStorage.getItem(key) ?? "[]"), message: "" };
    } catch (e) {
      return { rows: [] as NotebookReceipt[], message: String(e) };
    }
  });
  const [selection, select] = useState<Book>(),
    [notice, tell] = useState("");
  const latest = state.rows.at(-1),
    book = selection ?? latest?.after;
  function run(source: string) {
    const saved = readNotebook(localStorage.getItem(key) ?? "[]");
    if (saved.at(-1)?.checksum !== latest?.checksum) throw Error("Stale notebook. Reopen before editing.");
    const r = runNotebook(source, book ?? null, latest?.after.revision ?? 0, crypto.randomUUID());
    const rows = [...saved, r].slice(-64),
      serialized = JSON.stringify(rows);
    if (serialized.length > 1048576) throw Error("Notebook history limit");
    localStorage.setItem(key, serialized);
    select(undefined);
    set({ rows, message: "" });
    tell("Committed revision " + r.after.revision);
    return r.after;
  }
  function view(edit: (s: string) => void) {
    return (
      <details open={!!book}>
        <summary>Notebook documents · last 64 receipts</summary>
        <button
          type="button"
          onClick={() => edit('nb=NotebookPut[Notebook[{Cell["Radius study","Title"]}]]')}
        >
          New notebook example
        </button>
        {state.message && <p role="alert">{state.message}</p>}
        {book && (
          <>
            <p>
              {book.name} · revision {book.revision} ·{" "}
              {book.replace ? "replace row " + (book.cursor + 1) : "insert after " + book.cursor}
            </p>
            <button type="button" onClick={() => select({ ...book, cursor: 0, replace: false })}>
              Insert at start
            </button>
            {book.cells.map((c, i) => (
              <div key={i}>
                {c.style === "Title" ? <h4>{c.text}</h4> : <p>{c.text}</p>}
                <button
                  type="button"
                  onClick={() => {
                    select({ ...book, cursor: i, replace: true });
                    edit(
                      "NotebookWrite[" +
                        book.name +
                        ",Cell[" +
                        JSON.stringify(c.text) +
                        "," +
                        JSON.stringify(c.style) +
                        "]]",
                    );
                  }}
                >
                  Edit cell {i + 1}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    select({ ...book, cursor: i + 1, replace: false });
                    edit("NotebookWrite[" + book.name + ',Cell["","Text"]]');
                  }}
                >
                  Insert after {i + 1}
                </button>
              </div>
            ))}
            <details>
              <summary>Immutable revisions</summary>
              {state.rows.map((r) => (
                <details key={r.checksum}>
                  <summary>
                    {r.after.name} r{r.after.revision} · {r.checksum.slice(7, 17)}
                  </summary>
                  <pre>{r.source}</pre>
                  <pre>{JSON.stringify(r.after.cells, null, 2)}</pre>
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        replayNotebook(r);
                        tell("Verified " + r.checksum);
                      } catch (e) {
                        tell(String(e));
                      }
                    }}
                  >
                    Verify replay
                  </button>
                </details>
              ))}
            </details>
          </>
        )}
        <p role="status">{notice}</p>
      </details>
    );
  }
  return { run, view };
}
