import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from './helpers/surfaceAppHarness';

async function openFamilies(ctx: LaunchedSurfaceApp) {
  const { page } = ctx;
  await resetSurfaceAppState(page);
  await resizeSurfaceAppWindow(ctx, 1600, 1000);
  await page.getByTestId('workspace-nav-complex_analysis').click();
  await page.getByRole('banner').getByRole('button', {name:'Complex map', exact:true}).click();
  const panel = page.getByTestId('complex-map-controls');
  const lab = panel.getByTestId('complex-map-workbench');
  await lab.getByRole('button', {name:'Families', exact:true}).click();
  const ready = () => expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls', {timeout:30000});
  return { panel, lab, ready };
}

test('exports and reopens a moving-pole comparison in a fresh desktop profile', async ({}, testInfo) => {
  test.setTimeout(240_000);
  const artifactPath = testInfo.outputPath('math3d-family-comparison.json');
  const first = await launchSurfaceApp({MATH3D_E2E:'1'});
  try {
    const { panel, lab, ready } = await openFamilies(first);
    const save = lab.getByRole('button', {name:'Save comparison snapshot', exact:true});
    await lab.getByLabel('Parameter family', {exact:true}).selectOption('2');
    await lab.getByLabel('Family parameter', {exact:true}).fill('0.5');
    await panel.getByLabel('Re(z) min', {exact:true}).fill('-1.5');
    await panel.getByLabel('Value scale', {exact:true}).fill('2');
    await panel.getByLabel('Complex map representation', {exact:true}).selectOption('both');
    await ready();
    await save.click();
    await lab.getByLabel('Family parameter', {exact:true}).fill('0.75');
    await ready();
    await save.click();
    await first.app.evaluate(({session}, target) => session.defaultSession.once('will-download', (_event, item) => item.setSavePath(target)), artifactPath);
    await lab.getByRole('button', {name:'Export comparison', exact:true}).click();
    await expect.poll(async () => (await readFile(artifactPath).catch(() => null))?.length ?? 0).toBeGreaterThan(0);
  } finally { await closeSurfaceApp(first); }

  const payload = await readFile(artifactPath, 'utf8');
  expect(Buffer.byteLength(payload)).toBeLessThan(16 * 1024);
  expect(JSON.parse(payload)).toMatchObject({format:'math3d.complex-family-comparison', version:1, snapshots:[
    {family:'moving-pole', parameter:.5}, {family:'moving-pole', parameter:.75},
  ]});
  expect(payload).not.toMatch(/surfaceLines|snapshotGaps/);

  const fresh = await launchSurfaceApp({MATH3D_E2E:'1'});
  try {
    expect(fresh.profileDir).not.toBe(first.profileDir);
    const { panel, lab, ready } = await openFamilies(fresh);
    await expect(lab.getByRole('button', {name:'Restore snapshot 1', exact:true})).toHaveCount(0);
    await panel.getByRole('button', {name:'exp(z)', exact:true}).click();
    await ready();
    await panel.getByLabel('Probe real coordinate', {exact:true}).fill('0.5');
    await panel.getByLabel('Probe imaginary coordinate', {exact:true}).fill('0.25');
    await panel.getByRole('button', {name:'Inspect coordinates', exact:true}).click();
    const pinned = panel.getByTestId('complex-map-point-values');
    await expect(pinned).toHaveAttribute('data-u', '0.5');
    const functionInput = panel.getByLabel('Complex map function', {exact:true});
    const [chooser] = await Promise.all([
      fresh.page.waitForEvent('filechooser'), lab.getByRole('button', {name:'Open comparison', exact:true}).click(),
    ]);
    await chooser.setFiles(artifactPath);
    await expect(lab.getByRole('button', {name:'Open and recompute'})).toBeVisible();
    await expect(lab.getByRole('button', {name:'Restore snapshot 1', exact:true})).toHaveCount(0);
    await lab.getByRole('button', {name:'Open and recompute'}).click();
    const locate = lab.getByRole('button', {name:'Locate Snapshot 1 gap 1 at Im(z) = 0', exact:true});
    await locate.click({timeout:30000});
    const comparison = lab.getByRole('region', {name:'Saved gap comparison'});
    await expect(comparison).toContainText('Separate from all reported ranges in Snapshot 2.');
    const ranges = await comparison.getByTestId('complex-map-gap-band').evaluateAll(elements =>
      elements.map(element => [Number(element.getAttribute('data-from')), Number(element.getAttribute('data-to'))]));
    expect(ranges).toHaveLength(2);
    expect(ranges[0][0]).toBeLessThanOrEqual(-.5);
    expect(ranges[0][1]).toBeGreaterThanOrEqual(-.5);
    expect(ranges[1][0]).toBeLessThanOrEqual(-.75);
    expect(ranges[1][1]).toBeGreaterThanOrEqual(-.75);
    expect(ranges[1][1]).toBeLessThan(ranges[0][0]);
    await expect(functionInput).toHaveValue('exp(z)');
    await expect(pinned).toHaveAttribute('data-u', '0.5');
    await expect(pinned).toHaveAttribute('data-v', '0.25');
    await expect(panel.getByRole('button', {name:'Unpin point', exact:true})).toBeEnabled();

    const file = lab.getByLabel('Complex family comparison file', {exact:true});
    for (const [text, expected] of [['{','valid JSON'], [' '.repeat(16*1024+1),'16 KiB'],
      [JSON.stringify({...JSON.parse(payload), version:99}),'version is unsupported']] as const) {
      await file.setInputFiles({name:'invalid.json', mimeType:'application/json', buffer:Buffer.from(text)});
      await expect(lab.getByRole('alert')).toContainText(expected);
      await expect(comparison.getByTestId('complex-map-gap-band')).toHaveCount(2);
      await expect(functionInput).toHaveValue('exp(z)');
    }

    await lab.getByRole('button', {name:'Restore snapshot 1', exact:true}).click();
    await ready();
    await expect(lab.getByLabel('Family parameter', {exact:true})).toHaveValue('0.5');
    await expect(panel.getByLabel('Re(z) min', {exact:true})).toHaveValue('-1.5');
    await expect(panel.getByLabel('Value scale', {exact:true})).toHaveValue('2');
    await expect(panel.getByLabel('Complex map representation', {exact:true})).toHaveValue('both');
  } finally { await closeSurfaceApp(fresh); }
});
