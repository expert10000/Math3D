import { evaluateGraph2DExpression } from "./mathExpressionRealAst";
import { verifiedVectorFieldSampler, type VerifiedVectorFieldTransfer } from "./verifiedVectorFieldSampling";
import type { VectorField3DDocument } from "./vectorField3DDocument";

type Point = readonly [number, number, number];

export function integralFieldSampler(document: VectorField3DDocument, transfer?: VerifiedVectorFieldTransfer) {
  const field = document.source.field;
  if (field.kind === "scientific-bundle") {
    if (!transfer) return null;
    return { units: field.componentUnits, sample: verifiedVectorFieldSampler(document, transfer).sample };
  }
  return { units: field.components.map(item => item.unit), sample(point: Point): Point | null {
    const variables = { x: point[0], y: point[1], z: point[2] };
    const values = field.components.map(component => evaluateGraph2DExpression(component.ast,
      variables, { maxEvaluations: 256 }));
    const [a, b, c] = values;
    return a?.ok && b?.ok && c?.ok && [a.value, b.value, c.value].every(Number.isFinite)
      ? [a.value, b.value, c.value] : null;
  } };
}
