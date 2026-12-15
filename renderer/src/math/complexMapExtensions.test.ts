import {describe,it,expect} from 'vitest';
import {C,abs,sub} from './complex';
import {compileAlgebraicEquation,continueAlgebraicPath,findAlgebraicDiscriminant} from './complexAlgebraic';
import {buildAdaptiveComplexMap} from './complexMapAdaptive';
import {DEFAULT_COMPLEX_MAP_MESH_OPTIONS as options,type ComplexMapSweepSpec} from './complexMapSweep';
import {createComplexMapInspector,complexMapSheetAtFace} from './complexMapInspection';
import {inspectRationalFunction} from './rationalInspector';
import {analyzeComplexMapFeatures} from './complexMapFeatures';
import {analyzeContour,computeComplexSeries,DEFAULT_CONTOUR,DEFAULT_SERIES,localComplexAnalysis,parameterFamilySpec,findComplexCriticalPoints} from './complexMapScience';
const spec:ComplexMapSweepSpec={inputMode:'fz',fExpr:'z^2',reExpr:'u',imExpr:'v',uMin:-3,uMax:3,vMin:-3,vMax:3,nu:24,nv:24,sweepAxis:'u',outputMode:'sweep',wScale:1,clampAbs:null,showIsolines:false,isolinesCountU:7,isolinesCountV:7,mapMode:'standard',sheetCount:2,sheetMode:'all',sheetIndex:0,branchCutAngle:0};
describe('adaptive complex surfaces',()=>{
  it('refines nonlinear maps, preserves UVs, respects budgets, and emits conforming edges',()=>{
    const linear=buildAdaptiveComplexMap({...spec,fExpr:'z'},options).build!;
    const nonlinear=buildAdaptiveComplexMap(spec,{...options,tolerance:.005}).build!;
    expect(nonlinear.quality!.vertices).toBeGreaterThan(linear.quality!.vertices);
    expect(nonlinear.positions.length/3).toBeLessThanOrEqual(options.maximumVertices);
    expect(nonlinear.vertexSheets!.length).toBe(nonlinear.uvs.length/2);
    // Every interior edge has two incident triangles, including coarse/fine transitions.
    const edges=new Map<string,number>();
    for(let i=0;i<nonlinear.indices.length;i+=3)for(let k=0;k<3;k++){const a=nonlinear.indices[i+k],b=nonlinear.indices[i+(k+1)%3],key=[Math.min(a,b),Math.max(a,b)].join(',');edges.set(key,(edges.get(key)??0)+1);}
    for(const [key,count] of edges){if(count===2)continue;const [a,b]=key.split(',').map(Number),u=nonlinear.uvs;const onBoundary=[0,1].some(axis=>u[a*2+axis]===u[b*2+axis]&&Math.abs(u[a*2+axis])===3);expect(onBoundary).toBe(true);}
  });
  it('omits pole disks and reports underresolved budgets',()=>{
    const mesh=buildAdaptiveComplexMap({...spec,fExpr:'1/z'},{...options,exclusionRadius:.2,maximumVertices:1000,tolerance:1e-5}).build!;
    expect(mesh.quality!.budgetLimited).toBe(true);expect(mesh.quality!.exclusions.length).toBe(1);
    for(const id of mesh.indices)expect(Math.hypot(mesh.uvs[id*2],mesh.uvs[id*2+1])).toBeGreaterThanOrEqual(.2-1e-6);
    expect(mesh.positions.length/3).toBeLessThanOrEqual(1000);
    const many=buildAdaptiveComplexMap({...spec,fExpr:'z',mapMode:'riemann',sheetCount:12,outputMode:'both'},{...options,maximumVertices:1000}).build!;
    expect(many.positions.length/3).toBeLessThanOrEqual(1000);
  });
  it('keeps sheet identity when all algebraic patches and both heights are shown',()=>{
    const source={...spec,algebraicEquation:'w^3-w-z=0',mapMode:'riemann' as const,sheetCount:3,outputMode:'both' as const};
    const mesh=buildAdaptiveComplexMap(source,{...options,maximumDepth:2}).build!;
    expect(new Set(mesh.vertexSheets).size).toBe(3);
    const inspector=createComplexMapInspector(source);
    for(let face=0;face<mesh.indices.length/3;face+=101){const id=mesh.indices[face*3],sheet=complexMapSheetAtFace(source,mesh.indices,face,mesh.vertexSheets);expect(inspector.evaluate(mesh.uvs[id*2],mesh.uvs[id*2+1],sheet)?.algebraicResidual).toBeLessThan(1e-8);}
  });
});
describe('complex analysis workbench calculations',()=>{
  it('uses separate quadratic poles for overlays and contour diagnostics', () => {
    const source = { ...spec, fExpr: '1/((z-1)*(z-1.0003))' };
    const poles = analyzeComplexMapFeatures(source).points.filter(point => point.kind === 'pole').sort((a, b) => a.z.re - b.z.re);
    expect(poles.map(pole => pole.order)).toEqual([1, 1]);
    expect(poles[0].z.re).toBeCloseTo(1, 10);
    expect(poles[1].z.re).toBeCloseTo(1.0003, 10);
    const result = analyzeContour(source, { ...DEFAULT_CONTOUR, center: C(.9991), radius: .001 });
    expect(result).toMatchObject({ winding: -1, argumentPrediction: -1, integral: { qualified: true } });
    expect(result.residuePrediction).not.toBeNull();
    expect(abs(sub(result.residuePrediction!, result.integral.value))).toBeLessThan(1e-5);
    expect(analyzeContour(source, { ...DEFAULT_CONTOUR, center: C(.9993), radius: .001 })).toMatchObject({
      nearPole: true, windingIssue: 'pole', integral: { qualified: false, evaluations: 0 },
    });
  });

  it('retains independently classified conjugate poles even inside the overlay deduplication distance', () => {
    const source = { ...spec, fExpr: '1/(z^2-2*z+1.000000000004)' };
    const poles = analyzeComplexMapFeatures(source).points.filter(point => point.kind === 'pole');
    expect(poles.map(pole => pole.order)).toEqual([1, 1]);
    expect(poles[0].z.re).toBeCloseTo(1, 12);
    expect(poles[0].z.im).toBeCloseTo(.000002, 9);
    expect(poles[1].z.im).toBeCloseTo(-.000002, 9);
  });

  it.each([
    ['1/(z-1)^2', 1], ['1/(z-0.1)^2', .1], ['1/((z-0.1)*(z-0.1))', .1], ['1/(z^2-z+0.25)', .5],
  ])('keeps the supported double pole in %s', (fExpr, root) => {
    expect(inspectRationalFunction(fExpr)?.poles).toEqual([{ point: C(root), order: 2 }]);
  });

  it.each([
    '1/((z-1)*(z-1.00000001))',
    '1/((z-1.0000000000000002)*(z-0.9999999999999998))',
  ])('withholds uncertain pole multiplicity in %s and keeps independent contour evidence', fExpr => {
    const source = { ...spec, fExpr };
    expect(inspectRationalFunction(fExpr)).toMatchObject({ unresolvedPoleMultiplicity: true, poles: [] });
    const features = analyzeComplexMapFeatures(source);
    expect(features.points.filter(point => point.kind === 'pole')).toEqual([]);
    expect(features.notes.join(' ')).toContain('Quadratic poles could not be resolved');
    expect(analyzeContour(source, { ...DEFAULT_CONTOUR, center: C(1), radius: .02 })).toMatchObject({
      winding: -2, argumentPrediction: null, residuePrediction: null, integral: { qualified: true },
      notes: expect.stringContaining('Quadratic poles could not be resolved'),
    });
  });

  it('keeps a nearby zero separate from a genuine pole in features and contour predictions', () => {
    const fExpr = '(z-0.5015)/(z-0.5)';
    const source = { ...spec, fExpr };
    expect(inspectRationalFunction(fExpr)).toMatchObject({
      zeros: [{ point: C(.5015), order: 1 }],
      poles: [{ point: C(.5), order: 1 }],
      removable: [],
    });
    expect(analyzeComplexMapFeatures(source).points).toMatchObject([
      { kind: 'zero', z: C(.5015), order: 1 },
      { kind: 'pole', z: C(.5), order: 1 },
    ]);

    const smallCircle = analyzeContour(source, { ...DEFAULT_CONTOUR, center: C(.5), radius: .001 });
    expect(smallCircle).toMatchObject({ winding: -1, argumentPrediction: -1, integral: { qualified: true } });
    const expectedIntegral = C(0, -.003 * Math.PI);
    expect(abs(sub(smallCircle.integral.value, expectedIntegral))).toBeLessThan(1e-9);
    expect(smallCircle.residuePrediction).not.toBeNull();
    expect(abs(sub(smallCircle.residuePrediction!, expectedIntegral))).toBeLessThan(1e-9);

    const tangent = analyzeContour(source, { ...DEFAULT_CONTOUR, center: C(.44, -.08), radius: .1 });
    expect(tangent).toMatchObject({
      nearPole: true, winding: null, windingIssue: 'pole', argumentPrediction: null, residuePrediction: null,
      integral: { qualified: false, evaluations: 0 },
    });
  });

  it('deflates a verified linear factor and keeps the remaining zero', () => {
    const fExpr = '(z^2-0.25)/(z-0.5)';
    expect(inspectRationalFunction(fExpr)).toMatchObject({
      zeros: [{ point: C(-.5), order: 1 }], poles: [], removable: [{ point: C(.5), order: 1 }],
    });
    expect(analyzeComplexMapFeatures({ ...spec, fExpr }).notes).toContain('Rational removable point at 0.5 · order 1.');
    expect(createComplexMapInspector({ ...spec, fExpr }).evaluate(.5, 0)).toBeNull();
    expect(inspectRationalFunction('(z-0.5)*(z-0.5009765625)/(z-0.5)')).toMatchObject({
      zeros: [{ point: C(.5009765625), order: 1 }], poles: [], removable: [{ point: C(.5), order: 1 }],
    });
    expect(inspectRationalFunction('2*(z^2-1)/(z^2-1)')).toMatchObject({
      zeros: [], poles: [], removable: expect.arrayContaining([{ point: C(-1), order: 1 }, { point: C(1), order: 1 }]),
    });
  });

  it.each([
    ['(z^2-0.25000000000001)/(z-0.5)', 0],
    ['(z^2-0.25150225)/(z^2-0.25)', -1],
  ])('keeps independent numerical contour results for an unresolved pair in %s', (fExpr, winding) => {
    const source = { ...spec, fExpr };
    expect(inspectRationalFunction(fExpr)).toMatchObject({
      unresolvedCancellation: true, error: expect.stringContaining('Nearby zero and pole'), removable: [],
    });
    expect(analyzeContour(source, { ...DEFAULT_CONTOUR, center: C(.5), radius: .001 })).toMatchObject({
      winding, integral: { qualified: true }, argumentPrediction: null, residuePrediction: null,
      notes: expect.stringContaining('Nearby zero and pole'),
    });
  });

  it.each(['1+1/(z-1)', 'z/(z-1)'])('uses the plotted expression precedence for %s', fExpr => {
    const source = { ...spec, fExpr };
    expect(inspectRationalFunction(fExpr)).toMatchObject({
      numeratorExpr: 'z', denominatorExpr: 'z - 1',
      zeros: [{ point: C(0), order: 1 }],
      poles: [{ point: C(1), order: 1 }],
    });
    expect(analyzeComplexMapFeatures(source).points).toEqual([
      { kind: 'zero', z: C(0), order: 1, evidence: 'rational root estimate' },
      { kind: 'pole', z: C(1), order: 1, evidence: 'rational pole estimate' },
    ]);
    expect(analyzeContour(source, { ...DEFAULT_CONTOUR, radius: .25 })).toMatchObject({
      winding: 1, argumentPrediction: 1, integral: { qualified: true },
    });
  });

  it('combines polynomial fractions and detects contact with a pole between circle samples', () => {
    const fExpr = '1/z+2/(z-1)';
    const rational = inspectRationalFunction(fExpr);
    expect(rational).toMatchObject({
      numeratorExpr: '3 * z - 1', denominatorExpr: 'z^2 - z',
      zeros: [{ point: C(1 / 3), order: 1 }],
      poles: expect.arrayContaining([{ point: C(0), order: 1 }, { point: C(1), order: 1 }]),
    });
    expect(rational?.poles).toHaveLength(2);
    const source = { ...spec, fExpr };
    expect(analyzeContour(source, { ...DEFAULT_CONTOUR, center: C(-.8, -.6) })).toMatchObject({
      nearPole: true, winding: null, windingIssue: 'pole', argumentPrediction: null,
      integral: { qualified: false, evaluations: 0 },
    });
    const difference = inspectRationalFunction('2/(z-1)-1/z');
    expect(difference).toMatchObject({ numeratorExpr: 'z + 1', denominatorExpr: 'z^2 - z' });
  });

  it('preserves removable points when terms share a denominator', () => {
    const fExpr = '1/(z-1)+(z-2)/(z-1)';
    expect(inspectRationalFunction(fExpr)).toMatchObject({
      zeros: [], poles: [], removable: [{ point: C(1), order: 1 }],
    });
    const inspector = createComplexMapInspector({ ...spec, fExpr });
    expect(inspector.evaluate(1, 0)).toBeNull();
    expect(inspector.evaluate(0, 0)?.value).toEqual(C(1));
  });

  it('keeps coefficient scale and signs in a rational diagnostic', () => {
    expect(inspectRationalFunction('1e-12*z+1e-12')).toMatchObject({ zeros: [{ point: C(-1), order: 1 }] });
    expect(inspectRationalFunction('1/(1-z)')?.reducedExpression).toBe('(-(1)) / ((z - 1))');
  });

  it.each([
    ['exp(z)', 'Function calls'],
    ['1/(1/z)', 'Nested polynomial reciprocals'],
    ['z+i', "Unsupported token 'i'"],
    ['z^12*z^13', 'degrees up to'],
    ['1/(z-z)', 'Denominator is zero'],
    ['1/z-1/z', 'identically zero'],
  ])('leaves %s unclassified by rational diagnostics', (fExpr, message) => {
    expect(inspectRationalFunction(fExpr)).toMatchObject({ error: expect.stringContaining(message), zeros: [], poles: [] });
    const source = { ...spec, fExpr };
    expect(analyzeComplexMapFeatures(source).notes).toContain('Zero search is numerical and may be incomplete. General pole classification is unavailable.');
    expect(analyzeContour(source, { ...DEFAULT_CONTOUR, radius: .25 }).argumentPrediction).toBeNull();
  });

  it('gives decimal-equivalent Complex Map values, winding, and rational diagnostics',()=>{
    for (const fExpr of ['1e-3*z+0.002','0.001*z+0.002']) {
      const source={...spec,fExpr};
      expect(createComplexMapInspector(source).evaluate(1,0)?.value).toEqual(C(.003));
      expect(analyzeContour(source,DEFAULT_CONTOUR)).toMatchObject({winding:0,argumentPrediction:0});
    }
    const fExpr='1E-3 / ( z - 0.5 )';
    const rational=inspectRationalFunction(fExpr);
    expect(rational?.error).toBeUndefined();
    expect(rational?.poles).toEqual([{point:C(.5),order:1}]);
    expect(analyzeContour({...spec,fExpr},DEFAULT_CONTOUR)).toMatchObject({winding:-1,argumentPrediction:-1});
    expect(inspectRationalFunction('1e309/(z-0.5)')?.error).toContain('1e309');
    expect(inspectRationalFunction('1 e-3/(z-0.5)')?.error).toContain("Unsupported token 'e'");
  });

  it('treats a scientific literal as one shorthand function argument',()=>{
    const source={...spec,fExpr:'sqrt 1E-4'};
    expect(createComplexMapInspector(source).evaluate(0,0)?.value).toEqual(C(.01));
    expect(analyzeContour(source,DEFAULT_CONTOUR)).toMatchObject({winding:0,crossesCut:false});
    expect(createComplexMapInspector({...source,fExpr:'sqrt 1e-2.3'}).error).toContain('Bad number');
  });

  it('qualifies local derivatives and rejects a nonholomorphic map',()=>{
    const local=localComplexAnalysis(z=>({re:z.re*z.re-z.im*z.im,im:2*z.re*z.im}),C(1,2))!;
    expect(local.fz.re).toBeCloseTo(2);expect(local.fz.im).toBeCloseTo(4);expect(local.conformal).toBe(true);
    expect(localComplexAnalysis(z=>C(z.re,-z.im),C(1))!.conformal).toBe(false);
    expect(findComplexCriticalPoints(spec).some(p=>abs(p.z)<1e-5)).toBe(true);
  });
  it('integrates 1/z, measures winding, and locates a deformation crossing',()=>{
    const result=analyzeContour({...spec,fExpr:'1/z'},{...DEFAULT_CONTOUR,translation:C(2)});
    expect(result.integral.qualified).toBe(true);expect(result.integral.value.re).toBeCloseTo(0,6);expect(result.integral.value.im).toBeCloseTo(2*Math.PI,6);expect(result.winding).toBe(-1);
    expect(result.residuePrediction!.im).toBeCloseTo(2*Math.PI,6);expect(result.argumentPrediction).toBe(-1);
    expect(result.events.some(e=>Math.abs(e.at-.5)<.002)).toBe(true);
    const crossed=analyzeContour({...spec,fExpr:'1/z'},{...DEFAULT_CONTOUR,translation:C(2),deformation:.5});expect(crossed.integral.qualified).toBe(false);
    expect(crossed).toMatchObject({winding:null,windingIssue:'pole'});
  });
  it('rejects off-sample pole contact on the actual circle, including after deformation',()=>{
    const source={...spec,fExpr:'1e-5/z'};
    const circles=[
      {...DEFAULT_CONTOUR,center:C(-.8,-.6)},
      {...DEFAULT_CONTOUR,center:C(-.4,-.3),radius:.5,translation:C(-.8,-.6),scale:3,deformation:.5},
    ];
    for(const circle of circles){
      expect(analyzeContour(source,circle)).toMatchObject({
        nearPole:true,winding:null,windingIssue:'pole',argumentPrediction:null,residuePrediction:null,
        integral:{qualified:false,evaluations:0},
      });
    }
  });
  it.each([[.999,0,0],[1.001,2*Math.PI*1e-3,-1]])(
    'integrates and classifies a radius %s circle close to a pole',
    (radius,imaginary,argumentPrediction)=>{
      const result=analyzeContour({...spec,fExpr:'1e-3/z'},{...DEFAULT_CONTOUR,center:C(-.8,-.6),radius});
      expect(result).toMatchObject({nearPole:false,argumentPrediction,integral:{qualified:true}});
      expect(abs(sub(result.integral.value,C(0,imaginary)))).toBeLessThan(1e-7);
      expect(result.residuePrediction?.im).toBeCloseTo(imaginary,7);
    },
  );
  it('integrates the area of a circular arc path rather than its drawn chords',()=>{
    const result=analyzeContour({...spec,inputMode:'reim',reExpr:'u',imExpr:'-v'},DEFAULT_CONTOUR);
    expect(result.integral.qualified).toBe(true);
    expect(abs(sub(result.integral.value,C(0,2*Math.PI)))).toBeLessThan(1e-7);
    expect(result.path).toHaveLength(129);
  });
  it('qualifies neither a very close pass that exhausts refinement nor an aliased circular integral',()=>{
    const close=analyzeContour({...spec,fExpr:'1e-3/z'},{...DEFAULT_CONTOUR,center:C(-.8,-.6),radius:1.00005});
    expect(close).toMatchObject({nearPole:false,argumentPrediction:-1,integral:{qualified:false,limited:true}});
    // The integrand of z^511 repeats at all initial nodes of 128 equal Simpson arcs.
    const oscillatory=analyzeContour({...spec,fExpr:'z^511'},DEFAULT_CONTOUR);
    expect(oscillatory.integral).toMatchObject({qualified:false,limited:true,evaluations:20000});
  });
  it('keeps winding, argument count, and residue prediction for two ordinary poles',()=>{
    const result=analyzeContour({...spec,fExpr:'(z-1.6)/(z*(z-0.25))'},DEFAULT_CONTOUR);
    expect(result).toMatchObject({winding:-2,windingIssue:null,argumentPrediction:-2,integral:{qualified:true}});
    expect(result.integral.value.im).toBeCloseTo(2*Math.PI,6);
    expect(result.residuePrediction?.im).toBeCloseTo(2*Math.PI,6);
  });
  it.each([['z^256',256],['z^257',257],['1/z^256',-256]] as const)(
    'recovers the signed winding for %s on a unit circle independently of quadrature',
    (fExpr,winding)=>{
      const result=analyzeContour({...spec,fExpr},DEFAULT_CONTOUR);
      expect(result).toMatchObject({winding,windingIssue:null,integral:{qualified:false}});
      expect(result.windingSamples).toBeGreaterThan(257);
      expect(result.windingSamples).toBeLessThanOrEqual(32768);
      expect(result.mapped).toHaveLength(129);
    },
  );
  it.each(['z^4096','z^16512'])('leaves %s unresolved within the phase sampling budget',fExpr=>{
    const result=analyzeContour({...spec,fExpr},DEFAULT_CONTOUR);
    expect(result).toMatchObject({winding:null,windingIssue:'phase-budget'});
    expect(result.windingSamples).toBeGreaterThan(257);
    expect(result.windingSamples).toBeLessThanOrEqual(32768);
  });
  it.each(['rectangle','polygon'] as const)('preserves the orientation of a %s with independently sampled edges',kind=>{
    const vertices=[...DEFAULT_CONTOUR.vertices].reverse();
    const result=analyzeContour({...spec,fExpr:'z^2'},{...DEFAULT_CONTOUR,kind,vertices});
    expect(result).toMatchObject({winding:kind==='rectangle'?2:-2,windingIssue:null});
  });
  it.each(['rectangle','polygon'] as const)('integrates the straight segments of a %s',kind=>{
    const result=analyzeContour({...spec,fExpr:'1/z'},{...DEFAULT_CONTOUR,kind});
    expect(result).toMatchObject({winding:-1,argumentPrediction:-1,integral:{qualified:true}});
    expect(abs(sub(result.integral.value,C(0,2*Math.PI)))).toBeLessThan(1e-7);
  });
  it('leaves winding unresolved at zero, outside the domain, and across a branch cut',()=>{
    expect(analyzeContour({...spec,fExpr:'z-1'},DEFAULT_CONTOUR)).toMatchObject({
      winding:null,windingIssue:'near-zero',integral:{qualified:true},
    });
    expect(analyzeContour({...spec,uMax:.5},DEFAULT_CONTOUR)).toMatchObject({winding:null,windingIssue:'undefined'});
    expect(analyzeContour({...spec,fExpr:'log(z)'},DEFAULT_CONTOUR)).toMatchObject({
      winding:null,windingIssue:'cut',crossesCut:true,integral:{qualified:false},
    });
    const narrowCut=analyzeContour({...spec,fExpr:'sqrt(z^128+0.5)'},DEFAULT_CONTOUR);
    expect(narrowCut).toMatchObject({winding:null,windingIssue:'cut',crossesCut:false});
    expect(narrowCut.windingSamples).toBeGreaterThan(128);
  });
  it('recovers Taylor coefficients, Laurent residue, and convergence annuli',()=>{
    const taylor=computeComplexSeries({...spec,fExpr:'exp(z)'},DEFAULT_SERIES);expect(taylor.error).toBeNull();expect(taylor.coefficients[2].value.re).toBeCloseTo(.5,8);
    expect(taylor.evaluate(C(.1))!.re).toBeCloseTo(Math.exp(.1),7);
    const laurent=computeComplexSeries({...spec,fExpr:'1/z'},{...DEFAULT_SERIES,kind:'laurent'});expect(laurent.coefficients.find(c=>c.power===-1)!.value.re).toBeCloseTo(1,8);expect(laurent.inner).toBe(0);
    const annulus=computeComplexSeries({...spec,fExpr:'(2*z-2.25)/((z-0.25)*(z-2))'},{...DEFAULT_SERIES,kind:'laurent'});expect(annulus.inner).toBeCloseTo(.25);expect(annulus.outer).toBeCloseTo(2);expect(annulus.knownBounds).toBe(true);
    expect(computeComplexSeries({...spec,fExpr:'1/z'},DEFAULT_SERIES).error).toBeTruthy();
    expect(computeComplexSeries({...spec,fExpr:'log(z)'},DEFAULT_SERIES).error).toBeTruthy();
    expect(computeComplexSeries({...spec,fExpr:'abs(z)'},DEFAULT_SERIES).error).toBeTruthy();
  });
  it('keeps low Taylor powers and withholds an ill-conditioned tiny-radius extrapolation', () => {
    const source = { ...spec, fExpr: 'exp(z)' };
    const tiny = computeComplexSeries(source, { ...DEFAULT_SERIES, radius: .001, order: 16 });
    expect(tiny.error).toBeNull();
    expect(tiny.taylorResolution?.modeUncertainty).toHaveLength(17);
    expect(tiny.coefficients.find(term => term.power === 0)?.value).toEqual(C(1));
    expect(tiny.coefficients.find(term => term.power === 1)?.value.re).toBeCloseTo(1, 8);
    expect(tiny.coefficients.find(term => term.power === 2)?.value.re).toBeCloseTo(.5, 8);
    expect(tiny.coefficients.some(term => term.power === 16)).toBe(false);
    expect(tiny.evaluate(C(.0005))?.re).toBeCloseTo(Math.exp(.0005), 10);
    expect(tiny.evaluate(C(.1))).toBeNull();

    const stable = computeComplexSeries(source, DEFAULT_SERIES);
    expect(stable.coefficients).toHaveLength(7);
    expect(stable.evaluate(C(.1))?.re).toBeCloseTo(Math.exp(.1), 8);
  });

  it('keeps a resolved Taylor term after powers below sampling resolution', () => {
    const sparse = computeComplexSeries({ ...spec, fExpr: 'z^6' }, DEFAULT_SERIES);
    expect(sparse.error).toBeNull();
    expect(sparse.coefficients.map(term => term.power)).toEqual([0, 6]);
    expect(sparse.coefficients[1].value.re).toBeCloseTo(1, 12);
    expect(sparse.evaluate(C(.25))?.re).toBeCloseTo(.25 ** 6, 12);
  });

  it('withholds Taylor estimates past a mixed-expression pole while preserving either valid expansion',()=>{
    const source={...spec,fExpr:'exp(z)/(z-0.25)'};
    const outside=computeComplexSeries(source,DEFAULT_SERIES);
    expect(outside.error).toContain('disagrees with the function value at the center');
    expect(outside.coefficients).toEqual([]);
    expect(outside.evaluate({re:0,im:0})).toBeNull();

    const inside=computeComplexSeries(source,{...DEFAULT_SERIES,radius:.125});
    expect(inside.error).toBeNull();
    expect(inside.coefficients[0].value.re).toBeCloseTo(-4,10);
    expect(inside.coefficients[1].value.re).toBeCloseTo(-20,10);

    const laurent=computeComplexSeries(source,{...DEFAULT_SERIES,kind:'laurent'});
    expect(laurent.error).toBeNull();
    expect(laurent.coefficients.find(c=>c.power===-1)?.value.re).toBeCloseTo(Math.exp(.25),10);
  });
  it('detects negative modes even when symmetric poles leave the center check in agreement',()=>{
    const source={...spec,fExpr:'z*exp(z^2)/(z^2-0.0625)'};
    const outside=computeComplexSeries(source,DEFAULT_SERIES);
    expect(outside.error).toContain('significant negative Fourier modes');
    expect(outside.coefficients).toEqual([]);
    const inside=computeComplexSeries(source,{...DEFAULT_SERIES,radius:.125});
    expect(inside.error).toBeNull();
    expect(inside.coefficients[0].value.re).toBeCloseTo(0,10);
    expect(inside.coefficients[1].value.re).toBeCloseTo(-16,10);
  });
  it('uses the second radius when the center and the first eight negative modes agree',()=>{
    // On the outer circle the negative powers start at -9. The inner circle
    // lies within the ring of poles and sees different positive coefficients.
    const source={...spec,fExpr:'z*exp(z^10)/(z^10-0.5^10)'};
    const result=computeComplexSeries(source,DEFAULT_SERIES);
    expect(result.error).toContain('disagree across the two radii');
    expect(result.coefficients).toEqual([]);
  });
  it('substitutes parameters without evaluating arbitrary strings',()=>{
    expect(parameterFamilySpec(0,-.5).fExpr).toContain('-0.500');
    const p={...spec,...parameterFamilySpec(0,1)};expect(createComplexMapInspector(p).evaluate(1,0)!.value.re).toBeCloseTo(0);
    expect(parameterFamilySpec(3,1).algebraicEquation).toBeTruthy();expect(()=>parameterFamilySpec(0,NaN)).toThrow();
  });
});
describe('algebraic root surfaces',()=>{
  it('uses a bounded polynomial parser and residual-qualified roots',()=>{
    const model=compileAlgebraicEquation('w^3-w-z=0').model!;expect(model.degree).toBe(3);
    const roots=model.rootsAt(C(.2,.3));expect(roots.qualified).toBe(true);expect(roots.roots.length).toBe(3);for(const w of roots.roots)expect(abs(model.evaluate(C(.2,.3),w))).toBeLessThan(1e-8);
    for(const source of ['sin(w)-z','w^7-z','1/w-z','window.alert(1)','w+u'])expect(compileAlgebraicEquation(source).model).toBeNull();
  });
  it('finds both cubic discriminant candidates',()=>{
    const model=compileAlgebraicEquation('w^3-w-z=0').model!,points=findAlgebraicDiscriminant(model,spec),target=2/(3*Math.sqrt(3));
    expect(points.some(p=>abs(sub(p.z,C(target)))<1e-5)).toBe(true);expect(points.some(p=>abs(sub(p.z,C(-target)))<1e-5)).toBe(true);
  });
  it('returns a transposition around a simple branch point and refuses a collision',()=>{
    const model=compileAlgebraicEquation('w^2-z=0').model!,path=Array.from({length:65},(_,i)=>C(Math.cos(i/64*2*Math.PI),Math.sin(i/64*2*Math.PI))),lift=continueAlgebraicPath(model,path);
    expect(lift.qualified).toBe(true);expect(lift.permutation).toEqual([1,0]);
    expect(continueAlgebraicPath(model,[C(1),C(),C(1)]).qualified).toBe(false);
    expect(continueAlgebraicPath(model,[C(1),C(0,1)]).permutation).toBeNull();
  });
});
