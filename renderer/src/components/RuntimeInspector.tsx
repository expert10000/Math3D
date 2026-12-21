import { useEffect, useState } from "react";
import { resolvePackages, type NativePackage, type RuntimeReply, type RuntimeRequest } from "@math3d/core";
import { runtimeClient } from "../kernel/runtimeClient";

export const examplePackage: NativePackage = {
  namespace: "curves",
  version: "1.0.0",
  profile: "native/1",
  requires: [],
  exports: [{ name: "height", body: "x^2+1" }],
  views: [{ name: "height", min: -5, max: 5, initial: 2 }],
};

export function RuntimeInspector({ source }: { source: string }) {
  const [client] = useState(() => runtimeClient());
  const [reply, set] = useState<RuntimeReply>(),
    [busy, wait] = useState(false),
    [message, notify] = useState("");
  const [draft, edit] = useState(JSON.stringify([examplePackage], null, 2));
  const [packages, install] = useState<NativePackage[]>([]);
  const [last, record] = useState<{ source: string; expected: string }>();
  const [prefix, filter] = useState("GCD");
  useEffect(() => () => client.cancel(), [client]);
  useEffect(() => {
    client.cancel();
    set(undefined);
    wait(false);
    notify("");
    record(undefined);
  }, [client, source]);
  function reset() {
    client.cancel();
    set(undefined);
    wait(false);
    notify("");
    record(undefined);
  }
  function activate() {
    reset();
    try {
      if (draft.length > 8192) throw Error("Package limit is 8192 characters");
      const data = JSON.parse(draft);
      resolvePackages(data);
      install(data);
    } catch (e) {
      install([]);
      notify(String(e));
    }
  }
  async function send(request: RuntimeRequest) {
    wait(true);
    set(undefined);
    notify("");
    try {
      const answer = await client.run(request);
      if (!answer) return;
      set(answer);
      if (request.op === "evaluate" && answer.evidence)
        record({ source: request.source, expected: answer.evidence });
      wait(false);
    } catch (e) {
      notify(String(e));
      wait(false);
    }
  }
  const evaluate = (text: string) => send({ version: 1, op: "evaluate", source: text, packages });
  return (
    <details>
      <summary>Native runtime · isolated session</summary>
      <p>Use the current command in a fresh native session. No scene edits or external services.</p>
      <label>
        Signature prefix{" "}
        <input
          value={prefix}
          maxLength={64}
          onChange={(e) => {
            reset();
            filter(e.target.value);
          }}
        />
      </label>
      <button type="button" onClick={() => send({ version: 1, op: "discover", prefix })}>
        Find signatures
      </button>
      <details>
        <summary>Local command packages</summary>
        <textarea
          aria-label="Package declarations"
          rows={8}
          value={draft}
          maxLength={8192}
          onChange={(e) => {
            reset();
            install([]);
            edit(e.target.value);
          }}
        />
        <button type="button" onClick={activate}>
          Activate packages
        </button>
        <button
          type="button"
          onClick={() => {
            reset();
            install([]);
          }}
        >
          Unload packages
        </button>
        {packages.map((p) => (
          <div key={p.namespace}>
            <strong>
              {p.namespace}@{p.version}
            </strong>
            {p.views.map((v, i) => (
              <label key={i}>
                {v.name}
                <input
                  type="range"
                  min={v.min}
                  max={v.max}
                  defaultValue={v.initial}
                  onChange={(e) => evaluate(v.name + "[" + e.target.value + "]")}
                />
              </label>
            ))}
          </div>
        ))}
      </details>
      <button type="button" onClick={() => send({ version: 1, op: "plan", source, packages })}>
        Plan in isolation
      </button>
      <button type="button" onClick={() => evaluate(source)}>
        Evaluate in isolation
      </button>
      <button
        type="button"
        disabled={!last || busy}
        onClick={() => last && send({ version: 1, op: "replay", ...last, packages })}
      >
        Replay last result
      </button>
      {busy && (
        <button
          type="button"
          onClick={() => {
            reset();
            notify("Cancelled");
          }}
        >
          Cancel calculation
        </button>
      )}
      {message && <p role="status">{message}</p>}
      {reply && (
        <div aria-label="Runtime evidence" role="region">
          <strong>{reply.status}</strong> · {reply.profile}
          {last && reply.evidence && <p>Evaluated {last.source}</p>}
          <pre style={{ maxHeight: 280, overflow: "auto", whiteSpace: "pre-wrap" }}>
            {JSON.stringify(reply, null, 2)}
          </pre>
        </div>
      )}
    </details>
  );
}
