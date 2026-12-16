import { afterEach, describe, expect, it, vi } from "vitest";
import { focusGraphsWorkspaceNavigation } from "./focusGraphsWorkspaceNavigation";

function navigation({ tabVisible, compactVisible, tabDisabled = false }: {
  tabVisible: boolean; compactVisible: boolean; tabDisabled?: boolean;
}) {
  const mockedDocument = { activeElement: null as unknown, querySelector: vi.fn() };
  const button = (visible: boolean, disabled = false) => {
    const control = {
      disabled, getClientRects: () => visible ? [{}] : [],
      focus: vi.fn(() => { mockedDocument.activeElement = control; }),
    };
    return control;
  };
  const tab = button(tabVisible, tabDisabled), compact = button(compactVisible);
  mockedDocument.querySelector.mockImplementation(selector => selector === '[data-testid="workspace-nav-graphs"]' ? tab :
    selector === ".graph2d-mobile-navigation" ? compact : null);
  vi.stubGlobal("document", mockedDocument);
  return { tab, compact, mockedDocument };
}
afterEach(() => vi.unstubAllGlobals());

describe("Field Explorer return navigation focus", () => {
  it("returns focus to the visible Graphs tab when full navigation is available", () => {
    const { tab, compact, mockedDocument } = navigation({ tabVisible: true, compactVisible: false });
    expect(focusGraphsWorkspaceNavigation()).toBe(true);
    expect(tab.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(mockedDocument.activeElement).toBe(tab);
    expect(compact.focus).not.toHaveBeenCalled();
  });
  it("returns focus to the visible compact navigation rather than the hidden Graphs tab", () => {
    const { tab, compact, mockedDocument } = navigation({ tabVisible: false, compactVisible: true });
    expect(focusGraphsWorkspaceNavigation()).toBe(true);
    expect(tab.focus).not.toHaveBeenCalled();
    expect(compact.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(mockedDocument.activeElement).toBe(compact);
  });
  it("skips a disabled tab in favor of the compact navigation", () => {
    const { tab, compact } = navigation({ tabVisible: true, compactVisible: true, tabDisabled: true });
    expect(focusGraphsWorkspaceNavigation()).toBe(true);
    expect(tab.focus).not.toHaveBeenCalled();
    expect(compact.focus).toHaveBeenCalledOnce();
  });
  it("signals that the caller should fall back when neither navigation control is visible", () => {
    const { tab, compact } = navigation({ tabVisible: false, compactVisible: false });
    expect(focusGraphsWorkspaceNavigation()).toBe(false);
    expect(tab.focus).not.toHaveBeenCalled();
    expect(compact.focus).not.toHaveBeenCalled();
  });
});
