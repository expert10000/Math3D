import { COMPLEX_COMMAND_TYPES, type ComplexContourRecord } from '@math3d/core';
import type { ComplexAnalysisCommandAdapter } from './complexCommandAdapter';
import { contourRecordFromPoints } from './complexNumericalAnalysis';

const EXPLORER_PATH_PREFIX = 'explorer-analysis-path-';
export const isComplexExplorerAnalysisContour = (record: ComplexContourRecord) =>
  record.contourId.startsWith(EXPLORER_PATH_PREFIX);

/** Lab publication replaces its own inputs and leaves user-authored geometry intact. */
export function commitComplexExplorerContours(
  commands: ComplexAnalysisCommandAdapter,
  kind: ComplexContourRecord['kind'],
  loops: readonly (readonly (readonly [number, number])[])[],
) {
  const paths = loops.filter(loop => loop.length >= 2).map((loop, index) =>
    contourRecordFromPoints(`${EXPLORER_PATH_PREFIX}${index + 1}`, kind, loop.map(([re, im]) => ({ re, im }))));
  const current = commands.contours();
  const retained = current.filter(record => !isComplexExplorerAnalysisContour(record));
  const previousPaths = current.filter(isComplexExplorerAnalysisContour);
  const document = JSON.stringify(previousPaths) === JSON.stringify(paths)
    ? commands.document()
    : commands.commit(COMPLEX_COMMAND_TYPES.setContours, [...paths, ...retained]);
  return { document, contourIds: paths.map(path => path.contourId) };
}
