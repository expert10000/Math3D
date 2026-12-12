import { expect,test } from '@playwright/test';
import {closeSurfaceApp,launchSurfaceApp,resetSurfaceAppState,resizeSurfaceAppWindow} from './helpers/surfaceAppHarness';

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
    await expect(lab.getByTestId('complex-map-series-result')).toContainText('coefficient agreement');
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
