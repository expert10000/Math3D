import type { KeyboardEvent } from "react";
import { GeometryCatalogueFavorite } from "./GeometryCatalogueFavorite";
import type { PrimitiveCatalogueCommand, PrimitiveCatalogueSaved } from "../geometry/primitiveCatalogue";
import { geometryGalleryArrowDirection, type GeometryGalleryDirection } from "./GeometryAddObjectCard";

const commandIcons: Record<PrimitiveCatalogueCommand["action"]["kind"], string> = {
  analyze: "⌖",
  bounding: "◉",
  construct: "◇",
  curve: "∿",
  equation: "ƒ",
  lines: "╱",
  "parametric-surface": "∿",
  place: "●",
  "tangent-plane": "▱",
  "import-polyhedron": "⇧",
  volume: "◈",
};

type Props = {
  entry: PrimitiveCatalogueCommand | PrimitiveCatalogueSaved;
  favorite: boolean;
  shortcut?: string;
  onActivate: () => void;
  onToggleFavorite: () => void;
  onNavigate: (target: HTMLButtonElement, direction: GeometryGalleryDirection) => void;
};

export function GeometryCatalogueResult({ entry, favorite, shortcut, onActivate, onToggleFavorite, onNavigate }: Props) {
  const icon = entry.kind === "saved" ? "▤" : commandIcons[entry.action.kind];
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const direction = geometryGalleryArrowDirection(event.key);
    if (!direction) return;
    event.preventDefault();
    onNavigate(event.currentTarget, direction);
  };

  return (
    <article className="geometry-add-card geometry-catalogue-result">
      <button
        type="button"
        className="geometry-add-card-select"
        data-catalogue-entry="true"
        data-catalogue-shortcut={shortcut}
        data-testid={`geometry-catalogue-result-${entry.id}`}
        aria-label={entry.name}
        aria-keyshortcuts={shortcut ? `Alt+${shortcut}` : undefined}
        title={entry.description}
        onClick={onActivate}
        onKeyDown={handleKeyDown}
      >
        <span className="geometry-add-card-preview" aria-hidden="true">{icon}</span>
        <span className="geometry-add-card-copy">
          <strong>{entry.name}</strong>
          <span className="geometry-add-card-description">{entry.description}</span>
        </span>
        {shortcut && <kbd aria-hidden="true">Alt+{shortcut}</kbd>}
      </button>
      {entry.kind === "command" && (
        <GeometryCatalogueFavorite name={entry.name} favorite={favorite} onToggle={onToggleFavorite} />
      )}
    </article>
  );
}
