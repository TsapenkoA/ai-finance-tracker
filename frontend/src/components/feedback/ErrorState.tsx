interface ErrorStateProps {
  message: string;
  onRetry: () => void;
  pending?: boolean;
}

export function ErrorState({ message, onRetry, pending }: ErrorStateProps) {
  return (
    <div className="error-state">
      <p role="alert">{message}</p>
      <button
        type="button"
        className="button button-secondary"
        disabled={pending}
        onClick={onRetry}
      >
        {pending ? "Retrying…" : "Retry"}
      </button>
    </div>
  );
}
