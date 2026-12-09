import { previewDerivedCurve, type AnyCurve, type CanonicalJsonValue, type DerivedCurveOperation } from "@math3d/core";
import type { CanonicalCurveDefinition } from "./contracts";
export const SCENE_RECIPE_OPERATIONS = ["trim", "split", "reverse", "join", "offset", "evolute", "involute", "normal", "tangent-indicatrix", "curvature-indicatrix", "projection-plane", "transform", "reparameterize"] as const;
export type CurveRecipe = {
    version: 1;
    operation: DerivedCurveOperation;
    branch: number;
    parameters: CanonicalJsonValue;
    inputs: CanonicalCurveDefinition[];
};
export function readCurveRecipe(definition: CanonicalCurveDefinition): CurveRecipe | null {
    const raw = definition.source.settings?.recipe;
    if (raw === undefined)
        return null;
    const recipe = (typeof raw === "string" ? JSON.parse(raw) : raw) as unknown as CurveRecipe;
    if (!recipe || recipe.version !== 1 || !SCENE_RECIPE_OPERATIONS.some(op => op === recipe.operation)
        || !Number.isInteger(recipe.branch) || recipe.branch < 0 || recipe.branch > 31
        || !Array.isArray(recipe.inputs) || recipe.inputs.length < 1 || recipe.inputs.length > 2
        || !recipe.inputs.every(d => d?.version === 1 && d.identity && d.source && d.domain))
        throw new Error("Invalid saved Curve recipe.");
    return recipe;
}
export function evaluateCurveRecipe(definition: CanonicalCurveDefinition, build: (definition: CanonicalCurveDefinition) => AnyCurve): AnyCurve {
    const recipe = readCurveRecipe(definition);
    if (!recipe)
        throw new Error("A derived Curve requires its retained evaluator recipe.");
    const preview = previewDerivedCurve({ id: definition.identity.curveId, name: definition.identity.label, operation: recipe.operation,
        parameters: recipe.parameters as Parameters<typeof previewDerivedCurve>[0]["parameters"], now: 0,
        sources: recipe.inputs.map(d => ({ curveId: d.identity.curveId, revision: d.identity.curveRevision, curve: build(d) })) });
    const branch = preview.branches[recipe.branch];
    if (!branch || preview.status === "error" || preview.status === "capability-required")
        throw new Error(`Saved ${recipe.operation} recipe cannot be evaluated: ${preview.warnings.map(w => w.message).join(" ")}`);
    return { ...branch, id: definition.identity.curveId, name: definition.identity.label };
}
