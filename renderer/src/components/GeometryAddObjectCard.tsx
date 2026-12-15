import type { DragEvent, KeyboardEvent, ReactNode } from "react";
import { GeometryCatalogueFavorite } from "./GeometryCatalogueFavorite";
import type { GeometryGalleryCard } from "../geometry/objectGalleryCatalog";

export type GeometryGalleryDirection = "left" | "right" | "up" | "down";

const arrowDirections: Partial<Record<string, GeometryGalleryDirection>> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
};

export const geometryGalleryArrowDirection = (key: string) => arrowDirections[key];

type Props = {
  card: GeometryGalleryCard;
  selected: boolean;
  favorite: boolean;
  preview: ReactNode;
  shortcut?: string;
  onSelect: () => void;
  onCreateDefault: () => void;
  onDragStart: (event: DragEvent<HTMLButtonElement>) => void;
  onDragEnd: () => void;
  onToggleFavorite: () => void;
  onNavigate: (target: HTMLButtonElement, direction: GeometryGalleryDirection) => void;
};

export function GeometryAddObjectCard({
  card, selected, favorite, preview, shortcut, onSelect, onCreateDefault, onDragStart, onDragEnd, onToggleFavorite, onNavigate,
}: Props) {
  const canAdd = card.supported && Boolean(card.defaultRecipe);
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const direction = arrowDirections[event.key];
    if (direction) {
      event.preventDefault();
      onNavigate(event.currentTarget, direction);
    }
  };

  return (
    <article className="geometry-add-card" data-selected={selected}>
      <button
        type="button"
        className="geometry-add-card-select"
        data-catalogue-entry="true"
        data-catalogue-shortcut={shortcut}
        aria-keyshortcuts={shortcut ? `Alt+${shortcut}` : undefined}
        data-testid={`geometry-gallery-card-${card.id}`}
        aria-pressed={selected}
        aria-label={card.name}
        title={card.description}
        onClick={onSelect}
        aria-disabled={!canAdd}
        draggable={canAdd}
        onDoubleClick={() => { if (canAdd) onCreateDefault(); }}
        onDragStart={canAdd ? onDragStart : undefined}
        onDragEnd={canAdd ? onDragEnd : undefined}
        onKeyDown={handleKeyDown}
      >
        <span className="geometry-add-card-preview">{preview}</span>
        <span className="geometry-add-card-copy">
          <strong>{card.name}</strong>
          <span className="geometry-add-card-description">{card.description}</span>
        </span>
        {shortcut && <kbd aria-hidden="true">Alt+{shortcut}</kbd>}
      </button>
      <GeometryCatalogueFavorite name={card.name} favorite={favorite} onToggle={onToggleFavorite} />
    </article>
  );
}
