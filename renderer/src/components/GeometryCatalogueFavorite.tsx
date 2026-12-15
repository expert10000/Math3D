export function GeometryCatalogueFavorite({ name, favorite, onToggle }: {
  name: string;
  favorite: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="geometry-add-favorite"
      aria-label={`Favorite ${name}`}
      aria-pressed={favorite}
      title={favorite ? "Remove favorite" : "Mark as favorite"}
      onClick={onToggle}
    >
      <span aria-hidden="true">{favorite ? "★" : "☆"}</span>
    </button>
  );
}
