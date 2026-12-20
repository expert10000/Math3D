import { structuralHash, validateGraph2DFunctionDraft, validateGraph2DParametricDraft,
  type NativeGraphPlot, type Graph2DParametricDraft, type Graph2DFunctionDraft } from "@math3d/core";

export type GraphReview =
  | import("@math3d/core").NativeGraphRegion["review"]
  | { kind: "parametric"; draft: Graph2DParametricDraft }
  | { kind: "explicit"; draft: Graph2DFunctionDraft };

/** A review is an editable snapshot. Preserve the local iterator and frozen
 * slider value for replay inspection without injecting global variables. */
export function graphReview(plot: NativeGraphPlot, selected: number, color: string) {
  const layer = plot.layers[selected];
  if (!layer || !("expressions" in layer)) return {error:"Select a function or parametric curve."} as const;
  const origin = {source:plot.source, layer:selected, iterator:layer.variable,
    control:plot.control ? {name:plot.control.variable,value:plot.control.value} : null};
  const common = {
    label: layer.kind === "Plot" ? "Kernel Lab" : "Kernel Lab curve",
    domain: {min:layer.min,max:layer.max,includeMin:true,includeMax:true},
    style: {color,lineWidth:2,lineStyle:"solid" as const,visible:true},
    labOrigin:origin,
  };
  const [xExpression,yExpression] = layer.expressions.map(s=>s.replace(/\bx\b/g,"t"));
  const review: GraphReview = layer.kind === "ParametricPlot"
    ? {kind:"parametric",draft:{...common,xExpression,yExpression}}
    : {kind:"explicit",draft:{...common,expression:layer.expressions[1]}};
  const errors = review.kind === "parametric" ? validateGraph2DParametricDraft(review.draft) :
    validateGraph2DFunctionDraft(review.draft);
  if (errors.length) return {error:errors.join(" ")};
  const formula = review.kind === "parametric" ? "("+xExpression+", "+yExpression+")" : review.draft.expression;
  return {value:{review,formula,jobId:structuralHash(origin)}};
}
