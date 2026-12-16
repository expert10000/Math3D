import { expect, test } from "@playwright/test";
import { openGeometryServices } from "./sageGeometryServices";

test("live Docker Sage certifies a two-generator ideal singularity against the cusp oracle", async ({ request }) => {
  test.setTimeout(180_000);
  const health = await request.get("http://127.0.0.1:8767/health");
  expect(health.ok()).toBe(true);
  expect((await health.json()).operations).toContain("sage.symbolic.singularities");
  const run = async (equations: string[]) => {
    const response = await request.post("http://127.0.0.1:8767/run", { data: {
      operation: "sage.symbolic.singularities", backend: "docker",
      jobId: `ideal-oracle-${equations[0] === "y^2-x^3" ? "cusp" : "smooth"}`,
      params: { equations, variables: ["x", "y", "z"] },
    } });
    expect(response.ok()).toBe(true);
    return response.json() as Promise<{ success: boolean; error?: string; result: {
      points: { x: string; y: string; z: string }[]; dimension: number; codimension: number;
      field: string; jacobianMinors: string[] } }>;
  };
  const cusp = await run(["y^2-x^3", "z"]);
  expect(cusp.success, cusp.error).toBe(true);
  expect(cusp.result).toMatchObject({ dimension: 1, codimension: 2,
    points: [{ x: "0", y: "0", z: "0" }] });
  expect(cusp.result.field).toContain("QQ rational points");
  expect(cusp.result.jacobianMinors.length).toBeGreaterThan(0);
  const smooth = await run(["y-x", "z"]);
  expect(smooth.success, smooth.error).toBe(true);
  expect(smooth.result.points).toEqual([]);
  const polynomial = async (expression: string) => {
    const response = await request.post("http://127.0.0.1:8767/run", { data: {
      operation: "sage.symbolic.singularities", backend: "docker",
      jobId: `polynomial-oracle-${expression === "y^2-x^3" ? "cusp" : "smooth"}`,
      params: { expression, variables: ["x", "y"] },
    } });
    expect(response.ok()).toBe(true);
    return response.json() as Promise<{ success: boolean; error?: string; result: {
      points: { x: string; y: string }[]; criterion: string } }>;
  };
  const polynomialCusp = await polynomial("y^2-x^3");
  expect(polynomialCusp.success, polynomialCusp.error).toBe(true);
  expect(polynomialCusp.result).toMatchObject({ points: [{ x: "0", y: "0" }],
    criterion: "F=0 and gradient F=0" });
  const polynomialSmooth = await polynomial("x^2+y^2-1");
  expect(polynomialSmooth.success, polynomialSmooth.error).toBe(true);
  expect(polynomialSmooth.result.points).toEqual([]);
});

test("web Number Theory runs GCD and modular inverse through live Docker", async ({ page, request }) => {
  const healthResponse = await request.get("http://127.0.0.1:8767/health");
  expect(healthResponse.ok(), "Start the SageMath Docker service before this opt-in test.").toBe(true);
  const health = await healthResponse.json() as { engineVersion: string; operations: string[] };
  expect(health.operations).toEqual(expect.arrayContaining([
    "sage.numberTheory.gcd", "sage.numberTheory.modInverse",
  ]));

  await page.goto("/");
  await page.getByTestId("workspace-nav-number_theory").click();
  const workspace = page.getByTestId("number-theory-workspace");
  await expect(workspace.getByRole("button", { name: "Switch project" })).toBeVisible();
  await workspace.getByRole("button", { name: "Operations", exact: true }).click();
  const services = workspace.getByTestId("scientific-services-number_theory");
  await expect(services.getByLabel("SageMath backend")).toHaveValue("docker");
  await expect(services).toContainText("Backend available for this operation");
  const result = workspace.getByTestId("sage-analysis-result");
  for (const item of [
    { operation: "sage.numberTheory.gcd", label: "Greatest common divisor", value: "6" },
    { operation: "sage.numberTheory.modInverse", label: "Modular inverse", value: "4" },
  ]) {
    await services.getByLabel("Operation").selectOption(item.operation);
    await services.getByRole("button", { name: "Run", exact: true }).click();
    await expect(result).toContainText(item.label);
    await expect(result.getByTestId("sage-result-kind-expression")).toContainText(item.value);
    await expect(result).toContainText("SageMath (Docker)");
    await expect(result).toContainText(`Version: ${health.engineVersion}`);
  }
  await workspace.getByRole("button", { name: "Runtimes", exact: true }).click();
  await expect(workspace.getByTestId("sage-runtime-version-docker"))
    .toContainText(`SageMath ${health.engineVersion}`);
  await workspace.getByRole("button", { name: "Open Compute → Runtimes" }).last().click();
  const compute = page.getByTestId("compute-center");
  await compute.getByRole("button", { name: "Overview" }).click();
  const jobs = compute.getByRole("region", { name: "Broker jobs" });
  for (const label of ["Greatest common divisor", "Modular inverse"]) {
    await expect(jobs.getByText(label, { exact: true }).last().locator("../.."))
      .toContainText("Completed");
  }
});

test("browser Sage Docker cancel reaches the live service", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByTestId("workspace-nav-number_theory")).toBeVisible();
  // Warm the actual /run connection and CORS preflight with a genuine Sage result.
  const warmup = await page.evaluate(async () => {
    const bridge = (window as unknown as Window & { sageService: {
      run: (request: unknown) => Promise<{ success: boolean }>;
    } }).sageService;
    return bridge.run({ jobId: crypto.randomUUID(), backend: "docker", operation: "sage.symbolic.expand",
      params: { expression: "(x+y)^2", variables: ["x", "y"] } });
  });
  expect(warmup.success).toBe(true);

  const jobId = await page.evaluate(() => crypto.randomUUID());
  const isJobRequest = (req: import("@playwright/test").Request, path: string) =>
    req.method() === "POST" && req.url() === `http://127.0.0.1:8767/${path}` &&
    req.postDataJSON()?.jobId === jobId;
  // Initiate both real requests in the same renderer task. A separate Playwright
  // evaluate can be queued behind a busy renderer until the job has already finished.
  const [dispatched, response, outcome] = await Promise.all([
    page.waitForRequest(req => isJobRequest(req, "run")),
    page.waitForResponse(res => isJobRequest(res.request(), "cancel")),
    page.evaluate(async (id) => {
      const bridge = (window as unknown as Window & { sageService: {
        run: (request: unknown) => Promise<unknown>;
        cancel: (jobId: string) => Promise<{ ok: boolean }>;
      } }).sageService;
      const running = bridge.run({ jobId: id, backend: "docker", operation: "sage.symbolic.expand",
        params: { expression: "(x+y+z)^50", variables: ["x", "y", "z"] } })
        .then(() => "", (caught: unknown) => String(caught));
      const cancelled = await bridge.cancel(id);
      return { cancelled, error: await running };
    }, jobId),
  ]);
  expect(dispatched.postDataJSON()).toMatchObject({ jobId, operation: "sage.symbolic.expand" });
  expect(response.ok()).toBe(true);
  expect(await response.json()).toMatchObject({ ok: true });
  expect(outcome.cancelled.ok).toBe(true);
  expect(outcome.error).toContain("cancelled");

  // Prove the real worker also honors the supported early-cancel ordering, not
  // just the browser's rejection of the result. No test-only operation or stub.
  const earlyJobId = `${jobId}-early`;
  const earlyCancel = await request.post("http://127.0.0.1:8767/cancel", { data: { jobId: earlyJobId } });
  expect(earlyCancel.ok()).toBe(true);
  expect(await earlyCancel.json()).toMatchObject({ ok: true });
  const earlyRun = await request.post("http://127.0.0.1:8767/run", { data: {
    jobId: earlyJobId, backend: "docker", operation: "sage.symbolic.expand",
    params: { expression: "(x+y+z)^50", variables: ["x", "y", "z"] },
  } });
  expect(earlyRun.ok()).toBe(true);
  expect(await earlyRun.json()).toMatchObject({ success: false, errorCode: "cancelled" });
});

// One live session retains all Compute records; the final audit runs two operations.
test.describe.serial("live Docker Sage operation journey", () => {
  let page: import("@playwright/test").Page;
  let panel: import("@playwright/test").Locator;
  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage({ baseURL: "http://127.0.0.1:5183",
      viewport: { width: 1440, height: 900 } });
    const health = await page.request.get("http://127.0.0.1:8767/health");
    expect(health.ok()).toBe(true);
    expect((await health.json()).available).toBe(true);
    await page.goto("/");
    await page.getByRole("button", { name: "Palette", exact: true }).click();
    await page.getByPlaceholder("Type a command (examples: export, screenshot, run stage)...")
      .fill("Open backend services panel");
    await page.getByRole("button", { name: "Open backend services panel", exact: true }).click();
    panel = page.getByTestId("scientific-services-surface");
    await panel.getByLabel("Services preset").selectOption("All");
    await panel.getByLabel("SageMath backend").selectOption("docker");
  });
  test.afterAll(async () => { await page?.close(); });
  const cases = [
    { operation: "sage.symbolic.simplify", expected: "1", job: "Symbolic simplification" },
    { operation: "sage.matrix.charpoly", expected: "lambda^2 - 5*lambda - 2", job: "Characteristic polynomial" },
    { operation: "sage.matrix.eigen_exact", expected: "sqrt(33)", job: "Exact matrix eigenvalues" },
    { operation: "sage.groebner.compute", expected: "y^2 - 1/2", job: "Gröbner basis" },
    { operation: "sage.numberTheory.gcd", expected: "6", job: "Greatest common divisor" },
    { operation: "sage.numberTheory.modInverse", expected: "4", job: "Modular inverse" },
  ] as const;
  for (const item of cases) {
    test(item.job + " completes with its exact result", async () => {
      await panel.getByLabel("Operation").selectOption(item.operation);
      await panel.getByRole("button", { name: "Run", exact: true }).click();
      await expect(panel.getByRole("status").filter({ hasText: /^Completed/ })).toBeVisible({ timeout: 60_000 });
      await expect(panel).toContainText(item.expected);
    });
  }
  test("rejects a noninvertible input, computes in Geometry and audits all broker records", async () => {
    // CI's dev server can spend several seconds per UI action while switching to Geometry.
    test.setTimeout(300_000);
    await panel.getByLabel("Operation").selectOption("sage.numberTheory.modInverse");
    await panel.getByLabel("Integer", { exact: true }).fill("2");
    await panel.getByLabel("Modulus (greater than 1)").fill("4");
    await panel.getByRole("button", { name: "Run", exact: true }).click();
    await expect(panel).toContainText("does not exist", { timeout: 60_000 });
  
    const geometry = await openGeometryServices(page);
    await expect(geometry.getByLabel("Services preset")).toHaveValue("All");
    await geometry.getByLabel("Operation").selectOption("sage.groebner.compute");
    await expect(geometry.getByLabel("SageMath backend")).toHaveValue("docker");
    await geometry.getByRole("button", { name: "Run", exact: true }).click();
    await expect(geometry).toContainText("y^2 - 1/2", { timeout: 60_000 });
  
    await page.getByTestId("top-compute-center-button").click();
    const jobs = page.getByTestId("compute-center").getByRole("region", { name: "Broker jobs" });
    for (const item of cases) {
      const recorded = jobs.getByText(item.job, { exact: true }).locator("../..").filter({ hasText: /completed/i });
      const expectedCount = item.operation === "sage.groebner.compute" ? 2 : 1;
      await expect(recorded).toHaveCount(expectedCount);
      for (let index = 0; index < expectedCount; index++) {
        await expect(recorded.nth(index)).toContainText("sage-docker");
      }
    }
    const inverseJobs = jobs.getByText("Modular inverse", { exact: true });
    await expect(inverseJobs).toHaveCount(2);
    const inverseRecords = inverseJobs.locator("../..");
    await expect(inverseRecords.filter({ hasText: /completed/i })).toHaveCount(1);
    const failedInverse = inverseRecords.filter({ hasText: /failed/i });
    await expect(failedInverse).toHaveCount(1);
    await expect(failedInverse).toContainText("does not exist");
  });
});
