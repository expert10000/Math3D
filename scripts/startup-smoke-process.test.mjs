import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdtempSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { STARTUP_RENDERER_READY_PROBE, waitForStartupRendererResponsive } from "../src/main/startupSmokeLifecycle.ts";
import { verifyStartupSmokeChild, withStartupSmokeProfile } from "./startup-smoke-process.mjs";

const markers = ["APP_READY", "WINDOW_READY", "WORKER_HEALTH_OK", "RENDERER_RESPONSIVE", "EXIT_CLEAN"]
  .map(marker => `[startup-smoke] ${marker}`).join("\n");

function child(source) {
  return spawn(process.execPath, ["-e", source], { stdio: ["ignore", "pipe", "pipe"] });
}

test("successful process requires all five real startup markers and exit zero", async () => {
  await verifyStartupSmokeChild(child(`console.log(${JSON.stringify(markers)})`), 5000);
  await assert.rejects(verifyStartupSmokeChild(child(`console.log("[startup-smoke] APP_READY")`), 5000),
    /missing markers: .*WINDOW_READY.*WORKER_HEALTH_OK.*RENDERER_RESPONSIVE.*EXIT_CLEAN/);
  await assert.rejects(verifyStartupSmokeChild(child(`console.log(${JSON.stringify(markers)}); process.exitCode = 3`), 5000),
    /exitCode=3/);
  await assert.rejects(verifyStartupSmokeChild(child(`console.log(${JSON.stringify(markers)}); console.log("[startup-smoke] STARTUP_FAILED")`), 5000),
    /Application reported a startup failure/);
});

test("timeout preserves emitted markers and stderr, reaps child, and remains a failure", async () => {
  const running = child('console.log("[startup-smoke] APP_READY"); console.error("worker not ready"); setInterval(() => {}, 1000)');
  await assert.rejects(verifyStartupSmokeChild(running, 2000, 5000), error => {
    assert.match(error.message, /Startup smoke timed out after 2000ms/);
    assert.match(error.message, /child closed:/);
    assert.match(error.message, /\[startup-smoke\] APP_READY/);
    assert.match(error.message, /worker not ready/);
    return true;
  });
});

test("even all markers and exit zero during shutdown cannot convert a timeout to success", async () => {
  const late = new EventEmitter();
  late.stdout = new PassThrough();
  late.stderr = new PassThrough();
  late.kill = () => {
    setImmediate(() => late.emit("close", 0, null));
    return true;
  };
  const result = verifyStartupSmokeChild(late, 10, 5000);
  late.stdout.write(markers);
  await assert.rejects(result, /timed out[\s\S]*exitCode=0[\s\S]*EXIT_CLEAN/);
});

test("the shutdown wait is bounded even when close never arrives", async () => {
  const stuck = new EventEmitter();
  stuck.stdout = new PassThrough();
  stuck.stderr = new PassThrough();
  stuck.kill = () => true;
  let unrefCalled = false;
  stuck.unref = () => { unrefCalled = true; };
  const result = verifyStartupSmokeChild(stuck, 10, 20);
  stuck.stdout.write("[startup-smoke] APP_READY");
  await assert.rejects(result, /child did not close within 20ms after termination[\s\S]*APP_READY/);
  assert.equal(unrefCalled, true);
  assert.equal(stuck.stdout.destroyed, true);
  assert.equal(stuck.stderr.destroyed, true);
});

test("profile cleanup cannot mask the primary startup timeout or markers", async () => {
  const primary = new Error("Startup smoke timed out after 180000ms.\n[startup-smoke] APP_READY");
  const cleanup = Object.assign(new Error("EPERM: profile locked"), { code: "EPERM" });
  await assert.rejects(withStartupSmokeProfile("profile", async () => { throw primary; }, (p, opts) => {
    assert.equal(p, "profile");
    assert.deepEqual(opts, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    throw cleanup;
  }), error => {
    assert.equal(error.cause, primary);
    assert.deepEqual(error.errors, [primary, cleanup]);
    assert.match(error.message, /Startup smoke timed out.*\n\[startup-smoke\] APP_READY/);
    assert.match(error.message, /profile cleanup failed: EPERM/);
    return true;
  });
});

test("cleanup-only failure remains a failure, and a successful profile is removed", async () => {
  await assert.rejects(withStartupSmokeProfile("profile", async () => "ok", () => { throw new Error("EPERM"); }),
    /profile cleanup failed: EPERM/);
  const primary = new Error("startup failed");
  await assert.rejects(withStartupSmokeProfile("profile", async () => { throw primary; }, () => {}), error => error === primary);
  const profile = mkdtempSync(path.join(os.tmpdir(), "math3d-startup-test-"));
  assert.equal(await withStartupSmokeProfile(profile, async () => "ok"), "ok");
  assert.equal(existsSync(profile), false);
});

test("startup responsiveness requires a mounted application and two consecutive frames", async () => {
  const frames = [];
  let mounted = false;
  let timerCleared = false;
  let result;
  const observed = runInNewContext(STARTUP_RENDERER_READY_PROBE, {
    document: { querySelector: selector => {
      assert.equal(selector, '[data-testid="app-shell"]');
      return mounted ? {} : null;
    } },
    requestAnimationFrame: callback => frames.push(callback),
    setTimeout: () => 1,
    clearTimeout: () => { timerCleared = true; },
  });
  const resultPromise = observed.then(value => { result = value; });
  frames.shift()();
  mounted = true;
  frames.shift()();
  mounted = false;
  frames.shift()();
  mounted = true;
  frames.shift()();
  await Promise.resolve();
  assert.equal(result, undefined);
  frames.shift()();
  await resultPromise;
  assert.equal(result, true);
  assert.equal(timerCleared, true);
});

test("startup responsiveness rejects missing, crashed, and unresponsive renderers", async () => {
  await waitForStartupRendererResponsive(async () => true, 1000);
  await assert.rejects(waitForStartupRendererResponsive(async () => false, 1000), /did not mount and paint/);
  await assert.rejects(waitForStartupRendererResponsive(async () => { throw new Error("renderer destroyed"); }, 1000), /renderer destroyed/);
  await assert.rejects(waitForStartupRendererResponsive(() => new Promise(() => {}), 20), /did not respond within 20ms/);
});
