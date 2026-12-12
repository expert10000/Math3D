import { COMPLEX_COMMAND_TYPES, type ComplexContourRecord, type ComplexPoint } from '@math3d/core';
import type { ComplexAnalysisCommandAdapter } from './complexCommandAdapter';
import { isComplexExplorerAnalysisContour } from './complexExplorerContours';
import { contourFrame, contourPath, DEFAULT_CONTOUR, windingOfPath, type ContourConfig } from './complexMapScience';

const ID_PREFIX = 'map-contour-';
const MAX_SAVED_POINTS = 10_000;
const finitePoint = (point: ComplexPoint) => Number.isFinite(point.re) && Number.isFinite(point.im);
const samePoint = (a: ComplexPoint, b: ComplexPoint) => a.re === b.re && a.im === b.im;
type SavedContourGeometry = Omit<ComplexContourRecord,'contourId'>;

function polygonVertices(points: readonly ComplexPoint[]) {
  if (points.length < 3 || points.length > MAX_SAVED_POINTS || !points.every(finitePoint)) return null;
  const vertices = samePoint(points[0], points[points.length-1]) ? points.slice(0,-1) : [...points];
  if (new Set(vertices.map(point => `${point.re},${point.im}`)).size < 3) return null;
  return vertices;
}

/** Snapshot the displayed geometry at the current deformation. */
export function recordFromComplexMapContour(config: ContourConfig): SavedContourGeometry | null {
  if (config.kind === 'circle') {
    const {center, radius} = contourFrame(config);
    if (!finitePoint(center) || !Number.isFinite(radius) || radius <= 0) return null;
    return {
      kind:'circle', points:[], center, radius, innerRadius:null, closed:true,
      winding:Math.hypot(center.re,center.im) < radius ? 1 : 0,
    };
  }
  if (config.kind !== 'polygon' || config.vertices.length >= MAX_SAVED_POINTS) return null;
  // A single division per edge emits the transformed vertices and the closing point.
  const points = contourPath(config,1);
  if (!polygonVertices(points)) return null;
  return {
    kind:'polyline', points, center:null, radius:null, innerRadius:null, closed:true,
    winding:windingOfPath(contourPath(config)) ?? 0,
  };
}

/** Only shapes that can be represented in the native Contours editor are opened there. */
export function complexMapContourFromRecord(record: ComplexContourRecord): ContourConfig | null {
  if (isComplexExplorerAnalysisContour(record) || !record.closed || record.innerRadius !== null) return null;
  if (record.kind === 'circle' && record.points.length === 0 && record.center && finitePoint(record.center)
    && record.radius !== null && Number.isFinite(record.radius) && record.radius > 0) {
    return {...DEFAULT_CONTOUR, center:{...record.center}, radius:record.radius};
  }
  if (record.kind !== 'polyline') return null;
  const vertices = polygonVertices(record.points);
  return vertices ? {...DEFAULT_CONTOUR, kind:'polygon', vertices:vertices.map(point=>({...point}))} : null;
}

export function isNativeComplexMapContour(record: ComplexContourRecord) {
  return record.contourId.startsWith(ID_PREFIX) && complexMapContourFromRecord(record) !== null;
}

export function saveComplexMapContour(
  adapter: ComplexAnalysisCommandAdapter, geometry: SavedContourGeometry, replaceId?: string,
) {
  const previous = adapter.contours();
  let contourId = replaceId;
  if (contourId) {
    const matches = previous.filter(record => record.contourId === replaceId);
    if (matches.length !== 1 || !complexMapContourFromRecord(matches[0])) {
      throw new Error('Open a uniquely identified editable contour before replacing it.');
    }
  } else {
    const ids = new Set(previous.map(record => record.contourId));
    let index = 1;
    while (ids.has(`${ID_PREFIX}${index}`)) index++;
    contourId = `${ID_PREFIX}${index}`;
  }
  const record = {...geometry, contourId};
  const next = replaceId ? previous.map(item => item.contourId === replaceId ? record : item) : [...previous,record];
  adapter.commit(COMPLEX_COMMAND_TYPES.setContours,next,{kind:'interactive',sourceId:'complex-map-contours'});
  return contourId;
}

export function complexMapSavedContourLabel(record: ComplexContourRecord) {
  const title = record.contourId.startsWith(ID_PREFIX) ? `Contour ${record.contourId.slice(ID_PREFIX.length)}` : record.contourId;
  return `${title} · ${record.kind === 'circle' ? 'Circle' : 'Polygon'}`;
}
