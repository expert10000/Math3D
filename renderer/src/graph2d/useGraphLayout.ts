import { useEffect, useLayoutEffect, useState, type RefObject } from "react";
export function useGraphLayout(
  viewerRef: RefObject<HTMLDivElement | null>,
  toolbarRef: RefObject<HTMLDivElement | null>,
  setCalculusOpen: (v: boolean) => void,
  setToolHint: (s: string) => void,
) {
  const [size, setSize] = useState({ width: 800, height: 600 });
  useEffect(() => {
    const element = viewerRef.current;
    if (!element) return;
    const update = () => {
      const width = Math.max(1, Math.round(element.clientWidth));
      const height = Math.max(1, Math.round(element.clientHeight));
      setSize((previous) =>
        previous.width === width && previous.height === height ? previous : { width, height },
      );
    };
    update();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(element);
    if (!observer) window.addEventListener("resize", update);
    return () => {
      observer?.disconnect();
      if (!observer) window.removeEventListener("resize", update);
    };
  }, [viewerRef, toolbarRef]);
  useEffect(() => {
    const viewer = viewerRef.current,
      toolbar = toolbarRef.current;
    if (!viewer || !toolbar) return;
    const update = () =>
      viewer.style.setProperty(
        "--graph2d-toolbar-bottom",
        `${Math.max(8, toolbar.getBoundingClientRect().bottom - viewer.getBoundingClientRect().top + 8)}px`,
      );
    update();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(toolbar);
    if (!observer) window.addEventListener("resize", update);
    return () => {
      observer?.disconnect();
      if (!observer) window.removeEventListener("resize", update);
    };
  }, [viewerRef, toolbarRef]);
  const openInspector = () => {
    setCalculusOpen(false);
    requestAnimationFrame(() => {
      const workspace = viewerRef.current?.closest(".graph2d-workspace");
      const compact = workspace?.querySelector<HTMLDetailsElement>(
        ".graph2d-compact-panels > details:last-child",
      );
      if (compact && window.matchMedia("(max-width: 1320px)").matches) {
        compact.open = true;
        (
          compact.querySelector<HTMLElement>(".graph2d-inspector-current") ??
          compact.querySelector<HTMLElement>("summary")
        )?.focus();
      } else {
        workspace?.querySelector<HTMLElement>(".graph2d-right .graph2d-inspector-current")?.focus();
      }
    });
  };
  function jumpGraph(id: string) {
    openInspector();
    requestAnimationFrame(() => {
      const root = viewerRef.current?.closest(".graph2d-workspace");
      const el = Array.from(root?.querySelectorAll<HTMLElement>('[data-testid="' + id + '"]') ?? []).find(
        (e) => e.getBoundingClientRect().width > 0,
      );
      if (!el) {
        setToolHint("Unavailable for the current selection.");
        return;
      }
      if (id === "gux-visit") el.querySelector("details")?.setAttribute("open", "");
      el.tabIndex = -1;
      el.focus();
      el.scrollIntoView({ block: "nearest" });
    });
  }
  return { size, openInspector, jumpGraph };
}

export function useParameterCardLayout(
  viewerRef: RefObject<HTMLDivElement | null>,
  parameterCards: boolean,
  parametersOpen: boolean,
  layoutKey: string,
) {
  // Dock preferences are not the actual plot bounds at responsive breakpoints.
  // Keep the panel mounted across compact/full changes so an active preview survives expansion.
  useLayoutEffect(() => {
    if (!parameterCards || parametersOpen) return;
    const plot = viewerRef.current,
      workspace = plot?.closest<HTMLElement>(".graph2d-workspace");
    if (!plot || !workspace) return;
    const update = () => {
      const view = plot.getBoundingClientRect(),
        outer = workspace.getBoundingClientRect();
      const inset = 12;
      const right = outer.left + workspace.clientLeft + workspace.clientWidth - view.right + inset;
      const top = view.top - outer.top - workspace.clientTop + inset;
      workspace.style.setProperty("--graph2d-cards-right", `${right}px`);
      workspace.style.setProperty("--graph2d-cards-top", `${top}px`);
      workspace.style.setProperty("--graph2d-cards-width", `${Math.max(0, view.width - 2 * inset)}px`);
      workspace.style.setProperty("--graph2d-cards-height", `${Math.max(0, view.height - 2 * inset)}px`);
    };
    update();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(plot);
    observer?.observe(workspace);
    window.addEventListener("resize", update);
    workspace.addEventListener("scroll", update, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", update);
      workspace.removeEventListener("scroll", update, true);
      for (const property of ["right", "top", "width", "height"])
        workspace.style.removeProperty(`--graph2d-cards-${property}`);
    };
  }, [viewerRef, parameterCards, parametersOpen, layoutKey]);
}
