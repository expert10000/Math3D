import type { DragEvent, KeyboardEvent, ReactNode } from "react";
import type { GeometryGalleryCard } from "../geometry/objectGalleryCatalog";

export type GeometryGalleryDirection = "left" | "right" | "up" | "down";

const arrowDirections: Partial<Record<string, GeometryGalleryDirection>> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
};

type Props = {
  card: GeometryGalleryCard;
  selected: boolean;
  favorite: boolean;
  preview: ReactNode;
  onSelect: () => void;
  onCreateDefault: () => void;
  onDragStart: (event: DragEvent<HTMLButtonElement>) => void;
  onDragEnd: () => void;
  onToggleFavorite: () => void;
  onNavigate: (target: HTMLButtonElement, direction: GeometryGalleryDirection) => void;
};

export function GeometryAddObjectCard({
  card, selected, favorite, preview, onSelect, onCreateDefault, onDragStart, onDragEnd, onToggleFavorite, onNavigate,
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
          <span>{card.supported ? card.badge : "Coming soon"}</span>
          <span className="geometry-add-card-description">{card.description}</span>
        </span>
      </button>
      <div className="geometry-add-card-actions">
        <button
          type="button"
          className="geometry-add-favorite"
          aria-label={`Favorite ${card.name}`}
          aria-pressed={favorite}
          title={favorite ? "Remove favorite" : "Mark as favorite"}
          onClick={onToggleFavorite}
        >
          <span aria-hidden="true">{favorite ? "★" : "☆"}</span>
        </button>
      </div>
    </article>
  );
}
