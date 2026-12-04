import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import "./collapsibleWorkspaceHeader.css";

const STORAGE_KEY = "math3d.ui.topToolbarsCollapsed.v1";

export function WorkspaceSubmenuChevron({ expanded }: { expanded: boolean }) {
  return (
    <svg
      className="workspace-submenu-indicator"
      data-expanded={expanded}
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

type CollapsibleWorkspaceHeaderProps = {
  children: ReactNode | ((toggle: ReactNode) => ReactNode);
  context: string;
  style?: CSSProperties;
  compact?: boolean;
  persist?: boolean;
  className?: string;
  leadingContent?: ReactNode;
  collapsible?: boolean;
};

export function CollapsibleWorkspaceHeader({
  children,
  context,
  style,
  compact = false,
  persist = true,
  className = "",
  leadingContent,
  collapsible = true,
}: CollapsibleWorkspaceHeaderProps) {
  const contentId = useId();
  const [collapsed, setCollapsed] = useState(() => {
    if (!persist || typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!persist) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, collapsed ? "1" : "0");
    } catch {
      // The toggle still works when preferences cannot be stored.
    }
  }, [collapsed, persist]);

  const effectivelyCollapsed = collapsible && collapsed;
  const label = effectivelyCollapsed ? "Show toolbars" : "Hide toolbars";
  const toggleRef = useRef<HTMLButtonElement>(null);
  const restoreToggleFocus = useRef(false);
  useLayoutEffect(() => {
    if (!restoreToggleFocus.current) return;
    toggleRef.current?.focus();
    restoreToggleFocus.current = false;
  }, [effectivelyCollapsed]);

  const toggle = collapsible ? <button
    ref={toggleRef}
    type="button"
    className="workspace-header__toggle"
    data-testid="workspace-header-toggle"
    aria-label={label}
    aria-expanded={!effectivelyCollapsed}
    aria-controls={contentId}
    title={label}
    onClick={() => {
      restoreToggleFocus.current = true;
      setCollapsed((value) => !value);
    }}
  >
    <svg className="workspace-header__toggle-icon" width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="3" y="4" width="14" height="12" rx="2.5" stroke="currentColor" strokeWidth="1.4" />
      <path d="M3 8H17M6 6H6.5M9 6H9.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
    <span className="workspace-header__toggle-label">Toolbars</span>
    <span className="workspace-header__switch-track" aria-hidden="true">
      <span className="workspace-header__switch-thumb" />
    </span>
  </button> : null;
  const inlineToggle = typeof children === "function";

  return (
    <header
      className={`workspace-header${effectivelyCollapsed ? " workspace-header--collapsed" : ""}${compact ? " workspace-header--compact" : ""}${inlineToggle ? " workspace-header--inline-toggle" : ""} ${className}`}
      data-testid="workspace-header"
      data-collapsed={effectivelyCollapsed}
      style={{ ...style, position: "relative", ...(effectivelyCollapsed ? { padding: "4px 10px" } : {}) }}
    >
      {leadingContent}
      {effectivelyCollapsed && (
        <div className="workspace-header__context" data-testid="workspace-header-context">
          <strong>MATH3D</strong>
          <span>{context}</span>
        </div>
      )}
      {(!inlineToggle || effectivelyCollapsed) && toggle}
      <div id={contentId} hidden={effectivelyCollapsed} data-testid="workspace-header-toolbars">
        {inlineToggle ? children(effectivelyCollapsed ? null : toggle) : children}
      </div>
    </header>
  );
}
