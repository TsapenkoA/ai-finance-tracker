import { Icon } from "../ui/Icon";

export function Notice({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss: () => void;
}) {
  return (
    <div className="notice">
      <Icon name="check" />
      <p role="status">{message}</p>
      <button
        type="button"
        className="button button-quiet icon-button"
        aria-label="Dismiss notification"
        onClick={onDismiss}
      >
        <Icon name="close" />
      </button>
    </div>
  );
}
