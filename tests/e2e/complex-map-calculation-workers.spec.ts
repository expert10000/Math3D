import { expect, test } from '@playwright/test';
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow } from './helpers/surfaceAppHarness';

type WindingTestControl = {held: {winding:number; deliver:()=>void}[]; heldSourceAnalyses: number};

test('Contour winding refines high turns, reports its limit and ignores superseded replies', async ({},testInfo) => {
  test.setTimeout(180_000);
  const ctx=await launchSurfaceApp({MATH3D_E2E:'1'});
  const rendererErrors:string[]=[];
  try {
    const {page}=ctx;
    page.on('pageerror',error=>rendererErrors.push(error.stack??error.message));
    page.on('crash',()=>rendererErrors.push('Electron renderer crashed.'));
    await page.addInitScript(()=>{
      const NativeWorker=window.Worker;
      const control:WindingTestControl={held:[],heldSourceAnalyses:0};
      Object.assign(window,{windingTestControl:control});
      class TestWorker extends NativeWorker {
        constructor(url:string|URL,options?:WorkerOptions) {
          super(url,options);
          if(String(url).includes('complexMapAnalysisWorker')) {
            const post=this.postMessage.bind(this);
            this.postMessage=((message: {source?: {fExpr?: string}},...rest: unknown[])=>{
              if(message.source?.fExpr==='z^256') { control.heldSourceAnalyses++; return; }
              Reflect.apply(post,this,[message,...rest]);
            }) as typeof this.postMessage;
          }
          if(!String(url).includes('complexMapTaskWorker'))return;
          this.addEventListener('message',event=>{
            const winding=event.data.result?.contourResult?.winding;
            if(event.data.kind!=='tools'||winding!==257)return;
            event.stopImmediatePropagation();
            const handler=this.onmessage;
            control.held.push({winding,deliver:()=>handler?.call(this,event)});
          });
        }
      }
      window.Worker=TestWorker;
    });
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx,1700,1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button',{name:'Complex map',exact:true}).click();
    const panel=page.getByTestId('complex-map-controls'),lab=panel.getByTestId('complex-map-workbench');
    const result=lab.getByTestId('complex-map-contour-result'),winding=lab.getByTestId('complex-map-contour-winding');
    const expression=panel.getByLabel('Complex map function',{exact:true});
    const setExpression=async (value:string)=>{
      await expression.fill(value);
      await panel.getByRole('button',{name:'Build surface',exact:true}).click();
      await expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls',{timeout:30000});
    };
    await panel.getByRole('button',{name:'z^2',exact:true}).click();
    await expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls',{timeout:30000});
    await panel.getByRole('checkbox',{name:'Live update',exact:true}).uncheck();
    await lab.getByRole('button',{name:'Contours',exact:true}).click();
    await expect(winding).toHaveText('Image winding about 0: 2',{timeout:30000});
    for (const axis of ['Re','Im']) {
      await expect(panel.getByLabel(`${axis}(z) min`,{exact:true})).toHaveValue('-2');
      await expect(panel.getByLabel(`${axis}(z) max`,{exact:true})).toHaveValue('2');
    }
    await panel.getByText('Sheets, sampling & clipping',{exact:true}).click();
    await panel.getByRole('checkbox',{name:'Clip displayed |w|',exact:true}).check();
    // Keep the full domain. Contour refinement uses its own samples independently of display density.
    await panel.getByLabel('Samples u',{exact:true}).fill('24');
    await panel.getByLabel('Samples v',{exact:true}).fill('24');
    await setExpression('z^256');
    await expect(winding).toHaveText('Image winding about 0: 256',{timeout:30000});
    expect(await page.evaluate(()=>(window as unknown as {windingTestControl:WindingTestControl}).windingTestControl.heldSourceAnalyses)).toBeGreaterThan(0);
    await expect(lab.getByRole('button',{name:'Cancel source analysis'})).toBeVisible();
    await expect(result).toContainText('unqualified contour');

    await setExpression('z^257');
    await expect.poll(()=>page.evaluate(()=>
      (window as unknown as {windingTestControl:WindingTestControl}).windingTestControl.held.map(reply=>reply.winding)
    ),{timeout:30000}).toEqual([257]);
    await expect(winding).toHaveCount(0);
    await setExpression('1/z');
    await expect(winding).toHaveText('Image winding about 0: -1',{timeout:30000});
    await page.evaluate(()=>{
      const {held}=(window as unknown as {windingTestControl:WindingTestControl}).windingTestControl;
      held.splice(0).forEach(reply=>reply.deliver());
    });
    await expect(winding).toHaveText('Image winding about 0: -1');
    await expect(result).toContainText('6.2832');

    await setExpression('exp(4096*i*u)');
    await expect(winding).toHaveText('Image winding about 0: unresolved',{timeout:30000});
    await expect(result).toContainText('within the refinement limit');
    expect(rendererErrors).toEqual([]);
  }finally{
    if(rendererErrors.length)await testInfo.attach('renderer errors',{body:rendererErrors.join('\n'),contentType:'text/plain'});
    await closeSurfaceApp(ctx);
  }
});

test('Complex geometry and tool workers cancel, retry and reject late results without blocking controls', async () => {
  test.setTimeout(240000);
  const ctx=await launchSurfaceApp({MATH3D_E2E:'1'});
  try {
    const page=ctx.page;
    await page.addInitScript(()=>{
      const NativeWorker=window.Worker;
      const control={hold:'' as string,started:{} as Record<string,number>,held:[] as {kind:string;deliver:()=>void}[],release(){this.hold='';this.held.splice(0).forEach(item=>item.deliver());}};
      (window as any).__complexCalculationTest=control;
      function ControlledWorker(url:string|URL,options?:WorkerOptions){
        const worker=new NativeWorker(url,options);
        if(String(url).includes('complexMapTaskWorker')){
          const post=worker.postMessage.bind(worker);
          worker.postMessage=((message:any)=>{control.started[message.task.kind]=(control.started[message.task.kind]??0)+1;post(message);}) as typeof worker.postMessage;
          worker.addEventListener('message',event=>{
            if(control.hold===event.data.kind){event.stopImmediatePropagation();const handler=worker.onmessage;control.held.push({kind:event.data.kind,deliver:()=>handler?.call(worker,event)});}
          });
        }
        return worker;
      }
      ControlledWorker.prototype=NativeWorker.prototype;Object.setPrototypeOf(ControlledWorker,NativeWorker);window.Worker=ControlledWorker as unknown as typeof Worker;
    });
    await resetSurfaceAppState(page);await resizeSurfaceAppWindow(ctx,1700,1050);
    await page.getByTestId('workspace-nav-complex_analysis').click();
    await page.getByRole('banner').getByRole('button',{name:'Complex map',exact:true}).click();
    const panel=page.getByTestId('complex-map-controls'),lab=panel.getByTestId('complex-map-workbench');
    const ready=async()=>{await expect(panel.getByTestId('complex-map-build-status')).toHaveText('Surface matches controls',{timeout:30000});await expect(panel.getByTestId('complex-map-grid-status')).toHaveAttribute('data-state','ready',{timeout:30000});await expect(panel.getByTestId('complex-map-analysis-status')).toHaveAttribute('data-state','ready',{timeout:30000});};
    const hold=async(kind:string)=>page.evaluate(value=>{(window as any).__complexCalculationTest.hold=value;},kind);
    const release=async()=>page.evaluate(()=>(window as any).__complexCalculationTest.release());
    const held=async(kind:string,count=1)=>expect.poll(()=>page.evaluate(k=>(window as any).__complexCalculationTest.held.filter((r:any)=>r.kind===k).length,kind)).toBe(count);
    await panel.getByRole('button',{name:'z^2',exact:true}).click();await ready();
    await panel.getByRole('checkbox',{name:'Live update',exact:true}).uncheck();
    await hold('mesh');
    await panel.getByLabel('Complex map function',{exact:true}).fill('z^3');
    await panel.getByRole('button',{name:'Build surface',exact:true}).click();await held('mesh');
    await panel.getByRole('button',{name:'Cancel surface build',exact:true}).click();await release();
    await expect(panel.getByTestId('complex-map-build-status')).toContainText('rebuild required');
    await hold('mesh');await panel.getByRole('button',{name:'Build surface',exact:true}).click();await held('mesh');
    // Both replies are delivered, including the callback retained after the old worker was terminated.
    await panel.getByLabel('Complex map function',{exact:true}).fill('z^2-1');
    await panel.getByRole('button',{name:'Build surface',exact:true}).click();await held('mesh',2);await release();await ready();
    await panel.getByLabel('Probe real coordinate',{exact:true}).fill('0');await panel.getByLabel('Probe imaginary coordinate',{exact:true}).fill('0');
    await panel.getByRole('button',{name:'Inspect coordinates',exact:true}).click();await expect(panel.getByTestId('complex-map-point-values')).toContainText('-1 + 0i');

    await hold('grid');await panel.getByLabel('Value scale',{exact:true}).fill('2');
    await panel.getByRole('button',{name:'Build surface',exact:true}).click();await held('grid');
    await panel.getByRole('button',{name:'Cancel plane grids',exact:true}).click();await release();
    await expect(panel.getByTestId('complex-map-grid-status')).toHaveAttribute('data-state','cancelled');
    await panel.getByRole('button',{name:'Retry plane grids',exact:true}).click();await ready();

    await hold('tools');await lab.getByRole('button',{name:'Series',exact:true}).click();await held('tools');
    await lab.getByRole('button',{name:'Cancel tool calculation',exact:true}).click();await release();
    await expect(lab.getByTestId('complex-map-tool-status')).toHaveAttribute('data-state','cancelled');await expect(lab.getByTestId('complex-map-series-result')).toHaveCount(0);
    await lab.getByRole('button',{name:'Retry tool calculation',exact:true}).click();
    await expect(lab.getByTestId('complex-map-tool-status')).toHaveAttribute('data-state','ready',{timeout:30000});
    await expect(lab.getByTestId('complex-map-overlay-status')).toHaveAttribute('data-state','ready',{timeout:30000});
    const computations=await page.evaluate(()=>(window as any).__complexCalculationTest.started.tools);
    await panel.getByLabel('Value scale',{exact:true}).fill('3');await panel.getByRole('button',{name:'Build surface',exact:true}).click();await ready();
    await expect(lab.getByTestId('complex-map-overlay-status')).toHaveAttribute('data-state','ready',{timeout:30000});
    expect(await page.evaluate(()=>(window as any).__complexCalculationTest.started.tools)).toBe(computations);

    await panel.getByText('Find preimages of w',{exact:true}).click();
    await hold('inverse');await panel.getByRole('button',{name:'Find preimages',exact:true}).click();await held('inverse');
    await panel.getByRole('button',{name:'Cancel preimage search',exact:true}).click();await release();
    await expect(panel.getByTestId('complex-map-inverse-status')).toHaveAttribute('data-state','cancelled');await expect(panel.getByTestId('complex-map-inverse-results')).toHaveCount(0);
    await panel.getByRole('button',{name:'Retry preimage search',exact:true}).click();
    await expect(panel.getByTestId('complex-map-inverse-status')).toHaveAttribute('data-state','ready',{timeout:30000});
    await expect(panel.getByTestId('complex-map-inverse-candidate')).toHaveCount(2);
    await expect(panel.getByTestId('complex-map-point-values')).toContainText(/3D display w3 [−+] /);
  }finally{await closeSurfaceApp(ctx);}
});
