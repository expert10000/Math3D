import React, { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";

/** Covers the middle viewport without replacing its owning document session. */
export const ProjectMiddlePortal: React.FC<{ testId: string; label: string; children: React.ReactNode;
  layout?: "fill" | "toolbar"; className?: string }> = ({ testId, label, children, layout = "fill", className }) => {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const locate = () => {
      const candidates = [...document.querySelectorAll<HTMLElement>('[data-testid="main-viewer"], [data-testid="project-source-view"], [data-testid="geometry-viewer-panel"]')];
      const visible = candidates.filter((element) => {
        const rect = element.getBoundingClientRect();
        return rect.width > 200 && rect.height > 50 && getComputedStyle(element).display !== "none";
      });
      visible.sort((a, b) => {
        const ar = a.getBoundingClientRect(), br = b.getBoundingClientRect();
        return br.width * br.height - ar.width * ar.height;
      });
      const next = visible[0] ?? (layout === "fill" ? document.querySelector<HTMLElement>(".math3d-app") : null);
      setHost((current) => current === next ? current : next);
    };
    locate();
    let pendingFrame = 0;
    const observer = new MutationObserver(() => {
      if (!pendingFrame) pendingFrame = requestAnimationFrame(() => { pendingFrame = 0; locate(); });
    });
    observer.observe(document.querySelector(".math3d-app") ?? document.body, { childList: true, subtree: true });
    return () => { observer.disconnect(); if (pendingFrame) cancelAnimationFrame(pendingFrame); };
  }, [layout]);
  useLayoutEffect(() => {
    if (!host) return;
    const previous = host.style.position;
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    return () => { host.style.position = previous; };
  }, [host]);
  if (!host) return null;
  return createPortal(<section data-testid={testId} aria-label={label} className={className}
    style={layout === "toolbar" ? { position: "absolute", top: 8, right: 8, zIndex: 30,
      maxWidth: "calc(100% - 16px)", width: 330, boxSizing: "border-box", padding: 6,
      border: "1px solid #a8c5e8", borderRadius: 10, background: "#f8fbffed",
      boxShadow: "0 6px 20px #0f172a25", fontSize: 12 } :
      { position: "absolute", inset: 0, zIndex: 30, overflow: "auto", background: "#f8fafc", padding: 16, boxSizing: "border-box" }}>
    {children}
  </section>, host);
};
