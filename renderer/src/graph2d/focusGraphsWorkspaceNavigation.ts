/** Return focus to the visible Graphs workspace navigation after closing the Field Explorer. */
export function focusGraphsWorkspaceNavigation(): boolean {
  // At narrow widths the full Graphs tab is inside a collapsed menu.
  for (const selector of ['[data-testid="workspace-nav-graphs"]', ".graph2d-mobile-navigation"]) {
    const button = globalThis.document.querySelector<HTMLButtonElement>(selector);
    if (button && !button.disabled && button.getClientRects().length > 0) {
      button.focus({ preventScroll: true });
      if (globalThis.document.activeElement === button) return true;
    }
  }
  return false;
}
