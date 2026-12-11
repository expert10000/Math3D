import { FAMILY_TEMPLATES, parameterFamilySpec } from './complexMapScience';
import type { ComplexMapSweepSpec } from './complexMapSweep';
import type { ComplexMapSnapshot } from './complexMapTasks';

export const COMPLEX_MAP_COMPARISON_MAX_BYTES = 16 * 1024;
const FORMAT = 'math3d.complex-family-comparison';
const VERSION = 1;
const VIEW_FIELDS = [
  'uMin', 'uMax', 'vMin', 'vMax', 'nu', 'nv', 'sweepAxis', 'outputMode', 'wScale', 'clampAbs',
  'showIsolines', 'isolinesCountU', 'isolinesCountV', 'sheetMode', 'sheetCount', 'sheetIndex', 'branchCutAngle',
] as const satisfies readonly (keyof ComplexMapSweepSpec)[];

function record(value: unknown, keys: readonly string[], label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value, key))) {
    throw new Error(`${label} has missing or unsupported fields.`);
  }
  return value as Record<string, unknown>;
}

function number(value: unknown, label: string, min = -Infinity, max = Infinity, integer = false) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
    throw new Error(`${label} is outside the supported range.`);
  }
  return value;
}

function oneOf<T extends string>(value: unknown, choices: readonly T[], label: string) {
  const match = choices.find(choice => choice === value);
  if (match === undefined) throw new Error(`${label} is unsupported.`);
  return match;
}

function readSnapshot(value: unknown): ComplexMapSnapshot {
  const data = record(value, ['family', 'parameter', 'view'], 'Snapshot');
  const family = FAMILY_TEMPLATES.findIndex(template => template.id === data.family);
  if (family < 0) throw new Error('The named Complex family is unsupported.');
  const parameter = number(data.parameter, 'Family parameter', -2, 2);
  const source = parameterFamilySpec(family, parameter);
  const view = record(data.view, VIEW_FIELDS, 'Snapshot view');
  const uMin = number(view.uMin, 'Re(z) minimum'), uMax = number(view.uMax, 'Re(z) maximum');
  const vMin = number(view.vMin, 'Im(z) minimum'), vMax = number(view.vMax, 'Im(z) maximum');
  if (uMin === uMax || vMin === vMax || !Number.isFinite(uMax - uMin) || !Number.isFinite(vMax - vMin)) {
    throw new Error('The saved domain needs finite, nonzero spans.');
  }
  const sheetCount = number(view.sheetCount, 'Sheet count', 2, 12, true);
  if (typeof view.showIsolines !== 'boolean') throw new Error('Isoline visibility must be true or false.');
  return { family, parameter, spec: {
    ...source, reExpr: 'u', imExpr: 'v', uMin, uMax, vMin, vMax,
    nu: number(view.nu, 'Samples u', 2, 400, true), nv: number(view.nv, 'Samples v', 2, 400, true),
    sweepAxis: oneOf(view.sweepAxis, ['u', 'v'] as const, 'Domain axis'),
    outputMode: oneOf(view.outputMode, ['sweep', 're', 'im', 'both'] as const, 'Representation'),
    wScale: number(view.wScale, 'Value scale'),
    clampAbs: view.clampAbs === null ? null : number(view.clampAbs, 'Display magnitude limit', 0),
    showIsolines: view.showIsolines,
    isolinesCountU: number(view.isolinesCountU, 'Isolines u', 0, 120, true),
    isolinesCountV: number(view.isolinesCountV, 'Isolines v', 0, 120, true),
    sheetMode: oneOf(view.sheetMode, ['single', 'all'] as const, 'Visible sheets'),
    sheetCount, sheetIndex: number(view.sheetIndex, 'Active sheet', 0, sheetCount - 1, true),
    branchCutAngle: number(view.branchCutAngle, 'Cut rotation'),
  }};
}

function readDocument(value: unknown) {
  if (!value || typeof value !== 'object' || !('format' in value) || value.format !== FORMAT) {
    throw new Error('Choose a Complex family comparison file.');
  }
  if (!('version' in value) || value.version !== VERSION) throw new Error('This comparison file version is unsupported.');
  const file = record(value, ['format', 'version', 'snapshots'], 'Comparison file');
  if (!Array.isArray(file.snapshots) || file.snapshots.length < 1 || file.snapshots.length > 2) {
    throw new Error('A comparison file needs one or two snapshots.');
  }
  return file.snapshots.map(readSnapshot);
}

export function parseComplexMapComparisonFile(text: string) {
  if (text.length > COMPLEX_MAP_COMPARISON_MAX_BYTES || new TextEncoder().encode(text).length > COMPLEX_MAP_COMPARISON_MAX_BYTES) {
    throw new Error('The comparison file exceeds 16 KiB.');
  }
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new Error('The comparison file is not valid JSON.'); }
  return readDocument(parsed);
}

/** The file stores named inputs. Expressions and numerical evidence come from Math3D on reopen. */
export function exportComplexMapComparisonFile(snapshots: readonly ComplexMapSnapshot[]) {
  const file = { format: FORMAT, version: VERSION, snapshots: snapshots.map(({ family, parameter, spec }) => {
    const template = FAMILY_TEMPLATES[family];
    if (!template) throw new Error('The named Complex family is unsupported.');
    const source = parameterFamilySpec(family, parameter);
    if (spec.fExpr !== source.fExpr || spec.inputMode !== source.inputMode || spec.mapMode !== source.mapMode || spec.algebraicEquation !== source.algebraicEquation) {
      throw new Error('The snapshot does not match its named family.');
    }
    return { family: template.id, parameter, view: Object.fromEntries(VIEW_FIELDS.map(key => [key, spec[key]])) };
  }) };
  readDocument(file);
  return JSON.stringify(file, null, 2) + '\n';
}
