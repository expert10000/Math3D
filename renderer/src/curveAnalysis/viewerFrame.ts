/** A failed stencil or an excluded endpoint invalidates this glyph only.
 * Keep the sampled geometry and neighboring frames available for editing. */
export function optionalViewerFrame<T>(evaluate: () => T): T | null {
  try {
    return evaluate();
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}
