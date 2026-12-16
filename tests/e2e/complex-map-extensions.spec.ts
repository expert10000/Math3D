import { expect,test } from '@playwright/test';
import {readFile} from 'node:fs/promises';
import type {AnalysisResultEnvelope} from '@math3d/core';
import {closeSurfaceApp,launchSurfaceApp,resetSurfaceAppState,resizeSurfaceAppWindow} from './helpers/surfaceAppHarness';

test('native Contours survives Residue Lab publication, a portable Project and a new source',async({},testInfo)=>{
  test.setTimeout(300_000);
  const projectPath=testInfo.outputPath('complex-contours.math3d.project-package.json');
  const sourceApp=await launchSurfaceApp({MATH3D_E2E:'1'});
  const contourList='complex-map-saved-contours';
  const integralId='complex-map-contour-integral';
  const windingId='complex-map-contour-winding';
  let trianglePath:string|null=null;
  try{
    const {page}=sourceApp;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(sourceApp,1700,1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button',{name:'Complex map',exact:true}).click();
    const panel=page.getByTestId('complex-map-controls'),lab=panel.getByTestId('complex-map-workbench');
    await panel.getByRole('button',{name:'1/z',exact:true}).click();
    await expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls',{timeout:30000});
    await lab.getByRole('button',{name:'Contours',exact:true}).click();
    const saved=lab.getByTestId(contourList),open=saved.getByRole('combobox');
    const radius=lab.getByLabel('Contour radius',{exact:true});
    const integral=lab.getByTestId(integralId),winding=lab.getByTestId(windingId);
    await lab.getByLabel('Contour center real',{exact:true}).fill('1.2');
    await radius.fill('0.45');
    await expect(winding).toHaveText('Image winding about 0: 0');
    await saved.getByRole('button',{name:'Save contour',exact:true}).click();
    await expect(open).toHaveValue('map-contour-1');

    await lab.getByLabel('Contour shape',{exact:true}).selectOption('polygon');
    await lab.getByRole('button',{name:'Clear vertices',exact:true}).click();
    await expect(saved.getByRole('button',{name:'Save contour',exact:true})).toBeDisabled();
    const plane=panel.getByTestId('complex-map-z-plane');
    await plane.scrollIntoViewIfNeeded();
    const box=(await plane.boundingBox())!;
    // Default [-2, 2] domain displayed with the linked plane's 8% margin.
    for (const [re,im] of [[-.5,-.5],[0,.5],[.5,-.5]]) {
      await plane.click({position:{x:box.width*(.5+.8*re/4.32),y:box.height*(.5-.8*im/4.32)}});
    }
    await lab.getByRole('button',{name:'Finish contour',exact:true}).click();
    await expect(integral).toContainText('− 6.2832i',{timeout:30000});
    await expect(winding).toHaveText('Image winding about 0: 1');
    await expect(panel.getByTestId('complex-map-z-lab-path')).toHaveCount(1);
    trianglePath=await panel.getByTestId('complex-map-z-lab-path').getAttribute('d');
    await saved.getByRole('button',{name:'Save contour',exact:true}).click();
    await expect(open).toHaveValue('map-contour-2');

    const revision=await saved.getAttribute('data-document-revision');
    await open.selectOption('map-contour-1');
    await expect(saved).toHaveAttribute('data-document-revision',revision!);
    await expect(radius).toHaveValue('0.45');
    await radius.fill('0.4');
    await saved.getByRole('button',{name:'Replace saved contour',exact:true}).click();
    await expect(saved.getByRole('status')).toHaveText('Saved contour updated.');
    await radius.fill('0.8');
    await saved.getByRole('button',{name:'Reload saved contour',exact:true}).click();
    await expect(radius).toHaveValue('0.4');
    await expect(open.locator('option:not([disabled])')).toHaveCount(2);

    const workspace = page.getByRole('banner');
    await workspace.getByRole('button',{name:'Residue Lab',exact:true}).click();
    await page.getByRole('button',{name:'1/z',exact:true}).click();
    await page.getByRole('button',{name:'Residue',exact:true}).last().click();
    await page.getByRole('tablist',{name:'Inspector categories'}).getByRole('tab',{name:'Provenance'}).click();
    await page.getByRole('combobox',{name:'Provenance view'}).selectOption('residue');
    await page.getByTestId('publish-complex-numerical-result').click();
    await expect(page.getByTestId('complex-numerical-result-inspector')).toContainText(/Analyzed paths 1 · Integral -?0\.0000 \+ 6\.2832i/);
    await page.getByTestId('analyze-complex-exact-mvp').click();
    const exact=page.getByTestId('complex-exact-result-inspector');
    await expect(exact).toContainText('0: pole, order 1, residue 1');
    await expect(exact).toContainText(/Analyzed paths 1 · Integral -?0\.0000 \+ 6\.2832i/);
    await workspace.getByRole('button',{name:'Complex map',exact:true}).click();
    await expect(open.locator('option:not([disabled])')).toHaveCount(2);

    await page.getByTestId('projects-toggle').click();
    const project=page.getByTestId('project-explorer-panel');
    await project.getByTestId('project-title').fill('Contour experiments');
    await project.getByTestId('project-save').click();
    await expect(project.getByTestId('project-message')).toContainText('Saved',{timeout:30000});
    await sourceApp.app.evaluate(({session},target)=>session.defaultSession.once('will-download',(_event,item)=>item.setSavePath(target)),projectPath);
    await project.getByTestId('project-export-resources').click();
    await expect.poll(async()=>(await readFile(projectPath,'utf8').catch(()=>'')).includes('map-contour-2'),{timeout:30000}).toBe(true);
    const exported=await readFile(projectPath,'utf8');
    expect(exported).not.toContain('bakedFromParam:Complex_Map');
    const bundle:{project:{workspace:{results:AnalysisResultEnvelope[]}}}=JSON.parse(exported);
    const operations=bundle.project.workspace.results.map(result=>result.provenance.operation);
    for (const type of ['complex.numerical-analysis','complex.adaptive-contour']) {
      expect(operations).toContainEqual(expect.objectContaining({
        type,
        parameters:expect.objectContaining({contourIds:['explorer-analysis-path-1']}),
      }));
    }
  }finally{await closeSurfaceApp(sourceApp);}

  const fresh=await launchSurfaceApp({MATH3D_E2E:'1'});
  try{
    const {page}=fresh;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(fresh,1700,1050);
    await page.getByTestId('projects-toggle').click();
    const project=page.getByTestId('project-explorer-panel');
    await project.getByTestId('project-import-file').setInputFiles(projectPath);
    await expect(project.getByTestId('project-import-open')).toBeEnabled({timeout:30000});
    await project.getByTestId('project-import-open').click();
    await page.getByTestId('project-viewer-document').selectOption({label:'f(z) = 1/z'},{timeout:30000});
    await page.getByRole('button',{name:'Close project explorer',exact:true}).click();
    const panel=page.getByTestId('complex-map-controls'),lab=panel.getByTestId('complex-map-workbench');
    const saved=lab.getByTestId(contourList),open=saved.getByRole('combobox');
    const integral=lab.getByTestId(integralId),winding=lab.getByTestId(windingId);
    await expect(open).toHaveValue('map-contour-1',{timeout:30000});
    await expect(open.locator('option:not([disabled])')).toHaveCount(2);
    await expect(lab.getByLabel('Contour center real',{exact:true})).toHaveValue('1.2');
    await expect(lab.getByLabel('Contour radius',{exact:true})).toHaveValue('0.4');
    await expect(winding).toHaveText('Image winding about 0: 0',{timeout:30000});
    const shown=await integral.textContent();
    const components=shown?.match(/≈ (\S+) [−+] (\S+)i/);
    expect(components).toBeTruthy();
    expect(Math.hypot(Number(components![1]),Number(components![2]))).toBeLessThan(1e-7);
    await expect(panel.getByTestId('complex-map-z-lab-path')).toHaveCount(1);

    await open.selectOption('map-contour-2');
    await expect(lab.getByText('3 vertices',{exact:true})).toBeVisible();
    await expect(integral).toContainText('− 6.2832i',{timeout:30000});
    await expect(winding).toHaveText('Image winding about 0: 1');
    await expect(panel.getByTestId('complex-map-z-lab-path')).toHaveAttribute('d',trianglePath!);
    await panel.getByRole('checkbox',{name:'Live update',exact:true}).uncheck();
    await panel.getByLabel('Complex map function',{exact:true}).fill('2/z');
    await expect(integral).toHaveCount(0);
    await panel.getByRole('button',{name:'Build surface',exact:true}).click();
    await expect(integral).toContainText('− 12.566i',{timeout:30000});
    await expect(winding).toHaveText('Image winding about 0: 1');
    await expect(open.locator('option:not([disabled])')).toHaveCount(2);
    await open.selectOption('map-contour-1');
    await expect(lab.getByLabel('Contour radius',{exact:true})).toHaveValue('0.4');
    await expect(winding).toHaveText('Image winding about 0: 0');
  }finally{await closeSurfaceApp(fresh);}
});

test('Complex Map compares two saved contours without changing the working path', async () => {
  test.setTimeout(360_000);
  const ctx = await launchSurfaceApp({ MATH3D_E2E: '1' });
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button', { name: 'Complex map', exact: true }).click();
    const panel = page.getByTestId('complex-map-controls');
    const lab = panel.getByTestId('complex-map-workbench');
    await panel.getByRole('button', { name: '1/z', exact: true }).click();
    const ready = () => expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls', { timeout: 30000 });
    await ready();
    await lab.getByRole('button', { name: 'Contours', exact: true }).click();
    const shape = lab.getByLabel('Contour shape', { exact: true });
    const center = lab.getByLabel('Contour center real', { exact: true });
    const radius = lab.getByLabel('Contour radius', { exact: true });
    const saved = lab.getByTestId('complex-map-saved-contours');
    const opened = saved.getByRole('combobox', { name: 'Open saved contour', exact: true });
    const save = saved.getByRole('button', { name: 'Save contour', exact: true });
    await center.fill('1.2');
    await radius.fill('0.4');
    await save.click();
    await expect(opened).toHaveValue('map-contour-1');

    await shape.selectOption('polygon');
    await lab.getByRole('button', { name: 'Clear vertices', exact: true }).click();
    const plane = panel.getByTestId('complex-map-z-plane');
    await plane.scrollIntoViewIfNeeded();
    const box = (await plane.boundingBox())!;
    // The default [-2, 2] domain has an 8% margin in the linked plane.
    for (const [re, im] of [[-.5, -.5], [0, .5], [.5, -.5]]) {
      await plane.click({ position: { x: box.width * (.5 + .8 * re / 4.32), y: box.height * (.5 - .8 * im / 4.32) } });
    }
    await lab.getByRole('button', { name: 'Finish contour', exact: true }).click();
    await save.click();
    await expect(opened).toHaveValue('map-contour-2');

    await shape.selectOption('circle');
    await center.fill('0.4');
    await save.click();
    await expect(opened).toHaveValue('map-contour-3');
    await radius.fill('0.62');
    await expect(lab.getByTestId('complex-map-contour-integral')).toContainText('+ 6.2832i');
    const revision = await saved.getAttribute('data-document-revision');

    const comparison = lab.getByRole('region', { name: 'Compare saved contours' });
    const selectA = comparison.getByRole('combobox', { name: 'Contour A', exact: true });
    const selectB = comparison.getByRole('combobox', { name: 'Contour B', exact: true });
    const results = comparison.getByTestId('complex-map-contour-comparison-results');
    const a = results.getByTestId('complex-map-contour-comparison-a');
    const b = results.getByTestId('complex-map-contour-comparison-b');
    const difference = results.getByTestId('complex-map-contour-comparison-difference');
    const pathA = plane.getByTestId('complex-map-z-comparison-path-a');
    const pathB = plane.getByTestId('complex-map-z-comparison-path-b');
    await selectA.selectOption('map-contour-1');
    await expect(selectB.locator('option[value="map-contour-1"]')).toHaveAttribute('disabled', '');
    await selectB.selectOption('map-contour-2');
    await expect(difference).toContainText('− 6.2832i');
    await expect(a).toContainText('Image winding about 0: 0');
    await expect(b).toContainText('Image winding about 0: 1');
    await expect(a).toContainText('Estimated quadrature error');
    await expect(b).toContainText('Estimated quadrature error');
    const components = (await a.getByText(/^Integral ≈/).innerText()).match(/≈ (\S+) [−+] (\S+)i/);
    expect(components).toBeTruthy();
    expect(Math.hypot(Number(components![1]), Number(components![2]))).toBeLessThan(1e-7);
    await expect(b).toContainText('− 6.2832i');
    await expect(pathA).toHaveText('A');
    await expect(pathB).toHaveText('B');
    const originalA = await pathA.locator('path').getAttribute('d');
    const originalB = await pathB.locator('path').getAttribute('d');

    await selectB.selectOption('map-contour-3');
    await expect(a).toContainText('Integral ≈');
    await expect(b).toContainText('A known pole lies on or near the contour.');
    await expect(b).toContainText('Image winding about 0: unresolved');
    await expect(difference).toContainText('unavailable until both integrals qualify');
    await selectB.selectOption('map-contour-2');
    await selectB.selectOption('map-contour-3');
    await selectB.selectOption('map-contour-2');
    await expect(difference).toContainText('− 6.2832i');
    await expect(pathA.locator('path')).toHaveAttribute('d', originalA!);
    await expect(pathB.locator('path')).toHaveAttribute('d', originalB!);
    await expect(radius).toHaveValue('0.62');
    await expect(opened).toHaveValue('map-contour-3');
    await expect(saved).toHaveAttribute('data-document-revision', revision!);

    await panel.getByLabel('Live update', { exact: true }).uncheck();
    await panel.getByLabel('Complex map function', { exact: true }).fill('2/z');
    await expect(results).toHaveCount(0);
    await expect(pathA).toHaveCount(0);
    await expect(pathB).toHaveCount(0);
    await expect(comparison.getByRole('status')).toContainText('Build the current map');
    await panel.getByRole('button', { name: 'Build surface', exact: true }).click();
    await ready();
    await expect(difference).toContainText('− 12.566i');
    await expect(pathA.locator('path')).toHaveAttribute('d', originalA!);
    await expect(pathB.locator('path')).toHaveAttribute('d', originalB!);
    await expect(opened).toHaveValue('map-contour-3');
    await expect(radius).toHaveValue('0.62');
    await saved.getByRole('button', { name: 'Reload saved contour', exact: true }).click();
    await expect(radius).toHaveValue('0.4');
  } finally { await closeSurfaceApp(ctx); }
});

test('Complex Map counts preimages of W targets inside a saved polygon in either orientation', async () => {
  test.setTimeout(300_000);
  const ctx = await launchSurfaceApp({ MATH3D_E2E: '1' });
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button', { name: 'Complex map', exact: true }).click();
    const panel = page.getByTestId('complex-map-controls');
    const lab = panel.getByTestId('complex-map-workbench');
    const ready = () => expect(panel.getByTestId('complex-map-build-status'))
      .toHaveText('Surface matches controls', { timeout: 30000 });
    await panel.getByRole('button', { name: '1/z', exact: true }).click();
    await ready();
    await panel.getByRole('checkbox', { name: 'Live update', exact: true }).uncheck();
    await panel.getByLabel('Complex map function', { exact: true }).fill('(z^2-1)/z');
    await panel.getByRole('button', { name: 'Build surface', exact: true }).click();
    await ready();
    await lab.getByRole('button', { name: 'Contours', exact: true }).click();
    await lab.getByLabel('Contour shape', { exact: true }).selectOption('polygon');

    const plane = panel.getByTestId('complex-map-z-plane');
    const study = lab.getByRole('region', { name: 'Preimages inside saved contour' });
    const saved = lab.getByTestId('complex-map-saved-contours');
    const save = saved.getByRole('button', { name: 'Save contour', exact: true });
    const opened = saved.getByRole('combobox', { name: 'Open saved contour', exact: true });
    const result = study.getByTestId('complex-map-preimage-result');
    const run = study.getByRole('button', { name: 'Count preimages', exact: true });
    const targetRe = study.getByLabel('Target Re(w)', { exact: true });
    const targetIm = study.getByLabel('Target Im(w)', { exact: true });
    const signedWinding = lab.getByTestId('complex-map-contour-winding');
    const integral = lab.getByTestId('complex-map-contour-integral');
    const vertices = [
      [-1.5, -.5], [-.5, -.5], [-.5, .5], [.5, .5], [.5, -.5], [1.5, -.5], [1.5, 1.5], [-1.5, 1.5],
    ];
    const draw = async (points: number[][]) => {
      await lab.getByRole('button', { name: 'Clear vertices', exact: true }).click();
      await expect(result).toHaveCount(0);
      await plane.scrollIntoViewIfNeeded();
      const box = (await plane.boundingBox())!;
      // The default [-2, 2] domain has an 8% margin in the linked plane.
      for (const [re, im] of points) {
        await plane.click({ position: { x: box.width * (.5 + .8 * re / 4.32), y: box.height * (.5 - .8 * im / 4.32) } });
      }
      await lab.getByRole('button', { name: 'Finish contour', exact: true }).click();
      await save.click();
    };

    await draw(vertices);
    await expect(opened).toHaveValue('map-contour-1');
    await expect(signedWinding).toHaveText('Image winding about 0: 2');
    const originalIntegral = await integral.textContent();
    await run.click();
    await expect(result).toContainText('Image winding about target: 2');
    await expect(result).toContainText('Enclosed pole multiplicity: 0');
    await expect(result).toContainText('Estimated preimages: 2');
    await expect(integral).toHaveText(originalIntegral!);

    // Use the actual clicked boundary vertex so pixel rounding cannot move the target off the contour.
    const path = plane.getByTestId('complex-map-z-lab-path');
    await expect(path).toHaveCount(1, { timeout: 30000 });
    const [sx, sy] = (await path.getAttribute('d'))!.split(' ')[0].slice(1).split(',').map(Number);
    const re = (sx - 120) * 4.32 / 192, im = (120 - sy) * 4.32 / 192;
    const magnitudeSquared = re * re + im * im;
    await targetRe.fill(String(re - re / magnitudeSquared));
    await targetIm.fill(String(im + im / magnitudeSquared));
    await run.click();
    await expect(result).toContainText('Estimated preimages: unresolved');
    await expect(result).toContainText('The target lies on or near the mapped polygon.');

    await draw([...vertices].reverse());
    await expect(opened).toHaveValue('map-contour-2');
    await expect(signedWinding).toHaveText('Image winding about 0: -2');
    await targetRe.fill('0');
    await targetIm.fill('0');
    await run.click();
    await expect(result).toContainText('Image winding about target: 2');
    await expect(result).toContainText('Enclosed pole multiplicity: 0');
    await expect(result).toContainText('Estimated preimages: 2');

    await draw([[-1.2, -.8], [1.2, .8], [-1.2, .8], [1.2, -.8]]);
    await expect(opened).toHaveValue('map-contour-3');
    await expect(result).toContainText('Estimated preimages: unresolved');
    await expect(result).toContainText('The saved polygon crosses or touches itself.');
    await opened.selectOption('map-contour-1');
    await expect(result).toContainText('Estimated preimages: 2');
    await expect(integral).toHaveText(originalIntegral!);
  } finally { await closeSurfaceApp(ctx); }
});

test('Complex Map locates and pins preimages inside a qualified saved contour', async () => {
  test.setTimeout(300_000);
  const ctx = await launchSurfaceApp({ MATH3D_E2E: '1' });
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button', { name: 'Complex map', exact: true }).click();
    const panel = page.getByTestId('complex-map-controls');
    const lab = panel.getByTestId('complex-map-workbench');
    const ready = () => expect(panel.getByTestId('complex-map-build-status'))
      .toHaveText('Surface matches controls', { timeout: 30000 });
    await panel.getByRole('button', { name: 'z^2', exact: true }).click();
    await ready();
    await panel.getByRole('checkbox', { name: 'Live update', exact: true }).uncheck();
    await panel.getByText('Sheets, sampling & clipping', { exact: true }).click();
    await panel.getByLabel('Samples u', { exact: true }).fill('24');
    await panel.getByLabel('Samples v', { exact: true }).fill('24');
    await panel.getByText('Sheets, sampling & clipping', { exact: true }).click();
    const setFunction = async (value: string) => {
      const input = panel.getByLabel('Complex map function', { exact: true });
      await input.scrollIntoViewIfNeeded();
      await input.fill(value);
      await panel.getByRole('button', { name: 'Build surface', exact: true }).click();
      await ready();
    };
    await setFunction('z^3-z');
    await lab.getByRole('button', { name: 'Contours', exact: true }).click();
    const shape = lab.getByLabel('Contour shape', { exact: true });
    await shape.selectOption('polygon');
    await lab.getByRole('button', { name: 'Clear vertices', exact: true }).click();
    const plane = panel.getByTestId('complex-map-z-plane');
    await plane.scrollIntoViewIfNeeded();
    const box = (await plane.boundingBox())!;
    // The default [-2, 2] domain has an 8% margin in the linked plane.
    for (const [re, im] of [[-1.5, -.5], [-.5, -.5], [-.5, .5], [.5, .5], [.5, -.5], [1.5, -.5], [1.5, 1.5], [-1.5, 1.5]]) {
      await plane.click({ position: { x: box.width * (.5 + .8 * re / 4.32), y: box.height * (.5 - .8 * im / 4.32) } });
    }
    await lab.getByRole('button', { name: 'Finish contour', exact: true }).click();
    const saved = lab.getByTestId('complex-map-saved-contours');
    const save = saved.getByRole('button', { name: 'Save contour', exact: true });
    await save.click();

    await panel.getByLabel('Probe real coordinate', { exact: true }).fill('0.8');
    await panel.getByLabel('Probe imaginary coordinate', { exact: true }).fill('0.3');
    await panel.getByRole('button', { name: 'Inspect coordinates', exact: true }).click();
    const point = panel.getByTestId('complex-map-point-values');
    const study = lab.getByRole('region', { name: 'Preimages inside saved contour' });
    const count = study.getByTestId('complex-map-preimage-result');
    const locations = study.getByTestId('complex-map-preimage-locations');
    const candidates = study.getByTestId('complex-map-contour-preimage-candidate');
    const locate = study.getByRole('button', { name: 'Locate preimages', exact: true });
    await study.getByRole('button', { name: 'Count preimages', exact: true }).click();
    await expect(count).toContainText('Estimated preimages: 2');
    await expect(locations).toHaveCount(0);
    await locate.click();
    await expect(candidates).toHaveCount(2);
    await expect(point).toHaveAttribute('data-u', '0.8');
    for (const [i, re] of [-1, 1].entries()) {
      await candidates.nth(i).click();
      await expect.poll(async () => Math.hypot(
        Number(await point.getAttribute('data-u')) - re,
        Number(await point.getAttribute('data-v')),
      )).toBeLessThan(1e-6);
      await expect(panel.getByTestId('complex-map-inverse-residual')).toContainText('converged');
    }

    await saved.getByRole('button', { name: 'Reload saved contour', exact: true }).click();
    await expect(locations).toHaveCount(0);
    await locate.click();
    await expect(candidates).toHaveCount(2);

    await study.getByLabel('Target Re(w)', { exact: true }).fill('1');
    await expect(locations).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});

for (const fixture of [
  { name: 'qualifies one high-multiplicity preimage region', expression: '(z-0.137)^12',
    target: '0', total: 12, counts: [12], pin: 0.137 },
  { name: 'separates simple and repeated preimage regions', expression: 'z^2*(z-1)',
    target: '0', total: 3, counts: [2, 1] },
  { name: 'withholds a region near the saved contour boundary', expression: 'z',
    target: '1.495', total: 1, counts: [] },
]) {
  test(`Complex Map local winding ${fixture.name}`, async () => {
    const ctx = await launchSurfaceApp({ MATH3D_E2E: '1' });
    try {
      const { page } = ctx;
      await resetSurfaceAppState(page);
      await resizeSurfaceAppWindow(ctx, 1440, 900);
      await page.getByTestId('workspace-nav-complex_analysis').click();
      await page.getByRole('banner').getByRole('button', { name: 'Complex map', exact: true }).click();
      const panel = page.getByTestId('complex-map-controls');
      await panel.getByRole('checkbox', { name: 'Live update', exact: true }).uncheck();
      await panel.getByLabel('Map input', { exact: true }).selectOption('fz');
      await panel.getByText('Sheets, sampling & clipping', { exact: true }).click();
      await panel.getByLabel('Samples u', { exact: true }).fill('24');
      await panel.getByLabel('Samples v', { exact: true }).fill('24');
      if (fixture.pin !== undefined) {
        await panel.getByRole('checkbox', { name: 'Clip displayed |w|', exact: true }).check();
        await panel.getByLabel('Display magnitude limit', { exact: true }).fill('10');
      }
      await panel.getByText('Sheets, sampling & clipping', { exact: true }).click();
      if (fixture.pin !== undefined) {
        for (const [label, bound] of [['Re(z) min', '-1.6'], ['Re(z) max', '1.6'], ['Im(z) min', '-1.6'], ['Im(z) max', '1.6']]) {
          await panel.getByLabel(label, { exact: true }).fill(bound);
        }
      }
      await panel.getByLabel('Complex map function', { exact: true }).fill(fixture.expression);
      await panel.getByRole('button', { name: 'Build surface', exact: true }).click();
      await expect(panel.getByTestId('complex-map-build-status'))
        .toHaveText('Surface matches controls', { timeout: 30000 });

      const lab = panel.getByTestId('complex-map-workbench');
      await lab.getByRole('button', { name: 'Contours', exact: true }).click();
      await lab.getByLabel('Contour shape', { exact: true }).selectOption('circle');
      await lab.getByLabel('Contour radius', { exact: true }).fill('1.5');
      await lab.getByRole('button', { name: 'Save contour', exact: true }).click();
      const study = lab.getByRole('region', { name: 'Preimages inside saved contour' });
      await study.getByLabel('Target Re(w)', { exact: true }).fill(fixture.target);
      await study.getByRole('button', { name: 'Count preimages', exact: true }).click();
      await expect(study.getByTestId('complex-map-preimage-result')).toContainText(`Estimated preimages: ${fixture.total}`);
      await study.getByRole('button', { name: 'Locate preimages', exact: true }).click();
      const locations = study.getByTestId('complex-map-preimage-locations');
      const candidates = study.getByTestId('complex-map-contour-preimage-candidate');
      await expect(candidates).toHaveCount(fixture.counts.length);
      for (const [index, count] of fixture.counts.entries()) {
        await expect(candidates.nth(index)).toContainText(`local count ${count}`);
      }
      if (fixture.pin !== undefined) {
        const expected = fixture.pin;
        await expect(candidates.first()).toContainText('radius 0.00600');
        await candidates.first().click();
        const point = panel.getByTestId('complex-map-point-values');
        await expect.poll(async () => Math.hypot(
          Number(await point.getAttribute('data-u')) - expected,
          Number(await point.getAttribute('data-v')),
        )).toBeLessThan(.006);
      }
      if (fixture.counts.length === 0) {
        await expect(locations).toContainText('Regions too close to the saved boundary were withheld.');
      }
    } finally { await closeSurfaceApp(ctx); }
  });
}

test('Complex Map counts preimages of W targets inside a saved circle', async () => {
  test.setTimeout(300_000);
  const ctx = await launchSurfaceApp({ MATH3D_E2E: '1' });
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button', { name: 'Complex map', exact: true }).click();
    const panel = page.getByTestId('complex-map-controls');
    const lab = panel.getByTestId('complex-map-workbench');
    await panel.getByRole('button', { name: '1/z', exact: true }).click();
    await expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls', { timeout: 30000 });
    await lab.getByRole('button', { name: 'Contours', exact: true }).click();
    const study = lab.getByRole('region', { name: 'Preimages inside saved contour' });
    await expect(study).toContainText('Save or open a circle');
    const saved = lab.getByTestId('complex-map-saved-contours');
    await saved.getByRole('button', { name: 'Save contour', exact: true }).click();
    const opened = saved.getByRole('combobox', { name: 'Open saved contour', exact: true });
    await expect(opened).toHaveValue('map-contour-1');
    const revision = await saved.getAttribute('data-document-revision');

    await panel.getByLabel('Probe real coordinate', { exact: true }).fill('0.75');
    await panel.getByLabel('Probe imaginary coordinate', { exact: true }).fill('0.25');
    await panel.getByRole('button', { name: 'Inspect coordinates', exact: true }).click();
    const pin = panel.getByTestId('complex-map-point-values');
    await expect(pin).toHaveAttribute('data-u', '0.75');
    await expect(panel.getByRole('button', { name: 'Unpin point', exact: true })).toBeEnabled();
    const integral = lab.getByTestId('complex-map-contour-integral');
    await expect(integral).toContainText('+ 6.2832i');
    const originalIntegral = await integral.textContent();
    const targetInput = study.getByLabel('Target Re(w)', { exact: true });
    const run = study.getByRole('button', { name: 'Count preimages', exact: true });
    const result = study.getByTestId('complex-map-preimage-result');
    const target = panel.getByTestId('complex-map-w-plane').getByTestId('complex-map-preimage-target');

    await targetInput.fill('0.5');
    await run.click();
    await expect(result).toContainText('Image winding about target: -1');
    await expect(result).toContainText('Enclosed pole multiplicity: 1');
    await expect(result).toContainText('Estimated preimages: 0');
    await expect(target.locator('title')).toHaveText('Preimage count target 0.5 + 0i');

    await targetInput.fill('2');
    await expect(result).toHaveCount(0);
    await run.click();
    await expect(result).toContainText('Image winding about target: 0');
    await expect(result).toContainText('Estimated preimages: 1');

    await targetInput.fill('1');
    await run.click();
    await expect(result).toContainText('Image winding about target: unresolved');
    await expect(result).toContainText('Estimated preimages: unresolved');
    await expect(result).toContainText('The target lies on or near the mapped circle.');
    await expect(integral).toHaveText(originalIntegral!);
    await expect(pin).toHaveAttribute('data-u', '0.75');
    await expect(pin).toHaveAttribute('data-v', '0.25');
    await expect(panel.getByRole('button', { name: 'Unpin point', exact: true })).toBeEnabled();
    await expect(opened).toHaveValue('map-contour-1');
    await expect(saved).toHaveAttribute('data-document-revision', revision!);
    await expect(panel.getByLabel('Complex map function', { exact: true })).toHaveValue('1/z');

    const radius = lab.getByLabel('Contour radius', { exact: true });
    await radius.fill('0.9');
    await expect(study).toContainText('Reload the saved contour or replace it');
    await expect(result).toHaveCount(0);
    await saved.getByRole('button', { name: 'Reload saved contour', exact: true }).click();
    await expect(radius).toHaveValue('1');
    await expect(saved).toHaveAttribute('data-document-revision', revision!);
  } finally { await closeSurfaceApp(ctx); }
});

test('Complex Map highlights the closest sampled boundary approach in both planes', async () => {
  test.setTimeout(300_000);
  const startupTimeout = process.env.VITE_DEV_SERVER_URL ? 120_000 : undefined;
  const ctx = await launchSurfaceApp({ MATH3D_E2E: '1' }, undefined, startupTimeout);
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button', { name: 'Complex map', exact: true }).click();
    const panel = page.getByTestId('complex-map-controls');
    const lab = panel.getByTestId('complex-map-workbench');
    await panel.getByRole('button', { name: '1/z', exact: true }).click();
    await expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls', { timeout: 30000 });
    await lab.getByRole('button', { name: 'Contours', exact: true }).click();
    await lab.getByTestId('complex-map-saved-contours').getByRole('button', { name: 'Save contour', exact: true }).click();

    const study = lab.getByRole('region', { name: 'Preimages inside saved contour' });
    const targetRe = study.getByLabel('Target Re(w)', { exact: true });
    const targetIm = study.getByLabel('Target Im(w)', { exact: true });
    const countResult = study.getByTestId('complex-map-preimage-result');
    const find = study.getByRole('button', { name: 'Find closest boundary approach', exact: true });
    const gap = study.getByTestId('complex-map-boundary-gap');
    const zMarker = panel.getByTestId('complex-map-z-boundary-approach');
    const wMarker = panel.getByTestId('complex-map-w-boundary-approach');
    await targetRe.fill('0.6');
    await targetIm.fill('0.8');
    await study.getByRole('button', { name: 'Count preimages', exact: true }).click();
    await expect(countResult).toContainText('Estimated preimages: unresolved');
    await find.click();
    await expect(gap).toBeVisible();
    expect(Number(await gap.getAttribute('data-gap'))).toBeLessThan(1e-5);
    await expect(zMarker).toBeVisible();
    await expect(wMarker).toBeVisible();
    expect(Math.hypot(Number(await zMarker.getAttribute('data-re')) - .6, Number(await zMarker.getAttribute('data-im')) + .8))
      .toBeLessThan(1e-5);
    expect(Math.hypot(Number(await wMarker.getAttribute('data-re')) - .6, Number(await wMarker.getAttribute('data-im')) - .8))
      .toBeLessThan(1e-5);
    await expect(countResult).toContainText('Estimated preimages: unresolved');

    await targetRe.fill('0.606');
    await expect(zMarker).toHaveCount(0);
    await expect(wMarker).toHaveCount(0);
    await expect(gap).toHaveCount(0);
    await targetIm.fill('0.808');
    await study.getByRole('button', { name: 'Count preimages', exact: true }).click();
    await expect(countResult).toContainText('Estimated preimages: 1');
    await find.click();
    await expect(gap).toBeVisible();
    expect(Number(await gap.getAttribute('data-gap'))).toBeCloseTo(.01, 6);
    await expect(zMarker).toBeVisible();
    await expect(wMarker).toBeVisible();
  } finally { await closeSurfaceApp(ctx); }
});

test('Complex Map counts and pins preimages around a removable hole', async () => {
  test.setTimeout(300_000);
  const ctx = await launchSurfaceApp({ MATH3D_E2E: '1' });
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button', { name: 'Complex map', exact: true }).click();
    const panel = page.getByTestId('complex-map-controls');
    const lab = panel.getByTestId('complex-map-workbench');
    await panel.getByRole('button', { name: 'z^2', exact: true }).click();
    await expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls', { timeout: 30000 });
    await panel.getByRole('checkbox', { name: 'Live update', exact: true }).uncheck();
    const formula = panel.getByLabel('Complex map function', { exact: true });
    await formula.fill('(z^3-z^2)/(z-1)');
    await panel.getByRole('button', { name: 'Build surface', exact: true }).click();
    await expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls', { timeout: 30000 });
    await lab.getByRole('button', { name: 'Contours', exact: true }).click();
    const radius = lab.getByLabel('Contour radius', { exact: true });
    await radius.fill('1.5');
    const saved = lab.getByTestId('complex-map-saved-contours');
    await saved.getByRole('button', { name: 'Save contour', exact: true }).click();
    await expect(saved.getByRole('combobox', { name: 'Open saved contour', exact: true })).toHaveValue('map-contour-1');
    const revision = await saved.getAttribute('data-document-revision');

    const study = lab.getByRole('region', { name: 'Preimages inside saved contour' });
    const input = study.getByLabel('Target Re(w)', { exact: true });
    const count = study.getByTestId('complex-map-preimage-result');
    const locations = study.getByTestId('complex-map-contour-preimage-candidate');
    const locate = study.getByRole('button', { name: 'Locate preimages', exact: true });
    const pin = panel.getByTestId('complex-map-point-values');
    for (const { target, excluded, roots } of [
      { target: '1', excluded: 1, roots: [-1] },
      { target: '0.25', excluded: 0, roots: [-.5, .5] },
    ]) {
      await input.fill(target);
      await expect(locations).toHaveCount(0);
      await study.getByRole('button', { name: 'Count preimages', exact: true }).click();
      await expect(count).toContainText('Image winding about target: 2');
      await expect(count).toContainText('Excluded hole multiplicity: ' + excluded);
      await expect(count).toContainText('Estimated preimages: ' + roots.length);
      await locate.click();
      await expect(locations).toHaveCount(roots.length);
      for (const [i, re] of roots.entries()) {
        await locations.nth(i).click();
        await expect.poll(async () => Math.hypot(
          Number(await pin.getAttribute('data-u')) - re, Number(await pin.getAttribute('data-v')),
        )).toBeLessThan(1e-6);
      }
    }
    await expect(formula).toHaveValue('(z^3-z^2)/(z-1)');
    await expect(saved).toHaveAttribute('data-document-revision', revision!);

    await radius.fill('1');
    await expect(locations).toHaveCount(0);
    await saved.getByRole('button', { name: 'Replace saved contour', exact: true }).click();
    await expect(count).toContainText('Estimated preimages: unresolved');
    await expect(count).toContainText('A removable point lies on or near the saved circle.');
    await expect(locate).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});

test('Complex Map counts preimages at a tiny output scale and still refuses boundary targets', async () => {
  test.setTimeout(240_000);
  const ctx = await launchSurfaceApp({ MATH3D_E2E: '1' });
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button', { name: 'Complex map', exact: true }).click();
    const panel = page.getByTestId('complex-map-controls');
    const lab = panel.getByTestId('complex-map-workbench');
    const ready = () => expect(panel.getByTestId('complex-map-build-status'))
      .toHaveText('Surface matches controls', { timeout: 30000 });
    await panel.getByRole('button', { name: '1/z', exact: true }).click();
    await ready();
    await panel.getByRole('checkbox', { name: 'Live update', exact: true }).uncheck();
    await panel.getByLabel('Complex map function', { exact: true }).fill('1e-12/z');
    await panel.getByRole('button', { name: 'Build surface', exact: true }).click();
    await ready();
    await lab.getByRole('button', { name: 'Contours', exact: true }).click();
    await expect(lab.getByTestId('complex-map-contour-winding')).toHaveText('Image winding about 0: -1', { timeout: 30000 });
    await lab.getByTestId('complex-map-saved-contours').getByRole('button', { name: 'Save contour', exact: true }).click();

    const study = lab.getByRole('region', { name: 'Preimages inside saved contour' });
    const target = study.getByLabel('Target Re(w)', { exact: true });
    const count = study.getByTestId('complex-map-preimage-result');
    for (const [value, winding, preimages] of [['5e-13', '-1', '0'], ['2e-12', '0', '1'], ['1e-12', 'unresolved', 'unresolved']]) {
      await target.fill(value);
      await study.getByRole('button', { name: 'Count preimages', exact: true }).click();
      await expect(count).toContainText(`Image winding about target: ${winding}`);
      await expect(count).toContainText('Enclosed pole multiplicity: 1');
      await expect(count).toContainText(`Estimated preimages: ${preimages}`);
    }
    await expect(count).toContainText('The target lies on or near the mapped circle.');
  } finally { await closeSurfaceApp(ctx); }
});

test('Complex Map integrates circular arcs and withholds an integral at off-sample pole contact',async()=>{
  test.setTimeout(180_000);
  const ctx=await launchSurfaceApp({MATH3D_E2E:'1'});
  try{
    const {page}=ctx;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx,1700,1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button',{name:'Complex map',exact:true}).click();
    const panel=page.getByTestId('complex-map-controls'),lab=panel.getByTestId('complex-map-workbench');
    const ready=()=>expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls',{timeout:30000});
    const setFunction=async(fExpr:string)=>{
      await panel.getByLabel('Complex map function',{exact:true}).fill(fExpr);
      await panel.getByRole('button',{name:'Build surface',exact:true}).click();
      await ready();
    };
    await panel.getByRole('button',{name:'1/z',exact:true}).click();
    await ready();
    await panel.getByRole('checkbox',{name:'Live update',exact:true}).uncheck();
    await setFunction('1e-5/z');
    await lab.getByRole('button',{name:'Contours',exact:true}).click();
    const result=lab.getByTestId('complex-map-contour-result');
    const integral=result.getByTestId('complex-map-contour-integral');
    await lab.getByLabel('Contour center real',{exact:true}).fill('-0.8');
    await lab.getByLabel('Contour center imaginary',{exact:true}).fill('-0.6');
    await expect(result).toContainText('A known pole lies on or near the contour.');
    await expect(integral).toContainText('unavailable');
    await expect(result.getByTestId('complex-map-contour-winding')).toHaveText('Image winding about 0: unresolved');

    await setFunction('1e-3/z');
    const radius=lab.getByLabel('Contour radius',{exact:true});
    await radius.fill('0.999');
    await expect(result).toContainText('Rational zeros − poles inside: 0');
    await expect(integral).toContainText('≈');
    await radius.fill('1.001');
    await expect(result).toContainText('Rational zeros − poles inside: -1');
    await expect(integral).toContainText('0.0062832i');
  }finally{await closeSurfaceApp(ctx);}
});

test('Complex Map uses parsed rational sums for features and Contours', async () => {
  test.setTimeout(300_000);
  const ctx = await launchSurfaceApp({ MATH3D_E2E: '1' });
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button', { name: 'Complex map', exact: true }).click();
    const panel = page.getByTestId('complex-map-controls');
    const lab = panel.getByTestId('complex-map-workbench');
    const inspector = page.getByTestId('complex-math-inspector');
    const features = panel.getByTestId('complex-map-z-features');
    const winding = lab.getByTestId('complex-map-contour-winding');
    const result = lab.getByTestId('complex-map-contour-result');
    const ready = () => expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls', { timeout: 30000 });
    const setFunction = async (value: string) => {
      await panel.getByLabel('Complex map function', { exact: true }).fill(value);
      await panel.getByRole('button', { name: 'Build surface', exact: true }).click();
      await ready();
      await expect(lab.getByTestId('complex-map-analysis-status')).toHaveAttribute('data-state', 'ready', { timeout: 30000 });
    };
    await panel.getByRole('button', { name: '1/z', exact: true }).click();
    await ready();
    await panel.getByRole('checkbox', { name: 'Live update', exact: true }).uncheck();
    await lab.getByRole('button', { name: 'Contours', exact: true }).click();
    const radius = lab.getByLabel('Contour radius', { exact: true });
    await radius.fill('0.25');

    for (const expression of ['1+1/(z-1)', 'z/(z-1)']) {
      await setFunction(expression);
      await expect(inspector).toContainText('zero at 0 + 0i · order 1');
      await expect(inspector).toContainText('pole at 1 + 0i · order 1');
      await expect(features.locator('[data-feature-kind="zero"]')).toHaveCount(1);
      await expect(features.locator('[data-feature-kind="pole"]')).toHaveCount(1);
      await expect(winding).toHaveText('Image winding about 0: 1');
      await expect(result).toContainText('Rational zeros − poles inside: 1');
    }

    await setFunction('1/z+2/(z-1)');
    await expect(inspector).toContainText('pole at 0 + 0i · order 1');
    await expect(inspector).toContainText('pole at 1 + 0i · order 1');
    await expect(features.locator('[data-feature-kind="pole"]')).toHaveCount(2);
    await lab.getByLabel('Contour center real', { exact: true }).fill('-0.8');
    await lab.getByLabel('Contour center imaginary', { exact: true }).fill('-0.6');
    await radius.fill('1');
    await expect(result).toContainText('A known pole lies on or near the contour.');
    await expect(lab.getByTestId('complex-map-contour-integral')).toContainText('unavailable');
    await expect(winding).toHaveText('Image winding about 0: unresolved');

    await setFunction('exp(z)');
    await expect(features.locator('[data-feature-kind="pole"]')).toHaveCount(0);
    const summary = panel.getByTestId('complex-map-feature-summary');
    await summary.locator('summary').click();
    await expect(summary.getByText('Zero search is numerical and may be incomplete. General pole classification is unavailable.')).toBeVisible();
    await expect(winding).toHaveText('Image winding about 0: 0');
    await expect(result.getByText(/Rational zeros − poles inside/)).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});

test('Complex Map separates nearby quadratic poles in the saved-circle count', async () => {
  test.setTimeout(300_000);
  const ctx = await launchSurfaceApp({ MATH3D_E2E: '1' });
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button', { name: 'Complex map', exact: true }).click();
    const panel = page.getByTestId('complex-map-controls');
    const lab = panel.getByTestId('complex-map-workbench');
    const inspector = page.getByTestId('complex-math-inspector');
    const poles = panel.getByTestId('complex-map-z-features').locator('[data-feature-kind="pole"]');
    const ready = () => expect(panel.getByTestId('complex-map-build-status'))
      .toHaveText('Surface matches controls', { timeout: 30000 });
    await panel.getByRole('button', { name: '1/z', exact: true }).click();
    await ready();
    await panel.getByRole('checkbox', { name: 'Live update', exact: true }).uncheck();
    await lab.getByRole('button', { name: 'Contours', exact: true }).click();
    const setFunction = async (value: string) => {
      await panel.getByLabel('Complex map function', { exact: true }).fill(value);
      await panel.getByRole('button', { name: 'Build surface', exact: true }).click();
      await ready();
    };
    const center = lab.getByLabel('Contour center real', { exact: true });
    const saved = lab.getByTestId('complex-map-saved-contours');
    const save = saved.getByRole('button', { name: 'Save contour', exact: true });
    const integral = lab.getByTestId('complex-map-contour-integral');
    const contour = lab.getByTestId('complex-map-contour-result');
    const study = lab.getByRole('region', { name: 'Preimages inside saved contour' });
    const count = study.getByTestId('complex-map-preimage-result');

    await center.fill('0.9991');
    await lab.getByLabel('Contour radius', { exact: true }).fill('0.001');
    await setFunction('1/((z-1)*(z-1.0003))');
    await expect(inspector).toContainText('pole at 1 + 0i · order 1');
    await expect(inspector).toContainText('pole at 1.0003 + 0i · order 1');
    await expect(poles).toHaveCount(2);
    await expect(contour).toContainText('Rational zeros − poles inside: -1');
    await expect(integral).toContainText('− 20944i');
    await save.click();
    await study.getByLabel('Target Re(w)', { exact: true }).fill('20000000');
    await study.getByRole('button', { name: 'Count preimages', exact: true }).click();
    await expect(count).toContainText('Image winding about target: 0');
    await expect(count).toContainText('Enclosed pole multiplicity: 1');
    await expect(count).toContainText('Estimated preimages: 1');

    await center.fill('0.9993');
    await expect(contour).toContainText('A known pole lies on or near the contour.');
    await expect(integral).toContainText('unavailable');
    await save.click();
    await expect(count).toContainText('Estimated preimages: unresolved');
    await expect(count).toContainText('A known pole lies on or near the contour.');

    await setFunction('1/(z-1)^2');
    await expect(inspector).toContainText('pole at 1 + 0i · order 2');
    await expect(poles).toHaveCount(1);
    await expect(count).toContainText('Enclosed pole multiplicity: 2');

    await setFunction('1/((z-0.1)*(z-0.1))');
    await expect(inspector).toContainText('pole at 0.1 + 0i · order 2');
    await expect(poles).toHaveCount(1);

    await setFunction('1/((z-1)*(z-1.00000001))');
    await expect(count).toContainText('Estimated preimages: unresolved');
    await expect(count).toContainText('Quadratic poles could not be resolved');
    await expect(poles).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});

test('Complex Map keeps a nearby pole distinct from a zero and reports proven or unresolved cancellation', async () => {
  test.setTimeout(300_000);
  const ctx = await launchSurfaceApp({ MATH3D_E2E: '1' });
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button', { name: 'Complex map', exact: true }).click();
    const panel = page.getByTestId('complex-map-controls');
    const lab = panel.getByTestId('complex-map-workbench');
    const inspector = page.getByTestId('complex-math-inspector');
    const features = panel.getByTestId('complex-map-z-features');
    const result = lab.getByTestId('complex-map-contour-result');
    const integral = lab.getByTestId('complex-map-contour-integral');
    const winding = lab.getByTestId('complex-map-contour-winding');
    const ready = () => expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls', { timeout: 30000 });
    const setFunction = async (value: string) => {
      await panel.getByLabel('Complex map function', { exact: true }).fill(value);
      await panel.getByRole('button', { name: 'Build surface', exact: true }).click();
      await ready();
      await expect(lab.getByTestId('complex-map-analysis-status')).toHaveAttribute('data-state', 'ready', { timeout: 30000 });
    };
    await panel.getByRole('button', { name: '1/z', exact: true }).click();
    await ready();
    await panel.getByRole('checkbox', { name: 'Live update', exact: true }).uncheck();
    await lab.getByRole('button', { name: 'Contours', exact: true }).click();
    const centerReal = lab.getByLabel('Contour center real', { exact: true });
    const centerImaginary = lab.getByLabel('Contour center imaginary', { exact: true });
    const radius = lab.getByLabel('Contour radius', { exact: true });
    await centerReal.fill('0.5');
    await radius.fill('0.001');
    await setFunction('(z-0.5015)/(z-0.5)');
    await expect(inspector).toContainText('zero at 0.5015 + 0i · order 1');
    await expect(inspector).toContainText('pole at 0.5 + 0i · order 1');
    await expect(features.locator('[data-feature-kind="zero"]')).toHaveCount(1);
    await expect(features.locator('[data-feature-kind="pole"]')).toHaveCount(1);
    await expect(winding).toHaveText('Image winding about 0: -1');
    await expect(result).toContainText('Rational zeros − poles inside: -1');
    await expect(integral).toContainText('− 0.0094248i');
    await expect(result.getByText(/^2πi Σ winding × residue/)).toContainText('− 0.0094248i');

    await centerReal.fill('0.44');
    await centerImaginary.fill('-0.08');
    await radius.fill('0.1');
    await expect(result).toContainText('A known pole lies on or near the contour.');
    await expect(integral).toContainText('unavailable');
    await expect(winding).toHaveText('Image winding about 0: unresolved');

    await setFunction('(z^2-0.25)/(z-0.5)');
    await expect(inspector).toContainText('zero at -0.5 + 0i · order 1');
    await expect(features.locator('[data-feature-kind="pole"]')).toHaveCount(0);
    const summary = panel.getByTestId('complex-map-feature-summary');
    await summary.locator('summary').click();
    await expect(summary.getByText('Rational removable point at 0.5 · order 1.')).toBeVisible();

    await centerReal.fill('0.5');
    await centerImaginary.fill('0');
    await radius.fill('0.001');
    await setFunction('(z^2-0.25150225)/(z^2-0.25)');
    await expect(result).toContainText('Nearby zero and pole estimates could not be classified');
    await expect(winding).toHaveText('Image winding about 0: -1');
    await expect(integral).toContainText('≈');
    await expect(result.getByText(/Rational zeros − poles inside/)).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});

test('Complex Map reads scientific coefficients and reopens small family parameters',async()=>{
  test.setTimeout(180_000);
  const ctx=await launchSurfaceApp({MATH3D_E2E:'1'});
  try{
    const {page}=ctx;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx,1700,1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button',{name:'Complex map',exact:true}).click();
    const panel=page.getByTestId('complex-map-controls'),lab=panel.getByTestId('complex-map-workbench');
    const expression=panel.getByLabel('Complex map function',{exact:true});
    const build=panel.getByRole('button',{name:'Build surface',exact:true});
    const ready=()=>expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls',{timeout:30000});
    const probe=async(re:string,expected:string)=>{
      await panel.getByLabel('Probe real coordinate',{exact:true}).fill(re);
      await panel.getByLabel('Probe imaginary coordinate',{exact:true}).fill('0');
      await panel.getByRole('button',{name:'Inspect coordinates',exact:true}).click();
      await expect(panel.getByTestId('complex-map-point-values').locator('dd').nth(1)).toHaveText(expected);
    };

    await panel.getByRole('button',{name:'z^2',exact:true}).click();
    await ready();
    await panel.getByRole('checkbox',{name:'Live update',exact:true}).uncheck();
    await lab.getByRole('button',{name:'Contours',exact:true}).click();
    const winding=lab.getByTestId('complex-map-contour-winding');
    await expect(winding).toHaveText('Image winding about 0: 2',{timeout:30000});
    for(const fExpr of ['1e-3*z+0.002','0.001*z+0.002']){
      await expression.fill(fExpr);
      await build.click();
      await ready();
      await probe('1','0.003 + 0i');
      await expect(winding).toHaveText('Image winding about 0: 0',{timeout:30000});
    }

    await expression.fill('1E-3/(z-0.5)');
    await build.click();
    await ready();
    await probe('1','0.002 + 0i');
    await expect(lab.getByTestId('complex-map-contour-result')).toContainText('Rational zeros − poles inside: -1',{timeout:30000});

    await expression.fill('1e309');
    await build.click();
    await expect(panel.getByRole('alert')).toContainText('Bad number: 1e309');

    const view={
      uMin:-2,uMax:2,vMin:-2,vMax:2,nu:24,nv:24,sweepAxis:'v',outputMode:'sweep',wScale:1,clampAbs:null,
      showIsolines:false,isolinesCountU:7,isolinesCountV:7,sheetMode:'all',sheetCount:2,sheetIndex:0,branchCutAngle:0,
    };
    const file={format:'math3d.complex-family-comparison',version:1,snapshots:[{family:'quadratic-shift',parameter:1e-7,view}]};
    await lab.getByRole('button',{name:'Families',exact:true}).click();
    await lab.getByLabel('Complex family comparison file',{exact:true}).setInputFiles({
      name:'small-parameter.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file)),
    });
    await lab.getByRole('button',{name:'Open and recompute',exact:true}).click();
    await lab.getByRole('button',{name:'Restore snapshot 1',exact:true}).click();
    await build.click();
    await ready();
    await probe('0','-1e-7 + 0i');
  }finally{await closeSurfaceApp(ctx);}
});

test('Complex Map Series withholds unresolved Taylor terms and heat-map cells', async () => {
  test.setTimeout(240_000);
  const ctx = await launchSurfaceApp({ MATH3D_E2E: '1' });
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button', { name: 'Complex map', exact: true }).click();
    const panel = page.getByTestId('complex-map-controls');
    const lab = panel.getByTestId('complex-map-workbench');
    await panel.getByRole('button', { name: 'exp(z)', exact: true }).click();
    await expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls', { timeout: 30000 });
    await lab.getByRole('button', { name: 'Series', exact: true }).click();
    const result = lab.getByTestId('complex-map-series-result');
    const radius = lab.getByLabel('Coefficient circle radius', { exact: true });
    const order = lab.getByLabel('Series order', { exact: true });
    const overlay = lab.getByTestId('complex-map-overlay-status');
    const tiles = panel.getByTestId('complex-map-z-static-geometry').locator(':scope > rect');
    await expect.poll(() => tiles.count(), { timeout: 30000 }).toBeGreaterThan(0);

    await radius.fill('0.001');
    await order.fill('16');
    await expect(result).toContainText('Some terms are below sampling resolution', { timeout: 30000 });
    await result.locator('summary').click();
    await expect(result.getByText(/^\(z−c\)\^0: 1 /)).toBeVisible();
    await expect(result.getByText(/^\(z−c\)\^1: 1 /)).toBeVisible();
    await expect(result.getByText(/^\(z−c\)\^2: 0\.5 /)).toBeVisible();
    await expect(result.getByText('(z−c)^16: Below sampling resolution', { exact: true })).toBeVisible();
    await expect(overlay).toHaveAttribute('data-state', 'ready', { timeout: 30000 });
    await expect(tiles).toHaveCount(0);

    await order.fill('6');
    await radius.fill('0.75');
    await expect.poll(() => tiles.count(), { timeout: 30000 }).toBeGreaterThan(0);
    await expect(result).not.toContainText('Some terms are below sampling resolution');
  } finally { await closeSurfaceApp(ctx); }
});

test('Complex Map Series qualifies Taylor before drawing estimates', async () => {
  test.setTimeout(240_000);
  const ctx = await launchSurfaceApp({ MATH3D_E2E: '1' });
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1700, 1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button', { name: 'Complex map', exact: true }).click();
    const panel = page.getByTestId('complex-map-controls');
    const lab = panel.getByTestId('complex-map-workbench');
    await panel.getByRole('button', { name: 'exp(z)', exact: true }).click();
    const buildStatus = panel.getByTestId('complex-map-build-status');
    await expect(buildStatus).toHaveText('Surface matches controls', { timeout: 30000 });
    await panel.getByRole('checkbox', { name: 'Live update', exact: true }).uncheck();
    await lab.getByRole('button', { name: 'Series', exact: true }).click();
    const result = lab.getByTestId('complex-map-series-result');
    const radius = lab.getByLabel('Coefficient circle radius', { exact: true });
    const seriesType = lab.getByLabel('Series type', { exact: true });
    const coefficients = result.locator('summary');
    const tiles = panel.getByTestId('complex-map-z-static-geometry').locator(':scope > rect');
    const setFunction = async (value: string) => {
      await panel.getByLabel('Complex map function', { exact: true }).fill(value);
      await panel.getByRole('button', { name: 'Build surface', exact: true }).click();
      await expect(buildStatus).toHaveText('Surface matches controls', { timeout: 30000 });
    };

    await expect(result).toContainText('half the radius', { timeout: 30000 });
    await expect.poll(() => tiles.count(), { timeout: 30000 }).toBeGreaterThan(0);

    await setFunction('exp(z)/(z-0.25)');
    await expect(result.getByRole('alert')).toContainText('disagrees with the function value at the center', { timeout: 30000 });
    await expect(coefficients).toHaveCount(0);
    await expect(tiles).toHaveCount(0);

    await radius.fill('0.125');
    await expect(coefficients).toBeVisible({ timeout: 30000 });
    await coefficients.click();
    await expect(result.getByText(/^\(z−c\)\^0: -4 /)).toBeVisible();
    await expect(result.getByText(/^\(z−c\)\^1: -20 /)).toBeVisible();
    await expect.poll(() => tiles.count(), { timeout: 30000 }).toBeGreaterThan(0);

    await radius.fill('0.75');
    await expect(result.getByRole('alert')).toBeVisible({ timeout: 30000 });
    await seriesType.selectOption('laurent');
    await expect(coefficients).toBeVisible({ timeout: 30000 });
    await coefficients.click();
    await expect(result.getByText(/^\(z−c\)\^-1: 1\.2840? /)).toBeVisible();

    await seriesType.selectOption('taylor');
    await setFunction('z*exp(z^2)/(z^2-0.0625)');
    await expect(result.getByRole('alert')).toContainText('significant negative Fourier modes', { timeout: 30000 });
    await expect(coefficients).toHaveCount(0);
    await expect(tiles).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});

test('Complex map extensions link adaptive sampling, contours, series, families and algebraic roots',async()=>{
  test.setTimeout(180000);
  const ctx=await launchSurfaceApp({MATH3D_E2E:'1'});
  try{
    const page=ctx.page,errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
    await resetSurfaceAppState(page);await resizeSurfaceAppWindow(ctx,1700,1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button',{name:'Complex map',exact:true}).click();
    const panel=page.getByTestId('complex-map-controls'),lab=panel.getByTestId('complex-map-workbench');
    const ready=async()=>{await expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls',{timeout:30000});await expect(panel.getByTestId('complex-map-analysis-status')).toHaveAttribute('data-state','ready',{timeout:30000}); await expect(panel.getByTestId('complex-map-grid-status')).toHaveAttribute('data-state','ready',{timeout:30000});};
    await panel.getByRole('button',{name:'z^2',exact:true}).click();await ready();
    await expect(page.getByTestId('complex-math-inspector')).toBeVisible();
    await panel.getByLabel('Adaptive sampling',{exact:true}).check();await ready();
    await expect(lab.getByTestId('complex-map-sampling-quality')).toContainText('cells');
    await lab.getByLabel('Show sampling error',{exact:true}).check();
    await panel.getByLabel('Probe real coordinate',{exact:true}).fill('.5');
    await panel.getByLabel('Probe imaginary coordinate',{exact:true}).fill('.25');
    await panel.getByRole('button',{name:'Inspect coordinates',exact:true}).click();
    await expect(page.getByTestId('complex-map-local-analysis')).toContainText('CR residual');
    await expect(page.getByTestId('complex-map-local-analysis')).toContainText('Consistent with a conformal point');
    await panel.getByLabel('Complex map function',{exact:true}).fill('z+1');
    await panel.getByLabel('Complex map representation',{exact:true}).selectOption('re');await ready();
    await panel.getByRole('button',{name:'Top',exact:true}).click();
    const viewer=page.getByTestId('surface-primary-viewer');
    await expect.poll(async()=>{const c=JSON.parse((await viewer.getAttribute('data-complex-map-camera'))!);return Math.abs(c.position.x-c.target.x)+Math.abs(c.position.z-c.target.z);}).toBeLessThan(.01);
    const canvas=viewer.locator('canvas').first(),canvasBox=(await canvas.boundingBox())!;
    await canvas.click({position:{x:canvasBox.width/2,y:canvasBox.height/2}});
    await expect(panel.getByTestId('complex-map-point-values')).toHaveAttribute('data-source','surface');
    await lab.getByRole('button',{name:'Contours',exact:true}).click();
    await panel.getByRole('button',{name:'1/z',exact:true}).click();await ready();
    await expect(lab.getByTestId('complex-map-contour-result')).toContainText('6.2832');
    await expect(panel.getByTestId('complex-map-z-lab-path')).toHaveCount(1);
    await expect(panel.getByTestId('complex-map-w-lab-path')).toHaveCount(1);
    await lab.getByLabel('Deform real',{exact:true}).fill('2');
    await expect(lab.getByTestId('complex-map-contour-result')).toContainText('pole encounter');
    await lab.getByLabel('Contour radius',{exact:true}).fill('0.5');
    await lab.getByLabel('Contour deformation',{exact:true}).fill('0.6');
    await expect(lab.getByTestId('complex-map-contour-result')).toContainText('Image winding about 0: 0');
    await lab.getByRole('button',{name:'Series',exact:true}).click();
    await panel.getByRole('button',{name:'exp(z)',exact:true}).click();await ready();
    await expect(lab.getByTestId('complex-map-series-result')).toContainText('Fourier mode agreement');
    const zPlane=panel.getByTestId('complex-map-z-plane');
    await zPlane.scrollIntoViewIfNeeded();const box=(await zPlane.boundingBox())!;
    await zPlane.click({position:{x:box.width*.55,y:box.height*.45}});
    await expect(lab.getByLabel('Series center real',{exact:true})).not.toHaveValue('0');
    await lab.getByRole('button',{name:'Families',exact:true}).click();
    await lab.getByLabel('Family parameter',{exact:true}).fill('0.5');
    await panel.getByLabel('Re(z) min',{exact:true}).fill('-1.5');
    await panel.getByLabel('Value scale',{exact:true}).fill('2');
    await panel.getByLabel('Complex map representation',{exact:true}).selectOption('both');await ready();
    await lab.getByRole('button',{name:'Save comparison snapshot',exact:true}).click();
    await expect(lab.getByTestId('complex-map-family-snapshots')).toContainText('a=0.50');
    await expect(lab.getByTestId('complex-map-overlay-status')).toHaveAttribute('data-state','ready',{timeout:30000});
    await expect(panel.getByTestId('complex-map-w-plane').locator('[data-testid="complex-map-w-lab-path"][stroke="#64748b"]')).toHaveCount(3);
    await expect(lab.getByTestId('complex-map-snapshot-preview-gaps')).toHaveCount(0);
    await lab.getByRole('button',{name:'Play family',exact:true}).click();
    await expect.poll(async()=>Number(await lab.getByLabel('Family parameter',{exact:true}).inputValue())).toBeGreaterThan(.5);
    await lab.getByRole('button',{name:'Stop animation',exact:true}).click();await ready();
    await panel.getByLabel('Re(z) min',{exact:true}).fill('-2');
    await panel.getByLabel('Value scale',{exact:true}).fill('1');
    await panel.getByLabel('Complex map representation',{exact:true}).selectOption('re');
    await panel.getByRole('button',{name:'exp(z)',exact:true}).click();await ready();
    await expect(lab.getByRole('button',{name:'Save comparison snapshot',exact:true})).toBeDisabled();
    await lab.getByRole('button',{name:'Restore snapshot 1',exact:true}).click();await ready();
    await expect(lab.getByLabel('Family parameter',{exact:true})).toHaveValue('0.5');
    await expect(panel.getByLabel('Re(z) min',{exact:true})).toHaveValue('-1.5');
    await expect(panel.getByLabel('Value scale',{exact:true})).toHaveValue('2');
    await expect(panel.getByLabel('Complex map representation',{exact:true})).toHaveValue('both');
    await lab.getByLabel('Parameter family',{exact:true}).selectOption('2');await ready();
    await lab.getByRole('button',{name:'Save comparison snapshot',exact:true}).click();
    await expect(lab.getByRole('list',{name:'Snapshot 2 preview gaps'})).toContainText('Gap at Im(z) = 0. A detected pole');
    await expect(lab.getByRole('list',{name:'Snapshot 2 preview gaps'})).toContainText(/Sampled Re\(z\) range \[-0\.5\d+, -0\.[45]\d+\]/);
    await expect(lab.getByRole('list',{name:'Snapshot 1 preview gaps'})).toHaveCount(0);
    await lab.getByLabel('Parameter family',{exact:true}).selectOption('3');await ready();
    await lab.getByRole('button',{name:'Save comparison snapshot',exact:true}).click();
    await expect(lab.getByRole('list',{name:'Snapshot 2 preview gaps'})).toContainText('An estimated algebraic branch collision');
    await expect(lab.getByRole('list',{name:'Snapshot 1 preview gaps'})).toContainText('A detected pole');
    await lab.getByRole('button',{name:'Algebraic',exact:true}).click();
    await lab.getByLabel('Algebraic equation',{exact:true}).fill('w^2-z=0');
    await lab.getByRole('button',{name:'Apply equation',exact:true}).click();await ready();
    await lab.getByLabel('Contour radius',{exact:true}).fill('1');
    await lab.getByLabel('Contour deformation',{exact:true}).fill('0');
    await expect(lab.getByTestId('complex-map-monodromy')).toContainText('1→2, 2→1');
    await panel.getByRole('button',{name:'Inspect coordinates',exact:true}).click();
    await expect(page.getByTestId('complex-map-local-analysis')).toContainText('Polynomial residual');
    await lab.getByLabel('Algebraic equation',{exact:true}).fill('w^3-w-z=0');
    await lab.getByRole('button',{name:'Apply equation',exact:true}).click();await ready();
    await expect(page.getByTestId('complex-math-inspector')).toContainText('Branch collision');
    await panel.getByRole('button',{name:'Isometric',exact:true}).click();
    await page.getByTestId('surface-left-panel').evaluate(el=>{el.scrollTop=0;});
    await page.screenshot({path:test.info().outputPath('complex-map-six-extensions.png')});
    expect(errors).toEqual([]);
  }finally{await closeSurfaceApp(ctx);}
});
