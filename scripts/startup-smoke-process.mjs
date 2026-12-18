import { rmSync } from "node:fs";

const requiredMarkers = [
  "[startup-smoke] APP_READY",
  "[startup-smoke] WINDOW_READY",
  "[startup-smoke] WORKER_HEALTH_OK",
  "[startup-smoke] RENDERER_RESPONSIVE",
  "[startup-smoke] EXIT_CLEAN",
];

function normalizeOutput(text) {
  return String(text || "").replace(/\r\n/g, "\n");
}

// A timeout remains a failure, even if the child exits (or emits its last markers)
// during shutdown. Wait briefly for close, which also drains the child pipes, before
// touching its profile. Do not wait indefinitely for inherited/locked handles.
export async function verifyStartupSmokeChild(child, timeoutMs, shutdownTimeoutMs = 5000) {
  let stdout = "";
  let stderr = "";
  let timedOut = false;
  let shutdownError;
  let childError;
  child.stdout.on("data", (chunk) => { stdout += chunk.toString("utf8"); });
  child.stderr.on("data", (chunk) => { stderr += chunk.toString("utf8"); });

  const result = await new Promise((resolve) => {
    let shutdownTimer;
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(shutdownTimer);
      resolve(result);
    };
    child.on("error", (error) => {
      if (timedOut) shutdownError = error;
      else childError = error;
    });
    child.once("close", (code, signal) => finish({ code, signal, closed: true }));
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        if (!child.kill()) shutdownError = new Error("child.kill() returned false");
      } catch (error) {
        shutdownError = error;
      }
      shutdownTimer = setTimeout(() => {
        // Descendants may still hold inherited pipes. Stop waiting for the
        // close event; the primary failure and collected output must be reported.
        finish({ closed: false });
        child.stdout.destroy();
        child.stderr.destroy();
        child.unref();
      }, shutdownTimeoutMs);
    }, timeoutMs);
  });

  const out = normalizeOutput(stdout);
  const err = normalizeOutput(stderr);
  const output = ["[startup-smoke] stdout:", out.trim(), "[startup-smoke] stderr:", err.trim()];
  if (timedOut) {
    throw new Error([
      `Startup smoke timed out after ${timeoutMs}ms.`,
      result.closed
        ? `[startup-smoke] child closed: exitCode=${result.code} signal=${result.signal ?? "none"}`
        : `[startup-smoke] child did not close within ${shutdownTimeoutMs}ms after termination`,
      shutdownError ? `[startup-smoke] termination: ${shutdownError.message ?? shutdownError}` : "",
      ...output,
    ].filter(Boolean).join("\n"));
  }
  if (childError) {
    throw new Error([`[startup-smoke] child error: ${childError.message ?? childError}`, ...output].join("\n"), { cause: childError });
  }

  const merged = `${out}\n${err}`;
  const missing = requiredMarkers.filter((marker) => !merged.includes(marker));
  const exitCode = Number(result.code ?? 1);
  const reportedFailure = /\[startup-smoke\] (?:STARTUP_FAILED|WORKER_HEALTH_FAILED)\b/.test(merged);
  if (exitCode !== 0 || result.signal || missing.length || reportedFailure) {
    throw new Error([
      `[startup-smoke] failed: exitCode=${exitCode} signal=${result.signal ?? "none"}`,
      missing.length ? `missing markers: ${missing.join(", ")}` : "",
      reportedFailure ? "Application reported a startup failure." : "",
      ...output,
    ].filter(Boolean).join("\n"));
  }
}

// Bounded retries handle transient Windows file locks. Cleanup is mandatory;
// on a failed smoke preserve the original error AND cleanup evidence.
export async function withStartupSmokeProfile(profileRoot, operation, remove = rmSync) {
  let primaryFailure;
  try {
    return await operation();
  } catch (error) {
    primaryFailure = { error };
    throw error;
  } finally {
    try {
      remove(profileRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch (cleanupError) {
      const cleanupMessage = `[startup-smoke] profile cleanup failed: ${cleanupError?.message ?? cleanupError}`;
      if (primaryFailure) {
        const original = primaryFailure.error;
        throw new AggregateError(
          [original, cleanupError],
          `${original?.message ?? original}\n${cleanupMessage}`,
          { cause: original }
        );
      }
      throw new Error(cleanupMessage, { cause: cleanupError });
    }
  }
}
