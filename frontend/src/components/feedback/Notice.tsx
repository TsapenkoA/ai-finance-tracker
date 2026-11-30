export function Notice({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss: () => void;
}) {
  return (
    <div className="notice">
      <p role="status">{message}</p>
      <button
        type="button"
        className="button button-quiet"
        aria-label="Dismiss notification"
        onClick={onDismiss}
      >
        Dismiss
      </button>
    </div>
  );
}
