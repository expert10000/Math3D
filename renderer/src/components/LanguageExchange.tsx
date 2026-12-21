import { useState } from "react";
import { portableProgram, readPortableProgram } from "@math3d/core";

function save(name: string, text: string) {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function LanguageExchange({
  source,
  ids,
  edit,
}: {
  source: string;
  ids: string[];
  edit: (source: string) => void;
}) {
  const [message, tell] = useState(""),
    [draft, stage] = useState("");
  function download(manifest: boolean) {
    try {
      const data = portableProgram(source);
      if (!manifest && !data.lossless)
        throw Error("Use the manifest. " + data.omissions.map((o) => o.head + " · " + o.reason).join(", "));
      save(
        manifest ? "commands.math3d.json" : "commands.wl",
        manifest ? JSON.stringify(data, null, 2) : data.source,
      );
      tell("Exported current source. Session history and live bindings stay in Math3D.");
    } catch (e) {
      tell(String(e));
    }
  }
  return (
    <details>
      <summary>Portable source and manifest</summary>
      <button type="button" onClick={() => download(false)}>
        Export .wl
      </button>
      <button type="button" onClick={() => download(true)}>
        Export manifest
      </button>
      <label>
        Inspect file
        <input
          type="file"
          accept=".wl,.json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            stage("");
            if (!file) return;
            try {
              if (file.size > 65536) throw Error("File exceeds 64 KiB");
              const text = await file.text();
              const data = file.name.endsWith(".wl") ? portableProgram(text) : readPortableProgram(text, ids);
              tell(
                data.omissions.map((o) => o.head + " · " + o.reason).join(", ") ||
                  "Ready for review. No execution.",
              );
              stage(data.source);
            } catch (error) {
              tell(String(error));
            }
          }}
        />
      </label>
      <p role="status">{message}</p>
      {draft && (
        <>
          <pre>{draft}</pre>
          <button type="button" onClick={() => edit(draft)}>
            Copy to editor
          </button>
        </>
      )}
    </details>
  );
}
